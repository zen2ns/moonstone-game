// ===================== THE WORKSHOP =====================
// The Moon Knights' home: a moonlit clearing inside the Moonstone's bubble of night, with the Sun's harsh daylight
// all around it. The knights gave up their own light for the Moon, so they can only live inside the night.
//
// The Moonstone grows in stages as you bring it shards (G.moonFed: every shard you've ever picked up, saved with your
// account). Each stage the night spreads further and a new part of the Workshop opens:
//   0  the forge, the Moonstone, the portal and the mirror shrine
//   1  training dummies (they show the damage you do)       2  the shard shop (new wares every day)
//   3  the sparring ring (knights can hit each other in it)  4  the trophy hall (a statue of every boss you've beaten)
//   5  the moon pool (reset your skill tree)
// In co-op everything here follows the HOST's progress: the host sends it with the level (G.ws, net.js levelInfo).

import { G, dist, rand, TAU } from './state.js';
import { S, OUT, makeSprite, silhouette, outlineGrid } from './sprites.js';
import { T, tileAt } from './world.js';
import { SPECIAL, PROMPT_Y } from './specials.js';
import { RECIPES, rarityOf } from './forge.js';
import { SHARD, DEV } from './materials.js';
import { NODE } from './moontree.js';
import { ENEMY_DEFS, HOOKS, Enemy } from './enemies.js';
import { spark, ring, addText, pixelText, banner } from './fx.js';
import { sfx } from './sfx.js';

const TILE = 16;
export const STAGE_AT = [0, 8, 20, 40, 65, 95]; // shards ever brought back, for each stage
const RAD = [9, 13, 16, 19, 21, 23];            // how far the night reaches at each stage (tiles)
export const MAX_STAGE = STAGE_AT.length - 1;
export const stageOf = fed => DEV.on ? MAX_STAGE : STAGE_AT.filter(n => (fed || 0) >= n).length - 1;
export const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5); // (local midnight)
const TROPHIES = [['warden', 'hound', 'golem'], ['matriarch', 'gemcutter', 'prismheart']]; // one row per dungeon
const SHARD_PRICE = [3, 5, 10, 20, 40]; // by rarity

// What the host's Workshop looks like right now (sent to friends with the level).
export function workshopInfo() {
  const day = today(), sold = G.shopSold?.day === day ? G.shopSold.list : [];
  return { stage: stageOf(G.moonFed), troph: G.trophies || [], day, sold: sold.slice() };
}

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// today's wares: two Rare, one Epic, and one Epic (sometimes Legendary). Same for everyone on the same day.
export function dailyWares(day) {
  const r = mulberry(day * 7919 + 13), out = [];
  const of = q => Object.keys(RECIPES).filter(t => !t.startsWith('rune_') && rarityOf(t) === q && !out.includes(t));
  for (const q of [1, 1, 2, r() < 0.15 ? 3 : 2]) { const pool = of(q); if (pool.length) out.push(pool[Math.floor(r() * pool.length)]); }
  return out;
}

