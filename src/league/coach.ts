// AI head coaches – only in how a coach reads his roster when he picks the tactics. A good coach finds what suits
// his players; a poor one sometimes picks the wrong emphasis (and keeps it all season). Your own team has none:
// you are the coach. A coach whose team keeps losing is let go after the season and replaced.
// Every coach the league has known is kept (lg.coaches), with his record season by season – his CV.
import { League } from '../types';
import { Rng, hash01 } from '../rng';
import { teamStrength } from '../ai/value';
import { planOf } from '../ai/plan';

/** One season of his as a head coach. po: how far his team went in the playoffs; out: he was let go after it. */
export interface CvRow { s: number; tid: string; w: number; l: number; po?: string; out?: 'fired'; miss?: boolean; exp?: number }
export interface Coach { id: string; name: string; q: number; from: number; born: number; bg: string; cv: CvRow[]; pot?: number }
export const COACH = { noise: 5, fireWp: 0.36, fireQ: 0.65, under: 0.13, underP: 0.7, prodigy: 0.04, growHead: 0.14, growOff: 0.06, potBase: 0.06, potSd: 0.18, fadeAge: 59, fade: 0.02,
  // penalties: missed the playoffs his roster should have made / badly under his roster / fired
  missQ: -0.04, underQ: -0.015, underBy: 0.1, firedQ: -0.02, firedPot: -0.03 };

/** A roster's expected win share, from its strength against the league's (a z-score turned into wins). */
export function expectedWp(lg: League): Record<string, number> {
  const ts = (Object.values(lg.teams) as any[]).filter(t => t.active);
  const st = ts.map(t => teamStrength(lg, t.tid)); const m = st.reduce((a, b) => a + b, 0) / st.length;
  const sd = Math.sqrt(st.reduce((a, b) => a + (b - m) ** 2, 0) / st.length) || 1;
  const out: Record<string, number> = {};
  ts.forEach((t, i) => { out[t.tid] = Math.max(0.15, Math.min(0.85, 0.5 + 0.15 * (st[i] - m) / sd)); });
  return out;
}

// invented names only (no real coaches)
const FIRST = ['Aaron', 'Blake', 'Calvin', 'Dennis', 'Elliot', 'Felix', 'Grant', 'Harvey', 'Ivan', 'Jonah', 'Keith', 'Lowell', 'Marcus', 'Neil', 'Owen', 'Preston', 'Reid', 'Simon', 'Trent', 'Victor', 'Wade', 'Corey', 'Dale', 'Emmett', 'Gordon', 'Howard', 'Julian', 'Lance', 'Martin', 'Norman', 'Oscar', 'Russell', 'Spencer', 'Terrence', 'Walter', 'Clint', 'Drew', 'Garrett', 'Hollis', 'Milo'];
const LAST = ['Harlan', 'Brennan', 'Costa', 'Whitfield', 'Morrow', 'Delaney', 'Prescott', 'Lindqvist', 'Castellano', 'Talbot', 'Ferris', 'Kowalczyk', 'Sutton', 'Mercer', 'Holloway', 'Pruitt', 'Kessler', 'Ellison', 'Whitlock', 'Ambrose', 'Barlow', 'Stroud', 'Fenwick', 'Galloway', 'Tierney', 'Hutchins', 'Laird', 'Brandt', 'Cardenas', 'Fontaine', 'Jessup', 'Lyle', 'Ashby', 'Quarles', 'Renfro', 'Sandoval', 'Thorne', 'Upton', 'Varga', 'Winslow'];

const PRODIGY = ['Title-winning head coach in Europe', 'Head coach of a European champion', 'National team head coach in Europe'];
const BG = ['Assistant coach in the league', 'Lead assistant', 'College head coach', 'G League head coach', 'Coached in Europe', 'Former player, then an assistant', 'Video coordinator turned assistant', 'Player development coach'];

