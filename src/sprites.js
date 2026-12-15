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

// Adds a 1px dark outline around every non-transparent pixel (grid grows by 1 on each side).
export function outlineGrid(rows) {
  const h = rows.length, w = Math.max(...rows.map(r => r.length));
  const at = (j, i) => (j >= 0 && j < h && i >= 0 && i < w ? rows[j][i] || '.' : '.');
  const out = [];
  for (let j = -1; j <= h; j++) {
    let line = '';
    for (let i = -1; i <= w; i++) {
      const c = at(j, i);
      if (c !== '.') { line += c; continue; }
      const near = [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dj, di]) => { const n = at(j + dj, i + di); return n !== '.' && n !== 'o'; });
      line += near ? 'o' : '.';
    }
    out.push(line);
  }
  return out;
}

// Generates a blade pointing right. Returns rows plus the grip (pivot) pixel.
function blade({ handle, len, half, guard }) {
  const R = Math.max(half, guard), H = 2 * R + 1, mid = R, Wd = handle + 1 + len;
  const g = Array.from({ length: H }, () => Array(Wd).fill('.'));
  for (let x = 0; x < handle; x++) g[mid][x] = x === 0 ? 'p' : 'b';
  for (let dy = -guard; dy <= guard; dy++) g[mid + dy][handle] = 'y';
  for (let i = 0; i < len; i++) {
    const x = handle + 1 + i, h = Math.min(half, len - 1 - i);
    for (let dy = -h; dy <= h; dy++) g[mid + dy][x] = dy < 0 ? 'H' : dy === 0 ? 'L' : 'S';
  }
  g[mid][Wd - 1] = 'W';
  return { rows: outlineGrid(g.map(r => r.join(''))), px: 1 + Math.floor(handle / 2), py: mid + 1 };
}

function hammer() {
  const handle = 13, headW = 6, H = 7, mid = 3, Wd = handle + headW;
  const g = Array.from({ length: H }, () => Array(Wd).fill('.'));
  for (let x = 0; x < handle; x++) g[mid][x] = x === 0 ? 'p' : 'b';
  for (let y = 0; y < H; y++) for (let x = handle; x < Wd; x++) {
    g[y][x] = y === 0 ? 'H' : y === H - 1 ? 'S' : x === handle ? 'S' : x === handle + 2 ? 'G' : 'M';
  }
  return { rows: outlineGrid(g.map(r => r.join(''))), px: 4, py: mid + 1 };
}

function bow() {
  const H = 17, mid = 8, Wd = 5;
  const g = Array.from({ length: H }, () => Array(Wd).fill('.'));
  for (let dy = -8; dy <= 8; dy++) {
    const x = Math.round(4 - 4 * (dy / 8) ** 2);
    g[mid + dy][x] = Math.abs(dy) <= 1 ? 'b' : 'B';
    if (Math.abs(dy) < 7 && x > 0) g[mid + dy][x - 1] = Math.abs(dy) <= 1 ? 'b' : 'D';
  }
  return { rows: outlineGrid(g.map(r => r.join(''))), px: 1, py: mid + 1 };
}

const WEAPON_PAL = {
  b: '#6b4226', p: '#e0b84a', y: '#e0b84a', H: '#f4f6ff', L: '#dfe2ee', S: '#9aa0b8', W: '#ffffff',
  M: '#7d7f8f', G: '#c9a24a', B: '#b07a40', D: '#7a4f28',
};

export const S = {};

export function buildSprites() {
  S.weapons = {};
  const add = (key, { rows, px, py }) => (S.weapons[key] = { img: makeSprite(rows, WEAPON_PAL), px, py });
  add('sword', blade({ handle: 3, len: 11, half: 0, guard: 1 }));
  add('dagger', blade({ handle: 2, len: 6, half: 0, guard: 1 }));
  add('greatsword', blade({ handle: 5, len: 20, half: 1, guard: 2 }));
  add('hammer', hammer());
  add('bow', bow());
  S.sword = S.weapons.sword.img;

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

// 24x24 inventory icon for a weapon (blades drawn diagonally).
export function weaponIcon(key, crystalKey) {
  const c = document.createElement('canvas');
  c.width = 24; c.height = 24;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  if (key === 'shield') {
    const sh = playerSprites(crystalKey).bigShield;
    x.drawImage(sh, 12 - Math.floor(sh.width / 2), 12 - Math.floor(sh.height / 2));
    return c;
  }
  if (key === 'fist') return c;
  const w = S.weapons[key];
  x.translate(12, 12);
  x.rotate(key === 'bow' ? -Math.PI / 4 + Math.PI : -Math.PI / 4);
  x.drawImage(w.img, -Math.floor(w.img.width / 2), -Math.floor(w.img.height / 2));
  return c;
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
