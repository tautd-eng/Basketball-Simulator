// @ts-nocheck
// Clutch mode: the last five minutes of a game on the pixel court, with the
// user coaching one team (play calls, isolation, defence, substitutions, timeouts).
import { useEffect, useMemo, useRef, useState } from 'react';
import { clutchStep, clutchAuto, seriesText } from '../league/league';
import { CourtCanvas, SoundBtn, useTheater, TheaterBar, occasionOf, boxOf, BoxPair, rosterMaps, fmtTxt, mmss, periodName, looksFor } from './court';
import { OnFloor } from './live';
import { colorsOf, TLogo } from './art';
import { ShotChart } from './recap';

const OFF_CALLS = [
  ['auto', 'Coach decides', 'AI picks the play'],
  ['three', 'Three', 'Ball to the best shooter'],
  ['inside', 'Attack the rim', 'Drive, draw more fouls'],
  ['milk', 'Milk the clock', 'Use the whole shot clock'],
  ['quick', 'Quick shot', 'Shoot within seconds'],
] as const;
const DEF_CALLS = [['normal', 'Normal'], ['pressure', 'Pressure'], ['foul', 'Intentional foul']] as const;
const DEF_AUTO = ['auto', 'Coach decides'] as const;
const short = (n: string) => { const p = n.split(' '); return p.length > 1 ? `${p[0][0]}. ${p.slice(1).join(' ')}` : n; };

/** The animation speed the viewer last chose (kept in this browser). */
export function liveSpeedPref(): number | null { try { const v = Number(localStorage.getItem('bs.liveSpeed')); return v > 0 ? v : null; } catch { return null; } }
export function setLiveSpeedPref(v: number) { try { localStorage.setItem('bs.liveSpeed', String(v)); } catch { /* */ } }

