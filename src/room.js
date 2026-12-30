// The dungeon: random floor layouts, room templates, the Flooded Crypt look, traps, special rooms,
// locking you in until a room is cleared, enemy waves, the minibosses and the portal to the next floor.
// A run is FLOORS floors. Every third floor ends in a boss room (miniboss, and the final boss on the last
// floor); every other floor has a portal room instead, with the portal already open: rush it or explore first.
//
// How a floor is made (generateFloor):
//   1. LAYOUT  - rooms (now and then a big one, over 2 or 4 cells) are placed on a 5x5 grid by growing out from the start (a random tree,
//                plus a few extra links for loops). The boss goes in the farthest dead end; treasure, forge
//                and healing rooms take other dead ends. Everything else is a combat room.
//   2. ROOMS   - every room picks a template for its type (colonnade, graveyard, flooded hall, spike gauntlet...)
//                which places pillars, tombs, crates, urns, traps, puddles and candles. Templates are random in
//                size and details, so the same template never looks exactly the same.
//   3. HALLS   - neighbouring rooms are joined by 3-tile-wide hallways through doorways in the middle of a wall.
// To add a new room type: add a template to TEMPLATES and give it a type; to add a new dungeon theme later,
// swap THEME (colors) and the enemy pool in buildWaves.

import { G, W, H, ROOM, clamp, dist, rand, randi, TAU, shake } from './state.js';
import { S, OUT, CRYSTALS } from './sprites.js';
import { Enemy, spawnDrop, ENEMY_DEFS } from './enemies.js';
import { treeStats } from './moontree.js';
import { spark, ring, banner, addText, dust, pixelText } from './fx.js';
import { sfx, splashStep } from './sfx.js';
import { devChestLoot, BASE_MATS, matKey, rollQuality, SHARD, DEV } from './materials.js';
import { groundGap, nearX } from './hit.js';
import { TILE, T, tileAt, zoneAt, updateArena, free, reachable } from './world.js';
import { addItem } from './weapons.js';
import { RECIPES, baseName, rollGear, foundTier } from './forge.js';
import { ctxRun, sendTo, broadcast, sendLevel, hostHandlers, NET, STATIC_THINGS, knight } from './net.js';
import { DUNGEONS, dungeon } from './dungeons.js';
import { HOLLOWS_TEMPLATES, updateHollowsHazards, drawHollowsGround, hollowsThingsToDraw } from './hollows_rooms.js';
import { THEME_HOLLOWS } from './hollows_look.js';
import { GLOAM_TEMPLATES } from './gloam_rooms.js';
import { THEME_GLOAM } from './gloam_look.js';
import { forestThings, forestLights } from './forest.js';
import { sparring, buildWorkshop, paintWorkshopExtras, updateWorkshop, workshopInfo, workshopArrive, usePool, poolLabel } from './workshop.js';
import { settle, paintGround, drawLow } from './ground.js';
import { pic, textured, stamp, stampFace, litter, hash, paintThing, paintSconce } from './decor.js';
import { FA, fxAt, fxLoop, fxOnce, item, itemRise, itemAt, itemOn, itemTall, warnCircle, warnTrail } from './fx_art.js';
import { flameAt, fireGroup } from './fire.js';
import { softGlow } from './glow.js';
import { SPECIAL, SPECIAL_POOL, SPECIAL_TEMPLATES, MAP_ICON, updateSpecials, wakeMimic, placeGifts } from './specials.js';

const CW = 30, CH = 22, GW = 5, GH = 5; // grid cell size in tiles, grid size in cells
const ROOMS_MIN = 7, ROOMS_MAX = 11;       // rooms per floor: start + combat rooms + 2 special (3 if lucky) + boss
const HAZARD_CHANCE = 0.5;                 // chance a combat room is a hazard room (traps, vents, darts, deep water, cave-in...)

// ---------------- seeded random
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const RI = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const pickR = (r, arr) => arr[Math.floor(r() * arr.length)];
function shuffleR(r, arr) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }

// ---------------- room templates
// size: [minW, maxW, minH, maxH] interior tiles. build(room, api, r) places things.
// api: pillar(tx,ty) bigPillar(tx,ty) tomb(tx,ty) statue(tx,ty) crate(tx,ty) urn(tx,ty) trap(tx,ty) puddle(px,py,rx,ry) candle(tx,ty) free(tx,ty)
const TEMPLATES = {
  colonnade: { type: 'combat', size: [19, 23, 11, 13], build(m, a, r) {
    for (const ty of [m.ty0 + 3, m.ty1 - 3]) for (let tx = m.tx0 + 3; tx <= m.tx1 - 3; tx += 4) a.pillar(tx, ty);
    a.puddle(m.px0 + r() * m.pw, m.py0 + m.ph / 2, 30, 14);
    for (const [x, y] of [[m.tx0, m.ty0], [m.tx1, m.ty0], [m.tx0, m.ty1], [m.tx1, m.ty1]]) if (r() < 0.7) { a.crate(x, y); if (r() < 0.5) a.urn(x + (x === m.tx0 ? 1 : -1), y); }
  } },
  four_pillars: { type: 'combat', size: [15, 19, 11, 13], build(m, a, r) {
    const qx = Math.round(m.w / 4), qy = Math.round(m.h / 4);
    for (const [x, y] of [[m.tx0 + qx - 1, m.ty0 + qy - 1], [m.tx1 - qx, m.ty0 + qy - 1], [m.tx0 + qx - 1, m.ty1 - qy], [m.tx1 - qx, m.ty1 - qy]]) { a.bigPillar(x, y); if (r() < 0.6) a.urn(x + 2, y + 2); }
    a.puddle(m.px0 + m.pw * 0.2, m.py1 - 20, 22, 10);
  } },
  graveyard: { type: 'combat', size: [17, 21, 11, 13], build(m, a, r) {
    // family plots on both sides of the walk: tomb, headstone, tomb, in rows
    for (const s of [-1, 1]) for (let ty = m.ty0 + 2; ty <= m.ty1 - 1; ty += 3) {
      const x = s < 0 ? m.dcx - 7 : m.dcx + 3, q = r();
      if (q < 0.85) a.tomb(x, ty); else a.grave(x + 1, ty); a.grave(x + 2, ty); if (q > 0.12) a.tomb(x + 3, ty); else a.grave(x + 3, ty);
      if (r() < 0.4) a.candle(s < 0 ? x + 5 : x - 1, ty);
    }
    a.moss = 0.5;
  } },
  flooded_hall: { type: 'combat', size: [19, 23, 11, 13], build(m, a, r) {
    for (let i = 0; i < 4; i++) a.puddle(m.px0 + 20 + r() * (m.pw - 40), m.py0 + 16 + r() * (m.ph - 32), 26 + r() * 22, 12 + r() * 10);
    a.statue(m.tx0 + 3, m.ty0 + 2); a.statue(m.tx1 - 3, m.ty0 + 2);
    a.urn(m.tx0 + 1, m.ty1); a.urn(m.tx1 - 1, m.ty1);
  } },
  // ---- trap rooms (at most one per floor; traps are laid out on purpose)
  spike_gauntlet: { type: 'combat', traps: true, size: [19, 23, 11, 13], build(m, a, r) {
    // rows of spikes across the room with a 2-tile gap, alternating top/bottom; they rise one after another, like a wave
    let i = 0;
    for (let tx = m.tx0 + 4; tx <= m.tx1 - 4; tx += 4, i++) {
      const gapTop = i % 2 === 0, g0 = gapTop ? m.ty0 + 1 : m.ty1 - 2;
      for (let ty = m.ty0 + 1; ty <= m.ty1 - 1; ty++) if (ty < g0 || ty > g0 + 1) a.trap(tx, ty, i * 0.35);
    }
    for (const [x, y] of [[m.tx0 + 1, m.ty0 + 1], [m.tx1 - 1, m.ty0 + 1], [m.tx0 + 1, m.ty1 - 1], [m.tx1 - 1, m.ty1 - 1]]) a.pillar(x, y);
  } },
  // ---- more hazard rooms
  fire_hall: { type: 'combat', traps: true, size: [19, 23, 11, 13], build(m, a, r) {
    // columns of flame vents that fire one after another, sweeping across the room
    let i = 0;
    for (let tx = m.tx0 + 3; tx <= m.tx1 - 3; tx += 3, i++) for (let ty = m.ty0 + 2; ty <= m.ty1 - 2; ty += 2) a.vent(tx, ty + (i % 2), i * 0.45);
    for (const [x, y] of [[m.tx0 + 1, m.ty0 + 1], [m.tx1 - 1, m.ty1 - 1]]) a.keg(x, y);
  } },
  dart_hall: { type: 'combat', traps: true, size: [17, 21, 11, 13], build(m, a, r) {
    // dart statues on both side walls, staggered; pillars in the middle to hide behind
    let i = 0;
    for (let ty = m.ty0 + 2; ty <= m.ty1 - 2; ty += 2, i++) if (Math.abs(ty - m.dcy) > 2) a.shooter(ty, i % 2 ? 1 : -1, i * 0.6);
    for (const [x, y] of [[m.dcx - 3, m.dcy - 2], [m.dcx + 3, m.dcy + 2], [m.dcx - 3, m.dcy + 2], [m.dcx + 3, m.dcy - 2]]) if (r() < 0.8) a.pillar(x, y);
  } },
  powder_store: { type: 'combat', traps: true, size: [17, 21, 11, 13], build(m, a, r) {
    // crates and POWDER KEGS: hit a keg and it blows up, hurting monsters (and you) around it
    for (let i = 0; i < 5; i++) {
      const cx = RI(r, m.tx0 + 2, m.tx1 - 2), cy = RI(r, m.ty0 + 2, m.ty1 - 2);
      for (let k = 0; k < 3; k++) { const x = cx + RI(r, -1, 1), y = cy + RI(r, -1, 1); r() < 0.55 ? a.keg(x, y) : a.crate(x, y); }
    }
    a.pillar(m.tx0 + 4, m.dcy - 3); a.pillar(m.tx1 - 4, m.dcy + 3);
  } },
  sunken_hall: { type: 'combat', traps: true, size: [19, 23, 11, 13], build(m, a, r) {
    // deep water (slows everything that walks) around a few dry stone islands
    for (let i = 0; i < 3; i++) a.deep(m.px0 + m.pw * (0.2 + i * 0.3), m.py0 + m.ph * (i % 2 ? 0.3 : 0.65), 34 + r() * 14, 20 + r() * 8);
    for (const [x, y] of [[m.tx0 + 4, m.ty0 + 3], [m.tx1 - 4, m.ty1 - 3]]) a.bigPillar(x, y);
    a.statue(m.dcx, m.ty0 + 1);
  } },
  cave_in: { type: 'combat', traps: true, size: [17, 21, 11, 13], build(m, a, r) {
    // the ceiling is coming down: rocks keep falling while you fight (watch for the red circles)
    a.caveIn();
    for (let i = 0; i < 6; i++) { const x = RI(r, m.tx0 + 2, m.tx1 - 2), y = RI(r, m.ty0 + 2, m.ty1 - 2); r() < 0.5 ? a.pair(x, y) : a.urn(x, y); }
    a.moss = 0.4;
  } },
  storage: { type: 'combat', size: [15, 19, 11, 13], build(m, a, r) {
    for (let i = 0; i < 4; i++) {
      const cx = RI(r, m.tx0 + 2, m.tx1 - 2), cy = RI(r, m.ty0 + 2, m.ty1 - 2);
      for (let k = 0; k < 4; k++) { const x = cx + RI(r, -1, 1), y = cy + RI(r, -1, 1); r() < 0.7 ? a.crate(x, y) : a.urn(x, y); }
    }
    a.pillar(m.tx0 + 4, m.dcy - 3); a.pillar(m.tx1 - 4, m.dcy + 3);
  } },
  shrine: { type: 'combat', traps: true, size: [17, 21, 11, 13], build(m, a, r) {
    a.statue(m.dcx, m.dcy);
    for (let i = 0; i < 8; i++) { const an = i / 8 * TAU; a.trap(m.dcx + Math.round(Math.cos(an) * 3), m.dcy + Math.round(Math.sin(an) * 2), 0); } // a ring that snaps up all at once
    for (const [x, y] of [[m.tx0 + 2, m.ty0 + 1], [m.tx1 - 2, m.ty0 + 1], [m.tx0 + 2, m.ty1 - 1], [m.tx1 - 2, m.ty1 - 1]]) { a.candle(x, y); a.urn(x + (x < m.dcx ? -1 : 1), y); }
  } },
  scattered: { type: 'combat', size: [17, 23, 11, 13], build(m, a, r) { // fully random
    const n = RI(r, 4, 6);
    for (let i = 0; i < n; i++) { const x = RI(r, m.tx0 + 2, m.tx1 - 2), y = RI(r, m.ty0 + 2, m.ty1 - 2); r() < 0.7 ? a.pair(x, y) : (a.tomb(x, y), a.grave(x + 2, y)); }
    for (let i = 0; i < 5; i++) r() < 0.6 ? a.crate(RI(r, m.tx0, m.tx1), RI(r, m.ty0, m.ty1)) : a.urn(RI(r, m.tx0, m.tx1), RI(r, m.ty0, m.ty1));
    for (let i = 0; i < 2; i++) a.puddle(m.px0 + r() * m.pw, m.py0 + r() * m.ph, 18 + r() * 16, 8 + r() * 6);
  } },
  // ---- BIGGER ROOMS: twice the size of the others (span: [cells wide, cells tall]). About one every other floor.
  long_nave: { type: 'combat', span: [2, 1], size: [47, 51, 13, 15], build(m, a, r) { // a long nave: two rows of great pillars, tombs along the walls
    for (let x = m.tx0 + 4; x < m.tx1 - 4; x += 7) { a.bigPillar(x, m.dcy - 4); a.bigPillar(x, m.dcy + 3); if (r() < 0.6) a.candle(x + 3, m.dcy + (r() < 0.5 ? -4 : 4)); }
    for (let x = m.tx0 + 7; x < m.tx1 - 4; x += 7) for (const y of [m.ty0 + 1, m.ty1 - 1]) if (r() < 0.6) a.tomb(x, y);
    for (const s of [-1, 1]) a.statue(m.dcx + s * 3, m.dcy);
    for (let i = 0; i < 4; i++) a.puddle(m.px0 + m.pw * (i + 0.5) / 4, m.py0 + m.ph * (0.35 + r() * 0.3), 24 + r() * 16, 10 + r() * 5);
  } },
  great_cistern: { type: 'combat', traps: true, span: [2, 1], size: [47, 51, 13, 15], build(m, a, r) { // deep pools the length of the room, with dry stone between them
    for (let i = 0; i < 5; i++) a.deep(m.px0 + m.pw * (0.12 + i * 0.19), m.py0 + m.ph * (i % 2 ? 0.3 : 0.7), 44 + r() * 14, 26 + r() * 8);
    for (let i = 0; i < 6; i++) { const x = Math.round(m.tx0 + m.w * (0.2 + i * 0.125)); a.pillar(x, m.dcy + (i % 2 ? 4 : -4)); if (r() < 0.5) a.candle(x + 1, m.dcy + (i % 2 ? 4 : -4)); }
    for (const x of [m.tx0 + 4, m.tx1 - 4]) a.statue(x, m.ty0 + 1);
    for (const [x, y] of [[m.tx0 + 1, m.ty1], [m.tx1 - 1, m.ty1], [m.tx1 - 2, m.ty1]]) a.urn(x, y);
  } },
  spike_gallery: { type: 'combat', traps: true, span: [2, 1], size: [47, 51, 13, 14], build(m, a, r) { // two runs of spikes, rolling out from a safe middle
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const x = m.dcx + s * (6 + i * 4), top = i % 2 === 0;
      for (let y = m.ty0 + 1; y <= m.ty1 - 1; y++) if (top ? y > m.ty0 + 3 : y < m.ty1 - 3) a.trap(x, y, i * 0.4);
    }
    for (const [x, y] of [[-3, -3], [2, -3], [-3, 2], [2, 2]]) a.bigPillar(m.dcx + x, m.dcy + y);
    for (const [x, y] of [[m.tx0 + 1, m.ty0 + 1], [m.tx1 - 1, m.ty0 + 1], [m.tx0 + 1, m.ty1 - 1], [m.tx1 - 1, m.ty1 - 1]]) a.candle(x, y);
  } },
  burial_rows: { type: 'combat', span: [1, 2], size: [19, 23, 33, 36], build(m, a, r) { // rows and rows of tombs, with a clear walk up the middle
    for (let y = m.ty0 + 3; y <= m.ty1 - 2; y += 3) for (const s of [-1, 1]) for (const d of [4, 8]) if (r() < 0.78) { const x = m.dcx + s * d - (s < 0 ? 1 : 0); a.tomb(x, y); if (r() < 0.3) a.candle(x + (s < 0 ? 2 : -1), y); }
    a.statue(m.dcx, m.dcy); for (const s of [-1, 1]) a.candle(m.dcx + s, m.dcy + 1);
    a.moss = 0.5;
  } },
  cloister: { type: 'combat', span: [1, 2], size: [21, 23, 35, 37], build(m, a, r) { // a walk around two walled-off blocks of stone, with a court between them
    const blocks = m.ly.map(y => [m.dcx - 4, y - 3, m.dcx + 4, y + 3]);
    a.cave((x, y) => !blocks.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1));
    for (const [x, y] of [[-6, -2], [6, -2], [-6, 2], [6, 2]]) a.pillar(m.dcx + x, m.dcy + y);
    a.statue(m.dcx, m.dcy - 1); a.puddle(m.dcx * TILE + 8, m.dcy * TILE + 12, 34, 14);
    for (const y of [m.ty0 + 1, m.ty1 - 1]) for (const x of [m.tx0 + 1, m.tx1 - 1]) { a.candle(x, y); if (r() < 0.6) a.urn(x, y + (y < m.dcy ? 1 : -1)); }
    for (let i = 0; i < 5; i++) a.crate(r() < 0.5 ? m.tx0 : m.tx1, RI(r, m.ty0 + 3, m.ty1 - 3));
  } },
  fire_well: { type: 'combat', traps: true, span: [1, 2], size: [19, 23, 33, 36], build(m, a, r) { // rings of flame vents around two statues, firing outward
    for (const cy of [m.dcy - 9, m.dcy + 9]) {
      a.statue(m.dcx, cy);
      [[3, 2.4, 8], [6, 5, 14]].forEach(([rx, ry, n], k) => { for (let i = 0; i < n; i++) { const b = i / n * TAU; a.vent(m.dcx + Math.round(Math.cos(b) * rx), cy + Math.round(Math.sin(b) * ry), k * 0.7 + (cy > m.dcy ? 1.6 : 0)); } });
    }
    for (const s of [-1, 1]) { a.bigPillar(m.dcx + (s < 0 ? -6 : 5), m.dcy - 1); a.keg(m.dcx + s * 8, m.ty0 + 1); a.keg(m.dcx + s * 8, m.ty1 - 1); }
  } },
  // ---- special rooms
  start: { type: 'start', size: [13, 13, 9, 9], build(m, a) {
    for (const [x, y] of [[m.tx0 + 1, m.ty0 + 1], [m.tx1 - 1, m.ty0 + 1], [m.tx0 + 1, m.ty1 - 1], [m.tx1 - 1, m.ty1 - 1]]) a.candle(x, y);
  } },
  treasure: { type: 'treasure', size: [11, 11, 9, 9], build(m, a) {
    a.thing({ kind: 'chest', x: m.dcx * TILE + 8, y: m.dcy * TILE + 12, opened: false, t: 1, item: true });
    for (const [x, y] of [[m.tx0 + 1, m.ty0 + 1], [m.tx1 - 1, m.ty0 + 1], [m.tx0 + 1, m.ty1 - 1], [m.tx1 - 1, m.ty1 - 1]]) a.candle(x, y);
    a.carpet = true;
  } },
  forge: { type: 'forge', size: [13, 13, 9, 9], build(m, a) {
    const f = a.thing({ kind: 'forge', x: m.dcx * TILE - 4, y: m.dcy * TILE + 4 });
    a.block(m.dcx - 1, m.dcy - 1); a.block(m.dcx, m.dcy - 1);
    G.forge = f;
    a.crate(m.tx0 + 1, m.ty1); a.crate(m.tx0 + 2, m.ty1); a.urn(m.tx1 - 1, m.ty0 + 1);
  } },
  heal: { type: 'heal', size: [11, 11, 9, 9], build(m, a) {
    a.thing({ kind: 'fountain', x: m.dcx * TILE + 8, y: m.dcy * TILE + 14, used: false });
    a.block(m.dcx - 1, m.dcy - 1); a.block(m.dcx, m.dcy - 1); a.block(m.dcx + 1, m.dcy - 1); a.block(m.dcx - 1, m.dcy); a.block(m.dcx, m.dcy); a.block(m.dcx + 1, m.dcy);
    a.puddle(m.px0 + 20, m.py1 - 14, 16, 7); a.puddle(m.px1 - 20, m.py0 + 16, 14, 6);
    a.moss = 0.6;
  } },
  portal: { type: 'portal', size: [13, 13, 11, 11], build(m, a) { // the way down on floors without a boss: always open
    a.thing({ kind: 'portal', x: m.dcx * TILE + 8, y: m.dcy * TILE + 2, to: 'next', t: 1 });
    for (const [x, y] of [[m.tx0 + 1, m.ty0 + 1], [m.tx1 - 1, m.ty0 + 1], [m.tx0 + 1, m.ty1 - 1], [m.tx1 - 1, m.ty1 - 1]]) a.candle(x, y);
    a.puddle(m.px0 + 22, m.py1 - 14, 14, 6);
  } },
  boss: { type: 'boss', size: [23, 23, 15, 15], build(m, a) {
    for (const [x, y] of [[m.tx0 + 3, m.ty0 + 2], [m.tx1 - 4, m.ty0 + 2], [m.tx0 + 3, m.ty1 - 3], [m.tx1 - 4, m.ty1 - 3]]) a.bigPillar(x, y);
    for (const [x, y] of [[m.tx0 + 1, m.ty0 + 1], [m.tx1 - 1, m.ty0 + 1], [m.tx0 + 1, m.ty1 - 1], [m.tx1 - 1, m.ty1 - 1]]) a.candle(x, y);
    a.puddle(m.px0 + m.pw * 0.3, m.py0 + m.ph * 0.6, 40, 16); a.puddle(m.px0 + m.pw * 0.7, m.py0 + m.ph * 0.35, 34, 14);
  } },
  hub: { type: 'hub', size: [74, 74, 74, 62], build(m, a) { buildWorkshop(m, a, G.level); } }, // the Workshop (workshop.js)
};
Object.assign(TEMPLATES, HOLLOWS_TEMPLATES, GLOAM_TEMPLATES); // the other dungeons' own rooms, marked with dg: (hollows_rooms.js, gloam_rooms.js)
const tplOf = n => TEMPLATES[n] || SPECIAL_TEMPLATES[n]; // special rooms live in specials.js
// each dungeon's combat rooms: the ones marked with its key (the crypt: the unmarked ones)
const combatTemplates = dg => Object.keys(TEMPLATES).filter(k => TEMPLATES[k].type === 'combat' && !TEMPLATES[k].span && (TEMPLATES[k].dg || 'crypt') === dg);
const bigTemplates = (dg, nx, ny) => Object.keys(TEMPLATES).filter(k => (TEMPLATES[k].dg || 'crypt') === dg && TEMPLATES[k].span?.[0] === nx && TEMPLATES[k].span[1] === ny); // (rooms that cover several grid cells)
const plainTemplates = dg => combatTemplates(dg).filter(k => !TEMPLATES[k].traps), trapTemplates = dg => combatTemplates(dg).filter(k => TEMPLATES[k].traps);

