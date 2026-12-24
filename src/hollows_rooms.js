// ===================== THE GEODE HOLLOWS: its room layouts and its traps =====================
// The Hollows has its own combat rooms (room.js picks from these instead of the crypt's when you're in the Hollows)
// and its own traps. Every trap hurts monsters too, so you can lure them in.
//
//   Plain rooms:  crystal_grove, geode_ring, stalagmite_rows, glow_lake, miners_camp, twin_geodes
//                 round_cavern, crossroads, split_cave, crystal_forest
//   Big rooms (2 to 4 cells of the floor's grid):  great_geode, stone_islands, the_core, crystal_canyon, geode_vaults, sunken_shaft
//     with traps:  collapsed_mine, glass_lake, mine_depot, prism_spire, hanging_garden
//   Trap rooms (also echo_ring, cart_crossing, crumbling_steps):
//     resonance_hall    resonance crystals: they hum and glow (a red circle fills), then pulse out a shockwave
//     prism_gallery     prism lenses on the side walls: a dashed line, then a beam of light across the room
//     dripping_cavern   stalactites (dark spots on the floor): walk under one and it shakes loose, then drops
//     brittle_hall      patches of brittle crystal floor: they crack when you step on them, then shatter
//     mine_rails        mine carts on rails: the rails flash red and rumble, then a cart comes barreling through
//     volatile_geodes   unstable geodes (like powder kegs): hit one and it bursts in a shower of crystal
//
// The traps live in G.level.hx (plain data). The host runs them (updateHollowsHazards); friends get each one's
// state in the snapshot (packHx / unpackHx) and draw the same thing. Templates build the same way on every
// browser (same seed), so only the changing part is sent.
import { G, clamp, dist, rand, TAU, shake } from './state.js';
import { OUT } from './sprites.js';
import { spark, ring, dust } from './fx.js';
import { sfx } from './sfx.js';
import { ctxRun } from './net.js';
import { GEM, prism } from './hollows_look.js';
import { FA, fxAt, fxLoop, fxBeam, hatchFill, itemAt, itemOn, warnCircle, warnTrail } from './fx_art.js';
import { T, tileAt } from './world.js';

const TILE = 16;
// Other dungeons' traps plug in here (gloam_rooms.js): kind -> { rest: how it waits (else 'idle'), update(h, dt, room, on, knights, prev),
// enter(h, st, prev): the sounds and sparks for friends, ground(ctx, h), things(out, h) }
export const KINDS = {};
export const RI = (r, a, b) => a + Math.floor(r() * (b - a + 1));

// ---------------- placing traps (used by the templates; `a` is room.js's furnish api)
function node(a, m, x, y, ph) { if (!a.free(x, y)) return; a.block(x, y); a.hz({ k: 'node', tx: x, ty: y, x: x * TILE + 8, y: (y + 1) * TILE - 1, ph, st: 'idle', t: 0 }); }
function lens(a, m, y, side, ph) {
  const x = side < 0 ? m.tx0 : m.tx1;
  if (!a.free(x, y)) return; a.block(x, y);
  a.hz({ k: 'lens', tx: x, ty: y, x: x * TILE + 8 - side * 8, y: y * TILE + 8, dir: -side, ph, st: 'idle', t: 0 });
}
function drip(a, m, x, y) { if (!a.free(x, y)) return; a.reserve(x, y); a.hz({ k: 'drip', x: x * TILE + 8, y: y * TILE + 9, st: 'ready', t: 0 }); }
function brittle(a, m, x, y) { if (!a.free(x, y)) return; a.reserve(x, y); a.hz({ k: 'brittle', tx: x, ty: y, x: x * TILE + 8, y: y * TILE + 8, st: 'solid', t: 0 }); }
function rail(a, m, y, dir, ph) {
  for (let x = m.tx0; x <= m.tx1; x++) a.reserve(x, y); // nothing gets placed on the tracks
  a.hz({ k: 'rail', ty: y, x0: m.px0, x1: m.px1, y: y * TILE + 9, dir, ph, st: 'idle', t: 0, cx: dir > 0 ? m.px0 : m.px1 });
}
export const corners = m => [[m.tx0 + 1, m.ty0 + 1], [m.tx1 - 1, m.ty0 + 1], [m.tx0 + 1, m.ty1 - 1], [m.tx1 - 1, m.ty1 - 1]];

// ---------------- cave shapes
const mx = m => m.px0 + m.pw / 2, my = m => m.py0 + m.ph / 2;
const wobble = r => { const p = r() * TAU, q = r() * TAU, s = r() * TAU; return a => 1 + 0.05 * Math.sin(a * 3 + p) + 0.04 * Math.sin(a * 5 + q) + 0.025 * Math.sin(a * 9 + s); }; // an uneven outline
export const wavy = (r, k) => { const p = r() * TAU, q = r() * TAU; return t => k * (Math.sin(t * 0.55 + p) + Math.sin(t * 1.3 + q) * 0.6); };
export const oval = (m, r, pow = 2) => { const w = wobble(r), rx = m.w / 2, ry = m.h / 2; return (x, y) => { const dx = (x + 0.5 - m.tx0 - rx) / rx, dy = (y + 0.5 - m.ty0 - ry) / ry; return (Math.abs(dx) ** pow + Math.abs(dy) ** pow) ** (1 / pow) < 0.95 * w(Math.atan2(dy, dx)); }; }; // (pow: higher = squarer)
export const onRing = (m, f, k) => [Math.round(m.tx0 + m.w / 2 - 0.5 + Math.cos(f * TAU) * m.w / 2 * k), Math.round(m.ty0 + m.h / 2 - 0.5 + Math.sin(f * TAU) * m.h / 2 * k)]; // a spot f of the way round, k of the way out

function scatter(a, m, r, n) { // little clumps all over: crystals with a sprout or two, now and then an urn
  for (; n > 0; n--) {
    const x = RI(r, m.tx0 + 2, m.tx1 - 2), y = RI(r, m.ty0 + 2, m.ty1 - 2), q = r();
    if (q < 0.15) { a.urn(x, y); continue; }
    a.pillar(x, y); if (q > 0.45) a.pillar(x + (q > 0.7 ? 1 : -1), y + (q > 0.6 ? 1 : 0)); if (q > 0.35) a.candle(x + (q > 0.7 ? -1 : 1), y + 1);
  }
}

