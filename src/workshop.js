// ===================== THE WORKSHOP =====================
// The Moon Knights' home: a clearing in a dark pine forest, under the Moonstone's night. The knights gave up their own
// light for the Moon, so they can only live where it's night (forest.js grows the forest, the trails and the mist).
//
// The Moonstone grows in stages as you bring it shards (G.moonFed: every shard you've ever picked up, saved with your
// account). Each stage a trail opens through the trees to a new glade:
//   0  the forge, the Moonstone, the portal and the mirror shrine
//   1  the training yard (it shows the damage you do)       2  the shard shop (new wares every day)
//   3  the sparring ring (ring the gong to fight each other)  4  the trophy hall (a statue of every boss you've beaten)
//   5  the moon pool (reset your skill tree)
// In co-op everything here follows the HOST's progress: the host sends it with the level (G.ws, net.js levelInfo).

import { G, dist, rand, TAU } from './state.js';
import { crisp } from './view.js';
import { S, OUT, makeSprite, silhouette, outlineGrid } from './sprites.js';
import { T, tileAt, free, solidAt, clearLine } from './world.js';
import { teleport, reviveAll } from './room.js';
import { ctxRun, NET, sendTo, broadcast } from './net.js';
import { SPECIAL, PROMPT_Y } from './specials.js';
import { RECIPES, rarityOf } from './forge.js';
import { SHARD, DEV } from './materials.js';
import { NODE } from './moontree.js';
import { ENEMY_DEFS, HOOKS, Enemy } from './enemies.js';
import { spark, ring, addText, pixelText, banner } from './fx.js';
import { sfx } from './sfx.js';
import { textured, texel, decal, pic } from './decor.js';
import { growForest, plantForest, paintForest } from './forest.js';

const TILE = 16;
export const STAGE_AT = [0, 8, 20, 40, 65, 95]; // shards ever brought back, for each stage
export const MAX_STAGE = STAGE_AT.length - 1;
export const stageOf = fed => DEV.on ? MAX_STAGE : STAGE_AT.filter(n => (fed || 0) >= n).length - 1;
export const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5); // (local midnight)
const TROPHIES = [['warden', 'hound', 'golem'], ['matriarch', 'gemcutter', 'prismheart'], ['elderstag', 'briarwitch', 'heartwood']]; // one row per dungeon
const SHARD_PRICE = [3, 5, 10, 20, 40]; // by rarity

// What the host's Workshop looks like right now (sent to friends with the level).
export function workshopInfo() {
  const day = today(), sold = G.shopSold?.day === day ? G.shopSold.list : [];
  return { stage: stageOf(G.moonFed), troph: G.trophies || [], day, sold: sold.slice(), ranch: G.ranch?.info() };
}

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// today's wares: two Rare, one Epic, and one Epic (sometimes Legendary). Same for everyone on the same day.
export function dailyWares(day) {
  const r = mulberry(day * 7919 + 13), out = [];
  const of = q => Object.keys(RECIPES).filter(t => !t.startsWith('rune_') && rarityOf(t) === q && !out.includes(t));
  for (const q of [1, 1, 2, r() < 0.15 ? 3 : 2]) { const pool = of(q); if (pool.length) out.push(pool[Math.floor(r() * pool.length)]); }
  return out;
}

