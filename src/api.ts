// Thin control layer between the UI and the league: advancing time in chunks
// (so the page stays responsive) and saving to the browser.
import { staffOpen } from './league/coach';
import { cleanRosters, removeStrayCopies } from './roster';
import { athOf, staOf } from './athletic';
import { League } from './types';
import { bioOf, isRookie } from './players';
import { expireAiOffers } from './league/proposals';
import { H } from './data';
import { simDay, awaitingPlayoffs, currentRound, checkRosters, seasonGames } from './league/league';
import { migrateChem } from './league/chemistry';
import { freeUnpickedAbroad } from './league/fantasy';
import { repairSharedCoaches } from './league/coach';
import { initDraft, draftAdvance, enterFreeAgency, faStage, startSeason, offStep, offStaff, offStaffClose, offRetire, offDevelop, rosterProblems, softCapLeague } from './league/offseason';
import { fantasyAdvance } from './league/fantasy';
import { registerClones } from './league/classes';
import { registerNew2027 } from './rosters2027';
import { deadlineDay } from './ai/trades';

export type Target = 'day' | 'week' | 'deadline' | 'playoffs' | 'round' | 'seasonEnd' | 'nextSeason' | 'years5';

const tick = () => new Promise(r => setTimeout(r, 0));

/** One unit of progress; returns false when it cannot move (league ended). */
export function stepOnce(lg: League): boolean {
  if (lg.ended) return false;
  if (lg.phase === 'fantasy') { fantasyAdvance(lg, true); return true; }
  if (lg.phase === 'regular' || lg.phase === 'playoffs') { lg.previewOpen = null; simDay(lg); return true; }
  if (lg.phase === 'draft') {
    const st = offStep(lg);
    if (st === 'recap') offStaff(lg);
    else if (st === 'staff') { if (staffOpen(lg)) offStaffClose(lg); else offRetire(lg); }
    else if (st === 'retire') offDevelop(lg);
    else if (!lg.draftDay || lg.draftDay.year !== lg.season) initDraft(lg);
    else if (!lg.draftDay.done) draftAdvance(lg, 'all');
    else enterFreeAgency(lg);
    return !lg.ended;
  }
  if (lg.phase === 'offseason') { enterFreeAgency(lg); return !lg.ended; } // saves from older versions
  if (lg.phase === 'freeagency') {
    if (lg.fa && lg.fa.stage === 1 && !lg.fa.sumSeen) lg.fa.sumSeen = true; // past the decisions summary
    else if (lg.fa && waveUnseen(lg)) (lg.fa.waveSeen ??= {})[lg.userTid ?? '-'] = lg.fa.stage - 1; // past the results of the last wave
    else if (lg.fa && lg.fa.stage <= 3) faStage(lg); else startSeason(lg);
    return true;
  }
  return false;
}

/** The last wave's results screen not yet seen by the team being played (stage 2–4). */
export function waveUnseen(lg: League): boolean {
  const fa = lg.fa;
  return !!fa && fa.stage >= 2 && fa.stage <= 4 && (fa.waveSeen?.[lg.userTid ?? '-'] ?? 0) < fa.stage - 1;
}

/**
 * Moves the league on. A long sim that would run past the trade deadline stops on deadline day (the last day
 * to trade) when people run teams, so nobody skips it by accident: then it returns 'deadline'.
 */
