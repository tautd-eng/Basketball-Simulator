// The officials on the arena floor: three of them (two before 1988–89), moving the way a real crew does.
// The lead stands under the basket being attacked, the trail follows the play near midcourt on the bench side, and the
// slot watches from the far-from-the-benches sideline; when the ball changes hands the trail runs down to become the new
// lead. They keep out of the players' way and never touch the game: everything here is for the eye only.
import type { AthPose, Body } from './athlete';
import { hash01 } from '../rng';

export type RefRole = 'lead' | 'trail' | 'slot';
export type RefCall = 'foul' | 'three' | 'good3' | 'out' | 'stop';
export interface RefMan {
  i: number; role: RefRole;
  x: number; d: number; vx: number; vd: number; tx: number; td: number;
  face: number; ph: number; pose: AthPose; pt: number; next: [AthPose, number, number][];   // pose, how long, which way he faces (0: as he stands)
  look: Body; alpha: number;
  view: 'side' | 'front' | 'back'; viewAt: number;
  cur?: AthPose; from?: AthPose; at?: number;
  th?: number; thAt?: number; mir?: boolean;   // the way he faces as drawn (degrees), turning smoothly
}
export interface RefScene {
  att: number;                        // +1: the right basket is attacked, -1: the left one
  phase: 'live' | 'ft' | 'break' | 'tip';
  ball: { x: number; d: number };
  set?: boolean;                      // the shooter has the ball on the free-throw line
  bodies: { x: number; d: number }[];
  side: { x: number; d: number } | null;   // where the ball is being put in from the sideline
}

const LEN = 94, WID = 50;
const SKINS = ['#f1c9a5', '#e0ac7e', '#c68a5c', '#9a6440', '#7a4a2c', '#5b3620'];

export class Crew {
  men: RefMan[] = [];
  private att = 0; private flip = 0; private t = 0;
  constructor(seed: string, season: number) {
    const n = season >= 1989 ? 3 : 2, h = (i: number, k: string) => hash01(`ref|${seed}|${i}|${k}`);
    const roles: RefRole[] = ['lead', 'trail', 'slot'];
    for (let i = 0; i < n; i++) {
      const woman = season >= 1998 && h(i, 'w') < 0.12, g = h(i, 'g');
      const look: Body = {
        skin: SKINS[Math.floor(h(i, 's') * SKINS.length)], hair: woman ? 'bun' : g < 0.3 ? 'bald' : g < 0.55 ? 'fade' : g < 0.8 ? 'short' : 'parted',
        hairColor: h(i, 'hc') < 0.35 ? '#8d8d8d' : h(i, 'hc') < 0.6 ? '#4a3020' : '#1b1410', facial: !woman && h(i, 'f') < 0.22 ? 'goatee' : 'none', band: false,
        num: 4 + Math.floor(h(i, 'n') * 70), ht: woman ? 69 : 71 + Math.floor(h(i, 'ht') * 5), build: woman ? 0.3 : 0.4 + h(i, 'b') * 0.25, shoe: '#17181c', socks: '#17181c', sole: '#2a2c33', shoe2: '#2a2c33',
      };
      this.men.push({ i, role: roles[i], x: 47, d: 22, vx: 0, vd: 0, tx: 47, td: 22, face: 1, ph: i, pose: 'stand', pt: 0, next: [], look, alpha: 1, view: 'front', viewAt: 0 });
    }
  }

