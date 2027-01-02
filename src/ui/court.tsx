// @ts-nocheck
// Shared pieces for the game viewers: the pixel court canvas and box scores of both teams.
import { Skills, skillsOf } from './skills';
import { useEffect, useRef, useState } from 'react';
import { PixelCourt, posNumOf } from './pixel';
import { nav } from './nav';
import { SOUND } from './sound';
import { playoffFormat, seriesText } from '../league/league';
import { faceOf, colorsOf } from './art';
import { portraitURL } from './portrait';
import { hash01 } from '../rng';
import { shownOvr } from '../data';
import { GOGGLES } from '../looksdb';
import { roleOf } from '../archetypes';

/** Sprite looks (skin, hair, jersey number) from each player's generated face. */
export function looksFor(names: Record<string, string>) {
  const lg = nav.lg, out: Record<string, any> = {};
  const used: Record<string, Set<number>> = {};
  for (const pid of Object.keys(names)) {
    const p = lg?.players?.[pid];
    if (!p) continue;
    const f = faceOf(p, lg.season);
    const team = p.tid ?? '';
    const u = (used[team] ??= new Set());
    let num = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 21, 22, 23, 24, 25, 30, 31, 32, 33, 34, 35, 40, 41, 42, 44, 45, 50, 52, 55][Math.floor(hash01(pid + 'num') * 36)];
    while (u.has(num)) num = (num + 1) % 56;
    u.add(num);
    // body and gear: bigger frames for big men; tube socks in the early years, sleeves and coloured shoes later
    const h = (k: string) => hash01(pid + k);
    const pn = ({ PG: 1, SG: 2, G: 1.5, SF: 3, F: 3.5, PF: 4, C: 5 } as any)[p.pos] ?? 3;
    const era = lg.season;
    const build = Math.max(0, Math.min(1, (pn - 1) / 4 * 0.7 + h('b') * 0.35));
    const socks = era < 1992 ? '#f4f4f4' : h('s') < (era >= 2010 ? 0.45 : 0.25) ? '#1c1c1c' : '#f4f4f4';
    const sockH = era < 1988 ? 12 : era < 2000 ? 7 : h('sh') < 0.5 ? 9 : 5;
    // gear tells players apart at a glance: in the modern game everybody has his own shoes and accessories
    const SHOES = ['#d23a2a', '#2a62d2', '#f2c230', '#30b060', '#ff7a1a', '#b04bd6', '#28c8c8', '#ff5fa2'];
    const shoe = era < 1995 ? (h('sc') < 0.85 ? '#f4f4f4' : '#202020') : era < 2010 ? (h('sc') < 0.45 ? '#f4f4f4' : h('sc') < 0.8 ? '#1c1c1c' : SHOES[Math.floor(h('scc') * 4)]) : h('sc') < 0.25 ? '#f4f4f4' : h('sc') < 0.42 ? '#1c1c1c' : SHOES[Math.floor(h('scc') * SHOES.length)];
    const sleeve = era >= 2003 && h('sl') < (era >= 2012 ? 0.3 : 0.18) ? (h('sls') < 0.5 ? 1 : -1) : 0;
    // more gear, by era: tights and team socks in the modern game, T-shirts under jerseys in the 2000s, coloured
    // headbands (and the tied "ninja" ones from the mid-2010s), tape, high-tops in the old days, dyed tips, mouthguards
    const TEAMISH = ['#1c1c1c', '#f4f4f4'];
    const band = f.band || (era >= 2005 && h('bd') < 0.1);
    const gear: any = {
      bandColor: band ? (era >= 2008 && h('bc') < 0.45 ? (h('bc2') < 0.6 ? '#1c1c1c' : 'team') : '#f4f4f4') : undefined,
      ninja: band && era >= 2015 && h('nj') < 0.35,
      tights: era >= 2008 && h('ti') < (era >= 2015 ? 0.1 : 0.05) ? (h('ti2') < 0.75 ? '#1c1c1c' : '#f4f4f4') : undefined,
      mouthguard: era >= 2005 && h('mg') < 0.07,
      shoeHigh: era < 2000 ? h('hi') < 0.85 : era < 2012 ? h('hi') < 0.4 : h('hi') < 0.12,
      shoe2: era >= 1995 && h('s2') < 0.6 ? ['#1c1c1c', '#f4f4f4', '#f2c230', '#d23a2a', '#28c8c8'][Math.floor(h('s2c') * 5)] : undefined,
      sole: era >= 2000 && h('so') < 0.3 ? ['#1c1c1c', '#c98a3a', '#f2c230', '#5ad1ff'][Math.floor(h('soc') * 4)] : undefined,
      tee: era >= 2000 && era < 2012 && h('te') < 0.05 ? TEAMISH[Math.floor(h('tec') * 2)] : undefined,
      tape: era >= 2012 && h('tp') < 0.06 ? ['#1fa2ff', '#ff4fa0', '#1c1c1c', '#f2c230'][Math.floor(h('tpc') * 4)] : undefined,
      neckTat: era >= 2005 && h('tt') < 0.5 && h('nt') < 0.18,
      tips: era >= 2012 && h('dy') < 0.05 && !['bald'].includes(f.hair) ? (h('dyc') < 0.7 ? '#e8d27a' : '#ff6a3d') : undefined,
      teamSocks: era >= 2016 && h('ts') < 0.3,
      fingerTape: pn >= 3.5 && h('ft') < 0.25,
      facial: f.facial === 'beard' && era >= 2010 && h('lb') < 0.25 ? 'longbeard' : f.facial,
      knee: (pn >= 4 && h('k') < 0.3) || h('k2') < 0.06,
    };
    const tc = p.tid && lg.teams[p.tid] ? colorsOf(p.tid, lg.teams[p.tid].abbr) : ['#6d727b', '#c9cdd3'];
    out[pid] = { face: portraitURL(f, tc[0], tc[1], true), sk: skillsOf(p, lg.season).map(x => ({ k: x.k, i: x.icon, n: x.name, g: x.gold })), skin: f.skin, hair: f.hair, hairColor: f.hairColor, facial: gear.facial, band, num, ht: p.ht ?? 79, build, socks, sockH, shoe, sleeve, knee: gear.knee, tat: era >= 1998 && h('tt') < (era >= 2010 ? 0.5 : 0.3) ? (h('tt2') < 0.45 ? 2 : 1) : 0, goggles: GOGGLES.has(pid) || h('gg') < 0.012, legSleeve: era >= 2008 && h('ls') < (era >= 2015 ? 0.2 : 0.12) ? (h('ls2') < 0.5 ? 1 : -1) : 0, wrist: h('w') < (era < 1995 ? 0.35 : 0.2), ovr: shownOvr(p.z, p.id), tz: p.z?.[4] ?? 0, az: p.z?.[7] ?? 0, ath: Math.max(0, Math.min(1, 0.5 + (p.z?.[3] ?? 0) * 0.15 + (p.z?.[0] ?? 0) * 0.1 - Math.max(0, (p.ht ?? 79) - 82) * 0.04)),
      // the arena reads these: how well he defends (0..1) and his role, so plays and matchups look like the player
      def: Math.max(0, Math.min(1, 0.5 + (p.z?.[13] ?? 0) * 0.2 + (p.z?.[10] ?? 0) * 0.08 + (pn >= 4 ? (p.z?.[11] ?? 0) * 0.08 : 0))),
      // raw skills (z) for the arena: how well each move works grows with them, archetype or not
      zs: p.z ? { ins: p.z[0], tp: p.z[1], drw: p.z[3], usg: p.z[5], tov: p.z[6], ast: p.z[7], orb: p.z[8], drb: p.z[9], stl: p.z[10], blk: p.z[11], def: p.z[13] } : undefined,
      ...gear, facial: gear.facial, knee: gear.knee,
      arch: (() => { try { return p.z ? roleOf(p.z, p.pos).arch.id : 'role'; } catch { return 'role'; } })() };
  }
  return out;
}

