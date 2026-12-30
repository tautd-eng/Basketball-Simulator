// The generated portraits: an illustrated head and shoulders in the team's jersey, lit from the upper left, drawn as
// an SVG picture. Everything comes from the FaceSpec (skin, hairstyle, facial hair, the proportions of the face), so
// the same man looks the same everywhere. Two levels of detail: small ones in tables leave out what nobody can see.
import type { FaceSpec } from './art';

const hexOf = (h: string) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const toHex = (r: number, g: number, b: number) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a: string, b: string, t: number) => { const A = hexOf(a), B = hexOf(b); return toHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); };
/** darker, keeping the warmth of the skin */
const deep = (h: string, f: number) => { const [r, g, b] = hexOf(h); return toHex(r * Math.pow(f, 0.8), g * f, b * Math.pow(f, 1.05)); };
const lite = (h: string, t: number) => mix(h, '#fff0dc', t);
const lum = (h: string) => { const [r, g, b] = hexOf(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const n1 = (v: number) => (Math.round(v * 100) / 100).toString();
/** a path from numbers and letters, rounded */
const P = (...a: (string | number)[]) => a.map(x => (typeof x === 'number' ? n1(x) : x)).join(' ');
const rnd = (seed: number) => { let s = (seed * 2654435761) >>> 0 || 7; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return (s % 10007) / 10007; }; };

export function portraitSVG(f: FaceSpec, jersey: string, trim: string, fine: boolean): string {
  const skin = f.skin, cx = 50;
  const W = f.headW * 1.52, H = f.headH * 1.56, T = 17.5 + (35 - f.headH) * 0.5, B = T + H, hw = W / 2;
  const eyeY = T + H * 0.505, noseY = T + H * 0.705, mouthY = T + H * 0.815;
  const jx = hw * (0.75 + 0.17 * f.jaw), jy = T + H * 0.835, kx = hw * (0.25 + 0.17 * f.chin);
  const s1 = deep(skin, 0.8), s2 = deep(skin, 0.62), s3 = deep(skin, 0.42), l1 = lite(skin, 0.2), l2 = lite(skin, 0.4);
  const hc = f.hairColor, hcD = deep(hc, 0.6), hcL = lite(hc, f.dark ? 0.16 : 0.24);
  const R = rnd(Math.round(f.jaw * 997 + f.nose * 613 + 11));
  const out: string[] = [];
  const el = (d: string, fill: string, x = '') => { out.push(`<path d="${d}" fill="${fill}" ${x}/>`); };
  const st = (d: string, c: string, w: number, x = '') => { out.push(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${n1(w)}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`); };
  const ov = (x: number, y: number, rx: number, ry: number, c: string, a = '') => { out.push(`<ellipse cx="${n1(x)}" cy="${n1(y)}" rx="${n1(rx)}" ry="${n1(ry)}" fill="${c}" ${a}/>`); };
  const soft = fine ? 'filter="url(#b2)"' : '', soft1 = fine ? 'filter="url(#b1)"' : '';

  const head = P('M', cx - hw, eyeY - H * 0.08, 'C', cx - hw * 1.03, T + H * 0.13, cx - hw * 0.62, T, cx, T, 'C', cx + hw * 0.62, T, cx + hw * 1.03, T + H * 0.13, cx + hw, eyeY - H * 0.08,
    'C', cx + hw, eyeY + H * 0.08, cx + hw * 0.96, eyeY + H * 0.2, cx + jx, jy, 'C', cx + jx * 0.88, jy + H * 0.075, cx + kx * 1.75, B - 0.4, cx + kx * 0.6, B + 0.2, 'Q', cx, B + 1.1, cx - kx * 0.6, B + 0.2,
    'C', cx - kx * 1.75, B - 0.4, cx - jx * 0.88, jy + H * 0.075, cx - jx, jy, 'C', cx - hw * 0.96, eyeY + H * 0.2, cx - hw, eyeY + H * 0.08, cx - hw, eyeY - H * 0.08, 'Z');

  // ---- behind: hair that stands out around the head or falls behind it
  const clumps = (x: number, y: number, rx: number, ry: number, n: number, r: number, c: string, from = 0, to = Math.PI * 2) => { let d = ''; for (let i = 0; i <= n; i++) { const a = from + (to - from) * i / n, q = r * (0.85 + R() * 0.35); d += P('M', x + Math.cos(a) * rx - q, y + Math.sin(a) * ry, 'a', q, q, 0, 1, 0, q * 2, 0, 'a', q, q, 0, 1, 0, -q * 2, 0, ''); } el(d, c); };
  const back = () => {
    if (f.hair === 'afro' || f.hair === 'fro') {
      const g = f.hair === 'afro' ? 1 : 0.55, rx = hw + 9.5 * g + 1, ry = H * 0.36 + 7.5 * g, y = T + H * 0.24;
      ov(cx, y, rx, ry, 'url(#hair)'); clumps(cx, y, rx - 0.6, ry - 0.6, fine ? 34 : 18, fine ? 2.1 : 2.8, hc, Math.PI * 0.86, Math.PI * 2.14);
    } else if (f.hair === 'dreads') {
      ov(cx, T + H * 0.3, hw + 4, H * 0.36, hcD);
      for (const sd of [-1, 1]) for (let i = 0; i < 5; i++) { const x = cx + sd * (hw - 2.5 + i * 1.75), len = H * (0.86 - i * 0.07) + R() * 4; st(P('M', x - sd * 3, T + H * 0.16, 'C', x + sd * 2, T + H * 0.3, x + sd * 1.2, T + H * 0.6, x + sd * (0.4 - i * 0.3), T + len), i % 2 ? hc : hcD, 3.3); if (fine) st(P('M', x - sd * 3, T + H * 0.16, 'C', x + sd * 2, T + H * 0.3, x + sd * 1.2, T + H * 0.6, x + sd * (0.4 - i * 0.3), T + len), hcL, 1.1, 'stroke-dasharray="0.9 1.7" opacity="0.7"'); }
    } else if (f.hair === 'mop') el(P('M', cx - hw - 3, T + H * 0.66, 'C', cx - hw - 7, T + H * 0.1, cx - hw * 0.5, T - 6, cx, T - 6, 'C', cx + hw * 0.5, T - 6, cx + hw + 7, T + H * 0.1, cx + hw + 3, T + H * 0.66, 'Q', cx, T + H * 0.8, cx - hw - 3, T + H * 0.66, 'Z'), hcD);
    else if (f.hair === 'bun') { ov(cx + 1, T - 4.6, 6.6, 5.8, 'url(#hair)'); if (fine) { st(P('M', cx - 3.5, T - 6.5, 'Q', cx + 1, T - 10, cx + 5.5, T - 6), hcL, 0.7, 'opacity="0.7"'); st(P('M', cx - 4.2, T - 3.5, 'Q', cx + 1, T - 7, cx + 6.4, T - 3), hcD, 0.7); } }
  };

  // ---- neck, shoulders, jersey
  const nW = hw * (0.72 + 0.08 * f.jaw), sY = B + 6.5;
  const body = () => {
    el(P('M', -2, 101, 'C', 0, sY + 13, 12, sY + 7.5, cx - nW - 4.5, sY + 2.5, 'Q', cx - nW + 0.4, sY, cx - nW + 0.8, B - 12, 'L', cx + nW - 0.8, B - 12, 'Q', cx + nW - 0.4, sY, cx + nW + 4.5, sY + 2.5, 'C', 88, sY + 7.5, 100, sY + 13, 102, 101, 'Z'), 'url(#neck)');
    // the jaw's shadow on the throat, the collar bones, the shaded side
    el(P('M', cx - nW + 0.6, B - 12, 'L', cx + nW - 0.6, B - 12, 'L', cx + nW, sY - 2.5, 'Q', cx + 2, B + 9.5, cx - nW + 1.5, sY - 5.5, 'Z'), s3, `opacity="${fine ? 0.5 : 0.38}" ${soft1}`);
    if (fine) { st(P('M', cx - nW + 3.5, sY - 1, 'Q', cx - 5, sY + 5, cx - 3, sY + 8.5), s2, 1, 'opacity="0.55" filter="url(#b1)"'); st(P('M', cx + nW - 3.5, sY - 1, 'Q', cx + 5, sY + 5, cx + 3, sY + 8.5), s2, 1.2, 'opacity="0.6" filter="url(#b1)"'); }
    // the jersey: straps on the shoulders, a rounded V at the neck, the trim
    const nk = P('M', cx - nW - 5.4, sY + 2.8, 'Q', cx - nW - 0.5, sY + 12.5, cx, sY + 15.5, 'Q', cx + nW + 0.5, sY + 12.5, cx + nW + 5.4, sY + 2.8);
    const jy0 = sY + 5.6;
    el(P('M', cx - nW - 5.4, sY + 2.8, 'Q', cx - nW - 0.5, sY + 12.5, cx, sY + 15.5, 'Q', cx + nW + 0.5, sY + 12.5, cx + nW + 5.4, sY + 2.8, 'L', cx + nW + 13.5, jy0, 'Q', cx + nW + 12, 90, cx + nW + 18, 101, 'L', cx - nW - 18, 101, 'Q', cx - nW - 12, 90, cx - nW - 13.5, jy0, 'Z'), 'url(#jer)');
    st(P('M', cx - nW - 13.3, jy0, 'Q', cx - nW - 12, 90, cx - nW - 17.8, 101), trim, 2); st(P('M', cx + nW + 13.3, jy0, 'Q', cx + nW + 12, 90, cx + nW + 17.8, 101), deep(trim, 0.8), 2);
    st(nk, trim, 2.8);
    if (fine) { st(nk, deep(trim, 0.6), 0.5, 'opacity="0.55" transform="translate(0 1.6)"'); st(P('M', cx - nW - 7, sY + 9, 'Q', cx - 14, sY + 20, cx - 13, 101), '#000', 1.6, 'opacity="0.12" filter="url(#b1)"'); st(P('M', cx + nW + 6, sY + 9, 'Q', cx + 13, sY + 19, cx + 15, 101), '#000', 2.4, 'opacity="0.22" filter="url(#b1)"'); }
  };

  // ---- hair on the head. The hairline: corners at the temples, a sideburn in front of the ear
  const hl = T + H * (0.225 + 0.05 * f.recede), tmp = hw * 0.8, side = eyeY + H * 0.04;
  const cap = (e: number, line = hl, sb = side, up = e * 1.35) => P('M', cx - hw - e * 0.4, sb, 'C', cx - hw - e * 1.15, T + H * 0.08, cx - hw * 0.62, T - up, cx, T - up, 'C', cx + hw * 0.62, T - up, cx + hw + e * 1.15, T + H * 0.08, cx + hw + e * 0.4, sb,
    'L', cx + hw - 1.9, sb - 0.6, 'C', cx + hw - 1.6, line + 7, cx + tmp + 1.4, line + 5.6, cx + tmp, line + 1.8, 'Q', cx + tmp * 0.55, line - 0.8 - f.recede * 2, cx, line + 0.2, 'Q', cx - tmp * 0.55, line - 0.8 - f.recede * 2, cx - tmp, line + 1.8, 'C', cx - tmp - 1.4, line + 5.6, cx - hw + 1.6, line + 7, cx - hw + 1.9, sb - 0.6, 'Z');
  let hid = 0;
  /** a mass of hair; what is combed into it afterwards stays inside its outline */
  const mass = (d: string, fill = 'url(#hair)') => { el(d, fill); if (fine) { hid++; out.push(`<clipPath id="h${hid}"><path d="${d}"/></clipPath>`); } };
  const strands = (n: number, y0: number, y1: number, sweep: number, c: string, o: number) => {
    if (!fine) return; out.push(`<g clip-path="url(#h${hid})">`);
    for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * 2 - 1 + (R() - 0.5) * 0.08, xa = cx + u * hw * 0.62 - sweep * 1.1, xb = cx + u * hw * 1.06 + sweep * 0.7; st(P('M', xa, y0 + Math.abs(u) * 3 + R() * 1.5, 'C', xa + u * 4 + sweep * 0.2, y0 + (y1 - y0) * 0.3, xb - sweep * 0.1 + u * 1.5, y0 + (y1 - y0) * 0.62, xb, y1 + Math.abs(u) * 7 + 2 - R() * 3), c, 0.45 + R() * 0.45, `opacity="${n1(o * (0.6 + R() * 0.5))}"`); }
    out.push('</g>');
  };
  const shine = (y: number, w = 0.5, o = 0.5) => { if (fine) ov(cx - hw * 0.28, y, hw * w, 2.4, hcL, `opacity="${o}" filter="url(#b2)"`); };
  const hairFront = () => {
    switch (f.hair) {
      case 'bald': if (fine) { ov(cx - hw * 0.3, T + H * 0.1, hw * 0.34, 2.6, '#ffffff', 'opacity="0.34" filter="url(#b2)"'); el(cap(0, hl + 0.5), hc, 'opacity="0.05"'); } else ov(cx - hw * 0.3, T + H * 0.11, hw * 0.3, 2.2, '#ffffff', 'opacity="0.2"'); break;
      case 'buzz': el(cap(0.35), hc, `opacity="0.8" ${fine ? 'filter="url(#b05)"' : ''}`); shine(T + 3.6, 0.42, 0.35); break;
      case 'fade': el(cap(0.4, hl, side - 2), 'url(#fade)'); el(P('M', cx - hw * 0.93, T + H * 0.2, 'C', cx - hw * 0.95, T - 2.5, cx - hw * 0.5, T - 4.6, cx, T - 4.6, 'C', cx + hw * 0.5, T - 4.6, cx + hw * 0.95, T - 2.5, cx + hw * 0.93, T + H * 0.2, 'Q', cx + tmp * 0.55, hl - 0.8, cx, hl + 0.2, 'Q', cx - tmp * 0.55, hl - 0.8, cx - hw * 0.93, T + H * 0.2, 'Z'), 'url(#hair)'); shine(T + 0.8); break;
      case 'flattop': el(cap(0.4, hl, side - 2), 'url(#fade)'); el(P('M', cx - hw * 0.95, T + H * 0.21, 'L', cx - hw * 0.98, T - 7, 'Q', cx - hw * 0.94, T - 10, cx - hw * 0.8, T - 10.3, 'Q', cx, T - 11.5, cx + hw * 0.8, T - 10.3, 'Q', cx + hw * 0.94, T - 10, cx + hw * 0.98, T - 7, 'L', cx + hw * 0.95, T + H * 0.21, 'Q', cx + tmp * 0.55, hl - 0.8, cx, hl + 0.2, 'Q', cx - tmp * 0.55, hl - 0.8, cx - hw * 0.95, T + H * 0.21, 'Z'), 'url(#hair)'); if (fine) st(P('M', cx - hw * 0.84, T - 9.5, 'Q', cx, T - 10.7, cx + hw * 0.78, T - 9.5), hcL, 1.3, 'opacity="0.6" filter="url(#b05)"'); break;
      case 'afro': case 'fro': el(cap(1.5, hl + 0.4, side - 1), hc); clumps(cx, hl - 1.6, hw * 0.84, 1.6, fine ? 13 : 8, fine ? 1.6 : 2.2, hc, Math.PI, Math.PI * 2);
        if (fine) { for (let i = 0; i < 46; i++) { const a = Math.PI + R() * Math.PI, q = Math.sqrt(R()); ov(cx + Math.cos(a) * q * (hw + (f.hair === 'afro' ? 7 : 3)), T + H * 0.2 + Math.sin(a) * q * H * (f.hair === 'afro' ? 0.42 : 0.33), 0.8, 0.7, R() < 0.55 ? hcL : hcD, 'opacity="0.42"'); } } break;
      case 'curly': el(cap(2.2, hl + 1), 'url(#hair)'); clumps(cx, T + H * 0.14, hw + 0.6, H * 0.17, fine ? 17 : 10, fine ? 2.9 : 3.4, hc, Math.PI * 0.96, Math.PI * 2.04); clumps(cx, hl, hw * 0.74, 1.8, fine ? 9 : 6, 2.5, hc, Math.PI, Math.PI * 2);
        if (fine) for (let i = 0; i < 24; i++) { const x = cx + (R() * 2 - 1) * hw * 0.9, y = T - 2 + R() * H * 0.2; st(P('M', x - 1.5, y, 'q', 1.5, -2.2, 3, 0, 'q', -0.4, 1.7, -1.9, 1.2), R() < 0.6 ? hcL : hcD, 0.55, 'opacity="0.6"'); } break;
      case 'cornrows': { el(cap(0.4, hl), mix(skin, hc, 0.55)); for (let i = -4; i <= 4; i++) { const u = i / 4.4, x0 = cx + u * hw * 0.86, d = P('M', x0, hl + 0.4 + Math.abs(u) * 3.2, 'Q', cx + u * hw * 0.96, T + H * 0.08, cx + u * hw * 0.6, T - 1.4 + Math.abs(u) * 3.4); st(d, hc, 3.3); if (fine) st(d, hcL, 1.2, 'stroke-dasharray="0.8 1.5" opacity="0.65"'); } break; }
      case 'dreads': el(cap(2.4, hl + 0.6, side - 1), hc); for (let i = -4; i <= 4; i++) { const u = i / 4.4, d = P('M', cx + u * hw * 0.4, T - 2.4 + Math.abs(u) * 2, 'C', cx + u * hw * 0.8, T + 1, cx + u * hw * 1.06, T + H * 0.1, cx + u * hw * (1.0 + Math.abs(u) * 0.12), hl + 1 + Math.abs(u) * (Math.abs(i) >= 3 ? 16 : 3)); st(d, i % 2 ? hc : hcD, 3.4); if (fine) st(d, hcL, 1.1, 'stroke-dasharray="0.9 1.6" opacity="0.6"'); } break;
      case 'mop': mass(P('M', cx - hw - 2.6, eyeY + H * 0.12, 'C', cx - hw - 5, T + H * 0.05, cx - hw * 0.55, T - 6.5, cx, T - 6.5, 'C', cx + hw * 0.55, T - 6.5, cx + hw + 5, T + H * 0.05, cx + hw + 2.6, eyeY + H * 0.12, 'Q', cx + hw - 1.5, eyeY - 1, cx + hw * 0.8, hl + 6, 'Q', cx + hw * 0.35, hl + 5.6, cx + 4, hl + 0.5, 'Q', cx - hw * 0.4, hl + 5.5, cx - hw * 0.84, hl + 6, 'Q', cx - hw + 1.2, eyeY - 1, cx - hw - 2.6, eyeY + H * 0.12, 'Z'), 'url(#hair)'); strands(18, T - 5.5, hl + 9, -3, hcL, 0.5); strands(14, T - 5, hl + 10, -3, hcD, 0.6); shine(T - 0.5); break;
      case 'parted': { const px = cx + hw * 0.36; mass(P('M', cx - hw - 0.8, side - 1, 'C', cx - hw - 3, T + H * 0.04, cx - hw * 0.5, T - 5.4, px, T - 3.6, 'C', cx + hw * 0.8, T - 3, cx + hw + 2, T + H * 0.1, cx + hw + 0.5, side - 1, 'L', cx + hw - 1.9, side - 2, 'C', cx + hw - 1.6, hl + 6, cx + hw * 0.86, hl + 4, cx + hw * 0.7, hl + 0.6, 'Q', px + 2, hl - 1.6, px, T + H * 0.13, 'Q', cx - hw * 0.1, hl + 1.4, cx - hw * 0.78, hl + 3.4, 'C', cx - hw * 0.92, hl + 6, cx - hw + 1.6, hl + 8, cx - hw + 1.9, side - 2, 'Z'), 'url(#hair)'); strands(16, T - 4, hl + 1, -8, hcL, 0.5); strands(13, T - 3.6, hl + 2, -8, hcD, 0.55); st(P('M', px, T + H * 0.13, 'Q', px - 0.6, T + 2, px - 2.6, T - 2.8), hcD, 0.8, 'opacity="0.8"'); shine(T - 0.2); break; }
      case 'spiky': { mass(cap(1.4, hl), 'url(#hair)'); let d = ''; const k = 9; for (let i = 0; i <= k; i++) { const u = i / k * 2 - 1, x = cx + u * hw * 0.92, y = T + 1.5 + u * u * 7, q = 3.1; d += P('M', x - q, y + 2, 'Q', x + u * 2.4 - 0.6, y - 4, x + u * 4.4 + 1, y - 7.8 + Math.abs(u) * 2.4, 'Q', x + q * 0.7, y - 2.5, x + q, y + 2, 'Z '); } el(d, hc); strands(12, T - 4.5, hl, 2, hcL, 0.55); break; }
      case 'quiff': el(cap(0.4, hl, side - 2), 'url(#fade)'); mass(P('M', cx - hw * 0.94, T + H * 0.2, 'C', cx - hw * 1.05, T - 3, cx - hw * 0.75, T - 9.5, cx - 1, T - 10.2, 'C', cx + hw * 0.6, T - 11, cx + hw * 1.12, T - 5.5, cx + hw * 0.95, T + H * 0.2, 'Q', cx + hw * 0.66, hl - 3.4, cx + hw * 0.2, hl - 2.2, 'Q', cx - hw * 0.4, hl - 1.2, cx - hw * 0.94, T + H * 0.2, 'Z'), 'url(#hair)'); strands(16, T - 9.6, hl - 3, 7, hcL, 0.55); strands(12, T - 9, hl - 2, 7, hcD, 0.55); shine(T - 5.2); break;
      case 'bun': el(cap(0.9, hl - 0.6), 'url(#hair)'); if (fine) for (let i = -5; i <= 5; i++) st(P('M', cx + i / 5 * hw * 0.8, hl - 1.6 + Math.abs(i) * 0.5, 'Q', cx + i / 5 * hw * 0.8, T + 3, cx + i * 0.7 + 1, T - 1.8), i % 2 ? hcL : hcD, 0.55, 'opacity="0.6"'); break;
      default:
        if (f.dark) { el(cap(1.1), 'url(#hair)'); shine(T + 1.6, 0.45, 0.55); if (fine) for (let i = 0; i < 40; i++) { const a = Math.PI + R() * Math.PI, q = Math.sqrt(R()); ov(cx + Math.cos(a) * q * hw * 0.94, hl + 0.2 + Math.sin(a) * q * H * 0.22, 0.55, 0.45, R() < 0.6 ? hcL : hcD, 'opacity="0.38"'); } }
        else { mass(P('M', cx - hw - 0.6, side - 1, 'C', cx - hw - 2.6, T + H * 0.05, cx - hw * 0.56, T - 4.6, cx, T - 4.6, 'C', cx + hw * 0.56, T - 4.6, cx + hw + 2.6, T + H * 0.05, cx + hw + 0.6, side - 1, 'L', cx + hw - 1.9, side - 2, 'C', cx + hw - 1.6, hl + 6, cx + tmp + 1, hl + 4.6, cx + tmp - 0.6, hl + 1, 'Q', cx + hw * 0.4, hl + 2.2, cx + hw * 0.1, hl - 0.6, 'Q', cx - hw * 0.35, hl + 2.4, cx - tmp + 0.6, hl + 1, 'C', cx - tmp - 1, hl + 4.6, cx - hw + 1.6, hl + 6, cx - hw + 1.9, side - 2, 'Z'), 'url(#hair)'); strands(17, T - 4, hl + 1, -6, hcL, 0.5); strands(13, T - 3.4, hl + 2, -6, hcD, 0.55); shine(T); }
    }
  };

  // ---- facial hair
  const fc = f.grey ? '#8a8783' : f.dark ? '#130d0a' : deep(hc, 0.86), mw = 6.4 + 2 * f.mouth;
  const beardIn = () => P('L', cx + hw * 0.9, eyeY + H * 0.135, 'C', cx + hw * 0.76, mouthY - H * 0.045, cx + mw + 5, mouthY - H * 0.05, cx + mw + 1.4, mouthY - H * 0.075, 'Q', cx + 3, noseY + 1.6, cx, noseY + 2.6, 'Q', cx - 3, noseY + 1.6, cx - mw - 1.4, mouthY - H * 0.075, 'C', cx - mw - 5, mouthY - H * 0.05, cx - hw * 0.76, mouthY - H * 0.045, cx - hw * 0.9, eyeY + H * 0.135);
  const jawLine = (e: number) => P('M', cx - hw * 0.99, eyeY + H * 0.03, 'C', cx - hw * 0.99, eyeY + H * 0.14, cx - hw * 0.97 - e * 0.3, eyeY + H * 0.2, cx - jx - e * 0.5, jy, 'C', cx - jx * 0.9 - e * 0.4, jy + H * 0.085, cx - kx * 1.8, B + e - 0.3, cx - kx * 0.6, B + e + 0.2, 'Q', cx, B + e + 1, cx + kx * 0.6, B + e + 0.2, 'C', cx + kx * 1.8, B + e - 0.3, cx + jx * 0.9 + e * 0.4, jy + H * 0.085, cx + jx + e * 0.5, jy, 'C', cx + hw * 0.97 + e * 0.3, eyeY + H * 0.2, cx + hw * 0.99, eyeY + H * 0.14, cx + hw * 0.99, eyeY + H * 0.03);
  const stache = (o = 1) => el(P('M', cx - mw - 0.9, mouthY - 0.2, 'Q', cx - mw * 0.75, noseY + 2.7, cx - 1.2, noseY + 2.8, 'Q', cx, noseY + 3.5, cx + 1.2, noseY + 2.8, 'Q', cx + mw * 0.75, noseY + 2.7, cx + mw + 0.9, mouthY - 0.2, 'Q', cx + mw * 0.5, mouthY - 2.5, cx, mouthY - 1.9, 'Q', cx - mw * 0.5, mouthY - 2.5, cx - mw - 0.9, mouthY - 0.2, 'Z'), fc, `opacity="${o}" ${fine ? 'filter="url(#b05)"' : ''}`);
  const facial = () => {
    const e05 = fine ? 'filter="url(#b05)"' : '';
    switch (f.facial) {
      case 'mustache': stache(0.94); break;
      case 'beard': el(jawLine(2.2) + beardIn() + 'Z', fc, `opacity="0.93" ${e05}`);
        if (fine) { for (let i = 0; i < 40; i++) { const u = R() * 2 - 1, y = mouthY + 5 + R() * (B - mouthY - 4) - Math.abs(u) * 9; st(P('M', cx + u * jx * 0.86, y, 'q', u * 0.6, 1.2, u * 0.4, 2.3), f.dark ? lite(fc, 0.16) : hcL, 0.45, 'opacity="0.5"'); } }
        break;
      case 'stubble': el(jawLine(0) + beardIn() + 'Z', fc, `opacity="${f.dark ? 0.34 : 0.26}" ${fine ? 'filter="url(#b1)"' : ''}`); break;
      case 'goatee': stache(0.92); el(P('M', cx - mw - 0.9, mouthY - 0.6, 'C', cx - mw - 1.6, mouthY + 4, cx - kx * 1.05, B + 1.2, cx, B + 1.6, 'C', cx + kx * 1.05, B + 1.2, cx + mw + 1.6, mouthY + 4, cx + mw + 0.9, mouthY - 0.6, 'Q', cx + mw * 0.78, mouthY + 4.4, cx + 3.6, mouthY + 4.6, 'Q', cx, mouthY + 6, cx - 3.6, mouthY + 4.6, 'Q', cx - mw * 0.78, mouthY + 4.4, cx - mw - 0.9, mouthY - 0.6, 'Z'), fc, `opacity="0.92" ${e05}`); break;
      case 'chin': el(P('M', cx - 4.4, mouthY + 5, 'Q', cx, mouthY + 6.4, cx + 4.4, mouthY + 5, 'Q', cx + kx * 0.95, B - 1, cx, B + 1.2, 'Q', cx - kx * 0.95, B - 1, cx - 4.4, mouthY + 5, 'Z'), fc, `opacity="0.9" ${e05}`); break;
    }
  };

  // ---- the features
  const ex = W * 0.208 + (f.eyeGap - 10.5) * 0.45, eS = 0.9 + (f.eyeSize - 2.1) * 0.22, bc = f.grey ? '#6d6a66' : f.dark ? '#100a07' : deep(hc, 0.72);
  const eyes = () => {
    for (const s of [-1, 1]) {
      const X = (v: number) => cx + s * (ex + v * eS), hE = (2.5 - f.lid * 0.8) * eS, y = eyeY;
      if (fine) { ov(X(0), y - 1, 5.4, 4, s3, `opacity="0.3" ${soft1}`); }
      // the brow: thick by the nose, tapering out over the eye
      const bt = 1.5 + f.brow * 0.9, by = y - 5.6 - f.lid * 0.2;
      el(P('M', X(-4.6), by + 0.6, 'Q', X(-0.4), by - 1.7 - f.brow * 0.5, X(5.2), by + 0.7, 'Q', X(0.2), by + bt * 0.52, X(-4.5), by + 0.6 + bt, 'Z'), bc, `opacity="${f.dark ? 0.92 : 0.86}" stroke="${bc}" stroke-width="0.5" stroke-linejoin="round"`);
      const eye = P('M', X(-3.9), y + 0.9, 'Q', X(-1.4), y - hE, X(1.2), y - hE * 0.92, 'Q', X(3.2), y - hE * 0.6, X(4.1), y - 0.1, 'Q', X(1.6), y + 2.1 * eS, X(-0.8), y + 1.9 * eS, 'Q', X(-2.8), y + 1.6, X(-3.9), y + 0.9, 'Z');
      el(eye, f.dark ? '#efe6dc' : '#f6f1ea');
      if (fine) {
        out.push(`<clipPath id="e${s > 0 ? 1 : 0}"><path d="${eye}"/></clipPath><g clip-path="url(#e${s > 0 ? 1 : 0})">`);
        ov(X(0.15) , y - 0.05, 1.95 * eS, 2.0 * eS, deep(f.eyeCol, 0.55)); ov(X(0.15), y - 0.05, 1.6 * eS, 1.65 * eS, f.eyeCol); ov(X(0.15), y - 0.05, 0.85 * eS, 0.9 * eS, '#0a0605');
        ov(X(0), y - hE * 0.95, 5, 1.4, '#2a1408', 'opacity="0.42" filter="url(#b05)"');
        out.push('</g>'); ov(X(0.15) - 0.75, y - 0.85, 0.5, 0.5, '#ffffff', 'opacity="0.95"');
        st(P('M', X(-3.9), y + 0.9, 'Q', X(-1.4), y - hE, X(1.2), y - hE * 0.92, 'Q', X(3.2), y - hE * 0.6, X(4.3), y - 0.2), deep(skin, 0.24), 0.95);
        st(P('M', X(-3.2), y - 1.3, 'Q', X(-0.8), y - hE - 1.5, X(3.9), y - 1.7), s2, 0.6, 'opacity="0.8"');
        st(P('M', X(-2.6), y + 2.4, 'Q', X(0.6), y + 3.4, X(3.4), y + 1.5), s2, 0.5, `opacity="${0.35 + 0.4 * f.old}"`);
      } else { ov(X(0.1), y - 0.1, 1.9, 2, '#1d110a'); st(P('M', X(-3.9), y + 0.9, 'Q', X(-1.2), y - hE, X(1.2), y - hE * 0.92, 'Q', X(3.2), y - hE * 0.6, X(4.2), y - 0.1), deep(skin, 0.24), 1.1); }
    }
  };
  const nose = () => {
    const nw = 3.9 + 2 * f.nose, top = eyeY - 1.5;
    if (fine) {
      el(P('M', cx + 1.6, top, 'Q', cx + 2.5, noseY - 7, cx + nw * 0.95, noseY - 1.5, 'Q', cx + nw * 0.6, noseY + 1.5, cx + 0.6, noseY + 0.6, 'Q', cx + 1, noseY - 8, cx + 1.6, top, 'Z'), s2, `opacity="0.42" ${soft1}`);
      st(P('M', cx - 0.7, top + 1, 'Q', cx - 0.9, noseY - 7, cx - 0.8, noseY - 3.4), l2, 1.5, 'opacity="0.55" filter="url(#b1)"');
      ov(cx - 0.8, noseY - 2.4, 1.7, 1.4, l2, 'opacity="0.55" filter="url(#b05)"');
      ov(cx, noseY + 1.5, nw * 1.05, 1.3, s3, 'opacity="0.4" filter="url(#b05)"');
    }
    for (const s of [-1, 1]) { st(P('M', cx + s * nw * 0.92, noseY - 2.7, 'Q', cx + s * (nw + 1), noseY - 0.4, cx + s * nw * 0.72, noseY + 0.4), s > 0 ? s3 : s2, 0.85, 'opacity="0.8"'); el(P('M', cx + s * 1, noseY + 0.75, 'Q', cx + s * nw * 0.45, noseY - 0.75, cx + s * nw * 0.72, noseY + 0.35, 'Q', cx + s * nw * 0.42, noseY + 0.95, cx + s * 1, noseY + 0.75, 'Z'), deep(skin, 0.24), 'opacity="0.85"'); }
    st(P('M', cx - 1.2, noseY + 0.9, 'Q', cx, noseY + 1.5, cx + 1.2, noseY + 0.9), s3, 0.6, 'opacity="0.6"');
  };
  const mouth = () => {
    const lu = 1.7 + 0.9 * f.lips, ll = 2.2 + 1.3 * f.lips, up = f.smile * 1.5, y = mouthY, lip = mix(skin, '#9b4540', f.dark ? 0.3 : 0.42), w = mw + f.smile * 0.9;
    if (f.smile > 0.86) {
      // a broad smile
      el(P('M', cx - w - 0.6, y - up, 'Q', cx - 2, y - lu * 0.7, cx, y - lu * 0.45, 'Q', cx + 2, y - lu * 0.7, cx + w + 0.6, y - up, 'Q', cx + w * 0.55, y + 5.4, cx, y + 5.6, 'Q', cx - w * 0.55, y + 5.4, cx - w - 0.6, y - up, 'Z'), deep(lip, 0.8));
      el(P('M', cx - w + 0.5, y - up + 0.9, 'Q', cx, y + 1.2, cx + w - 0.5, y - up + 0.9, 'Q', cx + w * 0.5, y + 3.5, cx, y + 3.7, 'Q', cx - w * 0.5, y + 3.5, cx - w + 0.5, y - up + 0.9, 'Z'), '#f7f3ec');
      if (fine) for (let i = -3; i <= 3; i++) st(P('M', cx + i * 1.75, y + 0.9 - Math.abs(i) * 0.12, 'L', cx + i * 1.7, y + 3.3 - Math.abs(i) * 0.25), '#b9ab9c', 0.25, 'opacity="0.6"');
    } else {
      el(P('M', cx - w, y - up * 0.5, 'Q', cx - w * 0.45, y - lu * 1.15, cx - 1.7, y - lu, 'Q', cx, y - lu * 0.62, cx + 1.7, y - lu, 'Q', cx + w * 0.45, y - lu * 1.15, cx + w, y - up * 0.5, 'Q', cx, y + 1.1 + up * 0.5, cx - w, y - up * 0.5, 'Z'), deep(lip, 0.8));
      el(P('M', cx - w * 0.92, y + 0.1 - up * 0.4, 'Q', cx, y + 1 + up * 0.5, cx + w * 0.92, y + 0.1 - up * 0.4, 'Q', cx + w * 0.42, y + ll * 1.35, cx, y + ll * 1.35, 'Q', cx - w * 0.42, y + ll * 1.35, cx - w * 0.92, y + 0.1 - up * 0.4, 'Z'), deep(lip, 0.98));
      if (fine) ov(cx - 1.4, y + ll * 0.75 + 0.3, w * 0.36, 0.7, '#ffffff', 'opacity="0.2" filter="url(#b05)"');
      st(P('M', cx - w, y - up * 0.5, 'Q', cx - w * 0.5, y + 0.7 + up * 0.3, cx, y + 0.45 + up * 0.35, 'Q', cx + w * 0.5, y + 0.7 + up * 0.3, cx + w, y - up * 0.5), deep(skin, 0.24), 0.8, 'opacity="0.85"');
    }
    if (fine) { ov(cx, y + ll * 1.35 + 1.5, w * 0.5, 1, s2, 'opacity="0.5" filter="url(#b1)"'); for (const s of [-1, 1]) ov(cx + s * (w + 0.9), y - up * 0.5, 0.9, 0.9, s2, 'opacity="0.55" filter="url(#b05)"'); }
  };

  // ---- put together
  const lj = lum(jersey), bgA = lj > 0.7 ? mix(trim, '#1a2030', fine ? 0.45 : 0.3) : mix(jersey, fine ? '#1a2030' : '#39465c', 0.42), jd = lj < 0.08 ? mix(jersey, '#ffffff', 0.07) : jersey;
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="${fine ? '0 0 100 100' : '12 6 76 76'}"><defs>`
    + `<radialGradient id="bg" cx="0.36" cy="0.28" r="0.85"><stop offset="0" stop-color="${mix(bgA, '#ffffff', 0.24)}"/><stop offset="0.55" stop-color="${bgA}"/><stop offset="1" stop-color="${mix(bgA, '#05070c', 0.62)}"/></radialGradient>`
    + `<linearGradient id="face" x1="0.08" y1="0.12" x2="0.96" y2="0.74"><stop offset="0" stop-color="${l1}"/><stop offset="0.36" stop-color="${skin}"/><stop offset="0.74" stop-color="${mix(skin, s1, fine ? 0.6 : 0.3)}"/><stop offset="1" stop-color="${fine ? s2 : s1}"/></linearGradient>`
    + `<linearGradient id="neck" x1="0" y1="0" x2="1" y2="0.25"><stop offset="0" stop-color="${skin}"/><stop offset="0.5" stop-color="${s1}"/><stop offset="1" stop-color="${s2}"/></linearGradient>`
    + `<linearGradient id="jer" x1="0" y1="0" x2="1" y2="0.5"><stop offset="0" stop-color="${mix(jd, '#ffffff', 0.12)}"/><stop offset="0.45" stop-color="${jd}"/><stop offset="1" stop-color="${mix(jd, '#000000', 0.38)}"/></linearGradient>`
    + `<linearGradient id="hair" x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stop-color="${lite(hc, f.dark ? 0.12 : 0.18)}"/><stop offset="0.45" stop-color="${hc}"/><stop offset="1" stop-color="${hcD}"/></linearGradient>`
    + `<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0.25" stop-color="${hc}" stop-opacity="0.95"/><stop offset="0.62" stop-color="${hc}" stop-opacity="0.5"/><stop offset="1" stop-color="${hc}" stop-opacity="0.04"/></linearGradient>`
    + (fine ? `<filter id="b2" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="1.9"/></filter><filter id="b1" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="1"/></filter><filter id="b05" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="0.38"/></filter>` : '')
    + `<clipPath id="hd"><path d="${head}"/></clipPath></defs><rect width="100" height="100" fill="url(#bg)"/>`);
  back(); body();
  for (const s of [-1, 1]) {   // ears
    const x = cx + s * (hw + 0.5), er = 2.7 + f.ears * 1.1;
    ov(x, eyeY + 2.2, er, 5.6, s > 0 ? s2 : s1); if (fine) { st(P('M', x + s * er * 0.35, eyeY - 1.4, 'Q', x + s * er * 0.75, eyeY + 2.4, x - s * 0.2, eyeY + 5.6), s3, 0.9, 'opacity="0.6"'); if (s < 0) st(P('M', x - er * 0.8, eyeY - 0.8, 'Q', x - er * 0.98, eyeY + 3, x - er * 0.3, eyeY + 6.6), l1, 0.6, 'opacity="0.7"'); }
  }
  el(head, 'url(#face)');
  out.push('<g clip-path="url(#hd)">');
  if (fine) {
    // the form of the face: the far side in shade, the hollow under the cheekbones, forehead, cheek and chin in the light
    el(P('M', cx + hw * 1.1, T, 'L', cx + hw * 1.1, B, 'L', cx + kx * 0.7, B + 2, 'Q', cx + hw * 0.66, mouthY - 3, cx + hw * 0.7, eyeY, 'Q', cx + hw * 0.72, T + H * 0.2, cx + hw * 0.5, T, 'Z'), s2, 'opacity="0.5" filter="url(#b2)"');
    for (const s of [-1, 1]) el(P('M', cx + s * hw * 0.98, eyeY + H * 0.11, 'Q', cx + s * hw * 0.7, eyeY + H * 0.17, cx + s * hw * 0.52, mouthY - 1, 'Q', cx + s * hw * 0.74, mouthY + 3, cx + s * hw * 0.98, mouthY, 'Z'), s2, `opacity="${s > 0 ? 0.42 : 0.26}" filter="url(#b2)"`);
    ov(cx - hw * 0.26, T + H * 0.3, hw * 0.4, 4.2, l2, 'opacity="0.42" filter="url(#b2)"'); ov(cx - hw * 0.56, eyeY + H * 0.125, 4.4, 2.6, l2, 'opacity="0.46" filter="url(#b2)"'); ov(cx + hw * 0.4, eyeY + H * 0.125, 3.2, 2, l1, 'opacity="0.36" filter="url(#b2)"');
    ov(cx - 1.4, B - 4.4, 3.6, 2.2, l1, 'opacity="0.4" filter="url(#b1)"');
    if (!f.dark) for (const s of [-1, 1]) ov(cx + s * hw * 0.52, eyeY + H * 0.17, 4.6, 3, '#d9604a', 'opacity="0.13" filter="url(#b2)"');
    // years: lines on the forehead and from the nose to the mouth
    if (f.old > 0) { for (const q of [0.3, 0.355]) st(P('M', cx - hw * 0.46, T + H * q + 0.6, 'Q', cx, T + H * q - 0.8, cx + hw * 0.46, T + H * q + 0.6), s2, 0.55, `opacity="${0.5 * f.old}"`); for (const s of [-1, 1]) st(P('M', cx + s * 6.6, noseY - 1, 'Q', cx + s * 9.4, noseY + 3.4, cx + s * (mw + 2.6), mouthY + 1), s2, 0.8, `opacity="${0.6 * f.old}" filter="url(#b05)"`); }
    if (f.smile > 0.5) for (const s of [-1, 1]) st(P('M', cx + s * 6.8, noseY - 0.4, 'Q', cx + s * 10, noseY + 3, cx + s * (mw + 3.4), mouthY + 0.6), s2, 0.8, 'opacity="0.42" filter="url(#b05)"');
  } else el(P('M', cx + hw * 1.1, T, 'L', cx + hw * 1.1, B + 2, 'L', cx + kx * 0.7, B + 2, 'Q', cx + hw * 0.7, mouthY - 3, cx + hw * 0.74, eyeY, 'Q', cx + hw * 0.76, T + H * 0.2, cx + hw * 0.5, T, 'Z'), s2, 'opacity="0.22"');
  out.push('</g>');
  facial(); eyes(); nose(); mouth(); hairFront();
  if (f.band) {
    const by = T + H * 0.185, bc2 = lum(trim) > 0.9 || lum(trim) < 0.12 ? (lum(trim) < 0.12 ? '#23252b' : '#f2f2ef') : trim, d = P('M', cx - hw - 0.7, by + 5.6, 'Q', cx - hw - 0.9, by + 2, cx - hw + 0.1, by + 0.2, 'Q', cx, by - 3.6, cx + hw - 0.1, by + 0.2, 'Q', cx + hw + 0.9, by + 2, cx + hw + 0.7, by + 5.6, 'Q', cx, by + 1.8, cx - hw - 0.7, by + 5.6, 'Z');
    el(d, bc2); if (fine) { st(P('M', cx - hw - 0.2, by + 4.6, 'Q', cx, by + 0.9, cx + hw + 0.2, by + 4.6), '#000', 0.6, 'opacity="0.25"'); el(P('M', cx + hw * 0.4, by - 1.6, 'Q', cx + hw * 0.8, by - 0.8, cx + hw + 0.9, by + 1, 'L', cx + hw + 0.7, by + 5.6, 'Q', cx + hw * 0.7, by + 3.6, cx + hw * 0.4, by + 3, 'Z'), '#000', 'opacity="0.24"'); }
  }
  // the light along the edge of his cheek and shoulder
  if (fine) { st(P('M', cx - hw + 0.4, eyeY + H * 0.1, 'C', cx - hw * 0.95, eyeY + H * 0.2, cx - jx + 0.3, jy - 1, cx - jx * 0.9, jy + H * 0.05), l2, 0.7, `opacity="${f.facial === 'beard' ? 0.12 : 0.5}" filter="url(#b05)"`); }
  out.push('</svg>');
  return out.join('');
}

const memo = new Map<string, string>();
/** The portrait as a picture's address (kept: the same man is asked for again and again). */
export function portraitURL(f: FaceSpec, jersey: string, trim: string, fine: boolean): string {
  const key = JSON.stringify(f) + jersey + trim + (fine ? 1 : 0);
  let u = memo.get(key);
  if (!u) { if (memo.size > 1500) memo.clear(); u = 'data:image/svg+xml,' + encodeURIComponent(portraitSVG(f, jersey, trim, fine)); memo.set(key, u); }
  return u;
}
