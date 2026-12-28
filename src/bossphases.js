// ===================== BOSS PHASES: the parts of a boss fight where you can't hurt it =====================
// When a boss's health reaches a mark (`at`), it can't be hurt any more and one of these starts:
//   - a DODGE phase: attacks fill the whole room for a while. Survive it.
//   - a SUMMON phase: it calls monsters, and stays untouchable until they're all dead (with a lighter attack going on).
// Afterwards it's worn out for a moment (DAZED): that's your opening. A boss can never be taken past a mark in one go,
// so no build can skip a phase.
//
// How it works: a phase is a SCHEDULE of hazards (e.hz), made once when it starts. Each hazard is plain data with a start
// time t0, and everything about it (where it is, whether it hurts) is worked out from the phase's clock (e.t). So friends
// get the schedule once and draw the rest themselves. Hazards aimed at a knight are added as it goes along (e.hzd).
//
// Hazards ({ k, t0, d: damage, ... }), all with a warning first:
//   wall   a wave rolling across the room, with a gap to stand in     ring   a ring rolling outward, with gaps in it
//   lanes  things charging down some of the room's rows or columns    grid   half the floor, in a checkerboard
//   bars   evenly spaced stripes across the room, at any angle        safe   the WHOLE room, except the marked spots
//   spin   arms of light turning around a point                       shots  a burst of shots in every direction
//   circ   a circle on the floor                                      edge   the outside of the room closes in
import { G, clamp, rand, shake, hitstop, TAU, angDiff } from './state.js';
import { OUT } from './sprites.js';
import { spark, addText, ring, dust, banner } from './fx.js';
import { sfx } from './sfx.js';
import { free, solidAt, zoneAt } from './world.js';
import { ENEMY_DEFS, hitAll, warnEllipse } from './enemies.js';
import { isClient } from './net.js';
import { S } from './sprites.js';
import { tint } from './art.js';
import { FA, fxAt, fxLoop, fxOnce, fxBeam, fxWave, fxCrest, hatchFill, itemAt, itemOn, pixRing } from './fx_art.js';
import { fireGroup } from './fire.js';

const SQ = 0.62; // circles on the floor look squashed
const pick = a => a[Math.floor(Math.random() * a.length)];
const sgn = () => (Math.random() < 0.5 ? -1 : 1);

// ================================================================= where a hazard hurts
// Does hazard h hurt someone standing at (x, y) when the phase's clock says t? R = the room { x0, y0, x1, y1, w, h, cx, cy }
export function hurts(h, x, y, t, R) {
  const a = t - h.t0; if (a < 0) return false;
  switch (h.k) {
    case 'wall': {
      const p = wallPos(h, a, R); if (p === null) return false;
      const across = h.ax === 'x' ? x : y, along = h.ax === 'x' ? y : x;
      return Math.abs(across - p) < 8 && Math.abs(along - h.gap) > h.half - 4;
    }
    case 'ring': {
      if (a < h.warn) return false;
      const dx = x - h.x, dy = (y - h.y) / SQ, r = 12 + (a - h.warn) * h.sp;
      return Math.abs(Math.hypot(dx, dy) - r) < 8 && !h.gaps.some(g => Math.abs(angDiff(g, Math.atan2(dy, dx))) < h.half);
    }
    case 'lanes': {
      if (a < h.warn || a > h.warn + h.live) return false;
      const n = laneAt(h, x, y, R); if (!h.on.includes(n)) return false;
      return Math.abs((h.ax === 'x' ? x : y) - moverPos(h, a, R)) < 17;
    }
    case 'grid': return a >= h.warn && a < h.warn + 0.14 && (Math.floor((x - R.x0) / h.cell) + Math.floor((y - R.y0) / h.cell) + h.ph) % 2 === 0;
    case 'bars': return a >= h.warn && a < h.warn + h.live && barDist(h, x, y, R) < h.wide / 2;
    case 'safe': return a >= h.warn && a < h.warn + 0.14 && !h.spots.some(([sx, sy, r]) => Math.hypot(x - sx, (y - sy) / SQ) < r);
    case 'spin': {
      if (a < h.warn || a > h.warn + h.live) return false;
      const dx = x - h.x, dy = y - h.y, d = Math.hypot(dx, dy); if (d < 14) return true;
      for (const b of arms(h, a)) if (Math.cos(b) * dx + Math.sin(b) * dy > 0 && Math.abs(-Math.sin(b) * dx + Math.cos(b) * dy) < 7) return true;
      return false;
    }
    case 'shots': {
      if (a < h.warn) return false;
      const dx = x - h.x, dy = y - h.y, r = 16 + (a - h.warn) * h.sp, d = Math.hypot(dx, dy); if (Math.abs(d - r) > 9) return false;
      for (let i = 0; i < h.n; i++) { const b = h.a0 + i * TAU / h.n; if (shotGone(h, i, r)) continue; if (Math.hypot(dx - Math.cos(b) * r, dy - Math.sin(b) * r) < 9) return true; }
      return false;
    }
    case 'circ': return a >= h.warn && a < h.warn + 0.14 && Math.hypot(x - h.x, (y - h.y) / SQ) < h.r + 4;
    case 'edge': { const f = edgeAt(h, a); return a > h.warn && ((x - R.cx) / (R.w / 2 * f)) ** 2 + ((y - R.cy) / (R.h / 2 * f)) ** 2 > 1; }
  }
  return false;
}
// How long after t0 a hazard is over
const span = (h, R) => ({ wall: () => h.warn + (h.ax === 'x' ? R.w : R.h) / h.sp + 0.1, ring: () => h.warn + 300 / h.sp, lanes: () => h.warn + h.live, grid: () => h.warn + 0.45, bars: () => h.warn + h.live, safe: () => h.warn + 0.6, spin: () => h.warn + h.live, shots: () => h.warn + 300 / h.sp, circ: () => h.warn + 0.45, edge: () => 1e9 })[h.k]();
const wallPos = (h, a, R) => { const b = a - h.warn; if (b < 0) return null; const L = h.ax === 'x' ? R.w : R.h, s = b * h.sp; return s > L ? null : h.s > 0 ? (h.ax === 'x' ? R.x0 : R.y0) + s : (h.ax === 'x' ? R.x1 : R.y1) - s; };
const laneAt = (h, x, y, R) => Math.floor((h.ax === 'x' ? (y - R.y0) / R.h : (x - R.x0) / R.w) * h.of);
const moverPos = (h, a, R) => { const k = (a - h.warn) / h.live, L = h.ax === 'x' ? R.w : R.h, o = h.ax === 'x' ? R.x0 : R.y0; return h.s > 0 ? o - 20 + k * (L + 40) : o + L + 20 - k * (L + 40); };
const barDist = (h, x, y, R) => { const v = -(x - R.cx) * Math.sin(h.a) + (y - R.cy) * Math.cos(h.a) - h.off; return Math.abs(v - Math.round(v / h.step) * h.step); };
const arms = (h, a) => { const b = a - h.warn, f = h.flip && b > h.flip ? h.flip - (b - h.flip) : b; return Array.from({ length: h.n }, (_, i) => h.a0 + i * TAU / h.n + f * h.w); };
const edgeAt = (h, a) => 1.5 - (1.5 - h.min) * clamp(a / h.dur, 0, 1);
const reach = new WeakMap(); // how far each shot of a burst flies before rock stops it
function shotGone(h, i, r) {
  let c = reach.get(h); if (!c) reach.set(h, c = []);
  if (c[i] === undefined) { const b = h.a0 + i * TAU / h.n; let d = 16; while (d < 320 && !solidAt(h.x + Math.cos(b) * d, h.y + Math.sin(b) * d)) d += 6; c[i] = d; }
  return r > c[i];
}

