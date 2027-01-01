import { closeStaff, ensureStaff } from './coach';
import type { OptKind } from '../types';
import { dropStaleProposals } from './proposals';
import { isHuman, handTo, humans } from './humans';
import { feedSigning, pushFeed } from './feed';
import { addRoster, cleanRosters } from '../roster';
// Off-season: expansion, lottery and draft, retirements, development, contracts,
// arrivals and free agency.
import { athOf } from '../athletic';
import { gmBaseline } from './gms';
import { nextPayroll } from './extensions';
import { H, seasonInfo, LAST_SEASON, bpmOf, ovrOf, agingIndex, NK, shownOvr, shownFromRaw, histShown } from '../data';
import { rosterFit, GMFIT } from '../archetypes';
import { Rng } from '../rng';
import { posNum } from '../engine/game';
import { League, Player, Team, emptyLine, ExpansionDraft, Lottery, FreeAgency, RetRow, FAOfferRec } from '../types';
import { newPlayer, prospectZ, realTarget, lastRealSeason, ageIn, firstRealSeason, snapRatings, tagOf, addTx } from '../players';
import { activeTeams, makeTeam, rngOf, standings, updateStrategies, updateModes, playoffFormat, seasonGames, checkRosters } from './league';
import { makeSchedule } from './schedule';
import { develop, normalizeLeague, youngFloor } from './health';
import { refuses, reviewTradeRequests } from './requests';
import { scoutBoard } from './scouting';
import { classFor, shiftFor, cloneBase } from './classes';
import { resetFatigue } from './fatigue';
import { carryInjuries } from './injuries';
import { rookieContract, vetContract, rfaEligible, qoAmount, worthKeeping, optsOut, lockTrade, optAllowed, optMult, optsFor } from './contracts';
import { discount, offerUtility, lengthPrice, preferredYears, reasons } from './prefs';
import { faReason } from './fareason';
export { faReason };
import { pickOwner, ensurePicks, aiTradeRound, isFreeAgent, complyHardCap, aiDraftTrade, aiDraftOffers, boardScore, settlePickRights, clearRoom, worthTo } from '../ai/trades';
import { keeps, refreshPlans } from '../ai/plan';
import { askingSalary, contractYears, payroll, playerValue, peakBpm, MIN_SAL, zClamp, projectBpm, maxSalary, hardCap, vetMin, deadPay, releaseDead, maxPlayer } from '../ai/value';

const save = (lg: League, r: Rng) => { lg.rng = [...r.s] as any; };
const ROSTER_MAX = 15, ROSTER_MIN = 13;

// ------------------------------------------------------------ draft day
/**
 * Draft day in stages: (expansion draft, if new teams join) → lottery (odds
 * first, then the draw) → the draft itself, one pick at a time. Every stage
 * can be stepped through by the user or run automatically.
 */
export function initDraft(lg: League) {
  if ((lg as any).online?.role === 'player') return;   // online, only the host moves the draft on (a member's screen just follows)
  offDevelop(lg); // retirements and development come first (they run here if the steps were skipped)
  const rng = rngOf(lg);
  const Y = lg.season;
  lg.off = { ...(lg.off ?? { y: Y }), y: Y, step: 'draft' } as any;
  const next = seasonInfo(Y + 1);
  const newTeams: string[] = [];
  if (Y + 1 <= LAST_SEASON) {
    for (const [tid, t] of Object.entries(next.teams)) {
      if (!lg.teams[tid]) {
        lg.teams[tid] = makeTeam(tid, t.abbr, t.name, t.conf, rng);
        newTeams.push(tid);
      }
    }
  }
  ensurePicks(lg);
  // the class was announced at the start of the season (scouted all year); otherwise make it now
  const pool: string[] = lg.draftClass?.year === Y ? lg.draftClass.pool.filter(pid => lg.players[pid]?.prospect) : makeClass(lg, Y, rng);
  delete lg.draftClass;
  lg.draftDay = {
    year: Y, order: [], idx: 0, pool, picks: [], newTeams, done: false,
    stage: newTeams.length ? 'expansion' : 'lottery',
    exp: newTeams.length ? setupExpansion(lg, newTeams, rng) : undefined,
    lotto: setupLottery(lg, newTeams),
  };
  lg.draftDay.lottery = lg.draftDay.lotto!.text;
  if (newTeams.length) lg.news.push({ s: Y, t: `The league expands: ${newTeams.map(t => lg.teams[t].name).join(', ')}. An expansion draft comes before the draft.` });
  save(lg, rng);
}

/** The prospects of the draft held after season Y. */
function makeClass(lg: League, Y: number, rng: Rng): string[] {
  const classIds = classFor(lg, Y).filter(pid => !lg.players[pid]);
  const pool: string[] = [];
  for (const pid of classIds) {
    const shift = shiftFor(pid, Y);
    const p = newPlayer(pid, prospectZ(pid, Y - shift, lg.destiny, rng), null, Y + 1);
    if (shift) { p.shift = shift; p.born += shift; p.ath = undefined; athOf(p, Y + 1); }
    p.entered = Y + 1;
    const d = H.players[pid].d!;
    p.draft = { year: Y, pick: 0, round: 0, tid: '', realPick: d[1], realTid: d[3] };
    zClamp(p.z);
    p.ovrHist = []; p.rh = []; snapRatings(p, Y + 1);
    p.prospect = true;
    // a copy of a player who is still around gets a "II"
    if (pid !== cloneBase(pid)) { const o = lg.players[cloneBase(pid)]; if (o && !o.retired) p.name += ' II'; }
    lg.players[pid] = p;
    pool.push(pid);
  }
  // generated prospects have no real draft position: the scouts' own board is the consensus
  const gen = pool.filter(pid => lg.fakeNames?.[pid]);
  if (gen.length) scoutBoard(gen.map(pid => lg.players[pid]), Y + 1).forEach((p, i) => { p.draft!.realPick = i + 1; p.draft!.realTid = ''; });
  return pool;
}

/**
 * Announce next summer's draft class at the start of the season, so teams (and the user) know all year
 * how strong it is and value this season's picks accordingly.
 */
export function announceClass(lg: League) {
  const Y = lg.season;
  if (lg.draftClass?.year === Y || lg.draftDay?.year === Y) return;
  const rng = rngOf(lg);
  const pool = makeClass(lg, Y, rng);
  lg.draftClass = { year: Y, pool };
  const top = pool.map(pid => lg.players[pid]).sort((a, b) => a.draft!.realPick - b.draft!.realPick).slice(0, 3);
  if (top.length) lg.news.push({ s: Y, t: `The ${Y} draft class is out – scouts rank ${top.map(p => p.name).join(', ')} at the top.` });
}

// ---- expansion draft
function setupExpansion(lg: League, newTeams: string[], rng: Rng): ExpansionDraft {
  const Y = lg.season;
  const old = activeTeams(lg).filter(t => !newTeams.includes(t.tid));
  const protect: Record<string, string[]> = {};
  for (const t of old) protect[t.tid] = aiProtect(lg, t, Y);
  const rounds = Math.min(12, Math.floor(old.length / newTeams.length));
  const base = rng.shuffle([...newTeams]);
  const order: string[] = [];
  for (let r = 0; r < rounds; r++) order.push(...(r % 2 ? [...base].reverse() : base));
  return { teams: newTeams, protect, confirmed: false, order, idx: 0, picks: [], lost: [], done: false };
}
function aiProtect(lg: League, t: Team, Y: number) {
  return t.roster.map(pid => lg.players[pid]).sort((a, b) => playerValue(b, Y + 1, t.strategy) - playerValue(a, Y + 1, t.strategy)).slice(0, 8).map(p => p.id);
}
export const PROTECT_N = 8;

/** The user toggles protection of one of his players (at most 8). */
export function expToggleProtect(lg: League, pid: string) {
  const e = lg.draftDay?.exp;
  const tid = lg.userTid;
  if (!e || e.confirmed || !tid || !e.protect[tid]) return false;
  const list = e.protect[tid];
  if (list.includes(pid)) e.protect[tid] = list.filter(x => x !== pid);
  else if (list.length < PROTECT_N) list.push(pid);
  else return false;
  return true;
}
export function expConfirm(lg: League) {
  if ((lg as any).online?.role === 'player') return;   // online, only the host moves the draft on (a member's screen just follows)
  const e = lg.draftDay?.exp;
  if (e) e.confirmed = true;
}
/** Unprotected players still available: from teams that have not lost anyone yet. */
export function expAvailable(lg: League) {
  const e = lg.draftDay?.exp;
  if (!e) return [];
  const out: { p: Player; from: string }[] = [];
  for (const [tid, prot] of Object.entries(e.protect)) {
    if (e.lost.includes(tid)) continue;
    for (const pid of lg.teams[tid].roster) if (!prot.includes(pid)) out.push({ p: lg.players[pid], from: tid });
  }
  return out;
}
export function expOnClock(lg: League) {
  const e = lg.draftDay?.exp;
  if (!e || !e.confirmed || e.done || e.idx >= e.order.length) return null;
  if (!expAvailable(lg).length) return null;
  const per = e.teams.length;
  return { nt: e.order[e.idx], n: e.idx + 1, round: Math.floor(e.idx / per) + 1 };
}
export function expPick(lg: League, pid?: string) {
  const e = lg.draftDay?.exp;
  const on = expOnClock(lg);
  if (!e || !on) return;
  const Y = lg.season;
  const avail = expAvailable(lg);
  const choice = (pid && avail.find(x => x.p.id === pid)) || avail.sort((a, b) => playerValue(b.p, Y + 1, 'rebuild') - playerValue(a.p, Y + 1, 'rebuild'))[0];
  const from = lg.teams[choice.from];
  from.roster = from.roster.filter(x => x !== choice.p.id);
  e.lost.push(from.tid);
  choice.p.tid = on.nt;
  addRoster(lg.teams[on.nt].roster, choice.p.id);
  e.picks.push({ nt: on.nt, pid: choice.p.id, from: from.tid, n: on.n });
  addTx(choice.p, lg.season, `Taken in the expansion draft: ${from.name} → ${lg.teams[on.nt].name}`, 998);
  e.idx++;
  if (!expOnClock(lg)) expFinish(lg);
}
export function expAdvance(lg: League, mode: 'one' | 'user' | 'all') {
  if ((lg as any).online?.role === 'player') return;   // online, only the host moves the draft on (a member's screen just follows)
  const e = lg.draftDay?.exp;
  if (!e) return;
  if (!e.confirmed) e.confirmed = true;
  while (expOnClock(lg)) {
    const on = expOnClock(lg)!;
    if (mode !== 'all' && isHuman(lg, on.nt)) { handTo(lg, on.nt); break; }
    expPick(lg);
    if (mode === 'one') break;
  }
  if (!expOnClock(lg)) expFinish(lg);
}
function expFinish(lg: League) {
  const d = lg.draftDay!, e = d.exp!;
  if (e.done) return;
  e.done = true;
  const Y = lg.season;
  const sum = lg.history[lg.history.length - 1];
  for (const nt of e.teams) {
    sum.notes.push(`New team: ${lg.teams[nt].name} (expansion draft: ${lg.teams[nt].roster.length} players, one per team).`);
    lg.news.push({ s: Y, t: `The league expands: ${lg.teams[nt].name} join from the ${Y}–${String(Y + 1).slice(2)} season.` });
  }
  d.stage = 'lottery';
}

// ---- lottery
/** Where expansion teams picked in their first draft (real history); otherwise right after the lottery picks. */
const EXP_SLOT: Record<string, number> = { DAL: 11, NOP: 8, MIA: 9, MIN: 10, ORL: 11, MEM: 6, TOR: 7, CHA: 4 };
const LOTTO_1994 = [250, 199, 156, 119, 88, 63, 43, 28, 17, 11, 8, 7, 6, 5];
const LOTTO_2019 = [140, 140, 140, 125, 105, 90, 75, 60, 45, 30, 20, 15, 10, 5];

/** Lottery rules of the era and every team's odds, before anything is drawn. */
function setupLottery(lg: League, newTeams: string[]): Lottery {
  const Y = lg.season;
  const nt = new Set(newTeams);
  const st = standings(lg).filter(t => !nt.has(t.tid)).reverse(); // worst first
  const playoffTeams = new Set(lg.series.flatMap(s => [s.hi, s.lo]).filter(Boolean));
  if (!lg.series.length) for (const c of ['E', 'W']) standings(lg, c).slice(0, 8).forEach(t => playoffTeams.add(t.tid)); // a season not played here
  const lot = st.filter(t => !playoffTeams.has(t.tid));
  const lottery = lot.map(t => t.tid);
  const rest = st.filter(t => playoffTeams.has(t.tid)).map(t => t.tid);
  let entrants = [...lottery], weights: number[] = [], draws = 0, text = '', kind: Lottery['kind'] = 'draw';
  const w = (tab: number[]) => lottery.map((_, i) => tab[i] ?? Math.max(1, tab[tab.length - 1] ?? 1));
  if (Y < 1985) {
    const worstE = st.find(t => t.conf === 'E')?.tid, worstW = st.find(t => t.conf === 'W')?.tid;
    kind = 'coin';
    entrants = [worstE, worstW].filter(Boolean) as string[];
    weights = entrants.map(() => 1); draws = entrants.length;
    text = entrants.length === 2 ? `Coin flip between the worst teams of each conference: ${lg.teams[entrants[0]].abbr} and ${lg.teams[entrants[1]].abbr}. The winner picks first, the loser second.` : 'Coin flip.';
  } else if (Y < 1987) {
    weights = lottery.map(() => 1); draws = lottery.length;
    text = `Lottery: all ${lottery.length} non-playoff teams have equal odds for every spot.`;
  } else if (Y < 1990) {
    weights = lottery.map(() => 1); draws = 3;
    text = 'Lottery: the top 3 picks are drawn with equal odds, the rest go by record.';
  } else if (Y < 1994) {
    weights = lottery.map((_, i) => lottery.length - i); draws = 3;
    text = 'Weighted lottery: top 3 picks, the worst team has the most balls.';
  } else if (Y < 2019) {
    weights = w(LOTTO_1994); draws = 3;
    text = 'Weighted lottery: the top 3 picks are drawn, the rest go by record (a team can drop at most 3 spots).';
  } else {
    weights = w(LOTTO_2019); draws = 4;
    text = 'Flattened lottery: the top 4 picks are drawn, the three worst teams each have a 14% chance at No. 1.';
  }
  // odds of every final slot, by simulation (separate generator: does not touch the league's randomness)
  const n = lottery.length;
  const odds = lottery.map(() => new Array(n).fill(0));
  const sim = new Rng(Y * 7919 + n);
  const N = 20000;
  for (let k = 0; k < N; k++) {
    const res = drawOrder(lottery, entrants, weights, draws, sim);
    res.forEach((tid, pos) => { odds[lottery.indexOf(tid)][pos] += 1 / N; });
  }
  return { kind, text, teams: lot.map(t => ({ tid: t.tid, w: t.w, l: t.l })), entrants, weights, draws, odds, rest, drawn: false };
}
function drawOrder(lottery: string[], entrants: string[], weights: number[], draws: number, rng: Rng) {
  const pool = [...entrants], w = [...weights];
  const top: string[] = [];
  for (let i = 0; i < draws && pool.length; i++) {
    const idx = rng.weighted(w);
    top.push(pool[idx]); pool.splice(idx, 1); w.splice(idx, 1);
  }
  return [...top, ...lottery.filter(t => !top.includes(t))];
}

/**
 * While the lottery result is revealed from the bottom: for every team not shown yet, the chance of each
 * slot still open, given the slots already shown (simulated draws that agree with what has been shown).
 */