// ---------------- building it (room.js's hub template calls this)
export function buildWorkshop(m, a, L) {
  const ws = G.ws || workshopInfo(), st = ws.stage, cx = m.dcx, cy = m.dcy, R = RAD[st];
  L.ws = { cx: cx * TILE + 8, cy: cy * TILE + 8, R: R * TILE, stage: st };
  // the night only reaches so far: everything past it is the Sun's (solid)
  for (let y = m.ty0; y <= m.ty1; y++) for (let x = m.tx0; x <= m.tx1; x++) if ((x - cx) ** 2 + (y - cy) ** 2 > R * R) L.tiles[y * L.cols + x] = T.WALL;
  // the four from the start
  G.forge = a.thing({ kind: 'forge', x: (cx - 6) * TILE, y: (cy - 1) * TILE }); a.block(cx - 7, cy - 2); a.block(cx - 6, cy - 2);
  a.thing({ kind: 'portal', x: cx * TILE + 8, y: (cy - 7) * TILE + 4, to: 'dungeon', dest: 'crypt' });
  a.thing({ kind: 'shrine', x: (cx + 6) * TILE + 8, y: (cy - 1) * TILE }); a.block(cx + 6, cy - 2);
  a.thing({ kind: 'moonstone', x: cx * TILE + 8, y: cy * TILE + 14, stage: st }); a.block(cx, cy);
  for (const [dx, dy] of [[-4, -5], [4, -5], [-7, 3], [7, 3]]) lamp(a, cx + dx, cy + dy);
  if (st >= 1) { // training dummies
    a.prop('dummy', cx + 9, cy + 3); a.prop('dummy', cx + 12, cy + 3);
    a.thing({ kind: 'dpsboard', x: (cx + 10) * TILE + 16, y: (cy + 1) * TILE + 2 }); a.block(cx + 10, cy); a.block(cx + 11, cy);
    lamp(a, cx + 13, cy + 1);
  }
  if (st >= 2) { // the shard shop: a stall and today's wares
    a.thing({ kind: 'stall', x: (cx - 11) * TILE + 8, y: (cy + 4) * TILE }); for (let x = cx - 13; x <= cx - 9; x++) a.block(x, cy + 3);
    dailyWares(ws.day).forEach((item, i) => a.thing({ kind: 'pedestal', item, shards: SHARD_PRICE[rarityOf(item)], daily: i, sold: ws.sold.includes(i), x: (cx - 14 + i * 2) * TILE + 8, y: (cy + 7) * TILE + 10 }));
    lamp(a, cx - 15, cy + 4);
  }
  if (st >= 3) { // the sparring ring: stones on the ground (painted) and four posts
    L.ws.ring = { x: cx * TILE + 8, y: (cy + 13) * TILE + 8, r: 4 * TILE };
    for (const [dx, dy] of [[-4, -3], [4, -3], [-4, 3], [4, 3]]) { a.thing({ kind: 'ringpost', x: (cx + dx) * TILE + 8, y: (cy + 13 + dy) * TILE + 14 }); a.block(cx + dx, cy + 13 + dy); }
  }
  if (st >= 4) { // the trophy hall: a row of plinths for each dungeon
    TROPHIES.forEach((row, j) => row.forEach((boss, i) => {
      const tx = cx - 17 + i * 3, ty = cy - 11 + j * 4;
      a.thing({ kind: 'trophy', boss, got: ws.troph.includes(boss), x: tx * TILE + 8, y: ty * TILE + 14 }); a.block(tx, ty);
    }));
    lamp(a, cx - 9, cy - 9);
  }
  if (st >= 5) { // the moon pool
    a.thing({ kind: 'moonpool', x: (cx + 14) * TILE + 8, y: (cy - 9) * TILE + 8 });
    for (let x = cx + 13; x <= cx + 15; x++) for (let y = cy - 10; y <= cy - 9; y++) a.block(x, y);
    lamp(a, cx + 10, cy - 11);
  }
}
const lamp = (a, x, y) => { a.thing({ kind: 'lamp', x: x * TILE + 8, y: y * TILE + 14 }); a.block(x, y); };

