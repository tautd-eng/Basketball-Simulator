// The game's front door: the arena behind every start screen, its icons, the "continue" card and the team picker.
import { useEffect, useState } from 'react';
import { Logo, colorsOf } from './art';

const D: Record<string, string> = {
  play: 'M7 4.5v15l12.5-7.5z',
  new: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18M3 12h18M5.8 5.6c3 3.6 3 9.2 0 12.8M18.2 5.6c-3 3.6-3 9.2 0 12.8',
  load: 'M3 6.5h6l2 2.5h10v10.5H3zM3 11h18',
  host: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  join: 'M14 4h5v16h-5M4 12h11M11 8l4 4-4 4',
  guide: 'M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3zM4 17a3 3 0 0 1 3-3h11M8 8h6',
  prefs: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  cloud: 'M7 18.5a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18.2 11a3.8 3.8 0 0 1-.7 7.5z',
  device: 'M7 3h10v18H7zM10.5 18h3',
  next: 'M9 5l7 7-7 7',
  back: 'M15 5l-7 7 7 7',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z',
};
export function Ic({ k, size = 22 }: { k: string; size?: number }) {
  return <svg className="ms-ic" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d={D[k]} fill={k === 'play' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

/** Every screen before a league is open stands in front of the same arena. */
export function Scene({ children, home = false }: any) {
  return (
    <div className={`ms ${home ? 'ms-home' : ''}`}>
      <div className="ms-bg" aria-hidden="true" />
      {children}
    </div>
  );
}
export function Brand({ small = false }: any) {
  return <div className={`ms-brand ${small ? 'sm' : ''}`}><span className="ball big-ball" aria-hidden="true" /><h1>Basketball <span>Simulator</span></h1></div>;
}

export function ago(t: number) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24); return d === 1 ? 'yesterday' : d < 14 ? `${d} days ago` : new Date(t).toLocaleDateString();
}
/** The badge of a save: the emblem of the team it is played with. */
export function SaveBadge({ sv, size = 40 }: any) {
  return <span className="ms-badge" style={{ width: size + 8, height: size + 8 }}>{sv.tid ? <Logo t={{ tid: sv.tid, abbr: sv.abbr ?? sv.tid, name: sv.team }} size={size} /> : <Ic k="new" size={size * 0.66} />}</span>;
}
export function ContinueCard({ sv, onClick }: any) {
  const [c1, c2] = sv.tid ? colorsOf(sv.tid, sv.abbr) : ['#c4481c', '#1f2a44'];
  return (
    <button className="ms-continue" style={{ '--c1': c1, '--c2': c2 } as any} onClick={onClick}>
      <SaveBadge sv={sv} size={54} />
      <span className="ms-ct"><small>Continue</small><b>{sv.name}</b><i>{sv.label}{sv.rec ? ` · ${sv.rec}` : ''} · saved {ago(sv.updated)}</i></span>
      <span className="ms-go"><Ic k="play" size={20} /></span>
    </button>
  );
}

/** Pick a team by its emblem. */
export function TeamPicker({ teams, value, onChange }: { teams: [string, any][]; value: string; onChange: (tid: string) => void }) {
  const t = teams.find(x => x[0] === value);
  return (
    <div className="tpk" role="radiogroup" aria-label="Your team">
      <div className="tpk-grid">
        <button type="button" role="radio" aria-checked={!value} className={`tpk-t none ${!value ? 'on' : ''}`} onClick={() => onChange('')} title="No team – just watching"><Ic k="eye" size={26} /><span>Watch</span></button>
        {teams.map(([tid, x]) => (
          <button type="button" role="radio" aria-checked={value === tid} key={tid} className={`tpk-t ${value === tid ? 'on' : ''}`} style={{ '--c1': colorsOf(tid, x.abbr)[0] } as any} onClick={() => onChange(tid)} title={x.name} aria-label={x.name}>
            <Logo t={{ tid, abbr: x.abbr, name: x.name }} size={36} /><span>{x.abbr}</span>
          </button>
        ))}
      </div>
      <p className="tpk-sel">{t ? <><b>{t[1].name}</b> <span className="dim">{t[1].conf === 'E' ? 'Eastern' : 'Western'} Conference{t[1].w != null ? ` · ${t[1].w}–${t[1].l} in reality` : ''}</span></> : <><b>No team</b> <span className="dim">you watch the league; pick a team any time later under “My teams”</span></>}</p>
    </div>
  );
}

/** Resolves once: the newest save on this device that is not an automatic backup. */
export function useLastSave(list: () => Promise<any[]>) {
  const [sv, set] = useState<any>(undefined);
  useEffect(() => { let on = true; list().then(s => { if (on) set(s.find(x => !x.backup) ?? null); }).catch(() => on && set(null)); return () => { on = false; }; }, []);
  return sv;
}
