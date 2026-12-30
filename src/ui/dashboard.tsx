// @ts-nocheck
// The front page's banner for the team you run (in its colours: record, place, form, the next game, the key numbers)
// and a strip with the league's leaders – big faces, the numbers that matter.
import { lastOf } from './names';
import { useMemo } from 'react';
import { Logo, PFace, TLogo, colorsOf } from './art';
import { PL, TL, nav } from './nav';
import { standings } from '../league/league';
import { teamRows } from './rankings';
import { dayLabel } from '../league/calendar';
import { shownOvr as ovrOf } from '../data';
import { posLabel } from './positions';
import { finishLabel } from '../league/records';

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
        <Card k="Injured" v={hurt.length} sub={hurt.length ? hurt.map((p: any) => lastOf(p.name)).slice(0, 2).join(', ') : 'all healthy'} cls={hurt.length ? 'neg' : 'pos'} />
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

/** A finished game's scoreboard: both teams in their colours, the score, the quarters and each side's best player. */
export function GameHero({ lg, g, openPlayer }: any) {
  const sides = [g.away, g.home];
  const [ca] = colorsOf(g.away.tid, lg.teams[g.away.tid]?.abbr), [ch] = colorsOf(g.home.tid, lg.teams[g.home.tid]?.abbr);
  const best = (b: any) => b.players.filter((x: any) => x.st.min > 0).sort((a: any, c: any) => (c.st.pts + 1.2 * (c.st.orb + c.st.drb) + 1.5 * c.st.ast) - (a.st.pts + 1.2 * (a.st.orb + a.st.drb) + 1.5 * a.st.ast))[0];
  const qn = (i: number) => (i < 4 ? `Q${i + 1}` : i === 4 ? 'OT' : `${i - 3}OT`);
  return (
    <div className="gh" style={{ '--ca': ca, '--ch': ch } as any}>
      <div className="gh-top">
        {sides.map((b: any, i: number) => { const t = lg.teams[b.tid]; const win = b.pts > sides[1 - i].pts;
          return <div key={b.tid} className={`gh-team ${i ? 'r' : ''} ${win ? 'win' : 'lose'}`}>
            <Logo t={t} size={64} />
            <div className="gh-tn"><TL tid={b.tid}>{t?.name ?? b.tid}</TL><span className="small-t">{i ? 'home' : 'away'}</span></div>
            <b className="gh-pts">{b.pts}</b>
          </div>; })}
      </div>
      <div className="gh-mid">
        <span className="gh-final">{g.po ? 'Playoffs · ' : ''}Final{g.ot ? (g.ot > 1 ? `/${g.ot}OT` : '/OT') : ''}</span>
        <table className="gh-q"><thead><tr><th></th>{g.home.q.map((_: any, i: number) => <th key={i}>{qn(i)}</th>)}</tr></thead>
          <tbody>{sides.map((b: any) => <tr key={b.tid}><td>{lg.teams[b.tid]?.abbr}</td>{b.q.map((q: number, i: number) => <td key={i}>{q}</td>)}</tr>)}</tbody></table>
      </div>
      <div className="gh-stars">
        {sides.map((b: any) => { const x = best(b); const p = x && lg.players[x.pid]; if (!x) return <div key={b.tid} />;
          return <button key={b.tid} className="gh-star" onClick={() => openPlayer(x.pid)}>{p && <PFace lg={lg} p={p} size={44} />}<span><span className="small-t">Top performer · {lg.teams[b.tid]?.abbr}</span><br /><b>{x.name}</b><br /><span className="small-t">{x.st.pts} pts · {x.st.orb + x.st.drb} reb · {x.st.ast} ast</span></span></button>; })}
      </div>
    </div>
  );
}

/** The champions' wall: one card per season of this league (newest first) – the champion in its colours, its record,
 *  the Finals opponent and the Finals MVP. */
export function ChampionsWall({ lg, openPlayer }: any) {
  const start = lg.start ?? lg.history?.[0]?.season;
  const hs = lg.history.filter((h: any) => h.season >= start && h.champion).slice().reverse();
  if (!hs.length) return null;
  const count: Record<string, number> = {};
  for (const h of hs) count[h.champion] = (count[h.champion] ?? 0) + 1;
  const most = Object.entries(count).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return (
    <div className="panel">
      <h2>Champions</h2>
      {most.length > 0 && <p className="dim">Most titles in this league: {most.map(([t, n], i) => <span key={t}>{i ? ' · ' : ''}<TL tid={t} /> {n}</span>)}</p>}
      <div className="cw">{hs.map((h: any) => { const t = lg.teams[h.champion]; const [c1, c2] = colorsOf(h.champion, t?.abbr); const st = h.standings?.find((x: any) => x.tid === h.champion); const mvp = h.fmvp && lg.players[h.fmvp];
        return <div key={h.season} className="cw-card" style={{ '--c1': c1, '--c2': c2 } as any}>
          <span className="cw-yr">{h.season - 1}–{String(h.season).slice(2)}</span>
          {t && <Logo t={t} size={56} />}
          <b className="cw-tn"><TL tid={h.champion}>{st?.name ?? t?.name ?? h.champion}</TL></b>
          <span className="small-t">{st ? `${st.w}–${st.l}` : ''}{h.runnerUp ? <> · beat <TL tid={h.runnerUp} abbr /></> : null}</span>
          {mvp && <button className="cw-mvp" onClick={() => openPlayer(mvp.id)}><PFace lg={lg} p={mvp} size={26} /><span className="small-t">FMVP <b>{mvp.name}</b></span></button>}
        </div>; })}
      </div>
    </div>
  );
}