// The glades each stage opens, in tiles from the Moonstone (forest.js growForest).
const GLADES = [
  { glades: [[0, -0.8, 9.6, 8.6]], trails: [[[0, -6], [0, 5]], [[-6, 0], [6, 0]]] },
  { glades: [[20, 1, 9.6, 6.8]], trails: [[[0, 0], [8, 0.6], [12.5, 1.8], [16, 2]]], bare: [[16.5, 2, 4.6, 3.4], [20, 6, 5, 1]] },
  { glades: [[-19.5, 3, 7.8, 6]], trails: [[[0, 0], [-8, 1.6], [-12, 3.4], [-17, 3.4], [-22, 4]]] },
  { glades: [[0, 19.6, 12, 8.8], [-4, 12, 4, 2.6]], trails: [[[0, 0], [0.4, 6], [-0.6, 9], [0, 13]]] },
  { glades: [[-16, -14.6, 8.8, 7.4]], trails: [[[0, 0], [-5, -5.4], [-9, -8], [-12, -12], [-16, -13]]] },
  { glades: [[17, -14.6, 7, 6.2]], trails: [[[0, 0], [5, -5.4], [9, -9], [12, -12], [15, -13]]] },
];
const CART = { x: 20, y: 6, reach: 44 }; // (the dummy that rolls back and forth)
// ---------------- building it (room.js's hub template calls this)
export function buildWorkshop(m, a, L) {
  const ws = G.ws || workshopInfo(), st = ws.stage, cx = m.dcx, cy = m.dcy;
  L.ws = { cx: cx * TILE + 8, cy: cy * TILE + 8, stage: st };
  const open = GLADES.slice(0, st + 1); if (ws.ranch?.open) open.push(G.ranch.glade(ws.ranch.lv));
  const W = growForest(L, cx, cy, { glades: open.flatMap(g => g.glades), trails: open.flatMap(g => g.trails), bare: open.flatMap(g => g.bare || []) });
  for (let y = m.ty0; y <= m.ty1; y++) for (let x = m.tx0; x <= m.tx1; x++) if (W.f(x * TILE + 8, y * TILE + 8) > 0) L.tiles[y * L.cols + x] = T.WALL; // (between the trees)
  // furnishings: standing on this tile. wide: how many tiles it blocks (0: walk through it). light: [size, color, strength, height]
  const put = (n, tx, ty, wide = 1, o = {}) => { W.decor.push({ n, x: (cx + tx) * TILE + 8 + (o.dx || 0), y: (cy + ty) * TILE + 14, ...o }); for (let i = 0; i < wide; i++) a.block(cx + tx - (wide >> 1) + i, cy + ty); };
  // the four from the start
  G.forge = a.thing({ kind: 'forge', x: (cx - 6) * TILE, y: (cy - 1) * TILE }); a.block(cx - 7, cy - 2); a.block(cx - 6, cy - 2);
  a.thing({ kind: 'portal', x: cx * TILE + 8, y: (cy - 7) * TILE + 4, to: 'dungeon', dest: null });
  a.thing({ kind: 'shrine', x: (cx + 6) * TILE + 8, y: (cy - 1) * TILE }); a.block(cx + 6, cy - 2);
  a.thing({ kind: 'moonstone', x: cx * TILE + 8, y: cy * TILE + 14, stage: st }); a.block(cx, cy);
  for (const [dx, dy] of [[-4, -5], [4, -5], [-7, 3], [7, 3]]) lamp(a, cx + dx, cy + dy);
  if (st >= 1) { // the training yard: a ring of dummies, a dummy on a cart, and an archery range
    for (const [x, y] of [[16, 0], [18, 2], [14, 2], [16, 4]]) a.prop('dummy', cx + x, cy + y);
    a.prop('cartdummy', cx + CART.x, cy + CART.y);
    for (const y of [-2, 1, 4]) a.prop('target', cx + 27, cy + y);
    a.thing({ kind: 'dpsboard', x: (cx + 20) * TILE + 16, y: (cy - 4) * TILE + 2 }); a.block(cx + 20, cy - 5); a.block(cx + 21, cy - 5);
    put('rack', 15, -4, 3); put('armorstand', 18, -4); put('armsbarrel', 21, -2); put('logpile', 25, -4, 3); put('bench', 13, 6, 3, { flip: true }); put('moonbanner', 23, -3); put('logpile', 26, 6, 2, { flip: true });
    lamp(a, cx + 24, cy + 7);
  }
  if (st >= 2) { // the shard shop: a stall and today's wares, with the trader's wagon behind
    a.thing({ kind: 'stall', x: (cx - 19) * TILE + 8, y: (cy + 1) * TILE }); for (let x = cx - 21; x <= cx - 17; x++) a.block(x, cy);
    dailyWares(ws.day).forEach((item, i) => a.thing({ kind: 'pedestal', item, shards: SHARD_PRICE[rarityOf(item)], daily: i, sold: ws.sold.includes(i), x: (cx - 22 + i * 2) * TILE + 8, y: (cy + 5) * TILE + 10 }));
    put('wagon', -24, 1, 3); put('crates', -15, 0, 3); put('moonfire', -25, 5, 1, { light: [84, '#7fb8ff', 0.3, 10] }); put('bench', -24, 7, 3); put('signlamp', -10, 2, 1, { light: [60, '#ffdf9a', 0.18, 24] });
    lamp(a, cx - 14, cy + 6);
  }
  if (st >= 3) { // the sparring ring: stones on the ground (painted), four posts, and cover to fight around
    L.ws.ring = { x: cx * TILE + 8, y: (cy + 20) * TILE, r: 9 * TILE };
    for (const [dx, dy] of [[-8, 14], [8, 14], [-8, 26], [8, 26]]) { a.thing({ kind: 'ringpost', x: (cx + dx) * TILE + 8, y: (cy + dy) * TILE + 14 }); a.block(cx + dx, cy + dy); }
    for (const [dx, dy, w, d, h] of [[-1, 19, 3, 2, 15], [-5, 17, 2, 1, 20], [4, 17, 2, 1, 20], [-5, 22, 2, 1, 20], [4, 22, 2, 1, 20]]) { // (tiles wide, tiles deep, pixels tall)
      a.thing({ kind: 'cover', w: w * TILE, d: d * TILE, h, x: (cx + dx) * TILE + w * 8, y: (cy + dy + d) * TILE - 1 });
      for (let x = 0; x < w; x++) for (let y = 0; y < d; y++) a.block(cx + dx + x, cy + dy + y);
    }
    a.thing({ kind: 'gong', x: (cx - 5) * TILE + 8, y: (cy + 12) * TILE + 2, phase: null, n: 0, fighters: [], champ: G.sparChamp ?? null, rung: 0 }); for (let i = -6; i <= -4; i++) a.block(cx + i, cy + 11);
    put('bench', 5, 12, 3); put('moonbanner', -7, 12); put('moonbanner', 7, 12); put('bench', -11, 21, 0); put('bench', 11, 21, 0, { flip: true });
  }
  if (st >= 4) { // the trophy hall: a row of plinths for each dungeon
    TROPHIES.forEach((row, j) => row.forEach((boss, i) => {
      const tx = cx - 20 + i * 4, ty = cy - 18 + j * 4;
      a.thing({ kind: 'trophy', boss, got: ws.troph.includes(boss), x: tx * TILE + 8, y: ty * TILE + 14 }); a.block(tx, ty);
    }));
    put('column', -23, -16); put('column', -9, -16); put('column', -22, -10); put('ruinwall', -18, -21, 3); put('ruinwall', -14, -21, 3, { flip: true }); put('moonslab', -16, -22);
    lamp(a, cx - 18, cy - 12); lamp(a, cx - 14, cy - 12); lamp(a, cx - 18, cy - 16); lamp(a, cx - 14, cy - 16);
  }
  if (st >= 5) { // the moon pool
    a.thing({ kind: 'moonpool', x: (cx + 17) * TILE + 8, y: (cy - 15) * TILE + 8 });
    for (let x = cx + 16; x <= cx + 18; x++) for (let y = cy - 16; y <= cy - 15; y++) a.block(x, y);
    const gem = { light: [90, '#5fe0cf', 0.3, 16] }; put('crystalA', 13, -18, 2, gem); put('crystalD', 21, -17, 2, gem); put('crystalB', 21, -12, 2, gem); put('moonslab', 17, -20);
    for (const [n, x, y] of [['moonflowers', 14, -13], ['tealflowers', 19, -12], ['moonflowers', 20, -14], ['tealflowers', 13, -15], ['moonflowers', 16, -11]]) put(n, x, y, 0);
  }
  if (ws.ranch?.open) G.ranch.build(m, a, L, cx, cy, ws.ranch.lv); // the moon pets (ranch.js)
  plantForest(L, st);
}
const lamp = (a, x, y) => { a.thing({ kind: 'lamp', x: x * TILE + 8, y: y * TILE + 14 }); a.block(x, y); };

