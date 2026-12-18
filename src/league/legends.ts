// A franchise's all-time greats in this league (seasons played in it – not the real history before it began):
// what each gave the team, and the titles won with it. The top ten are kept on the team (t.greats) at the end of
// every season, so their records stay even if a player ever leaves the league's files.
import { League } from '../types';

export interface Great { pid: string; name: string; gp: number; pts: number; reb: number; ast: number; ss: number[]; titles: number }
const firstSim = (lg: League) => (lg as any).start ?? lg.history.find((h: any) => !(h.notes ?? []).some((n: string) => /really happened/.test(n)))?.season ?? lg.season;

export function legends(lg: League, tid: string, live = true): { list: Great[]; champ: number[] } {
  const start = firstSim(lg);
  const champ = lg.history.filter((h: any) => h.champion === tid && h.season >= start).map((h: any) => h.season).sort((a: number, b: number) => b - a);
  const cs = new Set(champ);
  const by = new Map<string, Great>();
  const add = (pid: string, name: string, s: number, gp: number, pts: number, reb: number, ast: number) => {
    let r = by.get(pid); if (!r) { r = { pid, name, gp: 0, pts: 0, reb: 0, ast: 0, ss: [], titles: 0 }; by.set(pid, r); }
    r.gp += gp; r.pts += pts; r.reb += reb; r.ast += ast; if (!r.ss.includes(s)) { r.ss.push(s); if (cs.has(s)) r.titles++; }
  };
  for (const p of Object.values(lg.players) as any[]) {
    for (const c of p.career) if (!c.po && c.tid === tid && c.s >= start && c.gp > 0) add(p.id, p.name, c.s, c.gp, c.pts, c.orb + c.drb, c.ast);
    if (live && p.tid === tid && p.cur?.gp && (lg.phase === 'regular' || lg.phase === 'playoffs')) add(p.id, p.name, lg.season, p.cur.gp, p.cur.pts, p.cur.orb + p.cur.drb, p.cur.ast);
  }
  // the greats kept on the team whose player is no longer in the league's files
  for (const g of ((lg.teams[tid] as any)?.greats ?? []) as Great[]) if (!lg.players[g.pid] && !by.has(g.pid)) by.set(g.pid, { ...g, ss: [...g.ss] });
  const v = (r: Great) => r.pts + 1.1 * r.reb + 1.6 * r.ast + 400 * r.titles;
  return { list: [...by.values()].filter(r => r.gp >= 50).sort((a, b) => v(b) - v(a)).slice(0, 10), champ };
}

/** At the end of a season: keep every franchise's top ten. */
export function keepGreats(lg: League) {
  for (const t of Object.values(lg.teams) as any[]) {
    if (!t.active && !t.greats) continue;
    const { list } = legends(lg, t.tid, false);
    const kept: Great[] = t.greats ?? [];
    // anyone who was ever in the top ten stays kept (updated if he is still in it)
    const m = new Map(kept.map(g => [g.pid, g]));
    for (const g of list) m.set(g.pid, { ...g, ss: [...g.ss].sort((a, b) => a - b) });
    t.greats = [...m.values()];
  }
}
