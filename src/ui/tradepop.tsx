// @ts-nocheck
// Incoming trade offers as pop-ups, and the trade committee (online): one-sided trades between people wait for its vote.
import { useState } from 'react';
import { run } from '../league/commands';
import { inbox, proposalProblem, describeSide, reviews, canVote, voters, committee, commissionerDecide } from '../league/proposals';
import { pastDeadline, describeAssets } from '../ai/trades';
import { Linkify, TL } from './nav';
import { shownOvr } from '../data';
import { ageIn } from '../players';
import { humans, playAs } from '../league/humans';
import { payroll, hardCap } from '../ai/value';
import { money } from './money';
import { posLabel } from './positions';
import { Pkg } from './pkg';

/** Beside an offer: a team's roster and money, with the players in the deal marked (out struck through, in added). */
function Glance({ lg, tid, out, inn, openPlayer }: any) {
  const S = lg.season;
  const outS = new Set(out.filter((x: any) => x.pid).map((x: any) => x.pid));
  const inP = inn.filter((x: any) => x.pid).map((x: any) => lg.players[x.pid]).filter(Boolean);
  const roster = lg.teams[tid].roster.map((pid: string) => lg.players[pid]).filter(Boolean);
  const rows = [...roster, ...inP].sort((a: any, b: any) => shownOvr(b.z, b.id) - shownOvr(a.z, a.id));
  const sal = (p: any) => p.contract?.sal ?? 0;
  const now = payroll(lg, tid);
  const after = now - roster.filter((p: any) => outS.has(p.id)).reduce((a: number, p: any) => a + sal(p), 0) + inP.reduce((a: number, p: any) => a + sal(p), 0);
  const cap = hardCap(lg);
  const t = lg.teams[tid];
  return (
    <div className="glance">
      <div className="glance-head"><b><TL tid={tid} /></b> <span className="dim">{t.w}–{t.l}</span></div>
      <table className="tbl glance-tbl">
        <thead><tr><th className="l">Player</th><th>Pos</th><th>OVR</th><th>Age</th><th title="Salary this season (share of the cap)">Salary</th><th title="Contract runs through the season ending that year">Thru</th></tr></thead>
        <tbody>{rows.map((p: any) => {
          const k = outS.has(p.id) ? 'g-out' : p.tid !== tid ? 'g-in' : '';
          return <tr key={p.id} className={k}>
            <td className="l">{k === 'g-in' ? '+ ' : k === 'g-out' ? '− ' : ''}<button className="link" onClick={() => openPlayer(p.id)}>{p.name}</button></td>
            <td className="dim">{posLabel(p)}</td><td><b>{shownOvr(p.z, p.id)}</b></td><td className="dim">{ageIn(p, S)}</td>
            <td>{money(sal(p), S)}</td><td className="dim">{p.contract?.exp ? `’${String(p.contract.exp).slice(2)}` : '–'}</td>
          </tr>;
        })}</tbody>
      </table>
      <p className="glance-foot">Roster {roster.length}{outS.size || inP.length ? <> → <b>{roster.length - outS.size + inP.length}</b></> : null} · Payroll {money(now, S)}{after !== now ? <> → <b className={after > cap ? 'neg' : ''}>{money(after, S)}</b></> : null} <span className="dim">· hard cap {money(cap, S)}</span></p>
    </div>
  );
}

const SEEN = 'nba-offers-seen';
let seen: Set<string>;
try { seen = new Set(JSON.parse(localStorage.getItem(SEEN) || '[]')); } catch { seen = new Set(); }
const keep = () => { try { localStorage.setItem(SEEN, JSON.stringify([...seen].slice(-400))); } catch { /* no storage */ } };
const offerKey = (pr: any) => `o|${pr.s}|${pr.phase}|${pr.day}|${pr.id}|${pr.from}|${pr.to}`;
const reviewKey = (lg: any, r: any) => `r|${r.s}|${r.id}|${r.pr.from}|${r.pr.to}|${lg.userTid}`;

