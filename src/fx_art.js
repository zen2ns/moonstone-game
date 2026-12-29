// The painted effects. assets/art/fx.png holds every blast, slash, flame, orb and ring once, in greys, 12 frames each
// (listed in fx_data.js). Here a grey becomes a colour: dark grey = the effect's dark shade, white = its hottest one, so
// the same fire is orange for Ember, blue for ghost-fire and violet for the Moon.
// assets/art/items.png holds the painted small things (coins, arrows, traps, merchants...).
// Until the pictures have loaded (or if they're missing) every function here answers false and the old shapes are drawn.
import { picture } from './pictures.js';
import { G, TAU } from './state.js';
import { readable, cutFrom, pixels } from './pixels.js';
import { crisp } from './view.js';
import { drawTurned } from './turn.js';
import { FXS, ITS } from './fx_data.js';
import { drawFire, fireRing } from './fire.js';

export const FA = { on: false, items: false, v: 0 };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
let grey = null, greyW = 0; const ITEM = {}; // grey: how bright and how solid every pixel of the effects sheet is (read once, so colouring an effect later is quick)

function unspeck(c) { // keeps only the biggest piece of a picture (the rocks were painted with bits flying off them)
  const x = c.getContext('2d'), w = c.width, D = x.getImageData(0, 0, w, c.height), d = D.data, id = new Int16Array(d.length / 4), size = [0];
  for (let s = 0; s < id.length; s++) if (d[s * 4 + 3] && !id[s]) {
    const k = size.push(0) - 1, q = [s]; id[s] = k;
    while (q.length) { const p = q.pop(), X = p % w; size[k]++; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = p + a + b * w; if (X + a < 0 || X + a >= w || o < 0 || o >= id.length || !d[o * 4 + 3] || id[o]) continue; id[o] = k; q.push(o); } }
  }
  const big = size.indexOf(Math.max(...size)); for (let s = 0; s < id.length; s++) if (id[s] !== big) d[s * 4 + 3] = 0;
  x.putImageData(D, 0, 0);
}
export function loadFxArt() {
  picture('assets/art/fx.png', a => {
    const c = canvas(a.width, a.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(a, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data, n = d.length / 4, src = new Uint32Array(d.buffer), out = new Uint16Array(n); for (let i = 0; i < n; i++) { const v = src[i]; out[i] = (v & 255) | (v >>> 16 & 0xff00); } grey = new Uint8Array(out.buffer); greyW = c.width; // (whole dots at a time: 5 million of them)
    FA.on = true; FA.v++;
  });
  picture('assets/art/items.png', b => {
    const sheet = readable(b);
    for (const [n, [x, y, w, h]] of Object.entries(ITS)) { const c = canvas(w, h); c.getContext('2d').drawImage(b, x, y, w, h, 0, 0, w, h); if (n === 'rock' || n === 'gemrock') unspeck(c); else cutFrom(c, sheet, x, y); ITEM[n] = c; }
    FA.items = true; FA.v++; G.repaint?.(); // (the floors have some of these lying on them)
  });
}

// ---------------- colours
const rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const css = c => 'rgb(' + c.map(v => Math.round(v)).join(',') + ')';
const LUTS = new Map();
// p: one colour '#rrggbb', or { dark, mid, light }
export const palKey = p => typeof p === 'string' ? p : p.dark + p.mid + p.light;
function lut(p) {
  const key = palKey(p); let L = LUTS.get(key); if (L) return L;
  const one = typeof p === 'string', M = rgb(one ? p : p.mid), D = one ? mix(M, [18, 10, 32], 0.6) : rgb(p.dark), H = one ? mix(M, [255, 255, 255], 0.55) : rgb(p.light);
  const at = [[0, mix(D, [12, 8, 22], 0.55)], [28, mix(D, [12, 8, 22], 0.35)], [72, D], [116, mix(D, M, 0.6)], [160, M], [204, H], [248, mix(H, [255, 255, 255], 0.75)], [256, [255, 255, 255]]];
  const T = new Uint8Array(768);
  for (let v = 0, i = 0; v < 256; v++) { while (v > at[i + 1][0]) i++; const c = mix(at[i][1], at[i + 1][1], (v - at[i][0]) / (at[i + 1][0] - at[i][0])); T.set(c.map(Math.round), v * 3); }
  L = { T, key, css: [css(D), css(M), css(H), css(at[6][1])] }; LUTS.set(key, L); return L;
}
export const shades = p => lut(p).css; // [dark, mid, light, hottest]

// one effect in one colour: all 12 frames side by side (the least used are forgotten when there are many)
const STRIPS = new Map();
function strip(name, p) {
  const L = lut(p), key = name + L.key; let s = STRIPS.get(key);
  if (s) { s.at = G.t; return s.c; }
  const [x, y, w, h] = FXS[name], c = canvas(w * 12, h), g = c.getContext('2d'), im = g.createImageData(w * 12, h), d = im.data, T = L.T;
  for (let Y = 0, i = 0; Y < h; Y++) for (let X = 0, j = ((y + Y) * greyW + x) * 2; X < w * 12; X++, i += 4, j += 2) if (grey[j + 1]) { const v = grey[j] * 3; d[i] = T[v]; d[i + 1] = T[v + 1]; d[i + 2] = T[v + 2]; d[i + 3] = grey[j + 1]; }
  g.putImageData(im, 0, 0);
  if (STRIPS.size > 220) { let old = null, t = 1e9; for (const [k, q] of STRIPS) if (q.at < t) { t = q.at; old = k; } STRIPS.delete(old); }
  STRIPS.set(key, { c, at: G.t }); return c;
}

// ---------------- drawing one frame. o: s size, sy squash (0.6 = lying on the floor), rot, flip, a opacity
export function fxAt(ctx, name, p, f, x, y, o) {
  if (!FA.on) return false; if (drawFire(ctx, name, p, f, x, y, o)) return true; // (fire is drawn its own way: fire.js)
  const c = strip(name, p), [, , w, h, ax, ay] = FXS[name], s = o?.s ?? 1, sy = s * (o?.sy ?? 1), a0 = ctx.globalAlpha;
  f = f < 0 ? 0 : f > 11 ? 11 : Math.floor(f); if (o?.a != null) ctx.globalAlpha = a0 * Math.max(0, Math.min(1, o.a));
  if (!o?.rot && !o?.flip) { ctx.drawImage(c, f * w, 0, w, h, Math.round((x - ax * s) * 2) / 2, Math.round((y - ay * sy) * 2) / 2, w * s, h * sy); ctx.globalAlpha = a0; return true; }
  ctx.save(); ctx.translate(Math.round(x * 2) / 2, Math.round(y * 2) / 2); if (o.sy && o.sy !== 1) ctx.scale(1, o.sy); if (o.rot) ctx.rotate(o.rot); if (o.flip) ctx.scale(-1, 1);
  ctx.drawImage(c, f * w, 0, w, h, -ax * s, -ay * s, w * s, h * s); ctx.restore(); ctx.globalAlpha = a0; return true;
}
export const fxLoop = (ctx, name, p, x, y, o) => fxAt(ctx, name, p, Math.floor((G.t * (o?.fps ?? 12) + (o?.ph ?? 0)) % 12), x, y, o);
export const fxOnce = (ctx, name, p, k, x, y, o) => fxAt(ctx, name, p, Math.min(11, k * 12), x, y, o);
// play an effect once at a spot. Everyone in co-op sees it (it travels like the rings do, net.js). g: on the floor
export function playFx(name, x, y, p, o = {}) { if (!FA.on) return false; G.fxs.push({ n: name, x, y, p, t: 0, life: 0.6, ...o }); return true; }
export function updateFxs(dt) { if (!G.fxs.length) return; for (const f of G.fxs) f.t += dt; G.fxs = G.fxs.filter(f => f.t < f.life); if (G.fxs.length > 160) G.fxs.splice(0, G.fxs.length - 160); }
export function drawFxs(ctx, floor) { for (const f of G.fxs) if (!!f.g === floor && f.t >= 0) fxOnce(ctx, f.n, f.p, f.t / f.life, f.x, f.y, f); }

// a ring spreading on the floor (or standing, sy 1), r pixels wide, k 0..1 of its life
const SHOCK_R = [15, 25, 34, 43, 50, 57, 62, 66, 69, 69, 69, 69];
export function fxRing(ctx, p, x, y, r, k, a = 1, sy = 0.6) {
  if (!FA.on || r < 1) return false;
  if (r < 9) { pixRing(ctx, x, y, r, r * sy, shades(p)[2], a * (1 - k)); return true; }
  const f = Math.min(9, Math.floor(1 + k * 9)); return fxAt(ctx, 'shock', p, f, x, y, { s: r / SHOCK_R[f], sy, a });
}

// ---------------- pixel lines and rings (no smooth edges)
export function pixRing(ctx, x, y, rx, ry, col, a = 1, w = 1, gap = 0, turn = 0) { // gap: leave out bits, so it looks like chalk marks
  const n = Math.max(10, Math.ceil(rx * 6.3)), a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * a; ctx.fillStyle = col; let lx = 1e9, ly;
  for (let i = 0; i < n; i++) { if (gap && Math.floor(i / n * gap * 2) % 2) continue; const q = i / n * TAU + turn, X = Math.round(x + Math.cos(q) * rx), Y = Math.round(y + Math.sin(q) * ry); if (X === lx && Y === ly) continue; ctx.fillRect(X, Y, w, w); lx = X; ly = Y; }
  ctx.globalAlpha = a0;
}
export function pixLine(ctx, x0, y0, x1, y1, col, w = 1) {
  ctx.fillStyle = col; const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))), o = (w - 1) / 2;
  for (let i = 0; i <= n; i++) ctx.fillRect(Math.round(x0 + (x1 - x0) * i / n - o), Math.round(y0 + (y1 - y0) * i / n - o), w, w);
}
// lightning through these points: a dark edge, a coloured body, a white core, and forks
export function fxBolt(ctx, path, p, w = 1) {
  if (!FA.on) return false;
  const c = shades(p), a0 = ctx.globalAlpha;
  const run = (col, lw) => { for (let i = 1; i < path.length; i++) pixLine(ctx, path[i - 1][0], path[i - 1][1], path[i][0], path[i][1], col, lw); };
  ctx.globalAlpha = a0 * 0.45; run(c[0], w + 4); ctx.globalAlpha = a0; run(c[1], w + 2); run(c[2], w + 1); run('#ffffff', Math.max(1, w));
  for (let i = 1; i < path.length - 1; i += 3) { const [x, y] = path[i], q = Math.random() * TAU, l = 4 + Math.random() * 7, mx = x + Math.cos(q) * l * 0.5 + (Math.random() - 0.5) * 4, my = y + Math.sin(q) * l * 0.5; pixLine(ctx, x, y, mx, my, c[2]); pixLine(ctx, mx, my, x + Math.cos(q) * l, y + Math.sin(q) * l, c[1]); }
  return true;
}
// a beam: bands of light with streaks racing along it
export function fxBeam(ctx, x0, y0, x1, y1, w, p, a = 1) {
  if (!FA.on) return false;
  const c = shades(p), L = Math.hypot(x1 - x0, y1 - y0), a0 = ctx.globalAlpha; if (L < 1) return true;
  ctx.save(); ctx.translate(Math.round(x0), Math.round(y0)); ctx.rotate(Math.atan2(y1 - y0, x1 - x0));
  const W = Math.max(1, Math.round(w)), seg = 6, t = Math.floor(G.t * 24);
  for (let i = 0; i < L; i += seg) {
    const s = Math.min(seg, L - i), n = (Math.sin((i / seg + t) * 12.9898) * 43758.5) % 1, j = Math.abs(n) > 0.6 ? 1 : 0;
    ctx.globalAlpha = a0 * a * 0.3; ctx.fillStyle = c[0]; ctx.fillRect(i, -W - 2 - j, s, W * 2 + 4 + j * 2);
    ctx.globalAlpha = a0 * a; ctx.fillStyle = c[1]; ctx.fillRect(i, -W - j, s, W * 2 + j * 2);
    const lt = W > 6 ? W * 0.42 : W * 0.6; ctx.fillStyle = c[2]; ctx.fillRect(i, -Math.max(1, lt), s, Math.max(1, lt) * 2);
    const wh = W > 6 ? W * 0.16 : W * 0.3; ctx.fillStyle = '#ffffff'; ctx.fillRect(i, -Math.max(0.5, wh), s, Math.max(1, wh * 2));
  }
  ctx.fillStyle = c[3]; for (let i = 0; i < L / 26; i++) { const q = ((i * 37 + G.t * 420) % L), o = ((i * 5) % 3 - 1) * (W + 2); ctx.fillRect(q, Math.round(o), 5, 1); }
  ctx.restore(); ctx.globalAlpha = a0; return true;
}

