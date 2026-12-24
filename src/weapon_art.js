// Pixel art for the Rare / Epic / Legendary weapons (see weapons.js VARIANTS).
// Every weapon points RIGHT. Each returns { rows, px, py, pal }: rows of letters (outlined automatically),
// the grip pixel (px, py) it's held by, and its own colors (letters not in pal fall back to WEAPON_PAL).

import { outlineGrid } from './sprites.js';

const TAU = Math.PI * 2;
const grid = (H, W) => Array.from({ length: H }, () => Array(W).fill('.'));
const done = (g, px, py, pal, more) => ({ rows: outlineGrid(g.map(r => r.join(''))), px, py, pal, ...more });
const put = (g, x, y, ch) => { if (ch && ch !== '.' && y >= 0 && y < g.length && x >= 0 && x < g[0].length) g[y][x] = ch; };
const stamp = (g, rows, x0, y0) => rows.forEach((r, j) => [...r].forEach((ch, i) => put(g, x0 + i, y0 + j, ch)));

// ---------------- blades (swords, daggers, greatswords)
// half(i) = blade half-width at column i, curve(i) = how far the blade bends up (-) or down (+),
// fill(i, dy, h) = letter for a blade pixel (null = leave a gap, for teeth).
function bladeArt(o) {
  const { handle, len, guard = 2, curve = () => 0, grip = 'bD', pommel = 'p', guardCh = 'y', pal } = o;
  const half = typeof o.half === 'function' ? o.half : i => Math.min(o.half, len - 1 - i);
  const fill = o.fill || ((i, dy) => (dy < 0 ? 'H' : dy === 0 ? 'L' : 'S'));
  let lo = -guard, hi = guard;
  for (let i = 0; i < len; i++) { const c = Math.round(curve(i)), h = half(i); lo = Math.min(lo, c - h); hi = Math.max(hi, c + h); }
  const pad = o.pad || 0;
  lo -= pad; hi += pad;
  const H = hi - lo + 1, mid = -lo, W = handle + 1 + len, g = grid(H, W);
  for (let x = 0; x < handle; x++) g[mid][x] = x === 0 ? pommel : grip[x % grip.length];
  for (let dy = -guard; dy <= guard; dy++) g[mid + dy][handle] = guardCh;
  for (let i = 0; i < len; i++) {
    const c = Math.round(curve(i)), h = half(i);
    for (let dy = -h; dy <= h; dy++) put(g, handle + 1 + i, mid + c + dy, fill(i, dy, h));
  }
  if (!o.noTip) put(g, W - 1, mid + Math.round(curve(len - 1)), 'W');
  o.extra?.(g, mid, handle);
  return done(g, 1 + Math.floor(handle / 2), mid + 1, pal);
}

// ---------------- hafted weapons (hammers, spears): a shaft with a hand-drawn head on the end.
// `cy` = the row of the head the shaft runs into.
function hafted({ shaft, grip, head, cy, pal, px = 7, more }) {
  const hh = head.length, hw = Math.max(...head.map(r => r.length));
  const g = grid(hh, shaft + hw), mid = cy ?? Math.floor((hh - 1) / 2);
  for (let x = 0; x < shaft; x++) { put(g, x, mid, grip(x, 0)); const t = grip(x, 1); if (t) put(g, x, mid + 1, t); }
  stamp(g, head, shaft, 0);
  return done(g, px, mid + 1, pal, more);
}

// ---------------- discs (glaives): f(r, a, dx, dy) -> letter for each pixel of an N x N disc
function disc(N, f, pal) {
  const c = (N - 1) / 2, g = grid(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = x - c, dy = y - c; put(g, x, y, f(Math.hypot(dx, dy), Math.atan2(dy, dx), dx, dy)); }
  return done(g, Math.round(c) + 1, Math.round(c) + 1, pal);
}

// ---------------- bows: an arc of half-height h. f(dy, k) -> letter, k = 0 at the grip .. 1 at the tips
function bowArt({ h, bend = 6, thick = () => 1, f, pal, string, extra }) {
  const H = 2 * h + 1, W = bend + 3, g = grid(H, W);
  for (let dy = -h; dy <= h; dy++) {
    const x = Math.round(bend - bend * (dy / h) ** 2), k = Math.abs(dy) / h, t = thick(k);
    for (let i = 0; i < t; i++) put(g, x - i, h + dy, f(dy, k, i, t));
  }
  extra?.(g, h);
  return done(g, 1, h + 1, pal, { half: h, string });
}

