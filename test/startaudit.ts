// Every starting season: is everybody there, once, on the right team? Are the draft rights abroad right? Does a fantasy draft
// take everyone into the pool and hand everyone out once? bun test/startaudit.ts [from] [to] [v]
import { boot } from './harness';
import { newLeague } from '../src/league/league';
import { fantasyPool, fantasyAdvance } from '../src/league/fantasy';
import { classFor } from '../src/league/classes';
import { setEraCal } from '../src/engine/game';
import { H, seasonInfo, LAST_SEASON, shownOvr } from '../src/data';
import { ageIn } from '../src/players';
import { ROSTERS_2027, INACTIVE_2027, OUT_2027, RETIRED_2027 } from '../src/rosters2027';
import cal from '../src/engine/eracal.json';
boot(); setEraCal(cal as any);
const A = +(process.argv[2] ?? 1980), B = +(process.argv[3] ?? LAST_SEASON + 1), V = process.argv[4] === 'v';
const tot: Record<string, string[]> = {}; const bad = (k: string, s: number, t: string) => (tot[k] ??= []).push(`${s}: ${t}`);
const nm = (pid: string) => `${H.players[pid]?.n ?? '??'} (${pid})`;
for (let S = A; S <= B; S++) {
  for (const fantasy of [false, true]) {
    const lg: any = newLeague(0, 11, undefined, { start: S, classMode: 'real', futureMode: 'shuffle', fantasy });
    const ps = (Object.values(lg.players) as any[]).filter(p => !p.prospect), on = ps.filter(p => p.tid), tag = fantasy ? 'F ' : '';
    if (lg.season !== S) bad('wrong season', S, String(lg.season));
    // once on one team, both ways
    const seen = new Map<string, string>();
    for (const t of Object.values(lg.teams) as any[]) { for (const pid of t.roster) { if (seen.has(pid)) bad(tag + 'on two rosters', S, `${nm(pid)} ${seen.get(pid)} ${t.tid}`); seen.set(pid, t.tid); if (lg.players[pid]?.tid !== t.tid) bad(tag + 'roster and player disagree', S, nm(pid)); } if (!fantasy && (t.roster.length < 13 || t.roster.length > 15)) bad('roster size', S, `${t.abbr} ${t.roster.length}`); }
    for (const p of on) if (!seen.has(p.id)) bad(tag + 'has a team, not on its roster', S, nm(p.id));
    for (const p of on) if (p.stash) bad(tag + 'abroad and on a team', S, nm(p.id));
    // the same man twice under two ids (name and birthday), and two active men with one name
    const who = new Map<string, any>(), names = new Map<string, any>();
    for (const p of ps) { const h = H.players[p.id] as any, k = h?.n + '|' + h?.b; if (who.has(k)) bad(tag + 'same man twice', S, `${p.id} ${who.get(k).id} ${h?.n}`); who.set(k, p); if (!p.retired) { if (names.has(p.name)) bad(tag + 'two with one name', S, `${p.name}: ${p.id}, ${names.get(p.name).id}`); names.set(p.name, p); } }
    // copies never at the start
    for (const p of ps) if (p.id.includes('~')) bad(tag + 'a copy', S, nm(p.id));
    for (const p of ps) { const a = ageIn(p, S); if (!(a >= 17 && a <= 46)) bad(tag + 'age', S, `${nm(p.id)} ${a}`); if (p.z.some((x: number) => !isFinite(x))) bad(tag + 'broken ratings', S, nm(p.id)); if (!p.pos) bad(tag + 'no position', S, nm(p.id)); if (!p.stash && !p.contract) bad(tag + 'no contract', S, nm(p.id)); }
    // in the league and in a coming draft class as well
    const inLg = new Set(ps.map(p => p.id)), coming = new Map<string, number>();
    for (let y = S; y <= LAST_SEASON; y++) for (const pid of H.classes[String(y)] ?? []) { if (coming.has(pid)) bad(tag + 'in two classes', S, `${nm(pid)} ${coming.get(pid)} ${y}`); coming.set(pid, y); if (inLg.has(pid)) bad(tag + 'in the league and in a class', S, `${nm(pid)} class ${y}`); }
    const und = new Set<string>(); for (let y = S + 1; y <= LAST_SEASON; y++) for (const pid of H.arrivals[String(y)] ?? []) { und.add(pid); if (coming.has(pid)) bad(tag + 'arrives undrafted and is in a class', S, `${nm(pid)} ${y} class ${coming.get(pid)}`); if (inLg.has(pid)) bad(tag + 'in the league and still to arrive', S, `${nm(pid)} ${y}`); }
    if (!fantasy) {
      const si = seasonInfo(S <= LAST_SEASON ? S : LAST_SEASON);
      for (const [pid, hp] of Object.entries(H.players) as any) { if (pid.includes('~')) continue;
        const row = hp.s.find((r: any) => r[0] === S);
        if (row) { const p = lg.players[pid]; if (!p) bad('played this season, missing', S, `${nm(pid)} ${row[1]} ${row[3]} min`); else if (!p.tid && row[3] > 400) bad('played 400+ min, no team', S, `${nm(pid)} ${row[1]} ${row[3]} min`); else if (p.tid && p.tid !== row[1]) bad('other team than in the data', S, `${nm(pid)} ${row[1]} → ${p.tid}`); if (!lg.teams[row[1]]) bad('his team does not exist', S, `${nm(pid)} ${row[1]}`); }
        else if (S <= LAST_SEASON && hp.s.length && !lg.players[pid] && !coming.has(pid) && !und.has(pid) && hp.s[hp.s.length - 1][0] > S) bad('still to play, nowhere', S, `${nm(pid)} drafted ${hp.d?.join('/') ?? '-'} first ${hp.s[0][0]}`);
      }
      for (const p of ps.filter(p => p.stash)) { if (p.rights && !lg.teams[p.rights]) bad('rights with a team that does not exist', S, `${nm(p.id)} ${p.rights}`); if (!p.rights && !p.away) bad('abroad, no rights', S, nm(p.id)); if (!(p.stash > S)) bad('abroad, debut not later', S, `${nm(p.id)} ${p.stash}`); const first = H.players[p.id].s[0]?.[1]; if (V && p.rights && first && first !== p.rights) bad('~ rights elsewhere at his debut', S, `${nm(p.id)} ${p.rights} → ${first} ${p.stash}`); }
      if (S > LAST_SEASON) {
        for (const [tid, ids] of Object.entries(ROSTERS_2027)) for (const pid of [...ids, ...(INACTIVE_2027[tid] ?? [])]) if (!H.players[pid]) bad('on a 2026–27 list, not in the data', S, `${pid} ${tid}`);
        for (const pid of Object.keys(OUT_2027)) if (!lg.players[pid]?.tid) bad('hurt list, no team', S, pid);
        for (const p of on) if (RETIRED_2027.includes(p.id)) bad('retired, on a team', S, nm(p.id));
        for (const [pid, hp] of Object.entries(H.players) as any) if (!hp.s.length && !lg.players[pid] && !pid.includes('~')) bad('drafted or listed, never played, nowhere', S, `${nm(pid)} ${hp.d?.join('/') ?? '-'}`);
      }
      if (V) console.log(S, 'teams', Object.keys(lg.teams).length, 'on teams', on.length, 'free', ps.filter(p => !p.tid && !p.stash && !p.retired).length, 'abroad', ps.filter(p => p.stash).length);
    } else {
      const all = ps.filter(p => !p.retired), pool = fantasyPool(lg); if (pool.length !== all.length) { const inP = new Set(pool.map(p => p.id)); bad('F not in the pool', S, all.filter(p => !inP.has(p.id)).slice(0, 6).map(p => nm(p.id) + (p.stash ? ' abroad ' + p.rights : '')).join(', ')); }
      const before = new Set(all.map(p => p.id)); lg.userTid = null; fantasyAdvance(lg, true);
      const got = new Map<string, number>(); for (const k of lg.fantasy.picks) { if (got.has(k.pid)) bad('F picked twice', S, nm(k.pid)); got.set(k.pid, k.pick); if (!before.has(k.pid)) bad('F picked from nowhere', S, nm(k.pid)); }
      const r = new Map<string, string>(); for (const t of Object.values(lg.teams) as any[]) { if (t.roster.length < 13 || t.roster.length > 15) bad('F roster size after', S, `${t.abbr} ${t.roster.length}`); for (const pid of t.roster) { if (r.has(pid)) bad('F on two rosters after', S, nm(pid)); r.set(pid, t.tid); if (lg.players[pid].tid !== t.tid) bad('F disagree after', S, nm(pid)); } }
      for (const k of lg.fantasy.picks) { const p = lg.players[k.pid]; if (p.stash ? p.rights !== k.tid : p.tid !== k.tid) bad('F pick is not with his team', S, `${nm(k.pid)} ${k.tid} ${p.tid} ${p.rights}`); }
      for (const p of Object.values(lg.players) as any[]) { if (p.tid && !r.has(p.id)) bad('F team without him after', S, nm(p.id)); if (!before.has(p.id) && !p.prospect) bad('F new man after', S, nm(p.id)); if (p.stash && !got.has(p.id)) bad('F abroad, not picked, still abroad', S, nm(p.id)); if (!p.contract && !p.stash) bad('F no contract after', S, nm(p.id)); }
      const left = (Object.values(lg.players) as any[]).filter(p => !p.tid && !p.stash && !p.retired && !p.prospect).sort((a, b) => shownOvr(b.z, b.id) - shownOvr(a.z, a.id)); if (left[0] && shownOvr(left[0].z, left[0].id) >= 80) bad('F good man left over', S, left.slice(0, 4).map(p => `${p.name} ${shownOvr(p.z, p.id)} ${ageIn(p, S)}y`).join(', '));
    }
  }
}
for (const [k, xs] of Object.entries(tot)) console.log(`\n## ${k}: ${xs.length}\n` + xs.slice(0, +(process.env.N ?? 14)).join('\n'));
