// ===================== THE FOREST AROUND THE WORKSHOP =====================
// The Workshop is a set of glades in a dark pine forest, joined by trails. Everything here comes from one number for
// every spot, the FIELD: how many tiles outside the glades it is (below 0 = inside). It decides where you can walk, where
// grass turns to forest floor, where trees stand, how dark it gets and where the mist hangs.
// It's all worked out from the stage alone, so friends' browsers grow exactly the same forest.
import { G, TAU } from './state.js';
import { VIEW } from './view.js';
import { pic, hash, dots, textured } from './decor.js';
import { fxLoop } from './fx_art.js';

const TILE = 16, STEP = 8; // (the field is kept for every 8th pixel)
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
// smooth random hills, about 1 tile per bump at scale 1
function noise(x, y, s = 0) { const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, f = u * u * (3 - 2 * u), g = v * v * (3 - 2 * v); return lerp(lerp(hash(a, b, s), hash(a + 1, b, s), f), lerp(hash(a, b + 1, s), hash(a + 1, b + 1, s), f), g) * 2 - 1; }
const toLine = (x, y, P) => { let d = 1e9; for (let i = 0; i < P.length - 1; i++) { const [ax, ay] = P[i], [bx, by] = P[i + 1], dx = bx - ax, dy = by - ay, k = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1); d = Math.min(d, Math.hypot(x - ax - dx * k, y - ay - dy * k)); } return d; };
const toOval = (x, y, [cx, cy, rx, ry]) => (Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry);

// glades: [x, y, half width, half height]; trails: lists of points; bare: trampled earth, like glades. All in tiles from the middle.
export function growForest(L, cx, cy, { glades, trails, bare = [] }) {
  const w = L.cols * TILE / STEP + 1, h = L.rows * TILE / STEP + 1, F = new Float32Array(w * h), P = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = i * STEP / TILE - cx - 0.5, y = j * STEP / TILE - cy - 0.5; let f = 1e9, p = 1e9, q = 1e9;
    for (const g of glades) f = Math.min(f, toOval(x, y, g));
    for (const t of trails) p = Math.min(p, toLine(x, y, t));
    for (const b of bare) q = Math.min(q, toOval(x, y, b));
    const n = noise(x * 0.42, y * 0.42, 3) * 0.75 + noise(x * 1.1, y * 1.1, 4) * 0.3;
    F[j * w + i] = Math.min(f + n, p - 2 + n * 0.35); P[j * w + i] = Math.min(p - 0.95 + n * 0.45, q + n * 0.8);
  }
  const at = A => (X, Y) => { const a = clamp(X / STEP, 0, w - 1.01), b = clamp(Y / STEP, 0, h - 1.01), i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * w + i; return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + w] * (1 - u) + A[k + w + 1] * u) * v; };
  const W = L.woods = { cx, cy, w, h, F, f: at(F), trail: at(P), trees: [], decor: [], lights: [], flies: [] };
  return W;
}

