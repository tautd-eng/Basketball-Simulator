// @ts-nocheck
// Playoff series previews: how the teams compare, who to watch, the season
// series and a prediction (series odds from team strength and home court).
import { injTime } from '../league/calendar';
import { useMemo, useState } from 'react';
import { posLabel, natural, slotsOf, SLOTS } from './positions';
import { K } from '../data';
import { projectedStarters } from '../engine/game';
import { teamIn } from '../league/league';
import { Rng } from '../rng';
import { hiddenGame } from './spoiler';
import { homeOfGame, seriesText, playoffFormat } from '../league/league';
import { shownOvr as ovrOf } from '../data';
import { teamRows } from './rankings';
import { TLogo, PFace } from './art';
import { PL, TL, Linkify } from './nav';
import { injName } from '../league/injuries';
import { posNum } from '../engine/game';
import { Skills } from './skills';

const HOME = 3;       // home court, points per 100 possessions
const SCALE = 9;      // logistic scale: 1 point of net rating ≈ 3% per game
const pGame = (diff: number) => 1 / (1 + Math.exp(-diff / SCALE));

/** Chance of every outcome from the current state: { hi wins in n: p, lo wins in n: p }. */
export function seriesOdds(s: any, powHi: number, powLo: number) {
  const need = Math.ceil(s.bestOf / 2);
  const out: Record<string, number> = {};
  const go = (hw: number, lw: number, pr: number) => {
    if (hw >= need) { out[`hi${hw + lw}`] = (out[`hi${hw + lw}`] ?? 0) + pr; return; }
    if (lw >= need) { out[`lo${hw + lw}`] = (out[`lo${hw + lw}`] ?? 0) + pr; return; }
    const g = hw + lw + 1;
    const p = pGame(powHi - powLo + (homeOfGame(s.bestOf, g) ? HOME : -HOME));
    go(hw + 1, lw, pr * p); go(hw, lw + 1, pr * (1 - p));
  };
  go(s.hw, s.lw, 1);
  const hi = Object.entries(out).filter(([k]) => k.startsWith('hi')).reduce((a, [, v]) => a + v, 0);
  const best = Object.entries(out).sort((a, b) => b[1] - a[1])[0];
  return { hi, lo: 1 - hi, out, best };
}

const roundName = (lg: any, s: any) => {
  const R = playoffFormat(lg.season, lg).bestOf.length;
  return s.conf === 'F' || s.round === R ? 'Finals' : s.round === R - 1 ? 'Conference finals' : s.round === R - 2 ? 'Conference semifinals' : 'First round';
};

function h2h(lg: any, a: string, b: string) {
  let wa = 0, wb = 0;
  for (const g of lg.schedule) {
    if (!g.done || !((g.home === a && g.away === b) || (g.home === b && g.away === a))) continue;
    const homeWon = g.hs > g.as;
    if ((g.home === a) === homeWon) wa++; else wb++;
  }
  return [wa, wb];
}

function TeamSide({ lg, tid, seed, row }: any) {
  const t = lg.teams[tid];
  const ps = t.roster.map((pid: string) => lg.players[pid]).sort((a: any, b: any) => ovrOf(b.z, b.id) - ovrOf(a.z, a.id));
  const stars = ps.filter((p: any) => !(p.injury > 0)).slice(0, 3);
  const hurt = ps.filter((p: any) => p.injury > 0 && ovrOf(p.z, p.id) >= 70);
  const per = (p: any, k: string) => (p.cur.gp ? (k === 'reb' ? (p.cur.orb + p.cur.drb) : p.cur[k]) / p.cur.gp : 0).toFixed(1);
  const rk = (k: string) => row?.[k + 'Rk'] ? <span className="dim"> ({row[k + 'Rk']})</span> : null;
  return (
    <div className="pv-side">
      <div className="pv-team"><TLogo lg={lg} tid={tid} size={34} /><div><span className="dim">({seed})</span> <b><TL tid={tid} /></b><br /><span className="dim">{t.w}–{t.l}</span></div></div>
      {row && <div className="pv-stats">
        <span>Power{rk('power')}</span><span>OVR {Math.round(row.ovr)}{rk('ovr')}</span>
        {row.ortg != null && <><span>ORtg {row.ortg.toFixed(1)}{rk('ortg')}</span><span>DRtg {row.drtg.toFixed(1)}{rk('drtg')}</span><span>Net {(row.net > 0 ? '+' : '') + row.net.toFixed(1)}{rk('net')}</span></>}
      </div>}
      <ul className="pv-players">{stars.map((p: any) => (
        <li key={p.id}><PFace lg={lg} p={p} size={24} /><span><PL pid={p.id} /> <span className="dim">{posLabel(p)} · OVR {ovrOf(p.z, p.id)}</span><br /><span className="dim small-t">{per(p, 'pts')} pts · {per(p, 'reb')} reb · {per(p, 'ast')} ast</span></span></li>
      ))}</ul>
      {hurt.length > 0 && <p className="pv-inj">Injured: {hurt.map((p: any, i: number) => <span key={p.id}>{i ? ', ' : ''}<PL pid={p.id} /> <span className="dim">({p.inj ? injName(p.inj.k) : 'injury'}, {injTime(lg, p)?.short ?? `~${p.injury} g`})</span></span>)}</p>}
    </div>
  );
}

