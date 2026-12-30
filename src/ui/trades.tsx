// @ts-nocheck
// Trade screen: build a proposal with another team and see the AI's answer before sending it.
import { Logo, PFace, colorsOf } from './art';
import { logCommish } from '../league/edits';
import { editorName } from './editplayer';
import { injTime } from '../league/calendar';
import { TL } from './nav';
import { run } from '../league/commands';
import { money, usd } from './money';
import { useEffect, useMemo, useState } from 'react';
import { fitChange } from '../league/tacfit';
import { shownOvr as ovrOf, shownFromRaw, shownFromBpm, seasonInfo } from '../data';
import { ageIn } from '../players';
import { aiResponse, executeTrade, fillRoster, ensurePicks, deadlineDay, pastDeadline, describeAssets, tradeableValue, pickTradeValue, pickUsed, rightOptions, describeRight, rightTradeValue, pickTied } from '../ai/trades';
import { payroll, hardCap } from '../ai/value';
import { isHuman } from '../league/humans';
import { Linkify } from './nav';
import { propose as sendOffer, answer, withdraw, inbox, outbox, proposalProblem, describeSide } from '../league/proposals';
import { tradeRules, findTrades, type FindKind } from '../ai/trades';
import { CommitteePanel } from './tradepop';
import { TradeBlock } from './tradeblock';
import { Pkg, yrsTxt } from './pkg';
import { PotOf } from './potgrade';
import { PosFilter } from './posfilter';
import { posOk, posLabel } from './positions';
import { humans } from '../league/humans';

const pkKey = (p: any) => `${p.season}-${p.round}-${p.orig}`;
const valCls = (v: number) => (v >= 15 ? 'hi' : v >= 5 ? 'mid' : v < 0 ? 'neg' : '');

function Assets({ lg, xs, openPlayer, info }: any) {
  if (!xs.length) return <>nothing</>;
  const meta = (pid: string) => {
    const p = lg.players[pid];
    const v = info?.[pid] ?? (p ? [ovrOf(p.z, p.id), ageIn(p, lg.season)] : null);
    return v ? <span className="dim"> (OVR {v[0]}, age {v[1]})</span> : null;
  };
  return <>{xs.map((x: any, i: number) => <span key={i}>{i ? ', ' : ''}{x.pid
    ? <><button type="button" className="link" onClick={() => openPlayer(x.pid)}>{lg.players[x.pid]?.name ?? x.pid}</button>{meta(x.pid)}</>
    : x.right ? describeRight(lg, x.right) : `${x.pick.season} ${x.pick.round === 1 ? '1st' : '2nd'}-round pick (${lg.teams[x.pick.orig]?.abbr ?? x.pick.orig})`}</span>)}</>;
}

