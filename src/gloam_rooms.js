// ===================== THE GLOAMWOOD: its room layouts and its living traps =====================
// The rooms here are ALIVE (every trap hurts monsters too, so you can lure them in):
//   root    living roots: the ground cracks, then a wall of roots bursts up and changes the shape of the fight for a few
//           seconds (it stops arrows and monsters too), then sinks again. Standing on it when it bursts hurts.
//   creep   a creeper: the crack in the ground shows its whole path, then thorns erupt along it one after another
//   maw     a snapjaw plant: step close and it opens; get out before it bites
//   log     a heavy log swinging on vines, back and forth across the room
//   fring   fairy rings: step into a ring of toadstools and you pop out of its twin
//   grass   tall grass: monsters in it are just a pair of eyes until you get close (or they attack)
// and flowers you can hit (props, below):  puffcap bursts in a poison cloud, dewbell heals knights, hushbell slows monsters.
//
//   Plain rooms:  old_grove, fallen_giant, toadstool_ring, the_brook, tall_meadow, standing_stones, clover_hollow, forest_trail, thicket
//   Trap rooms:   root_ring, root_maze, creeper_crossing, snapjaw_garden, fairy_circles, swinging_logs, flower_garden
//   Big rooms:    old_king, wandering_wood (2x2)  long_glade, deer_run (2x1)  sunken_trail, twin_clearings (1x2)
// They run on the Hollows' trap system (hollows_rooms.js: KINDS), which also sends them to friends.
import { G, dist, rand, TAU, shake } from './state.js';
import { OUT } from './sprites.js';
import { spark, ring, dust, addText } from './fx.js';
import { sfx } from './sfx.js';
import { ctxRun } from './net.js';
import { KINDS, RI, corners, wavy, oval, onRing } from './hollows_rooms.js';
import { ENEMY_DEFS, HOOKS, ATTACKING, hitAll, warnEllipse } from './enemies.js';
import { T, tileAt, free, forgetPaths } from './world.js';
import { GLOW, LEAF, BARK, hash, canvas } from './gloam_look.js';
import { FA, fxLoop, hatchFill, itemAt, itemOn, itemRise, pixLine } from './fx_art.js';

const TILE = 16, D = n => Math.round(n * G.dmgMul);
const near = (x, y, d) => dist(G.me?.x ?? G.player.x, G.me?.y ?? G.player.y, x, y) < d;
const hurtK = (k, dmg, x, y, heavy) => ctxRun(k, () => k.hurt(D(dmg), x, y, heavy ? { heavy: true } : undefined));

// ================================================================= placing things (`a` is room.js's furnish api)
const roots = (a, tiles, ph) => { for (const [x, y] of tiles) if (a.free(x, y)) { a.reserve(x, y); a.hz({ k: 'root', x: x * TILE + 8, y: y * TILE + 8, gx: x, gy: y, ph, st: 'idle', t: 0 }); } };
function creeper(a, m, r, across, at, ph) { // from wall to wall, wandering a little
  const w = wavy(r, 9), pts = [], n = Math.floor((across ? m.pw : m.ph) / 15);
  for (let i = 0; i <= n; i++) { const u = 8 + i * 15, x = across ? m.px0 + u : at + w(i), y = across ? at + w(i) : m.py0 + u; if (tileAt(Math.floor(x / TILE), Math.floor(y / TILE)) === T.FLOOR) { pts.push([Math.round(x), Math.round(y)]); a.reserve(Math.floor(x / TILE), Math.floor(y / TILE)); } }
  if (pts.length > 4) a.hz({ k: 'creep', pts, ph, st: 'idle', t: 0 });
}
const maw = (a, x, y) => { if (!a.free(x, y)) return; a.reserve(x, y); a.hz({ k: 'maw', x: x * TILE + 8, y: y * TILE + 9, st: 'ready', t: 0 }); };
function swinger(a, m, x, y, amp, ph) { const X = x * TILE + 8, n = Math.ceil(amp / TILE); for (let i = -n; i <= n; i++) a.reserve(x + i, y); a.hz({ k: 'log', x: X, y: y * TILE + 9, amp, ph, st: 'idle', t: 0 }); }
function fairy(a, p, q, col) { if (!a.free(...p) || !a.free(...q)) return; a.reserve(...p); a.reserve(...q); const c = o => [o[0] * TILE + 8, o[1] * TILE + 8]; for (const [s, t] of [[p, q], [q, p]]) a.hz({ k: 'fring', x: c(s)[0], y: c(s)[1], to: c(t), col, st: 'idle', t: 0 }); }
function meadow(a, m, r, cx, cy, rx, ry) { // a patch of tall grass (tiles)
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 0.8 + r() * 0.35 && a.free(x, y)) a.hz({ k: 'grass', x: x * TILE + 8, y: y * TILE + 15, gx: x, gy: y, v: Math.floor(r() * 4), st: 'idle', t: 0 });
}
function copse(a, r, x, y, n) { a.pillar(x, y); for (; n > 1; n--) a.pillar(x + RI(r, -1, 1), y + RI(r, -1, 1)); }
function flowers(a, m, r, n) { for (; n > 0; n--) { const q = r(); a.prop(q < 0.4 ? 'puffcap' : q < 0.62 ? 'dewbell' : 'hushbell', RI(r, m.tx0 + 2, m.tx1 - 2), RI(r, m.ty0 + 2, m.ty1 - 2)); } }
function dress(a, m, r, n) { // a bit of everything, all over: trees, blooms, pots of honey, a log
  for (; n > 0; n--) { const x = RI(r, m.tx0 + 1, m.tx1 - 1), y = RI(r, m.ty0 + 1, m.ty1 - 1), q = r(); if (q < 0.3) copse(a, r, x, y, RI(r, 1, 3)); else if (q < 0.62) a.candle(x, y); else if (q < 0.74) a.urn(x, y); else if (q < 0.84) a.crate(x, y); else if (q < 0.93) a.tomb(x, y); else meadow(a, m, r, x, y, 2.4, 1.7); }
}
const arc = (cx, cy, rx, ry, a0, a1) => { const s = new Map(), n = Math.ceil((a1 - a0) * Math.max(rx, ry) * 2); for (let i = 0; i <= n; i++) { const b = a0 + (a1 - a0) * i / n, x = Math.round(cx + Math.cos(b) * rx), y = Math.round(cy + Math.sin(b) * ry); s.set(x + ',' + y, [x, y]); } return [...s.values()]; };
const rowOf = (x0, x1, y) => Array.from({ length: x1 - x0 + 1 }, (_, i) => [x0 + i, y]), colOf = (x, y0, y1) => Array.from({ length: y1 - y0 + 1 }, (_, i) => [x, y0 + i]);
const seg = (x, y, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1))); return Math.hypot(x - ax - vx * t, y - ay - vy * t); };

