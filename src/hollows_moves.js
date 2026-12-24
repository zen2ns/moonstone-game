// ===================== THE GEODE HOLLOWS: signature attacks =====================
// One big, readable attack each for most of the Hollows' monsters (hollows.js has their everyday behavior):
//   weave   Glimmer Spider   hops around you in a triangle, trailing silk: get out before it snaps shut
//   dust    Glintmoth        flies past or around you leaving glitter that goes off one after another, like a fuse
//   roll    Living Geode     curls up and rolls, bouncing off the walls, then sits there dizzy and open
//   mirror  Prism Wisp       a beam of light that bounces off the walls (the dashed line shows the whole way)
//   tether  two Prism Wisps  a beam strung between them that turns around you
//   star    Crystal Sentinel three slams: spikes in a cross, then in an X, then all around it
//   orbit   Geomancer        a ring of crystals that spins outward, then comes back in
//   throw   Prism Knight     throws its mirror shield: it bounces around the room, and the knight has no guard till it's back
// Each one is worked out from the monster's clock (e.t, seconds since it started) and a few numbers picked at the start
// (e.mv), so friends are sent those once and draw the very same thing. Damage only runs on the host.
import { G, clamp, dist, rand, shake, TAU, angDiff } from './state.js';
import { OUT } from './sprites.js';
import { spark, ring, dust } from './fx.js';
import { sfx } from './sfx.js';
import { ATTACKING, hitAll, shoot, warnLane, warnEllipse } from './enemies.js';
import { solidAt, free } from './world.js';
import { GEM, prism } from './hollows_look.js';
import { FA, fxAt, fxLoop, fxBeam, hatchFill, itemAt, itemRise, pixLine, pixRing, warnTrail } from './fx_art.js';

const D = n => Math.round(n * G.dmgMul);
export const R1 = n => Math.round(n * 10) / 10;
const knights = () => (G.knights?.length ? G.knights : [G.player]).filter(k => k && !k.dead);
const nearest = e => knights().sort((a, b) => dist(a.x, a.y, e.x, e.y) - dist(b.x, b.y, e.x, e.y))[0] || G.player;
export const segDist = (px, py, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, t = clamp(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1), 0, 1); return Math.hypot(px - ax - vx * t, py - ay - vy * t); };
const inTri = (x, y, [a, b, c]) => { const s = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]), i = s(a, b), j = s(b, c), k = s(c, a); return (i >= 0 && j >= 0 && k >= 0) || (i <= 0 && j <= 0 && k <= 0); };

// A path that bounces off walls: [[x, y], ...]. r: how wide the thing is.
function bounce(x, y, a, len, times, r) {
  const pts = [[x, y]], S = 4; let vx = Math.cos(a) * S, vy = Math.sin(a) * S;
  for (let d = 0; d < len; d += S) {
    if (!free(x + vx, y + vy, r)) {
      pts.push([x, y]); if (pts.length > times + 1) return pts;
      const bx = !free(x + vx, y, r), by = !free(x, y + vy, r); if (bx || !by) vx = -vx; if (by || !bx) vy = -vy;
      if (!free(x + vx, y + vy, r)) return pts;
    }
    x += vx; y += vy;
  }
  pts.push([x, y]); return pts;
}
const paths = new WeakMap(); // (each browser works a path out once)
function pathOf(e, len, times, r) { const m = e.mv, key = [m.x, m.y, m.a].join(); let c = paths.get(e); if (!c || c.key !== key) { paths.set(e, c = { key, pts: bounce(m.x, m.y, m.a, len, times, r) }); c.len = c.pts.reduce((s, q, i) => i ? s + dist(q[0], q[1], c.pts[i - 1][0], c.pts[i - 1][1]) : 0, 0); } return c; }
function along({ pts }, d) { // the spot d pixels down a path, and which stretch that's on
  for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = dist(ax, ay, bx, by); if (d <= l || i === pts.length - 1) { const k = l ? Math.min(1, d / l) : 1; return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k, i, a: Math.atan2(by - ay, bx - ax) }; } d -= l; }
  return { x: pts[0][0], y: pts[0][1], i: 0, a: 0 };
}

