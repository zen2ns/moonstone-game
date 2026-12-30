// Pixel-art sprites, drawn from text grids. Each character is one pixel; '.' is transparent.
// Edit the grids below to change the art — every row in a sprite should be the same length.

import { drawTurned } from './turn.js';
import { variantArt, shieldArt, SHIELD_PAL, SHIELD_SIZE } from './weapon_art.js';
import { addPictureWeapons } from './custom_art.js';
import { KA, paintedArmorIcon } from './knight_art.js';
import { GRAND_HELMS, grandHelm, HELM_PAL } from './helms.js';

export const OUT = '#1b1626'; // shared dark outline color
// Weapon definitions, filled in by weapons.js (so this file can draw icons without importing it).
export const WEAPON_DEFS = {};

// Cloak dyes (keys 1-6 in game). Later this is where elements plug in.
export const CRYSTALS = {
  frost:    { name: 'FROST',    dark: '#1d6fa3', mid: '#45c3ee', light: '#c4f5ff', glow: '#5fd8ff' },
  ember:    { name: 'EMBER',    dark: '#a3301d', mid: '#f07a2a', light: '#ffd98a', glow: '#ff8a3d' },
  verdant:  { name: 'VERDANT',  dark: '#1f7a3a', mid: '#4fd36b', light: '#c9ffb0', glow: '#5cff8a' },
  storm:    { name: 'STORM',    dark: '#a3861d', mid: '#f2d43a', light: '#fffbc2', glow: '#ffe45c' },
  amethyst: { name: 'AMETHYST', dark: '#5a2a99', mid: '#a35cf0', light: '#e6c9ff', glow: '#b77bff' },
  ruby:     { name: 'RUBY',     dark: '#8a1630', mid: '#e8435f', light: '#ffc2cc', glow: '#ff5c7a' },
  // (black and white keep a visible glow: it colors your slashes, sparks and name)
  onyx:     { name: 'ONYX',     dark: '#1a1720', mid: '#3a3544', light: '#77708a', glow: '#a89ec0' },
  rose:     { name: 'ROSE',     dark: '#a8306f', mid: '#ff78c6', light: '#ffd6ee', glow: '#ff8fd3' },
  pearl:    { name: 'PEARL',    dark: '#8e98ab', mid: '#e4e9f2', light: '#ffffff', glow: '#f2f6ff' },
};
export const CRYSTAL_ORDER = ['frost', 'ember', 'verdant', 'storm', 'amethyst', 'ruby', 'onyx', 'rose', 'pearl'];

// --- The Geodling (faces right). Not used right now — kept so he can come back later.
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


const grid = (H, W) => Array.from({ length: H }, () => Array(W).fill('.'));
const done = (g, px, py) => ({ rows: outlineGrid(g.map(r => r.join(''))), px, py });

// War hammer: thick wrapped handle, gold pommel and collar, a big beveled head with gold bands and a gem.
function hammer() {
  const handle = 22, hw = 11, H = 16, mid = 7, Wd = handle + hw;
  const g = grid(H, Wd);
  for (let x = 0; x < handle; x++) for (const dy of [0, 1]) {
    g[mid + dy][x] = x < 2 ? 'G' : (x >= 4 && x <= 10) ? ((x + dy) % 2 ? 'D' : 'B') : dy ? 'D' : 'b';
  }
  for (const y of [mid - 1, mid + 2]) { g[y][0] = 'G'; g[y][1] = 'G'; }          // pommel
  for (let y = mid - 1; y <= mid + 2; y++) g[y][handle - 1] = 'G';             // collar
  for (let y = 0; y < H; y++) for (let i = 0; i < hw; i++) {
    const bev = 2, cy = y < bev ? bev - y : y > H - 1 - bev ? y - (H - 1 - bev) : 0, ci = i < bev ? bev - i : i > hw - 1 - bev ? i - (hw - 1 - bev) : 0;
    if (cy + ci > bev) continue; // beveled corners
    let ch = y <= 1 ? 'H' : y >= H - 2 ? 'S' : i === 0 ? 'L' : i === hw - 1 ? 'S' : 'M';
    if ((i === 2 || i === hw - 3) && y > 0 && y < H - 1) ch = 'G';               // gold bands
    if (i >= 4 && i <= 6 && y >= mid - 1 && y <= mid + 2) ch = (i === 5 && (y === mid || y === mid + 1)) ? 'W' : 'C'; // gem
    g[y][handle + i] = ch;
  }
  return done(g, 7, mid + 1);
}

// Spear: long shaft with grip rings, gold collar and a leaf-shaped steel head.
function spear() {
  const shaft = 28, bl = 10, H = 5, mid = 2, Wd = shaft + bl;
  const g = grid(H, Wd);
  for (let x = 0; x < shaft; x++) g[mid][x] = x === 0 ? 'M' : x % 7 === 3 ? 'D' : 'b';
  for (let y = mid - 1; y <= mid + 1; y++) g[y][shaft - 1] = 'G';
  const halfs = [1, 1, 2, 2, 2, 1, 1, 1, 0, 0];
  for (let i = 0; i < bl; i++) for (let dy = -halfs[i]; dy <= halfs[i]; dy++) g[mid + dy][shaft + i] = dy < 0 ? 'H' : dy === 0 ? 'L' : 'S';
  g[mid][Wd - 1] = 'W';
  return done(g, 10, mid + 1);
}

// Scythe: shaft with a curved blade hanging back from the top.
function scythe() {
  const shaft = 26, mid = 1, H = 13, Wd = shaft + 3;
  const g = grid(H, Wd);
  for (let x = 0; x < shaft; x++) g[mid][x] = x === 0 ? 'M' : x % 8 === 4 ? 'D' : 'b';
  g[mid][shaft] = 'G'; g[mid + 1][shaft] = 'G'; g[mid][shaft + 1] = 'G';
  for (let s = 0; s <= 16; s++) {
    const u = s / 16, bx = shaft + 1 - Math.round(s * 1.05), by = mid + 1 + Math.round(9 * (1 - (1 - u) * (1 - u)));
    const th = Math.max(1, Math.round(3 * (1 - u) + 0.4));
    for (let k = 0; k < th; k++) if (by + k < H && bx >= 0) g[by + k][bx] = k === th - 1 ? 'W' : k === 0 ? 'S' : 'L';
  }
  return done(g, 8, mid + 1);
}