// ---------------- sword swings, painted pixel by pixel along the exact arc the blade cuts: streaks of light that thin
// out toward the tail, white hot at the leading edge
let slashC = null, slashG = null, slashI = null;
export function fxSlash(ctx, cx, cy, R, tail, head, w, p, fade, wild = 0) {
  if (!FA.on) return false;
  const span = head - tail, dir = span < 0 ? -1 : 1, len = Math.abs(span); if (len < 0.03 || fade <= 0) return true;
  const S = Math.ceil(R + 5), N = S * 2 + 1; if (!slashC || slashC.width < N) { slashC = canvas(N, N); slashG = slashC.getContext('2d', { willReadFrequently: true }); slashI = slashG.createImageData(N, N); }
  const M = slashC.width, d = slashI.data, T = lut(p).T; d.fill(0);
  for (let y = -S; y <= S; y++) for (let x = -S; x <= S; x++) {
    const r = Math.hypot(x, y); if (r > R + 4 || r < R - w - 3) continue;
    let u = ((Math.atan2(y, x) - tail) * dir) % TAU; if (u < 0) u += TAU; if (u > len) continue; u /= len;
    const th = w * Math.sin(Math.PI * Math.pow(u, 0.72)), k = (R - r) / Math.max(0.6, th); // 0 at the outer edge, 1 at the inner
    const line = Math.floor(R - r + 8), n = Math.abs(Math.sin(line * 91.7 + 3) * 437.5) % 1; // each streak has its own length
    if (k > 1 || k < -0.12 - wild * 0.1 * n) continue;
    if (u < n * 0.45 * (0.3 + Math.max(0, k))) continue;
    let v = 250 - Math.max(0, k) * 190 + (u - 0.6) * 70 - n * 34; if (k < 0.05) v = 150 + u * 90; if (k > 0.8) v = 70;
    v = Math.max(20, Math.min(252, Math.round(v / 44) * 44)); const i = ((y + S) * M + x + S) * 4;
    d[i] = T[v * 3]; d[i + 1] = T[v * 3 + 1]; d[i + 2] = T[v * 3 + 2]; d[i + 3] = 255 * Math.min(1, fade * (k > 0.6 ? 0.75 : 1));
  }
  slashG.putImageData(slashI, 0, 0); ctx.drawImage(slashC, 0, 0, N, N, Math.round(cx) - S, Math.round(cy) - S, N, N); return true;
}

