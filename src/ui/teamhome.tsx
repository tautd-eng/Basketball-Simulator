// @ts-nocheck
// The team's front page: a banner in the team's colours with the emblem, the record and where it stands, the key
// facts as cards, the starting five with big faces and the bench, recent form, this season's leaders and the
// franchise's story (record, titles, the last seasons as bars).
import { lastOf } from './names';
import { useMemo } from 'react';
import { Logo, PFace, colorsOf } from './art';
import { PL, TL } from './nav';
import { shownOvr as ovrOf } from '../data';
import { posLabel } from './positions';
import { ageIn } from '../players';
import { startingFive } from './preview';
import { teamRows } from './rankings';
import { standings } from '../league/league';
import { payroll } from '../ai/value';
import { finishLabel } from '../league/records';
import { coachOf, coachStars } from '../league/coach';
import { CL } from './staff';
import { isHuman } from '../league/humans';
import { lockerRoom } from '../league/morale';
import { injName } from '../league/injuries';
import { Skills } from './skills';
import { legends } from '../league/legends';

const sl = (s: number) => `${s - 1}–${String(s).slice(2)}`;
const per = (p: any, k: string) => (p.cur.gp ? (k === 'reb' ? p.cur.orb + p.cur.drb : p.cur[k]) / p.cur.gp : 0);
const ord = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
const pctS = (w: number, l: number) => (w / Math.max(1, w + l)).toFixed(3).replace(/^0/, '');

function Card({ k, v, sub, cls }: any) {
  return <div className={`th-card ${cls ?? ''}`}><span className="th-k">{k}</span><b className="th-v">{v}</b>{sub ? <span className="th-sub">{sub}</span> : null}</div>;
}

export function TeamHero({ lg, t, teams, setTid, strat, chem, chemAvg }: any) {
  const [c1, c2] = colorsOf(t.tid, t.abbr);
  const inSeason = lg.phase === 'regular' || lg.phase === 'playoffs';
  const conf = standings(lg, t.conf); const cr = conf.findIndex((x: any) => x.tid === t.tid) + 1;
  const games = (lg.schedule ?? []).filter((g: any) => g.done && (g.home === t.tid || g.away === t.tid));
  const won = (g: any) => (g.home === t.tid ? g.hs > g.as : g.as > g.hs);
  const last10 = games.slice(-10);
  let streak = 0; for (let i = games.length - 1; i >= 0; i--) { if (i < games.length - 1 && won(games[i]) !== won(games[games.length - 1])) break; streak++; }
  const sw = games.length ? (won(games[games.length - 1]) ? 'W' : 'L') + streak : '';
  const titles = lg.history.filter((s: any) => s.champion === t.tid).map((s: any) => s.season);
  const coach = !isHuman(lg, t.tid) ? coachOf(lg, t.tid) : null;
  return (
    <div className="th-hero" style={{ '--c1': c1, '--c2': c2 } as any}>
      <div className="th-logo"><Logo t={t} size={104} /></div>
      <div className="th-main">
        <div className="th-namerow">
          <h2 className="sr-only">{t.name}</h2>
          <select className="th-pick tr-sel" aria-label="Switch team" title="Switch team" value={t.tid} onChange={e => setTid(e.target.value)}>
            {teams.map((x: any) => <option key={x.tid} value={x.tid}>{x.name}</option>)}
          </select>
        </div>
        <div className="th-line">
          <span className="th-rec">{t.w}–{t.l}</span>
          {(t.w + t.l) > 0 && <span>{ord(cr)} in the {t.conf === 'E' ? 'East' : t.conf === 'W' ? 'West' : 'conference'}</span>}
          {sw && <span className={`th-streak ${sw[0] === 'W' ? 'w' : 'l'}`}>{sw}</span>}
          {titles.length > 0 && <span title={titles.map(sl).join(', ')}>{'🏆'.repeat(Math.min(titles.length, 6))}{titles.length > 6 ? ` ×${titles.length}` : ''}</span>}
        </div>
        <div className="th-tags">
          <span>{strat}</span>
          <span>{isHuman(lg, t.tid) ? <>Coach: <b>you</b></> : coach ? <>Coach: <CL id={coach.id} /> <span className="coach-stars">{'★'.repeat(coachStars(coach.q))}</span></> : 'Coach: open'}</span>
          {inSeason && last10.length > 0 && <span className="th-form" title="Last 10 games, oldest first">{last10.map((g: any) => <i key={g.id} className={won(g) ? 'w' : 'l'} />)}</span>}
        </div>
      </div>
    </div>
  );
}