// Flail: handle, chain and a spiked ball. The ball also exists alone for the whirl.
function flailBall() {
  const g = grid(9, 9), c = 4;
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) {
    const d = Math.hypot(x - c, y - c);
    if (d <= 3.2) g[y][x] = x + y < 7 ? 'H' : x + y > 10 ? 'S' : 'M';
  }
  for (const [x, y] of [[4, 0], [4, 8], [0, 4], [8, 4], [1, 1], [7, 7], [7, 1], [1, 7]]) g[y][x] = 'L';
  return g;
}
function flail() {
  const handle = 8, chain = 7, ball = flailBall(), H = 9, mid = 4, Wd = handle + chain + 9;
  const g = grid(H, Wd);
  for (let x = 0; x < handle; x++) g[mid][x] = x === 0 ? 'G' : x === handle - 1 ? 'G' : x % 2 ? 'D' : 'b';
  for (let x = handle; x < handle + chain; x++) g[mid][x] = x % 2 ? 'S' : 'L';
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) if (ball[y][x] !== '.') g[y][handle + chain + x] = ball[y][x];
  return done(g, 3, mid + 1);
}

// Glaive: a spinning disc with four curved blades and a crystal center.
function glaive() {
  const N = 17, c = 8, g = grid(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x - c, dy = y - c, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    if (r <= 1.3) g[y][x] = 'W';
    else if (r <= 2.4) g[y][x] = 'C';
    else if (r <= 3.4) g[y][x] = 'G';
    else if (r <= 5.2) g[y][x] = dx + dy < -2 ? 'H' : dx + dy > 2 ? 'S' : 'M';
    else if (r <= 8.2) {
      const f = ((a / (Math.PI * 2)) * 4 + r * 0.07 + 10) % 1; // swirl
      if (f < 0.3) g[y][x] = f < 0.1 ? 'W' : 'L';
    }
  }
  return done(g, c + 1, c + 1);
}

// Gauntlet: an armored fist (knuckles forward / to the right).
function gauntlet() {
  const rows = [
    '.bHHHH.',
    'bbLLLLH',
    'bbLGLGL',
    'bbMMMMS',
    'bbMMMMS',
    '.bSSSS.',
  ];
  return { rows: outlineGrid(rows), px: 4, py: 4 };
}

function bow() {
  const H = 27, mid = 13, Wd = 7;
  const g = Array.from({ length: H }, () => Array(Wd).fill('.'));
  for (let dy = -13; dy <= 13; dy++) {
    const x = Math.round(6 - 6 * (dy / 13) ** 2);
    g[mid + dy][x] = Math.abs(dy) <= 2 ? 'b' : 'B';
    if (Math.abs(dy) < 11 && x > 0) g[mid + dy][x - 1] = Math.abs(dy) <= 2 ? 'b' : 'D';
  }
  return { rows: outlineGrid(g.map(r => r.join(''))), px: 1, py: mid + 1 };
}

// Kite shield of any size: rim 'y', face 'r', highlight 'R', crystal emblem 'C'/'W'.
function shieldRows(W, H) {
  const g = Array.from({ length: H }, () => Array(W).fill('.'));
  const cxm = (W - 1) / 2;
  const inside = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return false;
    const t = y / (H - 1), hw = t < 0.55 ? W / 2 : (W / 2) * (1 - (t - 0.55) / 0.45);
    return Math.abs(x - cxm) <= hw - 0.4;
  };
  const ey = Math.round(H * 0.4), er = Math.max(2, Math.round(W / 5));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!inside(x, y)) continue;
    const edge = !inside(x + 1, y) || !inside(x - 1, y) || !inside(x, y + 1) || !inside(x, y - 1);
    const d = Math.abs(x - cxm) + Math.abs(y - ey);
    g[y][x] = edge ? 'y' : d < 0.8 ? 'W' : d <= er ? 'C' : x < cxm - W / 4 ? 'R' : 'r';
  }
  return outlineGrid(g.map(r => r.join('')));
}

const WEAPON_PAL = {
  b: '#6b4226', p: '#e0b84a', y: '#e0b84a', H: '#f4f6ff', L: '#dfe2ee', S: '#9aa0b8', W: '#ffffff',
  M: '#7d7f8f', G: '#c9a24a', B: '#b07a40', D: '#7a4f28', C: '#45c3ee',
};

export const S = {};
// A picture on S (or in a list on it) that's only made the first time something asks for it. Nearly all the old hand-coded
// art is replaced by painted pictures before anyone sees it: making it anyway kept the game from starting.
export function later(o, name, make) {
  const keep = v => { Object.defineProperty(o, name, { configurable: true, enumerable: true, writable: true, value: v }); return v; };
  Object.defineProperty(o, name, { configurable: true, enumerable: true, get: () => keep(make()), set: keep });
}

// Paints light and shadow onto a flat text-grid sprite, so it sits next to the painted monsters: lit from the upper left,
// violet in the shadows, a bright rim along lit edges and a dark one underneath. Black faces, outlines and glowing
// eyes are left exactly as they are. `round`: how much it's shaded like a ball (heads 1, blades 0.3).
export function enrich(c, round = 1) {
  const w = c.width, h = c.height, x = c.getContext('2d'), im = x.getImageData(0, 0, w, h), d = im.data, src = d.slice();
  const lum = (i, j) => { if (i < 0 || j < 0 || i >= w || j >= h) return -1; const o = (j * w + i) * 4; return src[o + 3] ? Math.max(src[o], src[o + 1], src[o + 2]) : -1; };
  const solid = (i, j) => lum(i, j) > 48; // (not outline, not the dark of a face, not empty)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const v = lum(i, j); if (v <= 48 || v >= 250) continue;
    const o = (j * w + i) * 4, u = (i + 0.5) / w * 2 - 1, q = (j + 0.5) / h * 2 - 1;
    let k = (-u * 0.45 - q * 0.75) * round * 0.42 - (u * u + q * q) * 0.1 * round;
    if (!solid(i, j - 1) || !solid(i - 1, j)) k += 0.2; // rim light
    if (!solid(i, j + 1)) k -= 0.26; else if (!solid(i + 1, j)) k -= 0.16;
    k += (((i * 7 + j * 13) % 5) - 2) * 0.022; // a little grain
    const s = Math.max(-0.5, Math.min(0.45, k)), to = s > 0 ? [255, 244, 224] : [22, 12, 48], a = Math.abs(s) * (s > 0 ? 0.75 : 1);
    for (let n = 0; n < 3; n++) d[o + n] = Math.round(src[o + n] + (to[n] - src[o + n]) * a);
  }
  x.putImageData(im, 0, 0); return c;
}