// ================================================================= making schedules
// Each maker below gets B = { R: the room, e: the boss, hard: 0-2 (later floors and dungeons), at(t) ... } and returns
// { hz, end } (dodge phase, `end` = when it's over) or { hz, adds } (summon phase), plus tick(t, was) for aimed attacks.
const LATE = 1.3; // (the first attack never comes before this)
// a row of gaps (or rows) that never jumps farther than you can walk
function wander(n, lo, hi, step) { const o = [rand(lo, hi)]; while (o.length < n) { const p = o[o.length - 1]; let q = p + sgn() * rand(step * 0.5, step); if (q < lo || q > hi) q = 2 * p - q; o.push(clamp(q, lo, hi)); } return o; }
// every(t, was, from, gap): did a moment that comes round every `gap` seconds (starting at `from`) just pass?
const every = (t, was, from, gap) => t >= from && Math.floor((t - from) / gap) !== Math.floor((was - from) / gap);
const alive = () => (G.knights?.length ? G.knights : [G.player]).filter(k => k && !k.dead);
const aimed = (e, o) => e.hzd.push({ k: 'circ', t0: +e.t.toFixed(2), warn: 0.85, r: 18, d: 18, ...o, x: Math.round(o.x), y: Math.round(o.y) });
const atKnights = (e, o, spread = 0) => { for (const k of alive()) aimed(e, { x: k.x + rand(-spread, spread), y: k.y + rand(-spread, spread) * 0.7, ...o }); };
function safeSpot(R, near, lo, hi) { // an open place in the room, some distance from `near`
  for (let i = 0; i < 200; i++) {
    const a = rand(0, TAU), d = rand(lo, hi), x = near[0] + Math.cos(a) * d, y = near[1] + Math.sin(a) * d * 0.8;
    if (x > R.x0 + 34 && x < R.x1 - 34 && y > R.y0 + 26 && y < R.y1 - 26 && Math.hypot(x - R.cx, y - R.cy) > 46 && [[0, 0], [16, 0], [-16, 0], [0, 10], [0, -10]].every(([a, b]) => free(x + a, y + b, 6))) return [Math.round(x), Math.round(y)];
  }
  return [R.cx, R.y1 - 40].map(Math.round);
}
function lanes(R, ax, of, open, t0, o) { // charges down every row but the open ones
  return { k: 'lanes', ax, of, on: Array.from({ length: of }, (_, i) => i).filter(i => !open.includes(i)), t0, s: sgn(), ...o };
}

