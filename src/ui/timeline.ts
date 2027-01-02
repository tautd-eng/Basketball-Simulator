// Visual timeline of a game: maps play-by-play events onto "broadcast time".
// Live play runs at game-clock speed (a 15-second possession takes 15 seconds
// at ×1); dead balls (free throws, timeouts, fouls, substitutions, the end of a
// period) get extra time while the game clock is stopped. Both the court and
// the live viewer read the same timeline, so the clock, the score, the
// play-by-play list and the animation stay in step.
import type { PbpEv } from '../engine/game';

export interface TItem {
  i: number; e: PbpEv;
  a: number; b: number;      // visual window: the action leading to the event runs in (a, b]; the event registers at b
  g0: number; g1: number;    // game time at a and b
  sc0: number; scb: number;  // shot clock: game time the possession began and its length (24 or the offensive-rebound reset)
  live: boolean;             // the game clock runs in this window
  pre?: number;              // the ball was dead: this long before it everybody takes his place and an official hands the ball in (the clock stands)
  out?: boolean;             // … and they come out of the huddles of a break
  net?: boolean;             // … no: it went in and the clock stands until it is thrown in again (free throws, the last two minutes)
}

const isShot = (k: string) => k === 'make2' || k === 'make3' || k === 'miss2' || k === 'miss3';

export class Timeline {
  items: TItem[] = [];
  end = 0;
  constructor(public evs: PbpEv[], public orbReset = 24) { this.build(); }

