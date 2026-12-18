// The staff window (offseason step 2): coaching jobs are filled. The teams that let their head coach go hire from
// the men out of work – the best jobs first, and the best coaches choose. The user is his own team's coach.
// Also the coach card: who he is and his CV (every season as a head coach in this league).
import { useState } from 'react';
import { TL, nav } from './nav';
import { guardMove } from './guard';
import { offRetire } from '../league/offseason';
import { coachOf, coachById, coachTeam, coachStars, StaffWin } from '../league/coach';
import { isHuman } from '../league/humans';

const toTop = () => { try { window.scrollTo({ top: 0 }); } catch { /* */ } };
const sl = (s: number) => `${s - 1}–${String(s).slice(2)}`;
export const Stars = ({ q }: { q: number }) => <span className="coach-stars" title="How well he reads his roster when he picks the tactics">{'★'.repeat(coachStars(q))}<span className="dim">{'☆'.repeat(5 - coachStars(q))}</span></span>;

/** A coach's name that opens his card. */
export function CL({ id, children }: { id: string; children?: any }) {
  const c = coachById(nav.lg, id);
  return <button type="button" className="link" onClick={e => { e.stopPropagation(); (nav as any).coach?.(id); }}>{children ?? c?.name ?? '–'}</button>;
}

/** The coach card (one at a time, over the page). Rendered once by the app. */
export function CoachHost({ lg, openTeam }: any) {
  const [id, setId] = useState<string | null>(null);
  (nav as any).coach = (x: string) => setId(x);
  if (!id) return null;
  const c = coachById(lg, id); if (!c) return null;
  const close = () => setId(null);
  const now = coachTeam(lg, id);
  const rows = [...c.cv].reverse();
  const W = c.cv.reduce((a, r) => a + r.w, 0), L = c.cv.reduce((a, r) => a + r.l, 0);
  const poYears = c.cv.filter(r => r.po).length, titles = c.cv.filter(r => r.po === 'Won the title').length;
  // his stops: consecutive seasons with one team
  const stops: { tid: string; a: number; b: number; w: number; l: number; out?: string }[] = [];
  for (const r of c.cv) { const st = stops[stops.length - 1]; if (st && st.tid === r.tid && st.b === r.s - 1) { st.b = r.s; st.w += r.w; st.l += r.l; st.out = r.out; } else stops.push({ tid: r.tid, a: r.s, b: r.s, w: r.w, l: r.l, out: r.out }); }
  return (
    <div className="overlay" onClick={close}>
      <aside className="drawer" role="dialog" aria-label={c.name} onClick={e => e.stopPropagation()}>
        <button className="close ghost" onClick={close} aria-label="Close">✕</button>
        <h2>{c.name}</h2>
        <p className="dim">Head coach · age {lg.season - c.born} · {now ? <>coach of <button className="link" onClick={() => { close(); openTeam?.(now); }}>{lg.teams[now].name}</button> since {sl(c.from)}</> : 'out of work'}</p>
        <p>Reading a roster: <Stars q={c.q} /></p>
        <p className="note">A coach matters in one thing here: how well he reads his players when he picks the tactics. A good one finds what suits them; a poor one sometimes picks the wrong emphasis and sticks with it all season.</p>
        <h3>CV</h3>
        <p className="dim">Before this league: {c.bg}.</p>
        {!c.cv.length ? <p className="note">No full season as a head coach yet{now ? ' – his first one is under way' : ''}.</p> : <>
          <p><b>{W}–{L}</b> <span className="dim">({(W / Math.max(1, W + L)).toFixed(3).replace(/^0/, '')}) · {c.cv.length} season{c.cv.length > 1 ? 's' : ''} · playoffs {poYears}×{titles ? ` · ${titles} title${titles > 1 ? 's' : ''}` : ''}</span></p>
          <h4>Jobs</h4>
          <ul className="plain">{stops.map((st, i) => <li key={i}><TL tid={st.tid} /> <span className="dim">{sl(st.a)}{st.b > st.a ? ` – ${sl(st.b)}` : ''} · {st.w}–{st.l}{st.out === 'fired' ? ' · fired' : ''}</span></li>)}</ul>
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th className="left">Season</th><th className="left">Team</th><th>W–L</th><th>Pct</th><th className="left">Playoffs</th></tr></thead>
            <tbody>{rows.map(r => <tr key={r.s + r.tid}><td className="left">{sl(r.s)}</td><td className="left"><TL tid={r.tid} abbr /></td><td>{r.w}–{r.l}</td><td>{(r.w / Math.max(1, r.w + r.l)).toFixed(3).replace(/^0/, '')}</td><td className="left">{r.po ?? <span className="dim">–</span>}{r.out === 'fired' ? <span className="chip tiny neg-chip">fired</span> : null}</td></tr>)}</tbody>
          </table></div>
        </>}
      </aside>
    </div>
  );
}

export function StaffView({ lg }: any) {
  const w = lg.staff as StaffWin | undefined;
  const old = w && w.pool.length && typeof (w.pool as any)[0] === 'object';
  const coaches = Object.values(lg.teams).filter((t: any) => t.active && !isHuman(lg, t.tid)).map((t: any) => ({ t, c: coachOf(lg, t.tid) })).sort((a: any, b: any) => (b.c?.q ?? -1) - (a.c?.q ?? -1));
  const pool = w && !old && !w.done ? w.pool.map(id => coachById(lg, id)).filter(Boolean) : [];
  return (
    <div className="col">
      {w && w.y === lg.season && !old && <div className="panel">
        <h3>Coaching changes</h3>
        {!w.fired.length ? <p className="note">No team let its head coach go this summer.</p>
          : <ul className="plain">{w.fired.map(f => { const h = w.hired.find(x => x.tid === f.tid); const hc = h && coachById(lg, h.id); return <li key={f.tid}><TL tid={f.tid} /> fired <CL id={f.id} />{hc ? <> → hired <CL id={hc.id} /> <Stars q={hc.q} /></> : <span className="dim"> – looking for a coach</span>}</li>; })}</ul>}
        {pool.length > 0 && <><h4>Looking for a job</h4><p>{pool.map((c: any, i: number) => <span key={c.id}>{i ? ' · ' : ''}<CL id={c.id} /> <Stars q={c.q} /></span>)}</p></>}
      </div>}
      <div className="panel">
        <h3>Head coaches around the league</h3>
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th className="left">Team</th><th className="left">Coach</th><th className="left">Reads a roster</th><th>Since</th><th>Record</th></tr></thead>
          <tbody>{coaches.map(({ t, c }: any) => { const W = c ? c.cv.reduce((a: number, r: any) => a + r.w, 0) : 0, L = c ? c.cv.reduce((a: number, r: any) => a + r.l, 0) : 0; return <tr key={t.tid}><td className="left"><TL tid={t.tid} abbr /></td><td className="left">{c ? <CL id={c.id} /> : <span className="dim">open</span>}</td><td className="left">{c ? <Stars q={c.q} /> : null}</td><td>{c ? sl(c.from) : ''}</td><td className="dim">{W + L ? `${W}–${L}` : '–'}</td></tr>; })}</tbody>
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
        <p className="note">The staff window: teams that let their head coach go hire a new one. A coach only matters in how he reads his roster when he picks the tactics – a good one finds what suits his players, a poor one sometimes picks the wrong emphasis. You are your team's coach. Click a coach for his CV.</p>
      </div>
      <StaffView lg={lg} />
    </div>
  );
}