export async function advance(lg: League, target: Target, onProgress: () => void, shouldStop: () => boolean): Promise<'deadline' | 'roster' | void> {
  // a person's team that breaks the roster rules (over 15, over the hard cap) does not play until he fixes it
  if (lg.phase === 'regular' && rosterProblems(lg).length) return 'roster';
  if (target === 'day') { stepOnce(lg); onProgress(); return lg.phase === 'regular' && rosterProblems(lg).length ? 'roster' : undefined; }
  const guardDeadline = target !== 'deadline' && lg.phase === 'regular' && lg.day < deadlineDay(lg) && !lg.settings?.noDeadlineStop && !!(lg.userTid || lg.humans?.length);
  let hitDeadline = false, hitRoster = false;
  const startSeason = lg.season;
  const startDay = lg.day;
  const startPhase = lg.phase;
  const startRound = currentRound(lg);
  const done = (): boolean => {
    if (lg.ended) return true;
    if (guardDeadline && lg.phase === 'regular' && lg.day >= deadlineDay(lg) && !awaitingPlayoffs(lg)) return hitDeadline = true;
    if (lg.phase === 'regular' && rosterProblems(lg).length) return hitRoster = true;
    switch (target) {
      // a week never runs past the end of the regular season (the awards screen) into the playoffs
      // …nor through a checkpoint: the trade deadline (above), the end of the regular season, the end of a playoff round
      case 'week': return lg.day >= startDay + 7 || lg.phase !== startPhase || awaitingPlayoffs(lg) || (lg.phase === 'playoffs' && currentRound(lg) !== startRound);
      case 'deadline': return lg.phase !== 'regular' || lg.day >= deadlineDay(lg) || awaitingPlayoffs(lg);
      case 'playoffs': return lg.phase !== 'regular' || awaitingPlayoffs(lg);
      case 'round': return lg.phase !== 'playoffs' || currentRound(lg) !== startRound;
      case 'seasonEnd': return lg.phase === 'draft';
      case 'nextSeason': return lg.season > startSeason && lg.phase === 'regular';
      case 'years5': return lg.season >= startSeason + 5 && lg.phase === 'regular';
    }
  };
  let n = 0;
  let last = performance.now(), shown = last;
  // running through a whole year: the GM handles the user's own free agents (re-signs those worth keeping)
  (lg as any)._auto = target === 'nextSeason' || target === 'years5';
  while (!done()) {
    if (shouldStop()) break;
    if (!stepOnce(lg)) break;
    n++;
    // the page stays responsive (a breath every 120 ms), but the whole screen is redrawn only twice a second:
    // redrawing it after every slice took about as long as the simulation itself
    if (performance.now() - last > 120) { if (performance.now() - shown > 500) { onProgress(); shown = performance.now(); } await tick(); last = performance.now(); }
  }
  delete (lg as any)._auto;
  onProgress();
  if (hitRoster) return 'roster';
  if (hitDeadline) return 'deadline';
}

// ------------------------------------------------------------ persistence
// Several saved leagues ("slots") in one IndexedDB store; a small index lists them.
const DB = 'nba-istorija', STORE = 'lyga', META = 'slots';
export interface SaveInfo { id: string; name: string; updated: number; label: string; backup?: string; /** the team it is played with, for its emblem in the menus */ tid?: string; abbr?: string; team?: string; rec?: string }
let slot = (() => { try { return localStorage.getItem('nba-slot') || 'current'; } catch { return 'current'; } })();
export const currentSlot = () => slot;
export function setSlot(id: string) { slot = id; try { localStorage.setItem('nba-slot', id); } catch { /* per-tab only */ } }
export const newSlotId = () => 's' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);

function openDb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function get<T>(key: string): Promise<T | null> {
  const db = await openDb();
  return await new Promise((res, rej) => {
    const r = db.transaction(STORE).objectStore(STORE).get(key);
    r.onsuccess = () => res((r.result as T) ?? null);
    r.onerror = () => rej(r.error);
  });
}
async function put(key: string, v: any) {
  const db = await openDb();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(v, key);
    tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
  });
}
async function del(key: string) {
  const db = await openDb();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
  });
}
const labelOf = (lg: League) => `${lg.season - 1}–${String(lg.season).slice(2)}${lg.userTid ? ` · ${lg.teams[lg.userTid]?.name ?? lg.userTid}` : ''}`;
const whoOf = (lg: League) => { const t = lg.userTid ? lg.teams[lg.userTid] : null; return t ? { tid: t.tid, abbr: t.abbr, team: t.name, rec: t.w + t.l ? `${t.w}–${t.l}` : undefined } : {}; };
const startLabel = (lg: League) => { const y = lg.start ?? 1980; return `${y - 1}–${String(y).slice(2)}`; };
export const defaultName = (lg: League) => (lg.userTid ? `${lg.teams[lg.userTid]?.name ?? lg.userTid} – from ${startLabel(lg)}` : `League from ${startLabel(lg)}`);

