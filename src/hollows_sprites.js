// Sprites for the Geode Hollows: its monsters, its three bosses and its props. Same rules as crypt_sprites.js:
// grids are drawn without outlines (outlineGrid adds them), they face right, and '_HALF' grids are the left half
// of something symmetric (mirrored when built).
import { later, S, makeSprite, silhouette, outlineGrid } from './sprites.js';

const mirror = half => half.map(r => r + [...r].reverse().join(''));

// ---- Shardling: a little rock crab with crystals growing out of its back. Comes in packs.
const SHARDLING = [
  '....L..C....',
  '...LCc.Cc...',
  '..RLCcRCcR..',
  '.RRRRRRRRRR.',
  '.RrrrrrrrrRe',
  '..rrrrrrrrr.',
  '.l.l.l.l.l.l',
];
// ---- Glimmer Spider: a pale glittering abdomen (left), a dark head with pink eyes (right)
const GLIMSPIDER = [
  '..SSSS.........',
  '.SWSSgSS.......',
  'SSSgSSSSs.HH...',
  'SgSSSSWSsHHHHe.',
  '.SSsSSSsHHhHHe.',
  '..sssssHhHHHH..',
  '.l.l.lhl.l.l...',
  'l.l..l..l..l.l.',
  'l..l.....l....l',
];
// ---- Living Geode: a round rock. Shut, it shrugs off hits; open, its crystal heart glares (and shoots)
const GEODE_SHUT = [
  '....RRRRRR....',
  '..RRhhRRRRRR..',
  '.RRhRRRRRRRRr.',
  'RRhRRRRRRRRRrr',
  'RRRRRRkRRRRRrr',
  'RRRRRRRkRRRrrr',
  'RRRRRRRkkRrrrr',
  '.RRRRRRRRrrrr.',
  '..rrrrrrrrrr..',
  '....rrrrrr....',
];
const GEODE_OPEN = [
  '..RRhhRRRRRR..',
  '.RRhRRRRRRRrr.',
  'RRRRRRRRRRRrrr',
  '.kCLCkCLCkCLk.',
  'RkLCcCLeCcCkrr',
  'RkCcWcCeWcCkrr',
  'RRkccdccdckrrr',
  '.RRkkkkkkkkrr.',
  '..rrrrrrrrrr..',
  '....rrrrrr....',
];
// ---- Hollow Delver: a skeletal miner with a lamp on his helmet and a pickaxe
const DELVER = [
  '...YYYY......',
  '..YYyYYL.....',
  '..BBBBBB....m',
  '..BeBBeB..mmM',
  '..BBBBBb.m..M',
  '...BobB..h...',
  '..CCCCCC.h...',
  '.BCCcCCCBh...',
  '.B.CCCC..h...',
  '.b.CccC..h...',
  '...PPPP......',
  '...P..P......',
  '...P..P......',
  '...b..b......',
  '..bb..bb.....',
];
// ---- Glintmoth: a soft pink moth that sheds glittering dust. Two wing frames (symmetric).
const MOTH_UP = mirror([
  'WW....',
  'WPW...',
  'WPPW.a',
  '.WPPWb',
  '..WPbB',
  '...WBe',
  '....bB',
  '.....b',
]);
const MOTH_DOWN = mirror([
  '......',
  '.....a',
  '....Wb',
  '.WWWPb',
  'WPPPbB',
  'WPPWBe',
  '.WW.bB',
  '.....b',
]);
// ---- Prism Wisp: a floating spark of light inside a cut crystal
const WISP = mirror([
  '.....',
  '....W',
  '...WL',
  '..WLL',
  '.WLLM',
  'WLLMe',
  '.WLMM',
  '..WLM',
  '...WM',
  '....W',
  '...s.',
  '..s..',
]);
// ---- Crystal Sentinel: a hulking golem of rock with crystal shoulders and a crystal in its chest
const SENTINEL = mirror([
  '..........',
  '.......CC.',
  '......RRRR',
  '.....RRReR',
  '.....RRRRR',
  '..C..rRRRR',
  '.CLC.RRRRR',
  'CLCCRRRRRR',
  'CCCRRRRRRR',
  '.RRRRRRRRC',
  '.RRRRRRRCL',
  '.RRrRRRRCM',
  '.rrrRRRRRC',
  '.rr.rRRRRR',
  '....RRRrrr',
  '....RRR...',
  '....RRR...',
  '...rrrr...',
]);
// ---- Geomancer: a hooded kobold with a crystal-topped staff
const GEOMANCER = [
  '..........G..',
  '...HHH...GgG.',
  '..HHHHH...G..',
  '..HKeKe...s..',
  '..HKKKK.Ks...',
  '...KKk.KKs...',
  '..RRRRRRK....',
  '.RRrRRRR.s...',
  '.R.RrRRR.s...',
  '...RRrRR.s...',
  '..RRRRRRR....',
  '...K...K.....',
  '..KK...KK....',
];
// ---- Prism Knight: crystal armor, a mirror shield (left) and a crystal sword (right)
const PRISMKNIGHT = [
  '....AAAA.......',
  '...AaAAAA......',
  '...AeeAAA......',
  '...AAAAAa...W..',
  '.MM.aAAa....L..',
  'MWMMAAAAAA..L..',
  'MWLMAAaAAAA.L..',
  'MWLMAAAAAaAhL..',
  'MWLMAaAAAa.h...',
  'MLLMAAAAAa.....',
  '.MM.aAAAAa.....',
  '....AA..AA.....',
  '....AA..AA.....',
  '....aa..aa.....',
  '...aaa..aaa....',
];
// ---- Egg sac (the Matriarch lays them): hatches into shardlings unless you smash it
const EGGSAC = [
  '...WWW...',
  '..WSSgW..',
  '.WSgSSSW.',
  'WSSSsgSSW',
  'WSgSSSsSW',
  '.WSSsSSW.',
  '..WWWWW..',
];
// ---- Prism: the crystals the Prism Heart raises (they shield it)
const PRISM = mirror([
  '...W',
  '..WL',
  '..WL',
  '.WLL',
  '.WLM',
  'WLLM',
  'WLMM',
  'WLMM',
  'WLMM',
  '.WLM',
  '.RRR',
  'RRrr',
]);