// the sparring ring's stones, after the tiles
export function paintWorkshopExtras(x, L, r) {
  paintForest(x, L);
  for (let ty = 0; ty < L.rows; ty++) for (let tx = 0; tx < L.cols; tx++) if (tileAt(tx, ty) === T.FLOOR && r() < 0.03 && L.woods.trail(tx * TILE + 8, ty * TILE + 8) > 1) decal(x, r() < 0.5 ? 'bloomT' : 'bloomV', tx * TILE + 8, ty * TILE + 8, 0.15);
  if (textured('flag')) for (let j = -66; j <= 66; j++) for (let i = -66; i <= 66; i++) { // a round paved court around the Moonstone, its edge broken by grass
    const a = Math.atan2(j, i), X = Math.round(L.ws.cx) + i, Y = Math.round(L.ws.cy) + j, d = Math.hypot(i, j) + Math.sin(a * 11) * 1.6 + Math.sin(a * 23 + 1) * 1.3; if (d > 60) continue;
    x.fillStyle = d > 58.5 ? '#14202a' : texel('flag', X, Y); x.fillRect(X, Y, 1, 1);
  }
  const g = L.ws.ring; if (!g) return;
  for (let a = 0; a < TAU; a += TAU / 96) {
    const sx = Math.round(g.x + Math.cos(a) * g.r), sy = Math.round(g.y + Math.sin(a) * g.r * 0.8);
    x.fillStyle = OUT; x.fillRect(sx - 2, sy - 1, 5, 3); x.fillStyle = r() < 0.5 ? '#7a7393' : '#8a83a0'; x.fillRect(sx - 1, sy - 1, 3, 2); x.fillStyle = '#a39db8'; x.fillRect(sx - 1, sy - 1, 2, 1);
  }
  x.globalAlpha = 0.25; x.fillStyle = '#4a3a2a'; x.beginPath(); x.ellipse(g.x, g.y, g.r - 6, (g.r - 6) * 0.8, 0, 0, TAU); x.fill(); x.globalAlpha = 1; // trampled dirt
}
// how far out from the middle of the ring (1 = on the stones)
const ringD = o => { const g = G.level?.ws?.ring; return g ? Math.hypot(o.x - g.x, (o.y - g.y) / 0.8) / g.r : 9; };

