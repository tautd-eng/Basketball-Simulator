// The All-Star weekend, a little past the middle of the regular season: the teams (starters by the fans –
// stars and scorers on good teams – reserves by the coaches), the game itself (East against West, played by the
// engine, no defense to speak of; it counts for nothing), the three-point contest and the slam dunk contest.
// Everything lands in the news, in the player's honours and in lg.allStars for the history.
import { League, Player } from '../types';
import { Rng } from '../rng';
import { shownOvr } from '../data';
import { simGame, prep } from '../engine/game';
import { gmSc } from './awards';
import { marketOf } from './prefs';
import { ageIn } from '../players';
import { pushFeed } from './feed';

export const ASG = { at: 0.56, from: 1951, perConf: 12 };
export interface AllStarWeekend {
  s: number; day: number;
  east: string[]; west: string[]; startE: string[]; startW: string[];
  game?: { e: number; w: number; mvp: string; lines: [string, string, number, number, number, number][] };  // pid, side, min, pts, reb, ast
  three?: { r1: [string, number][]; fin: [string, number][]; winner: string };
  dunk?: { r1: [string, number[]][]; fin: [string, number[]][]; winner: string };
}

const per = (p: Player, k: keyof Player['cur']) => ((p.cur as any)[k] ?? 0) / Math.max(1, p.cur.gp);
const front = (p: Player) => !p.pos.split('-')[0].includes('G');

/** Is it time? (a little past the middle of the regular season, once) */
export function allStarDue(lg: League, G: number) {
  if (lg.phase !== 'regular' || lg.season < ASG.from) return false;
  if ((lg as any).allStars?.[lg.season]) return false;
  const act = Object.values(lg.teams).filter(t => t.active);
  const avg = act.reduce((a, t) => a + t.w + t.l, 0) / Math.max(1, act.length);
  return avg >= G * ASG.at;
}

function pick(lg: League, conf: 'E' | 'W', rng: Rng) {
  const S = lg.season;
  const teams = Object.values(lg.teams).filter(t => t.active && t.conf === conf);
  const wp = (tid: string) => { const t = lg.teams[tid]; return t.w / Math.max(1, t.w + t.l); };
  const pool = teams.flatMap(t => t.roster.map(pid => lg.players[pid])).filter(p => p && p.cur.gp >= 8 && !(p.injury > 6)) as Player[];
  // the fans: points, fame (how good he is), the team and the market
  const fan = (p: Player) => per(p, 'pts') * 1.0 + 0.35 * shownOvr(p.z, p.id) + 6 * wp(p.tid!) + 6 * marketOf(p.tid!) + rng.normal() * 1.5;
  // the coaches: production and winning
  const coach = (p: Player) => (gmSc(p.cur) / p.cur.gp) * (0.85 + 0.3 * wp(p.tid!)) * Math.min(1, p.cur.gp / 20);
  const byFan = [...pool].sort((a, b) => fan(b) - fan(a));
  const start = [...byFan.filter(p => !front(p)).slice(0, 2), ...byFan.filter(front).slice(0, 3)];
  const rest = pool.filter(p => !start.includes(p)).sort((a, b) => coach(b) - coach(a));
  const res: Player[] = [];
  for (const p of rest) {
    if (res.length >= ASG.perConf - 5) break;
    const g = [...start, ...res].filter(x => !front(x)).length, f = [...start, ...res].length - g;
    // keep it balanced: at least four guards and five bigs and forwards
    if (!front(p) && g >= 7) continue;
    if (front(p) && f >= 8) continue;
    res.push(p);
  }
  return { start: start.map(p => p.id), all: [...start, ...res].map(p => p.id) };
}

