import { H } from './data';
/** Put a player on a roster – once: a second add (a re-sign, a trade back, a duplicate event) never lists him twice. */
export function addRoster(roster: string[], pid: string) { if (!roster.includes(pid)) roster.push(pid); }
/** Repair: every roster lists each player once, and only players whose team it is. */
export function cleanRosters(lg: any) {
  let fixed = 0;
  for (const [tid, t] of Object.entries(lg.teams) as any) {
    const seen = new Set<string>();
    const keep = t.roster.filter((pid: string) => { const p = lg.players[pid]; const ok = !!p && !p.retired && p.tid === tid && !seen.has(pid); seen.add(pid); if (!ok) fixed++; return ok; });
    t.roster = keep;
  }
  // a player whose team does not list him: put him back on it
  for (const p of Object.values(lg.players) as any[]) if (p.tid && !p.retired && lg.teams[p.tid] && !lg.teams[p.tid].roster.includes(p.id)) { lg.teams[p.tid].roster.push(p.id); fixed++; }
  return fixed;
}

/**
 * Older saves: a league started after another save with copied players ("pid~…") had been opened got those copies
 * on its opening rosters too – every such player twice. A real copy only ever arrives through a draft class (after the
 * league began); one that was there from the start (or came as a stashed draft pick) is the stray: it is retired
 * (box scores and records keep their names) and leaves every roster.
 */
export function removeStrayCopies(lg: any): number {
  let n = 0;
  for (const p of Object.values(lg.players) as any[]) {
    if (!p.id.includes('~') || p.retired) continue;
    const base = lg.players[p.id.split('~')[0]];
    if (!base) continue;
    if (!(p.entered <= lg.start || p.stash)) continue;
    if (p.prospect && !p.stash) continue;
    for (const t of Object.values(lg.teams) as any[]) {
      const i = t.roster.indexOf(p.id); if (i >= 0) t.roster.splice(i, 1);
      if (t.depth) for (const k of Object.keys(t.depth)) if (Array.isArray(t.depth[k])) t.depth[k] = t.depth[k].filter((x: string) => x !== p.id);
    }
    p.tid = null; delete p.stash; delete p.rights; delete p.rfa;
    p.retired = lg.season; p.stray = true;
    n++;
  }
  // the original takes his plain name back
  if (n) for (const p of Object.values(lg.players) as any[]) if (!p.id.includes('~') && / II$/.test(p.name) && !/ II$/.test(H.players[p.id]?.n ?? '')) {
    const nm = p.name.replace(/ II$/, '');
    if (!Object.values(lg.players).some((q: any) => q !== p && !q.retired && q.name === nm)) p.name = nm;
  }
  return n;
}