export function ClutchGame({ lg, cs, onFinish, close, openPlayer }: any) {
  const home = lg.teams[cs.home], away = lg.teams[cs.away];
  const userSide = cs.side;
  const userTeam = userSide === 'h' ? home : away;
  const [stage, setStage] = useState<'intro' | 'play' | 'final'>('intro');
  const [rev, setRev] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const occ = useMemo(() => occasionOf(home.tid, away.tid), []);   // (as the series stood before the game)
  const [paused, setPaused] = useState(false);
  const th = useTheater();
  useEffect(() => { if (th.on && (waiting || stage === 'final')) th.leave(); }, [waiting, stage]);   // (a play to call, or the result: back to the page)
  const [replays, setReplays0] = useState(() => { try { return localStorage.getItem('replays') !== '0'; } catch { return true; } });
  const setReplays = (on: boolean) => { setReplays0(on); try { localStorage.setItem('replays', on ? '1' : '0'); } catch { /* optional */ } };
  const full = !!cs.full, spect = !!cs.spect;
  const coachAll = !!(cs as any).coachAll;
  const [autoOff, setAutoOff] = useState(full && !coachAll);
  const [defCall, setDefCall] = useState<'auto' | 'normal' | 'pressure' | 'foul'>(full && !coachAll ? 'auto' : 'normal');
  // a whole game opens at ×4; one opened at its last 5 or 2 minutes (and the late-game coaching) at ×2
  const [speed, setSpeed0] = useState(() => { const pref = liveSpeedPref(); if (pref && (full || pref <= 8)) return pref; return !full || (cs.state && cs.state.period >= 4 && cs.state.rem <= 330) ? 2 : 4; });
  const setSpeed = (v: number) => { setSpeed0(v); setLiveSpeedPref(v); };
  const [mode, setMode] = useState<'arena' | 'classic' | 'chart'>('arena');
  const [ownFive, setOwnFive] = useState(false);
  const [auto5, setAuto5] = useState(false);
  const [courtKey, setCourtKey] = useState(0);
  const fivePer = useRef(0);
  const [shownN, setShownN] = useState<number>(cs.state?.logLen ?? 0);
  const [five, setFive] = useState<string[] | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [toReq, setToReq] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [recorded, setRecorded] = useState(false);
  const startLen = useRef(cs.state?.logLen ?? 0);
  const startLineups = useRef(cs.state ? { h: cs.state.h.filter(p => p.on).map(p => p.pid), a: cs.state.a.filter(p => p.on).map(p => p.pid) } : null);
  const startOff = useRef(cs.state?.off ?? 'h');
  const playing = useRef<{ mine: boolean; call: string } | null>(null);   // the possession on the picture now (the engine has already played it)
  const st = cs.state;
  const log = cs.result ? cs.result.pbp : st.log;
  const upto = stage === 'intro' ? startLen.current : cs.result ? cs.result.pbp.length : st.logLen;

  const maps = useMemo(() => {
    const src = cs.state ?? null;
    const hRows = src ? src.h : cs.result.home.players;
    const aRows = src ? src.a : cs.result.away.players;
    return rosterMaps([hRows, aRows].map(b => b.map((p: any) => ({ pid: p.pid, name: p.name, pos: p.pos ?? lg.players[p.pid]?.pos }))), pid => lg.players[pid]?.pos ?? 'F');
  }, []);

  // after each animation: decide what happens next
  const onIdle = () => {
    if (stage !== 'play') return;
    if (cs.result) { finish(); return; }
    if (!spect && cs.state.off === userSide && !autoOff) { setWaiting(true); return; }
    setTimeout(() => step({}), 250 / speed);
  };
  const idleRef = useRef(onIdle);
  idleRef.current = onIdle;

  function step(extra: any) {
    if (cs.result) return;
    const dec: any = { ...extra };
    if (spect) dec.defAuto = true;
    else if (cs.state.off !== userSide) { if (defCall === 'auto') dec.defAuto = true; else dec.def = defCall; }
    else if (defCall === 'auto') dec.defAuto = true;
    if (five) { dec.five = five; setOwnFive(true); fivePer.current = cs.state.period; }
    if (auto5) { dec.auto5 = true; setAuto5(false); setOwnFive(false); }
    if (toReq) dec.timeout = true;
    playing.current = { mine: cs.state.off === userSide, call: dec.off === 'iso' ? `Isolation: ${short(maps.names[dec.pid] ?? '')}` : OFF_CALLS.find(c => c[0] === dec.off && c[0] !== 'auto')?.[1] ?? '' };
    clutchStep(cs, dec);
    if (full && cs.state && cs.state.period !== fivePer.current) setOwnFive(false);   // a new quarter: the rotation is the coach's again
    setToReq(false);
    setFive(null);
    if (defCall === 'foul') setDefCall(full ? 'auto' : 'normal');
    setWaiting(false);
    setRev(r => r + 1);
  }

  /** Sim to the end: the rest is played at once, no animation – straight to the final. */
  function simEnd() {
    clutchAuto(cs); setWaiting(false); setPaused(false);
    if (cs.result) setShownN(cs.result.pbp.length);
    setCourtKey(k => k + 1); setRev(r => r + 1);
    finish();
  }

  function finish() {
    if (recorded) return;
    setRecorded(true);
    setStage('final');
    onFinish();
  }

  // no stop before the game: it starts right away (the intro card was one click too many)
  useEffect(() => { if (stage === 'intro') { const t = setTimeout(() => begin(), 150); return () => clearTimeout(t); } }, []);

  function begin() {
    setStage('play');
    setRev(r => r + 1);
    // first decision right away
    if (!spect && cs.state.off === userSide && !autoOff) setWaiting(true);
    else setTimeout(() => step({}), 300);
  }

  /** jump to `left` seconds in the 4th quarter: the coach (AI) plays the possessions up to there, the court picks up from that moment */
  const canSkip = (left: number) => full && !cs.result && cs.state && (cs.state.period < 4 || (cs.state.period === 4 && cs.state.rem > left + 5));
  function skipTo(left: number) {
    if (!canSkip(left)) return;
    while (cs.state && !(cs.state.period >= 4 && cs.state.rem <= left)) clutchStep(cs, { defAuto: true });
    setFive(null); setPick(null); setWaiting(false); setOwnFive(false); setSpeed(2);
    setShownN(cs.result ? cs.result.pbp.length : cs.state.logLen);
    setCourtKey(k => k + 1);
    setRev(r => r + 1);
    if (cs.result) return;
    if (!spect && cs.state.off === userSide && !autoOff) setWaiting(true);
    else setTimeout(() => step({}), 400);
  }

  function closeNow() {
    if (stage === 'final' || cs.result) { if (!recorded) { clutchAuto(cs); onFinish(); } close(); return; }
    setConfirmClose(true);
  }

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') closeNow(); else if (e.key === ' ' && stage === 'play' && !(e.target as any)?.closest?.('button, input, select, textarea')) { e.preventDefault(); setPaused(p => !p); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  // scoreboard numbers follow the animation: use the last shown event
  const shownUpto = Math.min(upto, Math.max(startLen.current, shownN));
  const shownEv = log[Math.max(0, shownUpto - 1)] ?? { hs: st?.hs ?? 0, as: st?.as ?? 0, p: st?.period ?? 4, c: st?.rem ?? 300 };
  const final = cs.result;
  const userRows = (cs.state ? (userSide === 'h' ? cs.state.h : cs.state.a) : []).map((p: any) => ({ ...p }));
  const onIds = five ?? userRows.filter((p: any) => p.on).map((p: any) => p.pid);
  const onRows = onIds.map((id: string) => userRows.find((p: any) => p.pid === id)).filter(Boolean);
  const bench = userRows.filter((p: any) => !onIds.includes(p.pid) && p.st.min >= 0);

  const swap = (pid: string) => {
    if (onIds.includes(pid)) { setPick(pick === pid ? null : pid); return; }
    if (!pick) return;
    const p = userRows.find((x: any) => x.pid === pid);
    if (!p || p.fouls >= 6) return;
    setFive(onIds.map((x: string) => (x === pick ? pid : x)));
    setPick(null);
  };

  const seen = useMemo(() => boxOf(log.slice(0, shownUpto), Object.keys(maps.names)), [shownUpto, log, maps]);
  const boxRows = (side: 'h' | 'a') => {
    if (final && stage === 'final') return (side === 'h' ? final.home : final.away).players.filter((p: any) => p.st.min > 0).map((p: any) => ({ pid: p.pid, name: p.name, st: p.st, on: false })).sort((a: any, b: any) => b.st.min - a.st.min);
    // while the game is on: only what has been shown (the engine is a possession ahead, or already at the end)
    const ids: any[] = st ? (side === 'h' ? st.h : st.a) : (side === 'h' ? final.home : final.away).players;
    return ids.map((p: any) => ({ pid: p.pid, name: p.name, st: seen.st[p.pid], on: seen.on[side].includes(p.pid) })).filter((r: any) => r.st.min > 0 || r.on).sort((a: any, b: any) => Number(b.on) - Number(a.on) || b.st.min - a.st.min);
  };
  const now = playing.current ?? { mine: st?.off === userSide, call: '' };
  const feed = log.slice(startLen.current, shownUpto).slice(-14).reverse();
  const won = final ? (userSide === 'h' ? final.home.pts > final.away.pts : final.away.pts > final.home.pts) : null;
  const q = st?.q ?? { h: final?.home.q ?? [], a: final?.away.q ?? [] };
  // records and the playoff series, as they stood before this game (the result counts once it is over)
  const ser = lg.phase === 'playoffs' ? lg.series.find((x: any) => !x.winner && ((x.hi === home.tid && x.lo === away.tid) || (x.hi === away.tid && x.lo === home.tid))) : null;
  const pin = lg.phase === 'playoffs' && lg.playIn?.some((x: any) => !x.winner && ((x.a === home.tid && x.b === away.tid) || (x.a === away.tid && x.b === home.tid)));
  const recOf = (t: any) => lg.phase === 'regular' ? `${t.w}–${t.l}` : '';
  const serLine = ser ? `Game ${ser.hw + ser.lw + 1} · ${seriesText(lg, ser)}` : pin ? 'Play-in' : '';
  // the ten on the floor for the corners (court view): stats as of the play being shown
  const nums = useMemo(() => { const l = looksFor(maps.names); const o: any = {}; for (const k in l) o[k] = { num: l[k].num, ovr: l[k].ovr ?? 0, ht: l[k].ht ?? 78 }; return o; }, [maps]);
  const corners = seen.on.h.length ? seen : null;

  return (
    <div className="overlay live-overlay" onClick={closeNow}>
      <div className={`live clutch${full ? ' full' : ''}`} role="dialog" aria-label={full ? 'Live game' : 'Final minutes'} onClick={e => e.stopPropagation()}>
        <div className="scoreboard bc-sb">
          <div className="sb-team away" style={{ ['--tc' as any]: colorsOf(away.tid, away.abbr)[0] }}><span className="sb-logo"><TLogo lg={lg} tid={away.tid} size={44} /></span><span className="sb-name"><span className="full">{away.name}</span><span className="abbr">{away.abbr}</span>{recOf(away) && <span className="sb-rec">{recOf(away)}</span>}</span><span className="sb-pts">{final && stage === 'final' ? final.away.pts : shownEv.as}</span></div>
          <div className="sb-mid">
            <span className="sb-clock">{stage === 'final' ? 'FINAL' : mmss(shownEv.c ?? 300)}</span>
            <span className="sb-per">{stage === 'final' ? (final?.ot ? 'Final/OT' : 'Final') : periodName(shownEv.p ?? 4)}{spect || stage === 'final' || !st ? '' : ` · ${userTeam.abbr} timeouts: ${st.timeouts}`}</span>
            {serLine && <span className="sb-series">{serLine}</span>}
          </div>
          <div className="sb-team home" style={{ ['--tc' as any]: colorsOf(home.tid, home.abbr)[0] }}><span className="sb-pts">{final && stage === 'final' ? final.home.pts : shownEv.hs}</span><span className="sb-name"><span className="full">{home.name}</span><span className="abbr">{home.abbr}</span>{recOf(home) && <span className="sb-rec">{recOf(home)}</span>}</span><span className="sb-logo"><TLogo lg={lg} tid={home.tid} size={44} /></span></div>
        </div>

        {stage === 'final' && (
          <div className="clutch-bar">
            <span className="dim">{spect ? `${final.home.pts > final.away.pts ? home.name : away.name} win` : won ? 'Victory!' : 'Defeat'} – the result is recorded in the league.</span>
            <button className="primary" onClick={close}>Close</button>
          </div>
        )}
        {stage === 'play' && (
          <div className="clutch-bar play-bar">
            <ViewSpeed mode={mode} setMode={setMode} speed={speed} setSpeed={setSpeed} full={full} paused={paused} setPaused={setPaused} simEnd={simEnd} replays={replays} setReplays={setReplays} />
            <button onClick={() => { clutchAuto(cs); setWaiting(false); setPaused(false); setSpeed(8); setRev(r => r + 1); }} title="Play out the rest, animated at ×8">Play to the end ⏭</button>
            {canSkip(300) && <button onClick={() => skipTo(300)}>Skip to last 5:00</button>}
            {canSkip(120) && <button onClick={() => skipTo(120)}>Skip to last 2:00</button>}
            <button className="ghost" onClick={closeNow}>Leave</button>
          </div>
        )}
        <div className={`clutch-stage${th.on ? ' theater' : ''}`} ref={th.ref} onClick={() => th.on && th.poke()}>
          {mode === 'chart' ? <ShotChart shown={log.slice(0, shownUpto)} names={maps.names} sides={maps.sides} abbr={{ h: home.abbr, a: away.abbr }} done={!!final && stage === 'final'} /> : <CourtCanvas key={courtKey} mode={mode} home={{ tid: home.tid, abbr: home.abbr }} away={{ tid: away.tid, abbr: away.abbr }} names={maps.names} sides={maps.sides} pos={maps.pos}
            events={log} upto={upto} speed={speed} paused={paused} replays={replays} occ={occ} fill={th.fill} onIdle={() => idleRef.current()} onShown={(n: number) => setShownN(n)} />}
          {mode !== 'chart' && <SoundBtn />}
          {mode !== 'chart' && <TheaterBar th={th} playing={!paused} toggle={stage === 'play' ? () => setPaused((p: boolean) => !p) : undefined} speed={speed} speeds={full ? [1, 2, 4, 8, 16] : [1, 2, 4, 8]} setSpeed={setSpeed} />}
          {mode === 'chart' && !paused && <ChartPump upto={upto} shown={shownN} speed={speed} onShown={setShownN} onIdle={() => idleRef.current()} />}
          {stage === 'intro' && mode === 'chart' && (
            <div className="stage-card">
              <p className="eyebrow">{full ? (spect ? 'Live' : `Live · you coach the ${userTeam.name}`) : `Last 5 minutes · you coach the ${userTeam.name}`}</p>
              <h2>{away.abbr} {st.as} : {st.hs} {home.abbr}</h2>
              {q.h.length > 0 && <table className="qtable"><thead><tr><th></th>{q.h.map((_: any, i: number) => <th key={i}>{i + 1}</th>)}<th>4 (so far)</th></tr></thead>
                <tbody>
                  <tr><td>{away.abbr}</td>{q.a.map((v: number, i: number) => <td key={i}>{v}</td>)}<td>{st.as - q.a.reduce((x: number, y: number) => x + y, 0)}</td></tr>
                  <tr><td>{home.abbr}</td>{q.h.map((v: number, i: number) => <td key={i}>{v}</td>)}<td>{st.hs - q.h.reduce((x: number, y: number) => x + y, 0)}</td></tr>
                </tbody></table>}
              <p className="dim">{full ? (spect ? 'The game is played possession by possession as you watch.' : 'The game is played possession by possession as you watch. The coach (AI) runs it until you step in: plays, defense, substitutions, timeouts – at any moment.') : 'The first 43 minutes are played. Now it\'s your call: offensive plays, defense, substitutions and timeouts.'}</p>
              <button className="primary big" onClick={begin}>Start</button>
            </div>
          )}
          {stage === 'final' && mode === 'chart' && (
            <div className="stage-card">
              <p className="eyebrow">Final</p>
              <h2>{spect ? `${final.home.pts > final.away.pts ? home.name : away.name} win` : won ? 'Victory!' : 'Defeat'}</h2>
              <p className="big-score">{away.abbr} {final.away.pts} : {final.home.pts} {home.abbr}</p>
              <p className="dim">The result is recorded in the league.</p>
              <button className="primary" onClick={close}>Close</button>
            </div>
          )}
        </div>
        {corners && stage !== 'final' && <OnFloor teams={[
          { side: 'a' as const, abbr: away.abbr, color: colorsOf(away.tid, away.abbr)[0] },
          { side: 'h' as const, abbr: home.abbr, color: colorsOf(home.tid, home.abbr)[0] },
        ]} on={corners.on} st={corners.st} names={maps.names} nums={nums} pl={(pid: string) => lg.players[pid]} openPlayer={openPlayer} />}

        {stage === 'play' && !spect && (
          <div className="coach">
            <div className="coach-main">
              {waiting ? (
                <div className="calls">
                  <h3>Offense – which play?</h3>
                  <div className="call-grid">
                    {OFF_CALLS.map(([k, l, d]) => <button key={k} className="call" onClick={() => step({ off: k })}><b>{l}</b><small>{d}</small></button>)}
                  </div>
                  <h3>Or an isolation for</h3>
                  <div className="iso-row">
                    {(userSide === 'h' ? st.h : st.a).filter((p: any) => p.on).map((p: any) => (
                      <button key={p.pid} className="iso" onClick={() => step({ off: 'iso', pid: p.pid })}>{short(p.name)} <span className="dim">{p.st.pts} pts · {p.st.fgm}/{p.st.fga}</span></button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="calls">
                  <h3>{now.mine ? `Offense${now.call ? ` – ${now.call}` : ''}` : 'Defense'}</h3>
                  <p className="dim">{now.mine ? `Your ball${autoOff ? ' – the coach (AI) calls the plays' : ''}. A defense picked now counts from their next possession.` : 'Opponents on offense. A new defense counts from their next possession and stays until you change it (foul – once).'}</p>
                </div>
              )}
              <div className="def-row">
                <span>Defense:</span>
                <div className="seg" role="group" aria-label="Defense">
                  {(full ? [DEF_AUTO, ...DEF_CALLS] : DEF_CALLS).map(([k, l]) => <button key={k} className={defCall === k ? 'on' : ''} onClick={() => setDefCall(k as any)}>{l}</button>)}
                </div>
              </div>
              <div className="def-row">
                <button disabled={!st || st.timeouts <= 0 || toReq} onClick={() => setToReq(true)}>{toReq ? 'Timeout requested' : `Timeout (${st?.timeouts ?? 0})`}</button>
                <label className="chk" htmlFor="auto-off"><input id="auto-off" type="checkbox" checked={autoOff} onChange={e => { setAutoOff(e.target.checked); if (e.target.checked && waiting) step({ off: 'auto' }); }} /> AI runs the offense</label>
              </div>
            </div>
            <div className="coach-side">
              <h3>On court <span className="dim">– click a player, then a sub</span></h3>
              <ul className="lineup">
                {onRows.map((p: any) => (
                  <li key={p.pid}><button className={`pl ${pick === p.pid ? 'sel' : ''}`} onClick={() => swap(p.pid)}>
                    <span className="nm">{short(p.name)}</span><span className="dim">{p.pos} · {seen.st[p.pid]?.pts ?? 0} pts · PF {seen.st[p.pid]?.pf ?? 0}</span>
                    <span className="energy" title="Energy"><span style={{ width: `${Math.round(p.e * 100)}%` }} className={p.e < 0.45 ? 'low' : ''}></span></span>
                  </button></li>
                ))}
              </ul>
              <h3>Bench</h3>
              <ul className="lineup bench">
                {bench.map((p: any) => (
                  <li key={p.pid}><button className="pl" disabled={!pick || p.fouls >= 6} onClick={() => swap(p.pid)}>
                    <span className="nm">{short(p.name)}</span><span className="dim">{p.pos} · OVR {p.ovr} · {seen.st[p.pid]?.pts ?? 0} pts{p.fouls >= 6 ? ' · fouled out' : ''}</span>
                    <span className="energy"><span style={{ width: `${Math.round(p.e * 100)}%` }} className={p.e < 0.45 ? 'low' : ''}></span></span>
                  </button></li>
                ))}
              </ul>
              {five && <p className="note">Substitutions take effect at the next stoppage.</p>}
              {full && (ownFive || five) && !auto5 && <button className="ghost" onClick={() => { setAuto5(true); setFive(null); }}>Let the coach (AI) sub again</button>}
              {full && !ownFive && !five && <p className="note">The coach (AI) handles substitutions until you make one – then your five stays on until you hand it back or the quarter ends.</p>}
            </div>
          </div>
        )}

        <div className="clutch-bottom">
          <ol className="feed short">
            {feed.map((e: any, i: number) => (
              <li key={i} className={`${e.k} ${e.s}`}>
                <span className="fc">{periodName(e.p)} {mmss(e.c)}</span>
                <span className="ft">{fmtTxt(e.txt, home.abbr, away.abbr)}</span>
                <span className="fs">{e.as}–{e.hs}</span>
              </li>
            ))}
          </ol>
        </div>
        <BoxPair openPlayer={openPlayer} teams={[
          { label: away.name, score: final && stage === 'final' ? final.away.pts : shownEv.as, color: colorsOf(away.tid, away.abbr)[0], rows: boxRows('a') },
          { label: home.name, score: final && stage === 'final' ? final.home.pts : shownEv.hs, color: colorsOf(home.tid, home.abbr)[0], rows: boxRows('h') },
        ]} />

        {confirmClose && stage !== 'final' && (
          <div className="confirm-bar">
            <span>The game isn't over. Sim the rest automatically and record the result?</span>
            <button className="primary" onClick={() => { clutchAuto(cs); if (!recorded) { setRecorded(true); onFinish(); } close(); }}>Yes, finish automatically</button>
            <button className="ghost" onClick={() => setConfirmClose(false)}>Keep playing</button>
          </div>
        )}
      </div>
    </div>
  );
}

function ViewSpeed({ mode, setMode, speed, setSpeed, full, paused, setPaused, simEnd, replays, setReplays }: any) {
  return <>
    {setPaused && <button className={paused ? 'primary' : ''} onClick={() => setPaused(!paused)} title="Pause or resume the game (Space)">{paused ? '▶ Resume' : '⏸ Pause'}</button>}
    {simEnd && <button onClick={simEnd} title="Play the rest at once and go straight to the final score">Sim to end ⏭⏭</button>}
    <div className="seg" role="group" aria-label="View">
      <button className={mode === 'arena' ? 'on' : ''} onClick={() => setMode('arena')}>Arena</button>
      <button className={mode === 'classic' ? 'on' : ''} onClick={() => setMode('classic')}>Court</button>
      {full && <button className={mode === 'chart' ? 'on' : ''} onClick={() => setMode('chart')}>Shot chart</button>}
    </div>
    <div className="seg" role="group" aria-label="Animation speed">
      {(full ? [1, 2, 4, 8, 16, 32] : [1, 2, 4, 8]).map(v => <button key={v} className={speed === v ? 'on' : ''} onClick={() => setSpeed(v)}>×{v}</button>)}
    </div>
    {setReplays && mode === 'arena' && <label className="chk" title="Slow-motion replays of dunks, blocks and late daggers (at ×1–×2)"><input type="checkbox" checked={replays} onChange={e => setReplays(e.target.checked)} /> Replays</label>}
  </>;
}

/** With the shot chart up there is no court to play the possessions out: the events show at a steady pace instead. */
function ChartPump({ upto, shown, speed, onShown, onIdle }: any) {
  useEffect(() => {
    if (shown < upto) { const t = setTimeout(() => onShown(Math.min(upto, shown + 1)), 900 / speed); return () => clearTimeout(t); }
    const t = setTimeout(() => onIdle(), 300 / speed); return () => clearTimeout(t);
  }, [upto, shown, speed]);
  return null;
}
