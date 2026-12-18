// @ts-nocheck
// The end of the regular season: awards revealed one place at a time (3rd, 2nd, then the winner) or all at
// once, with every candidate's season numbers, then the All-League teams – and only then the playoffs.
import { useState } from 'react';
import { posLabel, natural } from './positions';
import { TL } from './nav';
import { shownOvr as ovrOf } from '../data';
import { ageIn } from '../players';
import { simDay } from '../league/league';
import { PFace, Logo, colorsOf } from './art';

const AW = [
  { k: 'mip', t: 'Most Improved Player' },
  { k: 'smoy', t: 'Sixth Man of the Year' },
  { k: 'roy', t: 'Rookie of the Year' },
  { k: 'dpoy', t: 'Defensive Player of the Year' },
  { k: 'mvp', t: 'Most Valuable Player' },
];
const pg = (l: any, k: string) => (l?.gp ? (k === 'reb' ? (l.orb + l.drb) / l.gp : l[k] / l.gp) : 0);
const pct = (m: number, a: number) => (a ? (100 * m / a).toFixed(1) : '–');

function Line({ lg, p, k }: any) {
  const l = p.cur;
  const prev = p.career.find((c: any) => c.s === lg.season - 1 && !c.po);
  const t = p.tid ? lg.teams[p.tid] : null;
  return (
    <span className="aw-line">
      <b>{pg(l, 'pts').toFixed(1)}</b> pts · <b>{pg(l, 'reb').toFixed(1)}</b> reb · <b>{pg(l, 'ast').toFixed(1)}</b> ast
      {k === 'dpoy' ? <> · <b>{pg(l, 'stl').toFixed(1)}</b> stl · <b>{pg(l, 'blk').toFixed(1)}</b> blk</> : null}
      {' '}· {pct(l.fgm, l.fga)} FG% · {l.gp} GP{k === 'smoy' ? ` (${l.gs} starts)` : ''}
      {k === 'mip' && prev?.gp ? <> · <span className="pos">last season {(prev.pts / prev.gp).toFixed(1)} pts</span></> : null}
      {t ? <span className="dim"> · team {t.w}–{t.l}</span> : null}
    </span>
  );
}

const ICON: Record<string, string> = { mvp: '🏆', dpoy: '🛡️', roy: '🌟', smoy: '⚡', mip: '📈' };
function AwardCard({ lg, a, k, t, rev, setRev, openPlayer }: any) {
  const c = (a.votes?.[k] ?? []).slice(0, 3);
  if (!c.length) return null;
  const n = rev ?? 0;
  const done = n >= c.length;
  const shown = (place: number) => n >= c.length - place + 1;   // places come out from the bottom
  const w = lg.players[c[0].pid];
  const [c1, c2] = w?.tid && lg.teams[w.tid] ? colorsOf(w.tid, lg.teams[w.tid].abbr) : ['#3a4a5e', '#7a8aa0'];
  const stats = (p: any) => { const l = p.cur; const xs: [string, string][] = [['PTS', pg(l, 'pts').toFixed(1)], ['REB', pg(l, 'reb').toFixed(1)], ['AST', pg(l, 'ast').toFixed(1)]];
    if (k === 'dpoy') xs.push(['STL', pg(l, 'stl').toFixed(1)], ['BLK', pg(l, 'blk').toFixed(1)]); else xs.push(['FG%', pct(l.fgm, l.fga)]);
    return xs; };
  const prev = (p: any) => p.career.find((x: any) => x.s === lg.season - 1 && !x.po);
  return (
    <div className={`aw2 ${done ? 'done' : ''} ${k === 'mvp' ? 'big' : ''}`} style={done ? { '--c1': c1, '--c2': c2 } as any : undefined}>
      <div className="aw2-head"><span className="aw2-ic">{ICON[k] ?? '🏆'}</span><h3>{t}</h3></div>
      {done ? <button className="aw2-win" onClick={() => openPlayer(w.id)}>
        <PFace lg={lg} p={w} size={k === 'mvp' ? 110 : 88} />
        <span className="aw2-wt">
          <b className="aw2-name">{w.name}</b>
          <span className="small-t">{posLabel(w)} · age {ageIn(w, lg.season)} · {w.tid ? lg.teams[w.tid].name : 'free agent'}{w.tid ? ` (${lg.teams[w.tid].w}–${lg.teams[w.tid].l})` : ''}</span>
          <span className="aw2-stats">{stats(w).map(([l, v]) => <span key={l}><b>{v}</b><i>{l}</i></span>)}</span>
          {k === 'mip' && prev(w)?.gp ? <span className="small-t">last season {(prev(w).pts / prev(w).gp).toFixed(1)} pts</span> : k === 'smoy' ? <span className="small-t">{w.cur.gs} starts in {w.cur.gp} games</span> : null}
        </span>
        {w.tid && lg.teams[w.tid] && <span className="aw2-logo"><Logo t={lg.teams[w.tid]} size={90} /></span>}
      </button> : <div className="aw2-mystery"><span className="aw2-q">?</span><button className="primary" onClick={() => setRev(n + 1)}>{n === c.length - 1 ? 'Reveal the winner' : `Reveal No. ${c.length - n}`}</button></div>}
      <div className="aw2-runners">{c.slice(1).map((x: any, i: number) => { const place = i + 2, p = lg.players[x.pid]; return shown(place)
        ? <button key={x.pid} className="aw2-ru pop-in" onClick={() => openPlayer(p.id)}><span className="aw2-pl">{place}</span><PFace lg={lg} p={p} size={30} /><span><b>{p.name}</b><br /><span className="small-t dim">{p.tid ? lg.teams[p.tid].abbr : 'FA'} · {stats(p).slice(0, 3).map(([l, v]) => `${v} ${l.toLowerCase()}`).join(' · ')}</span></span></button>
        : <div key={place} className="aw2-ru hidden"><span className="aw2-pl">{place}</span><span className="dim">?</span></div>; })}
      </div>
    </div>
  );
}