// ---------------- crossbows: stock along the aim, prod (limbs) across it, string, and a loaded bolt
function crossbowArt({ len = 22, h = 8, prodX = 16, pal, extra }) {
  const H = 2 * h + 1, mid = h, g = grid(H + 3, len + 2);
  for (let dy = -h; dy <= h; dy++) put(g, prodX - Math.round(2 * (dy / h) ** 2), mid + dy, dy < 0 ? 'H' : 'M');   // prod
  for (let dy = -h + 1; dy <= h - 1; dy++) put(g, Math.round(9 + (prodX - 11) * Math.abs(dy) / h), mid + dy, 'T'); // string
  for (let x = 1; x <= prodX + 1; x++) put(g, x, mid - 1, 'B');            // stock top
  for (let x = 0; x <= prodX + 3; x++) put(g, x, mid, x < 10 ? 'D' : 'R'); // stock / rail
  for (let x = 0; x <= 7; x++) put(g, x, mid + 1, 'B');                     // butt
  for (let y = mid + 1; y <= mid + 3; y++) { put(g, 9, y, 'D'); put(g, 10, y, 'B'); } // grip
  for (let x = 10; x <= len - 1; x++) put(g, x, mid - 1, x >= len - 2 ? 'W' : 'L');  // the bolt
  put(g, len, mid - 1, 'W');
  extra?.(g, mid);
  return done(g, 10, mid + 1, pal, { crossbow: true });
}

// ---------------- scythes: shaft with a curved blade hanging back from the top
function scytheArt({ shaft = 26, mid = 1, H = 13, steps = 16, drop = 9, thick = 3, shaftCh, blade = (k, th) => (k === th - 1 ? 'W' : k === 0 ? 'S' : 'L'), extra, pal, px = 8 }) {
  const g = grid(H, shaft + 3);
  for (let x = 0; x < shaft; x++) put(g, x, mid, shaftCh(x));
  for (let s = 0; s <= steps; s++) {
    const u = s / steps, bx = shaft + 1 - Math.round(s * 1.05), by = mid + 1 + Math.round(drop * (1 - (1 - u) * (1 - u)));
    const th = Math.max(1, Math.round(thick * (1 - u) + 0.4));
    for (let k = 0; k < th; k++) put(g, bx, by + k, blade(k, th, u));
  }
  extra?.(g, mid, shaft);
  return done(g, px, mid + 1, pal);
}

// ---------------- flails: handle + chain + ball. ball(N) returns the ball grid (also used alone for the whirl).
function flailArt({ handle = 8, chain = 7, ball, grip, chainCh = x => (x % 2 ? 'S' : 'L'), pal }) {
  const N = ball.length, mid = Math.floor(N / 2), g = grid(N, handle + chain + N);
  for (let x = 0; x < handle; x++) put(g, x, mid, grip(x));
  for (let x = handle; x < handle + chain; x++) put(g, x, mid, chainCh(x));
  stamp(g, ball.map(r => r.join('')), handle + chain, 0);
  return done(g, 3, mid + 1, pal);
}
function ballGrid(N, f) {
  const c = (N - 1) / 2, g = grid(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) put(g, x, y, f(Math.hypot(x - c, y - c), x - c, y - c));
  return g;
}
const ballSprite = (ball, pal) => ({ rows: outlineGrid(ball.map(r => r.join(''))), px: Math.floor(ball.length / 2) + 1, py: Math.floor(ball.length / 2) + 1, pal });