const R = (size, build, o = {}) => ({ type: 'combat', dg: 'gloam', size, build, ...o }), TRAPS = { traps: true };
export const GLOAM_TEMPLATES = {
  // ---------------- plain rooms
  old_grove: R([18, 23, 12, 15], (m, a, r) => { // an uneven clearing with a few very old trees
    a.cave(oval(m, r, 2.8)); a.bigPillar(m.dcx - RI(r, 4, 6), m.dcy - RI(r, 1, 3)); a.bigPillar(m.dcx + RI(r, 3, 5), m.dcy + RI(r, 0, 2)); dress(a, m, r, 9);
  }),
  fallen_giant: R([19, 24, 12, 14], (m, a, r) => { // a huge tree came down across the clearing: fight around it, or through the gaps
    const s = r() < 0.5 ? 1 : -1; a.cave(oval(m, r, 4));
    for (let x = m.tx0 + 3; x < m.tx1 - 2; x += 2) if ((x - m.tx0) % 8 < 5) a.tomb(x, Math.round(m.dcy + s * (x - m.dcx) * 0.3));
    for (const [x, y] of corners(m)) copse(a, r, x + (x < m.dcx ? 1 : -1), y, 2); meadow(a, m, r, m.dcx - 5, m.dcy + 3 * s, 3, 2); dress(a, m, r, 5);
  }),
  toadstool_ring: R([17, 20, 13, 15], (m, a, r) => { // a round clearing: a standing stone in a ring of glowing toadstools
    a.cave(oval(m, r)); a.statue(m.dcx, m.dcy); for (let i = 0; i < 10; i++) a.candle(...onRing(m, i / 10, 0.42)); for (let i = 0; i < 7; i++) if (r() < 0.75) a.pillar(...onRing(m, i / 7 + 0.05, 0.76)); flowers(a, m, r, 2);
  }),
  the_brook: R([20, 24, 12, 14], (m, a, r) => { // a stream winds through (wading is slow), with blooms on both banks
    const w = wavy(r, 1.6); for (let x = m.tx0; x <= m.tx1; x += 2) { const y = m.dcy + w(x - m.tx0); if (Math.abs(x - m.dcx) > 2) a.deep(x * TILE + 8, y * TILE + 8, 21, 15); else a.puddle(x * TILE + 8, y * TILE + 8, 18, 12); if (r() < 0.35) a.candle(x, Math.round(y + (r() < 0.5 ? -2 : 2))); }
    for (let i = 0; i < 6; i++) copse(a, r, RI(r, m.tx0 + 1, m.tx1 - 1), r() < 0.5 ? m.ty0 + RI(r, 0, 2) : m.ty1 - RI(r, 0, 2), 2);
  }),
  tall_meadow: R([19, 24, 13, 15], (m, a, r) => { // grass as high as your helmet. Something's in it
    a.cave(oval(m, r, 3)); copse(a, r, m.dcx - 6, m.dcy - 2, 2); copse(a, r, m.dcx + 6, m.dcy + 2, 2); a.statue(m.dcx + RI(r, -2, 2), m.dcy - 3);
    for (const [f, k] of [[0.1, 0.5], [0.35, 0.52], [0.6, 0.5], [0.85, 0.55]]) { const [x, y] = onRing(m, f, k); meadow(a, m, r, x, y, 3.6, 2.4); } meadow(a, m, r, m.dcx, m.dcy + 1, 2.6, 1.8); flowers(a, m, r, 1);
  }),
  standing_stones: R([19, 22, 13, 15], (m, a, r) => { // two rows of old stones, curving like a pair of hands
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const b = -0.85 + i * 0.57; a.statue(Math.round(m.dcx + s * Math.cos(b) * (m.w / 2 - 3)), Math.round(m.dcy + Math.sin(b) * (m.h / 2 - 1.5))); }
    a.puddle(m.dcx * TILE + 8, m.dcy * TILE + 8, 30, 14); for (let i = 0; i < 6; i++) a.candle(m.dcx + RI(r, -4, 4), m.dcy + RI(r, -3, 3)); for (const [x, y] of corners(m)) copse(a, r, x, y, 3); dress(a, m, r, 2);
  }),
  clover_hollow: R([21, 25, 14, 16], (m, a, r) => { // four round clearings grown into one another
    const P = [[-0.27, -0.2], [0.27, -0.2], [-0.27, 0.22], [0.27, 0.22]].map(([x, y]) => [m.tx0 + m.w * (0.5 + x), m.ty0 + m.h * (0.5 + y), m.h * 0.3 + r() * 0.8]);
    a.cave((x, y) => P.some(([cx, cy, q]) => Math.hypot((x + 0.5 - cx) / 1.3, y + 0.5 - cy) < q) || Math.hypot((x - m.dcx) / 1.6, y - m.dcy) < 3.4);
    P.forEach(([x, y], i) => { x = Math.floor(x); y = Math.floor(y); [() => a.bigPillar(x, y), () => meadow(a, m, r, x, y, 3, 2), () => a.statue(x, y), () => flowers(a, { ...m, tx0: x - 4, tx1: x + 4, ty0: y - 3, ty1: y + 3 }, r, 2)][(i + RI(r, 0, 3)) % 4](); a.candle(x + 3, y + 1); });
  }),
  forest_trail: R([22, 26, 14, 17], (m, a, r) => { // an old trail that bends through the trees
    const w = wavy(r, 1), s = r() < 0.5 ? 1 : -1, y0 = m.ty0 + m.h / 2 - 0.5; a.cave((x, y) => { const f = (x - m.tx0) / m.w; return Math.abs(y - y0 - s * Math.sin(f * TAU) * (m.h / 2 - 3.6) - w(x - m.tx0) * 0.4) < 3.7; });
    for (let i = 0; i < 6; i++) a.candle(RI(r, m.tx0 + 1, m.tx1 - 1), RI(r, m.ty0 + 1, m.ty1 - 1)); for (let i = 0; i < 4; i++) a.pillar(RI(r, m.tx0 + 3, m.tx1 - 3), RI(r, m.ty0 + 2, m.ty1 - 2)); meadow(a, m, r, m.tx0 + 6, m.dcy, 3, 2); dress(a, m, r, 3);
  }),
  thicket: R([18, 22, 13, 15], (m, a, r) => { // hedges of young trees, with winding ways between them
    for (let y = m.ty0 + 2, i = 0; y < m.ty1 - 1; y += 3, i++) { const g = [RI(r, m.tx0 + 2, m.dcx - 2), RI(r, m.dcx + 2, m.tx1 - 2)]; for (let x = m.tx0 + (i % 2 ? 0 : 2); x <= m.tx1 - (i % 2 ? 2 : 0); x++) if (g.every(q => Math.abs(x - q) > 1) && r() < 0.62) a.pillar(x, y); }
    for (let i = 0; i < 5; i++) a.candle(RI(r, m.tx0 + 1, m.tx1 - 1), RI(r, m.ty0 + 1, m.ty1 - 1)); a.urn(m.tx0, m.ty0); a.crate(m.tx1, m.ty1);
  }),
  // ---------------- rooms with living traps
  root_ring: R([18, 22, 13, 15], (m, a, r) => { // a ring of roots shuts around the middle, then opens and the outside sprouts instead
    a.cave(oval(m, r, 3)); const cx = m.dcx, cy = m.dcy, g = r() * TAU;
    for (const o of [0, Math.PI]) roots(a, arc(cx, cy, 5.2, 3.6, g + o + 0.42, g + o + Math.PI - 0.42), 0); // (two gaps, always)
    for (let i = 0; i < 4; i++) { const b = i * TAU / 4 + 0.78, [c, s] = [Math.cos(b), Math.sin(b)]; roots(a, [0.62, 0.72, 0.82, 0.92].map(k => [Math.round(cx + c * m.w / 2 * k * 1.1), Math.round(cy + s * m.h / 2 * k * 1.1)]), 3.7); }
    a.statue(cx, cy); for (let i = 0; i < 6; i++) a.candle(...onRing(m, i / 6, 0.8));
  }, TRAPS),
  root_maze: R([20, 24, 13, 15], (m, a, r) => { // fences of roots that keep swapping places
    for (let i = 0, x = m.tx0 + 4; x < m.tx1 - 2; x += 4, i++) { const g = RI(r, m.ty0 + 2, m.ty1 - 2), h = RI(r, m.ty0 + 2, m.ty1 - 2); roots(a, colOf(x, m.ty0, m.ty1).filter(([, y]) => Math.abs(y - g) > 1 && Math.abs(y - h) > 1), i % 2 ? 3.7 : 0); }
    for (const [x, y] of corners(m)) copse(a, r, x, y, 2); for (let i = 0; i < 5; i++) a.candle(RI(r, m.tx0 + 1, m.tx1 - 1), RI(r, m.ty0 + 1, m.ty1 - 1));
  }, TRAPS),
  creeper_crossing: R([19, 23, 12, 15], (m, a, r) => { // creepers race through the undergrowth
    creeper(a, m, r, true, m.py0 + m.ph * 0.27, 0); creeper(a, m, r, true, m.py0 + m.ph * 0.73, 2.2); creeper(a, m, r, false, m.px0 + m.pw * 0.3, 1.1); creeper(a, m, r, false, m.px0 + m.pw * 0.7, 3.3); dress(a, m, r, 9);
  }, TRAPS),
  snapjaw_garden: R([18, 22, 12, 15], (m, a, r) => { // hungry plants, half hidden in the grass
    a.cave(oval(m, r, 3)); for (let i = 0; i < 9; i++) maw(a, RI(r, m.tx0 + 2, m.tx1 - 2), RI(r, m.ty0 + 2, m.ty1 - 2)); for (let i = 0; i < 3; i++) meadow(a, m, r, RI(r, m.tx0 + 4, m.tx1 - 4), RI(r, m.ty0 + 3, m.ty1 - 3), 2.8, 1.9); dress(a, m, r, 5);
  }, TRAPS),
  fairy_circles: R([20, 24, 13, 15], (m, a, r) => { // toadstool rings that swap you across the room, a hedge down the middle, and a creeper or two
    for (let y = m.ty0; y <= m.ty1; y++) if (Math.abs(y - m.dcy) > 2) a.pillar(m.dcx + (y % 2), y);
    fairy(a, [m.tx0 + 3, m.ty0 + 2], [m.tx1 - 3, m.ty1 - 2], 'moon'); fairy(a, [m.tx0 + 3, m.ty1 - 2], [m.tx1 - 3, m.ty0 + 2], 'violet'); creeper(a, m, r, false, m.px0 + m.pw * 0.27, 0); creeper(a, m, r, false, m.px0 + m.pw * 0.73, 2.4); dress(a, m, r, 5);
  }, TRAPS),
  swinging_logs: R([20, 24, 13, 15], (m, a, r) => { // someone hung these up. Nobody took them down
    for (let i = 0; i < 3; i++) swinger(a, m, m.dcx + [-3, 3, -1][i], m.ty0 + 3 + Math.round(i * (m.h - 7) / 2), 78, i * 1.3); for (const x of [m.tx0 + 1, m.tx1 - 1]) for (let y = m.ty0 + 1; y < m.ty1; y += 4) copse(a, r, x, y, 2); dress(a, m, r, 5);
  }, TRAPS),
  flower_garden: R([18, 22, 12, 15], (m, a, r) => { // beds of flowers, all of them worth hitting. Or not
    a.cave(oval(m, r, 3.4)); for (const [f, k] of [[0.12, 0.55], [0.38, 0.55], [0.62, 0.55], [0.88, 0.55]]) { const [x, y] = onRing(m, f, k), kind = ['puffcap', 'hushbell', 'puffcap', 'dewbell'][Math.floor(f * 4)]; for (const [dx, dy] of [[0, 0], [2, 0], [1, 1]]) a.prop(dx + dy === 0 || kind !== 'dewbell' ? kind : 'puffcap', x + dx, y + dy); }
    maw(a, m.dcx - 3, m.dcy); maw(a, m.dcx + 3, m.dcy); a.statue(m.dcx, m.dcy - 1); for (let i = 0; i < 9; i++) a.candle(RI(r, m.tx0 + 1, m.tx1 - 1), RI(r, m.ty0 + 1, m.ty1 - 1));
  }, TRAPS),
  // ---------------- big rooms (2 or 4 cells of the floor's grid)
  old_king: R([48, 52, 34, 37], (m, a, r) => { // the oldest tree in the wood stands in the middle, wider than a house
    const o = oval(m, r, 2.6), cx = m.tx0 + m.w / 2 - 0.5, cy = m.ty0 + m.h / 2 - 0.5; a.cave((x, y) => o(x, y) && Math.hypot((x - cx) / 1.25, y - cy) > 6.2 + 0.7 * Math.sin(Math.atan2(y - cy, x - cx) * 5));
    for (let i = 0; i < 6; i++) { const b = i * TAU / 6 + 0.3, c = Math.cos(b), s = Math.sin(b); roots(a, Array.from({ length: 5 }, (_, j) => [Math.round(cx + c * (11 + j) * 1.25), Math.round(cy + s * (9 + j * 0.8))]), i % 2 ? 3.7 : 0); }
    for (let i = 0; i < 5; i++) { const [x, y] = onRing(m, i / 5 + 0.08, 0.76); meadow(a, m, r, x, y, 4, 2.6); } flowers(a, m, r, 7); dress(a, m, r, 34);
  }, { span: [2, 2], traps: true }),
  wandering_wood: R([49, 53, 34, 38], (m, a, r) => { // clearings joined by winding trails; fairy rings are the shortcuts
    const P = [[0.2, 0.24], [0.5, 0.2], [0.8, 0.26], [0.22, 0.74], [0.52, 0.78], [0.8, 0.72], [0.5, 0.5]].map(([x, y]) => [m.tx0 + m.w * x, m.ty0 + m.h * y, 5 + r() * 1.6]), J = [[0, 1], [1, 2], [0, 3], [3, 4], [4, 5], [2, 5], [6, 1], [6, 4], [6, 3], [6, 2]], w = wavy(r, 0.5);
    a.cave((x, y) => P.some(([cx, cy, q]) => Math.hypot((x - cx) / 1.35, y - cy) < q + w(x + y) * 0.6) || J.some(([i, j]) => seg(x + w(y), y + w(x), P[i][0], P[i][1], P[j][0], P[j][1]) < 2.2));
    fairy(a, [Math.round(P[0][0]), Math.round(P[0][1])], [Math.round(P[5][0]), Math.round(P[5][1])], 'moon'); fairy(a, [Math.round(P[2][0]), Math.round(P[2][1])], [Math.round(P[3][0]), Math.round(P[3][1])], 'violet'); a.statue(Math.round(P[6][0]), Math.round(P[6][1]));
    for (const i of [1, 4]) meadow(a, m, r, P[i][0], P[i][1], 4, 2.6); flowers(a, m, r, 6); dress(a, m, r, 34);
  }, { span: [2, 2] }),
  long_glade: R([47, 52, 14, 17], (m, a, r) => { // a long open glade, sunk in grass
    a.cave(oval(m, r, 5)); for (let i = 0; i < 6; i++) meadow(a, m, r, m.tx0 + 5 + i * (m.w - 10) / 5, m.dcy + (i % 2 ? 3 : -3), 3.8, 2.3); for (let i = 0; i < 4; i++) a.bigPillar(m.tx0 + 8 + Math.round(i * (m.w - 18) / 3), m.dcy + (i % 2 ? -4 : 3)); flowers(a, m, r, 4); dress(a, m, r, 14);
  }, { span: [2, 1] }),
  deer_run: R([47, 52, 15, 17], (m, a, r) => { // a wide track with logs swinging over it and creepers running across
    a.cave(oval(m, r, 6)); for (let i = 0; i < 3; i++) swinger(a, m, m.tx0 + 10 + Math.round(i * (m.w - 20) / 2), m.dcy + [-4, 4, -2][i], 84, i * 1.7); for (const f of [0.25, 0.5, 0.75]) creeper(a, m, r, false, m.px0 + m.pw * f, f * 7); dress(a, m, r, 18);
  }, { span: [2, 1], traps: true }),
  sunken_trail: R([18, 23, 34, 37], (m, a, r) => { // a stream runs the whole length, and roots keep closing the ways across
    const w = wavy(r, 1.7); a.cave(oval(m, r, 5)); for (let y = m.ty0 + 3; y < m.ty1 - 1; y += 2) if (!m.ly.some(l => Math.abs(l - y) < 2)) a.deep((m.dcx + w(y - m.ty0)) * TILE + 8, y * TILE + 8, 24, 18);
    m.ly.forEach((l, i) => { roots(a, colOf(m.dcx - 5, l - 4, l + 1), i ? 3.7 : 0); roots(a, colOf(m.dcx + 5, l - 1, l + 4), i ? 0 : 3.7); }); dress(a, m, r, 18); flowers(a, m, r, 3);
  }, { span: [1, 2], traps: true }),
  twin_clearings: R([19, 24, 34, 37], (m, a, r) => { // two round clearings and a narrow way between them
    const c = [m.ty0 + 8.5, m.ty1 - 8.5], w = wavy(r, 0.6); a.cave((x, y) => c.some(q => Math.hypot((x - m.dcx) / (m.w / 2 - 0.6), (y - q) / 8.4) < 1 + w(x + y) * 0.05) || Math.abs(x - m.dcx + w(y)) < 3);
    a.bigPillar(m.dcx - 4, Math.round(c[0]) - 1); a.bigPillar(m.dcx + 3, Math.round(c[1])); meadow(a, m, r, m.dcx + 5, c[0] + 2, 3.4, 2.6); meadow(a, m, r, m.dcx - 5, c[1] - 2, 3.4, 2.6); for (let i = 0; i < 4; i++) maw(a, m.dcx + RI(r, -7, 7), RI(r, m.ty0 + 3, m.ty1 - 3)); flowers(a, m, r, 3); dress(a, m, r, 16);
  }, { span: [1, 2] }),
  // ---------------- the boss clearing
  boss_gloam: { type: 'boss', dg: 'gloam', size: [23, 23, 15, 15], build(m, a) {
    for (const [x, y] of [[m.tx0 + 2, m.ty0 + 2], [m.tx1 - 2, m.ty0 + 2], [m.tx0 + 2, m.ty1 - 2], [m.tx1 - 2, m.ty1 - 2]]) { a.pillar(x, y); a.pillar(x + (x < m.dcx ? 1 : -1), y); }
    for (const [x, y] of [...corners(m), [m.dcx - 5, m.ty0], [m.dcx + 5, m.ty0], [m.dcx - 5, m.ty1], [m.dcx + 5, m.ty1], [m.tx0, m.dcy - 4], [m.tx1, m.dcy - 4], [m.tx0, m.dcy + 4], [m.tx1, m.dcy + 4]]) a.candle(x, y);
  } },
};

