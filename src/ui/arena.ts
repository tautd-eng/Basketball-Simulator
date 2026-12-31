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
  R(-MX, -MD, FW, FD, '#d9ae76');
  // maple: narrow boards of uneven length and tone
  const tone = (h: number, spread: number) => { const v = (h - 0.5) * spread; return `rgb(${Math.round(219 + v * 46)},${Math.round(176 + v * 46)},${Math.round(120 + v * 42)})`; };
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
        R(x, d, L + 0.02, bw + 0.02, tone(hash01(`bt${r}|${j}`), o.board ? 0.45 : 0.72));
        t.fillStyle = 'rgba(92,52,18,0.30)'; t.fillRect(x, d, 0.05, bw);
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
  const x0 = -30, x1 = 350, y0 = AYF - 10.5, y1 = AYF + 60;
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
  lg.addColorStop(0, 'rgba(255,244,220,0.16)'); lg.addColorStop(0.42, 'rgba(255,240,210,0.03)'); lg.addColorStop(0.6, 'rgba(40,18,4,0.05)'); lg.addColorStop(1, 'rgba(30,12,2,0.42)');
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
  // the rig: rows of lamps, each a tall soft streak
  for (let i = 0; i < 15; i++) for (const [yy, s, a] of [[15, 1, 0.16], [33, 1.35, 0.11]] as const) {
    const X = 18 + i * 29 + (yy > 20 ? 14 : 0), rx = 5.4 * s;
    g.save(); g.translate(X, yy); g.scale(1, 2.1);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, `rgba(255,252,240,${a})`); gr.addColorStop(0.4, `rgba(255,250,235,${a * 0.5})`); gr.addColorStop(1, 'rgba(255,250,235,0)');
    g.fillStyle = gr; g.fillRect(-rx, -rx, 2 * rx, 2 * rx); g.restore();
  }
  return { img: c, x0, y0, w, h };
}

const SHIRTS = ['#c94b4b', '#d9b84a', '#4a7cc4', '#d8d8d4', '#4f9d63', '#9a62b8', '#d9803f', '#77797f', '#30323a', '#26365a', '#8c3140', '#5d6d7c', '#efe8da', '#2d5b52'];
const FSKIN = ['#54362a', '#6d4531', '#8e5d41', '#b57d5a', '#d29b78', '#e6bd9e', '#efcdb2'];
const FHAIR = ['#17110d', '#2d1c12', '#4a3020', '#6d4a2c', '#a8854e', '#8b8883', '#c9c4ba', '#17110d', '#2d1c12'];

