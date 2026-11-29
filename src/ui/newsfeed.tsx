// @ts-nocheck
// News pop-ups and the news panel: the league's feed (trades, star injuries, power rankings, big games, streaks,
// signings, awards) as cards with a face or a logo. Pop-ups can be turned off or limited to the bigger stories.
import { useEffect, useRef, useState } from 'react';
import { PFace, TLogo } from './art';
import { Linkify, nav } from './nav';

type Lvl = 0 | 1 | 2 | 3;
let popLvl: Lvl = (() => { try { const v = localStorage.getItem('newsPop'); return v == null ? 2 : (+v as Lvl); } catch { return 2; } })();
export const newsPopLevel = () => popLvl;
export function setNewsPopLevel(v: Lvl) { popLvl = v; try { localStorage.setItem('newsPop', String(v)); } catch { /* */ } }
export const POP_LEVELS: [Lvl, string, string][] = [
  [0, 'Off', 'No pop-ups – the news panel still collects everything.'],
  [3, 'Headlines', 'Superstar trades and injuries, MVP, champions, long streaks.'],
  [2, 'Important', 'Also notable trades and injuries, power rankings, 50-point games.'],
  [1, 'Everything', 'Every story in the feed.'],
];

const KIND: Record<string, string> = { trade: 'Trade', injury: 'Injury', power: 'Power rankings', game: 'Big night', streak: 'Streak', sign: 'Signing', award: 'Awards', champ: 'Champions', request: 'Trade request', draft: 'Draft', retire: 'Retirement' };
const feedOf = (lg: any): any[] => lg?.feed ?? [];
const when = (lg: any, it: any) => {
  const s = `${it.s - 1}–${String(it.s).slice(2)}`;
  if (it.ph === 'regular') return `${s} · day ${it.day + 1}`;
  if (it.ph === 'playoffs') return `${s} · playoffs`;
  return `${s} · off-season`;
};

function Pic({ lg, it, size }: any) {
  const p = it.pid ? lg.players[it.pid] : null;
  if (p) return <span className="nf-pic"><PFace lg={lg} p={p} size={size} />{it.tid && lg.teams[it.tid] ? <span className="nf-badge"><TLogo lg={lg} tid={it.tid} size={Math.round(size * 0.45)} /></span> : null}</span>;
  if (it.tid) return <span className="nf-pic"><TLogo lg={lg} tid={it.tid} size={size} /></span>;
  return <span className="nf-pic" />;
}
const open = (it: any) => { if (it.pid) nav.player(it.pid); else if (it.tid) nav.team(it.tid); };

/** One story: picture, kind, title (opens the player or team), text with names linked. */
function Card({ lg, it, size = 44, onClose }: any) {
  return (
    <div className={`nf-card k-${it.k} l${it.lvl}`}>
      <button type="button" className="nf-picbtn" onClick={() => { open(it); onClose?.(); }} aria-label="Open">{<Pic lg={lg} it={it} size={size} />}</button>
      <div className="nf-body">
        <div className="nf-meta"><span className="nf-kind">{KIND[it.k] ?? it.k}</span><span className="dim">{when(lg, it)}</span></div>
        <button type="button" className="nf-title link" onClick={() => { open(it); onClose?.(); }}>{it.title}</button>
        <div className="nf-text"><Linkify text={it.text} /></div>
      </div>
      {onClose && <button type="button" className="nf-x" onClick={onClose} aria-label="Dismiss">×</button>}
    </div>
  );
}

/** Pop-ups for stories that arrived since the last look (at most three at once; the rest wait or fold into “more”). */
export function NewsToasts({ lg, openPanel, hidden }: any) {
  const [shown, setShown] = useState<any[]>([]);
  const [more, setMore] = useState(0);
  const timers = useRef<Record<number, any>>({});
  const L = lg;
  const f = feedOf(L);
  const last = f.length ? f[f.length - 1].id : 0;
  useEffect(() => {
    if (L.feedSeen == null) { L.feedSeen = last; return; }   // an older save or a new league: start from now
    if (last <= L.feedSeen) return;
    const fresh = f.filter(x => x.id > L.feedSeen);
    L.feedSeen = last;
    const lvl = newsPopLevel();
    if (!lvl) return;
    // your own team's stories pop a level earlier (not your own trades – you made them)
    const mine = (x: any) => !!L.userTid && x.k !== 'trade' && (x.tid === L.userTid || (x.pid && L.players[x.pid]?.tid === L.userTid));
    const pick = fresh.filter(x => x.lvl >= lvl || (lvl <= 2 && mine(x)));
    if (!pick.length) return;
    // a big batch (a week or a month simmed): the biggest stories pop, the rest are counted
    const best = [...pick].sort((a, b) => b.lvl - a.lvl || b.id - a.id).slice(0, 3).sort((a, b) => a.id - b.id);
    setShown(s => [...s, ...best].slice(-3));
    setMore(m => m + pick.length - best.length);
  });
  useEffect(() => {
    for (const it of shown) if (!timers.current[it.id]) timers.current[it.id] = setTimeout(() => setShown(s => s.filter(x => x.id !== it.id)), 9000 + it.lvl * 2000);
  }, [shown]);
  useEffect(() => { if (hidden) { setShown([]); setMore(0); } }, [hidden]);
  if (hidden || (!shown.length && !more)) return null;
  return (
    <div className="nf-toasts" role="status" aria-live="polite">
      {shown.map(it => <Card key={it.id} lg={lg} it={it} onClose={() => setShown(s => s.filter(x => x.id !== it.id))} />)}
      {more > 0 && <button type="button" className="nf-more" onClick={() => { setMore(0); openPanel(); }}>+{more} more {more === 1 ? 'story' : 'stories'} – open the news</button>}
    </div>
  );
}