export function buildSprites() {
  S.weapons = {};
  const add = (key, { rows, px, py }) => later(S.weapons[key] = { px, py }, 'img', () => enrich(makeSprite(rows, WEAPON_PAL), 0.35));
  add('sword', blade({ handle: 4, len: 17, half: 1, guard: 2 }));
  add('dagger', blade({ handle: 3, len: 9, half: 1, guard: 1 }));
  add('greatsword', blade({ handle: 7, len: 30, half: 2, guard: 3 }));
  add('hammer', hammer());
  add('bow', bow());
  add('spear', spear());
  add('scythe', scythe());
  add('flail', flail());
  add('flailBall', { rows: outlineGrid(flailBall().map(r => r.join(''))), px: 5, py: 5 });
  add('glaive', glaive());
  add('gauntlet', gauntlet());
  // Rare / Epic / Legendary weapons (weapon_art.js), each with its own colors
  for (const [k, a] of Object.entries(variantArt())) later(S.weapons[k] = { px: a.px, py: a.py, half: a.half, string: a.string, crossbow: a.crossbow }, 'img', () => enrich(makeSprite(a.rows, { ...WEAPON_PAL, ...a.pal }), 0.35));
  addPictureWeapons(S); // weapons drawn as pictures (custom_art.js)
  // their shields, small (carried) and big (raised)
  S.shields = {};
  for (const k of Object.keys(SHIELD_PAL)) later(S.shields, k, () => {
    const [[w1, h1], [w2, h2]] = SHIELD_SIZE[k], pal = { ...WEAPON_PAL, ...SHIELD_PAL[k] };
    const big = enrich(makeSprite(shieldArt(k, w2, h2), pal), 0.8);
    return { shield: enrich(makeSprite(shieldArt(k, w1, h1), pal), 0.8), bigShield: big, bigShieldWhite: silhouette(big, '#ffffff') };
  });

  const enemy = (name, rows, pal) => {
    later(S, name, () => makeSprite(rows, pal));
    later(S, name + 'W', () => silhouette(S[name], '#ffffff'));
    later(S, name + 'T', () => silhouette(S[name], '#ffb347'));
  };
  enemy('mite', MITE, { R: '#e08a3c', r: '#b5562a', d: '#6e2f1d', y: '#ffe066' });
  enemy('spitter', SPITTER, { P: '#d08cff', p: '#8a3fd1', v: '#4a1d7a', k: '#14081f', e: '#ff4d6d' });
  enemy('brute', BRUTE, { G: '#8c7f78', g: '#5e534e', d: '#3a302d', y: '#ffb03a', M: '#ff6a1f' });

  const chestPal = { B: '#8a5a34', b: '#5e3a22', y: '#e0b84a', W: '#fff3b0', k: '#120d0a' };
  S.chest = makeSprite(CHEST, chestPal);
  S.chestOpen = makeSprite(CHEST_OPEN, chestPal);

  for (const [k, d] of Object.entries(DROPS)) S['drop_' + k] = makeSprite(d.rows, d.pal);
}

// 40x40 inventory icon for a weapon (long weapons drawn diagonally).
// Shield sprites for the shield in your hand (the plain shield wears your color; better shields have their own).
export const shieldSet = (key, crystalKey) => S.shields?.[key] || KA.baseShield?.[crystalKey] || playerSprites(crystalKey);
export function weaponIcon(key, crystalKey) {
  const c = document.createElement('canvas');
  c.width = 40; c.height = 40;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  const def = WEAPON_DEFS[key] || { base: key, sprite: key }, base = def.base;
  if (base === 'shield') {
    const sh = shieldSet(key, crystalKey).bigShield;
    x.drawImage(sh, 20 - Math.floor(sh.width / 2), 20 - Math.floor(sh.height / 2));
    return c;
  }
  if (key === 'fist') return c;
  if (base === 'gauntlets') { const gs = S.weapons[def.sprite].img, dx = 7, dy = 9; c.width = c.height = 34; const l = (34 - gs.width - dx) >> 1, t = (34 - gs.height - dy) >> 1; x.drawImage(gs, l, t); x.drawImage(gs, l + dx, t + dy); return c; } // the pair, whole, with room around it
  if (base === 'glaive') { const gl = S.weapons[def.sprite].img, k = gl.width > 18 ? 1.8 : 2; x.drawImage(gl, 20 - gl.width * k / 2, 20 - gl.height * k / 2, gl.width * k, gl.height * k); return c; }
  const w = S.weapons[def.sprite];
  if (!w) return c; // (not a weapon we have a picture for: draw nothing instead of crashing)
  if (w.icon) return w.icon; // a picture weapon's icon is the picture itself, unchanged
  if (w.painted) { // turned to the up-right diagonal without smearing its pixels; pairs are crossed
    const lay = (o, dx, flip) => { const p = w.crossbow || base === 'bow' ? { img: o.img } : o.rots[42]; x.save(); x.translate(20 + dx, 20); if (flip) x.scale(-1, 1); x.drawImage(p.img, -Math.floor(p.img.width / 2), -Math.floor(p.img.height / 2)); x.restore(); };
    if (def.dual) { // a crossed pair, as big as fits, each worked out from its own drawing (turn.js)
      const k = Math.min(1.7, 34 / (Math.max(w.img.width, w.img.height) * 0.72 + w.img.height * 0.5));
      for (const [o, side] of [[(def.spriteOff && S.weapons[def.spriteOff]) || w, -1], [w, 1]]) { x.save(); x.translate(20 + side * 3, 20); x.scale(k * side, k); drawTurned(x, o.img, o.img.width / 2, o.img.height / 2, -Math.PI / 4); x.restore(); }
      return c;
    }
    lay(w, 0, false);
    return c;
  }
  const fit = Math.min(1, 52 / Math.hypot(w.img.width, w.img.height)); // very long weapons are shrunk a bit to fit
  x.translate(20, 20);
  if (def.dual && def.base === 'scythe') { // two sickles side by side
    for (const [ox, oy] of [[-6, -4], [5, 5]]) { x.save(); x.translate(ox, oy); x.rotate(-0.5); x.drawImage(w.img, -Math.floor(w.img.width / 2), -Math.floor(w.img.height / 2)); x.restore(); }
    return c;
  }
  if (def.dual) { // a crossed pair
    for (const [ang, ox] of [[-Math.PI / 4, -4], [-Math.PI * 3 / 4, 4]]) {
      const wi = ang < -Math.PI / 2 && def.spriteOff ? S.weapons[def.spriteOff] : w;
      x.save(); x.translate(ox, 2); x.rotate(ang); if (ang < -Math.PI / 2) x.scale(1, -1);
      x.drawImage(wi.img, -Math.floor(w.img.width / 2), -Math.floor(w.img.height / 2)); x.restore();
    }
    return c;
  }
  x.rotate(-Math.PI / 4);
  x.scale(fit, fit);
  x.drawImage(w.img, -Math.floor(w.img.width / 2), -Math.floor(w.img.height / 2));
  return c;
}

