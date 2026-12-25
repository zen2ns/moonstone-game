// ===================== THE GEODE HOLLOWS: its monsters and bosses =====================
// A deep crystal cave (the second dungeon, for Rare-Epic gear). Everything here plugs into enemies.js: the stats go
// into ENEMY_DEFS, the behavior is a method on Enemy named after the kind (like every other monster), and the extra
// drawing and rules go through HOOKS. Sprites are in hollows_sprites.js, the cave's look in hollows_look.js.
//
//   shardling    tiny crystal crabs in packs of three: skitter around you, then dart in
//   glimspider   circles you and leaps onto you or spits a fan of web; weaves a triangle of silk around you
//   delver       undead miner: a pickaxe swing up close, lit dynamite from range
//   glintmoth    harmless itself, but leaves trails of glitter that go off like a fuse
//   geode        a living rock: shut, it barely takes damage. It rolls around the room, then lies open: hit it then
//                (a big hit cracks it open)
//   wisp         keeps its distance and fires a beam that bounces off walls; two of them string a beam between them
//   sentinel     a heavy crystal golem: slams out a cross of spikes, then an X; stomps if you're close
//   geomancer    a kobold caster: covers other monsters in crystal armor, sends a ring of crystals out and back,
//                or raises spikes under you
//   prismknight  a mirror shield (blocks hits and arrows from the front; big hits break its guard), a two-hit
//                sword combo, and it throws the shield (while it's gone, it can't block)
// The big attacks are in hollows_moves.js.
//
// Bosses: the Crystal Matriarch (spider queen: leaps, web sprays, egg sacs that hatch, crystal leg spikes),
// the Gemcutter (a giant undead miner: pickaxe slams that split the floor, dynamite, cave-ins, a charge) and the
// final boss, the Prism Heart (sweeping light beams, crystal rain, a shockwave, and prisms that shield it).
import { G, clamp, dist, rand, randi, shake, hitstop, TAU, angDiff } from './state.js';
import { S, OUT } from './sprites.js';
import { spark, addText, ring, dust, banner } from './fx.js';
import { sfx } from './sfx.js';
import { Enemy, ENEMY_DEFS, HOOKS, HEAVY, ATTACKING, hitAll, shoot, warnLane, warnEllipse, warnCone, drawShockwave, PROJ_DRAW, pickW } from './enemies.js';
import { FA, fxAt, fxLoop, fxOnce, fxBeam, fxSwipe, itemAt, itemOn, itemRise, playFx, pixLine, warnTrail } from './fx_art.js';
import { oval, inArc, touching, laneW, SQ, ARC } from './hit.js';
import { solidAt, free } from './world.js';
import { GEM, prism } from './hollows_look.js';
import { tryMove, runMove, tickMove, moveGround, moveOver } from './hollows_moves.js';
import { drawTurned, bake } from './turn.js';
import { artFrame } from './art.js';

// hq: their materials drop at Rare quality or better (sometimes Epic), not the crypt's Common
Object.assign(ENEMY_DEFS, {
  shardling:   { hp: 16, size: 1,   r: 5, h: 7,  kbRes: 0,   blood: '#7fe8ff', hq: true, drops: [['quartz', 0.12], ['stone', 0.2]] },
  glimspider:  { hp: 40, size: 1.5, r: 6, h: 8,  kbRes: 0.1, blood: '#e8ccff', hq: true, drops: [['glimsilk', 0.3], ['string', 0.35]] },
  delver:      { hp: 58, size: 1.5, r: 6, h: 15, kbRes: 0.2, blood: '#e6dfc8', hq: true, drops: [['ore', 0.3], ['metal', 0.4], ['bone', 0.2]] },
  glintmoth:   { hp: 22, size: 1.5, r: 5, h: 9,  kbRes: 0,   blood: '#ffd6ec', hq: true, drops: [['glimsilk', 0.3], ['wing', 0.2], ['leather', 0.2]], fly: true },
  geode:       { hp: 70, size: 1.5, r: 8, h: 11, kbRes: 0.7, blood: '#b77bff', hq: true, el: 'stone', drops: [['quartz', 0.4], ['stone', 0.6], ['ess_stone', 0.15]] },
  wisp:        { hp: 46, size: 1.5, r: 6, h: 12, kbRes: 0.3, blood: '#c4f5ff', hq: true, el: 'moon', drops: [['ess_moon', 0.25], ['quartz', 0.25]], fly: true },
  sentinel:    { hp: 185, size: 2,  r: 10, h: 18, kbRes: 0.8, blood: '#7fe8ff', hq: true, el: 'stone', drops: [['quartz', 0.6], ['stone', 0.7], ['ess_stone', 0.3]] },
  geomancer:   { hp: 62, size: 1.5, r: 6, h: 13, kbRes: 0.2, blood: '#e0b8ff', hq: true, el: 'stone', drops: [['ore', 0.4], ['ess_stone', 0.3], ['leather', 0.3]] },
  prismknight: { hp: 150, size: 2,  r: 8, h: 15, kbRes: 0.7, blood: '#e8ccff', hq: true, el: 'moon', drops: [['quartz', 0.5], ['metal', 0.6], ['ess_moon', 0.2]] },
  eggsac:      { hp: 30, size: 1.5, r: 6, h: 7,  kbRes: 1,   blood: '#d9c4f2', drops: [] },
  prism:       { hp: 80, size: 1.5, r: 6, h: 14, kbRes: 1,   blood: '#e8ccff', drops: [] },
  // bosses
  matriarch:   { hp: 1000, r: 16, h: 26, kbRes: 1, blood: '#d9c4f2', drops: [], boss: true, trophy: 'eye', title: 'THE CRYSTAL MATRIARCH' },
  gemcutter:   { hp: 1050, r: 15, h: 30, kbRes: 1, blood: '#e6dfc8', drops: [], boss: true, trophy: 'pick', title: 'THE GEMCUTTER' },
  prismheart:  { hp: 1500, r: 18, h: 36, kbRes: 1, blood: '#e8ccff', drops: [], boss: true, final: true, trophy: 'prism', title: 'THE PRISM HEART' },
});
for (const k of ['geode', 'sentinel', 'prismknight']) HEAVY.add(k);
for (const s of ['hop', 'slam', 'spit', 'drop', 'stomp']) ATTACKING.add(s);

const P = () => G.player;
const D = n => Math.round(n * G.dmgMul);
const SP = n => n * G.spdMul;
const knights = () => (G.knights?.length ? G.knights : [G.player]).filter(k => k && !k.dead);
function hitCircle(x, y, r, dmg, from) { hitAll(k => oval(k, x, y) < r + 3, k => k.hurt(D(dmg), from ? from.x : x, from ? from.y - 4 : y - 4)); }
// distance from (px, py) to the segment a-b
function segDist(px, py, ax, ay, bx, by) { const vx = bx - ax, vy = by - ay, l = vx * vx + vy * vy || 1, t = clamp(((px - ax) * vx + (py - ay) * vy) / l, 0, 1); return Math.hypot(px - ax - vx * t, py - ay - vy * t); }
// how far a line from (x, y) at angle a goes before a wall (max len)
function rayLen(x, y, a, len) { const c = Math.cos(a), s = Math.sin(a); for (let d = 8; d < len; d += 6) if (solidAt(x + c * d, y + s * d)) return d; return len; }
const inArena = (x, y) => !solidAt(x, y) && free(x, y, 4);