// ================================================================= running them (host) and drawing them (everyone)
const CYC = 7.4, UP = 4.2, bodyR = o => Math.min(o.r || 5, 12);
const on3 = (x, y, h, w = 8) => Math.abs(x - h.x) < w && Math.abs(y - h.y) < w;
const wild = (ex, x, y, r, dmg, kb, heavy) => { for (const e of G.enemies) if (!e.dead && e !== ex && !e.boss && Math.hypot(e.x - x, (e.y - y) / 0.62) < r + bodyR(e) * 0.6) e.hurt(e.prop ? 99 : dmg, e.x - x, e.y - y, kb, heavy); };
function openSpot(x, y, r) { for (let i = 1; i < 60; i++) { const a = i * 2.4, d = 4 + i * 1.1, X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d; if (free(X, Y, r)) return [X, Y]; } return null; }
function setRoot(h, up) { const L = G.level, i = h.gy * L.cols + h.gx; L.tiles[i] = up ? T.OBST : T.FLOOR; forgetPaths(); }
const inTile = (o, h, r) => Math.abs(o.x - h.x) < 9 + r && Math.abs(o.y - h.y) < 9 + Math.max(2, r / 2);
const lastHop = new WeakMap();
const logX = h => h.x + Math.sin(h.t * 1.9) * h.amp;

