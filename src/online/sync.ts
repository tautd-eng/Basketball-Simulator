// Online league: the host's browser runs the league; everyone else sends commands and gets each new version.
import { League } from '../types';
import { select, insert, update, rpc, pack, unpack, currentUser } from './client';
import { apply, setCommandSink, Envelope } from '../league/commands';
import { draftOnClock, draftAdvance, expOnClock, expAdvance } from '../league/offseason';
import { fantasyOnClock, fantasyAdvance } from '../league/fantasy';
import { saveHooks } from '../api';

export interface OLeague { id: string; name: string; code: string; host: string; version: number; applied_upto: number; status: string; updated_at?: string; on_clock?: string | null; clock_until?: string | null }
export interface OMember { user_id: string; name: string; tid: string | null; role: 'host' | 'player'; done: boolean; seen_at: string; want_tid?: string | null }
export interface Ctx { league: OLeague; members: OMember[]; me: OMember; role: 'host' | 'player'; version: number; lastCmd: number; lg: League; error?: string; sent: number; failed: Envelope[]; publishing?: boolean; lastPublish?: number }

let ctx: Ctx | null = null;
const listeners = new Set<() => void>();
export const onlineCtx = () => ctx;
export function subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
const emit = () => { (globalThis as any).__onlineRole = ctx?.role ?? null; for (const f of listeners) try { f(); } catch { /* ignore */ } };
/** The app shows this league (a new version arrived) – set by the app. */
let replaceLeague: (lg: League) => void = () => {};
let refreshUi: () => void = () => {};
/** Host: when the commands queue was last read (the pick clock waits for a read after its deadline). */
let pulledAt = 0;
export const lastPull = () => pulledAt;
let statusOf: (lg: League) => string = () => '';
export function bindApp(o: { replace: (lg: League) => void; refresh: () => void; status: (lg: League) => string }) { replaceLeague = o.replace; refreshUi = o.refresh; statusOf = o.status; }

export const slotOf = (id: string) => 'online-' + id;
const clean = (lg: League) => { const c: any = { ...lg }; delete c.online; delete c.userTid; return c; };
/** Where the league is: a new step begins (and nobody is done) when this changes. */
const stepKey = (lg: any) => [lg.season, lg.phase, lg.day, lg.off?.step, lg.fa?.stage, lg.draftDay?.picks?.length ?? 0, lg.draftDay?.stage, lg.previewOpen ?? ''].join('|');

export async function myLeagues() {
  const u = currentUser(); if (!u) return [];
  return (await select('members', `select=tid,role,league_id,leagues(id,name,code,version,status,host,updated_at)&user_id=eq.${u.id}`)) as any[];
}

export async function createOnline(lg: League, name: string, memberName: string) {
  if (!lg.userTid) throw new Error('Pick your team first (Players & teams) – you will run it in the online league.');
  const st = statusOf(lg);
  const l = await rpc('create_league', { p_name: name, p_tid: lg.userTid, p_member_name: memberName, p_data: await pack({ ...clean(lg), humans: [lg.userTid] }), p_status: st });
  return (Array.isArray(l) ? l[0] : l) as OLeague;
}
export async function joinOnline(code: string, memberName: string) { return (await rpc('join_league', { p_code: code, p_member_name: memberName })) as string; }
/** 'set' – the team is his now; 'requested' – a switch waiting for the commissioner (host). */
export async function claimTeam(id: string, tid: string): Promise<'set' | 'requested'> { const r = await rpc('claim_team', { p_league: id, p_tid: tid }); return r === 'requested' ? 'requested' : 'set'; }
export async function cancelTeamRequest() { if (!ctx) return; await rpc('cancel_team_request', { p_league: ctx.league.id }); await tick(true); }
/** The server has the approval rules (online/team-lock.sql run in Supabase): switches wait for the host. */
let lockOn: boolean | null = null;
export const teamLockOn = () => !!lockOn;
export async function deleteOnline(id: string) { await rpc('delete_league', { p_league: id }); }
export async function leagueInfo(id: string) {
  const [l] = await select('leagues', `id=eq.${id}&select=*`);
  const q = (cols: string) => select('members', `league_id=eq.${id}&select=${cols}&order=role.asc,name.asc`);
  let members: OMember[];
  if (lockOn === false) members = await q('user_id,name,tid,role,done,seen_at');
  else try { members = await q('user_id,name,tid,role,done,seen_at,want_tid'); lockOn = true; }
  catch { members = await q('user_id,name,tid,role,done,seen_at'); lockOn = false; }
  return { league: l as OLeague, members };
}