export function TeamHome({ lg, t, openPlayer, chem, chemAvg }: any) {
  const S = lg.season;
  const { rows } = useMemo(() => teamRows(lg), [lg, lg.day, lg.phase, lg.season, t.tid]);
  const r = rows.find((x: any) => x.t.tid === t.tid);
  const five = startingFive(lg, t.tid);
  const fiveIds = new Set(five.map((p: any) => p.id));
  const roster = t.roster.map((pid: string) => lg.players[pid]).filter(Boolean).sort((a: any, b: any) => ovrOf(b.z, b.id) - ovrOf(a.z, a.id));
  const bench = roster.filter((p: any) => !fiveIds.has(p.id));
  const hurt = roster.filter((p: any) => p.injury > 0);
  const pay = payroll(lg, t.tid);
  const lr = lockerRoom(lg, t.tid);
  const lead = (k: string, lbl: string) => { const q = roster.filter((p: any) => p.cur.gp >= 5).sort((a: any, b: any) => per(b, k) - per(a, k))[0]; return q ? <div className="th-lead" key={k}><PFace lg={lg} p={q} size={34} /><span><span className="th-k">{lbl}</span><br /><PL pid={q.id} /> <b>{per(q, k).toFixed(1)}</b></span></div> : null; };
  // franchise
  const seasons = lg.history.map((h: any) => ({ h, st: h.standings.find((x: any) => x.tid === t.tid) })).filter((x: any) => x.st);
  const W = seasons.reduce((a: number, x: any) => a + x.st.w, 0), L = seasons.reduce((a: number, x: any) => a + x.st.l, 0);
  const poApps = seasons.filter((x: any) => (x.h.po?.[t.tid] ?? 0) > 0).length;
  const titles = seasons.filter((x: any) => x.h.champion === t.tid).length;
  const finals = seasons.filter((x: any) => x.h.champion === t.tid || x.h.runnerUp === t.tid).length;
  const bestS = [...seasons].sort((a: any, b: any) => b.st.w / (b.st.w + b.st.l) - a.st.w / (a.st.w + a.st.l))[0];
  const recent = seasons.slice(-12);
  const [c1] = colorsOf(t.tid, t.abbr);
  return (
    <div className="th-home" style={{ '--c1': c1 } as any}>
      <div className="th-cards">
        {r && <Card k="Power rank" v={`#${r.powerRk}`} sub={`of ${rows.length}`} />}
        {r && <Card k="Team OVR" v={Math.round(r.ovr)} sub={`#${r.ovrRk} in the league`} />}
        {r?.net != null && <Card k="Net rating" v={(r.net > 0 ? '+' : '') + r.net.toFixed(1)} sub={`Off ${r.ortg.toFixed(1)} (#${r.ortgRk}) · Def ${r.drtg.toFixed(1)} (#${r.drtgRk})`} cls={r.net > 0 ? 'pos' : 'neg'} />}
        <Card k="Payroll" v={`${Math.round(pay * 100)}%`} sub="of the salary cap" />
        <Card k="Chemistry" v={`${Math.round(chem * 100)}%`} sub={`league avg ${Math.round(chemAvg * 100)}%`} cls={chem >= chemAvg + 0.1 ? 'pos' : chem <= chemAvg - 0.1 ? 'neg' : ''} />
        <Card k="Locker room" v={lr.label} sub={lr.leaders.length ? `leader: ${lastOf(lr.leaders[0].name)}` : 'no clear leader'} cls={lr.mood >= 0.45 ? 'pos' : lr.mood < -0.05 ? 'neg' : ''} />
        {r && <Card k="Average age" v={r.age.toFixed(1)} sub="rotation, by quality" />}
      </div>

      <h3 className="th-h">Starting five</h3>
      <div className="th-five">
        {five.map((p: any) => (
          <button key={p.id} className="th-pl" onClick={() => openPlayer(p.id)} style={{ '--c1': c1 } as any}>
            <span className="th-face"><PFace lg={lg} p={p} size={84} /></span>
            <span className="th-ovr">{ovrOf(p.z, p.id)}</span>
            <b className="th-name">{p.name}</b>
            <span className="dim">{posLabel(p)} · {ageIn(p, S)} yrs</span>
            <Skills p={p} season={S} max={4} size="block" />
            <span className="th-stat">{p.cur.gp ? <>{per(p, 'pts').toFixed(1)} <i>pts</i> {per(p, 'reb').toFixed(1)} <i>reb</i> {per(p, 'ast').toFixed(1)} <i>ast</i></> : <i>no games yet</i>}</span>
          </button>
        ))}
      </div>
      <h3 className="th-h">Bench</h3>
      <div className="th-bench">
        {bench.map((p: any) => (
          <button key={p.id} className={`th-bp ${p.injury > 0 ? 'hurt' : ''}`} onClick={() => openPlayer(p.id)} title={p.injury > 0 ? `Injured${p.inj ? ': ' + injName(p.inj.k) : ''}` : ''}>
            <PFace lg={lg} p={p} size={44} />
            <span><b>{p.name}</b> <Skills p={p} season={S} max={3} /><br /><span className="dim small-t">{posLabel(p)} · OVR {ovrOf(p.z, p.id)}{p.cur.gp ? ` · ${per(p, 'pts').toFixed(1)} pts` : ''}{p.injury > 0 ? ' · out' : ''}</span></span>
          </button>
        ))}
      </div>
      {hurt.length > 0 && <p className="note">Injured: {hurt.map((p: any, i: number) => <span key={p.id}>{i ? ', ' : ''}<PL pid={p.id} /> <span className="dim">({p.inj ? injName(p.inj.k) : 'injury'}, ~{p.injury} games)</span></span>)}</p>}

      <div className="th-cols">
        <div className="th-box">
          <h3 className="th-h">Team leaders · {sl(S)}</h3>
          {roster.some((p: any) => p.cur.gp >= 5) ? <div className="th-leads">{lead('pts', 'Points')}{lead('reb', 'Rebounds')}{lead('ast', 'Assists')}{lead('stl', 'Steals')}{lead('blk', 'Blocks')}</div> : <p className="note">The season's leaders show after a few games.</p>}
        </div>
        <div className="th-box">
          <h3 className="th-h">Franchise</h3>
          {!seasons.length ? <p className="note">The franchise story fills in after the first season.</p> : <>
            <div className="th-fr">
              <Card k="All-time" v={`${W}–${L}`} sub={pctS(W, L)} />
              <Card k="Titles" v={titles ? `🏆 ${titles}` : '0'} sub={`Finals ${finals}`} />
              <Card k="Playoffs" v={`${poApps}/${seasons.length}`} sub="seasons" />
              {bestS && <Card k="Best season" v={`${bestS.st.w}–${bestS.st.l}`} sub={sl(bestS.h.season)} />}
            </div>
            <div className="th-bars" aria-label="Recent seasons">
              {recent.map(({ h, st }: any) => { const p = st.w / Math.max(1, st.w + st.l); const po = h.po?.[t.tid] ?? 0; return (
                <div key={h.season} className="th-bar" title={`${sl(h.season)}: ${st.w}–${st.l}${h.po ? ' · ' + finishLabel(po, h.poRounds) : ''}`}>
                  <span className="th-wl">{st.w}</span>
                  <span className={`th-fill ${h.champion === t.tid ? 'champ' : po > 0 ? 'po' : ''}`} style={{ height: `${Math.max(4, p * 100)}%` }} />
                  <span className="th-yr">{String(h.season).slice(2)}</span>
                </div>); })}
            </div>
            <p className="note">Win share of the last seasons · gold: title, team colour: playoffs.</p>
          </>}
        </div>
      </div>
      <Legacy lg={lg} t={t} />
    </div>
  );
}

/** Titles (with the Finals MVP where this league crowned one) and the franchise's all-time greats. */
function Legacy({ lg, t }: any) {
  const { list, champ } = useMemo(() => legends(lg, t.tid), [lg, t.tid, lg.season, lg.history.length, lg.day]);
  const f1 = (x: number) => x.toFixed(1);
  return (
    <div className="th-cols">
      <div className="th-box">
        <h3 className="th-h">Titles {champ.length ? `· ${champ.length}` : ''}</h3>
        {!champ.length ? <p className="note">No championship in this league yet.</p> : <div className="th-titles">{champ.map(y => {
          const h = lg.history.find((x: any) => x.season === y); const st = h?.standings?.find((x: any) => x.tid === t.tid);
          return <div key={y} className="th-title">
            <span className="th-trophy">🏆</span><b>{sl(y)}</b>
            <span className="dim small-t">{st ? `${st.w}–${st.l}` : ''}{h?.fmvp && lg.players[h.fmvp] ? <> · FMVP <PL pid={h.fmvp} /></> : null}</span>
          </div>; })}</div>}
      </div>
      <div className="th-box">
        <h3 className="th-h">All-time greats</h3>
        {!list.length ? <p className="note">The greats appear once players have 50 games here.</p> : <ol className="th-legends">{list.map((r, i) => {
          const p = lg.players[r.pid] ?? null; const ys = [...r.ss].sort((a, b) => a - b);
          return <li key={r.pid}>
            <span className="th-rank">{i + 1}</span>
            {p ? <PFace lg={lg} p={p} size={34} /> : <span className="th-ini">{r.name.split(' ').map((x: string) => x[0]).join('').slice(0, 2)}</span>}
            <span className="th-lg-main">{p ? <PL pid={p.id}>{r.name}</PL> : <b>{r.name}</b>}{r.titles ? <span className="dim"> {'🏆'.repeat(Math.min(r.titles, 5))}</span> : null}<br />
              <span className="dim small-t">{ys[0] - 1}–{String(ys[ys.length - 1]).slice(2)} · {ys.length} season{ys.length > 1 ? 's' : ''} · {r.gp} GP · {f1(r.pts / r.gp)} pts {f1(r.reb / r.gp)} reb {f1(r.ast / r.gp)} ast</span></span>
          </li>; })}</ol>}
        <p className="note">Seasons in this league only. Ranked by what they gave this team (points, rebounds, assists over their games here; titles count extra). Anyone who makes the top ten is kept in the team's records.</p>
      </div>
    </div>
  );
}