const PHASES = {
  // ---- The Drowned Warden (miniboss)
  warden: [
    { at: 0.7, name: 'HIGH TIDE', look: 'water', make({ R, hard }) { // waves roll through from every side: get to the gap
      const n = 7 + hard, hz = [], gy = wander(n, R.y0 + 40, R.y1 - 40, 78), gx = wander(n, R.x0 + 50, R.x1 - 50, 90), gapT = 1.75 - hard * 0.12;
      let t = LATE;
      for (let i = 0; i < n; i++) { const v = i % 4 === 3; hz.push({ k: 'wall', ax: v ? 'y' : 'x', s: v ? 1 : i % 2 ? -1 : 1, gap: Math.round(v ? gx[i] : gy[i]), half: 30, sp: v ? 105 : 125, warn: 0.75, t0: t, d: 22 }); t += gapT + (v ? 0.5 : 0); }
      t += 2.2; // the last one: the whole floor floods, except two dry spots
      const a = safeSpot(R, [R.cx, R.cy], 70, 130), b = safeSpot(R, [2 * R.cx - a[0], 2 * R.cy - a[1]], 0, 50);
      hz.push({ k: 'safe', spots: [[...a, 32], [...b, 32]], t0: t, warn: 2.3, d: 36 });
      return { hz, end: t + 3 };
    } },
    { at: 0.35, name: 'THE DROWNED RISE', look: 'water', make({ R, hard }) { // raises the dead, and throws out rings of bone while you fight them
      return { hz: [], adds: ['skeleton', 'skeleton', 'skeleton', 'archer', ...(hard ? ['bulwark'] : [])],
        tick(e, t, was) { if (every(t, was, 3, 4.2)) e.hzd.push({ k: 'shots', x: R.cx, y: R.cy, n: 12, a0: rand(0, 1), sp: 80, warn: 0.7, t0: +t.toFixed(2), d: 13 }); } };
    } },
  ],
  // ---- The Crypt Hound (miniboss)
  hound: [
    { at: 0.7, name: 'GHOST PACK', look: 'ghost', away: true, make({ R, hard }) { // vanishes, and its pack charges through the room
      const hz = [], n = 7 + hard; let t = LATE, r = 2, c = 3;
      for (let i = 0; i < n; i++) {
        if (i % 3 === 2) { c = clamp(c + pick([-2, -1, 1, 2]), 0, 7); hz.push(lanes(R, 'y', 8, [c, c < 7 ? c + 1 : c - 1], t, { warn: 0.95, live: 0.75, d: 20 })); }
        else { r = clamp(r + pick([-1, 1]), 0, 5); hz.push(lanes(R, 'x', 6, [r], t, { warn: 0.95, live: 0.95, d: 20 })); }
        t += 1.45 - hard * 0.08;
      }
      return { hz, end: t + 3.4, tick(e, t2, was) { if (every(t2, was, t + 0.5, 0.8) && t2 < t + 2.3) atKnights(e, { r: 32, warn: 0.75, d: 24, big: 1 }); } }; // then it pounces, three times
    } },
    { at: 0.35, name: 'THE PACK', look: 'ghost', make({ hard }) { // howls up the pack while ghost-fire closes in from the walls
      return { hz: [{ k: 'edge', t0: 0.8, warn: 1.2, dur: 9, min: 0.68, d: 9 }], adds: ['rat', 'rat', 'rat', 'rat', 'bat', 'bat', 'skeleton', ...(hard ? ['ghost', 'bat'] : [])] };
    } },
  ],
  // ---- The Moon-Eater Golem (final boss; its two crystal shields come in between)
  golem: [
    { at: 0.85, name: 'EARTHBREAKER', look: 'stone', make({ R, hard }) { // pounds the ground: ring after ring, each with a way through, while rocks fall on you
      const hz = [], n = 9; let g = rand(0, TAU), t = LATE;
      for (let i = 0; i < n; i++) { g += sgn() * rand(0.45, 0.85); hz.push({ k: 'ring', x: R.cx, y: R.cy, sp: 118, gaps: i < 5 ? [g, g + Math.PI] : [g], half: 0.5, warn: 0.5, t0: +t.toFixed(2), d: 20 }); t += 1.3; }
      return { hz, end: t + 2.2, tick(e, t2, was) { if (every(t2, was, 2.2, 2.1) && t2 < t) atKnights(e, { warn: 1 }); } };
    } },
    { at: 0.5, name: 'IT CALLS THE DEEP', look: 'stone', make({ R }) {
      return { hz: [], adds: ['revenant', 'bulwark', 'bulwark', 'imp', 'mite', 'mite'],
        tick(e, t, was) { if (every(t, was, 3, 3.8)) e.hzd.push({ k: 'shots', x: R.cx, y: R.cy, n: 14, a0: rand(0, 1), sp: 78, warn: 0.7, t0: +t.toFixed(2), d: 14 }); if (every(t, was, 5, 5)) atKnights(e, { warn: 1 }); } };
    } },
    { at: 0.17, name: 'THE MOON FALLS', look: 'moon', make: B => falling(B, 6) },
  ],
  // ---- The Crystal Matriarch (miniboss)
  matriarch: [
    { at: 0.7, name: 'FROM ABOVE', look: 'web', away: true, make({ R, hard }) { // up on the ceiling: her legs stab down through half the floor at a time
      const hz = []; let t = LATE, ph = 0;
      for (let i = 0; i < 6 + hard; i++) { hz.push({ k: 'grid', cell: 46, ph, warn: 0.95, t0: +t.toFixed(2), d: 22 }); if (Math.random() < 0.75) ph = 1 - ph; t += 1.05 - hard * 0.04; }
      for (let i = 0; i < 4; i++) { hz.push({ k: 'bars', a: [0.5, -0.5, Math.PI / 2, 0][i], step: 74, off: Math.round(rand(0, 74)), wide: 30, warn: 0.95, live: 0.3, t0: +t.toFixed(2), d: 22 }); t += 1.15; } // strands of web
      return { hz, end: t + 3.2, tick(e, t2, was) { if (every(t2, was, t + 0.3, 0.85) && t2 < t + 2.2) atKnights(e, { r: 36, warn: 0.8, d: 26, big: 1 }); } }; // drops on you
    } },
    { at: 0.35, name: 'THE BROOD', look: 'web', make({ R, hard }) { // a nest full of eggs: break them before they hatch
      return { hz: [], adds: ['eggsac', 'eggsac', 'eggsac', 'eggsac', 'eggsac', 'glimspider', 'glimspider', ...(hard > 1 ? ['glimspider'] : [])],
        tick(e, t, was) { if (every(t, was, 3, 4)) e.hzd.push({ k: 'shots', x: R.cx, y: R.cy, n: 13, a0: rand(0, 1), sp: 85, warn: 0.7, t0: +t.toFixed(2), d: 13 }); } };
    } },
  ],
  // ---- The Gemcutter (miniboss)
  gemcutter: [
    { at: 0.7, name: 'RUNAWAY CARTS', look: 'mine', away: true, make({ R, hard }) { // out of the way while mine carts tear through, and dynamite comes down
      const hz = [], n = 8 + hard; let t = LATE, r = 2;
      for (let i = 0; i < n; i++) { const o = r; r = clamp(r + pick([-1, 1, i < 3 ? 1 : 2, -1]), 0, 5); if (r === o) r = o ? o - 1 : 1; hz.push(lanes(R, 'x', 6, i < 2 ? [r, r < 5 ? r + 1 : r - 1] : [r], t, { warn: 1, live: 0.9, d: 24 })); t += 1.5 - hard * 0.07; }
      return { hz, end: t + 2.2, tick(e, t2, was) { if (every(t2, was, t, 0.6) && t2 < t + 1) atKnights(e, { r: 28, warn: 0.9, d: 22, big: 1 }, 14); } };
    } },
    { at: 0.35, name: 'THE CREW', look: 'mine', make({ R, hard }) { // calls the night shift; the roof is coming down on everyone
      return { hz: [], adds: ['delver', 'delver', 'delver', 'geode', ...(hard > 1 ? ['geomancer', 'delver'] : [])],
        tick(e, t, was) { if (every(t, was, 2.6, 2.4)) { atKnights(e, { warn: 1 }); for (let i = 0; i < 4; i++) aimed(e, { x: rand(R.x0 + 20, R.x1 - 20), y: rand(R.y0 + 16, R.y1 - 16), warn: 1.1 }); } } };
    } },
  ],
  // ---- The Prism Heart (final boss; its two prism shields come in between)
  prismheart: [
    { at: 0.85, name: 'LATTICE', look: 'prism', make({ hard }) { // walls of light across the whole room, at a new angle every time
      const hz = [], A = [0, Math.PI / 2, 0, Math.PI / 2, 0.6, -0.6, Math.PI / 2, 0, 0.6, -0.6]; let t = LATE;
      A.forEach((a, i) => { hz.push({ k: 'bars', a, step: 66, off: Math.round(rand(0, 66)), wide: 26, warn: 0.95, live: 0.3, t0: +t.toFixed(2), d: 22 }); t += i < 4 ? 1.2 : 1.1; });
      return { hz, end: t + 1 };
    } },
    { at: 0.5, name: 'REFLECTIONS', look: 'prism', make({ R }) {
      return { hz: [{ k: 'spin', x: R.cx, y: R.cy, n: 2, a0: rand(0, TAU), w: 0.32 * sgn(), warn: 2.2, live: 600, t0: 0.4, d: 18 }], adds: ['prismknight', 'wisp', 'wisp', 'sentinel', 'shardling', 'shardling', 'shardling'] };
    } },
    { at: 0.17, name: 'KALEIDOSCOPE', look: 'prism', make(B) { // turning arms of light and bursts of shards, then two blinding flashes
      const { R } = B, hz = [{ k: 'spin', x: R.cx, y: R.cy, n: 4, a0: rand(0, TAU), w: 0.5 * sgn(), warn: 1.5, live: 10.5, flip: 5.2, t0: 0.6, d: 20 }];
      for (let i = 0; i < 4; i++) hz.push({ k: 'shots', x: R.cx, y: R.cy, n: 10, a0: rand(0, 1), sp: 72, warn: 0.6, t0: 2.6 + i * 2.3, d: 14 });
      const f = falling(B, 3, 12.4); return { hz: [...hz, ...f.hz], end: f.end };
    } },
  ],
  // ---- The Elder Stag (miniboss)
  elderstag: [
    { at: 0.7, name: 'STAMPEDE', look: 'stag', away: true, make({ R, hard }) { // the herd comes through from two sides at once: find the square where both miss
      const hz = [], n = 5 + hard; let t = LATE, r = 2, c = 3;
      for (let i = 0; i < n; i++) {
        r = clamp(r + pick([-1, 1]), 0, 5); c = clamp(c + pick([-2, -1, 1, 2]), 0, 6); const near = [r, r < 5 ? r + 1 : r - 1];
        hz.push(lanes(R, 'x', 6, i < 2 ? near : [r], t, { warn: 1.15, live: 0.9, d: 22 })); if (i) hz.push(lanes(R, 'y', 8, [c, c + 1], t + 0.55, { warn: 1.15, live: 0.75, d: 22 })); t += i ? 2.25 - hard * 0.1 : 1.6;
      }
      return { hz, end: t + 4.4, tick(e, t2, was) { // then the old one himself, straight through you, again and again
        if (every(t2, was, t + 0.4, 0.85) && t2 < t + 3.2) for (const k of alive()) { const a = +rand(0, Math.PI).toFixed(2); e.hzd.push({ k: 'bars', a, step: 900, off: Math.round(-(k.x - R.cx) * Math.sin(a) + (k.y - R.cy) * Math.cos(a)), wide: 48, warn: 0.8, live: 0.28, t0: +t2.toFixed(2), d: 24 }); }
      } };
    } },
    { at: 0.35, name: 'THE HERD', look: 'stag', make({ R, hard }) {
      return { hz: [], adds: ['stagknight', 'bramling', 'bramling', 'bramling', 'nightowl', ...(hard > 2 ? ['stagknight'] : [])],
        tick(e, t, was) { if (every(t, was, 3, 4)) { const g = rand(0, TAU); e.hzd.push({ k: 'ring', x: R.cx, y: R.cy, sp: 105, gaps: [g, g + Math.PI], half: 0.6, warn: 0.6, t0: +t.toFixed(2), d: 15 }); } } };
    } },
  ],
  // ---- The Briar Witch (miniboss)
  briarwitch: [
    { at: 0.7, name: 'BRIAR MAZE', look: 'briar', make({ R, hard }) { // brambles close in from the walls while hedges of thorns tear across what's left
      const hz = [{ k: 'edge', t0: 0.6, warn: 1.4, dur: 8, min: 0.86, d: 9 }]; let t = LATE + 0.4;
      for (let i = 0; i < 7 + hard; i++) { hz.push({ k: 'bars', a: [0.78, -0.78, 0, Math.PI / 2, 0.4, -0.4, 1.2, -1.2, 0.78, 0][i], step: 70, off: Math.round(rand(0, 70)), wide: 30, warn: 1, live: 0.3, t0: +t.toFixed(2), d: 21 }); if (i % 3 === 2) hz.push({ k: 'shots', x: R.cx, y: R.cy, n: 11, a0: rand(0, 1), sp: 84, warn: 0.6, t0: +(t + 0.35).toFixed(2), d: 13 }); t += 1.28 - hard * 0.05; }
      const s = safeSpot(R, [R.cx, R.cy], 50, 90); hz.push({ k: 'safe', spots: [[...s, 32]], t0: +(t + 0.3).toFixed(2), warn: 2.2, d: 34 }); return { hz, end: t + 3.4 };
    } },
    { at: 0.35, name: 'HER GARDEN', look: 'briar', make({ hard }) { // everything she planted comes up at once
      return { hz: [], adds: ['sapling', 'sapling', 'sapling', 'seedling', 'seedling', 'seedling', 'gloomcap', ...(hard > 2 ? ['gloomcap'] : [])], tick(e, t, was) { if (every(t, was, 2.6, 2.6)) atKnights(e, { warn: 0.95 }); } };
    } },
  ],
  // ---- The Heartwood (final boss; its two rings of heart-roots come in between)
  heartwood: [
    { at: 0.85, name: 'THE FOREST WALKS', look: 'wood', make({ R, hard }) { // hedges march across the room from two directions: be where the gaps cross
      const n = 6 + Math.min(2, hard), hz = [], gy = wander(n, R.y0 + 44, R.y1 - 44, 70), gx = wander(n, R.x0 + 70, R.x1 - 70, 90); let t = LATE;
      for (let i = 0; i < n; i++) { hz.push({ k: 'wall', ax: 'x', s: i % 2 ? -1 : 1, gap: Math.round(gy[i]), half: 31, sp: 118, warn: 0.8, t0: +t.toFixed(2), d: 22 }); if (i > 1) hz.push({ k: 'wall', ax: 'y', s: i % 4 < 2 ? 1 : -1, gap: Math.round(gx[i]), half: 40, sp: 78, warn: 0.8, t0: +(t + 0.5).toFixed(2), d: 22 }); t += i > 1 ? 2.35 : 1.8; }
      return { hz, end: t + 2.4 };
    } },
    { at: 0.5, name: 'THE WOOD ANSWERS', look: 'wood', make({ R }) {
      return { hz: [], adds: ['stagknight', 'dryad', 'boughshot', 'boughshot', 'bramling', 'bramling', 'bramling'],
        tick(e, t, was) { if (every(t, was, 3, 4.4)) e.hzd.push({ k: 'shots', x: R.cx, y: R.cy, n: 13, a0: rand(0, 1), sp: 80, warn: 0.7, t0: +t.toFixed(2), d: 14 }); if (every(t, was, 5, 4.4)) atKnights(e, { warn: 1 }); } };
    } },
    { at: 0.17, name: 'LAST LEAVES', look: 'leaf', make(B) { // its branches turn, its leaves fall in rings, and then the whole canopy comes down
      const { R } = B, hz = [{ k: 'spin', x: R.cx, y: R.cy, n: 3, a0: rand(0, TAU), w: 0.52 * sgn(), warn: 1.5, live: 11.5, flip: 5.6, t0: 0.6, d: 20 }];
      for (let i = 0; i < 4; i++) { const g = rand(0, TAU); hz.push({ k: 'ring', x: R.cx, y: R.cy, sp: 92, gaps: [g, g + TAU / 3, g + 2 * TAU / 3], half: 0.55, warn: 0.6, t0: 3 + i * 2.4, d: 15 }); }
      const f = falling(B, 4, 13.4); return { hz: [...hz, ...f.hz], end: f.end };
    } },
  ],
};
// The whole room is hit, again and again: only the marked spots are safe, fewer of them each time.
function falling({ R }, n, from = 1) {
  const hz = []; let t = from, p = [R.cx, R.y1 - 50];
  for (let i = 0; i < n; i++) {
    const s = [safeSpot(R, p, 50, 125)]; if (i < n - 3) s.push(safeSpot(R, [2 * R.cx - s[0][0], 2 * R.cy - s[0][1]], 0, 50)); if (i < n - 4) s.push(safeSpot(R, [R.cx, R.cy], 60, 120));
    const w = i ? 2.05 : 2.9; hz.push({ k: 'safe', spots: s.map(q => [...q, i > n - 3 ? 28 : 32]), t0: +t.toFixed(2), warn: w, d: 36 });
    if (n > 3 && i && i < n - 1) hz.push({ k: 'shots', x: R.cx, y: R.cy, n: 9, a0: rand(0, 1), sp: 90, warn: 0.5, t0: +(t + 0.3).toFixed(2), d: 13 });
    p = s[0]; t += w + 0.55;
  }
  return { hz, end: t + 0.7 };
}
export { PHASES };

