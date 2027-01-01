import { athOf, athPeak, athAge, AW, staOf } from './athletic';
import { H, NK, K, ovrOf, bpmOf, RealSeason, RATING_LABELS, ratingOf, shownOvr, agingIndex, attrOf } from './data';
import { Player, emptyLine } from './types';
import { hash01, Rng } from './rng';

export function birthYear(b: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(b || '');
  if (!m) return NaN;
  return +m[1] + (+m[2] - 1) / 12 + (+m[3] - 1) / 365;
}
/** Age during a season (season = year it ends; age on Feb 1 like Basketball-Reference). */
export function ageIn(p: { born: number }, season: number) {
  return Math.floor(season + 1 / 12 - p.born);
}

export function realSeason(pid: string, season: number): RealSeason | undefined {
  const hp = H.players[pid];
  if (!hp) return undefined;
  return hp.s.find(s => s[0] === season);
}

/**
 * Real-career z for a season. When the player missed that season in reality
 * but played before and after, interpolate. Returns undefined after the real
 * career ended (or before it started).
 */
export function realTarget(pid: string, season: number): { z: number[]; mp: number; interp: boolean } | undefined {
  const hp = H.players[pid];
  if (!hp || !hp.s.length) return undefined;
  const s = hp.s;
  const exact = s.find(x => x[0] === season);
  if (exact) return { z: smoothZ(pid, season), mp: exact[3], interp: false };
  const before = [...s].reverse().find(x => x[0] < season);
  const after = s.find(x => x[0] > season);
  if (before && after) {
    const t = (season - before[0]) / (after[0] - before[0]);
    return { z: before[7].map((v, i) => v + (after[7][i] - v) * t), mp: 0, interp: true };
  }
  return undefined;
}

/**
 * A season's ratings as a blend of three seasons, never later ones: this one 50%, the one before 30%, the one
 * before that 20% (each earlier season aged to this one with the mean aging curve). A season with few minutes
 * counts less (full weight from 1500 minutes); missing seasons simply drop out of the blend.
 */
export const SEASON_W = [0.5, 0.3, 0.2];
const FULL_MIN = 1500;
const smoothCache = new Map<string, number[]>();
export function smoothZ(pid: string, season: number): number[] {
  const key = pid + '|' + season;
  const hit = smoothCache.get(key); if (hit) return hit;
  const hp = H.players[pid];
  const own = hp.s.find(x => x[0] === season)!;
  const age = Math.floor(season + 1 / 12 - birthYear(hp.b));
  const z = new Array(NK).fill(0);
  let w = 0;
  for (let k = 0; k < SEASON_W.length; k++) {
    const r = k ? hp.s.find(x => x[0] === season - k) : own;
    if (!r || r[3] <= 0) continue;
    const ww = SEASON_W[k] * Math.max(0.15, Math.min(1, r[3] / FULL_MIN));
    const zz = r[7].slice();
    for (let a = age - k; a < age; a++) { const ai = agingIndex(a); for (let i = 0; i < NK; i++) zz[i] += H.aging[H.keys[i]].mean[ai]; }
    for (let i = 0; i < NK; i++) z[i] += ww * zz[i];
    w += ww;
  }
  const out = w > 0 ? z.map(v => v / w) : own[7].slice();
  smoothCache.set(key, out);
  return out;
}

export function lastRealSeason(pid: string): number | undefined {
  const hp = H.players[pid];
  if (!hp || !hp.s.length) return undefined;
  return hp.s[hp.s.length - 1][0];
}
export function firstRealSeason(pid: string): number | undefined {
  const hp = H.players[pid];
  if (!hp || !hp.s.length) return undefined;
  return hp.s[0][0];
}

/**
 * Birth date, height and position from the data – and a plausible stand-in when the data has none (mostly
 * second-round picks who never played in the NBA): about 21–22 in his draft year, a wing-ish height and the
 * position that goes with it, the same every time for the same player.
 */
