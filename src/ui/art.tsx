// @ts-nocheck
// Original team emblems and generated player faces (simple SVG, no real marks).
// Emblems: team colours, a shape and the abbreviation. Faces: drawn from a
// stable hash of the player, with hairstyles and facial hair typical of the
// era he entered the league; face length follows his height.
import { memo } from 'react';
import { hash01 } from '../rng';
import { teamColor } from './pixel';
import { lookFor } from '../looksdb';
import { emblemURL, eraColors } from './emblem';
import { portraitURL } from './portrait';

export const colorsOf = (tid: string, abbr?: string): [string, string] => (abbr ? eraColors(abbr) : null) || teamColor(tid);

const lum = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

/** Original emblem in the team colours (see emblem.ts). */
export const Logo = memo(function Logo({ t, size = 18 }: { t: { tid: string; abbr: string; name?: string }; size?: number }) {
  if (!t) return null;
  const src = emblemURL(t.tid, t.abbr, t.name ?? t.abbr, colorsOf(t.tid, t.abbr), size < 30);
  return <img className="logo" src={src} width={size} height={size} alt="" aria-hidden="true" draggable={false} />;
});

// ---------------------------------------------------------------- faces
export const SKINS = ['#f3d2b3', '#e8b98f', '#d19a6f', '#b07850', '#8d5a3a', '#6e4329', '#553222', '#3f2418'];
const pick = <T,>(arr: T[], r: number) => arr[Math.min(arr.length - 1, Math.floor(r * arr.length))];
function weighted<T>(opts: [T, number][], r: number): T {
  const tot = opts.reduce((s, o) => s + o[1], 0);
  let x = r * tot;
  for (const [v, w] of opts) { if ((x -= w) < 0) return v; }
  return opts[opts.length - 1][0];
}

export interface FaceSpec {
  skin: string; dark: boolean; headW: number; headH: number; jaw: number;
  hair: string; hairColor: string; facial: string; brow: number; eyeGap: number; eyeSize: number;
  nose: number; mouth: number; ears: number; band: boolean; grey: boolean;
  chin: number; lips: number; lid: number; smile: number; eyeCol: string; old: number; recede: number;   // for the portraits
}

