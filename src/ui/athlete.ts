// Player sprites for the arena view: a small skeleton (hips, knees, ankles,
// shoulders, elbows, hands, head) posed for running, dribbling, defending,
// shooting, jumping, celebrating or sitting, then drawn as crisp pixel shapes
// in canvas pixels — realistic proportions, era kits, skin shading, hair,
// facial hair, socks, shoes, sleeves and knee pads.

export interface Kit {
  jersey: string; trim: string; trim2: string; shorts: string;
  num?: string; edge?: string;            // the number and the line round it (without them: trim and trim2)
  word?: string;                          // the name across the chest
  pat?: 'side' | 'pin' | 'yoke' | 'hem' | 'fade';   // the cut: panels down the sides, pinstripes, contrasting shoulders, stripes at the waist, a fading hem
}
export interface Body {
  skin: string; hair: string; hairColor: string; facial: string; band: boolean; num: number; ht: number;
  build?: number; socks?: string; sockH?: number; shoe?: string; sleeve?: number; knee?: boolean; wrist?: boolean;
  tat?: number; goggles?: boolean; legSleeve?: number; // tattoos (1 one arm, 2 both), goggles, a compression sleeve on one leg (1 front, -1 back)
  // more gear that tells players apart
  bandColor?: string; ninja?: boolean;   // headband colour; tied at the back with two tails
  tights?: string;                       // full-length compression tights under the shorts
  mouthguard?: boolean;                  // hanging out of the side of his mouth
  shoeHigh?: boolean; shoe2?: string; sole?: string;   // high-tops; the accent and the sole colour
  tee?: string;                          // a T-shirt under the jersey
  tape?: string;                         // kinesiology tape on a shoulder
  neckTat?: boolean;
  tips?: string;                         // dyed or bleached hair on top
  teamSocks?: boolean;                   // socks in the team colour
  fingerTape?: boolean;
}
export type AthPose = 'fall' | 'stumble' | 'stand' | 'run' | 'shoot' | 'jump' | 'stance' | 'celebrate' | 'rest' | 'dribble' | 'sit' | 'gather' | 'layup' | 'dunk' | 'hang' | 'hook' | 'block' | 'contest' | 'pass' | 'screen' | 'boxout' | 'reb' | 'follow' | 'fade' | 'goggles' | 'flex' | 'dismay' | 'windmill' | 'tomahawk' | 'fadekick' | 'shh' | 'nightnight' | 'shimmy' | 'land' | 'bpass' | 'shootlow' | 'swipe' | 'chin' | 'triple' | 'protect' | 'shield' | 'backdown' | 'poke' | 'ready' | 'loose' | 'hips' | 'refup' | 'refgood' | 'refpoint';
export interface AthOpts {
  H: number;          // standing height in canvas pixels
  face: number;       // 1 = facing right, -1 = left
  pose: AthPose;
  ph: number;         // stride phase (radians)
  amp: number;        // stride amplitude 0..1 (speed)
  air: boolean;
  kit: Kit; body: Body;
  shorts: number;     // shorts length as a share of the thigh (short 1980s … baggy 2000s)
  font: string;
  num?: boolean;      // draw the jersey number
  view?: 'side' | 'front' | 'back'; // profile, facing the camera, or running away from it
  name?: string;      // surname on the back of the jersey
  suit?: string;      // a coach: suit of this colour (long sleeves and trousers)
  zip?: boolean;      // … or, these days, a pullover with a short zip
  ref?: boolean;      // an official: the shirt (short sleeves) over trousers of the suit's colour
  yaw?: number;       // which way he is turned, in degrees: 0 to the right, 90 toward us, 180 to the left, 270 away (then view and face follow from it)
  mir?: boolean;      // … and which hand is the 'front' one: his right (true) or his left
  hand?: number;      // dribbling hand (1 = front hand)
  headU?: number;     // head size unit (the same for everybody), defaults to H/100
  crisp?: boolean;    // hard pixel edges (cartoon pixel-art look)
  from?: AthPose;     // the pose he is coming out of
  blend?: number;     // 0 = still in `from`, 1 = fully in `pose`
  t?: number;         // time left in a timed pose (animations that unfold)
  age?: number;       // seconds he has been in this pose
  ageF?: number;      // … and how long he had been in the one before
  ju?: number;        // how far through his jump he is, 0..1 (not given: not jumping)
  gr?: number;        // seconds since his feet touched down
  hit?: number;       // how hard he came down, 0..1
  rel?: number;       // seconds until he lets the shot go (below zero: it is gone)
  db?: number;        // his dribble: 1 = the ball in his hand, 0 = on the floor
  has?: boolean;      // the ball is in his hands
  rcv?: boolean;      // a pass is on its way to him
  xo?: number;        // a crossover in progress, 0..1 (the ball goes from hand to hand)
  xk?: string;        // … how: 'cross' in front, 'btl' between the legs, 'btb' behind the back
  va?: number;        // 0..1, his own way of doing things
  sit?: number;       // how he sits: 0 leaning in, 1 back in the chair, 2 arms crossed, 3 chin in hand, 4 hands on the knees, 5 clapping, 6 hands on the head
  v?: number;         // how fast he goes, feet a second (the stride is built from it)
  mx?: number; my?: number;   // the way he moves in the picture (a unit step: to the right, toward us) – for a man who slides
  across?: number;    // how much of his way goes across the picture (0 … 1): his steps cover just that much of it
  roll?: number;      // the whole body leaning over his feet, to the right of the picture (radians): into a start, a stop or a bend
  tm?: number;        // a running clock: what goes on by itself (breathing, shifting his weight)
  look?: number;      // where his eyes are: the heading of the head (degrees, like yaw)
  headTo?: number;    // the head alone turned to the left (-1) or the right (1)
  towel?: string;     // a towel round the neck
  tilt?: number;      // extra lean from speeding up (+, into it) or putting on the brakes (−, sitting back)
  light?: boolean;    // arena light from above: the head and shoulders catch it, the legs fall into shade
}
export interface Hands { front: { x: number; y: number }; back: { x: number; y: number }; head: { x: number; y: number }; feet?: { x: number; y: number }[] }

export const shade = (hex: string, f: number) => {
  if (!hex.startsWith('#')) return hex;
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0');
  return `#${c(n >> 16)}${c((n >> 8) & 255)}${c(n & 255)}`;
};

export const lumHex = (h: string) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
/** a colour in shade (f < 1: darker, but keeping its warmth) or in the light (f > 1: toward the lamps' warm white) */
const toneMemo = new Map<string, string>();
const tone = (hex: string, f: number) => {
  if (!hex.startsWith('#')) return hex;
  const key = hex + f; let v = toneMemo.get(key); if (v) return v;
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, c = (x: number) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0');
  if (f <= 1) v = `#${c(r * Math.pow(f, 0.86))}${c(g * f)}${c(b * Math.pow(f, 1.02))}`;
  else { const t = f - 1; v = `#${c(r + (255 - r) * t)}${c(g + (240 - g) * t)}${c(b + (216 - b) * t)}`; }
  if (toneMemo.size > 4000) toneMemo.clear(); toneMemo.set(key, v); return v;
};
type Ctx = CanvasRenderingContext2D;
const R = Math.round;
function rect(ctx: Ctx, x: number, y: number, w: number, h: number, c: string) {
  ctx.fillStyle = c; w = Math.max(0.8, w); h = Math.max(0.8, h);
  if (ROUND > 0 && w > 3 && (ctx as any).roundRect) { ctx.beginPath(); (ctx as any).roundRect(x, y, w, h, Math.min(h * 0.5, w * 0.25)); ctx.fill(); } else ctx.fillRect(x, y, w, h);
}
/** a tapered limb: a quad with round ends (native paths are fast) */
function limb(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, c: string) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1e-6;
  const nx = -dy / l, ny = dx / l, r0 = w0 / 2, r1 = w1 / 2;
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.moveTo(x0 + nx * r0, y0 + ny * r0);
  ctx.lineTo(x1 + nx * r1, y1 + ny * r1);
  ctx.arc(x1, y1, r1, Math.atan2(ny, nx), Math.atan2(-ny, -nx), dx * ny - dy * nx > 0);
  ctx.lineTo(x0 - nx * r0, y0 - ny * r0);
  ctx.arc(x0, y0, r0, Math.atan2(-ny, -nx), Math.atan2(ny, nx), dx * ny - dy * nx > 0);
  ctx.fill();
}
/** A limb with volume: lit from the upper left (screen), a darker band along the far edge and a soft highlight
 *  along the near one – drawn inside the limb's own outline, so it is no thicker than a flat one. */
function vlimb(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, c: string, lit = 1) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1e-6;
  let nx = -dy / l, ny = dx / l;
  if (nx * 0.8 + ny * 0.6 < 0) { nx = -nx; ny = -ny; }          // n points away from the light
  limb(ctx, x0, y0, x1, y1, w0, w1, shade(c, 0.74));            // the shadow side
  const k = 0.16;
  limb(ctx, x0 - nx * w0 * k, y0 - ny * w0 * k, x1 - nx * w1 * k, y1 - ny * w1 * k, w0 * 0.7, w1 * 0.7, c);
  if (lit > 0) limb(ctx, x0 - nx * w0 * 0.3, y0 - ny * w0 * 0.3, x1 - nx * w1 * 0.3, y1 - ny * w1 * 0.3, w0 * 0.2, w1 * 0.2, shade(c, 1.12));
}
/** A chain of limb segments with volume (thigh–knee–calf–ankle, shoulder–elbow–wrist): every shadow first,
 *  then every lit part, then the highlight, so the joints show no seams. p = [x, y, width] at each joint. */
let FLAT = false;
/** Flat limbs (no volume shading) – for the faint floor reflections, where nobody sees it. */
export function setFlat(on: boolean) { FLAT = on; }
function vchain(ctx: Ctx, p: [number, number, number][], c: string, lit = 1) {
  if (FLAT) { for (let i = 0; i + 1 < p.length; i++) limb(ctx, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1], p[i][2], p[i + 1][2], c); return; }
  const seg = (pass: number) => {
    for (let i = 0; i + 1 < p.length; i++) {
      const [x0, y0, w0] = p[i], [x1, y1, w1] = p[i + 1];
      const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1e-6;
      let nx = -dy / l, ny = dx / l;
      if (nx * 0.8 + ny * 0.6 < 0) { nx = -nx; ny = -ny; }
      if (pass === 0) limb(ctx, x0, y0, x1, y1, w0, w1, shade(c, 0.74));
      else if (pass === 1) limb(ctx, x0 - nx * w0 * 0.16, y0 - ny * w0 * 0.16, x1 - nx * w1 * 0.16, y1 - ny * w1 * 0.16, w0 * 0.7, w1 * 0.7, c);
      else limb(ctx, x0 - nx * w0 * 0.3, y0 - ny * w0 * 0.3, x1 - nx * w1 * 0.3, y1 - ny * w1 * 0.3, w0 * 0.18, w1 * 0.18, shade(c, 1.12));
    }
  };
  seg(0); seg(1); if (lit > 0 && p[0][2] > 5) seg(2);   // (the highlight only where it can be seen)
}
/** A tapered panel with square ends (cloth: shorts legs), shaded like a limb. */
function vquad(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, c: string, lit = 1) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1e-6;
  let nx = -dy / l, ny = dx / l;
  if (nx * 0.8 + ny * 0.6 < 0) { nx = -nx; ny = -ny; }
  const q = (k0: number, k1: number, off: number, col: string) => {
    const ox0 = -nx * w0 * off, oy0 = -ny * w0 * off, ox1 = -nx * w1 * off, oy1 = -ny * w1 * off;
    poly(ctx, [[x0 + ox0 + nx * w0 * k0 / 2, y0 + oy0 + ny * w0 * k0 / 2], [x1 + ox1 + nx * w1 * k1 / 2, y1 + oy1 + ny * w1 * k1 / 2], [x1 + ox1 - nx * w1 * k1 / 2, y1 + oy1 - ny * w1 * k1 / 2], [x0 + ox0 - nx * w0 * k0 / 2, y0 + oy0 - ny * w0 * k0 / 2]], col);
  };
  q(1, 1, 0, FLAT ? c : shade(c, 0.78));
  if (!FLAT) { q(0.72, 0.72, 0.14, c); if (lit) q(0.16, 0.16, 0.32, shade(c, 1.1)); }
}
/** An arm (or any limb) as one smooth outline through its joints – no seams at the elbow – shaded inside it:
 *  a soft shadow along the side away from the light, a soft sheen along the lit side. p = [x, y, width]. */
function smoothLimb(ctx: Ctx, p: [number, number, number][], c: string, lit = 1) {
  const n = p.length, L: [number, number][] = [], Rr: [number, number][] = [], N: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = p[Math.max(0, i - 1)], b2 = p[Math.min(n - 1, i + 1)];
    const dx = b2[0] - a[0], dy = b2[1] - a[1], l = Math.hypot(dx, dy) || 1e-6;
    const nx = -dy / l, ny = dx / l; N.push([nx, ny]);
    L.push([p[i][0] + nx * p[i][2] / 2, p[i][1] + ny * p[i][2] / 2]); Rr.push([p[i][0] - nx * p[i][2] / 2, p[i][1] - ny * p[i][2] / 2]);
  }
  const path = () => {
    ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]);
    for (let i = 1; i < n - 1; i++) ctx.quadraticCurveTo(L[i][0], L[i][1], (L[i][0] + L[i + 1][0]) / 2, (L[i][1] + L[i + 1][1]) / 2);
    ctx.lineTo(L[n - 1][0], L[n - 1][1]);
    const e = p[n - 1], ang = Math.atan2(L[n - 1][1] - e[1], L[n - 1][0] - e[0]);
    ctx.arc(e[0], e[1], e[2] / 2, ang, ang + Math.PI, Math.cos(ang) * N[n - 1][0] + Math.sin(ang) * N[n - 1][1] < 0);
    for (let i = n - 2; i > 0; i--) ctx.quadraticCurveTo(Rr[i][0], Rr[i][1], (Rr[i][0] + Rr[i - 1][0]) / 2, (Rr[i][1] + Rr[i - 1][1]) / 2);
    ctx.lineTo(Rr[0][0], Rr[0][1]);
    const s0 = p[0], a0 = Math.atan2(Rr[0][1] - s0[1], Rr[0][0] - s0[0]);
    ctx.arc(s0[0], s0[1], s0[2] / 2, a0, a0 + Math.PI, Math.cos(a0) * -N[0][0] + Math.sin(a0) * -N[0][1] < 0);
    ctx.closePath();
  };
  path(); ctx.fillStyle = c; ctx.fill();
  if (FLAT) return;
  ctx.save(); path(); ctx.clip(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // shadow side / lit side, per joint (the normal flipped to point away from the light, upper left)
  const off = (k: number) => p.map((q, i) => { let [nx, ny] = N[i]; if (nx * 0.8 + ny * 0.6 < 0) { nx = -nx; ny = -ny; } return [q[0] + nx * q[2] * k, q[1] + ny * q[2] * k] as [number, number]; });
  const stroke = (pts: [number, number][], width: number, col: string, a: number) => { ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke(); };
  const wAvg = p.reduce((a, q) => a + q[2], 0) / n;
  stroke(off(0.46), wAvg * 0.74, tone(c, 0.6), 0.26);
  stroke(off(0.44), wAvg * 0.5, tone(c, 0.56), 0.34);
  stroke(off(0.46), wAvg * 0.26, tone(c, 0.5), 0.34);
  if (lit) { stroke(off(-0.16), wAvg * 0.42, tone(c, 1.12), 0.3); stroke(off(-0.22), wAvg * 0.2, tone(c, 1.24), 0.42); }
  ctx.restore();
}
/** filled polygon */
/** A filled polygon with its corners softened (cloth and bodies have no sharp corners): each corner is cut at
 *  ROUND of its edges and bridged with a curve through the old vertex. */
let ROUND = 0.24;
export function setRound(r: number) { ROUND = r; }
function poly(ctx: Ctx, pts: [number, number][], c: string) {
  ctx.fillStyle = c;
  ctx.beginPath();
  const n = pts.length;
  if (ROUND <= 0 || n < 3) pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  else for (let i = 0; i <= n; i++) {
    const [x, y] = pts[i % n], [px, py] = pts[(i - 1 + n) % n], [nx, ny] = pts[(i + 1) % n];
    const ax = x + (px - x) * ROUND, ay = y + (py - y) * ROUND, bx = x + (nx - x) * ROUND, by = y + (ny - y) * ROUND;
    if (i === 0) ctx.moveTo(bx, by); else { ctx.lineTo(ax, ay); ctx.quadraticCurveTo(x, y, bx, by); }
  }
  ctx.closePath(); ctx.fill();
}
/** ellipse, optionally only the part inside the band ya..yb, xa..xb */
function oval(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, c: string, ya = -1e9, yb = 1e9, xa = -1e9, xb = 1e9) {
  ctx.fillStyle = c;
  const clip = ya > -1e8 || yb < 1e8 || xa > -1e8 || xb < 1e8;
  if (clip) {
    ctx.save(); ctx.beginPath();
    const l = Math.max(xa, cx - rx - 1), r = Math.min(xb, cx + rx + 1), t = Math.max(ya, cy - ry - 1), b = Math.min(yb, cy + ry + 1);
    if (r <= l || b <= t) { ctx.restore(); return; }
    ctx.rect(l, t, r - l, b - t); ctx.clip();
  }
  ctx.beginPath(); ctx.ellipse(cx, cy, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2); ctx.fill();
  if (clip) ctx.restore();
}