/**
 * The pixel court. Live viewer: pass `v` (broadcast time from the timeline). Clutch mode: pass `upto`
 * (events to play) and the court plays forward on its own at `speed`, calling onIdle when it catches up.
 */
export function CourtCanvas({ home, away, names, sides, pos, events, v, upto, speed = 1, onIdle, onShown, mode = 'classic', replays = true, toon = false, paused = false, occ, fill = 0 }: any) {
  const ref = useRef<HTMLCanvasElement>(null);
  const court = useRef<PixelCourt | null>(null);
  const idle = useRef(onIdle);
  idle.current = onIdle;
  const shown = useRef(onShown);
  shown.current = onShown;

  useEffect(() => {
    const season = nav.lg?.season ?? 2000;
    const c = new PixelCourt(ref.current!, { home, away, names, side: sides, pos, style: mode, looks: looksFor(names), orbReset: season >= 2019 ? 14 : 24, season, occ, homeName: nav.lg?.teams?.[home.tid]?.name, awayName: nav.lg?.teams?.[away.tid]?.name });
    court.current = c;
    (window as any).__court = c; // handy for debugging the director from the console
    c.onIdle = () => idle.current?.();
    c.onShown = (n: number) => shown.current?.(n);
    c.speed = speed;
    if (upto == null) c.ext = v ?? 0;
    c.setEvents(events);
    if (upto != null) c.setUpto(upto);
    try { (document as any).fonts?.load?.('8px "Silkscreen"'); } catch { /* font optional */ }
    c.start();
    return () => c.stop();
  }, [home.tid, away.tid]);

  useEffect(() => { const c = court.current; if (c && c.tl && (c.tl.evs !== events || c.tl.items.length !== events.length)) c.setEvents(events); }, [events, events.length]);
  useEffect(() => { const c = court.current; if (c && upto != null) { if (c.tl?.items.length !== events.length) c.setEvents(events); c.setUpto(upto); } }, [upto]);
  useEffect(() => { if (court.current && upto == null) court.current.ext = v ?? 0; }, [v]);
  useEffect(() => { if (court.current) court.current.speed = speed; }, [speed]);
  useEffect(() => { if (court.current) court.current.paused = paused; }, [paused, court.current]);
  useEffect(() => { if (court.current) { court.current.replays = replays; if (!replays) court.current.pending = null; } }, [replays]);
  useEffect(() => { if (court.current) { court.current.toon = toon; court.current.benchCache.clear(); court.current.setStyle(mode, looksFor(names)); } }, [toon]);
  useEffect(() => { court.current?.setStyle(mode, looksFor(names)); }, [mode]);
  useEffect(() => { court.current?.setFill(fill); }, [fill, court.current]);

  return <canvas ref={ref} className="pixel-court" aria-label="Court" />;
}