// --- The hooded adventurer, built from parts so legs and scarf can move (chibi proportions:
// a big hood for a head on a small, slim body). Faces right.
// o outline, L/C/c cloak light/mid/dark (dyed by keys 1-6), k face shadow, e glowing eyes,
// t tunic, b belt, y buckle. (The scarf is NOT in the sprites: player.js draws it on top of any armor.)
const HOOD = [
  '......oooooo......',
  '....ooLLLLCCoo....',
  '...oLLLCCCCCCCo...',
  '..oLLCCCCCCCCCCo..',
  '.oLLCCCCCCCCCCCCo.',
  '.oLCCCCCCCoooooCo.',
  'oLCCCCCCCokkkkkCco',
  'oLCCCCCCokkkkkkkCo',
  'oCCCCCCCokekkkekCo',
  'oCCCCCCCokekkkekCo',
  'ocCCCCCCokkkkkkkco',
  'occCCCCCCokkkkkcco',
  '.occCCCCCCoooooco.',
  '..occcCCCCCCccco..',
  '...oooooooooooo...',
];
const TORSO = [
  '..oooooo..',
  '.otttttto.',
  'oCcttttcCo',
  'oCbbbybbCo',
  '.octtttco.',
  '.otttttto.',
  '..oooooo..',
];

// Seen from behind (when aiming up): all hood, with a center seam; tunic and belt from behind.
const HOOD_BACK = [
  '......oooooo......',
  '....ooLLLLCCoo....',
  '...oLLLCCCCCCCo...',
  '..oLLCCCCcCCCCCo..',
  '.oLLCCCCCcCCCCCCo.',
  '.oLCCCCCCcCCCCCco.',
  'oLCCCCCCCcCCCCCcco',
  'oLCCCCCCCcCCCCCcco',
  'oCCCCCCCCcCCCCCcco',
  'oCCCCCCCCcCCCCCcco',
  'ocCCCCCCCcCCCCccco',
  'occCCCCCCcCCCcccco',
  '.occCCCCCCCCcccco.',
  '..occcCCCCCCccco..',
  '...oooooooooooo...',
];
const TORSO_BACK = [
  '..oooooo..',
  '.otttttto.',
  'oCcttttcCo',
  'oCbbbbbbCo',
  '.octtttco.',
  '.otttttto.',
  '..oooooo..',
];

// Facing the camera (when aiming down): face centered in the hood.
const HOOD_FRONT = [
  '......oooooo......',
  '....ooLLLLCCoo....',
  '...oLLLCCCCCCCo...',
  '..oLLCCCCCCCCCCo..',
  '.oLLCCCCCCCCCCCco.',
  '.oLCCCoooooooCCco.',
  'oLCCokkkkkkkkkoCco',
  'oLCokkkkkkkkkkkoco',
  'oCCokkekkkkkekkoco',
  'oCCokkekkkkkekkoco',
  'ocCokkkkkkkkkkkoco',
  'occCokkkkkkkkkocco',
  '.occCooooooooocco.',
  '..occcCCCCCCccco..',
  '...oooooooooooo...',
];
const TORSO_FRONT = [
  '..oooooo..',
  '.otttttto.',
  'oCcttttcCo',
  'oCbbbybbCo',
  '.octtttco.',
  '.otttttto.',
  '..oooooo..',
];

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return '#' + [16, 8, 0].map(s => ch(s).toString(16).padStart(2, '0')).join('');
}

const pcache = {};
export function playerSprites(key) {
  if (pcache[key]) return pcache[key];
  const c = CRYSTALS[key];
  const pal = {
    L: c.mid, C: c.dark, c: shade(c.dark, 0.6), k: '#0d0a12', e: '#fff3c4',
    S: c.mid, s: c.dark, t: '#4a4458', b: '#5e3a22', y: '#e0b84a',
  };
  const head = makeSprite(HOOD, pal), torso = makeSprite(TORSO, pal);
  const headBack = makeSprite(HOOD_BACK, pal), torsoBack = makeSprite(TORSO_BACK, pal);
  const headFront = makeSprite(HOOD_FRONT, pal), torsoFront = makeSprite(TORSO_FRONT, pal);
  const shPal = { y: '#c9a24a', r: '#56607e', R: '#7a86a8', C: c.mid, W: c.light };
  const shield = enrich(makeSprite(shieldRows(11, 14), shPal), 0.8);
  const bigShield = enrich(makeSprite(shieldRows(17, 21), shPal), 0.8);
  return (pcache[key] = {
    head, torso,
    headW: silhouette(head, '#ffffff'), torsoW: silhouette(torso, '#ffffff'),
    headT: silhouette(head, c.mid), torsoT: silhouette(torso, c.mid),
    headBack, torsoBack, headFront, torsoFront,
    headFrontW: silhouette(headFront, '#ffffff'), torsoFrontW: silhouette(torsoFront, '#ffffff'),
    headFrontT: silhouette(headFront, c.mid), torsoFrontT: silhouette(torsoFront, c.mid),
    headBackW: silhouette(headBack, '#ffffff'), torsoBackW: silhouette(torsoBack, '#ffffff'),
    headBackT: silhouette(headBack, c.mid), torsoBackT: silhouette(torsoBack, c.mid),
    shield,
    bigShield,
    bigShieldWhite: silhouette(bigShield, '#ffffff'),
  });
}

// ---------------- Armor on the hero
// Armor re-skins the hood (helmet) and torso (chest) grids in every view. Boots are drawn in player.js (LEG_STYLE).
// Extra palette letters: leather A/a/N, chain M/m/H, plate P/p/Q/r.
export const ARMOR_PAL = {
  A: '#8a5a34', a: '#5e3a22', N: '#b9844e',
  M: '#8d93a8', m: '#5d6378', H: '#c9cede',
  P: '#b8bfd2', p: '#7d859c', Q: '#eef1f8', r: '#4d546a',
  V: '#5b3a8c', v: '#3a2560', w: '#26183f', Z: '#ffe9a8',   // mystic
  U: '#a9b9e0', u: '#6f7fae', I: '#eef4ff', X: '#8fe3ff',   // moonsilver
};