// ================================================================= running them (host)
const RT = new WeakMap(); // boss -> { n: phases used, P, was, hit, from }
const rt = e => { let r = RT.get(e); if (!r) RT.set(e, r = { n: 0 }); return r; };
const next = e => PHASES[e.kind]?.[rt(e).n];
export function roomOf(e) { const z = zoneAt(e.x, e.y), m = z && !z.hall ? z : G.level.rooms.find(m => m.type === 'boss') || G.zone; return { x0: m.px0, y0: m.py0, x1: m.px1, y1: m.py1, w: m.px1 - m.px0, h: m.py1 - m.py0, cx: (m.px0 + m.px1) / 2, cy: (m.py0 + m.py1) / 2 }; }

// A hit can't take a boss past its next mark: the phase has to be played. (enemies.js hurt / die, skills.js tick)
G.bossCap = (e, dmg) => { const f = floorOf(e); return f && !isClient() ? Math.max(0, Math.min(dmg, e.hp - f)) : dmg; };
// the health a boss can't go below yet: its next phase, or (final bosses) its next crystal shield
const shieldMark = e => { const n = e.shields ?? e.phase - 1; return ENEMY_DEFS[e.kind].final && n < 2 ? Math.ceil(e.maxHp * [2 / 3, 1 / 3][n]) - 1 : 0; };
const floorOf = e => { const p = next(e); return Math.max(p ? Math.floor(e.maxHp * p.at) : 0, shieldMark(e)); };
G.bossHeld = e => { const f = floorOf(e); if (!f || isClient()) return false; e.hp = Math.max(e.hp, f); return true; }; // (something else tried to kill it early)