/** Who will start: the team's set starters (a human team's choice), else those who started its last game, still healthy
 *  – the gaps filled by the players who started most this season, then the best. Sorted guard to center. */
export function startingFive(lg: any, tid: string): any[] {
  const t = lg.teams[tid];
  const ps = t.roster.map((pid: string) => lg.players[pid]).filter((p: any) => p && !(p.injury > 0));
  const set: string[] = (t.mgmt?.starters ?? []).filter(Boolean);
  let last: string[] = [];
  if (!set.length) {
    let best = -1;
    for (const p of ps) for (const g of p.gl ?? []) if (g[0] === lg.season && (g[3] + g[2] * 1000) > best) best = g[3] + g[2] * 1000;
    last = ps.filter((p: any) => (p.gl ?? []).some((g: any) => g[0] === lg.season && g[3] + g[2] * 1000 === best && g[23])).map((p: any) => p.id);
  }
  const pick = ps.filter((p: any) => (set.length ? set : last).includes(p.id));
  const rest = ps.filter((p: any) => !pick.includes(p)).sort((a: any, b: any) => ((b.cur.gp ? b.cur.gs / b.cur.gp : 0) - (a.cur.gp ? a.cur.gs / a.cur.gp : 0)) || ovrOf(b.z, b.id) - ovrOf(a.z, a.id));
  let five = [...pick, ...rest].slice(0, 5);
  // no game played yet: the five the game would put on the floor tonight (positions, the coach's five, the rules)
  if (!last.length) {
    try {
      const ids = projectedStarters(teamIn(lg, t, new Rng(1), null as any), lg.season, lg.phase === 'playoffs');
      const pf = ids.map(id => lg.players[id]).filter(Boolean);
      if (pf.length === 5) five = pf;
    } catch { /* keep the simple five */ }
  }
  return toSlots(lg, tid, five);
}
/** The five put on the floor PG, SG, SF, PF, C: each where he fits best (his natural spot, else the other spot his
 *  position covers, else the nearest) – the best arrangement of all five together. Each player gets .slot (1–5). */
export function toSlots(lg: any, tid: string, five: any[]): any[] {
  const set = lg.teams[tid]?.mgmt?.pos ?? {};
  // ties (two power forwards, one has to be the centre): the bigger man – size, shot blocking, the boards, staying
  // inside rather than shooting threes or running the offence – takes the bigger spot
  const bigOf = (p: any) => { const z = p.z; if (!z) return 0; return (p.ht - 82) / 2.5 + 0.5 * z[K.blk] + 0.25 * (z[K.orb] + z[K.drb]) - 0.6 * z[K.tpr] - 0.3 * z[K.ast]; };
  const big = new Map(five.map(p => [p, Math.max(-5, Math.min(5, bigOf(p)))]));
  const cost = (p: any, s: number) => {
    const tie = -0.04 * (s - 3) * (big.get(p) ?? 0);
    const n = set[p.id] ? Math.round(set[p.id]) : natural(p); if (n === s) return tie; if (!set[p.id] && slotsOf(p.pos).includes(s)) return 0.6 + tie; return Math.abs(n - s) * 1.2 + tie;
  };
  let best: number[] | null = null, bc = Infinity;
  const perm = (a: number[], k: number) => {
    if (k === a.length) { let c = 0; for (let i = 0; i < a.length; i++) c += cost(five[i], a[i]); if (c < bc - 1e-9) { bc = c; best = a.slice(); } return; }
    for (let i = k; i < a.length; i++) { [a[k], a[i]] = [a[i], a[k]]; perm(a, k + 1); [a[k], a[i]] = [a[i], a[k]]; }
  };
  perm([1, 2, 3, 4, 5].slice(0, five.length), 0);
  const out = five.map((p, i) => Object.assign(Object.create(p), { slot: best ? best[i] : i + 1 }));
  return out.sort((a, b) => a.slot - b.slot);
}