/** Open a league: download it, set up who plays what, and start following it. */
export async function openOnline(id: string): Promise<League> {
  const u = currentUser(); if (!u) throw new Error('Sign in first.');
  const { league, members } = await leagueInfo(id);
  if (!league) throw new Error('League not found (or you are not in it).');
  const me = members.find(m => m.user_id === u.id)!;
  if (!me?.tid) throw new Error('Pick a team first.');
  const [st] = await select('league_state', `league_id=eq.${id}&select=version,data`);
  const lg = await unpack(st.data) as League;
  const role = league.host === u.id ? 'host' : 'player';
  ctx = { league, members, me, role, version: st.version, lastCmd: league.applied_upto, lg, sent: 0, failed: [] };
  prepare(lg);
  if (role === 'player') await reapplyMine(lg);
  else await pullCommands();
  setCommandSink(role === 'player' ? send : null);
  lastKey = stepKey(lg);
  startPolling();
  emit();
  return ctx.lg;
}
export function closeOnline() { stopPolling(); setCommandSink(null); ctx = null; emit(); }

function prepare(lg: League) {
  if (!ctx) return;
  (lg as any).online = { id: ctx.league.id, role: ctx.role };
  lg.userTid = ctx.me.tid;
  lg.humans = ctx.members.map(m => m.tid).filter(Boolean) as string[];
  ctx.lg = lg;
}

/** Host on several devices: load the newest published state and continue from it. */
async function hostResync(league: any) {
  if (!ctx) return;
  const c = ctx;
  const [st] = await select('league_state', `league_id=eq.${c.league.id}&select=version,data`);
  if (!st || st.version <= c.version) return;
  const lg = await unpack(st.data) as League;
  c.version = st.version; c.lastCmd = league.applied_upto ?? c.lastCmd; c.league = league;   // moves after that are pulled again
  prepare(lg);
  lastKey = stepKey(lg);
  replaceLeague(lg);
}

/** A player's own moves the host has not taken in yet: shown on his screen until they are. */
async function reapplyMine(lg: League) {
  if (!ctx) return;
  const mine = await select('commands', `league_id=eq.${ctx.league.id}&user_id=eq.${ctx.me.user_id}&id=gt.${ctx.league.applied_upto}&select=id,tid,cmd&order=id.asc`) as any[];
  for (const c of mine) apply(lg, { cmd: c.cmd, tid: c.tid, at: 0 });
}

