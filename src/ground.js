// Makes a room feel like one place instead of things set down on a floor.
//   settle()      after a room is furnished: joins obstacles that stand near each other (broken walls in the crypt, crystal
//                 ridges in the Hollows, brambles in the Gloamwood) and gives lonely ones something beside them
//   paintGround() painted into the level once: worn paving, rock or soil around the foot of every obstacle, and the beds
//                 the crypt's spikes and flame vents are set in
//   drawLow()     the low walls, ridges and brambles themselves
import { picture } from './pictures.js';
import { G } from './state.js';
import { OUT } from './sprites.js';
import { T, tileAt } from './world.js';
import { hash, pic, texel, textured } from './decor.js';
import { item } from './fx_art.js';

const TILE = 16, DIR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// ---------------- joining things up
// the tiles each kind of obstacle stands on: [left, right, top, bottom]
const BOX = {
  pillar: t => [t.tx, t.tx, t.ty, t.ty], bigpillar: t => [t.tx, t.tx + 1, t.ty, t.ty + 1],
  tomb: t => { const x = Math.round(t.x / TILE), y = Math.floor(t.y / TILE); return [x - 1, x, y, y]; },
  statue: t => { const x = Math.floor(t.x / TILE), y = Math.floor(t.y / TILE); return [x, x, y, y]; },
};
export function settle(m, L, r, things, okTile, start) {
  const obs = things.filter(t => BOX[t.kind]).map(t => ({ t, k: t.kind, b: BOX[t.kind](t), n: 0 })); if (!obs.length) return;
  const W = m.w, H = m.h, id = (x, y) => (y - m.ty0) * W + x - m.tx0, inside = (x, y) => x >= m.tx0 && x <= m.tx1 && y >= m.ty0 && y <= m.ty1;
  const isFloor = (x, y) => tileAt(x, y) === T.FLOOR;
  const reach = () => { // how many tiles you can walk to
    const seen = new Uint8Array(W * H), q = [start]; let n = 1; seen[id(...start)] = 1;
    while (q.length) { const [x, y] = q.pop(); for (const [a, b] of DIR4) if (inside(x + a, y + b) && !seen[id(x + a, y + b)] && isFloor(x + a, y + b)) { seen[id(x + a, y + b)] = 1; n++; q.push([x + a, y + b]); } }
    return n;
  };
  let left = Math.round(W * H * 0.045) + 2, open = reach();
  // puts low obstacles on these tiles, unless it would close something off or leave a gap too tight to walk through
  const put = (run, v) => {
    if (!run.length || run.length > left || !run.every(([x, y]) => okTile(x, y))) return false;
    for (const [x, y] of run) L.tiles[y * L.cols + x] = T.OBST;
    const tight = run.some(([x, y]) => DIR4.some(([a, b]) => isFloor(x + a, y + b) && !isFloor(x + 2 * a, y + 2 * b))), now = tight ? 0 : reach();
    if (tight || now !== open - run.length) { for (const [x, y] of run) L.tiles[y * L.cols + x] = T.FLOOR; return false; }
    open = now; left -= run.length;
    for (const [x, y] of run) L.things.push({ kind: 'low', v, tx: x, ty: y, x: x * TILE + 8, y: (y + 1) * TILE - 2.2, seed: r() }); // (a hair behind the pillars it runs into)
    return true;
  };
  const span = (a, b) => { const o = []; for (let i = a; i <= b; i++) o.push(i); return o; };
  for (let i = 0; i < obs.length; i++) for (let j = 0; j < obs.length; j++) {
    const a = obs[i], b = obs[j], [ax0, ax1, ay0, ay1] = a.b, [bx0, bx1, by0, by1] = b.b; if (i === j) continue;
    const v = a.k === 'tomb' && b.k === 'tomb' ? 'grave' : 'wall', row = Math.min(ay1, by1), gx = bx0 - ax1 - 1;
    let run = null;
    if (row >= Math.max(ay0, by0) && gx >= 0 && gx <= 3) run = span(ax1 + 1, bx0 - 1).map(x => [x, row]);
    if (!run || a.n > 1 || b.n > 1 || (run.length && obs.some(o => o !== a && o !== b && o.k !== 'tomb' && run.some(([x, y]) => x >= o.b[0] - 1 && x <= o.b[1] + 1 && y >= o.b[2] - 2 && y <= o.b[3] + 1)))) continue; // (never behind or against a third one)
    if (!run.length) { a.n++; b.n++; continue; } // (already side by side)
    if (r() < 0.66 && put(run, v)) { a.n++; b.n++; if (v === 'wall') a.t.join = b.t.join = 1; }
  }
  for (const o of obs) if (!o.n && o.k !== 'statue' && r() < 0.5) { // on its own: a piece of wall trails off to one side
    const [x0, x1, , y1] = o.b, s = r() < 0.5 ? 1 : -1, v = o.k === 'tomb' ? 'grave' : 'wall', n = o.k === 'tomb' || r() < 0.5 ? 1 : 2;
    for (const [d, k] of [[s, n], [-s, n], [s, 1], [-s, 1]]) if (put(span(1, k).map(i => [d > 0 ? x1 + i : x0 - i, y1]), v)) { if (v === 'wall') o.t.join = 1; break; }
  }
}