Object.assign(KINDS, {
  root: {
    update(h, dt, m, on, live, prev) {
      const c = (G.t + h.ph) % CYC, want = !on || !m.active || m.cleared ? 'idle' : c < 3.2 ? 'idle' : c < UP ? 'warn' : 'up'; h.t = c;
      if (want === prev || (want === 'up' && prev !== 'warn')) { // (nothing new, or it never gave a warning)
        if (prev === 'up') for (const o of [...live, ...G.enemies]) if (!o.dead && !o.fly && !o.boss && o.x > h.gx * TILE && o.x < h.gx * TILE + 16 && o.y > h.gy * TILE && o.y < h.gy * TILE + 16) { const s = openSpot(o.x, o.y, bodyR(o)); if (s) { if (o.kid != null && o !== G.me) G.hopTo(o, ...s); else { o.x = s[0]; o.y = s[1]; } } }
        return;
      }
      if (prev === 'up') { setRoot(h, false); h.st = want; return; }
      if (want !== 'up') { h.st = want; return; }
      const hit = [...live, ...G.enemies].filter(o => !o.dead && !(o.fly && o.z > 3) && inTile(o, h, bodyR(o)));
      if (!hit.length) { h.st = 'up'; setRoot(h, true); }
      else { // someone's in the way: it bursts under them instead of standing
        h.st = 'broken';
        for (const o of hit) if (on3(o.x, o.y, h, 11)) o.kind ? o.boss || o.hurt(o.prop ? 99 : 26, o.x - h.x, o.y - h.y, 120, false) : o.state !== 'dash' && hurtK(o, 15, h.x, h.y + 4);
      }
      burst(h);
    },
    enter(h, st, prev) { if (st === 'up') { setRoot(h, true); const p = G.me; if (p && !p.dead && inTile(p, h, p.r) && !free(p.x, p.y, p.r)) { const s = openSpot(p.x, p.y, p.r); if (s) { p.x = s[0]; p.y = s[1]; } } } else if (prev === 'up') setRoot(h, false); if (st === 'up' || st === 'broken') burst(h); },
    ground(c, h) {
      const X = h.gx * TILE, Y = h.gy * TILE, k = h.st === 'warn' ? (h.t - 3.2) / (UP - 3.2) : 0, q = hash(h.gx, h.gy, 61);
      c.fillStyle = '#0e1613'; c.globalAlpha = 0.7; c.fillRect(X + 2, Y + 4 + Math.floor(q * 3), 12, 2); c.fillRect(X + 5 + Math.floor(q * 4), Y + 3, 2, 10); c.fillStyle = BARK[3]; c.globalAlpha = 0.9; c.fillRect(X + 4, Y + 8, 4, 1); c.fillRect(X + 9, Y + 5, 3, 1); c.fillRect(X + 7, Y + 11, 4, 1); // where roots sleep
      if (k && FA.on) { c.globalAlpha = 0.25 + 0.45 * k; c.fillStyle = hatchFill(c); c.fillRect(X, Y, 16, 16); c.globalAlpha = 1; itemRise(c, 'roots', h.x + Math.sin(G.t * 40), Y + 13, 0.12 + 0.12 * k); }
      else if (k) { c.globalAlpha = 0.14 + 0.28 * k; c.fillStyle = k > 0.8 && Math.floor(G.t * 20) % 2 ? '#ff6a4a' : '#ff3a2a'; c.fillRect(X, Y, 16, 16); c.globalAlpha = 1; for (let i = 0; i < 3; i++) { const n = Math.round(4 * k + Math.sin(G.t * 30 + i)); c.fillStyle = OUT; c.fillRect(X + 2 + i * 5, Y + 11 - n - (i % 2) * 3, 3, n + 1); c.fillStyle = BARK[4]; c.fillRect(X + 3 + i * 5, Y + 11 - n - (i % 2) * 3, 1, n); } }
      c.globalAlpha = 1;
    },
    things(out, h) { if (h.st === 'up' || (h.st === 'broken' && h.t < UP + 0.35)) out.push({ y: h.y + 7, draw: c => drawRoot(c, h) }); },
  },
  creep: { // idle 2.6s, the crack shows for 1s, then thorns run down it
    update(h, dt, m, on, live, prev) {
      const run = h.pts.length * 0.06, c = (G.t + h.ph) % (3.6 + run + 0.9), was = h.t; h.t = c;
      h.st = !on || (!m.active && m.cleared) || c < 2.6 || c > 3.6 + run + 0.4 ? 'idle' : c < 3.6 ? 'warn' : prev === 'idle' ? 'idle' : 'roll';
      if (h.st !== 'roll') return;
      if (prev !== 'roll') { h.hit = new Set(); if (near(...h.pts[0], 260)) sfx.rumble(); }
      h.pts.forEach(([x, y], i) => { const t = 3.6 + i * 0.06; if (c < t || c > t + 0.16) return; for (const k of live) if (!h.hit.has(k) && k.state !== 'dash' && dist(k.x, k.y, x, y) < 10 + k.r * 0.5) { h.hit.add(k); hurtK(k, 16, x, y); } if (was < t) for (const e of G.enemies) if (!e.dead && !e.boss && !h.hit.has(e) && !(e.fly && e.z > 3) && dist(e.x, e.y, x, y) < 10 + bodyR(e) * 0.5) { h.hit.add(e); e.hurt(e.prop ? 99 : 26, e.x - x, e.y - y, 120, false); } });
    },
    enter(h, st) { if (st === 'roll' && near(...h.pts[0], 260)) sfx.rumble(); },
    ground(c, h) {
      const k = h.st === 'warn' ? h.t - 2.6 : 0; for (const [lw, col, al] of [[3, '#0e1613', 0.65], [1, k ? '#ff6a4a' : BARK[3], k ? 0.9 : 0.8], ...(k ? [[17, k > 0.8 && Math.floor(G.t * 20) % 2 ? '#ff6a4a' : '#ff3a2a', 0.1 + 0.25 * k]] : [])]) { c.globalAlpha = al; if (FA.on && lw > 3) { c.strokeStyle = hatchFill(c); c.globalAlpha = 0.25 + 0.4 * k; } else c.strokeStyle = col; if (FA.on && lw <= 3) { h.pts.forEach((q, i) => i && pixLine(c, h.pts[i - 1][0], h.pts[i - 1][1], q[0], q[1], col, lw)); continue; } c.lineWidth = lw; c.beginPath(); h.pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke(); } c.globalAlpha = 1;
    },
    things(out, h) { if (h.st === 'roll') h.pts.forEach(([x, y], i) => { const a = h.t - 3.6 - i * 0.06; if (a > 0 && a < 0.4) out.push({ y: y + 2, draw: c => thorns(c, x, y, a < 0.06 ? a / 0.06 : Math.max(0, 1 - (a - 0.16) / 0.24)) }); }); },
  },
  maw: { rest: 'ready',
    update(h, dt, m, on, live) {
      h.t += dt;
      if (h.st === 'ready' && on && live.some(k => dist(k.x, k.y, h.x, h.y) < 20)) { h.st = 'shake'; h.t = 0; if (near(h.x, h.y, 160)) sfx.telegraph(); }
      else if (h.st === 'shake' && h.t >= 0.6) { h.st = 'gone'; h.t = 0; for (const k of live) if (k.state !== 'dash' && Math.hypot(k.x - h.x, (k.y - h.y) / 0.62) < 19) hurtK(k, 19, h.x, h.y - 3, true); wild(null, h.x, h.y, 19, 34, 60, true); snap(h); }
      else if (h.st === 'gone' && h.t >= 5) { h.st = 'ready'; h.t = 0; }
    },
    enter(h, st, prev) { if (st === 'gone' && prev === 'shake') snap(h); },
    ground(c, h) { if (h.st === 'shake') warnEllipse(c, h.x, h.y, 20, 13, h.t / 0.6); c.globalAlpha = 1; },
    things(out, h) { out.push({ y: h.y + 3, draw: c => drawMaw(c, h) }); },
  },
  log: {
    update(h, dt, m, on, live, prev) {
      if (!on || (!m.active && m.cleared)) { h.st = 'idle'; h.t = 0; return; }
      const x0 = logX(h); h.t = prev === 'idle' ? 0 : (h.t + dt) % (TAU / 1.9); h.st = 'roll'; h.hits ||= new Map();
      const x = logX(h), s = Math.sign(x - x0) || 1; if (Math.abs(x - x0) < 0.4) return; // (nearly still at the ends of its swing)
      for (const o of [...live, ...G.enemies]) if (!o.dead && !o.boss && (h.hits.get(o) || 0) < G.t && Math.abs(o.y - h.y) < 9 && Math.abs(o.x - x) < 12 + bodyR(o) * 0.5 && !(o.z > 14)) { h.hits.set(o, G.t + 0.9); if (o.kind) o.hurt(o.prop ? 99 : 38, s, 0, 260, true); else if (o.state !== 'dash') hurtK(o, 19, x - s * 12, h.y, true); if (near(x, h.y, 220)) { sfx.hit(true); shake(1.5); } }
      if (Math.abs(x - h.x) < 6 && near(x, h.y, 170)) sfx.whoosh();
    },
    ground(c, h) { c.globalAlpha = 0.16; c.fillStyle = '#ff6a4a'; c.fillRect(h.x - h.amp - 10, h.y - 7, h.amp * 2 + 20, 1); c.fillRect(h.x - h.amp - 10, h.y + 7, h.amp * 2 + 20, 1); c.globalAlpha = 0.35; c.fillStyle = '#000'; c.beginPath(); c.ellipse(logX(h), h.y + 1, 13, 6, 0, 0, TAU); c.fill(); c.globalAlpha = 1; },
    things(out, h) { out.push({ y: h.y + 6, draw: c => drawLog(c, h) }); },
  },
  fring: {
    update(h, dt, m, on, live) {
      h.t += dt; if (h.st === 'pulse' && h.t > 0.35) { h.st = 'idle'; h.t = 0; }
      if (on) for (const k of live) { const was = lastHop.get(k); if (was && dist(k.x, k.y, was[0], was[1]) > 24) lastHop.delete(k);
        if (!lastHop.has(k) && Math.hypot(k.x - h.x, (k.y - h.y) / 0.8) < 9) { lastHop.set(k, h.to); G.hopTo(k, h.to[0], h.to[1]); for (const o of G.level.hx) if (o.k === 'fring' && ((o.x === h.x && o.y === h.y) || (o.x === h.to[0] && o.y === h.to[1]))) { o.st = 'pulse'; o.t = 0; pop(o); } break; } }
    },
    enter(h, st) { if (st === 'pulse') pop(h); },
    ground(c, h) {
      const P = GLOW[h.col], p = 0.5 + 0.5 * Math.sin(G.t * 2 + h.x); fxLoop(c, 'sigil', P.glow, h.x, h.y, { s: h.st === 'pulse' ? 0.55 : 0.4, sy: 0.73, a: h.st === 'pulse' ? 1 : 0.55 + 0.25 * p, fps: 9 }); c.globalAlpha = 0.12 + 0.1 * p + (h.st === 'pulse' ? 0.4 : 0); c.fillStyle = P.glow; c.beginPath(); c.ellipse(h.x, h.y, 15, 11, 0, 0, TAU); c.fill(); c.globalAlpha = 1;
      for (let i = 0; i < 9; i++) { const a = i * TAU / 9, x = Math.round(h.x + Math.cos(a) * 15), y = Math.round(h.y + Math.sin(a) * 11); c.fillStyle = OUT; c.fillRect(x - 2, y - 5, 5, 6); c.fillStyle = '#cfc4a8'; c.fillRect(x, y - 2, 1, 2); c.fillStyle = P.M; c.fillRect(x - 1, y - 4, 3, 2); c.fillStyle = P.L; c.fillRect(x - 1, y - 4, 1, 1); }
      for (let i = 0; i < 3; i++) { const a = G.t * 1.6 + i * TAU / 3; c.fillStyle = P.L; c.fillRect(Math.round(h.x + Math.cos(a) * 7), Math.round(h.y - 3 - ((G.t * 9 + i * 5) % 12) + Math.sin(a) * 3), 1, 1); }
    },
  },
  grass: { things(out, h) { out.push({ y: h.y + 1, draw: c => drawGrass(c, h) }); } },
});