function TeamTable({ lg, title, pids, openPlayer, def }: any) {
  return (
    <div className="aw-team">
      <h3>{title}</h3>
      <div className="aw2-five">{pids.map((pid: string) => { const p = lg.players[pid]; if (!p) return null; const l = p.cur; const [c1] = p.tid && lg.teams[p.tid] ? colorsOf(p.tid, lg.teams[p.tid].abbr) : ['#556'];
        return <button key={pid} className={`aw2-p ${p.tid === lg.userTid ? 'mine' : ''}`} style={{ '--c1': c1 } as any} onClick={() => openPlayer(pid)}>
          <PFace lg={lg} p={p} size={48} />
          <b>{p.name}</b>
          <span className="small-t dim">{posLabel(p)} · {p.tid ? lg.teams[p.tid].abbr : 'FA'}</span>
          <span className="small-t">{def ? `${pg(l, 'stl').toFixed(1)} stl · ${pg(l, 'blk').toFixed(1)} blk` : `${pg(l, 'pts').toFixed(1)} · ${pg(l, 'reb').toFixed(1)} · ${pg(l, 'ast').toFixed(1)}`}</span>
        </button>; })}</div>
    </div>
  );
}

export function AwardsStep({ lg, onChange, openPlayer }: any) {
  const a = lg.seasonAwards;
  const st = lg.awardsShow?.s === lg.season ? lg.awardsShow : (lg.awardsShow = { s: lg.season, rev: {} });
  const [, setTick] = useState(0);
  const bump = () => setTick(x => x + 1);
  if (!a) return null;
  const setRev = (k: string, v: number) => { st.rev[k] = v; bump(); };
  const allOut = st.all || AW.every(x => !(a.votes?.[x.k]?.length) || (st.rev[x.k] ?? 0) >= Math.min(3, a.votes[x.k].length));
  const showAll = () => { for (const x of AW) st.rev[x.k] = 3; st.all = true; bump(); onChange(); };
  const go = () => { simDay(lg); onChange(); try { window.scrollTo({ top: 0 }); } catch { /* */ } };
  const ord = ['1st', '2nd', '3rd'];
  return (
    <div className="col">
      <div className="panel accent step-head">
        <div className="team-head">
          <h2>The {lg.season - 1}–{String(lg.season).slice(2)} regular season is over</h2>
          <span className="def-row">
            {!allOut && <button onClick={showAll}>Show all winners</button>}
            <button className="primary" onClick={go}>Start the playoffs →</button>
          </span>
        </div>
        <p className="note">Awards night. Reveal each award from third place up – or show everything at once. The All-League teams follow once the individual awards are out.</p>
      </div>
      <div className="aw-grid">
        {AW.map(x => <AwardCard key={x.k} lg={lg} a={a} k={x.k} t={x.t} rev={st.rev[x.k]} setRev={(v: number) => setRev(x.k, v)} openPlayer={openPlayer} />)}
      </div>
      {allOut ? (
        <div className="panel">
          <h2>All-League teams</h2>
          <div className="aw-teams">
            {a.allNba.map((t: string[], i: number) => <TeamTable key={'n' + i} lg={lg} title={`All-League ${ord[i]} team`} pids={t} openPlayer={openPlayer} />)}
            {a.allDef.map((t: string[], i: number) => <TeamTable key={'d' + i} lg={lg} title={`All-Defensive ${ord[i]} team`} pids={t} openPlayer={openPlayer} def />)}
            {a.allRookie.map((t: string[], i: number) => <TeamTable key={'r' + i} lg={lg} title={`All-Rookie ${ord[i]} team`} pids={t} openPlayer={openPlayer} />)}
          </div>
        </div>
      ) : <div className="panel"><h2>All-League teams</h2><p className="note">Revealed after the individual awards.</p><div className="def-row"><button onClick={showAll}>Show all winners</button></div></div>}
    </div>
  );
}
