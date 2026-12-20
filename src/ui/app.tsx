// @ts-nocheck
import { injTime, todayLabel } from '../league/calendar';
import { calDay } from '../league/fatigue';
import { NOW } from '../athletic';
import { rosterProblems } from '../league/offseason';
import { startVisits, visitStats, onVisitStats } from '../online/visits';
import { GuardDialog, guardMove, setGuardRerender } from './guard';
import { EditLog } from './editplayer';
import { TradePopups } from './tradepop';
import { LotteryReveal } from './draftday';
import { posLabel, natural, posOk } from './positions';
import { PosFilter } from './posfilter';
import { DraftSummary } from './offseason';
import { Guide } from './guide';
import { applyTeamTheme, themeMode, setThemeMode } from './teamtheme';
import { fmtAttr, defCols, gradeMode, setGradeMode, grouped } from './grades';
import { htStr, htCol, htDiff, htUnit, setHtUnit } from './units';
import { PlayoffPreviews, PlayInPreviews, SeriesDialog } from './preview';
import { forward } from '../league/commands';
import { useNavState, navSubs, restoreSubs } from './nav';
import { MyBoard, BoardToggle, boardOf } from './myboard';
import { run } from '../league/commands';
import { money, usd, showDollars, setShowDollars } from './money';
import { Linkify, PL, TL, nav } from './nav';
import { TeamHistory, TeamRecords, LeagueRecords, Retirements, SeasonArchive, GmHistory, TeamH2H } from './history';
import { StandingsHistory, TeamStatsExplorer, FaMoves } from './leaguehist';
import { Logo, TLogo, PFace, colorsOf } from './art';
import { RoleBadge } from './roles';
import { readyUntilNow } from '../league/ready';
import { SpoilerBar, unseenGames, markSeenGame, hiddenGame, maskSeries } from './spoiler';
import { canRun } from '../league/humans';
import { SeasonPreview } from './seasonpreview';
import { StepBar, RecapStep, RetireStep, DevStep, PreviewStep, HallOfFameView, stepPeek, stepsOf } from './offsteps';
import { Progression } from './rankings';
import { offStep } from '../league/offseason';
import { Devices } from './devices';
import { PlayingAs, HumansPanel } from './humans';
import { SalaryView } from './salaries';
import { OnlinePanel, OnlineBar, useOnline } from './online';
import { openOnline, bindApp, slotOf, myLeagues, hostCatchUp, hostFresh, followerFresh, onlineLeague, setDone } from '../online/sync';
import { currentUser, signIn, signUp, signOut } from '../online/client';
import { entryMode, setEntry, acctList, acctDownload, acctDelete, acctUploadAll, acctStatus } from '../online/account';
import { installTableExport } from './export';
import { isHuman, humans } from '../league/humans';
import { roleOf } from '../archetypes';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { loadHistory, H, RATING_LABELS, shownOvr as ovrOf, shownFromRaw, shownFromBpm, ratingOf, seasonInfo, bpmOf, LAST_SEASON, attrOf } from '../data';
import { setEraCal } from '../engine/game';
import { teamChem } from '../league/chemistry';
import { lockerRoom, moodLabel } from '../league/morale';
import { coachOf, coachStars, staffOpen } from '../league/coach';
import { StaffStep, StaffView, StaffSummary, CL, CoachHost } from './staff';
import { TeamHero, TeamHome } from './teamhome';
import { BracketView } from './bracket';
import { MyTeamBanner, LeadersStrip, GameHero, ChampionsWall, SeasonOverHero } from './dashboard';
import { Skills } from './skills';
import { projCol, ProjCell } from './projection';
import { redraft } from './draftgrade';
import { AllStarHistory } from './allstar';
import { gameStakes } from '../league/stakes';
import { NewsToasts, NewsBell, NewsPanel, POP_LEVELS, newsPopLevel, setNewsPopLevel, useNewsEvent } from './newsfeed';
import { newLeague, standings, playoffFormat, realChampion, simDayWatching, claimGame, replayOf, commitWatched, watchableToday, playedToday, seasonGames, applySettings, startClutch, finishClutch, todayIndex, awaitingPlayoffs } from '../league/league';
import { AwardsStep } from './awardsstep';
import { TeamMgmt } from './mgmt';
import { ensurePicks, deadlineDay, boardScore, pickUsed, pickTied, expectedSlot, describeRight } from '../ai/trades';
import { planOf } from '../ai/plan';
import { LiveGame, LIVE_AT } from './live';

/** the game the user stopped watching: pick it up where he left it */
function ResumeWatch({ lg, open, dismiss }: { lg: any; open: () => void; dismiss: () => void }) {
  const w = lg.watching; if (!w) return null;
  const h = lg.teams[w.home], a = lg.teams[w.away];
  const per = w.t < 2880 ? Math.min(4, Math.floor(w.t / 720) + 1) : 5 + Math.floor((w.t - 2880) / 300);
  const left = w.t < 2880 ? per * 720 - w.t : 2880 + (per - 4) * 300 - w.t;
  const clock = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  const pname = per <= 4 ? `Q${per}` : per === 5 ? 'OT' : `${per - 4}OT`;
  // the score at that moment (no spoilers beyond it)
  let hs = 0, as = 0; for (const e of w.pbp) { if (e.t > w.t) break; hs = e.hs; as = e.as; }
  return (
    <div className="resume-watch" role="region" aria-label="Continue watching">
      <span className="rw-icon" aria-hidden="true">▶</span>
      <div className="rw-text">
        <strong>Continue watching</strong>
        <span>{a?.abbr ?? w.away} {as} – {hs} {h?.abbr ?? w.home} · {pname} {clock}{w.before ? ` · ${w.before}` : ''}</span>
      </div>
      <button className="primary" onClick={open}>Resume</button>
      <button className="ghost" onClick={dismiss} aria-label="Dismiss">✕</button>
    </div>
  );
}
import { SortTable, f1 } from './sorttable';
import { ClutchGame, liveSpeedPref, setLiveSpeedPref } from './clutch';
import { FantasyRoom } from './fantasy';
import { GameModal } from './gamebox';
import { PlayerPanel } from './player';
import { StatsView } from './stats';
import { Reporter } from './reporter';
import { fantasyAdvance } from '../league/fantasy';
import { Trades } from './trades';
import { DraftRoom, FAHub, FreeAgentsView, potOf, attrCols, AttrMode, potCol, scoutCols, PotGrade } from './offseason';
import { recallStash } from '../league/offseason';
import { Rankings, offRating, defRating } from './rankings';
import { fatigueAt, nextCal, fatigueExcess, fatigueLabel } from '../league/fatigue';
import { injName } from '../league/injuries';
import { optLabel } from '../league/contracts';

function FatigueBar({ f }: any) {
  const s = fatigueExcess(f);
  const pctv = Math.min(100, (s / 20) * 100);
  const cls = s < 2 ? 'ok' : s < 8 ? 'mild' : s < 15 ? 'mid' : 'high';
  return <span className={`fbar ${cls}`} title={`${fatigueLabel(f)} (${Math.round(f)})`}><span style={{ width: `${Math.max(4, pctv)}%` }}></span></span>;
}
import { CLASS_MODES, FUTURE_MODES } from '../league/classes';
import { waveUnseen, advance, saveLeague, loadLeague, Target, listSaves, setSlot, newSlotId, deleteSave, renameSave, currentSlot } from '../api';
import { ageIn } from '../players';
import { payroll, peakBpm, hardCap } from '../ai/value';
import cal from '../engine/eracal.json';
declare const __BUILD__: string;
const BUILD = typeof __BUILD__ !== 'undefined' ? __BUILD__ : 'dev';

setEraCal(cal as any);

// ---------------------------------------------------------------- helpers
const per = (v: number, gp: number) => (gp ? (v / gp).toFixed(1) : '–');
const pct = (m: number, a: number) => (a ? (m / a).toFixed(3).replace(/^0/, '') : '–');
const seasonLabel = (s: number) => `${s - 1}–${String(s).slice(2)}`;

function Ovr({ v, small }: { v: number; small?: boolean }) {
  const tier = v >= 90 ? 'star' : v >= 80 ? 'good' : v >= 70 ? 'mid' : 'low';
  return <span className={`ovr ${tier}${small ? ' sm' : ''}`}>{v}</span>;
}

// ---------------------------------------------------------------- app
/**
 * Every panel in the app can be folded: click its heading (▾ / ▸). Which headings are folded is remembered per
 * browser by the heading's text, so "Standings" stays folded wherever it appears. Dialogs and panels that
 * fold on their own (the season preview) are left alone.
 */
const FOLD_KEY = 'nba-folded';
function foldedSet(): Set<string> { try { return new Set(JSON.parse(localStorage.getItem(FOLD_KEY) ?? '[]')); } catch { return new Set(); } }
const foldName = (h: Element) => (h.textContent ?? '').split('·')[0].replace(/[▸▾]/g, '').replace(/[0-9–\-]+/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
function panelHeading(panel: Element): [Element, Element] | null {
  const kids = Array.from(panel.children).slice(0, 4);
  for (const c of kids) {
    if (c.matches('h2, .eyebrow')) return [c, c];
    const h = c.querySelector(':scope > h2');
    if (h) return [h, c];
  }
  // a header row without a title (team page, stats): the row itself is the handle
  const head = kids.find(c => /(^|\s)[\w-]*-head(\s|$)/.test(c.className));
  return head ? [head, head] : null;
}
function usePanelFolding() {
  useEffect(() => {
    let folded = foldedSet(), raf = 0;
    const apply = () => {
      raf = 0;
      document.querySelectorAll('.panel').forEach(panel => {
        if (panel.tagName === 'DETAILS' || panel.closest('.overlay, .dialog')) return;
        const hk = panelHeading(panel);
        if (!hk) return;
        const [h, keep] = hk;
        h.classList.add('fold-h'); keep.classList.add('fold-keep');
        const name = h.tagName === 'DIV' ? 'head:' + (h.className.match(/[\w-]*-head/)?.[0] ?? '') : foldName(h);
        (panel as HTMLElement).dataset.fold = name;
        panel.classList.toggle('collapsed', folded.has(name));
      });
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(apply); };
    const click = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('a, button, select, input, label, textarea')) return;
      const h = t.closest('.fold-h');
      const panel = h?.closest('.panel') as HTMLElement | null;
      if (!h || !panel?.dataset.fold) return;
      const name = panel.dataset.fold;
      folded.has(name) ? folded.delete(name) : folded.add(name);
      try { localStorage.setItem(FOLD_KEY, JSON.stringify([...folded])); } catch { /* storage unavailable */ }
      apply();
    };
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('click', click);
    apply();
    return () => { mo.disconnect(); document.removeEventListener('click', click); if (raf) cancelAnimationFrame(raf); };
  }, []);
}