// ---------------- generation
// `spans`: the BIG ROOMS this floor should have, as [cells wide, cells tall]. They're put down while the floor grows, and
// their hallways are kept well apart: you come in at one end, and the way on is at another.
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]], cellKey = (x, y) => x + ',' + y;
const maxLinks = m => (m.cells.length > 2 ? 4 : 3);
const doorSpot = (c, d) => [c[0] * CW + d[0] * CW / 2, c[1] * CH + d[1] * CH / 2]; // about where a doorway on that side of a cell is (tiles)
const doorGap = (m, p) => Math.min(999, ...m.ways.map(q => Math.hypot(p[0] - q[0], p[1] - q[1]))); // how far that is from the room's other doorways
const GAP = 20; // big rooms: doorways are at least this far apart (never two in the same corner)
function layoutFloor(r, bossFloor, spans = []) {
  const at = new Map(), key = cellKey, rooms = [];
  const open = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH && !at.has(key(x, y));
  const add = (cells, span) => { const m = { gx: cells[0][0], gy: cells[0][1], cells, links: [], ways: [], via: new Map() }; if (span) m.span = span; rooms.push(m); for (const [x, y] of cells) at.set(key(x, y), m); return m; };
  const join = (a, ca, b, cb) => { // a hallway from cell ca of room a to the neighbouring cell cb of room b
    const d = [cb[0] - ca[0], cb[1] - ca[1]];
    a.links.push(b); b.links.push(a); a.via.set(b, [ca, cb]); b.via.set(a, [cb, ca]);
    a.ways.push(doorSpot(ca, d)); b.ways.push(doorSpot(cb, [-d[0], -d[1]]));
  };
  const exits = m => m.cells.flatMap(c => DIRS.map(d => ({ c, n: [c[0] + d[0], c[1] + d[1]], p: doorSpot(c, d) }))).filter(e => open(...e.n));
  add([[2, 2]]);
  let guard = 0;
  // which special rooms this floor gets: 2, or 3 if you're lucky (weighted, no repeats)
  const total = RI(r, ROOMS_MIN, ROOMS_MAX), specials = [], bag = SPECIAL_POOL.slice();
  for (let n = r() < 0.12 ? 3 : 2; n > 0; n--) {
    let k = r() * bag.reduce((a, e) => a + e[1], 0), i = 0;
    while (k > bag[i][1]) k -= bag[i++][1];
    specials.push(bag.splice(i, 1)[0][0]);
  }
  const secret = specials.includes('secret'); // the secret room is hidden off the side of another room
  const want = total - (secret ? 1 : 0), big = spans.slice(0, want < 9 ? 2 : 3).map(s => ({ s, when: RI(r, 1, Math.max(1, want - 4)), tries: 0 }));
  let far = null; // the big room that was just put down: the next room goes at its other end
  while (rooms.length < want && guard++ < 1500) {
    const from = far || pickR(r, rooms);
    if (!far && from.links.length >= maxLinks(from)) continue;
    let ex = exits(from);
    if (from.span) ex = ex.map(e => ({ ...e, g: doorGap(from, e.p) })).filter(e => e.g >= GAP).sort((a, b) => b.g - a.g).filter((e, i, l) => i < Math.ceil(l.length / 3));
    if (!ex.length) { far = null; continue; }
    const e = pickR(r, ex), b = !far && rooms.length <= want - 2 && big.find(q => rooms.length >= q.when);
    if (b) {
      const [nx, ny] = b.s, fits = [];
      for (let ox = 0; ox < nx; ox++) for (let oy = 0; oy < ny; oy++) {
        const cells = []; for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) cells.push([e.n[0] - ox + x, e.n[1] - oy + y]);
        if (!cells.every(c => open(...c))) continue;
        const inn = doorSpot(e.n, [e.c[0] - e.n[0], e.c[1] - e.n[1]]); // is there somewhere to go on to, at the other end?
        const best = Math.max(0, ...cells.flatMap(c => DIRS.filter(d => open(c[0] + d[0], c[1] + d[1]) && !cells.some(q => q[0] === c[0] + d[0] && q[1] === c[1] + d[1])).map(d => { const p = doorSpot(c, d); return Math.hypot(p[0] - inn[0], p[1] - inn[1]); })));
        if (best >= (nx * ny > 2 ? 40 : nx > 1 ? 30 : 22)) fits.push(cells);
      }
      if (fits.length) { big.splice(big.indexOf(b), 1); far = add(pickR(r, fits), b.s); join(from, e.c, far, e.n); }
      else if (++b.tries > 60) big.splice(big.indexOf(b), 1); // (no space for it on this floor)
      continue;
    }
    join(from, e.c, add([e.n]), e.n); far = null;
  }
  // distance from start
  const dist0 = new Map([[rooms[0], 0]]), q = [rooms[0]];
  while (q.length) { const a = q.shift(); for (const b of a.links) if (!dist0.has(b)) { dist0.set(b, dist0.get(a) + 1); q.push(b); } }
  for (const m of rooms) m.depth = dist0.get(m);
  rooms[0].type = 'start';
  const leaves = rooms.filter(m => m !== rooms[0] && m.links.length === 1).sort((a, b) => b.depth - a.depth);
  const boss = leaves.find(m => !m.span) || rooms.slice(1).filter(m => !m.span).sort((a, b) => b.depth - a.depth)[0];
  boss.type = bossFloor ? 'boss' : 'portal';
  const spare = shuffleR(r, leaves.filter(m => m !== boss && !m.span));
  const others = shuffleR(r, rooms.filter(m => !m.type && !m.span && !spare.includes(m)));
  for (const t of specials) if (t !== 'secret') { const m = spare.shift() || others.shift(); if (m) m.type = t; }
  for (const m of rooms) if (!m.type) m.type = 'combat';
  // a few extra doors make loops (never into the boss or portal room)
  for (const a of rooms) for (const c of a.cells) for (const d of DIRS) {
    const n = [c[0] + d[0], c[1] + d[1]], b = at.get(key(...n));
    if (!b || b === a || b === boss || a === boss || a.links.includes(b) || r() >= (a.span || b.span ? 0.35 : 0.25)) continue;
    const ok = (m, p) => !m.span || (m.links.length < maxLinks(m) && doorGap(m, p) >= GAP);
    if (ok(a, doorSpot(c, d)) && ok(b, doorSpot(n, [-d[0], -d[1]]))) join(a, c, b, n);
  }
  // the secret room: an empty cell right above a room, behind a cracked wall in that room's north wall
  if (secret) {
    const hosts = shuffleR(r, rooms.filter(m => m !== boss && !m.span && open(m.gx, m.gy - 1)));
    const host = hosts.find(m => m.type === 'combat') || hosts[0];
    if (host) { const s = add([[host.gx, host.gy - 1]]); Object.assign(s, { type: 'secret', depth: host.depth + 1, secretHost: host }); join(host, host.cells[0], s, s.cells[0]); }
  }
  return rooms;
}

// BIG ROOMS cover several cells of the grid (templates with a `span`); doorways line up with the middle of a cell. How many
// a floor gets: the Geode Hollows is full of them (often a giant 2x2 one too), the Flooded Crypt has one now and then.
const cellsOf = s => s.cells || [[s.gx, s.gy]];
const bigSpans = (dg, r) => dg === 'hollows' ? [...(r() < 0.8 ? [[2, 2]] : []), ...shuffleR(r, [[2, 1], [1, 2]]).slice(0, r() < 0.5 ? 2 : 1)]
  : dg === 'gloam' ? [...(r() < 0.4 ? [[2, 2]] : []), r() < 0.5 ? [2, 1] : [1, 2]]
  : r() < 0.6 ? [r() < 0.5 ? [2, 1] : [1, 2]] : [];

// Builds G.level from a list of rooms ({gx, gy, type, links}).
function buildLevel(layout, r, theme) {
  const cols = GW * CW, rows = GH * CH;
  const L = { cols, rows, tiles: new Uint8Array(cols * rows), wet: new Uint8Array(cols * rows), locked: new Set(),
    rooms: [], halls: [], zones: [], torches: [], traps: [], things: [], props: [], puddles: [], mosses: [], carpets: [], theme,
    shooters: [], darts: [], deep: [], falls: [], hx: [], deepT: new Uint8Array(cols * rows) };
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < cols && y < rows) L.tiles[y * cols + x] = v; };
  const id = new Map();
  // combat layouts for this floor: maybe one trap room, the rest plain, no repeats until all are used
  const combats = layout.filter(s => s.type === 'combat' && !s.tpl && !s.span), deck = [];
  // about half the combat rooms are hazard rooms (never the same one twice in a row on a floor), the rest plain
  const dg = dungeon().key, PLAIN = plainTemplates(dg), TRAPS = trapTemplates(dg);
  const hz = [], pickPlain = () => { if (!deck.length) deck.push(...PLAIN); return deck.splice(Math.floor(r() * deck.length), 1)[0]; };
  const pickHazard = () => { if (!hz.length) hz.push(...shuffleR(r, TRAPS.slice())); return hz.pop(); };
  const isHz = combats.map(() => r() < HAZARD_CHANCE);
  if (combats.length && !isHz.some(Boolean)) isHz[Math.floor(r() * combats.length)] = true; // at least one per floor
  const plan = new Map(combats.map((s, i) => [s, isHz[i] ? pickHazard() : pickPlain()]));
  const bigUsed = new Set();
  for (const s of layout) if (s.span) { const t = pickR(r, bigTemplates(dg, ...s.span).filter(k => !bigUsed.has(k))); bigUsed.add(t); plan.set(s, t); }
  // wave rooms: one per floor (sometimes two) fights in several waves; every other room is a single wave
  const waveSet = new Set(); // (ambush rooms with several waves are switched off: every room is one fight)
  layout.forEach((s, i) => {
    const tplName = s.tpl || (s.type === 'combat' ? plan.get(s) : TEMPLATES[s.type + '_' + dg] ? s.type + '_' + dg : s.type); // (a dungeon can have its own boss arena: boss_hollows)
    const tpl = tplOf(tplName), [w0, w1, h0, h1] = tpl.size;
    const w = RI(r, w0, w1), h = RI(r, h0, h1), cells = cellsOf(s), [nx, ny] = s.span || [1, 1];
    const gx0 = Math.min(...cells.map(c => c[0])), gy0 = Math.min(...cells.map(c => c[1])), ox = gx0 * CW, oy = gy0 * CH;
    const m = { id: i, gx: s.gx, gy: s.gy, gx0, gy0, nx, ny, big: nx * ny > 1, cells, type: tpl.type, secret: s.type === 'secret', tpl: tplName, w, h, depth: s.depth || 0, waveRoom: waveSet.has(s),
      tx0: ox + Math.floor((nx * CW - w) / 2), ty0: oy + Math.floor((ny * CH - h) / 2), dcx: ox + nx * 15, dcy: oy + ny * 11,
      lx: Array.from({ length: nx }, (_, i) => ox + i * CW + 15), ly: Array.from({ length: ny }, (_, i) => oy + i * CH + 11), // the lines doorways sit on
      doors: [], links: [], seen: false, visited: false, cleared: tpl.type !== 'combat' && tpl.type !== 'boss', active: false };
    m.tx1 = m.tx0 + w - 1; m.ty1 = m.ty0 + h - 1;
    Object.assign(m, { x0: m.tx0, y0: m.ty0, x1: m.tx1, y1: m.ty1, px0: m.tx0 * TILE, py0: m.ty0 * TILE, px1: (m.tx1 + 1) * TILE, py1: (m.ty1 + 1) * TILE });
    m.pw = m.px1 - m.px0; m.ph = m.py1 - m.py0;
    for (let y = m.ty0; y <= m.ty1; y++) for (let x = m.tx0; x <= m.tx1; x++) set(x, y, T.FLOOR);
    L.rooms.push(m); id.set(s, m);
  });
  // hallways + doorways
  const done = new Set();
  for (const s of layout) for (const o of s.links) {
    const a = id.get(s), b = id.get(o), k = Math.min(a.id, b.id) + '-' + Math.max(a.id, b.id);
    if (done.has(k)) continue; done.add(k);
    a.links.push(b); b.links.push(a);
    let hall;
    const [pa, pb] = s.via.get(o);
    if (pa[1] === pb[1]) { // side by side
      const [l, rr] = pa[0] < pb[0] ? [a, b] : [b, a], cy = pa[1] * CH + 11;
      hall = { x0: l.tx1 + 1, x1: rr.tx0 - 1, y0: cy - 1, y1: cy + 1, horiz: true };
      l.doors.push({ side: 'E', tx: l.tx1 + 1, ty: cy - 1, w: 1, h: 3 }); rr.doors.push({ side: 'W', tx: rr.tx0 - 1, ty: cy - 1, w: 1, h: 3 });
    } else {
      const [t, bt] = pa[1] < pb[1] ? [a, b] : [b, a], cx = pa[0] * CW + 15;
      hall = { x0: cx - 1, x1: cx + 1, y0: t.ty1 + 1, y1: bt.ty0 - 1, horiz: false };
      t.doors.push({ side: 'S', tx: cx - 1, ty: t.ty1 + 1, w: 3, h: 1 }); bt.doors.push({ side: 'N', tx: cx - 1, ty: bt.ty0 - 1, w: 3, h: 1 });
    }
    Object.assign(hall, { hall: true, a, b, pa, pb, px0: hall.x0 * TILE, py0: hall.y0 * TILE, px1: (hall.x1 + 1) * TILE, py1: (hall.y1 + 1) * TILE });
    for (let y = hall.y0; y <= hall.y1; y++) for (let x = hall.x0; x <= hall.x1; x++) set(x, y, T.FLOOR);
    L.halls.push(hall);
  }
  L.zones = [...L.rooms, ...L.halls];
  G.level = L;
  // close the secret room off: the host's north doorway becomes wall until you break the crack
  const sr = L.rooms.find(m => m.secret);
  if (sr) {
    const host = sr.links[0], d = host.doors.find(d => d.side === 'N' && d.tx === sr.dcx - 1);
    if (d) {
      const hall = L.halls.find(hh => !hh.horiz && hh.x0 === d.tx && hh.y1 === d.ty);
      L.secretWall = { host, room: sr, hall, tx: d.tx, ty: d.ty, broken: false, tiles: [] };
      for (let x = d.tx; x < d.tx + 3; x++) { L.secretWall.tiles.push(x); }
    }
  }
  // furnish the rooms
  for (const m of L.rooms) furnish(m, L, r);
  for (const p of L.deep) for (let y = Math.floor((p.y - p.ry) / TILE); y <= Math.floor((p.y + p.ry) / TILE); y++) for (let x = Math.floor((p.x - p.rx) / TILE); x <= Math.floor((p.x + p.rx) / TILE); x++) {
    const cx = (x * TILE + 8 - p.x) / p.rx, cy = (y * TILE + 8 - p.y) / p.ry;
    if (x >= 0 && y >= 0 && cx * cx + cy * cy <= 1 && tileAt(x, y) === T.FLOOR) L.deepT[y * L.cols + x] = 1;
  }
  for (const m of L.rooms) if (m.big || m.cave) wallLights(m, L);
  else if (m.w >= 11) { // torches on the north wall, away from doors
    for (const tx of [m.tx0 + 2, m.tx1 - 2, ...(m.w >= 19 ? [m.tx0 + Math.floor(m.w / 4), m.tx1 - Math.floor(m.w / 4)] : [])])
      if (Math.abs(tx - m.dcx) > 2) L.torches.push({ x: tx * TILE + 8, y: m.ty0 * TILE - 22 });
  }
  L.canvas = paintLevel(L, r);
  if (L.secretWall) for (const x of L.secretWall.tiles) set(x, L.secretWall.ty, T.WALL); // painted open, but solid until broken
  return L;
}

// Big rooms and caves: torches wherever there's a tall enough wall face, well spread out.
function wallLights(m, L) {
  const got = [];
  for (let y = m.ty0; y <= m.ty1; y++) for (let x = m.tx0 + (y * 5) % 7; x <= m.tx1; x++) {
    if (tileAt(x, y) !== T.FLOOR || tileAt(x, y - 1) !== T.WALL || tileAt(x, y - 2) !== T.WALL || got.some(([a, b]) => Math.hypot(a - x, (b - y) * 1.4) < 8)) continue;
    got.push([x, y]); L.torches.push({ x: x * TILE + 8, y: y * TILE - 22 });
  }
}

