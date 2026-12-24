// ===================== THE GLOAMWOOD: signature attacks =====================
// One big, readable attack each for its monsters (gloam.js has their everyday behavior). They plug into the Hollows' list
// (hollows_moves.js: how they're picked, called off, and why friends see the same thing):
//   joust      Stag Knight  charges all the way across the room, turns and does it again, three times
//   sporejump  Gloomcap     jumps on you, and leaves a ring of drifting spores where it lands
//   treehop    Boughshot    leaps from tree to tree, loosing an arrow from each one (three from the last)
//   swoop      Night Owl    climbs, then swoops through you along a curve, and back again
//   whirl      Bushling     two long bramble arms, spinning
//   logroll    Moss Hulk    rolls two logs at you, as wide as a hallway: go around, or dash through
//   petals     Dryad        a spiral of razor petals
import { G, clamp, dist, rand, shake, TAU } from './state.js';
import { OUT } from './sprites.js';
import { spark, ring, dust } from './fx.js';
import { sfx } from './sfx.js';
import { ATTACKING, shoot, warnLane, warnEllipse, PROJ_DRAW } from './enemies.js';
import { solidAt, free } from './world.js';
import { MOVES, strike, past, start, done, R1, dashes, route, segDist } from './hollows_moves.js';
import { GLOW, BARK } from './gloam_look.js';
import { FA, fxLoop, itemAt, pixLine } from './fx_art.js';

const D = n => Math.round(n * G.dmgMul), at = (e, p) => Math.round(Math.atan2(p.y - e.y, p.x - e.x) * 100) / 100;
const ray = (x, y, a, len, r = 5) => { let d = 0; while (d < len && free(x + Math.cos(a) * (d + 5), y + Math.sin(a) * (d + 5), r)) d += 5; return d; };
const px = (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); };

