// @ts-nocheck
// Player card: ratings, progression year by year, and sortable career statistics.
import { Skills } from './skills';
import { ProjectionBox } from './projection';
import { injTime, dayLabel } from '../league/calendar';
import { personaTags, moodLabel } from '../league/morale';
import { playerTacImpact } from '../league/tacfit';
import { ProfileTags } from './profile';
import { athRating, athPhase, staRating, staCap, capNow } from '../athletic';
import { htStr, htCol, htDiff } from './units';
import { posLabel, natural } from './positions';
import { Linkify, TL } from './nav';
import { run } from '../league/commands';
import { showDollars, dollarsOf, money } from './money';
import { ATTR_ORDER, grouped } from './grades';
import { Component, useEffect, useMemo, useState } from 'react';
import { fatigueAt, nextCal, fatigueLabel } from '../league/fatigue';
import { injName } from '../league/injuries';
import { todayIndex } from '../league/league';
import { RATING_LABELS, ratingOf, shownOvr as ovrOf, shownFromRaw, histShown, shownFromBpm, perD, rimD, postD, attrOf } from '../data';
import { ageIn } from '../players';
import { SortTable, f1, f0, pctf, div } from './sorttable';
import { traits, TRAIT_LABELS, reasons, extensionNeed, extensionChance, preferredYears, EXT } from '../league/prefs';
import { extendable, userExtend, talksLeft } from '../league/extensions';
import { OptPick } from './optpick';
import { optAllowed, optMult } from '../league/contracts';
import { deadlineDay } from '../ai/trades';
import { maxSalary } from '../ai/value';
import { seasonInfo } from '../data';
import { describeLog, recallStash } from '../league/offseason';
import { PFace, SKINS, HAIR_STYLES, FACIAL_STYLES, faceOf, Logo, colorsOf } from './art';
import { RoleCard } from './roles';
import { ExactPct } from './offseason';
import { EditButton, EditedChip } from './editplayer';
import { SeasonShotChart } from './shotchart';

