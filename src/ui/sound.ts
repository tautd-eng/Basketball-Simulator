// The arena's sound, made on the spot (no recordings): the ball on the boards, the net, the rim, sneakers, whistles,
// the horn, and a crowd that murmurs, rises with the play and groans. Off until the viewer turns it on.
type AC = AudioContext;

const KEY = 'arenaSound';
class ArenaSound {
  on = false;
  private c: AC | null = null;
  private out: GainNode | null = null; private fx: GainNode | null = null;
  private noise: AudioBuffer | null = null; private brown: AudioBuffer | null = null; private voices: AudioBuffer | null = null;
  private murmur: GainNode | null = null; private roar: GainNode | null = null; private roarF: BiquadFilterNode | null = null;
  private lastAt: Record<string, number> = {};
  private idle: any = null;
  subs = new Set<() => void>();

  constructor() { try { this.on = localStorage.getItem(KEY) === '1'; } catch { /* private mode */ } }

  toggle() {
    this.on = !this.on;
    try { localStorage.setItem(KEY, this.on ? '1' : '0'); } catch { /* private mode */ }
    if (this.on) { this.wake(); this.tick(0, 0.4); } else this.hush();
    this.subs.forEach(f => f());
  }
  /** Browsers only let sound start from a tap: called from one. */
  wake() {
    if (!this.on) return;
    try {
      if (!this.c) this.build();
      if (this.c!.state === 'suspended') void this.c!.resume();
    } catch { this.on = false; }
  }
  /** nobody is watching: silence */
  hush() { if (this.c && this.out) { const t = this.c.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(0, t, 0.08); clearTimeout(this.idle); this.idle = setTimeout(() => { void this.c?.suspend(); }, 500); } }

