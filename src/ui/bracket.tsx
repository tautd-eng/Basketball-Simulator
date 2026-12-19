// @ts-nocheck
// The playoff bracket as it looks on TV: the West from the left, the East from the right, the Finals in the middle.
// Each series is a card – logos, seeds, the wins (the winner bold, the loser faded), its team colour along the edge.
// Used on the front page during the playoffs, in the season recap and in the season archive.
import { TLogo, colorsOf } from './art';

/** The whole bracket, later rounds included: a team that has won its series moves on to its slot at once (its opponent
 *  "TBD" until the other series ends) – the league only creates a round's series when the round is over. */
function fillBracket(series: any[], R?: number) {
  if (!series.length) return series;
  const out = series.slice();
  const confR = Math.max(...series.filter(s => s.conf !== 'F').map(s => s.round));
  const lastConf = R ? R - 1 : confR;
  const seedOf = (s: any, t: string) => (t === s.hi ? s.hiSeed : s.loSeed);
  const champs: any[] = [];
  for (const c of ['W', 'E']) {
    let prev = out.filter(s => s.conf === c && s.round === 1);
    if (!prev.length) continue;
    for (let r = 2; r <= lastConf; r++) {
      let cur = out.filter(s => s.conf === c && s.round === r);
      const want = Math.ceil(prev.length / 2);
      if (cur.length < want) {
        cur = [];
        for (let i = 0; i < prev.length; i += 2) {
          const x = prev[i], y = prev[i + 1];
          const wx = x?.winner ?? '', wy = y?.winner ?? '';
          const sx = wx ? seedOf(x, wx) : 99, sy = wy ? seedOf(y, wy) : 99;
          const swap = wx && wy && sy < sx;
          const ph = { round: r, conf: c, hi: swap ? wy : wx, lo: swap ? wx : wy, hiSeed: swap ? sy : sx, loSeed: swap ? sx : sy, hw: 0, lw: 0, ph: true };
          cur.push(ph); out.push(ph);
        }
      }
      prev = cur;
    }
    if (prev.length === 1) champs.push(prev[0]);
  }
  if (!out.some(s => s.conf === 'F') && champs.length === 2) out.push({ round: lastConf + 1, conf: 'F', hi: champs[0].winner ?? '', lo: champs[1].winner ?? '', hiSeed: 0, loSeed: 0, hw: 0, lw: 0, ph: true });
  return out;
}

export function BracketView({ lg, series: series0, playIn, nameOf, onSeries, onPlayIn, onTeam, mark, abOf, R }: any) {
  const series = fillBracket(series0, R);
  const ab = abOf ?? ((t: string) => lg.teams[t]?.abbr ?? t);
  const rounds = [...new Set(series.map((s: any) => s.round))].sort((a: any, b: any) => a - b) as number[];
  const last = rounds[rounds.length - 1];
  const conf = (c: string) => rounds.filter(r => r !== last || !series.some((s: any) => s.round === r && s.conf === 'F')).map(r => ({ r, xs: series.filter((s: any) => s.round === r && s.conf === c) })).filter(x => x.xs.length);
  const W = conf('W'), E = conf('E');
  const fin = series.filter((s: any) => s.conf === 'F' || (s.round === last && !['E', 'W'].includes(s.conf)));
  const other = series.filter((s: any) => !['E', 'W', 'F'].includes(s.conf) && !fin.includes(s));
  const card = (s: any, i: number) => {
    const champ = s.winner && fin.includes(s);
    return <div key={i} className={`bk-s ${s.winner ? 'done' : ''} ${s.ph ? 'ph' : ''} ${champ ? 'champ' : ''} ${s.hi && s.lo && !s.ph && onSeries ? 'click' : ''}`} onClick={() => s.hi && s.lo && !s.ph && onSeries?.(s)} title={s.hi && s.lo && !s.ph && onSeries ? 'Series: preview and games' : s.ph ? 'Starts when the other series is over' : undefined}>
      <div className="bk-teams">
      {[['hi', s.hiSeed, s.hw], ['lo', s.loSeed, s.lw]].map(([k, seed, w]: any) => { const tid = s[k]; const lose = s.winner && s.winner !== tid; const [c1] = tid ? colorsOf(tid, ab(tid)) : ['#555'];
        return <div key={k} className={`bk-t ${s.winner === tid ? 'win' : ''} ${lose ? 'lose' : ''} ${tid && tid === mark ? 'mine' : ''}`} style={{ '--c1': c1 } as any}>
          {tid ? <TLogo lg={lg} tid={tid} size={20} /> : <span className="bk-blank" />}
          <span className="bk-seed">{tid && seed && seed < 99 ? seed : ''}</span>
          <button className="bk-ab" disabled={!tid} onClick={e => { e.stopPropagation(); tid && onTeam?.(tid); }}>{tid ? ab(tid) : 'TBD'}</button>
          <b className="bk-w">{tid && !s.ph ? w : ''}</b>
        </div>; })}
      </div>
      {s.hi && s.lo && !s.ph && onSeries ? <button className={`bk-ball ${s.winner ? 'done' : ''}`} aria-label="Open series" title="Open series" onClick={e => { e.stopPropagation(); onSeries(s); }}><span>🏀</span><em>{s.winner ? 'Series' : 'Open'}</em></button> : null}
    </div>;
  };
  const col = (x: any, side: string) => <div key={side + x.r} className={`bk-col ${side}`}><span className="bk-h">{nameOf(x.r)}</span><div className="bk-cards">{x.xs.map(card)}</div></div>;
  return (
    <div className="bk-wrap">
      {playIn?.length > 0 && <div className="bk-playin"><span className="bk-h">Play-in</span>{playIn.map((g: any, i: number) => <span key={i} className={`bk-pi ${g.winner ? 'done' : ''} ${onPlayIn && g.a && g.b ? 'click' : ''}`} role={onPlayIn ? 'button' : undefined} title={g.winner ? 'Box score' : undefined} onClick={() => g.a && g.b && onPlayIn?.(g)}>
        <span className="small-t dim">{g.txt ?? g.label}</span>
        <span className={g.winner === g.a ? 'w' : g.winner ? 'l' : ''}><TLogo lg={lg} tid={g.a} size={16} />{ab(g.a)}</span><span className="dim">vs</span>
        <span className={g.winner === g.b ? 'w' : g.winner ? 'l' : ''}><TLogo lg={lg} tid={g.b} size={16} />{ab(g.b)}</span></span>)}</div>}
      <div className="bk">
        {W.map(x => col(x, 'w'))}
        <div className="bk-col fin"><span className="bk-h">{fin[0] ? nameOf(fin[0].round) : 'Finals'}</span>
          <div className="bk-cards">{fin.map(card)}
            {fin[0]?.winner && <div className="bk-champ"><span>🏆</span><TLogo lg={lg} tid={fin[0].winner} size={44} /><b>{ab(fin[0].winner)}</b><span className="small-t">Champions</span></div>}
          </div>
        </div>
        {[...E].reverse().map(x => col(x, 'e'))}
      </div>
      {other.length > 0 && <div className="bk">{other.map(card)}</div>}
      {W.length > 0 && <div className="bk-legend"><span>← West</span><span>East →</span></div>}
    </div>
  );
}
