// Online spoiler shield: a game of your own team that was played without you (the host moved the league on, a
// friend watched it first) stays hidden until you watch it or choose to see the result. What each person has seen is
// kept in his own browser, per league and team.
import { replayOf } from '../league/league';
import { TLogo } from './art';

const gkey = (r: any) => `${r.season}|${r.po ? 'p' : 'r'}|${r.day}|${r.home.tid}|${r.away.tid}`;
const skey = (lg: any) => `bs.seen:${lg.online?.id ?? 'local'}:${lg.userTid}`;
const mine = (lg: any, r: any) => r.home.tid === lg.userTid || r.away.tid === lg.userTid;

function load(lg: any): string[] | null {
  try { const v = localStorage.getItem(skey(lg)); return v ? JSON.parse(v) : null; } catch { return []; }
}
function store(lg: any, keys: string[]) {
  try { localStorage.setItem(skey(lg), JSON.stringify(keys.slice(-400))); } catch { /* storage off: no shield */ }
}

/** He has seen this game (watched it, simmed it himself, or asked for the result). */
export function markSeenGame(lg: any, r: any) {
  if (!lg?.online || !lg.userTid || !r?.home) return;
  const k = load(lg) ?? [];
  const g = gkey(r);
  if (!k.includes(g)) store(lg, [...k, g]);
}

/** His team's games this season that he has not seen yet (online leagues only). */
export function unseenGames(lg: any): any[] {
  if (!lg?.online || !lg.userTid) return [];
  const ours = (lg.recent ?? []).filter((r: any) => r.season === lg.season && mine(lg, r));
  const k = load(lg);
  if (!k) { store(lg, ours.map(gkey)); return []; }   // first time here: what was played before is no spoiler
  const seen = new Set(k);
  return ours.filter((r: any) => !seen.has(gkey(r))).sort((a: any, b: any) => a.id - b.id);
}

export function SpoilerShield({ lg, games, watch, done }: { lg: any; games: any[]; watch: (r: any) => void; done: () => void }) {
  const opp = (r: any) => (r.home.tid === lg.userTid ? r.away.tid : r.home.tid);
  const reveal = (r: any) => { markSeenGame(lg, r); done(); };
  const all = () => { for (const r of games) markSeenGame(lg, r); done(); };
  const label = (r: any) => r.po ? 'Playoffs' : `Day ${r.day + 1}`;
  return (
    <div className="overlay center spoiler-bg">
      <div className="dialog spoiler" role="dialog" aria-label="Your team played">
        <h2>Your team played{games.length > 1 ? ` ${games.length} games` : ''}</h2>
        <p className="dim">The league moved on without you watching – the result{games.length > 1 ? 's stay' : ' stays'} hidden until you watch {games.length > 1 ? 'them' : 'it'} or choose to see {games.length > 1 ? 'them' : 'it'}.</p>
        <ul className="sp-list">
          {games.map(r => (
            <li key={r.id}>
              <span className="sp-game"><TLogo lg={lg} tid={r.away.tid} size={22} /> <b>{lg.teams[r.away.tid]?.abbr}</b> @ <TLogo lg={lg} tid={r.home.tid} size={22} /> <b>{lg.teams[r.home.tid]?.abbr}</b>
                <span className="dim small-t"> · {label(r)}{r.ser ? '' : ''} · vs {lg.teams[opp(r)]?.name}</span></span>
              <span className="sp-btns">
                {replayOf(lg, r.id) ? <button className="primary" onClick={() => { markSeenGame(lg, r); watch(r); }}>▶ Watch</button> : <span className="dim small-t">no replay kept</span>}
                <button onClick={() => reveal(r)}>Show result</button>
              </span>
            </li>
          ))}
        </ul>
        {games.length > 1 && <div className="def-row"><button className="ghost" onClick={all}>Show all results</button></div>}
      </div>
    </div>
  );
}
