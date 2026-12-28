// ===================== FIRE =====================
// Every flame, fireball, explosion and wall of fire, as real pixel art: five flat colours, one game pixel to a pixel, never
// stretched, turned or see-through. Each picture is worked out once (rising noise inside the shape of a flame, cut into five
// steps of heat) and kept. Flames that stand together are drawn heat by heat, so they melt into one fire instead of a row of flames.
import { G, TAU } from './state.js';

const RAMPS = new Map();
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { a = rgb(a); b = rgb(b); return hex(a.map((v, i) => v + (b[i] - v) * t)); };
const EMBER = ['#6e1a1c', '#c2331c', '#f0701f', '#ffb83a', '#fff3bc'];
export function ramp(p) { // rim, dark, middle, light, core
  const key = typeof p === 'string' ? p : p.dark + p.mid + p.light; let r = RAMPS.get(key); if (r) return r;
  const m = typeof p === 'string' ? p : p.mid, [R, Gr, B] = rgb(m.length === 4 ? '#' + [...m.slice(1)].map(c => c + c).join('') : m);
  if (R > 200 && Gr > 80 && Gr < 190 && B < 90) r = EMBER; // (any orange is the same fire)
  else { const d = typeof p === 'string' ? mix(m, '#120a20', 0.55) : p.dark, l = typeof p === 'string' ? mix(m, '#ffffff', 0.5) : p.light; r = [mix(d, '#0c0816', 0.35), mix(d, m, 0.3), m, mix(m, l, 0.65), mix(l, '#ffffff', 0.6)]; }
  r = Object.assign([...r], { key }); RAMPS.set(key, r); return r;
}
// ---- noise that repeats every `per` steps upward, so the flames can rise forever in a short loop
const h2 = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
function noise(x, y, per, s) {
  const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), m = q => per ? ((q % per) + per) % per : q;
  const n = (i, j) => h2(X + i, m(Y + j), s); return (n(0, 0) * (1 - a) + n(1, 0) * a) * (1 - b) + (n(0, 1) * (1 - a) + n(1, 1) * a) * b;
}
// ---- pictures: `n` frames side by side; f(x, y, frame) says how hot a pixel is (0 = nothing, 1..5)
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const HEAT = new Map(), DYED = new Map();
function heat(key, w, h, n, f) {
  let o = HEAT.get(key); if (o) return o;
  const d = new Uint8Array(w * n * h);
  for (let q = 0; q < n; q++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w * n + q * w + x] = f(x, y, q);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // no lonely pixels: a dot of another heat inside a patch joins the patch
      const at = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? 0 : d[j * w * n + q * w + i]), v = at(x, y); if (!v) continue; const a = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)];
      if (!a.includes(v)) d[y * w * n + q * w + x] = a.sort()[1];
    }
  }
  o = { key, w, h, n, d }; HEAT.set(key, o); return o;
}
function dyed(o, R, lv) { // lv 0: the whole picture. 1..5: everything at least that hot, in that one colour
  const key = o.key + R.key + lv; let c = DYED.get(key); if (c) return c;
  if (DYED.size > 1500) DYED.clear();
  c = canvas(o.w * o.n, o.h); const g = c.getContext('2d'), im = g.createImageData(c.width, o.h), P = R.map(rgb);
  for (let i = 0; i < o.d.length; i++) { const v = o.d[i]; if (!v || v < lv) continue; const q = P[(lv || v) - 1]; im.data[i * 4] = q[0]; im.data[i * 4 + 1] = q[1]; im.data[i * 4 + 2] = q[2]; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); DYED.set(key, c); return c;
}
const step = (t, a) => { let n = 0; while (n < 5 && t > a[n]) n++; return n; };

