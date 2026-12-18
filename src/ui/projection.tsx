// @ts-nocheck
// The scouts' projection of a prospect: the skills he may grow into (with a chance) and the real players he resembles.
import { projectedSkills, comps } from '../league/projection';
import { nav } from './nav';

const CompName = ({ c }: any) => {
  const lg = nav.lg; const inLg = lg && Object.keys(lg.players).find((id: string) => id.split('~')[0] === c.id);
  const lbl = `${c.n} (${c.s - 1}–${String(c.s).slice(2)})`;
  return inLg ? <button type="button" className="link" onClick={e => { e.stopPropagation(); nav.player(inLg); }}>{lbl}</button> : <span>{lbl}</span>;
};

/** Compact: the likely skills as icons (≥ 50 %) and the closest comp – for prospect tables. */
export function ProjCell({ p, S }: any) {
  const sk = projectedSkills(p, S).filter(s => s.chance >= 0.5);
  const c = comps(p, S, 1)[0];
  return <span className="proj-cell">{sk.map(s => <span key={s.k} className="skill" title={`${s.name} – ${Math.round(s.chance * 100)}% chance he becomes one`}><span className="ic">{s.icon}</span></span>)}{c ? <span className="dim small-t" title={`Resembles ${c.n} at his best (${c.s - 1}–${String(c.s).slice(2)})`}> ~{c.n}</span> : null}</span>;
}
export const projCol = (pOf: (r: any) => any, S: number) => ({ key: 'proj', label: 'Projects as', left: true, title: 'Skills the scouts see him growing into (50%+ chance) and the real player he resembles at his projected peak', get: (r: any) => projectedSkills(pOf(r), S).filter(s => s.chance >= 0.5).length, fmt: (_: any, r: any) => <ProjCell p={pOf(r)} S={S} /> });

/** Full: for the player card of a prospect or a young player. */
export function ProjectionBox({ p, S }: any) {
  const sk = projectedSkills(p, S), cs = comps(p, S, 3);
  if (!sk.length && !cs.length) return null;
  return (
    <div className="proj-box">
      <h3>Scouts' projection</h3>
      {sk.length > 0 && <p><span className="dim">Could become: </span><span className="skills lab">{sk.map(s => <span key={s.k} className={`skill ${s.chance >= 0.75 ? 'gold' : ''}`} title={s.why}><span className="ic">{s.icon}</span><span className="nm">{s.name}</span><span className="dim"> {Math.round(s.chance * 100)}%</span></span>)}</span></p>}
      {cs.length > 0 && <p><span className="dim">At his peak he could look like: </span>{cs.map((c, i) => <span key={c.id}>{i ? ', ' : ''}<CompName c={c} /></span>)}</p>}
      <p className="note">From the potential the scouts see (an estimate – they can be wrong) and today's ratings. Comps: real players at their best season.</p>
    </div>
  );
}
