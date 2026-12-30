// The title screen's scene: your knight (what you really wear and carry) on a cliff under the broken Moon.
// Everything is drawn in layers, back to front, so clouds drift, the Moon's pieces float and the view leans a little with
// your mouse. main.js calls drawTitle() while there's no level; the buttons are plain HTML on top (index.html, #menu).

import { picture } from './pictures.js';
import { G, TAU, clamp } from './state.js';
import { ctxRun } from './net.js';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const pic = {};
for (const n of ['moon', 'land', 'cliff', 'logo', 'cloud0', 'cloud2', 'cloud4', 'cloud5', 'cloud7']) picture(`assets/title/${n}.png`, im => { pic[n] = prepare[n] ? prepare[n](im) : im; }, true);

const readable = im => { const c = canvas(im.width, im.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); return [c, x, x.getImageData(0, 0, c.width, c.height)]; };
const prepare = {
  // the Moon and each loose piece of it, as separate pictures
  moon(im) {
    const [c, , D] = readable(im), w = c.width, h = c.height, d = D.data, id = new Int32Array(w * h), parts = [];
    // its black outline would make it look like a sticker on the sky: the outermost dark dots take on the colour of moonlight
    const clear = (x, y) => x < 0 || y < 0 || x >= w || y >= h || !d[(y * w + x) * 4 + 3], edge = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (d[i + 3] && d[i] + d[i + 1] + d[i + 2] < 260 && (clear(x - 1, y) || clear(x + 1, y) || clear(x, y - 1) || clear(x, y + 1))) edge.push(i); }
    for (const i of edge) { d[i] = 126; d[i + 1] = 122; d[i + 2] = 186; }
    for (const i of edge) for (const j of [i - 4, i + 4, i - w * 4, i + w * 4, i - w * 4 - 4, i - w * 4 + 4, i + w * 4 - 4, i + w * 4 + 4]) if (d[j + 3] && d[j] + d[j + 1] + d[j + 2] < 200) { d[j] = 126; d[j + 1] = 122; d[j + 2] = 186; } // (it's two dots thick in places)
    for (let s = 0; s < w * h; s++) {
      if (id[s] || !d[s * 4 + 3]) continue;
      const n = parts.length + 1, todo = [s], p = { n: 0, x: 0, y: 0, D: new ImageData(w, h) }; id[s] = n;
      while (todo.length) { const q = todo.pop(), x = q % w, y = (q / w) | 0; p.n++; p.x += x; p.y += y; for (let k = 0; k < 4; k++) p.D.data[q * 4 + k] = d[q * 4 + k];
        for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const X = x + a, Y = y + b, r = Y * w + X; if (X >= 0 && Y >= 0 && X < w && Y < h && !id[r] && d[r * 4 + 3]) { id[r] = n; todo.push(r); } } }
      p.x /= p.n; p.y /= p.n; p.c = canvas(w, h); p.c.getContext('2d').putImageData(p.D, 0, 0); delete p.D; parts.push(p);
    }
    parts.sort((a, b) => b.n - a.n); parts.w = w; parts.h = h; return parts;
  },
  // the cliff, and its glowing crystals alone (they pulse)
  cliff(im) {
    const [c, , D] = readable(im), g = canvas(c.width, c.height), d = D.data;
    for (let i = 0; i < d.length; i += 4) if (!(d[i + 3] && d[i + 1] > 140 && d[i + 1] - d[i] > 70)) d[i + 3] = 0;
    g.getContext('2d').putImageData(D, 0, 0); return { c, g };
  },
};