export const HOLLOWS_TEMPLATES = {
  // ---- plain rooms
  crystal_grove: { type: 'combat', dg: 'hollows', size: [17, 23, 11, 13], build(m, a, r) { // clumps of crystal clusters, glowing sprouts and pools
    for (let i = 0; i < 5; i++) {
      const cx = RI(r, m.tx0 + 3, m.tx1 - 3), cy = RI(r, m.ty0 + 2, m.ty1 - 2);
      for (let k = RI(r, 1, 3); k > 0; k--) a.pillar(cx + RI(r, -1, 1), cy + RI(r, -1, 0));
      if (r() < 0.6) a.candle(cx + (r() < 0.5 ? -2 : 2), cy + 1);
    }
    for (let i = 0; i < 2; i++) a.puddle(m.px0 + 30 + r() * (m.pw - 60), m.py0 + 24 + r() * (m.ph - 48), 18 + r() * 12, 8 + r() * 5);
  } },
  geode_ring: { type: 'combat', dg: 'hollows', size: [17, 21, 11, 13], build(m, a, r) { // a ring of crystals around a crystal obelisk
    const rx = m.w / 2 - 3.5, ry = m.h / 2 - 2.5;
    for (let i = 0; i < 16; i++) { const an = i / 16 * TAU; if (r() < 0.8) a.pillar(Math.round(m.tx0 + m.w / 2 - 0.5 + Math.cos(an) * rx), Math.round(m.ty0 + m.h / 2 - 0.5 + Math.sin(an) * ry)); }
    a.statue(m.dcx, m.dcy - 1);
    for (const [x, y] of corners(m)) if (r() < 0.7) a.candle(x, y);
  } },
  stalagmite_rows: { type: 'combat', dg: 'hollows', size: [19, 23, 11, 13], build(m, a, r) { // slanted rows of stalagmites with gaps: lanes to fight in
    for (let x0 = m.tx0 + 3; x0 <= m.tx1 - 5; x0 += 5) {
      const gap = RI(r, 1, 3);
      for (let i = 0; i < 5; i++) if (i !== gap) a.pillar(x0 + Math.floor(i / 2), m.ty0 + 2 + i * 2);
    }
    for (let i = 0; i < 3; i++) a.urn(RI(r, m.tx0, m.tx1), r() < 0.5 ? m.ty0 : m.ty1);
  } },
  glow_lake: { type: 'combat', dg: 'hollows', size: [19, 23, 11, 13], build(m, a, r) { // a glowing pool in the middle, crystals on its shore
    a.puddle(m.px0 + m.pw / 2, m.py0 + m.ph / 2 + 6, m.pw * 0.26, m.ph * 0.24);
    for (let i = 0; i < 10; i++) { const an = i / 10 * TAU; a.candle(Math.round(m.dcx + Math.cos(an) * (m.w * 0.3)), Math.round(m.dcy + Math.sin(an) * (m.h * 0.3))); }
    a.bigPillar(m.tx0 + 2, m.ty0 + 2); a.bigPillar(m.tx1 - 3, m.ty1 - 3);
  } },
  miners_camp: { type: 'combat', dg: 'hollows', size: [17, 21, 11, 13], build(m, a, r) { // an old mining camp: ore crates, supports, lanterns
    for (let i = 0; i < 3; i++) { const x = RI(r, m.tx0 + 1, m.tx1 - 1), y = r() < 0.5 ? m.ty0 + 1 : m.ty1 - 1; for (let k = 0; k < 3; k++) a.crate(x + k - 1, y); }
    a.bigPillar(m.dcx - 5, m.dcy - 1); a.bigPillar(m.dcx + 4, m.dcy - 1);
    a.tomb(m.dcx - 1, m.ty0 + 3);
    for (const [x, y] of corners(m)) a.candle(x, y);
  } },
  twin_geodes: { type: 'combat', dg: 'hollows', size: [17, 21, 11, 13], build(m, a, r) { // two big split geodes with crystals around them
    for (const [x, y] of [[m.tx0 + Math.round(m.w * 0.28), m.dcy - 3], [m.tx1 - Math.round(m.w * 0.28), m.dcy + 2]]) {
      a.tomb(x - 1, y);
      for (const [dx, dy] of [[-2, 1], [2, -1], [0, 2]]) if (r() < 0.75) a.pillar(x + dx, y + dy);
      a.candle(x + 2, y + 1);
    }
  } },

  // ---- trap rooms
  resonance_hall: { type: 'combat', traps: true, dg: 'hollows', size: [19, 23, 11, 13], build(m, a, r) {
    let i = 0;
    for (let x = m.tx0 + 4; x <= m.tx1 - 4; x += 5) for (const y of [m.dcy - 3, m.dcy + 2]) node(a, m, x + (y > m.dcy ? 2 : 0), y, (i++ % 2) * 1.8);
    for (const [x, y] of corners(m)) a.candle(x, y);
  } },
  prism_gallery: { type: 'combat', traps: true, dg: 'hollows', size: [17, 21, 11, 13], build(m, a, r) {
    let i = 0;
    for (let y = m.ty0 + 1; y <= m.ty1 - 1; y += 2) if (Math.abs(y - m.dcy) > 2) { lens(a, m, y, i % 2 ? 1 : -1, i * 0.6); i++; }
    a.bigPillar(m.dcx - 4, m.dcy - 1); a.bigPillar(m.dcx + 3, m.dcy - 1);
  } },
  dripping_cavern: { type: 'combat', traps: true, dg: 'hollows', size: [17, 23, 11, 13], build(m, a, r) {
    for (let i = 0; i < 26; i++) drip(a, m, RI(r, m.tx0 + 1, m.tx1 - 1), RI(r, m.ty0 + 1, m.ty1 - 1));
    for (let i = 0; i < 3; i++) a.pillar(RI(r, m.tx0 + 2, m.tx1 - 2), RI(r, m.ty0 + 2, m.ty1 - 2));
  } },
  brittle_hall: { type: 'combat', traps: true, dg: 'hollows', size: [19, 23, 11, 13], build(m, a, r) {
    for (let p = 0; p < 5; p++) {
      const x0 = RI(r, m.tx0 + 1, m.tx1 - 4), y0 = RI(r, m.ty0 + 1, m.ty1 - 3), w = RI(r, 3, 4), h = RI(r, 2, 3);
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (r() < 0.85) brittle(a, m, x, y);
    }
    a.pillar(m.tx0 + 2, m.ty0 + 2); a.pillar(m.tx1 - 2, m.ty1 - 2);
  } },
  mine_rails: { type: 'combat', traps: true, dg: 'hollows', size: [19, 23, 11, 13], build(m, a, r) {
    rail(a, m, m.dcy - 3, 1, 0); rail(a, m, m.dcy + 3, -1, 2.4);
    for (let x = m.tx0 + 3; x <= m.tx1 - 3; x += 6) { a.pillar(x, m.dcy - 5); a.pillar(x + 3, m.dcy + 5); }
    for (let i = 0; i < 3; i++) a.crate(RI(r, m.tx0 + 1, m.tx1 - 1), m.dcy + (r() < 0.5 ? -1 : 1));
  } },
  volatile_geodes: { type: 'combat', traps: true, dg: 'hollows', size: [17, 21, 11, 13], build(m, a, r) {
    for (let i = 0; i < 5; i++) {
      const cx = RI(r, m.tx0 + 2, m.tx1 - 2), cy = RI(r, m.ty0 + 2, m.ty1 - 2);
      for (let k = 0; k < 3; k++) { const x = cx + RI(r, -1, 1), y = cy + RI(r, -1, 1); r() < 0.6 ? a.prop('gkeg', x, y) : a.pillar(x, y); }
    }
  } },

  // ---- caves: rooms with real walls of rock inside them (a.cave carves the shape out)
  round_cavern: { type: 'combat', dg: 'hollows', size: [23, 25, 15, 17], build(m, a, r) { // a round hollow with a pool in the middle
    a.cave(oval(m, r));
    a.puddle(mx(m), my(m), 34, 16);
    for (let i = 0; i < 9; i++) { const [x, y] = onRing(m, i / 9, 0.5); a.candle(x, y); }
    for (let i = 0; i < 6; i++) { const [x, y] = onRing(m, (i + r()) / 6, 0.74); a.pillar(x, y); }
  } },
  crossroads: { type: 'combat', dg: 'hollows', size: [23, 25, 15, 17], build(m, a, r) { // two wide tunnels crossing
    const w = wavy(r, 0.7), hw = RI(r, 4, 5), hh = RI(r, 3, 4);
    a.cave((x, y) => Math.abs(x - m.dcx) <= hw + w(y) || Math.abs(y - m.dcy) <= hh + w(x));
    a.statue(m.dcx, m.dcy - 1);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { a.candle(m.dcx + sx * (hw - 1), m.dcy + sy * (hh - 1)); a.pillar(m.dcx + sx * 9, m.dcy + sy * 2); }
  } },
  split_cave: { type: 'combat', dg: 'hollows', size: [23, 25, 15, 17], build(m, a, r) { // two chambers with a spine of rock between them
    const o = oval(m, r), s = r() < 0.5 ? 1 : -1, w = wavy(r, 0.8);
    a.cave((x, y) => o(x, y) && !(Math.abs(x - m.dcx - s * (y - m.dcy) * 0.35 - w(y)) < 1.6 && Math.abs(y - m.dcy) > 1 && Math.abs(y - m.dcy) < 6));
    for (const k of [-1, 1]) { a.tomb(m.dcx + k * 7, m.dcy - k * 2); a.candle(m.dcx + k * 5, m.dcy + k * 3); a.pillar(m.dcx + k * 8, m.dcy + k * 3); a.puddle((m.dcx + k * 6) * TILE, (m.dcy + k) * TILE, 22, 10); }
  } },
  crystal_forest: { type: 'combat', dg: 'hollows', size: [21, 25, 15, 17], build(m, a, r) { // slim crystals everywhere, sprouts between them
    for (let y = m.ty0 + 2, j = 0; y < m.ty1; y += 4, j++) for (let x = m.tx0 + 2 + (j % 2) * 3; x < m.tx1 - 1; x += 6) { const X = x + RI(r, 0, 1), Y = y + RI(r, 0, 1), q = r(); if (q < 0.8) { a.pillar(X, Y); a.pillar(X + 1, Y - (q < 0.3 ? 1 : 0)); if (q < 0.5) a.pillar(X + 1, Y); a.candle(X - 1, Y + 1); } else a.candle(X, Y); }
  } },
  echo_ring: { type: 'combat', traps: true, dg: 'hollows', size: [23, 25, 15, 17], build(m, a, r) { // resonance crystals that go off one after another, round and round
    a.cave(oval(m, r));
    const n = 6; for (let i = 0; i < n; i++) { const [x, y] = onRing(m, (i + 0.5) / n, 0.6); node(a, m, x, y, i * 3.6 / n); }
    a.statue(m.dcx, m.dcy - 1);
  } },
  cart_crossing: { type: 'combat', traps: true, dg: 'hollows', size: [23, 25, 15, 17], build(m, a, r) { // three tracks, all with carts
    [-5, 3, 6].forEach((dy, i) => rail(a, m, m.dcy + dy, i % 2 ? -1 : 1, i * 1.6));
    a.bigPillar(m.dcx - 6, m.dcy - 1); a.bigPillar(m.dcx + 5, m.dcy - 1);
    for (let i = 0; i < 4; i++) a.crate(RI(r, m.tx0 + 1, m.tx1 - 1), m.dcy + (i % 2 ? -3 : 1));
  } },
  crumbling_steps: { type: 'combat', traps: true, dg: 'hollows', size: [21, 25, 15, 17], build(m, a, r) { // slanted bands of brittle crystal with stalactites over the gaps
    const s = r() < 0.5 ? 1 : -1;
    for (let y = m.ty0 + 1; y < m.ty1; y++) for (let x = m.tx0 + 1; x < m.tx1; x++) { const k = (((x + s * y) % 9) + 9) % 9; if (k < 3) { if (r() < 0.8) brittle(a, m, x, y); } else if (k === 6 && r() < 0.3) drip(a, m, x, y); }
  } },

  // ---- BIG ROOMS: these cover several cells of the floor's grid. span: [cells wide, cells tall]
  great_geode: { type: 'combat', dg: 'hollows', span: [2, 2], size: [49, 53, 34, 38], build(m, a, r) { // the inside of one gigantic geode
    a.cave(oval(m, r));
    a.statue(m.dcx, m.dcy - 1); for (const [x, y] of [[-4, -4], [3, -4], [-4, 2], [3, 2]]) a.bigPillar(m.dcx + x, m.dcy + y);
    for (let i = 0; i < 12; i++) { const [x, y] = onRing(m, i / 12, 0.36); a.candle(x, y); }
    for (let i = 0; i < 9; i++) { const [x, y] = onRing(m, (i + r() * 0.5) / 9, 0.62); if (i % 3 === 0) a.tomb(x, y); else for (const [dx, dy] of [[0, 0], [1, -1], [-1, 0]]) if (r() < 0.8) a.pillar(x + dx, y + dy); }
    for (let i = 0; i < 5; i++) { const [x, y] = onRing(m, (i + r() * 0.6) / 5, 0.72); a.puddle(x * TILE, y * TILE, 26 + r() * 18, 12 + r() * 8); }
    for (let i = 0; i < 26; i++) { const [x, y] = onRing(m, i / 26, 0.9); if (r() < 0.55) r() < 0.6 ? a.pillar(x, y) : a.candle(x, y); }
    scatter(a, m, r, 10);
  } },
  stone_islands: { type: 'combat', dg: 'hollows', span: [2, 2], size: [49, 53, 34, 38], build(m, a, r) { // a huge cavern broken up by islands of rock
    const o = oval(m, r, 3.2), is = [], cw = m.w / 4, ch = m.h / 3;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) if (r() < 0.88) is.push([m.tx0 + (i + 0.5) * cw + r() * 2 - 1, m.ty0 + (j + 0.5) * ch + r() * 2 - 1, 2.4 + r() * 1.8, 2.1 + r() * 1.4]);
    a.cave((x, y) => o(x, y) && !is.some(([X, Y, w, h]) => ((x - X) / w) ** 2 + ((y - Y) / h) ** 2 < 1));
    for (const [X, Y, w, h] of is) { a.candle(Math.round(X + w + 1), Math.round(Y + h)); if (r() < 0.6) a.pillar(Math.round(X - w - 2), Math.round(Y)); }
    for (let i = 0; i < 6; i++) a.puddle(m.px0 + 60 + r() * (m.pw - 120), m.py0 + 60 + r() * (m.ph - 120), 22 + r() * 20, 10 + r() * 8);
    scatter(a, m, r, 16);
  } },
  the_core: { type: 'combat', dg: 'hollows', span: [2, 2], size: [49, 53, 34, 38], build(m, a, r) { // a ring-shaped cavern around a great core of rock, with a small chamber at its heart
    const o = oval(m, r), w = wobble(r), gate = r() < 0.5;
    a.cave((x, y) => {
      if (!o(x, y)) return false;
      const dx = x - m.dcx, dy = y - m.dcy, d = Math.hypot(dx / 12, dy / 8.5) / w(Math.atan2(dy, dx));
      return d > 1 || d < 0.52 || (gate ? Math.abs(dx) <= 1 : Math.abs(dy) <= 1);
    });
    a.puddle(m.dcx * TILE + 8, m.dcy * TILE + 8, 34, 15); for (const [x, y] of [[-3, -2], [3, -2], [-3, 2], [3, 2]]) a.candle(m.dcx + x, m.dcy + y);
    for (let i = 0; i < 10; i++) { const [x, y] = onRing(m, (i + r() * 0.4) / 10, 0.76); i % 2 ? a.bigPillar(x, y) : a.candle(x, y); }
    scatter(a, m, r, 18);
  } },
  collapsed_mine: { type: 'combat', traps: true, dg: 'hollows', span: [2, 2], size: [47, 51, 34, 37], build(m, a, r) { // the old mine: tracks right across it, supports, ore, and a ceiling that's giving way
    const rows = [m.ly[0] - 5, m.ly[0] + 5, m.ly[1] - 6, m.ly[1] + 4]; rows.forEach((y, i) => rail(a, m, y, i % 2 ? -1 : 1, i * 1.7));
    for (let x = m.tx0 + 6; x < m.tx1 - 4; x += 9) for (const y of [m.ly[0] - 1, m.dcy - 1, m.ly[1] - 1]) a.bigPillar(x + RI(r, 0, 2), y);
    for (let i = 0; i < 7; i++) { const x = RI(r, m.tx0 + 2, m.tx1 - 4), y = RI(r, m.ty0 + 1, m.ty1 - 1); for (let k = 0; k < 3; k++) a.crate(x + k, y); if (r() < 0.5) a.candle(x - 1, y); }
    for (let i = 0; i < 26; i++) drip(a, m, RI(r, m.tx0 + 2, m.tx1 - 2), RI(r, m.dcy - 5, m.dcy + 5));
    for (let i = 0; i < 8; i++) a.pillar(RI(r, m.tx0 + 2, m.tx1 - 2), RI(r, m.ty0 + 1, m.ty1 - 1));
    for (let i = 0; i < 4; i++) a.prop('gkeg', RI(r, m.tx0 + 3, m.tx1 - 3), RI(r, m.ty0 + 2, m.ty1 - 2));
  } },
  glass_lake: { type: 'combat', traps: true, dg: 'hollows', span: [2, 2], size: [49, 53, 34, 38], build(m, a, r) { // sheets of brittle crystal, with resonance crystals standing among them
    a.cave(oval(m, r));
    for (let i = 0; i < 7; i++) { const [x, y] = onRing(m, (i + 0.5) / 7, 0.6); node(a, m, x, y, (i % 3) * 1.2); }
    a.bigPillar(m.dcx - 1, m.dcy - 1);
    for (let p = 0; p < 11; p++) { const [X, Y] = onRing(m, p / 11 + r() * 0.05, 0.3 + (p % 2) * 0.48), w = 2 + r() * 1.4, h = 1.6 + r(); for (let y = Math.floor(Y - h); y <= Y + h; y++) for (let x = Math.floor(X - w); x <= X + w; x++) if (((x - X) / w) ** 2 + ((y - Y) / h) ** 2 < 1.1) brittle(a, m, x, y); }
    for (let i = 0; i < 14; i++) { const [x, y] = onRing(m, i / 14, 0.88); a.candle(x, y); }
    scatter(a, m, r, 12);
  } },
  crystal_canyon: { type: 'combat', dg: 'hollows', span: [2, 1], size: [49, 53, 16, 17], build(m, a, r) { // a long winding canyon
    const ph = r() * TAU, w = wavy(r, 0.8), mid = x => m.dcy + Math.sin((x - m.tx0) * 0.2 + ph) * 2.6;
    a.cave((x, y) => Math.abs(y - mid(x)) < 4.6 + w(x) && x > m.tx0 + 1 && x < m.tx1 - 1);
    for (let x = m.tx0 + 5; x < m.tx1 - 3; x += 5) { const s = r() < 0.5 ? -1 : 1, y = Math.round(mid(x)); a.pillar(x, y + s * 2); if (r() < 0.5) a.pillar(x + 1, y + s * 3); a.candle(x + 2, y - s * 3); }
    for (let i = 0; i < 3; i++) { const x = RI(r, m.tx0 + 6, m.tx1 - 6); a.puddle(x * TILE, mid(x) * TILE, 28 + r() * 16, 11); }
    scatter(a, m, r, 7);
  } },
  geode_vaults: { type: 'combat', dg: 'hollows', span: [2, 1], size: [50, 53, 17, 17], build(m, a, r) { // three round vaults in a row, each with a treasure of crystal in it
    const c = [m.tx0 + 8, m.dcx, m.tx1 - 8], w = wobble(r);
    a.cave((x, y) => c.some(X => Math.hypot(x - X, (y - m.dcy) * 1.08) < 8.4 * w(Math.atan2(y - m.dcy, x - X))) || Math.abs(y - m.dcy) <= 2);
    c.forEach((X, i) => { i === 1 ? a.statue(X, m.dcy - 1) : a.tomb(X - 1, m.dcy - 1); for (const [dx, dy] of [[-4, -3], [4, -3], [-4, 3], [4, 3]]) r() < 0.6 ? a.pillar(X + dx, m.dcy + dy) : a.candle(X + dx, m.dcy + dy); });
  } },
  mine_depot: { type: 'combat', traps: true, dg: 'hollows', span: [2, 1], size: [48, 52, 15, 17], build(m, a, r) { // a long loading hall: carts run the length of it
    [-4, 4].forEach((dy, i) => rail(a, m, m.dcy + dy, i ? -1 : 1, i * 2.2));
    for (let x = m.tx0 + 5; x < m.tx1 - 4; x += 8) { a.bigPillar(x, m.dcy - 1); a.candle(x + 3, m.dcy); }
    for (let i = 0; i < 6; i++) { const x = RI(r, m.tx0 + 2, m.tx1 - 4), y = i % 2 ? m.ty0 + 1 : m.ty1 - 1; for (let k = 0; k < 3; k++) a.crate(x + k, y); }
    for (let i = 0; i < 3; i++) a.prop('gkeg', RI(r, m.tx0 + 4, m.tx1 - 4), m.dcy + RI(r, -2, 2));
  } },
  sunken_shaft: { type: 'combat', dg: 'hollows', span: [1, 2], size: [23, 25, 36, 38], build(m, a, r) { // a deep shaft: chambers joined by narrow necks
    const w = wavy(r, 0.8), hw = y => 6.2 + 4.8 * Math.abs(Math.cos((y - m.dcy) / m.h * Math.PI * 2)) + w(y);
    a.cave((x, y) => Math.abs(x - m.dcx) < hw(y) && y > m.ty0 && y < m.ty1);
    for (const y of [m.ty0 + 5, m.dcy, m.ty1 - 5]) { a.puddle((m.dcx + RI(r, -3, 3)) * TILE, y * TILE, 30, 13); for (const s of [-1, 1]) { a.candle(m.dcx + s * 6, y + 1); a.pillar(m.dcx + s * 5, y - 2); } }
    a.statue(m.dcx, m.dcy - 2); a.tomb(m.dcx - 4, m.ty0 + 8); a.tomb(m.dcx + 3, m.ty1 - 8);
    scatter(a, m, r, 7);
  } },
  prism_spire: { type: 'combat', traps: true, dg: 'hollows', span: [1, 2], size: [19, 21, 34, 37], build(m, a, r) { // a tall hall with beams crossing it all the way up
    let i = 0;
    for (let y = m.ty0 + 3; y <= m.ty1 - 2; y += 3) if (m.ly.every(c => Math.abs(y - c) > 2)) { lens(a, m, y, i % 2 ? 1 : -1, i * 0.55); i++; }
    for (let y = m.ty0 + 4, k = 0; y < m.ty1 - 3; y += 5, k++) { a.bigPillar(m.dcx + (k % 2 ? 3 : -5), y); a.candle(m.dcx + (k % 2 ? -4 : 4), y); }
  } },
  hanging_garden: { type: 'combat', traps: true, dg: 'hollows', span: [1, 2], size: [23, 25, 35, 38], build(m, a, r) { // a tall cave with a ceiling full of stalactites and glowing sprouts below
    a.cave(oval(m, r, 2.6));
    for (let i = 0; i < 44; i++) drip(a, m, RI(r, m.tx0 + 2, m.tx1 - 2), RI(r, m.ty0 + 3, m.ty1 - 3));
    for (let i = 0; i < 12; i++) { const [x, y] = onRing(m, i / 12, i % 2 ? 0.45 : 0.8); a.candle(x, y); if (r() < 0.5) a.pillar(x + 1, y); }
    a.puddle(m.dcx * TILE, (m.dcy - 8) * TILE, 40, 18); a.puddle(m.dcx * TILE, (m.dcy + 8) * TILE, 40, 18);
  } },

  // ---- the Hollows' boss arena: crystal clusters at the sides, glowing pools, sprouts
  boss_hollows: { type: 'boss', dg: 'hollows', size: [23, 23, 15, 15], build(m, a) {
    for (const [x, y] of [[m.tx0 + 3, m.dcy - 4], [m.tx1 - 4, m.dcy - 4], [m.tx0 + 3, m.dcy + 3], [m.tx1 - 4, m.dcy + 3]]) a.bigPillar(x, y);
    for (const [x, y] of [[m.tx0 + 1, m.ty0 + 1], [m.tx1 - 1, m.ty0 + 1], [m.tx0 + 1, m.ty1 - 1], [m.tx1 - 1, m.ty1 - 1], [m.dcx - 4, m.ty0 + 1], [m.dcx + 4, m.ty0 + 1]]) a.candle(x, y);
    a.puddle(m.px0 + m.pw * 0.5, m.py0 + m.ph * 0.5 + 10, 46, 18);
  } },
};