  private build() {
    const C = (window as any).AudioContext ?? (window as any).webkitAudioContext; if (!C) throw new Error('no audio');
    const c: AC = this.c = new C(), N = c.sampleRate * 3;
    // two kinds of noise, looped: white for nets, sneakers and claps, brown for the hall
    this.noise = c.createBuffer(1, N, c.sampleRate); this.brown = c.createBuffer(1, N, c.sampleRate);
    const w = this.noise.getChannelData(0), b = this.brown.getChannelData(0); let q = 0;
    for (let i = 0; i < N; i++) { w[i] = Math.random() * 2 - 1; q = (q + 0.02 * w[i]) / 1.02; b[i] = q * 3.2; }
    for (let i = 0; i < 2000; i++) { const u = i / 2000; b[N - 2000 + i] = b[N - 2000 + i] * (1 - u) + b[i] * u; }   // (no click where the loop closes)
    // thousands of voices, each at its own pitch, gliding a little (open throats: the mouth is a filter further on), and a hall of clapping hands
    this.voices = c.createBuffer(1, N, c.sampleRate); const claps = c.createBuffer(1, N, c.sampleRate), vo = this.voices.getChannelData(0), cl = claps.getChannelData(0), sr = c.sampleRate;
    for (let v = 0; v < 26; v++) {
      const f0 = (v % 3 === 0 ? 250 : 135) * (1 + Math.random() * 0.75), wob = 0.6 + Math.random() * 2.2, am = 1.2 + Math.random() * 3.4, ph = Math.random() * 6; let p = Math.random();
      let dp = 0, g = 0;
      for (let i = 0; i < N; i++) { if ((i & 127) === 0) { const t = i / sr; dp = f0 * (1 + 0.035 * Math.sin(wob * t * 2 + ph)) / sr; g = (0.55 + 0.45 * Math.sin(am * t * 6.283 + ph)) * 0.06; } p += dp; if (p >= 1) p -= 1; vo[i] += (p * 2 - 1) * g; }
    }
    for (let j = 0; j < 520; j++) { const at = Math.floor(Math.random() * (N - 900)), g = 0.12 + Math.random() * 0.3, len = 180 + Math.random() * 380; for (let i = 0; i < len; i++) cl[at + i] += (Math.random() * 2 - 1) * g * Math.exp(-i / (len * 0.22)); }
    for (let i = 0; i < 3000; i++) { const u = i / 3000; vo[N - 3000 + i] = vo[N - 3000 + i] * (1 - u) + vo[i] * u; }
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5;
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(comp); comp.connect(c.destination);
    this.fx = c.createGain(); this.fx.gain.value = 1.25; this.fx.connect(this.out);
    // the hall: a short echo off the far seats
    const d = c.createDelay(0.3), fb = c.createGain(), lp = c.createBiquadFilter(); d.delayTime.value = 0.085; fb.gain.value = 0.26; lp.type = 'lowpass'; lp.frequency.value = 1900;
    this.fx.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); fb.connect(this.out);
    // the crowd: a low murmur that is always there, voices in two bands that swell with the play
    const loop = (buf: AudioBuffer, rate: number) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * 2); return s; };
    const band = (f: number, Q: number, g: number, to: AudioNode, buf: AudioBuffer, rate: number) => { const s = loop(buf, rate), bp = c.createBiquadFilter(), gn = c.createGain(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = Q; gn.gain.value = g; s.connect(bp); bp.connect(gn); gn.connect(to); return bp; };
    // talk comes and goes: every band has its own flutter
    const flutter = (g: GainNode, f: number, k: number) => { const o = c.createOscillator(), q = c.createGain(); o.frequency.value = f; q.gain.value = k * g.gain.value; o.connect(q); q.connect(g.gain); o.start(); };
    const bandV = (f: number, Q: number, g: number, to: AudioNode, buf: AudioBuffer, rate: number, fl: number) => { const s = loop(buf, rate), bp = c.createBiquadFilter(), gn = c.createGain(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = Q; gn.gain.value = g; s.connect(bp); bp.connect(gn); gn.connect(to); flutter(gn, fl, 0.3); };
    this.murmur = c.createGain(); this.murmur.gain.value = 0.2; this.murmur.connect(this.out);
    band(260, 0.7, 0.7, this.murmur, this.brown, 1); bandV(430, 0.9, 0.85, this.murmur, this.voices, 0.71, 2.3); bandV(620, 1.1, 0.6, this.murmur, this.voices, 0.58, 3.7); bandV(980, 1.3, 0.22, this.murmur, this.voices, 0.83, 5.1); band(1300, 1, 0.03, this.murmur, this.noise, 0.7);
    this.roar = c.createGain(); this.roar.gain.value = 0; this.roarF = c.createBiquadFilter(); this.roarF.type = 'lowpass'; this.roarF.frequency.value = 4200; this.roar.connect(this.roarF); this.roarF.connect(this.out);
    bandV(720, 0.9, 1.5, this.roar, this.voices, 1.12, 4.1); bandV(1180, 1.1, 1.2, this.roar, this.voices, 1.31, 5.3); bandV(2500, 1.2, 0.5, this.roar, this.voices, 1.52, 6.1);
    band(1500, 0.5, 1.1, this.roar, claps, 1); band(1900, 0.5, 0.8, this.roar, claps, 0.87); band(900, 0.7, 0.18, this.roar, this.noise, 1);
    // the murmur breathes
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.13; lg.gain.value = 0.04; lfo.connect(lg); lg.connect(this.murmur.gain); lfo.start();
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.hush(); });
  }

  /** Every frame while a game is on: how loud the hall is (0..1) and how much it is cheering (0..2). */
  tick(cheer: number, tension: number) {
    if (!this.on) return;
    const c = this.c; if (!c || !this.out) return;
    if (c.state === 'suspended' && !document.hidden) void c.resume().catch(() => {});
    const t = c.currentTime; if (t - (this.lastAt.tick ?? -1) < 0.08) return; this.lastAt.tick = t;
    clearTimeout(this.idle); this.idle = setTimeout(() => this.hush(), 900);   // the viewer was closed
    this.out.gain.setTargetAtTime(0.85, t, 0.15);
    this.murmur!.gain.setTargetAtTime(0.24 + 0.2 * tension, t, 0.8);
    this.roar!.gain.setTargetAtTime(Math.min(2, 0.03 + 0.09 * tension + 1.25 * Math.min(1.5, cheer)), t, cheer > 0.3 ? 0.09 : 0.55);
  }

  private can(k: string, gap: number) { if (!this.on || !this.c || this.c.state !== 'running') return false; const t = this.c.currentTime; if (t - (this.lastAt[k] ?? -9) < gap) return false; this.lastAt[k] = t; return true; }
  private pan(x: number): AudioNode { const c = this.c!; if (!c.createStereoPanner) return this.fx!; const p = c.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, x)); p.connect(this.fx!); return p; }
  private burst(to: AudioNode, type: BiquadFilterType, f0: number, f1: number, Q: number, vol: number, dur: number, at = 0, attack = 0.003) {
    const c = this.c!, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.Q.value = Q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(to); s.start(t, Math.random() * 2); s.stop(t + dur + 0.02);
  }
  private tone(to: AudioNode, type: OscillatorType, f0: number, f1: number, vol: number, dur: number, at = 0, attack = 0.003) {
    const c = this.c!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(to); o.start(t); o.stop(t + dur + 0.02);
  }

  /** the ball on the maple */
  bounce(x: number, k = 1, gap = 0.07) { if (!this.can('b', gap)) return; const p = this.pan(x), v = 0.9 + Math.random() * 0.2; this.tone(p, 'sine', 165 * v, 62, 0.5 * k, 0.1); this.tone(p, 'triangle', 420 * v, 180, 0.12 * k, 0.045); this.burst(p, 'lowpass', 1500, 300, 0.5, 0.12 * k, 0.035); }
  /** the ball into a pair of hands */
  hands(x: number, k = 1) { if (!this.can('h', 0.06)) return; this.burst(this.pan(x), 'bandpass', 900, 420, 0.9, 0.2 * k, 0.05); }
  /** rubber on varnish */
  squeak(x: number) { if (!this.can('s', 0.16)) return; const p = this.pan(x), f = 1700 + Math.random() * 1100, n = Math.random() < 0.3 ? 2 : 1; for (let i = 0; i < n; i++) this.tone(p, 'triangle', f * (0.9 + 0.1 * i), f * (1.1 + Math.random() * 0.25), 0.028 + Math.random() * 0.03, 0.05 + Math.random() * 0.06, i * 0.09, 0.012); }
  swish(x: number) { if (!this.can('n', 0.2)) return; const p = this.pan(x); this.burst(p, 'bandpass', 5200, 2100, 0.7, 0.34, 0.24, 0, 0.02); this.burst(p, 'highpass', 3800, 6000, 0.5, 0.1, 0.12, 0.05, 0.02); }
  rim(x: number, k = 1) { if (!this.can('r', 0.12)) return; const p = this.pan(x), v = 0.94 + Math.random() * 0.12; for (const [f, g, d] of [[392, 0.2, 0.34], [655, 0.13, 0.26], [1130, 0.07, 0.2], [1790, 0.035, 0.12]]) this.tone(p, 'sine', f * v, f * v * 0.985, g * k, d); this.burst(p, 'bandpass', 1400, 700, 0.8, 0.16 * k, 0.05); }
  board(x: number) { if (!this.can('g', 0.2)) return; const p = this.pan(x); this.tone(p, 'sine', 210, 150, 0.3, 0.12); this.burst(p, 'bandpass', 700, 320, 1, 0.2, 0.07); }
  slam(x: number) { if (!this.can('d', 0.3)) return; const p = this.pan(x); this.tone(p, 'sine', 120, 45, 0.7, 0.26); this.burst(p, 'lowpass', 2200, 260, 0.6, 0.4, 0.14); this.lastAt.r = -9; this.rim(x, 1.2); }
  /** a hand on the ball: a block, a strip */
  slap(x: number, k = 1) { if (!this.can('l', 0.2)) return; const p = this.pan(x); this.burst(p, 'bandpass', 1900, 700, 0.7, 0.55 * k, 0.07); this.tone(p, 'sine', 230, 110, 0.22 * k, 0.08); }
  /** the official's whistle: two close tones with a trill */
  whistle(x: number, long = false) {
    if (!this.can('w', 0.5)) return;
    const c = this.c!, p = this.pan(x), one = (at: number, dur: number) => {
      const t = c.currentTime + at, g = c.createGain(), am = c.createGain(), l = c.createOscillator(), lg = c.createGain();
      l.type = 'square'; l.frequency.value = 38; lg.gain.value = 0.35; am.gain.value = 0.65; l.connect(lg); lg.connect(am.gain); am.connect(g); g.connect(p);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.15, t + 0.015); g.gain.setValueAtTime(0.15, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      for (const f of [2790, 3120]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f * 0.97, t); o.frequency.linearRampToValueAtTime(f, t + 0.04); o.connect(am); o.start(t); o.stop(t + dur + 0.02); }
      l.start(t); l.stop(t + dur + 0.02);
    };
    one(0, long ? 0.6 : 0.34); if (long) one(0.68, 0.3);
  }
  /** the horn: the end of a quarter, a substitution, a shot-clock violation (short) */
  horn(dur = 1.2) {
    if (!this.can('k', 1)) return;
    const c = this.c!, t = c.currentTime, g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500; f.connect(g); g.connect(this.fx!);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.075, t + 0.03); g.gain.setValueAtTime(0.075, t + dur - 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const q of [233, 294, 349, 235.5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = q; o.connect(f); o.start(t); o.stop(t + dur + 0.02); }
  }
  /** the home crowd lets out its breath (a miss, a basket against) */
  groan(k = 1) {
    if (!this.can('o', 1.2)) return;
    const c = this.c!, t = c.currentTime, g = c.createGain(); g.connect(this.out!); const dur = 1.0;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7 * k, t + 0.16); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [q, r] of [[430, 1.6], [760, 1]]) { const s = c.createBufferSource(), f = c.createBiquadFilter(), v = c.createGain(); s.buffer = this.voices; s.playbackRate.setValueAtTime(1.02, t); s.playbackRate.linearRampToValueAtTime(0.7, t + dur); f.type = 'bandpass'; f.Q.value = 2.6; f.frequency.setValueAtTime(q * 1.15, t); f.frequency.exponentialRampToValueAtTime(q * 0.72, t + dur); v.gain.value = r; s.connect(f); f.connect(v); v.connect(g); s.start(t, Math.random() * 2); s.stop(t + dur + 0.02); }
  }
  /** the stands stamp for a stop: two beats, a rest */
  stomp() { if (!this.can('m', 1.5)) return; for (const at of [0, 0.34]) { this.burst(this.out!, 'lowpass', 420, 140, 0.7, 0.4, 0.16, at, 0.01); this.burst(this.out!, 'bandpass', 1500, 1100, 0.8, 0.12, 0.08, at + 0.012, 0.006); } }
}
export const SOUND = new ArenaSound();
try { (window as any).__snd = SOUND; } catch { /* no window */ }
