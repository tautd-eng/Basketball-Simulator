// @ts-nocheck
// The draft board beside a draft room: every pick in order, in the team colours – who was taken,
// who is on the clock, and who picks next. Used by the real draft and the fantasy draft.
import { TL } from './nav';
import { useEffect, useRef, useState } from 'react';
import { posLabel, natural } from './positions';
import { colorsOf, Logo, PFace } from './art';
import { shownOvr } from '../data';
import { ageIn } from '../players';
import { onlineCtx } from '../online/sync';
import { isHuman, humans } from '../league/humans';

const lum = (hex: string) => { const n = parseInt((hex || '#888888').slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
/** the team's colours as a readable pill: primary background, the secondary (or white/black) for the text */
export function teamPill(lg: any, tid: string) {
  const t = lg.teams[tid];
  const [a, b] = colorsOf(tid, t?.abbr);
  const fg = Math.abs(lum(a) - lum(b)) > 0.35 ? b : lum(a) > 0.55 ? '#111' : '#fff';
  return { background: a, color: fg, borderColor: b };
}

/** Who runs a human team: the online member's name, the name given in “My teams”, or just “You”. */
export function ownerName(lg: any, tid: string): string | null {
  if (!isHuman(lg, tid)) return null;
  const m = onlineCtx()?.members?.find((x: any) => x.tid === tid);
  if (m?.name) return m.name;
  const n = lg.humanNames?.[tid];
  if (n && n.trim()) return n.trim();
  return onlineCtx() || Object.values(lg.humanNames ?? {}).some((x: any) => x && x.trim()) ? 'User' : 'You';   // one person with several teams: still "You"
}

export interface BoardSlot { n: number; round: number; tid: string; via?: string; pid?: string }

/** The whole draft as a board; `at` is the index of the pick on the clock (−1 when done). */
export function PickBoard({ lg, slots, at, openPlayer, title = 'Draft board', showOvr = true, note }: any) {
  const box = useRef<HTMLDivElement>(null);
  // keep the pick on the clock in view (a little below the top, so the last picks show above it)
  useEffect(() => {
    const el = box.current?.querySelector('.pb-row.clock') as HTMLElement | null;
    if (el && box.current) box.current.scrollTo({ top: Math.max(0, el.offsetTop - box.current.offsetTop - 110), behavior: 'smooth' });
  }, [at]);
  const rounds = [...new Set(slots.map((s: BoardSlot) => s.round))];
  const taken = slots.filter((s: BoardSlot) => s.pid).length;
  return (
    <div className="panel pick-board">
      <div className="team-head"><h2>{title}</h2><span className="dim">{taken} / {slots.length} picks</span></div>
      {note}
      <div className="pb-scroll" ref={box}>
        {rounds.map(r => (
          <div key={r} className="pb-round">
            {rounds.length > 1 && <div className="pb-rh">Round {r}</div>}
            {slots.filter((s: BoardSlot) => s.round === r).map((s: BoardSlot, i: number) => {
              const idx = slots.indexOf(s);
              const p = s.pid ? lg.players[s.pid] : null;
              const clock = idx === at;
              const st = teamPill(lg, s.tid);
              const who = ownerName(lg, s.tid);
              return (
                <div key={s.n} className={`pb-row ${p ? 'done' : clock ? 'clock' : 'next'} ${who ? 'human' : ''} ${s.tid === lg.userTid ? 'mine' : ''}`} style={{ borderLeftColor: st.background }}>
                  <span className="pb-n">{s.n}</span>
                  <span className="pb-team" style={{ background: st.background, color: st.color }} title={lg.teams[s.tid]?.name}>{lg.teams[s.tid]?.abbr}</span>
                  <span className="pb-what">
                    {p ? <><button className="link" onClick={() => openPlayer(p.id)}>{p.name}</button> <span className="dim">{posLabel(p)}{showOvr ? ` · ${shownOvr(p.z, p.id)}` : ''}</span></>
                      : clock ? <b className="pb-otc">On the clock</b>
                      : <span className="dim"><TL tid={s.tid} /></span>}
                    {s.via && <span className="dim small-t"> via {lg.teams[s.via]?.abbr}</span>}
                  </span>
                  {who ? <span className="pb-user" title={`${lg.teams[s.tid]?.name} – run by ${who}`}>{who}</span> : <span />}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** A banner for the team on the clock, in its colours. */
export function OnClock({ lg, tid, pick, round, mine, via }: any) {
  if (!tid) return null;
  const st = teamPill(lg, tid);
  return (
    <div className={`otc-banner ${mine ? 'mine' : ''}`} style={{ background: st.background, color: st.color }}>
      <span className="otc-logo"><Logo t={lg.teams[tid]} size={46} /></span>
      <span className="otc-main"><b>No. {pick}</b>{round ? ` · round ${round}` : ''} – <TL tid={tid} />{via ? <> (via <TL tid={via} abbr />)</> : ''}</span>
      <span className="otc-tag">{mine ? 'You are on the clock' : ownerName(lg, tid) ? `${ownerName(lg, tid)} is on the clock` : 'On the clock'}</span>
    </div>
  );
}

/**
 * Beside the draft room: the roster of the team on the clock – who it has at each spot (best first), so you can see
 * what it needs; players it holds the rights to (still abroad) under it.
 */
export function ClockRoster({ lg, tid, openPlayer, ageSeason, mine }: any) {
  if (!tid || !lg.teams[tid]) return null;
  const t = lg.teams[tid];
  const ps = t.roster.map((id: string) => lg.players[id]).filter(Boolean).sort((a: any, b: any) => shownOvr(b.z, b.id) - shownOvr(a.z, a.id));
  const rights = (Object.values(lg.players) as any[]).filter(p => p.stash && p.rights === tid && !p.retired);
  const SL = ['PG', 'SG', 'SF', 'PF', 'C'];
  const at = SL.map((_, i) => ps.filter((p: any) => natural(p) === i + 1));
  const thin = at.map((xs, i) => xs.filter((p: any) => shownOvr(p.z, p.id) >= 70).length === 0 ? SL[i] : null).filter(Boolean);
  const st = teamPill(lg, tid);
  return (
    <div className="panel clock-roster">
      <h2 className="cr-head"><Logo t={t} size={28} /> {mine ? 'Your roster' : <><TL tid={tid} /> roster</>} <span className="dim small-t">{ps.length} players</span></h2>
      <div className="cr-pos">{SL.map((l, i) => <span key={l} className={`chip tiny ${thin.includes(l) ? 'cr-thin' : ''}`} title={at[i].map((p: any) => p.name).join(', ') || 'nobody'}>{l} {at[i].length}</span>)}
        {thin.length > 0 && <span className="dim small-t">thin at {thin.join(', ')}</span>}</div>
      <ul className="cr-list"><li className="cr-th dim small-t"><span>Pos</span><span>Player</span><span>Age</span><span className="cr-ovr">OVR</span><span title="Contract through">Thru</span></li>{ps.map((p: any) => (
        <li key={p.id} style={{ '--c1': st.background } as any}>
          <span className="cr-pos1">{posLabel(p)}</span>
          <button className="link" onClick={() => openPlayer?.(p.id)}>{p.name}</button>
          <span className="dim small-t">{ageIn(p, ageSeason ?? lg.season)}</span>
          <span className="cr-ovr">{shownOvr(p.z, p.id)}</span>
          <span className="dim small-t">{p.contract?.exp ? `’${String(p.contract.exp).slice(2)}` : ''}</span>
        </li>
      ))}</ul>
      {rights.length > 0 && <p className="note">Rights (abroad): {rights.map((p: any, i: number) => <span key={p.id}>{i ? ', ' : ''}<button className="link" onClick={() => openPlayer?.(p.id)}>{p.name}</button> <span className="dim">{posLabel(p)}</span></span>)}</p>}
    </div>
  );
}

/** Draft rooms take the whole screen; the boards slide in from the right on demand (remembered in this browser). */
export function useBoards(): [boolean, () => void] {
  // open by default on a wide screen (there is room beside the list), closed on a phone; the choice is remembered
  const [open, setOpen] = useState(() => { try { const v = localStorage.getItem('draftBoards'); return v ? v === '1' : window.innerWidth >= 1400; } catch { return false; } });
  return [open, () => setOpen(o => { try { localStorage.setItem('draftBoards', o ? '0' : '1'); } catch { /* ignore */ } return !o; })];
}
export function BoardsToggle({ open, toggle }: any) {
  return <button className={`boards-toggle ${open ? 'on' : ''}`} onClick={toggle} aria-expanded={open}>{open ? 'Hide boards ▸' : '◂ Draft board'}</button>;
}

/** With the boards closed: a strip with the last picks and who picks next, always in view. */
export function PickTicker({ lg, slots, at, openPlayer, open }: any) {
  const lo = Math.max(0, (at < 0 ? slots.length : at) - 3);
  const show = slots.slice(lo, lo + 7);
  return (
    <div className="pick-ticker" role="list" aria-label="Last picks and next picks">
      {show.map((s: BoardSlot) => {
        const idx = slots.indexOf(s), p = s.pid ? lg.players[s.pid] : null, st = teamPill(lg, s.tid), who = ownerName(lg, s.tid);
        return (
          <div key={s.n} role="listitem" className={`pt-item ${p ? 'done' : idx === at ? 'clock' : 'next'} ${who ? 'human' : ''}`} style={{ borderTopColor: st.background }}>
            <span className="pt-top"><span className="pb-n">{s.n}</span><Logo t={lg.teams[s.tid]} size={20} /><span className="pb-team" style={{ background: st.background, color: st.color }}>{lg.teams[s.tid]?.abbr}</span>{who ? <span className="pb-user">{who}</span> : null}</span>
            <span className="pt-what">{p ? <span className="pt-pl"><PFace lg={lg} p={p} size={26} /><button className="link" onClick={() => openPlayer(p.id)}>{p.name}</button></span> : idx === at ? <b className="pb-otc">On the clock</b> : <span className="dim">next</span>}</span>
          </div>
        );
      })}
      <button className="ghost small pt-all" onClick={open}>Full board ▸</button>
    </div>
  );
}