// Helmets that replace the hood: a round head (shadowy face, glowing eyes) built per view.
// 16x14, drawn so its bottom sits on the torso like the hood does.
function helmetHead(view, key) {
  const W = 16, H = 14, cx = 7.5, cy = 7, rx = 7.7, ry = 6.9;
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  const g = Array.from({ length: H }, () => Array(W).fill('.'));
  // eye positions per view (side faces right)
  const eyes = view === 'front' ? [5, 10] : view === 'side' ? [10, 13] : [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!inside(x, y)) continue;
    if (!inside(x + 1, y) || !inside(x - 1, y) || !inside(x, y + 1) || !inside(x, y - 1)) { g[y][x] = 'o'; continue; }
    if (key === 'leather_cap') {
      // shadowy face below, leather cap on top with a band
      if (y <= 6) g[y][x] = y === 6 ? 'a' : (y <= 2 && x < cx - 1) ? 'N' : 'A';
      else g[y][x] = x < cx - 3 ? 'K' : 'k';
      if (y >= 8 && y <= 9 && eyes.includes(x)) g[y][x] = 'e';
    } else { // iron_helm / moon_helm: full helm with a visor slit
      const moon = key === 'moon_helm', [P, p, Q, r] = moon ? ['U', 'u', 'I', 'u'] : ['P', 'p', 'Q', 'r'], E = moon ? 'X' : 'e';
      g[y][x] = y >= 11 ? p : (x < cx - 3 && y < 7) ? Q : P;
      if (view !== 'back' && y >= 7 && y <= 8) {
        const lo = view === 'front' ? 3 : 8, hi = view === 'front' ? 12 : 14;
        if (x >= lo && x <= hi) g[y][x] = eyes.includes(x) ? E : 'k';
      }
      if (y === 10 && x % 3 === 1) g[y][x] = r; // rivets
      if (y >= 1 && y <= 5 && (view === 'side' ? x === 7 : x === 7 || x === 8)) g[y][x] = Q; // crest ridge
      if (view === 'back' && y === 8) g[y][x] = p;
      // moonsilver: glowing crescent on the brow
      if (moon && view === 'front' && ((y === 4 && x >= 6 && x <= 9) || (y === 3 && (x === 5 || x === 10)))) g[y][x] = 'X';
      if (moon && view === 'side' && ((y === 4 && x >= 10 && x <= 12) || (y === 3 && x === 13))) g[y][x] = 'X';
    }
  }
  // leather cap brim sticks out the front in profile
  if (key === 'leather_cap' && view === 'side') { g[6][15] = 'a'; g[5][15] = 'o'; g[7][15] = 'o'; }
  return g.map(r => r.join(''));
}

// ---- New armor sets: each piece has its own colors (digits 1-9 + X), merged only into that piece's sprite.
const PIECE_PAL = {
  ranger_hood:       { 1: '#6fb84a', 2: '#3f7a2a', 3: '#2a5220', 4: '#d8463c', 5: '#ffffff' },
  ranger_jerkin:     { 1: '#5fa83a', 2: '#3f7a2a', 6: '#8a5a34', 7: '#5e3a22' },
  shadow_cowl:       { 1: '#3a2f4f', 2: '#241d33', 3: '#16111f', 6: '#4a3a60', 9: '#ff4d6d' },
  shadow_garb:       { 1: '#3a2f4f', 2: '#241d33', 3: '#16111f', 6: '#5a2a99', 7: '#a35cf0' },
  gladiator_helm:    { 1: '#c8843a', 2: '#f0b860', 3: '#8a5424', 4: '#e8435f', 5: '#8a1630' },
  gladiator_harness: { 1: '#c8843a', 2: '#f0b860', 3: '#8a5424', 4: '#d8463c', 5: '#8a1630' },
  frost_crown:       { 1: '#cfeaf8', 2: '#ffffff', 3: '#7fa8c8', 4: '#45c3ee', 5: '#8fe3ff', X: '#5fd8ff' },
  frost_plate:       { 1: '#cfeaf8', 2: '#ffffff', 3: '#7fa8c8', 4: '#8fe3ff', X: '#5fd8ff' },
  flame_crown:       { 1: '#7a2020', 2: '#a3392a', 3: '#4a1414', 6: '#e0b84a', 7: '#f07a2a', 8: '#ffd98a', X: '#ffb36b' },
  flame_mail:        { 1: '#7a2020', 2: '#a3392a', 3: '#4a1414', 6: '#e0b84a', 7: '#f07a2a', 8: '#ffd98a' },
  storm_helm:        { 1: '#4a5274', 2: '#6a76a0', 3: '#2c3148', 6: '#e0b84a', 8: '#fff3b0', X: '#f2d43a' },
  storm_mail:        { 1: '#4a5274', 2: '#6a76a0', 3: '#2c3148', 6: '#e0b84a', X: '#f2d43a' },
  wolf_coat:         { 1: '#8a8f9c', 2: '#b8bdc8', 3: '#555a68', 4: '#f2ecd8', 6: '#6a4a32', 7: '#3e2a1c' },
  stag_plate:        { 1: '#4a7a62', 2: '#8fc0a0', 3: '#2a4a3c', 4: '#e6d4a8', 5: '#3e2a1c', X: '#8ff0b0' },
  grove_mail:        { 1: '#7a5a3c', 2: '#a8845a', 3: '#4a3222', 4: '#5fa04a', 5: '#3a6a30', X: '#ffd23f', 9: '#fff6cc' },
  plague_coat:       { 1: '#2a2433', 2: '#3e3650', 3: '#17121f', 5: '#a8987a', 6: '#86d84a', 7: '#7a5a3a' },
  bone_ribs:         { 1: '#e8dfc8', 2: '#fff8e6', 3: '#a89a7c', 5: '#4a3e30', 6: '#211c2a' },
  ronin_do:          { 1: '#9a2a2a', 2: '#c84a3a', 3: '#5a1414', 4: '#e8e0d0', 6: '#e0b84a' },
  diver_suit:        { 1: '#c8923a', 2: '#f2cf7a', 3: '#8a5a1e', 4: '#3a3a44', 6: '#8a7a5a', 7: '#5e5240', 9: '#fff3c4' },
  void_mail:         { 1: '#2a2140', 2: '#4b3f8f', 3: '#140f22', 4: '#7b34e8', 7: '#e2c8ff', X: '#c48cff' },
};
// Outline any pixel next to empty space (without growing the grid), for crests / crowns / horns / feathers.
function ringOutline(g) {
  const H = g.length, W = g[0].length, solid = (y, x) => y >= 0 && x >= 0 && y < H && x < W && g[y][x] !== '.' && g[y][x] !== 'o';
  const add = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y][x] === '.' && (solid(y - 1, x) || solid(y + 1, x) || solid(y, x - 1) || solid(y, x + 1))) add.push([y, x]);
  for (const [y, x] of add) g[y][x] = 'o';
}
// Helmets with something on top: a gladiator crest, an ice crown, a crown of flames, storm horns.
const FANCY_HELMS = ['gladiator_helm']; // (the legendary crowns moved to helms.js)
function fancyHelm(view, key) {
  const top = { gladiator_helm: 5, frost_crown: 7, flame_crown: 8, storm_helm: 6 }[key], side = key === 'storm_helm' ? 3 : 1;
  const W = 16 + side * 2, H = 14 + top, cx = 7.5, cy = 7, rx = 7.7, ry = 6.9;
  const inside = (x, y) => x >= 0 && y >= 0 && x < 16 && y < 14 && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  const g = Array.from({ length: H }, () => Array(W).fill('.'));
  const P = (x, y, ch) => { const X = x + side, Y = y + top; if (Y >= 0 && Y < H && X >= 0 && X < W) g[Y][X] = ch; };
  const ty = x => { for (let y = 0; y < 14; y++) if (inside(x, y)) return y; return 7; };
  const eyes = view === 'front' ? [5, 10] : view === 'side' ? [10, 13] : [];
  const glow = key === 'gladiator_helm' ? 'e' : 'X';
  for (let y = 0; y < 14; y++) for (let x = 0; x < 16; x++) {
    if (!inside(x, y)) continue;
    if (!inside(x + 1, y) || !inside(x - 1, y) || !inside(x, y + 1) || !inside(x, y - 1)) { P(x, y, 'o'); continue; }
    let ch = y >= 11 ? '3' : (x < cx - 3 && y < 7) ? '2' : '1';
    if (key === 'flame_crown' && (y === 2 || y === 3)) ch = '6';                         // gold crown band
    if (key === 'frost_crown' && y === 10 && x % 3 === 1) ch = '5';                        // ice studs
    if (key === 'storm_helm' && y === 10 && x % 2 === 0) ch = '6';                         // gold trim
    if (key === 'gladiator_helm') {                                                         // T-shaped face opening
      if (view === 'front' && ((y >= 6 && y <= 7 && x >= 4 && x <= 11) || (x >= 7 && x <= 8 && y >= 6 && y <= 12))) ch = eyes.includes(x) && y === 7 ? 'e' : 'k';
      if (view === 'side' && x >= 11 && y >= 6 && y <= 11 && !(x === 11 && y > 8)) ch = x === 13 && y === 7 ? 'e' : 'k';
      if (view === 'back' && (x === 7 || x === 8) && y > 1) ch = '3';
    } else if (view !== 'back' && y >= 7 && y <= 8) {                                      // visor slit with glowing eyes
      const lo = view === 'front' ? 3 : 8, hi = view === 'front' ? 12 : 14;
      if (x >= lo && x <= hi) ch = eyes.includes(x) ? glow : 'k';
    }
    P(x, y, ch);
  }
  const col = (x, h, chars) => { const t = ty(x); for (let k = 1; k <= h; k++) P(x, t - k, chars(k, h)); };
  if (key === 'gladiator_helm') { // tall red crest, front to back
    if (view === 'side') for (let x = 2; x <= 12; x++) col(x, Math.round(1 + 3.2 * Math.sin(Math.PI * (x - 1.5) / 11)), (k, h) => (k === 1 ? '5' : '4'));
    else { for (const x of [7, 8]) col(x, 5, k => (k === 1 ? '5' : '4')); for (const x of [6, 9]) col(x, 2, k => (k === 1 ? '5' : '4')); }
  }
  if (key === 'frost_crown') { // ice spikes, tallest in the middle
    const spikes = view === 'side' ? [[3, 3], [6, 5], [9, 6], [12, 3]] : [[2, 2], [4, 4], [7, 6], [8, 6], [11, 4], [13, 2]];
    for (const [x, h] of spikes) col(x, h, (k, hh) => (k === hh ? '2' : k > hh / 2 ? '5' : '4'));
  }
  if (key === 'flame_crown') { // gold crown points, each burning
    const pts = view === 'side' ? [4, 8, 12] : [3, 7, 8, 12];
    for (const x of pts) col(x, 7, k => (k <= 3 ? '6' : k <= 5 ? '7' : '8'));
    for (const x of view === 'side' ? [3, 5, 7, 9, 11, 13] : [2, 4, 6, 9, 11, 13]) col(x, 1, () => '6');
  }
  if (key === 'storm_helm') { // golden horns shaped like lightning
    const horn = [[-1, 5], [-2, 4], [-2, 3], [-1, 2], [-1, 1], [-2, 0], [-3, -1], [-3, -2], [-2, -3]];
    if (view === 'side') for (const [dx, y] of horn) P(6 + dx, y - 1, y < 1 ? '8' : '6');
    else for (const [dx, y] of horn) { P(dx + 1, y, y < 1 ? '8' : '6'); P(14 - dx, y, y < 1 ? '8' : '6'); }
  }
  ringOutline(g);
  return g.map(r => r.join(''));
}