// a bramble, from a to b, wriggling (whirl, and the Heartwood's branches)
export function bramble(c, ax, ay, bx, by, w = 4, P = BARK) {
  const l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l, ny = (bx - ax) / l, q = d => { const s = Math.sin(d * 0.13 + G.t * 9) * 3 * Math.min(1, d / 20); return [ax + (bx - ax) * d / l + nx * s, ay + (by - ay) * d / l + ny * s]; };
  if (FA.on) { for (const [lw, col] of [[w + 2, OUT], [w, P[3]], [Math.max(1, w - 3), P[5]]]) { let [x0, y0] = q(0); for (let d = 6; d <= l; d += 6) { const [x, y] = q(d); pixLine(c, x0, y0, x, y, col, lw); x0 = x; y0 = y; } } for (let d = 10; d < l; d += 13) { const [x, y] = q(d); itemAt(c, 'thorn', x, y, { rot: d * 0.7 + (d % 2) * 3 }); } return; }
  for (const [lw, col] of [[w + 2, OUT], [w, P[3]], [Math.max(1, w - 3), P[5]]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); for (let d = 0; d <= l; d += 6) { const [x, y] = q(d); d ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
  for (let d = 8; d < l; d += 9) { const [x, y] = q(d), s = (d / 9 | 0) % 2 ? 1 : -1; px(c, x + nx * s * w * 0.8 - 1, y + ny * s * w * 0.8 - 1, 2, 2, GLOW.rose.M); }
}
PROJ_DRAW.thorn = (c, b, x, y) => { if (itemAt(c, 'thorn', x, y, { rot: Math.atan2(b.vy, b.vx) + Math.PI / 4 })) return; c.save(); c.translate(x, y); c.rotate(Math.atan2(b.vy, b.vx)); px(c, -6, -2, 12, 4, OUT); px(c, -5, -1, 9, 1, '#a07a48'); px(c, 2, -1, 4, 2, '#e8f0d8'); px(c, -6, -1, 3, 2, '#8ac068'); c.restore(); };
PROJ_DRAW.petal = (c, b, x, y) => petal(c, x, y, Math.atan2(b.vy, b.vx) + G.t * 7, b.color);
PROJ_DRAW.seed = (c, b, x, y) => { if (itemAt(c, 'seed', x, y, { rot: G.t * 8 })) return; px(c, x - 3, y - 3, 6, 6, OUT); px(c, x - 2, y - 2, 4, 4, '#e08a3c'); px(c, x - 2, y - 2, 2, 1, '#ffe0a0'); };
function petal(c, x, y, a, col) { if (itemAt(c, 'petal', x, y, { rot: a, dye: col || '#ff9ab0', dyeA: 0.35 })) return; c.save(); c.translate(Math.round(x), Math.round(y)); c.rotate(a); px(c, -5, -3, 10, 6, OUT); px(c, -4, -2, 8, 4, col); px(c, -2, -2, 5, 1, '#ffffff'); c.restore(); }

const HOP = 0.95, SW = [0.75, 1.45, 1.75, 2.45], ARM = 76, LOG = 34, PET = 36;
const bez = (m, k) => { const u = 1 - k; return [u * u * m.x + 2 * u * k * m.cx + k * k * m.ex, u * u * m.y + 2 * u * k * m.cy + k * k * m.ey]; };
const curve = m => Array.from({ length: 15 }, (_, i) => bez(m, i / 14));
const logs = (m, t) => [[m.a, 0.85], [m.b, 1.6]].map(([a, t0], i) => ({ a, t0, i, len: i ? m.lb : m.la, d: 14 + (t - t0) * 150 }));
const reach = new WeakMap(); // how far each petal flies before something stops it
const petals = (m, t) => { let R = reach.get(m); if (!R) reach.set(m, R = Array.from({ length: PET }, (_, i) => { const a = m.a + i * 0.62 * m.s; let d = 10; while (d < 185 && !solidAt(m.x + Math.cos(a) * d, m.y + Math.sin(a) * d)) d += 6; return [a, d]; })); return R.flatMap(([a, L], i) => { const d = 10 + (t - 0.7 - i * 0.055) * 92; return d < 10 || d > L ? [] : [[m.x + Math.cos(a) * d, m.y + Math.sin(a) * d, a, i]]; }); };

Object.assign(MOVES, {
  joust: {
    begin(e, p) { const a = at(e, p), L = ray(e.x, e.y, a, 330, 6); if (L < 45) return false; start(e, 'joust', { x: R1(e.x), y: R1(e.y), a, L, c: 0 }); sfx.bruteWind(); return true; },
    run(e, dt, p) {
      const m = e.mv, w = m.c ? 0.55 : 0.75, d = (e.t - w) * 300;
      if (d < 0) { e.x = m.x; e.y = m.y; if (e.t < w - 0.28) { const a = at(e, p); if (a !== m.a) e.mv = { ...m, a, L: ray(m.x, m.y, a, 330, 6) }; } e.face = Math.cos(e.mv.a) >= 0 ? 1 : -1; if (Math.random() < 0.3) dust(e.x - e.face * 6, e.y, 1, '#4a3a2c'); return; }
      if (past(e, dt, w)) sfx.skid(); e.x = m.x + Math.cos(m.a) * Math.min(d, m.L); e.y = m.y + Math.sin(m.a) * Math.min(d, m.L); if (Math.random() < 0.7) dust(e.x, e.y, 1, '#4a3a2c');
      let off = false; strike(e, 'j', k => segDist(k.x, k.y, e.x, e.y, e.x + Math.cos(m.a) * 16, e.y + Math.sin(m.a) * 16) < e.r + k.r + 1, 20, () => [e.x - Math.cos(m.a) * 12, e.y - Math.sin(m.a) * 12], 1e9, r => { off = r === 'parry'; });
      if (!off && d < m.L) return;
      if (!off && m.c < 2) { const a = at(e, p); start(e, 'joust', { x: R1(e.x), y: R1(e.y), a, L: ray(e.x, e.y, a, 330, 6), c: m.c + 1 }); return; }
      shake(2); sfx.hit(true); done(e, 3); e.stun = Math.max(e.stun, off ? 1.2 : 0.7);
    },
    ground(c, e, m) { const w = m.c ? 0.55 : 0.75; if (e.t < w) warnLane(c, m.x, m.y, m.a, m.L + 14, 24, e.t / w); },
  },
  sporejump: {
    begin(e, p) { let x = p.x, y = p.y; if (!free(x, y, 6)) return false; start(e, 'sporejump', { from: [R1(e.x), R1(e.y)], to: [R1(x), R1(y)], a: R1(rand(0, 1)) }); sfx.telegraph(); return true; },
    run(e, dt, p, away) {
      const m = e.mv, k = clamp((e.t - 0.5) / 0.5, 0, 1);
      if (e.t < 1) { e.x = m.from[0] + (m.to[0] - m.from[0]) * k; e.y = m.from[1] + (m.to[1] - m.from[1]) * k; e.z = Math.sin(k * Math.PI) * 38; if (past(e, dt, 0.5)) sfx.skid(); return; }
      e.z = 0; if (past(e, dt, 1)) { strike(e, 'land', q => dist(q.x, q.y, ...m.to) < 21 + q.r, 16, () => m.to); shake(2.5); sfx.slam(); dust(...m.to, 12, '#6a5a8a'); ring(...m.to, '#c79cff', 3, 30, 0.3); }
      for (const [x, y] of spores(m, e.t)) strike(e, 'spore', q => dist(q.x, q.y, x, y) < 10 + q.r * 0.5, 8, () => [x, y - 4], 0.7);
      if (e.t > 1.5) away?.(); if (e.t > 3.9) done(e, 1.8);
    },
    ground(c, e, m) { if (e.t < 1) warnEllipse(c, ...m.to, 22, 14, e.t); },
    over(c, e, m) { const f = Math.min(1, (3.9 - e.t) * 2); if (e.t > 1) spores(m, e.t).forEach(([x, y], i) => { const r = 9 + Math.sin(G.t * 4 + i * 2) * 1.5; if (fxLoop(c, 'gas', { dark: '#4a2a78', mid: '#8a5ad0', light: '#d8b8ff' }, x, y - 3, { s: r / 21, a: 0.8 * f, ph: i * 5, fps: 10 })) { itemAt(c, 'gasorb', x, y - 6, { dye: '#b77bff', dyeA: 0.75, a: f }); return; } for (const [q, col, al] of [[r + 2, '#4a2a78', 0.35], [r, '#8a5ad0', 0.4], [r * 0.55, '#d8b8ff', 0.35]]) { c.globalAlpha = al * f; c.fillStyle = col; c.beginPath(); c.ellipse(x, y - 5, q, q * 0.75, 0, 0, TAU); c.fill(); } c.globalAlpha = 0.9 * f; for (let j = 0; j < 3; j++) px(c, x + Math.sin(G.t * 2 + j * 2 + i) * 6, y - 5 + Math.cos(G.t * 2.4 + j * 3) * 4, 1, 1, '#ffffff'); }); },
  },
  treehop: {
    begin(e, p) {
      const trees = (G.level?.things || []).filter(t => t.kind === 'pillar' || t.kind === 'bigpillar').map(t => [t.x, t.y + 7]), pts = [], ok = ([x, y]) => { const d = dist(x, y, p.x, p.y); return d > 48 && d < 175 && free(x, y, 6) && pts.every(q => dist(x, y, ...q) > 50); };
      for (let i = 0; i < 3; i++) { let q = trees.filter(ok)[0 | Math.random() * trees.filter(ok).length]; for (let j = 0; !q && j < 24; j++) { const a = rand(0, TAU), r = rand(70, 130), s = [p.x + Math.cos(a) * r, p.y + Math.sin(a) * r]; if (ok(s)) q = s; } if (!q) return false; pts.push(q.map(R1)); }
      start(e, 'treehop', { from: [R1(e.x), R1(e.y)], pts, a: 0 }); sfx.telegraph(); return true;
    },
    run(e, dt, p) {
      const m = e.mv, i = Math.min(2, Math.floor(e.t / HOP)), t = e.t - i * HOP, A = i ? m.pts[i - 1] : m.from, B = m.pts[i], k = clamp(t / 0.32, 0, 1);
      e.x = A[0] + (B[0] - A[0]) * k; e.y = A[1] + (B[1] - A[1]) * k; e.z = Math.sin(k * Math.PI) * 30; if (k < 1) return;
      if (t < 0.6) { const a = at(e, p); if (a !== m.a) e.mv = { ...m, a }; } e.face = Math.cos(e.mv.a) >= 0 ? 1 : -1;
      if (past(e, dt, i * HOP + 0.8)) { for (const o of i < 2 ? [0] : [-0.2, 0, 0.2]) shoot(e.x, e.y, 8, e.mv.a + o, 270, 3, D(14), '#c8e0a0', 'thorn'); sfx.bow(0.7); }
      if (e.t > HOP * 3) done(e, 2.2);
    },
    ground(c, e, m) { const i = Math.min(2, Math.floor(e.t / HOP)), t = e.t - i * HOP; if (t < 0.32) { c.globalAlpha = 0.3; c.fillStyle = '#000'; c.beginPath(); c.ellipse(e.x, e.y, 7, 3, 0, 0, TAU); c.fill(); c.globalAlpha = 1; } else if (t < 0.8) for (const o of i < 2 ? [0] : [-0.2, 0, 0.2]) { const l = ray(e.x, e.y, m.a + o, 240, 1); dashes(c, [[e.x, e.y], [e.x + Math.cos(m.a + o) * l, e.y + Math.sin(m.a + o) * l]], (t - 0.32) / 0.48); } },
  },
  swoop: {
    begin(e, p) {
      const a = at(e, p), s = e.strafe; let ex, ey, f = 1; do { ex = p.x + Math.cos(a) * 95 * f - Math.sin(a) * 46 * s * f; ey = p.y + Math.sin(a) * 95 * f + Math.cos(a) * 46 * s * f; f -= 0.12; } while (f > 0.1 && solidAt(ex, ey));
      start(e, 'swoop', { x: R1(e.x), y: R1(e.y), ex: R1(ex), ey: R1(ey), cx: R1(2 * p.x - (e.x + ex) / 2), cy: R1(2 * p.y - (e.y + ey) / 2) }); sfx.telegraph(); return true;
    },
    run(e, dt) {
      const m = e.mv, t = e.t, n = t < SW[2] ? 0 : 1, k = clamp((t - SW[n * 2]) / 0.7, 0, 1), [x, y] = bez(m, n ? 1 - k : k), [x2] = bez(m, n ? 0.98 - k : k + 0.02);
      e.x = x; e.y = y; if (k > 0 && k < 1) e.face = x2 >= x ? 1 : -1; e.z = 12 + 30 * Math.abs(k * 2 - 1) * (t < SW[0] ? t / SW[0] : t > SW[3] ? Math.max(0, 1 - (t - SW[3]) * 4) : 1);
      if (past(e, dt, SW[0]) || past(e, dt, SW[2])) sfx.whoosh(); if (k > 0.22 && k < 0.78) strike(e, 's' + n, q => dist(q.x, q.y, x, y) < 12 + q.r, 16);
      if (t > SW[3] + 0.25) done(e, 2.2);
    },
    ground(c, e, m) { const t = e.t; if (t < SW[0]) route(c, curve(m), 20, t / SW[0], 1); else if (t < SW[2]) route(c, curve(m), 20, Math.max(0.2, (t - SW[1]) / 0.3), 0.8); c.globalAlpha = 0.3; c.fillStyle = '#000'; c.beginPath(); c.ellipse(e.x, e.y, 8, 4, 0, 0, TAU); c.fill(); c.globalAlpha = 1; },
  },
  whirl: {
    begin(e, p) { start(e, 'whirl', { x: R1(e.x), y: R1(e.y), a: R1(at(e, p) + 1), w: 3 * e.strafe }); sfx.bruteWind(); return true; },
    run(e, dt) {
      const m = e.mv; e.x = m.x; e.y = m.y; if (past(e, dt, 0.65) || past(e, dt, 1.4) || past(e, dt, 2.1)) sfx.whoosh();
      if (e.t > 0.65 && e.t < 2.75) for (const a of armsOf(m, e.t)) strike(e, 'w', k => segDist(k.x, k.y, m.x, m.y, m.x + Math.cos(a) * ARM, m.y + Math.sin(a) * ARM * 0.85) < 4 + k.r * 0.6, 15, null, 0.8);
      if (e.t > 3) done(e, 2.5);
    },
    ground(c, e, m) { if (e.t > 0.65) return; warnEllipse(c, m.x, m.y, ARM, ARM * 0.85, e.t / 0.65); },
    over(c, e, m) { const k = clamp((e.t - 0.45) / 0.25, 0, 1) * clamp((2.95 - e.t) / 0.2, 0, 1); if (k > 0.05) for (const a of armsOf(m, e.t)) bramble(c, m.x, m.y - 7, m.x + Math.cos(a) * ARM * k, m.y - 5 + Math.sin(a) * ARM * 0.85 * k, 4); },
  },
  logroll: {
    begin(e, p) { const a = at(e, p), la = ray(e.x, e.y, a, 300, 3); if (la < 50) return false; start(e, 'logroll', { x: R1(e.x), y: R1(e.y), a, b: a, la, lb: 0 }); sfx.bruteWind(); return true; },
    run(e, dt, p) {
      const m = e.mv, t = e.t; e.x = m.x; e.y = m.y; e.face = Math.cos(t < 0.85 ? m.a : m.b) >= 0 ? 1 : -1;
      if (t < 0.5) { const a = at(e, p); if (a !== m.a) e.mv = { ...m, a, la: ray(m.x, m.y, a, 300, 3) }; } else if (t > 0.9 && t < 1.3) { const b = at(e, p); if (b !== m.b || !m.lb) e.mv = { ...m, b, lb: ray(m.x, m.y, b, 300, 3) }; }
      for (const g of logs(e.mv, t)) { if (past(e, dt, g.t0)) { sfx.slam(); sfx.rumble(); shake(2); } if (t < g.t0 || g.d > g.len) continue; const c = Math.cos(g.a), s = Math.sin(g.a); strike(e, 'log' + g.i, k => { const dx = k.x - m.x, dy = k.y - m.y; return Math.abs(dx * c + dy * s - g.d) < 8 && Math.abs(dy * c - dx * s) < LOG; }, 20, k => [k.x - c * 12, k.y - s * 12]); }
      if (t > 1.7 + Math.max(0.5, m.lb / 150)) done(e, 3);
    },
    ground(c, e, m) { for (const g of logs(m, e.t)) if (e.t < g.t0 && e.t > g.t0 - 0.85 && g.len) warnLane(c, m.x, m.y, g.a, g.len, LOG * 2, 1 - (g.t0 - e.t) / 0.85); },
    over(c, e, m) { for (const g of logs(m, e.t)) if (e.t >= g.t0 && g.d < g.len) { c.save(); c.translate(m.x + Math.cos(g.a) * g.d, m.y + Math.sin(g.a) * g.d - 5); c.rotate(g.a); if (FA.items) { c.rotate(Math.PI / 2); const v = Math.floor(G.t * 10) % 2; for (const o of [-20, 20]) itemAt(c, 'log', o, 0, { s: 1.4, flip: o > 0, rot: v ? 0.12 : -0.05 }); c.restore(); fxLoop(c, 'puff', '#6a5a4a', m.x + Math.cos(g.a) * (g.d - 10), m.y + Math.sin(g.a) * (g.d - 10), { s: 1.2, a: 0.6, fps: 18 }); continue; } px(c, -8, -LOG, 16, LOG * 2, OUT); for (let i = 0; i < 7; i++) px(c, -7 + i * 2, -LOG + 1, 2, LOG * 2 - 2, BARK[1 + ((i + Math.floor(G.t * 24)) % 5)]); px(c, -7, -LOG + 1, 14, 3, BARK[5]); px(c, -7, LOG - 4, 14, 3, BARK[5]); px(c, -3, -LOG / 2, 6, 6, '#4f8a58'); px(c, -4, LOG / 3, 6, 5, '#35603b'); c.restore(); } },
  },
  petals: {
    begin(e, p) { start(e, 'petals', { x: R1(e.x), y: R1(e.y), a: R1(at(e, p) + 0.8), s: e.strafe }); sfx.chime(); return true; },
    run(e, dt, p, away) {
      const m = e.mv; if (e.t < 2.8) { e.x = m.x; e.y = m.y; if (e.t > 0.7 && Math.floor(e.t * 5) !== Math.floor((e.t - dt) * 5)) sfx.whoosh(); } else away?.();
      const P = petals(m, e.t); if (e.t > 0.7) strike(e, 'p', k => P.some(q => dist(k.x, k.y, q[0], q[1]) < 5 + k.r * 0.7), 13, null, 0.5);
      if (e.t > 4.6) done(e, 2.6);
    },
    ground(c, e, m) { if (e.t < 0.7) warnEllipse(c, m.x, m.y, 26, 17, e.t / 0.7, true); },
    over(c, e, m) { if (e.t > 0.7) for (const [x, y, a, i] of petals(m, e.t)) petal(c, x, y - 6, a + G.t * 6, i % 3 ? '#f0708c' : '#ff9ab0'); else for (let i = 0; i < 6; i++) { const a = G.t * 6 + i; petal(c, m.x + Math.cos(a) * 14, m.y - 10 + Math.sin(a) * 7, a, '#ff9ab0'); } },
  },
});
const spores = (m, t) => { const r = 14 + 30 * (1 - Math.exp(-(t - 1) * 1.4)); return Array.from({ length: 6 }, (_, i) => { const a = m.a + i * TAU / 6 + (t - 1) * 0.35; return [m.to[0] + Math.cos(a) * r, m.to[1] + Math.sin(a) * r * 0.8]; }).filter(q => !solidAt(...q)); };
const armsOf = (m, t) => { const a = m.a + m.w * Math.max(0, t - 0.65); return [a, a + Math.PI]; };
for (const k of ['joust', 'sporejump', 'treehop', 'swoop', 'whirl', 'logroll', 'petals']) ATTACKING.add(k);
