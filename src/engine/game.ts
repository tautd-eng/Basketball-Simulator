// Possession-by-possession game simulation.
//
// Every player arrives with era-relative skill z-scores. For the season being
// played they are turned into rates (usage, TOV%, FTA/FGA, 3PA share, 2P%, 3P%,
// FT%, AST%, ORB%, DRB%, STL%, BLK%, fouls/min) with that season's league
// distribution, so league averages come out of the players rather than a table.
// The constants in C are global calibration knobs, tuned by test/calibrate.ts.

import { Rng, hash01 } from '../rng';
import { K, rate, sigm, logit, bpmOf, perD, rimD, postD, postSlot } from '../data';
import { hiddenBoost } from '../hboost';
import { shownFromBpm } from '../data';
import { emptyLine, StatLine, Player, Box } from '../types';
import { fitTraits, FitTraits, fit0, edgeTraits, ctr0 } from '../archetypes';
import { mismatch, staNow, capNow } from '../athletic';

/** Per-season calibration offsets, produced by test/eracal.ts. */
export interface EraCal { pace: number; tpa: number; p2: number; p3: number; ft: number; tov: number; orb: number; ast: number; stl: number; blk: number; pf: number; ftr: number }
export const NO_CAL: EraCal = { pace: 1, tpa: 0, p2: 0, p3: 0, ft: 0, tov: 0, orb: 1, ast: 1, stl: 1, blk: 1, pf: 1, ftr: 1 };
let ERA_CAL: Record<string, EraCal> = {};
export function setEraCal(t: Record<string, EraCal>) { ERA_CAL = t; }
export function getEraCal(season: number): EraCal {
  if (ERA_CAL[season]) return ERA_CAL[season];
  const ks = Object.keys(ERA_CAL).map(Number);
  if (!ks.length) return NO_CAL;
  const near = ks.reduce((a, b) => (Math.abs(b - season) < Math.abs(a - season) ? b : a));
  return ERA_CAL[near];
}

/** score effects: past t points the leader's shots (and ball security) lose k logit per point, up to cap; base: share early in the game */
export const SCORE_FX = { t: 6, k: 0.014, cap: 0.35, base: 0.4 };
export const C = {
  tov: -0.06, p2: -0.025, p3: -0.01, ft: -0.012,
  orb: 1.033, orbFt: 0.33, ast: 0.953, blk: 0.952, stlShare: 0.81,
  usgExp: 1.6,   // how strongly the ball goes to the high-usage players (statfit: top usage players' share vs real)
  pfTrouble: 0.45, pf5: 0.5, foulSit: 12,   // a player in foul trouble fouls this much less (on five, less still); and sits (lineup score)
  foulTrip: 0.976, andOne: 0.055, silentPf: 0.075,
  home: 0.045, chem: 0.018, def: 0.22, stlDef: 0.22, usgEff: 0.35, insAmp: 0.9, tovAmp: 1.0, tpAmp: 0.6, drwAmp: 1.12, orbAmp: 1, drbAmp: 1.13, blkAmp: 1.07, tprAmp: 1.12, stlAmp: 0.95, // amps: how far a player's own finishing / ball security spreads from the era norm
  fatigue: 0.55, fatBase: 0.8, tpa: 0.104, drain: 0.00062, recover: 0.0011,
  possSec: 1.09, putback3: 0.9, putback: 0.3, zoneGap: 1.0, charge: 0.29,
  fbStl: 0.55, fbDrb: 0.15, fbMake: 0.85, fbThree: 0.6, lateClock: 0.2, // transition and shot-clock pressure
  star: 1.35, stay: 1.2, ftFive: 40, ease: 0.06, easeLate: 0.14, tight2: 0.3, tight3: 0.25, depth: 10, minAlpha: 1.3, maxMin: 38,
  poDepth: 8, poAlpha: 1.5, poMax: 44, // playoffs: coaches shorten the bench and ride their best players
  mmDef: 0.31, mmHt: 0.01, mmUsg: 0.093, mmSize: 0.019, // matchups: own defender's weight, size edge inside, shot selection toward mismatches
  pass: 0.15, pass0: 0.11, hb: 0.022, hbOn: 1, split: 1, rimHelp: 0.65, rim0: 1.3, rimK: 0.7, postK: 0.5, // defence split into perimeter / rim protection (0 = the single rating)
   fitSp: 0.12, fitHd: 0.08, fitRim: 0, fitCk: 0.07, edge: 0.09, edgeMass: 0.3, // lineup fit: spacing (twos), a ball-handler (turnovers), rim protection (opponent twos), too many ball-dominant scorers
};
/**
 * Athleticism in the games (src/athletic.ts): mismatches, centred so nobody's season moves on average. rim / mid:
 * a shot inside against his man (logit per unit of mismatch); fb: a shot on the break against the chasers; fbFreq:
 * how often a team gets out on the break against a slower one (per unit of the lineups' average gap); drw: shooting
 * fouls drawn; blk: the rim protector's leap against the shooter's; tov: a quick defender on a slow ball-handler;
 * orb: the offensive glass (lineups' gap); fat: athleticism lost per unit of fatigue past the free level (fatigue runs
 * 0–25: ~5 for a typical regular, 12+ for a tired veteran – at 0.5 it had cost a 36-year-old 6–9 sd of burst).
 */
/** How much a shooter creates his own shot (lower = fewer of his baskets are assisted). */
export const CREATE = { k0: 1.02, usg: 3.0, ast: 0.9 };
/** Rebounds by situation (who is near the ball; team rebound rates themselves are unchanged). */
export const REBX = { fbBig: 0.35, fbGuard: 1.3, fbShooter: 2.2, threeBig: 0.8, threeGuard: 1.3, rimBig: 1.15 };
/** Shot timing: share of early-offense shots, and the spread of the rest around the middle of the clock. */
export const SHOTCLK = { early: 0.12, spread: 0.4, fbComp: 0.12 };   // fbComp: the seconds breaks take beyond the old 2–6 s, given back in the half court (pace as calibrated)
export const ATHX = { rim: 0.12, mid: 0.05, fb: 0.15, fbFreq: 0.3, drw: 0.12, blk: 0.18, tov: 0.06, orb: 0.12, fat: 0.04,
  // the mismatches' net effect on the league's totals (a bigger gap counts more than a smaller one): taken back
  drwN: -0.075, blkN: -0.076, tovN: -0.041, p2N: 0.013 };
/**
 * Heavy legs: past his stamina's minutes in a game (37 for a typical player, ~34–40 from poor to great stamina) every
 * further minute wears him down – he shoots and handles worse, defends and rebounds worse, fouls more and loses his
 * burst. k: per minute over; the rest per unit of it (shot/tov in logit, def in the defence's z, foul and reb as
 * shares, ath in athleticism z); carry: minutes of cap lost per unit of fatigue he brought into the game.
 */
export const STAX = { k: 0.04, shot: 1.0, def: 0.8, foul: 1.5, ath: 2.0, reb: 1.0, carry: 0.25 };
/**
 * Holes in a line-up: a man who has nobody to guard him. In the paint – a big against somebody too small or too weak for
 * the post (nothing when he is merely the better player: that is in the ratings), outside – a guard or wing against a big
 * who cannot move with him, or a turnstile. It grows with how much the attacker can make of it (his usage and touch).
 * use: how much more often they go to him (log); shot, three: what it is worth on his shots (logit); ft: trips to the line;
 * orb: his work on the offensive glass; tov: an easier dribble; dbl: how often the defence has to send a second man;
 * grav: open threes for the others; noHd, noSh: a five without anybody to run the offence, without a single shooter; rim, glass: no real size on the floor at all – everybody's shots at the rim and the other side's second
 * chances (per unit of post defence the biggest of them lacks);
 */
export const HOLE = { on: 1, use: 0.19, shot: 0.23, three: 0.11, ft: 0.26, orb: 0.2, tov: 0.07, dbl: 0.04, grav: 0.08, rim: 0.2, glass: 0.18, size0: 1, noHd: 0.4, noSh: 0.12, max: 2.6 };
const noBig = (on: GP[]) => { let m = -9; for (const g of on) if (g.post > m) m = g.post; return Math.max(0, Math.min(1.2, HOLE.size0 - m)); };
const holeOf = (g: GP, d: GP, zone: boolean) => {
  if (!HOLE.on) return 0;
  const touch = Math.max(0.6, Math.min(1.5, 1 + 0.25 * g.p.z[K.ins]));
  let x: number;
  if (g.posNum >= 3.5) {
    const gap = Math.max(0, postSlot(g.posNum) - d.post - Math.max(0.4, Math.min(1.2, 0.4 + 0.4 * (d.posNum - 3)))) + 0.12 * Math.max(0, g.p.ht - d.p.ht - 3);
    x = Math.pow(gap, 1.5) * Math.min(1.7, Math.pow(g.usg / 0.2, 1.4)) * touch * (0.5 + 0.25 * Math.min(2, g.posNum - 3));
  } else {
    const slow = Math.max(0, d.posNum - g.posNum - 1.25) * 0.55 * Math.max(0.25, Math.min(1.2, 1 - 0.4 * d.per)), soft = 0.9 * Math.max(0, -0.9 - d.per) + 0.12 * Math.max(0, g.p.ht - d.p.ht - 5);   // (or a small man on a wing who shoots over him)
    x = Math.pow(slow + soft, 1.4) * 1.2 * Math.min(1.7, g.usg / 0.2) * (0.8 + 0.3 * Math.min(1, g.ed.att.drive + g.ed.att.handle));
  }
  return Math.min(HOLE.max, x) * (zone ? 0.5 : 1);
};
/** How big a hole it is when d has to guard a (0 none … 1 he cannot hold him … 2.6 hopeless) – for the coach's pages. */
export function holeSize(a: Player, d: Player, season: number, slotA?: number, slotD?: number): number {
  const x = prep(a, season), y = prep(d, season); if (slotA) x.posNum = slotA; if (slotD) y.posNum = slotD;
  return holeOf(x, y, false);
}
/** What the other side will go after when these five are on the floor (slots: who plays the 1 … 5). */
export function weakSpots(five: Player[], season: number, slots?: number[]): { k: 'size' | 'handler' | 'shooting' | 'soft'; pid?: string; x: number }[] {
  const g = five.map((p, i) => { const q = prep(p, season); if (slots?.[i]) q.posNum = slots[i]; return q; }), out: { k: 'size' | 'handler' | 'shooting' | 'soft'; pid?: string; x: number }[] = [];
  const nb = noBig(g); if (nb > 0.3) out.push({ k: 'size', x: nb });
  const hd = Math.max(...g.map(q => q.ft.hd)); if (hd < 0.4) out.push({ k: 'handler', x: 0.4 - hd });
  const sh = g.reduce((a, q) => a + q.ft.sh, 0); if (sh < 0.6) out.push({ k: 'shooting', x: 0.6 - sh });
  for (const q of g) { const m = q.posNum >= 3.75 ? postSlot(q.posNum) - q.post - 1.1 : -0.9 - q.per; if (m > 0.15) out.push({ k: 'soft', pid: q.p.id, x: m }); }
  return out;
}
const legs = (g: GP) => g.st.min > g.cap ? Math.min(0.6, STAX.k * (g.st.min - g.cap)) : 0;
/** athleticism right now (heavy legs take the burst first) */
const aN = (g: GP) => g.ath - STAX.ath * legs(g);
const avgAth = (on: GP[]) => { let a = 0; for (const g of on) a += aN(g); return a / on.length; };
/** Debug: running sums of lineup-fit measures over plays (to centre FIT0). */
export const fitStats: Record<string, number> = { rm: 0, nr: 0, pa: 0, n: 0, sh: 0, hd: 0, rp: 0, ck: 0, cdrive: 0, cshoot: 0, cpost: 0, chandle: 0, e2: 0, e3: 0, et: 0, hole: 0 };

interface GP {
  p: Player;
  bpm: number;
  q: number;            // coach quality score
  posNum: number;
  usg: number; tov: number; drw: number; tpr: number; p2: number; p3: number; pft: number;
  ast: number; orb: number; drb: number; stl: number; blk: number; pf: number; def: number; per: number; rim: number; post: number; hb: number; stlZ: number; astZ: number;
  endurMul: number;
  ath: number;          // athleticism now (fatigue takes some of the burst)
  cap: number;          // minutes in this game before heavy legs set in (his stamina, less if he came in tired)
  ft: FitTraits;        // lineup-fit traits (shooter, handler, rim protector, creator)
  ed: ReturnType<typeof edgeTraits>; // role matchups: what he attacks with and what he stops
  e: number;            // energy
  target: number;       // planned minutes
  inAt?: number; outAt?: number; // game time he last checked in / out (no ping-pong substitutions)
  on: boolean;
  fouls: number;
  st: StatLine;
  starter: boolean;
  injAt?: number;       // gets hurt after this many minutes
  hurt?: boolean;
}

export function posNum(pos: string): number {
  const m: Record<string, number> = { PG: 1, SG: 2, G: 1.5, GF: 2.5, SF: 3, F: 3.5, FC: 4.5, PF: 4, C: 5, 'G-F': 2.5, 'F-G': 2.5, 'F-C': 4.5, 'C-F': 4.5 };
  if (m[pos] !== undefined) return m[pos];
  const first = pos.split('-')[0];
  return m[first] ?? 3;
}

/** Fatigue at tip-off: tired legs first (rebounding, defence, steals, blocks, drawing fouls), finishing a little, shooting barely. */
export const FATIGUE = { phys: 0.022, ins: 0.011, shot: 0.005, tov: 0.008, energy: 0.008, minutes: 0.012, free: 6 };
function tired(z: number[], f: number): number[] {
  const s = Math.max(0, f - FATIGUE.free);
  if (s <= 0) return z;
  const o = z.slice();
  for (const k of [K.orb, K.drb, K.stl, K.blk, K.def, K.drw]) o[k] -= FATIGUE.phys * s;
  o[K.ins] -= FATIGUE.ins * s;
  o[K.tp] -= FATIGUE.shot * s; o[K.ft] -= FATIGUE.shot * s;
  o[K.tov] += FATIGUE.tov * s;
  return o;
}

/**
 * The athletic mismatches favour athletes a little on average (they meet the league's average, run with athletic
 * teammates, finish more breaks): his base rates give that back, so his season keeps to his ratings (measured with
 * test/statfit.ts + work/prog2/athbias.py; per unit of athleticism, in the rate's logit / log).
 */
/** the league's average athleticism on the floor (minutes-weighted; players are a little past their peak) */
export const ATH0 = -0.09;
// (refit after the fatigue fix: with athleticism no longer swamped by tiredness the engine's own bias by athleticism is
// almost gone – test/statfit.ts 1990 + 2024, residual slope on ath)
export const ATHB = { p2: 0.001, drw: 0.002, tov: -0.002, blk: -0.027, orb: 0.029, drb: 0.006, stl: 0.002, pf: -0.012 };
export function prep(p: Player, season: number): GP {
  const g = prep0(p, season), a = (p.ath ?? 0) - ATH0;
  if (a) {
    g.p2 = sigm(logit(g.p2) - ATHB.p2 * a); g.tov = sigm(logit(g.tov) - ATHB.tov * a);
    g.drw *= Math.exp(-ATHB.drw * a); g.blk *= Math.exp(-ATHB.blk * a); g.orb *= Math.exp(-ATHB.orb * a);
    g.drb *= Math.exp(-ATHB.drb * a); g.stl *= Math.exp(-ATHB.stl * a); g.pf *= Math.exp(-ATHB.pf * a);
  }
  return g;
}
function prep0(p: Player, season: number): GP {
  const fat = Math.max(0, ((p as any).fatNow ?? 0) - FATIGUE.free);
  const z = tired(p.z, (p as any).fatNow ?? 0);
  const bpm = bpmOf(p.z);
  return {
    p, bpm, q: Math.pow(Math.max(0.5, bpm + 6), C.star) * Math.max(0.6, 1 - FATIGUE.minutes * fat) * ((p as any).rotQ ?? 1), posNum: posNum(p.pos),
    usg: rate(K.usg, z[K.usg], season),
    // the rating is turnovers per action with the ball (assists included); as the man with the ball he loses it at that rate times (1 + his passes per own possession)
    tov: Math.min(0.5, rate(K.tov, C.tovAmp * z[K.tov], season) * (1 + 0.35 * rate(K.ast, z[K.ast], season) / Math.max(0.08, rate(K.usg, z[K.usg], season)))),
    drw: rate(K.drw, C.drwAmp * z[K.drw], season),
    tpr: rate(K.tpr, C.tprAmp * z[K.tpr], season),
    p2: rate(K.ins, C.insAmp * z[K.ins], season),
    p3: rate(K.tp, C.tpAmp * z[K.tp], season),
    pft: rate(K.ft, z[K.ft], season),
    ast: rate(K.ast, z[K.ast], season),
    orb: rate(K.orb, C.orbAmp * z[K.orb], season),
    drb: rate(K.drb, C.drbAmp * z[K.drb], season),
    stl: rate(K.stl, C.stlAmp * z[K.stl], season),
    blk: rate(K.blk, C.blkAmp * z[K.blk], season),
    pf: rate(K.pf, z[K.pf], season),
    def: z[K.def], hb: C.hbOn ? hiddenBoost(p.id) : 0, per: perD(z, p.ht), rim: rimD(z, p.ht), post: postD(z, p.ht), stlZ: z[K.stl], astZ: z[K.ast],
    endurMul: 1 - 0.12 * staNow(p, season),
    ath: (p.ath ?? 0) - ATH0 - ATHX.fat * fat,
    cap: capNow(p, season) - STAX.carry * fat,
    ft: fitTraits(z, posNum(p.pos)),
    ed: edgeTraits(p.z, p.pos),
    e: Math.max(0.7, 1 - FATIGUE.energy * fat), target: 0, on: false, fouls: 0, st: emptyLine(), starter: false,
    injAt: (p as any).injAt,
  };
}

