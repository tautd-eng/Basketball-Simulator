// The All-Star weekend view: the teams, the game, the contests – for one season, and the history of all of them.
import { useState } from 'react';
import { PFace } from './art';
import { PL } from './nav';

const sl = (s: number) => `${s - 1}–${String(s).slice(2)}`;

export function AllStarView({ lg, season }: any) {
  const w = lg.allStars?.[season];
  if (!w) return <p className="note">No All-Star weekend that season.</p>;
  const P = (pid: string, face = false) => { const p = lg.players[pid]; return p ? <>{face && <PFace lg={lg} p={p} size={22} />} <PL pid={pid}>{p.name}</PL></> : '?'; };
  const team = (ids: string[], start: string[], t: string) => (
    <div className="asg-team"><h3>{t}</h3>
      <ul>{ids.map((pid: string) => { const p = lg.players[pid]; return <li key={pid} className={p?.tid === lg.userTid ? 'me' : ''}>{P(pid, true)} <span className="dim">{p?.tid ? lg.teams[p.tid]?.abbr : ''}{start.includes(pid) ? ' · starter' : ''}</span></li>; })}</ul></div>
  );
  const g = w.game;
  return (
    <div className="asg">
      {g && <p className="asg-score"><b>East {g.e} – {g.w} West</b> · All-Star MVP: {P(g.mvp)} {(() => { const l = g.lines.find((x: any) => x[0] === g.mvp); return l ? <span className="dim">({l[3]} pts, {l[4]} reb, {l[5]} ast)</span> : null; })()}</p>}
      <div className="grid-2">{team(w.east, w.startE, 'East')}{team(w.west, w.startW, 'West')}</div>
      {g && <><h3>Top scorers</h3><p className="dim">{g.lines.slice(0, 6).map((l: any, i: number) => <span key={l[0]}>{i ? ' · ' : ''}<PL pid={l[0]}>{lg.players[l[0]]?.name}</PL> {l[3]}</span>)}</p></>}
      <div className="grid-2">
        {w.three && <div><h3>Three-point contest</h3>
          <p>Winner: <b>{P(w.three.winner)}</b></p>
          <p className="dim">Final: {w.three.fin.map(([pid, s]: any, i: number) => <span key={pid}>{i ? ', ' : ''}<PL pid={pid}>{lg.players[pid]?.name}</PL> {s}</span>)}</p>
          <p className="dim">First round: {w.three.r1.map(([pid, s]: any, i: number) => <span key={pid}>{i ? ', ' : ''}<PL pid={pid}>{lg.players[pid]?.name}</PL> {s}</span>)}</p></div>}
        {w.dunk && <div><h3>Slam dunk contest</h3>
          <p>Winner: <b>{P(w.dunk.winner)}</b></p>
          <p className="dim">Final: {w.dunk.fin.map(([pid, d]: any, i: number) => <span key={pid}>{i ? ', ' : ''}<PL pid={pid}>{lg.players[pid]?.name}</PL> {d.join(' + ')} = {d[0] + d[1]}</span>)}</p>
          <p className="dim">First round: {w.dunk.r1.map(([pid, d]: any, i: number) => <span key={pid}>{i ? ', ' : ''}<PL pid={pid}>{lg.players[pid]?.name}</PL> {d[0] + d[1]}</span>)}</p></div>}
      </div>
    </div>
  );
}

/** Every All-Star weekend of this league: pick one to see it. */
export function AllStarHistory({ lg }: any) {
  const ss = Object.keys(lg.allStars ?? {}).map(Number).sort((a, b) => b - a);
  const [s, setS] = useState<number | null>(ss[0] ?? null);
  if (!ss.length) return <div className="panel"><h2>All-Star weekends</h2><p className="note">The first All-Star weekend comes a little past the middle of the season.</p></div>;
  const nm = (pid?: string) => (pid && lg.players[pid] ? <span onClick={e => e.stopPropagation()}><PL pid={pid}>{lg.players[pid].name}</PL></span> : '–');
  return (
    <div className="col">
      <div className="panel"><h2>All-Star weekends</h2>
        {(() => { const w = lg.allStars[ss[0]]; const win = [['All-Star MVP', w.game?.mvp], ['Three-point contest', w.three?.winner], ['Slam dunk contest', w.dunk?.winner]].filter(([, pid]) => pid && lg.players[pid as string]);
          return win.length ? <div className="asg-win"><span className="asg-k">{sl(ss[0])} winners</span>{win.map(([k, pid]: any) => <span key={k} className="asg-card"><PFace lg={lg} p={lg.players[pid]} size={56} /><span className="small-t">{k}</span><PL pid={pid}>{lg.players[pid].name}</PL></span>)}</div> : null; })()}
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th className="l">Season</th><th>Game</th><th className="l">All-Star MVP</th><th className="l">Three-point contest</th><th className="l">Dunk contest</th></tr></thead>
          <tbody>{ss.map(y => { const w = lg.allStars[y]; return <tr key={y} className={y === s ? 'mine' : 'clickable'} onClick={() => setS(y)}>
            <td className="l">{sl(y)}</td><td>{w.game ? `E ${w.game.e} – ${w.game.w} W` : '–'}</td><td className="l">{nm(w.game?.mvp)}</td><td className="l">{nm(w.three?.winner)}</td><td className="l">{nm(w.dunk?.winner)}</td></tr>; })}</tbody></table></div>
      </div>
      {s != null && <div className="panel"><h2>{sl(s)} All-Star weekend</h2><AllStarView lg={lg} season={s} /></div>}
    </div>
  );
}