const nudge = (x, y, n) => Math.round(hash(x, y, n) * 5 - 2.5); // (crates and urns stand a little crooked in their squares)
// Place a room's template, keeping the doorway lanes clear and every doorway reachable.
function furnish(m, L, r) {
  const tpl = tplOf(m.tpl);
  const lane = (x, y) => m.lx.some(c => Math.abs(x - c) <= 2 && (y - m.ty0 < 3 || m.ty1 - y < 3)) || m.ly.some(c => Math.abs(y - c) <= 2 && (x - m.tx0 < 3 || m.tx1 - x < 3)) || path.has(x + ',' + y);
  const inside = (x, y) => x >= m.tx0 && x <= m.tx1 && y >= m.ty0 && y <= m.ty1;
  const okTile = (x, y) => inside(x, y) && !lane(x, y) && tileAt(x, y) === T.FLOOR && !trapAt.has(x + ',' + y) && !propAt.has(x + ',' + y);
  const trapAt = new Set(), propAt = new Set(), placed = [], path = new Set();
  const doorsIn = m.doors.map(d => d.side === 'N' ? [d.tx + 1, m.ty0] : d.side === 'S' ? [d.tx + 1, m.ty1] : d.side === 'W' ? [m.tx0, d.ty + 1] : [m.tx1, d.ty + 1]);
  const flood = ok => { const seen = new Set([doorsIn[0].join()]), q = [doorsIn[0]];
    while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = nx + ',' + ny; if (inside(nx, ny) && !seen.has(k) && ok(nx, ny)) { seen.add(k); q.push([nx, ny]); } } }
    return seen; };
  const solid = (x, y) => { L.tiles[y * L.cols + x] = T.OBST; placed.push([x, y]); };
  // ROOM TO BREATHE: tall things (pillars, statues) are three tiles high on screen, so they need clear floor around them, or
  // they pile up into a jumble. Two tall things stand at least two tiles apart sideways, or three up and down; a tomb or a
  // crate only has to stay out from behind them. If a spot is too crowded, the closest one that isn't is used instead.
  const stood = []; // [x0, y0, x1, y1, tall]
  const roomy = (x0, y0, x1, y1, tall) => {
    for (const [a, b, c, d, high] of stood) {
      const gx = Math.max(a - x1, x0 - c) - 1, gy = Math.max(b - y1, y0 - d) - 1;
      if (tall && high ? gx < 2 && gy < 3 : (tall || high) && gx < 1 && gy < ((high ? b > y1 : y0 > d) ? 2 : 1)) return false;
    }
    if (tall) for (const k of propAt) { const [x, y] = k.split(',').map(Number); if (x >= x0 - 1 && x <= x1 + 1 && y <= y1 && y >= y0 - 2) return false; }
    return true;
  };
  const fits = (x, y, w, h, tall) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!okTile(x + i, y + j)) return false; return roomy(x, y, x + w - 1, y + h - 1, tall); };
  const settleAt = (x, y, w, h, tall, far = 4) => { // the closest good spot, or null
    x = Math.round(x); y = Math.round(y); if (fits(x, y, w, h, tall)) return [x, y];
    let best = null, bd = far * far + 1;
    for (let j = -far; j <= far; j++) for (let i = -far; i <= far; i++) { const d = i * i + j * j; if (d < bd && fits(x + i, y + j, w, h, tall)) { bd = d; best = [x + i, y + j]; } }
    return best;
  };
  const stand = (x, y, w, h, tall) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) solid(x + i, y + j); stood.push([x, y, x + w - 1, y + h - 1, tall]); };
  const small = (x, y) => (okTile(x, y) && roomy(x, y, x, y, false) ? [x, y] : settleAt(x, y, 1, 1, false, 2));
  const onePillar = (x, y) => { stand(x, y, 1, 1, true); L.things.push({ kind: 'pillar', tx: x, ty: y, x: x * TILE + 8, y: (y + 1) * TILE - 1, seed: r() }); };
  const api = {
    moss: 0.15, carpet: false,
    free: okTile,
    block(x, y) { if (inside(x, y)) { solid(x, y); stood.push([x, y, x, y, true]); } },
    // Carve the room into a cave: open(x, y) says which tiles are floor, the rest turns to rock. Every doorway gets a
    // passage in to the open part, and pockets nobody could reach are filled in. (Call this before placing anything.)
    cave(open) {
      const all = []; for (let y = m.ty0; y <= m.ty1; y++) for (let x = m.tx0; x <= m.tx1; x++) all.push([x, y]);
      for (const [x, y] of all) if (!open(x, y)) L.tiles[y * L.cols + x] = T.WALL;
      m.doors.forEach((d, i) => {
        let [x, y] = doorsIn[i]; const [dx, dy] = { N: [0, 1], S: [0, -1], W: [1, 0], E: [-1, 0] }[d.side], row = () => [-1, 0, 1].map(o => [x + (dy ? o : 0), y + (dx ? o : 0)]);
        for (let n = 0; inside(x, y); n++, x += dx, y += dy) { if (n > 2 && row().every(([a, b]) => open(a, b))) break; for (const [a, b] of row()) if (inside(a, b)) { L.tiles[b * L.cols + a] = T.FLOOR; path.add(a + ',' + b); } }
      });
      if (doorsIn.length) {
        const seen = flood((x, y) => tileAt(x, y) === T.FLOOR);
        if (!doorsIn.every(d => seen.has(d.join())) || seen.size < 60) { for (const [x, y] of all) L.tiles[y * L.cols + x] = T.FLOOR; return; } // (didn't work out: a plain room)
        for (const [x, y] of all) if (!seen.has(x + ',' + y)) L.tiles[y * L.cols + x] = T.WALL;
      }
      m.cave = true;
    },
    pillar(x, y) { const p = settleAt(x, y, 1, 1, true); if (p) onePillar(...p); },
    hedge(x, y) { if (okTile(x, y)) onePillar(x, y); }, // (part of a wall of them, meant to stand shoulder to shoulder)
    low(x, y, v = 'wall') { if (!okTile(x, y)) return; stand(x, y, 1, 1, false); L.things.push({ kind: 'low', v, tx: x, ty: y, x: x * TILE + 8, y: (y + 1) * TILE - 1, seed: r() }); }, // broken wall, crystal ridge or brambles
    bigPillar(x, y) {
      const p = settleAt(x, y, 2, 2, true); if (!p) return; [x, y] = p; stand(x, y, 2, 2, true);
      L.things.push({ kind: 'bigpillar', tx: x, ty: y, x: (x + 1) * TILE, y: (y + 2) * TILE - 1, seed: r() });
    },
    tomb(x, y) { const p = settleAt(x, y, 2, 1, false, 2); if (!p) return; [x, y] = p; stand(x, y, 2, 1, false); L.things.push({ kind: 'tomb', x: (x + 1) * TILE, y: (y + 1) * TILE - 1, seed: r() }); },
    grave(x, y) { if (!fits(x, y, 1, 1, false)) return; stand(x, y, 1, 1, false); L.things.push({ kind: 'low', v: 'grave', tx: x, ty: y, x: x * TILE + 8, y: (y + 1) * TILE - 1, seed: r() }); },
    pair(x, y) { // two pillars side by side (settle() puts broken wall between them), or just one if there's no room for both
      for (let k = 0; k < 25; k++) { const X = x + (k ? RI(r, -4, 4) : 0), Y = y + (k ? RI(r, -3, 3) : 0); if (fits(X, Y, 1, 1, true) && fits(X + 3, Y, 1, 1, true)) { onePillar(X, Y); onePillar(X + 3, Y); return; } }
      api.pillar(x, y);
    },
    statue(x, y) { const p = settleAt(x, y, 1, 1, true, 2); if (!p) return; [x, y] = p; stand(x, y, 1, 1, true); L.things.push({ kind: 'statue', x: x * TILE + 8, y: (y + 1) * TILE - 1, seed: r() }); },
    candle(x, y) { x = Math.round(x); y = Math.round(y); if (!inside(x, y) || tileAt(x, y) !== T.FLOOR || !roomy(x, y, x, y, false)) { const p = small(x, y); if (!p) return; [x, y] = p; } L.things.push({ kind: 'candle', x: x * TILE + 8, y: y * TILE + 10, seed: r() }); },
    crate(x, y) { const p = small(x, y); if (!p) return; [x, y] = p; propAt.add(x + ',' + y); L.props.push(['crate', x * TILE + 8 + nudge(x, y, 1), y * TILE + 12 + nudge(x, y, 2)]); },
    urn(x, y) { const p = small(x, y); if (!p) return; [x, y] = p; propAt.add(x + ',' + y); L.props.push(['urn', x * TILE + 8 + nudge(x, y, 1), y * TILE + 12 + nudge(x, y, 2)]); },
    trap(x, y, ph = 0, kind = 'spike') { if (!okTile(x, y)) return; trapAt.add(x + ',' + y); L.traps.push({ tx: x, ty: y, room: m, ph, hit: false, kind }); },
    vent(x, y, ph = 0) { api.trap(x, y, ph, 'vent'); },
    keg(x, y) { const p = small(x, y); if (!p) return; [x, y] = p; propAt.add(x + ',' + y); L.props.push(['keg', x * TILE + 8 + nudge(x, y, 1), y * TILE + 12 + nudge(x, y, 2)]); },
    // a dart statue against the west or east wall, shooting across the room
    shooter(y, side, ph = 0) {
      const x = side < 0 ? m.tx0 : m.tx1;
      if (!okTile(x, y)) return; solid(x, y);
      L.shooters.push({ tx: x, ty: y, x: x * TILE + 8 + side * -8, y: y * TILE + 8, dir: -side, room: m, ph, state: 'idle' });
    },
    deep(px, py, rx, ry) { L.deep.push({ x: px, y: py, rx, ry, room: m }); },
    hz(o) { o.room = m.id; L.hx.push(o); return o; },               // a Hollows trap (hollows_rooms.js)
    reserve(x, y) { if (okTile(x, y)) trapAt.add(x + ',' + y); },  // keep a tile clear of props and pillars
    prop(kind, x, y) { const p = small(x, y); if (!p) return; [x, y] = p; propAt.add(x + ',' + y); L.props.push([kind, x * TILE + 8 + nudge(x, y, 1), y * TILE + 12 + nudge(x, y, 2)]); },
    caveIn() { m.caveIn = true; },
    puddle(px, py, rx, ry) { L.puddles.push({ x: clamp(px, m.px0 + rx * 0.5, m.px1 - rx * 0.5), y: clamp(py, m.py0 + ry * 0.5, m.py1 - ry * 0.5), rx, ry }); },
    thing(t) { t.room = m; L.things.push(t); return t; },
  };
  const before = { things: L.things.length, props: L.props.length, traps: L.traps.length, hx: L.hx.length };
  tpl.build(m, api, r);
  if (m.type === 'combat' && !tpl.traps && r() < (m.big ? 0.7 : 0.35)) for (let i = RI(r, 1, 2) * m.nx * m.ny; i > 0; i--) api.prop(L.theme.kit?.keg || 'keg', RI(r, m.tx0 + 2, m.tx1 - 2), RI(r, m.ty0 + 2, m.ty1 - 2));
  const graves = L.things.slice(before.things).filter(t => t.kind === 'low'); // (gravestones a template put down itself)
  if (m.type === 'combat' && doorsIn.length) settle(m, L, r, L.things.slice(before.things), (x, y) => okTile(x, y) && !L.deep.some(p => p.room === m && ((x * TILE + 8 - p.x) / (p.rx + 10)) ** 2 + ((y * TILE + 8 - p.y) / (p.ry + 10)) ** 2 < 1), doorsIn[0]);
  for (const t of L.things.slice(before.things)) if (t.kind === 'low' && !graves.includes(t)) placed.push([t.tx, t.ty]);
  // every doorway must be reachable from every other: flood fill; if not, drop the obstacles
  if (doorsIn.length > 1) {
    const seen = flood((x, y) => tileAt(x, y) === T.FLOOR);
    if (!doorsIn.every(d => seen.has(d.join()))) {
      for (const [x, y] of placed) L.tiles[y * L.cols + x] = T.FLOOR;
      L.things.length = before.things; // (keeps special-room things that were added before, which never block)
      L.hx = L.hx.filter((h, i) => i < before.hx || !('tx' in h) || h.k === 'brittle'); // (blocking Hollows traps go too)
    }
  }
  m.moss = api.moss; m.carpet = api.carpet;
  for (const p of L.puddles) if (p.x >= m.px0 && p.x <= m.px1 && p.y >= m.py0 && p.y <= m.py1) {
    for (let y = Math.floor((p.y - p.ry) / TILE); y <= Math.floor((p.y + p.ry) / TILE); y++) for (let x = Math.floor((p.x - p.rx) / TILE); x <= Math.floor((p.x + p.rx) / TILE); x++) if (x >= 0 && y >= 0) L.wet[y * L.cols + x] = 1;
  }
}

G.drawLow = drawLow;
// ---------------- painting the static floor & walls (Flooded Crypt)
const THEME_CRYPT = {
  floor: ['#252634', '#272836', '#242537', '#2a2a38'], grout: '#1a1a26', hi: '#30323f', speck: ['#1e1f2b', '#33354a'],
  hallFloor: ['#22222e', '#24242f', '#212130'],
  brick: ['#373350', '#35304a', '#3a3554', '#322d46'], brickHi: '#47416a', brickDk: '#28243a', mortar: '#221d2e',
  cap: '#15121e', capEdge: '#2b2540', voidC: '#0b0910',
  moss: ['#2f4a2e', '#3b5a33', '#4f7a3a'], water: ['#1a3346', '#1f3b52', '#244560'], waterHi: '#4f86a8', waterEdge: '#152838',
  tex: 'crypt', // (which painted textures it uses: decor.js)
};
const THEMES = { crypt: THEME_CRYPT, hollows: THEME_HOLLOWS, gloam: THEME_GLOAM }; // (kit: a dungeon's own way of painting itself)
const THEME_HUB = { ...THEME_CRYPT, hub: true, tex: 'hub', voidC: '#05070d', candle: '#9fd8ff', torch: '#9fd8ff' }; // the Workshop: moonlit grass (workshop.js paints it)

// the painted pictures finished loading after this floor was made: paint it again with them
G.repaint = () => {
  for (const k in previews) delete previews[k];
  const L = G.level, sw = L?.secretWall; if (!L?.canvas) return;
  const put = v => { if (sw && !sw.broken) for (const x of sw.tiles) L.tiles[sw.ty * L.cols + x] = v; };
  put(T.FLOOR); L.canvas = paintLevel(L, mulberry32(G.seed || 7)); put(T.WALL);
};
function paintLevel(L, r) {
  const th = L.theme, tx_ = textured(th.tex) ? th.tex : null, c = document.createElement('canvas');
  c.width = L.cols * TILE; c.height = L.rows * TILE;
  const x = c.getContext('2d');
  const px = (X, Y, col) => { x.fillStyle = col; x.fillRect(X, Y, 1, 1); };
  const isFloor = (tx, ty) => tileAt(tx, ty) !== T.WALL;
  const isHall = (tx, ty) => L.halls.some(h => tx >= h.x0 && tx <= h.x1 && ty >= h.y0 && ty <= h.y1);
  x.fillStyle = th.voidC; x.fillRect(0, 0, c.width, c.height);
  for (let ty = 0; ty < L.rows; ty++) for (let tx = 0; tx < L.cols; tx++) {
    const X = tx * TILE, Y = ty * TILE;
    if (th.hub) continue; // (forest.js)
    if (tx_ && isFloor(tx, ty)) { // painted ground (decor.js), with the odd thing lying on it
      stamp(x, tx_, X, Y, isHall(tx, ty) ? 0.3 : 0);
      continue;
    }
    if (isFloor(tx, ty)) {
      const hall = isHall(tx, ty);
      if (th.kit) th.kit.tile(x, hall ? 'hall' : 'floor', X, Y, r); // (cave stone, forest ground...)
      else if (hall) { // smaller worn cobbles
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
          x.fillStyle = pickR(r, th.hallFloor); x.fillRect(X + i * 8, Y + j * 8, 8, 8);
          x.fillStyle = th.grout; x.fillRect(X + i * 8, Y + j * 8 + 7, 8, 1); x.fillRect(X + i * 8 + 7, Y + j * 8, 1, 8);
          px(X + i * 8 + 1, Y + j * 8 + 1, th.hi);
        }
      } else {
        x.fillStyle = pickR(r, th.floor); x.fillRect(X, Y, 16, 16);
        x.fillStyle = th.hi; x.fillRect(X, Y, 15, 1); x.fillRect(X, Y, 1, 15);
        x.fillStyle = th.grout; x.fillRect(X, Y + 15, 16, 1); x.fillRect(X + 15, Y, 1, 16);
        for (let i = 0; i < 5; i++) px(X + 1 + Math.floor(r() * 14), Y + 1 + Math.floor(r() * 14), pickR(r, th.speck));
        if (r() < 0.16) { // crack
          let cx = X + 2 + Math.floor(r() * 12), cy = Y + 2 + Math.floor(r() * 12);
          for (let i = 0; i < 6; i++) { px(cx, cy, '#17171f'); cx = clamp(cx + Math.floor(r() * 3) - 1, X + 1, X + 14); cy = clamp(cy + (r() < 0.5 ? 1 : 0), Y + 1, Y + 14); }
        }
        if (!th.kit && r() < 0.025) { // scattered bones
          const bx = X + 3 + Math.floor(r() * 9), by = Y + 4 + Math.floor(r() * 9);
          x.fillStyle = '#8f8878'; x.fillRect(bx, by, 5, 1); px(bx - 1, by - 1, '#8f8878'); px(bx - 1, by + 1, '#8f8878'); px(bx + 5, by - 1, '#8f8878'); px(bx + 5, by + 1, '#8f8878');
        }
        if (!th.kit && r() < 0.012) { // skull
          const bx = X + 4 + Math.floor(r() * 7), by = Y + 4 + Math.floor(r() * 7);
          x.fillStyle = '#a8a08c'; x.fillRect(bx, by, 4, 3); x.fillRect(bx + 1, by + 3, 2, 1); px(bx + 1, by + 1, '#1b1626'); px(bx + 2, by + 1, '#1b1626');
        }
      }
      // moss creeping from walls
      const room = L.rooms.find(m => tx >= m.tx0 && tx <= m.tx1 && ty >= m.ty0 && ty <= m.ty1);
      const nearWall = !isFloor(tx - 1, ty) || !isFloor(tx + 1, ty) || !isFloor(tx, ty - 1) || !isFloor(tx, ty + 1);
      if (r() < (room ? room.moss : 0.1) * (nearWall ? 1.6 : 0.35)) for (let i = 0; i < 10; i++) px(X + Math.floor(r() * 16), Y + Math.floor(r() * 16), pickR(r, th.moss));
    } else {
      const below = isFloor(tx, ty + 1), below2 = !below && isFloor(tx, ty + 2) && !isFloor(tx, ty + 1);
      if ((below || below2) && tx_) stampFace(x, tx_, X, Y, below);
      else if ((below || below2) && th.kit) { // a face of stacked boulders, or tree trunks
        th.kit.tile(x, 'face', X, Y, r, below);
        if (below) { x.fillStyle = '#100d18'; x.fillRect(X, Y + 15, 16, 1); }
        if (below2) { x.fillStyle = th.capEdge; x.fillRect(X, Y, 16, 1); }
      } else if (below || below2) { // brick wall face (2 tiles tall)
        x.fillStyle = th.mortar; x.fillRect(X, Y, 16, 16);
        for (let row = 0; row < 2; row++) {
          const by = Y + row * 8, off = ((ty * 2 + row) % 2) * 8;
          for (let bx = X - off; bx < X + 16; bx += 16) {
            const a = Math.max(X, bx), b = Math.min(X + 16, bx + 15);
            if (b <= a) continue;
            x.fillStyle = pickR(r, th.brick); x.fillRect(a, by, b - a, 7);
            x.fillStyle = th.brickHi; x.fillRect(a, by, b - a, 1);
            if (r() < 0.3) px(a + Math.floor(r() * (b - a)), by + 2 + Math.floor(r() * 4), th.brickDk);
          }
        }
        if (r() < 0.35) { // water stain / moss drip down the bricks
          const sx = X + Math.floor(r() * 14), len = 4 + Math.floor(r() * 10);
          for (let i = 0; i < len; i++) px(sx, Y + (below ? 16 - len : 0) + i, i > len - 4 && below ? pickR(r, th.moss) : '#2a2638');
        }
        if (below) { x.fillStyle = '#100d18'; x.fillRect(X, Y + 15, 16, 1); }
        if (below2) { x.fillStyle = th.capEdge; x.fillRect(X, Y, 16, 1); }
      } else {
        let near = false;
        for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) if (isFloor(tx + dx, ty + dy)) { near = true; break; }
        if (near) {
          if (tx_ && tx_ !== 'gloam') stamp(x, tx_ + 'W', X, Y, 0.8); else if (th.kit) th.kit.tile(x, 'cap', X, Y, r); else { x.fillStyle = th.cap; x.fillRect(X, Y, 16, 16); }
          x.fillStyle = th.capEdge;
          if (isFloor(tx - 1, ty)) x.fillRect(X, Y, 1, 16);
          if (isFloor(tx + 1, ty)) x.fillRect(X + 15, Y, 1, 16);
          if (isFloor(tx, ty - 1)) x.fillRect(X, Y, 16, 1);
          if (isFloor(tx, ty + 1) || isFloor(tx, ty + 2)) x.fillRect(X, Y + 15, 16, 1);
        }
      }
    }
  }
  if (th.hub) paintWorkshopExtras(x, L, r);
  else if (tx_) for (let ty = 0; ty < L.rows; ty++) for (let tx = 0; tx < L.cols; tx++) if (tileAt(tx, ty) === T.FLOOR && !L.wet[ty * L.cols + tx] && !L.deepT[ty * L.cols + tx]) // what lies about on the floor
    litter(x, tx_, tx, ty, (tileAt(tx - 1, ty) === T.WALL) + (tileAt(tx + 1, ty) === T.WALL) + (tileAt(tx, ty - 1) === T.WALL) + (tileAt(tx, ty + 1) === T.WALL));
  // wall shadows along the north/west/east edges of floors
  for (let ty = 0; ty < L.rows; ty++) for (let tx = 0; tx < L.cols; tx++) {
    if (th.hub || !isFloor(tx, ty)) continue;
    const X = tx * TILE, Y = ty * TILE;
    for (let i = 0; i < 6; i++) {
      x.fillStyle = `rgba(0,0,0,${0.4 - i * 0.065})`;
      if (!isFloor(tx, ty - 1)) x.fillRect(X, Y + i, 16, 1);
      if (!isFloor(tx - 1, ty)) x.fillRect(X + i, Y, 1, 16);
      if (!isFloor(tx + 1, ty)) x.fillRect(X + 15 - i, Y, 1, 16);
    }
  }
  // treasure room carpet
  for (const m of L.rooms) if (m.carpet) {
    const X0 = m.dcx * TILE - 16, Y0 = m.py0 + 4, X1 = m.dcx * TILE + 32, Y1 = m.py1 - 4;
    // an old woven runner: dim threads, a gold border with little moons down the middle, worn patches, frayed ends
    const w = X1 - X0, h = Y1 - Y0, hs = (a, b) => (((a * 73856093) ^ (b * 19349663)) >>> 0) % 997 / 997, red = ['#431724', '#4e1b29', '#5a202f', '#662636'];
    for (let j = -3; j < h + 3; j++) for (let i = 0; i < w; i++) {
      if (j < 0 || j >= h) { if (i % 3 !== 1 && hs(i, j < 0 ? 1 : 2) * 4 > (j < 0 ? -j : j - h + 1)) px(X0 + i, Y0 + j, '#6b5230'); continue; } // the fringe
      if ((i === 0 || i === w - 1) && hs(i, j) < 0.25) continue; // ragged edge
      const worn = Math.sin((X0 + i) * 0.21 + Math.sin(j * 0.13) * 2) + Math.sin(j * 0.17 + i * 0.05) > 1.35, e = Math.min(i, w - 1 - i, j, h - 1 - j), fold = i % 16 === 5 || j % 37 === 20 ? -1 : 0;
      let c = red[Math.max(0, Math.min(3, 1 + fold + (((i + j) % 2) ? 1 : 0) + (hs(i, j * 3) > 0.8 ? 1 : 0) - (worn ? 1 : 0)))];
      if (e < 1) c = '#24101a'; else if (e === 3 || (e === 5 && (i + j) % 4 < 2)) c = worn ? '#5e4a2c' : hs(j, i) > 0.5 ? '#a07a38' : '#86642e';
      const my = ((j - h / 2) % 26 + 39) % 26 - 13, mx = i - w / 2 + 0.5; if (e > 7 && Math.hypot(mx, my) < 6 && Math.hypot(mx - 2.5, my + 1.5) > 4.6) c = worn ? '#5e4a2c' : '#8f6d34'; // a crescent
      px(X0 + i, Y0 + j, c);
    }
  }
  // puddles
  for (const p of L.puddles) {
    for (let Y = Math.floor(p.y - p.ry - 1); Y <= p.y + p.ry + 1; Y++) for (let X = Math.floor(p.x - p.rx - 1); X <= p.x + p.rx + 1; X++) {
      const wob = 1 + Math.sin(X * 0.35 + p.y) * 0.08 + Math.sin(Y * 0.5 + p.x) * 0.06;
      const d = ((X - p.x) / p.rx) ** 2 + ((Y - p.y) / p.ry) ** 2;
      if (d > wob) continue;
      if (tileAt(Math.floor(X / TILE), Math.floor(Y / TILE)) === T.WALL) continue;
      px(X, Y, d > wob * 0.82 ? th.waterEdge : d < 0.25 ? th.water[2] : (X + Y) % 7 === 0 ? th.water[0] : th.water[1]);
    }
    for (let i = 0; i < 4; i++) { const hx = Math.round(p.x + (r() - 0.5) * p.rx), hy = Math.round(p.y + (r() - 0.5) * p.ry); x.fillStyle = th.waterHi; x.fillRect(hx, hy, 2 + Math.floor(r() * 3), 1); }
  }
  // deep water: darker, with a rim of foam (deep.round: smooth banks, for streams that wind; otherwise by the tile)
  const joined = !th.deep?.round ? [] : L.deep.flatMap((p, i) => { const q = L.deep[i + 1]; return q && q.room === p.room && Math.hypot(q.x - p.x, q.y - p.y) < 60 ? [0, 0.25, 0.5, 0.75].map(k => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, rx: p.rx, ry: p.ry })) : [p]; });
  // (L.inDeep: is this spot in the water as it's painted? What slows you is exactly what you see)
  if (th.deep?.round) L.inDeep = (X, Y) => joined.some(p => ((X - p.x) / (p.rx + 5)) ** 2 + ((Y - p.y) / (p.ry + 4)) ** 2 < 1);
  if (th.deep?.round) for (const [grow, pass] of [[3, 'dark'], [1.5, 'rim'], [0, 'a']]) for (const p of joined) {
    const rx = p.rx + 5 + grow, ry = p.ry + 4 + grow;
    for (let Y = Math.floor(p.y - ry); Y <= p.y + ry; Y++) for (let X = Math.floor(p.x - rx); X <= p.x + rx; X++) {
      if (((X - p.x) / rx) ** 2 + ((Y - p.y) / ry) ** 2 > 1 + Math.sin(X * 0.4 + Y * 0.2) * 0.08 || tileAt(Math.floor(X / TILE), Math.floor(Y / TILE)) === T.WALL) continue;
      const w = Math.sin(X * 0.23 + Math.sin(Y * 0.5) * 2) + Math.sin(Y * 0.9 + X * 0.05); px(X, Y, pass !== 'a' ? th.deep[pass] : w > 1.75 ? th.deep.rim : w > 0.9 ? th.deep.b : w < -1.5 ? th.deep.dark : th.deep.a);
    }
  }
  else if (tx_ && L.deepT.some(v => v)) { // sunken pools: worn, rounded banks with a wet stone lip, dark in the middle, light playing on the water
    const dp = th.deep || { a: '#14283a', b: '#1a3448', dark: '#0e1c2a', rim: '#4f86a8', foam: '#9fd0ea' }, C = L.cols, D = (a, b) => (a >= 0 && b >= 0 && a < C && L.deepT[b * C + a] ? 1 : 0);
    const depth = (X, Y) => { const u = (X - 7.5) / 16, v = (Y - 7.5) / 16, a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b; return (D(a, b) * (1 - f) + D(a + 1, b) * f) * (1 - g) + (D(a, b + 1) * (1 - f) + D(a + 1, b + 1) * f) * g + Math.sin(X * 0.31 + Math.sin(Y * 0.23) * 1.7) * 0.035 + Math.sin(Y * 0.47 + X * 0.11) * 0.03; };
    L.inDeep = (X, Y) => depth(X, Y) > 0.52;
    for (let ty = 0; ty < L.rows; ty++) for (let tx = 0; tx < C; tx++) {
      let any = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) any |= D(tx + a, ty + b); if (!any || tileAt(tx, ty) === T.WALL) continue;
      for (let Y = ty * 16; Y < ty * 16 + 16; Y++) for (let X = tx * 16; X < tx * 16 + 16; X++) {
        const k = depth(X, Y); if (k < 0.38) continue;
        if (k < 0.47) { x.globalAlpha = 0.45; px(X, Y, '#0a0d16'); x.globalAlpha = 1; continue; }         // wet stone
        if (k < 0.5) { px(X, Y, Y % 7 === 0 || X % 9 === 0 ? '#20222e' : '#3a3f52'); continue; }           // the lip
        if (depth(X, Y - 4) < 0.5) { px(X, Y, depth(X, Y - 3) < 0.5 ? '#12141e' : dp.rim); continue; }     // the far bank goes down into the water
        const w = Math.sin(X * 0.23 + Math.sin(Y * 0.5) * 2) + Math.sin(Y * 0.9 + X * 0.05);
        px(X, Y, k < 0.54 ? dp.rim : w > 1.8 ? dp.foam : w > 1.55 ? dp.rim : k > 0.9 ? (w > 0.6 ? dp.a : dp.dark) : w > 0.8 ? dp.b : dp.a);
      }
    }
  } else for (let ty = 0; ty < L.rows; ty++) for (let tx = 0; tx < L.cols; tx++) if (L.deepT[ty * L.cols + tx]) {
    const X = tx * TILE, Y = ty * TILE, edge = (a, b) => !L.deepT[(ty + b) * L.cols + tx + a];
    const dp = th.deep || { a: '#14283a', b: '#162d40', dark: '#0e1c2a', rim: '#4f86a8', foam: '#9fd0ea' };
    x.fillStyle = (tx + ty) % 3 ? dp.a : dp.b; x.fillRect(X, Y, 16, 16);
    x.fillStyle = dp.dark; for (let i = 0; i < 3; i++) x.fillRect(X + Math.floor(r() * 14), Y + Math.floor(r() * 14), 3, 1);
    x.fillStyle = dp.rim;
    if (edge(0, -1)) x.fillRect(X, Y, 16, 2); if (edge(0, 1)) x.fillRect(X, Y + 14, 16, 2);
    if (edge(-1, 0)) x.fillRect(X, Y, 2, 16); if (edge(1, 0)) x.fillRect(X + 14, Y, 2, 16);
    x.fillStyle = dp.foam; if (edge(0, -1)) for (let i = 0; i < 16; i += 4) x.fillRect(X + i + Math.floor(r() * 2), Y, 2, 1);
  }
  if (tx_ && !th.hub) paintGround(x, L); // (what everything stands on: ground.js)
  // cobwebs in room corners (crystals in the Hollows, leaves and flowers in the Gloamwood)
  if (th.kit) th.kit.extras(x, L, r, isFloor, TILE);
  else for (const m of L.rooms) for (const [cx, cy, sx] of [[m.px0, m.py0, 1], [m.px1 - 1, m.py0, -1]]) if (r() < 0.6) {
    x.fillStyle = 'rgba(200,195,220,0.35)';
    for (let i = 0; i < 9; i++) { x.fillRect(cx + sx * i, cy, 1, 1); x.fillRect(cx, cy + i, 1, 1); x.fillRect(cx + sx * i, cy + i, 1, 1); }
    for (let i = 2; i < 7; i++) { x.fillRect(cx + sx * i, cy + 5, 1, 1); x.fillRect(cx + sx * 5, cy + i, 1, 1); }
  }
  return c;
}