/** A team's style, each from -1 to 1 (0 = neutral): pace, three-point shooting, crashing the offensive glass
 *  (against getting back in transition), defensive pressure (more turnovers, more fouls). */
export interface Tactics { pace: number; three: number; crash: number; press: number;
  focus?: number;   // -1 ball movement (shots spread, a little more efficient, more passes to lose) … 1 feed the stars
  scheme?: number;  // -1 protect the paint (concede threes) … 1 run shooters off the line (concede twos)
  zone?: number;    // -1 never zone … 0 the coach's habit … 1 zone often (legal from 2001–02)
  post?: number;    // 0 … 1 feed the post: the bigs get the ball inside
  pnr?: number;     // 0 … 1 pick and roll: the guard and the big run it – more shots for both, easier twos, a few more turnovers
  phys?: number;    // -1 conservative … 1 physical defense: contested shots, more fouls (foul trouble)
  dreb?: number;    // -1 run in transition (leak out after a miss) … 1 everybody crashes the defensive glass
  cover?: 'drop' | 'switch' | 'blitz';  // pick-and-roll coverage (undefined: the coach mixes it)
  dbl?: number;     // -1 never double the star … 1 double him whenever he has it
  mid?: number;     // shot selection: -1 rim and threes only (analytics) … 1 the mid-range game
  clutch?: number;  // late-game go-to: -1 share it (the open man) … 1 the star takes it
  hot?: number;     // 1 ride the hot hand: whoever is scoring tonight gets the ball
  draw?: number;    // -1 avoid contact (fewer free throws, fewer charges) … 1 draw fouls (more trips, more offensive fouls)
  fcp?: number;     // full-court press: -1 never … 0.5 after scores … 1 the whole game (turnovers, a faster game, tired legs)
  foulLate?: number; // fouling when behind late: -1 never … 1 early (from 1:30, down up to 12)
  hunt?: number;    // mismatches: -1 run the offence whoever guards whom … 1 hunt the weak defender every trip
  fsit?: number;    // foul trouble: -1 let them play (sit only at five) … 1 sit early
  garb?: number;    // blowouts: -1 starters stay on … 1 empty the bench early
  load?: number;    // starters' minutes: -1 load management … 1 ride the starters
}
interface Side { tid: string; gps: GP[]; on: GP[]; pts: number; q: number[]; home: boolean; paceZ: number; tac: Tactics; minutes?: Record<string, number>; depth?: number; starters?: string[]; mm?: Record<string, string>; caps?: Record<string, number>; boost?: string[]; chem?: Record<string, number> }

/** Shot-chart zones (feet on a half court, basket at 25, 5.25): restricted area, the rest of the paint, mid-range
 *  left / centre / right, corner threes left / right, threes above the break left / centre / right. */
export const SZ_NAMES = ['Restricted area', 'Paint', 'Mid-range left', 'Mid-range centre', 'Mid-range right', 'Left corner 3', 'Right corner 3', 'Left wing 3', 'Top of the key 3', 'Right wing 3'];
export function szOf(x: number, y: number, three: boolean) {
  if (three) {
    if (y <= 14) return x < 25 ? 5 : 6;
    return x < 17 ? 7 : x > 33 ? 9 : 8;
  }
  const d = Math.hypot(x - 25, y - 5.25);
  if (d < 4) return 0;
  if (Math.abs(x - 25) < 8 && y < 19) return 1;
  return x < 18 ? 2 : x > 32 ? 4 : 3;
}
export interface GameOpts { season: number; po: boolean; rng: Rng; pbp?: boolean; ctl?: Control }

/**
 * Roster fit of the tactics. A tactic pays off with the players for it: shooters for "get shooters open", a post
 * scorer for "feed the post", athletes to press and run, a rim protector to protect the paint or drop. The five on
 * the floor are compared with the league's teams (their best five: mean and spread of each trait – the norms); each
 * chosen emphasis turns its trait's z-score into a small edge on the shots (offense) or against them (defense), so
 * the same choice helps one roster and hurts another, lineup by lineup. FIT.k: logit per z per unit of emphasis.
 */
export type FitNorms = Record<string, [number, number]>;
/** the most of a team's plays one player finishes while on the floor (share of the shot/foul/turnover endings) */
export const USG_CAP = { k: 0.33, late: 0.5 };
// center: how much of the lineup's overall level is taken out of the z-scores (1: fit is only about style – a tactic
// pays for what this five is good at compared with its own other strengths, so a stronger five does not win twice)
// cap: a side's emphases together are worth at most this much (in the same units) however many of them suit the roster –
// one or two clear fits get most of it, and picking a fitting option in every group at once adds next to nothing
// (before, all of them simply added up: an average roster coached that way won 76 games)
export const FIT = { k: 0.21, to: 0.2, clip: 2.5, cx: 0.06, center: 1, lin: 0.5, cap: 0.5, toLin: 0.6, toCap: 0.75, cxCap: 0.38 };
export const fitSat = (f: number, lin = FIT.lin, cap = FIT.cap) => cap * Math.tanh(lin * f / cap);
export function fitZ(t: Record<string, number>, norms: FitNorms) {
  const z: Record<string, number> = {};
  let sum = 0, n = 0;
  for (const k in t) { const nn = norms[k]; z[k] = nn ? Math.max(-FIT.clip, Math.min(FIT.clip, (t[k] - nn[0]) / (nn[1] || 1))) : 0; if (nn) { sum += z[k]; n++; } }
  if (FIT.center && n) { const m = FIT.center * sum / n; for (const k in z) if (norms[k]) z[k] -= m; }
  return z;
}
const P = (v: number | undefined) => Math.max(0, v ?? 0), N = (v: number | undefined) => Math.max(0, -(v ?? 0));
/** The offence's fit: each emphasis times the z-score of the trait it needs. */
export function offFit(OT: Tactics, z: Record<string, number>) {
  return P(OT.three) * z.shoot + N(OT.three) * 0.5 * (z.rim + z.drw)
    + N(OT.mid) * 0.5 * (z.shoot + z.rim) + P(OT.mid) * z.mid
    + P(OT.focus) * z.star + N(OT.focus) * z.ast
    + P(OT.post) * z.post + P(OT.pnr) * 0.5 * (z.hb + z.rim)
    + P(OT.pace) * z.ath - N(OT.pace) * z.ath
    + P(OT.draw) * z.drw + P(OT.hunt) * z.star + P(OT.crash) * z.orb - N(OT.crash) * 0.6 * z.orb;
}
/**
 * Tactic against tactic: what the offence looks for against what the defence takes away (in units of FIT.cx logit on
 * the trip's shots; + the offence wins it). Shooters beat a packed paint and a zone, lose to a defence that runs them
 * off the line; drives and post-ups the other way round; a switching defence gets posted up and hunted; a drop
 * concedes the mid-range; ball movement beats traps and gambling. Each offence is about even against the field –
 * the edge comes from picking the right answer to what the other coach does.
 */
export const COUNTER: Record<string, Record<string, number>> = {
  shooters: { paint: 1, perim: -1.4, zone: 1.8, switch: -0.5, drop: 0.5, blitz: 0.4 },
  basket:   { paint: -1.2, perim: 1, zone: -0.6, press: 0.6, drop: -0.5, switch: 0.4 },
  post:     { paint: -1.2, perim: 1, switch: 1, zone: -0.6, dbl: -0.5, drop: -0.3 },
  pnr:      { drop: 1, switch: -1.2, blitz: -1, zone: 0.6, paint: -0.3, perim: 0.4 },
  star:     { switch: 0.5, phys: -0.6, dbl: -0.8, press: 0.4, zone: 0.3 },
  ball:     { blitz: 1, press: 1, zone: 0.6, switch: -0.5, phys: -0.4, perim: -0.3 },
  mid:      { drop: 1, paint: 0.8, perim: -0.6, switch: -0.6, phys: -0.4 },
  rim3:     { paint: -1.8, perim: 0.6, drop: -0.6, switch: 0.5, zone: 0.5 },
  hunt:     { switch: 1, zone: -0.8, dbl: -0.5 },
  push:     { press: 0.5, zone: 0.6, phys: -0.4, paint: -0.2 },
};
/** The offence's emphases and the defence's, by name (with their strength), for the counter table. */
export function tacTags(T: Tactics, side: 'o' | 'd'): [string, number][] {
  const t: [string, number][] = [];
  if (side === 'o') {
    if ((T.three ?? 0) > 0) t.push(['shooters', T.three]); if ((T.three ?? 0) < 0 && !(T.post ?? 0)) t.push(['basket', -T.three]);
    if ((T.post ?? 0) > 0) t.push(['post', T.post!]); if ((T.pnr ?? 0) > 0) t.push(['pnr', T.pnr!]);
    if ((T.focus ?? 0) > 0) t.push(['star', T.focus!]); if ((T.focus ?? 0) < 0) t.push(['ball', -T.focus!]);
    if ((T.mid ?? 0) > 0) t.push(['mid', T.mid!]); if ((T.mid ?? 0) < 0) t.push(['rim3', -T.mid!]);
    if ((T.hunt ?? 0) > 0) t.push(['hunt', T.hunt!]); if ((T.pace ?? 0) > 0) t.push(['push', Math.min(1, T.pace * 1.5)]);
  } else {
    if ((T.scheme ?? 0) < 0) t.push(['paint', -T.scheme!]); if ((T.scheme ?? 0) > 0) t.push(['perim', T.scheme!]);
    if (T.cover) t.push([T.cover, 1]);
    if ((T.press ?? 0) > 0) t.push(['press', T.press]); if ((T.phys ?? 0) > 0) t.push(['phys', T.phys!]);
    if ((T.zone ?? 0) > 0) t.push(['zone', T.zone!]); if ((T.dbl ?? 0) > 0) t.push(['dbl', T.dbl!]);
  }
  return t;
}
export function counterEdge(OT: Tactics, DT: Tactics) {
  let e = 0;
  for (const [o, a] of tacTags(OT, 'o')) for (const [d, b] of tacTags(DT, 'd')) e += a * b * (COUNTER[o]?.[d] ?? 0);
  return e;
}

/** The defence's fit (against the shots) and the turnovers its pressure forces. */
export function defFit(DT: Tactics, z: Record<string, number>, pressing: boolean) {
  const d = N(DT.scheme) * z.blk + P(DT.scheme) * z.def + P(DT.phys) * z.def
    + (DT.cover === 'drop' ? z.blk : DT.cover === 'switch' ? z.def : DT.cover === 'blitz' ? z.stl : 0)
    + N(DT.dreb) * 0.5 * z.ath;
  const to = P(DT.press) * z.stl + (pressing && P(DT.fcp) ? 0.5 * (z.ath + z.stl) : 0);
  return { d, to };
}
export function tacTraits(on: { bpm: number; usg: number; p3: number; p2: number; rim: number; post: number; posNum: number; ath: number; drw: number; hb: number; ast: number; orb: number; blk: number; def: number; stl: number }[]) {
  const n = on.length || 1, U = on.reduce((a, g) => a + g.usg, 0) || 1;
  const uw = (f: (g: any) => number) => on.reduce((a, g) => a + g.usg * f(g), 0) / U;
  const av = (f: (g: any) => number) => on.reduce((a, g) => a + f(g), 0) / n;
  const s = [...on].sort((a, b) => b.bpm - a.bpm);
  const bigs = on.filter(g => g.posNum >= 3.5);
  return {
    shoot: uw(g => g.p3), mid: uw(g => g.p2), rim: av(g => g.rim), post: bigs.length ? Math.max(...bigs.map(g => g.post)) : 0,
    star: s.length > 1 ? s[0].bpm - s.slice(1).reduce((a, g) => a + g.bpm, 0) / (s.length - 1) : 0,
    ath: av(g => g.ath), drw: uw(g => g.drw), hb: av(g => g.hb), ast: av(g => g.ast), orb: av(g => g.orb),
    blk: Math.max(...on.map(g => g.blk)), def: av(g => g.def), stl: av(g => g.stl),
  } as Record<string, number>;
}

/** Interactive control (clutch mode): from `fromRem` seconds left in the 4th quarter the game pauses before every possession. */
export interface Control { side: 'h' | 'a'; fromRem: number; timeouts: number; all?: boolean }   // all: the whole game is live (every possession pauses; the user's five only when he sets one)
export type OffCall = 'auto' | 'three' | 'inside' | 'iso' | 'milk' | 'quick' | 'two4one' | 'hold';
export type DefCall = 'normal' | 'pressure' | 'foul';
export interface Decision { off?: OffCall; pid?: string; def?: DefCall; timeout?: boolean; five?: string[]; auto5?: boolean; defAuto?: boolean }   // auto5: the coach (AI) takes the rotation back; defAuto: the coach runs the defence
export interface PState { pid: string; name: string; pos: string; e: number; fouls: number; on: boolean; st: StatLine; ovr: number }
export interface GameState {
  period: number; rem: number; hs: number; as: number; off: 'h' | 'a';
  h: PState[]; a: PState[]; logLen: number; timeouts: number; q: { h: number[]; a: number[] }; log: PbpEv[];
}