function applyHelmet(rows, view, key) {
  if (!key) return rows;
  const g = rows.map(r => r.split(''));
  const cloak = ch => ch === 'L' || ch === 'C' || ch === 'c';
  for (let y = 0; y < g.length; y++) for (let x = 0; x < g[y].length; x++) {
    const ch = g[y][x];
    if (!cloak(ch)) continue;
    if (key === 'leather_cap') { if (y <= 4) g[y][x] = y === 4 ? 'a' : ch === 'L' ? 'N' : 'A'; }
    else if (key === 'chain_coif') g[y][x] = ch === 'L' ? 'H' : (x + y) % 2 ? 'M' : 'm';
    else if (key === 'mystic_hood') g[y][x] = ch === 'L' ? 'V' : ch === 'C' ? 'v' : 'w';
    else if (key === 'iron_helm') { if (y <= 5) g[y][x] = y === 5 ? 'r' : ch === 'L' ? 'Q' : ch === 'c' ? 'p' : 'P'; }
    else if (key === 'ranger_hood' || key === 'shadow_cowl') g[y][x] = ch === 'L' ? '1' : ch === 'C' ? '2' : '3';
  }
  if (key === 'shadow_cowl') { // a mask over the lower face, and red eyes
    for (let y = 0; y < g.length; y++) for (let x = 0; x < g[y].length; x++) {
      if (g[y][x] === 'e') g[y][x] = '9';
      else if (g[y][x] === 'k' && y >= 10) g[y][x] = '6';
    }
  }
  if (key === 'ranger_hood') { // a hawk feather tucked into the back of the hood
    const w = g[0].length;
    g.unshift(Array(w).fill('.'), Array(w).fill('.'), Array(w).fill('.'));
    for (const [x, y, c] of [[6, 2, '4'], [5, 2, '5'], [5, 1, '4'], [4, 1, '4'], [3, 1, '5'], [4, 0, '4']]) g[y][x] = c;
    ringOutline(g);
  }
  if (key === 'mystic_hood') {
    // gold trim around the face opening, and a little star on top
    const face = (yy, xx) => g[yy] && (g[yy][xx] === 'k' || g[yy][xx] === 'e');
    for (let y = 0; y < g.length; y++) for (let x = 0; x < g[y].length; x++)
      if ('Vvw'.includes(g[y][x]) && (face(y + 1, x) || face(y - 1, x) || face(y, x + 1) || face(y, x - 1))) g[y][x] = 'y';
    const sx = view === 'side' ? 7 : 8;
    if (g[2] && 'Vvw'.includes(g[2][sx])) { g[2][sx] = 'Z'; if (view !== 'side') g[2][sx + 1] = 'Z'; }
  }
  if (key === 'leather_cap') for (let y = 1; y < 4; y++) if (g[y][8] === 'A') g[y][8] = 'a'; // stitched seam
  if (key === 'iron_helm') {
    for (let y = 1; y < 5; y++) for (const x of [8, 9]) if (g[y][x] === 'P') g[y][x] = 'Q'; // crest ridge
    if (view === 'front') for (let y = 5; y <= 8; y++) { g[y][8] = 'P'; g[y][9] = 'p'; } // nose guard
    if (view === 'side') for (let y = 5; y <= 8; y++) { g[y][9] = 'P'; } // nose guard in profile
  }
  return g.map(r => r.join(''));
}