export function lotteryLeft(lg: League, shown: number): { tid: string; p: Record<number, number> }[] {
  const L = lg.draftDay?.lotto;
  if (!L?.result) return [];
  const lottery = L.teams.map(t => t.tid), n = L.result.length, k = n - shown;
  const fixed = L.result.slice(k);
  const left = L.result.slice(0, k);
  const cnt: Record<string, Record<number, number>> = Object.fromEntries(left.map(t => [t, {}]));
  const sim = new Rng((lg.draftDay!.year * 31 + shown) * 7919);
  let ok = 0;
  for (let it = 0; it < 60000 && ok < 3000; it++) {
    const r = drawOrder(lottery, L.entrants, L.weights, L.draws, sim);
    if (fixed.some((t, i) => r[k + i] !== t)) continue;
    ok++;
    for (let i = 0; i < k; i++) { const c = cnt[r[i]]; if (c) c[i + 1] = (c[i + 1] ?? 0) + 1; }
  }
  return left.map(t => ({ tid: t, p: Object.fromEntries(Object.entries(cnt[t]).map(([s, v]) => [+s, v / Math.max(1, ok)])) }))
    .sort((a, b) => lottery.indexOf(a.tid) - lottery.indexOf(b.tid));
}

/** Draw the lottery and fix the draft order. */
export function lotteryDraw(lg: League) {
  if ((lg as any).online?.role === 'player') return;   // online, only the host moves the draft on (a member's screen just follows)
  const d = lg.draftDay;
  if (!d || !d.lotto || d.lotto.drawn) return;
  if (d.exp && !d.exp.done) expAdvance(lg, 'all');
  const rng = rngOf(lg);
  const L = d.lotto;
  const lottery = L.teams.map(t => t.tid);
  const res = drawOrder(lottery, L.entrants, L.weights, L.draws, rng);
  L.drawn = true; L.result = res;
  gmBaseline(lg);                      // GM of the Year: the outlook right after the lottery
  const sum = lg.history[lg.history.length - 1];
  const r1 = [...res, ...L.rest];
  const r2 = [...lottery, ...L.rest];
  const insert = (order: string[], afterLotto: number) => {
    const out = [...order];
    [...d.newTeams].sort((a, b) => (EXP_SLOT[a] ?? 99) - (EXP_SLOT[b] ?? 99)).forEach(t => {
      const slot = Math.min(out.length, (EXP_SLOT[t] ?? afterLotto + 1) - 1);
      out.splice(slot, 0, t);
    });
    return out;
  };
  const o1 = insert(r1, Math.min(L.draws, res.length)), o2 = insert(r2, 0);
  d.order = [...o1.map(orig => ({ orig, round: 1 })), ...o2.map(orig => ({ orig, round: 2 }))].slice(0, d.pool.length);
  // summary text
  const moved = res.slice(0, L.draws).map((tid, i) => ({ tid, from: lottery.indexOf(tid) + 1, to: i + 1 }));
  const jump = moved.filter(m => m.from > m.to).sort((a, b) => (b.from - b.to) - (a.from - a.to))[0];
  sum.lottery = !res.length ? L.text : L.kind === 'coin' && res.length >= 2
    ? `Coin flip: ${lg.teams[L.entrants[0]].abbr} vs ${lg.teams[L.entrants[1]].abbr}, won by ${lg.teams[res[0]].abbr} (No. 1), ${lg.teams[res[1]].abbr} – No. 2.`
    : `${L.text} The ${lg.teams[res[0]].name} won No. 1 (${ord(lottery.indexOf(res[0]) + 1)}-worst team)${jump && jump.tid !== res[0] ? `; ${lg.teams[jump.tid].abbr} jumped from ${jump.from} to ${jump.to}` : ''}.`;
  d.lottery = sum.lottery;
  if (res[0]) sum.notes.push(`First pick: ${lg.teams[res[0]].name} (${ord(lottery.indexOf(res[0]) + 1)}-worst team).`);
  lg.news.push({ s: d.year, t: `${d.year} draft lottery. ${sum.lottery}` });
  // the order is set: swap rights and less-favourable conveyances are settled now
  settlePickRights(lg, d.year);
  d.stage = 'draft';
  save(lg, rng);
  if (!d.order.length) finishDraft(lg);
}

/** The pick on the clock, or null when the draft is over. */
export function draftOnClock(lg: League) {
  const d = lg.draftDay;
  if (!d || d.done || (d.stage ?? 'draft') !== 'draft' || d.idx >= d.order.length || !d.pool.length) return null;
  const o = d.order[d.idx];
  return { pick: d.idx + 1, round: o.round, orig: o.orig, tid: pickOwner(lg, d.year, o.round, o.orig) };
}

/** AI's choice for a team from the current board. */
export function draftSuggest(lg: League, tid: string) {
  const d = lg.draftDay!;
  const mine = myBoardPick(lg, tid, d.year, d.pool);
  if (mine) return mine;
  const rng = rngOf(lg);
  const best = pickBest(lg, d.pool.map(pid => lg.players[pid]), lg.teams[tid], d.year, rng);
  return best?.id;
}
/** A person's own board for this class (null if he made none). */
export function myBoard(lg: League, tid: string | null | undefined, year: number): string[] | null {
  const b = tid ? lg.teams[tid]?.mgmt?.board : null;
  return b && b.year === year && b.order.length ? b.order : null;
}
/** The best player still there on his own board. */
function myBoardPick(lg: League, tid: string, year: number, pool: string[]) {
  const b = myBoard(lg, tid, year);
  return b?.find(pid => pool.includes(pid)) ?? null;
}

/** Make the pick on the clock: pid chosen by hand, otherwise the team's own board. */
export function draftPick(lg: League, pid?: string) {
  const d = lg.draftDay;
  const on = draftOnClock(lg);
  if (!d || !on) return;
  const rng = rngOf(lg);
  const Y = d.year;
  const team = lg.teams[on.tid];
  // chosen by hand – or the team's own board (a person's board first, if he made one)
  const own = !pid ? myBoardPick(lg, on.tid, Y, d.pool) : null;
  const best = pid && d.pool.includes(pid) ? lg.players[pid] : own ? lg.players[own] : pickBest(lg, d.pool.map(x => lg.players[x]), team, Y, rng);
  d.pool = d.pool.filter(x => x !== best.id);
  delete best.prospect;
  best.draft!.pick = on.pick; best.draft!.round = on.round; best.draft!.tid = on.tid;
  best.tid = on.tid;
  best.contract = rookieContract(on.pick, on.round, Y);
  // draft-and-stash: real debut years later
  const fr = firstRealSeason(best.id);
  const debut = fr !== undefined ? fr + (best.shift ?? 0) : undefined;
  if (debut && debut > Y + 1 && lg.destiny >= 0.5) {
    (best as any).stash = debut;
    best.tid = null;
    (best as any).rights = on.tid;
  } else addRoster(team.roster, best.id);
  addTx(best, Y, `Drafted in ${Y}: No. ${on.pick} (round ${on.round}), ${team.name}${on.tid !== on.orig ? ` (pick via ${lg.teams[on.orig].abbr})` : ''}${(best as any).stash ? ' – stays overseas for now' : ''}`, 999);
  d.picks.push({ pick: on.pick, round: on.round, pid: best.id, tid: on.tid, realPick: best.draft!.realPick, realTid: best.draft!.realTid, ...(on.tid !== on.orig ? { via: on.orig } : {}) });
  d.idx++;
  // draft-day offers for a pick that has now been made are off the table
  if (lg.proposals?.length) lg.proposals = lg.proposals.filter(pr => pr.draftAt === undefined || pr.draftAt >= d.idx);
  save(lg, rng);
  if (!draftOnClock(lg)) finishDraft(lg);
}

/** Skip ahead: 'one' pick, 'user' = until the user's team is on the clock, 'all' = to the end (AI picks for everyone). */
export function draftAdvance(lg: League, mode: 'one' | 'user' | 'all') {
  if ((lg as any).online?.role === 'player') return;   // online, only the host moves the draft on (a member's screen just follows)
  let n = 0;
  const d = lg.draftDay;
  if (d && mode === 'all') {
    if (d.exp && !d.exp.done) expAdvance(lg, 'all');
    if (d.lotto && !d.lotto.drawn) lotteryDraw(lg);
  }
  while (true) {
    const on = draftOnClock(lg);
    if (!on) break;
    // a person's pick: stop, and hand the controls to that team (hot seat)
    if (mode !== 'all' && isHuman(lg, on.tid)) { handTo(lg, on.tid); aiDraftOffers(lg, rngOf(lg)); break; }
    // a computer team on the clock may call a person further down first (trade down): the draft waits for the answer
    if (mode !== 'all' && aiDraftOffers(lg, rngOf(lg))) break;
    // a pick on the clock may change hands first (trade up / trade down)
    if (!isHuman(lg, on.tid) && aiDraftTrade(lg, rngOf(lg))) {
      const now = draftOnClock(lg);
      if (now && mode !== 'all' && isHuman(lg, now.tid)) { handTo(lg, now.tid); break; }
    }
    draftPick(lg);
    n++;
    if (mode === 'one') break;
  }
  return n;
}

export function finishDraft(lg: League) {
  const d = lg.draftDay!;
  if (d.done) return;
  const Y = d.year;
  const sum = lg.history[lg.history.length - 1];
  // undrafted prospects who played in the NBA in reality join the free-agent pool
  for (const pid of d.pool) {
    const p = lg.players[pid];
    if (H.players[pid].s.length) { delete p.prospect; p.tid = null; }
    else delete lg.players[pid];
  }
  d.pool = [];
  d.done = true;
  sum.draft = d.picks.map(({ round, ...x }) => x);
  if (d.picks.length) {
    const first = lg.players[d.picks[0].pid];
    lg.news.push({ s: Y, t: `${Y} draft: No. 1 – ${tagOf(first, Y + 1)}, ${lg.teams[d.picks[0].tid].abbr}.` });
    pushFeed(lg, { k: 'draft', lvl: 2, pid: first.id, tid: d.picks[0].tid, title: `${first.name} goes No. 1`, text: `The ${lg.teams[d.picks[0].tid].name} make him the first pick of the ${Y} draft.` });
  }
  ensurePicks(lg);
}

/** The whole draft at once (simulations and tests). */
export function runDraftPhase(lg: League) {
  if (!lg.draftDay || lg.draftDay.year !== lg.season) initDraft(lg);
  draftAdvance(lg, 'all');
  finishDraft(lg);
}


/** Draft board: blend of consensus (the real draft slot) and the team's own projection. */
function pickBest(lg: League, pool: Player[], team: Team, Y: number, rng: Rng) {
  // the team's own board (talent, scouting, needs) – a little room for a last-minute change of heart
  let best = pool[0], bestV = -1e9;
  for (const p of pool) {
    const v = boardScore(lg, p, team, Y) + 0.25 * rng.normal();
    if (v > bestV) { bestV = v; best = p; }
  }
  return best;
}

// ------------------------------------------------------------ free agency
/** Asking price falls as free agency goes on (stage 1 → 3; in season like stage 3). */
const STAGE_MULT = [1, 1, 0.85, 0.7, 0.7];
const STAGE_SIGN = [0, 0.4, 0.7, 1, 1];      // chance a player with an offer signs in this stage's wave
const STAGE_TRADE = [0, 2.4, 2.0, 1.6, 1.0];  // AI trade-talk intensity
const capLimit = (N: number) => (N < 1985 ? 1.3 : 1.0);
/** With a hard cap, other teams' free agents can be signed only while the payroll stays within this share of the cap;
 * above it (up to the hard cap) only minimum deals and a team's own players (re-signing, matching, extensions). */
export const FA_CAP = 1.1;
/** How far a team may go signing someone else's free agent (the old soft cap when the league has no hard cap). */
const ceiling = (lg: League, N: number) => (hardCap(lg) < Infinity ? Math.min(hardCap(lg), FA_CAP) : capLimit(N));
/** A team's room for free agents: payroll now, what its open offers would add, and the limit for other teams' free agents. */
export function faBudget(lg: League, tid: string) {
  const N = lg.season, pay = payroll(lg, tid);
  const offers = (lg.offers ?? []).filter(o => o.tid === tid);
  const open = offers.reduce((a, o) => a + o.sal, 0);
  return { pay, open, limit: ceiling(lg, N), hard: hardCap(lg), room: ceiling(lg, N) - pay, after: ceiling(lg, N) - pay - open };
}
/** Mid-level exception (from 1995): what a team over the cap may pay one free agent per summer. */
const MLE = 0.1;
/** Salary floor: teams below it spend more freely in free agency and fill the gap with one-year deals. */
const FLOOR = 0.9;

/**
 * After the draft: retirements, development, re-signings, arrivals, the new
 * season number, and free agency opens (stage 1). The user's expiring players
 * get an exclusive re-signing window during stage 1.
 */
export function enterFreeAgency(lg: League) {
  lg.offers = []; // last season's open offers are off the table
  offDevelop(lg); // (retirements and development, if the offseason steps were skipped)
  if (lg.draftDay && !lg.draftDay.done) { draftAdvance(lg, 'all'); finishDraft(lg); }
  const rng = rngOf(lg);
  const Y = lg.season;
  const N = Y + 1;
  // extensions signed during the season replace the old contracts now
  for (const p of Object.values(lg.players)) {
    if (p.ext && p.tid && p.contract.exp <= Y) { p.contract = { sal: p.ext.sal, exp: p.ext.exp, ...(p.ext.opt ? { opts: optsFor(p.ext.opt, p.ext.exp) } : {}) }; addTx(p, N, `Extension with ${lg.teams[p.tid].name} kicks in: ${pct(p.ext.sal)} per season through ${p.ext.exp}`, -2); }
    delete p.ext;
  }
  const optLog: FreeAgency['log'] = [];
  const decisions: NonNullable<FreeAgency['decisions']> = [];
  processOptions(lg, rng, optLog, decisions);
  const pending = contracts(lg, rng, optLog, decisions);
  // this year's draft picks of people's teams: sign them to their rookie deals, or let them go
  for (const p of Object.values(lg.players)) {
    if (!p.tid || p.draft?.year !== Y || !isHuman(lg, p.tid) || p.retired) continue;
    const t = lg.teams[p.tid];
    decisions.push({ pid: p.id, kind: 'rookie', rec: p.draft.round === 1 || worthKeeping(lg, p, p.contract.sal, N, t.strategy), sal: p.contract.sal, tid: p.tid });
  }
  arrivals(lg, rng);
  lg.season = N;
  updateStrategies(lg);
  // team names / conferences follow history (relocations, renames, realignment)
  const si = seasonInfo(N);
  for (const [tid, t] of Object.entries(si.teams)) {
    const team = lg.teams[tid];
    if (!team) continue;
    if (team.name !== t.name) lg.news.push({ s: N, t: `The ${team.name} are now the ${t.name}.` });
    team.name = t.name; team.abbr = t.abbr; team.conf = t.conf;
  }
  lg.dead = (lg.dead ?? []).filter(d => d.exp >= N);
  lg.phase = 'freeagency';
  refreshPlans(lg); // the summer plan counts the team's own free agents it holds the rights to
  archiveFa(lg, N - 1);
  lg.bidLog = {};   // (after the archive: it keeps last summer's offers and reasons)
  lg.fa = { stage: 0, pending, mle: [], log: optLog, decisions, sheets: [] };
  ensurePicks(lg);
  checkRosters(lg);
  lg.news.push({ s: N, t: `Free agency opens (for the ${seasonLabelOf(N)} season).` });
  const kept = optLog.filter(x => x.kind === 'resign' && !x.user && x.pid && bpmOf(lg.players[x.pid].z) > 1).sort((a, b) => bpmOf(lg.players[b.pid!].z) - bpmOf(lg.players[a.pid!].z));
  for (let i = 0; i < kept.length; i += 10) lg.news.push({ s: N, t: `Re-signed before free agency: ${kept.slice(i, i + 10).map(x => `${tagOf(lg.players[x.pid!], N)} (${lg.teams[x.tid!].abbr}, ${Math.round((x.exp! - N + 1))} yr)`).join(', ')}.` });
  save(lg, rng);
}