// Hurt every knight that `test` is true for, at most once per `again` seconds for the same `key`. fn(result) if it landed.
const HITS = new WeakMap();
export function strike(e, key, test, dmg, from, again = 1e9, fn) {
  let m = HITS.get(e); if (!m || m.at0 !== e.mv.n) HITS.set(e, m = { at0: e.mv.n, seen: new Map() });
  hitAll(k => test(k) && G.t - (m.seen.get(key + (k.kid ?? 0)) ?? -1e9) >= again, k => {
    const [x, y] = from ? from(k) : [e.x, e.y - 4], res = k.hurt(D(dmg), x, y);
    if (res !== 'miss') { m.seen.set(key + (k.kid ?? 0), G.t); fn?.(res, k); }
  });
}
export const past = (e, dt, t) => e.t >= t && e.t - e._dt < t; // did this frame cross time t?
let moveN = 0;
export const start = (e, s, mv) => { e.mv = { ...mv, n: ++moveN }; e.setState(s); e._dt = 0; };
export const done = (e, wait) => { e.mv = null; e.z = e.fly ? e.z : 0; e.sig = rand(wait, wait + 2); e.setState('rest'); };

export const MOVES = {
  weave: { // t: 0.3 crouch, then 4 hops of 0.36s (one to get there, three to weave), then it snaps
    begin(e, p) {
      const a0 = Math.atan2(e.y - p.y, e.x - p.x), s = e.strafe, pts = [];
      for (let i = 0; i < 3; i++) { let q = null; for (const r of [66, 54, 42]) { const x = p.x + Math.cos(a0 + s * i * TAU / 3) * r, y = p.y + Math.sin(a0 + s * i * TAU / 3) * r; if (free(x, y, 6)) { q = [R1(x), R1(y)]; break; } } if (!q) return false; pts.push(q); }
      start(e, 'weave', { from: [R1(e.x), R1(e.y)], pts }); sfx.telegraph(); return true;
    },
    run(e) {
      const m = e.mv, h = (e.t - 0.3) / 0.36, i = Math.floor(h), P = [m.from, ...m.pts, m.pts[0]];
      if (h >= 0 && i < 4) {
        const k = h - i, [ax, ay] = P[i], [bx, by] = P[i + 1]; e.x = ax + (bx - ax) * k; e.y = ay + (by - ay) * k; e.z = Math.sin(k * Math.PI) * 16; e.face = bx >= ax ? 1 : -1;
        if (Math.floor((e.t - e._dt - 0.3) / 0.36) !== i) sfx.skid();
      } else if (i >= 4) e.z = 0;
      for (let j = 1; j <= Math.min(3, i - 1); j++) strike(e, 'silk', k => segDist(k.x, k.y, ...P[j], ...P[j + 1]) < 3 + k.r * 0.4, 7, k => [k.x, k.y - 4], 0.7); // touching a finished thread stings
      if (past(e, 0, SNAP)) {
        const c = m.pts.reduce((s, q) => [s[0] + q[0] / 3, s[1] + q[1] / 3], [0, 0]);
        strike(e, 'snap', k => inTri(k.x, k.y, m.pts), 20, () => c); sfx.whoosh(); shake(2);
        for (const q of m.pts) for (let j = 1; j < 5; j++) spark(q[0] + (c[0] - q[0]) * j / 5, q[1] + (c[1] - q[1]) * j / 5, 4, '#e8ccff', 3, 80, 0.3);
      }
      if (e.t > SNAP + 0.25) done(e, 3.5);
    },
    ground(ctx, e, m) {
      const t = e.t, k = clamp((t - 0.3 - 0.72) / (SNAP - 1.02), 0, 1); if (t < 0.6) return;
      ctx.beginPath(); m.pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath();
      if (t < SNAP) { ctx.globalAlpha = 0.1 + 0.28 * k; ctx.fillStyle = k > 0.82 && Math.floor(G.t * 20) % 2 ? '#ff6a4a' : '#ff3a2a'; } else { ctx.globalAlpha = 0.8 * Math.max(0, 1 - (t - SNAP) / 0.25); ctx.fillStyle = '#ffffff'; }
      ctx.fill();
    },
    over(ctx, e, m) {
      const h = (e.t - 0.3) / 0.36, P = [m.from, ...m.pts, m.pts[0]]; if (e.t > SNAP) return;
      for (let j = 1; j <= 3; j++) { const k = clamp(h - j, 0, 1); if (k > 0) { const [ax, ay] = P[j], [bx, by] = P[j + 1]; thread(ctx, ax, ay, k < 1 ? e.x : bx, k < 1 ? e.y - e.z - 4 : by, 0.7 + 0.3 * Math.sin(G.t * 20)); } }
    },
  },

  dust: { // 8 puffs dropped 0.13s apart; each goes off 1.05s after it lands
    begin(e, p) {
      const pts = [], a = Math.atan2(p.y - e.y, p.x - e.x), loop = Math.random() < 0.45, s = e.strafe;
      for (let i = 0; i < 8; i++) {
        const f = i / 7, x = loop ? p.x + Math.cos(a + Math.PI + s * f * 5.2) * 46 : p.x + Math.cos(a) * (f * 170 - 85) - Math.sin(a) * Math.sin(f * TAU) * 20 * s, y = loop ? p.y + Math.sin(a + Math.PI + s * f * 5.2) * 46 : p.y + Math.sin(a) * (f * 170 - 85) + Math.cos(a) * Math.sin(f * TAU) * 20 * s;
        if (!solidAt(x, y)) pts.push([R1(x), R1(y)]);
      }
      if (pts.length < 5) return false;
      start(e, 'dust', { from: [R1(e.x), R1(e.y)], pts }); sfx.chime?.(); return true;
    },
    run(e, dt, p, away) {
      const { pts, from } = e.mv, f = (e.t - 0.35) / 0.13;
      if (e.t < 0.35) { const k = e.t / 0.35; e.x = from[0] + (pts[0][0] - from[0]) * k; e.y = from[1] + (pts[0][1] - from[1]) * k; }
      else if (f < pts.length - 1) { const i = Math.floor(f), k = f - i; e.x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k; e.y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k; e.face = pts[i + 1][0] >= pts[i][0] ? 1 : -1; }
      else away();
      pts.forEach((q, i) => { if (past(e, dt, 1.4 + i * 0.13)) { strike(e, 'p' + i, k => dist(k.x, k.y, q[0], q[1]) < 19 + k.r, 13, () => [q[0], q[1] - 4]); spark(q[0], q[1], 6, '#ffd6ec', 10, 120, 0.35); ring(q[0], q[1], '#ff9ad0', 2, 21, 0.2); sfx.block(); } });
      if (e.t > 1.55 + pts.length * 0.13) done(e, 2.2);
    },
    ground(ctx, e, m) { m.pts.forEach((q, i) => { const a = e.t - 0.35 - i * 0.13; if (a > 0 && a < 1.05) { warnEllipse(ctx, q[0], q[1], 19, 12, a / 1.05, true); for (let j = 0; j < 6; j++) { const b = j * TAU / 6 + G.t * 2 + i, r = 6 + 4 * Math.sin(G.t * 5 + j); ctx.fillStyle = j % 2 ? '#ffd6ec' : '#ffffff'; ctx.fillRect(Math.round(q[0] + Math.cos(b) * r), Math.round(q[1] - 3 + Math.sin(b) * r * 0.5), 1, 1); } } }); },
  },

  roll: { // 0.8s winding up, then along the path
    begin(e, p) {
      const a = Math.atan2(p.y - e.y, p.x - e.x); start(e, 'roll', { x: R1(e.x), y: R1(e.y), a: Math.round(a * 100) / 100 });
      if (pathOf(e, ROLL, 3, e.r).len < 60) { e.mv = null; e.setState('shut'); return false; }
      sfx.door?.(); sfx.bruteWind(); return true;
    },
    run(e, dt) {
      const c = pathOf(e, ROLL, 3, e.r), d = (e.t - 0.8) * 225; if (d < 0) { e.x = e.mv.x; e.y = e.mv.y; return; }
      const q = along(c, d); e.x = q.x; e.y = q.y; e.face = Math.cos(q.a) >= 0 ? 1 : -1; e.dir = { x: Math.cos(q.a), y: Math.sin(q.a) };
      if (Math.random() < 0.6) dust(e.x, e.y, 1, '#6b6290');
      if (e.hop !== q.i) { if (q.i > 1) { shake(2); sfx.hit(true); spark(e.x, e.y, 8, '#e8ccff', 10, 130); for (const o of [-0.45, 0, 0.45]) shoot(e.x, e.y, 7, q.a + o, 140, 3, D(9), '#e8ccff', 'crystal'); } e.hop = q.i; } // off a wall: chips fly
      let over = d >= c.len;
      strike(e, 'roll', k => dist(k.x, k.y, e.x, e.y) < e.r + k.r + 2, 17, null, 0.8, res => { if (res === 'parry') over = true; });
      if (over) { e.hop = 0; shake(2); sfx.boom(); done(e, 1.5); e.stun = Math.max(e.stun, 0.3); }
    },
    ground(ctx, e) { const c = pathOf(e, ROLL, 3, e.r); route(ctx, c.pts, e.r * 2, e.t / 0.8, e.t < 0.8 ? 1 : 0.35); },
  },

  mirror: { // aims for 0.5s, locks, fires at 0.95
    begin(e, p) { start(e, 'mirror', { x: R1(e.x), y: R1(e.y), a: Math.atan2(p.y - e.y, p.x - e.x) }); sfx.telegraph(); return true; },
    run(e, dt, p) {
      const m = e.mv; e.x = m.x; e.y = m.y;
      if (e.t < 0.5) { const a = m.a + clamp(angDiff(m.a, Math.atan2(p.y - e.y, p.x - e.x)), -3 * dt, 3 * dt); e.mv = { ...m, a: Math.round(a * 100) / 100 }; } // (a new object, so friends get the change)
      if (past(e, dt, 0.95)) { sfx.zap(); shake(1.5); }
      if (e.t >= 0.95 && e.t < 1.2) { const { pts } = pathOf(e, BEAM, 2, 2); strike(e, 'beam', k => pts.some((q, i) => i && segDist(k.x, k.y, ...pts[i - 1], ...q) < 5 + k.r * 0.6), 18, k => [k.x - Math.cos(m.a) * 10, k.y - Math.sin(m.a) * 10]); }
      if (e.t > 1.3) done(e, 1.6);
    },
    ground(ctx, e) { if (e.t < 0.95) dashes(ctx, pathOf(e, BEAM, 2, 2).pts, e.t / 0.95); },
    over(ctx, e) { if (e.t < 0.95) return; const { pts } = pathOf(e, BEAM, 2, 2), k = Math.max(0, 1 - (e.t - 0.95) / 0.35); for (let i = 1; i < pts.length; i++) light(ctx, pts[i - 1][0], pts[i - 1][1] - 8, pts[i][0], pts[i][1] - 8, k); for (const q of pts.slice(1, -1)) { if (fxAt(ctx, 'hit', '#7fe8ff', 2, q[0], q[1] - 8, { s: 0.6, a: k })) continue; ctx.globalAlpha = k; ctx.fillStyle = '#ffffff'; ctx.fillRect(q[0] - 3, q[1] - 11, 6, 6); ctx.globalAlpha = 1; } },
  },

  tether: { // two wisps: 1s to get into place, 3.2s turning
    begin(e, p) {
      const o = G.enemies.find(b => b !== e && b.kind === 'wisp' && !b.dead && b.state === 'drift' && !(b.stun > 0) && dist(b.x, b.y, e.x, e.y) < 280 && dist(b.x, b.y, p.x, p.y) < 260); if (!o) return false;
      const a0 = R1(Math.atan2(e.y - p.y, e.x - p.x)), c = { x: R1(p.x), y: R1(p.y), a0, w: 0.85 * e.strafe };
      start(e, 'tether', { ...c, mate: o.nid, lead: true, from: [R1(e.x), R1(e.y)] }); start(o, 'tether', { ...c, a0: a0 + Math.PI, mate: e.nid, lead: false, from: [R1(o.x), R1(o.y)] }); sfx.chime?.(); return true;
    },
    run(e, dt) {
      const m = e.mv, o = G.enemies.find(b => b.nid === m.mate && !b.dead && b.state === 'tether');
      if (!o || e.t > 4.2) { done(e, 2.5); return; }
      const a = m.a0 + m.w * Math.max(0, e.t - 1), k = Math.min(1, e.t / 0.8), x = m.x + Math.cos(a) * 88, y = m.y + Math.sin(a) * 88;
      e.x = m.from[0] + (x - m.from[0]) * k; e.y = m.from[1] + (y - m.from[1]) * k;
      if (!m.lead) return;
      if (past(e, dt, 1)) sfx.zap();
      if (e.t >= 1 && e.t < 4) strike(e, 'line', q => segDist(q.x, q.y, e.x, e.y, o.x, o.y) < 4 + q.r * 0.6, 14, q => [q.x - Math.sin(a) * -8 * Math.sign(m.w), q.y - Math.cos(a) * 8 * Math.sign(m.w)], 0.8);
    },
    ground(ctx, e, m) { if (!m.lead || e.t >= 1) return; const c = Math.cos(m.a0) * 88, s = Math.sin(m.a0) * 88; dashes(ctx, [[m.x + c, m.y + s], [m.x - c, m.y - s]], e.t); ctx.globalAlpha = 0.35; ctx.strokeStyle = '#ff6a4a'; ctx.lineWidth = 1; ctx.setLineDash([3, 5]); if (FA.on) pixRing(ctx, m.x, m.y, 88, 88, '#ff6a4a', 1.6, 1, 30, G.t); else { ctx.beginPath(); ctx.arc(m.x, m.y, 88, 0, TAU); ctx.stroke(); } ctx.setLineDash([]); ctx.globalAlpha = 1; },
    over(ctx, e, m) { if (!m.lead || e.t < 1) return; const o = G.enemies.find(b => b.nid === m.mate && !b.dead && b.state === 'tether'); if (o) light(ctx, e.x, e.y - e.z, o.x, o.y - o.z, clamp((4.1 - e.t) * 4, 0, 1) * (0.85 + 0.15 * Math.sin(G.t * 40))); },
  },

  star: { // slams at 0.85, 1.6 and 2.3
    begin(e, p) { start(e, 'star', { x: R1(e.x), y: R1(e.y), a: R1(Math.atan2(p.y - e.y, p.x - e.x)) }); sfx.bruteWind(); return true; },
    run(e, dt) {
      const m = e.mv; e.x = m.x; e.y = m.y;
      SLAMS.forEach((s, n) => {
        if (past(e, dt, s)) { shake(2.5); sfx.boom(); dust(m.x, m.y, 12, '#5e5680'); }
        const b = e.t - s; if (b < 0 || b > 0.45) return;
        if (n < 2) starArms(m, n).forEach(([a, len]) => strike(e, 's' + n, k => { const dx = k.x - m.x, dy = k.y - m.y, u = dx * Math.cos(a) + dy * Math.sin(a); return u > 4 && u < len + 6 && u < 12 + b * 420 && u > b * 420 - 130 && Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) < 7 + k.r * 0.6; }, 18));
        else if (b < 0.2) strike(e, 's2', k => dist(k.x, k.y, m.x, m.y) < 46 + k.r, 20);
      });
      if (e.t > 2.8) done(e, 2.5);
    },
    ground(ctx, e, m) { const n = SLAMS.findIndex(s => e.t < s); if (n < 0) return; const from = n ? SLAMS[n - 1] : 0, k = (e.t - from) / (SLAMS[n] - from); if (n < 2) for (const [a, len] of starArms(m, n)) warnLane(ctx, m.x, m.y, a, len + 6, 20, k); else warnEllipse(ctx, m.x, m.y, 50, 34, k); },
    over(ctx, e, m) {
      const up = b => b < 0 ? 0 : b < 0.08 ? b / 0.08 : b > 0.3 ? Math.max(0, 1 - (b - 0.3) / 0.15) : 1, L = [];
      SLAMS.forEach((s, n) => { const b = e.t - s; if (b < 0 || b > 0.95) return;
        if (n < 2) for (const [a, len] of starArms(m, n)) for (let u = 20; u < len; u += 14) L.push([m.x + Math.cos(a) * u, m.y + Math.sin(a) * u, up(b - u / 420)]);
        else for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = i % 2 ? 44 : 30; L.push([m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, up(b)]); } });
      L.sort((p, q) => p[1] - q[1]); for (const [x, y, k] of L) { const h = Math.round(17 * k); if (itemRise(ctx, 'crystals', x, y + 3, k, { flip: Math.round(x) % 2 })) continue; if (h > 2) { prism(ctx, x + 4, y + 1, 5, Math.round(h * 0.65), GEM.aqua, 2); prism(ctx, x, y + 2, 7, h, GEM.aqua); } }
    },
  },

  orbit: { // 0.9s gathering, then out and back over 3s
    begin(e) { start(e, 'orbit', { x: R1(e.x), y: R1(e.y), a: R1(rand(0, TAU)), w: 1.15 * e.strafe }); sfx.telegraph(); return true; },
    run(e, dt) {
      const m = e.mv; e.x = m.x; e.y = m.y; if (past(e, dt, 0.9)) sfx.whoosh(); if (past(e, dt, 2.4)) sfx.whoosh();
      if (e.t >= 0.9 && e.t < 3.9) { const c = gems(m, e.t); strike(e, 'gem', k => c.some(q => dist(k.x, k.y, q[0], q[1]) < 7 + k.r * 0.7), 15, null, 0.7); }
      if (e.t > 4) done(e, 2.5);
    },
    ground(ctx, e, m) { if (e.t < 0.9) { ctx.globalAlpha = 0.3 + 0.4 * e.t; ctx.strokeStyle = '#ff6a4a'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]); for (const r of [18 + 104 * e.t / 0.9]) { if (FA.on) { ctx.setLineDash([]); ctx.globalAlpha = 1; pixRing(ctx, m.x, m.y, r, r, '#ff5a3a', 0.9, 1, 36, G.t); pixRing(ctx, m.x, m.y, r - 2, r - 2, '#7a1a20', 0.6, 1); break; } ctx.beginPath(); ctx.arc(m.x, m.y, r, 0, TAU); ctx.stroke(); } ctx.setLineDash([]); ctx.globalAlpha = 1; } else if (e.t < 3.9) for (const [x, y] of gems(m, e.t)) { ctx.globalAlpha = 0.35; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y + 1, 6, 3, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; } },
    over(ctx, e, m) { if (e.t > 3.9) return; const k = Math.min(1, e.t / 0.7); for (const [x, y] of gems(m, e.t).sort((a, b) => a[1] - b[1])) { if (itemRise(ctx, 'crystalsP', x, y + 1, k)) { if (k >= 1) fxLoop(ctx, 'twinkle', '#ff9ad0', x + 4, y - 14, { s: 0.3, ph: x % 12 }); continue; } ctx.globalAlpha = 0.3; ctx.fillStyle = '#ff9ad0'; ctx.beginPath(); ctx.arc(x, y - 9, 9 * k, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; prism(ctx, x, y - 2, 7, Math.max(3, Math.round(15 * k)), GEM.rose); } },
  },

  throw: { // 0.6s to aim, then the shield flies its path, and comes straight home
    begin(e, p) { start(e, 'throw', { x: R1(e.x), y: R1(e.y), a: Math.round(Math.atan2(p.y - e.y, p.x - e.x) * 100) / 100 }); sfx.telegraph(); return true; },
    run(e, dt, p) {
      const q = shieldAt(e); if (past(e, dt, 0.6)) sfx.whoosh();
      if (!q) return;
      if (q.home >= 1) { sfx.block(); spark(e.x, e.y, 8, '#ffffff', 8, 100); done(e, 3); return; }
      if (e.hop !== q.i) { if (q.i > 1) { sfx.block(); spark(q.x, q.y, 8, '#e8ccff', 8, 120); } e.hop = q.i; }
      strike(e, 'shield' + q.i, k => dist(k.x, k.y, q.x, q.y) < 9 + k.r * 0.8, 16, () => [q.x - Math.cos(q.a) * 8, q.y - Math.sin(q.a) * 8], 0.5);
      const d = dist(p.x, p.y, e.x, e.y); if (d > 60) e.walk((p.x - e.x) / d, (p.y - e.y) / d, 22 * G.spdMul, dt);
    },
    ground(ctx, e) { const c = pathOf(e, SHIELD, 3, 4); if (e.t < 0.6) dashes(ctx, c.pts, e.t / 0.6); const q = shieldAt(e); if (q) { if (!q.home) { ctx.globalAlpha = 0.3; dashes(ctx, c.pts, 0.2); } ctx.globalAlpha = 0.35; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(q.x, q.y + 1, 8, 4, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; } },
    over(ctx, e) { const q = shieldAt(e); if (!q) return; const w = Math.max(2, Math.abs(Math.cos(e.t * 14)) * 9), x = Math.round(q.x), y = Math.round(q.y - 9);
      if (fxLoop(ctx, 'hex', '#c08aff', x, y, { s: 0.3, sy: 1 })) { ctx.save(); ctx.translate(x, y); ctx.scale(w / 9, 1); itemAt(ctx, 'lens', 0, 0, { s: 0.9 }); ctx.restore(); return; }
            for (const [r, col] of [[1, OUT], [0, '#8a8ec8'], [-2, '#e8ccff'], [-4, '#ffffff']]) { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, Math.max(1, w + r), 9 + r, 0, 0, TAU); ctx.fill(); } },
  },
};
const SNAP = 2.35, ROLL = 480, BEAM = 440, SHIELD = 430, SLAMS = [0.85, 1.6, 2.3];
for (const k of Object.keys(MOVES)) ATTACKING.add(k);
const starArms = (m, n) => ([0, 1, 2, 3].map(i => { const a = m.a + (i + n / 2) * TAU / 4; let l = 8; while (l < 145 && !solidAt(m.x + Math.cos(a) * l, m.y + Math.sin(a) * l)) l += 6; return [a, l]; }));
const gems = (m, t) => { const b = Math.max(0, t - 0.9), r = 16 + 106 * Math.sin(Math.min(1, b / 3) * Math.PI), out = []; for (let i = 0; i < 7; i++) { const a = m.a + i * TAU / 7 + m.w * t, x = m.x + Math.cos(a) * r, y = m.y + Math.sin(a) * r; if (!solidAt(x, y)) out.push([x, y]); } return out; };
function shieldAt(e) { // where the thrown shield is (null: not thrown yet). home: 0 = on its way out, up to 1 = back
  const c = pathOf(e, SHIELD, 3, 4), d = (e.t - 0.6) * 250; if (d < 0) return null;
  if (d < c.len) return { ...along(c, d), home: 0 };
  const [x, y] = c.pts[c.pts.length - 1], k = Math.min(1, (d - c.len) / Math.max(40, dist(x, y, e.x, e.y))); return { x: x + (e.x - x) * k, y: y + (e.y - y) * k, a: Math.atan2(e.y - y, e.x - x), i: 9, home: Math.max(0.001, k) };
}

