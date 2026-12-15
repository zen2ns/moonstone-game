// Pixel-art sprites, drawn from text grids. Each character is one pixel; '.' is transparent.
// Edit the grids below to change the art — every row in a sprite should be the same length.

export const OUT = '#1b1626'; // shared dark outline color

// The Geodling's crystal core. Swap with keys 1-6 in game. Later this is where elements plug in.
export const CRYSTALS = {
  frost:    { name: 'FROST',    dark: '#1d6fa3', mid: '#45c3ee', light: '#c4f5ff', glow: '#5fd8ff' },
  ember:    { name: 'EMBER',    dark: '#a3301d', mid: '#f07a2a', light: '#ffd98a', glow: '#ff8a3d' },
  verdant:  { name: 'VERDANT',  dark: '#1f7a3a', mid: '#4fd36b', light: '#c9ffb0', glow: '#5cff8a' },
  storm:    { name: 'STORM',    dark: '#a3861d', mid: '#f2d43a', light: '#fffbc2', glow: '#ffe45c' },
  amethyst: { name: 'AMETHYST', dark: '#5a2a99', mid: '#a35cf0', light: '#e6c9ff', glow: '#b77bff' },
  ruby:     { name: 'RUBY',     dark: '#8a1630', mid: '#e8435f', light: '#ffc2cc', glow: '#ff5c7a' },
};
export const CRYSTAL_ORDER = ['frost', 'ember', 'verdant', 'storm', 'amethyst', 'ruby'];

// --- The Geodling (faces right). o outline, h/l/m/d rock shades, k eyes, W/C/c crystal shades.
const GEODLING = [
  '.....oooooo.....',
  '...oohhllllmoo..',
  '..ohhllllmmmmdo.',
  '.ohllllmmmmmmmdo',
  '.ohlllmkmmmkmmdo',
  'olllllmkmmmkmmdo',
  'olmmmmmmmmmmmddo',
  'olmmmmmoommmmddo',
  'odmmmmoWCommmddo',
  'odmmmoWCCcommddo',
  'odmmoWCCccomdddo',
  '.odmmoCCccomddo.',
  '.oddmmoccoddddo.',
  '..ooddddoddddoo.',
  '....oooooooo....',
];

// Sword points right; the grip is at pixel (1,3).
const SWORD = [
  '...o............',
  '..oyo...........',
  'oooyooooooooooo.',
  'obbyLLLLLLLLLLWo',
  'oooyooooooooooo.',
  '..oyo...........',
  '...o............',
];

const SHIELD = [
  '.ooooooo.',
  'oyyyyyyyo',
  'oyrrrrryo',
  'oyrrCrryo',
  'oyrCWCryo',
  'oyrrCrryo',
  'oyrrrrryo',
  '.oyrrryo.',
  '..oyryo..',
  '...oyo...',
  '....o....',
];

// Bigger shield shown held up in front while blocking.
const BIG_SHIELD = [
  '.ooooooooooo.',
  'oyyyyyyyyyyyo',
  'oyRRRRrrrrryo',
  'oyRrrrCrrrryo',
  'oyRrrCWCrrryo',
  'oyRrCWWWCrryo',
  'oyrrrCWCrrryo',
  'oyrrrrCrrrryo',
  'oyrrrrrrrrryo',
  'oyrrrrrrrrryo',
  '.oyrrrrrrryo.',
  '.oyrrrrrrryo.',
  '..oyrrrrryo..',
  '...oyrrryo...',
  '....oyyyo....',
  '.....ooo.....',
];

// --- Enemies
const MITE = [
  '....oooooo....',
  '..ooRRRRrroo..',
  '.oRRRrrrrrrro.',
  'oRRrrrrrrrrrro',
  'oRryyrrrryyrro',
  'orrrrrrrrrrrdo',
  'odrrrrrrrrrddo',
  '.oddddddddddo.',
  '..o.o.oo.o.o..',
];

const SPITTER = [
  '.....oo.....',
  '....oPPo....',
  '...oPPppo...',
  '..oPPpppvo..',
  '.oPPpkkppvo.',
  'oPPpkekpppvo',
  'oPppkkkppvvo',
  '.oPppppppvo.',
  '..oPpppvvo..',
  '...oppvvo...',
  '....opvo....',
  '.....oo.....',
];

