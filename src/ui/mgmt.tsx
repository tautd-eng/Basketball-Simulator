// @ts-nocheck
import { startingFive } from './preview';
import { Logo, PFace, colorsOf } from './art';
import { capNow, staRating } from '../athletic';
import { download } from './export';
// Team management – only for the user's team: the rotation (automatic, with how deep and how much the young
// play, or minutes by hand), the tactical set-up, and contract extensions.
import { htDiff } from './units';
import { SLOTS, slotsOf, natural, posLabel } from './positions';
import { useMemo, useState } from 'react';
import { K } from '../data';
import { run } from '../league/commands';
import { TL, useNavState } from './nav';
import { shownOvr as ovrOf, bpmOf } from '../data';
import { ageIn } from '../players';
import { rotationPreview, fitNorms } from '../league/league';
import { extendable } from '../league/extensions';
import { ExtensionBox } from './player';
import { extensionNeed, preferredYears } from '../league/prefs';
import { TeamSalary } from './salaries';
import { RoleCell } from './roles';
import { readSheet } from './xlsx';
import { importRotations, rotationTemplate, ImportReport } from '../league/rotimport';
import { humans, isHuman } from '../league/humans';
import { posNum, prep, tacTraits, fitZ, offFit, defFit, holeSize, weakSpots } from '../engine/game';

const DEF = () => ({ mode: 'auto', depth: 10, youth: 0, minutes: {}, tac: { pace: 0, three: 0, crash: 0, press: 0 } });
export const mgmtOf = (lg: any) => { const t = lg.teams[lg.userTid]; return (t.mgmt ??= DEF()); };

import { GROUPS, SYSTEMS, tacFrom, defaultChoice, famOf, FAM } from '../league/tactics';
import { teamChem, chemOfPlayer, tenureOf } from '../league/chemistry';
import { seasonGames } from '../league/league';
export { GROUPS, SYSTEMS, tacFrom };
export { natural as naturalSlot };

export function TeamMgmt({ lg, openPlayer, onChange }: any) {
  const [sec, setSec] = useNavState<'rot' | 'pos' | 'mm' | 'tac' | 'ext'>('mgmt.sec', 'rot');
  if (!lg.userTid) return <div className="panel"><h2>Team management</h2><p className="note">Pick a team to run in the settings – then its rotation, tactics and contracts are yours to manage.</p></div>;
  const t = lg.teams[lg.userTid];
  // every change to the team's settings goes out as one command (online: to the host)
  const changed = () => { run(lg, { t: 'mgmt', mgmt: mgmtOf(lg) }); onChange(); };
  const nExt = t.roster.filter((pid: string) => extendable(lg, lg.players[pid])).length;
  const G = seasonGames(lg), ov = (p: any) => ovrOf(p.z, p.id);
  const chem = teamChem(lg, t.tid, G, ov);
  const act = Object.values(lg.teams).filter((x: any) => x.active !== false) as any[];
  const chemAvg = act.reduce((a: number, x: any) => a + teamChem(lg, x.tid, G, ov), 0) / Math.max(1, act.length);
  const ch0: Record<string, string> = mgmtOf(lg).choice ?? {};
  const used = GROUPS.filter(g => (!g.from || lg.season >= g.from)).map(g => { const k = ch0[g.k] ?? defaultChoice(g); const o = g.opts.find(x => x.k === k); return o && Object.keys(o.v).length ? famOf(t.fam, g.k, k) : null; }).filter((f): f is number => f != null);
  const know = used.length ? used.reduce((a, b) => a + b, 0) / used.length : 1;
  const learning = used.filter(f => f < 0.999).length;
  return (
    <div className="col">
      <div className="panel accent">
        <div className="mg-head th-hero" style={{ '--c1': colorsOf(t.tid, t.abbr)[0], '--c2': colorsOf(t.tid, t.abbr)[1] } as any}>
          <span className="th-logo"><Logo t={t} size={56} /></span>
          <div className="th-main"><span className="dash-kicker">Team management</span><h2 className="th-name-h"><TL tid={t.tid} /></h2><span className="small-t">{t.w}–{t.l} · {t.roster.length} players</span></div>
          <div className="mg-meters">
            <button className={`mg-meter ${chem >= chemAvg + 0.1 ? 'pos' : chem <= chemAvg - 0.1 ? 'neg' : ''}`} onClick={() => setSec('rot')} title="How long the rotation has played together for this team: a season gets a player 70% of the way, two seasons all of it.">
              <span className="th-k">Chemistry</span><b>{Math.round(chem * 100)}%</b><span className="mg-bar"><i style={{ width: `${chem * 100}%` }} /><em style={{ left: `${chemAvg * 100}%` }} /></span><span className="th-sub">league avg {Math.round(chemAvg * 100)}%</span></button>
            <button className={`mg-meter ${know >= 0.95 ? 'pos' : know < 0.6 ? 'neg' : ''}`} onClick={() => setSec('tac')} title="How well the team knows the tactics you have picked. A new option takes about ten games to learn; what is not used slowly fades.">
              <span className="th-k">Tactics learned</span><b>{Math.round(know * 100)}%</b><span className="mg-bar"><i style={{ width: `${know * 100}%` }} /></span><span className="th-sub">{!used.length ? 'balanced – nothing to learn' : learning ? `${learning} still being learned` : 'all fully learned'}</span></button>
          </div>
        </div>
        <div className="seg" role="tablist">
          {[['rot', 'Rotation'], ['pos', 'Lineup & positions'], ['mm', 'Matchups'], ['tac', 'Tactics'], ['ext', `Extensions${nExt ? ` (${nExt})` : ''}`]].map(([k, l]) => <button key={k} role="tab" aria-selected={sec === k} className={sec === k ? 'on' : ''} onClick={() => setSec(k as any)}>{l}</button>)}
        </div>
      </div>
      {sec === 'rot' && <Rotation lg={lg} openPlayer={openPlayer} onChange={changed} />}
      {sec === 'rot' && <ChemPanel lg={lg} t={t} G={G} openPlayer={openPlayer} />}
      {sec === 'pos' && <Positions lg={lg} openPlayer={openPlayer} onChange={changed} />}
      {sec === 'mm' && <Matchups lg={lg} openPlayer={openPlayer} onChange={changed} />}
      {sec === 'tac' && <TacticsPanel lg={lg} onChange={changed} />}
      {sec === 'ext' && <Extensions lg={lg} openPlayer={openPlayer} onChange={changed} />}
    </div>
  );
}

