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
