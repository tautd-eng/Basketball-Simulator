import type { League, Player } from '../types';
import { H } from '../data';
import { moodRel } from './morale';

/**
 * Team chemistry: players who have been together a while play a little better together.
 * Each player's chemistry is his time with his current team, in seasons: one season gets him 70 % of the way,
 * two seasons all of it, and each extra game adds less than the one before (1 − a^t, scaled so t = 2 is full).
 * In a game the five on the floor count; what matters is how their chemistry compares with the league's, so the
 * league as a whole neither gains nor loses, and a fully settled five against a brand-new one is worth about three points a game (like home court).
 */
export const CHEM = { full: 2, a: 0.4286 }; // the strength itself is C.chem in the engine

/** 0 (new) … 1 (two seasons or more) from seasons together. */
export const chemCurve = (t: number) => t >= CHEM.full ? 1 : t <= 0 ? 0 : (1 - CHEM.a ** t) / (1 - CHEM.a ** CHEM.full);

/** Seasons this player has been with his current team. */
export function tenureOf(p: Player, G: number) {
  const q = p as any;
  if (!p.tid || q.chemTid !== p.tid) return 0;
  return (q.chemG ?? 0) / Math.max(1, G);
}
export const chemOfPlayer = (p: Player, G: number) => chemCurve(tenureOf(p, G));

/** After a game: everyone on both rosters (injured too – he is at practice) has one more game with his team. */
export function tickChem(lg: League, tids: string[], G: number) {
  for (const tid of tids) for (const pid of lg.teams[tid]?.roster ?? []) {
    const p = lg.players[pid] as any;
    if (!p) continue;
    if (p.chemTid !== tid) { p.chemTid = tid; p.chemG = 0; }
    p.chemG = Math.min(CHEM.full * G, (p.chemG ?? 0) + 1);
  }
}

/** The team's chemistry: its rotation's (the best nine, the better ones weighted more), 0 … 1. */
export function teamChem(lg: League, tid: string, G: number, ovr: (p: Player) => number) {
  const ps = (lg.teams[tid]?.roster ?? []).map(pid => lg.players[pid]).filter(Boolean).sort((a, b) => ovr(b) - ovr(a)).slice(0, 9);
  let s = 0, w = 0;
  ps.forEach((p, i) => { const k = i < 5 ? 1 : 0.6; s += k * chemOfPlayer(p, G); w += k; });
  return w ? s / w : 0;
}

let cacheKey = '', cacheMean = 0;
/** The league's average player chemistry (rostered players), refreshed once a day. */
function leagueMean(lg: League, G: number) {
  const key = `${lg.season}:${lg.phase}:${lg.day}`;
  if (key === cacheKey) return cacheMean;
  let s = 0, n = 0;
  for (const t of Object.values(lg.teams)) if (t.active !== false) for (const pid of t.roster) { const p = lg.players[pid]; if (p) { s += chemOfPlayer(p, G); n++; } }
  cacheKey = key; cacheMean = n ? s / n : 0;
  return cacheMean;
}

/** For the game engine: each player's chemistry relative to the league's. */
export function chemMap(lg: League, players: Player[], G: number) {
  const m = leagueMean(lg, G);
  // (the mood of the locker room plays into it: a happy player plays better with the others – see morale.ts)
  return Object.fromEntries(players.map(p => [p.id, chemOfPlayer(p, G) - m + moodRel(lg, p)]));
}

/** Opening rosters: seasons in a row he had already been with the team in reality (two at most). */
export function seedChem(lg: League, G: number) {
  for (const p of Object.values(lg.players) as any[]) {
    if (!p.tid || p.retired) continue;
    const rows = H.players[p.id.split('~')[0]]?.s ?? [];
    let n = 0;
    for (let y = lg.season - 1; y >= lg.season - CHEM.full; y--) { if (rows.some((r: any) => r[0] === y && r[1] === p.tid)) n++; else break; }
    p.chemTid = p.tid; p.chemG = Math.round(n * G);
  }
}

/** Older saves: from the career lines – the seasons in a row he played for his team right before this one. */
export function migrateChem(lg: League, G: number) {
  for (const p of Object.values(lg.players) as any[]) {
    if (!p.tid || p.retired || p.chemTid !== undefined) continue;
    const ys = new Set((p.career ?? []).filter((c: any) => c.tid === p.tid && !c.po).map((c: any) => c.s));
    let n = 0;
    for (let y = lg.season - 1; y >= lg.season - CHEM.full; y--) { if (ys.has(y)) n++; else break; }
    const now = (p.career ?? []).find((c: any) => c.s === lg.season && c.tid === p.tid && !c.po);
    p.chemTid = p.tid; p.chemG = Math.min(CHEM.full * G, Math.round(n * G) + (now?.gp ?? 0));
  }
}