// ================================================================= running the traps (host)
const D = n => Math.round(n * G.dmgMul);
const near = (x, y, d) => dist(G.player.x, G.player.y, x, y) < d;
const hurtK = (k, dmg, x, y, heavy) => ctxRun(k, () => k.hurt(D(dmg), x, y, heavy ? { heavy: true } : undefined));
const inRoom = (L, h) => L.rooms.find(m => m.id === h.room);
const CYC = { node: 3.6, lens: 3.4 };

export function updateHollowsHazards(dt, occupied, knights) {
  const L = G.level; if (!L?.hx?.length) return;
  const live = knights.filter(k => !k.dead);
  for (const h of L.hx) {
    const m = inRoom(L, h), on = occupied.has(m);
    const prev = h.st;
    switch (h.k) {
      default: KINDS[h.k]?.update?.(h, dt, m, on, live, prev); break;
      case 'node': { // hums, glows (a red circle fills), then a shockwave
        if (!on) { h.st = 'idle'; break; }
        const c = (G.t + h.ph) % CYC.node; h.t = c;
        h.st = c < 2.5 ? 'idle' : c < 3.35 ? 'warn' : 'pulse';
        if (h.st === 'pulse' && prev !== 'pulse') {
          for (const k of live) if (k.state !== 'dash' && Math.hypot(k.x - h.x, (k.y - h.y) / 0.62) < 46) hurtK(k, 14, h.x, h.y);
          for (const e of G.enemies) if (!e.dead && Math.hypot(e.x - h.x, (e.y - h.y) / 0.62) < 46 + e.r) e.hurt(e.prop ? 99 : 24, e.x - h.x, e.y - h.y, 160, false);
          ring(h.x, h.y - 4, '#c4f5ff', 3, 48, 0.3); spark(h.x, h.y - 12, 10, '#7fe8ff', 10, 120, 0.4);
          if (near(h.x, h.y, 200)) { sfx.block(); shake(1.5); }
        }
        break;
      }
      case 'lens': { // a dashed line, then a beam of light across the room
        if (!on || (!m.active && m.cleared)) { h.st = 'idle'; break; }
        const c = (G.t + h.ph) % CYC.lens; h.t = c;
        h.st = c < 2.3 ? 'idle' : c < 3.1 ? 'aim' : 'beam';
        if (h.st === 'beam') {
          if (prev !== 'beam') { h.hit = []; h.len = beamLen(h); if (near(h.x, h.y, 260)) sfx.zap?.() ?? sfx.block(); }
          const x0 = Math.min(h.x, h.x + h.dir * h.len), x1 = Math.max(h.x, h.x + h.dir * h.len);
          for (const k of live) if (!h.hit.includes(k) && k.state !== 'dash' && Math.abs(k.y - h.y) < 7 && k.x > x0 && k.x < x1) { h.hit.push(k); hurtK(k, 15, k.x - h.dir * 8, h.y); }
          for (const e of G.enemies) if (!e.dead && !h.hit.includes(e) && Math.abs(e.y - h.y) < e.r + 3 && e.x > x0 && e.x < x1 && e.z < 16) { h.hit.push(e); e.hurt(e.prop ? 99 : 26, h.dir, 0, 100, false); }
        }
        break;
      }
      case 'drip': { // shakes loose when you walk under it, then drops
        h.t += dt;
        if (h.st === 'ready' && on && live.some(k => dist(k.x, k.y, h.x, h.y) < 22)) { h.st = 'shake'; h.t = 0; if (near(h.x, h.y, 160)) sfx.skid?.(); }
        else if (h.st === 'shake') { if (Math.random() < 0.3) G.particles.push({ x: h.x + rand(-4, 4), y: h.y, z: 70, vx: 0, vy: 0, vz: -20, grav: 200, life: 0.4, max: 0.4, color: '#8a83a0', size: 1 }); if (h.t >= 0.65) { h.st = 'fall'; h.t = 0; } }
        else if (h.st === 'fall' && h.t >= 0.22) {
          h.st = 'gone'; h.t = 0;
          for (const k of live) if (Math.hypot(k.x - h.x, (k.y - h.y) / 0.62) < 15) hurtK(k, 18, h.x, h.y - 4, true);
          for (const e of G.enemies) if (!e.dead && Math.hypot(e.x - h.x, (e.y - h.y) / 0.62) < 15 + e.r) e.hurt(e.prop ? 99 : 32, e.x - h.x, e.y - h.y, 140, true, 0.4);
          spark(h.x, h.y - 2, 4, '#c4f5ff', 12, 140, 0.4); spark(h.x, h.y - 2, 4, '#ffffff', 6, 100, 0.3); dust(h.x, h.y, 8, '#5e5680');
          if (near(h.x, h.y, 200)) { sfx.slam?.() ?? sfx.boom(); shake(2); }
        } else if (h.st === 'gone' && h.t >= 7) { h.st = 'ready'; h.t = 0; } // a new one grows
        break;
      }
      case 'brittle': { // cracks under your feet, then shatters
        h.t += dt;
        const onTile = o => Math.floor(o.x / TILE) === h.tx && Math.floor(o.y / TILE) === h.ty;
        if (h.st === 'solid' && on && live.some(k => onTile(k) && k.state !== 'dash')) { h.st = 'crack'; h.t = 0; if (near(h.x, h.y, 140)) sfx.block(); }
        else if (h.st === 'crack' && h.t >= 0.55) {
          h.st = 'broken'; h.t = 0;
          for (const k of live) if (onTile(k) && k.state !== 'dash') hurtK(k, 12, h.x, h.y - 4);
          for (const e of G.enemies) if (!e.dead && onTile(e) && !e.fly && e.z < 2) e.hurt(e.prop ? 99 : 22, 0, -1, 80, false);
          spark(h.x, h.y, 2, '#e8ccff', 12, 110, 0.35); spark(h.x, h.y, 2, '#ffffff', 5, 80, 0.25);
        } else if (h.st === 'broken' && h.t >= 4.5) { h.st = 'solid'; h.t = 0; }
        break;
      }
      case 'rail': { // the rails flash and rumble, then a mine cart comes through
        const len = h.x1 - h.x0, rollT = len / 300, cyc = 3.6 + 1.0 + rollT + 0.4;
        if (!on || (!m.active && m.cleared)) { h.st = 'idle'; h.cx = h.dir > 0 ? h.x0 - 20 : h.x1 + 20; break; }
        const c = (G.t + h.ph) % cyc; h.t = c;
        h.st = c < 3.6 ? 'idle' : c < 4.6 ? 'warn' : c < 4.6 + rollT ? 'roll' : 'idle';
        h.cx = h.st === 'roll' ? (h.dir > 0 ? h.x0 + (c - 4.6) * 300 : h.x1 - (c - 4.6) * 300) : (h.dir > 0 ? h.x0 - 20 : h.x1 + 20);
        if (h.st === 'warn' && prev !== 'warn' && near(h.x0 + len / 2, h.y, 260)) sfx.door?.();
        if (h.st === 'roll') {
          if (prev !== 'roll') { h.hit = []; if (near(h.x0 + len / 2, h.y, 260)) sfx.skid?.(); }
          for (const k of live) if (!h.hit.includes(k) && k.state !== 'dash' && Math.abs(k.y - h.y) < 9 && Math.abs(k.x - h.cx) < 12) { h.hit.push(k); hurtK(k, 20, h.cx - h.dir * 10, h.y, true); }
          for (const e of G.enemies) if (!e.dead && !h.hit.includes(e) && Math.abs(e.y - h.y) < e.r + 5 && Math.abs(e.x - h.cx) < e.r + 10 && e.z < 10) { h.hit.push(e); e.hurt(e.prop ? 99 : 40, h.dir, 0, 300, true, 0.5); }
          if (Math.random() < 0.5) G.particles.push({ x: h.cx - h.dir * 8, y: h.y + 3, z: 1, vx: -h.dir * rand(20, 60), vy: rand(-10, 10), vz: rand(20, 50), grav: 200, life: 0.3, max: 0.3, color: '#ffd34a', size: 1 });
        }
        break;
      }
    }
  }
}
function beamLen(h) { // how far the beam goes before a wall or a pillar
  let d = 8;
  while (d < 640 && tileAt(Math.floor((h.x + h.dir * d) / TILE), h.ty) === T.FLOOR) d += 8;
  return d;
}