/**
 * A coach. 'est': an established man already in a job (a league's first staff, a new team's first coach) – the full
 * range, a few already excellent. 'new': a man getting his first head job – mostly ★★–★★★, with a hidden ceiling
 * he grows toward over the years; once in a while an unusual talent (a title-winning coach from Europe) comes in at ★★★★.
 */
/**
 * A fresh coach id that was never used. (Ids used to be "c" + the registry's size; the men nobody hired are removed from
 * the registry, so the size went down and a new man got the id of one already in a job – one coach on several teams.)
 */
function nextCoachId(lg: League) {
  const reg = ((lg as any).coaches ??= {}) as Record<string, Coach>;
  let n = (lg as any).coachSeq as number | undefined;
  if (!n) n = Math.max(0, ...Object.keys(reg).map(k => +k.slice(1) || 0), ...Object.values(lg.teams).map((t: any) => +String(t.coachId ?? '').slice(1) || 0));
  do n++; while (reg['c' + n]);
  (lg as any).coachSeq = n;
  return 'c' + n;
}
/** Older saves: a coach id two teams share (the id was given out twice) – the team he really coaches keeps him, the others get a coach of their own. */
export function repairSharedCoaches(lg: League) {
  const by: Record<string, string[]> = {};
  for (const t of Object.values(lg.teams) as any[]) if (t.active !== false && t.coachId) (by[t.coachId] ??= []).push(t.tid);
  let n = 0;
  for (const [id, tids] of Object.entries(by)) {
    if (tids.length < 2) continue;
    const c = coachById(lg, id);
    const last = c?.cv?.length ? c.cv[c.cv.length - 1].tid : undefined;
    const keep = tids.includes(last as string) ? last : tids[0];
    for (const tid of tids) if (tid !== keep) { (lg.teams[tid] as any).coachId = undefined; coachOf(lg, tid); n++; }
  }
  return n;
}
function newCoach(lg: League, rng: Rng, season: number, kind: 'new' | 'est' = 'new'): Coach {
  const reg = ((lg as any).coaches ??= {}) as Record<string, Coach>;
  const id = nextCoachId(lg);
  const r2 = (x: number) => Math.round(x * 100) / 100;
  let q: number, pot: number, bg: string;
  const yrs = 3 + Math.floor(rng.next() * 14);
  if (kind === 'est') {
    // most coaches are fine, a few are very good, a few are out of their depth
    q = Math.max(0.15, Math.min(0.98, 0.6 + 0.2 * rng.normal()));
    pot = Math.min(0.97, q + Math.abs(rng.normal()) * 0.06);
    bg = `${BG[Math.floor(rng.next() * BG.length)]} (${yrs} seasons)`;
  } else if (rng.chance(COACH.prodigy)) {
    q = 0.68 + 0.08 * rng.next();
    pot = Math.min(0.97, q + 0.08 + 0.16 * rng.next());
    bg = `${PRODIGY[Math.floor(rng.next() * PRODIGY.length)]} (${yrs} seasons)`;
  } else {
    q = Math.max(0.2, Math.min(0.64, 0.42 + 0.1 * rng.normal()));
    // the ceiling: most settle around ★★★, some reach ★★★★, a rare one ★★★★★ (wide: some never get far)
    pot = Math.max(q, Math.min(0.95, q + COACH.potBase + COACH.potSd * rng.normal()));
    bg = `${BG[Math.floor(rng.next() * BG.length)]} (${yrs} seasons)`;
  }
  const c: Coach = { id, name: `${FIRST[Math.floor(rng.next() * FIRST.length)]} ${LAST[Math.floor(rng.next() * LAST.length)]}`, q: r2(q), pot: r2(pot), from: season, born: season - 34 - Math.floor(rng.next() * 24), bg, cv: [] };
  reg[id] = c;
  return c;
}
/** A season older: he grows toward his (hidden) ceiling – faster as a head coach than as an assistant – and fades late. */
export function developCoach(c: Coach, season: number, rng: Rng, head: boolean, pen?: { dq: number; dpot: number; stall: boolean }) {
  if (c.pot == null) c.pot = Math.round(Math.min(0.97, c.q + Math.abs(rng.normal()) * 0.06) * 100) / 100;   // (older saves)
  const age = season - c.born;
  if (pen) { c.q += pen.dq; c.pot = Math.round(Math.max(0.15, c.pot + pen.dpot) * 100) / 100; }
  if (pen?.stall) { /* a failed season: no growth this year */ }
  else if (age >= COACH.fadeAge) c.q -= COACH.fade * (0.5 + rng.next());
  else if (c.pot > c.q) c.q += (c.pot - c.q) * (head ? COACH.growHead : COACH.growOff) * (0.6 + 0.8 * rng.next());
  c.q = Math.round(Math.max(0.12, Math.min(0.98, c.q)) * 100) / 100;
}
export const _newCoach = newCoach;   // (tests)
export const coachById = (lg: League, id: string | undefined): Coach | null => (id ? ((lg as any).coaches?.[id] ?? null) : null);

