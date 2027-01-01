// @ts-nocheck
// New game: the opening roster of the team you point at, before the league exists.
import { useEffect, useState } from 'react';
import { newLeague } from '../league/league';
import { shownOvr } from '../data';
import { ageIn } from '../players';
import { posLabel } from './positions';
import { Logo } from './art';
import { teamPill } from './pickboard';

// the league's opening rosters depend on the season and its seed alone (not on the options below): built once per season
let cache: { key: string; lg: any } | null = null;
function openingOf(start: number, seed: number) {
  const key = `${start}|${seed}`;
  if (cache?.key !== key) cache = { key, lg: newLeague(0, seed, undefined, { start, classMode: 'real' }) };
  return cache.lg;
}

const SHORT = 8;
export function StartRoster({ start, seed, tid, fantasy }: { start: number; seed: number; tid: string; fantasy: boolean }) {
  const [lg, setLg] = useState<any>(null);
  const [all, setAll] = useState(false);
  useEffect(() => { if (!tid) return; let on = true; const h = setTimeout(() => { const l = openingOf(start, seed); if (on) setLg(l); }, 0); return () => { on = false; clearTimeout(h); }; }, [start, seed, !tid]);
  useEffect(() => setAll(false), [tid]);
  const t = lg && lg.season === start ? lg.teams[tid] : null;
  if (!tid) return <aside className="start-roster empty"><div className="sr-box"><p className="dim">Pick a team to see its roster.</p></div></aside>;
  if (!t) return <aside className="start-roster"><div className="sr-box"><p className="dim">Loading the roster…</p></div></aside>;
  const ps = t.roster.map((id: string) => lg.players[id]).filter(Boolean).sort((a: any, b: any) => shownOvr(b.z, b.id) - shownOvr(a.z, a.id));
  const rights = (Object.values(lg.players) as any[]).filter(p => p.stash && p.rights === tid && !p.retired);
  const age = ps.reduce((a: number, p: any) => a + ageIn(p, lg.season), 0) / Math.max(1, ps.length);
  return (
    <aside className={`start-roster ${all ? 'all' : ''}`} aria-label={`${t.name} roster`} aria-live="polite">
      <div className="sr-box" style={{ '--c1': teamPill(lg, tid).background } as any}>
        <h2><Logo t={t} size={34} /><span>{t.name}<small>{ps.length} players · average age {age.toFixed(1)}</small></span></h2>
        {fantasy && <p className="note">With a fantasy draft these players go into the pool.</p>}
        <ul className="sr-list">
          <li className="sr-th"><span>Pos</span><span>Player</span><span>Age</span><span>OVR</span><span title="Contract through">Thru</span></li>
          {ps.map((p: any, i: number) => { const v = shownOvr(p.z, p.id); return (
            <li key={p.id} className={i >= SHORT ? 'sr-more' : ''}>
              <span className="dim">{posLabel(p)}</span>
              <span className="sr-n">{p.name}{p.inj && p.injury > 0 ? <span className="neg" title={`Out: ${p.inj.k}`}> +</span> : null}</span>
              <span className="dim">{ageIn(p, lg.season)}</span>
              <span className={`ovr ${v >= 90 ? 'star' : v >= 80 ? 'good' : v >= 70 ? 'mid' : 'low'} sm`}>{v}</span>
              <span className="dim">{p.contract?.exp ? `’${String(p.contract.exp).slice(2)}` : ''}</span>
            </li>); })}
        </ul>
        {ps.length > SHORT && <button type="button" className="small ghost sr-all" onClick={() => setAll(x => !x)}>{all ? 'Show fewer' : `All ${ps.length} players`}</button>}
        {rights.length > 0 && <p className="sr-rights dim">Draft rights, not in the NBA yet: {rights.map((p: any) => `${p.name} (${posLabel(p)})`).join(', ')}</p>}
      </div>
    </aside>
  );
}