/** What is at stake tonight: a playoff game's round, number and series, and who would close it out by winning. */
export function occasionOf(home: string, away: string, before?: string, after?: string) {
  const lg = nav.lg; if (!lg || lg.phase !== 'playoffs') return undefined;
  const all = (lg.series ?? []).filter((x: any) => (x.hi === home && x.lo === away) || (x.hi === away && x.lo === home)), s = all.find((x: any) => !x.winner) ?? all[all.length - 1];
  if (!s) return lg.playIn?.some((x: any) => (x.a === home && x.b === away) || (x.a === away && x.b === home)) ? { title: 'Play-in', line: '', finals: false, clinch: { h: false, a: false } } : undefined;
  const R = playoffFormat(lg.season, lg).bestOf.length, need = Math.ceil(s.bestOf / 2), wins = (t: string) => (t === s.hi ? s.hw : s.lw);
  const finals = s.conf === 'F' || s.round === R, n = +(/Game (\d+)/.exec(before ?? '')?.[1] ?? 0) || s.hw + s.lw + (s.winner ? 0 : 1);
  const done = !!after && /wins/.test(after);
  return { title: `${finals ? 'The Finals' : s.round === R - 1 ? 'Conference finals' : s.round === R - 2 ? 'Conference semifinals' : 'First round'} · Game ${n}`, line: s.winner ? '' : seriesText(lg, s), finals, clinch: after ? { h: done, a: done } : { h: wins(home) === need - 1, a: wins(away) === need - 1 } };
}

/** The arena's sound on or off (remembered). The browser wants a tap before it lets anything play. */
export function SoundBtn() {
  const [, re] = useState(0);
  useEffect(() => {
    const f = () => re(n => n + 1), w = () => SOUND.wake();
    SOUND.subs.add(f); SOUND.wake(); window.addEventListener('pointerdown', w);
    return () => { SOUND.subs.delete(f); window.removeEventListener('pointerdown', w); SOUND.hush(); };
  }, []);
  return <button className={`stage-snd${SOUND.on ? ' on' : ''}`} aria-pressed={SOUND.on} title={SOUND.on ? 'Turn the arena sound off' : 'Turn the arena sound on'} onClick={e => { e.stopPropagation(); SOUND.toggle(); }}>{SOUND.on ? '🔊' : '🔇'}{!SOUND.on && <span>Sound</span>}</button>;
}

/**
 * The picture over the whole screen. On a phone held upright it lies on its side (turn the phone), and it takes the shape of
 * the screen. A tap shows the controls for a moment. Works without the browser's own full-screen mode (an iPhone has none
 * for pages), and uses that as well where there is one.
 */