  /** where a man of this crew belongs right now */
  private spot(m: RefMan, s: RefScene): { x: number; d: number } {
    const a = this.att || 1, end = a > 0 ? LEN : 0, at = (rel: number) => end - a * rel;
    if (s.phase === 'break') { const q = [[45, 21.5], [49.4, 22.5], [46.6, 26.5]][m.i]; return { x: q[0], d: q[1] }; }
    if (s.phase === 'tip') return m.role === 'lead' ? { x: 47, d: 22.7 } : m.role === 'trail' ? { x: 36, d: 1 } : { x: 60, d: WID + 1 };
    if (s.phase === 'ft') return m.role === 'lead' ? (s.set ? { x: at(-2), d: 16.5 } : { x: at(4), d: 21.2 }) : m.role === 'trail' ? { x: at(33), d: 6 } : { x: at(21), d: WID + 0.6 };
    if (s.side && m.role === 'trail') return { x: s.side.x - a * 3.4, d: 0.2 };   // he hands the ball to the man on the sideline
    const rel = Math.abs(end - s.ball.x);
    if (m.role === 'lead') return { x: at(-2.4), d: 12.5 + Math.max(0, Math.min(5, (s.ball.d - 8) * 0.14)) };
    if (m.role === 'trail') return { x: at(Math.max(31, Math.min(88, rel + 7))), d: 0.9 };
    return { x: at(Math.max(20.5, Math.min(70, rel * 0.72 + 4))), d: WID + 0.8 };
  }

  /** play is about to go on toward this end with a throw-in from here: whoever of the two is nearer hands the ball in, the other goes under the basket */
  take(att: number, x: number, d: number) {
    this.att = att; this.flip = 0;
    const T = this.men.find(m => m.role === 'trail'), L = this.men.find(m => m.role === 'lead'); if (!T || !L) return T ?? this.men[0] ?? null;
    if (Math.hypot(L.x - x, L.d - d) < Math.hypot(T.x - x, T.d - d) - 3) { L.role = 'trail'; T.role = 'lead'; return L; }
    return T;
  }
  near(x: number, d: number) { return [...this.men].sort((a, b) => Math.hypot(a.x - x, a.d - d) - Math.hypot(b.x - x, b.d - d))[0] ?? null; }
  /** the man under the basket for the free throws: whoever of the two is closer takes it */
  under(x: number) {
    const L = this.men.find(m => m.role === 'lead'), T = this.men.find(m => m.role === 'trail'); if (!L) return null;
    if (T && Math.abs(T.x - x) < Math.abs(L.x - x) - 4) { L.role = 'trail'; T.role = 'lead'; return T; }
    return L;
  }
  /** straight to his place (the scene was rebuilt) */
  snap(s: RefScene) {
    this.att = s.att; this.flip = 0;
    for (const m of this.men) { const q = this.spot(m, s); m.x = m.tx = q.x; m.d = m.td = q.d; m.vx = m.vd = 0; m.pt = 0; m.next = []; m.pose = 'stand'; this.turn(m, s); }
  }