// ---------------- what grows where (after the solid things are placed)
const TALL = 108, MID = 78, LOW = { sprout: 44, fern: 34, fbush: 36, bramble: 32, tuft: 36, fboulder: 32, frocks: 28, stump: 34, flog: 30, froots: 40, glowcaps: 30 };
const pickBy = (r, list) => { let q = r * list.reduce((a, l) => a + l[1], 0); for (const [n, k] of list) if ((q -= k) <= 0) return n; return list[0][0]; };
export function plantForest(L, stage) {
  const W = L.woods, X0 = L.cols * TILE, Y0 = L.rows * TILE;
  // how tall something may be here without its top hanging over a glade behind it by more than a little
  const room = (x, y) => { for (let k = 6; k < 130; k += 6) if (W.f(x, y - k) < 0.1) return k + 14; return 999; };
  const stood = [...W.decor, ...L.things.filter(t => t.kind !== 'cover')]; // (nothing grows over or right up against these)
  const add = (n, x, y, flip) => { if (!stood.some(d => Math.abs(d.x - x) < 36 && y - d.y > -9 && y - d.y < 44)) W.trees.push({ n, x: Math.round(x), y: Math.round(y), flip }); };
  let row = 0;
  for (let y = 24; y < Y0; y += 15, row++) for (let x = (row % 2) * 12; x < X0; x += 25) {
    const a = x + (hash(x, y, 31) - 0.5) * 15, b = y + (hash(x, y, 32) - 0.5) * 11, f = W.f(a, b); if (f < 0.62 || f > 9) continue;
    const top = room(a, b), r = hash(x, y, 33), flip = hash(x, y, 34) < 0.5;
    if (top >= TALL && r < 0.62) add('pine' + Math.floor(hash(x, y, 35) * 4), a, b, flip);
    else if (top >= MID && r < 0.93) add('pine' + (4 + Math.floor(hash(x, y, 35) * 6)), a, b, flip);
    else { const fit = [['sprout', 3], ['fern', 3], ['fbush', 4], ['bramble', 1.5], ['tuft', 1.5], ['fboulder', 1.2], ['frocks', 1], ['stump', 0.5], ['flog', 0.4], ['froots', 0.4]].filter(([n]) => LOW[n] <= top); if (fit.length) add(pickBy(hash(x, y, 36), fit), a, b, flip); }
  }
  // the edge of the glades: undergrowth, pale mushrooms, and Moonstone crystals (more of them at every stage)
  for (let y = 16; y < Y0; y += 13) for (let x = 8; x < X0; x += 13) {
    const a = x + (hash(x, y, 41) - 0.5) * 9, b = y + (hash(x, y, 42) - 0.5) * 9, f = W.f(a, b); if (f < 0.4 || f > 1.5) continue;
    const top = room(a, b), r = hash(x, y, 43), gem = 0.05 + stage * 0.016;
    if (r < gem) { if (top < 44) continue; const n = 'crystal' + 'ABCD'[Math.floor(hash(x, y, 44) * 4)]; if (W.lights.some(l => Math.hypot(l[0] - a, l[1] - b) < 90)) continue; add(n, a, b, hash(x, y, 45) < 0.5); W.lights.push([a, b - 14, 62, 0.75, n === 'crystalD' ? '#bff5e6' : '#5fe0cf', 0.26]); }
    else if (r < gem + 0.035 && top >= 30) { add('glowcaps', a, b, r * 1000 % 1 < 0.5); W.lights.push([a, b - 10, 34, 0.55, '#c8f0dc', 0.14]); }
    else if (r < 0.5) { const fit = [['fern', 3], ['fbush', 3], ['tuft', 1.5], ['frocks', 0.7], ['bramble', 1]].filter(([n]) => LOW[n] <= top); if (fit.length) add(pickBy(hash(x, y, 46), fit), a, b, hash(x, y, 45) < 0.5); }
  }
  // fireflies live along the edges and the trails
  for (let i = 0; i < 4000 && W.flies.length < 60 + stage * 26; i++) { const x = hash(i, 1, 51) * X0, y = hash(i, 2, 52) * Y0, f = W.f(x, y); if (f > -3 && f < 3.2) W.flies.push([x, y, hash(i, 3, 53) * 100]); }
  W.lights.push(...W.decor.filter(d => d.light).map(d => [d.x, d.y - (d.light[3] ?? 14), d.light[0], 0.8, d.light[1], d.light[2]]));
  shade(W);
}