export function useTheater() {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  const [fill, setFill] = useState(0);
  const [bar, setBar] = useState(true);
  const hide = useRef<any>(0);
  const poke = () => { setBar(true); clearTimeout(hide.current); hide.current = setTimeout(() => setBar(false), 2600); };
  const leave = () => { setOn(false); try { if (document.fullscreenElement) (document.exitFullscreen() as any)?.catch?.(() => {}); } catch { /* not available */ } };
  const enter = () => { setOn(true); try { (document.documentElement.requestFullscreen?.() as any)?.catch?.(() => {}); } catch { /* not available */ } };
  useEffect(() => {
    if (!on) { setFill(0); return; }
    const el = ref.current; if (!el) return;
    const fit = () => { const w = el.clientWidth, h = el.clientHeight; if (w > 0 && h > 0) { const r = Math.max(1.6, Math.min(2.19, w / h)); el.style.setProperty('--cw', `${Math.floor(Math.min(w, h * r))}px`); setFill(+r.toFixed(3)); } };
    const ro = new ResizeObserver(fit); ro.observe(el); fit(); poke();
    const was = document.body.style.overflow; document.body.style.overflow = 'hidden';
    let full = !!document.fullscreenElement; const fs = () => { if (document.fullscreenElement) full = true; else if (full) setOn(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); leave(); } };
    document.addEventListener('fullscreenchange', fs); window.addEventListener('keydown', key, true);
    return () => { ro.disconnect(); clearTimeout(hide.current); document.body.style.overflow = was; el.style.removeProperty('--cw'); document.removeEventListener('fullscreenchange', fs); window.removeEventListener('keydown', key, true); };
  }, [on]);
  return { ref, on, fill, bar, poke, enter, leave };
}
/** The button into the full-screen picture; inside it the way out, play and pause, and the speed. */
export function TheaterBar({ th, playing, toggle, speed, speeds, setSpeed }: { th: ReturnType<typeof useTheater>; playing?: boolean; toggle?: () => void; speed: number; speeds: readonly number[]; setSpeed: (v: number) => void }) {
  if (!th.on) return <button className="stage-full" title="Full screen" aria-label="Full screen" onClick={e => { e.stopPropagation(); th.enter(); }}>⛶</button>;
  const stop = (f: () => void) => (e: any) => { e.stopPropagation(); f(); th.poke(); };
  return <div className={`thea-bar${th.bar || !playing ? '' : ' off'}`}>
    {toggle && <button onClick={stop(toggle)} aria-label={playing ? 'Pause' : 'Play'}><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d={playing ? 'M6 4h4.4v16H6zM13.6 4H18v16h-4.4z' : 'M7 4l13 8-13 8z'} /></svg></button>}
    <span className="thea-sp">{speeds.map(v => <button key={v} className={speed === v ? 'on' : ''} onClick={stop(() => setSpeed(v))}>×{v}</button>)}</span>
    <button onClick={e => { e.stopPropagation(); th.leave(); }} aria-label="Leave full screen"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg></button>
  </div>;
}

export function rosterMaps(boxes: { pid: string; name: string; pos?: string }[][], posOf: (pid: string) => string) {
  const names: Record<string, string> = {}, sides: Record<string, string> = {}, pos: Record<string, number> = {};
  boxes.forEach((b, i) => b.forEach(p => { names[p.pid] = p.name; sides[p.pid] = i === 0 ? 'h' : 'a'; pos[p.pid] = posNumOf(p.pos ?? posOf(p.pid)); }));
  return { names, sides, pos };
}

const short = (n: string) => { const p = n.split(' '); return p.length > 1 ? `${p[0][0]}. ${p.slice(1).join(' ')}` : n; };

