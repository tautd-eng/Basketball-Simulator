// @ts-nocheck
// Skills: what a player is known for, read from his ratings against the league (z ≈ 1 is the top ~15%, ≈ 1.8 the top
// ~4% – gold). A sniper has his threes, a lockdown defender his lock, a rim protector his shield.
import { K, attrZ, perD, rimD } from '../data';
import { athOf } from '../athletic';

export interface Skill { k: string; icon: string; name: string; why: string; v: number; gold: boolean }
export const DEF: { k: string; icon: string; name: string; why: string; z: (p: any, s: number) => number; min?: (p: any) => boolean }[] = [
  { k: 'sniper', icon: '🎯', name: 'Sniper', why: 'Knocks down threes – and takes them', z: p => attrZ(p.z, K.tp), min: p => p.z[K.tpr] > -0.3 },
  { k: 'lock', icon: '🔒', name: 'Lockdown defender', why: 'Shuts down the man in front of him', z: p => perD(p.z, p.ht), min: p => p.ht <= 81 },
  { k: 'rim', icon: '🛡️', name: 'Rim protector', why: 'Blocks and alters shots at the rim', z: p => rimD(p.z, p.ht), min: p => p.ht >= 79 },
  { k: 'play', icon: '🧠', name: 'Playmaker', why: 'Creates shots for his teammates', z: p => p.z[K.ast] },
  { k: 'handle', icon: '🪄', name: 'Ball handler', why: 'Runs the offence without coughing it up', z: p => -attrZ(p.z, K.tov), min: p => p.z[K.ast] > 0.3 || p.z[K.usg] > 0.5 },
  { k: 'inside', icon: '💥', name: 'Finisher', why: 'Scores inside the arc and at the rim', z: p => p.z[K.ins] },
  { k: 'scorer', icon: '🔥', name: 'Go-to scorer', why: 'Carries a big share of the offence', z: p => p.z[K.usg] - 0.2, min: p => p.z[K.ins] + p.z[K.tp] > 0 },
  { k: 'glass', icon: '🧲', name: 'Glass cleaner', why: 'Owns the boards', z: p => (p.z[K.orb] + p.z[K.drb]) / 2 - 0.1 },
  { k: 'thief', icon: '🖐️', name: 'Pickpocket', why: 'Gets steals and deflections', z: p => p.z[K.stl] - 0.2 },
  { k: 'foul', icon: '🎳', name: 'Foul magnet', why: 'Gets to the free-throw line', z: p => p.z[K.drw] - 0.2 },
  { k: 'ft', icon: '🎚️', name: 'Free-throw ace', why: 'Rarely misses at the line', z: p => p.z[K.ft] - 0.3 },
  { k: 'ath', icon: '🚀', name: 'Athlete', why: 'Explosive – beats men off the dribble, runs the floor', z: (p, s) => athOf(p, s) - 0.2 },
];
export const SKILL_MIN = 1.0, SKILL_GOLD = 1.8;

export function skillsOf(p: any, season: number): Skill[] {
  if (!p?.z) return [];
  const out: Skill[] = [];
  for (const d of DEF) {
    if (d.min && !d.min(p)) continue;
    const v = d.z(p, season);
    if (v >= SKILL_MIN) out.push({ k: d.k, icon: d.icon, name: d.name, why: d.why, v, gold: v >= SKILL_GOLD });
  }
  return out.sort((a, b) => b.v - a.v);
}

/** Skill chips: icons only (compact), or icons with names. */
export function Skills({ p, season, max = 4, labels = false, size }: any) {
  const sk = skillsOf(p, season).slice(0, max);
  if (!sk.length) return null;
  return <span className={`skills ${labels ? 'lab' : ''} ${size ?? ''}`}>{sk.map(s => (
    <span key={s.k} className={`skill ${s.gold ? 'gold' : ''}`} title={`${s.name}${s.gold ? ' (elite)' : ''} – ${s.why}`}><span className="ic">{s.icon}</span>{labels ? <span className="nm">{s.name}</span> : null}</span>
  ))}</span>;
}
