// How the Gloamwood looks: an old forest that never stopped growing. Its colors (THEME_GLOAM, used by room.js paintLevel),
// walls of giant tree trunks under a dark canopy, mossy ground, and forest versions of the room props (pillars become
// twisted trees, tombs fallen logs, statues standing stones, candles glowing flowers, torches lantern blossoms).
// The deeper the floor, the more gold sunlight comes through the leaves (sun()).
import { G, W, H, TAU } from './state.js';
import { OUT } from './sprites.js';

// glowing colors: L light, M mid, D dark
export const GLOW = {
  moon:   { L: '#dcfff6', M: '#5fe0c4', D: '#1f7a6e', glow: '#7fffdc' },
  violet: { L: '#f0dcff', M: '#b07cf0', D: '#5a3496', glow: '#c79cff' },
  gold:   { L: '#fff6cc', M: '#f0c04a', D: '#96641c', glow: '#ffdf7a' },
  rose:   { L: '#ffdce4', M: '#f0708c', D: '#8f2a48', glow: '#ff9ab0' },
};
export const LEAF = [['#0e1c18', '#16302a', '#22483a', '#33664a', '#4f8a58'], ['#101a26', '#182c3a', '#244a54', '#35706c', '#559a84'], ['#191c10', '#2c341a', '#485026', '#6e7a34', '#a3a64a']];
export const BARK = ['#120e0c', '#231b16', '#372a21', '#4d3b2d', '#66503c', '#846a4e'];
const sun = () => Math.max(0, Math.min(1, ((G.depth || 1) - 1) / 8)); // 0 on floor 1, 1 on floor 9