const BUSY = new Set(['intro', 'leap', 'hop', 'dig', 'under', 'surface', 'thrust', 'charge', 'rush', 'shieldup']); // finish this move first
G.bossUlt = (e, dt) => { // called every frame for a boss. true = it's in a phase (skip its normal attacks)
  if (e.dead) return false;
  if (e.ult) { e.stun = 0; run(e); return true; }
  e.inv = false; if (e.shield) return false;
  const p = next(e), s = shieldMark(e);
  if (s && e.hp <= s + 0.5 && !(p && s < e.maxHp * p.at - 1)) { e.inv = true; return false; } // its shield is about to go up
  if (!p || e.hp > Math.floor(e.maxHp * p.at) + 0.5) return false;
  e.inv = true;
  if (BUSY.has(e.state) && e.t < 2 && !(e.stun > 0)) return false;
  start(e, p); return true;
};
function start(e, p) {
  const r = rt(e), R = roomOf(e), hard = (G.depth >= 6 ? 1 : 0) + (G.tierBase > 1 ? 1 : 0) + (G.tierBase > 4 ? 1 : 0);
  r.n++; r.def = p; r.was = 0; r.hit = new Map(); r.from = [e.x, e.y]; r.R = R; r.spawned = false; r.fly = !!ENEMY_DEFS[e.kind].fly;
  // whatever it was doing is over
  for (const f of ['waves', 'fires', 'rocks', 'quakes', 'spikes', 'dyn', 'rings', 'mines', 'seeds', 'fruit']) if (Array.isArray(e[f])) e[f] = [];
  e.beamEnd = null; e.beam = null; if (e.kind === 'prismheart') e.beams = []; G.projectiles = G.projectiles.filter(b => b.owner !== 'enemy');
  e.stun = 0; e.frozen = 0; e.ivx = e.ivy = 0; e.alpha = 1; e.fly = true;
  e.ult = p.look; e.inv = true; e.setState('ult');
  r.P = p.make({ R, e, hard }); e.hzR = R; e.hzd = [];
  e.hz = r.P.hz.map(h => ({ ...h, t0: +h.t0.toFixed(2) }));
  banner(p.name, 'red'); sfx.roar(); shake(6); ring(e.x, e.y, LOOK[p.look].l, 6, 90, 0.6); ring(e.x, e.y, '#ffffff', 4, 60, 0.4);
}
function run(e) {
  const r = rt(e), { P, R, def } = r, t = e.t, was = r.was; r.was = t;
  // to the middle of the room (or up and away)
  const k = clamp(t / 0.8, 0, 1), k2 = k * k * (3 - 2 * k), z0 = e.kind === 'prismheart' ? 14 : 0;
  e.x = r.from[0] + (R.cx - r.from[0]) * k2; e.y = r.from[1] + (R.cy - r.from[1]) * k2;
  if (def.away) {
    const land = P.end - 0.5, down = clamp((t - land) / 0.35, 0, 1);
    e.z = t < land ? k * 190 : (1 - down) * 190; e.alpha = t < land ? 1 - k : 1;
    if (t >= land && was < land) { const n = alive()[0]; if (n) { const s = near(R, n); r.from = s; } }
    if (t >= land) { [e.x, e.y] = r.from; if (down >= 1 && !r.landed) { r.landed = true; sfx.slam(); shake(8); hitstop(0.06); dust(e.x, e.y, 24, '#6a6478'); ring(e.x, e.y, '#ffffff', 6, 60, 0.4); } }
  } else e.z = ENEMY_DEFS[e.kind].rooted ? 0 : z0 + Math.sin(k * Math.PI) * 34;

  for (const h of e.hz) hazard(e, h, t, was, R, r);
  for (const h of e.hzd) hazard(e, h, t, was, R, r);
  if (e.hzd.some(h => t > h.t0 + span(h, R))) e.hzd = e.hzd.filter(h => t <= h.t0 + span(h, R));
  P.tick?.(e, t, was);

  if (P.adds) {
    if (t > 1 && !r.spawned) { r.spawned = true; for (const kind of P.adds) summon(kind, R); sfx.wave(); }
    if (r.spawned && t > 2.6 && !G.enemies.some(o => o !== e && !o.dead && !o.prop && o.kind !== 'shadow') && !G.glyphs.some(g => !g.spawned)) finish(e);
  } else if (t >= P.end) finish(e);
}
function near(R, k) { // where it comes back down: beside a knight, not on top of them
  for (let i = 0; i < 40; i++) { const a = rand(0, TAU), x = clamp(k.x + Math.cos(a) * 56, R.x0 + 26, R.x1 - 26), y = clamp(k.y + Math.sin(a) * 40, R.y0 + 26, R.y1 - 18); if (free(x, y, 14) && Math.hypot(x - k.x, y - k.y) > 30) return [x, y]; }
  return [R.cx, R.cy];
}
function summon(kind, R) {
  for (let i = 0; i < 80; i++) {
    const x = rand(R.x0 + 20, R.x1 - 20), y = rand(R.y0 + 20, R.y1 - 14);
    if (!free(x, y, 9) || Math.hypot(x - R.cx, y - R.cy) < 40 || (i < 60 && alive().some(k => Math.hypot(k.x - x, k.y - y) < 60)) || G.glyphs.some(g => Math.hypot(g.x - x, g.y - y) < 20)) continue;
    G.glyphs.push({ kind, x, y, t: -rand(0, 0.5), spawned: false }); return;
  }
  G.glyphs.push({ kind, x: R.cx, y: R.y1 - 40, t: 0, spawned: false });
}
function finish(e) {
  const r = rt(e);
  e.ult = null; e.inv = false; e.hz = []; e.hzd = []; e.alpha = 1; e.z = e.kind === 'prismheart' ? 14 : 0; e.fly = r.fly; r.landed = false;
  if (!free(e.x, e.y, 10)) { const s = near(r.R, alive()[0] || e); e.x = s[0]; e.y = s[1]; }
  e.setState('rest'); e.cd = 1; e.stun = 3; // worn out: your chance
  addText(e.x, e.y - e.h - 14, 'DAZED', '#ffe066', true); ring(e.x, e.y, '#ffe066', 4, 50, 0.4); sfx.guardBreak(); shake(4);
}
const HEAVY = new Set(['wall', 'lanes', 'grid', 'circ', 'bars']);
const NOBLOCK = new Set(['safe', 'spin', 'edge']); // a shield won't help: get out of the way
function hazard(e, h, t, was, R, r) {
  if (t < h.t0 || t > h.t0 + span(h, R)) return;
  const go = h.t0 + (h.warn || 0);
  if (was < h.t0 && t >= h.t0 && h.k !== 'circ') (h.k === 'safe' ? sfx.bruteWind : sfx.telegraph)();
  if (was < go && t >= go) { ({ wall: sfx.whoosh, ring: sfx.slam, lanes: sfx.whoosh, grid: sfx.block, bars: sfx.zap, safe: sfx.boom, spin: sfx.zap, shots: sfx.shoot, circ: sfx.boom, edge: sfx.fire })[h.k]?.(); shake(h.k === 'safe' ? 9 : h.k === 'shots' ? 1 : h.k === 'circ' && !h.big ? 1.5 : 3); if (h.k === 'safe') hitstop(0.05); }
  hitAll(k => (r.hit.get(k)?.get(h) ?? -9) < t - 0.75 && hurts(h, k.x, k.y, t, R) && !k.dashing(), k => {
    const s = source(h, k, t, R), res = k.hurt(Math.round(h.d * G.dmgMul), s[0], s[1], { heavy: HEAVY.has(h.k), unblock: NOBLOCK.has(h.k) });
    if (res !== 'miss') { let m = r.hit.get(k); if (!m) r.hit.set(k, m = new Map()); m.set(h, h.k === 'spin' || h.k === 'edge' ? t : 1e9); }
  });
}
function source(h, k, t, R) { // where the hit comes from (which way you're thrown, and which side a shield has to face)
  if (h.k === 'wall' || h.k === 'lanes') { const v = 14 * h.s; return h.ax === 'x' ? [k.x - v, k.y] : [k.x, k.y - v]; }
  if (h.k === 'edge') return [2 * k.x - R.cx, 2 * k.y - R.cy];
  if (h.x !== undefined) return [h.x, h.y];
  return [k.x, k.y - 6];
}

