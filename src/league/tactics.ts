// Team tactics as a coach sets them (NBA 2K-style points of emphasis) and the engine's numbers they turn into.
// tactics as a coach sets them (NBA 2K-style points of emphasis), turned into the engine's numbers
type Opt = { k: string; t: string; v: Record<string, any>; d?: string };
export const GROUPS: { k: string; t: string; side: 'o' | 'd' | 'g'; d: string; opts: Opt[]; from?: number }[] = [
  { k: 'of', t: 'Offensive focus', side: 'o', d: 'Who takes the shots and from where.', opts: [
    { k: 'neutral', t: 'Neutral', v: {} },
    { k: 'star', t: 'Play through star', v: { focus: 1 }, d: 'Your best scorers take more of the shots.' },
    { k: 'ball', t: 'Ball movement', v: { focus: -1 }, d: 'Shots spread out and come a little cleaner – more passes, more turnovers.' },
    { k: 'basket', t: 'Get to basket', v: { three: -1 }, d: 'Fewer threes, more drives and free throws.' },
    { k: 'shooters', t: 'Get shooters open', v: { three: 1 }, d: 'Many more threes – more points per make, more variance.' },
    { k: 'post', t: 'Feed the post', v: { post: 1, three: -0.4 }, d: 'The bigs get it inside: their shots, more fouls drawn.' },
    { k: 'pnr', t: 'Pick & roll', v: { pnr: 1 }, d: 'Guards and bigs run it: easier twos, a few more turnovers.' },
  ] },
  { k: 'tempo', t: 'Offensive tempo', side: 'o', d: 'How fast you play.', opts: [
    { k: 'patient', t: 'Patient', v: { pace: -1 } }, { k: 'avg', t: 'Average', v: {} }, { k: 'push', t: 'Push', v: { pace: 0.5 } }, { k: 'will', t: 'Shoot at will', v: { pace: 1 } },
  ] },
  { k: 'shots', t: 'Shot selection', side: 'o', d: 'Which twos you look for.', opts: [
    { k: 'rim3', t: 'Rim & threes', v: { mid: -1 }, d: 'Analytics: drives to the rim and threes, few long twos – better shots, more turnovers in traffic.' },
    { k: 'balanced', t: 'Balanced', v: {} },
    { k: 'mid', t: 'Mid-range game', v: { mid: 1 }, d: 'Pull-ups and turnarounds: fewer turnovers and threes, harder twos (good mid-range shooters make it pay).' },
  ] },
  { k: 'contact', t: 'Attacking contact', side: 'o', d: 'Going into the defender or around him.', opts: [
    { k: 'avoid', t: 'Avoid contact', v: { draw: -1 }, d: 'Fewer free throws – and fewer charges and offensive fouls.' },
    { k: 'neutral', t: 'Neutral', v: {} },
    { k: 'draw', t: 'Draw fouls', v: { draw: 1 }, d: 'Into the body: more free throws and foul trouble for them – more charges called.' },
  ] },
  { k: 'clutch', t: 'Late-game go-to', side: 'o', d: 'Who takes the shots in a close finish.', opts: [
    { k: 'share', t: 'Open man', v: { clutch: -1 }, d: 'Nobody forces it: the ball finds whoever is open.' },
    { k: 'auto', t: 'Auto', v: {} },
    { k: 'star', t: 'Star takes it', v: { clutch: 1 }, d: 'Your best scorer gets it every time – they know it is coming.' },
    { k: 'hot', t: 'Hot hand', v: { hot: 1 }, d: 'Whoever is scoring tonight gets more shots (from the second quarter on).' },
  ] },
  { k: 'hunt', t: 'Mismatches', side: 'o', d: 'Going at the weakest defender.', opts: [
    { k: 'ignore', t: 'Run the offense', v: { hunt: -1 }, d: 'The plays decide who shoots, not who guards him.' },
    { k: 'auto', t: 'Auto', v: {} },
    { k: 'hunt', t: 'Hunt mismatches', v: { hunt: 1 }, d: 'Find the weak or small defender every trip – the ball sticks a little, a few more turnovers.' },
  ] },
  { k: 'oreb', t: 'Offensive rebounding', side: 'o', d: 'After your misses: go for the board or get back.', opts: [
    { k: 'limit', t: 'Limit transition', v: { crash: -1 }, d: 'Fewer second chances, fewer breaks against you.' },
    { k: 'some', t: 'Some crash, others run', v: {} },
    { k: 'crash', t: 'Crash the glass', v: { crash: 1 }, d: 'More second chances – more fast breaks against you.' },
  ] },
  { k: 'df', t: 'Defensive focus', side: 'd', d: 'What you take away.', opts: [
    { k: 'paint', t: 'Protect the paint', v: { scheme: -1 }, d: 'Fewer and harder twos for them – more threes.' },
    { k: 'neutral', t: 'Neutral', v: {} },
    { k: 'perim', t: 'Limit perimeter', v: { scheme: 1 }, d: 'Fewer and harder threes – easier twos.' },
  ] },
  { k: 'aggr', t: 'Defensive aggression', side: 'd', d: 'How hard you guard.', opts: [
    { k: 'cons', t: 'Conservative', v: { press: -1, phys: -0.5 }, d: 'Few fouls and few turnovers forced – easier shots for them.' },
    { k: 'neutral', t: 'Neutral', v: {} },
    { k: 'phys', t: 'Physical', v: { phys: 1 }, d: 'Every shot contested – more fouls, foul trouble.' },
    { k: 'press', t: 'Pressure', v: { press: 1, phys: 0.3 }, d: 'Gamble for steals – more turnovers, more fouls.' },
  ] },
  { k: 'dreb', t: 'Defensive rebounding', side: 'd', d: 'After their misses.', opts: [
    { k: 'run', t: 'Run in transition', v: { dreb: -1 }, d: 'Leak out for breaks – they get more offensive rebounds.' },
    { k: 'neutral', t: 'Some crash, others run', v: {} },
    { k: 'crash', t: 'Crash the glass', v: { dreb: 1 }, d: 'Everybody boxes out – fewer breaks for you.' },
  ] },
  { k: 'cover', t: 'Pick & roll coverage', side: 'd', d: 'How your bigs and guards play the screen.', opts: [
    { k: 'auto', t: 'Auto', v: {} },
    { k: 'drop', t: 'Drop', v: { cover: 'drop' }, d: 'The big stays back: the rim is protected, guards get pull-up threes.' },
    { k: 'switch', t: 'Switch', v: { cover: 'switch' }, d: 'No open man – but their bigs post up smaller defenders.' },
    { k: 'blitz', t: 'Blitz', v: { cover: 'blitz' }, d: 'Trap the ball-handler: turnovers – and open shooters when it fails.' },
  ] },
  { k: 'dbl', t: 'Double the star', side: 'd', d: 'Their top scorer.', opts: [
    { k: 'never', t: 'Never', v: { dbl: -1 }, d: 'He gets his – but nobody else gets open looks.' },
    { k: 'auto', t: 'Auto', v: {} },
    { k: 'always', t: 'Always', v: { dbl: 1 }, d: 'The ball goes elsewhere or he turns it over – kick-out threes are open.' },
  ] },
  { k: 'fcp', t: 'Full-court press', side: 'd', d: 'Pick up the ball the length of the floor.', opts: [
    { k: 'never', t: 'Never', v: { fcp: -1 }, d: 'Not even late when behind – fresh legs, no gambles.' },
    { k: 'auto', t: 'Late only', v: {}, d: 'Only when behind in the last minutes (the coach decides).' },
    { k: 'makes', t: 'After scores', v: { fcp: 0.5 }, d: 'Half the time after you score: turnovers and a faster game – tired legs, and easy baskets when they break it.' },
    { k: 'always', t: 'All game', v: { fcp: 1 }, d: 'Forty minutes of pressure: many turnovers, a fast game – your players tire much faster.' },
  ] },
  { k: 'foul', t: 'Fouling when behind', side: 'd', d: 'Stopping the clock at the end.', opts: [
    { k: 'never', t: 'Never', v: { foulLate: -1 }, d: 'Play it out – foul only down one or two with the shot clock off.' },
    { k: 'auto', t: 'Auto', v: {} },
    { k: 'early', t: 'Early', v: { foulLate: 1 }, d: 'From the last 1:30, even down four possessions – more chances to come back, a lost game gets ugly.' },
  ] },
  { k: 'zone', t: 'Zone defense', side: 'd', d: 'Zone instead of man-to-man (legal from 2001–02).', from: 2002, opts: [
    { k: 'never', t: 'Never', v: { zone: -1 } }, { k: 'auto', t: 'Auto', v: {} }, { k: 'often', t: 'Often', v: { zone: 1 } },
  ] },
  { k: 'load', t: 'Starters\' minutes', side: 'g', d: 'How long your best players stay on (when the coach sets the minutes).', opts: [
    { k: 'rest', t: 'Load management', v: { load: -1 }, d: 'Fewer minutes for the starters: fresher legs, fewer injuries – a weaker team on the floor.' },
    { k: 'auto', t: 'Auto', v: {} },
    { k: 'ride', t: 'Ride the starters', v: { load: 1 }, d: 'More minutes for the best players – tired legs late in games and more wear.' },
  ] },
  { k: 'fsit', t: 'Foul trouble', side: 'g', d: 'When a player with fouls sits.', opts: [
    { k: 'play', t: 'Let them play', v: { fsit: -1 }, d: 'Nobody sits for fouls before his fifth – the best stay on, some foul out.' },
    { k: 'auto', t: 'Auto', v: {}, d: 'Two in the first quarter, three in the half, four in the third, five in the fourth.' },
    { k: 'sit', t: 'Sit early', v: { fsit: 1 }, d: 'One foul sooner – nobody fouls out, the stars miss more minutes.' },
  ] },
  { k: 'garb', t: 'Blowouts', side: 'g', d: 'When the game is decided.', opts: [
    { k: 'never', t: 'Starters stay on', v: { garb: -1 }, d: 'Only a 30-point game in the last two minutes empties the bench.' },
    { k: 'auto', t: 'Auto', v: {} },
    { k: 'early', t: 'Empty the bench early', v: { garb: 1 }, d: 'Rest the starters from a 16-point lead in the fourth – minutes for the young, risk of a comeback.' },
  ] },
];
export const SYSTEMS: { k: string; t: string; d: string; set: Record<string, string> }[] = [
  { k: 'balanced', t: 'Balanced', d: 'Nothing forced.', set: {} },
  { k: 'grit', t: 'Grit and Grind', d: 'Slow, inside, physical, every board.', set: { of: 'post', tempo: 'patient', oreb: 'crash', df: 'paint', aggr: 'phys', dreb: 'crash' } },
  { k: 'space', t: 'Pace and Space', d: 'Push it, shooters open, get back.', set: { of: 'shooters', tempo: 'push', oreb: 'limit', df: 'perim', dreb: 'run' } },
  { k: 'seven', t: '7 seconds', d: 'Shoot early, threes, run, switch everything.', set: { of: 'shooters', tempo: 'will', oreb: 'limit', dreb: 'run', cover: 'switch', shots: 'rim3' } },
  { k: 'analytics', t: 'Analytics', d: 'Rim, threes and free throws – no long twos.', set: { of: 'shooters', shots: 'rim3', contact: 'draw', tempo: 'push', oreb: 'limit' } },
  { k: 'hell', t: 'Forty minutes of hell', d: 'Press the whole game, gamble, run.', set: { tempo: 'will', aggr: 'press', fcp: 'always', dreb: 'run', oreb: 'crash' } },
  { k: 'mid90s', t: '90s half court', d: 'Slow, post and mid-range, physical, clock-stopping fouls.', set: { of: 'post', tempo: 'patient', shots: 'mid', aggr: 'phys', df: 'paint', foul: 'early' } },
  { k: 'triangle', t: 'Triangle', d: 'Patient ball movement.', set: { of: 'ball', tempo: 'patient' } },
  { k: 'postc', t: 'Post centric', d: 'Through the bigs.', set: { of: 'post', oreb: 'crash' } },
  { k: 'perim', t: 'Perimeter centric', d: 'Pick and roll and the guards.', set: { of: 'pnr', tempo: 'push' } },
  { k: 'star', t: 'Star system', d: 'The ball goes to your best player.', set: { of: 'star', clutch: 'star' } },
  { k: 'helio', t: 'Heliocentric', d: 'One star runs everything: he hunts the weak defender, takes the last shot and plays big minutes.', set: { of: 'star', hunt: 'hunt', clutch: 'star', load: 'ride', fsit: 'play' } },
  { k: 'defense', t: 'Defense first', d: 'Slow, physical, protect the rim, double the star.', set: { tempo: 'patient', df: 'paint', aggr: 'phys', dreb: 'crash', dbl: 'always' } },
];
/** The engine's numbers from the coach's choices. */
export function tacFrom(ch: Record<string, string>, fam?: (g: string, o: string) => number) {
  const t: any = { pace: 0, three: 0, crash: 0, press: 0 };
  for (const g of GROUPS) {
    const o = g.opts.find(o => o.k === ch[g.k]) ?? g.opts.find(o => !Object.keys(o.v).length) ?? g.opts[0];
    const f = fam && Object.keys(o.v).length ? fam(g.k, o.k) : 1;
    // a tactic not yet learned is played only in part: its emphases at the strength of the team's familiarity
    for (const [k, v] of Object.entries(o.v)) t[k] = typeof v === 'number' ? v * f : f >= 0.5 ? v : t[k];
  }
  return t;
}

