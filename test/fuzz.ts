// Random people: legal and nonsense moves through the same door the screens use, for years, with the league checked after every step.
// bun test/fuzz.ts START YEARS SEED [humans] [settings json]
import { boot } from './harness';
import { newLeague, activeTeams, rotationPreview } from '../src/league/league';
import { setEraCal } from '../src/engine/game';
import { run, apply } from '../src/league/commands';
import { simDay } from '../src/league/league';
import { staffOpen } from '../src/league/coach';
import { fantasyAdvance } from '../src/league/fantasy';
import { initDraft, enterFreeAgency, faStage, startSeason, offStep, offStaff, offStaffClose, offRetire, offDevelop } from '../src/league/offseason';
import { rosterProblems, draftOnClock, draftAdvance, expAdvance, lotteryDraw, expOnClock, faDemand, expConfirm, expToggleProtect, recallStash } from '../src/league/offseason';
import { payroll, hardCap, maxSalary } from '../src/ai/value';
import { findTrades, isFreeAgent, pickUsed, pickTied, rightOptions } from '../src/ai/trades';
import { inbox, expireAiOffers } from '../src/league/proposals';
import { GROUPS } from '../src/league/tactics';
import { applyEdit, draftOf } from '../src/league/edits';
import cal from '../src/engine/eracal.json';
boot(); setEraCal(cal as any);
// (the same steps as stepOnce in src/api.ts, which cannot be loaded outside the browser)
function stepOnce(lg: any) {
  if (lg.phase === 'fantasy') return fantasyAdvance(lg, true);
  if (lg.phase === 'regular' || lg.phase === 'playoffs') { expireAiOffers(lg); return simDay(lg); }
  if (lg.phase === 'draft') { const st = offStep(lg); if (st === 'recap') offStaff(lg); else if (st === 'staff') { if (staffOpen(lg)) offStaffClose(lg); else offRetire(lg); } else if (st === 'retire') offDevelop(lg); else if (!lg.draftDay || lg.draftDay.year !== lg.season) initDraft(lg); else if (!lg.draftDay.done) draftAdvance(lg, 'all'); else enterFreeAgency(lg); return; }
  if (lg.phase === 'freeagency') { if (lg.fa && lg.fa.stage <= 3) faStage(lg); else startSeason(lg); }
}
const [start, years, seed, nh] = [2, 3, 4, 5].map(i => +(process.argv[i] ?? 0));
const st = process.argv[6] ? JSON.parse(process.argv[6]) : {};
let q = seed * 7919 + 13; const rnd = () => (q = (q * 48271) % 2147483647) / 2147483647; const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
const lg: any = newLeague(0, seed, { games: null, series: null, ...(st.settings ?? {}) } as any, { start, classMode: st.classMode ?? 'real', futureMode: st.futureMode ?? 'shuffle', fantasy: st.fantasy } as any);
const ids = activeTeams(lg).map((t: any) => t.tid); const hs: string[] = []; while (hs.length < Math.max(1, nh)) { const t = pick(ids); if (!hs.includes(t)) hs.push(t); }
lg.userTid = hs[0]; lg.humans = [...hs];
const errs = new Map<string, number>(); const bad = (k: string, d = '') => { const n = (errs.get(k) ?? 0) + 1; errs.set(k, n); if (n <= 2) console.log(`!! ${lg.season} ${lg.phase} d${lg.day} fa${lg.fa?.stage ?? '-'} ${k} ${d}`); };
let lastAct = '';
let prevR: any = {};
function check() {
  if (process.env.TRACE) { for (const t of activeTeams(lg) as any[]) { const a = prevR[t.tid] ?? t.roster, gone = a.filter((x: string) => !t.roster.includes(x)); if (gone.length > 1 && !hs.includes(t.tid)) console.log(`${lg.season} d${lg.day} ${t.tid} lost ${gone.length} after ${lastAct}:`, gone.map((x: string) => `${lg.players[x].name} → ${lg.players[x].tid ?? 'FA'} exp ${lg.players[x].contract.exp} cut ${JSON.stringify(lg.players[x].cut)}`).join(', '), '| roster now', t.roster.length); prevR[t.tid] = [...t.roster]; } }
  const seen = new Map<string, string>(); const act = activeTeams(lg) as any[];
  for (const t of act) {
    for (const id of t.roster) { const p = lg.players[id]; if (!p) { bad('ghost on roster', id); continue; } if (p.tid !== t.tid) bad('tid mismatch', `${p.name} ${p.tid} on ${t.tid} after ${lastAct}`); if (p.retired) bad('retired on roster', p.name); if (seen.has(id)) bad('on two rosters', p.name); seen.set(id, t.tid); if (!p.contract || !(p.contract.sal > 0) || !Number.isFinite(p.contract.exp)) bad('bad contract', `${p.name} ${JSON.stringify(p.contract)} after ${lastAct}`); if (lg.phase === 'regular' && p.contract.exp < lg.season) bad('expired contract', `${p.name} ${p.contract.exp} after ${lastAct}`); if (p.contract.sal > 0.5) bad('salary over 50%', `${p.name} ${p.contract.sal}`); if (p.z.some((x: number) => !Number.isFinite(x))) bad('NaN rating', p.name); if (p.prospect) bad('prospect on roster', p.name); }
    const human = hs.includes(t.tid);
    if (lg.phase === 'regular' || lg.phase === 'playoffs') { if (t.roster.length < 11) bad('short roster', `${t.tid} ${t.roster.length} after ${lastAct} FA ${(Object.values(lg.players) as any[]).filter(p => isFreeAgent(lg, p)).length} last trade ${lg.trades?.at(-1)?.desc}`); if (!human && t.roster.length > 15) bad('AI roster > 15', `${t.tid} ${t.roster.length}`); if (!human && lg.capGrace !== lg.season && payroll(lg, t.tid) > hardCap(lg) + 0.013) bad('AI over the hard cap', `${t.tid} ${payroll(lg, t.tid).toFixed(3)}`); }
    if (!Number.isFinite(t.w + t.l + t.pf + t.pa)) bad('NaN team');
  }
  for (const p of Object.values(lg.players) as any[]) if (p.tid && !p.retired && lg.teams[p.tid]?.active && !seen.has(p.id)) bad('has a team, not on its roster', `${p.name} ${p.tid} after ${lastAct}`);
  const k = new Set<string>(); for (const pk of lg.picks ?? []) { const s = `${pk.season}-${pk.round}-${pk.orig}`; if (k.has(s)) bad('pick twice', s); k.add(s); if (!lg.teams[pk.owner]) bad('pick without owner', s); }
}
const assets = (tid: string) => [...lg.teams[tid].roster.map((pid: string) => ({ pid })), ...(lg.picks ?? []).filter((p: any) => p.owner === tid && !pickUsed(lg, p) && !pickTied(lg, p)).map((p: any) => ({ pick: { season: p.season, round: p.round, orig: p.orig } }))];
const some = <T,>(a: T[], n: number) => [...a].sort(() => rnd() - 0.5).slice(0, n);
const stats: Record<string, [number, number]> = {};
function act(tid: string) {
  lg.userTid = tid; const t = lg.teams[tid]; const r = rnd(); let cmd: any = null;
  if (r < 0.18) { const o = pick(activeTeams(lg).filter((x: any) => x.tid !== tid) as any[]); cmd = { t: hs.includes(o.tid) ? 'propose' : 'trade', partner: o.tid, to: o.tid, gives: some(assets(tid), 1 + Math.floor(rnd() * 3)), gets: some(assets(o.tid), 1 + Math.floor(rnd() * 3)) }; if (rnd() < 0.2) { const ro = rightOptions(lg, o.tid, tid); if (ro.length) cmd.gets.push({ right: pick(ro) }); } }
  else if (r < 0.24) { const f = findTrades(lg, tid, some(assets(tid), 1) as any, [], pick(activeTeams(lg).filter((x: any) => x.tid !== tid) as any[]).tid, 4); if (f.length) cmd = { t: 'trade', partner: f[0].tid, gives: f[0].gives, gets: f[0].gets }; }
  else if (r < 0.5) { const fa = some((Object.values(lg.players) as any[]).filter(p => isFreeAgent(lg, p)).sort((a, b) => b.z[5] - a.z[5]).slice(0, 80), 1)[0]; if (fa) { const y = 1 + Math.floor(rnd() * 6); let d = 0.02; try { d = faDemand(lg, fa, tid, Math.min(5, y)); } catch (e: any) { bad('faDemand throws', e.message); } cmd = { t: 'faOffer', pid: fa.id, sal: rnd() < 0.1 ? pick([NaN, -1, 9, 0]) : d * (0.9 + 0.3 * rnd()), yrs: y, opt: pick([null, null, 'team', 'player']) }; } }
  else if (r < 0.56) cmd = { t: 'release', pid: pick(t.roster as string[]) };
  else if (r < 0.62) { const e = t.roster.map((id: string) => lg.players[id]).filter((p: any) => p.contract.exp === lg.season); if (e.length) { const p: any = pick(e); cmd = { t: 'extend', pid: p.id, sal: maxSalary(p, lg.season + 1) * rnd(), yrs: pick([1, 2, 3, 4, 5, 9, 0]), opt: pick([null, 'team', 'player']) }; } }
  else if (r < 0.7) { const d = lg.fa?.decisions?.filter((x: any) => x.tid === tid || !x.tid); if (d?.length) cmd = { t: 'decide', pid: (pick(d) as any).pid, yes: rnd() < 0.5 }; }
  else if (r < 0.74) { const s = lg.fa?.sheets?.filter((x: any) => lg.players[x.pid]?.rfa === tid); if (s?.length) cmd = { t: 'match', pid: (pick(s) as any).pid, yes: rnd() < 0.5 }; }
  else if (r < 0.78) { const b = (Object.values(lg.players) as any[]).filter(p => p.bird === tid && !p.tid); if (b.length) cmd = { t: 'faRenounce', pid: (pick(b) as any).id }; }
  else if (r < 0.85) { const i = inbox(lg, tid); if (i.length) cmd = { t: 'answer', id: pick(i).id, yes: rnd() < 0.5 }; }
  else if (r < 0.88) cmd = { t: 'setBlock', pids: some(t.roster, 3), want: ['Scoring'], note: 'x' };
  else if (r < 0.9) { const s = (Object.values(lg.players) as any[]).filter(p => p.rights === tid && p.stash); if (s.length) cmd = { t: 'recall', pid: (pick(s) as any).id }; }
  else if (r < 0.92 && lg.draftDay && !lg.draftDay.done) cmd = { t: 'askDraftPrice', i: lg.draftDay.idx + Math.floor(rnd() * 4) };
  else if (r < 0.97) { const ch: any = {}; for (const g of GROUPS) if (rnd() < 0.4) ch[g.k] = pick(g.opts).k; const rs = some(t.roster as string[], 9); cmd = { t: 'mgmt', mgmt: { mode: pick(['auto', 'manual']), depth: 7 + Math.floor(rnd() * 5), youth: rnd() < 0.3 ? 1 : 0, minutes: Object.fromEntries(rs.map(id => [id, Math.floor(rnd() * 49)])), choice: ch, starters: rnd() < 0.5 ? rs.slice(0, 5) : [null, null, null, null, null], pos: Object.fromEntries(rs.slice(0, 4).map(id => [id, 1 + Math.floor(rnd() * 5)])), more: Object.fromEntries(rs.slice(4, 7).map(id => [id, pick([-1, 1, 2])])) } }; }
  else cmd = { t: 'faWithdraw', pid: lg.offers?.[0]?.pid ?? 'none' };
  if (!cmd) return; lastAct = `${tid} ${cmd.t}`;
  try { const res = run(lg, cmd); const s = (stats[cmd.t] ??= [0, 0]); s[res.ok ? 0 : 1]++; if (/undefined|NaN|\[object/.test(res.msg)) bad('message', `${cmd.t}: ${res.msg}`); } catch (e: any) { bad(`throws in ${cmd.t}`, `${e.message} ${String(e.stack).split('\n').slice(1, 4).join(' | ')}`); }
  check();
}
let steps = 0; const y0 = lg.season; const fix = () => { let g = 0; while (rosterProblems(lg).length && g++ < 40) { const pr = rosterProblems(lg)[0]; lg.userTid = pr.tid; const t = lg.teams[pr.tid]; const p = t.roster.map((id: string) => lg.players[id]).sort((a: any, b: any) => (t.roster.length > 15 ? a.contract.sal - b.contract.sal : b.contract.sal - a.contract.sal))[0]; lastAct = 'fix release'; const r = run(lg, { t: 'release', pid: p.id }); if (!r.ok) { bad('cannot fix the roster', r.msg + ' ' + pr.msg); break; } } };
while (lg.season < y0 + years && !lg.ended && steps++ < (+(process.env.STEPS ?? 0) || years * 420)) {
  const n = lg.phase === 'regular' ? (rnd() < 0.6 ? 2 : 0) : lg.phase === 'playoffs' ? (rnd() < 0.05 ? 1 : 0) : 25;
  for (let i = 0; i < n; i++) act(pick(hs));
  // the draft pick by pick for people
  if (lg.phase === 'draft' && lg.draftDay && !lg.draftDay.done && lg.draftDay.year === lg.season) {
    const d = lg.draftDay; let g = 0;
    try {
      if (d.exp && !d.exp.done) { if (!d.exp.confirmed) { for (const h of hs) { lg.userTid = h; for (const id of some(lg.teams[h].roster as string[], 4)) expToggleProtect(lg, id); } expConfirm(lg); } while (d.exp && !d.exp.done && g++ < 400) { const oc = expOnClock(lg); if (oc && hs.includes(oc.nt)) { lg.userTid = oc.nt; run(lg, { t: 'expPick', pid: undefined as any }); } else expAdvance(lg, 'one'); } }
      if ((d.stage ?? 'draft') === 'lottery') lotteryDraw(lg);
      while (!d.done && g++ < 900) { const oc = draftOnClock(lg); if (oc && hs.includes(oc.tid)) { lg.userTid = oc.tid; if (rnd() < 0.4) act(oc.tid); const oc2 = draftOnClock(lg); if (oc2 && hs.includes(oc2.tid)) { lg.userTid = oc2.tid; const pool = lg.draftClass?.pool ?? []; lastAct = 'draftPick'; run(lg, { t: 'draftPick', pid: rnd() < 0.7 ? pool[Math.floor(rnd() * Math.min(12, pool.length))] : undefined }); } } else draftAdvance(lg, 'one'); if ((d.idx ?? 0) >= (d.order?.length ?? 0) && !d.done) break; }
    } catch (e: any) { bad('draft throws', `${e.message} ${String(e.stack).split('\n').slice(1, 4).join(' | ')}`); }
    check();
  }
  if (lg.phase === 'regular') fix();
  lg.userTid = pick(hs); lastAct = 'step';
  const s0 = `${lg.season}${lg.phase}`; try { stepOnce(lg); } catch (e: any) { bad('step throws', `${e.message} ${String(e.stack).split('\n').slice(1, 5).join(' | ')}`); break; }
  if (steps % 10 === 0 || lg.phase !== 'regular' || s0 !== `${lg.season}${lg.phase}`) check();
  if (steps % 60 === 0) { const s = JSON.stringify(lg); if (/:null/.test('') || s.includes('NaN')) bad('NaN in save'); }
}
const J = JSON.stringify(lg); console.log(`${start} seed ${seed} humans ${hs.join(',')} → ${lg.season} ${lg.phase}, steps ${steps}, save ${(J.length / 1e6).toFixed(1)} MB, problems: ${errs.size ? [...errs].map(([k, v]) => `${k} ×${v}`).join('; ') : 'none'} | ${Object.entries(stats).map(([k, [a, b]]) => `${k} ${a}/${a + b}`).join(' ')}`);
