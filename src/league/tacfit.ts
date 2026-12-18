// Tactical fit at the player level: what one player changes in how a team's tactics suit its players.
// The fit is the best five's (see FIT in the engine); a player counts through the five he would make.
import { League, Player } from '../types';
import { prep, tacTraits, fitZ, offFit, defFit } from '../engine/game';
import { fitNorms } from './league';
import { GROUPS, tacFrom } from './tactics';

/** The best healthy five of a roster (by quality), as the engine sees them. */
export function bestFive(lg: League, pids: string[]) {
  return pids.map(pid => lg.players[pid]).filter(p => p && !(p.injury > 15)).map(p => prep(p as Player, lg.season)).sort((a, b) => b.bpm - a.bpm).slice(0, 5);
}
export function fiveZ(lg: League, pids: string[]) {
  const f = bestFive(lg, pids);
  return f.length === 5 ? fitZ(tacTraits(f), fitNorms(lg)) : null;
}
/** The fit of one option (group g, option o) for a five's z-scores. */
export function optFit(g: string, o: string, z: Record<string, number>) {
  const G = GROUPS.find(x => x.k === g); if (!G) return 0;
  const tc = tacFrom({ [g]: o });
  if (G.side === 'o') return offFit(tc, z);
  if (G.side === 'd') { const d = defFit(tc, z, true); return d.d + d.to; }
  return 0;
}
/** Every option with a fit (offence and defence). */
export const FIT_OPTS = GROUPS.filter(g => g.side !== 'g').flatMap(g => g.opts.filter(o => Object.keys(o.v).length).map(o => ({ g: g.k, o: o.k, t: o.t, gt: g.t })));

/** How a roster change moves each option's fit: before and after, for the team's best five. */
export function fitChange(lg: League, before: string[], after: string[]) {
  const zb = fiveZ(lg, before), za = fiveZ(lg, after);
  if (!zb || !za) return [];
  return FIT_OPTS.map(x => ({ ...x, b: optFit(x.g, x.o, zb), a: optFit(x.g, x.o, za) })).map(x => ({ ...x, d: x.a - x.b }));
}

/** For a player's card: what he does to the user's team's tactics (with him in it against without him). */
export function playerTacImpact(lg: League, pid: string) {
  const tid = lg.userTid; if (!tid) return null;
  const roster = lg.teams[tid].roster;
  const withHim = roster.includes(pid) ? roster : [...roster, pid];
  const without = roster.filter(x => x !== pid);
  const ch = fitChange(lg, without, withHim);
  if (!ch.length) return null;
  const sorted = [...ch].sort((a, b) => b.d - a.d);
  return { up: sorted.filter(x => x.d >= 0.25).slice(0, 4), down: sorted.reverse().filter(x => x.d <= -0.25).slice(0, 3), mine: roster.includes(pid) };
}