// ---------------- painting the ground: moonlit grass and flagstones inside, sun-bleached cracked earth outside
const GRASS = ['#1c2a2b', '#1e2d2d', '#1a2829', '#203030'], BLADE = ['#2b4441', '#33524c', '#26403c'];
const EARTH = ['#c9b58b', '#cdb991', '#c4af85', '#d1bd95'], CRACK = '#9a8560', DEAD = ['#a8996a', '#b5a473'];
const STONE = ['#343a4a', '#363d4e', '#323848', '#3a4052'];
export function paintWorkshopTile(x, L, tx, ty, floor, r) {
  const X = tx * TILE, Y = ty * TILE, w = L.ws, px = (a, b, c) => { x.fillStyle = c; x.fillRect(a, b, 1, 1); };
  const pick = arr => arr[Math.floor(r() * arr.length)];
  const d = Math.hypot(X + 8 - w.cx, Y + 8 - w.cy) / TILE;
  if (floor) {
    if (d < 3.6) { // flagstones around the Moonstone
      x.fillStyle = pick(STONE); x.fillRect(X, Y, 16, 16);
      x.fillStyle = '#454c60'; x.fillRect(X, Y, 15, 1); x.fillRect(X, Y, 1, 15);
      x.fillStyle = '#22263a'; x.fillRect(X, Y + 15, 16, 1); x.fillRect(X + 15, Y, 1, 16);
      for (let i = 0; i < 3; i++) px(X + 1 + Math.floor(r() * 14), Y + 1 + Math.floor(r() * 14), '#2b3040');
      if (r() < 0.25) for (let i = 0; i < 6; i++) px(X + Math.floor(r() * 16), Y + (r() < 0.5 ? 14 : 15), pick(BLADE)); // grass in the cracks
      return;
    }
    x.fillStyle = pick(GRASS); x.fillRect(X, Y, 16, 16);
    for (let i = 0; i < 9; i++) { const bx = X + Math.floor(r() * 16), by = Y + Math.floor(r() * 15); x.fillStyle = pick(BLADE); x.fillRect(bx, by, 1, 2); }
    if (r() < 0.06) { const fx = X + 2 + Math.floor(r() * 12), fy = Y + 2 + Math.floor(r() * 12); px(fx, fy, '#c9c2f0'); px(fx + 1, fy + 1, '#9f95d8'); } // a pale moonflower
    return;
  }
  // past the night: dry, sun-bleached ground (it's dark near the edge, where the night fades out)
  x.fillStyle = pick(EARTH); x.fillRect(X, Y, 16, 16);
  for (let i = 0; i < 6; i++) px(X + Math.floor(r() * 16), Y + Math.floor(r() * 16), r() < 0.5 ? '#bba57a' : '#d8c6a0');
  if (r() < 0.3) { let ax = X + Math.floor(r() * 16), ay = Y + Math.floor(r() * 16); for (let i = 0; i < 9; i++) { px(ax, ay, CRACK); ax += Math.floor(r() * 3) - 1; ay += r() < 0.6 ? 1 : 0; } }
  if (r() < 0.08) { const bx = X + 3 + Math.floor(r() * 10), by = Y + 4 + Math.floor(r() * 9); for (let i = 0; i < 4; i++) { x.fillStyle = pick(DEAD); x.fillRect(bx + i - 1, by - (i % 2) - 1, 1, 2 + (i % 2)); } }
}
// The walkable night is made of whole tiles, but it should look round: after the tiles, every pixel near the edge is
// grass inside the circle and bleached earth outside it (with a ragged, scorched rim).
export const edgeR = w => w.R + 6;
function roundEdge(x, L, r) {
  const w = L.ws, Rv = edgeR(w), x0 = Math.floor((w.cx - Rv - 24) / TILE), x1 = Math.ceil((w.cx + Rv + 24) / TILE);
  const y0 = Math.floor((w.cy - Rv - 24) / TILE), y1 = Math.ceil((w.cy + Rv + 24) / TILE);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const dc = Math.hypot(tx * TILE + 8 - w.cx, ty * TILE + 8 - w.cy);
    if (Math.abs(dc - Rv) > 20) continue;
    for (let py = 0; py < 16; py++) for (let pxx = 0; pxx < 16; pxx++) {
      const X = tx * TILE + pxx, Y = ty * TILE + py, d = Math.hypot(X + 0.5 - w.cx, Y + 0.5 - w.cy) - Rv + Math.sin(Math.atan2(Y - w.cy, X - w.cx) * 23) * 1.5;
      if (d < 0) { if (d > -16 && tileAt(tx, ty) === T.WALL) { x.fillStyle = r() < 0.15 ? BLADE[0] : GRASS[(X * 7 + Y * 3) % 4]; x.fillRect(X, Y, 1, 1); } continue; }
      if (tileAt(tx, ty) !== T.WALL || d < 10) { x.fillStyle = d < 3 ? '#3a3024' : d < 7 ? (r() < 0.5 ? '#6a5a42' : '#7a6a4e') : EARTH[(X * 5 + Y * 11) % 4]; x.fillRect(X, Y, 1, 1); }
    }
  }
}
// the sparring ring's stones, after the tiles
export function paintWorkshopExtras(x, L, r) {
  roundEdge(x, L, r);
  const g = L.ws.ring; if (!g) return;
  for (let a = 0; a < TAU; a += TAU / 44) {
    const sx = Math.round(g.x + Math.cos(a) * g.r), sy = Math.round(g.y + Math.sin(a) * g.r * 0.8);
    x.fillStyle = OUT; x.fillRect(sx - 2, sy - 1, 5, 3); x.fillStyle = r() < 0.5 ? '#7a7393' : '#8a83a0'; x.fillRect(sx - 1, sy - 1, 3, 2); x.fillStyle = '#a39db8'; x.fillRect(sx - 1, sy - 1, 2, 1);
  }
  x.globalAlpha = 0.25; x.fillStyle = '#4a3a2a'; x.beginPath(); x.ellipse(g.x, g.y, g.r - 6, (g.r - 6) * 0.8, 0, 0, TAU); x.fill(); x.globalAlpha = 1; // trampled dirt
}
export const inRing = k => { const g = G.level?.ws?.ring; return !!g && !k.dead && Math.hypot(k.x - g.x, (k.y - g.y) / 0.8) < g.r - 4; };