/** One side of a deal: each player with position, age, OVR, potential, salary and contract; picks with where they project. */
const Side = ({ lg, xs, openPlayer }: any) => <Pkg lg={lg} xs={xs} openPlayer={openPlayer} />;

/** The pop-up: offers to your team you have not seen yet, then trades waiting for your committee vote. */
export function TradePopups({ lg, openPlayer, goTrades, onChange, busy }: any) {
  const [, bump] = useState(0);
  const [msg, setMsg] = useState('');
  const [at, setAt] = useState(0);   // which of the waiting pop-ups is shown: step back and forth between them
  if (busy || !lg?.userTid || lg.phase === 'fantasy') return null;
  const closed = lg.phase === 'playoffs' || (lg.phase === 'regular' && pastDeadline(lg));
  // every team this person runs (hot seat: all of them; online: just his own)
  const mine = (lg as any).online ? [lg.userTid] : humans(lg);
  const offers = mine.flatMap((t: string) => inbox(lg, t)).filter((pr: any) => !seen.has(offerKey(pr)));
  const host = (lg as any).online?.role === 'host';
  const votes = reviews(lg).filter((r: any) => (canVote(lg, r, lg.userTid) && r.votes[lg.userTid] === undefined || (host && !voters(lg, r).length)) && !seen.has(reviewKey(lg, r)));
  const items = [...offers.map((pr: any) => ({ k: 'o', pr })), ...votes.map((r: any) => ({ k: 'r', r }))];
  if (!items.length && !msg) return null;
  const later = (key: string) => { seen.add(key); keep(); setMsg(''); bump(x => x + 1); };
  if (!items.length) return (
    <div className="overlay center" onClick={() => setMsg('')}><div className="dialog trade-pop" role="dialog" aria-label="Trade" onClick={e => e.stopPropagation()}>
      <p><Linkify text={msg} /></p><div className="dialog-actions"><button className="primary" onClick={() => setMsg('')}>OK</button></div>
    </div></div>
  );
  const ix = Math.min(at, items.length - 1);
  const it = items[ix];
  const Nav = () => items.length > 1 ? <span className="pop-nav">
    <button className="small ghost" aria-label="Previous" disabled={ix === 0} onClick={() => setAt(ix - 1)}>‹</button>
    <span className="dim">{ix + 1} of {items.length}</span>
    <button className="small ghost" aria-label="Next" disabled={ix === items.length - 1} onClick={() => setAt(ix + 1)}>›</button>
  </span> : null;
  if (it.k === 'o') {
    const pr = it.pr, bad = proposalProblem(lg, pr);
    // answered as the team it was made to (one of several the person runs), the controls stay where they were
    const act = (yes: boolean) => { const was = lg.userTid; lg.userTid = pr.to; const r = run(lg, { t: 'answer', id: pr.id, yes }); lg.userTid = was; seen.add(offerKey(pr)); keep(); setMsg(r.msg); onChange(); };
    const many = mine.length > 1;
    return (
      <div className="overlay center"><div className="dialog trade-pop wide" role="dialog" aria-label="Trade offer"><div className="tp-grid"><div className="tp-main">
        <div className="team-head"><h2>Trade offer{many ? <> · <TL tid={pr.to} abbr /></> : null}</h2><Nav /></div>
        <p>The <b><TL tid={pr.from} /></b> {pr.ai ? '(computer)' : `(${lg.teams[pr.from].name} – run by a person)`} offer {many ? <>your <b><TL tid={pr.to} /></b></> : 'you'} a trade{pr.note ? <span className="dim"> – {pr.note}</span> : '.'}</p>
        <div className="pop-sides">
          <div><h4>You get</h4><Side lg={lg} xs={pr.fromGives} openPlayer={openPlayer} /></div>
          <div><h4>You give</h4><Side lg={lg} xs={pr.toGives} openPlayer={openPlayer} /></div>
        </div>
        {pr.ai && <p className="dim small-t">{pr.draftAt !== undefined ? `The offer stands until pick No. ${pr.draftAt + 1} is made.` : pr.exp !== undefined ? `The offer stands until day ${pr.exp + 1}.` : 'The offer stands until this stage ends.'}</p>}
        {(bad || closed) && <p className="hint neg">{bad ?? 'Trading is closed right now.'}</p>}
        <div className="dialog-actions">
          <button className="ghost" onClick={() => later(offerKey(pr))} title="Keep it in Trades → Trade offers and answer later">Later</button>
          <button onClick={() => { later(offerKey(pr)); if (pr.to !== lg.userTid) playAs(lg, pr.to); goTrades(); onChange(); }}>Open in Trades</button>
          <button onClick={() => act(false)}>Decline</button>
          <button className="primary" disabled={!!bad || closed} onClick={() => act(true)}>Accept</button>
        </div>
      </div>
      <GlanceTabs lg={lg} pr={pr} openPlayer={openPlayer} key={pr.id} />
      </div></div></div>
    );
  }
  const r = it.r;
  const asCommish = !canVote(lg, r, lg.userTid);
  const doVote = (yes: boolean) => { const res = asCommish ? commissionerDecide(lg, r.id, yes) : run(lg, { t: 'tcVote', id: r.id, yes }); seen.add(reviewKey(lg, r)); keep(); setMsg(res.msg); onChange(); };
  return (
    <div className="overlay center"><div className="dialog trade-pop" role="dialog" aria-label="Trade committee">
      <div className="team-head"><h2>{asCommish ? 'Trade committee – your decision' : 'Trade committee vote'}</h2><Nav /></div>
      <ReviewBody lg={lg} r={r} openPlayer={openPlayer} />
      <div className="dialog-actions">
        <button className="ghost" onClick={() => later(reviewKey(lg, r))}>Later</button>
        <button onClick={() => doVote(false)}>Veto</button>
        <button className="primary" onClick={() => doVote(true)}>Approve</button>
      </div>
    </div></div>
  );
}

