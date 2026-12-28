// The painted dungeons and Workshop: ground and wall textures (assets/art/ground.png: 64x64 squares that repeat without
// a seam) and props (assets/art/things.png, listed in decor_data.js). Until they have loaded, the old hand-coded
// painting (room.js, hollows_look.js, gloam_look.js, workshop.js) stands in for them.
import { picture } from './pictures.js';
import { S, OUT } from './sprites.js';
import { G, TAU } from './state.js';
import { item, dyed } from './fx_art.js';
import { PICS } from './decor_data.js';
import { WOODS } from './forest_data.js';
import { put, tint } from './art.js';
import { resetMatIcons } from './materials.js';
import { T, tileAt } from './world.js';
import { VIEW } from './view.js';
import { readable, cutFrom } from './pixels.js';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: false }); x.imageSmoothingEnabled = false; return [c, x]; };

// ---------------- textures
const NAMES = ['crypt', 'cryptW', 'hollows', 'hollowsW', 'gloam', 'gloamW', 'grass', 'flag', 'forest', 'trail'], TEX = {}, DATA = {};
export const textured = k => !!TEX[k], dots = k => DATA[k]; // (dots: every pixel of it, for painting dot by dot)
// one 16x16 tile of a texture. `row`: use this row of it (wall faces); `dark`: 0..1 shade over it
export function stamp(x, k, X, Y, dark = 0, row = null) {
  x.drawImage(TEX[k], ((X % 64) + 64) % 64, row ?? ((Y % 64) + 64) % 64, 16, 16, X, Y, 16, 16);
  if (dark) { x.fillStyle = `rgba(6,4,14,${dark})`; x.fillRect(X, Y, 16, 16); }
}
export const texel = (k, X, Y) => { const i = ((Y & 63) * 64 + (X & 63)) * 4, d = DATA[k]; return `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`; };
// a wall face, two tiles tall: lit at the top, dark at the foot
export function stampFace(x, k, X, Y, low) {
  stamp(x, k + 'W', X, Y, 0, low ? 16 : 0);
  if (low) for (let i = 0; i < 8; i++) { x.fillStyle = `rgba(6,4,14,${0.07 * (i + 1)})`; x.fillRect(X, Y + 8 + i, 16, 1); }
  else { x.fillStyle = 'rgba(210,205,255,0.10)'; x.fillRect(X, Y, 16, 5); x.fillStyle = 'rgba(210,205,255,0.16)'; x.fillRect(X, Y, 16, 1); }
}