/** The team's coach (made on first need, so older leagues get theirs too). */
export function coachOf(lg: League, tid: string): Coach | null {
  const t = lg.teams[tid] as any; if (!t) return null;
  if (t.coachId === null) return null; // the job is open (between a firing and the staff window)
  if (!t.coachId || !coachById(lg, t.coachId)) {
    const c = newCoach(lg, new Rng(Math.floor(hash01(tid + ':coach:' + lg.season) * 1e9)), lg.season, 'est');
    if (t.coach) { c.name = t.coach.name; c.q = t.coach.q; c.from = t.coach.from; delete t.coach; } // (saves from before the registry)
    t.coachId = c.id;
  }
  return coachById(lg, t.coachId);
}
/** Where he coaches now (null: out of work). */
export function coachTeam(lg: League, id: string): string | null {
  for (const t of Object.values(lg.teams) as any[]) if (t.active && t.coachId === id) return t.tid;
  return null;
}
/** Quality 0–1 of an AI team's head coach: how well he reads his roster when he picks the tactics. */
export const coachQ = (lg: League, tid: string, _human = false) => coachOf(lg, tid)?.q ?? 0.6;

/** His misreading of the roster for one option this season (stable within the season: a mistake he keeps making). */
export function misread(lg: League, tid: string, g: string, o: string, q: number) {
  return (hash01(`${tid}|${lg.season}|${g}|${o}|read`) - 0.5) * 2 * COACH.noise * (1 - q);
}

/** How far a team went in this season's playoffs (the bracket of the season just played). */
function poResult(lg: League, tid: string): string | undefined {
  const ss = (lg.series ?? []).filter((x: any) => x.hi === tid || x.lo === tid);
  if (!ss.length) return undefined;
  const top = Math.max(...(lg.series as any[]).map(x => x.round));
  const last = ss.sort((a: any, b: any) => b.round - a.round)[0] as any;
  if (last.round === top && last.winner === tid) return 'Won the title';
  const names = ['Lost in the Finals', 'Lost in the conf. finals', 'Lost in the 2nd round', 'Lost in the 1st round'];
  return names[top - last.round] ?? 'Lost in the 1st round';
}

/** The staff window at the start of the offseason: the coaches out of work (ids), the teams that need one. */
export interface StaffWin { y: number; pool: string[]; vac: string[]; fired: { tid: string; id: string }[]; hired: { tid: string; id: string }[]; done?: boolean; gone?: Record<string, string> }

/** After a season: every AI coach's season goes on his CV; a coach of a losing team who is not good enough is let go
 *  – his job is filled in the staff window. */
