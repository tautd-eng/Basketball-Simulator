// Known players without (enough) games in the season a league starts from. The data only lists who played, so a star
// who missed that year would otherwise be a free agent on opening day: Jordan in 1993–94, Durant in 2019–20, Leonard
// in 2021–22, Morant after nine games in 2023–24 …
// - he played a little for a team: he is on that team (see seasonLoad);
// - he missed the whole year hurt: he is on his team, out for the season;
// - he was away (retired for a while, abroad, suspended): he is not in the league until the year he really came back.
import { H, shownOvr } from '../data';
import { League, Player } from '../types';
import { bucket } from '../players';

type Row = [number, string, number, number, ...any[]];
const rows = (pid: string) => (H.players[pid]?.s ?? []) as unknown as Row[];

/** Minutes that decide who makes the opening fifteen: a regular who hardly played that year still counts as one. */
export function seasonLoad(pid: string, season: number) {
  const s = rows(pid), own = s.find(r => r[0] === season)?.[3] ?? 0;
  const near = Math.max(s.find(r => r[0] === season - 1)?.[3] ?? 0, s.find(r => r[0] === season + 1)?.[3] ?? 0);
  return near >= 1000 ? Math.max(own, near * 0.6) : own;
}

/**
 * A handful of good games is not a level: with under 800 minutes over this season and the two before it, the ratings are
 * pulled toward what a player drafted where he was usually is (a guard with seven hot games in April is no 85).
 */
export function thinZ(pid: string, season: number, z: number[]): number[] {
  const s = rows(pid);
  let E = 0; for (const r of s) if (r[0] <= season && r[0] >= season - 2) E += r[3];
  if (E >= 800) return z;
  const pick = (H.players[pid] as any)?.d?.[1];
  const prior = H.draftPrior[pick ? bucket(pick) : 6].z, k = Math.sqrt(E / 800);
  return z.map((v, i) => prior[i] + (v - prior[i]) * k);
}

/** Out of the league that year, by player and season: team that keeps his rights ('' = nobody). */
const AWAY: Record<string, Record<number, string>> = {
  jordami01: { 1994: 'CHI', 1999: '', 2000: '', 2001: '' },
  johnsma02: { 1992: 'LAL', 1993: 'LAL', 1994: 'LAL', 1995: 'LAL' },
  willigu01: { 1981: 'OKC' }, cowenda01: { 1981: '', 1982: '' }, haywosp01: { 1981: '' },
  wiggimi01: { 1988: 'HOU', 1989: 'HOU' }, moncrsi01: { 1990: '' }, tarplro01: { 1992: 'DAL', 1993: 'DAL', 1994: 'DAL' },
  wilkido01: { 1996: '' }, johnske02: { 1999: '' }, sabonar01: { 2002: 'POR' }, childjo01: { 2009: 'ATL', 2010: 'ATL' },
  kirilan01: { 2012: '' }, roybr01: { 2012: '' }, bridgmi02: { 2023: 'CHO' }, collida01: { 2020: '', 2021: '' },
};
/** Missed the year hurt, and the data alone does not say where or with what: [team, injury]. */
const HURT: Record<string, Record<number, [string, string]>> = {
  duranke01: { 2020: ['BRK', 'achilles'] }, couside01: { 2020: ['LAL', 'acl'] }, walljo01: { 2020: ['WAS', 'achilles'], 2022: ['HOU', 'knee'] },
  porzikr01: { 2019: ['NYK', 'acl'] }, bynuman01: { 2013: ['PHI', 'knee'] }, simmobe01: { 2022: ['PHI', 'back'] },
  thompkl01: { 2020: ['GSW', 'acl'], 2021: ['GSW', 'achilles'] }, leonaka01: { 2022: ['LAC', 'acl'] }, murraja01: { 2022: ['DEN', 'acl'] },
  willizi01: { 2022: ['NOP', 'fracture'] }, rosede01: { 2013: ['CHI', 'acl'] }, kingbe01: { 1986: ['NYK', 'acl'], 1992: ['WAS', 'knee'] },
  hardati01: { 1994: ['GSW', 'acl'] }, griffda01: { 1986: ['UTA', 'fracture'] }, mingya01: { 2010: ['HOU', 'fracture'] },
  hillgr01: { 2004: ['ORL', 'ankle'] }, waltobi01: { 1981: ['LAC', 'fracture'], 1982: ['LAC', 'fracture'] }, isaacjo01: { 2021: ['ORL', 'acl'] },
  gallida01: { 2014: ['DEN', 'acl'] }, murrade01: { 2019: ['SAS', 'acl'] },
};
const MIN_OVR = 77;   // role players who sat out stay in the free-agent pool (the league needs one)

export const absentKnown = (pid: string, season: number) => AWAY[pid]?.[season] !== undefined || HURT[pid]?.[season] !== undefined;

/** Where a player who did not play that season belongs. */
export function absentee(lg: League, p: Player, season: number): { tid: string; k: string } | { away: number; rights: string } | null {
  const s = rows(p.id), prev = [...s].reverse().find(r => r[0] < season), next = s.find(r => r[0] > season);
  if (!prev || !next) return null;
  const a = AWAY[p.id]?.[season];
  if (a !== undefined) return { away: next[0], rights: a && lg.teams[a] ? a : '' };
  const h = HURT[p.id]?.[season];
  if (h && lg.teams[h[0]]) return { tid: h[0], k: h[1] };
  if (shownOvr(p.z, p.id) < MIN_OVR || !lg.teams[prev[1]]) return null;
  // back with the same team later: he was hurt, not gone (a regular before it, not a fringe player)
  if (prev[1] === next[1] && next[0] - prev[0] <= 3 && prev[3] >= 600) return { tid: prev[1], k: 'knee' };
  if (prev[0] === season - 1 && next[0] === season + 1 && prev[3] >= 1500) return { tid: prev[1], k: 'knee' };
  return null;
}