function ChemPanel({ lg, t, G, openPlayer }: any) {
  const ps = t.roster.map((pid: string) => lg.players[pid]).filter(Boolean).sort((a: any, b: any) => ovrOf(b.z, b.id) - ovrOf(a.z, a.id));
  const yrs = (x: number) => { const n = Math.round(x * 10) / 10; return n <= 0 ? 'new this season' : `${n} season${n === 1 ? '' : 's'} together`; };
  return <div className="panel">
    <h2>Chemistry</h2>
    <p className="note">Players get better together the longer they play for this team: about 70% after one season, full after two. The top five count fully, the next four at 60%. Trades and signings reset a player to zero.</p>
    <div className="chem-grid">{ps.map((p: any, i: number) => { const c = chemOfPlayer(p, G), y = tenureOf(p, G);
      return <button key={p.id} className={`chem-row ${i >= 9 ? 'out' : ''}`} onClick={() => openPlayer(p.id)}>
        <PFace lg={lg} p={p} size={30} />
        <span className="chem-nm"><b>{p.name}</b><span className="small-t dim">{yrs(y)}{i >= 9 ? ' · outside the top nine' : ''}</span></span>
        <span className="mg-bar chem-b"><i style={{ width: `${c * 100}%` }} /></span><b className="chem-v">{Math.round(c * 100)}%</b>
      </button>; })}</div>
  </div>;
}

