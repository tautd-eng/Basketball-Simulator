// Season shot chart: a player's shots by zone (tallied by the engine in every game), each zone shaded against the
// league's percentage from it that season – hot above, cold below, plain within a few points.
import { useMemo, useState } from 'react';
import { SZ_NAMES } from '../engine/game';

const N = SZ_NAMES.length;
type Line = { s: number; po: boolean; sz?: number[] };

/** the league's makes / attempts by zone in one season (regular season or playoffs) */
function leagueZones(lg: any, s: number, po: boolean): number[] {
  const t = new Array(2 * N).fill(0);
  for (const p of Object.values(lg.players) as any[]) {
    const lines: (Line | undefined)[] = s === lg.season ? [po ? p.curPo : p.cur] : (p.career ?? []).filter((c: Line) => c.s === s && !!c.po === po);
    for (const l of lines) if (l?.sz) for (let i = 0; i < 2 * N; i++) t[i] += l.sz[i] ?? 0;
  }
  return t;
}

// centres for the numbers (feet: basket at 25, 5.25)
const AT: [number, number][] = [[25, 3.2], [25, 12.5], [8.5, 9], [25, 22], [41.5, 9], [1.5, 4.5], [48.5, 4.5], [6.5, 27], [25, 31.5], [43.5, 27]];
const ARC = 'M3 0 V14 A23.75 23.75 0 0 0 47 14 V0 Z';

export function SeasonShotChart({ lg, p }: any) {
  const seasons = useMemo(() => {
    const xs = new Set<number>();
    for (const c of p.career ?? []) if (c.sz && !c.po) xs.add(c.s);
    if (p.cur?.sz) xs.add(lg.season);
    return [...xs].sort((a, b) => b - a);
  }, [p.id, lg.season]);
  const [s, setS] = useState<number>(seasons[0] ?? lg.season);
  const [po, setPo] = useState(false);
  const mine = useMemo(() => {
    const t = new Array(2 * N).fill(0);
    const lines: (Line | undefined)[] = s === lg.season ? [po ? p.curPo : p.cur] : (p.career ?? []).filter((c: Line) => c.s === s && !!c.po === po);
    for (const l of lines) if (l?.sz) for (let i = 0; i < 2 * N; i++) t[i] += l.sz[i] ?? 0;
    return t;
  }, [p.id, s, po]);
  const lgz = useMemo(() => leagueZones(lg, s, po), [s, po, lg.season]);
  if (!seasons.length) return <p className="note">No shot chart yet – shots are charted from this version on, game by game.</p>;
  const fga = mine.filter((_, i) => i % 2).reduce((a, b) => a + b, 0);
  const z = (i: number) => {
    const m = mine[2 * i], a = mine[2 * i + 1], lm = lgz[2 * i], la = lgz[2 * i + 1];
    const pct = a ? m / a : 0, lp = la ? lm / la : 0;
    const d = a >= 5 ? pct - lp : 0;
    return { m, a, pct, lp, cls: a < 5 ? 'few' : d > 0.04 ? 'hot' : d < -0.04 ? 'cold' : 'par', share: fga ? a / fga : 0 };
  };
  const Z = SZ_NAMES.map((_, i) => z(i));
  const zone = (i: number, el: any) => <g key={i} className={`sz ${Z[i].cls}`} style={{ opacity: Z[i].a ? 0.35 + 0.65 * Math.min(1, Z[i].share * 5) : 0.15 }}>{el}<title>{`${SZ_NAMES[i]}: ${Z[i].m}/${Z[i].a}${Z[i].a ? ` (${Math.round(100 * Z[i].pct)}%, league ${Math.round(100 * Z[i].lp)}%)` : ''}`}</title></g>;
  return (
    <div className="court-wrap">
      <div className="def-row chart-filters">
        <select value={s} onChange={e => setS(+e.target.value)} aria-label="Season">{seasons.map(x => <option key={x} value={x}>{x - 1}–{String(x).slice(2)}</option>)}</select>
        <div className="seg" role="group" aria-label="Part of season">
          <button className={!po ? 'on' : ''} onClick={() => setPo(false)}>Regular season</button>
          <button className={po ? 'on' : ''} onClick={() => setPo(true)}>Playoffs</button>
        </div>
      </div>
      <svg viewBox="-1 -1 52 36" className="court season-chart" role="img" aria-label="Season shot chart">
        <defs>
          <clipPath id="sc-in"><path d={ARC} /></clipPath>
          <clipPath id="sc-out"><path d={`M-1 -1 H51 V35 H-1 Z ${ARC}`} clipRule="evenodd" /></clipPath>
        </defs>
        <rect x="0" y="0" width="50" height="34" className="floor" />
        <g clipPath="url(#sc-out)">
          {zone(7, <rect x="0" y="0" width="17" height="34" />)}
          {zone(8, <rect x="17" y="0" width="16" height="34" />)}
          {zone(9, <rect x="33" y="0" width="17" height="34" />)}
          {zone(5, <rect x="0" y="0" width="3" height="14" />)}
          {zone(6, <rect x="47" y="0" width="3" height="14" />)}
        </g>
        <g clipPath="url(#sc-in)">
          {zone(2, <rect x="0" y="0" width="18" height="34" />)}
          {zone(3, <rect x="18" y="0" width="14" height="34" />)}
          {zone(4, <rect x="32" y="0" width="18" height="34" />)}
        </g>
        {zone(1, <rect x="17" y="0" width="16" height="19" />)}
        {zone(0, <path d="M21 0 V5.25 A4 4 0 0 0 29 5.25 V0 Z" />)}
        <path d="M3 0 V14 A23.75 23.75 0 0 0 47 14 V0" className="cline" />
        <rect x="17" y="0" width="16" height="19" className="cline" />
        <circle cx="25" cy="19" r="6" className="cline" />
        <line x1="22" y1="4" x2="28" y2="4" className="cline" />
        <circle cx="25" cy="5.25" r="0.75" className="rim" />
        {Z.map((q, i) => q.a ? <g key={i} className="sz-lbl">
          <text x={AT[i][0]} y={AT[i][1]} textAnchor="middle">{Math.round(100 * q.pct)}%</text>
          <text x={AT[i][0]} y={AT[i][1] + 1.7} textAnchor="middle" className="sub">{q.m}/{q.a}</text>
        </g> : null)}
      </svg>
      <div className="legend"><span className="k hot"></span>above the league <span className="k par"></span>about the same <span className="k cold"></span>below · paler – fewer of his shots from there · {fga} shots</div>
      <table className="tbl zone-split"><thead><tr><th className="l">Zone</th><th>FG</th><th>%</th><th>League</th><th>Of his shots</th></tr></thead><tbody>
        {Z.map((q, i) => <tr key={i}><td className="l">{SZ_NAMES[i]}</td><td>{q.m}/{q.a}</td><td className={q.cls === 'hot' ? 'pos' : q.cls === 'cold' ? 'neg' : ''}>{q.a ? Math.round(100 * q.pct) + '%' : '–'}</td><td className="dim">{q.lp ? Math.round(100 * q.lp) + '%' : '–'}</td><td className="dim">{q.a ? Math.round(100 * q.share) + '%' : '–'}</td></tr>)}
      </tbody></table>
    </div>
  );
}