// =====================================================================================
export function variantArt() {
  const A = {};

  // ---------------- SWORDS
  A.twin_blades = bladeArt({ handle: 3, len: 13, half: 1, guard: 2, curve: i => (i > 9 ? -(i - 9) * 0.5 : 0),
    pal: { H: '#e8f4ff', L: '#a9c8ea', S: '#5d7fae', W: '#ffffff', b: '#2a3f73', D: '#3b5aa0', p: '#5fb8ff', y: '#c9d4e8' } });
  // Jade Scimitar (from a drawing by the game's designer): a broad curved green blade, light along the back edge,
  // a silver guard and a brown grip
  A.jade_scimitar = bladeArt({ handle: 4, len: 18, guard: 2,
    half: i => (i < 3 ? 1 : i < 15 ? 2 : i < 17 ? 1 : 0), curve: i => -((i / 17) ** 2) * 5,
    fill: (i, dy, h) => (dy === -h ? 'C' : dy < 0 ? 'H' : dy === 0 ? 'L' : 'S'),
    extra: (g, mid, hd) => { put(g, hd, mid - 3, 'y'); put(g, hd, mid + 3, 'Y'); put(g, 0, mid, 'p'); },
    grip: 'bD', pal: { C: '#b8f0a8', H: '#72d572', L: '#42bd41', S: '#259b24', W: '#e8ffe0', y: '#e0e0e0', Y: '#9e9e9e', b: '#3e2723', D: '#5d4037', p: '#eeeeee' } });
  A.frostbrand = bladeArt({ handle: 4, len: 19, guard: 3,
    half: i => (i >= 15 ? [2, 1, 1, 0][i - 15] : i % 4 === 1 ? 3 : 2),
    fill: (i, dy, h) => (Math.abs(dy) === 3 ? 'C' : dy < 0 ? 'H' : dy === 0 ? 'L' : 'S'),
    extra: (g, mid, hd) => { put(g, hd - 1, mid - 3, 'C'); put(g, hd - 1, mid + 3, 'C'); put(g, hd + 1, mid - 3, 'C'); put(g, hd + 1, mid + 3, 'C'); },
    pal: { H: '#bff0ff', L: '#f2fdff', S: '#3ab4e6', C: '#8fe3ff', W: '#ffffff', y: '#dff6ff', b: '#1d3f6b', D: '#2f6aa3', p: '#8fe3ff' } });
  A.ember_saber = bladeArt({ handle: 4, len: 17, guard: 2, half: i => (i < 15 ? 1 : 0), curve: i => -((i / 16) ** 2) * 4,
    extra: (g, mid) => { put(g, 0, mid + 1, 'O'); put(g, 0, mid + 2, 'O'); },
    pal: { H: '#ffe9a8', L: '#f07a2a', S: '#a3301d', W: '#fff3c4', y: '#e0b84a', b: '#2a1a1a', D: '#4a2a20', p: '#f07a2a', O: '#ffb36b' } });
  const rime = { handle: 4, len: 18, guard: 3, half: i => (i < 16 ? (i % 5 === 2 ? 2 : 1) : 0), curve: i => -((i / 17) ** 2) * 3,
    fill: (i, dy) => (dy < 0 ? 'H' : dy === 0 ? 'L' : 'S') };
  A.ember_rime_f = bladeArt({ ...rime, extra: (g, mid, hd) => { put(g, hd - 1, mid - 3, 'O'); put(g, hd + 1, mid + 3, 'O'); put(g, 0, mid + 1, 'O'); },
    pal: { H: '#ffe9a8', L: '#ff8a2a', S: '#b8301a', O: '#ffd34a', W: '#fff3c4', y: '#e0b84a', b: '#2a1a1a', D: '#5a2418', p: '#ff6a2a' } });
  A.ember_rime_i = bladeArt({ ...rime, extra: (g, mid, hd) => { put(g, hd - 1, mid - 3, 'C'); put(g, hd + 1, mid + 3, 'C'); put(g, 0, mid + 1, 'C'); },
    pal: { H: '#f2fdff', L: '#7fd6f0', S: '#2f7ab8', C: '#bff0ff', W: '#ffffff', y: '#dff6ff', b: '#16283f', D: '#2f5a8a', p: '#8fe3ff' } });
  A.moonblade = bladeArt(
{ handle: 5, len: 21, half: 1, guard: 3,
    fill: (i, dy) => (dy < 0 ? 'H' : dy === 0 ? 'C' : 'S'),
    extra: (g, mid, hd) => { put(g, hd - 1, mid - 3, 'y'); put(g, hd - 1, mid + 3, 'y'); put(g, hd - 2, mid - 3, 'y'); put(g, hd - 2, mid + 3, 'y'); put(g, 0, mid - 1, 'p'); put(g, 0, mid + 1, 'p'); },
    pal: { H: '#f1efff', C: '#b9b2ff', S: '#7d74c8', W: '#ffffff', y: '#e0b84a', b: '#2c2450', D: '#4b3f8f', p: '#f1efff' } });

  // ---------------- DAGGERS (held two at a time)
  A.fang_knives = bladeArt({ handle: 3, len: 10, half: 1, guard: 1, curve: i => (i > 6 ? -(i - 6) * 0.5 : 0),
    fill: (i, dy) => (dy > 0 ? (i % 2 ? 'S' : null) : dy < 0 ? 'H' : 'L'),
    pal: { H: '#fff8e6', L: '#e6dab8', S: '#b8a47c', W: '#ffffff', y: '#8a6a4a', b: '#5e3a22', D: '#8a5a34', p: '#e6dab8' } });
  A.venom_kris = bladeArt({ handle: 3, len: 11, half: 1, guard: 2, curve: i => Math.sin(i * 1.1) * 1.2,
    pal: { H: '#c9ff8a', L: '#86d84a', S: '#2f7a1f', W: '#e0ffc0', y: '#6a3f8a', b: '#2a1a3a', D: '#4a2a60', p: '#86d84a' } });
  A.thornfangs = bladeArt({ handle: 3, len: 13, half: i => (i < 4 ? 2 : i < 10 ? 1 : 0), guard: 2, curve: i => -Math.sin(i * 0.24) * 2.4,
    extra: (g, mid, hd) => { put(g, hd + 4, mid + 2, 'T'); put(g, hd + 7, mid + 1, 'T'); put(g, hd, mid, 'R'); },
    pal: { H: '#e8f0c8', L: '#a8b878', S: '#5a6a34', W: '#ffffff', T: '#e8f0c8', y: '#f0708c', R: '#ffdce4', b: '#3e2a1c', D: '#5a4030', p: '#f0708c' } });
  A.shadow_fangs = bladeArt({ handle: 3, len: 12, half: 1, guard: 2, curve: i => (i > 8 ? (i - 8) * 0.6 : 0),
    pal: { H: '#c08cff', L: '#3a2a55', S: '#241a38', W: '#f0dcff', y: '#5a2a99', b: '#140f1f', D: '#2a1f3d', p: '#c08cff' } });

  // ---------------- GREATSWORDS
  A.claymore = bladeArt({ handle: 7, len: 28, half: 2, guard: 4,
    fill: (i, dy) => (dy === 0 && i < 22 ? 'M' : dy < 0 ? 'H' : dy === 0 ? 'L' : 'S'),
    extra: (g, mid, hd) => { put(g, hd + 1, mid - 4, 'y'); put(g, hd + 1, mid + 4, 'y'); },
    pal: { H: '#f4f6ff', L: '#dfe2ee', M: '#9aa0b8', S: '#8a90a8', W: '#ffffff', y: '#b8bfd2', b: '#8a1630', D: '#5a0f20', p: '#b8bfd2' } });
  A.obsidian_cleaver = bladeArt({ handle: 6, len: 25, guard: 3, noTip: true, half: i => (i < 24 ? (i < 2 ? 3 : 4) : 3),
    fill: (i, dy, h) => (dy === -h ? 'E' : dy === h ? 'S' : (i * 3 + dy * 5 + 70) % 9 === 0 ? 'H' : 'L'),
    pal: { E: '#d9c8ff', H: '#6a5a8a', L: '#3a3052', S: '#2a2340', W: '#e8dcff', y: '#8a7a9a', b: '#3a2a20', D: '#5a4632', p: '#8a7a9a' } });
  A.dragonfang = bladeArt({ handle: 7, len: 30, guard: 4,
    half: i => (i < 20 ? 3 : Math.max(0, Math.round((29 - i) * 0.33))),
    fill: (i, dy, h) => (dy === -h && i % 3 === 0 && h > 1 ? null : dy === h ? 'S' : dy < 0 ? 'H' : dy === 0 ? 'Y' : 'L'),
    extra: (g, mid, hd) => { for (const s of [-1, 1]) { put(g, hd - 1, mid + s * 4, 'y'); put(g, hd - 2, mid + s * 4, 'y'); put(g, hd - 2, mid + s * 3, 'y'); } put(g, hd, mid, 'R'); },
    pal: { H: '#ffb36b', Y: '#ffe9a8', L: '#f07a2a', S: '#a3301d', W: '#fff3c4', y: '#e0b84a', b: '#5a1010', D: '#8a1630', p: '#e0b84a', R: '#e8435f' } });

  // ---------------- HAMMERS
  const woodGrip = (x, t) => (x < 2 ? 'G' : (x >= 4 && x <= 10) ? ((x + t) % 2 ? 'D' : 'B') : t ? 'D' : 'b');
  A.iron_maul = hafted({ shaft: 20, grip: woodGrip, cy: 6, head: [
    '..MMMMMMMM....',
    '.MHHHHHHHHM...',
    'MHHBHHHHBHHM..',
    'MLLBLLLLBLLM..',
    'MLLBLLLLBLLM..',
    'MLLBLLLLBLLMK.',
    'MLLBLLrLBLLMKK',
    'MLLBLrLLBLLMKK',
    'MLLBLLLLBLLMK.',
    'MLLBLLLLBLLM..',
    'MSSBSSSSBSSM..',
    'MSSBSSSSBSSM..',
    '.MSSSSSSSSM...',
    '..MMMMMMMM....',
  ], pal: { M: '#3d4150', H: '#9aa0b8', L: '#6b7288', S: '#4b5163', B: '#2b2e38', r: '#c9cede', K: '#c9cede', G: '#6b7288', b: '#3a2a20', D: '#3a2a20' } });
  A.geode_crusher = hafted({ shaft: 21, grip: (x, t) => (x < 2 ? 's' : x % 5 === 2 ? 's' : t ? 'D' : 'b'), cy: 7, head: [
    '....C.....P....',
    '...CW....PW....',
    '..sSCssssPSs...',
    '.sSSSSSSSSSSs..',
    'sSSSSHSSSSSSSs.',
    'sSHSSSSSSCSSSs.',
    'sSSSSSSSCWCSSsC',
    'sSSSdSSSSCSSSCW',
    'sSSSSSSSSSSSSsC',
    'sSSPSSSdSSSSSs.',
    'sSPWPSSSSSHSSs.',
    '.sSPSSSSSSSSs..',
    '..sssSSSSssC...',
    '.....ssss..CW..',
  ], pal: { S: '#8f89a3', s: '#5e5872', H: '#d6d1e2', d: '#3d3750', C: '#45c3ee', W: '#ffffff', P: '#b77bff', b: '#6b4226', D: '#4a2e1a' } });
  A.puffcap_maul = hafted({ shaft: 20, grip: (x, t) => (x < 2 ? 'G' : x % 4 === 1 ? 'n' : t ? 'n' : 'b'), cy: 7, head: [
    '...gCCCC....',
    '..gCCCCCC...',
    '..gCWWCCCC..',
    '.ggCWWCCCC..',
    'SSgCCCCCCCC.',
    'SsgCCCCCWCC.',
    'SSgCCCCCCCC.',
    'SsgCCWCCCCC.',
    'SSgCWWWCCCC.',
    'SsgCCWCCCCC.',
    '.ggCCCCCCC..',
    '..gCCCCWCc..',
    '..gCCCCCc...',
    '...gcccc....',
  ], pal: { C: '#a878e0', c: '#6a3fa8', g: '#4a2a78', W: '#f0e0ff', S: '#e6dfc8', s: '#a39d88', G: '#8ac068', b: '#6a4c34', n: '#4a3222' } });
  A.thunder_hammer = hafted({ shaft: 22, grip: (x, t) => (x < 2 ? 'G' : x % 3 === 0 ? 'G' : t ? 'N' : 'n'), cy: 6, head: [
    'GGG.......GGG',
    'GHHHHHHHHHHHG',
    'GHLLLLLLLLLHG',
    'GHLLLLLYLLLHG',
    'GHLLLLYYLLLHG',
    'GHLLLYYLLLLHG',
    'GHLLYYYYYLLHG',
    'GHLLLLYYLLLHG',
    'GHLLLYYLLLLHG',
    'GHLLLYLLLLLHG',
    'GHLLYLLLLLLHG',
    'GHLLLLLLLLLHG',
    'GHSSSSSSSSSHG',
    'GGG.......GGG',
  ], pal: { G: '#e0b84a', H: '#eef1f8', L: '#9aa2b8', S: '#6b7288', Y: '#f2d43a', n: '#2a2540', N: '#3a3260' } });

  // ---------------- SPEARS
  A.war_pike = hafted({ shaft: 34, px: 10, grip: x => (x === 0 ? 'M' : x % 7 === 3 ? 'D' : 'b'), cy: 2, head: [
    '.............',
    'G....HHHH....',
    'GLLLLLLLLLLLW',
    'G....SSSS....',
    'RR...........',
    'R.R..........',
  ], pal: { G: '#c9a24a', H: '#f4f6ff', L: '#dfe2ee', S: '#9aa0b8', R: '#d8463c', W: '#ffffff' } });
  A.trident = hafted({ shaft: 26, px: 9, grip: x => (x === 0 ? 'G' : x % 6 === 3 ? 'G' : 'T'), cy: 3, head: [
    '.GLLLLLLW..',
    '.G.....S...',
    '.G.........',
    'GGLLLLLLLLW',
    '.G.........',
    '.G.....S...',
    '.GLLLLLLW..',
  ], pal: { G: '#3fa7a0', L: '#c4f5ff', W: '#ffffff', S: '#45c3ee', T: '#1d4f5a' } });
  A.halberd = hafted({ shaft: 28, px: 9, grip: x => (x === 0 ? 'M' : x % 7 === 3 ? 'G' : 'b'), cy: 4, head: [
    '.HHHHH......',
    'HLLLLLH.....',
    '.LLLLLL.....',
    '..LLLL......',
    'GGLLLLLLLLLW',
    'G.SS........',
    '...SS.......',
  ], pal: { H: '#f4f6ff', L: '#b8bfd2', S: '#7d859c', G: '#c9a24a', b: '#3e2614', W: '#ffffff' } });
  A.antler_lance = hafted({ shaft: 27, px: 9, grip: x => (x === 0 ? 'A' : x > 7 && x < 12 ? (x % 2 ? 'G' : 'g') : x % 6 === 5 ? 'n' : 'b'), cy: 5, head: [
    'A..A.........',
    '.A.A.........',
    '.AA..........',
    '..AA.HH......',
    'gGAAHLLHHH...',
    'GgALLLLLLLLLW',
    'gGAASSSSSS...',
    '..AA.SS......',
    '.AA..........',
    '.A.A.........',
    'A..A.........',
  ], pal: { A: '#f0e2c0', H: '#eafff0', L: '#a8d0b8', S: '#4a7a62', G: '#5fa04a', g: '#3a6a30', b: '#6a4c34', n: '#4a3222', W: '#ffffff' } });
  A.dragon_lance = hafted({ shaft: 28, px: 9, grip: x => (x === 0 ? 'Y' : x % 4 === 0 ? 'Y' : 'R'), cy: 3, head: [
    '.Y..........',
    'YRY...OO....',
    '.R.OOOFFO...',
    'GGOFFFFFFFFYW',
    '.R.OOOFFO...',
    'YRY...OO....',
    '.Y..........',
  ], pal: { Y: '#e0b84a', R: '#8a1630', O: '#f07a2a', F: '#ffd98a', W: '#fff3c4', G: '#e0b84a' } });

  // ---------------- GAUNTLETS (one per hand)
  A.iron_knuckles = { rows: outlineGrid([
    '.bHHHH..',
    'bbLLLLHK',
    'bbLrLrL.',
    'bbMMMMSK',
    'bbMMMMS.',
    '.bSSSS..',
  ]), px: 4, py: 4, pal: { b: '#3a2a20', H: '#8a90a8', L: '#6b7288', M: '#4b5163', S: '#3d4150', r: '#c9cede', K: '#eef1f8' } };
  A.magma_fists = { rows: outlineGrid([
    '.bRRRRR.',
    'bbRROYRR',
    'bbRORRRO',
    'bbRROORR',
    'bbRRRORR',
    '.bRRRRR.',
  ]), px: 4, py: 4, pal: { b: '#1e1414', R: '#3d2a2a', O: '#f07a2a', Y: '#ffd98a' } };
  A.storm_fists = { rows: outlineGrid([
    '.bGGGGG.',
    'bbHHYHHG',
    'bbHHHYHW',
    'bbGGYGGG',
    'bbGYGGGG',
    '.bGGGGG.',
  ]), px: 4, py: 4, pal: { b: '#2a2540', G: '#c9a24a', H: '#ffe9a8', Y: '#f2d43a', W: '#ffffff' } };

  // ---------------- GLAIVES (spinning discs)
  A.chakram = disc(17, (r, a, dx, dy) => (r <= 3.2 ? null : r <= 4.4 ? 'S' : r <= 6.4 ? (a > 1.1 && a < 1.9 ? 'R' : dx + dy < 0 ? 'H' : 'L') : r <= 7.6 ? 'W' : null),
    { S: '#6b7288', H: '#eef1f8', L: '#b8bfd2', W: '#ffffff', R: '#d8463c' });
  A.gale_disc = disc(17, (r, a) => {
    if (r <= 1.8) return 'W';
    if (r <= 3.3) return 'T';
    if (r > 8.2) return null;
    const f = ((a / TAU) * 3 + r * 0.09 + 10) % 1;
    return f < 0.38 ? (f < 0.1 ? 'W' : f < 0.25 ? 'L' : 'M') : null;
  }, { W: '#eafffa', L: '#86e3d2', M: '#2f7a73', T: '#1d4f4a' });
  A.eclipse_disc = disc(19, (r, a) => {
    if (r <= 1.5) return 'W';
    if (r <= 5.4) return r <= 2.6 ? 'C' : 'K';
    if (r <= 6.6) return 'C';
    if (r > 9.2) return null;
    const f = ((a / TAU) * 4 + r * 0.06 + 10) % 1;
    return f < 0.22 ? (f < 0.07 ? 'W' : 'H') : null;
  }, { W: '#ffffff', C: '#b9b2ff', K: '#241f31', H: '#d6d0ff' });

  // ---------------- BOWS
  A.longbow = bowArt({ h: 16, bend: 7, thick: k => (k < 0.7 ? 2 : 1),
    f: (dy, k, i) => (k <= 0.13 ? 'g' : k >= 0.94 ? 'y' : i ? 'D' : 'B'),
    pal: { B: '#6b4226', D: '#3e2614', g: '#3f8a4a', y: '#e0b84a' } });
  A.frost_bow = bowArt({ h: 14, bend: 6, thick: k => (k < 0.8 ? 2 : 1),
    f: (dy, k, i) => (k <= 0.1 ? 'D' : i ? 'S' : 'L'),
    extra: (g, h) => { for (const dy of [-11, -6, 6, 11]) { const x = Math.round(6 - 6 * (dy / h) ** 2); put(g, x + 1, h + dy, 'W'); put(g, x + 2, h + dy, 'L'); } put(g, 0, 0, 'W'); put(g, 0, 2 * h, 'W'); },
    string: '#c4f5ff', pal: { L: '#c4f5ff', S: '#45c3ee', D: '#1d6fa3', W: '#ffffff' } });
  A.briar_bow = bowArt({ h: 15, bend: 7, thick: k => (k < 0.75 ? 2 : 1),
    f: (dy, k, i) => (k <= 0.1 ? 'R' : i ? 'D' : (dy + 40) % 5 === 0 ? 'G' : 'B'),
    extra: (g, h) => { for (const dy of [-12, -8, -4, 5, 9, 13]) { const x = Math.round(7 - 7 * (dy / h) ** 2); put(g, x + 1, h + dy, 'T'); if (dy % 4 === 0) put(g, x + 2, h + dy - 1, 'T'); } put(g, 8, h, 'P'); put(g, 1, 1, 'P'); put(g, 1, 2 * h - 1, 'P'); },
    string: '#c4ff8a', pal: { B: '#7a5a3c', D: '#4a3222', G: '#8ac068', R: '#f0708c', P: '#ffdce4', T: '#e8f0c8', W: '#ffffff' } });
  A.moonbow = bowArt({ h: 14, bend: 6, thick: k => Math.max(1, Math.round(3 * (1 - k ** 1.5))),
    f: (dy, k, i, t) => (k <= 0.08 ? 'p' : i === 0 ? 'H' : i === t - 1 ? 'S' : 'C'),
    extra: (g, h) => { put(g, 7, h - 1, 'W'); put(g, 7, h + 1, 'W'); },
    string: '#d6d0ff', pal: { H: '#f1efff', C: '#b9b2ff', S: '#7d74c8', p: '#e0b84a', W: '#ffffff' } });

  // ---------------- CROSSBOWS
  A.arbalest = crossbowArt({ len: 24, h: 8, prodX: 17,
    pal: { B: '#6b4226', D: '#3e2614', R: '#8a5a34', M: '#6b7288', H: '#b8bfd2', T: '#efe6d2', L: '#9aa0b8', W: '#ffffff' } });
  A.storm_repeater = crossbowArt({ len: 24, h: 8, prodX: 17,
    extra: (g, mid) => { for (let y = mid - 5; y <= mid - 2; y++) for (let x = 8; x <= 13; x++) put(g, x, y, (x === 8 || x === 13 || y === mid - 5) ? 'G' : (x + y) % 3 ? 'Y' : 'W'); },
    pal: { B: '#2a2540', D: '#3a3260', R: '#4b3f8f', M: '#c9a24a', H: '#ffe9a8', T: '#f2d43a', L: '#fffbc2', W: '#ffffff', G: '#a3861d', Y: '#f2d43a' } });

  // ---------------- SCYTHES
  A.bone_reaper = scytheArt({ mid: 2, H: 14, shaftCh: x => (x === 0 ? 'K' : x % 5 === 2 ? 'k' : 'K'),
    blade: (k, th) => (k === th - 1 ? 'W' : k === 0 ? 'S' : 'L'),
    extra: (g, mid, sh) => stamp(g, ['KKK', 'oKo', '.K.'], sh - 1, mid - 1),
    pal: { K: '#e6dab8', k: '#b8a47c', S: '#b8a888', L: '#e6dab8', W: '#fff8e6' } });
  A.shadow_scythe = scytheArt({ mid: 1, H: 15, steps: 18, drop: 10, thick: 4, shaftCh: x => (x === 0 ? 'G' : x % 6 === 3 ? 'n' : 'N'),
    blade: (k, th) => (k === th - 1 ? 'W' : k === 0 ? 'S' : 'L'),
    extra: (g, mid, sh) => { put(g, sh, mid, 'G'); put(g, sh, mid + 1, 'G'); put(g, sh + 1, mid, 'G'); },
    pal: { N: '#2a1f3d', n: '#5a2a99', G: '#a35cf0', S: '#241a38', L: '#4a2a70', W: '#c08cff' } });
  // Venom sickles: a short handle and a hooked blade (held one per hand)
  {
    const g = grid(11, 20), mid = 8;
    for (let x = 0; x < 6; x++) put(g, x, mid, x === 0 ? 'G' : x % 2 ? 'b' : 'D');
    for (let s = 0; s <= 24; s++) { // the blade sweeps up from the handle and hooks forward and down
      const u = s / 24, ang = Math.PI + u * Math.PI * 1.25, x = Math.round(12.5 + Math.cos(ang) * 6.5), y = Math.round(mid - 1 + Math.sin(ang) * 6.5);
      put(g, x, y, u > 0.88 ? 'W' : 'L'); if (u > 0.15 && u < 0.8) put(g, x - Math.round(Math.cos(ang)), y - Math.round(Math.sin(ang)), 'S');
    }
    put(g, 6, mid - 1, 'L');
    A.twin_sickles = done(g, 2, mid + 1, { G: '#86d84a', b: '#2a1a3a', D: '#4a2a60', L: '#86d84a', S: '#2f7a1f', W: '#e0ffc0' });
  }
  // Soul Harvester: a blade on BOTH ends of the shaft, held in the middle
  {
    const shaft = 30, mid = 10, g = grid(21, shaft + 4);
    for (let x = 0; x < shaft; x++) put(g, x + 2, mid, x % 6 === 3 ? 'C' : 'N');
    for (let s = 0; s <= 14; s++) {
      const u = s / 14, th = Math.max(1, Math.round(3 * (1 - u) + 0.4)), dy = Math.round(8 * (1 - (1 - u) * (1 - u)));
      for (let k = 0; k < th; k++) {
        const ch = k === th - 1 ? 'W' : k === 0 ? 'S' : 'L';
        put(g, shaft + 2 - Math.round(s * 1.05), mid + 1 + dy + k, ch); // top end: hangs down and back
        put(g, 1 + Math.round(s * 1.05), mid - 1 - dy - k, ch);         // bottom end: rises up and forward
      }
    }
    A.soul_harvester = done(g, 2 + shaft / 2, mid + 1, { N: '#2a3540', C: '#86e3d2', S: '#2f7a73', L: '#86e3d2', W: '#eafffa' });
  }

  // ---------------- FLAILS
  const starBall = ballGrid(13, (d, dx, dy) => {
    if (d <= 3.6) return dx + dy < -2 ? 'H' : dx + dy > 2 ? 'S' : 'M';
    const ax = Math.abs(dx), ay = Math.abs(dy);
    if ((ax < 0.5 || ay < 0.5 || Math.abs(ax - ay) < 0.5) && d <= 6.4) return d > 5 ? 'W' : 'L';
    return null;
  });
  A.morning_star = flailArt({ ball: starBall, grip: x => (x === 0 || x === 7 ? 'G' : x % 2 ? 'D' : 'b'),
    pal: { H: '#9aa0b8', M: '#6b7288', S: '#4b5163', L: '#c9cede', W: '#ffffff', G: '#6b7288', b: '#3a2a20', D: '#5e3a22' } });
  A.morning_starBall = ballSprite(starBall, A.morning_star.pal);
  const venomBall = ballGrid(11, (d, dx, dy) => {
    if (d <= 3.4) return (dx * 7 + dy * 3 + 20) % 5 === 0 ? 'd' : dx + dy < -2 ? 'H' : 'M';
    if (d <= 4.6 && (Math.abs(dx) < 0.5 || Math.abs(dy) < 0.5)) return 'W';
    if (d <= 4.4 && dy > 2 && Math.abs(dx) < 1.2) return 'M'; // drip
    return null;
  });
  A.venom_flail = flailArt({ ball: venomBall, grip: x => (x === 0 || x === 7 ? 'G' : x % 2 ? 'D' : 'b'), chainCh: x => (x % 2 ? 'P' : 'p'),
    pal: { H: '#c9ff8a', M: '#86d84a', d: '#2f7a1f', W: '#e0ffc0', G: '#86d84a', b: '#2a1a3a', D: '#4a2a60', P: '#6a3f8a', p: '#a35cf0' } });
  A.venom_flailBall = ballSprite(venomBall, A.venom_flail.pal);
  const cometBall = ballGrid(13, (d, dx, dy) => {
    if (d <= 1.6) return 'W';
    if (d <= 2.8) return 'Y';
    if (d <= 4) return 'O';
    if (d <= 4.8) return dx < 0 ? 'R' : null;
    if (dx < -2 && Math.abs(dy) < 6 - Math.abs(dx) * 0.5 && d <= 6.4 && (Math.round(dy) % 2 === 0)) return d > 5.5 ? 'R' : 'O'; // flame tails
    return null;
  });
  A.comet_flail = flailArt({ ball: cometBall, grip: x => (x === 0 || x === 7 ? 'G' : x % 2 ? 'D' : 'b'), chainCh: x => (x % 2 ? 'G' : 'g'),
    pal: { W: '#ffffff', Y: '#ffe9a8', O: '#f07a2a', R: '#a3301d', G: '#e0b84a', g: '#ffd98a', b: '#5a1010', D: '#8a1630' } });
  A.comet_flailBall = ballSprite(cometBall, A.comet_flail.pal);

  return A;
}