function burst(h) { dust(h.x, h.y, 4, '#4a3a2c'); spark(h.x, h.y, 5, '#66503c', 4, 90, 0.35); if (near(h.x, h.y, 200)) { sfx.rumble(); shake(1.2); } }
function snap(h) { spark(h.x, h.y - 4, 6, '#f0708c', 8, 110, 0.3); if (near(h.x, h.y, 200)) { sfx.hit(true); shake(1.5); } }
function pop(h) { const P = GLOW[h.col]; ring(h.x, h.y, P.glow, 3, 26, 0.35); spark(h.x, h.y, 8, P.L, 14, 90, 0.5); if (near(h.x, h.y, 240)) sfx.portal(); }

// ---------------- the drawings
const PIC = {}, pic = (k, w, h, fn) => (PIC[k] ||= canvas(w, h, fn)), px = (x, X, Y, c, w = 1, h = 1) => { x.fillStyle = c; x.fillRect(X, Y, w, h); };
function drawRoot(c, h) { // a tangle of roots, one tile wide, tall enough to hide behind
  const v = Math.floor(hash(h.gx, h.gy, 62) * 3), a = h.t - UP, k = h.st === 'broken' ? Math.max(0, 1 - a / 0.35) : Math.min(1, a / 0.12) * Math.min(1, (CYC - h.t) / 0.25), done = itemRise(c, 'roots', h.x, h.y + 7, k, { flip: v % 2 }), img = !done && pic('root' + v, 22, 32, x => {
    for (const pass of [0, 1]) for (let i = 0; i < 4; i++) { const bx = 4 + i * 4.6, H = 19 + hash(i, v, 63) * 10; for (let j = 0; j < H; j++) { const w = Math.max(1, Math.round(4.4 * (1 - j / H) + 0.6)), X = Math.round(bx + Math.sin(j * 0.28 + i * 2 + v) * 2.4 - w / 2), Y = 31 - j; if (!pass) px(x, X - 1, Y - 1, OUT, w + 2, 3); else { px(x, X, Y, BARK[3], w); px(x, X, Y, BARK[5]); if (w > 2) px(x, X + w - 1, Y, BARK[2]); if (j % 6 === 3) px(x, X - 1, Y, '#4f8a58'); } } }
  });
  const H = Math.round(32 * k); if (!done && H > 1) c.drawImage(img, 0, 0, 22, H, Math.round(h.x) - 11, Math.round(h.y) + 8 - H, 22, H);
}
export function thorns(c, x, y, k, col = GLOW.rose) { x = Math.round(x); y = Math.round(y); if (itemRise(c, 'thornspikes', x, y + 3, k, { flip: x % 2 })) return; for (const [o, H] of [[-5, 9], [4, 10], [0, 16]]) { const t = Math.round(H * k); if (t < 2) continue; c.fillStyle = OUT; c.beginPath(); c.moveTo(x + o - 4, y + 2); c.lineTo(x + o + 4, y + 2); c.lineTo(x + o + 1, y - t - 1); c.fill(); c.fillStyle = BARK[4]; c.beginPath(); c.moveTo(x + o - 2.5, y + 1); c.lineTo(x + o + 2.5, y + 1); c.lineTo(x + o + 0.5, y - t); c.fill(); c.fillStyle = col.M; c.fillRect(x + o, y - t, 1, Math.ceil(t * 0.35)); } }
function drawMaw(c, h) { // two spiked leaves on the ground: shut and small, wide open, then CLAP
  const x = Math.round(h.x), y = Math.round(h.y), open = h.st === 'shake' ? Math.min(1, h.t / 0.2) : h.st === 'gone' ? (h.t < 0.15 ? 0 : -1) : 0.35 + 0.06 * Math.sin(G.t * 2 + x), jit = h.st === 'shake' ? Math.round(Math.sin(G.t * 50)) : 0;
  if (FA.items) { const shut = h.st === 'gone', s = 1 + 0.04 * Math.sin(G.t * 2.4 + x); itemOn(c, open < 0 ? 'mawshut' : shut ? 'mawshut' : h.st === 'shake' ? 'mawopen' : 'mawidle', x + jit, y + 5, { s: h.st === 'shake' ? 1.15 : shut || h.t % 1 < 0 ? 1 : s, a: open < 0 ? 0.6 + 0.4 * Math.min(1, h.t / 5) : 1 }); return; }
  if (open < 0) { const g = Math.min(1, h.t / 5); c.globalAlpha = 0.6 + 0.4 * g; }
  const o = Math.max(0, open), w = 7 + 5 * o, t = open < 0 ? 5 : 8 - 4 * o;
  for (const s of [-1, 1]) { c.fillStyle = OUT; c.beginPath(); c.moveTo(x + jit, y + 4); c.quadraticCurveTo(x + s * w * 1.35 + jit, y + 3, x + s * w + jit, y - t - 1); c.quadraticCurveTo(x + s * 3 + jit, y - t * 0.4, x + jit, y - 2); c.fill();
    c.fillStyle = '#3f7a45'; c.beginPath(); c.moveTo(x + jit, y + 3); c.quadraticCurveTo(x + s * w * 1.2 + jit, y + 2, x + s * (w - 1) + jit, y - t); c.quadraticCurveTo(x + s * 3 + jit, y - t * 0.3, x + jit, y - 1); c.fill();
    if (o > 0.2) { c.fillStyle = GLOW.rose.D; c.beginPath(); c.moveTo(x + jit, y + 1); c.quadraticCurveTo(x + s * w * 0.9 + jit, y + 1, x + s * (w - 3) + jit, y - t + 2); c.lineTo(x + jit, y); c.fill(); c.fillStyle = GLOW.rose.M; c.fillRect(x + s * 4 + jit - 1, y - 1, 3, 1); }
    c.fillStyle = '#f4ecd0'; for (let i = 0; i < 3; i++) c.fillRect(Math.round(x + s * (w - i * 2.2)) + jit, Math.round(y - t - 1 + i * 2.6), 1, 3); }
  c.globalAlpha = 1;
}
function drawLog(c, h) { // hung on two vines from somewhere up in the leaves
  const x = Math.round(logX(h)), z = 5 + Math.abs(Math.sin(h.t * 1.9)) * 12, y = Math.round(h.y - z), ang = Math.sin(h.t * 1.9) * 0.28;
  for (const o of [-8, 8]) { c.strokeStyle = '#2f5a3a'; c.lineWidth = 1; for (let i = 0; i < 6; i++) { c.globalAlpha = 0.75 - i * 0.12; c.beginPath(); c.moveTo(x + o + (h.x - x) * i / 9, y - 8 - i * 14); c.lineTo(x + o + (h.x - x) * (i + 1) / 9, y - 8 - (i + 1) * 14); c.stroke(); } } c.globalAlpha = 1;
  if (itemAt(c, 'log', x, y - 5, { rot: -ang * 0.4 })) return;
  c.save(); c.translate(x, y - 5); c.rotate(-ang * 0.4); c.drawImage(pic('swinglog', 32, 14, q => { px(q, 1, 1, OUT, 30, 12); px(q, 0, 3, OUT, 32, 8); for (let Y = 2; Y < 12; Y++) for (let X = 2; X < 30; X++) px(q, X, Y, BARK[Math.max(1, Math.min(5, Math.round(4.6 - (Y - 2) * 0.36 + (Math.sin(Y * 2 + X * 0.1) > 0.6 ? -1 : 0))))]); for (const e of [1, 26]) { px(q, e, 3, BARK[5], 5, 8); px(q, e + 1, 5, BARK[3], 3, 4); } for (const X of [7, 23]) { px(q, X, 1, '#2f5a3a', 2, 12); px(q, X, 1, '#4f8a58', 1, 12); } }), -16, -7); c.restore();
}
function drawGrass(c, h) { // blades that lean away from whoever walks through
  let lean = Math.sin(G.t * 1.4 + h.gx * 0.7 + h.gy) * 0.6; for (const o of [...(G.knights?.length ? G.knights : [G.player]), ...G.enemies]) if (o && !o.dead && Math.abs(o.y - h.y + 5) < 13 && Math.abs(o.x - h.x) < 13) { lean += (h.x >= o.x ? 2 : -2) + Math.sin(G.t * 14 + h.gx) * 0.6; break; }
  const f = Math.max(-2, Math.min(2, Math.round(lean))), img = pic('grass' + h.v + f, 24, 24, x => { for (const pass of [0, 1]) for (let i = 0; i < 11; i++) { const bx = 3 + i * 1.8, u = Math.floor(hash(i, h.v, 67) * 7), H = 9 + hash(i, h.v, 64) * 11 - u, col = LEAF[hash(i, h.v, 68) < 0.22 ? 1 : 0][1 + Math.floor(hash(i, h.v, 65) * 3)] || '#4f8a58'; for (let j = 0; j < H; j++) { const X = Math.round(bx + f * (j / H) ** 2 * 3 + (hash(i, h.v, 66) - 0.5) * j * 0.3); pass ? px(x, X, 23 - u - j, j > H - 4 ? LEAF[0][4] : col, j < H * 0.6 ? 2 : 1) : px(x, X - 1, 23 - u - j, '#0c1613', 3); } } });
  c.drawImage(img, Math.round(h.x) - 12 + Math.round((hash(h.gx, h.gy, 69) - 0.5) * 7), h.y - 22 + Math.round((hash(h.gx, h.gy, 70) - 0.5) * 7));
}