// ---------------- entering levels
function setDifficulty() {
  const d = G.tier; // (floor 9 is as tough as floor 3 was when a run was 3 floors)
  G.hpMul = 1 + 0.35 * (d - 1);
  G.dmgMul = 1 + 0.15 * (d - 1);
  G.spdMul = 1 + 0.05 * (d - 1);
  const n = Math.max(1, G.knights.length); // more knights: the same monsters with more health (not more of them, and they don't hit harder)
  G.hpMul *= 1 + 0.5 * (n - 1);
}
export { setDifficulty };
function resetWorld() {
  G.enemies = []; G.projectiles = []; G.drops = []; G.glyphs = []; G.slashes = []; G.impacts = []; G.fxs = []; G.particles = []; G.texts = []; G.rings = []; G.spells = [];
  G.forge = null; G.zone = null; G.readyPortal = null;
}
function placeProps(L) {
  for (const [k, x, y] of L.props) G.enemies.push(new Enemy(k, x, y));
  const sw = L.secretWall;
  if (sw) { // the cracked wall is a 1-HP prop sitting in the doorway
    const e = new Enemy('crack', (sw.tx + 1.5) * TILE, (sw.ty + 1) * TILE + 3);
    e.sturdy = () => sw.host.active && !sw.host.cleared; // can't break out in the middle of a fight
    e.onDeath = () => breakSecretWall(sw);
    G.enemies.push(e);
  }
}
function breakSecretWall(sw) {
  sw.broken = true;
  for (const x of sw.tiles) G.level.tiles[sw.ty * G.level.cols + x] = T.FLOOR;
  sw.room.seen = true;
  const cx = (sw.tx + 1.5) * TILE, cy = (sw.ty + 1) * TILE;
  for (let i = 0; i < 26; i++) { const a = rand(Math.PI * 0.1, Math.PI * 0.9), s = rand(40, 140); G.particles.push({ x: cx + rand(-20, 20), y: cy, z: rand(4, 28), vx: Math.cos(a) * s * (Math.random() < 0.5 ? -1 : 1), vy: Math.sin(a) * s * 0.5, vz: rand(20, 90), grav: 300, life: 0.8, max: 0.8, color: pickR(Math.random, ['#5e5872', '#3d3750', '#8a83a0', '#2a2638']), size: i % 3 ? 1 : 2 }); }
  dust(cx, cy, 16, '#6b6480'); sfx.boom(); G.shake = Math.max(G.shake || 0, 4);
  banner('A SECRET ROOM!', 'gold');
}
function putPlayer(m, y = m.dcy * TILE + 24) {
  const ks = party();
  ks.forEach((k, i) => {
    k.x = m.dcx * TILE + 8 + (i - (ks.length - 1) / 2) * 18; k.y = y; k.ivx = k.ivy = k.vx = k.vy = 0; k.ready = false;
  });
  const p = G.player;
  G.cam.x = p.x - W / 2; G.cam.y = p.y - H / 2;
}
const party = () => (G.knights.length ? G.knights : [G.player]);
const finishLevel = L => { L.staticThings = L.things.filter(t => STATIC_THINGS.has(t.kind)); };

// The Workshop (the lobby): a forge and the portal down into the crypt.
// Every visit is a fresh start (main.js: freshStart): no gold, no blessings.
// The Workshop again, with everybody where they were (the ranch just got bigger).
export function rebuildHub() { const at = party().map(k => [k, k.x, k.y]); enterHub({ keep: true }); for (const [k, x, y] of at) { k.x = x; k.y = y; } G.cam.x = G.me.x - W / 2; G.cam.y = G.me.y - H / 2; }
export function enterHub(opts = {}) {
  G.run = null; G.tierBase = 1;
  resetWorld(); G.depth = 0; setDifficulty();
  const r = mulberry32(7);
  if (!opts.client) G.ws = workshopInfo(); // (friends get the host's: net.js levelInfo)
  const L = buildLevel([{ gx: 2, gy: 2, type: 'hub', tpl: 'hub', links: [] }], r, THEME_HUB);
  L.hub = true; L.torches = [];
  finishLevel(L);
  const m = L.rooms[0]; m.seen = m.visited = true;
  if (!opts.client) {
    placeProps(L);
    for (const k of party()) { k.dead = false; k.ready = false; Object.assign(k, { corr: 0, corrNext: '', corrEv: '', corrEvK: 0, surgeT: 0, surgeCd: 0, lastLit: false }); if (k.p) { k.p.gold = 0; k.p.bless = []; k.p.sacrificed = 0; } } // (corruption starts empty every run)
    if (!opts.keep) G.onFreshStart?.();
    for (const k of party()) k.hp = k.maxHp;
    if (!opts.keep) putPlayer(m, m.dcy * TILE + 72);
  }
  if (!opts.keep) { banner('WORKSHOP'); G.ranchArrive?.(); }
  workshopArrive();
}
// A fresh random floor of the crypt.
// A run through the crypt is FLOORS floors. Every BOSS_EVERY-th floor has a boss: the two minibosses in random
// order (floors 3 and 6), then the final boss (floor 9). The other floors have an open portal room instead.
export const FLOORS = 9, BOSS_EVERY = 3;
// each dungeon's two minibosses (floors 3 and 6, in random order) and its final boss (floor 9)
const BOSSES = { crypt: { minis: ['warden', 'hound'], final: 'golem' }, hollows: { minis: ['matriarch', 'gemcutter'], final: 'prismheart' },
  gloam: { minis: ['elderstag', 'briarwitch'], final: 'heartwood' } };
const bosses = () => BOSSES[dungeon().key];
export const isBossFloor = d => d >= FLOORS || d % BOSS_EVERY === 0;
export const floorBoss = d => d >= FLOORS ? bosses().final : G.run ? G.run.order[Math.max(0, Math.floor(d / BOSS_EVERY) - 1)] : bosses().minis[0];

// opts.client: a joined player's browser builds the same floor from the host's seed (the host sends monsters,
// chests and everything else that changes).
export function newFloor(depth, opts = {}) {
  if (opts.client) G.run = opts.run;
  else if (depth === 1 || !G.run) { const dg = DUNGEONS[opts.dungeon] ? opts.dungeon : G.run?.dungeon || 'crypt'; G.run = { dungeon: dg, order: BOSSES[dg].minis.slice().sort(() => Math.random() - 0.5), start: G.t, kills: 0, items: 0, hits: 0 }; }
  G.tierBase = dungeon().tierBase;
  if (DEV.on) G.petBoss?.(); // (dev mode: walking in is enough for the ranch's bait)
  resetWorld(); G.depth = depth; setDifficulty();
  G.seed = opts.client ? opts.seed : (Math.random() * 1e9) | 0;
  const r = mulberry32(G.seed);
  const L = buildLevel(layoutFloor(r, isBossFloor(depth), bigSpans(dungeon().key, r)), r, THEMES[dungeon().key]);
  finishLevel(L);
  const start = L.rooms.find(m => m.type === 'start');
  start.seen = start.visited = true;
  for (const n of start.links) if (!n.secret) n.seen = true;
  if (!opts.client) {
    placeProps(L);
    putPlayer(start);
    placeGifts(start);
  }
  banner(dungeon().name + '  ' + depth + '/' + FLOORS + (depth >= FLOORS ? '  -  THE DEPTHS' : isBossFloor(depth) ? '  -  MINIBOSS' : ''));
}
export function startRoom() { enterHub(); } // (called by main.js when the game starts)
export function roomNetSetup() {
  NET.lockRoom = (m, on) => lock(m, on);
  NET.breakWall = sw => breakSecretWall(sw);
  hostHandlers.use = (k, tid) => { // a joined player pressed F on something
    const t = G.level?.things.find(o => o.tid === tid);
    if (!t) return;
    const it = ctxRun(k, () => computeInteract(k));
    if (it && it.t === t) useThing(t, k);
  };
}

// ---------------- waves
// Which monsters live on which floors: [kind, cost, first floor, last floor]. Deeper floors don't send MORE monsters,
// they swap the easy ones out for harder ones (which cost more of the room's budget).
const POOL = [
  ['rat', 1.5, 1, 4], ['thrall', 4, 2, 6],                                      // (rats come in packs of 3)
  ['bat', 1, 1, 4], ['slime', 2, 1, 5], ['skeleton', 2, 1, 6], ['archer', 2.5, 1, 6], ['ghost', 3, 1, 7],
  ['bulwark', 3, 1, 7], ['imp', 2.5, 1, 7],                                   // easy floors
  ['mite', 1.5, 3, 6], ['brute', 5, 3, 9],
  ['wraith', 4, 4, 9], ['lurker', 4, 4, 9], ['priest', 5, 5, 9],             // middle floors
  ['revenant', 6, 7, 9], ['gargoyle', 5, 7, 9], ['banshee', 5, 7, 9],        // deep floors
];
export const poolHere = (d = G.depth) => ({ hollows: HOLLOWS_POOL, gloam: GLOAM_POOL }[dungeon().key] || POOL).filter(e => Math.max(1, d) >= e[2] && Math.max(1, d) <= e[3]);
// The Geode Hollows (hollows.js): shardlings come in packs of 3 like rats
const HOLLOWS_POOL = [
  ['shardling', 1.5, 1, 5], ['glimspider', 2.5, 1, 6], ['delver', 2.5, 1, 7], ['glintmoth', 2, 1, 6], ['geode', 3, 1, 8],   // easy floors
  ['wisp', 3.5, 3, 9], ['sentinel', 5, 3, 9],                                                                            // middle floors
  ['geomancer', 5, 5, 9], ['prismknight', 6, 6, 9],                                                                     // deep floors
];
// The Gloamwood (gloam.js): bramlings come in packs of 3 too
const GLOAM_POOL = [
  ['bramling', 1.5, 1, 6], ['gloomcap', 2.5, 1, 7], ['boughshot', 2.5, 1, 8], ['nightowl', 2.5, 1, 8], ['sower', 3, 1, 9], ['bushling', 3, 1, 9], // easy floors
  ['stagknight', 5, 2, 9], ['mosshulk', 5, 4, 9], ['dryad', 5, 5, 9],                                                          // middle and deep floors
];
const PACK = { rat: 3, shardling: 3, bramling: 3 };
const CAP = { priest: 1, banshee: 2, revenant: 2, geomancer: 1, prismknight: 2, sentinel: 2, sower: 2, bushling: 2, stagknight: 3, mosshulk: 2, dryad: 1 }; // at most this many in one room
function buildWaves(m) {
  // How many monsters: set by the floor, so the crypt ramps up as you go down. Floor 1 opens with 3-5 in a small room;
  // by floor 9 a room holds 10-13 (and they're tougher kinds). Rooms deeper into a floor get a couple more, big rooms
  // a couple more. Friends don't add monsters (they add health: setDifficulty). A pack of rats counts as 2.
  // Wave rooms: the same idea spread over 2-3 smaller waves (about 30% more in total).
  const d = Math.max(1, Math.min(9, G.depth)), big = m.w * m.h > 220; // (rooms over several cells: a few more still)
  let total = 2.6 + (dungeon().tierBase > 1 ? 1 : 0) + (d - 1) * 0.95 + Math.min(2, m.depth * 0.35) + (m.big ? (dungeon().tierBase > 1 ? 1 + m.nx * m.ny * 1.6 : 2.5) : big ? 1.5 : 0) + Math.random();
  const nw = m.waveRoom ? (big ? 3 : 2) : 1, waves = [];
  if (m.waveRoom) total *= 1.3;
  const pool = poolHere();
  const weight = e => (G.depth - e[2] <= 2 ? 2 : 1); // monsters new to this part of the crypt show up more
  for (let i = 0; i < nw; i++) {
    let left = Math.max(2, Math.round(total / nw)); const list = [];
    while (left > 0) {
      const opts = pool.filter(e => !(CAP[e[0]] && list.filter(k => k === e[0]).length >= CAP[e[0]]) && !(PACK[e[0]] && left < 2));
      if (!opts.length) break;
      let r = Math.random() * opts.reduce((a, e) => a + weight(e), 0), pick = opts[0];
      for (const e of opts) if ((r -= weight(e)) < 0) { pick = e; break; }
      list.push(pick[0]); left -= 1;
      if (PACK[pick[0]]) { for (let j = 1; j < PACK[pick[0]]; j++) list.push(pick[0]); left -= 1; }
    }
    waves.push(list);
  }
  return waves;
}
// A room never throws everything at you at once: it opens with a handful, and whoever is left comes in as you beat them.
// How many at a time: 4 on the first floors, up to 6 on the last; a few more in the huge rooms, and one more per friend.
// (Three rats, shardlings or bramlings count as two, and always come together.)
const crowd = m => 4 + Math.floor((Math.max(1, Math.min(9, G.depth)) - 1) / 4) + (m.big ? Math.min(2, Math.floor(m.nx * m.ny / 2)) : 0) + Math.min(3, party().length - 1);
const kindOf = it => it.kind || it, heft = k => (PACK[k] ? 2 / PACK[k] : 1);
const present = () => { let n = 0; for (const e of G.enemies) if (!e.dead && !e.prop) n += heft(e.kind); for (const g of G.glyphs) if (!g.spawned) n += heft(g.kind); return n; };
function sendIn(m, first) { // the next ones from the line, as many as there's room for
  const out = [], Q = m.queue; let n = present();
  if (first) for (let i = Q.length - 1; i >= 0; i--) if (Q[i] === 'bushling') { out.push(...Q.splice(i, 1)); n++; } // (a bush can't suddenly appear: those are there from the start)
  while (Q.length) {
    const k = kindOf(Q[0]); let c = 1; while (c < (PACK[k] || 1) && Q[c] === k) c++;
    if (n > 0 && n + c * heft(k) > crowd(m) + 0.01) break;
    out.push(...Q.splice(0, c)); n += c * heft(k);
  }
  if (out.length) spawnWave(m, out);
}
function spawnWave(m, list) {
  const near = (x, y, d) => party().some(k => !k.dead && dist(x, y, k.x, k.y) < d); // (not on top of anyone)
  let delay = 0;
  // Big rooms and caves: spread over the whole floor (each one takes the open spot farthest from the others, out of a
  // handful), and only where you can walk to.
  const by = m.big || m.cave ? party().find(k => !k.dead && inside(k, m)) : null, taken = [];
  const good = (x, y, fly, d) => reachable(x, y, by.x, by.y) && free(x, y, 8, fly) && !near(x, y, d) && !G.glyphs.some(g => dist(g.x, g.y, x, y) < 22) && !trapUnder(x, y);
  for (const it of list) {
    const kind = typeof it === 'string' ? it : it.kind;
    let x, y, ok = false;
    if (by) for (let tries = 0, best = -1, found = 0; tries < 80 && found < 10; tries++) {
      const X = rand(m.px0 + 14, m.px1 - 14), Y = rand(m.py0 + 14, m.py1 - 8);
      if (!good(X, Y, ENEMY_DEFS[kind].fly, 90)) continue;
      const far = Math.min(1e4, ...taken.map(q => dist(q.x, q.y, X, Y))); found++; ok = true;
      if (far > best) { best = far; x = X; y = Y; }
    }
    else for (let tries = 0; tries < 40 && !ok; tries++) {
      x = rand(m.px0 + 14, m.px1 - 14); y = rand(m.py0 + 14, m.py1 - 8);
      ok = free(x, y, 8, ENEMY_DEFS[kind].fly) && !near(x, y, tries < 25 ? 80 : 45) && !G.glyphs.some(g => dist(g.x, g.y, x, y) < 22) && !trapUnder(x, y);
    }
    if (!ok && by) ({ x, y } = spotIn(m, by));
    taken.push({ x, y });
    if (kind === 'bushling' && !it.elite) { const b = new Enemy(kind, x, y); b.y = Math.round(b.y); G.enemies.push(b); continue; } // (it was a bush all along: nothing gives it away)
    G.glyphs.push({ kind, x, y, t: -delay, spawned: false, elite: !!it.elite });
    delay += 0.12;
  }
}
const trapUnder = (x, y) => G.level.traps.some(t => t.tx === Math.floor(x / TILE) && t.ty === Math.floor(y / TILE));