export function coachingChanges(lg: League, rng: Rng, isHuman: (tid: string) => boolean) {
  const out: string[] = [];
  const w: StaffWin = { y: lg.season, pool: [], vac: [], fired: [], hired: [] };
  const expW = (lg as any).expWp?.s === lg.season ? (lg as any).expWp.wp as Record<string, number> : null;
  // where each roster should have finished in its conference (by its strength before the season)
  const expRank: Record<string, number> = {};
  if (expW) for (const conf of ['E', 'W']) (Object.values(lg.teams) as any[]).filter(t => t.active && t.conf === conf && expW[t.tid] != null).sort((a, b) => expW[b.tid] - expW[a.tid]).forEach((t, i) => { expRank[t.tid] = i + 1; });
  const inPO = new Set((lg.series ?? []).flatMap((x: any) => [x.hi, x.lo]));
  const pen: Record<string, { dq: number; dpot: number; stall: boolean }> = {};
  for (const t of Object.values(lg.teams) as any[]) {
    if (!t.active || isHuman(t.tid)) continue;
    const c = coachOf(lg, t.tid)!; const wp = t.w / Math.max(1, t.w + t.l);
    const row: CvRow = { s: lg.season, tid: t.tid, w: t.w, l: t.l }; const po = poResult(lg, t.tid); if (po) row.po = po;
    c.cv.push(row);
    const yrs = lg.season - c.from + 1;
    // a team built to win that badly underperformed its roster lets him go too – even after one season – unless it is rebuilding
    const ew = (lg as any).expWp?.s === lg.season ? (lg as any).expWp.wp[t.tid] : null;
    const stage = (() => { try { return planOf(lg, t.tid)?.stage; } catch { return null; } })();
    const under = ew != null && ew >= 0.45 && wp < ew - COACH.under && stage !== 'rebuild' && t.strategy !== 'rebuild' && t.mode !== 'tank';
    // penalties for the coach: missed the playoffs his roster should have made, or fell well short of it
    const building = stage === 'rebuild' || t.strategy === 'rebuild' || t.mode === 'tank';
    if (ew != null && !building) {
      row.exp = Math.round(ew * 82);
      const missed = (expRank[t.tid] ?? 99) <= 6 && inPO.size > 0 && !inPO.has(t.tid);
      if (missed) { row.miss = true; pen[c.id] = { dq: COACH.missQ, dpot: 0, stall: true }; }
      else if (wp < ew - COACH.underBy) pen[c.id] = { dq: COACH.underQ, dpot: 0, stall: true };
    }
    const fired = (yrs >= 2 && wp < COACH.fireWp && c.q < COACH.fireQ && rng.chance(0.55)) || (yrs >= 3 && wp < 0.28 && rng.chance(0.6)) || (under && rng.chance(COACH.underP * Math.min(1, (ew - wp) / 0.2)));
    if (fired) {
      out.push(under && !(wp < COACH.fireWp) ? `${t.name} fire head coach ${c.name}: expected to win ~${Math.round(ew * 82)}, they won ${t.w}.` : `${t.name} fire head coach ${c.name} after ${yrs} season${yrs > 1 ? 's' : ''}.`);
      row.out = 'fired';
      const p0 = pen[c.id] ?? { dq: 0, dpot: 0, stall: true };
      pen[c.id] = { dq: p0.dq + COACH.firedQ, dpot: p0.dpot + COACH.firedPot, stall: true };
      w.vac.push(t.tid); w.fired.push({ tid: t.tid, id: c.id });
      w.pool.push(c.id);
      t.coachId = null;
    }
  }
  // a season of experience for every coach still in the game (head coaches learn faster than assistants)
  const heads = new Set((Object.values(lg.teams) as any[]).filter(t => t.active).map(t => t.coachId).filter(Boolean));
  for (const c of Object.values(((lg as any).coaches ?? {}) as Record<string, Coach>)) if (lg.season - c.born < 70) developCoach(c, lg.season, rng, heads.has(c.id) || w.fired.some(f => f.id === c.id), pen[c.id]);
  // the men looking for work: earlier coaches still out of work, the fired ones, and new men ready for a job
  const busy = new Set((Object.values(lg.teams) as any[]).map(t => t.coachId).filter(Boolean));
  for (const c of Object.values(((lg as any).coaches ?? {}) as Record<string, Coach>)) if (!busy.has(c.id) && !w.pool.includes(c.id) && c.cv.length && lg.season - c.cv[c.cv.length - 1].s <= 3 && lg.season - c.born < 68) w.pool.push(c.id);
  for (let i = 0; i < w.vac.length + 6; i++) w.pool.push(newCoach(lg, rng, lg.season + 1).id);
  w.pool.sort((a, b) => coachById(lg, b)!.q - coachById(lg, a)!.q);
  (lg as any).staff = w;
  return out;
}