// ------------------------------------------------------------------ how a man runs
const tab = (T: [number, number][], v: number) => { if (v <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (v <= T[i][0]) return T[i - 1][1] + (T[i][1] - T[i - 1][1]) * (v - T[i - 1][0]) / (T[i][0] - T[i - 1][0]); return T[T.length - 1][1]; };
/** feet of floor covered in a full stride (two steps) at so many feet a second: short quick steps at a walk, long ones at a sprint */
const STRIDE: [number, number][] = [[0, 2.2], [3, 3.5], [5, 4.8], [8, 6.4], [11, 8], [15, 10], [19, 11.6], [24, 13.2], [30, 14.8]];
/** … and how much of it each foot spends on the floor: a walker always has one down, a sprinter mostly neither */
const DUTY: [number, number][] = [[0, 0.64], [3, 0.62], [5, 0.56], [8, 0.43], [11, 0.365], [15, 0.3], [19, 0.258], [24, 0.226], [30, 0.2]];
export const strideOf = (v: number, k = 1) => tab(STRIDE, v) * k;
/** sliding on defence: small quick steps, feet never together */
export const slideOf = (v: number, k = 1) => (1.5 + 0.2 * Math.min(14, v)) * k;
/** a foot in a defensive slide: on its spot while he goes over it, then a quick low step ahead */
export const SLIDES = new Set(['stance', 'protect', 'shield', 'backdown']);
const slideAt = (c0: number, v: number) => { const c = ((c0 % 1) + 1) % 1, du = 0.52, S = Math.min(32, du * slideOf(v) * FTU); if (c < du) return { x: S * (0.5 - c / du), h: 0 }; const s = (c - du) / (1 - du), e = s * s * (3 - 2 * s); return { x: S * (e - 0.5), h: 3.4 * Math.sin(Math.PI * s) }; };
const FTU = 18.2;   // a foot of floor along the court, in the figure's units (for a man of average height)
/** Where a foot is in its stride (c = 0 … 1, a half = the body right over it): how far in front of the hip (x), how high the
 *  sole is off the floor (h), the tilt of the shoe (ft). On the floor it stays where it was put down – the body goes over it –
 *  then it comes off the toes, folds up under him and reaches forward for the next step. */
const footAt = (c0: number, v: number, sh: number, g = 1) => {
  const c = ((c0 % 1) + 1) % 1, LF = tab(STRIDE, v) * FTU * g, du = Math.min(tab(DUTY, v), 58 / LF), S = du * LF, run = Math.max(0, Math.min(1, (v - 5) / 9));
  const fr = 0.47 - 0.09 * run, c1 = 0.5 - du * fr, c2 = c1 + du, off = 0.62 + 0.2 * run, strike = -0.3 + 0.34 * run;   // (touching down on the heel at a walk, flat or on the ball of the foot at a run)
  const toe = (q: number) => off * Math.pow(Math.max(0, (q - 0.5) / 0.5), 1.7), slip = (f: number) => (f > 0 ? 6.2 * (1 - Math.cos(f)) + 2.8 * Math.sin(f) : 0);
  let t = c - c1; if (t < 0) t += 1;
  if (t <= du) { const q = t / du, ft = q < 0.16 ? strike * (1 - q / 0.16) : toe(q); return { x: S * (fr - q) + sh + slip(ft), h: 0, ft }; }
  const s = (t - du) / (1 - du), s2 = s * s, s3 = s2 * s, V = -S / du * (1 - du);
  const x0 = -S * (1 - fr) + sh + slip(off), x1 = S * fr + sh, m0 = V * (0.42 - 0.2 * run), m1 = V * (0.5 - 0.28 * run);
  const x = (2 * s3 - 3 * s2 + 1) * x0 + (s3 - 2 * s2 + s) * m0 + (-2 * s3 + 3 * s2) * x1 + (s3 - s2) * m1;
  const H = 4.5 + 21 * run + 6 * Math.max(0, Math.min(1, (v - 14) / 10)), h = H * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.7)), 1.15);
  const ft = s < 0.22 ? off + (0.35 + 0.25 * run) * Math.sin(Math.PI * s / 0.44) : (() => { const q = Math.min(1, (s - 0.22) / 0.55), e = q * q * (3 - 2 * q), top = off + 0.35 + 0.25 * run, up = -0.12; return q < 1 ? top + (up - top) * e : up + (strike - up) * ((s - 0.77) / 0.23); })();
  void c2; return { x, h: Math.max(0, h), ft };
};
/** two bones from the hip to the ankle: how the thigh and the knee have to be for the foot to be there (x forward, y down) */
const ikLeg = (x: number, y: number, bone: number): [number, number] => { const D = Math.max(bone * 0.35, Math.min(bone * 1.995, Math.hypot(x, y))), half = Math.acos(D / (2 * bone)); return [Math.atan2(x, y) + half, half * 2]; };
const soleOf = (f: number) => (f > 0 ? 2.8 * Math.cos(f) + 6.2 * Math.sin(f) : 2.8 * Math.cos(f) - 2.2 * Math.sin(f));
/** how far the fingers are spread: a hand in a passing lane, up in a shooter's face or waiting for the ball is open */
const OPEN: Record<string, number> = { stance: 0.9, contest: 1, block: 1, jump: 0.9, reb: 1, boxout: 0.7, ready: 0.75, deny: 0.9, dribble: 0.75, triple: 0.5, gather: 0.5, chin: 0.5, pass: 0.45, bpass: 0.4, swipe: 0.8, shoot: 0.6, follow: 0.35, layup: 0.6, dunk: 0.5, tip: 0.8, hang: 0, contestlow: 0.8, shrug: 0.9, protest: 0.9 };
const handOpen = (p: string) => OPEN[p] ?? 0.12;
/** Draws the player with feet at (X, Y) and returns where his hands and head are. */
export function drawAthlete(ctx: Ctx, X: number, Y: number, o: AthOpts): Hands {
  const u = o.H / 100;
  // how he is turned: cY across the picture (1 to the right, -1 to the left), sY toward us (1) or away (-1); w = how much we see of his front or back
  const yr = o.yaw === undefined ? 0 : o.yaw * Math.PI / 180, yawed = o.yaw !== undefined;
  const f = yawed && Math.abs(Math.cos(yr)) > 0.04 ? Math.sign(Math.cos(yr)) : o.face || 1;
  const cY = yawed ? Math.cos(yr) : (o.view ?? 'side') === 'side' ? f : 0, sY = yawed ? Math.sin(yr) : o.view === 'back' ? -1 : o.view === 'front' ? 1 : 0, w = Math.abs(sY), aC = Math.abs(cY);
  const ends = sY < 0 ? 'back' as const : 'front' as const;
  const view: 'side' | 'front' | 'back' = yawed ? (w < 0.42 ? 'side' : ends) : o.view ?? 'side';
  const side = view === 'side', part = yawed && w > 0.02 && w < 0.985;   // part: somewhere between profile and face-on
  const mir = o.mir ?? (yawed ? f > 0 : false);
  const sx = yawed && w > 0.02 ? (part ? aC : 0.3) : side ? 1 : 0.3;                 // swing seen across (profile) or foreshortened (front/back)
  const b = o.body, build = b.build ?? 0.5;
  const skin = b.skin, skinD = shade(skin, 0.8), skinDD = shade(skin, 0.66), skinL = shade(skin, 1.13);
  const k = o.kit;
  const pose = o.pose;
  // ---- skeleton
  const Lt = 24 * u, Ls = 24 * u, Lu = 16.5 * u, Lf = 15.5 * u, torso = 31 * u;
  const amp = Math.min(1, o.amp), spd = o.v ?? amp * 15;
  const ps = o.ph + (yawed && !mir ? Math.PI : 0), pb = ps + Math.PI;
  const air = o.air;
  const sm = (x: number) => { const c = x < 0 ? 0 : x > 1 ? 1 : x; return c * c * (3 - 2 * c); };
  const mx2 = (a: number, b: number, k: number) => a + (b - a) * k;
  const ju = o.ju ?? ((o.gr ?? 9) < 0.6 ? 1 : undefined), rel = o.rel, va = o.va ?? 0.3;   // (just landed: the jump is over, not half-way)
  /** joint angles for a pose (blended with the previous pose for a few frames, so nothing snaps) */
  const rigOf = (pose: AthPose, age: number) => {
    let hipY = -50 * u, lean = 0;
    let thA = 0.04, bdA = 0.06, thB = -0.04, bdB = 0.06;      // A = front leg, B = back leg
    let uA = 0.12, fA = 0.3, uB = -0.12, fB = 0.1;             // arm angles: 0 = hanging, + = forward, π = straight up
    let spreadA = 0, spreadB = 0;                               // arms out to the side (front/back views)
    let splay = 0;                                              // knees and feet apart (seen from the front/back)
    let ftA = 0, ftB = 0;                                       // the feet: 0 = flat, + = toes down
    let wA = 0, wB = 0;                                         // the wrists: + = bent back, − = snapped forward
    let up2 = 0;                                                // both feet off the floor for a moment (running)
    let lev = pose !== 'sit' && pose !== 'fall' ? 1 : 0;   // both feet on the floor (a runner's are where his stride has them)
    let slA = 0, slB = 0;                                       // a slide: how far each foot is ahead along the way he goes
    let hd = 0, tw = 0;                                         // the head's nod (− = looking up) and the shoulders' turn against the hips
    /** the legs of a man on the move: each foot stays on its spot of floor while he goes over it; `cr` = how low he runs */
    const runLegs = (cr = 0) => {
      lev = 0;
      const A = sm(spd / 1.6), run = Math.max(0, Math.min(1, (spd - 5) / 9)), sh = Math.max(-7, Math.min(9, -(o.tilt ?? 0) * 34));   // (pushing off his feet are behind him, braking out in front)
      const c = ps / (Math.PI * 2), g = Math.max(0.8, Math.min(1.5, (o.across ?? aC) / Math.max(0.3, aC))), a = footAt(c, spd, sh, g), b = footAt(c + 0.5, spd, sh, g), bob = Math.cos(4 * Math.PI * (c - 0.5));
      const hip = 49.6 - 4.6 * run - cr + (run < 0.25 ? 0.9 : -0.9 - 1.5 * run) * bob;   // at a walk he rises over the standing leg, at a run he sinks on it and is highest in flight
      const la = ikLeg(a.x, hip - a.h - soleOf(a.ft), 24), lb = ikLeg(b.x, hip - b.h - soleOf(b.ft), 24);
      thA = la[0] * A + 0.04 * (1 - A); bdA = la[1] * A + 0.06 * (1 - A); thB = lb[0] * A - 0.04 * (1 - A); bdB = lb[1] * A + 0.06 * (1 - A);
      ftA = a.ft * A; ftB = b.ft * A;
      up2 = Math.min(a.h, b.h) * A * u;
      lean = 0.05 * amp + 0.13 * amp * amp;
      tw = 0.9 * amp * Math.sin(ps); hd = -lean * 0.45;
    };
    /** in the air: the push off the toes, the legs trailing loose, then reaching for the floor */
    const airLegs = (a1: number, b1: number, a2: number, b2: number) => {
      const j = ju ?? 0.45, off = 1 - sm(j / 0.2), dn = sm((j - 0.62) / 0.3);
      const k = Math.max(off, dn * 0.8);
      thA = mx2(a1, 0.05, k); bdA = mx2(b1, 0.1, k); thB = mx2(a2, -0.04, k); bdB = mx2(b2, 0.08, k);
      ftA = mx2(0.75, 0.12, dn) + 0.25 * off; ftB = mx2(0.9, 0.2, dn) + 0.15 * off;
    };
    /** a crossover: he drops into it, the shoulders swing over, one hand throws the ball across and the other is down there to meet it */
    const crossing = () => {
      if (o.xo === undefined) return;
      const k = Math.sin(Math.PI * Math.min(1, Math.max(0, o.xo))), q = o.xo;
      thA += 0.2 * k; bdA += 0.42 * k; thB -= 0.12 * k; bdB += 0.3 * k; splay += 0.3 * k; lean += (o.xk === 'btb' ? -0.06 : 0.12) * k; tw += 1.6 * Math.cos(Math.PI * q) * k; hd -= 0.1 * k;
      const lowA = o.xk === 'btb' ? -0.5 : 0.75, lowB = o.xk === 'btb' ? -0.7 : 0.6;
      uA = mx2(uA, o.xk === 'btb' ? -0.55 : 0.35, k); fA = mx2(fA, lowA, k); uB = mx2(uB, o.xk === 'btb' ? -0.6 : 0.25, k); fB = mx2(fB, lowB, k); spreadB *= 1 - 0.6 * k; wA = mx2(wA, 0.1, k);
    };
    /** low and guarded, on the move: short steps, the feet never cross */
    /** both soles on the boards: the shorter leg reaches down for it, and comes up on its toes when it is too far back */
    const plant = () => {
      const X2 = [Math.sin(thA) * 24 + Math.sin(thA - bdA) * 24, Math.sin(thB) * 24 + Math.sin(thB - bdB) * 24], Y2 = [Math.cos(thA) * 24 + Math.cos(thA - bdA) * 24, Math.cos(thB) * 24 + Math.cos(thB - bdB) * 24], F2 = [ftA, ftB];
      const most = (i: number) => Math.sqrt(Math.max(0, 47.7 * 47.7 - X2[i] * X2[i])), y = Math.min(Math.max(Y2[0] + soleOf(ftA), Y2[1] + soleOf(ftB)), most(0) + soleOf(Math.max(ftA, 0.7)), most(1) + soleOf(Math.max(ftB, 0.7)));
      for (const i of [0, 1]) { let ft = F2[i]; for (let n = 0; n < 7 && y - soleOf(ft) > most(i); n++) ft = Math.max(ft, 0) + 0.12; const [th, bd] = ikLeg(X2[i], y - soleOf(ft), 24); if (i) { thB = th; bdB = bd; ftB = ft; } else { thA = th; bdA = bd; ftA = ft; } }
    };
    const shuffle = () => {
      if (spd < 1) return;
      const k = sm((spd - 1) / 1.5), mx = o.mx ?? f, my = o.my ?? 0, mf = mx * cY + my * sY, c = ps / (Math.PI * 2), a = slideAt(c, spd), b = slideAt(c + 0.42, spd);
      plant(); lev = 0;
      const go = (th: number, bd: number, q: { x: number; h: number }): [number, number] => { const x = Math.sin(th) * 24 + Math.sin(th - bd) * 24, y = Math.cos(th) * 24 + Math.cos(th - bd) * 24; return ikLeg(x + mf * q.x * k, y - q.h * k, 24); };
      [thA, bdA] = go(thA, bdA, a); [thB, bdB] = go(thB, bdB, b);
      slA = a.x * k; slB = b.x * k; up2 = Math.min(a.h, b.h) * k * u;
    };
    switch (pose) {
      case 'run': {
        runLegs();
        // arms bent near ninety degrees, swinging from the shoulder against the legs: the hand comes up to the chest
        // in front (the elbow closes) and back past the hip behind (it opens)
        const as = 0.3 + 0.7 * amp;
        const eb = 0.28 + 1.15 * sm((spd - 3.5) / 8), fw = 0.55 * sm((spd - 4) / 9);   // (at a walk they hang nearly straight)
        uA = -0.62 * as * Math.sin(ps) - 0.05; fA = uA + eb + fw * Math.max(0, -Math.sin(ps));
        uB = -0.62 * as * Math.sin(pb) - 0.05; fB = uB + eb + fw * Math.max(0, -Math.sin(pb));
        break;
      }
      case 'dribble': {
        if (amp > 0.1) { runLegs(2.5 + 2.5 * amp); lean = 0.16 + 0.12 * amp; hd = -0.14; }   // on the move: lower, chest over the ball
        else { thA = 0.24; bdA = 0.55; thB = -0.15; bdB = 0.4; hipY += 3 * u; lean = 0.14; hd = -0.08; }
        // the hand meets the ball at the top of the bounce, gives with it, and pushes it down from the elbow and the wrist;
        // the off arm is bent up as a bar
        { const t = o.db ?? 0.5 + 0.5 * Math.sin(ps * 2), up = sm((t - 0.62) / 0.38);
          uA = 0.12 + 0.1 * amp - 0.1 * up; fA = 0.62 + 0.75 * up; wA = 0.55 - 0.45 * (1 - up); tw = tw * 0.5 + 0.5 * (1 - up); }
        uB = 0.62 + 0.15 * amp; fB = 1.75; spreadB = 0.5; crossing();
        break;
      }
      case 'stand':
        hipY += 0.5 * u * (1 + Math.sin(ps)); // breathing
        uA = 0.12 + 0.03 * Math.sin(ps); uB = -0.12 - 0.03 * Math.sin(ps); fA = uA + 0.22; fB = uB + 0.18;   // arms loose, a little bend at the elbow
        splay = 0.07; spreadA = 0.1; spreadB = 0.1; thA = 0.05; bdA = 0.1; thB = -0.03; bdB = 0.08;   // feet under the shoulders, knees unlocked
        break;
      case 'stance':
        hipY += 11 * u; lean = 0.34 + 0.015 * Math.sin(age * 5);
        // a defensive slide: low, both knees bent over the toes, the feet push apart and come back together
        thA = 0.72; bdA = 1.05; thB = 0.42; bdB = 0.86; shuffle();   // sitting down in it: both knees out over the toes, shins slanted back
        hd = -0.2;
        // active hands, elbows bent: the front one up at shoulder height in the passing lane, the other low by the
        // hip to swipe at the dribble – and they never stop moving
        { const hw = Math.sin(age * 6.1), hw2 = Math.sin(age * 4.7 + 1.3);
          uA = 0.62 + 0.1 * hw; fA = 2.25 + 0.18 * hw2; uB = 0.38 + 0.06 * hw2; fB = 1.25 + 0.12 * hw; spreadA = 0.6; spreadB = 0.75; splay = 0.42; }
        break;
      case 'shoot': {
        if (air) airLegs(0.12, 0.3, 0.02, 0.4); else { thA = 0.12; bdA = 0.18; thB = 0.02; bdB = 0.16; ftA = ftB = 0.35; } splay = 0.1;
        // the set point: the elbow under the ball, the wrist cocked, the guide hand on its side; then the arm goes straight up
        // through the ball and the wrist snaps
        const e = rel === undefined ? 0.4 : sm(1 - (rel - 0.01) / 0.15);
        uA = mx2(Math.PI - 0.98, Math.PI - 0.46, e); fA = mx2(Math.PI + 0.16, Math.PI - 0.16, e); wA = mx2(0.85, -0.25, e); spreadA = -0.42;   // (seen from the front: the ball over his forehead)
        uB = mx2(Math.PI - 1.25, Math.PI - 1.0, e); fB = mx2(Math.PI - 0.1, Math.PI - 0.38, e); wB = 0.3; spreadB = 0.2;
        lean = -0.04; hd = -0.24;
        break;
      }
      case 'jump':
        if (air) airLegs(0.2, 0.6, -0.1, 0.5); else { thA = 0.2; bdA = 0.6; thB = -0.1; bdB = 0.5; }
        uA = Math.PI - 0.2; fA = Math.PI - 0.1; uB = Math.PI - 0.45; fB = Math.PI - 0.2; hd = -0.25;
        break;
      case 'celebrate': {
        thA = 0.15; bdA = 0.2; thB = -0.1; bdB = 0.1; if (amp > 0.25 && !air) runLegs();
        const pu = 0.28 * Math.sin(age * 8.5);   // the arms pump
        uA = Math.PI - 0.55 + pu * 0.5; fA = Math.PI - 0.15 - pu; uB = -(Math.PI - 0.55) - pu * 0.5; fB = -(Math.PI - 0.15) + pu; spreadA = 0.5; spreadB = 0.5; hd = -0.15;
        break;
      }
      case 'goggles': // three fingers up, the other hand an eye-goggle
        thA = 0.15; bdA = 0.2; thB = -0.1; bdB = 0.1; if (amp > 0.25 && !air) runLegs();
        uA = Math.PI - 0.25; fA = Math.PI - 0.05; spreadA = 0.4;
        uB = 2.1; fB = 3.9; spreadB = 0.2;
        break;
      case 'flex': { // and-one: both arms bent, fists up
        thA = 0.3; bdA = 0.35; thB = -0.25; bdB = 0.3; hipY += 2 * u; if (amp > 0.25 && !air) runLegs();
        const sq = sm(age / 0.16) - 0.12 * Math.sin(Math.max(0, age - 0.16) * 14) * Math.exp(-Math.max(0, age - 0.16) * 4);   // pulled in hard, then held shaking
        uA = 1.05 + 0.5 * sq; fA = Math.PI - 0.95 + 0.8 * sq; uB = -uA; fB = -fA; spreadA = 0.9; spreadB = 0.9; hd = 0.1; lean = 0.08;
        break;
      }
      case 'dismay': // hands on the head after a big miss
        thA = 0.05; bdA = 0.1; thB = -0.05; bdB = 0.1; lean = -0.05;
        uA = 2.45; fA = 4.0; uB = -2.45; fB = -4.0; spreadA = 0.7; spreadB = 0.7;
        break;
      case 'rest':
        hipY += 5 * u; lean = 0.62;
        thA = 0.25; bdA = 0.55; thB = -0.1; bdB = 0.35;
        uA = 0.55; fA = 0.2; uB = 0.35; fB = 0.15;
        break;
      case 'gather': { // the dip before the jump: the knees and hips load, the ball comes up from the hip to the chin
        const a = pose === o.pose && o.t ? Math.min(1, age / Math.max(0.12, age + o.t - 0.12)) : age / 0.42, dip = a < 0.62 ? sm(a / 0.62) : 1 - 0.75 * sm((a - 0.62) / 0.4), up = sm((a - 0.35) / 0.65);
        hipY += 6 * u; lean = 0.08 + 0.12 * dip; hd = -0.12 - 0.1 * up;
        thA = 0.24 + 0.36 * dip; bdA = 0.42 + 0.72 * dip; thB = 0.1 + 0.3 * dip; bdB = 0.36 + 0.68 * dip; splay = 0.12;
        if (amp > 0.3 && !air) { runLegs(); hipY += 3 * u; lean = 0.16; }   // the two steps into it
        uA = 0.3 + 0.55 * up; fA = 1.35 + 1.0 * up; uB = 0.25 + 0.45 * up; fB = 1.25 + 0.95 * up; wA = 0.5 * up; wB = 0.25;
        break;
      }
      case 'follow': { // the follow-through: the arm stays up, the wrist hangs over the rim, and only then comes down
        if (air) airLegs(0.14, 0.26, 0.03, 0.34); else { thA = 0.14; bdA = 0.24; thB = 0.02; bdB = 0.2; } splay = 0.1;
        const dn = sm((age - 0.55) / 0.4);
        uA = mx2(Math.PI - 0.5, 0.75, dn); fA = mx2(Math.PI - 0.42, 1.65, dn); wA = mx2(-1.35, -0.4, dn);
        uB = mx2(Math.PI - 1.15, 0.62, sm(age / 0.5)); fB = mx2(Math.PI - 0.7, 1.55, sm(age / 0.5)); spreadA = -0.3; spreadB = 0.3; hd = -0.24 * (1 - dn);
        break;
      }
      case 'fade': { // fadeaway: leaning back, arms high
        if (air) airLegs(0.38, 0.55, 0.22, 0.75); else { thA = 0.2; bdA = 0.3; thB = 0.1; bdB = 0.3; }
        const e = rel === undefined ? 0.6 : sm(1 - (rel - 0.01) / 0.15); lean = -0.3; hd = 0.02;
        uA = mx2(Math.PI - 0.7, Math.PI - 0.2, e); fA = mx2(Math.PI + 0.35, Math.PI + 0.02, e); wA = mx2(0.8, -0.8, e); uB = Math.PI - 0.75; fB = Math.PI - 0.2; wB = 0.2;
        break;
      }
      case 'layup': { // off one foot: the knee drives up, the arm stretches to the glass; coming down both legs reach for the floor
        const j = ju ?? 0.45, kn = sm(j / 0.22) * (1 - sm((j - 0.5) / 0.4)), ex = rel === undefined ? sm((j - 0.05) / 0.35) : sm(1 - (rel - 0.02) / 0.3), dn = rel !== undefined && rel < 0 ? sm((-rel - 0.18) / 0.35) : 0;
        thA = 0.15 + 1.15 * kn; bdA = 0.25 + 1.4 * kn; thB = mx2(-0.1, -0.34, kn); bdB = 0.14 + 0.25 * kn; ftA = 0.35 + 0.3 * kn; ftB = 0.2 + 0.7 * kn; lean = -0.05 + 0.06 * (1 - kn); hd = -0.3;
        uA = mx2(mx2(1.0, Math.PI - 0.26, ex), 1.6, dn); fA = mx2(mx2(2.35, Math.PI - 0.06, ex), 1.9, dn); wA = mx2(mx2(0.5, -0.1, ex), -0.9, rel !== undefined ? sm(-rel / 0.1) : 0);
        uB = 0.95; fB = 2.15; spreadB = 0.35;   // the off arm bent up, shielding the ball
        break;
      }
      case 'dunk': { // the ball ripped up from the hip, cocked behind the head with the back arched, and thrown down through the rim
        const r1 = rel ?? 0.12, ck = sm((0.5 - r1) / 0.24), sl = sm((0.09 - r1) / 0.1), one = va > 0.42;
        thA = mx2(0.35, 0.85, ck) - 0.45 * sl; bdA = mx2(0.7, 1.6, ck) - 0.65 * sl; thB = mx2(-0.1, 0.12, ck) - 0.25 * sl; bdB = mx2(0.5, 1.45, ck) - 0.4 * sl; ftA = 0.8; ftB = 1.0;
        lean = mx2(0.05, -0.2, ck) + 0.34 * sl; hd = -0.28 + 0.4 * sl;
        uA = mx2(mx2(1.0, Math.PI - 0.02, ck), Math.PI - 0.5, sl); fA = mx2(mx2(2.2, Math.PI + 1.0, ck), Math.PI - 0.85, sl); wA = mx2(0.3, -0.7, sl);
        if (one) { uB = mx2(0.9, 1.25, ck) - 0.7 * sl; fB = mx2(1.7, 1.75, ck) - 0.7 * sl; spreadB = 0.7; }
        else { uB = mx2(mx2(0.9, Math.PI - 0.18, ck), Math.PI - 0.62, sl); fB = mx2(mx2(2.1, Math.PI + 0.85, ck), Math.PI - 0.95, sl); wB = wA; }
        break;
      }
      case 'windmill': { // the ball sweeps in a full circle on the way up: down, back, over the top and through
        const w = Math.max(0, Math.min(1, 1 - (o.t ?? 0) / 1.05));
        thA = 0.85 - 0.5 * sm((w - 0.7) / 0.3); bdA = 1.5 - 0.6 * sm((w - 0.7) / 0.3); thB = 0.15 - 0.3 * w; bdB = 1.35 - 0.3 * w; ftA = 0.8; ftB = 1; lean = -0.16 + 0.3 * sm((w - 0.72) / 0.28); hd = -0.25;
        uA = 0.45 - w * 4.1; fA = uA - 0.12; uB = Math.PI - 0.5; fB = Math.PI - 0.3;
        break;
      }
      case 'tomahawk': { // cocked far behind the head, then hammered down through the rim
        const w = Math.max(0, Math.min(1, 1 - (o.t ?? 0) / 1.05));
        const hm = sm((w - 0.55) / 0.35);
        thA = 0.9 - 0.5 * hm; bdA = 1.55 - 0.6 * hm; thB = 0.1 - 0.3 * hm; bdB = 1.35 - 0.35 * hm; ftA = 0.8; ftB = 1; lean = -0.26 + 0.42 * hm; hd = -0.25 + 0.3 * hm; wA = 0.3 - 1.0 * hm;
        uA = w < 0.55 ? Math.PI + 0.8 : Math.PI + 0.8 - (w - 0.55) / 0.45 * 1.25; fA = uA + 0.45 * (w < 0.55 ? 1 : 1 - (w - 0.55) / 0.45);
        uB = 0.9; fB = 1.35;
        break;
      }
      case 'fadekick': // the one-legged fadeaway: leaning back, the front knee kicked out
        { const j = ju ?? 0.45, kk = sm(j / 0.3) * (1 - 0.7 * sm((j - 0.7) / 0.3)), e = rel === undefined ? 0.6 : sm(1 - (rel - 0.01) / 0.15);
          thA = 0.2 + 0.95 * kk; bdA = 0.35 + 0.35 * Math.sin(Math.min(1, j / 0.35) * Math.PI) - 0.1 * kk; thB = 0.12; bdB = 0.2 + 0.4 * kk; ftA = 0.3; ftB = 0.8; lean = -0.38; hd = 0.08;
          uA = mx2(Math.PI - 0.65, Math.PI - 0.14, e); fA = mx2(Math.PI + 0.35, Math.PI + 0.04, e); wA = mx2(0.8, -0.8, e); uB = Math.PI - 0.6; fB = Math.PI - 0.25; }
        break;
      case 'shh': // a finger to the lips for the crowd
        thA = 0.1; bdA = 0.15; thB = -0.08; bdB = 0.1; if (amp > 0.25 && !air) runLegs(); lean = -0.06;
        uA = 0.55; fA = Math.PI + 0.25; uB = -0.08; fB = 0.08;
        break;
      case 'nightnight': // hands together by the tilted head: put them to sleep
        thA = 0.1; bdA = 0.2; thB = -0.06; bdB = 0.12; if (amp > 0.25 && !air) runLegs(); lean = -0.1;
        uA = 2.25; fA = 3.85; uB = 2.05; fB = 3.7; spreadA = 0.3; spreadB = 0.3;
        break;
      case 'shimmy': // shoulders shaking, arms out
        thA = 0.2; bdA = 0.4; thB = -0.15; bdB = 0.35; hipY += 3 * u; lean = 0.1 * Math.sin(ps * 2.2);
        uA = 1.25 + 0.3 * Math.sin(ps * 2.2); fA = 2.35; uB = -1.25 + 0.3 * Math.sin(ps * 2.2); fB = -2.35; spreadA = 0.95; spreadB = 0.95;
        break;
      case 'shootlow': // a poor shooter's push: the ball from in front of his face, elbows out, barely leaving the floor
        if (air) airLegs(0.12, 0.32, -0.04, 0.38); else { thA = 0.14; bdA = 0.3; thB = -0.06; bdB = 0.25; } hipY += 2 * u; hd = -0.2;
        { const e = rel === undefined ? 0.3 : sm(1 - rel / 0.18); uA = 1.35 + 0.75 * e; fA = 2.7 + 0.1 * e; uB = 1.2 + 0.75 * e; fB = 2.55 + 0.1 * e; wA = 0.4 - 1.0 * e; wB = 0.3 - 0.8 * e; } spreadA = 0.85; spreadB = 0.85;
        lean = 0.02;
        break;
      case 'swipe': // a lunge with a low reach at the ball
        hipY += 9 * u; lean = 0.5;
        thA = 0.85; bdA = 1.25; thB = -0.35; bdB = 0.35;
        { const g = Math.sin(Math.PI * Math.min(1, age / 0.34)); uA = 0.6 + 0.75 * g; fA = 1.1 + 0.4 * g; wA = 0.5 - 0.9 * g; } uB = -0.4; fB = -0.2; spreadA = 0.5; ftB = 0.5; hd = -0.25;
        break;
      case 'chin': // the rebound chinned: ball under the chin, elbows out, knees bent
        hipY += 5 * u; lean = 0.08; splay = 0.3;
        thA = 0.3; bdA = 0.6; thB = -0.2; bdB = 0.45;
        uA = 0.75; fA = 2.75; uB = 0.6; fB = 2.6; spreadA = 0.3; spreadB = 0.3; tw = 0.7 * Math.sin(age * 5); hd = 0.04;   // (swinging the elbows a little to clear some room)
        break;
      case 'triple': { // the triple threat: low, the ball in both hands at the hip, eyes up; now and then a jab with the front foot
        const v = o.va ?? 0.5, j = sm((Math.sin(age * (3.2 + v) + v * 6) - 0.45) / 0.4) * Math.min(1, age / 0.35), w = Math.sin(age * 2.6 + v * 6);
        lean = 0.17 + 0.09 * j; hd = -0.12; splay = 0.32;
        thA = 0.36 + 0.3 * j; bdA = 0.72 - 0.14 * j; thB = -0.2 - 0.05 * j; bdB = 0.5 + 0.12 * j; ftB = 0.15 * j; tw = 0.5 * w;
        uA = -0.72 + 0.22 * w + 0.5 * j; fA = 0.95 + 0.25 * w + 0.35 * j; uB = -0.35 + 0.22 * w + 0.5 * j; fB = 0.95 + 0.25 * w + 0.35 * j; spreadA = 0.12; spreadB = 0.12; wA = 0.3; wB = 0.3;
        break;
      }
      case 'protect': // dribbling low under pressure, the off arm out as a bar between the ball and his man
        hipY += 6 * u + 0.6 * u * Math.sin(ps * 2); lean = 0.24;
        thA = 0.32; bdA = 0.62; thB = -0.2; bdB = 0.45; shuffle();
        { const up = o.db !== undefined ? sm((o.db - 0.62) / 0.38) : 0.5; uA = 0.3 - 0.12 * up; fA = 0.5 + 0.55 * up; wA = 0.1 + 0.4 * up; lean += 0.05 * (1 - up); }
        uB = 0.95; fB = 1.75; spreadB = 0.6; crossing();   // the off arm bent, a forearm bar
        break;
      case 'shield': // his man right in front of him: the ball on the far hip, a forearm between it and him
        lean = 0.1 + 0.05 * Math.sin(age * 3.1); hd = -0.1; tw = -0.5;
        thA = 0.46 + 0.05 * Math.sin(age * 3.1); bdA = 0.84; thB = -0.26 + 0.05 * Math.sin(age * 3.1); bdB = 0.56; ftB = 0.2; shuffle();
        { const up = o.db !== undefined ? sm((o.db - 0.62) / 0.38) : 0.5; uA = -0.74 - 0.14 * up; fA = -0.4 + 0.42 * up; wA = 0.35 * up; }
        uB = 0.85 + 0.06 * Math.sin(age * 4.3); fB = 1.85; spreadA = 0.5; spreadB = 0.7; splay = 0.35; crossing();
        break;
      case 'backdown': // backing his man down: low, wide, leaning back into him, the ball on the far side
        hipY += 7 * u; lean = -0.22 + 0.06 * Math.sin(ps * 2); splay = 0.35;
        thA = 0.35; bdA = 0.7; thB = -0.35; bdB = 0.55; shuffle();
        uA = 0.45; fA = 0.75; uB = -0.85; fB = -0.55; spreadB = 0.7;
        break;
      case 'poke': // a quick reach at the ball from his stance
        hipY += 11 * u; lean = 0.42;
        thA = 0.72; bdA = 1.22; thB = 0.02; bdB = 0.72;
        { const g = Math.sin(Math.PI * Math.min(1, age / 0.26)); uA = 0.75 + 0.7 * g; fA = 1.75 - 0.2 * g; wA = 0.4 - 0.9 * g; } uB = 0.5; fB = 0.9; spreadA = 0.7; spreadB = 0.7; splay = 0.42; hd = -0.2;
        break;
      case 'ready': // off the ball, shot-ready: knees soft, hands up at the chest for the catch
        hipY += 3.5 * u + 0.4 * u * Math.sin(ps); lean = 0.1;
        thA = 0.2; bdA = 0.42; thB = -0.12; bdB = 0.32; splay = 0.18;
        uA = 0.42; fA = 2.05; uB = 0.36; fB = 1.9; spreadA = 0.3; spreadB = 0.3;   // elbows in, palms out for the catch
        break;
      case 'loose': // off the ball while the play is on somewhere else: on his toes, the weight going from one foot to the other, hands low and open
        { const w = Math.sin(ps * 0.62), w2 = Math.sin(ps * 0.9 + 1), low = va < 0.4 ? 1 : 0;   // (some let their arms hang, others keep them up)
          hipY += 4.6 * u + 0.5 * u * Math.sin(ps); lean = 0.12 + 0.045 * w; tw = 0.5 * w2; hd = -0.06 - 0.05 * w;
          thA = 0.3 + 0.13 * w; bdA = 0.52 + 0.2 * w; thB = -0.06 + 0.12 * w; bdB = 0.42 - 0.16 * w; ftB = 0.25 * Math.max(0, w); splay = 0.2;
          uA = (low ? 0.02 : 0.1) + 0.09 * w2; fA = (low ? 0.5 : 1.0) + 0.16 * w; uB = -0.06 - 0.07 * w; fB = (low ? 0.4 : 0.85) + 0.16 * w2; spreadA = 0.34; spreadB = 0.34; }
        break;
      case 'hips': // a dead ball: hands on his hips, catching his breath
        hipY += 0.5 * u * (1 + Math.sin(ps)); lean = -0.03;
        thA = 0.06; bdA = 0.1; thB = -0.06; bdB = 0.1; splay = 0.1;
        uA = -0.45; fA = 0.75; uB = -0.45; fB = 0.75; spreadA = 0.8; spreadB = 0.8;
        break;
      case 'refup': // an official's arm straight up: a three is in the air, a foul, a violation
        hipY += 0.5 * u; thA = 0.05; bdA = 0.1; thB = -0.03; bdB = 0.08; splay = 0.09; if (amp > 0.25) runLegs();
        uA = Math.PI - 0.12; fA = Math.PI - 0.02; spreadA = 0.12; uB = -0.1; fB = 0.15; spreadB = 0.12;
        break;
      case 'refgood': // both arms up: it counts three
        hipY += 0.5 * u; thA = 0.05; bdA = 0.1; thB = -0.03; bdB = 0.08; splay = 0.09; if (amp > 0.25) runLegs();
        uA = Math.PI - 0.22; fA = Math.PI - 0.04; spreadA = 0.3; uB = Math.PI - 0.42; fB = Math.PI - 0.12; spreadB = 0.3;
        break;
      case 'refpoint': // that way: the arm straight out, the whistle in the other hand
        hipY += 0.5 * u; thA = 0.16; bdA = 0.1; thB = -0.14; bdB = 0.12; splay = 0.09; if (amp > 0.25) runLegs();
        uA = 1.5; fA = 1.56; spreadA = 1.3; uB = 0.7; fB = 2.5; spreadB = 0.3;
        break;
      case 'land': // coming down: arms out for balance (the knees and hips soak it up, see below)
        lean = 0.12; hd = -0.06;
        thA = 0.3; bdA = 0.6; thB = -0.04; bdB = 0.44;
        uA = 0.55; fA = 0.95; uB = 0.35; fB = 0.7; spreadA = 0.55; spreadB = 0.55; splay = 0.25;
        break;
      case 'bpass': // the ball whipped around his back to the man beside him
        thA = 0.3; bdA = 0.45; thB = -0.25; bdB = 0.3; lean = 0.1;
        uA = 0.35; fA = 0.75; uB = -1.05; fB = -0.35; spreadB = 0.4;
        break;
      case 'hang': { // hanging on the rim: the body swings under it
        const sw = Math.sin(age * 6.2 + 0.4) * Math.exp(-age * 1.1);
        thA = 0.28 + 0.5 * sw; bdA = 0.55 + 0.25 * sw; thB = 0.08 + 0.42 * sw; bdB = 0.7 - 0.2 * sw; lean = 0.04 - 0.16 * sw; ftA = 0.8; ftB = 1;
        uA = Math.PI - 0.15; fA = Math.PI - 0.05; uB = Math.PI - 0.25; fB = Math.PI - 0.1; hd = -0.1;
        break;
      }
      case 'hook': { // sweeping hook: the arm swings up from the hip over the head, the other shielding
        const e = rel === undefined ? 0.7 : sm(1 - rel / 0.4), kn = sm((ju ?? 0.4) / 0.25) * (1 - sm(((ju ?? 0.4) - 0.55) / 0.35));
        thA = 0.2 + 0.75 * kn; bdA = 0.3 + 0.95 * kn; thB = -0.15; bdB = 0.2 + 0.15 * kn; ftA = 0.5; ftB = 0.3 + 0.5 * kn; lean = -0.16; hd = -0.25;
        uA = mx2(0.9, Math.PI - 0.42, e); fA = mx2(1.2, Math.PI - 0.2, e); wA = mx2(0.5, -0.8, rel !== undefined ? sm((0.05 - rel) / 0.1) : 0.4); uB = 1.3; fB = 2.3; spreadB = 0.75;   // the off arm an elbow-out bar
        break;
      }
      case 'block': case 'reb': {
        if (air) airLegs(0.28, 0.75, -0.04, 0.62); else { thA = 0.25; bdA = 0.6; thB = -0.05; bdB = 0.5; }
        const j = ju ?? 0.5, up = sm(j / 0.28); hd = -0.32;
        if (pose === 'reb') { // both hands go up for it; once he has it he rips it down to his chin
          const got = o.has ? sm((j - 0.42) / 0.3) : 0;
          uA = mx2(mx2(1.3, Math.PI - 0.12, up), 0.8, got); fA = mx2(mx2(2.2, Math.PI - 0.04, up), 2.75, got); uB = mx2(mx2(1.15, Math.PI - 0.3, up), 0.65, got); fB = mx2(mx2(2.1, Math.PI - 0.15, up), 2.6, got); wA = wB = 0.25 * (1 - got); hd *= 1 - got * 0.8; spreadA = spreadB = 0.3 * got;
        } else { // one long arm, and the swat through the ball
          const sw = sm((j - 0.4) / 0.14);
          uA = mx2(mx2(1.2, Math.PI + 0.12, up), Math.PI - 0.5, sw); fA = mx2(mx2(2.0, Math.PI + 0.3, up), Math.PI - 0.8, sw); wA = mx2(0.4, -0.9, sw); uB = 0.6; fB = 1.1; spreadB = 0.4;
        }
        break;
      }
      case 'contest': // a hand up in the shooter's face (on a closeout he is still running at him)
        hipY += 4 * u; lean = 0.08;
        thA = 0.3; bdA = 0.55; thB = -0.3; bdB = 0.3;
        if (amp > 0.3 && !air) { runLegs(); lean = 0.05; }
        if (air) airLegs(0.18, 0.5, -0.06, 0.6);
        uA = Math.PI - 0.15 + 0.1 * Math.sin(age * 9); fA = Math.PI - 0.08 + 0.16 * Math.sin(age * 9); wA = 0.2; uB = -0.6; fB = -0.9; spreadB = 0.8; hd = -0.2;
        break;
      case 'pass': { // the ball pushed out from the chest, the wrists turning over behind it (on the move the legs keep running)
        thA = 0.3; bdA = 0.45; thB = -0.25; bdB = 0.3; lean = 0.14; ftB = 0.4;
        if (amp > 0.3 && !air) runLegs();
        if (o.rcv) { // … or reaching for one that is on its way: elbows soft, palms to the ball
          const w = 0.05 * Math.sin(age * 7); thA = 0.24; bdA = 0.42; thB = -0.14; bdB = 0.34; ftB = 0; if (amp > 0.3 && !air) runLegs();
          uA = 1.02 + w; fA = 1.82 - w; wA = 0.55; uB = 0.88 - w; fB = 1.7 + w; wB = 0.55; lean = 0.1;
          break;
        }
        const th2 = sm((age + 0.03) / 0.1), bk2 = sm((age - 0.3) / 0.25);
        uA = mx2(mx2(0.75, 1.5, th2), 0.7, bk2); fA = mx2(mx2(2.2, 1.6, th2), 1.4, bk2); uB = mx2(mx2(0.65, 1.38, th2), 0.55, bk2); fB = mx2(mx2(2.1, 1.5, th2), 1.3, bk2); wA = wB = mx2(0.5, -0.55, th2) * (1 - bk2);
        break;
      }
      case 'screen': // feet set wide, arms crossed in front
        thA = 0.32; bdA = 0.5; thB = -0.24; bdB = 0.42; lean = 0.03; hd = 0.03;
        uA = side ? 0.3 : 0.42; fA = side ? 2.45 : 1.7; uB = side ? 0.5 : 0.34; fB = side ? 2.3 : 1.9; splay = 0.46;   // braced: wide base, the arms in tight across the body
        break;
      case 'fall': // on the floor after taking the charge: sitting back, legs out, hands behind him
        hipY = -9 * u; lean = -0.75;
        thA = 1.45; bdA = 0.25; thB = 1.3; bdB = 0.45;
        uA = -0.9; fA = -0.5; uB = -1.1; fB = -0.7;
        break;
      case 'stumble': { // knocked off balance: rocked back, a hand thrown out, a step to catch himself (a hard hit more than a brush with a screen)
        const T = age + (o.t ?? 0.2), hard = sm((T - 0.3) / 0.25) * 0.65 + 0.35, k = Math.min(1, age / 0.09) * (1 - 0.7 * sm((age / Math.max(0.2, T) - 0.35) / 0.65));
        hipY += 4 * u; lean = 0.08 - 0.42 * hard * k; hd = 0.15 * hard * k;
        thA = 0.25 + 0.35 * k; bdA = 0.5 + 0.1 * k; thB = -0.12 - 0.3 * hard * k; bdB = 0.4; ftA = -0.35 * hard * k; ftB = 0.4 * k;
        uA = 0.5 + 1.1 * hard * k; fA = 1.1 + 0.9 * hard * k; uB = -0.3 - 1.0 * hard * k; fB = -0.1 - 1.4 * hard * k; spreadA = 0.3 + 0.9 * hard * k; spreadB = 0.3 + 0.9 * hard * k; splay = 0.25;
        break;
      }
      case 'boxout': // low, wide, arms out, backside into the man
        hipY += 8 * u; lean = 0.2;
        thA = 0.55; bdA = 0.9; thB = -0.55; bdB = 0.4;
        uA = 1.15; fA = 2.55; uB = -1.15; fB = -2.55; spreadA = 1.25; spreadB = 1.25; splay = 0.4;   // elbows wide, forearms up: the 'chicken wings'
        break;
      case 'sit':
        hipY = -22 * u; lean = -0.05;
        thA = Math.PI / 2 - 0.08; bdA = Math.PI / 2 - 0.05; thB = Math.PI / 2 - 0.12; bdB = Math.PI / 2 - 0.1;
        uA = 0.35; fA = 1.3; uB = 0.25; fB = 1.2;
        if (o.sit !== undefined) { lean = [0.62, -0.05, 0, 0.5, 0.12, 0.2, 0.3][o.sit] ?? 0; splay = [0.5, 0.42, 0.3, 0.46, 0.36, 0.4, 0.44][o.sit] ?? 0.3; }
        break;
    }
    if (lev && !air) plant();
    if (!splay && !air) splay = pose === 'protect' || pose === 'swipe' ? 0.28 : pose === 'rest' || pose === 'flex' ? 0.2 : pose === 'contest' || pose === 'pass' || pose === 'bpass' ? 0.14 : 0;   // (feet under the shoulders, or wider)
    if (air && !ftA && !ftB) { ftA = 0.55; ftB = 0.75; }   // nobody flies with flat feet
    return { hipY, lean, thA, bdA, thB, bdB, uA, fA, uB, fB, spreadA, spreadB, splay, ftA, ftB, wA, wB, hd, tw, up2, slA, slB, lev };
  };
  const age = o.age ?? 9;
  const R0 = rigOf(pose, age);
  const R1 = o.from && o.from !== pose && (o.blend ?? 1) < 1 ? rigOf(o.from, (o.ageF ?? 9) + age) : null;
  // the floor pushes back: a crouch to jump from, and knees and hips that soak up the landing, whatever he is doing with his arms
  {
    const load = !air && o.ju !== undefined && o.ju < 0.12 && pose !== 'shoot' && pose !== 'follow' && pose !== 'layup' && pose !== 'dunk' ? Math.sin(Math.PI * Math.min(1, o.ju / 0.12)) : 0;
    const g = o.gr ?? 9, soak = !air && g < 0.4 && pose !== 'fall' ? 1.15 * (o.hit ?? 0.6) * Math.sin(Math.PI * Math.pow(g / 0.4, 0.55)) : 0;
    const k = Math.max(load * 0.9, soak) * (1 - Math.min(0.75, amp)); if (k > 0.02) { R0.thA += 0.42 * k; R0.bdA += 0.85 * k; R0.thB += 0.3 * k; R0.bdB += 0.78 * k; R0.lean += 0.12 * k; }
  }
  const bl = R1 ? Math.max(0, Math.min(1, o.blend ?? 1)) : 1, e = bl * bl * (3 - 2 * bl);
  const mixR = (key: keyof typeof R0) => (R1 ? R1[key] + (R0[key] - R1[key]) * e : R0[key]);
  const hipY = mixR('hipY'), lean = mixR('lean') + (o.tilt ?? 0);
  const thA = mixR('thA'), bdA = mixR('bdA'), thB = mixR('thB'), bdB = mixR('bdB');
  const uA = mixR('uA'), fA = mixR('fA'), uB = mixR('uB'), fB = mixR('fB'), spreadA = mixR('spreadA'), spreadB = mixR('spreadB'), splay = side ? 0 : mixR('splay');
  const ftA = mixR('ftA'), ftB = mixR('ftB'), wA = mixR('wA'), wB = mixR('wB'), hd = mixR('hd') - (o.tilt ?? 0) * 0.5, tw = mixR('tw'), up2 = mixR('up2');
  const uh = o.headU ?? u;
  const lw = 1.0 + 0.28 * build;
  const splayR = mixR('splay');
  /** the joints as seen in profile (side) or from the front / the back; anything in between is put together from the two */
  const skel = (side: boolean, view: 'side' | 'front' | 'back', fwd: boolean) => {
    const sx = side ? 1 : fwd ? 0.3 : 0, splay = side ? 0 : splayR;
    const hx = X, hy = Y + hipY;
    const legSide = (s: number) => side ? s * (yawed ? 0.9 : 2.6) * u * f : s * 4 * u * (view === 'back' ? -1 : 1);
    const leg = (s: number, th: number, bd: number) => {
      const h = { x: hx + legSide(s), y: hy };
      // seen from the front a wide stance shows: the knees out over the toes, the feet apart
      const so = s * (view === 'back' ? -1 : 1);
      const lx = side ? 1 : fwd ? 0.13 : 0;   // (coming at us or running away, a stride goes into the picture, not across it)
      const kn = { x: h.x + Math.sin(th) * Lt * f * lx + so * Math.sin(splay * 1.22) * Lt, y: h.y + Math.cos(th) * Lt * Math.cos(splay * 0.75) };
      const sa = th - bd;
      const an = { x: kn.x + Math.sin(sa) * Ls * f * lx + so * Math.sin(splay * 0.1) * Ls, y: kn.y + Math.cos(sa) * Ls };
      return { h, kn, an, sa };
    };
    const LA = leg(1, thA, bdA), LB = leg(-1, thB, bdB);
    // where the sole of a tilted shoe reaches: the toe when he is up on it, the heel when it strikes first
    const reach = (ft: number) => side ? (ft > 0 ? 2.8 * Math.cos(ft) + 6.2 * Math.sin(ft) : 2.8 * Math.cos(ft) - 2.2 * Math.sin(ft)) * u - 0.2 * u : (2.6 + 2.4 * Math.max(0, Math.sin(ft))) * u;
    if (pose !== 'sit' && !air) {
      const low = Math.max(LA.an.y + reach(ftA), LB.an.y + reach(ftB));
      const dy = Y - low - up2;
      for (const L of [LA, LB]) { L.h.y += dy; L.kn.y += dy; L.an.y += dy; }
    }
    const hipC = { x: hx, y: (LA.h.y + LB.h.y) / 2 };
    const leanX = Math.sin(lean) * torso * f * sx;
    const sh = { x: hipC.x + leanX, y: hipC.y - Math.cos(lean) * torso };
    const shW = (18.6 + 5.4 * build) * u * (side ? 0.96 : 1.16), hipW = (11.6 + 2 * build) * u * (side ? 1 : 1.15);
    const lw = 1.0 + 0.28 * build;
    const shoulder = (s: number) => side ? { x: sh.x + (yawed ? 0 : s * shW * 0.42 * f) - s * tw * 1.7 * u * f, y: sh.y + 1.5 * u + s * tw * 0.5 * u } : { x: sh.x + s * shW * 0.47 * (view === 'back' ? -1 : 1), y: sh.y + 1.5 * u };
    const arm = (s: number, ua: number, fa: number, spread: number) => {
      const s0 = shoulder(s);
      const out = side ? 0 : s * (view === 'back' ? -1 : 1);
      const ex = side ? Math.sin(ua) * Lu * f : out * (Math.sin(Math.min(1.4, spread + 0.12)) * Lu * 0.9);
      const el = { x: s0.x + ex, y: s0.y + Math.cos(side ? ua : Math.max(Math.abs(ua), spread)) * Lu };   // (seen from the front an arm raised behind him is raised all the same)
      // (seen from the front, a raised forearm goes up, not out: elbows wide and hands up, never a scarecrow)
      const up = Math.abs(fa) > 1.57 ? Math.max(0.12, 1 - (Math.abs(fa) - 1.57) / 1.2) : 1;
      // (a forearm reaching out of the picture, or into it, comes in toward the middle of the body)
      const inw = Math.max(0, Math.sin(fa)) * (1 - Math.min(1, Math.max(0, spread) * 1.3)) * (o.has ? 0.62 : 0.4);
      const fx = side ? Math.sin(fa) * Lf * f : out * (Math.sin(Math.min(1.5, spread * 1.1 + 0.15)) * 0.9 * up - inw) * Lf;
      const ha = { x: el.x + fx, y: el.y + Math.cos(side ? fa : Math.max(Math.abs(fa), spread)) * Lf };
      // (an arm over his head takes the shoulder up with it, closer to the neck)
      const q = sm((s0.y - el.y) / (Lu * 0.9));
      return { s0: q > 0 ? { x: s0.x + Math.sign(sh.x - s0.x) * (side ? 0.4 : 1.5) * u * q, y: s0.y - 3.6 * u * q } : s0, el, ha };
    };
    let AA = arm(1, uA, fA, spreadA), AB = arm(-1, uB, fB, spreadB);
    // both hands on the ball, seen from the front or the back: it is in front of him, not at one side
    if (!side && o.has && (pose === 'gather' || pose === 'chin' || pose === 'triple' || pose === 'shoot' || pose === 'shootlow' || pose === 'reb' || pose === 'pass' || pose === 'fade')) {
      const k = R1 ? e : 1, one = pose === 'shoot' || pose === 'fade' ? 0.55 : 0.78;
      const inTo = (s: number, A: typeof AA) => { const so = s * (view === 'back' ? -1 : 1), hx3 = sh.x + so * 3.4 * u, d = (hx3 - A.ha.x) * one * k; return { s0: A.s0, el: { x: A.el.x + d * 0.25, y: A.el.y }, ha: { x: A.ha.x + d, y: A.ha.y } }; };
      AA = inTo(1, AA); AB = inTo(-1, AB);
    }
    // hands on the hips, seen from the front: elbows out, the hands back on the hip bones
    if (!side && pose === 'hips' && !R1) {
      const hip = (s: number, A: typeof AA) => { const so = s * (view === 'back' ? -1 : 1); return { s0: A.s0, el: { x: A.s0.x + so * 0.62 * Lu, y: A.s0.y + 0.72 * Lu }, ha: { x: hx + so * (hipW / 2 + 0.5 * u), y: Y + hipY - 1 * u } }; };
      AA = hip(1, AA); AB = hip(-1, AB);
    }
    // sitting, seen from the front: forearms resting on the thighs, hands by the knees
    if (!side && pose === 'sit' && o.sit !== undefined && !R1) {
      const bk = view === 'back' ? -1 : 1, set = (s: number, A: typeof AA, L: typeof LA): typeof AA => {
        const so = s * bk, knee = { x: L.kn.x, y: L.kn.y - 1.2 * u };
        const P = (ex: number, ey: number, hx3: number, hy3: number) => ({ s0: A.s0, el: { x: ex, y: ey }, ha: { x: hx3, y: hy3 } });
        switch (o.sit) {
          case 0: return P(knee.x + so * 0.4 * u, knee.y - 2.6 * u, hx + so * 1.3 * u, knee.y + 2.6 * u);          // elbows on the knees, hands together between them
          case 2: return P(A.s0.x + so * 0.16 * Lu, A.s0.y + 0.86 * Lu, sh.x - so * 4.4 * u, sh.y + (s > 0 ? 10.4 : 11.8) * u);   // arms crossed
          case 3: return s > 0 ? P(knee.x + so * 0.2 * u, knee.y - 1.6 * u, sh.x + so * 1.4 * u, sh.y - 3.4 * u) : P(knee.x + so * 0.6 * u, knee.y - 3 * u, hx + so * 0.6 * u, knee.y + 0.4 * u);   // chin in hand
          case 4: return P(A.s0.x + so * 0.3 * Lu, A.s0.y + 0.88 * Lu, knee.x, knee.y);
          case 5: return P(A.s0.x + so * 0.42 * Lu, A.s0.y + 0.8 * Lu, sh.x + so * 1.5 * u, sh.y + 5.6 * u);
          case 6: return P(A.s0.x + so * 0.75 * Lu, A.s0.y - 0.55 * Lu, sh.x + so * 2.6 * u, sh.y - 10 * u);
          default: return P(A.s0.x + so * 0.34 * Lu, A.s0.y + 0.9 * Lu, (A.s0.x + knee.x * 2) / 3 + so * 0.5 * u, knee.y - 1.4 * u);
        }
      };
      AA = set(1, AA, LA); AB = set(-1, AB, LB);
    } else if (!side && (pose === 'sit' || pose === 'rest') && !R1) {
      const rest = (s: number, A: typeof AA) => { const so = s * (view === 'back' ? -1 : 1); return { s0: A.s0, el: { x: A.s0.x + so * 0.25 * Lu, y: A.s0.y + 0.92 * Lu }, ha: { x: hx + so * (hipW / 2 + 0.5 * u), y: LA.kn.y - 1.5 * u } }; };
      AA = rest(1, AA); AB = rest(-1, AB);
    }
    // hands on the head, seen from the front: elbows up and out, the hands on top of the head
    if (!side && pose === 'dismay' && !R1) {
      const top = (s: number, A: typeof AA) => { const so = s * (view === 'back' ? -1 : 1); return { s0: A.s0, el: { x: A.s0.x + so * 0.75 * Lu, y: A.s0.y - 0.55 * Lu }, ha: { x: sh.x + so * 2.6 * u, y: sh.y - 10.5 * u } }; };
      AA = top(1, AA); AB = top(-1, AB);
    }
    // gestures at the face, seen from the front: the forearm folds in, the hand comes to the face
    if (!side && !R1 && (pose === 'nightnight' || pose === 'goggles' || pose === 'shh')) {
      const bk = view === 'back' ? -1 : 1;
      const toFace = (s: number, A: typeof AA, hx3: number, hy3: number) => { const so = s * bk; return { s0: A.s0, el: { x: A.s0.x + so * 0.55 * Lu, y: A.s0.y + 0.45 * Lu }, ha: { x: hx3, y: hy3 } }; };
      if (pose === 'nightnight') { AA = toFace(1, AA, sh.x + bk * 5.2 * u, sh.y - 6.5 * u); AB = toFace(-1, AB, sh.x + bk * 4.6 * u, sh.y - 5 * u); }
      else if (pose === 'goggles') AB = toFace(-1, AB, sh.x - bk * 2.2 * u, sh.y - 9.5 * u);
      else AA = toFace(1, AA, sh.x + bk * 0.4 * u, sh.y - 6.2 * u);
    }
    // heads are about the same size on everybody: a seven-footer is tall in the legs and the body, not the head
    const head = { x: sh.x + Math.sin(lean) * 4 * u * f * sx, y: sh.y - 3.3 * u - 7 * uh + (side ? 0 : Math.sin(lean) * 2 * u) };

    return { LA, LB, hipC, sh, AA, AB, head, sA: AA.s0, sB: AB.s0 };
  };
  const shW = (18.6 + 5.4 * build) * u * (yawed ? 1.16 * Math.sqrt(w * w + 0.47 * (1 - w * w)) : side ? 0.96 : 1.16), hipW = (11.6 + 2 * build) * u * (yawed ? 1.15 * Math.sqrt(w * w + 0.6 * (1 - w * w)) : side ? 1 : 1.15);
  let K0 = !yawed ? skel(side, view, true) : w <= 0.02 ? skel(true, 'side', true) : skel(false, ends, !part);
  if (yawed && w > 0.02) {
    // (the hands are named the other way round when his right one leads)
    const F = K0, S0 = part ? skel(true, 'side', true) : null, flip = mir;
    type V = { x: number; y: number };
    const mix = (a: V | null, c: V): V => { const fxx = flip ? 2 * X - c.x : c.x; return a ? { x: X + aC * (a.x - X) + w * (fxx - X), y: a.y + (c.y - a.y) * w * w } : { x: fxx, y: c.y }; };
    const mL = (a: typeof F.LA | null, c: typeof F.LA) => ({ h: mix(a && a.h, c.h), kn: mix(a && a.kn, c.kn), an: mix(a && a.an, c.an), sa: c.sa });
    const mA = (a: typeof F.AA | null, c: typeof F.AA) => { const dx = a ? (flip ? -1 : 1) * (c.s0.x - F.sh.x) * w * 0.42 * (1 - w) : 0, g = (m: V) => ({ x: m.x + dx, y: m.y }); return { s0: g(mix(a && a.s0, c.s0)), el: g(mix(a && a.el, c.el)), ha: g(mix(a && a.ha, c.ha)) }; };   // (the shoulders stand out from the chest at every angle)
    K0 = { LA: mL(S0 && S0.LA, F.LA), LB: mL(S0 && S0.LB, F.LB), hipC: mix(S0 && S0.hipC, F.hipC), sh: mix(S0 && S0.sh, F.sh), AA: mA(S0 && S0.AA, F.AA), AB: mA(S0 && S0.AB, F.AB), head: mix(S0 && S0.head, F.head), sA: F.sA, sB: F.sB };
    K0.sA = K0.AA.s0; K0.sB = K0.AB.s0;
  }
  if (yawed && pose !== 'sit') {
    // the floor seen from above: a foot out toward us is lower in the picture, one behind him higher; and in a slide each foot on its way
    const slA = mixR('slA'), slB = mixR('slB'), mf = (o.mx ?? f) * cY + (o.my ?? 0) * sY, rx = (o.mx ?? f) - cY * mf, DEP = 0.3, pl = mixR('lev');
    for (const [L, th, bd, sl, isA] of [[K0.LA, thA, bdA, slA, true], [K0.LB, thB, bdB, slB, false]] as [typeof K0.LA, number, number, number, boolean][]) {
      const kx = Math.sin(th) * Lt, ax = kx + Math.sin(th - bd) * Ls, latY = (isA === mir ? cY : -cY) * 3.4 * u, q = air ? 0.4 : 1 - 0.62 * pl;   // (a man on his spot has his feet side by side more than one behind the other)
      const dy = (sY * ax + latY) * DEP * q + ((o.my ?? 0) - sY * mf) * sl * u * DEP, dx = rx * sl * u;
      L.an = { x: L.an.x + dx, y: L.an.y + dy }; L.kn = { x: L.kn.x + dx * 0.55, y: L.kn.y + sY * kx * DEP * q * 0.6 + latY * DEP * 0.5 * q };
    }
  }
  if (o.tm !== undefined && !air && spd < 5 && pose !== 'sit' && pose !== 'fall') {
    // nobody is a statue: the weight goes from one foot to the other, he breathes, a defender bounces on his toes – the feet stay where they are
    const q = (1 - spd / 5) * u, sd = va * 40, low = pose === 'stance' || pose === 'protect' || pose === 'shield' || pose === 'boxout', t = o.tm + sd;
    const sx2 = (low ? 0.9 * Math.sin(t * 2.3) : 1.5 * Math.sin(t * 0.83) + 0.5 * Math.sin(t * 2.1 + sd)) * q, dy = (low ? 0.75 * Math.sin(t * 6.3) : 0.3 * Math.sin(t * 1.7)) * q, br = (low ? 0.2 * Math.sin(t * 3.1) : 0.45 * Math.sin(t * 1.9)) * q;
    const mv = (m: { x: number; y: number }, kx: number, ky: number, b2 = 0) => ({ x: m.x + sx2 * kx, y: m.y + dy * ky - br * b2 }), gL = (L: typeof K0.LA) => ({ h: mv(L.h, 1, 1), kn: mv(L.kn, 0.5, 0.5), an: L.an, sa: L.sa }), gA = (A: typeof K0.AA) => ({ s0: mv(A.s0, 1.15, 1, 1), el: mv(A.el, 1.2, 1, 0.8), ha: mv(A.ha, 1.25, 1, 0.6) });
    K0 = { LA: gL(K0.LA), LB: gL(K0.LB), hipC: mv(K0.hipC, 1, 1), sh: mv(K0.sh, 1.15, 1, 1), AA: gA(K0.AA), AB: gA(K0.AB), head: mv(K0.head, 1.25, 1, 1), sA: mv(K0.sA, 1.15, 1, 1), sB: mv(K0.sB, 1.15, 1, 1) };
  }
  if (o.roll) {
    // leaning over his feet: everything above the floor goes over with him
    const t = Math.tan(o.roll), go = (m: { x: number; y: number }) => ({ x: m.x + (Y - m.y) * t, y: m.y + (Y - m.y) * (1 - Math.cos(o.roll!)) }), gL = (L: typeof K0.LA) => ({ h: go(L.h), kn: go(L.kn), an: go(L.an), sa: L.sa }), gA = (A: typeof K0.AA) => ({ s0: go(A.s0), el: go(A.el), ha: go(A.ha) });
    K0 = { LA: gL(K0.LA), LB: gL(K0.LB), hipC: go(K0.hipC), sh: go(K0.sh), AA: gA(K0.AA), AB: gA(K0.AB), head: go(K0.head), sA: go(K0.sA), sB: go(K0.sB) };
  }
  const { LA, LB, hipC, sh, AA, AB, head } = K0;
  const shoulder = (s: number) => (s > 0 ? K0.sA : K0.sB);
  /** which way his side with this leg or arm points: across the picture, and toward us */
  const outOf = (isA: boolean) => { const right = isA === mir; return yawed ? { x: right ? -sY : sY, z: right ? cY : -cY } : side ? { x: 0, z: isA ? 1 : -1 } : { x: (isA ? 1 : -1) * (view === 'back' ? -1 : 1), z: 0 }; };
  const chest = yawed ? cY * 4.6 * Math.min(1, 0.35 + w) * (view === 'back' ? -1 : 1) : side ? 0.8 * f : 0;   // the middle of his chest (or back), as we see it
  // ---- parts
  const drawLeg = (L: typeof LA, back: boolean) => {
    const sk = back ? skinD : skin;
    const thW = 9.1 * u * lw, knW = 6.0 * u * lw;   // an athlete's thighs (the quads carry him)
    // calf: thicker below the knee, thin at the ankle
    const cx = L.kn.x + (L.an.x - L.kn.x) * 0.3, cy = L.kn.y + (L.an.y - L.kn.y) * 0.3;
    // hip – thigh – above the knee – knee – the calf's belly – the lower calf – ankle: one smooth outline
    const LP = (t: number, a: { x: number; y: number }, c: { x: number; y: number }) => [a.x + (c.x - a.x) * t, a.y + (c.y - a.y) * t];
    const [t1x, t1y] = LP(0.45, L.h, L.kn), [t2x, t2y] = LP(0.82, L.h, L.kn), [c2x, c2y] = LP(0.72, L.kn, L.an);
    smoothLimb(ctx, [[L.h.x, L.h.y, thW], [t1x, t1y, thW * 0.96], [t2x, t2y, thW * 0.8], [L.kn.x, L.kn.y, knW], [cx, cy, 7.7 * u * lw], [c2x, c2y, 4.7 * u * lw], [L.an.x, L.an.y, 3.6 * u]], sk, back ? 0 : 1);
    if (!back) limb(ctx, L.kn.x - 0.7 * u, L.kn.y - 0.4 * u, L.kn.x + 0.7 * u, L.kn.y - 0.4 * u, 1.3 * u, 1.3 * u, skinD); // kneecap
    if (b.legSleeve && (b.legSleeve > 0) === !back) { limb(ctx, L.h.x + (L.kn.x - L.h.x) * 0.55, L.h.y + (L.kn.y - L.h.y) * 0.55, L.kn.x, L.kn.y, 7.4 * u * lw, 5.8 * u * lw, back ? '#161616' : '#222'); limb(ctx, L.kn.x, L.kn.y, cx, cy, 5.8 * u * lw, 6.4 * u * lw, back ? '#161616' : '#222'); limb(ctx, cx, cy, L.an.x, L.an.y, 6.4 * u * lw, 4.2 * u, back ? '#161616' : '#222'); }
    if (b.tights) { const tc = back ? shade(b.tights, 0.8) : b.tights; smoothLimb(ctx, [[L.h.x, L.h.y, thW * 1.03], [t1x, t1y, thW], [L.kn.x, L.kn.y, knW * 1.06], [cx, cy, 7.1 * u * lw], [L.an.x, L.an.y - 1.5 * u, 4.2 * u]], tc, back ? 0 : 1); }
    if (b.knee) limb(ctx, L.kn.x, L.kn.y - 1.2 * u, L.kn.x + Math.sin(L.sa) * 4 * u * f * sx, L.kn.y + 4 * u, 6.4 * u, 5.8 * u, back ? '#222' : '#333');
    // socks (tube socks with stripes in the early years)
    const sockH = (b.sockH ?? 6) * u;
    const sxk = L.an.x - Math.sin(L.sa) * sockH * f * sx, syk = L.an.y - Math.cos(L.sa) * sockH;
    const sc = b.teamSocks ? k.jersey === '#f4f4f4' || k.jersey === '#ffffff' ? k.trim : k.jersey : b.socks ?? '#f2f2f2';
    { const scol = sc === '#f2f2f2' || sc === '#f4f4f4' ? '#e6e6e3' : sc; limb(ctx, sxk, syk, L.an.x, L.an.y, 4.1 * u * Math.min(1.12, lw), 3.7 * u, back ? shade(scol, 0.86) : scol); limb(ctx, sxk - 2 * u, syk + 0.3 * u, sxk + 2 * u, syk + 0.3 * u, 0.6 * u, 0.6 * u, shade(scol, 0.82)); }   // the sock, a ribbed cuff on top
    if (sockH > 9 * u) for (const t of [0.12, 0.3]) { const yy = syk + (L.an.y - syk) * t, xx = sxk + (L.an.x - sxk) * t; limb(ctx, xx - 2.3 * u, yy, xx + 2.3 * u, yy, 1.1 * u, 1.1 * u, t < 0.2 ? k.trim : k.trim2 === '#ffffff' ? k.trim : shade(k.trim, 0.7)); }
    // shoe: upper, toe cap, sole, laces, accent stripe – turned about the ankle
    const ft = L === LA ? ftA : ftB, turned = Math.abs(ft) > 0.03, prof = yawed ? w < 0.86 : side;   // (the shoe is seen from its side until he is nearly face-on)
    const oS = outOf(L === LA).x;
    if (turned) { ctx.save(); ctx.translate(L.an.x, L.an.y); if (prof) ctx.rotate(ft * f * (yawed ? Math.max(0.35, aC) : 1)); else ctx.scale(1, 1 + 0.75 * Math.max(0, Math.sin(ft))); ctx.translate(-L.an.x, -L.an.y); }
    const shoe = b.shoe ?? '#f4f4f4';
    const dir = prof ? f : 0.35 * (oS || 1);
    const len = prof ? (yawed ? 4.1 + 3.2 * aC : 7.3) * u : 3.8 * u;
    const toe = L.an.x + len * Math.sign(dir || 1) * (prof ? 1 : Math.abs(dir) * 2.6), heel = L.an.x - (prof ? 2.5 * u * f : 1.6 * u * Math.sign(dir || 1));
    const fy = L.an.y + 2.8 * u;
    const sh2 = back ? shade(shoe, 0.82) : shoe;
    const hiT = b.shoeHigh ? 2.4 * u : 0;   // a high-top's collar comes up over the ankle
    const fxc = L.an.x + (prof ? 0 : Math.sign(dir || 1) * 0.7 * u);   // (from the front the toes point out a little)
    // the shoe's upper: a rounded heel counter, the collar, laces sloping down to a rounded toe box
    ctx.fillStyle = sh2; ctx.beginPath();
    if (prof) {
      ctx.moveTo(heel, fy);
      ctx.quadraticCurveTo(heel - 0.6 * u * f, fy - 1.8 * u, heel + 0.2 * u * f, L.an.y - 0.8 * u - hiT);
      ctx.lineTo(L.an.x + 1.6 * u * f, L.an.y - 1.1 * u - hiT * 0.7);
      ctx.quadraticCurveTo(L.an.x + 3.4 * u * f, fy - 2.6 * u, toe - 0.4 * u * f, fy - 2.1 * u);
      ctx.quadraticCurveTo(toe + 0.9 * u * f, fy - 1.6 * u, toe + 0.5 * u * f, fy);
    } else {
      // from the front: the toe box, wider than the ankle, round on top
      ctx.moveTo(fxc - 3.3 * u, fy);
      ctx.lineTo(fxc - 3.1 * u, fy - 1.7 * u);
      ctx.quadraticCurveTo(L.an.x - 2.4 * u, L.an.y - 1.2 * u - hiT, L.an.x, L.an.y - 1.2 * u - hiT);
      ctx.quadraticCurveTo(L.an.x + 2.4 * u, L.an.y - 1.2 * u - hiT, fxc + 3.1 * u, fy - 1.7 * u);
      ctx.lineTo(fxc + 3.3 * u, fy);
    }
    ctx.closePath(); ctx.fill();
    if (!prof && !back) limb(ctx, L.an.x - 1.6 * u, L.an.y - 0.9 * u - hiT, L.an.x + 1.6 * u, L.an.y - 0.9 * u - hiT, 0.5 * u, 0.5 * u, shade(shoe, 0.7));   // the collar, from the front
    const x0 = prof ? Math.min(heel, toe) : fxc - 3.3 * u, w0 = prof ? Math.abs(toe - heel) + 0.5 * u : 6.6 * u;
    rect(ctx, x0, fy - 1.5 * u, w0, 1.5 * u, back ? '#8e8e8e' : b.sole ?? (shoe === '#f4f4f4' ? '#d6d6d6' : '#ececec'));
    if (!back) rect(ctx, x0, fy - 1.5 * u, w0, 0.45 * u, shade(shoe, 0.7));   // the line where the upper meets the sole
    if (!back && prof) limb(ctx, heel, L.an.y - 1 * u - hiT, L.an.x + 2 * u * f, L.an.y - 1.2 * u - hiT * 0.7, 0.6 * u, 0.6 * u, shade(shoe, 0.72));   // the collar
    if (!back && prof) {
      limb(ctx, L.an.x + 0.4 * u * f, L.an.y - 0.6 * u, L.an.x + 2.6 * u * f, fy - 2.2 * u, 0.6 * u, 0.6 * u, shade(shoe, 0.6));
      limb(ctx, heel + 1.2 * u * f, fy - 2.2 * u, toe - 1.6 * u * f, fy - 1.6 * u, 0.9 * u, 0.9 * u, b.shoe2 ?? (shoe === '#f4f4f4' ? k.trim : '#f4f4f4'));
    }
    if (turned) ctx.restore();
  };
  const drawShorts = (L: typeof LA, back: boolean) => {
    const t = o.shorts;
    const ex = L.h.x + (L.kn.x - L.h.x) * t, ey = L.h.y + (L.kn.y - L.h.y) * t;
    const col = back ? tone(k.shorts, 0.8) : k.shorts;
    const w1 = (9.6 + 2.2 * t) * u * lw;
    if (o.suit) {   // trousers: one leg beside the other, a crease down the front, breaking over the shoe
      const far = L === LB, tc = far ? tone(col, 0.74) : col, kx = L.kn.x, ky = L.kn.y;
      smoothLimb(ctx, [[L.h.x, L.h.y - 1.5 * u, 8.8 * u * lw], [(L.h.x + kx) / 2, (L.h.y + ky) / 2, 7.8 * u * lw], [kx, ky, 6.5 * u * lw], [(kx + L.an.x) / 2, (ky + L.an.y) / 2, 6 * u * lw], [L.an.x, L.an.y + 1.2 * u, 5.5 * u * lw]], tc, far ? 0 : 1);
      if (!FLAT && u > 0.8) { ctx.strokeStyle = tone(col, far ? 0.95 : 1.4); ctx.globalAlpha = 0.5; ctx.lineWidth = 0.4 * u; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(L.h.x, L.h.y + 6 * u); ctx.lineTo(kx, ky); ctx.lineTo(L.an.x, L.an.y - 1 * u); ctx.stroke(); ctx.globalAlpha = 1; }
      return;
    }
    const l = Math.hypot(ex - L.h.x, ey - L.h.y) || 1, bx = (ex - L.h.x) / l, by = (ey - L.h.y) / l;
    let nx = -by, ny = bx; if (nx > 0) { nx = -nx; ny = -ny; }            // n points to the lit side (left on the screen)
    const w0 = 10.4 * u * lw, hang = Math.abs(bx) * 2.4 * u, tY = L.h.y - 2.6 * u;
    const P = (q: number, side2: number, w: number, dn = 0): [number, number] => [L.h.x + bx * l * q + nx * side2 * w / 2, L.h.y + by * l * q + ny * side2 * w / 2 + dn];
    const wst = hipW / 2 + 0.9 * u, A: [number, number] = [Math.max(L.h.x - w0 / 2, hipC.x - wst), tY], D: [number, number] = [Math.min(L.h.x + w0 / 2, hipC.x + wst), tY];
    const lowR = ny < 0 ? hang : 0, lowL = ny > 0 ? hang : 0;                // the underside of a raised thigh: the cloth falls away from it
    const lag = aC > 0.3 && amp > 0.1 ? -cY * amp * 1.5 * u * Math.cos(L === LA ? ps : pb) * t : 0;   // (the hem swings after the leg)
    const lagP = (q: [number, number]): [number, number] => [q[0] + lag, q[1] + Math.abs(lag) * 0.15];
    const B = lagP(P(1, 1, w1, lowL * 0.7)), C = lagP(P(1, -1, w1, lowR * 0.7)), mL = P(0.5, 1, (w0 + w1) / 2 + 1.1 * u, lowL * 0.6), mR = P(0.5, -1, (w0 + w1) / 2 + 1.1 * u, lowR * 0.6), hm = P(1, 0, 0);
    const path = () => { ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.quadraticCurveTo(mL[0], mL[1], B[0], B[1]); ctx.quadraticCurveTo(hm[0] + bx * 1.5 * u, hm[1] + by * 1.5 * u + hang * 0.4, C[0], C[1]); ctx.quadraticCurveTo(mR[0], mR[1], D[0], D[1]); ctx.closePath(); };
    path();
    if (FLAT) { ctx.fillStyle = col; ctx.fill(); return; }
    const m = P(0.55, 0, 0), gr = ctx.createLinearGradient(m[0] + nx * w1 * 0.55, m[1] + ny * w1 * 0.55, m[0] - nx * w1 * 0.55, m[1] - ny * w1 * 0.55);
    gr.addColorStop(0, back ? col : tone(col, 1.07)); gr.addColorStop(0.42, col); gr.addColorStop(1, tone(col, 0.7));
    ctx.fillStyle = gr; ctx.fill();
    ctx.save(); path(); ctx.clip(); ctx.lineCap = 'round';
    const curve = (a: [number, number], c: [number, number], b2: [number, number], w: number, cl: string, al: number) => { ctx.globalAlpha = al; ctx.strokeStyle = cl; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(c[0], c[1], b2[0], b2[1]); ctx.stroke(); };
    // the side panel, widening toward the hem, with a fine edge
    const oD = outOf(L === LA), so = -0.72 * oD.x + 0.24 * (side || yawed ? cY : 0);
    if (!back && oD.z > -0.55) {
      curve(P(0.04, so, w0), P(0.5, so, (w0 + w1) / 2), P(1.05, so * 1.05, w1), 2.5 * u, k.trim, 1);
      curve(P(0.04, so - 0.24, w0), P(0.5, so - 0.24, (w0 + w1) / 2), P(1.05, (so - 0.24) * 1.05, w1), 0.5 * u, k.trim, 0.9);
    }
    // folds falling from the hip and gathering at the crease of the leg
    const dk = tone(k.shorts, 0.5), lt = tone(k.shorts, 1.18);
    curve(P(0.02, -0.75, w0), P(0.45, -0.1, w1), P(1.0, -0.2, w1), 1.5 * u, dk, 0.16);
    curve(P(0.05, 0.85, w0), P(0.5, 0.35, w1), P(1.0, 0.5, w1), 1.3 * u, dk, 0.13);
    curve(P(0.15, 0.45, w0), P(0.55, 0.7, w1), P(1.0, 0.78, w1), 1.2 * u, lt, back ? 0.1 : 0.3);
    if (Math.abs(bx) > 0.35) curve(P(-0.05, 0.9, w0), P(0.12, 0, w0), P(0.02, -0.95, w0), 1.4 * u, dk, 0.24);
    // the hem: a band in the trim's colour over a stitched edge
    curve(P(0.955, 1.1, w1, lowL * 0.7), P(1.0, 0, 0, hang * 0.35), P(0.955, -1.1, w1, lowR * 0.7), 1.5 * u, k.trim, back ? 0.55 : 0.95);
    curve(P(1.0, 1.1, w1, lowL * 0.7), P(1.05, 0, 0, hang * 0.4), P(1.0, -1.1, w1, lowR * 0.7), 0.8 * u, dk, 0.5);
    ctx.restore();
  };
  const out = (A: typeof AA) => -Math.sign(outOf(A === AA).x || 1);
  const drawArm = (A: typeof AA, back: boolean) => {
    const sk = back ? skinD : skin;
    const w = 5.3 * u * lw;
    const sleeve = !!b.sleeve && ((b.sleeve > 0) === !back);
    const sc = o.suit && !o.ref ? (back ? shade(o.suit, 0.8) : o.suit) : sleeve ? (back ? '#1b1b1b' : '#262626') : sk;
    if (o.suit && !o.ref) {
      limb(ctx, A.s0.x, A.s0.y, A.el.x, A.el.y, w * 1.05, w * 0.8, sc);
      const mx = A.el.x + (A.ha.x - A.el.x) * 0.8, my = A.el.y + (A.ha.y - A.el.y) * 0.8;
      limb(ctx, A.el.x, A.el.y, mx, my, w * 0.85, w * 0.8, sc);
      limb(ctx, mx, my, A.ha.x, A.ha.y, w * 0.6, w * 0.55, sk);
      return;
    }
    // forearm: thicker near the elbow
    const mx = A.el.x + (A.ha.x - A.el.x) * 0.3, my = A.el.y + (A.ha.y - A.el.y) * 0.3;
    // shoulder – biceps – elbow – the forearm's belly – wrist, one smooth outline
    const at = (a: { x: number; y: number }, c: { x: number; y: number }, t: number) => [a.x + (c.x - a.x) * t, a.y + (c.y - a.y) * t];
    const [d1x, d1y] = at(A.s0, A.el, 0.16), [b1x, b1y] = at(A.s0, A.el, 0.5), [w1x, w1y] = at(A.el, A.ha, 0.86);
    // the deltoid's cap, the biceps' belly, a narrow elbow, the forearm thick near the elbow and tapering to the wrist
    smoothLimb(ctx, [[A.s0.x, A.s0.y, w * 1.18], [d1x, d1y, w * 1.2], [b1x, b1y, w * 1.06], [A.el.x, A.el.y, w * 0.74], [mx, my, w * 0.95], [w1x, w1y, w * 0.6], [A.ha.x, A.ha.y, w * 0.56]], sc, back || sleeve ? 0 : 1);
    // a T-shirt under the jersey: a short sleeve over the top of the arm
    if (b.tee) { const tx = A.s0.x + (A.el.x - A.s0.x) * 0.42, ty = A.s0.y + (A.el.y - A.s0.y) * 0.42; limb(ctx, A.s0.x, A.s0.y, tx, ty, w * 1.16, w * 1.08, back ? shade(b.tee, 0.82) : b.tee); }
    // kinesiology tape: two strips down the shoulder
    if (b.tape && !back && !b.tee) for (const o2 of [-0.18, 0.18]) { const ox = (A.el.y - A.s0.y) / Lu * w * o2, oy = -(A.el.x - A.s0.x) / Lu * w * o2; limb(ctx, A.s0.x + ox, A.s0.y + oy, A.s0.x + (A.el.x - A.s0.x) * 0.5 + ox, A.s0.y + (A.el.y - A.s0.y) * 0.5 + oy, 0.7 * u, 0.7 * u, b.tape); }
    if (b.tat && !sleeve && (b.tat >= 2 || !back)) {
      // ink: a sleeve of tattoos over the upper arm (and the forearm for a full sleeve) – a shaded patch with line work
      const ink = shade(skin, 0.58), line = shade(skin, 0.4);
      const P = (a: { x: number; y: number }, c: { x: number; y: number }, t: number) => ({ x: a.x + (c.x - a.x) * t, y: a.y + (c.y - a.y) * t });
      ctx.save(); ctx.globalAlpha = 0.5;
      { const a = P(A.s0, A.el, 0.22), c = P(A.s0, A.el, 0.92); limb(ctx, a.x, a.y, c.x, c.y, w * 0.86, w * 0.7, ink); }
      if (b.tat >= 2) { const a = P(A.el, A.ha, 0.1), c = P(A.el, A.ha, 0.7); limb(ctx, a.x, a.y, c.x, c.y, w * 0.7, w * 0.6, ink); }
      ctx.restore();
      void line;
    }
    if (b.wrist) { const wx = A.el.x + (A.ha.x - A.el.x) * 0.8, wy = A.el.y + (A.ha.y - A.el.y) * 0.8; limb(ctx, wx, wy, A.ha.x - (A.ha.x - A.el.x) * 0.1, A.ha.y - (A.ha.y - A.el.y) * 0.1, w * 0.86, w * 0.86, k.trim); }
    // hand with fingers toward the end of the forearm
    // the hand: a palm along the forearm, the fingers beyond it, the thumb to the side
    const fl = Math.hypot(A.ha.x - A.el.x, A.ha.y - A.el.y) || 1, wr = aC > 0.5 ? (A === AA ? wA : wB) * aC : 0, dx0 = (A.ha.x - A.el.x) / fl, dy0 = (A.ha.y - A.el.y) / fl, a0 = wr ? Math.atan2(dx0 * f, dy0) + wr : 0, dx = wr ? Math.sin(a0) * f : dx0, dy = wr ? Math.cos(a0) : dy0, ang = Math.atan2(dy, dx);
    const hc0 = back ? skinD : skin, hcS = back ? shade(skinD, 0.9) : shade(skin, 0.86);
    const E = (cx2: number, cy2: number, rx2: number, ry2: number, col: string) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(cx2, cy2, rx2, ry2, ang, 0, Math.PI * 2); ctx.fill(); };
    const h = 1.32 * u;   // a basketball player's hands are big: palm and fingers about a tenth of his height
    const open = handOpen(pose) * (o.from && bl < 1 ? 0.5 + 0.5 * bl : 1), fist = pose === 'run' || pose === 'celebrate' ? 1 : 0;
    const tx = -dy * (side ? f : out(A) * 1), ty = dx * (side ? f : out(A) * 1);   // toward the thumb
    const at2 = (l: number, w2: number): [number, number] => [A.ha.x + dx * l * h + tx * w2 * h, A.ha.y + dy * l * h + ty * w2 * h];
    const hx2 = A.ha.x + dx * 4.1 * h, hy2 = A.ha.y + dy * 4.1 * h;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // the thumb, out to its side; the palm from the wrist to the knuckles; four fingers, fanned when the hand is open, curling a little when it is not
    ctx.strokeStyle = hcS; ctx.lineWidth = 0.95 * h;
    { const t0 = at2(0.7, 0.7), t1 = at2(1.7, 1.35 + 0.45 * open), t2 = at2(fist ? 2.1 : 2.6, 1.15 + 0.9 * open); ctx.beginPath(); ctx.moveTo(t0[0], t0[1]); ctx.quadraticCurveTo(t1[0], t1[1], t2[0], t2[1]); ctx.stroke(); }
    ctx.strokeStyle = hc0; ctx.lineWidth = (0.78 - 0.06 * open) * h; ctx.beginPath();
    const tips: [number, number][] = [];
    for (let i = 0; i < 4; i++) {
      const q = 0.98 - i * 0.65, fan = (1.5 - i) * (0.12 + 0.5 * open), ln = (fist ? 0.5 : [1.95, 2.3, 2.15, 1.65][i]), cu = (1 - open) * (fist ? 0.2 : 0.35);
      const k0 = at2(1.5, q * 0.95), k1 = at2(2.2 + ln * 0.5, q + fan * 0.45 + cu * 0.15), k2 = at2(2.2 + ln * (1 - 0.06 * cu), q + fan + cu);
      ctx.moveTo(k0[0], k0[1]); ctx.quadraticCurveTo(k1[0], k1[1], k2[0], k2[1]); tips.push(k2);
    }
    ctx.stroke();
    { const p0 = at2(0.1, 0), p1 = at2(1.9, 0); limb(ctx, p0[0], p0[1], p1[0], p1[1], 2.35 * h, 2.75 * h, hc0); }
    if (!back && !FLAT && u > 0.9) {
      // the lines between the fingers and the light on the back of the hand
      ctx.strokeStyle = shade(skin, 0.62); ctx.globalAlpha = 0.55; ctx.lineWidth = 0.24 * h; ctx.beginPath();
      for (let i = 0; i < 3; i++) { const q = 0.98 - (i + 0.5) * 0.65, fan = (1 - i) * (0.12 + 0.5 * open), a1 = at2(2.3, q), a2 = at2(fist ? 2.6 : 3.9 - 0.9 * open, q + fan * (0.8 - 0.35 * open) + (1 - open) * 0.25); ctx.moveTo(a1[0], a1[1]); ctx.lineTo(a2[0], a2[1]); }
      ctx.stroke(); ctx.globalAlpha = 1;
      const g1 = at2(1.5, -0.25); E(g1[0], g1[1], 0.95 * h, 0.55 * h, shade(skin, 1.07));
    }
    if (b.fingerTape && !back) E(hx2 + dx * 0.4 * u, hy2 + dy * 0.4 * u, 1.0 * u, 0.5 * u, '#f2f2f2');
  };
  // the waistband: over the shorts, under the jersey's tail
  const waist = () => {
    if (o.suit) return;
    const y = hipC.y - 1.2 * u, x0 = hipC.x - hipW / 2 - 0.5 * u, x1 = hipC.x + hipW / 2 + 0.5 * u;
    ctx.lineCap = 'round';
    for (const [w, c, dy] of [[2.9, tone(k.shorts, 0.86), 0.9], [1.9, k.shorts, 0.8], [0.7, k.trim, 1.0]] as [number, string, number][]) { ctx.strokeStyle = c; ctx.lineWidth = w * u; ctx.beginPath(); ctx.moveTo(x0 + 1 * u, y + dy * u); ctx.quadraticCurveTo(hipC.x, y + (dy + 1.1) * u, x1 - 1 * u, y + dy * u); ctx.stroke(); }
  };
  /** a suit: the jacket over the hips, a shirt and a tie in the opening, lapels, two buttons */
  const drawJacket = () => {
    const c = o.suit!, s1 = shoulder(1), s2 = shoulder(-1), L0 = s1.x < s2.x ? s1 : s2, R0 = s1.x < s2.x ? s2 : s1, mid = (L0.x + R0.x) / 2;
    const lx = Math.min(L0.x, sh.x - shW * 0.34) - 1.6 * u, rx2 = Math.max(R0.x, sh.x + shW * 0.34) + 1.6 * u, hemY = pose === 'sit' ? hipC.y + 1 * u : hipC.y + 8 * u, hw2 = hipW / 2 + 2.6 * u, wy = hipC.y - 8 * u;
    const body = () => { ctx.beginPath(); ctx.moveTo(sh.x - 2.6 * u, sh.y - 4 * u); ctx.quadraticCurveTo(sh.x - 4.4 * u, sh.y - 2.2 * u, lx, sh.y + 0.4 * u); ctx.quadraticCurveTo(lx - 0.5 * u, sh.y + 6 * u, lx + 1.6 * u, sh.y + 10 * u); ctx.quadraticCurveTo(hipC.x - hw2 + 0.6 * u, wy, hipC.x - hw2, hemY); ctx.quadraticCurveTo(hipC.x, hemY + 1.4 * u, hipC.x + hw2, hemY); ctx.quadraticCurveTo(hipC.x + hw2 - 0.6 * u, wy, rx2 - 1.6 * u, sh.y + 10 * u); ctx.quadraticCurveTo(rx2 + 0.5 * u, sh.y + 6 * u, rx2, sh.y + 0.4 * u); ctx.quadraticCurveTo(sh.x + 4.4 * u, sh.y - 2.2 * u, sh.x + 2.6 * u, sh.y - 4 * u); ctx.closePath(); };
    const g2 = ctx.createLinearGradient(lx, 0, rx2, 0); g2.addColorStop(0, tone(c, 1.35)); g2.addColorStop(0.4, c); g2.addColorStop(1, tone(c, 0.62));
    body(); ctx.fillStyle = g2; ctx.fill(); ctx.save(); body(); ctx.clip();
    const q = yawed ? chest : side ? 3.2 * f : 0, nx = sh.x + q * u, k2 = 1 - 0.45 * aC * (yawed || side ? 1 : 0), vy = sh.y + 14 * u, dk = tone(c, 0.55), lt = tone(c, 1.6);
    if (o.zip) {
      limb(ctx, sh.x - 3.6 * u, sh.y - 1.6 * u, sh.x + 3.6 * u, sh.y - 1.6 * u, 2.6 * u, 2.6 * u, tone(c, 0.72));   // the collar, a zip, piping over the shoulders
      if (view !== 'back') { ctx.strokeStyle = tone(c, 2.2); ctx.lineWidth = 0.5 * u; ctx.beginPath(); ctx.moveTo(nx, sh.y - 2 * u); ctx.lineTo(nx, sh.y + 7 * u); ctx.stroke(); oval(ctx, nx + 5.4 * k2 * u, sh.y + 6.4 * u, 0.9 * u, 0.9 * u, k.trim); }
      for (const S of [s1, s2]) limb(ctx, sh.x + Math.sign(S.x - sh.x) * 3 * u, sh.y - 2.4 * u, S.x, S.y + 2 * u, 0.7 * u, 0.7 * u, k.trim);
    } else if (view !== 'back') {
      const V = (w0: number, y1: number): [number, number][] => [[nx - w0 * k2 * u, sh.y - 4 * u], [nx + w0 * k2 * u, sh.y - 4 * u], [nx + (w0 * 0.55) * k2 * u, sh.y + 5 * u], [nx, y1], [nx - (w0 * 0.55) * k2 * u, sh.y + 5 * u]];
      poly(ctx, V(6.2, vy + 2.4 * u), dk); poly(ctx, V(4.2, vy), k.jersey);                       // the lapels, the shirt
      poly(ctx, [[nx - 1.1 * k2 * u, sh.y - 0.4 * u], [nx + 1.1 * k2 * u, sh.y - 0.4 * u], [nx + 0.8 * k2 * u, sh.y + 2 * u], [nx + 1.4 * k2 * u, sh.y + 10.5 * u], [nx, vy - 0.4 * u], [nx - 1.4 * k2 * u, sh.y + 10.5 * u], [nx - 0.8 * k2 * u, sh.y + 2 * u]], k.trim);   // the tie
      ctx.strokeStyle = tone(c, 0.45); ctx.lineWidth = 0.5 * u; ctx.beginPath(); ctx.moveTo(nx, vy + 1.6 * u); ctx.quadraticCurveTo(nx + 0.3 * u, hipC.y, hipC.x + q * 0.9 * u, hemY + 2 * u); ctx.stroke();
      for (const y of [17.6, 21.6]) oval(ctx, nx + 0.9 * k2 * u, sh.y + y * u, 0.45 * u, 0.5 * u, lt);
      if (aC < 0.8 && !side) limb(ctx, nx + 5.6 * k2 * u, sh.y + 7.6 * u, nx + 7.8 * k2 * u, sh.y + 7.3 * u, 0.7 * u, 0.7 * u, tone(k.jersey, 0.94));   // a pocket square
    } else { ctx.strokeStyle = tone(c, 0.5); ctx.lineWidth = 0.5 * u; ctx.beginPath(); ctx.moveTo(nx, sh.y + 1 * u); ctx.lineTo(hipC.x + q * 0.6 * u, hemY + 2 * u); ctx.stroke(); }
    void mid; ctx.restore();
  };
  const drawTorso = () => {
    if (o.suit && !o.ref) return drawJacket();
    const s1 = shoulder(1), s2 = shoulder(-1);
    const lit = side && !yawed ? (f > 0 ? s2 : s1) : (s1.x < s2.x ? s1 : s2);
    // the trapezius sloping from the neck to the shoulders, then the deltoids (the jersey straps sit on them)
    if (view !== 'back' || true) for (const S0 of [s1, s2]) {
      const dir = Math.sign(S0.x - sh.x) || 1;
      poly(ctx, [[sh.x + dir * 2.5 * u, sh.y - 4.6 * u], [S0.x - dir * 0.5 * u, S0.y - 1.3 * u], [S0.x, S0.y + 1.2 * u], [sh.x, sh.y + 1.2 * u]], o.ref ? (S0 === lit ? k.jersey : tone(k.jersey, 0.82)) : S0 === lit ? skin : skinD);
    }
    const so1 = side ? 0.84 : 1, in1 = side ? Math.sign(sh.x - s1.x) * 0.7 * u : 0, in2 = side ? Math.sign(sh.x - s2.x) * 0.7 * u : 0;
    oval(ctx, s1.x + in1, s1.y + 0.9 * u, 3.5 * u * lw * so1, 3.4 * u * so1, o.ref ? (s1 === lit ? k.jersey : tone(k.jersey, 0.82)) : s1 === lit ? skin : skinD);
    oval(ctx, s2.x + in2, s2.y + 0.9 * u, 3.5 * u * lw * so1, 3.4 * u * so1, o.ref ? (s2 === lit ? k.jersey : tone(k.jersey, 0.82)) : s2 === lit ? skin : skinD);
    if (!FLAT && !o.ref) { const L0 = lit; oval(ctx, L0.x - 0.6 * u, L0.y, 1.6 * u, 1.3 * u, skinL); }
    const wl = { x: hipC.x - hipW / 2, y: hipC.y - 1 * u }, wr = { x: hipC.x + hipW / 2, y: hipC.y - 1 * u };
    const tl = { x: sh.x - shW / 2 + 3 * u, y: sh.y - 0.5 * u }, tr = { x: sh.x + shW / 2 - 3 * u, y: sh.y - 0.5 * u };
    const al = { x: sh.x - shW / 2 + 1.2 * u, y: sh.y + 7.5 * u }, ar = { x: sh.x + shW / 2 - 1.2 * u, y: sh.y + 7.5 * u };
    // the jersey lit from the upper left: a soft gradient across the chest (flat in the floor reflection)
    if (!FLAT) {
      const gx = ctx.createLinearGradient(sh.x - shW / 2, sh.y + 6 * u, sh.x + shW / 2, sh.y + 14 * u);
      gx.addColorStop(0, tone(k.jersey, 1.08)); gx.addColorStop(0.4, k.jersey); gx.addColorStop(0.72, tone(k.jersey, 0.9)); gx.addColorStop(1, tone(k.jersey, 0.64));
      // the jersey: straps over the shoulders, armholes cut in a curve, the sides tapering from the lats to the waist
      const body = () => {
        ctx.beginPath(); ctx.moveTo(tl.x, tl.y); ctx.lineTo(tr.x, tr.y);
        ctx.quadraticCurveTo(tr.x - 0.6 * u, ar.y - 2.4 * u, ar.x, ar.y);
        ctx.quadraticCurveTo(ar.x + 0.9 * u, ar.y + 7 * u, wr.x + 0.5 * u, wr.y + 1.5 * u);
        ctx.lineTo(wl.x - 0.5 * u, wl.y + 1.5 * u);
        ctx.quadraticCurveTo(al.x - 0.9 * u, al.y + 7 * u, al.x, al.y);
        ctx.quadraticCurveTo(tl.x + 0.6 * u, al.y - 2.4 * u, tl.x, tl.y); ctx.closePath();
      };
      body(); ctx.fillStyle = gx; ctx.fill();
      ctx.save(); body(); ctx.clip(); ctx.lineCap = 'round';
      if (k.pat) {
        const mid = (al.x + ar.x) / 2, hw = (ar.x - al.x) / 2 + 0.6 * u, top = sh.y - 2 * u, bot = wl.y + 2 * u, turn = yawed ? Math.atan2(cY, sY) : side ? f * Math.PI / 2 : view === 'back' ? Math.PI : 0;
        // (a line down the body at so many degrees round from the breastbone, as it lies on him now)
        const down = (lon: number, wd: number, c: string, from: number) => { const q = lon + turn, z = Math.cos(q); if (z < 0.02) return; const x = mid + Math.sin(q) * hw, wq = wd * u * Math.max(0.35, z); ctx.strokeStyle = c; ctx.lineWidth = wq; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(x, from); ctx.quadraticCurveTo(x + (x - mid) * 0.05, (from + bot) / 2, mid + (wl.x + wr.x) / 2 - mid + Math.sin(q) * (hipW / 2 + 0.6 * u), bot); ctx.stroke(); };
        if (k.pat === 'side') for (const q of [1, -1]) { down(q * 1.5, 6.4, k.trim, al.y - 1 * u); down(q * 1.5 - q * 0.42, 0.7, k.edge ?? k.trim2, al.y - 1 * u); }
        else if (k.pat === 'pin') { ctx.globalAlpha = u > 1.4 ? 0.62 : 0.4; for (let i = 0; i < 20; i++) down(i * Math.PI / 10 + 0.157, 0.34, k.trim, top); ctx.globalAlpha = 1; }
        else if (k.pat === 'yoke') { ctx.fillStyle = k.trim; ctx.beginPath(); ctx.moveTo(al.x - 2 * u, top); ctx.lineTo(ar.x + 2 * u, top); ctx.lineTo(ar.x + 2 * u, sh.y + 4.6 * u); ctx.quadraticCurveTo(mid, sh.y + 3.6 * u, al.x - 2 * u, sh.y + 4.6 * u); ctx.closePath(); ctx.fill(); }
        else if (k.pat === 'hem') for (const [dy, wd, c] of [[-4.2, 1.5, k.trim], [-2, 0.8, k.trim]] as [number, number, string][]) { ctx.strokeStyle = c; ctx.lineWidth = wd * u; ctx.beginPath(); ctx.moveTo(wl.x - 3 * u, wl.y + dy * u); ctx.quadraticCurveTo(mid, wl.y + (dy + 1.4) * u, wr.x + 3 * u, wr.y + dy * u); ctx.stroke(); }
        else if (k.pat === 'fade') { const gf = ctx.createLinearGradient(0, sh.y + 15 * u, 0, wl.y + 1 * u); ctx.fillStyle = k.trim; gf.addColorStop(0, 'rgba(0,0,0,0)'); gf.addColorStop(1, k.trim); ctx.globalAlpha = 0.85; ctx.fillStyle = gf; ctx.fillRect(al.x - 3 * u, sh.y + 12 * u, hw * 2 + 6 * u, wl.y - sh.y); ctx.globalAlpha = 1; }
        // (the far side of him is in the shade whatever the cloth)
        const gs = ctx.createLinearGradient(sh.x - shW / 2, 0, sh.x + shW / 2, 0); gs.addColorStop(0.55, 'rgba(0,0,0,0)'); gs.addColorStop(1, 'rgba(0,0,0,0.22)'); ctx.fillStyle = gs; ctx.fillRect(al.x - 3 * u, top, hw * 2 + 6 * u, bot - top + 2 * u);
        ctx.lineCap = 'round';
      }
      const cv = (x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, w: number, cl: string, a: number) => { ctx.globalAlpha = a; ctx.strokeStyle = cl; ctx.lineWidth = w * u; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x1, y1, x2, y2); ctx.stroke(); };
      const dk = tone(k.jersey, 0.5), lt = tone(k.jersey, 1.22), mx = (al.x + ar.x) / 2, W2 = ar.x - al.x;
      // the chest over the ribs, the lats, and the cloth gathering where it is tucked in
      cv(al.x + W2 * 0.1, al.y + 4.6 * u, mx, al.y + 7.4 * u, ar.x - W2 * 0.08, al.y + 4.2 * u, 1.7, dk, 0.11);
      cv(al.x + W2 * 0.18, al.y - 2 * u, al.x + W2 * 0.1, al.y + 6 * u, wl.x + hipW * 0.14, wl.y, 2.2, lt, 0.32);
      cv(ar.x - W2 * 0.02, ar.y + 1 * u, ar.x - W2 * 0.14, ar.y + 8 * u, wr.x - hipW * 0.3, wr.y + 1 * u, 1.8, dk, 0.2);
      cv(ar.x - W2 * 0.22, ar.y + 9 * u, mx + W2 * 0.06, wr.y - 5 * u, wr.x - hipW * 0.56, wr.y + 1 * u, 1.2, dk, 0.17);
      cv(al.x + W2 * 0.3, al.y + 11 * u, wl.x + hipW * 0.36, wl.y - 5 * u, wl.x + hipW * 0.28, wl.y + 1 * u, 1.1, dk, 0.14);
      cv(wl.x - 1 * u, wl.y - 1.4 * u, mx, wl.y + 0.6 * u, wr.x + 1 * u, wr.y - 1.6 * u, 1.5, dk, 0.16);
      ctx.restore();
    } else poly(ctx, [[tl.x, tl.y], [tr.x, tr.y], [ar.x, ar.y], [wr.x + 0.6 * u, wr.y + 1.5 * u], [wl.x - 0.6 * u, wl.y + 1.5 * u], [al.x, al.y]], k.jersey);
    // armholes, collar
    limb(ctx, tl.x, tl.y, al.x, al.y, 1.4 * u, 1.4 * u, k.trim);
    limb(ctx, tr.x, tr.y, ar.x, ar.y, 1.4 * u, 1.4 * u, k.trim);
    const nx = sh.x + chest * u;
    if (view !== 'back') {
      oval(ctx, nx, sh.y + 0.5 * u, 2.8 * u, 3.4 * u, skinD, -1e9, sh.y + 3.8 * u);
      limb(ctx, nx - 3.4 * u, sh.y - 0.3 * u, nx, sh.y + 4.8 * u, 1.4 * u, 1.4 * u, k.trim);
      limb(ctx, nx + 3.4 * u, sh.y - 0.3 * u, nx, sh.y + 4.8 * u, 1.4 * u, 1.4 * u, k.trim);
    } else limb(ctx, nx - 3.6 * u, sh.y, nx + 3.6 * u, sh.y, 1.4 * u, 1.4 * u, k.trim);
    // waistband
    waist();
    // number (and the name on the back)
    if (o.num !== false && pose !== 'sit') {
      const big = view === 'back';
      const word = !big && k.word && u > 1.05 && (!yawed || w > 0.45) ? k.word : '', numC = k.num ?? k.trim, edgeC = k.edge ?? k.trim2;
      const ty = sh.y + (big ? 15 : k.word && u > 1.05 ? 15.6 : 13) * u + Math.sin(lean) * 2 * u;
      const pan = k.pat === 'side' ? aC * aC : 0;   // (side-on the panel is in the middle of him, the number out on the chest)
      const tx = sh.x + (yawed ? (chest * (big ? 0.6 : 0.9) + pan * cY * 1.5 * (big ? -1 : 1)) * u : side ? 1.5 * u * f : 0);
      const fs = Math.max(8, (big ? 13.5 : k.word && u > 1.05 ? 10.8 : 11.5) * u) * (o.crisp ? 1 : 1.24);
      ctx.font = o.crisp ? `800 ${fs}px "IBM Plex Sans", "Arial Narrow", system-ui, sans-serif` : `700 ${fs}px "Barlow Condensed", "Arial Narrow", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.save(); ctx.translate(tx, ty); ctx.rotate(Math.sin(lean) * f * sx * 0.55); ctx.scale(yawed ? 1 - (big ? 0.34 : 0.24) * aC - 0.14 * pan : side ? 0.88 : 1, 1); ctx.lineJoin = 'round';
      if (k.num ? u > 0.9 : u > 1.1 && Math.abs(lumHex(k.trim) - lumHex(k.trim2)) > 0.16) { ctx.strokeStyle = edgeC; ctx.lineWidth = Math.max(1, 1.2 * u); ctx.strokeText(String(b.num), 0, 0); }
      ctx.fillStyle = numC; ctx.fillText(String(b.num), 0, 0);
      if (word) { ctx.font = `700 ${5 * u}px "Barlow Condensed", "Arial Narrow", system-ui, sans-serif`; ctx.fillText(word, 0, -8.5 * u, 15.5 * u); }
      ctx.restore();
      if (big && o.name) { ctx.font = o.crisp ? `${Math.max(6, R(3.6 * u))}px ${o.font}` : `700 ${Math.max(7, 5.6 * u)}px "Barlow Condensed", "Arial Narrow", system-ui, sans-serif`; ctx.fillStyle = numC; ctx.fillText(o.name, tx, sh.y + 5.9 * u, 17 * u * (yawed ? 1 - 0.34 * aC : 1)); }
    }
  };

  // ---- draw back to front
  let lastArms: (() => void) | null = null;
  if (side) {
    drawArm(AB, true);
    drawLeg(LB, true);
    drawShorts(LB, true);
    drawLeg(LA, false);
    drawTorso();
    drawShorts(LA, false);
    waist();
  } else if (yawed && w < 0.9) {
    // half turned: the far side first. An arm he holds out in front of him is before his chest when he comes toward us, beyond him when he goes away
    const nearA = outOf(true).z >= 0, N = nearA ? { L: LA, A: AA, r: fA } : { L: LB, A: AB, r: fB }, D = nearA ? { L: LB, A: AB, r: fB } : { L: LA, A: AA, r: fA };
    const late = sY > 0 && Math.sin(D.r) > 0.5; if (!late) drawArm(D.A, true);
    drawLeg(D.L, true); drawShorts(D.L, w < 0.7); drawLeg(N.L, false); drawShorts(N.L, false); drawTorso();
    lastArms = () => { if (late) drawArm(D.A, false); drawArm(N.A, false); };
  } else {
    // seen from behind, hands held out in front of him are beyond his body
    if (view === 'back') { if (Math.sin(fB) > 0.4) drawArm(AB, false); if (Math.sin(fA) > 0.4) drawArm(AA, false); }
    drawLeg(LB, false); drawLeg(LA, false);
    drawShorts(LB, false); drawShorts(LA, false);
    drawTorso();
  }
  if (o.towel && view !== 'back') for (const so of [-1, 1]) { smoothLimb(ctx, [[sh.x + so * 3.2 * u, sh.y - 1.6 * u, 3.2 * u], [sh.x + so * 5 * u, sh.y + 5 * u, 3.9 * u], [sh.x + so * 5.2 * u, sh.y + 13 * u, 3.9 * u]], so > 0 ? shade(o.towel, 0.88) : o.towel, 0); }
  // neck and head
  {
    // the neck: from under the jaw down into the shoulders, wider at the bottom, in the shadow of the chin at the top
    const bk = view === 'back', nt = head.x - 1.1 * u * cY * (bk ? 0.5 : 1), nb = sh.x + chest * (bk ? 0.7 : 0.9) * u, ny = head.y + (bk ? 3.2 : 3.2 - 1.9 * aC) * uh, by = sh.y - 0.6 * u, wb = (side ? 2.9 : 3.1) * u, wt = (bk ? 2.75 : 2.75 - 0.45 * aC) * uh;
    const nk = (c: string, xa: number, xb: number) => {   // (at the bottom it goes into the collar: a V in front, straight across behind)
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(nt + xa * wt, ny); ctx.quadraticCurveTo(nb + xa * 2.5 * u, by - 2.4 * u, nb + xa * wb, by);
      if (!bk) ctx.lineTo(nb, sh.y + 3 * u); ctx.lineTo(nb + xb * wb, by); ctx.quadraticCurveTo(nb + xb * 2.5 * u, by - 2.4 * u, nt + xb * wt, ny); ctx.closePath(); ctx.fill();
    };
    nk(shade(skin, 0.88), -1, 1);
    if (!FLAT) { nk(skinD, 0.25, 1); if (view === 'front') { ctx.strokeStyle = shade(skin, 0.76); ctx.lineWidth = 0.5 * u; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(nt + 1.9 * u, sh.y - 3.4 * u); ctx.lineTo(nb + 0.7 * u, sh.y + 0.9 * u); ctx.moveTo(nt - 1.9 * u, sh.y - 3.4 * u); ctx.lineTo(nb - 0.7 * u, sh.y + 0.9 * u); ctx.stroke(); } }
    if (view !== 'back') oval(ctx, nt + 0.25 * u * cY, head.y + 5.2 * uh, wt * 0.96, 2.2 * uh, shade(skin, 0.66), head.y + 4.6 * uh);   // the chin's shadow
  }
  if (b.tee && view !== 'back') limb(ctx, sh.x - 2.6 * u, sh.y + 0.4 * u, sh.x + 2.6 * u, sh.y + 0.4 * u, 1.2 * u, 1.2 * u, b.tee);
  if (b.neckTat && view !== 'back') { const ink = shade(skin, 0.55); oval(ctx, sh.x + (side ? 1.2 * u * f : 1.2 * u), sh.y - 1.6 * u, 1.1 * u, 0.9 * u, ink); oval(ctx, sh.x + (side ? 0.2 * u * f : -1.4 * u), sh.y - 2.6 * u, 0.7 * u, 0.6 * u, ink); }
  if (side && Math.abs(hd) > 0.03 && !(o.look !== undefined && Math.cos(o.look * Math.PI / 180) * f < 0.85)) { ctx.save(); ctx.translate(head.x - 1.2 * u * f, head.y + 4.5 * uh); ctx.rotate(hd * f); drawHead(ctx, 1.2 * u * f, -4.5 * uh, uh, f, b, skin, skinD, skinL, k, view); ctx.restore(); }
  else if (o.look !== undefined && yawed) {   // his head is turned to what he looks at, whichever way the body goes
    const lr = o.look * Math.PI / 180, cL = Math.cos(lr), sL = Math.sin(lr), lv = Math.abs(sL) < 0.42 ? 'side' as const : sL > 0 ? 'front' as const : 'back' as const;
    drawHead(ctx, head.x + (cL - cY) * 0.9 * u, head.y, uh, Math.sign(cL) || f, b, skin, skinD, skinL, k, lv, lv === 'side' ? 0 : cL);
  } else drawHead(ctx, head.x, head.y, uh, o.headTo || f, b, skin, skinD, skinL, k, o.headTo ? 'side' : view, yawed && !side ? cY : 0);
  if (lastArms) (lastArms as () => void)(); else if (side) drawArm(AA, false); else { if (view !== 'back' || Math.sin(fB) <= 0.4) drawArm(AB, false); if (view !== 'back' || Math.sin(fA) <= 0.4) drawArm(AA, false); }
  return { front: AA.ha, back: AB.ha, head: { x: head.x, y: head.y - 8 * uh }, feet: [{ x: LA.an.x + 2 * u * cY, y: LA.an.y + 2.8 * u }, { x: LB.an.x + 2 * u * cY, y: LB.an.y + 2.8 * u }] };
}

function drawHead(ctx: Ctx, cx: number, cy: number, u: number, f: number, b: Body, skin: string, skinD: string, skinL: string, k: Kit, view: 'side' | 'front' | 'back', q = 0) {
  // (q: seen from the front or the back but turned – how far, and to which side)
  // a human head: a skull a little taller than wide, a jaw that narrows to the chin, the face lit from the upper left
  const rx = 5.5 * u, ry = 6.6 * u;
  const hc = b.hairColor, hcL = shade(hc, 1.35), hcD = shade(hc, 0.72);
  const style = b.hair;
  const side = view === 'side', back = view === 'back';
  const fx = side ? f : q;                                   // which way the face points
  const phi = Math.asin(Math.max(-0.95, Math.min(0.95, q))) * 0.86, sg = Math.sign(q) || 1, turned = Math.abs(q) > 0.12;
  /** a place on the face, from its middle: where it is on the turned head, and how much it is foreshortened */
  const on = (lat: number) => 5.5 * Math.sin(Math.asin(Math.max(-1, Math.min(1, lat / 5.5))) + phi) * u, thin = (lat: number) => Math.max(0.35, Math.cos(Math.asin(Math.max(-1, Math.min(1, lat / 5.5))) + phi) / Math.cos(Math.asin(lat / 5.5)));
  const jw = 0.82 + 0.12 * (b.build ?? 0.5);                 // a heavier man has a heavier jaw
  const shadow = shade(skin, 0.84), deep = shade(skin, 0.7), hi = shade(skin, 1.09);
  // hair mass behind the head
  if (style === 'afro' || style === 'fro') oval(ctx, cx - 0.6 * u * fx, cy - 2.4 * u, rx + 2.6 * u, ry + 1.2 * u, hc);
  if (style === 'dreads') for (let i = 0; i < 7; i++) { const sxx = side ? -f * (1.2 + i * 0.85) : (i - 3) * 1.8; limb(ctx, cx + sxx * u, cy - 3 * u, cx + sxx * 1.12 * u, cy + (5.5 + (i % 3) * 1.6) * u, 1.6 * u, 1.3 * u, i % 2 ? hcD : hc); }
  // the skull and the jaw (one path), filled, then the shadow side clipped from it
  const head = () => {
    ctx.beginPath();
    if (side) {
      const F = (x: number) => cx + f * x;
      ctx.moveTo(F(-rx * 0.95), cy - 0.5 * u);
      ctx.bezierCurveTo(F(-rx * 1.05), cy - ry * 1.15, F(rx * 0.95), cy - ry * 1.2, F(rx * 0.98), cy - 2.2 * u);   // crown to brow
      ctx.quadraticCurveTo(F(rx * 1.06), cy - 1.5 * u, F(rx * 0.93), cy - 0.7 * u);                           // the brow ridge over the eye socket
      ctx.quadraticCurveTo(F(rx * 1.02), cy + 0.2 * u, F(rx + 1.35 * u), cy + 1.9 * u);                         // the bridge down to the tip
      ctx.quadraticCurveTo(F(rx + 1.5 * u), cy + 2.5 * u, F(rx + 0.4 * u), cy + 2.65 * u);                       // the nostril underneath
      ctx.quadraticCurveTo(F(rx * 0.98), cy + 3.1 * u, F(rx + 0.35 * u), cy + 3.55 * u);                         // the philtrum to the upper lip
      ctx.lineTo(F(rx * 0.99), cy + 3.95 * u);                                                                   // between the lips
      ctx.quadraticCurveTo(F(rx + 0.4 * u), cy + 4.35 * u, F(rx * 0.95), cy + 4.85 * u);                         // the lower lip
      ctx.quadraticCurveTo(F(rx * 0.86), cy + 5.1 * u, F(rx * 0.92 * jw), cy + 5.6 * u);                         // the chin's crease and point
      ctx.quadraticCurveTo(F(rx * 0.95 * jw), cy + 6.1 * u, F(rx * 0.7 * jw), cy + 6.2 * u);
      ctx.quadraticCurveTo(F(rx * 0.1), cy + 6.4 * u, F(-rx * 0.35), cy + 4.6 * u);                              // under the jaw to its angle
      ctx.lineTo(F(-rx * 0.62), cy + 1.6 * u);
      ctx.closePath();
    } else {
      ctx.moveTo(cx - rx, cy - 0.4 * u);
      ctx.bezierCurveTo(cx - rx * 1.02, cy - ry * 1.22, cx + rx * 1.02, cy - ry * 1.22, cx + rx, cy - 0.4 * u);
      const ch = back ? 0 : q * 2 * u;   // the chin goes with the face
      ctx.bezierCurveTo(cx + rx * 0.98, cy + 2.4 * u, cx + rx * 0.8 * jw + ch * (q > 0 ? 0.35 : 1), cy + 4.6 * u, cx + 1.6 * u + ch, cy + 6.3 * u);
      ctx.quadraticCurveTo(cx + ch, cy + 6.8 * u, cx - 1.6 * u + ch, cy + 6.3 * u);
      ctx.bezierCurveTo(cx - rx * 0.8 * jw + ch * (q < 0 ? 0.35 : 1), cy + 4.6 * u, cx - rx * 0.98, cy + 2.4 * u, cx - rx, cy - 0.4 * u);
      ctx.closePath();
    }
  };
  head(); ctx.fillStyle = skin; ctx.fill();
  ctx.save(); head(); ctx.clip();
  if (back) { ctx.fillStyle = shadow; ctx.fillRect(cx, cy - ry * 1.4, rx * 1.3, ry * 2.6); }
  else if (side) {
    // the far side of the skull and under the cheekbone in shadow, the forehead and the cheek catching the light
    ctx.fillStyle = shadow; ctx.beginPath(); ctx.ellipse(cx - f * rx * 0.55, cy + 1 * u, rx * 0.75, ry * 1.1, 0, 0, Math.PI * 2); ctx.fill();
    oval(ctx, cx + f * rx * 0.35, cy + 2.6 * u, rx * 0.42, 1.2 * u, shade(skin, 0.92));
    oval(ctx, cx + f * rx * 0.45, cy - 3.6 * u, rx * 0.4, 1.3 * u, hi);
    oval(ctx, cx + f * rx * 0.55, cy + 1.2 * u, 1.3 * u, 0.9 * u, hi);
  } else {
    ctx.fillStyle = shadow; ctx.beginPath(); ctx.ellipse(cx + rx * 0.95, cy + 0.6 * u, rx * 0.55, ry * 1.2, 0, 0, Math.PI * 2); ctx.fill();
    oval(ctx, cx - rx * 0.35, cy - 3.8 * u, rx * 0.42, 1.3 * u, hi);                  // forehead
    oval(ctx, cx - rx * 0.5, cy + 1.6 * u, 1.3 * u, 1.0 * u, hi);                     // cheekbone
    oval(ctx, cx + rx * 0.45, cy + 2.8 * u, 1.3 * u, 1.6 * u, shade(skin, 0.9));      // under the far cheekbone
    oval(ctx, cx, cy + 6.4 * u, 1.9 * u, 0.6 * u, shade(skin, 0.9));                  // under the chin
  }
  ctx.restore();
  // ears
  if (side) { oval(ctx, cx - f * 1.4 * u, cy + 0.9 * u, 1.15 * u, 1.85 * u, shadow); oval(ctx, cx - f * 1.3 * u, cy + 1.0 * u, 0.5 * u, 0.95 * u, deep); }
  else if (turned) { const ex = cx + (back ? sg : -sg) * rx * Math.cos(phi) * (back ? 0.9 : 0.86); oval(ctx, ex, cy + 0.9 * u, 1.1 * u, 1.8 * u, back || ex > cx ? shadow : skinD); oval(ctx, ex + 0.1 * u, cy + 1 * u, 0.5 * u, 0.95 * u, deep); }
  else if (!back) { oval(ctx, cx - rx - 0.2 * u, cy + 0.8 * u, 1.0 * u, 1.75 * u, skin); oval(ctx, cx + rx + 0.2 * u, cy + 0.8 * u, 1.0 * u, 1.75 * u, shadow); }
  else { oval(ctx, cx - rx - 0.2 * u, cy + 0.8 * u, 1.0 * u, 1.75 * u, shadow); oval(ctx, cx + rx + 0.2 * u, cy + 0.8 * u, 1.0 * u, 1.75 * u, shadow); }
  // hair: a cap following the skull down to the hairline (over the ears at the back and the sides)
  // the hairline runs round the head – forehead, temple, sideburn, over the ear, down to the nape – and we see the part of it that is on our side
  const Phi = side ? f * Math.PI / 2 : back ? Math.PI - phi : phi;
  const brd = b.facial === 'beard' || b.facial === 'longbeard';   // (the sideburns run into the beard)
  const LN = (th: number, line: number, temple: number, nape: number) => {
    const a = Math.abs(Math.atan2(Math.sin(th), Math.cos(th))) * 180 / Math.PI;
    const K: [number, number][] = [[0, -line - 0.2], [28, -line - 0.55], [54, -line * 0.92], [66, -1.9], [71, brd ? 2.6 : temple ? 0.2 : -1.9], [84, brd ? 2.9 : temple ? 0.4 : -1.9], [91, -1.5], [112, -1.5], [122, 0.1], [142, nape - 0.5], [180, nape]];
    for (let i = 1; i < K.length; i++) if (a <= K[i][0]) { const t = (a - K[i - 1][0]) / (K[i][0] - K[i - 1][0]), e = t * t * (3 - 2 * t); return K[i - 1][1] + (K[i][1] - K[i - 1][1]) * e; }
    return nape;
  };
  const cap = (lift: number, lineU: number, temple = 1, nape = 2.7) => {
    const line = lineU / u, X2 = rx + 0.35 * u, l = lift + 0.6 * u, N = u > 0.8 ? 18 : 11, XL = side && f < 0 ? rx * 0.9 : X2, XR = side && f > 0 ? rx * 0.9 : X2;   // (over the forehead it lies close)
    const yL = cy + LN(-Math.PI / 2 - Phi, line, temple, nape) * u, yR = cy + LN(Math.PI / 2 - Phi, line, temple, nape) * u;
    ctx.fillStyle = hc; ctx.beginPath();
    ctx.moveTo(cx - XL * (yL > cy + u ? 0.95 : 1), yL); ctx.lineTo(cx - XL, Math.min(yL, cy - 0.5 * u));
    ctx.bezierCurveTo(cx - X2 * 1.03, cy - ry * 1.18 - l, cx + X2 * 1.03, cy - ry * 1.18 - l, cx + XR, Math.min(yR, cy - 0.5 * u)); ctx.lineTo(cx + XR * (yR > cy + u ? 0.95 : 1), yR);
    for (let i = 1; i < N; i++) { const t = Math.PI / 2 - Math.PI * i / N; ctx.lineTo(cx + (t > 0 ? XR : XL) * Math.sin(t), cy + LN(t - Phi, line, temple, nape) * u); }
    ctx.closePath(); ctx.fill();
    // the side away from the light, and a sheen where it hits
    if (!FLAT) { ctx.save(); ctx.clip(); ctx.globalAlpha = 0.55; ctx.fillStyle = hcD; ctx.beginPath(); ctx.ellipse(cx + rx * 1.05, cy - 0.5 * u, rx * 0.62, ry * 1.25, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 0.5; ctx.fillStyle = hcL; ctx.beginPath(); ctx.ellipse(cx - rx * 0.34, cy - ry * 0.86 - lift, rx * 0.42, 0.95 * u, -0.28, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
  };
  /** curls: one row along the outline of the hair, another inside it */
  const clumps = (n: number, r: number, far = 0.5) => {
    const c3 = [hc, shade(hc, 0.82), shade(hc, 1.16)];
    for (let i = 0; i < n; i++) { const a = Math.PI * (0.03 + 0.94 * i / (n - 1)); oval(ctx, cx - Math.cos(a) * (rx + far * u) - fx * 0.3 * u, cy - 1.7 * u - Math.sin(a) * (ry - 0.5 * u + far * u), r * u, r * 0.94 * u, c3[i % 3]); }
    if (u > 0.8) for (let i = 0; i < n - 1; i++) { const a = Math.PI * (0.1 + 0.8 * i / (n - 2)); oval(ctx, cx - Math.cos(a) * (rx - 1.7 * u) - fx * 0.3 * u, cy - 2.6 * u - Math.sin(a) * (ry - 3.2 * u), r * 0.86 * u, r * 0.8 * u, c3[(i + 2) % 3]); }
  };
  /** braids along the skull, from the forehead over the top to the back */
  const rows = () => {
    ctx.strokeStyle = hcL; ctx.lineWidth = 0.42 * u; ctx.lineCap = 'round'; ctx.beginPath(); const sP = Math.sin(Phi), cP = Math.cos(Phi);
    for (let i = -3; i <= 3; i++) { const lat = i * 0.25, m = Math.sqrt(1 - lat * lat); let on2 = false; for (let a = 0.5; a < 2.9; a += 0.3) { const fw = m * Math.cos(a), up = m * Math.sin(a), dz = fw * cP - lat * sP; const px = cx + (rx - 0.2 * u) * (lat * cP + fw * sP), py = cy - 0.9 * u - (ry - 1.4 * u) * up; if (dz < -0.06) { on2 = false; continue; } if (on2) ctx.lineTo(px, py); else ctx.moveTo(px, py); on2 = true; } }
    ctx.stroke();
  };
  switch (style) {
    case 'bald': oval(ctx, cx - (fx || -0.6) * 1.4 * u, cy - 4.9 * u, 1.8 * u, 0.8 * u, hi); break;
    case 'afro': case 'fro': cap(1.5 * u, 2.5 * u, 1, 3.1); clumps(u > 0.8 ? 11 : 8, 1.6, 1.5); break;
    case 'dreads': cap(0.5 * u, 2.4 * u); for (let i = 0; i < 5; i++) limb(ctx, cx + (i - 2) * 2 * u, cy - ry - 0.2 * u, cx + (i - 2) * 2.2 * u - fx * 1.2 * u, cy - 3 * u, 0.6 * u, 0.6 * u, hcD); break;
    case 'cornrows': cap(-0.1 * u, 3.2 * u); rows(); break;
    case 'flattop': cap(0, 3 * u); ctx.fillStyle = hc; ctx.fillRect(cx - rx * 0.92, cy - ry - 2.6 * u, rx * 1.84, 3.4 * u); oval(ctx, cx, cy - ry - 2.5 * u, rx * 0.9, 0.5 * u, hcL); break;
    case 'spiky': case 'quiff': cap(0.6 * u, 2.8 * u); for (let i = 0; i < 4; i++) limb(ctx, cx + (i - 1.5) * 2 * u, cy - ry + 0.6 * u, cx + (i - 1.2) * 2 * u + fx * 1.1 * u, cy - ry - 1.8 * u, 1.6 * u, 0.6 * u, i % 2 ? hcL : hc); break;
    case 'bun': cap(0, 3 * u); oval(ctx, cx - fx * 1.6 * u, cy - ry - 1.4 * u, 2.2 * u, 2 * u, hc); oval(ctx, cx - fx * 2 * u, cy - ry - 1.9 * u, 0.8 * u, 0.6 * u, hcL); break;
    case 'mop': case 'curly': cap(0.5 * u, 2.3 * u); clumps(u > 0.8 ? 11 : 8, 1.5); break;
    case 'parted': cap(0.3 * u, 2.8 * u); limb(ctx, cx + (fx || 0.4) * 1.4 * u, cy - ry + 0.5 * u, cx + (fx || 0.4) * 0.6 * u, cy - ry + 2.4 * u, 0.4 * u, 0.4 * u, back ? hcD : shade(hc, 1.6)); break;
    case 'buzz': case 'fade': {
      // short on top, faded to skin on the sides
      cap(-0.3 * u, 3.4 * u, 0, 1.6);
      if (!back) {
        // the faded sides: a shadow of hair over the temples and above the ears, never across the face
        ctx.save(); ctx.globalAlpha = 0.45;
        if (turned) { const ex = cx - sg * rx * Math.cos(phi) * 0.86; oval(ctx, ex + sg * 0.4 * u, cy - 1.2 * u, 1.3 * u, 1.9 * u, hc); }
        else if (side) oval(ctx, cx - f * rx * 0.3, cy - 0.9 * u, rx * 0.75, ry * 0.5, hc, cy - 2.6 * u, cy + 0.4 * u, f > 0 ? -1e9 : cx + 0.6 * u, f > 0 ? cx - 0.6 * u : 1e9);
        else { oval(ctx, cx - rx * 0.9, cy - 1 * u, 0.9 * u, 1.8 * u, hc); oval(ctx, cx + rx * 0.9, cy - 1 * u, 0.9 * u, 1.8 * u, hc); }
        ctx.restore();
      }
      break;
    }
    default: cap(0.2 * u, 3 * u);
  }
  if (b.tips && !['bald', 'buzz', 'fade'].includes(style)) oval(ctx, cx, cy - ry * 0.8, rx * 0.85, ry * 0.32, b.tips, -1e9, cy - ry * 0.6);
  if (b.band) {
    const bc = b.bandColor === 'team' ? (k.jersey === '#f4f4f4' || k.jersey === '#ffffff' ? k.trim : k.jersey) : b.bandColor ?? '#f4f4f4';
    limb(ctx, cx - rx - 0.2 * u, cy - 3.3 * u, cx + rx + 0.2 * u, cy - 3.3 * u, 1.7 * u, 1.7 * u, bc);
    if (b.ninja) { const bx = side ? cx - f * (rx + 0.2 * u) : cx + (back ? 0 : rx * 0.9); limb(ctx, bx, cy - 3.3 * u, bx - (side ? f : 0.4) * 2.6 * u, cy - 0.6 * u, 1.0 * u, 0.6 * u, bc); limb(ctx, bx, cy - 3.3 * u, bx - (side ? f : 0.4) * 1.8 * u, cy + 0.4 * u, 0.9 * u, 0.5 * u, shade(bc, 0.85)); }
  }
  if (back) return;
  // the face: brows, almond eyes under a shadowed brow, the nose by its shading, lips
  const brow = shade(hc === '#9a9a9a' ? '#5a5a5a' : hc, 0.8);
  const eye = (ex: number, w = 1, far = false) => {
    oval(ctx, ex, cy - 0.35 * u, 1.35 * u * w, 0.95 * u, far ? shade(skin, 0.78) : shadow);      // the socket
    oval(ctx, ex, cy - 0.15 * u, 1.05 * u * w, 0.62 * u, '#f4efe7');                             // the white
    const ix = ex + (side ? f * 0.3 * u : 0.05 * u);
    oval(ctx, ix, cy - 0.14 * u, 0.56 * u * w, 0.58 * u, '#24150d');                               // the iris
    limb(ctx, ex - 1.05 * u * w, cy - 0.68 * u, ex + 1.05 * u * w, cy - 0.74 * u, 0.36 * u, 0.34 * u, shade(skin, 0.4));   // upper lid
    rect(ctx, ix - 0.28 * u, cy - 0.42 * u, 0.26 * u, 0.26 * u, '#ffffff');                     // a catch-light
    limb(ctx, ex - (side ? f * 1.1 : 1.3) * u * w, cy - 1.55 * u, ex + (side ? f * 1.2 : 1.3) * u * w, cy - (side ? 1.9 : 1.75) * u, 0.75 * u, 0.5 * u, brow);
  };
  if (side) eye(cx + f * 3.4 * u, 0.8); else if (turned) { for (const l of [-2.2, 2.2]) if (Math.abs(on(l)) < 4.75 * u) eye(cx + on(l), Math.min(thin(l), Math.max(0.3, (5.3 - Math.abs(on(l)) / u) / 1.35)), l * q > 0); } else { eye(cx - 2.2 * u); eye(cx + 2.2 * u, 1, true); }
  if (b.goggles) { limb(ctx, cx - rx, cy - 0.3 * u, cx + rx, cy - 0.3 * u, 2.6 * u, 2.6 * u, '#1d1d22'); if (side) oval(ctx, cx + f * 3.3 * u, cy - 0.3 * u, 1.6 * u, 1.3 * u, '#7fb6d9'); else for (const l of [-2.2, 2.2]) oval(ctx, cx + on(l), cy - 0.3 * u, 1.55 * u * thin(l), 1.25 * u, '#7fb6d9'); }
  // nose: a lit bridge, a shadow down its far side, nostrils
  if (side) { oval(ctx, cx + f * (rx + 0.5 * u), cy + 2.3 * u, 0.6 * u, 0.4 * u, deep); limb(ctx, cx + f * (rx - 0.2 * u), cy - 0.2 * u, cx + f * (rx + 0.9 * u), cy + 1.7 * u, 0.4 * u, 0.4 * u, hi); }
  else if (turned) {
    // half turned: the nose stands out to the side he looks
    const n0 = cx + on(0), n1 = cx + 6.9 * Math.sin(phi) * u;
    limb(ctx, n0 - sg * 0.1 * u, cy - 0.3 * u, n1, cy + 1.8 * u, 0.7 * u, 1.1 * u, hi);
    limb(ctx, n0 + sg * 0.75 * u, cy + 0.2 * u, n1 + sg * 0.55 * u, cy + 1.9 * u, 0.35 * u, 0.5 * u, shadow);
    oval(ctx, n1 - sg * 0.35 * u, cy + 2.4 * u, 0.5 * u, 0.28 * u, deep);
  } else {
    limb(ctx, cx - 0.2 * u, cy - 0.2 * u, cx - 0.3 * u, cy + 1.9 * u, 0.45 * u, 0.55 * u, hi);
    limb(ctx, cx + 0.6 * u, cy + 0.2 * u, cx + 0.9 * u, cy + 2.1 * u, 0.6 * u, 0.8 * u, shadow);
    oval(ctx, cx - 0.7 * u, cy + 2.45 * u, 0.42 * u, 0.26 * u, deep); oval(ctx, cx + 0.7 * u, cy + 2.45 * u, 0.42 * u, 0.26 * u, deep);
  }
  const fac = b.facial;
  const mx = side ? cx + f * (rx - 0.75 * u) : cx + 5.9 * Math.sin(phi) * u, mw = side ? 1.05 * u : 2.0 * u * Math.cos(phi), my = cy + 3.9 * u;
  // facial hair follows the jaw (clipped to the head's outline)
  ctx.save(); head(); ctx.clip();
  if (fac === 'beard' || fac === 'longbeard') {
    ctx.fillStyle = hc; ctx.beginPath();
    if (side) { ctx.moveTo(cx - f * rx * 0.2, cy + 0.6 * u); ctx.lineTo(cx + f * rx * 0.6, cy + 2.2 * u); ctx.lineTo(cx + f * rx * 1.2, cy + 3.2 * u); ctx.lineTo(cx + f * rx * 1.2, cy + 9 * u); ctx.lineTo(cx - f * rx * 0.8, cy + 9 * u); ctx.closePath(); }
    else { ctx.moveTo(cx - rx * 1.1, cy + 0.6 * u); ctx.lineTo(cx - rx * 0.55, cy + 2.4 * u); ctx.lineTo(cx + rx * 0.55, cy + 2.4 * u); ctx.lineTo(cx + rx * 1.1, cy + 0.6 * u); ctx.lineTo(cx + rx * 1.1, cy + 9 * u); ctx.lineTo(cx - rx * 1.1, cy + 9 * u); ctx.closePath(); }
    ctx.fill();
    oval(ctx, mx, my + 0.3 * u, mw * 0.9, 0.9 * u, shade(skin, 0.75));   // the mouth shows through
  } else if (fac === 'stubble') { ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = hc; ctx.fillRect(cx - rx * 1.2, cy + 2.4 * u, rx * 2.4, 6 * u); ctx.restore(); }
  ctx.restore();
  if (fac === 'longbeard') { ctx.fillStyle = hc; ctx.beginPath(); ctx.ellipse(cx + fx * 1.9 * u, cy + 6.4 * u, (side ? 2.6 : 3.4) * u, 2.2 * u, 0, 0, Math.PI * 2); ctx.fill(); }
  if (fac === 'goatee' || fac === 'chin') oval(ctx, side ? cx + fx * (rx * 0.75) : cx + 4.6 * Math.sin(phi) * u, cy + 5.5 * u, 1.5 * u, 1.2 * u, hc);
  if (fac === 'mustache' || fac === 'goatee' || fac === 'beard' || fac === 'longbeard') limb(ctx, mx - mw * 0.7, my - 0.5 * u, mx + mw * 0.7, my - 0.5 * u, 0.7 * u, 0.7 * u, hc);
  // lips: a dark line between them, a fuller lower lip in light
  const lipD = shade(skin, 0.55), lipL = mixHex(shade(skin, 0.86), '#b8605a', 0.22);
  oval(ctx, mx, my + 0.55 * u, mw * 0.5, 0.36 * u, lipL);
  limb(ctx, mx - mw * 0.55, my + 0.15 * u, mx + mw * 0.55, my + 0.15 * u, 0.32 * u, 0.32 * u, lipD);
  if (b.mouthguard) oval(ctx, mx + (side ? f * mw * 0.5 : mw * 0.5), my + 0.3 * u, 0.8 * u, 0.5 * u, '#f6f6f2');
}

const mixHex = (a: string, b: string, t: number) => {
  if (!a.startsWith('#') || !b.startsWith('#')) return a;
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t).toString(16).padStart(2, '0');
  return `#${ch(16)}${ch(8)}${ch(0)}`;
};

