// Sprites for the Flooded Crypt: its monsters, breakable props and the miniboss.
// Grids are drawn without outlines; outlineGrid() adds the dark outline. 'o' inside a grid = dark pixel.

import { S, makeSprite, silhouette, outlineGrid } from './sprites.js';

const BONE = { B: '#e6dfc8', b: '#aea48a', d: '#6f6754', e: '#7fe8ff' };

const SKELETON = [
  '....BBBB.....',
  '...BBBBBB....',
  '...BeBBeB....',
  '...BBBBBb....',
  '....BobB.....',
  '.....bb...s..',
  '...bBBBBb.sS.',
  '..B.bBBb.BsS.',
  '..B.BbbB.BsS.',
  '..b.bBBb.hh..',
  '....bBBb..h..',
  '....BbbB.....',
  '....B..B.....',
  '....B..B.....',
  '....b..b.....',
  '...bb..bb....',
];
const ARCHER = [
  '...HHHHH....w',
  '..HHHHHHH..wt',
  '..HBeBBeH.w.t',
  '..HBBBBBH.w.t',
  '...BobB..w..t',
  '....bb...w..t',
  '..hHHHHh.w..t',
  '..B.HHH.Bw..t',
  '..B.BbbB.w..t',
  '..b.bBBb..w.t',
  '....BbbB..w.t',
  '....B..B...wt',
  '....B..B....w',
  '....b..b.....',
  '...bb..bb....',
];
const SLIME = [
  '.....GGGG.....',
  '...GGGGGGGG...',
  '..GGLLGGGGGG..',
  '.GGLLGGGGGGGG.',
  '.GGGGoGGGoGGG.',
  'GGGGGoGGGoGGGG',
  'GGGGGGGGGGGGGG',
  'gGGGGGGGGGGGGg',
  '.gggggggggggg.',
];
const SLIMELET = [
  '..GGGG..',
  '.GLGGGG.',
  'GGoGGoGG',
  'GGGGGGGG',
  '.gggggg.',
];
const BAT_UP = [
  'M.............M',
  'MM...........MM',
  'MMM..m...m..MMM',
  '.MMMmMMMMMmMMM.',
  '..MMMMeMeMMMM..',
  '....mMMMMMm....',
  '.....MfMfM.....',
  '......mMm......',
];
const BAT_DOWN = [
  '.....m...m.....',
  '....mMMMMMm....',
  '...MMMeMeMMM...',
  '.MMMMMMMMMMMMM.',
  'MMMm.MfMfM.mMMM',
  'MM....mMm....MM',
  'M.............M',
];
const GHOST = [
  '....PPPP....',
  '..PPPPPPPP..',
  '.PPPPPPPPPP.',
  '.PPooPPooPP.',
  '.PPooPPooPp.',
  'PPPPPPPPPPPp',
  'PPPPPooPPPPp',
  'PPPPPooPPPPp',
  'PPPPPPPPPPpp',
  'pPPPPPPPPPpp',
  'pP.PPp.PPp.p',
  'p...p...p...',
];
const CRATE = [
  'llllllllllllll',
  'lWWWWWWWWWWWWw',
  'lWwWWWWWWWWwWw',
  'lWWwWWWWWWwWWw',
  'lWWWwWWWWwWWWw',
  'lWWWWwWWwWWWWw',
  'lWWWWWwwWWWWWw',
  'lWWWWwWWwWWWWw',
  'lWWWwWWWWwWWWw',
  'lWWwWWWWWWwWWw',
  'lWwWWWWWWWWwWw',
  'lWWWWWWWWWWWWw',
  'wwwwwwwwwwwwww',
];
const URN = [
  '...dddd...',
  '..LCCCCc..',
  '...CCCc...',
  '..LCCCCc..',
  '.LCCCCCCc.',
  'LCCCCCCCCc',
  'LCCLLCCCCc',
  'LCCCCCCCcc',
  '.CCCCCCCc.',
  '.cCCCCCcc.',
  '..cccccc..',
];
// The Drowned Warden: left half, mirrored to make the whole body. The greatsword is drawn in code.
const WARDEN_HALF = [
  '..H...........',
  '..HH..........',
  '...HH.........',
  '....HHH...aaaa',
  '.....HHHaaALLL',
  '.......aAALLLL',
  '.......aAAAAAA',
  '.......aAAoeeA',
  '.......aAAAAAA',
  '........aAAAAA',
  '.........bBBBB',
  '...aaaa...bBBb',
  '.aaALLLaa.aBBB',
  'aALLLLLLAaABbB',
  'aALLLLLLLAAbBb',
  'aAAAAAAAAAABbB',
  '.aAAAAAaAAbBBb',
  '..CaaaaCAABbbB',
  '..CBb.CCAABBBB',
  '..CBb.CCAAAAAA',
  '..CBb.CCaMaMaM',
  '..CbB.CCAAAAAA',
  '..CBB.CcAAaAAA',
  '..CLLLCcAAaAA.',
  '..CLLLCcAAaAA.',
  '..cLLLCcaAa...',
  '..cCcCccAAa...',
  '...CcCc.AAa...',
  '...c.c..AAa...',
  '...C.c..LAa...',
  '........LAA...',
  '.......aLLAa..',
  '.......aAAAAa.',
  '.......aaaaaa.',
];

