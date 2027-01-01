// Rookies: nobody is a rookie twice, nobody with seasons behind him is in the rookie race; men from abroad are rookies in the
// season they first play here. bun test/rookies.ts [years] [start]
import { boot } from './harness';
import { newLeague, simDay } from '../src/league/league';
import { runDraftPhase, startNewSeason } from '../src/league/offseason';
import { fantasyAdvance } from '../src/league/fantasy';
import { computeAwards } from '../src/league/awards';
import { setEraCal } from '../src/engine/game';
import { isRookie } from '../src/players';
import cal from '../src/engine/eracal.json';
boot(); setEraCal(cal as any);
const years = +(process.argv[2] ?? 4);
for (const [S, f, d] of [[2010, true, 0], [2010, false, 1], [1986, true, 0.5], [2027, false, 0]] as [number, boolean, number][]) {
  if (process.argv[3] && S !== +process.argv[3]) continue;
  const l: any = newLeague(d, 7, undefined, { start: S, classMode: 'shuffle', futureMode: 'shuffle', fantasy: f }); if (f) fantasyAdvance(l, true);
  const roy = new Map<string, number>(); let bad = 0, abroad = 0, n = 0, neg = 0;
  for (let y = 0; y < years; y++) {
    while (l.phase === 'regular') { simDay(l); }
    const aw = computeAwards(l, l.season, 82), rs = new Set([...aw.allRookie.flat(), ...(aw.votes.roy ?? []).map((v: any) => v.pid)]);
    for (const pid of rs) { const p = l.players[pid]; n++; if (roy.has(pid) || p.career.some((c: any) => c.s < l.season && c.gp > 0)) { bad++; console.log('  again', l.season, p.name, p.entered, p.career.map((c: any) => c.s).join(',')); } roy.set(pid, l.season); if (p.draft?.year < l.season - 1) abroad++; }
    for (const p of Object.values(l.players) as any[]) if (p.tid && p.cur.gp > 0 && p.entered > l.season) { neg++; if (neg < 4) console.log('  plays before he entered', l.season, p.name, p.entered); }
    while (l.phase === 'playoffs') simDay(l); runDraftPhase(l); startNewSeason(l);
  }
  console.log(S, f ? 'fantasy' : 'real', 'destiny', d, '| in the rookie races', n, '| not rookies', bad, '| drafted years before', abroad, '| playing before they entered', neg);
}
