// Calendar dates for the league's day count, and injuries told in time (days, weeks, a return date) rather than games.
// Calendar day 0 is opening night (late October); the regular season and playoffs run about two calendar days per game
// day. Over the summer an injury's end is counted from next season's opening night.
import type { League, Player } from '../types';
import { calDay } from './fatigue';
import { todayIndex } from './league';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Opening night of season S (the 2025–26 season is S = 2026): October 22. */
const opening = (S: number) => Date.UTC(S - 1, 9, 22);
export const inSeason = (lg: League) => lg.phase === 'regular' || lg.phase === 'playoffs';

/** The date of calendar day `cal` of season S. */
export function calDate(cal: number, S: number) { return new Date(opening(S) + Math.round(cal) * 86400000); }
export const fmtDate = (d: Date) => `${MON[d.getUTCMonth()]} ${d.getUTCDate()}`;
/** Today's calendar day (in season), else null. */
export function todayCal(lg: League): number | null {
  if (lg.phase === 'regular') return calDay(lg, todayIndex(lg), false);
  if (lg.phase === 'playoffs') return calDay(lg, lg.day, true);
  return null;
}
/** Today as a date ("Jan 4"), in season. */
export function todayLabel(lg: League) { const c = todayCal(lg); return c == null ? '' : fmtDate(calDate(c, lg.season)); }
/** The date of a game day (regular season or playoffs) of the current season. */
export function dayLabel(lg: League, day: number, po: boolean, S = lg.season) { return fmtDate(calDate(calDay(lg, day, po), S)); }

const lastReg = (lg: League) => (lg.schedule.length ? Math.max(...lg.schedule.map(g => g.day)) : 0);

export interface InjTime { days: number; back: string; season: 'this' | 'reg' | 'out' | 'next'; short: string; long: string }

/** How long he is still out, in time: days left, the return date and a short and a long label. */
export function injTime(lg: League, p: Player): InjTime | null {
  if (!(p.injury > 0) || !p.inj) return null;
  const now = todayCal(lg);
  const off = now == null;                      // summer: counted from next season's opening night
  const S = off ? lg.season + 1 : lg.season;
  const left = Math.max(1, Math.round(p.inj.until - (off ? 0 : now!)));
  const backCal = off ? p.inj.until : now! + left;
  const back = fmtDate(calDate(backCal, S));
  const span = left <= 10 ? `${left} day${left === 1 ? '' : 's'}` : left <= 60 ? `${Math.round(left / 7)} weeks` : `${Math.round(left / 30.4)} months`;
  const spanS = left <= 10 ? `${left}d` : left <= 60 ? `${Math.round(left / 7)}w` : `${Math.round(left / 30.4)}mo`;
  const regEnd = lastReg(lg), poEnd = regEnd + 1 + 2 * 45;   // the playoffs take up to ~two months
  let season: InjTime['season'] = off ? 'next' : 'this', long: string;
  if (off) long = p.inj.until > 0 ? `out ~${span} into next season (back around ${back})` : 'ready for next season';
  else if (lg.phase === 'regular' && backCal > poEnd) { season = 'out'; long = `out for the season (~${span})`; }
  else if (lg.phase === 'regular' && backCal > regEnd) { season = 'reg'; long = `out for the rest of the regular season – back around ${back}, in time for the playoffs`; }
  else if (lg.phase === 'playoffs' && backCal > poEnd) { season = 'out'; long = `out for the playoffs (~${span})`; }
  else long = `out ~${span} – back around ${back}`;
  return { days: left, back, season, short: season === 'out' ? 'season' : spanS, long };
}
