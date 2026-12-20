// Online playoffs spoiler shield: a playoff game of your own team that was played without you (the host moved the
// league on, a friend watched it first) keeps its result hidden – in the game lists, the bracket and the news – until
// you watch it or choose to see the result. What each person has seen is kept in his own browser, per league and team.
import { replayOf } from '../league/league';
import { TLogo } from './art';

const gkey = (r: any) => `${r.season}|${r.po ? 'p' : 'r'}|${r.day}|${r.home.tid}|${r.away.tid}`;
const skey = (lg: any) => `bs.seen:${lg.online?.id ?? 'local'}:${lg.userTid}`;
const mine = (lg: any, r: any) => r.home.tid === lg.userTid || r.away.tid === lg.userTid;

function load(lg: any): string[] | null {
  try { const v = localStorage.getItem(skey(lg)); return v ? JSON.parse(v) : null; } catch { return []; }
}
let ver = 0;
function store(lg: any, keys: string[]) {
  ver++;
  try { localStorage.setItem(skey(lg), JSON.stringify(keys.slice(-400))); } catch { /* storage off: no shield */ }
}

/** He has seen this game (watched it, simmed it himself, or asked for the result). */
export function markSeenGame(lg: any, r: any) {
  if (!lg?.online || !lg.userTid || !r?.home) return;
  const k = load(lg) ?? [];
  const g = gkey(r);
  if (!k.includes(g)) store(lg, [...k, g]);
}

/** His team's playoff games this season that he has not seen yet (online leagues only). */
let memo: { sig: string; out: any[] } | null = null;
export function unseenGames(lg: any): any[] {
  if (!lg?.online || !lg.userTid) return [];
  const rec = lg.recent ?? [];
  const sig = `${skey(lg)}|${lg.season}|${lg.phase}|${rec.length}|${rec[rec.length - 1]?.id}|${ver}`;
  if (memo?.sig === sig) return memo.out;
  const ours = rec.filter((r: any) => r.season === lg.season && mine(lg, r));
  const k = load(lg);
  let out: any[] = [];
  if (!k) store(lg, ours.map(gkey));   // first time here: what was played before is no spoiler
  else if (lg.phase === 'playoffs') { const seen = new Set(k); out = ours.filter((r: any) => r.po && !seen.has(gkey(r))).sort((a: any, b: any) => a.id - b.id); }
  memo = { sig: `${skey(lg)}|${lg.season}|${lg.phase}|${rec.length}|${rec[rec.length - 1]?.id}|${ver}`, out };   // (ver moved on if this call stored)
  return out;
}
/** This result is not his to see yet. */
export const hiddenGame = (lg: any, r: any) => unseenGames(lg).some(x => x.id === r?.id);

/** The bracket as he may see it: his series without the games he has not seen (no winner yet if it was decided in one). */
export function maskSeries(lg: any, series: any[]): any[] {
  const un = unseenGames(lg);
  if (!un.length) return series;
  const me = lg.userTid;
  const out = series.map(s => ({ ...s }));
  for (const r of un) {
    const s = out.find(x => (x.hi === r.home.tid && x.lo === r.away.tid) || (x.hi === r.away.tid && x.lo === r.home.tid));
    if (!s) continue;
    const w = r.home.pts > r.away.pts ? r.home.tid : r.away.tid;
    if (w === s.hi) s.hw = Math.max(0, s.hw - 1); else s.lw = Math.max(0, s.lw - 1);
    if (s.winner) {
      // decided in a game he has not seen: undecided for him, and his team is not in the next round yet
      s.winner = undefined;
      for (const n of out) if (n.round > s.round && (n.hi === me || n.lo === me)) {
        if (n.hi === me) n.hi = ''; else n.lo = '';
        n.hw = 0; n.lw = 0; n.winner = undefined; n.ph = true;
      }
    }
  }
  return out;
}

/** News about his team from the days of the games he has not seen. */
export function hiddenFeed(lg: any, it: any): boolean {
  const un = unseenGames(lg);
  if (!un.length || it.ph !== 'playoffs' || it.s !== lg.season || it.day < Math.min(...un.map(r => r.day))) return false;
  const me = lg.userTid;
  return it.tid === me || Object.values(it.d ?? {}).includes(me);
}

/** The strip above the page: his playoff games waiting to be watched (nothing else is covered). */
export function SpoilerBar({ lg, games, watch, done }: { lg: any; games: any[]; watch: (r: any) => void; done: () => void }) {
  const reveal = (r: any) => { markSeenGame(lg, r); done(); };
  const all = () => { for (const r of games) markSeenGame(lg, r); done(); };
  return (
    <div className="spoiler-bar" role="region" aria-label="Your playoff games – results hidden">
      <span className="sp-h">🙈 Result{games.length > 1 ? 's' : ''} hidden until you watch:</span>
      {games.map(r => (
        <span key={r.id} className="sp-item">
          <TLogo lg={lg} tid={r.away.tid} size={18} /> <b>{lg.teams[r.away.tid]?.abbr}</b> @ <TLogo lg={lg} tid={r.home.tid} size={18} /> <b>{lg.teams[r.home.tid]?.abbr}</b>
          {replayOf(lg, r.id) ? <button className="small primary" onClick={() => { markSeenGame(lg, r); watch(r); }}>▶ Watch</button> : null}
          <button className="small" onClick={() => reveal(r)}>Show result</button>
        </span>
      ))}
      {games.length > 1 && <button className="small ghost" onClick={all}>Show all</button>}
    </div>
  );
}