/** The two starting fives side by side, position by position – the matchups the series will be played on. */
function StartingFives({ lg, a, b }: any) {
  const A = startingFive(lg, a), B = startingFive(lg, b);
  const per = (p: any, k: string) => (p.cur.gp ? (k === 'reb' ? (p.cur.orb + p.cur.drb) : p.cur[k]) / p.cur.gp : 0).toFixed(1);
  const cell = (p: any, right: boolean) => p ? <div className={`sf-p ${right ? 'r' : ''}`}><PFace lg={lg} p={p} size={30} /><div className="sf-txt">
    <div className="sf-top">{right ? <><Skills p={p} season={lg.season} max={2} /><PL pid={p.id} /></> : <><PL pid={p.id} /><Skills p={p} season={lg.season} max={2} /></>}</div>
    <div className="sf-sub dim">{posLabel(p)} · {per(p, 'pts')} pts · {per(p, 'reb')} reb · {per(p, 'ast')} ast</div></div></div> : <div className="dim">–</div>;
  const sum = (xs: any[]) => xs.reduce((x, p) => x + ovrOf(p.z, p.id), 0) / Math.max(1, xs.length);
  return (
    <div className="pv-fives">
      <h4>Starting fives</h4>
      <div className="sf-grid">
        <div className="sf-h"><b>{lg.teams[a].abbr}</b> <span className="dim">avg OVR {sum(A).toFixed(0)}</span></div><div></div><div className="sf-h r"><span className="dim">avg OVR {sum(B).toFixed(0)}</span> <b>{lg.teams[b].abbr}</b></div>
        {[0, 1, 2, 3, 4].map(i => { const x = A[i], y = B[i]; const ox = x ? ovrOf(x.z, x.id) : 0, oy = y ? ovrOf(y.z, y.id) : 0; const d = ox - oy;
          return [cell(x, false), <div key={'m' + i} className="sf-m"><span className={d >= 3 ? 'good' : d <= -3 ? 'dim' : ''}>{ox || '–'}</span><span className="dim sf-slot">{SLOTS[i]}</span><span className={d <= -3 ? 'good' : d >= 3 ? 'dim' : ''}>{oy || '–'}</span></div>, cell(y, true)]; })}
      </div>
    </div>
  );
}