function Rotation({ lg, openPlayer, onChange }: any) {
  const m = mgmtOf(lg);
  const [, setT] = useState(0);
  const upd = (f: (m: any) => void) => { f(m); setT(x => x + 1); onChange(); };
  const t = lg.teams[lg.userTid];
  const ps = t.roster.map((pid: string) => lg.players[pid]);
  const plan = rotationPreview(lg, lg.userTid, m);
  const auto = rotationPreview(lg, lg.userTid, { ...m, mode: 'auto' });
  const rows = [...ps].sort((a, b) => (plan[b.id] ?? -1) - (plan[a.id] ?? -1) || ovrOf(b.z, b.id) - ovrOf(a.z, a.id));
  const total = ps.reduce((a: number, p: any) => a + (m.minutes[p.id] ?? 0), 0);
  const setMin = (pid: string, v: number) => upd(m => { m.minutes[pid] = Math.max(0, Math.min(48, Math.round(v || 0))); });
  const fromAuto = () => upd(m => { m.minutes = Object.fromEntries(ps.map((p: any) => [p.id, Math.round(auto[p.id] ?? 0)])); m.mode = 'manual'; });
  const mpg = (p: any) => (p.cur?.gp ? p.cur.min / p.cur.gp : 0);
  return (
    <div className="panel">
      <div className="team-head">
        <h2>Rotation</h2>
        <div className="seg" role="group" aria-label="Rotation mode">
          <button className={m.mode === 'auto' ? 'on' : ''} onClick={() => upd(m => (m.mode = 'auto'))}>Auto</button>
          <button className={m.mode === 'manual' ? 'on' : ''} onClick={() => (Object.keys(m.minutes).length ? upd(m => (m.mode = 'manual')) : fromAuto())}>Minutes by hand</button>
        </div>
      </div>
      {m.mode === 'auto' ? (
        <div className="mg-settings">
          <label>Rotation depth
            <span className="seg">{[8, 9, 10, 11].map(d => <button key={d} className={m.depth === d ? 'on' : ''} onClick={() => upd(m => (m.depth = d))}>{d}</button>)}</span>
            <span className="dim small-t">players who get real minutes (playoffs: the coach shortens it anyway)</span>
          </label>
          <p className="dim small-t">Want someone on the floor more (or less)? Pick him in the <b>Minutes</b> column below: + more, ++ much more, − fewer – the plan shows what it does.{Object.keys(m.more ?? {}).length ? <> <button className="small ghost" onClick={() => upd(m => { m.more = {}; })}>Clear picks</button></> : null}</p>
          <label>Young players
            <span className="seg">{[[0, 'Earn it'], [0.35, 'Some push'], [0.7, 'Develop'], [1, 'Play the kids']].map(([v, l]: any) => <button key={l} className={Math.abs(m.youth - v) < 0.01 ? 'on' : ''} onClick={() => upd(m => (m.youth = v))}>{l}</button>)}</span>
            <span className="dim small-t">extra minutes for players 25 and under – the younger, the more (regular season only)</span>
          </label>
        </div>
      ) : (
        <div className="mg-settings">
          <p className="note">Set each player's minutes per game – type them in or use − / +. The total should be 240 (5 × 48) – the coach scales it to fit, and the minutes of a player who is out go to the others. Your top five by minutes start and close games. Total now: <b className={Math.abs(total - 240) > 4 ? 'neg' : ''}>{total}</b>.</p>
          <div className="def-row"><button className="small" onClick={fromAuto}>Start from the auto plan</button></div>
        </div>
      )}
      <div className="tbl-wrap"><table className="tbl compact rot-tbl">
        <thead><tr><th className="l">Player</th><th>Pos</th><th>Age</th><th>OVR</th><th title="Minutes per game so far this season">MPG now</th><th title="Stamina: the minutes he can play in a game before heavy legs set in (less when he comes in tired). Past it he shoots, handles, defends and rebounds worse, fouls more, loses his burst – and carries much more fatigue into the next games (and injury risk)">Legs</th><th>Plan</th>{m.mode === 'auto' && <th title="Pick players for more (or fewer) minutes – the coach still plays the rest by how good they are">Minutes</th>}{m.mode === 'manual' && <th>Your minutes</th>}</tr></thead>
        <tbody>{rows.map((p: any) => {
          const v = plan[p.id];
          return <tr key={p.id} className={p.injury ? 'dim' : ''}>
            <td className="l"><PFace lg={lg} p={p} /><button className="link" onClick={() => openPlayer(p.id)}>{p.name}</button>{(m.starters ?? []).includes(p.id) ? <span className="chip tiny on-clock" title="Named starter (Lineup & positions)">Starter · {SLOTS[(m.starters ?? []).indexOf(p.id)]}</span> : null}{p.injury ? <span className="inj"> out {p.injury}</span> : null}</td>
            <td className="dim">{posLabel(p)}</td><td>{ageIn(p, lg.season)}</td><td>{ovrOf(p.z, p.id)}</td><td>{mpg(p) ? mpg(p).toFixed(1) : '–'}</td>
            <td title={`Stamina ${staRating(p, lg.season)} – heavy legs after ~${Math.round(capNow(p, lg.season))} minutes${ageIn(p, lg.season) >= 30 ? ' (less than in his prime: it shrinks from 30)' : ''}`}>{Math.round(capNow(p, lg.season))}</td>
            <td><span className="pr-bar" style={{ width: `${Math.round((v ?? 0) * 1.6)}px` }}></span>{v === undefined ? '–' : v.toFixed(0)}{v !== undefined && v > capNow(p, lg.season) + 0.5 ? <span className="chip tiny prof-warn" title={`${(v - capNow(p, lg.season)).toFixed(0)} minutes past his stamina: he wears down late in games and carries extra fatigue into the next ones`}>heavy</span> : null}</td>
            {m.mode === 'auto' && <td><span className="seg mini" role="group" aria-label={`Minutes for ${p.name}`}>{[[-1, '−', 'Fewer minutes'], [0, '·', 'As the coach sees fit'], [1, '+', 'More minutes'], [2, '++', 'Much more minutes']].map(([v, l, tt]: any) =>
              <button key={v} title={tt} className={(m.more?.[p.id] ?? 0) === v ? 'on' : ''} onClick={() => upd(m => { m.more ??= {}; if (v) m.more[p.id] = v; else delete m.more[p.id]; })}>{l}</button>)}</span></td>}
            {m.mode === 'manual' && <td className="mg-min">
              <button className="small" onClick={() => setMin(p.id, (m.minutes[p.id] ?? 0) - 1)} aria-label="1 minute less">−</button>
              <input type="number" min={0} max={48} inputMode="numeric" className="min-in" aria-label={`Minutes for ${p.name}`} value={m.minutes[p.id] ?? 0}
                onChange={e => setMin(p.id, e.target.value === '' ? 0 : +e.target.value)} onFocus={e => e.target.select()} />
              <button className="small" onClick={() => setMin(p.id, (m.minutes[p.id] ?? 0) + 1)} aria-label="1 minute more">+</button>
            </td>}
          </tr>;
        })}</tbody>
      </table></div>
      <p className="hint">League rule (every team, whatever you set): your three best players play at least 24 minutes, and at most one of them comes off the bench.</p>
      <p className="note">“Plan” – the minutes the coach would give tonight with these settings (healthy players). In-game he still rests tired players, protects foul trouble and empties the bench in blowouts.</p>
      <SheetImport lg={lg} onChange={() => { setT(x => x + 1); onChange(); }} />
    </div>
  );
}

