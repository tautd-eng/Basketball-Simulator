// The staff window (offseason step 2): coaching jobs are filled. The teams that let their head coach go hire from
// the men out of work – the best jobs first, and the best coaches choose. The user is his own team's head coach and
// picks the tactics; what he can hire is a game-prep coordinator, who scouts the opponents, draws up the plan for
// each game and drills the tactics (how fast the team learns them).
import { useState } from 'react';
import { TL } from './nav';
import { guardMove } from './guard';
import { offRetire } from '../league/offseason';
import { coachOf, asstOf, coachStars, wants, appeal, staffOpen, hireAsst, StaffWin } from '../league/coach';
import { isHuman } from '../league/humans';

const toTop = () => { try { window.scrollTo({ top: 0 }); } catch { /* */ } };
export const Stars = ({ q }: { q: number }) => <span className="coach-stars" title="Game preparation">{'★'.repeat(coachStars(q))}<span className="dim">{'☆'.repeat(5 - coachStars(q))}</span></span>;
const pct = (x: number) => Math.round(x * 82);

export function StaffView({ lg, onChange, readOnly }: any) {
  const [msg, setMsg] = useState<string | null>(null);
  const w = lg.staff as StaffWin | undefined;
  const tid = lg.userTid as string | null;
  const open = staffOpen(lg) && !readOnly && tid && isHuman(lg, tid);
  const me = tid ? asstOf(lg, tid) : null;
  const ap = tid ? appeal(lg, tid) : 0;
  const coaches = Object.values(lg.teams).filter((t: any) => t.active && !isHuman(lg, t.tid)).map((t: any) => ({ t, c: coachOf(lg, t.tid)! })).sort((a: any, b: any) => b.c.q - a.c.q);
  return (
    <div className="col">
      {w && w.y === lg.season && <div className="panel">
        <h3>Coaching changes</h3>
        {!w.fired.length ? <p className="note">No team let its head coach go this summer.</p>
          : <ul className="plain">{w.fired.map(f => { const h = w.hired.find(x => x.tid === f.tid && !x.asst); return <li key={f.tid}><TL tid={f.tid} /> fired <b>{f.name}</b>{h ? <> → hired <b>{h.name}</b> <Stars q={h.q} /></> : <span className="dim"> – looking for a coach</span>}</li>; })}</ul>}
      </div>}
      {tid && me && <div className="panel">
        <h3>Your game-prep coordinator</h3>
        <p><b>{me.name}</b> <Stars q={me.q} /> <span className="dim">· with you since {me.from - 1}–{String(me.from).slice(2)}</span></p>
        <p className="note">You are the head coach – you pick the tactics. The coordinator scouts each opponent and draws up the game plan (a small edge on the shots at both ends, larger in the playoffs) and drills your tactics (how fast the team learns them).</p>
        {open && w && <>
          <h4>Available</h4>
          {msg && <p className="note good">{msg}</p>}
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th className="left">Coach</th><th className="left">Game prep</th><th className="left">Wants</th><th></th></tr></thead>
            <tbody>{w.pool.slice(0, 14).map(c => {
              const need = wants(c, true), ok = ap >= need;
              return <tr key={c.name}><td className="left">{c.name}</td><td className="left"><Stars q={c.q} /></td>
                <td className="left dim">{need <= 0 ? 'any job' : `a team that won ${pct(need)}+ (82 games)`}</td>
                <td>{ok ? (c.q > me.q ? <button className="small primary" onClick={() => { const r = hireAsst(lg, tid, c.name); setMsg(r.msg); onChange?.(); }}>Hire</button> : <span className="dim">no better</span>) : <span className="dim" title={`Your team won ${Math.round(ap * 100)}% of its games last season`}>not interested</span>}</td></tr>;
            })}</tbody>
          </table></div>
          <p className="note">The best coaches pick their jobs: they want a team that wins. Whoever you let go goes back on the market.</p>
        </>}
      </div>}
      <div className="panel">
        <h3>Head coaches around the league</h3>
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th className="left">Team</th><th className="left">Coach</th><th className="left">Game prep</th><th>Since</th></tr></thead>
          <tbody>{coaches.map(({ t, c }: any) => <tr key={t.tid}><td className="left"><TL tid={t.tid} abbr /></td><td className="left">{c.name}</td><td className="left"><Stars q={c.q} /></td><td>{c.from - 1}–{String(c.from).slice(2)}</td></tr>)}</tbody>
        </table></div>
      </div>
    </div>
  );
}

export function StaffStep({ lg, onChange }: any) {
  return (
    <div className="col">
      <div className="panel accent step-head">
        <div className="team-head">
          <h2>Coaching staff · summer {lg.season}</h2>
          <button className="primary host-only" onClick={() => guardMove(lg, () => { offRetire(lg); onChange(); toTop(); })}>Continue to retirements →</button>
        </div>
        <p className="note">The staff window: teams fill their coaching jobs. Coaches only prepare the games – how well they read their roster for tactics, how fast they teach them, the game plan and the late-game calls. Some are much better at it than others.</p>
      </div>
      <StaffView lg={lg} onChange={onChange} />
    </div>
  );
}