function App() {
  usePanelFolding();
  useEffect(() => { installTableExport(); }, []);
  const [lg, setLg] = useState<any>(null);
  if (lg) NOW.season = lg.season;
  useEffect(() => { try { (window as any).__lg = lg; } catch { /* debugging handle */ } }, [lg]);
  const [ready, setReady] = useState(false);
  const [, bumpMenu] = useState(0);
  const [rev, setRev] = useState(0);
  const [tab, setTab] = useState(() => {
    // older links used Lithuanian section names
    const OLD: Record<string, string> = {"apzvalga": "overview", "komandos": "teams", "reitingai": "rankings", "laisvieji": "free-agents", "mainai": "trades", "statistika": "stats", "draftai": "draft-classes", "istorija": "history", "rungtynes": "games", "valdymas": "management", "algos": "salaries", "gidas": "guide"};
    const raw = location.hash.replace('#', ''), h = OLD[raw] ?? raw;
    return ['overview', 'teams', 'rankings', 'free-agents', 'trades', 'stats', 'draft-classes', 'history', 'games', 'management', 'salaries', 'guide'].includes(h) ? h : 'overview';
  });
  const [team, setTeam] = useState<string | null>(null);
  const [player, setPlayer] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [saved, setSaved] = useState<'ok' | 'fail' | null>(null);
  const [live, setLive] = useState<any>(null);
  const [clutch, setClutch] = useState<any>(null);
  const [gameView, setGameView] = useState<any>(null);
  const [sampler, setSampler] = useState<any>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const c = (window as any).claude;
        if (!c?.use) return;
        const smp = await c.use('sample');
        if (alive && smp) setSampler(() => smp);
      } catch { /* not available */ }
    })();
    return () => { alive = false; };
  }, []);
  const openGame = (rid: number) => { const r = lg?.recent.find((x: any) => x.id === rid); if (r) setGameView(r); };
  const [showSettings, setShowSettings] = useState(false);
  const [showHumans, setShowHumans] = useState(false);
  const [showSaves, setShowSaves] = useState(false);
  const [showOnline, setShowOnline] = useState(() => /[?&]join=/.test(location.search));
  const joinCode = (/[?&]join=([A-Za-z0-9]+)/.exec(location.search) ?? [])[1];
  const octx = useOnline();
  const stop = useRef(false);
  // going back: every move to another section, team or player card is remembered (the browser's Back works too)
  const views = useRef<{ tab: string; team: string | null; player: string | null; y: number; subs: Record<string, any> }[]>([]);
  const [depth, setDepth] = useState(0);
  const restore = () => {
    const v = views.current.pop();
    setDepth(views.current.length);
    if (!v) return;
    setTab(v.tab); setTeam(v.team); setPlayer(v.player); restoreSubs(v.subs);
    try { history.replaceState(history.state, '', '#' + v.tab); } catch { /* ignore */ }
    // the page may still be filling in: keep trying for a moment until the old position exists
    let n = 0; const tryScroll = () => { window.scrollTo(0, v.y); if (Math.abs(window.scrollY - v.y) > 4 && ++n < 25) setTimeout(tryScroll, 40); };
    setTimeout(tryScroll, 0);
  };
  const restoreRef = useRef(restore);
  restoreRef.current = restore;
  useEffect(() => {
    try { history.scrollRestoration = 'manual'; } catch { /* ignore */ }
    const on = () => { if (views.current.length) restoreRef.current(); };
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);

  // the game opens on the main menu; leagues are opened from there (Load game / online)
  // …but a reload (or the phone bringing the app back) reopens the league that was open, on the same section
  const resume = useRef<boolean | null>(null);
  const switchRef = useRef<any>(null);
  useEffect(() => { try { resume.current = sessionStorage.getItem('nba-open') === '1'; } catch { resume.current = false; } setReady(true); }, []);
  useEffect(() => {
    if (!ready || !resume.current || !switchRef.current) return;
    resume.current = false;
    const t = tab; let pl: string | null = null; try { pl = sessionStorage.getItem('nba-player'); } catch { /* */ }
    switchRef.current(currentSlot()).then(() => { setTab(t); try { history.replaceState(history.state, '', '#' + t); } catch { /* */ } if (pl) setPlayer(pl); }).catch(() => {});
  }, [ready]);
  useEffect(() => { try { if (lg) sessionStorage.setItem('nba-open', '1'); else if (ready) sessionStorage.removeItem('nba-open'); } catch { /* */ } }, [lg, ready]);
  useEffect(() => { if (resume.current !== false) return; try { if (player) sessionStorage.setItem('nba-player', player); else sessionStorage.removeItem('nba-player'); } catch { /* */ } }, [player]);
  const [screen, setScreen] = useState<'menu' | 'new' | 'load' | 'host' | 'prefs' | 'guide'>('menu');
  const [hostAfter, setHostAfter] = useState(false);
  useEffect(() => { try { window.scrollTo(0, 0); } catch { /* */ } }, [screen]);
  // a new version of the online league arrived / the host applied others' moves
  useEffect(() => {
    bindApp({
      replace: (l: any) => { ensurePicks(l); l.trades ??= []; setLg(l); setRev(x => x + 1); saveLeague(l); },
      refresh: () => { setRev(x => x + 1); },
      status: (l: any) => `${seasonLabel(l.season)} · ${phaseLabel(l)}`,
    });
  }, []);
  useEffect(() => { document.body.classList.toggle('online-player', octx?.role === 'player' || lg?.online?.role === 'player' || (globalThis as any).__onlineRole === 'player'); }, [octx?.role, lg]);

  // the menus in the colours of the team you run
  useEffect(() => {
    const on = () => applyTeamTheme(lg?.userTid, lg?.userTid ? lg.teams[lg.userTid]?.abbr : undefined);
    on();
    const mq = matchMedia('(prefers-color-scheme: dark)'); mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, [lg, lg?.userTid, rev]);
  const bump = () => setRev(r => r + 1);
  setGuardRerender(bump);   // a hand-over to another of your teams shows its screen at once

  const [dlStop, setDlStop] = useState<{ target: Target; label: string } | null>(null);
  const [rosterStop, setRosterStop] = useState(false);
  function run(target: Target, label: string) {
    if (!lg || busy) return;
    guardMove(lg, () => doRun(target, label), lg.phase === 'draft' ? 'draft' : 'step');
  }
  async function doRun(target: Target, label: string) {
    if (!lg || busy) return;
    stop.current = false;
    setBusy(label);
    await hostCatchUp();   // online host: the others' latest moves (rotations, offers) go in first
    if (!(await hostFresh())) { setBusy(null); bump(); return; }   // a member's draft pick moved the league on meanwhile: show that first
    const why = await advance(lg, target, bump, () => stop.current);
    setBusy(null);
    if (why === 'deadline') setDlStop({ target, label });
    if (why === 'roster') setRosterStop(true);
    bump();
    setSaved((await saveLeague(lg)) ? 'ok' : 'fail');
  }

  function clutchStart(home: string, away: string, side: 'h' | 'a') {
    if (!lg || busy) return;
    const cs = startClutch(lg, home, away, side);
    bump();
    if (cs) setClutch(cs);
  }

  /** Online: a game played on this screen goes to the host as the result (a player's own games). */
  const sendResult = (home: string, away: string, res: any) => { if (lg?.online?.role === 'player' && res) forward(lg, { t: 'gameResult', home, away, res: { home: res.home, away: res.away, ot: res.ot } }); };
  async function watch(home: string, away: string, startAt = 0, show = true, coachAll = false) {
    if (!lg || busy) return;
    // watching live: the game is played possession by possession as it is watched (the user's own team can be coached
    // at any moment). Online leagues and a half-watched game from an older version keep the recorded replay
    if (show && !lg.online && humans(lg).length <= 1 && !(lg.watching?.pending && lg.watching.home === home && lg.watching.away === away)) {
      const side = isHuman(lg, home) ? 'h' : isHuman(lg, away) ? 'a' : null;
      const cs = startClutch(lg, home, away, side, { full: true, ...(startAt >= 2760 ? { skipTo: 120 } : startAt >= 2580 ? { skipTo: 300 } : {}) });
      if (cs) { if (coachAll && side) (cs as any).coachAll = true; bump(); setClutch(cs); return; }
    }
    // online: a member may already be watching this game – the host takes in his moves first, so he sees that game
    // (a member loads the newest league: the host may be watching it already)
    if (lg.online?.role === 'host') await hostCatchUp(); else if (lg.online && show) await followerFresh();
    const L: any = (lg.online && onlineLeague()) || lg;
    // a watched game is recorded only when the viewer closes: no spoilers in profiles, standings or the bracket
    const w = simDayWatching(L, home, away, { defer: show });
    if (w && show && L.online && w.pbp) {
      // the game is known from the first second: whoever opens it next sees this same game
      const r0 = { home: w.res.home, away: w.res.away, ot: w.res.ot };
      if (L.online.role === 'host') { claimGame(L, home, away, r0, w.pbp); saveLeague(L); }
      else if (L.userTid === home || L.userTid === away) forward(L, { t: 'gameLive', home, away, res: r0, pbp: w.pbp });
    }
    if (w) markSeenGame(L, w.res);   // he is about to see it (or chose to sim it): no spoiler shield for it
    if (w && show) { setLive({ ...w, startAt, home, away }); return; }
    if (w) sendResult(home, away, w.res);
    bump();
    setSaved((await saveLeague(L)) ? 'ok' : 'fail');
  }
  async function closeLive(t: number = LIVE_AT.t, done: boolean = LIVE_AT.done) {
    // stopped part-way (not a replay of an old game): the game is not finished – it waits, unplayed, to be picked
    // up from that moment (it goes into the books when it is watched to the end, simmed, or the day moves on)
    const part = !!(lg && live?.pbp && live.home && !done && t > 30 && !lg.online);
    if (part && lg) lg.watching = { home: live.home, away: live.away, res: live.res, pbp: live.pbp, t: Math.floor(t), before: live.before, at: Date.now(), pending: !!live.commit || !!lg.watching?.pending };
    else {
      if (live?.commit) { live.commit(); sendResult(live.home, live.away, live.res); }
      if (lg && lg.watching?.res?.id === live?.res?.id) lg.watching = undefined;
    }
    setLive(null);
    bump();
    if (lg) setSaved((await saveLeague(lg)) ? 'ok' : 'fail');
  }

  function start(destiny: number, seed: number, userTid: string | null, settings: any, fantasy = false, startYear = 1980, classMode: any = 'real', futureMode: any = 'shuffle', also: string[] = []) {
    const l = newLeague(destiny, seed, settings, { fantasy, start: startYear, classMode, futureMode });
    l.userTid = userTid;
    if (userTid && also.length) l.humans = [userTid, ...also.filter(t => l.teams[t] && t !== userTid)];
    setLg(l); setTeam(userTid ?? 'LAL'); setTab('overview'); try { window.scrollTo(0, 0); } catch { /* */ }
    saveLeague(l).then(ok => setSaved(ok ? 'ok' : 'fail'));
    if (hostAfter) { setHostAfter(false); setShowOnline(true); }
  }

  const [more, setMore] = useState(false);
  const [showNews, setShowNews] = useState(false);
  const newsEv = useNewsEvent(lg, openGame);
  const [tradeSeed, setTradeSeed] = useState<{ pid: string; n: number } | null>(null);
  if (!ready) return <div className="loading">Loading league…</div>;
  const switchTo = async (id: string, host = false) => {
    if (id.startsWith('online-') && currentUser()) {
      try { const l = await openOnline(id.slice(7)); setSlot(id); ensurePicks(l); l.trades ??= []; setLg(l); setTeam(l.userTid ?? Object.keys(l.teams)[0]); setTab('overview'); setPlayer(null); setShowSaves(false); return; } catch { /* the copy in this browser */ }
    }
    setSlot(id);
    const l = await loadLeague(id);
    if (l) { try { window.scrollTo(0, 0); } catch { /* */ } ensurePicks(l); l.trades ??= []; setLg(l); setTeam(l.userTid ?? Object.keys(l.teams)[0]); setTab('overview'); setPlayer(null); setShowSaves(false); if (host) setShowOnline(true); }
  };
  switchRef.current = switchTo;
  const startNew = () => { setSlot(newSlotId()); setLg(null); setShowSaves(false); setScreen('new'); };
  const toMenu = () => { setLg(null); setPlayer(null); setLive(null); setClutch(null); setGameView(null); setShowSaves(false); setShowSettings(false); setShowHumans(false); setScreen('menu'); };
  const openOnlineLeague = (l: any, id: string) => { setSlot(slotOf(id)); ensurePicks(l); l.trades ??= []; setLg(l); setTeam(l.userTid ?? Object.keys(l.teams)[0]); setTab('overview'); setPlayer(null); saveLeague(l, slotOf(id)); };
  const onlinePanel = showOnline && <OnlinePanel lg={lg} joinCode={joinCode} close={() => { setShowOnline(false); if (joinCode) try { history.replaceState(null, '', location.pathname + location.hash); } catch { /* ignore */ } }}
    onOpen={openOnlineLeague} />;
  if (!lg) {
    const back = () => { setHostAfter(false); setScreen('menu'); };
    const body = screen === 'new' ? <Setup onStart={start} onBack={back} host={hostAfter} />
      : screen === 'load' ? <LoadScreen onLoad={(id: string) => switchTo(id)} onBack={back} onOnline={async (id: string) => openOnlineLeague(await openOnline(id), id)} onPickTeam={() => setShowOnline(true)} />
      : screen === 'host' ? <HostScreen onNew={() => { setHostAfter(true); setSlot(newSlotId()); setScreen('new'); }} onLoad={(id: string) => switchTo(id, true)} onBack={back} />
      : screen === 'prefs' ? <PrefsScreen onBack={back} />
      : screen === 'guide' ? <div className="guide-page"><Guide onBack={back} /></div>
      : !entryMode() ? <EntryScreen onDone={() => bumpMenu(x => x + 1)} />
      : <MainMenu go={(k: string) => { if (k === 'join') setShowOnline(true); else if (k === 'door') { signOut(); setEntry(null); bumpMenu(x => x + 1); } else { if (k === 'new') setSlot(newSlotId()); setScreen(k as any); } }} />;
    return <>{body}{onlinePanel}</>;
  }

  const remember = () => {
    views.current.push({ tab, team, player, y: window.scrollY, subs: navSubs() });
    if (views.current.length > 60) views.current.shift();
    setDepth(views.current.length);
    try { history.pushState({ nba: views.current.length }, '', location.hash); } catch { /* ignore */ }
  };
  const goBack = () => { if (!views.current.length) return; try { history.back(); } catch { restore(); } };
  const openPlayer = (pid: string) => { if (pid !== player) remember(); setPlayer(pid); };
  const closePlayer = () => { const top = views.current[views.current.length - 1]; if (top && top.player !== player && top.tab === tab) goBack(); else setPlayer(null); };
  const openTeam = (tid: string) => { if (tab !== 'teams' || team !== tid || player) remember(); setTeam(tid); setPlayer(null); setTab('teams'); try { history.replaceState(history.state, '', '#komandos'); } catch { /* ignore */ } window.scrollTo(0, 0); };
  nav.remember = remember;
  nav.lg = lg; nav.player = openPlayer; nav.team = (tid: string) => { setPlayer(null); if (live) closeLive(); setGameView(null); openTeam(tid); };
  /** Online: which of today's games you may play on your screen – your own, when the other side is the computer or has said it is done; the host any other game. */
  // online: a game with people on both sides starts only once each of the others has said he is ready (the host too)
  const peopleIn = (home: string, away: string) => octx ? octx.members.filter((m: any) => m.tid && (m.tid === home || m.tid === away)) : [];
  const waitingFor = (home: string, away: string) => peopleIn(home, away).filter((m: any) => m.user_id !== octx?.me?.user_id && !m.done && !readyUntilNow(lg, m.tid));
  const playable = (home: string, away: string) => {
    if (!octx) return true;
    const mine = home === lg.userTid || away === lg.userTid;
    if (octx.role !== 'host' && !mine) return false;
    return waitingFor(home, away).length === 0;
  };
  // "Waiting for X to be ready" for a game that is not playable yet (and his own Ready switch)
  const readyInfo = (home: string, away: string) => {
    if (!octx || peopleIn(home, away).length < 2 && !(octx.role === 'host' && peopleIn(home, away).length)) return null;
    const w = waitingFor(home, away);
    const mineG = home === lg.userTid || away === lg.userTid;
    return { waiting: w.map((m: any) => m.name || lg.teams[m.tid]?.abbr || 'player'), mine: mineG, me: !!octx.me?.done || readyUntilNow(lg, lg.userTid), toggle: () => setDone(!octx.me?.done) };
  };
  const offersIn = (lg.proposals ?? []).filter((x: any) => x.to === lg.userTid).length;
  const go = (t: string) => { if (t !== tab) { remember(); window.scrollTo(0, 0); } setTab(t); try { history.replaceState(history.state, '', '#' + t); } catch { /* ignore */ } };
  nav.go = go;

  // online: his own team's games that were played without him stay hidden until he watches them
  const unseen = !live && !clutch ? unseenGames(lg) : [];
  const shield = unseen.length > 0 && <SpoilerBar lg={lg} games={unseen} done={bump} watch={(r: any) => setLive({ res: r, pbp: replayOf(lg, r.id), startAt: 0 })} />;
  return (
    <div className="shell">
      <header className="top">
        <div className="brand">
          <button className="back-top" onClick={goBack} disabled={depth === 0} aria-label="Back to the previous screen" title={depth ? 'Back to the previous screen (the browser\'s Back works too)' : 'Nothing to go back to yet'}>←</button>
          <span className="ball" aria-hidden="true"></span>
          <div>
            <div className="name"><span className="name-full">Basketball Simulator</span><span className="name-sect">{tabsFor(lg).find(([k]) => k === tab)?.[1] ?? 'Basketball Simulator'}</span></div>
            <div className="meta">{seasonLabel(lg.season)} · {phaseLabel(lg)} · {destinyName(Math.round(lg.destiny * 100))}</div>
          </div>
          <PlayingAs lg={lg} onChange={async () => { if (lg.userTid) setTeam(lg.userTid); bump(); setSaved((await saveLeague(lg)) ? 'ok' : 'fail'); }} />
        </div>
        <NewsBell lg={lg} onClick={() => setShowNews(true)} />
        <Controls lg={lg} busy={busy} run={run} stop={() => (stop.current = true)} saved={saved} />
      </header>
      {shield}
      <NewsToasts lg={lg} hidden={showNews} openPanel={() => setShowNews(true)} openEvent={(it: any) => newsEv.openEvent(it)} />
      {showNews && <NewsPanel lg={lg} close={() => { setShowNews(false); bump(); }} openEvent={(it: any) => { if (it.d?.gid != null && lg.recent?.some((r: any) => r.id === it.d.gid)) setShowNews(false); newsEv.openEvent(it); }} />}
      {newsEv.view}
      {octx && <OnlineBar lg={lg} openPanel={() => setShowOnline(true)} onLeave={() => { setSlot(newSlotId()); toMenu(); }} />}
      <nav className="tabs" aria-label="Sections">
        <div className="side-brand"><span className="ball" aria-hidden="true"></span><span>Basketball<br />Simulator</span></div>
        {tabsFor(lg).map(([k, l, main]) => (
          <button key={k} className={`${tab === k ? 'on' : ''} ${main ? '' : 'sec'} ${GROUP_START.has(k) ? 'gstart' : ''}`} onClick={() => { go(k); setMore(false); }} aria-label={l}><TabIcon k={k} /><span className="tl">{l}</span><span className="tl-short">{SHORT[k] ?? l}</span>{k === 'trades' && offersIn > 0 ? <span className="tab-badge" title="Trade offers for you">{offersIn}</span> : null}</button>
        ))}
        <div className="side-foot">
          <button className="host-only" onClick={() => setShowSettings(true)}><TabIcon k="format" /><span className="tl">Season format</span></button>
          {!octx && <button onClick={() => setShowHumans(true)}><TabIcon k="people" /><span className="tl">My teams</span></button>}
          <button onClick={() => setShowSaves(true)}><TabIcon k="saves" /><span className="tl">Saves</span></button>
          <button onClick={() => setShowOnline(true)}><TabIcon k="online" /><span className="tl">Online league</span></button>
          <button onClick={toMenu}><TabIcon k="menu" /><span className="tl">Main menu</span></button>
        </div>
        <button className={`more-btn ${more || tabsFor(lg).some(([k, , m]) => !m && k === tab) ? 'on' : ''}`} onClick={() => setMore(m => !m)} aria-label="More" aria-expanded={more}><TabIcon k="more" /><span className="tl">More</span></button>
      </nav>
      {more && <div className="more-sheet-bg" onClick={() => setMore(false)}>
        <div className="more-sheet" role="menu" onClick={e => e.stopPropagation()}>
          {tabsFor(lg).filter(([, , m]) => !m).map(([k, l]) => <button key={k} role="menuitem" className={tab === k ? 'on' : ''} onClick={() => { go(k); setMore(false); }}><TabIcon k={k} /><span>{l}</span></button>)}
          <div className="more-sep" />
          <button className="host-only" onClick={() => { setMore(false); setShowSettings(true); }}><TabIcon k="format" /><span>Season format</span></button>
          {!octx && <button onClick={() => { setMore(false); setShowHumans(true); }}><TabIcon k="people" /><span>My teams</span></button>}
          <button onClick={() => { setMore(false); setShowSaves(true); }}><TabIcon k="saves" /><span>Saves</span></button>
          <button onClick={() => { setMore(false); setShowOnline(true); }}><TabIcon k="online" /><span>Online league</span></button>
          <button onClick={() => { setMore(false); toMenu(); }}><TabIcon k="menu" /><span>Main menu</span></button>
          <p className="more-ver">Version {BUILD}</p>
        </div>
      </div>}
      <main className={tab === 'free-agents' || lg.phase === 'fantasy' || (tab === 'overview' && (lg.phase === 'freeagency' || lg.phase === 'draft')) ? 'wide' : ''}>
        {lg.phase === 'fantasy' && <FantasyRoom lg={lg} openPlayer={openPlayer} onTick={bump} onChange={async () => { bump(); setSaved((await saveLeague(lg)) ? 'ok' : 'fail'); }} />}
        {lg.phase !== 'fantasy' && tab === 'overview' && lg.watching && !live && <ResumeWatch lg={lg} open={() => { const w = lg.watching!; setLive({ res: w.res, pbp: w.pbp, before: w.before, startAt: w.t, home: w.home, away: w.away, commit: w.pending ? () => commitWatched(lg) : undefined }); }} dismiss={async () => { commitWatched(lg); lg.watching = undefined; bump(); setSaved((await saveLeague(lg)) ? 'ok' : 'fail'); }} />}
        {lg.phase !== 'fantasy' && tab === 'overview' && <Overview lg={lg} openTeam={openTeam} openPlayer={openPlayer} openGame={openGame} watch={watch} clutch={!lg.online && humans(lg).length <= 1 ? clutchStart : null} busy={!!busy || !!clutch} playable={playable} readyInfo={readyInfo} replay={(r: any) => { markSeenGame(lg, r); setLive({ res: r, pbp: replayOf(lg, r.id), startAt: 0 }); }} sampler={sampler} goFA={() => go('free-agents')} onTick={bump} onSaved={async () => { bump(); setSaved((await saveLeague(lg)) ? 'ok' : 'fail'); }} />}
        {lg.phase !== 'fantasy' && tab === 'management' && <TeamMgmt key={lg.userTid ?? ''} lg={lg} openPlayer={openPlayer} onChange={async () => { bump(); setSaved((await saveLeague(lg)) ? 'ok' : 'fail'); }} />}
        {lg.phase !== 'fantasy' && tab === 'rankings' && <Rankings lg={lg} openPlayer={openPlayer} openTeam={openTeam} />}
        {lg.phase !== 'fantasy' && tab === 'free-agents' && <FreeAgentsView lg={lg} openPlayer={openPlayer} onChange={async () => { bump(); setSaved((await saveLeague(lg)) ? 'ok' : 'fail'); }} />}
        {lg.phase !== 'fantasy' && tab === 'trades' && <Trades key={(lg.userTid ?? '') + (tradeSeed?.n ?? '')} seed={tradeSeed?.pid} lg={lg} openPlayer={openPlayer} onDone={async () => { bump(); setSaved((await saveLeague(lg)) ? 'ok' : 'fail'); }} />}
        {lg.phase !== 'fantasy' && tab === 'teams' && <TeamView lg={lg} tid={team ?? 'LAL'} setTid={(t: string) => { if (t !== team) remember(); setTeam(t); }} openPlayer={openPlayer} openGame={openGame} />}
        {lg.phase !== 'fantasy' && tab === 'salaries' && <SalaryView lg={lg} openPlayer={openPlayer} openTeam={openTeam} onChange={async () => { bump(); setSaved((await saveLeague(lg)) ? 'ok' : 'fail'); }} />}
        {lg.phase !== 'fantasy' && tab === 'draft-classes' && <div className="col"><Drafts lg={lg} openPlayer={openPlayer} openTeam={openTeam} onChange={async () => { setSaved((await saveLeague(lg)) ? 'ok' : 'fail'); }} />{lg.fantasy?.done && <FantasyResults lg={lg} openPlayer={openPlayer} />}</div>}
        {lg.phase !== 'fantasy' && tab === 'history' && <HistoryView lg={lg} openPlayer={openPlayer} openTeam={openTeam} onSaved={async () => { bump(); setSaved((await saveLeague(lg)) ? 'ok' : 'fail'); }} />}
        {lg.phase !== 'fantasy' && tab === 'stats' && <StatsView lg={lg} openPlayer={openPlayer} openTeam={openTeam} />}
        {lg.phase !== 'fantasy' && tab === 'games' && <Games lg={lg} openPlayer={openPlayer} />}
        {tab === 'guide' && <Guide />}
      </main>
      <footer className="foot">
        <span>Data: Basketball-Reference (via sumitrodatta/bball-reference-datasets). The league is saved in this browser. <span className="dim">Version {BUILD}</span></span>
        <span className="foot-actions">
          <button className="ghost small host-only" onClick={() => setShowSettings(true)}>Season format</button>
          <button className="ghost small" onClick={() => setShowOnline(true)}>Online league</button>
          {!octx && <button className="ghost small" onClick={() => setShowHumans(true)}>My teams</button>}
          <button className="ghost small" onClick={() => setShowSaves(true)}>Saves</button>
          <button className="ghost small" onClick={toMenu}>Main menu</button>
        </span>
      </footer>
      {showSaves && <SavesPanel lg={lg} close={() => setShowSaves(false)} onLoad={(id: string) => switchTo(id)} onNew={startNew} />}
      {onlinePanel}
      {showHumans && <HumansPanel lg={lg} close={() => setShowHumans(false)} onChange={async () => { bump(); setSaved((await saveLeague(lg)) ? 'ok' : 'fail'); }} />}
      {showSettings && <SettingsPanel lg={lg} close={() => setShowSettings(false)} onSaved={async () => { bump(); setSaved((await saveLeague(lg)) ? 'ok' : 'fail'); }} />}
      {clutch && <ClutchGame lg={lg} cs={clutch} close={() => setClutch(null)} openPlayer={() => {}}
        onFinish={async () => { const res = finishClutch(lg, clutch); sendResult(clutch.home, clutch.away, res); bump(); setSaved((await saveLeague(lg)) ? 'ok' : 'fail'); }} />}
      {gameView && <GameModal lg={lg} res={gameView} close={() => setGameView(null)} hold={!!player} openPlayer={(pid: string) => setPlayer(pid)} />}
      {live && <LiveGame lg={lg} data={live} close={closeLive} hold={!!player} openPlayer={(pid: string) => setPlayer(pid)} />}
      <GuardDialog />
      {lg.phase !== 'fantasy' && <TradePopups lg={lg} busy={!!busy || !!live || !!clutch || !!gameView} openPlayer={openPlayer} goTrades={() => go('trades')} onChange={async () => { bump(); setSaved((await saveLeague(lg)) ? 'ok' : 'fail'); }} />}
      {rosterStop && lg && <div className="overlay center guard-bg" onClick={() => setRosterStop(false)}>
        <div className="dialog" role="alertdialog" aria-label="Roster rules" onClick={e => e.stopPropagation()}>
          <h2>Your roster breaks the rules</h2>
          {rosterProblems(lg).map((x: any, i: number) => <p key={i}>{x.msg}</p>)}
          <p className="dim">The game does not release or trade your players for you – the season waits until you do. Release in Team management (or a player's card), or trade.</p>
          <div className="dialog-actions">
            <button className="primary" onClick={() => { setRosterStop(false); go('management'); }}>Team management</button>
            <button onClick={() => { setRosterStop(false); go('trades'); }}>Trades</button>
            <button className="ghost" onClick={() => setRosterStop(false)}>Close</button>
          </div>
        </div>
      </div>}
      {dlStop && lg && <div className="overlay center guard-bg" onClick={() => setDlStop(null)}>
        <div className="dialog" role="alertdialog" aria-label="Trade deadline" onClick={e => e.stopPropagation()}>
          <h2>Trade deadline day</h2>
          <p>The sim stopped here so the deadline doesn't slip by: today is the last day to make trades this season. After it, no trades until the draft.</p>
          <label className="check"><input type="checkbox" checked={!!lg.settings?.noDeadlineStop} onChange={e => { (lg.settings ??= {} as any).noDeadlineStop = e.target.checked; bump(); }} /> Don't stop at the deadline in this league</label>
          <div className="dialog-actions">
            <button className="primary" onClick={() => { setDlStop(null); go('trades'); }}>Go to Trades</button>
            <button onClick={() => setDlStop(null)}>Stay here</button>
            <button className="ghost" onClick={() => { const d = dlStop; setDlStop(null); doRun(d.target, d.label); }}>Continue: {dlStop.label}</button>
          </div>
        </div>
      </div>}
      {player && <PlayerPanel lg={lg} pid={player} openGame={(id: number) => { closePlayer(); openGame(id); }} findTrades={(pid: string) => { setPlayer(null); setTradeSeed({ pid, n: Date.now() }); go('trades'); }} close={closePlayer} openTeam={(t) => { openTeam(t); }} onChange={async () => { bump(); setSaved((await saveLeague(lg)) ? 'ok' : 'fail'); }} />}
      <CoachHost lg={lg} openTeam={(t: string) => openTeam(t)} />
    </div>
  );
}

/** How closely the league follows real careers (the "destiny" pull, %): eight steps from a free alternate history to a replay. */
const DESTINY: [number, string, string][] = [
  [0, 'Alternate history', 'Only the draft-day profile is known – Jordan might not become Jordan.'],
  [10, 'Free', 'Real careers are a faint hint; most players find their own path.'],
  [20, 'Loose', 'History nudges a little: stars often grow, but upsets are common.'],
  [35, 'Inspired by history', 'The real career is hidden potential – stars usually grow, plenty of surprises.'],
  [50, 'Balanced', 'Half reality, half your league: most careers resemble the real ones.'],
  [65, 'Close to history', 'Real careers pull strongly, but not everyone reaches his real level.'],
  [80, 'Faithful', 'Players develop much as they really did; only small deviations.'],
  [95, 'Replay', 'Players develop almost exactly as in reality – only teams, roles and results differ.'],
];
const destinyName = (pct: number) => DESTINY.reduce((b, x) => (Math.abs(x[0] - pct) < Math.abs(b[0] - pct) ? x : b))[1];

/** Sections: [key, label, shown in the phone's bottom bar (the rest go under "More")] */
const TABS: [string, string, boolean][] = [
  ['overview', 'Overview', true], ['teams', 'Teams', true], ['rankings', 'Rankings', true], ['stats', 'Stats', false], ['games', 'Games', false],
  ['trades', 'Trades', true], ['free-agents', 'Free agents', false], ['salaries', 'Salaries', false], ['draft-classes', 'Draft classes', false],
  ['history', 'History', false], ['guide', 'Guide', false],
];
/** shorter names for the phone's bottom bar */
const SHORT: Record<string, string> = { management: 'My team', 'free-agents': 'FA', 'draft-classes': 'Drafts' };
/** where a new group starts in the PC side bar (club · league · market · archive) */
const GROUP_START = new Set(['teams', 'trades', 'history']);

/** The sections for this league: Team management only when the user runs a team. */
const tabsFor = (lg: any): [string, string, boolean][] => lg?.userTid ? [TABS[0], ['management', 'Team management', true], ...TABS.slice(1).map(([k, l, m]) => [k, l, k === 'trades' ? false : m] as [string, string, boolean])] : TABS;

/** Small line icons for the tab bar (bottom bar on phones). */
function TabIcon({ k }: { k: string }) {
  const d: Record<string, string> = {
    'overview': 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
    'teams': 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z',
    'rankings': 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    'management': 'M4 6h16M4 12h10M4 18h6M18 10l3 2-3 2',
    'stats': 'M3 3v18h18M7 15l4-4 3 3 6-7',
    'trades': 'M4 8h13l-3-3M20 16H7l3 3',
    'free-agents': 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6M19 4v4M17 6h4',
    'draft-classes': 'M4 5h16v14H4zM8 9h8M8 13h5',
    'salaries': 'M12 3v18M16 7c0-1.7-1.8-3-4-3s-4 1.3-4 3 1.8 3 4 3 4 1.3 4 3-1.8 3-4 3-4-1.3-4-3',
    'history': 'M8 21h8M12 17v4M7 4h10v4a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4',
    'games': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
    'guide': 'M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3zM4 17a3 3 0 0 1 3-3h11M8 8h6',
    format: 'M4 5h16v15H4zM4 9h16M9 3v4M15 3v4',
    people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5c2.4.6 4 2.4 4 5.5',
    saves: 'M5 3h11l3 3v15H5zM8 3v5h7V3M8 21v-7h8v7',
    online: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
    menu: 'M4 6h16M4 12h16M4 18h16',
    more: 'M5 12h.01M12 12h.01M19 12h.01M4 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0M11 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0M18 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0',
  };
  return <svg className="ti" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d={d[k]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function phaseLabel(lg: any) {
  if (lg.ended) return 'history complete';
  if (lg.phase === 'fantasy') return 'fantasy draft';
  if (lg.phase === 'regular') { const dl = deadlineDay(lg); return `regular season, ${todayLabel(lg)} (day ${lg.day + 1}) · ${lg.day < dl ? `trade deadline in ${(() => { const n = calDay(lg, dl, false) - calDay(lg, lg.day, false); return `${n} day${n === 1 ? '' : 's'}`; })()}` : lg.day === dl ? 'trade deadline today' : 'past the trade deadline'}`; }
  if (awaitingPlayoffs(lg)) return 'regular season over · awards';
  if (lg.phase === 'playoffs') return `playoffs, ${todayLabel(lg)}`;
  if (lg.phase === 'draft' && offStep(lg) === 'recap') return 'season over';
  if (lg.phase === 'draft' && offStep(lg) === 'staff') return 'offseason · coaching staff';
  if (lg.phase === 'draft' && offStep(lg) === 'retire') return 'offseason · retirements';
  if (lg.phase === 'draft' && offStep(lg) === 'dev') return 'offseason · player development';
  if (lg.phase === 'regular' && lg.previewOpen === lg.season && lg.day === 0) return 'season preview';
  if (lg.phase === 'draft') return lg.draftDay?.year === lg.season ? (lg.draftDay.done ? 'draft complete' : lg.draftDay.stage === 'expansion' ? 'expansion draft' : lg.draftDay.stage === 'lottery' ? 'draft lottery' : 'draft day') : 'season over, draft ahead';
  if (lg.phase === 'freeagency') return !lg.fa ? 'offseason' : lg.fa.stage === 0 ? 'contract decisions' : lg.fa.stage <= 3 ? `free agency, wave ${lg.fa.stage}` : 'free agency over';
  return 'offseason';
}

function Controls({ lg, busy, run, stop, saved }: any) {
  if (!canRun(lg)) return null;   // online members follow the host
  if (busy) return (
    <div className="controls host-only">
      <span className="busy"><span className="dot"></span>{busy}…</span>
      <button className="ghost" onClick={stop}>Stop</button>
    </div>
  );
  if (lg.phase === 'fantasy') return <div className="controls host-only"><span className="hint">Fantasy draft in progress – the season starts when it ends.</span></div>;
  if (lg.ended) return <div className="controls host-only"><span className="hint">Reached the {seasonLabel(LAST_SEASON)} season – the historical data ends here.</span></div>;
  const opts: [Target, string][] = [];
  const b = (t: Target, l: string, primary = false) => { if (!primary) opts.push([t, l]); return <button className={primary ? 'primary' : 'sim-alt'} onClick={() => run(t, l)}>{l}</button>; };
  // on a phone only the main step shows as a button; the other ways to move on sit in one compact menu
  const more = () => opts.length > 0 && <select className="sim-more" aria-label="More ways to move on" value="" onChange={e => { const o = opts.find(x => x[0] === e.target.value); if (o) run(o[0], o[1]); }}>
    <option value="" disabled>Sim ▾</option>
    {opts.map(([t, l]) => <option key={t} value={t}>{l}</option>)}
  </select>;
  return (
    <div className="controls host-only">
      {awaitingPlayoffs(lg) && b('day', 'Start the playoffs', true)}
      {(lg.phase === 'regular' || lg.phase === 'playoffs') && !awaitingPlayoffs(lg) && <>
        {/* the main step: a week in the regular season, a day in the playoffs (every game matters) */}
        {b('day', 'Day', lg.phase === 'playoffs')}
        {b('week', 'Week', lg.phase === 'regular')}
        {lg.phase === 'playoffs' && b('round', 'Sim round')}
        {lg.phase === 'regular' && lg.day < deadlineDay(lg) && b('deadline', 'To trade deadline')}
        {lg.phase === 'regular' && b('playoffs', 'To end of regular season')}
        {b('seasonEnd', 'To season end')}
      </>}
      {lg.phase === 'draft' && offStep(lg) === 'recap' && b('day', 'Start the offseason', true)}
      {lg.phase === 'draft' && offStep(lg) === 'staff' && b('day', staffOpen(lg) ? 'Fill the open jobs' : 'To retirements', true)}
      {lg.phase === 'draft' && offStep(lg) === 'retire' && b('day', 'To player development', true)}
      {lg.phase === 'draft' && offStep(lg) === 'dev' && b('day', 'To draft day', true)}
      {lg.phase === 'draft' && offStep(lg) === 'draft' && (lg.draftDay?.year !== lg.season ? b('day', 'Start draft day', true)
        : !lg.draftDay.done ? b('day', 'Finish the draft') : b('day', 'To free agency', true))}
      {lg.phase === 'offseason' && b('day', 'To free agency', true)}
      {lg.phase === 'freeagency' && (lg.fa && lg.fa.stage === 0 ? b('day', 'Confirm decisions', true) : lg.fa && lg.fa.stage === 1 && !lg.fa.sumSeen ? b('day', 'Open the market', true) : waveUnseen(lg) ? b('day', lg.fa!.stage <= 3 ? `Continue to FA wave ${lg.fa!.stage}` : 'Continue', true) : lg.fa && lg.fa.stage <= 3 ? b('day', `Finish FA wave ${lg.fa.stage}`, true) : b('day', 'To the season preview', true))}
      {b('nextSeason', 'Full year')}
      {b('years5', '5 years')}
      {more()}
      {saved === 'fail' && <span className="hint warn">This browser doesn't allow saving the league.</span>}
    </div>
  );
}

function SettingsPanel({ lg, close, onSaved }: any) {
  const [form, setForm] = useState(() => formOf(lg.settings));
  const [result, setResult] = useState<string | null>(null);
  const f = playoffFormat(lg.season, lg);
  const save = () => {
    const when = applySettings(lg, settingsOf(form));
    setResult(when === 'now'
      ? `Saved. This season's schedule was rebuilt: ${seasonGames(lg)} games per team.`
      : 'Saved. Season length changes from next season; the playoff format applies from the next playoffs that haven\'t started yet.');
    onSaved();
  };
  return (
    <div className="overlay center" onClick={close}>
      <div className="dialog" role="dialog" aria-label="Season format" onClick={e => e.stopPropagation()}>
        <h2>Season format</h2>
        <label className="commish"><input type="checkbox" defaultChecked={showDollars()} onChange={e => { setShowDollars(e.target.checked); onSaved(); }} /> Show salaries in dollars too (that season's money). Off: everything is a share of the salary cap – the same in every era.</label>
        <p className="note">Now: {seasonGames(lg)} games per season, {f.perConf} playoff teams per conference{f.playIn ? ' with a play-in' : ''}, series {f.bestOf.map(b => b === 1 ? '1 game' : `best of ${b}`).join(' / ')}.</p>
        <SeasonFields form={form} setForm={setForm} idp="set-" />
        {result && <p className="ok-msg">{result}</p>}
        <div className="dialog-actions">
          <button className="ghost" onClick={close}>Close</button>
          <button className="primary" onClick={save}>Save</button>
        </div>
      </div>
    </div>
  );
}

function SavesPanel({ lg, close, onLoad, onNew }: any) {
  const [saves, setSaves] = useState<any[]>([]);
  const [edit, setEdit] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [ask, setAsk] = useState<string | null>(null);
  const refresh = () => listSaves().then(setSaves);
  useEffect(() => { refresh(); }, []);
  const cur = currentSlot();
  const copy = async () => { const id = newSlotId(); const c = JSON.parse(JSON.stringify(lg)); c.saveName = `${lg.saveName ?? 'League'} (copy)`; await saveLeague(c, id); refresh(); };
  return (
    <div className="overlay center" onClick={close}>
      <div className="dialog saves" role="dialog" aria-label="Saved leagues" onClick={e => e.stopPropagation()}>
        <h2>Saved leagues</h2>
        <p className="note">Every league is saved automatically in this browser. Keep as many as you like and switch between them.</p>
        <ul className="save-list">{saves.map(sv => (
          <li key={sv.id} className={sv.id === cur ? 'mine' : ''}>
            {edit === sv.id
              ? <span className="save-edit"><input value={name} onChange={e => setName(e.target.value)} aria-label="Save name" /><button className="small primary" onClick={async () => { const nm = name.trim() || sv.name; if (sv.id === cur) { lg.saveName = nm; await saveLeague(lg); } else await renameSave(sv.id, nm); setEdit(null); refresh(); }}>OK</button></span>
              : <span><b>{sv.name}</b>{sv.id === cur ? <span className="chip tiny">playing</span> : null}{sv.backup ? <span className="chip tiny" title="Made automatically when a season starts – the last 3 of each league are kept. Opening it plays on from that point as an ordinary league in this browser.">auto backup</span> : null}<br /><span className="dim">{sv.label} · saved {new Date(sv.updated).toLocaleString()}</span></span>}
            <span className="save-actions">
              {sv.id !== cur && <button className="small primary" onClick={() => onLoad(sv.id)}>Load</button>}
              <button className="small" onClick={() => { setEdit(sv.id); setName(sv.name); }}>Rename</button>
              {ask === sv.id
                ? <><button className="small danger" onClick={async () => { await deleteSave(sv.id); setAsk(null); if (sv.id === cur) onNew(); else refresh(); }}>Delete for good</button> <button className="small ghost" onClick={() => setAsk(null)}>Cancel</button></>
                : <button className="small ghost" onClick={() => setAsk(sv.id)}>Delete</button>}
            </span>
          </li>
        ))}</ul>
        <Devices lg={lg} onLoad={onLoad} />
        <div className="dialog-actions">
          <button onClick={copy}>Save a copy of this league</button>
          <button onClick={onNew}>Start a new league</button>
          <button className="ghost" onClick={close}>Close</button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- main menu
startVisits();
/** How many people have opened the game (online/visits.sql in Supabase); nothing shows until that is set up. */
function VisitCounter() {
  const [, set] = useState(0);
  useEffect(() => onVisitStats(() => set(x => x + 1)), []);
  const v = visitStats();
  if (!v) return null;
  const n = (x: number) => x.toLocaleString('en-US');
  return <p className="dim small-t visit-count" title={`${n(v.visits)} visits in all · ${n(v.today)} people today`}>👥 {n(v.visitors)} people have played · {n(v.week)} this week · <span className="pos">{n(v.online)} online now</span></p>;
}
/** The door: sign in (saves follow you to every device) or play offline (saves stay in this browser). */
function EntryScreen({ onDone }: any) {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const act = async (fn: () => Promise<any>) => { setBusy(true); setMsg(''); try { await fn(); setEntry('account'); acctUploadAll().catch(() => {}); onDone(); } catch (e: any) { setMsg(e?.message ?? String(e)); } finally { setBusy(false); } };
  return (
    <div className="setup menu-screen">
      <div className="setup-card menu-card door-card">
        <span className="ball big-ball" aria-hidden="true"></span>
        <h1>Basketball Simulator</h1>
        <div className="door">
          <form className="door-opt door-acct" onSubmit={e => { e.preventDefault(); if (email && pw) act(() => signIn(email, pw)); }}>
            <h2>☁️ Sign in</h2>
            <p className="note">Your saves are kept in your account and open on any device – phone, laptop, another browser. Needed for online leagues with friends.</p>
            <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" />
            <input type="password" placeholder="Password (6+ characters)" value={pw} onChange={e => setPw(e.target.value)} autoComplete="current-password" />
            <div className="door-btns">
              <button type="submit" className="primary" disabled={busy || !email || !pw}>Sign in</button>
              <button type="button" disabled={busy || !email || pw.length < 6} onClick={() => act(() => signUp(email, pw))}>Create account</button>
            </div>
            {msg && <p className="neg small-t">{msg}</p>}
          </form>
          <div className="door-opt door-off">
            <h2>📴 Play offline</h2>
            <p className="note">No account needed. Saves stay <b>only in this browser on this device</b>: they do not show up on your phone or another computer, and clearing the browser's data deletes them. You can still move a league by hand with a save file, and sign in later.</p>
            <button disabled={busy} onClick={() => { setEntry('offline'); onDone(); }}>Play offline</button>
          </div>
        </div>
        <VisitCounter />
        <p className="dim small-t">Version {BUILD}</p>
      </div>
    </div>
  );
}
function MenuStatus({ go }: any) {
  const [, b] = useState(0);
  useEffect(() => { const f = () => b(x => x + 1); acctStatus.listeners.add(f); return () => { acctStatus.listeners.delete(f); }; }, []);
  const u = currentUser();
  if (!u) return <p className="menu-status">📴 Playing offline – saves stay on this device. <button className="link" onClick={() => go('door')}>Sign in</button></p>;
  return <p className="menu-status">☁️ Signed in as <b>{u.email}</b>{acctStatus.ready === false ? ' – account saves are not switched on yet, saves stay on this device' : ' – saves sync to your account'}{acctStatus.busy ? ' · syncing…' : ''}. <button className="link" onClick={() => go('door')}>Sign out</button></p>;
}
const MENU_IC: Record<string, string> = { new: '🏀', load: '📂', host: '🌐', join: '🤝', guide: '📖', prefs: '⚙️' };
function MainMenu({ go }: any) {
  const items: [string, string, string][] = [
    ['new', 'New game', 'Start a league from any season since 1979–80, or today\'s NBA'],
    ['load', 'Load game', 'Continue one of your saved leagues'],
    ['host', 'Host online game', 'Run a league with friends: each runs a team, you move it on'],
    ['join', 'Join online game', 'Enter a friend\'s league code, or open your online leagues'],
    ['guide', 'Game guide', 'Ratings, development, tactics, team building, money, the draft'],
    ['prefs', 'Preferences', 'How the game shows things'],
  ];
  return (
    <div className="setup menu-screen">
      <div className="setup-card menu-card">
        <span className="ball big-ball" aria-hidden="true"></span>
        <h1>Basketball Simulator</h1>
        <MenuStatus go={go} />
        <nav className="main-menu" aria-label="Main menu">
          {items.map(([k, t, d]) => <button key={k} className={k === 'new' ? 'primary' : ''} onClick={() => go(k)}><i className="mm-ic" aria-hidden>{MENU_IC[k]}</i><b>{t}</b><span>{d}</span></button>)}
        </nav>
        <VisitCounter />
        <p className="dim small-t">Version {BUILD}</p>
      </div>
    </div>
  );
}

function LoadScreen({ onLoad, onBack, onOnline, onPickTeam }: any) {
  const [saves, setSaves] = useState<any[] | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [ask, setAsk] = useState<string | null>(null);
  const [acct, setAcct] = useState<any[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const signed = !!currentUser();
  const [onl, setOnl] = useState<any[] | null>(null);
  const refresh = () => {
    listSaves().then(setSaves);
    if (signed) {
      acctList().then(a => setAcct(a ?? [])).catch((e: any) => { setAcct([]); setErr(e?.message ?? String(e)); });
      myLeagues().then(setOnl).catch(() => setOnl([]));
    }
  };
  const onlIds = new Set((onl ?? []).map((m: any) => slotOf(m.league_id)));
  const openOnl = async (id: string) => { setBusyId('o' + id); setErr(''); try { await onOnline(id); } catch (e: any) { setErr(e?.message ?? String(e)); } finally { setBusyId(null); } };
  useEffect(() => { refresh(); }, []);
  // one list: this device's saves and the account's, the newer copy wins
  const rows = (() => {
    if (!saves) return null;
    const m = new Map<string, any>();
    for (const sv of saves) if (!onlIds.has(sv.id)) m.set(sv.id, { ...sv, local: true });   // online leagues get their own list below
    for (const a of acct ?? []) {
      const t = Date.parse(a.updated_at), l = m.get(a.id);
      if (l) m.set(a.id, { ...l, inAcct: true, newer: t > l.updated + 5000 ? t : 0 });
      else m.set(a.id, { id: a.id, name: a.name, label: a.label, updated: t, inAcct: true, newer: t });
    }
    return [...m.values()].sort((a, b) => Math.max(b.updated, b.newer || 0) - Math.max(a.updated, a.newer || 0));
  })();
  const open = async (sv: any) => {
    if (!sv.newer) return onLoad(sv.id);
    setBusyId(sv.id); setErr('');
    try { await acctDownload(sv.id); onLoad(sv.id); } catch (e: any) { setErr(e?.message ?? String(e)); } finally { setBusyId(null); }
  };
  return (
    <div className="setup">
      <div className="setup-card">
        <button className="ghost small menu-back" onClick={onBack}>← Main menu</button>
        <h1>Load game</h1>
        {signed ? <p className="note small-t">☁️ Signed in as <b>{currentUser()!.email}</b> – your account's saves are listed too.{acctStatus.ready === false ? ' Account saves are not switched on on the server yet, so only this device\'s saves show.' : ''}</p>
          : <p className="note small-t">📴 Offline – only the saves in this browser show here.</p>}
        {err && <p className="neg small-t">{err}</p>}
        {rows === null ? <p className="note">Loading…</p> : !rows.length ? <p className="note">No saved leagues yet.</p> :
          <ul className="save-list">{rows.map((sv: any) => (
            <li key={sv.id}>
              {edit === sv.id
                ? <span className="save-edit"><input value={name} onChange={e => setName(e.target.value)} aria-label="Save name" /><button className="small primary" onClick={async () => { const l = await loadLeague(sv.id); if (l) { l.saveName = name.trim() || sv.name; await saveLeague(l, sv.id); } setEdit(null); refresh(); }}>Save</button></span>
                : <span><b>{sv.name}</b>{sv.id.startsWith('online-') ? <span className="chip tiny">online</span> : null}{signed && !sv.id.startsWith('online-') ? (sv.inAcct ? <span className="chip tiny" title="Kept in your account – opens on any device">☁️ account</span> : <span className="chip tiny" title="Not in your account yet – it is copied there the next time it is saved">this device</span>) : null}<br /><span className="dim">{sv.label} · saved {new Date(Math.max(sv.updated, sv.newer || 0)).toLocaleString()}{sv.newer ? (sv.local ? ' · newer copy in your account' : ' · from your account') : ''}</span></span>}
              <span className="save-actions">
                <button className="small primary" disabled={busyId === sv.id} onClick={() => open(sv)}>{busyId === sv.id ? 'Loading…' : 'Load'}</button>
                {sv.local && <button className="small" onClick={() => { setEdit(sv.id); setName(sv.name); }}>Rename</button>}
                {ask === sv.id
                  ? <><button className="small danger" onClick={async () => { if (sv.local) await deleteSave(sv.id); if (sv.inAcct) await acctDelete(sv.id).catch(() => {}); setAsk(null); refresh(); }}>{sv.inAcct ? 'Delete everywhere' : 'Delete for good'}</button> <button className="small ghost" onClick={() => setAsk(null)}>Cancel</button></>
                  : <button className="small ghost" onClick={() => setAsk(sv.id)}>Delete</button>}
              </span>
            </li>
          ))}</ul>}
        {signed && <>
          <h2 className="load-h">🌐 Online leagues</h2>
          {onl === null ? <p className="note">Loading…</p> : !onl.length ? <p className="note small-t">You are not in any online league yet – host one or join with a code from the main menu.</p> :
            <ul className="save-list">{onl.map((m: any) => { const loc = (saves ?? []).find(x => x.id === slotOf(m.league_id));
              return <li key={m.league_id}>
                <span><b>{m.leagues?.name ?? 'Online league'}</b> <span className="chip tiny">{m.role === 'host' ? 'you host' : 'player'}</span><br />
                  <span className="dim">{m.tid ? `${m.tid} · ` : 'no team yet · '}{m.leagues?.status ?? ''}{m.leagues?.updated_at ? ` · updated ${new Date(m.leagues.updated_at).toLocaleString()}` : ''}{loc ? ' · also on this device' : ''}</span></span>
                <span className="save-actions">
                  {m.tid ? <button className="small primary" disabled={busyId === 'o' + m.league_id} onClick={() => openOnl(m.league_id)}>{busyId === 'o' + m.league_id ? 'Opening…' : 'Open'}</button>
                    : <button className="small primary" onClick={onPickTeam}>Pick a team</button>}
                </span>
              </li>; })}</ul>}
        </>}
        <details className="more"><summary>Continue from another device</summary><Devices lg={null} onLoad={onLoad} /></details>
      </div>
    </div>
  );
}

function HostScreen({ onNew, onLoad, onBack }: any) {
  const [saves, setSaves] = useState<any[] | null>(null);
  useEffect(() => { listSaves().then(s => setSaves(s.filter((x: any) => !x.id.startsWith('online-')))); }, []);
  return (
    <div className="setup">
      <div className="setup-card">
        <button className="ghost small menu-back" onClick={onBack}>← Main menu</button>
        <h1>Host online game</h1>
        <p className="lede">Pick the league to put online: a new one, or one you already play. You sign in, create the online league and send your friends its code; each of them picks a team, and you move the league on.</p>
        <button className="primary big" onClick={onNew}>Start a new league to host</button>
        {saves && saves.length > 0 && <>
          <h3>…or host one of your saved leagues</h3>
          <ul className="save-list">{saves.map(sv => (
            <li key={sv.id}><span><b>{sv.name}</b><br /><span className="dim">{sv.label} · saved {new Date(sv.updated).toLocaleString()}</span></span>
              <span className="save-actions"><button className="small primary" onClick={() => onLoad(sv.id)}>Host this league</button></span></li>
          ))}</ul>
        </>}
      </div>
    </div>
  );
}

function PrefsScreen({ onBack }: any) {
  const [, bump] = useState(0);
  return (
    <div className="setup">
      <div className="setup-card">
        <button className="ghost small menu-back" onClick={onBack}>← Main menu</button>
        <h1>Preferences</h1>
        <label className="commish"><input type="checkbox" checked={showDollars()} onChange={e => { setShowDollars(e.target.checked); bump(x => x + 1); }} /> Show salaries in dollars too (that season's money). Off: everything is a share of the salary cap – the same in every era.</label>
        <div className="field"><span>Theme</span>
          <div className="seg">{([['dark', 'Dark'], ['light', 'Light'], ['system', 'Like my device']] as const).map(([k, t]) => <button key={k} className={themeMode() === k ? 'on' : ''} onClick={() => { setThemeMode(k); bump(x => x + 1); }}>{t}</button>)}</div>
        </div>
        <div className="field"><span>Ratings in tables</span>
          <div className="seg">{([['letters', 'Letters (A+ … F)'], ['numbers', 'Numbers (0–99)']] as const).map(([k, t]) => <button key={k} className={gradeMode() === k ? 'on' : ''} onClick={() => { setGradeMode(k); bump(x => x + 1); }}>{t}</button>)}</div>
          <small>Draft, free agency, team and ranking tables. A player's profile always shows the numbers.</small>
        </div>
        <div className="field"><span>News pop-ups</span>
          <div className="seg">{POP_LEVELS.map(([k, t]) => <button key={k} className={newsPopLevel() === k ? 'on' : ''} onClick={() => { setNewsPopLevel(k); bump(x => x + 1); }}>{t}</button>)}</div>
          <small>{POP_LEVELS.find(x => x[0] === newsPopLevel())?.[2]} Your own team's stories pop up a level earlier.</small>
        </div>
        <div className="field"><span>Heights</span>
          <div className="seg">{([['m', 'Metres (2.01 m)'], ['ft', 'Feet and inches (6′7″)']] as const).map(([k, t]) => <button key={k} className={htUnit() === k ? 'on' : ''} onClick={() => { setHtUnit(k); bump(x => x + 1); }}>{t}</button>)}</div>
        </div>
        <p className="note">Season length, playoff format, the salary cap and injuries are set for each league when you start it (and later under “Season format” inside the league).</p>
      </div>
    </div>
  );
}

function ResetButton({ onReset }: any) {
  const [ask, setAsk] = useState(false);
  if (!ask) return <button className="ghost small" onClick={() => setAsk(true)}>New league</button>;
  return <span className="confirm">Delete the current league? <button className="danger small" onClick={onReset}>Yes, delete</button> <button className="ghost small" onClick={() => setAsk(false)}>Cancel</button></span>;
}

// ---------------------------------------------------------------- setup
const GAME_OPTS: [string, string][] = [['', 'As in history (82; 1998–99 – 50, 2011–12 – 66)'], ['rr1', 'Each team once'], ['rr2', 'Each team twice (home and away)'], ['82', '82 games'], ['72', '72'], ['66', '66'], ['58', '58'], ['50', '50'], ['41', '41 (half season)'], ['30', '30'], ['20', '20'], ['12', '12'], ['custom', 'Other number…']];
const LEN_OPTS: [string, string][] = [['', 'As in history'], ['1', '1 game'], ['3', 'Best of 3'], ['5', 'Best of 5'], ['7', 'Best of 7'], ['9', 'Best of 9']];
const ROUND_NAMES = ['First round', 'Second round', 'Conference finals', 'Finals'];

/** form state ⇄ league settings */
function formOf(st: any) {
  const g = st?.games;
  const preset = st?.rr ? `rr${st.rr}` : g == null ? '' : GAME_OPTS.some(([v]) => v === String(g)) ? String(g) : 'custom';
  const rounds = (st?.poRounds ?? [null, null, null, null]).map((x: any, i: number) => (x ?? st?.series ?? '') === '' ? '' : String(x ?? st?.series));
  return { games: preset, custom: g ? String(g) : '60', poTeams: st?.poTeams ? String(st.poTeams) : '', playIn: st?.playIn == null ? '' : st.playIn ? 'on' : 'off', rounds, hardCap: st?.hardCap === null ? 'none' : st?.hardCap ? String(st.hardCap) : '', rfa: st?.rfaHistoric ? 'all' : '', inj: st?.noInjuries ? 'off' : '', dl: st?.noDeadlineStop ? 'off' : '' };
}
function settingsOf(f: any) {
  const rr = f.games.startsWith('rr') ? +f.games.slice(2) : null;
  const games = rr || f.games === '' ? null : f.games === 'custom' ? Math.max(4, Math.min(120, Math.round(+f.custom || 60))) : +f.games;
  return {
    games, rr, series: null,
    poTeams: f.poTeams ? +f.poTeams : null,
    playIn: f.playIn === '' ? null : f.playIn === 'on',
    poRounds: f.rounds.map((x: string) => (x ? +x : null)),
    hardCap: f.hardCap === 'none' ? null : f.hardCap ? +f.hardCap : undefined,
    rfaHistoric: f.rfa === 'all',
    noInjuries: f.inj === 'off',
    ...(f.dl === 'off' ? { noDeadlineStop: true } : {}),
  };
}

function SeasonFields({ form, setForm, idp = '', noInj = false }: any) {
  const set = (k: string, v: any) => setForm({ ...form, [k]: v });
  const teams = form.poTeams ? +form.poTeams : 8;
  const used = teams === 2 ? 2 : teams === 4 ? 3 : 4;
  return <>
    <label className="field" htmlFor={idp + 'games'}>
      <span>Regular season</span>
      <select id={idp + 'games'} value={form.games} onChange={e => set('games', e.target.value)}>
        {GAME_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      {form.games === 'custom' && <input id={idp + 'games-n'} type="number" min="4" max="120" value={form.custom} onChange={e => set('custom', e.target.value)} aria-label="Number of games" />}
      <small>{form.games.startsWith('rr') ? 'The number of games adapts to the number of teams: 22 teams in 1980 – 21 games, 29 teams after 1995 – 28.' : 'Award thresholds and injury lengths adapt to the season length.'}</small>
    </label>
    <div className="field-row">
      <label className="field" htmlFor={idp + 'poteams'}>
        <span>Playoff teams</span>
        <select id={idp + 'poteams'} value={form.poTeams} onChange={e => set('poTeams', e.target.value)}>
          <option value="">As in history</option>
          <option value="2">2 per conference</option>
          <option value="4">4 per conference</option>
          <option value="6">6 (top 2 get a bye)</option>
          <option value="8">8 per conference</option>
        </select>
      </label>
      <label className="field" htmlFor={idp + 'playin'}>
        <span>Play-in tournament</span>
        <select id={idp + 'playin'} value={form.playIn} onChange={e => set('playIn', e.target.value)}>
          <option value="">As in history (from 2021)</option>
          <option value="on">Always</option>
          <option value="off">Never</option>
        </select>
      </label>
    </div>
    <div className="field">
      <span>Series length</span>
      <div className="rounds">
        {ROUND_NAMES.map((n, i) => {
          const active = i >= 4 - used;
          return (
            <label key={n} htmlFor={idp + 'r' + i} className={active ? '' : 'unused'}>
              <small>{n}</small>
              <select id={idp + 'r' + i} value={form.rounds[i]} disabled={!active} onChange={e => { const r = [...form.rounds]; r[i] = e.target.value; set('rounds', r); }}>
                {LEN_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          );
        })}
      </div>
      <small>Historically the first round was best of 3 in 1980–83 and best of 5 in 1984–2002; later all series are best of 7. The play-in decides the last two spots.</small>
    </div>
    <label className="field" htmlFor={idp + 'hardcap'}>
      <span>Hard cap</span>
      <select id={idp + 'hardcap'} value={form.hardCap ?? ''} onChange={e => set('hardCap', e.target.value)}>
        <option value="">150% of the cap</option>
        <option value="none">None</option>
      </select>
      <small>No team may carry a higher payroll: signings, extensions and trades that would exceed it are not allowed. Teams near the limit look for ways to shed salary themselves (moving contracts to teams with room, attaching picks), and before the season the last resort is releasing a player (half of his salary stays on the books until his contract ends).</small>
    </label>
    <label className="field" htmlFor={idp + 'rfa'}>
      <span>Restricted free agency</span>
      <select id={idp + 'rfa'} value={form.rfa ?? ''} onChange={e => set('rfa', e.target.value)}>
        <option value="">Only after the first (rookie) contract</option>
        <option value="all">Historical: every free agent before 1988–89</option>
      </select>
      <small>A restricted free agent's old team can match any offer sheet. Until the 1988 agreement real NBA teams had this right of first refusal over all their free agents.</small>
    </label>
    {!noInj && <label className="field" htmlFor={idp + 'inj'}>
      <span>Injuries</span>
      <select id={idp + 'inj'} value={form.inj ?? ''} onChange={e => set('inj', e.target.value)}>
        <option value="">On – players get hurt, as in real seasons</option>
        <option value="off">Off – nobody gets hurt</option>
      </select>
      <small>Turning them off also heals everyone who is injured now. It takes effect right away.</small>
    </label>}
    {!noInj && <label className="field" htmlFor={idp + 'dl'}>
      <span>Trade deadline</span>
      <select id={idp + 'dl'} value={form.dl ?? ''} onChange={e => set('dl', e.target.value)}>
        <option value="">Stop there – a long sim halts on deadline day</option>
        <option value="off">Run through it</option>
      </select>
      <small>So you don't skip the last day to trade by accident with “Full year” or “To season end”.</small>
    </label>}
  </>;
}

/** One setup option: a row with its name and current value; clicking it opens the choices. */
function Opt({ title, value, children }: any) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`opt ${open ? 'open' : ''}`}>
      <button className="opt-head" aria-expanded={open} onClick={() => setOpen(o => !o)}><span>{title}</span><b>{value}</b><span className="opt-car" aria-hidden="true">{open ? '▴' : '▾'}</span></button>
      {open && <div className="opt-body">{children}</div>}
    </div>
  );
}

function Setup({ onStart, onBack, host }: any) {
  const [d, setD] = useState(0);
  const [form, setForm] = useState(() => formOf(null));
  const [fantasy, setFantasy] = useState(false);
  const [rr, setRr] = useState<number | null>(null);
  // every league gets its own hidden random seed
  const [seed] = useState(() => Math.floor(Math.random() * 1e9));
  const [user, setUser] = useState('');
  const [also, setAlso] = useState<string[]>([]);   // more teams the same person (or friends on this device) run
  const [start, setStart] = useState(LAST_SEASON + 1); // today's league first
  const [mode, setMode] = useState<'real' | 'shuffle' | 'mixed' | 'fictional'>('fictional');
  const [fmode, setFmode] = useState<'shuffle' | 'chrono' | 'mixed' | 'fictional'>('fictional');
  const si = seasonInfo(start);
  const teams = Object.entries(si.teams).sort((a, b) => a[1].name.localeCompare(b[1].name));
  const years: number[] = [];
  for (let y = LAST_SEASON + 1; y >= 1980; y--) years.push(y); // newest first
  const future = start > LAST_SEASON;
  // generated classes have no real careers to follow: the "how closely to follow reality" question goes away
  const generated = (future ? fmode : mode) === 'fictional';
  const label = `${start - 1}–${String(start).slice(2)}`;
  const pickYear = (y: number) => { setStart(y); if (user && !seasonInfo(y).teams[user]) setUser(''); setAlso(xs => xs.filter(t => seasonInfo(y).teams[t])); };
  return (
    <div className="setup">
      <div className="setup-card">
        <p className="eyebrow">{label} season · {teams.length} teams · real rosters</p>
        <h1>Basketball Simulator</h1>
        <button className="ghost small menu-back" onClick={onBack}>← Main menu</button>
        {host && <p className="hint">You are setting up a league to host online: once it starts, sign in and create the online league – your friends join with its code.</p>}
        <p className="lede">The league starts with the real players of {label}. Pick the season and your team – everything else is optional.</p>
        <label className="field" htmlFor="start">
          <span>Starting season</span>
          <select id="start" value={start} onChange={e => pickYear(+e.target.value)}>
            {years.map(y => <option key={y} value={y}>{y - 1}–{String(y).slice(2)}{y > LAST_SEASON ? ' – today\'s rosters' : ''}</option>)}
          </select>
          <small>{future ? `Today's NBA: the real ${LAST_SEASON}–${String(LAST_SEASON + 1).slice(2)} opening-night rosters, ${LAST_SEASON} rookies included.` : 'Teams and rosters as they were that season; history starts here.'}</small>
        </label>
        <label className="field" htmlFor="team">
          <span>Your team</span>
          <select id="team" value={user} onChange={e => setUser(e.target.value)}>
            <option value="">None – just watching</option>
            {teams.map(([tid, t]) => <option key={tid} value={tid}>{t.name}</option>)}
          </select>
        </label>
        {user && <details className="field also-teams" open={also.length > 0}>
          <summary><span>More teams you run</span> <span className="dim">{also.length ? also.map(t => si.teams[t]?.abbr ?? t).join(', ') : 'optional'}</span></summary>
          <small>Run several teams yourself (or share the league with friends on this device). The game stops for each of them – picks, contracts, free agents, trade offers – and “Playing as” at the top switches between them. You can change this later in “My teams”.</small>
          <div className="also-grid">{teams.filter(([tid]) => tid !== user).map(([tid, t]) => (
            <label key={tid} className={`also-item ${also.includes(tid) ? 'on' : ''}`}><input type="checkbox" checked={also.includes(tid)} onChange={e => setAlso(xs => e.target.checked ? [...xs, tid] : xs.filter(x => x !== tid))} /> {t.name}</label>
          ))}</div>
        </details>}
        <div className="opt-list">
          {!generated && <Opt title="How closely to follow reality" value={destinyName(d)}>
            <fieldset className="field radio-set">
              {DESTINY.map(([v, l, txt]) => (
                <label key={v} className={`radio ${d === v ? 'on' : ''}`}>
                  <input type="radio" name="destiny" value={v} checked={d === v} onChange={() => setD(v)} />
                  <span><b>{l}</b><small>{txt}</small></span>
                </label>
              ))}
              {mode !== 'real' && <small>With mixed classes this works by career year: a rookie develops like the real player did in the same year of his career.</small>}
            </fieldset>
          </Opt>}
          <Opt title={future ? `Draft classes from ${LAST_SEASON + 1}` : 'Draft classes'} value={(future ? FUTURE_MODES.find(x => x[0] === fmode) : CLASS_MODES.find(x => x[0] === mode))?.[1]}>
            {future ? <fieldset className="field radio-set">
              {FUTURE_MODES.map(([k, l, txt]) => (
                <label key={k} className={`radio ${fmode === k ? 'on' : ''}`}>
                  <input type="radio" name="futuremode" value={k} checked={fmode === k} onChange={() => setFmode(k)} />
                  <span><b>{l}</b><small>{txt}</small></span>
                </label>
              ))}
              <small>A class (or, mixed, a player) only comes round again once every one of its players has retired – nobody plays against his own copy.</small>
            </fieldset> : <fieldset className="field radio-set">
              {CLASS_MODES.map(([k, l, txt]) => (
                <label key={k} className={`radio ${mode === k ? 'on' : ''}`}>
                  <input type="radio" name="classmode" value={k} checked={mode === k} onChange={() => setMode(k)} />
                  <span><b>{l}</b><small>{txt}</small></span>
                </label>
              ))}
            </fieldset>}
          </Opt>
          <Opt title="Rosters" value={fantasy ? `Fantasy draft${rr ? ` · ${rr}RR` : ''}` : 'Real rosters'}>
            <label className="field check" htmlFor="fantasy">
              <span><input id="fantasy" type="checkbox" checked={fantasy} onChange={e => setFantasy(e.target.checked)} /> Fantasy draft</span>
              <small>All {label} players go into one pool and teams draft their rosters from scratch. You pick for your own team.</small>
            </label>
            {fantasy && <div className="field"><span>Draft order</span>
              <div className="seg" role="group" aria-label="Fantasy draft order">{([[null, 'Snake'], [3, '3RR'], [5, '5RR']] as const).map(([k, t]) => <button key={t} className={rr === k ? 'on' : ''} onClick={() => setRr(k)}>{t}</button>)}</div>
              <small>{rr ? `Snake order, but from round ${rr} it turns again: the team that picked last in round ${rr - 1} also picks last in round ${rr} – it evens out the top picks' advantage.` : 'Snake: the last pick of a round picks first in the next.'}</small>
            </div>}
          </Opt>
          <Opt title="Season, playoffs and rules" value={JSON.stringify({ ...settingsOf(form), noInjuries: false }) === JSON.stringify(settingsOf(formOf(null))) ? 'As in history' : 'Custom'}>
            <SeasonFields form={form} setForm={setForm} noInj />
          </Opt>
          <Opt title="Injuries" value={form.inj === 'off' ? 'Off' : 'On'}>
            <div className="seg" role="group" aria-label="Injuries">{([['', 'On – players get hurt, as in real seasons'], ['off', 'Off – nobody gets hurt']] as const).map(([k, t]) => <button key={k} className={(form.inj ?? '') === k ? 'on' : ''} onClick={() => setForm({ ...form, inj: k })}>{t}</button>)}</div>
            <small className="dim">Can be changed later inside the league under “Season format”.</small>
          </Opt>
        </div>
        <button className="primary big" onClick={() => onStart(generated ? 0 : d / 100, seed, user || null, settingsOf(form), fantasy ? { rr } : false, start, mode, fmode, user ? also.filter(t => t !== user) : [])}>{fantasy ? 'To the fantasy draft' : 'Start the league'}</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- overview
/** Overview panels fold like every other panel (see usePanelFolding); kept as a plain wrapper. */
function Fold({ children }: any) { return children ?? null; }

function Overview({ lg, openTeam, openPlayer, openGame, watch, clutch, busy, playable, readyInfo, replay, sampler, onSaved, goFA, onTick }: any) {
  const [prevOpen, setPrevOpen] = useState(false);
  const last = lg.history[lg.history.length - 1];
  const step = lg.phase === 'draft' ? offStep(lg) : null;
  // a finished offseason step opened again from the step bar, just to look (nothing can be changed there)
  const [peek, setPeek] = useState<string | null>(null);
  stepPeek.set = setPeek; stepPeek.cur = peek;
  const { steps: allSteps, cur: curStep } = stepsOf(lg);
  useEffect(() => { setPeek(null); }, [curStep]);
  if (peek && curStep && allSteps.findIndex((x: any) => x.k === peek) < allSteps.findIndex((x: any) => x.k === curStep)) {
    const dd = lg.draftDay;
    const title = allSteps.find((x: any) => x.k === peek)?.t;
    const body = peek === 'recap' ? <div className="grid-2">
        <section className="col">{last && <SeasonCard lg={lg} s={last} openPlayer={openPlayer} />}<Standings lg={lg} openTeam={openTeam} /></section>
        <section className="col">{lg.series.length ? <Bracket lg={lg} openTeam={openTeam} openGame={openGame} /> : null}</section></div>
      : peek === 'staff' ? <><StaffSummary lg={lg} /><StaffView lg={lg} /></>
      : peek === 'retire' ? <Retirements lg={lg} openPlayer={openPlayer} />
      : peek === 'dev' ? <Progression lg={lg} openPlayer={openPlayer} openTeam={openTeam} />
      : peek === 'lottery' && dd?.lotto?.result ? <LotteryReveal lg={lg} done close={() => setPeek(null)} />
      : (peek === 'draft' || peek === 'expansion') && dd?.picks?.length ? <div className="readonly"><DraftSummary lg={lg} d={dd} openPlayer={openPlayer} openTeam={openTeam} onNext={() => {}} /></div>
      : peek === 'decisions' || peek === 'fa' ? <FaMoves lg={lg} openPlayer={openPlayer} openTeam={openTeam} />
      : <p className="note">Nothing to show for this step.</p>;
    return (
      <div className="col">
        <StepBar lg={lg} />
        <div className="panel peek-head"><span>Looking back: <b>{title}</b> – already done, nothing here can be changed.</span><button className="primary small" onClick={() => setPeek(null)}>Back to the current step</button></div>
        {body}
      </div>
    );
  }
  if (step === 'recap') return (
    <div className="col">
      <StepBar lg={lg} />
      <RecapStep lg={lg} onChange={onSaved}>
        {last && <SeasonOverHero lg={lg} s={last} openPlayer={openPlayer} openTeam={openTeam} />}
        {lg.series.length ? <Bracket lg={lg} openTeam={openTeam} openGame={openGame} /> : null}
        <Fold id="standings" title="Final standings"><Standings lg={lg} openTeam={openTeam} /></Fold>
        {last && <Fold id="seasoncard" title="Season results in full"><SeasonCard lg={lg} s={last} openPlayer={openPlayer} /></Fold>}
      </RecapStep>
    </div>
  );
  if (awaitingPlayoffs(lg)) return (
    <div className="col">
      <AwardsStep lg={lg} onChange={onSaved} openPlayer={openPlayer} />
      <Fold id="standings" title="Standings"><Standings lg={lg} openTeam={openTeam} /></Fold>
    </div>
  );
  if (step === 'staff') return <div className="col"><StepBar lg={lg} /><StaffStep lg={lg} onChange={onSaved} /></div>;
  if (step === 'retire') return <div className="col"><StepBar lg={lg} /><RetireStep lg={lg} onChange={onSaved} openPlayer={openPlayer} /></div>;
  if (step === 'dev') return <div className="col"><StepBar lg={lg} /><DevStep lg={lg} onChange={onSaved}><Progression lg={lg} openPlayer={openPlayer} openTeam={openTeam} /></DevStep></div>;
  if (lg.phase === 'regular' && lg.previewOpen === lg.season && !lg.schedule.some((g: any) => g.done)) return (
    <div className="col">
      <StepBar lg={lg} />
      <PreviewStep lg={lg} onChange={onSaved}>
        <MyTeamBanner lg={lg} openTeam={openTeam} />
        <SeasonPreview lg={lg} openTeam={openTeam} />
        <div className="grid-2">
          <section className="col"><Fold id="today" title="Opening night"><Today lg={lg} watch={watch} clutch={clutch} busy={busy} playable={playable} readyInfo={readyInfo} replay={replay} openGame={openGame} /></Fold></section>
          <section className="col"></section>
        </div>
      </PreviewStep>
    </div>
  );
  if (lg.phase === 'draft') return (
    <div className="col">
      <StepBar lg={lg} />
      <DraftRoom lg={lg} onChange={onSaved} onTick={onTick} openPlayer={openPlayer} openTeam={openTeam} />
    </div>
  );
  if (lg.phase === 'freeagency' || lg.phase === 'offseason') return (
    <div className="col">
      <StepBar lg={lg} />
      {lg.phase === 'freeagency' ? <FAHub lg={lg} onChange={onSaved} openPlayer={openPlayer} openTeam={openTeam} goFA={goFA} />
        : <div className="panel accent"><h2>Draft complete</h2><p className="note">Click “To free agency” at the top.</p></div>}
    </div>
  );
  return (
    <>
    <MyTeamBanner lg={lg} openTeam={openTeam} />
    <LeadersStrip lg={lg} openPlayer={openPlayer} />
    {lg.phase === 'regular' && <div className="ov-bar"><button className="ov-side-btn" onClick={() => setPrevOpen(true)}>📋 Season preview <span className="dim small-t">– title favourites, team by team</span> ›</button></div>}
    {prevOpen && <div className="overlay" onClick={() => setPrevOpen(false)}><aside className="drawer wide" role="dialog" aria-label="Season preview" onClick={e => e.stopPropagation()}><button className="close ghost" onClick={() => setPrevOpen(false)} aria-label="Close">✕</button><SeasonPreview lg={lg} forceOpen openTeam={(t: string) => { setPrevOpen(false); openTeam(t); }} /></aside></div>}
    {lg.phase === 'regular' && <Fold id="standings" title="Standings"><Standings lg={lg} openTeam={openTeam} /></Fold>}
    {lg.phase === 'playoffs' && <div className="po-hub"><p className="po-tip">Tap a series to watch, sim or coach today's game – or see its preview.</p><Bracket lg={lg} openTeam={openTeam} openGame={openGame} watch={watch} clutch={clutch} busy={busy} playable={playable} readyInfo={readyInfo} /></div>}
    <div className="grid-2">
      <section className="col">
        <Fold id="today" title={lg.phase === 'playoffs' ? 'Next playoff games' : 'Today\'s games'}><Today lg={lg} watch={watch} clutch={clutch} busy={busy} playable={playable} readyInfo={readyInfo} replay={replay} openGame={openGame} /></Fold>
        {lg.phase !== 'playoffs' && lg.series.length && lg.phase !== 'regular' ? <Fold id="bracket" title={`${lg.season} Playoffs`}><Bracket lg={lg} openTeam={openTeam} openGame={openGame} /></Fold> : null}
        {lg.phase !== 'regular' && <Fold id="standings" title="Standings"><Standings lg={lg} openTeam={openTeam} /></Fold>}
      </section>
      <section className="col">
        {lg.phase === 'playoffs' && lg.playIn?.some((g: any) => !g.winner) && <Fold id="playin" title="Play-in previews"><PlayInPreviews lg={lg} /></Fold>}
        {lg.phase === 'playoffs' && <Fold id="series" title="Series previews"><PlayoffPreviews lg={lg} openGame={openGame} /></Fold>}
        {last && (lg.phase === 'draft' || lg.phase === 'offseason') && <Fold id="results" title="Season results"><SeasonCard lg={lg} s={last} openPlayer={openPlayer} /></Fold>}
        <Fold id="latest" title="Latest games"><TodayGames lg={lg} openGame={openGame} /></Fold>
        <Fold id="reporter" title="Daily roundup" sel=".eyebrow"><Reporter lg={lg} sampler={sampler} busy={busy} onSaved={onSaved} /></Fold>
      </section>
    </div>
    </>
  );
}

/** Current streak and last-ten record of every team, from this season's finished games. */
function streakOf(lg: any) {
  const res: Record<string, boolean[]> = {};
  const games = lg.schedule.filter((g: any) => g.done && g.hs != null).sort((a: any, b: any) => a.day - b.day || a.id - b.id);
  for (const g of games) { (res[g.home] ??= []).push(g.hs > g.as); (res[g.away] ??= []).push(g.as > g.hs); }
  const out: Record<string, { strk: string; n: number; win: boolean; l10: string }> = {};
  for (const [tid, r] of Object.entries(res)) {
    if (!r.length) continue;
    const last = r[r.length - 1];
    let n = 0; for (let i = r.length - 1; i >= 0 && r[i] === last; i--) n++;
    const ten = r.slice(-10), w = ten.filter(Boolean).length;
    out[tid] = { strk: `${last ? 'W' : 'L'}${n}`, n, win: last, l10: `${w}–${ten.length - w}` };
  }
  return out;
}

function Standings({ lg, openTeam }: any) {
  const f = playoffFormat(lg.season, lg);
  const form = useMemo(() => streakOf(lg), [lg, lg.day]);
  return (
    <div className="panel">
      <h2>Standings</h2>
      <div className="conf-wrap">
        {['E', 'W'].map(c => (
          <div key={c} className="tbl-wrap">
            <table className="tbl">
              <caption>{c === 'E' ? 'Eastern Conference' : 'Western Conference'}</caption>
              <thead><tr><th>#</th><th className="l">Team</th><th>W</th><th>L</th><th>%</th><th title="Games behind the conference leader">GB</th><th title="Current streak">Strk</th><th title="Last 10 games">L10</th><th>+/−</th></tr></thead>
              <tbody>
                {standings(lg, c).map((t: any, i: number, arr: any[]) => {
                  const gb = ((arr[0].w - t.w) + (t.l - arr[0].l)) / 2;
                  const fm = form[t.tid];
                  const cut = i + 1 === f.perConf || (f.playIn && i + 1 === 10);
                  return (
                    <tr key={t.tid} className={`${t.tid === lg.userTid ? 'mine' : ''} ${cut ? 'cut' : ''}`}>
                      <td className="dim">{i + 1}</td>
                      <td className="l"><TLogo lg={lg} tid={t.tid} /><button className="link" onClick={() => openTeam(t.tid)}>{t.name}</button></td>
                      <td>{t.w}</td><td>{t.l}</td>
                      <td>{pct(t.w, t.w + t.l)}</td>
                      <td className="dim">{gb > 0 ? gb.toFixed(1).replace('.0', '') : '–'}</td>
                      <td className={fm ? (fm.win ? (fm.n >= 3 ? 'pos' : '') : (fm.n >= 3 ? 'neg' : '')) : 'dim'}>{fm ? fm.strk : '–'}</td>
                      <td className="dim">{fm ? fm.l10 : '–'}</td>
                      <td className={t.pf - t.pa >= 0 ? 'pos' : 'neg'}>{t.w + t.l ? ((t.pf - t.pa) / (t.w + t.l)).toFixed(1) : '–'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      <p className="note">The line marks the playoff cutoff ({f.perConf} teams per conference{f.playIn ? ', seeds 7–10 play the play-in' : ''}).</p>
    </div>
  );
}

function Bracket({ lg, openTeam, openGame, watch, clutch, busy, playable = () => true, readyInfo }: any) {
  const [prev, setPrev] = useState<any>(null);
  const [pi, setPi] = useState<any>(null);
  const ab = (tid: string) => (tid ? lg.teams[tid].abbr : '…');
  // today's game of a series (or a play-in game): watch, sim, jump in, coach
  const [spd, setSpd] = useState<number | null>(() => liveSpeedPref());
  const gameActions = (S: any, close: () => void, single = false) => {
        const g = watch && watchableToday(lg).find((x: any) => [x.home, x.away].includes(S.hi) && [x.home, x.away].includes(S.lo));
        if (S.winner) return <div className="sa-bar done">{single ? 'Played –' : 'Series over –'} <b>{lg.teams[S.winner].name}</b> {single ? '' : <>won {Math.max(S.hw, S.lw)}–{Math.min(S.hw, S.lw)}</>}</div>;
        if (!g) return <div className="sa-bar"><span className="dim">{single ? 'Not today' : 'No game in this series today'}{!single && lg.series.some((x: any) => !x.winner && x.round === S.round) ? ' – it plays on another day' : ''}.</span></div>;
        const go = (f: () => void) => { close(); f(); };
        const gn = S.hw + S.lw + 1;
        return <div className="sa-bar">
          <span className="sa-k">{single ? 'Play-in today' : `Game ${gn} today`} · <TLogo lg={lg} tid={g.away} size={18} /> {lg.teams[g.away].abbr} @ <TLogo lg={lg} tid={g.home} size={18} /> {lg.teams[g.home].abbr}</span>
          {playable(g.home, g.away) ? <span className="sa-btns">
            {(() => { const ri = readyInfo?.(g.home, g.away); return ri && ri.mine && !ri.me ? <button className="small" onClick={ri.toggle}>I'm ready</button> : null; })()}
            <button className="primary" disabled={busy} onClick={() => go(() => watch(g.home, g.away))}>▶ Watch live</button>
            <button disabled={busy} onClick={() => go(() => watch(g.home, g.away, 0, false))}>Sim game</button>
            <button disabled={busy} onClick={() => go(() => watch(g.home, g.away, 2580))}>Last 5 min</button>
            <button disabled={busy} title="Watch from 2:00 left in the 4th quarter" onClick={() => go(() => watch(g.home, g.away, 2760))}>Go to last 2 min</button>
            {clutch && (g.home === lg.userTid || g.away === lg.userTid) && <button className="primary" disabled={busy} title="The whole game, possession by possession: you call every play, at the speed you pick" onClick={() => go(() => watch(g.home, g.away, 0, true, true))}>Coach whole game</button>}
            {clutch && (g.home === lg.userTid || g.away === lg.userTid) && <button className="primary" disabled={busy} onClick={() => go(() => clutch(g.home, g.away, g.home === lg.userTid ? 'h' : 'a'))}>Coach last 5 min</button>}
          </span> : (() => {
            const ri = readyInfo?.(g.home, g.away);
            if (ri && ri.waiting.length) return <span className="ready-wait"><span className="dim small-t">⏳ Waiting for {ri.waiting.join(' and ')} to be ready</span>
              {ri.mine && <button className={`small ${ri.me ? '' : 'primary'}`} onClick={ri.toggle}>{ri.me ? '✓ You are ready – undo' : 'I\'m ready'}</button>}</span>;
            return <span className="dim small-t">Played by the other side / host.</span>;
          })()}
          {playable(g.home, g.away) && <span className="sa-speed"><span className="dim small-t">Speed</span><span className="seg">{[1, 2, 4, 8, 16].map(v => <button key={v} className={(spd ?? 0) === v ? 'on' : ''} onClick={() => { setLiveSpeedPref(v); setSpd(v); }}>×{v}</button>)}</span>{spd == null && <span className="dim small-t">(default: ×4, last minutes ×2)</span>}</span>}
        </div>;   };
  const rounds = [...new Set(lg.series.map((s: any) => s.round))].sort();
  const names = ['First round', 'Conference semifinals', 'Conference finals', 'Finals'];
  const f = playoffFormat(lg.season, lg);
  const R = f.bestOf.length;
  const nameOf = (r: number) => ['Finals', 'Conference finals', 'Conference semifinals', 'First round'][Math.max(0, R - r)] ?? `Round ${r}`;
  return (
    <div className="panel">
      <h2>{lg.season} Playoffs</h2>
      {!lg.series.length && lg.playIn.length > 0 && <p className="po-tip">The play-in comes first – tap a game below. The bracket fills in once the 7th and 8th seeds are known.</p>}
      <BracketView lg={lg} series={maskSeries(lg, lg.series)} playIn={lg.playIn} nameOf={nameOf} R={R} onSeries={setPrev} onPlayIn={(g: any) => { if (g.winner) { const r = [...lg.recent].reverse().find((x: any) => x.season === lg.season && ((x.home.tid === g.a && x.away.tid === g.b) || (x.home.tid === g.b && x.away.tid === g.a))); if (r) openGame(r.id); } else if (watch) setPi(g); }} onTeam={openTeam} mark={lg.userTid} />
      {pi && <div className="overlay center" onClick={() => setPi(null)}><div className="dialog pv-dialog" role="dialog" aria-label="Play-in game" onClick={e => e.stopPropagation()}>
        {gameActions({ hi: pi.a, lo: pi.b, hw: 0, lw: 0, winner: pi.winner }, () => setPi(null), true)}
        <PlayInPreviews lg={lg} />
        <div className="dialog-actions"><button className="ghost" onClick={() => setPi(null)}>Close</button></div>
      </div></div>}
      {prev && <SeriesDialog lg={lg} s={prev} close={() => setPrev(null)} openGame={openGame} actions={gameActions(prev, () => setPrev(null))} />}
    </div>
  );
}

function SeasonCard({ lg, s, openPlayer }: any) {
  const P = (pid: string) => pid ? <button className="link" onClick={() => openPlayer(pid)}>{lg.players[pid]?.name}</button> : '–';
  const titles = lg.history.filter((h: any) => h.champion === s.champion).length;
  const a = s.awards;
  return (
    <div className="panel accent">
      <h2>{seasonLabel(s.season)} season results</h2>
      <dl className="facts">
        <dt>Champion</dt><dd><b><TL tid={s.champion} /></b> <span className="dim">(title No. {titles} in this league)</span></dd>
        {s.runnerUp && <><dt>Finals</dt><dd>vs <TL tid={s.runnerUp} /></dd>
        <dt>Finals MVP</dt><dd>{P(s.fmvp)}</dd></>}
        <dt>MVP</dt><dd>{P(s.mvp)}</dd>
        {a && <><dt>DPOY</dt><dd>{P(a.dpoy)}</dd><dt>ROY</dt><dd>{P(a.roy)}</dd><dt>6MOY</dt><dd>{P(a.smoy)}</dd><dt>MIP</dt><dd>{P(a.mip)}</dd></>}
        {!a && <><dt>Rookie of the Year</dt><dd>{P(s.roy)}</dd></>}
      </dl>
      {a && <AwardTeams lg={lg} a={a} openPlayer={openPlayer} compact />}
      {s.draft && s.draft[0] && <p className="note">Draft done: No. 1 – {P(s.draft[0].pid)}. The full list is under “Draft classes”.</p>}
      {s.lottery && <p className="note"><Linkify text={s.lottery} /></p>}
      {s.notes.map((n: string, i: number) => <p key={i} className="note"><Linkify text={n} /></p>)}
    </div>
  );
}

function RegAwardsCard({ lg, a, openPlayer }: any) {
  const P = (pid: string) => pid ? <button className="link" onClick={() => openPlayer(pid)}>{lg.players[pid]?.name}</button> : '–';
  return (
    <div className="panel accent">
      <h2>{seasonLabel(lg.season)} awards</h2>
      <p className="note">Handed out after the regular season. The Finals MVP is decided after the Finals.</p>
      <dl className="facts">
        <dt>MVP</dt><dd>{P(a.mvp)}</dd>
        <dt>DPOY</dt><dd>{P(a.dpoy)}</dd>
        <dt>ROY</dt><dd>{P(a.roy)}</dd>
        <dt>6MOY</dt><dd>{P(a.smoy)}</dd>
        <dt>MIP</dt><dd>{a.mip ? P(a.mip) : <span className="dim">not awarded</span>}</dd>
      </dl>
      <AwardTeams lg={lg} a={a} openPlayer={openPlayer} compact />
    </div>
  );
}

function AwardTeams({ lg, a, openPlayer, compact }: any) {
  const P = (pid: string) => <button className="link" onClick={() => openPlayer(pid)}>{lg.players[pid]?.name ?? pid}</button>;
  const groups = [['All-League', a.allNba], ['All-Defensive', a.allDef], ['All-Rookie', a.allRookie]];
  return (
    <details className="more" open={!compact}>
      <summary>All-League teams</summary>
      <div className="award-teams">
        {groups.map(([name, teams]: any) => teams.map((t: string[], i: number) => (
          <div key={name + i} className="award-team">
            <h3>{name} – {['1st', '2nd', '3rd'][i] ?? i + 1} team</h3>
            <ul>{t.map(pid => <li key={pid}>{P(pid)} <span className="dim">{posLabel(lg.players[pid])}</span></li>)}</ul>
          </div>
        )))}
      </div>
    </details>
  );
}

function Today({ lg, watch, clutch, busy, playable = () => true, readyInfo = () => null, replay, openGame }: any) {
  const games = watchableToday(lg);
  const done0 = playedToday(lg);
  // online: the latest game day's games can be watched again (their play-by-play came with the league)
  const ids = new Set(done0.map((r: any) => r.id));
  const done = [...done0, ...(lg.replays ? lg.recent.filter((r: any) => replayOf(lg, r.id) && !ids.has(r.id)) : [])];
  if (!games.length && !done.length) return null;
  const mine = (g: any) => g.home === lg.userTid || g.away === lg.userTid;
  // late in the season: games where a loss ends a season, a win clinches, or two teams race for the same line
  const stakes = gameStakes(lg, games);
  const big = (g: any) => (stakes[g.home + g.away] ?? []).length;
  const sorted = [...games].sort((x, y) => Number(mine(y)) - Number(mine(x)) || Number(big(y) > 0) - Number(big(x) > 0));
  const rec = (tid: string) => `${lg.teams[tid].w}–${lg.teams[tid].l}`;
  const b2b = (tid: string, day?: number) => lg.phase === 'regular' && day !== undefined && lg.schedule.some((x: any) => x.day === day - 1 && (x.home === tid || x.away === tid));
  const [ser, setSer] = useState<any>(null);
  const seriesOf = (g: any) => lg.phase === 'playoffs' ? lg.series.find((s: any) => (s.hi === g.home && s.lo === g.away) || (s.hi === g.away && s.lo === g.home)) : null;
  return (
    <div className="panel today">
      {ser && <SeriesDialog lg={lg} s={ser} close={() => setSer(null)} openGame={openGame} />}
      <div className="today-head">
        <h2>{lg.phase === 'playoffs' ? 'Next playoff games' : 'Today\'s games'}</h2>
        <span className="dim">Watch a game live – it is played possession by possession as you watch, and your own team can be coached at any moment – sim it straight to the result, or jump to the last 5 minutes. Games wait until you play or sim them.</span>
      </div>
      <ul className="watch-list">
        {sorted.map((g: any) => (
          <li key={g.home + g.away} className={`${mine(g) ? 'mine' : ''}${big(g) ? ' big-game' : ''}`}>
            <span className="wl-teams">
              <span><TLogo lg={lg} tid={g.away} /><TL tid={g.away} /> <span className="dim">{lg.phase === 'regular' ? rec(g.away) : ''}</span>{b2b(g.away, g.day) && <span className="chip tiny b2b" title="Played yesterday – second game in a row">B2B</span>}</span>
              <span className="at">@</span>
              <span><TLogo lg={lg} tid={g.home} /><TL tid={g.home} /> <span className="dim">{lg.phase === 'regular' ? rec(g.home) : ''}</span>{b2b(g.home, g.day) && <span className="chip tiny b2b" title="Played yesterday – second game in a row">B2B</span>}</span>
              {(stakes[g.home + g.away] ?? []).map((x: any, i: number) => <span key={i} className={`chip tiny stake-${x.k}`} title={x.tip}>{x.k === 'out' ? '⚠ ' : x.k === 'clinch' ? '✓ ' : '⚔ '}{x.text}</span>)}
              {g.label && (seriesOf(g) ? <button className="chip tiny series-chip" title="Series: preview and games so far" onClick={() => setSer(seriesOf(g))}>{g.label} ›</button> : <span className="chip tiny">{g.label}</span>)}
            </span>
            <span className="wl-actions">
              {playable(g.home, g.away) ? <>
              {(() => { const ri = readyInfo(g.home, g.away); return ri && ri.mine && !ri.me ? <button className="small" title="The other side can start this game once you are ready" onClick={ri.toggle}>I'm ready</button> : null; })()}
              <button disabled={busy} onClick={() => watch(g.home, g.away)}>Watch live</button>
              <button disabled={busy} title="Play this game now and see the result" onClick={() => watch(g.home, g.away, 0, false)}>Sim game</button>
              <button disabled={busy} title="Watch from 5:00 left in the 4th quarter" onClick={() => watch(g.home, g.away, 2580)}>Go to last 5 min</button>
              <button disabled={busy} title="Watch from 2:00 left in the 4th quarter" onClick={() => watch(g.home, g.away, 2760)}>Go to last 2 min</button>
              {clutch && g.label !== 'Play-in' && (g.home === lg.userTid || g.away === lg.userTid) &&
                <button className="primary" disabled={busy} title="Coach the last five minutes yourself" onClick={() => clutch(g.home, g.away, g.home === lg.userTid ? 'h' : 'a')}>Coach last 5 min</button>}
              {clutch && (g.home === lg.userTid || g.away === lg.userTid) &&
                <button className="primary" disabled={busy} title="The whole game, possession by possession: you call every play, at the speed you pick" onClick={() => watch(g.home, g.away, 0, true, true)}>Coach whole game</button>}
              </> : (() => {
                const ri = readyInfo(g.home, g.away);
                if (ri && ri.waiting.length) return <span className="ready-wait"><span className="dim small-t">⏳ Waiting for {ri.waiting.join(' and ')} to be ready</span>
                  {ri.mine && <button className={`small ${ri.me ? '' : 'primary'}`} onClick={ri.toggle} title="Tell the other side you are ready to play this game">{ri.me ? '✓ You are ready – undo' : 'I\'m ready'}</button>}</span>;
                return <span className="dim small-t">{lg.online ? 'The host plays it – watch the replay after' : ''}</span>;
              })()}
            </span>
          </li>
        ))}
        {done.map((r: any) => {
          const hw = r.home.pts > r.away.pts;
          if (hiddenGame(lg, r)) return (
            // his playoff game he has not seen: no score until he watches it (or asks for it)
            <li key={r.id} className="played">
              <span className="wl-teams"><span><TLogo lg={lg} tid={r.away.tid} /><TL tid={r.away.tid} /></span><span className="at">@</span><span><TLogo lg={lg} tid={r.home.tid} /><TL tid={r.home.tid} /></span>
                <span className="chip tiny">🙈 result hidden</span></span>
              <span className="wl-actions">{replay && replayOf(lg, r.id) && <button className="primary" onClick={() => replay(r)}>▶ Watch</button>}</span>
            </li>
          );
          return (
            <li key={r.id} className="played">
              <span className="wl-teams">
                <span className={!hw ? 'win' : 'dim'}><TLogo lg={lg} tid={r.away.tid} /><TL tid={r.away.tid} /> {r.away.pts}</span>
                <span className="at">@</span>
                <span className={hw ? 'win' : 'dim'}><TLogo lg={lg} tid={r.home.tid} /><TL tid={r.home.tid} /> {r.home.pts}</span>
                <span className="chip tiny">final{r.ot ? ' · OT' : ''}</span>{r.ser && <span className="chip tiny">{r.ser}</span>}
              </span>
              <span className="wl-actions">{replay && replayOf(lg, r.id) && <button onClick={() => replay(r)}>Watch replay</button>}<button onClick={() => openGame(r.id)}>Box score</button></span>
            </li>
          );
        })}
      </ul>
      {games.length > 0 && done.length > 0 && <p className="note">The rest of the day's games are played when you click “Day” or another sim button.</p>}
    </div>
  );
}

function TodayGames({ lg, openGame }: any) {
  // every game of the last day played (however many), topped up to eight with the day before
  const rec = lg.recent, last = rec[rec.length - 1];
  const sameDay = (g: any) => last && g.season === last.season && g.day === last.day && g.po === last.po;
  let n = 0; while (n < rec.length && sameDay(rec[rec.length - 1 - n])) n++;
  const games = rec.slice(-Math.max(8, n)).reverse();
  if (!games.length) return null;
  return (
    <div className="panel">
      <h2>Latest games</h2>
      <p className="note">Click a score to open the box score.</p>
      <ul className="scores">
        {games.filter((g: any) => !hiddenGame(lg, g)).map((g: any) => {
          const hw = g.home.pts > g.away.pts;
          // the record after this game (older saves: today's record, this season only)
          const rec = (tid: string) => { const r = g.rec?.[tid] ?? (!g.po && g.season === lg.season ? [lg.teams[tid].w, lg.teams[tid].l] : null); return r ? <small className="rec"> ({r[0]}–{r[1]})</small> : null; };
          return (
            <li key={g.id}><button className="score-btn" onClick={() => openGame(g.id)} title="Box score">
              <span className={!hw ? 'win' : ''}><TLogo lg={lg} tid={g.away.tid} size={16} />{lg.teams[g.away.tid].abbr}{rec(g.away.tid)} {g.away.pts}</span>
              <span className="at">@</span>
              <span className={hw ? 'win' : ''}><TLogo lg={lg} tid={g.home.tid} size={16} />{lg.teams[g.home.tid].abbr}{rec(g.home.tid)} {g.home.pts}</span>
              {g.ot ? <span className="ot">{g.ot > 1 ? `${g.ot}OT` : 'OT'}</span> : null}
              {g.po ? <span className="chip tiny">PO</span> : null}
            </button></li>
          );
        })}
      </ul>
    </div>
  );
}

function News({ lg }: any) {
  const items = lg.news.slice(-14).reverse();
  return (
    <div className="panel">
      <h2>League news</h2>
      <ul className="news">
        {items.map((n: any, i: number) => <li key={i}><span className="yr">{n.s}</span><span><Linkify text={n.t} /></span></li>)}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------- team
/** The draft picks a team holds (its own and others'), and its own picks that belong to someone else now. */
function TeamPicks({ lg, tid }: any) {
  const live = (lg.picks ?? []).filter((p: any) => !pickUsed(lg, p)).sort((a: any, b: any) => a.season - b.season || a.round - b.round || (a.orig === tid ? -1 : 1));
  const held = live.filter((p: any) => p.owner === tid);
  const gone = live.filter((p: any) => p.orig === tid && p.owner !== tid);
  const rights = (lg.pickRights ?? []).filter((r: any) => r.a === tid || r.b === tid || r.holder === tid);
  const slot = (p: any) => { try { const n = expectedSlot(lg, p); if (!n) return null; const r = Math.round(n); return p.season > lg.season + (lg.phase === 'draft' || lg.phase === 'freeagency' || lg.phase === 'offseason' ? 1 : 0) ? `~${r}` : r; } catch { return null; } };
  const nm = (x: string) => <TL tid={x} abbr />;
  return (
    <div className="grid-2">
      <section className="panel">
        <h2>Picks they hold · {held.length}</h2>
        {held.length ? <div className="dp-years">{[...new Set(held.map((p: any) => p.season))].map((y: any) => <div key={y} className="dp-year">
          <span className="dp-y">{y}</span>
          <div className="dp-row">{held.filter((p: any) => p.season === y).map((p: any) => { const [c1] = colorsOf(p.orig, lg.teams[p.orig]?.abbr); const sl = slot(p);
            return <div key={`${p.season}-${p.round}-${p.orig}`} className={`dp-card r${p.round} ${p.orig !== tid ? 'other' : ''}`} style={{ '--c1': c1 } as any}>
              <TLogo lg={lg} tid={p.orig} size={30} />
              <span className="dp-txt"><b>{p.round === 1 ? '1st round' : '2nd round'}</b><span className="small-t dim">{p.orig === tid ? 'own pick' : <>from {nm(p.orig)}</>}{pickTied(lg, p) ? ' · swap right' : ''}</span></span>
              {sl != null && <span className="dp-slot" title="Where the pick would land if the season ended today (by the original team's projected record)">{String(sl).startsWith("~") ? `~#${String(sl).slice(1)}` : `#${sl}`}</span>}
            </div>; })}</div>
        </div>)}</div> : <p className="note">No draft picks.</p>}
      </section>
      <section className="panel">
        <h2>Own picks traded away · {gone.length}</h2>
        {gone.length ? <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>Draft</th><th>Round</th><th className="l">Now owned by</th><th>Proj. slot</th></tr></thead>
          <tbody>{gone.map((p: any) => <tr key={`${p.season}-${p.round}`}><td>{p.season}</td><td>{p.round === 1 ? '1st' : '2nd'}</td><td className="l">{nm(p.owner)}</td><td>{slot(p) ?? '–'}</td></tr>)}</tbody>
        </table></div> : <p className="note">All of their own picks are still theirs.</p>}
        {rights.length > 0 && <><h3>Swap rights</h3><ul className="news">{rights.map((r: any, i: number) => <li key={i}><span className="yr">{r.season}</span><span><Linkify text={describeRight(lg, r)} /> – held by {nm(r.holder)}</span></li>)}</ul></>}
      </section>
    </div>
  );
}

function TeamView({ lg, tid, setTid, openPlayer, openGame }: any) {
  const t = lg.teams[tid] ?? Object.values(lg.teams)[0];
  const teams = Object.values(lg.teams).filter((x: any) => x.active).sort((a: any, b: any) => a.name.localeCompare(b.name));
  const [pos, setPos] = useState('all');
  const roster = t.roster.map((pid: string) => lg.players[pid]).filter((p: any) => posOk(p, pos)).sort((a: any, b: any) => ovrOf(b.z, b.id) - ovrOf(a.z, a.id));
  const pay = payroll(lg, t.tid);
  const chemG = seasonGames(lg), chemOvr = (p: any) => ovrOf(p.z, p.id);
  const chem = teamChem(lg, t.tid, chemG, chemOvr);
  const chemAvg = teams.reduce((a: number, x: any) => a + teamChem(lg, x.tid, chemG, chemOvr), 0) / Math.max(1, teams.length);
  const strat = t.mode ? { allin: 'All-in', tank: 'Tanking', rising: 'Rising', capclear: 'Clearing salary', retool: 'Retooling' }[t.mode] : { contend: 'Contender', middle: 'Middle of the pack', rebuild: 'Rebuilding' }[t.strategy];
  const titles = lg.history.filter((s: any) => s.champion === t.tid).map((s: any) => s.season);
  const plan = !isHuman(lg, t.tid) ? planOf(lg, t.tid) : null;
  const [view, setView] = useNavState<'home' | 'stats' | 'attr' | 'picks' | 'hist' | 'rec' | 'h2h'>('team.view', 'home');
  const inSeason = lg.phase === 'regular' || lg.phase === 'playoffs';
  const calNow = inSeason ? nextCal(lg, todayIndex(lg)) : 0;
  const RT = (p: any, i: number) => attrOf(p.z, RATING_LABELS[i]);
  const attrCols = grouped([
    { key: 'name', label: 'Player', left: true, get: (r: any) => r.p.name, fmt: (v: any, r: any) => <><PFace lg={lg} p={r.p} /><button className="link" onClick={() => openPlayer(r.p.id)}>{v}</button>{r.p.injury > 0 && <span className="inj" title={r.p.inj ? `${injName(r.p.inj.k)} – ${injTime(lg, r.p)?.long ?? ''} (~${r.p.injury} games)` : 'Injured'}>{injTime(lg, r.p)?.short ?? `+${r.p.injury}`}</span>}</> },
    { key: 'pos', label: 'Pos', get: (r: any) => r.p.pos, fmt: (v: any) => <span className="dim">{v}</span> },
    { key: 'role', label: 'Role', left: true, asc: true, get: (r: any) => roleOf(r.p.z, r.p.pos).arch.name, fmt: (_: any, r: any) => { const ro = roleOf(r.p.z, r.p.pos); return <><RoleBadge id={ro.arch.id} />{ro.second && <RoleBadge id={ro.second.id} small />}</>; } },
    htCol((r: any) => r.p.ht),
    { key: 'age', label: 'Age', asc: true, get: (r: any) => ageIn(r.p, lg.season) },
    { key: 'ovr', label: 'OVR', get: (r: any) => ovrOf(r.p.z, r.p.id), fmt: (v: any) => <Ovr v={v} small /> },
    potCol((r: any) => r.p, lg.season),
    { key: 'off', label: 'Off', title: 'Offensive attribute rating (0–100, like OVR)', get: (r: any) => offRating(r.p) },
    { key: 'def', label: 'Def', title: 'Defensive attribute rating (0–100, like OVR)', get: (r: any) => defRating(r.p) },
    ...RATING_LABELS.map((L: any, i: number) => ({ key: 'r' + i, label: L.short, title: L.name + (L.tendency ? ' (tendency, not quality)' : ''), get: (r: any) => RT(r.p, i), cls: L.tendency ? 'dim' : '', ...(L.tendency ? {} : { fmt: fmtAttr }) })),
    ...defCols((r: any) => r.p),
  ]);
  return (
    <div className="panel">
      <TeamHero lg={lg} t={t} teams={teams} setTid={setTid} strat={strat} chem={chem} chemAvg={chemAvg} />
      {plan && (
        <div className="fo-plan">
          <span className="fo-stage">Front office: <b>{({ contend: 'Contending', push: 'Pushing for more', build: 'Building around youth', rebuild: 'Rebuilding' } as any)[plan.stage]}</b> · {plan.act ? 'ready to spend future assets' : 'patient – keeping its picks and young players'}</span>
          <span className="dim">{plan.why.join('; ')}.</span>
          {plan.core.length > 0 && <span>Core: {plan.core.map((pid: string) => lg.players[pid]?.name).filter(Boolean).join(', ')}</span>}
          {plan.rising.length > 0 && <span>Young pieces: {plan.rising.map((pid: string) => lg.players[pid]?.name).filter(Boolean).join(', ')}</span>}
        </div>
      )}
      <div className="def-row">
        <div className="seg view-toggle-l" role="group" aria-label="View">
          <button className={view === 'home' ? 'on' : ''} onClick={() => setView('home')}>Overview</button>
          <button className={view === 'stats' ? 'on' : ''} onClick={() => setView('stats')}>Stats</button>
          <button className={view === 'attr' ? 'on' : ''} onClick={() => setView('attr')}>Attributes</button>
          <button className={view === 'picks' ? 'on' : ''} onClick={() => setView('picks')}>Draft picks</button>
          <button className={view === 'hist' ? 'on' : ''} onClick={() => setView('hist')}>History</button>
          <button className={view === 'rec' ? 'on' : ''} onClick={() => setView('rec')}>Records</button>
          <button className={view === 'h2h' ? 'on' : ''} onClick={() => setView('h2h')}>Head-to-head</button>
        </div>
        {(view === 'stats' || view === 'attr') && <PosFilter value={pos} onChange={setPos} />}
      </div>
      {view === 'home' ? <TeamHome lg={lg} t={t} openPlayer={openPlayer} chem={chem} chemAvg={chemAvg} /> : view === 'h2h' ? <TeamH2H lg={lg} tid={t.tid} openTeam={setTid} /> : view === 'picks' ? <TeamPicks lg={lg} tid={t.tid} /> : view === 'hist' ? <TeamHistory lg={lg} tid={t.tid} openPlayer={openPlayer} /> : view === 'rec' ? <TeamRecords lg={lg} tid={t.tid} openPlayer={openPlayer} /> : view === 'attr' ? <SortTable cols={attrCols} rows={roster.map((p: any) => ({ key: p.id, p }))} initial="ovr" rowClass={(r: any) => (r.p.injury > 0 ? 'inj-row' : '')} /> : (
      <div className="tbl-wrap">
          <table className="tbl roster">
            <thead><tr>
              <th className="l">Player</th><th>Pos</th><th className="l role-col">Role</th><th>Age</th><th>OVR</th><th title="Potential as the scouts project it – they can be wrong">Pot.</th><th>GP</th><th>Min</th><th>Pts</th><th>Reb</th><th>Ast</th><th>FG%</th><th>3P%</th><th title="Fatigue before the next game">Fat.</th><th title="Mood: how happy he is (role, winning, the locker room)">Mood</th><th className="l">Contract</th>
            </tr></thead>
            <tbody>
              {roster.map((p: any) => (
                <tr key={p.id}>
                  <td className="l"><PFace lg={lg} p={p} /><button className="link" onClick={() => openPlayer(p.id)}>{p.name}</button>{plan?.core.includes(p.id) && <span className="chip tiny" title="Core player – the team builds around him">core</span>}{plan?.rising.includes(p.id) && <span className="chip tiny" title="Young piece – he gets minutes and is not shopped">young</span>}{p.injury > 0 && <span className="inj" title={p.inj ? `${injName(p.inj.k)} – ${injTime(lg, p)?.long ?? ''} (~${p.injury} games)` : 'Injured'}>{injTime(lg, p)?.short ?? `+${p.injury}`}</span>}{p.entered === (lg.phase === 'regular' || lg.phase === 'playoffs' || lg.phase === 'freeagency' ? lg.season : lg.season + 1) && <span className="chip tiny">R</span>}</td>
                  <td className="dim">{posLabel(p)}</td>
                  <td className="l role-col">{(() => {
                    const ro = roleOf(p.z, p.pos);
                    const mpg = p.cur.gp ? p.cur.min / p.cur.gp : 0, gs = p.cur.gp ? p.cur.gs / p.cur.gp : 0;
                    const job = !p.cur.gp ? '' : gs >= 0.6 ? 'starter' : mpg >= 24 ? 'sixth man' : mpg >= 15 ? 'rotation' : mpg >= 8 ? 'spot minutes' : 'end of bench';
                    return <span title={`${ro.arch.name} – ${ro.arch.blurb}${job ? ` (${job})` : ''}`}><RoleBadge id={ro.arch.id} />{ro.second && <RoleBadge id={ro.second.id} />}</span>;
                  })()}</td>
                  <td>{ageIn(p, lg.season)}</td>
                  <td><Ovr v={ovrOf(p.z, p.id)} small /></td>
                  <td><PotGrade v={potOf(p, lg.season)} /></td>
                  <td>{p.cur.gp || '–'}</td>
                  <td>{per(p.cur.min, p.cur.gp)}</td>
                  <td>{per(p.cur.pts, p.cur.gp)}</td>
                  <td>{per(p.cur.orb + p.cur.drb, p.cur.gp)}</td>
                  <td>{per(p.cur.ast, p.cur.gp)}</td>
                  <td>{pct(p.cur.fgm, p.cur.fga)}</td>
                  <td>{pct(p.cur.tpm, p.cur.tpa)}</td>
                  <td><FatigueBar f={inSeason ? fatigueAt(lg, p, calNow) : 0} /></td>
                  <td><MoodTag p={p} /></td>
                  <td className="l dim">{money(p.contract.sal, lg.season)} through {p.contract.exp}{optLabel(p.contract) ? <span className="chip tiny" title="TO – team option, PO – player option (for that season)">{optLabel(p.contract)}</span> : null}{p.contract.rookie ? <span className="chip tiny" title="Rookie contract: he becomes a restricted free agent (RFA) when it ends">RFA</span> : null}{p.ext ? <span className="chip tiny ext" title={`Extended: ${money(p.ext.sal, lg.season + 1)} per season through ${p.ext.exp}`}>extended through {p.ext.exp}</span> : p.tid === lg.userTid && p.contract.exp === lg.season && lg.phase === 'regular' ? <span className="chip tiny" title="Open the player card to offer an extension">can extend</span> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(view === 'stats' || view === 'attr') && <p className="note">R – rookie. +number – games he'll still miss through injury (hover for the injury). {view === 'stats' ? 'Stats are this season\'s per-game averages. Fat. – fatigue before the next game: it builds with heavy minutes and back-to-back games and fades on rest days; tired players rebound, defend and play less.' : 'Attributes 1–99 (50 = league average). Off and Def – offensive and defensive ratings on the 0–100 OVR scale. Usg and 3PA% are tendencies (how often he shoots), not quality. Click a column to sort.'}</p>}
      <TeamGames lg={lg} tid={t.tid} openGame={openGame} />
      <OverseasRights lg={lg} tid={t.tid} openPlayer={openPlayer} />
    </div>
  );
}

/** Draft rights to players still overseas; the user's team can bring them over now. */
function OverseasRights({ lg, tid, openPlayer }: any) {
  const [msg, setMsg] = useState('');
  const [, bump] = useState(0);
  const ps = (Object.values(lg.players) as any[]).filter(p => p.stash && p.rights === tid && !p.retired).sort((a, b) => ovrOf(b.z, b.id) - ovrOf(a.z, a.id));
  if (!ps.length) return null;
  const mine = tid === lg.userTid;
  return (
    <details className="more" open={mine}>
      <summary>Draft rights overseas ({ps.length})</summary>
      <div className="tbl-wrap"><table className="tbl">
        <thead><tr><th className="l">Player</th><th>Pos</th><th>Age</th><th>OVR</th><th>Pot.</th><th className="l">Drafted</th><th className="l">Expected</th>{mine && <th></th>}</tr></thead>
        <tbody>{ps.map(p => (
          <tr key={p.id}>
            <td className="l"><PFace lg={lg} p={p} /><button className="link" onClick={() => openPlayer(p.id)}>{p.name}</button></td>
            <td>{posLabel(p)}</td><td>{ageIn(p, lg.season)}</td><td><Ovr v={ovrOf(p.z, p.id)} /></td><td><PotGrade v={potOf(p, lg.season)} /></td>
            <td className="l dim">{p.draft ? `${p.draft.year}, No. ${p.draft.pick}` : '–'}</td>
            <td className="l dim">{p.stash - 1}–{String(p.stash).slice(2)}</td>
            {mine && <td><button className="small primary" onClick={() => { const r = run(lg, { t: 'recall', pid: p.id }); setMsg(r.msg); bump(x => x + 1); if (r.ok) saveLeague(lg); }}>Bring over now</button></td>}
          </tr>
        ))}</tbody>
      </table></div>
      {msg && <p className="hint">{msg}</p>}
      <p className="note">Drafted players who in real life stayed overseas for years join when their real NBA careers began. You can bring yours over right away: he signs a rookie-scale deal (or what the market pays him, if more) and has to fit under the hard cap and the 15-man limit.</p>
    </details>
  );
}

// ---------------------------------------------------------------- player
function TeamGames({ lg, tid, openGame }: any) {
  const reg = lg.schedule.filter((g: any) => g.home === tid || g.away === tid);
  const po = lg.recent.filter((r: any) => r.season === lg.season && r.po && (r.home.tid === tid || r.away.tid === tid));
  const has = (rid: number) => lg.recent.some((r: any) => r.id === rid);
  const item = (key: any, home: boolean, opp: string, done: boolean, us: number, them: number, rid: number | undefined, label: string) => {
    const win = us > them;
    return (
      <li key={key} className={done ? (win ? 'w' : 'l') : 'up'}>
        <span className="g-day">{label}</span>
        <span className="g-opp">{home ? 'vs' : '@'} <TL tid={opp} abbr /></span>
        {done ? (rid && has(rid)
          ? <button className="g-res link" onClick={() => openGame(rid)}>{win ? 'W' : 'L'} {us}–{them}</button>
          : <span className="g-res">{win ? 'W' : 'L'} {us}–{them}</span>)
          : <span className="g-res dim">–</span>}
      </li>
    );
  };
  return (
    <details className="more">
      <summary>Season games ({reg.filter((g: any) => g.done).length}/{reg.length} played{po.length ? `, ${po.length} in the playoffs` : ''})</summary>
      <ul className="team-games">
        {reg.map((g: any, i: number) => {
          const home = g.home === tid;
          return item(g.id, home, home ? g.away : g.home, !!g.done, home ? g.hs : g.as, home ? g.as : g.hs, g.rid, `${i + 1}.`);
        })}
        {po.map((r: any, i: number) => {
          const home = r.home.tid === tid;
          return item('po' + r.id, home, home ? r.away.tid : r.home.tid, true, home ? r.home.pts : r.away.pts, home ? r.away.pts : r.home.pts, r.id, `PO${i + 1}`);
        })}
      </ul>
      <p className="note">Click a score to open the box score. The last 400 league games and all of your team's games this season are kept.</p>
    </details>
  );
}

function FantasyResults({ lg, openPlayer }: any) {
  const [open, setOpen] = useState(false);
  const picks = lg.fantasy.picks;
  return (
    <div className="panel">
      <div className="team-head"><h2>Fantasy draft {lg.start ?? 1980}</h2><button className="ghost small" onClick={() => setOpen(!open)}>{open ? 'Hide' : `Show all ${picks.length}`}</button></div>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>No.</th><th>Round</th><th className="l">Team</th><th className="l">Player</th><th>OVR then</th><th className="l">Now</th></tr></thead>
          <tbody>
            {picks.slice(0, open ? picks.length : 15).map((x: any) => {
              const p = lg.players[x.pid];
              return <tr key={x.pick} className={x.tid === lg.userTid ? 'mine' : ''}><td>{x.pick}</td><td>{x.round}</td><td className="l">{lg.teams[x.tid].abbr}</td><td className="l"><button className="link" onClick={() => openPlayer(x.pid)}>{p.name}</button></td><td>{p.ovrHist[0] ? shownFromRaw(p.ovrHist[0][1]) : '–'}</td><td className="l dim">{p.retired ? `retired ${p.retired}` : p.tid ? lg.teams[p.tid].abbr : 'FA'}</td></tr>;
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Next summer's class, public from the start of the season: consensus order and (with a team) your scouts' board. */
function UpcomingClass({ lg, openPlayer, onChange }: any) {
  const proj = false;
  const [, bump] = useState(0);
  const changed = () => { bump(x => x + 1); onChange?.(); };
  const c = lg.draftClass;
  if (!c) return null;
  const ps = c.pool.map((id: string) => lg.players[id]).filter((p: any) => p?.prospect);
  const cons = [...ps].sort((a: any, b: any) => a.draft.realPick - b.draft.realPick);
  const you = lg.userTid ? lg.teams[lg.userTid] : null;
  const yours = you ? new Map([...ps].map((p: any) => [p.id, boardScore(lg, p, you, c.year)]).sort((a: any, b: any) => b[1] - a[1]).map((x: any, i: number) => [x[0], i + 1])) : null;
  const [pos, setPos] = useState('all');
  const rows = cons.map((p: any, i: number) => ({ key: p.id, p, cons: i + 1, mine: yours?.get(p.id) })).filter((r: any) => posOk(r.p, pos));
  const cols = [
    { key: 'cons', label: 'Rank', title: 'Consensus rank of the scouts', asc: true, get: (r: any) => r.cons },
    ...(yours ? [{ key: 'mine', label: 'Your board', title: 'Where your own scouts rank him (talent, their projection and your needs) – other teams do not see this', asc: true, get: (r: any) => r.mine }] : []),
    { key: 'name', label: 'Prospect', left: true, asc: true, get: (r: any) => r.p.name, fmt: (v: any, r: any) => <><PFace lg={lg} p={r.p} /><button className="link" onClick={() => openPlayer(r.p.id)}>{v}</button></> },
    ...(you ? [{ key: 'my', label: 'My board', title: 'Your own board – + adds him, the number is his place on it', asc: true, get: (r: any) => { const i = boardOf(lg, c.year).indexOf(r.p.id); return i < 0 ? 999 : i; }, fmt: (_: any, r: any) => <BoardToggle lg={lg} year={c.year} pid={r.p.id} onChange={changed} /> }] : []),
    { key: 'pos', label: 'Pos', left: true, get: (r: any) => natural(r.p), fmt: (_: any, r: any) => posLabel(r.p) },
    { key: 'age', label: 'Age', get: (r: any) => Math.floor(c.year + 1 - r.p.born) },
    potCol((r: any) => r.p, c.year + 1),
    ...scoutCols((r: any) => r.p, c.year + 1),
    projCol((r: any) => r.p, c.year + 1),
    ...attrCols((r: any) => r.p, c.year + 1, proj),
  ];
  return (
    <div className="panel">
      <div className="team-head"><h2>{c.year} draft class</h2><PosFilter value={pos} onChange={setPos} /></div>
      <p className="dim">Announced at the start of the season – every front office scouts it all year and values this season's picks by how deep it is.{you ? ' Your board is your scouts\' view and your needs; other teams have their own, which you do not see.' : ''}</p>
      <div className="fa-best">{cons.slice(0, 5).map((p: any, i: number) => (
        <button key={p.id} className="fa-card" onClick={() => openPlayer(p.id)}>
          <span className="th-ovr fa-ovr">#{i + 1}</span>
          <PFace lg={lg} p={p} size={52} />
          <b className="fa-n">{p.name}</b>
          <span className="dim small-t">{posLabel(p)} · {Math.floor(c.year + 1 - p.born)} yrs · pot. <PotGrade v={potOf(p, c.year + 1)} /></span>
          <ProjCell p={p} S={c.year + 1} />
        </button>))}
      </div>
      <SortTable cols={cols} rows={rows.slice(0, 60)} initial="cons" initialAsc={true} />
      {you && <MyBoard lg={lg} year={c.year} pool={c.pool} openPlayer={openPlayer} onChange={changed} />}
    </div>
  );
}

function Drafts({ lg, openPlayer, openTeam, onChange }: any) {
  const years = lg.history.filter((s: any) => s.draft?.length).map((s: any) => s.season);
  const [y, setY] = useState(years[years.length - 1] ?? null);
  const [pos, setPos] = useState('all');
  if (!years.length) return <><UpcomingClass lg={lg} openPlayer={openPlayer} onChange={onChange} /><div className="panel empty"><h2>Draft classes</h2><p>The first draft takes place after the {(lg.start ?? 1980) - 1}–{String(lg.start ?? 1980).slice(2)} season. Sim the season to the end.</p></div></>;
  const s = lg.history.find((h: any) => h.season === y) ?? lg.history[lg.history.length - 1];
  const rows = s.draft.filter((d: any) => lg.players[d.pid] && posOk(lg.players[d.pid], pos)).map((d: any) => {
    const p = lg.players[d.pid];
    const reg = p.career.filter((c: any) => !c.po);
    if ((lg.phase === 'regular' || lg.phase === 'playoffs') && p.cur.gp) reg.push(p.cur);
    const sum = (k: string) => reg.reduce((a: number, c: any) => a + c[k], 0);
    const gp = sum('gp');
    return {
      key: d.pid, d, p, gp, seasons: reg.length,
      ppg: gp ? sum('pts') / gp : NaN, rpg: gp ? (sum('orb') + sum('drb')) / gp : NaN, apg: gp ? sum('ast') / gp : NaN,
      peak: p.ovrHist.length ? shownFromRaw(Math.max(...p.ovrHist.map((o: any) => o[1]))) : ovrOf(p.z, p.id), now: ovrOf(p.z, p.id),
      awards: p.awards.filter((a: string) => !/(Champion|čempionas)/.test(a)).length, titles: p.awards.filter((a: string) => /(Champion|čempionas)/.test(a)).length,
    };
  });
  const yrs = lg.season - s.season - (lg.phase === 'regular' || lg.phase === 'playoffs' ? 1 : 0);   // seasons played since (complete)
  const re = yrs >= 3 ? redraft(lg, s.draft) : null;
  if (re) for (const r of rows) { r.re = re.get(r.d.pid); r.dd = r.d.pick - r.re; }
  const allRe = re ? s.draft.map((d: any) => ({ d, p: lg.players[d.pid], re: re.get(d.pid) })).filter((x: any) => x.p) : [];
  const bigSteal = allRe.filter((x: any) => x.re <= 10).sort((a: any, b: any) => (b.d.pick - b.re) - (a.d.pick - a.re))[0];
  const bigBust = allRe.filter((x: any) => x.d.pick <= 10).sort((a: any, b: any) => (b.re - b.d.pick) - (a.re - a.d.pick))[0];
  const cols = [
    { key: 'pick', label: 'No.', asc: true, get: (r: any) => r.d.pick },
    ...(re ? [{ key: 're', label: 'Redraft', title: 'Where he would go if the class were drafted again today – by what his career turned out to be (minutes and quality, season by season)', asc: true, get: (r: any) => r.re, fmt: (v: any, r: any) => <b>{v}<span className={`small-t ${r.dd > 0 ? 'pos' : r.dd < 0 ? 'neg' : 'dim'}`}> {r.dd > 0 ? '▲' + r.dd : r.dd < 0 ? '▼' + -r.dd : '='}</span></b> }] : []),
    { key: 'name', label: 'Player', left: true, asc: true, get: (r: any) => r.p.name, fmt: (v: any, r: any) => <><button className="link" onClick={() => openPlayer(r.p.id)}>{v}</button>{r.p.retired ? <span className="chip tiny">retired</span> : null}</> },
    { key: 'team', label: 'Drafted by', left: true, asc: true, get: (r: any) => lg.teams[r.d.tid]?.abbr, fmt: (v: any, r: any) => <><button className="link" onClick={() => openTeam(r.d.tid)}>{v}</button>{r.d.via && <span className="dim"> (via {lg.teams[r.d.via]?.abbr})</span>}</> },
    { key: 'now', label: 'Now', left: true, asc: true, get: (r: any) => (r.p.retired ? 'retired' : r.p.tid ? lg.teams[r.p.tid].abbr : 'FA') },
    { key: 'peak', label: 'Peak OVR', get: (r: any) => r.peak, fmt: (v: any) => <Ovr v={v} small /> },
    { key: 'ovr', label: 'OVR', get: (r: any) => r.now },
    { key: 'seasons', label: 'Seasons', get: (r: any) => r.seasons },
    { key: 'gp', label: 'GP', get: (r: any) => r.gp },
    { key: 'ppg', label: 'Pts', get: (r: any) => r.ppg, fmt: f1 },
    { key: 'rpg', label: 'Reb', get: (r: any) => r.rpg, fmt: f1 },
    { key: 'apg', label: 'Ast', get: (r: any) => r.apg, fmt: f1 },
    { key: 'aw', label: 'Awards', title: 'Awards (MVP, ROY, Finals MVP, …)', get: (r: any) => r.awards },
    { key: 'ti', label: 'Titles', get: (r: any) => r.titles },
  ];
  return (
    <>
    <UpcomingClass lg={lg} openPlayer={openPlayer} onChange={onChange} />
    <div className="panel">
      <div className="team-head">
        <select aria-label="Draft year" value={s.season} onChange={e => setY(+e.target.value)}>
          {years.slice().reverse().map((x: number) => <option key={x} value={x}>{x} draft</option>)}
        </select>
        <PosFilter value={pos} onChange={setPos} />
        <span className="dim">How each pick's career is going in this league. Click a column to sort – e.g. by peak OVR to see who was the steal of the draft.</span>
      </div>
      {re ? <p className="note"><b>Redraft</b> ({yrs} seasons on): {bigSteal ? <>biggest steal <button className="link" onClick={() => openPlayer(bigSteal.p.id)}>{bigSteal.p.name}</button> (No. {bigSteal.d.pick} → {bigSteal.re})</> : null}{bigBust ? <>{bigSteal ? ' · ' : ''}biggest miss <button className="link" onClick={() => openPlayer(bigBust.p.id)}>{bigBust.p.name}</button> (No. {bigBust.d.pick} → {bigBust.re})</> : null}. Sort by Redraft to see the class re-ordered.</p>
        : <p className="note">The redraft (the class re-ordered by how the careers turned out) appears after three seasons.</p>}
      <SortTable cols={cols} rows={rows} initial="pick" initialAsc={true} rowClass={(r: any) => (r.d.tid === lg.userTid ? 'mine' : '')} />
    </div>
    </>
  );
}

// ---------------------------------------------------------------- history
function AwardsExplorer({ lg, openPlayer }: any) {
  const withAw = lg.history.filter((h: any) => h.awards).map((h: any) => ({ season: h.season, a: h.awards, champ: h.champion }));
  if (lg.seasonAwards && !withAw.some((x: any) => x.season === lg.season)) withAw.push({ season: lg.season, a: lg.seasonAwards, live: true });
  const [y, setY] = useState<number | null>(null);
  if (!withAw.length) return <div className="panel"><h2>Awards</h2><p className="note">The first awards are handed out at the end of the first regular season.</p></div>;
  const h = withAw.find((x: any) => x.season === y) ?? withAw[withAw.length - 1];
  const a = h.a;
  const names: [string, string, string][] = [['mvp', 'MVP', '🏆'], ['fmvp', 'Finals MVP', '🏅'], ['dpoy', 'Defensive Player of the Year', '🛡️'], ['roy', 'Rookie of the Year', '🌟'], ['smoy', 'Sixth Man of the Year', '⚡'], ['mip', 'Most Improved Player', '📈']];
  const tidIn = (pid: string) => lg.players[pid]?.career.find((c: any) => c.s === h.season && !c.po)?.tid ?? lg.players[pid]?.tid;
  // all-time counts of the big ones
  const cnt: Record<string, Record<string, number>> = { mvp: {}, dpoy: {}, fmvp: {} };
  for (const x of withAw) for (const k of Object.keys(cnt)) { const pid = x.a?.[k]; if (pid) cnt[k][pid] = (cnt[k][pid] ?? 0) + 1; }
  const most = (k: string) => Object.entries(cnt[k]).filter(([, n]) => n >= 2).sort((p, q) => q[1] - p[1]).slice(0, 3);
  return (
    <div className="panel">
      <div className="team-head"><h2>Awards</h2></div>
      <div className="aw-seasons">{withAw.slice().reverse().map((x: any) => <button key={x.season} className={x.season === h.season ? 'on' : ''} onClick={() => setY(x.season)}>{seasonLabel(x.season)}{x.live ? ' ·now' : ''}</button>)}</div>
      <div className="awh-grid">
        {names.map(([k, n, ic]) => { const pid = a[k]; const p = pid && lg.players[pid]; const tid = pid && tidIn(pid); const [c1, c2] = tid && lg.teams[tid] ? colorsOf(tid, lg.teams[tid].abbr) : ['#3a4a5e', '#7a8aa0'];
          return <div key={k} className={`awh ${p ? '' : 'none'}`} style={{ '--c1': c1, '--c2': c2 } as any}>
            <span className="awh-k">{ic} {n}</span>
            {p ? <button className="awh-p" onClick={() => openPlayer(pid)}><PFace lg={lg} p={p} size={64} /><b>{p.name}</b><span className="small-t">{tid && lg.teams[tid] ? lg.teams[tid].name : ''}</span></button>
              : <span className="dim small-t">{k === 'fmvp' ? (h.live ? 'after the Finals' : '–') : `Not awarded${k === 'mip' ? ' (nothing to compare with)' : ''}`}</span>}
            {a.votes?.[k]?.length > 1 && <span className="awh-ru">{a.votes[k].slice(1, 3).map((x: any, i: number) => <span key={x.pid}>{i + 2}. <PL pid={x.pid} /></span>)}</span>}
          </div>; })}
      </div>
      {(most('mvp').length || most('dpoy').length || most('fmvp').length) ? <p className="note">Most in this league: {(['mvp', 'fmvp', 'dpoy'] as const).map(k => most(k).length ? <span key={k}> <b>{k.toUpperCase()}</b> {most(k).map(([pid, n], i) => <span key={pid}>{i ? ', ' : ''}<PL pid={pid} /> ×{n}</span>)} ·</span> : null)}</p> : null}
      <AwardTeams lg={lg} a={a} openPlayer={openPlayer} />
    </div>
  );
}

function HistoryView({ lg, openPlayer, openTeam, onSaved }: any) {
  const [tab, setTab] = useNavState<'main' | 'stand' | 'tstats' | 'fa' | 'hof' | 'gms' | 'edits'>('history.tab', 'main');
  const tabs = (
    <div className="seg hist-tabs" role="group" aria-label="History section">
      {([['main', 'Champions & records'], ['stand', 'Standings'], ['tstats', 'Team stats'], ['fa', 'Free agency'], ['asg', 'All-Star'], ['hof', 'Hall of Fame'], ['gms', 'GMs'], ['awards', 'Awards'], ['edits', 'Edit log'], ['news', 'League news']] as const).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
    </div>
  );
  if (tab === 'awards') return <div className="col">{tabs}<AwardsExplorer lg={lg} openPlayer={openPlayer} /></div>;
  if (tab === 'news') return <div className="col">{tabs}<div className="panel"><h2>League news</h2><News lg={lg} /></div></div>;
  if (tab === 'gms') return <div className="col">{tabs}<GmHistory lg={lg} openTeam={openTeam} /></div>;
  if (tab === 'asg') return <div className="col">{tabs}<AllStarHistory lg={lg} /></div>;
  if (tab === 'edits') return <div className="col">{tabs}<EditLog lg={lg} openPlayer={openPlayer} /></div>;
  if (tab === 'hof') return <div className="col">{tabs}<HallOfFameView lg={lg} openPlayer={openPlayer} onChange={onSaved} /></div>;
  if (tab !== 'main') return <div className="col">{tabs}{tab === 'stand' ? <StandingsHistory lg={lg} openTeam={openTeam} /> : tab === 'tstats' ? <TeamStatsExplorer lg={lg} openTeam={openTeam} /> : <FaMoves lg={lg} openPlayer={openPlayer} openTeam={openTeam} />}</div>;
  return <HistoryMain lg={lg} openPlayer={openPlayer} tabs={tabs} />;
}
function HistoryMain({ lg, openPlayer, tabs }: any) {
  const P = (pid: string) => pid ? <button className="link" onClick={() => openPlayer(pid)}>{lg.players[pid].name}</button> : '–';
  if (!lg.history.length) return <div className="col">{tabs}<div className="panel empty"><h2>History</h2><p>Once the first season ends, you'll see champions and awards here.</p></div><LeagueRecords lg={lg} openPlayer={openPlayer} /></div>;
  const titles: Record<string, number> = {};
  for (const s of lg.history) titles[s.champion] = (titles[s.champion] ?? 0) + 1;
  const mvps: Record<string, number> = {};
  for (const s of lg.history) if (s.mvp) mvps[s.mvp] = (mvps[s.mvp] ?? 0) + 1;
  const topMvp = Object.entries(mvps).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return (
    <div className="col">
    {tabs}
    <ChampionsWall lg={lg} openPlayer={openPlayer} />
    <LeagueRecords lg={lg} openPlayer={openPlayer} />
    <Retirements lg={lg} openPlayer={openPlayer} />
    <SeasonArchive lg={lg} openPlayer={openPlayer} />
    <div className="panel">
      <h2>Seasons</h2>
      <p className="note">Most titles: {Object.entries(titles).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t, n], i) => <span key={t}>{i ? ', ' : ''}<TL tid={t} abbr /> {n}</span>)}.{topMvp.length ? <> Most MVPs: {topMvp.map(([pid, n], i) => <span key={pid}>{i ? ', ' : ''}{P(pid)} {n}</span>)}.</> : null}</p>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Season</th><th className="l">Champion</th><th className="l">Finals MVP</th><th className="l">Best record</th><th className="l">MVP</th><th className="l">DPOY</th><th className="l">ROY</th><th className="l">6MOY</th><th className="l">MIP</th></tr></thead>
          <tbody>
            {lg.history.slice().reverse().map((s: any) => {
              const best = s.standings[0];
              return (
                <tr key={s.season}>
                  <td>{seasonLabel(s.season)}</td>
                  <td className="l"><b><TL tid={s.champion} abbr /></b> <span className="dim">vs <TL tid={s.runnerUp} abbr /></span></td>
                  <td className="l">{P(s.fmvp)}</td>
                  <td className="l"><TL tid={best.tid}>{best.abbr}</TL> {best.w}–{best.l}</td>
                  <td className="l">{P(s.mvp)}</td>
                  <td className="l">{P(s.awards?.dpoy)}</td>
                  <td className="l">{P(s.roy)}</td>
                  <td className="l">{P(s.awards?.smoy)}</td>
                  <td className="l">{P(s.awards?.mip)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
    </div>
  );
}

function Games({ lg, openPlayer }: any) {
  const games = lg.recent.slice().reverse();
  const [gid, setGid] = useState(games[0]?.id ?? null);
  if (!games.length) return <div className="panel empty"><h2>Games</h2><p>No games played this season yet.</p></div>;
  const g = games.find((x: any) => x.id === gid) ?? games[0];
  return (
    <div className="grid-games">
      <div className="panel">
        <h2>Latest</h2>
        <ul className="game-list">
          {games.slice(0, 60).map((x: any) => (
            <li key={x.id}><button className={x.id === g.id ? 'on' : ''} onClick={() => setGid(x.id)}>
              <span className="gl-row">
                <TLogo lg={lg} tid={x.away.tid} size={18} /><span className={x.away.pts > x.home.pts ? 'w' : 'dim'}>{lg.teams[x.away.tid]?.abbr}</span><span className={x.away.pts > x.home.pts ? 'w' : 'dim'}>{x.away.pts}</span>
                <TLogo lg={lg} tid={x.home.tid} size={18} /><span className={x.home.pts > x.away.pts ? 'w' : 'dim'}>{lg.teams[x.home.tid]?.abbr}</span><span className={x.home.pts > x.away.pts ? 'w' : 'dim'}>{x.home.pts}{x.ot ? ' OT' : ''}</span>
              </span>
              <span className="dim">{x.po ? 'PO' : `day ${x.day + 1}`}</span>
            </button></li>
          ))}
        </ul>
      </div>
      <div className="panel">
        <GameHero lg={lg} g={g} openPlayer={openPlayer} />
        {[g.away, g.home].map((b: any) => (
          <div key={b.tid} className="tbl-wrap">
            <table className="tbl box">
              <caption><TL tid={b.tid} /></caption>
              <thead><tr><th className="l">Player</th><th>Min</th><th>Pts</th><th>FG</th><th>3P</th><th>FT</th><th>Reb</th><th>Ast</th><th>Stl</th><th>Blk</th><th>TOV</th><th>PF</th><th>+/−</th></tr></thead>
              <tbody>
                {b.players.filter((x: any) => x.st.min > 0).sort((a: any, c: any) => (c.starter - a.starter) || c.st.min - a.st.min).map((x: any) => (
                  <tr key={x.pid} className={x.starter ? '' : 'bench'}>
                    <td className="l"><button className="link" onClick={() => openPlayer(x.pid)}>{x.name}</button></td>
                    <td>{Math.round(x.st.min)}</td><td><b>{x.st.pts}</b></td>
                    <td>{x.st.fgm}-{x.st.fga}</td><td>{x.st.tpm}-{x.st.tpa}</td><td>{x.st.ftm}-{x.st.fta}</td>
                    <td>{x.st.orb + x.st.drb}</td><td>{x.st.ast}</td><td>{x.st.stl}</td><td>{x.st.blk}</td><td>{x.st.tov}</td><td>{x.st.pf}</td>
                    <td className={x.st.pm >= 0 ? 'pos' : 'neg'}>{x.st.pm > 0 ? '+' : ''}{x.st.pm}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- boot
const histEl = document.getElementById('hist');
loadHistory(JSON.parse(histEl!.textContent!));
histEl!.remove();
createRoot(document.getElementById('app')!).render(<App />);

/** A player's mood as a small colored word (why on hover). */
function MoodTag({ p }: any) {
  const m = p.mood ?? 0.15, l = moodLabel(m);
  return <span className={`mood-tag ${m >= 0.45 ? 'pos' : m >= 0.05 ? '' : m >= -0.3 ? 'warn-t' : 'neg'}`} title={(p.moodWhy ?? []).join('; ') || l}>{l}</span>;
}

const sl2 = (s: number) => `${s - 1}–${String(s).slice(2)}`;