/** Minutes, positions and starters from an Excel / CSV sheet – for your team, or for several teams at once. */
function SheetImport({ lg, onChange }: any) {
  const [rep, setRep] = useState<ImportReport | null>(null);
  const [err, setErr] = useState('');
  const load = async (f: File | undefined) => {
    if (!f) return;
    setErr(''); setRep(null);
    try {
      const rows = await readSheet(f);
      // online: only your own team, and it goes to the host as your team's settings
      setRep(importRotations(lg, rows, lg.online?.role === 'player' ? lg.userTid : undefined));
      onChange();
    }
    catch (e: any) { setErr(e?.message ?? String(e)); }
  };
  const template = () => {
    const tids = humans(lg);
    const csv = rotationTemplate(lg, tids, (tid: string) => rotationPreview(lg, tid, lg.teams[tid].mgmt ?? { mode: 'auto', depth: 10, youth: 0, minutes: {} }));
    download(`rotation-${lg.teams[lg.userTid].abbr}-${lg.season}.csv`, new Blob(['\uFEFF' + csv], { type: 'text/csv' })).catch((e: any) => setErr(e.message));
  };
  const imported = Object.values(lg.teams).filter((t: any) => t.mgmt?.imported && !isHuman(lg, t.tid)) as any[];
  return (
    <div className="sheet-import">
      <h3>From a spreadsheet</h3>
      <p className="note">Set the rotation and tactics of any team in Excel or CSV and load it here.</p>
      <details className="explain"><summary>What the sheet should look like</summary><p className="note">One row per player with the columns <b>Team</b> (abbreviation or name; may be left out for your team), <b>Player</b>, <b>Position</b> (PG, SG, SF, PF, C), <b>Minutes</b> and <b>Starter</b> (Y for the five). Excel (.xlsx) or CSV. If the minutes add up to less than 240, the rest go to the players the sheet leaves out; more than 240 is scaled down. Tactics go in a second block or sheet with the columns <b>Team</b>, <b>Tactic</b> and <b>Choice</b>, named as on the Tactics tab (e.g. “Offensive focus” – “Play through star”, or “System” – “Grit and Grind”). The sheet may list several teams – an AI team listed in it plays that rotation and those tactics too. The template has both blocks.</p></details>
      <div className="def-row">
        <label className="btn-file">Import Excel / CSV<input type="file" accept=".xlsx,.csv,.txt" onChange={e => { load(e.target.files?.[0]); e.target.value = ''; }} /></label>
        <button className="small ghost" onClick={template}>Download a template (your rotation and tactics now)</button>
      </div>
      {err && <p className="hint neg">{err}</p>}
      {rep && <div className="note">
        {rep.teams.map(t => <div key={t.tid}>✓ {lg.teams[t.tid].name}: {t.players} players{t.minutes ? `, ${t.minutes} minutes` : ''}{t.starters ? `, ${Math.min(5, t.starters)} starters` : ''}{(t as any).tactics ? ', tactics' : ''}{t.ai ? ' (AI team – follows the sheet)' : ''}</div>)}
        {rep.problems.map((p, i) => <div key={i} className="warn-t">• {p}</div>)}
      </div>}
      {imported.length > 0 && <p className="note">AI teams playing an imported rotation: {imported.map(t => t.abbr).join(', ')}. <button className="small ghost" onClick={() => { for (const t of imported) delete t.mgmt; onChange(); }}>Give them back to their coaches</button></p>}
    </div>
  );
}

