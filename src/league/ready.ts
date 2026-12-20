// Online: "ready until …" – a person says once that he is ready for every day up to a point of the season (a week,
// the trade deadline, the end of the regular season, the end of the playoffs). Until then the others can start their
// games against him and the host does not wait for him. Kept in the league (it goes to everyone with the state).
import type { League } from '../types';
import { deadlineDay } from '../ai/trades';
import { playoffFormat, standings } from './league';

export type Until = { s: number; k: 'week' | 'deadline' | 'regular' | 'season' | 'next'; day?: number; ph?: string; x?: number };

export const UNTIL_KINDS: { k: Until['k']; label: string }[] = [
  { k: 'week', label: 'For the next 7 days' },
  { k: 'deadline', label: 'Until the trade deadline' },
  { k: 'regular', label: 'Until the playoffs' },
  { k: 'season', label: 'Until the offseason' },
  { k: 'next', label: 'Until the next season starts (draft & free agency too)' },
];
const inSeason = (lg: League) => lg.phase === 'regular' || lg.phase === 'playoffs';
/** The choices that make sense now. */
export function untilChoices(lg: League) {
  return UNTIL_KINDS.filter(o =>
    o.k === 'next' ? true
      : o.k === 'week' || o.k === 'season' ? inSeason(lg)
      : o.k === 'deadline' ? lg.phase === 'regular' && lg.day <= deadlineDay(lg)
      : lg.phase === 'regular');
}
/** The season whose regular season comes next (the year turns when free agency opens). */
const nextSeason = (lg: League) => (['regular', 'playoffs', 'draft'].includes(lg.phase) ? lg.season + 1 : lg.season);

/** The marker to store for a choice made today (null: off). */
export function makeUntil(lg: League, k: Until['k'] | '' | null): Until | null {
  if (!k) return null;
  if (k === 'week') return { s: lg.season, k, ph: lg.phase, day: lg.day + 7 };
  if (k === 'next') return { s: lg.season, k, x: nextSeason(lg) };
  return { s: lg.season, k };
}

/** Playoffs, and his team is out (missed them, lost in the play-in or lost a series): nothing to wait for him for. */
export function outOfPlayoffs(lg: League, tid: string | null | undefined): boolean {
  if (!tid || lg.phase !== 'playoffs' || !lg.teams[tid]) return false;
  const series = lg.series ?? [];
  if (series.some((s: any) => (s.hi === tid || s.lo === tid) && s.winner && s.winner !== tid)) return true;   // lost a series
  if (series.some((s: any) => s.hi === tid || s.lo === tid)) return false;                                     // still in one (or won it)
  const f = playoffFormat(lg.season, lg);
  const conf = (lg.teams[tid] as any).conf;
  const field = standings(lg, conf).slice(0, f.perConf + (f.playIn ? 2 : 0)).map((t: any) => t.tid);
  if (!field.includes(tid)) return true;                                                                       // missed the playoffs
  const pi = ((lg as any).playIn ?? []).filter((g: any) => g.a === tid || g.b === tid);
  if (!pi.length) return false;                                                                                // a top seed (or a bye)
  const last = pi[pi.length - 1];
  if (!last.winner) return false;                                                                              // his play-in game is still to come
  if (last.winner === tid) return false;
  return !String(last.label).endsWith('7');                                                                    // lost the 9–10 game or the last-seed game
}

/** Is that team's person ready today without pressing anything ("ready until", or his team is out of the playoffs)? */
export function readyUntilNow(lg: League, tid: string | null | undefined): boolean {
  if (outOfPlayoffs(lg, tid)) return true;
  const u: Until | undefined = tid ? (lg as any).readyUntil?.[tid] : undefined;
  if (!u) return false;
  if (u.k === 'next') return !(lg.phase === 'regular' && lg.season >= (u.x ?? 0));
  if (u.s !== lg.season) return false;
  const ph = lg.phase;
  switch (u.k) {
    case 'week': return ph === u.ph && lg.day < (u.day ?? 0);
    case 'deadline': return ph === 'regular' && lg.day <= deadlineDay(lg);
    case 'regular': return ph === 'regular';
    case 'season': return ph === 'regular' || ph === 'playoffs';
  }
  return false;
}

/** "ready until the trade deadline" – for the people list (null when it does not hold now). */
export function untilText(lg: League, tid: string): string | null {
  if (outOfPlayoffs(lg, tid)) return 'out of the playoffs – always ready';
  if (!readyUntilNow(lg, tid)) return null;
  const u: Until = (lg as any).readyUntil[tid];
  if (u.k === 'week') { const left = (u.day ?? 0) - lg.day; return `ready for ${left} more day${left === 1 ? '' : 's'}`; }
  return u.k === 'deadline' ? 'ready until the trade deadline' : u.k === 'regular' ? 'ready until the playoffs' : u.k === 'season' ? 'ready until the offseason' : 'ready until the next season starts';
}

export function setUntil(lg: League, tid: string, u: Until | null) {
  const m = ((lg as any).readyUntil ??= {});
  if (u) m[tid] = u; else delete m[tid];
  if (!Object.keys(m).length) delete (lg as any).readyUntil;
}