export function SeriesPreview({ lg, s, rows, openGame }: any) {
  const byTid = useMemo(() => Object.fromEntries((rows ?? teamRows(lg).rows).map((r: any) => [r.t.tid, r])), [rows, lg, lg.day]);
  if (!s.hi || !s.lo) return null;
  const rh = byTid[s.hi], rl = byTid[s.lo];
  const odds = seriesOdds(s, rh?.power ?? 0, rl?.power ?? 0);
  const [wa, wb] = h2h(lg, s.hi, s.lo);
  const ab = (t: string) => lg.teams[t].abbr;
  const [k, p] = odds.best;
  const fav = odds.hi >= 0.5 ? s.hi : s.lo;
  const started = s.hw + s.lw > 0;
  const story = seriesStory(lg, s, rh, rl, odds, wa, wb);
  return (
    <div className="pv">
      <div className="pv-head">
        <span className="eyebrow">{roundName(lg, s)}{s.conf !== 'F' ? ` · ${s.conf === 'E' ? 'East' : 'West'}` : ''} · best of {s.bestOf}</span>
        {started && <span className="chip tiny">{seriesText(lg, s)}</span>}
      </div>
      <div className="pv-grid">
        <TeamSide lg={lg} tid={s.hi} seed={s.hiSeed} row={rh} />
        <TeamSide lg={lg} tid={s.lo} seed={s.loSeed} row={rl} />
        <div className="pv-mid">
          <div className="pv-odds"><b>{Math.round(odds.hi * 100)}%</b><span className="dim">series odds</span><b>{Math.round(odds.lo * 100)}%</b></div>
          <div className="pv-bar"><span style={{ width: `${odds.hi * 100}%` }}></span></div>
          {!s.winner && <div className="dim">Most likely: <b>{ab(k.startsWith('hi') ? s.hi : s.lo)} in {k.slice(2)}</b> ({Math.round(p * 100)}%)</div>}
          <div className="dim">Season series: {wa + wb ? `${ab(s.hi)} ${wa}–${wb}` : 'did not meet'}</div>
          <div className="dim">Home court: {ab(s.hi)}</div>
        </div>
      </div>
      <StartingFives lg={lg} a={s.hi} b={s.lo} />
      <PlayoffH2H lg={lg} a={s.hi} b={s.lo} />
      <div className="pv-story">{story.map((t: string, i: number) => <p key={i}>{i === 0 ? <b><Linkify text={t} /></b> : <Linkify text={t} />}</p>)}</div>
      <SeriesGames lg={lg} s={s} openGame={openGame} />
    </div>
  );
}

/** Game by game: results so far in the series (tap for the box score). */
export function SeriesGames({ lg, s, openGame }: any) {
  const games = (s.games ?? []).map((id: number) => lg.recent.find((r: any) => r.id === id)).filter(Boolean).filter((r: any) => !hiddenGame(lg, r));   // online playoffs: not the games he has not seen
  if (!games.length) return null;
  const ab = (t: string) => lg.teams[t]?.abbr ?? t;
  let hw = 0, lw = 0;
  return (
    <div className="pv-games">
      <b className="dim">Series so far</b>
      <ol>{games.map((r: any, i: number) => {
        const homeWon = r.home.pts > r.away.pts;
        const win = homeWon ? r.home.tid : r.away.tid;
        if (win === s.hi) hw++; else lw++;
        const st = hw === lw ? `tied ${hw}–${lw}` : `${ab(hw > lw ? s.hi : s.lo)} ${Math.max(hw, lw)}–${Math.min(hw, lw)}`;
        return (
          <li key={r.id}>
            <span className="dim">G{i + 1}</span>{' '}
            {openGame ? <button className="link" onClick={() => openGame(r.id)}>{ab(r.away.tid)} {r.away.pts} @ {ab(r.home.tid)} {r.home.pts}{r.ot ? ` (${r.ot > 1 ? r.ot + 'OT' : 'OT'})` : ''}</button> : <span>{ab(r.away.tid)} {r.away.pts} @ {ab(r.home.tid)} {r.home.pts}</span>}
            {' '}<span className="dim">· {ab(win)} win · {st}</span>
          </li>
        );
      })}</ol>
    </div>
  );
}

/** A series in a dialog: preview, odds and every game so far. */
export function SeriesDialog({ lg, s, close, openGame, actions }: any) {
  return (
    <div className="overlay center" onClick={close}>
      <div className="dialog pv-dialog" role="dialog" aria-label="Series" onClick={e => e.stopPropagation()}>
        {actions}
        <SeriesPreview lg={lg} s={s} openGame={openGame ? (id: number) => { close(); openGame(id); } : undefined} />
        <div className="dialog-actions"><button className="ghost" onClick={close}>Close</button></div>
      </div>
    </div>
  );
}

const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const short = (n: string) => n.split(' ').slice(1).join(' ') || n;

/** Last n regular-season results of a team: wins, games. */
function form(lg: any, tid: string, n = 10) {
  const gs = lg.schedule.filter((g: any) => g.done && (g.home === tid || g.away === tid)).sort((a: any, b: any) => b.day - a.day).slice(0, n);
  const w = gs.filter((g: any) => (g.home === tid) === (g.hs > g.as)).length;
  return { w, g: gs.length };
}