// ---------------- danger marks on the floor: hatched red ground inside an outline. Same shapes and sizes as
// the attack itself, filling in as it gets closer.
let hatch = null;
function hatching(ctx) {
  if (hatch) return hatch;
  const c = canvas(8, 8), x = c.getContext('2d'); x.fillStyle = 'rgba(190,24,30,0.62)'; x.fillRect(0, 0, 8, 8);
  x.fillStyle = 'rgba(255,84,52,0.95)'; for (let i = 0; i < 8; i++) x.fillRect(i, 7 - i, 1, 1); x.fillStyle = 'rgba(255,150,90,0.7)'; x.fillRect(2, 2, 1, 1);
  return (hatch = ctx.createPattern(c, 'repeat'));
}
export function warnFill(ctx, k, a = 1) { ctx.globalAlpha = (0.22 + k * 0.4) * a; ctx.fillStyle = hatching(ctx); ctx.fill(); ctx.globalAlpha = 1; }
const WARN = { dark: '#4a0a12', mid: '#e8382a', light: '#ffb070' }, HOT = { dark: '#7a0a10', mid: '#ff2a1a', light: '#ffe0b0' };
export const warnPal = k => (k > 0.82 ? HOT : WARN);
export function warnCircle(ctx, x, y, rx, ry, k, magic = false) { // magic: a spell, so there's a magic circle in it. Leaps, slams, bites and falling rocks are plain
  if (!FA.on) return false;
  k = Math.max(0, Math.min(1, k)); const P = warnPal(k), c = shades(P);
  ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx * k), Math.max(0.1, ry * k), 0, 0, TAU); warnFill(ctx, k);
  if (magic && rx > 34) fxLoop(ctx, 'rune', P, x, y, { s: rx / 61, sy: ry / rx, a: 0.4 + 0.35 * k }); else if (magic && rx > 12) fxLoop(ctx, 'sigil', P, x, y, { s: rx / 30, sy: ry / rx, a: 0.45 + 0.4 * k });
  pixRing(ctx, x, y, rx, ry, c[0], 0.8, 2); pixRing(ctx, x, y, rx, ry, c[1], 1, 1); pixRing(ctx, x, y, rx, ry, c[2], 1, 1, Math.max(6, Math.round(rx / 4)), G.t * 1.2);
  return true;
}
export function warnRect(ctx, x, y, a, len, w, k) {
  if (!FA.on) return false;
  k = Math.max(0, Math.min(1, k)); const c = shades(warnPal(k));
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.beginPath(); ctx.rect(0, -w / 2, len * k, w); warnFill(ctx, k);
  ctx.globalAlpha = 0.9; ctx.fillStyle = c[0]; ctx.fillRect(0, -w / 2 - 1, len, 2); ctx.fillRect(0, w / 2 - 1, len, 2);
  ctx.fillStyle = c[1]; ctx.fillRect(0, -w / 2, len, 1); ctx.fillRect(0, w / 2 - 1, len, 1); ctx.fillRect(len - 1, -w / 2, 1, w);
  ctx.fillStyle = c[2]; const h = Math.min(6, w * 0.3); for (let i = 0; i * 16 + 6 < len; i++) { const X = i * 16 + (G.t * 40) % 16; if (X > len - 4) continue; ctx.globalAlpha = X < len * k ? 0.95 : 0.4; for (let j = 0; j <= h; j++) { ctx.fillRect(X - j, -j, 2, 1); ctx.fillRect(X - j, j, 2, 1); } } // arrowheads running along it
  ctx.restore(); ctx.globalAlpha = 1; return true;
}
export function warnWedge(ctx, x, y, a, half, R, k, sq = 0.62) {
  if (!FA.on) return false;
  k = Math.max(0, Math.min(1, k)); const c = shades(warnPal(k));
  ctx.beginPath(); ctx.moveTo(x, y); ctx.ellipse(x, y, Math.max(0.1, R * k), Math.max(0.1, R * sq * k), 0, a - half, a + half); ctx.closePath(); warnFill(ctx, k);
  ctx.globalAlpha = 0.95; const n = Math.ceil(R * half * 2.2);
  for (let i = 0; i <= n; i++) { const q = a - half + i / n * half * 2, X = Math.round(x + Math.cos(q) * R), Y = Math.round(y + Math.sin(q) * R * sq); ctx.fillStyle = Math.floor(i / 5 + G.t * 3) % 2 ? c[2] : c[1]; ctx.fillRect(X, Y, 1, 1); ctx.fillStyle = c[0]; ctx.fillRect(X, Y + 1, 1, 1); }
  for (const q of [a - half, a + half]) pixLine(ctx, x + Math.cos(q) * R * 0.15, y + Math.sin(q) * R * sq * 0.15, x + Math.cos(q) * R, y + Math.sin(q) * R * sq, c[1]);
  ctx.globalAlpha = 1; return true;
}
export function warnShots(ctx, x, y, a, len, k) { // where a shot will fly: a row of little chevrons
  if (!FA.on) return false;
  const c = shades(warnPal(k)), ca = Math.cos(a), sa = Math.sin(a), L = len * k;
  for (let d = 6 + (G.t * 30) % 9; d < L; d += 9) { ctx.globalAlpha = 0.4 + 0.5 * k; const X = x + ca * d, Y = y + sa * d; for (const s of [-1, 1]) { pixLine(ctx, X, Y, X - ca * 3 - sa * s * 2.5, Y - sa * 3 + ca * s * 2.5, c[1]); } ctx.fillStyle = c[2]; ctx.fillRect(Math.round(X), Math.round(Y), 1, 1); }
  ctx.globalAlpha = 1; return true;
}