/** The whole weekend. */
export function runAllStar(lg: League, rng: Rng) {
  const S = lg.season;
  const L = lg as any;
  const E = pick(lg, 'E', rng), W = pick(lg, 'W', rng);
  const w: AllStarWeekend = { s: S, day: lg.day, east: E.all, west: W.all, startE: E.start, startW: W.start };
  (L.allStars ??= {})[S] = w;
  for (const pid of [...E.all, ...W.all]) lg.players[pid]?.awards.push(`${S} All-Star`);
  const mine = [...E.all, ...W.all].filter(pid => lg.players[pid]?.tid === lg.userTid);
  pushFeed(lg, { k: 'allstar', lvl: 2, pid: E.start[0], title: `All-Stars named: ${E.start.concat(W.start).slice(0, 3).map(pid => lg.players[pid]?.name).join(', ')} lead the way`,
    text: `East starters: ${E.start.map(pid => lg.players[pid]?.name).join(', ')}. West starters: ${W.start.map(pid => lg.players[pid]?.name).join(', ')}.${mine.length ? ` Your ${mine.map(pid => lg.players[pid]?.name).join(' and ')} ${mine.length > 1 ? 'are' : 'is'} in.` : ''}` });

  // three-point contest: 25 balls (5 racks, the last of each a money ball worth 2), the best three go again
  const shooters = Object.values(lg.players).filter(p => p.tid && lg.teams[p.tid]?.active && p.cur.gp >= 10 && !(p.injury > 0) && per(p, 'tpa') >= 3)
    .sort((a, b) => (b.cur.tpm / Math.max(1, b.cur.tpa)) * Math.sqrt(per(b, 'tpm')) - (a.cur.tpm / Math.max(1, a.cur.tpa)) * Math.sqrt(per(a, 'tpm'))).slice(0, 8);
  if (shooters.length >= 3) {
    const round = (p: Player) => {
      const pct = p.cur.tpm / Math.max(1, p.cur.tpa);
      const pr = Math.max(0.3, Math.min(0.78, 0.5 + 1.6 * (pct - 0.37) + 0.05 * rng.normal()));
      let sc = 0; for (let i = 0; i < 25; i++) if (rng.chance(pr)) sc += i % 5 === 4 ? 2 : 1;
      return sc;
    };
    const r1 = shooters.map(p => [p.id, round(p)] as [string, number]).sort((a, b) => b[1] - a[1]);
    let fin = r1.slice(0, 3).map(([pid]) => [pid, round(lg.players[pid])] as [string, number]).sort((a, b) => b[1] - a[1]);
    while (fin[0][1] === fin[1][1]) fin = fin.map(([pid, s]) => [pid, s === fin[0][1] ? s + round(lg.players[pid]) / 100 : s] as [string, number]).sort((a, b) => b[1] - a[1]);
    fin = fin.map(([pid, s]) => [pid, Math.floor(s)] as [string, number]);
    w.three = { r1, fin, winner: fin[0][0] };
    lg.players[fin[0][0]].awards.push(`${S} Three-Point Contest`);
    pushFeed(lg, { k: 'allstar', lvl: lg.players[fin[0][0]].tid === lg.userTid ? 3 : 1, pid: fin[0][0], title: `${lg.players[fin[0][0]].name} wins the three-point contest`, text: `${fin[0][1]} points in the final, ahead of ${fin.slice(1).map(([pid, s]) => `${lg.players[pid].name} (${s})`).join(' and ')}.` });
  }

  // slam dunk contest: four young fliers, two dunks a round, five judges (50 a dunk at most)
  const fliers = Object.values(lg.players).filter(p => p.tid && lg.teams[p.tid]?.active && p.cur.gp >= 5 && !(p.injury > 0) && ageIn(p, S) <= 27)
    .map(p => ({ p, g: prep(p, S) })).sort((a, b) => (b.g.ath * 1.2 + b.g.rim) - (a.g.ath * 1.2 + a.g.rim)).slice(0, 4);
  if (fliers.length >= 2) {
    const dunk = (g: any) => Math.max(30, Math.min(50, Math.round(38.5 + 2.4 * g.ath + 1.2 * g.rim + 4 * rng.normal())));
    const r1 = fliers.map(({ p, g }) => [p.id, [dunk(g), dunk(g)]] as [string, number[]]).sort((a, b) => b[1][0] + b[1][1] - a[1][0] - a[1][1]);
    const g2 = (pid: string) => fliers.find(f => f.p.id === pid)!.g;
    let fin = r1.slice(0, 2).map(([pid]) => [pid, [dunk(g2(pid)), dunk(g2(pid))]] as [string, number[]]);
    while (fin[0][1][0] + fin[0][1][1] === fin[1][1][0] + fin[1][1][1]) fin = fin.map(([pid, d]) => [pid, [...d.slice(0, 1), dunk(g2(pid))]] as [string, number[]]);
    fin.sort((a, b) => b[1][0] + b[1][1] - a[1][0] - a[1][1]);
    w.dunk = { r1, fin, winner: fin[0][0] };
    lg.players[fin[0][0]].awards.push(`${S} Slam Dunk Contest`);
    const tot = (d: number[]) => d[0] + d[1];
    pushFeed(lg, { k: 'allstar', lvl: lg.players[fin[0][0]].tid === lg.userTid ? 3 : 1, pid: fin[0][0], title: `${lg.players[fin[0][0]].name} wins the slam dunk contest`, text: `${tot(fin[0][1])} to ${tot(fin[1][1])} over ${lg.players[fin[1][0]].name} in the final${fin[0][1].includes(50) ? ' – with a perfect 50' : ''}.` });
  }

  // the game: East at West (the stats count for nothing)
  const side = (ids: string[], start: string[], tid: string) => {
    const ps = ids.map(pid => lg.players[pid]).filter(Boolean) as Player[];
    const minutes: Record<string, number> = {};
    for (const p of ps) minutes[p.id] = start.includes(p.id) ? 26 : 17;
    return { tid, players: ps, paceZ: 2.5, tac: { pace: 1, three: 0.6, crash: -1, press: -1, phys: -1, scheme: 0 } as any, minutes, starters: start };
  };
  try {
    const r: any = simGame(side(W.all, W.start, 'WEST') as any, side(E.all, E.start, 'EAST') as any, { season: S, po: false, rng: new Rng(Math.floor(rng.next() * 1e9)) });
    const e = r.away.pts, wpts = r.home.pts;
    const lines: any[] = [];
    for (const [b, sd] of [[r.away, 'E'], [r.home, 'W']] as const) for (const pl of b.players) if (pl.st.min > 0) lines.push([pl.pid, sd, Math.round(pl.st.min), pl.st.pts, pl.st.orb + pl.st.drb, pl.st.ast]);
    const winSide = e > wpts ? 'E' : 'W';
    const mvp = lines.filter(l => l[1] === winSide).sort((a, b) => (b[3] + 0.5 * b[4] + 0.7 * b[5]) - (a[3] + 0.5 * a[4] + 0.7 * a[5]))[0];
    w.game = { e, w: wpts, mvp: mvp?.[0], lines: lines.sort((a, b) => b[3] - a[3]) };
    if (mvp) {
      lg.players[mvp[0]].awards.push(`${S} All-Star MVP`);
      const p = lg.players[mvp[0]];
      pushFeed(lg, { k: 'allstar', lvl: p.tid === lg.userTid ? 3 : 2, pid: p.id, title: `${winSide === 'E' ? 'East' : 'West'} wins the All-Star Game ${Math.max(e, wpts)}–${Math.min(e, wpts)}`, text: `${p.name} is the All-Star MVP: ${mvp[3]} points, ${mvp[4]} rebounds, ${mvp[5]} assists.` });
    }
  } catch { /* the weekend goes on without the game */ }
  lg.news.push({ s: S, t: `All-Star weekend: ${w.game ? `${w.game.e > w.game.w ? 'the East' : 'the West'} won the game` : 'the stars met'}${w.three ? `, ${lg.players[w.three.winner].name} the three-point contest` : ''}${w.dunk ? `, ${lg.players[w.dunk.winner].name} the dunk contest` : ''}.` });
}