// Monsters in tall grass: only their eyes show, until a knight comes close, they attack or they've been hurt.
G.grassHide = (c, e) => {
  const L = G.level; if (!L?.hx?.length || L.theme?.kit?.keg !== 'puffcap' || e.boss || e.prop || e.elite || e.moon) return false;
  const S = L.grassAt ||= new Set(L.hx.filter(h => h.k === 'grass').map(h => h.gy * L.cols + h.gx)); if (!S.size || !S.has(Math.floor(e.y / TILE) * L.cols + Math.floor(e.x / TILE))) return false;
  if (e.flash > 0 || e.hp < e.maxHp || e.mv || e.warn && e.state !== 'chase' || ATTACKING.has(e.state) || (G.knights?.length ? G.knights : [G.player]).some(k => k && !k.dead && dist(k.x, k.y, e.x, e.y) < 62)) return false;
  if (Math.sin(G.t * 0.9 + (e.nid || 0) * 2) > -0.93) { const x = Math.round(e.x), y = Math.round(e.y - Math.min(12, e.h * 0.7) - e.z * 0.3); G.eyes = (G.eyes || []); G.eyes.push([x - 2, y], [x + 2, y]); }
  return true;
};
G.drawEyes = c => { for (const [x, y] of G.eyes || []) { c.fillStyle = '#ffe27a'; c.fillRect(x, y, 1, 2); c.globalAlpha = 0.25; c.fillRect(x - 1, y - 1, 3, 4); c.globalAlpha = 1; } G.eyes = null; };

