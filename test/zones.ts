// Shot zones: frequency and FG% by distance band (basketball-reference bands), corner threes, and open vs
// contested at the rim (the shooter's edge `od` on the shot) – from the play-by-play of N games per season.
import { boot } from './harness';
import { newLeague, teamIn } from '../src/league/league';
import { simGame, setEraCal } from '../src/engine/game';
import cal from '../src/engine/eracal.json';
import { Rng } from '../src/rng';
boot(); setEraCal(cal as any);
const seasons = (process.argv[2] ?? '2000,2011,2024').split(',').map(Number), N = +(process.argv[3] ?? 300);
for (const S of seasons) {
  const lg: any = newLeague(0, 5, undefined, { start: S });
  const tids = Object.keys(lg.teams).filter(t => lg.teams[t].roster?.length || Object.values(lg.players).some((p: any) => p.tid === t));
  const rng = new Rng(11);
  const B: Record<string, [number, number]> = {}; const add = (k: string, m: boolean) => { const b = B[k] ??= [0, 0]; b[1]++; if (m) b[0]++; };
  let fga = 0;
  for (let g = 0; g < N; g++) {
    const h = tids[Math.floor(rng.next() * tids.length)]; let a = h; while (a === h) a = tids[Math.floor(rng.next() * tids.length)];
    const r: any = simGame(teamIn(lg, lg.teams[h], rng, a), teamIn(lg, lg.teams[a], rng, h), { season: S, po: false, rng: new Rng(g + 1), pbp: true });
    for (const e of r.log ?? r.pbp ?? []) {
      if (!/^(make|miss)[23]$|^blk$/.test(e.k) || e.x == null) continue;
      const made = e.k.startsWith('make'), three = e.k.endsWith('3') || (e.k === 'blk' && false);
      const d = Math.hypot(e.x - 25, e.y - 5.25);
      fga++;
      const band = three ? (e.y <= 14 && (e.x < 3.5 || e.x > 46.5) ? '3P corner' : '3P arc') : d < 3 ? '0-3' : d < 10 ? '3-10' : d < 16 ? '10-16' : '16-3P';
      add(band, made); add(three ? '3P' : '2P', made);
      if (!three && d < 3) add(e.op ? 'rim open' : 'rim contested', made);
      if (three) add(e.op ? '3P open' : '3P contested', made);
      if (e.sk) add('kind ' + e.sk, made);
    }
  }
  console.log(`== ${S}  (${N} games, ${fga} FGA)`);
  for (const k of ['0-3', '3-10', '10-16', '16-3P', '3P', '3P corner', '3P arc', '2P', 'rim open', 'rim contested', '3P open', '3P contested'])
    if (B[k]) console.log(`  ${k.padEnd(24)} share ${(100 * B[k][1] / fga).toFixed(1).padStart(5)}%  FG% ${(B[k][0] / B[k][1]).toFixed(3)}`);
  console.log('  kinds:', Object.entries(B).filter(([k]) => k.startsWith('kind')).map(([k, v]) => `${k.slice(5)} ${(100 * v[1] / fga).toFixed(1)}%/${(v[0] / v[1]).toFixed(2)}`).join('  '));
}