// ---------------- the sparring ring: a real match between knights
// Ring the gong: a short countdown, and whoever is standing in the ring when it ends fights. The last one up wins and
// wears the crown. The host runs it; the state lives on the gong (phase, n, fighters, champ), so friends get it with
// everything else in the room. Each fighter gets an invisible stand-in ('spar') that the others' attacks can hit
// (attacks only look at monsters). Your own stand-in is marked dead for you, so your runes never aim at yourself.
const COUNT = 5, LIMIT = 120, SPAR_MUL = 0.5, SPAR_CAP = 0.3; // (a hit does half its damage, and never more than 30% of your health)
const knights = () => G.knights.length ? G.knights : [G.player], kidOf = k => k.kid ?? 0;
const gong = () => G.level?.ws?.ring ? G.level.things.find(t => t.kind === 'gong') : null;
const fighting = (t, k) => t?.phase === 'fight' && t.fighters.includes(kidOf(k));
const myKid = () => kidOf(G.me);
export const sparring = () => gong()?.phase === 'fight' || gong()?.phase === 'over';
G.sparSync = (kid = myKid()) => { for (const e of G.enemies) if (e.kind === 'spar') e.dead = e.sparKid === kid; };
let hits = [];
const AILS = ['burn', 'poison', 'chill', 'bleed'];
// Cover stops everything, not just arrows: a hit doesn't land if there's stone right beside you on the side it comes
// from and the attacker can't see you. (dx, dy) = the way the hit is going.
function covered(by, e, dx, dy) {
  const l = Math.hypot(dx, dy); if (!l || clearLine(by.x, by.y, e.x, e.y)) return false;
  for (let i = 4; i <= 28; i += 4) { const x = e.x - dx / l * i, y = e.y - dy / l * i; if (solidAt(x, y)) { spark(x, y, 10, '#a39db8', 6, 70); return true; } }
  return false;
}
export function updateWorkshop(dt) { // host, each frame
  const cart = G.enemies.find(e => e.kind === 'cartdummy'); if (cart) cart.x = (cart.homeX ??= cart.x) + Math.sin(G.t * 0.8) * CART.reach;
  const t = gong(); if (!t) return;
  const ks = knights();
  if (t.phase === 'count' || t.phase === 'fight' || t.phase === 'over') t.left = (t.left ?? 0) - dt;
  if (t.phase === 'count') {
    const n = Math.max(0, Math.ceil(t.left)); if (n !== t.n) { t.n = n; if (n) sfx.chime(); }
    if (t.left <= 0) {
      const f = ks.filter(k => !k.dead && !k.ready && ringD(k) < 0.95);
      if (f.length < 2) { t.phase = null; sfx.fizzle(); } else startSpar(t, f);
    }
  } else if (t.phase === 'fight') {
    const up = () => ks.filter(k => fighting(t, k) && !k.dead);
    for (const k of up()) {
      let e = G.enemies.find(o => o.kind === 'spar' && o.sparKid === kidOf(k));
      if (!e) { e = new Enemy('spar', k.x, k.y); e.sparKid = kidOf(k); e.hp = e.maxHp = 1e6; G.enemies.push(e); }
      const dot = 1e6 - e.hp; // burning, poison and bleeding count straight off the stand-in's health
      if (dot > 0) { k.hp -= dot * 0.5; if (k.hp <= 0) ctxRun(k, () => k.die()); }
      Object.assign(e, { x: k.x, y: k.y, hp: 1e6, ivx: 0, ivy: 0, stun: 0, frozen: 0 });
    }
    for (const e of G.enemies) if (e.kind === 'spar') { // a hit stopped by cover doesn't leave you burning either
      if (e.saved && !hits.some(h => h.kid === e.sparKid)) for (const f of AILS) e[f] = Math.min(e[f] || 0, e.ails?.[f] || 0);
      e.saved = false; e.ails = {}; for (const f of AILS) e.ails[f] = e[f] || 0;
    }
    const now = hits; hits = [];
    for (const h of now) {
      const k = up().find(o => kidOf(o) === h.kid), by = ks.find(o => kidOf(o) === h.by); if (!k || !by) continue;
      Object.assign(k, { lastLit: true, windRoom: G.zone, phoenixFloor: G.seed }); // (last-chance powers are for real runs)
      const r = ctxRun(k, () => k.hurt(Math.max(1, Math.round(Math.min(k.maxHp * SPAR_CAP, h.dmg * SPAR_MUL))), by.x, by.y, { heavy: h.big }));
      if (r === 'parry') stagger(by, k);
    }
    for (const e of G.enemies.filter(o => o.kind === 'spar')) if (!up().some(k => kidOf(k) === e.sparKid)) G.enemies.splice(G.enemies.indexOf(e), 1);
    G.sparSync();
    t.n = Math.max(0, Math.ceil(t.left));
    const left = up();
    if (left.length <= 1 || t.left <= 0) { // it's over (time up: whoever has the most health left)
      const win = left.sort((a, b) => b.hp / b.maxHp - a.hp / a.maxHp)[0];
      t.champ = G.sparChamp = win ? kidOf(win) : null; t.won = win ? win.name || 'KNIGHT' : null; t.phase = 'over'; t.left = 2.5;
      dropStandIns(); sfx.clear();
      if (win) { ring(win.x, win.y, '#ffe066', 4, 50, 0.6); spark(win.x, win.y, 20, '#ffe066', 30, 150, 0.9); }
    }
  } else if (t.phase === 'over' && t.left <= 0) {
    const g = G.level.ws.ring, f = ks.filter(k => t.fighters.includes(kidOf(k)));
    if (ks.some(k => k.dead)) reviveAll(null, g.x, g.y + 40); // (in front of the middle rock)
    for (const k of f) Object.assign(k, { hp: k.maxHp, lastLit: false, windRoom: null });
    t.phase = null; t.fighters = [];
  }
}
function dropStandIns() { hits = []; G.enemies = G.enemies.filter(e => e.kind !== 'spar'); }
function startSpar(t, f) {
  const g = G.level.ws.ring; hits = [];
  t.phase = 'fight'; t.left = LIMIT; t.n = LIMIT; t.fighters = f.map(kidOf); t.champ = G.sparChamp = null;
  f.forEach((k, i) => { // everyone starts at full health, spread around the ring
    const a = Math.PI + i / f.length * TAU; k.hp = k.maxHp; k.action = null;
    teleport(k, g.x + Math.cos(a) * g.r * 0.62, g.y + Math.sin(a) * g.r * 0.62 * 0.8);
  });
  sfx.roar();
}
function stagger(k, by) { // parried: thrown back and wide open for a moment
  const a = Math.atan2(k.y - by.y, k.x - by.x), dvx = Math.cos(a) * 200, dvy = Math.sin(a) * 200;
  if (k === G.me) { k.ivx += dvx; k.ivy += dvy; k.guardBreak = 0.55; k.blocking = false; k.action = null; }
  else sendTo(k.kid, ['hurt', { dvx, dvy, iframes: 0, guardBreak: 0.55, flash: 0.1, r: 'break' }]);
}
// Every browser, each frame: announcements, and keeping your own knight in the ring (or out of it, if you're watching).
let was = null, wasAt = null;
export function updateRing() {
  const t = gong(); if (!t) { was = null; wasAt = null; return; }
  if (wasAt !== G.level) { wasAt = G.level; was = t.phase; }
  if (t.phase !== was) {
    if (t.phase === 'count') banner('STEP INTO THE RING', 'gold');
    if (t.phase === 'fight') banner('FIGHT!', 'red');
    if (t.phase === 'over') banner(t.won ? t.won.toUpperCase() + ' WINS!' : 'DRAW', 'gold');
    was = t.phase;
  }
  if (t.phase !== 'fight') return;
  const p = G.me, g = G.level.ws.ring, d = ringD(p), into = fighting(t, p), lim = into ? 0.93 : 1.06;
  if (p.dead || (into ? d <= lim : d >= lim)) return;
  const k = lim / (d || 0.01), x = d < 0.01 ? g.x : g.x + (p.x - g.x) * k, y = d < 0.01 ? g.y + g.r * lim * 0.8 : g.y + (p.y - g.y) * k;
  if (free(x, y, p.r * 0.8)) { p.x = x; p.y = y; }
}
// over everyone: health bars while fighting, the countdown, and the winner's crown
export function drawRing(ctx) {
  const t = gong(); if (!t) return;
  const g = G.level.ws.ring;
  for (const k of G.knights) {
    if (k.dead) continue;
    const x = Math.round(k.x), y = Math.round(k.y);
    if (fighting(t, k)) { R_(ctx, x - 13, y - 31, 26, 5, OUT); R_(ctx, x - 12, y - 30, 24, 3, '#3a2030'); R_(ctx, x - 12, y - 30, Math.max(1, Math.round(24 * Math.max(0, k.hp) / k.maxHp)), 3, k === G.me ? '#7dff9a' : '#ff5c6c'); }
    if (t.champ === kidOf(k)) { const cy = y - 51 + Math.round(Math.sin(G.t * 3)); R_(ctx, x - 6, cy - 1, 13, 7, OUT); R_(ctx, x - 5, cy + 2, 11, 3, '#ffe066'); for (const o of [-5, 0, 5]) R_(ctx, x + o - (o > 0 ? 1 : 0), cy, o ? 2 : 1, 3, '#ffe066'); R_(ctx, x, cy + 3, 1, 1, '#ff5c6c'); }
  }
  if (t.phase === 'count' && t.n) pixelText(ctx, String(t.n), g.x, g.y - 10, '#ffe066', 3);
  if (t.phase === 'fight' && t.n <= 10) pixelText(ctx, String(t.n), g.x, g.y - g.r * 0.8 + 12, '#ffe066', 2);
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
  const src = S[boss]; if (!src) return null;
  if (statues[boss]?.src === src) return statues[boss]; // (made again once the painted boss has loaded)
  const h0 = src.tall ? Math.min(src.height, src.tall + 2) : src.height, y0 = src.px ? src.height - (src.foot || 0) - h0 : 0, k = src.px ? Math.min(1, 40 / h0) : 1;
  const c = document.createElement('canvas'); c.width = Math.round(src.width * k); c.height = Math.round(h0 * k); c.src = src;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = k < 1; x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, y0, src.width, h0, 0, 0, c.width, c.height);
  const im = x.getImageData(0, 0, c.width, c.height), d = im.data;
  for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 110 ? 255 : 0;
  for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; const v = (d[i] * 0.3 + d[i + 1] * 0.55 + d[i + 2] * 0.15) / 255, s = v < 0.12 ? 0.2 : 0.45 + v * 0.5; d[i] = 150 * s + 40; d[i + 1] = 146 * s + 38; d[i + 2] = 170 * s + 48; }
  x.putImageData(im, 0, 0);
  return (statues[boss] = c);
}
let rungN = 0, rungAt = -9; // (the gong's swing)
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
      const ds = G.enemies.filter(e => DUMMIES.includes(e.kind)), last = ds.sort((a, b) => (b.hitAt || 0) - (a.hitAt || 0))[0];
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
  gong: { // a bronze moon-gong in a wooden frame: strike it to start a match
    range: 38,
    label: t => t.phase ? null : knights().length < 2 ? 'NEEDS 2 KNIGHTS' : 'FIGHT',
    use(t) {
      if (t.phase || knights().length < 2) { sfx.fizzle(); return; }
      Object.assign(t, { phase: 'count', left: COUNT, n: COUNT, rung: (t.rung || 0) + 1 }); sfx.wave(); ring(t.x, t.y - 16, '#ffe066', 4, 60, 0.6);
    },
    draw(ctx, t) {
      const x = Math.round(t.x), y = Math.round(t.y);
      if (t.rung !== rungN) { if (t.rung > (rungN ?? 0)) rungAt = G.t; rungN = t.rung; }
      const age = G.t - rungAt, sw = age < 2.5 ? Math.round(Math.sin(age * 22) * 2.5 * (1 - age / 2.5)) : 0;
      const im = pic('gong'); if (im) { // painted: the frame stays still, the disc swings
        const X = x - (im.width >> 1), Y = y + 2 - im.height; ctx.drawImage(im, X, Y);
        if (sw) { ctx.fillStyle = 'rgba(255,224,102,0.35)'; ctx.beginPath(); ctx.arc(x + sw, y - 20, 13, 0, TAU); ctx.fill(); ctx.drawImage(im, 11, 9, 26, 30, X + 11 + sw, Y + 9, 26, 30); }
        return;
      }
      R_(ctx, x - 15, y - 34, 4, 36, OUT); R_(ctx, x + 12, y - 34, 4, 36, OUT); R_(ctx, x - 14, y - 33, 2, 34, '#6b4a2e'); R_(ctx, x + 13, y - 33, 2, 34, '#6b4a2e');
      R_(ctx, x - 18, y - 37, 37, 5, OUT); R_(ctx, x - 17, y - 36, 35, 3, '#7a5636'); R_(ctx, x - 17, y - 36, 35, 1, '#9a7048');
      R_(ctx, x - 5 + sw, y - 32, 1, 5, '#c9c2f0'); R_(ctx, x + 6 + sw, y - 32, 1, 5, '#c9c2f0');
      const disc = (r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + 0.5 + sw, y - 17, r, 0, TAU); ctx.fill(); };
      disc(11, OUT); disc(10, '#8a5a24'); disc(9, '#d09a3c'); disc(6, '#b07c2c'); disc(4, '#ffe066');
      ctx.fillStyle = '#b07c2c'; ctx.beginPath(); ctx.arc(x + 2.5 + sw, y - 18, 3.2, 0, TAU); ctx.fill(); // a crescent moon
    },
    light: t => [t.x, t.y - 17, 60, 0.7, '#ffe066', 0.16],
  },
  cover: { // a block of old moonstone-veined rock to hide behind: a top and a front face
    draw(ctx, t) {
      const x = Math.round(t.x - t.w / 2), y = Math.round(t.y) + 1, w = t.w, top = y - t.d - t.h, face = y - t.h;
      R_(ctx, x + 1, top, w - 2, y - top, OUT); R_(ctx, x, top + 2, w, y - top - 3, OUT);
      R_(ctx, x + 1, top + 2, w - 2, t.d - 2, '#7a7393'); R_(ctx, x + 2, top + 1, w - 4, 1, '#a39db8'); R_(ctx, x + 1, top + 2, 1, t.d - 3, '#a39db8');
      R_(ctx, x + 1, face, w - 2, t.h - 2, '#4f4966'); R_(ctx, x + 1, face, w - 2, 1, '#8a83a0'); R_(ctx, x + 1, y - 5, w - 2, 3, '#3b364e');
      for (let i = 0; i < w / 6; i++) { // chips, cracks and moss, always in the same places
        const a = (i * 37 + w) % (w - 8) + 3, b = (i * 23 + 5) % (t.d - 6) + 3;
        R_(ctx, x + a, top + b, 3, 1, '#645d7c'); R_(ctx, x + (a * 3) % (w - 8) + 3, top + (b * 5) % (t.d - 5) + 3, 2, 1, '#8f88a8');
        if (i % 2) { R_(ctx, x + a, face + 3, 1, 5, '#3b364e'); R_(ctx, x + a + 1, face + 7, 1, 3, '#3b364e'); }
        R_(ctx, x + (i * 11) % (w - 6) + 1, y - 3 - i % 2, 4, 2, i % 2 ? '#33524c' : '#2b4441');
      }
      ctx.globalAlpha = 0.6 + 0.3 * Math.sin(G.t * 2 + t.x); const m = Math.round(t.x), n = face + Math.round(t.h / 2) - 1; // a glowing crescent
      R_(ctx, m - 1, n - 3, 3, 1, '#b77bff'); R_(ctx, m - 2, n - 2, 2, 4, '#b77bff'); R_(ctx, m - 1, n + 2, 3, 1, '#b77bff'); ctx.globalAlpha = 1;
    },
    light: t => [t.x, t.y - 8, 40, 0.5, '#b77bff', 0.1],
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
      const ped = pic('pedestal'); if (ped) { ctx.drawImage(ped, x - 12, y + 2 - ped.height); if (t.got) { const st = statueOf(t.boss); if (st) ctx.drawImage(st, x - (st.width >> 1), y - 21 - st.height); } return; }
      R_(ctx, x - 9, y - 9, 18, 10, OUT); R_(ctx, x - 8, y - 8, 16, 3, '#7a7393'); R_(ctx, x - 8, y - 8, 16, 1, '#a39db8'); R_(ctx, x - 7, y - 5, 14, 5, '#4a4560');
      if (!t.got) { ctx.globalAlpha = 0.3; R_(ctx, x - 1, y - 8, 2, 1, '#e0c8ff'); ctx.globalAlpha = 1; return; }
      const im = statueOf(t.boss); if (!im) return;
      const s = crisp(Math.min(1, 46 / im.height, 40 / im.width));
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(im, Math.round(x - im.width * s / 2), Math.round(y - 8 - im.height * s), im.width * s, im.height * s);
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

const DUMMIES = ['dummy', 'cartdummy', 'target'];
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
  Object.assign(PROMPT_Y, { moonpool: 26, gong: 50 });
  for (const k of DUMMIES) ENEMY_DEFS[k] = { hp: 1e9, r: 6, h: 22, kbRes: 1, blood: '#d8c48a', drops: [], prop: true };
  ENEMY_DEFS.spar = { hp: 1e6, r: 7, h: 20, kbRes: 1, blood: '#ffffff', drops: [] }; // (not a prop: runes that aim themselves must find it)
  Enemy.prototype.spar = () => {};
  for (const k of DUMMIES) HOOKS[k] = {
    sprite: () => k,
    hurt(e, dmg) { // keeps count: a new flurry starts after 3 seconds without a hit
      if (!(G.t - (e.hitAt || -9) < 3)) { e.streak = 0; e.from = G.t; }
      e.streak += dmg; e.hitAt = G.t; e.dps = Math.round(e.streak / Math.max(1, G.t - e.from + 0.4)); e.hp = 1e9;
      addText(e.x + rand(-5, 5), e.y - 30, dmg, '#ffe066');
      return dmg;
    },
  };
  HOOKS.spar = {
    hidden: () => true,
    hurt(e, dmg, dx, dy, kb, big) { // (dealt a moment later, in updateWorkshop, with the defender's own armor)
      const t = gong(), by = kidOf(G.player);
      if (by === e.sparKid || !fighting(t, G.player)) return false;
      if (covered(G.player, e, dx, dy)) e.saved = true;
      else hits.push({ kid: e.sparKid, by, dmg, big: !!big });
      return false;
    },
  };
  S.dummy = makeSprite(outlineGrid(DUMMY), { h: '#8a6a40', H: '#b8945e', k: '#3a2818', r: '#6b4a2e', w: '#5a3e26', W: '#7a5636', S: '#d8c48a', s: '#b09a62', P: '#5a3e26' });
  S.dummyW = silhouette(S.dummy, '#ffffff'); S.dummyT = silhouette(S.dummy, '#ffb347');
  G.onBossDown = kind => { G.petBoss?.(); broadcast(['boss']); G.trophies = [...new Set([...(G.trophies || []), kind])]; };
}
