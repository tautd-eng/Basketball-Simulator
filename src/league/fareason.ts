import { League, FreeAgency } from '../types';
import { reasons } from './prefs';
import { MIN_SAL } from '../ai/value';

/**
 * Why he signed where he did, in a line: the offers he had (revealed once he signed) and what the team he chose
 * meant to him besides money – or what kind of move it was (re-signed before free agency, matched offer sheet …).
 */
export function faReason(lg: League, x: FreeAgency['log'][number], S = lg.season): string {
  const p = x.pid ? lg.players[x.pid] : null, tid = x.tid ?? '';
  const ab = (t: string) => lg.teams[t]?.abbr ?? t;
  const lc = (t: string) => t.replace(/^\w/, c => c.toLowerCase());
  if (!p) return '';
  if (x.kind === 'match') return `Restricted free agent: ${ab(tid)} ${x.desc ?? 'matched the offer sheet'} – he stays`;
  if (x.kind === 'qo') return x.desc ? `${x.desc}` : 'His team tendered a qualifying offer – a restricted free agent (it can match any offer)';
  if (x.kind === 'sheet') return `Signed an offer sheet – ${x.desc ?? 'his team could match'}`;
  const bl = lg.bidLog?.[p.id];
  const bids = bl && bl.s === S ? bl.bids : [];
  const NEG = /too weak|too little|not drawn/;
  const why = (t: string) => { const b = bids.find(u => u.tid === t) as any; return (b?.why?.length ? b.why : reasons(lg, p, t).slice(0, 3).map(q => q.t)) as string[]; };
  // what drew him to the team he chose (the good sides only), and what put him off a richer offer
  const pros = (t: string) => why(t).filter(q => q !== 'money comes first' && !NEG.test(q));
  const cons = (t: string) => why(t).filter(q => NEG.test(q));
  const tail = (t: string, pre = ' – ') => { const w = pros(t); return w.length ? pre + w.slice(0, 2).join(', ') : ''; };
  const stayed = x.kind === 'resign' || (!!x.from && x.from === tid);
  if (x.kind === 'resign' && x.st === 0) return `Re-signed before free agency – his team kept him (Bird rights)${tail(tid, '; ')}`;
  if (x.kind === 'resign' && /GM decision/.test(x.desc ?? '')) return `His team re-signed him in the exclusive window (Bird rights)${tail(tid, '; ')}`;
  if (x.kind === 'resign' && /restricted/.test(x.desc ?? '')) return 'Restricted free agent – nobody else bid enough, his team re-signed him';
  const minDeal = (x.sal ?? 0) <= MIN_SAL * 1.15;
  if (x.st != null && x.st >= 4 && bids.length <= 1) {
    if (x.st === 5) return minDeal ? 'Signed during the season – a team needed a player, minimum deal' : `Signed during the season${tail(tid)}`;
    return minDeal ? 'Late signing after the market closed – minimum deal to fill a roster' : `Still unsigned when the market closed – took the best deal left${tail(tid, '; ')}`;
  }
  if (!bids.length) return stayed ? `Stayed with his team${tail(tid)}` : `Signed${tail(tid)}`;
  const won = bids.find(u => u.tid === tid);
  const sorted = [...bids].sort((u, v) => v.sal - u.sal), top = sorted[0];
  const stay = stayed ? 'Stayed' : 'Chose them';
  if (bids.length === 1) return `Only offer he had${stayed ? ' (his own team)' : ''}${tail(tid)}`;
  if (!won) return `${stay} over ${bids.length} offers${tail(tid)}`;
  const hi = top.sal, lo = sorted[sorted.length - 1].sal;
  if (hi - lo < 0.0015) return `${bids.length} offers, all about the same money${hi <= MIN_SAL * 1.02 ? ' (the minimum)' : ''} – ${stayed ? 'stayed' : 'chose them'}${pros(tid).length ? ': ' + lc(pros(tid).slice(0, 2).join(', ')) : ' for the fit'}`;
  if (won.sal >= hi - 1e-4) {
    const second = sorted.find(u => u.tid !== tid);
    const by = second ? Math.round((won.sal / second.sal - 1) * 100) : 0;
    return `Best of ${bids.length} offers${second && by >= 1 ? ` (${by}% more than ${ab(second.tid)})` : second ? ` (as much as ${ab(second.tid)})` : ''}${stayed ? ', his own team paid up' : ''}${tail(tid)}`;
  }
  const less = Math.round((1 - won.sal / hi) * 100);
  const total = won.sal * won.yrs >= Math.max(...bids.map(u => u.sal * u.yrs)) - 1e-4;
  const off = cons(top.tid);
  return `Took ${less}% less per year than ${ab(top.tid)}${total ? ' (but the most money overall – more years)' : ''}${tail(tid, ': ')}${off.length ? `; ${ab(top.tid)}: ${off[0]}` : ''}`;
}