// ---------------- the low obstacles
const stone = {}; // drawn once for every shape and look
const low = (x, y) => tileAt(x, y) === T.OBST;
function ruin(mask, look) { // a stretch of broken wall: open or joined on the left (1), right (2), top (4), bottom (8)
  const key = mask + ':' + look; if (stone[key]) return stone[key];
  const c = document.createElement('canvas'), H = 30, hs = (a, b) => hash(a + look * 31, b, 5); c.width = 16; c.height = H; const x = c.getContext('2d');
  const joinL = mask & 1, joinR = mask & 2, joinU = mask & 4, joinD = mask & 8, face = joinD ? 0 : 10, dot = (a, b, col) => { x.fillStyle = col; x.fillRect(a, b, 1, 1); };
  const tone = (X, Y, k) => { const [a, b, d] = texel('cryptW', X + look * 13, (Y + 3) & 31).match(/\d+/g).map(Number); const v = (a + b + d) / 3, q = n => Math.min(255, (n * 0.25 + v * 0.75) * k | 0); return `rgb(${q(a) * 0.98 | 0},${Math.min(255, q(b) * 1.1 | 0)},${q(d)})`; };
  const back = joinU ? 0 : 9; // where its top surface starts
  for (let X = 0; X < 16; X++) {
    const e = Math.min(joinL ? 9 : X, joinR ? 9 : 15 - X); if (e < 1) continue;
    const step = Math.floor(hs(Math.floor(X / 4), 1) * 3), crumble = step + (e < 4 ? (4 - e) * 1.6 | 0 : 0), top = joinU ? 0 : back - 7 + crumble, lip = H - 1 - face - 7 + (joinU || joinD ? 0 : crumble);
    for (let Y = top; Y < H; Y++) {
      const up = Y < (joinD ? H : lip); let col;
      if (Y === top && !joinU) col = OUT;
      else if ((!joinL && X === 1) || (!joinR && X === 14) || (!joinD && Y === H - 1)) col = OUT;
      else if (up) col = tone(X, Y, Y === top + 1 && !joinU ? 2.1 : (joinU || joinD) && (X === 2 || X === 13) ? 1.9 : 1.55 + hs(X, Y) * 0.12);
      else col = tone(X, Y, Y === lip ? 0.62 : 1.05 - (Y - lip) / (H - lip) * 0.45);
      dot(X, Y, col);
    }
    if (hs(X, 7) < 0.3) for (let i = 0, y0 = top + 1; i < 1 + hs(X, 8) * 4; i++) dot(X, Math.min(H - 2, y0 + i), i ? '#3b5a33' : '#5c8a42'); // moss
  }
  return stone[key] = c;
}
// what stands on a low tile: one whole thing at its painted size, in the colors of the big ones beside it (never several piled into each other)
const GROW = {
  crypt: [['rubble2', '#6a7288', 0.7], ['rubble', '#6a7288', 0.7]],
  hollows: [['gemrock', '#5a7088', 0.75], ['crystals', '#3fd8d0', 0.7], ['rubble2', '#5a7088', 0.75]],
  gloam: [['mossrock'], ['thornspikes', '#7a6844', 0.6], ['mossrock']],
};
const tints = {};
function tinted(n, col, a) { // recolored by brightness, so dark outlines stay dark
  const im = item(n) || pic(n); if (!col || !im) return im; const k = n + col; if (tints[k]) return tints[k];
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  const D = x.getImageData(0, 0, c.width, c.height), d = D.data, C = [1, 3, 5].map(i => parseInt(col.slice(i, i + 2), 16));
  for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i + 1] + d[i + 2]) / 400; for (let j = 0; j < 3; j++) d[i + j] = Math.min(255, d[i + j] * (1 - a) + C[j] * v * a); }
  x.putImageData(D, 0, 0); return tints[k] = c;
}
// The crypt's walls: carved from the same stone as the pillars and running right into them (assets/art/walls.png: a whole
// panel with a moon on top, one that has crumbled away on its right below it, and
// under those the roots that grow from tree to tree in the Gloamwood; 128 x 32 each).
let walls; picture('assets/art/walls.png', img => { walls = img; });
const built = {}, runs = { L: null, n: 0, at: null };
function wallAt(tx, ty) { // the stretch of wall this tile is part of: { x0, n, l, r } (l, r: what it runs into. 1 pillar, 2 something lower, 3 big pillar, 0 nothing)
  const L = G.level;
  if (runs.L !== L || runs.n !== L.things.length) {
    const W = new Set(), P = new Map(), at = new Map(); runs.L = L; runs.n = L.things.length; runs.at = at;
    for (const t of L.things) if (t.kind === 'low' && t.v !== 'grave') W.add(t.tx + ',' + t.ty); else if (t.kind === 'pillar' || t.kind === 'bigpillar') { const [a, b, c, d] = BOX[t.kind](t); for (let x = a; x <= b; x++) for (let y = c; y <= d; y++) P.set(x + ',' + y, t.kind === 'pillar' ? 1 : 3); }
    const end = (x, y) => P.has(x + ',' + y) ? P.get(x + ',' + y) : low(x, y) ? 2 : 0;
    for (const k of W) { const [x, y] = k.split(',').map(Number); if (W.has((x - 1) + ',' + y)) continue; let n = 1; while (W.has((x + n) + ',' + y)) n++; const q = { x0: x, n, l: end(x - 1, y), r: end(x + n, y) }; for (let i = 0; i < n; i++) at.set((x + i) + ',' + y, q); }
  }
  return runs.at.get(tx + ',' + ty);
}
const LAP = 5; // how far it reaches in behind what it joins
function rootArt({ n, l, r }) {
  const key = 'r' + n + ',' + (l ? 1 : 0) + (r ? 1 : 0); if (built[key]) return built[key];
  const w = n * 16, c = document.createElement('canvas'); c.width = w + 16; c.height = 32; const x = c.getContext('2d'), cut = (a, m, to) => x.drawImage(walls, a, 64, m, 32, 8 + to, 0, m, 32);
  if (l && r) { const h = Math.min(28, w / 2 + 4); for (let X = h - 4; X < w + 4 - h; X += 16) cut(56, Math.min(16, w + 4 - h - X), X); cut(36, h, -4); cut(92 - h, h, w + 4 - h); }
  else { if (r) { x.translate(w + 16, 0); x.scale(-1, 1); } const t = w + 6 - 18; cut(36, t + 4, -4); cut(99, 18, t); } // (thins out where nothing holds it)
  return built[key] = c;
}
function wallArt({ n, l, r }) { // a picture n tiles wide, with 8 pixels to spare on both sides
  const key = n + ',' + l + r; if (built[key]) return built[key];
  const w = n * 16, c = document.createElement('canvas'); c.width = w + 16; c.height = 32; const x = c.getContext('2d');
  const cut = (row, a, m, to) => { if (m > 0) x.drawImage(walls, a, row * 32, m, 32, 8 + to, 0, m, 32); }, post = (to, m) => { for (let i = 0; i < m; i++) cut(0, 83 + (i & 1), 1, to + i); };
  const whole = (from, to) => { // panels filling this much, with a post between and at each end
    const N = Math.max(1, Math.round((to - from) / 48));
    for (let i = 0; i < N; i++) {
      const a = Math.round(from + (to - from) * i / N), b = Math.round(from + (to - from) * (i + 1) / N), W = b - a; post(a, W);
      if (W >= 40) cut(0, 45, 38, a + (W - 38 >> 1)); else if (W >= 30) { const o = a + (W - 30 >> 1); cut(0, 45, 9, o); cut(0, 57, 13, o + 9); cut(0, 75, 8, o + 22); } else { const h = W >> 1; cut(0, 45, h, a); cut(0, 83 - (W - h), W - h, a + h); }
    }
  };
  const broken = () => { const tail = Math.min(24, w + 6), T = w + 6 - tail; cut(1, 45, T, 0); cut(1, 99 - tail, tail, T); };
  if (l && r) whole(0, w); else if (l) broken(); else if (r) { x.translate(w + 16, 0); x.scale(-1, 1); broken(); x.setTransform(1, 0, 0, 1, 0, 0); } else { cut(1, 99 - Math.min(54, w + 6), Math.min(54, w + 6), 0); }
  if (l) { post(-LAP, LAP); if (l === 2) { x.fillStyle = OUT; x.fillRect(8 - LAP, 3, 1, 27); } }
  if (r) { post(w, LAP); if (r === 2) { x.fillStyle = OUT; x.fillRect(8 + w + LAP - 1, 3, 1, 27); } }
  if (l === 3 || r === 3) { x.globalCompositeOperation = 'source-atop'; x.globalAlpha = 0.3; x.fillStyle = '#3c4a8c'; x.fillRect(0, 0, c.width, 32); } // (the big moon pillars are of bluer stone)
  return built[key] = c;
}
export function drawLow(ctx, t) {
  const tex = G.level?.theme?.tex;
  if ((tex === 'crypt' || tex === 'gloam') && t.v !== 'grave' && walls.naturalWidth) {
    const q = wallAt(t.tx, t.ty);
    if (q && (q.l || q.r)) { const im = (tex === 'gloam' ? rootArt : wallArt)(q), i = t.tx - q.x0, a = i ? 8 + i * 16 : 0, b = i === q.n - 1 ? im.width : 24 + i * 16; ctx.drawImage(im, a, 0, b - a, 32, q.x0 * TILE - 8 + a, (t.ty + 1) * TILE - 30, b - a, 32); return; }
  }
  const x = t.tx * TILE, y = (t.ty + 1) * TILE, h = n => hash(t.tx, t.ty, 40 + n);
  const put = (im, X, Y, s, flip) => { const w = Math.round(im.width * s), H = Math.round(im.height * s); ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(Math.round(X), Math.round(Y)); if (flip) ctx.scale(-1, 1); ctx.drawImage(im, -Math.round(w / 2), -H, w, H); ctx.restore(); };
  const solid = (a, b) => low(t.tx + a, t.ty + b), upright = tex === 'crypt' && t.v !== 'grave' && !solid(-1, 0) && !solid(1, 0); // (a wall that ran up and down has fallen into a heap)
  if (GROW[tex] && (tex !== 'crypt' || upright)) { // three or four growths that run into the next tile's, back to front
    const list = GROW[tex], [n, dye, k] = list[(t.tx + t.ty + (h(0) < 0.3 ? 1 : 0)) % list.length], im = tinted(n, dye, k);
    if (im) { put(im, x + 8 + Math.round((h(4) - 0.5) * 2), y + 1, 1, h(14) < 0.5); return; }
  } else if (t.v === 'grave' && item('gravestone')) { put(item('gravestone'), x + 8 + (h(1) - 0.5) * 3, y, 0.95, h(2) < 0.5); if (h(3) < 0.4 && item('candle2')) put(item('candle2'), x + 12, y + 2, 0.6, false); return; }
  else if (textured('cryptW')) {
    const mask = (solid(-1, 0) ? 1 : 0) | (solid(1, 0) ? 2 : 0) | (solid(0, -1) ? 4 : 0) | (solid(0, 1) ? 8 : 0), im = ruin(mask, Math.floor(h(5) * 4)); ctx.drawImage(im, x, y - im.height + 1); return;
  }
  ctx.fillStyle = OUT; ctx.fillRect(x, y - 14, 16, 14); ctx.fillStyle = tex === 'gloam' ? '#2f4a2e' : tex === 'hollows' ? '#3f4a78' : '#5e5872'; ctx.fillRect(x + 1, y - 13, 14, 6); ctx.fillStyle = tex === 'gloam' ? '#22351f' : '#3d3852'; ctx.fillRect(x + 1, y - 7, 14, 6); // (no paintings loaded)
}