export function bioOf(pid: string, hp: any, season: number) {
  const h = (k: string) => hash01(pid + k);
  let born = hp?.b ? birthYear(hp.b) : NaN;
  if (!Number.isFinite(born)) {
    const ref = hp?.d?.[0] ?? (hp?.s?.length ? hp.s[0][0] - 1 : season);
    born = ref - 19.6 - 3.2 * h('age') + h('day') * 0.9;
  }
  // no bio at all in the data comes as a 6-6 forward: make him a real one
  const noBio = !hp?.b && (hp?.h ?? 78) === 78 && (hp?.p ?? 'F') === 'F';
  const ht = !noBio ? hp.h : Math.round(74 + 10 * (h('ht') + h('ht2')) / 2);
  const pos = !noBio ? hp.p : (ht <= 76 ? 'G' : ht <= 79 ? (h('pos') < 0.5 ? 'G-F' : 'F') : ht <= 81 ? 'F' : ht <= 82 ? 'F-C' : 'C');
  return { born, ht, pos };
}

export function newPlayer(pid: string, z: number[], tid: string | null, season: number): Player {
  const p = makePlayer(pid, z, tid, season);
  athOf(p, season);
  snapRatings(p, season);
  return p;
}
function makePlayer(pid: string, z: number[], tid: string | null, season: number): Player {
  const hp = H.players[pid];
  return {
    id: pid,
    name: hp?.n ?? pid,
    ...bioOf(pid, hp, season),
    z: z.slice(),
    tid,
    contract: { sal: 0.02, exp: season },
    injury: 0,
    endur: staOf(pid),
    cur: emptyLine(),
    curPo: emptyLine(),
    career: [],
    ovrHist: [],
    awards: [],
    real: !!hp && hp.s.length > 0,
    entered: season,
    scout: hash01(pid + 's') * 2 - 1,
  };
}

/** Draft-slot prior bucket (same buckets as prep). */
export function bucket(pick: number) {
  const hi = [3, 10, 20, 30, 45, 60];
  for (let i = 0; i < hi.length; i++) if (pick <= hi[i]) return i;
  return 6;
}

/**
 * Starting ratings for a draft prospect. destiny=1: his real rookie season.
 * destiny=0: an average player of his draft slot plus noise.
 */
/**
 * How a rookie's ratings go with his height (fitted once from every real rookie season): a 7-footer rebounds and
 * blocks shots, a 6'1" guard passes and shoots – whatever his draft slot. Per rating: [slope per inch, mean height].
 */
let HTB: { b: number[]; m: number } | null = null;
function heightBetas() {
  if (HTB) return HTB;
  const rows = Object.values(H.players).filter((q: any) => q.h && q.s?.length && q.s[0][7]) as any[];
  const m = rows.reduce((a, q) => a + q.h, 0) / Math.max(1, rows.length), vh = rows.reduce((a, q) => a + (q.h - m) ** 2, 0) || 1;
  const b = new Array(NK).fill(0).map((_, i) => { const zm = rows.reduce((a, q) => a + q.s[0][7][i], 0) / rows.length; return rows.reduce((a, q) => a + (q.h - m) * (q.s[0][7][i] - zm), 0) / vh; });
  // (shooting goes with height less than the rookie numbers say – bigs who never took threes: half of it)
  b[K.tp] *= 0.5; b[K.tpr] *= 0.5;
  return (HTB = { b, m });
}
export function prospectZ(pid: string, draftYear: number, destiny: number, rng: Rng): number[] {
  const hp = H.players[pid];
  const pick = hp?.d?.[1] ?? 60;
  const prior = H.draftPrior[bucket(pick)].z;
  // the slot's average prospect, shaped by his height (a big rebounds and blocks, a small guard handles and shoots), plus noise
  const hb = (hp as any)?.h ? heightBetas() : null, dh = hb ? (hp as any).h - hb.m : 0;
  // a real athlete shows it in the skills built on it (finishing, drawing fouls, the glass, blocks, defence)
  const ap = athPeak(pid) + athAge(19);
  const base = prior.map((v, i) => v + (hb ? hb.b[i] * dh : 0) + AW[i] * ap + rng.normal() * 0.55);
  const tgt = realTarget(pid, draftYear + 1) ?? (hp?.s.length ? { z: hp.s[0][7], mp: hp.s[0][3], interp: true } : undefined);
  if (tgt) return base.map((v, i) => v + destiny * (tgt.z[i] - v));
  // never played in the NBA: in the destiny world he was below his slot
  const z = base.map((v, i) => v - destiny * (i === K.tov || i === K.pf ? -0.6 : 0.6));
  // a prospect nobody has seen in the NBA yet can't enter as a finished star: a ceiling by draft slot
  const cap = pick <= 3 ? 80 : pick <= 10 ? 78 : pick <= 30 ? 76 : 73;
  if (shownOvr(z) > cap) {
    let lo = 0, hi = 1;
    for (let it = 0; it < 14; it++) { const t = (lo + hi) / 2; if (shownOvr(z.map((v, i) => prior[i] + t * (v - prior[i]))) <= cap) lo = t; else hi = t; }
    return z.map((v, i) => prior[i] + lo * (v - prior[i]));
  }
  return z;
}

