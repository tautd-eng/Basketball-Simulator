// A computer team's trade block: the players its front office is shopping, each with the reason, and what it is
// after in return, with the reason. The same list drives its trades – buyers call about these players first,
// it lets them go for a little less, and it offers them first when it calls people – and the trade block page
// shows it, so what a team says is what it does.
import { League, Player } from '../types';
import { shownOvr } from '../data';
import { ageIn } from '../players';
import { natural, posLabel } from '../ui/positions';
import { planOf, keeps } from './plan';
import { holesOf, protectedYoung, justTraded } from './trades';
import { askingSalary, payroll, hardCap } from './value';
import { tradeLocked } from '../league/contracts';
import { isHuman } from '../league/humans';

export interface CpuBlock {
  pids: string[];
  why: Record<string, string>;   // per player: why he is available
  want: string[];                // what they are after (the same words people pick for their own block)
  wantWhy: string;               // why
}

/** How strongly a team leans to dealing a player on its block: its asking price drops by this share. */
export const BLOCK_DISCOUNT = 0.25;

const cache = new Map<string, CpuBlock>();
let cacheKey = '';

export function cpuBlock(lg: League, tid: string): CpuBlock {
  const t = lg.teams[tid];
  const empty: CpuBlock = { pids: [], why: {}, want: [], wantWhy: '' };
  if (!t?.active || isHuman(lg, tid)) return empty;
  const ck = `${lg.seed}|${lg.season}|${lg.phase}|${lg.day}|${lg.trades?.length ?? 0}|${lg.fa?.stage ?? 0}`;
  if (ck !== cacheKey) { cacheKey = ck; cache.clear(); }
  const k = `${tid}|${t.roster.join(',')}`;
  const hit = cache.get(k);
  if (hit) return hit;
  const b = build(lg, tid);
  cache.set(k, b);
  return b;
}