// ---------------- SHIELDS: small (carried) and big (raised) versions of each shield's shape.
// style: 'kite' (base shape), 'tower' (tall rectangle), 'round'. Letters: y rim, r face, R face highlight,
// C/W emblem, plus a per-shield pattern letter.
export function shieldArt(key, W, H) {
  const g = grid(H, W), cx = (W - 1) / 2, cy = (H - 1) / 2;
  const inside = {
    tower_shield: (x, y) => x >= 0 && y >= 0 && x < W && y < H && !(y === 0 && (x === 0 || x === W - 1)) && !(y === H - 1 && (x === 0 || x === W - 1)),
    storm_aegis: (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return false; const t = y / (H - 1), hw = t < 0.45 ? W / 2 : (W / 2) * (1 - (t - 0.45) / 0.55); return Math.abs(x - cx) <= hw - 0.4; },
    sun_aegis: (x, y) => ((x - cx) / (W / 2)) ** 2 + ((y - cy) / (H / 2)) ** 2 <= 1,
  }[key];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!inside(x, y)) continue;
    const edge = !inside(x + 1, y) || !inside(x - 1, y) || !inside(x, y + 1) || !inside(x, y - 1);
    let ch = edge ? 'y' : x < cx - W / 4 ? 'R' : 'r';
    if (!edge && key === 'tower_shield') {
      if (Math.abs(x - cx) < 0.6 || Math.abs(y - Math.round(H * 0.35)) < 0.6) ch = 'B'; // iron cross bands
      if ((x === 1 || x === W - 2) && y % 3 === 1) ch = 'W';                              // rivets
    }
    if (!edge && key === 'storm_aegis') { // a gold lightning bolt down the middle
      const zig = Math.round(cx + Math.sin(y * 0.9) * W * 0.12 + (y < H * 0.5 ? 1 : -1));
      if (Math.abs(x - zig) < 0.6 || (y > H * 0.25 && y < H * 0.7 && Math.abs(x - zig - 1) < 0.6)) ch = 'C';
    }
    if (!edge && key === 'sun_aegis') { // sun: white-hot center, red face, rays
      const d = Math.hypot(x - cx, y - cy), a = Math.atan2(y - cy, x - cx), R = Math.min(W, H) / 2;
      if (d < R * 0.22) ch = 'W'; else if (d < R * 0.4) ch = 'C';
      else if (((a / TAU) * 8 + 10) % 1 < 0.3) ch = 'B';
    }
    g[y][x] = ch;
  }
  return outlineGrid(g.map(r => r.join('')));
}
export const SHIELD_PAL = {
  tower_shield: { y: '#8a90a8', r: '#4b5d7e', R: '#6b7fa8', B: '#3d4150', W: '#dfe2ee' },
  storm_aegis:  { y: '#e0b84a', r: '#232a52', R: '#343e72', C: '#f2d43a' },
  sun_aegis:    { y: '#e0b84a', r: '#a3301d', R: '#c8462a', B: '#f07a2a', C: '#ffd98a', W: '#fff3c4' },
};
export const SHIELD_SIZE = { tower_shield: [[11, 16], [17, 24]], storm_aegis: [[11, 14], [17, 21]], sun_aegis: [[13, 13], [19, 19]] };
