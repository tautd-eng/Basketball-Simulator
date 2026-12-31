// Spread of wins against the real season: bun test/dom.ts START... (OLD=1: tactics without the cap)
import { boot, corr } from './harness';
import { newLeague, simDay, activeTeams } from '../src/league/league';
import { setEraCal, FIT, C } from '../src/engine/game';
import { teamStrength } from '../src/ai/value';
import { seasonInfo } from '../src/data';
import cal from '../src/engine/eracal.json';
if (process.env.OLD) Object.assign(FIT, { lin: 1, cap: 1e9, toLin: 1, toCap: 1e9, cxCap: 1e9 });
if (process.env.CX) Object.assign(C, JSON.parse(process.env.CX));
boot(); setEraCal(cal as any);
const sd = (v: number[]) => { const m = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length); };
for (const y of process.argv.slice(2).map(Number)) for (const seed of [5, 6]) {
  const lg: any = newLeague(0, seed, undefined, { start: y, classMode: 'real', futureMode: 'shuffle' } as any);
  for (let i = 0; i < 3; i++) simDay(lg);
  const s0: any = {}; for (const t of activeTeams(lg) as any[]) s0[t.tid] = teamStrength(lg, t.tid);
  while (lg.phase === 'regular') simDay(lg);
  const T = activeTeams(lg) as any[], g = T[0].w + T[0].l;
  let real = ''; try { const si: any = seasonInfo(y); const r = Object.values(si.teams).map((t: any) => t.w / (t.w + t.l)); if (r.every(x => x > 0)) real = `real sd ${(82 * sd(r)).toFixed(1)} max ${(82 * Math.max(...r)).toFixed(0)}; corr with real ${corr(T.map(t => t.w), T.map(t => (si.teams[t.tid]?.w ?? 41))).toFixed(2)}`; } catch { /* */ }
  const w = T.map(t => 82 * t.w / g).sort((a, b) => b - a);
  while (lg.phase === 'playoffs') simDay(lg);
  const ch = lg.history.at(-1).champion, rk = [...T].sort((a, b) => s0[b.tid] - s0[a.tid]).findIndex(t => t.tid === ch) + 1;
  console.log(y, `wins sd ${sd(w).toFixed(1)} top ${w.slice(0, 3).map(x => x.toFixed(0)).join(' ')} low ${w.slice(-2).map(x => x.toFixed(0)).join(' ')} corr str-wins ${corr(T.map(t => s0[t.tid]), T.map(t => t.w)).toFixed(2)} champion strength #${rk} | ${real} | ppg ${(T.reduce((a, t) => a + t.pf, 0) / T.reduce((a, t) => a + t.w + t.l, 0)).toFixed(1)}`);
}
