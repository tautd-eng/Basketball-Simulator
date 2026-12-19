// Sign-in at the door, and saves kept in the player's own account (table cloud_saves – see docs/cloud_saves.sql).
// Signed in: every local save is also copied to the account (at most every 20 s), and Load game lists the account's
// saves on any device. Offline: saves stay in this browser only.
import type { League } from '../types';
import { saveHooks, saveLeague, setSlot, listSaves, loadLeague } from '../api';
import { currentUser, select, pack, unpack, SB_URL, SB_KEY, maybeToken } from './client';

const ENTRY = 'bs.entry';
const ls = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string | null) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } } };

/** How the player came in: with an account, offline, or not chosen yet (shows the door). */
export function entryMode(): 'account' | 'offline' | null {
  if (currentUser()) return 'account';
  const v = ls.get(ENTRY);
  return v === 'offline' ? 'offline' : null;
}
export const setEntry = (v: 'account' | 'offline' | null) => ls.set(ENTRY, v);

export interface AcctSave { id: string; name: string; label: string; updated_at: string }
export const acctStatus: { ready: boolean | null; busy: boolean; last: number; error: string | null; listeners: Set<() => void> } = { ready: null, busy: false, last: 0, error: null, listeners: new Set() };
const notify = () => acctStatus.listeners.forEach(f => f());
const missing = (e: any) => /cloud_saves|relation|schema cache|does not exist|404/i.test(String(e?.message ?? e));

async function upsert(row: any) {
  const tok = await maybeToken();
  if (!tok) throw new Error('Sign in first.');
  const r = await fetch(`${SB_URL}/rest/v1/cloud_saves?on_conflict=user_id,id`, {
    method: 'POST',
    headers: { apikey: SB_KEY, Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(row),
  });
  if (!r.ok) { const j = await r.json().catch(() => null); throw new Error(j?.message || `Server error ${r.status}`); }
}
async function del(id: string) {
  const tok = await maybeToken();
  if (!tok) return;
  await fetch(`${SB_URL}/rest/v1/cloud_saves?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers: { apikey: SB_KEY, Authorization: `Bearer ${tok}` } });
}
const labelOf = (lg: League) => `${lg.season - 1}–${String(lg.season).slice(2)}${lg.userTid ? ' · ' + (lg.teams[lg.userTid]?.name ?? '') : ''}`;

/** Copies one league to the account. */
export async function acctUpload(lg: League, id: string) {
  const u = currentUser();
  if (!u || id.startsWith('online-')) return;
  acctStatus.busy = true; notify();
  try {
    await upsert({ user_id: u.id, id, name: (lg as any).saveName ?? 'League', label: labelOf(lg), data: await pack(lg), updated_at: new Date().toISOString() });
    acctStatus.ready = true; acctStatus.last = Date.now(); acctStatus.error = null;
  } catch (e: any) {
    if (missing(e)) acctStatus.ready = false; else acctStatus.error = e?.message ?? String(e);
  } finally { acctStatus.busy = false; notify(); }
}
/** The account's saves (newest first); null when the account storage is not set up on the server yet. */
export async function acctList(): Promise<AcctSave[] | null> {
  if (!currentUser()) return [];
  try {
    const rows = await select('cloud_saves', 'select=id,name,label,updated_at&order=updated_at.desc');
    acctStatus.ready = true; notify();
    return rows as AcctSave[];
  } catch (e) {
    if (missing(e)) { acctStatus.ready = false; notify(); return null; }
    throw e;
  }
}
/** Brings an account save into this browser (replacing the local copy of the same save) and returns its slot id. */
export async function acctDownload(id: string): Promise<string> {
  const rows = await select('cloud_saves', `select=data&id=eq.${encodeURIComponent(id)}`);
  if (!rows?.[0]) throw new Error('That save is no longer in your account.');
  const lg = await unpack(rows[0].data) as League;
  if (!(await saveLeague(lg, id))) throw new Error('The browser did not allow saving.');
  setSlot(id);
  return id;
}
export async function acctDelete(id: string) { await del(id); }
/** After signing in: copies this device's saves that the account does not have yet (or has older). */
export async function acctUploadAll() {
  const have = new Map(((await acctList()) ?? []).map(s => [s.id, Date.parse(s.updated_at)]));
  if (acctStatus.ready === false) return 0;
  let n = 0;
  for (const s of await listSaves()) {
    if (s.id.startsWith('online-') || (have.get(s.id) ?? 0) >= s.updated) continue;
    const lg = await loadLeague(s.id);
    if (lg) { await acctUpload(lg, s.id); n++; }
  }
  return n;
}

// after a local save: copy to the account, at most every 20 seconds, always the newest state
let pending: { lg: League; id: string } | null = null, timer: any = null;
saveHooks.push((lg, id) => {
  if (!currentUser() || acctStatus.ready === false || id.startsWith('online-')) return;
  pending = { lg, id };
  if (timer) return;
  const wait = Math.max(2000, 20000 - (Date.now() - acctStatus.last));
  timer = setTimeout(async () => { timer = null; const p = pending; pending = null; if (p) await acctUpload(p.lg, p.id); }, wait);
});
// leaving the page: send what is waiting
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { if (pending && !timer) return; if (pending) { clearTimeout(timer); timer = null; const p = pending; pending = null; acctUpload(p.lg, p.id); } });