// The night's edge, on the ground: a faint shimmering line where it meets the daylight.
export function drawBubbleEdge(ctx) {
  const w = G.level?.ws; if (!w) return;
  const R = edgeR(w) + 2;
  ctx.globalAlpha = 0.22 + 0.08 * Math.sin(G.t * 1.8); ctx.strokeStyle = '#b77bff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(w.cx, w.cy, R, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 0.5; ctx.fillStyle = '#e0c8ff';
  for (let i = 0; i < 40; i++) { const a = i / 40 * TAU + G.t * 0.05, f = Math.sin(G.t * 2 + i * 1.7); if (f > 0.6) ctx.fillRect(Math.round(w.cx + Math.cos(a) * R), Math.round(w.cy + Math.sin(a) * R), 1, 1); }
  ctx.globalAlpha = 1;
}
// The lighting pass (main.js): the darkness stops at the edge of the night; outside, the Sun's light is everywhere.
export function cutDaylight(lctx, cam) {
  const w = G.level?.ws; if (!w) return;
  const x = (w.cx - cam.x) / 2, y = (w.cy - cam.y) / 2, g = lctx.createRadialGradient(x, y, (edgeR(w) - 4) / 2, x, y, (edgeR(w) + 44) / 2);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
  lctx.fillStyle = g; lctx.fillRect(0, 0, lctx.canvas.width, lctx.canvas.height);
}

// ---------------- each frame (host): the sparring ring
// A knight standing in the ring gets an invisible stand-in that the others' attacks can hit (attacks only look at
// monsters). A hit on it hurts its knight a little. Falling in the Workshop is harmless: you get back up.
export function updateWorkshop() {
  const L = G.level; if (!L?.ws?.ring) return;
  for (const k of G.knights.length ? G.knights : [G.player]) {
    const kid = k.kid ?? 0, e = G.enemies.find(o => o.kind === 'spar' && o.sparKid === kid);
    if (inRing(k)) {
      if (e) { e.x = k.x; e.y = k.y; e.hp = 1e9; }
      else { const n = new Enemy('spar', k.x, k.y); n.sparKid = kid; G.enemies.push(n); }
    } else if (e) G.enemies.splice(G.enemies.indexOf(e), 1);
  }
}

// ---------------- the moon pool (runs in YOUR browser: your skill tree is yours)
export function usePool(t) {
  if (!(G.poolArm > G.t)) { G.poolArm = G.t + 3; sfx.chime(); return; } // first press: are you sure?
  G.poolArm = 0;
  let back = 0; for (const id of Object.keys(G.tree || {})) back += NODE[id]?.cost || 0;
  G.tree = {}; G.materials[SHARD] = (G.materials[SHARD] || 0) + back;
  G.me.refreshStats?.(); G.me.hp = Math.min(G.me.hp, G.me.maxHp);
  sfx.crystal(); sfx.heal(); ring(t.x, t.y, '#c9c2f0', 4, 50, 0.6); ring(G.me.x, G.me.y, '#b77bff', 3, 30, 0.5); spark(t.x, t.y - 6, 4, '#e0c8ff', 20, 120, 0.8);
  if (back) addText(G.me.x, G.me.y - 30, '+' + back, '#7fe8ff', true);
}
export const poolLabel = () => G.poolArm > G.t ? 'CONFIRM' : 'RESET SKILLS';