/** All saves, newest first (older single-save data shows up as one slot). */
export async function listSaves(): Promise<SaveInfo[]> {
  try {
    let meta = await get<SaveInfo[]>(META);
    if (!meta) {
      meta = [];
      const old = await get<League>('current');
      if (old) { meta.push({ id: 'current', name: (old as any).saveName ?? defaultName(old), updated: Date.now(), label: labelOf(old), ...whoOf(old) }); await put(META, meta); }
    }
    return [...meta].sort((a, b) => b.updated - a.updated);
  } catch { return []; }
}
async function upsertMeta(info: SaveInfo) {
  const meta = (await listSaves()).filter(x => x.id !== info.id);
  meta.push(info);
  await put(META, meta);
}
/** Called after every successful local save (the cloud copy hooks in here). */
export const saveHooks: ((lg: League, id: string) => void)[] = [];
export async function saveLeague(lg: League, id = slot): Promise<boolean> {
  try {
    (lg as any).saveName ??= defaultName(lg);
    const bk = needsBackup(lg, id);
    if (bk) (lg as any).backupS = lg.season;
    await put(id, JSON.parse(JSON.stringify(lg)));
    if (bk) await backup(lg, id);
    await upsertMeta({ id, name: (lg as any).saveName, updated: Date.now(), label: labelOf(lg), ...whoOf(lg) });
    for (const h of saveHooks) try { h(lg, id); } catch { /* never block saving */ }
    return true;
  } catch { return false; }
}
// ---- automatic backups: a copy of every league once a season (when the regular season starts); the last 3 are kept
const BK_KEEP = 3;
const isBackup = (id: string) => id.startsWith('bk-');
const needsBackup = (lg: League, id: string) => !isBackup(id) && lg.phase === 'regular' && (lg as any).backupS !== lg.season && lg.history.length > 0;
async function backup(lg: League, id: string) {
  try {
    const copy = JSON.parse(JSON.stringify(lg));
    delete copy.online;                                   // a backup always opens as an ordinary league in this browser
    const sl = `${lg.season - 1}–${String(lg.season).slice(2)}`;
    copy.saveName = `${(lg as any).saveName} – backup ${sl}`;
    const bid = `bk-${lg.season}-${id}`;
    await put(bid, copy);
    await upsertMeta({ id: bid, name: copy.saveName, updated: Date.now(), label: labelOf(lg), backup: id, ...whoOf(lg) });
    const mine = (await listSaves()).filter(x => x.backup === id).sort((a, b) => b.updated - a.updated);
    for (const old of mine.slice(BK_KEEP)) await deleteSave(old.id);
  } catch { /* a failed backup never blocks saving */ }
}

import { awardLabel } from './ui/player';
/** Older saves: award names from the Lithuanian version. */
const AWARD_EN: Record<string, string> = { 'čempionas': 'Champion', 'Finalo MVP': 'Finals MVP', '6-as žaidėjas': '6MOY' };
function migrate(lg: League) {
  registerNew2027();
  registerClones(lg);
  // older saves: athleticism for everyone (his peak, aged to now)
  for (const p of Object.values(lg.players)) athOf(p, lg.season);
  // older saves: stamina from the real data (it used to be a random draw)
  if (!(lg as any).staV) { for (const p of Object.values(lg.players)) p.endur = staOf(p.id); (lg as any).staV = 1; }
  // older saves: superstars who ran away above the real history's best are drawn back toward it (once)
  softCapLeague(lg);
  // rosters: each player listed once, and only on his own team (an older save could list a player twice)
  cleanRosters(lg);
  for (const p of Object.values(lg.players) as any[]) {
    if (!p.awards?.length) continue;
    p.awards = p.awards.map((a: string) => { const m = /^(\d{4}) (.*)$/.exec(a); if (!m) return a; if (AWARD_EN[m[2]]) return `${m[1]} ${AWARD_EN[m[2]]}`; return /[ąčęėįšųūž]/i.test(m[2]) ? `${m[1]} ${awardLabel(m[2])}` : a; });
  }
  // older saves: players the data has no birth date for were born in 1960 (a 52-year-old rookie) – estimate one
  for (const p of Object.values(lg.players) as any[]) {
    if (p.born !== 1960) continue;
    const base = p.id.split('~')[0], hp = (H.players as any)[base];
    if (hp?.b) continue;
    p.born = bioOf(base, hp, p.draft?.year ?? lg.season).born;
  }
  // lower hard caps are gone (they left no room to keep your own players): such leagues move to 150%
  if (lg.settings && typeof (lg.settings as any).hardCap === 'number' && (lg.settings as any).hardCap < 1.5) delete (lg.settings as any).hardCap;
  removeStrayCopies(lg); // older saves: copies of real players on the opening rosters
  migrateChem(lg, seasonGames(lg)); // older saves: chemistry from the career lines
  expireAiOffers(lg); // offers left open past the trade deadline by older versions
  checkRosters(lg); // older saves: duplicate names, players on two rosters
  repairSharedCoaches(lg); // older saves: one coach on several teams (a coach id given out twice)
  if (lg.fantasy?.done) freeUnpickedAbroad(lg); // older saves: overseas players nobody picked in the fantasy draft kept the rights of their old teams
  fixEntered(lg); // older saves: players brought over early kept their real debut year as their first season here
  // older saves: the opening contracts marked every player as on his first (rookie) deal
  if (!(lg as any).rookieFix) {
    for (const p of Object.values(lg.players) as any[]) {
      if (!p.contract?.rookie || p.contract.exp <= lg.start) continue;
      const first = p.draft?.year ? p.draft.year + 1 : null;
      const age = lg.start - (p.born ?? lg.start - 25);
      if (p.entered === lg.start && (first ? lg.start - first >= 3 : age >= 24)) delete p.contract.rookie;
    }
    (lg as any).rookieFix = 1;
  }
}
/**
 * Players who came over from abroad before their real debut (after a fantasy draft, or called over by their team) were
 * marked as entering the league in the real year: rookies again in their fourth season, on a beginner's minimum until then.
 */