// ---------------- shared hazards (kept on the monster so friends see them too)
// SPIKES: crystal spikes that burst out of the floor after a warning. {x, y, t (counts up; < 0 = not yet), warn, r, d}
export const SPIKE_DRAW = {}; // other looks for them (gloam.js: thorns)
export function addSpike(e, x, y, delay, warn = 0.6, r = 11, d = 16, kind = 'spike') { if (!inArena(x, y)) return false; (e.spikes ||= []).push({ x, y, t: -delay, warn, r, d, kind }); return true; }
export function updateSpikes(e, dt) {
  if (!e.spikes?.length) return;
  for (const s of e.spikes) {
    const was = s.t; s.t += dt;
    if (was < s.warn && s.t >= s.warn) { // erupt
      hitCircle(s.x, s.y, s.r, s.d);
      if (s.kind === 'rock') { dust(s.x, s.y, 10, '#6b6290'); spark(s.x, s.y, 4, '#8a83a0', 8, 90); sfx.hit(false); }
      else if (SPIKE_DRAW[s.kind]) { spark(s.x, s.y, 5, '#8a6a44', 4, 90, 0.3); sfx.hit(false); }
      else { spark(s.x, s.y, 8, '#c4f5ff', 8, 110, 0.35); sfx.block(); }
    }
  }
  e.spikes = e.spikes.filter(s => s.t < s.warn + 0.45);
}
const CASTS = new Set(['geomancer', 'dryad', 'briarwitch']); // these grow them by magic
export function drawSpikesGround(ctx, e) {
  for (const s of e.spikes || []) if (s.t >= 0 && s.t < s.warn) warnEllipse(ctx, s.x, s.y, s.r + 2, (s.r + 2) * 0.6, s.t / s.warn, CASTS.has(e.kind));
}
export function drawSpikesOver(ctx, e) {
  for (const s of e.spikes || []) {
    if (s.kind === 'rock' && s.t >= 0 && s.t < s.warn) { // a rock falling from the ceiling
      const k = s.t / s.warn, y = s.y - 140 * (1 - k), x = Math.round(s.x);
      if (k > 0.35 && itemAt(ctx, 'gemrock', x, y - 6, { rot: s.t * 6 })) continue;
      if (k > 0.45) { ctx.fillStyle = OUT; ctx.fillRect(x - 5, Math.round(y) - 9, 10, 9); ctx.fillStyle = '#6b6290'; ctx.fillRect(x - 4, Math.round(y) - 8, 8, 7); ctx.fillStyle = '#8a83a0'; ctx.fillRect(x - 4, Math.round(y) - 8, 4, 2); }
      continue;
    }
    if (s.t < s.warn) continue;
    const a = s.t - s.warn, up = a < 0.08 ? a / 0.08 : a > 0.3 ? Math.max(0, 1 - (a - 0.3) / 0.15) : 1;
    if (s.kind === 'rock' && fxOnce(ctx, 'debris', '#8a80b8', a / 0.45, s.x, s.y - 4, { s: 0.7 })) continue;
    if (s.kind === 'rock') { ctx.globalAlpha = up; ctx.fillStyle = '#4a4262'; ctx.fillRect(Math.round(s.x) - 6, Math.round(s.y) - 4, 12, 4); ctx.globalAlpha = 1; continue; }
    if (SPIKE_DRAW[s.kind]) { SPIKE_DRAW[s.kind](ctx, s, up); continue; }
    if (itemRise(ctx, s.kind === 'pink' ? 'crystalsP' : 'crystals', s.x, s.y + 3, up, { flip: Math.round(s.x) % 2 })) continue;
    const P2 = s.kind === 'pink' ? GEM.rose : GEM.aqua, h = Math.round(16 * up);
    if (h < 2) continue;
    prism(ctx, s.x - 5, s.y + 1, 5, Math.round(h * 0.7), P2, -2);
    prism(ctx, s.x + 5, s.y + 1, 5, Math.round(h * 0.6), P2, 2);
    prism(ctx, s.x, s.y + 2, 7, h, P2);
  }
}
// DYNAMITE: thrown in an arc, blows up where it lands. {x0, y0, x, y, t, fall, r, d}
function throwDyn(e, x, y, fall = 0.9, r = 24, d = 16) { (e.dyn ||= []).push({ x0: e.x, y0: e.y - e.h, x, y, t: 0, fall, r, d }); sfx.swing?.(false); }
function updateDyn(e, dt) {
  if (!e.dyn?.length) return;
  for (const b of e.dyn) {
    b.t += dt;
    if (b.t >= b.fall && !b.boom) {
      b.boom = true; hitCircle(b.x, b.y, b.r, b.d);
      spark(b.x, b.y, 6, '#ffd34a', 14, 150, 0.4); spark(b.x, b.y, 6, '#ff6a2a', 10, 120, 0.3); ring(b.x, b.y, '#ffb347', 3, b.r + 6, 0.25);
      dust(b.x, b.y, 12, '#5e5680'); sfx.boom(); shake(2);
      playFx('blast', b.x, b.y - 5, '#ff7a2a', { life: 0.45, s: (b.r + 6) / 50, sy: 0.75 }); playFx('scorch', b.x, b.y, '#4a3a4a', { life: 1.6, g: true, s: b.r / 20, sy: 0.6 });
    }
  }
  e.dyn = e.dyn.filter(b => !b.boom);
}
function drawDynGround(ctx, e) { for (const b of e.dyn || []) warnEllipse(ctx, b.x, b.y, b.r, b.r * 0.62, Math.min(1, b.t / b.fall)); }
function drawDynOver(ctx, e) {
  for (const b of e.dyn || []) {
    const k = Math.min(1, b.t / b.fall), bx = Math.round(b.x0 + (b.x - b.x0) * k), by = Math.round(b.y0 + (b.y - b.y0) * k - Math.sin(k * Math.PI) * 50);
    if (itemAt(ctx, 'dynamite', bx, by, { rot: b.t * 12 })) { fxLoop(ctx, 'sparks', '#ffd34a', bx, by - 5, { s: 0.25, fps: 24 }); continue; }
    ctx.save(); ctx.translate(bx, by); ctx.rotate(b.t * 12);
    ctx.fillStyle = OUT; ctx.fillRect(-4, -2, 8, 4); ctx.fillStyle = '#c0303a'; ctx.fillRect(-3, -1, 6, 2); ctx.fillStyle = '#ff6a6a'; ctx.fillRect(-3, -1, 6, 1);
    ctx.restore();
    ctx.fillStyle = Math.floor(G.t * 20) % 2 ? '#ffd34a' : '#ffffff'; ctx.fillRect(bx + 3, by - 4, 1, 1);
  }
}
// BEAMS: a line of light that hurts once. Used by wisps, prisms and the Prism Heart.
function drawBeam(ctx, x, y, a, len, k, col = '#7fe8ff', w = 5) {
  const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
  if (fxBeam(ctx, x, y, ex, ey, w * 0.6, col, k)) { fxAt(ctx, 'hit', col, 1 + Math.floor(G.t * 20) % 3, ex, ey, { s: 0.55, a: k }); fxAt(ctx, 'hit', col, 2, x, y, { s: 0.35, a: k }); return; }
  for (const [lw, c, al] of [[w + 4, col, 0.25], [w, col, 0.8], [Math.max(1, w - 3), '#ffffff', 1]]) {
    ctx.globalAlpha = al * k; ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
function drawAimLine(ctx, x, y, a, len, k) {
  if (warnTrail(ctx, [[x, y], [x + Math.cos(a) * len, y + Math.sin(a) * len]], k)) return;
  ctx.globalAlpha = 0.3 + 0.5 * k; ctx.strokeStyle = k > 0.75 ? '#ff2a1a' : '#ff6a4a'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
}
function beamHit(x, y, a, len, dmg, set, wide = 6) {
  const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
  hitAll(k => !set.has(k.kid ?? 0) && segDist(k.x, k.y, x, y, ex, ey) < wide + k.r * 0.6, k => { set.add(k.kid ?? 0); k.hurt(D(dmg), k.x - Math.cos(a) * 10, k.y - Math.sin(a) * 10); });
}
// projectiles of the Hollows: crystal shards and web globs
PROJ_DRAW.crystal = (ctx, b, x, y) => {
  if (itemAt(ctx, 'shard', x, y, { rot: Math.atan2(b.vy, b.vx), dye: b.color, dyeA: 0.35 })) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(b.vy, b.vx));
  ctx.fillStyle = OUT; ctx.fillRect(-4, -2, 9, 4); ctx.fillRect(5, -1, 1, 2);
  ctx.fillStyle = b.color; ctx.fillRect(-3, -1, 7, 2); ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -1, 4, 1);
  ctx.restore();
};
PROJ_DRAW.web = (ctx, b, x, y) => {
  if (itemAt(ctx, 'web', x, y, { rot: G.t * 9 + b.x * 0.02 })) return;
  ctx.fillStyle = OUT; ctx.fillRect(x - 3, y - 3, 6, 6);
  ctx.fillStyle = '#e8ccff'; ctx.fillRect(x - 2, y - 2, 4, 4); ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 2, y - 2, 1, 1); ctx.fillRect(x + 1, y + 1, 1, 1);
};