// ---------------- after a run: the Moonstone grew?
export function workshopArrive() {
  const st = G.ws?.stage || 0;
  if (DEV.on) return; // (dev mode shows everything; that's not real growth)
  if (G.seenStage == null) G.seenStage = st;
  if (st > G.seenStage) {
    G.seenStage = st;
    const m = G.level.things.find(t => t.kind === 'moonstone');
    setTimeout(() => { banner('THE MOONSTONE GROWS', 'gold'); sfx.crystal(); sfx.chime(); if (m) { ring(m.x, m.y - 30, '#e0c8ff', 6, 120, 1.2); ring(m.x, m.y - 30, '#b77bff', 4, 80, 0.9); spark(m.x, m.y - 34, 6, '#e0c8ff', 30, 160, 1); } }, 1200);
  }
}

// ---------------- drawing the new things
const R_ = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
const statues = {};
function statueOf(boss) { // a boss's sprite carved in pale stone
  if (statues[boss] !== undefined) return statues[boss];
  const src = S[boss]; if (!src) return (statues[boss] = null);
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const x = c.getContext('2d'); x.drawImage(src, 0, 0);
  const im = x.getImageData(0, 0, c.width, c.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; const v = (d[i] * 0.3 + d[i + 1] * 0.55 + d[i + 2] * 0.15) / 255, s = v < 0.12 ? 0.2 : 0.45 + v * 0.5; d[i] = 150 * s + 40; d[i + 1] = 146 * s + 38; d[i + 2] = 170 * s + 48; }
  x.putImageData(im, 0, 0);
  return (statues[boss] = c);
}
const WS_THINGS = {
  lamp: { // an iron post with a pale moon-lantern
    draw(ctx, t) {
      const x = Math.round(t.x), y = Math.round(t.y), f = 0.75 + 0.25 * Math.sin(G.t * 2.3 + x);
      R_(ctx, x - 3, y - 2, 7, 3, OUT); R_(ctx, x - 2, y - 2, 5, 2, '#3a3450');
      R_(ctx, x - 1, y - 22, 3, 21, OUT); R_(ctx, x, y - 21, 1, 19, '#4a4560');
      R_(ctx, x - 4, y - 31, 9, 10, OUT); R_(ctx, x - 3, y - 30, 7, 1, '#4a4560'); R_(ctx, x - 3, y - 22, 7, 1, '#4a4560');
      ctx.globalAlpha = f; R_(ctx, x - 2, y - 29, 5, 7, '#9fd8ff'); R_(ctx, x - 1, y - 28, 2, 4, '#e8f8ff'); ctx.globalAlpha = 1;
      R_(ctx, x - 1, y - 33, 3, 2, OUT);
    },
    light: t => [t.x, t.y - 26, 80, 0.85, '#9fd8ff', 0.2],
  },
  dpsboard: { // a wooden board on two legs: the damage of your last flurry, and per second
    draw(ctx, t) {
      const x = Math.round(t.x), y = Math.round(t.y);
      R_(ctx, x - 13, y - 6, 3, 8, OUT); R_(ctx, x + 10, y - 6, 3, 8, OUT); R_(ctx, x - 12, y - 6, 1, 7, '#6b4a2e'); R_(ctx, x + 11, y - 6, 1, 7, '#6b4a2e');
      // two planks: 9 rows on top, 10 below the seam (each line of text is 7 rows with its outline, centered in its plank)
      R_(ctx, x - 16, y - 28, 32, 24, OUT); R_(ctx, x - 15, y - 27, 30, 22, '#5a3e26'); R_(ctx, x - 15, y - 27, 30, 1, '#7a5636'); R_(ctx, x - 15, y - 17, 30, 1, '#3a2614'); R_(ctx, x - 15, y - 16, 30, 1, '#7a5636');
      const ds = G.enemies.filter(e => e.kind === 'dummy'), last = ds.sort((a, b) => (b.hitAt || 0) - (a.hitAt || 0))[0];
      const total = last?.streak || 0, dps = last?.dps || 0;
      pixelText(ctx, String(total), x, y - 24, total ? '#ffe066' : '#8a7a60');
      pixelText(ctx, dps + '/S', x, y - 13, dps ? '#ffb35c' : '#8a7a60');
    },
  },
  stall: { // a market stall with a midnight-blue awning and a moon on it; a hooded Moon Knight minds it
    draw(ctx, t) {
      const x = Math.round(t.x), y = Math.round(t.y);
      // the trader behind the counter (a Moon Knight: no light in its face)
      R_(ctx, x - 6, y - 26, 12, 14, OUT); R_(ctx, x - 5, y - 25, 10, 13, '#2e2a4a'); R_(ctx, x - 4, y - 23, 8, 6, '#0b0910');
      R_(ctx, x - 3, y - 21, 1, 1, '#7fe8ff'); R_(ctx, x + 2, y - 21, 1, 1, '#7fe8ff');
      // posts and awning
      R_(ctx, x - 40, y - 40, 3, 38, OUT); R_(ctx, x + 37, y - 40, 3, 38, OUT); R_(ctx, x - 39, y - 39, 1, 36, '#6b4a2e'); R_(ctx, x + 38, y - 39, 1, 36, '#6b4a2e');
      R_(ctx, x - 43, y - 46, 86, 10, OUT);
      for (let i = 0; i < 10; i++) R_(ctx, x - 42 + i * 8.4, y - 45, 8, 8, i % 2 ? '#2a3a6a' : '#3a4c86');
      for (let i = 0; i < 10; i++) R_(ctx, x - 42 + i * 8.4 + 1, y - 37, 6, 2, i % 2 ? '#2a3a6a' : '#3a4c86');
      ctx.fillStyle = '#e8e2ff'; ctx.beginPath(); ctx.arc(x, y - 41, 4, 0, TAU); ctx.fill(); ctx.fillStyle = '#2a3a6a'; ctx.beginPath(); ctx.arc(x + 2, y - 42, 3.5, 0, TAU); ctx.fill(); // a crescent moon
      // counter
      R_(ctx, x - 40, y - 12, 80, 12, OUT); R_(ctx, x - 39, y - 11, 78, 3, '#7a5636'); R_(ctx, x - 39, y - 8, 78, 7, '#5a3e26');
      for (let i = 0; i < 6; i++) R_(ctx, x - 36 + i * 13, y - 7, 1, 5, '#4a321e');
    },
    light: t => [t.x, t.y - 20, 70, 0.7, '#9fb4ff', 0.18],
  },
  ringpost: {
    draw(ctx, t) {
      const x = Math.round(t.x), y = Math.round(t.y);
      R_(ctx, x - 3, y - 18, 7, 19, OUT); R_(ctx, x - 2, y - 17, 5, 17, '#6b6480'); R_(ctx, x - 2, y - 17, 5, 2, '#a39db8'); R_(ctx, x - 2, y - 2, 5, 2, '#4a4560');
      ctx.globalAlpha = 0.6 + 0.3 * Math.sin(G.t * 3 + x); R_(ctx, x, y - 12, 1, 2, '#b77bff'); ctx.globalAlpha = 1;
    },
  },
  trophy: { // a plinth; a stone statue of the boss once you've beaten it
    draw(ctx, t) {
      const x = Math.round(t.x), y = Math.round(t.y);
      R_(ctx, x - 9, y - 9, 18, 10, OUT); R_(ctx, x - 8, y - 8, 16, 3, '#7a7393'); R_(ctx, x - 8, y - 8, 16, 1, '#a39db8'); R_(ctx, x - 7, y - 5, 14, 5, '#4a4560');
      if (!t.got) { ctx.globalAlpha = 0.3; R_(ctx, x - 1, y - 8, 2, 1, '#e0c8ff'); ctx.globalAlpha = 1; return; }
      const im = statueOf(t.boss); if (!im) return;
      const s = Math.min(1, 46 / im.height, 40 / im.width);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(im, Math.round(x - im.width * s / 2), Math.round(y - 8 - im.height * s), Math.round(im.width * s), Math.round(im.height * s));
    },
    light: t => t.got ? [t.x, t.y - 24, 46, 0.6, '#e0c8ff', 0.12] : null,
  },
  moonpool: { // a round pool of still water with the moon in it
    draw(ctx, t) {
      const x = Math.round(t.x), y = Math.round(t.y);
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(x, y, 26, 15, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#7a7393'; ctx.beginPath(); ctx.ellipse(x, y, 25, 14, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#0e1430'; ctx.beginPath(); ctx.ellipse(x, y + 1, 21, 11, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#162050'; ctx.beginPath(); ctx.ellipse(x, y + 2, 18, 8, 0, 0, TAU); ctx.fill();
      const wob = Math.sin(G.t * 1.5) * 1.5, armed = G.poolArm > G.t;
      ctx.globalAlpha = 0.85; ctx.fillStyle = armed ? '#f0d8ff' : '#e8e2ff'; ctx.beginPath(); ctx.ellipse(x + wob, y + 1, 6, 4, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#162050'; ctx.beginPath(); ctx.ellipse(x + wob + 3, y, 5, 3.5, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; // its reflection: a crescent
      for (let i = 0; i < 4; i++) { const a = G.t * 0.7 + i * 1.6, f = Math.sin(G.t * 3 + i * 2); if (f > 0.3) R_(ctx, Math.round(x + Math.cos(a) * 14), Math.round(y + 2 + Math.sin(a) * 6), 2, 1, '#9fd8ff'); }
      if (armed) { ctx.globalAlpha = 0.4 + 0.3 * Math.sin(G.t * 12); ctx.strokeStyle = '#e0c8ff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y + 1, 23, 13, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
    },
    light: t => [t.x, t.y - 4, 80, 0.8, '#c9c2f0', 0.25],
  },
};

// ---------------- the training dummy and the sparring stand-in (props, so they never fight back)
const DUMMY = [
  '....hhhhh....',
  '...hHHHHHh...',
  '...hHkHkHh...',
  '...hHHHHHh...',
  '....hHhHh....',
  '.....rrr.....',
  'wWWWWSSSWWWWw',
  'wwwwSsSsSwwww',
  '....SSsSS....',
  '....SsSSS....',
  '....rrrrr....',
  '....SSSsS....',
  '....SsSSS....',
  '.....SSs.....',
  '......P......',
  '......P......',
  '......P......',
  '......P......',
  '....PPPPP....',
];
export function initWorkshop() {
  Object.assign(SPECIAL, WS_THINGS);
  Object.assign(PROMPT_Y, { moonpool: 26 });
  ENEMY_DEFS.dummy = { hp: 1e9, r: 6, h: 22, kbRes: 1, blood: '#d8c48a', drops: [], prop: true };
  ENEMY_DEFS.spar = { hp: 1e9, r: 7, h: 20, kbRes: 1, blood: '#ffffff', drops: [], prop: true };
  HOOKS.dummy = {
    sprite: () => 'dummy',
    hurt(e, dmg) { // keeps count: a new flurry starts after 3 seconds without a hit
      if (!(G.t - (e.hitAt || -9) < 3)) { e.streak = 0; e.from = G.t; }
      e.streak += dmg; e.hitAt = G.t; e.dps = Math.round(e.streak / Math.max(1, G.t - e.from + 0.4)); e.hp = 1e9;
      addText(e.x + rand(-5, 5), e.y - 30, dmg, '#ffe066');
      return dmg;
    },
  };
  HOOKS.spar = {
    hidden: () => true,
    hurt(e, dmg) {
      const atk = G.player, k = (G.knights.length ? G.knights : [G.player]).find(o => (o.kid ?? 0) === e.sparKid);
      if (!k || atk === k || !inRing(atk) || k.dead) return false;
      k.hurt(Math.max(1, Math.round(dmg * 0.35)), atk.x, atk.y);
      return false;
    },
  };
  S.dummy = makeSprite(outlineGrid(DUMMY), { h: '#8a6a40', H: '#b8945e', k: '#3a2818', r: '#6b4a2e', w: '#5a3e26', W: '#7a5636', S: '#d8c48a', s: '#b09a62', P: '#5a3e26' });
  S.dummyW = silhouette(S.dummy, '#ffffff'); S.dummyT = silhouette(S.dummy, '#ffb347');
  G.onBossDown = kind => { G.trophies = [...new Set([...(G.trophies || []), kind])]; };
}