/**
 * Familiarity: a team plays a tactic fully only once it knows it – about ten games (FAM.gain a game from FAM.start);
 * a tactic left unused fades slowly (FAM.decay a game), so going back to an old one is quicker than learning a new one.
 * Switching every game means always playing half-learned tactics.
 */
export const FAM = { start: 0, gain: 0.09, decay: 0.985, neutral: 0 };
/**
 * A small correction keeps most of what was learned: within a group the options are steps of one scale (patient …
 * shoot at will, conservative … pressure, protect the paint … limit the perimeter), so the next step keeps 85% of the
 * familiarity of the one the team knows, two steps 60%. Options of a different kind (who takes the shots, the
 * pick-and-roll coverage) share less (35%).
 */
const NOMINAL = new Set(['of', 'cover', 'clutch']);
export function famSim(g: string, a: string, b: string) {
  if (a === b) return 1;
  if (NOMINAL.has(g)) return 0.35;
  const G = GROUPS.find(x => x.k === g); if (!G) return 0;
  const d = Math.abs(G.opts.findIndex(o => o.k === a) - G.opts.findIndex(o => o.k === b));
  return d <= 1 ? 0.85 : d === 2 ? 0.6 : 0.4;
}
export function famOf(fam: Record<string, Record<string, number>> | undefined, g: string, o: string) {
  let f = fam?.[g]?.[o] ?? FAM.start;
  for (const [k, v] of Object.entries(fam?.[g] ?? {})) if (k !== o) f = Math.max(f, v * famSim(g, o, k));
  // the neutral way of playing is half-known to everyone: a step away from it is not learned from zero
  const G = GROUPS.find(x => x.k === g), neu = G?.opts.find(x => !Object.keys(x.v).length);
  if (neu && neu.k !== o) f = Math.max(f, FAM.neutral * famSim(g, o, neu.k));
  return f;
}
/** A new league starts from zero: each team learns its tactics in the first games (about ten for one option).
 *  What a team knew carries into the next season; only new tactics are learned again. */
export function resetFam(teams: Record<string, { fam?: Record<string, Record<string, number>> }>) { for (const t of Object.values(teams)) t.fam = {}; }
/** After a game: the tactics used get more familiar, the others fade. */
export function famUpdate(t: { fam?: Record<string, Record<string, number>> }, ch: Record<string, string>) {
  const first = false;
  const fam = (t.fam ??= {});
  for (const g of GROUPS) {
    const cur = ch[g.k] ?? defaultChoice(g);
    for (const o of g.opts) {
      if (!Object.keys(o.v).length) continue;
      const m = (fam[g.k] ??= {});
      if (o.k === cur) m[o.k] = first ? 1 : Math.min(1, Math.round((famOf(fam, g.k, o.k) + FAM.gain) * 1000) / 1000);
      else if (m[o.k] != null) { m[o.k] = Math.round(m[o.k] * FAM.decay * 1000) / 1000; if (m[o.k] < 0.05) delete m[o.k]; }
    }
  }
}
export const defaultChoice = (g: typeof GROUPS[number]) => (g.opts.find(o => !Object.keys(o.v).length) ?? g.opts[0]).k;