/** Player: a move goes to the host (it is already on his own screen). */
// ---- draft relay: with the host away, the person who just picked moves the draft on to the next person's pick
// (the computer teams' picks in between are made in his browser). Needs relay_pick on the server (online/draft_relay.sql).
let relayOn: boolean | null = null;
let clockFns: { timeLeft: (lg: League) => number | null; gmPick: (lg: League) => void; startClock: (lg: League) => void } | null = null;
export function setClockFns(f: typeof clockFns) { clockFns = f; }
/** Seconds left on the pick clock (null: no clock), for the server's copy of the deadline. */
const clockLeft = (lg: League) => { const ms = clockFns?.timeLeft(lg); return ms == null ? null : Math.max(0, Math.round(ms / 1000)); };
const PICK_CMDS = new Set(['draftPick', 'expPick', 'fantasyPick']);
/** The team on the clock in any of the drafts (rookie, expansion, fantasy). */
export function clockTid(lg: League): string | null {
  if (lg.phase === 'fantasy') return fantasyOnClock(lg)?.tid ?? null;
  if (lg.phase !== 'draft') return null;
  const e = lg.draftDay?.exp;
  if (e && !e.done) return expOnClock(lg)?.nt ?? null;
  return draftOnClock(lg)?.tid ?? null;
}
/** …when a person runs it (only then can its owner move the draft on without the host). */
export function humanOnClock(lg: League): string | null {
  const t = clockTid(lg);
  return t && (lg.humans ?? []).includes(t) ? t : null;
}
const HOST_AWAY_MS = 3 * 60000;
/** What a person who is not on the clock waits for (shown in the draft rooms). */
export function draftWaitText(lg: League) {
  const t = clockTid(lg);
  if (!t) return 'Waiting for the host to move the draft on.';
  const name = lg.teams[t]?.name ?? t;
  if (humanOnClock(lg)) return `Waiting for the ${name} to pick – their pick moves the draft on, even with the host away.`;
  return `The ${name} (computer) are on the clock – the host moves the draft on.`;
}
export function hostAway() {
  const h = ctx?.members.find(m => m.role === 'host');
  return !!h && Date.now() - new Date(h.seen_at).getTime() > HOST_AWAY_MS;
}
/** The computer teams pick until a person is on the clock (or the draft ends). */
function aiPicksToNextPerson(lg: League) {
  if (lg.phase === 'fantasy') fantasyAdvance(lg);
  else if (lg.draftDay?.exp && !lg.draftDay.exp.done) expAdvance(lg, 'user');
  else draftAdvance(lg, 'user');
}
/** After a pick: the computer teams pick up to the next person, his clock starts, and the state goes out. */
async function sendOn(lg: League, from: number) {
  const c = ctx!;
  aiPicksToNextPerson(lg);
  clockFns?.startClock(lg);
  const next = humanOnClock(lg);
  await rpc('relay_pick', { p_league: c.league.id, p_from: from, p_data: await pack(clean(lg)), p_status: statusOf(lg), p_on_clock: next, p_clock_left: next ? clockLeft(lg) : null });
  await tick(true);   // take the new state as everyone will see it
}
/** Any member, with the host away: the person on the clock ran out of time – his GM picks and the draft moves on. */
let enforcing = false;
async function enforceClock() {
  const c = ctx;
  const until = (c?.league as any)?.clock_until;
  if (!c || c.role !== 'player' || enforcing || relayOn === false || !until || !hostAway()) return;
  if (Date.now() < new Date(until).getTime() + 5000) return;   // a few seconds' grace for clocks that differ
  enforcing = true;
  try {
    const [st] = await select('league_state', `league_id=eq.${c.league.id}&select=version,data`);
    const lg = await unpack(st.data) as League;
    lg.humans = c.members.map(m => m.tid).filter(Boolean) as string[];
    if (!clockFns || clockTid(lg) !== (c.league as any).on_clock) return;
    clockFns.gmPick(lg);
    await sendOn(lg, st.version);
  } catch (e: any) {
    if (/relay_pick|function|schema cache/i.test(e?.message ?? '')) relayOn = false;
  } finally { enforcing = false; }
}

/** Make the pick on the newest state, run the computer picks after it and send it out. False: leave it to the host. */
async function relayPick(env: Envelope): Promise<boolean> {
  const c = ctx;
  if (!c || c.role !== 'player' || relayOn === false) return false;
  try {
    const [st] = await select('league_state', `league_id=eq.${c.league.id}&select=version,data`);
    const lg = await unpack(st.data) as League;
    lg.humans = c.members.map(m => m.tid).filter(Boolean) as string[];
    if (clockTid(lg) !== env.tid) return false;
    if (!apply(lg, env).ok) return false;
    await sendOn(lg, st.version);
    return true;
  } catch (e: any) {
    if (/relay_pick|function|schema cache/i.test(e?.message ?? '')) relayOn = false;   // not set up on the server
    return false;
  }
}