// ---------------- the sky: bands of night, dithered into each other, once per window size
const SKY = [[0, 9, 8, 26], [0.22, 16, 14, 44], [0.42, 30, 25, 72], [0.58, 54, 45, 108], [0.72, 92, 78, 150], [0.84, 138, 122, 188], [1, 160, 146, 206]];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
let sky = null, stars = [];
function makeSky(w, h) {
  sky = canvas(w, h); const x = sky.getContext('2d'), D = x.createImageData(w, h), d = D.data, STEPS = 34, at = v => { let i = 0; while (i < SKY.length - 2 && SKY[i + 1][0] < v) i++; const a = SKY[i], b = SKY[i + 1], k = clamp((v - a[0]) / (b[0] - a[0]), 0, 1); return [1, 2, 3].map(j => a[j] + (b[j] - a[j]) * k); };
  const col = Array.from({ length: STEPS + 1 }, (_, i) => at(i / STEPS));
  for (let j = 0; j < h; j++) { const v = Math.min(1, j / (h * 0.86)) * STEPS, b = Math.floor(v); for (let i = 0; i < w; i++) { const q = col[Math.min(STEPS, b + (v - b > (BAYER[(j & 3) * 4 + (i & 3)] + 0.5) / 16 ? 1 : 0))], o = (j * w + i) * 4; d[o] = q[0]; d[o + 1] = q[1]; d[o + 2] = q[2]; d[o + 3] = 255; } }
  x.putImageData(D, 0, 0);
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; // (always the same stars)
  stars = Array.from({ length: Math.round(w * h / 900) }, () => { const y = r() ** 1.6 * h * 0.6; return { x: Math.floor(r() * w), y: Math.floor(y), a: (0.35 + r() * 0.65) * (1 - y / h), sp: 0.6 + r() * 2, ph: r() * TAU, big: r() < 0.06, c: r() < 0.3 ? '#c4f5ff' : r() < 0.5 ? '#e0c8ff' : '#ffffff' }; });
}
const glows = {};
function glow(ctx, x, y, r, rgb, a) {
  const g = glows[rgb] ||= (() => { const c = canvas(128, 128), q = c.getContext('2d'), k = q.createRadialGradient(64, 64, 0, 64, 64, 64); k.addColorStop(0, `rgba(${rgb},1)`); k.addColorStop(0.35, `rgba(${rgb},.42)`); k.addColorStop(0.7, `rgba(${rgb},.1)`); k.addColorStop(1, `rgba(${rgb},0)`); q.fillStyle = k; q.fillRect(0, 0, 128, 128); return c; })();
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.imageSmoothingEnabled = true; ctx.drawImage(g, x - r, y - r, r * 2, r * 2); ctx.restore();
}

// The sky and the valley alone, for the story (story.js).
export function drawNightLand(ctx, w, h, t) {
  w = Math.ceil(w); h = Math.ceil(h); if (!sky || sky.width !== w || sky.height !== h) makeSky(w, h);
  ctx.drawImage(sky, 0, 0);
  for (const q of stars) { ctx.globalAlpha = q.a * (0.65 + 0.35 * Math.sin(t * q.sp + q.ph)); ctx.fillStyle = q.c; ctx.fillRect(q.x, q.y, 1, 1); } ctx.globalAlpha = 1;
  const L = pic.land; if (L) for (let X = Math.round(w / 2 - L.width * 0.8); X < w; X += L.width) ctx.drawImage(L, X, h - L.height + 34);
}

// ---------------- your knight, looking out over the valley. It fades in once we know who you are.
export const TITLE = { ready: false };
let seen = 0;
const KW = 160, KH = 130, body = canvas(KW, KH);
export function paintKnight(ctx, x, y, s, p = G.player, face = -1, a = seen) { // (also every knight in the lobby, facing you: lobby.js)
  // (painted at the screen's own size, so turned weapons stay sharp: turn.js)
  const b = body.getContext('2d'), was = {};
  const pose = { x: KW / 2, y: KH - 30, aim: face < 0 ? Math.PI : Math.PI / 2, lookAng: face < 0 ? Math.PI : Math.PI / 2, face, action: null, blocking: false, moving: false, iframes: 0, flash: 0, dashFlash: 0, landT: 0, state: 'idle', dead: false, fullSize: true };
  for (const k in pose) was[k] = p[k];
  const n = Math.max(1, Math.round(s)); if (body.width !== KW * n) { body.width = KW * n; body.height = KH * n; }
  b.setTransform(n, 0, 0, n, 0, 0); b.globalAlpha = 1; b.globalCompositeOperation = 'source-over'; b.clearRect(0, 0, KW, KH); b.imageSmoothingEnabled = false;
  Object.assign(p, pose); try { ctxRun(p, () => p.draw(b)); } finally { Object.assign(p, was); }
  ctx.globalAlpha = a; ctx.fillStyle = 'rgba(6,4,20,.5)'; for (const [a, l] of [[-3, 7], [-2, 11], [-1, 13], [0, 13], [1, 12], [2, 9], [3, 5]]) ctx.fillRect(x - l, y + a, l * 2, 1);
  ctx.drawImage(body, x - KW / 2, y - (KH - 30), KW, KH);
  ctx.globalAlpha = 1;
}