function applyChest(rows, view, key) {
  if (!key) return rows;
  const g = rows.map(r => r.split(''));
  for (let y = 0; y < g.length; y++) for (let x = 0; x < g[y].length; x++) {
    const ch = g[y][x];
    if (ch !== 't' && ch !== 'C' && ch !== 'c') continue;
    if (key === 'leather_vest') g[y][x] = y === 2 && ch !== 't' ? 'N' : ch === 't' ? 'A' : 'a';
    else if (key === 'chain_hauberk') g[y][x] = (x + y) % 2 ? 'M' : 'm';
    else if (key === 'plate_cuirass') g[y][x] = y === 2 ? 'Q' : ch === 't' ? 'P' : 'p';
    else if (key === 'mystic_robe') g[y][x] = ch === 't' ? 'V' : 'v';
    else if (key === 'moon_plate') g[y][x] = y === 2 ? 'I' : ch === 't' ? 'U' : 'u';
    else if (key === 'ranger_jerkin') g[y][x] = ch === 't' ? (y === 1 ? '1' : '2') : (y === 2 ? '6' : '7');
    else if (key === 'gladiator_harness') g[y][x] = y <= 2 ? (y === 1 ? '2' : '1') : y >= 4 ? (x % 2 ? '4' : '5') : '3';
    else if (key === 'shadow_garb') g[y][x] = ch === 't' ? '2' : ch === 'C' ? '1' : '3';
    else if (key === 'frost_plate') g[y][x] = y === 2 ? '2' : ch === 't' ? '1' : '3';
    else if (key === 'flame_mail' || key === 'storm_mail') g[y][x] = ch === 'C' ? '6' : ch === 't' ? '1' : '3';
    else if (key === 'wolf_coat') g[y][x] = y <= 2 ? (y === 1 || ch !== 't' ? '2' : '1') : ch === 't' ? '6' : '3';      // fur mantle over leather
    else if (key === 'stag_plate') g[y][x] = y === 2 ? (x % 2 ? '2' : 'X') : ch === 't' ? '1' : '3';                       // green steel, a wreath at the collar
    else if (key === 'grove_mail') g[y][x] = y <= 1 ? (x % 2 ? '4' : '5') : ch !== 't' ? '3' : (x * 2 + y) % 5 === 0 ? '3' : (x + y) % 4 === 0 ? '2' : '1'; // leaves over bark
    else if (key === 'plague_coat') g[y][x] = ch === 't' ? (x === 4 || x === 5 ? '2' : '1') : '3';                       // long coat, lapels
    else if (key === 'void_mail') g[y][x] = y === 2 ? '2' : ch === 't' ? '1' : '4';
    else if (key === 'bone_ribs') g[y][x] = ch !== 't' ? '3' : y === 1 ? '2' : y === 2 || y === 4 ? '1' : '6';              // ribs over black cloth
    else if (key === 'ronin_do') g[y][x] = ch !== 't' ? '3' : y === 1 ? '2' : y === 4 && x % 2 ? '6' : y % 2 ? '1' : '3'; // lacquered plates, one row laced with gold
    else if (key === 'diver_suit') g[y][x] = y === 1 ? '2' : y === 2 ? '1' : ch === 't' ? '6' : '7';                        // brass collar over canvas                                     // obsidian plate, violet edges
  }
  // belts, sashes and emblems of the new sets
  const BELT = { stag_plate: ['5', '4'], grove_mail: ['5', 'X'], ranger_jerkin: ['7', 'y'], gladiator_harness: ['5', '2'], shadow_garb: ['6', '7'], frost_plate: ['3', 'X'], flame_mail: ['6', '8'], storm_mail: ['3', 'X'], wolf_coat: ['7', '4'], plague_coat: ['7', '5'], void_mail: ['3', 'X'], bone_ribs: ['5', '2'], ronin_do: ['4', '6'], diver_suit: ['4', '2'] }[key];
  if (BELT) for (let x = 0; x < g[3].length; x++) { if (g[3][x] === 'b') g[3][x] = BELT[0]; else if (g[3][x] === 'y') g[3][x] = BELT[1]; }
  const front = view === 'front', sideV = view === 'side', at = (x, y, c, only) => { if (g[y] && g[y][x] && g[y][x] !== 'o' && g[y][x] !== '.' && (!only || only.includes(g[y][x]))) g[y][x] = c; };
  if (key === 'ranger_jerkin' && view !== 'back') for (let y = 1; y <= 5; y++) at(y + 2, y, '6', '12'); // quiver strap
  if (key === 'ranger_jerkin' && view === 'back') for (let y = 1; y <= 5; y++) at(7 - y, y, '6', '12');
  if (key === 'shadow_garb' && view !== 'back') for (let y = 4; y <= 5; y++) at(y, y, '1');                  // wraps
  if (key === 'frost_plate') { if (front) { at(4, 4, 'X'); at(5, 4, 'X'); at(4, 5, '4'); at(5, 5, '4'); } if (sideV) at(6, 4, 'X'); }
  if (key === 'flame_mail') { if (front) { at(4, 4, '7'); at(5, 4, '7'); at(4, 5, '8'); at(5, 5, '7'); } if (sideV) at(6, 4, '7'); }
  if (key === 'storm_mail') { if (front) { at(3, 4, 'X'); at(4, 4, 'X'); at(5, 5, 'X'); at(6, 5, 'X'); } if (sideV) { at(5, 4, 'X'); at(6, 5, 'X'); } }
  if (key === 'stag_plate') { if (front) { at(4, 4, '4'); at(5, 4, '4'); at(3, 3, '4'); at(6, 3, '4'); } if (sideV) at(6, 4, '4'); }
  if (key === 'grove_mail') { if (front) { at(4, 3, 'X'); at(5, 3, 'X'); at(4, 4, '9'); at(5, 4, 'X'); at(4, 5, 'X'); } if (sideV) { at(6, 4, 'X'); at(6, 3, '9'); } } // the glow inside
  if (key === 'wolf_coat' && view !== 'back') for (let x = 2; x <= 7; x += 2) at(x, 2, '4');                  // fang necklace
  if (key === 'plague_coat' && view !== 'back') { at(view === 'front' ? 6 : 7, 4, '6'); at(view === 'front' ? 6 : 7, 5, '6'); } // a green vial on the belt
  if (key === 'void_mail') { if (front) { at(4, 4, 'X'); at(5, 4, '7'); at(4, 5, 'X'); at(5, 5, 'X'); } if (sideV) at(6, 4, 'X'); } // a star in the chest
  if (key === 'bone_ribs' && view !== 'back') for (let y = 1; y <= 5; y++) at(front ? 4 : 6, y, '1');                // breastbone
  if (key === 'bone_ribs' && view === 'back') for (let y = 1; y <= 5; y++) at(4, y, '3');                              // spine
  if (key === 'diver_suit' && view !== 'back') { at(2, 2, '9'); at(7, 2, '9'); }                                     // collar bolts
  if (key === 'leather_vest' && view !== 'back') { if (g[4][6] === 'A') g[4][6] = 'N'; if (g[5][6] === 'A') g[5][6] = 'N'; } // laces
  if (key === 'mystic_robe' && view !== 'back') for (let y = 2; y < g.length; y++) if (g[y][5] === 'V') g[y][5] = 'y'; // gold trim down the front
  if (key === 'moon_plate' && view === 'front') { if (g[4][4] === 'U') g[4][4] = 'X'; if (g[4][5] === 'U') g[4][5] = 'X'; } // glowing moonstone
  if (key === 'moon_plate' && view === 'side') { if (g[4][6] === 'U') g[4][6] = 'X'; }
  if (key === 'plate_cuirass' && view === 'front') for (let y = 4; y <= 5; y++) if (g[y][6] === 'P') g[y][6] = 'p'; // center seam
  return g.map(r => r.join(''));
}