/** A window for a league saved before the season ended without one (no firings – only the coaches looking for work). */
export function ensureStaff(lg: League, rng: Rng) {
  const w = (lg as any).staff as StaffWin | undefined; if (w && w.y === lg.season && Array.isArray(w.pool) && typeof w.pool[0] !== 'object') return;
  const pool: string[] = []; for (let i = 0; i < 6; i++) pool.push(newCoach(lg, rng, lg.season + 1).id);
  (lg as any).staff = { y: lg.season, pool, vac: [], fired: [], hired: [] } as StaffWin;
}

/** How good a team must have been (last season's win share) for him to take the job – the best coaches choose. */
export const wants = (c: Coach) => Math.max(0, Math.min(0.62, (c.q - 0.55) * 1.25));
export const appeal = (lg: League, tid: string) => { const t = lg.teams[tid] as any; return t.w / Math.max(1, t.w + t.l); };
export const staffOpen = (lg: League) => { const w = (lg as any).staff as StaffWin | undefined; return !!w && w.y === lg.season && !w.done; };

/** The window closes: the teams without a coach hire one, the most attractive jobs first, each the best man who wants it. */
export function closeStaff(lg: League, rng: Rng): string[] {
  const w = (lg as any).staff as StaffWin | undefined; if (!w || w.y !== lg.season || w.done) return [];
  if (w.pool.length && typeof (w.pool as any)[0] === 'object') { w.done = true; return []; } // (an older window)
  const out: string[] = [];
  for (const tid of [...w.vac].sort((a, b) => appeal(lg, b) - appeal(lg, a))) {
    const t = lg.teams[tid] as any;
    // a team's front office does not see a coach exactly as he is
    const sc = (c: Coach) => c.q + (rng.next() - 0.5) * 0.25;
    const ok = w.pool.map(id => coachById(lg, id)!).filter(c => c && wants(c) <= appeal(lg, tid) && !w.fired.some(f => f.tid === tid && f.id === c.id));
    const c = (ok.length ? ok : [newCoach(lg, rng, lg.season + 1)]).map(c => ({ c, s: sc(c) })).sort((a, b) => b.s - a.s)[0].c;
    w.pool = w.pool.filter(x => x !== c.id);
    c.from = lg.season + 1;
    t.coachId = c.id;
    w.hired.push({ tid, id: c.id });
    out.push(`${t.name} hire ${c.name} as head coach.`);
  }
  // the men nobody hired who never had a job here are forgotten (the window keeps the names it showed)
  const reg = (lg as any).coaches as Record<string, Coach>;
  for (const id of w.pool) { const c = reg[id]; if (c && !c.cv.length && !coachTeam(lg, id)) { w.gone = { ...(w.gone ?? {}), [id]: c.name }; delete reg[id]; } }
  w.pool = w.pool.filter(id => reg[id]);
  w.done = true;
  return out;
}

/** How well he reads a roster, as stars. */
export const coachStars = (q: number) => Math.max(1, Math.min(5, Math.round(q * 5 + 0.2)));