  step(h: number, s: RefScene) {
    this.t += h;
    // the ball changed hands (for good, not for a deflection): the trail is now the one nearer the other basket
    if (s.att && s.att !== this.att) {
      this.flip += h;
      if (this.flip > 0.25 || !this.att) { this.flip = 0; this.att = s.att; if (s.phase === 'live') for (const m of this.men) if (m.role !== 'slot') m.role = m.role === 'lead' ? 'trail' : 'lead'; }
    } else this.flip = 0;
    for (const m of this.men) {
      const q = this.spot(m, s);
      // around the players, never through them: a body in his place moves him along the line
      for (const b of s.bodies) { const ax = q.x - b.x, ad = q.d - b.d; if (Math.abs(ax) < 3 && Math.abs(ad) < 3.2) q.x = b.x + (ax >= 0 ? 3 : -3); }
      const near = Math.hypot(q.x - m.tx, q.d - m.td);
      if (near > 1.6 || Math.hypot(m.vx, m.vd) > 3) { m.tx = q.x; m.td = q.d; }   // he does not twitch after every step of the ball
      const dx = m.tx - m.x, dd = m.td - m.d, L = Math.hypot(dx, dd);
      const top = m.pt > 0 && m.pose !== 'refup' ? 3 : L > 22 ? 21 : L > 8 ? 15 : L > 3 ? (s.phase === 'ft' ? 12 : 8) : 5;
      const want = L < 0.35 ? 0 : Math.min(top, Math.sqrt(2 * 16 * L));
      const wx = L > 1e-6 ? dx / L * want : 0, wd = L > 1e-6 ? dd / L * want : 0;
      // he goes around a man in his way
      let sx = 0, sd = 0;
      if (want > 2) for (const b of s.bodies) { const ax = m.x - b.x, ad = m.d - b.d, r = Math.hypot(ax, ad); if (r < 4 && r > 0.01) { const f = (4 - r) * 4; sx += ax / r * f; sd += ad / r * f; } }
      const ex = wx + sx - m.vx, ed = wd + sd - m.vd, el = Math.hypot(ex, ed), mx = 26 * h;
      m.vx += el > mx ? ex / el * mx : ex; m.vd += el > mx ? ed / el * mx : ed;
      m.x += m.vx * h; m.d += m.vd * h;
      const sp = Math.hypot(m.vx, m.vd);
      this.turn(m, s);
      const back = sp > 1 && Math.sign(m.vx) === -m.face && Math.abs(m.vx) > Math.abs(m.vd) * 0.6 ? -1 : 1;   // backpedalling
      m.ph += back * h * (sp > 0.8 ? 3.4 + sp * 0.52 : 0);
      if (m.pt > 0) { m.pt -= h; if (m.pt <= 0) { const nx = m.next.shift(); if (nx) { m.pose = nx[0]; m.pt = nx[1]; if (nx[2]) { m.face = nx[2]; m.view = 'side'; m.viewAt = this.t; } } else m.pose = 'stand'; } }
    }
  }

  private turn(m: RefMan, s: RefScene) {
    const sp = Math.hypot(m.vx, m.vd);
    if (m.pt > 0 && m.pose === 'refpoint') return;
    const bx = s.ball.x - m.x, bd = s.ball.d - m.d;
    // running hard he looks where he goes, else at the ball
    let f = m.face, v: RefMan['view'] = m.view;
    if (sp > 12) { f = Math.sign(m.vx) || f; v = Math.abs(m.vd) > Math.abs(m.vx) * 1.4 ? (m.vd < 0 ? 'back' : 'front') : 'side'; }
    else { if (Math.abs(bx) > 2) f = Math.sign(bx); v = sp > 3 ? 'side' : Math.abs(bd) > Math.abs(bx) * 0.75 ? (bd > 0 ? 'front' : 'back') : 'side'; }
    if (v !== m.view && Math.abs(this.t - m.viewAt) > 0.35) { m.view = v; m.viewAt = this.t; }
    if (f !== m.face && Math.abs(this.t - m.viewAt) > 0.25) { m.face = f; m.viewAt = this.t; }
  }

  /** The nearest official makes the call. */
  call(kind: RefCall, x: number, d: number, dir = 0) {
    const by = [...this.men].sort((a, b) => Math.hypot(a.x - x, a.d - d) - Math.hypot(b.x - x, b.d - d));
    if (kind === 'three') { const m = by.find(q => q.role !== 'lead') ?? by[0]; m.pose = 'refup'; m.pt = 1.5; m.next = []; return; }
    if (kind === 'good3') { for (const m of this.men) if (m.pose === 'refup' && m.pt > 0) { m.pose = 'refgood'; m.pt = 1.2; m.next = []; } return; }
    const m = by[0];
    m.pose = 'refup'; m.pt = kind === 'foul' ? 1.1 : 0.7; m.next = kind === 'foul' ? [['refpoint', 0.7, Math.sign(x - m.x) || 1]] : kind === 'out' && dir ? [['refpoint', 1.0, dir]] : [];
  }
  /** the three did not go in: the arm comes down */
  drop() { for (const m of this.men) if (m.pose === 'refup' && !m.next.length) m.pt = Math.min(m.pt, 0.1); }
}