/** A written preview: the headline, how the teams match up, the star duel, form, injuries and a pick. */
function seriesStory(lg: any, s: any, rh: any, rl: any, odds: any, wa: number, wb: number): string[] {
  const T = (tid: string) => lg.teams[tid];
  const nm = (tid: string) => T(tid).name, ab = (tid: string) => T(tid).abbr;
  const n = Object.values(lg.teams).filter((t: any) => t.active).length;
  const out: string[] = [];
  const fav = odds.hi >= 0.5 ? s.hi : s.lo, dog = fav === s.hi ? s.lo : s.hi;
  const pf = Math.max(odds.hi, odds.lo);
  const [k] = odds.best;
  const pickT = k.startsWith('hi') ? s.hi : s.lo, pickN = k.slice(2);
  // headline
  if (s.winner) {
    const lo = s.winner === s.hi ? s.lo : s.hi;
    const upset = (s.winner === s.lo && s.loSeed > s.hiSeed);
    out.push(`${nm(s.winner)} beat ${nm(lo)} ${Math.max(s.hw, s.lw)}–${Math.min(s.hw, s.lw)}${upset ? ' – an upset' : ''}.`);
  } else if (s.hw + s.lw > 0) {
    const lead = s.hw === s.lw ? null : s.hw > s.lw ? s.hi : s.lo;
    const need = Math.ceil(s.bestOf / 2);
    out.push(lead ? `${nm(lead)} lead ${Math.max(s.hw, s.lw)}–${Math.min(s.hw, s.lw)}${Math.max(s.hw, s.lw) === need - 1 ? ` – one win from the next round` : ''}.` : `All square at ${s.hw}–${s.lw}.`);
  } else if (pf < 0.58) out.push(`A coin flip: ${nm(s.hi)} and ${nm(s.lo)} are as close as it gets on paper.`);
  else if (pf < 0.75) out.push(`${nm(fav)} are favoured, but ${nm(dog)} have the tools to make it a long series.`);
  else out.push(`${nm(fav)} are clear favourites against ${nm(dog)}.`);
  out.push('¶');
  // how they match up: offence against defence
  if (rh && rl && rh.ortg != null) {
    const desc = (r: any, tid: string) => {
      const bits: string[] = [];
      if (r.ortgRk <= 3) bits.push(`the league's ${r.ortgRk === 1 ? 'best' : ord(r.ortgRk)} offence`);
      if (r.drtgRk <= 3) bits.push(`the ${r.drtgRk === 1 ? 'best' : ord(r.drtgRk) + '-best'} defence`);
      if (r.ortgRk > n - 3) bits.push('a struggling offence');
      if (r.drtgRk > n - 3) bits.push('a leaky defence');
      return bits.length ? `${ab(tid)} bring ${bits.join(' and ')}` : null;
    };
    const dh = desc(rh, s.hi), dl = desc(rl, s.lo);
    const m: string[] = [dh, dl].filter(Boolean) as string[];
    if (m.length) out.push(m.join('; ') + '.');
    // the key clash: the better offence against the other side's defence
    const [o, d] = rh.ortgRk <= rl.ortgRk ? [rh, rl] : [rl, rh];
    const oT = o === rh ? s.hi : s.lo, dT = o === rh ? s.lo : s.hi;
    const dd = d.drtgRk;
    out.push(dd <= 8 ? `The key clash: ${ab(oT)}'s ${ord(o.ortgRk)}-ranked attack (${o.ortg.toFixed(1)}) against a ${ab(dT)} defence ranked ${ord(dd)} (${d.drtg.toFixed(1)}).`
      : `${ab(oT)} should score: their ${ord(o.ortgRk)}-ranked attack meets a ${ab(dT)} defence that is only ${ord(dd)} in the league.`);
  }
  out.push('¶');
  // stars
  const top = (tid: string) => T(tid).roster.map((pid: string) => lg.players[pid]).filter((p: any) => !(p.injury > 0)).sort((a: any, b: any) => ovrOf(b.z, b.id) - ovrOf(a.z, a.id));
  const th = top(s.hi), tl = top(s.lo);
  const per = (p: any) => { const c = p.cur; if (!c.gp) return ''; const pts = c.pts / c.gp, reb = (c.orb + c.drb) / c.gp, ast = c.ast / c.gp; const parts = [`${pts.toFixed(1)} pts`]; if (reb >= 8) parts.push(`${reb.toFixed(1)} reb`); if (ast >= 6) parts.push(`${ast.toFixed(1)} ast`); return ` (${parts.join(', ')})`; };
  if (th[0] && tl[0]) {
    out.push(`The marquee duel: ${th[0].name}${per(th[0])} against ${tl[0].name}${per(tl[0])}.`);
    const stars = (xs: any[]) => xs.filter(p => ovrOf(p.z, p.id) >= 88).length;
    const sh = stars(th), sl2 = stars(tl);
    if (sh >= 2 && sl2 <= 1) out.push(`${ab(s.hi)} have more star power – ${th.slice(0, sh).map(p => short(p.name)).join(', ')} can each take over a game.`);
    else if (sl2 >= 2 && sh <= 1) out.push(`${ab(s.lo)} have more star power – ${tl.slice(0, sl2).map(p => short(p.name)).join(', ')} can each take over a game.`);
    const depth = (xs: any[]) => xs.slice(5, 9).reduce((a, p) => a + ovrOf(p.z, p.id), 0) / Math.max(1, Math.min(4, xs.length - 5));
    const dH = depth(th), dL = depth(tl);
    if (Math.abs(dH - dL) >= 3) out.push(`The bench favours ${ab(dH > dL ? s.hi : s.lo)}, who can keep the pressure on when the starters rest.`);
  }
  // form and the regular season meetings
  const fh = form(lg, s.hi), fl = form(lg, s.lo);
  if (fh.g >= 8 && fl.g >= 8) {
    const hot = (f: any) => f.w >= 7 ? 'hot' : f.w <= 3 ? 'cold' : null;
    const bits = [[s.hi, fh], [s.lo, fl]].filter(([, f]: any) => hot(f)).map(([t, f]: any) => `${ab(t)} come in ${hot(f)} (${f.w}–${f.g - f.w} in their last ${f.g})`);
    if (bits.length) out.push(bits.join(', ') + '.');
  }
  if (wa + wb > 0) out.push(wa === wb ? `They split the season series ${wa}–${wb}.` : `${ab(wa > wb ? s.hi : s.lo)} won the season series ${Math.max(wa, wb)}–${Math.min(wa, wb)}${Math.min(wa, wb) === 0 && Math.max(wa, wb) >= 2 ? ' without a loss' : ''}.`);
  // injuries
  const hurt = (tid: string) => T(tid).roster.map((pid: string) => lg.players[pid]).filter((p: any) => p.injury > 0 && ovrOf(p.z, p.id) >= 52).sort((a: any, b: any) => ovrOf(b.z, b.id) - ovrOf(a.z, a.id));
  for (const tid of [s.hi, s.lo]) {
    const h = hurt(tid);
    const left = s.bestOf - s.hw - s.lw;
    if (h.length) out.push(`${ab(tid)} are without ${h.slice(0, 2).map((p: any) => `${p.name} (~${p.injury} g${p.injury >= left ? ', likely out for the series' : ''})`).join(' and ')}.`);
  }
  // home court and the pick
  if (!s.winner) {
    out.push('¶');
    out.push(`${ab(s.hi)} have home court: a deciding Game ${s.bestOf} would be played in their building.`);
    out.push(`Prediction: ${ab(pickT)} in ${pickN}.`);
  }
  // sentences → paragraphs (the first is the headline)
  const paras: string[] = [];
  let cur: string[] = [];
  for (const x of out) { if (x === '¶') { if (cur.length) paras.push(cur.join(' ')); cur = []; } else cur.push(x); }
  if (cur.length) paras.push(cur.join(' '));
  return paras;
}