/** Header button with the count of unread stories. */
export function NewsBell({ lg, onClick }: any) {
  const f = feedOf(lg);
  const read = lg.feedRead ?? (f.length ? f[f.length - 1].id : 0);
  if (lg.feedRead == null) lg.feedRead = read;
  const n = f.filter(x => x.id > read && x.lvl >= 2).length;
  return <button type="button" className="nf-bell ghost small" onClick={onClick} title="League news" aria-label={`League news${n ? `, ${n} new` : ''}`}>
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
    <span className="tl">News</span>{n > 0 && <span className="tab-badge">{n > 99 ? '99+' : n}</span>}
  </button>;
}

const FILTERS: [string, string, (it: any) => boolean][] = [
  ['all', 'All', () => true],
  ['trade', 'Trades', it => it.k === 'trade' || it.k === 'request' || it.k === 'sign'],
  ['injury', 'Injuries', it => it.k === 'injury'],
  ['power', 'Power rankings', it => it.k === 'power'],
  ['game', 'Games & streaks', it => it.k === 'game' || it.k === 'streak'],
  ['mine', 'My team', it => false],
];

/** The news panel: every story, newest first, with filters and the pop-up setting. */
export function NewsPanel({ lg, close }: any) {
  const [flt, setFlt] = useState('all');
  const [minL, setMinL] = useState(1);
  const [lvl, setLvl] = useState(newsPopLevel());
  const [n, setN] = useState(40);
  useEffect(() => { const f = feedOf(lg); lg.feedRead = f.length ? f[f.length - 1].id : 0; }, []);
  const mine = (it: any) => !!lg.userTid && (it.tid === lg.userTid || (it.pid && lg.players[it.pid]?.tid === lg.userTid));
  const test = flt === 'mine' ? mine : FILTERS.find(x => x[0] === flt)![2];
  const items = feedOf(lg).filter(it => test(it) && it.lvl >= minL).reverse();
  return (
    <div className="overlay nf-overlay" onClick={close}>
      <div className="nf-panel" role="dialog" aria-label="League news" onClick={e => e.stopPropagation()}>
        <div className="nf-head">
          <h2>League news</h2>
          <button type="button" className="ghost small" onClick={close}>Close</button>
        </div>
        <div className="nf-filters">
          <div className="seg">{FILTERS.filter(x => x[0] !== 'mine' || lg.userTid).map(([k, l]) => <button key={k} className={flt === k ? 'on' : ''} onClick={() => setFlt(k)}>{l}</button>)}</div>
          <div className="seg">{([[1, 'All stories'], [2, 'Important'], [3, 'Headlines']] as const).map(([k, l]) => <button key={k} className={minL === k ? 'on' : ''} onClick={() => setMinL(k)}>{l}</button>)}</div>
        </div>
        <div className="nf-list">
          {items.slice(0, n).map(it => <Card key={it.id} lg={lg} it={it} size={40} onClose={undefined} />)}
          {!items.length && <p className="note">No stories yet – they come as the season is played: trades, injuries to stars, power rankings each month, big games and streaks.</p>}
          {items.length > n && <button type="button" className="ghost small" onClick={() => setN(n + 60)}>Show more</button>}
        </div>
        <div className="nf-pref">
          <span>Pop-ups:</span>
          <div className="seg">{POP_LEVELS.map(([k, l, d]) => <button key={k} title={d} className={lvl === k ? 'on' : ''} onClick={() => { setNewsPopLevel(k); setLvl(k); }}>{l}</button>)}</div>
          <small className="dim">{POP_LEVELS.find(x => x[0] === lvl)?.[2]}</small>
        </div>
      </div>
    </div>
  );
}