// ---- Miniboss: the Crypt Hound. A huge skeletal dog with a mane of ghost-fire. Faces right; two running frames.
const HOUND_TOP = [
  '.........................F..F.....',
  '........................FfFFfF....',
  '.........................bBBBBb...',
  '........................bBBBBBBB..',
  '........................BBeBBBBBBb',
  '..F........F.F.F.F.....bBBBBBBBBBB',
  '.Ff.......FfFfFfFfF...bBBBBdoooooB',
  '..fb.....bBBBBBBBBBbbbBBBBbBBBBBb.',
  '...bBbbbBBdBdBdBdBBBBBBBb.B.B.B...',
  '....bBBBBdBdBdBdBBBBBBBb..........',
  '......bBBdBdBdBdBBBBBb............',
  '......bBBBBBBBBBBBBBb.............',
];
const HOUND_RUN_A = [ // legs stretched out
  '.....bBb.......bBBb...............',
  '....bBb.........bBb...............',
  '...bBb...........bBb..............',
  '...Bb.............bBb.............',
  '..bB...............bB.............',
  '.bBB...............bBB............',
];
const HOUND_RUN_B = [ // legs gathered under
  '.......bBb....bBBb................',
  '.......bBb....bBb.................',
  '........bBb..bBb..................',
  '........bB...bB...................',
  '.......bB....bB...................',
  '......bBB...bBB...................',
];

// ---- Final boss: the Moon-Eater Golem. A hulk of crypt stone with moonstone crystals growing out of it,
// one great eye, and a moonstone core in its chest. Left half; mirrored.
const GOLEM_HALF = [
  '...C................',
  '..cCC.........rrrrrr',
  '..cCC........rRRRRRR',
  '.rrCCrr......rRlRRRR',
  'rRRRRRRr.....rRRRRRR',
  'rRlRRRRRr....rRroooE',
  'rRRRRRRRr....rRRRRRR',
  'rRRRMRRRRrrrrRRRRRRR',
  'rRRMMRRRRRRRRRRRRRRR',
  '.rRRRRRRrRRRRRRRRRRR',
  '.rRRRRr.rRRRRRRRRRRR',
  '.rRRRRr.rRRRRRRrcccc',
  '.rRlRRr.rRRRRRRrcCCC',
  '.rRRRRr.rRRRRRRrcCWW',
  '.rRRRRr.rRRRRRRrcCWW',
  '.rRRRRr.rRRRRRRrcCCC',
  '.rRRRRr.rRRMRRRRrccc',
  '.rRRRRr.rRRMMRRRRrrr',
  '.rRRRRr.rRRRRRRRRRRR',
  '.rRRRRr.rRRRRRRRRRRR',
  '.rRRRRr..rRRRRRRRRRR',
  'rRRRRRRr.rRRRlRRRRRR',
  'rRlRRRRRr.rRRRRRRRRR',
  'rRRRRRRRr.rrrRRRRRrr',
  'rRRRRRRRr..rRRRRRr..',
  '.rRRRRRr...rRRRRRr..',
  '..rrrrr....rRRRRRr..',
  '...........rRlRRRr..',
  '..........rRRRRRRr..',
  '..........rRRRRRRRr.',
  '..........rrrrrrrrr.',
];
const PYLON = [
  '...C...',
  '..cCC..',
  '..cCW..',
  '.ccCCC.',
  '.cCCWC.',
  '.cCCWC.',
  '.cCCCC.',
  '.ccCCC.',
  '..cCC..',
  '..cCC..',
  'rRRRRRr',
  'rRlRRRr',
  'rrrrrrr',
];