/** Previews for the round being played (and the next one once it is set). */
export function PlayoffPreviews({ lg, openGame }: any) {
  const rows = useMemo(() => teamRows(lg).rows, [lg, lg.day, lg.phase]);
  const [i, setI] = useState(0);
  const live = lg.series.filter((s: any) => s.hi && s.lo);
  if (!live.length) return null;
  const open = live.filter((s: any) => !s.winner);
  const round = open.length ? Math.min(...open.map((s: any) => s.round)) : Math.max(...live.map((s: any) => s.round));
  const list = live.filter((s: any) => s.round === round);
  const cur = list[Math.min(i, list.length - 1)];
  return (
    <div className="panel">
      <div className="team-head">
        <h2>Series previews</h2>
        <span className="dim">{roundName(lg, list[0])}</span>
      </div>
      <div className="seg pv-tabs" role="group" aria-label="Series">
        {list.map((s: any, k: number) => <button key={k} className={cur === s ? 'on' : ''} onClick={() => setI(k)}>{lg.teams[s.hi].abbr}–{lg.teams[s.lo].abbr}{s.winner ? ' ✓' : ''}</button>)}
      </div>
      {cur && <SeriesPreview lg={lg} s={cur} rows={rows} openGame={openGame} />}
    </div>
  );
}