// ONE FIGHT AT A TIME, TOGETHER. Whenever a room's doors shut (a normal fight, a boss, a trial, a cursed chest, a
// mimic, a duel, a shadow), the whole party is pulled inside, and nobody can start another room until it opens again.
export const lockedRoom = () => G.level?.rooms.find(m => m.locked) || null;
// While anyone is watching a scene or reading what the Moon says (story.js), the rooms still to come stay shut. Every browser
// works this out for itself, and a door never shuts on somebody standing in it.
export function holdDoors() {
  const L = G.level; if (!L || L.hub) return; const on = !!G.held?.();
  for (const m of L.rooms) {
    const want = on && !m.cleared && !m.active && !m.locked; if (!want && !m.held) continue;
    for (const d of m.doors) { const x0 = d.tx * TILE - 12, y0 = d.ty * TILE - 12, x1 = (d.tx + d.w) * TILE + 12, y1 = (d.ty + d.h) * TILE + 12, busy = party().some(k => k.x > x0 && k.x < x1 && k.y > y0 && k.y < y1);
      if (want && busy) continue;
      for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) { const k = (d.ty + j) * L.cols + d.tx + i; if (want) L.locked.add(k); else if (!m.locked) L.locked.delete(k); } }
    m.held = want;
  }
}
export function lockRoom(m, on) { on ? sealRoom(m) : lock(m, false); }
function sealRoom(m, by) {
  lock(m, true);
  const ks = party();
  G.readyPortal = null; for (const k of ks) k.ready = false; // (nobody stays frozen at a portal while the others fight)
  by ||= ks.find(k => !k.dead && inside(k, m));
  for (const k of ks) if (k !== by && !k.dead && !inRoom(k, m)) pullIn(k, m, by);
  for (const e of G.enemies) if (e.kind === 'shadow' && !e.dead && !inside(e, m)) { const s = spotIn(m, by); e.x = s.x; e.y = s.y; e.homeRoom = m.id; } // (a loose shadow comes along)
}
const inside = (o, m) => o.x > m.px0 && o.x < m.px1 && o.y > m.py0 && o.y < m.py1;
function spotIn(m, by) { // an open spot in the room: next to a knight who's in there, else near the middle
  const cx = by ? by.x : m.dcx * TILE + 8, cy = by ? by.y : m.dcy * TILE + 16;
  for (let i = 0; i < 40; i++) {
    const R = 14 + i * 1.5, x = clamp(cx + rand(-R, R), m.px0 + 14, m.px1 - 14), y = clamp(cy + rand(-R, R) * 0.7, m.py0 + 16, m.py1 - 10);
    if (free(x, y, 7) && !trapUnder(x, y)) return { x, y };
  }
  return { x: clamp(cx, m.px0 + 14, m.px1 - 14), y: clamp(cy, m.py0 + 16, m.py1 - 10) };
}
function pullIn(k, m, by) { const s = spotIn(m, by); k.ready = false; teleport(k, s.x, s.y); ring(s.x, s.y, '#b77bff', 3, 26, 0.35); }
// Every frame while a room is shut: anyone who slipped out (lag, a dash through the closing door...) is put back in.
function keepTogether() {
  const m = lockedRoom(); if (!m) return null;
  const ks = party(), by = ks.find(k => !k.dead && inside(k, m));
  for (const k of ks) if (!k.dead && !inside(k, m)) pullIn(k, m, by);
  return m;
}
export function startFight(m, waves, onClear) {
  m.cleared = false; m.active = true; m.waves = waves; m.wave = 0; m.delay = 0.5; m.waveRoom = waves.length > 1; m.onClear = onClear;
  sealRoom(m);
}
export { POOL };
function lock(m, on) {
  const L = G.level;
  for (const d of m.doors) for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) {
    const k = (d.ty + j) * L.cols + d.tx + i;
    on ? L.locked.add(k) : L.locked.delete(k);
  }
  m.locked = on;
  sfx.door();
}

// ---------------- per-frame
const inRoom = (k, m) => k.x > m.px0 + 10 && k.x < m.px1 - 10 && k.y > m.py0 + 12 && k.y < m.py1 - 6;
// Move a knight somewhere. A friend's browser keeps reporting its old spot until it hears about this, so each teleport is
// numbered and the host ignores their position until they answer with the same number (net.js 'st').
export function teleport(k, x, y) {
  if (k === G.me) camHop(x, y);
  k.x = x; k.y = y; k.ivx = k.ivy = 0;
  if (k !== G.me && k.kid != null) { k.tpN = (k.tpN || 0) + 1; sendTo(k.kid, ['tp', x, y, k.tpN]); }
}

// The camera stays put when you land somewhere already on screen. Otherwise it cuts straight to where it will rest (no slide).
export function camHop(x, y) { const sx = x - G.cam.x, sy = y - G.cam.y; if (sx < 24 || sx > W - 24 || sy < 36 || sy > H - 24) G.camCut = true; }
G.camHop = camHop;
G.hopTo = (...a) => teleport(...a); // (fairy rings, gloam_rooms.js)

export function updateRoom(dt) {
  const L = G.level, p = G.player;
  if (!L) return;
  updateArena(); holdDoors();
  const z = zoneAt(p.x, p.y);
  if (z) G.zone = z;
  const knights = party(), occupied = new Set();
  let shut = keepTogether();
  for (const k of knights) {
    const kz = zoneAt(k.x, k.y), m = kz && !kz.hall ? kz : null;
    if (!m) continue;
    occupied.add(m);
    if (!m.visited) { m.visited = m.seen = true; for (const n of m.links) if (!n.secret || L.secretWall?.broken) n.seen = true; }
    // a knight walking into an uncleared room shuts the doors and pulls the rest of the party in with them
    if (!shut && !k.dead && !m.cleared && !m.active && !G.held?.() && inRoom(k, m)) {
      m.active = true; shut = m; sealRoom(m, k);
      if (m.type === 'boss') {
        m.waves = [];
        const kind = floorBoss(G.depth);
        G.glyphs.push({ kind, x: m.dcx * TILE + 8, y: m.dcy * TILE - 10, t: -0.6, spawned: false, big: true });
        banner(ENEMY_DEFS[kind].title, 'red'); sfx.roar();
      } else { m.waves = buildWaves(m); m.wave = 0; m.delay = m.waveRoom ? 0.9 : 0.5; if (m.waveRoom) banner('AMBUSH!  ' + m.waves.length + ' WAVES', 'red'); }
    }
  }

  // anyone who falls outside of a fight (a trap in an empty room, a shadow in a hallway...) gets back up next to a friend
  if (!L.hub && !shut && !G.wiping && knights.some(k => k.dead) && knights.some(k => !k.dead) && !G.enemies.some(e => !e.prop && !e.dead) && !G.glyphs.some(g => !g.spawned)) {
    if ((G.fieldRevive = (G.fieldRevive || 0) + dt) > 2.5) { G.fieldRevive = 0; const k = knights.find(o => !o.dead); reviveAll(null, k.x, k.y); }
  } else G.fieldRevive = 0;
  // no fights in the Workshop: anyone who falls there gets back up after a moment
  if (L.hub && !sparring() && knights.some(k => k.dead)) { G.hubRevive = (G.hubRevive || 0) + dt; if (G.hubRevive > 3) { G.hubRevive = 0; reviveAll(L.rooms[0]); } }

  // glyphs -> monsters
  for (const g of G.glyphs) {
    g.t += dt;
    if (!g.spawned && g.t >= 0.9) {
      g.spawned = true;
      const e = new Enemy(g.kind, g.x, g.y);
      if (g.elite) e.makeElite();
      if (g.master) { e.master = g.master; e.noLoot = true; } // raised by a Bone Priest
      G.onSpawn?.(e, g); // some monsters are moon-touched (corruption.js)
      G.enemies.push(e);
      spark(g.x, g.y, 4, '#7fe8ff', 10, 80);
      ring(g.x, g.y, '#7fe8ff', 2, g.big ? 40 : 16, 0.25);
      sfx.spawn();
    }
  }
  G.glyphs = G.glyphs.filter(g => g.t < 1.1);
  G.enemies = G.enemies.filter(e => !e.dead || e.kind === 'spar');

  // waves
  const am = L.rooms.find(r => r.active && !r.cleared);
  if (am && knights.some(k => !k.dead)) {
    if (am.queue?.length && present() < crowd(am) - 0.5) { am.feedT = (am.feedT ?? 0.6) - dt; if (am.feedT <= 0) { am.feedT = 0.6; sendIn(am); } }
    const busy = am.queue?.length || G.enemies.some(e => !e.prop) || G.glyphs.some(g => !g.spawned);
    if (!busy) {
      if (am.wave < am.waves.length) {
        am.delay -= dt;
        if (am.delay <= 0) { am.queue = [...am.waves[am.wave]]; am.feedT = 0.6; sendIn(am, true); am.wave++; am.delay = 0.9; if (am.wave > 1) banner('WAVE ' + am.wave); sfx.wave(); }
      } else roomCleared(am);
    }
  }

  // traps: only in rooms with a knight in them. Spikes: 2.6s cycle. Flame vents: glow, then a column of fire.
  for (const t of L.traps) {
    if (!occupied.has(t.room)) { t.state = 'down'; continue; }
    const vent = t.kind === 'vent', cyc = vent ? 3.2 : 2.6, c = (G.t + t.ph) % cyc, prev = t.state;
    t.state = vent ? (c < 1.8 ? 'down' : c < 2.55 ? 'warn' : 'up') : (c < 1.5 ? 'down' : c < 1.95 ? 'warn' : 'up');
    if (t.state === 'up' && prev !== 'up') { t.hit = new Set(); if (dist(p.x, p.y, t.tx * TILE + 8, t.ty * TILE + 8) < 120) vent ? sfx.fire() : sfx.block(); }
    if (vent && t.state === 'up' && Math.random() < 0.6) G.particles.push({ x: t.tx * TILE + 8 + rand(-4, 4), y: t.ty * TILE + 9, z: rand(0, 6), vx: rand(-10, 10), vy: 0, vz: rand(60, 110), grav: -20, life: 0.35, max: 0.35, color: ['#ffd34a', '#ff8a3d', '#ff4d2a'][randi(0, 2)], size: randi(1, 2) });
    if (t.state === 'up') {
      const inT = (x, y) => Math.floor(x / TILE) === t.tx && Math.floor(y / TILE) === t.ty;
      const dk = vent ? 14 : 12, de = vent ? 20 : 12;
      for (const k of knights) if (!k.dead && !t.hit.has(k) && inT(k.x, k.y) && k.state !== 'dash') { t.hit.add(k); ctxRun(k, () => k.hurt(Math.round(dk * G.dmgMul), t.tx * TILE + 8, t.ty * TILE + 4)); }
      for (const e of G.enemies) if (!e.dead && !t.hit.has(e) && inT(e.x, e.y) && ((!e.fly && e.z < 2) || vent) && (!e.prop || e.kind === 'keg')) { t.hit.add(e); e.hurt(de, 0, -1, 60, false); }
    }
  }
  updateHazards(dt, occupied, knights);
  updateHollowsHazards(dt, occupied, knights);
  if (L.hub) updateWorkshop(dt);

  splashes(dt);

  // things you use with F (chests, the spring, portals, shops...): G.interact = what F would use right now
  updateSpecials(dt, occupied);
  G.interact = computeInteract(p);
  if (G.useKey) { G.useKey = false; if (G.interact) useThing(G.interact.t, p); }
  for (const t of L.things) if (t.kind === 'chest' || t.kind === 'portal') t.t = (t.t || 0) + dt;
  // everyone ready at the portal: through it together
  const rp = G.readyPortal;
  if (rp && G.fadeDir === 0 && knights.length && knights.every(k => k.ready) && !G.held?.()) {
    G.readyPortal = null;
    for (const k of knights) k.ready = false;
    sfx.portal(); G.fadeDir = 1; broadcast(['fade']);
    G.onFade = () => { if (rp.to === 'home') enterHub(); else newFloor(rp.to === 'dungeon' ? 1 : G.depth + 1, { dungeon: rp.dest }); sendLevel(rp.to === 'home'); };
  }
}

// Is (x, y) in deep water? (slows walking: knights and monsters that don't fly)
G.deepAt = (x, y) => { const L = G.level; if (L?.inDeep) return L.inDeep(x, y) && tileAt(Math.floor(x / TILE), Math.floor(y / TILE)) !== T.WALL; return !!L?.deepT?.[Math.floor(y / TILE) * L.cols + Math.floor(x / TILE)]; };

// Dart statues, darts in flight, and the falling rocks of a cave-in. These hurt monsters as well as knights.
function updateHazards(dt, occupied, knights) {
  const L = G.level;
  for (const s of L.shooters) {
    if (!occupied.has(s.room) || (!s.room.active && s.room.cleared)) { s.state = 'idle'; continue; }
    const c = (G.t + s.ph) % 3.2, prev = s.state;
    s.state = c < 2.3 ? 'idle' : 'aim';
    if (prev === 'aim' && s.state === 'idle') { // fire!
      L.darts.push({ x: s.x, y: s.y, vx: s.dir * 260, life: 2, hit: [] });
      if (dist(G.player.x, G.player.y, s.x, s.y) < 200) sfx.bow(false);
    }
  }
  for (const d of L.darts) {
    d.x += d.vx * dt; d.life -= dt;
    if (tileAt(Math.floor(d.x / TILE), Math.floor(d.y / TILE)) !== T.FLOOR) { d.life = 0; spark(d.x, d.y, 6, '#c4bfd6', 4, 60); continue; }
    for (const k of knights) if (!k.dead && !d.hit.includes(k) && Math.abs(k.x - d.x) < 6 && Math.abs(k.y - d.y) < 6 && k.state !== 'dash') {
      d.hit.push(k); d.life = 0; ctxRun(k, () => k.hurt(Math.round(13 * G.dmgMul), d.x - Math.sign(d.vx) * 6, d.y));
    }
    for (const e of G.enemies) if (d.life > 0 && !e.dead && !d.hit.includes(e) && Math.abs(nearX(e, d.x) - d.x) < e.r + 3 && Math.abs(e.y - d.y) < e.r + 3 && e.z < 14) {
      d.hit.push(e); d.life = 0; e.hurt(22, Math.sign(d.vx), 0, 120, false);
    }
  }
  L.darts = L.darts.filter(d => d.life > 0);
  // cave-in: while a fight is on, rocks drop near the knights (and anywhere in the room)
  const cave = L.rooms.find(m => m.caveIn && m.active && !m.cleared);
  if (cave && (L.caveT = (L.caveT ?? 1.2) - dt) <= 0) {
    L.caveT = rand(0.7, 1.2);
    const k = knights.filter(o => !o.dead)[randi(0, Math.max(0, knights.filter(o => !o.dead).length - 1))], near = k && Math.random() < 0.6;
    const x = near ? k.x + rand(-30, 30) : rand(cave.px0 + 16, cave.px1 - 16), y = near ? k.y + rand(-20, 20) : rand(cave.py0 + 16, cave.py1 - 10);
    if (free(x, y, 6, false)) L.falls.push({ x: clamp(x, cave.px0 + 10, cave.px1 - 10), y: clamp(y, cave.py0 + 12, cave.py1 - 6), t: 0, fall: 1.0 });
  }
  if (!cave) L.caveT = 1.2;
  for (const f of L.falls) {
    f.t += dt;
    if (f.t >= f.fall && !f.done) {
      f.done = true; sfx.slam(); shake(2.5); dust(f.x, f.y, 10, '#8c7f78');
      for (const k of knights) if (!k.dead && Math.hypot(k.x - f.x, (k.y - f.y) / 0.6) < 16) ctxRun(k, () => k.hurt(Math.round(16 * G.dmgMul), f.x, f.y - 4, { heavy: true }));
      for (const e of G.enemies) if (!e.dead && Math.hypot(e.x - f.x, (e.y - f.y) / 0.6) < 16 + e.r) e.hurt(30, e.x - f.x, e.y - f.y, 140, true, 0.5);
    }
  }
  L.falls = L.falls.filter(f => f.t < f.fall + 0.4);
}

// Knights wading in deep water (it slows you): they sink in a little (player.js draws that from k.wade, 0 to 1), kick up
// a splash going in and a small one every step. Every browser does this for all the knights it sees, so nothing is sent.
const waterCol = () => G.level?.theme?.deep || { rim: '#4f86a8', foam: '#9fd0ea' };
function splash(x, y, n, up) { // drops flying out of the water, and a ripple
  const c = waterCol();
  for (let i = 0; i < n; i++) { const a = rand(0, TAU), s = rand(12, 34); G.particles.push({ x: x + Math.cos(a) * 5, y: y + Math.sin(a) * 2, z: 1, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.4, vz: rand(up * 0.5, up), grav: 230, life: 0.45, max: 0.45, color: i % 3 ? c.foam : c.rim, size: 1, _s: 1 }); }
  if (G.wakes.length < 40) G.wakes.push({ x, y, t: 0, r: n > 6 ? 15 : 10 });
}
G.wakes = []; G.waterCol = waterCol;
function wading(dt) {
  for (const w of G.wakes) w.t += dt; G.wakes = G.wakes.filter(w => w.t < 0.8);
  for (const k of G.knights?.length ? G.knights : [G.player]) {
    const inIt = !k.dead && !!G.deepAt(k.x, k.y), was = k.inWater, d = k.wadeX === undefined ? 0 : Math.hypot(k.x - k.wadeX, k.y - k.wadeY); k.wadeX = k.x; k.wadeY = k.y; k.inWater = inIt;
    k.wade = clamp((k.wade || 0) + (inIt ? dt : -dt) * 9, 0, 1);
    if (d > 60) { k.wadeD = 0; continue; } // (teleported, or a new floor)
    if (inIt && !was) { splash(k.x, k.y - 1, 10, 75); k.wadeD = 0; if (k === G.me) splashStep(1); }
    else if (!inIt && was) splash(k.x, k.y - 1, 4, 45);
    else if (inIt) {
      k.wadeD = (k.wadeD || 0) + d; if (k.wadeD > 13) { k.wadeD = 0; splash(k.x, k.y - 1, 4, 50); }
      else if (d < 0.05 && (k.wadeI = (k.wadeI || 0) + dt) > 1.3) { k.wadeI = 0; splash(k.x, k.y - 1, 0, 0); } // (standing still: a slow ripple)
    }
  }
}
export function drawWakes(ctx) { // rings of dots spreading on the water, only where there is water
  const c = waterCol();
  for (const w of G.wakes) {
    const k = w.t / 0.8, r = 5 + (w.r - 5) * (1 - (1 - k) ** 2), n = Math.ceil(r * 5); ctx.fillStyle = k < 0.4 ? c.foam : c.rim; ctx.globalAlpha = 0.6 * (1 - k);
    let px, py; for (let i = 0; i < n; i++) { const X = Math.round(w.x + Math.cos(i / n * TAU) * r), Y = Math.round(w.y + Math.sin(i / n * TAU) * r * 0.45); if ((X !== px || Y !== py) && G.deepAt(X, Y)) ctx.fillRect(X, Y, 1, 1); px = X; py = Y; }
  }
  ctx.globalAlpha = 1;
}