// ---------------- one flame. h: how tall, in game pixels
const TALL = [3, 4, 5, 6, 7, 9, 11, 13, 16, 19, 23, 28, 34, 41], N = 8;
const size = (list, v) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
function flamePic(h, v) {
  const W = Math.max(3, Math.round(h * 0.6)), w = W + 4 + (h >> 2), H = Math.round(h * 1.25) + 2, cx = (w - 1) / 2, cell = Math.max(2, h / 4.2), per = 3;
  return heat('f' + h + ',' + v, w, H, N, (x, y, f) => {
    const k = (H - 1 - y) / h, T = f / N, sway = Math.sin(TAU * (T - k * 0.8) + v * 2.1) * h * 0.11 * k, dx = Math.abs(x - cx - sway);
    const hw = W / 2 * (k < 0.2 ? 0.7 + k * 1.5 : Math.pow(Math.max(0, 1 - (k - 0.2) / 1.02), 1.05)) + 0.35, e = 1 - dx / hw; if (e <= 0) return 0;
    const n = noise(x / cell + 9, y / cell + T * per, per, v); // (rising)
    return step(e * 0.85 + 0.42 - k * 0.68 - Math.max(0, 0.12 - k) * 1.6 + (n - 0.5) * (0.45 + k * 1.25), h < 6 ? [0.05, 0.2, 0.42, 0.72, 1.15] : [0.1, 0.27, 0.46, 0.72, 0.98]);
  });
}
const frameOf = (ph, fps) => Math.floor(G.t * fps + ph) % N;
const flip = (ctx, c, sx, w, h, x, y, f) => { if (!f) { ctx.drawImage(c, sx, 0, w, h, x, y, w, h); return; } ctx.save(); ctx.translate(x + w, y); ctx.scale(-1, 1); ctx.drawImage(c, sx, 0, w, h, 0, 0, w, h); ctx.restore(); };
export function flameAt(ctx, x, y, h, p, ph = 0, fps = 12) {
  if (h < 2) return; h = size(TALL, h); const v = Math.abs(Math.floor(ph * 7)) % 3, o = flamePic(h, v), c = dyed(o, ramp(p), 0);
  flip(ctx, c, frameOf(Math.abs(ph), fps) * o.w, o.w, o.h, Math.round(x - o.w / 2), Math.round(y) - o.h + 1, Math.floor(ph) % 2);
}
// many flames as one fire. list: [x, y, height, phase]
export function fireGroup(ctx, list, p, fps = 12) {
  const R = ramp(p), L = []; for (const [x, y, h, ph] of list) { if (h < 2) continue; const o = flamePic(size(TALL, h), Math.floor(ph) % 3); L.push([o, frameOf(ph * 2.7, fps) * o.w, Math.round(x - o.w / 2), Math.round(y) - o.h + 1, Math.floor(ph) % 2, [5, 3, 4, 3][Math.floor(ph) % 4]]); } // (only some burn white hot, or the row would glow as one straight line)
  for (let lv = 1; lv <= 5; lv++) for (const [o, sx, x, y, f, top] of L) if (lv <= top) flip(ctx, dyed(o, R, lv), sx, o.w, o.h, x, y, f);
}
// a tongue of the fire line standing at spot i: some leap, some crouch, and it changes
const leap = i => 0.5 + 0.62 * Math.abs(Math.sin(i * 1.9 + Math.sin(i * 0.7) * 2)) * (0.8 + 0.2 * Math.sin(G.t * 9 + i * 2.3));
// fire running along part of a ring (shockwaves, rings of fire). k: 1 full height, 0 gone
export function fireRing(ctx, x, y, rx, ry, a0, a1, h, p, k = 1) {
  const n = Math.max(3, Math.round((rx + ry) / 2 * Math.abs(a1 - a0) / Math.max(3, h * 0.34))), L = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; L.push([x + Math.cos(a) * rx, y + Math.sin(a) * ry + 2, h * leap(i) * k, i]); }
  fireGroup(ctx, L, p, 14);
}