const BRUTE = [
  '......oooooooooo......',
  '....ooGGGGgggggoo.....',
  '...oGGGggggggggggo....',
  '..oGGggggggggggggdo...',
  '..oGgggyyggggyygggdo..',
  '..oGggggggggggggggdo..',
  '.oGggggMMMMMMMMgggddo.',
  '.oggggggMMMMMMggggddo.',
  'oGgggggggggggggggggddo',
  'oggggggMggggggMgggdddo',
  'ogggggMMggggggMMggdddo',
  'oggggggMgggggggMggdddo',
  'odgggggggggggggggddddo',
  'oddggggggggggggggdddo.',
  '.oddddggggggggggddddo.',
  '..oddddddddddddddddo..',
  '...oooooooooooooooo...',
  '....odddo....odddo....',
  '....ooooo....ooooo....',
];

const CHEST = [
  '..oooooooooo..',
  '.obbbbbbbbbbo.',
  'obBBBBBBBBBBbo',
  'oyyyyyyyyyyyyo',
  'obBBBByyBBBBbo',
  'obbbbyWWybbbbo',
  'obBBBByyBBBBbo',
  'obbbbbbbbbbbbo',
  'oyyyyyyyyyyyyo',
  '.oooooooooooo.',
];
const CHEST_OPEN = [
  '..oooooooooo..',
  '.obbbbbbbbbbo.',
  'oyyyyyyyyyyyyo',
  'okkkkkkkkkkkko',
  'obBBBByyBBBBbo',
  'obbbbyWWybbbbo',
  'obBBBByyBBBBbo',
  'obbbbbbbbbbbbo',
  'oyyyyyyyyyyyyo',
  '.oooooooooooo.',
];

// --- Material drops
const DROPS = {
  slag:      { rows: ['.oo.', 'oRro', 'orro', '.oo.'], pal: { R: '#ffb06a', r: '#d8642a' } },
  voidglass: { rows: ['..o..', '.oPo.', 'oPpvo', '.opo.', '..o..'], pal: { P: '#e0b0ff', p: '#a35cf0', v: '#5a2a99' } },
  core:      { rows: ['.ooo.', 'oyMMo', 'oMMMo', 'oMMro', '.ooo.'], pal: { y: '#fff0a0', M: '#ff7a2a', r: '#b8321a' } },
};

export function makeSprite(rows, pal) {
  const h = rows.length, w = Math.max(...rows.map(r => r.length));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const col = row[i] === 'o' ? (pal.o || OUT) : pal[row[i]];
      if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); }
    }
  });
  return c;
}

export function silhouette(src, color) {
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const x = c.getContext('2d');
  x.drawImage(src, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = color;
  x.fillRect(0, 0, c.width, c.height);
  return c;
}

export const S = {};

export function buildSprites() {
  S.sword = makeSprite(SWORD, { b: '#6b4226', y: '#e0b84a', L: '#dfe2ee', W: '#ffffff' });

  const enemy = (name, rows, pal) => {
    S[name] = makeSprite(rows, pal);
    S[name + 'W'] = silhouette(S[name], '#ffffff');
    S[name + 'T'] = silhouette(S[name], '#ffb347');
  };
  enemy('mite', MITE, { R: '#e08a3c', r: '#b5562a', d: '#6e2f1d', y: '#ffe066' });
  enemy('spitter', SPITTER, { P: '#d08cff', p: '#8a3fd1', v: '#4a1d7a', k: '#14081f', e: '#ff4d6d' });
  enemy('brute', BRUTE, { G: '#8c7f78', g: '#5e534e', d: '#3a302d', y: '#ffb03a', M: '#ff6a1f' });

  const chestPal = { B: '#8a5a34', b: '#5e3a22', y: '#e0b84a', W: '#fff3b0', k: '#120d0a' };
  S.chest = makeSprite(CHEST, chestPal);
  S.chestOpen = makeSprite(CHEST_OPEN, chestPal);

  for (const [k, d] of Object.entries(DROPS)) S['drop_' + k] = makeSprite(d.rows, d.pal);
}

const pcache = {};
export function playerSprites(key) {
  if (pcache[key]) return pcache[key];
  const c = CRYSTALS[key];
  const body = makeSprite(GEODLING, {
    d: '#3d3750', m: '#5d5671', l: '#857d97', h: '#aba3bb', k: '#0d0a12',
    c: c.dark, C: c.mid, W: c.light,
  });
  const shield = makeSprite(SHIELD, { y: '#c9a24a', r: '#56607e', C: c.mid, W: c.light });
  const bigShield = makeSprite(BIG_SHIELD, { y: '#c9a24a', r: '#56607e', R: '#7a86a8', C: c.mid, W: c.light });
  return (pcache[key] = {
    body,
    white: silhouette(body, '#ffffff'),
    tint: silhouette(body, c.mid),
    shield,
    bigShield,
    bigShieldWhite: silhouette(bigShield, '#ffffff'),
  });
}
