// How the Geode Hollows looks: its colors (THEME_HOLLOWS, used by room.js paintLevel), crystal growths painted
// into the walls and floor, and crystal versions of the room props (pillars become crystal clusters, tombs become
// split geodes, candles become glowing crystal sprouts, wall torches become crystal sconces).
import { G, TAU } from './state.js';
import { OUT } from './sprites.js';

// crystal colors: L light, M mid, D dark, W shine
export const GEM = {
  aqua:     { L: '#c4f5ff', M: '#5fd3ee', D: '#2a6fa8', W: '#ffffff', glow: '#7fe8ff' },
  amethyst: { L: '#e8ccff', M: '#a86ae8', D: '#5a2c9a', W: '#ffffff', glow: '#b77bff' },
  rose:     { L: '#ffd6ec', M: '#f07ab8', D: '#93306a', W: '#ffffff', glow: '#ff9ad0' },
};
const ROCK = { top: '#4a4262', side: '#352f4a', dark: '#241f34', hi: '#5e5680' };

export const THEME_HOLLOWS = {
  crystal: true, tex: 'hollows',
  floor: ['#221e32', '#252036', '#201c2f', '#272239'], grout: '#16121f', hi: '#2f2944', speck: ['#1b1727', '#3a3354', '#2c2f4a'],
  hallFloor: ['#1f1b2c', '#221d30', '#1d192a'],
  brick: ['#3a3152', '#352d4c', '#3f3659', '#30294a'], brickHi: '#4f4572', brickDk: '#241e36', mortar: '#1b1527',
  cap: '#110e1b', capEdge: '#2c2444', voidC: '#07060d',
  moss: ['#1f4050', '#2a5f70', '#3f8fa0'], water: ['#16364a', '#1b465e', '#226078'], waterHi: '#7fe8ff', waterEdge: '#0f2a3a',
  deep: { a: '#10273a', b: '#132d42', dark: '#0b1c2a', rim: '#3f9fc0', foam: '#bff4ff' },
  torch: '#7fe8ff', candle: '#b77bff',
  // how room.js paints this dungeon: floor/wall tiles, extras, props, wall lights, and its own crates, urns and kegs
  kit: { tile: (...a) => paintCaveTile(...a), extras: (...a) => paintHollows(...a), things: null, sconce: (...a) => drawSconce(...a), crate: 'crateC', urn: 'urnC', keg: 'gkeg', pillarGlow: '#7fe8ff' },
};