function ReviewBody({ lg, r, openPlayer }: any) {
  const vs = voters(lg, r), yesN = vs.filter((t: string) => r.votes[t] === true).length, noN = vs.filter((t: string) => r.votes[t] === false).length;
  return <>
    <p>The <b><TL tid={r.pr.from} /></b> and the <b><TL tid={r.pr.to} /></b> agreed to a trade that looks one-sided, so it needs the committee's approval.</p>
    <div className="pop-sides">
      <div><h4><TL tid={r.pr.from} abbr /> get <span className="dim">· market value {r.mv[0]}</span></h4><Side lg={lg} xs={r.pr.toGives} openPlayer={openPlayer} /></div>
      <div><h4><TL tid={r.pr.to} abbr /> get <span className="dim">· market value {r.mv[1]}</span></h4><Side lg={lg} xs={r.pr.fromGives} openPlayer={openPlayer} /></div>
    </div>
    <p className="dim small-t">Votes: {yesN} for, {noN} against · {vs.length ? `${Math.floor(vs.length / 2) + 1} of ${vs.length} decide` : 'no committee member outside the deal can vote – the commissioner decides'}. If time runs out ({lg.phase === 'regular' ? '3 days' : 'the end of this stage'}), the votes cast decide and a tie lets it through.</p>
  </>;
}