// ---------------- when they're used
// Only two of these go on near each other at once, and never two of the same kind, so there's always a way through.
export function tryMove(e, s) {
  if (e.sig === undefined) e.sig = rand(1, 3);
  if (e.sig > 0 || e.stun > 0) return false;
  const on = G.enemies.filter(o => o !== e && !o.dead && o.mv && MOVES[o.state] && !(o.state === 'tether' && !o.mv.lead) && dist(o.x, o.y, e.x, e.y) < 340);
  if (on.length >= 2 || on.some(o => o.kind === e.kind) || !MOVES[s].begin(e, nearest(e))) { e.sig = 0.4; return false; }
  return true;
}
// Runs the attack going on (true), or counts down to the next one (false). away(): what a moth does once its dust is down.
export function runMove(e, dt, away) {
  if (!e.mv || !MOVES[e.state]) { if (e.sig > 0) e.sig -= dt; return false; }
  MOVES[e.state].run(e, dt, G.player, away); return true;
}
// Every frame, stunned or not: frozen, parried or cracked open mid-attack = the attack is off.
export function tickMove(e, dt) {
  e._dt = dt;
  if (e.mv && (e.stun > 0 || !MOVES[e.state])) { e.mv = null; e.hop = 0; if (!e.fly) e.z = 0; e.sig = rand(2, 3.5); if (MOVES[e.state]) e.setState('rest'); }
}
export const moveGround = (ctx, e) => { if (e.mv && MOVES[e.state]) { MOVES[e.state].ground?.(ctx, e, e.mv); ctx.globalAlpha = 1; } };
export const moveOver = (ctx, e) => { if (e.mv && MOVES[e.state]) { MOVES[e.state].over?.(ctx, e, e.mv); ctx.globalAlpha = 1; } };