// ---- Boss: the Crystal Matriarch. A huge spider seen from the front: a crystal-spined abdomen behind, a head
// with a cluster of eyes, and long legs. Left half; mirrored.
const MATRIARCH_HALF = [
  '.....................C',
  '..............C.....CL',
  '.............CLc...CLL',
  '............CLLc..CLLc',
  '...........SSCLcSSCLcS',
  '.........SSSSSSSSSSSSS',
  '.......SSSgSSSSSSWSSSS',
  '......SSSSSSSSgSSSSSSS',
  '.....SSSSWSSSSSSSSSSSS',
  '.....sSSSSSSSSSSSSgSSS',
  '..l..ssSSSSSSSSHHHHHHH',
  '.ll...ssssSSSHHHHHHHHH',
  'll.l....sssHHHHeeHHeHH',
  'l..ll...lHHHHHHeeHHHeH',
  'l...ll.llHHHHhHHHHHHHH',
  '.....lllhHHHHHHHHHHHFF',
  '....ll..lhHHHHHHHHHHFW',
  '...ll....lhhHHHHHHHHFF',
  '..ll......l.hhhHHHHHHH',
  '.ll.......l....hhhhhhh',
  'll.......ll...........',
  'l........l............',
  '........ll............',
  '........l.............',
];
// ---- Boss: the Gemcutter. A giant undead miner foreman, hunched, with a lantern on his helmet (his pickaxe is
// drawn on top so it can swing). Left half; mirrored.
const GEMCUTTER_HALF = [
  '..........YYYYY',
  '........YYYYYYY',
  '.......YYyYYYYY',
  '.......YYYYYYLL',
  '.....YYYYYYYYYY',
  '.......bBBBBBBB',
  '.......BBoooBBB',
  '.......BBoeoBBB',
  '.....CCbBBBBBoB',
  '...CCCCCbtttttt',
  '..CCCcCCCbbbbbb',
  '.CCCCccCCCCCCCC',
  '.BBCCcCCCCRRRRR',
  'BBB.CCCCCCRrRRR',
  'BBb.CCCCCCRRRRr',
  'Bb..CcCCCCCCCCC',
  'bb..CCCCCCCcCCC',
  '.....PPPPPPPPPP',
  '.....PPPPPPPPPP',
  '.....PPPP...PPP',
  '.....PPP.....PP',
  '.....PPP......P',
  '.....bbb.......',
  '....bbbb.......',
];
// ---- Final boss: the Prism Heart. A huge floating heart of cut crystal with a burning core. Left half; mirrored.
const HEART_HALF = [
  '....AAAA.......',
  '..AALLLLA......',
  '.ALLLLLLLA.....',
  'ALLLWLLLLLA...A',
  'ALLWLLLLMMMA.AL',
  'ALLLLLLMMMMMAAL',
  'ALLLLLMMMMMMMAL',
  'ALLLLMMMMMMMDDA',
  '.ALLMMMMMMMDDcc',
  '.ALMMMMMMMDDcCC',
  '..AMMMMMMDDccCW',
  '..AMMMMMDDDccCC',
  '...AMMMMDDDDccc',
  '...AMMMMMDDDDDD',
  '....AMMMMDDDDDD',
  '.....AMMMDDDDDD',
  '......AMMDDDDDD',
  '.......AMDDDDDD',
  '........ADDDDDD',
  '.........ADDDDD',
  '..........ADDDD',
  '...........ADDD',
  '............ADD',
  '.............AD',
];

