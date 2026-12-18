// The staff window (offseason step 2): coaching jobs are filled. The teams that let their head coach go hire from
// the men out of work – the best jobs first, and the best coaches choose. The user is his own team's coach.
import { TL } from './nav';
import { guardMove } from './guard';
import { offRetire } from '../league/offseason';
import { coachOf, coachStars, StaffWin } from '../league/coach';
import { isHuman } from '../league/humans';

const toTop = () => { try { window.scrollTo({ top: 0 }); } catch { /* */ } };
export const Stars = ({ q }: { q: number }) => <span className="coach-stars" title="Game preparation">{'★'.repeat(coachStars(q))}<span className="dim">{'☆'.repeat(5 - coachStars(q))}</span></span>;

export function StaffView({ lg }: any) {
  const w = lg.staff as StaffWin | undefined;
  const coaches = Object.values(lg.teams).filter((t: any) => t.active && !isHuman(lg, t.tid)).map((t: any) => ({ t, c: coachOf(lg, t.tid)! })).sort((a: any, b: any) => b.c.q - a.c.q);
  return (
    <div className="col">
      {w && w.y === lg.season && <div className="panel">
        <h3>Coaching changes</h3>
        {!w.fired.length ? <p className="note">No team let its head coach go this summer.</p>
          : <ul className="plain">{w.fired.map(f => { const h = w.hired.find(x => x.tid === f.tid && !x.asst); return <li key={f.tid}><TL tid={f.tid} /> fired <b>{f.name}</b>{h ? <> → hired <b>{h.name}</b> <Stars q={h.q} /></> : <span className="dim"> – looking for a coach</span>}</li>; })}</ul>}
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
        <p className="note">The staff window: teams that let their head coach go hire a new one. A coach only matters in how he reads his roster when he picks the tactics – a good one finds what suits his players, a poor one sometimes picks the wrong emphasis. You are your team's coach.</p>
      </div>
      <StaffView lg={lg} />
    </div>
  );
}