/** The team a free agent comes from: the club holding his rights, or the last one he played for. */
export function prevTeam(p: Player): string {
  if (p.bird) return p.bird;
  if (p.rfa) return p.rfa;
  if (p.tid) return p.tid;
  for (let i = p.career.length - 1; i >= 0; i--) if (p.career[i].tid) return p.career[i].tid!;
  return '';
}
/** Keep last summer's free-agency moves in a compact form for the history screens. */
function archiveFa(lg: League, S: number) {
  const fa = lg.fa;
  if (!fa) return;
  const KEEP = new Set(['sign', 'resign', 'match', 'sheet']);
  const rows: NonNullable<League['faHist']>[number] = [];
  for (const x of fa.log) {
    if (!x.pid || !x.tid || !KEEP.has(x.kind) || (x.kind === 'sheet' && x.desc?.includes('awaiting'))) continue;
    const p = lg.players[x.pid]; if (!p) continue;
    const o = p.ovrHist.find(h => h[0] === S) ?? p.ovrHist[p.ovrHist.length - 1];
    const b = lg.bidLog?.[x.pid]?.s === S ? lg.bidLog[x.pid].bids : [];
    rows.push([x.pid, x.kind, x.tid, x.from ?? '', Math.round((x.sal ?? 0) * 1000) / 1000, x.exp ?? S, o ? shownFromRaw(o[1]) : 0, ageIn(p, S),
      faReason(lg, x, S), b.slice().sort((u, v) => v.sal - u.sal).slice(0, 8).map(u => [u.tid, Math.round(u.sal * 1000) / 1000, u.yrs] as [string, number, number])]);
  }
  (lg.faHist ??= {})[S] = rows;
}

const seasonLabelOf = (s: number) => `${s - 1}–${String(s).slice(2)}`;

/**
 * The market sets the price. Before each wave every free agent who is not a max player looks at who could pay him:
 * the teams with room (and roster spots) – after the better free agents ahead of him have taken their share – and his
 * own team (Bird rights). He asks about what the second-best bidder could pay (one team alone has the leverage, so
 * a little less), never more than his value; with several teams able to pay it, a little more. Max players ask for
 * the max regardless.
 */
/**
 * The team with his Bird rights can offer more than anyone else (a year more, bigger raises) – worth about a tenth of
 * the deal to him; together with knowing the place it keeps most good players at home unless another team is clearly
 * better for him. The same edge for people's teams and the computer's. (Worth 0.07: at 0.1 nearly every good free
 * agent who reached the market went home.)
 */
const birdEdge = (p: Player, tid: string) => (p.bird === tid ? 0.07 : 0);
/** How far a thin market can bring a free agent's expectation down in each wave (share of his value). */
const MKT_FLOOR = [1, 0.85, 0.75, 0.6];
export function readMarket(lg: League) {
  const fa = lg.fa;
  if (!fa || fa.stage < 1 || fa.stage > 3) return;
  const N = lg.season, stage = fa.stage, hc = hardCap(lg), lim = ceiling(lg, N), pre = N < 1985;
  const teams = activeTeams(lg);
  const room = new Map(teams.map(t => [t.tid, lim - payroll(lg, t.tid)]));
  const spots = new Map(teams.map(t => [t.tid, ROSTER_MAX - t.roster.length]));
  const mle = new Set(fa.mle ?? []);
  fa.mkt = {}; fa.mktN = {};
  const pool = Object.values(lg.players).filter(p => isFreeAgent(lg, p) && !maxPlayer(p, N)).sort((a, b) => askingSalary(b, N) - askingSalary(a, N)).slice(0, 160);
  for (const p of pool) {
    const value = askingSalary(p, N) * STAGE_MULT[stage], max = maxSalary(p, N), floor = vetMin(p, N);
    if (value <= floor * 1.05) continue; // minimum players: nothing to read
    const can: { tid: string; amt: number }[] = [];
    for (const t of teams) {
      if ((spots.get(t.tid) ?? 0) <= 0 || refuses(p, t.tid)) continue;
      let amt = room.get(t.tid)!;
      if (p.bird === t.tid) amt = Math.max(amt, Math.min(hc, pre ? 1.6 : 1.5) - payroll(lg, t.tid));  // Bird rights
      if (amt < value * 0.5 && hc === Infinity && N >= 1995 && !mle.has(t.tid)) amt = Math.max(amt, MLE);  // the exception
      if (amt >= floor * 1.5) can.push({ tid: t.tid, amt: Math.min(max, amt) });
    }
    can.sort((a, b) => b.amt - a.amt);
    const atValue = can.filter(c => c.amt >= value).length;
    const second = can.length >= 2 ? can[1].amt : can.length ? can[0].amt * 0.85 : floor;
    // his own team holds his Bird rights and can pay him: it keeps him at his value – the market does not pull him down
    const own = p.bird ? can.find(c => c.tid === p.bird && c.amt >= value) : undefined;
    let price = own ? value : Math.min(value * (atValue >= 3 ? 1.08 : 1), second);
    // a thin market lowers what he expects, but only so far in each wave (he would rather wait for the next one)
    price = Math.max(price, value * MKT_FLOOR[stage]);
    price = Math.max(floor, Math.min(max, price));
    fa.mkt[p.id] = Math.round(price * 10000) / 10000; fa.mktN[p.id] = atValue;
    // where he will most likely sign: his own team if it can keep him (over the cap, Bird rights), else where the most room is
    const buyer = own ?? can[0];
    if (buyer) { const t = buyer.tid; if (!own) room.set(t, room.get(t)! - price); spots.set(t, spots.get(t)! - 1); }
  }
}
/** What he expects this wave: the market's read (non-max players), else his value lowered by the wave. */
export function marketAsk(lg: League, p: Player, stage: number) {
  const N = lg.season;
  if (maxPlayer(p, N)) return maxSalary(p, N);
  return (stage <= 3 && lg.phase === 'freeagency' ? lg.fa?.mkt?.[p.id] : undefined) ?? askingSalary(p, N) * STAGE_MULT[stage];
}

/** The salary a free agent wants from a team right now. */
/** What he asks from this team; with `years`, for a deal of that length (see lengthPrice). */
export function faDemand(lg: League, p: Player, tid: string, years?: number, opt?: OptKind | null) {
  const N = lg.season;
  const stage = lg.phase === 'freeagency' ? Math.max(1, Math.min(3, lg.fa?.stage ?? 3)) : 4;
  if (maxPlayer(p, N)) return maxSalary(p, N); // a max player asks for the max, whatever the team or the wave
  let ask = marketAsk(lg, p, stage);
  // signing late in the season he takes less for the rest of the year – not for years to come: each further year brings
  // him back toward his full price (else a good player cut in winter could be had for five years at a discount)
  if (stage === 4 && years && years > 1) ask = Math.min(maxSalary(p, N), askingSalary(p, N) * Math.min(1, STAGE_MULT[4] + 0.1 * (years - 1)));
  const mult = years ? lengthPrice(p, N, years, Math.min(maxSalary(p, N), askingSalary(p, N))).mult : 1;
  return Math.max(MIN_SAL, Math.min(maxSalary(p, N), ask * (1 - discount(lg, p, tid)) * mult * optMult(opt)));
}

/** Why the team cannot pay this salary, or null. Sets which exception is used. */
export function capCheck(lg: League, tid: string, p: Player, sal: number, reserve = 0): { err: string | null; mle?: boolean } {
  const N = lg.season;
  const t = lg.teams[tid];
  if (t.roster.length >= ROSTER_MAX) return { err: `Roster is full (${ROSTER_MAX}) – release a player first.` };
  const pay = payroll(lg, tid) + reserve; // reserve: room kept for the team's offers it ranked higher
  const room = ceiling(lg, N) - pay;
  const hc = hardCap(lg);
  if (pay + sal > hc + 1e-9 && !(sal <= MIN_SAL * 1.0001 && t.roster.length < ROSTER_MIN)) {
    return { err: `You would exceed the hard cap (${Math.round(hc * 100)}% of the cap): payroll would be ${Math.round((pay + sal) * 100)}%. Shed salary first (trades, releases).` };
  }
  if (sal <= room + 1e-9) return { err: null };
  if (sal <= MIN_SAL * 1.0001) return { err: null };
  const birdMax = Math.min(hc, N < 1985 ? 1.6 : 1.5);
  if (p.bird === tid && pay + sal <= birdMax) return { err: null };
  if (hc === Infinity && N >= 1995 && !(lg.fa?.mle ?? []).includes(tid) && sal <= MLE + 1e-9) return { err: null, mle: true };
  const parts = hc < Infinity
    ? [`Free agents from other teams can be signed only while your payroll stays within ${Math.round(FA_CAP * 100)}% of the cap (you have ${Math.max(0, Math.round(room * 1000) / 10)}% left).`, `Above it – up to the ${Math.round(hc * 100)}% hard cap – only minimum deals and your own players (re-signing, matching an offer sheet, extensions).`]
    : [`Cap space left: ${Math.max(0, Math.round(room * 1000) / 10)}% of the cap.`, 'Over the cap you can only offer a minimum contract' + (N >= 1995 ? `, the mid-level exception (up to ${Math.round(MLE * 100)}% of the cap, once per summer)` : '') + (p.bird === tid ? ' or re-sign your own player (Bird rights)' : '') + '.'];
  return { err: parts.join(' ') };
}

/** The user offers a contract. It goes on the table: he decides at the end of the wave (in the season: the next day). */
export function faOffer(lg: League, pid: string, sal: number, years?: number, opt?: OptKind | null): { ok: boolean; msg: string } {
  const tid = lg.userTid;
  const p = lg.players[pid];
  if (!tid || !p) return { ok: false, msg: 'You have no team.' };
  if (lg.phase !== 'freeagency' && lg.phase !== 'regular') return { ok: false, msg: 'You can sign players in free agency or during the regular season.' };
  if (p.tid || p.retired || p.prospect || (p as any).stash) return { ok: false, msg: `${p.name} is not a free agent.` };
  if (lg.fa?.stage === 0) return { ok: false, msg: 'Finish the contract decisions first – then the market opens.' };
  if (lg.fa && lg.fa.stage > 3 && lg.phase === 'freeagency') return { ok: false, msg: 'Free agency is over – the season starts next.' };
  // another person's free agent in his exclusive window
  if (lg.fa?.stage === 1 && lg.fa.pending.includes(pid) && p.bird && p.bird !== tid) return { ok: false, msg: `${p.name} is negotiating with the ${lg.teams[p.bird]?.name} first.` };
  if (refuses(p, tid)) return { ok: false, msg: `${p.name} asked you for a trade – he wants a fresh start somewhere else.` };
  if (p.cut?.tid === tid && p.cut.s === lg.season) return { ok: false, msg: `You let ${p.name} go this season – he can only come back to you next season.` };
  if (lg.fa?.sheets?.some(x => x.pid === pid)) return { ok: false, msg: `${p.name} already signed an offer sheet – waiting to see if it gets matched.` };
  if (!Number.isFinite(sal)) return { ok: false, msg: 'That is not a salary.' };
  if (sal > maxSalary(p, lg.season) + 1e-9) return { ok: false, msg: `The most you can offer is a max contract: ${(maxSalary(p, lg.season) * 100).toFixed(1)}% of the cap.` };
  sal = Math.max(MIN_SAL, sal);
  const cc = capCheck(lg, tid, p, sal);
  if (cc.err) return { ok: false, msg: cc.err };
  const yrs = Math.max(1, Math.min(5, Math.round(years ?? preferredYears(p, lg.season))));
  if (opt && !optAllowed(lg.season, yrs)) return { ok: false, msg: lg.season < 1990 ? 'Option years came into the league in 1990.' : 'An option goes on the last year of a deal of two years or more.' };
  if (opt && opt !== 'team' && opt !== 'player') opt = null;
  const prev = (lg.offers ?? []).find(o => o.pid === pid && o.tid === tid);
  const prio = prev?.prio ?? (lg.offers ?? []).filter(o => o.tid === tid).reduce((a, o) => Math.max(a, o.prio ?? 0), 0) + 1;
  lg.offers = (lg.offers ?? []).filter(o => !(o.pid === pid && o.tid === tid));
  lg.offers.push({ pid, tid, sal, yrs, s: lg.season, day: lg.day, st: lg.fa?.stage, prio, ...(opt ? { opt } : {}) });
  const need = faDemand(lg, p, tid, yrs, opt);
  const when = lg.phase === 'freeagency' ? 'at the end of this wave' : 'tomorrow';
  return { ok: true, msg: `Offer made: ${yrs} yr${yrs > 1 ? 's' : ''}${opt ? ` (${opt} option on the last year)` : ''} at ${(sal * 100).toFixed(1)}% of the cap. ${p.name} decides ${when}${sal + 1e-9 < need ? ` – it is under his number (${(need * 100).toFixed(1)}%), so he may say no` : ''}.` };
}

/** The order in which a team wants its open offers to go through when the room runs short (first = most wanted). */
export function setOfferOrder(lg: League, tid: string, pids: string[]) {
  for (const o of lg.offers ?? []) if (o.tid === tid) { const i = pids.indexOf(o.pid); o.prio = i < 0 ? 999 : i + 1; }
}
/** A team's open offers, most wanted first. */
export const myOffers = (lg: League, tid: string | null) => (lg.offers ?? []).filter(o => o.tid === tid).sort((a, b) => (a.prio ?? 999) - (b.prio ?? 999));
export const offersOn = (lg: League, pid: string) => (lg.offers ?? []).filter(o => o.pid === pid);
export function withdrawOffer(lg: League, pid: string, tid = lg.userTid) { lg.offers = (lg.offers ?? []).filter(o => !(o.pid === pid && o.tid === tid)); }