// ---------------- crystal armor (a Geomancer's spell): soaks damage until it shatters. Any monster can wear it.
G.drawCrys = (ctx, e) => {
  const img = S[e.sprite() + 'W']; if (!img) return; const K = img.px ? 1 : e.k || 1;
  ctx.save(); ctx.globalAlpha = 0.35 + 0.15 * Math.sin(G.t * 6 + e.seed);
  ctx.translate(Math.round(e.x), Math.round(e.y - e.z)); if (e.face < 0) ctx.scale(-1, 1); ctx.scale(K * 1.12, K * 1.08);
  const c = document.createElement('canvas'); // (tinted once per frame per monster: a handful at most)
  c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#7fe8ff'; x.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(c, -Math.floor(img.width / 2), (img.foot || 0) - img.height); ctx.restore();
  if (Math.random() < 0.15) G.particles.push({ x: e.x + rand(-e.r, e.r), y: e.y, z: rand(0, e.h), vx: 0, vy: 0, vz: 12, grav: 0, life: 0.4, max: 0.4, color: '#c4f5ff', size: 1 });
};

// ================================================================= the monsters
const E = Enemy.prototype;

// ---- Shardling
HOOKS.shardling = { init(e) { e.cd = rand(0.2, 0.8); }, die(e) { for (let i = 0; i < 5; i++) spark(e.x, e.y, 4, i % 2 ? '#c4f5ff' : '#5fd3ee', 2, 120, 0.4); } };
E.shardling = function (dt) {
  const p = P(), { dx, d, nx, ny } = this.toPlayer();
  this.cd -= dt;
  switch (this.state) {
    case 'chase': {
      const zig = Math.sin(G.t * 8 + this.seed * 3) * 0.8, close = d < 36 ? -0.4 : 1;
      this.walk(nx * close - ny * zig * this.strafe, ny * close + nx * zig * this.strafe, SP(80), dt);
      this.face = dx >= 0 ? 1 : -1;
      if (d < 48 && this.cd <= 0) { this.setState('wind'); this.dir = { x: nx, y: ny }; }
      break;
    }
    case 'wind':
      if (this.t < 0.16) this.dir = { x: nx, y: ny };
      this.warn = { lane: 240 * 0.16, w: laneW(this, this.dir), k: this.t / 0.32 };
      if (this.t >= 0.32) { this.setState('lunge'); this.hitDone = false; sfx.skid(); }
      break;
    case 'lunge':
      this.x += this.dir.x * 240 * dt; this.y += this.dir.y * 240 * dt;
      if (!this.hitDone && touching(this, p)) { this.hitDone = true; this.reactToGuard(p.hurt(D(8), this.x, this.y - 3), 1.2); }
      if (this.t >= 0.16 && this.state === 'lunge') this.setState('rest');
      break;
    case 'rest': if (this.t > 0.4) { this.setState('chase'); this.cd = rand(0.8, 1.5); this.strafe *= -1; } break;
  }
};

// ---- Glimmer Spider
HOOKS.glimspider = {
  init(e) { e.cd = rand(0.8, 1.6); },
  scale(e) { return e.state === 'wind' ? [1.15, 0.85] : null; },
};
E.glimspider = function (dt) {
  const p = P(), { dx, d, nx, ny } = this.toPlayer();
  if (runMove(this, dt)) return;
  this.cd -= dt; this.face = dx >= 0 ? 1 : -1;
  switch (this.state) {
    case 'chase': { // circle around at mid range
      const want = 70, radial = d > want + 15 ? 1 : d < want - 15 ? -0.8 : 0;
      this.walk(nx * radial - ny * this.strafe, ny * radial + nx * this.strafe, SP(62), dt);
      if (Math.random() < dt * 0.4) this.strafe *= -1;
      if (d < 150 && tryMove(this, 'weave')) break;
      if (this.cd <= 0 && d < 150) {
        if (d < 120 && Math.random() < 0.6) { this.setState('wind'); this.from = { x: this.x, y: this.y }; this.leapTo = { x: p.x, y: p.y }; }
        else { this.setState('charge'); this.aimA = Math.atan2(ny, nx); }
      }
      break;
    }
    case 'wind': // crouches, then leaps onto where you were
      this.warn = { land: [this.leapTo.x, this.leapTo.y], r: 18, k: this.t / 0.55 };
      if (this.t >= 0.55) { this.setState('hop'); this.from = { x: this.x, y: this.y }; sfx.skid(); }
      break;
    case 'hop': {
      const k = Math.min(1, this.t / 0.35);
      this.x = this.from.x + (this.leapTo.x - this.from.x) * k; this.y = this.from.y + (this.leapTo.y - this.from.y) * k; this.z = Math.sin(k * Math.PI) * 26;
      this.warn = { land: [this.leapTo.x, this.leapTo.y], r: 18, k: 1 };
      if (k >= 1) { this.z = 0; hitCircle(this.x, this.y, 18, 13, this); dust(this.x, this.y, 8, '#9a82c0'); spark(this.x, this.y, 2, '#e8ccff', 6, 90); this.setState('rest'); }
      break;
    }
    case 'charge': // spits a fan of web
      this.aimA += clamp(angDiff(this.aimA, Math.atan2(ny, nx)), -2 * dt, 2 * dt);
      this.warn = { shots: 3, a: this.aimA, spread: 0.26, len: 120, k: this.t / 0.5 };
      if (this.t >= 0.5) { for (let i = -1; i <= 1; i++) shoot(this.x, this.y, 6, this.aimA + i * 0.26, 170, 3, D(9), '#e8ccff', 'web'); sfx.bow?.(false); this.setState('rest'); }
      break;
    case 'rest': if (this.t > 0.6) { this.setState('chase'); this.cd = rand(1.4, 2.4); } break;
  }
};

// ---- Hollow Delver
HOOKS.delver = {
  init(e) { e.cd2 = rand(1.5, 3); e.dyn = []; },
  fx(e, dt) { updateDyn(e, dt); },
  ground(ctx, e) { drawDynGround(ctx, e); },
  over(ctx, e) {
    drawDynOver(ctx, e);
    if (e.state === 'slash' && !fxSwipe(ctx, e.x, e.y - 8, Math.atan2(e.dir.y, e.dir.x), 1.1, 32, 0.66, e.t / 0.14, 8, { dark: '#5a4a3a', mid: '#d8b070', light: '#fff4d8' }, e.face)) { const a = Math.atan2(e.dir.y, e.dir.x); ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = Math.max(0, 1 - e.t / 0.14); ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(e.x, e.y - 8, 28, 18, 0, a - 1.1, a + 1.1); ctx.stroke(); ctx.globalAlpha = 1; }
  },
};
E.delver = function (dt) {
  const p = P(), { dx, d, nx, ny } = this.toPlayer();
  this.cd -= dt; this.cd2 -= dt;
  switch (this.state) {
    case 'chase':
      this.face = dx >= 0 ? 1 : -1;
      if (d > 26) this.walk(nx, ny, SP(46), dt);
      if (d < 36 && this.cd <= 0) { this.setState('wind'); this.dir = { x: nx, y: ny }; }
      else if (d > 70 && d < 170 && this.cd2 <= 0) { this.setState('aim'); }
      break;
    case 'wind': // raises the pickaxe (still turning), then swings
      if (this.t < 0.3) this.dir = { x: nx, y: ny };
      this.warn = { arc: 1.0, R: 32, k: this.t / 0.5 };
      if (this.t >= 0.5) {
        this.setState('slash'); sfx.swing?.(true);
        const a = Math.atan2(this.dir.y, this.dir.x);
        hitAll(k => inArc(k, this.x, this.y, a, 1.1, 36), k => this.reactToGuard(k.hurt(D(14), this.x, this.y - 4), 1));
      }
      break;
    case 'slash': if (this.t > 0.14) this.setState('rest'); break;
    case 'aim': // lights a stick of dynamite...
      if (this.t > 0.2 && Math.random() < 0.5) G.particles.push({ x: this.x + this.face * 6, y: this.y, z: this.h + 2, vx: rand(-10, 10), vy: 0, vz: 30, grav: 60, life: 0.25, max: 0.25, color: '#ffd34a', size: 1 });
      if (this.t >= 0.45) { throwDyn(this, p.x + rand(-6, 6), p.y + rand(-5, 5), 0.9, 24, 16); this.cd2 = rand(3, 4.5); this.setState('rest'); }
      break;
    case 'rest': if (this.t > 0.6) { this.setState('chase'); this.cd = rand(0.7, 1.3); } break;
  }
};