function TacticsPanel({ lg, onChange }: any) {
  const m = mgmtOf(lg);
  const [, setT] = useState(0);
  const ch: Record<string, string> = (m.choice ??= {});
  const apply = () => { m.tac = tacFrom(ch); setT(x => x + 1); onChange(); };
  const pick = (k: string, v: string) => { ch[k] = v; ch.system = ''; apply(); };
  const system = (s: any) => { for (const g of GROUPS) ch[g.k] = s.set[g.k] ?? defaultChoice(g); ch.system = s.k; apply(); };
  const groups = GROUPS.filter(g => !g.from || lg.season >= g.from);
  // how each option fits your roster: what your best five (healthy) is good at, trait by trait, against its own other strengths
  const prof = useMemo(() => {
    const t = lg.teams[lg.userTid];
    const five = t.roster.map((pid: string) => lg.players[pid]).filter((p: any) => p && !(p.injury > 0)).map((p: any) => prep(p, lg.season)).sort((a: any, b: any) => b.bpm - a.bpm).slice(0, 5);
    if (five.length < 5) return null;
    return fitZ(tacTraits(five), fitNorms(lg));
  }, [lg, lg.day, lg.teams[lg.userTid].roster.length]);
  const fitOf = (side: string, gk: string, ok: string) => {
    if (!prof || side === 'g') return 0;
    const tc = tacFrom({ [gk]: ok });
    return side === 'o' ? offFit(tc, prof) : (() => { const f = defFit(tc, prof, true); return f.d + f.to; })();
  };
  const TRAIT: [string, string][] = [['shoot', 'Shooting'], ['mid', 'Mid-range'], ['rim', 'Finishing'], ['post', 'Post game'], ['star', 'Star power'], ['ath', 'Athleticism'], ['drw', 'Drawing fouls'], ['hb', 'Ball handling'], ['ast', 'Passing'], ['orb', 'Off. boards'], ['blk', 'Rim protection'], ['def', 'Defense'], ['stl', 'Steals']];
  const block = (side: 'o' | 'd' | 'g') => groups.filter(g => g.side === side).map(g => {
    const cur = ch[g.k] ?? defaultChoice(g);
    const o = g.opts.find(x => x.k === cur);
    return (
      <div key={g.k} className="tac">
        <div className="tac-head"><b>{g.t}</b><span className="dim small-t">{g.d}</span></div>
        {(() => {
          // how well the team knows the chosen option: a new one takes about ten games to play fully
          if (!o || !Object.keys(o.v).length) return null;
          const tf = lg.teams[lg.userTid].fam;
          const fm = tf ? famOf(tf, g.k, o.k) : 1;
          if (fm >= 0.999) return <div className="tac-fam done"><span className="fam-bar"><span style={{ width: '100%' }} /></span> <span className="dim small-t">Fully learned ✓</span></div>;
          const left = Math.ceil((1 - fm) / FAM.gain);
          return <div className="tac-fam"><span className="fam-bar"><span style={{ width: `${Math.round(fm * 100)}%` }} /></span> <span className="dim small-t">Learning: {Math.round(fm * 100)}% – about {left} game{left === 1 ? '' : 's'} to play it fully</span></div>;
        })()}
        <div className="seg tac-opts">{g.opts.map(x => { const f = fitOf(side, g.k, x.k); return <button key={x.k} className={cur === x.k ? 'on' : ''} onClick={() => pick(g.k, x.k)} title={f >= 0.6 ? 'Fits your players' : f <= -0.6 ? 'Your players do not suit it' : undefined}>{x.t}{f >= 0.6 ? <span className="fit-up"> ▲</span> : f <= -0.6 ? <span className="fit-dn"> ▼</span> : null}</button>; })}</div>
        {o?.d && <span className="small-t why-t">{o.d}</span>}
      </div>
    );
  });
  return (
    <div className="col">
      <div className="panel">
        <div className="team-head"><h2>Preferred system</h2></div>
        <p className="note">A system sets all the points of emphasis below at once; change any of them afterwards. Every choice is a trade-off – none is free. Your in-game calls in clutch mode still come on top. A tactic has to be learned: it starts from zero, is played in part at first and fully after about ten games – switching every game means never playing any of them well. A new league starts with nothing learned; what a team knows carries into the next season.</p>
        <p className="note">Tactics also play against each other: shooters beat a packed paint and a zone but not a defense that runs them off the line; drives and post-ups the other way round; a switching defense gets posted up and hunted; a drop gives up the mid-range; ball movement beats traps and gambling.</p>
        {prof && <div className="tac-prof"><span className="dim small-t">What your best five is best at (against its own other strengths – a tactic pays for the team's style, not for how good it is):</span> {TRAIT.map(([k, l]) => { const v = prof[k] ?? 0; return <span key={k} className={`chip ${v >= 0.6 ? 'fit-up' : v <= -0.6 ? 'fit-dn' : ''}`} title={v >= 1.2 ? 'A real strength of your team' : v >= 0.6 ? 'A strength of your team' : v <= -1.2 ? 'A real weakness of your team' : v <= -0.6 ? 'A weakness of your team' : 'About league average'}>{l} {v >= 1.2 ? '▲▲' : v >= 0.6 ? '▲' : v <= -1.2 ? '▼▼' : v <= -0.6 ? '▼' : '·'}</span>; })}
          <div className="dim small-t">▲ by an option: it suits your players (it pays more with them); ▼: it works against them. One or two clear fits on each side bring most of the edge – more of them add little. A tactic's effect depends on who is on the floor – the bench lineups too.</div></div>}
        <div className="tac-sys">{SYSTEMS.map(x => <button key={x.k} className={`sys ${ch.system === x.k ? 'on' : ''}`} onClick={() => system(x)}><span className="sys-ic">{SYS_IC[x.k] ?? '🏀'}</span><b>{x.t}</b><span className="dim small-t">{x.d}</span></button>)}</div>
      </div>
      <div className="grid-2">
        <div className="panel"><h2>Offense</h2><div className="tac-list">{block('o')}</div></div>
        <div className="panel"><h2>Defense</h2><div className="tac-list">{block('d')}</div></div>
      </div>
      <div className="panel"><h2>Game management</h2><div className="tac-list tac-grid">{block('g')}</div></div>
    </div>
  );
}

function Extensions({ lg, openPlayer, onChange }: any) {
  const t = lg.teams[lg.userTid];
  const ps = t.roster.map((pid: string) => lg.players[pid]);
  const ext = ps.filter((p: any) => extendable(lg, p)).sort((a: any, b: any) => ovrOf(b.z, b.id) - ovrOf(a.z, a.id));
  const done = ps.filter((p: any) => p.ext);
  const [, setT] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const ch = () => { setT(x => x + 1); onChange(); };
  const pc = (x: number) => `${(x * 100).toFixed(1)}%`;
  const sel = open && ext.find((p: any) => p.id === open);
  return (
    <div className="col">
      <div className="panel">
        <div className="team-head"><h2>Extensions</h2>{lg.phase === 'regular' && <span className="dim">{ext.length} player{ext.length === 1 ? '' : 's'} with a contract ending this season</span>}</div>
        {lg.phase !== 'regular' && <p className="hint">Extensions open in the regular season and close at the trade deadline.</p>}
        {ext.length > 0 && <div className="ext-grid">{ext.map((p: any) => { let n: any = null; try { n = extensionNeed(lg, p, lg.userTid, preferredYears(p, lg.season + 1)); } catch { /* */ }
          const stay = n?.interest ?? 50;
          return <button key={p.id} className={`ext-card ${open === p.id ? 'on' : ''}`} onClick={() => setOpen(open === p.id ? null : p.id)}>
            <span className="th-ovr ext-ovr">{ovrOf(p.z, p.id)}</span>
            <PFace lg={lg} p={p} size={56} />
            <b className="ext-n">{p.name}</b>
            <span className="small-t dim">{posLabel(p)} · {ageIn(p, lg.season)} yrs · now {pc(p.contract.sal)}</span>
            <span className="ext-ask">{n ? (n.tests ? <span className="neg">tests free agency</span> : n.out ? <span className="neg">wants out</span> : <>asks <b>{pc(n.need)}</b></>) : '–'}</span>
            <span className="ext-meter" title={`Wants to stay: ${stay}/100`}><i style={{ width: `${stay}%`, background: stay >= 60 ? 'var(--pos, #3fb565)' : stay >= 40 ? '#e0b84f' : 'var(--neg, #e05a5a)' }} /></span>
            <span className="small-t dim">{stay >= 60 ? 'wants to stay' : stay >= 40 ? 'open to it' : 'not keen'}</span>
            <span className="ext-go">{open === p.id ? 'Close ▴' : 'Negotiate ▾'}</span>
          </button>; })}</div>}
        {sel && <div className="ext-talk"><ExtensionBox key={sel.id} lg={lg} p={sel} onChange={ch} compact openPlayer={openPlayer} /></div>}
        {lg.phase === 'regular' && !ext.length && <p className="note">Nobody on your roster has a contract ending this season (or everyone is already extended).</p>}
        {done.length > 0 && <p className="note">Already extended: {done.map((p: any, i: number) => <span key={p.id}>{i ? ', ' : ''}<button className="link" onClick={() => openPlayer(p.id)}>{p.name}</button> ({(p.ext.sal * 100).toFixed(1)}% through {p.ext.exp})</span>)}.</p>}
        <details className="more"><summary>How extensions work</summary><p className="note">Until the trade deadline you can extend players whose contracts end this season. His price starts from his market value (what he would ask in free agency). Wanting to stay brings it down a little (a hometown discount is at most ~10%); not wanting to stay pushes it up – up to twice his market value, and past the max he simply leaves. Veterans give a little for a longer deal; a long deal for a young player is priced on his expected growth over the deal (his path toward his projected peak, averaged) – you pay for some of the upside and carry the risk that he never gets there. At his number he signs; a few percent below it is a gamble – and only a player who wants to stay takes less.</p></details>
      </div>
      {/* the money picture: this season and what is already committed after it (signed extensions included) – the players up for an extension are marked */}
      <TeamSalary lg={lg} tid={lg.userTid} openPlayer={openPlayer} openTeam={() => {}} title={<>Your payroll <span className="dim">· this season and what is committed after it</span></>} focus={ext.map((p: any) => p.id)} />
    </div>
  );
}

/** Playing him there is a stretch: outside his listed position (one slot over is fine for a specialist). */
const outOf = (p: any, slot: number) => { const o = slotsOf(p.pos); return o.length === 1 ? Math.abs(o[0] - slot) > 1 : !o.includes(slot); };

/** What opponents will go after when this five is on the floor. */
function WeakSpots({ lg, five }: any) {
  const w = weakSpots(five, lg.season, five.map((p: any) => p.slot));
  const nm = (pid: string) => lg.players[pid].name;
  const say = (x: any) => x.k === 'size' ? 'No real size: a big who scores inside has nobody to stop him, and everybody finishes at the rim.'
    : x.k === 'handler' ? 'Nobody to run the offence: more turnovers, worse shots.'
      : x.k === 'shooting' ? 'No shooting: they pack the paint.'
        : `${nm(x.pid)} is a soft spot on defence – they will go at him.`;
  return <div className="weak-spots"><b>Weak spots of this five</b>{w.length ? <ul>{w.sort((a: any, b: any) => b.x - a.x).map((x: any, i: number) => <li key={i}>{say(x)}</li>)}</ul> : <p className="note">None that stand out – every position is covered.</p>}</div>;
}

/** The starting five by position, and where everyone else plays. */
function Positions({ lg, openPlayer, onChange }: any) {
  const m = mgmtOf(lg);
  const [, setT] = useState(0);
  const upd = (f: (m: any) => void) => { f(m); setT(x => x + 1); onChange(); };
  const t = lg.teams[lg.userTid];
  const ps = t.roster.map((pid: string) => lg.players[pid]).sort((a: any, b: any) => ovrOf(b.z, b.id) - ovrOf(a.z, a.id));
  const st: string[] = (m.starters ??= ['', '', '', '', '']);
  const setStarter = (i: number, pid: string) => upd(m => { m.starters = m.starters.map((x: string, j: number) => (j === i ? pid : x === pid && pid ? '' : x)); });
  const slotOf = (p: any) => { const i = st.indexOf(p.id); return i >= 0 ? i + 1 : m.pos?.[p.id] ?? 0; };
  const setPos = (pid: string, v: number) => upd(m => { m.pos ??= {}; if (v) m.pos[pid] = v; else delete m.pos[pid]; });
  const named = st.filter(Boolean).length;
  return (
    <div className="grid-2">
      <div className="panel">
        <h2>Starting five</h2>
        <p className="note">Name a starter for each position – or leave it to the coach (Auto). A named starter opens the game at that position and plays at least a starter's minutes (24+). If he is out, the coach fills the spot.</p>
        <div className="sf-court">{(() => { const auto = startingFive(lg, lg.userTid); return SLOTS.map((sl, i) => {
          const p = st[i] ? lg.players[st[i]] : null, a = !p ? auto.find((x: any) => x.slot === i + 1) : null, show = p ?? a;
          return <div key={sl} className={`sf-slot ${p ? 'named' : ''}`}>
            <span className="sf-pos">{sl}</span>
            {show ? <PFace lg={lg} p={show} size={58} /> : <span className="sf-empty">?</span>}
            <b className="sf-nm">{show ? show.name : '–'}</b>
            <span className="small-t dim">{p ? `OVR ${ovrOf(p.z, p.id)} · named` : a ? `Auto · OVR ${ovrOf(a.z, a.id)}` : 'Auto'}</span>
            {p && outOf(p, i + 1) ? <span className="chip tiny" title={`Listed as ${posLabel(p)} – usually plays ${SLOTS[natural(p) - 1]}`}>out of position</span> : null}
            <select aria-label={`Starter at ${sl}`} value={st[i] || ''} onChange={e => setStarter(i, e.target.value)}>
              <option value="">Auto – the coach decides</option>
              {ps.map((q: any) => <option key={q.id} value={q.id}>{q.name} ({posLabel(q)}, {ovrOf(q.z, q.id)}){q.injury ? ' – injured' : ''}</option>)}
            </select>
          </div>; }); })()}</div>
        {(() => { const auto = startingFive(lg, lg.userTid), five = SLOTS.map((_, i) => { const p = st[i] ? lg.players[st[i]] : auto.find((x: any) => x.slot === i + 1); return p ? { ...lg.players[p.id], slot: i + 1 } : null; }).filter(Boolean); return five.length === 5 && new Set(five.map((p: any) => p.id)).size === 5 ? <WeakSpots lg={lg} five={five} /> : null; })()}
        <div className="def-row"><button className="small ghost" disabled={!named} onClick={() => upd(m => { m.starters = ['', '', '', '', '']; })}>Clear – all Auto</button></div>
      </div>
      <div className="panel">
        <h2>Positions</h2>
        <p className="note">Where each player plays when he is on the floor. Positions decide the matchups (your 1 guards their 1, and your best perimeter defender takes their top scorer, unless you set matchups), the floor balance the coach keeps (about two guards and two bigs) and who runs the post-ups and pick and rolls. A small player at the 5 defends their center.</p>
        <div className="tbl-wrap"><table className="tbl compact">
          <thead><tr><th className="l">Player</th><th>Listed</th><th>OVR</th><th className="l">Plays</th></tr></thead>
          <tbody>{ps.map((p: any) => {
            const i = st.indexOf(p.id);
            return <tr key={p.id}>
              <td className="l"><PFace lg={lg} p={p} /><button className="link" onClick={() => openPlayer(p.id)}>{p.name}</button></td>
              <td className="dim">{posLabel(p)}</td><td>{ovrOf(p.z, p.id)}</td>
              <td className="l">{i >= 0 ? <span>{SLOTS[i]} <span className="dim small-t">(starter)</span></span> :
                <select aria-label={`Position for ${p.name}`} value={m.pos?.[p.id] ?? 0} onChange={e => setPos(p.id, +e.target.value)}>
                  <option value={0}>Auto ({SLOTS[natural(p) - 1]})</option>
                  {SLOTS.map((sl, j) => <option key={sl} value={j + 1}>{sl}</option>)}
                </select>}</td>
            </tr>;
          })}</tbody>
        </table></div>
      </div>
    </div>
  );
}

/** The opponent you meet next: your playoff series, or the next game on the schedule. */
function nextOpponent(lg: any, tid: string) {
  const s = (lg.series ?? []).find((x: any) => !x.winner && (x.hi === tid || x.lo === tid) && x.hi && x.lo);
  if (s) return { tid: s.hi === tid ? s.lo : s.hi, why: 'your playoff series' };
  const g = (lg.schedule ?? []).filter((x: any) => !x.done && (x.home === tid || x.away === tid)).sort((a: any, b: any) => a.day - b.day)[0];
  if (g) return { tid: g.home === tid ? g.away : g.home, why: 'your next game' };
  return null;
}

/** Defensive assignments against a given team: who guards their best players (used in every game against them). */
function Matchups({ lg, openPlayer, onChange }: any) {
  const m = mgmtOf(lg);
  const [, setT] = useState(0);
  const me = lg.userTid;
  const nx = nextOpponent(lg, me);
  const [opp, setOpp] = useState<string>(nx?.tid ?? Object.keys(lg.teams).find(t => t !== me && lg.teams[t].active));
  const upd = (f: (m: any) => void) => { f(m); setT(x => x + 1); onChange(); };
  const mine = lg.teams[me].roster.map((pid: string) => lg.players[pid]).sort((a: any, b: any) => ovrOf(b.z, b.id) - ovrOf(a.z, a.id));
  const theirs = lg.teams[opp].roster.map((pid: string) => lg.players[pid]).sort((a: any, b: any) => ovrOf(b.z, b.id) - ovrOf(a.z, a.id)).slice(0, 9);
  const set = (theirPid: string, myPid: string) => upd(m => { m.mm ??= {}; m.mm[opp] ??= {}; if (myPid) m.mm[opp][theirPid] = myPid; else delete m.mm[opp][theirPid]; });
  const cur = m.mm?.[opp] ?? {};
  // how each of their starters would do against the man who has him: the one picked here, else my starter at his position
  const five5 = startingFive(lg, me), their5 = startingFive(lg, opp);
  const hole = (p: any) => { const a = their5.find((x: any) => x.id === p.id), d = cur[p.id] ? lg.players[cur[p.id]] : a ? five5.find((x: any) => x.slot === a.slot) : null; if (!d) return null; const x = holeSize(lg.players[p.id], lg.players[d.id], lg.season, a?.slot, five5.find((q: any) => q.id === d.id)?.slot); return x > 0.6 ? { d, x } : null; };
  const teams = Object.values(lg.teams).filter((t: any) => t.active && t.tid !== me).sort((a: any, b: any) => a.name.localeCompare(b.name));
  const sets = Object.entries(m.mm ?? {}).filter(([, v]: any) => Object.keys(v).length);
  return (
    <div className="panel">
      <div className="team-head">
        <h2>Matchups</h2>
        <select className="mm-opp" aria-label="Opponent" value={opp} onChange={e => setOpp(e.target.value)}>
          {teams.map((t: any) => <option key={t.tid} value={t.tid}>{t.name}{nx?.tid === t.tid ? ` – ${nx.why}` : ''}</option>)}
        </select>
      </div>
      <p className="note">Pick who guards their players – in every game against the <TL tid={opp} />, playoffs included. When both are on the floor your man takes him (his defense, size and hands against that player's shots and drives); otherwise it goes by position. Auto: the defender at the same position – and your best perimeter defender on their top scoring guard or wing (unless you have set one of those two yourself).</p>
      <div className="tbl-wrap"><table className="tbl compact">
        <thead><tr><th className="l">Their player</th><th>Pos</th><th>OVR</th><th className="l">Role</th><th className="l">Guarded by</th></tr></thead>
        <tbody>{theirs.map((p: any) => {
          const d = cur[p.id] ? lg.players[cur[p.id]] : null;
          return <tr key={p.id}>
            <td className="l"><PFace lg={lg} p={p} /><button className="link" onClick={() => openPlayer(p.id)}>{p.name}</button></td>
            <td className="dim">{posLabel(p)}</td><td>{ovrOf(p.z, p.id)}</td>
            <td className="l"><RoleCell p={p} S={lg.season} /></td>
            <td className="l"><select aria-label={`Who guards ${p.name}`} value={cur[p.id] ?? ''} onChange={e => set(p.id, e.target.value)}>
              <option value="">Auto – by position (stopper on their top scorer)</option>
              {mine.map((q: any) => <option key={q.id} value={q.id}>{q.name} ({posLabel(q)}, {ovrOf(q.z, q.id)})</option>)}
            </select>{d && Math.abs(d.ht - p.ht) >= 4 ? <span className={`chip tiny ${d.ht < p.ht ? 'neg' : ''}`} title="Height difference">{htDiff(d.ht - p.ht)}</span> : null}{(() => { const h = hole(p); return h ? <span className="chip tiny neg" title={`${h.d.name} cannot hold him: more touches, easier shots, more free throws for ${p.name}`}>{h.x > 1.4 ? 'big mismatch' : 'mismatch'}</span> : null; })()}</td>
          </tr>;
        })}</tbody>
      </table></div>
      {Object.keys(cur).length > 0 && <div className="def-row"><button className="small ghost" onClick={() => upd(m => { delete m.mm[opp]; })}>Clear – all Auto</button></div>}
      {sets.length > 0 && <p className="note">Matchups set against: {sets.map(([tid]: any) => lg.teams[tid]?.abbr).join(', ')}.</p>}
    </div>
  );
}

const SYS_IC: Record<string, string> = { balanced: '⚖️', grit: '🪨', space: '🌌', seven: '⏱️', analytics: '📊', hell: '🔥', mid90s: '📼', triangle: '🔺', postc: '🏋️', perim: '🎯', star: '⭐', helio: '☀️', defense: '🛡️' };