// ---------------- the ground, dot by dot
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export function paintForest(x, L) {
  const W = L.woods, w = L.cols * TILE, h = L.rows * TILE; if (!textured('forest')) return;
  const grass = dots('grass'), wild = dots('forest'), path = dots('trail'), im = x.getImageData(0, 0, w, h), D = new Uint32Array(im.data.buffer), F = W.F, gw = W.w;
  D.fill(0xff0d0705);
  for (let gj = 0; gj < W.h - 1; gj++) for (let gi = 0; gi < gw - 1; gi++) { // (one field square at a time; far out it's simply dark)
    const k = gj * gw + gi; if (Math.min(F[k], F[k + 1], F[k + gw], F[k + gw + 1]) > 9) continue;
    for (let b = 0; b < STEP; b++) for (let a = 0; a < STEP; a++) {
      const X = gi * STEP + a, Y = gj * STEP + b, u = a / STEP, v = b / STEP, f = (F[k] * (1 - u) + F[k + 1] * u) * (1 - v) + (F[k + gw] * (1 - u) + F[k + gw + 1] * u) * v;
      const dz = (BAYER[(Y & 3) * 4 + (X & 3)] + 0.5) / 16, i = ((Y & 63) * 64 + (X & 63)) * 4;
      let T, m;
      if (f < 0.42 + (dz - 0.5) * 0.5) { const t = W.trail(X, Y); T = t < (dz - 0.5) * 0.45 ? path : grass; m = f > -0.55 ? 0.8 : f > -1.3 ? (dz < 0.5 ? 0.9 : 1) : 1; if (T === grass && t < 0.22 && t > 0) m *= 0.86; }
      else { T = wild; m = Math.max(0.2, Math.floor((1.05 - (f - 0.4) * 0.14) * 6 + dz) / 6); }
      D[Y * w + X] = 0xff000000 | (T[i + 2] * m & 255) << 16 | (T[i + 1] * m & 255) << 8 | (T[i] * m & 255);
    }
  }
  x.putImageData(im, 0, 0);
}

// ---------------- darkness and mist
let noiseC = null, mistC = null;
function shade(W) {
  const dark = canvas(W.w, W.h), wet = canvas(W.w, W.h), a = dark.getContext('2d'), b = wet.getContext('2d'), A = a.createImageData(W.w, W.h), B = b.createImageData(W.w, W.h);
  for (let i = 0; i < W.F.length; i++) {
    const f = W.F[i], d = clamp((f - 1.2) / 6.5, 0, 1); A.data.set([4, 6, 15, 238 * d * (2 - d)], i * 4);
    B.data.set([255, 255, 255, 255 * clamp((f + 2.2) / 4.2, 0.07, 1)], i * 4);
  }
  a.putImageData(A, 0, 0); b.putImageData(B, 0, 0); W.dark = dark; W.wet = wet;
}
// into the lighting pass (main.js): the deeper between the trees, the darker
export function shadeForest(lctx, cam) {
  const W = G.level?.woods; if (!W?.dark) return;
  lctx.globalCompositeOperation = 'source-over'; lctx.globalAlpha = 1; lctx.imageSmoothingEnabled = true;
  lctx.drawImage(W.dark, (-cam.x - STEP / 2) / 2, (-cam.y - STEP / 2) / 2, W.w * STEP / 2, W.h * STEP / 2);
}
function mistTile() { // soft streaks that repeat every 256 dots
  const S = 256, c = canvas(S, S), x = c.getContext('2d'), im = x.createImageData(S, S);
  const wrap = (X, Y, p, q, s) => { const a = X / S * p, b = Y / S * q, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, f = u * u * (3 - 2 * u), g = v * v * (3 - 2 * v), n = (m, o) => hash(((i + m) % p + p) % p, ((j + o) % q + q) % q, s); return lerp(lerp(n(0, 0), n(1, 0), f), lerp(n(0, 1), n(1, 1), f), g); };
  for (let Y = 0; Y < S; Y++) for (let X = 0; X < S; X++) { const v = wrap(X, Y, 3, 7, 61) * 0.55 + wrap(X, Y, 7, 14, 62) * 0.3 + wrap(X, Y, 16, 26, 63) * 0.15; im.data.set([150, 178, 226, 255 * clamp((v - 0.42) * 2.5, 0, 1)], (Y * S + X) * 4); }
  x.putImageData(im, 0, 0); return c;
}
// over everything, after the lighting: mist between the trees, and fireflies
export function drawForestAir(ctx, cam, w, h) {
  const W = G.level?.woods; if (!W?.wet) return;
  noiseC ||= mistTile(); const mw = Math.ceil(w / 2), mh = Math.ceil(h / 2); if (!mistC || mistC.width !== mw || mistC.height !== mh) mistC = canvas(mw, mh);
  const m = mistC.getContext('2d'); m.globalCompositeOperation = 'source-over'; m.clearRect(0, 0, mw, mh);
  for (const [vx, vy, a, o] of [[5, 0.6, 0.28, 0], [-3.2, 0.9, 0.2, 97]]) {
    m.globalAlpha = a; const ox = (((G.t * vx + o - cam.x / 2) % 256) + 256) % 256 - 256, oy = (((G.t * vy + o - cam.y / 2) % 256) + 256) % 256 - 256;
    for (let y = oy; y < mh; y += 256) for (let x = ox; x < mw; x += 256) m.drawImage(noiseC, Math.round(x), Math.round(y));
  }
  m.globalAlpha = 1; m.globalCompositeOperation = 'destination-in'; m.imageSmoothingEnabled = true; m.drawImage(W.wet, (-cam.x - STEP / 2) / 2, (-cam.y - STEP / 2) / 2, W.w * STEP / 2, W.h * STEP / 2);
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.drawImage(mistC, cam.x, cam.y, mw * 2, mh * 2); ctx.imageSmoothingEnabled = false;
  for (const [x, y, s] of W.flies) { // each wanders in its own slow loops and blinks
    const X = Math.round(x + Math.sin(G.t * 0.31 + s) * 22 + Math.sin(G.t * 0.83 + s * 2) * 7), Y = Math.round(y - 10 + Math.cos(G.t * 0.27 + s * 1.7) * 14 + Math.sin(G.t * 1.1 + s) * 4);
    if (X < cam.x - 4 || Y < cam.y - 4 || X > cam.x + w + 4 || Y > cam.y + h + 4) continue;
    const a = clamp(Math.sin(G.t * (0.9 + s % 0.7) + s * 3) * 1.6, 0, 1); if (a < 0.05) continue;
    ctx.fillStyle = '#d8ff8a'; ctx.globalAlpha = a * 0.13; ctx.fillRect(X - 2, Y - 1, 5, 3); ctx.fillRect(X - 1, Y - 2, 3, 5); ctx.globalAlpha = a * 0.3; ctx.fillRect(X - 1, Y, 3, 1); ctx.fillRect(X, Y - 1, 1, 3); ctx.globalAlpha = a; ctx.fillStyle = '#f4ffcf'; ctx.fillRect(X, Y, 1, 1);
  }
  ctx.restore();
}