export function buildCryptSprites() {
  const add = (name, rows, pal, white = true) => {
    S[name] = makeSprite(outlineGrid(rows), pal);
    if (white) { S[name + 'W'] = silhouette(S[name], '#ffffff'); S[name + 'T'] = silhouette(S[name], '#ffb347'); }
  };
  add('skeleton', SKELETON, { ...BONE, S: '#9a8f88', s: '#d6d0cc', h: '#5a3a22' });
  add('archer', ARCHER, { ...BONE, H: '#4a5a48', h: '#33402f', w: '#8a5a34', t: '#efe6d2' });
  const slimePal = { G: '#5fd3a8', g: '#2f8a6e', L: '#d4fff0' };
  add('slime', SLIME, slimePal);
  add('slimelet', SLIMELET, slimePal);
  const batPal = { M: '#5b4a85', m: '#352b52', e: '#ff4d6d', f: '#f1efff' };
  add('bat', BAT_UP, batPal); add('batB', BAT_DOWN, batPal);
  add('ghost', GHOST, { P: '#d6efff', p: '#8fb4d8' });
  add('crate', CRATE, { W: '#8a5a34', w: '#5e3a22', l: '#b07a48' });
  add('urn', URN, { C: '#7a6f9a', c: '#4f4769', L: '#a39db8', d: '#1b1626' });
  const warden = WARDEN_HALF.map(r => r + [...r].reverse().join(''));
  // Crypt Hound: teal ghost-fire, then red when it frenzies
  const houndPal = { ...BONE, F: '#7fe8ff', f: '#2f9fbf' }, houndRed = { ...BONE, e: '#ff4d5e', F: '#ff6a4a', f: '#b0302a' };
  add('hound', [...HOUND_TOP, ...HOUND_RUN_A], houndPal); add('houndB', [...HOUND_TOP, ...HOUND_RUN_B], houndPal);
  add('houndR', [...HOUND_TOP, ...HOUND_RUN_A], houndRed); add('houndBR', [...HOUND_TOP, ...HOUND_RUN_B], houndRed);
  // Moon-Eater Golem
  const golem = GOLEM_HALF.map(r => r + [...r].reverse().join(''));
  const stone = { R: '#5a5470', r: '#3a3450', l: '#8a84a0', M: '#4f7a3a', C: '#9fe8ff', c: '#3f8fc0', W: '#f4fbff', E: '#c4f5ff' };
  add('golem', golem, stone);
  add('golemR', golem, { ...stone, C: '#ffd0f0', c: '#b05fd0', W: '#ffffff', E: '#ff9ae0' }); // last phase: the moonstone burns violet
  add('pylon', PYLON, stone);
  add('warden', warden, { H: '#d8cfb0', A: '#4f5a6b', a: '#343c4a', L: '#8592a8', B: '#e6dfc8', b: '#aea48a', e: '#7fe8ff', C: '#2f5652', c: '#1d3634', M: '#5f9a52' });
}
