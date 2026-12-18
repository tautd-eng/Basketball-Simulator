// AI head coaches – only as game preparation: how well a coach reads his roster when he picks tactics, how fast
// his team learns them, and how sharp his late-game calls are. A good coach finds what suits his players and drills
// it; a poor one sometimes picks the wrong emphasis, is slow to teach it and misses an end-of-game foul. Your own
// team has none: you are the coach. A coach whose team keeps losing is let go after the season and replaced.
import { League } from '../types';
import { Rng, hash01 } from '../rng';

export interface Coach { name: string; q: number; from: number }
export const COACH = { noise: 2.6, learnLo: 0.6, learnHi: 1.25, missLate: 0.55, fireWp: 0.36, fireQ: 0.65 };

// invented names only (no real coaches)
const FIRST = ['Aaron', 'Blake', 'Calvin', 'Dennis', 'Elliot', 'Felix', 'Grant', 'Harvey', 'Ivan', 'Jonah', 'Keith', 'Lowell', 'Marcus', 'Neil', 'Owen', 'Preston', 'Reid', 'Simon', 'Trent', 'Victor', 'Wade', 'Corey', 'Dale', 'Emmett', 'Gordon', 'Howard', 'Julian', 'Lance', 'Martin', 'Norman', 'Oscar', 'Russell', 'Spencer', 'Terrence', 'Walter', 'Clint', 'Drew', 'Garrett', 'Hollis', 'Milo'];
const LAST = ['Harlan', 'Brennan', 'Costa', 'Whitfield', 'Morrow', 'Delaney', 'Prescott', 'Lindqvist', 'Castellano', 'Talbot', 'Ferris', 'Kowalczyk', 'Sutton', 'Mercer', 'Holloway', 'Pruitt', 'Kessler', 'Ellison', 'Whitlock', 'Ambrose', 'Barlow', 'Stroud', 'Fenwick', 'Galloway', 'Tierney', 'Hutchins', 'Laird', 'Brandt', 'Cardenas', 'Fontaine', 'Jessup', 'Lyle', 'Ashby', 'Quarles', 'Renfro', 'Sandoval', 'Thorne', 'Upton', 'Varga', 'Winslow'];

function newCoach(rng: Rng, season: number): Coach {
  // most coaches are fine, a few are very good, a few are out of their depth
  const q = Math.max(0.15, Math.min(0.98, 0.6 + 0.2 * rng.normal()));
  return { name: `${FIRST[Math.floor(rng.next() * FIRST.length)]} ${LAST[Math.floor(rng.next() * LAST.length)]}`, q: Math.round(q * 100) / 100, from: season };
}

/** The team's coach (made on first need, so older leagues get theirs too). */
export function coachOf(lg: League, tid: string): Coach | null {
  const t = lg.teams[tid] as any; if (!t) return null;
  if (!t.coach) t.coach = newCoach(new Rng(Math.floor(hash01(tid + ':coach:' + lg.season) * 1e9)), lg.season);
  return t.coach;
}
/** A human team's game-prep coordinator (the user is the head coach and picks the tactics; the coordinator does the
 *  scouting and drills them). The first one is an average hand – a better one is hired in the staff window. */
export function asstOf(lg: League, tid: string): Coach | null {
  const t = lg.teams[tid] as any; if (!t) return null;
  if (!t.asst) { const c = newCoach(new Rng(Math.floor(hash01(tid + ':asst:' + lg.season) * 1e9)), lg.season); c.q = 0.55; t.asst = c; }
  return t.asst;
}
/** Quality 0–1 of a team's game preparation: an AI team's head coach, a human team's coordinator. */
export const coachQ = (lg: League, tid: string, human: boolean) => (human ? asstOf(lg, tid) : coachOf(lg, tid))?.q ?? 0.6;

/** How fast his team learns a tactic (multiplies the familiarity gained a game). */
export const learnRate = (q: number) => COACH.learnLo + (COACH.learnHi - COACH.learnLo) * q;

/** His misreading of the roster for one option this season (stable within the season: a mistake he keeps making). */
export function misread(lg: League, tid: string, g: string, o: string, q: number) {
  return (hash01(`${tid}|${lg.season}|${g}|${o}|read`) - 0.5) * 2 * COACH.noise * (1 - q);
}

/** The staff window at the start of the offseason: the coaches out of work, the teams that need one. */
export interface StaffWin { y: number; pool: Coach[]; vac: string[]; fired: { tid: string; name: string }[]; hired: { tid: string; name: string; q: number; asst?: boolean; from?: string }[]; done?: boolean }