// ------------------------------------------------------------------ playoff head-to-head
type PoRow = { y: number; rl: number; w: string; l: string; ww: number; lw: number; fin?: [number, number, number?]; end?: string };
const RL_NAME = ['Finals', 'Conference finals', 'Conference semifinals', 'First round'];
const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Every playoff series between two franchises in this league (its own seasons only). */
export function playoffMeetings(lg: any, a: string, b: string): PoRow[] {
  const pair = (x: string, y: string) => (x === a && y === b) || (x === b && y === a);
  const out: PoRow[] = [];
  for (const h of lg.history ?? []) {
    const ss = h.bracket?.series ?? []; const R = Math.max(0, ...ss.map((x: any) => x.round));
    for (const x of ss) if (x.winner && pair(x.hi, x.lo)) {
      const hiW = x.winner === x.hi;
      out.push({ y: h.season, rl: x.conf === 'F' ? 0 : Math.min(3, R - x.round), w: x.winner, l: hiW ? x.lo : x.hi, ww: hiW ? x.hw : x.lw, lw: hiW ? x.lw : x.hw, fin: x.fin, end: x.end });
    }
  }
  return out.sort((p, q) => p.y - q.y || q.rl - p.rl);
}

/** The all-time playoff record of the two teams and how their last series ended. */
export function PlayoffH2H({ lg, a, b }: any) {
  const [open, setOpen] = useState(false);
  const ms = useMemo(() => playoffMeetings(lg, a, b), [lg, a, b, lg.history?.length]);
  const ab = (t: string) => lg.teams[t]?.abbr ?? t;
  if (!ms.length) return <div className="pv-h2h dim">Playoff history: <b>{ab(a)}</b> and <b>{ab(b)}</b> have not met in the playoffs in this league yet.</div>;
  const sa = ms.filter(m => m.w === a).length, sb = ms.length - sa;
  const ga = ms.reduce((s, m) => s + (m.w === a ? m.ww : m.lw), 0), gb = ms.reduce((s, m) => s + (m.w === b ? m.ww : m.lw), 0);
  const last = ms[ms.length - 1];
  const yr = (y: number) => `${y - 1}–${String(y % 100).padStart(2, '0')}`;
  const games = last.ww + last.lw;
  const date = last.end ? (() => { const [m, d] = last.end!.split('/').map(Number); return `${MON3[m - 1]} ${d}, ${last.y}`; })() : null;
  const how = last.ww - last.lw === last.ww ? 'a sweep' : last.lw === last.ww - 1 && games >= 5 ? `the full ${games}` : `${games} games`;
  const lead = sa === sb ? `Tied ${sa}–${sb}` : `${ab(sa > sb ? a : b)} lead ${Math.max(sa, sb)}–${Math.min(sa, sb)}`;
  return (
    <div className="pv-h2h">
      <div><b>Playoff history:</b> {lead} in {ms.length} series <span className="dim">(games {ab(a)} {ga}–{gb})</span></div>
      <div className="dim">Last meeting: {yr(last.y)} {RL_NAME[last.rl]} – <b><TL tid={last.w} /></b> won {last.ww}–{last.lw}{last.ww + last.lw > 1 ? ` (${how})` : ''}{last.fin ? `, clinching Game ${games} ${last.fin[0]}–${last.fin[1]}${last.fin[2] ? (last.fin[2] > 1 ? ` (${last.fin[2]}OT)` : ' (OT)') : ''}` : ''}{date ? ` on ${date}` : ''}.</div>
      {ms.length > 1 && <button className="link small-t" onClick={() => setOpen(o => !o)}>{open ? 'Hide' : 'All'} {ms.length} series {open ? '▴' : '▾'}</button>}
      {open && <ul className="pv-h2h-list">{[...ms].reverse().map((m, i) => (
        <li key={i}><span className="dim">{yr(m.y)}</span> {RL_NAME[m.rl]}: <b>{ab(m.w)}</b> {m.ww}–{m.lw}{m.fin ? <span className="dim"> · last game {m.fin[0]}–{m.fin[1]}</span> : null}</li>
      ))}</ul>}
    </div>
  );
}

