// The league's news feed: the stories worth a pop-up – big trades, star injuries, monthly power rankings,
// huge games, streaks, star signings, awards. Each story has a level (3 headline, 2 notable, 1 minor),
// a face or a logo, a short title and a line of text; the pop-ups and the news panel read them from here.
import type { League, GameResult } from '../types';
import { shownOvr } from '../data';
import { teamStrength } from '../ai/value';
import { computeAwards } from './awards';

export type FeedKind = 'trade' | 'injury' | 'power' | 'game' | 'streak' | 'sign' | 'award' | 'champ' | 'request' | 'draft' | 'retire' | 'ladder' | 'allstar';
export interface FeedItem {
  id: number; s: number; day: number; ph: string;
  k: FeedKind; lvl: 1 | 2 | 3;
  pid?: string; tid?: string;   // the face (a player) or the logo (a team) shown with it; clicking opens it
  title: string; text: string;
  d?: any;                      // what the story's own view needs: the game, the trade, the full rankings …
}
const MAX = 400;

export function pushFeed(lg: League, it: Omit<FeedItem, 'id' | 's' | 'day' | 'ph'>) {
  const L = lg as any;
  const f: FeedItem[] = (L.feed ??= []);
  L.feedSeq = (L.feedSeq ?? 0) + 1;
  f.push({ id: L.feedSeq, s: lg.season, day: lg.day, ph: lg.phase, ...it });
  if (f.length > MAX) f.splice(0, f.length - MAX);
}

const ovr = (lg: League, pid: string) => { const p = lg.players[pid]; return p ? shownOvr(p.z, p.id) : 0; };
const nick = (lg: League, tid: string) => lg.teams[tid]?.name ?? tid;

/** A trade: the best player in it decides how big the story is. */
export function feedTrade(lg: League, a: string, b: string, aPids: string[], bPids: string[], desc: string, ti?: number) {
  const all = [...aPids.map(pid => [pid, a] as const), ...bPids.map(pid => [pid, b] as const)].sort((x, y) => ovr(lg, y[0]) - ovr(lg, x[0]));
  const top = all[0];
  const o = top ? ovr(lg, top[0]) : 0;
  const lvl = o >= 85 ? 3 : o >= 79 ? 2 : 1;
  pushFeed(lg, {
    k: 'trade', lvl, pid: top?.[0], tid: top?.[1] ?? a,
    title: top ? `Trade: ${lg.players[top[0]].name} to the ${nick(lg, top[1])}` : `Trade: ${nick(lg, a)} and ${nick(lg, b)}`,
    text: desc, d: { ti },
  });
}

/** An injury: a star out for a while is a story; a long one for a team's best player is a headline. */
export function feedInjury(lg: League, pid: string, what: string, games: number, season: boolean, human: boolean) {
  const p = lg.players[pid]; if (!p?.tid) return;
  const o = ovr(lg, pid);
  const best = Math.max(...lg.teams[p.tid].roster.map(x => ovr(lg, x)));
  let lvl: 1 | 2 | 3 | 0 = 0;
  if (o >= 84 && (games >= 15 || season)) lvl = 3;
  else if (o >= 81 && (games >= 10 || season)) lvl = 2;
  else if (human && o >= 74 && games >= 10) lvl = 2;
  else if ((o >= 76 && games >= 8) || (o >= 72 && o >= best && games >= 10) || (human && games >= 4)) lvl = 1;
  if (!lvl) return;
  pushFeed(lg, { k: 'injury', lvl, pid, tid: p.tid, title: `${p.name} ${season ? 'out for the season' : `out ~${games} games`}`, text: `${nick(lg, p.tid)}: ${what}.`, d: { what, games, season, ovr: o, w: lg.teams[p.tid].w, l: lg.teams[p.tid].l } });
}

/** After every game: huge individual nights and streaks. */
export function feedGame(lg: League, res: GameResult) {
  const sides = [res.home, res.away];
  for (const [i, b] of sides.entries()) {
    const o = sides[1 - i];
    const won = b.pts > o.pts;
    for (const pl of b.players) {
      const s = pl.st, reb = s.orb + s.drb;
      const dd = [s.pts, reb, s.ast, s.stl, s.blk].filter(x => x >= 10).length;
      let lvl: 1 | 2 | 3 | 0 = 0, what = '';
      if (s.pts >= 60) { lvl = 3; what = `${s.pts} points`; }
      else if (s.pts >= 50) { lvl = 2; what = `${s.pts} points`; }
      else if (dd >= 4) { lvl = 3; what = 'a quadruple-double'; }
      else if (s.ast >= 20) { lvl = 2; what = `${s.ast} assists`; }
      else if (reb >= 25) { lvl = 2; what = `${reb} rebounds`; }
      else if (s.blk >= 10) { lvl = 2; what = `${s.blk} blocks`; }
      else if (dd >= 3 && s.pts >= 30 && s.pts + reb + s.ast >= 55) { lvl = 1; what = 'a big triple-double'; }
      else if (s.pts >= 45) { lvl = 1; what = `${s.pts} points`; }
      if (!lvl) continue;
      pushFeed(lg, {
        k: 'game', lvl, pid: pl.pid, tid: b.tid,
        title: `${pl.name}: ${what}`,
        text: `${s.pts} pts, ${reb} reb, ${s.ast} ast${s.stl >= 3 ? `, ${s.stl} stl` : ''}${s.blk >= 3 ? `, ${s.blk} blk` : ''} – ${won ? 'a win over' : 'a loss to'} the ${nick(lg, o.tid)}, ${b.pts}–${o.pts}${res.po ? ' (playoffs)' : ''}.`,
        d: { gid: res.id },
      });
    }
  }
}

