// Contract extensions during the regular season: a player in the last year of
// his contract may sign on for more years with his team. Whether he does
// depends on the money and on how things are going for him (role, winning,
// age, ambition), see prefs.extensionNeed.
import { Rng } from '../rng';
import { keeps } from '../ai/plan';
import { pastDeadline, deadlineDay } from '../ai/trades';
import { refuses } from './requests';
import { League, Player } from '../types';
import { tagOf, ageIn, addTx } from '../players';
import { playerValue, maxSalary, MIN_SAL, contractYears, hardCap } from '../ai/value';
import { extensionNeed, extensionChance } from './prefs';
import { optAllowed, optMult } from './contracts';
import { rngOf } from './league';
const save = (lg: League, r: Rng) => { lg.rng = [...r.s] as any; };
import { shownOvr } from '../data';
import { isHuman } from './humans';

/** Next season's payroll: contracts that run on, signed extensions, dead money. */
export function nextPayroll(lg: League, tid: string) {
  const S = lg.season;
  let v = 0;
  for (const d of lg.dead ?? []) if (d.tid === tid && d.exp > S) v += d.sal;
  for (const pid of lg.teams[tid].roster) {
    const p = lg.players[pid];
    if (p.ext) v += p.ext.sal;
    else if (p.contract.exp > S) v += p.contract.sal;
  }
  return v;
}

/** Extension talks after a refusal: 'open', 'wait' (one more try on deadline day) or 'closed' (he goes to free agency). */
export function talksLeft(lg: League, p: Player): 'open' | 'wait' | 'closed' {
  const t = (p as any).extTry;
  if (!t || t.s !== lg.season) return 'open';
  if (t.n >= 2) return 'closed';
  return lg.day >= deadlineDay(lg) ? 'open' : 'wait';
}
export function extendable(lg: League, p: Player) {
  // until the trade deadline – after it, an expiring player goes to free agency
  return lg.phase === 'regular' && !!p.tid && p.contract.exp === lg.season && !p.ext && !pastDeadline(lg);
}

