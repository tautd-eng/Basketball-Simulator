// What a prospect could become, as the scouts see it: his ratings at his peak (today's plus the growth to the
// potential they project – their estimate, with its error), the skills that would give him (with a chance, since
// the projection is uncertain), and the real players he resembles at their peak.
import { H, K, NK, shownOvr } from '../data';
import { potOf, scoutNow } from './scouting';
import { DEF, SKILL_MIN } from '../ui/skills';

// how the growth spreads over the ratings: skills grow, tendencies (usage, three-point volume) do not; turnovers fall
const GROW: number[] = (() => { const w = new Array(NK).fill(0.8); w[K.usg] = 0.35; w[K.tpr] = 0; w[K.tov] = -0.4; w[K.pf] = -0.3; w[K.orb] = 0.5; w[K.drb] = 0.6; w[K.ft] = 0.6; return w; })();

/** His ratings (z) at the peak the scouts project. */
export function scoutPeakZ(p: any, season: number): number[] {
  const target = potOf(p, season), now = shownOvr(p.z, p.id);
  if (target <= now) return p.z.slice();
  let lo = 0, hi = 4;
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (shownOvr(p.z.map((v: number, k: number) => v + m * GROW[k]), p.id) < target) lo = m; else hi = m; }
  return p.z.map((v: number, k: number) => v + lo * GROW[k]);
}
const phi = (x: number) => 1 / (1 + Math.exp(-1.702 * x));

/** Skills he may grow into, with the chance (the scouts' uncertainty: wider the further he has to go). */
export function projectedSkills(p: any, season: number): { k: string; icon: string; name: string; why: string; chance: number }[] {
  const zp = scoutPeakZ(p, season);
  const q = { ...p, z: zp };
  const gap = Math.max(0, potOf(p, season) - scoutNow(p));
  const sd = 0.35 + gap / 30;
  const out: any[] = [];
  for (const d of DEF) {
    if (d.min && !d.min(q)) continue;
    const c = phi((d.z(q, season) - SKILL_MIN) / sd);
    if (c >= 0.25) out.push({ k: d.k, icon: d.icon, name: d.name, why: d.why, chance: c });
  }
  return out.sort((a, b) => b.chance - a.chance).slice(0, 5);
}

// real players at their peak (best season of 1,500+ minutes): who a prospect resembles
let PEAKS: { id: string; n: string; s: number; h: number; z: number[] }[] | null = null;
function peaks() {
  if (PEAKS) return PEAKS;
  PEAKS = [];
  for (const [id, hp] of Object.entries(H.players)) {
    let best: any = null, bo = -1e9;
    for (const r of hp.s) { if (r[3] < 1500) continue; const o = shownOvr(r[7]); if (o > bo) { bo = o; best = r; } }
    if (best) PEAKS.push({ id, n: hp.n, s: best[0], h: hp.h, z: best[7] });
  }
  return PEAKS;
}
const WCOMP: number[] = (() => { const w = new Array(NK).fill(1); w[K.usg] = 0.8; w[K.tpr] = 0.8; w[K.pf] = 0.3; w[K.ft] = 0.5; return w; })();

/** The real players he resembles at his projected peak (never himself; only careers already played by this season). */
export function comps(p: any, season: number, n = 2): { id: string; n: string; s: number; d: number }[] {
  const zp = scoutPeakZ(p, season), me = String(p.id).split('~')[0];
  const out: { id: string; n: string; s: number; d: number }[] = [];
  for (const c of peaks()) {
    if (c.id === me || c.s >= season) continue;
    let d = ((p.ht - c.h) / 2.5) ** 2;
    for (let k = 0; k < NK; k++) d += WCOMP[k] * (zp[k] - c.z[k]) ** 2;
    out.push({ id: c.id, n: c.n, s: c.s, d });
  }
  return out.sort((a, b) => a.d - b.d).slice(0, n);
}