// ================================================================= flowers you can hit
Object.assign(ENEMY_DEFS, {
  puffcap:  { hp: 6, r: 6, h: 12, kbRes: 1, blood: '#e0c24a', drops: [['sporecap', 0.25]], prop: true },
  dewbell:  { hp: 6, r: 5, h: 13, kbRes: 1, blood: '#7fffdc', drops: [], prop: true },
  hushbell: { hp: 6, r: 5, h: 13, kbRes: 1, blood: '#c79cff', drops: [], prop: true },
});
const bloom = P => ({ over(c, e) { const p = 0.5 + 0.5 * Math.sin(G.t * 2.4 + (e.seed || 0)); c.globalAlpha = 0.14 + 0.12 * p; c.fillStyle = P.glow; c.beginPath(); c.arc(e.x, e.y - 9, 10, 0, TAU); c.fill(); c.globalAlpha = 1; } });
HOOKS.puffcap = { ...bloom(GLOW.gold), scale: e => { const k = Math.sin(G.t * 2.5 + (e.seed || 0)) * 0.05; return [1 + k, 1 - k]; }, die(e) { // like a powder keg, but it's spores
  const { x, y } = e; sfx.boom(); shake(4); ring(x, y, '#ffe27a', 4, 44, 0.4); spark(x, y, 6, '#e0c24a', 22, 130, 0.9); spark(x, y, 8, '#a8c84a', 16, 90, 1.1); dust(x, y, 14, '#8a8a3a');
  hitAll(k => Math.hypot(k.x - x, (k.y - y) / 0.65) < 42, k => k.hurt(D(14), x, y, { heavy: true }));
  setTimeout(() => { for (const o of G.enemies) if (!o.dead && o !== e && Math.hypot(o.x - x, (o.y - y) / 0.65) < 46 + o.r) o.hurt(o.prop ? 99 : 52, o.x - x, o.y - y, 200, true); }, 90);
} };
HOOKS.dewbell = { ...bloom(GLOW.moon), die(e) { ring(e.x, e.y, '#7fffdc', 4, 54, 0.6); spark(e.x, e.y, 10, '#dcfff6', 20, 100, 0.8); sfx.heal(); for (const k of G.knights?.length ? G.knights : [G.player]) if (!k.dead && dist(k.x, k.y, e.x, e.y) < 60) k.heal(Math.round(k.maxHp * 0.12)); } };
HOOKS.hushbell = { ...bloom(GLOW.violet), die(e) { ring(e.x, e.y, '#c79cff', 4, 84, 0.6); spark(e.x, e.y, 8, '#f0dcff', 26, 140, 0.8); sfx.chime(); addText(e.x, e.y - 22, 'HUSH', '#c79cff'); for (const o of G.enemies) if (!o.dead && !o.prop && dist(o.x, o.y, e.x, e.y) < 84 + o.r) o.chill = Math.max(o.chill || 0, o.boss ? 1.5 : 4); } };