// ---------------- an explosion: white flash, a ball of fire tearing open, then smoke
const BN = 12;
function blastPic(r, v) {
  const S = r * 2 + 9, H = Math.round(r * 2.1) + 9, cx = (S - 1) / 2, cy = H - r * 0.85 - 4, cell = Math.max(3, r / 2.6);
  return heat('b' + r + ',' + v, S, H, BN, (x, y, f) => {
    const k = f / (BN - 1), dx = x - cx, dy = (y - cy + k * k * r * 0.35) / 0.8, a = Math.atan2(dy, dx), q = 1 - Math.pow(1 - Math.min(1, k * 1.25), 3);
    const lump = 0.84 + 0.2 * Math.sin(a * 5 + v * 2) * Math.sin(a * 3 + v) + 0.08 * Math.sin(a * 9 + v * 5), R = r * (0.3 + 0.7 * q) * lump, d = Math.hypot(dx, dy) / R; if (d > 1) return 0;
    if (f === 0) return d < 0.75 ? 5 : 4;
    const n = noise(x / cell, y / cell + k * 1.6, 0, v + 3) * 0.65 + noise(x / cell * 2.1, y / cell * 2.1 + k * 3, 0, v + 8) * 0.35, hole = k < 0.2 ? 0 : (k - 0.2) * 1.12;
    if (n < hole * (0.55 + 0.6 * (1 - d) + 0.25)) return 0; // (it tears open, the middle first)
    return Math.max(1, step(1.22 - k * 1.1 - d * 0.6 + (n - 0.5) * 1.0, [-9, 0.12, 0.36, 0.62, 0.88]));
  });
}
export function fireBlast(ctx, x, y, r, k, p, seed = 0) {
  if (k >= 1) return; r = Math.max(6, Math.round(r / 4) * 4); const o = blastPic(r, Math.abs(Math.round(seed)) % 3), f = Math.min(BN - 1, Math.floor(k * BN));
  ctx.drawImage(dyed(o, ramp(p), 0), f * o.w, 0, o.w, o.h, Math.round(x - o.w / 2), Math.round(y + r * 0.85 + 4 - o.h), o.w, o.h);
}

// ---------------- a ball of fire in flight, its tail streaming behind it (drawn for 24 directions, so it's never turned)
function boltPic(r, d) {
  const L = Math.round(r * 5), S = (L + 4) * 2 + 1, c = L + 4, a = d / 24 * TAU, ca = Math.cos(a), sa = Math.sin(a), cell = Math.max(2, r * 0.8);
  return heat('m' + r + ',' + d, S, S, 6, (x, y, f) => {
    const dx = x - c, dy = y - c, u = dx * ca + dy * sa, v = -dx * sa + dy * ca, T = f / 6; if (u > r + 1 || u < -L) return 0;
    const back = Math.max(0, -u / L), wag = Math.sin(TAU * (T + back * 1.2)) * r * 0.45 * back, hw = u > 0 ? Math.sqrt(Math.max(0, r * r - u * u)) + 0.3 : r * Math.pow(1 - back, 0.8) + 0.2, e = 1 - Math.abs(v - wag) / hw; if (e <= 0) return 0;
    const n = noise(v / cell + 5, u / cell + T * 3, 3, 2);
    return step(e * 0.75 + 0.5 - back * 0.95 + (n - 0.5) * (0.15 + back * 1.3), [0.06, 0.25, 0.46, 0.7, 0.95]);
  });
}
export function fireBolt(ctx, x, y, rot, r, p, ph = 0) {
  r = Math.max(2, Math.round(r)); const o = boltPic(r, ((Math.round(rot / TAU * 24) % 24) + 24) % 24), c = (o.w - 1) / 2;
  ctx.drawImage(dyed(o, ramp(p), 0), Math.floor(G.t * 18 + ph) % 6 * o.w, 0, o.w, o.h, Math.round(x) - c, Math.round(y) - c, o.w, o.h);
}

