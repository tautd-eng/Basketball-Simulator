// Late in the regular season: which of today's games matter most – a loss that ends a team's season,
// a win that clinches, or two teams racing for the same line meeting each other.
import type { League } from '../types';
import { playoffFormat } from './league';

export interface Stake { k: 'out' | 'clinch' | 'race'; tid?: string; text: string; tip: string }

/** The lines that matter in a conference: [top-K, its name]. */
function lines(lg: League): [number, string, string][] {
  const f = playoffFormat(lg.season, lg);
  if (f.playIn) return [[f.perConf - 2, 'a playoff spot (no play-in)', 'top-6'], [f.perConf + 2, 'the play-in', 'play-in']];
  return [[f.perConf, 'the playoffs', 'playoffs']];
}

/** Stakes of today's games (only once every team has at most ~15 games left). */
export function gameStakes(lg: League, games: { home: string; away: string }[]): Record<string, Stake[]> {
  const out: Record<string, Stake[]> = {};
  if (lg.phase !== 'regular') return out;
  const left: Record<string, number> = {};
  for (const g of lg.schedule) if (!g.done) { left[g.home] = (left[g.home] ?? 0) + 1; left[g.away] = (left[g.away] ?? 0) + 1; }
  const act = Object.values(lg.teams).filter(t => t.active !== false);
  const maxLeft = Math.max(0, ...act.map(t => left[t.tid] ?? 0));
  if (maxLeft > 15) return out;
  const L = lines(lg);
  const playing = new Set(games.flatMap(g => [g.home, g.away]));
  const conf = (c: string) => act.filter(t => t.conf === c);
  const maxW = (tid: string) => lg.teams[tid].w + (left[tid] ?? 0);
  const nick = (tid: string) => lg.teams[tid].name;
  for (const g of games) {
    const st: Stake[] = [];
    for (const tid of [g.home, g.away]) {
      const t = lg.teams[tid], others = conf(t.conf).filter(x => x.tid !== tid);
      for (const [K, what, tag] of L) {
        const short = tag === 'top-6' ? 'top 6' : tag;
        if (K <= 0 || K >= others.length + 1) continue;
        const ahead = (w: number) => others.filter(x => x.w > w).length;              // already out of reach
        const canReach = (w: number) => others.filter(x => maxW(x.tid) >= w).length;  // could still catch him
        const elim = ahead(maxW(tid)) >= K;
        const clinched = canReach(t.w) < K;
        if (elim || clinched) continue;
        // a loss tonight: is he out (whatever else happens)?
        if (ahead(maxW(tid) - 1) >= K) { st.push({ k: 'out', tid, text: `${t.abbr} must win – a loss is out (${short})`, tip: `A loss and the ${nick(tid)} are out of ${what}.` }); break; }
        // or out if the teams just ahead of him also win tonight
        const ifRivalsWin = others.filter(x => x.w + (playing.has(x.tid) && x.tid !== g.home && x.tid !== g.away ? 1 : 0) > maxW(tid) - 1).length;
        if (ifRivalsWin >= K) { st.push({ k: 'out', tid, text: `${t.abbr} facing elimination (${short})`, tip: `If the ${nick(tid)} lose and the teams ahead of them win tonight, they are out of ${what}.` }); break; }
        // a win tonight clinches?
        if (canReach(t.w + 1) < K) { st.push({ k: 'clinch', tid, text: `${t.abbr} can clinch ${short === 'top 6' ? 'a top-6 seed' : short === 'play-in' ? 'the play-in' : 'the playoffs'}`, tip: `A win and the ${nick(tid)} have clinched ${what}.` }); break; }
      }
    }
    // head to head: same conference, close in the standings, around a line
    const a = lg.teams[g.home], b = lg.teams[g.away];
    if (a.conf === b.conf) {
      const ord = conf(a.conf).sort((x, y) => y.w / Math.max(1, y.w + y.l) - x.w / Math.max(1, x.w + x.l));
      const ra = ord.findIndex(x => x.tid === a.tid) + 1, rb = ord.findIndex(x => x.tid === b.tid) + 1;
      const gb = Math.abs((a.w - a.l) - (b.w - b.l)) / 2;
      const races: [number, string][] = [[1, 'the top seed'], ...L.map(([K, , n]) => [K, n === 'top-6' ? 'a top-6 seed' : n === 'play-in' ? 'the last play-in spot' : 'the last playoff spot'] as [number, string])];
      if (gb <= 2) for (const [K, name] of races) {
        const near = (r: number) => r >= K - 1 && r <= K + 1;
        if (near(ra) && near(rb) && Math.min(ra, rb) <= K && Math.max(ra, rb) >= (K === 1 ? 2 : K)) {
          st.push({ k: 'race', text: `Race for ${name}`, tip: `${a.abbr} (${ra}.) and ${b.abbr} (${rb}.) in the ${a.conf === 'E' ? 'East' : a.conf === 'W' ? 'West' : 'conference'}, ${gb === 0 ? 'level' : `${gb} game${gb === 1 ? '' : 's'} apart`} – head to head for ${name}.` });
          break;
        }
      }
    }
    if (st.length) out[g.home + g.away] = st;
  }
  return out;
}