/** Small editor for the generated portrait (saved with the league). */
function FaceEditor({ p, season, onChange }: any) {
  const f = faceOf(p, season);
  const set = (k: string, v: any) => { p.face = { ...(p.face ?? {}), [k]: v }; onChange(); };
  return (
    <div className="face-edit">
      <div><span className="dim">Skin tone</span> {SKINS.map((c, i) => <button key={c} className={`sw ${SKINS.indexOf(f.skin) === i ? 'on' : ''}`} style={{ background: c }} aria-label={`Tone ${i + 1}`} onClick={() => set('skin', i)} />)}</div>
      <label><span className="dim">Hair</span> <select value={f.hair} onChange={e => set('hair', e.target.value)}>{HAIR_STYLES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <label><span className="dim">Facial hair</span> <select value={f.facial} onChange={e => set('facial', e.target.value)}>{FACIAL_STYLES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <label><input type="checkbox" checked={!!f.band} onChange={e => set('band', e.target.checked)} /> Headband</label>
      <button className="small" onClick={() => { p.face = { seed: Math.floor(Math.random() * 1e6) }; onChange(); }}>Random</button>
      <button className="small ghost" onClick={() => { delete p.face; onChange(); }}>Original</button>
      <span className="dim note">Faces are generated, not real – you can adjust them here.</span>
    </div>
  );
}

const gmsc = (l: any) => l.pts + 0.4 * l.fgm - 0.7 * l.fga - 0.4 * (l.fta - l.ftm) + 0.7 * l.orb + 0.3 * l.drb + l.stl + 0.7 * l.ast + 0.7 * l.blk - 0.4 * l.pf - l.tov;
const isChamp = (k: string) => k === 'Champion' || /čemp|cemp/i.test(k);
const AWARD_NAMES: Record<string, string> = {
  čempionas: 'Champion', Champion: 'Champion', 'Finalo MVP': 'Finals MVP', '6-as žaidėjas': 'Sixth Man of the Year', '6MOY': 'Sixth Man of the Year',
  MVP: 'MVP', 'Finals MVP': 'Finals MVP', DPOY: 'Defensive Player of the Year', ROY: 'Rookie of the Year', MIP: 'Most Improved Player',
  'All-League 1': 'All-League 1st Team', 'All-League 2': 'All-League 2nd Team', 'All-League 3': 'All-League 3rd Team',
  'All-Defensive 1': 'All-Defensive 1st Team', 'All-Defensive 2': 'All-Defensive 2nd Team', 'All-Rookie 1': 'All-Rookie 1st Team', 'All-Rookie 2': 'All-Rookie 2nd Team',
};
const AWARD_SHORT: Record<string, string> = { 'Sixth Man of the Year': '6MOY', 'Defensive Player of the Year': 'DPOY', 'Rookie of the Year': 'ROY', 'Most Improved Player': 'MIP' };
/** award names, including older saves written in Lithuanian */
export function awardLabel(k: string) {
  if (AWARD_NAMES[k]) return AWARD_NAMES[k];
  const s = k.toLowerCase();
  const n = /\b(1|i|pirm)/.test(s) ? 1 : /\b(2|ii|antr)/.test(s) ? 2 : /\b(3|iii|treč|trec)/.test(s) ? 3 : 0;
  const ord = ['', '1st', '2nd', '3rd'][n];
  if (/čemp|cemp|champ/.test(s)) return 'Champion';
  if (/final/.test(s)) return 'Finals MVP';
  if (/naujok|rookie/.test(s)) return n ? `All-Rookie ${ord} Team` : 'Rookie of the Year';
  if (/gyn|def/.test(s)) return n ? `All-Defensive ${ord} Team` : 'Defensive Player of the Year';
  if (/6|šešt|sest|sixth/.test(s)) return 'Sixth Man of the Year';
  if (/pažang|pazang|paženg|pazeng|improv|mip/.test(s)) return 'Most Improved Player';
  if (/simbol|lygos|league|nba|visų|visu/.test(s) && n) return `All-League ${ord} Team`;
  if (/naudingiaus|mvp/.test(s)) return 'MVP';
  return k;
}
const AWARD_ORDER = ['Champion', 'MVP', 'Finals MVP', 'Defensive Player of the Year', 'Rookie of the Year', 'Sixth Man of the Year', 'Most Improved Player', 'All-League 1st Team', 'All-League 2nd Team', 'All-League 3rd Team', 'All-Defensive 1st Team', 'All-Defensive 2nd Team', 'All-Rookie 1st Team', 'All-Rookie 2nd Team'];
/** Awards grouped with a count; hover or tap a chip for the seasons. */
export function AwardChips({ p }: any) {
  const [open, setOpen] = useState<string | null>(null);
  const groups: Record<string, number[]> = {};
  for (const a of p.awards ?? []) { const m = /^(\d{4}) (.*)$/.exec(a); if (m) (groups[awardLabel(m[2])] ??= []).push(+m[1]); }
  const keys = Object.keys(groups).sort((a, b) => ((AWARD_ORDER.indexOf(a) + 1 || 99) - (AWARD_ORDER.indexOf(b) + 1 || 99)) || a.localeCompare(b));
  if (!keys.length) return null;
  const yrs = (k: string) => [...new Set(groups[k])].sort((a, b) => a - b).map(sl).join(', ');
  return (
    <div className="awards">
      <div className="award-chips">{keys.map(k => (
        <button key={k} type="button" className={`chip award ${k === 'Champion' ? 'gold' : ''} ${open === k ? 'on' : ''}`} title={`${k}: ${yrs(k)}`} aria-expanded={open === k} onClick={() => setOpen(open === k ? null : k)}>
          {k === 'Champion' ? '🏆 ' : ''}{AWARD_SHORT[k] ?? k}{groups[k].length > 1 ? <b> ×{groups[k].length}</b> : null}
        </button>
      ))}</div>
      {open && <p className="award-years"><b>{open}</b> ({groups[open].length}×): {yrs(open)}</p>}
    </div>
  );
}
const sl = (s: number) => `${s - 1}–${String(s).slice(2)}`;
/** Career story: draft, teams, trades, signings, awards, serious injuries. */
/** One part of the card failing shows a note (with the error, to report) instead of a blank panel. */
class Safe extends Component<any, { err: string | null }> {
  state = { err: null as string | null };
  static getDerivedStateFromError(e: any) { return { err: String(e?.message ?? e) }; }
  render() { return this.state.err ? <p className="hint neg">This part could not be shown ({this.state.err}). Please report it.</p> : this.props.children; }
}

function HistoryTab({ lg, p, openTeam }: any) {
  const ev: { s: number; o: number; t: any; k: string }[] = []; // o: order within the season (-1 summer before, game day, 999 after)
  const T = (tid: string) => lg.teams[tid]?.name ?? tid;
  const hasDraftTx = (p.tx ?? []).some((x: any) => typeof x?.t === 'string' && (x.t.startsWith('Drafted') || x.t.startsWith('Išrinktas') || x.t.startsWith('Fantasy')));
  if (p.draft && !hasDraftTx) ev.push({ s: p.draft.year, o: 999, k: 'draft', t: `Drafted in ${p.draft.year}: No. ${p.draft.pick} (round ${p.draft.round}), ${T(p.draft.tid)}` });
  const first = p.career.find((c: any) => !c.po);
  if (lg.start && p.entered <= lg.start && first) ev.push({ s: lg.start, o: -5, k: 'start', t: `At the league's start – ${T(first.tid)}` });
  for (const x of p.tx ?? []) if (x && typeof x.t === 'string') ev.push({ s: x.s, o: x.d ?? 500, k: 'tx', t: <Linkify text={x.t} /> });
  // free-agency lines not yet copied into the history
  if (lg.fa) for (const x of (lg.fa.log ?? []).slice(lg.fa.flushed ?? 0)) if (x.pid === p.id) { let t = ''; try { t = describeLog(lg, x); } catch { continue; } ev.push({ s: lg.season, o: lg.phase === 'freeagency' ? -1 : 500, k: 'tx', t: <Linkify text={t} /> }); }
  for (const r of lg.trades ?? []) {
    const inA = (r.aGets ?? []).some((x: any) => x.pid === p.id), inB = (r.bGets ?? []).some((x: any) => x.pid === p.id);
    if (!inA && !inB) continue;
    const to = inA ? r.a : r.b, from = inA ? r.b : r.a;
    // what came back: players, picks, pick-swap rights (older code read every non-player as a pick and crashed on a swap right)
    const back = (inA ? r.bGets : r.aGets).map((x: any) => x.pid ? lg.players[x.pid]?.name : x.pick ? `${x.pick.season} ${x.pick.round === 1 ? '1st' : '2nd'}-round pick` : x.right ? `${x.right.season} pick swap` : '').filter(Boolean).join(', ');
    ev.push({ s: r.s, o: r.phase === 'regular' ? r.day : -1, k: 'trade', t: <>Traded: <button className="link" onClick={() => openTeam(from)}>{T(from)}</button> → <button className="link" onClick={() => openTeam(to)}>{T(to)}</button>{back ? <span className="dim"> (for {back})</span> : null}{r.phase === 'freeagency' || r.phase === 'offseason' ? <span className="dim"> · offseason</span> : r.phase === 'draft' ? <span className="dim"> · during the draft</span> : null}</> });
  }
  for (const a of p.awards ?? []) { const m = /^(\d{4}) (.*)$/.exec(a); if (m) ev.push({ s: +m[1], o: 900, k: 'award', t: isChamp(m[2]) ? '🏆 Champion' : `Award: ${awardLabel(m[2])}` }); }
  for (const h of p.injHist ?? []) if (h.g >= 10) ev.push({ s: h.s, o: 600, k: 'inj', t: `Injury: ${injName(h.k)}, missed ~${h.g} games${h.lasting ? ' (lasting effect)' : ''}` });
  ev.sort((a, b) => b.s - a.s || b.o - a.o); // newest first
  const [all, setAll] = useState(false);
  const shown = all ? ev : ev.slice(0, 15);
  // teams (stints) from the career lines
  const stints: { tid: string; a: number; b: number }[] = [];
  for (const c of p.career.filter((c: any) => !c.po && c.tid)) {
    const last = stints[stints.length - 1];
    if (last && last.tid === c.tid && c.s <= last.b + 1) last.b = c.s; else stints.push({ tid: c.tid, a: c.s, b: c.s });
  }
  if (p.tid && (p.cur.gp || !stints.length || stints[stints.length - 1].tid !== p.tid)) {
    const last = stints[stints.length - 1];
    if (last && last.tid === p.tid) last.b = lg.season; else stints.push({ tid: p.tid, a: lg.season, b: lg.season });
  }
  // awards summary
  const groups: Record<string, number[]> = {};
  for (const a of p.awards) { const m = /^(\d{4}) (.*)$/.exec(a); if (m) (groups[awardLabel(m[2])] ??= []).push(+m[1]); }
  const order = ['Champion', 'MVP', 'Finals MVP', 'DPOY', 'ROY', '6MOY', 'MIP', 'All-League 1', 'All-League 2', 'All-League 3', 'All-Defensive 1', 'All-Defensive 2', 'All-Rookie 1', 'All-Rookie 2'];
  const keys = Object.keys(groups).sort((a, b) => ((order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99)) || a.localeCompare(b));
  return (
    <>
      <div className="kv">
        <div><span className="dim">Draft</span> {p.draft ? `${p.draft.year}, No. ${p.draft.pick} (round ${p.draft.round}), ${T(p.draft.tid)}` : 'undrafted'}</div>
        <div><span className="dim">In the league since</span> {sl(p.entered)}{p.retired ? ` · retired in ${p.retired}` : ''}</div>
        <div><span className="dim">Teams</span> {stints.length ? stints.map((st, i) => <span key={i}>{i ? ' → ' : ''}<button className="link" onClick={() => openTeam(st.tid)}>{lg.teams[st.tid]?.abbr ?? st.tid}</button> <span className="dim">({st.a === st.b ? sl(st.a) : `${st.a - 1}–${String(st.b).slice(2)}`})</span></span>) : '–'}</div>
        <div><span className="dim">Awards</span> {keys.length ? <AwardChips p={p} /> : 'none yet'}</div>
      </div>
      <h3>Career events</h3>
      {ev.length ? (
        <><ul className="news timeline">{shown.map((e, i) => <li key={i} className={e.k}><span className="yr">{e.s}</span><span><Linkify text={e.t} /></span></li>)}</ul>
          {ev.length > 15 && <button className="small ghost" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${ev.length} events`}</button>}</>
      ) : <p className="note">No events yet.</p>}
      <p className="note">Events are recorded from when the player joined this league.</p>
    </>
  );
}

/** What the player cares about, and – for the user's own players – the extension talks. */
function Priorities({ lg, p, onChange }: any) {
  const tr = traits(p, lg.season);
  const why = lg.userTid && lg.userTid !== p.tid ? reasons(lg, p, lg.userTid) : [];
  const tags = personaTags(p, lg.season);
  const m = (p as any).mood ?? 0.15;
  return (
    <>
      <h3>Personality</h3>
      <div className="persona">{tags.length ? tags.map(x => <span key={x.t} className={`chip ${x.good ? 'pos-chip' : x.bad ? 'neg-chip' : ''}`} title={x.d}>{x.t}</span>) : <span className="dim">Nothing that stands out – an easy teammate.</span>}</div>
      {p.tid && <p className="mood-line">Mood: <b className={m >= 0.45 ? 'pos' : m >= 0.05 ? '' : m >= -0.3 ? 'warn-t' : 'neg'}>{moodLabel(m)}</b>{(p as any).moodWhy?.length ? <span className="dim"> – {(p as any).moodWhy.join('; ')}</span> : null}</p>}
      <TacImpact lg={lg} p={p} />
      <h3>What matters to him</h3>
      <div className="ratings prio">
        {TRAIT_LABELS.map(([k, l]) => (
          <div key={k} className="rating"><span className="rl">{l}</span><span className="bar"><span style={{ width: `${Math.round(tr[k] * 100)}%` }}></span></span><span className="rv">{tr[k] >= 0.66 ? 'high' : tr[k] >= 0.4 ? 'mid' : 'low'}</span></div>
        ))}
      </div>
      {why.length > 0 && <p className="note">If he were choosing your team: {why.map(w => w.t).join('; ')}.</p>}
      {p.ext && <p className="note"><b>Contract extended:</b> {(p.ext.sal * 100).toFixed(1)}% of the cap through {p.ext.exp}.</p>}
      <ExtensionBox lg={lg} p={p} onChange={onChange} />
    </>
  );
}

/**
 * Extension talks with one of the user's players: how much he wants to stay, his market value and how the
 * price for each length is built from it, the offer adjusted with buttons, and the chance he signs.
 */
export function ExtensionBox({ lg, p, onChange, compact, openPlayer }: any) {
  const mine = lg.userTid && p.tid === lg.userTid;
  const canExt = mine && extendable(lg, p);
  const N = lg.season + 1;
  const cap = seasonInfo(N).cap;
  const [years, setYears] = useState(() => preferredYears(p, lg.season + 1));
  const [sal, setSal] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [opt0, setOpt] = useState<'team' | 'player' | null>(null);
  if (!canExt) return null;
  const optOf = (y: number) => (optAllowed(N, y) ? opt0 : null);
  const opt = optOf(years), m = optMult(opt);
  const est0 = extensionNeed(lg, p, lg.userTid, years);
  const est = { ...est0, need: est0.need * m };   // what he asks with this option
  const offer = sal ?? est.need;
  const max = maxSalary(p, N);
  // (the option changes what the money is worth to him)
  const ch0 = extensionChance(lg, p, lg.userTid, offer / m, years);
  const ch = { ...ch0, need: ch0.need * m };
  const dol = showDollars(), $ = (x: number) => dollarsOf(x, lg.season + 1, true);
  const pc = (x: number) => `${(x * 100).toFixed(1)}%`;
  const bump = (dx: number) => setSal(Math.max(0.012, Math.min(max, Math.round((offer + dx) * 10000) / 10000)));
  const talks = talksLeft(lg, p), cooling = talks !== 'open';
  return (
    <div className="offer ext ext2" role="group" aria-label={`Contract extension for ${p.name}`}>
      <div className="x2-head">
        <PFace lg={lg} p={p} size={54} />
        <div className="x2-title"><span className="x2-k">Contract extension</span><b>{compact ? (openPlayer ? <button className="link" onClick={() => openPlayer(p.id)}>{p.name}</button> : p.name) : p.name}</b><span className="small-t dim">contract ends this season · now {pc(p.contract.sal)}</span></div>
        <div className="x2-stay">
          <span className="x2-k">Wants to stay</span>
          <span className="x2-meter"><i style={{ width: `${est.interest}%`, background: est.interest >= 70 ? 'var(--pos, #3fb565)' : est.interest >= 40 ? '#e0b84f' : 'var(--neg, #e05a5a)' }} /></span>
          <b>{est.interest >= 70 ? 'Keen' : est.interest >= 40 ? 'Open' : 'Not sold'}</b>
        </div>
      </div>
      {est.why.length > 0 && <div className="x2-why">{est.why.map((w: string) => <span key={w} className="chip tiny">{w}</span>)}</div>}
      <div className="x2-cards">
        <div className="th-card"><span className="th-k">Market value</span><b className="th-v">{pc(est.ask)}</b><span className="th-sub">what he asks in free agency{dol ? ` · ${$(est.ask)}` : ''}</span></div>
        <div className="th-card"><span className="th-k">His number · {years} yr{years > 1 ? 's' : ''}</span><b className="th-v">{pc(est.need)}</b><span className="th-sub">{est.parts.map((x: any) => `${x.pct < 0 ? '−' : '+'}${Math.abs(x.pct * 100).toFixed(1)}% ${x.t.split(' – ')[0]}`).join(' · ') || 'no adjustments'}</span></div>
        <div className="th-card"><span className="th-k">Max</span><b className="th-v">{pc(max)}</b><span className="th-sub">of the cap</span></div>
      </div>
      <OptPick N={N} years={years} value={opt} onChange={(k: any) => { setOpt(k); setSal(null); }} />
      <div className="x2-years">{[1, 2, 3, 4, 5].map(y => { const n = extensionNeed(lg, p, lg.userTid, y).need * optMult(optOf(y)); return (
        <button key={y} className={`x2-y ${y === years ? 'on' : ''}`} onClick={() => { setYears(y); setSal(null); }}>
          <b>{y} yr{y > 1 ? 's' : ''}</b><span>{pc(n)}</span>{dol && <span className="small-t dim">{$(n)}</span>}
        </button>); })}
      </div>
      <div className="x2-offer">
        <span className="x2-k">Your offer · {years} yr{years > 1 ? 's' : ''}</span>
        <div className="x2-step">
          <button className="small" onClick={() => bump(-0.01)} aria-label="1% of the cap less">−1%</button>
          <button className="small" onClick={() => bump(-0.0025)} aria-label="a quarter percent less">−¼</button>
          <b className="x2-amt">{(offer * 100).toFixed(2)}%{dol && <span className="dim small-t"> {$(offer)}</span>}</b>
          <button className="small" onClick={() => bump(0.0025)} aria-label="a quarter percent more">+¼</button>
          <button className="small" onClick={() => bump(0.01)} aria-label="1% of the cap more">+1%</button>
        </div>
        <div className="x2-step"><ExactPct value={offer} min={0.012} max={max} onSet={(v: number) => setSal(v)} /><button className="small" onClick={() => setSal(max)}>Max</button><button className="small" onClick={() => setSal(null)}>His number</button></div>
      </div>
      {!cooling && ch.chance > 0 && ch.chance < 1 && <div className="x2-chance"><span className="x2-meter"><i style={{ width: `${ch.chance * 100}%`, background: ch.chance > 0.6 ? 'var(--pos, #3fb565)' : ch.chance > 0.3 ? '#e0b84f' : 'var(--neg, #e05a5a)' }} /></span><b>{Math.round(ch.chance * 100)}%</b> he signs</div>}
      <div className={`ext-chance ${cooling ? 'neg' : ch.chance >= 1 ? 'pos' : ch.chance > 0.4 ? 'mid' : 'neg'}`}>
        {cooling ? (talks === 'wait' ? <>He turned down your offer – he will listen once more on deadline day (day {deadlineDay(lg) + 1}).</> : <>He turned down your offers – no more extension talks this season; he goes to free agency.</>)
          : ch.chance >= 1 ? <>He signs – this is his number{offer > ch.need + 1e-4 ? ` (you are paying ${((offer - ch.need) * 100).toFixed(2)}% more than you need to)` : ''}.</>
          : ch.chance > 0 ? <>A gamble: he takes {((1 - offer / ch.need) * 100).toFixed(1)}% less than his number only if he wants to stay. A no before the deadline leaves you one last try on deadline day; a second no and he goes to free agency.</>
          : est.tests ? <>He wants to see what the market says first{(lg.teams[lg.userTid].w + lg.teams[lg.userTid].l) < EXT.rethinkAt ? <> – he may think again after {EXT.rethinkAt} games, once he sees how the season goes</> : <>: no extension this season – he goes to free agency (you keep his Bird rights and can bid for him there)</>}.</>
          : est.out ? <>He wants out: what he would ask to stay is more than a max contract – he is going to free agency.</>
          : <>He will not take this – {est.interest < 40 ? 'he is not sold on staying, so no discount at all.' : 'too far under his number.'}</>}
      </div>
      <button className="primary x2-go" disabled={cooling || ch.chance <= 0} onClick={() => { const r = run(lg, { t: 'extend', pid: p.id, sal: offer, yrs: years, opt }); setMsg(r.msg); setSal(null); onChange?.(); }}>Offer {years} yr{years > 1 ? 's' : ''}{opt ? ` + ${opt === 'team' ? 'TO' : 'PO'}` : ''} at {dol ? $(offer) : pc(offer)}</button>
      {msg && <span className="hint" role="status">{msg}</span>}
    </div>
  );
}

function Ovr({ v, small }: any) {
  const tier = v >= 90 ? 'star' : v >= 80 ? 'good' : v >= 70 ? 'mid' : 'low';
  return <span className={`ovr ${tier}${small ? ' sm' : ''}`}>{v}</span>;
}

export function PlayerPanel({ lg, pid, close, openTeam, onChange, findTrades, openGame }: any) {
  const p = lg.players[pid];
  const [tab, setTab] = useState<'stats' | 'prog' | 'inj' | 'hist' | 'shots'>('stats');
  const [po, setPo] = useState(false);
  const [mode, setMode] = useState<'pg' | 'tot'>('pg');
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const live = lg.phase === 'regular' || lg.phase === 'playoffs';
  const rows = useMemo(() => {
    const out = p.career.filter((c: any) => c.po === po).map((c: any) => ({ key: c.s, s: c.s, tid: c.tid, age: c.age, ovr: c.ovr != null ? shownFromRaw(c.ovr) : null, l: c }));
    const cur = po ? p.curPo : p.cur;
    if (live && cur.gp) out.push({ key: lg.season, s: lg.season, tid: p.tid, age: ageIn(p, lg.season), ovr: ovrOf(p.z, p.id), l: cur, now: true });
    return out;
  }, [pid, po, lg.day]);
  const tot = useMemo(() => {
    const t: any = { gp: 0, min: 0, pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, orb: 0, drb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0, pm: 0 };
    for (const r of rows) for (const k of Object.keys(t)) t[k] += r.l[k] ?? 0;
    return t;
  }, [rows]);
  const pg = mode === 'pg';
  const v = (k: string) => (r: any) => (pg ? r.l[k] / r.l.gp : r.l[k]);
  const fmtN = pg ? f1 : f0;
  const cols = [
    { key: 's', label: 'Season', get: (r: any) => r.s, fmt: (x: any, r: any) => <>{x - 1}–{String(x).slice(2)}{r.now ? ' *' : ''}</> },
    { key: 'tid', label: 'Team', left: true, asc: true, get: (r: any) => lg.teams[r.tid]?.abbr ?? '–', fmt: (v: any, r: any) => lg.teams[r.tid] ? <TL tid={r.tid}>{v}</TL> : v },
    { key: 'age', label: 'Age', get: (r: any) => r.age },
    { key: 'ovr', label: 'OVR', get: (r: any) => r.ovr },
    { key: 'gp', label: 'GP', get: (r: any) => r.l.gp },
    { key: 'min', label: 'Min', get: v('min'), fmt: fmtN },
    { key: 'pts', label: 'Pts', get: v('pts'), fmt: fmtN },
    { key: 'reb', label: 'Reb', get: (r: any) => (r.l.orb + r.l.drb) / (pg ? r.l.gp : 1), fmt: fmtN },
    { key: 'ast', label: 'Ast', get: v('ast'), fmt: fmtN },
    { key: 'stl', label: 'Stl', get: v('stl'), fmt: fmtN },
    { key: 'blk', label: 'Blk', get: v('blk'), fmt: fmtN },
    { key: 'tov', label: 'TOV', get: v('tov'), fmt: fmtN },
    { key: 'fgp', label: 'FG%', get: (r: any) => div(r.l.fgm, r.l.fga), fmt: pctf },
    { key: 'tpp', label: '3P%', get: (r: any) => div(r.l.tpm, r.l.tpa), fmt: pctf },
    { key: 'ftp', label: 'FT%', get: (r: any) => div(r.l.ftm, r.l.fta), fmt: pctf },
    { key: 'pm', label: '+/−', get: v('pm'), fmt: (x: any) => (x > 0 ? '+' : '') + fmtN(x) },
    { key: 'gs', label: 'GmSc', title: 'Game Score (Hollinger): points + 0.4·FG − 0.7·FGA − 0.4·missed FT + 0.7·ORB + 0.3·DRB + STL + 0.7·AST + 0.7·BLK − 0.4·PF − TOV', get: (r: any) => (r.l.gp ? gmsc(r.l) / (pg ? r.l.gp : 1) : null), fmt: f1 },
  ];
  const tg = tot.gp || 1;
  const T = (k: string) => fmtN(pg ? tot[k] / tg : tot[k]);
  const footer = rows.length > 1 ? (
    <tr className="tot"><td>Career</td><td className="l"></td><td></td><td></td><td>{tot.gp}</td><td>{T('min')}</td><td>{T('pts')}</td>
      <td>{fmtN(pg ? (tot.orb + tot.drb) / tg : tot.orb + tot.drb)}</td><td>{T('ast')}</td><td>{T('stl')}</td><td>{T('blk')}</td><td>{T('tov')}</td>
      <td>{pctf(div(tot.fgm, tot.fga))}</td><td>{pctf(div(tot.tpm, tot.tpa))}</td><td>{pctf(div(tot.ftm, tot.fta))}</td><td>{(tot.pm > 0 ? '+' : '') + fmtN(pg ? tot.pm / tg : tot.pm)}</td><td>{f1(gmsc(tot) / (pg ? tg : 1))}</td></tr>
  ) : null;

  // progression rows: ratings recorded each season
  const rh: number[][] = p.rh?.length ? p.rh : [[lg.season, ...RATING_LABELS.map(r => attrOf(p.z, r))]];
  const ovrBy = Object.fromEntries(p.ovrHist.map((x: any) => [x[0], histShown(x)]));
  const progRows = rh.map((row, i) => ({ key: row[0], s: row[0], ovr: ovrBy[row[0]] ?? null, r: row.slice(1), prev: i ? rh[i - 1].slice(1) : null, pOvr: i ? ovrBy[rh[i - 1][0]] ?? null : null }));
  const progCols = grouped([
    { key: 's', label: 'Season', get: (x: any) => x.s, fmt: (s: any) => `${s - 1}–${String(s).slice(2)}` },
    { key: 'age', label: 'Age', get: (x: any) => Math.floor(x.s + 1 / 12 - p.born) },
    { key: 'ovr', label: 'OVR', get: (x: any) => x.ovr, fmt: (o: any, x: any) => { const pr = x.pOvr; const d = pr != null && o != null ? o - pr : 0; return <>{o ?? '–'}{d ? <span className={d > 0 ? 'pos delta' : 'neg delta'}>{d > 0 ? '+' : ''}{d}</span> : null}</>; } },
    ...RATING_LABELS.map((lab, i) => ({
      key: 'r' + i, label: lab.short, title: lab.name + (lab.tendency ? ' (tendency)' : ''),
      get: (x: any) => x.r[i],
      fmt: (val: any, x: any) => { const d = x.prev ? val - x.prev[i] : 0; return <span className={`rt ${val >= 70 ? 'hi' : val <= 30 ? 'lo' : ''}`}>{val}{Math.abs(d) >= 2 ? <span className={d > 0 ? 'pos delta' : 'neg delta'}>{d > 0 ? '+' : ''}{d}</span> : null}</span>; },
    })),

  ]);

  const [editFace, setEditFace] = useState(false);
  const [, bump] = useState(0);
  const status = p.retired ? `Retired in ${p.retired}` : p.tid ? lg.teams[p.tid].name : p.prospect ? `Draft prospect – ${p.draft?.year} class` : (p as any).stash ? ((p as any).away ? `Away from the league${(p as any).rights ? ` – rights: ${lg.teams[(p as any).rights]?.abbr}` : ''}` : `Overseas – rights: ${lg.teams[(p as any).rights]?.abbr ?? '–'}`) : 'Free agent';
  const [recallMsg, setRecallMsg] = useState('');
  const [blockMsg, setBlockMsg] = useState('');
  useEffect(() => setBlockMsg(''), [pid]);
  return (
    <div className="overlay" onClick={close}>
      <aside className="drawer wide" role="dialog" aria-label={p.name} onClick={e => e.stopPropagation()}>
        <button className="close ghost" onClick={close} aria-label="Close">✕</button>
        <div className="p-head p-hero" style={(() => { const [c1, c2] = p.tid && lg.teams[p.tid] ? colorsOf(p.tid, lg.teams[p.tid].abbr) : ['#3a4a5e', '#7a8aa0']; return { '--c1': c1, '--c2': c2 } as any; })()}>
          {p.tid && lg.teams[p.tid] && <span className="p-hero-logo" aria-hidden="true"><Logo t={lg.teams[p.tid]} size={150} /></span>}
          <button className="face-btn" title="Edit face" onClick={() => setEditFace(!editFace)}><PFace lg={lg} p={p} size={104} /></button>
          {p.prospect ? <span className="ovr low" title="Overall stays hidden until he is drafted – judge him by his ratings">?</span> : <Ovr v={ovrOf(p.z, p.id)} />}
          <div>
            <h2>{p.name}</h2>
            <p className="dim">{posLabel(p)} · {htStr(p.ht)} · age {ageIn(p, lg.season)} · {p.tid ? <button className="link" onClick={() => openTeam(p.tid)}>{status}</button> : status}</p>
            {p.tid && (lg.phase === 'regular' || lg.phase === 'playoffs') && <p className="dim">Status: {p.injury > 0 ? `injured – ${p.inj ? injName(p.inj.k) : 'injury'}, ${injTime(lg, p)?.long ?? `out ~${p.injury} more games`} (~${p.injury} games)` : fatigueLabel(fatigueAt(lg, p, nextCal(lg, todayIndex(lg)))).toLowerCase()}</p>}
            {p.tid && !p.retired && !p.prospect && p.contract && <ContractLine lg={lg} p={p} />}
            <p className="p-skills"><Skills p={p} season={lg.season} max={8} labels /></p>
            <p className="edit-row"><EditButton lg={lg} p={p} onSaved={() => { bump(x => x + 1); onChange?.(); }} /> <EditedChip lg={lg} p={p} /></p>
            {(p as any).treq && (p as any).treq.tid === p.tid && <p><span className="chip neg-chip" title={(p as any).treq.why === 'mood' ? 'He is unhappy with his situation: no extension, no re-signing – unless he is happy again (more minutes, winning)' : 'He will not extend or re-sign with this team'}>Has asked for a trade</span></p>}
            {p.draft?.tid && <p className="dim">Draft {p.draft.year}: No. {p.draft.pick} ({lg.teams[p.draft.tid]?.abbr ?? p.draft.tid})</p>}
            {(p as any).stash && <p className="dim">{(p as any).away ? 'Not playing in the league now – he came back in' : 'Playing overseas – expected to come over for'} {(p as any).stash - 1}–{String((p as any).stash).slice(2)}.{(p as any).rights === lg.userTid && !(p as any).away && <> <button className="small primary" onClick={() => { const r = run(lg, { t: 'recall', pid: p.id }); setRecallMsg(r.msg); onChange?.(); bump(x => x + 1); }}>Bring him over now</button></>}</p>}
            {recallMsg && <p className="hint">{recallMsg}</p>}
            {findTrades && p.tid && lg.userTid && lg.teams[p.tid]?.active && lg.phase !== 'fantasy' && <p className="def-row"><button className="small" onClick={() => findTrades(p.id)} title={p.tid === lg.userTid ? 'Deals other teams would take for him' : 'What it would take to get him'}>{p.tid === lg.userTid ? 'Find trades for him' : 'Find a trade for him'}</button>
              {p.tid === lg.userTid && (() => {
                const b = lg.tradeBlock?.[lg.userTid] ?? { pids: [], want: [], note: '' };
                const on = (b.pids ?? []).includes(p.id);
                return <button className={`small ${on ? 'ghost' : ''}`} title={on ? 'Take him off your trade block' : 'Put him on your trade block: other teams see he is available and computer teams may make offers for him'}
                  onClick={() => { const pids = on ? b.pids.filter((x: string) => x !== p.id) : [...(b.pids ?? []), p.id]; const r = run(lg, { t: 'setBlock', pids, want: b.want ?? [], note: b.note ?? '' }); setBlockMsg(r.ok ? (on ? `${p.name} is off your trade block.` : `${p.name} is on your trade block.`) : r.msg); onChange?.(); bump(x => x + 1); }}>
                  {on ? 'Remove from trade block' : 'Put on trade block'}</button>;
              })()}
              {blockMsg && <span className="dim small-t">{blockMsg}</span>}</p>}
          </div>
        </div>
        {!p.prospect && (() => { const c = p.cur?.gp ? p.cur : [...p.career].reverse().find((x: any) => !x.po && x.gp); if (!c) return null; const f = (v: number) => (v / c.gp).toFixed(1), pc = (m: number, a: number) => (a ? (100 * m / a).toFixed(1) : '–');
          return <div className="p-cards">
            <span className="p-cards-k">{p.cur?.gp ? 'This season' : `${c.s - 1}–${String(c.s).slice(2)}`}</span>
            <div className="th-card"><span className="th-k">PTS</span><b className="th-v">{f(c.pts)}</b></div>
            <div className="th-card"><span className="th-k">REB</span><b className="th-v">{f(c.orb + c.drb)}</b></div>
            <div className="th-card"><span className="th-k">AST</span><b className="th-v">{f(c.ast)}</b></div>
            <div className="th-card"><span className="th-k">FG%</span><b className="th-v">{pc(c.fgm, c.fga)}</b></div>
            <div className="th-card"><span className="th-k">3P%</span><b className="th-v">{pc(c.tpm, c.tpa)}</b></div>
            <div className="th-card"><span className="th-k">GP · MIN</span><b className="th-v">{c.gp} · {f(c.min)}</b></div>
          </div>; })()}
        {editFace && <FaceEditor p={p} season={lg.season} onChange={() => bump(x => x + 1)} />}
        {!p.prospect && <RoleCard p={p} />}
        {p.prospect && <p className="prof-line"><span className="dim">Scouts' read: </span><ProfileTags p={p} S={(p.draft?.year ?? lg.season) + 1} /></p>}
        {(p.prospect || (!p.retired && ageIn(p, lg.season) <= 23)) && <ProjectionBox p={p} S={p.prospect ? (p.draft?.year ?? lg.season) + 1 : lg.season} />}
        {p.awards.length > 0 && <AwardChips p={p} />}
        <h3>Current skills</h3>
        <div className="ratings grouped cols3">
          {[[SKILL_GROUPS[0]], [SKILL_GROUPS[3]], [SKILL_GROUPS[1], SKILL_GROUPS[2]]].map((col, ci) => <div key={ci} className="rating-col">{col.map(([g, keys]) => (
            <div key={g} className="rating-group">
              <h4>{g}</h4>
              {keys.map(k => {
                if (k === 'sta') {
                  const val = staRating(p, lg.season), cap = Math.round(capNow(p, lg.season)), prime = Math.round(staCap(p.endur)), age = ageIn(p, lg.season);
                  return (
                    <div key={k} className="rating" title={`How many minutes he can carry: heavy legs after ~${cap} minutes in a game${age >= 30 && prime > cap ? ` (~${prime} in his prime – it shrinks from 30, faster from 34)` : age <= 22 && prime > cap ? ` (~${prime} once he fills out)` : ''}. Past that he shoots, handles, defends and rebounds worse, fouls more and loses his burst – and takes much more fatigue into the next games.`}>
                      <span className="rl">Stamina <span className="dim small-t">(~{cap} min)</span></span>
                      <span className="bar"><span style={{ width: `${val}%` }}></span></span>
                      <span className="rv">{val}</span>
                    </div>
                  );
                }
                if (k === 'ath') {
                  const val = athRating(p, lg.season);
                  return (
                    <div key={k} className="rating" title={`Burst, speed, leaping and strength for his size – ${athPhase(ageIn(p, lg.season))}. Athletes win mismatches (at the rim, on the break, on the glass); it fades with age, and those who lean on it lose more.`}>
                      <span className="rl">Athleticism</span>
                      <span className="bar"><span style={{ width: `${val}%` }}></span></span>
                      <span className="rv">{val}</span>
                    </div>
                  );
                }
                const L = k[0] === 'r' ? RATING_LABELS[+k.slice(1)] : null;
                const face: any = { perd: ['Perimeter defense', perD], postd: ['Post defense', postD], rimp: ['Rim protection', rimD] }[k];
                const val = L ? attrOf(p.z, L) : ratingOf(face[1](p.z, p.ht));
                const name = L ? L.name.replace(/ \(.*\)$/, '') + (L.tendency ? ' *' : '') : face[0];
                return (
                  <div key={k} className={`rating ${L?.tendency ? 'tend' : ''}`} title={L ? L.name : undefined}>
                    <span className="rl">{name}</span>
                    <span className="bar"><span style={{ width: `${val}%` }}></span></span>
                    <span className="rv">{val}</span>
                  </div>
                );
              })}
            </div>
          ))}</div>)}
        </div>
        <p className="note">Ratings are relative to the league of that era (50 = average player). * – tendency, not ability.</p>
        {!p.retired && !p.prospect && <Priorities key={p.id + lg.season} lg={lg} p={p} onChange={onChange} />}

        <div className="seg" role="group" aria-label="Section">
          <button className={tab === 'stats' ? 'on' : ''} onClick={() => setTab('stats')}>Stats</button>
          <button className={tab === 'shots' ? 'on' : ''} onClick={() => setTab('shots')}>Shot chart</button>
          <button className={tab === 'prog' ? 'on' : ''} onClick={() => setTab('prog')}>Progression</button>
          <button className={tab === 'hist' ? 'on' : ''} onClick={() => setTab('hist')}>History</button>
          <button className={tab === 'inj' ? 'on' : ''} onClick={() => setTab('inj')}>Injuries{p.injHist?.length ? ` (${p.injHist.length})` : ''}</button>
        </div>

        {tab === 'shots' ? <Safe key={p.id}><SeasonShotChart lg={lg} p={p} /></Safe> : tab === 'hist' ? <Safe key={p.id}><HistoryTab lg={lg} p={p} openTeam={openTeam} /></Safe> : tab === 'inj' ? <>
          {p.injHist?.length ? (
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>Season</th><th className="l">Injury</th><th>Games missed</th><th className="l">Where</th><th className="l">Effects</th></tr></thead>
              <tbody>{[...p.injHist].reverse().map((h: any, i: number) => (
                <tr key={i} className={h.g >= 15 ? 'mine' : ''}>
                  <td>{h.s - 1}–{String(h.s).slice(2)}</td>
                  <td className="l">{injName(h.k)}</td>
                  <td>{h.g}</td>
                  <td className="l dim">{h.w === 'game' ? 'in a game' : 'practice / illness'}</td>
                  <td className="l dim">{h.lasting ? 'lasting: weaker physical attributes' : ''}</td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <p className="note">No injuries in this league.</p>}
          <p className="note">Severe injuries (torn ACL, Achilles, meniscus) leave a lasting mark on physical attributes – smaller for young players, larger for older ones. Every serious injury slightly raises future risk.</p>
        </> : tab === 'stats' ? <>
          <div className="stats-head">
            <div className="seg" role="group" aria-label="Part of season">
              <button className={!po ? 'on' : ''} onClick={() => setPo(false)}>Regular season</button>
              <button className={po ? 'on' : ''} onClick={() => setPo(true)}>Playoffs</button>
            </div>
            <div className="seg" role="group" aria-label="Show">
              <button className={pg ? 'on' : ''} onClick={() => setMode('pg')}>Per game</button>
              <button className={!pg ? 'on' : ''} onClick={() => setMode('tot')}>Totals</button>
            </div>
          </div>
          <GameLog lg={lg} p={p} openGame={openGame} />
          {rows.length ? <SortTable cols={cols} rows={rows} initial="s" initialAsc={false} footer={footer} /> : <p className="note">{po ? 'No playoff games yet.' : 'Hasn\'t played in this league yet.'}</p>}
          <p className="note">Click a column header to sort. * – current season.</p>
        </> : <>
          <OvrChart p={p} />
          <SortTable cols={progCols} rows={progRows} initial="s" initialAsc={false} />
          <p className="note">Ratings at the start of each season, newest first; the small numbers show the change from the season before (shown from ±2).</p>
        </>}
      </aside>
    </div>
  );
}

function OvrChart({ p }: any) {
  const sim: [number, number][] = p.ovrHist.map((h: any) => [h[0], histShown(h)]);
  if (sim.length < 2) return <p className="note">The progression chart appears after the first offseason.</p>;
  const x0 = sim[0][0], x1 = Math.max(sim[sim.length - 1][0], x0 + 1);
  const y0 = Math.max(35, Math.min(...sim.map(a => a[1])) - 5), y1 = Math.min(100, Math.max(...sim.map(a => a[1])) + 5);
  const W = 560, Hh = 160, L = 34, R = 12, T = 12, B = 26;
  const X = (s: number) => L + ((s - x0) / (x1 - x0)) * (W - L - R);
  const Y = (v: number) => T + (1 - (v - y0) / (y1 - y0)) * (Hh - T - B);
  const path = sim.map((q, i) => `${i ? 'L' : 'M'}${X(q[0]).toFixed(1)} ${Y(q[1]).toFixed(1)}`).join('');
  const area = `${path}L${X(sim[sim.length - 1][0]).toFixed(1)} ${Hh - B}L${X(sim[0][0]).toFixed(1)} ${Hh - B}Z`;
  const yt = [y0, Math.round((y0 + y1) / 2), y1].map(Math.round);
  const step = Math.max(1, Math.ceil((x1 - x0) / 8));
  const xt: number[] = []; for (let s = x0; s <= x1; s += step) xt.push(s);
  const peak = sim.reduce((a, b) => (b[1] > a[1] ? b : a));
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${Hh}`} role="img" aria-label="OVR over his career">
        {yt.map(v => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className="grid" /><text x={L - 6} y={Y(v) + 4} className="axis" textAnchor="end">{v}</text></g>)}
        {xt.map(s => <text key={s} x={X(s)} y={Hh - 8} className="axis" textAnchor="middle">{s}</text>)}
        <path d={area} className="area" />
        <path d={path} className="line sim" />
        <circle cx={X(peak[0])} cy={Y(peak[1])} r="4" className="dot-sim" />
        <text x={X(peak[0])} y={Y(peak[1]) - 8} className="axis strong" textAnchor="middle">peak {peak[1]}</text>
      </svg>
    </div>
  );
}

/** The skills on the player card, in the same groups as the tables (see ATTR_ORDER). */
const SKILL_GROUPS: [string, string[]][] = [
  ['Offense', ATTR_ORDER.slice(0, ATTR_ORDER.indexOf('r6'))],
  ['Rebounding', ['r6', 'r7']],
  ['Physical', ['ath', 'sta']],
  ['Defense', ATTR_ORDER.slice(ATTR_ORDER.indexOf('r10'), ATTR_ORDER.indexOf('ath'))],
];

/** His contract: salary, how long it runs, options, rookie deal, an extension waiting to start. */
function ContractLine({ lg, p }: any) {
  const c = p.contract, S = lg.season;
  const lbl = (y: number) => `${y - 1}–${String(y).slice(2)}`;
  const left = c.exp - S + (lg.phase === 'draft' ? 0 : 1);
  const opts = (c.opts ?? []).filter((o: any) => o.s >= S);
  return (
    <p className="contract-line">
      <b>Contract:</b> {money(c.sal, S)} a season · through {lbl(c.exp)}{' '}
      <span className="dim">({left <= 0 ? 'expiring – a free agent this summer' : `${left} season${left > 1 ? 's' : ''} left`})</span>
      {c.rookie ? <span className="chip tiny">rookie deal</span> : null}
      {opts.map((o: any) => <span key={o.s} className="chip tiny" title={o.k === 'team' ? 'The team decides whether to keep him that season' : 'He decides whether to stay that season'}>{o.k} option {lbl(o.s)}</span>)}
      {p.ext ? <span className="dim"> · extension signed: {money(p.ext.sal, S)} through {lbl(p.ext.exp)}</span> : null}
    </p>
  );
}

/** His latest games this season, newest first (tap one for the box score while it is still kept). */
function GameLog({ lg, p, openGame }: any) {
  const gl = (p.gl ?? []).filter((g: any[]) => g[0] === lg.season);
  if (!gl.length) return null;
  const ab = (t: string) => lg.teams[t]?.abbr ?? t;
  const have = (id: number) => !!openGame && lg.recent?.some((r: any) => r.id === id);
  const pct = (m: number, a: number) => `${m}-${a}`;
  const rows = [...gl].reverse();
  const avg = (i: number) => (gl.reduce((s: number, g: any[]) => s + (g[i] as number), 0) / gl.length).toFixed(1);
  return (
    <div className="gamelog">
      <h4>Last {gl.length} game{gl.length === 1 ? '' : 's'} <span className="dim small-t">this season</span></h4>
      <div className="tbl-wrap"><table className="tbl gl-table">
        <thead><tr><th className="l">Date</th><th className="l">Opp</th><th className="l">Result</th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>TOV</th><th>FG</th><th>3P</th><th>FT</th><th>+/-</th></tr></thead>
        <tbody>{rows.map((g: any[]) => {
          const [, id, po, day, opp, home, tp, op, ot] = g;
          const win = tp > op;
          return (
            <tr key={id} className={have(id) ? 'clickable' : ''} onClick={have(id) ? () => openGame(id) : undefined} title={have(id) ? 'Box score' : undefined}>
              <td className="l dim">{dayLabel(lg, day, !!po)}{po ? ' · PO' : ''}</td>
              <td className="l">{home ? 'vs' : '@'} <TL tid={opp}>{ab(opp)}</TL></td>
              <td className={`l ${win ? 'pos' : 'neg'}`}>{win ? 'W' : 'L'} {tp}–{op}{ot ? (ot > 1 ? ` ${ot}OT` : ' OT') : ''}</td>
              <td>{Math.round(g[9])}</td><td><b>{g[10]}</b></td><td>{g[11]}</td><td>{g[12]}</td><td>{g[13]}</td><td>{g[14]}</td><td>{g[15]}</td>
              <td>{pct(g[16], g[17])}</td><td>{pct(g[18], g[19])}</td><td>{pct(g[20], g[21])}</td><td>{g[22] > 0 ? '+' + g[22] : g[22]}</td>
            </tr>
          );
        })}</tbody>
        <tfoot><tr className="tot"><td className="l" colSpan={3}>Average</td><td>{avg(9)}</td><td>{avg(10)}</td><td>{avg(11)}</td><td>{avg(12)}</td><td>{avg(13)}</td><td>{avg(14)}</td><td>{avg(15)}</td><td colSpan={4}></td></tr></tfoot>
      </table></div>
    </div>
  );
}

/** What he does to the user's tactics: the options that suit the team better (or worse) with him in its best five. */
function TacImpact({ lg, p }: any) {
  const im = useMemo(() => { try { return playerTacImpact(lg, p.id); } catch { return null; } }, [lg, p.id, lg.day]);
  if (!im || !lg.userTid) return null;
  const arrows = (d: number) => (Math.abs(d) >= 0.8 ? (d > 0 ? '▲▲' : '▼▼') : d > 0 ? '▲' : '▼');
  const none = !im.up.length && !im.down.length;
  return (
    <>
      <h3>Tactics {im.mine ? 'he makes work' : `with the ${lg.teams[lg.userTid].name}`}</h3>
      {none ? <p className="note">{im.mine ? 'He does not change how your tactics suit the team (he is not in your best five, or he is like the man who would replace him).' : 'He would not change how your tactics suit your team (he would not make your best five, or he is like the man he would replace).'}</p>
        : <div className="persona">
          {im.up.map((x: any) => <span key={x.g + x.o} className="chip pos-chip" title={`${x.gt}: ${x.t} – suits your best five better ${im.mine ? 'with him' : 'if he joins'}`}>{arrows(x.d)} {x.t}</span>)}
          {im.down.map((x: any) => <span key={x.g + x.o} className="chip neg-chip" title={`${x.gt}: ${x.t} – suits your best five less ${im.mine ? 'with him' : 'if he joins'}`}>{arrows(x.d)} {x.t}</span>)}
        </div>}
    </>
  );
}