/** One play-by-play event. Coordinates are feet on a half court (basket at 25, 5.25). */
export interface PbpEv {
  t: number;            // elapsed game seconds
  p: number;            // period
  c: number;            // seconds left in the period
  s: 'h' | 'a' | '';    // side that acted
  k: string;            // kind: make2 make3 miss2 miss3 blk ft ftm tov orb drb foul sub period end start
  txt: string;
  hs: number; as: number;
  x?: number; y?: number;
  dsc?: 'zone' | 'switch' | 'press';       // the defence's scheme on this trip (man-to-man when absent)
  cr?: string;                              // who set the shot up (the assist, or the pass before a miss)
  pl?: string;                              // the play that produced it (iso, pnrDrive, pnrPull, roll, pop, post, cut, kick, offscreen, drive, pullup, fb, putback)
  sk?: string;                              // shot kind (dunk, layup, putback, hook, turnaround, floater, jumper, fadeaway, three, stepback)
  m?: string;                               // primary defender on the play (matchup)
  od?: number;                              // his edge over the defence on the shot (logit; + he got the better of his man, – it was well defended)
  hp?: string;                              // the help defender at the rim on a shot inside
  op?: 1;                                   // a wide-open look (nobody near him)
  mm?: 1;                                   // a real mismatch: nobody on the floor could guard him
  kk?: string;                              // the star the defence doubled – the ball was kicked out of the double team
  v?: string;                               // turnover type: strip, pick (intercepted pass), bad (pass out of bounds), travel, oob, dbl (double dribble), three (three seconds), clock (shot clock), charge / screen (offensive foul)
  fb?: 1;                                   // fast break
  bk?: 1;                                   // the miss was a blocked shot
  adv?: 1;                                  // a timeout that moves the ball up to the front court
  q?: 1;                                    // a foul with nothing to show for it (nobody stops play for it on the broadcast)
  call?: string;                            // the offence's situational call (milk, quick, hold, two4one, three)
  d?: [string, string, number][];          // stat deltas [pid, stat, n]
  on?: { h: string[]; a: string[] };       // lineups after a substitution
}
const short = (n: string) => {
  const parts = n.split(' ');
  return parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(' ')}` : n;
};

/**
 * Coach. Before the game he sets a minutes plan from player quality
 * (depth chart); during the game he keeps players near that plan, rests tired
 * players, protects players in foul trouble, plays his best five in crunch time
 * and empties the bench in blowouts.
 */
/**
 * The most a coach plays anyone in the regular season, by era: stars carried 40 minutes into the 2000s; since then
 * coaches rest them (34–36 for most stars today). Real minutes of each season's top-minute players.
 */
const MAXMIN: [number, number][] = [[1980, 40], [1995, 40.5], [2002, 41], [2008, 39.5], [2013, 38]];
export function maxMinOf(season: number) {
  if (season <= MAXMIN[0][0]) return MAXMIN[0][1];
  for (let i = 1; i < MAXMIN.length; i++) if (season <= MAXMIN[i][0]) { const [a, x] = MAXMIN[i - 1], [b, y] = MAXMIN[i]; return x + (y - x) * (season - a) / (b - a); }
  return MAXMIN[MAXMIN.length - 1][1];
}
let planSeason = 2000;
/**
 * Home court by era, as a share of C.home: the home team won ~64 % in the mid-80s, ~60 % around 2000, ~57 % in the
 * mid-2010s and ~54–55 % now (travel, rest and officiating evened it out).
 */
const HOMEK: [number, number][] = [[1985, 1.45], [2000, 1.05], [2015, 0.82], [2024, 0.5]];
export function homeKOf(season: number) {
  if (season <= HOMEK[0][0]) return HOMEK[0][1];
  for (let i = 1; i < HOMEK.length; i++) if (season <= HOMEK[i][0]) { const [a, x] = HOMEK[i - 1], [b, y] = HOMEK[i]; return x + (y - x) * (season - a) / (b - a); }
  return HOMEK[HOMEK.length - 1][1];
}
function planMinutes(side: Side, po = false) {
  planMinutes0(side, po);
  loadRule(side, po);
  starRule(side, po);
}
/** The coach's leaning on his starters' minutes (only when the minutes are not typed in): rest them or ride them. */
function loadRule(side: Side, po: boolean) {
  const L = side.tac?.load ?? 0;
  if (!L || side.minutes) return;
  const top = [...side.gps].sort((a, b) => b.target - a.target).slice(0, 5);
  const cap = (po ? C.poMax : maxMinOf(planSeason)) + (L > 0 ? 2.5 : 0);
  let moved = 0;
  for (const g of top) { const t = Math.max(18, Math.min(cap, g.target * (1 + 0.08 * L))); moved += t - g.target; g.target = t; }
  const rest = side.gps.filter(g => !top.includes(g) && g.target > 0);
  const tot = rest.reduce((a, g) => a + g.target, 0);
  if (tot > 0) for (const g of rest) g.target = Math.max(0, g.target - moved * g.target / tot);
}

/** League rule, whatever the plan (or the minutes typed in): a team's three best players play at least 24 minutes. */
export const STAR_MIN = 24;
export const topThree = (gps: GP[]) => [...gps].sort((a, b) => b.bpm - a.bpm).slice(0, 3);
const PERMS5: number[][] = (() => { const out: number[][] = []; const go = (a: number[], r: number[]) => { if (!r.length) { out.push(a); return; } r.forEach((x, i) => go([...a, x], [...r.slice(0, i), ...r.slice(i + 1)])); }; go([], [1, 2, 3, 4, 5]); return out; })();
/** How far a five is from a real lineup: put each man at PG, SG, SF, PF or C the best way; every step beyond one
 *  position away from his own counts (0: a proper five – nobody plays more than one position away). */
export function shapeMisfit(pos: number[]) {
  if (pos.length !== 5) return 0;
  let best = 1e9;
  for (const perm of PERMS5) { let c = 0; for (let i = 0; i < 5; i++) c += Math.max(0, Math.abs(pos[i] - perm[i]) - 1); if (c < best) { best = c; if (!c) break; } }
  return best;
}
/** The starting five as a real lineup: the weakest man who does not fit makes way for the best one who does
 *  (never one of the team's three best players). */
function fixStartShape(s: Side, keep: GP[]) {
  const ok = (g: GP) => g.fouls < 6 && !g.hurt;
  for (let it = 0; it < 3; it++) {
    const cur = shapeMisfit(s.on.map(g => g.posNum));
    if (!cur) return;
    let best: { out: GP; inn: GP; loss: number } | null = null;
    for (const out of s.on) {
      if (keep.includes(out)) continue;
      for (const inn of s.gps) {
        if (s.on.includes(inn) || !ok(inn)) continue;
        const nf = s.on.map(g => (g === out ? inn : g));
        if (shapeMisfit(nf.map(g => g.posNum)) >= cur) continue;
        const loss = out.q - inn.q;
        if (!best || loss < best.loss) best = { out, inn, loss };
      }
    }
    if (!best) return;
    best.out.on = false; best.inn.on = true;
    s.on = s.on.map(g => (g === best!.out ? best!.inn : g));
  }
}
function starRule(side: Side, po: boolean) {
  const top = topThree(side.gps);
  const maxMin = po ? C.poMax : 44;
  let need = 0;
  for (const g of top) { const want = Math.min(STAR_MIN, maxMin); if (g.target < want) { need += want - g.target; g.target = want; } }
  if (need <= 0) return;
  const rest = side.gps.filter(g => !top.includes(g) && g.target > 0);
  const tot = rest.reduce((a, g) => a + g.target, 0);
  if (tot > 0) for (const g of rest) g.target = Math.max(0, g.target - need * g.target / tot);
}

const MQD = 0.4, MQU = 20;   // minutes plan: how much a man's defence and his share of the offence add to his rating (coaches play their scorers: best fit of real minutes, test/accuracy.ts across eras)
function planMinutes0(side: Side, po = false) {
  // the user's own minutes: his plan, scaled to the 240 there are (those who are out lose theirs)
  if (side.minutes) {
    const want = side.gps.map(g => Math.max(0, side.minutes![g.p.id] ?? 0));
    const sum = want.reduce((a, x) => a + x, 0);
    if (sum >= 60) {
      const T = spread(want, 240, po ? C.poMax : 44);
      side.gps.forEach((g, i) => (g.target = T[i]));
      // the coach's order: his minutes decide who starts and who closes
      side.gps.forEach(g => (g.q = g.q * 0.25 + 0.75 * (side.minutes![g.p.id] ?? 0) / 4));
      return;
    }
  }
  const depth = side.depth ?? (po ? C.poDepth : C.depth), alpha = po ? C.poAlpha : C.minAlpha, maxMin = po ? C.poMax : maxMinOf(planSeason);
  // a coach plays the men the offence runs through: his rating, and how much of the game goes through him
  // (and his defence, which a box-score rating undersells: a stopper starts)
  const mq = (g: GP) => { const b = Math.max(0.5, g.bpm + 6); return g.q * Math.pow(Math.max(0.5, b + MQD * Math.max(-1.5, Math.min(3, g.def)) + MQU * (g.usg - 0.2)) / b, C.star); };
  const avail = [...side.gps];
  const n = Math.min(avail.length, depth);
  avail.sort((a, b) => mq(b) - mq(a));
  const w = avail.map((g, i) => (i < n ? Math.pow(mq(g), alpha) : 0));
  const mx = avail.map(g => side.boost?.includes(g.p.id) ? Math.min(po ? C.poMax + 2 : 44, maxMin + 4) : maxMin);   // ++: past the usual ceiling
  const T = spread(w, 240, mx);
  // positional balance: about two big men and two guards on the floor
  const bigShare = (g: GP) => (g.posNum >= 4 ? 1 : g.posNum >= 3.5 ? 0.5 : 0);
  const smallShare = (g: GP) => (g.posNum <= 2 ? 1 : g.posNum <= 2.5 ? 0.6 : g.posNum <= 3 ? 0.3 : 0);
  for (const share of [bigShare, smallShare]) {
    const have = avail.reduce((a, g, i) => a + T[i] * share(g), 0);
    const need = (share === bigShare ? 66 : 76) - have;   // (about one and a half bigs and guards at all times: a team short of them plays small rather than a scrub 38 minutes)
    if (need <= 0) continue;
    const idx = avail.map((g, i) => i).filter(i => share(avail[i]) >= 0.5 && T[i] < mx[i]);
    if (!idx.length) continue;
    let moved = 0;
    for (const i of idx) {
      const add = Math.min(mx[i] - T[i], need * (w[i] || 0.5 * Math.pow(avail[i].q, alpha)) / idx.reduce((a, j) => a + (w[j] || 0.5 * Math.pow(avail[j].q, alpha)), 0));
      T[i] += add; moved += add;
    }
    // take the minutes back from the lowest-ranked players who do not fill the need
    for (let i = avail.length - 1; i >= 0 && moved > 0.01; i--) {
      if (share(avail[i]) >= 0.5) continue;
      const take = Math.min(T[i], moved);
      T[i] -= take; moved -= take;
    }
  }
  avail.forEach((g, i) => (g.target = T[i]));
  // the coach's starting five plays a starter's minutes (24+), taken from the bench
  const st = side.gps.filter(g => side.starters?.includes(g.p.id));
  if (st.length) {
    let need = 0;
    for (const g of st) if (g.target < 24) { need += 24 - g.target; g.target = 24; }
    const bench = side.gps.filter(g => !st.includes(g) && g.target > 0);
    const tot = bench.reduce((a, g) => a + g.target, 0);
    if (tot > 0) for (const g of bench) g.target = Math.max(0, g.target - need * g.target / tot);
  }
  // the user's coach: nobody planned past his stamina unless picked for much more – what is over goes to the others
  if (side.caps) {
    for (let it = 0; it < 4; it++) {
      let over = 0;
      for (const g of side.gps) { const c = side.caps[g.p.id]; if (c != null && g.target > c) { over += g.target - c; g.target = c; } }
      if (over < 0.05) break;
      const room = side.gps.filter(g => g.target > 0 && g.target < Math.min(maxMin, side.caps![g.p.id] ?? maxMin));
      const tot = room.reduce((a, g) => a + g.target, 0);
      if (tot <= 0) break;
      for (const g of room) g.target += over * g.target / tot;
    }
  }
}

/** The minutes a coach would plan for these players (the same plan the game starts from). */
export function planPreview(players: Player[], season: number, o: { minutes?: Record<string, number>; depth?: number; po?: boolean; starters?: string[]; caps?: Record<string, number>; boost?: string[] } = {}) {
  const side = { tid: '', gps: players.map(p => prep(p, season)), on: [], pts: 0, q: [], home: true, paceZ: 0, tac: NO_TAC, minutes: o.minutes, depth: o.depth, starters: o.starters, caps: o.caps, boost: o.boost } as Side;
  planSeason = season;
  planMinutes(side, o.po);
  return Object.fromEntries(side.gps.map(g => [g.p.id, g.target]));
}

/** split `total` minutes in proportion to w, nobody above maxMin (one ceiling, or one per player) */
function spread(w: number[], total: number, maxMin: number | number[] = C.maxMin) {
  const mxOf = (i: number) => (Array.isArray(maxMin) ? maxMin[i] : maxMin);
  const target = w.map(() => 0);
  const free = w.map(x => x > 0);
  let left = total;
  for (let iter = 0; iter < 6; iter++) {
    const sw = w.reduce((a, x, i) => a + (free[i] ? x : 0), 0);
    if (sw <= 0) break;
    let over = 0;
    for (let i = 0; i < w.length; i++) if (free[i]) {
      target[i] = left * w[i] / sw;
      if (target[i] > mxOf(i)) { over += target[i] - mxOf(i); target[i] = mxOf(i); free[i] = false; }
    }
    if (over < 0.01) break;
    left = total - target.reduce((a, x, i) => a + (free[i] ? 0 : x), 0);
  }
  return target;
}

/** Does the trailing side foul at once? With the shot clock off they have to (the leaders would just run it out); while there is
 *  time for one stop they play it out; down three or four possessions only early enough to come back, and then they let it go. */
const foulOdds = (lead: number, rem: number) =>
  lead < 1 ? 0 : lead <= 2 ? (rem <= 24 && rem > 1.5 ? 1 : 0)
    : lead === 3 ? (rem <= 1.5 ? 0 : rem <= 3.5 ? 0.45 : rem <= 27 ? 1 : rem <= 34 ? 0.3 : 0)
      : lead <= 6 ? (rem <= 4.5 + 4.5 * (lead - 4) ? 0 : rem <= 33 ? 0.9 : rem <= 50 ? 0.35 : 0.1)
        : lead <= 9 ? (rem <= 6 * (lead - 4) ? 0 : rem <= 45 ? 0.5 : 0.3)
          : lead <= 11 ? (rem <= 42 ? 0 : 0.15) : 0;
/** The fourth quarter of a game that is still there to be won: the side in front plays not to lose it, the other one has nothing
 *  to lose and comes back at it. Strongest at eight or so; a blowout is a blowout. */
const easeOff = (lead: number) => { const a = Math.abs(lead); return Math.sign(lead) * (a <= 8 ? a / 8 : Math.max(0, 1 - (a - 8) / 10)); };
/** Ahead late, the other side has to foul: whoever gets the ball goes to the line. */
const foulTime = (period: number, rem: number, lead: number) => period >= 4 && ((lead >= 3 && lead <= 12 && rem <= 62) || (lead >= 1 && lead <= 12 && rem <= 26));
/** ftFive: the next trip will end at the line – the coach wants his free-throw shooters out there (and takes the poor ones off) */
function chooseLineup(side: Side, period: number, rem: number, margin: number, start: boolean, elapsed: number, ftFive = false, foe?: GP[]) {
  const avail = side.gps.filter(g => g.fouls < 6 && !g.hurt);
  const gb = side.tac?.garb ?? 0, fs = side.tac?.fsit ?? 0;
  const garbage = gb < 0 ? period >= 4 && rem < 120 && Math.abs(margin) >= 30
    : gb > 0 ? (period >= 4 && ((rem < 540 && Math.abs(margin) >= 16) || (rem < 690 && Math.abs(margin) >= 22))) || (period === 3 && rem < 120 && Math.abs(margin) >= 30)
    : period >= 4 && ((rem < 330 && Math.abs(margin) >= 20) || (rem < 540 && Math.abs(margin) >= 28));
  // the closing lineup: the best players finish any game that is still in doubt
  const crunch = (period >= 4 && ((rem < 300 && Math.abs(margin) <= 12) || (rem < 150 && Math.abs(margin) <= 16))) || period > 4;
  const allowed = fs < 0 ? 5 : (period === 1 ? 2 : period === 2 ? 3 : period === 3 ? 4 : 5) - (fs > 0 && period < 4 ? 1 : 0);
  const look = elapsed + 150;
  const score = (g: GP) => {
    let s: number;
    if (crunch) s = 100 + g.q * (0.6 + 0.4 * g.e) + (g.on && !start ? 2.5 : 0) + (ftFive ? C.ftFive * (Math.min(0.85, g.pft) - 0.75) : 0); // the closers stay together
    else if (garbage) s = -g.q + (g.target > 26 ? -1000 : 0);
    else {
      s = (g.target * look) / 2880 - g.st.min;           // minutes "owed" by the plan
      if (g.on && !start) s += C.stay;
      s += g.q * 0.004;
      // a stint lasts a few minutes: nobody comes in for one trip down the floor and goes straight back out
      if (!start && g.on && g.inAt !== undefined && elapsed - g.inAt < 120 && g.e > 0.55) s += 20;
      if (!start && !g.on && g.outAt !== undefined && elapsed - g.outAt < 90) s -= 20;
    }
    if (g.e < (crunch ? 0.08 : 0.3)) s -= 50; // at winning time only true exhaustion keeps a star on the bench
    // foul trouble: two in the first quarter, three in the first half, four in the third, five in the fourth – he sits
    // (until the closing minutes, when the best play anyway)
    if (!crunch && g.fouls >= allowed) s -= C.foulSit;
    return s;
  };
  const ranked = [...avail].sort((a, b) => score(b) - score(a));
  let five = ranked.slice(0, 5);
  // positional sanity: two ball handlers/wings (<=2.5) and two bigs (>=3.5) when the roster allows
  const small = (g: GP) => g.posNum <= 2.5, big = (g: GP) => g.posNum >= 3.5;
  for (const [ok, other] of [[small, big], [big, small], [small, big], [big, small]] as const) {
    if (five.filter(ok).length >= 2) continue;
    const cand = ranked.find(g => !five.includes(g) && ok(g) && score(g) > -40);
    if (!cand) continue;
    const otherCount = five.filter(other).length;
    const drop = [...five].reverse().find(g => !ok(g) && (!other(g) || otherCount > 2)) ?? [...five].reverse().find(g => !ok(g));
    if (!drop) continue;
    five = five.map(g => (g === drop ? cand : g));
  }
  // never three centres at once (small ball is fine): the weakest one makes way for the best non-centre
  const ctr = (g: GP) => g.posNum >= 4.5;
  while (five.filter(ctr).length > 2) {
    const cand = ranked.find(g => !five.includes(g) && !ctr(g) && score(g) > -40);
    if (!cand) break;
    const drop = five.filter(ctr).sort((a, b) => score(a) - score(b))[0];
    five = five.map(g => (g === drop ? cand : g));
  }
  // their big man scores down low and nobody here can stand up to him: a real big comes in, if there is one
  if (HOLE.on && foe && !garbage && noBig(five) > 0.35 && foe.some(g => g.posNum >= 4 && g.usg >= 0.21 && g.post >= 0.9)) {
    const cand = ranked.find(g => !five.includes(g) && g.post >= 0.9 && score(g) > -40);
    if (cand) { const inside = five.filter(g => g.posNum >= 3.5), drop = (inside.length ? inside : five).slice().sort((a, b) => score(a) - score(b))[0]; five = five.map(g => (g === drop ? cand : g)); }
  }
  // never fewer than five on the floor (a short-handed team plays its fouled-out or hurt men)
  if (five.length < 5) for (const g of side.gps) if (five.length < 5 && !five.includes(g)) five.push(g);
  for (const g of side.gps) {
    const now = five.includes(g);
    if (now && !g.on) g.inAt = elapsed;
    if (!now && g.on) g.outAt = elapsed;
    g.on = now;
  }
  side.on = five;
}

type TeamIn = { tid: string; players: Player[]; paceZ: number; tac?: Tactics; minutes?: Record<string, number>; depth?: number; fitN?: FitNorms;
  pos?: Record<string, number>;   // the coach's positions: who plays the 1 … 5 (decides matchups and the floor balance)
  starters?: string[];            // the coach's starting five
  mm?: Record<string, string>;    // defensive assignments against this opponent: their player → who guards him
  caps?: Record<string, number>;   // the user's coach plans nobody past his stamina (his legs' minutes) unless picked for much more
  boost?: string[];               // picked for much more (++): may be planned past the usual ceiling (up to 4 more minutes)
  chem?: Record<string, number> }; // team chemistry: each player's time together with this team, relative to the league's (−1 … 1)
const NO_TAC: Tactics = { pace: 0, three: 0, crash: 0, press: 0 };
export function simGame(home: TeamIn, away: TeamIn, o: GameOpts) {
  const g = gameGen(home, away, o);
  let r = g.next();
  while (!r.done) r = g.next({});
  return r.value;
}

/** The starting five (best five by quality with positional balance; the coach's named five; the league rules). */
function pickStarters(s: Side) {
    const save = s.gps.map(g => g.target);
    s.gps.forEach(g => (g.target = g.q));
    chooseLineup(s, 1, 720, 0, true, 2880);
    s.gps.forEach((g, i) => (g.target = save[i]));
    // the coach named his five: those who can play start (the rest of the five as chosen)
    const named = s.gps.filter(g => s.starters?.includes(g.p.id));
    if (named.length) {
      const five = [...named, ...s.on.filter(g => !named.includes(g))].slice(0, 5);
      for (const g of s.gps) g.on = five.includes(g);
      s.on = five;
    }
    // league rule: at most one of the three best players comes off the bench
    const top = topThree(s.gps);
    for (const g of top) {
      if (s.on.filter(x => top.includes(x)).length >= 2) break;
      if (s.on.includes(g)) continue;
      // he takes the place of the starter closest to his position who is not one of the three
      const out = s.on.filter(x => !top.includes(x)).sort((a, b) => Math.abs(a.posNum - g.posNum) - Math.abs(b.posNum - g.posNum))[0];
      if (!out) break;
      out.on = false; g.on = true;
      s.on = s.on.map(x => (x === out ? g : x));
    }
    if (!named.length) fixStartShape(s, top);
    for (const g of s.on) { g.starter = true; g.st.gs = 1; }
  }
/** Who would start for this team tonight – the same choice the game makes at tip-off (for the screens). */
export function projectedStarters(t: TeamIn, season: number, po = false): string[] {
  const s: Side = {
    tid: t.tid, gps: t.players.map(p => { const g = prep(p, season); if (t.pos?.[p.id]) g.posNum = t.pos[p.id]; return g; }), on: [], pts: 0, q: [], home: true, paceZ: t.paceZ, tac: t.tac ?? NO_TAC, minutes: t.minutes, depth: t.depth,
    starters: t.starters?.filter(Boolean), mm: t.mm, caps: t.caps, boost: t.boost, chem: t.chem,
  } as any;
  const was = planSeason;
  planSeason = season;
  try { planMinutes(s, po); pickStarters(s); } finally { planSeason = was; }
  return s.on.map(g => g.p.id);
}
export function* gameGen(home: TeamIn, away: TeamIn, o: GameOpts): Generator<GameState, ReturnType<typeof finishBox>, Decision> {
  const fitN = home.fitN ?? away.fitN;
  const { season, rng } = o;
  const seasonOf = season;
  const ctl = o.ctl;
  const mk = (t: typeof home, isHome: boolean): Side => ({
    tid: t.tid, gps: t.players.map(p => { const g = prep(p, season); if (t.pos?.[p.id]) g.posNum = t.pos[p.id]; return g; }), on: [], pts: 0, q: [], home: isHome, paceZ: t.paceZ, tac: t.tac ?? NO_TAC, minutes: t.minutes, depth: t.depth,
    starters: t.starters?.filter(Boolean), mm: t.mm, caps: t.caps, boost: t.boost, chem: t.chem,
  });
  // the five on the floor: how long they have played together, against the league's usual
  const chemOn = (s: Side) => { if (!s.chem) return 0; let x = 0; for (const g of s.on) x += s.chem[g.p.id] ?? 0; return x / 5; };
  const H = mk(home, true), A = mk(away, false);
  const E = getEraCal(season);
  const leagueTov = rate(K.tov, 0, season);
  const F0 = fit0(season), CT0 = ctr0(season);
  const leaguePf = rate(K.pf, 0, season);
  const pace = seasonPace(season) * (1 + 0.03 * (H.paceZ + A.paceZ) / 2) * (1 + 0.04 * ((H.tac.pace + A.tac.pace) / 2 - (fitN?._pace?.[0] ?? 0)));
  const T0 = (2880 / (2 * pace)) * 0.86 * C.possSec * E.pace;

  planSeason = season;
  const homeK = homeKOf(season);
  planMinutes(H, o.po); planMinutes(A, o.po);
  // starters: best five by quality with positional balance
  for (const s of [H, A]) pickStarters(s);
  let elapsed = 0;
  let clutch = false, defAuto = false;
  let offCall: OffCall = 'auto', defCall: DefCall = 'normal', isoPid: string | null = null;
  // each team's defensive identity for the night: zone only once it was legal (2001–02), switching in the
  // positionless era, otherwise man-to-man; a trailing team presses late
  const dIdent = (tid: string) => {
    const h1 = hash01(tid + season + 'zone'), h2 = hash01(tid + season + 'sw');
    return {
      zone: season >= 2002 ? (h1 < 0.25 ? 0.06 + 0.14 * hash01(tid + season + 'zz') : 0.015) : 0,
      sw: season >= 2014 ? 0.15 + 0.45 * h2 : season >= 2004 ? 0.05 + 0.1 * h2 : 0.02,
    };
  };
  let dsc: 'man' | 'zone' | 'switch' | 'press' = 'man';
  // how the last possession ended decides whether the next one can be a fast break
  let ended: 'make' | 'drb' | 'stl' | 'dead' = 'dead';
  let stopped = false; // the ball went dead during the possession (free throws, a timeout)
  let fastBreak = false, lateClock = false, earlyOff = false;
  let userFive: string[] | null = null;
  let timeoutsLeft = ctl?.timeouts ?? 0;
  let orbBy: GP | null = null, lastBlocked = false, scLeft = 24, goUp = false, deadBall = false, hurry = false, tight = 0, giveTwo = false;
  const lateTO = new Map<Side, number>();   // timeouts taken to move the ball up in the last seconds
  const orbClock = season >= 2019 ? 14 : 24;

  let offense = rng.chance(0.5) ? H : A;
  let period = 1;
  let ot = 0;
  const other = (s: Side) => (s === H ? A : H);

  // scoring runs (only for the broadcast: a coach stops a run with a timeout)
  let runSide: Side | null = null, runPts = 0;
  const toUsed = new Map<Side, number>();
  const score = (s: Side, pts: number) => {
    if (runSide === s) runPts += pts; else { runSide = s; runPts = pts; }
    s.pts += pts;
    for (const g of s.on) g.st.pm += pts;
    for (const g of other(s).on) { g.st.pm -= pts; g.st.opp += pts; }
  };
  let pressSide: Side | null = null;   // the side pressing full court on this trip: it burns more energy
  const hurtNow: [Side, GP][] = [];
  const sayHurt = () => { for (const [s, g] of hurtNow.splice(0)) ev('inj', s, `${short(g.p.name)} is hurt and leaves the game`, { m: g.p.id }); };
  const tick = (dt: number) => {
    for (const s of [H, A]) for (const g of s.gps) {
      if (g.on) {
        g.st.min += dt / 60; g.e = Math.max(0, g.e - dt * C.drain * g.endurMul * (s === pressSide ? 1.35 : 1));
        if (g.injAt !== undefined && !g.hurt && g.st.min >= g.injAt) {
          g.hurt = true;
          hurtNow.push([s, g]);   // (announced when the play is over: he finishes it, then he goes)
        }
      }
      else g.e = Math.min(1, g.e + dt * C.recover);
    }
  };
  const restAll = (amt: number) => { for (const s of [H, A]) for (const g of s.gps) g.e = Math.min(1, g.e + amt); };
  // ---- play-by-play (cosmetic draws use their own generator so results do not change)
  const log: PbpEv[] | null = o.pbp || ctl ? [] : null;
  const cr = new Rng(Math.floor(rng.s[3] * 7919 + 13));
  let pending: [string, string, number][] = [];
  let curPeriod = 1, curRem = 720;
  const inc = (g: GP, k: keyof StatLine, n = 1) => { (g.st as any)[k] += n; if (log) pending.push([g.p.id, k, n]); };
  const sideOf = (s: Side): 'h' | 'a' => (s === H ? 'h' : 'a');
  const ev = (k: string, s: Side | null, txt: string, extra: Partial<PbpEv> = {}) => {
    if (!log) return;
    const fine = curRem < 60 ? 10 : 1;   // (the last minute of a period is kept in tenths)
    log.push({ t: Math.round(elapsed * fine) / fine, p: curPeriod, c: Math.max(0, Math.round(curRem * fine) / fine), s: s ? sideOf(s) : '', k, txt, hs: H.pts, as: A.pts, d: pending.length ? pending : undefined, ...extra });
    pending = [];
  };
  const lineupKey = () => H.on.map(g => g.p.id).sort().join() + '|' + A.on.map(g => g.p.id).sort().join();
  let lastLineup = '', loggedH: GP[] | null = null, loggedA: GP[] | null = null;
  const logSubs = (prevH: GP[], prevA: GP[]) => {
    sayHurt();
    if (!log) return;
    const key = lineupKey();
    if (key === lastLineup) return;
    lastLineup = key;
    // against the five the log last showed: a change made as the quarter ran out is announced when the next one starts
    if (loggedH && loggedA) { prevH = loggedH; prevA = loggedA; }
    loggedH = H.on.slice(); loggedA = A.on.slice();
    const parts: string[] = [];
    for (const [side, prev] of [[H, prevH], [A, prevA]] as const) {
      const inn = side.on.filter(g => !prev.includes(g)).map(g => short(g.p.name));
      const out = prev.filter(g => !side.on.includes(g)).map(g => short(g.p.name));
      if (inn.length && prev.length) parts.push(`${side === H ? '{h}' : '{a}'}: ↑ ${inn.join(', ')} ↓ ${out.join(', ')}`);
    }
    if (prevH.length && !parts.length) return;
    ev('sub', null, parts.join(' · ') || 'Starting lineups', { on: { h: H.on.map(g => g.p.id), a: A.on.map(g => g.p.id) } });
  };
  /**
   * Where the shot is taken from, decided before it goes up – and it matters: a shot at the rim goes in far
   * more often than a mid-range jumper, a corner three a little more often than one above the break, a deep
   * three less. The player's overall percentages stay what his ratings say (the zones are scaled so that
   * their mix averages out to them), so a big who lives at the rim and a guard who lives in the mid-range
   * keep their real shooting – the location just decides which particular shots go in.
   */
  type Zone = { k: 'rim' | 'mid' | 'corner' | 'deep' | 'arc' | 'putback'; mix: [number, number][]; adj: number };
  const zoneOf = (three: boolean, actor: GP, fb: boolean, afterOrb: boolean, mid = 0): Zone => {
    const big = actor.posNum >= 4, season = seasonOf;
    if (three) {
      const cP = (actor.posNum <= 1.5 ? 0.14 : big ? 0.3 : 0.38) * (season < 1995 ? 0.6 : season < 2010 ? 0.85 : 1.05);
      const dP = (season >= 2013 && actor.usg > 0.24 && actor.p3 > 0.36 ? 0.3 : season >= 2008 ? 0.08 : 0.03) * (1 - cP);
      const mix: [number, number][] = [[cP, 0.12], [dP, -0.4], [1 - cP - dP, 0]];
      const u = cr.next();
      return u < cP ? { k: 'corner', mix, adj: 0.12 } : u < cP + dP ? { k: 'deep', mix, adj: -0.4 } : { k: 'arc', mix, adj: 0 };
    }
    if (afterOrb) return { k: 'putback', mix: [[1, 0]], adj: C.putback };
    // shares of two-point tries at the rim (0–3 ft, putbacks apart): basketball-reference's distance splits put
    // ~27 % of all shots there, the rest of the twos in the floater / hook / mid-range bands
    // (before the analytics era more of them were long twos: a smaller rim share for the same twos)
    const r = fb ? 0.82 : big ? (season >= 2015 ? 0.46 : 0.32) : season >= 2015 ? 0.34 : season >= 2005 ? 0.24 : 0.2;
    const mix: [number, number][] = [[r, C.zoneGap / 2], [1 - r, -C.zoneGap / 2]];
    // (a coach's shot selection moves twos from the mid-range to the rim or back: his own mix stays the reference, so
    // more rim shots really are better shots – and a mid-range team gets a little rhythm on its jumpers)
    const rr = fb || !mid ? r : Math.max(0.05, Math.min(0.9, r - (mid < 0 ? 0.08 : 0.1) * mid));
    return cr.chance(rr) ? { k: 'rim', mix, adj: C.zoneGap / 2 } : { k: 'mid', mix, adj: -C.zoneGap / 2 + (mid > 0 ? 0.08 * mid : 0) };
  };
  /** make probability from this zone, keeping the player's average over his zone mix at p */
  const zoneP = (p: number, z: Zone) => {
    const L = logit(Math.min(0.97, Math.max(0.02, p)));
    const m = z.mix.reduce((a, [w, adj]) => a + w * sigm(L + adj), 0);
    return Math.min(0.97, p * sigm(L + z.adj) / (m || p));
  };
  /**
   * Open or contested: a few shots are wide open – on the break, after a kick-out, a cutter or a roller nobody
   * picked up – and go in far more often; the rest are contested and go in a little less. Like the zones the split
   * keeps the shooter's average, so his percentages stay what his ratings say; it decides which shots fall.
   */
  const OPEN = { rim: 0.95, jump: 0.55 };
  const openOf = (three: boolean, z: Zone, fb: boolean, kick: boolean) => {
    const q = fb ? 0.5 : kick ? 0.45 : three ? 0.2 : z.k === 'rim' ? 0.22 : z.k === 'putback' ? 0.25 : 0.1;
    const A = three || z.k === 'mid' ? OPEN.jump : OPEN.rim;
    const open = cr.chance(q);
    return { open, mix: [[q, A], [1 - q, 0]] as [number, number][], adj: open ? A : 0, k: z.k } as Zone & { open: boolean };
  };
  /** exactly where the shot comes from inside its zone, and what it looks like (cosmetic stream) */
  const shotSpot = (three: boolean, actor: GP, fb: boolean, afterOrb: boolean, made: boolean, blocked: boolean, z: Zone): { x: number; y: number; rim: boolean; sk: string } => {
    const big = actor.posNum >= 4, h = hash01(actor.p.id + 'side');
    // every player has a favourite side of the floor
    const side = () => (cr.chance(0.5 + (h - 0.5) * 0.5) ? 1 : -1);
    const at = (ang: number, r: number) => ({ x: 25 + Math.sin(ang) * r, y: Math.max(1, 5.25 + Math.cos(ang) * r) });
    const season = seasonOf;
    if (three) {
      if (z.k === 'corner') { const sd = side(); return { x: sd > 0 ? 47.6 + cr.next() * 1.1 : 2.4 - cr.next() * 1.1, y: 1.5 + cr.next() * 8, rim: false, sk: 'three' }; } // behind the 22-ft corner line
      const r = 23.9 + (z.k === 'deep' ? 2.6 + cr.next() * 4.4 : cr.next() * 2.4);
      const ang = side() * (actor.posNum <= 1.5 ? cr.next() * 0.55 : 0.25 + cr.next() * 0.85);
      return { ...at(ang, r), rim: false, sk: actor.usg > 0.25 && cr.chance(0.35) ? 'stepback' : 'three' };
    }
    if (afterOrb) { const p = at((cr.next() - 0.5) * 2.2, 0.5 + cr.next() * 2.1); return { ...p, rim: true, sk: big && cr.chance(dunkP(actor) * 0.7) && made ? 'dunk' : 'putback' }; }
    if (z.k === 'rim') {
      const ang = side() * (0.15 + cr.next() * 1.1), r = cr.chance(0.06) ? 3 + cr.next() * 2.5 : 0.4 + cr.next() * 2.5;   // most within 3 ft, some a step further out
      const dunk = cr.chance(dunkP(actor) * (fb ? 1.6 : 1) * (made ? 1.15 : 0.22)) && !blocked; // dunks go in ~9 times in 10
      return { ...at(ang, r), rim: true, sk: dunk ? 'dunk' : 'layup' };
    }
    if (big) {
      // post moves from the block, or a face-up jumper from the elbow / short corner for a stretch big
      if (cr.chance((actor.tpr > 0.12 ? 0.35 : 0.12) + (season >= 2015 ? 0 : 0.2))) { const ang = side() * (cr.chance(0.5) ? 0.55 + cr.next() * 0.3 : 1.25 + cr.next() * 0.3); return { ...at(ang, 13 + cr.next() * 5), rim: false, sk: 'jumper' }; }
      const ang = side() * (0.7 + cr.next() * 0.6);
      return { ...at(ang, 5 + cr.next() * 5), rim: false, sk: cr.chance(0.6) ? 'hook' : 'turnaround' };
    }
    if (cr.chance(season >= 2015 ? 0.48 : season >= 2008 ? 0.2 : 0.15)) { const r = 4 + cr.next() * 6; return { ...at(side() * cr.next() * 0.9, r), rim: false, sk: r < 5.6 && cr.chance(made ? 0.85 : 0.4) ? 'layup' : 'floater' }; }   // the 3–10 ft band: floaters, runners, contested drives
    // mid-range: elbows, wings, baseline
    const spot = cr.next();
    const ang = side() * (spot < 0.45 ? 0.45 + cr.next() * 0.35 : spot < 0.8 ? 0.9 + cr.next() * 0.4 : 1.35 + cr.next() * 0.2);
    const r = season >= 2015 ? 11 + cr.next() * 9.5 : cr.chance(0.62) ? 16 + cr.next() * 5.5 : 10 + cr.next() * 6;   // the long two lived until the 2010s
    return { ...at(spot < 0.12 ? 0 : ang, r), rim: false, sk: actor.usg > 0.25 && cr.chance(0.3) ? 'fadeaway' : 'jumper' };
  };
  /**
   * The kind of play that produced the shot (cosmetic stream – it only tells the viewer how it happened).
   * Roles decide: a centre who does not handle the ball scores from the post, rolls or cuts – he does not
   * drive from the three-point line; ball-dominant stars isolate; shooters come off screens or spot up.
   */
  const playOf = (actor: GP, mates: GP[], three: boolean, spot: { rim: boolean; sk: string }, fb: boolean, afterOrb: boolean, passer: GP | null, putback = false): { pl: string; cr?: string } => {
    const big = actor.posNum >= 4, handler = actor.ast >= 0.2 && actor.usg >= 0.22;
    // isolations (NBA ~7–8% of plays): the stars most, but any lead scorer clears out now and then
    const star = actor.usg >= 0.27 || (actor.usg >= 0.21 && !big && cr.chance(0.45));
    const pick = (opts: [string, number][]) => { let r = cr.next() * opts.reduce((a, o) => a + o[1], 0); for (const [k, w] of opts) if ((r -= w) <= 0) return k; return opts[0][0]; };
    const passed = !!passer, by = passer?.p.id;
    // the passer decides how the shot came: a post-up big who draws a double team kicks it out to the open man;
    // a guard who drives draws help and kicks to a shooter – who either lets it fly or attacks the late closeout
    const postBig = !!passer && passer.posNum >= 4 && passer.tpr < 0.15;
    const driver = !!passer && passer.posNum <= 3.5;
    // a star handler draws a blitz on the pick and roll: two on the ball, he gets it out, 4-on-3 behind it
    const starPasser = !!passer && passer.usg >= 0.27 && passer.posNum <= 3.5;
    const P = (pl: string) => ({ pl, cr: by });
    // a handoff: the big (or a team-mate) hands it to a guard or wing coming at him, who shoots or attacks off it
    const dho = passed && !big && actor.usg >= 0.17 && !postBig && cr.chance(passer!.posNum >= 4 ? 0.55 : 0.14);
    // after an offensive rebound: a putback only when he goes straight back up – otherwise it is a reset and a new play
    if (putback) return { pl: 'putback' };
    if (afterOrb && three && by && cr.chance(0.5)) return { pl: 'kick', cr: by };
    if (fb) return P('fb');
    if (spot.sk === 'turnaround') return { pl: 'post' };
    // a hook is the post-up big's shot – but bigs also hook on the roll or off a cut
    if (spot.sk === 'hook') { const k = pick([['post', 0.4], ['roll', 0.35], ['cut', 0.25]]); return k === 'post' ? { pl: k } : P(k); }
    if (three) {
      if (dho) return P('dho');
      // spot-ups are the league's most common play; coming off screens is a shooter's specialty, not the norm
      if (passed) return P(big ? pick([['pop', 0.55], ['kick', 0.45]]) : postBig ? pick([['double', 0.7], ['kick', 0.3]]) : starPasser ? pick([['blitz', 0.35], ['kick', 0.5], ['offscreen', 0.15]]) : driver ? pick([['kick', 0.8], ['offscreen', 0.2]]) : pick([['kick', 0.7], ['offscreen', 0.3]]));
      if (big && !handler) return { pl: 'pop' };
      return { pl: star && cr.chance(0.55) ? 'iso' : pick([['pnrPull', 0.75], ['pullup', 0.25]]) };
    }
    if (spot.rim) {
      if (dho && cr.chance(0.6)) return P('dho');
      // bigs score at the rim mostly as roll men and cutters (NBA: rolls ~7%, cuts ~8%, post-ups ~4–5% of plays)
      if (big && !handler) return passed ? P(pick([['roll', 0.55], ['cut', 0.35], ['post', 0.1]])) : { pl: pick([['post', 0.25], ['roll', 0.4], ['cut', 0.35]]) };
      if (big) return passed ? P(pick([['roll', 0.4], ['cut', 0.3], ['drive', 0.3]])) : { pl: pick([['iso', 0.4], ['drive', 0.3], ['post', 0.3]]) };
      if (passed) return P(postBig ? pick([['double', 0.35], ['cut', 0.65]]) : pick([['cut', 0.55], ['kickdrive', 0.3], ['drive', 0.15]]));
      return { pl: star && cr.chance(0.55) ? 'iso' : pick([['drive', 0.3], ['pnrDrive', 0.7]]) };
    }
    if (dho) return P('dho');
    if (big && !handler) return passed ? P(pick([['pop', 0.6], ['cut', 0.2], ['kick', 0.2]])) : { pl: pick([['post', 0.7], ['pnrPull', 0.3]]) };
    if (passed) return P(postBig ? pick([['double', 0.6], ['kick', 0.4]]) : starPasser ? pick([['blitz', 0.3], ['offscreen', 0.2], ['kick', 0.5]]) : pick([['offscreen', 0.25], ['kick', 0.45], ['kickdrive', 0.3]]));
    return { pl: star && cr.chance(0.5) ? 'iso' : pick([['pullup', 0.25], ['pnrPull', 0.75]]) };
  };
  /** a teammate who could have made the pass (for misses, which have no assist): the playmakers most often */
  const passerOf = (mates: GP[]): GP | null => {
    if (!mates.length) return null;
    let r = cr.next() * mates.reduce((a, g) => a + g.ast + 0.02, 0);
    for (const g of mates) if ((r -= g.ast + 0.02) <= 0) return g;
    return mates[0];
  };
  /** how likely a finish at the rim is a dunk: size, finishing and era */
  const dunkP = (g: GP) => Math.max(0.03, Math.min(0.8, (0.12 + 0.05 * (g.p.ht - 77) + 1.4 * (g.p2 - 0.5)) * (seasonOf < 1978 ? 0.5 : 1)));
  // who commits a foul: his foul rate – softer when he is in foul trouble (he plays off, stops reaching), and never
  // a man who has already fouled out (his sixth whistle and his replacement can fall within one trip)
  const trouble = () => (curPeriod <= 1 ? 2 : curPeriod === 2 ? 3 : curPeriod === 3 ? 4 : 5);
  const pfW = (g: GP) => g.fouls >= 6 ? 0 : g.pf * (g.fouls >= trouble() ? C.pfTrouble : 1) * (g.fouls === 5 ? C.pf5 : 1);
  const foulOn = (s: Side, weights?: number[]) => {
    const on = s.on;
    const w = (weights ?? on.map(g => g.pf)).map((x, k) => on[k].fouls >= 6 ? 0 : x * (on[k].fouls >= trouble() ? C.pfTrouble : 1) * (on[k].fouls === 5 ? C.pf5 : 1));
    const i = rng.weighted(w.some(x => x > 0) ? w : on.map(() => 1));
    const g = on[i];
    g.fouls++; inc(g, 'pf');
    ev('foul', s, `Foul: ${short(g.p.name)} (${g.fouls})`);
    return g;
  };

  /** A common foul on the ball (no free throws) belongs in the middle of the trip, before the shot – not after the
   *  basket. In the play-by-play it goes where it happened: a few seconds in, and the ball comes in from the side. When
   *  the team is already over the limit (it would mean free throws) or the trip was too quick, it is only noted. */
  const sideOutFoul = (L: PbpEv[], from: number, t0: number, rem0: number) => {
    const f = L.pop()!, first = L[from], gap = first ? first.t - t0 : 0;
    let team = 0; for (const e of L) if (e.k === 'foul' && e.p === f.p && e.s === f.s) team++;
    const at = Math.round(Math.max(2, Math.min(9, gap * 0.45)));
    if (!first || L.slice(from).some(e => e.k === 'foul') || gap < 5 || gap - at < 3 || team >= (f.p > 4 ? 3 : 4) || rem0 - gap < 1) { f.q = 1; L.push(f); return; }
    // the numbers booked since the last event (the basket and its assist) stay with that event, only the foul moves
    const own = (f.d ?? []).filter(d => d[1] === 'pf'), rest = (f.d ?? []).filter(d => d[1] !== 'pf'), lastE = L[L.length - 1];
    if (rest.length) lastE.d = [...(lastE.d ?? []), ...rest];
    f.d = own.length ? own : undefined;
    const prev = L[from - 1];
    f.t = Math.round(t0) + at; f.c = Math.max(0, Math.round(rem0 - at)); f.hs = prev?.hs ?? 0; f.as = prev?.as ?? 0;
    if (prev && f.t < prev.t) { f.t = prev.t; f.c = prev.c; }
    L.splice(from, 0, f);
  };

  logSubs([], []);
  while (true) {
    const plen = period <= 4 ? 720 : 300;
    let rem = plen;
    curPeriod = period; curRem = rem;
    const startPts = [H.pts, A.pts];
    ended = 'dead'; deadBall = true;
    if (period > 1) {
      restAll(period === 3 ? 0.22 : 0.07);
      const ph = H.on, pa = A.on;
      chooseLineup(H, period, rem, H.pts - A.pts, false, elapsed, false, A.on); chooseLineup(A, period, rem, A.pts - H.pts, false, elapsed, false, H.on);
      if (ctl?.all) userFive = null;   // whole-game coaching: the user's five holds for the quarter, then the rotation is the coach's again
      if (clutch) applyUserFive();
      logSubs(ph, pa);
    }
    while (rem > 0) {
      const off = offense, def = other(off);
      // --- interactive: pause before the possession and take the coach's call
      offCall = 'auto'; defCall = 'normal'; isoPid = null;
      defAuto = false;
      const from = ended; let adv = false, userOff = false;
      if (ctl && (ctl.all || period > 4 || (period === 4 && rem <= ctl.fromRem))) {
        if (!clutch && ctl && !ctl.all) userFive = (ctl.side === 'h' ? H : A).on.map(g => g.p.id);
        clutch = true;
        const dec: Decision = (yield snapshot(period, rem, off)) ?? {};
        const user = ctl.side === 'h' ? H : A; userOff = off === user;
        if (dec.timeout && timeoutsLeft > 0) {
          timeoutsLeft--; stopped = true; if (off === user && period >= 4 && rem <= 120) adv = true;   // (the ball moves up to the front court)
          for (const s2 of [H, A]) for (const g of s2.gps) g.e = Math.min(1, g.e + (s2 === user ? 0.14 : 0.08));
          ev('timeout', user, 'Timeout');
        }
        if (dec.auto5) userFive = null;
        if (dec.five) { userFive = dec.five; applyUserFive(); }
        defAuto = !!dec.defAuto;
        if (off === user) { offCall = dec.off ?? 'auto'; isoPid = dec.pid ?? null; }
        else defCall = dec.def ?? 'normal';
      }
      aiCalls(off, def, period, rem);
      pressSide = defCall === 'pressure' ? def : null;
      // transition: a steal or a long rebound starts a break before the defence is set
      const pushes = offCall === 'quick' || offCall === 'two4one' ? 1.5 : offCall === 'milk' || offCall === 'hold' ? 0 : 1;
      // a team that crashes the offensive glass gives up more breaks after its misses
      fastBreak = defCall !== 'foul' && rem > 5 && rng.chance((ended === 'stl' ? C.fbStl : ended === 'drb' ? C.fbDrb * (1 + 1.1 * def.tac.crash) * (1 - ((off.tac.dreb ?? 0) < 0 ? 0.9 : 0.6) * (off.tac.dreb ?? 0)) : 0) * pushes * (1 + 0.15 * off.paceZ + 0.15 * off.tac.pace) * Math.exp(ATHX.fbFreq * (avgAth(off.on) - avgAth(def.on))));
      // the last seconds: a team that has to score and has the length of the floor in front of it stops the clock and gets the ball at half court
      if (!adv && !userOff && period >= 4 && !fastBreak && from !== 'stl' && defCall !== 'foul' && rem <= 24 && rem > 0.3 && off.pts <= def.pts && def.pts - off.pts <= 8 && (lateTO.get(off) ?? 0) < 2
        && rng.chance(from === 'drb' ? (rem < 8 ? 0.85 : 0.3) : rem < 7 ? 0.95 : rem < 13 ? 0.75 : 0.4)) {
        adv = true; lateTO.set(off, (lateTO.get(off) ?? 0) + 1);
        if (from === 'drb') { const w = Math.min(rem - 0.2, 0.3 + 0.5 * rng.next()); tick(w); rem -= w; elapsed += w; curRem = rem; }   // the whistle is never quite at once
        ev('timeout', off, 'Timeout', { adv: 1 });
        const ph = H.on, pa = A.on; chooseLineup(H, period, rem, H.pts - A.pts, false, elapsed, false, A.on); chooseLineup(A, period, rem, A.pts - H.pts, false, elapsed, false, H.on); if (clutch) applyUserFive(); logSubs(ph, pa);
      }
      // what it takes, on the game clock, to get a shot off from where they get the ball: out of the net it is taken out and brought up
      // (the clock stands for the throw-in only late in a period), off the glass (a second for the rebound itself) or after a steal they are already running
      const need = adv ? 1.3 : from === 'stl' ? 3 : from === 'drb' ? 5 : from === 'make' && !deadBall && rem > (period >= 4 ? 120 : 60) ? 6 : 4.3;
      ended = 'dead';
      const logFrom = log ? log.length : 0, possT = elapsed, possRem = rem;   // where this trip starts in the play-by-play
      // --- one possession (may contain several plays through offensive rebounds)
      let first = true;
      let possEnded = false;
      while (!possEnded) {
        // an offensive rebound is a new situation late in a game: the trailing side decides again (foul now that the
        // clock is short, rather than watch them dribble it out), and the offence again whether to milk it
        if (!first && period >= 4 && rem <= 60) aiCalls(off, def, period, rem);
        // possession length: most shots come mid-clock, few with the clock nearly gone
        // possession length (the shot clock as the NBA tracks it): a share are early-offense shots – pushed up the floor
        // and taken before the defence is set (not quite a break) – the rest come mid-clock, fewer with the clock
        // nearly gone; the average length is kept, so the pace stays as calibrated
        let dur: number;
        if (first) {
          const early = SHOTCLK.early, lo = Math.max(3.5, need), eMean = (lo * (lo - 3.5) + (64 - lo * lo) / 2) / 4.5, mMean = Math.max(0.5 * T0, (0.9 * T0 - early * eMean) / (1 - early) - SHOTCLK.fbComp);
          const isEarly = rng.chance(early);
          dur = isEarly ? 3.5 + 4.5 * rng.next() : (mMean / 0.9) * (0.9 - SHOTCLK.spread + SHOTCLK.spread * (rng.next() + rng.next()));
          earlyOff = isEarly && !fastBreak;
        } else {
          // an offensive board: he goes straight back up with it, or it is taken out and they start again
          goUp = !!orbBy && off.on.includes(orbBy) && (rem < 1.2 || (offCall !== 'three' && defCall !== 'foul' && rng.chance(orbBy.posNum >= 3.5 ? 0.55 : 0.4)));
          dur = goUp ? 1.5 + 1.1 * rng.next() : T0 * (0.38 + 0.6 * rng.next());
        }
        // after an offensive rebound the shot clock resets – unless the shot was blocked and never hit the rim
        if (first) scLeft = 24; else if (!lastBlocked) scLeft = orbClock;
        if (first && fastBreak) dur = (from === 'drb' ? 4.6 : 3.5) + 3.2 * rng.next();   // the length of the court takes a few seconds even at full speed (a coast-to-coast layup ≈ 4 s)
        else if (first) dur = callDuration(dur, rem, def.pts - off.pts);
        else if (offCall === 'three' || (period >= 4 && rem < 30 && def.pts > off.pts)) dur = Math.min(dur, goUp ? 9 : 2.6 + 2 * rng.next()); // chasing late: kick it out and fire at once
        else if (defCall === 'foul') dur = Math.min(dur, 2 + 2 * rng.next());   // they grabbed the offensive board: the trailing side fouls again
        dur = Math.max(first ? (defCall === 'foul' ? (from === 'drb' ? 2.6 : 1.7) : fastBreak ? 3.2 : need + (adv ? 0.5 : 1.3) * rng.next()) : goUp ? 0.5 : 2.5, Math.min(dur, first ? 23.7 : Math.min(orbClock - 0.3, scLeft - 0.3))); // within the shot clock
        lateClock = first && !fastBreak && dur >= 19;
        if (!first) earlyOff = false;
        const runOut = offCall === 'milk' && off.pts > def.pts && rem <= (first ? 24 : scLeft) && defCall !== 'foul' && period >= 4;   // ahead, and the shot clock cannot run out first (an offensive board too)
        if (runOut) dur = rem; // run it all out
        const rush = first && !runOut && defCall !== 'foul' && rem < (adv ? 0.4 : fastBreak ? 3.2 : need);   // the floor is longer than the time left: whatever they can throw up
        if (defCall === 'foul' && dur > rem - 0.2) dur = Math.min(rem * 0.6, 0.5 + 0.7 * rng.next());   // next to no time: they grab him the moment he has it
        if (dur > rem) dur = rem;
        hurry = first && adv && rem < 2.6;   // thrown in with next to nothing left: a catch and a shot, whatever is there
        const remStart = rem;
        tick(dur); rem -= dur; elapsed += dur; curRem = rem; scLeft -= dur;
        // (two possessions ahead late they guard the line and keep their hands off: the lay-up is there to be had)
        // a shot to tie or to win it: everybody knows who takes it, the defence is set and the whistle stays in the pocket
        { const d = def.pts - off.pts; giveTwo = period >= 4 && rem < 35 && d >= 4; tight = period >= 4 && rem < 24 && d >= 0 && d <= 3 && !fastBreak ? (rem < 5 ? 1.3 : 1) : 0; }
        // ahead with the shot clock turned off and nobody fouling: dribble out the clock, no shot
        if (runOut && rem <= 0) {
          ev('hold', off, `${off === H ? '{h}' : '{a}'} dribble out the clock`);
          possEnded = true; break;
        }
        if (first) orbBy = null;
        // not enough time to get down the floor: a heave from wherever they have got to
        const res = defCall === 'foul' ? intentionalFoul(off, def) : rush ? heave(off, remStart, adv ? 'adv' : from, period >= 4 && off.pts <= def.pts && def.pts - off.pts <= 3) : play(off, def, !first);
        first = false;
        fastBreak = false;
        if (res !== 'orb') possEnded = true;
        if (rem <= 0) possEnded = true;
      }
      // silent (non-shooting, non-bonus) fouls by the defence
      if (rem > 0 && rng.chance(C.silentPf * E.pf * leaguePf * 10 * (1 + 0.3 * (def.tac.phys ?? 0)) * (fitN?._pf?.[0] ?? 1))) { foulOn(def); if (log) sideOutFoul(log, logFrom, possT, possRem); }
      offense = def;
      // substitutions only on a dead ball: a whistle (free throws, a violation, a ball out of bounds, a timeout)
      // or a made basket in the last two minutes, when the clock stops – never on a live rebound or a steal.
      // A fouled-out or hurt player is replaced at once.
      const forced = [...H.on, ...A.on].some(g => g.fouls >= 6 || g.hurt);
      // a coach whose team is being run over stops the game (the broadcast shows the huddle; nothing else changes)
      if (log && runSide && runPts >= 8 && rem > 30 && !(clutch && ctl && (ctl.side === 'h' ? H : A) === other(runSide))) {
        const vic = other(runSide), used = toUsed.get(vic) ?? 0;
        if (used < 4 && (ended === 'make' || stopped)) { toUsed.set(vic, used + 1); ev('timeout', vic, `Timeout – ${runPts}–0 run`); runPts = 0; }
      }
      const dead = stopped || ended === 'dead' || (ended === 'make' && period >= 4 && rem < 120) || forced;
      deadBall = stopped; stopped = false;
      const ph = H.on, pa = A.on;
      if (dead) {
        chooseLineup(H, period, rem, H.pts - A.pts, false, elapsed, offense === H && foulTime(period, rem, H.pts - A.pts), A.on);
        chooseLineup(A, period, rem, A.pts - H.pts, false, elapsed, offense === A && foulTime(period, rem, A.pts - H.pts), H.on);
      }
      if (clutch) applyUserFive();
      if (rem > 0) logSubs(ph, pa);
    }
    H.q.push(H.pts - startPts[0]); A.q.push(A.pts - startPts[1]);
    curRem = 0;
    const over = period >= 4 && H.pts !== A.pts;
    sayHurt();
    ev(over ? 'end' : 'period', null, over ? 'Final' : period < 4 ? `End of Q${period}` : period === 4 ? 'Tied – overtime!' : `End of OT${period - 4} – another overtime`);
    if (period >= 4 && H.pts !== A.pts) break;
    if (period >= 4) ot++;
    period++;
  }

  // --------------------------------------------------------------- interactive helpers
  function snapshot(period: number, rem: number, off: Side): GameState {
    const ps = (s: Side): PState[] => s.gps.map(g => ({ pid: g.p.id, name: g.p.name, pos: g.p.pos, e: Math.round(g.e * 100) / 100, fouls: g.fouls, on: g.on, st: { ...g.st }, ovr: shownFromBpm(g.bpm) }));
    return { period, rem, hs: H.pts, as: A.pts, off: off === H ? 'h' : 'a', h: ps(H), a: ps(A), logLen: log ? log.length : 0, timeouts: timeoutsLeft, q: { h: [...H.q], a: [...A.q] }, log: log ?? [] };
  }
  function applyUserFive() {
    if (!ctl || !userFive) return;
    const side = ctl.side === 'h' ? H : A;
    const want = userFive.map(pid => side.gps.find(g => g.p.id === pid)).filter((g): g is GP => !!g && g.fouls < 6 && !g.hurt);
    if (want.length === 5 && want.every(g => side.on.includes(g))) return;
    const fill = side.on.filter(g => !want.includes(g) && g.fouls < 6 && !g.hurt);
    const bench = side.gps.filter(g => !want.includes(g) && !fill.includes(g) && g.fouls < 6 && !g.hurt).sort((a, b) => b.q - a.q);
    const five = [...want, ...fill, ...bench].slice(0, 5);
    for (const g of side.gps) g.on = false;
    for (const g of five) g.on = true;
    side.on = five;
  }
  /** The AI side's late-game strategy in interactive games. */
  /** Situational strategy of every AI-coached side (the user's calls stand in clutch mode). */
  /** How well the floor's players fit the chosen emphases (see FIT): offense edge, defense edge, turnovers forced. */
  function tacFit(off: Side, def: Side) {
    const OT = off.tac, DT = def.tac;
    if (!fitN || (OT === NO_TAC && DT === NO_TAC)) return { o: 0, d: 0, to: 0 };
    const o = (OT !== NO_TAC ? fitSat(offFit(OT, fitZ(tacTraits(off.on), fitN))) : 0) + fitSat(counterEdge(OT, DT), FIT.cx / FIT.k, FIT.cxCap);
    const dd = DT !== NO_TAC ? defFit(DT, fitZ(tacTraits(def.on), fitN), defCall === 'pressure') : { d: 0, to: 0 };
    return { o, d: fitSat(dd.d), to: fitSat(dd.to, FIT.toLin, FIT.toCap) };
  }

  function aiCalls(off: Side, def: Side, period: number, rem: number) {
    const user = ctl && clutch ? (ctl.side === 'h' ? H : A) : null;
    const lead = off.pts - def.pts;
    const late = period >= 4 && Math.abs(lead) <= 15;
    if (off !== user || offCall === 'auto') {   // 'Coach decides' on the user's side: the same situational sense
      // late game: protect a lead with the whole shot clock, play for the last shot when tied, chase points when behind
      // behind, the deficit and the clock decide: two points are enough for a small gap, a big one needs threes
      const d = -lead;
      if (period >= 4 && lead > 0 && rem <= 24) offCall = 'milk';   // ahead with the shot clock off: run it out, whatever the margin
      else if (late && lead > 0 && rem < 60) offCall = 'milk';
      else if (late && d >= 0 && d <= 2 && rem < 24) offCall = 'milk';
      else if (late && d === 3 && rem < 45) offCall = rem > 20 && rng.chance(0.35) ? 'quick' : 'three';   // (time enough for a quick two and a foul)
      else if (late && d >= 4 && d <= 6 && rem < 22) offCall = 'three';
      else if (late && d >= 4 && d <= 6 && rem < 75) offCall = 'quick';   // two possessions down: no time to run the whole clock
      else if (late && d >= 7 && rem < 45) offCall = 'three';
      else if (late && d >= 7 && rem < 100) offCall = 'quick';
      // end of a quarter: take a quick shot to get the ball back (2-for-1), or hold for the last shot
      else if (offCall === 'auto' && rem > 29 && rem < 40) offCall = 'two4one';
      else if (offCall === 'auto' && rem <= 26 && rem > 3) offCall = 'hold';
    }
    const fl = def.tac.foulLate ?? 0;
    if ((def !== user || defAuto) && late && period >= 4 && fl > 0 && lead >= 4 && lead <= 12 && rem < 95 && rem > (lead >= 9 ? 14 : 6)) defCall = 'foul';   // fouls early: the clock stops from 1:30, even down four possessions
    else if ((def !== user || defAuto) && late && period >= 4 && fl < 0) {
      // never fouls on purpose: only the press in the last minutes (and down one or two with the shot clock off, the clock)
      if (lead >= 1 && lead <= 2 && rem <= 12 && rem > 1.5) defCall = 'foul';
      else if (lead >= 5 && lead <= 14 && rem < 180 && rem > 45 && (ended === 'make' || stopped) && cr.chance(0.55)) defCall = 'pressure';
    }
    else if ((def !== user || defAuto) && late && period >= 4) {
      // trailing late: foul to stop the clock and send a poor shooter to the line
      // (down one or two with the shot clock off: foul at once and hope for misses; down three, foul only before a tying three can be set up)
      if (rem < 62 && rng.chance(foulOdds(lead, rem))) defCall = 'foul';
      // up three with a few seconds left: foul before they can get a tying three up (they get two free throws at most)
      else if (lead === -3 && rem < 5 && rem > 1 && rng.chance(0.5)) defCall = 'foul';
      // down two to four possessions in the last three minutes: press full court after scores
      else if (lead >= 5 && lead <= 14 && rem < 180 && rem > 45 && (ended === 'make' || stopped) && cr.chance(0.55)) defCall = 'pressure';
    }
    // a pressing team picks up full court after its scores (or after every dead ball, when it presses all game)
    const fcp = def.tac.fcp ?? 0;
    if (defCall === 'normal' && (def !== user || defAuto || !clutch) && fcp > 0 && (ended === 'make' || stopped || (fcp >= 1 && ended === 'dead')) && rng.chance(fcp >= 1 ? 0.8 : 0.5)) defCall = 'pressure';
    if (fcp < 0 && defCall === 'pressure' && (def !== user || defAuto)) defCall = 'normal';
    // the defence's scheme on this trip (what the viewer sees, and a nudge toward threes against a zone)
    const id = dIdent(def.tid);
    const zt = def.tac.zone ?? 0, zRate = season < 2002 ? 0 : zt < 0 ? id.zone * (1 + zt) : id.zone + zt * (0.4 - id.zone);
    dsc = defCall === 'pressure' ? 'press' : cr.chance(zRate) ? 'zone' : cr.chance(id.sw) ? 'switch' : 'man';
  }
  function callDuration(dur: number, rem: number, trail = 0) {
    if (defCall === 'foul') return Math.min(1.5 + 2.5 * rng.next(), Math.max(0.6, rem - 0.6));
    // last possession: tied → the very last shot; behind by one or two → attack with a few seconds left (time for a rebound)
    if (offCall === 'milk') { const behind = trail > 0; return rem <= 24 ? Math.max(1, rem - (behind ? 4 + rng.next() * 3 : 1 + rng.next() * 1.5)) : 18 + rng.next() * 5; }
    // chasing threes: set one up quickly, never let the clock run out on it
    if (offCall === 'three') return rem <= 24 ? Math.max(1, Math.min(dur, rem - 3 - rng.next() * 4, trail >= 4 ? 2 + rng.next() * 4 : 5 + rem * 0.3)) : Math.max(3, dur * 0.6);   // two possessions down: fire at once, there must be time to foul
    if (offCall === 'hold') return Math.max(1, rem - 1 - rng.next() * 2.5);
    if (offCall === 'quick') return 3 + rng.next() * 4;
    if (offCall === 'two4one') return Math.max(3, rem - 30 + rng.next() * 2);
    if (defCall === 'pressure') return dur * 0.85;
    return dur;
  }
  function heave(off: Side, t: number, from: string, must: boolean): 'end' | 'orb' {
    // from the far baseline he covers about seventeen feet a second once he has it (a steal or a rebound: he is already on his way)
    const D = Math.max(24.2, (from === 'adv' ? 45 : from === 'stl' ? 64 : from === 'drb' ? 82 : 86) - 17 * Math.max(0, t - (from === 'drb' ? 1.1 : 0.3)));
    // hardly any time and nothing at stake: they let it run out (nobody spoils his percentages with an eighty-foot throw)
    if (t < 0.35 || (!must && rng.chance(D > 60 ? 0.6 : D > 42 ? 0.3 : 0.05))) { ev('hold', off, `Time runs out on ${off === H ? '{h}' : '{a}'}`); return 'end'; }
    const g = off.on[rng.weighted(off.on.map(q => (0.1 + q.usg) * Math.max(0.05, q.tpr)))];
    const made = rng.chance(0.27 * Math.exp(-(D - 24) / 11)), an = log ? short(g.p.name) : '', far = D > 33;
    const an2 = (cr.next() - 0.5) * 0.9, sp = { x: Math.max(3, Math.min(47, 25 + Math.sin(an2) * D * 0.6)), y: Math.min(88, 5.25 + Math.cos(an2) * D) };
    inc(g, 'fga'); inc(g, 'tpa');
    { const a = g.st.sz ??= new Array(2 * SZ_NAMES.length).fill(0); a[2 * 8 + 1]++; if (made) a[2 * 8]++; }
    if (made) { inc(g, 'fgm'); inc(g, 'tpm'); inc(g, 'pts', 3); score(off, 3); ended = 'make'; ev('make3', off, far ? `${an} banks in a heave at the buzzer!` : `${an} hits a three at the buzzer!`, { x: sp.x, y: sp.y, sk: 'three' }); }
    else ev('miss3', off, far ? `${an}'s heave at the buzzer is no good` : `${an} misses a rushed three at the buzzer`, { x: sp.x, y: sp.y, sk: 'three' });
    return 'end';
  }
  function intentionalFoul(off: Side, def: Side): 'end' | 'orb' {
    // in the last two minutes a foul away from the ball is a free throw and the ball: they foul whoever catches it,
    // and the offence gets it to its best free-throw shooters; earlier they can hack the worst one off the ball
    // (everybody knows the foul is coming: the play is drawn up for the best of them, somebody else only gets caught with it now and then)
    const late = curRem < 120 && curPeriod >= 4;
    const target = off.on[rng.weighted(off.on.map(g => late ? Math.exp(18 * Math.min(0.92, g.pft)) * (0.35 + g.usg) * (g.posNum >= 4.5 ? 0.6 : 1) : Math.pow(1.05 - g.pft, 3)))];
    // whoever guards him does it, unless he cannot afford one
    const near = (g: GP) => 1 / (0.5 + Math.abs(g.posNum - target.posNum));
    const fw = def.on.map(g => pfW(g) * (late ? near(g) : 1)), f = def.on[rng.weighted(fw.some(x => x > 0) ? fw : def.on.map(() => 1))];
    f.fouls++; inc(f, 'pf');
    ev('foul', def, `Intentional foul: ${short(f.p.name)} (${f.fouls}) on ${short(target.p.name)}`);
    return ftTrip(off, def, target, 2);
  }

  // --------------------------------------------------------------- one play
  function play(off: Side, def: Side, afterOrb: boolean): 'end' | 'orb' {
    const on = off.on, dOn = def.on;
    const usgSum = on.reduce((a, g) => a + g.usg, 0);
    const defZ = dOn.reduce((a, g) => a + g.def, 0) / 5;
    // matchups: defenders guard the offensive player at the same position slot
    const byPos = (a: GP, b: GP) => a.posNum - b.posNum;
    const oS = [...on].sort(byPos), dS = [...dOn].sort(byPos);
    // (a coach can assign his man to their player – if both are on the floor)
    // the stopper (the coach's own matchups come first): their best perimeter defender takes our top scorer (a wing or
    // guard who carries the offence) – and the man who had him takes the stopper's man
    let stopS: GP | null = null, stopD: GP | null = null;
    {
      const star = on.filter(g => g.posNum <= 3.5 && g.usg >= 0.24).sort((a, b) => b.usg - a.usg)[0];
      const taken = new Set(Object.values(def.mm ?? {}));   // the coach's own assignments come first
      if (star && !def.mm?.[star.p.id]) {
        const slotD = dS[oS.indexOf(star)];
        const best = dOn.filter(d => d.posNum <= 3.5 && Math.abs(d.posNum - star.posNum) <= 1.5).sort((a, b) => b.per - a.per)[0];   // a wing or guard his own size: never a big chasing a point guard
        if (best && slotD && best !== slotD && !taken.has(best.p.id) && !taken.has(slotD.p.id) && best.per >= 0.6 && best.per > slotD.per + 0.5) { stopS = star; stopD = best; }
      }
    }
    const slot = (g: GP) => dS[oS.indexOf(g)] ?? dS[0];
    const guard = (g: GP) => {
      const m = def.mm?.[g.p.id]; const d = m ? dOn.find(x => x.p.id === m) : undefined; if (d) return d;
      if (stopS && stopD) { if (g === stopS) return stopD; if (slot(g) === stopD) return slot(stopS); }
      return slot(g);
    };
    // the offence looks for the weak spot: a soft or much smaller defender draws more shots
    const huntK = 1 + ((off.tac.hunt ?? 0) > 0 ? 1.2 : 0.7) * (off.tac.hunt ?? 0);
    const edge = (g: GP) => { const d = guard(g); return huntK * (C.mmUsg * (defZ - d.def) + C.mmSize * Math.max(-6, Math.min(6, g.p.ht - d.p.ht)) * (g.posNum >= 3.5 ? 1 : 0.4)); };
    const fo = off.tac.focus ?? 0, OT = off.tac, DT = def.tac;
    const holes = on.map(g => holeOf(g, guard(g), dsc === 'zone')), holeMax = Math.max(...holes), hx = (g: GP) => holes[on.indexOf(g)];
    fitStats.hole += holes.reduce((a, x) => a + x, 0);
    const { o: fitO, d: fitD, to: fitTo } = tacFit(off, def);
    const postW = (g: GP) => 1 + 0.45 * (OT.post ?? 0) * (g.posNum >= 4 ? 1 : -0.15);
    const pnrW = (g: GP) => 1 + 0.4 * (OT.pnr ?? 0) * (g.posNum <= 2 || g.posNum >= 4.5 ? 1 : -0.3);
    // winning time: the ball goes to the stars (a close game in the last five minutes, overtime) – the role players
    // spot up and the go-to men take the shots
    const winTime = (curPeriod >= 4 && curRem < 300 && Math.abs(off.pts - def.pts) <= 10) || curPeriod > 4;
    const avgPts = on.reduce((a, g) => a + g.st.pts, 0) / 5;
    const hotW = (g: GP) => ((OT.hot ?? 0) > 0 && curPeriod >= 2 ? Math.exp(Math.max(-0.6, Math.min(0.9, 0.045 * (g.st.pts - avgPts)))) : 1);
    const aw = on.map(g => Math.pow(g.usg / 0.2, C.usgExp + 0.6 * fo + (winTime ? 1.7 * (1 + 0.55 * (OT.clutch ?? 0)) : 0)) * hotW(g) * postW(g) * pnrW(g) * (0.6 + 0.4 * g.e) * Math.exp(edge(g) + huntK * HOLE.use * hx(g)) * (offCall === 'three' ? Math.max(0.03, g.tpr) ** 1.5 * 6 : 1));
    // no one ends more than about two in five of the trips he is on the floor for, however the factors stack up
    // (a dominant big in a post-up offence, hunting mismatches, hot – the real ceiling is ~40% usage); late in a
    // close game the go-to man may take more
    { const cap = (winTime ? USG_CAP.late : USG_CAP.k) + 0.03 * Math.min(2, holeMax); const S = aw.reduce((x, y) => x + y, 0); for (let i = 0; i < aw.length; i++) if (aw[i] > cap * S) aw[i] = cap / (1 - cap) * (S - aw[i]); }
    let actor = on[rng.weighted(aw)];
    // doubling their star: the ball either stays with him in traffic (turnovers) or goes out to an open shooter
    let star = on.reduce((a, g) => (g.usg > a.usg ? g : a), on[0]);
    let kick = false, dblTov = 0, freed = false;
    if ((DT.dbl ?? 0) > 0 && actor === star && !fastBreak && !afterOrb && rng.chance(0.3 * DT.dbl!)) {
      if (rng.chance(0.65)) { const rest = on.filter(g => g !== star); actor = rest[rng.weighted(rest.map(g => 0.05 + g.tpr))]; kick = true; }
      else dblTov = 0.35;
    }
    // a hole this big cannot be left alone: a second man comes, and somebody is open
    else if ((DT.dbl ?? 0) >= 0 && !fastBreak && !afterOrb && HOLE.on && hx(actor) > 0.8 && rng.chance(HOLE.dbl * hx(actor))) { star = actor; const rest = on.filter(g => g !== star); actor = rest[rng.weighted(rest.map(g => 0.05 + g.tpr))]; kick = true; freed = true; }
    const single = (DT.dbl ?? 0) < 0 && actor === star ? 0.04 * -DT.dbl! : 0;
    // the man who just grabbed the offensive rebound is under the basket: he goes right back up about half the time
    const putback = afterOrb && goUp && !!orbBy && on.includes(orbBy);
    if (putback) actor = orbBy!;
    if (offCall === 'iso' && isoPid && !afterOrb) {
      const iso = on.find(g => g.p.id === isoPid);
      if (iso && cr.chance(0.85)) actor = iso;
    }
    const callShift = offCall === 'quick' ? -0.12 : offCall === 'milk' ? -0.03 : offCall === 'inside' ? 0.04 : 0;
    const fb = fastBreak && !afterOrb, lc = lateClock && !afterOrb, fbLab = fb || (earlyOff && !afterOrb && cr.chance(0.7));
    const tag: Partial<PbpEv> = { ...(fb ? { fb: 1 as const } : {}), ...(offCall !== 'auto' && !afterOrb ? { call: offCall } : {}), ...(dsc !== 'man' && !fb ? { dsc } : {}) };
    const fat = C.fatigue * Math.max(0, C.fatBase - actor.e) + STAX.shot * legs(actor);
    // score effects: a team far ahead eases off (looser shots, less ball pressure), the one far behind plays harder –
    // big leads shrink a little more often than they grow, as in the real game (stronger as the game goes on)
    const sLead = off.pts - def.pts, sOver = Math.abs(sLead) - SCORE_FX.t;
    const scoreFx = sOver > 0 ? -Math.sign(sLead) * Math.min(SCORE_FX.cap, SCORE_FX.k * sOver) * (SCORE_FX.base + (1 - SCORE_FX.base) * Math.min(1, elapsed / 2880)) : 0;
    const homeAdv = (off.home ? C.home : -C.home) * homeK + (off.chem || def.chem ? C.chem * (chemOn(off) - chemOn(def)) : 0) + scoreFx;
    const md = guard(actor);
    const stlZ = dOn.reduce((a, g) => a + g.stlZ, 0) / 5;
    const usgShift = C.usgEff * (usgSum - 1);
    const an = log ? short(actor.p.name) : '';
    // lineup fit: shooters space the floor for everyone's twos, a real ball-handler keeps it clean,
    // a rim protector behind the defence takes away easy twos, and too many ball-dominant scorers take turns
    let fSh = 0, fHd = -1, fCk = 0, fRp = -1;
    for (const g of on) { fSh += g.ft.sh; if (g.ft.hd > fHd) fHd = g.ft.hd; fCk += g.ft.cr; }
    for (const g of dOn) if (g.ft.rp > fRp) fRp = g.ft.rp;
    const ckx = Math.max(0, fCk - 1.3);
    const noHd = HOLE.on ? Math.max(0, 0.4 - fHd) : 0, noSh = HOLE.on ? Math.max(0, 0.6 - fSh) : 0;   // nobody to bring it up and run the offence; nobody they have to guard outside
    // ball movement: good passers on the floor get everyone better looks
    let pa = 0; for (const g of on) pa += g.astZ; pa /= 5; fitStats.pa += pa;
    let hbO = 0, hbD = 0; for (const g of on) hbO += g.hb; for (const g of dOn) hbD += g.hb;
    const passQ = C.pass * (pa - C.pass0) + C.hb * 0.5 * (hbO - hbD);
    fitStats.n++; fitStats.sh += fSh; fitStats.hd += fHd; fitStats.rp += fRp; fitStats.ck += ckx;
    const fit2 = C.fitSp * (fSh - F0.sh) - C.fitRim * (fRp - F0.rp);
    const fitAll = -C.fitCk * (ckx - F0.ck);
    // role matchups: his way of attacking against the defence's answers to it, stronger when his teammates attack the same way
    const rEdge = (t: 'drive' | 'shoot' | 'post' | 'handle') => {
      const w = actor.ed.att[t];
      let nOff = 0, cDef = 0;
      for (const g of dOn) cDef += g.ed.ctr[t];
      fitStats['c' + t] += cDef;
      if (w <= 0) return 0;
      for (const g of on) if (g !== actor) nOff += g.ed.att[t];
      return C.edge * w * (1 + C.edgeMass * nOff) * (CT0[t] - cDef);
    };
    const e2 = rEdge('drive') + rEdge('post'), e3 = rEdge('shoot'), eT = rEdge('handle');
    fitStats.e2 += e2; fitStats.e3 += e3; fitStats.et += eT;

    // turnover
    // ball pressure: his own defender's hands count as much as the team's
    const pTov = sigm(logit(actor.tov) + C.tov + E.tov + C.stlDef * (C.mmDef * md.stlZ + (1 - C.mmDef) * stlZ) + 0.8 * fat - 0.5 * homeAdv - 0.3 * usgShift + (defCall === 'pressure' ? 0.35 : 0) + 0.12 * def.tac.press + 0.07 * -(OT.mid ?? 0) + 0.04 * (OT.draw ?? 0) + 0.03 * Math.max(0, OT.hunt ?? 0) + FIT.to * fitTo + (fitN?._tov?.[0] ?? 0) + 0.08 * Math.max(0, -(off.tac.focus ?? 0)) + 0.05 * (off.tac.pnr ?? 0) + (def.tac.cover === 'blitz' ? 0.12 : 0) + dblTov - HOLE.tov * hx(actor) + HOLE.noHd * noHd + (offCall === 'milk' ? 0.1 : 0) + (lc ? 0.15 : 0) - C.fitHd * (fHd - F0.hd) - eT + ATHX.tov * mismatch(aN(md), aN(actor)) + ATHX.tovN);
    if (rng.chance(pTov)) {
      inc(actor, 'tov');
      const sumStl = dOn.reduce((a, g) => a + g.stl, 0);
      if (rng.chance(Math.min(0.95, (sumStl / leagueTov) * C.stlShare * E.stl))) {
        const st = dOn[rng.weighted(dOn.map(g => g.stl * (g === md ? 2.2 : 1)))];
        inc(st, 'stl');
        // his own man strips him; anyone else jumps a passing lane
        ended = 'stl';
        if (log) ev('tov', off, st === md ? `${short(st.p.name)} strips ${an}` : `${an}'s pass is picked off by ${short(st.p.name)}`, { m: md.p.id, v: st === md ? 'strip' : 'pick', ...tag });
      } else if (actor.fouls < 6 && cr.chance(C.charge * (actor.drw > 0.3 ? 1.3 : 1) * (actor.posNum >= 4 ? 0.8 : 1))) {
        // an offensive foul: the defender beat him to the spot and took the charge (or a big man moved on a screen) – a turnover and a foul on him
        const drawer = cr.chance(0.6) ? md : dOn[Math.floor(cr.next() * dOn.length)], scr = actor.posNum >= 3.5 && cr.chance(0.55);
        actor.fouls++; inc(actor, 'pf');
        if (log && scr) ev('tov', off, `Offensive foul on ${an} (${actor.fouls}) – illegal screen`, { m: drawer.p.id, v: 'screen', ...tag });
        else if (log) ev('tov', off, `Offensive foul on ${an} (${actor.fouls}) – ${short(drawer.p.name)} takes the charge`, { m: drawer.p.id, v: 'charge', ...tag });
      } else if (log) {
        const r = cr.next();
        // (most of the balls that are thrown away are somebody's steal; the rest: a whistle far more often than a ball in the seats)
        const v = lc && r < 0.3 ? 'clock' : actor.posNum >= 3.5 ? (r < 0.22 ? 'bad' : r < 0.34 ? 'oob' : r < 0.68 || fb || afterOrb ? 'travel' : 'three') : r < 0.3 ? 'bad' : r < 0.46 ? 'oob' : r < 0.8 ? 'travel' : r < 0.9 || afterOrb || fb ? 'dbl' : 'backcourt';
        ev('tov', off, v === 'clock' ? `Shot clock violation on ${off === H ? '{h}' : '{a}'}` : v === 'bad' ? `${an} throws it away` : v === 'travel' ? `${an} travels` : v === 'three' ? `Three seconds on ${an}` : v === 'dbl' ? `Double dribble on ${an}` : v === 'backcourt' ? `Backcourt violation on ${an}` : `${an} loses it out of bounds`, { m: md.p.id, v, ...tag });
      }
      return 'end';
    }
    // free-throw trip without a field-goal attempt (shooting foul / bonus)
    const defPf = dOn.reduce((a, g) => a + g.pf, 0) / 5;
    const r = Math.max(0, actor.drw - C.andOne * 0.5);
    const qTrip = Math.min(0.45, (r / (2 + r)) * C.foulTrip * E.ftr * Math.sqrt(defPf / leaguePf) * (offCall === 'inside' ? 1.35 : 1) * (fb ? 1.2 : 1) * (1 + 0.25 * def.tac.press + 0.32 * (def.tac.phys ?? 0)) * (1 + 0.07 * (off.tac.post ?? 0)) * (1 + 0.16 * (off.tac.draw ?? 0) + 0.06 * -(off.tac.mid ?? 0)) * Math.exp(ATHX.drw * mismatch(aN(actor), aN(md)) + ATHX.drwN) * (1 + STAX.foul * legs(md)) * (1 + HOLE.ft * hx(actor)) * (fitN?._ft?.[0] ?? 1));
    if (rng.chance(qTrip * (1 - 0.3 * Math.min(1, tight)) * (giveTwo ? 0.5 : 1))) {
      foulOn(def);
      return ftTrip(off, def, actor, 2);
    }
    // field-goal attempt
    const sch = (def.tac.scheme ?? 0) * (seasonOf < 2002 ? 0.3 : 1), mov = Math.max(0, -(off.tac.focus ?? 0));
    let tprAdj = sigm(logit(Math.min(0.97, Math.max(0.003, actor.tpr))) + C.tpa + E.tpa + 0.45 * off.tac.three - 0.22 * (OT.mid ?? 0) - 0.35 * sch - (fitN?._tpa?.[0] ?? 0)
      - 0.35 * (OT.post ?? 0) * (actor.posNum >= 4 ? 1 : 0) + (DT.cover === 'drop' && actor.posNum <= 2.5 ? 0.25 : 0) + (DT.cover === 'blitz' ? 0.2 : 0) + (kick ? 0.8 : 0));
    // down three late there is no point in a two: everybody hunts a three, also after an offensive rebound
    if (offCall === 'three') tprAdj = Math.max(tprAdj, def.pts - off.pts === 3 ? 0.97 : 0.88);
    if (offCall === 'inside') tprAdj *= 0.15;
    if (dsc === 'zone' && !fb) tprAdj = sigm(logit(Math.min(0.97, Math.max(0.01, tprAdj))) + 0.25); // a zone dares you to shoot
    if (fb) tprAdj *= C.fbThree;
    const three = rng.chance(offCall === 'three' ? tprAdj : putback ? 0 : afterOrb ? tprAdj * C.putback3 : tprAdj);
    // defence on the shot: his own defender matters most, help defence (team) the rest; size inside.
    // Jumpers meet perimeter defence; shots at the rim meet the best rim protector on the floor.
    const zone = zoneOf(three, actor, fb, putback, OT.mid ?? 0);
    const look = openOf(three, zone, fb, kick);
    let defOn = C.mmDef * md.def + (1 - C.mmDef) * defZ;
    let holeS = (three ? HOLE.three * (actor.posNum >= 3.5 ? 0 : 1) : putback ? 0.5 * HOLE.shot : HOLE.shot) * hx(actor) + (three && hx(actor) < holeMax ? HOLE.grav * holeMax : 0) + (freed ? 0.25 : 0);   // (a big is not left open out there, he is beaten inside)
    if (C.split) {
      // a post-up: a big working inside, or anyone with 3+ inches on his man – his defender's size counts
      const postUp = !three && !fb && !putback && (actor.posNum >= 3.5 || actor.p.ht - md.p.ht >= 3);
      const mdPost = (own: number) => postUp ? (1 - C.postK) * own + C.postK * (md.post - postSlot(actor.posNum)) : own;
      if (three || zone.k === 'mid') {
        let pz = 0; for (const g of dOn) pz += g.per;
        defOn = C.mmDef * mdPost(md.per) + (1 - C.mmDef) * pz / 5;
      } else {
        let rm = -9; for (const g of dOn) if (g.rim > rm) rm = g.rim;
        fitStats.rm += rm; fitStats.nr++;
        defOn = C.rimK * ((1 - C.rimHelp) * mdPost(md.rim) + C.rimHelp * (rm - C.rim0));
        if (HOLE.on && !fb) holeS += HOLE.rim * noBig(dOn);
      }
    }
    // a defender on heavy legs is a step slow
    defOn -= STAX.def * legs(md);
    const size = three ? 0 : C.mmHt * Math.max(-8, Math.min(8, actor.p.ht - md.p.ht));
    const shift = holeS - 0.3 * HOLE.noHd * noHd - (three ? 0 : HOLE.noSh * noSh) + passQ + homeAdv - fat + usgShift + FIT.k * (fitO - fitD - (fitN?._off?.[0] ?? 0)) - C.def * defOn * (three ? 0.7 : 1) + size + fitAll + (three ? e3 : fit2 + e2) + callShift + (defCall === 'pressure' ? 0.08 : 0) + (fb && !three ? C.fbMake : 0) - (lc ? C.lateClock : 0) - (hurry ? 0.4 : 0) + (giveTwo && !three ? 0.45 : 0) - (curPeriod === 4 && curRem > 24 ? (curRem > 300 ? C.ease : C.easeLate) * easeOff(off.pts - def.pts) : 0) - (putback ? 0.5 : 1) * tight * (three ? C.tight3 : C.tight2);
    // what decided the shot, for the viewer (read only: nothing here draws a random number or changes the game)
    const meta: Partial<PbpEv> = log ? (() => {
      const od = Math.round((-C.def * defOn * (three ? 0.7 : 1) + size + (three ? e3 : e2) + (kick ? 0.3 : 0)) * 100) / 100;
      let help: GP | null = null;
      if (!three && zone.k === 'rim') for (const g of dOn) if (g !== md && (!help || g.rim > help.rim)) help = g;
      return { od, ...(help ? { hp: help.p.id } : {}), ...(kick ? { kk: star.p.id } : {}), ...(look.open ? { op: 1 as const } : {}), ...(hx(actor) > 0.9 && !putback ? { mm: 1 as const } : {}) };
    })() : {};
    inc(actor, 'fga'); md.st.dfga++;
    if (three) inc(actor, 'tpa');
    lastBlocked = false;
    let made: boolean;
    let blocker: GP | null = null;
    if (three) {
      made = rng.chance(zoneP(zoneP(sigm(logit(actor.p3) + C.p3 + E.p3 + shift - (sch < 0 ? 0.11 : 0.12) * sch + 0.05 * mov - 0.05 * (DT.phys ?? 0) + (DT.cover === 'blitz' ? 0.12 : DT.cover === 'drop' && actor.posNum <= 2.5 ? 0.08 : 0) + 0.04 * Math.max(0, DT.press) + (kick ? 0.1 : 0) + single), zone), look));
    } else {
      // shots at the rim get blocked far more often than jumpers (same total)
      const rimW = zone.mix[0][0], blkZ = zone.k === 'rim' ? 1.4 / (rimW * 1.4 + (1 - rimW) * 0.45) : zone.k === 'mid' ? 0.45 / (rimW * 1.4 + (1 - rimW) * 0.45) : 1;
      // athleticism: the shooter's burst against his man (on the break: against the men chasing him); the shot blocker's leap against the shooter's
      let rp = dOn[0]; for (const g of dOn) if (g.blk > rp.blk) rp = g;
      const athSh = fb ? ATHX.fb * mismatch(aN(actor), avgAth(dOn)) : (zone.k === 'rim' || zone.k === 'putback' ? ATHX.rim : ATHX.mid) * mismatch(aN(actor), aN(md));
      const pBlk = Math.min(0.3, dOn.reduce((a, g) => a + g.blk, 0) * C.blk * E.blk * blkZ * Math.exp(ATHX.blk * mismatch(aN(rp), aN(actor)) + ATHX.blkN));
      const cov = DT.cover === 'drop' ? -0.03 : DT.cover === 'switch' ? (actor.posNum >= 4 ? 0.06 : -0.02) : 0;
      const pMake = zoneP(zoneP(sigm(logit(actor.p2) + C.p2 + E.p2 + shift + (sch > 0 ? 0.08 : 0.08) * sch + (DT.cover === 'blitz' ? 0.04 : 0) + 0.04 * Math.max(0, DT.press) + 0.05 * mov + 0.04 * (OT.pnr ?? 0) - 0.05 * (DT.phys ?? 0) + cov + single + athSh + ATHX.p2N), zone), look);
      if (rng.chance(pBlk)) {
        lastBlocked = true;
        blocker = dOn[rng.weighted(dOn.map(g => g.blk * (g === md ? 2.5 : 1)))];
        inc(blocker, 'blk');
        made = false;
      } else made = rng.chance(Math.min(0.97, pMake / (1 - pBlk)));
    }
    // where exactly (now in every game – each player's season shot chart is tallied from it)
    const spot = shotSpot(three, actor, fb, putback, made, !!blocker, zone);
    { const zi = szOf(spot.x, spot.y, three), a = actor.st.sz ??= new Array(2 * SZ_NAMES.length).fill(0); a[2 * zi + 1]++; if (made) a[2 * zi]++; }
    const what = three ? 'a three' : putback ? 'a putback' : spot.rim ? 'at the rim' : 'a mid-range jumper';
    const MADE: Record<string, string> = { dunk: fb ? 'throws it down on the break' : putback ? 'slams home the putback' : 'throws it down', layup: fb ? 'scores on the break' : 'scores at the rim', putback: 'scores on the putback', hook: 'hits a hook shot', turnaround: 'hits a turnaround jumper', floater: 'drops in a floater', fadeaway: 'hits a fadeaway', jumper: 'hits a mid-range jumper' };
    const MISS: Record<string, string> = { dunk: 'misses at the rim', layup: 'misses at the rim', putback: 'misses the putback', hook: 'misses a hook shot', turnaround: 'misses a turnaround', floater: 'misses a floater', fadeaway: 'misses a fadeaway', jumper: 'misses a mid-range jumper' };
    if (made) {
      const pts = three ? 3 : 2;
      inc(actor, 'fgm'); if (three) inc(actor, 'tpm'); md.st.dfgm++;
      inc(actor, 'pts', pts); score(off, pts);
      const mates = on.filter(g => g !== actor);
      // who made the shot decides how often it was set up for him: a high-usage creator with the ball in his hands
      // (the playmakers too) scores off his own dribble far more often; a low-usage spot-up man or a big finishing at
      // the rim scores off a pass. NBA: stars ~35–55% assisted, role shooters and bigs ~80–90%. Mean kept about 1.
      const sm = (g: GP) => Math.max(0.35, Math.min(1.45, CREATE.k0 - CREATE.usg * (g.usg - 0.2) - CREATE.ast * (g.ast - 0.15)));
      // relative to the five on the floor (weighted by who shoots), so a team's – and an era's – assist rate stays as calibrated
      let smW = 0, smU = 0; for (const g of on) { smW += g.usg * sm(g); smU += g.usg; }
      const selfMake = sm(actor) / Math.max(0.3, smW / Math.max(1e-6, smU));
      const pAst = Math.min(0.97, C.ast * E.ast * mates.reduce((a, g) => a + g.ast, 0) * (three ? 1.18 : 0.94) * selfMake);
      let astTxt = '';
      let asG: GP | null = null;
      // (his own rebound straight back up: nobody passed it to him)
      if (!putback && rng.chance(pAst)) { const as = mates[rng.weighted(mates.map(g => g.ast))]; inc(as, 'ast'); astTxt = ` (assist ${short(as.p.name)})`; asG = as; }
      const play = log ? playOf(actor, mates, three, spot, fbLab, afterOrb, asG, putback) : undefined;
      const pl = play?.pl;
      ended = 'make';
      ev(three ? 'make3' : 'make2', off, three ? `${an} hits a ${spot.sk === 'stepback' && !astTxt ? 'step-back ' : ''}three${astTxt}` : `${an} ${MADE[spot.sk] ?? `scores ${fb ? 'on the break' : what}`}${astTxt}`, { x: spot.x, y: spot.y, sk: spot.sk || undefined, pl, cr: play?.cr, m: md.p.id, ...meta, ...tag });
      if (!three && rng.chance(C.andOne)) {
        foulOn(def);
        ftTrip(off, def, actor, 1);
        return 'end';
      }
      return 'end';
    }
    ev(three ? 'miss3' : 'miss2', off, blocker ? `${short(blocker.p.name)} blocks ${an}${spot.sk ? `'s ${({ dunk: 'dunk attempt', stepback: 'step-back' } as Record<string, string>)[spot.sk] ?? spot.sk}` : ''}` : three ? `${an} misses a three` : `${an} ${MISS[spot.sk] ?? `misses ${what === 'at the rim' ? 'at the rim' : what === 'a putback' ? 'the putback' : 'a mid-range jumper'}`}`, { x: spot.x, y: spot.y, sk: spot.sk || undefined, ...(blocker ? { bk: 1 as const } : {}), ...(log ? (() => { const ms = on.filter(g => g !== actor); const pp = playOf(actor, ms, three, spot, fbLab, afterOrb, cr.chance(three ? 0.55 : spot.rim ? 0.4 : 0.35) ? passerOf(ms) : null, putback); return { pl: pp.pl, cr: pp.cr }; })() : {}), m: md.p.id, ...meta, ...tag });
    return rebound(off, def, false, { three, rim: spot.rim, fb, shooter: actor });
  }

  function ftTrip(off: Side, def: Side, actor: GP, n: number): 'end' | 'orb' {
    let lastMade = true;
    for (let i = 0; i < n; i++) {
      // between free throws the ball is dead: the table can wave subs in (the shooter stays)
      if (i === n - 1 && n >= 2) midSubs(actor);
      inc(actor, 'fta');
      lastMade = rng.chance(sigm(logit(actor.pft) + C.ft + E.ft - 0.3 * C.fatigue * Math.max(0, C.fatBase - actor.e) - 0.3 * STAX.shot * legs(actor)));
      if (lastMade) { inc(actor, 'ftm'); inc(actor, 'pts'); score(off, 1); }
      ev(lastMade ? 'ft' : 'ftm', off, `${log ? short(actor.p.name) : ''} free throw ${i + 1}/${n}: ${lastMade ? 'good' : 'missed'}`);
    }
    // a made last free throw is a dead ball (subs may come in); after a miss the ball is live
    if (lastMade) { ended = 'make'; stopped = true; return 'end'; }
    return rebound(off, def, true, undefined, actor);
  }
  /** substitutions on a dead ball in the middle of a trip to the line */
  function midSubs(keep: GP) {
    const ph = H.on, pa = A.on;
    const at = H.gps.includes(keep) ? H : A;   // (he shoots the last one, then the others have the ball)
    chooseLineup(H, curPeriod, curRem, H.pts - A.pts, false, elapsed, at === A && foulTime(curPeriod, curRem, H.pts - A.pts), A.on);
    chooseLineup(A, curPeriod, curRem, A.pts - H.pts, false, elapsed, at === H && foulTime(curPeriod, curRem, A.pts - H.pts), H.on);
    for (const side of [H, A]) if (side.gps.includes(keep) && !side.on.includes(keep)) {
      const out = side.on.filter(g => !ph.concat(pa).includes(g))[0] ?? side.on[side.on.length - 1];
      for (const g of side.gps) g.on = false;
      side.on = side.on.map(g => (g === out ? keep : g));
      for (const g of side.on) g.on = true;
    }
    if (clutch) applyUserFive();
    if (curRem > 0) logSubs(ph, pa);
  }

  /** Who is near the ball when it comes off: on a break the bigs are still trailing (both ends) and the shooter is
   *  right there to follow his miss; a long three bounces out to the guards; a miss at the rim drops among the bigs. */
  function rebW(g: GP, isOff: boolean, cx?: { three: boolean; rim: boolean; fb: boolean; shooter: GP }) {
    let w0 = 1;
    if (!cx) { const q = g as any; q.rbS = (q.rbS ?? 0) + 1; q.rbN = (q.rbN ?? 0) + 1; return w0 / Math.max(0.2, q.rbS / q.rbN); }
    const big = g.posNum >= 4, guard = g.posNum <= 2;
    let w = 1;
    if (cx.fb) { w *= big ? REBX.fbBig : guard ? REBX.fbGuard : 1; if (isOff && g === cx.shooter) w *= REBX.fbShooter; }
    else if (cx.three) { w *= big ? REBX.threeBig : guard ? REBX.threeGuard : 1; if (isOff && g === cx.shooter) w *= 0.6; }
    else if (cx.rim) w *= big ? REBX.rimBig : 1;
    // relative to his own average over the game: the situation moves his rebounds between plays, it does not change
    // how many he gets (his rebounding rate is his, and calibrated) – a big still gets his boards, on the half-court misses
    const q = g as any; q.rbS = (q.rbS ?? 0) + w; q.rbN = (q.rbN ?? 0) + 1;
    return w / Math.max(0.2, q.rbS / q.rbN);
  }
  /** who has him on the other side, by position (the coach's own assignment first) */
  function byPosSlot(off: Side, def: Side, g: GP) {
    const m = def.mm?.[g.p.id], d = m ? def.on.find(x => x.p.id === m) : undefined; if (d) return d;
    const i = [...off.on].sort((a, b) => a.posNum - b.posNum).indexOf(g); return [...def.on].sort((a, b) => a.posNum - b.posNum)[i] ?? def.on[0];
  }
  function rebound(off: Side, def: Side, ft: boolean, cx?: { three: boolean; rim: boolean; fb: boolean; shooter: GP }, ftShooter?: GP): 'end' | 'orb' {
    const O = off.on.reduce((a, g) => a + g.orb * Math.max(0.4, 1 - STAX.reb * legs(g)) * (HOLE.on && g.posNum >= 3.5 && !ft ? 1 + HOLE.orb * holeOf(g, byPosSlot(off, def, g), dsc === 'zone') : 1), 0) * C.orb * E.orb * (ft ? C.orbFt : 1) * (1 + (off.tac.crash > 0 ? 0.11 : 0.07) * off.tac.crash) * Math.exp(ATHX.orb * (avgAth(off.on) - avgAth(def.on))) * (HOLE.on && !ft ? 1 + HOLE.glass * noBig(def.on) : 1);
    const D = def.on.reduce((a, g) => a + g.drb * Math.max(0.4, 1 - STAX.reb * legs(g)), 0) * (1 + 0.09 * (def.tac.dreb ?? 0));
    if (rng.chance(O / (O + D))) {
      // after a free throw the shooter stands behind the line, the defence has the inside spots on the lane: he almost never gets it back
      const g = off.on[rng.weighted(off.on.map(g => g.orb * rebW(g, true, cx) * (g === ftShooter ? 0.08 : 1)))];
      inc(g, 'orb'); orbBy = g;
      ev('orb', off, `${log ? short(g.p.name) : ''} grabs the offensive rebound`);
      return 'orb';
    }
    const g = def.on[rng.weighted(def.on.map(g => g.drb * rebW(g, false, cx)))];
    inc(g, 'drb');
    ended = 'drb';
    ev('drb', def, `${log ? short(g.p.name) : ''} grabs the rebound`);
    return 'end';
  }

  return finishBox(H, A, ot, log);
}

function finishBox(H: Side, A: Side, ot: number, log: PbpEv[] | null) {
  const box = (s: Side): Box => ({
    tid: s.tid, pts: s.pts, q: s.q,
    players: s.gps.map(g => {
      g.st.min = Math.round(g.st.min * 10) / 10;
      if (g.st.min > 0) g.st.gp = 1;
      return { pid: g.p.id, name: g.p.name, st: g.st, starter: g.starter, ...(g.hurt ? { hurt: true } : {}) };
    }),
  });
  return { home: box(H), away: box(A), ot, pbp: log ?? undefined };
}

let paceCache: Record<number, number> = {};
import { seasonInfo } from '../data';
export function seasonPace(season: number) {
  if (paceCache[season] === undefined) paceCache[season] = seasonInfo(season).league.pace;
  return paceCache[season];
}