/** The season is over: the champion in its colours, the Finals, its best players, the award winners and how your
 *  own season went. */
export function SeasonOverHero({ lg, s, openPlayer, openTeam }: any) {
  if (!s?.champion) return null;
  const t = lg.teams[s.champion]; const [c1, c2] = colorsOf(s.champion, t?.abbr);
  const st = s.standings?.find((x: any) => x.tid === s.champion);
  const fin = s.bracket?.series?.find((x: any) => x.conf === 'F' && x.winner) ?? s.bracket?.series?.filter((x: any) => x.winner).sort((a: any, b: any) => b.round - a.round)[0];
  const fm = s.fmvp && lg.players[s.fmvp];
  const titles = lg.history.filter((h: any) => h.champion === s.champion && h.season >= (lg.start ?? 0)).length;
  const core = (Object.values(lg.players) as any[]).filter(p => p.career.some((c: any) => c.s === s.season && c.tid === s.champion && !c.po && c.gp >= 20))
    .map(p => ({ p, c: p.career.find((c: any) => c.s === s.season && c.tid === s.champion && !c.po) })).sort((a, b) => b.c.pts / b.c.gp - a.c.pts / a.c.gp).slice(0, 5);
  const a = s.awards ?? {};
  const aw: [string, string, string][] = [['mvp', 'MVP', '🏆'], ['dpoy', 'DPOY', '🛡️'], ['roy', 'ROY', '🌟'], ['smoy', '6MOY', '⚡'], ['mip', 'MIP', '📈']];
  const me = lg.userTid && s.standings?.find((x: any) => x.tid === lg.userTid);
  const myPo = lg.userTid ? (s.po?.[lg.userTid] ?? 0) : 0;
  const R = s.poRounds ?? 4;
  const myFinish = !me ? null : s.champion === lg.userTid ? 'Champions!' : s.po?.[lg.userTid] != null ? finishLabel(s.po[lg.userTid], R) : '';
  return (
    <>
      <div className="so-hero" style={{ '--c1': c1, '--c2': c2 } as any}>
        <div className="so-confetti" aria-hidden="true">{'✦ ✧ ✦ ✧ ✦ ✧ ✦ ✧ ✦ ✧ ✦ ✧'}</div>
        <button className="so-logo" onClick={() => openTeam(s.champion)}>{t && <Logo t={t} size={110} />}</button>
        <div className="so-main">
          <span className="dash-kicker">🏆 {s.season - 1}–{String(s.season).slice(2)} champions</span>
          <button className="so-name" onClick={() => openTeam(s.champion)}>{st?.name ?? t?.name}</button>
          <span className="so-sub">{st ? `${st.w}–${st.l}` : ''}{fin ? ` · beat ${lg.teams[fin.winner === fin.hi ? fin.lo : fin.hi]?.name ?? ''} ${Math.max(fin.hw, fin.lw)}–${Math.min(fin.hw, fin.lw)} in the Finals` : ''}{titles > 1 ? ` · title No. ${titles}` : ''}</span>
          <div className="so-core">{core.map(({ p, c }: any) => <button key={p.id} className="so-pl" onClick={() => openPlayer(p.id)}><PFace lg={lg} p={p} size={40} /><span>{lastOf(p.name)}<br /><i>{(c.pts / c.gp).toFixed(1)} ppg</i></span></button>)}</div>
        </div>
        {fm && <button className="so-fmvp" onClick={() => openPlayer(fm.id)}><span className="dash-kicker">Finals MVP</span><PFace lg={lg} p={fm} size={76} /><b>{fm.name}</b></button>}
      </div>
      <div className="so-row">
        {me && <div className={`so-mine ${s.champion === lg.userTid ? 'champ' : ''}`}><span className="dash-kicker">Your season</span><TLogo lg={lg} tid={lg.userTid} size={40} /><b>{me.w}–{me.l}</b><span>{myFinish}</span></div>}
        {aw.map(([k, n, ic]) => { const p = a[k] && lg.players[a[k]]; return p ? <button key={k} className="so-aw" onClick={() => openPlayer(p.id)}><span className="dash-kicker">{ic} {n}</span><PFace lg={lg} p={p} size={46} /><b>{p.name}</b></button> : null; })}
      </div>
    </>
  );
}