// ================================================================= drawing (everyone, from the clock)
// Colors: l light, m mid, d dark
const LOOK = {
  water: { l: '#d8f6ff', m: '#4fb8e0', d: '#1d5a80' }, ghost: { l: '#e8fbff', m: '#7fe8ff', d: '#2f7f9f' }, stone: { l: '#ffe9a8', m: '#ff8a3a', d: '#8a2f18' }, moon: { l: '#fff0ff', m: '#d08aff', d: '#5a2c9a' },
  web: { l: '#ffffff', m: '#e8ccff', d: '#7a4ab0' }, mine: { l: '#fff0b0', m: '#ffb347', d: '#8a4a1a' }, prism: { l: '#ffffff', m: '#ff9ad0', d: '#93306a' },
  stag: { l: '#f4fff0', m: '#8fe0b0', d: '#2a6a50' }, wood: { l: '#d8f0a8', m: '#5a9a4a', d: '#2a4a2a' }, briar: { l: '#ffdce4', m: '#f0708c', d: '#7a2a44' }, leaf: { l: '#fff0b0', m: '#f0a03a', d: '#8a4a1a' },
};
const CRESTS = { water: 'splash', ghost: 'flame', stone: 'flame', moon: 'icespike', web: 'icespike', mine: 'flame', prism: 'icespike', stag: 'flame', wood: 'thornspikes', briar: 'thornspikes', leaf: 'flame' };
for (const k in LOOK) Object.assign(LOOK[k], { crest: CRESTS[k], dark: LOOK[k].d, mid: LOOK[k].m, light: LOOK[k].l });
const RED = '#ff3a2a', RED2 = '#ff6a4a';
const box = (c, x, y, w, h) => c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
function clipRoom(c, R) { c.save(); c.beginPath(); c.rect(R.x0, R.y0 - 6, R.w, R.h + 6); c.clip(); }
export function drawBossGround(ctx) { for (const e of G.enemies) if (e.ult && !e.dead && e.hzR) { clipRoom(ctx, e.hzR); for (const h of [...e.hz || [], ...e.hzd || []]) { const a = e.t - h.t0; if (a >= 0 && a < span(h, e.hzR)) GROUND[h.k]?.(ctx, h, a, e.hzR, LOOK[e.ult]); ctx.globalAlpha = 1; } ctx.restore(); } }
export function drawBossOver(ctx) {
  for (const e of G.enemies) if (e.ult && !e.dead && e.hzR) {
    ctx.save(); for (const h of [...e.hz || [], ...e.hzd || []]) { const a = e.t - h.t0; if (a >= 0 && a < span(h, e.hzR)) OVER[h.k]?.(ctx, h, a, e.hzR, LOOK[e.ult]); ctx.globalAlpha = 1; } ctx.restore();
    if (e.alpha > 0.5) { // can't be hurt: a bubble around it
      const L = LOOK[e.ult], y = e.y - e.z - e.h * 0.55, p = 0.5 + 0.2 * Math.sin(G.t * 5);
      const T = S[e.sprite()]?.tall || e.h, rx = Math.max(e.r + 18, T * 0.46), ry = T * 0.56;
      if (fxLoop(ctx, 'hex', L, e.x, e.y - e.z - T * 0.47, { s: rx / 42, sy: ry / rx, a: 0.38 })) { pixRing(ctx, e.x, e.y - e.z - T * 0.47, rx, ry, L.l, 0.5, 1, 14, G.t); continue; }
      ctx.globalAlpha = p * 0.25; ctx.fillStyle = L.m; ctx.beginPath(); ctx.ellipse(e.x, y, e.r + 16, e.h * 0.55 + 14, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = p + 0.2; ctx.strokeStyle = L.l; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(e.x, y, e.r + 16, e.h * 0.55 + 14, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
}
export const ultOn = () => G.enemies.some(e => e.ult && !e.dead);

const warnFill = (c, k) => { if (FA.on) { c.globalAlpha = (0.2 + 0.36 * k) * (k > 0.82 && Math.floor(G.t * 20) % 2 ? 1.3 : 1); c.fillStyle = hatchFill(c); return; } c.globalAlpha = 0.12 + 0.24 * k; c.fillStyle = k > 0.82 && Math.floor(G.t * 20) % 2 ? RED2 : RED; };
const rowBox = (h, i, R) => h.ax === 'x' ? [R.x0, R.y0 + i * R.h / h.of, R.w, R.h / h.of] : [R.x0 + i * R.w / h.of, R.y0, R.w / h.of, R.h];
function barsDo(c, h, R, fn) { // run fn(offset) for each stripe, with the room's middle as the origin and the stripes lying flat
  c.save(); c.translate(R.cx, R.cy); c.rotate(h.a); const n = Math.ceil(260 / h.step) + 1;
  for (let i = -n; i <= n; i++) fn(h.off + i * h.step); c.restore();
}
const spell = L => L === LOOK.moon || L === LOOK.prism || L === LOOK.briar; // (the golem's moon, the Prism Heart, the Briar Witch: real magic)
const GROUND = {
  wall(c, h, a, R, L) {
    const x = h.ax === 'x', edge = x ? (h.s > 0 ? R.x0 : R.x1) : (h.s > 0 ? R.y0 : R.y1), g0 = h.gap - h.half, g1 = h.gap + h.half;
    // where the gap will pass: a pale path across the room
    c.globalAlpha = 0.1 + 0.05 * Math.sin(G.t * 8); c.fillStyle = L.l; x ? box(c, R.x0, g0, R.w, g1 - g0) : box(c, g0, R.y0, g1 - g0, R.h);
    if (a < h.warn) { // it builds up along the wall
      const k = a / h.warn, w = 6 + 12 * k; warnFill(c, k); const at = h.s > 0 ? edge : edge - w;
      if (x) { box(c, at, R.y0, w, g0 - R.y0); box(c, at, g1, w, R.y1 - g1); } else { box(c, R.x0, at, g0 - R.x0, w); box(c, g1, at, R.x1 - g1, w); }
      return;
    }
    const p = wallPos(h, a, R); if (p === null) return; // the trail behind it
    c.fillStyle = L.d; for (let i = 0; i < 3; i++) { c.globalAlpha = 0.3 - i * 0.09; const o = -h.s * (8 + i * 9) - (h.s > 0 ? 9 : 0); if (x) { box(c, p + o, R.y0, 9, g0 - R.y0); box(c, p + o, g1, 9, R.y1 - g1); } else { box(c, R.x0, p + o, g0 - R.x0, 9); box(c, g1, p + o, R.x1 - g1, 9); } }
  },
  ring(c, h, a, R, L) {
    if (a < h.warn) { warnEllipse(c, h.x, h.y, 30, 30 * SQ, a / h.warn, spell(L)); return; }
    const r = 12 + (a - h.warn) * h.sp, gs = h.gaps.map(g => ((g % TAU) + TAU) % TAU).sort((p, q) => p - q);
    gs.forEach((g, i) => { const from = g + h.half, to = (gs[i + 1] ?? gs[0] + TAU) - h.half;
      c.globalAlpha = 1; if (fxWave(c, h.x, h.y, r, r * SQ, from, to, L, L.crest)) return;
      for (const [lw, col, al] of [[14, L.m, 0.25], [7, L.d, 0.8], [4, L.m, 1], [1, L.l, 1]]) { c.globalAlpha = al; c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.ellipse(h.x, h.y, r, r * SQ, 0, from, to); c.stroke(); }
      const n = Math.max(4, Math.round(r * (to - from) / 14)); c.globalAlpha = 1; // a crest of rubble
      for (let j = 0; j <= n; j++) { const b = from + (to - from) * j / n, x = h.x + Math.cos(b) * r, y = h.y + Math.sin(b) * r * SQ, t = 4 + 3 * Math.abs(Math.sin(G.t * 16 + j * 1.7)); c.fillStyle = OUT; box(c, x - 2, y - t - 1, 4, t + 2); c.fillStyle = L.m; box(c, x - 1, y - t, 2, t); c.fillStyle = L.l; box(c, x - 1, y - t, 1, 2); }
    });
  },
  lanes(c, h, a, R) {
    const k = Math.min(1, a / h.warn), f = a < h.warn ? 1 : 1 - (a - h.warn) / h.live;
    for (const i of h.on) {
      const [x, y, w, t] = rowBox(h, i, R); warnFill(c, k); c.globalAlpha *= f; box(c, x + 1, y + 1, w - 2, t - 2);
      c.globalAlpha = 0.7 * f; c.fillStyle = RED2; h.ax === 'x' ? (box(c, x, y + 1, w, 1), box(c, x, y + t - 2, w, 1)) : (box(c, x + 1, y, 1, t), box(c, x + w - 2, y, 1, t));
      c.globalAlpha = (0.35 + 0.35 * k) * f; const s = h.s, off = (G.t * 60) % 40; // arrows: which way they come
      for (let j = 0; j < (h.ax === 'x' ? w : t) / 40 + 1; j++) for (let q = 0; q < 5; q++) { const u = j * 40 + (s > 0 ? off : 40 - off) + s * q, v = q; h.ax === 'x' ? (box(c, x + u, y + t / 2 - 5 + v, 2, 1), box(c, x + u, y + t / 2 + 4 - v, 2, 1)) : (box(c, x + w / 2 - 5 + v, y + u, 1, 2), box(c, x + w / 2 + 4 - v, y + u, 1, 2)); }
    }
  },
  grid(c, h, a, R, L) {
    const k = Math.min(1, a / h.warn), b = a - h.warn;
    for (let j = 0; j * h.cell < R.h; j++) for (let i = 0; i * h.cell < R.w; i++) if ((i + j + h.ph) % 2 === 0) {
      const x = R.x0 + i * h.cell, y = R.y0 + j * h.cell, w = Math.min(h.cell, R.x1 - x), t = Math.min(h.cell, R.y1 - y);
      if (b < 0) { warnFill(c, k); const m = 2 + (1 - k) * 10; box(c, x + m, y + m, w - 2 * m, t - 2 * m); c.globalAlpha = 0.7; c.fillStyle = RED2; box(c, x + 1, y + 1, w - 2, 1); box(c, x + 1, y + t - 2, w - 2, 1); box(c, x + 1, y + 1, 1, t - 2); box(c, x + w - 2, y + 1, 1, t - 2); }
      else { c.globalAlpha = (FA.on ? 0.25 : 0.5) * (1 - b / 0.45); c.fillStyle = L.m; box(c, x + 1, y + 1, w - 2, t - 2); if (FA.on) { c.globalAlpha = 1; fxOnce(c, 'cracks', L, b / 0.45, x + w / 2, y + t / 2, { s: 0.5, sy: 0.7 }); } }
    }
  },
  bars(c, h, a, R) {
    if (a >= h.warn) return; const k = a / h.warn;
    barsDo(c, h, R, o => { warnFill(c, k); const w = h.wide * (0.3 + 0.7 * k); c.fillRect(-260, o - w / 2, 520, w); c.globalAlpha = 0.7; c.fillStyle = RED2; c.fillRect(-260, o - h.wide / 2, 520, 1); c.fillRect(-260, o + h.wide / 2 - 1, 520, 1); });
  },
  safe(c, h, a, R, L) {
    const k = Math.min(1, a / h.warn), b = a - h.warn, hole = () => { for (const [x, y, r] of h.spots) { c.moveTo(x + r, y); c.ellipse(x, y, r, r * SQ, 0, 0, TAU); } };
    c.beginPath(); c.rect(R.x0, R.y0, R.w, R.h); hole();
    if (b < 0 && FA.on) warnFill(c, k * 0.8); else if (b < 0) { c.globalAlpha = 0.08 + 0.3 * k; c.fillStyle = k > 0.8 && Math.floor(G.t * 20) % 2 ? RED2 : RED; } else { c.globalAlpha = 0.85 * (1 - b / 0.6); c.fillStyle = b < 0.1 ? '#ffffff' : L.m; }
    c.fill('evenodd');
    for (const [x, y, r] of h.spots) { // the safe spots: bright, with a rim that draws in as time runs out
      c.globalAlpha = 1; if (fxLoop(c, 'rune', '#3fe08a', x, y, { s: r / 61, sy: SQ })) { c.globalAlpha = 0.22; c.fillStyle = '#7dffb0'; c.beginPath(); c.ellipse(x, y, r, r * SQ, 0, 0, TAU); c.fill(); c.globalAlpha = 1; pixRing(c, x, y, r, r * SQ, '#0f4a30', 1, 3); pixRing(c, x, y, r, r * SQ, '#d8ffe8', 1, 1); if (b < 0) { const q = r + (1 - k) * 34; pixRing(c, x, y, q, q * SQ, '#a0ffcc', 0.9, 1, 24); } continue; }
      c.globalAlpha = 0.28 + 0.1 * Math.sin(G.t * 7); c.fillStyle = '#7dffb0'; c.beginPath(); c.ellipse(x, y, r, r * SQ, 0, 0, TAU); c.fill();
      c.globalAlpha = 1; c.strokeStyle = '#d8ffe8'; c.lineWidth = 2; c.stroke();
      if (b < 0) { const q = r + (1 - k) * 34; c.globalAlpha = 0.7; c.lineWidth = 1; c.beginPath(); c.ellipse(x, y, q, q * SQ, 0, 0, TAU); c.stroke(); }
    }
  },
  spin(c, h, a) {
    const k = Math.min(1, a / h.warn);
    for (const b of arms(h, Math.max(a, h.warn))) { c.save(); c.translate(h.x, h.y); c.rotate(b); if (a < h.warn) { warnFill(c, k); c.fillRect(0, -7, 330 * k, 14); c.globalAlpha = 0.7; c.fillStyle = RED2; c.fillRect(0, -7, 330, 1); c.fillRect(0, 6, 330, 1); } else { c.globalAlpha = 0.3; c.fillStyle = '#000'; c.fillRect(0, -4, 330, 10); } c.restore(); }
  },
  shots(c, h, a, R, L) { if (a < h.warn) warnEllipse(c, h.x, h.y, 26, 26 * SQ, a / h.warn, spell(L)); },
  circ(c, h, a, R, L) { if (a < h.warn) warnEllipse(c, h.x, h.y, h.r, h.r * SQ, a / h.warn, spell(L)); else if (fxOnce(c, 'blast', L, (a - h.warn) / 0.45, h.x, h.y, { s: h.r / 48, sy: SQ + 0.1 })) return; else { c.globalAlpha = 0.8 * (1 - (a - h.warn) / 0.45); c.fillStyle = L.m; c.beginPath(); c.ellipse(h.x, h.y, h.r, h.r * SQ, 0, 0, TAU); c.fill(); } },
  edge(c, h, a, R, L) {
    const f = edgeAt(h, a), rx = R.w / 2 * f, ry = R.h / 2 * f;
    c.beginPath(); c.rect(R.x0, R.y0, R.w, R.h); c.moveTo(R.cx + rx, R.cy); c.ellipse(R.cx, R.cy, rx, ry, 0, 0, TAU); c.globalAlpha = 0.28; c.fillStyle = L.d; c.fill('evenodd');
    if (FA.on) { const P = []; for (let i = 0; i < 54; i++) { const b = i / 54 * TAU, q = 1.02 + (i % 3) * 0.07; P.push([R.cx + Math.cos(b) * rx * q, R.cy + Math.sin(b) * ry * q, i]); } c.globalAlpha = 1; P.sort((u, v) => u[1] - v[1]); if (L.crest === 'flame') fireGroup(c, P.map(([x, y, i]) => [x, y + 2, 13 + 8 * Math.abs(Math.sin(i * 1.9 + G.t * 2)), i]), L); else for (const [x, y, i] of P) fxCrest(c, L.crest, L, x, y, i, 1.5); pixRing(c, R.cx, R.cy, rx, ry, L.l, 0.9, 1); return; }
    for (let i = 0; i < 90; i++) { const b = i / 90 * TAU, q = 1 + (i % 3) * 0.05, x = R.cx + Math.cos(b) * rx * q, y = R.cy + Math.sin(b) * ry * q, t = 5 + 5 * Math.abs(Math.sin(G.t * 9 + i * 2.1)); c.globalAlpha = 0.85; c.fillStyle = L.m; box(c, x - 2, y - t, 4, t); c.fillStyle = L.l; box(c, x - 1, y - t * 0.6, 2, t * 0.6); }
  },
};
const OVER = {
  wall(c, h, a, R, L) {
    const p = wallPos(h, a, R); if (p === null) return;
    const x = h.ax === 'x', lo = x ? R.y0 : R.x0, hi = x ? R.y1 : R.x1;
    if (FA.on) { // a wall of flames, water, ice or thorns, two rows deep
      if (L.crest === 'flame') { const F = []; for (let v = lo + 3, i = 0; v < hi; v += 5, i++) { if (Math.abs(v - h.gap) < h.half + 2) continue; const w = Math.sin(v * 0.2 + G.t * 6) * 2, t = 15 + 10 * Math.abs(Math.sin(i * 1.9 + Math.sin(i * 0.7) * 2)); if (x) F.push([p - h.s * 5 + w, v + 3, t * 0.7, i + 2], [p + w, v + 5, t, i]); else F.push([v, p + w - 1, t * 0.75, i + 2], [v, p + 5 + w, t, i]); } fireGroup(c, F, L, 14); return; }
      for (const back of x ? [0] : [1, 0]) for (let v = lo + 4 + back * 4, i = 0; v < hi; v += x ? 7 : 9, i++) { if (Math.abs(v - h.gap) < h.half + 3) continue; const w = Math.sin(v * 0.2 + G.t * 6) * 2; if (x) { fxCrest(c, L.crest, L, p - h.s * 6 + w, v + 3, i + 7, 1.25); fxCrest(c, L.crest, L, p + w, v + 5, i, 1.7); } else fxCrest(c, L.crest, L, v, p + 5 - back * 6 + w, i + back * 7, back ? 1.3 : 1.7); }
      return;
    }
    for (let v = lo; v < hi; v += 4) {
      if (Math.abs(v + 2 - h.gap) < h.half) continue;
      const t = 13 + 4 * Math.sin(v * 0.35 + G.t * 11), X = x ? p + Math.sin(v * 0.2 + G.t * 6) * 2 : v, Y = x ? v + 4 : p + Math.sin(v * 0.2 + G.t * 6) * 2, w = x ? 11 : 4;
      const X0 = x ? X - w / 2 : X; c.globalAlpha = 0.9; c.fillStyle = L.d; box(c, X0, Y - t, w, t); c.fillStyle = L.m; box(c, X0 + (x ? 1 : 0), Y - t, w - (x ? 3 : 0), t * 0.6); c.globalAlpha = 1; c.fillStyle = L.l; box(c, x ? X0 + (h.s > 0 ? w - 3 : 0) : X0, Y - t - 1, x ? 3 : 4, 3);
    }
  },
  lanes(c, h, a, R, L) {
    if (a < h.warn) return; const p = moverPos(h, a, R), cart = L === LOOK.mine;
    for (const i of h.on) {
      const [bx, by, w, t] = rowBox(h, i, R), x = h.ax === 'x' ? p : bx + w / 2, y = (h.ax === 'x' ? by + t / 2 : p) + 6, s = h.s, bob = Math.floor(G.t * 18) % 2;
      if (cart && itemOn(c, 'cart', x, y + 5 - bob, { s: 1.4, flip: s < 0 })) { fxLoop(c, 'sparks', '#ffb347', x - s * 8, y + 3, { s: 0.5, fps: 24 }); continue; }
      if (!cart && beast(c, h, L, x, y, s, i)) continue;
      if (cart) { c.fillStyle = OUT; box(c, x - 16, y - 19 - bob, 32, 18); c.fillStyle = '#5a5066'; box(c, x - 15, y - 17 - bob, 30, 15); c.fillStyle = '#7a7090'; box(c, x - 15, y - 17 - bob, 30, 2); c.fillStyle = '#7fe8ff'; for (const o of [-9, -2, 6]) box(c, x + o, y - 22 - bob, 4, 5); c.fillStyle = OUT; box(c, x - 12, y - 4, 7, 6); box(c, x + 5, y - 4, 7, 6); c.fillStyle = '#ffd34a'; box(c, x - s * 18, y - 2 + bob, 3, 2); }
      else if (h.ax === 'x') { // a ghost hound, running
        for (let g = 2; g >= 0; g--) { c.globalAlpha = [0.95, 0.4, 0.2][g]; const X = x - s * g * 12; c.fillStyle = L.d; box(c, X - 14, y - 16, 26, 11); c.fillStyle = L.m; box(c, X - 13, y - 15, 24, 8); box(c, X + (s > 0 ? 9 : -17), y - 20, 10, 9); for (let q = 0; q < 4; q++) box(c, X - 12 + q * 7, y - 6 + (Math.floor(G.t * 16 + q) % 2), 3, 6); c.fillStyle = L.l; box(c, X + (s > 0 ? 14 : -15), y - 18, 2, 2); if (L === LOOK.stag) { const q = X + (s > 0 ? 13 : -14); for (const o of [-4, 0, 4]) box(c, q + o, y - 27, 1, 6); box(c, q - 4, y - 22, 9, 1); } }
      } else for (let g = 2; g >= 0; g--) { c.globalAlpha = [0.95, 0.4, 0.2][g]; const Y = y - s * g * 10; c.fillStyle = L.d; box(c, x - 8, Y - 20, 16, 20); c.fillStyle = L.m; box(c, x - 7, Y - 19, 14, 14); box(c, x - 7, Y - 24, 4, 6); box(c, x + 3, Y - 24, 4, 6); c.fillStyle = L.l; box(c, x - 4, Y - 14, 2, 2); box(c, x + 2, Y - 14, 2, 2); if (L === LOOK.stag) for (const o of [-10, -6, 5, 9]) box(c, x + o, Y - 31, 1, 8); }
    }
  },
  grid(c, h, a, R, L) { // the legs come down
    const b = a - h.warn; if (b < -0.12) return; const drop = clamp((b + 0.12) / 0.12, 0, 1), up = b > 0.25 ? (b - 0.25) / 0.2 : 0;
    for (let j = 0; j * h.cell < R.h; j++) for (let i = 0; i * h.cell < R.w; i++) if ((i + j + h.ph) % 2 === 0) { const x = R.x0 + (i + 0.5) * h.cell, y = R.y0 + (j + 0.5) * h.cell + 8; if (y > R.y1 + 4 || x > R.x1) continue; const o = (1 - drop + up) * -90; c.globalAlpha = 1 - up; if (FA.items) { for (const [dx, sz] of [[-10, 1.1], [9, 1.25], [0, 1.7]]) itemAt(c, 'stalactite', x + dx, y + o - 11 * sz + (dx ? -3 : 3), { s: sz, dye: L.m, dyeA: 0.45, flip: dx > 0 }); continue; } for (const [dx, t] of [[-9, 26], [8, 30], [0, 40]]) spike(c, x + dx, y + o + (dx ? -3 : 3), t, L); }
  },
  bars(c, h, a, R, L) {
    if (a < h.warn) return; const f = 1 - (a - h.warn) / h.live; clipRoom(c, R);
    barsDo(c, h, R, o => { if (fxBeam(c, -260, o, 260, o, h.wide * 0.42, L, Math.min(1, f * 1.6))) return; for (const [w, col, al] of [[h.wide, L.d, 0.45], [h.wide * 0.6, L.m, 0.75], [h.wide * 0.22, L.l, 1]]) { c.globalAlpha = al * Math.min(1, f * 1.6); c.fillStyle = col; c.fillRect(-260, o - w / 2, 520, w); } }); c.restore();
  },
  spin(c, h, a, R, L) {
    if (a < h.warn) return; const f = Math.min(1, (h.warn + h.live - a) * 3); clipRoom(c, R);
    for (const b of arms(h, a)) { c.save(); c.translate(h.x, h.y); c.rotate(b); if (fxBeam(c, 0, 0, 330, 0, 5.5, L, f)) { c.restore(); fxAt(c, 'hit', L, 1 + Math.floor(G.t * 16) % 3, h.x, h.y, { s: 0.9, a: f }); continue; } for (const [w, col, al] of [[15, L.d, 0.45], [9, L.m, 0.85], [3, L.l, 1]]) { c.globalAlpha = al * f * (0.9 + 0.1 * Math.sin(G.t * 30)); c.fillStyle = col; c.fillRect(0, -w / 2, 330, w); } c.restore(); } c.restore();
  },
  shots(c, h, a, R, L) {
    if (a < h.warn) return; const r = 16 + (a - h.warn) * h.sp;
    for (let i = 0; i < h.n; i++) { if (shotGone(h, i, r)) continue; const b = h.a0 + i * TAU / h.n, x = h.x + Math.cos(b) * r, y = h.y + Math.sin(b) * r - 5; c.globalAlpha = 1; if (fxLoop(c, 'orb', L, x, y, { s: 0.72, rot: b, fps: 18, ph: i * 3 })) continue; c.globalAlpha = 0.3; c.fillStyle = L.m; box(c, x - 6, y - 6, 12, 12); c.globalAlpha = 1; c.fillStyle = OUT; box(c, x - 5, y - 4, 10, 8); box(c, x - 4, y - 5, 8, 10); c.fillStyle = L.m; box(c, x - 4, y - 3, 8, 6); box(c, x - 3, y - 4, 6, 8); c.fillStyle = L.l; box(c, x - 2, y - 3, 3, 3); }
  },
  circ(c, h, a, R, L) {
    const b = a - h.warn; if (h.big) { if (FA.on) return; if (b >= 0) { const q = h.r * (1 + b * 1.5); c.globalAlpha = 1 - b / 0.45; c.strokeStyle = L.l; c.lineWidth = 3; c.beginPath(); c.ellipse(h.x, h.y, q, q * SQ, 0, 0, TAU); c.stroke(); } return; }
    if (b < -0.45) return; const y = b < 0 ? h.y - -b / 0.45 * 130 : h.y; if (b > 0.12) return; // a rock coming down
    if (FA.items) { const w = [LOOK.wood, LOOK.leaf, LOOK.briar, LOOK.stag].includes(L), d = Math.floor(h.x) % 2 ? 1 : -1; b < 0 ? itemAt(c, w ? 'log' : L === LOOK.prism || L === LOOK.web ? 'gemrock' : 'boulder2', h.x, y - 8, { rot: b * 9 * d, s: w ? 0.9 : 1.15 }) : 0; return; }
    c.fillStyle = OUT; box(c, h.x - 8, y - 13, 16, 14); const wd = L === LOOK.wood || L === LOOK.leaf || L === LOOK.briar || L === LOOK.stag; c.fillStyle = wd ? '#5a4030' : '#6b6290'; box(c, h.x - 7, y - 12, 14, 12); c.fillStyle = wd ? '#8a6a44' : '#9a92b8'; box(c, h.x - 7, y - 12, 7, 4);
  },
};
// a ghostly copy of the hound or the stag, running down its lane
const GHOSTS = {};
function beast(c, h, L, x, y, s, i) {
  const kind = L === LOOK.stag || L === LOOK.wood || L === LOOK.leaf || L === LOOK.briar ? 'elderstag' : 'hound', f = Math.floor(G.t * 16 + i * 3) % 8;
  for (let g = 2; g >= 0; g--) {
    const n = kind + '@move' + ((f - g * 2 + 16) % 8), src = S[n]; if (!src?.px) return false; const im = GHOSTS[n + L.m] ||= tint(src, L.m, 0.55), sz = kind === 'hound' ? 0.75 : 0.6, X = h.ax === 'x' ? x - s * g * 16 : x, Y = h.ax === 'x' ? y : y - s * g * 14;
    c.globalAlpha = [0.92, 0.35, 0.18][g]; c.save(); c.translate(Math.round(X), Math.round(Y)); c.scale((h.ax === 'x' ? s : i % 2 ? 1 : -1) * sz, sz); c.drawImage(im, -Math.floor(im.width / 2), im.foot - im.height); c.restore();
  }
  c.globalAlpha = 1; return true;
}
function spike(c, x, y, t, L) { // a crystal leg, point down
  c.fillStyle = OUT; c.beginPath(); c.moveTo(x - 5, y - t); c.lineTo(x + 5, y - t); c.lineTo(x, y + 1); c.fill();
  c.fillStyle = L.d; c.beginPath(); c.moveTo(x - 4, y - t); c.lineTo(x + 4, y - t); c.lineTo(x, y - 1); c.fill(); c.fillStyle = L.m; c.beginPath(); c.moveTo(x - 4, y - t); c.lineTo(x, y - t); c.lineTo(x, y - 1); c.fill();
}