/** A pick who has been abroad for some years: the prospect he was on draft day plus the usual growth (or decline) since. */
export function abroadZ(pid: string, draftYear: number, season: number, destiny: number, rng: Rng): number[] {
  const z = prospectZ(pid, draftYear, destiny, rng), b = (H.players[pid] as any)?.b as string | undefined;
  if (!b) return z;
  const age = (y: number) => y - +b.slice(0, 4) - (+b.slice(5, 7) > 2 ? 1 : 0);
  for (let y = draftYear + 1; y < season; y++) { const ai = agingIndex(age(y)); for (let i = 0; i < z.length; i++) z[i] += 0.8 * H.aging[H.keys[i]].mean[ai]; }
  return z;
}

/**
 * A rookie is a man in his first season of games, whatever the real calendar says: nothing played before it in this
 * league, and no seasons from before the league began. (A player brought over from abroad early had his real debut year
 * as his first season and was a "rookie" again when that year came round.)
 */
export function isRookie(p: Player, season: number, start: number) {
  return p.entered >= (start ?? 1980) && p.entered <= season && !p.career.some(c => c.s < season && c.gp > 0);
}

export function playerBpm(p: Player) { return bpmOf(p.z); }
export function playerOvr(p: Player) { return ovrOf(p.z); }

export function zeros() { return new Array(NK).fill(0); }

/** Record (or update) this season's overall and skill ratings for the progression view. */
export function snapRatings(p: Player, season: number) {
  const ovr = ovrOf(p.z);
  const last = p.ovrHist[p.ovrHist.length - 1];
  // [season, simulation overall, displayed overall]
  const sh = shownOvr(p.z, p.id);
  if (last && last[0] === season) { last[1] = ovr; (last as any)[2] = sh; } else p.ovrHist.push([season, ovr, sh] as any);
  const row = [season, ...RATING_LABELS.map(r => attrOf(p.z, r))];
  p.rh ??= [];
  const lr = p.rh[p.rh.length - 1];
  if (lr && lr[0] === season) p.rh[p.rh.length - 1] = row; else p.rh.push(row);
}

/** "Name (OVR 85, age 27)" for news and trade texts (displayed overall scale). */
export function tagOf(p: Player, season: number, ageOffset = 0) {
  return `${p.name} (OVR ${shownOvr(p.z, p.id)}, age ${ageIn(p, season) + ageOffset})`;
}

/** Add an entry to a player's career history. */
export function addTx(p: Player, season: number, t: string, d?: number) {
  (p.tx ??= []).push({ s: season, t, ...(d !== undefined ? { d } : {}) });
  if (p.tx.length > 80) p.tx.shift();
}