// ------------------------------------------------------------------ play-in previews
const PI_STAKES: Record<string, string> = { '7': 'Winner is the 7th seed · loser gets one more chance', '9': 'Loser is out · winner plays for the 8th seed', '8': 'Winner is the 8th seed · loser is out' };
/** The play-in games: one game each – the teams, the stakes, the odds (home court), the season series and the fives. */
export function PlayInPreviews({ lg }: any) {
  const rows = useMemo(() => teamRows(lg).rows, [lg, lg.day, lg.phase]);
  const gs = (lg.playIn ?? []).filter((g: any) => g.a && g.b);
  const [i, setI] = useState(0);
  if (!gs.length || !gs.some((g: any) => !g.winner)) return null;
  const g = gs[Math.min(i, gs.length - 1)];
  const by = Object.fromEntries(rows.map((r: any) => [r.t.tid, r]));
  const ra = by[g.a], rb = by[g.b];
  const p = pGame((ra?.power ?? 0) - (rb?.power ?? 0) + HOME);
  const [wa, wb] = h2h(lg, g.a, g.b);
  const kind = g.label.slice(1);
  return (
    <div className="panel">
      <div className="team-head"><h2>Play-in previews</h2><span className="dim">one game decides it</span></div>
      <div className="seg pv-tabs" role="group" aria-label="Play-in game">
        {gs.map((x: any, k: number) => <button key={k} className={g === x ? 'on' : ''} onClick={() => setI(k)}>{lg.teams[x.a].abbr}–{lg.teams[x.b].abbr}{x.winner ? ' ✓' : ''}</button>)}
      </div>
      <div className="pv">
        <div className="pv-head"><span className="eyebrow">{g.conf ?? (g.label[0] === 'E' ? 'East' : 'West')} play-in · {g.txt}</span>{g.winner && <span className="chip tiny">{lg.teams[g.winner].abbr} won</span>}</div>
        <p className="pi-stakes">{PI_STAKES[kind] ?? ''}</p>
        <div className="pv-grid">
          <TeamSide lg={lg} tid={g.a} seed={standingSeed(lg, g.a)} row={ra} />
          <TeamSide lg={lg} tid={g.b} seed={standingSeed(lg, g.b)} row={rb} />
          <div className="pv-mid">
            <div className="pv-odds"><b>{Math.round(p * 100)}%</b><span className="dim">win chance</span><b>{Math.round((1 - p) * 100)}%</b></div>
            <div className="pv-bar"><span style={{ width: `${p * 100}%` }}></span></div>
            <div className="dim">Season series: {wa + wb ? `${lg.teams[g.a].abbr} ${wa}–${wb}` : 'did not meet'}</div>
            <div className="dim">Home court: {lg.teams[g.a].abbr}</div>
          </div>
        </div>
        <StartingFives lg={lg} a={g.a} b={g.b} />
      </div>
    </div>
  );
}
function standingSeed(lg: any, tid: string) {
  const t = lg.teams[tid];
  const conf = Object.values(lg.teams).filter((x: any) => x.active && x.conf === t.conf).sort((a: any, b: any) => (b.w / Math.max(1, b.w + b.l)) - (a.w / Math.max(1, a.w + a.l)));
  return conf.findIndex((x: any) => x.tid === tid) + 1;
}