// Splashing through puddles and drips: just around you.
export function splashes(dt) {
  const L = G.level, p = G.player;
  if (!L) return;
  wading(dt);
  if (p.moving && L.wet[Math.floor(p.y / TILE) * L.cols + Math.floor(p.x / TILE)] && Math.random() < 0.3)
    G.particles.push({ x: p.x + rand(-4, 4), y: p.y, z: 0, vx: rand(-20, 20), vy: rand(-8, 8), vz: rand(20, 45), grav: 200, life: 0.3, max: 0.3, color: Math.random() < 0.5 ? '#4f86a8' : '#9fd0ea', size: 1, _s: 1 });
  if (Math.random() < dt * 1.5 && L.puddles.length) { // drips
    const pd = L.puddles[Math.floor(Math.random() * L.puddles.length)];
    if (Math.abs(pd.x - p.x) < W && Math.abs(pd.y - p.y) < H) G.rings.push({ x: pd.x + rand(-pd.rx / 2, pd.rx / 2), y: pd.y + rand(-pd.ry / 2, pd.ry / 2), color: '#4f86a8', r0: 1, r1: 6, t: 0, life: 0.6, _s: 1 });
  }
}

// The Workshop portal: only the host picks the dungeon (picking readies them too); after that everyone else can ready up.
const isHostKnight = k => (k.kid ?? 0) === 0;
function portalLabel(t, k) {
  if (G.held?.()) return 'WAITING'; // (somebody is reading: story.js)
  if (t.to === 'dungeon') {
    if (isHostKnight(k)) return k.ready ? 'CHANGE DUNGEON' : 'PICK A DUNGEON';
    if (!t.dest) return 'WAITING FOR THE HOST';
  }
  return k.ready ? 'NOT READY' : party().length > 1 ? 'READY' : 'ENTER';
}
// What knight k would use with F right now (the closest thing in reach), or null.
export function computeInteract(k) {
  const L = G.level;
  if (!L || !k || k.dead) return null;
  const kz = zoneAt(k.x, k.y), km = kz && !kz.hall ? kz : null;
  let best = 1e9, out = null;
  const offer = (t, d, range, label) => { if (label && d < range && d < best) { best = d; out = { t, label }; } };
  for (const t of L.things) {
    if (k === G.me && G.lessonOk && !G.lessonOk(t)) continue; // (a new player: one thing at a time)
    const d = dist(t.x, t.y, k.x, k.y), sp = SPECIAL[t.kind];
    if (t.kind === 'chest' && !t.opened) offer(t, d, 24, 'OPEN');
    else if (t.kind === 'fountain' && !t.used && !(t.usedBy || []).includes(k.kid ?? 0)) offer(t, d, 32, 'DRINK');
    else if (t.kind === 'moonstone') offer(t, d, 30, 'THE MOONSTONE');
    else if (t.kind === 'shrine') offer(t, d, 28, 'CUSTOMIZE');
    else if (t.kind === 'moonpool') offer(t, d, 38, poolLabel());
    else if (t.kind === 'portal' && (t.t || 0) > 0.6 && G.fadeDir === 0 && !L.rooms.some(m => m.locked)) offer(t, d, 36, portalLabel(t, k));
    else if (sp && sp.use && t.room === km) offer(t, d, sp.range || 24, sp.label(t));
  }
  return out;
}
// Knight k uses thing t (host only; joined players' F presses arrive through net.js).
export function useThing(t, k) {
  if (G.held?.() && (t.kind === 'portal' ? !(t.to === 'dungeon' && isHostKnight(k) && t.dest && !k.ready) : G.depth && t.kind !== 'chest' && t.kind !== 'fountain')) return; // (nothing moves on while somebody is reading; a dungeon you just picked is kept)
  ctxRun(k, () => {
    if (t.kind === 'chest') openChest(t);
    else if (t.kind === 'fountain') {
      (t.usedBy = t.usedBy || []).push(k.kid ?? 0); t.used = t.usedBy.length >= party().length; // (one drink for each knight)
      k.heal(k.maxHp); sfx.heal(); sfx.bubble();
      const had = k.corr || 0; G.cleanse?.(k, 0.4 * (1 + (treeStats().cleanse || 0))); // and it washes away some corruption (never all)
      ring(t.x, t.y - 8, '#7fd6f0', 4, 40, 0.5); spark(k.x, k.y, 10, '#7dff9a', 20, 100);
      addText(k.x, k.y - 30, had > (k.corr || 0) ? 'HEALED AND CLEANSED' : 'FULLY HEALED', '#7dff9a', true);
    } else if (t.kind === 'portal') { // ready up: you stop moving until everyone is ready (or you un-ready)
      if (t.to === 'dungeon' && !t.dest) return; // (the host hasn't picked yet)
      if (t.to === 'dungeon' && isHostKnight(k) && k.ready) { t.dest = null; for (const o of party()) o.ready = false; G.readyPortal = null; sfx.chime(); return; } // changing dungeon: everyone readies again
      k.ready = !k.ready; k.action = null; k.blocking = false; G.readyPortal = t; sfx.chime();
      if (k.ready) { ring(k.x, k.y, '#b77bff', 3, 24, 0.4); const x = k.x + (t.x - k.x) * 0.3; if (free(x, k.y, k.r)) k.x = x; }
    } else if (SPECIAL[t.kind]) SPECIAL[t.kind].use(t);
  }, { diff: true });
}

// Everyone who fell comes back (half health) when the room they were in is cleared.
function openNear(x, y) { // the closest open spot
  for (let R = 8; R < 160; R += 6) for (let i = 0; i < 16; i++) { const a = Math.PI / 2 + i / 16 * TAU, X = x + Math.cos(a) * R, Y = y + Math.sin(a) * R; if (free(X, Y, 7)) return { x: X, y: Y }; }
  return { x, y };
}
export function reviveAll(m, cx = m.dcx * TILE + 8, cy = m.dcy * TILE + 16) {
  const pal = m && (m.big || m.cave) && party().find(k => !k.dead && inside(k, m)); if (pal) { cx = pal.x; cy = pal.y; } // (a long way to walk otherwise)
  party().forEach((k, i) => {
    if (!k.dead) return;
    let x = cx + (i - 1.5) * 16, y = cy; if (!free(x, y, 6)) { x = cx; if (!free(x, y, 6)) ({ x, y } = m ? spotIn(m) : openNear(x, y)); }
    Object.assign(k, { dead: false, x, y, hp: Math.max(1, Math.round(k.maxHp * 0.5)), iframes: 1.5, action: null, state: 'idle' });
    ring(x, y, '#7dff9a', 3, 30, 0.5); spark(x, y, 10, '#7dff9a', 16, 100); sfx.heal();
    if (!G.level.hub) addText(x, y - 30, (k.name || '').toUpperCase() + ' IS BACK', '#7dff9a', true);
    if (k !== G.me && k.kid != null) { k.tpN = (k.tpN || 0) + 1; sendTo(k.kid, ['respawn', x, y, k.hp, k.tpN]); }
  });
}

function roomCleared(m) {
  m.cleared = true; m.active = false; lock(m, false); G.onRoomClear?.(m);
  G.projectiles = G.projectiles.filter(b => b.owner !== 'enemy');
  sfx.clear();
  reviveAll(m);
  const pal = (m.big || m.cave) && party().find(k => !k.dead && inside(k, m)), { x: cx, y: cy } = pal ? openNear(pal.x, pal.y - 20) : { x: m.dcx * TILE + 8, y: m.dcy * TILE + 8 }; // (big rooms: the loot lands by you)
  if (m.type === 'boss' && G.depth >= FLOORS) { // the final boss: the run is won
    banner(dungeon().cleared, 'gold');
    G.level.things.push({ kind: 'portal', x: cx, y: cy - 24, to: 'home', room: m, t: 0 });
    G.level.things.push({ kind: 'chest', x: cx - 24, y: cy + 26, opened: false, t: 0, item: true, room: m, boost: 2 });
    G.level.things.push({ kind: 'chest', x: cx + 24, y: cy + 26, opened: false, t: 0, item: true, room: m, boost: 2 });
    ring(cx, cy - 24, '#b77bff', 4, 40, 0.5);
    const r = G.run || { start: G.t, kills: 0, items: 0 }, secs = Math.round(G.t - r.start);
    const html = `Time: ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}<br>Monsters slain: ${r.kills}<br>Gear found: ${r.items}<br>Bosses: ${r.order.map(k => ENEMY_DEFS[k].title.replace('THE ', '')).join(', ')}, ${ENEMY_DEFS[bosses().final].title.replace('THE ', '')}`;
    broadcast(['win', html]);
    G.onWin?.(html);
  } else if (m.type === 'boss') {
    banner('FLOOR CLEARED', 'gold');
    G.level.things.push({ kind: 'portal', x: cx, y: cy - 24, to: 'next', room: m, t: 0 });
    G.level.things.push({ kind: 'chest', x: cx, y: cy + 26, opened: false, t: 0, item: true, room: m, boost: 1 });
    ring(cx, cy - 24, '#b77bff', 4, 40, 0.5);
  } else if (m.onClear) { const f = m.onClear; m.onClear = null; f(); }
  else {
    banner('ROOM CLEARED', 'gold');
    const n = randi(1, 3) + (m.big ? m.nx * m.ny / 2 : 0); // loot drops in the middle of the room
    for (let i = 0; i < n; i++) spawnDrop(matKey(BASE_MATS[randi(0, BASE_MATS.length - 1)], rollQuality(-0.5)), cx, cy);
    if (Math.random() < 0.3) spawnDrop('heal', cx, cy);
    for (let i = randi(1, 3) * party().length; i > 0; i--) spawnDrop('gold', cx, cy);
    if (Math.random() < 0.25) spawnDrop(SHARD, cx, cy); // sometimes: a Moonstone Shard
  }
}

function openChest(c) {
  if (c.mimic) { wakeMimic(c); return; }
  c.opened = true; c.t = 0;
  sfx.chest();
  spark(c.x, c.y, 8, '#ffe066', 24, 130, 0.7);
  ring(c.x, c.y, '#fff3b0', 4, 36, 0.4);
  if (c.dev) { devChestLoot(); addText(c.x, c.y - 24, '+ MATERIALS', '#7fd6f0', true); return; }
  const more = 1 + (treeStats().chestMore || 0); // Treasure Sense
  for (let i = 0; i < Math.round((4 + Math.round(G.tier)) * more); i++) spawnDrop(matKey(BASE_MATS[randi(0, BASE_MATS.length - 1)], rollQuality(0.5 + (c.boost || 0))), c.x, c.y - 2);
  if (!c.dev) for (let i = 0; i < Math.round((4 + Math.round(G.tier * 2)) * more); i++) spawnDrop('gold', c.x, c.y - 2);
  if (Math.random() < 0.5 + (c.boost || 0) * 0.25 + (treeStats().chestShard || 0)) spawnDrop(SHARD, c.x, c.y - 2);
  if (c.item) { // a piece of gear (rarer the deeper you are; boss chests are better)
    const type = rollGear({ kinds: ['weapon', 'armor', 'rune', 'accessory'], boost: c.boost || 0 });
    const it = addItem(type); if (foundTier(type) > 1) it.tier = foundTier(type); if (G.run) G.run.items++;
    banner('FOUND: ' + baseName(type).toUpperCase(), 'gold');
    addText(c.x, c.y - 30, 'NEW GEAR! (I)', '#ffe066', true);
  }
}