/** After a season: a coach of a losing team who is not good enough is let go – his job is filled in the staff window. */
export function coachingChanges(lg: League, rng: Rng, isHuman: (tid: string) => boolean) {
  const out: string[] = [];
  const w: StaffWin = { y: lg.season, pool: [], vac: [], fired: [], hired: [] };
  for (const t of Object.values(lg.teams) as any[]) {
    if (!t.active || isHuman(t.tid)) continue;
    const c = coachOf(lg, t.tid)!; const wp = t.w / Math.max(1, t.w + t.l);
    const yrs = lg.season - c.from + 1;
    if (yrs >= 2 && wp < COACH.fireWp && c.q < COACH.fireQ && rng.chance(0.55) || (yrs >= 3 && wp < 0.28 && rng.chance(0.6))) {
      out.push(`${t.name} fire head coach ${c.name} after ${yrs} season${yrs > 1 ? 's' : ''}.`);
      w.vac.push(t.tid); w.fired.push({ tid: t.tid, name: c.name });
      w.pool.push({ ...c });
    }
  }
  // the men looking for work: the fired ones plus assistants and coaches from elsewhere ready for a job
  for (let i = 0; i < w.vac.length + 6; i++) w.pool.push(newCoach(rng, lg.season + 1));
  w.pool.sort((a, b) => b.q - a.q);
  (lg as any).staff = w;
  return out;
}

/** A window for a league saved before the season ended without one (no firings – only the coaches looking for work). */
export function ensureStaff(lg: League, rng: Rng) {
  const w = (lg as any).staff as StaffWin | undefined; if (w && w.y === lg.season) return;
  const pool: Coach[] = []; for (let i = 0; i < 6; i++) pool.push(newCoach(rng, lg.season + 1));
  (lg as any).staff = { y: lg.season, pool: pool.sort((a, b) => b.q - a.q), vac: [], fired: [], hired: [] } as StaffWin;
}

/** How good a team must have been (last season's win share) for him to take the job – the best coaches choose. */
export const wants = (c: Coach, asst = false) => Math.max(0, Math.min(0.62, (c.q - 0.55) * 1.25 + (asst ? 0.08 : 0)));
export const appeal = (lg: League, tid: string) => { const t = lg.teams[tid] as any; return t.w / Math.max(1, t.w + t.l); };
export const staffOpen = (lg: League) => { const w = (lg as any).staff as StaffWin | undefined; return !!w && w.y === lg.season && !w.done; };

/** A human team hires a coordinator from the pool (if he wants the job); the old one goes back on the market. */
export function hireAsst(lg: League, tid: string, name: string): { ok: boolean; msg: string } {
  const w = (lg as any).staff as StaffWin; if (!staffOpen(lg)) return { ok: false, msg: 'The staff window is closed.' };
  const i = w.pool.findIndex(c => c.name === name); if (i < 0) return { ok: false, msg: 'He is no longer available.' };
  const c = w.pool[i];
  if (appeal(lg, tid) < wants(c, true)) return { ok: false, msg: `${c.name} wants to work for a winner.` };
  const old = asstOf(lg, tid)!;
  w.pool.splice(i, 1, { ...old });
  w.pool.sort((a, b) => b.q - a.q);
  (lg.teams[tid] as any).asst = { ...c, from: lg.season + 1 };
  w.hired = w.hired.filter(h => !(h.tid === tid && h.asst));
  w.hired.push({ tid, name: c.name, q: c.q, asst: true, from: old.name });
  return { ok: true, msg: `${c.name} is your new game-prep coordinator.` };
}

/** The window closes: the teams without a coach hire one, the most attractive jobs first, each the best man who wants it. */
export function closeStaff(lg: League, rng: Rng): string[] {
  const w = (lg as any).staff as StaffWin | undefined; if (!w || w.y !== lg.season || w.done) return [];
  const out: string[] = [];
  for (const tid of [...w.vac].sort((a, b) => appeal(lg, b) - appeal(lg, a))) {
    const t = lg.teams[tid] as any;
    // a team's front office does not see a coach exactly as he is
    const sc = (c: Coach) => c.q + (rng.next() - 0.5) * 0.25;
    const ok = w.pool.filter(c => wants(c) <= appeal(lg, tid) && !w.fired.some(f => f.tid === tid && f.name === c.name));
    const c = (ok.length ? ok : [newCoach(rng, lg.season + 1)]).map(c => ({ c, s: sc(c) })).sort((a, b) => b.s - a.s)[0].c;
    w.pool = w.pool.filter(x => x !== c);
    t.coach = { ...c, from: lg.season + 1 };
    w.hired.push({ tid, name: c.name, q: c.q });
    out.push(`${t.name} hire ${c.name} as head coach.`);
  }
  w.done = true;
  return out;
}

/** A coach's game preparation as stars (for the team page). */
export const coachStars = (q: number) => Math.max(1, Math.min(5, Math.round(q * 5 + 0.2)));
