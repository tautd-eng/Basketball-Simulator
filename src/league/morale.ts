// Personalities and the locker room. Every player has a character (ego, leadership, professionalism – stable,
// like his priorities in prefs.ts) and a mood that moves week by week: his role against what he expects for a
// player of his standing on the team, winning against how much he cares about it, a leader on the team lifting
// everybody, two big egos on a losing team grinding on each other. The mood shows on his card and the roster;
// in games it adds to the chemistry (a happy team plays a little better together); a star who stays unhappy
// with his role may ask for a trade – and takes it back once he is happy again.
import { hash01, Rng } from '../rng';
import { League, Player } from '../types';
import { ageIn } from '../players';
import { shownOvr } from '../data';
import { traits } from './prefs';
import { pushFeed } from './feed';

export interface Persona { ego: number; lead: number; pro: number }
// chem: how much a happy player adds to the team's chemistry on the floor – 0: winning makes players happy, and happy
// players playing better made the winners win more and more (a loop that built super-teams)
export const MOOD = { rate: 0.35, chem: 0, reqMood: -0.55, reqWeeks: 3, reqChance: 0.3, reqOvr: 76, okMood: 0.25 };

/** Character, 0–1 each: stable for the player; leadership grows with age, ego with stardom. */
export function persona(p: Player, season: number): Persona {
  const h = (k: string) => hash01(p.id + k);
  const age = ageIn(p, season), o = shownOvr(p.z, p.id);
  const c = (x: number) => Math.max(0, Math.min(1, x));
  return {
    ego: c(0.1 + 0.65 * h('ego') + (o >= 82 ? 0.12 : 0) + (o >= 88 ? 0.08 : 0) - (age >= 33 ? 0.1 : 0)),
    lead: c(0.05 + 0.6 * h('lead') + (age >= 28 ? 0.12 : 0) + (age >= 32 ? 0.12 : 0) + (o >= 80 ? 0.06 : 0)),
    pro: c(0.15 + 0.75 * h('pro') + (age >= 30 ? 0.05 : 0)),
  };
}

/** The labels that describe him (character and priorities). */
export function personaTags(p: Player, season: number): { t: string; d: string; good?: boolean; bad?: boolean }[] {
  const ps = persona(p, season), tr = traits(p, season), out: { t: string; d: string; good?: boolean; bad?: boolean }[] = [];
  if (ps.lead >= 0.7) out.push({ t: 'Leader', d: 'Lifts the mood of the whole locker room.', good: true });
  if (ps.ego >= 0.75) out.push({ t: 'Big ego', d: 'Wants his shots and minutes; on a losing team he clashes with other big egos.', bad: true });
  if (ps.pro >= 0.82) out.push({ t: 'Professional', d: 'Takes any role without complaint.', good: true });
  if (ps.pro <= 0.3) out.push({ t: 'Moody', d: 'Takes a bad week hard.', bad: true });
  if (tr.win >= 0.72) out.push({ t: 'Ring chaser', d: 'Losing wears on him more than on most.' });
  if (tr.loyal >= 0.6) out.push({ t: 'Loyal', d: 'Prefers to stay with his team.', good: true });
  if (tr.money >= 0.82) out.push({ t: 'Money first', d: 'The contract comes before everything.' });
  if (tr.role >= 0.75) out.push({ t: 'Wants a big role', d: 'Minutes matter a lot to him.' });
  return out;
}

/** Minutes a player of this standing on his team expects (by his rank in the rotation). */
const EXPECT = [34, 32, 30, 28, 26, 22, 19, 16, 12];
export function expectedMin(lg: League, p: Player) {
  const t = p.tid ? lg.teams[p.tid] : null;
  if (!t) return 0;
  const rank = t.roster.map(pid => lg.players[pid]).filter(Boolean).sort((a, b) => shownOvr(b.z, b.id) - shownOvr(a.z, a.id)).findIndex(x => x.id === p.id);
  return rank < 0 ? 0 : EXPECT[rank] ?? 6;
}

/** His minutes a game this season (the games he played: a coach's DNP shows as few games, an injury does not count). */
function minutesNow(lg: League, p: Player) {
  const c = p.cur;
  if (!c?.gp || !p.tid) return null;
  return { mpg: c.min / c.gp, gp: c.gp };
}