// ---------------- fire being breathed: puffs rolling out along a cone, hot at the mouth, dark and torn at the end
const PUFF = [2, 3, 4, 5, 6, 8, 10, 12];
function puffPic(r, cool, v) {
  const S = r * 2 + 3, c = r + 1, cell = Math.max(2, r / 1.8);
  return heat('p' + r + ',' + cool + ',' + v, S, S, 1, (x, y) => { const d = Math.hypot(x - c, y - c) / (r + 0.3); if (d > 1) return 0; const n = noise(x / cell, y / cell, 0, v * 5 + cool); return step(1.25 - d * 0.75 - cool * 0.17 + (n - 0.5) * 1.1, [0.15 + cool * 0.06, 0.36, 0.55, 0.74, 0.92]); });
}
export function fireCone(ctx, x, y, a, half, len, p, k = 1) { // k: how far it has got (0..1)
  const R = ramp(p), L = [], n = 46;
  for (let i = 0; i < n; i++) {
    const u = (h2(i, 1, 3) + G.t * 1.9) % 1, wave = Math.floor(h2(i, 1, 3) + G.t * 1.9); if (u > k) continue; const b = a + (h2(i, wave % 97, 5) - 0.5) * 2 * half * 0.92, d = 6 + u * (len - 8), s = size(PUFF, 2.5 + Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.62) * 7);
    const o = puffPic(s, Math.min(4, Math.floor(u * 5)), i % 3); L.push([o, Math.round(x + Math.cos(b) * d - s - 1), Math.round(y + Math.sin(b) * d * 0.65 - u * u * 6 - s - 1)]);
  }
  for (let lv = 1; lv <= 5; lv++) for (const [o, X, Y] of L) ctx.drawImage(dyed(o, R, lv), X, Y);
}

// ---------------- the burnt floor under a fire: soot with a ragged edge and a few embers glowing in it. k: 1 fresh, 0 gone

export function burntFloor(ctx, x, y, r, k, p, seed = 0) {
  if (k <= 0) return; r = Math.max(4, Math.round(r / 2) * 2); const v = Math.abs(Math.round(seed)) % 3, key = 'g' + r + ',' + v + ramp(p).key; let c = DYED.get(key);
  if (!c) {
    const w = r * 2 + 3, h = Math.round(r * 1.1) + 3; c = canvas(w * 3, h); const g = c.getContext('2d'), R = ramp(p);
    for (let Y = 0; Y < h; Y++) for (let X = 0; X < w; X++) {
      const d = Math.hypot(X - r - 1, (Y - h / 2 + 0.5) / 0.55) / r + (noise(X / 3.2, Y / 2.4, 0, v) - 0.5) * 0.55; if (d > 0.92) continue;
      const n = noise(X / 2.2, Y / 1.7, 0, v + 20);
      for (let f = 0; f < 3; f++) { const hot = n > 0.72 && d < 0.75, col = hot ? R[n > 0.84 && (X + f) % 3 ? 2 : 1] : d < 0.55 ? '#120c12' : '#1d141a'; if (f === 2 && hot && n < 0.8) g.fillStyle = R[0]; else g.fillStyle = col; g.fillRect(f * w + X, Y, 1, 1); }
    }
    DYED.set(key, c);
  }
  const w = c.width / 3, a = ctx.globalAlpha; ctx.globalAlpha = a * Math.min(0.85, k); ctx.drawImage(c, Math.floor(G.t * 5 + seed) % 3 * w, 0, w, c.height, Math.round(x - w / 2), Math.round(y - c.height / 2), w, c.height); ctx.globalAlpha = a;
}

// The names the rest of the game uses for painted fire (fx_art.js hands them over). Answers false when it isn't fire.
export function drawFire(ctx, name, p, f, x, y, o) {
  const s = o?.s ?? 1, a = Math.max(0, Math.min(1, o?.a ?? 1)), ph = o?.ph ?? 0;
  switch (name) {
    case 'flame': flameAt(ctx, x, y + 1, 44 * s * (0.35 + 0.65 * a), p, ph + (o?.flip ? 1 : 0)); return true;
    case 'campfire': { const h = 40 * s; fireGroup(ctx, [[x - h * 0.28, y + 1, h * 0.6, 1], [x + h * 0.3, y + 1, h * 0.7, 2], [x, y + 2, h, 3], [x - h * 0.1, y + 3, h * 0.55, 5]], p); return true; }
    case 'firebolt': fireBolt(ctx, x, y, (o?.rot || 0) + (o?.flip ? Math.PI : 0), 6.5 * s, p, ph); return true;
    case 'flamering': { const r = 28 * s; fireRing(ctx, x, y, r, r * (o?.sy ?? 0.6), 0, TAU, 9, p, 0.6 + 0.4 * a); return true; }
    case 'blast': fireBlast(ctx, x, y, 45 * s, (f + 0.5) / 12, p, x + y); return true;
  }
  return false;
}
