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
// Powder keg: a dark barrel with iron hoops and a red skull mark.
const KEG = [
  '..wwwwwwww..',
  '.wllllllllw.',
  'wbbbbbbbbbbw',
  'wWWWWWWWWWWw',
  'wWWWrrrWWWWw',
  'wWWrrkrrWWWw',
  'wWWWrrrWWWWw',
  'wbbbbbbbbbbw',
  'wWWWWWWWWWWw',
  'wWWWWWWWWWWw',
  'wbbbbbbbbbbw',
  '.wwwwwwwwww.',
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
// Builds a grid by stamping parts onto a blank w x h canvas ('.' in a part is see-through).
function compose(w, h, parts) {
  const g = Array.from({ length: h }, () => Array(w).fill('.'));
  for (const [x, y, rows] of parts) rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.' && g[y + j] && x + i < w) g[y + j][x + i] = ch; }));
  return g.map(r => r.join(''));
}
// ---- Miniboss: the Crypt Hound. A huge skeletal dog with ghost-fire along its spine. Faces right.
// B bone, b bone shade, d deep shadow, o socket, e eye glow, F/f ghost-fire, t teeth
const H_HEAD = [
  '....bBBBBb.......',
  '..bBBBBBBBBb.....',
  '.bBBooBBBBBBBb...',
  '.bBBoeBBBBBBBBBb.',
  'bBBBBBBBBBBBBBBBb',
  'bBBBBBbdddddddddb',
  '.bBbbdtdtdtdtdtd.',
  '..bBBdddddddddb..',
  '..bBBBtBtBtBtBb..',
  '...bbBBBBBBBBb...',
  '.....bbbbbbbb....',
];
const H_FIRE = [
  '..F.......F........F.....',
  '.FfF..F..FfF..F...FfF..F.',
  '.ffF.FfF.fFf.FfF..fFf.FfF',
  '..f..ff...f..ff....f..ff.',
];
const H_BODY = [
  '.....bBb.bBb.bBb.bBb.bBb.bBb..',  // vertebrae
  '...bBBBBBBBBBBBBBBBBBBBBBBBBBb',  // spine
  '..bBBBbbBBbBBbBBbBBbBBbBBbBBb.',
  '.bBddBb..BddBddBddBddBddBddb..',  // pelvis + ribs (curved bars with dark gaps)
  '.bBdddBb.BddBddBddBddBddBdb...',
  '..bBBBb...BdBddBddBddBddBb....',
  '...bb......BdBddBddBddBdb.....',
  '............bBBbBBbBBbBb......',  // sternum
];
const H_NECK = ['...bB', '..bBB', '.bBBb', 'bBBb.', 'Bb...'];
const H_TAIL = ['F.....', 'fF....', '.bB...', '..bB..', '...bBb', '....bB'];
// legs: [back leg, front leg] for two run frames
const LEG_A = { back: ['.bB.', 'bB..', 'Bb..', 'B...', 'Bb..', 'bB..', '.bB.', '.bBB'], front: ['bB..', '.bB.', '..bB', '..bB', '.bB.', 'bB..', 'Bb..', 'BBb.'] };
const LEG_B = { back: ['.bB', '.bB', 'bB.', 'bB.', '.bB', '..B', '..B', '.BB'], front: ['.bB', '.bB', 'bB.', 'bB.', 'Bb.', 'Bb.', '.B.', 'BB.'] };
function houndGrid(legs) {
  return compose(48, 24, [
    [5, 0, H_FIRE],
    [0, 3, H_TAIL],
    [4, 4, H_BODY],
    [31, 2, H_NECK],
    [31, 0, H_HEAD],
    [7, 11, legs.back], [12, 11, legs.back.map(r => r.replace(/B/g, 'b'))],   // far legs in shade
    [24, 12, legs.front], [29, 12, legs.front.map(r => r.replace(/B/g, 'b'))],
  ]);
}

// ---- Final boss: the Moon-Eater Golem. Hunched stone giant: crystal-crowned shoulders, a head sunk between them
// with one glowing eye, a moonstone core in its chest, huge fists down by the floor. Left half; mirrored.
// l lit stone, R stone, r shaded, d deep shadow, k crack, M/g moss, C/c crystal, W white-hot, E eye
const GOLEM_HALF = [
  '.......C....................',
  '......cC................C...',
  '......cCC.....C........cC...',
  '.....ccCC....cC........cCC..',
  '.....cCCW....cCC......ccCW..',
  '....ccCCC...ccCC......cCCC..',
  '....cCCCC.ccCCCC...dllllllll',
  '..ddcCCCCccCCCCdd.dlRRRRRRRR',
  '.dlllcCCCcCCCllld.dlRRRRRRRR',
  'dllRRRlllllllRRRrddrRRRRRRRR',
  'dlRRRRRRRRRRRRRRRrdrrrrrrrrr',
  'dlRRRRkRRRRRRRRRRrdrdddddEEE',
  'dlRRRkRRRRRRRRRRRrdrddddddEE',
  'dRRRRRkRRRRRRRRRrrdrRRRRRRRR',
  'drRRRRRRRRRRRRRrrdrRRRrrRRRR',
  '.drRRRRRRRRRRRrrdlRRRRRRRRRR',
  '..drrRRRRRRRrrdlRRRRRRRRRRRR',
  '..dRRrrrrrrrddlRRRRRRRRRRRRR',
  '.dlRRRRRRRRd.dlRRRRRRRRRRRRR',
  '.dlRRRRRRRRd.dRRRRRRRRRRdddd',
  '.dlRRMMRRRRd.dRRRRRRRRRRdccc',
  '.dRRRMgRRRRd.dRRRRRRRRRdcCCC',
  '.dRRRRRRRRrd.dRRRkRRRRRdcCWW',
  '.dRRRRRRRRrd.dRRRRkRRRRdcCWW',
  '.drRRRRRRrrd.dRRRRRRRRRdcCWW',
  '..dRRRRRRrd..dRRRRRRRRRdcCCC',
  '..dlRRRRRRd..dRRRRRRRRRRdccc',
  '.dlRRRRRRRRd.drRRRRRRRRRRddd',
  'dlRRRRRRRRRRd.drRRRRMRRRRRRR',
  'dlRRRRRRRRRRd.drRRRRMgRRRRRR',
  'dRRRRkRRRRRRd..drRRRRRRRRRRR',
  'dRRRRRkRRRRRd..drrRRRRRRRRRR',
  'dRRRRRRRRRRrd...drrrrrrrrrrr',
  'drRRRRRRRRRrd...dlRRRRRRRRRR',
  'drRRRRRRRRrrd...dRRRRRRRRRRR',
  '.drRRRRRRrrd....drRRRRRrrrrr',
  'dlllRRRRRlllld..ddrRRRRd....',
  'dlRRlRRRlRRRRd...dRRRRRd....',
  'dRRRRRRRRRRRRd...dlRRRRd....',
  'dRRRRRRRRRRRrd...dlRRRRd....',
  'drRRRRRRRRRrrd...dRRRRRd....',
  '.drrrrrrrrrrd...dlRRRRRRd...',
  '..dddddddddd....dRRRRRRRd...',
  '................drrrrrrrrd..',
  '................dddddddddd..',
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

// ---- Mimic: a treasure chest with eyes on its lid; open = rows of teeth and a long tongue
const MIMIC = [
  '..oooooooooo..',
  '.obbbbbbbbbbo.',
  'obBrBBBBBBrBbo',
  'oyyyyyyyyyyyyo',
  'obBBBByyBBBBbo',
  'obbbbyWWybbbbo',
  'obBBBByyBBBBbo',
  'obbbbbbbbbbbbo',
  'oyyyyyyyyyyyyo',
  '.oooooooooooo.',
];
const MIMIC_OPEN = [
  '..oooooooooo..',
  '.obbbbbbbbbbo.',
  'obBrBBBBBBrBbo',
  'oyyyyyyyyyyyyo',
  'otktktktktktko',
  'okkkkkkkkkkkko',
  'okkkTTTTTkkkko',
  'okkkkTTTTTTkko',
  'oktktktktktkto',
  'oyyyyyyyyyyyyo',
  'obBBBByyBBBBbo',
  'obbbbbbbbbbbbo',
  'oyyyyyyyyyyyyo',
  '.oooooooooooo.',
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
  add('keg', KEG, { W: '#6e4a2c', w: '#3e2818', l: '#9a6a40', b: '#5a5470', r: '#c0303a', k: '#1b1626' });
  const warden = WARDEN_HALF.map(r => r + [...r].reverse().join(''));
  // Crypt Hound: teal ghost-fire, then red when it frenzies
  const houndPal = { ...BONE, d: '#4a4434', o: '#1b1626', e: '#7fe8ff', t: '#f4efe0', F: '#7fe8ff', f: '#2f9fbf' }, houndRed = { ...houndPal, e: '#ff4d5e', F: '#ff6a4a', f: '#b0302a' };
  const hA = houndGrid(LEG_A), hB = houndGrid(LEG_B);
  add('hound', hA, houndPal); add('houndB', hB, houndPal); add('houndR', hA, houndRed); add('houndBR', hB, houndRed);
  // Moon-Eater Golem
  const golem = GOLEM_HALF.map(r => r + [...r].reverse().join(''));
  const stone = { l: '#9a94b4', R: '#625c7c', r: '#46405e', d: '#2a2440', k: '#2a2440', M: '#4f7a3a', g: '#33572a', C: '#9fe8ff', c: '#3f8fc0', W: '#f4fbff', E: '#c4f5ff' };
  add('golem', golem, stone);
  add('golemR', golem, { ...stone, C: '#ffd0f0', c: '#b05fd0', W: '#ffffff', E: '#ff9ae0' }); // last phase: the moonstone burns violet
  add('pylon', PYLON, stone);
  const mimicPal = { B: '#8a5a34', b: '#5e3a22', y: '#e0b84a', W: '#fff3b0', k: '#120d0a', r: '#ff4d5e', t: '#f4efe0', T: '#d04a6a' };
  add('mimic', MIMIC, mimicPal); add('mimicOpen', MIMIC_OPEN, mimicPal);
  // The Warden: standing, two walking frames (one leg lifted each), and red-eyed versions for when it rages.
  const wPal = { H: '#d8cfb0', A: '#4f5a6b', a: '#343c4a', L: '#8592a8', B: '#e6dfc8', b: '#aea48a', e: '#7fe8ff', C: '#2f5652', c: '#1d3634', M: '#5f9a52' };
  const lift = (g, c0, c1) => { const rows = g.map(r => [...r]); for (let y = 25; y < g.length; y++) for (let x = c0; x <= c1; x++) rows[y][x] = y + 2 < g.length ? g[y + 2][x] : '.'; return rows.map(r => r.join('')); };
  const wA = lift(warden, 7, 11), wB = lift(warden, 16, 20);
  for (const [sfx, pal] of [['', wPal], ['R', { ...wPal, e: '#ff4d5e' }]]) { add('warden' + sfx, warden, pal); add('wardenA' + sfx, wA, pal); add('wardenB' + sfx, wB, pal); }
}
