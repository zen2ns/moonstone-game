// Pixel-art sprites, drawn from text grids. Each character is one pixel; '.' is transparent.
// Edit the grids below to change the art — every row in a sprite should be the same length.

export const OUT = '#1b1626'; // shared dark outline color

// Cloak dyes (keys 1-6 in game). Later this is where elements plug in.
export const CRYSTALS = {
  frost:    { name: 'FROST',    dark: '#1d6fa3', mid: '#45c3ee', light: '#c4f5ff', glow: '#5fd8ff' },
  ember:    { name: 'EMBER',    dark: '#a3301d', mid: '#f07a2a', light: '#ffd98a', glow: '#ff8a3d' },
  verdant:  { name: 'VERDANT',  dark: '#1f7a3a', mid: '#4fd36b', light: '#c9ffb0', glow: '#5cff8a' },
  storm:    { name: 'STORM',    dark: '#a3861d', mid: '#f2d43a', light: '#fffbc2', glow: '#ffe45c' },
  amethyst: { name: 'AMETHYST', dark: '#5a2a99', mid: '#a35cf0', light: '#e6c9ff', glow: '#b77bff' },
  ruby:     { name: 'RUBY',     dark: '#8a1630', mid: '#e8435f', light: '#ffc2cc', glow: '#ff5c7a' },
};
export const CRYSTAL_ORDER = ['frost', 'ember', 'verdant', 'storm', 'amethyst', 'ruby'];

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


function hammer() {
  const handle = 22, headW = 9, H = 11, mid = 5, Wd = handle + headW;
  const g = Array.from({ length: H }, () => Array(Wd).fill('.'));
  for (let x = 0; x < handle; x++) g[mid][x] = x === 0 ? 'p' : x % 6 === 3 ? 'D' : 'b';
  for (let y = 0; y < H; y++) for (let x = handle; x < Wd; x++) {
    g[y][x] = y === 0 ? 'H' : y === H - 1 ? 'S' : x === handle ? 'S' : (x === handle + 3 || x === handle + 5) ? 'G' : 'M';
  }
  return { rows: outlineGrid(g.map(r => r.join(''))), px: 6, py: mid + 1 };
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
  M: '#7d7f8f', G: '#c9a24a', B: '#b07a40', D: '#7a4f28',
};

export const S = {};

export function buildSprites() {
  S.weapons = {};
  const add = (key, { rows, px, py }) => (S.weapons[key] = { img: makeSprite(rows, WEAPON_PAL), px, py });
  add('sword', blade({ handle: 4, len: 17, half: 1, guard: 2 }));
  add('dagger', blade({ handle: 3, len: 9, half: 1, guard: 1 }));
  add('greatsword', blade({ handle: 7, len: 30, half: 2, guard: 3 }));
  add('hammer', hammer());
  add('bow', bow());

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

// 40x40 inventory icon for a weapon (long weapons drawn diagonally).
export function weaponIcon(key, crystalKey) {
  const c = document.createElement('canvas');
  c.width = 40; c.height = 40;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  if (key === 'shield') {
    const sh = playerSprites(crystalKey).bigShield;
    x.drawImage(sh, 20 - Math.floor(sh.width / 2), 20 - Math.floor(sh.height / 2));
    return c;
  }
  if (key === 'fist') return c;
  const w = S.weapons[key];
  x.translate(20, 20);
  x.rotate(-Math.PI / 4);
  x.drawImage(w.img, -Math.floor(w.img.width / 2), -Math.floor(w.img.height / 2));
  return c;
}

// --- The hooded adventurer, built from parts so legs and scarf can move (chibi proportions:
// a big hood for a head on a small, slim body). Faces right.
// o outline, L/C/c cloak light/mid/dark (dyed by keys 1-6), k face shadow, e glowing eyes,
// S scarf, t tunic, b belt, y buckle.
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
  '.oSSSSSso.',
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
  '.oSSSSSso.',
  'oCcttttcCo',
  'oCbbbbbbCo',
  '.octtttco.',
  '.otttttto.',
  '..oooooo..',
];