/** The player with a dark pixel outline (drawn through an off-screen buffer). */
let bufA: HTMLCanvasElement | null = null, bufB: HTMLCanvasElement | null = null;
/** After a one-off big figure (a portrait, a bust): give the shared buffers back their everyday size. */
export function shrinkAthleteBuffers() { if (bufA) { bufA.width = 1; bufA.height = 1; bufB!.width = 1; bufB!.height = 1; } }
/** How much light to draw on a figure's edges (a slow phone gets less of it): 2 both sides, 1 the bright one, 0 none. */
export const LOD = { edge: 2 };
export function drawAthleteOutlined(ctx: Ctx, X: number, Y: number, o: AthOpts, line = 'rgba(20,14,12,0.62)'): Hands {
  if (typeof document === 'undefined') return drawAthlete(ctx, X, Y, o);
  const W = Math.ceil(o.H * (o.crisp ? 2.2 : 1.4)) + 8, Hh = Math.ceil(o.H * (o.crisp ? 1.9 : 1.45)) + 8;
  if (!bufA) { bufA = document.createElement('canvas'); bufB = document.createElement('canvas'); }
  for (const c of [bufA, bufB!]) if (c.width < W || c.height < Hh) { c.width = Math.max(c.width, W); c.height = Math.max(c.height, Hh); }
  const a = bufA.getContext('2d')!, bb = bufB!.getContext('2d')!;
  a.setTransform(1, 0, 0, 1, 0, 0); a.clearRect(0, 0, W, Hh);
  const ox = Math.round(W / 2), oy = Hh - 4;
  const fx = X - Math.round(X), fy = Y - Math.round(Y);
  let hands: Hands;
  if (o.crisp) { a.save(); a.translate(ox + fx, 0); a.scale(1.18, 1); hands = drawAthlete(a, 0, oy + fy, o); a.restore(); const wx = (p: { x: number; y: number }) => ({ x: ox + fx + p.x * 1.18, y: p.y }); hands = { front: wx(hands.front), back: wx(hands.back), head: wx(hands.head) }; }
  else hands = drawAthlete(a, ox + fx, oy + fy, o);
  if (o.light && !o.crisp) {
    a.globalCompositeOperation = 'source-atop';
    const lg = a.createLinearGradient(0, oy - o.H * 1.05, 0, oy);
    lg.addColorStop(0, 'rgba(255,248,230,0.16)'); lg.addColorStop(0.4, 'rgba(255,248,230,0)'); lg.addColorStop(1, 'rgba(34,14,2,0.24)');
    a.fillStyle = lg; a.fillRect(0, 0, W, Hh);
    // the rig above and behind him draws a bright edge on his head, shoulders and arms; the side away from it falls off
    const e = Math.max(1.1, o.H / 104);
    for (const [dx, dy, col, al] of ([[e * 0.9, e * 1.15, '#fff3da', 0.6], [-e * 1.25, -e * 0.5, '#160b08', 0.36]] as [number, number, string, number][]).slice(0, LOD.edge)) {
      bb.setTransform(1, 0, 0, 1, 0, 0); bb.globalCompositeOperation = 'source-over'; bb.clearRect(0, 0, W, Hh);
      bb.drawImage(bufA, 0, 0, W, Hh, 0, 0, W, Hh);
      bb.globalCompositeOperation = 'destination-out'; bb.drawImage(bufA, 0, 0, W, Hh, dx, dy, W, Hh);
      bb.globalCompositeOperation = 'source-in'; bb.fillStyle = col; bb.fillRect(0, 0, W, Hh);
      a.globalAlpha = al; if (dx > 0) a.globalCompositeOperation = 'overlay'; a.drawImage(bufB!, 0, 0, W, Hh, 0, 0, W, Hh); a.globalAlpha = 1; a.globalCompositeOperation = 'source-atop';
    }
    a.globalCompositeOperation = 'source-over';
  }
  if (o.crisp) {
    // pixel art: every pixel either there or not (no soft anti-aliased edges)
    const im = a.getImageData(0, 0, W, Hh), px = im.data;
    for (let i = 3; i < px.length; i += 4) px[i] = px[i] < 110 ? 0 : 255;
    a.putImageData(im, 0, 0);
  }
  bb.setTransform(1, 0, 0, 1, 0, 0); bb.globalCompositeOperation = 'source-over'; bb.clearRect(0, 0, W, Hh);
  bb.drawImage(bufA, 0, 0, W, Hh, 0, 0, W, Hh);   // only the part in use (the buffers grow to the largest figure ever drawn)
  bb.globalCompositeOperation = 'source-in'; bb.fillStyle = line; bb.fillRect(0, 0, W, Hh);
  bb.globalCompositeOperation = 'source-over';
  const x0 = Math.round(X) - ox, y0 = Math.round(Y) - oy;
  const t = Math.max(1, Math.round(o.H / 130));   // a fine contour, not a cartoon's ink line
  for (const [dx, dy] of [[-t, 0], [t, 0], [0, -t], [0, t]]) ctx.drawImage(bufB!, 0, 0, W, Hh, x0 + dx, y0 + dy, W, Hh);
  ctx.drawImage(bufA, 0, 0, W, Hh, x0, y0, W, Hh);
  const sh = (p: { x: number; y: number }) => ({ x: p.x + x0, y: p.y + y0 });
  return { front: sh(hands.front), back: sh(hands.back), head: sh(hands.head), feet: hands.feet?.map(sh) };
}
