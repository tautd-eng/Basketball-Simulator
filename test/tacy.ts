// Tactics, fast: one team against the whole league, game by game, everything learned. bun test/tacy.ts START [reps]
import { boot } from './harness';
import { newLeague, simDay, activeTeams, teamIn } from '../src/league/league';
import { setEraCal, simGame, FIT } from '../src/engine/game';
if (process.env.OLD) Object.assign(FIT, { lin: 1, cap: 1e9, toLin: 1, toCap: 1e9, cxCap: 1e9 });
if (process.env.FITX) Object.assign(FIT, JSON.parse(process.env.FITX));
import { GROUPS } from '../src/league/tactics';
import { fiveZ, optFit } from '../src/league/tacfit';
import { teamStrength } from '../src/ai/value';
import { Rng } from '../src/rng';
import cal from '../src/engine/eracal.json';
boot(); setEraCal(cal as any);
const [y, reps] = [+process.argv[2], +(process.argv[3] ?? 2)];
const lg: any = newLeague(0, 5, undefined, { start: y, classMode: 'real', futureMode: 'shuffle' } as any);
for (let i = 0; i < 25; i++) simDay(lg);
const T = activeTeams(lg) as any[];
const fits = (tid: string) => { const z = fiveZ(lg, lg.teams[tid].roster)!; return GROUPS.filter(g => g.side !== 'g' && !(g.from && y < g.from)).map(g => g.opts.filter(o => Object.keys(o.v).length).map(o => ({ s: g.side, g: g.k, o: o.k, f: optFit(g.k, o.k, z) })).sort((a, b) => b.f - a.f)); };
const best = (tid: string, per: number, worst = false) => { const all = fits(tid).map(x => (worst ? x.at(-1)! : x[0])).filter(o => o && (worst ? o.f < -0.15 : o.f > 0.15)).sort((a, b) => (worst ? a.f - b.f : b.f - a.f)); return Object.fromEntries(['o', 'd'].flatMap(s => all.filter(x => x.s === s).slice(0, per)).map(x => [x.g, x.o])); };
const tot: any = {};
for (const t of T.filter((_, i) => i % 3 === 0)) {
  const out: string[] = [];
  for (const [name, per] of [['neutral', 0], ['computer', -1], ['one a side', 1], ['everything', 9], ['worst', -2]] as const) {
    const mg = t.mgmt, fm = t.fam; lg.userTid = null; lg.humans = [];
    if (per !== -1) { lg.userTid = t.tid; lg.humans = [t.tid]; const ch: any = per === -2 ? best(t.tid, 9, true) : best(t.tid, per); t.mgmt = { mode: 'auto', depth: 10, youth: 0, minutes: {}, choice: ch }; t.fam = Object.fromEntries(Object.entries(ch).map(([g, o]) => [g, { [o as string]: 1 }])); }
    let m = 0, w = 0, n = 0; const rng = new Rng(99);
    for (let r = 0; r < reps; r++) for (const o of T) { if (o === t) continue; const home = r % 2 === 0; const A = teamIn(lg, t, rng, o.tid), B = teamIn(lg, o, rng, t.tid); const g = simGame(home ? A : B, home ? B : A, { season: lg.season, po: false, rng }); const d = (home ? 1 : -1) * (g.home.pts - g.away.pts); m += d; w += d > 0 ? 1 : 0; n++; }
    t.mgmt = mg; t.fam = fm; out.push(`${name} ${(82 * w / n).toFixed(0)} W ${(m / n).toFixed(1)}`); (tot[name] ??= []).push([82 * w / n, m / n]);
  }
  if (process.env.V) console.log(t.abbr, teamStrength(lg, t.tid).toFixed(1), out.join(' | '));
}
for (const [k, v] of Object.entries(tot) as any) console.log(y, k.padEnd(11), 'mean W', (v.reduce((a: number, x: any) => a + x[0], 0) / v.length).toFixed(1), 'net', (v.reduce((a: number, x: any) => a + x[1], 0) / v.length).toFixed(2));
