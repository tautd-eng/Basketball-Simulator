// Arena view: the camera geometry (a broadcast camera on the far side of the
// court, low and to the side, so the floor is foreshortened and the far side
// is narrower) and the static layers — hardwood, lines, paint, logos, apron,
// and the stands full of fans — pre-rendered once into off-screen canvases at
// the resolution of the screen. The floor is painted flat, in feet, and then
// laid down row by row in the camera's perspective, so boards, lines, logos and
// lettering all foreshorten the way a real floor does.
import { hash01 } from '../rng';

// world units: the same 320×180 "view" units as the classic court
export const AZ = 2.0;            // camera zoom
export const AXC = 160;            // screen x of mid-court
export const AFX = 3.23;           // view units per foot along the court (at the middle depth)
export const AYF = 62;             // y of the far sideline
export const AFY = 1.0;           // view units per foot of depth (foreshortened)
export const SF = 0.88, SN = 1.08; // perspective: scale at the far / near sideline
export const VZ = 2.5;             // view units per foot of height
export const LEN = 94, WID = 50;
export const VX0 = -36, VX1 = 356;  // how far the building is drawn to the left and the right (view units)
export const ENDX = 13;             // the boards behind the baskets: feet beyond the baseline

export const depthScale = (d: number) => SF + (SN - SF) * Math.max(-12, Math.min(62, d)) / WID;
/** floor point (x along the court, d across, z up) → view units */
export function aproj(x: number, d: number, z = 0) {
  const s = depthScale(d), dc = Math.max(-12, Math.min(62, d));
  return { x: AXC + (x - 47) * AFX * s, y: AYF + AFY * (SF * dc + (SN - SF) * dc * dc / (2 * WID)) - z * VZ * s, sc: s };
}
/** depth of a floor point on screen row y (inverse of aproj for z = 0) */
export function depthAt(y: number) {
  const a = AFY * (SN - SF) / (2 * WID), b = AFY * SF, c = AYF - y;
  return a ? (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a) : -c / b;
}

export interface Layer { img: HTMLCanvasElement; x0: number; y0: number } // top-left in view units
type C2 = CanvasRenderingContext2D;