/** Trades screen: trades waiting for the committee; votes for members, a decision for the commissioner. */
export function CommitteePanel({ lg, openPlayer, onDone }: any) {
  const [msg, setMsg] = useState('');
  const list = reviews(lg);
  const past = ((lg as any).reviews ?? []).filter((r: any) => r.done).slice(-8).reverse();
  if (!(lg as any).online && !list.length && !past.length) return null;
  const host = (lg as any).online?.role === 'host';
  const mine = committee(lg).includes(lg.userTid);
  return (
    <div className="panel">
      <h2>Trade committee</h2>
      <p className="note">In an online league a trade between two people that looks one-sided (one side gets half again as much market value, or more) waits for the trade committee. {committee(lg).length ? <>Members: {committee(lg).map((t: string, i: number) => <span key={t}>{i ? ', ' : ''}<TL tid={t} abbr /></span>)}.</> : 'No members yet – the commissioner gives the right under People.'}{mine ? ' You are on it.' : ''} The commissioner can decide any of them at once.</p>
      {list.length ? list.map((r: any) => <div key={r.id} className="review-card">
        <ReviewBody lg={lg} r={r} openPlayer={openPlayer} />
        <div className="def-row">
          {(r.pr.from === lg.userTid || r.pr.to === lg.userTid) && <span className="dim">{committee(lg).includes(lg.userTid) ? "You're on the committee, but you're in this deal, so you don't vote on it." : "Your trade – it waits for the committee's decision."}{!voters(lg, r).length ? ' Nobody else on the committee can vote on it, so the commissioner decides.' : ''}</span>}
          {canVote(lg, r, lg.userTid) && <>
            <span className="dim">{r.votes[lg.userTid] === undefined ? 'Your vote:' : `You voted ${r.votes[lg.userTid] ? 'to approve' : 'to veto'} – change it:`}</span>
            <button className="small primary" onClick={() => { setMsg(run(lg, { t: 'tcVote', id: r.id, yes: true }).msg); onDone(); }}>Approve</button>
            <button className="small" onClick={() => { setMsg(run(lg, { t: 'tcVote', id: r.id, yes: false }).msg); onDone(); }}>Veto</button>
          </>}
          {host && <>
            <button className="small primary host-only" onClick={() => { setMsg(commissionerDecide(lg, r.id, true).msg); onDone(); }}>Approve now (commissioner)</button>
            <button className="small danger host-only" onClick={() => { setMsg(commissionerDecide(lg, r.id, false).msg); onDone(); }}>Veto now (commissioner)</button>
          </>}
        </div>
      </div>) : <p className="note">Nothing waiting.</p>}
      {past.length > 0 && <><h3>Decided</h3><ul className="news">{past.map((r: any, i: number) => <li key={i}><span className="yr">{r.done}</span><span><TL tid={r.pr.from} abbr /> get <Linkify text={describeSide(lg, r.pr.toGives)} />; <TL tid={r.pr.to} abbr /> get <Linkify text={describeSide(lg, r.pr.fromGives)} /> <span className="dim">· {r.by}</span></span></li>)}</ul></>}
      {msg && <p className="ok-msg"><Linkify text={msg} /></p>}
    </div>
  );
}

/** Your team or theirs, as the deal would leave them. */
function GlanceTabs({ lg, pr, openPlayer }: any) {
  const [who, setWho] = useState<'you' | 'them'>('you');
  // on a phone the teams' rosters fold away under one button (on a computer they always show beside the offer)
  const [open, setOpen] = useState(false);
  return (
    <div className={`tp-side ${open ? 'open' : ''}`}>
      <button className="small ghost tp-side-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide rosters ▴' : 'Rosters and payroll ▾'}</button>
      <div className="seg" role="group" aria-label="Team">
        <button className={who === 'you' ? 'on' : ''} onClick={() => setWho('you')}>{lg.teams[pr.to].abbr} <span className="dim">(yours)</span></button>
        <button className={who === 'them' ? 'on' : ''} onClick={() => setWho('them')}>{lg.teams[pr.from].abbr}</button>
      </div>
      {who === 'you'
        ? <Glance lg={lg} tid={pr.to} out={pr.toGives} inn={pr.fromGives} openPlayer={openPlayer} />
        : <Glance lg={lg} tid={pr.from} out={pr.fromGives} inn={pr.toGives} openPlayer={openPlayer} />}
    </div>
  );
}