/** People's offers to this player that he would take now, with how much he likes each (same scale as the AI offers). */
function humanBids(lg: League, p: Player, rng: Rng, ask: number) {
  const out: { o: FAOfferRec; score: number; mle: boolean }[] = [];
  for (const o of offersOn(lg, p.id)) {
    if (!lg.teams[o.tid]?.active) continue;
    // room is kept for the offers this team ranked higher (still open, for other players) – this one waits if they need it
    const reserve = (lg.offers ?? []).filter(x => x.tid === o.tid && x.pid !== p.id && (x.prio ?? 999) < (o.prio ?? 999) && x.sal > MIN_SAL * 1.0001).reduce((a, x) => a + x.sal, 0);
    if (reserve > 0 && capCheck(lg, o.tid, p, o.sal, reserve).err && !capCheck(lg, o.tid, p, o.sal).err) continue;
    const cc = capCheck(lg, o.tid, p, o.sal);
    if (cc.err) { lg.news.push({ s: lg.season, t: `${lg.teams[o.tid].name}: the offer to ${tagOf(p, lg.season)} no longer fits – ${cc.err}` }); withdrawOffer(lg, p.id, o.tid); continue; }
    const need = faDemand(lg, p, o.tid, o.yrs, o.opt);
    if (o.sal + 1e-9 < need && !(o.sal >= need * 0.93 && rng.chance(0.35))) continue;
    // an option changes what the money is worth to him (a player option more, a team option less)
    out.push({ o, score: offerUtility(lg, p, o.tid, o.sal / optMult(o.opt), ask, o.yrs) + birdEdge(p, o.tid) + 0.06 * rng.normal(), mle: !!cc.mle });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** A person's offer accepted: he signs (or, as another team's restricted free agent, signs the offer sheet). */
function signOffer(lg: League, o: FAOfferRec, mle: boolean): boolean {
  const p = lg.players[o.pid], tid = o.tid, sal = o.sal, yrs = o.yrs, N = lg.season, opt = o.opt;
  const st = lg.fa?.stage ?? 4;
  lg.offers = (lg.offers ?? []).filter(x => x.pid !== o.pid);
  if (p.rfa && p.rfa !== tid && isHuman(lg, p.rfa) && lg.fa) {
    (lg.fa.sheets ??= []).push({ pid: p.id, tid, sal, exp: N - 1 + yrs, st: lg.fa.stage, ...(opt ? { opt } : {}) });
    lg.news.push({ s: N, t: `${tagOf(p, N)} signed an offer sheet with the ${lg.teams[tid].name} – the ${lg.teams[p.rfa].name} can match.` });
    return true;
  }
  if (p.rfa && p.rfa !== tid && aiMatches(lg, p, p.rfa, sal)) {
    const R = p.rfa;
    signWith(lg, p, R, sal, N - 1 + yrs, undefined, opt);   // matching means the same terms, the option too
    lg.fa?.log.push({ st, kind: 'match', pid: p.id, tid: R, sal, exp: N - 1 + yrs, desc: `matched the ${lg.teams[tid].abbr} offer` });
    lg.news.push({ s: N, t: `${tagOf(p, N)} signed the ${lg.teams[tid].name} offer sheet, but the ${lg.teams[R].name} matched it – he stays with them.` });
    return true;
  }
  const from = prevTeam(p);
  p.tid = tid; addRoster(lg.teams[tid].roster, p.id);
  p.contract = { sal, exp: N - 1 + yrs, ...(opt ? { opts: optsFor(opt, N - 1 + yrs) } : {}) };
  lockTrade(lg, p);
  delete p.rfa; delete p.qo;
  if (mle && lg.fa) lg.fa.mle.push(tid);
  const resign = p.bird === tid;
  delete p.bird;
  if (lg.fa) {
    lg.fa.pending = lg.fa.pending.filter(x => x !== p.id);
    lg.fa.log.push({ st, kind: resign ? 'resign' : 'sign', pid: p.id, tid, from, sal, exp: p.contract.exp, user: true });
  }
  lg.news.push({ s: N, t: `The ${lg.teams[tid].name} ${resign ? 're-signed' : 'signed'} ${tagOf(p, N)}: ${yrs} yr${yrs > 1 ? 's' : ''}${opt ? ` (${opt} option on the last year)` : ''}, ${(sal * 100).toFixed(1)}% of the cap.` });
  return true;
}

/** Offers people made to players who went elsewhere (or retired): gone, with a line in the news. */
function dropDeadOffers(lg: League) {
  for (const o of [...(lg.offers ?? [])]) {
    const p = lg.players[o.pid];
    if (!p || p.tid || p.retired) {
      lg.offers = lg.offers!.filter(x => x !== o);
      if (p && p.tid && p.tid !== o.tid && isHuman(lg, o.tid)) lg.news.push({ s: lg.season, t: `${lg.teams[o.tid].name}: ${tagOf(p, lg.season)} turned down your offer and signed with the ${lg.teams[p.tid].name}.` });
    }
  }
}


/** How people's offers came out at one step (a free-agency wave, a day in the season): kept for the "answers" list. */
export interface OfferOutcome { s: number; day: number; st?: number; tid: string; pid: string; sal: number; yrs: number; res: 'signed' | 'sheet' | 'elsewhere' | 'matched' | 'declined' | 'waiting'; to?: string; under?: boolean }
const snapOffers = (lg: League) => (lg.offers ?? []).filter(o => isHuman(lg, o.tid)).map(o => ({ ...o }));
function noteOutcomes(lg: League, snap: FAOfferRec[], st?: number) {
  if (!snap.length) return;
  const out: OfferOutcome[] = [];
  for (const o of snap) {
    const p = lg.players[o.pid];
    if (!p || !lg.teams[o.tid]) continue;
    let res: OfferOutcome['res'], to: string | undefined;
    if (p.tid === o.tid) res = 'signed';
    else if (lg.fa?.sheets?.some(x => x.pid === o.pid && x.tid === o.tid)) res = 'sheet';
    else if (p.tid) { to = p.tid; res = p.tid === p.rfa || lg.fa?.log.some(x => x.kind === 'match' && x.pid === p.id && x.tid === p.tid) ? 'matched' : 'elsewhere'; }
    else if ((lg.offers ?? []).some(x => x.pid === o.pid && x.tid === o.tid)) res = 'waiting';
    else res = 'declined';
    let under = false;
    try { under = o.sal + 1e-9 < faDemand(lg, p, o.tid, o.yrs); } catch { /* */ }
    out.push({ s: lg.season, day: lg.day, st, tid: o.tid, pid: o.pid, sal: o.sal, yrs: o.yrs, res, to, under });
  }
  (lg as any).offerResults = [...out, ...((lg as any).offerResults ?? [])].slice(0, 300);
}
/** What a team meant to him besides money (his top reasons), kept with each offer for the explanation. */
const whyOf = (lg: League, p: Player, tid: string) => reasons(lg, p, tid).slice(0, 3).map(x => x.t);

/** In the season: each day, free agents answer the offers people made them. */
export function resolveOffersInSeason(lg: League, rng: Rng) {
  if (!lg.offers?.length) return;
  const snap = snapOffers(lg);
  resolveOffersDay(lg, rng);
  noteOutcomes(lg, snap);
}
function resolveOffersDay(lg: League, rng: Rng) {
  for (const pid of [...new Set(lg.offers.map(o => o.pid))]) {
    const p = lg.players[pid];
    if (!p || p.tid || p.retired) continue;
    const bids = humanBids(lg, p, rng, askingSalary(p, lg.season) * STAGE_MULT[4]);
    const hs = new Map(bids.map(x => [x.o.tid, x.score]));
    const all = offersOn(lg, pid).map(o => ({ tid: o.tid, sal: o.sal, yrs: o.yrs, human: true, score: hs.get(o.tid), why: whyOf(lg, p, o.tid), under: !hs.has(o.tid) }));
    if (bids.length) { (lg.bidLog ??= {})[pid] = { s: lg.season, bids: all }; signOffer(lg, bids[0].o, bids[0].mle); }
    else for (const o of offersOn(lg, pid)) {
      lg.news.push({ s: lg.season, t: `${lg.teams[o.tid].name}: ${tagOf(p, lg.season)} turned down your offer of ${(o.sal * 100).toFixed(1)}% of the cap for ${o.yrs} yr${o.yrs > 1 ? 's' : ''}.` });
      withdrawOffer(lg, pid, o.tid);
    }
  }
  dropDeadOffers(lg);
}

/** Give up the re-signing rights to one of the user's expiring players. */
export function faRenounce(lg: League, pid: string) {
  if (!lg.fa) return;
  lg.fa.pending = lg.fa.pending.filter(x => x !== pid);
  const p = lg.players[pid];
  if (p) { delete p.bird; lg.fa.log.push({ st: lg.fa.stage, kind: 'leave', pid, tid: lg.userTid ?? undefined, user: true }); }
}

/** Release a player: half of his remaining salary stays on the books until the contract ends. */
export function faRelease(lg: League, pid: string): { ok: boolean; msg: string } {
  const tid = lg.userTid;
  const p = lg.players[pid];
  if (!tid || !p || p.tid !== tid) return { ok: false, msg: 'This player is not on your team.' };
  if (lg.phase === 'playoffs' || lg.phase === 'draft') return { ok: false, msg: 'You can\'t release players right now.' };
  const t = lg.teams[tid];
  if (lg.phase === 'regular' && t.roster.length <= ROSTER_MIN - 1) return { ok: false, msg: `During the season you must keep at least ${ROSTER_MIN - 1} players.` };
  t.roster = t.roster.filter(x => x !== pid);
  releaseDead(lg, tid, p);
  p.tid = null;
  p.contract = { sal: MIN_SAL, exp: lg.season };
  p.cut = { tid, s: lg.season };   // (no release-and-sign-again for less: he is off this team until next season)
  lg.fa?.log.push({ st: lg.fa.stage, kind: 'release', pid, tid, user: true });
  lg.news.push({ s: lg.season, t: `The ${t.name} released ${tagOf(p, lg.season)}.` });
  return { ok: true, msg: `${p.name} released. Half of his salary stays on the books until his contract ends.` };
}

const pct = (x: number) => `${(x * 100).toFixed(1)}% of the cap`;
const ord = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
/** One free-agency log line as a sentence for the player's history. */
function describeLog(lg: League, x: FreeAgency['log'][number]) {
  const tn = x.tid ? lg.teams[x.tid]?.name ?? x.tid : '';
  const money = x.sal ? `: ${pct(x.sal)}${x.exp ? ` per season through ${x.exp}` : ''}` : '';
  switch (x.kind) {
    case 'sign': return `Signed with ${tn}${money}${x.desc ? ` (${x.desc})` : ''}`;
    case 'resign': return `Re-signed with ${tn}${money}`;
    case 'release': return `Released by ${tn}`;
    case 'leave': return `Became a free agent (${tn}${x.desc ? `, ${x.desc}` : ''})`;
    case 'option': return `${tn}: ${x.desc ?? 'option'}`;
    case 'qo': return x.desc ? `${tn}: ${x.desc}${money}` : `${tn} extended a qualifying offer – restricted free agent${money}`;
    case 'match': return `${tn} ${x.desc ?? 'matched the offer'}${money}`;
    case 'sheet': return `Signed an offer sheet with ${tn}${money}${x.desc ? ` (${x.desc})` : ''}`;
    default: return x.desc ?? '';
  }
}
/** Copy new free-agency log lines into the players' histories. */
export function flushFaLog(lg: League) {
  const fa = lg.fa;
  if (!fa) return;
  for (const x of fa.log.slice(fa.flushed ?? 0)) {
    if (!x.pid || !lg.players[x.pid]) continue;
    if (x.kind === 'sheet' && x.desc?.includes('awaiting')) continue;
    // summer lines are filed under the coming season, before its games; in-season ones by their stage marker
    addTx(lg.players[x.pid], lg.season, describeLog(lg, x), lg.phase === 'freeagency' ? -1 : 500);
  }
  fa.flushed = fa.log.length;
}
export { describeLog };

/** Stage 0: the user's choice on a team option or qualifying offer (true = keep / tender). */
export function faDecide(lg: League, pid: string, choice: boolean) {
  const d = lg.fa?.decisions?.find(x => x.pid === pid);
  if (d && lg.fa!.stage === 0) d.choice = choice;
}

/** End of stage 0: apply the user's decisions (the GM's recommendation where he made none). */
function applyDecisions(lg: League) {
  const fa = lg.fa!;
  const N = lg.season;
  for (const d of fa.decisions ?? []) {
    const p = lg.players[d.pid];
    const keep = d.choice ?? d.rec;
    // a team option traded to another person's team: that team decides (its choice, or its GM's)
    if (d.kind === 'team' && p.tid && p.tid !== (d.tid ?? lg.userTid) && isHuman(lg, p.tid)) {
      if (d.choice === undefined) d.rec = worthKeeping(lg, p, p.contract.sal, N, lg.teams[p.tid].strategy);
      d.tid = p.tid;
    }
    const tid = d.tid ?? lg.userTid;
    // traded away before the decisions were confirmed: the option went with him, and his new team decides
    if (d.kind === 'team' && p.tid && p.tid !== tid) {
      const t = lg.teams[p.tid];
      aiTeamOption(lg, t, p, N - 1, fa.log, () => payroll(lg, t.tid));
      if (p.contract.exp === N - 1) { t.roster = t.roster.filter(x => x !== p.id); p.tid = null; }
      continue;
    }
    if (d.kind === 'rookie') {
      // not signed: he leaves without a contract (no money on the books) and is a free agent
      if (!keep && p.tid === tid) {
        lg.teams[tid].roster = lg.teams[tid].roster.filter(x => x !== p.id);
        p.tid = null; p.contract = { sal: MIN_SAL, exp: N - 1 }; p.noRfa = true; p.cut = { tid: tid!, s: N };
        fa.log.push({ st: 0, kind: 'release', pid: p.id, tid, desc: 'draft pick not signed', user: true });
      }
      continue;
    }
    if (d.kind === 'team') {
      if (keep) {
        p.contract.opts = (p.contract.opts ?? []).filter(o => o.s !== N);
        fa.log.push({ st: 0, kind: 'option', pid: p.id, tid: tid!, desc: 'you exercised the team option', user: true });
      } else if (tid && p.tid === tid) {
        // declined: an unrestricted free agent – the team keeps his Bird rights
        lg.teams[tid].roster = lg.teams[tid].roster.filter(x => x !== p.id);
        p.tid = null; p.bird = tid; p.noRfa = true;
        p.contract = { sal: p.contract.sal, exp: N - 1 };
        fa.log.push({ st: 0, kind: 'option', pid: p.id, tid, desc: 'you declined the team option', user: true });
      }
    } else if (keep) {
      p.rfa = tid!; p.qo = d.sal;
      fa.log.push({ st: 0, kind: 'qo', pid: p.id, tid: tid!, sal: d.sal, user: true });
    } else {
      delete p.bird;
      fa.log.push({ st: 0, kind: 'leave', pid: p.id, tid: tid!, desc: 'no qualifying offer', user: true });
    }
  }
  fa.decisions = [];
}

const NEWS_BPM = -0.5; // every rotation-level signing makes the news

function signWith(lg: League, p: Player, tid: string, sal: number, exp: number, rng?: Rng, opt?: OptKind) {
  p.tid = tid; addRoster(lg.teams[tid].roster, p.id);
  p.contract = rng ? vetContract(p, lg.season, sal, exp - lg.season + 1, rng) : { sal, exp, ...(opt ? { opts: optsFor(opt, exp) } : {}) };
  lockTrade(lg, p);
  delete p.bird; delete p.rfa; delete p.qo; delete p.cut;
}

/**
 * A good player left without a team once free agency is over (bought out, released) is not a bargain for whoever
 * is short a man: the AI teams that can pay most of his ask bid, and he takes the offer he likes best.
 */
export function lateMarket(lg: League, rng: Rng) {
  const N = lg.season;
  const pool = Object.values(lg.players).filter(p => isFreeAgent(lg, p) && !p.rfa && askingSalary(p, N) > MIN_SAL * 2.5)
    .sort((a, b) => playerValue(b, N) - playerValue(a, N));
  for (const p of pool) {
    // a star nobody had room for: a team makes the room (trading or releasing contracts it can do without)
    const best = bestBid(lg, p, rng, undefined, shownOvr(p.z, p.id) >= 82);
    if (!best) continue;
    const from = prevTeam(p);
    delete p.cut;
    if (best.cut) waive(lg, best.t, best.cut, lg.phase === 'regular' ? 5 : 4);
    signWith(lg, p, best.t.tid, best.sal, N - 1 + best.yrs, rng);
    const desc = `${p.contract.exp - N + 1} yrs, ${Math.round(best.sal * 1000) / 10}% of the cap`;
    lg.fa?.log.push({ st: lg.phase === 'regular' ? 5 : 4, kind: 'sign', pid: p.id, tid: best.t.tid, from, sal: best.sal, exp: p.contract.exp, desc: 'late free agent' });
    if (!lg.fa) addTx(p, N, `Signed with ${best.t.name}: ${desc}`, -1);
    if (bpmOf(p.z) > NEWS_BPM) lg.news.push({ s: N, t: `${tagOf(p, N)} signs with the ${best.t.name} (${desc}).` });
    feedSigning(lg, p.id, best.t.tid, `Free agency: ${desc}.`);
  }
}

/** A full AI roster makes room for a clearly better player by waiving its least valuable minimum-type contract. */
function cheapCut(lg: League, t: Team, p: Player): Player | null {
  const N = lg.season;
  const c = t.roster.map(pid => lg.players[pid]).filter(x => x.contract.sal <= vetMin(x, N) * 1.6 + 0.006 && !(x.contract.rookie && x.draft?.pick && x.draft.pick <= 30))
    .sort((a, b) => playerValue(a, N, t.strategy) - playerValue(b, N, t.strategy))[0];
  return c && playerValue(c, N, t.strategy) + 0.5 < playerValue(p, N, t.strategy) ? c : null;
}
/**
 * A full roster does not cost a team its own good free agent: it waits its weakest player instead, even one on more
 * than a minimum deal (the rest of his contract stays on the books as dead money) – but never a core player, never a
 * recent first-round pick, and only if the gap is clear and the dead money is not too much.
 */
function ownCut(lg: League, t: Team, p: Player): Player | null {
  const N = lg.season;
  const c = t.roster.map(pid => lg.players[pid]).filter(x => x.id !== p.id && !keeps(lg, t.tid, x) && !(x.contract.rookie && x.draft?.pick && x.draft.pick <= 30 && N - (x.draft.year ?? N) < 2))
    .sort((a, b) => playerValue(a, N, t.strategy) - playerValue(b, N, t.strategy))[0];
  if (!c) return null;
  const dead = c.contract.sal * Math.max(1, c.contract.exp - N + 1);
  return playerValue(c, N, t.strategy) + 1 < playerValue(p, N, t.strategy) && dead <= 0.12 ? c : null;
}
function waive(lg: League, t: Team, x: Player, st: number) {
  t.roster = t.roster.filter(pid => pid !== x.id); releaseDead(lg, t.tid, x); x.tid = null;
  x.contract = { sal: MIN_SAL, exp: lg.season }; x.cut = { tid: t.tid, s: lg.season };
  lg.fa?.log.push({ st, kind: 'release', pid: x.id, tid: t.tid });
}

/** The best offer an AI team (other than `skip`) can still make him: most of his ask, out of real cap room. */
function bestBid(lg: League, p: Player, rng: Rng, skip?: string, clear = false): { t: Team; sal: number; yrs: number; score: number; cut: Player | null } | null {
  const N = lg.season;
  const ask = Math.min(maxSalary(p, N), askingSalary(p, N));
  const yrs = contractYears(p, N, () => rng.next());
  const bids: { t: Team; sal: number; yrs: number; score: number; cut: Player | null; need: boolean; mle: boolean }[] = [];
  for (const t of activeTeams(lg)) {
    if (isHuman(lg, t.tid) || t.tid === skip) continue;
    if (p.cut?.tid === t.tid && p.cut.s === N) continue;
    const cut = t.roster.length >= ROSTER_MAX ? cheapCut(lg, t, p) : null;
    if (t.roster.length >= ROSTER_MAX && !cut) continue;
    const room = ceiling(lg, N) - payroll(lg, t.tid);
    const want = ask * (1 - discount(lg, p, t.tid));
    let sal = Math.min(want, room), need = false, mle = false;
    // over the cap: the mid-level exception (once a summer), if it comes near what he wants
    const canMle = hardCap(lg) === Infinity && N >= 1995 && !(lg.fa?.mle ?? []).includes(t.tid) && payroll(lg, t.tid) + Math.min(MLE, want) <= hardCap(lg);
    if (sal < Math.max(MIN_SAL * 2.5, 0.35 * ask) && canMle && MLE >= 0.35 * ask && MLE > sal) { sal = Math.min(MLE, want); mle = true; }
    else if (sal < Math.max(MIN_SAL * 2.5, 0.35 * ask)) { if (!clear) continue; sal = want; need = true; }
    const flip = yrs <= 2 && playerValue(p, N, t.strategy) / Math.max(MIN_SAL, sal) > 15;
    if (t.strategy === 'rebuild' && ageIn(p, N) > 30 && !flip && !(p.bird === t.tid && keeps(lg, t.tid, p))) continue;
    const vals = t.roster.map(pid => playerValue(lg.players[pid], N, t.strategy)).sort((a, b) => b - a);
    const twelfth = vals[Math.min(vals.length, 12) - 1] ?? 0;
    if (t.roster.length >= ROSTER_MIN && playerValue(p, N, t.strategy) <= twelfth) continue;
    if (!worthKeeping(lg, p, sal, N, t.strategy)) continue;
    const score = offerUtility(lg, p, t.tid, sal, ask, yrs) + birdEdge(p, t.tid) + 0.05 * rng.normal() - (need ? 0.1 : 0);
    bids.push({ t, sal, yrs, score, cut, need, mle });
  }
  bids.sort((a, b) => b.score - a.score);
  for (const b of bids) {
    if (!b.need) { if (b.mle) lg.fa?.mle.push(b.t.tid); return b; }
    if (clearRoom(lg, b.t, () => ceiling(lg, N) - payroll(lg, b.t.tid) - b.sal, worthTo(lg, p, b.t.tid), N, `to make room for ${p.name}`)) return b;
  }
  return null;
}

/** Does the team holding his rights match an offer sheet? */
function aiMatches(lg: League, p: Player, tid: string, sal: number) {
  const t = lg.teams[tid];
  const lim = Math.min(hardCap(lg), lg.season < 1985 ? 1.6 : 1.5);
  // a young star (a max player, or a 88+ OVR at 25 or younger) is always matched when it can be done at all:
  // no team lets a franchise player walk for nothing – it cuts a bench player and clears whatever salary it takes
  const star = !isHuman(lg, tid) && (maxPlayer(p, lg.season) || (shownOvr(p.z, p.id) >= 88 && ageIn(p, lg.season) <= 25));
  if (!star && !worthKeeping(lg, p, sal, lg.season, t.strategy)) return false;
  if (t.roster.length >= ROSTER_MAX) {
    const cut = star ? t.roster.map(id => lg.players[id]).filter(x => x.id !== p.id && !keeps(lg, tid, x)).sort((x, y) => shownOvr(x.z, x.id) - shownOvr(y.z, y.id))[0] : payroll(lg, tid) + sal <= Math.min(hardCap(lg), lg.season < 1985 ? 1.6 : 1.5) ? ownCut(lg, t, p) : null;   // (only if he can be paid at all)
    if (!cut) return false;
    t.roster = t.roster.filter(x => x !== cut.id);
    releaseDead(lg, tid, cut);
    cut.tid = null; cut.cut = { tid, s: lg.season };
    cut.contract = { sal: MIN_SAL, exp: lg.season };
  }
  if (payroll(lg, tid) + sal <= lim) return true;
  // his team builds around him: it makes room rather than lose him
  if (isHuman(lg, tid) || !(star || keeps(lg, tid, p))) return false;
  return clearRoom(lg, t, () => lim - payroll(lg, tid) - sal, star ? Infinity : worthTo(lg, p, tid) * 1.5, lg.season, `to match the offer sheet for ${p.name}`);
}

/** The user answers an offer sheet for his restricted free agent. */
export function faMatch(lg: League, pid: string, match: boolean): { ok: boolean; msg: string } {
  const fa = lg.fa;
  const sh = fa?.sheets?.find(x => x.pid === pid);
  const tid = (sh && lg.players[pid]?.rfa) || lg.userTid;
  if (!fa || !sh || !tid) return { ok: false, msg: 'The offer is gone.' };
  const p = lg.players[pid];
  if (match && lg.teams[tid].roster.length >= ROSTER_MAX) return { ok: false, msg: `Roster is full (${ROSTER_MAX}) – release a player first.` };
  if (match && payroll(lg, tid) + sh.sal > hardCap(lg) + 1e-9) return { ok: false, msg: `Matching would put you over the hard cap (${Math.round(hardCap(lg) * 100)}% of the cap).` };
  fa.sheets = fa.sheets!.filter(x => x !== sh);
  if (match) {
    signWith(lg, p, tid, sh.sal, sh.exp, undefined, sh.opt);
    fa.log.push({ st: fa.stage, kind: 'match', pid, tid, sal: sh.sal, exp: sh.exp, desc: `you matched the ${lg.teams[sh.tid].abbr} offer`, user: true });
    lg.news.push({ s: lg.season, t: `The ${lg.teams[tid].name} matched the ${lg.teams[sh.tid].abbr} offer and keep ${tagOf(p, lg.season)}.` });
    return { ok: true, msg: `${p.name} stays: ${(sh.sal * 100).toFixed(1)}% of the cap through ${sh.exp}.` };
  }
  signWith(lg, p, sh.tid, sh.sal, sh.exp, undefined, sh.opt);
  fa.log.push({ st: fa.stage, kind: 'sheet', pid, tid: sh.tid, sal: sh.sal, exp: sh.exp, desc: 'you did not match the offer' });
  lg.news.push({ s: lg.season, t: `${tagOf(p, lg.season)} joins the ${lg.teams[sh.tid].name} – ${lg.teams[tid].abbr} did not match.` });
  return { ok: true, msg: `${p.name} joins the ${lg.teams[sh.tid].name}.` };
}

/**
 * Offer sheets the user left unanswered: the GM decides. A sheet waits one full wave for its answer – one that
 * arrived in this wave (`fresh`) stays open until the next wave ends (or until the season starts).
 */
function resolveSheets(lg: League, fresh = -1) {
  for (const sh of [...(lg.fa?.sheets ?? [])]) {
    if (sh.st !== undefined && sh.st >= fresh && fresh >= 0) continue;
    const p = lg.players[sh.pid];
    const r = p.rfa ?? lg.userTid;
    faMatch(lg, sh.pid, !!r && aiMatches(lg, p, r, sh.sal));
  }
}

/** End the current stage: the AI signs and trades, then the next stage opens. */
export function faStage(lg: League) {
  const fa = lg.fa;
  if (!fa || fa.stage > 3) return;
  const rng = rngOf(lg);
  const st = fa.stage;
  if (st === 0) { applyDecisions(lg); fa.stage = 1; readMarket(lg); save(lg, rng); return; }
  const snap = snapOffers(lg);   // people's offers going in: how each came out, for the answers list
  if (st === 1) {
    // the league is being run on (a full year, five years): the GM decides on people's own free agents they made no offer to
    if ((lg as any)._auto) fa.pending = Object.values(lg.players).filter(p => p.bird && isHuman(lg, p.bird) && isFreeAgent(lg, p) && !offersOn(lg, p.id).some(o => o.tid === p.bird)).map(p => p.id);
    resolvePending(lg, rng); aiRecallStash(lg, rng);
  }
  // each wave of the market: front offices look at who is out there, who they can afford and who they lost,
  // and decide again whether this is a year to go all in, to tank, or something in between
  updateModes(lg, true);
  aiSignings(lg, rng, st);
  dropDeadOffers(lg);
  for (const o of lg.offers ?? []) {
    const p = lg.players[o.pid];
    const need = faDemand(lg, p, o.tid, o.yrs);
    lg.news.push({ s: lg.season, t: `${lg.teams[o.tid].name}: ${tagOf(p, lg.season)} has not taken your offer (${(o.sal * 100).toFixed(1)}% for ${o.yrs} yr${o.yrs > 1 ? 's' : ''})${o.sal + 1e-9 < need ? ` – he wants ${(need * 100).toFixed(1)}%` : ' yet – he is waiting to see the market'}. It stays on the table.` });
  }
  if (st === 3) reachFloor(lg, rng);
  // sheets from earlier waves are decided now; this wave's wait for their team (the last wave's: until the season)
  resolveSheets(lg, st);
  noteOutcomes(lg, snap, st);
  complyHardCap(lg, rng);
  const before = lg.trades?.length ?? 0;
  aiTradeRound(lg, rng, STAGE_TRADE[st]);
  aiTradeRound(lg, rng, STAGE_TRADE[st] * 0.7);
  for (const rec of (lg.trades ?? []).slice(before)) fa.log.push({ st, kind: 'trade', desc: rec.desc });
  dropStaleProposals(lg);   // signings and trades of this wave: offers built on players who moved are gone
  fa.stage = st + 1;
  if (fa.stage <= 3) readMarket(lg);
  save(lg, rng);
}

/** The user's unhandled expiring players: the GM decides, as for AI teams. */
function resolvePending(lg: League, rng: Rng) {
  const fa = lg.fa!;
  const all = fa.pending;
  for (const h of humans(lg)) {
    fa.pending = all.filter(pid => (lg.players[pid].bird ?? lg.userTid) === h);
    resolvePendingFor(lg, rng, h);
  }
  fa.pending = [];
}
function resolvePendingFor(lg: League, rng: Rng, tid: string) {
  const fa = lg.fa!;
  if (!tid || !fa.pending.length) return;
  const t = lg.teams[tid];
  const N = lg.season;
  let pay = payroll(lg, tid);
  const ranked = [...t.roster, ...fa.pending].map(pid => lg.players[pid]).sort((a, b) => playerValue(b, N, t.strategy) - playerValue(a, N, t.strategy));
  for (const pid of [...fa.pending].sort((a, b) => playerValue(lg.players[b], N, t.strategy) - playerValue(lg.players[a], N, t.strategy))) {
    const p = lg.players[pid];
    // the team made him an offer itself: his answer, not the GM's
    if (offersOn(lg, pid).some(o => o.tid === tid)) {
      const hb = humanBids(lg, p, rng, askingSalary(p, N) * STAGE_MULT[1]).filter(b => b.o.tid === tid);
      if (hb.length) { signOffer(lg, hb[0].o, hb[0].mle); pay = payroll(lg, tid); continue; }
      const o = offersOn(lg, pid).find(o => o.tid === tid)!;
      withdrawOffer(lg, pid, tid);
      fa.log.push({ st: 1, kind: 'leave', pid, tid, desc: 'turned down your offer' });
      lg.news.push({ s: N, t: `${t.name}: ${tagOf(p, N)} turned down your offer (${(o.sal * 100).toFixed(1)}% for ${o.yrs} yr${o.yrs > 1 ? 's' : ''}) and goes to free agency.` });
      delete p.bird;
      continue;
    }
    const ask = askingSalary(p, N);
    const rank = ranked.indexOf(p);
    const worth = playerValue(p, N, t.strategy) / Math.max(MIN_SAL, ask);
    const budget = hardCap(lg); // every team wants to win: own players can be kept up to the hard cap
    if (rank < 9 && worth > 12 && pay + ask <= budget && t.roster.length < ROSTER_MAX && (rank < 3 || rng.chance(0.85))) {
      p.tid = tid; addRoster(t.roster, pid);
      p.contract = vetContract(p, N, ask, contractYears(p, N, () => rng.next()), rng);
      lockTrade(lg, p);
      pay += ask;
      fa.log.push({ st: 1, kind: 'resign', pid, tid, from: tid, sal: ask, exp: p.contract.exp, desc: 'GM decision' });
    } else fa.log.push({ st: 1, kind: 'leave', pid, tid });
    delete p.bird;
  }
  fa.pending = [];
}

/**
 * Salary floor: at the end of free agency, AI teams still under it spend the
 * difference on one-year deals with the best remaining free agents (as real
 * teams far below the cap do, rather than paying the shortfall for nothing).
 */
function reachFloor(lg: League, rng: Rng) {
  const N = lg.season;
  const fa = lg.fa!;
  for (const t of activeTeams(lg)) {
    if (isHuman(lg, t.tid)) continue;
    let pay = payroll(lg, t.tid);
    for (let guard = 0; pay < FLOOR - 0.01 && guard < 6; guard++) {
      const p = Object.values(lg.players).filter(x => isFreeAgent(lg, x) && !x.rfa).sort((a, b) => playerValue(b, N, t.strategy) - playerValue(a, N, t.strategy))[0];
      if (!p) break;
      if (t.roster.length >= ROSTER_MAX) {
        // full roster of cheap players: cut the weakest minimum deal to make room
        const cut = t.roster.map(pid => lg.players[pid]).filter(x => x.contract.sal <= vetMin(x, N) + 0.006 && !x.contract.rookie)
          .sort((a, b) => playerValue(a, N, t.strategy) - playerValue(b, N, t.strategy))[0];
        if (!cut || playerValue(cut, N, t.strategy) >= playerValue(p, N, t.strategy)) break;
        t.roster = t.roster.filter(x => x !== cut.id); releaseDead(lg, t.tid, cut); cut.tid = null;
        pay = payroll(lg, t.tid);
        cut.contract = { sal: MIN_SAL, exp: N };
        fa.log.push({ st: 3, kind: 'release', pid: cut.id, tid: t.tid });
      }
      const sal = Math.min(maxSalary(p, N), Math.max(FLOOR - pay, askingSalary(p, N)), Math.max(FLOOR - pay, ceiling(lg, N) - pay));
      const from = prevTeam(p);
      signWith(lg, p, t.tid, sal, N);
      fa.log.push({ st: 3, kind: 'sign', pid: p.id, tid: t.tid, from, sal, exp: N, desc: '1-year deal to reach the salary floor' });
      pay += sal;
    }
  }
}

/** How much a player would improve the fit of a team's rotation (−0.3 … +0.3). */
const fitBase = new Map<string, number>();
function teamFitGain(lg: League, tid: string, p: Player) {
  const ros = lg.teams[tid].roster.map(pid => lg.players[pid]);
  const key = tid + ros.length + lg.season + (lg.fa?.log.length ?? 0);
  const byB = (a: Player, b: Player) => bpmOf(b.z) - bpmOf(a.z);
  let base = fitBase.get(key);
  if (base === undefined) { if (fitBase.size > 500) fitBase.clear(); base = rosterFit([...ros].sort(byB)); fitBase.set(key, base); }
  const withP = [...ros, p].sort(byB);
  if (!GMFIT.on || withP.indexOf(p) >= 8) return 0;               // not in the rotation: fit does not matter
  return Math.max(-0.3, Math.min(0.3, 0.6 * (rosterFit(withP) - base)));
}

/** One wave of AI signings. Later stages: lower demands, everyone with an offer signs. */
/** The offers AI teams make a free agent in this wave (rnd: the league's randomness, or a neutral one for a preview). */
function teamOffers(lg: League, p: Player, stage: number, rng: { next(): number; normal(): number }, ask: number, yrsOffer: number) {
  const N = lg.season;
  const pre = N < 1985;
  const teams = activeTeams(lg).filter(t => !isHuman(lg, t.tid));
  const fa = lg.fa!;
  const max = maxSalary(p, N);
  const offers: { t: Team; sal: number; score: number; mle: boolean; cut: Player | null; needRoom: boolean }[] = [];
  for (const t of teams) {
    if (refuses(p, t.tid)) continue; // he asked them for a trade
    const cut = t.roster.length >= ROSTER_MAX ? (cheapCut(lg, t, p) ?? (p.bird === t.tid || p.rfa === t.tid ? ownCut(lg, t, p) : null)) : null;
    if (t.roster.length >= ROSTER_MAX && !cut) continue;
    const pay = payroll(lg, t.tid);
    const room = ceiling(lg, N) - pay;
    let sal = 0, mle = false, needRoom = false;
    // a team pays what he asks of it: less where he wants to play, more where he does not
    const dT = discount(lg, p, t.tid);
    const askT = maxPlayer(p, N) ? max : Math.min(max, ask * (1 - dT)); // a max player gets the max from anyone who wants him
    // his own team, and he does not want to stay: it pays the premium only for a player it builds around
    if (dT < -0.2 && p.bird === t.tid && !keeps(lg, t.tid, p)) continue;
    const underFloor = pay < FLOOR;
    if (room >= askT) sal = Math.min(room, max, askT * (1 + (underFloor ? 0.3 : 0.15) * rng.next()));
    // his own team holds his Bird rights: it may go over the cap to keep him (and a core player is worth making room for)
    else if (p.bird === t.tid && pay + askT <= Math.min(hardCap(lg), pre ? 1.6 : 1.5)) sal = askT;
    // (for a core player it offers anyway and makes the room if he picks it)
    else if (p.bird === t.tid && keeps(lg, t.tid, p)) { sal = askT; needRoom = true; }
    else if (ask <= MIN_SAL * 2.5) sal = room >= ask ? Math.max(MIN_SAL, ask) : MIN_SAL;   // over the free-agent limit: the minimum only
    // later in the summer a team can offer what it still has – if that comes close to what he expects now (his market
    // price already fell with the waves); far below it he would rather wait than sign for a fraction of his value
    // (and a star nobody can pay the max any more – an older one above all – takes the biggest room there is: a team
    // with real cap space offers it all on a short deal rather than let a player like that sign elsewhere for less)
    else if (stage >= 2 && room >= Math.max(MLE, (stage >= 3 ? 0.5 : 0.7) * askT)) sal = room;
    else if (hardCap(lg) === Infinity && !pre && N >= 1995 && !fa.mle.includes(t.tid) && (askT <= MLE * 1.35 || (stage >= 2 && MLE >= askT * (stage >= 3 ? 0.55 : 0.75)))) { sal = Math.min(MLE, askT); mle = true; }
    else continue;
    if (!needRoom && pay + sal > hardCap(lg) + 1e-9 && !(t.roster.length < ROSTER_MIN && sal <= MIN_SAL * 1.0001)) continue;
    // a player who fills a hole in the rotation (shooting, a ball-handler, rim protection) is worth more to this team
    const fitD = teamFitGain(lg, t.tid, p);
    const v = playerValue(p, N, t.strategy) * (1 + fitD);
    if (fitD > 0 && room >= askT) sal = Math.min(max, room, sal * (1 + 0.5 * fitD));
    // an all-in team pays up for the missing piece
    if (t.mode === 'allin' && room >= askT) sal = Math.min(max, room, sal * 1.15);
    // only if he would be one of the team's twelve most valuable players
    const vals = t.roster.map(pid => playerValue(lg.players[pid], N, t.strategy)).sort((a, b) => b - a);
    const twelfth = vals[Math.min(vals.length, 12) - 1] ?? 0;
    if (t.roster.length >= ROSTER_MIN && v <= twelfth && !(underFloor && t.roster.length < ROSTER_MAX)) continue;
    // a short deal for a player worth far more than he is paid is an asset even to a rebuilding team: it takes him and
    // trades him at the deadline for picks and young players (the cap room is there to be used)
    const flip = yrsOffer <= 2 && v / Math.max(MIN_SAL, sal) > 15;
    // a rebuilding team does not pay veterans – unless it is one of its own it means to keep (Bird rights)
    if (t.strategy === 'rebuild' && ageIn(p, N) > 30 && sal > MIN_SAL * 2.5 && !flip && !(p.bird === t.tid && keeps(lg, t.tid, p))) continue;
    // a tanking team does not pay veterans – it keeps the cap and the minutes for youth
    // (a star still in his prime is not a veteran to avoid – he is the kind of player a rebuild is for)
    if (t.mode === 'tank' && ageIn(p, N) > 27 && sal > MIN_SAL * 2.5 && !flip && !(shownOvr(p.z, p.id) >= 85 && ageIn(p, N) <= 30) && !(p.bird === t.tid && keeps(lg, t.tid, p))) continue;
    // the player picks the offer he likes best: money against his ask, plus the team's appeal to him
    const score = offerUtility(lg, p, t.tid, sal, ask, yrsOffer) + birdEdge(p, t.tid) + 0.06 * rng.normal();
    offers.push({ t, sal, score, mle, cut, needRoom });
  }
  return offers;
}

/**
 * Free agency, live: which AI teams would make this player an offer right now (salary, years) and how much
 * he likes each one – the market at this moment, before the wave closes.
 */
export function faOffersFor(lg: League, p: Player) {
  const fa = lg.fa;
  if (!fa || lg.phase !== 'freeagency' || !isFreeAgent(lg, p)) return [];
  const N = lg.season, stage = Math.min(3, Math.max(1, fa.stage));
  const ask = marketAsk(lg, p, stage);
  const yrs = contractYears(p, N, () => 0.5);
  return teamOffers(lg, p, stage, { next: () => 0.5, normal: () => 0 }, ask, yrs)
    .map(o => ({ tid: o.t.tid, sal: o.sal, yrs, score: o.score, mle: o.mle, needRoom: o.needRoom, ask }))
    .sort((a, b) => b.score - a.score);
}

function aiSignings(lg: League, rng: Rng, stage: number) {
  const N = lg.season;
  const pre = N < 1985;
  const teams = activeTeams(lg).filter(t => !isHuman(lg, t.tid));
  const fa = lg.fa!;
  const signed: string[] = [];
  const pool = Object.values(lg.players).filter(p => isFreeAgent(lg, p)).sort((a, b) => playerValue(b, N) - playerValue(a, N));
  for (const p of pool) {
    const ask = marketAsk(lg, p, stage);
    const max = maxSalary(p, N);
    const yrsOffer = contractYears(p, N, () => rng.next());
    const offers = teamOffers(lg, p, stage, rng, ask, yrsOffer);
    // offers people made him: he weighs them against the AI teams' and takes the one he likes best
    const hb = humanBids(lg, p, rng, ask);
    // blind bidding: what everyone offered is revealed once he signs
    lg.bidLog ??= {};
    // (with what each team meant to him, for the explanation once he signs)
    const hs = new Map(hb.map(x => [x.o.tid, x.score]));
    lg.bidLog[p.id] = { s: N, bids: [...offers.map(o => ({ tid: o.t.tid, sal: o.sal, yrs: yrsOffer, score: o.score, why: whyOf(lg, p, o.t.tid) })), ...offersOn(lg, p.id).map(o => ({ tid: o.tid, sal: o.sal, yrs: o.yrs, human: true, score: hs.get(o.tid), why: whyOf(lg, p, o.tid), under: !hs.has(o.tid) }))] };
    if (hb.length && hb[0].score >= Math.max(-Infinity, ...offers.map(o => o.score))) {
      const o = hb[0].o;
      signOffer(lg, o, hb[0].mle);
      if (bpmOf(p.z) > NEWS_BPM && p.tid === o.tid) signed.push(`${tagOf(p, N)} → ${lg.teams[o.tid].abbr}`);
      continue;
    }
    if (!offers.length) continue;
    // early on, some players wait for a better market
    if (!rng.chance(STAGE_SIGN[stage] + (offers.length >= 3 ? 0.1 : 0))) continue;
    offers.sort((a, b) => b.score - a.score);
    // his old team (Bird rights) wants him back: it pays what the market pays – it meets the best other offer if it can
    // stay under its Bird limit, and with the edge of his own team that usually keeps him
    const mine = offers.find(o => o.t.tid === p.bird);
    if (mine && offers[0] !== mine && (keeps(lg, mine.t.tid, p) || playerValue(p, N, mine.t.strategy) / Math.max(MIN_SAL, offers[0].sal) > 10)) {
      const top = Math.max(...offers.filter(o => o !== mine).map(o => o.sal));
      if (top > mine.sal && payroll(lg, mine.t.tid) + top <= Math.min(hardCap(lg), pre ? 1.6 : 1.5)) {
        mine.score += offerUtility(lg, p, mine.t.tid, top, ask, yrsOffer) - offerUtility(lg, p, mine.t.tid, mine.sal, ask, yrsOffer);
        mine.sal = top;
        offers.sort((a, b) => b.score - a.score);
      }
    }
    // he picked his own team's offer: now it makes the room (or, if it cannot, he takes the next best)
    while (offers[0]?.needRoom) {
      const x = offers[0], lim = Math.min(hardCap(lg), pre ? 1.6 : 1.5);
      if (clearRoom(lg, x.t, () => lim - payroll(lg, x.t.tid) - x.sal, worthTo(lg, p, x.t.tid), N, `to make room to re-sign ${p.name}`)) { x.needRoom = false; break; }
      offers.shift();
    }
    if (!offers.length) continue;
    const o = offers[0];
    const yrs = yrsOffer;
    const rights = p.rfa;
    if (rights && rights !== o.t.tid) {
      // restricted free agent: an offer sheet the rights team may match
      if (isHuman(lg, rights)) {
        if (!(fa.sheets ??= []).some(x => x.pid === p.id)) {
          fa.sheets.push({ pid: p.id, tid: o.t.tid, sal: o.sal, exp: N - 1 + yrs, st: stage });
          fa.log.push({ st: stage, kind: 'sheet', pid: p.id, tid: o.t.tid, sal: o.sal, desc: `offer sheet for your RFA – awaiting your decision` });
        }
        continue;
      }
      if (aiMatches(lg, p, rights, o.sal)) {
        signWith(lg, p, rights, o.sal, N - 1 + yrs);
        fa.log.push({ st: stage, kind: 'match', pid: p.id, tid: rights, from: rights, sal: o.sal, exp: p.contract.exp, desc: `matched the ${o.t.abbr} offer` });
        if (bpmOf(p.z) > NEWS_BPM) signed.push(`${tagOf(p, N)} stays with ${lg.teams[rights].abbr} (matched the ${o.t.abbr} offer)`);
        continue;
      }
    }
    if (o.mle) fa.mle.push(o.t.tid);
    if (o.cut && o.t.roster.length >= ROSTER_MAX) waive(lg, o.t, o.cut, stage);
    const wasRfa = !!rights && rights !== o.t.tid;
    const from = prevTeam(p);
    signWith(lg, p, o.t.tid, o.sal, N - 1 + yrs, rng);
    fa.log.push({ st: stage, kind: 'sign', pid: p.id, tid: o.t.tid, from, sal: o.sal, exp: p.contract.exp, ...(wasRfa ? { desc: `${lg.teams[rights!].abbr} did not match` } : {}) });
    if (bpmOf(p.z) > NEWS_BPM) signed.push(`${tagOf(p, N)} → ${o.t.abbr}${from && from !== o.t.tid && lg.teams[from] ? ` (from ${lg.teams[from].abbr})` : from === o.t.tid ? ' (re-signed)' : ''}`);
  }
  for (let i = 0; i < signed.length; i += 10) lg.news.push({ s: N, t: `Free agency (wave ${stage}${i ? ', cont.' : ''}): ${signed.slice(i, i + 10).join(', ')}.` });
}

/** Free agency is over: rosters filled and trimmed, schedule made, season begins. */
export function startSeason(lg: League) {
  const rng = rngOf(lg);
  const N = lg.season;
  if (lg.fa && lg.fa.stage <= 3) { while (lg.fa.stage <= 3) faStage(lg); }
  resolveSheets(lg);   // anything still unanswered: the GM decides
  // unsigned restricted free agents play next season on their qualifying offer
  for (const p of Object.values(lg.players)) {
    if (!p.rfa || p.tid || p.retired) continue;
    const t = lg.teams[p.rfa];
    // a full roster does not cost an AI team its restricted free agent: the least valuable player is waived instead
    if (t?.active && !isHuman(lg, t.tid) && t.roster.length >= ROSTER_MAX) {
      const worst = t.roster.map(pid => lg.players[pid]).sort((a, b) => playerValue(a, N, t.strategy) - playerValue(b, N, t.strategy))[0];
      if (worst && playerValue(worst, N, t.strategy) < playerValue(p, N, t.strategy)) {
        t.roster = t.roster.filter(pid => pid !== worst.id); releaseDead(lg, t.tid, worst); worst.tid = null;
        worst.contract = { sal: MIN_SAL, exp: N };
        lg.fa?.log.push({ st: 3, kind: 'release', pid: worst.id, tid: t.tid });
      }
    }
    if (t?.active && t.roster.length < ROSTER_MAX) {
      // nobody sent an offer sheet: an AI team that wants him signs him to a market deal (he has nowhere else to go);
      // only if it won't pay that does he play the year on the qualifying offer
      if (!isHuman(lg, t.tid)) {
        const ask = Math.min(maxSalary(p, N), askingSalary(p, N) * 0.92);
        if (ask > (p.qo ?? MIN_SAL) && worthKeeping(lg, p, ask, N, t.strategy) && (payroll(lg, t.tid) + ask <= hardCap(lg)
          || (keeps(lg, t.tid, p) && clearRoom(lg, t, () => hardCap(lg) - payroll(lg, t.tid) - ask, worthTo(lg, p, t.tid), N, `to make room to re-sign ${p.name}`)))) {
          signWith(lg, p, t.tid, ask, N - 1 + contractYears(p, N, () => rng.next()), rng);
          lg.fa?.log.push({ st: 3, kind: 'resign', pid: p.id, tid: t.tid, from: t.tid, sal: ask, exp: p.contract.exp, desc: 're-signed his restricted free agent' });
          addTx(p, N, `Re-signed with ${t.name} as a restricted free agent: ${Math.round(ask * 1000) / 10}% of the cap through ${p.contract.exp}`, -1);
          continue;
        }
      }
      // a team with room still sends him an offer sheet; his team matches only if it can and wants to
      const bid = !isHuman(lg, t.tid) ? bestBid(lg, p, rng, t.tid) : null;
      if (bid && bid.sal > (p.qo ?? MIN_SAL) * 1.3) {
        if (aiMatches(lg, p, t.tid, bid.sal)) {
          signWith(lg, p, t.tid, bid.sal, N - 1 + bid.yrs);
          lg.fa?.log.push({ st: 3, kind: 'match', pid: p.id, tid: t.tid, from: t.tid, sal: bid.sal, exp: p.contract.exp, desc: `matched the ${bid.t.abbr} offer` });
        } else {
          if (bid.cut) waive(lg, bid.t, bid.cut, 3);
          signWith(lg, p, bid.t.tid, bid.sal, N - 1 + bid.yrs, rng);
          lg.fa?.log.push({ st: 3, kind: 'sign', pid: p.id, tid: bid.t.tid, from: t.tid, sal: bid.sal, exp: p.contract.exp, desc: `${t.abbr} did not match` });
        }
        continue;
      }
      const qo = p.qo ?? MIN_SAL;
      signWith(lg, p, t.tid, qo, N);
      lg.fa?.log.push({ st: 3, kind: 'qo', pid: p.id, tid: t.tid, from: t.tid, sal: qo, exp: N, desc: 'accepted the qualifying offer (1 yr)' });
      if (isHuman(lg, t.tid)) lg.news.push({ s: N, t: `${tagOf(p, N)} accepted the ${t.abbr} qualifying offer (1 yr).` });
    }
  }
  // everyone under the hard cap before the season (after the qualifying offers): dumps, then buyouts
  complyHardCap(lg, rng, true);
  // good players released to get under the cap still have a market: teams with room bid for them
  lateMarket(lg, rng);
  const aiFill: string[] = [];
  for (const t of activeTeams(lg)) {
    const filled: string[] = [];
    const human = isHuman(lg, t.tid);
    while (t.roster.length < ROSTER_MIN) {
      // a person's team is only topped up to the minimum roster, with the best free agent who takes the minimum –
      // the game never spends a person's money for him
      const pool = Object.values(lg.players).filter(p => isFreeAgent(lg, p) && !(p.cut?.tid === t.tid && p.cut.s === N) && (!human || askingSalary(p, N) <= MIN_SAL * 1.5)).sort((a, b) => playerValue(b, N, t.strategy) - playerValue(a, N, t.strategy));
      const best = pool[0];
      if (!best) break;
      best.tid = t.tid; addRoster(t.roster, best.id);
      const fair = human ? MIN_SAL : fillSalary(lg, best, t.tid, N);
      best.contract = { sal: fair, exp: N };
      lockTrade(lg, best);
      filled.push(tagOf(best, N));
      lg.fa?.log.push({ st: 4, kind: 'sign', pid: best.id, tid: t.tid, from: prevTeam({ ...best, tid: null } as Player), sal: fair, exp: N, desc: 'to fill the roster' });
      if (!isHuman(lg, t.tid) && bpmOf(best.z) > NEWS_BPM) aiFill.push(`${tagOf(best, N)} → ${t.abbr}`);
      if (!lg.fa) addTx(best, N, fair > MIN_SAL + 1e-9 ? `Signed with ${t.name}: 1 yr, ${Math.round(fair * 1000) / 10}% of the cap` : `Signed with ${t.name}: minimum deal (1 yr)`, -1);
    }
    const cut: string[] = [];
    // a person's team over the limit is not trimmed for him: the season waits until he does it (rosterProblems)
    while (t.roster.length > ROSTER_MAX && !human) {
      const worst = t.roster.map(pid => lg.players[pid]).sort((a, b) => playerValue(a, N, t.strategy) - playerValue(b, N, t.strategy))[0];
      t.roster = t.roster.filter(pid => pid !== worst.id);
      releaseDead(lg, t.tid, worst);
      worst.tid = null;
      cut.push(tagOf(worst, N));
      addTx(worst, N, `Released by ${t.name} before the season`, -1);
    }
    if (isHuman(lg, t.tid) && (filled.length || cut.length)) {
      lg.news.push({ s: N, t: `${t.name}: ${filled.length ? `roster filled to ${ROSTER_MIN} with ${filled.join(', ')}` : ''}${filled.length && cut.length ? '; ' : ''}${cut.length ? `released ${cut.join(', ')}` : ''}.` });
    }
  }
  for (let i = 0; i < aiFill.length; i += 10) lg.news.push({ s: N, t: `Late signings to fill rosters: ${aiFill.slice(i, i + 10).join(', ')}.` });
  refreshPlans(lg); // the season begins: every front office takes stock of what the summer brought
  flushFaLog(lg);
  for (const p of Object.values(lg.players)) { delete p.bird; delete p.rfa; delete p.qo; delete p.noRfa; }
  resetFatigue(lg);
  for (const t of Object.values(lg.teams)) {
    t.w = t.l = t.homeW = t.homeL = t.pf = t.pa = t.confW = t.confL = 0;
    t.st = emptyLine(); t.opp = emptyLine(); t.gp = 0; t.stPo = emptyLine(); t.oppPo = emptyLine(); t.gpPo = 0;
  }
  lg.phase = 'regular';
  announceClass(lg);
  lg.day = 0;
  lg.series = []; lg.playIn = [];
  lg.schedule = makeSchedule(activeTeams(lg), seasonGames(lg, N), rng, lg.nextGameId);
  lg.nextGameId += lg.schedule.length;
  lg.recent = [];
  lg.seasonAwards = undefined;
  ensurePicks(lg);
  // keep league-wide ratings in a realistic range (done in the development step; older saves here)
  if (!(lg.off?.y === N - 1 && lg.off.devDone)) { normalizeLeague(lg); youngFloor(lg); }
  checkRosters(lg);
  lg.off = undefined;
  lg.previewOpen = N;
  if (lg.news.length > 400) lg.news.splice(0, lg.news.length - 400);
  save(lg, rng);
}

/** The whole off-season after the draft at once (simulations and tests). */
export function startNewSeason(lg: League) {
  cleanRosters(lg);
  if (lg.phase !== 'freeagency') enterFreeAgency(lg);
  if (lg.ended) return;
  while (lg.fa!.stage <= 3) faStage(lg);
  startSeason(lg);
}

// ------------------------------------------------------------ offseason steps
/** The step of the offseason after the season that just ended (older saves: worked out from the draft state). */
export function offStep(lg: League): NonNullable<League['off']>['step'] {
  if (lg.phase !== 'draft') return 'draft';
  if (lg.off?.y === lg.season) return lg.off.step;
  return lg.draftDay?.year === lg.season ? 'draft' : 'recap';
}
function offState(lg: League) {
  if (lg.off?.y !== lg.season) lg.off = { y: lg.season, step: offStep(lg) };
  return lg.off!;
}
/** Step 2: retirements (players who walk away this summer, with the option to talk some of them out of it). */
/** Step 2: the staff window – coaching jobs are filled (the user may hire a game-prep coordinator). */
export function offStaff(lg: League) {
  const o = offState(lg);
  if (o.step === 'recap') { const rng = rngOf(lg); ensureStaff(lg, rng); o.step = 'staff'; save(lg, rng); }
}
/** The staff window closes: the open jobs are filled (the summary screen shows who went where). */
export function offStaffClose(lg: League) {
  const rng = rngOf(lg);
  for (const t of closeStaff(lg, rng)) lg.news.push({ s: lg.season, t });
  save(lg, rng);
}
export function offRetire(lg: League) {
  const o = offState(lg);
  if (o.retDone) return;
  const rng = rngOf(lg);
  for (const t of closeStaff(lg, rng)) lg.news.push({ s: lg.season, t });
  const notes = lg.history[lg.history.length - 1].notes;
  flushFaLog(lg); // in-season signings and releases of the season that just ended
  reviewTradeRequests(lg);
  carryInjuries(lg, lg.endCal ?? 0);
  o.ret = retirements(lg, rng, notes);
  o.retDone = true;
  if (o.step === 'recap' || o.step === 'staff') o.step = 'retire';
  save(lg, rng);
}
/** Step 3: development – every player gets better or worse over the summer (and the league is recalibrated). */
/** The most a player's overall can move in one summer (development, age, luck and recalibration together). */
export const MAX_SUMMER = 6;
export function offDevelop(lg: League) {
  offRetire(lg);
  const o = offState(lg);
  if (o.devDone) return;
  const rng = rngOf(lg);
  const Y = lg.season;
  const z0 = new Map(Object.values(lg.players).filter(p => !p.retired).map(p => [p.id, p.z.slice()]));
  develop(lg, rng);
  normalizeLeague(lg, Y + 1, 1);
  youngFloor(lg, Y + 1);
  // nobody moves more than MAX_SUMMER overall points in one summer, up or down, whatever the causes add up to
  const capped = new Map<string, number>();
  for (const p of Object.values(lg.players)) {
    const a = z0.get(p.id);
    if (!a || p.retired) continue;
    const o0 = shownOvr(a, p.id), o1 = shownOvr(p.z, p.id);
    if (Math.abs(o1 - o0) <= MAX_SUMMER) continue;
    const b = p.z.slice();
    let lo = 0, hi = 1;
    for (let it = 0; it < 14; it++) { const t = (lo + hi) / 2; if (Math.abs(shownOvr(a.map((v, i) => v + t * (b[i] - v)), p.id) - o0) <= MAX_SUMMER) lo = t; else hi = t; }
    for (let i = 0; i < NK; i++) p.z[i] = a[i] + lo * (b[i] - a[i]);
    capped.set(p.id, shownOvr(p.z, p.id) - o1);
    snapRatings(p, Y + 1);
  }
  checkRosters(lg);
  // the league-wide recalibration is a cause of its own
  for (const p of Object.values(lg.players)) {
    const w = p.devWhy;
    if (!w || w.s !== Y + 1 || p.retired) continue;
    const h = p.ovrHist.find(x => x[0] === Y + 1), pre = p.ovrHist.find(x => x[0] === Y);
    if (!h || !pre) continue;
    const total = histShown(h) - histShown(pre);
    const c = capped.get(p.id) ?? 0;
    w.league = total - w.total - c; w.cap = (w.cap ?? 0) + c; w.total = total;
  }
  o.devDone = true;
  if (o.step === 'recap' || o.step === 'staff' || o.step === 'retire') o.step = 'dev';
  save(lg, rng);
}
/** A retired player who would come back: he returns to his team (or, if it has no room, to free agency). */
export function unretire(lg: League, pid: string): { ok: boolean; msg: string } {
  const o = lg.off, Y = lg.season;
  const r = o?.y === Y ? o.ret?.find(x => x.pid === pid) : null;
  const p = lg.players[pid];
  if (!r || !p || p.retired !== Y || o!.devDone) return { ok: false, msg: 'Too late – only before development and the draft.' };
  if (!r.back) return { ok: false, msg: `${p.name} has made up his mind.` };
  delete p.retired; delete (p as any).retWhy;
  p.tx = (p.tx ?? []).filter(x => !(x.s === Y && x.t.startsWith('Retired')));
  const t = r.tid ? lg.teams[r.tid] : null;
  if (t?.active && t.roster.length < ROSTER_MAX && p.contract.exp > Y) { p.tid = t.tid; addRoster(t.roster, p.id); }
  else { p.tid = null; p.contract = { sal: MIN_SAL, exp: Y }; }
  r.undone = true;
  lg.news.push({ s: Y, t: `${tagOf(p, Y)} changes his mind and comes back for another season${p.tid ? ` with the ${lg.teams[p.tid].name}` : ' – as a free agent'}.` });
  return { ok: true, msg: `${p.name} is back${p.tid ? ` with the ${lg.teams[p.tid].name}` : ' as a free agent'}.` };
}

function retirePlayer(lg: League, p: Player, Y: number) {
  if (p.tid) lg.teams[p.tid].roster = lg.teams[p.tid].roster.filter(pid => pid !== p.id);
  if (p.tid) addTx(p, Y, `Retired (${lg.teams[p.tid]?.name ?? ''})`, 1000); else addTx(p, Y, 'Retired', 1000);
  p.tid = null;
  p.retired = Y;
}

function retirements(lg: League, rng: Rng, notes: string[]): RetRow[] {
  const Y = lg.season, d = lg.destiny;
  const famous: string[] = [];
  const rows: RetRow[] = [];
  // where each player ranks at his position (guards / forwards / centers) among everyone still playing
  const grp = (p: Player) => { const x = posNum(p.pos); return x <= 2.5 ? 'g' : x >= 4.5 ? 'c' : 'f'; };
  const posRank = new Map<string, number>();
  for (const g of ['g', 'f', 'c']) {
    Object.values(lg.players).filter(p => !p.retired && !p.prospect && !(p as any).stash && grp(p) === g)
      .sort((a, b) => shownOvr(b.z, b.id) - shownOvr(a.z, a.id)).forEach((p, i) => posRank.set(p.id, i + 1));
  }
  for (const p of Object.values(lg.players)) {
    if (p.retired || (p as any).stash || p.prospect) continue;
    const age = ageIn(p, Y + 1);
    const ovr = ovrOf(p.z);
    // walking away while still employable: fitted to real rotation players (500+ minutes, 1980–2018) –
    // quality matters far more than age, so a good 36-year-old usually plays on; past 39 age takes over
    const b = bpmOf(p.z);
    const base0 = age < 28 ? 1 / (1 + Math.exp(-((age - 35.5) * 0.9 + (46 - ovr) * 0.09)))
      : 1 / (1 + Math.exp(-(0.22 * (age - 45.3) - 0.47 * b + (age > 39 ? 0.6 * (age - 39) : 0))));
    // a rotation-calibre player in his twenties practically never walks away on his own
    const shNow = shownOvr(p.z, p.id);
    const base = shNow >= 74 && age < 32 ? base0 * (age < 30 ? 0.1 : 0.3) : base0;
    let pr = base, hist = 0, uns = 0;
    const lr = lastRealSeason(p.id);
    const last = lr !== undefined ? lr + (p.shift ?? 0) : undefined;
    // a career still going when the data ends has no known end: age and quality decide
    const open = lr === LAST_SEASON && last !== undefined && last <= Y;
    if (p.real && last !== undefined && !open) {
      const endedInReality = last <= Y;
      // destiny ends real careers on time, but a young player who is good enough in this league to keep
      // a job rarely walks away: the pull of history fades with youth and quality
      const sh = shownOvr(p.z, p.id);
      // (a star in his prime does not walk away because his real career had a gap)
      const w = age < 30 ? (sh >= 86 ? 0.01 : sh >= 78 ? 0.06 : sh >= 74 ? 0.15 : sh >= 70 ? 0.4 : 0.8)
        : age < 33 ? (sh >= 86 ? 0.06 : sh >= 78 ? 0.25 : sh >= 74 ? 0.45 : 0.8) : 1;
      hist = endedInReality ? d * w : 0;
      pr = endedInReality ? hist + (1 - hist) * base : (1 - d) * base;
    }
    // unsigned for a long time → leaves the league
    if (!p.tid && p.cur.gp === 0 && !p.career.some(c => c.s === Y)) {
      const lastPlayed = Math.max(p.entered, ...p.career.map(c => c.s));
      // a player who sat out hurt, or who is plainly good enough for a job, comes back instead
      const hurt = (p.injHist ?? []).some(h => h.s >= Y - 1 && h.g >= 30) || p.injury > 0;
      const sh = shownOvr(p.z, p.id);
      if (Y - lastPlayed >= 1 && !hurt && (sh < 72 || (age >= 33 && sh < 76))) { uns = (age >= 30 ? 0.7 : 0.35) * (sh >= 70 ? 0.5 : 1); pr = Math.max(pr, uns); }
    }
    // a player who is still among the best at his position does not walk away: top 20 practically never
    // (only past 40), the next 20 seldom
    const rk = posRank.get(p.id) ?? 999;
    if (rk <= 20) pr = age >= 41 ? pr * 0.3 : 0;
    else if (rk <= 40) pr *= 0.35;
    if (rng.chance(pr)) {
      (p as any).retWhy = uns >= Math.max(hist, base) ? 'unsigned' : hist > base ? 'history' : 'age';
      if (bpmOf(p.z) > 3 || p.awards.some(a => a.includes('MVP') && !a.includes('All-Star'))) { famous.push(tagOf(p, Y)); pushFeed(lg, { k: 'retire', lvl: p.awards.some(a => a.includes('MVP') && !a.includes('All-Star')) || p.awards.length >= 8 ? 3 : 2, pid: p.id, tid: p.tid ?? undefined, title: `${p.name} retires`, text: `After ${new Set(p.career.filter(c => !c.po).map(c => c.s)).size} seasons, at ${age}${p.awards.length ? ` – ${p.awards.length} honours, among them ${p.awards.slice(-1)[0].replace(/^\d{4} /, '')}` : ''}.` }); }
      const why = (p as any).retWhy, o = shownOvr(p.z, p.id);
      // would he come back if asked? a player who can still play and did not leave because nobody wanted him
      const back = why !== 'unsigned' && p.injury < 40 && ((why === 'history' && o >= 70 && age <= 38) || (o >= 74 && age <= 37));
      rows.push({ pid: p.id, tid: p.tid, age, ovr: o, why, back, rk, pr: Math.round(pr * 1000) / 1000 } as any);
      retirePlayer(lg, p, Y);
    }
  }
  if (famous.length) {
    notes.push(`Retired: ${famous.slice(0, 8).join(', ')}.`);
    lg.news.push({ s: Y, t: `Retirements: ${famous.slice(0, 6).join(', ')}.` });
  }
  return rows.sort((a, b) => b.ovr - a.ovr);
}

/**
 * Option years for next season: players decide on player options (opting out
 * when the market pays clearly more), AI teams on team options; the user's team
 * options wait for his decision (stage 0).
 */
function processOptions(lg: League, rng: Rng, log: FreeAgency['log'], decisions: NonNullable<FreeAgency['decisions']>) {
  const Y = lg.season, N = Y + 1;
  for (const t of activeTeams(lg)) for (const pid of [...t.roster]) {
    const p = lg.players[pid];
    const o = p.contract.opts?.find(x => x.s === N);
    if (!o) continue;
    if (o.k === 'player') {
      if (optsOut(p, N)) {
        p.contract = { sal: p.contract.sal, exp: Y }; p.noRfa = true;
        log.push({ st: 0, kind: 'option', pid, tid: t.tid, desc: 'declined his player option and became a free agent' });
      } else {
        p.contract.opts = p.contract.opts!.filter(x => x !== o);
        log.push({ st: 0, kind: 'option', pid, tid: t.tid, desc: 'exercised his player option and stays' });
      }
    } else if (isHuman(lg, t.tid)) {
      decisions.push({ pid, kind: 'team', rec: worthKeeping(lg, p, p.contract.sal, N, t.strategy), sal: p.contract.sal, tid: t.tid });
    } else aiTeamOption(lg, t, p, Y, log);
  }
}

/**
 * An AI team decides on a team option for next season (N = Y + 1). Next season's books decide, not this
 * season's. A player worth his option is not dropped just because the books are full: the team first tries
 * to make room (trading or releasing contracts it can do without, never more than he is worth).
 */
function aiTeamOption(lg: League, t: Team, p: Player, Y: number, log: FreeAgency['log'], pay = () => nextPayroll(lg, t.tid)) {
  const N = Y + 1;
  const o = p.contract.opts?.find(x => x.s === N && x.k === 'team');
  if (!o) return;
  const worth = worthKeeping(lg, p, p.contract.sal, N, t.strategy);
  const mustKeep = (ageIn(p, N) <= 25 && shownOvr(p.z, p.id) >= 76) || keeps(lg, t.tid, p);
  const fits = () => hardCap(lg) - pay();
  const keep = worth && (fits() >= 0 || clearRoom(lg, t, fits, worthTo(lg, p, t.tid) * (mustKeep ? 1.5 : 1), N, `to keep ${p.name} (team option)`) || mustKeep);
  // making room may have moved him (traded or released with the rest): then the option is no longer this team's
  if (p.tid !== t.tid || !p.contract?.opts?.includes(o)) return;
  if (keep) {
    p.contract.opts = p.contract.opts.filter(x => x !== o);
    log.push({ st: 0, kind: 'option', pid: p.id, tid: t.tid, desc: 'team exercised the option' });
  } else {
    p.contract = { sal: p.contract.sal, exp: Y }; p.noRfa = true;
    log.push({ st: 0, kind: 'option', pid: p.id, tid: t.tid, desc: 'team declined the option – free agent' });
  }
}


/** Computer teams play by the people's rules: no re-signing before the market (extensions until the trade deadline). */
export const RULES = { same: true };
/** AI teams decide on their expiring contracts; the user's expiring players are returned (re-signing window). */
function contracts(lg: League, rng: Rng, log: FreeAgency['log'], decisions: NonNullable<FreeAgency['decisions']>): string[] {
  const Y = lg.season, N = Y + 1;
  const cap = 1;
  const pending: string[] = [];
  for (const t of activeTeams(lg)) {
    if (isHuman(lg, t.tid)) {
      for (const p of t.roster.map(pid => lg.players[pid]).filter(p => p.contract.exp <= Y)) {
        t.roster = t.roster.filter(pid => pid !== p.id);
        p.tid = null;
        // he asked out: he will not re-sign here
        if (refuses(p, t.tid)) { log.push({ st: 0, kind: 'leave', pid: p.id, tid: t.tid, desc: 'he asked for a trade and will not re-sign' }); continue; }
        p.bird = t.tid;
        // restricted: the user decides on a qualifying offer; otherwise he is on the market from the first wave like
        // everyone else – the team keeps his Bird rights (it can pay him over the cap) but has no exclusive window
        if (rfaEligible(p, N, lg)) decisions.push({ pid: p.id, kind: 'qo', rec: worthKeeping(lg, p, qoAmount(p), N, t.strategy), sal: qoAmount(p), tid: t.tid });
      }
      continue;
    }
    const expiring = t.roster.map(pid => lg.players[pid]).filter(p => p.contract.exp <= Y);
    if (!expiring.length) continue;
    const keepers = t.roster.map(pid => lg.players[pid]).filter(p => p.contract.exp > Y);
    let pay = keepers.reduce((a, p) => a + p.contract.sal, 0) + deadPay(lg, t.tid, N);
    // re-sign the most valuable first
    expiring.sort((a, b) => playerValue(b, Y + 1, t.strategy) - playerValue(a, Y + 1, t.strategy));
    const ranked = t.roster.map(pid => lg.players[pid]).sort((a, b) => playerValue(b, Y + 1, t.strategy) - playerValue(a, Y + 1, t.strategy));
    for (const p of expiring) {
      const own = discount(lg, p, t.tid);
      const ask = maxPlayer(p, N) ? maxSalary(p, N) : Math.min(maxSalary(p, N), askingSalary(p, N) * (1 - own));
      const rank = ranked.indexOf(p);
      const v = playerValue(p, Y + 1, t.strategy);
      const worth = v / Math.max(MIN_SAL, ask);
      const budget = hardCap(lg); // own-player (Bird) rights allow going over the cap – every team up to the hard cap
      let wants = rank < 9 && worth > 12 && pay + ask <= budget;
      // will he stay? the more he likes the team (winning, role, loyalty), the likelier
      const accepts = !refuses(p, t.tid) && rng.chance(Math.max(0.15, Math.min(0.95, 0.6 + 2 * own)));
      // a core player who wants to stay is not let go over money: the team clears room (trades or releases contracts it can do without)
      if (!RULES.same && !wants && accepts && rank < 9 && worth > 6 && keeps(lg, t.tid, p)) {
        const nextPay = () => t.roster.map(pid => lg.players[pid]).filter(x => x.contract.exp > Y).reduce((a, x) => a + x.contract.sal, 0) + deadPay(lg, t.tid, N);
        clearRoom(lg, t, () => budget - nextPay() - ask, worthTo(lg, p, t.tid), Y + 1, `to make room to re-sign ${p.name}`);
        pay = nextPay();
        wants = pay + ask <= budget;
      }
      if (wants && accepts && !RULES.same) {
        p.contract = vetContract(p, N, ask, contractYears(p, N, () => rng.next()), rng);
        lockTrade(lg, p);
        pay += ask;
        log.push({ st: 0, kind: 'resign', pid: p.id, tid: t.tid, from: t.tid, sal: p.contract.sal, exp: p.contract.exp });
      } else {
        t.roster = t.roster.filter(pid => pid !== p.id);
        p.tid = null;
        // the team wants him: he is on the market like everyone (the same rules as for people) – the team keeps his
        // Bird rights and may bid over the cap in free agency
        if (!rfaEligible(p, N, lg) && !refuses(p, t.tid)) p.bird = t.tid;   // his rights stay with the team: whether it bids is decided on the market, against what else is out there
        // restricted free agent: a qualifying offer keeps the right to match
        if (rfaEligible(p, N, lg) && worthKeeping(lg, p, qoAmount(p), N, t.strategy)) {
          p.rfa = t.tid; p.qo = qoAmount(p);
          log.push({ st: 0, kind: 'qo', pid: p.id, tid: t.tid, sal: p.qo });
        }
      }
    }
  }
  return pending;
}

function arrivals(lg: League, rng: Rng) {
  const N = lg.season + 1, d = lg.destiny;
  for (const pid of H.arrivals[String(N)] ?? []) {
    if (lg.players[pid]) continue;
    const tgt = realTarget(pid, N)!;
    const prior = H.draftPrior[6].z;
    const z = prior.map((v, i) => v + rng.normal() * 0.5 + d * (tgt.z[i] - (v)));
    const p = newPlayer(pid, z, null, N);
    p.entered = N;
    zClamp(p.z);
    p.contract = { sal: MIN_SAL, exp: N };
    lg.players[pid] = p;
  }
  // draft-and-stash players come over
  for (const p of Object.values(lg.players)) {
    const st = (p as any).stash;
    if (st && st <= N) {
      const rights = (p as any).rights as string;
      const away = (p as any).away;
      delete (p as any).stash; delete (p as any).rights; delete (p as any).away;
      p.contract = { sal: MIN_SAL, exp: N - 1 };
      if (!away) p.entered = N;   // his first season here
      const sal = askingSalary(p, N), R = lg.teams[rights];
      // nobody knows whether he ever comes: only when he is good enough for that roster – a young one may wait, an older one is free to go
      if ((p as any).maybe) {
        const rot = (R?.roster ?? []).map(pid => shownOvr(lg.players[pid].z, pid)).sort((a, b) => b - a);
        if (!R?.active || shownOvr(p.z, p.id) < (rot[11] ?? 0)) { if (ageIn(p, N) <= 27 && R?.active) { (p as any).stash = N + 1; (p as any).rights = rights; p.entered = N + 1; continue; } delete (p as any).maybe; continue; }
        delete (p as any).maybe;
      }
      // over the hard cap with him: he is on the market, and the team keeps the right to go over the cap for him
      if (R?.active && R.roster.length < ROSTER_MAX && payroll(lg, rights) + sal <= hardCap(lg)) {
        p.tid = rights; addRoster(R.roster, p.id);
        p.contract = { sal, exp: N + 2 };
      } else if (R?.active) p.bird = rights;
      if (away) lg.news.push({ s: N, t: `${p.name} is back in the league${p.tid ? ` with the ${R.name}` : ' and looks for a team'}.` });
    }
  }
}

/**
 * Bring a draft-and-stash player over now instead of waiting for his real debut year
 * (the team holding his rights; he signs a rookie-scale deal or his market salary, whichever is higher).
 */
export function recallStash(lg: League, pid: string): { ok: boolean; msg: string } {
  const p = lg.players[pid] as any;
  if (!p || !p.stash) return { ok: false, msg: 'He is not playing overseas.' };
  if (p.away) return { ok: false, msg: `${p.name} is away from the league – he comes back when he is ready.` };
  const tid = p.rights as string, t = lg.teams[tid];
  if (!t) return { ok: false, msg: 'Nobody holds his rights.' };
  if (lg.phase === 'playoffs' || lg.phase === 'draft') return { ok: false, msg: 'Players can be brought over in free agency or during the regular season.' };
  if (t.roster.length >= ROSTER_MAX) return { ok: false, msg: `${t.name} have a full roster (${ROSTER_MAX}) – release someone first.` };
  const N = lg.phase === 'regular' || lg.phase === 'freeagency' ? lg.season : lg.season + 1;   // (in free agency the new season has its number already)
  const rookie = p.draft && p.draft.year >= N - 2 ? rookieContract(p.draft.pick, p.draft.round, N - 1) : null;
  const sal = Math.max(rookie?.sal ?? 0, askingSalary(p, N) * 0.8, MIN_SAL);
  const hc = hardCap(lg);
  if (payroll(lg, tid) + sal > hc + 1e-9) return { ok: false, msg: `His salary (${Math.round(sal * 100)}% of the cap) would put ${t.name} over the hard cap.` };
  delete p.stash; delete p.rights;
  p.entered = N;
  p.tid = tid; addRoster(t.roster, pid);
  p.contract = rookie ? { ...rookie, sal } : { sal, exp: N + 2, rookie: true };
  lockTrade(lg, p);
  addTx(p, N, `Came over from overseas early to join the ${t.name}`, 5);
  lg.news.push({ s: lg.season, t: `The ${t.name} brought ${p.name} over from overseas.` });
  return { ok: true, msg: `${p.name} joins the ${t.name}.` };
}

/**
 * AI teams bring their overseas draft picks over early when the player would help:
 * good enough for the rotation now (contenders), or a young talent worth developing (rebuilders).
 */
export function aiRecallStash(lg: League, rng: Rng, chance = 1) {
  const S = lg.phase === 'regular' || lg.phase === 'freeagency' ? lg.season : lg.season + 1;
  for (const p of Object.values(lg.players) as any[]) {
    if (!p.stash || p.away || p.retired || isHuman(lg, p.rights)) continue;
    const t = lg.teams[p.rights];
    if (!t?.active || t.roster.length >= ROSTER_MAX) continue;
    const ovr = ovrOf(p.z);
    const rot = t.roster.map(pid => ovrOf(lg.players[pid].z)).sort((a, b) => b - a);
    const ninth = rot[8] ?? 0, sixth = rot[5] ?? 0;
    const age = ageIn(p, S);
    const helpsNow = ovr >= ninth + 1;
    const prospect = age <= 23 && peakBpm(p, S) >= 1.5;
    const want = t.mode === 'allin' || t.strategy === 'contend' ? (ovr >= sixth ? 0.9 : helpsNow ? 0.6 : 0)
      : t.mode === 'tank' || t.strategy === 'rebuild' ? (prospect ? 0.7 : helpsNow ? 0.35 : 0)
      : helpsNow ? 0.55 : prospect ? 0.3 : 0;
    if (!want || !rng.chance(want * chance)) continue;
    recallStash(lg, p.id);
  }
}

/** A late signing to fill a roster: a good player still costs most of his market value (within the hard cap). */
/**
 * What keeps a person's team from playing: more than 15 players, or a payroll over the hard cap. The game does not
 * release his players for him – the sim stops and he decides (release, trade).
 */
export function rosterProblems(lg: League): { tid: string; msg: string }[] {
  const out: { tid: string; msg: string }[] = [];
  const hc = hardCap(lg);
  for (const tid of humans(lg)) {
    const t = lg.teams[tid];
    if (!t?.active) continue;
    if (t.roster.length > ROSTER_MAX) out.push({ tid, msg: `${t.name} have ${t.roster.length} players – the limit is ${ROSTER_MAX}: release or trade ${t.roster.length - ROSTER_MAX}.` });
    if (hc !== Infinity && lg.capGrace !== lg.season && payroll(lg, tid) > hc + 1e-9) out.push({ tid, msg: `${t.name} are over the hard cap: payroll ${Math.round(payroll(lg, tid) * 1000) / 10}% of the cap, the limit is ${Math.round(hc * 1000) / 10}% – trade or release salary.` });
  }
  return out;
}

export function fillSalary(lg: League, p: Player, tid: string, N: number) {
  const room = hardCap(lg) - payroll(lg, tid);
  return Math.max(MIN_SAL, Math.min(askingSalary(p, N) * 0.7, room));
}

export { softCapLeague } from './health';