  private build() {
    const items: TItem[] = [];
    let v = 0, g = 0, debt = 0;
    let sc0 = 0, scb = 24;
    let prev: PbpEv | null = null;
    let poss: string = '', fresh = false;
    let endLine = false;   // the ball comes in from behind the end line (after a basket, whatever stopped play since then)
    let adv = false;   // a timeout moved the ball up: it comes in at half court
    let dead = 0, out = false, net = false, open = false;   // the ball is dead: seconds until it is handed in · the teams are at their benches · the first possession of a quarter
    for (let i = 0; i < this.evs.length; i++) {
      const e = this.evs[i];
      const gap = Math.max(0, e.t - g);
      let len: number;
      const k = e.k;
      let pre = 0, reb = 0;
      const wasOut = out, wasNet = net, wasAdv = adv;
      if (!e.q && k !== 'sub' && k !== 'inj' && k !== 'timeout' && k !== 'period' && k !== 'end') { pre = k === 'ft' || k === 'ftm' ? (out ? 2.6 : 0) : gap > 0 ? dead : 0; v += pre; dead = 0; out = false; net = false; }
      if (e.q) len = 0.04;   // only noted
      else if (gap > 0) {
        // live play; earlier inserted time (rebounds) is paid back from the next possession
        len = Math.max(gap * 0.55, gap - debt);
        debt = Math.max(0, debt - (gap - len));
        // the ball changed hands: the new offence has to cross the floor before it can shoot
      const turned = (fresh && poss === e.s) || open;
      const late = /heave|at the buzzer/.test(e.txt), inP = pre > 0;   // thrown up as time runs out · the ball is already in the inbounder's hands when the clock starts
      const inb = endLine || open;   // out of the net: taken out, thrown in, brought up
      // what the men on the floor need for it, at the least (the game's own durations leave them that much: see `need` in the engine)
      const run = (run0: number, net0: number, out0: number) => (wasAdv ? run0 * 0.4 : !inb ? run0 : inP ? net0 : out0);
      const min = isShot(k) ? ((e as any).fb ? 3.1 : late ? Math.max(1.5, Math.min(4, gap)) : turned ? Math.max(1.5, Math.min(run(3.8, 4.2, 5.8), gap + 1.2)) : e.pl === 'putback' ? 0.9 : 1.5)
        : k === 'tov' ? (turned ? Math.max(1.4, Math.min(run(2.6, 3, 4.6), gap + 1)) : 1.2) : k === 'foul' ? (/^Intentional/.test(e.txt) ? 2.9 : turned && inb ? Math.max(1.2, Math.min(inP ? 2.4 : 4.5, gap + 1)) : 1.2) : 0.4;
        if (len < min) { debt += min - len; len = min; }
      } else if (k === 'orb' || k === 'drb') {
        // the clock runs while they go up for it: its second comes off the play that follows (none if the whistle goes first)
        len = prev && (prev.k === 'ftm') ? 1.0 : 1.1;
        let j = i + 1; while (j < this.evs.length && (this.evs[j].q || this.evs[j].k === 'sub')) j++;
        const nx = this.evs[j]; reb = nx && nx.p === e.p ? Math.min(len, Math.max(0, nx.t - g) * 0.5) : 0; debt += len - reb;
      }
      else if (k === 'foul') len = /^Intentional/.test(e.txt) ? 2.6 : prev && isShot(prev.k) ? 0.9 : 1.1;   // (an intentional foul: the ball comes in and he has to get to his man)
      else if (k === 'ft' || k === 'ftm') len = prev && (prev.k === 'ft' || prev.k === 'ftm') ? 3.1 : prev && prev.k === 'foul' && /^Intentional/.test(prev.txt) ? 5.8 : 3.7;   // fouled in the back court: he has the length of the floor to walk
      else if (k === 'timeout') len = 6;   // a real stop: they walk to the huddle
      else if (k === 'end') len = 2.8;
      else if (k === 'period') len = e.p === 2 ? 8.5 : e.p >= 4 ? 9.5 : 7;   // the teams at their benches, the numbers on the screen
      else if (k === 'inj') len = 5.4;   // he is down, they gather around him, he walks off
      else if (k === 'sub') len = i === 0 ? 0.2 : prev && (prev.k === 'period' || prev.k === 'timeout') ? 1.2 : 2.8; // the subs need a moment to come on and the others to walk off
      else if (isShot(k) || k === 'tov') { len = 1.5; debt += 1.5; }
      else len = 0.5;
      items.push({ i, e, a: v, b: v + len, g0: g, g1: Math.max(g, e.t) + reb, sc0, scb, live: gap > 0 || k === 'orb' || k === 'drb', ...(pre ? { pre, out: wasOut, net: wasNet } : {}) });
      v += len; g = Math.max(g, e.t) + reb;
      // shot clock after the event
      if (k === 'make2' || k === 'make3' || k === 'drb' || k === 'tov' || k === 'period' || (k === 'ft' && this.lastFt(i))) { sc0 = g; scb = 24; }
      // a blocked shot never hit the rim: the offence keeps the ball but the shot clock runs on
      else if (k === 'orb' && !(prev && (prev as any).bk)) { sc0 = g; scb = this.orbReset; }
      if (e.q) continue;
      if (k === 'timeout') adv = e.p >= 4 && e.c <= 120; else if (k !== 'sub' && k !== 'inj') adv = false;
      prev = e;
      if (isShot(k) || k === 'ft' || k === 'ftm') endLine = k === 'make2' || k === 'make3' || (k === 'ft' && this.lastFt(i));
      else if (k !== 'sub' && k !== 'inj' && !(k === 'timeout' && !(e.p >= 4 && e.c <= 120))) endLine = false;
      if (k === 'timeout' || (k === 'period' && e.p < 4)) { dead = 4.2; out = true; net = false; }
      else if (k === 'period') { dead = 0; out = false; net = false; }   // an overtime begins with a jump ball
      else if (!out) {
        // a common foul or a violation: the whistle, the ball to the official, everybody to his place for the ball in from the side
        if (k === 'foul' && !/^Intentional/.test(e.txt)) { dead = 2.9; net = false; }
        else if (k === 'inj' || (k === 'tov' && !e.d?.some(x => x[1] === 'stl'))) { dead = 2.7; net = false; }
        else if (k === 'sub' && dead) dead = Math.min(dead, 2.3);   // (the time the subs took counts too)
      }
      if (k === 'period') open = e.p < 4; else if (k === 'drb' || k === 'orb' || isShot(k) || k === 'tov' || k === 'ft' || k === 'ftm') open = false;
      // after free throws, and after a basket in the last minute of a quarter (the last two of the fourth and of overtime), the clock stands until the ball is in play again
      if (((k === 'make2' || k === 'make3') && e.c <= (e.p >= 4 ? 120 : 60) && e.c > 0 || (k === 'ft' && e.c > 0 && this.lastFt(i)))) { dead = 2.5; net = true; }
      // who has the ball after this event
      const was = poss;
      if (k === 'drb' || k === 'orb') poss = e.s;
      else if (k === 'make2' || k === 'make3' || k === 'tov' || (k === 'ft' && this.lastFt(i))) poss = e.s === 'h' ? 'a' : e.s === 'a' ? 'h' : poss;
      else if (k === 'period') poss = '';
      if (poss !== was) fresh = !!was;
      else if (isShot(k) || k === 'tov' || k === 'ft' || k === 'ftm') fresh = false;
    }
    this.items = items;
    this.end = v;
  }
  /** Is event i the last free throw of its trip? */
  lastFt(i: number) {
    const m = /(\d)\/(\d)/.exec(this.evs[i].txt); if (m) return m[1] === m[2];   // (a substitution may come between two of them)
    const n = this.evs[i + 1]; return !n || (n.k !== 'ft' && n.k !== 'ftm');
  }

