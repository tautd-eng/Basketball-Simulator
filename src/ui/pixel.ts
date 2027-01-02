// Retro pixel-art court. It plays a game back on a broadcast timeline (see
// timeline.ts): every possession is staged from the play-by-play — how the
// ball came in (inbound, outlet, steal, offensive rebound), the bring-up,
// ball movement while the shot clock runs, and the final action that the
// event implies (pick and roll, isolation, post-up, drive and kick, coming off
// a screen, backdoor cut, fast break, putback). Situational calls from the
// engine (milking the clock, holding for the last shot, 2-for-1, intentional
// fouls) change how the possession is played. Players accelerate and steer
// toward their targets; defenders guard their man, help, close out and box out.
import { lastOf } from './names';
import type { PbpEv } from '../engine/game';
import { hash01 } from '../rng';
import { Timeline } from './timeline';
import { emblemURL, eraColors, splitName } from './emblem';
import { makeKit } from './kits';
import { Crew, RefMan, RefScene } from './refs';
import { SOUND } from './sound';
import { drawAthleteOutlined as drawAthlete, strideOf, slideOf, SLIDES, LOD, shrinkAthleteBuffers, shade, lumHex, Body, Hands, AthPose, Kit } from './athlete';
import { AZ, AXC, AFX, AFY, AYF, VZ, AFONT, aproj, depthScale, renderCourt, floorTexture, renderStands, renderEnd, renderGloss, ballPic, softShadow, VX0, VX1, Layer, Stands, End } from './arena';

export const VW = 320, VH = 180;
const BAR_H = 40;   // the broadcast bar along the bottom (score, clock, the play call), in screen pixels
const S = 2; // drawn at 2× so text and overlays stay crisp
const MOVES = new Set(['PULL-UP', 'ATTACKS', 'DRIVES', 'STEP-BACK', 'HESI', 'BEHIND THE BACK', 'IN-AND-OUT', 'EUROSTEP', 'SPIN MOVE', 'SIDE-STEP', 'PUMP FAKE', 'UP AND UNDER', 'REVERSE', 'CROSSOVER', 'BEATS HIS MAN', 'ATTACKS THE CLOSEOUT', 'FADEAWAY', 'SEALS HIM']);
const Z = 1.4; // broadcast camera zoom: follows the ball across the court
// the board (the view that is not the arena): the whole floor seen from straight above, players as big-headed busts
const BOARD = true, BZ = 1.35, BSC = 3.25, BOX = (320 - 94 * BSC) / 2, BOY = (180 - 50 * BSC) / 2 + 1;
const FAR_Y = 74, NEAR_Y = 168, FAR_L = 50, FAR_R = 270, NEAR_L = 6, NEAR_R = 314;
const LEN = 94, WID = 50;

// Team colours (franchise id → [primary, secondary]). Plain colours, no marks.
const COLORS: Record<string, [string, string]> = {
  ATL: ['#c8102e', '#fdb927'], BOS: ['#007a33', '#ba9653'], BRK: ['#1f2a44', '#c8102e'], CHA: ['#1d8cab', '#f26532'],
  CHI: ['#ce1141', '#111111'], CLE: ['#6f263d', '#ffb81c'], DAL: ['#0064b1', '#8d9093'], DEN: ['#0e2240', '#fec524'],
  DET: ['#1d42ba', '#c8102e'], GSW: ['#1d428a', '#ffc72c'], HOU: ['#ce1141', '#c4ced4'], IND: ['#002d62', '#fdbb30'],
  LAC: ['#1d428a', '#c8102e'], LAL: ['#552583', '#fdb927'], MEM: ['#2b3a6b', '#5d76a9'], MIA: ['#98002e', '#111111'],
  MIL: ['#00471b', '#eee1c6'], MIN: ['#0c2340', '#78be20'], NOP: ['#00788c', '#4b2f87'], NYK: ['#006bb6', '#f58426'],
  OKC: ['#007ac1', '#ef3b24'], ORL: ['#0077c0', '#111111'], PHI: ['#006bb6', '#ed174c'], PHO: ['#5a2d81', '#e56020'],
  POR: ['#c8102e', '#111111'], SAC: ['#5a2d81', '#63727a'], SAS: ['#2a2a2a', '#c4ced4'], TOR: ['#753bbd', '#ce1141'],
  UTA: ['#3e2680', '#f9a01b'], WAS: ['#c8102e', '#002b5c'],
};
export const teamColor = (tid: string) => COLORS[tid] ?? ['#666666', '#bbbbbb'];

const SKIN = ['#5b3a29', '#7a4b33', '#9c6644', '#c68863', '#e0ac85', '#f1c9a5'];
const HAIR = ['#1b1410', '#1b1410', '#3b2414', '#6b4a2b', '#c9a35b', null];

export interface CourtTeam { tid: string; abbr: string }
export interface CourtOpts {
  home: CourtTeam; away: CourtTeam;
  names: Record<string, string>;
  side: Record<string, 'h' | 'a'>;
  pos: Record<string, number>; // 1 (PG) … 5 (C)
  style?: 'classic' | 'arena';  // arena: flat broadcast court with big sprites, benches and a score bug
  looks?: Record<string, Look>; // per player: skin, hair, number
  orbReset?: number;            // shot clock after an offensive rebound (24, or 14 from 2018–19)
  season?: number;
  homeName?: string;            // full team name (painted on the baselines)
  awayName?: string;
  occ?: { title: string; line: string; finals: boolean; clinch: { h: boolean; a: boolean } };   // a playoff game: the round, the series, who can close it out
}
export interface Look extends Body { face?: string; ovr?: number; ath?: number; tz?: number; az?: number; def?: number; arch?: string; zs?: Record<string, number> }

type Side = 'h' | 'a';
type Pose = 'fall' | 'stumble' | 'stand' | 'run' | 'shoot' | 'jump' | 'stance' | 'celebrate' | 'rest' | 'dribble' | 'gather' | 'layup' | 'dunk' | 'hang' | 'hook' | 'block' | 'contest' | 'pass' | 'screen' | 'boxout' | 'reb' | 'follow' | 'fade' | 'goggles' | 'flex' | 'dismay' | 'windmill' | 'tomahawk' | 'fadekick' | 'shh' | 'nightnight' | 'shimmy' | 'land' | 'bpass' | 'shootlow' | 'swipe' | 'chin' | 'triple' | 'protect' | 'backdown' | 'poke' | 'ready' | 'hips' | 'loose';
type Beh =
  | { k: 'spot' }
  | { k: 'guard'; man: string; tight: number }
  | { k: 'back'; man: string; slot: number }
  | { k: 'follow'; pid: string; dx: number; dd: number }
  | { k: 'box'; man: string }
  | { k: 'mark'; pid: string; dist: number }
  | { k: 'arrive'; carry?: { x: number; d: number }; x: number; d: number; at: number }  // get to a spot by a deadline (broadcast time)
  | { k: 'zone'; slot: number; side: Side };           // 2-3 zone: guards a part of the floor, not a man
interface PSprite {
  pid: string; side: Side; x: number; d: number; vx: number; vd: number; tx: number; td: number;
  spd: number; mul: number; z: number; jt: number; jd: number; jh: number;
  pose: Pose; pt: number; face: number; beh: Beh; skin: string; hair: string | null; leaving?: boolean;
  ph: number; // stride phase
  hand?: number;  // dribbling hand: 1 = front (strong) hand, -1 = the other
  dph?: number;   // dribble phase
  downAt?: number; hit?: number; fromAge?: number;   // when he last came down and how hard; how long he had been in the pose before
  poseV?: number;   // when he took this pose, on the game's own clock
  xover?: number; // crossover in progress (seconds left)
  ghost?: number; hist?: { x: number; d: number; z: number; face: number; pose: Pose; pt: number; ph: number; hand?: number; vx: number; vd: number; spin?: number }[];   // a superstar's afterimage: until when, and where he just was
  rate?: number;  // dribbles per second
  hang?: number;  // hanging on the rim after a dunk (seconds)
  lvx?: number;   // last velocity along the court (to notice a change of direction)
  ax?: number; ad?: number; // the spot he was sent to (idle shuffles stay around it)
  inFor?: string; slap?: boolean; // substitution: the man he replaces, and whether they slapped hands
  five?: { pid: string; until: number; x: number; d: number; big?: boolean }; // running over to a teammate for a high five / chest bump, then back to (x, d)
  next?: [Pose, number];     // the pose that follows the current one
  ft?: number;               // time since he last turned around
  spin?: number;             // spin move in progress (seconds left)
  stun?: number;             // just ran into a screen (seconds he is held up)
  zslot?: number;            // his area in the zone (while the defence plays zone)
  bumpT?: number;            // when he last hit a screen (broadcast time)
  xkind?: 'cross' | 'btl' | 'btb'; // the dribble move: crossover, between the legs, behind the back
  curPose?: AthPose; fromPose?: AthPose; poseAt?: number; // pose blending
}
interface Fly { at?: () => { x: number; d: number }; stay?: boolean; lead?: number; x0: number; d0: number; z0: number; x1: number; d1: number; z1: number; peak: number; t: number; dur: number; to?: string; done?: () => void; bounce?: boolean; good?: boolean; by?: { u: number; x: number; d: number } }
interface Ball { x: number; d: number; z: number; holder: string | null; fly: Fly | null; vz?: number; rx?: number; rd?: number }
interface Key { at: number; fn: () => void; done?: boolean }
interface Floater { text: string; color: string; t: number; dur: number; big: boolean; at?: { x: number; d: number; z: number }; pid?: string }
interface Mark { x: number; d: number; made: boolean; side: Side; t: number; three: boolean }
type Add = (at: number, fn: () => void) => void;
interface How { how: 'inbound' | 'rebound' | 'orb' | 'steal' | 'side' | 'period' | 'tip'; pid?: string | null; back?: boolean }

// running speeds, feet per second
/** what can only be shown from the side */
const SIDEWAYS = new Set<string>(['dunk', 'windmill', 'tomahawk', 'hook', 'fadekick', 'backdown', 'shield', 'poke', 'swipe', 'bpass', 'fall', 'stumble', 'hang']);
/** a heading in degrees (0 right, 90 toward us, 180 left, 270 away), unless it is as good as the one he has */
const headTo = (rad: number, cur: number | undefined, dead: number) => { const a = (rad * 180 / Math.PI + 360) % 360; return cur !== undefined && Math.abs(((a - cur) % 360 + 540) % 360 - 180) < dead ? cur : a; };
const SHOTS = new Set<string>(['shoot', 'shootlow', 'layup', 'dunk', 'windmill', 'tomahawk']);
/** … and what is aimed at the rim: from a corner he has his back to us, or his chest */
const ATRIM = new Set<string>(['shoot', 'shootlow', 'follow', 'gather', 'fade', 'layup']);
const GR = 32.2;   // feet a second, a second
/** how long a jump of so many feet takes, the loading of the legs included (men a little springier than life) */
const airOf = (h: number) => Math.sqrt(8 * h / (GR * 1.16)) / 0.91;
/** how long a jump shot from so far out is in the air (released at some 8 1/2 ft, at about 50 degrees) */
const shotTime = (dist: number) => Math.sqrt(2 * Math.max(3.2, dist * 1.17 - 1.6) / GR);
const J0 = 0.09;   // the share of a jump spent loading the legs
const WALK = 5, JOG = 11, RUN = 16, SPRINT = 22, ACC = 32;
/** after these, a jump ends in a landing (knees bent a moment) */
const LANDS = new Set<string>(['jump', 'shoot', 'dunk', 'windmill', 'tomahawk', 'layup', 'block', 'reb', 'contest', 'fade', 'fadekick', 'hook']);
/** the free-throw line, feet from the centre of the rim (19 ft from the baseline, the rim 5.25 ft in) – he stands just behind it */
const FT_REL = 14.1;
// half-court spots (feet from the basket along the court, depth across): top, wings, corners, elbows, blocks, slots
const SP: Record<string, [number, number]> = {
  // wings sit at 45 degrees and the slots higher up, so the floor is spread along the court as well as across it
  top: [27, 25], lw: [16.5, 8], rw: [16.5, 42], lc: [2.5, 3], rc: [2.5, 47], le: [13.5, 16.8], re: [13.5, 33.2], lb: [4.5, 15.8], rb: [4.5, 34.2],   // blocks and elbows sit on the lane lines, not in the lane (3 seconds)
  ls: [24, 13], rs: [24, 37],   // the slots, either side of the top
};

/** the officials' shirts: light grey, black at the collar and the sleeves */
/** poses whose own head movement counts (a shot, a dunk, a fall …) */
const HEADS = new Set<string>(['shoot', 'shootlow', 'follow', 'fade', 'fadekick', 'hook', 'layup', 'dunk', 'hang', 'fall', 'stumble', 'flex', 'celebrate', 'nightnight', 'goggles', 'shimmy', 'sit', 'rest']);
const REFKIT: Kit = { jersey: '#a9adb5', trim: '#1b1c21', trim2: '#1b1c21', shorts: '#1b1c21', num: '#1b1c21', edge: '#a9adb5', pat: 'side' };
const surname = (n: string) => lastOf(n).toUpperCase();
function posNumOf(pos: string) {
  const m: Record<string, number> = { PG: 1, SG: 2, G: 1.5, GF: 2.5, SF: 3, F: 3.5, FC: 4.5, PF: 4, C: 5 };
  return m[pos] ?? m[pos.split('-')[0]] ?? 3;
}
export { posNumOf };
const isShot = (k: string) => k === 'make2' || k === 'make3' || k === 'miss2' || k === 'miss3';
const other = (s: Side): Side => (s === 'h' ? 'a' : 'h');
const hyp = Math.hypot;
/** small deterministic generator for a window's cosmetic choices */
function gen(seed: number) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

/** Big-head cartoon proportions for the arena: a shorter body under a much larger head. */
const TOON = { body: 0.74, head: 1.85 };

/** A slow-motion replay is on screen: the live viewer holds its clock until it ends. */
export const REPLAY = { on: false };
/** How fast the broadcast may run at the moment (×): it holds for the starting fives before the tip and takes its time over
 *  a break, so what is on the screen can be read at ×4 too. From ×16 up nobody is reading: no limit. */
export const PACE = { cap: Infinity, of(speed: number) { return speed <= 8 ? Math.min(speed, this.cap) : speed; } };

export class PixelCourt {
  ctx: CanvasRenderingContext2D;
  o: CourtOpts;
  players = new Map<string, PSprite>();
  ball: Ball = { x: 47, d: 25, z: 3, holder: null, fly: null };
  floaters: Floater[] = [];
  speed = 1;
  cheer = 0;
  cheerSide: Side | null = null; // whose bench is up celebrating
  coachMood: Record<Side, { pose: AthPose; t: number } | null> = { h: null, a: null };
  private coachReact(side: Side, pose: AthPose, t = 1.4) { if (!this.ff) this.coachMood[side] = { pose, t }; }
  net = { h: 0, a: 0 };
  last = 0;
  raf = 0;
  crowd: { x: number; y: number; c: string; ph: number }[] = [];
  onIdle: (() => void) | null = null;
  dbg: ((x: any) => void) | null = null; // test hook
  dbgTele: ((stack: string) => void) | null = null;
  flySrc = '';
  onShown: ((n: number) => void) | null = null;
  idleFired = true;
  label: { pid: string; t: number } | null = null;
  label2: { pid: string; t: number } | null = null; // the defender on the play
  match = new Map<string, string>(); // offensive pid → defender pid
  marks: Mark[] = [];
  trail: { x: number; y: number; t: number }[] = [];
  rimFx: { side: Side; made: boolean; t: number } | null = null;
  hl: { pid: string; t: number } | null = null;
  caption: { text: string; side: Side | ''; kind: string; t: number } | null = null;
  z = Z;
  arena = false;
  camX = (VW - VW / Z) / 2;
  camY = VH - VH / Z;
  font = '"Silkscreen", "Courier New", monospace';
  // playback
  tl: Timeline | null = null;
  v = 0;              // broadcast time on screen
  cur = 0;            // window being played
  keys: Key[] = [];
  private early: Add = () => {};   // something that happens before the window begins (the teams coming out of a break): seconds before it
  /** the teams are on their way back from the benches: the clock stands and nothing is played yet */
  private comingOut() { const it = this.tl?.items[this.cur]; return !!it?.pre && this.v < it.a - 1e-6; }
  ext: number | null = null;   // live viewer: time to show
  auto = false;                // clutch: advance by itself up to `limit`
  limit = 0;
  ff = false;                  // fast-forwarding after a jump: no floaters
  shown = -1;

  benchCache = new Map<string, HTMLCanvasElement>();
  boardL: HTMLCanvasElement | null = null;
  bustCache = new Map<string, HTMLCanvasElement>();
  R = 1; // extra resolution of the canvas (crisp text and overlays)
  Rw = 1; // arena: resolution of the pixel buffer the scene is drawn into (scaled up ×R)
  toon = false; // arena: true-to-life proportions (true: the old big-head cartoon look)
  buf: HTMLCanvasElement | null = null;
  courtL: Layer | null = null;
  private emblemImg: HTMLImageElement | null = null;
  private emblemOk = false;
  standsL: Stands | null = null;
  endsL: End[] | null = null;       // the building behind the two baskets
  private glossL: (Layer & { w: number; h: number }) | null = null;
  private sideL: Layer | null = null;   // chairs, the scorer's table, the courtside seats
  shake = 0;
  hot = new Map<string, boolean>(); // players on fire (three makes in a row)
  streak = new Map<string, number>();
  replay: { from: number; to: number; t: number; back: number } | null = null;   // back: where the live game goes on from
  replaying = false;
  replays = true;                 // the viewer can turn slow-motion replays off
  pending: { from: number; to: number; at: number } | null = null;
  extRate = 1; lastExt: number | null = null;
  lastReplayT = -999;
  notes = new Map<number, string>();
  heldAt: { pid: string; x: number; z: number; v: number } | null = null;
  pickup: { pid: string; then?: () => void } | null = null;
  lower: { pid: string; t: number } | null = null;
  poster: string | null = null; // a dunk on somebody
  tagger: string | null = null; // the weak-side defender tagging the roller
  scheme: 'man' | 'zone' | 'switch' | 'press' = 'man'; // the defence on this trip
  pressUntil = -1;                                     // full-court pick-up until this broadcast time // the lower-third graphic with a player's line
  featured = new Map<string, number>(); lastLower = -999;
  card: { kind: 'period' | 'timeout'; k: number; t: number; out?: number } | null = null; // who is going to pick up the loose ball
  waiting: { pid: string; side: Side; i: number }[] = []; // subs crouched at the scorer's table, waiting for a whistle // what happened, explained (turnovers): shown with the play-by-play line
  canvas: HTMLCanvasElement;
  constructor(canvas: HTMLCanvasElement, o: CourtOpts) {
    this.canvas = canvas;
    canvas.width = VW * S; canvas.height = VH * S;
    this.ctx = canvas.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;
    this.o = o;
    this.setStyle(o.style ?? 'classic', o.looks);
    const pal = ['#d94f4f', '#e8c547', '#4f86d9', '#e6e6e6', '#58b368', '#b05fd1', '#f08a3c', '#7a7a7a', '#2f2f2f'];
    for (let y = 20; y < FAR_Y - 12; y += 4) {
      for (let x = 2; x < VW - 2; x += 3) {
        const r = hash01(`${x},${y}`);
        if (r < 0.12) continue;
        this.crowd.push({ x: x + (y % 8 === 2 ? 1 : 0), y, c: pal[Math.floor(hash01(`${y},${x}`) * pal.length)], ph: r * 6.28 });
      }
    }
  }

  start() {
    const loop = (now: number) => {
      const dt = Math.min(0.1, this.last ? (now - this.last) / 1000 : 0);
      this.last = now;
      const c0 = performance.now();
      this.update(dt);
      this.draw(now / 1000);
      if (this.arena && dt > 0 && dt < 0.1) this.gauge(dt * 1000, performance.now() - c0);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
  stop() { cancelAnimationFrame(this.raf); LOD.edge = 2; REPLAY.on = false; PACE.cap = Infinity; }

  /** A device that cannot keep up gets a lighter picture instead of a jerky one: the figures are repainted less often (they
   *  still move on every frame), with less light on their edges and a simpler reflection. Measured over two seconds; a
   *  phone that merely saves power (30 even frames a second, little work in each) keeps the full picture. */
  lod = 0;
  /** every man on the move is painted on every frame, so his standing foot is nailed to the floor; where that costs too much, on every other one */
  private fluid = true; private fluidOff = 0;
  private gN = 0; private gT = 0; private gC = 0;
  private gauge(ms: number, cpu: number) {
    this.gT += ms; this.gC += cpu;
    if (++this.gN < 100) return;
    const t = this.gT / this.gN, c = this.gC / this.gN; this.gN = this.gT = this.gC = 0;
    if (this.fluid && (t > 21 ? c > 6 : c > 10)) { this.fluid = false; this.fluidOff++; }
    else if (!this.fluid && this.fluidOff < 3 && this.lod === 0 && t < 18 && c < 4.5) this.fluid = true;
    if (this.lod < 2 && t > 25 && (c > 10 || t > 42)) this.lod++;
    else if (this.lod > 0 && t < 17.5 && c < 5) this.lod--;
  }

  /** How sharp to draw: the canvas' size on screen in device pixels, in steps of 640 (2 = 1280 wide, 3 = 1920). */
  private resQ() {
    const w = (this.canvas.clientWidth || 640) * (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
    return Math.max(2, Math.min(3, Math.round(w / 640)));
  }
  private resT = 0;
  /** on a phone held upright the picture is narrow: the camera moves in, so the players stay big enough to follow */
  private closeUp() { const w = this.canvas.clientWidth; return !this.fill && w > 0 && w < 520; }
  /** over the whole screen: the picture takes the shape of the screen (width to height; 0 = the usual 16:9) */
  private fill = 0;
  setFill(r: number) { if (r === this.fill) return; this.fill = r; const f = () => this.setStyle(this.arena ? 'arena' : 'classic'); f(); requestAnimationFrame(() => requestAnimationFrame(f)); }   // (again once the page has taken its new shape)
  /** the camera: closer on a phone held upright, a step back where the picture is very low and wide */
  private wantZ() { return this.closeUp() ? 2.4 : this.fill > 2 ? 1.84 : AZ; }
  /** how tall the picture is (in view units): on a phone held upright there is room for a taller one, with the stands in it */
  private vh = VH;
  /** Switch between the classic broadcast court and the arena view. */
  /** Many seasons only say "G" or "F": the height tells the big man from the wing and the point guard from the off guard,
   *  so the centres jump at the tip, set the screens and guard the rim. */
  private sizePos(pos: Record<string, number>, looks?: Record<string, Look>) {
    const out = { ...pos };
    for (const pid in out) {
      const ht = looks?.[pid]?.ht; if (!ht) continue;
      if (out[pid] === 3.5) out[pid] = ht >= 84 ? 4.8 : ht >= 83 ? 4.6 : ht >= 82 ? 4.3 : ht >= 81 ? 4 : ht >= 80 ? 3.5 : 3;
      else if (out[pid] === 1.5) out[pid] = ht <= 75 ? 1.2 : ht >= 78 ? 2.1 : 1.6;
    }
    return out;
  }
  setStyle(style: 'classic' | 'arena', looks?: Record<string, Look>) {
    this.arena = style === 'arena';
    if (looks) this.o.looks = looks;
    this.o.pos = this.sizePos(this.o.pos, this.o.looks);
    // drawn at the screen's own resolution (up to 3×): on a big or sharp display the players stay smooth, not blown-up pixels
    const Q = this.resQ();
    const R = this.toon ? 2 : Q;
    // the arena scene is drawn at the canvas' full resolution: faces, numbers and shoes keep their detail
    const Rw = this.arena && !this.toon ? Q : 1; // the cartoon look is real pixel art: drawn small, scaled up crisp
    this.canvas.style.imageRendering = this.toon ? 'pixelated' : 'auto';
    if (Rw !== this.Rw) { this.Rw = Rw; this.buf = null; this.courtL = null; this.standsL = null; this.endsL = null; this.sideL = null; }
    const vh = this.arena && !this.toon && this.closeUp() ? 222 : this.arena && this.fill ? Math.round(Math.max(146, Math.min(200, VW / this.fill))) : VH;
    if (vh !== this.vh) { this.vh = vh; this.buf = null; this.lightC = null; }
    if (R !== this.R || this.canvas.width !== VW * S * R || this.canvas.height !== this.vh * S * R) {
      this.R = R;
      this.canvas.width = VW * S * R; this.canvas.height = this.vh * S * R;
    }
    this.canvas.style.aspectRatio = vh === VH ? '' : `${VW} / ${vh}`;
    this.ctx.imageSmoothingEnabled = !this.arena;   // the arena is pixel-exact (smoothing its big layers costs a lot); the board scales its busts smooth
    const z = this.arena ? this.wantZ() : BZ;
    if (z !== this.z) { this.courtL = null; this.standsL = null; this.endsL = null; this.sideL = null; this.spr.clear(); this.refSpr.clear(); }
    this.z = z;
    this.camY = this.arena ? AYF + 48 + BAR_H / (S * z) - this.vh / z : 0;   // the near sideline just above the score bar
    this.camX = this.arena ? AXC - VW / this.z / 2 : 0;
    this.boardL = null; this.coachPic = {}; this.kits = {};
    this.benchCache.clear();
  }

  // ------------------------------------------------------------ geometry
  proj(x: number, d: number, z = 0) {
    if (this.arena) return aproj(x, d, z);
    if (BOARD) return { x: BOX + x * BSC, y: BOY + d * BSC - z * BSC * 0.32, sc: BSC };   // the board: straight down on the floor
    const t = Math.max(-0.15, Math.min(1.2, d / WID));
    const l = FAR_L + t * (NEAR_L - FAR_L), r = FAR_R + t * (NEAR_R - FAR_R);
    const sc = (r - l) / LEN;
    return { x: l + (x / LEN) * (r - l), y: FAR_Y + t * (NEAR_Y - FAR_Y) - z * sc * 0.9, sc };
  }
  basket(side: Side) { return side === 'h' ? { x: LEN - 5.25, d: 25 } : { x: 5.25, d: 25 }; }
  dir(side: Side) { return side === 'h' ? 1 : -1; } // home attacks the right basket
  /** a half-court spot for the team attacking with `side` */
  spot(side: Side, name: string, jitter = 0, r?: () => number) {
    const [rel, d] = SP[name] ?? SP.top;
    const j = (u: number) => (u - 0.5) * jitter;
    const B = this.basket(side);
    return { x: B.x - this.dir(side) * (rel + (r ? j(r()) : 0)), d: d + (r ? j(r()) : 0) };
  }

  // ------------------------------------------------------------ playback API
  setEvents(evs: PbpEv[]) {
    const n0 = this.tl?.items.length ?? 0;
    this.tl = new Timeline(evs, this.o.orbReset ?? 24);
    if (n0 === 0 && this.tl.items.length) this.seek(this.ext ?? 0);
    else if (this.cur >= n0 && this.cur < this.tl.items.length) this.enter(this.cur); // new events after the end: plan the next window
  }
  /** Clutch mode: play up to the moment of event `upto` (count), then report idle. */
  setUpto(upto: number) {
    if (!this.tl) return;
    const it = this.tl.items[Math.min(upto, this.tl.items.length) - 1];
    const lim = it ? it.b + 0.5 : 0;
    if (!this.auto) { this.auto = true; this.seek(upto <= 1 ? 0 : lim); }   // (a new game: the starting fives are introduced first)
    this.limit = lim;
    if (this.v < lim - 1e-6) this.idleFired = false;
  }

  update(dt: number) {
    if (this.paused) return;   // the viewer pressed pause: everything stands still
    // how fast the viewer is playing (replays only make sense at watching speed)
    if (this.ext != null && dt > 0) { const r = (this.ext - (this.lastExt ?? this.ext)) / dt; this.extRate = this.extRate * 0.92 + Math.max(0, Math.min(50, r)) * 0.08; this.lastExt = this.ext; }
    if (this.replay) {
      // slow-motion replay of the last play, then back to live
      this.replay.t += dt;
      const u = this.replay.from + this.replay.t * 0.42;
      if (u >= this.replay.to || (this.ext != null && this.ext < this.replay.from - 0.5)) { const back = this.ext ?? this.replay.back; this.replay = null; this.replaying = false; REPLAY.on = false; this.seek(back); }
      else if (u > this.v) this.advance(u - this.v);
    } else {
      const now = this.tl?.items[this.cur]?.e.k;
      PACE.cap = !this.arena ? Infinity : this.introT < 4 && this.v < 0.4 ? 0 : now === 'period' ? 2 : now === 'timeout' ? 3 : Infinity;
      let target = this.v;
      if (this.ext != null) target = this.ext;
      else if (this.auto) target = Math.min(this.limit, this.v + dt * PACE.of(this.speed));
      const dv = target - this.v;
      if (this.tl && (dv < -0.01 || dv > 3)) { this.pending = null; this.seek(target); }
      else if (dv > 1e-6) { this.advance(dv); this.watchdog(dv); }
      else if (this.auto) { this.behave(); this.lanes(); this.referee(dt); this.contact(); this.physics(dt); this.ballStep(dt); this.crewStep(dt); } // waiting for the coach: players settle
      if (this.pending && this.v >= this.pending.at) {
        const pr = this.pending; this.pending = null;
        if ((this.ext != null ? this.extRate : this.speed) < 2.6 && this.replays && (this.ext != null || this.auto)) { this.replay = { from: pr.from, to: pr.to, t: 0, back: this.v }; this.replaying = true; REPLAY.on = true; this.seek(pr.from); }
      }
    }
    if (this.auto && !this.idleFired && this.v >= this.limit - 1e-6) { this.idleFired = true; this.onIdle?.(); }
    // cosmetic timers run in real time
    this.floaters = this.floaters.filter(f => (f.t += dt) < f.dur);
    this.trail = this.trail.filter(q => (q.t += dt) < 0.5);
    this.marks = this.marks.filter(m => (m.t += dt) < 9);
    if (this.rimFx && (this.rimFx.t += dt) > 0.7) this.rimFx = null;
    if (this.hl && (this.hl.t -= dt) <= 0) this.hl = null;
    if (this.caption) this.caption.t += dt;
    if (this.tl) { if (this.introT < 0) this.introT = this.v < 3 ? 0 : 99; else if (this.introT < 99) { this.introT += dt; if ((this.introT >= 4 || this.v > 0.4) && this.introT < 6) this.introT = 6; } }   // the card is gone by the tip, at any speed
    if (this.label) { this.label.t -= dt; if (this.label.t <= 0) this.label = null; }
    if (this.label2) { this.label2.t -= dt; if (this.label2.t <= 0) this.label2 = null; }
    this.cheer = Math.max(0, this.cheer - dt);
    this.hall(dt);
    for (const sd of ['h', 'a'] as Side[]) { const m = this.coachMood[sd]; if (m) { m.t -= dt; if (m.t <= 0) this.coachMood[sd] = null; } }
    if (this.lower && (this.lower.t += dt) > 3.6) this.lower = null;
    if (this.card) {
      // the card belongs to the stoppage: at a high speed it goes when play resumes, not seconds into the next possession
      const it = this.tl?.items[this.card.k];
      this.card.t += dt;
      if (this.card.out != null) { if ((this.card.out -= dt) <= 0) this.card = null; }
      else if (!it || this.v > it.b - 0.2 || this.card.t > (this.card.kind === 'timeout' ? 5 : 14)) this.card.out = 0.3;
    }
    this.net.h = Math.max(0, this.net.h - dt); this.net.a = Math.max(0, this.net.a - dt);
    const bp = this.proj(this.ball.x, this.ball.d);
    if (this.arena) {
      // broadcast camera: leads the play toward the basket being attacked, eases in and out
      // keep the basket being attacked in the picture: frame between the ball and the rim
      const hold = this.P(this.ball.holder);
      const off: Side | null = hold ? hold.side : this.ball.fly ? (this.ball.x > 47 ? 'h' : 'a') : null;
      let fx = this.ball.x;
      const now2 = this.tl?.items[this.cur]?.e, hurt = now2?.k === 'inj' ? this.P(now2.m) : null;
      if (hurt) fx = hurt.x;   // the picture stays with a man who is down
      else if (this.arena && this.refScene().phase === 'tip') fx = 47;   // a jump ball: the circle in the middle
      else if (off) {
        const B = this.basket(off);
        const near = Math.abs(B.x - this.ball.x);
        fx = near < 44 ? this.ball.x + (B.x - this.ball.x) * 0.42 : this.ball.x + this.dir(off) * 8;
      }
      const vw = VW / this.z;
      const camT = Math.max(VX0 + 4, Math.min(VX1 - 4 - vw, this.proj(fx, 25).x - vw / 2));
      this.camX += (camT - this.camX) * Math.min(1, dt * 2.2);
      this.shake = Math.max(0, this.shake - dt * 2.5);
    } else {
      if (!BOARD) { const camT = Math.max(0, Math.min(VW - VW / this.z, bp.x - VW / this.z / 2)); this.camX += (camT - this.camX) * Math.min(1, dt * 3); }
    }
  }

  private advance(dv: number) {
    const n = Math.max(1, Math.ceil(dv / 0.025));
    for (let i = 0; i < n; i++) this.stepSim(dv / n);
  }

  private stepSim(h: number) {
    const items = this.tl?.items ?? [];
    this.v += h;
    while (this.cur < items.length && this.v >= items[this.cur].b) {
      this.fire(Infinity);
      this.register(this.cur);
      this.cur++;
      this.enter(this.cur);
    }
    if (this.cur < items.length) this.fire(this.v - items[this.cur].a);
    this.behave(); this.openLook(); this.lanes(); this.stopBall(); this.offLane();
    this.liveBall(h);
    this.referee(h);
    this.contact();
    this.physics(h);
    this.ballStep(h);
    this.crewStep(h);
  }
  private fire(t: number) {
    for (const k of this.keys) if (!k.done && k.at <= t) { k.done = true; k.fn(); }
  }
  private enter(k: number) {
    const items = this.tl?.items ?? [];
    // a pickup belongs to the play it was meant for: a new play starts fresh (unless the man is right on the ball)
    if (this.pickup) { const p = this.P(this.pickup.pid); if (!p || (hyp(p.x - this.ball.x, p.d - this.ball.d) > 6 && p.pid !== this.inbPid) || items[k]?.e.k === 'tov') this.pickup = null; }   // (the inbounder still on his way to the ball keeps it)
    this.picks = [];
    this.keys = k < items.length ? this.plan(k) : [];
  }

  /** Jump to time v: rebuild the scene at the start of its window and play forward quickly. */
  seek(v: number) {
    this.lagOv = null; this.dRing = null; this.tag = null; this.soon = null; this.ballSeen = null; this.heldAt = null; this.act = new Set();
    this.crossed = null; this.laneT.clear(); this.outUntil.clear(); this.endInbound(); this.chasers.clear(); this.pendPass = null; this.picks = []; this.stillT = 0; this.fbOn = false; this.finalAt = -1;   // the referee starts fresh with the rebuilt scene
    const tl = this.tl;
    if (!tl || !tl.items.length) { this.v = v; return; }
    v = Math.max(0, Math.min(tl.end + 1, v));
    let k = Math.min(tl.itemAt(v), tl.items.length - 1);
    // between two plays (the ball is dead, the clock stands): the scene is played on from the play before
    if (k > 0 && v < tl.items[k].a - (tl.items[k].out ? tl.items[k].pre ?? 0 : 0) - 1e-6) k--;
    this.ff = true;
    this.resetScene(k);
    this.cur = k;
    this.v = tl.items[k].a - (tl.items[k].pre ?? 0);
    this.enter(k);
    if (this.arena) { this.calledK = -1; this.officials().snap(this.refScene()); }
    while (this.v < v - 1e-9) this.stepSim(Math.min(0.05, v - this.v));
    this.ff = this.replaying;
    if (this.shown !== tl.countAt(this.v)) { this.shown = tl.countAt(this.v); if (!this.replaying) this.onShown?.(this.shown); }
  }

  /** The event at window k happens. */
  private register(k: number) {
    const it = this.tl!.items[k], e = it.e;
    if ((e.k !== 'sub' || k > 0) && !e.q) this.setCaption(e, k);
    // highlights get a slow-motion replay: dunks, blocks, late daggers
    if (!this.ff && !this.replaying && (this.ext != null || this.auto) && e.t - this.lastReplayT > 75) {
      const shooter = this.pidOf(e, 'fga');
      const big = e.k === 'make2' && e.sk === 'dunk' && (this.starOf(shooter ?? '') > 0 || hash01('rp' + k) < 0.5)
        || (e.k === 'miss2' || e.k === 'miss3') && !!this.pidOf(e, 'blk') && hash01('rb' + k) < 0.5
        || (e.k === 'make3' || e.k === 'make2') && e.p >= 4 && e.c < 40 && Math.abs(e.hs - e.as) <= 3;
      if (big) { this.pending = { from: Math.max(it.a, it.b - 2.7), to: it.b + 0.45, at: it.b + 1.1 }; this.lastReplayT = e.t; }
    }
    if (this.arena && !this.ff) this.whistle(k);
    if (SOUND.on && this.heard(8)) this.sounds(k);
    this.shown = k + 1;
    if (!this.replaying) this.onShown?.(k + 1);
  }

  // ------------------------------------------------------------ helpers
  pidOf(e: PbpEv, k: string) { return e.d?.find(x => x[1] === k)?.[0] ?? null; }
  private say(text: string, color = '#ffffff', big = true, dur = 1.1, at?: { x: number; d: number; z: number }, pid?: string) {
    if (this.ff) return;
    // the same call twice at once (a second 'FOUL' over the same man) shows once; at most four calls on the screen
    if (this.floaters.some(f => f.text === text && f.pid === pid && f.t < 0.5)) return;
    this.floaters.push({ text, color, t: 0, dur, big, at, pid });
    if (this.floaters.length > 4) this.floaters.shift();
  }
  /**
   * Where each floating call goes on screen: a call about a player follows him (it does not stay behind where he
   * was), and calls that would overlap are stacked above one another instead of printed on top of each other.
   * proj gives the screen spot for a court point; lift is how far above a player's spot the text starts.
   */
  private plates: { x: number; y: number; w: number; h: number }[] = [];       // the name plates on the picture right now
  private tagPos: { x: number; y: number; n: number } | null = null;   // where a move's name stands right now
  private placeFloaters(proj: (x: number, d: number, z: number) => { x: number; y: number }, lift: number, rise: number, minX: number, maxX: number, minY: number, _lineH: number, head?: (p: PSprite) => { x: number; y: number }) {
    type Put = { f: Floater; x: number; y: number; alpha: number };
    const out: Put[] = [];
    if (this.arena && this.tagPos) out.push({ f: { text: 'x'.repeat(this.tagPos.n), color: '', t: 0, dur: 1, big: false }, x: this.tagPos.x, y: this.tagPos.y, alpha: 0 });
    if (this.arena) for (const q of this.plates) out.push({ f: { text: '', color: '', t: 0, dur: 1, big: false, bw: q.w, bh: q.h } as any, x: q.x, y: q.y, alpha: 0 });
    const own = out.length;
    for (const f of this.floaters) {
      const u = f.t / f.dur, alpha = 1 - Math.max(0, u - 0.7) / 0.3;
      if (!f.at) continue;
      const p = f.pid ? this.players.get(f.pid) : null;
      const q = p && !p.leaving ? (head ? head(p) : proj(p.x, p.d, f.at.z)) : proj(f.at.x, f.at.d, f.at.z);
      let x = Math.max(minX, Math.min(maxX, q.x)), y = Math.max(minY, q.y - lift - u * rise);
      // stack: move up past any call it would touch (by the size of the lettering, as drawn)
      const box = (o: Floater) => { const e = o as any; if (e.bw) return { w: e.bw as number, h: e.bh as number }; const h = (o.big ? (this.arena ? 11 : 12) : 7) * 1.12 / this.z; return { w: o.text.length * h * 0.33 + 1, h: h * 1.24 }; };
      const me = box(f), touch = (o: { f: Floater; x: number; y: number }) => { const b = box(o.f); return Math.abs(o.x - x) < me.w + b.w && Math.abs(o.y - y) < (me.h + b.h) / 2 - 0.01; };
      for (let it = 0; it < 6; it++) { const hit = out.find(touch); if (!hit) break; y = hit.y - (me.h + box(hit.f).h) / 2; }
      // no room above (he is at the top of the picture): under the calls already there
      if (y < minY) { y = minY; for (let it = 0; it < 6; it++) { const hit = out.find(touch); if (!hit) break; y = hit.y + (me.h + box(hit.f).h) / 2; } }
      out.push({ f, x, y, alpha });
    }
    return out.slice(own);
  }
  private sayAt(pid: string | null, text: string, color: string, dur = 1.1) {
    const p = pid ? this.players.get(pid) : null;
    // the moves are called out for the men who make them their game: always for a star, now and then for a role player
    if (pid && MOVES.has(text)) { const ov = this.o.looks?.[pid]?.ovr ?? 75; if (hash01(pid + text + Math.floor(this.v * 10)) > (ov >= 85 ? 1 : ov >= 79 ? 0.6 : 0.15)) return; }
    this.say(text, color, false, dur, p ? { x: p.x, d: p.d, z: 22 } : undefined, p ? p.pid : undefined);
  }
  private setCaption(e: PbpEv, k = -1) {
    const txt = e.txt.replace('{h}', this.o.home.abbr).replace('{a}', this.o.away.abbr);
    const d = e.m && e.k.startsWith('m') ? this.o.names[e.m] : null;
    const note = this.notes.get(k);
    this.caption = { text: note ? note : d ? `${txt} · guarded by ${surname(d)}` : txt, side: e.s, kind: e.k, t: 0 };
  }
  /** what the team is doing (shown until the play happens) */
  private call(side: Side, text: string) { this.caption = { text, side, kind: 'call', t: 0 }; }
  abbr(s: Side) { return s === 'h' ? this.o.home.abbr : this.o.away.abbr; }
  /** team colours of the era (Sonics green in Seattle, Thunder blue in Oklahoma City) */
  tc(s: Side | string): [string, string] { const t = s === 'h' ? this.o.home : this.o.away; return eraColors(t.abbr) ?? teamColor(t.tid); }
  private sideColor(s: Side | '') { return s === 'h' ? this.tc('h')[0] : s === 'a' ? this.tc('a')[0] : '#ffffff'; }
  on(side: Side) { return [...this.players.values()].filter(p => p.side === side && !p.leaving); }
  /** on-court players by position: point guard first, centre last */
  ord(side: Side) { return this.on(side).sort((p, q) => (this.o.pos[p.pid] ?? 3) - (this.o.pos[q.pid] ?? 3) || (p.pid < q.pid ? -1 : 1)); }
  posN(pid: string | null | undefined) { return pid ? this.o.pos[pid] ?? 3 : 3; }
  private P(pid: string | null | undefined) { return pid ? this.players.get(pid) ?? null : null; }
  /** the inbound is over: the man who took it out steps back onto the floor */
  private endInbound() {
    const q = this.P(this.inbPid); if (q && (globalThis as any).__goSrc) (q as any).endSrc = this.v.toFixed(1) + '@' + (new Error().stack ?? '').split('\n').slice(2, 4).join('<');
    if (q && (q.td < 0.8 || q.td > WID - 0.8 || q.tx < 0.8 || q.tx > LEN - 0.8)) { q.tx = Math.max(3, Math.min(LEN - 3, q.tx)); q.td = Math.max(3, Math.min(WID - 3, q.td)); q.ax = q.tx; q.ad = q.td; }
    this.inbPid = null; this.inbDone = false;
  }
  private ballPos() {
    const h = this.P(this.ball.holder);
    return h && !this.ball.fly ? { x: h.x, d: h.d } : { x: this.ball.x, d: this.ball.d };
  }

  private addPlayer(pid: string, side: Side, x: number, d: number) {
    const r = hash01(pid);
    const pn = this.o.pos[pid] ?? 3;
    const sp: PSprite = {
      pid, side, x, d, vx: 0, vd: 0, tx: x, td: d, spd: JOG, mul: (1.06 - (pn - 1) * 0.035) * (0.95 + 0.05 * hash01(pid + 'q') + 0.08 * (this.o.looks?.[pid]?.ath ?? 0.5)) * (1 + 0.025 * this.starOf(pid)),
      z: 0, jt: 0, jd: 0, jh: 0, pose: 'stand', pt: 0, face: side === 'h' ? 1 : -1, beh: { k: 'spot' }, ph: hash01(pid + 'ph') * 6.28,
      skin: SKIN[Math.floor(r * SKIN.length)], hair: HAIR[Math.floor(hash01(pid + 'h') * HAIR.length)],
    };
    this.players.set(pid, sp);
    return sp;
  }
  /** send a player somewhere at a given speed */
  private go(p: PSprite | null, x: number, d: number, spd = RUN) {
    if (!p) return;
    if (p.beh.k === 'arrive' && p.beh.at > this.v) return; // on his way to his shot: nothing else matters now
    p.ax = x; p.ad = d;
    p.beh = { k: 'spot' }; p.tx = x; p.td = Math.max(-4, Math.min(WID + 4, d)); p.spd = Math.min(spd, 26);
    if ((d < 0.8 || d > WID - 0.8) && (globalThis as any).__goSrc) (p as any).goSrc = this.v.toFixed(1) + '@' + (new Error().stack ?? '').split('\n').slice(2, 4).join('<');
  }
  private jump(p: PSprite | null, h: number, dur: number, pose: Pose = 'jump') {
    if (!p) return;
    h = Math.min(h, 4.2); dur = Math.max(dur, airOf(h) * 0.96);   // what goes up comes down at the pace of gravity
    if (p.z > 0.15 && p.jd > 0) {
      if (p.z >= h) { p.pose = pose; p.pt = Math.max(0.2, p.jd - p.jt + 0.1); return; }        // already higher than that: he just changes what he does up there
      p.jt = dur * (1 - Math.sqrt(1 - p.z / h)) / 2; p.jd = dur; p.jh = h; p.pose = pose; p.pt = dur - p.jt + 0.15; return;
    }
    p.jt = 0; p.jd = dur; p.jh = h; p.pose = pose; p.pt = dur + 0.15;
  }
  private setPose(p: PSprite | null, pose: Pose, t: number) { if (p) { p.pose = pose; p.pt = t; } }
  private give(pid: string | null | undefined) {
    if (!pid) return;
    if (!this.ff) { const p = this.P(pid), bp = this.ballPos(), dd = p ? hyp(p.x - bp.x, p.d - bp.d) : 0; if (p && !this.ball.fly && dd > 3.5) this.flag('teleport', p, `${dd.toFixed(1)}ft from=${this.ball.holder ? this.o.names[this.ball.holder] : 'loose'} z=${this.ball.z.toFixed(1)} ev=${this.tl?.items[this.cur]?.e.k} how=${this.curHow} src=${(new Error().stack ?? '').split('\n').slice(2, 6).map(l => l.replace(/.*pixel\.ts:(\d+).*/, '$1')).join('<')}`); }
    if (this.dbgTele && !this.ff) { const p = this.P(pid), bp = this.ballPos(); if (p && !this.ball.fly && hyp(p.x - bp.x, p.d - bp.d) > 3) this.dbgTele((new Error().stack ?? '') + '\nfly:' + this.flySrc); }
    this.ball.fly = null;
    this.ball.holder = pid; this.lastGive = { pid, v: this.v }; { const q = this.P(pid); if (q) this.giveAt = { x: q.x, d: q.d, v: this.v, how: this.curHow, src: (new Error().stack ?? '').split('\n').slice(2, 5).map(l => l.replace(/.*pixel\.ts:(\d+).*/, '$1')).join('<') } as any; }
    // whoever was sent after the loose ball and did not get it rejoins the play (he does not stand where it lay)
    for (const c of this.chasers) { const q = this.P(c); if (q && c !== pid && q.beh.k === 'spot') { const sp = this.spot(q.side, this.homeSpots(q.side).get(c) ?? 'lw'); this.go(q, sp.x, sp.d, RUN); } }
    this.chasers.clear();
    // a star touches the ball: the broadcast shows his line (not too often)
    if (!this.ff && this.arena && this.starOf(pid) > 0 && this.tl) {
      const t = this.tl.items[Math.min(this.cur, this.tl.items.length - 1)]?.e.t ?? 0;
      const ln = t - (this.featured.get(pid) ?? -999) > 240 && t - this.lastLower > 45 ? this.lineNow(pid) : null;
      if (ln && (ln.pts ?? 0) + (ln.orb ?? 0) + (ln.drb ?? 0) + (ln.ast ?? 0) >= 3) { this.featured.set(pid, t); this.lastLower = t; this.lower = { pid, t: 0 }; }
    }
  }
  /** the ball has to get to him: a quick pass from a teammate, a pickup if it is loose nearby – never a jump */
  private getBall(pid: string | null) {
    const p = this.P(pid); if (!p) return;
    const bp = this.ballPos(), dist = hyp(p.x - bp.x, p.d - bp.d);
    if (dist < 3) { this.give(pid); return; }
    const h = this.P(this.ball.holder);
    if (h && h.side === p.side) { this.pass(pid); return; }
    // a loose ball close by bounces his way; far away a teammate (or he) goes and gets it – it never flies across the floor
    if (dist < 10) { this.flyBall(p.x, p.d, 4.5, 6, Math.min(0.5, 0.15 + dist / 45), () => this.give(pid), pid); return; }
    if (h) { const at = this.ballPos(); this.ball.holder = null; this.ball.fly = null; this.ball.x = at.x; this.ball.d = at.d; this.ball.z = 1; }
    this.pass(pid, false, false, true);   // (a pass from a loose ball: the nearest teammate picks it up first)
  }
  /** a player's line so far (play-by-play up to the event on screen) */
  lineNow(pid: string) {
    const o: Record<string, number> = {};
    const items = this.tl?.items ?? [];
    for (let i = 0; i < Math.min(this.cur, items.length); i++) for (const d of items[i].e.d ?? []) if (d[0] === pid) o[d[1]] = (o[d[1]] ?? 0) + d[2];
    return o;
  }
  private flyBall(x1: number, d1: number, z1: number, peak: number, dur: number, done?: () => void, to?: string) {
    const b = this.ball;
    const from = this.P(b.holder);
    const ha = this.arena && from && this.heldAt?.pid === from.pid && this.v - this.heldAt.v < 0.2 ? this.heldAt : null;
    const x0 = ha ? ha.x : from ? from.x + from.face * 0.8 : b.x, d0 = from ? from.d + 0.4 : b.d;
    // in the air the ball leaves from his raised hands (a layup goes up over the rim, not up through the net)
    const z0 = Math.max(ha ? ha.z : from ? Math.max(5, b.z) : b.z, from && from.z > 0.6 ? 7.6 + from.z : 0);
    if (!from && !b.fly && to && hyp(b.x - x1, b.d - d1) > 30) this.flag('flyLoose', this.P(to) ?? null, `${hyp(b.x - x1, b.d - d1).toFixed(0)} ft from a loose ball at ${b.x.toFixed(0)},${b.d.toFixed(0)} prev=${this.tl?.items[this.cur - 1]?.e.k} how=${this.curHow} lT=${this.looseT.toFixed(1)} into=${(this.v - (this.tl?.items[this.cur]?.a ?? 0)).toFixed(1)} lastGive=${this.lastGive ? this.o.names[this.lastGive.pid] + '@' + (this.v - this.lastGive.v).toFixed(1) : '-'}`);
    b.holder = null;
    if (peak < 0) peak = Math.max(z0, z1) + GR * dur * dur / 8;
    b.fly = { x0, d0, z0, x1, d1, z1, peak, t: 0, dur, done, to };
    if (this.dbgTele) (b.fly as any).src = (new Error().stack ?? '').split('\n').slice(2, 4).map(l => l.replace(/.*pixel\.ts:(\d+).*/, '$1')).join('<');
  }
  /** The ball off the rim comes down into the rebounder's hands just as he gets there (he takes it at the top of his jump);
   *  if he needs longer, it bounces once on the floor first. */
  private carom(L: number) {
    const f = this.ball.fly; if (!f) return;
    if (L <= 1.5) { f.dur = Math.max(0.45, L); f.z1 = 10; f.peak = Math.max(11.2, 10 + GR / 8 * f.dur * f.dur); }
    else { f.dur = 0.95; f.z1 = 0.4; f.peak = 13.5; f.to = undefined; }
  }
  /** the defender whose hands are in the way of a pass (and how far along it), if any */
  private inLane(x0: number, d0: number, r: PSprite) {
    const L = hyp(r.x - x0, r.d - d0); if (L < 7) return null;
    const ux = (r.x - x0) / L, ud = (r.d - d0) / L; let best: { u: number; off: number } | null = null;
    for (const q of this.on(other(r.side))) {
      const al = (q.x - x0) * ux + (q.d - d0) * ud, off = Math.abs((q.x - x0) * ud - (q.d - d0) * ux);
      if (al > 2.4 && al < L - 2 && off < 1.8 && (!best || off < best.off)) best = { u: Math.max(0.14, Math.min(0.86, al / L)), off };
    }
    return best;
  }
  /** A pass that gets there goes past the man in its way, not through him: a little round his near side. */
  private around(f: Fly, side: Side) {
    const L = hyp(f.x1 - f.x0, f.d1 - f.d0); if (L < 2.5) return;
    const ux = (f.x1 - f.x0) / L, ud = (f.d1 - f.d0) / L; let best: { al: number; off: number } | null = null;
    for (const q of this.on(other(side))) { const al = (q.x - f.x0) * ux + (q.d - f.d0) * ud, off = (q.x - f.x0) * ud - (q.d - f.d0) * ux; if (al > 0.5 && al < L - 0.5 && Math.abs(off) < 2.3 && (!best || Math.abs(off) < Math.abs(best.off))) best = { al, off }; }
    if (!best) return;
    const k = (best.off >= 0 ? -1 : 1) * Math.min(1.9, 2.4 - Math.abs(best.off));
    f.by = { u: Math.max(0.16, Math.min(0.84, best.al / L)), x: ud * k, d: -ux * k };
  }
  /** … and that man is a step late: he comes off the line of a pass he does not get to (also while the passer waits for the lane) */
  private offLane() {
    const f = this.ball.fly?.good ? this.ball.fly : null, pp = !f && this.pendPass?.lane ? this.pendPass : null, to = f ? this.P(f.to) : pp ? this.P(pp.to) : null; if (!to || this.ff) return;
    const a = this.ballPos(), L = hyp(to.x - a.x, to.d - a.d); if (L < 1.5) return;
    const ux = (to.x - a.x) / L, ud = (to.d - a.d) / L, B = this.basket(to.side);
    for (const q of this.on(other(to.side))) {
      if (q.leaving || (q.pt > 0 && (q.pose === 'fall' || q.pose === 'stumble')) || q.z > 0.2) continue;
      const al = (q.x - a.x) * ux + (q.d - a.d) * ud, off = (q.x - a.x) * ud - (q.d - a.d) * ux; if (al < 0.3 || al > L - 0.2 || Math.abs(off) > 2.6) continue;
      const sd = Math.abs(off) > 0.35 ? Math.sign(off) : Math.sign((B.x - a.x) * ud - (B.d - a.d) * ux) || 1, k = 3.3 - Math.abs(off);
      (q as any).st = { x: q.x + ud * sd * k, d: Math.max(0.5, Math.min(WID - 0.5, q.d - ux * sd * k)) }; q.spd = Math.max(q.spd, Math.abs(off) < 1.5 ? SPRINT : RUN);
    }
  }
  /** a pass (homes in on the receiver) */
  private pass(to: string | null | undefined, bounce = false, lob = false, force = false, keepFront = true) {
    let r = this.P(to);
    if (!r || this.ball.holder === to) return;
    // a pass is already in the air: it is caught first, then moved on
    { const f = this.ball.fly; if (f?.to) { if (f.to === to) return; const mid = f.to, d0 = f.done; f.done = () => { d0?.(); if (this.ball.holder === mid) this.soon = { at: this.v + 0.16, pid: mid, fn: () => this.pass(to, bounce, lob, force, keepFront) }; }; return; } }
    // the shot is his and it is about to go up: he keeps it
    if (this.relPass && this.ball.holder && this.ball.holder === this.relBy && this.relAt > this.v && this.relAt - this.v < this.relHold) return;
    // no time for one more pass on the way: it goes straight to the man who shoots
    if (this.relPass && this.relBy && this.relBy !== to && this.ball.holder && this.ball.holder !== this.relBy) {
      const a = this.P(this.relBy), at0 = this.ballPos(), left = this.relAt - this.v;
      if (a && a.side === r.side && left > 0.2 && left < this.flightOf(hyp(r.x - at0.x, r.d - at0.d)) + this.flightOf(hyp(r.x - a.x, r.d - a.d)) + 0.9) { r = a; to = a.pid; force = true; keepFront = false; }
    }
    // nobody has the ball (it is lying on the floor): somebody picks it up first, then the pass – it never flies off the floor by itself
    if (!this.ball.holder && !this.ball.fly) {
      const again = () => this.pass(to, bounce, lob, force);
      if (this.pickup) { const prev = this.pickup.then; this.pickup.then = () => { prev?.(); if (this.ball.holder !== to) again(); }; return; }
      const q = this.on(r.side).sort((a, c) => hyp(a.x - this.ball.x, a.d - this.ball.d) - hyp(c.x - this.ball.x, c.d - this.ball.d))[0];
      if (q && hyp(q.x - this.ball.x, q.d - this.ball.d) < 2.5) { this.give(q.pid); if (q.pid === to) return; }
      else if (q) { this.pickup = { pid: q.pid, then: () => { if (this.ball.holder !== to) again(); } }; this.go(q, this.ball.x, this.ball.d, SPRINT); return; }
    }
    const passer = this.P(this.ball.holder);
    const from = this.ballPos();
    const dist = hyp(r.x - from.x, r.d - from.d);
    // the ball is brought up the floor on the dribble: a long pass ahead from the back court only on a break or
    // against a press (and the inbound pass itself). Otherwise he dribbles toward the man first and passes from closer.
    if (!force && passer && passer.pid !== this.inbPid && !this.fbOn && this.v >= this.pressUntil) {
      const s2 = this.dir(passer.side), back = (passer.x - 47) * s2 < 2, ahead = (r.x - passer.x) * s2;
      if (back && ahead > 26 && dist > 30) {
        this.flag('longPass', passer, `${dist.toFixed(0)} ft`);
        this.go(passer, passer.x + s2 * Math.min(ahead - 18, 30), passer.d + (r.d - passer.d) * 0.4, RUN);
        this.pendPass = { to: to!, bounce, lob, until: this.v + 2.2, from: passer.pid };
        return;
      }
    }
    // over half court the ball stays there: a team-mate still behind the line (a trailer) steps into the front court
    // before he gets it – never a pass back over the line, and none to a man standing right on it
    if (keepFront && passer && passer.pid !== this.inbPid && passer.side === r.side) {
      const s2 = this.dir(passer.side), pFront = (passer.x - 47) * s2 > 1 || this.crossed === passer.side;
      if (pFront && (r.x - 47) * s2 < 3) {
        this.flag('backPass', r, `rx=${r.x.toFixed(1)} px=${passer.x.toFixed(1)} force=${force} how=${this.curHow}`);
        if (r.beh.k === 'spot' || r.beh.k === 'arrive') { r.tx = 47 + s2 * Math.max(7, (r.tx - 47) * s2); r.ax = r.tx; r.spd = Math.max(r.spd, RUN); }
        if (!this.pendPass) { this.pendPass = { to: to!, bounce, lob, until: this.v + 1.6, from: passer.pid, front: true }; return; }
      }
    }
    // corner to corner across the whole floor is a throw nobody makes: the ball goes around through the man between them
    if (passer && !force && !this.fbOn && dist > 36 && passer.pid !== this.inbPid && passer.side === r.side && (passer.x - 47) * this.dir(passer.side) > 2 && (this.relBy === to ? this.relAt - this.v > 2.1 : this.finalAt - this.v > 1) && this.v >= this.pressUntil) {
      const far = (m: PSprite) => Math.max(hyp(m.x - from.x, m.d - from.d), hyp(m.x - r!.x, m.d - r!.d));
      const cost = (m: PSprite) => far(m) + (this.inLane(from.x, from.d, m) ? 8 : 0), mid = this.on(passer.side).filter(m => m !== passer && m !== r).sort((a, c) => cost(a) - cost(c))[0];
      if (mid && far(mid) < 36) { this.pass(mid.pid, false, false, true); this.pass(to, bounce, false, false, keepFront); return; }
    }
    // a man in the passing lane: he waits a beat for it to open, if there is time
    if (passer && !lob && !force && !this.laneWait && passer.pid !== this.inbPid && !this.pendPass && !(this.relBy === to && this.relAt - this.v < 1.9 && this.relAt > this.v) && this.inLane(from.x, from.d, r)) {
      this.pendPass = { to: to!, bounce, lob, until: this.v + 0.35, from: passer.pid, lane: true }; return;
    }
    // a crisp chest pass travels flat and fast; bounce passes skip off the floor; lobs float
    // an elite passer now and then whips it behind his back to a man close by
    const flash = !!passer && !lob && dist > 6 && dist < 24 && !this.ff && passer.pid !== this.inbPid && this.sk(passer.pid, 'pass') >= 0.82 && hash01(`${passer.pid}|bp|${Math.round(this.v * 4)}`) < 0.12;
    if (passer) { this.setPose(passer, flash ? 'bpass' : 'pass', flash ? 0.36 : 0.28); passer.face = Math.sign(r.x - passer.x) || passer.face; if (flash) { passer.face = -passer.face; if (hash01(`${passer.pid}|bpl|${Math.round(this.v * 4)}`) < 0.5) this.sayAt(passer.pid, 'BEHIND THE BACK', '#9fd3ff', 0.9); } }
    // how it travels: flat and quick up close; the length of the floor it is thrown high, ahead of a man on the run
    let peak = lob ? 9 + dist * 0.08 : bounce ? 0 : 4.9 + dist * 0.03, dur = lob ? 0.35 + dist / 34 : Math.max(0.16, 0.08 + dist / (bounce ? 40 : 50)), low = bounce;
    if (!lob && dist > 28) { dur = 0.3 + dist / 45; peak = 5 + 3.4 * dur * dur + 1; low = false; }
    // somebody in the lane: over his hands
    const blk = lob ? null : this.inLane(from.x, from.d, r);
    if (blk) { const u = blk.u, need = 8.7 - (4.8 - 0.2 * u); peak = Math.max(peak, Math.min(13.5, 5 + need / (4 * u * (1 - u)))); dur = Math.max(dur, 0.24 + dist / 36); low = false; }
    // (not later than he needs it for his shot)
    if (this.relBy === to && this.relAt > this.v) dur = Math.max(0.16, Math.min(dur, Math.max(dist / 58, this.relAt - this.v - 0.42)));
    if (passer) (passer as any).aim = { x: r.x, d: r.d, v: this.v };
    this.flyBall(r.x, r.d, 4.6, peak, dur, () => this.give(to), to);
    if (this.ball.fly) { const f = this.ball.fly; f.lead = dist > 26 ? 0.9 : 0.4; if (low) f.bounce = true; f.good = true; this.around(f, r.side); }
  }
  /** defenders take their man (offence pid → defender pid by position, unless a matchup is given) */
  private matchUp(off: Side, force?: [string, string]) {
    const o = this.ord(off), d = this.ord(other(off));
    this.match.clear();
    o.forEach((p, i) => { if (d[i]) this.match.set(p.pid, d[i].pid); });
    if (force) this.assign(force[0], force[1]);
    // a foul on purpose is coming: the man who will do it is on the one who gets the ball from the start
    const it = this.tl?.items[this.cur]; if (it && /^Intentional/.test(it.e.txt)) { const a = this.tl!.items[this.cur + 1]?.e, sh = a && (a.k === 'ft' || a.k === 'ftm') ? this.pidOf(a, 'fta') : null, f = this.pidOf(it.e, 'pf'); if (sh && f && this.P(sh)?.side === off) this.assign(sh, f); }
    // a defender already guarding somebody switches to his new man right away (getting back, zones and traps keep theirs)
    for (const [om, dm] of this.match) { const dp = this.P(dm); if (dp && dp.beh.k === 'guard' && dp.beh.man !== om) dp.beh = { k: 'guard', man: om, tight: 0 }; }
  }
  private assign(offPid: string, defPid: string) {
    if (!this.players.has(offPid) || !this.players.has(defPid)) return;
    const cur = this.match.get(offPid);
    if (cur === defPid) return;
    let other: string | null = null;
    for (const [o, d] of this.match) if (d === defPid) { other = o; if (cur) this.match.set(o, cur); else this.match.delete(o); }
    this.match.set(offPid, defPid);
    // the defenders take their new men at once (a 'guard' left on the old man is what made defenders swap back and forth)
    const dp = this.P(defPid); if (dp && dp.beh.k === 'guard') dp.beh = { k: 'guard', man: offPid, tight: dp.beh.tight };
    const cp = this.P(cur); if (cp && other && cp.beh.k === 'guard' && cp.beh.man === offPid) cp.beh = { k: 'guard', man: other, tight: cp.beh.tight };
  }
  defOf(pid: string | null | undefined) { return pid ? this.P(this.match.get(pid)) : null; }
  /** a pass held back until the dribbler is close enough (see pass) */
  private pendPass: { to: string; bounce: boolean; lob: boolean; until: number; from: string; front?: boolean; lane?: boolean } | null = null;
  private laneWait = false;
  /** the shooter must be found by a pass in time (not on a lob or a tip-in) */
  private relPass = false;
  private relHold = 1.1;   // for how long before the end of the play he no longer gives it away
  private flightOf(dist: number) { return dist > 28 ? 0.3 + dist / 45 : 0.1 + dist / 48; }
  /** The last moment to find the man who takes the shot: whatever else was going on, the ball goes to him now. */
  private lastCall() {
    const left = this.relAt - this.v; if (!this.relPass || !this.relBy || left <= 0.25 || left > 3.2) return;
    const a = this.P(this.relBy), hp = this.P(this.ball.holder);
    if (!a || !hp || this.ball.fly || hp === a || hp.side !== a.side || (hp.pid === this.inbPid && !this.inbDone && left > 2.2)) return;
    if (left - 0.62 > this.flightOf(hyp(a.x - hp.x, a.d - hp.d))) return;
    this.pendPass = null; this.pass(a.pid, false, false, true, false);
  }
  fbOn = false;
  /** broadcast time the scripted final action starts (before it, closeouts are tight and nobody is left open) */
  private finalAt = -1;
  private pre() { return this.v < this.finalAt - 0.05; }
  /** when the scripted shooter of this play lets it go (broadcast time), so nothing moves him off his spot just before */
  private relAt = -1;
  private relBy: string | null = null;
  private stillT = 0;
  private backStill = 0;
  /** every step: the held-back pass goes when he is close enough; a man with the ball does not stand still */
  /** something the man who just picked the ball up does a moment later */
  private soon: { at: number; pid: string; fn: () => void } | null = null;
  /**
   * A pick, the way it is really set: the big gets to the defender's hip on the side the ball (or the cutter) is going,
   * stops and stands there; only then the man he frees comes off it, shoulder to shoulder, the defender runs into the
   * big's chest, and the big rolls once his man is past him.
   */
  private dr: { pid: string; on: boolean; v: number; max: number; dead?: boolean } | null = null;   // the man with the ball: has he put it on the floor yet, has he picked it up again (dead)
  private keep: { pid: string; until: number } | null = null;   // he catches it to shoot (or to show it): no dribble before that
  private keepAt(add: (at: number, fn: () => void) => void, at: number, pid: string, until: number) { add(Math.max(0, at), () => { this.keep = { pid, until }; }); }
  /** the fake that freezes a closeout: he shows the shot if he still has his dribble to come, otherwise it is a hesitation on the bounce */
  private shotFake(pid: string, t: number) {
    const a = this.P(pid); if (!a || this.ball.holder !== pid) return;
    if (this.dr?.pid === pid && this.dr.on) { a.xover = 0.28; a.xkind = 'cross'; a.hand = -(a.hand ?? 1); } else this.setPose(a, 'shoot', Math.min(0.24, t));
  }
  private picks: { scr: string; h: string; g: () => { x: number; d: number }; early: number; late: number; end: number; hold: number; use: () => void; roll?: () => void; set?: number; used?: number; slack?: boolean; wp?: { x: number; d: number; tx: number; td: number; spd: number; beh?: Beh } }[] = [];
  private pick(scr: string | null | undefined, h: string | null | undefined, g: () => { x: number; d: number }, early: number, late: number, use: () => void, roll?: () => void, hold = 0.75) {
    if (!scr || !h || !this.P(scr) || !this.P(h)) { use(); roll?.(); return; }
    this.picks = this.picks.filter(q => q.scr !== scr && q.h !== h);
    this.picks.push({ scr, h, g, early: this.v + early, late: this.v + late, end: this.v + late + 2.2, hold, use, roll });
  }
  private inPick(pid: string) { return this.picks.some(q => q.scr === pid || (q.h === pid && q.used === undefined)); }
  private pickStep() {
    if (!this.picks.length) return;
    for (const q of [...this.picks]) {
      const x = this.P(q.scr), h = this.P(q.h), drop = () => { this.picks = this.picks.filter(w => w !== q); if (x && x.pose === 'screen') { x.pose = 'stand'; x.pt = 0; } };
      if (!x || !h || x.leaving || h.leaving || this.v > q.end || x.side !== h.side || (x.pt > 0 && x.pose !== 'screen' && x.pose !== 'pass') || this.ball.holder === q.scr || x.beh.k !== 'spot') { drop(); if (q.used === undefined && h && x) q.use(); q.roll?.(); continue; }
      const D = this.defOf(q.h), G = q.g();
      if (q.set === undefined) {
        const near = D && hyp(D.x - h.x, D.d - h.d) < 9, o = near ? D! : { x: h.x + this.dir(h.side) * 2.6, d: h.d }, m = hyp(G.x - o.x, G.d - o.d) || 1;
        let px = o.x + (G.x - o.x) / m * 2.4, pd = o.d + (G.d - o.d) / m * 2.4;
        // a defender sagging off his man is not screened where he stands but on the cutter's shoulder, where his way and the cutter's meet
        const L0 = hyp(G.x - h.x, G.d - h.d), gx = (G.x - h.x) / (L0 || 1), gd = (G.d - h.d) / (L0 || 1);
        if (L0 > 5) {
          const off = (x1: number, d1: number) => (x1 - h.x) * -gd + (d1 - h.d) * gx, oD = off(o.x, o.d), nD = Math.abs(oD);
          if (nD > 4) { const t = Math.max(2.4 / m, Math.min(1 - 2.1 / nD, 1 - 3.5 / m)); px = o.x + (G.x - o.x) * t; pd = o.d + (G.d - o.d) * t; }
          // … and always ahead of him, never more than a shoulder's width off his way
          const al = (px - h.x) * gx + (pd - h.d) * gd, a2 = Math.max(Math.min(3.2, L0 * 0.5), Math.min(al, L0 - 2.5)), w0 = off(px, pd), w2 = Math.abs(w0) > 2.4 ? Math.sign(w0) * 2.4 : w0;
          if (a2 !== al || w2 !== w0) { px = h.x + gx * a2 - gd * w2; pd = h.d + gd * a2 + gx * w2; }
        }
        const dh = hyp(px - h.x, pd - h.d); if (dh < 2.6 && dh > 0.01) { px = h.x + (px - h.x) / dh * 2.6; pd = h.d + (pd - h.d) / dh * 2.6; }
        const far = hyp(px - x.x, pd - x.d), T = Math.max(0.12, q.early - 0.35 - this.v);
        x.tx = x.ax = px; x.td = x.ad = pd; x.spd = far < 1.5 ? JOG : Math.max(JOG, Math.min(SPRINT, far / T * 1.15 + 2));
        // too far away when his man has to go: no screen at all (a big on the run with his arms crossed screens nobody)
        if (this.v >= q.late && far > 2.5) { if (far < 9 && !q.slack) { q.slack = true; q.late += 0.35; } else { drop(); q.use(); q.roll?.(); continue; } }
        if (far < 1.0 || this.v >= q.late) { q.set = this.v; if (far < 2.5) { x.tx = x.ax = x.x; x.td = x.ad = x.d; } }
      }
      if (q.set !== undefined) {
        x.pose = 'screen'; x.pt = 0.2; x.tx = x.ax = q.used === undefined && hyp(x.tx - x.x, x.td - x.d) > 2.5 ? x.tx : x.x; x.td = x.ad = q.used === undefined && hyp(x.tx - x.x, x.td - x.d) > 2.5 ? x.td : x.d;
        if (D) x.face = Math.sign(D.x - x.x) || x.face;
        if (q.used === undefined && ((this.v >= q.early && this.v >= q.set + 0.28) || this.v >= q.late)) {
          q.used = this.v; q.use();
          // he rubs past the outside shoulder
          const ar = h.beh.k === 'arrive' ? h.beh : null;
          if (h.beh.k === 'spot' || (ar && ar.at - this.v > 0.7)) {
            if (ar) { h.tx = ar.x; h.td = ar.d; }
            const l = hyp(h.tx - h.x, h.td - h.d) || 1, ux = (h.tx - h.x) / l, ud = (h.td - h.d) / l, al = (x.x - h.x) * ux + (x.d - h.d) * ud;
            if (al > 0.4 && al < l) { let nx = h.x + ux * al - x.x, nd = h.d + ud * al - x.d; const n = hyp(nx, nd); if (n < 0.3) { const sd = D ? Math.sign((D.x - x.x) * -ud + (D.d - x.d) * ux) || 1 : 1; nx = ud * sd; nd = -ux * sd; } else { nx /= n; nd /= n; }
              if (n < 6) { q.wp = { x: x.x + nx * 2.1, d: x.d + nd * 2.1, tx: h.tx, td: h.td, spd: ar ? SPRINT * 0.8 : h.spd, beh: ar ?? undefined }; if (ar) { h.beh = { k: 'spot' }; h.spd = q.wp.spd; } h.tx = h.ax = q.wp.x; h.td = h.ad = q.wp.d; } }
          }
        }
        if (q.used !== undefined) {
          const w = q.wp;
          if (w && h.beh.k === 'spot' && h.tx === w.x && h.td === w.d) { h.spd = w.spd; if (hyp(h.x - w.x, h.d - w.d) < 1.5 || this.v > q.used + 0.6) { h.tx = h.ax = w.tx; h.td = h.ad = w.td; if (w.beh) h.beh = w.beh; q.wp = undefined; } }
          const past = !q.wp && hyp(h.x - x.x, h.d - x.d) > 3.2 && this.v > q.used + 0.3;
          if (past || this.v > q.used + q.hold) { drop(); q.roll?.(); }
        }
      }
    }
  }
  private liveBall(h: number) {
    this.lastCall(); this.pickStep();
    if (this.soon && (this.v >= this.soon.at || this.ball.holder !== this.soon.pid)) { const q = this.soon; this.soon = null; if (this.ball.holder === q.pid) q.fn(); }
    const pp = this.pendPass;
    if (pp) {
      const ps = this.P(this.ball.holder), r = this.P(pp.to);
      if (!ps || ps.pid !== pp.from || !r || this.ball.fly) this.pendPass = null;
      else if (pp.lane) { const at = this.ballPos(); if (this.v > pp.until || !this.inLane(at.x, at.d, r)) { this.pendPass = null; this.laneWait = true; this.pass(pp.to, pp.bounce, pp.lob, false, !pp.front); this.laneWait = false; } }
      else if (pp.front ? (r.x - 47) * this.dir(r.side) >= 3 || this.v > pp.until : hyp(r.x - ps.x, r.d - ps.d) < 26 || this.v > pp.until) { this.pendPass = null; this.pass(pp.to, pp.bounce, pp.lob, true, !pp.front); }
    }
    const it = this.tl?.items?.[this.cur];
    const hd = this.P(this.ball.holder);
    // in the back court a man with the ball brings it up: he never stands there waiting (the clock is running)
    if (it && hd && !this.ball.fly && hd.pid !== this.inbPid && hd.x > 0 && hd.x < LEN && hd.pt <= 0 && hd.z <= 0.2 && hd.beh.k === 'spot' && !this.ff
      && ['make2', 'make3', 'miss2', 'miss3', 'tov', 'blk', 'foul', 'hold'].includes(it.e.k) && (hd.x - 47) * this.dir(hd.side) < -1) {
      if (hyp(hd.vx, hd.vd) > 1.2 || hyp(hd.tx - hd.x, hd.td - hd.d) > 1.5) { this.backStill = 0; }
      else if ((this.backStill += h) > 0.6) {
        this.backStill = 0;
        const s2 = this.dir(hd.side), slow = it.e.k === 'hold' || (it.e as any).call === 'milk';
        this.go(hd, 47 + s2 * 8, Math.max(8, Math.min(42, hd.d + (25 - hd.d) * 0.5)), slow ? WALK + 2 : RUN * 0.8);
        if (this.pendPass && this.pendPass.from === hd.pid) this.pendPass.until = Math.max(this.pendPass.until, this.v + 0.4);
      }
    } else this.backStill = 0;
    if (!it || !hd || this.ball.fly || !['make2', 'make3', 'miss2', 'miss3', 'tov', 'blk', 'foul'].includes(it.e.k) || hd.pid === this.inbPid
      || hd.x < 0 || hd.x > LEN || hd.d < 0 || hd.d > WID || hd.pt > 0 || hd.z > 0.2 || hd.beh.k !== 'spot' || this.pendPass
      || (this.relBy === hd.pid && this.relAt - this.v < 1.6 && this.relAt > this.v - 0.5)) { this.stillT = 0; return; }
    if (hyp(hd.vx, hd.vd) > 1.2) { this.stillT = 0; return; }
    this.stillT += h;
    if (this.stillT < 1.1) return;
    // he has held it for a second: jab, a dribble at his man, or a re-set – a live ball is never a statue
    this.stillT = 0; if (false) this.flag('hold', hd, `set=${this.curSet} into=${(this.v - it.a).toFixed(1)} fin=${(this.finalAt - this.v).toFixed(1)} rel=${(this.relAt - this.v).toFixed(1)} actor=${this.relBy === hd.pid}`);
    const B = this.basket(hd.side), dx = B.x - hd.x, dd = B.d - hd.d, l = hyp(dx, dd) || 1;
    const u = hash01(hd.pid + '|' + Math.floor(this.v * 2)), side = u < 0.5 ? 1 : -1;
    const step = this.pre() ? 1 + u * 1.5 : 2.5 + u * 3;
    this.go(hd, hd.x + dx / l * step - dd / l * side * 2.5, Math.max(2, Math.min(48, hd.d + dd / l * step + dx / l * side * 2.5)), JOG);
    hd.xover = 0.28; hd.hand = -(hd.hand ?? 1);
    if (hd.ax !== undefined) { hd.ax = hd.tx; hd.ad = hd.td; }
  }
  private guardAll(off: Side) {
    const t = this.deny(other(off));
    for (const [o, d] of this.match) { const dp = this.P(d); if (dp && dp.side !== off) dp.beh = { k: 'guard', man: o, tight: t }; }
  }
  /** A team's defensive identity (looks only – the engine decides the plays): how hard it plays the passing lanes,
   *  from its defenders' hands and a coach's leaning that stays the same all season. 1 = deny every pass a step
   *  into the lane, −0.6 = pack the paint and give the shooters a closeout. */
  deny(side: Side) {
    const on = this.on(side); if (!on.length) return 0;
    const stl = on.reduce((a, p) => a + this.sk(p.pid, 'stl'), 0) / on.length;
    const coach = hash01(`${this.tidOf(side)}|${this.o.season ?? 2000}|deny`);
    return Math.max(-0.6, Math.min(1, (stl - 0.5) * 3 + (coach - 0.5) * 1.6));
  }
  /** How the screener's defender plays a pick and roll: drop back to the paint (a slow rim protector, the modern
   *  default), meet it at the level of the screen, or show high (hedge) and recover (the older game, a quick big). */
  cover(defPid: string | null | undefined, side: Side): 'drop' | 'level' | 'hedge' {
    const ath = this.o.looks?.[defPid ?? '']?.ath ?? 0.5, blk = this.sk(defPid, 'blk');
    const S = this.o.season ?? 2000, coach = hash01(`${this.tidOf(side)}|${S}|cover`);
    const v = (blk - 0.5) * 1.4 - (ath - 0.5) * 1.6 + (S < 2008 ? -0.45 : 0.2) + (coach - 0.5) * 0.9;
    return v > 0.15 ? 'drop' : v > -0.25 ? 'level' : 'hedge';
  }
  /** A coach's zone: most play the 2-3, some the 1-3-1 (the same all season). */
  zoneShape(side: Side) { return hash01(`${this.tidOf(side)}|${this.o.season ?? 2000}|zone`) < 0.3 ? '1-3-1' : '2-3'; }
  tidOf(side: Side) { return side === 'h' ? this.o.home.tid : this.o.away.tid; }
  private idShown = new Set<string>();
  /** Once a half, the broadcast names a team's defence. */
  private sayDefence(def: Side) {
    const per = this.tl?.items[Math.min(this.cur, this.tl.items.length - 1)]?.e.p ?? 1, k = `${def}|${per <= 2 ? 1 : 2}`;
    if (this.idShown.has(k) || this.ff) return;
    this.idShown.add(k);
    const big = this.on(def).sort((a, b) => this.posN(b.pid) - this.posN(a.pid))[0];
    const c = this.cover(big?.pid, def), d = this.deny(def);
    const cv = { drop: 'drop coverage on the pick', level: 'big up to the level of the screen', hedge: 'bigs hedge hard on the pick' }[c];
    this.call(def, `${this.abbr(def)} D: ${cv} · ${d > 0.35 ? 'denying the passing lanes' : d < -0.2 ? 'packing the paint' : 'solid man-to-man'}`);
  }
  /**
   * Keeps the picture honest between the scripted moments: a ball left on the floor gets picked up by the
   * team that has it next, and every man on the floor has a defender while the ball is live.
   */
  private looseT = 0;
  private watchdog(dt: number) {
    if (!this.tl || this.ff || this.replaying) return;
    const it = this.tl.items[Math.min(this.cur, this.tl.items.length - 1)];
    if (!it || it.e.k === 'timeout' || it.e.k === 'period' || it.e.k === 'end' || this.comingOut()) { this.looseT = 0; return; }
    const b = this.ball;
    // a big who doesn't handle it never dribbles up the floor: once he is on the move with it, he gives it to a guard
    if (b.holder && !b.fly && it.live && this.giveAt && !/^Intentional/.test(it.e.txt) && b.holder !== this.inbPid && !(this.relBy === b.holder && this.relAt > this.v && this.relAt - this.v < 4)) {   // (not when the shot is his)
      const hp = this.P(b.holder), ga = this.giveAt;
      if (hp && hp.beh.k === 'spot' && this.posN(hp.pid) >= 4 && !(this.sk(hp.pid, 'handle') >= 0.7 && this.zOf(hp.pid, 'ast') >= 0.9) && hyp(hp.x - ga.x, hp.d - ga.d) > 9) {
        const mates = this.on(hp.side).filter(q => q !== hp && (this.posN(q.pid) <= 3 || (this.sk(q.pid, 'handle') >= 0.7 && this.zOf(q.pid, 'ast') >= 0.9)));
        const g = mates.sort((p, q) => this.posN(p.pid) - this.posN(q.pid) || hyp(p.x - hp.x, p.d - hp.d) - hyp(q.x - hp.x, q.d - hp.d))[0];
        if (g && hyp(g.x - hp.x, g.d - hp.d) < 45) { this.giveAt = null; this.pass(g.pid, false, false, true); }
      }
    }
    if (!b.holder && !b.fly && (b.z <= 1.2 || (b.vz !== undefined && b.z < 6))) {
      this.looseT += dt;
      // a live ball lying just over the line (left there by an inbound) is played back in: players may not step out for it
      if (it.live && this.looseT > 0.4 && !(this.pickup && this.pickup.pid === this.inbPid) && (b.d < 0.3 || b.d > WID - 0.3 || b.x < 0.3 || b.x > LEN - 0.3)) { b.d = Math.max(0.6, Math.min(WID - 0.6, b.d)); b.x = Math.max(0.6, Math.min(LEN - 0.6, b.x)); }
      if (this.looseT > 0.3) {
        const side = this.possSide(this.cur);
        const pk = this.pickup && this.looseT < 2 ? this.P(this.pickup.pid) : null;   // (somebody is on his way to it already: nobody else goes)
        const p = pk && pk.side === side && hyp(pk.x - b.x, pk.d - b.d) < 16 ? pk : this.on(side).sort((a, c) => hyp(a.x - b.x, a.d - b.d) - hyp(c.x - b.x, c.d - b.d))[0];
        if (p) {
          if (hyp(p.x - b.x, p.d - b.d) < 2.4) { this.give(p.pid); this.looseT = 0; }
          // nobody is getting to it (the play has moved on): it is rolled to the nearest man, low along the floor
          else if (it.live && this.looseT > 2.0) { const to = p.pid; this.pickup = null; this.flyBall(p.x, p.d, 2.5, 2.2, Math.min(1.1, 0.3 + hyp(p.x - b.x, p.d - b.d) / 60), () => this.give(to), to); if (this.ball.fly) this.ball.fly.bounce = true; this.looseT = 0; }
          else { p.beh = { k: 'spot' }; const m = it.live && p.pid !== this.inbPid ? 0.8 : -9; this.go(p, Math.max(m, Math.min(LEN - m, b.x)), Math.max(m, Math.min(WID - m, b.d)), RUN); this.chasers.add(p.pid); }   // live: he waits for it at the line
        }
      }
    } else if (!b.holder && !b.fly && it.live && !(this.pickup && this.P(this.pickup.pid) && hyp(this.P(this.pickup.pid)!.x - b.x, this.P(this.pickup.pid)!.d - b.d) < 8)) {
      // in play, but the ball is still in the official's hands (or off the floor): it goes to the team that has it
      this.looseT += dt;
      if (this.looseT > 1.0) {
        const side = this.possSide(this.cur);
        const p = this.on(side).sort((a, c) => hyp(a.x - b.x, a.d - b.d) - hyp(c.x - b.x, c.d - b.d))[0];
        if (p) { const to = p.pid; this.flyBall(p.x, p.d, 4.5, Math.max(5, b.z + 1), Math.min(0.7, 0.2 + hyp(p.x - b.x, p.d - b.d) / 40), () => this.give(to), to); }
        this.looseT = 0;
      }
    } else this.looseT = 0;
    // nobody left alone: a defender without a man takes the nearest unguarded one
    const hold = b.holder ? this.P(b.holder) : null;
    if (hold && it.live) {
      const off = hold.side, def = other(off);
      const guarded = new Set<string>();
      for (const q of this.on(def)) { const bh = q.beh as any; if ((bh.k === 'guard' || bh.k === 'mark' || bh.k === 'box' || bh.k === 'zone' || bh.k === 'follow') && (bh.man === undefined || this.P(bh.man)?.side === off)) { if (bh.man) guarded.add(bh.man); if (bh.pid) guarded.add(bh.pid); if (bh.k === 'zone') guarded.add('zone'); } }
      if (guarded.has('zone')) return;
      const free = this.on(off).filter(o => !guarded.has(o.pid));
      const idle = this.on(def).filter(q => { const bh = q.beh as any; return bh.k === 'spot' || ((bh.k === 'guard' || bh.k === 'box') && this.P(bh.man)?.side !== off) || (bh.k === 'guard' && !this.P(bh.man)); });
      for (const q of idle) {
        if (!free.length) break;
        free.sort((a, c) => hyp(a.x - q.x, a.d - q.d) - hyp(c.x - q.x, c.d - q.d));
        const o = free.shift()!;
        this.assign(o.pid, q.pid);
        q.beh = { k: 'guard', man: o.pid, tight: 0 };
      }
    }
  }
  /** Half-court man-to-man between plays: every offensive player has exactly one defender, and defenders left on
   *  someone else (help, a rotation, a closeout from the last action) go back to their own man. */
  private honest(off: Side) {
    if (this.scheme === 'zone' || this.v < this.pressUntil) return;
    const O = this.on(off), D = this.on(other(off));
    // matchups of men who have left the floor (substitutions) free their defender
    for (const [o, d] of [...this.match]) if (!O.some(p => p.pid === o) || !D.some(p => p.pid === d)) this.match.delete(o);
    for (const p of O) {
      if (this.defOf(p.pid) && !this.defOf(p.pid)!.leaving) continue;
      const used = new Set([...this.match.values()]);
      const free = D.filter(d => !used.has(d.pid)).sort((a, b) => hyp(a.x - p.x, a.d - p.d) - hyp(b.x - p.x, b.d - p.d))[0];
      if (free) this.match.set(p.pid, free.pid);
    }
    for (const [o, d] of this.match) {
      const dp = this.P(d);
      if (!dp || dp.side === off || !this.players.has(o)) continue;
      if (dp.beh.k !== 'guard' || dp.beh.man !== o) dp.beh = { k: 'guard', man: o, tight: 0 };
    }
  }
  private retreat(def: Side) {
    // the defence sprints back, then picks up its man
    this.ord(def).forEach((p, i) => {
      const man = [...this.match].find(([, d]) => d === p.pid)?.[0];
      p.beh = { k: 'back', man: man ?? '', slot: i };
    });
  }

  // ------------------------------------------------------------ lineups
  /** where a team's bench is (feet along the court), and the spot at the scorer's table where subs wait */
  benchX(side: Side) { return side === 'h' ? 19 : 66.5; }
  tableSpot(side: Side, i: number) { return { x: 47 + (side === 'h' ? -1 : 1) * (2.4 + i * 1.9), d: -2.6 }; }

  setLineups(h: string[], a: string[], snap = false, bench = false) {
    const keep = new Set([...h, ...a]);
    const outs: Record<Side, PSprite[]> = { h: [], a: [] };
    for (const [pid, p] of this.players) if (!keep.has(pid)) {
      if (snap) { this.players.delete(pid); continue; }
      // the man coming out walks off to his bench
      if (!p.leaving) { outs[p.side].push(p); p.leaving = true; this.go(p, this.benchX(p.side) + (hash01(pid) - 0.5) * 8, -4.6, (p as any).hurt ? WALK * 1.1 : JOG * 0.8); p.slap = false; }
    }
    const n: Record<Side, number> = { h: 0, a: 0 };
    for (const [side, ids] of [['h', h], ['a', a]] as const) for (const pid of ids) {
      const ex = this.players.get(pid);
      if (ex) { if (ex.leaving) { ex.leaving = false; } continue; }
      const rep = outs[side].shift();
      if (snap) { this.addPlayer(pid, side, 47, 25); continue; }
      // the sub comes in from the scorer's table and takes the place of the man he replaces
      const w = this.waiting.findIndex(x => x.pid === pid);
      const at = bench ? { x: this.benchX(side) + (n[side]++ - 2) * 2.2, d: -1.5 } : this.tableSpot(side, w >= 0 ? this.waiting[w].i : n[side]++);   // after a break they come out of the huddle
      const p = this.addPlayer(pid, side, at.x, at.d);
      p.slap = false; p.inFor = rep?.pid;
      // he hurries to his spot (on a trip to the line he must be set before the shot goes up)
      { const tx = rep ? rep.x : 47, td = rep ? rep.d : 25; this.go(p, tx, td, Math.max(JOG, Math.min(RUN, hyp(p.x - tx, p.d - td) / 1.6))); }
    }
    this.waiting = this.waiting.filter(x => !this.players.has(x.pid));
    if (this.ball.holder && !this.players.has(this.ball.holder)) this.ball.holder = null;
  }

  // ------------------------------------------------------------ simulation
  // ---------------------------------------------------------------- matchups and roles
  /** how well he defends, 0..1 (from his ratings) */
  defQ(pid: string | null | undefined) { return this.o.looks?.[pid ?? '']?.def ?? 0.5; }
  /** how far behind a defender falls: a stopper stays attached to his man, a weak defender trails him */
  lagF(pid: string | null | undefined) {
    const o = this.lagOv;
    if (o && pid === o.pid && this.v >= o.from && this.v <= o.until) return o.f;   // the engine's verdict on this shot
    return Math.max(0.55, Math.min(1.85, 1.6 - 1.1 * this.defQ(pid)));
  }
  /** this play's defender: beaten (he trails, far behind) or on top of it (right there) – as the engine decided */
  private lagOv: { pid: string; f: number; from: number; until: number } | null = null;
  /** the shot's defender and how he did (ring under his feet), and the tag at the release */
  private dRing: { pid: string; v: 'beaten' | 'even' | 'on'; from: number; until: number; rel?: number; rim?: boolean; dm?: string | null } | null = null;
  private tag: { pid: string; text: string; color: string; t: number; dur: number } | null = null;
  archOf(pid: string | null | undefined) { return this.o.looks?.[pid ?? '']?.arch ?? 'role'; }
  /** 0..1 skills from the ratings: every move's frequency and quality grows with them gradually (archetypes add a little) */
  private zOf(pid: string | null | undefined, k: string) { return this.o.looks?.[pid ?? '']?.zs?.[k] ?? 0; }
  private cl(x: number) { return Math.max(0, Math.min(1, x)); }
  sk(pid: string | null | undefined, what: 'handle' | 'finish' | 'post' | 'pass' | 'reb' | 'orb' | 'blk' | 'stl' | 'def' | 'shoot') {
    const z = (k: string) => this.zOf(pid, k), lk = this.o.looks?.[pid ?? ''], ath = lk?.ath ?? 0.5, a = this.archOf(pid);
    const bonus = (ids: string[]) => (ids.includes(a) ? 0.12 : 0);
    switch (what) {
      case 'handle': return this.cl(0.5 + 0.17 * z('ast') - 0.12 * z('tov') + 0.08 * z('usg') + bonus(['general', 'creator', 'pointfwd']));
      case 'finish': return this.cl(0.5 + 0.15 * z('ins') + 0.1 * z('drw') + 0.5 * (ath - 0.5) + bonus(['slasher', 'runner']));
      case 'post': return this.cl(0.45 + 0.18 * z('ins') + 0.025 * ((lk?.ht ?? 79) - 79) + bonus(['post', 'playbig']));
      case 'pass': return this.cl(0.5 + 0.22 * z('ast') + bonus(['general', 'playbig', 'pointfwd']));
      case 'reb': return this.cl(0.5 + 0.1 * (z('orb') + z('drb')) + 0.02 * ((lk?.ht ?? 79) - 79) + bonus(['glass']));
      case 'orb': return this.cl(0.5 + 0.2 * z('orb') + bonus(['glass', 'runner']));
      case 'blk': return this.cl(0.5 + 0.2 * z('blk') + bonus(['protector', 'unicorn']));
      case 'stl': return this.cl(0.5 + 0.2 * z('stl') + bonus(['lockdown']));
      case 'def': return this.cl((lk?.def ?? 0.5) + bonus(['lockdown', 'twoway', '3d']) * 0.5);
      case 'shoot': return this.cl(0.5 + 0.2 * z('tp') + bonus(['sniper', 'stretch']));
    }
  }

  // ---------------------------------------------------------------- the referee
  /** Corrections the rules made (for checks): out of bounds, 3 seconds at both ends, the lane on free throws,
   *  the ball going back over half court, more than five on the floor. */
  paused = false;
  readonly rules = { bounds: 0, off3: 0, def3: 0, ftLane: 0, ftLine: 0, back: 0, five: 0, longPass: 0, hold: 0, late: 0, threeIn: 0, twoOut: 0, offSpot: 0, facing: 0, eightSec: 0, unguarded: 0, holderOut: 0, speed: 0, behind: 0, dunkFar: 0, staleMark: 0, wrongMan: 0, flyLoose: 0, shotFar: 0, waits: 0, underRim: 0, thruNet: 0, bigDribble: 0, rebBeat: 0, crossPass: 0, backPass: 0, crowd: 0, blkFar: 0, teleport: 0, ifoul: 0, ifoulAt: 0 };
  readonly ruleLog: string[] = [];
  private ruleSeen = new Set<string>();
  /** one count per player, play and rule (not per frame) */
  private flag(rule: keyof PixelCourt['rules'], p: PSprite | null, info = '') {
    const key = `${rule}|${p?.pid ?? ''}|${this.cur}`;
    if (this.ruleSeen.has(key)) return;
    this.ruleSeen.add(key); if (this.ruleSeen.size > 4000) this.ruleSeen.clear();
    this.rules[rule]++;
    if (this.ruleLog.length < 800) this.ruleLog.push(`${rule} ${this.tl?.items?.[this.cur]?.e.k} ${p ? this.o.names[p.pid] : ''} ${p ? p.beh.k : ''} ${info}`);
  }
  private laneT = new Map<string, number>();
  private outUntil = new Map<string, number>();
  private crossed: Side | null = null;
  inbPid: string | null = null;
  chasers = new Set<string>();
  lastGive: { pid: string; v: number } | null = null; giveAt: { x: number; d: number } | null = null;
  private backT = 0; private backSide: Side | null = null;
  inbDone = false;
  pendFoul: { f: string; a: string; side: Side; until: number } | null = null;
  curSet = ''; curHow = ''; crowdT = 0; blkPid: string | null = null;
  private inspT = new Map<string, number>();
  private inPaint(x: number, d: number, B: { x: number; d: number }) { return Math.abs(x - (B.x < 47 ? 0 : LEN)) < 19 && Math.abs(d - 25) < 8; }
  /** The rules of the game, every step: players stay on the floor (only the inbounder steps out), nobody stays in the
   *  lane for three seconds (the offence always, the defence from 2001–02 unless he is guarding someone), the lane is
   *  clear while a free throw is shot, and once over half court the ball does not go back. */
  private referee(h: number) {
    const it = this.tl?.items?.[this.cur]; if (!it) return;
    const kind = it.e.k;
    const LIVE = ['make2', 'make3', 'miss2', 'miss3', 'tov', 'orb', 'drb', 'blk', 'foul'];
    const live = LIVE.includes(kind) && !this.comingOut();
    const holder = this.P(this.ball.holder);
    const off: Side | null = holder && !this.ball.fly ? holder.side : null;
    const ft = kind === 'ft' || kind === 'ftm';
    const counts: Record<string, number> = { h: 0, a: 0 };
    const v = this.v;
    // spacing: in the half court no more than one team-mate stands within 9 ft of the man with the ball (a screener)
    if (live && holder && off && !this.fbOn && Math.abs(holder.x - this.basket(off).x) < 40) {
      const near = this.on(off).filter(q => q !== holder && hyp(q.x - holder.x, q.d - holder.d) < 9 && hyp(q.tx - holder.x, q.td - holder.d) < 9);   // parked there, not running past
      this.crowdT = near.length >= 2 ? this.crowdT + h : 0;
      if (this.crowdT > 1.0) { this.crowdT = -3; this.flag('crowd', holder, `${near.map(q => `${this.o.names[q.pid]}:${q.beh.k} d=${hyp(q.x - holder.x, q.d - holder.d).toFixed(1)} t=${hyp(q.tx - holder.x, q.td - holder.d).toFixed(1)} rel=${(this.v - ((q as any).relocT ?? -99)).toFixed(1)} pose=${q.pose} v=${hyp(q.vx, q.vd).toFixed(0)}`).join(' ')} set=${this.curSet} how=${this.curHow} hv=${hyp(holder.vx, holder.vd).toFixed(0)} hx=${holder.x.toFixed(0)},${holder.d.toFixed(0)}`); }
    } else this.crowdT = 0;
    for (const p of this.players.values()) {
      if (p.leaving) continue;
      counts[p.side]++;
      // 1. inside the lines (targets too) – except the man inbounding the ball
      if (live && p.pid !== this.inbPid && this.pickup?.pid !== p.pid && !(this.ball.holder === p.pid && (p.x < 0 || p.x > LEN || p.d < 0 || p.d > WID))) {
        const cx = (x: number) => Math.max(0.8, Math.min(LEN - 0.8, x)), cd = (d: number) => Math.max(0.8, Math.min(WID - 0.8, d));
        const outNow = p.x < 0 || p.x > LEN || p.d < 0 || p.d > WID;     // the inbounder stepping back in is not a violation
        if ((cx(p.tx) !== p.tx || cd(p.td) !== p.td) && !outNow) { if (!this.inbPid) this.flag('bounds', p, `now=${this.v.toFixed(1)} end=${(p as any).endSrc ?? ''} src=${(p as any).goSrc ?? ''} t=${p.tx.toFixed(1)},${p.td.toFixed(1)} hold=${this.ball.holder === p.pid} inb=${this.inbPid ? this.o.names[this.inbPid] : '-'} pk=${this.pickup ? this.o.names[this.pickup.pid] : '-'} ball=${this.ball.x.toFixed(0)},${this.ball.d.toFixed(1)} fly=${!!this.ball.fly} into=${(this.v - it.a).toFixed(1)}`); p.tx = cx(p.tx); p.td = cd(p.td); }
        else if (outNow) { p.tx = cx(p.tx); p.td = cd(p.td); }
        if (!outNow && cx(p.x) !== p.x || cd(p.d) !== p.d) { const m = 13 * h, st = (a: number, b: number) => (Math.abs(b - a) <= m ? b : a + Math.sign(b - a) * m); p.x = st(p.x, cx(p.x)); p.d = st(p.d, cd(p.d)); }   // (he steps back over the line, he is not put there)
      }
      // 3. free throws: the shooter is on the line for every attempt (also the second one, after the high five),
      //    and the lane stays clear until the ball is released (lane spots are outside it)
      if (ft && p.pid === this.pidOf(it.e, 'fta') && p.z < 0.3 && this.v - it.a > 0.2) {
        const B = this.basket(it.e.s as Side), fx = B.x - this.dir(it.e.s as Side) * FT_REL;
        if (hyp(p.tx - fx, p.td - 25) > 0.3 && !p.five) { p.tx = fx; p.td = 25; if (p.beh.k !== 'spot') p.beh = { k: 'spot' }; }
        const away = hyp(p.x - fx, p.d - 25);
        if (away > 0.4) p.spd = Math.max(p.spd, away > 5 ? SPRINT : RUN);   // he hurries to the line: he never shoots from short of it
        if (it.b - this.v < 0.9 && away > 1.2) this.flag('ftLine', p, `off by ${away.toFixed(1)} ft pose=${p.pose} pt=${p.pt.toFixed(2)} spd=${p.spd.toFixed(0)} v=${hyp(p.vx, p.vd).toFixed(1)} t=${hyp(p.tx - fx, p.td - 25).toFixed(1)} stun=${(p.stun ?? 0).toFixed(2)} into=${(this.v - it.a).toFixed(2)} len=${(it.b - it.a).toFixed(2)} five=${!!p.five} beh=${p.beh.k}`);
      }
      if (ft && p.pid !== this.hl?.pid && p.z < 0.3 && this.v < it.b - 0.7) {
        for (const side of ['h', 'a'] as Side[]) {
          const B = this.basket(side);
          if (!p.five && this.inPaint(p.tx, p.td, B) && hyp(p.tx - B.x, p.td - B.d) > 2) {   // (the team-mate slapping his hand between free throws may step in)
 this.flag('ftLane', p, `t=${p.tx.toFixed(1)},${p.td.toFixed(1)}`); p.td = p.td < 25 ? 16.2 : 33.8; }
        }
      }
      // 2. three seconds
      if (!live || !off) { this.laneT.delete(p.pid); continue; }
      const B = this.basket(off);
      const inLane = this.inPaint(p.x, p.d, B);
      if (!inLane) { this.laneT.delete(p.pid); if ((this.outUntil.get(p.pid) ?? 0) < v) this.outUntil.delete(p.pid); continue; }
      const lineD = p.d < 25 ? 15.8 : 34.2;
      if (p.side === off) {
        if (p.pid === this.ball.holder || p.beh.k === 'arrive' || p.z > 0.3) { this.laneT.delete(p.pid); continue; }
        const t = (this.laneT.get(p.pid) ?? 0) + h; this.laneT.set(p.pid, t);
        if (t > 2.6) { this.flag('off3', p); p.td = lineD; p.spd = Math.max(p.spd, JOG); this.laneT.delete(p.pid); }
      } else if ((this.o.season ?? 2000) >= 2002) {
        const guarding = [...this.players.values()].some(q => q.side === off && !q.leaving && hyp(q.x - p.x, q.d - p.d) < 6.5);
        if (guarding || p.z > 0.3) { this.laneT.delete(p.pid); continue; }
        const t = (this.laneT.get(p.pid) ?? 0) + h; this.laneT.set(p.pid, t);
        if (t > 2.4) { this.flag('def3', p); this.outUntil.set(p.pid, v + 1.2); this.laneT.delete(p.pid); }
        if ((this.outUntil.get(p.pid) ?? 0) > v) { p.td = lineD; p.spd = Math.max(p.spd, JOG); }
      }
    }
    if (counts.h > 5 || counts.a > 5) this.flag('five', null, `${counts.h}/${counts.a}`);
    // ---- inspector (counts what does not look like basketball; the fixes live where the play is staged)
    if (live && holder && !this.ball.fly) {
      const s2 = this.dir(holder.side), inBack = (holder.x - 47) * s2 < 0;
      if (holder.pid !== this.inbPid && (holder.x < -0.5 || holder.x > LEN + 0.5 || holder.d < -0.5 || holder.d > WID + 0.5)) this.flag('holderOut', holder, `at ${holder.x.toFixed(0)},${holder.d.toFixed(0)} inb=${this.inbPid ? this.o.names[this.inbPid] : '-'} done=${this.inbDone} how=${this.curHow} into=${(this.v - (this.tl?.items[this.cur]?.a ?? 0)).toFixed(1)} pk=${this.pickup ? this.o.names[this.pickup.pid] : '-'}`);
      // 8 seconds to bring it over half court (10 before 2001–02)
      if (inBack && this.backSide === holder.side) { this.backT += h; if (this.backT > ((this.o.season ?? 2000) >= 2002 ? 8 : 10)) this.flag('eightSec', holder, `${this.backT.toFixed(1)} s`); }
      else { this.backSide = inBack ? holder.side : null; this.backT = 0; }
      // a big man with no handle dribbling the length of the floor
      if (this.giveAt && this.posN(holder.pid) >= 4 && this.sk(holder.pid, 'handle') < 0.62 && hyp(holder.x - this.giveAt.x, holder.d - this.giveAt.d) > 28) { this.flag('bigDribble', holder, `${hyp(holder.x - this.giveAt.x, holder.d - this.giveAt.d).toFixed(0)} ft set=${this.curSet} ev=${this.tl?.items[this.cur]?.e.k} fb=${this.fbOn} how=${(this.giveAt as any).how} dt=${(this.v-(this.giveAt as any).v).toFixed(1)} src=${(this.giveAt as any).src} beh=${holder.beh.k}`); this.giveAt = null; }
      // a driver who got to the rim does not stand there waiting for the defence
      { const B0 = this.basket(holder.side), dr = hyp(holder.x - B0.x, holder.d - B0.d), v0 = hyp(holder.vx, holder.vd);
        const k3 = 'w' + holder.pid, t3 = (this.inspT.get(k3) ?? 0) + h;
        const still = dr < 13 && v0 < 1.5 && holder.pt <= 0 && !this.backingDown(holder) && this.relBy === holder.pid && this.relAt > this.v;
        this.inspT.set(k3, still ? t3 : 0);
        if (still && t3 > 0.6) { this.flag('waits', holder, `set=${this.curSet} toRel=${(this.relAt - this.v).toFixed(2)} dr=${dr.toFixed(1)} beh=${holder.beh.k} ${(holder.beh as any).at ? 'at=' + ((holder.beh as any).at - this.v).toFixed(2) : ''}`); this.inspT.set(k3, -5); } }
      // half-court defence: everybody guarded, the on-ball man between his man and the basket
      if (!inBack && !this.fbOn && this.pre() && this.scheme !== 'zone') {
        const B = this.basket(holder.side);
        for (const p of this.players.values()) {
          if (p.leaving) continue;
          if (p.side === holder.side) {
            const room = this.inside(p.pid) ? 13 : 9;   // sagging off a big who does not shoot is basketball
            const near = [...this.players.values()].some(q => q.side !== p.side && !q.leaving && hyp(q.x - p.x, q.d - p.d) < room);
            const k2 = 'u' + p.pid; const t = (this.inspT.get(k2) ?? 0) + h; this.inspT.set(k2, near ? 0 : t);
            if (!near && t > 0.8 && hyp(p.x - B.x, p.d - B.d) < 30) {
              // nobody left alone in the half court before the play: his man (or the nearest free defender) picks him up
              let d0 = this.defOf(p.pid);
              this.flag('unguarded', p, `set=${this.curSet} into=${(this.v - it.a).toFixed(1)} fin=${(this.finalAt - this.v).toFixed(1)} ` + (d0 ? `def=${this.o.names[d0.pid]} ${d0.beh.k}${(d0.beh as any).man ? '→' + this.o.names[(d0.beh as any).man] : ''} ${hyp(d0.x - p.x, d0.d - p.d).toFixed(0)}ft tgt=${hyp(d0.tx - p.x, d0.td - p.d).toFixed(0)} dv=${hyp(d0.vx, d0.vd).toFixed(0)} spd=${d0.spd.toFixed(0)} pose=${d0.pose}:${d0.pt.toFixed(1)} stun=${(d0.stun ?? 0).toFixed(1)} mv=${hyp(p.vx, p.vd).toFixed(0)} pre=${this.pre()} fromB=${hyp(p.x - B.x, p.d - B.d).toFixed(0)} scheme=${this.scheme}` : 'no def'));
              if (!d0 || d0.leaving) { d0 = [...this.players.values()].filter(q => q.side !== p.side && !q.leaving && !(q.beh.k === 'guard' && q.beh.man === holder.pid)).sort((q1, q2) => hyp(q1.x - p.x, q1.d - p.d) - hyp(q2.x - p.x, q2.d - p.d))[0] ?? null; if (d0) this.assign(p.pid, d0.pid); }
              if (d0 && d0.pid !== this.blkPid && !(d0.beh.k === 'guard' && d0.beh.man === holder.pid)) d0.beh = { k: 'guard', man: p.pid, tight: 0.5 };
              this.inspT.set(k2, 0);
            }
          } else if (p.beh.k === 'guard' && p.beh.man === holder.pid) {
            const behind = hyp(p.x - B.x, p.d - B.d) > hyp(holder.x - B.x, holder.d - B.d) + 1.5;
            const k2 = 'b' + p.pid; const t = (this.inspT.get(k2) ?? 0) + h; this.inspT.set(k2, behind ? t : 0);
            if (behind && t > 1.6) this.flag('behind', p, `h=${this.o.names[holder.pid]} hv=${hyp(holder.vx, holder.vd).toFixed(1)} pv=${hyp(p.vx, p.vd).toFixed(1)} pspd=${p.spd.toFixed(0)} gap=${(hyp(p.x - B.x, p.d - B.d) - hyp(holder.x - B.x, holder.d - B.d)).toFixed(1)} sep=${hyp(p.x - holder.x, p.d - holder.d).toFixed(1)} hbeh=${holder.beh.k} stun=${(p.stun ?? 0).toFixed(1)} pose=${p.pose} set=${this.curSet} into=${(this.v - it.a).toFixed(1)} fin=${(this.finalAt - this.v).toFixed(1)} hx=${holder.x.toFixed(0)},${holder.d.toFixed(0)}`);
          }
        }
      }
    }
    // a defender's man is the one the matchups give him: a stale 'guard' on somebody else (left over from an action
    // whose matchups changed) is corrected – before the final action, outside a zone and a press
    if (live && this.pre() && this.scheme !== 'zone' && this.v >= this.pressUntil) for (const p of this.players.values()) {
      if (p.leaving || p.beh.k !== 'guard') continue;
      const mine = [...this.match].find(([, d]) => d === p.pid)?.[0];
      if (mine && mine !== p.beh.man && this.players.has(mine) && this.match.get(p.beh.man) !== p.pid) { this.flag('wrongMan', p, `set=${this.curSet} was=${this.o.names[p.beh.man]} mine=${this.o.names[mine]} hold=${this.ball.holder === p.beh.man}`); p.beh = { k: 'guard', man: mine, tight: 0.5 }; }
    }
    // a help or closeout assignment ends with the play: before the final action a defender stuck on someone else's
    // man for too long goes back to his own (that is what left shooters alone)
    if (live && this.pre()) for (const p of this.players.values()) {
      if (p.beh.k !== 'mark' || p.leaving) { this.inspT.delete('m' + p.pid); continue; }
      const t = (this.inspT.get('m' + p.pid) ?? 0) + h; this.inspT.set('m' + p.pid, t);
      if (t > 0.8) { const man = [...this.match].find(([, d]) => d === p.pid)?.[0]; if (man && this.players.has(man)) { p.beh = { k: 'guard', man, tight: 0.5 }; this.flag('staleMark', p); } this.inspT.delete('m' + p.pid); }
    }
    for (const p of this.players.values()) if (!p.leaving && hyp(p.vx, p.vd) > 31) this.flag('speed', p, hyp(p.vx, p.vd).toFixed(0));
    // 5. transition: once the ball is over half court, a teammate still in the back court and a defender still
    //    on the wrong end sprint (a stale target in the wrong half is replaced)
    if (live && holder && !this.ball.fly) {
      const s2 = this.dir(holder.side);
      // (a trailer a few steps behind half court as the ball crosses is normal basketball: only a man still deep in
      //  the back court when the ball is well into the front court is late)
      // as soon as the ball crosses, a team-mate standing on a stale back-court spot heads up the floor
      if ((holder.x - 47) * s2 > 0) for (const p of this.players.values()) {
        if (p.leaving || p.pt > 0 || p === holder || p.five || p.side !== holder.side || p.beh.k !== 'spot' || p.pid === this.inbPid) continue;
        if ((p.x - 47) * s2 < -2 && (p.tx - 47) * s2 < 4) { const hs = this.homeSpots(p.side), sp = this.spot(p.side, hs.get(p.pid) ?? 'lw'); p.tx = sp.x; p.td = sp.d; p.ax = sp.x; p.ad = sp.d; p.spd = Math.max(p.spd, (p.x - 47) * s2 < -14 ? SPRINT : RUN); }
      }
      if ((holder.x - 47) * s2 > 10) for (const p of this.players.values()) {
        if (p.leaving || p.pt > 0 || p === holder || p.five) continue;
        const wrong = (p.x - 47) * s2 < -14;
        if (!wrong) continue;
        if ((p.tx - 47) * s2 < 4 && p.beh.k === 'spot') { p.tx = 47 + s2 * (p.side === holder.side ? 22 : 30); p.ax = p.tx; p.spd = Math.max(p.spd, RUN); }
        if (p.spd < SPRINT && (p.tx - 47) * s2 > -14 && p.beh.k !== 'arrive') p.spd = SPRINT;   // the play is at the other end: he hustles to catch up
        if (p.spd < SPRINT) { this.flag('late', p, `${p.side === holder.side ? 'off' : 'def'} x=${p.x.toFixed(0)} t=${p.tx.toFixed(0)} spd=${p.spd.toFixed(0)} into=${(this.v - it.a).toFixed(1)} v=${hyp(p.vx, p.vd).toFixed(1)} mul=${p.mul} stun=${(p.stun ?? 0).toFixed(1)} pose=${p.pose}:${p.pt.toFixed(1)} beh=${p.beh.k} ev=${this.curHow}`); p.spd = SPRINT; }
      }
    }
    // 4. back court: once the ball handler has brought it over half court he does not take it back
    if (live && holder && !this.ball.fly && holder.pid !== this.inbPid) {
      const s2 = this.dir(holder.side), front = (holder.x - 47) * s2 > 1;
      if (this.crossed !== null && this.crossed !== holder.side) this.crossed = null;
      if (front) this.crossed = holder.side;
      else if (this.crossed === holder.side && (holder.x - 47) * s2 < -0.3) { holder.x = Math.max(holder.x * s2, (47 + s2 * 1.2) * s2) * s2; if ((holder.tx - 47) * s2 < 1.2) holder.tx = 47 + s2 * 2; this.flag('back', holder, `x=${holder.x.toFixed(1)} tx=${holder.tx.toFixed(1)} vx=${holder.vx.toFixed(1)} t=${(this.v - (this.tl?.items?.[this.cur]?.a ?? 0)).toFixed(1)} side=${holder.side}`); }
    } else if (!holder && !this.ball.fly) this.crossed = null;
    try { (globalThis as any).__arenaRules = this.rules; (globalThis as any).__arenaLog = this.ruleLog; (globalThis as any).__arena = this; } catch { /* */ }
  }

  private behave() {
    const bp = this.ballPos();
    const liveNow = !!this.tl?.items[this.cur]?.live && !this.comingOut();   // spacing rules are for live play, not for players lined up at a free throw
    for (const p of this.players.values()) {
      // in a zone, man-to-man assignments from the play calls don't stick: back to his area
      if (this.scheme === 'zone' && p.zslot !== undefined && (p.beh.k === 'guard' || p.beh.k === 'follow') && this.ball.holder && this.P(this.ball.holder)?.side !== p.side) p.beh = { k: 'zone', slot: p.zslot, side: p.side };
      const b = p.beh;
      if (b.k === 'spot') {
        // spacing: an off-ball team-mate does not park on top of the man with the ball – he clears out (not a
        // screener, not the man about to get the ball, not in a hand-off set)
        const hd = this.P(this.ball.holder);
        if (liveNow && hd && hd !== p && hd.side === p.side && !this.ball.fly && !this.fbOn && this.curSet !== 'dho' && p.pose !== 'screen' && !this.inPick(p.pid) && this.pendPass?.to !== p.pid
          && this.v - ((p as any).relocT ?? -9) > 1.2 && Math.abs(hd.x - this.basket(p.side).x) < 40 && hyp(p.x - hd.x, p.d - hd.d) < 7.5 && hyp(p.tx - hd.x, p.td - hd.d) < 9) {
          const B = this.basket(p.side), s = this.dir(p.side);
          let ux = p.x - hd.x, ud = p.d - hd.d; const l = hyp(ux, ud);
          if (l < 1) { ux = 0; ud = p.d < 25 ? -1 : 1; } else { ux /= l; ud /= l; }
          let nx = hd.x + ux * 12, nd = hd.d + ud * 12;
          if ((nx - 47) * s < 6) nx = 47 + s * 6;                 // stays in the front court
          if ((B.x - nx) * s < 1.5) nx = B.x - s * 1.5;            // not behind the backboard
          nd = Math.max(2, Math.min(WID - 2, nd));
          if ((B.x - nx) * s < 19.5 && Math.abs(nd - 25) < 8.5) nd = 25 + (nd < 25 ? -9.5 : 9.5);   // not into the lane (3 seconds)
          (p as any).relocT = this.v; p.ax = nx; p.ad = nd; this.go(p, nx, nd, RUN);
          continue;
        }
        // two off-ball team-mates parked on the same spot: the second one fills another spot (the corner and the wing,
        // never two men in one corner)
        if (liveNow && hd && hd !== p && hd.side === p.side && !this.ball.fly && !this.fbOn && p.pose !== 'screen' && !this.inPick(p.pid) && this.pendPass?.to !== p.pid && this.v - ((p as any).relocT ?? -9) > 1.5 && hyp(p.tx - p.x, p.td - p.d) < 1.5) {
          const mate = this.on(p.side).find(q => q !== p && q !== hd && q.beh.k === 'spot' && q.pose !== 'screen' && hyp(q.x - p.x, q.d - p.d) < 5 && hyp(q.tx - q.x, q.td - q.d) < 1.5 && q.pid < p.pid);
          if (mate) {
            const B = this.basket(p.side), s = this.dir(p.side);
            // up the sideline from a corner, or out along the arc
            const fromB = hyp(p.x - B.x, p.d - B.d), ang = Math.atan2(p.d - B.d, (p.x - B.x) * -s) + (p.d < 25 ? 0.75 : -0.75);
            let nx = B.x - s * Math.cos(ang) * Math.max(20, fromB), nd = B.d + Math.sin(ang) * Math.max(20, fromB);
            nd = Math.max(3, Math.min(WID - 3, nd)); if ((nx - 47) * s < 6) nx = 47 + s * 6;
            (p as any).relocT = this.v; p.ax = nx; p.ad = nd; this.go(p, nx, nd, RUN);
            continue;
          }
        }
        // two or three seconds in one place is enough: he drifts along the arc to where there is more room (a corner man lifts, a
        // wing sinks), a big goes from the block to the elbow or back – and his man has to come along
        if (liveNow && hyp(p.vx, p.vd) < 1.5) (p as any).idle = ((p as any).idle ?? 0) + 1 / 60; else if (hyp(p.vx, p.vd) > 5) (p as any).idle = 0;
        if (liveNow && (p as any).idle > 1.9 + hash01(p.pid + '|dr|' + Math.floor(this.v / 6)) * 1.6 && this.ball.holder && this.ball.holder !== p.pid && this.P(this.ball.holder)?.side === p.side && p.pid !== this.inbPid && p.pid !== this.relBy && p.pt <= 0 && this.finalAt - this.v > 2.6 && hyp(p.tx - p.x, p.td - p.d) < 1.2 && !this.inPick(p.pid)) {
          const B = this.basket(p.side), s = this.dir(p.side), rel = (B.x - p.x) * s, mates = this.on(p.side).filter(q => q !== p), h = this.P(this.ball.holder)!;
          (p as any).idle = 0;
          if (rel < 34 && (B.x - h.x) * s < 38) {
            const opts: { x: number; d: number }[] = [];
            if (this.inside(p.pid) && hyp(p.x - B.x, p.d - 25) < 20) { const sd = p.d < 25 ? -1 : 1; opts.push({ x: B.x - s * (rel < 10 ? 15.5 : 6), d: 25 + sd * 9.8 }, { x: B.x - s * (rel < 10 ? 13 : 8), d: 25 + sd * 10.5 }); }
            else { const R = Math.max(23, Math.min(25.5, hyp(p.x - B.x, p.d - 25))), an = Math.atan2(p.d - 25, rel); for (const k of [-0.42, -0.3, 0.3, 0.42]) { const a2 = Math.max(-1.45, Math.min(1.45, an + k)); const d2 = 25 + Math.sin(a2) * R; opts.push({ x: B.x - s * Math.max(1.5, Math.cos(a2) * R), d: Math.max(3, Math.min(WID - 3, d2)) }); } }
            const room = (q: { x: number; d: number }) => Math.min(...mates.map(m => hyp(m.tx - q.x, m.td - q.d)));
            const best = opts.filter(q => hyp(q.x - p.x, q.d - p.d) > 4).sort((a, b) => room(b) - room(a))[0];
            if (best && room(best) > Math.min(13, room(p) - 1)) { p.ax = best.x; p.ad = best.d; p.tx = best.x; p.td = best.d; p.spd = JOG; continue; }
          }
        }
        // nobody stands like a statue in live play: small shuffles around his spot
        if (p.ax !== undefined && this.ball.holder && this.ball.holder !== p.pid && p.pt <= 0 && hyp(p.tx - p.x, p.td - p.d) < 0.6 && !this.inPick(p.pid)) {
          const bucket = Math.floor(this.v / 1.7 + hash01(p.pid) * 7);
          if (hash01(p.pid + '|' + bucket) < 0.55) { p.tx = p.ax + (hash01(p.pid + 'x' + bucket) - 0.5) * 2.2; p.td = (p.ad ?? p.d) + (hash01(p.pid + 'd' + bucket) - 0.5) * 1.6; if (p.pid !== this.inbPid) { p.tx = Math.max(0.8, Math.min(LEN - 0.8, p.tx)); p.td = Math.max(0.8, Math.min(WID - 0.8, p.td)); } p.spd = WALK; }
        }
        continue;
      }
      if (b.k === 'arrive') {
        let dist = hyp(b.x - p.x, b.d - p.d); const left = b.at - this.v;
        // a driver who is there early keeps going (at a jog, toward the rim) – he does not stop and wait
        if (b.carry && dist < 1.4 && left > 0.04) { b.x = b.carry.x; b.d = b.carry.d; b.carry = undefined; b.at = this.v + Math.max(0.3, hyp(b.x - p.x, b.d - p.d) / JOG); dist = hyp(b.x - p.x, b.d - p.d); }
        p.tx = b.x; p.td = b.d;
        // (a shooter dribbles hard into his pull-up – at least a jog; a driver's run to the rim is timed exactly)
        p.spd = Math.max(b.carry ? 3 : JOG, Math.min(SPRINT * 1.3, dist / Math.max(0.12, left) * 1.25));
        if (left <= 0) p.beh = { k: 'spot' };
        continue;
      }
      if (b.k === 'guard' || b.k === 'box' || b.k === 'back') {
        // getting back: he picks up the man the matchups give him now (they may have changed since he turned to run)
        if (b.k === 'back') { const cur = [...this.match].find(([, d]) => d === p.pid)?.[0]; if (cur && cur !== b.man) b.man = cur; }
        const man = this.P(b.man);
        if (b.k === 'back') {
          const B = this.basket(other(p.side)), s = this.dir(other(p.side));
          const slots = [[9, 25], [15, 14], [15, 36], [20, 21], [21, 30]];
          const [rel, dd] = slots[b.slot % 5];
          p.tx = B.x - s * rel; p.td = dd; p.spd = SPRINT;
          const ballNear = Math.abs(bp.x - B.x) < 56;   // as the ball crosses half court he finds his man (no 1.5 s of an open shooter while he leaves the paint)
          if (man && (ballNear || hyp(p.tx - p.x, p.td - p.d) < 3)) p.beh = { k: 'guard', man: man.pid, tight: 0 };
          continue;
        }
        if (!man || man.leaving) { p.beh = { k: 'spot' }; continue; }
        const B = this.basket(man.side);
        const dx = B.x - man.x, dd = B.d - man.d, dist = hyp(dx, dd) || 1;
        if (b.k === 'box') { p.tx = man.x + dx / dist * 2.4; p.td = man.d + dd / dist * 2.4; p.spd = RUN; continue; }
        if (this.ball.holder === man.pid) {
          // a star is picked up tight; a man who cannot hurt them from out there is given room and dared to shoot
          const thr = (this.o.looks?.[man.pid]?.ovr ?? 75) >= 84 ? 0.8 : this.usage(man.pid) < 0.12 && this.sk(man.pid, 'shoot') < 0.45 ? 1.6 : 1;
          const gap = Math.min(7, Math.min(4, dist * 0.35) * thr * (this.pre() ? Math.min(1, this.lagF(p.pid)) * 0.85 : this.lagF(p.pid)));   // a stopper crowds him, a weak defender gives room
          // he plays where the dribbler is going (a quarter second ahead), so a probe toward the rim does not get by him
          const lx = man.x + man.vx * 0.28, ld = man.d + man.vd * 0.28;
          p.tx = lx + dx / dist * gap; p.td = ld + dd / dist * gap;
          // the ball is still in the back court: wait for him a step inside half court (unless pressing)
          const fromB = hyp(p.tx - B.x, p.td - B.d);
          if (fromB > 40 && this.v >= this.pressUntil) { p.tx = B.x + (p.tx - B.x) * 40 / fromB; p.td = B.d + (p.td - B.d) * 40 / fromB; }
          // closing out: sprint, then chop the feet with a hand up
          p.spd = hyp(p.tx - p.x, p.td - p.d) > 5 ? SPRINT : Math.max(RUN, Math.min(SPRINT, hyp(man.vx, man.vd) * 1.25));
        } else {
          const db = hyp(man.x - bp.x, man.d - bp.d);
          const ballRim = hyp(bp.x - B.x, bp.d - B.d);
          // off the ball he sags toward the rim the farther his man is from the ball – but not so far that a
          // shooter stands alone: a big man's defender may sag more, a perimeter player's stays within a closeout
          const bigMan = this.posN(man.pid) >= 4;
          let f = 0.1 + 0.2 * Math.min(1, db / 28) + (ballRim < 12 ? 0.08 : 0) + (bigMan ? 0.06 : 0) - b.tight * 0.12 + (this.pre() ? -0.04 : (this.lagF(p.pid) - 1) * 0.1);
          if (dist > 50) f = 6 / dist;
          let tx = man.x + dx * f, td = man.d + dd * f;
          const hu = this.ball.holder && !this.ball.fly ? Math.min(1.2, this.usage(this.ball.holder)) : 0;   // the star has it: the whole defence leans his way (his gravity)
          const w = (db > 18 ? 0.12 : 0.05) + (this.pre() && db < 22 ? Math.max(0, b.tight) * 0.1 : 0) + (db < 30 ? hu * 0.1 : 0);   // a denying team steps into the passing lane one pass away
          tx += (bp.x - tx) * w; td += (bp.d - td) * w;
          // never more than a long closeout away from his man (a big's man may be given a little more room)
          const sagBig = bigMan && this.inside(man.pid);   // only a big who does not shoot is given room
          const gapMax = this.pre() ? (sagBig ? 8 : 5.5) : sagBig ? 10 : 7.5, gp = hyp(tx - man.x, td - man.d);
          if (gp > gapMax) { tx = man.x + (tx - man.x) * gapMax / gp; td = man.d + (td - man.d) * gapMax / gp; }
          // nobody guards a man 40 feet from the basket: the defence gets back and builds its wall first
          const fromB = hyp(tx - B.x, td - B.d), lim = this.v < this.pressUntil ? 90 : this.pre() ? 28 : 23; // pressing: pick up full court; in the half court shooters are guarded out past the arc
          if (fromB > lim) { tx = B.x + (tx - B.x) * lim / fromB; td = B.d + (td - B.d) * lim / fromB; }
          p.tx = tx; p.td = td; p.spd = hyp(tx - p.x, td - p.d) > (this.pre() ? 3.5 : 12) ? SPRINT : hyp(man.vx, man.vd) > RUN * 0.8 ? Math.max(RUN, hyp(man.vx, man.vd) * 1.1) : RUN;   // in the half court a man left behind sprints back to his man
        }
      } else if (b.k === 'zone') {
        // 2-3 zone: two up top, two on the wings/baseline, the centre in the middle; the whole shape shifts with
        // the ball and whoever's area the ball is in steps up to it
        const off = other(p.side), B = this.basket(off), s2 = this.dir(off);
        // the team's zone: a 2-3 (two up top, three across the back) or a 1-3-1 (a guard at the point, a quick
        // guard roaming the baseline, the forwards on the wings, the centre at the high post)
        const SL: [number, number][] = this.zoneShape(p.side) === '1-3-1' ? [[23, 25], [5, 25], [13, 9], [13, 41], [14.5, 25]] : [[19, 17], [19, 33], [7, 8], [7, 42], [4.5, 25]];
        const [rel, dd0] = SL[b.slot % 5];
        let tx = B.x - s2 * rel, td = dd0;
        tx += (bp.x - tx) * 0.22; td += (bp.d - td) * 0.3;
        const hold = this.P(this.ball.holder);
        if (hold && hold.side === off && !this.ball.fly) {
          const mine = [...this.players.values()].filter(q => q.side === p.side && q.beh.k === 'zone').sort((q1, q2) => {
            const z = (q: PSprite) => { const sl = SL[(q.beh as any).slot % 5]; return hyp(B.x - s2 * sl[0] - hold.x, sl[1] - hold.d); };
            return z(q1) - z(q2);
          })[0];
          if (mine === p) { const dx = B.x - hold.x, ddd = B.d - hold.d, dl = hyp(dx, ddd) || 1; tx = hold.x + dx / dl * 3; td = hold.d + ddd / dl * 3; }
        }
        p.tx = tx; p.td = td; p.spd = hyp(tx - p.x, td - p.d) > 10 ? SPRINT : RUN;
      } else if (b.k === 'follow') {
        const o = this.P(b.pid);
        if (!o) { p.beh = { k: 'spot' }; continue; }
        const lf = this.pre() ? Math.min(1, this.lagF(p.pid)) : this.lagF(p.pid);                                // a weak defender trails the play, a stopper is in his hip pocket
        p.tx = o.x + b.dx * lf; p.td = o.d + b.dd * lf; p.spd = Math.max(p.spd, RUN);
      } else if (b.k === 'mark') {
        const o = this.P(b.pid);
        if (!o) { p.beh = { k: 'spot' }; continue; }
        const B = this.basket(o.side);
        const dx = B.x - o.x, dd = B.d - o.d, dist = hyp(dx, dd) || 1;
        const g = Math.min(b.dist * (b.dist < 1 ? 1 : this.pre() ? Math.min(1, this.lagF(p.pid)) : this.lagF(p.pid)), dist * 0.5);
        p.tx = o.x + dx / dist * g; p.td = o.d + dd / dist * g; p.spd = SPRINT;
      }
    }
  }

  /** An open shot (the engine's verdict) looks open: the others keep out of his way, his man is a closeout away. */
  private openLook() {
    const o = this.dRing; if (!o || o.rim || o.v !== 'beaten' || o.rel === undefined || this.v < o.from || this.v > o.rel + 0.15) return;
    const a = this.P(o.pid); if (!a) return;
    for (const q of this.on(other(a.side))) {
      if (q.pid === this.blkPid) continue;
      const R = q.pid === o.dm ? (this.v > o.rel - 0.25 ? 4.6 : 6) : 7.5;
      const tx = q.tx - a.x, td = q.td - a.d, l = hyp(tx, td), now = hyp(q.x - a.x, q.d - a.d);
      if (l >= R && now >= R) continue;
      const ux = now > 0.3 ? (q.x - a.x) / now : (this.basket(a.side).x > a.x ? 1 : -1), ud = now > 0.3 ? (q.d - a.d) / now : 0;
      q.tx = Math.max(1, Math.min(LEN - 1, a.x + ux * R)); q.td = Math.max(1, Math.min(WID - 1, a.d + ud * R)); if (now < R - 1) q.spd = Math.max(q.spd, RUN);
    }
  }
  /** Somebody always stops the ball: when the way to the basket opens up for the man who has it and the shot is not his, the
   *  nearest helper steps into it (he reads that and gives it up) – nobody walks in all alone and then passes. And a lay-up
   *  that is going to miss has somebody at his shoulder. */
  private stopper: { pid: string; of: string; t: number } | null = null;
  private stopBall() {
    const it = this.tl?.items?.[this.cur], h = this.ball.fly ? null : this.P(this.ball.holder);
    if (!it?.live || !h || h.pid === this.inbPid || this.inbPid || h.leaving || h.z > 0.25 || this.v < it.a || it.e.k === 'hold') { this.stopper = null; return; }
    const B = this.basket(h.side), dx = B.x - h.x, dd = B.d - h.d, r = hyp(dx, dd); if (r > 23 || r < 1.2) { this.stopper = null; return; }
    const mine = this.relBy === h.pid && this.relAt > this.v && this.relAt - this.v < 1.6, e = it.e;
    const rim = ['layup', 'dunk', 'putback'].includes(e.sk ?? ''), miss = mine && e.k === 'miss2' && !e.op && !(e as any).bk && rim;
    if (mine && !miss && rim) { this.stopper = null; return; }   // his own way to the rim: let him go
    // (a floater or a pull-up of his own: somebody stands between him and the rim, that is why he takes it from there)
    if (miss && this.relAt - this.v > 0.9) { this.stopper = null; return; }
    const ux = dx / r, ud = dd / r, D = this.on(other(h.side)).filter(q => !q.leaving && !(q.stun && q.stun > 0) && !(q.pose === 'fall' && q.pt > 0));
    // is anybody in the way already?
    const inWay = (q: PSprite) => { const ax = q.x - h.x, ad = q.d - h.d, t = ax * ux + ad * ud, w = Math.abs(ax * ud - ad * ux); return t > 0.4 && t < Math.min(r, 13) && w < 2.3; };
    const cur = this.stopper && this.stopper.of === h.pid ? this.P(this.stopper.pid) : null;
    if (D.some(q => q !== cur && inWay(q)) && !(miss && cur)) { if (this.stopper && this.v - this.stopper.t > 0.25) this.stopper = null; if (!miss) return; }
    else if (this.stopper) this.stopper.t = this.v;
    const ahead = miss ? Math.min(1.7, r * 0.5) : mine ? Math.max(2.4, Math.min(7, r * 0.55)) : Math.max(1.8, Math.min(6, r * 0.36)), gx = h.x + h.vx * 0.15 + ux * ahead, gd = h.d + h.vd * 0.15 + ud * ahead;
    const own = this.defOf(h.pid), next = this.relBy && this.relBy !== h.pid ? this.defOf(this.relBy) : null;
    const q = cur && D.includes(cur) ? cur : D.slice().sort((a, b) => { const c = (p: PSprite) => hyp(p.x - gx, p.d - gd) + (p === own ? -2.5 : 0) + (p === next && !this.inside(this.relBy!) ? 5 : 0) + (p.pid === this.blkPid ? 3 : 0); return c(a) - c(b); })[0];
    if (!q) return;
    if (!cur) this.stopper = { pid: q.pid, of: h.pid, t: this.v };
    if (!mine && r < 17 && e.k !== 'foul' && h.beh.k === 'spot' && h.pt <= 0) h.spd = Math.min(h.spd, 8.5);   // he sees him coming over and picks up his dribble's pace, he does not run into the paint for nothing
    (q as any).st = { x: gx, d: gd }; if (hyp(q.x - gx, q.d - gd) > 1.5) q.spd = Math.max(q.spd, SPRINT);
    if (miss && this.relAt - this.v < 0.2 && q.pt <= 0 && q.z < 0.1 && hyp(q.x - h.x, q.d - h.d) < 5) { this.jump(q, 1.6, 0.62, 'contest'); this.setPose(q, 'contest', 0.5); }
  }
  /** Running the floor: team-mates of the man bringing it up fill their own lanes instead of running along in his. */
  /** who is part of the action right now (a screen, a hand-off, a cut): they may come close to the ball, the others make room */
  private act: Set<string> = new Set();
  /** Half-court spacing: whoever is not in the action keeps a pass away from the ball and from the other men – the spots the
   *  plays name are where he starts from, the men around him decide where exactly he stands. */
  private spread() {
    const it = this.tl?.items?.[this.cur], h = this.P(this.ball.holder) ?? this.P(this.ball.fly?.to); if (!it?.live || !h || h.pid === this.inbPid || this.inbPid) return;
    const s = this.dir(h.side), B = this.basket(h.side); if ((B.x - h.x) * s > 36) return;
    const all = this.on(h.side), goal = (q: PSprite) => (q === h ? { x: q.x * 0.6 + q.tx * 0.4, d: q.d * 0.6 + q.td * 0.4 } : { x: q.tx, d: q.td });
    const free = all.filter(p => p !== h && p.beh.k === 'spot' && !this.act.has(p.pid) && p.pose !== 'screen' && p.pid !== this.relBy && !p.five && !(this.pendPass?.to === p.pid));
    const at = new Map(all.map(q => [q.pid, goal(q)]));
    for (let it2 = 0; it2 < 3; it2++) for (const p of free) {
      const g = at.get(p.pid)!; let fx = 0, fd = 0;
      for (const q of all) { if (q === p) continue; const o = at.get(q.pid)!, R = q === h ? 17 : 14; let dx = g.x - o.x, dd = g.d - o.d, l = hyp(dx, dd); if (l >= R) continue; if (l < 0.6) { dx = hash01(p.pid) - 0.5; dd = (g.d < 25 ? -1 : 1); l = hyp(dx, dd); } const f = (R - hyp(g.x - o.x, g.d - o.d)) * 0.4; fx += dx / l * f; fd += dd / l * f; }
      let x = g.x + fx, d = Math.max(2.6, Math.min(WID - 2.6, g.d + fd));
      let rel = Math.max(1.8, (B.x - x) * s); const rr = hyp(rel, d - 25);
      if (rr > 26.5) { rel = Math.max(1.8, rel * 26.5 / rr); d = 25 + (d - 25) * 26.5 / rr; }
      const inLane = rel < 19.5 && Math.abs(d - 25) < 9.2;
      if (inLane) { if (rel > 15 && !this.inside(p.pid)) rel = 21; else d = 25 + ((d - 25 || g.d - 25) < 0 ? -9.6 : 9.6); }     // not into the lane (three seconds)
      at.set(p.pid, { x: B.x - s * rel, d });
    }
    for (const p of free) { const g = at.get(p.pid)!; if (hyp(g.x - p.tx, g.d - p.td) < 1.2) continue; (p as any).st = g; if (hyp(g.x - p.x, g.d - p.d) > 4) p.spd = Math.max(p.spd, JOG); }
  }
  private lanes() {
    for (const p of this.players.values()) (p as any).st = undefined;
    this.spread();
    const it = this.tl?.items?.[this.cur], h = this.P(this.ball.holder) ?? this.P(this.ball.fly?.to); if (!it?.live || !h || h.pid === this.inbPid) return;
    const s = this.dir(h.side), B = this.basket(h.side); if ((B.x - h.x) * s < 30 || h.vx * s < 6) return;
    for (const p of this.on(h.side)) {
      if (p === h || p.beh.k !== 'spot' || p.pid === this.inbPid || p.pid === this.relBy) continue;
      const dx = (p.x - h.x) * s, dd = p.d - h.d, togo = (p.tx - p.x) * s;
      if (Math.abs(dx) > 14 || Math.abs(dd) > 12 || togo < 9) continue;
      const side = Math.abs(dd) > 1.2 ? Math.sign(dd) : p.td !== h.d ? Math.sign(p.td - h.d) || 1 : 1;
      (p as any).st = { x: p.x + s * 9, d: Math.max(3, Math.min(WID - 3, p.d + side * 7 * (1 - Math.abs(dd) / 14))) };
    }
  }
  /** the players' own clock: it runs with the play (fast at ×4, slow in a replay, not at all when paused) */
  private animT = 0;
  private physics(dt: number) {
    this.animT += dt;
    const bp = this.ballPos();
    // nobody stands inside anybody else: teammates keep a couple of feet apart, opponents can bump but not overlap
    const sepP = [...this.players.values()].filter(p => !p.leaving);
    for (let i = 0; i < sepP.length; i++) for (let j = i + 1; j < sepP.length; j++) {
      const a = sepP[i], c = sepP[j];
      const min = a.side === c.side ? 2.4 : 1.7;   // opponents lean on each other, they do not stand inside one another
      const dx = c.x - a.x, dd = (c.d - a.d) * 1.4, dist = hyp(dx, dd);
      if (dist >= min || dist < 1e-4) continue;
      const push = Math.min(min - dist, 6 * dt) / 2, ux = dx / dist, ud = dd / dist / 1.4;
      const wa = this.ball.holder === a.pid ? 0.3 : 1, wc = this.ball.holder === c.pid ? 0.3 : 1;
      a.x -= ux * push * wa; a.d -= ud * push * wa; c.x += ux * push * wc; c.d += ud * push * wc;
    }
    for (const [pid, p] of this.players) {
      if (p.hang && p.hang > 0) p.hang -= dt;
      else if (p.jd > 0) { p.jt += dt; const u = p.jt / p.jd; if (u >= 1) { p.jd = 0; p.z = 0; p.downAt = this.v; p.hit = Math.min(1, p.jh / 3.4); if (p.jh > 1.2 && !p.next && LANDS.has(p.pose)) { p.pose = 'land'; p.pt = 0.17; } } else { const w = u < J0 ? 0 : (u - J0) / (1 - J0); p.z = p.jh * 4 * w * (1 - w); } }
      const st = (p as any).st as { x: number; d: number } | undefined, dx = (st?.x ?? p.tx) - p.x, dd = (st?.d ?? p.td) - p.d, dist = hyp(dx, dd);
      if (p.stun && p.stun > 0) p.stun -= dt;
      // a star with the ball is a different animal: quicker, and a first step nobody else has
      const burst = this.ball.holder === pid && !this.ball.fly && p.spd >= RUN ? Math.max(0, Math.min(1, ((this.o.looks?.[pid]?.ovr ?? 75) - 80) / 14)) * (0.6 + 0.4 * (this.o.looks?.[pid]?.ath ?? 0.5)) : 0;
      const vmax = p.pose === 'fall' && p.pt > 0 ? 0 : Math.min(burst ? 29.5 : 1e9, p.spd * p.mul * (1 + 0.16 * burst)) * (p.stun && p.stun > 0 ? 0.25 : 1); // on the floor: he gets up first
      const vdes = dist < 0.08 ? 0 : Math.min(vmax, Math.sqrt(2 * ACC * 0.8 * dist));
      const ux = dist ? dx / dist : 0, ud = dist ? dd / dist : 0;
      let wx = ux * vdes - p.vx, wd = ud * vdes - p.vd;
      const wl = hyp(wx, wd), amax = ACC * (p.spd >= SPRINT ? 1.15 : 1) * (1 + 0.6 * burst) * dt * (p.z > 0.3 && p.beh.k !== 'arrive' ? 0.25 : p.z > 0.3 ? 2.5 : 1);
      if (wl > amax) { wx *= amax / wl; wd *= amax / wl; }
      p.vx += wx; p.vd += wd;
      p.x += p.vx * dt; p.d += p.vd * dt;
      // the legs turn over with the floor that goes by (a stride is as long as his speed and his legs make it); moving backwards they run the other way; a slide has steps of its own
      const hT = this.arena ? (p as any).th as number | undefined : undefined, back = hT !== undefined ? p.vx * Math.cos(hT * Math.PI / 180) + p.vd * 0.68 * Math.sin(hT * Math.PI / 180) < -0.3 * hyp(p.vx, p.vd * 0.68) : Math.abs(p.vx) > 1 && Math.sign(p.vx) !== p.face && Math.abs(p.vx) > Math.abs(p.vd) * 0.6;
      { const sp = hyp(p.vx, p.vd); const sl = SLIDES.has(p.curPose ?? ''); p.ph = (p.ph + (back && !sl ? -1 : 1) * sp * dt * (Math.PI * 2 / (sl ? slideOf : strideOf)(sp, this.tallOf(p.pid))) + Math.PI * 2) % (Math.PI * 2); }
      // turning: no flicker – he only turns when he clearly runs the other way or has watched the ball a moment
      p.ft = (p.ft ?? 1) + dt;
      if (p.spin && p.spin > 0) p.spin -= dt;
      // a defender keeps his eyes on his man and the ball – he slides and backpedals, and only turns to run when he has to sprint
      // (each turn needs a clear reason: a man two or three feet to the other side, a real change of direction – so nobody
      //  flips back and forth when his man stands right in front of him)
      const watching = p.beh.k === 'guard' || p.beh.k === 'mark' || p.beh.k === 'follow' || p.beh.k === 'box' || p.beh.k === 'zone';
      const spd = hyp(p.vx, p.vd), pf = p.face || 1, toward = (dx2: number, need: number) => (dx2 * pf < -need ? -pf : pf);
      const slide = (p as any).turned ? spd < 6.5 : spd < 8.8 || p.vx * pf > 0;      // slower than that he slides or backpedals; faster he turns his hips and runs
      let want: number;
      if (watching && slide) {
        (p as any).turned = false;
        const onIt = (p.beh.k === 'guard' && p.beh.man === this.ball.holder) || p.beh.k === 'mark';
        const m = p.beh.k === 'follow' || p.beh.k === 'mark' ? this.P(p.beh.pid) : p.beh.k === 'guard' ? this.P(p.beh.man) : null;
        want = toward((p.beh.k === 'box' || p.beh.k === 'zone' || !m ? bp.x : onIt ? m.x : (m.x + bp.x) / 2) - p.x, onIt ? 1.6 : 3.2);
      } else if (watching) { (p as any).turned = true; want = toward(p.vx, 4); }
      else if (this.ball.holder === pid && spd < ((p as any).probing ? 8.5 : 6)) { (p as any).probing = true; const B = this.basket(p.side); want = this.backingDown(p) ? -(Math.sign(B.x - p.x) || pf) : toward(B.x - p.x, 1.2); } // the dribbler faces the basket while he probes (backing down: his back to it)
      else {
        // off the ball: a few steps to a new spot are taken with his eyes on the ball; he turns to run when he has somewhere to go
        (p as any).probing = false;
        const off = dist > 7 && (p.spd ?? 0) >= 9 && Math.abs(p.tx - p.x) > 4;   // he sets off on a run: he turns that way at once, not after the first steps
        const go = off || (p as any).away ? off || Math.abs(p.vx) > 3 && (dist > 3 || spd > 7) : Math.abs(p.vx) > 5 && (dist > 6 || spd > 8.8);
        (p as any).away = go;
        want = off && spd < 6 && this.ball.holder !== pid ? toward(p.tx - p.x, 3) : go || this.ball.holder === pid ? (Math.abs(p.vx) > Math.abs(p.vd) * 0.4 ? toward(p.vx, 3) : pf) : spd < 9 ? toward(bp.x - p.x, 4) : pf;
      }
      if (SOUND.on) { const q = p as any, ac = hyp(p.vx - (q.svx ?? p.vx), p.vd - (q.svd ?? p.vd)) / Math.max(1e-3, dt); q.svx = p.vx; q.svd = p.vd; if (ac > 27 && p.z < 0.1 && hyp(p.vx, p.vd) > 5 && Math.random() < dt * 2.2 && this.heard(2.4)) SOUND.squeak(this.panOf(p.x, p.d)); }
      if (want !== p.face && (p.ft > ((p as any).turned && watching ? 0.3 : 0.6) || (Math.abs(p.vx) > 11 && p.ft > 0.22) || (!watching && Math.abs(p.vx) > 7 && p.ft > 0.3 && want === Math.sign(p.vx)))) { p.face = want; p.ft = 0; }

      if (p.pose === 'screen' && p.pt > 0) {
        const late = (p as any).scrT ?? 0;
        if (dist > 1.2 && late < 0.7) { (p as any).scrT = late + dt; p.pt += dt; p.spd = Math.max(p.spd, RUN); }        // hurrying to the spot
        else if (dist <= 1.2) { p.vx *= Math.max(0, 1 - 14 * dt); p.vd *= Math.max(0, 1 - 14 * dt); }
      } else (p as any).scrT = 0;
      if (p.pt > 0) { p.pt -= dt; if (p.pt <= 0) { p.pose = 'stand'; if (p.next && p.z < 0.2) { [p.pose, p.pt] = p.next; p.next = undefined; } } }
      if (this.ball.holder === pid && !this.ball.fly) {
        const v = hyp(p.vx, p.vd);
        // he catches it and holds it (the triple threat) until he goes somewhere or has looked long enough; then the ball goes down
        if (this.dr?.pid !== pid) this.dr = { pid, on: v > 5.5, v: this.v, max: (this.posN(pid) >= 4 ? 1.6 : 0.8) + 1.1 * hash01(pid + '|tt' + Math.floor(this.v)) };
        if (this.dr.dead && p.pt <= 0 && /^ft/.test(this.tl?.items[this.cur]?.e.k ?? '') && v < 1) this.dr.dead = false;   // (a dead ball: at the line he bounces it as he likes)
        if (this.dr.on && !this.dr.dead && p.pt > 0 && (p.pose === 'gather' || p.pose === 'shoot' || p.pose === 'chin' || p.pose === 'fade' || p.pose === 'hook')) this.dr.dead = true;
        const kept = !!this.keep && this.keep.pid === pid && this.v < this.keep.until && v <= 6;
        if (kept && !this.dr.on && dist > 1.2 && p.beh.k === 'spot') { p.tx = p.ax = p.x + p.vx * 0.12; p.td = p.ad = p.d + p.vd * 0.12; }
        if (!this.dr.on && !kept) {
          const it = this.tl?.items[this.cur];
          const t0 = this.v - this.dr.v;
          if (v > 6 || (t0 > 0.24 && (v > 3.4 || (dist > 2.4 && p.pt <= 0))) || (p.xover ?? 0) > 0 || (p.spin ?? 0) > 0 || this.v - this.dr.v > this.dr.max || /^ft/.test(it?.e.k ?? '') || this.backingDown(p)) { this.dr.on = true; p.dph = (Math.floor((p.dph ?? 0) / Math.PI) + 0.5) * Math.PI; }
        }
        const ph0 = p.dph ?? 0; if (this.dr.on) p.dph = ph0 + dt * Math.PI * (1.9 + v * 0.09);
        if (SOUND.on && Math.floor(p.dph / Math.PI) !== Math.floor(ph0 / Math.PI) && this.heard(4.6) && p.z < 0.1 && ['dribble', 'run', 'stand', 'protect', 'backdown'].includes(this.poseOf(p))) SOUND.bounce(this.panOf(p.x, p.d), this.heard(2.4) ? 0.62 : 0.42, this.heard(2.4) ? 0.07 : 0.24);   // (at ×4 every other one: a dribble, not a drum roll)
        if (p.xover && p.xover > 0) p.xover -= dt;
        else {
          // crossovers: when he changes direction, and now and then to shake his man
          const turn = Math.abs(p.vx) > 3 && Math.sign(p.vx) !== Math.sign(p.lvx ?? p.vx);
          const dm = this.defOf(pid), close = dm ? hyp(dm.x - p.x, dm.d - p.d) < 6 : false;
          const hdl = this.sk(pid, 'handle'), hf = 0.3 + 1.6 * hdl;   // a good ball handler shakes his man far more often
          if (this.dr.on && (turn || (close && hash01(pid + Math.floor(this.v * 3)) < dt * 3 * (0.35 + 0.3 * this.starOf(pid)) * hf))) {
            p.xover = 0.28; p.hand = -(p.hand ?? 1);
            // the best ball handlers mix it up: between the legs, behind the back
            const u = hash01(pid + '|x' + Math.floor(this.v * 7)), st = this.starOf(pid) + ((this.o.looks?.[pid]?.az ?? 0) > 1 ? 1 : 0) + (['general', 'creator'].includes(this.archOf(pid)) ? 1 : 0);
            p.xkind = u < 0.45 * hdl * hdl + 0.1 * st ? 'btl' : u < 0.7 * hdl * hdl + 0.15 * st ? 'btb' : 'cross';   // between the legs, behind the back: the better the handle, the more
          }
        }
        p.lvx = p.vx;
      } else p.xover = 0;
      if (p.leaving && dist < 1.2) this.players.delete(pid);
      // a high five (or a chest bump after something big) with the scorer, then back on defence
      if (p.five) {
        const o = this.players.get(p.five.pid), f = p.five;
        if (!o || this.v > f.until) { p.five = undefined; this.go(p, f.x, f.d, JOG); }
        else if (hyp(o.x - p.x, o.d - p.d) < 3.2) {
          p.five = undefined; p.face = Math.sign(o.x - p.x) || 1; o.face = -p.face;
          if (f.big && hash01(pid + Math.floor(this.v)) < 0.45) { this.jump(p, 1.3, 0.56, 'celebrate'); this.jump(o, 1.3, 0.56, 'celebrate'); }
          else { this.setPose(p, 'pass', 0.3); this.setPose(o, 'pass', 0.3); }
          this.go(p, f.x, f.d, JOG); if (o.beh.k === 'spot' && hyp(o.tx - o.x, o.td - o.d) < 2) this.go(o, f.x + this.dir(o.side) * 4, 50 - f.d, JOG);
        } else if (p.beh.k !== 'follow') p.beh = { k: 'follow', pid: o.pid, dx: -Math.sign(o.x - p.x || 1) * 1.6, dd: 0 };
      }
      // the sub and the man he replaces slap hands as they pass
      if (p.inFor && !p.slap) {
        const o = this.players.get(p.inFor);
        if (!o) p.slap = true;
        else if (hyp(o.x - p.x, o.d - p.d) < 3) { p.slap = true; o.slap = true; p.face = Math.sign(o.x - p.x) || 1; o.face = -p.face; this.setPose(p, 'pass', 0.3); this.setPose(o, 'pass', 0.3); }
      }
    }
    if (this.pendFoul) {
      const pf = this.pendFoul, f = this.P(pf.f), a = this.P(pf.a);
      if (!f || !a) this.pendFoul = null;
      else if (hyp(f.x - a.x, f.d - a.d) <= 3.5 || this.v > pf.until) {
        this.flag('ifoulAt', f, `${hyp(f.x - a.x, f.d - a.d).toFixed(1)} ft, ${(1.6 - (pf.until - this.v)).toFixed(1)} s late`);
        this.pendFoul = null; this.sayAt(f.pid, 'INTENTIONAL FOUL', '#ffd34d', 1.3); this.setPose(a, 'rest', 0.6);
        this.ftFormation(pf.side, a.pid, JOG);   // now everybody goes to the line
      } else { f.beh = { k: 'mark', pid: a.pid, dist: 0.6 }; f.spd = SPRINT; a.beh = { k: 'spot' }; a.tx = a.x; a.td = a.d; a.spd = WALK; }
    }
    if (this.inbDone && this.inbPid && this.ball.holder !== this.inbPid && this.pickup?.pid !== this.inbPid && !(this.ball.fly && !this.ball.fly.to)) this.endInbound();   // he steps back onto the floor
    // a loose ball on the floor is picked up when the man going for it gets there
    if (this.pickup) {
      const pl = this.P(this.pickup.pid);
      if (!pl || this.ball.holder || (this.ball.fly && this.ball.fly.to)) { const then = this.pickup.then; this.pickup = null; if (pl && then && this.ball.holder === pl.pid) this.soon = { at: this.v + 0.2, pid: pl.pid, fn: then }; }   // (he has it already)
      else if (!this.ball.fly && hyp(pl.tx - this.ball.x, pl.td - this.ball.d) > 3 && !(pl.beh.k === 'arrive' && pl.beh.at > this.v)) { const io = pl.pid === this.inbPid; this.go(pl, io ? this.ball.x : Math.max(0.8, Math.min(LEN - 0.8, this.ball.x)), io ? this.ball.d : Math.max(0.8, Math.min(WID - 0.8, this.ball.d)), Math.max(pl.spd, RUN)); }   // whatever else he was told, he goes for the ball first
      else if (!this.ball.fly && hyp(pl.x - this.ball.x, pl.d - this.ball.d) < (this.ball.d < 0 || this.ball.d > WID || this.ball.x < 0 || this.ball.x > LEN ? 3.2 : 2.2)) { const then = this.pickup.then, pid = pl.pid; this.give(pid); this.pickup = null; if (then) this.soon = { at: this.v + 0.24, pid, fn: then }; }   // he gathers it first, then plays it
    }
    // nobody stands inside anybody else
    const ps = [...this.players.values()];
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], b = ps[j];
      const dx = b.x - a.x, dd = b.d - a.d, dist = hyp(dx, dd);
      // teammates keep their spacing; opponents can get close but not inside each other
      // a defender running into a set screen is held up for a moment – then he fights over or slides under it
      if (a.side !== b.side && dist < 2.6) {
        const [scr, dfd] = a.pose === 'screen' && a.pt > 0 ? [a, b] : b.pose === 'screen' && b.pt > 0 ? [b, a] : [null, null];
        if (scr && dfd && hyp(dfd.vx, dfd.vd) > 4 && this.v - (dfd.bumpT ?? -9) > 1.5) {
          dfd.bumpT = this.v; dfd.stun = 0.38;
          dfd.vx *= 0.2; dfd.vd *= 0.2;
          this.setPose(dfd, 'stumble', 0.3);
          if (!this.ff && hash01(dfd.pid + Math.floor(this.v)) < 0.35) this.sayAt(scr.pid, 'SCREEN!', '#c9d2e3', 0.7);
        }
      }
      // a shooter rising into his shot is not shoved off his spot by anybody
      const busy = (q: PSprite) => q.pt > 0 && ['gather', 'shoot', 'shootlow', 'follow', 'fade', 'fadekick', 'layup', 'dunk', 'windmill', 'tomahawk', 'hook'].includes(q.pose) || q.beh.k === 'arrive';
      const min = a.side === b.side ? (a.z > 0.5 || b.z > 0.5 || busy(a) || busy(b) ? 1.9 : (a.pose === 'screen' && a.pt > 0) || (b.pose === 'screen' && b.pt > 0) ? 1.8 : 3.4) : 2.1;
      const fixA = busy(a) || (a.pose === 'screen' && a.pt > 0), fixB = busy(b) || (b.pose === 'screen' && b.pt > 0);   // (a set screen does not give way)
      if (dist < min && dist > 0.001) {
        const push = (min - dist) * 0.5 * Math.min(1, dt * (a.side === b.side ? 5 : 12));
        const wa = fixA && !fixB ? 0 : fixB && !fixA ? 2 : 1, wb = 2 - wa;
        a.x -= dx / dist * push * wa; a.d -= dd / dist * push * wa; b.x += dx / dist * push * wb; b.d += dd / dist * push * wb;
      }
    }
  }

  private ballStep(dt: number) {
    const b = this.ball;
    if (b.fly) {
      const f = b.fly;
      const u0 = f.t / f.dur;
      f.t += dt;
      const u = Math.min(1, f.t / f.dur);
      if (SOUND.on && this.heard(4.6)) { if (f.bounce && u0 < 0.62 && u >= 0.62) SOUND.bounce(this.panOf(b.x, b.d), 0.8); else if (u >= 1 && f.to && f.peak < 11) SOUND.hands(this.panOf(b.x, b.d)); }
      if (f.to) { const r = this.P(f.to); if (r) { f.x1 = r.x + r.vx * (f.dur - f.t) * (f.lead ?? 0.3); f.d1 = r.d + r.vd * (f.dur - f.t) * (f.lead ?? 0.3); if (r.x > 1 && r.x < LEN - 1 && r.d > 1 && r.d < WID - 1) { f.x1 = Math.max(1.5, Math.min(LEN - 1.5, f.x1)); f.d1 = Math.max(1.5, Math.min(WID - 1.5, f.d1)); } } } // the ball finds the hands
      if (f.at) { const q = f.at(); f.x1 = q.x; f.d1 = q.d; }   // into the hands of an official on the move
      b.x = f.stay ? f.x1 : f.x0 + (f.x1 - f.x0) * u; b.d = f.stay ? f.d1 : f.d0 + (f.d1 - f.d0) * u;   // (stay: in his hands while he walks)
      if (f.by && !f.stay) { const k = Math.exp(-Math.pow((u - f.by.u) / 0.24, 2)) * Math.min(1, u / 0.1, (1 - u) / 0.1); b.x += f.by.x * k; b.d += f.by.d * k; }
      const lin = f.z0 + (f.z1 - f.z0) * u;
      if (f.bounce) b.z = u < 0.62 ? f.z0 * (1 - u / 0.62) : f.z1 * (u - 0.62) / 0.38;
      else b.z = lin + 4 * (Math.max(f.peak, f.z0, f.z1) - Math.max(f.z0, f.z1)) * u * (1 - u);
      // a ball rising up through the net (from under the rim) is wrong
      if (!this.ff && u < 0.6) for (const sd of ['h', 'a'] as Side[]) { const B = this.basket(sd); if (hyp(b.x - B.x, b.d - B.d) < 0.85 && b.z > 6.5 && b.z < 9.9 && (f.z1 >= 9.5)) { this.flag('thruNet', this.P(this.relBy), `z=${b.z.toFixed(1)} u=${u.toFixed(2)} from=${hyp(f.x0 - B.x, f.d0 - B.d).toFixed(1)}ft z0=${f.z0.toFixed(1)}`); break; } }
      if (f.peak >= 11 && !this.ff) { const pp = this.proj(b.x, b.d, b.z); this.trail.push({ x: pp.x, y: pp.y, t: 0 }); }
      if (u >= 1) { b.fly = null; if (!f.done) { const fall = Math.min(26, Math.max(8, 2 * Math.sqrt(Math.max(0, 16 * (Math.max(f.peak, f.z0) - f.z1))))), k2 = 0.4 / Math.max(0.2, f.dur); b.vz = b.z < 1.2 ? fall * 0.55 : -fall; b.rx = Math.max(-9, Math.min(9, (f.x1 - f.x0) * k2)); b.rd = Math.max(-9, Math.min(9, (f.d1 - f.d0) * k2)); } if (this.dbgTele) this.flySrc = (f as any).src ?? 'raw'; f.done?.(); this.flySrc = ''; }
    } else if (b.holder) {
      const p = this.P(b.holder);
      if (!p) { b.holder = null; return; }
      b.x = p.x + p.face * 0.9; b.d = p.d + 0.5;
      const up = p.pose === 'shoot' || p.pose === 'jump' || p.pose === 'rest';
      b.z = up ? 7.5 + p.z : p.pid === this.inbPid ? 4.4 : 0.6 + 2.8 * Math.abs(Math.sin(this.v * 7.5));
    } else {
      // loose: it bounces, each time lower, and rolls a little way
      if (b.vz === undefined) b.vz = 0;
      if (b.z > 0 || b.vz > 0) {
        b.vz -= 32 * dt; b.z += b.vz * dt;
        if (b.z <= 0) { if (SOUND.on && b.vz < -5 && this.heard(3)) SOUND.bounce(this.panOf(b.x, b.d), Math.min(0.9, -b.vz / 26)); b.z = 0; b.vz = b.vz < -5 ? -b.vz * 0.68 : 0; }
        const it = this.tl?.items[this.cur];
        if (it?.live && b.x > 1 && b.x < LEN - 1 && b.d > 1 && b.d < WID - 1) { b.x += (b.rx ?? 0) * dt; b.d += (b.rd ?? 0) * dt; }
        const k3 = Math.exp(-1.8 * dt); b.rx = (b.rx ?? 0) * k3; b.rd = (b.rd ?? 0) * k3;
      }
    }
    if (b.holder || b.fly) { b.vz = undefined; b.rx = 0; b.rd = 0; }
  }

  // ------------------------------------------------------------ what it sounds like
  private hype = 0; private tense = 0.3; private tenseAt = -9;
  /** loud enough to follow: at watching speed, live (not while the scene is rebuilt or in slow motion) */
  private heard(maxRate: number) { return !this.ff && !this.replaying && (this.ext != null ? this.extRate : this.speed) <= maxRate; }
  private panOf(x: number, d: number) { return ((this.proj(x, d).x - this.camX) / (VW / this.z) - 0.5) * 1.3; }
  private hall(dt: number) {
    if (!SOUND.on || !this.tl) return;
    this.hype = Math.max(0, this.hype - dt * 0.7);
    if (Math.abs(this.v - this.tenseAt) > 0.5) {
      this.tenseAt = this.v; const it = this.tl.items[Math.min(this.cur, this.tl.items.length - 1)], e = it?.e;
      if (e) { const m = Math.abs(e.hs - e.as); this.tense = e.p >= 4 && m <= 9 ? (e.c < 180 ? 1 : 0.7) : m > 22 ? 0.12 : 0.3 + 0.05 * e.p; if (this.o.occ) this.tense = Math.min(1, this.tense + 0.2); }
    }
    const up = this.ball.fly && !this.ball.fly.to && this.ball.fly.peak >= 11 ? 0.12 : 0;   // a shot in the air: a held breath, a rising hum
    SOUND.tick(Math.max(this.cheer * (this.cheerSide === 'a' ? 0.35 : 1), this.hype) + up, this.tense);
    // a stop is needed: the stands stamp
    const h = this.P(this.ball.holder);
    if (this.tense >= 0.7 && h && h.side === 'a' && h.x < 40 && this.pre() && this.heard(2.4)) SOUND.stomp();
  }
  private sounds(k: number) {
    const e = this.tl!.items[k].e, B = e.s === 'h' || e.s === 'a' ? this.basket(e.s) : { x: 47, d: 25 }, at = this.panOf(B.x, B.d), here = (() => { const b = this.ballPos(); return this.panOf(b.x, b.d); })(), home = e.s === 'h';
    switch (e.k) {
      case 'make2': case 'make3':
        if (e.sk === 'dunk') SOUND.slam(at); else { if (e.sk === 'layup' && hash01('bd' + k) < 0.6) SOUND.board(at); SOUND.swish(at); }
        if (!home && (e.k === 'make3' || e.sk === 'dunk' || this.tense > 0.6)) SOUND.groan(0.5 + 0.5 * this.tense);
        break;
      case 'miss2': case 'miss3':
        if (e.bk) { SOUND.slap(at); if (home) SOUND.groan(0.7); else this.hype = 1.3; }
        else { SOUND.rim(at); if (home) SOUND.groan(0.25 + 0.5 * this.tense); else if (this.tense > 0.6) this.hype = 0.7; }
        break;
      case 'ft': SOUND.swish(at); if (home) this.hype = 0.35; break;
      case 'ftm': SOUND.rim(at, 0.8); if (home) SOUND.groan(0.4); else this.hype = 0.6; break;
      case 'tov': if (this.pidOf(e, 'stl')) SOUND.slap(here, 0.5); else { if (e.v === 'clock') SOUND.horn(0.6); SOUND.whistle(here); } if (home) SOUND.groan(0.5); else this.hype = 0.9; break;
      case 'foul': if (!e.q) { SOUND.whistle(here); if (home) SOUND.groan(0.4); } break;
      case 'timeout': case 'inj': SOUND.whistle(here, true); break;
      case 'sub': if (k > 0) SOUND.horn(0.35); break;
      case 'period': case 'end': SOUND.horn(1.5); break;
    }
  }

  // ------------------------------------------------------------ the officials (for the eye only: they never touch the game)
  crew: Crew | null = null;
  private refSpr = new Map<number, { c: HTMLCanvasElement; x: CanvasRenderingContext2D; ox: number; oy: number; key: string; at: number }>();
  private officials() { return this.crew ??= new Crew(`${this.o.home.tid}|${this.o.away.tid}|${Object.keys(this.o.side).length}`, this.o.season ?? 2000); }
  private refScene(): RefScene {
    const it = this.tl?.items[Math.min(this.cur, (this.tl?.items.length ?? 1) - 1)], k = it?.e.k ?? '', hp = this.P(this.ball.holder);
    const phase = it && k === 'period' && it.e.p >= 4 && this.v > it.b - 2.4 ? 'tip' : !it || k === 'timeout' || k === 'period' || k === 'end' ? 'break' : this.cur === 0 || (this.cur === 1 && this.v < it.a + 1.1 && this.tl!.items[0].e.k === 'sub') || (this.v < this.tipUntil && it.live) ? 'tip' : k === 'ft' || k === 'ftm' ? 'ft' : 'live';
    const out = this.comingOut();
    const s = phase === 'ft' ? it!.e.s as Side : out && !it!.net ? this.possSide(this.cur) : hp && !this.ball.fly ? hp.side : null, b = this.ballPos();
    const I = this.P(this.inbPid);
    return { att: s ? this.dir(s) : 0, phase, ball: { x: b.x, d: b.d }, set: phase === 'ft' && this.ball.holder === this.pidOf(it!.e, 'fta') && !this.ball.fly || phase === 'ft' && this.v > it!.b - 0.9, bodies: [...this.players.values()], side: I && !this.inbDone && (I.td < 0 || (out && !it!.net)) ? { x: I.tx, d: I.td } : null };
  }
  private crewStep(h: number) {
    if (!this.arena) return;
    const c = this.officials(), it = this.tl?.items[this.cur];
    // a three is on its way: the arm goes up while the ball is in the air
    if (it && !this.ff && (it.e.k === 'make3' || it.e.k === 'miss3') && this.calledK !== this.cur && this.v >= this.relAt && this.relAt > it.a && this.relBy) { this.calledK = this.cur; const p = this.P(this.relBy); if (p) c.call('three', p.x, p.d); }
    c.step(h, this.refScene());
  }
  private calledK = -1; private tipUntil = -1;
  /** the event at window k, as the officials see it */
  private whistle(k: number) {
    const e = this.tl!.items[k].e, c = this.officials(), b = this.ballPos();
    if (e.k === 'make3') c.call('good3', b.x, b.d);
    else if (e.k === 'miss3') c.drop();
    else if (e.k === 'foul' && !e.q) { const f = this.P(this.pidOf(e, 'pf')); c.call('foul', f?.x ?? b.x, f?.d ?? b.d); }
    else if (e.k === 'tov' && (e.v === 'charge' || e.v === 'screen')) { const f = this.P(this.pidOf(e, 'tov')); c.call('foul', f?.x ?? b.x, f?.d ?? b.d); }
    else if (e.k === 'tov' && !this.pidOf(e, 'stl')) c.call('out', b.x, b.d, -this.dir(e.s as Side));
    else if (e.k === 'timeout') c.call('stop', b.x, b.d);
  }
  private drawRef(m: RefMan, time: number) {
    const g = this.ctx, H = this.heightPx(m.look, m.d), q = this.proj(m.x, m.d), P = this.toCanvas(q.x, q.y), X = Math.round(P.X), Y = Math.round(P.Y);
    const sp = Math.hypot(m.vx, m.vd);
    if (X < -H || X > this.buf!.width + H) return;
    // standing right in front of the play he turns to glass
    let hide = false;
    if (m.d > 40) for (const o of [...this.players.values(), this.ball]) { if (o.d >= m.d || m.d - o.d > 19) continue; const oq = this.proj(o.x, o.d); if (Math.abs(this.toCanvas(oq.x, oq.y).X - X) < H * 0.36) { hide = true; break; } }
    m.alpha += ((hide ? 0.22 : 1) - m.alpha) * 0.12;
    const pose: AthPose = m.pt > 0 ? m.pose : sp > 2.2 ? 'run' : 'stand';
    if (pose !== m.cur) { m.from = m.cur; m.cur = pose; m.at = time; }
    const bl = m.from ? Math.min(1, (time - (m.at ?? 0)) / 0.16) : 1;
    let s = this.refSpr.get(m.i);
    const W = Math.ceil(H * 2), Hh = Math.ceil(H * 1.6);
    if (!s) { const c = document.createElement('canvas'); s = { c, x: c.getContext('2d')!, ox: 0, oy: 0, key: '', at: -9 }; this.refSpr.set(m.i, s); }
    // (he turns round smoothly, like the players)
    { const want = m.view === 'front' ? (m.face > 0 ? 72 : 108) : m.view === 'back' ? (m.face > 0 ? 288 : 252) : sp > 2.2 && m.pt <= 0 ? Math.atan2(m.vd * 0.55, m.vx) * 180 / Math.PI : m.face > 0 ? 14 : 166;
      const dt = Math.min(0.1, Math.max(0, time - (m.thAt ?? time))); m.thAt = time; if (m.th === undefined) m.th = want; const d = ((want - m.th + 540) % 360) - 180; m.th += Math.sign(d) * Math.min(Math.abs(d), dt * 420 * Math.min(1, 0.35 + Math.abs(d) / 60)); }
    const yaw = ((m.th! % 360) + 360) % 360, cy = Math.cos(yaw * Math.PI / 180); m.mir = Math.abs(cy) < 0.12 ? m.mir ?? cy >= 0 : cy >= 0;
    const key = `${pose}|${Math.round(yaw / 5)}|${H.toFixed(0)}`;
    if (key !== s.key || bl < 1 || (sp > 0.8 || m.pt > 0 ? this.frameN - s.at > 2 + this.lod : this.frameN - s.at > 9)) {
      s.key = key; s.at = this.frameN;
      if (s.c.width < W || s.c.height < Hh) { s.c.width = Math.ceil(W * 1.1); s.c.height = Math.ceil(Hh * 1.1); }
      s.ox = Math.round(s.c.width / 2); s.oy = s.c.height - Math.ceil(H * 0.1);
      s.x.setTransform(1, 0, 0, 1, 0, 0); s.x.clearRect(0, 0, s.c.width, s.c.height);
      drawAthlete(s.x, s.ox, s.oy, { H, light: true, headU: this.headU(m.d), face: m.face, pose, ph: pose === 'stand' ? time * 2.2 + m.i * 2 : m.ph, amp: Math.min(1, sp / 15), air: false, kit: REFKIT, body: { ...m.look, tee: REFKIT.jersey }, suit: '#1b1c21', ref: true, shorts: 0.9, font: this.font, num: Math.sin(yaw * Math.PI / 180) < -0.35, view: m.view, yaw, mir: m.mir, from: bl < 1 ? m.from : undefined, blend: bl, age: Math.max(0, time - (m.at ?? time)) });
    }
    g.save();
    g.globalAlpha = 0.45 * m.alpha; g.drawImage(softShadow(), X - H * 0.25, Y - H * 0.065, H * 0.5, H * 0.13);
    g.globalAlpha = m.alpha; g.drawImage(s.c, X - s.ox, Y - s.oy);
    g.restore();
  }

  // ------------------------------------------------------------ reading the timeline
  /** side with the ball during window k */
  possSide(k: number): Side {
    const items = this.tl!.items;
    const sideOf = (e: PbpEv): Side | '' => (e.k === 'foul' ? (e.s && !e.q ? other(e.s as Side) : '') : ['sub', 'timeout', 'period', 'end', 'inj', 'start'].includes(e.k) ? '' : (e.s as Side | ''));
    for (let j = k; j < items.length; j++) { const s = sideOf(items[j].e); if (s) return s; }
    for (let j = k - 1; j >= 0; j--) { const s = sideOf(items[j].e); if (s) return s; }
    return 'h';
  }
  /** how the team with the ball in window k got it */
  how(k: number): How {
    const items = this.tl!.items;
    let dead = false, foul = false, tmo = false, fT = 0;
    const over = (e: PbpEv) => foul && fT - e.t >= 6;   // a foul well into the trip: they had crossed half court
    // where the ball comes back in after a stoppage: after a timeout in the last two minutes of the 4th (and in
    // overtime) the team may advance it to the front court; otherwise it goes in where the play stopped – a
    // timeout after a basket is a baseline inbound, a foul or a violation before they crossed half court is a
    // side-out in their own back court
    const ek = items[k].e, advance = tmo0(ek);
    function tmo0(e: PbpEv) { return (e.p >= 4 && e.c <= 120); }
    const sideAt = (crossed: boolean): How => (tmo && advance) || crossed ? { how: 'side' } : { how: 'side', back: true };
    for (let j = k - 1; j >= 0; j--) {
      const e = items[j].e;
      switch (e.k) {
        case 'inj': dead = true; continue;
        case 'sub': continue;
        case 'timeout': dead = true; tmo = true; continue;
        case 'foul': if (e.q) continue; dead = true; if (!foul) fT = e.t; foul = true; continue;
        case 'make2': case 'make3': return !dead ? { how: 'inbound' } : !foul && !(tmo && advance) ? { how: 'inbound' } : sideAt(over(e));
        case 'ft': { const last = this.tl!.lastFt(j); if (!last) return { how: 'side' }; return !dead ? { how: 'inbound' } : !foul && !(tmo && advance) ? { how: 'inbound' } : sideAt(over(e)); }
        case 'ftm': return { how: 'side' };
        case 'drb': return dead ? sideAt(over(e)) : { how: 'rebound', pid: this.pidOf(e, 'drb') };
        case 'orb': return { how: dead ? 'side' : 'orb', pid: this.pidOf(e, 'orb') };
        case 'tov': { const st = this.pidOf(e, 'stl'); return st && !dead ? { how: 'steal', pid: st } : sideAt(over(e)); }
        case 'period': return foul ? sideAt(over(e)) : { how: e.p >= 4 ? 'tip' : 'inbound' };   // the second, third and fourth quarters begin with a throw-in from the end line
        case 'end': return { how: 'period' };
        default: return { how: 'side' };
      }
    }
    return foul ? sideAt(fT >= 6) : { how: 'tip' };
  }

  // ------------------------------------------------------------ scene set-up after a jump
  private resetScene(k: number) {
    const items = this.tl!.items;
    let lu: { h: string[]; a: string[] } | null = null;
    for (let j = k - 1; j >= 0; j--) if (items[j].e.on) { lu = items[j].e.on!; break; }
    if (!lu && items[k].e.on) lu = items[k].e.on!;
    this.players.clear();
    this.waiting = []; this.pickup = null; this.card = null; this.lower = null;
    this.ball = { x: 47, d: 25, z: 3, holder: null, fly: null };
    if (lu) { for (const pid of lu.h) this.addPlayer(pid, 'h', 47, 25); for (const pid of lu.a) this.addPlayer(pid, 'a', 47, 25); }
    this.match.clear();
    this.floaters = []; this.trail = []; this.rimFx = null; this.label = null; this.label2 = null; this.hl = null;
    this.marks = [];
    for (let j = Math.max(0, k - 12); j < k; j++) {
      const e = items[j].e;
      if (!isShot(e.k) || e.x === undefined) continue;
      const side = e.s as Side;
      this.marks.push({ x: side === 'h' ? LEN - (e.y ?? 12) : (e.y ?? 12), d: side === 'h' ? (e.x ?? 25) : WID - (e.x ?? 25), made: e.k.startsWith('make'), side, t: Math.max(0, items[k].a - items[j].b), three: e.k.endsWith('3') });
    }
    const prev = k > 0 ? items[k - 1].e : null;
    this.pendFoul = null;
    if (prev) this.setCaption(prev); else this.caption = null;
    this.setupFor(k);
    for (const p of this.players.values()) { p.x = p.tx; p.d = p.td; p.vx = 0; p.vd = 0; }
    const h = this.P(this.ball.holder);
    if (h) { this.ball.x = h.x; this.ball.d = h.d; }
    { this.giveAt = h ? { ...(this.giveAt as any), x: h.x, d: h.d, v: this.v } : null; }   // the setup placed him: count his dribble from there
  }

  private setupFor(k: number) {
    const it = this.tl!.items[k], e = it.e;
    const off = this.possSide(k), def = other(off);
    const B = this.basket(off), O = this.basket(def), s = this.dir(off);
    if (!it.out && (e.k === 'ft' || e.k === 'ftm')) { const sh = this.pidOf(e, 'fta'); this.ftFormation(e.s as Side, sh); this.give(sh); return; }
    if (e.k === 'orb' || e.k === 'drb') {
      const shooting = e.k === 'orb' ? (e.s as Side) : other(e.s as Side);
      this.halfcourt(shooting);
      const Bs = this.basket(shooting);
      this.ball.holder = null; this.ball.x = Bs.x - this.dir(shooting) * 3; this.ball.d = 25; this.ball.z = 10;
      return;
    }
    if (it.out) {   // straight from the huddles
      for (const side of ['h', 'a'] as const) this.on(side).forEach((p, i) => { const q = this.huddleSpot(side, i); p.tx = q.x; p.td = q.d; });
      this.ball.holder = null; this.ball.x = 47; this.ball.d = -1; this.ball.z = 3; return;
    }
    const h = this.how(k);
    const o = this.ord(off), d = this.ord(def);
    const put = (p: PSprite | undefined, x: number, dd: number) => { if (p) { p.tx = x; p.td = dd; } };
    switch (isShot(e.k) || e.k === 'tov' || e.k === 'foul' ? h.how : 'side') {
      case 'inbound':
        o.forEach((p, i) => put(p, O.x + s * (8 + i * 7), 12 + ((i * 13) % 27)));
        d.forEach((p, i) => put(p, O.x + s * (16 + i * 7), 14 + ((i * 11) % 24)));
        put(o[o.length - 1], O.x - s * 7, 24);
        this.give(o[o.length - 1]?.pid);
        return;
      case 'rebound': {
        o.forEach((p, i) => put(p, O.x + s * (6 + i * 4), 12 + ((i * 13) % 27)));
        d.forEach((p, i) => put(p, O.x + s * (8 + i * 4), 15 + ((i * 11) % 22)));
        const r = this.P(h.pid); if (r) put(r, O.x + s * 4, 25);
        this.give(h.pid);
        return;
      }
      case 'orb': {
        this.halfcourt(off);
        const r = this.P(h.pid); if (r) put(r, B.x - s * 4, 23);
        this.give(h.pid);
        return;
      }
      case 'steal': {
        this.halfcourt(def);
        // where steals happen: out on the floor, a jumped passing lane or a strip between the arc and half court –
        // not next to the man he guarded in the corner (from there the first pass looked like an inbound)
        const st = this.P(h.pid);
        if (st) {
          const rel = Math.max(19, Math.min(32, (st.tx - O.x) * s + 8));
          st.tx = O.x + s * rel; st.td = Math.max(12, Math.min(38, 25 + (st.td - 25) * 0.5)); st.beh = { k: 'spot' };
        }
        this.give(h.pid);
        return;
      }
      case 'tip':
        o.forEach((p, i) => put(p, 47 + s * (i === o.length - 1 ? 1.5 : 7 + (i % 2) * 4), i === o.length - 1 ? 25 : 14 + i * 6));
        d.forEach((p, i) => put(p, 47 - s * (i === d.length - 1 ? 1.5 : 7 + (i % 2) * 4), i === d.length - 1 ? 25 : 16 + i * 5));
        this.ball.x = 47; this.ball.d = 25; this.ball.z = 6;
        return;
      default:
        this.halfcourt(off);
        put(o[2] ?? o[0], 47 + s * 10, -2);
        this.give((o[2] ?? o[0])?.pid);
    }
  }

  /** half-court spots by position (point guard first); stretch fours space to the corner in later eras */
  homes() { return (this.o.season ?? 2000) >= 2008 ? ['top', 'lw', 'rw', 'rc', 'lb'] : ['top', 'lw', 'rw', 're', 'lb']; }
  /** a big who doesn't shoot threes lives inside the arc */
  inside(pid: string) { const l = this.o.looks?.[pid]; return this.posN(pid) >= 4 && (l?.tz ?? -1) < -0.2; }
  /** half-court spot of every player by role: the point guard up top, non-shooting bigs on the block or the
   *  elbow, shooters on the wings and in the corners (the corners fill up in the three-point era) */
  homeSpots(side: Side): Map<string, string> {
    const o = this.ord(side), out = new Map<string, string>();
    if (!o.length) return out;
    out.set(o[0].pid, 'top');
    const modern = (this.o.season ?? 2000) >= 2008;
    const ins = o.slice(1).filter(p => this.inside(p.pid)), outs = o.slice(1).filter(p => !this.inside(p.pid));
    const inSpots = ['lb', 're', 'rb', 'le'];
    ins.forEach((p, i) => out.set(p.pid, inSpots[i] ?? 'rb'));
    const outSpots = (modern ? ['lw', 'rw', 'rc', 'lc'] : ['lw', 'rw', 'lc', 'rc']).filter(n => !(ins.length >= 2 && !modern && n === 'rc'));
    outs.forEach((p, i) => out.set(p.pid, outSpots[i] ?? 'ls'));
    const who = (n: string) => o.find(p => out.get(p.pid) === n);
    for (const [l, rr] of [['lw', 'rw'], ['lc', 'rc'], ['lb', 'rb'], ['le', 're'], ['lb', 're'], ['le', 'rb'], ['lw', 'rc'], ['lc', 'rw']]) { const a = who(l), b = who(rr); if (a && b && a.d > b.d + 5) { out.set(a.pid, rr); out.set(b.pid, l); } }
    return out;
  }
  /** These men take these spots so that they run as little as possible (nobody crosses the whole floor for a corner that is
   *  right next to a team-mate). cost: anything that speaks against a man in a spot, in feet. */
  private fillSpots(off: Side, men: PSprite[], names: string[], spd: number, r?: () => number, cost?: (p: PSprite, n: string, q: { x: number; d: number }) => number) {
    const pts = names.map(n => ({ n, ...this.spot(off, n, 2, r) })), M = men.slice(0, 5);
    const C = M.map(p => pts.map(q => hyp(q.x - p.x, q.d - p.d) + (cost ? cost(p, q.n, q) : 0)));
    let best = 1e9, pick: number[] = []; const cur: number[] = [];
    const rec = (i: number, sum: number) => {
      if (sum >= best) return;
      if (i === M.length) { best = sum; pick = cur.slice(); return; }
      for (let j = 0; j < pts.length; j++) if (!cur.includes(j)) { cur.push(j); rec(i + 1, sum + C[i][j]); cur.pop(); }
    };
    rec(0, 0);
    M.forEach((p, i) => { const q = pts[pick[i]]; if (q) { this.go(p, q.x, q.d, spd); p.ax = q.x; p.ad = q.d; } });
  }
  /** off-ball players go back to balanced spots: both wings, a corner and a block, away from the ball */
  private respace(off: Side, keep: (string | null)[], spd = JOG, r?: () => number) {
    const hold = this.P(this.ball.holder) ?? this.P(keep[0]);
    const strong = hold ? (hold.d < 25 ? 'l' : 'r') : 'l', weak = strong === 'l' ? 'r' : 'l';
    const modern = (this.o.season ?? 2000) >= 2008;
    const names = ['top', 'lw', 'rw', 'lc', 'rc', modern ? weak + 'b' : weak + 'e', strong + 'b'];
    const fixed = keep.map(pid => this.P(pid)).filter((p): p is PSprite => !!p);
    const free = this.ord(off).filter(p => !fixed.includes(p));
    // bigs prefer the paint, everybody else the perimeter; nobody next to the ball; somebody stays up top as the safety
    this.fillSpots(off, free, names.filter(n => free.length < names.length || n), spd, r, (p, n, q) => {
      const big = this.inside(p.pid), inside = n.endsWith('b') || n.endsWith('e');
      return (big === inside ? 0 : 22) + (fixed.some(f => hyp(q.x - f.tx, q.d - f.td) < 12) ? 30 : 0) - (n === 'top' ? 8 : 0);
    });
    // now and then the corner man lifts and the wing sinks behind him
    if (r && r() < 0.3) {
      const pr = free.filter(p => !this.inside(p.pid)).map(p => ({ p, near: free.find(q => q !== p && !this.inside(q.pid) && Math.sign(q.td - 25) === Math.sign(p.td - 25) && hyp(q.tx - p.tx, q.td - p.td) < 17) })).find(x => x.near);
      if (pr?.near) { const a = pr.p, b = pr.near, x = a.tx, d = a.td; this.go(a, b.tx, b.td, spd); this.go(b, x, d, spd); }
    }
  }

  /** the offence in its half-court spots, the defence on its men */
  private halfcourt(off: Side) {
    const o = this.ord(off), hs = this.homeSpots(off);
    o.forEach(p => { const q = this.spot(off, hs.get(p.pid) ?? 'top'); p.tx = q.x; p.td = q.d; p.beh = { k: 'spot' }; });
    this.matchUp(off);
    const B = this.basket(off);
    for (const [op, dp] of this.match) {
      const a = this.P(op), d = this.P(dp);
      if (a && d) { d.tx = a.tx + (B.x - a.tx) * 0.25; d.td = a.td + (B.d - a.td) * 0.25; d.beh = { k: 'guard', man: op, tight: 0 }; }
    }
    this.give(o[0]?.pid);
  }

  ftFormation(side: Side, shooter: string | null, spd = WALK) {
    const B = this.basket(side), s = this.dir(side);
    const def = this.ord(other(side)), off = this.ord(side).filter(p => p.pid !== shooter);
    const lane = (rel: number, top: boolean) => ({ x: B.x - s * rel, d: top ? 16 : 34 });
    const spots: [PSprite | undefined, { x: number; d: number }][] = [
      [def[def.length - 1], lane(7, true)], [def[def.length - 2], lane(7, false)],
      [off[off.length - 1], lane(11, true)], [off[off.length - 2], lane(11, false)],
      [def[def.length - 3], lane(14, true)],
    ];
    // everyone is in his place before the first shot goes up: the far ones hurry (no jogging about during the routine)
    const go = (p: PSprite, x: number, d: number) => this.go(p, x, d, Math.max(spd, Math.min(RUN, hyp(p.x - x, p.d - d) / 1.6)));
    const used = new Set<string>();
    for (const [p, q] of spots) if (p) { go(p, q.x, q.d); used.add(p.pid); }
    let i = 0;
    // the rest stand behind the arc, each his own spot, the shooter's team-mates nearer the top
    const perim = [[29, 25 - 9], [29, 25 + 9], [26, 25 - 17], [26, 25 + 17], [33, 25], [24, 3.5], [24, WID - 3.5]];
    for (const p of [...off, ...def]) if (!used.has(p.pid)) { const q = perim[i % perim.length]; go(p, B.x - s * q[0], q[1]); i++; }
    const sh = this.P(shooter);
    if (sh) this.go(sh, B.x - s * FT_REL, 25, Math.max(spd, Math.min(RUN, hyp(sh.x - (B.x - s * FT_REL), sh.d - 25) / 1.25)));
  }

  // ------------------------------------------------------------ staging: one window of the timeline
  private plan(k: number): Key[] {
    const items = this.tl!.items, it = items[k], e = it.e, L = it.b - it.a;
    const keys: Key[] = [];
    const add: Add = (at, fn) => keys.push({ at: Math.max(0, Math.min(L, at)), fn });
    this.early = (at, fn) => keys.push({ at: -Math.min(it.pre ?? 0, at), fn });
    const r = gen(k * 7919 + (e.t | 0) * 31 + 17);
    if (e.on && e.k === 'sub') {
      const on = e.on;
      let j0 = k - 1; while (j0 > 0 && items[j0].e.k === 'sub') j0--;
      const brk = k > 0 && ['period', 'timeout'].includes(items[j0].e.k);
      add(0, () => this.setLineups(on.h, on.a, k === 0 || this.players.size === 0, brk));
      if (k > 0 && !brk) for (const t of [0.2, 0.45, 0.65]) add(t, () => {
        if (this.ball.holder || this.ball.fly) return;
        // free throws to come: the official under the basket gets the ball and keeps it – the shooter stays at the line
        let jf = k + 1; while (jf < items.length && items[jf].e.k === 'sub') jf++;
        const fe = items[jf]?.e, fs = fe && (fe.k === 'ft' || fe.k === 'ftm') ? this.basket(fe.s as Side) : null, of = fs && !this.ff && this.arena ? this.crew?.under(fs.x) : null;
        if (fs && of && hyp(of.x - fs.x, of.d - 21) < 24) {
          const h = () => ({ x: of.x + of.face * 1.1, d: of.d + 0.1 }), b = this.ballPos(), q = h();
          this.ball.fly = { x0: b.x, d0: b.d, z0: this.ball.z, x1: q.x, d1: q.d, z1: 3.8, peak: 5.2, t: 0, dur: Math.max(0.5, Math.min(1.1, 0.3 + hyp(b.x - q.x, b.d - q.d) / 30)), at: h, done: () => { const q2 = h(); this.ball.fly = { x0: q2.x, d0: q2.d, z0: 3.8, x1: q2.x, d1: q2.d, z1: 3.8, peak: 3.8, t: 0, dur: 30, at: h, stay: true }; } };
        }
      });
      // while the subs come on, somebody picks the loose ball up
      if (k > 0 && !brk) add(0.2, () => {
        if (this.ball.holder || this.ball.fly) return;
        const side = this.possSide(Math.min(items.length - 1, k + 1));
        const p = this.on(side).sort((a, b) => hyp(a.x - this.ball.x, a.d - this.ball.d) - hyp(b.x - this.ball.x, b.d - this.ball.d))[0];
        if (!p) return;
        this.go(p, this.ball.x, this.ball.d, JOG);
        const bx = this.ball.x, bd = this.ball.d;
        add(Math.min(L - 0.1, 0.2 + hyp(p.x - bx, p.d - bd) / JOG + 0.2), () => { if (this.ball.holder || this.ball.fly) return; if (hyp(p.x - this.ball.x, p.d - this.ball.d) < 3) this.give(p.pid); else this.pickup = { pid: p.pid }; });
      });
      if (k === 0) add(0, () => this.setupTip());
    }
    // subs check in at the scorer's table a few seconds before the whistle that brings them in
    for (let j = k + 1; j < Math.min(items.length, k + 3); j++) {
      const nx = items[j].e;
      if (nx.k === 'sub' && ['period', 'timeout'].includes(items[j - 1].e.k)) break;   // (a new five after a break comes from the huddle)
      if (nx.k === 'sub' && nx.on && j > 0) {
        const lu = nx.on;
        add(Math.max(0, L - 3.2), () => {
          for (const side of ['h', 'a'] as const) {
            const ins = lu[side].filter(pid => !this.players.has(pid));
            ins.forEach((pid, i) => { if (!this.waiting.some(w => w.pid === pid)) this.waiting.push({ pid, side, i }); });
          }
        });
        break;
      }
      if (nx.k !== 'foul' && nx.k !== 'ft' && nx.k !== 'ftm' && nx.k !== 'timeout' && nx.k !== 'inj') break;
    }
    // the coaches on the sideline react
    const es = e.s as Side;
    if (es === 'h' || es === 'a') {
      if (e.k === 'tov') add(Math.max(0, L - 0.3), () => this.coachReact(es, r() < 0.55 ? 'dismay' : 'pass', 1.3));
      else if (e.k === 'timeout') add(0, () => this.coachReact(es, 'pass', 2.2));
      else if ((e.k === 'make3' || e.k === 'make2') && r() < (e.k === 'make3' ? 0.35 : 0.12)) add(L, () => { this.coachReact(es, 'flex', 1.0); if (r() < 0.4) this.coachReact(other(es), 'dismay', 1.0); });
    }
    switch (e.k) {
      case 'make2': case 'make3': case 'miss2': case 'miss3': this.planShot(k, L, add, r); break;
      case 'tov': this.planTov(k, L, add, r); break;
      case 'foul': this.planFoul(k, L, add, r); break;
      case 'orb': case 'drb': this.planReb(k, L, add); break;
      case 'ft': case 'ftm': this.planFt(k, L, add, r); break;
      case 'hold': this.possession(k, L, 0.4, null, add, r); break; // ball handler walks it up and lets the clock die
      case 'timeout': add(0, () => { if (!this.arena) this.say('TIMEOUT', '#ffffff', false, 1.4); this.huddle(); }); add(0.5, () => { if (!this.replaying) this.card = { kind: 'timeout', k, t: this.ff ? 1 : 0 }; }); break;
      case 'period': case 'end': add(0, () => {
        if (!this.arena) this.say(e.k === 'end' ? 'FINAL' : e.txt.toUpperCase(), '#ffd34d', true, 2);
        
        if (e.k === 'end') { const win: Side = e.hs > e.as ? 'h' : 'a', title = !!this.o.occ?.clinch[win]; for (const p of this.on(win)) { if (title) { const a = hash01(p.pid) * 6.28; this.go(p, 47 + Math.cos(a) * 5, 26 + Math.sin(a) * 5, RUN); this.setPose(p, 'celebrate', 9); continue; } this.go(p, p.x + (r() - 0.5) * 6, p.d + (r() - 0.5) * 6, JOG); this.setPose(p, 'celebrate', 3); } this.cheer = 2; this.cheerSide = win; }
        else this.huddle();
      });
        // tied after regulation: they come back out to the circle for the jump ball
        if (e.k === 'period' && e.p >= 4) { add(L - 3.6, () => { for (const [p, q] of this.ringSpots()) this.go(p, q.x, q.d, Math.max(JOG, Math.min(RUN, hyp(p.x - q.x, p.d - q.d) / 2.8))); }); add(L - 1.6, () => { const b = this.ballPos(); this.ball.holder = null; this.ball.fly = { x0: b.x, d0: b.d, z0: 3, x1: 47, d1: 24.6, z1: 5, peak: 7, t: 0, dur: 0.9, done: () => { this.ball.fly = { x0: 47, d0: 24.6, z0: 5, x1: 47, d1: 24.6, z1: 5, peak: 5, t: 0, dur: 3 }; } }; }); }
        if (e.k === 'period') add(1.1, () => { if (this.arena && !this.replaying) this.card = { kind: 'period', k, t: this.ff ? 1 : 0 }; });
        break;
      case 'inj': this.planHurt(k, L, add); break;
    }
    return keys.sort((a, b) => a.at - b.at);
  }

  /** A man is hurt: he goes down holding his leg, the whistle, two team-mates come over and the official with them; he
   *  gets up, bends over for a moment and walks slowly to his bench while the others wait. */
  private planHurt(k: number, L: number, add: Add) {
    const e = this.tl!.items[k].e, pid = e.m ?? null, A = () => this.P(pid); if (!pid) return;
    add(0, () => {
      const p = A(); if (!p) return;
      this.setCaption(e, k);
      // an official takes the ball and keeps it until play goes on
      { const b = this.ballPos(), z = this.ball.holder ? 3 : this.ball.z, of = this.arena ? this.crew?.near(b.x, b.d) : null; this.ball.holder = null; this.pickup = null;
        const at = () => ({ x: of!.x + of!.face * 1.1, d: of!.d + 0.1 });
        if (of) this.ball.fly = { x0: b.x, d0: b.d, z0: z, x1: of.x, d1: of.d, z1: 4, peak: 6, t: 0, dur: Math.max(0.4, hyp(of.x - b.x, of.d - b.d) / 45), at, done: () => { const q = at(); this.ball.fly = { x0: q.x, d0: q.d, z0: 4, x1: q.x, d1: q.d, z1: 4, peak: 4, t: 0, dur: Math.max(0.1, L - 1), at }; } };
        else { this.ball.fly = null; this.ball.x = b.x; this.ball.d = b.d; this.ball.z = 1; } }
      for (const q of this.players.values()) if (!q.leaving) { q.beh = { k: 'spot' }; q.tx = q.x + q.vx * 0.2; q.td = Math.max(1, Math.min(WID - 1, q.d + q.vd * 0.2)); q.spd = WALK; }
      p.x = Math.max(2, Math.min(LEN - 2, p.x)); p.d = Math.max(2, Math.min(WID - 2, p.d)); p.tx = p.x; p.td = p.d; p.vx *= 0.2; p.vd *= 0.2;
      (p as any).hurt = true; this.setPose(p, 'fall', 2.5); p.next = ['rest', 0.9]; this.sayAt(pid, 'HURT', '#ff8a7a', 1.6); this.label = { pid, t: 2.4 };
      this.cheer = 0;
      const mates = this.on(p.side).filter(q => q !== p).sort((a, b) => hyp(a.x - p.x, a.d - p.d) - hyp(b.x - p.x, b.d - p.d)).slice(0, 2);
      mates.forEach((q, i) => this.go(q, p.x + (i ? 2.6 : -2.6), Math.max(2, Math.min(WID - 2, p.d + (i ? -1 : 0.8))), JOG));
    });
    add(Math.min(3.3, L * 0.62), () => {
      const p = A(); if (!p) return;
      // up and off, a hand from a team-mate on the way
      this.go(p, this.benchX(p.side) + 2, -1.5, WALK * 0.95);
      const m = this.on(p.side).filter(q => q !== p).sort((a, b) => hyp(a.x - p.x, a.d - p.d) - hyp(b.x - p.x, b.d - p.d))[0]; if (m) this.setPose(m, 'pass', 0.4);
      this.cheer = Math.max(this.cheer, 0.45); this.cheerSide = 'h';   // the building claps for him, whoever he plays for
    });
  }

  /** the jump ball: the centres in the circle, the others around it, the two teams in turn */
  private ringSpots(): [PSprite, { x: number; d: number }][] {
    const ring = (T: PSprite[], ang: number[], cx: number) => T.map((p, i): [PSprite, { x: number; d: number }] => {
      const c = i === T.length - 1, a = ang[i % 4] * Math.PI / 180;
      return [p, { x: c ? cx : 47 + Math.cos(a) * 9.5, d: c ? 25 : 25 + Math.sin(a) * 9 }];
    });
    return [...ring(this.ord('h'), [200, 145, 95, 250], 45.6), ...ring(this.ord('a'), [20, 325, 70, 285], 48.4)];
  }
  private setupTip() {
    for (const [p, q] of this.ringSpots()) { p.x = p.tx = q.x; p.d = p.td = q.d; p.beh = { k: 'spot' }; p.vx = p.vd = 0; p.face = p.x < 47 ? 1 : -1; }
    this.ball = { x: 47, d: 25, z: 6, holder: null, fly: null };
  }

  /** players walk to their bench (timeouts, between quarters) */
  private huddleSpot(side: Side, i: number) { const a = (i / 5) * Math.PI * 2; return { x: this.benchX(side) + 1 + Math.cos(a) * 4.2, d: 2.6 + Math.sin(a) * 2.6 }; }
  private huddle() {
    for (const side of ['h', 'a'] as const) this.on(side).forEach((p, i) => { const q = this.huddleSpot(side, i); this.go(p, q.x, q.d, hyp(p.x - q.x, p.d) > 26 ? JOG : WALK * 1.3); });
    if (this.ff) { this.ball.holder = null; this.ball.fly = null; this.ball.x = 47; this.ball.d = -1; this.ball.z = 3; }
    else this.flyBall(47, -1, 3, 7, 0.9);
  }

  /** where along the sideline the ball comes in */
  private sideX(off: Side, h: How, end: number) { const s = this.dir(off); return h.how === 'period' ? 47 : h.back ? 47 - s * (end < 7.5 ? 3 : 16) : 47 + s * 12; }
  /**
   * The ball was dead (a break, a common foul, a violation): everybody walks to his place, an official has the ball and
   * hands it to the man on the line. Only then does play – and the clock – go on.
   */
  private comeOut(pre: number, brk: boolean, off: Side, h: How, inb: PSprite, first: string | null, end: number, r: () => number) {
    const def = other(off), B = this.basket(off), O = this.basket(def), s = this.dir(off), base = h.how === 'inbound', T = pre - 1.1;
    const up = r() < 0.5 ? -1 : 1, iq = base ? { x: O.x - s * 6.6, d: 25 + up * 8.6 } : { x: this.sideX(off, h, end), d: -2 };
    const fq = base ? { x: O.x + s * 11, d: 25 + up * 3 } : { x: iq.x + s * (h.back ? 3 : 5), d: 9 };
    const walk = (p: PSprite | null, x: number, d: number, top = brk ? SPRINT * 0.9 : JOG * 1.2) => { if (p) this.go(p, x, d, Math.max(WALK * 1.3, Math.min(top, hyp(p.x - x, p.d - d) / T))); };
    let man: RefMan | null = null; const trail = () => man;
    this.early(pre, () => {
      this.endInbound(); this.pickup = null; this.scheme = 'man'; this.pressUntil = -1;
      this.matchUp(off);
      this.inbPid = inb.pid; this.inbDone = false;
      walk(inb, iq.x, iq.d, SPRINT * 0.9); inb.td = iq.d;
      const at = new Map<string, { x: number; d: number }>([[inb.pid, base ? { x: O.x + s * 16, d: 25 + up * 6 } : { x: iq.x, d: 3 }]]);
      const f = this.P(first); if (f) { walk(f, fq.x, fq.d, RUN); at.set(f.pid, fq); }
      const hs = this.homeSpots(off);
      this.ord(off).filter(p => p !== inb && p.pid !== first).forEach((p, i) => {
        const sp = this.spot(off, hs.get(p.pid) ?? 'lw', 3, r), q = base ? { x: 47 + s * (i * 7 - 3), d: 25 + (sp.d - 25) * 0.8 } : sp;   // from the end line: two or three of them wait around the middle
        walk(p, q.x, q.d); at.set(p.pid, q);
      });
      for (const [o, d] of this.match) { const q = at.get(o); if (!q) continue; const L = Math.max(1, hyp(B.x - q.x, B.d - q.d)), gap = o === inb.pid && !base ? 4 : base && o === first ? 16 : base ? 8 : Math.min(7, L * 0.25); walk(this.P(d), q.x + (B.x - q.x) / L * gap, Math.max(2, Math.min(WID - 2, q.d + (B.d - q.d) / L * gap))); }
      // the official has the ball under his arm
      man = this.arena ? this.crew?.take(s, iq.x, iq.d) ?? null : null;
      if (trail() && !this.ff) {
        const b = this.ballPos(), hand = () => { const m = trail(); return m ? { x: m.x + m.face * 1.1, d: m.d + 0.1 } : { x: this.ball.x, d: this.ball.d }; }, z0 = this.ball.holder ? 3 : Math.max(1, this.ball.z);
        this.ball.holder = null;
        this.ball.fly = { x0: b.x, d0: b.d, z0, x1: 47, d1: 20, z1: 4, peak: 6.5, t: 0, dur: Math.max(0.7, Math.min(pre - 1.35, 0.35 + hyp(b.x - iq.x, b.d - iq.d) / 42)), at: hand, done: () => { const q = hand(); this.ball.fly = { x0: q.x, d0: q.d, z0: 3.8, x1: q.x, d1: q.d, z1: 3.8, peak: 3.8, t: 0, dur: pre + 1, at: hand, stay: true }; } };
      }
    });
    this.early(1.25, () => {
      const p = this.P(inb.pid); if (!p) return;
      const m = trail(); if (m && !this.ff) { m.pose = 'pass'; m.pt = 0.35; m.next = []; }
      this.flyBall(p.x, p.d, 4.4, 5, Math.max(0.3, Math.min(0.8, 0.22 + hyp(this.ball.x - p.x, this.ball.d - p.d) / 40)), () => this.give(inb.pid), inb.pid);
    });
  }

  /**
   * The possession leading to the event at the end of window k: the ball comes in, gets brought up,
   * moves around while the shot clock runs, then the final action starts at `finStart` and lasts until `end`.
   * Returns the time the final action starts and who should have the ball then.
   */
  private possession(k: number, end: number, finDur: number, needBall: string | null, add: Add, r: () => number, opts: { fb?: boolean; quick?: boolean; receiver?: string | null; shot?: { pid: string | null; at: number } } = {}) {
    const items = this.tl!.items, e = items[k].e;
    const off = this.possSide(k), def = other(off);
    const B = this.basket(off), O = this.basket(def), s = this.dir(off);
    const h = this.how(k);
    const o = this.ord(off);
    // who brings it up and runs the offence: the lead guard by handle and by status – a star point guard, not his
    // backup; at winning time (a close game, last five minutes, overtime) the ball is in the star's hands
    const mrg = Math.abs((e.hs ?? 0) - (e.as ?? 0));
    const winTime = (e.p >= 4 && e.c < 300 && mrg <= 10) || e.p > 4;
    // who brings it up: the ball-handlers, a star among them more often (and late in a close game) – but a big only if he
    // really handles it (a Jokić, a Giannis), never a Shaq just because he is the best player on the floor
    // a playmaking big is a real passer who handles it (Jokić, Sabonis, Giannis): his assists well above the league, not just a decent handle
    const playBig = (pid: string) => this.sk(pid, 'handle') >= 0.7 && this.zOf(pid, 'ast') >= 0.9;
    const lead = (p: PSprite) => { const h = this.sk(p.pid, 'handle'), pn = this.posN(p.pid);
      if (pn >= 4 && !playBig(p.pid)) return -9 + h;
      return h + this.starOf(p.pid) * (winTime ? 0.45 : 0.2) * (pn >= 4 ? 0.4 : 1) + ((this.o.looks?.[p.pid]?.ovr ?? 75) - 75) / 25 * 0.3 * (pn >= 4 ? 0.4 : 1) - Math.max(0, pn - 2) * (winTime ? 0.18 : 0.25); };
    const pg = [...o].filter(p => this.posN(p.pid) <= 3.5 || playBig(p.pid)).sort((p, q) => lead(q) - lead(p))[0] ?? o[0];
    const big = o[o.length - 1];
    const call = (e as any).call as string | undefined;
    // no time for the walk-up (the next shot comes a few seconds after the ball changes hands): they push it
    // up the floor like a break – the inbound or outlet goes long, nobody dribbles in the back court
    const rushed = (h.how === 'inbound' || h.how === 'rebound' || h.how === 'steal') && end < finDur + 1.2 + 40 / (RUN * 0.8);
    const fb = !!opts.fb || rushed;
    add(0, () => { this.fbOn = fb; this.pendPass = null; this.curHow = h.how; });
    const slow = call === 'milk' || call === 'hold';
    // who gets the ball first
    let holder = h.how !== 'inbound' && h.how !== 'side' && h.how !== 'period' && this.ball.holder && this.P(this.ball.holder)?.side === off ? this.ball.holder : null;   // (a throw-in: whoever picked it up in the meantime does not matter)
    let first: string | null = null, pA = 0;
    // a jump ball in overtime: the ten are usually standing around the circle already; if not, they walk there first
    const walk = h.how !== 'tip' || k <= 1 ? 0 : this.ringSpots().every(([p, q]) => hyp(p.x - q.x, p.d - q.d) < 6) ? 0.5 : 3;
    let inb: PSprite | null = null;
    const net = !!items[k].net, pre = items[k].pre ?? 0;   // they come out of a break: everybody is in his place and the ball is handed over before the clock starts
    // the inbounder is never the man the play is for (the shooter, the man who needs the ball, the receiver): he has to get open
    const busy = new Set([opts.receiver, needBall, this.pidOf(e, 'fga'), this.pidOf(e, 'tov')].filter(Boolean) as string[]);
    const free = (p: PSprite) => !busy.has(p.pid);
    // who may bring the ball up: guards, and the rare big who really handles it (a Jokić, a Giannis)
    const handles = (pid: string | null) => !!pid && (this.posN(pid) <= 2.5 || (this.posN(pid) < 4 ? this.sk(pid, 'handle') > 0.68 : playBig(pid)));
    if (h.how === 'inbound') {
      // whoever is nearest the ball under the basket takes it out – usually a big – and the guard comes to get it
      const bx = this.ball.x, bd = this.ball.d;
      inb = (o.filter(p => p !== pg && free(p)).length ? o.filter(p => p !== pg && free(p)) : o.filter(p => p !== pg)).sort((p, q) => hyp(p.x - bx, p.d - bd) - hyp(q.x - bx, q.d - bd))[0] ?? big;
      // already standing out of bounds with the ball (the same inbound planned again): he takes it out
      const hOut = this.ball.holder ? this.P(this.ball.holder) : null;
      if (hOut && hOut.side === off && (hOut.x < 0 || hOut.x > LEN || (net && hOut !== pg && hyp(hOut.x - O.x, hOut.d - 25) < 16))) inb = hOut;   // (or he picked it up under the basket while the subs came on)
      if (pre && !net) inb = o.find(p => p !== pg && free(p) && this.posN(p.pid) >= 3) ?? o.find(p => p !== pg && free(p)) ?? inb;
      first = opts.receiver ?? (inb === pg ? o[1]?.pid : pg?.pid) ?? null; pA = fb ? 2 : end > 11 ? 2.9 : 2.4;   // he has to get the ball, step out behind the line and look up
      if (inb && first === inb.pid) first = (inb === pg ? o[1]?.pid : pg?.pid) ?? null;
      if (pre) pA = 0.6;
    } else if (h.how === 'rebound') {
      holder = h.pid ?? holder;
      first = handles(holder) && (this.posN(holder) <= 2 || fb) && (fb || !winTime || holder === pg?.pid) ? holder : (opts.receiver ?? pg?.pid ?? null); pA = first === holder ? 0.1 : 0.8;
    } else if (h.how === 'steal') {
      holder = h.pid ?? holder;
      first = (fb && handles(holder)) || (this.posN(holder) <= 2 && (!winTime || holder === pg?.pid)) ? holder : (pg?.pid ?? holder); pA = first === holder ? 0.1 : 0.6;
    } else if (h.how === 'orb') {
      holder = h.pid ?? holder; first = holder; pA = 0;
      // a big who grabs an offensive board and does not go right back up kicks it out
      if (!handles(holder) && end > 4 && pg && pg.pid !== holder) { first = opts.receiver ?? pg.pid; pA = 0.6; }
    } else if (h.how === 'tip') {
      first = opts.receiver ?? pg?.pid ?? null; pA = 1.4 + walk;   // (an overtime: they come out to the circle first)
    } else {
      if (end < 7.5) inb = o.filter(p => p !== pg && free(p)).sort((p, q) => hyp(p.x - 47 + s * 3, p.d) - hyp(q.x - 47 + s * 3, q.d))[0] ?? null;   // no time: whoever is nearest
      inb ??= o.find(p => p !== pg && free(p) && this.posN(p.pid) >= 2 && this.posN(p.pid) <= 3.5) ?? o.find(p => p !== pg && free(p)) ?? o[1] ?? null;
      first = opts.receiver ?? (inb === pg ? o[1]?.pid : pg?.pid) ?? null; pA = pre ? 0.6 : 1.0;
    }
    // bring-up: the ball handler from his start to the top of the key
    const f0 = this.P(first) ?? this.P(holder);
    const startX = h.how === 'inbound' ? O.x + s * 10 : h.how === 'side' && h.back ? 47 - s * 14 : h.how === 'side' || h.how === 'period' ? 47 + s * 14 : f0 ? f0.x : 47;
    const topX = B.x - s * 26;
    const dist = Math.max(0, (topX - startX) * s);
    const bSpd = fb ? SPRINT * 0.95 : slow ? WALK + 2 : opts.quick ? RUN : RUN * 0.8;
    // pushed up the floor in a hurry (not a clean break): he dribbles it as far as the time allows, then gives it up – no football passes
    let pB = h.how === 'orb' ? 0 : opts.fb && !needBall ? 0 : fb ? Math.max(0, Math.min(dist / bSpd, end / 0.85 - pA - finDur)) : dist / bSpd;
    const need = pA + pB + finDur;
    const sc = need > end ? Math.max(0.25, end / need) : 1;
    const tB = pA * sc, tC = tB + pB * sc, tD = Math.max(tC, end - finDur * sc);
    if (pre && inb && !net) this.comeOut(pre, !!items[k].out, off, h, inb, first, end, r);
    add(0, () => { this.finalAt = this.tl!.items[k].a + tD; });   // until then it is the team's offence against a set defence (also on a trip that ends in a turnover or a foul)
    // the defence's scheme on this trip
    const scheme = (e.dsc ?? 'man') as 'man' | 'zone' | 'switch' | 'press';
    add(0, () => { this.scheme = scheme; this.pressUntil = -1; for (const p of this.players.values()) p.zslot = undefined; });
    if (scheme === 'press' && (h.how === 'inbound' || h.how === 'side')) {
      // full-court press: they pick up the inbound, trap the first catch, then fall back
      add(0.05, () => { this.pressUntil = this.tl!.items[k].a + tC; this.call(def, `${this.abbr(def)} press full court`); this.guardAll(off); });
      add(Math.max(0.2, tB + 0.25 * sc), () => {
        const f = this.P(this.ball.holder) ?? this.P(first); if (!f) return;
        const trap = this.ord(def).filter(p => p.beh.k !== 'guard' || (p.beh as any).man !== f.pid).sort((p, q) => hyp(p.x - f.x, p.d - f.d) - hyp(q.x - f.x, q.d - f.d))[0];
        if (trap) { trap.beh = { k: 'mark', pid: f.pid, dist: 2.2 }; this.sayAt(trap.pid, 'TRAP', '#9fd3ff', 0.9); }
      });
      add(tC, () => { this.pressUntil = -1; this.matchUp(off); this.guardAll(off); });
    }
    if (scheme === 'zone' && !fb) add(Math.max(0.3, tC - 0.8 * sc), () => { this.setZone(def); this.call(def, `${this.abbr(def)} in a ${this.zoneShape(def)} zone`); });
    else if (scheme === 'switch' && !fb) add(Math.max(0.3, tC - 0.5 * sc), () => { if (r() < 0.18) this.call(def, `${this.abbr(def)} switching everything`); });
    else if (scheme === 'man' && !fb && e.k !== 'hold') add(Math.max(0.3, tC - 0.5 * sc), () => this.sayDefence(def));
    const inSide = r() < 0.5 ? -1 : 1;   // the side of the basket he steps out on
    const takeOut = () => {
      const I = inb;
      if (this.inbPid && this.inbPid !== I?.pid) this.endInbound();
      this.inbPid = I?.pid ?? null; this.inbDone = false;   // the one man the referee lets stand out of bounds
      // he picks the ball up under the basket, steps out behind the baseline and inbounds it
      if (I) {
        const bx = this.ball.holder || this.ball.fly ? O.x + s * 0.5 : this.ball.x, bd = this.ball.holder || this.ball.fly ? 25 : this.ball.d;
        if (this.ball.holder && this.P(this.ball.holder)?.side !== off) { this.ball.holder = null; this.ball.x = bx; this.ball.d = bd; this.ball.z = 0.3; }
        // once he has it he steps out behind the line, clear of the backboard, and turns to look up the floor
        const stepOut = () => { if (this.ball.holder !== I.pid) return; const d1 = 25 + inSide * (4.5 + r() * 2.5); this.go(I, O.x - s * 6.6, d1, RUN / sc); };
        if (this.ball.holder === I.pid) stepOut();
        else { this.pickup = { pid: I.pid, then: stepOut }; this.go(I, bx, bd, RUN / sc); }
      }
      const f = this.P(first); if (f) this.go(f, O.x + s * 10, 25 + inSide * 8, RUN / sc);
      this.retreat(def);
    };
    if (net && pre && h.how === 'inbound') this.early(pre, () => {
      this.matchUp(off); takeOut();
      const hs = this.homeSpots(off); for (const p of this.ord(off)) if (p !== inb && p.pid !== first) { const q = this.spot(off, hs.get(p.pid) ?? 'lc', 3, r); this.go(p, q.x, q.d, JOG * 1.2); }
    });   // the clock stands: he takes it out before it starts again
    // --- phase A: the ball comes in
    add(0, () => {
      if (h.how !== 'orb' && h.how !== 'steal') this.matchUp(off);
      else if (!this.match.size) this.matchUp(off);
      else this.honest(off);   // keep the matchups, but anyone who came on in a substitution gets a man
      const others = this.ord(off).filter(p => p.pid !== first && p !== inb && p.pid !== holder);
      if (pre && inb && !(net && h.how !== 'inbound')) { if (h.how === 'inbound') this.retreat(def); else this.guardAll(off); }   // they are in their places already, the ball is in his hands
      else if (h.how === 'inbound') takeOut();
      else if (h.how === 'side' || h.how === 'period') {
        const keep = this.inbPid ? this.P(this.inbPid) : null;   // the same side-out planned again (a substitution in between): the same man takes it out
        const I = keep && keep.side === off && keep.pid !== first ? keep : inb, sx = this.sideX(off, h, end);   // a back-court side-out, or the front court
        if (this.inbPid && this.inbPid !== I?.pid) this.endInbound();
        this.inbPid = I?.pid ?? null; this.inbDone = false;
        // the official hands the ball to the inbounder on the sideline
        if (I) {
          this.go(I, sx, -2, RUN / sc);
          // the official bounces the ball to the inbounder's spot on the sideline
          if (this.ff || hyp(this.ball.x - sx, this.ball.d + 1.6) < 3) { this.ball.holder = null; this.ball.fly = null; this.ball.x = sx; this.ball.d = -1.6; this.ball.z = 3; }
          else this.flyBall(sx, -1.6, 3, 6, Math.min(0.9, 0.3 + hyp(this.ball.x - sx, this.ball.d + 1.6) / 60));
          add(0.05, () => { this.pickup = { pid: I.pid }; });
        }
        const f = this.P(first); if (f) this.go(f, sx + s * (h.back ? 3 : 5), 9, RUN / sc);
        // during the dead ball the rest walk up to their spots – nobody is still standing at the other end
        const hs = this.homeSpots(off);
        for (const q of o) if (q !== I && q.pid !== first && (q.x - 47) * s < 10) { const sp = this.spot(off, hs.get(q.pid) ?? 'lw'); this.go(q, sp.x, sp.d, (q.x - 47) * s < -10 ? RUN : JOG); }
        this.guardAll(off);
      } else if (h.how === 'tip') {
        const c1 = big, c2 = this.ord(def).at(-1), w = walk * sc; this.tipUntil = k > 1 ? this.v + w + 1 : -1;
        const toss = () => {
          this.ball.holder = null; this.ball.fly = { x0: 47, d0: 25, z0: 6, x1: 47, d1: 25, z1: 12, peak: 15, t: 0, dur: 0.7 * sc };
          for (const c of [c1, c2]) if (c) { c.beh = { k: 'spot' }; c.tx = c.x; c.td = c.d; }
        };
        if (!w) toss();
        else {
          this.endInbound(); this.pickup = null;
          for (const [p, q] of this.ringSpots()) this.go(p, q.x, q.d, Math.max(JOG, hyp(p.x - q.x, p.d - q.d) / (w * 0.8)));
          const b = this.ballPos(); this.ball.holder = null;
          this.ball.fly = { x0: b.x, d0: b.d, z0: 3, x1: 47, d1: 24.6, z1: 5, peak: 7, t: 0, dur: Math.min(1.1, w * 0.6), done: () => { this.ball.fly = { x0: 47, d0: 24.6, z0: 5, x1: 47, d1: 24.6, z1: 5, peak: 5, t: 0, dur: Math.max(0.1, w * 0.45) }; } };
          add(w, toss);
        }
        add(w + 0.34 * sc, () => { this.jump(c1 ?? null, 3.1, 0.8 * sc, 'reb'); this.jump(c2 ?? null, 2.8, 0.8 * sc, 'reb'); });
        add(w + 0.75 * sc, () => { const f = this.P(first); if (f) { const bx = this.ball.x, bd = this.ball.d; this.flyBall(f.x, f.d, 5, 11, 0.55, () => this.give(first), first); this.ball.fly!.x0 = bx; this.ball.fly!.d0 = bd; } });   // the tap goes straight to him
        add(w + 0.9 * sc, () => this.guardAll(off));   // nobody moves before the tap
      } else {
        // the ball is where it is: if he is not on it yet, he picks it up on the way
        const hp0 = this.P(holder);
        if (hp0 && !this.ball.holder && !this.ball.fly && hyp(hp0.x - this.ball.x, hp0.d - this.ball.d) > 3) { this.pickup = { pid: hp0.pid }; this.go(hp0, this.ball.x, this.ball.d, SPRINT); }
        else if (!(this.ball.fly && this.ball.fly.to === holder)) this.getBall(holder);
        if (fb) this.retreat(def); else if (h.how === 'orb') { if (scheme === 'zone') this.setZone(def); else this.guardAll(off); } else this.retreat(def);
        // the outlet: up the floor after a defensive board; out to the arc after an offensive one
        if (first && first !== holder) { const f = this.P(first); const hp = this.P(holder); if (f && hp) { if (h.how === 'orb') this.go(f, B.x - s * 24, hp.d < 25 ? 14 : 36, RUN / sc); else this.go(f, Math.max(4, Math.min(90, hp.x + s * 14)), hp.d < 25 ? 8 : 42, RUN / sc); } }
      }
      // everyone else runs to the front court
      const hs = this.homeSpots(off);
      // the whole floor in transition: a man far from his spot (the other end) runs hard, he does not trail the ball
      const goOut = () => others.forEach(p => { const q = this.spot(off, hs.get(p.pid) ?? 'lc', 3, r); const far = hyp(q.x - p.x, q.d - p.d) > 40; this.go(p, q.x, q.d, (fb ? SPRINT : slow ? (far ? RUN : JOG) : far ? SPRINT * 0.92 : RUN) / sc); });
      if (h.how === 'tip') add((walk + 0.9) * sc, goOut); else goOut();
      if (/heave/.test(e.txt)) this.call(off, `${this.abbr(off)}: one last throw!`);
      else if (e.k === 'hold') this.call(off, `${this.abbr(off)} run out the clock`);
      else if (fb && !pre) this.call(off, `${this.abbr(off)} on the break!`);
      else if (call === 'milk') { const up = off === 'h' ? e.hs - e.as : e.as - e.hs, pts = /^make/.test(e.k) ? +e.k.slice(4) : 0; this.call(off, up - (e.s === off ? pts : 0) > 0 ? `${this.abbr(off)} milk the clock` : `${this.abbr(off)} hold for the last shot`); }
      else if (call === 'hold') this.call(off, `${this.abbr(off)} hold for the last shot`);
      else if (call === 'two4one') this.call(off, `${this.abbr(off)} push for a 2-for-1`);
      else if (call === 'quick') this.call(off, `${this.abbr(off)} need a quick score`);
      else if (call === 'three') this.call(off, `${this.abbr(off)} need a three`);
      else if (h.how !== 'orb') this.call(off, `${this.abbr(off)} ball`);
    });
    add(0, () => { if (h.how !== 'inbound' && h.how !== 'side' && h.how !== 'period') this.endInbound(); });
    add(tB + 1.2 * sc, () => { this.inbDone = true; });   // the ball is in (once the inbounder has actually passed it): see stepSim   // the ball is in: everybody plays inside the lines
    // as the ball comes up, nobody on offence is left parked in the back court on an old target: they run to their spots
    add(tB + 0.3 * sc, () => {
      const hs = this.homeSpots(off);
      for (const q of this.on(off)) {
        if (q.pid === this.ball.holder || q.pid === first || q.pid === this.inbPid || q.beh.k !== 'spot' || (q.tx - 47) * s > 4) continue;
        const sp = this.spot(off, hs.get(q.pid) ?? 'lw', 3, r); this.go(q, sp.x, sp.d, ((q.x - 47) * s < -15 ? SPRINT : RUN) / sc);
      }
    });
    // the man who grabbed the board (or the steal) and gave it up runs the floor like everyone else – he does not stay home
    if (holder && first && holder !== first && (h.how === 'rebound' || h.how === 'steal' || h.how === 'orb')) add(Math.max(0.4, tB + 0.1), () => {
      const hp = this.P(holder); if (!hp || this.ball.holder === holder) return;
      const q = this.spot(off, this.homeSpots(off).get(holder) ?? 'lw', 3, r); this.go(hp, q.x, q.d, (fb ? SPRINT : RUN) / sc);
    });
    // out of the net: he throws it in from behind the end line, never from under the basket
    const outYet = () => { const I = this.P(inb?.pid); return !I || this.ball.holder !== I.pid || I.x < -0.2 || I.x > LEN + 0.2; };
    if (first && h.how === 'inbound' && !pre) {
      for (let i = 0; i <= 8; i++) add(Math.max(0.15, tB - 0.35 * sc) + i * 0.11, () => {
        if (this.inbPid !== inb?.pid || this.ball.holder === first || (this.ball.fly && this.ball.fly.to === first)) return;
        if (i < 8 && (!outYet() || !this.ball.holder)) return;
        if (this.pickup && !this.ball.holder && (!this.ball.fly || !this.ball.fly.to)) { const f1 = first; this.pickup.then = () => this.pass(f1); return; }
        this.pass(first);
      });
    } else if (first && holder !== first && h.how !== 'tip') add(Math.max(0.15, tB - 0.35 * sc), () => {
      if (this.pickup && !this.ball.holder && (!this.ball.fly || !this.ball.fly.to)) { const f1 = first; this.pickup.then = () => this.pass(f1); return; }   // (also while the official's bounce is still on its way) // he passes it in as soon as he has it
      if (this.ball.holder !== first) this.pass(first);
    });
    // --- phase B: bring it up
    if (pB > 0) add(tB, () => {
      const f = (this.ball.holder === inb?.pid && first !== inb?.pid ? null : this.P(this.ball.holder)) ?? this.P(first);
      if (f) this.go(f, topX, 25 + (r() - 0.5) * 8, bSpd / sc);
      if (inb && this.pickup?.pid !== inb.pid && this.ball.holder !== inb.pid) { const q = this.spot(off, 're', 3, r); this.go(inb, q.x, q.d, RUN / sc); }   // not before he has passed it in
    });
    // no bring-up phase (a quick inbound into the front court): the inbounder still follows the play up the floor
    else if (inb) add(Math.max(0.2, tB + 0.1), () => { const q = this.spot(off, 're', 3, r); if (this.ball.holder !== inb.pid && this.pickup?.pid !== inb.pid) this.go(inb, q.x, q.d, RUN / sc); });
    // --- phase C: ball movement while the shot clock runs
    let vh: string | null = first ?? holder;
    let t = tC;
    const left = () => tD - t;
    if (slow && left() > 2) {
      // milking the clock: the handler works his man up top – hesitations, crossovers, a step one way and back –
      // while the others stay spread wide; the play starts with seven or eight seconds to go
      add(t + 0.2, () => {
        const f = this.P(vh); if (f) this.go(f, topX - s * 2, 25, WALK);
        const wide = ['lc', 'rc', 'lw', 'rw'];
        this.ord(off).filter(p => p.pid !== vh).forEach((p, i) => { const q = this.spot(off, wide[i] ?? 'lw'); this.go(p, q.x, q.d, JOG); });
      });
      const vhM = vh;
      for (let t2 = t + 1.6, i = 0; t2 < tD - 1; t2 += 1.3 + r() * 0.9, i++) {
        const dx = (r() - 0.5) * 6, dd = (i % 2 ? 1 : -1) * (2 + r() * 4);
        add(t2, () => { const f = this.P(vhM); if (f && this.ball.holder === vhM) { this.go(f, topX - s * 2 + dx, 25 + dd, WALK * 1.3); f.xover = 0.28; f.hand = -(f.hand ?? 1); } });
      }
      t = tD;
    }
    // --- the half-court offence: real sets, as each era ran them
    const era = this.o.season ?? 2000;
    const W: Record<string, number> = era < 1995
      ? { post: 0.3, away: 0.2, swing: 0.2, pindown: 0.15, givego: 0.1, probe: 0.05 }
      : era < 2010
        ? { pnr: 0.2, swing: 0.18, post: 0.15, pindown: 0.12, away: 0.1, probe: 0.1, horns: 0.07, dho: 0.05, skip: 0.03 }
        : { pnr: 0.25, swing: 0.15, probe: 0.15, dho: 0.12, horns: 0.1, skip: 0.04, pindown: 0.07, post: 0.05, givego: 0.03 };
    // the five on the floor shape the sets: a post scorer gets fed, a floor general runs pick and roll, shooters run off pin-downs
    { const ar = this.ord(off).map(p => this.archOf(p.pid)); const has = (x: string) => ar.includes(x);
      const mulW = (k: string, m: number) => { if (W[k] != null) W[k] *= m; else W[k] = 0.05 * m; };
      if (has('post')) mulW('post', 2.2); if (has('general')) mulW('pnr', 1.6); if (has('sniper')) mulW('pindown', 1.8);
      if (has('playbig')) { mulW('dho', 2); mulW('horns', 1.5); } if (has('slasher') || has('creator')) mulW('probe', 1.5); if (has('runner')) mulW('pnr', 1.3); }
    const NEED: Record<string, number> = { swing: 1.8, skip: 1.8, probe: 2, away: 2.6, post: 2.6, pindown: 2.9, givego: 2.4, dho: 2.5, pnr: 3.4, horns: 3.7 };
    const NAME: Record<string, string> = { pindown: 'pin-down', dho: 'hand-off', horns: 'Horns', pnr: 'pick and roll', post: 'post entry', skip: 'skip pass', givego: 'give-and-go', away: 'screen away' };
    let lastSet = '';
    while (left() > 2.1) {
      const at = t;
      add(Math.max(0, at - 0.05), () => this.honest(off));
      const mates = this.ord(off).filter(p => p.pid !== vh);
      const bigs = mates.filter(p => this.posN(p.pid) >= 3.75).sort((p, q) => this.posN(q.pid) - this.posN(p.pid));
      const wings = mates.filter(p => this.posN(p.pid) <= 3.5);
      const hub = mates.filter(p => p.pid !== vh).sort((a, b) => this.usage(b.pid) - this.usage(a.pid))[0];
      const avail = Object.entries(W).filter(([k]) => NEED[k] <= left() - 0.2 && (k !== lastSet || k === 'swing') && !((k === 'pnr' || k === 'dho' || k === 'horns' || k === 'pindown' || k === 'post') && !bigs.length) && !(k === 'horns' && bigs.length < 2 && era < 2010) && !((k === 'pindown' || k === 'givego') && !wings.length));
      let u = r() * avail.reduce((a, [, w]) => a + w, 0), set = 'swing';
      for (const [k, w] of avail) if ((u -= w) <= 0) { set = k; break; }
      // the ball in the wrong hands (a role player has it, the star is waiting): first it goes to the star
      const toHub = !!hub && this.usage(hub.pid) > 0.55 && this.usage(vh) < this.usage(hub.pid) * 0.5 && r() < 0.75;
      if (toHub) set = 'swing';
      lastSet = set;
      { const st = set; add(at, () => { this.curSet = st; }); }
      const dur = Math.min(left() - 0.2, NEED[set] + r() * 0.8);
      const vh0 = vh;
      const star = mates.filter(p => this.starOf(p.pid) > 0).sort((a, b) => this.starOf(b.pid) - this.starOf(a.pid))[0];
      // the ball finds the men the offence runs through: weighted by how much each of them carries it (a star gets it back, a bench guard moves it on)
      const pickWing = () => { const pool = wings.length ? wings : mates; let u2 = r() * pool.reduce((a, p) => a + 0.1 + this.usage(p.pid), 0); for (const p of pool) if ((u2 -= 0.1 + this.usage(p.pid)) <= 0) return p; return pool[0] ?? mates[0]; };
      if (NAME[set] && r() < 0.8) add(at, () => this.call(off, `${this.abbr(off)} · ${NAME[set]}`));
      switch (set) {
        case 'swing': {
          // swing it to a wing, everybody shifts
          const w = toHub ? hub! : pickWing(); const side1 = r() < 0.5, side2 = r() < 0.5;
          add(at, () => { this.act = new Set([]); });
          add(at, () => { const L1 = Math.abs(w.d - 25) > 4 ? w.d < 25 : side1, q = this.spot(off, this.posN(w.pid) >= 4 ? (L1 ? 'le' : 're') : L1 ? 'lw' : 'rw', 3, r); this.go(w, q.x, q.d, toHub ? RUN : JOG); });   // (a big hub takes it at the elbow)
          add(at + 0.6, () => this.pass(w.pid));
          add(at + 1.1, () => { const pr = this.P(vh0); if (pr) this.fillSpots(off, [pr], ['ls', 'rs', 'top', 'lw', 'rw', 'lc', 'rc'], JOG, r, (_, n, q) => (n === 'ls' ? (side2 ? 0 : 2) : 0) + (this.on(off).some(m => m !== pr && hyp(m.tx - q.x, m.td - q.d) < 11) ? 30 : 0)); });
          vh = w.pid; break;
        }
        case 'skip': {
          // a skip pass over the top to the far corner – the defence has to fly
          const hp = this.P(vh0); const far = mates.slice().sort((p, q) => hyp(q.x - (hp?.x ?? 0), q.d - (hp?.d ?? 25)) - hyp(p.x - (hp?.x ?? 0), p.d - (hp?.d ?? 25)))[0];
          if (!far) break;
          add(at, () => { this.act = new Set([far.pid]); });
          add(at + 0.3, () => { const q = this.spot(off, (hp?.d ?? 25) < 25 ? 'rc' : 'lc', 2, r); this.go(far, q.x, q.d, RUN); });
          add(at + 0.9, () => this.pass(far.pid, false, true));
          vh = far.pid; break;
        }
        case 'probe': {
          // probe: drive into the lane, draw help, kick it back out
          const f = vh0;
          add(at, () => { this.act = new Set([]); });
          add(at, () => { const p = this.P(f); if (p) this.go(p, B.x - s * 13, 25 + (r() - 0.5) * 10, RUN); });
          add(at + 1.0, () => this.stunt(off, f));   // a probe draws a stunt, not a full rotation: the helper shows and recovers
          add(at + 1.2, () => { const p = this.P(f); if (p) this.go(p, B.x - s * 23, p.d < 25 ? 12 : 38, JOG); });
          break;
        }
        case 'away': {
          // screen away, on the side without the ball: a big sets it at the elbow, the wing comes up off it to the slot, the
          // big slides down to the block – the ball side stays empty
          let scr = bigs[0] ?? mates[0], cut = mates.find(p => p !== scr) ?? mates[0], L1 = true;
          add(at, () => {
            const hd = this.P(vh0)?.td ?? 25, W = mates.filter(p => p !== scr && this.posN(p.pid) <= 3.75), pool = W.length ? W : mates.filter(p => p !== scr);
            cut = pool.slice().sort((p, q) => Math.abs(q.d - hd) - Math.abs(p.d - hd))[0] ?? cut;
            L1 = Math.abs(hd - 25) > 4 ? hd > 25 : cut.d < 25;
            this.act = new Set([scr.pid, cut.pid]);
            const e1 = this.spot(off, L1 ? 'le' : 're'), w1 = this.spot(off, L1 ? 'lw' : 'rw'); this.go(scr, e1.x, e1.d, RUN); this.go(cut, w1.x, w1.d, hyp(cut.x - w1.x, cut.d - w1.d) > 14 ? RUN : JOG);
            // nobody else stands on that side
            for (const q of mates) if (q !== scr && q !== cut && (L1 ? q.d < 25 : q.d > 25) && hyp(q.tx - w1.x, q.td - w1.d) < 13) { const c1 = this.spot(off, L1 ? 'rc' : 'lc'); this.go(q, c1.x, c1.d, RUN); }
          });
          add(at + 0.45, () => this.pick(scr.pid, cut.pid, () => this.spot(off, L1 ? 'ls' : 'rs'), 0.45, 1.05, () => { const q = this.spot(off, L1 ? 'ls' : 'rs'); this.go(cut, q.x, q.d, RUN); }, () => { const q = this.spot(off, L1 ? 'lb' : 'rb'); this.go(scr, q.x, q.d, JOG); }));
          break;
        }
        case 'post': {
          // post entry: the big seals on the block, the passer cuts through, the ball comes back out
          const bg = bigs[0]; const back = vh0; let blk = r() < 0.5 ? 'lb' : 'rb';
          add(at, () => { this.act = new Set([bg.pid, back ?? '']); });
          add(at, () => { blk = Math.abs(bg.d - 25) > 3 ? (bg.d < 25 ? 'lb' : 'rb') : blk; const q = this.spot(off, blk); this.go(bg, q.x, q.d, JOG); const d = this.defOf(bg.pid); if (d) d.beh = { k: 'guard', man: bg.pid, tight: 1.5 }; });
          add(at + 0.8, () => this.pass(bg.pid, true));
          add(at + 1.1, () => { const p = this.P(back); if (p) this.go(p, B.x - s * 6, blk === 'lb' ? 36 : 14, RUN); }); // split cut
          add(at + 1.4, () => { const a = this.P(bg.pid); if (a) a.face = -s; });
          // the floor spaced around the post: nobody else on his side of the lane (the corner and the weak side)
          add(at + 0.9, () => {
            const opp = blk === 'lb' ? ['rw', 'rc', 'top'] : ['lw', 'lc', 'top'];
            const rest = this.on(off).filter(q => q.pid !== bg.pid && q.pid !== back);
            this.fillSpots(off, rest, opp, RUN, r);
          });
          add(at + 2.1, () => { const p = this.P(back); if (p) { const q = this.spot(off, blk === 'lb' ? 'rw' : 'lw', 2, r); this.go(p, q.x, q.d, RUN); } });
          const out = pickWing();
          add(at + 2.3, () => this.pass(out.pid));
          vh = out.pid; break;
        }
        case 'pindown': {
          // pin-down: the big screens down for a wing who comes up from the baseline to catch on the wing
          const w = pickWing(), scr = bigs[0];
          let sideL = r() < 0.5;
          add(at, () => { if (Math.abs(w.d - 25) > 4) sideL = w.d < 25; this.act = new Set([w.pid, scr.pid]); });
          add(at, () => { const q = this.spot(off, sideL ? 'lb' : 'rb'); this.go(w, q.x, q.d + (sideL ? -3 : 3), JOG); const q2 = this.spot(off, sideL ? 'le' : 're'); this.go(scr, q2.x, q2.d, JOG); });
          add(at + 0.05, () => { const h = this.P(vh0); if (h && this.ball.holder === vh0 && (Math.sign(h.d - 25) === (sideL ? -1 : 1) || (B.x - h.x) * s < 19)) { const q = this.spot(off, sideL ? 'rs' : 'ls', 2, r); this.go(h, q.x, q.d, RUN * 0.8); } });
          add(at + 0.55, () => this.pick(scr.pid, w.pid, () => this.spot(off, sideL ? 'lw' : 'rw'), 0.45, 1.0, () => { const q = this.spot(off, sideL ? 'lw' : 'rw'); this.go(w, q.x, q.d, SPRINT); if (this.scheme === 'switch' && this.switchOn(w.pid, scr.pid)) return; const d = this.defOf(w.pid); if (d) d.beh = { k: 'follow', pid: w.pid, dx: -s * 1.5, dd: sideL ? 2 : -2 }; }, () => { const q = this.spot(off, sideL ? 'lb' : 'rb'); this.go(scr, q.x, q.d, JOG); }));
          add(at + 2.1, () => this.pass(w.pid));
          add(at + 2.3, () => { const d = this.defOf(w.pid); if (d) d.beh = { k: 'guard', man: w.pid, tight: 0 }; });
          vh = w.pid; break;
        }
        case 'givego': {
          // give-and-go: pass to the wing, cut hard to the rim, clear out to the corner when it is not open
          const w = pickWing(); const cut = vh0;
          add(at, () => { this.act = new Set([cut ?? '']); });
          add(at, () => { const q = this.spot(off, w.d < 25 ? 'lw' : 'rw', 2, r); this.go(w, q.x, q.d, JOG); });
          add(at + 0.5, () => this.pass(w.pid));
          add(at + 0.8, () => { const p = this.P(cut); if (p) this.go(p, B.x - s * 3, 25 + (w.d < 25 ? -3 : 3), SPRINT); });
          add(at + 1.8, () => { const p = this.P(cut); if (p) { const q = this.spot(off, w.d < 25 ? 'rc' : 'lc', 2, r); this.go(p, q.x, q.d, RUN); } });
          vh = w.pid; break;
        }
        case 'dho': {
          // hand-off: the big takes the ball out top and hands it to a guard curling around him
          const bg = bigs[0], g = vh0, w = pickWing();
          add(at, () => { this.act = new Set([bg.pid, w.pid]); });
          add(at, () => { this.go(bg, topX - s * 1, 25 + (r() - 0.5) * 6, JOG); });
          add(at + 0.7, () => this.pass(bg.pid));
          add(at + 0.9, () => { this.go(w, topX + s * 4, 25 + (r() < 0.5 ? -8 : 8), RUN); const p = this.P(g); if (p) { const q = this.spot(off, p.d < 25 ? 'lc' : 'rc', 2, r); this.go(p, q.x, q.d, JOG); } });
          add(at + 1.5, () => { const b = this.P(bg.pid); if (b) this.go(w, b.x - s * 1.2, b.d + 1.5, SPRINT); });
          add(at + 1.9, () => { this.pass(w.pid, true); this.setPose(this.P(bg.pid), 'screen', 0.6); if (this.scheme === 'switch') this.switchOn(w.pid, bg.pid); });
          add(at + 2.1, () => this.go(w, B.x - s * 15, w.d < 25 ? 18 : 32, RUN));
          vh = w.pid; break;
        }
        case 'pnr': case 'horns': {
          // pick and roll up top (Horns: both bigs start at the elbows, one screens, the other pops)
          const scr = bigs[0], pop = set === 'horns' ? bigs[1] ?? mates.find(p => p !== scr) : null;
          add(at, () => { this.act = new Set([scr.pid, pop?.pid ?? '']); });
          if (set === 'horns') add(at, () => {
            const a = this.spot(off, 'le'), b = this.spot(off, 're'); this.go(scr, a.x, a.d, JOG); if (pop) this.go(pop, b.x, b.d, JOG);
            // the shape: the ball up top, the bigs at the elbows, the two wings down in the corners
            const wings = this.on(off).filter(q => q !== scr && q !== pop && q.pid !== vh0 && q.pid !== this.ball.holder);
            this.fillSpots(off, wings, ['lc', 'rc'], RUN, r);
          });
          let dirP = 0;
          // the others spot up away from the action: the two corners and the far wing (the pick and roll needs room)
          if (set === 'pnr') add(at, () => {
            const h = this.P(vh0); if (!h) return;
            const rest = this.on(off).filter(q => q !== scr && q.pid !== vh0);
            // from the middle he goes to the emptier side; from a side, back to the middle – nobody has to run across the ball
            const two = rest.filter(q => q.d < 25).length >= 2;
            if (Math.abs(h.d - 25) < 8) dirP = two ? 1 : -1; else dirP = h.d < 25 ? 1 : -1;
            const farW = Math.abs(h.d - 25) < 8 ? (two ? 'lw' : 'rw') : h.d < 25 ? 'rw' : 'lw', sp = ['lc', 'rc', farW];
            this.fillSpots(off, rest, sp, RUN, r);
          });
          add(at + (set === 'horns' ? 0.7 : 0), () => {
            // a man with the ball in the corner or down low dribbles out to the slot first: that is where the screen is set
            const h = this.P(vh0); if (!h) return; const rel = (B.x - h.x) * s, low = rel < 15 || Math.abs(h.d - 25) > 18, q = low ? this.spot(off, h.d < 25 ? 'ls' : 'rs') : { x: h.x, d: h.d };
            if (low && this.ball.holder === vh0) this.go(h, q.x, q.d, RUN);
            const up = low || !dirP ? (q.d < 25 ? 1 : -1) : dirP, G = () => ({ x: B.x - s * 15, d: up > 0 ? Math.min(40, Math.max(31, q.d + 9)) : Math.max(10, Math.min(19, q.d - 9)) });
            this.pick(scr.pid, vh0, G, set === 'horns' ? 0.8 : 0.95, set === 'horns' ? 1.4 : 1.6, () => {
              const h = this.P(vh0); if (!h) return;
              if (this.scheme === 'switch') this.switchOn(vh0, scr.pid);
              const g = G(); this.go(h, g.x, g.d, RUN);
              const dh = this.defOf(vh0); if (dh) dh.beh = { k: 'follow', pid: h.pid, dx: -s * 2.6, dd: -up };
            }, () => { const hh = this.P(vh0), q = this.spot(off, hh ? (hh.td < 25 ? 'rb' : 'lb') : r() < 0.5 ? 'lb' : 'rb'); this.go(scr, q.x, q.d, RUN); if (pop) { const q2 = this.spot(off, pop.d < 25 ? 'ls' : 'rs'); this.go(pop, q2.x, q2.d, JOG); } });
          });
          const to = pop && r() < 0.4 ? pop : pickWing();
          add(at + (set === 'horns' ? 3.1 : 2.6), () => { const dh = this.defOf(vh0); if (dh) dh.beh = { k: 'guard', man: vh0!, tight: 0 }; this.pass(to.pid); });
          vh = to.pid; break;
        }
      }
      { const vhHere = vh; add(at + dur - 0.5, () => { this.act = new Set(); });
        add(at + dur - 0.5, () => this.respace(off, [this.ball.holder ?? vhHere], JOG, r)); }
      t += dur;
    }
    // late in the shot clock
    const items2 = this.tl!.items[k];
    const scAtEnd = items2.scb - (items2.g1 - items2.sc0);
    if (scAtEnd <= 4 && items2.g1 - items2.g0 > 10 && !fb) add(Math.max(tC, end - 3), () => this.call(off, 'Shot clock winding down…'));
    // the ball to the man who starts the final action
    if (needBall && needBall !== vh) add(Math.max(tC, tD - 0.5 * sc), () => {
      // the shooter has it himself and there is no time for it to go across the floor and come back: he keeps it
      const S = opts.shot, a = S && (this.ball.holder === S.pid || this.ball.fly?.to === S.pid) && S.pid !== needBall ? this.P(S.pid) : null, c = a ? this.P(needBall) : null;
      if (S && a && c && this.v + 2 * (hyp(a.x - c.x, a.d - c.d) / 34 + 0.25) + 0.3 > this.tl!.items[k].a + S.at) return;
      this.pass(needBall);
    });
    return { tD, sc, off, def, B, s };
  }

  // ------------------------------------------------------------ shots
  private planShot(k: number, L: number, add: Add, r: () => number) {
    const items = this.tl!.items, e = items[k].e;
    const abs = (t: number) => items[k].a + t;
    const off = e.s as Side, def = other(off), B = this.basket(off), s = this.dir(off);
    const actor = this.pidOf(e, 'fga');
    const blocker = this.pidOf(e, 'blk');
    let assist = this.pidOf(e, 'ast') ?? (e.cr && this.players.has(e.cr) ? e.cr : null); // the assist, or who set up the miss
    // what the engine says decided it: a double team on the star kicked out to this man, the help at the rim
    const kk = e.kk && this.players.has(e.kk) && e.kk !== actor ? e.kk : null;
    if (kk) assist = kk;
    const helper = blocker ?? (e.hp && this.players.has(e.hp) ? e.hp : null);
    const made = e.k.startsWith('make'), three = e.k.endsWith('3');
    const ex = e.x ?? 25, ey = e.y ?? 12;
    const S = { x: off === 'h' ? LEN - ey : ey, d: off === 'h' ? ex : WID - ex };
    const rim = hyp(S.x - B.x, S.d - B.d) < 7;
    const h = this.how(k);
    const gap = items[k].g1 - items[k].g0;
    const fb = !!(e as any).fb || ((h.how === 'steal' || h.how === 'rebound') && gap <= 6 && rim);
    const o = this.ord(off);
    const pg = o[0]?.pid ?? null;
    const big = (p: string | null) => this.posN(p) >= 3.75;
    const md = e.m && this.players.has(e.m) ? e.m : null;
    // misses have no assist: imagine who created it
    if (!assist && !made && r() < 0.5) assist = (actor === pg ? o[1]?.pid : pg) ?? null;
    let type: string;
    if (h.how === 'orb' && h.pid === actor && gap <= 3.5 && rim) type = 'putback';
    else if (fb) type = 'fb';
    else if (rim) type = big(actor) ? (assist && !big(assist) ? ((this.o.season ?? 2000) < 1995 ? (r() < 0.35 ? 'roll' : r() < 0.6 ? 'post' : 'cut') : r() < 0.75 ? 'roll' : 'cut') : r() < 0.6 ? 'post' : 'drive') : assist ? (r() < 0.55 ? 'cut' : 'drive') : (r() < 0.5 ? 'drive' : 'pnrDrive');
    else if (three) type = assist ? (!big(actor) && r() < 0.4 ? 'offscreen' : 'kick') : (r() < 0.6 ? 'pullup' : 'pnrPull');
    else type = big(actor) ? (assist ? 'pop' : 'post') : assist ? (r() < 0.6 ? 'offscreen' : 'kick') : (r() < 0.5 ? 'pnrPull' : 'pullup');
    // late in the shot clock there is no time for a set play
    const sc0 = items[k].scb - (items[k].g1 - items[k].sc0);
    if (sc0 <= 2.5 && type !== 'putback' && type !== 'fb' && gap > 8) type = rim ? 'drive' : 'pullup';
    // the engine tells how the play was run (by the players' roles); older logs: stars get the floor cleared for them
    const starA = actor ? this.starOf(actor) : 0;
    if (e.pl && (e.pl !== 'fb' || fb) && (e.pl !== 'putback' || type === 'putback')) type = e.pl;
    else if (!e.pl && !assist && !fb && ['drive', 'pullup', 'pnrDrive', 'pnrPull'].includes(type) && gap > 7 && r() < (starA === 2 ? 0.7 : starA === 1 ? 0.45 : 0.1)) type = 'iso';
    if (type === 'fb' && !fb) type = rim ? 'drive' : 'pullup';
    // the player's role shows in how he scores: shooters come off screens, slashers attack, post scorers back down
    type = this.byRole(type, actor, assist, { rim, three, r, big: big(actor) });
    // a real double team (the engine's): the star is trapped and the ball comes out to this man
    if (kk && type !== 'putback' && type !== 'fb') type = big(kk) ? 'double' : 'blitz';
    if (sc0 <= 2.5 && gap > 8 && !['putback', 'fb', 'post', 'roll', 'cut'].includes(type)) type = rim ? (big(actor) ? 'post' : 'drive') : (big(actor) ? 'pop' : 'pullup');
    // a role player does not run the offence: his "unassisted" jumper comes off a pass from the man who does (a catch, a
    // dribble, the shot), his drive is an attack on a closeout – the creating is done by the better players
    if (actor && !assist && !fb && gap > 6 && (this.o.looks?.[actor]?.ovr ?? 75) < 79 && !big(actor)) {
      const best = o.filter(p => p.pid !== actor).sort((p, q) => this.usage(q.pid) - this.usage(p.pid))[0];
      if (best && this.usage(best.pid) > this.usage(actor) * 1.8 && r() < 0.65) {
        if (type === 'pullup' || type === 'pnrPull' || type === 'iso') { type = three ? 'kick' : 'kickdrive'; assist = best.pid; }
        else if (type === 'drive' || type === 'pnrDrive') { type = 'kickdrive'; assist = best.pid; }
      }
    }
    // the stars get their isolations: the floor cleared, his man in front of him, the whole bag of moves
    if ((type === 'pullup' || type === 'drive') && !assist && !fb && gap > 6 && actor && this.starOf(actor) > 0 && !big(actor) && r() < (type === 'pullup' ? 0.5 : 0.35)) type = 'iso';
    // winning time: the star wants it – his own shot, one on one, the others in the corners
    let clutchCall = false;
    { const ev = items[k].e, mg = Math.abs((ev.hs ?? 0) - (ev.as ?? 0)), win = (ev.p >= 4 && ev.c < 300 && mg <= 10) || ev.p > 4;
      if (win && actor && !assist && !fb && type !== 'putback' && !big(actor) && this.starOf(actor) > 0 && ['pullup', 'drive', 'pnrDrive', 'pnrPull'].includes(type) && r() < 0.75) type = 'iso';
      clutchCall = win && !!actor && ev.c <= 35 && mg <= 3 && type !== 'putback' && this.starOf(actor) > 0; }
    // a big man without a handle does not run the pick and roll as the ball handler: he scores it from the post
    if ((type === 'pnrDrive' || type === 'pnrPull' || type === 'iso') && big(actor) && !(this.sk(actor, 'handle') >= 0.7 && this.zOf(actor, 'ast') >= 0.9)) type = three ? 'pullup' : 'post';   // a big runs the pick and roll as the handler only if he is a real playmaker
    // the shot itself, as the play-by-play describes it
    const sk = e.sk ?? (rim ? 'layup' : three ? 'three' : 'jumper');
    const motion = type === 'putback' ? (sk === 'dunk' ? 'dunk' : 'tip') : sk === 'dunk' ? 'dunk' : sk === 'layup' || sk === 'putback' ? 'layup' : sk === 'floater' ? 'floater' : sk === 'hook' ? 'hook' : sk === 'fadeaway' || sk === 'turnaround' ? 'fade' : sk === 'stepback' ? 'stepback' : 'jumper';
    const dist0 = hyp(S.x - B.x, S.d - B.d);
    const FL: Record<string, number> = { dunk: 0.14, tip: 0.35, layup: 0.45, floater: 0.86, hook: 0.74 };
    const fl = Math.min(L * 0.45, FL[motion] ?? shotTime(dist0));
    const release = L - fl;
    if (clutchCall && actor) add(Math.max(0, release - 2.4), () => this.call(off, `${this.o.names[actor]} – the game in his hands`));
    // an athletic finisher rolling or cutting to the rim with a passer finding him: the lob, finished in the air
    const athA = actor ? this.looksOf(actor).ath ?? 0.5 : 0.5;
    const oop = motion === 'dunk' && made && (type === 'roll' || type === 'cut' || type === 'highpost') && !!assist && r() < 0.2 + 0.75 * athA * this.sk(actor, 'finish') * 1.4;
    const postMan = o.filter(p => p.pid !== actor && this.inside(p.pid)).sort((p, q) => this.posN(q.pid) - this.posN(p.pid))[0]?.pid ?? null;
    if (type === 'double' && !(assist && this.inside(assist)) && !postMan) type = rim ? 'cut' : 'kick';
    if (type === 'blitz' && !assist) type = rim ? 'kickdrive' : 'kick';
    let creator = type === 'double' ? (assist && this.inside(assist) ? assist : postMan) : ['roll', 'pop', 'kick', 'kickdrive', 'cut', 'offscreen', 'blitz', 'highpost', 'dho'].includes(type) ? (assist ?? pg) : actor;
    if (kk && (type === 'double' || type === 'blitz')) creator = kk;
    const screener = o.filter(p => p.pid !== actor && p.pid !== creator).sort((p, q) => this.posN(q.pid) - this.posN(p.pid))[0]?.pid ?? null;
    const DUR: Record<string, number> = { highpost: 2.5, dho: 2.4, iso: 4.0, putback: 0.35, fb: 0, roll: 3.5, pop: 3.3, pnrDrive: 3.5, pnrPull: 3.5, drive: 3.3, pullup: 3.0, post: 4.3, kick: 2.1, offscreen: 2.7, cut: 1.6 };
    let finDur = type === 'double' ? (rim ? 3.7 : 3.0) : type === 'blitz' ? (rim ? 4.0 : 3.4) : type === 'kickdrive' ? 3.2 : DUR[type] ?? 2;
    if (type === 'fb') {
      const hpid = h.pid && this.players.has(h.pid) ? h.pid : this.ball.holder;
      const hp = this.P(hpid);
      finDur = Math.max(1.2, (hp ? Math.abs(B.x - hp.x) : 50) / SPRINT + 0.5);
    }
    const needBall = type === 'putback' || type === 'fb' ? null : creator === actor && ['post', 'kick', 'offscreen', 'cut', 'highpost', 'dho'].includes(type) ? null : creator;
    const P = this.possession(k, release, finDur, needBall, add, r, { fb: type === 'fb', shot: { pid: actor, at: release } });
    const c = P.sc, T = (x: number) => P.tD + x * c;
    add(0, () => { this.finalAt = items[k].a + P.tD; this.act = new Set(); });
    add(P.tD, () => { this.act = new Set([actor, creator, screener].filter(Boolean) as string[]); });
    // catch and shoot: the pass comes just before the shot – an open man does not stand there waiting
    const CT = (x: number) => (rim ? T(x) : Math.max(T(x), release - 0.9));
    if (actor && md && type !== 'roll' && type !== 'pop') add(0, () => this.assign(actor, md));
    const A = () => this.P(actor);
    const DA = () => this.P(md) ?? this.defOf(actor);
    // the name as it is written (McDaniels, Gilgeous-Alexander); only an all-caps one is title-cased
    const name = (p: string | null) => lastOf(this.o.names[p ?? ''] ?? '');   // (as he writes it: LeVert, McGrady, O'Neal)
    const cap = (txt: string) => { if (!/heave/.test(e.txt)) add(P.tD, () => this.call(off, txt)); };
    if (type !== 'fb' && type !== 'putback' && type !== 'drive') add(P.tD, () => this.respace(off, [actor, creator, screener], JOG, r));
    // ---- the final action
    switch (type) {
      case 'roll': case 'pop': {
        cap(`Pick and ${type}: ${name(creator)} & ${name(actor)}`);
        // the pick is set on the side of the floor where the screener will finish (rim or his pop spot)
        const slot = this.spot(off, S.d < 25 ? 'ls' : 'rs');
        add(T(0), () => { const hnd = this.P(creator), a = A(); if (hnd) this.go(hnd, slot.x, slot.d, RUN / c); if (a) this.go(a, slot.x + s * 2, slot.d + (slot.d < 25 ? 2.5 : -2.5), RUN / c); });
        const come = () => {
          const hnd = this.P(creator), dh = this.defOf(creator), a = A();
          if (hnd) this.go(hnd, B.x - s * 15, 25 + (hnd.d < 25 ? 5 : -5), RUN / c);
          if (dh && hnd) dh.beh = { k: 'follow', pid: hnd.pid, dx: -s * 2.6, dd: hnd.d < 25 ? -1 : 1 };
          // a big, strong screener knocks the guard's defender off his path
          if (dh && a && this.strong(actor)) { dh.stun = 0.4; this.setPose(dh, 'stumble', 0.32); if (r() < 0.35) this.sayAt(actor, 'BIG SCREEN', '#9fd3ff', 0.9); }
          // the big's coverage: show (hedge) on the ball in the older game, drop to the paint in the modern one
          const da = this.defOf(actor);
          if (da && a && hnd && this.scheme !== 'switch') {
            const cv = this.cover(da.pid, def);
            if (cv === 'hedge') { this.go(da, hnd.x - s * 1.5, hnd.d, SPRINT / c); this.setPose(da, 'stance', 0.5); }
            else if (cv === 'level') { this.go(da, hnd.x + s * 2.5, hnd.d + (hnd.d < 25 ? 2 : -2), RUN / c); this.setPose(da, 'stance', 0.4); }
            else this.go(da, B.x - s * 9, 25 + (hnd.d - 25) * 0.3, RUN / c);
          }
        };
        add(T(0.3), () => this.pick(actor, creator, () => ({ x: B.x - s * 15, d: 25 + (slot.d < 25 ? 5 : -5) }), 0.75 * c, 1.35 * c, come, () => {
          const a = A(); this.go(a, S.x, S.d, (type === 'roll' ? RUN : JOG) / c);
          const da = DA(), dh = this.defOf(creator);
          if ((md && dh && md === dh.pid) || this.scheme === 'switch') { // switch on the screen
            if (md && dh && md === dh.pid) { this.assign(actor!, md); if (a) dh.beh = { k: 'mark', pid: a.pid, dist: 2 }; this.sayAt(md, 'SWITCH', '#9fd3ff', 1.0); }
            else this.switchOn(creator, actor);
          } else if (da && a) da.beh = { k: 'follow', pid: a.pid, dx: -s * 2.5, dd: 0.8 };
        }));
        // the weak-side defender tags the roller, then sprints back to his man
        if (type === 'roll') {
          add(T(2.3), () => { const a = A(); if (!a) return; const tg = this.ord(def).filter(p => p !== DA() && p !== this.defOf(creator)).sort((p, q) => hyp(p.x - a.x, p.d - a.d) - hyp(q.x - a.x, q.d - a.d))[0]; if (tg) { this.tagger = tg.pid; tg.beh = { k: 'mark', pid: a.pid, dist: 1.8 }; } });
          add(T(2.95), () => { const tg = this.P(this.tagger); this.tagger = null; if (tg) { const man = [...this.match].find(([, d]) => d === tg.pid)?.[0]; if (man) tg.beh = { k: 'guard', man, tight: 0 }; } });
        }
        if (!oop) add(T(type === 'roll' ? 2.75 : 2.55), () => this.pass(actor, type === 'roll'));
        break;
      }
      case 'pnrDrive': case 'pnrPull': {
        cap(`${name(actor)} off the pick${screener ? ' from ' + name(screener) : ''}`);
        // the ball handler takes it out top (an offensive rebound in the paint is no place for a pick) and the big comes up
        let slot0: { x: number; d: number } | null = null;
        add(T(0), () => { const a = A(); if (!a) return; slot0 = this.faceUp(a, B, 23); this.go(a, slot0.x, slot0.d, RUN / c); const x = this.P(screener); if (x) this.go(x, slot0.x + s * 2, slot0.d + (slot0.d < 25 ? 2.5 : -2.5), RUN / c); });
        add(T(0.3), () => this.pick(screener, actor, () => S, 0.8 * c, 1.45 * c, () => {
          const a = A(); if (!a) return;
          this.go(a, S.x, S.d, (type === 'pnrDrive' ? SPRINT : RUN) / c);
          if (this.scheme === 'switch') { this.switchOn(actor, screener); return; }
          const da = DA(); if (da) da.beh = { k: 'follow', pid: a.pid, dx: -s * 2.4, dd: a.d < 25 ? -1 : 1 };
          const dx = this.defOf(screener);
          const cv = this.cover(dx?.pid, def);
          if (dx) { if (cv === 'hedge') { this.go(dx, a.x + s * 2, a.d, SPRINT / c); dx.next = undefined; } else if (cv === 'level') this.go(dx, a.x + s * 4, a.d + (a.d < 25 ? 2 : -2), RUN / c); else this.go(dx, B.x - s * 9, 25, RUN / c); }
        }, () => { const x = this.P(screener); if (!x) return; const deep = type === 'pnrPull'; this.go(x, B.x - s * (deep ? 6 : 14), deep ? 25 + (S.d < 25 ? 7 : -7) : 25 + (S.d < x.d ? 9 : -9), RUN / c); }));   // he rolls to the other side of the lane, out of the way
        // the hedging (or level) big recovers to his man
        add(T(2.4), () => { const dx = this.defOf(screener); if (dx && screener && this.scheme !== 'switch' && this.cover(dx.pid, def) !== 'drop') dx.beh = { k: 'guard', man: screener, tight: 0 }; });
        if (type === 'pnrDrive') add(T(2.85), () => this.helpSide(off, actor, helper));
        else this.hardStop(add, release, A, DA, S, B, s);   // off the pick into the pull-up
        break;
      }
      case 'drive': {
        cap(`${name(actor)} attacks the basket`);
        this.clearOut(add, T(0), off, actor, r);
        // he faces up his man on the perimeter, shakes him (a jab, a crossover) and goes downhill
        add(T(0), () => { const a = A(); if (!a) return; const q = this.faceUp(a, B, 22); this.go(a, q.x, q.d, RUN / c); const da = DA(); if (da && actor) da.beh = { k: 'guard', man: actor, tight: 1.6 }; });
        this.sizeUp(add, T, A, B, s, 0.75, r, DA);
        add(T(1.75), () => {
          const a = A(); if (!a) return;
          this.go(a, S.x, S.d, SPRINT / c); a.xover = 0.28; a.hand = -(a.hand ?? 1);
          const da = DA(); if (da) da.beh = { k: 'follow', pid: a.pid, dx: -s * 2, dd: a.d < 25 ? -1.2 : 1.2 };
          this.sayAt(actor, 'ATTACKS', '#ffd34d', 0.8);
        });
        add(T(2.35), () => this.helpSide(off, actor, helper));
        break;
      }
      case 'iso': {
        const dm = md ?? this.defOf(actor)?.pid ?? null;
        const ha = actor ? this.looksOf(actor).ht : 79, hd = dm ? this.looksOf(dm).ht : 79;
        cap(`ISO: ${name(actor)}${dm ? ' vs ' + name(dm) : ''}${Math.abs(ha - hd) >= 5 ? ' – mismatch!' : ''}`);
        this.clearOut(add, T(0), off, actor, r);
        // set up 22+ feet out on the side of the shot, then work his man
        const dS = hyp(S.x - B.x, S.d - B.d);
        let ux = (S.x - B.x) / (dS || 1), ud = (S.d - B.d) / (dS || 1);
        if (dS < 4) { ux = -s; ud = (S.d - 25) / 12; const l = hyp(ux, ud); ux /= l; ud /= l; }
        const R0 = Math.max(21, dS + 3), ix = B.x + ux * R0, id = Math.max(4, Math.min(46, B.d + ud * R0));
        add(T(0), () => { this.go(A(), ix, id, JOG / c); const da = DA(); if (da && actor) da.beh = { k: 'guard', man: actor, tight: 1.5 }; });
        const xo = () => { const a = A(); if (a) { a.xover = 0.28; a.hand = -(a.hand ?? 1); } };
        add(T(0.95), () => this.go(A(), ix - ux * 1.4, id - ud * 1.4, WALK * 1.4)); // jab step
        add(T(1.25), () => { this.go(A(), ix, id, WALK); xo(); });
        add(T(1.7), () => { this.go(A(), ix, id + (id < 25 ? 2 : -2), WALK); xo(); });
        add(T(2.15), () => { this.go(A(), ix, id, WALK); xo(); }); // hesitation
        add(T(2.55), () => { this.go(A(), ix - ux * 0.8, id + (id < 25 ? -1.2 : 1.2), WALK * 1.3); xo(); this.setPose(DA(), 'stance', 0.4); }); // between the legs
        add(T(2.95), () => {
          const a = A(); if (!a) return;
          // he goes: to the rim, or a hard drive and a stop on a dime for the jumper
          const tgt = rim ? S : { x: S.x + (B.x - S.x) / (hyp(B.x - S.x, B.d - S.d) || 1) * 1.5, d: S.d + (B.d - S.d) / (hyp(B.x - S.x, B.d - S.d) || 1) * 1.5 };
          this.go(a, tgt.x, tgt.d, SPRINT); a.xover = 0.28; a.hand = -(a.hand ?? 1);
          const da = DA(); if (da) da.beh = { k: 'follow', pid: a.pid, dx: -s * 2, dd: a.d < 25 ? -1 : 1 };
        });
        if (!rim) this.hardStop(add, release, A, DA, S, B, s);
        if (rim) add(T(3.4), () => this.helpSide(off, actor, helper));
        break;
      }
      case 'pullup': {
        cap(three ? `${name(actor)} pulls up from deep` : `${name(actor)} creates his own shot`);
        // he squares up his man away from the spot, beats him off the bounce and stops dead for the jumper:
        // the defender's momentum carries him by (a three: he dances side to side and rises from the arc)
        const dS = hyp(S.x - B.x, S.d - B.d) || 1, ux = (S.x - B.x) / dS, ud = (S.d - B.d) / dS, sg = r() < 0.5 ? 1 : -1;
        const out = three ? 5 : 8, lat = three ? 6 : 4;
        const q0 = { x: S.x + ux * out - ud * lat * sg, d: Math.max(3, Math.min(47, S.d + ud * out + ux * lat * sg)) };
        add(T(0), () => { const a = A(); if (a) this.go(a, q0.x, q0.d, RUN / c); const da = DA(); if (da && actor) da.beh = { k: 'guard', man: actor, tight: 1.4 }; });
        this.sizeUp(add, T, A, B, s, 0.8, r, DA);
        this.clearOut(add, T(0.35), off, actor, r);   // the floor is his: they clear the side
        add(T(1.8), () => {
          const a = A(); if (!a) return;
          const tgt = three ? S : { x: S.x - ux * 1.5, d: S.d - ud * 1.5 };
          this.go(a, tgt.x, tgt.d, (three ? RUN : SPRINT) / c); a.xover = 0.28; a.hand = -(a.hand ?? 1);
          const da = DA(); if (da) da.beh = { k: 'follow', pid: a.pid, dx: -s * 1.8, dd: a.d < 25 ? -1 : 1 };
        });
        this.hardStop(add, release, A, DA, S, B, s);
        break;
      }
      case 'post': {
        cap(`${name(actor)} posts up`);
        const blk = S.d < 25 ? 'lb' : 'rb';
        const Bk = this.basket(off), sd = hyp(S.x - Bk.x, S.d - Bk.d);
        // a post-up for a jumper starts where the jumper comes from (the elbow, the short corner) – back to the basket a
        // step inside his spot, then the turnaround; only a shot at the rim starts down on the block
        // he catches it a few feet further out than where he finishes and backs his man down to it
        const back0 = sd > 11 ? 4.5 : 0;
        const pq = sd > 11 ? { x: S.x - (Bk.x - S.x) / sd * back0, d: S.d - (Bk.d - S.d) / sd * back0 } : null;
        add(T(0), () => { const q = pq ?? this.spot(off, blk); this.go(A(), q.x, q.d, RUN / c); const da = DA(); if (da && actor) da.beh = { k: 'guard', man: actor, tight: 1 }; });
        const catchAt = () => pq ?? this.spot(off, blk);
        const there = () => { const a = A(), q = catchAt(); return !!a && hyp(a.x - q.x, a.d - q.d) < 7; };
        add(T(0.65), () => { const a = A(); if (a && there()) { this.setPose(a, 'protect', 0.5); a.face = -s; this.sayAt(actor, 'SEALS HIM', '#9fd3ff', 0.8); } });
        // the entry pass goes in once he has his position (not while he is still running up the floor)
        for (const t of [0.9, 1.35, 1.8]) add(T(t), () => { if (this.ball.holder !== actor && !(this.ball.fly && this.ball.fly.to === actor) && (there() || t === 1.8)) this.pass(actor); });
        add(T(1.3), () => { if (there()) { this.postPid = actor; this.call(off, `${name(actor)} backs down ${name(DA()?.pid ?? null)}`); } });
        // three dribbles, three shoulders: he gains ground to the spot of his move
        const steps = 3, tgt = sd > 11 ? S : { x: S.x - s * 0.5, d: S.d };
        for (let i = 0; i < steps; i++) add(T(1.35 + i * 0.55), () => {
          const a = A(); if (!a) return;
          const f = (i + 1) / steps, q = catchAt(), gx = q.x + (tgt.x - q.x) * f * 0.7, gd = q.d + (tgt.d - q.d) * f * 0.7;
          const far = hyp(a.x - gx, a.d - gd);
          if (far > 4) { this.go(a, gx, gd, RUN / c); return; }      // not there yet: he gets to the block first
          if (this.ball.holder === actor) this.postPid = actor;
          this.go(a, gx, gd, Math.max(WALK * 0.75, far / 0.55)); a.face = -s;
          const da = DA(); if (da) { da.stun = 0.18; this.setPose(da, 'stance', 0.3); }
        });
        // his shoulder is in the man's chest until the move itself: the last bump, then he turns
        add(Math.max(T(3.05), release - 0.95), () => { const a = A(); if (!a) return; this.go(a, S.x, S.d, Math.max(WALK, hyp(a.x - S.x, a.d - S.d) / 0.45)); if (this.ball.holder === actor) { const da = DA(); if (da) { da.stun = 0.15; this.setPose(da, 'stance', 0.3); } } });
        add(Math.max(T(3.1), release - 0.5), () => { this.postPid = null; });
        break;
      }
      case 'blitz': {
        // the star comes off the pick and both defenders jump him; he gets it to the roller on the short roll,
        // the roller finds the open man whose defender had to rotate
        const rollMan = o.filter(p => p.pid !== actor && p.pid !== creator).sort((p, q) => this.posN(q.pid) - this.posN(p.pid))[0]?.pid ?? null;
        const slot = this.spot(off, S.d < 25 ? 'rs' : 'ls');
        const outSpot = rim ? this.spot(off, S.d < 25 ? 'lw' : 'rw') : S;
        cap(`${name(creator)} off the pick${rollMan ? ' from ' + name(rollMan) : ''}`);
        add(T(0), () => { const h = this.P(creator), rm = this.P(rollMan); if (h) this.go(h, slot.x, slot.d, RUN / c); if (rm) this.go(rm, slot.x + s * 2, slot.d + (slot.d < 25 ? 2.5 : -2.5), RUN / c); this.go(A(), outSpot.x, outSpot.d, JOG / c); });
        add(T(0.3), () => this.pick(rollMan, creator, () => ({ x: B.x - s * 15, d: 25 }), 0.6 * c, 0.95 * c, () => {
          const h = this.P(creator); if (!h) return;
          const d1 = this.defOf(creator), d2 = this.defOf(rollMan);
          if (d1) d1.beh = { k: 'mark', pid: h.pid, dist: 1.4 }; if (d2) { d2.beh = { k: 'mark', pid: h.pid, dist: 1.6 }; this.sayAt(d2.pid, 'BLITZ', '#9fd3ff', 1.1); }
          this.go(h, h.x - s * 2.5, h.d, WALK); this.call(def, `${this.abbr(def)} blitz ${name(creator)}`);
        }, () => { const rm = this.P(rollMan); if (rm) this.go(rm, B.x - s * 13, 25 + (rm.d - 25) * 0.3, RUN / c); }, 0.3));
        add(T(1.75), () => { if (rollMan) this.pass(rollMan); });
        // the defender of the shooter has to step up on the roller – and leaves his man
        add(T(1.95), () => { const da = DA(), rm = this.P(rollMan); if (da && rm) { da.beh = { k: 'mark', pid: rm.pid, dist: 2.5 }; } });
        add(CT(2.45), () => { this.pass(actor); this.call(off, `4-on-3: ${name(rollMan)} finds ${name(actor)}`); });
        add(CT(2.45) + 0.2, () => { const da = DA(), a = A(); if (da && a) { da.beh = { k: 'mark', pid: a.pid, dist: rim ? 3 : 2.4 }; } const d1 = this.defOf(creator); if (d1 && creator) d1.beh = { k: 'guard', man: creator, tight: 0 }; });
        if (rim) {
          this.keepAt(add, CT(2.45) - 0.1, actor, abs(T(2.95) + 0.25 * c));
          add(T(2.95), () => this.shotFake(actor, 0.25 * c));
          add(T(3.2), () => { const a = A(); if (!a) return; a.beh = { k: 'arrive', x: S.x, d: S.d, at: abs(release - 0.4) }; const da = DA(); if (da) da.beh = { k: 'follow', pid: a.pid, dx: -s * 2.2, dd: a.d < 25 ? -1 : 1 }; this.call(off, `${name(actor)} attacks the closeout`); });
          add(T(3.5), () => this.helpSide(off, actor, helper));
        }
        break;
      }
      case 'double': {
        // the big posts up, the shooter's man leaves him to double – the big kicks it out to the open man
        const sideL = S.d < 25;
        const outSpot = rim ? this.spot(off, sideL ? 'lw' : 'rw') : S;
        cap(`${name(creator)} posts up`);
        add(T(0), () => {
          const q = this.spot(off, sideL ? 'lb' : 'rb'); const b = this.P(creator); if (b) this.go(b, q.x, q.d, RUN / c);
          const db = this.defOf(creator); if (db && creator) db.beh = { k: 'guard', man: creator, tight: 1.5 };
          this.go(A(), outSpot.x, outSpot.d, JOG / c);
        });
        add(T(0.8), () => this.pass(creator, true));
        add(T(1.3), () => { const b = this.P(creator); if (b) { this.go(b, b.x + s * 1.5, b.d + (25 - b.d) * 0.1, WALK); b.face = -s; } });
        add(T(1.6), () => {
          const da = DA(), b = this.P(creator); if (!da || !b) return;
          da.beh = { k: 'mark', pid: b.pid, dist: 1.3 };
          const db = this.defOf(creator); if (db) db.beh = { k: 'mark', pid: b.pid, dist: 1.1 };   // both on him: a real trap
          this.setPose(b, 'gather', 0.5);                                                          // ball up, protecting it
          this.sayAt(da.pid, 'DOUBLE TEAM', '#9fd3ff', 1.2); this.label2 = { pid: da.pid, t: 1.6 }; this.label = { pid: b.pid, t: 1.4 };
          this.call(off, `Double team on ${name(creator)}!`);
        });
        add(CT(2.3), () => { const b = this.P(creator); if (b) b.face = Math.sign((A()?.x ?? b.x) - b.x) || b.face; this.pass(actor); this.call(off, `${name(creator)} kicks it out to ${name(actor)} – open!`); });
        add(CT(2.3) + 0.2, () => { const da = DA(), a = A(); if (da && a) { da.beh = { k: 'mark', pid: a.pid, dist: rim ? 3 : 2.4 }; da.spd = SPRINT; } });
        if (rim) {
          // the closeout comes flying – a shot fake and he drives right past it
          this.keepAt(add, CT(2.3) - 0.1, actor, abs(T(2.75) + 0.25 * c));
          add(T(2.75), () => this.shotFake(actor, 0.25 * c));
          add(T(3.0), () => { const a = A(); if (!a) return; a.beh = { k: 'arrive', x: S.x, d: S.d, at: abs(release - 0.4) }; const da = DA(); if (da) da.beh = { k: 'follow', pid: a.pid, dx: -s * 2.2, dd: a.d < 25 ? -1 : 1 }; this.call(off, `${name(actor)} attacks the closeout`); });
          add(T(3.3), () => this.helpSide(off, actor, helper));
        }
        break;
      }
      case 'kickdrive': {
        // drive, draw the help, kick it out – and the shooter attacks the closeout all the way to the rim
        const sideL = S.d < 25, outSpot = this.spot(off, sideL ? 'lw' : 'rw');
        cap(`${name(creator)} drives and kicks to ${name(actor)}`);
        add(T(0), () => this.go(A(), outSpot.x, outSpot.d, JOG / c));
        add(T(0.25), () => { const hnd = this.P(creator); if (hnd) this.go(hnd, B.x - s * 8, 25 + (r() - 0.5) * 8, SPRINT / c); });
        add(T(0.6), () => { const da = DA(), a = A(), h = this.P(creator); if (da && a && h) this.go(da, (a.x + h.x) / 2, (a.d + h.d) / 2, RUN / c); });
        add(T(1.3), () => this.pass(actor));
        add(T(1.45), () => { const da = DA(), a = A(); if (da && a) { da.beh = { k: 'mark', pid: a.pid, dist: 2.5 }; } });
        this.keepAt(add, T(1.3) - 0.1, actor, abs(T(2.0)));
        add(T(1.75), () => this.shotFake(actor, 0.25 * c));
        add(T(2.0), () => { const a = A(); if (!a) return; a.beh = { k: 'arrive', x: S.x, d: S.d, at: abs(release - 0.4) }; const da = DA(); if (da) da.beh = { k: 'follow', pid: a.pid, dx: -s * 2.2, dd: a.d < 25 ? -1 : 1 }; this.call(off, `${name(actor)} attacks the closeout`); });
        add(T(2.4), () => this.helpSide(off, actor, helper));
        break;
      }
      case 'kick': {
        cap(`${name(creator)} drives and kicks to ${name(actor)}`);
        add(T(0), () => this.go(A(), S.x, S.d, JOG / c));
        // he gets into the paint before he kicks it out (said again in case the set was still moving him)
        const dIn = 25 + (r() - 0.5) * 8;
        for (const t of [0.25, 0.7]) add(T(t), () => { const hnd = this.P(creator); if (hnd && this.ball.holder === creator) { this.go(hnd, B.x - s * 8, dIn, SPRINT / c); if (t === 0.25) this.sayAt(creator, 'DRIVES', '#ffd34d', 0.7); } });
        add(T(0.6), () => { const da = DA(), a = A(); if (da && a) this.go(da, (a.x + B.x) / 2, (a.d + 25) / 2, RUN / c); const hd = this.defOf(creator); const hnd = this.P(creator); if (hd && hnd) hd.beh = { k: 'follow', pid: hnd.pid, dx: -s * 1.8, dd: hnd.d < 25 ? -1 : 1 }; });
        // a scorer does not always fire on the catch: he attacks the closeout – a hard dribble or two by the flying
        // defender and he pulls up (a three: one dribble to the side and up)
        const attack = !rim && actor && this.sk(actor, 'handle') > 0.5 && r() < (three ? 0.25 : 0.45) && release - CT(1.3) > 0.4;
        add(attack ? Math.min(CT(1.3), release - 1.6) : CT(1.3), () => this.pass(actor));
        if (attack) {
          const dS = hyp(S.x - B.x, S.d - B.d) || 1, ux = (S.x - B.x) / dS, ud = (S.d - B.d) / dS, sg = S.d < 25 ? 1 : -1;
          const c0 = three ? { x: S.x - ud * 4 * sg, d: S.d + ux * 4 * sg } : { x: S.x + ux * 7, d: S.d + ud * 7 };
          add(T(0), () => this.go(A(), c0.x, c0.d, RUN / c));
          add(Math.max(0, release - 1.45), () => { const da = DA(), a = A(); if (da && a) { this.go(da, a.x + (B.x - a.x) * 0.12, a.d + (B.d - a.d) * 0.12, SPRINT); this.setPose(da, 'contest', 0.4); } });   // the closeout flies at him
          add(Math.max(0, release - 1.1), () => { const a = A(); if (!a || this.ball.holder !== actor) return; this.go(a, S.x, S.d, three ? RUN : SPRINT); a.xover = 0.28; a.hand = -(a.hand ?? 1); this.sayAt(actor, three ? 'SIDE-STEP' : 'ATTACKS THE CLOSEOUT', '#ffd34d', 0.9); const da = DA(); if (da) { da.stun = 0.35; this.setPose(da, 'stumble', 0.3); } });
          this.hardStop(add, release, A, DA, S, B, s);
        } else add(CT(1.3) + 0.05, () => { const da = DA(); if (da && actor) da.beh = { k: 'mark', pid: actor, dist: 3 }; });
        break;
      }
      case 'offscreen': {
        cap(`${name(actor)} comes off a screen`);
        add(T(0), () => { this.go(A(), B.x - s * 4, S.d < 25 ? 12 : 38, RUN / c); const x = this.P(screener); if (x) this.go(x, B.x - s * 10, S.d < 25 ? 16 : 34, JOG / c); });
        add(T(0.55), () => this.pick(screener, actor, () => S, 0.4 * c, 0.9 * c, () => { const a = A(); if (!a) return; this.go(a, S.x, S.d, SPRINT / c); const da = DA(); if (da) da.beh = { k: 'follow', pid: a.pid, dx: -s * 1.2, dd: S.d < 25 ? 2.5 : -2.5 }; }));
        add(CT(2.0), () => this.pass(actor));
        break;
      }
      case 'highpost': {
        // the big catches at the elbow, his cutter's man overplays the wing – backdoor, and a bounce pass from the big
        const sideL = S.d < 25, elbow = this.spot(off, sideL ? 'le' : 're'), wing = this.spot(off, sideL ? 'lw' : 'rw');
        cap(`${name(creator)} at the high post – ${name(actor)} goes backdoor`);
        add(T(0), () => { const b = this.P(creator); if (b) this.go(b, elbow.x, elbow.d, RUN / c); this.go(A(), wing.x, wing.d, JOG / c); });
        add(T(0.7), () => this.pass(creator));
        add(T(1.1), () => { const da = DA(); if (da && actor) da.beh = { k: 'guard', man: actor, tight: 2 }; const b = this.P(creator); if (b) b.face = Math.sign((A()?.x ?? b.x) - b.x) || b.face; });
        add(T(1.45), () => { const a = A(); if (!a) return; this.go(a, S.x, S.d, SPRINT / c); const da = DA(); if (da) { da.beh = { k: 'follow', pid: a.pid, dx: -s * 2.4, dd: sideL ? -1.5 : 1.5 }; this.setPose(da, 'stumble', 0.3); } });
        if (!oop) add(T(1.9), () => this.pass(actor, true));
        break;
      }
      case 'dho': {
        // dribble hand-off: the passer takes it at the slot, the shooter runs at him and takes it off his hip,
        // the passer's body is the screen
        const sideL = S.d < 25, slot = this.spot(off, sideL ? 'ls' : 'rs'), wing = this.spot(off, sideL ? 'lw' : 'rw');
        cap(`Hand-off: ${name(creator)} to ${name(actor)}`);
        add(T(0), () => { const b = this.P(creator); if (b) this.go(b, slot.x, slot.d, JOG / c); this.go(A(), wing.x, wing.d, JOG / c); });
        add(T(0.5), () => { if (this.ball.holder !== creator) this.pass(creator); });
        add(T(1.0), () => { const b = this.P(creator), a = A(); if (b && a) this.go(a, b.x + s * 1, b.d + (sideL ? 1.5 : -1.5), RUN / c); });
        add(T(1.55), () => {
          const b = this.P(creator), a = A(); if (!b || !a) return;
          if (this.ball.holder === creator) { if (hyp(b.x - a.x, b.d - a.d) < 3.5) this.give(actor); else this.pass(actor, false, false, true); }   // the hand-off, or a pitch if he has not got there
          this.setPose(b, 'screen', 0.6 * c);
          const da = DA(); if (da) { da.stun = 0.4 * this.lagF(da.pid); da.beh = { k: 'follow', pid: a.pid, dx: -s * 2, dd: sideL ? -1 : 1 }; }
          this.go(a, S.x, S.d, RUN / c);
        });
        break;
      }
      case 'cut': {
        cap(`Backdoor cut: ${name(actor)}`);
        add(T(0), () => { const a = A(); if (a) { const da = DA(); if (da && actor) da.beh = { k: 'guard', man: actor, tight: 1.5 }; } });
        add(T(0.25), () => { const a = A(); if (a) this.go(a, a.x - s * 3, a.d + (a.d < 25 ? 2 : -2), JOG / c); });
        add(T(0.6), () => { const a = A(); if (!a) return; this.go(a, S.x, S.d, SPRINT / c); const da = DA(); if (da) da.beh = { k: 'follow', pid: a.pid, dx: -s * 2, dd: 1 }; });
        if (!oop) add(T(1.05), () => this.pass(actor, true));
        break;
      }
      case 'fb': {
        const hpid = this.ball.holder && this.P(this.ball.holder)?.side === off ? this.ball.holder : (h.pid ?? pg);
        add(T(0), () => {
          const hp = this.P(this.ball.holder) ?? this.P(hpid), a = A();
          if (hp && a && hp !== a) {
            this.go(hp, B.x - s * 20, 25 + (r() - 0.5) * 6, SPRINT);
            this.go(a, B.x - s * 15, a.d < 25 ? 9 : 41, SPRINT * 1.05);
          } else if (a) this.go(a, S.x, S.d, SPRINT);
        });
        add(Math.max(T(0), release - 1.0), () => { const a = A(); if (a) this.go(a, S.x, S.d, SPRINT); });
        for (let t0 = T(0) + 0.1; t0 < release - 0.9; t0 += 0.12) { const tt = t0; add(tt, () => {
          const a = A(), hp = this.P(this.ball.holder); if (!a || !hp || hp === a || hp.side !== off || this.ball.fly || hp.pid === this.inbPid || this.pendPass) return;
          // whoever has it runs with it (the man who took the outlet does not stop where he caught it)
          if ((B.x - hp.tx) * s > 24) this.go(hp, B.x - s * 20, Math.max(8, Math.min(42, hp.d + (25 - hp.d) * 0.35)), SPRINT * 1.05);
          const d = hyp(a.x - hp.x, a.d - hp.d), fl2 = d > 28 ? 0.3 + d / 45 : 0.1 + d / 48;
          // he pushes it as far as he can and hits the man ahead in stride: a long throw only when time runs out
          if (tt + fl2 > release - (d > 34 ? 0.5 : 0.85)) this.pass(actor, false, false, true);
        }); }
        add(Math.max(T(0), release - 0.85), () => { if (this.ball.holder !== actor && !(this.ball.fly && this.ball.fly.to === actor)) this.pass(actor); });
        break;
      }
      case 'putback':
        add(0, () => { const a = A(); if (a) this.go(a, S.x, S.d, RUN); this.call(off, `${name(actor)} goes right back up`); });
        break;
    }
    this.shotKeys(add, k, L, release, fl, actor, md, blocker, made, three, rim, S, off, def, B, s, r, type, motion, oop, assist);
  }

  /** The play that fits who scored: his archetype (and the passer's) over the generic choice, most of the time. */
  private byRole(type: string, actor: string | null, assist: string | null, c: { rim: boolean; three: boolean; r: () => number; big: boolean }) {
    if (!actor || ['putback', 'fb', 'double', 'blitz'].includes(type) || c.r() > 0.7) return type;
    const a = this.archOf(actor), aa = assist ? this.archOf(assist) : '';
    if (assist) {
      // a passing big runs the offence through himself: backdoor cuts off his high-post catch, hand-offs up top
      if (aa === 'playbig' && !c.big) return c.rim ? 'highpost' : 'dho';
      if (aa === 'general' && !c.rim && !c.big && c.r() < 0.4) return 'dho';
      if (c.three) {
        if (a === 'sniper') return c.r() < 0.7 ? 'offscreen' : 'kick';
        if (a === '3d') return 'kick';
        if ((a === 'stretch' || a === 'unicorn') && c.big) return 'pop';
      } else if (c.rim) {
        if (a === 'runner' || a === 'protector' || a === 'glass') return c.big ? (c.r() < 0.7 ? 'roll' : 'cut') : 'cut';
        if (a === 'slasher') return c.r() < 0.6 ? 'kickdrive' : 'cut';
        if (c.big && (aa === 'general' || aa === 'creator')) return 'roll';
      } else {
        if (a === 'sniper') return 'offscreen';
        if ((a === 'stretch' || a === 'unicorn') && c.big) return 'pop';
      }
      return type;
    }
    if (a === 'post' && !c.three) return 'post';
    if (a === 'slasher' && c.rim) return c.r() < 0.5 ? 'drive' : 'pnrDrive';
    if (a === 'creator' || a === 'twoway') return 'iso';
    if (a === 'general') return c.rim ? 'pnrDrive' : c.r() < 0.6 ? 'pnrPull' : 'pullup';
    if (a === 'playbig' && !c.three) return c.r() < 0.5 ? 'post' : 'drive';
    return type;
  }

  /** the defence drops into its 2-3 zone */
  private setZone(def: Side) {
    const d = this.ord(def); // guards first, centre last
    const slots = [0, 1, 2, 3, 4];
    d.forEach((p, i) => { p.beh = { k: 'zone', slot: slots[i] ?? 4, side: def }; p.zslot = slots[i] ?? 4; });
  }
  /** a screen: switching teams swap men (with a call), the others fight through */
  private switchOn(a: string | null, b: string | null) {
    if (!a || !b) return false;
    const da = this.defOf(a), db = this.defOf(b);
    if (!da || !db) return false;
    this.assign(a, db.pid); this.assign(b, da.pid);
    db.beh = { k: 'guard', man: a, tight: 1 }; da.beh = { k: 'guard', man: b, tight: 0.5 };
    this.sayAt(db.pid, 'SWITCH', '#9fd3ff', 1.0);
    return true;
  }

  /** weak-side help: the nearest big rotates to the rim (or the blocker) */
  private helpSide(off: Side, actor: string | null, blocker: string | null) {
    const B = this.basket(off);
    const da = this.defOf(actor);
    const help = this.P(blocker) ?? this.ord(other(off)).filter(p => p !== da).sort((p, q) => hyp(p.x - B.x, p.d - B.d) - hyp(q.x - B.x, q.d - B.d))[0];
    if (help && actor) help.beh = { k: 'mark', pid: actor, dist: 1.6 };
    if (help) this.label2 = { pid: help.pid, t: 1.4 };
    // the rotation behind him: the farthest defender drops to the man the helper left
    if (help && help !== da) {
      const left = [...this.match].find(([, d]) => d === help.pid)?.[0];
      const bp = this.ballPos();
      const rot = this.ord(other(off)).filter(p => p !== help && p !== da).sort((p, q) => hyp(q.x - bp.x, q.d - bp.d) - hyp(p.x - bp.x, p.d - bp.d))[0];
      if (left && rot) { const lm = this.P(left); if (lm) { rot.beh = { k: 'spot' }; this.go(rot, lm.x + (B.x - lm.x) * 0.3, lm.d + (B.d - lm.d) * 0.3, SPRINT); } }
    }
  }
  /** A help stunt: the nearest defender steps toward the driver to show help, then gets back to his own man. */
  private stunt(off: Side, driver: string | null) {
    const d = this.P(driver); if (!d) return;
    const own = this.defOf(driver);
    const h = this.on(other(off)).filter(q => q !== own).sort((a, b) => hyp(a.x - d.x, a.d - d.d) - hyp(b.x - d.x, b.d - d.d))[0];
    if (!h) return;
    const man = [...this.match].find(([, x]) => x === h.pid)?.[0];
    this.go(h, h.x + (d.x - h.x) * 0.4, h.d + (d.d - h.d) * 0.4, SPRINT);
    this.setPose(h, 'stance', 0.5);
    const back = this.v + 0.55;
    this.keys.push({ at: back - (this.tl?.items?.[this.cur]?.a ?? 0), fn: () => { if (man && this.players.has(man)) h.beh = { k: 'guard', man, tight: 0.5 }; } });
  }
  /** isolation: teammates clear to the weak side */
  /** where a slasher squares his man up: on the line from the rim, `dist` out */
  private faceUp(a: PSprite, B: { x: number; d: number }, dist: number) {
    const dx = a.x - B.x, dd = a.d - B.d, l = hyp(dx, dd) || 1;
    const k = Math.max(dist, Math.min(l, dist + 4)) / l;
    return { x: B.x + dx * k, d: Math.max(4, Math.min(46, B.d + dd * k)) };
  }
  /** the size-up: a jab, a hesitation, a crossover – his man is in his stance, waiting */
  private sizeUp(add: Add, T: (x: number) => number, A: () => PSprite | null, B: { x: number; d: number }, s: number, t0: number, r: () => number, D?: () => PSprite | null) {
    // what he has in his bag: an elite handle strings moves together (between the legs, the in-and-out, the hesi),
    // an average one has a jab and a crossover, a poor one just puts his head down and goes
    const a0 = A(), T0 = this.traits(a0?.pid), hnd = T0.hnd;
    const xo = () => { const a = A(); if (a && this.ball.holder === a.pid) { a.xover = 0.28; a.hand = -(a.hand ?? 1); } };
    const toward = (k: number) => { const a = A(); if (!a) return; const dx = B.x - a.x, dd = B.d - a.d, l = hyp(dx, dd) || 1; this.go(a, a.x + dx / l * k, a.d + dd / l * k, WALK * 1.5); };
    const lean = (sg: number) => { const d = D?.(); if (d) { d.tx = d.x; d.td = d.d + sg * 1.1; d.spd = RUN; this.setPose(d, 'stance', 0.35); } };   // he bites the wrong way
    const a = A();
    if (hnd < 0.55) { add(T(t0), () => toward(1.3)); return; }
    add(T(t0), () => toward(1.3));                                                         // the jab
    add(T(t0 + 0.3), () => { toward(-1.1); xo(); });
    const side = r() < 0.5 ? 1 : -1;
    add(T(t0 + 0.65), () => { const a = A(); if (!a) return; this.go(a, a.x, a.d + side * 1.6, WALK); xo(); lean(side); });   // the crossover – his man follows it
    if (hnd >= 0.72) {
      const hesi = r() < 0.5;
      add(T(t0 + 0.95), () => {
        const a = A(); if (!a) return;
        if (hesi) { a.spd = 0; a.tx = a.x; a.td = a.d; this.setPose(D?.() ?? null, 'stand', 0.3); if (T0.ankles || r() < 0.4) this.sayAt(a.pid, 'HESI', '#ffd34d', 0.7); }   // the hesitation: his man stands up
        else { this.go(a, a.x, a.d - side * 1.2, WALK); xo(); lean(-side); if (T0.ankles || r() < 0.4) this.sayAt(a.pid, 'IN-AND-OUT', '#ffd34d', 0.7); }
      });
    }
    void s; void a;
  }
  /** the drive ends in a jumper: he stops dead at his spot, his man slides on by and has to recover */
  private hardStop(add: Add, release: number, A: () => PSprite | null, DA: () => PSprite | null, S: { x: number; d: number }, B: { x: number; d: number }, s: number) {
    add(Math.max(0, release - 0.55), () => {
      const a = A(), da = DA(); if (!a || !da || da.side === a.side) return;
      a.beh = { k: 'arrive', x: S.x, d: S.d, at: this.tl!.items[this.cur].a + release - 0.3 };
      const dx = B.x - S.x, dd = B.d - S.d, l = hyp(dx, dd) || 1;
      if (hyp(da.x - a.x, da.d - a.d) < 6) { this.go(da, S.x + dx / l * 3.2, S.d + dd / l * 3.2 + (da.d - S.d) * 0.3, SPRINT); da.stun = 0.3; this.setPose(da, 'stumble', 0.3); }
      this.sayAt(a.pid, 'PULL-UP', '#ffd34d', 0.8);
    });
    void s;
  }
  postPid: string | null = null;
  private clearOut(add: Add, at: number, off: Side, actor: string | null, r: () => number) {
    add(at, () => {
      const a = this.P(actor); if (!a) return;
      const weak = a.d < 25 ? ['rc', 'rw', 'lc', 'rs'] : ['lc', 'lw', 'rc', 'ls'];
      this.fillSpots(off, this.ord(off).filter(p => p.pid !== actor), [...weak, a.d < 25 ? 'rb' : 'lb'], JOG, r, (p, n) => (n.endsWith('b') === this.inside(p.pid) ? 0 : 15));
    });
  }

  private shotKeys(add: Add, k: number, L: number, release: number, fl: number, actor: string | null, md: string | null, blocker: string | null, made: boolean, three: boolean, rim: boolean, S: { x: number; d: number }, off: Side, def: Side, B: { x: number; d: number }, s: number, r: () => number, type: string, motion = 'jumper', oop = false, passer: string | null = null) {
    const items = this.tl!.items, e = items[k].e;
    const lk = actor ? this.looksOf(actor) : null;
    const ath = lk?.ath ?? 0.5, star = actor ? this.starOf(actor) : 0;
    const name2 = (p: string | null) => lastOf(this.o.names[p ?? ''] ?? '');
    const A = () => this.P(actor);
    const DA = () => this.P(md) ?? this.defOf(actor);
    const next = items[k + 1]?.e;
    const n2 = items[k + 2]?.e;
    const andOne = next?.k === 'foul' && made && !!n2 && (n2.k === 'ft' || n2.k === 'ftm') && n2.s === off;
    // and-one: the man who fouls him is on him as he goes up – a body or an arm across him at the release
    if (andOne && next) {
      const fouler = this.pidOf(next, 'pf');
      if (fouler && fouler !== this.blkPid) {
        add(Math.max(0, release - 0.9), () => { const f = this.P(fouler); if (f && actor) { f.beh = { k: 'mark', pid: actor, dist: 0.9 }; f.spd = SPRINT; f.stun = 0; } });
        add(Math.max(0, release - 0.12), () => { const f = this.P(fouler), a = A(); if (f && a) { this.setPose(f, hyp(f.x - a.x, f.d - a.d) < 3.5 ? 'swipe' : 'contest', 0.5); if (hyp(f.x - a.x, f.d - a.d) < 3) this.jump(f, 1.6, 0.45, 'block'); } });
        add(release + 0.05, () => this.sayAt(fouler, 'FOUL', '#ffd34d', 1.2));   // the whistle on the man who made the contact
      }
    }
    // whatever the play, the shooter gets to his spot in time: the shot comes from where the play-by-play says
    const gatherAt = release - (rim ? 0.4 : 0.32);
    add(0, () => { this.relAt = items[k].a + release; this.relBy = actor; this.relPass = !oop && type !== 'putback' && !(e as any).lob; this.relHold = 1.1; });
    const abs = (t: number) => items[k].a + t;
    // a step-back starts a step closer to the basket and hops back to the spot
    const sb = motion === 'stepback';
    const dS = hyp(B.x - S.x, B.d - S.d) || 1;
    const P0 = sb ? { x: S.x + (B.x - S.x) / dS * 3.2, d: S.d + (B.d - S.d) / dS * 3.2 } : S;
    // an attack on the rim is timed to the take-off, a few steps out (not to a stop under the basket): the driver keeps
    // going and leaves his feet in stride
    const attack = (motion === 'layup' || motion === 'dunk') && type !== 'putback' && type !== 'tip';
    const due = sb ? Math.max(0.3, release - 0.8) : attack ? release - (motion === 'dunk' ? 0.5 : 0.45) : gatherAt;   // a driver: at his take-off spot when he leaves his feet
    const gatherSpot = (a: PSprite) => { const dx = a.x - B.x, dd = a.d - B.d, l = hyp(dx, dd) || 1, r0 = motion === 'dunk' ? 5.5 : 6.5; return l <= r0 ? { x: a.x, d: a.d } : { x: B.x + dx / l * r0, d: Math.max(1, Math.min(49, B.d + dd / l * r0)) }; };   // the take-off spot, a few steps out from the rim
    const P0at = (a: PSprite) => (attack ? gatherSpot(a) : P0);
    const carryOf = (a: PSprite) => { const dx = a.x - B.x, dd = a.d - B.d, l = hyp(dx, dd) || 1; return { x: B.x + dx / l * 3.2, d: Math.max(1, Math.min(49, B.d + dd / l * 3.2)) }; };
    // far away (just got the ball back at the other end): head there right from the start
    // behind schedule at any point (he is still at the other end): he heads for his spot right away
    for (let t0 = 0; t0 < due - 1.9; t0 += 1.2) { const tt = t0; add(tt, () => { const a = A(); if (!a) return; const Q = P0at(a); if (a.beh.k !== 'arrive' && hyp(a.x - Q.x, a.d - Q.d) / (RUN * 0.9) > due - tt - 1.6) a.beh = { k: 'arrive', x: Q.x, d: Q.d, at: abs(due), carry: attack ? carryOf(a) : undefined }; }); }
    for (const lead of type === 'fb' ? [3.2, 1.9, 0.9] : type === 'post' ? [0.6] : (type === 'kickdrive' || type === 'double' || type === 'blitz') && rim ? [0.7] : [1.9, 0.9]) add(Math.max(0, due - lead), () => { const a = A(); if (!a) return; const Q = P0at(a); if (hyp(a.x - Q.x, a.d - Q.d) > (type === 'post' ? 1.6 : 0.5)) a.beh = { k: 'arrive', x: Q.x, d: Q.d, at: abs(due), carry: attack ? carryOf(a) : undefined }; });
    // the move into the shot
    const showOff = (txt: string) => { if (star > 0 || r() < 0.35) this.sayAt(actor, txt, '#ffd34d', 1.0); };
    let dunkStyle = '';
    const T = this.traits(actor), often = star >= 2 ? 0.8 : star ? 0.6 : 0.4;
    // a superstar's handle: a crossover (or two) that leaves his man on the floor before the pull-up
    const handle = this.sk(actor, 'handle');
    const perp0 = (a: PSprite, sideSgn: number, dist: number) => { const dx = a.x - B.x, dd = a.d - B.d, l = hyp(dx, dd) || 1; return { x: a.x - (dd / l) * dist * sideSgn, d: Math.max(1, Math.min(49, a.d + (dx / l) * dist * sideSgn)) }; };
    if (sb) add(Math.max(0, release - 0.78), () => {
      const a = A(); if (!a) return;
      a.beh = { k: 'arrive', x: S.x, d: S.d, at: abs(release - 0.4) }; this.jump(a, T.stepback ? 0.6 : 0.4, 0.3, 'gather');
      if (T.stepback && T.trail) a.ghost = this.v + 0.9;
      showOff('STEP-BACK');
    });
    // the matchup shows: a weak defender gets beaten off the dribble and left behind, a stopper is right there to contest
    const dpid = md ?? this.defOf(actor)?.pid ?? null;
    const dq = this.defQ(dpid), edge = (this.o.looks?.[actor ?? '']?.ovr ?? 75) - (this.o.looks?.[dpid ?? '']?.ovr ?? 75);
    // the engine's verdict (od: his edge over the defence on this shot) decides how it looks; older logs fall back to ratings
    const od = typeof e.od === 'number' ? e.od : null;
    const beaten = od != null ? od > 0.06 : dq < 0.38 || edge >= 12;
    const onIt = od != null ? od < -0.1 : dq > 0.72;
    if (od != null && dpid) add(0, () => { this.lagOv = { pid: dpid, f: beaten ? 1.85 : onIt ? 0.55 : 1, from: this.finalAt, until: items[k].a + release + 0.6 }; });
    // what the defence did on this shot, readable at a glance: a ring under his defender during the play (red beaten,
    // yellow there, green on top of it) and a tag at the release: OPEN / CONTESTED / SMOTHERED
    const verdict: 'beaten' | 'even' | 'on' = beaten ? 'beaten' : onIt ? 'on' : 'even';
    if (actor && type !== 'putback') add(0, () => { this.dRing = { pid: actor, v: verdict, from: items[k].a + release - 1.1, until: items[k].a + release + 0.8, rel: items[k].a + release, rim, dm: dpid }; });
    if (!blocker && type !== 'putback' && motion !== 'dunk') add(Math.max(0, release - 0.05), () => {
      const [t2, c2] = verdict === 'beaten' ? ((e as any).mm && !three ? [rim ? 'TOO MUCH FOR HIM' : 'OVER HIM', '#7dff9a'] : rim ? ['BEAT HIS MAN', '#7dff9a'] : ['OPEN', '#7dff9a']) : verdict === 'on' ? ['SMOTHERED', '#ff8a7a'] : ['CONTESTED', '#ffd34d'];
      const a = A(), nd = a ? Math.min(...this.on(def).filter(q => !(q.pt > 0 && (q.pose === 'fall' || q.pose === 'stumble'))).map(q => hyp(q.x - a.x, q.d - a.d))) : 9;
      this.tag = { pid: actor ?? '', text: t2 === 'OPEN' && (nd < 4.2 || type === 'post') ? 'GOOD LOOK' : t2 === 'SMOTHERED' && nd > 4.5 ? 'CONTESTED' : t2, color: c2, t: 0, dur: 1.1 };
    });
    // nobody over there can guard him, and everybody in the building knows it
    if ((e as any).mm && actor && type !== 'fb') add(Math.max(0, release - 1.9), () => this.sayAt(actor, 'MISMATCH', '#ffb35c', 1.2));
    if (rim && ['drive', 'iso', 'pnrDrive', 'kickdrive'].includes(type) && beaten) add(Math.max(0, release - 1.0), () => {
      const da = DA(); if (!da || da.side === A()?.side) return;
      da.stun = 0.55; this.setPose(da, 'stumble', 0.45);
      if (r() < 0.75) this.sayAt(actor, dq < 0.3 ? 'BLOW-BY' : 'BEATS HIS MAN', '#ffd34d', 1.0);
    });
    const ankleMove = !rim && !blocker && beaten && T.xover && r() < often && (motion === 'stepback' || motion === 'jumper') && ['iso', 'pnrPull', 'pullup', 'drive', 'pnrDrive'].includes(type);
    if (ankleMove && (motion === 'stepback' || motion === 'jumper') && ['iso', 'pnrPull', 'pullup', 'drive', 'pnrDrive'].includes(type)) {
      const drop = T.ankles && (od == null ? edge >= 10 : od > 0.25) && r() < 0.55;
      const t0 = Math.max(0, release - (sb ? 1.35 : 1.15));
      // left, right – and the defender's hips go the wrong way
      add(t0, () => { const a = A(); if (a && this.ball.holder === actor) { a.xover = 0.28; a.hand = -(a.hand ?? 1); if (T.trail && T.ankles) a.ghost = this.v + 1.2; } });
      if (T.double) add(t0 + 0.3, () => { const a = A(); if (a && this.ball.holder === actor) { a.xover = 0.28; a.hand = -(a.hand ?? 1); const p1 = perp0(a, a.d < 25 ? 1 : -1, 1.8); a.beh = { k: 'arrive', x: p1.x, d: p1.d, at: abs(t0 + 0.55) }; } });
      add(t0 + (T.double ? 0.45 : 0.25), () => {
        const da = DA(); if (!da || da.side === A()?.side) return;
        if (drop) { da.stun = 1.2; this.setPose(da, 'fall', 1.0); this.sayAt(actor, 'ANKLES!', '#ffd34d', 1.3); this.cheer = Math.max(this.cheer, 1.5); this.cheerSide = off; }
        else { da.stun = 0.6; this.setPose(da, 'stumble', 0.45); if (T.double || r() < 0.4) this.sayAt(actor, 'CROSSOVER', '#ffd34d', 1.0); }
      });
    }
    // a pull-up is shot off the dribble: he has the ball early, takes a hard dribble or two sideways and rises
    const pullUp = !rim && (motion === 'jumper' || motion === 'stepback' || motion === 'fade') && ['iso', 'pnrPull', 'pullup', 'drive', 'pnrDrive'].includes(type);
    if (pullUp) add(Math.max(0, release - 1.7), () => { const a = A(); if (a && this.ball.holder && this.ball.holder !== actor && !(this.ball.fly && this.ball.fly.to === actor)) this.pass(actor, false, false, true); });
    if (pullUp && !ankleMove && motion !== 'stepback' && type !== 'pullup' && type !== 'iso') {
      const side0 = r() < 0.5 ? 1 : -1;
      add(Math.max(0, release - 1.25), () => { const a = A(); if (!a || this.ball.holder !== actor) return; const dx = S.x - B.x, dd = S.d - B.d, l = hyp(dx, dd) || 1; a.beh = { k: 'arrive', x: S.x - (dd / l) * 3 * side0 + (dx / l) * 1.5, d: Math.max(1, Math.min(49, S.d + (dx / l) * 3 * side0 + (dd / l) * 1.5)), at: abs(release - 0.75) }; });
      add(Math.max(0, release - 0.75), () => { const a = A(); if (!a || this.ball.holder !== actor) return; a.xover = 0.28; a.hand = -(a.hand ?? 1); a.beh = { k: 'arrive', x: S.x, d: S.d, at: abs(release - 0.36) }; });
    }
    if (false && !rim && !blocker && onIt && (motion === 'jumper' || motion === 'stepback' || motion === 'fade') && r() < 0.6) add(Math.max(0, release - 0.05), () => {
      const da = DA(); if (!da) return;
      this.sayAt(made ? actor : da.pid, made ? 'TOUGH SHOT' : 'GREAT CONTEST', made ? '#ffd34d' : '#9fd3ff', 1.0);
    });
    if (!made && !blocker && this.sk(dpid, 'def') > 0.68 && r() < this.sk(dpid, 'def') - 0.25) add(Math.max(0, release + 0.1), () => this.sayAt(dpid, 'LOCKED UP', '#9fd3ff', 1.0));
    if (od == null && !rim && dq < 0.32 && ['kick', 'offscreen', 'pop', 'double', 'blitz', 'dho'].includes(type) && r() < 0.55) add(Math.max(0, release - 0.35), () => this.sayAt(actor, 'WIDE OPEN', '#5dff8a', 0.9));
    // the stars improvise: a Eurostep on the way to the rim, a spin move on the drive, the lob
    const flashy = star > 0 || ath > 0.65;
    const perp = (a: PSprite, sideSgn: number, dist: number, back: number) => {
      const dx = a.x - B.x, dd = a.d - B.d, l = hyp(dx, dd) || 1, ux = dx / l, ud = dd / l;
      return { x: B.x + ux * back - ud * dist * sideSgn, d: Math.max(1, Math.min(49, B.d + ud * back + ux * dist * sideSgn)) };
    };
    const isGuard = actor ? this.posN(actor) <= 3.5 : false;
    const fin = this.sk(actor, 'finish'), slasher = fin > 0.62;
    if (motion === 'layup' && (isGuard || slasher) && type !== 'putback' && r() < 0.1 + 0.6 * fin * fin) {
      const sg = r() < 0.5 ? 1 : -1;
      add(release - 1.05, () => { const a = A(); if (!a) return; const p1 = perp(a, sg, 2.4, 7.5); a.beh = { k: 'arrive', x: p1.x, d: p1.d, at: abs(release - 0.78) }; });
      add(release - 0.78, () => { const a = A(); if (!a) return; const p2 = perp(a, -sg, 2.6, 3.8); a.beh = { k: 'arrive', x: p2.x, d: p2.d, at: abs(release - 0.48) }; showOff('EUROSTEP'); });
    } else if ((motion === 'layup' || motion === 'dunk' || motion === 'floater') && (isGuard || slasher) && ['drive', 'iso', 'pnrDrive', 'kickdrive'].includes(type) && r() < 0.05 + 0.6 * fin * fin) {
      add(release - 1.25, () => { const a = A(); if (!a) return; const p1 = perp(a, r() < 0.5 ? 1 : -1, 2.4, Math.max(5, hyp(a.x - B.x, a.d - B.d) - 4)); a.beh = { k: 'arrive', x: p1.x, d: p1.d, at: abs(release - 0.85) }; a.spin = 0.32; showOff('SPIN MOVE'); });
    }
    // the pump fake: a shooter catching it against a closeout sends the defender flying by and steps into his shot;
    // a post scorer shows the ball, the defender leaves his feet, and he goes up and under
    let bitten = false;
    const sht = this.sk(actor, 'shoot'), pst2 = this.sk(actor, 'post');
    const pumpShot = !rim && !blocker && beaten && sht >= 0.6 && motion === 'jumper' && ['kick', 'offscreen', 'pop', 'dho', 'kickdrive'].includes(type) && r() < 0.35;
    const pumpPost = type === 'post' && (motion === 'layup' || motion === 'hook') && !blocker && pst2 >= 0.65 && r() < 0.4;
    if (pumpShot || pumpPost) {
      add(Math.max(0, release - 0.95), () => { const a = A(); if (!a || this.ball.holder !== actor) return; this.setPose(a, pumpPost ? 'gather' : 'shoot', 0.22); });
      add(Math.max(0, release - 0.88), () => {
        const da = DA(); if (!da || da.side === A()?.side) return;
        bitten = true;
        const a = A(); if (a) this.go(da, a.x + s * (pumpPost ? 0.8 : 1.2), a.d + 0.5, SPRINT);
        this.jump(da, pumpPost ? 1.9 : 1.7, 0.62, pumpPost ? 'block' : 'contest'); da.next = ['stumble', 0.3];
        this.sayAt(actor, pumpPost ? 'UP AND UNDER' : 'PUMP FAKE', '#ffd34d', 1.0);
      });
      if (pumpShot) add(Math.max(0, release - 0.6), () => { const a = A(); if (a) { const p1 = perp0(a, a.d < 25 ? 1 : -1, 2.2); a.beh = { k: 'arrive', x: S.x, d: S.d, at: abs(release - 0.32) }; void p1; } });
    }
    // post moves: a fake to the baseline, a spin back to the middle – the Dream Shake – then the hook or the turnaround
    if ((motion === 'hook' || motion === 'fade') && type === 'post' && r() < 0.15 + 0.8 * this.sk(actor, 'post') ** 2) {
      add(Math.max(0, release - 1.15), () => { const a = A(); if (!a) return; const p1 = perp(a, a.d < 25 ? -1 : 1, 1.6, Math.max(3, hyp(a.x - B.x, a.d - B.d))); a.beh = { k: 'arrive', x: p1.x, d: p1.d, at: abs(release - 0.85) }; a.xover = 0.28; a.xkind = 'cross'; a.hand = -(a.hand ?? 1); });   // (still on the dribble: once he picks it up there is no spinning with it)
      add(Math.max(0, release - 0.82), () => { const a = A(); if (!a) return; a.beh = { k: 'arrive', x: S.x, d: S.d, at: abs(release - 0.4) }; a.spin = 0.32; showOff(star > 0 ? 'DREAM SHAKE' : 'DROP STEP'); const da = DA(); if (da) { da.stun = 0.35; this.setPose(da, 'stumble', 0.3); } });
    }
    // coming in from the baseline side, a guard finishes on the far side of the rim
    const reverse = motion === 'layup' && isGuard && type !== 'putback' && Math.abs(S.d - B.d) > 1.2 && r() < (flashy ? 0.35 : 0.18);
    if (oop) add(Math.max(0, release - 0.88), () => {
      // the lob is in the air before he leaves the floor
      const a = A(); if (!a) return;
      if (!this.ball.holder || this.ball.holder === actor) {
        const ps = this.P(passer) ?? this.on(off).find(p => p.pid !== actor) ?? null, bp = this.ballPos();
        if (ps && hyp(bp.x - ps.x, bp.d - ps.d) < 4) this.give(ps.pid);       // the passer has it right there
        else if (this.ball.holder === actor) return;                          // he already has it: he goes up with it himself, no lob from nowhere
      }
      const from = this.P(this.ball.holder); if (from) this.setPose(from, 'pass', 0.35);
      this.flyBall(B.x - s * 0.8, B.d, 11.2, 15.5, 0.78, () => this.give(actor));
      this.call(off, `${name2(passer)} throws the lob…`);
    });
    const up = motion === 'dunk' ? 0.5 : motion === 'layup' || motion === 'floater' ? 0.45 : motion === 'tip' ? 0.3 : motion === 'hook' ? 0.37 : 0.27;
    if (motion === 'jumper' || motion === 'stepback' || motion === 'fade') add(release - up - 0.13, () => {
      const a = A(); if (!a) return;
      if (this.ball.holder !== actor && !this.ball.fly) this.getBall(actor);
      if (hyp(a.x - S.x, a.d - S.d) > 0.4) a.beh = { k: 'arrive', x: S.x, d: S.d, at: abs(release - 0.12) }; else { a.beh = { k: 'spot' }; a.tx = S.x; a.td = S.d; a.spd = WALK; } this.setPose(a, 'gather', 0.16);
    });
    add(release - up, () => {
      const a = A(); if (!a) return;
      if (this.ball.holder !== actor && !this.ball.fly && !oop) this.getBall(actor);
      // he rises facing the rim (coming off a screen he squares up first)
      if (motion !== 'fade' && motion !== 'hook' && Math.abs(B.x - a.x) > 1) a.face = Math.sign(B.x - a.x) || a.face;
      // a three is a three: if he is still a step inside the arc (late on the break), he takes the step back behind it
      if (three) {
        const fr = hyp(a.x - B.x, a.d - B.d), corner = Math.abs(a.d - 25) > 22 && Math.abs(a.x - B.x) < 14, arc = (corner ? 22 : 23.75) + 0.4;
        if (fr < arc && fr > arc - 6) { const ux = (a.x - B.x) / (fr || 1), ud = (a.d - B.d) / (fr || 1); a.x = B.x + ux * arc; a.d = Math.max(0.6, Math.min(WID - 0.6, B.d + ud * arc)); a.tx = a.x; a.td = a.d; }
      }
      this.label = { pid: a.pid, t: 1.6 }; this.hl = { pid: a.pid, t: 1.6 };
      switch (motion) {
        case 'dunk': {
          // take off a step or two out and glide to the rim – a superstar goes higher, hangs longer and adds style
          a.beh = { k: 'arrive', x: B.x - s * 0.7, d: B.d + Math.max(-0.6, Math.min(0.6, (a.d - B.d) * 0.15)), at: abs(release) };
          // only the dunks he has in his bag (a high flyer's windmill and 360, a strong big's tomahawk)
          const bag = [T.windmill && 'windmill', T.tomahawk && 'tomahawk', T.spin360 && '360'].filter(Boolean) as string[];
          dunkStyle = oop || !bag.length || r() >= often ? '' : bag[Math.floor(r() * bag.length)];
          this.jump(a, 2.9 + ath * 1.1 + T.lift, 0.95 + (T.lift > 0.15 ? 0.08 : 0), dunkStyle === 'windmill' || dunkStyle === 'tomahawk' ? dunkStyle : 'dunk');
          if (dunkStyle === '360') a.spin = 0.32;
          if (T.trail && (dunkStyle || T.lift > 0.2)) a.ghost = this.v + 1.2;
          break;
        }
        case 'layup':
          if (reverse) { a.beh = { k: 'arrive', x: B.x - s * 0.2, d: B.d - Math.sign(a.d - B.d) * 1.6, at: abs(release) }; this.jump(a, 2.6 + ath * 0.6, 0.8, 'layup'); showOff('REVERSE'); }
          else if (isGuard && ath > 0.68 && !blocker && r() < 0.3) {
            // the double clutch: he hangs, brings it down past the help and lays it in on the way down
            a.beh = { k: 'arrive', x: B.x - s * 1.6, d: B.d + Math.max(-1.6, Math.min(1.6, (a.d - B.d) * 0.4)), at: abs(release + 0.1) };
            this.jump(a, 3.0 + ath * 0.7, 0.98, 'layup'); showOff('DOUBLE CLUTCH');
            const hp = this.on(def).filter(q => q.pid !== DA()?.pid).sort((p, q) => hyp(p.x - B.x, p.d - B.d) - hyp(q.x - B.x, q.d - B.d))[0]; if (hp && hyp(hp.x - B.x, hp.d - B.d) < 12) { this.go(hp, B.x - s * 3, a.d + (B.d - a.d) * 0.4, SPRINT); this.jump(hp, 2.6, 0.55, 'block'); }
          } else {
            a.beh = { k: 'arrive', x: B.x - s * 2.6, d: B.d + Math.max(-1.6, Math.min(1.6, (a.d - B.d) * 0.4)), at: abs(release) }; this.jump(a, 2.6 + ath * 0.6, 0.8, 'layup');
            // a strong finisher goes right into the help big: the bodies meet in the air, he still lays it in
            const hp = blocker || type === 'putback' ? null : this.on(def).filter(q => q.pid !== DA()?.pid && hyp(q.x - B.x, q.d - B.d) < 11).sort((p, q) => hyp(p.x - B.x, p.d - B.d) - hyp(q.x - B.x, q.d - B.d))[0];
            if (hp && made && this.sk(actor, 'finish') > 0.6 && this.posN(actor!) >= 2 && r() < 0.45) {
              this.go(hp, B.x - s * 2.2, a.d + (B.d - a.d) * 0.5, SPRINT); this.jump(hp, 2.0, 0.7, 'block'); hp.next = ['stumble', 0.35];
              a.next = ['land', 0.3];
              this.sayAt(actor, 'THROUGH CONTACT', '#ffd34d', 1.1);
            }
          }
          break;
        case 'floater': {
          // the help big steps up to the rim and the guard lofts it over him from the lane
          this.go(a, a.x + s * 1.5, a.d, JOG); this.jump(a, 1.9, 0.7, 'layup');
          const hp = blocker ? null : this.on(def).filter(q => q.pid !== DA()?.pid).sort((p, q) => (this.posN(q.pid) - this.posN(p.pid)) * 3 + hyp(p.x - B.x, p.d - B.d) - hyp(q.x - B.x, q.d - B.d))[0];
          if (hp && !blocker && hp.pid !== DA()?.pid) { this.go(hp, a.x + s * 4, a.d + (B.d - a.d) * 0.3, SPRINT); this.jump(hp, 1.7, 0.64, 'contest'); }
          if (this.sk(actor, 'finish') > 0.55 || star > 0) this.sayAt(actor, 'FLOATER', '#ffd34d', 1.0);
          break;
        }
        case 'hook': this.go(a, a.x + s * 0.6, a.d + (B.d - a.d) * 0.1, WALK); this.jump(a, 1.3, 0.6, 'hook'); break;
        case 'tip': a.beh = { k: 'arrive', x: B.x - s * 1.1, d: B.d, at: abs(release) }; this.jump(a, 3.0, 0.6, 'reb'); break;
        case 'fade': { const kick = T.fadekick && r() < often; this.go(a, a.x - s * 2.2, a.d, JOG); this.jump(a, 1.9 + (kick ? 0.3 : 0), 0.68 + (kick ? 0.08 : 0), kick ? 'fadekick' : 'fade'); break; }
        default: this.go(a, S.x, S.d, WALK); if (T.sht < 0.36) this.jump(a, 0.9, 0.5, 'shootlow'); else this.jump(a, three ? 1.45 : 1.75, 0.62, 'shoot');   // a poor shooter pushes it, he does not rise
      }
      const da = DA();
      if (da && !blocker) { da.beh = { k: 'mark', pid: a.pid, dist: rim ? 1.4 : 2.6 }; this.label2 = { pid: da.pid, t: 1.4 }; }
    });
    // the man who blocks it is on his way up as the ball leaves the hand
    if (blocker) add(Math.max(0, release - 0.2), () => {
      const bp = this.P(blocker), a = A(); if (!bp || !a || (bp.pose === 'fall' && bp.pt > 0)) return;
      const chase = type === 'fb' && this.traits(blocker).ath >= 0.72 && this.posN(blocker) <= 3.5;
      this.go(bp, a.x + s * (chase ? -1.0 : 1.2), a.d + (chase ? 0.6 : 0), SPRINT); if (!bp.jd) this.jump(bp, 2.3 + 1.0 * this.sk(blocker, 'blk') * (this.o.looks?.[blocker]?.ath ?? 0.5) * 2, 0.7, 'block');
    });
    // the defender contests: a jump with a hand up when he is close, a raised hand otherwise
    add(release - 0.12, () => {
      const da = DA(), a = A(); if (!da || !a || blocker) return;
      if (da.pose === 'fall' && da.pt > 0) return;   // on the floor after the crossover: no contest
      if (bitten) return;                             // he bit on the fake and is still coming down
      const dd = hyp(da.x - a.x, da.d - a.d);
      if (motion === 'dunk' && made && dd < 6 && r() < 0.3 + 0.3 * ath) {
        // he challenges at the rim – and wears it
        this.go(da, a.x + s * 0.8, a.d + 0.6, SPRINT); this.jump(da, 2.2, 0.72, 'block');
        da.next = ['stumble', 0.6];
        if (!this.ff) this.poster = actor;
        return;
      }
      const dq2 = this.sk(da.pid, rim ? 'blk' : 'def');
      if (dd < 5) this.jump(da, (rim ? 1.8 : 1.15) + dq2 * (rim ? 1.0 : 0.7), 0.6, rim ? 'block' : 'contest');
      else if (dd < 10) this.setPose(da, 'contest', 0.7);
    });
    add(Math.max(0, release - 1.2), () => { try { (globalThis as any).__shot = { m: motion, t: type, at: Date.now(), pid: actor }; } catch { /* dev */ } });
    // the shooter has the ball before he shoots it: if it is still with somebody else, a quick pass now
    add(Math.max(0, release - 1.4), () => { const a = A(); if (a && !this.ball.holder && !this.ball.fly && hyp(this.ball.x - a.x, this.ball.d - a.d) > 3) this.getBall(actor); });
    // still nobody's ball (the man going for it is not there in time): it is bounced to him – seen crossing the floor, never
    // appearing in his hands
    add(Math.max(0, release - 0.75), () => { const a = A(); if (!a || this.ball.holder || (this.ball.fly && this.ball.fly.to)) return; const dd = hyp(this.ball.x - a.x, this.ball.d - a.d); if (dd > 3) { this.pickup = null; const to = actor; this.flyBall(a.x, a.d, 4.2, Math.max(2.5, this.ball.z + 1), Math.min(0.55, 0.18 + dd / 70), () => this.give(to), to ?? undefined); } });   // a ball left lying somewhere comes to him first
    // the shot-blocker is there when it goes up: he rotates over (or stays down on his man) and meets him at the spot
    add(0, () => { this.blkPid = blocker; });
    if (blocker) add(Math.max(0, release + 0.25), () => this.xf(blocker, 'rim'));
    if (blocker) for (const lead of [2.6, 1.7, 0.8]) add(Math.max(0, release - lead), () => {
      const bp = this.P(blocker); if (!bp) return;
      const chase = type === 'fb' && this.traits(blocker).ath >= 0.72 && this.posN(blocker) <= 3.5;
      const tx = S.x + s * (chase ? -2.5 : 1.8), td = S.d + (chase ? 1 : (25 - S.d) * 0.08);
      if (hyp(bp.x - tx, bp.d - td) > 1.5) { bp.beh = { k: 'arrive', x: tx, d: td, at: abs(release) }; this.go(bp, tx, td, SPRINT * 1.25); bp.stun = 0; }
    });
    if (motion !== 'dunk' || !oop) add(Math.max(0, release - 0.42), () => { if (blocker && false) return; if (this.ball.holder && this.ball.holder !== actor && !(this.ball.fly && this.ball.fly.to === actor) && A()) { const hp = this.P(this.ball.holder), a = A()!; if (hp && hyp(hp.x - a.x, hp.d - a.d) > 30) this.flag('crossPass', a, `${hyp(hp.x - a.x, hp.d - a.d).toFixed(0)} ft from ${this.o.names[hp.pid]} how=${this.curHow} type=${type} L=${L.toFixed(1)}`); this.pass(actor, false, false, true); } });
    // the shooter cannot get to the play-by-play's spot in time (the ball came back from the other end a moment ago):
    // he takes it in rhythm from where he is coming, the same distance out – a trailer three, a pull-up in transition
    if (!rim && !sb && !blocker) for (const lead of [2.2, 1.2]) if (release > lead) add(release - lead, () => {
      const a = A(); if (!a) return;
      const far = hyp(a.x - S.x, a.d - S.d), reach = (lead - 0.3) * SPRINT * 0.8;
      if (far <= Math.max(6, reach)) return;
      const R = three ? Math.max(dS, 24.3) : dS, dx = a.x - B.x, dd = a.d - B.d, l = hyp(dx, dd) || 1;
      S.x = B.x + dx / l * R; S.d = Math.max(1.5, Math.min(WID - 1.5, B.d + dd / l * R));
      a.beh = { k: 'arrive', x: S.x, d: S.d, at: abs(gatherAt) };
    });
    // the shot
    add(release, () => {
      const a = A();
      if (a && !blocker && motion !== 'dunk' && this.ball.holder !== actor && !(this.ball.fly && this.ball.fly.to === actor)) { const bp = this.ballPos(); const h0 = this.ball.holder ? this.o.names[this.ball.holder] : 'none', f0 = this.ball.fly ? 'fly→' + (this.ball.fly.to ? this.o.names[this.ball.fly.to] : '-') : 'nofly'; if (hyp(bp.x - a.x, bp.d - a.d) > 4) { this.ball.fly = null; this.ball.holder = actor; } /* never a shot from where the ball lies across the floor */ this.flag('shotFar', a, `was=${h0} ${f0} ${hyp(bp.x - a.x, bp.d - a.d).toFixed(0)} ft holder=${this.o.names[this.ball.holder ?? ''] ?? 'none'} fly=${!!this.ball.fly} ${type} lastGive=${this.lastGive ? this.o.names[this.lastGive.pid] + '@' + (this.v - this.lastGive.v).toFixed(1) : '-'} ball=${this.ball.x.toFixed(0)},${this.ball.d.toFixed(0)} z=${this.ball.z.toFixed(1)} pk=${this.pickup ? this.o.names[this.pickup.pid] : '-'} lT=${this.looseT.toFixed(1)} live=${this.tl!.items[this.cur]?.live}`); }
      if (a) {
        // the shot as basketball allows it: a three from behind the arc (22 ft in the corners, 23.75 elsewhere),
        // a two from inside it, from the spot the play-by-play gives, facing the basket
        const fr = hyp(a.x - B.x, a.d - B.d), corner = Math.abs(a.d - 25) > 22 && Math.abs(a.x - B.x) < 14;
        const arc = corner ? 22 : 23.75;
        if (three && fr < arc - 0.3) this.flag('threeIn', a, `${fr.toFixed(1)} ft`);
        if (!three && fr > arc + 0.3) this.flag('twoOut', a, `${fr.toFixed(1)} ft`);
        if (!rim && hyp(a.x - S.x, a.d - S.d) > 2.5) this.flag('offSpot', a, `${hyp(a.x - S.x, a.d - S.d).toFixed(1)} ft ${type} at=${a.x.toFixed(0)},${a.d.toFixed(0)} S=${S.x.toFixed(0)},${S.d.toFixed(0)} beh=${a.beh.k}${a.beh.k === 'arrive' ? '>' + a.beh.x.toFixed(0) + ',' + a.beh.d.toFixed(0) + '@' + (a.beh.at - this.v).toFixed(1) : ''} t=${a.tx.toFixed(0)},${a.td.toFixed(0)} spd=${a.spd.toFixed(0)} v=${hyp(a.vx, a.vd).toFixed(0)} stun=${(a.stun ?? 0).toFixed(1)} L=${L.toFixed(1)} rel=${release.toFixed(1)} pk=${this.pickup ? this.o.names[this.pickup.pid] : '-'} inb=${this.inbPid ? this.o.names[this.inbPid] : '-'} how=${this.curHow}`);
        if (Math.abs(B.x - a.x) > 3 && Math.sign(B.x - a.x) !== a.face && motion !== 'fade' && motion !== 'hook') this.flag('facing', a, type);
        if (motion === 'dunk' && fr > 6) this.flag('dunkFar', a, `${fr.toFixed(1)} ft`);
        if ((motion === 'layup' || motion === 'floater') && type !== 'putback' && !reverse && fr < 2.0) this.flag('underRim', a, `${fr.toFixed(1)} ft ${type}`);
      }
      if (a && this.dbg) this.dbg({ beh: JSON.stringify(a.beh), tgt: [a.tx.toFixed(1), a.td.toFixed(1), S.x.toFixed(1), S.d.toFixed(1), a.x.toFixed(1), a.d.toFixed(1)].join(','), pose: a.pose, z: a.z.toFixed(1), L, release, type, three, rim, dist: hyp(a.x - S.x, a.d - S.d), fromRim: hyp(a.x - B.x, a.d - B.d), want: hyp(S.x - B.x, S.d - B.d) });
      if (blocker) {
        const bp = this.P(blocker);
        // on the break an athletic wing chases the shooter down from behind; an elite shot-blocker spikes it away
        const chase = type === 'fb' && !!bp && this.traits(blocker).ath >= 0.72 && this.posN(blocker!) <= 3.5;
        const spike = this.sk(blocker, 'blk') >= 0.8;
        if (bp && a && !this.ff && hyp(bp.x - a.x, bp.d - a.d) > 4.5) this.flag('blkFar', bp, `${hyp(bp.x - a.x, bp.d - a.d).toFixed(1)} ft ${type} ${motion}`);
        if (bp && a) { this.go(bp, a.x + s * (chase ? -1.0 : 1.2), a.d + (chase ? 0.6 : 0), SPRINT); if (!bp.jd) this.jump(bp, 2.3 + 1.0 * this.sk(blocker, 'blk') * (this.o.looks?.[blocker!]?.ath ?? 0.5) * 2, 0.6, 'block'); }
        this.flyBall((a?.x ?? S.x) + s * 1.2, a?.d ?? S.d, 11, 12, 0.18, () => {
          const bs = this.sk(blocker, 'blk'); this.sayAt(blocker, chase ? 'CHASE-DOWN BLOCK!' : bs > 0.7 ? (r() < 0.5 ? 'REJECTED!' : 'NOT IN MY HOUSE!') : 'BLOCKED!', '#ff6b6b', 1.3);
          if (spike || chase) { this.shake = Math.max(this.shake, 0.4); this.cheer = Math.max(this.cheer, def === 'h' ? 1.6 : 0.6); this.cheerSide = def; }
          this.flyBall((a?.x ?? S.x) - s * (spike ? 8 + r() * 6 : 3 + r() * 6), (a?.d ?? S.d) + (r() - 0.5) * (spike ? 16 : 12), 0.5, spike ? 9 : 6, spike ? 0.7 : 0.55);
        });
        this.label2 = { pid: blocker, t: 1.5 };
      } else {
        this.trail = [];
        if (motion === 'dunk' && a) {
          // the slam: from above the rim straight through it
          this.ball.holder = null;
          this.ball.fly = { x0: B.x - s * 0.5, d0: B.d, z0: 11.4, x1: made ? B.x : B.x + s * 0.7, d1: B.d, z1: made ? 9.6 : 10.3, peak: 11.4, t: 0, dur: fl };
          if (made) { a.hang = (ath > 0.45 || star > 0) && r() < 0.7 ? 0.42 : 0.12; this.setPose(a, 'hang', 0.6); a.next = undefined; }
        } else {
          // makes drop through the middle; misses catch the front or the back of the rim
          const front = r() < 0.6 ? 1 : -1;
          const tx = made ? B.x : B.x - s * 0.62 * front, td = made ? B.d : B.d + (r() - 0.5) * 0.9;
          this.flyBall(tx, td, made ? 10.1 : 10.4, rim ? 11.6 : -1, fl);   // (the arc is what gravity makes of it)
          if (a && (motion === 'jumper' || motion === 'stepback') && T.sht >= 0.36) this.setPose(a, 'follow', T.sht >= 0.8 ? 0.95 : 0.55);   // a sniper holds his follow-through
        }
      }
    });
    // everyone reacts to the shot: bigs crash, guards get back, the defence boxes out
    add(release + 0.15, () => {
      for (const p of this.on(off)) {
        if (p.pid === actor) continue;
        const ob = this.sk(p.pid, 'orb');
        if (ob > 0.68) this.go(p, B.x - s * (2.5 + r()), 25 + (r() - 0.5) * 8, SPRINT);              // the best offensive rebounders crash hard
        else if ((this.posN(p.pid) >= 3.75 && ob > 0.4) || r() < ob - 0.45) this.go(p, B.x - s * (4 + r() * 2), 25 + (r() - 0.5) * 12, RUN);
        else if (this.posN(p.pid) <= 2) this.go(p, B.x - s * 30, 25 + (r() - 0.5) * 16, JOG);
      }
      for (const [o, d] of this.match) { const dp = this.P(d), op = this.P(o); if (dp && op && dp.side === def && hyp(op.x - B.x, op.d - B.d) < 24) dp.beh = { k: 'box', man: o }; }
      // the man who will get the board wins the position battle: inside, between his rival and the rim
      const nx = this.tl!.items[k + 1]?.e;
      if (!made && !blocker && nx && (nx.k === 'orb' || nx.k === 'drb')) {
        const rp = this.P(this.pidOf(nx, nx.k));
        if (rp && rp.pid !== actor && hyp(rp.x - B.x, rp.d - B.d) < 26) {
          const side = rp.d < 25 ? -1 : 1, gx = B.x - s * (3.5 + r() * 2), gd = 25 + side * (2.5 + r() * 3);
          this.go(rp, gx, gd, SPRINT);
          if (nx.k === 'orb') {
            // he beats his man inside: that defender is sealed on the wrong side (he does not get in front)
            const dm = this.P(this.match.get(rp.pid));
            if (dm) { dm.beh = { k: 'follow', pid: rp.pid, dx: -s * 2.2, dd: side * 1.2 }; }
          } else {
            // the defender boxes his man out and goes for it: his man is behind him
            const om = [...this.match].find(([, d]) => d === rp.pid)?.[0]; const op = this.P(om);
            if (op && op.beh.k === 'spot') this.go(op, gx - s * 2.4, gd + side * 1.2, RUN);
          }
          // nobody else gets between him and the ball
          for (const q of this.players.values()) if (q !== rp && q.pid !== actor && hyp(q.tx - gx, q.td - gd) < 3.5 && q.beh.k === 'spot') this.go(q, gx - s * 4, gd - side * 5, RUN);
        }
      }
    });
    // result at the rim
    add(L, () => {
      const mark = () => { if (!this.ff) { this.marks.push({ x: S.x, d: S.d, made, side: off, t: 0, three }); if (this.marks.length > 10) this.marks.shift(); } };
      const atRim = { x: B.x, d: B.d, z: 17 };
      mark();
      if (made) {
        this.rimFx = { side: off, made, t: 0 };
        this.ball.fly = { x0: B.x, d0: B.d, z0: 10, x1: B.x - s * 0.5, d1: B.d, z1: 0.3, peak: 10, t: 0, dur: 0.35 };
        this.ball.holder = null;
        this.net[off] = 0.4;
        this.cheer = off === 'h' ? 1.2 : 0.5; this.cheerSide = off;
        this.say(three ? '+3' : '+2', '#5dff8a', true, 1.3, atRim);
        if (three) this.xf(actor, 'sniper'); else if (motion === 'dunk' && ath > 0.6) this.xf(actor, 'ath'); else if (['dunk', 'layup', 'hook', 'putback'].includes(motion)) this.xf(actor, 'inside');
        if (andOne) this.xf(actor, 'foul');
        if (motion === 'dunk') { const pz = this.poster === actor; this.poster = null; this.shake = pz ? 0.9 : oop || star > 0 || ath > 0.6 || dunkStyle ? 0.7 : 0.35; this.cheer = 2; this.net[off] = 0.8; this.sayAt(actor, pz ? 'POSTERIZED!' : oop ? 'ALLEY-OOP!' : dunkStyle === 'windmill' ? 'WINDMILL!' : dunkStyle === 'tomahawk' ? 'TOMAHAWK!' : dunkStyle === '360' ? '360 SLAM!' : star > 0 ? 'SLAM!' : 'DUNK!', '#ffd34d', 1.5); }
        // a great pass gets its credit
        const ap = this.pidOf(e, 'ast');
        const ps = this.sk(ap, 'pass');
        if (ap && (motion === 'dunk' || motion === 'layup' || three)) this.xf(ap, 'play');
        if (ap && !oop && r() < 0.6 * ps * ps * ps && (motion === 'layup' || motion === 'dunk' || ps > 0.75)) this.sayAt(ap, this.posN(ap) >= 4 ? 'BIG-MAN DIME!' : 'DIME!', '#9fd3ff', 1.2);
        this.scored(actor, three ? 3 : 2, made);
        const lateClose = e.p >= 4 && e.c < 120 && Math.abs(e.hs - e.as) <= 5;
        const big = three || lateClose || type === 'fb' || andOne || motion === 'dunk';
        if (three || lateClose || type === 'fb') {
          // a superstar has his own: the crowd hushed on the road, "night night" to end it, a shimmy, the goggles
          // his own celebration – from what he is (a shooter's goggles, a handler's shimmy, a high flyer's or a big's
          // flex; the clutch gestures belong to the stars), the same one most of the time
          const cands: Pose[] = [];
          if (three && T.sht >= 0.7) cands.push('goggles');
          if (T.hnd >= 0.7) cands.push('shimmy');
          if (T.tomahawk || this.posN(actor ?? '') >= 4) cands.push('flex');
          if (lateClose && star > 0) cands.push(off === 'a' ? 'shh' : 'nightnight');
          const sig: Pose | null = cands.length && (star > 0 || r() < 0.35) ? (lateClose && star > 0 ? cands[cands.length - 1] : cands[r() < 0.7 ? Math.floor(hash01((actor ?? '') + 'cel') * cands.length) : Math.floor(r() * cands.length)]) : null;
          const how = sig ?? (three && (star > 0 || r() < 0.15 + 0.6 * this.sk(actor, 'shoot') ** 2) ? 'goggles' : lateClose ? 'celebrate' : null), sc0 = A();
          if (sc0 && how && motion === 'dunk') sc0.next = [how, 1.0];                      // once he is back on the floor
          else if (sc0 && how) this.setPose(sc0, how, sig ? 1.5 : 1.1);
          if (lateClose) this.cheer = 2;
        }
        if (andOne) { this.floaters = this.floaters.filter(f => f.text !== 'FOUL' && f.text !== 'CONTESTED'); this.tag = null; this.say('AND ONE!', '#ffd34d', false, 1.4, { x: S.x, d: S.d, z: 24 }, actor ?? undefined); const a = A(); if (a) { this.setPose(a, 'stumble', 0.45); a.next = [r() < 0.6 ? 'flex' : 'celebrate', 1.0]; } const df = DA(); if (df) this.setPose(df, 'block', 0.4); }
        // the scorers jog back on defence
        const back = other(off);
        for (const p of this.on(off)) if (p.pid !== actor || !andOne) { const tx = this.basket(back).x - this.dir(back) * (10 + r() * 14); this.go(p, tx, 12 + r() * 26, Math.abs(tx - p.x) > 45 ? RUN : JOG); }
        // the closest teammate comes over to celebrate a big one with him
        const sc = A();
        if (sc && big && !this.ff && (r() < 0.75 || lateClose)) {
          const mate = this.on(off).filter(p => p.pid !== actor).sort((a, b) => hyp(a.x - sc.x, a.d - sc.d) - hyp(b.x - sc.x, b.d - sc.d))[0];
          if (mate && hyp(mate.x - sc.x, mate.d - sc.d) < 22) { mate.five = { pid: sc.pid, until: this.v + 1.8, x: mate.tx, d: mate.td, big: true }; this.go(mate, sc.x, sc.d, RUN); mate.beh = { k: 'follow', pid: sc.pid, dx: 0, dd: 0 }; }
        }
      } else if (!blocker) {
        this.rimFx = { side: off, made, t: 0 };
        this.say('MISS', '#ff6b6b', true, 1.1, atRim);
        if (e.m && (e.od ?? 0) < -0.2) this.xf(e.m, 'lock');
        // the rebound comes off toward the man who gets it
        const reb = next && (next.k === 'orb' || next.k === 'drb') ? this.P(this.pidOf(next, next.k)) : null;
        let tx = B.x - s * (3 + r() * 6), td = B.d + (r() - 0.5) * 12;
        if (reb) { const tg = hyp(reb.tx - reb.x, reb.td - reb.d), kk = tg > 0.5 ? Math.min(1, 0.8 * reb.spd * reb.mul / tg) : 0, rx = reb.x + (reb.tx - reb.x) * kk, rd = reb.d + (reb.td - reb.d) * kk;   // where he will be when it comes down
          const dx = rx - B.x, dd = rd - B.d, dist = hyp(dx, dd) || 1; const g = dist <= 7 ? Math.max(2.5, dist - 0.8) : Math.max(Math.min(17, dist - 13), 6.2 + (dist - 7) * 0.3); tx = B.x + dx / dist * g; td = B.d + dd / dist * g; }   // to the man who gets it: a short one to the big inside, a long one over everybody to a man outside
        this.ball.holder = null;
        const b = this.ball;
        this.ball.fly = { x0: b.x, d0: b.d, z0: Math.max(10, b.z), x1: tx, d1: td, z1: 7, peak: 13 + r() * 2, t: 0, dur: 0.7, to: reb && hyp(reb.x - tx, reb.d - td) < 6 ? reb.pid : undefined };
        if (reb) this.carom(items[k + 1].b - items[k + 1].a);
        this.scored(actor, 0, false);
        const lateClose = e.p >= 4 && e.c < 60 && Math.abs(e.hs - e.as) <= 3;
        const a = A();
        if (a && (lateClose || (three && this.starOf(actor ?? '') > 0 && r() < 0.15))) { if (a.pt > 0) a.next = ['dismay', 0.9]; else this.setPose(a, 'dismay', 0.9); }
      }
    });
  }

  /** running points and hot streaks: stars and hot hands get noticed */
  private scored(pid: string | null, pts: number, made: boolean) {
    if (!pid || this.replaying) return;
    const n = made ? (this.streak.get(pid) ?? 0) + 1 : 0;
    this.streak.set(pid, n);
    const was = this.hot.get(pid);
    this.hot.set(pid, n >= 3);
    if (!made || this.ff) return;
    if (n >= 3 && !was) this.sayAt(pid, 'ON FIRE!', '#ff9a2e', 1.6);
    const tot = this.ptsNow(pid);
    if (tot >= 20 && tot - pts < 20) this.xf(pid, 'scorer');
    if (this.starOf(pid) > 0 || tot >= 20) this.say(`${surname(this.o.names[pid] ?? '')} · ${tot} PTS`, this.starOf(pid) > 1 ? '#ffd34d' : '#ffffff', false, 1.6);
  }
  /** points so far (play-by-play up to the event on screen) */
  private ptsNow(pid: string) {
    let t = 0;
    const items = this.tl?.items ?? [];
    for (let i = 0; i <= Math.min(this.cur, items.length - 1); i++) for (const d of items[i].e.d ?? []) if (d[0] === pid && d[1] === 'pts') t += d[2];
    return t;
  }

  // ------------------------------------------------------------ rebounds
  private planReb(k: number, L: number, add: Add) {
    const e = this.tl!.items[k].e;
    const pid = this.pidOf(e, e.k);
    add(0, () => {
      const p = this.P(pid);
      const f = this.ball.fly;
      // a long rebound: if he cannot get to where it comes down in time, it caroms further out – toward him
      if (p && f && !f.to && f.dur - f.t > 0.05) {
        const left = Math.max(0.3, Math.min(L, f.dur - f.t + 0.25)), reach = left * SPRINT * 0.85, far = hyp(p.x - f.x1, p.d - f.d1);
        if (far > reach + 1) {
          const k2 = Math.min(1, (far - reach) / far) * 0.85, nx = f.x1 + (p.x - f.x1) * k2, nd = f.d1 + (p.d - f.d1) * k2;
          const u = f.t / f.dur, cx = this.ball.x, cd = this.ball.d;
          if (u < 0.75) { f.x0 = (cx - nx * u) / (1 - u); f.d0 = (cd - nd * u) / (1 - u); }   // from where it is now, no jump
          else { const go = Math.max(f.dur - f.t, hyp(nx - cx, nd - cd) / 38); f.x0 = cx; f.d0 = cd; f.z0 = this.ball.z; f.t = 0; f.dur = go; f.peak = Math.max(f.z0, f.z1) + GR * go * go / 8; }   // (almost down: one more hop off the floor or a hand)
          f.x1 = nx; f.d1 = nd;
        }
      }
      const lx = f ? f.x1 : this.ball.x, ld = f ? f.d1 : this.ball.d;
      if (p) this.go(p, lx, ld, SPRINT);
      // the others give him the spot: whoever stands where it comes down is sealed off it
      for (const q of this.players.values()) { if (q === p || q.pid === this.ball.holder) continue; const dq = hyp(q.x - lx, q.d - ld); if (dq < 4) { const ux = dq > 0.1 ? (q.x - lx) / dq : 1, ud = dq > 0.1 ? (q.d - ld) / dq : 0; q.beh = { k: 'arrive', x: lx + ux * 4.8, d: ld + ud * 4.8, at: this.tl!.items[k].a + Math.max(0.4, L) }; } }
      // nobody else chases it: the shooting team's guards are already back
    });
    // a great rebounder goes up higher and chins it with his elbows out
    const glass = this.sk(pid, 'reb');
    const hR = 2.15 + Math.max(0, glass - 0.6) * 2.4;
    add(Math.max(0, L - 0.56 * airOf(hR)), () => { const p = this.P(pid); if (p) { if (!p.jd) this.jump(p, this.ball.fly ? hR : 0.6, this.ball.fly ? airOf(hR) : 0.5, 'reb'); this.label = { pid: p.pid, t: 0.9 }; } });
    add(L, () => this.xf(pid, 'glass'));
    if (glass >= 0.75 && e.k === 'drb') add(L + 0.12, () => { const p = this.P(pid); if (p && this.ball.holder === pid) { p.next = undefined; this.setPose(p, 'chin', 0.5); } });
    add(L, () => {
      const p = this.P(pid);
      if (p && !this.ff) { const bp = this.ballPos(), my = hyp(p.x - bp.x, p.d - bp.d); const best = [...this.players.values()].filter(q => q !== p).sort((a, c) => hyp(a.x - bp.x, a.d - bp.d) - hyp(c.x - bp.x, c.d - bp.d))[0]; if (best && hyp(best.x - bp.x, best.d - bp.d) + 2 < my) this.flag('rebBeat', p, `${e.k} me=${my.toFixed(1)} ${this.o.names[best.pid]}=${hyp(best.x - bp.x, best.d - bp.d).toFixed(1)} ${best.beh.k}`); }
      if (p && !this.ball.fly && hyp(p.x - this.ball.x, p.d - this.ball.d) > 3) { this.pickup = { pid: p.pid }; this.go(p, this.ball.x, this.ball.d, SPRINT); }
      else this.give(pid);
      if (e.k === 'orb') this.sayAt(pid, 'OFF. BOARD', '#9fd3ff', 0.9);
      const side = e.s as Side;
      if (e.k === 'drb') for (const p of this.on(other(side))) if (p.beh.k === 'spot' && this.posN(p.pid) >= 3.75) this.go(p, 47, p.d, JOG);
    });
  }

  // ------------------------------------------------------------ turnovers
  private planTov(k: number, L: number, add: Add, r: () => number) {
    const e = this.tl!.items[k].e;
    const off = e.s as Side, B = this.basket(off), s = this.dir(off);
    const pid = this.pidOf(e, 'tov'), stl = this.pidOf(e, 'stl');
    const v = e.v ?? (stl ? 'pick' : 'bad');
    const md = e.m && this.players.has(e.m) ? e.m : null;
    const nm = (p: string | null | undefined) => (p ? lastOf(this.o.names[p] ?? '') : '');
    const offBall = v === 'three' || v === 'screen';   // (the whistle goes against a man without the ball)
    const finDur = v === 'clock' ? 1.2 : v === 'pick' || v === 'bad' ? 1.9 : v === 'three' ? 3.3 : v === 'screen' ? 2.2 : 1.6;
    const P = this.possession(k, L, finDur, offBall ? null : pid, add, r, { fb: !!(e as any).fb });
    // (he is the one who loses it: the ball is his in time, and he does not give it to anybody any more)
    if (['strip', 'travel', 'oob', 'dbl', 'charge', 'backcourt'].includes(v)) add(0, () => { this.relAt = this.tl!.items[k].a + L; this.relBy = pid; this.relPass = true; this.relHold = 2.2; });
    const T = (x: number) => P.tD + x * P.sc;
    const A = () => this.P(pid);
    const pressure = () => this.P(md) ?? this.defOf(pid);
    // who the pass was meant for: the man the thief was guarding, if he is out there
    const mates = this.ord(off).filter(p => p.pid !== pid);
    const stMan = stl ? [...this.match].find(([, d]) => d === stl)?.[0] : null;
    const tgt = mates.find(p => p.pid === stMan) ?? mates[Math.floor(r() * mates.length)];
    const why: Record<string, string> = {
      pick: `${nm(stl)} reads ${nm(pid)}'s pass${tgt ? ` to ${nm(tgt.pid)}` : ''} and jumps the lane`,
      strip: `${nm(stl)} reaches in and pokes it away from ${nm(pid)} on the drive`,
      bad: `${nm(pid)}'s pass${tgt ? ` for ${nm(tgt.pid)}` : ''} sails out of bounds${md ? ` – pressure from ${nm(md)}` : ''}`,
      travel: `${nm(pid)} shuffles his feet under pressure${md ? ` from ${nm(md)}` : ''} – travel`,
      oob: `${nm(pid)} drives into ${md ? nm(md) : 'traffic'} and loses it over the line`,
      clock: `${md ? `${nm(md)} and the defence` : 'The defence'} take away every option – no shot in time`,
      charge: `${nm(md)} beats ${nm(pid)} to the spot, sets his feet – offensive foul`,
      screen: `${nm(pid)} is still moving when he sets the screen${md ? ` on ${nm(md)}` : ''} – offensive foul`,
      three: `${nm(pid)} camps in the lane too long – three seconds`,
      dbl: `${nm(pid)} picks up his dribble and puts it down again – double dribble`,
    };
    this.notes.set(k, why[v] ?? '');
    if (v === 'strip' || v === 'travel' || v === 'oob') {
      add(T(0), () => {
        const a = A(); if (!a) return;
        const d0 = v === 'oob' ? (a.d < 25 ? 0.9 : WID - 0.9) : 25 + (r() - 0.5) * 10;
        this.go(a, B.x - s * (v === 'oob' ? 8 : 12), d0, RUN / P.sc);
        const da = pressure(); if (da) { da.beh = { k: 'follow', pid: a.pid, dx: s * 1.4, dd: 0.6 }; this.label2 = { pid: da.pid, t: 1.8 }; }
        this.label = { pid: a.pid, t: 1.8 };
      });
      if (v === 'strip') add(L - 0.25, () => {
        const st = this.P(stl); if (!st) return;
        // a great thief lunges low and swipes it clean; anyone else gets a hand on it
        const thief = this.sk(stl, 'stl') >= 0.78;
        this.setPose(st, thief ? 'swipe' : 'block', thief ? 0.45 : 0.35); const a = A(); if (a) st.face = Math.sign(a.x - st.x) || st.face;
        if (thief && this.traits(stl).ath >= 0.75) st.ghost = this.v + 0.6;
      });
      if (v === 'travel') add(L - 0.5, () => { const a = A(); if (a) { this.go(a, a.x + s * 1.5, a.d, WALK); this.setPose(a, 'gather', 0.45); } });
    }
    if (offBall) {
      // (if he happens to have the ball, a guard takes it from him first)
      const g = mates.find(p => this.posN(p.pid) <= 2.5) ?? mates[0];
      if (g) add(Math.max(0, T(0) - 0.4), () => { if (this.ball.holder === pid || this.ball.fly?.to === pid) this.pass(g.pid, false, false, true); });
    }
    if (v === 'three') {
      // he posts up, waits for a ball that does not come, and the official has counted to three
      add(Math.max(0, T(0)), () => { const a = A(); if (!a) return; this.act.add(a.pid); this.go(a, B.x - s * 5.5, a.d < 25 ? 21 : 29, RUN); this.laneT.delete(a.pid); });
      add(Math.max(0.1, L - 1.9), () => { const a = A(); if (a) { a.beh = { k: 'spot' }; a.tx = a.x; a.td = a.d; this.setPose(a, 'ready', 1.9); this.laneT.delete(a.pid); this.label = { pid: a.pid, t: 2.2 }; } });
    }
    if (v === 'dbl') {
      add(Math.max(0, L - 1.25), () => { const a = A(); if (!a) return; a.beh = { k: 'spot' }; a.tx = a.x; a.td = a.d; this.setPose(a, 'triple', 0.7); this.label = { pid: a.pid, t: 1.6 }; });
      add(Math.max(0, L - 0.5), () => { const a = A(); if (a) this.go(a, a.x + s * 2.5, a.d, JOG); });
    }
    if (v === 'screen') {
      // the big comes up to screen the man on the ball, and he is still sliding when they meet
      add(Math.max(0, T(0)), () => { const a = A(), h = this.P(this.ball.holder), d = this.defOf(this.ball.holder); if (!a || !h || !d || a === h) return; this.act.add(a.pid); this.go(a, d.x - s * 0.5, d.d + (a.d < d.d ? -2.2 : 2.2), RUN / P.sc); this.label = { pid: a.pid, t: 2.2 }; });
      add(Math.max(0.1, L - 0.7), () => { const a = A(), d = this.defOf(this.ball.holder); if (a && d) { this.setPose(a, 'screen', 0.9); this.go(a, d.x, d.d + (a.d < d.d ? -1.4 : 1.4), JOG); } });
    }
    if (v === 'charge') {
      // the drive, the defender sliding over to plant himself in the lane, the collision
      add(T(0), () => {
        const a = A(); if (!a) return;
        this.go(a, B.x - s * 7, 25 + (a.d - 25) * 0.4, SPRINT / P.sc);
        this.label = { pid: a.pid, t: 2 };
        const dr = this.P(md); if (dr) { dr.beh = { k: 'spot' }; this.label2 = { pid: dr.pid, t: 2 }; }
      });
      add(Math.max(0, L - 1.0), () => {
        const a = A(), dr = this.P(md); if (!a || !dr) return;
        // he gets to the spot in front of the driver – outside the restricted area – and stops
        const x = a.x + (B.x - a.x) * 0.45, d = a.d + (B.d - a.d) * 0.45;
        dr.beh = { k: 'arrive', x, d, at: this.tl!.items[k].a + L - 0.45 };
        this.go(a, x, d, SPRINT);
      });
      add(Math.max(0, L - 0.42), () => { const dr = this.P(md), a = A(); if (dr) { dr.beh = { k: 'spot' }; dr.tx = dr.x; dr.td = dr.d; this.setPose(dr, 'stance', 0.5); if (a) dr.face = Math.sign(a.x - dr.x) || dr.face; } });
    }
    if (v === 'clock') {
      // the defence takes everything away: the drive is cut off, the kick-out is run off the line, no shot in time
      const mates = this.ord(off).filter(p => p.pid !== pid);
      const out = mates.filter(p => this.posN(p.pid) <= 3.5)[0] ?? mates[0];
      add(Math.max(0, L - 3.4), () => { const a = A(); if (!a) return; this.go(a, B.x - s * 14, a.d < 25 ? 18 : 32, RUN); const da = pressure(); if (da) { da.beh = { k: 'mark', pid: a.pid, dist: 1.6 }; this.label2 = { pid: da.pid, t: 2 }; } this.label = { pid: a.pid, t: 2 }; });
      add(Math.max(0, L - 2.6), () => { const a = A(); if (a) { this.helpSide(off, pid, null); this.go(a, a.x - s * 3, a.d, WALK); a.xover = 0.28; a.hand = -(a.hand ?? 1); } });
      if (out) add(Math.max(0, L - 1.8), () => { this.pass(out.pid); });
      if (out) add(Math.max(0, L - 1.4), () => { const d = this.defOf(out.pid); if (d) { d.beh = { k: 'mark', pid: out.pid, dist: 1.2 }; this.setPose(d, 'contest', 1.4); } });
      if (out) add(Math.max(0, L - 0.9), () => { const o = this.P(out.pid); if (o) { this.go(o, o.x + s * 1.5, o.d, WALK); this.setPose(o, 'gather', 0.5); } });
    }
    if (v === 'pick' && stl) {
      // he lurks: a beat before the pass he cheats toward the lane between the ball and his man, so he can get there in time
      add(Math.max(T(0), L - 1.25), () => {
        const st = this.P(stl), a = A(); if (!st || !a || !tgt) return;
        const lx = tgt.x - a.x, ld = tgt.d - a.d, ll = lx * lx + ld * ld || 1;
        const u = Math.max(0.35, Math.min(0.9, ((st.x - a.x) * lx + (st.d - a.d) * ld) / ll));
        const px = a.x + lx * u, pd = a.d + ld * u;
        this.go(st, st.x + (px - st.x) * 0.7, st.d + (pd - st.d) * 0.7, RUN); st.beh = { k: 'spot' };
      });
    }
    if (stl) add(L, () => this.xf(stl, 'thief'));
    if (v === 'pick' || v === 'bad') {
      add(T(0), () => { this.label = pid ? { pid, t: 2 } : null; const st = this.P(stl); if (st && tgt) { const a = A(); if (a) this.go(st, (a.x + tgt.x) / 2 + s * 2.5, (a.d + tgt.d) / 2, JOG); this.label2 = { pid: st.pid, t: 2 }; } });
      add(L - 0.5, () => {
        const a = A(), st = this.P(stl);
        if (!a || !tgt) return;
        this.setPose(a, 'pass', 0.3);
        if (v === 'pick' && st) {
          // he jumps the lane where it passes closest to him (he was guarding the receiver, a step off toward the ball)
          const bp = this.ballPos(), lx = tgt.x - bp.x, ld = tgt.d - bp.d, ll = lx * lx + ld * ld || 1;
          const u = Math.max(0.35, Math.min(0.9, ((st.x - bp.x) * lx + (st.d - bp.d) * ld) / ll));
          const ix = bp.x + lx * u, id = bp.d + ld * u;
          // the ball and the thief get there together: a long dive means a slower, lofted pass (it is why he can read it)
          const reach = hyp(st.x - ix, st.d - id) / (SPRINT * 1.2);
          const fl = Math.max(0.3, Math.sqrt(ll) * u / 62, Math.min(0.62, Math.max(0.12 + Math.sqrt(ll) * u / 45, reach + 0.05)));
          this.go(st, ix, id, SPRINT * 1.2); st.beh = { k: 'spot' };
          this.flyBall(ix, id, 4.2, 4.8, fl, () => { if (this.P(stl)) this.give(stl); }, stl ?? undefined); if (this.sk(stl, 'stl') >= 0.78) { this.setPose(st, 'swipe', 0.45); if (this.traits(stl).ath >= 0.75) st.ghost = this.v + 0.7; } }   // a great thief dives into the lane
        else { const bp = this.ballPos(), outD = tgt.d < 25 ? -5 : WID + 5; this.flyBall(tgt.x - s * 5, outD, 3, 9, Math.max(0.55, hyp(tgt.x - s * 5 - bp.x, outD - bp.d) / 58)); this.jump(tgt, 1.8, 0.5, 'reb'); }
      });
    }
    add(L, () => {
      const st = this.P(stl);
      if (v === 'strip' && st) {
        // the ball pops loose and he scoops it up
        const a = A(); const bx = (a?.x ?? st.x) - s * 2, bd = (a?.d ?? st.d) + (r() - 0.5) * 3;
        this.flyBall(bx, bd, 0.6, 3, 0.35, () => { this.give(stl); });
        this.go(st, bx, bd, SPRINT); this.sayAt(stl, this.sk(stl, 'stl') >= 0.78 ? 'PICKPOCKET!' : 'STRIPPED!', '#ffd34d', 1.3);
      } else if (v === 'pick' && st) { if (hyp(st.x - this.ball.x, st.d - this.ball.d) > 3) this.pickup = { pid: st.pid }; else this.give(stl); this.sayAt(stl, this.sk(stl, 'stl') >= 0.78 ? 'PICKED OFF!' : 'STEAL!', '#ffd34d', 1.3); }
      else if (v === 'travel') { this.sayAt(pid, 'TRAVELING', '#ffd34d', 1.2); this.ball.holder = null; this.ball.z = 3; }
      else if (v === 'clock') { this.say('SHOT CLOCK VIOLATION', '#ff6b6b', true, 1.5); this.ball.holder = null; }
      else if (v === 'three') this.sayAt(pid, '3 SECONDS', '#ffd34d', 1.3);
      else if (v === 'dbl') { this.sayAt(pid, 'DOUBLE DRIBBLE', '#ffd34d', 1.3); this.ball.holder = null; this.ball.z = 3; }
      else if (v === 'backcourt') this.sayAt(pid, 'BACKCOURT', '#ffd34d', 1.2);
      else if (v === 'screen') {
        const a = A(), d = this.defOf(this.ball.holder); if (d) { this.setPose(d, 'stumble', 0.7); d.tx = d.x - s * 1.5; d.td = d.d; }
        this.sayAt(pid, 'ILLEGAL SCREEN', '#ffd34d', 1.4); void a;
      }
      else if (v === 'charge') {
        const dr = this.P(md), a = A();
        if (dr) { this.setPose(dr, 'fall', 1.1); dr.next = ['stand', 0.2]; if (a) { dr.tx = dr.x + Math.sign(dr.x - a.x) * 1.5; dr.td = dr.d; } }
        if (a) { this.setPose(a, 'stumble', 0.6); a.vx *= 0.2; a.vd *= 0.2; a.tx = a.x; a.td = a.d; }
        this.sayAt(md, 'CHARGE!', '#ffd34d', 1.4);
        if (a) { this.ball.holder = a.pid; this.flyBall(a.x + this.dir(off) * 2, a.d + 1, 0.5, 4, 0.5); }
      }
      else { this.sayAt(pid, v === 'bad' ? 'BAD PASS' : 'OUT OF BOUNDS', '#ffd34d', 1.2); if (v === 'oob') this.flyBall(this.ball.x, this.ball.d < 25 ? -4 : WID + 4, 0.5, 3, 0.4); }
      // the other team takes over; their guards leak out on a steal
      if (st && (v === 'strip' || v === 'pick')) for (const p of this.on(other(off))) if (p !== st && this.posN(p.pid) <= 2.5) this.go(p, 47 - s * 8, p.d, RUN);
    });
  }

  // ------------------------------------------------------------ fouls
  private planFoul(k: number, L: number, add: Add, r: () => number) {
    const items = this.tl!.items, it = items[k], e = it.e;
    const fouler = this.pidOf(e, 'pf');
    if (e.q) return;
    const next = items[k + 1]?.e;
    const shooter = next && (next.k === 'ft' || next.k === 'ftm') ? this.pidOf(next, 'fta') : null;
    const prev = items[k - 1]?.e;
    const nm = (p: string | null | undefined) => (p ? lastOf(this.o.names[p] ?? '') : '');
    const n = e.txt.match(/\((\d+)\)/)?.[1];
    if (n === '6' && !e.q) add(L, () => { this.sayAt(fouler, 'FOULED OUT', '#ff8a7a', 1.8); if (e.s === 'a') { this.cheer = Math.max(this.cheer, 1.2); this.cheerSide = 'h'; } });
    if (fouler && /^Intentional/.test(e.txt)) this.notes.set(k, `${nm(fouler)} fouls ${shooter ? nm(shooter) : 'at once'} to stop the clock${n === '6' ? ' – and he has fouled out' : ''}`);
    else if (fouler) this.notes.set(k, prev && isShot(prev.k) && prev.k.startsWith('make') && shooter ? `${nm(fouler)} fouls ${nm(shooter)} on the make – and one!${n ? ` (${n} fouls)` : ''}`
      : shooter ? `${nm(fouler)} fouls ${nm(shooter)}${prev && isShot(prev.k) ? ' on the shot' : ' on the drive'}${n ? ` – his ${n}${n === '1' ? 'st' : n === '2' ? 'nd' : n === '3' ? 'rd' : 'th'} foul${n === '6' ? ', he is out of the game' : ''}` : ''}`
      : `Foul on ${nm(fouler)}${n ? ` (${n})` : ''}`);
    if (!it.live || it.g1 - it.g0 <= 0) {
      if (prev && isShot(prev.k) && prev.k.startsWith('make') && shooter) add(0.05, () => { const f = this.P(fouler); if (f) this.setPose(f, 'stance', 0.8); });
      else add(0.05, () => this.sayAt(fouler, 'FOUL', '#ffd34d', 1.0));
      return;
    }
    const off = this.possSide(k), def = other(off), B = this.basket(off), s = this.dir(off);
    if (e.txt.startsWith('Intentional')) {
      // hack-a-Shaq: a big who cannot handle it is not given the ball to be fouled – the guards bring it in and he is grabbed away from it
      const offBall = !!shooter && !(e.p >= 4 && e.c < 120) && this.posN(shooter) >= 4 && this.sk(shooter, 'handle') < 0.62;
      const P = offBall ? this.possession(k, L, 0.9, null, add, r, { quick: true }) : this.possession(k, L, 0.9, shooter, add, r, { receiver: shooter, quick: true });
      add(0, () => this.call(def, `${this.abbr(def)} foul to stop the clock`));
      const chase = () => { const f = this.P(fouler); if (f && shooter) { f.beh = { k: 'mark', pid: shooter, dist: 0.6 }; f.stun = 0; } };
      for (const t of [0.1, P.tD, P.tD + 0.3, L - 0.9, L - 0.5]) if (t < L) add(Math.max(0, t), chase);   // he goes for his man at once (and keeps at it whatever the defence is told): no foul from 30 feet away
      // the man they want: once the ball is in, he slows up and protects it – they foul him right away (off the ball: he just jogs up)
      const hold = () => { const a = this.P(shooter), f = this.P(fouler); if (!a || !f) return; if (hyp(f.x - a.x, f.d - a.d) < 9 || this.ball.holder === a.pid) { a.beh = { k: 'spot' }; this.go(a, a.x + (a.vx * 0.15), a.d + (a.vd * 0.15), WALK); if (this.ball.holder === a.pid) this.setPose(a, 'protect', 0.8); } };
      for (const t of [P.tD + 0.1, P.tD + 0.5, L - 0.6, L - 0.3]) if (t < L) add(Math.max(0, t), hold);
      // he knows it is coming: once he has the ball he does not run away from it
      if (!offBall) for (let t = 0.5; t < L - 0.7; t += 0.2) add(t, () => { const a = this.P(shooter); if (a && this.ball.holder === a.pid) { a.beh = { k: 'spot' }; this.go(a, a.x + s * 3, a.d, WALK * 1.4); } chase(); });
      add(L, () => {
        const f = this.P(fouler), a = this.P(shooter);
        if (f && a) this.flag('ifoul', f, `${hyp(f.x - a.x, f.d - a.d).toFixed(1)} ft from ${this.o.names[a.pid]}`);
        // the whistle when he gets his hands on him – if he is not there yet he keeps coming (the walk to the line has time to spare)
        if (f && a && hyp(f.x - a.x, f.d - a.d) > 3.5) { this.pendFoul = { f: f.pid, a: a.pid, side: off, until: this.v + 1.6 }; return; }
        this.sayAt(fouler, 'INTENTIONAL FOUL', '#ffd34d', 1.3); this.setPose(this.P(shooter), 'rest', 0.6);
      });
      return;
    }
    if (!shooter) {
      // a reach on the ball out on the floor: his own man has it, he slaps at it and gets the arm; the ball comes in from the side
      const j = this.ord(def).findIndex(p => p.pid === fouler), man = this.ord(off)[j]?.pid ?? null;
      const P = this.possession(k, L, 1.2, man, add, r);
      const A = () => this.P(this.ball.holder) ?? this.P(man), F = () => this.P(fouler);
      add(P.tD, () => { const a = A(), f = F(); if (!a || !f || a.side === f.side) return; f.beh = { k: 'mark', pid: a.pid, dist: 1.3 }; f.stun = 0; this.label2 = { pid: f.pid, t: 1.4 }; if (hyp(a.x - B.x, a.d - B.d) > 9) this.go(a, a.x + s * 5, a.d + (a.d < 25 ? 2 : -2), JOG); });
      add(L - 0.3, () => { const a = A(), f = F(); if (!f) return; if (a) f.face = Math.sign(a.x - f.x) || f.face; this.setPose(f, 'poke', 0.4); });
      add(L, () => {
        const a = A(); this.sayAt(fouler, 'FOUL', '#ffd34d', 1.1);
        for (const p of this.players.values()) if (p.beh.k !== 'spot' || p === a) { p.beh = { k: 'spot' }; p.tx = p.x + p.vx * 0.25; p.td = Math.max(1, Math.min(WID - 1, p.d + p.vd * 0.25)); }   // the whistle: everybody pulls up
        if (a) { a.vx *= 0.4; a.vd *= 0.4; this.setPose(a, 'gather', 0.5); }
      });
      return;
    }
    // shooting foul on a drive
    const P = this.possession(k, L, 1.8, shooter, add, r);
    const T = (x: number) => P.tD + x * P.sc;
    add(T(0), () => {
      const a = this.P(shooter); if (!a) return;
      this.go(a, B.x - s * 5, 25 + (r() - 0.5) * 8, SPRINT / P.sc);
      const f = this.P(fouler); if (f) f.beh = { k: 'mark', pid: a.pid, dist: 1.2 };
      this.label = { pid: a.pid, t: 1.6 }; if (f) this.label2 = { pid: f.pid, t: 1.6 };
    });
    add(L - 0.35, () => { const a = this.P(shooter); this.jump(a, 1.9, 0.66, 'shoot'); const f = this.P(fouler); this.jump(f, 1.7, 0.66); });
    add(L, () => {
      this.sayAt(fouler, 'FOUL', '#ffd34d', 1.1);
      // the contact: the defender's arm comes down, the shooter is knocked off balance
      const f = this.P(fouler), a = this.P(shooter);
      if (f) { this.setPose(f, 'block', 0.4); if (a) f.face = Math.sign(a.x - f.x) || f.face; }
      if (a) { this.setPose(a, 'stumble', 0.7); a.vx *= 0.3; a.vd *= 0.3; }
      this.flyBall(B.x - s * 2, 25 + (r() - 0.5) * 6, 0, 8, 0.5);
    });
  }

  // ------------------------------------------------------------ free throws
  private planFt(k: number, L: number, add: Add, r: () => number) {
    const items = this.tl!.items, e = items[k].e;
    const side = e.s as Side, B = this.basket(side), s = this.dir(side);
    const sh = this.pidOf(e, 'fta');
    const made = e.k === 'ft';
    const last = this.tl!.lastFt(k);
    const next = items[k + 1]?.e;
    const fm = /(\d)\/(\d)/.exec(e.txt), firstFt = fm ? fm[1] === '1' : !items[k - 1] || (items[k - 1].e.k !== 'ft' && items[k - 1].e.k !== 'ftm');
    if (items[k].pre) this.early(items[k].pre!, () => this.ftFormation(side, sh, JOG));
    add(0, () => { const sp = this.P(sh), far = sp ? hyp(sp.x - (B.x - s * FT_REL), sp.d - 25) : 0; this.ftFormation(side, sh, firstFt ? (far > 30 ? RUN : far > 16 ? JOG : WALK + 1.5) : WALK);   // (a dead ball: nobody sprints to the line)
      if (this.ball.holder !== sh) { const p = this.P(sh), of = !this.ff && this.arena ? this.crew?.under(B.x) : null;
      if (p && of && hyp(of.x - B.x, of.d - 21) < 22) {
        // the official under the basket collects the ball and bounces it to the shooter
        const rx = B.x + s * 1.2, rd = 21.2, from = this.ballPos(), d1 = Math.max(0.5, Math.min(0.8, 0.25 + hyp(from.x - rx, from.d - rd) / 45)), z0 = this.ball.z;
        const hand = () => { const q = this.P(sh); if (!q) return; of.pose = 'pass'; of.pt = 0.35; of.next = []; of.face = -s; of.view = 'side'; this.ball.fly = { x0: of.x - s * 1.2, d0: of.d, z0: 4.2, x1: q.tx, d1: q.td, z1: 4, peak: 4.6, t: 0, dur: Math.max(0.35, Math.min(0.55, L - 1.55 - d1 - 0.22)), bounce: true, done: () => this.give(sh), to: sh ?? undefined }; };
        this.ball.holder = null;
        this.ball.fly = { x0: from.x, d0: from.d, z0, x1: rx - s * 1.2, d1: rd, z1: 4.2, peak: 5.5 + Math.max(0, hyp(from.x - rx, from.d - rd) - 14) * 0.12, t: 0, dur: d1, at: () => ({ x: of.x - s * 1.2, d: of.d }), done: () => { this.ball.fly = { x0: of.x - s * 1.2, d0: of.d, z0: 4.2, x1: of.x - s * 1.2, d1: of.d, z1: 4.2, peak: 4.2, t: 0, dur: 0.22, at: () => ({ x: of.x - s * 1.2, d: of.d }), done: hand }; } };
      } else if (p) { this.ball.holder = null; this.ball.fly = { x0: this.ball.x, d0: this.ball.d, z0: this.ball.z, x1: p.x, d1: p.d, z1: 5, peak: 7 + Math.max(0, hyp(p.x - this.ball.x, p.d - this.ball.d) - 20) * 0.14, t: 0, dur: Math.max(Math.min(0.8, L * 0.3), Math.min(L * 0.5, 0.3 + hyp(p.x - this.ball.x, p.d - this.ball.d) / 38)), done: () => this.give(sh), to: sh ?? undefined }; } } this.label = sh ? { pid: sh, t: 1.6 } : null; this.hl = sh ? { pid: sh, t: L } : null; });
    // between free throws a teammate from the lane comes over to slap his hand, then goes back
    if (!firstFt) {
      add(0.05, () => {
        const p = this.P(sh); if (!p) return;
        const mate = this.on(side).filter(q => q.pid !== sh).sort((a, b) => hyp(a.x - p.x, a.d - p.d) - hyp(b.x - p.x, b.d - p.d))[0];
        if (mate && hyp(mate.x - p.x, mate.d - p.d) < 9 && L > 2.4 && r() < 0.6) { mate.five = { pid: p.pid, until: this.v + Math.max(0.6, L - 1.4), x: mate.x, d: mate.d }; this.go(mate, p.x - s * 1.5, p.d + (mate.d < p.d ? -1.5 : 1.5), RUN); }
      });
    }
    // his routine: a couple of dribbles, then he sets the ball, eyes on the rim
    add(L - 1.45, () => { const p = this.P(sh); if (p && this.ball.holder === sh) this.setPose(p, 'gather', 0.68); });
    add(L - 1.0, () => { const p = this.P(sh); if (p) { this.give(sh); if (p.pose !== 'gather') this.setPose(p, 'gather', 0.2); } });
    add(L - 0.8, () => { const p = this.P(sh); if (p) { this.give(sh); const bad = this.sk(sh, 'shoot') < 0.36; this.jump(p, bad ? 0.25 : 0.6, 0.45, bad ? 'shootlow' : 'shoot'); } });
    add(L - 0.6, () => this.setPose(this.P(sh), 'follow', 0.6));
    add(L - 0.65, () => this.flyBall(B.x, B.d, 10.2, 14, 0.62));
    if (last && !made) add(L - 0.4, () => { for (const p of [...this.on('h'), ...this.on('a')]) if (p.pid !== sh && hyp(p.x - B.x, p.d - B.d) < 16) this.go(p, B.x - s * 4, 25 + (p.d - 25) * 0.4, RUN); });
    add(L, () => {
      this.rimFx = { side, made, t: 0 };
      if (made) {
        this.ball.fly = { x0: B.x, d0: B.d, z0: 10, x1: B.x, d1: B.d, z1: 0.3, peak: 10, t: 0, dur: 0.3 }; this.ball.holder = null;
        this.net[side] = 0.3; this.say('+1', '#5dff8a', false, 0.9, { x: B.x, d: B.d, z: 17 });
      } else {
        const reb = next && (next.k === 'orb' || next.k === 'drb') ? this.P(this.pidOf(next, next.k)) : null;
        const tx = reb ? B.x + (reb.x - B.x) * 0.6 : B.x - s * 6, td = reb ? B.d + (reb.d - B.d) * 0.6 : 25;
        this.ball.holder = null;
        this.ball.fly = { x0: B.x, d0: B.d, z0: 10, x1: tx, d1: td, z1: 7, peak: 12, t: 0, dur: 0.55 };
        if (reb) this.carom(items[k + 1].b - items[k + 1].a);
        this.say('MISS', '#ff6b6b', false, 0.9, { x: B.x, d: B.d, z: 17 });
      }
      if (last && made) {
        // the shooting team gets back on defence, each to his place: the guards stop the ball, the bigs protect the rim
        const back = other(side), Bb = this.basket(back), sb = this.dir(back);
        const spots = [[34, 25], [27, 12], [27, 38], [14, 15.5], [11, 34.5]];
        this.ord(side).forEach((p, i) => { const q = spots[Math.min(i, spots.length - 1)]; this.go(p, Bb.x - sb * q[0], q[1], RUN); });
      }
    });
  }

  // ------------------------------------------------------------ drawing
  private px(x: number, y: number, w: number, h: number, c: string) { this.ctx.fillStyle = c; this.ctx.fillRect(Math.round(x), Math.round(y), w, h); }
  private line(pts: [number, number][], c: string) {
    const ctx = this.ctx;
    ctx.fillStyle = c;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let j = 0; j <= n; j++) ctx.fillRect(Math.round(x0 + (x1 - x0) * j / n), Math.round(y0 + (y1 - y0) * j / n), 1, 1);
    }
  }
  private courtLine(f: (u: number) => [number, number], n = 40, c = '#f3efe6') {
    const pts: [number, number][] = [];
    for (let i = 0; i <= n; i++) { const [x, d] = f(i / n); const p = this.proj(x, d); pts.push([p.x, p.y]); }
    this.line(pts, c);
  }

  draw(time: number) {
    const ctx = this.ctx;
    const Zz = this.z;
    const kk = S * Zz * this.R;
    ctx.setTransform(kk, 0, 0, kk, -this.camX * kk, -this.camY * kk);
    if (time - this.resT > 1.5) { this.resT = time; const Q = this.resQ(), want = this.toon ? 2 : Q; if (want !== this.R || (this.arena && this.z !== this.wantZ())) this.setStyle(this.arena ? 'arena' : 'classic'); }   // the window was resized
    if (this.arena) { this.drawArena(time); return; }
    if (BOARD) { this.drawBoard(time); return; }
    // arena
    this.px(0, 0, VW, VH, '#141821');
    this.px(0, 0, VW, 17, '#0c0f15');
    // crowd
    for (const c of this.crowd) {
      const jump = this.cheer > 0 ? Math.max(0, Math.sin(time * 14 + c.ph)) * 2 * Math.min(1, this.cheer) : Math.sin(time * 1.5 + c.ph) > 0.97 ? 1 : 0;
      this.px(c.x, c.y - jump, 2, 2, c.c);
      this.px(c.x, c.y + 2 - jump, 2, 1, '#0d1016');
    }
    // ad board
    this.px(0, FAR_Y - 12, VW, 9, '#1b2433');
    const hc = this.tc('h');
    for (let x = 0; x < VW; x += 40) this.px(x + 4, FAR_Y - 10, 30, 5, x % 80 ? hc[1] : hc[0]);
    this.px(0, FAR_Y - 3, VW, 3, '#0b0e14');
    // floor
    for (let y = FAR_Y; y <= NEAR_Y + 10; y++) {
      const t = (y - FAR_Y) / (NEAR_Y - FAR_Y);
      const l = FAR_L + t * (NEAR_L - FAR_L) - 18, r = FAR_R + t * (NEAR_R - FAR_R) + 18;
      const plank = Math.floor((y - FAR_Y) / 3) % 2;
      this.px(Math.max(0, l), y, Math.min(VW, r) - Math.max(0, l), 1, plank ? '#c98d4f' : '#c2864a');
      if ((y + Math.floor(t * 7)) % 5 === 0) for (let x = (y * 37) % 23; x < VW; x += 23) this.px(x, y, 4, 1, '#b57b43');
    }
    this.px(0, NEAR_Y + 11, VW, VH - NEAR_Y - 11, '#1a1f2b');
    // paint
    for (const side of ['h', 'a'] as const) {
      const B = this.basket(side), s = this.dir(side);
      for (let d = 17; d <= 33; d += 0.5) {
        const a = this.proj(B.x + s * 5.25, d), b2 = this.proj(B.x + s * 5.25 - s * 19, d);
        const x0 = Math.min(a.x, b2.x), x1 = Math.max(a.x, b2.x);
        this.px(x0, a.y, x1 - x0, 1, side === 'h' ? '#a8683a' : '#a8683a');
      }
    }
    // lines
    this.courtLine(u => [u * LEN, 0], 60); this.courtLine(u => [u * LEN, WID], 60);
    this.courtLine(u => [0, u * WID], 30); this.courtLine(u => [LEN, u * WID], 30);
    this.courtLine(u => [47, u * WID], 30);
    this.courtLine(u => [47 + 6 * Math.cos(u * 6.283), 25 + 6 * Math.sin(u * 6.283)], 50);
    for (const side of ['h', 'a'] as const) {
      const B = this.basket(side), s = this.dir(side);
      const base = B.x + s * 5.25;
      this.courtLine(u => [base - s * 19 * u, 17]); this.courtLine(u => [base - s * 19 * u, 33]);
      this.courtLine(u => [base - s * 19, 17 + 16 * u], 20);
      this.courtLine(u => [base - s * 19 - s * 6 * Math.cos(u * Math.PI - Math.PI / 2), 25 + 6 * Math.sin(u * Math.PI - Math.PI / 2)], 30);
      this.courtLine(u => [base - s * 14 * u, 3]); this.courtLine(u => [base - s * 14 * u, 47]);
      const a0 = Math.asin(22 / 23.75);
      this.courtLine(u => { const a = -a0 + 2 * a0 * u; return [B.x - s * 23.75 * Math.cos(a), 25 + 23.75 * Math.sin(a)]; }, 60);
    }
    // recent shots on the floor: dot = made, cross = missed (fade out)
    for (const m of this.marks) {
      const q = this.proj(m.x, m.d);
      ctx.globalAlpha = Math.max(0, 1 - m.t / 9) * 0.95;
      const c = m.side === 'h' ? '#ffffff' : this.tc('a')[0];
      if (m.made) {
        this.px(q.x - 2, q.y - 1, 5, 3, '#0b0d12'); this.px(q.x - 1, q.y - 2, 3, 5, '#0b0d12');
        this.px(q.x - 1, q.y - 1, 3, 3, '#3ddc6e');
        this.px(q.x, q.y, 1, 1, c);
      } else {
        for (let i = -2; i <= 2; i++) { this.px(q.x + i, q.y + i, 1, 1, '#ff4d4d'); this.px(q.x + i, q.y - i, 1, 1, '#ff4d4d'); }
      }
      ctx.globalAlpha = 1;
    }
    // center logo dot
    const cc = this.proj(47, 25);
    this.px(cc.x - 3, cc.y - 1, 7, 3, hc[0]);
    // far basket stanchions first (behind players)
    this.drawBasket('a', time); this.drawBasket('h', time);
    // shadows + players sorted by depth
    const list = [...this.players.values()].sort((p, q) => p.d - q.d);
    const b = this.ball;
    const bs = this.proj(b.x, b.d);
    let ballDrawn = false;
    for (const p of list) {
      if (!ballDrawn && b.d < p.d) { this.drawBall(); ballDrawn = true; }
      this.drawPlayer(p, time);
    }
    // shot trail
    for (const q of this.trail) { ctx.globalAlpha = Math.max(0, 0.7 - q.t * 1.4); this.px(q.x, q.y - 1, 1, 1, '#ffd9a8'); }
    ctx.globalAlpha = 1;
    if (!ballDrawn) this.drawBall();
    void bs;
    // rim feedback
    if (this.rimFx) {
      const B = this.basket(this.rimFx.side), r = this.proj(B.x, B.d, 10);
      const u = this.rimFx.t / 0.7;
      if (this.rimFx.made) {
        ctx.globalAlpha = 1 - u;
        const rad = 3 + u * 9;
        for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; this.px(r.x + Math.cos(a) * rad, r.y + 2 + Math.sin(a) * rad * 0.6, 1, 1, '#5dff8a'); }
        ctx.globalAlpha = 1;
      } else if (Math.floor(this.rimFx.t * 12) % 2 === 0) this.px(r.x - 4, r.y - 1, 9, 2, '#ff4d4d');
    }
    // ball handler marker
    if (b.holder && !b.fly) {
      const p = this.players.get(b.holder);
      if (p) { const q = this.proj(p.x, p.d); const yy = q.y - 21 + Math.round(Math.sin(time * 6)); this.px(q.x - 1, yy, 3, 1, '#ffd34d'); this.px(q.x, yy + 1, 1, 1, '#ffd34d'); }
    }
    // labels
    if (this.label) {
      const p = this.players.get(this.label.pid);
      if (p) this.text(surname(this.o.names[p.pid] ?? ''), this.proj(p.x, p.d).x, this.proj(p.x, p.d).y - 24, '#ffffff', 7, true);
    }
    if (this.label2 && this.label2.pid !== this.label?.pid) {
      const p = this.players.get(this.label2.pid);
      if (p) this.text(surname(this.o.names[p.pid] ?? ''), this.proj(p.x, p.d).x, this.proj(p.x, p.d).y + 5, '#ffb0b0', 6, true);
    }
    // floaters: anchored ones rise above their spot, the rest in the middle of the court
    for (const o of this.placeFloaters((x, d, z) => this.proj(x, d, z), 0, 8, this.camX + 18, this.camX + VW / this.z - 30, this.camY + 24, 9)) this.text(o.f.text, o.x, o.y, o.f.color, o.f.big ? 13 : 9, true, o.alpha);
    for (const f of this.floaters) if (!f.at) { const u = f.t / f.dur; this.text(f.text, VW / 2, (f.big ? 80 : 92) - u * 10, f.color, f.big ? 16 : 8, true, 1 - Math.max(0, u - 0.7) / 0.3, true); }
    this.drawCaption();
    this.drawShotClock();
    this.drawReplay(time);
  }

  /** classic view: a small shot clock under the caption band */
  private drawShotClock() {
    if (!this.tl || !this.tl.items.length) return;
    const c = this.tl.clockAt(this.v);
    if (c.shot == null) return;
    const ctx = this.ctx;
    ctx.setTransform(this.R, 0, 0, this.R, 0, 0);
    const x = VW * S - 52, y = 17 * S + 6;
    ctx.fillStyle = c.shot <= 5 ? '#b3141b' : 'rgba(10,13,19,0.85)'; this.round(ctx, x, y, 44, 26, 6); ctx.fill();
    ctx.fillStyle = c.shot <= 5 ? '#ffffff' : '#ff9a3c'; ctx.font = `800 17px "IBM Plex Sans", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.ceil(c.shot - 1e-6)), x + 22, y + 14);
  }

  /** Top band: what is happening right now, in plain words. */
  private drawCaption(bottom = false) {
    const ctx = this.ctx;
    const c = this.caption;
    ctx.setTransform(this.R, 0, 0, this.R, 0, 0);
    const H = 17 * S;
    if (bottom) ctx.translate(0, VH * S - H);
    ctx.fillStyle = 'rgba(10,13,19,0.88)'; ctx.fillRect(0, 0, VW * S, H);
    if (!c) return;
    const fade = Math.min(1, c.t * 6);
    ctx.globalAlpha = fade;
    const side = c.side === 'h' ? this.o.home : c.side === 'a' ? this.o.away : null;
    let x = 10;
    if (side) {
      const col = side === this.o.home ? this.tc('h') : this.tc('a');
      ctx.fillStyle = col[0]; ctx.fillRect(x, 7, 44, H - 14);
      ctx.font = `600 14px "IBM Plex Sans", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff'; ctx.fillText(side.abbr, x + 22, H / 2 + 1);
      x += 54;
    }
    const isCall = c.kind === 'call';
    const good = c.kind === 'make2' || c.kind === 'make3' || c.kind === 'ft';
    const bad = c.kind === 'miss2' || c.kind === 'miss3' || c.kind === 'ftm' || c.kind === 'tov';
    if (good || bad) {
      ctx.fillStyle = good ? '#3ddc6e' : '#ff5c5c';
      ctx.font = `700 16px "IBM Plex Sans", system-ui, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(good ? '✓' : '✗', x, H / 2 + 1); x += 18;
    }
    ctx.font = `${isCall ? 'italic 600' : '500'} 15px "IBM Plex Sans", system-ui, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    let t = c.text;
    const max = VW * S - x - 10;
    while (t.length > 4 && ctx.measureText(t).width > max) t = t.slice(0, -2);
    if (t !== c.text) t = t.slice(0, -1) + '…';
    ctx.fillStyle = isCall ? '#ffd88a' : good ? '#d9ffe4' : bad ? '#ffe0e0' : '#f4efe2';
    ctx.fillText(t, x, H / 2 + 1);
    ctx.globalAlpha = 1;
    ctx.setTransform(this.R, 0, 0, this.R, 0, 0);
  }

  private drawBasket(side: 'h' | 'a', time: number) {
    const B = this.basket(side), s = this.dir(side);
    const pole = this.proj(B.x + s * 9, 25), top = this.proj(B.x + s * 9, 25, 13.5);
    this.px(pole.x - 2, pole.y - 2, 5, 3, '#2b2f38');
    this.px(pole.x - 1, top.y, 2, pole.y - top.y, '#7d8594');
    const arm = this.proj(B.x + s * 1.2, 25, 12.5);
    this.line([[pole.x, top.y + 1], [arm.x, arm.y]], '#7d8594');
    // backboard
    const bb1 = this.proj(B.x + s * 1.2, 22, 13.5), bb2 = this.proj(B.x + s * 1.2, 28, 9.5);
    this.px(Math.min(bb1.x, bb2.x) - 1, bb1.y, 3, bb2.y - bb1.y + 1, '#e8eef6');
    this.px(Math.min(bb1.x, bb2.x) - 1, bb1.y, 3, 1, '#c33');
    // rim + net
    const r = this.proj(B.x, B.d, 10);
    this.px(r.x - 3, r.y, 7, 1, '#ff6a1a');
    const sway = this.net[side] > 0 ? Math.round(Math.sin(time * 40)) : 0;
    for (let i = 0; i < 4; i++) this.px(r.x - 3 + i * 2 + (i > 1 ? sway : 0), r.y + 1, 1, 4 - (i % 2), '#f2f2f2');
    this.px(r.x - 2 + sway, r.y + 4, 5, 1, '#f2f2f2');
  }

  private drawBall() {
    const b = this.ball;
    const g = this.proj(b.x, b.d), p = this.proj(b.x, b.d, b.z);
    this.px(g.x - 1, g.y, 3, 1, 'rgba(0,0,0,0.35)');
    this.px(p.x - 1, p.y - 2, 3, 3, '#e8762c');
    this.px(p.x, p.y - 2, 1, 3, '#7a3510');
    this.px(p.x - 1, p.y - 2, 1, 1, '#f5a25c');
  }

  private drawPlayer(p: PSprite, time: number) {
    const s = this.proj(p.x, p.d);
    const x = Math.round(s.x), y = Math.round(s.y);
    if (this.hl?.pid === p.pid) { this.px(x - 5, y - 1, 11, 1, '#ffd34d'); this.px(x - 4, y + 1, 9, 1, '#ffd34d'); this.px(x - 6, y, 1, 1, '#ffd34d'); this.px(x + 5, y, 1, 1, '#ffd34d'); }
    const [prim, sec] = this.tc(p.side);
    const jersey = p.side === 'h' ? '#f4f4f4' : prim, trim = p.side === 'h' ? prim : sec;
    const shorts = p.side === 'h' ? '#f4f4f4' : prim;
    const sp = Math.hypot(p.vx, p.vd);
    const moving = sp > 1.5;
    const step = moving ? Math.floor(time * (6 + sp * 0.5) + hash01(p.pid) * 4) % 2 : 0;
    const pose = this.poseOf(p);
    const jumpZ = Math.round(p.z * s.sc * 0.9);
    this.px(x - 3, y, 7, 1, 'rgba(0,0,0,0.35)');
    const Y = y - jumpZ;
    // legs + shoes
    this.px(x - 2, Y - 4 + (step ? 1 : 0), 2, 3 - (step ? 1 : 0), p.skin);
    this.px(x + 1, Y - 4 + (step ? 0 : 1), 2, 3 - (step ? 0 : 1), p.skin);
    this.px(x - 2, Y - 1, 2, 1, '#fafafa'); this.px(x + 1, Y - 1, 2, 1, '#fafafa');
    // shorts
    this.px(x - 3, Y - 7, 6, 3, shorts);
    this.px(x - 3, Y - 7, 6, 1, trim);
    // jersey
    this.px(x - 3, Y - 12, 6, 5, jersey);
    this.px(x - 3, Y - 12, 1, 5, trim); this.px(x + 2, Y - 12, 1, 5, trim);
    // arms
    if (pose === 'shoot' || pose === 'jump' || pose === 'celebrate') { this.px(x - 3, Y - 16, 1, 4, p.skin); this.px(x + 2, Y - 16, 1, 4, p.skin); }
    else if (pose === 'stance') { this.px(x - 5, Y - 10, 2, 1, p.skin); this.px(x + 3, Y - 10, 2, 1, p.skin); }
    else { this.px(x - 4, Y - 11, 1, 4, p.skin); this.px(x + 3, Y - 11, 1, 4, p.skin); }
    // head + hair
    this.px(x - 1, Y - 15, 3, 3, p.skin);
    if (p.hair) this.px(x - 1, Y - 16, 3, 1, p.hair);
  }

  // ------------------------------------------------------------ the board
  /** the floor from above, drawn once at the canvas' resolution */
  private boardFloor() {
    const KZ = this.canvas.width / VW * this.z;
    if (this.boardL && this.boardL.width === Math.round(VW * KZ)) return this.boardL;
    const c = document.createElement('canvas'); c.width = Math.round(VW * KZ); c.height = Math.round(VH * KZ);
    const g = c.getContext('2d')!, k = KZ;
    g.setTransform(k, 0, 0, k, 0, 0);
    const [prim, sec] = this.tc('h');
    // the same floor as in the arena, seen straight from above
    this.loadEmblem();
    g.fillStyle = '#10141c'; g.fillRect(0, 0, VW, VH);
    const X0 = BOX, Y0 = BOY, W = LEN * BSC, Hh = WID * BSC, ppf = Math.ceil(BSC * k);
    const nm = (this.o.homeName ?? this.o.home.abbr).split(' ').slice(-1)[0];
    const fl = floorTexture(ppf, ppf, { primary: prim, secondary: sec, abbr: this.o.home.abbr, name: nm, season: this.o.season ?? 2000, emblem: this.emblemOk ? this.emblemImg : null, parquet: this.o.home.tid === 'BOS', board: true });
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(fl.T, X0 - fl.MX * BSC, Y0 - fl.MD * BSC, fl.FW * BSC, fl.FD * BSC); fl.T.width = 1;
    // the light: pools of it down the middle, the corners in shade
    for (const x of [0.2, 0.5, 0.8]) { const lx = X0 + W * x, ly = Y0 + Hh * 0.46, gr = g.createRadialGradient(lx, ly, 0, lx, ly, 62); gr.addColorStop(0, 'rgba(255,248,228,0.20)'); gr.addColorStop(1, 'rgba(255,248,228,0)'); g.fillStyle = gr; g.fillRect(lx - 62, ly - 62, 124, 124); }
    { const cx = X0 + W / 2, cy = Y0 + Hh / 2; g.save(); g.translate(cx, cy); g.scale(1, 0.62); const gr = g.createRadialGradient(0, 0, 70, 0, 0, 185); gr.addColorStop(0, 'rgba(30,14,4,0)'); gr.addColorStop(1, 'rgba(30,14,4,0.36)'); g.fillStyle = gr; g.fillRect(-200, -200, 400, 400); g.restore(); }
    const P = (x: number, d: number) => [X0 + x * BSC, Y0 + d * BSC] as const;
    for (const side of ['h', 'a'] as const) {
      const B = this.basket(side), s = this.dir(side);
      // the backboard and the stanchion behind it
      const [bx0, by0] = P(B.x + s * 1.25, 22), [, by1] = P(B.x + s * 1.25, 28);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(bx0 + s * 0.6 - 0.6, by0 + 1.2, 1.2, by1 - by0);
      g.fillStyle = '#f4f4f4'; g.fillRect(bx0 - 0.5, by0, 1, by1 - by0);
      const [sx, sy] = P(B.x + s * 4.2, 25); g.fillStyle = '#2b2f38'; g.fillRect(sx - 1.4, sy - 2.2, 2.8, 4.4);
      g.fillStyle = '#c9cdd6'; g.fillRect(Math.min(bx0, sx), sy - 0.35, Math.abs(sx - bx0), 0.7);
    }
    this.boardL = c;
    return c;
  }

  /** a player's bust: the big head and the shoulders in his kit, drawn once */
  private bust(p: PSprite) {
    const key = p.pid + p.side + (this.toon ? 't' : '');
    let c = this.bustCache.get(key);
    if (c) return c;
    const lk = this.looksOf(p.pid), H = 900, HU = 2.2, U = H / 100 * HU;
    const oc = document.createElement('canvas'); oc.width = 900; oc.height = 1700;
    const h = drawAthlete(oc.getContext('2d')!, 450, 1650, { H, face: 1, pose: 'stand', ph: 0, amp: 0, air: false, kit: this.kitOf(p.side), body: lk, shorts: 0.75, font: this.font, view: 'front', headU: U, num: false } as any);
    shrinkAthleteBuffers();
    const top = h.head.y - U * 9, bot = h.head.y + U * 22, w = (bot - top) * 1.1;
    c = document.createElement('canvas'); c.width = 132; c.height = Math.round(132 * (bot - top) / w);
    const g = c.getContext('2d')!; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(oc, 450 - w / 2, top, w, bot - top, 0, 0, c.width, c.height);
    this.bustCache.set(key, c);
    return c;
  }

  private bcT = -1;
  private drawBoard(time: number) {
    const ctx = this.ctx, k = this.canvas.width / VW * this.z;
    // the camera follows the ball, a little ahead of it toward the basket it is going to
    { const b = this.ball, q = this.proj(b.x, b.d), vw = VW / this.z, vh = VH / this.z, cap = 19 / this.z;
      // half the ball, half where the ten of them are: nobody is left at the edge
      let mx = 0, md = 0, n = 0; for (const p of this.players.values()) { mx += p.x; md += p.d; n++; }
      const m = n ? this.proj(mx / n, md / n) : q, cx = (q.x + m.x) / 2, cy = (q.y + m.y) / 2 - 3;
      let tx = cx - vw / 2, ty = cy - cap - (vh - cap) / 2;
      // the ball always well inside the picture (a man with it under the caption band is no good)
      tx = Math.max(q.x - vw + 26, Math.min(q.x - 26, tx)); ty = Math.max(q.y - vh + 14, Math.min(q.y - cap - 26, ty));
      tx = Math.max(BOX - 8, Math.min(BOX + LEN * BSC + 8 - vw, tx));
      ty = Math.max(BOY - 6 - cap, Math.min(BOY + WID * BSC + 6 - vh, ty));
      const dt = this.bcT < 0 ? 1 : Math.min(0.1, Math.max(0, time - this.bcT)); this.bcT = time;
      if (Math.abs(tx - this.camX) > vw || Math.abs(ty - this.camY) > vh) { this.camX = tx; this.camY = ty; }
      else { this.camX += (tx - this.camX) * Math.min(1, dt * 2.4); this.camY += (ty - this.camY) * Math.min(1, dt * 2.4); } }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#161b24'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.boardFloor(), Math.round(-this.camX * k), Math.round(-this.camY * k));
    ctx.setTransform(k, 0, 0, k, -this.camX * k, -this.camY * k);
    // recent shots on the floor: green ring = made, red cross = missed (fade out)
    for (const m of this.marks) {
      const q = this.proj(m.x, m.d), a = Math.max(0, 1 - m.t / 9) * 0.9;
      ctx.globalAlpha = a; ctx.lineWidth = 0.8;
      if (m.made) { ctx.strokeStyle = '#2fd16a'; ctx.beginPath(); ctx.arc(q.x, q.y, 1.6, 0, 7); ctx.stroke(); }
      else { ctx.strokeStyle = '#ff4d4d'; ctx.beginPath(); ctx.moveTo(q.x - 1.4, q.y - 1.4); ctx.lineTo(q.x + 1.4, q.y + 1.4); ctx.moveTo(q.x + 1.4, q.y - 1.4); ctx.lineTo(q.x - 1.4, q.y + 1.4); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
    // the rims (the ball goes over them, players' heads too)
    const rim = (side: Side) => {
      const B = this.basket(side), q = this.proj(B.x, B.d), fx = this.rimFx?.side === side ? this.rimFx : null;
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(q.x, q.y, 0.75 * BSC, 0, 7); ctx.fill();   // the net
      ctx.strokeStyle = fx ? (fx.made ? '#5dff8a' : '#ff4d4d') : '#ff6a1a'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(q.x, q.y, 0.75 * BSC, 0, 7); ctx.stroke();
      if (fx?.made) { const u = fx.t / 0.7; ctx.globalAlpha = 1 - u; ctx.strokeStyle = '#5dff8a'; ctx.beginPath(); ctx.arc(q.x, q.y, 0.75 * BSC + u * 9, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
    };
    rim('a'); rim('h');
    const b = this.ball;
    // shadows first (all of them, under everybody)
    const list = [...this.players.values()].sort((p, q) => p.d - q.d);
    const TW = 5 * BSC;   // a bust is about five feet wide on the floor
    for (const p of list) {
      const g0 = this.proj(p.x, p.d), lift = Math.min(1, p.z / 3.5);
      { const w = TW * (1.25 + lift * 0.3), h = TW * 0.52; ctx.globalAlpha = 0.6 - lift * 0.25; ctx.drawImage(softShadow(), g0.x - w / 2 + 0.6, g0.y - h * 0.42, w, h); ctx.globalAlpha = 1; }
    }
    { const g0 = this.proj(b.x, b.d); if (!b.holder || b.fly) { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(g0.x, g0.y, 1.1 * (1 - Math.min(0.5, b.z / 30)), 0.5, 0, 0, 7); ctx.fill(); } }
    let ballDrawn = false;
    const drawLooseBall = () => {
      if (ballDrawn || (b.holder && !b.fly)) return; ballDrawn = true;
      const q = this.proj(b.x, b.d, b.z), r = 0.72 * BSC * 0.62 * (1 + Math.min(0.6, b.z / 16));
      this.boardBall(q.x, q.y, r, time);
    };
    for (const p of list) {
      if (b.d < p.d) drawLooseBall();
      this.drawToken(p, time, TW);
    }
    drawLooseBall();
    this.drawHolder(time);
    // shot trail
    for (const q of this.trail) { ctx.globalAlpha = Math.max(0, 0.6 - q.t * 1.2); ctx.fillStyle = '#ffd9a8'; ctx.fillRect(q.x - 0.3, q.y - 0.3, 0.6, 0.6); }
    ctx.globalAlpha = 1;
    // labels
    if (this.label && !(this.ball.holder === this.label.pid && !this.ball.fly)) { const p = this.players.get(this.label.pid); if (p) { const q = this.proj(p.x, p.d, p.z); this.text(surname(this.o.names[p.pid] ?? ''), q.x, q.y - TW * 1.22, '#ffffff', 7, true); } }
    // floaters
    for (const o of this.placeFloaters((x, d, z) => this.proj(x, d, z), TW * 1.2, 8, this.camX + 18, this.camX + VW / this.z - 30, this.camY + 24, 8)) this.text(o.f.text, o.x, o.y, o.f.color, o.f.big ? 12 : 7, true, o.alpha);
    for (const f of this.floaters) if (!f.at) { const u = f.t / f.dur; this.text(f.text, VW / 2, (f.big ? 80 : 92) - u * 10, f.color, f.big ? 16 : 8, true, 1 - Math.max(0, u - 0.7) / 0.3, true); }
    ctx.setTransform(S * this.R, 0, 0, S * this.R, 0, 0);
    this.drawCaption();
    this.drawShotClock();
    this.drawReplay(time);
  }

  private boardBall(x: number, y: number, r: number, time: number) {
    const ctx = this.ctx;
    const k = this.canvas.width / VW * this.z, pic = ballPic(Math.min(40, r * k * 1.05), time * 3), w = pic.width / k, h = pic.height / k;   // (drawn at the screen's sharpness)
    ctx.drawImage(pic, x - w / 2, y - h / 2, w, h);
  }

  /** one player: a bust standing on a pill with his number (gold ring around the man with the ball) */
  private drawToken(p: PSprite, time: number, TW: number) {
    const ctx = this.ctx, g0 = this.proj(p.x, p.d), sp = Math.hypot(p.vx, p.vd);
    const pose = this.poseOf(p);
    const lift = p.z * BSC * 0.32 + (sp > 4 ? Math.abs(Math.sin(time * (7 + sp * 0.35) + hash01(p.pid) * 6)) * 0.7 : 0);
    const [prim, sec] = this.tc(p.side);
    const has = this.ball.holder === p.pid && !this.ball.fly;
    // the pill under him
    const pw = TW * 0.5, ph = TW * 0.2, py = g0.y + TW * 0.02;
    if (has || this.hl?.pid === p.pid) {
      ctx.fillStyle = 'rgba(255,211,77,0.4)'; ctx.beginPath(); ctx.ellipse(g0.x, py, pw * 0.85, ph * 1.05, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 0.9; ctx.stroke();
    }
    const pillC = p.side === 'h' ? prim : prim, pillE = p.side === 'h' ? '#ffffff' : sec;
    ctx.fillStyle = pillC; ctx.beginPath(); ctx.ellipse(g0.x, py, pw * 0.48, ph * 0.62, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = pillE; ctx.lineWidth = 0.35; ctx.stroke();
    const num = this.looksOf(p.pid).num;
    this.boardText(String(num ?? ''), g0.x, py + 0.1, ph * 0.95, '#ffffff');
    // the bust: tilted into his run, up in the air when he jumps
    const im = this.bust(p), w = TW * (pose === 'stance' ? 0.98 : 1), h = w * im.height / im.width;
    const tilt = Math.max(-0.22, Math.min(0.22, p.vx * 0.012)) + (pose === 'stance' ? Math.sin(time * 9 + hash01(p.pid) * 9) * 0.04 : 0);
    ctx.save(); ctx.translate(g0.x, py - ph * 0.25 - lift); ctx.rotate(tilt);
    ctx.drawImage(im, -w / 2, -h, w, h);
    ctx.restore();
    if (has) this.boardHeld = { p, x: g0.x, py, ph, w, h, lift, pose, sp };
  }

  private boardHeld: { p: PSprite; x: number; py: number; ph: number; w: number; h: number; lift: number; pose: Pose; sp: number } | null = null;
  /** the man with the ball, drawn over everybody: the ball at his side (or up on a shot) and a gold marker with his name over his head */
  private drawHolder(time: number) {
    const H = this.boardHeld; this.boardHeld = null;
    if (!H) return;
    const { p, x, py, ph, w, h, lift, pose, sp } = H, ctx = this.ctx;
    { const g0 = { x }, has = true; void has;
      const dir = (p.face ?? 1) >= 0 ? 1 : -1, r = 0.72 * BSC * 0.8;
      const shooting = ['shoot', 'shootlow', 'layup', 'dunk', 'hook', 'fade', 'jump', 'windmill', 'tomahawk'].includes(pose);
      const drib = pose === 'dribble' || sp > 3 && !shooting;
      const bx = g0.x + dir * w * 0.42, by = shooting ? py - h * 1.02 - lift : py - ph * 0.2 - (drib ? Math.abs(Math.cos(time * 9)) * h * 0.32 : h * 0.3) - lift;
      this.boardBall(shooting ? g0.x + dir * w * 0.15 : bx, by, r, time);
    }
    // the marker: a gold arrow bobbing over his head, his name on it
    const top = py - ph * 0.25 - lift - h - 1.2 - Math.abs(Math.sin(time * 4)) * 1.2;
    ctx.fillStyle = '#ffd34d'; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 0.35;
    ctx.beginPath(); ctx.moveTo(x - 2.4, top - 2.8); ctx.lineTo(x + 2.4, top - 2.8); ctx.lineTo(x, top); ctx.closePath(); ctx.fill(); ctx.stroke();
    const nm = surname(this.o.names[p.pid] ?? ''), fs = 4.6;
    ctx.font = `800 ${fs}px "IBM Plex Sans", system-ui, sans-serif`;
    const tw = ctx.measureText(nm).width + 3.2, ty = top - 2.8 - fs * 0.75;
    ctx.fillStyle = 'rgba(12,15,22,0.88)'; ctx.beginPath(); (ctx as any).roundRect ? (ctx as any).roundRect(x - tw / 2, ty - fs * 0.72, tw, fs * 1.44, 1.6) : ctx.rect(x - tw / 2, ty - fs * 0.72, tw, fs * 1.44); ctx.fill();
    ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 0.4; ctx.stroke();
    this.boardText(nm, x, ty + 0.15, fs, '#ffd34d');
  }

  private boardText(t: string, x: number, y: number, size: number, color: string) {
    const ctx = this.ctx;
    ctx.font = `800 ${size}px "IBM Plex Sans", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = size * 0.18; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.strokeText(t, x, y);
    ctx.fillStyle = color; ctx.fillText(t, x, y);
  }

  // ------------------------------------------------------------ arena mode
  /** buffer pixels per view unit */
  private get K() { return this.z * S * this.Rw; }
  private loadEmblem() {
    // the home team's emblem for the centre circle and the boards (an SVG image: the floor waits a moment for it)
    if (!this.emblemImg && typeof Image !== 'undefined') {
      const im = new Image();
      im.onload = () => { this.emblemOk = true; this.courtL = null; this.standsL = null; this.endsL = null; this.boardL = null; };
      im.src = emblemURL(this.o.home.tid, this.o.home.abbr, this.o.homeName ?? this.o.home.abbr, this.tc('h'));
      this.emblemImg = im;
      // the lettering's typeface: painted again once it is there
      const f = (document as any).fonts;
      try { if (f && !f.check(`700 20px "Barlow Condensed"`)) f.load(`700 20px "Barlow Condensed"`).then((r: any[]) => { if (r?.length) { this.courtL = null; this.standsL = null; this.endsL = null; this.sideL = null; this.boardL = null; } }).catch(() => {}); } catch { /* optional */ }
    }
  }
  private layers() {
    if (typeof document === 'undefined') return;
    const [p, s2] = this.tc('h');
    const name = (this.o.homeName ?? this.o.home.abbr).split(' ').slice(-1)[0];
    this.loadEmblem();
    const em = this.emblemOk ? this.emblemImg : null;
    if (!this.courtL) this.courtL = renderCourt(this.K, { primary: p, secondary: s2, abbr: this.o.home.abbr, name, season: this.o.season ?? 2000, emblem: em, parquet: this.o.home.tid === 'BOS' });
    if (!this.standsL) this.standsL = renderStands(this.K, { primary: p, secondary: s2, label: name.toUpperCase(), abbr: this.o.home.abbr, emblem: em, season: this.o.season, po: this.o.occ ? (this.o.occ.finals ? 'THE FINALS' : 'PLAYOFFS') : undefined });
    if (!this.endsL) this.endsL = ([-1, 1] as const).map(s => renderEnd(this.K, s, { primary: p, secondary: s2, label: name.toUpperCase(), emblem: em, po: this.o.occ ? (this.o.occ.finals ? 'THE FINALS' : 'PLAYOFFS') : undefined }));
    if (!this.glossL) this.glossL = renderGloss(p);
    if (!this.sideL) this.sideL = this.renderCourtside();
  }
  private drawLayer(L: { img: HTMLCanvasElement; x0: number; y0: number }, img = L.img) {
    const K = this.K;
    this.ctx.drawImage(img, Math.round((L.x0 - this.camX) * K), Math.round((L.y0 - this.camY) * K));
  }

  /** The LED boards along the far side: pages in turn, sliding over one another; one for a loud house. */
  private drawBoards(time: number) {
    const L = this.standsL; if (!L) return;
    const g = this.ctx, K = this.K, x = Math.round((L.x0 - this.camX) * K), y = Math.round((L.ledY - this.camY) * K), h = L.led[0].height;
    const loud = this.cheer > 0.35 && this.cheerSide !== 'a' && !this.ff;
    if (loud) { g.drawImage(L.led[2], x, y); if (Math.sin(time * 16) > 0.2) { g.globalAlpha = 0.16; g.fillStyle = '#ffffff'; g.fillRect(0, y, this.buf!.width, h); g.globalAlpha = 1; } return; }
    const D = 13, n = Math.floor(time / D) % 2, u = Math.min(1, (time % D) / 0.7), e = u * u * (3 - 2 * u);
    if (e >= 1) { g.drawImage(L.led[n], x, y); return; }
    g.save(); g.beginPath(); g.rect(0, y, this.buf!.width, h); g.clip();
    g.drawImage(L.led[1 - n], x, y - Math.round(e * h)); g.drawImage(L.led[n], x, y + h - Math.round(e * h));
    g.restore();
  }

  private spr = new Map<string, { c: HTMLCanvasElement; x: CanvasRenderingContext2D; ox: number; oy: number; X: number; Y: number; feet?: { x: number; y: number }[]; at: number; m?: HTMLCanvasElement; mAt?: number; mG?: CanvasGradient }>();
  private frameN = 0;
  private coachPic: Partial<Record<Side, { c: HTMLCanvasElement; x: CanvasRenderingContext2D; w: number; h: number; at: number; th?: number; th0?: number }>> = {};
  /** Every player drawn once a frame on his own little canvas (with the ball in his hands), so the same picture
   *  can stand on the floor and be mirrored in it. */
  private spriteOf(p: PSprite, time: number) {
    const lk = this.looksOf(p.pid), H = this.heightPx(lk, p.d), q = this.proj(p.x, p.d), P = this.toCanvas(q.x, q.y);
    const W = Math.ceil(H * 2.1), Hh = Math.ceil(H * 1.56 + 7 * VZ * depthScale(p.d) * this.K);
    let s = this.spr.get(p.pid);
    if (!s) { const c = document.createElement('canvas'); s = { c, x: c.getContext('2d')!, ox: 0, oy: 0, X: 0, Y: 0, at: -9 }; this.spr.set(p.pid, s); }
    // a man off the ball with both feet on the floor is redrawn every other frame (he still moves on every one)
    s.X = Math.round(P.X); s.Y = Math.round(P.Y);
    const each = this.fluid && this.lod === 0 && Math.abs(p.vx) + Math.abs(p.vd) > 2;
    if (!each && this.frameN - s.at < 2 + this.lod && this.frameN > s.at && s.c.width >= W && s.c.height >= Hh && p.z < 0.05 && this.ball.holder !== p.pid && !(p.spin && p.spin > 0)) return s;
    s.at = this.frameN + (s.at === -9 ? -(this.spr.size % (2 + this.lod)) : 0);
    if (s.c.width < W || s.c.height < Hh) { s.c.width = Math.ceil(W * 1.08); s.c.height = Math.ceil(Hh * 1.08); }
    const foot = Math.ceil(H * 0.1);
    s.ox = Math.round(s.c.width / 2); s.oy = s.c.height - foot;
    const main = this.ctx;
    s.x.setTransform(1, 0, 0, 1, 0, 0); s.x.globalAlpha = 1; s.x.clearRect(0, 0, s.c.width, s.c.height);
    s.x.setTransform(1, 0, 0, 1, s.ox - s.X, s.oy - s.Y);
    this.ctx = s.x;
    try { this.drawArenaPlayer(p, time); } finally { this.ctx = main; }
    s.feet = ((p as any).feet as { x: number; y: number }[] | undefined)?.map(f => ({ x: f.x - s!.X, y: f.y - s!.Y }));
    return s;
  }
  /** His mirror image in the varnish: upside down from his feet, fading within a few feet. */
  private drawReflection(p: PSprite) {
    const s = this.spr.get(p.pid); if (!s) return;
    if (this.lod > 1) return;
    // (made small and laid over large: a varnished floor gives back a soft picture, clear at the feet and gone at the
    // waist; made anew only when he himself was)
    const g = this.ctx, f = 0.34, H = Math.round(s.oy * 0.5), W = Math.round(s.c.width * 0.72), L = Math.round((s.c.width - W) / 2), w = Math.ceil(W * f), h = Math.ceil(H * f); if (h < 2) return;
    const c = (s.m ??= document.createElement('canvas'));
    if (s.mAt !== s.at || c.width !== w || c.height !== h) {
      s.mAt = s.at; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; s.mG = undefined; }
      const m = c.getContext('2d')!; m.globalCompositeOperation = 'copy'; m.imageSmoothingEnabled = true; m.imageSmoothingQuality = this.lod ? 'low' : 'medium';
      m.setTransform(1, 0, 0, -1, 0, h); m.drawImage(s.c, L, s.oy - H, W, H, 0, 0, w, h); m.setTransform(1, 0, 0, 1, 0, 0);
      if (!s.mG) { s.mG = m.createLinearGradient(0, 0, 0, h); s.mG.addColorStop(0, 'rgba(0,0,0,0.38)'); s.mG.addColorStop(0.35, 'rgba(0,0,0,0.20)'); s.mG.addColorStop(1, 'rgba(0,0,0,0)'); }
      m.globalCompositeOperation = 'destination-in'; m.fillStyle = s.mG; m.fillRect(0, 0, w, h);
    }
    g.drawImage(c, 0, 0, w, h, s.X - s.ox + L, s.Y, W, H);
  }

  private drawArena(time: number) {
    const main = this.ctx;
    if (!this.buf && typeof document !== 'undefined') {
      this.buf = document.createElement('canvas');
      this.buf.width = VW * S * this.Rw; this.buf.height = this.vh * S * this.Rw;
    }
    if (!this.buf) return;
    const g = this.buf.getContext('2d')!;
    g.imageSmoothingEnabled = true;
    this.ctx = g;
    try {
      this.layers();
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
      g.fillStyle = '#05070c'; g.fillRect(0, 0, this.buf.width, this.buf.height);
      const K = this.K;
      // stands: seated, or on their feet in waves (two frames of it, each block of seats in its own time)
      if (this.standsL) {
        const L = this.standsL;
        const loud = this.cheerSide === 'a' ? 0 : this.cheer;   // (the road team's baskets keep them in their seats)
        {
          const cols = 40, w = Math.ceil(L.img.width / cols), x0 = Math.round((L.x0 - this.camX) * K), y0 = Math.round((L.y0 - this.camY) * K);
          for (let i = 0; i < cols; i++) {
            if (x0 + (i + 1) * w < 0 || x0 + i * w > this.buf.width) continue;
            // (between the baskets they sit, and here and there somebody stirs)
            const ph = Math.sin(time * 8.5 + i * 1.9), img = loud <= 0.15 || (loud < 0.4 && ph < 0) ? (hash01(`st${i}|${Math.floor(time / 1.7 + hash01('sp' + i))}`) < 0.45 ? L.rest : L.img) : ph > 0 ? L.cheer : L.cheer2;
            const sw = Math.min(w, L.img.width - i * w); if (sw <= 0) continue;
            g.drawImage(img, i * w, 0, sw, L.img.height, x0 + i * w, y0, sw, L.img.height);
          }
        }
      }
      if (this.courtL) this.drawLayer(this.courtL);
      this.drawBoards(time);
      // the varnish: lights mirrored in the floor, sliding against it as the camera pans
      if (this.glossL) { const L = this.glossL; g.drawImage(L.img, (L.x0 - this.camX * 0.72 - 22) * K, (L.y0 - this.camY) * K, L.w * K, L.h * K); }
      // behind the baskets: boards, photographers, and the seats rising behind them
      for (const E of this.endsL ?? []) { const ex = (E.x0 - this.camX) * K; if (ex > this.buf.width || ex + E.img.width < 0) continue; const up = this.cheerSide !== 'a' && this.cheer > 0.15 && Math.sin(time * 8.5 + E.x0) > (this.cheer < 0.4 ? 0.2 : -0.35); this.drawLayer(E, up ? E.cheer : E.img);
        if (this.cheer > 0.25 && !this.ff) E.lens.forEach((l, i) => { const h = hash01(`ph${Math.floor(time * 9)}|${i}|${E.x0}`); if (h > 0.1) return; const X = (l.x - this.camX) * K, Y = (l.y - this.camY) * K, r = 5.5 * K, f = g.createRadialGradient(X, Y, 0, X, Y, r); f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(0.14, 'rgba(235,242,255,0.7)'); f.addColorStop(1, 'rgba(220,232,255,0)'); g.fillStyle = f; g.fillRect(X - r, Y - r, 2 * r, 2 * r); }); }
      this.drawCourtside(time);
      // recent shots on the floor: a ring for a make, a cross for a miss, painted flat
      for (const m of this.marks) {
        const q = this.proj(m.x, m.d), P = this.toCanvas(q.x, q.y), r = K * 1.15 * q.sc;
        g.save(); g.globalAlpha = Math.max(0, 1 - m.t / 9) * 0.85; g.translate(P.X, P.Y); g.scale(1, 0.42); g.lineWidth = K * 0.42; g.lineCap = 'round';
        g.strokeStyle = 'rgba(10,12,16,0.55)'; const mark = () => { g.beginPath(); if (m.made) g.arc(0, 0, r, 0, Math.PI * 2); else { g.moveTo(-r, -r); g.lineTo(r, r); g.moveTo(r, -r); g.lineTo(-r, r); } g.stroke(); };
        g.lineWidth = K * 0.72; mark(); g.lineWidth = K * 0.4; g.strokeStyle = m.made ? '#37e07a' : '#ff4a4a'; mark(); g.restore();
      }
      // every player once; his mirror image and his shadow on the floor, then everything by depth (the basket's back
      // half, players, the ball, the front of the rim)
      if (this.spr.size > 16) for (const k of [...this.spr.keys()]) if (!this.players.has(k)) this.spr.delete(k);
      this.frameN++; LOD.edge = this.lod > 1 ? 0 : this.lod || this.z !== AZ ? 1 : 2;   // (on a phone the darker edge is thinner than a pixel anyway)
      for (const p of this.players.values()) this.spriteOf(p, time);
      for (const p of this.players.values()) this.drawReflection(p);
      for (const p of this.players.values()) this.drawShadow(p);
      this.drawFloorRings(time);
      this.drawBallShadow();
      const items: { d: number; f: () => void }[] = [];
      for (const side of ['a', 'h'] as const) {
        items.push({ d: 24.6, f: () => this.drawHoop(side, time, false) });
        items.push({ d: 25.4, f: () => this.drawHoop(side, time, true) });
      }
      for (const p of this.players.values()) {
        // a superstar's burst leaves an afterimage: where he was a moment ago, fading
        if (p.ghost && p.ghost > this.v && !this.ff) {
          const h = (p.hist ??= []);
          h.push({ x: p.x, d: p.d, z: p.z, face: p.face, pose: p.pose, pt: p.pt, ph: p.ph, hand: p.hand, vx: p.vx, vd: p.vd, spin: p.spin });
          if (h.length > 13) h.shift();
          for (const [back, al] of [[12, 0.12], [8, 0.2], [4, 0.3]] as [number, number][]) {
            const snap = h[h.length - 1 - back]; if (!snap) continue;
            if (Math.hypot(snap.x - p.x, snap.d - p.d) + Math.abs(snap.z - p.z) < 0.6) continue;   // standing still: nothing to trail
            items.push({ d: p.d - 0.001, f: () => this.drawGhost(p, snap, al, time) });
          }
        } else if (p.hist) p.hist = undefined;
        items.push({ d: p.d, f: () => { const s = this.spr.get(p.pid); if (!s) return;
          g.drawImage(s.c, s.X - s.ox, s.Y - s.oy); } });
      }
      const b = this.ball;
      if (!(b.holder && !b.fly)) items.push({ d: b.d + 0.01, f: () => this.drawBallArena(time) });
      for (const m of this.crew?.men ?? []) items.push({ d: m.d, f: () => this.drawRef(m, time) });
      items.sort((a, c) => a.d - c.d);
      for (const it of items) it.f();
      // the shot's trail: a comet's tail
      const tr = this.trail;
      if (tr.length > 1) {
        g.save(); g.lineCap = 'round'; g.strokeStyle = '#ffc58a';
        for (let i = 1; i < tr.length; i++) { const A = this.toCanvas(tr[i - 1].x, tr[i - 1].y), C = this.toCanvas(tr[i].x, tr[i].y); if (Math.hypot(A.X - C.X, A.Y - C.Y) > K * 14) continue; g.globalAlpha = Math.max(0, 0.42 - tr[i].t * 0.9); g.lineWidth = K * 0.75 * Math.max(0.2, 1 - tr[i].t * 1.7); g.beginPath(); g.moveTo(A.X, A.Y); g.lineTo(C.X, C.Y); g.stroke(); }
        g.restore();
      }
      if (this.rimFx) {
        const B = this.basket(this.rimFx.side), r = this.proj(B.x, B.d, 10), P = this.toCanvas(r.x, r.y), u = this.rimFx.t / 0.7;
        g.save(); g.globalAlpha = (1 - u) * 0.9; g.strokeStyle = this.rimFx.made ? '#8dffb0' : '#ff5a4a'; g.lineWidth = K * 0.4 * (1 - u * 0.6);
        g.beginPath(); g.ellipse(P.X, P.Y, K * (2.6 + u * 4.5), K * (0.8 + u * 1.5), 0, 0, Math.PI * 2); g.stroke(); g.restore();
      }
    } finally { this.ctx = main; }
    // the scene, then the light, then crisp overlays on top
    main.setTransform(1, 0, 0, 1, 0, 0);
    main.imageSmoothingEnabled = false;
    const shake = this.shake > 0 ? Math.round(Math.sin(time * 70) * this.shake * 6) : 0;
    main.drawImage(this.buf, 0, shake, this.canvas.width, this.canvas.height);
    main.imageSmoothingEnabled = true;
    this.drawLighting(time);
    const kk = S * this.z * this.R;
    main.setTransform(kk, 0, 0, kk, -this.camX * kk, -this.camY * kk);
    this.drawOverlays(time);
    this.drawConfetti(time);
    this.drawBottomBar();
    this.drawGraphics();
    this.drawReplay(time);
  }

  private faceIm = new Map<string, HTMLImageElement>();
  /** A player's portrait in a ring of his team's colour (nothing until the picture is there). */
  private portrait(g: CanvasRenderingContext2D, pid: string, cx: number, cy: number, r: number) {
    const url = this.o.looks?.[pid]?.face; if (!url || typeof Image === 'undefined') return false;
    let im = this.faceIm.get(pid);
    if (!im || (im as any).u !== url) { im = new Image(); im.src = url; (im as any).u = url; this.faceIm.set(pid, im); }
    if (!im.complete || !im.naturalWidth) return false;
    g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip(); g.drawImage(im, cx - r, cy - r, 2 * r, 2 * r); g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = Math.max(0.8, r * 0.07); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    return true;
  }

  /** "REPLAY" bug and letterbox while a replay runs */
  /** broadcast graphics: a star's line, the quarter break, the timeout */
  private drawGraphics() {
    if (!this.arena || !this.tl) return;
    const g = this.ctx;
    g.setTransform(this.R, 0, 0, this.R, 0, 0);
    const font = (w: string, px: number) => `${w} ${px}px "IBM Plex Sans", system-ui, sans-serif`;
    const fade = (t: number, dur: number) => Math.min(1, t * 5, (dur - t) * 5);
    if (this.drawIntro(font) || this.drawFinal(font)) return;
    if (this.lower) {
      const pid = this.lower.pid, ln = this.lineNow(pid);
      const side = this.o.side[pid] as Side, [col] = this.tc(side);
      const name = (this.o.names[pid] ?? '').toUpperCase();
      const reb = (ln.orb ?? 0) + (ln.drb ?? 0);
      const line = `${ln.pts ?? 0} PTS · ${reb} REB · ${ln.ast ?? 0} AST · ${ln.fgm ?? 0}/${ln.fga ?? 0} FG`;
      const a = fade(this.lower.t, 3.6), slide = (1 - Math.min(1, this.lower.t * 4)) * 40;
      g.globalAlpha = a;
      // a narrow plate in the corner: it must not hide the play
      const h = 38, x = 12 - slide, y = this.vh * S - BAR_H - h - 8, n1 = font('800', 13), n2 = font('600', 11);
      g.font = n1; const w1 = g.measureText(name).width; g.font = n2; const fp = this.o.looks?.[pid]?.face ? 34 : 0, w = Math.max(w1, g.measureText(line).width) + 28 + fp;
      const bg = g.createLinearGradient(x, 0, x + w, 0); bg.addColorStop(0, 'rgba(10,13,21,0.92)'); bg.addColorStop(1, 'rgba(10,13,21,0.66)');
      g.fillStyle = bg; this.round(g, x, y, w, h, 5); g.fill();
      g.fillStyle = col; this.round(g, x, y, 5, h, 2.5); g.fill();
      g.fillStyle = '#ffd34d'; g.font = n1; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(name, x + 14 + fp, y + 13);
      g.fillStyle = '#e8edf6'; g.font = n2; g.fillText(line, x + 14 + fp, y + 27);
      if (fp) this.portrait(g, pid, x + 27, y + h / 2 - 3, 20);
      g.globalAlpha = 1;
    }
    if (this.card && this.card.t > 0) this.drawBreak(font);
  }

  /** on a phone the picture is small: the cards take more of it */
  private bigger(g: CanvasRenderingContext2D, k: number) { const w = this.canvas.clientWidth || 640; if (w >= 520) return; const W = VW * S; g.translate(W / 2, (this.vh - VH) * S * 0.42); g.scale(k, k); g.translate(-W / 2, 0); }
  private cardMemo: { k: number; q: Record<Side, number[]>; tot: Record<Side, Record<string, number>>; pl: Record<string, Record<string, number>> } | null = null;
  /** A break in play: a timeout (who called it, the run that forced it) or the end of a quarter (the score by quarters,
   *  how the two teams have played, each side's best man so far). Up while the teams are in their huddles. */
  private drawBreak(font: (w: string, px: number) => string) {
    const C = this.card!, items = this.tl!.items, it = items[C.k]; if (!it) return;
    const g = this.ctx, e = it.e, W = VW * S, in_ = Math.min(1, C.t * 4), out = C.out != null ? Math.max(0, C.out / 0.3) : 1, ease = 1 - Math.pow(1 - in_, 3);
    const panel = (x: number, y: number, w: number, h: number) => {
      const bg = g.createLinearGradient(x, y, x, y + h); bg.addColorStop(0, 'rgba(14,18,28,0.95)'); bg.addColorStop(1, 'rgba(6,8,14,0.95)');
      g.fillStyle = bg; this.round(g, x, y, w, h, 8); g.fill();
      const edge = g.createLinearGradient(x, 0, x + w, 0); edge.addColorStop(0, this.tc('a')[0]); edge.addColorStop(0.5, '#ffffff'); edge.addColorStop(1, this.tc('h')[0]);
      g.fillStyle = edge; g.fillRect(x + 8, y, w - 16, 3);
    };
    g.save(); g.globalAlpha = Math.min(ease, out); g.translate(0, (1 - ease) * -14); g.textBaseline = 'middle';
    this.bigger(g, C.kind === 'timeout' ? 1.4 : 1.17);
    if (C.kind === 'timeout') {
      const sd = e.s === 'h' || e.s === 'a' ? e.s : null, w = 330, h = 72, x = (W - w) / 2, y = 44;
      let ph = 0, pa = 0;
      for (let i = C.k; i >= 0 && i > C.k - 60; i--) { const x2 = items[i].e; if (e.t - x2.t > 180) break; for (const d of x2.d ?? []) if (d[1] === 'pts') { if (this.o.side[d[0]] === 'h') ph += d[2]; else pa += d[2]; } }
      panel(x, y, w, h);
      const im = sd ? this.embOf(sd) : null; if (im) g.drawImage(im, x + 18, y + 16, 42, 42);
      g.textAlign = 'left'; const tx = x + (im ? 76 : 24);
      g.fillStyle = '#ffd34d'; g.font = font('800', 19); g.fillText(`TIMEOUT${sd ? ` ${this.abbr(sd)}` : ''}`, tx, y + 27);
      g.fillStyle = '#c9d2e3'; g.font = font('600', 12.5); g.fillText(`Last three minutes: ${this.o.away.abbr} ${pa}, ${this.o.home.abbr} ${ph}`, tx, y + 50);
      g.restore(); return;
    }
    if (this.cardMemo?.k !== C.k) {
      const q: Record<Side, number[]> = { h: [], a: [] }, tot: Record<Side, Record<string, number>> = { h: {}, a: {} }, pl: Record<string, Record<string, number>> = {};
      for (let i = 0; i <= C.k; i++) {
        const x2 = items[i].e; q.h[x2.p - 1] = x2.hs; q.a[x2.p - 1] = x2.as;
        for (const d of x2.d ?? []) { const sd = this.o.side[d[0]] as Side; if (!sd) continue; tot[sd][d[1]] = (tot[sd][d[1]] ?? 0) + d[2]; const o = (pl[d[0]] ??= {}); o[d[1]] = (o[d[1]] ?? 0) + d[2]; }
      }
      for (const sd of ['h', 'a'] as Side[]) q[sd] = q[sd].map((v, i) => v - (i ? q[sd][i - 1] : 0));
      this.cardMemo = { k: C.k, q, tot, pl };
    }
    const M = this.cardMemo!, n = M.q.h.length, w = 540, h = 214, x = (W - w) / 2, y = 30;
    panel(x, y, w, h);
    g.textAlign = 'center'; g.fillStyle = '#ffd34d'; g.font = font('800', 15); g.fillText(e.p === 2 ? 'HALF-TIME' : e.p === 4 ? 'ALL SQUARE – OVERTIME' : e.p > 4 ? `END OF ${e.p > 5 ? e.p - 4 : ''}OT – STILL LEVEL` : `END OF Q${e.p}`, x + w / 2, y + 20);
    // the score by quarters
    const cols = Math.max(4, n), cw = Math.min(46, 200 / cols), qx = x + w - 84 - cols * cw;
    g.font = font('700', 10); g.fillStyle = '#7f8ba3'; for (let i = 0; i < cols; i++) g.fillText(i < 4 ? `Q${i + 1}` : i === 4 ? 'OT' : `${i - 3}OT`, qx + (i + 0.5) * cw, y + 40);
    (['a', 'h'] as Side[]).forEach((sd, r) => {
      const yy = y + 60 + r * 28, im = this.embOf(sd), lead = sd === 'h' ? e.hs >= e.as : e.as >= e.hs, nm = (sd === 'h' ? this.o.homeName : this.o.awayName) ?? this.abbr(sd);
      if (im) g.drawImage(im, x + 18, yy - 12, 24, 24);
      g.textAlign = 'left'; g.fillStyle = lead ? '#ffffff' : '#a4aec2'; g.font = font('700', 14); g.fillText(nm, x + 52, yy, qx - x - 60);
      g.textAlign = 'center'; g.font = font('600', 13); g.fillStyle = '#c9d2e3'; for (let i = 0; i < cols; i++) g.fillText(i < n ? String(M.q[sd][i]) : '–', qx + (i + 0.5) * cw, yy);
      g.fillStyle = lead ? '#ffffff' : '#a4aec2'; g.font = font('800', 23); g.fillText(String(sd === 'h' ? e.hs : e.as), x + w - 44, yy);
    });
    g.fillStyle = 'rgba(255,255,255,0.09)'; g.fillRect(x + 18, y + 107, w - 36, 1);
    // side by side
    const rgb = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), far = (a: string, b: string) => { const p = rgb(a), q = rgb(b); return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]); };
    const ca = this.tc('a')[0], h0 = this.tc('h'), ch = far(ca, h0[0]) > 110 ? h0[0] : far(ca, h0[1]) > 110 ? h0[1] : '#e8edf6';
    const T = M.tot, pct = (m: number, t: number) => (t ? Math.round(100 * m / t) : 0), v = (sd: Side, k: string) => T[sd][k] ?? 0;
    const rows: [string, number, number, string][] = [['FIELD GOALS', pct(v('a', 'fgm'), v('a', 'fga')), pct(v('h', 'fgm'), v('h', 'fga')), '%'], ['THREES', v('a', 'tpm'), v('h', 'tpm'), ''], ['REBOUNDS', v('a', 'orb') + v('a', 'drb'), v('h', 'orb') + v('h', 'drb'), ''], ['TURNOVERS', v('a', 'tov'), v('h', 'tov'), '']];
    rows.filter(q => (this.o.season ?? 2000) >= 1980 || q[0] !== 'THREES').forEach(([lb, a1, h1, u], i) => {
      const yy = y + 124 + i * 23, cx = x + w / 2, bw = 74, s1 = a1 + h1 || 1;
      g.textAlign = 'center'; g.fillStyle = '#7f8ba3'; g.font = font('700', 9); g.fillText(lb, cx, yy - 5);
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(cx - bw, yy + 4, bw * 2, 3.5);
      const m = cx - bw + bw * 2 * a1 / s1; g.fillStyle = ca; g.fillRect(cx - bw, yy + 4, Math.max(0, m - cx + bw - 1), 3.5); g.fillStyle = ch; g.fillRect(m + 1, yy + 4, Math.max(0, cx + bw - m - 1), 3.5);
      g.font = font('800', 13); g.textAlign = 'right'; g.fillStyle = '#ffffff'; g.fillText(a1 + u, cx - bw - 7, yy + 2); g.textAlign = 'left'; g.fillText(h1 + u, cx + bw + 7, yy + 2);
    });
    // each side's best man so far
    const val = (o: Record<string, number>) => (o.pts ?? 0) + 0.7 * ((o.orb ?? 0) + (o.drb ?? 0)) * 0.6 + 0.7 * (o.ast ?? 0) - 0.5 * ((o.fga ?? 0) - (o.fgm ?? 0));
    for (const sd of ['a', 'h'] as Side[]) {
      const b = Object.entries(M.pl).filter(([p]) => this.o.side[p] === sd).sort((p, q2) => val(q2[1]) - val(p[1]))[0]; if (!b) continue;
      const cx = sd === 'a' ? x + 82 : x + w - 82, o = b[1];
      this.portrait(g, b[0], cx, y + 138, 21);
      g.textAlign = 'center'; g.fillStyle = '#ffd34d'; g.font = font('800', 12.5); g.fillText(surname(this.o.names[b[0]] ?? ''), cx, y + 172, 128);
      g.fillStyle = '#c9d2e3'; g.font = font('600', 11); g.fillText(`${o.pts ?? 0} pts · ${(o.orb ?? 0) + (o.drb ?? 0)} reb · ${o.ast ?? 0} ast`, cx, y + 188);
    }
    g.restore();
  }

  /** Before the tip: tonight's matchup and both starting fives. Shown over the first seconds of the broadcast. */
  private drawIntro(font: (w: string, px: number) => string) {
    const T = this.introT, D = 6.5;
    if (!this.tl || T < 0 || T > D || this.ff || this.replaying) return false;
    const g = this.ctx, a = Math.min(1, (D - T) * 2, T * 3);
    const W = VW * S, cw = 540, ch = 218, x = (W - cw) / 2, y = 28;
    g.save(); g.globalAlpha = Math.max(0, a); this.bigger(g, 1.17);
    const bg = g.createLinearGradient(x, y, x, y + ch); bg.addColorStop(0, 'rgba(14,18,28,0.95)'); bg.addColorStop(1, 'rgba(6,8,14,0.95)');
    g.fillStyle = bg; this.round(g, x, y, cw, ch, 8); g.fill();
    const [ac] = this.tc('a'), [hc] = this.tc('h');
    const edge = g.createLinearGradient(x, 0, x + cw, 0); edge.addColorStop(0, ac); edge.addColorStop(0.5, '#ffffff'); edge.addColorStop(1, hc);
    g.fillStyle = edge; g.fillRect(x + 8, y, cw - 16, 3);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = this.o.occ ? '#ffd34d' : '#9fb0cc'; g.font = font('700', this.o.occ ? 12 : 10); g.fillText(this.o.occ ? this.o.occ.title.toUpperCase() : `TONIGHT${this.o.season ? ` · ${this.o.season - 1}–${String(this.o.season).slice(2)} SEASON` : ''}`, x + cw / 2, y + 18);
    for (const sd of ['a', 'h'] as Side[]) {
      const t = sd === 'h' ? this.o.home : this.o.away, cx = sd === 'a' ? x + 130 : x + cw - 130, im = this.embOf(sd);
      if (im) g.drawImage(im, cx - 22, y + 30, 44, 44);
      g.fillStyle = '#ffffff'; g.font = font('800', 22); g.fillText(t.abbr, cx, y + 86);
      const full = (sd === 'h' ? this.o.homeName : this.o.awayName) ?? '';
      if (full) { g.fillStyle = '#9fb0cc'; g.font = font('600', 10); g.fillText(full.toUpperCase(), cx, y + 101); }
      // the starting five: position, name, overall
      const five = [...this.players.values()].filter(p => p.side === sd && !p.leaving).sort((p, q) => (this.o.pos[p.pid] ?? 3) - (this.o.pos[q.pid] ?? 3) || (this.looksOf(p.pid).ht ?? 79) - (this.looksOf(q.pid).ht ?? 79)).slice(0, 5);
      five.forEach((p, i) => {
        const yy = y + 120 + i * 18, ov = this.o.looks?.[p.pid]?.ovr;
        g.textAlign = 'left'; g.fillStyle = '#7f8ba3'; g.font = font('700', 10); g.fillText(['PG', 'SG', 'SF', 'PF', 'C'][i], cx - 104, yy);
        const fc = this.portrait(g, p.pid, cx - 76, yy - 0.5, 8);
        g.fillStyle = this.starOf(p.pid) > 0 ? '#ffd34d' : '#e8edf6'; g.font = font('600', 12); g.fillText(this.o.names[p.pid] ?? '', cx - (fc ? 63 : 74), yy);
        if (ov) { g.textAlign = 'right'; g.fillStyle = '#9fb0cc'; g.font = font('700', 11); g.fillText(String(ov), cx + 96, yy); }
      });
      g.textAlign = 'center';
    }
    g.fillStyle = '#ffd34d'; g.font = font('800', 18); g.fillText('AT', x + cw / 2, y + 60);
    if (this.o.occ?.line) { g.fillStyle = '#c9d2e3'; g.font = font('600', 11); g.fillText(this.o.occ.line, x + cw / 2, y + 82, 110); }
    g.fillStyle = '#7f8ba3'; g.font = font('600', 9); g.fillText('STARTERS', x + cw / 2, y + 118);
    g.restore();
    return true;
  }

  /** At the final buzzer: the final score and the player of the game. */
  private drawFinal(font: (w: string, px: number) => string) {
    if (!this.tl || this.v < this.tl.end - 0.05 || this.replaying) return false;
    const items = this.tl.items, e = items[items.length - 1]?.e; if (!e || e.k !== 'end') return false;   // (a live game: the end of what is played so far is not the final buzzer)
    if (this.partyT && this.nowT - this.partyT < 6.5) return false;   // the title: first the party, then the numbers
    const g = this.ctx, W = VW * S, cw = 440, ch = 170, x = (W - cw) / 2, y = 52;
    // player of the game by game score
    const tot: Record<string, Record<string, number>> = {};
    for (const it of items) for (const d of it.e.d ?? []) { const o = (tot[d[0]] ??= {}); o[d[1]] = (o[d[1]] ?? 0) + d[2]; }
    const gs = (o: Record<string, number>) => (o.pts ?? 0) + 0.4 * (o.fgm ?? 0) - 0.7 * (o.fga ?? 0) - 0.4 * ((o.fta ?? 0) - (o.ftm ?? 0)) + 0.7 * (o.orb ?? 0) + 0.3 * (o.drb ?? 0) + (o.stl ?? 0) + 0.7 * (o.ast ?? 0) + 0.7 * (o.blk ?? 0) - 0.4 * (o.pf ?? 0) - (o.tov ?? 0);
    const win: Side = e.hs > e.as ? 'h' : 'a';
    const best = Object.entries(tot).filter(([pid]) => this.o.side[pid] === win).sort((p, q) => gs(q[1]) - gs(p[1]))[0];
    g.save(); this.bigger(g, 1.27);
    const bg = g.createLinearGradient(x, y, x, y + ch); bg.addColorStop(0, 'rgba(14,18,28,0.95)'); bg.addColorStop(1, 'rgba(6,8,14,0.95)');
    g.fillStyle = bg; this.round(g, x, y, cw, ch, 8); g.fill();
    g.fillStyle = this.tc(win)[0]; g.fillRect(x + 8, y, cw - 16, 3);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const ot = (items[items.length - 1].e.p ?? 4) - 4;
    g.fillStyle = '#ffd34d'; g.font = font('800', 14); { const won = this.o.occ?.clinch[win] ? (this.o.occ.finals ? ` · ${this.abbr(win)} ARE CHAMPIONS!` : ` · ${this.abbr(win)} WIN THE SERIES`) : ''; g.fillText((ot > 0 ? `FINAL / ${ot > 1 ? ot : ''}OT` : 'FINAL') + won, x + cw / 2, y + 20); }
    for (const sd of ['a', 'h'] as Side[]) {
      const cx = sd === 'a' ? x + 110 : x + cw - 110, im = this.embOf(sd), t = sd === 'h' ? this.o.home : this.o.away;
      if (im) g.drawImage(im, cx - 60 - 20, y + 38, 36, 36);
      g.fillStyle = sd === win ? '#ffffff' : '#8a93a6'; g.font = font('800', 34); g.fillText(String(sd === 'h' ? e.hs : e.as), cx + 18, y + 57);
      g.font = font('700', 12); g.fillText(t.abbr, cx - 62, y + 84);
    }
    if (best) {
      const o = best[1], reb = (o.orb ?? 0) + (o.drb ?? 0);
      const parts = [`${o.pts ?? 0} PTS`, `${reb} REB`, `${o.ast ?? 0} AST`];
      if ((o.stl ?? 0) + (o.blk ?? 0) >= 3) parts.push(`${o.stl ?? 0} STL`, `${o.blk ?? 0} BLK`);
      parts.push(`${o.fgm ?? 0}/${o.fga ?? 0} FG`);
      g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(x + 16, y + 104, cw - 32, 52);
      this.portrait(g, best[0], x + 50, y + 128, 27);
      g.fillStyle = '#9fb0cc'; g.font = font('700', 10); g.fillText('PLAYER OF THE GAME', x + cw / 2, y + 116);
      g.fillStyle = '#ffd34d'; g.font = font('800', 17); g.fillText((this.o.names[best[0]] ?? '').toUpperCase(), x + cw / 2, y + 133);
      g.fillStyle = '#e8edf6'; g.font = font('600', 12); g.fillText(parts.join(' · '), x + cw / 2, y + 149);
    }
    g.restore();
    return true;
  }

  /** The title is won: the winner's colours come down from the roof. */
  private drawConfetti(time: number) {
    const it = this.tl?.items.at(-1); if (!it || it.e.k !== 'end' || !this.o.occ?.finals || this.v < it.a || this.replaying) return;
    const win: Side = it.e.hs > it.e.as ? 'h' : 'a'; if (!this.o.occ.clinch[win]) return;
    this.nowT = time; if (!this.partyT) this.partyT = time;
    const g = this.ctx, [c1, c2] = this.tc(win), cols = [c1, c1, c2, '#ffd34d', '#ffffff'], W = VW * S, H = this.vh * S - BAR_H, t0 = time - this.partyT;
    g.save(); g.setTransform(this.R, 0, 0, this.R, 0, 0); g.beginPath(); g.rect(0, 0, W, H); g.clip();
    for (let i = 0; i < 190; i++) {
      const h = (k: string) => hash01(`cf${i}${k}`), sp = 42 + h('s') * 46, t = t0 - h('d') * 5; if (t < 0) continue;
      const y = (t * sp) % (H + 30) - 15, x = h('x') * W + Math.sin(t * (1.1 + h('w')) + i) * 16, a = t * (2 + 4 * h('r')) + i, w = 4 + 3.5 * h('z');
      g.save(); g.translate(x, y); g.rotate(a * 0.6); g.scale(1, Math.cos(a * 1.7)); g.fillStyle = cols[i % cols.length]; g.fillRect(-w / 2, -w * 0.32, w, w * 0.64); g.restore();
    }
    g.restore();
  }
  private partyT = 0; private nowT = 0;

  private drawReplay(time: number) {
    if (!this.replaying) return;
    const g = this.ctx;
    g.setTransform(this.R, 0, 0, this.R, 0, 0);
    const W = VW * S, H = this.vh * S;
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 0, W, H);
    const x = 14, y = 50;
    g.fillStyle = 'rgba(10,13,19,0.88)'; g.fillRect(x, y, 112, 26);
    g.fillStyle = Math.floor(time * 2) % 2 ? '#ff3b3b' : '#7a1010'; g.beginPath(); g.arc(x + 14, y + 13, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.font = `800 14px "IBM Plex Sans", system-ui, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('REPLAY', x + 28, y + 14);
  }

  /** What stands along the far sideline and never moves: the scorer's table with its crew, the chairs of both
   *  benches, and the courtside seats beyond them. Drawn once. */
  private renderCourtside(): Layer {
    const K = this.K, x0 = VX0, x1 = VX1, y0 = AYF - 24, c = document.createElement('canvas');
    c.width = Math.ceil((x1 - x0) * K); c.height = Math.ceil(26 * K);
    const g = c.getContext('2d')!, [p1, p2] = this.tc('h'), X = (v: number) => (v - x0) * K, Y = (v: number) => (v - y0) * K;
    const rr = (x: number, y: number, w: number, h: number, r: number, col: string | CanvasGradient) => { g.fillStyle = col; this.round(g, x, y, w, h, Math.min(r, w / 2, h / 2)); g.fill(); };
    const pad = (vx: number, vy: number, w: number) => { g.globalAlpha = 0.5; g.drawImage(softShadow(), X(vx - w * 0.75), Y(vy) - 1.1 * K, w * 1.5 * K, 2.2 * K); g.globalAlpha = 1; };
    const chair = (vx: number, vy: number, col: string, mark = '') => {
      const w = 5.5, bx = X(vx - w / 2), by = Y(vy - 8.6), gr = g.createLinearGradient(bx, 0, bx + w * K, 0);
      gr.addColorStop(0, shade(col, 0.95)); gr.addColorStop(0.35, shade(col, 1.12)); gr.addColorStop(1, shade(col, 0.62));
      pad(vx, vy, w);
      g.fillStyle = '#4c5361'; for (const q of [0.7, w - 1.1]) g.fillRect(bx + q * K, Y(vy - 3.2), 0.4 * K, 3.1 * K);
      rr(bx, by, w * K, 5.4 * K, 0.9 * K, gr);
      rr(bx + 0.25 * K, Y(vy - 3.9), (w - 0.5) * K, 1.3 * K, 0.5 * K, shade(col, 0.55));
      if (mark) { g.fillStyle = 'rgba(255,255,255,0.8)'; g.font = `700 ${Math.round(1.5 * K)}px ${AFONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(mark, X(vx), by + 1.4 * K); }
    };
    // courtside seats: people in their own clothes
    const SH = ['#2b3040', '#7a2f35', '#e7e2d6', '#3a5a7c', '#8a8f98', '#1c1e24', '#a77b45', '#4d6b57', '#c9c4bb', '#5b4a78'], LG = ['#26314a', '#1b1c20', '#6b6355', '#33415f', '#8b8577'];
    for (const [from, n] of [[-22, 11], [262, 11]] as const) for (let i = 0; i < n; i++) {
      const id = `vip${from}|${i}`, h = (q: string) => hash01(id + q), vx = from + i * 7.5, vy = AYF - 4.6, sh = h('own') < 0.3 ? p1 : SH[Math.floor(h('s') * SH.length)];
      if (vx < 13 || vx > 307) continue;   // (the boards behind the baskets begin here)
      chair(vx, vy, '#23283a');
      if (h('e') < 0.08) continue;
      const suit = h('su') < 0.3, body: Look = { skin: SKIN[Math.floor(h('k') * SKIN.length)], hair: ['short', 'fade', 'bald', 'parted', 'curly', 'mop', 'short'][Math.floor(h('h') * 7)], hairColor: ['#1b1410', '#2a1d14', '#4a3020', '#8a8a8a', '#9c7748'][Math.floor(h('hc') * 5)], facial: h('f') < 0.25 ? 'beard' : 'none', band: false, num: 0, ht: 66 + h('ht') * 9, build: 0.35 + h('b') * 0.5, tee: sh, shoe: h('sho') < 0.5 ? '#1a1a1a' : '#f0f0ee', tights: LG[Math.floor(h('l') * LG.length)] };
      const H = this.heightPx({ ...body, ht: 76 + (body.ht - 70) * 0.3 }, -6) * 0.88, leg = body.tights!;
      drawAthlete(g, Math.round(X(vx)), Math.round(Y(vy + 0.6)), { H, light: true, headU: this.headU(-6) * 0.9, face: h('fc') < 0.5 ? 1 : -1, pose: 'sit', sit: [0, 1, 2, 3, 4, 1, 2, 4][Math.floor(h('sit') * 8)], headTo: h('hd') < 0.45 ? (from < 100 ? 1 : -1) : 0, ph: 0, amp: 0, air: false, kit: { jersey: suit ? '#ece8df' : sh, trim: suit ? '#8c2f39' : shade(sh, 0.85), trim2: '#000000', shorts: leg }, body, shorts: 1, font: this.font, num: false, view: 'front', suit: suit ? SH[Math.floor(h('sc') * SH.length)] : undefined });
    }
    // the benches' chairs
    for (const side of ['h', 'a'] as Side[]) { const col = this.tc(side)[0], b0 = side === 'h' ? AXC - 96 : AXC + 36; for (let i = 0; i < 8; i++) chair(b0 + i * 7.4 + 2, AYF - 4, col, ''); }
    // the scorer's table: its crew behind it, screens on it, the boards on its front
    const tx0 = AXC - 23, tw = 46, ty0 = AYF - 9.4, tb = AYF - 2.6;
    for (let i = 0; i < 5; i++) {
      const h = (q: string) => hash01(`off${i}|${this.o.home.tid}${q}`), vx = tx0 + 5 + i * 9;
      const body: Look = { skin: SKIN[Math.floor(h('k') * SKIN.length)], hair: h('h') < 0.25 ? 'bald' : 'short', hairColor: h('g') < 0.4 ? '#8a8a8a' : '#2a1d14', facial: 'none', band: false, num: 0, ht: 74, build: 0.5 };
      drawAthlete(g, Math.round(X(vx)), Math.round(Y(AYF - 6)), { H: this.heightPx({ ...body, ht: 77 }, -6) * 0.86, light: true, headU: this.headU(-6) * 0.88, face: 1, pose: 'sit', ph: 0, amp: 0, air: false, kit: { jersey: h('sh') < 0.6 ? '#eceae4' : '#c6d3e4', trim: [p1, '#8c2f39', '#2b3f6b', '#3c3f47'][Math.floor(h('ti') * 4)], trim2: '#000000', shorts: '#23262e' }, body, shorts: 1, font: this.font, num: false, view: 'front', suit: ['#262a35', '#1f2a44', '#33363d', '#2b2624'][Math.floor(h('su') * 4)] });
    }
    pad(AXC, tb, tw * 0.9);
    rr(X(tx0 - 0.6), Y(ty0), (tw + 1.2) * K, 1.1 * K, 0.3 * K, '#d8dbe2'); rr(X(tx0 - 0.6), Y(ty0 + 0.8), (tw + 1.2) * K, 0.5 * K, 0.2 * K, '#7d8494');
    for (let i = 0; i < 4; i++) { const mx = X(tx0 + 8.2 + i * 9); rr(mx, Y(ty0 - 2.7), 3.6 * K, 2.4 * K, 0.25 * K, '#14171f'); g.fillStyle = 'rgba(120,150,210,0.25)'; g.fillRect(mx + 0.3 * K, Y(ty0 - 2.4), 3 * K, 0.2 * K); g.fillStyle = '#14171f'; g.fillRect(mx + 1.5 * K, Y(ty0 - 0.4), 0.6 * K, 0.5 * K); }
    { const fx = X(tx0), fy = Y(ty0 + 1.2), fw = tw * K, fh = (tb - ty0 - 1.2) * K, gr = g.createLinearGradient(fx, 0, fx + fw, 0);
      gr.addColorStop(0, shade(p1, 0.55)); gr.addColorStop(0.5, p1); gr.addColorStop(1, shade(p1, 0.55)); g.fillStyle = gr; g.fillRect(fx, fy, fw, fh);
      g.fillStyle = '#ffffff'; g.font = `700 ${Math.round(3.3 * K)}px ${AFONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText((this.o.homeName ?? this.o.home.abbr).toUpperCase(), fx + fw / 2, fy + fh * 0.53, fw * 0.8);
      g.fillStyle = 'rgba(0,0,0,0.14)'; for (let y = 0; y < fh; y += 3) g.fillRect(fx, fy + y, fw, 1);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(fx, fy, fw, Math.max(1, 0.15 * K)); g.fillStyle = p2; g.fillRect(fx, fy + fh - 0.35 * K, fw, 0.35 * K); }
    return { img: c, x0, y0 };
  }

  private drawCourtside(time: number) {
    const g = this.ctx;
    if (this.sideL) this.drawLayer(this.sideL);
    this.drawBench('h', AXC - 96, time); this.drawBench('a', AXC + 36, time);
    // subs crouched at the table, waiting to come in
    for (const w of this.waiting) {
      const at = this.tableSpot(w.side, w.i), q = this.proj(at.x, at.d), P = this.toCanvas(q.x, q.y);
      const lk = this.looksOf(w.pid);
      g.globalAlpha = 0.5; const sw = this.heightPx(lk, at.d) * 0.5; g.drawImage(softShadow(), P.X - sw / 2, P.Y - sw * 0.14, sw, sw * 0.28); g.globalAlpha = 1;
      drawAthlete(g, Math.round(P.X), Math.round(P.Y), { H: this.heightPx(lk, at.d), light: true, headU: this.headU(at.d), face: w.side === 'h' ? 1 : -1, pose: 'rest', ph: 0, amp: 0, air: false, kit: this.kitOf(w.side), body: lk, shorts: this.shortsLen(), font: this.font, view: 'side' });
    }
  }

  /** Substitutes sitting on the bench, in team colours. */
  private drawBench(side: 'h' | 'a', x0: number, time: number) {
    const g = this.ctx, K = this.K;
    const pids = Object.keys(this.o.side).filter(pid => this.o.side[pid] === side && !this.players.has(pid) && !this.waiting.some(w => w.pid === pid)).slice(0, 8);
    const n = Math.max(5, pids.length), gap = 7.4;
    pids.forEach((pid, i) => {
      const { X, Y } = this.toCanvas(x0 + i * gap + 2, AYF - 4.2);
      const lk = this.looksOf(pid);
      // on a big play half of them jump up and the rest clap; on a bad one some grab their heads; otherwise everybody sits his own
      // way, shifts in his chair now and then and follows the ball with his head
      const hot = this.cheer > 0.6, ours = this.cheerSide === side, c0 = hash01(pid + 'c');
      const pose: AthPose = hot && ours && c0 < 0.55 ? 'celebrate' : 'sit';
      const sit = hot && ours ? 5 : hot && !ours && c0 < 0.3 ? 6 : [0, 1, 2, 3, 4, 1, 0][Math.floor(hash01(pid + '|sit' + Math.floor(time / 9 + c0 * 9)) * 7)];
      const bp = this.ballPos(), bx = aproj(bp.x, bp.d).x, dxB = bx - (x0 + i * gap + 2), headTo = pose === 'sit' && Math.abs(dxB) > 9 && sit !== 6 ? Math.sign(dxB) : 0;
      const H = this.heightPx(lk, -6) * 0.92;
      const key = `${pid}|${pose}|${sit}|${headTo}|${H.toFixed(1)}`;
      let img = this.benchCache.get(key);
      if (!img && typeof document !== 'undefined') {
        if (this.benchCache.size > 260) this.benchCache.clear();
        const c = document.createElement('canvas'); c.width = Math.ceil(H * 1.5); c.height = Math.ceil(H * 1.5);
        // a shooting shirt over the jersey for some, a towel round the neck for others
        const kit = this.kitOf(side), wear = hash01(pid + 'wear' + (this.o.season ?? 0)), [c1, c2] = this.tc(side), shirt = wear < 0.5;
        const top = lumHex(c1) > 0.8 ? c2 : c1;
        drawAthlete(c.getContext('2d')!, c.width / 2, c.height - 4, { H, light: true, headU: this.headU(-6) * 0.92, face: hash01(pid + 'f') < 0.5 ? 1 : -1, pose, sit, headTo, towel: !shirt && wear > 0.72 ? '#f1f1ee' : undefined, ph: 0, amp: 0, air: false, kit: shirt ? { ...kit, pat: undefined, jersey: top, trim: kit.trim === top ? '#f1f1ee' : kit.trim } : kit, body: shirt ? { ...lk, tee: top } : lk, shorts: this.shortsLen(), font: this.font, num: false, view: 'front' });
        this.benchCache.set(key, img = c);
      }
      if (img) g.drawImage(img, Math.round(X - img.width / 2), Math.round(Y - img.height + 4));
    });
    // the head coach paces in front of his bench: arms out after a bad play, hands on his head after a big miss
    const tid = side === 'h' ? this.o.home.tid : this.o.away.tid;
    const ch = (k: string) => hash01(tid + 'coach' + (this.o.season ?? 0) + k);
    const cx = x0 + n * gap * (side === 'h' ? 0.75 : 0.25) + Math.sin(time * 0.35 + ch('p') * 6) * 4;
    const { X, Y } = this.toCanvas(cx, AYF - 1.6);
    const mood = this.coachMood[side];
    const pose: AthPose = mood && mood.t > 0 ? mood.pose : Math.abs(Math.cos(time * 0.35 + ch('p') * 6)) > 0.25 ? 'run' : 'stand';
    const body: Look = { skin: SKIN[Math.floor(ch('s') * SKIN.length)], hair: ch('h') < 0.35 ? 'bald' : 'short', hairColor: ch('g') < 0.4 ? '#9a9a9a' : '#2a1d14', facial: ch('f') < 0.3 ? 'goatee' : 'none', band: false, num: 0, ht: 76, build: 0.65, shoe: '#151515', socks: '#151515' } as any;
    const H = this.heightPx(body, -2);
    { const sw = H * 0.5; g.globalAlpha = 0.5; g.drawImage(softShadow(), X - sw / 2, Y - sw * 0.14, sw, sw * 0.28); g.globalAlpha = 1; }
    let co = this.coachPic[side];
    if (!co) { const c = document.createElement('canvas'); c.width = Math.ceil(H * 1.7); c.height = Math.ceil(H * 1.4); co = this.coachPic[side] = { c, x: c.getContext('2d')!, w: Math.round(c.width / 2) * 2, h: c.height, at: -9 }; }
    if (Math.abs(time - co.at) > 0.08) { co.at = time; co.x.clearRect(0, 0, co.c.width, co.c.height);
      // he walks up and down in front of his bench, and turns to the floor when he stops
      const vx = Math.cos(time * 0.35 + ch('p') * 6), want = pose === 'run' ? (vx > 0 ? 18 : 162) : 90 + (ch('tn') - 0.5) * 40, dt = Math.min(0.2, time - (co.th0 ?? time)); co.th0 = time;
      if (co.th === undefined) co.th = want; co.th += Math.sign(want - co.th) * Math.min(Math.abs(want - co.th), dt * 190);
      const se = this.o.season ?? 2000, late = se >= 2021, SU = se < 1990 ? ['#3a3f4a', '#6b5a44', '#23262e', '#5a4636', '#4c5668'] : ['#23262e', '#3a3f4a', '#1f2a44', '#2b2b2e', '#4a4f5c'], [p1, p2] = this.tc(side), cloth = late ? (ch('z') < 0.5 ? '#25272e' : shade(p1, 0.55)) : SU[Math.floor(ch('c') * SU.length)], tie = [p1, '#8c2f39', '#2b3f6b', p2, '#5d5f66'][Math.floor(ch('ti') * 5)], cs = Math.cos(co.th * Math.PI / 180);
      drawAthlete(co.x, co.w / 2, co.h - 6, { H, light: true, headU: this.headU(-2), face: cs >= 0 ? 1 : -1, yaw: co.th, mir: cs >= 0, pose, ph: time * 4, amp: pose === 'run' ? 0.18 * Math.min(1, Math.abs(vx) * 1.4) : 0, air: false, kit: { jersey: late ? cloth : ch('sh') < 0.7 ? '#eceae4' : '#c9d6e6', trim: late ? p2 : tie, trim2: '#9b2335', shorts: late ? '#23252b' : shade(cloth, 0.92) }, body, shorts: 0.9, font: this.font, num: false, view: 'front', suit: cloth, zip: late }); }
    g.drawImage(co.c, Math.round(X) - co.w / 2, Math.round(Y) - co.h + 6);
  }

  private looksOf(pid: string): Look {
    const l = this.o.looks?.[pid];
    if (l) return l;
    const r = hash01(pid);
    return { skin: SKIN[Math.floor(r * SKIN.length)], hair: 'short', hairColor: '#1b1410', facial: 'none', band: false, num: Math.floor(hash01(pid + 'n') * 45), ht: 79, build: 0.5 };
  }

  /** what the sprite looks like right now */
  private poseOf(p: PSprite): Pose {
    if (p.pt > 0) return p.pose;
    if (p.leaving) return 'stand';
    if (this.ball.holder === p.pid && !this.ball.fly) {
      if (p.pid === this.inbPid) return Math.hypot(p.vx, p.vd) > 4 ? 'gather' : 'chin';   // taking it out of bounds: in both hands, no dribble
      // under pressure he protects it; a post player backs his man down
      if (this.dr?.pid === p.pid && this.dr.dead) return Math.hypot(p.vx, p.vd) > 3 ? 'gather' : 'chin';   // he has picked it up: no second dribble
      if (this.backingDown(p)) return 'backdown';
      if (this.dr?.pid === p.pid ? !this.dr.on : Math.hypot(p.vx, p.vd) < 5.5) return 'triple';
      const dm = this.defOf(p.pid);
      if (dm && !dm.leaving && Math.hypot(dm.x - p.x, dm.d - p.d) < 4.5 && Math.hypot(p.vx, p.vd) < 8 && this.pre()) return 'protect';
      return 'dribble';
    }
    if (this.ball.fly?.to === p.pid) return 'pass'; // hands up, ready for the catch
    if (p.beh.k === 'guard' && this.ball.holder === p.beh.man) { const m = this.players.get(p.beh.man); if (m) { const dm = Math.hypot(m.x - p.x, m.d - p.d), v = Math.hypot(p.vx, p.vd); if (dm < 9 && v > 6 && dm > 4) return 'contest'; if (dm < 5 && hash01(p.pid + '|pk|' + Math.floor(this.v * 2.5)) < 0.06 + 0.4 * Math.max(0, this.sk(p.pid, 'stl') - 0.45)) return 'poke'; if (dm < 7) return 'stance'; } }
    // off the ball, a defender near the action stays down in his stance
    if (p.beh.k === 'guard' && Math.hypot(p.vx, p.vd) < 4) { const h = this.P(this.ball.holder); if (h && h.side !== p.side && Math.hypot(h.x - p.x, h.d - p.d) < 16) return 'stance'; }
    // a defender staying with his man in the half court slides in his stance (feet apart, never crossing);
    // he only turns and runs to recover – on a drive past him, a long closeout or getting back
    if ((p.beh.k === 'guard' || p.beh.k === 'zone' || p.beh.k === 'follow') && !this.fbOn) {
      const v = Math.hypot(p.vx, p.vd), man = this.P(p.beh.k === 'follow' ? p.beh.pid : p.beh.k === 'guard' ? p.beh.man : null);
      const B = this.basket(other(p.side)), half = Math.abs(p.x - B.x) < 36;
      if (half && v < 12 && (!man || Math.hypot(man.x - p.x, man.d - p.d) < 12)) {
        const q = this.defQ(p.pid), onBall = man && this.ball.holder === man.pid;
        if (!onBall && q < 0.36 && v < 3 && hash01(p.pid + Math.floor(this.v / 1.5)) < 0.6) return 'loose';   // a weak defender stands up and ball-watches
        if (onBall && q > 0.68 && Math.hypot(man!.x - p.x, man!.d - p.d) < 5 && v < 5 && Math.hypot(man!.x - B.x, man!.d - B.d) < 27 && hash01(p.pid + Math.floor(this.v / 0.9)) < 0.14) return 'contest'; // a hand up in his face
        return 'stance';
      }
    }
    if (p.beh.k === 'box') return 'boxout';
    // fighting the man boxing him out for position
    if (this.ball.fly && !this.ball.fly.to) for (const q of this.players.values()) if (q.beh.k === 'box' && q.beh.man === p.pid && Math.hypot(q.x - p.x, q.d - p.d) < 2.4) return 'boxout';
    if (p.beh.k === 'zone' && Math.hypot(p.vx, p.vd) < 5) return 'stance';
    if (p.beh.k === 'mark') return 'stance';
    // (with a little hysteresis, so a man easing to a stop does not flicker between running and standing)
    { const v = Math.hypot(p.vx, p.vd); if (v > (p.curPose === 'run' ? 0.9 : 2.0)) return 'run';
      // standing: a dead ball (free throws) – hands on the hips or the knees; live in the half court without the
      // ball – shot-ready, hands up for the catch
      const it = this.tl?.items[Math.min(this.cur, (this.tl?.items.length ?? 1) - 1)];
      if (it && !it.live && (it.e.k === 'ft' || it.e.k === 'ftm' || it.e.k === 'foul' || it.e.k === 'inj')) return hash01(p.pid + '|tired') < 0.3 ? 'rest' : 'hips';
      const h = this.P(this.ball.holder);
      if (h && h.side === p.side && h !== p && this.pre() && hyp(p.x - this.basket(p.side).x, p.d - this.basket(p.side).d) < 31) return 'ready';
      // the ball is live: nobody stands about with his arms hanging
      return it?.live && !this.comingOut() && this.cur > 0 && this.v > this.tipUntil ? 'loose' : 'stand'; }
  }

  /** 2 = superstar, 1 = star, 0 = everybody else */
  /** What a player can do with style – from his ratings, not his overall: a high flyer's dunks, an elite handle's
   *  crossovers, a shooter's step-back, a post scorer's one-legged fadeaway; being a star only makes it more often. */
  traits(pid: string | null | undefined) {
    const lk = this.o.looks?.[pid ?? ''], ath = lk?.ath ?? 0.5, ht = lk?.ht ?? 79, pn = this.posN(pid ?? ''), arch = this.archOf(pid);
    const fin = this.sk(pid, 'finish'), hnd = this.sk(pid, 'handle'), sht = this.sk(pid, 'shoot'), pst = this.sk(pid, 'post'), usg = this.zOf(pid, 'usg');
    // a high flyer: an athletic wing who attacks the rim (or a jumbo creator who plays like one)
    const wingLike = (pn <= 3.5 && ht <= 80) || (['creator', 'twoway', 'pointfwd'].includes(arch) && ht <= 84);
    const flyer = wingLike && ['slasher', 'twoway', 'creator', 'pointfwd'].includes(arch) && ath >= 0.74 && fin >= 0.7;
    return {
      ath, hnd, sht,
      windmill: flyer, tomahawk: flyer, spin360: flyer && ath >= 0.8,
      xover: pn <= 3 && hnd >= 0.76,                                  // a real handle
      ankles: (pn <= 2.5 || hnd >= 0.9) && hnd >= 0.84 && usg > 0.8,   // a creator with an elite handle
      double: hnd >= 0.84,
      stepback: pn <= 3.5 && sht >= 0.66 && hnd >= 0.65,
      fadekick: pst >= 0.6 && sht >= 0.55 && usg > 0.5,               // a scorer from the post and the elbow
      trail: flyer ? ath >= 0.8 : hnd >= 0.88,
      lift: Math.max(0, ath - 0.65) * (flyer ? 1.6 : 0.6),
    };
  }
  /** A post player backing his man down: a big (or a post scorer) with the ball inside 17 ft, his man between him and
   *  the rim and right on him, moving slowly toward the basket. */
  backingDown(p: PSprite) {
    if (this.ball.holder !== p.pid || this.ball.fly || (!this.pre() && this.postPid !== p.pid)) return false;   // (before the final action, and in his own post-up right up to the move)
    if (this.posN(p.pid) < 3.75 && this.sk(p.pid, 'post') < 0.62 && p.pid !== this.postPid) return false;
    const B = this.basket(p.side), dB = hyp(p.x - B.x, p.d - B.d);
    if (dB > 18 || dB < 4 || hyp(p.vx, p.vd) > 9) return false;
    const dm = this.defOf(p.pid); if (!dm) return false;
    return hyp(dm.x - p.x, dm.d - p.d) < 4.5 && hyp(dm.x - B.x, dm.d - B.d) < dB;
  }
  private bumpT = new Map<string, number>();
  /** Bodies meet: a driver runs into his man, a post player leans into his. The stronger one wins the bump – looks only. */
  private contact() {
    if (this.ff || !this.tl) return;
    const h = this.P(this.ball.holder); if (!h || this.ball.fly || h.pt > 0) return;
    const dm = this.defOf(h.pid); if (!dm || dm.leaving || dm.pt > 0) return;
    const B = this.basket(h.side), dist = hyp(dm.x - h.x, dm.d - h.d);
    const key = h.pid + dm.pid, last = this.bumpT.get(key) ?? -9;
    const str = (q: PSprite) => { const lk = this.looksOf(q.pid); return (lk.build ?? 0.5) * 1.4 + ((lk.ht ?? 79) - 79) * 0.06; };
    const ux = (B.x - h.x) / (hyp(B.x - h.x, B.d - h.d) || 1), ud = (B.d - h.d) / (hyp(B.x - h.x, B.d - h.d) || 1);
    const ahead = (dm.x - h.x) * ux + (dm.d - h.d) * ud > 0;
    if (this.backingDown(h)) {
      // every half second a dribble and a shoulder: the defender gives ground (more against a stronger man)
      if (this.v - last > 0.55 && dist < 4) {
        this.bumpT.set(key, this.v);
        const give = Math.max(0.12, 0.35 + 0.25 * (str(h) - str(dm)));
        dm.x += ux * give; dm.d += ud * give; dm.stun = 0.12; h.x += ux * give * 0.8; h.d += ud * give * 0.8;
      }
      return;
    }
    const v = hyp(h.vx, h.vd), toward = (h.vx * ux + h.vd * ud) / (v || 1);
    if (this.pre() && v > 10 && toward > 0.6 && ahead && dist < 1.9 && this.v - last > 6) {
      this.bumpT.set(key, this.v);
      if (hash01(key + Math.floor(this.v)) > 0.4) return;   // most drives just go by: a bump now and then
      if (str(h) >= str(dm) - 0.1) { dm.x += ux * 0.7; dm.d += ud * 0.7; dm.stun = 0.22; this.setPose(dm, 'stumble', 0.25); }   // he goes through his man's chest
      else { h.stun = 0.12; dm.stun = 0.1; }                                                                                   // he bounces off and keeps his dribble
    }
  }
  /** A screener who moves people: a heavy build, or a big man with size. */
  strong(pid: string | null | undefined) { const lk = this.o.looks?.[pid ?? '']; return !!lk && ((lk.build ?? 0.5) >= 0.72 || (this.posN(pid!) >= 4.5 && (lk.ht ?? 79) >= 83 && (lk.build ?? 0.5) >= 0.55)); }
  /** how much of the offence goes through him: a star a lot, a bench guard little (overall first, then the handle) */
  usage(pid: string | null | undefined) {
    if (!pid) return 0;
    const ov = this.o.looks?.[pid]?.ovr ?? 75, h = this.sk(pid, 'handle');
    return Math.pow(Math.max(0.12, (ov - 62) / 28), 2) * (0.55 + 0.9 * h);
  }
  private xfs: { pid: string; i: string; name: string; gold: boolean; at: number }[] = [];
  private xfLast = new Map<string, number>();
  /** a player's skill shows: only if he has it, not when fast-forwarding, and not the same one again too soon */
  private xf(pid: string | null | undefined, k: string) {
    if (!pid || this.ff || this.replaying) return;
    const sk = ((this.o.looks?.[pid] as any)?.sk ?? []) as { k: string; i: string; n: string; g: boolean }[];
    const s = sk.find(x => x.k === k); if (!s) return;
    const key = pid + k, last = this.xfLast.get(key);
    if (last != null && Math.abs(this.v - last) < 30) return;
    this.xfLast.set(key, this.v);
    this.xfs = this.xfs.filter(x => x.pid !== pid);
    this.xfs.push({ pid, i: s.i, name: s.n.toUpperCase(), gold: s.g, at: this.v });
  }
  starOf(pid: string) { const o = this.o.looks?.[pid]?.ovr ?? 0; return o >= 91 ? 2 : o >= 85 ? 1 : 0; }
  /** how long his legs are against the average man's (as the figures are drawn) */
  private tallOf(pid: string) { const ht = this.o.looks?.[pid]?.ht || 79; return 1 + (ht - 79) * 2.1 / 79; }
  /** player height on the buffer (pixels) at depth d */
  private heightPx(lk: Look, d = 25) {
    // differences in height clearly exaggerated, so a point guard next to a centre reads at a glance
    const ht = lk.ht || 79, eff = 79 + (ht - 79) * 2.1;   // exaggerated, so a 6-0 guard next to a 7-2 centre reads at a glance
    return (eff / 12) * VZ * depthScale(d) * this.K * 1.08 * (this.toon ? TOON.body : 1);
  }
  private headU(d = 25) { return (79 / 12) * VZ * depthScale(d) * this.K * 1.2 / 100 * (this.toon ? TOON.head / 1.1 : 0.9); }   // (the HD look: a little smaller head, an athlete's long body) // close to life size (a little larger, so faces still read at broadcast distance)
  private kits: Partial<Record<Side, Kit>> = {};
  private kitOf(side: Side): Kit {
    const t = side === 'h' ? this.o.home : this.o.away, nm = side === 'h' ? this.o.homeName : this.o.awayName, [prim, sec] = this.tc(side), sn = nm ? splitName(nm) : null;
    return this.kits[side] ??= makeKit(side === 'h', prim, sec, t.abbr, this.o.season ?? 2000, sn && !this.closeUp() ? (side === 'h' || hash01(t.abbr + 'wd') < 0.45 ? sn.nick : sn.city) : undefined);
  }
  private shortsLen() { const s = this.o.season ?? 2000; return s < 1985 ? 0.3 : s < 1992 ? 0.45 : s < 2000 ? 0.75 : 0.95; }
  /** view units → buffer pixels */
  private toCanvas(wx: number, wy: number) { const k = this.K; return { X: (wx - this.camX) * k, Y: (wy - this.camY) * k }; }

  /** On the floor under him: a wide soft shadow from the rig above and a dark one where each shoe touches the boards. */
  private drawShadow(p: PSprite) {
    const g = this.ctx, sp = this.spr.get(p.pid); if (!sp) return;
    const X = sp.X, Y = sp.Y, H = this.heightPx(this.looksOf(p.pid), p.d), pic = softShadow();
    const far = Math.max(0, Math.min(1, p.z / 5)), feet = sp.feet?.map(f => ({ x: f.x + sp.X, y: f.y + sp.Y }));
    const mid = feet ? (feet[0].x + feet[1].x) / 2 : X, spread = feet ? Math.abs(feet[0].x - feet[1].x) : 0;
    const w = H * 0.46 + spread * 0.9 + far * H * 0.16, h = H * 0.125;
    g.globalAlpha = 0.40 * (1 - far * 0.55); g.drawImage(pic, mid - w / 2 + H * 0.03, Y - h * 0.5, w, h);
    g.globalAlpha = 0.17 * (1 - far); g.drawImage(pic, mid - w * 0.35, Y - h * 0.35, w * 1.5, h * 1.25);   // the long one, away from the brightest lamps
    if (feet && far < 0.35) for (const f of feet) {
      const lift = Math.max(0, Y - f.y) / (H * 0.12); if (lift > 1) continue;
      const fw = H * 0.17, fh = H * 0.05; g.globalAlpha = 0.72 * (1 - lift) * (1 - far * 2.4); g.drawImage(pic, f.x - fw / 2, Math.min(Y, f.y) - fh * 0.42, fw, fh);
    }
    g.globalAlpha = 1;
  }
  /** Light on the floor: a star's ring, the man to watch. */
  private drawFloorRings(time: number) {
    const g = this.ctx, K = this.K;
    const ring = (X: number, Y: number, r: number, col: string, a: number, w: number) => {
      g.save(); g.translate(X, Y); g.scale(1, 0.3);
      const gl = g.createRadialGradient(0, 0, r * 0.55, 0, 0, r * 1.25); gl.addColorStop(0, col + '00'); gl.addColorStop(0.62, col + '55'); gl.addColorStop(1, col + '00');
      g.globalAlpha = a; g.fillStyle = gl; g.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6);
      g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); g.restore();
    };
    for (const p of this.players.values()) {
      if (p.leaving) continue;
      const sp = this.spr.get(p.pid); if (!sp) continue;
      const st = this.starOf(p.pid), r = 4.6 * depthScale(p.d) * K;
      if (this.hl?.pid === p.pid) ring(sp.X, sp.Y, r * 1.12, '#ffe27a', 0.95, K * 0.42);
      else if (st > 0) {
        ring(sp.X, sp.Y, r, '#ffcf4a', st >= 2 ? 0.85 : 0.6, K * (st >= 2 ? 0.34 : 0.24));
        if (st >= 2) { // a superstar: a glint running round the ring
          g.save(); g.translate(sp.X, sp.Y); g.scale(1, 0.3); g.strokeStyle = '#fff6d0'; g.lineWidth = K * 0.5; g.lineCap = 'round'; g.globalAlpha = 0.9; const a = time * 1.6 + hash01(p.pid) * 6;
          for (const q of [0, Math.PI]) { g.beginPath(); g.arc(0, 0, r, a + q, a + q + 0.7); g.stroke(); } g.restore();
        }
      }
    }
  }
  private drawBallShadow() {
    const b = this.ball; if (b.holder && !b.fly) return;
    const g = this.ctx, q = this.proj(b.x, b.d), { X, Y } = this.toCanvas(q.x, q.y);
    const hi = Math.min(1, b.z / 16), w = this.heightPx({ ht: 79 } as Look, b.d) * (0.19 + hi * 0.14);
    g.globalAlpha = 0.55 * (1 - hi * 0.7); g.drawImage(softShadow(), X - w / 2, Y - w * 0.16, w, w * 0.32); g.globalAlpha = 1;
    // its image in the varnish
    if (b.z < 7) { const r = this.heightPx({ ht: 79 } as Look, b.d) * 0.062, zz = b.z * VZ * q.sc * this.K; g.globalAlpha = 0.18 * (1 - b.z / 7); const c = ballPic(r, 0); g.drawImage(c, X - c.width / 2, Y + zz + r - c.height / 2); g.globalAlpha = 1; }
  }

  /** One afterimage: the player drawn where (and how) he was a few frames ago, faint and tinted in his team's colour. */
  private drawGhost(p: PSprite, snap: NonNullable<PSprite['hist']>[number], alpha: number, time: number) {
    const keep = { x: p.x, d: p.d, z: p.z, face: p.face, pose: p.pose, pt: p.pt, ph: p.ph, hand: p.hand, vx: p.vx, vd: p.vd, spin: p.spin, cur: p.curPose, from: p.fromPose, at: p.poseAt, fa: p.fromAge, pv: p.poseV, xo: p.xover, ...Object.fromEntries(['hd', 'th', 'thT', 'mir', 'hw', 'hwT', 'hdT', 'tilt', 'roll', 'ax', 'ad', 'lvx', 'lvd', 'tiltT', 'lk', 'lkT', 'feet'].map(k => ['_' + k, (p as any)[k]])) } as any;
    const holder = this.ball.holder;
    Object.assign(p, { x: snap.x, d: snap.d, z: snap.z, face: snap.face, pose: snap.pose, pt: snap.pt, ph: snap.ph, hand: snap.hand, vx: snap.vx, vd: snap.vd, spin: snap.spin });
    const g = this.ctx;
    g.save(); g.globalAlpha = alpha;
    try { this.drawArenaPlayer(p, time); } finally {
      g.restore();
      Object.assign(p, { x: keep.x, d: keep.d, z: keep.z, face: keep.face, pose: keep.pose, pt: keep.pt, ph: keep.ph, hand: keep.hand, vx: keep.vx, vd: keep.vd, spin: keep.spin, curPose: keep.cur, fromPose: keep.from, poseAt: keep.at, fromAge: keep.fa, poseV: keep.pv, xover: keep.xo, ...Object.fromEntries(['hd', 'th', 'thT', 'mir', 'hw', 'hwT', 'hdT', 'tilt', 'roll', 'ax', 'ad', 'lvx', 'lvd', 'tiltT', 'lk', 'lkT', 'feet'].map(k => [k, keep['_' + k]])) });
      this.ball.holder = holder;
    }
  }

  /** What is drawn of him: the pose (never a standing pose on a running man), and from which side he is seen – from the
   *  front or the back only when he really runs toward or away from the camera, and not for a frame or two. */
  drawState(p: PSprite, time: number, pose: Pose, sp: number) {
    const moving = sp > (p.curPose === 'run' ? 2.6 : 4), ground = p.z < 0.15;
    const dm = pose === 'protect' ? this.defOf(p.pid) : null;
    let ap: AthPose = (pose === 'protect' || pose === 'backdown') && sp > (p.curPose === 'dribble' ? 7 : 9) ? 'dribble' : dm && (dm.x - p.x) * p.face > 0.5 ? 'shield' : pose === 'run' && sp < (p.curPose === 'run' ? 0.9 : 1.5) ? (this.tl?.items[this.cur]?.live && !this.comingOut() ? 'loose' : 'stand')
      : sp > 5 && (pose === 'stand' || pose === 'ready' || pose === 'loose' || (pose === 'pass' && p.pt <= 0)) ? 'run'
        : moving && ground && ['screen', 'hips', 'rest', 'boxout', 'chin'].includes(pose) ? 'run'
          : ground && (((pose === 'land' || pose === 'block' || pose === 'reb' || pose === 'follow' || pose === 'flex') && sp > 5.5) || (pose === 'stance' && sp > 9)) ? 'run' : (pose as AthPose);
    if (p.z > 0.25 && (ap === 'run' || ap === 'stand' || ap === 'ready' || ap === 'loose' || ap === 'dribble' || ap === 'stance' || ap === 'hips')) ap = 'land';   // nobody runs in the air: he comes down first, arms out, feet reaching for the floor
    // an ordinary pose is held a moment before it gives way to another ordinary one: no flicker (a shot, a pass or a jump comes at once)
    const calm = (x?: AthPose) => x === 'stand' || x === 'run' || x === 'stance' || x === 'ready' || x === 'loose' || x === 'hips' || x === 'boxout';
    const hands = (x?: AthPose) => x === 'dribble' || x === 'protect' || x === 'shield' || x === 'backdown', q = p as any, now = this.animT, old = now - (p.poseV ?? -9), oldT = time - (p.poseAt ?? -9);
    if (ap !== p.curPose && p.curPose && ground && p.pt <= 0) {
      const cur = p.curPose, still = cur === 'stand' || cur === 'ready' || cur === 'loose' || cur === 'hips';
      const hold = calm(ap) && calm(cur) ? ((ap === 'run' && still) ? (sp > 8 ? 0.06 : sp > 4.5 ? 0.16 : 0.3) : cur === 'run' && still === false && sp < 1.2 ? 0.14 : 0.3)
        : (ap === 'contest' && calm(cur)) || (cur === 'contest' && calm(ap)) ? 0.26 : hands(ap) && hands(cur) ? 0.3 : 0;
      if (old < hold || (hold > 0 && oldT < 0.09)) ap = cur;
    }
    if (ap !== p.curPose) { p.fromPose = p.curPose; p.fromAge = this.animT - (p.poseV ?? this.animT); p.curPose = ap; p.poseAt = time; p.poseV = this.animT; }
    // quick things snap, slow ones flow
    const bt = ap === 'follow' ? 0.07 : ap === 'pass' || ap === 'land' || ap === 'poke' || ap === 'swipe' || ap === 'bpass' ? 0.1 : ap === 'loose' || ap === 'stand' || ap === 'hips' || ap === 'ready' ? 0.24 : 0.15;
    const blend = p.fromPose ? Math.min(1, (this.animT - (p.poseV ?? 0) + 0.008) / bt) : 1;
    // --- which way he is turned: a heading that swings round (0 = to the right, 90 = toward us, 180 = to the left, 270 = away), so a
    //     change of side is a real turn through the front (or the back) and never a cut
    const Bx = this.basket(p.side).x, aim = SHOTS.has(ap) && !(ap === 'gather' && p.pt <= 0) ? Math.sign(Bx - p.x) || 1 : p.face || 1, side = aim > 0 ? 0 : 180;
    let want = side, at = 0.12, sure = false;   // (sure: no doubt about it, he need not have kept his last heading for a while)
    const carry = ap === 'gather' && p.pt <= 0;   // (walking with the ball in both hands, not going up with it)
    if ((ATRIM.has(ap) && !carry) || ap === 'pass') {
      const to = ap === 'pass' && q.aim && this.v - q.aim.v < 0.7 && this.ball.fly?.to !== p.pid ? q.aim : null, b = to ?? (ap === 'pass' ? this.ballPos() : { x: Bx, d: 25 }), dx = Math.abs(b.x - p.x), dd = b.d - p.d; at = 0;
      if (ap === 'follow' && p.fromPose && q.hd !== undefined && this.animT - (p.poseV ?? 0) > 0.02) want = q.hd;   // (he holds his follow-through)
      else if (Math.hypot(dx, dd) > 2.5) want = headTo(Math.atan2(dd, b.x - p.x), q.hd, 8);
    } else if (SIDEWAYS.has(ap)) at = 0;
    else if (!ground) { want = q.hd ?? side; at = 0; }   // in the air nobody turns round
    else if (ap === 'run' || (ap === 'dribble' && sp > 4) || (carry && sp > 2)) {   // he looks where he runs
      const along = Math.abs(p.vx) * AFX, across = Math.abs(p.vd) * AFY * 2.2;
      if (sp > 3) want = headTo(Math.atan2(Math.sign(p.vd) * across, Math.abs(p.vx) * AFX * (Math.abs(p.vx) > 1.5 ? Math.sign(p.vx) : aim)), q.hd, 10);
      sure = sp > 9 && (across > along * 3 || along > across * 2.2);
    } else {   // on his feet he is turned to his man, or to the ball
      const m = p.beh.k === 'guard' && (this.ball.holder === p.beh.man || ap === 'boxout') ? this.P(p.beh.man) : p.beh.k === 'mark' || p.beh.k === 'follow' ? this.P(p.beh.pid) : null;
      const bp0 = this.ballPos(), g = !m && p.beh.k === 'guard' ? this.P(p.beh.man) : null;
      // (a man off the ball with the ball on one side of him and his man on the other stands open to both, side-on)
      const open = !!g && (g.d - p.d) * (bp0.d - p.d) < -6;
      const b = open ? { x: p.x + 9 * (p.face || 1), d: p.d } : this.ball.holder === p.pid ? { x: Bx, d: 25 } : m ?? bp0, dd = b.d - p.d;
      if (Math.hypot(b.x - p.x, dd) > 2.2) want = headTo(Math.atan2(dd, b.x - p.x), q.hd, 20);
      at = 0.16;
    }
    if (q.hd === undefined) { q.hd = want; q.th = want; q.thT = now; }
    // (a small correction is made at once; a real turn is thought about for a moment)
    const dH = Math.abs(((want - q.hd) % 360 + 540) % 360 - 180);
    if (want !== q.hd && dH < 50) { q.hd = want; q.hw = undefined; }
    else if (want !== q.hd) { if (q.hw === undefined || Math.abs(((want - q.hw) % 360 + 540) % 360 - 180) > 40) { q.hw = want; q.hwT = now; } if (now - q.hwT >= at && (at === 0 || sure || now - (q.hdT ?? -9) > 0.45)) { q.hd = want; q.hw = undefined; q.hdT = now; } } else q.hw = undefined;
    {
      const dt = Math.max(0, Math.min(0.2, now - (q.thT ?? now))); q.thT = now;
      if (p.spin && p.spin > 0) { q.th = (q.hd + 360 * (1 - p.spin / 0.32)) % 360; }
      else {
        let d = ((q.hd - q.th) % 360 + 540) % 360 - 180;
        if (Math.abs(d) > 150) d = (p.vd < -3 ? (Math.cos(q.th * Math.PI / 180) > 0 ? -1 : 1) : (Math.cos(q.th * Math.PI / 180) > 0 ? 1 : -1)) * Math.abs(d);   // right about: through the front, unless he is on his way up the picture
        // he swings round and settles: quick at first, easing into it
        const w = Math.min(Math.abs(d), Math.min(at === 0 ? 1700 : ap === 'run' ? 900 : 640, (at === 0 ? 26 : ap === 'run' ? 11 : 8.5) * Math.abs(d) + 20) * dt);
        q.th = ((q.th + Math.sign(d) * w) % 360 + 360) % 360;
      }
    }
    // what we see of it: a man going across the picture is turned a little toward us, so his chest and his number show
    const cs = Math.cos(q.th * Math.PI / 180), el = Math.asin(Math.max(-1, Math.min(1, Math.sin(q.th * Math.PI / 180)))) * 180 / Math.PI, ev = el + 33 * Math.max(0, 1 - Math.abs(el) / 60);
    if (Math.abs(cs) > 0.06 || q.mir === undefined) q.mir = Math.abs(cs) > 0.06 ? cs > 0 : aim > 0;
    const yaw = this.toon ? undefined : cs >= 0 ? ev : 180 - ev, view: 'front' | 'back' | 'side' = Math.abs(el) < 45 ? 'side' : el > 0 ? 'front' : 'back';
    q.vw = view;
    const face = Math.abs(cs) < 0.12 ? aim : cs > 0 ? 1 : -1;
    return { ap, view, face, blend, yaw, mir: q.mir as boolean };
  }

  /** where he is in what he is doing: the figure unfolds its movements from this (see athlete.ts) */
  private motion(p: PSprite) {
    const mine = this.relBy === p.pid && this.v < this.relAt + 1.2 && this.relAt - this.v < 1.6, has = this.ball.holder === p.pid && !this.ball.fly;
    return { age: Math.max(0, this.animT - (p.poseV ?? this.animT)), ageF: p.fromAge ?? 9, ju: p.jd > 0 ? Math.min(1, p.jt / p.jd) : undefined, gr: p.downAt !== undefined ? this.v - p.downAt : 9, hit: p.hit, rel: mine ? this.relAt - this.v : undefined, db: has ? Math.abs(Math.sin(p.dph ?? this.v * 7.5)) : undefined, has, xo: has && p.xover && p.xover > 0 ? 1 - p.xover / 0.28 : undefined, xk: p.xkind, rcv: this.ball.fly?.to === p.pid, va: hash01(p.pid + '|va') };
  }
  /** The heading of his head: toward the ball (or the rim, when he shoots or drives), no further round than a neck goes. */
  private lookOf(p: PSprite, ap: AthPose, yaw: number, now: number) {
    const q = p as any, has = this.ball.holder === p.pid && !this.ball.fly, B = this.basket(p.side), dt = Math.max(0, Math.min(0.2, now - (q.lkT ?? now))); q.lkT = now;
    let want = yaw;
    if (!HEADS.has(ap)) {
      const mate = has && ap !== 'dribble' ? null : null, bp = this.ballPos(), t = has ? { x: B.x, d: B.d } : bp; void mate;
      const dx = t.x - p.x, dd = (t.d - p.d) * 0.68;
      if (Math.hypot(dx, dd) > 1.6) { const a = Math.atan2(dd, dx) * 180 / Math.PI; let d = ((a - yaw + 540) % 360) - 180; const mx = ap === 'run' ? 78 : 68; if (Math.abs(d) > 150) d = Math.sign(q.lk !== undefined ? ((q.lk - yaw + 540) % 360) - 180 || d : d) * mx; want = yaw + Math.max(-mx, Math.min(mx, d)); }
    }
    if (q.lk === undefined) q.lk = want;
    const d = ((want - q.lk + 540) % 360) - 180, far = Math.abs(((yaw - q.lk + 540) % 360) - 180) > 85;
    q.lk = (q.lk + d * Math.min(1, dt * (far ? 22 : 9)) + 360) % 360;
    return q.lk as number;
  }
  private drawArenaPlayer(p: PSprite, time: number) {
    const q = this.proj(p.x, p.d);
    const { X, Y } = this.toCanvas(q.x, q.y);
    const lk = this.looksOf(p.pid);
    const pose = this.poseOf(p);
    const sp = Math.hypot(p.vx, p.vd);
    const lift = p.z * VZ * depthScale(p.d) * this.K;
    const H = this.heightPx(lk, p.d);
    const g = this.ctx;
    const { ap, view, face, blend, yaw, mir } = this.drawState(p, time, pose, sp);
    const nm = (this.o.names[p.pid] ?? '').split(' ').slice(1).join(' ').toUpperCase();
    // weight: he leans the way he is pushing – into a burst, back when he puts on the brakes, inside on a bend
    const w = p as any, now = this.animT, dtA = Math.max(0, Math.min(0.1, now - (w.tiltT ?? now))); w.tiltT = now;
    if (dtA > 0) {
      const ax = (p.vx - (w.lvx ?? p.vx)) / dtA, ad = (p.vd - (w.lvd ?? p.vd)) / dtA, kA = Math.min(1, dtA * 11); w.lvx = p.vx; w.lvd = p.vd;
      w.ax = (w.ax ?? 0) + (Math.max(-45, Math.min(45, ax)) - (w.ax ?? 0)) * kA; w.ad = (w.ad ?? 0) + (Math.max(-45, Math.min(45, ad)) - (w.ad ?? 0)) * kA;
    }
    const upright = ap === 'run' || ap === 'dribble' || ap === 'stand' || ap === 'ready' || ap === 'loose' || ap === 'stance' || ap === 'gather', go = Math.min(1, sp / 7), acc = sp > 0.5 ? go * ((w.ax ?? 0) * p.vx + (w.ad ?? 0) * p.vd) / sp : 0;   // (he is upright again by the time he has stopped)
    const tilt = upright ? Math.max(-0.2, Math.min(0.17, acc * 0.008)) : 0, roll = lift > 2 || !upright ? 0 : Math.max(-0.12, Math.min(0.12, (w.ax ?? 0) * 0.0054 * (acc < 0 ? go : 1)));
    w.tilt = (w.tilt ?? 0) + (tilt - (w.tilt ?? 0)) * Math.min(1, dtA * 12); w.roll = (w.roll ?? 0) + (roll - (w.roll ?? 0)) * Math.min(1, dtA * 12);
    // the way he goes in the picture, and where he looks: at the ball, as far as his neck turns
    const pvx = p.vx, pvd = p.vd * 0.68, pm = Math.hypot(pvx, pvd) || 1, look = this.toon ? undefined : this.lookOf(p, ap, yaw!, now);
    const hands = drawAthlete(g, Math.round(X), Math.round(Y - lift), { H, crisp: this.toon, light: !this.toon, headU: this.headU(p.d), face, pose: ap, ph: ap === 'shimmy' ? time * 7 : ap === 'stand' || ap === 'ready' || ap === 'loose' || ap === 'hips' ? time * 2.6 + hash01(p.pid) * 6 : p.ph, amp: Math.min(1, sp / 15), v: sp, air: lift > 2, kit: this.kitOf(p.side), body: lk, shorts: this.shortsLen(), font: this.font, view, yaw, mir, name: nm, hand: p.hand ?? 1, t: p.pt > 0 ? p.pt : 0, ...this.motion(p), from: blend < 1 ? p.fromPose : undefined, blend, tilt: w.tilt, roll: w.roll, mx: pvx / pm, my: pvd / pm, across: sp > 0.5 ? Math.abs(p.vx) / sp : undefined, look, tm: now });
    (p as any).feet = hands.feet;
    if (this.ball.holder === p.pid && !this.ball.fly) this.drawHeldBall(p, hands, Y, pose, H);
    // on fire: embers rising off a hot shooter
    if (this.hot.get(p.pid) && !this.ff) {
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 9; i++) {
        const u = (time * 0.9 + i * 0.37 + hash01(p.pid + i)) % 1, fx = X + Math.sin(time * 3 + i * 2.1) * H * (0.1 + 0.1 * u) + (hash01(p.pid + 'e' + i) - 0.5) * H * 0.3, fy = Y - lift - H * (0.1 + 0.95 * u), r = H * 0.022 * (1 - u * 0.7);
        const gl = g.createRadialGradient(fx, fy, 0, fx, fy, r * 2.6); gl.addColorStop(0, `rgba(255,226,140,${0.9 * (1 - u)})`); gl.addColorStop(0.4, `rgba(255,130,40,${0.55 * (1 - u)})`); gl.addColorStop(1, 'rgba(255,80,10,0)');
        g.fillStyle = gl; g.fillRect(fx - r * 3, fy - r * 3, r * 6, r * 6);
      }
      g.restore();
    }
  }

  /** the ball in the hands: bounced on a dribble (switching hands on a crossover), above the head on a shot */
  private drawHeldBall(p: PSprite, h: Hands, floorY: number, pose: Pose, H: number) {
    const r = H * 0.062;
    let x = h.front.x, y = h.front.y + r * 0.6;
    if (pose === 'dribble' || pose === 'run' || pose === 'stand' || pose === 'protect' || pose === 'backdown') {
      const hand = (p.hand ?? 1) > 0 || pose === 'protect' || pose === 'backdown' ? h.front : h.back;   // shielded: always the hand away from his man
      const top = hand.y + r, bottom = floorY - r;
      const t = Math.abs(Math.sin(p.dph ?? this.v * 7.5));
      x = hand.x; y = bottom - (bottom - top) * Math.min(1, t / 0.88);   // (at the top of the bounce it rides in the hand)
      if (p.xover && p.xover > 0) {
        const u = 1 - p.xover / 0.28;
        x = h.back.x + (h.front.x - h.back.x) * ((p.hand ?? 1) > 0 ? u : 1 - u);
        if (p.xkind === 'btl') y = bottom - r * 0.2 - Math.sin(u * Math.PI) * r * 0.6; // low, through the legs
        else if (p.xkind === 'btb') { y = (h.front.y + floorY) / 2 + r; if (u > 0.3 && u < 0.7) return; } // around the back: hidden behind him
        else y = bottom - r * 0.4 - Math.sin(u * Math.PI) * r * 2;
      }
    } else if (pose === 'shoot' || pose === 'jump' || pose === 'celebrate' || pose === 'dunk' || pose === 'layup' || pose === 'hook' || pose === 'fadekick') y = h.front.y - r * 0.9;
    else if (pose === 'windmill' || pose === 'tomahawk') { x = h.front.x; y = h.front.y; }
    else if (pose === 'triple') { x = (h.front.x + h.back.x) / 2; y = (h.front.y + h.back.y) / 2 + r * 0.1; }
    else if (pose === 'chin') { x = (h.front.x + h.back.x) / 2; y = (h.front.y + h.back.y) / 2 + r * 0.3; }
    else if (pose === 'shootlow') { x = (h.front.x + h.back.x) / 2; y = Math.min(h.front.y, h.back.y) - r * 0.6; }   // two hands, in front of his face   // the ball rides the sweeping hand
    else if (pose === 'gather') { x = (h.front.x + h.back.x) / 2; y = (h.front.y + h.back.y) / 2 - r * 0.2; }
    else if ((pose === 'reb' || pose === 'pass') && (p as any).vw !== 'side') { x = (h.front.x + h.back.x) / 2; y = (h.front.y + h.back.y) / 2; }
    // seen from behind, a ball held at his chest is beyond him: only what sticks out shows
    const beyond = (p as any).vw === 'back' && y > h.head.y + r * 0.6;
    if (beyond) this.ctx.globalCompositeOperation = 'destination-over';
    { const q = this.settle(x, y, 46); this.ballHD(q.X, q.Y, r, pose === 'dribble' || pose === 'run' || pose === 'protect' ? (p.dph ?? this.v * 7.5) * 0.5 * (p.face || 1) : 0.4); }
    if (beyond) this.ctx.globalCompositeOperation = 'source-over';
    // remember where the ball really is in his hands, so a pass or a shot leaves from there
    if (!this.ff) {
      const s0 = depthScale(p.d), vx = x / this.K + this.camX, vy = y / this.K + this.camY, fy = this.proj(p.x, p.d).y;
      this.heldAt = { pid: p.pid, x: 47 + (vx - AXC) / (AFX * s0), z: Math.max(0.3, (fy - vy) / (VZ * s0)), v: this.v };
    }
  }
  /** where the ball was drawn last (view units), so that a scoop off the floor or a hand-over is a movement and not a blink */
  private ballSeen: { x: number; y: number; v: number } | null = null;
  private settle(X: number, Y: number, vmax: number) {
    const vx = X / this.K + this.camX, vy = Y / this.K + this.camY, o = this.ballSeen, dt = o ? this.v - o.v : 9;
    let x = vx, y = vy;
    if (o && dt >= 0 && dt < 0.12 && !this.ff) { const m = vmax * AFX * Math.max(dt, 0.004), l = hyp(vx - o.x, vy - o.y); if (l > m && l < 14 * AFX) { x = o.x + (vx - o.x) * m / l; y = o.y + (vy - o.y) * m / l; } }
    this.ballSeen = { x, y, v: this.v };
    return { X: (x - this.camX) * this.K, Y: (y - this.camY) * this.K };
  }
  private ballHD(x: number, y: number, r: number, rot = 0) {
    const c = ballPic(r, rot); this.ctx.drawImage(c, Math.round(x - c.width / 2), Math.round(y - c.height / 2));
  }
  /** loose or flying ball (arena) */
  private drawBallArena(time: number) {
    const b = this.ball, p = this.proj(b.x, b.d, b.z), P = this.toCanvas(p.x, p.y);
    const r = this.heightPx({ ht: 79 } as Look, b.d) * 0.062;
    const q = this.settle(P.X, P.Y - r, b.fly ? 95 : 55);
    this.ballHD(q.X, q.Y, r, b.fly ? -this.v * 9 * (b.fly.x1 >= b.fly.x0 ? 1 : -1) : b.x * 1.6); void time;
  }

  /** The basket: a padded base behind the baseline, two arms reaching over it, the glass, the shot clock on top of it,
   *  the rim (its back half before the ball, its front half and the net after). */
  private drawHoop(side: 'h' | 'a', time: number, front: boolean) {
    const g = this.ctx, K = this.K;
    const B = this.basket(side), s = this.dir(side);
    const C = (x: number, d: number, z: number) => { const q = this.proj(x, d, z); return this.toCanvas(q.x, q.y); };
    const e0 = C(B.x + s * 1.5, 25, 10); if (e0.X < -30 * K || e0.X > this.buf!.width + 30 * K) return;   // out of the picture
    const rr = 0.78, sc = depthScale(25), F = VZ * sc * K;   // rim radius in feet; pixels per foot of height
    const poly = (pts: { X: number; Y: number }[], fill?: string | CanvasGradient, stroke?: string, w = 1) => { g.beginPath(); pts.forEach((v, i) => (i ? g.lineTo(v.X, v.Y) : g.moveTo(v.X, v.Y))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = w; g.stroke(); } };
    const bx = B.x + s * 1.3;   // the plane of the glass
    if (!front) {
      const [pc] = this.tc('h');
      const X0 = B.x + s * 9.2, X1 = B.x + s * 15, z1 = 3.5, d0 = 22.4, d1 = 27.6;
      // the shadow of the board and the ring, straight under them
      { const m = C(B.x + s * 0.7, 25, 0), w = 8.6 * AFX * K; g.globalAlpha = 0.24; g.drawImage(softShadow(), m.X - w / 2, m.Y - w * 0.16, w, w * 0.32); g.globalAlpha = 1; }
      // the base: a padded block on wheels – its top, the face toward the court, the face toward the camera with the badge
      { const m = C((X0 + X1) / 2, 25.6, 0), w = 11.5 * AFX * K; g.globalAlpha = 0.6; g.drawImage(softShadow(), m.X - w / 2, m.Y - w * 0.13, w, w * 0.26); g.globalAlpha = 1; }
      { const a = C(X0, d1, 0), b = C(X1, d1, 0), x0 = Math.min(a.X, b.X), w = Math.abs(b.X - a.X), gl = g.createLinearGradient(0, a.Y, 0, a.Y + 2.6 * F), [r0, g0, b0] = [1, 3, 5].map(q => parseInt(pc.slice(q, q + 2), 16)); gl.addColorStop(0, `rgba(${r0},${g0},${b0},0.34)`); gl.addColorStop(1, `rgba(${r0},${g0},${b0},0)`); g.fillStyle = gl; g.fillRect(x0, a.Y, w, 2.6 * F); }
      g.fillStyle = '#0d0e13'; for (const x of [X0 + s * 0.9, X1 - s * 0.9]) { const w = C(x, d1, 0.15); g.beginPath(); g.ellipse(w.X, w.Y, 0.42 * F, 0.38 * F, 0, 0, 7); g.fill(); }
      g.lineJoin = 'round'; const zb = 0.28, soft = (pts: { X: number; Y: number }[], fill: string | CanvasGradient, edge: string) => { poly(pts, fill, edge, 0.5 * F); poly(pts, fill); };
      const face = g.createLinearGradient(0, C(X0, d1, z1).Y, 0, C(X0, d1, 0).Y); face.addColorStop(0, shade(pc, 1.16)); face.addColorStop(0.16, shade(pc, 0.98)); face.addColorStop(1, shade(pc, 0.46));
      poly([C(X0, d0, z1), C(X0, d1, z1), C(X1, d1, z1), C(X1, d1, zb), C(X0, d1, zb), C(X0, d0, zb)], undefined, 'rgba(10,8,14,0.75)', 0.86 * F);
      soft([C(X0, d0, z1), C(X0, d1, z1), C(X0, d1, zb), C(X0, d0, zb)], shade(pc, 0.6), shade(pc, 0.6));
      soft([C(X0, d1, z1), C(X1, d1, z1), C(X1, d1, zb), C(X0, d1, zb)], face, shade(pc, 0.7));
      { const t = g.createLinearGradient(C(X0, d1, z1).X, 0, C(X1, d1, z1).X, 0); t.addColorStop(0, shade(pc, 1.34)); t.addColorStop(1, shade(pc, 1.06)); soft([C(X0, d0, z1), C(X1, d0, z1), C(X1, d1, z1), C(X0, d1, z1)], t, shade(pc, 1.18)); }
      // the seams of the padding and the light along its front edge
      g.lineCap = 'round'; for (const q of [0.333, 0.667]) { const x = X0 + (X1 - X0) * q, a = C(x, d1, z1), b = C(x, d1, zb), c = C(x, d0, z1); g.strokeStyle = 'rgba(0,0,0,0.20)'; g.lineWidth = 0.12 * F; g.beginPath(); g.moveTo(c.X, c.Y); g.lineTo(a.X, a.Y); g.lineTo(b.X, b.Y); g.stroke(); }
      { const a = C(X0, d1, z1), b = C(X1, d1, z1); g.strokeStyle = 'rgba(255,255,255,0.34)'; g.lineWidth = 0.12 * F; g.beginPath(); g.moveTo(a.X, a.Y); g.lineTo(b.X, b.Y); g.stroke(); }
      { const m = C((X0 + X1) / 2, d1, 1.9), em = this.emblemOk ? this.emblemImg : null, q = 2.9 * F; if (em) g.drawImage(em, m.X - q / 2, m.Y - q / 2, q, q); else { g.save(); g.translate(m.X, m.Y); g.fillStyle = 'rgba(255,255,255,0.88)'; g.font = `700 ${Math.round(1.7 * F)}px ${AFONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(this.o.home.abbr, 0, 0); g.restore(); } }
      // the arms: thick steel, padded underneath where a man could run into it
      const beam = (pts: [number, number][], w: number, a: string, hi: string) => {
        g.lineJoin = 'round'; g.lineCap = 'round';
        for (const [col, ww, off] of [['rgba(12,14,20,0.9)', w + 0.16, 0], [a, w, 0], [hi, w * 0.24, -0.27 * w]] as [string, number, number][]) { g.strokeStyle = col; g.lineWidth = ww * F; g.beginPath(); pts.forEach(([x, z], i) => { const v = C(B.x + s * x, 25, z); i ? g.lineTo(v.X, v.Y + off * F) : g.moveTo(v.X, v.Y + off * F); }); g.stroke(); }
      };
      beam([[12.6, 3.4], [9.6, 9.8], [2.2, 12.1]], 0.42, '#5a6273', '#a5aec0');
      beam([[11, 3.4], [7.4, 8.4], [2.2, 10.6]], 0.62, '#3d4453', '#8690a4');
      beam([[10.9, 3.7], [7.5, 8.3]], 0.86, shade(pc, 0.9), shade(pc, 1.4));
      beam([[2.3, 9.9], [2.3, 12.5]], 0.36, '#5a6273', '#a5aec0');
      // the glass: the stands show through it, a sheen across it, a steel frame, the target, padding along the bottom
      const bb = (d: number, z: number) => C(bx, d, z), Q = [bb(22, 13), bb(28, 13), bb(28, 9.5), bb(22, 9.5)];
      const th = 0.22, back = (d: number, z: number) => C(bx + s * th, d, z);
      poly([back(22, 13), back(28, 13), bb(28, 13), bb(22, 13)], '#dfe5ef');
      const gl = g.createLinearGradient(Q[0].X, Q[0].Y, Q[2].X, Q[2].Y); gl.addColorStop(0, 'rgba(214,232,255,0.40)'); gl.addColorStop(0.45, 'rgba(190,214,248,0.18)'); gl.addColorStop(0.55, 'rgba(235,244,255,0.42)'); gl.addColorStop(0.7, 'rgba(190,214,248,0.16)'); gl.addColorStop(1, 'rgba(200,222,250,0.26)');
      poly(Q, gl, 'rgba(20,26,38,0.55)', 0.34 * F); poly(Q, undefined, '#f3f6fb', 0.2 * F);
      poly([bb(24, 11.5), bb(26, 11.5), bb(26, 10), bb(24, 10)], undefined, '#ffffff', 0.15 * F);
      { const a = bb(22, 9.5), b2 = bb(28, 9.5); g.lineCap = 'round'; g.strokeStyle = shade(pc, 0.6); g.lineWidth = 0.42 * F; g.beginPath(); g.moveTo(a.X, a.Y); g.lineTo(b2.X, b2.Y); g.stroke(); g.strokeStyle = pc; g.lineWidth = 0.24 * F; g.beginPath(); g.moveTo(a.X, a.Y - 0.06 * F); g.lineTo(b2.X, b2.Y - 0.06 * F); g.stroke(); }
      // the shot clock on top; the board's edge lights up red when a clock runs out
      const ck = this.tl && this.tl.items.length ? this.tl.clockAt(this.v) : null, sv = ck?.shot != null ? Math.ceil(ck.shot - 1e-6) : null, itv = this.tl?.items[Math.min(this.cur, this.tl.items.length - 1)]?.e, pv = this.tl?.items[Math.max(0, this.cur - 1)]?.e, out = !!ck && (ck.left <= 0.05 || (sv === 0 && [itv, pv].some(q => q?.k === 'tov' && /shot.?clock/i.test(q.txt))));
      poly([bb(23.5, 15.5), bb(26.5, 15.5), bb(26.5, 13.4), bb(23.5, 13.4)], '#0b0d12', '#2a3040', 0.12 * F);
      if (sv != null) {
        // the digits lie in the plane of the glass
        const o0 = bb(25, 14.45), ud = bb(26, 14.45), ux = ud.X - o0.X, uy = ud.Y - o0.Y;
        g.save(); g.transform(ux / 30, uy / 30, 0, F / 30, o0.X, o0.Y); g.font = `700 54px ${AFONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.shadowColor = '#ff3020'; g.shadowBlur = 6; g.fillStyle = sv <= 5 ? '#ff4a36' : '#ffb03a'; g.fillText(String(sv), 0, 2, 78); g.restore();
      }
      if (out) { g.save(); g.shadowColor = '#ff2a1a'; g.shadowBlur = 2.4 * K; poly(Q, 'rgba(255,40,20,0.12)', '#ff3b28', 0.26 * F); g.restore(); }
      // the rim's bracket and its back half
      poly([C(bx, 24.6, 10.25), C(bx, 25.4, 10.25), C(B.x + s * rr * 0.9, 25.25, 10), C(B.x + s * rr * 0.9, 24.75, 10)], '#b9430f');
      const c0 = C(B.x, 25, 10), rx = rr * AFX * sc * K, ry = rr * AFY * sc * K;
      g.strokeStyle = '#a53a0c'; g.lineWidth = 0.24 * F; g.beginPath(); g.ellipse(c0.X, c0.Y, rx, ry, 0, Math.PI, Math.PI * 2); g.stroke();
      this.drawNet(side, time, true);
      return;
    }
    this.drawNet(side, time, false);
    const c0 = C(B.x, 25, 10), rx = rr * AFX * sc * K, ry = rr * AFY * sc * K;
    g.lineCap = 'round';
    g.strokeStyle = '#7d2a06'; g.lineWidth = 0.30 * F; g.beginPath(); g.ellipse(c0.X, c0.Y + 0.05 * F, rx, ry, 0, 0, Math.PI); g.stroke();
    g.strokeStyle = '#ff6a1f'; g.lineWidth = 0.22 * F; g.beginPath(); g.ellipse(c0.X, c0.Y, rx, ry, 0, 0, Math.PI); g.stroke();
    g.strokeStyle = 'rgba(255,214,170,0.9)'; g.lineWidth = 0.07 * F; g.beginPath(); g.ellipse(c0.X, c0.Y - 0.06 * F, rx, ry, 0, 0.5, 1.7); g.stroke();
  }
  /** The net: cords knotted into diamonds, hanging from the rim; the ball bellies it out on its way through, then it whips. */
  private drawNet(side: 'h' | 'a', time: number, back: boolean) {
    const g = this.ctx, K = this.K, B = this.basket(side), n = 10, lv = 5;
    const live = this.net[side], u = live > 0 ? 1 - live / 0.8 : 1, sway = live > 0 ? Math.sin(time * 30) * live * 0.55 : Math.sin(time * 1.3 + B.x) * 0.012;
    const R = [0.76, 0.66, 0.56, 0.48, 0.44, 0.47], node = (l: number, i: number) => {
      const bulge = live > 0 ? 0.42 * Math.exp(-Math.pow(l - u * 9, 2) / 1.6) : 0, a = (i + (l % 2) * 0.5) / n * Math.PI * 2, r = R[l] * (1 + bulge);
      const flick = live > 0 && u > 0.5 ? Math.sin((u - 0.5) * 9) * 0.22 * (l / lv) * live : 0;
      const q = this.proj(B.x + Math.cos(a) * r + sway * (l / lv) * (l / lv), 25 + Math.sin(a) * r, 10 - l * 0.36 + flick), P = this.toCanvas(q.x, q.y);
      return { X: P.X, Y: P.Y, back: Math.sin(a) < 0 };
    };
    g.save(); g.lineCap = 'round'; g.lineWidth = Math.max(1, 0.15 * K); g.strokeStyle = back ? 'rgba(196,200,208,0.62)' : 'rgba(255,255,255,0.95)';
    g.beginPath();
    for (let l = 0; l < lv; l++) for (let i = 0; i < n; i++) {
      const a = node(l, i);
      for (const j of [l % 2 ? i : i - 1, l % 2 ? i + 1 : i]) { const b = node(l + 1, (j + n) % n); if ((a.back && b.back) !== back) continue; g.moveTo(a.X, a.Y); g.lineTo(b.X, b.Y); }
    }
    g.stroke(); g.restore();
  }

  /** crisp overlays drawn at full resolution: the ball handler's name, labels, floaters */
  private drawOverlays(time: number) {
    if (this.tl && this.introT >= 0 && this.introT < 6.3 && !this.ff && !this.replaying) return;   // (the line-ups are up: no name plates around them)
    const b = this.ball;
    const effH = (pid: string) => { const ht = this.looksOf(pid).ht || 79; return 79 + (ht - 79) * 2.1; };   // as drawn (heights exaggerated)
    const topOf = (p: PSprite) => { const q = this.proj(p.x, p.d); return { x: q.x, y: q.y - (effH(p.pid) / 12) * VZ * depthScale(p.d) * 1.08 - p.z * VZ * depthScale(p.d) }; };
    // stars wear a star over their head (a superstar two): where the best players are, at a glance
    // stars wear an icon at their feet (as in Madden): a gold ring with a star; a superstar a double ring, two stars
    const g0 = this.ctx;
    const ring = (q: { x: number; y: number }, rr: number, c: string, w = 0.5, alpha = 0.95) => {
      g0.save(); g0.globalAlpha = alpha; g0.strokeStyle = c; g0.lineWidth = w;
      g0.beginPath(); g0.ellipse(q.x, q.y, rr * 1.6, rr * 0.55, 0, 0, Math.PI * 2); g0.stroke(); g0.restore();
    };
    const spark = (x: number, y: number) => {
      // a small five-pointed star
      g0.save(); g0.fillStyle = '#ffd34d'; g0.strokeStyle = '#7a5a00'; g0.lineWidth = 0.25; g0.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? 0.55 : 1.25; g0.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
      g0.closePath(); g0.fill(); g0.stroke(); g0.restore();
    };
    // a skill comes alive (as Madden's X-factors): a glowing ring at his feet, the skill's icon rising from it and its name
    this.xfs = this.xfs.filter(x => this.v - x.at < 1.6 && this.v >= x.at);
    for (const x of this.xfs) {
      const p = this.players.get(x.pid); if (!p) continue;
      const u = (this.v - x.at) / 1.6, q = this.proj(p.x, p.d), sc = depthScale(p.d), rr = 3.4 * sc;
      const col = x.gold ? '#ffd34d' : '#6fe3ff', fade = u < 0.75 ? 1 : 1 - (u - 0.75) / 0.25;
      g0.save();
      g0.globalAlpha = 0.35 * fade; g0.fillStyle = col; g0.beginPath(); g0.ellipse(q.x, q.y, rr * (1.4 + u * 1.2), rr * (0.5 + u * 0.4), 0, 0, Math.PI * 2); g0.fill();
      g0.globalAlpha = 0.95 * fade; g0.strokeStyle = col; g0.lineWidth = 0.6; g0.beginPath(); g0.ellipse(q.x, q.y, rr * (1.1 + u * 1.6), rr * (0.4 + u * 0.55), 0, 0, Math.PI * 2); g0.stroke();
      const iy = q.y + rr * 0.9 + 2.2 * sc - u * 1.2, fs = 4.4 * sc;
      g0.globalAlpha = fade; g0.textAlign = 'center'; g0.textBaseline = 'middle';
      g0.fillStyle = 'rgba(0,0,0,.6)'; g0.beginPath(); g0.arc(q.x, iy, fs * 0.66, 0, Math.PI * 2); g0.fill();
      g0.strokeStyle = col; g0.lineWidth = 0.45; g0.stroke();
      g0.font = `${fs}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; g0.fillStyle = '#fff'; g0.fillText(x.i, q.x, iy + 0.15);
      g0.restore();
      this.text(x.name, q.x, iy + fs * 0.9 + 1.5, col, 4, true, fade);
    }
    for (const p of this.players.values()) {
      if (p.leaving) continue;
      const st = this.starOf(p.pid); if (!st) continue;
      const q = this.proj(p.x, p.d), rr = 4.6 * depthScale(p.d), fy = q.y + rr * 0.3 + 0.1;
      if (st >= 2) { spark(q.x - 1.5, fy); spark(q.x + 1.5, fy); } else spark(q.x, fy);
    }
    // the shooter: a ring at his feet in the colour of the look he got (green open, yellow contested, red smothered)
    const dr = this.dRing;
    if (dr && this.v >= dr.from && this.v <= dr.until) {
      const p = this.players.get(dr.pid);
      if (p) {
        const q = this.proj(p.x, p.d), c = dr.v === 'beaten' ? '#5dff8a' : dr.v === 'on' ? '#ff5a4a' : '#ffd34d', rr = 4.6 * depthScale(p.d);
        // a glowing disc and ring in the colour of the look
        g0.save(); g0.translate(q.x, q.y); g0.scale(1.6, 0.52); g0.globalAlpha = 0.5;
        const gl = g0.createRadialGradient(0, 0, rr * 0.2, 0, 0, rr); gl.addColorStop(0, c + '00'); gl.addColorStop(0.75, c + '66'); gl.addColorStop(1, c + 'cc');
        g0.fillStyle = gl; g0.beginPath(); g0.arc(0, 0, rr, 0, Math.PI * 2); g0.fill(); g0.restore();
        ring(q, rr, c, 0.42, 1);
      }
    }
    this.tagPos = null; this.plates = [];
    if (this.tag) {
      const tg = this.tag; tg.t += 1 / 60;
      const p = this.players.get(tg.pid);
      if (!p || tg.t > tg.dur) this.tag = null;
      else { const t = topOf(p); this.tagPos = { x: t.x, y: t.y - 12 - tg.t * 4, n: tg.text.length }; this.text(tg.text, t.x, t.y - 12 - tg.t * 4, tg.color, 6, true, 1 - Math.max(0, tg.t / tg.dur - 0.7) / 0.3); }
    }
    // whose ball it is – and, while a pass is on its way, whose it is going to be
    const mk = b.holder && !b.fly ? b.holder : b.fly?.good ? b.fly.to : null;
    if (mk) {
      const p = this.players.get(mk);
      if (p) {
        const t = topOf(p);
        const yy = t.y - 2.2 + Math.sin(time * 5) * 0.3;
        g0.save(); g0.fillStyle = '#ffd34d'; g0.strokeStyle = 'rgba(8,10,16,0.75)'; g0.lineWidth = 0.35; g0.lineJoin = 'round';
        g0.beginPath(); g0.moveTo(t.x - 1.5, yy - 0.9); g0.lineTo(t.x + 1.5, yy - 0.9); g0.lineTo(t.x, yy + 0.8); g0.closePath(); g0.stroke(); g0.fill(); g0.restore();
        if (this.label?.pid !== p.pid) this.tagAt(surname(this.o.names[p.pid] ?? ''), t.x, yy - 3.6, this.starOf(p.pid) > 0 ? '#ffd34d' : '#ffffff', this.tc(p.side)[0]);
      }
    }
    if (this.label) { const p = this.players.get(this.label.pid); if (p) { const t = topOf(p); this.tagAt(surname(this.o.names[p.pid] ?? ''), t.x, t.y - 5, '#ffffff', this.tc(p.side)[0], 1.15); } }
    if (this.label2 && this.label2.pid !== this.label?.pid) { const p = this.players.get(this.label2.pid); if (p) { const q = this.proj(p.x, p.d); this.tagAt(surname(this.o.names[p.pid] ?? ''), q.x, q.y + 4.4, '#e9edf5', this.tc(p.side)[0], 0.9); } }
    for (const o of this.placeFloaters((x, d, z) => this.proj(x, d, Math.min(z, 9)), 6, 6, this.camX + 22, this.camX + VW / this.z - 30, this.camY + 6.5, 8, p => { const t = topOf(p); return { x: t.x, y: t.y - 4 }; })) this.text(o.f.text, o.x, o.y, o.f.color, o.f.big ? 11 : 7, true, o.alpha);
    // the big calls in the middle of the picture, one under the other
    { let y = 0; for (const f of this.floaters) if (!f.at) { const u = f.t / f.dur, h = f.big ? 16 : 8; this.text(f.text, VW / 2, Math.max(y, (f.big ? 70 : 20) - u * (f.big ? 10 : 4)), f.color, h, true, 1 - Math.max(0, u - 0.7) / 0.3, true); y = Math.max(y, (f.big ? 70 : 20) - u * (f.big ? 10 : 4)) + h * 1.25; } }
  }

  // ---------------------------------------------------------------- broadcast look
  private lightC: HTMLCanvasElement | null = null;
  private introT = -1;   // the intro card's own clock (real time), from the start of a broadcast that begins at the tip

  /** Arena lights: the court lit from above, the stands in the dark, a soft vignette. */
  private drawLighting(time: number) {
    const g = this.ctx;
    g.setTransform(this.R, 0, 0, this.R, 0, 0);
    const W = VW * S, H = this.vh * S;
    // out of the lamps' reach the picture falls off toward its corners (one picture, kept)
    if (!this.lightC) {
      const c = document.createElement('canvas'); c.width = 320; c.height = 180; const x = c.getContext('2d')!; x.scale(320 / W, 180 / H);
      const v = x.createRadialGradient(W / 2, H * 0.56, H * 0.42, W / 2, H * 0.56, W * 0.66);
      v.addColorStop(0, 'rgba(4,5,12,0)'); v.addColorStop(0.7, 'rgba(4,5,12,0.16)'); v.addColorStop(1, 'rgba(4,5,12,0.5)');
      x.fillStyle = v; x.fillRect(0, 0, W, H); this.lightC = c;
    }
    g.drawImage(this.lightC, 0, 0, W, H);
    // camera flashes in the stands after a big play
    if (this.cheer > 0.3 && !this.ff) for (let i = 0; i < 5; i++) {
      const h1 = hash01(`fl${Math.floor(time * 6)}|${i}`);
      if (h1 > 0.35) continue;
      const fx = hash01(`fx${Math.floor(time * 6)}|${i}`) * W, fy = 8 + hash01(`fy${Math.floor(time * 6)}|${i}`) * H * 0.2;
      const f = g.createRadialGradient(fx, fy, 0, fx, fy, 13); f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(0.18, 'rgba(235,242,255,0.65)'); f.addColorStop(1, 'rgba(220,232,255,0)');
      g.fillStyle = f; g.fillRect(fx - 13, fy - 13, 26, 26);
    }
  }

  private emb: Partial<Record<Side, HTMLImageElement>> = {};
  private embOf(sd: Side) {
    if (typeof Image === 'undefined') return null;
    let im = this.emb[sd];
    if (!im) { const t = sd === 'h' ? this.o.home : this.o.away; im = new Image(); im.src = emblemURL(t.tid, t.abbr, sd === 'h' ? this.o.homeName ?? t.abbr : t.abbr, this.tc(sd), true); this.emb[sd] = im; }
    return im.complete && im.naturalWidth ? im : null;
  }
  private barMemo: { k: number; per: number; to: Record<Side, number>; pf: Record<Side, number> } | null = null;
  /** Timeouts used and team fouls this period, as of the event shown. */
  private barState(per: number) {
    const k = Math.min(this.cur, (this.tl?.items.length ?? 0));
    if (this.barMemo && this.barMemo.k === k && this.barMemo.per === per) return this.barMemo;
    const to = { h: 0, a: 0 }, pf = { h: 0, a: 0 };
    const items = this.tl?.items ?? [];
    for (let i = 0; i < k; i++) {
      const e = items[i].e;
      if (e.k === 'timeout' && (e.s === 'h' || e.s === 'a')) to[e.s]++;
      if (e.p === per) for (const d of e.d ?? []) if (d[1] === 'pf') { const sd = this.o.side[d[0]] as Side; if (sd) pf[sd] += d[2]; }
    }
    return (this.barMemo = { k, per, to, pf });
  }
  /** The broadcast bar along the bottom: both teams with emblem, score, timeouts left and the bonus; the period,
   *  the game clock and the shot clock; then the play call or the last play. */
  private drawBottomBar() {
    if (!this.tl || !this.tl.items.length) return;
    const g = this.ctx;
    g.setTransform(this.R, 0, 0, this.R, 0, 0);
    const W = VW * S, H = BAR_H, y0 = this.vh * S - H;
    const c = this.tl.clockAt(this.v), st = this.barState(c.period);
    const F = (w: string, px: number) => `${w} ${px}px "IBM Plex Sans", system-ui, sans-serif`;
    // glass bar with a two-colour edge
    const bg = g.createLinearGradient(0, y0, 0, this.vh * S);
    bg.addColorStop(0, 'rgba(22,27,40,0.96)'); bg.addColorStop(1, 'rgba(8,10,16,0.98)');
    g.fillStyle = bg; g.fillRect(0, y0, W, H);
    const [ac] = this.tc('a'), [hc] = this.tc('h');
    const edge = g.createLinearGradient(0, 0, 304, 0); edge.addColorStop(0, ac); edge.addColorStop(1, hc);
    g.fillStyle = edge; g.fillRect(0, y0, 304, 2);
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(304, y0, W - 304, 1);
    const team = (sd: Side, x: number) => {
      const t = sd === 'h' ? this.o.home : this.o.away, [col] = this.tc(sd), sc = sd === 'h' ? c.hs : c.as;
      g.fillStyle = col; g.fillRect(x, y0 + 2, 4, H - 2);
      const im = this.embOf(sd);
      if (im) g.drawImage(im, x + 8, y0 + 7, 26, 26);
      else { g.fillStyle = col; g.beginPath(); g.arc(x + 21, y0 + 20, 12, 0, Math.PI * 2); g.fill(); }
      g.textBaseline = 'middle'; g.textAlign = 'left';
      g.fillStyle = '#ffffff'; g.font = F('700', 15); g.fillText(t.abbr, x + 39, y0 + 15);
      // timeouts left (7 a game) and the bonus
      const left = Math.max(0, 7 - st.to[sd]);
      for (let i = 0; i < 7; i++) { g.fillStyle = i < left ? '#ffd34d' : 'rgba(255,255,255,0.18)'; g.fillRect(x + 39 + i * 5, y0 + 27, 3, 3); }
      const bonus = st.pf[sd === 'h' ? 'a' : 'h'] >= 5 && c.period <= 4 || st.pf[sd === 'h' ? 'a' : 'h'] >= 4 && c.period > 4;
      if (bonus) { g.fillStyle = '#ff9a3c'; g.font = F('700', 8); g.fillText('BONUS', x + 78, y0 + 29); }
      g.textAlign = 'right'; g.fillStyle = '#ffffff'; g.font = F('700', sc >= 100 ? 21 : 24); g.fillText(String(sc), x + 148, y0 + 21);
    };
    team('a', 0); team('h', 152);
    // period, clock, shot clock
    const x = 304;
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(x, y0 + 2, 86, H - 2);
    const q = c.period <= 4 ? `${c.period}${['ST', 'ND', 'RD', 'TH'][c.period - 1]}` : c.period === 5 ? 'OT' : `${c.period - 4}OT`;
    const left = c.left, clk = left >= 60 ? `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` : left.toFixed(1);
    g.textAlign = 'center'; g.fillStyle = '#9fb0cc'; g.font = F('700', 9); g.fillText(q, x + 30, y0 + 11);
    g.fillStyle = left < 60 ? '#ff9a3c' : '#ffd34d'; g.font = F('700', 17); g.fillText(clk, x + 30, y0 + 27);
    if (c.shot != null) {
      const sv = Math.ceil(c.shot - 1e-6), red = c.shot <= 5;
      g.fillStyle = red ? '#b3141b' : '#1d2433'; this.round(g, x + 60, y0 + 9, 22, 22, 5); g.fill();
      g.fillStyle = red ? '#ffffff' : '#ff9a3c'; g.font = F('700', 13); g.fillText(String(sv), x + 71, y0 + 21);
    }
    this.captionIn(398, W - 398 - 8, y0, H);
    g.setTransform(this.R, 0, 0, this.R, 0, 0);
  }
  private round(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  /** The play call / last play inside the bar. */
  private captionIn(x0: number, w: number, y0: number, H: number) {
    const g = this.ctx, c = this.caption; if (!c) return;
    g.save(); g.globalAlpha = Math.min(1, c.t * 6);
    const side = c.side === 'h' ? 'h' : c.side === 'a' ? 'a' : null;
    let x = x0;
    if (side) { g.fillStyle = this.tc(side)[0]; g.fillRect(x, y0 + 12, 3, H - 22); x += 9; }
    const isCall = c.kind === 'call';
    const good = c.kind === 'make2' || c.kind === 'make3' || c.kind === 'ft';
    const bad = c.kind === 'miss2' || c.kind === 'miss3' || c.kind === 'ftm' || c.kind === 'tov';
    g.textBaseline = 'middle'; g.textAlign = 'left';
    if (good || bad) { g.fillStyle = good ? '#3ddc6e' : '#ff5c5c'; g.font = `700 14px "IBM Plex Sans", system-ui, sans-serif`; g.fillText(good ? '✓' : '✗', x, y0 + H / 2 + 1); x += 15; }
    g.font = `${isCall ? 'italic 600' : '500'} 13px "IBM Plex Sans", system-ui, sans-serif`;
    let t = c.text; const max = x0 + w - x;
    while (t.length > 4 && g.measureText(t).width > max) t = t.slice(0, -2);
    if (t !== c.text) t = t.slice(0, -1) + '…';
    g.fillStyle = isCall ? '#ffd88a' : good ? '#d9ffe4' : bad ? '#ffe0e0' : '#f4efe2';
    g.fillText(t, x, y0 + H / 2 + 1);
    g.restore();
  }

  /** Broadcast score bug at the top: team blocks, score, quarter, clock, shot clock. */
  private drawScoreBug() {
    if (!this.tl || !this.tl.items.length) return;
    const ctx = this.ctx;
    ctx.setTransform(this.R, 0, 0, this.R, 0, 0);
    const c = this.tl.clockAt(this.v);
    const W = 470, H = 34, x0 = (VW * S - W) / 2, y0 = 6;
    const [hc] = this.tc('h'), [ac] = this.tc('a');
    ctx.fillStyle = '#0b0e16'; ctx.fillRect(x0 - 3, y0 - 3, W + 6, H + 6);
    ctx.fillStyle = '#2d6cdf'; ctx.fillRect(x0 - 3, y0 - 3, W + 6, 2);
    const seg = (x: number, w: number, bg: string, t: string, color = '#ffffff', align: CanvasTextAlign = 'center', size = 20) => {
      ctx.fillStyle = bg; ctx.fillRect(x0 + x, y0, w, H);
      ctx.fillStyle = color; ctx.font = `${size}px ${this.font}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
      ctx.fillText(t, x0 + x + (align === 'center' ? w / 2 : 8), y0 + H / 2 + 1);
    };
    seg(0, 90, ac, this.o.away.abbr, '#ffffff', 'left'); seg(90, 46, '#141a28', String(c.as));
    seg(136, 90, hc, this.o.home.abbr, '#ffffff', 'left'); seg(226, 46, '#141a28', String(c.hs));
    const q = c.period <= 4 ? `Q${c.period}` : c.period === 5 ? 'OT' : `${c.period - 4}OT`;
    seg(272, 50, '#0b0e16', q);
    const left = c.left;
    const clk = left >= 60 ? `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` : left.toFixed(1);
    seg(322, 92, '#0b0e16', clk, '#ffd34d');
    if (c.shot != null) seg(414, 56, c.shot <= 5 ? '#7a1010' : '#1d2433', String(Math.ceil(c.shot - 1e-6)), c.shot <= 5 ? '#ffffff' : '#ff9a3c', 'center', 18);
    else seg(414, 56, '#1d2433', '', '#ffffff');
  }

  /** A player's name on a small dark plate with an edge in his team's colour. */
  private tagAt(t: string, x: number, y: number, color: string, team: string, k = 1) {
    const g = this.ctx; g.save(); g.setTransform(this.R, 0, 0, this.R, 0, 0);
    const px = 11 * k; g.font = `700 ${px}px "IBM Plex Sans", system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const u1 = this.z * S, X = (x - this.camX) * u1, w = g.measureText(t).width + 12 * k, h = 15 * k; let Y = (y - this.camY) * u1;
    // two men next to each other: the second plate goes above (or below) the first
    for (let it = 0; it < 3; it++) { const hit = this.plates.find(q => Math.abs(q.x - x) < q.w + w / u1 / 2 && Math.abs(q.y - Y / u1 - this.camY) < (q.h + h / u1) / 2 - 0.05); if (!hit) break; Y = (hit.y + (y < hit.y ? -1 : 1) * (hit.h + h / u1 + 0.3) / 2 - this.camY) * u1; }
    Y = Math.max(Y, h / 2 + 3);
    this.plates.push({ x, y: Y / u1 + this.camY, w: w / u1 / 2, h: h / u1 });
    g.fillStyle = 'rgba(9,12,19,0.78)'; this.round(g, X - w / 2, Y - h / 2, w, h, 3.5 * k); g.fill();
    g.fillStyle = team; g.fillRect(X - w / 2 + 2, Y + h / 2 - 1.6, w - 4, 1.6);
    g.fillStyle = color; g.fillText(t, X, Y + 0.2); g.restore();
  }
  private text(t: string, x: number, y: number, color: string, size: number, outline: boolean, alpha = 1, screen = false) {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.R, 0, 0, this.R, 0, 0);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    if (this.arena || BOARD) {
      // broadcast lettering: heavy, slanted, a dark edge and a soft shadow under it
      ctx.font = `italic 800 ${size * S * 1.12}px "IBM Plex Sans", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      const X = screen ? x * S : (x - this.camX) * this.z * S, Y = screen ? y * S : Math.max(size * 0.62, (y - this.camY) * this.z * S);
      if (outline) { ctx.strokeStyle = 'rgba(7,9,15,0.35)'; ctx.lineWidth = size * 0.75; ctx.strokeText(t, X, Y + size * 0.16); ctx.strokeStyle = 'rgba(7,9,15,0.92)'; ctx.lineWidth = size * 0.42; ctx.strokeText(t, X, Y); }
      ctx.fillStyle = color; ctx.fillText(t, X, Y); ctx.restore(); return;
    }
    ctx.font = `${size * S}px ${this.font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const X = Math.round(screen ? x * S : (x - this.camX) * this.z * S), Y = Math.round(screen ? y * S : Math.max(size * 0.62, (y - this.camY) * this.z * S));
    if (outline) {
      ctx.fillStyle = '#0b0d12';
      for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [2, 2], [-2, -2], [2, -2], [-2, 2]]) ctx.fillText(t, X + dx, Y + dy);
    }
    ctx.fillStyle = color;
    ctx.fillText(t, X, Y);
    ctx.restore();
  }
}