function fixEntered(lg: League) {
  const now = lg.phase === 'regular' || lg.phase === 'playoffs' || lg.phase === 'freeagency' || lg.phase === 'fantasy' ? lg.season : lg.season + 1;
  let n = 0;
  for (const p of Object.values(lg.players) as any[]) {
    if (p.retired) continue;
    const first = (p.career ?? []).reduce((a: number, c: any) => (c.gp > 0 ? Math.min(a, c.s) : a), p.cur?.gp > 0 ? lg.season : Infinity);
    const e = Math.min(p.entered, first, p.stash || p.prospect ? Infinity : now);
    if (e < p.entered) { p.entered = e; n++; }
  }
  if (!n) return;
  // … and this season's rookie race without them
  const notRookie = (pid: string) => { const p = lg.players[pid]; return !!p && !isRookie(p, lg.season, lg.start); };
  const ld = (lg as any).ladder;
  if (ld?.s === lg.season && ld.rk?.roy) for (const pid of Object.keys(ld.rk.roy)) if (notRookie(pid)) delete ld.rk.roy[pid];
  for (const it of ((lg as any).feed ?? []) as any[]) {
    if (it.k !== 'ladder' || it.s !== lg.season || !it.d?.rows?.roy?.some((r: any) => notRookie(r[0]))) continue;
    const was = lg.players[it.d.rows.roy[0][0]]?.name;
    it.d.rows.roy = it.d.rows.roy.filter((r: any) => !notRookie(r[0]));
    const top = lg.players[it.d.rows.roy[0]?.[0]]?.name ?? '–';
    if (was && typeof it.text === 'string') it.text = it.text.replace(`Rookie: ${was}`, `Rookie: ${top}`);
  }
}
export async function loadLeague(id = slot): Promise<League | null> {
  try { const lg = await get<League>(id); if (lg) migrate(lg); return lg; } catch { return null; }
}
export async function deleteSave(id: string) {
  try {
    await del(id);
    const meta = (await listSaves()).filter(x => x.id !== id);
    await put(META, meta);
  } catch { /* storage unavailable */ }
}
export async function renameSave(id: string, name: string) {
  const lg = await loadLeague(id);
  if (!lg) return;
  (lg as any).saveName = name;
  const was = (await listSaves()).find(s => s.id === id)?.updated;
  await saveLeague(lg, id);
  // a new name is not a new save: it keeps its place in the list (and “Continue” its league)
  if (was) await upsertMeta({ id, name, updated: was, label: labelOf(lg), ...whoOf(lg) });
}
export async function clearLeague() { await deleteSave(slot); }