export function hash(i, j, s = 0) { let h = (i * 374761393 + j * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function canvas(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; fn(x, c); return c; }
const dot = (x, X, Y, col, w = 1, h = 1) => { x.fillStyle = col; x.fillRect(X, Y, w, h); };

// ---------------- leaves, trunks and roots, painted pixel by pixel
// A clump of leaves: a bumpy ball lit from the upper left. P = one of LEAF.
export function clump(x, cx, cy, rx, ry, P, seed = 0, outline = true) {
  const edge = a => 1 + 0.13 * Math.sin(a * 5 + seed * 7) + 0.1 * Math.sin(a * 9 + seed * 3);
  const inn = (X, Y, g = 0) => { const dx = (X - cx) / (rx + g), dy = (Y - cy) / (ry + g); return Math.hypot(dx, dy) < edge(Math.atan2(dy, dx)); };
  for (let Y = Math.floor(cy - ry * 1.3 - 1); Y <= cy + ry * 1.3 + 1; Y++) for (let X = Math.floor(cx - rx * 1.3 - 1); X <= cx + rx * 1.3 + 1; X++) {
    if (!inn(X, Y)) { if (outline && inn(X, Y, 1)) dot(x, X, Y, OUT); continue; }
    const dx = (X - cx) / rx, dy = (Y - cy) / ry, n = hash(X >> 1, Y >> 1, 3 + Math.round(seed * 50)), v = 2.1 - dx * 0.9 - dy * 1.7 + (n - 0.5) * 2;
    dot(x, X, Y, P[Math.max(0, Math.min(4, Math.round(v)))]);
  }
}
// A twisting trunk standing on (cx, by): w wide, h tall, with roots spreading at its foot
export function trunk(x, cx, by, w, h, seed = 0, lean = 0) {
  const at = j => cx + Math.sin(j * 0.13 + seed * 9) * w * 0.14 + lean * (j / h), wide = j => { const f = Math.max(0, 1 - j / 7); return w * (0.86 + 0.14 * Math.sin(j * 0.2 + seed * 5)) + f * f * w * 0.9; };
  for (const pass of [0, 1]) for (let j = 0; j < h; j++) {
    const c = at(j), hw = wide(j) / 2, x0 = Math.round(c - hw), x1 = Math.round(c + hw), Y = Math.round(by - 1 - j);
    if (!pass) { dot(x, x0 - 1, Y, OUT, x1 - x0 + 2); if (j === 0) dot(x, x0, Y + 1, OUT, x1 - x0); continue; }
    for (let X = x0; X < x1; X++) { const u = (X - c) / hw, g = Math.sin((X - c) * 1.9 + Math.sin(j * 0.25 + seed) * 1.6) > 0.55 ? -1.2 : 0; dot(x, X, Y, BARK[Math.max(1, Math.min(5, Math.round(3.4 - u * 1.8 + g)))]); }
  }
}
function flower(x, cx, cy, P, r = 2) { // a five-petal glowing flower seen from the front
  for (const [dx, dy] of [[0, -r], [r, -1], [-r, -1], [1, r - 1], [-1, r - 1]]) { dot(x, cx + dx, cy + dy, P.M); if (r > 2) dot(x, cx + Math.round(dx * 0.6), cy + Math.round(dy * 0.6), P.L); }
  dot(x, cx, cy, P.L);
}

// ---------------- the ground, the trunks and the canopy: 256 x 256 textures that repeat without a seam
const TS = 256, TEX = {};
const noise = (px, py, S, s) => { const n = TS / S, gx = Math.floor(px / S), gy = Math.floor(py / S), f = v => v * v * (3 - 2 * v), u = f(px / S - gx), v = f(py / S - gy), q = (i, j) => hash((gx + i) % n, (gy + j) % n, s); return (q(0, 0) * (1 - u) + q(1, 0) * u) * (1 - v) + (q(0, 1) * (1 - u) + q(1, 1) * u) * v; };
const rgb = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const TONES = {
  floor: ['#13201d', '#172723', '#1b2e27', '#20362b', '#263f2f'].map(rgb),
  hall: ['#1a1917', '#201d19', '#27221c', '#2e281f', '#352e23'].map(rgb),
  cap: ['#070d0c', '#0b1413', '#0f1c19', '#142620', '#1a3127'].map(rgb),
};
function tex(k) {
  if (TEX[k]) return TEX[k];
  return (TEX[k] = canvas(TS, TS, x => {
    if (k === 'face' || k === 'foot') { trunks(x, k === 'foot'); return; }
    const img = x.createImageData(TS, TS), d = img.data, P = TONES[k];
    for (let Y = 0; Y < TS; Y++) for (let X = 0; X < TS; X++) {
      let v;
      if (k === 'cap') { // the canopy from above: round clumps of leaves
        let b = 9, by = 0, bx = 0; const S = 16, n = TS / S, gx = Math.floor(X / S), gy = Math.floor(Y / S);
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = (gx + i + n) % n, c = (gy + j + n) % n, ex = X - (gx + i + 0.2 + 0.6 * hash(a, c, 5)) * S, ey = Y - (gy + j + 0.2 + 0.6 * hash(a, c, 6)) * S, q = Math.hypot(ex, ey) / (9 + 3 * hash(a, c, 7)); if (q < b) { b = q; bx = ex; by = ey; } }
        v = b > 1 ? 0 : 1.9 - (bx + by * 1.4) * 0.11 - b * 0.7 + (hash(X >> 1, Y >> 1, 8) - 0.5) * 1.1;
      } else v = (noise(X, Y, 64, 1) * 0.4 + noise(X, Y, 32, 2) * 0.35 + noise(X, Y, 8, 3) * 0.25) * 6.4 - 1.2 + (BAYER[(Y & 3) * 4 + (X & 3)] / 16 - 0.5) * 0.9;
      const c = P[Math.max(0, Math.min(4, Math.round(v)))], o = (Y * TS + X) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    if (k === 'floor') for (let i = 0; i < 620; i++) { // grass, a few fallen leaves
      const X = Math.floor(hash(i, 1, 9) * 252) + 1, Y = Math.floor(hash(i, 2, 9) * 250) + 3, q = hash(i, 3, 9);
      if (q < 0.8) { const c = q < 0.4 ? '#2c4a35' : '#25412f'; dot(x, X, Y, c, 1, 2); dot(x, X + 2, Y - 1, c, 1, 3); if (q < 0.25) dot(x, X + 1, Y - 2, '#3a5e40', 1, 2); }
      else dot(x, X, Y, q < 0.9 ? '#4a4a26' : '#54381f', 2, 1);
    }
    if (k === 'hall') for (let i = 0; i < 420; i++) { // a trodden path: pebbles and roots
      const X = Math.floor(hash(i, 4, 9) * 250) + 1, Y = Math.floor(hash(i, 5, 9) * 250) + 1, q = hash(i, 6, 9);
      if (q < 0.45) { dot(x, X, Y, '#141210', 3, 2); dot(x, X, Y, '#46403a', 2, 1); } else dot(x, X, Y, q < 0.8 ? '#22382a' : '#40382c', q < 0.8 ? 1 : 3, 1);
    }
  }));
}
// Tree trunks standing shoulder to shoulder. Only the first 16 rows are used: one tile of plain trunk, or the foot of it.
function trunks(x, foot) {
  const list = []; let at = 0, i = 0;
  while (at < TS) { let w = 11 + Math.floor(hash(i, 0, 21) * 13); if (TS - at - w < 11) w = TS - at; list.push([at, w, hash(i++, 1, 21)]); at += w; }
  dot(x, 0, 0, '#080a09', TS, 16);
  for (const [x0, w, s] of list) for (let Y = 0; Y < 16; Y++) {
    const pad = foot ? (Y > 10 ? 0 : 1) : 1, hw = w / 2 - pad;
    for (let X = x0 + pad; X < x0 + w - pad; X++) {
      const u = (X + 0.5 - x0 - w / 2) / hw, grain = Math.sin((X - x0) * 1.7 + s * 20 + Math.sin((Y + (foot ? 16 : 0)) * 0.196 * 2 + s * 9) * 1.3);
      let v = 3.3 - u * 1.5 - u * u * 0.9 + (grain > 0.5 ? -1.3 : grain < -0.8 ? 0.4 : 0);
      if (foot) v -= Y > 12 ? 0.8 : 0;
      dot(x, X, Y, BARK[Math.max(0, Math.min(4, Math.round(v)))]);
      if (foot && Y > 15 - 7 * noise(X, 40 + s * 100, 8, 12) - 1) dot(x, X, Y, ['#1c3527', '#274a31', '#35603b'][Math.floor(hash(X, Y, 4) * 3)]); // moss at the foot
    }
    if (!foot && s > 0.72 && w > 14 && Y > 4 && Y < 12) { const h = [1, 2, 3, 3, 3, 2, 1][Y - 5] || 0; if (h) { dot(x, x0 + Math.floor(w / 2) - h - 1, Y, BARK[4], h * 2 + 2); dot(x, x0 + Math.floor(w / 2) - h, Y, BARK[0], h * 2); } } // a knothole
  }
}
function tile(x, k, X, Y, r, below) {
  if (k === 'face') { const foot = below, c = tex(foot ? 'foot' : 'face'); x.drawImage(c, X % TS, 0, 16, 16, X, Y, 16, 16); return; }
  x.drawImage(tex(k), X % TS, Y % TS, 16, 16, X, Y, 16, 16);
}

// ---------------- painted once onto the floor and walls, after everything else
function extras(x, L, r, isFloor, TILE) {
  const s = sun(), F = [GLOW.moon, GLOW.moon, GLOW.violet, GLOW.gold]; L.shafts = [];
  for (let ty = 0; ty < L.rows; ty++) for (let tx = 0; tx < L.cols; tx++) {
    const X = tx * TILE, Y = ty * TILE;
    if (isFloor(tx, ty)) {
      const q = r();
      if (q < 0.05) { // a root across the ground
        let cx = X + r() * 16, cy = Y + r() * 16, a = r() * TAU; const n = 10 + r() * 16;
        for (let i = 0; i < n; i++) { if (!isFloor(Math.floor(cx / TILE), Math.floor(cy / TILE))) break; const w = i < n / 2 ? 2 : 1; dot(x, Math.round(cx), Math.round(cy) + w, '#101a16', w); dot(x, Math.round(cx), Math.round(cy), i % 4 ? '#3a2e24' : '#4d3e30', w, w); cx += Math.cos(a) * 1.5; cy += Math.sin(a); a += (r() - 0.5) * 0.7; }
      } else if (q < 0.11) { // little flowers
        const P = F[Math.floor(r() * (s > 0.4 ? 4 : 3))]; for (let i = 1 + Math.floor(r() * 3); i > 0; i--) { const a = X + 2 + Math.floor(r() * 12), b = Y + 3 + Math.floor(r() * 10); dot(x, a, b + 1, '#2f5a3a', 1, 2); dot(x, a - 1, b, P.M, 3); dot(x, a, b - 1, P.M, 1, 3); dot(x, a, b, P.L); }
      } else if (q < 0.14) for (let i = 0; i < 5; i++) dot(x, X + Math.floor(r() * 14), Y + Math.floor(r() * 14), ['#5a4a22', '#6a5a26', '#4a3018'][Math.floor(r() * 3)], 2, 1);
      // leaves hanging over the edges of the canopy (so the walls aren't straight lines)
      for (const [dx, X0] of [[-1, X], [1, X + 16]]) if (!isFloor(tx + dx, ty) && r() < 0.8) clump(x, X0 + (r() - 0.5) * 3, Y + r() * 16, 3 + r() * 3.5, 3 + r() * 3, LEAF[r() < 0.6 ? 0 : 1].map((c, i, a) => a[Math.max(0, i - 2)]), r(), false);
      if (!isFloor(tx, ty + 1) && r() < 0.85) clump(x, X + r() * 16, Y + 17, 5 + r() * 4, 3 + r() * 3, LEAF[r() < 0.6 ? 0 : 1].map((c, i, a) => a[Math.max(0, i - 2)]), r(), false);
    } else if (isFloor(tx, ty + 1)) {
      if (r() < 0.2) { const P = F[Math.floor(r() * 3)], a = X + 3 + Math.floor(r() * 9), b = Y + 15; dot(x, a, b - 4, '#cfc4a8', 2, 4); dot(x, a - 2, b - 6, P.D, 6, 2); dot(x, a - 1, b - 7, P.M, 4, 2); dot(x, a, b - 7, P.L); } // a glowing toadstool
    } else if (isFloor(tx, ty + 2)) { // the canopy hangs down over the top of the trunks, with a few vines
      for (let i = 0; i < 2; i++) clump(x, X + i * 9 + r() * 6, Y + r() * 2, 5 + r() * 3, 4 + r() * 3, LEAF[r() < 0.7 ? 0 : 1].map((c, i, a) => a[Math.max(0, i - 1)]), r(), false);
      if (r() < 0.3) { const a = X + Math.floor(r() * 15), n = 10 + r() * 14; for (let i = 0; i < n; i++) dot(x, a + Math.round(Math.sin(i * 0.4)), Y + 3 + i, i % 5 === 2 ? '#4f8a58' : '#22483a', i % 5 === 2 ? 2 : 1); }
    }
  }
  // sunlight on the ground: more of it on deeper floors
  for (const m of L.rooms) for (let i = Math.round(s * 5 * (m.w * m.h || 100) / 230 + r() * s); i > 0; i--) {
    const cx = m.px0 + 30 + r() * (m.px1 - m.px0 - 60), cy = m.py0 + 20 + r() * (m.py1 - m.py0 - 34); if (!isFloor(Math.floor(cx / TILE), Math.floor(cy / TILE))) continue;
    const w = 13 + r() * 16; L.shafts.push({ x: Math.round(cx), y: Math.round(cy), w });
    for (let k = 0; k < 9; k++) { x.globalAlpha = 0.07; x.fillStyle = '#ffd566'; x.beginPath(); x.ellipse(cx + (r() - 0.5) * w, cy + (r() - 0.5) * w * 0.4, w * (0.3 + r() * 0.5), w * (0.15 + r() * 0.28), 0, 0, TAU); x.fill(); } x.globalAlpha = 1;
  }
}

// ---------------- the props (drawn once into little pictures, then stamped)
const PIC = {};
const pic = (k, w, h, fn) => (PIC[k] ||= canvas(w, h, fn));
// Trees fade when you're standing behind them.
function stamp(ctx, img, x, y, tall) {
  const p = G.me || G.player, hid = p && p.y < y - 2 && p.y > y - tall && Math.abs(p.x - x) < img.width / 2 - 2; if (hid) ctx.globalAlpha = 0.55;
  ctx.drawImage(img, Math.round(x - img.width / 2), y - img.height + 2); ctx.globalAlpha = 1;
}
const glow = (ctx, x, y, r, col, a) => { ctx.globalAlpha = a * (0.8 + 0.2 * Math.sin(G.t * 2.2 + x)); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; };
const THINGS = {
  pillar(ctx, t, x, y) { // a slim twisted tree
    const v = Math.floor(t.seed * 6), P = LEAF[v % 3 === 2 ? 1 : 0];
    stamp(ctx, pic('tree' + v, 38, 54, c => { trunk(c, 19, 52, 8, 32, v / 6, v % 2 ? 2 : -2); const o = v % 2 ? 2 : -2; clump(c, 11 + o, 22, 8, 6, P, v + 0.2); clump(c, 27 + o, 20, 8, 7, P, v + 0.5); clump(c, 19 + o, 13, 11, 9, P, v + 0.8); }), x, y, 46);
  },
  bigpillar(ctx, t, x, y) { // a gnarled old tree
    const v = Math.floor(t.seed * 4), P = LEAF[v === 3 ? 1 : 0];
    stamp(ctx, pic('big' + v, 66, 76, c => { trunk(c, 33, 74, 19, 44, v / 4, 0); dot(c, 29, 50, BARK[4], 8, 10); dot(c, 30, 51, BARK[0], 6, 8); if (v % 2) { dot(c, 31, 54, '#ffe27a', 1, 1); dot(c, 34, 54, '#ffe27a', 1, 1); } clump(c, 14, 32, 11, 8, P, v + 0.1); clump(c, 52, 31, 11, 9, P, v + 0.4); clump(c, 24, 18, 15, 12, P, v + 0.6); clump(c, 43, 17, 14, 11, P, v + 0.9); }), x, y, 66);
  },
  tomb(ctx, t, x, y) { // a fallen log, mossy, hollow at one end
    const v = t.seed < 0.5 ? 0 : 1;
    ctx.drawImage(pic('log' + v, 36, 22, c => {
      dot(c, 3, 6, OUT, 29, 14); dot(c, 2, 8, OUT, 32, 10);
      for (let Y = 7; Y < 19; Y++) for (let X = 4; X < 31; X++) dot(c, X, Y, BARK[Math.max(1, Math.min(5, Math.round(4.4 - (Y - 7) * 0.32 + (Math.sin(Y * 2.1 + X * 0.12) > 0.6 ? -1 : 0))))]);
      const e = v ? 5 : 29; c.fillStyle = OUT; c.beginPath(); c.ellipse(e, 13, 4.5, 6.5, 0, 0, TAU); c.fill(); c.fillStyle = BARK[5]; c.beginPath(); c.ellipse(e, 13, 3.5, 5.5, 0, 0, TAU); c.fill(); c.fillStyle = BARK[0]; c.beginPath(); c.ellipse(e, 13, 2, 3.6, 0, 0, TAU); c.fill();
      for (let i = 0; i < 26; i++) { const X = 7 + Math.floor(hash(i, v, 31) * 19), n = 1 + Math.floor(hash(i, v, 32) * 4); dot(c, X, 6, ['#35603b', '#4f8a58'][i % 2], 2, n); }
      for (const X of [12, 20]) { dot(c, X, 3, '#cfc4a8', 2, 4); dot(c, X - 1, 1, GLOW.moon.M, 4, 2); dot(c, X, 1, GLOW.moon.L); }
    }), x - 18, y - 20);
  },
  statue(ctx, t, x, y) { // a standing stone with a glowing carved moon
    ctx.drawImage(pic('stone', 22, 40, c => {
      for (let j = 0; j < 35; j++) { const w = Math.round(7 + Math.sin(j * 0.5) * 0.8 - Math.max(0, j - 27) * 0.7 + (j < 4 ? 2 : 0)); dot(c, 11 - w - 1, 38 - j, OUT, w * 2 + 2); for (let X = 11 - w; X < 11 + w; X++) dot(c, X, 38 - j, ['#2a3236', '#3a454a', '#4e5b5e', '#66756f'][Math.max(0, Math.min(3, Math.round(2.3 - (X - 11) / w * 1.4 + (hash(X, j, 41) - 0.5))))]); }
      for (let i = 0; i < 20; i++) dot(c, 4 + Math.floor(hash(i, 1, 42) * 13), 30 + Math.floor(hash(i, 2, 42) * 8), ['#35603b', '#274a31'][i % 2], 2, 1);
    }), x - 11, y - 38);
    const p = 0.55 + 0.45 * Math.sin(G.t * 1.6 + t.seed * 6); ctx.globalAlpha = 0.5 + 0.5 * p; ctx.fillStyle = GLOW.moon.M; for (const [a, b, h] of [[-1, -26, 1], [-2, -25, 5], [-1, -20, 1], [0, -27, 1], [0, -19, 1]]) ctx.fillRect(x + a, y + b, 2, h); ctx.globalAlpha = 1;
    glow(ctx, x, y - 22, 8, GLOW.moon.glow, 0.2 * p);
  },
  candle(ctx, t, x, y) { // glowing flowers, or a little ring of toadstools
    const P = t.seed < 0.45 ? GLOW.moon : t.seed < 0.75 ? GLOW.violet : GLOW.gold, v = Math.floor(t.seed * 20) % 3, key = 'bloom' + P.M + v;
    glow(ctx, x, y - 6, 10, P.glow, 0.22);
    ctx.drawImage(pic(key, 20, 18, c => {
      if (v < 2) { for (const [a, h] of [[5, 6], [14, 5], [10, 11]]) { dot(c, a, 17 - h, '#2f6a3e', 1, h); dot(c, a + 1, 15 - (h >> 1), '#4f8a58', 2, 1); flower(c, a, 16 - h, P, h > 8 ? 3 : 2); } }
      else for (const [a, h] of [[4, 4], [15, 5], [10, 8]]) { dot(c, a - 1, 17 - h, '#cfc4a8', 3, h); dot(c, a - 4, 15 - h, OUT, 9, 3); dot(c, a - 3, 14 - h, P.D, 7, 3); dot(c, a - 2, 13 - h, P.M, 5, 2); dot(c, a - 1, 13 - h, P.L, 2, 1); }
    }), x - 10, y - 16);
  },
};
// The "torches": a blossom hanging from the canopy like a lantern
function sconce(ctx, t) {
  const P = sun() > 0.6 ? GLOW.gold : (Math.round(t.x / 16) % 3) ? GLOW.moon : GLOW.violet, x = Math.round(t.x + Math.sin(G.t * 1.1 + t.x) * 1.2), y = t.y;
  ctx.fillStyle = '#2f5a3a'; ctx.fillRect(t.x, y - 10, 1, 5); ctx.fillRect(x, y - 6, 1, 4);
  ctx.fillStyle = OUT; ctx.fillRect(x - 4, y - 3, 9, 7); ctx.fillRect(x - 3, y + 4, 7, 2);
  ctx.fillStyle = P.D; ctx.fillRect(x - 3, y - 2, 7, 5); ctx.fillStyle = P.M; ctx.fillRect(x - 2, y - 2, 4, 6); ctx.fillStyle = P.L; ctx.fillRect(x - 1, y, 2, 4);
  ctx.fillStyle = P.D; for (const o of [-3, 0, 3]) ctx.fillRect(x + o, y + 4, 1, 2);
  glow(ctx, x, y + 2, 9, P.glow, 0.28);
}
// In the air: fireflies, falling leaves, and shafts of sun (deeper down)
function air(out, cam) {
  const s = sun(), L = G.level;
  out.push({ y: 1e8, draw(c) {
    for (const q of L.shafts || []) { if (q.x < cam.x - 60 || q.x > cam.x + W + 120 || q.y < cam.y - 20 || q.y > cam.y + H + 200) continue;
      const k = 0.5 + 0.5 * Math.sin(G.t * 0.5 + q.x); c.fillStyle = '#ffdf8a'; for (const [w, a] of [[1, 0.05], [0.55, 0.05]]) { c.globalAlpha = a * (0.6 + 0.4 * k); c.beginPath(); c.moveTo(q.x - q.w * w, q.y); c.lineTo(q.x + q.w * w, q.y); c.lineTo(q.x + q.w * w * 0.7 + 60, q.y - 190); c.lineTo(q.x - q.w * w * 0.7 + 60, q.y - 190); c.fill(); } }
    G.drawEyes?.(c); // (monsters hiding in the grass)
    const S = 86, x0 = Math.floor(cam.x / S), y0 = Math.floor(cam.y / S);
    for (let j = y0; j <= y0 + 4; j++) for (let i = x0; i <= x0 + 6; i++) {
      const h = hash(i, j, 51), t = G.t * (0.4 + h * 0.5) + h * 40, x = (i + hash(i, j, 52)) * S + Math.sin(t) * 18 + Math.sin(t * 2.3) * 7, y = (j + hash(i, j, 53)) * S + Math.cos(t * 1.3) * 12, k = Math.sin(t * 2.1); if (k < -0.1) continue;
      const col = h < s ? '#ffe27a' : h > 0.8 ? '#c79cff' : '#a8ffd0'; c.globalAlpha = 0.16 * (k + 0.1); c.fillStyle = col; c.fillRect(Math.round(x) - 2, Math.round(y) - 2, 5, 5); c.globalAlpha = Math.min(1, k + 0.3); c.fillRect(Math.round(x), Math.round(y), 1, 1);
      if (h < 0.3) { const f = (G.t * 0.11 + h * 9) % 1, lx = (i + h) * S + Math.sin(f * 14 + h * 9) * 12, ly = (j + f * 2 - 0.5) * S; c.globalAlpha = 0.7 * Math.sin(f * Math.PI); c.fillStyle = h < 0.15 ? '#6e7a34' : '#4f8a58'; c.fillRect(Math.round(lx), Math.round(ly), Math.sin(f * 30) > 0 ? 2 : 1, 1); }
    }
    c.globalAlpha = 1;
  } });
}
const lights = (L, out, on) => { for (const q of L.shafts || []) if (on(q.x, q.y)) out.push([q.x, q.y - 6, 34 + q.w * 1.6, 0.75, '#ffd980', 0.16]); };

export const THEME_GLOAM = {
  tex: 'gloam',
  floor: ['#1b2e27'], grout: '#101a16', hi: '#263f2f', speck: ['#25412f'], hallFloor: ['#201d19'],
  brick: ['#372a21'], brickHi: '#66503c', brickDk: '#231b16', mortar: '#120e0c',
  cap: '#0b1413', capEdge: '#101d19', voidC: '#050908',
  moss: ['#2c4a35', '#35603b', '#4a7a48'], water: ['#123a44', '#174a52', '#1e6464'], waterHi: '#9fffe0', waterEdge: '#0e2a2c',
  deep: { round: true, a: '#0e2f38', b: '#113842', dark: '#0a2028', rim: '#3f8f86', foam: '#bffff0' },
  get torch() { const s = sun(); return s > 0.6 ? '#ffd980' : s > 0.3 ? '#cfeaa0' : '#8fecc8'; }, candle: '#a8f0cc',
  kit: { tile, extras, things: THINGS, sconce, air, lights, crate: 'crateG', urn: 'urnG', keg: 'puffcap' },
};