  /** Index of the window containing v (the first item whose moment b is >= v). */
  itemAt(v: number) {
    let lo = 0, hi = this.items.length - 1;
    if (hi < 0) return -1;
    if (v > this.items[hi].b) return hi + 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.items[m].b < v) lo = m + 1; else hi = m; }
    return lo;
  }
  /** Number of events that have happened by visual time v. */
  countAt(v: number) {
    let lo = 0, hi = this.items.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.items[m].b <= v) lo = m + 1; else hi = m; }
    return lo;
  }
  gameAt(v: number) {
    const k = this.itemAt(v);
    if (k < 0) return 0;
    if (k >= this.items.length) return this.items[this.items.length - 1].g1;
    const it = this.items[k];
    const u = it.b > it.a ? Math.max(0, Math.min(1, (v - it.a) / (it.b - it.a))) : 1;
    return it.g0 + (it.g1 - it.g0) * u;
  }
  /** First visual moment at which game time reaches t. */
  vOfGame(t: number) {
    for (const it of this.items) {
      if (it.g1 >= t && it.g1 > it.g0) return it.a + (it.b - it.a) * Math.max(0, (t - it.g0) / (it.g1 - it.g0));
      if (it.g1 >= t) return it.a;
    }
    return this.end;
  }
  /** Game clock, score and shot clock at visual time v. */
  clockAt(v: number) {
    const n = this.countAt(v);
    const last = n > 0 ? this.items[n - 1].e : null;
    const k = this.itemAt(v);
    const it = this.items[Math.min(k, this.items.length - 1)];
    if (!it) return { period: 1, left: 720, hs: 0, as: 0, shot: 24 as number | null };
    const g = this.gameAt(v);
    const e = it.e;
    const after = k >= this.items.length; // past the last known event (clutch: waiting for the next call)
    const period = e.p;
    const left = after ? e.c : Math.max(0, e.c + (e.t - g));
    let shot: number | null = after ? null : Math.max(0, it.scb - (g - it.sc0));
    if (shot != null && e.k === 'tov' && e.v === 'clock' && e.t > it.sc0) shot = Math.max(0, it.scb * (1 - (g - it.sc0) / (e.t - it.sc0)));   // a shot-clock violation: it runs out exactly then
    if (shot != null && (shot >= left || e.k === 'period' || e.k === 'end' || e.k === 'ft' || e.k === 'ftm')) shot = null;   // (off while the free throws are shot)
    return { period, left, hs: last?.hs ?? 0, as: last?.as ?? 0, shot };
  }
}