// Head and torso sprites (plus white/tint versions) for every view, for one cloak color + helmet + chest.
const hcache = {};
export function heroSprites(crystalKey, helmKey, chestKey) {
  const ck = crystalKey + '|' + helmKey + '|' + chestKey;
  if (hcache[ck]) return hcache[ck];
  const c = CRYSTALS[crystalKey];
  const pal = {
    L: c.mid, C: c.dark, c: shade(c.dark, 0.6), k: '#0d0a12', e: '#fff3c4',
    S: c.mid, s: c.dark, t: '#4a4458', b: '#5e3a22', y: '#e0b84a', K: '#2a2540', ...ARMOR_PAL,
  };
  const views = { side: [HOOD, TORSO], back: [HOOD_BACK, TORSO_BACK], front: [HOOD_FRONT, TORSO_FRONT] };
  const out = {};
  for (const [v, [h, t]] of Object.entries(views)) {
    const grand = GRAND_HELMS.includes(helmKey) ? grandHelm(v, helmKey) : null;
    const hood = !grand && !['leather_cap', 'iron_helm', 'moon_helm', ...FANCY_HELMS].includes(helmKey);
    const headRows = grand ? grand.rows : hood ? applyHelmet(h, v, helmKey) : FANCY_HELMS.includes(helmKey) ? fancyHelm(v, helmKey) : helmetHead(v, helmKey);
    const head = enrich(makeSprite(headRows, { ...pal, ...PIECE_PAL[helmKey], ...(grand ? HELM_PAL[helmKey] : {}) })), torso = enrich(makeSprite(applyChest(t, v, chestKey), { ...pal, ...PIECE_PAL[chestKey] }), 0.7);
    out[v] = {
      head, torso, hx: -Math.floor(head.width / 2), hy: -11 - head.height,
      headW: silhouette(head, '#ffffff'), torsoW: silhouette(torso, '#ffffff'),
      headT: silhouette(head, c.mid), torsoT: silhouette(torso, c.mid),
      fx: grand && grand.anchors.length ? grand.anchors : null,
    };
    if (grand?.over) { // cut out the piece that goes over your weapon
      const o = grand.over, c2 = document.createElement('canvas'); c2.width = o.w; c2.height = o.h;
      c2.getContext('2d').drawImage(head, o.x, o.y, o.w, o.h, 0, 0, o.w, o.h);
      out[v].over = { spr: c2, x: o.x, y: o.y };
    }
  }
  return (hcache[ck] = out);
}

// 40x40 inventory icon for an armor piece.
const BOOT_ICON = {
  leather_boots: ['#8a5a34', '#b9844e', '#5e3a22'],
  chain_greaves: ['#5d6378', '#c9cede', '#8d93a8'],
  iron_sabatons: ['#7d859c', '#eef1f8', '#b8bfd2'],
  mystic_slippers: ['#5b3a8c', '#e0b84a', '#3a2560'],
  moon_greaves: ['#6f7fae', '#eef4ff', '#a9b9e0'],
  ranger_boots: ['#5e3a22', '#5fa83a', '#3f7a2a'],
  gladiator_greaves: ['#8a5424', '#f0b860', '#c8843a'],
  shadow_treads: ['#16111f', '#a35cf0', '#241d33'],
  frost_greaves: ['#8fbcd8', '#ffffff', '#cfeaf8'],
  flame_sabatons: ['#4a1414', '#e0b84a', '#7a2020'],
  storm_boots: ['#2c3148', '#f2d43a', '#4a5274'],
  wolf_boots: ['#6a4a32', '#b8bdc8', '#555a68'],
  stag_greaves: ['#2a4a3c', '#e6d4a8', '#4a7a62'],
  grove_boots: ['#4a3222', '#ffd23f', '#7a5a3c'],
  plague_boots: ['#17121f', '#7a5a3a', '#2a2433'],
  void_greaves: ['#140f22', '#c48cff', '#2a2140'],
  bone_greaves: ['#a89a7c', '#fff8e6', '#e8dfc8'],
  ronin_tabi: ['#1a1418', '#c84a3a', '#2a2228'],
  diver_boots: ['#3a3a44', '#c8923a', '#5e5e6a'],
};
export function armorIcon(key, slot, crystalKey) {
  const painted = paintedArmorIcon(key, slot, crystalKey); if (painted) return painted;
  const c = document.createElement('canvas');
  c.width = 40; c.height = 40;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  if (slot === 'helmet') { const h = heroSprites(crystalKey, key, null).front.head; x.drawImage(h, 20 - Math.floor(h.width / 2), 20 - Math.floor(h.height / 2)); }
  else if (slot === 'chest') { const t = heroSprites(crystalKey, null, key).front.torso; x.drawImage(t, 0, 0, 10, 7, 10, 13, 20, 14); }
  else {
    const [boot, hi, leg] = BOOT_ICON[key];
    for (const bx of [10, 22]) {
      x.fillStyle = OUT; x.fillRect(bx, 10, 8, 20); x.fillRect(bx, 24, 12, 8);
      x.fillStyle = leg; x.fillRect(bx + 2, 12, 4, 12);
      x.fillStyle = boot; x.fillRect(bx + 2, 22, 4, 8); x.fillRect(bx + 2, 26, 8, 4);
      x.fillStyle = hi; x.fillRect(bx + 2, 22, 4, 2);
    }
  }
  return c;
}
