// @ts-nocheck
// News pop-ups and the news panel: the league's feed (trades, star injuries, power rankings, big games, streaks,
// signings, awards) as cards with a face or a logo. Pop-ups can be turned off or limited to the bigger stories.
import { hiddenFeed } from './spoiler';
import { injTime, calDate, fmtDate } from '../league/calendar';
import { calDay } from '../league/fatigue';
import { useEffect, useRef, useState } from 'react';
import { PFace, TLogo } from './art';
import { AllStarView } from './allstar';
import { Linkify, nav, PL, TL } from './nav';
import { describeAssets } from '../ai/trades';
import { shownOvr } from '../data';
import { posLabel } from './positions';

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

const KIND: Record<string, string> = { trade: 'Trade', injury: 'Injury', power: 'Power rankings', game: 'Big night', streak: 'Streak', sign: 'Signing', award: 'Awards', champ: 'Champions', request: 'Trade request', draft: 'Draft', retire: 'Retirement', ladder: 'Award race', allstar: 'All-Star' };
const feedOf = (lg: any): any[] => (lg?.feed ?? []).filter((it: any) => !hiddenFeed(lg, it));   // online playoffs: nothing about his unseen games
const when = (lg: any, it: any) => {
  const s = `${it.s - 1}–${String(it.s).slice(2)}`;
  if (it.ph === 'regular') return `${s} · ${fmtDate(calDate(it.s === lg.season ? calDay(lg, it.day, false) : it.day, it.s))}`;
  if (it.ph === 'playoffs') return `${s} · playoffs`;
  return `${s} · off-season`;
};

function Pic({ lg, it, size }: any) {
  const p = it.pid ? lg.players[it.pid] : null;
  if (p) return <span className="nf-pic"><PFace lg={lg} p={p} size={size} />{it.tid && lg.teams[it.tid] ? <span className="nf-badge"><TLogo lg={lg} tid={it.tid} size={Math.round(size * 0.45)} /></span> : null}</span>;
  if (it.tid) return <span className="nf-pic"><TLogo lg={lg} tid={it.tid} size={size} /></span>;
  return <span className="nf-pic" />;
}
const openProfile = (it: any) => { if (it.pid) nav.player(it.pid); else if (it.tid) nav.team(it.tid); };
/** What a story opens: its game, the trade, the rankings, the injury … (stories about one player open him). */
export const hasEvent = (it: any) => ['trade', 'power', 'injury', 'game', 'streak', 'award', 'champ', 'ladder', 'allstar'].includes(it.k);