// ---------------- painted things
export const item = n => ITEM[n];
const DYED = {};
export function dyed(n, col, a) { const k = n + col + a; if (DYED[k] || !ITEM[n]) return DYED[k] || null; const s = ITEM[n], c = canvas(s.width, s.height), im = new ImageData(new Uint8ClampedArray(pixels(s)), c.width, c.height), d = im.data, C = rgb(col);
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) for (let j = 0; j < 3; j++) d[i + j] += (C[j] - d[i + j]) * a;
  c.getContext('2d').putImageData(im, 0, 0); c._dots = d; return (DYED[k] = c); }
const even = s => { const q = crisp(s); return Math.abs(q - s) <= s * 0.2 ? q : s; }; // whole dots per pixel, unless that would change its size too much
export function itemAt(ctx, n, x, y, o) { // centred on x,y (turn: ctx itself is turned)
  const im = o?.dye ? dyed(n, o.dye, o.dyeA ?? 0.4) : ITEM[n]; if (!im) return false;
  const s = o?.fit ? o.s : even(o?.s ?? 1), a0 = ctx.globalAlpha; if (o?.a != null) ctx.globalAlpha = a0 * o.a;
  if (!o?.rot && !o?.flip && !o?.turn) { ctx.drawImage(im, Math.round(x - im.width * s / 2), Math.round(y - im.height * s / 2), im.width * s, im.height * s); ctx.globalAlpha = a0; return true; }
  ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.scale(s, s); drawTurned(ctx, im, im.width / 2, im.height / 2, (o.rot || 0) + (o.flip ? Math.PI : 0), !!o.flip); ctx.restore(); ctx.globalAlpha = a0; return true;
}
export function itemOn(ctx, n, x, y, o) { // standing on x,y
  const im = ITEM[n]; if (!im) return false; const s = o?.s ?? 1; return itemAt(ctx, n, x, y - im.height * s / 2 + 1, o);
}
// tall ones fade while your knight stands behind them
export function itemTall(ctx, n, x, y, o) {
  const im = ITEM[n]; if (!im) return false; const p = G.me || G.player, hid = p && p.y < y - 2 && p.y > y - im.height + 6 && Math.abs(p.x - x) < im.width / 2;
  if (hid) ctx.globalAlpha *= 0.5; itemOn(ctx, n, x, y, o); if (hid) ctx.globalAlpha = 1; return true;
}
// the top part of a thing coming up out of the floor (k 0..1)
export function itemRise(ctx, n, x, y, k, o) {
  const im = o?.dye ? dyed(n, o.dye, o.dyeA ?? 0.4) : ITEM[n]; if (!im) return false; const s = o?.s ?? 1, h = Math.round(im.height * Math.max(0, Math.min(1, k))); if (h < 1) return true;
  ctx.save(); ctx.translate(Math.round(x), Math.round(y) + 1); if (o?.flip) ctx.scale(-1, 1); ctx.drawImage(im, 0, 0, im.width, h, -im.width * s / 2, -h * s, im.width * s, h * s); ctx.restore(); return true;
}
// a monster's swing: sweeps across the arc it hits. k 0..1
export function fxSwipe(ctx, x, y, a, half, R, sq, k, w, p, dir = 1) {
  if (!FA.on) return false; if (k >= 1) return true;
  const h = Math.min(1, k * 2.4); ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.scale(1, sq);
  fxSlash(ctx, 0, 0, R, a - half * dir, a + (h * 2 - 1) * half * dir, w, p, Math.min(1, (1 - k) * 1.8), 0.5); ctx.restore(); return true;
}
// a wave rolling out along the floor, from angle a0 to a1: a band with flames, ice or water standing on it
const CREST = { flame: [0.3, 0, 12], darkfire: [0.2, 0, 12], icespike: [0.34, 3, 3], splash: [0.24, 2, 4], earthspike: [0.24, 3, 3], thornspikes: [0.7] };
export function fxCrest(ctx, kind, p, x, y, i, s = 1) {
  const c = CREST[kind]; if (c.length === 1) return itemOn(ctx, kind, x, y + 2, { s: c[0] * s, flip: i % 2 });
  return fxAt(ctx, kind, p, c[1] + Math.floor(G.t * 16 + i * 5) % c[2], x, y, { s: c[0] * s * (0.85 + 0.3 * Math.abs(Math.sin(i * 2.7))), flip: i % 2 === 1 });
}
export function fxWave(ctx, x, y, R, ry, a0, a1, p, kind, f = 1) {
  if (!FA.on) return false; if (f <= 0 || R < 1) return true;
  if (kind === 'flame') { fireRing(ctx, x, y, R, ry, a0, a1, 15, p, 0.45 + 0.55 * Math.min(1, f)); return true; }
  const c = shades(p), g = ctx.globalAlpha, n = Math.max(6, Math.ceil(R * Math.abs(a1 - a0)));
  for (const [w, col, al, o] of [[9, c[0], 0.35, 0], [5, c[0], 0.8, 0], [3, c[1], 1, 0], [1, c[2], 1, 1]]) { ctx.globalAlpha = g * al * f; ctx.fillStyle = col; for (let i = 0; i <= n; i += w > 4 ? 3 : 1) { const q = a0 + (a1 - a0) * i / n; ctx.fillRect(Math.round(x + Math.cos(q) * (R - o) - w / 2), Math.round(y + Math.sin(q) * (ry - o) - w / 2), w, w); } }
  ctx.globalAlpha = g * f; const m = Math.max(3, Math.round(R * Math.abs(a1 - a0) / 13)), L = [];
  for (let i = 0; i <= m; i++) { const q = a0 + (a1 - a0) * i / m; L.push([x + Math.cos(q) * R, y + Math.sin(q) * ry, i]); }
  L.sort((u, v) => u[1] - v[1]); for (const [X, Y, i] of L) fxCrest(ctx, kind, p, X, Y, i); ctx.globalAlpha = g; return true;
}
export const hatchFill = ctx => hatching(ctx);
// where something will travel: little arrowheads running along the path
export function warnTrail(ctx, pts, k, a = 1) {
  if (!FA.on) return false; const c = shades(warnPal(k)); let left = (G.t * 34) % 10; ctx.globalAlpha = (0.45 + 0.5 * k) * a;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], dx = pts[i][0] - x0, dy = pts[i][1] - y0, l = Math.hypot(dx, dy); if (l < 0.5) continue; const u = dx / l, v = dy / l;
    for (; left < l; left += 10) { const X = x0 + u * left, Y = y0 + v * left; for (const s of [-1, 1]) pixLine(ctx, X, Y, X - u * 3 - v * s * 3, Y - v * 3 + u * s * 3, c[1]); ctx.fillStyle = c[2]; ctx.fillRect(Math.round(X), Math.round(Y), 1, 1); } left -= l;
  }
  ctx.globalAlpha = 1; return true;
}
