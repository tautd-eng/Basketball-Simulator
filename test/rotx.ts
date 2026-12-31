// What a person can squeeze out of the rotation over a season: bun test/rotx.ts START TEAMS
import { boot } from './harness';
import { newLeague, simDay, activeTeams } from '../src/league/league';
import { setEraCal } from '../src/engine/game';
import { bpmOf } from '../src/data';
import { teamStrength } from '../src/ai/value';
import cal from '../src/engine/eracal.json';
boot(); setEraCal(cal as any);
const [y, n] = [+process.argv[2], +(process.argv[3] ?? 5)];
const mk = () => { const l = newLeague(0, 5, undefined, { start: y, classMode: 'real', futureMode: 'shuffle' } as any) as any; return l; };
const l0 = mk(); const ids = activeTeams(l0).map((t: any) => t.tid).filter((_: any, i: number, a: any[]) => i % Math.ceil(a.length / n) === 1);
const tot: any = {};
const V: [string, (lg: any, t: any, ps: any[]) => any][] = [
  ['auto', () => ({ mode: 'auto', depth: 10 })],
  ['depth 8', () => ({ mode: 'auto', depth: 8 })],
  ['ride', () => ({ mode: 'auto', depth: 8, choice: { load: 'ride' } })],
  ['48 min x5', (_l, _t, ps) => ({ mode: 'manual', minutes: Object.fromEntries(ps.map((p, i) => [p.id, i < 5 ? 46 : i < 7 ? 5 : 0])) })],
  ['42 min x5', (_l, _t, ps) => ({ mode: 'manual', minutes: Object.fromEntries(ps.map((p, i) => [p.id, i < 5 ? 42 : i < 8 ? 10 : 0])) })],
  ['best 5 any pos ++', (_l, _t, ps) => ({ mode: 'auto', depth: 9, more: Object.fromEntries(ps.slice(0, 5).map(p => [p.id, 2])) })],
];
for (const tid of ids) { const out: string[] = [];
  for (const [name, f] of V) { const lg = mk(); lg.userTid = tid; lg.humans = [tid]; const t = lg.teams[tid];
    while (lg.phase === 'regular') { const ps = t.roster.map((id: string) => lg.players[id]).filter((p: any) => !(p.injury > 0)).sort((a: any, b: any) => bpmOf(b.z) - bpmOf(a.z)); t.mgmt = { youth: 0, minutes: {}, more: {}, choice: {}, ...f(lg, t, ps) }; simDay(lg); }
    const net = (t.pf - t.pa) / (t.w + t.l); out.push(`${name} ${t.w} ${net.toFixed(1)}`); (tot[name] ??= []).push([t.w, net]); }
  console.log(l0.teams[tid].abbr, teamStrength(l0, tid).toFixed(1), out.join(' | ')); }
for (const [k, v] of Object.entries(tot) as any) console.log(k.padEnd(18), 'mean W', (v.reduce((a: number, x: any) => a + x[0], 0) / v.length).toFixed(1), 'net', (v.reduce((a: number, x: any) => a + x[1], 0) / v.length).toFixed(2));
