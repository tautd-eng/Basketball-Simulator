// @ts-nocheck
// Draft night grades and, years later, the redraft. A pick is judged against the scouts' consensus: taking a man
// the consensus had much higher is a steal, much lower a reach; a team's grade weighs its picks by the value of the
// slots (an early pick counts far more). The redraft orders a class by what the careers turned out to be.
import { TL, PL } from './nav';

const slotV = (n: number) => 100 * Math.exp(-(Math.min(n, 61) - 1) / 12);
export const consOf = (x: any) => (x.realPick > 0 ? x.realPick : 61);
/** Steal / reach for one pick (null: about where he was expected). */
export function pickTag(x: any): { t: 'steal' | 'reach'; d: number } | null {
  const c = consOf(x), m = Math.max(4, x.pick * 0.35);
  if (c <= x.pick - m) return { t: 'steal', d: x.pick - c };
  if (c >= x.pick + m) return { t: 'reach', d: c - x.pick };
  return null;
}
const GR: [number, string][] = [[0.35, 'A+'], [0.2, 'A'], [0.1, 'A-'], [0.03, 'B+'], [-0.03, 'B'], [-0.1, 'B-'], [-0.2, 'C+'], [-0.32, 'C'], [-0.45, 'C-'], [-9, 'D']];
export function draftGrades(picks: any[]) {
  const by: Record<string, any[]> = {};
  for (const x of picks) (by[x.tid] ??= []).push(x);
  return Object.entries(by).map(([tid, xs]) => {
    const got = xs.reduce((a, x) => a + slotV(consOf(x)), 0), paid = xs.reduce((a, x) => a + slotV(x.pick), 0);
    const r = Math.max(-0.9, Math.min(1.5, (got - paid) / (paid + 30)));
    return { tid, xs, r, g: GR.find(([t]) => r >= t)![1] };
  }).sort((a, b) => b.r - a.r);
}
export const PickTag = ({ x }: any) => { const t = pickTag(x); return t ? <span className={`chip tiny ${t.t === 'steal' ? 'pos-chip' : 'neg-chip'}`} title={`Consensus had him at No. ${consOf(x) > 60 ? 'undrafted' : consOf(x)}`}>{t.t}</span> : null; };
const gcls = (g: string) => (g[0] === 'A' ? 'pos' : g[0] === 'B' ? '' : 'neg');

export function DraftGrades({ lg, picks, userTid }: any) {
  const gs = draftGrades(picks);
  return (
    <div className="panel">
      <h3>Draft grades</h3>
      <p className="note">Judged on draft night against the scouts' consensus: getting players the consensus ranked higher than the pick is a steal, much lower a reach. Early picks weigh most. Time will tell – see the redraft in Draft classes a few years on.</p>
      <div className="dg-grid">{gs.map(x => (
        <div key={x.tid} className={`dg ${x.tid === userTid ? 'mine' : ''}`}>
          <b className={`dg-g ${gcls(x.g)}`}>{x.g}</b>
          <span><TL tid={x.tid} abbr /> <span className="dim small-t">{x.xs.map((p: any) => `No. ${p.pick}`).join(', ')}</span><br />
            <span className="small-t">{x.xs.map((p: any, i: number) => <span key={p.pid}>{i ? ', ' : ''}<PL pid={p.pid} /><PickTag x={p} /></span>)}</span></span>
        </div>))}
      </div>
    </div>
  );
}

/** Career value of a drafted player: his seasons, weighted by minutes and how good he was. */
export function careerValue(lg: any, p: any) {
  const reg = p.career.filter((c: any) => !c.po);
  const rows = (lg.phase === 'regular' || lg.phase === 'playoffs') && p.cur?.gp ? [...reg, { ...p.cur, ovr: null }] : reg;
  // stars count far more than long careers of fringe minutes
  return rows.reduce((a: number, c: any) => a + (c.min / 1000) * Math.max(0, (c.ovr ?? 40) - 30) ** 2 / 100, 0);
}
/** The redraft: the class ordered by career value. Map pid → new slot. */
export function redraft(lg: any, picks: any[]) {
  const vs = picks.map((x: any) => ({ x, v: lg.players[x.pid] ? careerValue(lg, lg.players[x.pid]) : 0 })).sort((a, b) => b.v - a.v);
  return new Map(vs.map((r, i) => [r.x.pid, i + 1]));
}
