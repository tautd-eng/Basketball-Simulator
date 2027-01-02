// What the teams wear on the floor: the colours of the numbers picked so they can be read, a cut of its own for every
// club and era (side panels, pinstripes, a yoke, a fading hem …) and the name across the chest. All of it made up here
// from the team's two colours – no real uniforms are copied.
import { hash01 } from '../rng';
import type { Kit } from './athlete';

const rgb = (h: string) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const lin = (v: number) => { const s = v / 255; return s <= 0.04 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const Lr = (h: string) => { const [r, g, b] = rgb(h); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
/** WCAG contrast of two colours, 1 … 21 */
export const contrast = (a: string, b: string) => { const x = Lr(a), y = Lr(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const dim = (h: string, f: number) => '#' + rgb(h).map(v => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0')).join('');

type Pat = NonNullable<Kit['pat']>;
const CUTS: [number, [Pat | '', number][]][] = [
  [1990, [['', 50], ['side', 30], ['hem', 20]]],
  [2004, [['side', 36], ['pin', 20], ['', 16], ['fade', 14], ['yoke', 14]]],
  [2018, [['side', 42], ['', 22], ['hem', 12], ['pin', 10], ['yoke', 14]]],
  [9999, [['side', 34], ['', 20], ['hem', 18], ['yoke', 16], ['pin', 12]]],
];
const WHITE = '#f4f4f2', INK = '#191b21';

export function makeKit(home: boolean, prim: string, sec: string, abbr: string, season: number, word?: string): Kit {
  const jersey = home ? WHITE : prim;
  const s2 = sec === '#111111' || sec === '#2a2a2a' ? (home ? INK : WHITE) : sec;
  const trim = home ? (contrast(prim, WHITE) < 1.7 ? (contrast(s2, WHITE) > 2 ? s2 : INK) : prim) : contrast(s2, prim) < 1.25 ? WHITE : s2;
  const trim2 = home ? (trim === s2 ? prim : s2) : dim(prim, 0.55);
  // the number: the team's own second colour if it can be read on the cloth, else white (or ink) with that colour round it
  const own = home ? [trim, s2] : [trim];
  const num = own.find(c => contrast(c, jersey) >= (home ? 3 : 3.6)) ?? (contrast(WHITE, jersey) > contrast(INK, jersey) ? WHITE : INK);
  const edge = num === trim ? (contrast(trim2, num) > 1.5 ? trim2 : home ? '#c9ccd2' : dim(prim, 0.5)) : contrast(trim, num) > 1.5 ? trim : trim2;
  const cuts = CUTS.find(([y]) => season < y)!, L = cuts[1];
  let r = hash01(`${abbr}|cut|${cuts[0]}`) * L.reduce((a, x) => a + x[1], 0), pat: Pat | '' = '';
  for (const [p, w] of L) { r -= w; if (r < 0) { pat = p; break; } }
  return { jersey, trim, trim2, shorts: jersey, num, edge, pat: pat || undefined, word: word?.toUpperCase() };
}
