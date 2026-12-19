// @ts-nocheck
// The playoff bracket as it looks on TV: the West from the left, the East from the right, the Finals in the middle.
// Each series is a card – logos, seeds, the wins (the winner bold, the loser faded), its team colour along the edge.
// Used on the front page during the playoffs, in the season recap and in the season archive.
import { TLogo, colorsOf } from './art';

export function BracketView({ lg, series, playIn, nameOf, onSeries, onPlayIn, onTeam, mark, abOf }: any) {
  const ab = abOf ?? ((t: string) => lg.teams[t]?.abbr ?? t);
  const rounds = [...new Set(series.map((s: any) => s.round))].sort((a: any, b: any) => a - b) as number[];
  const last = rounds[rounds.length - 1];
  const conf = (c: string) => rounds.filter(r => r !== last || !series.some((s: any) => s.round === r && s.conf === 'F')).map(r => ({ r, xs: series.filter((s: any) => s.round === r && s.conf === c) })).filter(x => x.xs.length);
  const W = conf('W'), E = conf('E');
  const fin = series.filter((s: any) => s.conf === 'F' || (s.round === last && !['E', 'W'].includes(s.conf)));
  const other = series.filter((s: any) => !['E', 'W', 'F'].includes(s.conf) && !fin.includes(s));
  const card = (s: any, i: number) => {
    const champ = s.winner && fin.includes(s);
    return <div key={i} className={`bk-s ${s.winner ? 'done' : ''} ${champ ? 'champ' : ''} ${s.hi && s.lo && onSeries ? 'click' : ''}`} onClick={() => s.hi && s.lo && onSeries?.(s)} title={s.hi && s.lo && onSeries ? 'Series: preview and games' : undefined}>
      {[['hi', s.hiSeed, s.hw], ['lo', s.loSeed, s.lw]].map(([k, seed, w]: any) => { const tid = s[k]; const lose = s.winner && s.winner !== tid; const [c1] = tid ? colorsOf(tid, ab(tid)) : ['#555'];
        return <div key={k} className={`bk-t ${s.winner === tid ? 'win' : ''} ${lose ? 'lose' : ''} ${tid && tid === mark ? 'mine' : ''}`} style={{ '--c1': c1 } as any}>
          {tid ? <TLogo lg={lg} tid={tid} size={20} /> : <span className="bk-blank" />}
          <span className="bk-seed">{tid ? seed : ''}</span>
          <button className="bk-ab" disabled={!tid} onClick={e => { e.stopPropagation(); tid && onTeam?.(tid); }}>{tid ? ab(tid) : 'TBD'}</button>
          <b className="bk-w">{tid ? w : ''}</b>
        </div>; })}
    </div>;
  };
  const col = (x: any, side: string) => <div key={side + x.r} className={`bk-col ${side}`}><span className="bk-h">{nameOf(x.r)}</span><div className="bk-cards">{x.xs.map(card)}</div></div>;
  return (
    <div className="bk-wrap">
      {playIn?.length > 0 && <div className="bk-playin"><span className="bk-h">Play-in</span>{playIn.map((g: any, i: number) => <span key={i} className={`bk-pi ${g.winner ? 'done' : ''} ${onPlayIn && g.a && g.b ? 'click' : ''}`} role={onPlayIn ? 'button' : undefined} onClick={() => g.a && g.b && onPlayIn?.(g)}>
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