function send(env: Envelope) {
  if (PICK_CMDS.has(env.cmd.t) && hostAway()) {
    relayPick(env).then(ok => { if (!ok) sendCmd(env); });
    return;
  }
  sendCmd(env);
}
function sendCmd(env: Envelope) {
  if (!ctx) return;
  const c = ctx;
  insert('commands', { league_id: c.league.id, tid: env.tid, cmd: env.cmd })
    .then(() => { c.sent++; emit(); })
    .catch(e => { c.failed.push(env); c.error = `A move did not reach the host: ${e.message}`; emit(); });
}
export async function resendFailed() {
  if (!ctx) return;
  const f = ctx.failed; ctx.failed = []; ctx.error = undefined;
  for (const env of f) send(env);
}

/** Host, before moving the league on: take every move the others have sent so far (rotations, offers…). */
export async function hostCatchUp() {
  if (!ctx || ctx.role !== 'host') return;
  try { if (await pullCommands()) refreshUi(); } catch { /* offline for a moment: the regular poll catches up */ }
}
/**
 * Host, before he moves the draft on: is the league on the server newer than his screen (a member's pick moved it
 * on while the host looked away)? Then that state loads first and the move is not made – it would undo theirs.
 */
export async function hostFresh(): Promise<boolean> {
  const c = ctx;
  if (!c || c.role !== 'host') return true;
  markSeen(true);
  try {
    const { league } = await leagueInfo(c.league.id);
    if (league && league.version > c.version && !c.publishing) {
      await hostResync(league);
      c.error = 'The draft moved on while you were away (the others picked) – this screen now shows where it is.';
      emit();
      return false;
    }
  } catch { /* offline for a moment: the version check on publishing still guards */ }
  return true;
}
/** The league as this screen follows it now (a refresh may have replaced the object). */
export const onlineLeague = () => ctx?.lg ?? null;
/** A member, before he opens a game: the newest league first (the host may already be watching it – then it is that game). */
export async function followerFresh() {
  if (!ctx || ctx.role !== 'player') return;
  try { await tick(true); } catch { /* offline for a moment */ }
}
/** Host: apply the moves the others sent. */
async function pullCommands() {
  if (!ctx || ctx.role !== 'host') return 0;
  let n = 0;
  // in pages of 500 until none are left: after the host was away there can be many
  for (let page = 0; page < 40; page++) {
    const rows = await select('commands', `league_id=eq.${ctx.league.id}&id=gt.${ctx.lastCmd}&select=id,tid,cmd,user_id&order=id.asc&limit=500`) as any[];
    for (const r of rows) {
      // a person acts only for the team he runs now
      const m = ctx.members.find(x => x.user_id === r.user_id);
      if (m?.tid === r.tid) apply(ctx.lg, { cmd: r.cmd, tid: r.tid, at: 0 });
      ctx.lastCmd = r.id;
    }
    n += rows.length;
    if (rows.length < 500) break;
  }
  return n;
}

let lastKey = '';
let pubTimer: any = null;
/** Host: send the league out (after his own moves and every simulation step). */
/** The host changed the league outside a command (e.g. the pick clock): redraw and send it out. */
export function hostChanged() { refreshUi(); schedulePublish(1000); }
export function schedulePublish(delay = 1500) {
  if (!ctx || ctx.role !== 'host') return;
  clearTimeout(pubTimer);
  pubTimer = setTimeout(() => publish().catch(e => { if (ctx) { ctx.error = e.message; emit(); } }), delay);
}
export async function publish() {
  if (!ctx || ctx.role !== 'host' || ctx.publishing) return;
  const c = ctx;
  c.publishing = true; emit();
  try {
    const key = stepKey(c.lg);
    const reset = key !== lastKey;
    let v: any;
    try {
      const args: any = { p_league: c.league.id, p_from: c.version, p_data: await pack(clean(c.lg)), p_applied: c.lastCmd, p_status: statusOf(c.lg), p_reset_done: reset };
      if (relayOn !== false) {
        try { v = await rpc('publish_state', { ...args, p_on_clock: humanOnClock(c.lg), p_clock_left: humanOnClock(c.lg) ? clockLeft(c.lg) : null }); relayOn = true; }
        catch (e: any) { if (!/p_on_clock|function|schema cache/i.test(e.message ?? '')) throw e; relayOn = false; }
      }
      if (relayOn === false) v = await rpc('publish_state', args);
    }
    catch (e: any) {
      if (!/moved on/.test(e.message ?? '')) throw e;
      // another device of the host published first: load its state instead of getting stuck
      const { league } = await leagueInfo(c.league.id);
      if (league) await hostResync(league);
      c.error = 'The league was moved on from another device of yours – this screen now shows that state.';
      return;
    }
    c.version = typeof v === 'number' ? v : +v;
    markSeen(true);
    lastKey = key; c.lastPublish = Date.now(); c.error = undefined;
    if (reset) for (const m of c.members) m.done = false;
  } finally { c.publishing = false; emit(); }
}
saveHooks.push((lg, id) => { if (ctx && ctx.role === 'host' && id === slotOf(ctx.league.id) && lg === ctx.lg) schedulePublish(); });