/** The user offers an extension (salary as share of the cap, years from next season). */
export function userExtend(lg: League, pid: string, sal: number, years: number, opt?: 'team' | 'player' | null): { ok: boolean; msg: string } {
  const p = lg.players[pid];
  const tid = lg.userTid;
  if (!p || !tid || p.tid !== tid) return { ok: false, msg: 'This player is not on your team.' };
  if (!extendable(lg, p)) return { ok: false, msg: 'Extensions are possible in the regular season until the trade deadline, for players whose contract ends this season – after that he goes to free agency.' };
  if (refuses(p, tid)) return { ok: false, msg: `${p.name} has asked for a trade – he won't talk about an extension.` };
  const N = lg.season + 1;
  if (!Number.isFinite(sal) || !Number.isFinite(years)) return { ok: false, msg: 'That is not a contract.' };
  years = Math.max(1, Math.min(5, Math.round(years)));
  const max = maxSalary(p, N);
  if (sal > max + 1e-9) return { ok: false, msg: `The most you can offer is a max contract: ${(max * 100).toFixed(1)}% of the cap.` };
  sal = Math.max(MIN_SAL, sal);
  const hc = hardCap(lg);
  if (nextPayroll(lg, tid) + sal > hc + 1e-9) return { ok: false, msg: `You would exceed the hard cap next season (${Math.round(hc * 100)}% of the cap): ${Math.round(nextPayroll(lg, tid) * 100)}% is already committed.` };
  if (opt && !optAllowed(N, years)) return { ok: false, msg: N < 1990 ? 'Option years came into the league in 1990.' : 'An option goes on the last year of a deal of two years or more.' };
  if (opt && opt !== 'team' && opt !== 'player') opt = null;
  // an option changes what the money is worth to him: a player option more, a team option less
  const eff = sal / optMult(opt);
  const tl = talksLeft(lg, p);
  if (tl === 'closed') return { ok: false, msg: `${p.name} turned down your offers and will not talk about an extension again – he goes to free agency.` };
  if (tl === 'wait') return { ok: false, msg: `${p.name} turned down your offer – he will listen once more on deadline day (day ${deadlineDay(lg) + 1}).` };
  const ec = extensionChance(lg, p, tid, eff, years);
  const { why, chance } = ec, need = ec.need * optMult(opt);
  if (chance <= 0) return { ok: false, msg: ec.tests ? `${p.name} wants to see what free agency brings first – no extension now.` : ec.out ? `${p.name} wants out – no contract would keep him; he is going to free agency.` : `${p.name} says no: he wants at least ${(need * 100).toFixed(1)}% of the cap for ${years} yrs${opt ? ` with a ${opt} option` : ''}${why.length ? ` (${why.join(', ')})` : ''}.` };
  if (chance < 1) {
    // below his number: a gamble – and a refusal ends the talks for a while
    const rng = rngOf(lg);
    const yes = rng.chance(chance);
    save(lg, rng);
    if (!yes) {
      // a first no before the deadline: one last chance on deadline day; a second no (or a no on deadline day) ends it
      const last = lg.day >= deadlineDay(lg) || (p as any).extTry?.s === lg.season;
      (p as any).extTry = { s: lg.season, n: last ? 2 : 1 };
      return { ok: false, msg: `${p.name} turned it down (${Math.round(chance * 100)}% chance) – he wanted ${(need * 100).toFixed(1)}% of the cap. ${last ? 'Talks are over: he goes to free agency.' : `You get one more try on deadline day (day ${deadlineDay(lg) + 1}).`}` };
    }
  }
  p.ext = { sal, exp: lg.season + years, ...(opt ? { opt } : {}) };
  const ot = opt ? ` (${opt} option on the last year)` : '';
  addTx(p, lg.season, `Signed an in-season extension with ${lg.teams[tid].name}: ${years} yrs${ot}, ${(sal * 100).toFixed(1)}% of the cap per season`, lg.day);
  lg.news.push({ s: lg.season, t: `${lg.teams[tid].name} extended ${tagOf(p, lg.season)}: ${years} yrs${ot}, ${(sal * 100).toFixed(1)}% of the cap per season.` });
  return { ok: true, msg: `${p.name} agreed: ${years} yrs from the ${N - 1}–${String(N).slice(2)} season${ot}, ${(sal * 100).toFixed(1)}% of the cap per season${why.length ? ` (${why.join(', ')})` : ''}.` };
}

/** AI teams try to extend the players they want to keep, a few at a time through the season. */
export function aiExtensions(lg: League, rng: Rng, chance = 0.12) {
  const N = lg.season + 1;
  for (const t of Object.values(lg.teams)) {
    if (!t.active || isHuman(lg, t.tid)) continue;
    const ranked = t.roster.map(pid => lg.players[pid]).sort((a, b) => playerValue(b, N, t.strategy) - playerValue(a, N, t.strategy));
    for (const p of ranked) {
      if (!extendable(lg, p) || refuses(p, t.tid) || !rng.chance(chance)) continue;
      const rank = ranked.indexOf(p);
      if (rank >= 7) continue;
      // a rebuilding team does not extend veterans – unless he is one of the players it builds around
      if (t.strategy === 'rebuild' && ageIn(p, N) >= 30 && !keeps(lg, t.tid, p)) continue;
      const years = contractYears(p, N, () => rng.next());
      const e = extensionNeed(lg, p, t.tid, years);
      if (e.out) continue;   // he will not sign now (wants more than anyone may pay, or to test free agency)
      const need = e.need;
      const worth = playerValue(p, N, t.strategy) / Math.max(MIN_SAL, need);
      if (worth < 12) continue;
      // the team offers a little under his number and meets him if he insists
      const offer = rng.chance(0.5) ? need * 0.95 : need;
      if (offer + 1e-9 < need) continue;
      if (nextPayroll(lg, t.tid) + offer > hardCap(lg)) continue;
      p.ext = { sal: offer, exp: lg.season + years };
      addTx(p, lg.season, `Signed an in-season extension with ${t.name}: ${years} yrs, ${(offer * 100).toFixed(1)}% of the cap per season`, lg.day);
      if (shownOvr(p.z, p.id) >= 85) lg.news.push({ s: lg.season, t: `${t.name} extended ${tagOf(p, lg.season)}: ${years} yrs.` });
    }
  }
}