// props: an ore crate (crate) and a crystal node (urn)
const ORECRATE = [
  '..C.L.C.....',
  '.CcLLcCc....',
  'WWWWWWWWWW..',
  'WllllllllWw.',
  'WwwwwwwwwWw.',
  'WllllllllWw.',
  'WwwwwwwwwWw.',
  'WWWWWWWWWWw.',
  '.wwwwwwwwww.',
];
// a volatile geode (a prop like a powder keg): a cracked rock with hot pink crystal showing through
const GKEG = [
  '...RRRRR...',
  '..RrrRRRR..',
  '.RRPpPRrRR.',
  '.RrPWPPRRR.',
  'RRPPPpPPRrR',
  'RrRPPPpRRRR',
  'RRRrRRRRrRR',
  '.rRRRrRRRr.',
  '..rrrrrrr..',
];
const NODE = [
  '...L...',
  '..LMC..',
  '.LMMCC.',
  '.LMMMC.',
  'RLMMMCR',
  'RRrrrRR',
];

export function buildHollowsSprites() {
  const add = (name, rows, pal) => {
    later(S, name, () => makeSprite(outlineGrid(rows), pal));
    later(S, name + 'W', () => silhouette(S[name], '#ffffff')); later(S, name + 'T', () => silhouette(S[name], '#ffb347'));
  };
  const rockPal = { R: '#4a4262', r: '#2e2842', h: '#6b6290', k: '#1b1626' };
  add('shardling', SHARDLING, { ...rockPal, L: '#c4f5ff', C: '#5fd3ee', c: '#2a6fa8', l: '#2e2842', e: '#ff6ab0' });
  add('glimspider', GLIMSPIDER, { S: '#d9c4f2', s: '#9a82c0', W: '#ffffff', g: '#7fe8ff', H: '#3a2f5a', h: '#241c3a', e: '#ff6ab0', l: '#2a2240' });
  const geo = { ...rockPal, L: '#e8ccff', C: '#a86ae8', c: '#5a2c9a', W: '#ffffff', d: '#3a1a6a', e: '#ffe066' };
  add('geode', GEODE_SHUT, geo); add('geodeOpen', GEODE_OPEN, geo);
  add('delver', DELVER, { Y: '#8a6a2a', y: '#c49a3a', L: '#fff3a0', B: '#e6dfc8', b: '#aea48a', e: '#ffd34a', C: '#5a4a6a', c: '#3e3250', P: '#3e3250', m: '#9aa2b8', M: '#e4e8f2', h: '#8a5a34' });
  const moth = { W: '#ffe6f2', P: '#f0a0c8', b: '#8a5a7a', B: '#5a3a5a', e: '#ffffff', a: '#8a5a7a' };
  add('glintmoth', MOTH_UP, moth); add('glintmothB', MOTH_DOWN, moth);
  add('wisp', WISP, { W: '#e0fbff', L: '#c4f5ff', M: '#5fd3ee', e: '#ffffff', s: '#7fe8ff' });
  add('sentinel', SENTINEL, { R: '#5e5680', r: '#3a3354', e: '#7fe8ff', C: '#5fd3ee', L: '#c4f5ff', M: '#2a6fa8' });
  add('geomancer', GEOMANCER, { H: '#4a2c6a', K: '#8a6a4a', k: '#5e4630', e: '#ffd34a', R: '#5a2c9a', r: '#3a1a6a', s: '#8a5a34', G: '#e8ccff', g: '#a86ae8' });
  add('prismknight', PRISMKNIGHT, { A: '#c4c8f0', a: '#7a7eb8', e: '#ff9ad0', M: '#8a8ec8', W: '#ffffff', L: '#e8ccff', h: '#5a2c9a' });
  add('eggsac', EGGSAC, { W: '#f4ecff', S: '#d9c4f2', s: '#9a82c0', g: '#7fe8ff' });
  add('prism', PRISM, { W: '#ffffff', L: '#e8ccff', M: '#a86ae8', R: '#4a4262', r: '#2e2842' });
  // bosses (+ red-eyed rage versions)
  const mat = { S: '#d9c4f2', s: '#9a82c0', W: '#ffffff', g: '#7fe8ff', C: '#a86ae8', L: '#e8ccff', c: '#5a2c9a', H: '#3a2f5a', h: '#241c3a', e: '#ff6ab0', l: '#2a2240', F: '#e6dfc8' };
  const matriarch = mirror(MATRIARCH_HALF);
  add('matriarch', matriarch, mat); add('matriarchR', matriarch, { ...mat, e: '#ff3a3a', C: '#f07ab8', L: '#ffd6ec' });
  const gem = { Y: '#8a6a2a', y: '#c49a3a', L: '#fff3a0', B: '#e6dfc8', b: '#aea48a', o: '#1b1626', e: '#ffd34a', t: '#f4efe0', C: '#5a4a6a', c: '#3e3250', R: '#8a5a34', r: '#5e3a22', P: '#3e3250' };
  const gemcutter = mirror(GEMCUTTER_HALF);
  add('gemcutter', gemcutter, gem); add('gemcutterR', gemcutter, { ...gem, L: '#ff6a4a', e: '#ff3a3a' });
  const heart = { A: '#1b1626', L: '#e8ccff', W: '#ffffff', M: '#a86ae8', D: '#5a2c9a', c: '#7fe8ff', C: '#c4f5ff' };
  const hg = mirror(HEART_HALF);
  add('prismheart', hg, heart);
  add('prismheartR', hg, { ...heart, L: '#ffd6ec', M: '#f07ab8', D: '#93306a', c: '#ffe066', C: '#fff3a0' });
  // props
  add('crateC', ORECRATE, { W: '#6e4a2c', w: '#3e2818', l: '#9a6a40', C: '#5fd3ee', c: '#2a6fa8', L: '#c4f5ff' });
  add('gkeg', GKEG, { R: '#4a4262', r: '#2e2842', P: '#f07ab8', p: '#93306a', W: '#ffffff' });
  add('urnC', NODE, { L: '#e8ccff', M: '#a86ae8', C: '#5a2c9a', R: '#4a4262', r: '#2e2842' });
}