export async function setDone(done: boolean) {
  if (!ctx) return;
  await update('members', `league_id=eq.${ctx.league.id}&user_id=eq.${ctx.me.user_id}`, { done, seen_at: new Date().toISOString() });
  ctx.me.done = done; const m = ctx.members.find(x => x.user_id === ctx!.me.user_id); if (m) m.done = done; emit();
}
export async function hostSetMember(user: string, tid: string | null, remove = false) {
  if (!ctx) return;
  await rpc('host_set_member', { p_league: ctx.league.id, p_user: user, p_tid: tid, p_remove: remove });
  await tick(true);
}

// ---- following the league
let timer: any = null, busy = false, lastSeen = 0;
/** "I'm here": the others' relay only starts once the host has not been seen for a few minutes. */
function markSeen(force = false) {
  const c = ctx; if (!c || (!force && Date.now() - lastSeen < 30000)) return;
  lastSeen = Date.now();
  update('members', `league_id=eq.${c.league.id}&user_id=eq.${c.me.user_id}`, { seen_at: new Date().toISOString() }).catch(() => { lastSeen = 0; });
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx) { markSeen(true); tick(true).catch(() => {}); } });
function startPolling() { stopPolling(); timer = setInterval(() => tick().catch(e => { if (ctx) { ctx.error = e.message; emit(); } }), 6000); }
function stopPolling() { clearInterval(timer); timer = null; }
export async function tick(force = false) {
  if (!ctx || busy || (!force && typeof document !== 'undefined' && document.hidden && Date.now() % 4 !== 0)) return;
  busy = true;
  const c = ctx;
  markSeen();   // first: a slow answer below must not make the host look away
  try {
    const { league, members } = await leagueInfo(c.league.id);
    if (!league) { c.error = 'You are no longer in this league.'; return; }
    c.league = league; c.members = members;
    const me = members.find(m => m.user_id === c.me.user_id);
    if (!me) { c.error = 'The host removed you from this league.'; return; }
    const teamChanged = me.tid !== c.me.tid;
    c.me = me;
    if (c.role === 'host') {
      // the same host account moved the league on from another device (a phone, another browser): take its state
      if (league.version > c.version && !c.publishing) await hostResync(league);
      // the host moved himself to another team: run that one from now on (the old one goes to its GM)
      if (teamChanged && me.tid) { c.lg.userTid = me.tid; refreshUi(); schedulePublish(1000); }
      c.lg.humans = members.map(m => m.tid).filter(Boolean) as string[];
      (c.lg as any).gmNames = Object.fromEntries(members.filter(m => m.tid).map(m => [m.tid, m.name || 'player']));   // GM history and awards use the nicks
      const n = await pullCommands();
      pulledAt = Date.now();
      if (n) { refreshUi(); schedulePublish(4000); }
    } else if (league.version > c.version || teamChanged) {
      const [st] = await select('league_state', `league_id=eq.${c.league.id}&select=version,data`);
      const lg = await unpack(st.data) as League;
      c.version = st.version;
      prepare(lg);
      await reapplyMine(lg);
      replaceLeague(lg);
    }
    if (c.role === 'player') enforceClock();
    c.error = c.failed.length ? c.error : undefined;
  } finally { busy = false; emit(); }
}