// ================================================================= sync (host -> friends)
const ST = ['idle', 'warn', 'pulse', 'aim', 'beam', 'ready', 'shake', 'fall', 'gone', 'solid', 'crack', 'broken', 'roll', 'up'];
const REST = { drip: 'ready', brittle: 'solid' }, restOf = h => REST[h.k] || KINDS[h.k]?.rest || 'idle'; // how each trap waits (the rest: 'idle'); only the ones doing something are sent
export const packHx = L => L?.hx?.length ? L.hx.flatMap((h, i) => h.st === restOf(h) ? [] : [[i, ST.indexOf(h.st), Math.round(h.t * 100), Math.round(h.cx || 0), h.len | 0]]) : null;
export function unpackHx(L, arr) {
  if (!arr || !L?.hx) return;
  const now = new Map(arr.map(o => [o[0], o]));
  L.hx.forEach((h, i) => {
    const [, s, t, cx, len] = now.get(i) || [i, ST.indexOf(restOf(h)), 0, 0, 0];
    const st = ST[s], prev = h.st;
    h.st = st; h.t = t / 100; h.cx = cx; h.len = len;
    if (st !== prev) KINDS[h.k]?.enter?.(h, st, prev);
    if (st !== prev) { // the sounds and sparks of the big moments, here too
      if (h.k === 'node' && st === 'pulse') { ring(h.x, h.y - 4, '#c4f5ff', 3, 48, 0.3); if (near(h.x, h.y, 200)) sfx.block(); }
      if (h.k === 'drip' && st === 'gone' && prev === 'fall') { spark(h.x, h.y - 2, 4, '#c4f5ff', 10, 140, 0.4); if (near(h.x, h.y, 200)) sfx.boom(); }
      if (h.k === 'brittle' && st === 'broken') spark(h.x, h.y, 2, '#e8ccff', 10, 110, 0.35);
    }
  });
}