// Facing the camera (when aiming down): face centered in the hood, scarf ends hang down the chest.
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
  '.oSSSSSso.',
  'oCcSsttcCo',
  'oCbSsybbCo',
  '.ocSsttco.',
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
    S: '#d8463c', s: '#8e2630', t: '#4a4458', b: '#5e3a22', y: '#e0b84a',
  };
  const head = makeSprite(HOOD, pal), torso = makeSprite(TORSO, pal);
  const headBack = makeSprite(HOOD_BACK, pal), torsoBack = makeSprite(TORSO_BACK, pal);
  const headFront = makeSprite(HOOD_FRONT, pal), torsoFront = makeSprite(TORSO_FRONT, pal);
  const shPal = { y: '#c9a24a', r: '#56607e', R: '#7a86a8', C: c.mid, W: c.light };
  const shield = makeSprite(shieldRows(11, 14), shPal);
  const bigShield = makeSprite(shieldRows(17, 21), shPal);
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
    } else { // iron_helm: full steel helm with a visor slit
      g[y][x] = y >= 11 ? 'p' : (x < cx - 3 && y < 7) ? 'Q' : 'P';
      if (view !== 'back' && y >= 7 && y <= 8) {
        const lo = view === 'front' ? 3 : 8, hi = view === 'front' ? 12 : 14;
        if (x >= lo && x <= hi) g[y][x] = eyes.includes(x) ? 'e' : 'k';
      }
      if (y === 10 && x % 3 === 1) g[y][x] = 'r'; // rivets
      if (y >= 1 && y <= 5 && (view === 'side' ? x === 7 : x === 7 || x === 8)) g[y][x] = 'Q'; // crest ridge
      if (view === 'back' && y === 8) g[y][x] = 'p';
    }
  }
  // leather cap brim sticks out the front in profile
  if (key === 'leather_cap' && view === 'side') { g[6][15] = 'a'; g[5][15] = 'o'; g[7][15] = 'o'; }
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
    else if (key === 'iron_helm') { if (y <= 5) g[y][x] = y === 5 ? 'r' : ch === 'L' ? 'Q' : ch === 'c' ? 'p' : 'P'; }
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
  }
  if (key === 'leather_vest' && view !== 'back') { if (g[4][6] === 'A') g[4][6] = 'N'; if (g[5][6] === 'A') g[5][6] = 'N'; } // laces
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
    S: '#d8463c', s: '#8e2630', t: '#4a4458', b: '#5e3a22', y: '#e0b84a', K: '#2a2540', ...ARMOR_PAL,
  };
  const views = { side: [HOOD, TORSO], back: [HOOD_BACK, TORSO_BACK], front: [HOOD_FRONT, TORSO_FRONT] };
  const out = {};
  for (const [v, [h, t]] of Object.entries(views)) {
    const hood = helmKey !== 'leather_cap' && helmKey !== 'iron_helm';
    const head = makeSprite(hood ? applyHelmet(h, v, helmKey) : helmetHead(v, helmKey), pal), torso = makeSprite(applyChest(t, v, chestKey), pal);
    out[v] = {
      head, torso, hx: hood ? -9 : -8, hy: hood ? -26 : -25,
      headW: silhouette(head, '#ffffff'), torsoW: silhouette(torso, '#ffffff'),
      headT: silhouette(head, c.mid), torsoT: silhouette(torso, c.mid),
    };
  }
  return (hcache[ck] = out);
}

// 40x40 inventory icon for an armor piece.
const BOOT_ICON = {
  leather_boots: ['#8a5a34', '#b9844e', '#5e3a22'],
  chain_greaves: ['#5d6378', '#c9cede', '#8d93a8'],
  iron_sabatons: ['#7d859c', '#eef1f8', '#b8bfd2'],
};
export function armorIcon(key, slot, crystalKey) {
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