/** One story: picture, kind, title (opens the player or team), text with names linked. */
function Card({ lg, it, size = 44, onClose, onOpen }: any) {
  const open = (x: any) => (onOpen && hasEvent(x) ? onOpen(x) : openProfile(x));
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
export function NewsToasts({ lg, openPanel, hidden, openEvent }: any) {
  const [shown, setShown] = useState<any[]>([]);
  const [more, setMore] = useState(0);
  const timers = useRef<Record<number, any>>({});
  const seenRef = useRef(0);   // (the league object can be swapped for a copy with an older mark: never pop a story twice)
  const L = lg;
  const f = feedOf(L);
  const last = f.length ? f[f.length - 1].id : 0;
  useEffect(() => {
    if (L.feedSeen == null && !seenRef.current) { L.feedSeen = last; seenRef.current = last; return; }   // an older save or a new league: start from now
    if (seenRef.current > last) seenRef.current = 0;   // another league
    const from = Math.max(L.feedSeen ?? 0, seenRef.current);
    if (last <= from) { L.feedSeen = from; return; }
    const fresh = f.filter(x => x.id > from);
    L.feedSeen = last; seenRef.current = last;
    const lvl = newsPopLevel();
    if (!lvl) return;
    // your own team's stories pop a level earlier (not your own trades – you made them)
    const mine = (x: any) => !!L.userTid && x.k !== 'trade' && (x.tid === L.userTid || (x.pid && L.players[x.pid]?.tid === L.userTid));
    const pick = fresh.filter(x => x.lvl >= lvl || (lvl <= 2 && mine(x)));
    if (!pick.length) return;
    // a big batch (a week or a month simmed): the biggest stories pop, the rest are counted
    const cap = window.innerWidth <= 700 ? 1 : 3;   // a phone has room for one
    const best = [...pick].sort((a, b) => b.lvl - a.lvl || b.id - a.id).slice(0, cap).sort((a, b) => a.id - b.id);
    setShown(s => { const m = new Map<number, any>(); for (const x of [...s, ...best]) m.set(x.id, x); return [...m.values()].slice(-cap); });
    setMore(m => m + pick.length - best.length);
  });
  useEffect(() => {
    for (const it of shown) if (!timers.current[it.id]) timers.current[it.id] = setTimeout(() => setShown(s => s.filter(x => x.id !== it.id)), 9000 + it.lvl * 2000);
  }, [shown]);
  useEffect(() => { if (hidden) { setShown([]); setMore(0); } }, [hidden]);
  // the “more stories” button does not sit over the page for ever: it goes after a while (the bell keeps the count)
  useEffect(() => { if (!more) return; const t = setTimeout(() => setMore(0), 15000); return () => clearTimeout(t); }, [more]);
  if (hidden || (!shown.length && !more)) return null;
  return (
    <div className="nf-toasts" role="status" aria-live="polite">
      {shown.map(it => <Card key={it.id} lg={lg} it={it} onOpen={openEvent} onClose={() => setShown(s => s.filter(x => x.id !== it.id))} />)}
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
  ['ladder', 'Award races & All-Star', it => it.k === 'ladder' || it.k === 'allstar' || it.k === 'award'],
  ['game', 'Games & streaks', it => it.k === 'game' || it.k === 'streak'],
  ['mine', 'My team', it => false],
];

/** The news panel: every story, newest first, with filters and the pop-up setting. */
export function NewsPanel({ lg, close, openEvent }: any) {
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
          {items.slice(0, n).map(it => <Card key={it.id} lg={lg} it={it} size={40} onOpen={openEvent} />)}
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

// ---------------------------------------------------------------- the story's own view
const pg = (c: any, k: string) => (c?.gp ? (k === 'reb' ? (c.orb + c.drb) / c.gp : c[k] / c.gp).toFixed(1) : '–');
const sal = (p: any) => p?.contract ? `${(p.contract.sal * 100).toFixed(1)}% of the cap through ${p.contract.exp}` : 'no contract';
const arrow = (d: number) => d > 0 ? <span className="pos">▲{d}</span> : d < 0 ? <span className="neg">▼{-d}</span> : <span className="dim">–</span>;

function PRow({ lg, pid, note }: any) {
  const p = lg.players[pid]; if (!p) return null;
  return (
    <div className="ev-prow">
      <PFace lg={lg} p={p} size={40} />
      <div>
        <div><PL pid={pid}>{p.name}</PL> <span className="dim">{posLabel(p)}</span></div>
        <small className="dim">{note}</small>
      </div>
    </div>
  );
}

function TradeView({ lg, it }: any) {
  const rec = (it.d?.ti != null && lg.trades?.[it.d.ti]?.desc === it.text ? lg.trades[it.d.ti] : null) ?? (lg.trades ?? []).find((t: any) => t.desc === it.text);
  if (!rec) return <p className="note"><Linkify text={it.text} /></p>;
  const side = (tid: string, xs: any[]) => (
    <div className="ev-side">
      <h3><TLogo lg={lg} tid={tid} size={28} /> <TL tid={tid} /> get</h3>
      {xs.map((x: any, i: number) => {
        if (!x.pid) return <div key={i} className="ev-pick">📄 {describeAssets(lg, [x])}</div>;
        const p = lg.players[x.pid]; if (!p) return null;
        const [o, age] = rec.info?.[x.pid] ?? [shownOvr(p.z, p.id), '?'];
        const now = shownOvr(p.z, p.id);
        const c = p.tid === tid && p.cur?.gp ? p.cur : null;
        return <PRow key={x.pid} lg={lg} pid={x.pid} note={<>OVR {o}{now !== o ? <> → {now} now</> : null} · age {age} · {sal(p)}{c ? <> · this season: {pg(c, 'pts')} pts, {pg(c, 'reb')} reb, {pg(c, 'ast')} ast in {c.gp} games</> : null}{p.tid && p.tid !== tid ? <> · now with <TL tid={p.tid} abbr /></> : null}</>} />;
      })}
      {!xs.length && <p className="dim">nothing</p>}
    </div>
  );
  return (
    <>
      <div className="ev-trade">{side(rec.a, rec.aGets)}{side(rec.b, rec.bGets)}</div>
      {rec.mv && <p className="note">Trade value at the time (what the front offices weighed): <TL tid={rec.a} abbr /> got {rec.mv[0]}, <TL tid={rec.b} abbr /> got {rec.mv[1]}.{rec.user ? ' A trade you made.' : ''}</p>}
    </>
  );
}

function PowerView({ lg, it }: any) {
  const rows = it.d?.rows;
  if (!rows) return <p className="note"><Linkify text={it.text} /></p>;
  return (
    <table className="ev-power">
      <thead><tr><th>#</th><th /><th className="l">Team</th><th>W–L</th><th>Power</th></tr></thead>
      <tbody>{rows.map(([tid, w, l, mv, pw]: any, i: number) => (
        <tr key={tid} className={tid === lg.userTid ? 'me' : ''}><td>{i + 1}</td><td>{arrow(mv)}</td><td className="l ev-team"><TLogo lg={lg} tid={tid} size={20} /> <TL tid={tid}><span className="full">{lg.teams[tid]?.name}</span><span className="short">{lg.teams[tid]?.abbr}</span></TL></td><td className="nw">{w}–{l}</td><td>{pw > 0 ? '+' : ''}{pw}</td></tr>
      ))}</tbody>
    </table>
  );
}

const LADDER_NAMES: [string, string][] = [['mvp', 'MVP'], ['dpoy', 'Defensive Player'], ['roy', 'Rookie'], ['smoy', 'Sixth Man'], ['mip', 'Most Improved']];
/** The award races as they stood: the top five in each, who moved since the last ladder. */
function LadderView({ lg, it }: any) {
  const rows = it.d?.rows;
  if (!rows) return <p className="note"><Linkify text={it.text} /></p>;
  return (
    <div className="ladder">
      {LADDER_NAMES.map(([k, t]) => rows[k]?.length ? (
        <div key={k} className="ladder-col">
          <h3>{t}</h3>
          <ol>{rows[k].map(([pid, v, mv]: any, i: number) => { const p = lg.players[pid]; return p ? (
            <li key={pid} className={p.tid === lg.userTid ? 'me' : ''}><PFace lg={lg} p={p} size={i === 0 ? 34 : 24} /> <span><PL pid={pid}>{p.name}</PL> <span className="dim">{p.tid ? lg.teams[p.tid]?.abbr : ''}</span> {arrow(mv)}</span></li>) : null; })}</ol>
        </div>) : null)}
      <p className="note">How the votes would go today. Ladder {it.d.n}; the next one comes in a few weeks.</p>
    </div>
  );
}

function InjuryView({ lg, it }: any) {
  const p = lg.players[it.pid]; const d = it.d ?? {};
  if (!p) return null;
  const left = p.injury > 0 ? `still ${injTime(lg, p)?.long ?? `out – about ${p.injury} more games`}` : (p.tid === it.tid ? 'back on the court' : 'healthy');
  const c = p.cur;
  return (
    <div className="ev-inj">
      <PFace lg={lg} p={p} size={72} />
      <div>
        <h3><PL pid={p.id}>{p.name}</PL> <span className="dim">{posLabel(p)} · <TL tid={it.tid} /></span></h3>
        <p><b>{d.what ?? it.text}</b> – {d.season ? 'out for the season' : `expected out ~${d.games} games`}.</p>
        <p>Now: <b>{left}</b>.</p>
        {c?.gp ? <p className="dim">This season: {c.gp} games, {pg(c, 'pts')} pts, {pg(c, 'reb')} reb, {pg(c, 'ast')} ast.</p> : null}
        {d.w != null && <p className="dim"><TL tid={it.tid} /> were {d.w}–{d.l} when he went down; now {lg.teams[it.tid].w}–{lg.teams[it.tid].l}.</p>}
      </div>
    </div>
  );
}

function AwardView({ lg, it }: any) {
  const aw = it.d?.aw;
  if (!aw) return <p className="note"><Linkify text={it.text} /></p>;
  const L: [string, string][] = [['mvp', 'Most Valuable Player'], ['dpoy', 'Defensive Player of the Year'], ['roy', 'Rookie of the Year'], ['smoy', 'Sixth Man of the Year'], ['mip', 'Most Improved Player']];
  return <div className="ev-list">{L.filter(([k]) => aw[k]).map(([k, t]) => <PRow key={k} lg={lg} pid={aw[k]} note={t} />)}</div>;
}

function ChampView({ lg, it }: any) {
  const d = it.d ?? {};
  return (
    <div className="ev-champ">
      <TLogo lg={lg} tid={it.tid} size={72} />
      <div>
        <h3><TL tid={it.tid} /></h3>
        {d.runner ? <p>Beat the <TL tid={d.runner} /> in the Finals, {d.w}–{d.l}.</p> : <p><Linkify text={it.text} /></p>}
        {d.fmvp && <PRow lg={lg} pid={d.fmvp} note="Finals MVP" />}
      </div>
    </div>
  );
}

/** Opens a story: a game goes straight to its box score; the rest get their own view. */
export function useNewsEvent(lg: any, openGame: (id: number) => void) {
  const [ev, setEv] = useState<any>(null);
  const openEvent = (it: any) => {
    const gid = it.d?.gid;
    if (gid != null && lg.recent?.some((r: any) => r.id === gid)) { openGame(gid); return; }
    setEv(it);
  };
  const view = ev ? <EventView lg={lg} it={ev} close={() => setEv(null)} /> : null;
  return { openEvent, view };
}

function EventView({ lg, it, close }: any) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  let body: any;
  if (it.k === 'trade') body = <TradeView lg={lg} it={it} />;
  else if (it.k === 'power') body = <PowerView lg={lg} it={it} />;
  else if (it.k === 'injury') body = <InjuryView lg={lg} it={it} />;
  else if (it.k === 'award') body = <AwardView lg={lg} it={it} />;
  else if (it.k === 'champ') body = <ChampView lg={lg} it={it} />;
  else if (it.k === 'ladder') body = <LadderView lg={lg} it={it} />;
  else if (it.k === 'allstar') body = <AllStarView lg={lg} season={it.s} />;
  else body = <><p><Linkify text={it.text} /></p><p className="note">The box score of this game is no longer kept.</p></>;
  return (
    <div className="overlay center ev-overlay" onClick={close}>
      <div className="dialog ev-dialog" role="dialog" aria-label={it.title} onClick={e => e.stopPropagation()}>
        <div className="nf-meta"><span className="nf-kind">{KIND[it.k] ?? it.k}</span><span className="dim">{when(lg, it)}</span></div>
        <h2 className="ev-title">{it.title}</h2>
        {body}
        <div className="dialog-actions">
          {it.pid && <button className="ghost" onClick={() => { close(); nav.player(it.pid); }}>{lg.players[it.pid]?.name ?? 'Player'}</button>}
          {it.tid && <button className="ghost" onClick={() => { close(); nav.team(it.tid); }}>{lg.teams[it.tid]?.name ?? 'Team'}</button>}
          <button className="primary" onClick={close}>Close</button>
        </div>
      </div>
    </div>
  );
}