/** Every week of the season: moods move toward what the week says; requests come (and go). */
export function weeklyMorale(lg: League, rng: Rng) {
  const S = lg.season;
  for (const t of Object.values(lg.teams)) {
    if (!t.active) continue;
    const ps = t.roster.map(pid => lg.players[pid]).filter(Boolean) as any[];
    const wp = (t.w + t.l) ? t.w / (t.w + t.l) : 0.5;
    // the locker room: leaders who are happy lift it; big egos on a losing team grind
    const leaders = ps.filter(q => persona(q, S).lead >= 0.7 && shownOvr(q.z, q.id) >= 72 && (q.mood ?? 0) > -0.2);
    const egos = ps.filter(q => persona(q, S).ego >= 0.75 && shownOvr(q.z, q.id) >= 80);
    for (const p of ps) {
      if (p.injury > 10) continue;
      const pr = persona(p, S), tr = traits(p, S);
      const why: string[] = [];
      let target = 0.1;
      const m = minutesNow(lg, p), exp = expectedMin(lg, p);
      if (m && m.gp >= 4) {
        const gap = Math.max(-1, Math.min(0.5, (m.mpg - exp) / 10));
        const k = (0.5 + tr.role) * (0.7 + 0.6 * pr.ego) * (1.15 - 0.6 * pr.pro);
        target += 0.75 * gap * k;
        if (gap * k <= -0.35) why.push(`unhappy with his minutes (${m.mpg.toFixed(0)} a game, expects ~${exp})`);
        else if (gap >= 0.25) why.push('happy with his role');
      }
      if (t.w + t.l >= 8) {
        // a star expects to win: losing weighs more the better he is
        const w = (wp - 0.5) * 2 * (0.3 + 0.9 * tr.win) * (1 + Math.max(0, shownOvr(p.z, p.id) - 75) / 15);
        target += 0.65 * w;
        if (w <= -0.35) why.push('the losing wears on him');
        else if (w >= 0.35) why.push('enjoys the winning');
      }
      const lift = Math.min(0.15, 0.08 * leaders.filter(q => q !== p).length);
      if (lift > 0) { target += lift; if (lift >= 0.08 && target < 0.4) why.push(`${leaders.find(q => q !== p)?.name} keeps the room together`); }
      if (pr.ego >= 0.75 && wp < 0.55 && t.w + t.l >= 10) {
        const others = egos.filter(q => q !== p);
        if (others.length) { target -= Math.min(0.25, 0.12 * others.length); why.push(`friction with ${others[0].name}`); }
      }
      target = Math.max(-1, Math.min(1, target));
      const rate = MOOD.rate * (1.3 - 0.6 * pr.pro);
      p.mood = Math.round(((p.mood ?? 0.15) + rate * (target - (p.mood ?? 0.15))) * 1000) / 1000;
      p.moodWhy = why.slice(0, 3);
      // unhappy for weeks: a story, and maybe a request
      p.moodLow = p.mood <= MOOD.reqMood ? (p.moodLow ?? 0) + 1 : 0;
      const o = shownOvr(p.z, p.id);
      if (p.moodLow === 2 && o >= 78) pushFeed(lg, { k: 'request', lvl: t.tid === lg.userTid || o >= 84 ? 2 : 1, pid: p.id, tid: t.tid, title: `${p.name} unhappy with the ${t.name}`, text: `Reports: ${why[0] ?? 'not happy with how things are going'}.` });
      if (!p.treq && p.moodLow >= MOOD.reqWeeks && o >= MOOD.reqOvr && ageIn(p, S) >= 22 && rng.chance(MOOD.reqChance * (0.6 + pr.ego) * (1 - 0.6 * tr.loyal))) {
        p.treq = { tid: t.tid, s: S, why: 'mood' };
        pushFeed(lg, { k: 'request', lvl: 2, pid: p.id, tid: t.tid, title: `${p.name} wants out`, text: `He has asked the ${t.name} for a trade: ${why[0] ?? 'he is unhappy'}.` });
        lg.news.push({ s: S, t: `${p.name} has asked the ${t.name} for a trade – ${why[0] ?? 'he is unhappy'}.` });
      } else if (p.treq?.why === 'mood' && p.treq.tid === t.tid && p.mood >= MOOD.okMood) {
        delete p.treq;
        lg.news.push({ s: S, t: `${p.name} is happy in ${t.name} again – he no longer wants a trade.` });
      }
    }
  }
}

/** The locker room in one line: mood of the rotation, its leaders, who is unhappy. */
export function lockerRoom(lg: League, tid: string) {
  const S = lg.season, t = lg.teams[tid];
  const ps = t.roster.map(pid => lg.players[pid]).filter(Boolean).sort((a, b) => shownOvr(b.z, b.id) - shownOvr(a.z, a.id)) as any[];
  const rot = ps.slice(0, 9);
  const avg = rot.length ? rot.reduce((a, p) => a + (p.mood ?? 0.15), 0) / rot.length : 0;
  return {
    mood: avg, label: moodLabel(avg),
    leaders: ps.filter(p => persona(p, S).lead >= 0.7 && shownOvr(p.z, p.id) >= 72),
    unhappy: ps.filter(p => (p.mood ?? 0.15) <= -0.3),
  };
}
export const moodLabel = (m: number) => m >= 0.45 ? 'Happy' : m >= 0.05 ? 'Content' : m >= -0.3 ? 'Restless' : 'Unhappy';

/** For the game engine: each player's mood relative to the league's, as chemistry. */
let mKey = '', mMean = 0;
export function moodRel(lg: League, p: Player) {
  const key = `${lg.season}:${lg.phase}:${lg.day}`;
  if (key !== mKey) {
    let s = 0, n = 0;
    for (const t of Object.values(lg.teams)) if (t.active !== false) for (const pid of t.roster) { const q = lg.players[pid] as any; if (q) { s += q.mood ?? 0.15; n++; } }
    mKey = key; mMean = n ? s / n : 0.15;
  }
  return MOOD.chem * (((p as any).mood ?? 0.15) - mMean);
}