export function Trades({ lg, openPlayer, onDone, seed }: any) {
  ensurePicks(lg);
  const teams = Object.values(lg.teams).filter((t: any) => t.active).sort((a: any, b: any) => a.name.localeCompare(b.name));
  // opened from a player's card: he is on the table – yours to offer, or theirs to get
  const sp = seed ? lg.players[seed] : null;
  const me0 = lg.userTid ?? teams[0].tid;
  const mineSeed = sp && sp.tid === me0;
  const [a, setA] = useState(me0);
  const [b, setB] = useState(sp && !mineSeed && sp.tid ? sp.tid : teams.find((t: any) => t.tid !== me0).tid);
  const [selA, setSelA] = useState<Set<string>>(new Set(mineSeed ? ['p:' + sp.id] : []));
  const [selB, setSelB] = useState<Set<string>>(new Set(sp && !mineSeed && sp.tid ? ['p:' + sp.id] : []));
  const [msg, setMsg] = useState<string | null>(null);

  const assets = (sel: Set<string>, tid: string) => {
    const out: any[] = [];
    for (const k of sel) {
      if (k.startsWith('p:')) { const pid = k.slice(2); if (lg.players[pid]?.tid === tid) out.push({ pid }); }
      else if (k.startsWith('r:')) { const [kind, season, a, b2] = k.slice(2).split('|'); out.push({ right: { kind, season: +season, round: 1, a, b: b2 } }); }
      else { const pk = (lg.picks ?? []).find((p: any) => 'k:' + pkKey(p) === k && p.owner === tid); if (pk) out.push({ pick: { season: pk.season, round: pk.round, orig: pk.orig } }); }
    }
    return out;
  };
  const aGives = assets(selA, a), bGives = assets(selB, b);
  // a person runs the partner: no AI answer – the offer waits in their inbox
  const toHuman = isHuman(lg, b) && b !== a && a === lg.userTid;
  const rule = (aGives.length || bGives.length) && toHuman ? tradeRules(lg, a, b, bGives, aGives) : null;
  const commish = !!lg.commish;
  // your side: your own team (a team you run, if you run several); any team only in commissioner mode
  const own = humans(lg).filter((t: string) => lg.teams[t]?.active);
  const sideA = commish ? teams : teams.filter((t: any) => own.includes(t.tid));
  useEffect(() => { if (!commish && !own.includes(a) && own.length) { setA(own.includes(me0) ? me0 : own[0]); setSelA(new Set()); } }, [commish, me0, own.join()]);
  const ruleAny = (aGives.length || bGives.length) ? tradeRules(lg, a, b, bGives, aGives) : 'Select something first.';
  const [found, setFound] = useState<any[] | null>(null);
  const [scope, setScope] = useState<'all' | 'partner'>('all');
  const [searching, setSearching] = useState(false);
  const [fPos, setFPos] = useState('all');
  const [kind, setKind] = useState<FindKind>('any');
  const [sPos, setSPos] = useState('all');
  const fl = found && (fPos === 'all' ? found : found.filter((r: any) => r.gets.some((x: any) => x.pid && lg.players[x.pid] && posOk(lg.players[x.pid], fPos))));
  const ovs = fl ? fl.filter((r: any) => r.overpay) : [];
  const shown = fl && [...fl.filter((r: any) => !r.overpay).slice(0, 12 - ovs.length), ...ovs];
  const find = () => {
    setSearching(true); setFound(null);
    setTimeout(() => {
      const partner = bGives.length || scope === 'partner' ? b : null;
      setFound(findTrades(lg, a, aGives, bGives, partner, 40, kind));
      setSearching(false);
    }, 30);
  };
  const keyOf = (x: any) => x.pid ? 'p:' + x.pid : 'k:' + pkKey(x.pick);
  useEffect(() => { if (sp?.tid) { find(); setTimeout(() => document.querySelector('.finder')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80); } }, []);
  const load = (r: any) => { setB(r.tid); setSelA(new Set(r.gives.map(keyOf))); setSelB(new Set(r.gets.map(keyOf))); setMsg(null); };
  const force = () => {
    if (ruleAny) return;
    const rec = executeTrade(lg, a, b, bGives, aGives, true);
    rec.desc += ' (commissioner)';
    logCommish(lg, editorName(lg), 'Forced trade', rec.desc, [...aGives, ...bGives].map((x: any) => x.pid).filter(Boolean));
    fillRoster(lg, a); fillRoster(lg, b);
    setSelA(new Set()); setSelB(new Set());
    setMsg(`Trade forced: ${rec.desc}`);
    onDone();
  };
  const reply = (aGives.length || bGives.length) ? (toHuman
    ? { accept: !rule, text: rule ?? `The ${lg.teams[b].name} are run by a person: the offer goes to their inbox and they answer when their team is played.` }
    : aiResponse(lg, a, b, bGives, aGives)) : null;
  const closed = lg.phase === 'playoffs' || (lg.phase === 'regular' && pastDeadline(lg));

  const toggle = (set: Set<string>, setter: any, k: string) => {
    const n = new Set(set); n.has(k) ? n.delete(k) : n.add(k); setter(n); setMsg(null);
  };

  const propose = () => {
    if (!reply?.accept) return;
    if (toHuman) {
      const r = run(lg, { t: 'propose', to: b, gives: aGives, gets: bGives });
      if (r.ok) { setSelA(new Set()); setSelB(new Set()); }
      setMsg(r.msg); onDone(); return;
    }
    if (a === lg.userTid) {
      const r = run(lg, { t: 'trade', partner: b, gives: aGives, gets: bGives });
      if (r.ok) { setSelA(new Set()); setSelB(new Set()); }
      setMsg(r.msg); onDone(); return;
    }
    // acting for another team (no team of your own picked as “your side”)
    const rec = executeTrade(lg, a, b, bGives, aGives, true);
    fillRoster(lg, a); fillRoster(lg, b);
    setSelA(new Set()); setSelB(new Set());
    setMsg(`Trade done: ${rec.desc}`);
    onDone();
  };

  const Side = ({ tid, sel, setSel, label }: any) => {
    const t = lg.teams[tid];
    const players = t.roster.map((pid: string) => lg.players[pid]).filter((p: any) => sel.has('p:' + p.id) || posOk(p, sPos)).sort((x: any, y: any) => ovrOf(y.z, y.id) - ovrOf(x.z, x.id));
    const picks = (lg.picks ?? []).filter((p: any) => p.owner === tid && !pickUsed(lg, p)).sort((x: any, y: any) => x.season - y.season || x.round - y.round);
    const other = tid === a ? b : a;
    const rights = other && lg.teams[other] ? rightOptions(lg, tid, other) : [];
    return (
      <div className="trade-side">
        <h3 className="ts-head" style={{ '--c1': colorsOf(tid, t.abbr)[0] } as any}><Logo t={t} size={30} />{label}</h3>
        <p className="dim">{t.roster.length} players · payroll {Math.round(payroll(lg, tid) * 100)}% of the cap{usd(payroll(lg, tid), lg.season)} · {t.mode === 'allin' ? 'all-in – buying for now' : t.mode === 'tank' ? 'tanking – selling veterans' : t.mode === 'rising' ? 'rising – protecting youth' : t.mode === 'capclear' ? 'clearing salary' : t.mode === 'retool' ? 'retooling – open to side moves' : ({ contend: 'contender', middle: 'middle of the pack', rebuild: 'rebuilding' } as any)[t.strategy]}{hardCap(lg) < Infinity ? ` · ${Math.max(0, Math.round((hardCap(lg) - payroll(lg, tid)) * 100))}% left under the hard cap` : ''}</p>
        <ul className="pick-list">
          {players.map((p: any) => {
            const k = 'p:' + p.id;
            return (
              <li key={k}>
                <label className={sel.has(k) ? 'on' : ''}>
                  <input type="checkbox" id={`tr-${tid}-${p.id}`} checked={sel.has(k)} onChange={() => toggle(sel, setSel, k)} />
                  <span className="tp-face"><PFace lg={lg} p={p} size={30} /></span>
                  <span className="tp-name"><button type="button" className="link" onClick={e => { e.preventDefault(); e.stopPropagation(); openPlayer(p.id); }} title="Player card">{p.name}</button></span>
                  <span className="tp-meta">{posLabel(p)} · age {ageIn(p, lg.season)} · OVR {ovrOf(p.z, p.id)} · pot. <PotOf p={p} s={lg.season} /> · {money(p.contract.sal, lg.season)}, {yrsTxt(lg, p.contract)} (’{String(p.contract.exp).slice(2)}){b && lg.teams[b] ? <> · <span className={`tv ${valCls(tradeableValue(lg, p, b))}`} title={`How much the ${lg.teams[b].name} value this player in a trade (production minus salary cost)`}>value {tradeableValue(lg, p, b).toFixed(1)}</span></> : null}</span>
                </label>
              </li>
            );
          })}
          {picks.map((p: any) => {
            const k = 'k:' + pkKey(p);
            return (
              <li key={k}>
                <label className={`pick ${sel.has(k) ? 'on' : ''}`}>
                  <input type="checkbox" id={`tr-${tid}-${pkKey(p)}`} checked={sel.has(k)} onChange={() => toggle(sel, setSel, k)} />
                  <span className="tp-name">{p.season} {p.round === 1 ? '1st' : '2nd'}-round pick</span>
                  <span className="tp-meta">{p.orig === tid ? 'own' : `from ${lg.teams[p.orig]?.abbr ?? p.orig}`}{pickTied(lg, p) ? ' · tied up in a swap right' : ''}{b && lg.teams[b] ? <> · <span className="tv" title={`How much the ${lg.teams[b].name} value this pick`}>value {pickTradeValue(lg, p, b).toFixed(1)}</span></> : null}</span>
                </label>
              </li>
            );
          })}
          {rights.map((r: any) => {
            const k = `r:${r.kind}|${r.season}|${r.a}|${r.b}`;
            return (
              <li key={k}>
                <label className={`pick ${sel.has(k) ? 'on' : ''}`}>
                  <input type="checkbox" id={`tr-${tid}-${k}`} checked={sel.has(k)} onChange={() => toggle(sel, setSel, k)} />
                  <span className="tp-name">{r.kind === 'swap' ? `${r.season} swap right` : `${r.season} less favourable 1st`}</span>
                  <span className="tp-meta">{r.kind === 'swap' ? `${lg.teams[other]?.abbr} may swap their ${lg.teams[r.a]?.abbr} 1st for this team's ${lg.teams[r.b]?.abbr} 1st if it lands higher` : `the worse of this team's ${lg.teams[r.a]?.abbr} and ${lg.teams[r.b]?.abbr} 1sts`}{b && lg.teams[b] ? <> · <span className="tv" title={`How much the ${lg.teams[b].name} value this right`}>value {rightTradeValue(lg, r, b).toFixed(1)}</span></> : null}</span>
                </label>
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  // the deal on the table: what each side sends, as cards, salaries and the partner's answer
  const DealBoard = () => {
    const col = (xs: any[], tid: string) => <div className="db-col">
      {!xs.length ? <span className="dim small-t">nothing yet – tick players or picks below</span> : xs.map((x: any, i: number) => { const p = x.pid && lg.players[x.pid];
        return p ? <button key={i} className="db-card" onClick={() => openPlayer(p.id)}><PFace lg={lg} p={p} size={40} /><span><b>{p.name}</b><br /><span className="small-t">{posLabel(p)} · {ageIn(p, lg.season)} · OVR {ovrOf(p.z, p.id)} · {money(p.contract.sal, lg.season)}</span></span></button>
          : <span key={i} className="db-card pick"><span className="db-pick">🎟</span><span className="small-t">{describeAssets(lg, [x])}</span></span>; })}
      </div>;
    if (!aGives.length && !bGives.length) return <div className="db empty"><span className="dim">Pick what each team sends – the deal builds here.</span></div>;
    const sal = (xs: any[]) => xs.reduce((s: number, x: any) => s + (x.pid ? lg.players[x.pid].contract.sal : 0), 0);
    return <div className={`db ${reply ? (reply.accept ? 'yes' : 'no') : ''}`}>
      <div className="db-side"><span className="db-k">{lg.teams[a].abbr} send · {money(sal(aGives), lg.season)}</span>{col(aGives, a)}</div>
      <div className="db-mid">{reply ? <span className={`db-verdict ${reply.accept ? 'yes' : 'no'}`}>{reply.accept ? '✓ Deal' : '✗ No deal'}</span> : <span className="tr-swap">⇄</span>}</div>
      <div className="db-side"><span className="db-k">{lg.teams[b].abbr} send · {money(sal(bGives), lg.season)}</span>{col(bGives, b)}</div>
    </div>;
  };
  const trades = (lg.trades ?? []).slice().reverse();
  const inc = inbox(lg, lg.userTid), out = outbox(lg, lg.userTid);
  const reply2 = (id: number, yes: boolean) => { const r = run(lg, { t: 'answer', id, yes }); setMsg(r.msg); onDone(); };
  return (
    <div className="col">
      {(inc.length > 0 || out.length > 0) && <div className="panel accent">
        <h2>Trade offers{inc.length ? ` · ${inc.length} for you` : ''}</h2>
        {inc.length > 0 && <ul className="news">{inc.map((pr: any) => {
          const bad = proposalProblem(lg, pr);
          return <li key={pr.id}><span className="yr"><TL tid={pr.from} abbr /></span><span>
            The {lg.teams[pr.from].name} offer a trade{humans(lg).length > 1 ? <> to the <TL tid={pr.to} /></> : null}.
            {pr.note ? <span className="dim"> {pr.note}</span> : null}
            <div className="pop-sides"><div><h4>You get</h4><Pkg lg={lg} xs={pr.fromGives} openPlayer={openPlayer} /></div><div><h4>You give</h4><Pkg lg={lg} xs={pr.toGives} openPlayer={openPlayer} /></div></div>{pr.ai ? <span className="dim small-t"> {pr.exp !== undefined ? `Stands until day ${pr.exp}.` : 'Stands until this stage ends.'}</span> : null}
            {bad ? <span className="dim"> {bad}</span> : null}{' '}
            <button className="small primary" disabled={!!bad || closed} onClick={() => reply2(pr.id, true)}>Accept</button>{' '}
            <button className="small" onClick={() => reply2(pr.id, false)}>Decline</button></span></li>;
        })}</ul>}
        {out.length > 0 && <><p className="dim">Your offers waiting for an answer:</p><ul className="news">{out.map((pr: any) => <li key={pr.id}><span className="yr"><TL tid={pr.to} abbr /></span><span>
          <div className="pop-sides"><div><h4>You give</h4><Pkg lg={lg} xs={pr.fromGives} openPlayer={openPlayer} /></div><div><h4>You get</h4><Pkg lg={lg} xs={pr.toGives} openPlayer={openPlayer} /></div></div>{' '}
          <button className="small" onClick={() => { run(lg, { t: 'withdrawProposal', id: pr.id }); setMsg('Offer withdrawn.'); onDone(); }}>Withdraw</button></span></li>)}</ul></>}
      </div>}
      <CommitteePanel lg={lg} openPlayer={openPlayer} onDone={onDone} />
      <div className="panel">
        <h2>Trade proposal</h2>
        <p className="note">{closed ? (lg.phase === 'playoffs' ? 'Trading is closed during the playoffs.' : 'This season\'s trade deadline has passed. Trading reopens on draft day.') : lg.phase === 'regular' ? `Trade deadline: day ${deadlineDay(lg) + 1} of the season (today is day ${lg.day + 1}).` : lg.phase === 'draft' ? 'Draft day: picks can be traded until they are used – move up or down the board.' : 'Offseason: trading is open.'} AI teams trade among themselves; with your team they only trade when you propose.{lg.humans?.length > 1 ? ' Offers to another person\'s team wait for their answer.' : ''}</p>
        <div className="tr-vs">{[a, b].map((tid: string, i: number) => { const t = lg.teams[tid]; const [c1, c2] = colorsOf(tid, t.abbr); return (
          <div key={tid} className={`tr-team ${i ? 'r' : ''}`} style={{ '--c1': c1, '--c2': c2 } as any}>
            <Logo t={t} size={58} />
            <div>{i === 0 ? (sideA.length > 1 ? <select id="trade-a" className="tr-sel" aria-label="Your side" value={a} onChange={e => { setA(e.target.value); setSelA(new Set()); if (e.target.value === b) setB(teams.find((t: any) => t.tid !== e.target.value).tid); }}>
                {sideA.map((t: any) => <option key={t.tid} value={t.tid}>{t.name}</option>)}
              </select> : <b id="trade-a">{t.name}</b>)
              : <select id="trade-b" className="tr-sel" aria-label="Trade partner" value={b} onChange={e => { setB(e.target.value); setSelB(new Set()); }}>
                {teams.filter((t: any) => t.tid !== a).map((t: any) => <option key={t.tid} value={t.tid}>{t.name}</option>)}
              </select>}<br /><span className="small-t">{t.w}–{t.l} · payroll {Math.round(payroll(lg, tid) * 100)}% · {t.roster.length} players</span></div>
          </div>); })}
          <span className="tr-swap">⇄</span>
        </div>
        <DealBoard />
        <div className="def-row"><span className="dim">Show players at:</span><PosFilter value={sPos} onChange={setSPos} /></div>
        <div className="trade-grid">
          {Side({ tid: a, sel: selA, setSel: setSelA, label: `${lg.teams[a].abbr} send` })}
          {Side({ tid: b, sel: selB, setSel: setSelB, label: `${lg.teams[b].abbr} send` })}
        </div>
        {a === lg.userTid && (aGives.some((x: any) => x.pid) || bGives.some((x: any) => x.pid)) && <TradeTacImpact lg={lg} tid={a} out={aGives.filter((x: any) => x.pid).map((x: any) => x.pid)} inn={bGives.filter((x: any) => x.pid).map((x: any) => x.pid)} />}
        <div className={`verdict ${reply ? (reply.accept ? 'yes' : 'no') : ''}`}>
          {reply ? <>
            <p><b>{reply.text}</b></p>
            <div className="pop-sides"><div><h4>{lg.teams[a].abbr} get</h4><Pkg lg={lg} xs={bGives} openPlayer={openPlayer} /></div><div><h4>{lg.teams[a].abbr} give</h4><Pkg lg={lg} xs={aGives} openPlayer={openPlayer} /></div></div>
            <p className="dim">Salaries: {lg.teams[a].abbr} send {money(aGives.reduce((s: number, x: any) => s + (x.pid ? lg.players[x.pid].contract.sal : 0), 0), lg.season)}, receive {money(bGives.reduce((s: number, x: any) => s + (x.pid ? lg.players[x.pid].contract.sal : 0), 0), lg.season)}</p>
          </> : <><p className="dim">Tick players or picks on both sides: the other GM's answer appears here.</p><details className="explain"><summary>What does “value” mean?</summary><p className="note">How much the partner GM values an asset: what it brings on the court over the next few years (a star is worth far more than two average players) minus what it costs. A cheap deal or a rookie contract adds value, an overpaid one subtracts it. A pick is the expected rookie at that slot on a cheap deal.</p></details></>}
          <div className="def-row">
            <button className="primary" disabled={!reply?.accept || closed} onClick={propose}>{toHuman ? 'Send offer' : 'Propose trade'}</button>
            {commish && <button className="danger host-only" disabled={!!ruleAny || closed} title={ruleAny ?? 'Execute this trade whatever the teams think'} onClick={force}>Force trade (commissioner)</button>}
          </div>
          <label className="commish host-only"><input type="checkbox" checked={commish} onChange={e => { lg.commish = e.target.checked; onDone(); }} /> Commissioner mode – execute any trade between any two teams, accepted or not (cap and roster rules still apply)</label>
        </div>
        <div className="finder">
          <h3>Trade finder</h3>
          <p className="note">Tick what you would give, what you want, or both: the finder looks for deals the other GM accepts.</p>
          <details className="explain"><summary>How the finder works</summary><p className="note">Tick what {lg.teams[a].abbr} would give, what {lg.teams[a].abbr} want, or both – the finder looks for deals the other GM accepts and that are worth about as much as what you put in. When you want someone, it also shows what it would take if you are willing to overpay. When nobody pays a fair price for what you offer, you still see what teams would really do: a <b>Lowball</b> (the most they would give) or a <b>Salary dump</b> (what it costs to move a contract nobody wants). “Any return” can be narrowed to young players, picks, win-now players or cap relief – the GMs judge your players the same either way. “Load” puts the deal into the proposal above.</p></details>
          <div className="def-row">
            <select aria-label="Where to look" value={scope} onChange={e => setScope(e.target.value as any)} disabled={bGives.length > 0}>
              <option value="all">All teams</option>
              <option value="partner">Only {lg.teams[b].name}</option>
            </select>
            <select aria-label="What you want back" title="What kind of return to look for. It changes only what the finder tries – each GM still values your players as always and says yes only if the deal is worth it to him." value={kind} onChange={e => setKind(e.target.value as FindKind)}>
              <option value="any">Any return</option>
              <option value="young">Young players (23 or under)</option>
              <option value="picks">Draft picks</option>
              <option value="now">Win-now players (OVR 76+)</option>
              <option value="cap">Cap relief (much less salary back)</option>
            </select>
            <button className="primary" disabled={searching || (!aGives.length && !bGives.length)} onClick={find}>{searching ? 'Searching…' : 'Find trades'}</button>
          </div>
          {found && found.length > 0 && <div className="def-row"><span className="dim">Players you get at:</span><PosFilter value={fPos} onChange={setFPos} /></div>}
          {shown && (shown.length ? <div className="tbl-wrap"><table className="tbl finder-tbl">
            <thead><tr><th className="l">Partner</th><th className="l" title="Each player: position, age, OVR, potential (scouts), salary, contract">{lg.teams[a].abbr} get <span className="dim small-t">pos · age · OVR · pot. · salary · contract</span></th><th className="l">{lg.teams[a].abbr} give</th><th title="Market value received vs given">Value</th><th></th></tr></thead>
            <tbody>{shown.map((r: any, i: number) => <tr key={i} className={r.overpay ? 'overpay' : r.lowball || r.dump ? 'lowball' : ''}>
              <td className="l"><TL tid={r.tid} abbr />{r.lowball && <div><span className="chip tiny warn" title="Nobody pays what he is worth – this is the most this team would really give. Yours to take or leave.">Lowball</span></div>}{r.dump && <div><span className="chip tiny" title="Nobody wants this contract as it is: they take him only with a sweetener (the cheapest that works).">Salary dump</span></div>}{r.overpay && <div><span className="chip tiny warn" title="They would take it – but you give far more than the market says it is worth. Sometimes that is the price of getting your man.">Overpay</span></div>}</td>
              <td className="l"><Pkg lg={lg} xs={r.gets} openPlayer={openPlayer} compact /></td>
              <td className="l"><Pkg lg={lg} xs={r.gives} openPlayer={openPlayer} compact /></td>
              <td>{r.getV.toFixed(1)} / {r.giveV.toFixed(1)}</td>
              <td><button className="small" onClick={() => load(r)}>Load</button></td>
            </tr>)}</tbody>
          </table></div> : <p className="note">{found.length ? 'No deal found brings back a player at that position – pick another position or All.' : kind !== 'any' && !bGives.length ? 'No GM would give that kind of return for it – they judge your players as always, and for this one nobody finds it worth paying that way. Try another kind of return or “Any return”.' : 'No team would accept a deal like that. Add more, pick something else, or widen the search to all teams.'}</p>)}
        </div>
        {msg && <p className="ok-msg">{msg}</p>}
      </div>
      {lg.phase !== 'fantasy' && <AskedOut lg={lg} openPlayer={openPlayer} mine={own} offer={(tid: string, pid: string) => { setB(tid); setSelA(new Set()); setSelB(new Set(['p:' + pid])); setMsg(null); try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch { /* */ } }} />}
      {lg.phase !== 'fantasy' && <TradeBlock lg={lg} openPlayer={openPlayer} onDone={onDone} offer={(tid: string, pid: string) => { setA(me0); setB(tid); setSelA(new Set()); setSelB(new Set(['p:' + pid])); setMsg(null); try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch { /* */ } }} />}
      <div className="panel">
        <h2>Trade history</h2>
        {trades.length ? (
          <ul className="news">
            {trades.slice(0, 80).map((t: any, i: number) => <li key={i}><span className="yr">{t.s}</span><span>{t.user && <span className="chip tiny">yours</span>} <b><TL tid={t.a} abbr /></b> get <Assets lg={lg} xs={t.aGets} openPlayer={openPlayer} info={t.info ?? (t.s === lg.season ? undefined : {})} />; <b><TL tid={t.b} abbr /></b> get <Assets lg={lg} xs={t.bGets} openPlayer={openPlayer} info={t.info ?? (t.s === lg.season ? undefined : {})} />.{t.mv ? <span className="dim" title="Neutral market value of what each side got, at the time of the trade"> · market value {t.mv[0]} / {t.mv[1]}</span> : null}</span></li>)}
          </ul>
        ) : <p className="note">No trades yet.</p>}
      </div>
    </div>
  );
}

/** Players who have asked their team for a trade: they will not extend or re-sign there, so their teams listen. */
function AskedOut({ lg, openPlayer, offer, mine }: any) {
  const [pos, setPos] = useState('all');
  const rows = Object.values(lg.players).filter((p: any) => p.tid && !p.retired && p.treq && p.treq.tid === p.tid && lg.teams[p.tid]?.active && posOk(p, pos))
    .sort((x: any, y: any) => ovrOf(y.z, y.id) - ovrOf(x.z, x.id)) as any[];
  const all = Object.values(lg.players).filter((p: any) => p.tid && !p.retired && p.treq && p.treq.tid === p.tid).length;
  return <div className="panel">
    <div className="team-head"><h2>Asked for a trade</h2>{all > 0 && <PosFilter value={pos} onChange={setPos} />}</div>
    <p className="note">Players who have told their team they want out. They will not extend or re-sign there, so their teams are more willing to move them – often for less than they are worth.</p>
    {rows.length ? <div className="tbl-wrap"><table className="tbl">
      <thead><tr><th className="l">Player</th><th className="l">Team</th><th>Pos</th><th>Age</th><th>OVR</th><th>Pot.</th><th>Salary</th><th className="l">Contract</th><th title="Season he asked">Asked</th><th></th></tr></thead>
      <tbody>{rows.map((p: any) => <tr key={p.id}>
        <td className="l"><button className="link" onClick={() => openPlayer(p.id)}>{p.name}</button>{p.injury > 0 && <span className="inj" title={injTime(lg, p)?.long}> out {injTime(lg, p)?.short ?? p.injury}</span>}</td>
        <td className="l"><TL tid={p.tid} abbr /></td><td className="dim">{posLabel(p)}</td><td>{ageIn(p, lg.season)}</td><td><b>{ovrOf(p.z, p.id)}</b></td><td><PotOf p={p} s={lg.season} /></td>
        <td>{money(p.contract?.sal ?? 0, lg.season)}</td><td className="l dim">{p.contract ? `${yrsTxt(lg, p.contract)} (’${String(p.contract.exp).slice(2)})` : '–'}</td><td className="dim">{p.treq.s}</td>
        <td>{mine.includes(p.tid) ? <span className="chip tiny">yours</span> : <button className="small" onClick={() => offer(p.tid, p.id)}>Make an offer</button>}</td>
      </tr>)}</tbody>
    </table></div> : <p className="note">{all ? 'Nobody at that position.' : 'Nobody has asked for a trade right now.'}</p>}
  </div>;
}

/** How the trade changes the way your tactics suit your best five: your choices before → after, and what else opens up. */
function TradeTacImpact({ lg, tid, out, inn }: any) {
  const ch = useMemo(() => { const r = lg.teams[tid].roster; try { return fitChange(lg, r, [...r.filter((x: string) => !out.includes(x)), ...inn]); } catch { return []; } }, [lg, tid, out.join(), inn.join()]);
  if (!ch.length) return null;
  const choice = lg.teams[tid].mgmt?.choice ?? {};
  const mine = ch.filter((x: any) => choice[x.g] === x.o);
  const mark = (v: number) => v >= 1.2 ? '▲▲' : v >= 0.6 ? '▲' : v <= -1.2 ? '▼▼' : v <= -0.6 ? '▼' : '·';
  const opens = [...ch].filter((x: any) => choice[x.g] !== x.o && x.d >= 0.4 && x.a >= 0.6).sort((p: any, q: any) => q.d - p.d).slice(0, 3);
  const moved = mine.filter((x: any) => Math.abs(x.d) >= 0.15);
  if (!moved.length && !opens.length) return <p className="note">Your tactics: the trade does not change how they suit your best five.</p>;
  return (
    <div className="trade-tac note">
      <b>Your tactics after the trade:</b>{' '}
      {moved.length ? moved.map((x: any) => <span key={x.g} className={`chip ${x.d > 0 ? 'pos-chip' : 'neg-chip'}`} title={x.gt}>{x.t} {mark(x.b)} → {mark(x.a)}</span>) : <span className="dim">your choices suit the team as before</span>}
      {opens.length > 0 && <> · <span className="dim">would suit you more:</span> {opens.map((x: any) => <span key={x.g + x.o} className="chip" title={x.gt}>{x.t} {mark(x.a)}</span>)}</>}
    </div>
  );
}