// ================================================================= drawing
// On the floor, under everyone: rails, brittle crystal, stalactite shadows, warning circles, aim lines.
export function drawHollowsGround(ctx, onScreen) {
  const L = G.level; if (!L?.hx?.length) return;
  for (const h of L.hx) {
    if (h.k === 'rail') {
      const warn = h.st === 'warn', hot = warn && Math.floor(G.t * 10) % 2;
      for (let x = h.x0; x < h.x1; x += 6) { ctx.fillStyle = '#3e2818'; ctx.fillRect(x, h.y - 5, 3, 11); ctx.fillStyle = '#5a3a22'; ctx.fillRect(x, h.y - 5, 3, 1); } // sleepers
      ctx.fillStyle = hot ? '#ff4d3d' : '#6b7288'; ctx.fillRect(h.x0, h.y - 4, h.x1 - h.x0, 1); ctx.fillRect(h.x0, h.y + 3, h.x1 - h.x0, 1);
      ctx.fillStyle = hot ? '#ffb0a0' : '#9aa2b8'; ctx.fillRect(h.x0, h.y - 5, h.x1 - h.x0, 1); ctx.fillRect(h.x0, h.y + 2, h.x1 - h.x0, 1);
      if (warn && FA.on) { ctx.globalAlpha = 0.5; ctx.fillStyle = hatchFill(ctx); ctx.fillRect(h.x0, h.y - 7, h.x1 - h.x0, 15); ctx.globalAlpha = 1; }
      else if (warn) { ctx.globalAlpha = 0.15 + 0.15 * (h.t - 3.6); ctx.fillStyle = '#ff3a2a'; ctx.fillRect(h.x0, h.y - 7, h.x1 - h.x0, 15); ctx.globalAlpha = 1; }
      continue;
    }
    if (!onScreen(h.x ?? h.pts[0][0], h.y ?? h.pts[0][1], h.pts || h.amp ? 400 : 40)) continue;
    if (KINDS[h.k]) { KINDS[h.k].ground?.(ctx, h); continue; }
    if (h.k === 'brittle') {
      const X = h.tx * TILE, Y = h.ty * TILE;
      if (h.st === 'broken') { // a shallow pit of broken crystal, regrowing
        ctx.fillStyle = '#0f0c18'; ctx.globalAlpha = 0.85; ctx.fillRect(X + 2, Y + 1, 12, 14); ctx.fillRect(X + 1, Y + 2, 14, 12); ctx.globalAlpha = 1;
        const k = Math.min(1, h.t / 4.5); ctx.fillStyle = GEM.amethyst.D; for (const [sx, sy] of [[3, 4], [9, 3], [6, 9], [11, 11], [2, 12]]) ctx.fillRect(X + sx, Y + sy, 2, Math.max(1, Math.round(3 * k)));
        continue;
      }
      // crystal grown into the floor itself: a see-through violet tint (the stones show through), glowing veins that
      // run on from tile to tile, a few crystals set in the stone, and a soft dithered fringe where the patch ends
      const B = L._brit ||= new Set(L.hx.filter(o => o.k === 'brittle').map(o => o.tx + ',' + o.ty)), has = (dx, dy) => B.has((h.tx + dx) + ',' + (h.ty + dy));
      const hs = (a, b) => ((a * 73856093) ^ (b * 19349663)) >>> 0, s = hs(h.tx, h.ty);
      const pulse = h.st === 'crack' ? 0.25 + 0.2 * Math.sin(G.t * 30) : 0;
      ctx.globalAlpha = 0.07 + pulse; ctx.fillStyle = '#8a52d8'; ctx.fillRect(X + 1, Y + 1, 14, 14);
      ctx.globalAlpha = 0.04 + pulse / 2; // the fringe: solid toward neighbours, checkered where the patch ends
      for (let i = 0; i < 16; i++) {
        if (has(0, -1) || i % 2) ctx.fillRect(X + i, Y, 1, 1); if (has(0, 1) || (i + 1) % 2) ctx.fillRect(X + i, Y + 15, 1, 1);
        if (has(-1, 0) || i % 2) ctx.fillRect(X, Y + i, 1, 1); if (has(1, 0) || (i + 1) % 2) ctx.fillRect(X + 15, Y + i, 1, 1);
      }
      // veins: from a point inside the tile to a point on each shared edge (both tiles agree where it is)
      const cx = X + 5 + (s % 6), cy = Y + 5 + ((s >> 3) % 6);
      const ends = [];
      if (has(1, 0)) ends.push([X + 16, Y + 3 + hs(h.tx + 1, h.ty * 2) % 10]); if (has(-1, 0)) ends.push([X, Y + 3 + hs(h.tx, h.ty * 2) % 10]);
      if (has(0, 1)) ends.push([X + 3 + hs(h.tx * 2, h.ty + 1) % 10, Y + 16]); if (has(0, -1)) ends.push([X + 3 + hs(h.tx * 2, h.ty) % 10, Y]);
      if (!ends.length) ends.push([X + 2, Y + 13]);
      ctx.globalAlpha = 0.75 + pulse; ctx.fillStyle = h.st === 'crack' ? '#e8ccff' : '#b07cf8';
      for (const [ex, ey] of ends) { const n = Math.max(Math.abs(ex - cx), Math.abs(ey - cy)); for (let i = 0; i <= n; i++) { const t = i / (n || 1); ctx.fillRect(Math.round(cx + (ex - cx) * t + (i % 5 === 2 ? 1 : 0)), Math.round(cy + (ey - cy) * t), 1, 1); } }
      ctx.globalAlpha = 1;
      if (s % 3 === 0) { // a little crystal set into the stone
        const gx = X + 3 + (s >> 5) % 9, gy = Y + 3 + (s >> 9) % 9;
        ctx.fillStyle = '#2a1a40'; ctx.fillRect(gx - 1, gy - 1, 4, 3); ctx.fillStyle = '#7a4ac0'; ctx.fillRect(gx, gy - 1, 2, 2); ctx.fillStyle = '#c9a0ff'; ctx.fillRect(gx, gy - 1, 1, 1);
      }
      if (Math.sin(G.t * 1.7 + h.tx * 3 + h.ty) > 0.93) { ctx.fillStyle = '#e8ccff'; ctx.fillRect(cx, cy, 1, 1); } // a glint
      if (h.st === 'crack') { // cracks spreading
        const k = h.t / 0.55; ctx.fillStyle = '#ffffff';
        for (const [ax, ay, dx, dy] of [[8, 8, 1, 1], [8, 8, -1, 1], [8, 8, 1, -1], [8, 8, -1, -1], [8, 8, 0, 1]]) for (let i = 0; i < Math.round(7 * k); i++) ctx.fillRect(X + ax + dx * i, Y + ay + dy * i + (i % 2), 1, 1);
      }
      continue;
    }
    if (h.k === 'drip') { // a stalactite's shadow; red while it's coming down
      if (h.st === 'gone') { const k = Math.min(1, h.t / 7); ctx.globalAlpha = 0.15 * k; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(h.x, h.y, 5 * k, 3 * k, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; continue; }
      const danger = h.st === 'shake' || h.st === 'fall', k = h.st === 'shake' ? h.t / 0.65 : h.st === 'fall' ? 1 : 0;
      ctx.globalAlpha = 0.3; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(h.x, h.y, 6, 3.5, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      if (danger && warnCircle(ctx, h.x, h.y, 15, 9, k)) { /* painted */ }
      else if (danger) {
        ctx.globalAlpha = 0.15 + 0.3 * k; ctx.fillStyle = '#ff3a2a'; ctx.beginPath(); ctx.ellipse(h.x, h.y, 15 * k, 9 * k, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 0.85; ctx.strokeStyle = k > 0.8 ? '#ff2a1a' : '#ff6a4a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(h.x, h.y, 15, 9, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
      } else { // waiting: a stalactite you can just make out up in the dark, and now and then a drip
        const x = Math.round(h.x), top = Math.round(h.y) - 64;
        if (itemAt(ctx, 'stalactite', x, top + 6, { a: 0.55 })) { const f = (G.t * 0.6 + h.x * 0.013) % 1; if (f < 0.25) { ctx.fillStyle = '#c4f5ff'; ctx.fillRect(x, Math.round(top + 16 + f * 4 * 48), 1, 2); } continue; }
        ctx.globalAlpha = 0.45; ctx.fillStyle = GEM.aqua.D; ctx.beginPath(); ctx.moveTo(x - 4, top); ctx.lineTo(x + 4, top); ctx.lineTo(x, top + 13); ctx.closePath(); ctx.fill();
        ctx.fillStyle = GEM.aqua.M; ctx.fillRect(x - 2, top, 1, 6); ctx.globalAlpha = 1;
        const f = (G.t * 0.6 + h.x * 0.013) % 1; if (f < 0.25) { ctx.fillStyle = '#c4f5ff'; ctx.fillRect(x, Math.round(top + 14 + f * 4 * 50), 1, 2); }
      }
      continue;
    }
    if (h.k === 'node' && h.st === 'warn') {
      const k = (h.t - 2.5) / 0.85;
      if (warnCircle(ctx, h.x, h.y, 46, 28, k)) continue;
      ctx.globalAlpha = 0.12 + 0.28 * k; ctx.fillStyle = '#ff3a2a'; ctx.beginPath(); ctx.ellipse(h.x, h.y, 46 * k, 28 * k, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.8; ctx.strokeStyle = k > 0.8 ? '#ff2a1a' : '#ff6a4a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(h.x, h.y, 46, 28, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (h.k === 'lens' && h.st === 'aim') {
      const k = (h.t - 2.3) / 0.8, len = beamLen(h);
      if (warnTrail(ctx, [[h.x, h.y], [h.x + h.dir * len, h.y]], k)) continue;
      ctx.globalAlpha = 0.3 + 0.5 * k; ctx.strokeStyle = k > 0.75 ? '#ff2a1a' : '#ff6a4a'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(h.x + h.dir * len, h.y); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
  }
}
// Tall things, depth sorted with everyone: resonance crystals, lenses and their beams, falling stalactites, mine carts.
export function hollowsThingsToDraw(out, onScreen) {
  const L = G.level; if (!L?.hx?.length) return;
  for (const h of L.hx) {
    if (KINDS[h.k]) { if (KINDS[h.k].things && onScreen(h.x ?? h.pts[0][0], h.y ?? h.pts[0][1], h.pts || h.amp ? 400 : 30)) KINDS[h.k].things(out, h); continue; }
    if (h.k === 'node' && onScreen(h.x, h.y, 40)) out.push({ y: h.y, draw: c => drawNode(c, h) });
    else if (h.k === 'lens') { if (onScreen(h.x, h.y, 40)) out.push({ y: h.y + 6, draw: c => drawLens(c, h) }); if (h.st === 'beam') out.push({ y: h.y + 7, draw: c => drawLensBeam(c, h) }); }
    else if (h.k === 'drip' && (h.st === 'shake' || h.st === 'fall') && onScreen(h.x, h.y, 40)) out.push({ y: h.y, draw: c => drawDrip(c, h) });
    else if (h.k === 'rail' && h.st === 'roll' && onScreen(h.cx, h.y, 40)) out.push({ y: h.y + 6, draw: c => drawCart(c, h) });
  }
}
function drawNode(ctx, h) { // a tall crystal cluster that glows brighter as it charges
  const x = Math.round(h.x), y = Math.round(h.y), warn = h.st === 'warn', k = warn ? (h.t - 2.5) / 0.85 : h.st === 'pulse' ? 1 : 0;
  const glow = 0.15 + 0.35 * k + (warn && Math.floor(G.t * 14) % 2 ? 0.2 : 0);
  if (FA.items) { if (k) fxLoop(ctx, 'aura', '#5fd3ee', x, y + 2, { s: 0.7 + 0.3 * k, a: 0.4 + 0.6 * k, fps: 18 }); itemAt(ctx, 'crystals', x, y - 12, k > 0.6 && Math.floor(G.t * 14) % 2 ? { dye: '#ffffff', dyeA: 0.7 } : null); fxLoop(ctx, 'twinkle', '#c4f5ff', x + 5, y - 20, { s: 0.35, ph: x % 12 }); return; }
  ctx.globalAlpha = glow; ctx.fillStyle = '#7fe8ff'; ctx.beginPath(); ctx.arc(x, y - 14, 12 + 6 * k, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = '#2e2842'; ctx.fillRect(x - 8, y - 3, 16, 4);
  prism(ctx, x - 5, y, 5, 14, GEM.aqua, -2); prism(ctx, x + 5, y, 5, 12, GEM.aqua, 2);
  prism(ctx, x, y - 1, 8, 24, k > 0.6 && Math.floor(G.t * 14) % 2 ? { ...GEM.aqua, M: '#ffffff', L: '#ffffff' } : GEM.aqua);
  // the hum: little rings rising off it while it charges
  if (warn) for (let i = 0; i < 2; i++) { const f = (G.t * 2 + i * 0.5) % 1; ctx.globalAlpha = (1 - f) * 0.6; ctx.strokeStyle = '#c4f5ff'; ctx.beginPath(); ctx.ellipse(x, y - 12 - f * 14, 6 + f * 6, 2 + f * 2, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
}
function drawLens(ctx, h) { // a rock block on the wall holding a prism; it glows while aiming
  const X = h.tx * TILE, Y = h.ty * TILE, aim = h.st === 'aim', on = h.st === 'beam';
  ctx.fillStyle = OUT; ctx.fillRect(X, Y - 8, 16, 24);
  ctx.fillStyle = '#352f4a'; ctx.fillRect(X + 1, Y - 7, 14, 22); ctx.fillStyle = '#4a4262'; ctx.fillRect(X + 1, Y - 7, 14, 2);
  if (itemAt(ctx, 'lens', X + 8, Y + 4, aim && Math.floor(G.t * 14) % 2 ? { dye: '#ffffff', dyeA: 0.5 } : null)) { if (aim || on) fxAt(ctx, 'hit', '#c08aff', 1 + Math.floor(G.t * 16) % 2, X + 8 + h.dir * 7, Y + 6, { s: on ? 0.7 : 0.3 }); return; }
  const P = aim && Math.floor(G.t * 14) % 2 ? { ...GEM.amethyst, M: '#ffffff' } : GEM.amethyst;
  prism(ctx, X + 8 + h.dir * 2, Y + 12, 7, 14, P, h.dir * 2);
  if (aim || on) { ctx.globalAlpha = on ? 0.6 : 0.3; ctx.fillStyle = '#e8ccff'; ctx.beginPath(); ctx.arc(X + 8 + h.dir * 6, Y + 8, on ? 8 : 5, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
}
function drawLensBeam(ctx, h) {
  const k = 1 - (h.t - 3.1) / 0.3, len = h.len || beamLen(h);
  if (fxBeam(ctx, h.x, h.y, h.x + h.dir * len, h.y, 3, '#c79cff', Math.max(0, k))) { fxAt(ctx, 'hit', '#c79cff', 1 + Math.floor(G.t * 20) % 3, h.x + h.dir * len, h.y, { s: 0.6, a: Math.max(0, k) }); return; }
  for (const [lw, c, al] of [[9, '#e8ccff', 0.25], [5, '#e8ccff', 0.8], [2, '#ffffff', 1]]) {
    ctx.globalAlpha = al * Math.max(0, k); ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(h.x + h.dir * len, h.y); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
function drawDrip(ctx, h) { // the stalactite: shaking up near the ceiling, then dropping
  const fallK = h.st === 'fall' ? Math.min(1, h.t / 0.22) : 0, shakeX = h.st === 'shake' ? Math.sin(G.t * 60) * 1.2 : 0;
  const top = Math.round(h.y - 70 * (1 - fallK) - 14), x = Math.round(h.x + shakeX);
  if (itemAt(ctx, 'stalactite', x, top + 6)) return;
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.moveTo(x - 5, top - 1); ctx.lineTo(x + 5, top - 1); ctx.lineTo(x, top + 16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = GEM.aqua.M; ctx.beginPath(); ctx.moveTo(x - 4, top); ctx.lineTo(x + 4, top); ctx.lineTo(x, top + 14); ctx.closePath(); ctx.fill();
  ctx.fillStyle = GEM.aqua.L; ctx.fillRect(x - 2, top, 2, 7); ctx.fillStyle = '#4a4262'; ctx.fillRect(x - 4, top, 8, 2);
}
function drawCart(ctx, h) { // a rickety mine cart full of glowing ore
  const x = Math.round(h.cx), y = Math.round(h.y), bob = Math.floor(G.t * 20) % 2;
  if (itemOn(ctx, 'cart', x, y + 4 - bob)) { fxLoop(ctx, 'sparks', '#ffb347', x, y + 3, { s: 0.35, fps: 24 }); return; }
  ctx.fillStyle = OUT; ctx.fillRect(x - 11, y - 15 - bob, 22, 14);
  ctx.fillStyle = '#5a5066'; ctx.fillRect(x - 10, y - 13 - bob, 20, 11); ctx.fillStyle = '#7a7090'; ctx.fillRect(x - 10, y - 13 - bob, 20, 2);
  ctx.fillStyle = '#3a3248'; ctx.fillRect(x - 10, y - 8 - bob, 20, 1); ctx.fillRect(x - 6, y - 13 - bob, 1, 11); ctx.fillRect(x + 5, y - 13 - bob, 1, 11);
  for (const [ox, P] of [[-6, GEM.aqua], [0, GEM.amethyst], [6, GEM.aqua]]) prism(ctx, x + ox, y - 13 - bob, 4, 6, P);
  for (const ox of [-7, 7]) { ctx.fillStyle = OUT; ctx.fillRect(x + ox - 3, y - 3, 6, 5); ctx.fillStyle = '#2a2638'; ctx.fillRect(x + ox - 2, y - 2, 4, 3); ctx.fillStyle = '#9aa2b8'; ctx.fillRect(x + ox - 1, y - 1, 1, 1); }
}