function build(lg: League, tid: string): CpuBlock {
  const t = lg.teams[tid], S = lg.season, pl = planOf(lg, tid);
  const ros = t.roster.map(id => lg.players[id]).filter(Boolean) as Player[];
  const stage = pl?.stage ?? 'push';
  const selling = stage === 'rebuild' || stage === 'build' || t.mode === 'tank';
  const winning = stage === 'contend' || t.mode === 'allin';
  const holes = holesOf(lg, t);
  // depth: who plays (the best nine by overall)
  const byOvr = [...ros].sort((a, b) => shownOvr(b.z, b.id) - shownOvr(a.z, a.id));
  const rank = new Map(byOvr.map((p, i) => [p.id, i]));
  const sameKind = (p: Player) => { const g = (q: Player) => { const n = natural(q); return n <= 2 ? 0 : n >= 4 ? 2 : 1; }; return byOvr.slice(0, 9).filter(q => g(q) === g(p)); };
  const pay = payroll(lg, tid), tight = pay > hardCap(lg) - 0.08 || t.mode === 'capclear';
  const g = t.w + t.l, losing = lg.phase === 'regular' && g >= 15 && t.w / g < 0.45;
  const cand: { p: Player; s: number; why: string }[] = [];
  for (const p of ros) {
    if (keeps(lg, tid, p) || protectedYoung(lg, p) || tradeLocked(lg, p) || justTraded(lg, p)) continue;
    const o = shownOvr(p.z, p.id), a = ageIn(p, S), c = p.contract, r = rank.get(p.id) ?? 99;
    if (o < 68) continue;   // nobody calls about the end of the bench
    const reasons: [number, string][] = [];
    if ((p as any).treq?.tid === tid) reasons.push([5, 'asked for a trade – they would rather get something for him now']);
    if (selling && a >= 29 && o >= 72) reasons.push([3 + (a - 29) * 0.3, `a ${a}-year-old veteran on a team ${stage === 'build' ? 'building around its young players' : 'that is rebuilding'} – worth more to a contender than to them`]);
    // an expiring deal: sellers move it; a losing team moves it if he is not one of its starters
    if (c.exp === S && o >= 70 && !c.rookie && (selling || (losing && r >= 5))) reasons.push([2.2, 'his contract runs out this season – they would rather get something for him than see him walk']);
    const ask = askingSalary(p, S);
    if (c.sal > ask * 1.45 + 0.02 && c.exp > S) reasons.push([2 + Math.min(3, (c.sal - ask) * 20), `paid more than he gives them (${Math.round(c.sal * 100)}% of the cap through ’${String(c.exp).slice(2)}) – they want the money off the books`]);
    else if (tight && c.sal >= 0.08 && r >= 4) reasons.push([1.6, 'they need to cut payroll']);
    const kind = sameKind(p);
    const surplusHere = (holes.surplusG && natural(p) <= 2) || (holes.surplusB && natural(p) >= 4);
    if (surplusHere && kind.indexOf(p) >= 2) reasons.push([1.8, `one ${natural(p) <= 2 ? 'guard' : 'big man'} too many in their rotation`]);
    if (r >= 8 && o >= 72 && a >= 23) reasons.push([1.2, 'buried on the bench – few minutes for him there']);
    if (!reasons.length) continue;
    reasons.sort((x, y) => y[0] - x[0]);
    // better players are worth calling about: the block lists who other teams would want
    cand.push({ p, s: reasons[0][0] + (reasons.length - 1) * 0.4 + (o - 70) * 0.08, why: reasons[0][1] });
  }
  cand.sort((x, y) => y.s - x.s);
  const top = cand.filter(x => x.s >= 1.5).slice(0, 4);
  // what they are after
  const want: string[] = [], whys: string[] = [];
  if (selling) {
    want.push('Young players', 'Draft picks');
    whys.push(stage === 'build' ? 'building around young players' : t.mode === 'tank' ? 'losing for a high pick this season' : 'rebuilding – no core to build around yet');
    if (pay > 0.95) { want.push('Cap space'); whys.push('want to clear money for the summer'); }
  } else {
    want.push('Win-now help');
    if (winning && (pl?.core.length ?? 0) < 3) want.push('A star');
    whys.push(winning ? 'a contender – they want help to win now' : losing ? 'meant to be a playoff team, off to a bad start' : 'a playoff team looking for one more piece');
    if (tight) { want.push('Cap space'); whys.push('the payroll is too high'); }
  }
  const needs: string[] = [];
  if (holes.c) { want.push('Bigs'); needs.push('no centre in the rotation'); }
  else if (holes.big) { want.push('Bigs'); needs.push('short on big men'); }
  if (holes.guard) { want.push('Guards'); needs.push('short on guards'); }
  if (needs.length) whys.push(needs.join(', '));
  return { pids: top.map(x => x.p.id), why: Object.fromEntries(top.map(x => [x.p.id, x.why])), want: [...new Set(want)], wantWhy: whys.join('; ') };
}

/** Is this player on his (computer) team's block? */
export const onCpuBlock = (lg: League, p: Player | undefined) => !!p?.tid && cpuBlock(lg, p.tid).pids.includes(p.id);

/** How well a package fits what a team says it is after (0 = nothing it asked for). Used for people's blocks too. */
export function wantFit(lg: League, wants: string[], gets: { pid?: string; pick?: { round: number } }[]) {
  if (!wants.length) return 0;
  const S = lg.season;
  let f = 0;
  for (const x of gets) {
    if (x.pick) { if (wants.includes('Draft picks')) f += x.pick.round === 1 ? 1.2 : 0.4; if (wants.includes('Cap space')) f += 0.5; continue; }
    const q = x.pid ? lg.players[x.pid] : null; if (!q) continue;
    const a = ageIn(q, S), o = shownOvr(q.z, q.id), n = natural(q);
    if (wants.includes('Young players') && a <= 24) f += 1;
    if (wants.includes('Win-now help') && o >= 76 && a <= 31) f += 1;
    if (wants.includes('A star') && o >= 84) f += 1.5;
    if (wants.includes('Cap space')) f += q.contract.exp <= S ? 0.8 : -2 * q.contract.sal;
    if (wants.includes('Guards') && n <= 2) f += 0.7;
    if (wants.includes('Wings') && n === 3) f += 0.7;
    if (wants.includes('Bigs') && (n >= 4 || /C/.test(posLabel(q)))) f += 0.7;
  }
  return f;
}