// ---- Glintmoth
HOOKS.glintmoth = {
  init(e) { e.z = 12; e.state = 'flutter'; e.sig = rand(0.8, 2); },
  ground(ctx, e) { if (e.z > 2) { ctx.globalAlpha = 0.25; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(e.x, e.y, 6, 3, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; } },
  sprite(e) { return Math.floor(G.t * 9 + e.seed) % 2 ? 'glintmothB' : 'glintmoth'; },
};
E.glintmoth = function (dt) {
  const { dx, d, nx, ny } = this.toPlayer();
  this.cd -= dt; this.face = dx >= 0 ? 1 : -1;
  this.z = 12 + Math.sin(G.t * 4 + this.seed) * 3;
  const flit = () => { const want = 70, radial = d > want + 20 ? 1 : d < want - 20 ? -1 : 0, wob = Math.sin(G.t * 2.3 + this.seed * 5); this.walk(nx * radial - ny * this.strafe * (0.8 + 0.4 * wob), ny * radial + nx * this.strafe * (0.8 + 0.4 * wob), SP(58), dt); };
  if (this.state === 'rest') this.setState('flutter');
  if (runMove(this, dt, flit)) return;
  flit(); if (d < 150 && tryMove(this, 'dust')) return;
  if (Math.random() < dt * 0.5) this.strafe *= -1;
  if (Math.random() < dt * 3) G.particles.push({ x: this.x + rand(-4, 4), y: this.y, z: this.z + rand(0, 6), vx: 0, vy: 0, vz: -10, grav: 0, life: 0.5, max: 0.5, color: Math.random() < 0.5 ? '#ffd6ec' : '#ffffff', size: 1 });
};

// ---- Living Geode
HOOKS.geode = {
  init(e) { e.state = 'shut'; e.cd = rand(1, 2); },
  sprite(e) { return e.state === 'shut' || e.state === 'roll' ? 'geode' : 'geodeOpen'; },
  hurt(e, dmg, dx, dy, kb, big) {
    if (e.state !== 'shut' && e.state !== 'roll') return null;
    if (big && e.brokeT > G.t) return null;
    if (big) { e.brokeT = G.t + 4; e.setState('rest'); addText(e.x, e.y - e.h - 14, 'CRACKED OPEN', '#ffe066'); return null; }
    spark(e.x, e.y, 6, '#8a83a0', 3, 60);
    if ((e.shutTxt || 0) < G.t) { e.shutTxt = G.t + 0.6; addText(e.x, e.y - e.h - 12, 'SHUT', '#8a83a0'); }
    return Math.max(1, Math.round(dmg * 0.25));
  },
  scale(e) { if (e.state !== 'roll') return null; const k = e.t < 0.8 ? 0.06 * Math.sin(e.t * 40) : 0.14 * Math.sin(e.t * 22); return [1 + k, 1 - k]; },
  rot(e) { return e.state === 'roll' && e.t > 0.8 ? (e.t - 0.8) * 14 : 0; },
  over(ctx, e) { if (e.state !== 'shut' && e.state !== 'roll') { ctx.globalAlpha = 0.2 + 0.1 * Math.sin(G.t * 8); ctx.fillStyle = '#b77bff'; ctx.beginPath(); ctx.arc(e.x, e.y - 8, 12, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; } },
};
E.geode = function (dt) {
  const p = P(), { dx, d, nx, ny } = this.toPlayer();
  if (runMove(this, dt)) return;
  this.cd -= dt;
  switch (this.state) {
    case 'shut':
      if (d > 70) this.walk(nx, ny, SP(22), dt);
      this.face = dx >= 0 ? 1 : -1;
      if (d < 190) tryMove(this, 'roll');
      break;
    case 'rest': if (this.t > 1.9) this.setState('shut'); break; // open: hit it now
  }
};

// ---- Prism Wisp
HOOKS.wisp = {
  init(e) { e.z = 8; e.state = 'drift'; e.sig = rand(1, 2.4); },
};
E.wisp = function (dt) {
  const p = P(), { dx, d, nx, ny } = this.toPlayer();
  this.cd -= dt; this.face = dx >= 0 ? 1 : -1;
  this.z = 8 + Math.sin(G.t * 3 + this.seed) * 2;
  if (runMove(this, dt)) return;
  switch (this.state) {
    case 'drift': {
      const radial = d > 170 ? 1 : d < 100 ? -1 : 0;
      this.walk(nx * radial - ny * this.strafe * 0.7, ny * radial + nx * this.strafe * 0.7, SP(50), dt);
      if (Math.random() < dt * 0.4) this.strafe *= -1;
      if (d < 220 && this.sig <= 0 && !(Math.random() < 0.6 && tryMove(this, 'tether'))) tryMove(this, 'mirror');
      break;
    }
    case 'rest':
      if (this.t > 0.5) { // blinks somewhere else nearby
        for (let i = 0; i < 10; i++) { const a = rand(0, TAU), r = rand(40, 80), x = this.x + Math.cos(a) * r, y = this.y + Math.sin(a) * r; if (inArena(x, y)) { spark(this.x, this.y, 8, '#c4f5ff', 8, 80); this.x = x; this.y = y; spark(x, y, 8, '#ffffff', 8, 80); break; } }
        this.setState('drift');
      }
      break;
  }
};

// ---- Crystal Sentinel
HOOKS.sentinel = {
  init(e) { e.sig = rand(1, 2); e.cd2 = 0; },
  scale(e) { return e.state === 'star' ? (k => [1 - 0.06 * k, 1 + 0.12 * k])(e.t < 0.85 ? e.t / 0.85 : e.t < 1.6 ? (e.t - 0.85) / 0.75 : e.t < 2.3 ? (e.t - 1.6) / 0.7 : 0) : e.state === 'swing' ? [1.08, 0.92] : null; },
};
E.sentinel = function (dt) {
  const p = P(), { dx, d, nx, ny } = this.toPlayer();
  if (runMove(this, dt)) return;
  this.cd -= dt; this.cd2 -= dt;
  switch (this.state) {
    case 'chase':
      this.face = dx >= 0 ? 1 : -1;
      if (d > 30) this.walk(nx, ny, SP(28), dt);
      if (d < 40 && this.cd2 <= 0) { this.setState('swing'); }
      else if (d < 150) tryMove(this, 'star');
      break;
    case 'swing': // stomp: a ring around it
      this.warn = { land: [this.x, this.y], r: 36, k: this.t / 0.6 };
      if (this.t >= 0.6) { hitCircle(this.x, this.y, 36, 16, this); ring(this.x, this.y, '#7fe8ff', 3, 40, 0.3); dust(this.x, this.y, 14, '#5e5680'); shake(2.5); sfx.boom(); this.cd2 = rand(3, 4.5); this.setState('rest'); }
      break;
    case 'rest': if (this.t > 0.9) { this.setState('chase'); this.cd = rand(2, 3); } break;
  }
};

// ---- Geomancer
HOOKS.geomancer = {
  init(e) { e.spikes = []; e.cd = rand(1.5, 2.5); e.blinkCd = 0; },
  fx(e, dt) { updateSpikes(e, dt); },
  ground(ctx, e) { drawSpikesGround(ctx, e); if (e.state === 'cast') warnEllipse(ctx, e.x, e.y, 14, 8, Math.min(1, e.t / 0.9), true); },
  over(ctx, e) {
    drawSpikesOver(ctx, e);
    if (e.state === 'cast' && !fxLoop(ctx, 'orb', '#c08aff', e.x + e.face * 6, e.y - e.h - 3, { s: 0.3 + 0.4 * Math.min(1, e.t / 0.9), rot: -Math.PI / 2, fps: 18 })) { const k = Math.min(1, e.t / 0.9); ctx.globalAlpha = 0.4 * k; ctx.fillStyle = '#e8ccff'; ctx.beginPath(); ctx.arc(e.x + e.face * 6, e.y - e.h - 3, 4 + 3 * k, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    if (e.link && e.link.t > 0) { const t = G.enemies.find(o => o.nid === e.link.to); if (t && !fxBeam(ctx, e.x, e.y - 12, t.x, t.y - t.h / 2, 1.5, '#7fe8ff', e.link.t / 0.4)) { ctx.globalAlpha = e.link.t / 0.4; ctx.strokeStyle = '#7fe8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(e.x, e.y - 12); ctx.lineTo(t.x, t.y - t.h / 2); ctx.stroke(); ctx.globalAlpha = 1; } }
  },
};
E.geomancer = function (dt) {
  const p = P(), { dx, d, nx, ny } = this.toPlayer();
  if (runMove(this, dt)) return;
  this.cd -= dt; this.blinkCd -= dt; if (this.link) this.link.t -= dt;
  this.face = dx >= 0 ? 1 : -1;
  switch (this.state) {
    case 'chase': {
      const radial = d > 150 ? 1 : d < 95 ? -1 : 0;
      this.walk(nx * radial - ny * this.strafe * 0.6, ny * radial + nx * this.strafe * 0.6, SP(44), dt);
      if (d < 55 && this.blinkCd <= 0) { // too close: blinks away
        for (let i = 0; i < 12; i++) { const a = rand(0, TAU), x = p.x + Math.cos(a) * 120, y = p.y + Math.sin(a) * 120; if (inArena(x, y)) { spark(this.x, this.y, 8, '#e8ccff', 10, 90); this.x = x; this.y = y; spark(x, y, 8, '#ffffff', 10, 90); break; } }
        this.blinkCd = 4;
      }
      if (d < 170 && tryMove(this, 'orbit')) break;
      if (this.cd <= 0) this.setState('cast');
      break;
    }
    case 'cast':
      if (this.t >= 0.9) {
        const ally = G.enemies.filter(o => !o.dead && !o.prop && !o.boss && o !== this && o.kind !== 'geomancer' && !(o.crys > 0) && dist(o.x, o.y, this.x, this.y) < 170).sort((a, b) => b.maxHp - a.maxHp)[0];
        if (ally) { // crystal armor
          ally.crys = Math.round(ally.maxHp * 0.6); ally.crysMax = ally.crys;
          this.link = { to: ally.nid, t: 0.4 }; ring(ally.x, ally.y, '#7fe8ff', 3, 22, 0.3); addText(ally.x, ally.y - ally.h - 14, 'CRYSTAL ARMOR', '#7fe8ff'); sfx.chime?.();
        } else for (const k of knights()) { // spikes under you
          addSpike(this, k.x, k.y, 0, 0.7, 12, 15, 'pink');
          addSpike(this, k.x + rand(-26, 26), k.y + rand(-18, 18), 0.15, 0.7, 11, 15, 'pink');
        }
        this.setState('rest');
      }
      break;
    case 'rest': if (this.t > 0.5) { this.setState('chase'); this.cd = rand(3, 4.5); } break;
  }
};

// ---- Prism Knight
HOOKS.prismknight = {
  init(e) { e.guardA = 0; e.cd2 = rand(1.5, 3); e.combo = 0; },
  hurt(e, dmg, dx, dy, kb, big) {
    const guarding = e.state === 'chase' || e.state === 'wind';
    if (!guarding || !(dx || dy) || Math.abs(angDiff(e.guardA, Math.atan2(-dy, -dx))) > 1.1) return null;
    if (big && e.brokeT > G.t) return null;
    if (big) { e.brokeT = G.t + 4; e.setState('rest'); addText(e.x, e.y - e.h - 16, 'GUARD BROKEN', '#ffe066'); return null; }
    e.flash = 0.05; spark(e.x + Math.cos(e.guardA) * 9, e.y + Math.sin(e.guardA) * 5, 10, '#e8ccff', 6, 90); sfx.block();
    if ((e.blockTxt || 0) < G.t) { e.blockTxt = G.t + 0.5; addText(e.x, e.y - e.h - 8, 'BLOCKED', '#c4bfd6'); }
    return false;
  },
  // arrows that hit the mirror shield glance off
  reflect(e, b) {
    if (b.power || !(e.state === 'chase' || e.state === 'wind')) return false;
    if (Math.abs(angDiff(e.guardA, Math.atan2(-b.vy, -b.vx))) > 1.1) return false;
    b.dead = true; spark(b.x, b.y, 8, '#ffffff', 6, 100); spark(b.x, b.y, 8, '#e8ccff', 4, 80); sfx.block();
    if ((e.blockTxt || 0) < G.t) { e.blockTxt = G.t + 0.5; addText(e.x, e.y - e.h - 8, 'DEFLECTED', '#e8ccff'); }
    return true;
  },
  over(ctx, e) {
    if (e.state === 'slash' && !fxSwipe(ctx, e.x, e.y - 9, Math.atan2(e.dir.y, e.dir.x), 1.2, 35, 0.64, e.t / 0.12, 9, { dark: '#5a2c9a', mid: '#c08aff', light: '#ffffff' }, e.face)) { const a = Math.atan2(e.dir.y, e.dir.x); ctx.strokeStyle = '#e8ccff'; ctx.globalAlpha = Math.max(0, 1 - e.t / 0.12); ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(e.x, e.y - 9, 32, 20, 0, a - 1.2, a + 1.2); ctx.stroke(); ctx.globalAlpha = 1; }
  },
};
E.prismknight = function (dt) {
  const p = P(), { dx, d, nx, ny } = this.toPlayer();
  if (runMove(this, dt)) return;
  this.cd -= dt; this.cd2 -= dt;
  switch (this.state) {
    case 'chase':
      this.face = dx >= 0 ? 1 : -1;
      this.guardA += clamp(angDiff(this.guardA, Math.atan2(ny, nx)), -4 * dt, 4 * dt);
      if (d > 28) this.walk(nx, ny, SP(36), dt);
      if (d < 40 && this.cd <= 0) { this.setState('wind'); this.dir = { x: nx, y: ny }; this.combo = 0; }
      else if (d > 55 && d < 190) tryMove(this, 'throw');
      break;
    case 'wind': {
      const wt = this.combo ? 0.32 : 0.55;
      if (this.t < wt * 0.6) this.dir = { x: nx, y: ny };
      this.warn = { arc: 1.2, R: 36, k: this.t / wt };
      if (this.t >= wt) {
        this.setState('slash'); sfx.swing?.(true);
        const a = Math.atan2(this.dir.y, this.dir.x); this.ivx += this.dir.x * 90; this.ivy += this.dir.y * 90;
        hitAll(k => inArc(k, this.x, this.y, a, 1.2, 40), k => this.reactToGuard(k.hurt(D(16), this.x, this.y - 4), 1));
      }
      break;
    }
    case 'slash': if (this.t > 0.14) { if (this.combo === 0) { this.combo = 1; this.setState('wind'); } else this.setState('rest'); } break;
    case 'rest': if (this.t > 0.8) { this.setState('chase'); this.cd = rand(1, 1.8); } break;
  }
};

// The signature attacks (hollows_moves.js): their drawing, and calling them off when something stops them
for (const k of ['glimspider', 'glintmoth', 'geode', 'wisp', 'sentinel', 'geomancer', 'prismknight']) {
  const h = HOOKS[k], { init, fx, ground, over } = h;
  h.init = e => { init?.(e); e.far = true; }; // (far: drawn even when it's a way off screen)
  h.fx = (e, dt) => { tickMove(e, dt); fx?.(e, dt); };
  h.ground = (ctx, e) => { ground?.(ctx, e); moveGround(ctx, e); };
  h.over = (ctx, e) => { over?.(ctx, e); moveOver(ctx, e); };
}

// ---- Egg sac: hatches into two shardlings after a while
HOOKS.eggsac = {
  init(e) { e.state = 'idle'; e.noLoot = true; },
  scale(e) { const k = Math.min(1, e.t / 4); return [1 + Math.sin(G.t * (6 + k * 14)) * 0.05 * (1 + k), 1 - Math.sin(G.t * (6 + k * 14)) * 0.05 * (1 + k)]; },
};
E.eggsac = function () {
  if (this.t > 4.2) { // hatch
    for (let i = 0; i < 2; i++) { const s = new Enemy('shardling', this.x + (i ? 5 : -5), this.y); s.noLoot = true; s.ivx = (i ? 1 : -1) * 90; G.enemies.push(s); }
    spark(this.x, this.y, 5, '#d9c4f2', 14, 110); this.dead = true;
  }
};

// ---- Prism (the Prism Heart's shield crystals): fires a beam at the closest knight now and then
HOOKS.prism = {
  init(e) { e.state = 'idle'; e.noLoot = true; e.cd = rand(1.5, 3); e.beamSet = []; e.superArmor = true; },
  ground(ctx, e) { if (e.state === 'aim') drawAimLine(ctx, e.x, e.y, e.aimA, e.beamLen || 200, Math.min(1, e.t / 0.8)); },
  over(ctx, e) {
    if (e.state === 'beam') drawBeam(ctx, e.x, e.y - 10, e.aimA, e.beamLen, 1 - e.t / 0.25, '#e8ccff', 4);
    const h = G.enemies.find(o => o.kind === 'prismheart' && !o.dead); // a thread of light to the heart it shields
    if (h && FA.on) { ctx.globalAlpha = 0.45; pixLine(ctx, e.x, e.y - 14, h.x, h.y - h.z - 20, '#a86ae8'); ctx.globalAlpha = 1; for (let i = 0; i < 3; i++) { const q = (G.t * 0.7 + i / 3 + e.seed) % 1; itemAt(ctx, 'moonorb', e.x + (h.x - e.x) * q, e.y - 14 + (h.y - h.z - 6 - e.y) * q, { dye: '#c08aff', dyeA: 0.5 }); } }
    else if (h) { ctx.globalAlpha = 0.25 + 0.15 * Math.sin(G.t * 6 + e.seed); ctx.strokeStyle = '#e8ccff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(e.x, e.y - 14); ctx.lineTo(h.x, h.y - h.z - 20); ctx.stroke(); ctx.globalAlpha = 1; }
  },
};
E.prism = function (dt) {
  const { nx, ny, d } = this.toPlayer();
  this.cd -= dt;
  if (this.state === 'idle' && this.cd <= 0 && d < 260) { this.setState('aim'); this.aimA = Math.atan2(ny, nx); }
  else if (this.state === 'aim') { if (this.t < 0.55) this.aimA = Math.atan2(ny, nx); this.beamLen = rayLen(this.x, this.y, this.aimA, 260); if (this.t >= 0.8) { this.setState('beam'); this.beamSet = new Set(); } }
  else if (this.state === 'beam') { beamHit(this.x, this.y, this.aimA, this.beamLen, 14, this.beamSet); if (this.t >= 0.25) { this.setState('idle'); this.cd = rand(2.8, 4); } }
};

// ================================================================= bosses
const bossCommon = { intro: 1.1 };
function bossPick(e, opts) { return pickW(Object.fromEntries(Object.entries(opts).filter(([, w]) => w > 0))); }

// ---- THE CRYSTAL MATRIARCH
HOOKS.matriarch = {
  init(e) { e.state = 'intro'; e.phase = 1; e.spikes = []; e.cd = 1; },
  fx(e, dt) { updateSpikes(e, dt); },
  sprite(e) { return e.phase === 2 ? 'matriarchR' : 'matriarch'; },
  ground(ctx, e) {
    drawSpikesGround(ctx, e);
    if ((e.state === 'crouch' || e.state === 'hop') && e.leapTo) warnEllipse(ctx, e.leapTo.x, e.leapTo.y, 42, 26, e.state === 'hop' ? 1 : Math.min(1, e.t / 0.75));
    if (e.state === 'charge') for (let i = 0; i < 7; i++) drawAimLine(ctx, e.x, e.y, e.aimA + (i - 3) * 0.2, 150 * Math.min(1, e.t / 0.7), Math.min(1, e.t / 0.7));
    if (e.z > 2) { ctx.globalAlpha = 0.3; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(e.x, e.y, 20, 8, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
  },
  over(ctx, e) { drawSpikesOver(ctx, e); },
  scale(e) { return e.state === 'crouch' ? [1.12, 0.86] : e.state === 'land' && e.t < 0.12 ? [1.2, 0.8] : null; },
};
E.matriarch = function (dt) {
  if (this.dead || this.hp <= 0) return; // (a killing blow: no phase changes on the way down)
  const p = P(), { dx, d, nx, ny } = this.toPlayer(), rage = this.phase === 2 ? 0.8 : 1;
  this.cd -= dt;
  if (this.phase === 1 && this.hp < this.maxHp * 0.5) { this.phase = 2; banner('THE MATRIARCH RAGES', 'red'); sfx.roar(); shake(4); }
  switch (this.state) {
    case 'intro': if (this.t > bossCommon.intro) this.setState('chase'); break;
    case 'chase':
      this.face = dx >= 0 ? 1 : -1;
      if (d > 40) this.walk(nx, ny, SP(this.phase === 2 ? 58 : 44), dt);
      if (this.cd <= 0) {
        const eggs = G.enemies.filter(o => o.kind === 'eggsac' && !o.dead).length;
        const pick = bossPick(this, { leap: 3, spray: 2, eggs: eggs < 3 ? 1.5 : 0, legs: this.phase === 2 ? 2 : 0 });
        if (pick === 'leap') { this.setState('crouch'); this.leapTo = { x: p.x, y: p.y }; }
        if (pick === 'spray') { this.setState('charge'); this.aimA = Math.atan2(ny, nx); this.volleys = this.phase === 2 ? 2 : 1; }
        if (pick === 'eggs') this.setState('summon');
        if (pick === 'legs') { this.setState('cast'); this.legN = 0; }
      }
      break;
    case 'crouch': if (this.t >= 0.75 * rage) { this.setState('hop'); this.from = { x: this.x, y: this.y }; sfx.skid(); } break;
    case 'hop': {
      const k = Math.min(1, this.t / 0.45);
      this.x = this.from.x + (this.leapTo.x - this.from.x) * k; this.y = this.from.y + (this.leapTo.y - this.from.y) * k; this.z = Math.sin(k * Math.PI) * 40;
      if (k >= 1) {
        this.z = 0; hitCircle(this.x, this.y, 42, 22, this); shake(5); hitstop(0.06); sfx.boom(); dust(this.x, this.y, 20, '#9a82c0');
        const n = this.phase === 2 ? 12 : 8; for (let i = 0; i < n; i++) shoot(this.x, this.y, 8, i * TAU / n + rand(-0.1, 0.1), 150, 3, D(10), '#e8ccff', 'crystal');
        this.setState('land');
      }
      break;
    }
    case 'land': if (this.t > 0.7 * rage) { this.setState('chase'); this.cd = rand(0.8, 1.4) * rage; } break;
    case 'charge': // web spray
      if (this.t < 0.45) this.aimA = Math.atan2(ny, nx);
      if (this.t >= 0.7 * rage) {
        for (let i = -3; i <= 3; i++) shoot(this.x, this.y, 10, this.aimA + i * 0.2, 180, 3, D(11), '#e8ccff', 'web');
        sfx.bow?.(false); this.volleys--;
        if (this.volleys > 0) { this.setState('charge'); this.t = 0.35; } else { this.setState('rest'); }
      }
      break;
    case 'summon': // lays egg sacs around herself
      if (this.t >= 0.8) {
        const n = this.phase === 2 ? 3 : 2;
        for (let i = 0; i < n; i++) { const a = rand(0, TAU), x = this.x + Math.cos(a) * 40, y = this.y + Math.sin(a) * 26; if (inArena(x, y)) { const s = new Enemy('eggsac', x, y); G.enemies.push(s); spark(x, y, 4, '#e8ccff', 8, 80); } }
        this.setState('rest');
      }
      break;
    case 'cast': // crystal legs stab up out of the floor under you, one after another
      if (this.t > this.legN * 0.22 && this.legN < 6) { for (const k of knights()) addSpike(this, k.x + rand(-6, 6), k.y + rand(-4, 4), 0, 0.55, 13, 18, 'pink'); this.legN++; }
      if (this.t > 1.8) this.setState('rest');
      break;
    case 'rest': if (this.t > 0.6 * rage) { this.setState('chase'); this.cd = rand(0.9, 1.5) * rage; } break;
  }
};

// ---- THE GEMCUTTER
HOOKS.gemcutter = {
  init(e) { e.state = 'intro'; e.phase = 1; e.spikes = []; e.dyn = []; e.cd = 1; e.pickA = 0.9; e.swingA = 0; },
  fx(e, dt) { updateSpikes(e, dt); updateDyn(e, dt); },
  sprite(e) { return e.phase === 2 ? 'gemcutterR' : 'gemcutter'; },
  ground(ctx, e) {
    drawSpikesGround(ctx, e); drawDynGround(ctx, e);
    const rage = e.phase === 2 ? 0.75 : 1;
    if (e.state === 'wind') warnCone(ctx, e.x, e.y, e.swingA, 0.9, 56, e.t / (0.8 * rage), ARC);
    if (e.state === 'rushwind') warnLane(ctx, e.x, e.y, Math.atan2(e.dir.y, e.dir.x), 260 * 0.5 + e.r, laneW(e, e.dir), e.t / (0.7 * rage));
  },
  over(ctx, e) {
    drawSpikesOver(ctx, e); drawDynOver(ctx, e);
    if (artFrame(e)) return; // (the painted Gemcutter carries his own pick and lamp)
    // the pickaxe, in his right hand: raised during the wind-up, then brought down
    const rage = e.phase === 2 ? 0.75 : 1;
    let a = 0.9; // resting, over the shoulder
    if (e.state === 'wind') a = 0.9 - 2.6 * Math.min(1, e.t / (0.8 * rage));
    else if (e.state === 'slam') a = -1.7 + 3.4 * Math.min(1, e.t / 0.1);
    else if (e.state === 'raise') a = -1.7 - Math.sin(e.t * 20) * 0.1;
    const f = e.face, hx = Math.round(e.x + f * 12), hy = Math.round(e.y - 16);
    ctx.save(); ctx.translate(hx, hy); ctx.scale(f, 1);
    drawTurned(ctx, bake('pickhammer', 34, 40, 17, 34, ctx => {
    ctx.fillStyle = OUT; ctx.fillRect(-2, -28, 5, 32);
    ctx.fillStyle = '#8a5a34'; ctx.fillRect(-1, -27, 3, 30); ctx.fillStyle = '#b07a48'; ctx.fillRect(-1, -27, 1, 30);
    ctx.fillStyle = OUT; ctx.fillRect(-14, -33, 28, 7); ctx.fillRect(-16, -31, 3, 6); ctx.fillRect(13, -31, 3, 6);
    ctx.fillStyle = '#9aa2b8'; ctx.fillRect(-13, -32, 26, 5); ctx.fillStyle = '#e4e8f2'; ctx.fillRect(-13, -32, 26, 1);
    ctx.fillStyle = '#7fe8ff'; ctx.fillRect(-1, -31, 3, 3); // a crystal set in the head
    ctx.fillStyle = '#9aa2b8'; ctx.fillRect(-15, -30, 2, 4); ctx.fillRect(13, -30, 2, 4);
    }), 17, 34, a);
    ctx.restore();
    // the lantern on his helmet
    ctx.globalAlpha = 0.25 + 0.1 * Math.sin(G.t * 7); ctx.fillStyle = e.phase === 2 ? '#ff6a4a' : '#fff3a0'; ctx.beginPath(); ctx.arc(e.x, e.y - e.h - 2, 10, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  },
  scale(e) { return e.state === 'slam' && e.t < 0.12 ? [1.1, 0.9] : null; },
};
E.gemcutter = function (dt) {
  if (this.dead || this.hp <= 0) return; // (a killing blow: no phase changes on the way down)
  const p = P(), { dx, d, nx, ny } = this.toPlayer(), rage = this.phase === 2 ? 0.75 : 1;
  this.cd -= dt;
  if (this.phase === 1 && this.hp < this.maxHp * 0.5) { this.phase = 2; banner('THE GEMCUTTER IS FURIOUS', 'red'); sfx.roar(); shake(4); }
  switch (this.state) {
    case 'intro': if (this.t > bossCommon.intro) this.setState('chase'); break;
    case 'chase':
      this.face = dx >= 0 ? 1 : -1;
      if (d > 34) this.walk(nx, ny, SP(this.phase === 2 ? 46 : 36), dt);
      if (this.cd <= 0) {
        const pick = bossPick(this, { slam: d < 90 ? 3 : 1.2, dyn: 2, cave: 1.5, rush: d > 90 ? 2 : 0.5 });
        if (pick === 'slam') { this.setState('wind'); this.swingA = Math.atan2(ny, nx); }
        if (pick === 'dyn') this.setState('charge');
        if (pick === 'cave') { this.setState('raise'); this.rocksN = 0; }
        if (pick === 'rush') { this.setState('rushwind'); this.dir = { x: nx, y: ny }; }
      }
      break;
    case 'wind': // raises the pickaxe (still turning a little)
      if (this.t < 0.5 * rage) this.swingA += clamp(angDiff(this.swingA, Math.atan2(ny, nx)), -1.5 * dt, 1.5 * dt);
      this.face = Math.cos(this.swingA) >= 0 ? 1 : -1;
      if (this.t >= 0.8 * rage) {
        this.setState('slam'); shake(5); hitstop(0.07); sfx.boom(); dust(this.x + Math.cos(this.swingA) * 30, this.y + Math.sin(this.swingA) * 20, 16, '#5e5680');
        hitAll(k => inArc(k, this.x, this.y, this.swingA, 0.9, 60), k => this.reactToGuard(k.hurt(D(24), this.x, this.y - 6), 0.6));
        const lanes = this.phase === 2 ? [-0.45, 0, 0.45] : [0];
        for (const off of lanes) { const a = this.swingA + off; for (let i = 0; i < 10; i++) if (!addSpike(this, this.x + Math.cos(a) * (40 + i * 18), this.y + Math.sin(a) * (40 + i * 18), 0.1 + i * 0.05, 0.12, 11, 18)) break; }
      }
      break;
    case 'slam': if (this.t > 0.6 * rage) this.setState('rest'); break;
    case 'charge': // lights and throws dynamite at everyone
      if (this.t >= 0.5 * rage) {
        const n = this.phase === 2 ? 5 : 3, ks = knights();
        for (let i = 0; i < n; i++) { const k = ks[i % ks.length]; throwDyn(this, k.x + (i < ks.length ? 0 : rand(-40, 40)), k.y + (i < ks.length ? 0 : rand(-26, 26)), 0.85 + i * 0.08, 26, 18); }
        this.setState('rest');
      }
      break;
    case 'raise': // strikes the cave wall: the ceiling comes down
      if (this.t > 0.2 + this.rocksN * 0.18 && this.rocksN < (this.phase === 2 ? 10 : 7)) {
        const k = knights()[this.rocksN % knights().length]; if (k) addSpike(this, k.x + rand(-30, 30), k.y + rand(-20, 20), 0, 0.8, 13, 18, 'rock');
        if (this.rocksN === 0) { shake(4); sfx.boom(); }
        this.rocksN++;
      }
      if (this.t > 2.2) this.setState('rest');
      break;
    case 'rushwind': if (this.t < 0.4 * rage) this.dir = { x: nx, y: ny }; this.face = this.dir.x >= 0 ? 1 : -1; if (this.t >= 0.7 * rage) { this.setState('rush'); this.hitDone = false; sfx.skid(); } break;
    case 'rush':
      this.x += this.dir.x * 260 * dt; this.y += this.dir.y * 260 * dt;
      if (Math.random() < 0.5) dust(this.x, this.y, 2, '#5e5680');
      hitAll(k => !this.hitDone && touching(this, k), k => { this.hitDone = true; this.reactToGuard(k.hurt(D(22), this.x, this.y - 4), 0.6); });
      if (this.t >= 0.5 || solidAt(this.x + this.dir.x * 18, this.y + this.dir.y * 18)) { if (this.t < 0.5) { shake(4); sfx.boom(); this.stun = 0.8; addText(this.x, this.y - this.h - 10, 'DAZED', '#ffe066'); } this.setState('rest'); }
      break;
    case 'rest': if (this.t > 0.7 * rage) { this.setState('chase'); this.cd = rand(0.7, 1.3) * rage; } break;
  }
};

// ---- THE PRISM HEART (final boss)
const PRISMWAVE = { band: '#e8ccff', rim: ['#2a0f4a', '#a86ae8', '#e8ccff', '#ffffff'], spike: ['#a86ae8', '#e8ccff', '#ffffff'] };
function heartShards(ctx, e, far) { // little crystals orbiting the Prism Heart: the far ones are drawn before it, the near ones after
  const cy = e.y - e.z - 22;
  for (let i = 0; i < 5; i++) {
    const a = G.t * (1.2 + e.phase * 0.3) + i * TAU / 5, ox = Math.cos(a) * 30, oy = Math.sin(a) * 10;
    if ((oy < 0) !== far) continue;
    if (itemAt(ctx, 'shard', e.x + ox, cy + oy + 2, { rot: -Math.PI / 2, dye: i % 2 ? '#5fd3ee' : '#b77bff', dyeA: 0.35 })) continue;
    prism(ctx, e.x + ox, cy + oy + 6, 3, 7, i % 2 ? GEM.aqua : GEM.amethyst);
  }
}
HOOKS.prismheart = {
  init(e) { e.state = 'intro'; e.phase = 1; e.z = 14; e.spikes = []; e.beams = []; e.rings = []; e.cd = 1.2; e.hits = []; e.fly = true; },
  fx(e, dt) {
    updateSpikes(e, dt);
    for (const q of e.rings) { // the shockwave: dash through it
      q.R += 170 * dt;
      hitAll(k => !q.hit.includes(k.kid ?? 0) && Math.abs(Math.hypot((k.x - q.x), (k.y - q.y) * 1.6) - q.R) < 7 && !k.dashing(), k => { q.hit.push(k.kid ?? 0); k.hurt(D(20), q.x, q.y); });
    }
    e.rings = e.rings.filter(q => q.R < 220);
    // the shield stays up while any prism stands
    if (e.shield && !G.enemies.some(o => o.kind === 'prism' && !o.dead)) { e.shield = false; banner('THE HEART IS EXPOSED', 'gold'); ring(e.x, e.y - 20, '#ffffff', 4, 50, 0.4); sfx.clear?.(); }
  },
  sprite(e) { return e.phase === 3 ? 'prismheartR' : 'prismheart'; },
  ground(ctx, e) {
    drawSpikesGround(ctx, e);
    ctx.globalAlpha = 0.3; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(e.x, e.y, 22, 8, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    heartShards(ctx, e, true);
    if (e.state === 'charge') for (const b of e.beams) drawAimLine(ctx, e.x, e.y, b, 250, Math.min(1, e.t / 1.0));
    if (e.state === 'wind') warnEllipse(ctx, e.x, e.y, 46, 28, Math.min(1, e.t / 0.9), true);
    for (const q of e.rings) drawShockwave(ctx, q, 220, PRISMWAVE);
  },
  over(ctx, e) {
    drawSpikesOver(ctx, e);
    const cy = e.y - e.z - 22;
    if (e.state === 'spin') for (const b of e.beams) drawBeam(ctx, e.x, cy, b, 260, 1, e.phase === 3 ? '#ff9ad0' : '#e8ccff', 6);
    if (e.shield && !fxLoop(ctx, 'hex', '#c79cff', e.x, cy, { s: 0.95, a: 0.75 })) { ctx.globalAlpha = 0.25 + 0.1 * Math.sin(G.t * 5); ctx.strokeStyle = '#e8ccff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(e.x, cy, 30, 34, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
    heartShards(ctx, e, false);
  },
};
E.prismheart = function (dt) {
  if (this.dead || this.hp <= 0) return; // (a killing blow: no phase changes on the way down)
  const p = P(), { dx, d, nx, ny } = this.toPlayer(), fast = this.phase === 3 ? 0.75 : 1;
  this.cd -= dt;
  this.z = 14 + Math.sin(G.t * 1.6) * 3;
  if (this.phase === 1 && this.hp < this.maxHp * 2 / 3) { this.phase = 2; this.raisePrisms(); banner('THE HEART RAISES ITS PRISMS', 'red'); }
  if (this.phase === 2 && this.hp < this.maxHp / 3) { this.phase = 3; this.raisePrisms(); banner('THE HEART BLAZES', 'red'); sfx.roar(); shake(5); }
  switch (this.state) {
    case 'intro': if (this.t > bossCommon.intro) this.setState('chase'); break;
    case 'chase':
      this.face = dx >= 0 ? 1 : -1;
      if (d > 90) this.walk(nx, ny, SP(20), dt); else this.walk(-ny * 0.3, nx * 0.3, SP(16), dt);
      if (this.cd <= 0) {
        const pick = bossPick(this, { beams: 3, rain: 2, nova: d < 80 ? 2.5 : 1, shards: 2 });
        if (pick === 'beams') { const n = this.phase + 2, a0 = Math.atan2(ny, nx) + Math.PI / n; this.beams = Array.from({ length: n }, (_, i) => a0 + i * TAU / n); this.spinDir = Math.random() < 0.5 ? -1 : 1; this.setState('charge'); }
        if (pick === 'rain') { this.setState('raise'); this.rainN = 0; }
        if (pick === 'nova') this.setState('wind');
        if (pick === 'shards') { this.setState('aim'); this.burst = 0; }
      }
      break;
    case 'charge': if (this.t >= 1.0 * fast) { this.setState('spin'); this.hits = {}; sfx.zap?.() || sfx.chime?.(); } break;
    case 'spin': { // the beams sweep around the room: stay in the gaps or dash through
      const w = (this.phase === 3 ? 0.85 : 0.65) * this.spinDir;
      this.beams = this.beams.map(b => b + w * dt);
      const cx = this.x, cy = this.y;
      for (const b of this.beams) hitAll(k => (this.hits[k.kid ?? 0] || 0) < G.t && segDist(k.x, k.y, cx, cy, cx + Math.cos(b) * 260, cy + Math.sin(b) * 260) < 7 + k.r * 0.5 && !k.dashing(), k => { this.hits[k.kid ?? 0] = G.t + 0.6; k.hurt(D(20), k.x - Math.cos(b) * 8, k.y - Math.sin(b) * 8); });
      if (this.t >= 3.2) this.setState('rest');
      break;
    }
    case 'raise': // crystals rain from the ceiling
      if (this.t > 0.3 + this.rainN * 0.14 && this.rainN < (this.phase === 3 ? 14 : 10)) {
        const ks = knights(), k = ks[this.rainN % ks.length];
        if (k) addSpike(this, k.x + rand(-36, 36), k.y + rand(-24, 24), 0, 0.75, 12, 18, this.phase === 3 ? 'pink' : 'spike');
        this.rainN++;
      }
      if (this.t > 2.4) this.setState('rest');
      break;
    case 'wind': // gathers light, then a shockwave rolls out
      if (this.t >= 0.9 * fast) { this.rings.push({ x: this.x, y: this.y, R: 12, hit: [] }); if (this.phase === 3) setTimeout(() => this.rings?.push({ x: this.x, y: this.y, R: 12, hit: [] }), 450); shake(4); sfx.boom(); ring(this.x, this.y - 20, '#ffffff', 4, 40, 0.3); this.setState('rest'); }
      break;
    case 'aim': // bursts of crystal shards in every direction
      if (this.t > 0.5 + this.burst * 0.28 && this.burst < 3) {
        const n = 10, off = this.burst * 0.15;
        for (let i = 0; i < n; i++) shoot(this.x, this.y, 16, off + i * TAU / n, 150, 3, D(12), this.phase === 3 ? '#ffd6ec' : '#e8ccff', 'crystal');
        this.burst++; sfx.block();
      }
      if (this.t > 1.5) this.setState('rest');
      break;
    case 'rest': if (this.t > 0.8 * fast) { this.setState('chase'); this.cd = rand(0.8, 1.3) * fast; } break;
  }
};
E.raisePrisms = function () { if (this.dead) return; // four prisms around the room shield the heart until they're broken
  const m = G.zone && !G.zone.hall ? G.zone : null;
  const spots = m ? [[m.px0 + 40, m.py0 + 40], [m.px1 - 40, m.py0 + 40], [m.px0 + 40, m.py1 - 30], [m.px1 - 40, m.py1 - 30]] : [0, 1, 2, 3].map(i => [this.x + Math.cos(i * TAU / 4) * 90, this.y + Math.sin(i * TAU / 4) * 60]);
  for (const [x, y] of spots) { const s = new Enemy('prism', x, y); G.enemies.push(s); spark(x, y, 10, '#e8ccff', 14, 120); ring(x, y, '#e8ccff', 3, 24, 0.3); }
  this.shield = true; shake(3); sfx.roar();
};

// ---------------- props in the Hollows
// Ore crates and crystal nodes instead of the crypt's crates and urns (same props, Hollows look).
HOOKS.crate = { sprite: () => G.level?.theme?.kit?.crate || 'crate' }; // (each dungeon has its own)
HOOKS.urn = { sprite: () => G.level?.theme?.kit?.urn || 'urn' };
// Volatile geode: the Hollows' powder keg. Hit it and it bursts in a shower of crystal: it hurts monsters a lot,
// knights some, and sets off other volatile geodes nearby.
ENEMY_DEFS.gkeg = { hp: 6, r: 6, h: 11, kbRes: 1, blood: '#f07ab8', drops: [['quartz', 0.25]], prop: true };
HOOKS.gkeg = {
  over(ctx, e) { if (Math.sin(G.t * 3 + e.seed * 9) > 0.8) { ctx.fillStyle = '#ffd6ec'; ctx.fillRect(Math.round(e.x) - 1 + Math.round(e.seed * 3), Math.round(e.y) - 7, 1, 1); } },
  die(e) {
    const x = e.x, y = e.y;
    sfx.boom(); sfx.block(); shake(5); hitstop(0.05);
    ring(x, y, '#ff9ad0', 4, 44, 0.35); ring(x, y, '#ffffff', 2, 26, 0.2);
    spark(x, y, 6, '#f07ab8', 18, 170, 0.6); spark(x, y, 6, '#ffd6ec', 12, 140, 0.5); spark(x, y, 6, '#ffffff', 6, 110, 0.3);
    hitAll(k => Math.hypot(k.x - x, (k.y - y) / 0.65) < 40, k => k.hurt(D(15), x, y, { heavy: true }));
    setTimeout(() => { for (const o of G.enemies) if (!o.dead && o !== e && Math.hypot(o.x - x, (o.y - y) / 0.65) < 44 + o.r) o.hurt(o.prop ? 99 : 42, o.x - x, o.y - y, 260, true, 0.4); }, 90);
  },
};
