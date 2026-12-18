// @ts-nocheck
// The front page's banner for the team you run (in its colours: record, place, form, the next game, the key numbers)
// and a strip with the league's leaders – big faces, the numbers that matter.
import { useMemo } from 'react';
import { Logo, PFace, TLogo, colorsOf } from './art';
import { PL, TL, nav } from './nav';
import { standings } from '../league/league';
import { teamRows } from './rankings';
import { dayLabel } from '../league/calendar';
import { shownOvr as ovrOf } from '../data';
import { posLabel } from './positions';

const ord = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
const per = (p: any, k: string) => (p.cur.gp ? (k === 'reb' ? p.cur.orb + p.cur.drb : p.cur[k]) / p.cur.gp : 0);
export function Card({ k, v, sub, cls }: any) {
  return <div className={`th-card ${cls ?? ''}`}><span className="th-k">{k}</span><b className="th-v">{v}</b>{sub ? <span className="th-sub">{sub}</span> : null}</div>;
}

export function MyTeamBanner({ lg, openTeam }: any) {
  const tid = lg.userTid; const t = tid && lg.teams[tid];
  const { rows } = useMemo(() => teamRows(lg), [lg, lg.day, lg.phase]);
  if (!t || !(lg.phase === 'regular' || lg.phase === 'playoffs')) return null;
  const [c1, c2] = colorsOf(t.tid, t.abbr);
  const conf = standings(lg, t.conf); const cr = conf.findIndex((x: any) => x.tid === t.tid) + 1;
  const games = lg.schedule.filter((g: any) => g.done && (g.home === tid || g.away === tid));
  const won = (g: any) => (g.home === tid ? g.hs > g.as : g.as > g.hs);
  let n = 0; for (let i = games.length - 1; i >= 0 && won(games[i]) === won(games[games.length - 1]); i--) n++;
  const next = lg.schedule.filter((g: any) => !g.done && (g.home === tid || g.away === tid)).sort((a: any, b: any) => a.day - b.day)[0];
  const opp = next ? (next.home === tid ? next.away : next.home) : null;
  const r = rows.find((x: any) => x.t.tid === tid);
  const roster = t.roster.map((pid: string) => lg.players[pid]).filter(Boolean);
  const top = roster.filter((p: any) => p.cur.gp).sort((a: any, b: any) => per(b, 'pts') - per(a, 'pts'))[0];
  const hurt = roster.filter((p: any) => p.injury > 0);
  const oppRec = opp ? `${lg.teams[opp].w}–${lg.teams[opp].l}` : '';
  return (
    <div className="dash-banner th-hero" style={{ '--c1': c1, '--c2': c2 } as any}>
      <button className="th-logo dash-logo" onClick={() => openTeam(tid)} title="Team page"><Logo t={t} size={84} /></button>
      <div className="th-main">
        <div className="dash-kicker">Your team</div>
        <button className="dash-name" onClick={() => openTeam(tid)}>{t.name}</button>
        <div className="th-line">
          <span className="th-rec">{t.w}–{t.l}</span>
          {games.length > 0 && <span>{ord(cr)} in the {t.conf === 'E' ? 'East' : 'West'}</span>}
          {games.length > 0 && <span className={`th-streak ${won(games[games.length - 1]) ? 'w' : 'l'}`}>{won(games[games.length - 1]) ? 'W' : 'L'}{n}</span>}
          {games.length > 0 && <span className="th-form">{games.slice(-10).map((g: any) => <i key={g.id} className={won(g) ? 'w' : 'l'} />)}</span>}
        </div>
      </div>
      {next && <div className="dash-next">
        <span className="dash-kicker">Next game · {dayLabel(lg, next.day, lg.phase === 'playoffs')}</span>
        <div className="dash-vs"><TLogo lg={lg} tid={opp} size={38} /><div><b>{next.home === tid ? 'vs' : '@'} <TL tid={opp} /></b><br /><span className="small-t">{oppRec}</span></div></div>
      </div>}
      <div className="dash-cards">
        {r && <Card k="Power" v={`#${r.powerRk}`} sub={r.net != null ? `net ${(r.net > 0 ? '+' : '') + r.net.toFixed(1)}` : `OVR ${Math.round(r.ovr)}`} />}
        {top && <Card k="Top scorer" v={per(top, 'pts').toFixed(1)} sub={top.name} />}
        <Card k="Injured" v={hurt.length} sub={hurt.length ? hurt.map((p: any) => p.name.split(' ').slice(-1)[0]).slice(0, 2).join(', ') : 'all healthy'} cls={hurt.length ? 'neg' : 'pos'} />
      </div>
    </div>
  );
}

/** The league's leaders: points, rebounds, assists, steals, blocks – one big card each. */
export function LeadersStrip({ lg, openPlayer }: any) {
  if (!(lg.phase === 'regular' || lg.phase === 'playoffs')) return null;
  const ps = (Object.values(lg.players) as any[]).filter(p => p.tid && p.cur?.gp >= Math.max(3, Math.min(20, Math.floor((lg.teams[p.tid]?.w + lg.teams[p.tid]?.l) * 0.6))));
  if (!ps.length) return null;
  const cats: [string, string][] = [['pts', 'Points'], ['reb', 'Rebounds'], ['ast', 'Assists'], ['stl', 'Steals'], ['blk', 'Blocks']];
  return (
    <div className="dash-leaders">
      {cats.map(([k, lbl]) => { const p = ps.slice().sort((a, b) => per(b, k) - per(a, k))[0]; if (!p) return null; const [c1] = colorsOf(p.tid, lg.teams[p.tid]?.abbr);
        return <button key={k} className="dash-lead" style={{ '--c1': c1 } as any} onClick={() => openPlayer(p.id)}>
          <span className="th-k">{lbl} leader</span>
          <span className="th-face"><PFace lg={lg} p={p} size={64} /></span>
          <b className="dash-lead-v">{per(p, k).toFixed(1)}</b>
          <span className="dash-lead-n">{p.name}</span>
          <span className="dim small-t">{lg.teams[p.tid].abbr} · {posLabel(p)}</span>
        </button>; })}
    </div>
  );
}