// ---------------- props
const PIC = {}; // name -> canvas
export const pic = n => PIC[n];
const lit = {}; // (a spent fountain, for example)
export const dulled = (n, c, a) => PIC[n] && (lit[n + c + a] ||= tint(PIC[n], c, a));
const put1 = (ctx, im, x, y, flip) => {
  if (!flip) { ctx.drawImage(im, Math.round(x - im.width / 2), Math.round(y - im.height)); return; }
  ctx.save(); ctx.translate(Math.round(x + im.width / 2), Math.round(y - im.height)); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0); ctx.restore();
};
// the same spot always gives the same number (0..1): what makes two pillars, or two piles of bones, different from each other
export const hash = (a, b, c = 0) => { let h = (Math.round(a) * 374761393 + Math.round(b) * 668265263 + c * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const odd = t => hash(t.x, t.y, 3) < 0.5;
// tall things fade while your knight stands behind them
function tall(ctx, im, x, y, flip) {
  const p = G.me || G.player, hid = p && p.y < y - 2 && p.y > y - im.height + 6 && Math.abs(p.x - x) < im.width / 2;
  if (hid) ctx.globalAlpha = 0.5; put1(ctx, im, x, y, flip); ctx.globalAlpha = 1;
}
const halos = new Map(); // (each size and color painted once, at the size it has on screen)
const glow = (ctx, x, y, r, col, a) => {
  r = Math.round(r * 4) / 4; const D = VIEW.D, key = col + r + '|' + a + '|' + D, R = Math.ceil(r) + 1; let c = halos.get(key);
  if (!c) { if (halos.size > 200) halos.clear(); c = document.createElement('canvas'); c.width = c.height = R * 2 * D; const g = c.getContext('2d'); g.fillStyle = col; g.globalAlpha = a * 0.45; for (const k of [1, 0.75, 0.5]) { g.beginPath(); g.arc(R * D, R * D, r * k * D, 0, TAU); g.fill(); } halos.set(key, c); }
  ctx.globalAlpha = 0.8 + 0.2 * Math.sin(G.t * 2.3 + x); ctx.drawImage(c, x - R, y - R, R * 2, R * 2); ctx.globalAlpha = 1;
}; // (soft: three rings)
const SUF = { hollows: 'H', gloam: 'G' };
const flame = (ctx, x, y, i) => { const f = Math.floor(G.t * 9 + i * 7) % 3; ctx.fillStyle = '#ff9a3a'; ctx.fillRect(x, y - (f === 1 ? 1 : 0), 1, 2); ctx.fillStyle = '#ffe9a0'; ctx.fillRect(x, y + 1, 1, 1); };

// no two stones have weathered quite the same: some darker, some greener
const AGES = [null, ['#0d0b18', 0.16], ['#23402a', 0.14], ['#0d0b18', 0.07], ['#40506a', 0.1]];
const aged = (n, t) => { const a = AGES[Math.floor(hash(t.x, t.y, 9) * AGES.length)]; return a ? dulled(n, a[0], a[1]) : PIC[n]; };

const DRAW = {
  pillar(ctx, t, x, y, s) { if (t.join && !s) { tall(ctx, PIC.pillar, x, y + 2, odd(t)); return; } x += Math.round(hash(x, y, 5) * 4 - 2); tall(ctx, aged('pillar' + s, t), x, y + 2 - Math.round(hash(x, y, 6) * 2), odd(t)); },
  bigpillar(ctx, t, x, y, s) { tall(ctx, aged('bigpillar' + s, t), x, y + 2, odd(t)); },
  tomb(ctx, t, x, y, s) { put1(ctx, aged('tomb' + s, t), x + Math.round(hash(x, y, 5) * 2 - 1), y + 1 - Math.round(hash(x, y, 6) * 2), odd(t)); },
  statue(ctx, t, x, y, s) { tall(ctx, aged('statue' + s, t), x, y + 1, odd(t)); if (s) glow(ctx, x, y - (s === 'H' ? 24 : 22), 8, '#7fe8ff', 0.14); },
  candle(ctx, t, x, y, s) {
    const n = !s ? 'candles' : s === 'H' ? (t.seed < 0.5 ? 'gemsV' : 'gemsA') : t.seed < 0.35 ? 'bloomT' : t.seed < 0.6 ? 'bloomV' : t.seed < 0.85 ? 'bloomG' : 'toadring', im = PIC[n];
    const c = { candles: '#ffb35c', gemsV: '#b77bff', bloomV: '#c79cff', bloomG: '#ffdf7a' }[n] || '#7fffdc';
    x += Math.round(hash(x, y, 5) * 6 - 3); y += Math.round(hash(x, y, 6) * 4 - 2);
    if (!s && hash(x, y, 7) < 0.4 && item('candle2')) { const o = item('candle2'); glow(ctx, x, y - 6, 11, c, 0.2); put1(ctx, o, x, y + 1, odd(t)); return; }
    glow(ctx, x, y - 6, 11, c, 0.2); put1(ctx, im, x, y + 1, odd(t));
    if (!s) for (const [dx, dy] of [[-4, -9], [0, -13], [4, -9]]) flame(ctx, x + dx, y + dy, dx + t.seed);
  },
  forge(ctx, t, x, y) {
    tall(ctx, PIC.forge, x + 2, y + 1); glow(ctx, x - 7, y - 11, 7 + Math.sin(G.t * 9), '#ff9a3a', 0.28);
    if (Math.random() < 0.08) G.particles.push({ x: x - 14, y: y - 2, z: 44, vx: 0, vy: 0, vz: 16, grav: -5, life: 0.8, max: 0.8, color: '#6b6480', size: 2 });
    if (Math.random() < 0.06) G.particles.push({ x: x - 7, y, z: 10, vx: (Math.random() - 0.5) * 16, vy: 0, vz: 26, grav: 40, life: 0.6, max: 0.6, color: '#ffb347', size: 1 });
  },
  fountain(ctx, t, x, y) {
    tall(ctx, t.used ? dulled('fountain', '#14202c', 0.45) : PIC.fountain, x, y + 4);
    if (t.used) return;
    glow(ctx, x, y - 16, 22, '#7fd6f0', 0.1);
    if (Math.random() < 0.3) G.particles.push({ x: x + (Math.random() - 0.5) * 28, y: y - 8, z: 6, vx: 0, vy: 0, vz: 10 + Math.random() * 15, grav: -5, life: 0.7, max: 0.7, color: '#bff4ff', size: 1 });
  },
  lamp(ctx, t, x, y) { put1(ctx, PIC.lamp, x, y + 1); glow(ctx, x, y - 31, 10, '#9fd8ff', 0.22); },
  stall(ctx, t, x, y) { tall(ctx, PIC.stall, x, y + 1); glow(ctx, x - 35, y - 36, 6, '#ffb35c', 0.25); glow(ctx, x + 35, y - 36, 6, '#ffb35c', 0.25); },
  ringpost(ctx, t, x, y) { put1(ctx, PIC.ringpost, x, y + 1); glow(ctx, x, y - 9, 6, '#b77bff', 0.14); },
  moonpool(ctx, t, x, y) {
    const im = PIC.moonpool, armed = G.poolArm > G.t; ctx.drawImage(im, x - (im.width >> 1), y - (im.height >> 1));
    for (let i = 0; i < 5; i++) { const a = G.t * 0.6 + i * 1.3, f = Math.sin(G.t * 3 + i * 2); if (f > 0.3) { ctx.fillStyle = '#cfe8ff'; ctx.fillRect(Math.round(x + Math.cos(a) * 14), Math.round(y - 1 + Math.sin(a) * 6), 2, 1); } }
    glow(ctx, x + 4, y - 3, 9, armed ? '#e0c8ff' : '#c9c2f0', armed ? 0.5 : 0.16);
  },
  moonstone(ctx, t, x, y) { // it grows as you bring it shards (workshop.js): a slender crystal, then a grand one
    const st = t.stage || 0, bob = Math.round(Math.sin(G.t * 1.6) * 2), pulse = 0.5 + 0.5 * Math.sin(G.t * 2.4), im = PIC[st >= 3 ? 'moonstone2' : 'moonstone'];
    put1(ctx, PIC.plinth, x, y + 2); const cy = y - 28 - im.height / 2 + bob;
    ctx.fillStyle = '#b77bff'; for (const [r, a] of [[im.height * 0.62, 0.07], [im.height * 0.42, 0.1]]) { ctx.globalAlpha = a + 0.05 * pulse; ctx.beginPath(); ctx.arc(x, cy, r + st * 2, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1;
    const n = 3 + st * 2, R = 16 + st * 3; // little shards circling it: more at every stage
    const shards = far => { for (let i = 0; i < n; i++) { const a = G.t * (0.8 + (i % 2) * 0.3) + i * TAU / n; if ((Math.sin(a) < 0) !== far) continue; ctx.fillStyle = i % 3 ? '#e0b8ff' : '#ffffff'; ctx.fillRect(Math.round(x + Math.cos(a) * R), Math.round(cy + Math.sin(a) * R * 0.35 + (i % 3) * 5 - 5), 1 + (i % 2), 2); } };
    shards(true); tall(ctx, im, x, y - 28 + bob); shards(false);
    if (Math.random() < 0.1 + st * 0.04) G.particles.push({ x: x + (Math.random() - 0.5) * 26, y, z: 16 + Math.random() * 40, vx: 0, vy: 0, vz: 8, grav: 0, life: 0.9, max: 0.9, color: Math.random() < 0.5 ? '#b77bff' : '#c9c2f0', size: 1, _s: 1 });
  },
  cover(ctx, t) { // a block of old stone to hide behind, exactly as big as what stops you
    const x = Math.round(t.x - t.w / 2), y = Math.round(t.y) + 1, im = (lit['cover' + t.w + '_' + t.d + '_' + t.h] ||= block(t.w, t.d, t.h));
    ctx.drawImage(im, x, y - im.height);
    ctx.globalAlpha = 0.65 + 0.3 * Math.sin(G.t * 2 + t.x); const m = Math.round(t.x), n = y - Math.round(t.h / 2) - 2;
    ctx.fillStyle = '#b77bff'; ctx.fillRect(m - 1, n - 3, 3, 1); ctx.fillRect(m - 2, n - 2, 2, 4); ctx.fillRect(m - 1, n + 2, 3, 1); ctx.globalAlpha = 1;
  },
};
function block(w, d, h) {
  const [c, x] = canvas(w, d + h);
  x.fillStyle = OUT; x.fillRect(1, 0, w - 2, d + h); x.fillRect(0, 2, w, d + h - 3);
  for (let X = 0; X < w; X += 64) { x.drawImage(TEX.flag, 0, 0, w - 2, d - 1, 1, 1, w - 2, d - 1); x.drawImage(TEX.cryptW, 0, 0, w - 2, h - 2, 1, d, w - 2, h - 2); }
  x.fillStyle = 'rgba(205,200,240,0.22)'; x.fillRect(1, 1, w - 2, d - 1); x.fillStyle = 'rgba(225,220,255,0.45)'; x.fillRect(2, 1, w - 4, 1); x.fillRect(1, 2, 1, d - 3); x.fillRect(1, d, w - 2, 1);
  for (let i = 0; i < 5; i++) { x.fillStyle = `rgba(6,4,14,${0.1 * (i + 1)})`; x.fillRect(1, d + h - 7 + i, w - 2, 1); }
  return c;
}
// draws this prop if there's a painting of it. false: use the old drawing
export function paintThing(ctx, t) {
  if (t.kind === 'low') { G.drawLow?.(ctx, t); return true; } // (ground.js)
  const f = DRAW[t.kind]; if (!f || !PIC.forge || (t.kind === 'cover' && !TEX.flag)) return false;
  f(ctx, t, Math.round(t.x), Math.round(t.y), SUF[G.level?.theme?.tex] || ''); return true;
}
// wall lights in the Hollows and the Gloamwood (the crypt's torches have a real flame: room.js)
export function paintSconce(ctx, t, gold) {
  const k = G.level?.theme?.tex; if (!PIC.forge || !SUF[k]) return false;
  const odd = Math.round(t.x / 16) % 3;
  if (k === 'hollows') { put1(ctx, PIC[odd ? 'sconceA' : 'sconceV'], t.x, t.y + 9); glow(ctx, t.x, t.y - 2, 8, odd ? '#7fe8ff' : '#b77bff', 0.25); }
  else { const sw = Math.round(Math.sin(G.t * 1.1 + t.x) * 1.2); put1(ctx, PIC[gold ? 'lanternG' : odd ? 'lanternT' : 'lanternV'], t.x + sw, t.y + 9); glow(ctx, t.x + sw, t.y + 3, 10, gold ? '#ffdf7a' : odd ? '#7fffdc' : '#c79cff', 0.24); }
  return true;
}
// little things lying on the floor, painted into the level (darkened, so nobody takes them for something to pick up)
export function decal(x, n, X, Y, dim = 0.42, rot = 0, flip = false) {
  const im = PIC[n] ? dulled(n, '#0c0a16', dim) : dyed(n, '#0c0a16', dim); if (!im) return;
  if (!rot && !flip) { x.drawImage(im, Math.round(X - im.width / 2), Math.round(Y - im.height / 2)); return; }
  x.save(); x.imageSmoothingEnabled = false; x.translate(Math.round(X), Math.round(Y)); x.rotate(rot); if (flip) x.scale(-1, 1); x.drawImage(im, -Math.round(im.width / 2), -Math.round(im.height / 2)); x.restore();
}
// What lies about in each dungeon: [picture, how often, 1 = it can lie at any angle / 0 = it only gets mirrored / 0.3 = tilted a little]
const LITTER = {
  crypt: [['bones', 3, 1], ['bone1', 3, 1], ['crossbones', 1, 1], ['ribs', 2, 1], ['skull', 2, 1], ['skull2', 2, 1], ['jaw', 1.5, 1], ['skullpile', 0.7, 0], ['rubble', 2.5, 1], ['rubble2', 2, 0.3], ['brokenpot', 1.6, 1], ['oldsword', 0.8, 1], ['oldshield', 0.7, 1]],
  hollows: [['rock', 3, 1], ['gemrock', 2, 0.3], ['rubble2', 2, 0.3], ['shard', 2.5, 1], ['bone1', 1, 1], ['skull2', 0.6, 1], ['oldshield', 0.3, 1]],
  gloam: [['toadring', 1.5, 0], ['acorn', 2.5, 1], ['petal', 2, 1], ['bone1', 1, 1], ['skull2', 0.8, 1], ['ribs', 0.7, 1], ['mossrock', 2, 0], ['rock', 1, 1], ['oldsword', 0.4, 1]],
};
const COMPANY = { bones: ['bone1', 'skull2', 'jaw'], ribs: ['bone1', 'skull2', 'bone1'], skull: ['bone1', 'jaw'], skull2: ['bone1', 'ribs'], skullpile: ['bone1', 'jaw', 'bone1'], oldsword: ['oldshield', 'ribs'], oldshield: ['bone1'], rubble: ['rock'], rubble2: ['rock', 'rubble'], brokenpot: ['rubble2'], gemrock: ['shard', 'rock'], rock: ['shard'], acorn: ['acorn', 'petal'], mossrock: ['acorn', 'petal'] };
// Scatter it over one floor tile (or not): gathers along walls and in corners, sometimes a few things together, all turned their own way.
export function litter(x, theme, tx, ty, walls) {
  const L = LITTER[theme], h = n => hash(tx, ty, 20 + n); if (!L || h(0) > (theme === 'crypt' ? 0.013 : 0.007) + walls * 0.02) return;
  for (let j = 0; j < 4; j++) for (let i = -1; i < 2; i++) if (tileAt(tx + i, ty + j) === T.OBST) return; // (not half hidden behind a pillar)
  let q = h(1) * L.reduce((a, l) => a + l[1], 0), k = 0; while (k < L.length - 1 && (q -= L[k][1]) > 0) k++;
  const X = tx * 16 + 8 + (h(2) - 0.5) * 9, Y = ty * 16 + 8 + (h(3) - 0.5) * 9, dim = theme === 'crypt' ? 0.36 + h(4) * 0.2 : 0.34 + h(4) * 0.2;
  const turn = (n, a) => n === 1 ? Math.round(a * 16) / 16 * TAU : n ? (a - 0.5) * n * 2 : 0, angle = n => (L.find(l => l[0] === n) || [0, 0, 1])[2];
  const [n, , any] = L[k], pals = COMPANY[n];
  if (pals && h(5) < 0.45) for (let i = 0; i < 1 + (h(6) < 0.4 ? 1 : 0); i++) { const m = pals[Math.floor(h(7 + i) * pals.length)], a = h(9 + i) * TAU, d = 9 + h(11 + i) * 5; decal(x, m, X + Math.cos(a) * d, Y + Math.sin(a) * d * 0.7, dim + 0.06, turn(angle(m), h(13 + i)), h(15 + i) < 0.5); }
  decal(x, n, X, Y, dim, turn(any, h(17)), h(18) < 0.5);
}

// ---------------- loading
const PROPS = ['crate', 'urn', 'keg', 'crateC', 'urnC', 'gkeg', 'crateG', 'urnG', 'puffcap', 'eggsac', 'prism', 'dewbell', 'hushbell', 'slimelet', 'seedling', 'pylon', 'mimic', 'mimicOpen', 'chest', 'chestOpen', 'dummy'];
const cutOut = (img, list) => { const sheet = readable(img); for (const [n, [X, Y, w, h]] of Object.entries(list)) { const [c, x] = canvas(w, h); x.drawImage(img, -X, -Y); cutFrom(c, sheet, X, Y); c.px = true; c.foot = 0; c.tall = h; PIC[n] = c; } };
export function buildDecor() {
  picture('assets/art/ground.png', g => {
    NAMES.forEach((n, i) => { const [c, x] = canvas(64, 64); x.drawImage(g, -i * 64, 0); TEX[n] = c; if (i > 5 || n === 'cryptW') DATA[n] = x.getImageData(0, 0, 64, 64).data; });
    G.repaint?.();
  });
  picture('assets/art/forest.png', f => { cutOut(f, WOODS); for (const n of ['target', 'cartdummy']) put(n, () => PIC[n]); });
  picture('assets/art/things.png', p => {
    cutOut(p, PICS);
    for (const n of PROPS) put(n, () => PIC[n]);
    for (const n in PIC) if (n.startsWith('mat_')) { const t = n.slice(4); S[n] = PIC[n]; for (const q of [0, 1, 2, 3]) S['drop_' + t + '#' + q] = PIC[n]; }
    resetMatIcons(); G.repaint?.();
  });
}