// ---------------- drawing bits
export function dashes(ctx, pts, k) { if (warnTrail(ctx, pts, k, ctx.globalAlpha)) return; ctx.globalAlpha = 0.35 + 0.5 * k; ctx.strokeStyle = k > 0.75 ? '#ff2a1a' : '#ff6a4a'; ctx.lineWidth = k > 0.75 ? 2 : 1; ctx.setLineDash([4, 3]); ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
export function route(ctx, pts, w, k, al) { // a wide lane along a path, filling in
  ctx.lineJoin = 'round'; for (const [lw, col, a] of [[w, '#ff3a2a', 0.12 + 0.2 * Math.min(1, k)], [1, '#ff6a4a', 0.7]]) { ctx.globalAlpha = a * al; ctx.strokeStyle = col; if (FA.on && lw > 1) { ctx.strokeStyle = hatchFill(ctx); ctx.globalAlpha = (0.3 + 0.35 * Math.min(1, k)) * al; ctx.lineCap = 'round'; } else if (FA.on) { ctx.lineCap = 'butt'; warnTrail(ctx, pts, Math.min(1, k), al); continue; } ctx.lineWidth = lw; ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke(); }
  ctx.lineJoin = 'miter'; ctx.globalAlpha = 1;
}
function light(ctx, ax, ay, bx, by, k) { if (fxBeam(ctx, ax, ay, bx, by, 3, '#7fe8ff', k)) return; for (const [lw, c, a] of [[9, '#7fe8ff', 0.25], [5, '#7fe8ff', 0.8], [2, '#ffffff', 1]]) { ctx.globalAlpha = a * k; ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); } ctx.globalAlpha = 1; }
function thread(ctx, ax, ay, bx, by, k) { if (FA.on) { ctx.globalAlpha = 0.5 * k; pixLine(ctx, ax, ay, bx, by, '#6a3aa8', 3); ctx.globalAlpha = k; pixLine(ctx, ax, ay, bx, by, '#ffffff'); ctx.globalAlpha = 1; return; } for (const [lw, c, a] of [[4, '#b77bff', 0.3], [1, '#ffffff', 1]]) { ctx.globalAlpha = a * k; ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); } ctx.globalAlpha = 1; }