/** After a regular-season game is counted (the records are up to date): streaks. */
export function feedStreak(lg: League, res: GameResult) {
  const sides = [res.home, res.away];
  for (const [i, b] of sides.entries()) {
    const o = sides[1 - i];
    const won = b.pts > o.pts;
    // streaks (regular season)
    const t = lg.teams[b.tid] as any;
    const st = t.strk && t.strk.s === lg.season ? t.strk : (t.strk = { s: lg.season, n: 0 });
    const prev = st.n;
    st.n = won ? (prev > 0 ? prev + 1 : 1) : (prev < 0 ? prev - 1 : -1);
    if (won && [10, 15, 20, 25, 30].includes(st.n)) pushFeed(lg, { k: 'streak', lvl: st.n >= 15 ? 3 : 2, tid: b.tid, title: `${nick(lg, b.tid)} win ${st.n} in a row`, text: `${t.w}–${t.l} after beating the ${nick(lg, o.tid)} ${b.pts}–${o.pts}.`, d: { gid: res.id } });
    if (!won && [10, 15, 20].includes(-st.n)) pushFeed(lg, { k: 'streak', lvl: 1, tid: b.tid, title: `${nick(lg, b.tid)} lose ${-st.n} straight`, text: `${t.w}–${t.l} after falling to the ${nick(lg, o.tid)} ${o.pts}–${b.pts}.`, d: { gid: res.id } });
    if (!won && prev >= 10) pushFeed(lg, { k: 'streak', lvl: 1, tid: o.tid, title: `${nick(lg, o.tid)} end the ${nick(lg, b.tid)}' ${prev}-game streak`, text: `${o.pts}–${b.pts}.`, d: { gid: res.id } });
  }
}

/** Power: roster strength early, more and more how they actually play (net rating per 100). */
function powerOf(lg: League, tid: string) {
  const t = lg.teams[tid] as any;
  const strength = teamStrength(lg, tid);
  const st = t.st, op = t.opp, gp = t.gp ?? 0;
  if (!st || !op || !gp) return strength;
  const poss = (x: any) => x.fga - x.orb + x.tov + 0.44 * x.fta;
  const pp = (poss(st) + poss(op)) / 2;
  const net = ((st.pts - op.pts) / Math.max(1, pp)) * 100;
  // the record counts too: a team that keeps winning is ranked like one
  const wp = (t.w + 1) / (t.w + t.l + 2) - 0.5;
  const w = Math.min(0.75, gp / 30);
  return (1 - w) * strength + w * (0.6 * net + 0.4 * wp * 30);
}