// ---------------- the whole picture. s = screen dots per art dot, w x h = the view in art dots.
const T = { t: 0, mx: 0, my: 0, up: 0 }, motes = [], CLOUDS = [ // [picture, x, height (of the view), speed, how solid, layer, flipped]
  ['cloud0', 40, 0.17, 1.6, 0.5, 0], ['cloud5', 330, 0.3, 2.1, 0.55, 0, 1], ['cloud7', 210, 0.06, 1.2, 0.4, 0, 1], ['cloud2', 520, 0.12, 1.8, 0.5, 0], ['cloud4', 430, 0.4, 2.4, 0.6, 0],
  ['cloud2', 150, 0.45, 4, 0.9, 1], ['cloud4', 400, 0.33, 3.4, 0.85, 1, 1], ['cloud5', 610, 0.47, 4.4, 0.9, 1], ['cloud7', 20, 0.5, 3.8, 0.8, 1]];
const flips = {}, flipped = n => flips[n] ||= (() => { const p = pic[n], c = canvas(p.width, p.height), x = c.getContext('2d'); x.scale(-1, 1); x.drawImage(p, -p.width, 0); return c; })();
const ease = k => 1 - (1 - clamp(k, 0, 1)) ** 3;

export function drawTitle(ctx, s, w, h, dt, lobby = false) { // (lobby: looking up at the sky, without your knight and the name)
  if (!pic.moon || !pic.land || !pic.cliff) return; // (still loading: black)
  w = Math.ceil(w); h = Math.ceil(h); T.t += dt; const t = T.t, dot = v => Math.round(v * s) / s; // (dot: slow things glide along whole screen dots)
  if (!sky || sky.width !== w || sky.height !== h) makeSky(w, h);
  T.mx += (clamp(G.mouseS.x / w - 0.5, -0.5, 0.5) - T.mx) * Math.min(1, dt * 3); T.my += (clamp(G.mouseS.y / h - 0.5, -0.5, 0.5) - T.my) * Math.min(1, dt * 3);
  T.up += ((lobby ? 1 : 0) - T.up) * Math.min(1, dt * 2.5);
  const rise = 1 - ease(t / 3.2) + T.up * 2.2, shift = (k, down = 0) => [dot(-T.mx * k), dot(-T.my * k * 0.5 + rise * down)]; // (it opens looking at the sky, and settles down onto the cliff)
  ctx.save(); ctx.setTransform(s, 0, 0, s, 0, 0); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 1;
  ctx.drawImage(sky, 0, 0);

  const kx = Math.round(Math.max(w * 0.68, w - 179, 278)), ky = Math.round(Math.max(h * 0.57, h - 119)); // where your knight stands
  const [sx, sy] = shift(3, 4);
  for (const q of stars) { ctx.globalAlpha = q.a * (0.65 + 0.35 * Math.sin(t * q.sp + q.ph)); ctx.fillStyle = q.c; ctx.fillRect(q.x + sx, q.y + sy, 1, 1); if (q.big) { ctx.globalAlpha *= 0.45; ctx.fillRect(q.x - 1 + sx, q.y + sy, 3, 1); ctx.fillRect(q.x + sx, q.y - 1 + sy, 1, 3); } }
  ctx.globalAlpha = 1;
  { const k = (t % 11 - 5) / 0.7, n = Math.floor(t / 11); if (k > 0 && k < 1) { const x0 = w * (0.12 + (n * 0.37 % 0.45)), y0 = h * (0.05 + (n * 0.23 % 0.2)); for (let i = 0; i < 22; i++) { const q = k - i * 0.014; if (q > 0) { ctx.globalAlpha = (1 - i / 22) * Math.sin(k * Math.PI); ctx.fillStyle = '#e8fbff'; ctx.fillRect(Math.round(x0 + q * 90), Math.round(y0 + q * 34), 1, 1); } } ctx.globalAlpha = 1; } } // a falling star

  const clouds = layer => { for (const [n, x, y, sp, a, l, f] of CLOUDS) { if (l !== layer || !pic[n]) continue; const [cx, cy] = shift(l ? 9 : 5, l ? 16 : 8), span = Math.max(w, 600) + 160, X = ((x + t * sp) % span + span) % span - 140; ctx.globalAlpha = a; ctx.drawImage(f ? flipped(n) : pic[n], dot(X) + cx, Math.round(y * h) + cy); } ctx.globalAlpha = 1; };
  const [ox, oy] = shift(5, 10), M = pic.moon, mx = kx + 14 + ox, my = Math.round(ky - 60) + oy;
  glow(ctx, mx, my, 170, '120,130,230', 0.42); glow(ctx, mx, my, 100, '170,200,255', 0.4 + 0.05 * Math.sin(t * 0.8));
  clouds(0);
  M.forEach((p, i) => { const away = i ? 1.5 + 1.5 * Math.sin(t * (0.5 + i * 0.07) + i * 1.9) : 0, dx = p.x - M[0].x, dy = p.y - M[0].y, l = Math.hypot(dx, dy) || 1; ctx.drawImage(p.c, dot(mx - M.w / 2 + dx / l * away), dot(my - M.h / 2 + dy / l * away)); });
  clouds(1);

  const [lx, ly] = shift(12, 26), L = pic.land, x0 = Math.round(kx - 110 - 346), y0 = h - L.height + 34; // (its castle stands left of the cliff)
  for (let i = -1; i < 2; i++) { const X = x0 + i * L.width; if (X > w + 20 || X + L.width < -20) continue; ctx.save(); ctx.translate(X + lx, y0 + ly); if (i) { ctx.translate(L.width, 0); ctx.scale(-1, 1); } ctx.drawImage(L, 0, 0); ctx.restore(); }

  // moonstone dust, rising out of the valley
  while (motes.length < 34) motes.push({ x: Math.random() * w, y: h * (0.4 + Math.random() * 0.7), v: 4 + Math.random() * 9, ph: Math.random() * TAU, a: 0.3 + Math.random() * 0.6, d: 0.4 + Math.random(), life: Math.random() * 8 });
  const dust = near => { for (const m of motes) { if (m.d > 0.9 !== near) continue; const X = m.x + Math.sin(t * 0.7 + m.ph) * 6 + lx * m.d, Y = m.y + ly; ctx.globalAlpha = m.a * Math.min(1, m.life) * clamp((8 - m.life) / 2, 0, 1) * (0.7 + 0.3 * Math.sin(t * 3 + m.ph)); ctx.fillStyle = m.ph < 2 ? '#e0b8ff' : '#a8f0ff'; const z = near ? 2 : 1; ctx.fillRect(dot(X), dot(Y), z, z); } ctx.globalAlpha = 1; };
  for (const m of motes) { m.life += dt; m.y -= m.v * dt; m.x += m.v * 0.5 * dt; if (m.life > 8) { m.life = 0; m.x = Math.random() * w; m.y = h * (0.5 + Math.random() * 0.6); } }
  dust(false);

  const [cx, cy] = shift(18, 44), C = pic.cliff, X = kx - 165 + cx, Y = ky - 72 + cy;
  ctx.drawImage(C.c, X, Y);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.18 + 0.16 * Math.sin(t * 1.4); ctx.drawImage(C.g, X, Y); ctx.restore();
  seen = clamp(seen + (TITLE.ready && !lobby ? dt * 1.6 : -dt * 4), 0, 1); if (seen) { paintKnight(ctx, kx - 14 + cx, ky + cy, s); G.titlePet?.(ctx, kx + 24 + cx, ky + 2 + cy, t, seen); }
  dust(true);

  // darker behind the title and buttons, and around the edges
  const v = ctx.createLinearGradient(0, 0, w * 0.55, 0); v.addColorStop(0, 'rgba(8,6,24,.62)'); v.addColorStop(1, 'rgba(8,6,24,0)'); ctx.fillStyle = v; ctx.globalAlpha = 1 - T.up; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1;
  const u = ctx.createLinearGradient(0, h * 0.7, 0, h); u.addColorStop(0, 'rgba(8,6,24,0)'); u.addColorStop(1, 'rgba(8,6,24,.55)'); ctx.fillStyle = u; ctx.fillRect(0, h * 0.7, w, h * 0.3 + 1);

  if (pic.logo) logo(ctx, 18, Math.round(h * 0.13), t);
  const dark = 1 - clamp(t / 1.2, 0, 1); if (dark > 0) { ctx.globalAlpha = dark; ctx.fillStyle = '#07060b'; ctx.fillRect(0, 0, w, h); }
  ctx.restore();
}
// the name, with a gleam that passes over it now and then
let shine = null;
function logo(ctx, x, y, t) {
  const L = pic.logo, a = clamp((t - 1.2) / 1.6, 0, 1) * (1 - T.up); if (a < 0.01) return;
  glow(ctx, x + L.width / 2, y + L.height / 2, 130, '90,110,220', 0.22 * a);
  ctx.globalAlpha = a; ctx.drawImage(L, x, y);
  const k = (t % 8 - 3) / 1.3; if (k > 0 && k < 1 && !T.up) {
    shine ||= canvas(L.width, L.height); const q = shine.getContext('2d'); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, L.width, L.height); q.drawImage(L, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#fff'; q.fillRect(0, 0, L.width, L.height);
    q.globalCompositeOperation = 'destination-in'; const m = k * (L.width + 80) - 40, g = q.createLinearGradient(m - 16, 0, m + 16, 10); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = g; q.fillRect(0, 0, L.width, L.height);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(shine, x, y); ctx.restore();
  }
  ctx.globalAlpha = 1;
}