// A pointed crystal (a prism seen from the side), standing on (x, y). w = width, h = height, lean = pixels the tip
// leans sideways. Drawn row by row so it stays crisp.
export function prism(ctx, x, y, w, h, P, lean = 0) {
  const tipH = Math.max(2, Math.round(h * 0.32)), rows = [];
  for (let j = 0; j < h; j++) {
    const ww = j < tipH ? Math.max(1, Math.round(w * (j + 1) / tipH)) : w;
    const sh = Math.round(lean * (1 - j / h)), x0 = Math.round(x - ww / 2 + sh);
    rows.push([x0, y - h + j, ww]);
  }
  ctx.fillStyle = OUT;
  for (const [x0, yy, ww] of rows) ctx.fillRect(x0 - 1, yy, ww + 2, 1);
  ctx.fillRect(rows[0][0], rows[0][1] - 1, rows[0][2], 1);
  for (const [x0, yy, ww] of rows) {
    const a = Math.max(1, Math.floor(ww / 3)), b = Math.max(0, ww - 2 * a);
    ctx.fillStyle = P.L; ctx.fillRect(x0, yy, a, 1);
    ctx.fillStyle = P.M; ctx.fillRect(x0 + a, yy, b, 1);
    ctx.fillStyle = P.D; ctx.fillRect(x0 + a + b, yy, ww - a - b, 1);
  }
  ctx.fillStyle = P.W; // a glint down the light face
  for (let j = Math.round(h * 0.15); j < h * 0.6; j++) { const [x0, yy] = rows[j]; ctx.fillRect(x0 + 1, yy, 1, 1); }
}
// A low lump of dark rock under a crystal cluster
function rock(ctx, x, y, w, h) {
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(x, y - h / 2, w / 2 + 1, h / 2 + 1, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = ROCK.side; ctx.beginPath(); ctx.ellipse(x, y - h / 2, w / 2, h / 2, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = ROCK.top; ctx.beginPath(); ctx.ellipse(x, y - h / 2 - 1, w / 2 - 1, h / 2 - 1, 0, Math.PI, TAU); ctx.fill();
  ctx.fillStyle = ROCK.hi; ctx.fillRect(Math.round(x - w / 4), Math.round(y - h + 1), Math.round(w / 3), 1);
}
const gemOf = seed => (seed < 0.6 ? GEM.aqua : seed < 0.9 ? GEM.amethyst : GEM.rose);
const glow = (ctx, x, y, r, col, a = 0.18) => { ctx.globalAlpha = a * (0.8 + 0.2 * Math.sin(G.t * 2.5 + x)); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; };

// Crystal versions of the room props (drawThing in room.js calls these in the Hollows)
export const HOLLOW_THINGS = {
  pillar(ctx, t, x, y) { // a crystal cluster on a rock
    const P = gemOf(t.seed);
    glow(ctx, x, y - 18, 16, P.glow, 0.12);
    rock(ctx, x, y + 1, 18, 8);
    prism(ctx, x - 5, y - 2, 5, 16, P, -3);
    prism(ctx, x + 5, y - 2, 5, 13, P, 3);
    prism(ctx, x, y - 3, 7, 32, P, 0);
  },
  bigpillar(ctx, t, x, y) { // a huge crystal spire
    const P = gemOf(t.seed), Q = t.seed < 0.6 ? GEM.amethyst : GEM.aqua;
    glow(ctx, x, y - 24, 26, P.glow, 0.14);
    rock(ctx, x, y + 1, 32, 10);
    prism(ctx, x - 11, y - 3, 7, 20, Q, -5);
    prism(ctx, x + 11, y - 3, 7, 24, P, 5);
    prism(ctx, x - 5, y - 4, 9, 30, P, -2);
    prism(ctx, x + 4, y - 4, 11, 44, P, 1);
    prism(ctx, x + 13, y - 2, 5, 10, Q, 4);
  },
  tomb(ctx, t, x, y) { // a geode split open, crystals glittering inside
    const P = gemOf(t.seed);
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(x, y - 7, 16, 8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = ROCK.side; ctx.beginPath(); ctx.ellipse(x, y - 7, 15, 7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = ROCK.top; ctx.beginPath(); ctx.ellipse(x, y - 8, 14, 5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1b1626'; ctx.beginPath(); ctx.ellipse(x, y - 9, 11, 3.5, 0, 0, TAU); ctx.fill(); // the hollow
    for (let i = -8; i <= 8; i += 3) prism(ctx, x + i, y - 7 + Math.abs(i) * 0.2, 3, 5 + ((i * 7 + Math.round(t.seed * 10)) % 4), P);
    ctx.fillStyle = ROCK.hi; ctx.fillRect(x - 10, y - 12, 6, 1);
  },
  statue(ctx, t, x, y) { // a dark obelisk with a glowing gem set into it
    ctx.fillStyle = OUT; ctx.fillRect(x - 8, y - 6, 16, 7); ctx.fillRect(x - 6, y - 32, 12, 27); ctx.fillRect(x - 4, y - 35, 8, 3);
    ctx.fillStyle = ROCK.side; ctx.fillRect(x - 7, y - 5, 14, 5); ctx.fillStyle = ROCK.hi; ctx.fillRect(x - 7, y - 5, 14, 1);
    ctx.fillStyle = '#2c2640'; ctx.fillRect(x - 5, y - 31, 10, 26); ctx.fillRect(x - 3, y - 34, 6, 3);
    ctx.fillStyle = ROCK.top; ctx.fillRect(x - 5, y - 31, 3, 26);
    const P = GEM.aqua, p = 0.5 + 0.5 * Math.sin(G.t * 2 + t.seed * 6);
    ctx.fillStyle = OUT; ctx.fillRect(x - 3, y - 25, 6, 8);
    ctx.fillStyle = P.D; ctx.fillRect(x - 2, y - 24, 4, 6); ctx.fillStyle = P.M; ctx.fillRect(x - 2, y - 24, 3, 5); ctx.fillStyle = P.L; ctx.fillRect(x - 2, y - 24, 1, 3);
    glow(ctx, x, y - 21, 7, P.glow, 0.25 * p);
  },
  candle(ctx, t, x, y) { // a little sprout of glowing crystals
    const P = t.seed < 0.5 ? GEM.amethyst : GEM.aqua;
    glow(ctx, x, y - 5, 9, P.glow, 0.25);
    prism(ctx, x - 3, y, 3, 6, P, -2); prism(ctx, x + 3, y, 3, 5, P, 2); prism(ctx, x, y, 3, 9, P);
  },
};

THEME_HOLLOWS.kit.things = HOLLOW_THINGS;

// A wall sconce: an iron bracket holding a glowing crystal (the Hollows' torches)
export function drawSconce(ctx, t) {
  const P = (Math.round(t.x / 16) % 3) ? GEM.aqua : GEM.amethyst, p = 0.6 + 0.4 * Math.sin(G.t * 3 + t.x);
  ctx.fillStyle = '#2a2233'; ctx.fillRect(t.x - 2, t.y, 5, 2); ctx.fillRect(t.x - 1, t.y + 2, 3, 5);
  prism(ctx, t.x, t.y, 5, 9, P);
  ctx.globalAlpha = 0.3 * p; ctx.fillStyle = P.glow; ctx.beginPath(); ctx.arc(t.x, t.y - 4, 6, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  if (Math.random() < 0.03) G.particles.push({ x: t.x, y: t.y + 22, z: 22 + Math.random() * 6, vx: 0, vy: 0, vz: 6, grav: 0, life: 0.8, max: 0.8, color: P.L, size: 1 });
}

// Extra painting on the static floor/wall canvas (room.js paintLevel, after everything else)
export function paintHollows(x, L, r, isFloor, TILE) {
  const px = (X, Y, col) => { x.fillStyle = col; x.fillRect(X, Y, 1, 1); };
  for (let ty = 0; ty < L.rows; ty++) for (let tx = 0; tx < L.cols; tx++) {
    const X = tx * TILE, Y = ty * TILE;
    if (isFloor(tx, ty)) {
      if (r() < 0.05) { // a thin glowing vein in the floor
        let cx = X + 2 + Math.floor(r() * 12), cy = Y + 2 + Math.floor(r() * 12); const col = r() < 0.7 ? '#2f7f9a' : '#6a3fa0';
        for (let i = 0; i < 7; i++) { px(cx, cy, col); if (i === 3) px(cx, cy, '#7fe8ff'); cx = Math.min(X + 15, Math.max(X, cx + (r() < 0.5 ? 1 : -1))); cy = Math.min(Y + 15, Math.max(Y, cy + (r() < 0.6 ? 1 : 0))); }
      }
      if (r() < 0.035) { // a loose crystal shard on the floor
        const P = gemOf(r()), sx = X + 3 + Math.floor(r() * 10), sy = Y + 4 + Math.floor(r() * 9);
        px(sx, sy - 2, P.L); px(sx, sy - 1, P.M); px(sx + 1, sy - 1, P.D); px(sx, sy, P.M); px(sx + 1, sy, P.D);
      }
    } else if (isFloor(tx, ty + 1) && r() < 0.22) { // crystals growing out of the foot of a wall
      const P = gemOf(r()), n = 1 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) prism(x, X + 3 + Math.floor(r() * 10), Y + 16, 3 + Math.floor(r() * 2) * 2, 5 + Math.floor(r() * 7), P, Math.floor(r() * 5) - 2);
    }
  }
  // crystal clusters in the corners of rooms
  for (const m of L.rooms) for (const [cx, sx] of [[m.px0 + 6, 1], [m.px1 - 7, -1]]) if (r() < 0.7 && isFloor(Math.floor(cx / TILE), m.ty0 ?? m.py0 / TILE)) {
    const P = gemOf(r());
    prism(x, cx, m.py0 + 14, 5, 12, P, -2 * sx); prism(x, cx + 5 * sx, m.py0 + 12, 3, 7, P, 2 * sx);
  }
}

// ---------------- the cave rock itself: replaces the crypt's flagstones and bricks in the Hollows.
// Floors are uneven stone slabs (cells of a jittered grid, with cracks where two cells meet), hallways are smaller
// gravelly stones, wall faces are stacked rounded boulders (lit from above) with crystal seams running through them,
// and the tops of walls get a faint dark grain. Done with pixels after the tiles are laid, before shadows and water.
const hx = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const ROCKS = {
  floor: { cells: ['#231f33', '#27223a', '#1f1b2e', '#2a2440', '#242038'].map(hx), crack: hx('#130f1d'), bevel: hx('#332c4a'), speck: hx('#3a3354'), S: 13, sx: 1.2 },
  hall:  { cells: ['#1f1b2c', '#231e32', '#1c1829', '#262036'].map(hx), crack: hx('#120e1b'), bevel: hx('#2e2842'), speck: hx('#36304e'), S: 7, sx: 1.1 },
  face:  { cells: ['#3a3152', '#342c4b', '#40375c', '#2f2846', '#383058'].map(hx), crack: hx('#19131f'), bevel: hx('#564b7a'), shade: hx('#272038'), speck: hx('#4a4068'), S: 7, sx: 1.7 },
  cap:   { cells: ['#110e1b', '#130f1e', '#0f0c18'].map(hx), crack: hx('#0a0812'), bevel: hx('#171324'), speck: hx('#1c1729'), S: 9, sx: 1.4 },
};
function hash(i, j, s) { let h = (i * 374761393 + j * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// Each style is painted once into a 256x256 texture that repeats without a seam (the cell grid wraps around),
// then room.js stamps a 16x16 piece of it onto each tile.
const TEX = {}, TS = 256;
function caveTex(k) {
  if (TEX[k]) return TEX[k];
  const R = ROCKS[k], nx = Math.max(1, Math.round(TS / (R.S * R.sx))), ny = Math.max(1, Math.round(TS / R.S)), cw = TS / nx, ch = TS / ny;
  const cx = new Float32Array(nx * ny), cy = new Float32Array(nx * ny), ci = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const n = j * nx + i; cx[n] = (i + 0.15 + 0.7 * hash(i, j, 1)) * cw; cy[n] = (j + 0.15 + 0.7 * hash(i, j, 2)) * ch; ci[n] = Math.floor(hash(i, j, 3) * R.cells.length); }
  const c = document.createElement('canvas'); c.width = c.height = TS;
  const x = c.getContext('2d'), img = x.createImageData(TS, TS), d = img.data, sx = R.sx;
  for (let py = 0; py < TS; py++) for (let px = 0; px < TS; px++) {
    const gi = Math.floor(px / cw), gj = Math.floor(py / ch);
    let d1 = 1e9, d2 = 1e9, bn = 0, bcy = 0;
    for (let j = gj - 1; j <= gj + 1; j++) for (let i = gi - 1; i <= gi + 1; i++) {
      const wi = (i + nx) % nx, wj = (j + ny) % ny, n = wj * nx + wi;
      const ccx = cx[n] + (i - wi) * cw, ccy = cy[n] + (j - wj) * ch; // (a wrapped neighbor sits one texture over)
      const ex = (px - ccx) / sx, ey = py - ccy, dd = ex * ex + ey * ey;
      if (dd < d1) { d2 = d1; d1 = dd; bn = n; bcy = ccy; } else if (dd < d2) d2 = dd;
    }
    const edge = Math.sqrt(d2) - Math.sqrt(d1), above = py < bcy;
    let col = R.cells[ci[bn]];
    if (edge < 1.1) col = R.crack;
    else if (k === 'face') col = edge < 2.6 ? (above ? R.bevel : R.shade) : py - bcy > 2.2 ? R.shade : col; // round boulders, lit from above
    else if (edge < 2.1 && above) col = R.bevel;
    else if (((Math.imul(px, 73856093) ^ Math.imul(py, 19349663)) >>> 0) % 40 === 0) col = R.speck;
    const o = (py * TS + px) * 4; d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return (TEX[k] = c);
}
// Stamp the rock style `k` (floor, hall, face or cap) onto the 16x16 tile at (X, Y). Wall faces also get the odd
// crystal seam: a thin glowing vein with a few bright facets.
export function paintCaveTile(x, k, X, Y, r) {
  x.drawImage(caveTex(k), X % TS, Y % TS, 16, 16, X, Y, 16, 16);
  if (k !== 'face' || r() > 0.14) return;
  const P = r() < 0.6 ? GEM.aqua : GEM.amethyst, dir = r() < 0.5 ? -1 : 1;
  let vx = X + Math.floor(r() * 12), vy = Y + 2 + Math.floor(r() * 6);
  for (let i = 0; i < 9; i++) {
    x.fillStyle = i % 4 === 1 ? P.L : P.M; x.fillRect(vx, vy, 1, 1);
    if (i % 4 === 1) { x.fillStyle = P.D; x.fillRect(vx, vy + 1, 1, 1); }
    vx += r() < 0.7 ? dir : 0; vy += r() < 0.55 ? 1 : 0;
    if (vx < X || vx > X + 15 || vy > Y + 14) break;
  }
}