/** Once a month of the regular season (five times): the power rankings, with who moved. */
export function feedPower(lg: League, G: number) {
  const L = lg as any;
  const pr = L.pr && L.pr.s === lg.season ? L.pr : (L.pr = { s: lg.season, n: 0, rk: {} });
  if (pr.n >= 5) return;
  const act = Object.values(lg.teams).filter(t => t.active);
  const avgGp = act.reduce((a, t: any) => a + (t.w + t.l), 0) / Math.max(1, act.length);
  if (avgGp < (pr.n + 1) * G / 6) return;
  pr.n++;
  const rows = act.map(t => ({ tid: t.tid, p: powerOf(lg, t.tid), w: t.w, l: t.l })).sort((a, b) => b.p - a.p);
  const old: Record<string, number> = pr.rk;
  const mv = (tid: string, i: number) => old[tid] ? old[tid] - (i + 1) : 0;
  const arrow = (d: number) => d > 0 ? ` ▲${d}` : d < 0 ? ` ▼${-d}` : '';
  const top = rows.slice(0, 5).map((r, i) => `${i + 1}. ${nick(lg, r.tid)} (${r.w}–${r.l})${arrow(mv(r.tid, i))}`).join(' · ');
  let riser = '', faller = '';
  if (Object.keys(old).length) {
    const m = rows.map((r, i) => ({ r, d: mv(r.tid, i) }));
    const up = m.reduce((a, b) => b.d > a.d ? b : a), dn = m.reduce((a, b) => b.d < a.d ? b : a);
    if (up.d >= 4) riser = ` Biggest riser: ${nick(lg, up.r.tid)} (${arrow(up.d).trim()}).`;
    if (dn.d <= -4) faller = ` Biggest drop: ${nick(lg, dn.r.tid)} (${arrow(dn.d).trim()}).`;
  }
  const mine = lg.userTid ? rows.findIndex(r => r.tid === lg.userTid) : -1;
  const me = mine >= 5 ? ` Your ${nick(lg, lg.userTid!)}: No. ${mine + 1}${arrow(mv(lg.userTid!, mine))}.` : '';
  pr.rk = Object.fromEntries(rows.map((r, i) => [r.tid, i + 1]));
  pushFeed(lg, { k: 'power', lvl: 2, tid: rows[0].tid, title: `Power rankings, month ${pr.n}: ${nick(lg, rows[0].tid)} on top`, text: `${top}.${riser}${faller}${me}`, d: { n: pr.n, rows: rows.map((r, i) => [r.tid, r.w, r.l, mv(r.tid, i), Math.round(r.p * 10) / 10]) } });
}

/**
 * The award races: every ~seventh of the season from a fifth of it on, the ladder – MVP, defense, rookies,
 * sixth man, most improved – as the votes would go today, with who moved since the last one.
 */
export const LADDER = { from: 0.2, every: 0.12, max: 6 };
export function feedLadder(lg: League, G: number) {
  const L = lg as any;
  const ld = L.ladder && L.ladder.s === lg.season ? L.ladder : (L.ladder = { s: lg.season, n: 0, rk: {} });
  if (ld.n >= LADDER.max) return;
  const act = Object.values(lg.teams).filter(t => t.active);
  const avgGp = act.reduce((a, t: any) => a + (t.w + t.l), 0) / Math.max(1, act.length);
  if (avgGp < G * (LADDER.from + ld.n * LADDER.every)) return;
  ld.n++;
  const aw = computeAwards(lg, lg.season, Math.max(1, Math.round(avgGp)));
  const keys = ['mvp', 'dpoy', 'roy', 'smoy', 'mip'] as const;
  const rows: Record<string, [string, number, number][]> = {};
  for (const k of keys) rows[k] = (aw.votes[k] ?? []).slice(0, 5).map((v, i) => { const old = ld.rk[k]?.[v.pid]; return [v.pid, v.v, old ? old - (i + 1) : 0] as [string, number, number]; });
  ld.rk = Object.fromEntries(keys.map(k => [k, Object.fromEntries(rows[k].map(([pid], i) => [pid, i + 1]))]));
  const nm = (pid?: string) => (pid ? lg.players[pid]?.name ?? '?' : '–');
  const lead = rows.mvp[0]?.[0];
  const text = `MVP: ${rows.mvp.slice(0, 3).map(([pid], i) => `${i + 1}. ${nm(pid)}`).join(', ')} · Defense: ${nm(rows.dpoy[0]?.[0])} · Rookie: ${nm(rows.roy[0]?.[0])} · Sixth man: ${nm(rows.smoy[0]?.[0])} · Most improved: ${nm(rows.mip[0]?.[0])}`;
  const mine = lg.userTid ? keys.flatMap(k => rows[k].map(([pid], i) => ({ k, pid, i }))).filter(x => lg.players[x.pid]?.tid === lg.userTid) : [];
  pushFeed(lg, { k: 'ladder', lvl: mine.some(x => x.i === 0) ? 3 : 2, pid: lead, tid: lead ? lg.players[lead]?.tid ?? undefined : undefined,
    title: `Award ladder ${ld.n}: ${nm(lead)} leads the MVP race`, text, d: { n: ld.n, rows } });
}

/** A free agent of note signs. */
export function feedSigning(lg: League, pid: string, tid: string, text: string) {
  const o = ovr(lg, pid);
  if (o < 76) return;
  pushFeed(lg, { k: 'sign', lvl: o >= 84 ? 3 : o >= 79 ? 2 : 1, pid, tid, title: `${lg.players[pid].name} signs with the ${nick(lg, tid)}`, text });
}

export const feedOf = (lg: League): FeedItem[] => (lg as any).feed ?? [];

/** Box scores a story points at stay kept this season (the league otherwise keeps only the latest 400). */
export function feedGames(lg: League): Set<number> {
  return new Set(feedOf(lg).filter(f => f.s === lg.season && f.d?.gid != null).map(f => f.d.gid));
}