/** Box scores for both teams at once. rows: { pid, name, st, on? } */
export function BoxPair({ teams, openPlayer }: any) {
  return (
    <div className="box-pair">
      {teams.map((t: any) => {
        const tot = t.rows.reduce((a: any, r: any) => { for (const k of ['pts', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'orb', 'drb', 'ast', 'stl', 'blk', 'tov', 'pf']) a[k] = (a[k] ?? 0) + (r.st[k] ?? 0); return a; }, {});
        return (
          <div key={t.label} className="tbl-wrap">
            <table className="tbl box compact">
              <caption><span className="swatch" style={{ background: t.color }}></span>{t.label} <b>{t.score}</b></caption>
              <thead><tr><th className="l">Player</th><th>Min</th><th>Pts</th><th>FG</th><th>3P</th><th>FT</th><th>Reb</th><th>Ast</th><th>Stl</th><th>Blk</th><th>PF</th></tr></thead>
              <tbody>
                {t.rows.map((r: any) => (
                  <tr key={r.pid} className={r.on ? 'oncourt' : r.st.min > 0 ? '' : 'bench'}>
                    <td className="l">{r.on && <span className="dot-on" aria-label="on court"></span>}<button className="link" onClick={() => openPlayer?.(r.pid)}>{short(r.name)}</button></td>
                    <td>{Math.floor(r.st.min)}</td><td><b>{r.st.pts}</b></td><td>{r.st.fgm}-{r.st.fga}</td><td>{r.st.tpm}-{r.st.tpa}</td><td>{r.st.ftm}-{r.st.fta}</td>
                    <td>{r.st.orb + r.st.drb}</td><td>{r.st.ast}</td><td>{r.st.stl}</td><td>{r.st.blk}</td><td className={r.st.pf >= 5 ? 'neg' : ''}>{r.st.pf}</td>
                  </tr>
                ))}
                <tr className="tot"><td className="l">Total</td><td></td><td><b>{tot.pts}</b></td><td>{tot.fgm}-{tot.fga}</td><td>{tot.tpm}-{tot.tpa}</td><td>{tot.ftm}-{tot.fta}</td><td>{tot.orb + tot.drb}</td><td>{tot.ast}</td><td>{tot.stl}</td><td>{tot.blk}</td><td>{tot.pf}</td></tr>
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}

export const fmtTxt = (txt: string, home: string, away: string) => txt.replace('{h}', home).replace('{a}', away).replace('Home', home).replace('Away', away);
/** the game clock: tenths in the last minute, as on the scoreboard */
export const mmss = (s: number) => s > 0 && s < 60 && Math.abs(s - Math.round(s)) > 1e-6 ? (Math.floor(s * 10 + 1e-6) / 10).toFixed(1) : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const periodName = (p: number) => (p <= 4 ? `Q${p}` : p === 5 ? 'OT' : `${p - 4}OT`);

/** The ten on the floor, listed in the court's corners (away left, home right): number, name, points, rebounds, assists, fouls. */
export function FloorCorners({ on, st, names, nums, teams, top }: any) {
  if (!on || (!on.h?.length && !on.a?.length)) return null;
  return (
    <>
      {(['a', 'h'] as const).map(side => (
        <div key={side} className={`floor-corner ${side === 'a' ? 'fc-left' : 'fc-right'}${top ? ' fc-top' : ''}`} style={{ ['--tc' as any]: teams[side].color }}>
          <div className="fcr-head">{teams[side].abbr}</div>
          {(on[side] as string[]).map(pid => {
            const s = st?.[pid] ?? {}, pf = s.pf ?? 0;
            const nm = names[pid] ?? '', short = nm.split(' ').slice(1).join(' ') || nm;
            return (
              <div key={pid} className="fcr-row" title={nm}>
                {nums?.[pid]?.num != null && <span className="fcr-num">{nums[pid].num}</span>}
                <span className="fcr-name">{short}</span>{nav.lg?.players?.[pid] && <Skills p={nav.lg.players[pid]} season={nav.lg.season} max={2} size="fcr-sk" />}
                <span className="fcr-st">{s.pts ?? 0}<small>p</small> {(s.orb ?? 0) + (s.drb ?? 0)}<small>r</small> {s.ast ?? 0}<small>a</small>{pf > 0 && <span className={pf >= 5 ? 'fcr-pf hot' : pf >= 4 ? 'fcr-pf warm' : 'fcr-pf'}> {pf}F</span>}</span>
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}

/** Stats as they stood after the first n events: the totals now, less what came in the events not yet shown. */
/** The box score and the ten on the floor after the events shown so far – nothing that has not been seen yet. */
export function boxOf(shown: any[], pids: string[], t?: number) {
  const st: Record<string, any> = {};
  const get = (pid: string) => (st[pid] ??= { min: 0, pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, orb: 0, drb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0 });
  let on = { h: [] as string[], a: [] as string[] }, prevT = 0;
  const run = (dt: number) => { if (dt > 0) for (const pid of [...on.h, ...on.a]) get(pid).min += dt / 60; };
  for (const e of shown) {
    run(e.t - prevT); prevT = e.t;
    if (e.d) for (const [pid, k, v] of e.d) get(pid)[k] += v;
    if (e.on) on = e.on;
  }
  run((t ?? prevT) - prevT);
  for (const pid of pids) get(pid);
  return { st, on };
}