// ---------------- drawing
export function drawGlyph(ctx, g) {
  if (g.t < 0) return;
  const k = Math.min(1, g.t / 0.9), R = g.big ? 30 : 12;
  if (fxLoop(ctx, 'sigil', '#5fd3ee', g.x, g.y, { s: (4 + R * k) / 30, sy: 0.55, a: 0.4 + 0.6 * k, fps: 16 })) { fxLoop(ctx, 'motes', '#7fe8ff', g.x, g.y - 6, { s: g.big ? 1.1 : 0.6, a: k, fps: 16 }); if (k > 0.6) fxLoop(ctx, 'aura', '#5fd3ee', g.x, g.y + 2, { s: g.big ? 0.8 : 0.4, a: (k - 0.6) * 2 }); return; }
  ctx.globalAlpha = 0.4 + 0.5 * k;
  ctx.strokeStyle = '#7fe8ff'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(g.x, g.y, 4 + R * k, (4 + R * k) * 0.55, 0, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#d6f7ff';
  for (let i = 0; i < 4; i++) {
    const a = g.t * 4 + i * (TAU / 4), rr = R - 6 * k;
    ctx.fillRect(Math.round(g.x + Math.cos(a) * rr), Math.round(g.y + Math.sin(a) * rr * 0.55), 1, 1);
  }
  ctx.globalAlpha = 1;
}

// Wall torches and the locked-door bars are drawn right after the floor.
export function drawWalls(ctx, cam) {
  const L = G.level; if (!L) return;
  for (const t of L.torches) if (onScreen(t.x, t.y, cam, 20)) drawTorch(ctx, t);
  const sw = L.secretWall;
  if (sw && !sw.broken && onScreen(sw.tx * TILE, sw.ty * TILE, cam, 80)) drawSecretWall(ctx, sw, L.theme);
  for (const m of L.rooms) if (m.locked || m.held) for (const d of m.doors) {
    if (!onScreen(d.tx * TILE, d.ty * TILE, cam, 60)) continue;
    const X = d.tx * TILE, Y = d.ty * TILE, glow = 0.35 + 0.15 * Math.sin(G.t * 6);
    const grown = { hollows: 'crystals', gloam: 'thornspikes' }[L.theme?.tex];
    if (grown && FA.items && item(grown)) { // the Hollows' doors are shut by crystal, the Gloamwood's by thorns
      const n = d.w > 1 ? d.w * 2 : d.h * 2; for (let i = 0; i < n; i++) { const sh = i % 2; itemOn(ctx, i % 3 === 2 && grown === 'crystals' ? 'crystalsP' : grown, X + (d.w > 1 ? (i + 0.5) * 8 : 8 + (sh ? 3 : -3)), Y + (d.w > 1 ? 12 + sh * 4 : (i + 1) * 8), { flip: sh === 1 }); }
      ctx.fillStyle = grown === 'crystals' ? `rgba(127,232,255,${glow * 0.25})` : `rgba(143,236,160,${glow * 0.18})`; ctx.fillRect(X, Y, d.w * TILE, d.h * TILE); continue;
    }
    if (FA.items) { // an iron gate: round bars with a shine, spiked feet, two riveted bands
      const bar = (bx, y0, y1) => { ctx.fillStyle = OUT; ctx.fillRect(bx - 1, y0 - 1, 5, y1 - y0 + 2); ctx.fillRect(bx, y1 + 1, 3, 2); ctx.fillStyle = '#2e2c3a'; ctx.fillRect(bx, y0, 3, y1 - y0); ctx.fillStyle = '#57546a'; ctx.fillRect(bx, y0, 2, y1 - y0); ctx.fillStyle = '#8f8ca6'; ctx.fillRect(bx, y0, 1, y1 - y0 - 3); ctx.fillStyle = '#5c3a2c'; ctx.fillRect(bx + 1, y1 - 5, 1, 4); };
      if (d.w > 1) { const W = d.w * TILE; for (let bx = X + 3; bx < X + W - 2; bx += 7) bar(bx, Y - 13, Y + 12);
        for (const y of [Y - 9, Y + 4]) { ctx.fillStyle = OUT; ctx.fillRect(X, y - 1, W, 5); ctx.fillStyle = '#3d3a4c'; ctx.fillRect(X, y, W, 3); ctx.fillStyle = '#6f6c84'; ctx.fillRect(X, y, W, 1); ctx.fillStyle = '#a9a6bd'; for (let bx = X + 4; bx < X + W; bx += 7) ctx.fillRect(bx, y + 1, 1, 1); }
      } else for (let by = Y + 6; by <= Y + d.h * TILE + 2; by += 8) bar(X + 6, by - 20, by - 1);
      ctx.fillStyle = `rgba(127,232,255,${glow * 0.2})`; ctx.fillRect(X, Y, d.w * TILE, d.h * TILE); continue;
    }
    ctx.fillStyle = `rgba(127,232,255,${glow * 0.35})`; ctx.fillRect(X, Y, d.w * TILE, d.h * TILE);
    if (d.w > 1) { // bars across a north/south doorway
      for (let bx = X + 2; bx < X + d.w * TILE - 1; bx += 6) { ctx.fillStyle = OUT; ctx.fillRect(bx - 1, Y - 12, 4, 26); ctx.fillStyle = '#8a83a0'; ctx.fillRect(bx, Y - 11, 2, 24); ctx.fillStyle = '#c4bfd6'; ctx.fillRect(bx, Y - 11, 1, 24); }
      ctx.fillStyle = OUT; ctx.fillRect(X, Y - 6, d.w * TILE, 4); ctx.fillStyle = '#6b6480'; ctx.fillRect(X, Y - 5, d.w * TILE, 2);
    } else { // bars across an east/west doorway
      for (let by = Y + 4; by < Y + d.h * TILE; by += 7) { ctx.fillStyle = OUT; ctx.fillRect(X + 5, by - 18, 5, 20); ctx.fillStyle = '#8a83a0'; ctx.fillRect(X + 6, by - 17, 3, 18); ctx.fillStyle = '#c4bfd6'; ctx.fillRect(X + 6, by - 17, 1, 18); }
    }
  }
}
// The cracked wall hiding the secret room: the hallway behind it is covered with wall top, the doorway with a
// cracked brick face (2 tiles tall like every wall face), with rubble at its foot.
function drawSecretWall(ctx, sw, th) {
  const X = sw.tx * TILE, w = 3 * TILE, yTop = sw.hall ? sw.hall.y0 * TILE : (sw.ty - 4) * TILE, yFace = (sw.ty - 1) * TILE;
  const tex = textured(th.tex);
  ctx.fillStyle = th.cap; ctx.fillRect(X, yTop, w, yFace - yTop);
  if (tex && th.tex !== 'gloam') for (let Y = yTop; Y < yFace; Y += TILE) for (let i = 0; i < 3; i++) stamp(ctx, th.tex + 'W', X + i * TILE, Y, 0.8);
  ctx.fillStyle = th.mortar; ctx.fillRect(X, yFace, w, 2 * TILE);
  if (tex) for (let i = 0; i < 6; i++) stampFace(ctx, th.tex, X + (i % 3) * TILE, yFace + (i > 2 ? TILE : 0), i > 2);
  else for (let row = 0; row < 4; row++) {
    const by = yFace + row * 8, off = ((sw.ty * 2 + row) % 2) * 8;
    for (let bx = X - off; bx < X + w; bx += 16) {
      const a = Math.max(X, bx), b = Math.min(X + w, bx + 15);
      if (b <= a) continue;
      ctx.fillStyle = th.brick[(a + row) % th.brick.length]; ctx.fillRect(a, by, b - a, 7);
      ctx.fillStyle = th.brickHi; ctx.fillRect(a, by, b - a, 1);
    }
  }
  ctx.fillStyle = '#100d18'; ctx.fillRect(X, yFace + 2 * TILE - 1, w, 1);
  // the crack: a jagged dark line from the top to the floor, with a faint glow
  const pts = [[24, 0], [22, 5], [26, 9], [21, 14], [25, 19], [20, 24], [24, 28], [22, 31]];
  const glow = 0.25 + 0.15 * Math.sin(G.t * 2);
  ctx.fillStyle = `rgba(255,224,102,${glow})`;
  for (const [cx, cy] of pts) ctx.fillRect(X + cx - 1, yFace + cy - 1, 3, 3);
  ctx.fillStyle = '#0b0910';
  if (treeStats().secretSight || G.petHas?.('sight')) { // Secret Sight: the crack burns bright, with a beacon above it
    const p = 0.5 + 0.5 * Math.sin(G.t * 5);
    ctx.fillStyle = `rgba(255,224,102,${0.35 + 0.35 * p})`; for (const [cx, cy] of pts) ctx.fillRect(X + cx - 2, yFace + cy - 2, 5, 5);
    ctx.fillStyle = `rgba(255,240,170,${0.5 + 0.5 * p})`; ctx.fillRect(X + 22, yFace - 12 - Math.round(p * 3), 3, 6); ctx.fillRect(X + 22, yFace - 4 - Math.round(p * 3), 3, 2);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    for (let k = 0; k <= 4; k++) ctx.fillRect(Math.round(X + ax + (bx - ax) * k / 4), Math.round(yFace + ay + (by - ay) * k / 4), 1, 1);
  }
  ctx.fillRect(X + 26, yFace + 9, 5, 1); ctx.fillRect(X + 15, yFace + 19, 6, 1); ctx.fillRect(X + 30, yFace + 10, 1, 3);
  // rubble at the foot of the wall
  for (const [rx, rw] of [[12, 3], [19, 2], [28, 4], [35, 2]]) { ctx.fillStyle = OUT; ctx.fillRect(X + rx - 1, yFace + 2 * TILE, rw + 2, 3); ctx.fillStyle = '#5e5872'; ctx.fillRect(X + rx, yFace + 2 * TILE, rw, 2); }
}
// Spike traps sit on the floor under everyone.
export function drawTraps(ctx, cam) {
  const L = G.level; if (!L) return;
  drawHollowsGround(ctx, (x, y, pad) => onScreen(x, y, cam, pad));
  // deep water shimmer
  for (const p of L.deep || []) if (onScreen(p.x, p.y, cam, 60)) {
    ctx.globalAlpha = 0.35; ctx.fillStyle = '#4f86a8';
    for (let i = 0; i < 5; i++) { const a = G.t * 0.7 + i * 1.3, x = p.x + Math.cos(a + i) * p.rx * 0.6, y = p.y + Math.sin(a * 1.3) * p.ry * 0.5; ctx.fillRect(Math.round(x), Math.round(y), 4, 1); }
    ctx.globalAlpha = 1;
  }
  // dart statues: a stone block with a skull face; its eyes glow and a red line shows where the dart will fly
  for (const s of L.shooters || []) {
    const X = s.tx * TILE, Y = s.ty * TILE;
    if (!onScreen(X, Y, cam, 20)) continue;
    if (s.state === 'aim') {
      let ex = s.x; while (tileAt(Math.floor((ex + s.dir * 8) / TILE), s.ty) === T.FLOOR && Math.abs(ex - s.x) < 600) ex += s.dir * 8;
      const k = ((G.t + s.ph) % 3.2 - 2.3) / 0.9;
      if (!warnTrail(ctx, [[s.x, s.y], [ex, s.y]], k)) {
      ctx.globalAlpha = 0.25 + k * 0.5; ctx.fillStyle = k > 0.75 ? '#ff2a1a' : '#ff6a4a';
      ctx.fillRect(Math.min(s.x, ex), s.y, Math.abs(ex - s.x), 1); ctx.globalAlpha = 1; }
    }
    if (itemOn(ctx, 'dartstatue', X + 8, Y + 15, { flip: s.dir < 0 })) { if (s.state === 'aim') { ctx.globalAlpha = Math.floor(G.t * 16) % 2 ? 1 : 0.6; ctx.fillStyle = '#ff5a3a'; ctx.fillRect(X + 5, Y - 4, 2, 2); ctx.fillRect(X + 9, Y - 4, 2, 2); ctx.globalAlpha = 1; } continue; }
    ctx.fillStyle = OUT; ctx.fillRect(X, Y - 8, 16, 24);
    ctx.fillStyle = '#4f4c60'; ctx.fillRect(X + 1, Y - 7, 14, 22); ctx.fillStyle = '#6b6680'; ctx.fillRect(X + 1, Y - 7, 14, 2);
    ctx.fillStyle = '#c4bfd6'; ctx.fillRect(X + 4, Y - 3, 8, 7); ctx.fillRect(X + 5, Y + 4, 6, 2);
    const eye = s.state === 'aim' ? (Math.floor(G.t * 16) % 2 ? '#ff4d3d' : '#ffd34a') : '#1b1626';
    ctx.fillStyle = eye; ctx.fillRect(X + 5, Y - 1, 2, 2); ctx.fillRect(X + 9, Y - 1, 2, 2);
    ctx.fillStyle = '#121119'; ctx.fillRect(s.dir > 0 ? X + 14 : X, Y + 7, 2, 2); // the dart hole
  }
  for (const d of L.darts || []) { // darts
    const x = Math.round(d.x), y = Math.round(d.y) - 1, s = Math.sign(d.vx);
    if (itemAt(ctx, 'dart', x, y, { flip: s < 0 })) continue;
    ctx.fillStyle = OUT; ctx.fillRect(x - 5, y - 1, 11, 3);
    ctx.fillStyle = '#c4bfd6'; ctx.fillRect(x - 4, y, 7, 1); ctx.fillStyle = '#ffffff'; ctx.fillRect(x + s * 3, y, 2, 1);
    ctx.fillStyle = '#ff6a4a'; ctx.fillRect(x - s * 5, y - 1, 2, 1); ctx.fillRect(x - s * 5, y + 1, 2, 1);
  }
  for (const f of L.falls || []) { // cave-in: red circle, then a rock drops into it
    const k = Math.min(1, f.t / f.fall);
    if (FA.on && FA.items) { if (f.done) fxOnce(ctx, 'debris', '#8a7a60', (f.t - f.fall) / 0.4, f.x, f.y - 5, { s: 0.9 }); else { warnCircle(ctx, f.x, f.y, 16, 10, k); if (k > 0.45) itemAt(ctx, 'boulder2', f.x, f.y - (1 - k) * 260 - 7, { rot: f.t * 6 }); } continue; }
    if (!f.done) {
      ctx.globalAlpha = 0.18 + k * 0.3; ctx.fillStyle = '#ff3a2a'; ctx.beginPath(); ctx.ellipse(f.x, f.y, 16 * k, 10 * k, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.8; ctx.strokeStyle = k > 0.8 ? '#ff2a1a' : '#ff6a4a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(f.x, f.y, 16, 10, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
      if (k > 0.55) { const h = (1 - k) * 260, x = Math.round(f.x), y = Math.round(f.y - h - 5); ctx.fillStyle = OUT; ctx.fillRect(x - 5, y - 4, 11, 9); ctx.fillStyle = '#7a6448'; ctx.fillRect(x - 4, y - 3, 9, 7); ctx.fillStyle = '#a8865c'; ctx.fillRect(x - 3, y - 3, 4, 2); }
    } else { ctx.globalAlpha = Math.max(0, 1 - (f.t - f.fall) / 0.4); ctx.fillStyle = '#5a4632'; ctx.fillRect(Math.round(f.x) - 6, Math.round(f.y) - 2, 12, 4); ctx.fillStyle = '#7a6448'; ctx.fillRect(Math.round(f.x) - 4, Math.round(f.y) - 4, 8, 3); ctx.globalAlpha = 1; }
  }
  for (const t of L.traps) {
    const X = t.tx * TILE, Y = t.ty * TILE;
    if (!onScreen(X, Y, cam, 20)) continue;
    if (t.kind === 'vent' && itemAt(ctx, t.state === 'up' || (t.state === 'warn' && Math.floor(G.t * 12) % 2) ? 'gratehot' : 'grate', X + 8, Y + 8)) {
      if (t.state === 'warn') fxLoop(ctx, 'smoke', '#6a6070', X + 8, Y, { s: 0.5, a: 0.7 });
      if (t.state === 'up') fireGroup(ctx, [[X + 4, Y + 11, 16, 1], [X + 12, Y + 11, 18, 2], [X + 8, Y + 11, 28, 4 + (t.tx % 3) * 4], [X + 5, Y + 14, 13, 4], [X + 11, Y + 14, 12, 5]], '#ff7a2a', 16);
      continue;
    }
    if (t.kind !== 'vent' && itemOn(ctx, t.state === 'up' ? 'trap2' : t.state === 'warn' ? 'trap1' : 'trap0', X + 8, Y + 14)) continue;
    if (t.kind === 'vent') { // flame vent: an iron grate that glows, then roars
      ctx.fillStyle = '#1b1a24'; ctx.fillRect(X + 2, Y + 2, 12, 12);
      const hot = t.state === 'warn' ? (Math.floor(G.t * 12) % 2 ? '#ff8a3d' : '#a3301d') : t.state === 'up' ? '#ffd34a' : '#2e2a38';
      ctx.fillStyle = hot; for (let i = 0; i < 3; i++) ctx.fillRect(X + 4, Y + 4 + i * 3, 8, 2);
      ctx.fillStyle = '#4f4c60'; ctx.fillRect(X + 2, Y + 2, 12, 1); ctx.fillRect(X + 2, Y + 13, 12, 1); ctx.fillRect(X + 2, Y + 2, 1, 12); ctx.fillRect(X + 13, Y + 2, 1, 12);
      if (t.state === 'up') { // the fire column
        const fl = Math.sin(G.t * 40 + X) * 2;
        ctx.globalAlpha = 0.85; ctx.fillStyle = '#ff4d2a'; ctx.fillRect(X + 3, Y - 18 + fl, 10, 28);
        ctx.fillStyle = '#ff8a3d'; ctx.fillRect(X + 4, Y - 14 + fl, 8, 24); ctx.fillStyle = '#ffd34a'; ctx.fillRect(X + 6, Y - 8 + fl, 4, 18);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(X + 7, Y, 2, 8); ctx.globalAlpha = 1;
      }
      continue;
    }
    ctx.fillStyle = '#1b1a24'; ctx.fillRect(X + 1, Y + 1, 14, 14);
    ctx.fillStyle = '#3a3848'; ctx.fillRect(X + 2, Y + 2, 12, 12);
    ctx.fillStyle = '#4f4c60'; ctx.fillRect(X + 2, Y + 2, 12, 1);
    const h = t.state === 'up' ? 8 : t.state === 'warn' ? 2 : 0;
    for (const [sx, sy] of [[4, 5], [10, 5], [7, 9], [4, 13], [10, 13]]) {
      ctx.fillStyle = '#121119'; ctx.fillRect(X + sx - 1, Y + sy - 1, 3, 2);
      if (h) {
        ctx.fillStyle = OUT; ctx.fillRect(X + sx - 1, Y + sy - h - 1, 3, h + 1);
        ctx.fillStyle = '#c4bfd6'; ctx.fillRect(X + sx, Y + sy - h, 1, h);
        if (t.state === 'up') { ctx.fillStyle = '#ffffff'; ctx.fillRect(X + sx, Y + sy - h, 1, 1); }
      }
    }
  }
}
const onScreen = (x, y, cam, pad) => x > cam.x - pad && x < cam.x + W + pad && y > cam.y - pad && y < cam.y + H + pad + 30;

// Tall things (pillars, tombs, statues, candles, chests, forge, fountain, portal), depth sorted with everything else.
export function thingsToDraw(cam) {
  const L = G.level, out = [];
  if (!L) return out;
  for (const t of L.things) if (onScreen(t.x, t.y, cam, 40)) out.push({ y: t.under ? t.y - 70 : t.y, draw: c => drawThing(c, t) }); // (under: lies on the ground)
  hollowsThingsToDraw(out, (x, y, pad) => onScreen(x, y, cam, pad));
  forestThings(out, cam, W, H);
  L.theme?.kit?.air?.(out, cam);
  return out;
}
function drawThing(ctx, t) {
  const x = Math.round(t.x), y = Math.round(t.y);
  if (paintThing(ctx, t)) return; // (painted: decor.js)
  const own = G.level?.theme?.kit?.things[t.kind]; if (own) { own(ctx, t, x, y); return; } // (this dungeon's version of it)
  switch (t.kind) {
    case 'pillar': {
      ctx.fillStyle = OUT; ctx.fillRect(x - 8, y - 36, 16, 37);
      ctx.fillStyle = '#5e5872'; ctx.fillRect(x - 7, y - 35, 14, 5); ctx.fillStyle = '#8a83a0'; ctx.fillRect(x - 7, y - 35, 14, 1);   // capital
      ctx.fillStyle = '#4a4560'; ctx.fillRect(x - 5, y - 30, 10, 26);                                                                // shaft
      ctx.fillStyle = '#6b6480'; ctx.fillRect(x - 5, y - 30, 2, 26); ctx.fillStyle = '#332e44'; ctx.fillRect(x + 3, y - 30, 2, 26);
      ctx.fillStyle = '#3d3852'; ctx.fillRect(x - 1, y - 28, 1, 22);
      ctx.fillStyle = '#5e5872'; ctx.fillRect(x - 7, y - 4, 14, 4); ctx.fillStyle = '#7a7393'; ctx.fillRect(x - 7, y - 4, 14, 1);     // base
      ctx.fillStyle = '#3b5a33'; ctx.fillRect(x - 6, y - 6, 3, 2); ctx.fillRect(x + 2, y - 8 - Math.floor(t.seed * 4), 2, 4);         // moss
      ctx.fillStyle = '#4f7a3a'; ctx.fillRect(x - 5, y - 7, 1, 1);
      break;
    }
    case 'bigpillar': {
      ctx.fillStyle = OUT; ctx.fillRect(x - 16, y - 46, 32, 47);
      ctx.fillStyle = '#5e5872'; ctx.fillRect(x - 15, y - 45, 30, 7); ctx.fillStyle = '#8a83a0'; ctx.fillRect(x - 15, y - 45, 30, 1);
      ctx.fillStyle = '#4a4560'; ctx.fillRect(x - 12, y - 38, 24, 32);
      for (let i = 0; i < 4; i++) { ctx.fillStyle = i % 2 ? '#3d3852' : '#57516e'; ctx.fillRect(x - 10 + i * 6, y - 38, 2, 32); }
      ctx.fillStyle = '#6b6480'; ctx.fillRect(x - 12, y - 38, 2, 32); ctx.fillStyle = '#2c283b'; ctx.fillRect(x + 10, y - 38, 2, 32);
      ctx.fillStyle = '#5e5872'; ctx.fillRect(x - 15, y - 6, 30, 6); ctx.fillStyle = '#7a7393'; ctx.fillRect(x - 15, y - 6, 30, 1);
      ctx.fillStyle = '#3b5a33'; ctx.fillRect(x - 14, y - 9, 5, 3); ctx.fillRect(x + 6, y - 8, 6, 2); ctx.fillRect(x - 3, y - 20 - Math.floor(t.seed * 8), 2, 6);
      ctx.fillStyle = '#4f7a3a'; ctx.fillRect(x - 13, y - 10, 2, 1); ctx.fillRect(x + 8, y - 9, 2, 1);
      break;
    }
    case 'tomb': {
      ctx.fillStyle = OUT; ctx.fillRect(x - 15, y - 15, 30, 16);
      ctx.fillStyle = '#4f4769'; ctx.fillRect(x - 14, y - 9, 28, 9);                                     // side
      ctx.fillStyle = '#3a3350'; ctx.fillRect(x - 14, y - 2, 28, 2);
      ctx.fillStyle = '#6b6488'; ctx.fillRect(x - 14, y - 14, 28, 5);                                    // lid
      ctx.fillStyle = '#857ea3'; ctx.fillRect(x - 14, y - 14, 28, 1);
      ctx.fillStyle = '#3a3350'; ctx.fillRect(x - 1, y - 14, 2, 5); ctx.fillRect(x - 4, y - 12, 8, 1);   // carved cross
      ctx.fillStyle = '#3b5a33'; ctx.fillRect(x - 14, y - 3, 4, 2); ctx.fillRect(x + 9, y - 4, 5, 2);
      if (t.seed < 0.4) { ctx.fillStyle = '#2a2638'; ctx.fillRect(x + 3, y - 8, 1, 5); ctx.fillRect(x + 4, y - 5, 2, 1); } // crack
      break;
    }
    case 'statue': { // hooded watcher with glowing eyes
      ctx.fillStyle = OUT; ctx.fillRect(x - 8, y - 6, 16, 7); ctx.fillRect(x - 6, y - 30, 12, 25);
      ctx.fillStyle = '#5e5872'; ctx.fillRect(x - 7, y - 5, 14, 5); ctx.fillStyle = '#7a7393'; ctx.fillRect(x - 7, y - 5, 14, 1);
      ctx.fillStyle = '#4a4560'; ctx.fillRect(x - 5, y - 29, 10, 23);
      ctx.fillStyle = '#6b6480'; ctx.fillRect(x - 5, y - 29, 3, 23); ctx.fillRect(x - 3, y - 29, 6, 2);
      ctx.fillStyle = '#1b1626'; ctx.fillRect(x - 3, y - 25, 6, 4);
      ctx.fillStyle = '#7fe8ff'; ctx.fillRect(x - 2, y - 24, 1, 1); ctx.fillRect(x + 1, y - 24, 1, 1);
      ctx.fillStyle = '#3b5a33'; ctx.fillRect(x - 5, y - 8, 3, 2);
      break;
    }
    case 'candle': {
      for (const [dx, h] of [[-3, 5], [1, 7], [4, 4]]) {
        ctx.fillStyle = OUT; ctx.fillRect(x + dx - 1, y - h - 1, 3, h + 1);
        ctx.fillStyle = '#e6dfc8'; ctx.fillRect(x + dx, y - h, 1, h);
        const f = Math.floor(G.t * 9 + dx + t.seed * 9) % 3;
        ctx.fillStyle = '#ff9a3a'; ctx.fillRect(x + dx, y - h - 3 - (f === 1 ? 1 : 0), 1, 2);
        ctx.fillStyle = '#ffe9a0'; ctx.fillRect(x + dx, y - h - 2, 1, 1);
      }
      ctx.fillStyle = '#d8cfb0'; ctx.fillRect(x - 4, y, 9, 1); // wax puddle
      break;
    }
    case 'chest': drawChest(ctx, t); break;
    case 'forge': drawForge(ctx, t); break;
    case 'shrine': { // a stone plinth with a floating crystal in your color
      const c = CRYSTALS[G.crystal] || CRYSTALS.frost, bob = Math.round(Math.sin(G.t * 2.2) * 2);
      const ped = pic('pedestal'); if (ped) ctx.drawImage(ped, 0, 0, 24, 28, x - 10, y - 21, 20, 23);
      else {
      ctx.fillStyle = OUT; ctx.fillRect(x - 9, y - 16, 18, 17);
      ctx.fillStyle = '#5e5872'; ctx.fillRect(x - 8, y - 15, 16, 4); ctx.fillStyle = '#8a83a0'; ctx.fillRect(x - 8, y - 15, 16, 1);
      ctx.fillStyle = '#4a4560'; ctx.fillRect(x - 6, y - 11, 12, 8); ctx.fillStyle = '#6b6480'; ctx.fillRect(x - 6, y - 11, 2, 8);
      ctx.fillStyle = '#5e5872'; ctx.fillRect(x - 8, y - 3, 16, 3); ctx.fillStyle = '#7a7393'; ctx.fillRect(x - 8, y - 3, 16, 1);
      }
      // little mirror on the front
      ctx.fillStyle = c.dark; ctx.fillRect(x - 2, y - 10, 4, 5); ctx.fillStyle = c.light; ctx.fillRect(x - 1, y - 9, 1, 2);
      // glow and crystal
      softGlow(ctx, x, y - (ped ? 34 : 30) + bob, 14, c.glow, 0.26 + 0.1 * Math.sin(G.t * 3));
      const cy = y - (ped ? 34 : 30) + bob;
      if (FA.items && item('crystals')) itemAt(ctx, 'crystals', x, cy, { dye: c.mid, dyeA: 0.55 }); else {
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.moveTo(x, cy - 9); ctx.lineTo(x + 6, cy); ctx.lineTo(x, cy + 9); ctx.lineTo(x - 6, cy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.mid; ctx.beginPath(); ctx.moveTo(x, cy - 7); ctx.lineTo(x + 4, cy); ctx.lineTo(x, cy + 7); ctx.lineTo(x - 4, cy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.light; ctx.beginPath(); ctx.moveTo(x, cy - 7); ctx.lineTo(x - 4, cy); ctx.lineTo(x, cy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1, cy - 4, 1, 2); }
      if (Math.random() < 0.08) G.particles.push({ x: x + rand(-6, 6), y, z: rand(16, 36), vx: 0, vy: 0, vz: 10, grav: 0, life: 0.8, max: 0.8, color: c.light, size: 1, _s: 1 });
      break;
    }
    case 'fountain': {
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(x, y - 6, 24, 12, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#5e5872'; ctx.beginPath(); ctx.ellipse(x, y - 6, 23, 11, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#7a7393'; ctx.beginPath(); ctx.ellipse(x, y - 8, 23, 10, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = t.used ? '#1f3b52' : '#2b7aa8'; ctx.beginPath(); ctx.ellipse(x, y - 8, 19, 7, 0, 0, TAU); ctx.fill();
      if (!t.used) { ctx.fillStyle = '#7fd6f0'; for (let i = 0; i < 4; i++) ctx.fillRect(Math.round(x - 12 + ((G.t * 8 + i * 7) % 24)), y - 9 + (i % 2) * 2, 3, 1); }
      // moon statue in the middle
      ctx.fillStyle = OUT; ctx.fillRect(x - 3, y - 30, 7, 22);
      ctx.fillStyle = '#8a83a0'; ctx.fillRect(x - 2, y - 29, 5, 20);
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(x + 0.5, y - 34, 7, 0, TAU); ctx.fill();
      ctx.fillStyle = t.used ? '#8a83a0' : '#d6f7ff'; ctx.beginPath(); ctx.arc(x + 0.5, y - 34, 6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#5e5872'; ctx.beginPath(); ctx.arc(x + 3, y - 36, 5, 0, TAU); ctx.fill(); // crescent
      if (!t.used && Math.random() < 0.3) G.particles.push({ x: x + rand(-14, 14), y: y - 8, z: 2, vx: 0, vy: 0, vz: rand(10, 25), grav: -5, life: 0.7, max: 0.7, color: '#bff4ff', size: 1 });
      break;
    }
    case 'portal': {
      const k = Math.min(1, (t.t || 0) / 0.6), idle = t.to === 'dungeon' && !t.dest, dg = idle ? NO_DUNGEON : t.dest ? DUNGEONS[t.dest] : dungeon();
      if (FA.on && FA.items && item('portalstone')) { // a ring of moon-marked stone; the way opens inside it
        if (t.to === 'dungeon' && t.dest) pixelText(ctx, dg.name, x, y - 80, dg.color);
        itemRise(ctx, 'portalstone', x, y + 2, k); const op = t.to === 'dungeon' ? G.portalOpen?.() ?? 1 : 1; if (k < 1 || !op) return; // (dark until the Moon opens it: story.js)
        ctx.save(); ctx.beginPath(); ctx.ellipse(x, y - 34, 15.5 * op, 24 * op, 0, 0, TAU); ctx.clip(); fxLoop(ctx, 'portal', { dark: dg.ring[0], mid: dg.ring[1], light: dg.ring[2] }, x, y - 34, { s: 0.5, fps: 12 }); ctx.restore();
          if (Math.random() < 0.25) G.particles.push({ x: x + rand(-12, 12), y: y + 2, z: rand(6, 50), vx: 0, vy: 0, vz: 8, grav: 0, life: 0.6, max: 0.6, color: dg.ring[2], size: 1 });
        break;
      }
      if (t.to === 'dungeon' && t.dest) pixelText(ctx, dg.name, x, y - 54, dg.color);
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = dg.ring[i]; ctx.lineWidth = 3 - i;
        ctx.beginPath(); ctx.ellipse(x, y - 14, (12 - i * 3) * k, (18 - i * 4) * k, 0, 0, TAU); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(20,6,40,0.8)'; ctx.beginPath(); ctx.ellipse(x, y - 14, 9 * k, 14 * k, 0, 0, TAU); ctx.fill();
      for (let i = 0; i < 6; i++) { const a = G.t * 3 + i * TAU / 6; ctx.fillStyle = i % 2 ? '#b77bff' : '#7fe8ff'; ctx.fillRect(Math.round(x + Math.cos(a) * 8 * k), Math.round(y - 14 + Math.sin(a) * 12 * k), 1, 2); }
      if (Math.random() < 0.4) G.particles.push({ x: x + rand(-10, 10), y, z: rand(0, 26), vx: 0, vy: 0, vz: 8, grav: 0, life: 0.6, max: 0.6, color: '#d6b4ff', size: 1 });
      break;
    }
    default: if (SPECIAL[t.kind]) SPECIAL[t.kind].draw(ctx, t);
  }
}

const NO_DUNGEON = { ring: ['#2c2c74', '#8e92f2', '#f2f4ff'], color: '#857d97', name: '' }; // (the Workshop portal before the host picks: plain moonlight)
// Light sources in the level (for main.js lighting).
export function levelLights(cam, flick) {
  const L = G.level, out = [];
  if (!L) return out;
  const th = L.theme || {};
  for (const t of L.torches) if (onScreen(t.x, t.y, cam, 120)) out.push([t.x, t.y, 110 + (th.kit ? 0 : flick), 0.9, th.torch || '#ff8a3d', 0.2]);
  for (const t of L.things) {
    if (!onScreen(t.x, t.y, cam, 100)) continue;
    if (t.kind === 'candle') out.push([t.x, t.y - 8, 56 + (th.kit ? 0 : flick), 0.75, th.candle || '#ffb35c', 0.18]);
    else if (th.kit?.pillarGlow && (t.kind === 'pillar' || t.kind === 'bigpillar')) out.push([t.x, t.y - 20, t.kind === 'pillar' ? 50 : 80, 0.6, th.kit.pillarGlow, 0.15]);
    else if (t.kind === 'statue') out.push([t.x, t.y - 24, 26, 0.5, '#7fe8ff', 0.2]);
    else if (t.kind === 'fountain') out.push([t.x, t.y - 12, t.used ? 40 : 80, 0.8, '#7fd6f0', t.used ? 0.1 : 0.3]);
    else if (t.kind === 'portal') { const op = t.to === 'dungeon' ? G.portalOpen?.() ?? 1 : 1; out.push([t.x, t.y - 14, 34 + 36 * op, 0.5 + 0.4 * op, '#b77bff', 0.35 * op]); }
    else if (t.kind === 'forge') out.push([t.x - 6, t.y - 8, 70 + flick, 0.9, '#ff8a3d', 0.3]);
    else if (t.kind === 'chest' && !t.opened) out.push([t.x, t.y - 5, 40, 0.8, t.dev ? '#7fd6f0' : '#ffe066', 0.2]);
    else if (SPECIAL[t.kind]?.light) { const l = SPECIAL[t.kind].light(t); if (l) out.push(l); }
  }
  forestLights(out, (x, y) => onScreen(x, y, cam, 100));
  th.kit?.lights?.(L, out, (x, y) => onScreen(x, y, cam, 100));
  for (const m of L.rooms) if (m.locked || m.held) for (const d of m.doors) out.push([(d.tx + d.w / 2) * TILE, (d.ty + d.h / 2) * TILE, 40, 0.6, '#7fe8ff', 0.2]);
  return out;
}

// Big rooms: when only a few monsters are left, a little red arrow at the edge of the screen points to each one you can't see.
export function drawStragglers(ctx) {
  const L = G.level, m = G.zone; if (!L || !m?.big || !m.active) return;
  const left = G.enemies.filter(e => !e.dead && !e.prop && e.kind !== 'shadow'); if (!left.length || left.length > 3) return;
  for (const e of left) {
    const x = e.x - G.cam.x, y = e.y - 8 - G.cam.y; if (x > -6 && x < W + 6 && y > -6 && y < H + 6) continue;
    const a = Math.atan2(y - H / 2, x - W / 2), k = Math.min((W / 2 - 12) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - 12) / Math.abs(Math.sin(a) || 1e-6)), X = W / 2 + Math.cos(a) * k, Y = Math.min(H / 2 + Math.sin(a) * k, H - 62); // (above the health bar and the map)
    ctx.save(); ctx.translate(Math.round(X), Math.round(Y)); ctx.rotate(a); ctx.globalAlpha = 0.65 + 0.3 * Math.sin(G.t * 6);
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-6, -7); ctx.lineTo(-6, 7); ctx.fill();
    ctx.fillStyle = '#ff4d5e'; ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(-4, -4); ctx.lineTo(-4, 4); ctx.fill(); ctx.restore();
  }
}
// Minimap in the bottom-right corner.
export function drawMinimap(ctx) {
  const L = G.level; if (!L || L.hub) return;
  const cw = 11, ch = 8, gap = 4, x0 = W - (GW * (cw + gap)) - 6, y0 = H - (GH * (ch + gap)) - 6;
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = 'rgba(11,9,16,0.7)'; ctx.fillRect(x0 - 4, y0 - 4, GW * (cw + gap) + 4, GH * (ch + gap) + 4);
  { const X = x0 - 6, Y = y0 - 6, w = GW * (cw + gap) + 8, h = GH * (ch + gap) + 8; // a carved stone edge round the map
    for (const [col, a, b, c, d] of [[OUT, X, Y, w, 3], [OUT, X, Y + h - 3, w, 3], [OUT, X, Y, 3, h], [OUT, X + w - 3, Y, 3, h], ['#8a83a0', X + 1, Y + 1, w - 2, 1], ['#5e5872', X + 1, Y + 1, 1, h - 2], ['#3a3450', X + 1, Y + h - 2, w - 2, 1], ['#3a3450', X + w - 2, Y + 2, 1, h - 3]]) { ctx.fillStyle = col; ctx.fillRect(a, b, c, d); }
    for (const [a, b] of [[X, Y], [X + w - 5, Y], [X, Y + h - 5], [X + w - 5, Y + h - 5]]) { ctx.fillStyle = OUT; ctx.fillRect(a, b, 5, 5); ctx.fillStyle = '#8a83a0'; ctx.fillRect(a + 1, b + 1, 3, 3); ctx.fillStyle = '#7fe8ff'; ctx.fillRect(a + 2, b + 2, 1, 1); } }
  const cell = (gx, gy) => [x0 + gx * (cw + gap), y0 + gy * (ch + gap)];
  for (const h of L.halls) if (h.a.seen && h.b.seen) {
    const [ax, ay] = cell(...h.pa), [bx, by] = cell(...h.pb);
    ctx.fillStyle = '#5d5671';
    if (ay === by) ctx.fillRect(Math.min(ax, bx) + cw, ay + ch / 2 - 1, gap, 2); else ctx.fillRect(ax + cw / 2 - 1, Math.min(ay, by) + ch, 2, gap);
  }
  const here = G.zone && !G.zone.hall ? G.zone : null;
  for (const m of L.rooms) {
    if (!m.seen) continue;
    const [x, y] = cell(m.gx0, m.gy0), cw = 11 + (m.nx - 1) * 15, ch = 8 + (m.ny - 1) * 12; // (big rooms cover several cells)
    ctx.fillStyle = m === here ? '#ffffff' : m.visited ? '#8a83a0' : '#2e2945';
    ctx.fillRect(x, y, cw, ch);
    ctx.fillStyle = m === here ? '#b9b2ff' : m.visited ? '#5e5872' : '#1f1b30'; ctx.fillRect(x, y + ch - 2, cw, 1); if (m.visited && m !== here) { ctx.fillStyle = '#b3acc6'; ctx.fillRect(x, y, cw, 1); }
    ctx.fillStyle = OUT; ctx.fillRect(x, y + ch - 1, cw, 1);
    const icon = MAP_ICON[m.type];
    if (icon) { ctx.fillStyle = OUT; ctx.fillRect(x + cw / 2 - 2, y + ch / 2 - 2, 4, 4); ctx.fillStyle = icon; ctx.fillRect(x + cw / 2 - 1, y + ch / 2 - 1, 2, 2); }
    if (m.active && !m.cleared && Math.floor(G.t * 4) % 2) { ctx.strokeStyle = '#ff4d5e'; ctx.lineWidth = 1; ctx.strokeRect(x - 0.5, y - 0.5, cw + 1, ch + 1); }
  }
  ctx.globalAlpha = 1;
}

// The forge: a stone furnace with a glowing mouth, and an anvil.
export function drawForge(ctx, f) {
  const x = Math.round(f.x), y = Math.round(f.y), fl = Math.floor(G.t * 8) % 3;
  ctx.fillStyle = OUT; ctx.fillRect(x - 15, y - 25, 18, 26);
  ctx.fillStyle = '#5e5872'; ctx.fillRect(x - 14, y - 24, 16, 24);
  ctx.fillStyle = '#8f89a3'; ctx.fillRect(x - 14, y - 24, 16, 2);
  for (let by = y - 20; by < y; by += 4) { ctx.fillStyle = '#4a4558'; ctx.fillRect(x - 14, by, 16, 1); ctx.fillRect(x - 10 + ((by / 4) % 2) * 4, by - 3, 1, 3); }
  ctx.fillStyle = OUT; ctx.fillRect(x - 11, y - 13, 10, 10);
  ctx.fillStyle = '#a3301d'; ctx.fillRect(x - 10, y - 12, 8, 8);
  ctx.fillStyle = '#f07a2a'; ctx.fillRect(x - 9, y - 10 + (fl === 1 ? 1 : 0), 6, 6);
  ctx.fillStyle = '#ffd98a'; ctx.fillRect(x - 8 + fl, y - 7, 3, 3);
  ctx.fillStyle = OUT; ctx.fillRect(x - 12, y - 31, 6, 7);
  ctx.fillStyle = '#4a4558'; ctx.fillRect(x - 11, y - 30, 4, 6);
  if (Math.random() < 0.08) G.particles.push({ x: x - 9, y: y - 2, z: 30, vx: 0, vy: 0, vz: 18, grav: -5, life: 0.8, max: 0.8, color: '#6b6480', size: 2 });
  ctx.fillStyle = OUT; ctx.fillRect(x + 4, y - 10, 15, 5); ctx.fillRect(x + 8, y - 6, 7, 7);
  ctx.fillStyle = '#7d859c'; ctx.fillRect(x + 5, y - 9, 13, 3); ctx.fillRect(x + 9, y - 6, 5, 6);
  ctx.fillStyle = '#b8bfd2'; ctx.fillRect(x + 5, y - 9, 13, 1);
}

export function drawChest(ctx, c) {
  const pop = c.t < 0.2 ? Math.round((1 - c.t / 0.2) * -6) : 0;
  const img = (c.boost && !c.dev && item(c.opened ? 'grandchestOpen' : 'grandchest')) || (c.opened ? S.chestOpen : S.chest); // (the ones bosses leave are grand)
  ctx.drawImage(img, Math.round(c.x - img.width / 2), Math.round(c.y - img.height + pop));
  if (c.dev) { // label the developer chest
    ctx.fillStyle = '#7fd6f0'; ctx.fillRect(Math.round(c.x) - 6, Math.round(c.y) - img.height - 7, 13, 5);
    ctx.fillStyle = '#13101b'; ctx.fillRect(Math.round(c.x) - 5, Math.round(c.y) - img.height - 6, 11, 3);
    ctx.fillStyle = '#7fd6f0'; for (let i = 0; i < 3; i++) ctx.fillRect(Math.round(c.x) - 4 + i * 4, Math.round(c.y) - img.height - 5, 2, 1);
  }
  if (!c.opened && Math.floor(G.t * 4) % 3 === 0) {
    ctx.fillStyle = '#fff3b0';
    ctx.fillRect(Math.round(c.x + rand(-6, 6)), Math.round(c.y - rand(4, 12)), 1, 1);
  }
}

export function drawTorch(ctx, t) {
  if (G.level?.theme?.kit) { if (!paintSconce(ctx, t, G.level.theme.torch === '#ffd980')) G.level.theme.kit.sconce(ctx, t); return; }
  ctx.fillStyle = '#2a2233'; ctx.fillRect(t.x - 2, t.y, 5, 2); ctx.fillRect(t.x - 1, t.y + 2, 3, 5);
  flameAt(ctx, t.x + 0.5, t.y, 9, '#ff7a2a', t.x % 11, 10);
}

// ---------------- a little picture of a dungeon, for the dungeon menu's cards
// Builds a tiny pretend room and runs it through the real painter, props and torches, then adds a few of the
// dungeon's monsters and some torchlight. Made once per dungeon.
const PREVIEW = {
  crypt: { mons: [['skeleton', 70, 92], ['slime', 128, 104], ['ghost', 160, 80]], things: [['pillar', 2, 4], ['pillar', 11, 4], ['tomb', 6, 6], ['candle', 4, 7], ['candle', 10, 7]], pools: [[150, 118, 22, 8]] },
  hollows: { mons: [['glimspider', 66, 100], ['sentinel', 120, 96], ['wisp', 168, 78]], things: [['bigpillar', 1, 4], ['pillar', 11, 5], ['statue', 7, 4], ['candle', 4, 7], ['candle', 10, 7]], pools: [[96, 122, 30, 9]] },
  gloam: { mons: [['stagknight', 118, 100], ['gloomcap', 66, 104], ['nightowl', 170, 84]], things: [['bigpillar', 1, 4], ['pillar', 11, 5], ['statue', 7, 4], ['candle', 4, 7], ['candle', 10, 7]], pools: [[96, 124, 30, 8]] },
};
const previews = {};
export function dungeonPreview(key) {
  if (previews[key]) return previews[key];
  const P = PREVIEW[key] || PREVIEW.crypt, cols = 14, rows = 9;
  const L = { cols, rows, tiles: new Uint8Array(cols * rows), wet: new Uint8Array(cols * rows), deepT: new Uint8Array(cols * rows), deep: [], halls: [], puddles: [], carpets: [], hx: [], things: [], traps: [], shooters: [], theme: THEMES[key] || THEME_CRYPT,
    rooms: [{ tx0: 0, ty0: 3, tx1: cols - 1, ty1: rows - 1, px0: 0, py0: 48, px1: cols * TILE, py1: rows * TILE, pw: cols * TILE, ph: rows * TILE - 48, dcx: 7, dcy: 6, doors: [], moss: 0.3 }] };
  for (let y = 3; y < rows; y++) for (let x = 0; x < cols; x++) L.tiles[y * cols + x] = T.FLOOR;
  for (const [px, py, rx, ry] of P.pools) L.puddles.push({ x: px, y: py, rx, ry });
  const saved = G.level, c = document.createElement('canvas'); c.width = 192; c.height = 120;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  G.level = L;
  try {
    x.drawImage(paintLevel(L, mulberry32(key === 'crypt' ? 5 : 11)), -16, -8);
    x.translate(-16, -8);
    for (const tx of [3, 7, 11]) drawTorch(x, { x: tx * TILE + 8, y: 3 * TILE - 22 });
    const draw = [];
    for (const [kind, tx, ty] of P.things) draw.push({ y: (ty + 1) * TILE, f: () => drawThing(x, kind === 'tomb' ? { kind, x: (tx + 1) * TILE, y: (ty + 1) * TILE - 1, seed: 0.4 } : kind === 'bigpillar' ? { kind, x: (tx + 1) * TILE, y: (ty + 2) * TILE - 1, seed: 0.3 } : kind === 'candle' ? { kind, x: tx * TILE + 8, y: ty * TILE + 10, seed: 0.5 } : { kind, x: tx * TILE + 8, y: (ty + 1) * TILE - 1, seed: 0.6 }) });
    for (const [name, mx, my] of P.mons) { const im = S[name]; if (im) draw.push({ y: my, f: () => {
      x.globalAlpha = 0.35; x.fillStyle = '#000'; x.beginPath(); x.ellipse(mx, my, im.width * 0.4, 3, 0, 0, TAU); x.fill(); x.globalAlpha = 1;
      const fly = ['wisp', 'ghost', 'nightowl'].includes(name) ? 10 : 0; x.drawImage(im, Math.round(mx - im.width / 2), Math.round(my - im.height + (im.foot || 0) - fly));
    } }); }
    draw.sort((a, b) => a.y - b.y).forEach(d => d.f());
    x.setTransform(1, 0, 0, 1, 0, 0);
    // torchlight: darkness with warm (or crystal) pools of light
    const glow = L.theme.torch || '#ffb347', dark = document.createElement('canvas'); dark.width = 192; dark.height = 120;
    const d = dark.getContext('2d'); d.fillStyle = 'rgba(6,5,12,0.4)'; d.fillRect(0, 0, 192, 120); d.globalCompositeOperation = 'destination-out';
    for (const [lx, ly, lr] of [[40, 34, 70], [104, 34, 70], [168, 34, 70], [96, 96, 80]]) { const g = d.createRadialGradient(lx, ly, 0, lx, ly, lr); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = g; d.fillRect(0, 0, 192, 120); }
    x.drawImage(dark, 0, 0);
    x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.18;
    for (const lx of [40, 104, 168]) { const g = x.createRadialGradient(lx, 30, 0, lx, 30, 50); g.addColorStop(0, glow); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 192, 120); }
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  } finally { G.level = saved; }
  if (!textured('crypt') || P.mons.some(([n]) => !S[n]?.px)) return c; // (still loading: make it again next time)
  return (previews[key] = c);
}

// ---------------- monsters stay in their room
// Every monster remembers the room it appeared in. While that room's doors are shut, a monster that ends up outside it
// (a leap, a charge, digging, a teleport, a big knockback...) is put straight back inside, at the nearest open spot.
// (Host only: friends just see where the host puts them.)
export function containEnemies() {
  const L = G.level; if (!L || L.hub) return;
  for (const e of G.enemies) {
    if (e.dead || e.prop) continue;
    if (e.homeRoom == null) { const z = zoneAt(e.x, e.y); if (z && !z.hall) e.homeRoom = z.id; else continue; }
    const m = L.rooms[e.homeRoom];
    if (!m || !m.locked) continue;
    if (m.cave && !free(e.x, e.y, 2, true)) { const s = openNear(e.x, e.y); e.x = s.x; e.y = s.y; e.ivx = e.ivy = 0; } // (inside the rock)
    const r = Math.min(e.r, 10), x0 = m.px0 + r + 2, x1 = m.px1 - r - 2, y0 = m.py0 + 6, y1 = m.py1 - 4;
    if (e.leapTo) { e.leapTo.x = clamp(e.leapTo.x, x0, x1); e.leapTo.y = clamp(e.leapTo.y, y0, y1); } // (leaps always land inside)
    if (e.x >= x0 && e.x <= x1 && e.y >= y0 && e.y <= y1) continue;
    let x = clamp(e.x, x0, x1), y = clamp(e.y, y0, y1);
    if (!free(x, y, r, e.fly)) { // (blocked right there: step toward the middle of the room until it's open)
      const cx = m.dcx * TILE + 8, cy = m.dcy * TILE + 8;
      for (let i = 1; i <= 24 && !free(x, y, r, e.fly); i++) { x += (cx - x) * 0.15; y += (cy - y) * 0.15; }
    }
    e.x = x; e.y = y; e.ivx = e.ivy = 0;
  }
}