const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); const x = c.getContext('2d')!; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; return { c, x }; };
const hex = (h: string) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const mix = (a: string, b: string, t: number) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`; };
const shadeHex = (h: string, f: number) => { const A = hex(h); return `rgb(${A.map(v => Math.max(0, Math.min(255, Math.round(v * f)))).join(',')})`; };

/** the arena's lettering: a condensed athletic face (falls back to the system's) */
export const AFONT = '"Barlow Condensed", "Arial Narrow", "Roboto Condensed", "IBM Plex Sans", system-ui, sans-serif';
const lumOf = (h: string) => { const [r, g, b] = hex(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
/** the team colour that reads on another: the second colour, or white / near-black when the two are too close */
const inkOn = (bg: string, want: string) => (Math.abs(lumOf(bg) - lumOf(want)) > 0.22 ? want : lumOf(bg) > 0.55 ? '#15171c' : '#ffffff');

export interface CourtOpt { primary: string; secondary: string; abbr: string; name: string; season: number; emblem?: CanvasImageSource | null; parquet?: boolean; board?: boolean }

/** The floor seen straight from above, painted in feet (a margin of 22 ft at the ends and 13 ft along the sides);
 *  tx, ty = pixels per foot along and across. `board`: for the view from above – a narrow border, the name on the sidelines. */
export function floorTexture(tx: number, ty: number, o: CourtOpt) {
  const MX = 22, MD = 13, FW = LEN + 2 * MX, FD = WID + 2 * MD;
  const { c: T, x: t } = mk(FW * tx, FD * ty);
  t.setTransform(tx, 0, 0, ty, MX * tx, MD * ty);
  const R = (x: number, d: number, w: number, h: number, col: string) => { t.fillStyle = col; t.fillRect(x, d, w, h); };
  R(-MX, -MD, FW, FD, '#d5a76c');
  // maple: narrow boards of uneven length and tone
  const tone = (h: number, spread: number) => { const v = (h - 0.5) * spread; return `rgb(${Math.round(214 + v * 42)},${Math.round(168 + v * 42)},${Math.round(109 + v * 38)})`; };
  if (o.parquet) {
    // parquet: five-foot panels laid at right angles to one another
    for (let i = -5; i < 24; i++) for (let j = -3; j < 13; j++) {
      const px = i * 5 - 0.5, pd = j * 5, along = (i + j) % 2 === 0, base = hash01(`pq${i}|${j}`);
      for (let q = 0; q < 12; q++) {
        const w = 5 / 12, h = base * 0.45 + hash01(`pb${i}|${j}|${q}`) * 0.55, col = tone(h, along ? 0.95 : 1.25);
        if (along) R(px, pd + q * w, 5.02, w + 0.02, col); else R(px + q * w, pd, w + 0.02, 5.02, col);
      }
      t.fillStyle = 'rgba(80,44,14,0.28)'; t.fillRect(px, pd, 5, 0.05); t.fillRect(px, pd, 0.035, 5);
      if (!along) R(px, pd, 5, 5, 'rgba(120,70,25,0.10)');
    }
  } else {
    const bw = 0.42;
    for (let r = 0, d = -MD; d < WID + MD; d += bw, r++) {
      let x = -MX - hash01('b0' + r) * 8, j = 0;
      while (x < LEN + MX) {
        const L = 3.5 + hash01(`bl${r}|${j}`) * 6.5;
        R(x, d, L + 0.02, bw + 0.02, tone(hash01(`bt${r}|${j}`), o.board ? 0.45 : 0.6));
        t.fillStyle = o.board ? 'rgba(92,52,18,0.30)' : 'rgba(92,52,18,0.15)'; t.fillRect(x, d, 0.05, bw);
        x += L; j++;
      }
      t.fillStyle = 'rgba(92,52,18,0.13)'; t.fillRect(-MX, d, FW, 0.045);
    }
  }
  // the grain, and the large soft unevenness of a real floor
  for (let i = 0; i < 5200; i++) {
    const x = -MX + hash01('gx' + i) * FW, d = -MD + hash01('gd' + i) * FD;
    t.fillStyle = hash01('gc' + i) < 0.55 ? 'rgba(120,68,24,0.085)' : 'rgba(255,238,205,0.10)';
    t.fillRect(x, d, 0.5 + hash01('gl' + i) * 2.6, 0.055);
  }
  for (let i = 0; i < 26; i++) {
    const x = -MX + hash01('mx' + i) * FW, d = -MD + hash01('md' + i) * FD, r = 9 + hash01('mr' + i) * 13;
    const gr = t.createRadialGradient(x, d, 0, x, d, r), dark = hash01('mc' + i) < 0.5;
    gr.addColorStop(0, dark ? 'rgba(110,62,22,0.07)' : 'rgba(255,232,190,0.09)'); gr.addColorStop(1, dark ? 'rgba(110,62,22,0)' : 'rgba(255,232,190,0)');
    t.fillStyle = gr; t.fillRect(x - r, d - r, 2 * r, 2 * r);
  }
  // ---- paint: translucent enough that the boards still show through it
  const P = o.primary, P2 = inkOn(P, o.secondary);
  const paint = (x: number, d: number, w: number, h: number, col: string, a = 0.93) => { t.save(); t.globalAlpha = a; R(x, d, w, h, col); t.restore(); };
  const EB = o.board ? 3 : 9.5, ES = 3.2;                                       // the painted border: ends and sides
  paint(-EB, -ES, EB, WID + 2 * ES, P); paint(LEN, -ES, EB, WID + 2 * ES, P);
  paint(0, -ES, LEN, ES, P); paint(0, WID, LEN, ES, P);
  // a thin second line inside the border, and the wood beyond it in shade
  t.save(); t.strokeStyle = P2; t.globalAlpha = 0.85; t.lineWidth = 0.22; t.strokeRect(-EB + 0.6, -ES + 0.6, LEN + 2 * EB - 1.2, WID + 2 * ES - 1.2); t.restore();
  t.fillStyle = 'rgba(58,30,10,0.22)';
  t.fillRect(-MX, -MD, FW, MD - ES); t.fillRect(-MX, WID + ES, FW, MD - ES); t.fillRect(-MX, -ES, MX - EB, WID + 2 * ES); t.fillRect(LEN + EB, -ES, MX - EB, WID + 2 * ES);
  const arc = (bx: number, s: number) => {
    const a0 = Math.asin(22 / 23.75);
    t.beginPath(); t.moveTo(bx + s * 5.25, 3); t.lineTo(bx - s * (23.75 * Math.cos(a0)), 3);
    for (let i = 0; i <= 60; i++) { const a = -a0 + 2 * a0 * i / 60; t.lineTo(bx - s * 23.75 * Math.cos(a), 25 + 23.75 * Math.sin(a)); }
    t.lineTo(bx + s * 5.25, 47);
  };
  for (const [bx, s] of [[5.25, -1], [88.75, 1]] as const) {
    const base = bx + s * 5.25;
    // inside the arc the wood is stained a touch deeper
    if (o.season >= 1980) { arc(bx, s); t.closePath(); t.fillStyle = 'rgba(136,74,24,0.13)'; t.fill(); }
    // the lane, with a lighter inset
    paint(Math.min(base, base - s * 19), 17, 19, 16, P);
    t.save(); t.globalAlpha = 0.10; R(Math.min(base - s * 0.9, base - s * 18.1), 17.9, 17.2, 14.2, '#ffffff'); t.restore();
  }
  // ---- the centre circle: the home team's emblem, lying on the floor
  if (o.emblem) { t.save(); t.globalAlpha = 0.96; t.drawImage(o.emblem, 47 - 7.6, 25 - 7.6, 15.2, 15.2); t.restore(); }
  else { t.fillStyle = P; t.beginPath(); t.arc(47, 25, 5.6, 0, Math.PI * 2); t.fill(); }
  // ---- lettering: the name along both baselines, reading from the middle of the floor
  const letter = (str: string, x: number, d: number, rot: number, size: number, max: number, col: string) => {
    t.save(); t.translate(x, d); t.rotate(rot); t.scale(size / 100, size / 100);
    t.font = `700 100px ${AFONT}`; t.textAlign = 'center'; t.textBaseline = 'middle';
    try { (t as any).letterSpacing = '9px'; } catch { /* optional */ }
    const w = t.measureText(str).width * size / 100; if (w > max) t.scale(max / w, 1);
    t.fillStyle = col; t.fillText(str, 0, 6); t.restore();
  };
  const NM = o.name.toUpperCase();
  if (o.board) for (const x of [20, 74]) { letter(NM, x, -1.35, 0, 2.3, 30, P2); letter(NM, x, WID + 1.35, 0, 2.3, 30, P2); }
  else { letter(NM, -4.9, 25, -Math.PI / 2, 6.6, 37, P2); letter(NM, LEN + 4.9, 25, Math.PI / 2, 6.6, 37, P2); }
  // ---- the lines (two inches wide; a hair wider here, so they read at broadcast distance)
  t.strokeStyle = '#fbf8f1'; t.lineCap = 'butt'; t.lineJoin = 'miter'; const LW = 0.24;
  t.lineWidth = LW;
  const path = (f: () => void) => { t.beginPath(); f(); t.stroke(); };
  path(() => t.rect(-LW / 2, -LW / 2, LEN + LW, WID + LW));
  path(() => { t.moveTo(47, 0); t.lineTo(47, WID); });
  if (!o.emblem) path(() => t.arc(47, 25, 2, 0, Math.PI * 2));
  path(() => t.arc(47, 25, 6, 0, Math.PI * 2));
  for (const [bx, s] of [[5.25, -1], [88.75, 1]] as const) {
    const base = bx + s * 5.25, ft = base - s * 19;
    path(() => { t.moveTo(base, 17); t.lineTo(ft, 17); t.lineTo(ft, 33); t.lineTo(base, 33); });
    // the free-throw circle: the half outside the lane solid, the half inside it dashed
    path(() => t.arc(ft, 25, 6, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI * 1.5 : Math.PI / 2));
    t.setLineDash([1.29, 1.29]); path(() => t.arc(ft, 25, 6, s > 0 ? -Math.PI / 2 : Math.PI / 2, s > 0 ? Math.PI / 2 : Math.PI * 1.5)); t.setLineDash([]);
    if (o.season >= 1980) { arc(bx, s); t.stroke(); }
    if (o.season >= 1998) path(() => { t.moveTo(bx + s * 1.25, 21); t.lineTo(bx, 21); t.arc(bx, 25, 4, -Math.PI / 2, Math.PI / 2, s > 0); t.lineTo(bx + s * 1.25, 29); });
    for (const q of [7, 8, 11, 14]) for (const dd of [17, 33]) path(() => { t.moveTo(base - s * q, dd); t.lineTo(base - s * q, dd + (dd < 25 ? -0.75 : 0.75)); });
    path(() => { t.moveTo(base - s * 28, 0); t.lineTo(base - s * 28, 3); }); path(() => { t.moveTo(base - s * 28, WID); t.lineTo(base - s * 28, WID - 3); });
  }
  return { T, MX, MD, FW, FD };
}

/** The floor in the broadcast camera's perspective. k = buffer pixels per view unit. */
export function renderCourt(k: number, o: CourtOpt): Layer {
  const x0 = VX0, x1 = VX1, y0 = AYF - 10.5, y1 = AYF + 60;
  const tx = Math.min(32, Math.ceil(AFX * SN * k)), ty = Math.min(22, Math.ceil(AFY * SN * k * 2));
  const { T, MX, MD } = floorTexture(tx, ty, o);
  // ---- laid down in perspective: every screen row is one strip of the floor, scaled to its depth
  const { c, x: g } = mk((x1 - x0) * k, (y1 - y0) * k);
  const W = c.width, H = c.height;
  for (let py = 0; py < H; py++) {
    const d0 = Math.max(-MD, Math.min(WID + MD - 0.5, depthAt(y0 + py / k))), d1 = Math.max(d0 + 0.02, Math.min(WID + MD, depthAt(y0 + (py + 1) / k)));
    const sc = depthScale((d0 + d1) / 2), fl = 47 + (x0 - AXC) / (AFX * sc), fr = 47 + (x1 - AXC) / (AFX * sc);
    g.drawImage(T, (fl + MX) * tx, (d0 + MD) * ty, (fr - fl) * tx, (d1 - d0) * ty, 0, py, W, 1);
  }
  T.width = T.height = 1;
  // ---- light: the floor brightest under the rig, falling away to the ends and the near side
  const F = (fx: number, d: number) => { const q = aproj(fx, d); return [(q.x - x0) * k, (q.y - y0) * k] as const; };
  const [cx, cy] = F(47, 22);
  g.save(); g.translate(cx, cy); g.scale(1, 0.36);
  const lg = g.createRadialGradient(0, 0, 30 * k, 0, 0, 205 * k);
  lg.addColorStop(0, 'rgba(255,244,220,0.19)'); lg.addColorStop(0.42, 'rgba(255,240,210,0.04)'); lg.addColorStop(0.6, 'rgba(40,18,4,0.06)'); lg.addColorStop(1, 'rgba(26,10,4,0.50)');
  g.fillStyle = lg; g.fillRect(-W, -H * 4, 2 * W, H * 8); g.restore();
  const vg = g.createLinearGradient(0, 0, 0, H);
  vg.addColorStop(0, 'rgba(18,10,6,0.34)'); vg.addColorStop(0.16, 'rgba(18,10,6,0.05)'); vg.addColorStop(0.3, 'rgba(18,10,6,0)'); vg.addColorStop(0.7, 'rgba(18,10,6,0)'); vg.addColorStop(1, 'rgba(18,10,6,0.26)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  return { img: c, x0, y0 };
}

/** The varnish: the lights of the rig and the glowing boards mirrored in the floor. Drawn over the floor and moved a
 *  little slower than it when the camera pans, as a reflection does. Small (it is all soft) and scaled up. */
export function renderGloss(primary: string): Layer & { w: number; h: number } {
  const x0 = -60, y0 = AYF - 9, w = 440, h = 58, q = 1.5;
  const { c, x: g } = mk(w * q, h * q);
  g.scale(q, q);
  // the boards along the far side: a band of light that smears down the varnish
  const [r, gg, b] = hex(primary).map(v => Math.round(v * 0.55 + 255 * 0.45));
  const band = g.createLinearGradient(0, 0, 0, 24); band.addColorStop(0, `rgba(${r},${gg},${b},0.22)`); band.addColorStop(0.35, `rgba(${r},${gg},${b},0.10)`); band.addColorStop(1, `rgba(${r},${gg},${b},0)`);
  g.fillStyle = band; g.fillRect(0, 0, w, 24);
  // the rig: rows of lamps, each a tall streak smeared toward the camera, no two alike
  for (let i = 0; i < 15; i++) for (const [yy, s, a] of [[14, 1, 0.24], [34, 1.35, 0.17]] as const) {
    const q2 = hash01(`lamp${i}|${yy}`), X = 18 + i * 29 + (yy > 20 ? 14 : 0) + (q2 - 0.5) * 7, rx = (2.6 + 2.2 * q2) * s, al = a * (0.6 + 0.6 * hash01(`lampa${i}|${yy}`));
    g.save(); g.translate(X, yy); g.scale(1, 4.1);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, `rgba(255,251,238,${al})`); gr.addColorStop(0.4, `rgba(255,248,230,${al * 0.46})`); gr.addColorStop(1, 'rgba(255,248,230,0)');
    g.fillStyle = gr; g.fillRect(-rx, -rx, 2 * rx, 2 * rx); g.restore();
  }
  return { img: c, x0, y0, w, h };
}

const SHIRTS = ['#c94b4b', '#d9b84a', '#4a7cc4', '#d8d8d4', '#4f9d63', '#9a62b8', '#d9803f', '#77797f', '#30323a', '#26365a', '#8c3140', '#5d6d7c', '#efe8da', '#2d5b52'];
const FSKIN = ['#54362a', '#6d4531', '#8e5d41', '#b57d5a', '#d29b78', '#e6bd9e', '#efcdb2'];
const FHAIR = ['#17110d', '#2d1c12', '#4a3020', '#6d4a2c', '#a8854e', '#8b8883', '#c9c4ba', '#17110d', '#2d1c12'];

/** a shirt in the half-light of the stands: less colour than on a hanger */
const quiet = (c: string) => { const [r, g, b] = hex(c), l = 0.299 * r + 0.587 * g + 0.114 * b, q = (v: number) => Math.round(l + (v - l) * 0.66).toString(16).padStart(2, '0'); return `#${q(r)}${q(g)}${q(b)}`; };
/** One seated (or standing) fan: head, neck, shoulders, arms – the size of a thumbnail, but a person. (x, y) = between the shoulders at the seat's edge. */
function fan(g: C2, x: number, y: number, u: number, id: string, o: { primary: string; secondary: string }, dim: number, up: number, wear: number) {
  const h = (q: string) => hash01(id + q);
  const own = h('t') < wear;
  const shirt = own ? (h('c') < (wear > 0.9 ? 0.88 : 0.66) ? o.primary : lumOf(o.secondary) > 0.08 ? o.secondary : '#e9e6df') : quiet(SHIRTS[Math.floor(h('s') * SHIRTS.length)]);
  const skin = FSKIN[Math.floor(h('k') * FSKIN.length)], hair = FHAIR[Math.floor(h('h') * FHAIR.length)];
  const D = (c: string, f = 1) => shadeHex(c, dim * f);
  const hy = y - 11.2 * u, wide = 6.6 + h('w') * 1.8;
  // arms up first (behind the head)
  if (up > 0) {
    g.strokeStyle = D(skin, 0.95); g.lineWidth = 1.9 * u; g.lineCap = 'round';
    const a = 0.25 + h('a') * 0.55, r = 8.5 * u * (0.7 + 0.3 * up);
    for (const s of h('one') < 0.3 ? [h('sd') < 0.5 ? 1 : -1] : [1, -1]) { g.beginPath(); g.moveTo(x + s * wide * 0.8 * u, y - 5 * u); g.lineTo(x + s * (wide * 0.8 + Math.sin(a) * 4) * u, y - 5 * u - r); g.stroke(); }
  }
  // torso: sloping shoulders
  g.fillStyle = D(shirt); g.beginPath();
  g.moveTo(x - wide * u, y + 3 * u); g.quadraticCurveTo(x - wide * 1.02 * u, y - 5.4 * u, x - 2.4 * u, y - 7 * u);
  g.lineTo(x + 2.4 * u, y - 7 * u); g.quadraticCurveTo(x + wide * 1.02 * u, y - 5.4 * u, x + wide * u, y + 3 * u); g.closePath(); g.fill();
  g.fillStyle = D(shirt, 0.8); g.beginPath(); g.moveTo(x + wide * u, y + 3 * u); g.quadraticCurveTo(x + wide * 1.02 * u, y - 5.4 * u, x + 2.4 * u, y - 7 * u); g.lineTo(x + 2.6 * u, y + 3 * u); g.closePath(); g.fill();
  // neck, head (lit from the floor and the rig), hair
  g.fillStyle = D(skin, 0.7); g.fillRect(x - 1.5 * u, y - 8.8 * u, 3 * u, 3 * u);
  g.fillStyle = D(skin); g.beginPath(); g.ellipse(x, hy, 3.1 * u, 3.9 * u, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = D(skin, 0.78); g.beginPath(); g.ellipse(x + 1.3 * u, hy + 0.4 * u, 1.9 * u, 3.4 * u, 0, 0, Math.PI * 2); g.fill();
  const st = h('hs'); g.fillStyle = D(hair, 1.05);
  if (st < 0.12) { /* bald */ }
  else if (st < 0.3) { g.fillStyle = D(own ? o.primary : SHIRTS[Math.floor(h('cap') * SHIRTS.length)]); g.beginPath(); g.ellipse(x, hy - 1.4 * u, 3.4 * u, 2.9 * u, 0, Math.PI, 0); g.fill(); g.fillRect(x - 3.8 * u, hy - 1.7 * u, 6.2 * u, 0.9 * u); }
  else if (st < 0.52) { g.beginPath(); g.ellipse(x, hy + 0.9 * u, 3.9 * u, 4.9 * u, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = D(skin); g.beginPath(); g.ellipse(x, hy + 0.5 * u, 2.9 * u, 3.5 * u, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = D(hair, 1.05); g.beginPath(); g.ellipse(x - 0.5 * u, hy - 1.5 * u, 3.3 * u, 2.3 * u, -0.12, Math.PI, 0); g.fill(); }
  else { g.beginPath(); g.ellipse(x, hy - 1 * u, 3.4 * u, 3.4 * u, 0, Math.PI, 0); g.fill(); g.fillRect(x - 3.3 * u, hy - 1.2 * u, 0.9 * u, 1.8 * u); g.fillRect(x + 2.4 * u, hy - 1.2 * u, 0.9 * u, 1.8 * u); }
  // a face at this distance: the eyes' shadow
  if (u > 1.05) { g.fillStyle = `rgba(20,10,6,${0.32 * dim})`; g.fillRect(x - 2 * u, hy - 0.5 * u, 4 * u, 0.9 * u); }
}

export interface Stands extends Layer { cheer: HTMLCanvasElement; cheer2: HTMLCanvasElement; led: HTMLCanvasElement[]; ledY: number }
/** The stands behind the far sideline and the LED boards in front of them. Three frames of the crowd: seated, and two of it on its feet. */
export function renderStands(k: number, o: { primary: string; secondary: string; label: string; abbr: string; emblem?: CanvasImageSource | null; po?: string; season?: number }): Stands {
  const x0 = VX0, x1 = VX1, y0 = 25, y1 = AYF - 8, W = Math.ceil((x1 - x0) * k), H = Math.ceil((y1 - y0) * k);
  const V = (vy: number) => (vy - y0) * k, X = (vx: number) => (vx - x0) * k;
  const base = AYF - 13;                                          // the foot of the front row (behind the boards)
  const aisles = [-6, 62, 124, 196, 258, 326];
  const frames = [0, 1, 2].map(fr => {
    const { c, x: g } = mk(W, H);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#05070c'); bg.addColorStop(1, '#161c2b');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // the far rows first, each lower row in front of the one behind it
    for (let r = 7; r >= 0; r--) {
      const vy = base + 0.6 - r * 3.05 + r * r * 0.05, sc = 1 - r * 0.035, dim = 0.72 - r * 0.068, u = 0.215 * k * sc;
      const Y = V(vy);
      g.fillStyle = shadeHex('#232a3b', Math.max(0.3, dim)); g.fillRect(0, Y - 1.2 * k, W, 4.4 * k);
      g.fillStyle = `rgba(130,150,190,${0.10 * dim})`; g.fillRect(0, Y - 1.2 * k, W, Math.max(1, 0.16 * k));
      const step = 3.55 * sc;
      for (let vx = x0 - 2 + (r % 2) * step * 0.5; vx < x1 + 2; vx += step) {
        const id = `f${r}|${Math.round(vx * 10)}`;
        const ai = aisles.some(a => Math.abs(vx - a - r * (a < 160 ? -0.5 : 0.5)) < 2.3);
        if (ai) continue;
        const jx = (hash01(id + 'j') - 0.5) * 0.7;
        // the seat behind him
        const sx = X(vx), sw = 2.9 * sc * k; g.fillStyle = shadeHex(o.primary, Math.max(0.16, dim * 0.42));
        g.beginPath(); (g as any).roundRect ? (g as any).roundRect(sx - sw / 2, Y - 2.3 * k * sc, sw, 3 * k * sc, 0.4 * k) : g.rect(sx - sw / 2, Y - 2.3 * k * sc, sw, 3 * k * sc); g.fill();
        if (hash01(id) < 0.06 + r * 0.012) continue;              // an empty one
        const wave = fr > 0 ? hash01(id + 'u' + fr) : 1, up = wave < 0.62 ? 1 : wave < 0.8 ? 0.4 : 0;
        const stand = fr > 0 && hash01(id + 'st') < 0.75 ? 0.9 + 0.5 * hash01(id + 'q' + fr) : 0;
        fan(g, X(vx + jx), Y - stand * k, u, id, o, dim, up, o.po ? 0.93 : 0.46);   // (playoffs: a shirt on every seat)
        // a few towels and signs when the place is up
        if (up === 1 && r < 5) { const z = hash01(id + 'z'); if (z < 0.07) { g.save(); g.translate(X(vx + jx) + 3 * u, Y - stand * k - 19 * u); g.rotate((hash01(id + 'zr' + fr) - 0.5) * 1.4); g.fillStyle = shadeHex(z < 0.035 ? '#f2efe8' : o.primary, dim); g.fillRect(-4.5 * u, -3 * u, 9 * u, 5.4 * u); g.restore(); } }
      }
      for (const a of aisles) {                                    // the stairs, their nosings lit
        const ax = X(a + r * (a < 160 ? -0.5 : 0.5)); g.fillStyle = shadeHex('#2b3346', Math.max(0.3, dim)); g.fillRect(ax - 1.9 * k, Y - 3.2 * k, 3.8 * k, 3.4 * k);
        g.fillStyle = `rgba(255,226,160,${0.32 * dim})`; g.fillRect(ax - 1.7 * k, Y - 0.5 * k, 3.4 * k, Math.max(1, 0.22 * k));
      }
    }
    // out of focus: the camera is on the players, and the higher the row the softer it gets
    for (const [f, a, from] of [[0.42, 0.66, 1], [0.2, 0.9, 0.62]] as const) {
      const { c: s, x: sg } = mk(W * f, H * f); sg.drawImage(c, 0, 0, s.width, s.height);
      if (from < 1) { const m = sg.createLinearGradient(0, 0, 0, s.height); m.addColorStop(0, '#000'); m.addColorStop(0.25, '#000'); m.addColorStop(from, 'rgba(0,0,0,0)'); sg.globalCompositeOperation = 'destination-in'; sg.fillStyle = m; sg.fillRect(0, 0, s.width, s.height); }
      g.globalAlpha = a; g.drawImage(s, 0, 0, W, H); g.globalAlpha = 1; s.width = 1;
    }
    // the house lights are down: the bowl falls into the dark toward the top
    g.fillStyle = 'rgba(14,16,40,0.16)'; g.fillRect(0, 0, W, H);
    const dk = g.createLinearGradient(0, 0, 0, H); dk.addColorStop(0, 'rgba(3,5,10,0.84)'); dk.addColorStop(0.35, 'rgba(3,5,10,0.46)'); dk.addColorStop(0.8, 'rgba(3,5,10,0.06)'); dk.addColorStop(1, 'rgba(3,5,10,0.18)');
    g.fillStyle = dk; g.fillRect(0, 0, W, H);
    // the ribbon of light along the front of the upper deck
    if ((o.season ?? 2020) < 1998) { const ry = V(30.5); g.fillStyle = '#20283a'; g.fillRect(0, ry, W, 2.5 * k); g.fillStyle = shadeHex(o.primary, 0.8); g.fillRect(0, ry + 0.9 * k, W, 0.8 * k); g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(0, ry, W, Math.max(1, 0.12 * k)); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, ry + 2.5 * k, W, Math.max(1, 0.3 * k)); }
    else { const ry = V(30.5), rh = 2.5 * k, cell = 58 * k, ink = inkOn(o.primary, '#ffffff'); let n = 0;
      const gl = g.createLinearGradient(0, ry + rh, 0, ry + rh + 7 * k), [r0, g0, b0] = hex(o.primary).map(v => Math.round(v * 0.7 + 255 * 0.3)); gl.addColorStop(0, `rgba(${r0},${g0},${b0},0.30)`); gl.addColorStop(1, `rgba(${r0},${g0},${b0},0)`); g.fillStyle = gl; g.fillRect(0, ry + rh, W, 7 * k);
      for (let x = -12 * k; x < W; x += cell, n++) { const alt = n % 2 === 1, gr = g.createLinearGradient(x, 0, x + cell, 0); for (let q = 0; q <= 4; q++) gr.addColorStop(q / 4, q % 2 ? (alt ? '#141a2c' : o.primary) : (alt ? '#0a0e1a' : shadeHex(o.primary, 0.55))); g.fillStyle = gr; g.fillRect(x, ry, cell + 1, rh);
        g.fillStyle = alt ? '#dfe6f7' : ink; g.font = `700 ${Math.round(1.9 * k)}px ${AFONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; try { (g as any).letterSpacing = `${(0.5 * k).toFixed(1)}px`; } catch { /* optional */ } g.fillText(alt ? o.po ?? 'BASKETBALL SIMULATOR' : o.label, x + cell / 2, ry + rh * 0.54, cell * 0.8); try { (g as any).letterSpacing = '0px'; } catch { /* optional */ } }
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, ry + rh, W, Math.max(1, 0.25 * k)); g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(0, ry, W, Math.max(1, 0.1 * k)); }
    // the spotlights' beams through the haze, no edges to them (drawn tiny, laid over large)
    { const f = 0.06, { c: s, x: sg } = mk(Math.max(8, W * f), Math.max(8, H * f)); sg.scale(f, f);
      for (let i = 0; i < 9; i++) {
        const bx = X(-20 + i * 46), w = (11 + 6 * hash01('bm' + i)) * k, lean = (hash01('bl' + i) - 0.5) * 30 * k;
        const gr = sg.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(176,200,255,0.20)'); gr.addColorStop(1, 'rgba(176,200,255,0)');
        sg.fillStyle = gr; sg.beginPath(); sg.moveTo(bx - w * 0.35, 0); sg.lineTo(bx + w * 0.35, 0); sg.lineTo(bx + lean + w, H); sg.lineTo(bx + lean - w, H); sg.closePath(); sg.fill();
      }
      g.save(); g.globalCompositeOperation = 'lighter'; g.drawImage(s, 0, 0, W, H); s.width = 1; }
    g.restore();
    return c;
  });
  // ---- the LED boards: two pages in turn, and one for when the house is up
  const lh = Math.round(4.4 * k), P = o.primary, S2 = lumOf(o.secondary) < 0.1 ? '#f1efe9' : o.secondary;
  const led = [0, 1, 2].map(page => {
    const { c, x: g } = mk(W, lh);
    // the words stand where nobody sits in front of them: either side of the scorer's table; behind the chairs only
    // arrows running toward the baskets, in the team's colours
    const on = page === 2, [bg, fg] = on ? [P, '#ffffff'] : page === 0 ? [P, inkOn(P, S2)] : ['#0a0f1d', inkOn('#0a0f1d', S2)];
    const gr = g.createLinearGradient(0, 0, W, 0); for (let q = 0; q <= 12; q++) gr.addColorStop(q / 12, q % 2 ? bg : shadeHex(bg, 0.66)); g.fillStyle = gr; g.fillRect(0, 0, W, lh);
    const mid = X(AXC), aw = 2.1 * k, st = 2.9 * k; g.lineJoin = 'miter'; g.lineWidth = 0.95 * k; g.strokeStyle = on ? S2 : page === 0 ? shadeHex(P, 1.5) : P; g.globalAlpha = on ? 0.95 : 0.6;
    for (const sd of [-1, 1]) for (let q = 40 * k; q < W; q += st) { const ax = mid + sd * q; if (Math.floor((q - 40 * k) / (st * 5)) % 2) continue; g.beginPath(); g.moveTo(ax, lh * 0.16); g.lineTo(ax + sd * aw * 0.62, lh * 0.5); g.lineTo(ax, lh * 0.84); g.stroke(); }
    g.globalAlpha = 1;
    g.font = `700 ${Math.round(3.1 * k)}px ${AFONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; try { (g as any).letterSpacing = `${(0.3 * k).toFixed(1)}px`; } catch { /* optional */ }
    for (const [x0w, ww, txt] of [[AXC - 30, 12.4, on ? 'GET LOUD' : page === 0 ? o.label : o.po ?? 'DEFENSE'], [AXC + 30, 12.4, on ? `GO ${o.abbr}` : page === 0 ? o.po ?? o.label : o.label]] as [number, number, string][]) { g.fillStyle = fg; g.fillText(txt, X(x0w), lh * 0.54, ww * k); }
    // the diodes, and a frame
    g.fillStyle = 'rgba(0,0,0,0.13)'; for (let y = 0; y < lh; y += 3) g.fillRect(0, y, W, 1); for (let x = 0; x < W; x += 3) g.fillRect(x, 0, 1, lh);
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(0, 0, W, Math.max(1, Math.round(0.12 * k)));
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, lh - Math.max(1, Math.round(0.3 * k)), W, k);
    return c;
  });
  return { img: frames[0], cheer: frames[1], cheer2: frames[2], led, ledY: AYF - 13, x0, y0 };
}

/** A fan at the end of the floor, seen from the side: he looks the way the court is (dir −1: to the left). */
function fanSide(g: C2, x: number, y: number, u: number, id: string, o: { primary: string; secondary: string }, dim: number, up: boolean, wear: number, dir: number) {
  const h = (q: string) => hash01(id + q), own = h('t') < wear, D = (c: string, f = 1) => shadeHex(c, dim * f);
  const shirt = own ? (h('c') < (wear > 0.9 ? 0.88 : 0.66) ? o.primary : lumOf(o.secondary) > 0.08 ? o.secondary : '#e9e6df') : quiet(SHIRTS[Math.floor(h('s') * SHIRTS.length)]);
  const skin = FSKIN[Math.floor(h('k') * FSKIN.length)], hair = FHAIR[Math.floor(h('h') * FHAIR.length)], lean = (h('l') - 0.3) * 2.4, X = (v: number) => x + dir * v * u, Y = (v: number) => y + v * u;
  g.lineCap = 'round'; g.lineJoin = 'round';
  const line = (w: number, c: string, ...p: number[]) => { g.strokeStyle = c; g.lineWidth = w * u; g.beginPath(); g.moveTo(X(p[0]), Y(p[1])); for (let i = 2; i < p.length; i += 2) g.lineTo(X(p[i]), Y(p[i + 1])); g.stroke(); };
  line(4.4, D(h('lg') < 0.5 ? '#2a3248' : '#3b3a3e', 0.9), 0.5, 2.2, 7.2, 1.8, 7.8, 8);                     // the lap and the shins
  g.fillStyle = D(shirt); g.beginPath(); g.moveTo(X(-3.4), Y(3.4)); g.quadraticCurveTo(X(-4.4 + lean * 0.5), Y(-3.6), X(-1.8 + lean), Y(-7)); g.lineTo(X(1.6 + lean), Y(-7)); g.quadraticCurveTo(X(4.2 + lean * 0.8), Y(-3.4), X(3.2), Y(3.4)); g.closePath(); g.fill();
  g.fillStyle = D(shirt, 0.66); g.beginPath(); g.moveTo(X(-3.4), Y(3.4)); g.quadraticCurveTo(X(-4.4 + lean * 0.5), Y(-3.6), X(-1.8 + lean), Y(-7)); g.lineTo(X(-0.6 + lean), Y(-7)); g.lineTo(X(-0.8), Y(3.4)); g.closePath(); g.fill();
  if (up) { const a = h('a') * 2.6; line(2.1, D(shirt, 0.86), 0.2 + lean, -4.6, 2.6 + a * 0.4, -8.6); line(1.8, D(skin), 2.6 + a * 0.4, -8.6, 3 + a, -14); }
  else { line(2.3, D(shirt, 0.82), 0.1 + lean, -4.4, 1.2, 0); line(1.8, D(skin), 1.2, 0, 5, 0.8); }
  const hx = lean + 0.7, hy = -11; g.fillStyle = D(skin, 0.72); g.fillRect(Math.min(X(hx - 1.5), X(hx + 1.2)), Y(-9), 2.7 * u, 3 * u);
  g.fillStyle = D(skin); g.beginPath(); g.ellipse(X(hx + 0.3), Y(hy), 3.2 * u, 3.8 * u, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.ellipse(X(hx + 3.2), Y(hy + 0.5), 0.8 * u, 0.8 * u, 0, 0, Math.PI * 2); g.fill();
  if (h('hs') > 0.1) { g.fillStyle = D(h('hs') < 0.28 ? (own ? o.primary : SHIRTS[Math.floor(h('cap') * SHIRTS.length)]) : hair, 1.05); g.beginPath(); g.ellipse(X(hx - 0.7), Y(hy - 0.9), 3.3 * u, 3.5 * u, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = D(skin); g.beginPath(); g.ellipse(X(hx + 1.5), Y(hy + 0.9), 2.1 * u, 2.7 * u, 0, 0, Math.PI * 2); g.fill(); }
}
/** A photographer on the floor behind the basket, one knee up, his eye to the camera. (x, y) = where he sits on the floor. */
function photographer(g: C2, x: number, y: number, u: number, id: string, dir: number) {
  const h = (q: string) => hash01(id + q), X = (v: number) => x + dir * v * u, Y = (v: number) => y - v * u, skin = FSKIN[Math.floor(h('k') * FSKIN.length)], coat = ['#23262f', '#2f2b2a', '#1f2a33', '#35313c'][Math.floor(h('c') * 4)], low = h('p') < 0.5;
  const part = (pass: number) => { const L = (w: number, c: string, ...p: number[]) => { g.strokeStyle = pass ? c : '#0c0b0e'; g.lineWidth = (w + (pass ? 0 : 1.5)) * u; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(X(p[0]), Y(p[1])); for (let i = 2; i < p.length; i += 2) g.lineTo(X(p[i]), Y(p[i + 1])); g.stroke(); };
    L(6.2, shadeHex(coat, 0.62), -1, 4, 8, low ? 5 : 13, low ? 15 : 9.5, 2.4); L(3.2, '#15151a', low ? 15 : 9.5, 2, low ? 18 : 13, 2);
    L(9.4, coat, -1.4, 7, 1.4, 17); L(6, shadeHex(coat, 1.25), 1.4, 18.6, 1.6, 19.4); L(6.2, coat, 0.2, 4.4, 9, low ? 8 : 15, low ? 15 : 11, 2.6);
    L(3.6, shadeHex(coat, 1.22), 1.8, 18, 5, 12.6, 8.4, 19.6); L(2.6, skin, 8.2, 19.8, 9, 21);
    L(7.2, skin, 3.4, 24.6, 3.6, 25.6); if (h('hr') < 0.8) { L(6.4, FHAIR[Math.floor(h('h') * FHAIR.length)], 1.8, 26.4, 3, 27.6); }
    L(4.4, '#17181d', 8.6, 23.6, 10.4, 23.6); L(3.6, '#dcdad2', 11.4, 23.6, 15.4, 23.5); L(4.2, '#17181d', 15.8, 23.5, 16.4, 23.5); };
  part(0); part(1);
  g.fillStyle = 'rgba(190,215,255,0.9)'; g.beginPath(); g.ellipse(X(17.9), Y(23.7), 0.5 * u, 1.5 * u, 0, 0, Math.PI * 2); g.fill();
}
export interface End extends Layer { cheer: HTMLCanvasElement; lens: { x: number; y: number }[] }
/** The building behind a basket: the lit board at the end of the floor, the seats rising behind it, photographers in front. Seated and on their feet. */
export function renderEnd(k: number, s: 1 | -1, o: { primary: string; secondary: string; label: string; emblem?: CanvasImageSource | null; po?: string }): End {
  const w = 52, x0 = s > 0 ? VX1 - w : VX0, y0 = 22, y1 = 124, W = Math.ceil(w * k), H = Math.ceil((y1 - y0) * k), lens: { x: number; y: number }[] = [];
  const P = (x: number, d: number, z = 0) => { const q = aproj(47 + s * x, d, z); return { X: (q.x - x0) * k, Y: (q.y - y0) * k, sc: q.sc }; };
  const B = 47 + ENDX, rise = 1.5, run = 2.0, row = (r: number) => ({ x: B + 1.4 + r * run, z: 2.3 + r * rise }), N = 9;
  const frames = [0, 1].map(fr => {
    const { c, x: g } = mk(W, H); const poly = (pts: { X: number; Y: number }[]) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.X, p.Y) : g.moveTo(p.X, p.Y))); g.closePath(); };
    // the bowl itself: a dark wall of steps
    const far = P(B, -12), top = row(N + 1); g.save();
    poly([far, P(B, 62), P(B + 40, 62), P(B + 40, 62, 40), P(top.x + 6, -12, top.z + 3), P(B + 1, -12, 3.2)]); g.clip();
    const bg = g.createLinearGradient(far.X, far.Y - 20 * k, far.X, H); bg.addColorStop(0, '#080a12'); bg.addColorStop(1, '#1a2032'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let r = N; r >= 0; r--) { const q = row(r), dim = 0.74 - r * 0.058; poly([P(q.x - run * 0.5, -12, q.z - 1.4), P(q.x - run * 0.5, 62, q.z - 1.4), P(q.x + run * 0.5, 62, q.z - 1.4), P(q.x + run * 0.5, -12, q.z - 1.4)]); g.fillStyle = shadeHex('#2a3146', dim); g.fill(); const a = P(q.x - run * 0.5, -12, q.z - 1.4), b = P(q.x - run * 0.5, 62, q.z - 1.4); g.strokeStyle = `rgba(150,170,210,${0.13 * dim})`; g.lineWidth = Math.max(1, 0.16 * k); g.beginPath(); g.moveTo(a.X, a.Y); g.lineTo(b.X, b.Y); g.stroke(); }
    // the people, from the far corner toward us
    const all: { d: number; r: number; id: string }[] = []; for (let r = 0; r <= N; r++) for (let i = 0; i < 36; i++) { const d = -11.6 + i * 1.62 + (r % 2) * 0.8; if (Math.abs(d - 14) < 1.5) continue; all.push({ d, r, id: `e${s}|${r}|${i}` }); }
    all.sort((a, b) => (a.d - a.r * 0.5) - (b.d - b.r * 0.5));
    for (const f of all) { const q = row(f.r), jd = (hash01(f.id + 'j') - 0.5) * 0.5, dim = 0.78 - f.r * 0.056, on = fr > 0 && hash01(f.id + 'st') < 0.72, p = P(q.x, f.d + jd, q.z + (on ? 0.9 + hash01(f.id + 'q') * 0.5 : 0)); if (p.X < -3 * k || p.X > W + 3 * k || p.Y > H + 5 * k) continue;
      const u = 0.262 * k * p.sc; if (hash01(f.id) < 0.07) { g.fillStyle = shadeHex(o.primary, dim * 0.45); g.beginPath(); (g as any).roundRect ? (g as any).roundRect(p.X - 3 * u, p.Y - 6 * u, 6 * u, 9 * u, 1.5 * u) : g.rect(p.X - 3 * u, p.Y - 6 * u, 6 * u, 9 * u); g.fill(); continue; }
      fanSide(g, p.X, p.Y, u, f.id, o, dim, fr > 0 && hash01(f.id + 'u') < 0.66, o.po ? 0.93 : 0.46, -s); }
    { const f = 0.42, { c: b, x: bgx } = mk(W * f, H * f); bgx.drawImage(c, 0, 0, b.width, b.height); g.globalAlpha = 0.6; g.drawImage(b, 0, 0, W, H); g.globalAlpha = 1; b.width = 1; }
    g.fillStyle = 'rgba(14,16,40,0.16)'; g.fillRect(0, 0, W, H);
    { const a = P(B + 4, 10), b = P(B + 20, 10, 11), dk = g.createLinearGradient(a.X, a.Y, b.X, b.Y); dk.addColorStop(0, 'rgba(3,5,10,0)'); dk.addColorStop(1, 'rgba(3,5,10,0.72)'); g.fillStyle = dk; g.fillRect(0, 0, W, H); }
    { const q = P(B + 3, -12, 3), sh = g.createLinearGradient(q.X - s * 2 * k, 0, q.X + s * 11 * k, 0); sh.addColorStop(0, 'rgba(3,5,10,0.55)'); sh.addColorStop(1, 'rgba(3,5,10,0)'); g.fillStyle = sh; g.fillRect(0, 0, W, P(B, -4).Y); }
    g.restore();
    // the light of the boards on the floor in front of them
    { const a = P(B, 10), b = P(B - 6, 10), gl = g.createLinearGradient(a.X, 0, b.X, 0), [r, gg, bb] = hex(o.primary).map(v => Math.round(v * 0.55 + 255 * 0.45)); gl.addColorStop(0, `rgba(${r},${gg},${bb},0.26)`); gl.addColorStop(1, `rgba(${r},${gg},${bb},0)`); void a; void b;
      for (let d = -12; d < 50; d += 1) { const p0 = P(B, d), p1 = P(B - 6, d), g1 = g.createLinearGradient(p0.X, 0, p1.X, 0); g1.addColorStop(0, `rgba(${r},${gg},${bb},0.24)`); g1.addColorStop(1, `rgba(${r},${gg},${bb},0)`); g.fillStyle = g1; poly([p0, P(B, d + 1.02), P(B - 6, d + 1.02), p1]); g.fill(); } }
    // the lit boards: the words lie along them
    const HT = 3.1, ink = inkOn(o.primary, lumOf(o.secondary) < 0.1 ? '#f1efe9' : o.secondary); let n = 0;
    for (let d = -12; d < 50; d += 15.5, n++) { const a = P(B, d), b = P(B, d + 15.5), t = P(B, d, HT), t2 = P(B, d + 15.5, HT), alt = n % 2 === 1; poly([a, b, t2, t]); g.fillStyle = alt ? '#0a0f1d' : o.primary; g.fill();
      const A = s > 0 ? [a, b] : [b, a], up = s > 0 ? t : t2, L = Math.hypot(A[1].X - A[0].X, A[1].Y - A[0].Y), hh = A[0].Y - up.Y; g.save(); g.transform((A[1].X - A[0].X) / L, (A[1].Y - A[0].Y) / L, 0, 1, A[0].X, A[0].Y - hh / 2); g.font = `700 ${Math.round(hh * 0.74)}px ${AFONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; try { (g as any).letterSpacing = `${(0.3 * k).toFixed(1)}px`; } catch { /* optional */ } g.fillStyle = alt ? '#e9eefb' : inkOn(o.primary, '#ffffff'); g.fillText(alt ? o.po ?? 'DEFENSE' : o.label, L / 2, hh * 0.05, L * 0.8); g.restore(); void ink; }
    { const a = P(B, -12, HT), b = P(B, 62, HT), c1 = P(B, -12), d1 = P(B, 62); g.strokeStyle = 'rgba(255,255,255,0.34)'; g.lineWidth = Math.max(1, 0.16 * k); g.beginPath(); g.moveTo(a.X, a.Y); g.lineTo(b.X, b.Y); g.stroke(); g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = Math.max(1, 0.34 * k); g.beginPath(); g.moveTo(c1.X, c1.Y); g.lineTo(d1.X, d1.Y); g.stroke(); }
    for (const [i, d] of [-4.6, -0.6, 3.6, 8.6, 12.6, 17.4, 31.4, 35.6].entries()) { const id = `ph${s}|${i}`; if (hash01(id + 'e') < 0.18) continue; const q = P(B - 1.9 + (hash01(id + 'x') - 0.5) * 0.7, d + (hash01(id + 'd') - 0.5) * 1.2), u = 0.285 * k * q.sc; g.globalAlpha = 0.55; g.drawImage(softShadow(), q.X - 17 * u - (s > 0 ? 6 : -6) * u, q.Y - 4.4 * u, 34 * u, 8.8 * u); g.globalAlpha = 1; photographer(g, q.X, q.Y, u, id, -s); if (!fr) lens.push({ x: x0 + (q.X - s * 18 * u) / k, y: y0 + (q.Y - 23.7 * u) / k }); }
    return c;
  });
  return { img: frames[0], cheer: frames[1], x0, y0, lens };
}

/** The ball, lit from above: pebbled leather, the seams turned by `rot`. One picture per size and turn, kept. */
const ballMemo = new Map<string, HTMLCanvasElement>();
export function ballPic(r: number, rot: number): HTMLCanvasElement {
  const n = 16, i = ((Math.round(rot / (Math.PI * 2) * n) % n) + n) % n, q = Math.max(3, Math.round(r * 2) / 2), key = `${q}|${i}`;
  let c = ballMemo.get(key); if (c) return c;
  if (ballMemo.size > 200) ballMemo.clear();
  const s = Math.ceil(q * 2 + 4), m = mk(s, s), g = m.x; c = m.c;
  g.translate(s / 2, s / 2);
  g.beginPath(); g.arc(0, 0, q, 0, Math.PI * 2); g.fillStyle = '#d9682a'; g.fill(); g.save(); g.clip();
  g.save(); g.rotate(i / n * Math.PI * 2); g.strokeStyle = '#3a1706'; g.lineWidth = Math.max(0.8, q * 0.13);
  g.beginPath(); g.moveTo(-q, 0); g.lineTo(q, 0); g.moveTo(0, -q); g.lineTo(0, q); g.stroke();
  for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(sd * q * 1.18, 0, q * 0.68, q * 1.0, 0, 0, Math.PI * 2); g.stroke(); }
  g.restore();
  const sh = g.createRadialGradient(-q * 0.35, -q * 0.45, q * 0.1, 0, 0, q * 1.05); sh.addColorStop(0, 'rgba(255,214,160,0.75)'); sh.addColorStop(0.35, 'rgba(255,190,120,0.12)'); sh.addColorStop(0.7, 'rgba(70,20,0,0.18)'); sh.addColorStop(1, 'rgba(40,10,0,0.68)');
  g.fillStyle = sh; g.fillRect(-q, -q, 2 * q, 2 * q); g.restore();
  g.strokeStyle = 'rgba(30,12,4,0.75)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, q, 0, Math.PI * 2); g.stroke();
  ballMemo.set(key, c); return c;
}

/** A soft round shadow (drawn squashed onto the floor). */
let shadowPic: HTMLCanvasElement | null = null;
export function softShadow(): HTMLCanvasElement {
  if (shadowPic) return shadowPic;
  const { c, x: g } = mk(96, 96), rg = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  rg.addColorStop(0, 'rgba(22,10,3,1)'); rg.addColorStop(0.35, 'rgba(22,10,3,0.72)'); rg.addColorStop(0.7, 'rgba(22,10,3,0.2)'); rg.addColorStop(1, 'rgba(22,10,3,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 96, 96); return (shadowPic = c);
}