/** One seated (or standing) fan: head, neck, shoulders, arms – the size of a thumbnail, but a person. (x, y) = between the shoulders at the seat's edge. */
function fan(g: C2, x: number, y: number, u: number, id: string, o: { primary: string; secondary: string }, dim: number, up: number, wear: number) {
  const h = (q: string) => hash01(id + q);
  const own = h('t') < wear;
  const shirt = own ? (h('c') < (wear > 0.9 ? 0.88 : 0.66) ? o.primary : lumOf(o.secondary) > 0.08 ? o.secondary : '#e9e6df') : SHIRTS[Math.floor(h('s') * SHIRTS.length)];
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
  g.fillStyle = D(shirt, 0.72); g.beginPath(); g.moveTo(x + wide * u, y + 3 * u); g.quadraticCurveTo(x + wide * 1.02 * u, y - 5.4 * u, x + 2.4 * u, y - 7 * u); g.lineTo(x + 2.6 * u, y + 3 * u); g.closePath(); g.fill();
  // neck, head (lit from the floor and the rig), hair
  g.fillStyle = D(skin, 0.7); g.fillRect(x - 1.5 * u, y - 8.8 * u, 3 * u, 3 * u);
  g.fillStyle = D(skin); g.beginPath(); g.ellipse(x, hy, 3.1 * u, 3.9 * u, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = D(skin, 0.78); g.beginPath(); g.ellipse(x + 1.3 * u, hy + 0.4 * u, 1.9 * u, 3.4 * u, 0, 0, Math.PI * 2); g.fill();
  const st = h('hs'); g.fillStyle = D(hair, 1.05);
  if (st < 0.12) { /* bald */ }
  else if (st < 0.3) { g.fillStyle = D(own ? o.primary : SHIRTS[Math.floor(h('cap') * SHIRTS.length)]); g.beginPath(); g.ellipse(x, hy - 1.4 * u, 3.4 * u, 2.9 * u, 0, Math.PI, 0); g.fill(); g.fillRect(x - 3.8 * u, hy - 1.7 * u, 6.2 * u, 0.9 * u); }
  else if (st < 0.52) { g.beginPath(); g.ellipse(x, hy + 0.6 * u, 3.8 * u, 5 * u, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = D(skin); g.beginPath(); g.ellipse(x, hy + 0.7 * u, 2.5 * u, 3.3 * u, 0, 0, Math.PI * 2); g.fill(); }
  else { g.beginPath(); g.ellipse(x, hy - 1 * u, 3.4 * u, 3.4 * u, 0, Math.PI, 0); g.fill(); g.fillRect(x - 3.3 * u, hy - 1.2 * u, 0.9 * u, 1.8 * u); g.fillRect(x + 2.4 * u, hy - 1.2 * u, 0.9 * u, 1.8 * u); }
  // a face at this distance: the eyes' shadow
  if (u > 1.05) { g.fillStyle = `rgba(20,10,6,${0.32 * dim})`; g.fillRect(x - 2 * u, hy - 0.5 * u, 4 * u, 0.9 * u); }
}

export interface Stands extends Layer { cheer: HTMLCanvasElement; cheer2: HTMLCanvasElement; led: HTMLCanvasElement[]; ledY: number }
/** The stands behind the far sideline and the LED boards in front of them. Three frames of the crowd: seated, and two of it on its feet. */
export function renderStands(k: number, o: { primary: string; secondary: string; label: string; abbr: string; emblem?: CanvasImageSource | null; po?: string }): Stands {
  const x0 = -30, x1 = 350, y0 = 25, y1 = AYF - 8, W = Math.ceil((x1 - x0) * k), H = Math.ceil((y1 - y0) * k);
  const V = (vy: number) => (vy - y0) * k, X = (vx: number) => (vx - x0) * k;
  const base = AYF - 13;                                          // the foot of the front row (behind the boards)
  const aisles = [-6, 62, 124, 196, 258, 326];
  const frames = [0, 1, 2].map(fr => {
    const { c, x: g } = mk(W, H);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#05070c'); bg.addColorStop(1, '#161c2b');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // the far rows first, each lower row in front of the one behind it
    for (let r = 7; r >= 0; r--) {
      const vy = base + 0.6 - r * 3.05 + r * r * 0.05, sc = 1 - r * 0.035, dim = 0.80 - r * 0.075, u = 0.215 * k * sc;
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
    // out of focus: the camera is on the players
    const f = 0.42, { c: s, x: sg } = mk(W * f, H * f); sg.drawImage(c, 0, 0, s.width, s.height);
    g.globalAlpha = 0.72; g.drawImage(s, 0, 0, W, H); g.globalAlpha = 1; s.width = 1;
    // the bowl falls into the dark toward the top; a little haze in the light
    const dk = g.createLinearGradient(0, 0, 0, H); dk.addColorStop(0, 'rgba(3,5,10,0.80)'); dk.addColorStop(0.35, 'rgba(3,5,10,0.42)'); dk.addColorStop(0.8, 'rgba(3,5,10,0.06)'); dk.addColorStop(1, 'rgba(3,5,10,0.18)');
    g.fillStyle = dk; g.fillRect(0, 0, W, H);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) {
      const bx = X(-20 + i * 46), w = (9 + 5 * hash01('bm' + i)) * k, lean = (hash01('bl' + i) - 0.5) * 26 * k;
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(170,195,255,0.13)'); gr.addColorStop(1, 'rgba(170,195,255,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(bx - w * 0.25, 0); g.lineTo(bx + w * 0.25, 0); g.lineTo(bx + lean + w, H); g.lineTo(bx + lean - w, H); g.closePath(); g.fill();
    }
    g.restore();
    return c;
  });
  // ---- the LED boards: two pages in turn, and one for when the house is up
  const lh = Math.round(4.4 * k), P = o.primary, S2 = lumOf(o.secondary) < 0.1 ? '#f1efe9' : o.secondary;
  const led = [0, 1, 2].map(page => {
    const { c, x: g } = mk(W, lh);
    const cell = 47.5 * k; let i = 0;
    for (let x = 0; x < W; x += cell, i++) {
      const alt = i % 2 === 1;
      const [bg, fg, txt] = page === 2 ? (alt ? [S2, inkOn(S2, P), 'MAKE SOME NOISE'] : [P, '#ffffff', `LET’S GO ${o.label}`])
        : page === 0 ? (alt ? ['#0a0f1d', '#e9eefb', o.po ?? 'BASKETBALL SIMULATOR'] : [P, inkOn(P, S2), o.label])
          : (alt ? [S2, inkOn(S2, P), o.label] : ['#0a0f1d', S2, `${o.abbr}  ·  HOME COURT`]);
      const gr = g.createLinearGradient(x, 0, x + cell, 0); gr.addColorStop(0, shadeHex(bg.startsWith('#') ? bg : '#222222', 0.72)); gr.addColorStop(0.5, bg); gr.addColorStop(1, shadeHex(bg.startsWith('#') ? bg : '#222222', 0.72));
      g.fillStyle = gr; g.fillRect(x, 0, cell + 1, lh);
      g.font = `700 ${Math.round(3.1 * k)}px ${AFONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      try { (g as any).letterSpacing = `${(0.35 * k).toFixed(1)}px`; } catch { /* optional */ }
      const tw = g.measureText(txt).width, em = !!o.emblem && page !== 2 && !(alt && page === 0), es = lh * 0.74;
      g.fillStyle = fg; g.fillText(txt, x + cell / 2 + (em ? es * 0.6 : 0), lh * 0.54, cell * 0.8);
      if (em) g.drawImage(o.emblem!, x + cell / 2 - Math.min(tw, cell * 0.8) / 2 - es * 0.62, lh * 0.13, es, es);
      g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x, 0, Math.max(1, 0.18 * k), lh);
    }
    // the diodes, and a frame
    g.fillStyle = 'rgba(0,0,0,0.13)'; for (let y = 0; y < lh; y += 3) g.fillRect(0, y, W, 1); for (let x = 0; x < W; x += 3) g.fillRect(x, 0, 1, lh);
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(0, 0, W, Math.max(1, Math.round(0.12 * k)));
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, lh - Math.max(1, Math.round(0.3 * k)), W, k);
    return c;
  });
  return { img: frames[0], cheer: frames[1], cheer2: frames[2], led, ledY: AYF - 13, x0, y0 };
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
