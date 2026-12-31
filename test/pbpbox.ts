// After every event of the play-by-play the points booked so far add up to the score on it, and the fouls to the box score.
import { boot } from './harness';
import { newLeague, playSingle } from '../src/league/league';
import { setEraCal } from '../src/engine/game';
import cal from '../src/engine/eracal.json';
boot(); setEraCal(cal as any);
const lg: any = newLeague(0, 5, undefined, { start: 2004, classMode: 'real', futureMode: 'shuffle' }); let bad = 0, n = 0, badF = 0;
for (let i = 0; i < 12; i++) { const g = lg.schedule.find((x: any) => x.day === lg.day && !x.done); const r = playSingle(lg, g.home, g.away)!; const side: any = {}; r.res?.home; const H = new Set((r as any).res.home.players.map((p: any) => p.pid)); let h = 0, a = 0; const pf: any = {};
  for (const e of r.pbp as any[]) { for (const d of e.d ?? []) { if (d[1] === 'pts') H.has(d[0]) ? h += d[2] : a += d[2]; if (d[1] === 'pf') pf[d[0]] = (pf[d[0]] ?? 0) + d[2]; } n++; if (h !== e.hs || a !== e.as) { bad++; if (bad < 6) console.log(e.k, e.txt, e.as, e.hs, 'sum', a, h); } }
  for (const p of [...(r as any).res.home.players, ...(r as any).res.away.players]) if ((pf[p.pid] ?? 0) !== p.st.pf) badF++; r.commit(); }
console.log('events', n, 'score does not match the box', bad, 'fouls off', badF);