// ---------------- the floor around them
const noise = (x, y) => Math.sin(x * 0.55 + Math.sin(y * 0.41) * 2) + Math.sin(y * 0.63 + x * 0.17) + (hash(x >> 1, y >> 1, 3) - 0.5) * 1.4; // about -2.5..2.5
export function paintGround(x, L) {
  const tex = L.theme.tex; for (const m of L.rooms) if (m.type !== 'hub') paintRoom(x, L, m, tex);
}
function paintRoom(x, L, m, tex) {
  const X0 = m.px0, Y0 = m.py0, w = m.pw, h = m.ph, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  const over = (X, Y, r, gr, b, a) => { // lay a colour over what's there
    X -= X0; Y -= Y0; if (X < 0 || Y < 0 || X >= w || Y >= h) return; const i = (Y * w + X) * 4, A = d[i + 3] / 255, o = a + A * (1 - a); if (o <= 0) return;
    d[i] = (r * a + d[i] * A * (1 - a)) / o; d[i + 1] = (gr * a + d[i + 1] * A * (1 - a)) / o; d[i + 2] = (b * a + d[i + 2] * A * (1 - a)) / o; d[i + 3] = o * 255;
  };
  const dry = (tx, ty) => tileAt(tx, ty) !== T.WALL && !L.deepT[ty * L.cols + tx];
  if (tex === 'crypt') { beds(L, m, over); }
  // the foot of everything solid
  for (let ty = m.ty0; ty <= m.ty1; ty++) for (let tx = m.tx0; tx <= m.tx1; tx++) {
    if (!dry(tx, ty)) continue; const near = [];
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (tileAt(tx + a, ty + b) === T.OBST) near.push([(tx + a) * 16, (ty + b) * 16]);
    if (!near.length) continue; const wet = L.wet[ty * L.cols + tx];
    for (let Y = ty * 16; Y < ty * 16 + 16; Y++) for (let X = tx * 16; X < tx * 16 + 16; X++) {
      let q = 99, qs = 99; for (const [a, b] of near) { const dx = Math.max(a - X, 0, X - a - 15); q = Math.min(q, Math.hypot(dx, Math.max(b - Y, 0, Y - b - 15))); qs = Math.min(qs, Math.hypot(dx, Math.max(b + 3 - Y, 0, Y - b - 18))); }
      const n = noise(X, Y), hs = hash(X, Y, 8);
      if (tex === 'crypt' && !wet) { // a worn step of paler stone, chipped at its edge
        const e = 6.5 + Math.max(-2.5, Math.min(0.5, n * 0.9 - 0.6));
        if (q < e) over(X, Y, 150, 145, 185, 0.13 + hs * 0.03); else if (q < e + 1.2) over(X, Y, 8, 7, 14, 0.6);
        if (q > e && q < 15 && hash(X >> 1, Y >> 1, 11) < 0.05 * (1 - q / 15)) over(X, Y, Y & 1 ? 60 : 112, Y & 1 ? 57 : 107, Y & 1 ? 76 : 134, 0.85); // chips
        if (q < 9 && n > 1.15 && hs < 0.55) over(X, Y, hs < 0.2 ? 92 : 52, hs < 0.2 ? 132 : 84, hs < 0.2 ? 66 : 46, 0.75); // moss
      } else if (tex === 'hollows') { // dark rock, with little crystals pushing up through it
        const e = 7 + n * 1.6; if (q < e) over(X, Y, 14, 9, 28, 0.42); else if (q < e + 1) over(X, Y, 96, 84, 150, 0.22);
        if (q < 15 && hash(X >> 1, Y >> 2, 12) < 0.075 * (1 - q / 16)) { const v = hash(X >> 1, Y >> 2, 13) < 0.7, t = Y & 3; over(X, Y, v ? [220, 120, 70, 40][t] : [240, 190, 140, 80][t], v ? [250, 220, 160, 90][t] : [210, 130, 90, 50][t], v ? [255, 235, 200, 130][t] : [255, 225, 190, 120][t], 0.8); }
        if (q < 15) over(X, Y, 90, 200, 240, 0.055 * (1 - q / 15));
      } else if (tex === 'gloam' && !wet) { // bare earth, moss and fallen leaves
        const e = 7.5 + n * 2; if (q < e) over(X, Y, 26, 18, 14, 0.4 - q * 0.02);
        if (q < 14 && hash(X >> 1, Y, 14) < 0.07 * (1 - q / 17)) { const k = hash(X >> 1, Y, 15); over(X, Y, k < 0.5 ? 122 : k < 0.8 ? 74 : 46, k < 0.5 ? 82 : k < 0.8 ? 112 : 128, k < 0.5 ? 44 : k < 0.8 ? 52 : 116, 0.8); }
        if (q < 10 && n > 1 && hs < 0.5) over(X, Y, 58, 104, 58, 0.6);
      }
      if (qs < 10) over(X, Y, 4, 3, 10, 0.5 * (1 - qs / 10) ** 1.4); // where it meets the ground, the light doesn't reach
    }
  }
  if (tex === 'gloam') for (const t of L.things) if (t.room === undefined && (t.kind === 'pillar' || t.kind === 'bigpillar') && t.x > X0 && t.x < m.px1 && t.y > Y0 && t.y < m.py1) { // roots creeping out from the trees
    const big = t.kind === 'bigpillar', N = big ? 8 : 5;
    for (let i = 0; i < N; i++) { let a = (i + hash(t.x, t.y, i)) / N * Math.PI * 2, X = t.x + Math.cos(a) * (big ? 14 : 7), Y = t.y - (big ? 12 : 6) + Math.sin(a) * (big ? 12 : 6); const len = (big ? 20 : 11) + hash(t.x, t.y, 20 + i) * 10;
      for (let k = 0; k < len; k++) { a += (hash(t.x + k, t.y + i, 5) - 0.5) * 0.7; X += Math.cos(a); Y += Math.sin(a) * 0.7; const px = Math.round(X), py = Math.round(Y); if (!dry(px >> 4, py >> 4)) break; over(px, py, 92, 62, 46, 0.9); if (k < len * 0.6) over(px, py + 1, 46, 30, 26, 0.9); over(px, py + (k < len * 0.6 ? 2 : 1), 6, 5, 10, 0.45); } }
  }
  for (const t of L.things) if (t.kind === 'candle' && t.x > X0 && t.x < m.px1 && t.y > Y0 && t.y < m.py1) for (let Y = -5; Y <= 5; Y++) for (let X = -9; X <= 9; X++) { const q = (X / 9) ** 2 + (Y / 5) ** 2; if (q < 1) over(Math.round(t.x) + X, Math.round(t.y) + Y, 4, 3, 10, 0.42 * (1 - q)); }
  g.putImageData(im, 0, 0); x.drawImage(c, X0, Y0);
}
// The crypt's traps are built into the floor: a sunken stone bed under spikes, iron channels with embers between the vents.
function beds(L, m, over) {
  for (const kind of ['spike', 'vent']) {
    const ts = L.traps.filter(t => t.room === m && t.kind === kind); if (!ts.length) continue;
    const at = new Set(ts.map(t => t.tx + ',' + t.ty)), links = new Map(), P = t => [t.tx * 16 + 8, t.ty * 16 + 8];
    for (const a of ts) for (const b of ts.filter(b => b !== a).map(b => [Math.hypot(a.tx - b.tx, a.ty - b.ty), b]).filter(q => q[0] <= 3.3).sort((p, q) => p[0] - q[0]).slice(0, 2).map(q => q[1])) { const k = [a.tx + ',' + a.ty, b.tx + ',' + b.ty].sort().join(); if (!links.has(k)) links.set(k, [...P(a), ...P(b)]); }
    const lines = [...links.values()], x0 = Math.min(...ts.map(t => t.tx)) * 16 - 6, x1 = Math.max(...ts.map(t => t.tx)) * 16 + 22, y0 = Math.min(...ts.map(t => t.ty)) * 16 - 6, y1 = Math.max(...ts.map(t => t.ty)) * 16 + 22;
    // how deep inside the bed a spot is (below 0: outside)
    const deep = (X, Y) => {
      let q = -9; const tx = X >> 4, ty = Y >> 4;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (at.has((tx + a) + ',' + (ty + b))) { const l = (tx + a) * 16 - 3, u = (ty + b) * 16 - 3; q = Math.max(q, Math.min(X - l, l + 21 - X, Y - u, u + 21 - Y)); }
      return q;
    };
    const channel = (X, Y) => { let q = 99; for (const [a, b, c, d] of lines) { const vx = c - a, vy = d - b, k = Math.max(0, Math.min(1, ((X - a) * vx + (Y - b) * vy) / (vx * vx + vy * vy))); q = Math.min(q, Math.hypot(X - a - vx * k, Y - b - vy * k)); } return q; };
    for (let Y = y0; Y <= y1; Y++) for (let X = x0; X <= x1; X++) {
      if (tileAt(X >> 4, Y >> 4) === T.WALL) continue; const p = deep(X, Y), q = p < 0 ? channel(X, Y) : 0, hs = hash(X, Y, 21), wide = kind === 'vent' ? 4 : 3;
      if (p < 0 && q > wide + 1.5) continue;
      if (p >= 2) { if (kind === 'vent') over(X, Y, 14, 13, 21, 0.85); else over(X, Y, 62 + hs * 8, 56 + hs * 8, 58 + hs * 8, 0.95); }
      else if (p >= 0) { const lit = deep(X, Y - 1) < 0 || deep(X - 1, Y) < 0; if (hash(X >> 2, Y >> 2, 22) > 0.08) over(X, Y, lit ? 104 : 66, lit ? 99 : 62, lit ? 128 : 84, 0.95); } // its stone rim, with chips out of it
      else if (q > wide) over(X, Y, 6, 5, 11, 0.55);
      else if (q > wide - 1.2) { const lit = channel(X, Y - 1) > q; over(X, Y, lit ? 92 : 54, lit ? 88 : 51, lit ? 114 : 70, 0.9); }
      else if (kind === 'vent') { const e = hash(X >> 1, Y >> 1, 23); if (q < 1.3 && e < 0.4) over(X, Y, e < 0.1 ? 255 : 176, e < 0.1 ? 150 : 66, e < 0.1 ? 60 : 32, 0.8); else over(X, Y, 20, 15, 20, 0.9); }
      else over(X, Y, 18, 17, 26, 0.75 + hs * 0.1);
    }
  }
}