// ---------------- trees and furnishings, sorted with everyone (room.js thingsToDraw)
function stand(ctx, t) {
  const im = pic(t.n); if (!im) return; const p = G.me || G.player, x = t.x - (im.width >> 1), y = t.y - im.height;
  if (im.height > 26 && p && p.y < t.y - 2 && p.y > y + 4 && Math.abs(p.x - t.x) < im.width / 2 + 2) ctx.globalAlpha = 0.45; // you're behind it
  if (t.flip) { ctx.save(); ctx.translate(x + im.width, y); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0); ctx.restore(); } else ctx.drawImage(im, x, y);
  ctx.globalAlpha = 1;
  if (t.n.startsWith('crystal')) { const k = Math.sin(G.t * 1.4 + t.x); if (k > 0.2) { ctx.fillStyle = '#e8fffa'; const i = Math.floor(G.t * 0.7 + t.x) % 5; ctx.globalAlpha = k; ctx.fillRect(t.x - 8 + i * 4, t.y - 12 - (i * 7) % 16, 1, 1); ctx.globalAlpha = 1; } }
  if (t.n === 'moonfire') fxLoop(ctx, 'flame', { dark: '#2a4a9a', mid: '#7fc8ff', light: '#f0faff' }, t.x, t.y - 10, { s: 0.42, fps: 13 });
}
export function forestThings(out, cam, w, h) {
  const W = G.level?.woods; if (!W) return;
  for (const A of [W.trees, W.decor]) for (const t of A) if (t.x > cam.x - 42 && t.x < cam.x + w + 42 && t.y > cam.y - 2 && t.y < cam.y + h + 116) out.push({ y: t.y, draw: c => stand(c, t) });
}
export const forestLights = (out, near) => { const W = G.level?.woods; if (W) for (const l of W.lights) if (near(l[0], l[1])) out.push([l[0], l[1], l[2] + Math.sin(G.t * 1.4 + l[0]) * 4, l[3], l[4], l[5]]); };