/** A stable face for a player (same every time), shaped by era, height and age. */
export function faceOf(p: { id: string; entered: number; ht: number; born?: number }, season: number): FaceSpec {
  const o = (p as any).face ?? {};
  const h = (k: string) => hash01(p.id + 'f' + (o.seed ?? '') + k);
  const era = p.entered;
  const db = lookFor(p.id, season);
  const s = Math.floor(h('skin') * 1000) / 1000;
  const lightShare = era < 1990 ? 0.3 : era < 2005 ? 0.24 : 0.28;
  const skinIdx = s < lightShare ? Math.floor((s / lightShare) * 3) : 2 + Math.floor(((s - lightShare) / (1 - lightShare)) * 6);
  const si = o.skin ?? db?.skin ?? Math.max(0, Math.min(SKINS.length - 1, skinIdx));
  const skin = SKINS[si];
  const dark = si >= 3;
  const age = season - (p.born ?? era - 21);
  const hairOpts: [string, number][] = era < 1986
    ? [['afro', dark ? 5 : 0.5], ['short', 4], ['curly', 2], ['parted', dark ? 0.5 : 4], ['mop', dark ? 0 : 2], ['bald', 0.4]]
    : era < 1996
      ? [['flattop', dark ? 3 : 0.3], ['short', 4], ['fade', dark ? 3 : 1], ['parted', dark ? 0.3 : 3], ['bald', 1.5], ['curly', 1]]
      : era < 2008
        ? [['bald', 3.5], ['buzz', 4], ['cornrows', dark ? 2 : 0], ['short', 3], ['spiky', dark ? 0.3 : 2], ['fro', dark ? 1 : 0]]
        : [['buzz', 3], ['fade', 3], ['dreads', dark ? 2 : 0.3], ['bun', dark ? 0.5 : 1.5], ['fro', dark ? 1.5 : 0], ['bald', 1.5], ['quiff', dark ? 0.5 : 3], ['short', 2]];
  let hair = weighted(hairOpts, h('hair'));
  const grey = age >= 34 && h('grey') < 0.5;
  if (age >= 33 && hair !== 'bald' && h('recede') < 0.25) hair = 'bald';
  if (db?.hair) hair = db.hair;
  if (o.hair) hair = o.hair;
  const hairColor = db?.hairColor ?? (dark ? '#16110d' : pick(['#1b1410', '#3b2414', '#5a3a22', '#8a6a3a', '#c9a35b', '#7a3b1e'], h('hc')));
  const facialOpts: [string, number][] = era < 1990
    ? [['none', 5], ['mustache', 3], ['stubble', 0.5]]
    : era < 2005
      ? [['none', 5], ['goatee', 3], ['stubble', 1.5], ['mustache', 0.6], ['chin', 1]]
      : [['none', 3], ['beard', 4], ['stubble', 2.5], ['goatee', 1.5], ['chin', 1]];
  const facial = o.facial ?? db?.facial ?? (age < 21 && h('young') < 0.6 ? 'none' : weighted(facialOpts, h('facial')));
  const tall = Math.max(-1, Math.min(1, (p.ht - 79) / 6)); // centres and guards
  return {
    skin, dark, grey,
    headW: 25 + 4 * h('hw') - tall * 1.2,
    headH: 31 + 3 * h('hh') + tall * 1.5,
    jaw: 0.2 + 0.6 * h('jaw'),
    hair, hairColor: grey ? '#9a9a9a' : hairColor, facial,
    brow: h('brow'), eyeGap: 9 + 3 * h('eg'), eyeSize: 1.7 + 0.9 * h('es'),
    nose: h('nose'), mouth: h('mouth'), ears: h('ears'),
    band: o.band ?? db?.band ?? (era >= 1998 && h('band') < 0.12),
    chin: h('chin'), lips: dark ? 0.35 + 0.65 * h('lips') : 0.45 * h('lips'), lid: h('lid'), smile: h('smile'),
    eyeCol: si <= 1 && h('ec') < 0.55 ? pick(['#5b7f9e', '#6d8a6a', '#7f8a92', '#8a6a3c'], h('ec2')) : si <= 3 ? pick(['#4d2f18', '#5f3c1e', '#3c2413'], h('ec2')) : '#33200f',
    old: Math.max(0, Math.min(1, Math.round((age - 30) / 7 * 4) / 4)), recede: age >= 30 && h('recede') < 0.5 ? Math.min(1, Math.round((age - 29) / 8 * 4) / 4) : 0,
  };
}

/** Generated portrait in the player's team colours (see portrait.ts). */
export const Face = memo(function Face({ p, season, tid, abbr, size = 28 }: any) {
  if (!p) return null;
  const [ja, jb] = tid ? colorsOf(tid, abbr) : ['#6d727b', '#c9cdd3'];
  return <img className="face" src={portraitURL(faceOf(p, season), ja, jb, size >= 38)} width={size} height={size} alt="" aria-hidden="true" draggable={false} loading="lazy" decoding="async" />;
});

export const HAIR_STYLES: [string, string][] = [
  ['short', 'Short'], ['buzz', 'Buzz cut'], ['fade', 'Fade'], ['bald', 'Bald'], ['afro', 'Afro'], ['fro', 'Small afro'],
  ['flattop', 'Flattop'], ['cornrows', 'Cornrows'], ['dreads', 'Dreads'], ['curly', 'Curly'], ['parted', 'Parted'],
  ['mop', 'Longer'], ['spiky', 'Spiky'], ['quiff', 'Quiff'], ['bun', 'Bun'],
];
export const FACIAL_STYLES: [string, string][] = [
  ['none', 'None'], ['stubble', 'Stubble'], ['mustache', 'Mustache'], ['goatee', 'Goatee'], ['chin', 'Chin strap'], ['beard', 'Beard'],
];

/** Face of a player in his current team's colours. */
export function PFace({ lg, p, size = 26 }: any) {
  const t = p?.tid ? lg.teams[p.tid] : null;
  return <Face p={p} season={lg.season} tid={t?.tid} abbr={t?.abbr} size={size} />;
}
/** Emblem of a team by id. */
export function TLogo({ lg, tid, size = 20 }: any) {
  const t = lg.teams[tid];
  return t ? <Logo t={t} size={size} /> : null;
}
