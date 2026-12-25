// ===================== THE GLOAMWOOD: its monsters and bosses =====================
// An old forest that never stopped growing (the third dungeon, for Epic gear and the odd Legendary). Built like hollows.js.
//
//   bramling    little balls of thorns in packs of three: scurry around you, then hop on your head
//   gloomcap    a toadstool that headbutts, and jumps on you in a cloud of spores
//   boughshot   an archer in a cloak of leaves: keeps away, and leaps from tree to tree while it shoots
//   nightowl    circles you, throws feathers, swoops
//   sower       throws seeds. A seed sprouts, and if you leave it alone it grows into a sapling with teeth
//   bushling    looks just like a berry bush, until you come close
//   stagknight  a lance up close, and a charge right across the room (three times)
//   mosshulk    slow and huge: pounds the ground, and rolls logs at you
//   dryad       heals the others, throws petals, and grows thorns under your feet
// The big attacks are in gloam_moves.js.
//
// Bosses: the Elder Stag (charges, antlers, hoofbeats that roll across the floor), the Briar Witch (grown into her own
// tree: sinks into the ground and comes up somewhere else; creepers, hexes, seeds), and the final boss, the Heartwood
// (never moves: it uses the whole room). Their untouchable phases are in bossphases.js.
import { G, clamp, dist, rand, shake, hitstop, TAU, angDiff } from './state.js';
import { spark, addText, ring, dust, banner } from './fx.js';
import { sfx } from './sfx.js';
import { Enemy, ENEMY_DEFS, HOOKS, HEAVY, ATTACKING, hitAll, shoot, warnLane, warnEllipse, warnCone, drawShockwave, pickW } from './enemies.js';
import { oval, inArc, touching, laneW, SQ, ARC } from './hit.js';
import { solidAt, free } from './world.js';
import { tryMove, runMove, tickMove, moveGround, moveOver } from './hollows_moves.js';
import { addSpike, updateSpikes, drawSpikesGround, drawSpikesOver, SPIKE_DRAW } from './hollows.js';
import { FA, fxLoop, fxSwipe, fxAt, itemAt, pixLine, pixRing } from './fx_art.js';
import { bramble } from './gloam_moves.js';
import { thorns } from './gloam_rooms.js';
import { GLOW } from './gloam_look.js';

Object.assign(ENEMY_DEFS, {
  bramling:   { hp: 18, size: 1,   r: 5, h: 8,  kbRes: 0,   blood: '#8ac068', hq: true, drops: [['amber', 0.1], ['wood', 0.2]] },
  gloomcap:   { hp: 58, size: 1.5, r: 6, h: 13, kbRes: 0.2, blood: '#c79cff', hq: true, el: 'venom', drops: [['sporecap', 0.35], ['ess_venom', 0.15], ['leather', 0.25]] },
  boughshot:  { hp: 46, size: 1.5, r: 6, h: 14, kbRes: 0.1, blood: '#8ac068', hq: true, drops: [['string', 0.4], ['wood', 0.35], ['amber', 0.15]] },
  nightowl:   { hp: 42, size: 1.5, r: 6, h: 10, kbRes: 0.1, blood: '#c4c4e0', hq: true, el: 'gale', drops: [['ess_gale', 0.2], ['string', 0.25], ['leather', 0.2]], fly: true },
  sower:      { hp: 60, size: 1.5, r: 6, h: 13, kbRes: 0.2, blood: '#e08a3c', hq: true, drops: [['wood', 0.35], ['amber', 0.25], ['sporecap', 0.2]] },
  seedling:   { hp: 14, size: 1,   r: 5, h: 7,  kbRes: 1,   blood: '#8fe070', drops: [] },
  sapling:    { hp: 52, size: 1.5, r: 6, h: 11, kbRes: 1,   blood: '#f0708c', drops: [] },
  bushling:   { hp: 88, size: 1,   r: 9, h: 18, kbRes: 0.4, blood: '#5fa04a', hq: true, drops: [['wood', 0.5], ['leather', 0.35], ['amber', 0.25]] },
  stagknight: { hp: 135, size: 1.5, r: 8, h: 18, kbRes: 0.65, blood: '#d8c49a', hq: true, drops: [['antler', 0.45], ['metal', 0.6], ['leather', 0.3]] },
  mosshulk:   { hp: 205, size: 2,  r: 10, h: 15, kbRes: 0.85, blood: '#8ac068', hq: true, el: 'stone', drops: [['amber', 0.5], ['stone', 0.7], ['ess_stone', 0.3]] },
  dryad:      { hp: 80, size: 1.5, r: 6, h: 16, kbRes: 0.2, blood: '#ff9ab0', hq: true, el: 'moon', drops: [['ess_moon', 0.3], ['string', 0.4], ['sporecap', 0.3]] },
  heartroot:  { hp: 95, size: 1,   r: 8, h: 26, kbRes: 1,   blood: '#ffd23f', drops: [] },
  // bosses
  elderstag:  { hp: 1120, r: 16, h: 46, kbRes: 1, blood: '#8a7460', drops: [], boss: true, trophy: 'crownantler', title: 'THE ELDER STAG' },
  briarwitch: { hp: 1060, r: 14, h: 52, kbRes: 1, blood: '#f0708c', drops: [], boss: true, trophy: 'rose', title: 'THE BRIAR WITCH' },
  heartwood:  { hp: 1700, r: 20, h: 64, kbRes: 1, blood: '#ffd23f', drops: [], boss: true, final: true, rooted: true, trophy: 'heartseed', title: 'THE HEARTWOOD' },
});
for (const k of ['stagknight', 'mosshulk', 'bushling']) HEAVY.add(k);
for (const s of ['jump', 'thrust', 'bite', 'mend', 'gore', 'gorewind', 'sink', 'rise']) ATTACKING.add(s);
SPIKE_DRAW.thorn = (c, s, k) => thorns(c, s.x, s.y, k);

const P = () => G.player, D = n => Math.round(n * G.dmgMul), SP = n => n * G.spdMul, E = Enemy.prototype;
const knights = () => (G.knights?.length ? G.knights : [G.player]).filter(k => k && !k.dead);
const hitCircle = (x, y, r, dmg, fn) => hitAll(k => oval(k, x, y) < r + 3, k => { const res = k.hurt(D(dmg), x, y - 4); fn?.(res); });
const cone = (e, a, half, R, dmg, stun = 1) => hitAll(k => inArc(k, e.x, e.y, a, half, R + 4), k => e.reactToGuard(k.hurt(D(dmg), e.x, e.y - 4), stun));
const count = k => G.enemies.filter(o => !o.dead && k.includes(o.kind)).length;
const shadow = (c, e, r = 7) => { if (e.z > 2) { c.globalAlpha = 0.28; c.fillStyle = '#000'; c.beginPath(); c.ellipse(e.x, e.y, r, r * 0.45, 0, 0, TAU); c.fill(); c.globalAlpha = 1; } };
// keep a distance of `want`, circling
function orbit(e, want, sp, dt) { const { dx, d, nx, ny } = e.toPlayer(), r = d > want + 18 ? 1 : d < want - 18 ? -0.9 : 0; e.walk(nx * r - ny * e.strafe * 0.8, ny * r + nx * e.strafe * 0.8, SP(sp), dt); e.face = dx >= 0 ? 1 : -1; if (Math.random() < dt * 0.4) e.strafe *= -1; }

// SEEDS: thrown in an arc; where one lands, a seedling sprouts. { x0, y0, x, y, t, fall }
function throwSeed(e, x, y, fall = 0.8) { if (!free(x, y, 6)) return false; (e.seeds ||= []).push({ x0: Math.round(e.x), y0: Math.round(e.y - e.h), x: Math.round(x), y: Math.round(y), t: 0, fall }); return true; }
function updateSeeds(e, dt) { if (!e.seeds?.length) return; for (const s of e.seeds) { s.t += dt; if (s.t >= s.fall) { const o = new Enemy('seedling', s.x, s.y); o.noLoot = true; G.enemies.push(o); spark(s.x, s.y, 3, '#8fe070', 8, 80); sfx.bubble(); } } e.seeds = e.seeds.filter(s => s.t < s.fall); }
function drawSeeds(c, e) { for (const s of e.seeds || []) { const k = Math.min(1, s.t / s.fall), x = Math.round(s.x0 + (s.x - s.x0) * k), y = Math.round(s.y0 + (s.y - s.y0) * k - Math.sin(k * Math.PI) * 44); if (itemAt(c, 'acorn', x, y, { rot: s.t * 8 })) continue; c.fillStyle = '#14101c'; c.fillRect(x - 3, y - 3, 7, 7); c.fillStyle = '#a87a4a'; c.fillRect(x - 2, y - 2, 5, 5); c.fillStyle = '#8fe070'; c.fillRect(x, y - 4, 1, 3); } }
const drawSeedSpots = (c, e) => { for (const s of e.seeds || []) { if (fxLoop(c, 'sigil', '#7ac85a', s.x, s.y, { s: 0.28, sy: 0.6 })) continue; c.globalAlpha = 0.6; c.strokeStyle = '#8fe070'; c.lineWidth = 1; c.beginPath(); c.ellipse(s.x, s.y, 8, 5, 0, 0, TAU); c.stroke(); c.globalAlpha = 1; } };
function sow(e, n, spread) { for (let i = 0; i < n; i++) for (let j = 0; j < 8; j++) { const a = rand(0, TAU), r = rand(24, spread); if (throwSeed(e, e.x + Math.cos(a) * r, e.y + Math.sin(a) * r * 0.8, 0.7 + i * 0.12)) break; } }

// ================================================================= the monsters
// ---- Bramling
HOOKS.bramling = { init(e) { e.cd = rand(0.3, 1.2); }, ground: (c, e) => shadow(c, e, 5), rot: e => e.state === 'jump' ? e.t * 16 * e.face : 0, scale: e => e.state === 'wind' ? [1.2, 0.8] : null };
E.bramling = function (dt) {
  const p = P(), { dx, d, nx, ny } = this.toPlayer(); this.cd -= dt;
  switch (this.state) {
    case 'chase': { const zig = Math.sin(G.t * 7 + this.seed * 3) * 0.9, close = d < 40 ? -0.5 : 1; this.walk(nx * close - ny * zig, ny * close + nx * zig, SP(84), dt); this.face = dx >= 0 ? 1 : -1; if (d < 88 && this.cd <= 0) { this.setState('wind'); this.from = { x: this.x, y: this.y }; this.leapTo = { x: p.x, y: p.y }; } break; }
    case 'wind': this.warn = { land: [this.leapTo.x, this.leapTo.y], r: 13, k: this.t / 0.42 }; if (this.t >= 0.42) { this.setState('jump'); this.from = { x: this.x, y: this.y }; sfx.skid(); } break;
    case 'jump': { const k = Math.min(1, this.t / 0.34); this.x = this.from.x + (this.leapTo.x - this.from.x) * k; this.y = this.from.y + (this.leapTo.y - this.from.y) * k; this.z = Math.sin(k * Math.PI) * 24; if (k >= 1) { this.z = 0; hitCircle(this.x, this.y, 12, 9); dust(this.x, this.y, 4, '#4a3a2c'); this.setState('rest'); } break; }
    case 'rest': this.z = 0; if (this.t > 0.55) { this.setState('chase'); this.cd = rand(1, 2); } break;
  }
};
// ---- Gloomcap
HOOKS.gloomcap = { ground: (c, e) => shadow(c, e), scale: e => e.state === 'sporejump' ? (e.t < 0.5 ? [1 + e.t * 0.35, 1 - e.t * 0.4] : e.t > 1 && e.t < 1.15 ? [1.25, 0.75] : null) : null };
E.gloomcap = function (dt) {
  const p = P(), { dx, d, nx, ny } = this.toPlayer(), waddle = () => this.walk(-nx * 0.5 - ny * this.strafe, -ny * 0.5 + nx * this.strafe, SP(34), dt);
  if (runMove(this, dt, waddle)) return; this.cd -= dt;
  switch (this.state) {
    case 'chase': this.walk(nx, ny, SP(44), dt); this.face = dx >= 0 ? 1 : -1; if (d > 40 && d < 170 && tryMove(this, 'sporejump')) break; if (d < 46 && this.cd <= 0) { this.setState('wind'); this.dir = { x: nx, y: ny }; } break;
    case 'wind': if (this.t < 0.25) this.dir = { x: nx, y: ny }; this.warn = { lane: 42, w: laneW(this, this.dir), k: this.t / 0.5 }; if (this.t >= 0.5) { this.setState('lunge'); this.hitDone = false; sfx.skid(); } break;
    case 'lunge': this.x += this.dir.x * 210 * dt; this.y += this.dir.y * 210 * dt; if (!this.hitDone && touching(this, p)) { this.hitDone = true; this.reactToGuard(p.hurt(D(14), this.x, this.y - 4), 1); } if (this.t >= 0.2 && this.state === 'lunge') this.setState('rest'); break;
    case 'rest': if (this.t > 0.7) { this.setState('chase'); this.cd = rand(0.8, 1.5); } break;
  }
};
// ---- Boughshot
HOOKS.boughshot = { ground(c, e) { shadow(c, e); if (e.state === 'charge') warnLane(c, e.x, e.y, e.aimA || 0, 200, 4, e.t / 0.6); } };
E.boughshot = function (dt) {
  const { d, nx, ny } = this.toPlayer(); if (runMove(this, dt)) return; this.cd -= dt;
  switch (this.state) {
    case 'chase': orbit(this, 118, 56, dt); if (d < 220 && tryMove(this, 'treehop')) break; if (this.cd <= 0 && d < 210) { this.setState('charge'); this.aimA = Math.atan2(ny, nx); } break;
    case 'charge': if (this.t < 0.4) this.aimA = Math.atan2(ny, nx); if (this.t >= 0.6) { shoot(this.x, this.y, 8, this.aimA, 260, 3, D(13), '#c8e0a0', 'thorn'); sfx.bow(0.6); this.setState('rest'); } break;
    case 'rest': this.z = 0; if (this.t > 0.5) { this.setState('chase'); this.cd = rand(1.2, 2.2); } break;
  }
};
// ---- Night Owl
HOOKS.nightowl = { init(e) { e.z = 12; e.sig = rand(1, 2.5); }, ground: (c, e) => e.state !== 'swoop' && shadow(c, e), sprite: e => Math.floor(G.t * (e.state === 'swoop' ? 5 : 8) + (e.seed || 0)) % 2 ? 'nightowlB' : 'nightowl' };
E.nightowl = function (dt) {
  const { d, nx, ny } = this.toPlayer(); if (runMove(this, dt)) return; this.cd -= dt; this.z = 12 + Math.sin(G.t * 4 + this.seed) * 2;
  switch (this.state) {
    case 'chase': orbit(this, 92, 66, dt); if (d < 180 && tryMove(this, 'swoop')) break; if (this.cd <= 0 && d < 160) { this.setState('charge'); this.aimA = Math.atan2(ny, nx); } break;
    case 'charge': if (this.t < 0.35) this.aimA = Math.atan2(ny, nx); this.warn = { shots: 3, a: this.aimA, spread: 0.3, len: 110, k: this.t / 0.55 }; if (this.t >= 0.55) { for (let i = -1; i <= 1; i++) shoot(this.x, this.y, 10, this.aimA + i * 0.3, 185, 3, D(10), '#c4c4e0', 'petal'); sfx.whoosh(); this.setState('rest'); } break;
    case 'rest': if (this.t > 0.5) { this.setState('chase'); this.cd = rand(1.6, 2.6); } break;
  }
};
// ---- Sower, and what it sows
HOOKS.sower = { init(e) { e.seeds = []; e.cd = rand(0.8, 1.6); }, fx: updateSeeds, ground: drawSeedSpots, over: drawSeeds, scale: e => e.state === 'cast' ? [1 - 0.1 * Math.sin(e.t * 12), 1 + 0.1 * Math.sin(e.t * 12)] : null };
E.sower = function (dt) {
  const { d, nx, ny } = this.toPlayer(); this.cd -= dt;
  switch (this.state) {
    case 'chase': orbit(this, 105, 50, dt); if (this.cd <= 0 && d < 220) { if (count(['seedling', 'sapling']) < 5) this.setState('cast'); else { this.setState('charge'); this.aimA = Math.atan2(ny, nx); } } break;
    case 'cast': if (this.t >= 0.6) { sow(this, 2, 80); sfx.shoot(); this.setState('rest'); this.cd = rand(3.4, 4.6); } break;
    case 'charge': if (this.t < 0.35) this.aimA = Math.atan2(ny, nx); this.warn = { shots: 5, a: this.aimA, spread: 0.24, len: 90, k: this.t / 0.6 }; if (this.t >= 0.6) { for (let i = -2; i <= 2; i++) shoot(this.x, this.y, 8, this.aimA + i * 0.24, 150, 3, D(10), '#e08a3c', 'seed'); sfx.shoot(); this.setState('rest'); this.cd = rand(2, 3); } break;
    case 'rest': if (this.t > 0.5) this.setState('chase'); break;
  }
};
HOOKS.seedling = { init(e) { e.state = 'idle'; e.noLoot = true; }, scale(e) { const k = Math.min(1, e.t / 5), w = Math.sin(G.t * (4 + k * 14)) * 0.05 * (1 + k); return [0.8 + k * 0.6 + w, 0.8 + k * 0.6 - w]; } };
E.seedling = function () { if (this.t > 5) { const s = new Enemy('sapling', this.x, this.y); G.enemies.push(s); spark(this.x, this.y, 5, '#8fe070', 14, 110); ring(this.x, this.y, '#8fe070', 3, 20, 0.3); sfx.rumble(); this.dead = true; } };
HOOKS.sapling = { init(e) { e.state = 'idle'; e.noLoot = true; e.cd = rand(0.8, 1.6); }, scale: e => e.state === 'bite' ? [1.15, 0.9] : [1, 1 + Math.sin(G.t * 3 + (e.seed || 0)) * 0.05] };
E.sapling = function (dt) {
  const { dx, d, nx, ny } = this.toPlayer(); this.cd -= dt; this.face = dx >= 0 ? 1 : -1;
  switch (this.state) {
    case 'chase': case 'rest': case 'idle': if (this.cd <= 0 && d < 200) { this.aimA = Math.atan2(ny, nx); this.setState(oval(P(), this.x, this.y) < 38 ? 'wind' : 'charge'); this.warn = null; } break;
    case 'wind': this.warn = { land: [this.x, this.y], r: 34, k: this.t / 0.6 }; if (this.t >= 0.6) { this.setState('bite'); hitCircle(this.x, this.y, 32, 15); sfx.hit(true); } break;
    case 'bite': if (this.t > 0.2) { this.setState('idle'); this.cd = rand(1, 1.8); } break;
    case 'charge': if (this.t < 0.4) this.aimA = Math.atan2(ny, nx); this.warn = { shots: 2, a: this.aimA, spread: 0.18, len: 120, k: this.t / 0.65 }; if (this.t >= 0.65) { for (const o of [-0.09, 0.09]) shoot(this.x, this.y, 10, this.aimA + o, 175, 3, D(11), '#e08a3c', 'seed'); sfx.shoot(); this.setState('idle'); this.cd = rand(2, 3); } break;
  }
};
// ---- Bushling
HOOKS.bushling = {
  init(e) { e.state = 'still'; e.face = 1; }, sprite: e => e.state === 'still' ? 'bushling' : 'bushlingA',
  hurt(e) { if (e.state === 'still') wake(e); return null; }, scale: e => e.state === 'wake' ? [1 + 0.2 * Math.sin(e.t * 30), 1.1] : e.state === 'still' && Math.sin(G.t * 0.7 + (e.nid || 0)) > 0.985 ? [1.05, 0.96] : null, // (now and then, it breathes)
};
function wake(e) { e.setState('wake'); e.sig = rand(1.2, 2.5); spark(e.x, e.y, 10, '#5fa04a', 16, 130); addText(e.x, e.y - e.h - 12, '!', '#ffe066', true); sfx.roar(); }
E.bushling = function (dt) {
  const p = P(), { dx, d, nx, ny } = this.toPlayer(); if (runMove(this, dt)) return; this.cd -= dt;
  switch (this.state) {
    case 'still': this.ivx = this.ivy = 0; if (knights().some(k => dist(k.x, k.y, this.x, this.y) < 36) || (this.t > 3 && !G.enemies.some(o => !o.dead && !o.prop && o !== this && o.state !== 'still') && !G.glyphs.some(g => !g.spawned))) wake(this); break;
    case 'wake': if (this.t > 0.45) this.setState('chase'); break;
    case 'chase': this.walk(nx, ny, SP(62), dt); this.face = dx >= 0 ? 1 : -1; if (d < 80 && tryMove(this, 'whirl')) break; if (d < 50 && this.cd <= 0) { this.setState('wind'); this.dir = { x: nx, y: ny }; } break;
    case 'wind': if (this.t < 0.22) this.dir = { x: nx, y: ny }; this.warn = { lane: 48, w: laneW(this, this.dir), k: this.t / 0.45 }; if (this.t >= 0.45) { this.setState('lunge'); this.hitDone = false; sfx.skid(); } break;
    case 'lunge': this.x += this.dir.x * 250 * dt; this.y += this.dir.y * 250 * dt; if (!this.hitDone && touching(this, p)) { this.hitDone = true; this.reactToGuard(p.hurt(D(18), this.x, this.y - 4), 1); sfx.hit(true); } if (this.t >= 0.2 && this.state === 'lunge') this.setState('rest'); break;
    case 'rest': if (this.t > 0.7) { this.setState('chase'); this.cd = rand(0.8, 1.4); } break;
  }
};
// ---- Stag Knight
HOOKS.stagknight = { over(c, e) { if (e.state === 'thrust') { const a = Math.atan2(e.dir.y, e.dir.x); if (fxAt(c, 'thrust', { dark: '#2a6a50', mid: '#8fe0b0', light: '#f4fff0' }, 1 + e.t / 0.18 * 8, e.x, e.y - 10, { rot: a, s: 1.6 })) return; c.save(); c.globalAlpha = Math.max(0, 1 - e.t / 0.18); c.translate(e.x, e.y - 10); c.rotate(a); c.fillStyle = '#ffffff'; c.fillRect(8, -2, 48, 3); c.fillRect(20, -4, 26, 1); c.fillRect(20, 3, 26, 1); c.restore(); } } };
E.stagknight = function (dt) {
  const { dx, d, nx, ny } = this.toPlayer(); if (runMove(this, dt)) return; this.cd -= dt;
  switch (this.state) {
    case 'chase': if (d > 38) this.walk(nx, ny, SP(48), dt); this.face = dx >= 0 ? 1 : -1; if (d > 60 && d < 240 && tryMove(this, 'joust')) break; if (d < 58 && this.cd <= 0) { this.setState('wind'); this.dir = { x: nx, y: ny }; } break;
    case 'wind': if (this.t < 0.32) this.dir = { x: nx, y: ny }; this.warn = { lane: 50, w: 15, k: this.t / 0.55 }; if (this.t >= 0.55) { this.setState('thrust'); this.ivx += this.dir.x * 80; this.ivy += this.dir.y * 80; sfx.swing(true); const { x, y } = this.dir; hitAll(k => { const u = (k.x - this.x) * x + (k.y - this.y) * y, v = Math.abs((k.y - this.y) * x - (k.x - this.x) * y); return u > -4 && u < 60 && v < 9 + k.r * 0.6; }, k => this.reactToGuard(k.hurt(D(18), this.x, this.y - 4), 1.1)); } break;
    case 'thrust': if (this.t > 0.18) this.setState('rest'); break;
    case 'rest': if (this.t > 0.75) { this.setState('chase'); this.cd = rand(0.9, 1.6); } break;
  }
};
// ---- Moss Hulk
HOOKS.mosshulk = { ground(c, e) { if (e.state === 'wind') warnEllipse(c, e.x, e.y, 46, 30, e.t / 0.85); }, scale: e => (e.state === 'wind' || (e.state === 'logroll' && e.t < 0.85)) ? [0.95, 1.08] : e.state === 'slam' && e.t < 0.12 ? [1.15, 0.85] : null };
E.mosshulk = function (dt) {
  const { dx, d, nx, ny } = this.toPlayer(); if (runMove(this, dt)) return; this.cd -= dt;
  switch (this.state) {
    case 'chase': this.walk(nx, ny, SP(30), dt); this.face = dx >= 0 ? 1 : -1; if (d > 50 && d < 230 && tryMove(this, 'logroll')) break; if (d < 44 && this.cd <= 0) this.setState('wind'); break;
    case 'wind': this.warn = null; if (this.t >= 0.85) { this.setState('slam'); shake(3); hitstop(0.04); sfx.slam(); dust(this.x, this.y, 16, '#4a3a2c'); hitAll(k => Math.hypot(k.x - this.x, (k.y - this.y) / 0.65) < 46 + k.r * 0.5, k => this.reactToGuard(k.hurt(D(22), this.x, this.y - 4, { heavy: true }), 0.8)); } break;
    case 'slam': if (this.t > 0.3) this.setState('rest'); break;
    case 'rest': if (this.t > 0.9) { this.setState('chase'); this.cd = rand(1, 1.8); } break;
  }
};
// ---- Dryad
HOOKS.dryad = {
  init(e) { e.spikes = []; e.cd = rand(1, 2); e.sig = rand(2, 3.5); }, fx: updateSpikes, ground: drawSpikesGround,
  over(c, e) { drawSpikesOver(c, e); if (e.state === 'mend') { if (fxLoop(c, 'rune', '#7ae070', e.x, e.y, { s: 90 / 61 * Math.min(1, e.t / 0.9), sy: 0.64, a: 0.5 })) { fxLoop(c, 'heal', '#7ae070', e.x, e.y + 2, { s: 0.7 }); return; } c.globalAlpha = 0.5 * Math.min(1, e.t * 2); c.strokeStyle = '#8fe070'; c.lineWidth = 1; c.beginPath(); c.ellipse(e.x, e.y, 90 * Math.min(1, e.t / 0.9), 58 * Math.min(1, e.t / 0.9), 0, 0, TAU); c.stroke(); c.globalAlpha = 1; } },
};
E.dryad = function (dt) {
  const { d } = this.toPlayer(), away = () => orbit(this, 125, 46, dt); if (runMove(this, dt, away)) return; this.cd -= dt;
  switch (this.state) {
    case 'chase': {
      away(); if (d < 170 && tryMove(this, 'petals')) break; if (this.cd > 0 || d > 230) break;
      const sick = G.enemies.filter(o => o !== this && !o.dead && !o.prop && !o.boss && o.hp < o.maxHp * 0.7 && dist(o.x, o.y, this.x, this.y) < 90).length; this.setState(sick ? 'mend' : 'cast'); this.n = 0; break;
    }
    case 'cast': if (this.t > 0.3 + this.n * 0.3 && this.n < 4) { for (const k of knights()) if (dist(k.x, k.y, this.x, this.y) < 260) addSpike(this, k.x, k.y, 0, 0.6, 12, 15, 'thorn'); this.n++; } if (this.t > 1.7) { this.setState('rest'); this.cd = rand(2, 3); } break;
    case 'mend': if (this.t > 0.9) { for (const o of G.enemies) if (!o.dead && !o.prop && !o.boss && dist(o.x, o.y, this.x, this.y) < 90 && o.hp < o.maxHp) { const n = Math.round(o.maxHp * 0.18); o.hp = Math.min(o.maxHp, o.hp + n); addText(o.x, o.y - o.h - 8, '+' + n, '#8fe070'); spark(o.x, o.y, 8, '#8fe070', 6, 60); } sfx.heal(); this.setState('rest'); this.cd = rand(4, 5.5); } break;
    case 'rest': if (this.t > 0.5) this.setState('chase'); break;
  }
};
// The signature attacks: their drawing, and calling them off when something stops them
for (const k of ['gloomcap', 'boughshot', 'nightowl', 'bushling', 'stagknight', 'mosshulk', 'dryad']) {
  const h = HOOKS[k], { init, fx, ground, over } = h;
  h.init = e => { init?.(e); e.far = true; }; h.fx = (e, dt) => { tickMove(e, dt); fx?.(e, dt); };
  h.ground = (c, e) => { ground?.(c, e); moveGround(c, e); }; h.over = (c, e) => { over?.(c, e); moveOver(c, e); };
}

// ================================================================= bosses
const pick = o => pickW(Object.fromEntries(Object.entries(o).filter(([, w]) => w > 0)));
const RIPPLE = { band: '#a8e08a', rim: ['#14301c', '#3f7a45', '#8ac068', '#f0ffd0'], spike: ['#66503c', '#8ac068', '#f0ffd0'] };
function rings(e, dt, dmg) { // hoofbeats rolling outward: dash through them
  for (const q of e.rings || []) { q.R += 160 * dt; hitAll(k => !q.hit.includes(k.kid ?? 0) && Math.abs(Math.hypot(k.x - q.x, (k.y - q.y) * 1.6) - q.R) < 7 && !k.dashing(), k => { q.hit.push(k.kid ?? 0); k.hurt(D(dmg), q.x, q.y); }); }
  if (e.rings?.length) e.rings = e.rings.filter(q => q.R < 230);
}
const ripple = e => { e.rings.push({ x: e.x, y: e.y, R: 14, hit: [] }); shake(4); sfx.slam(); dust(e.x, e.y, 16, '#4a3a2c'); };
const wall = (x, y, a, len, r) => { let d = 0; while (d < len && free(x + Math.cos(a) * (d + 6), y + Math.sin(a) * (d + 6), r)) d += 6; return d; };
// thorns racing away from (x, y)
function creep(e, x, y, a, warn, dmg = 16, from = 24) { for (let i = 0; i < 26; i++) if (!addSpike(e, x + Math.cos(a) * (from + i * 14), y + Math.sin(a) * (from + i * 14), i * 0.03, warn, 9, dmg, 'thorn')) break; }
const enrage = (e, text) => { if (e.phase === 1 && e.hp < e.maxHp * 0.5) { e.phase = 2; banner(text, 'red'); sfx.roar(); shake(4); } };

// ---- THE ELDER STAG
HOOKS.elderstag = {
  init(e) { e.state = 'intro'; e.phase = 1; e.spikes = []; e.rings = []; e.cd = 1; }, fx(e, dt) { updateSpikes(e, dt); rings(e, dt, 18); }, sprite: e => e.phase === 2 ? 'elderstagR' : 'elderstag',
  ground(c, e) { drawSpikesGround(c, e); for (const q of e.rings || []) drawShockwave(c, q, 230, RIPPLE); if (e.state === 'gorewind') warnLane(c, e.x, e.y, e.aimA, e.len + 26, laneW(e, { y: Math.sin(e.aimA) }), e.t / e.wt); if (e.state === 'wind') warnCone(c, e.x, e.y, e.aimA, 1.15, 74, e.t / 0.7, ARC); if (e.state === 'crouch') warnEllipse(c, e.x, e.y, 40, 26, e.t / 0.75); },
  over(c, e) { drawSpikesOver(c, e); if (e.state === 'slash' && !fxSwipe(c, e.x, e.y - 12, e.aimA, 1.15, 72, 0.7, e.t / 0.22, 16, { dark: '#2a6a50', mid: '#8fe0b0', light: '#ffffff' }, e.face)) { c.strokeStyle = '#ffffff'; c.globalAlpha = Math.max(0, 1 - e.t / 0.2); c.lineWidth = 3; c.beginPath(); c.ellipse(e.x, e.y - 12, 66, 48, 0, e.aimA - 1.15, e.aimA + 1.15); c.stroke(); c.globalAlpha = 1; } },
  scale: e => e.state === 'crouch' ? [0.96, 1.06] : e.state === 'gorewind' ? [1.04, 0.96] : null, rot: e => (e.state === 'crouch' ? -0.22 * Math.min(1, e.t / 0.5) : 0),
};
E.elderstag = function (dt) {
  if (this.dead || this.hp <= 0) return; const { dx, d, nx, ny } = this.toPlayer(), rage = this.phase === 2 ? 0.8 : 1; this.cd -= dt; enrage(this, 'THE ELDER STAG BELLOWS');
  const aim = n => { this.setState('gorewind'); this.goes = n; this.wt = (n === this.max ? 0.8 : 0.5) * rage; this.aimA = Math.atan2(ny, nx); this.len = wall(this.x, this.y, this.aimA, 340, 11); this.face = nx >= 0 ? 1 : -1; };
  switch (this.state) {
    case 'intro': if (this.t > 1.1) this.setState('chase'); break;
    case 'chase':
      this.face = dx >= 0 ? 1 : -1; if (d > 52) this.walk(nx, ny, SP(this.phase === 2 ? 62 : 50), dt); if (this.cd > 0) break;
      switch (pick({ gore: d > 70 ? 3 : 1, antler: d < 85 ? 3 : 0, stomp: 2, thorn: 1.6 })) {
        case 'gore': this.max = this.phase === 2 ? 4 : 2; aim(this.max); sfx.bruteWind(); break;
        case 'antler': this.setState('wind'); this.warn = null; this.aimA = Math.atan2(ny, nx); break;
        case 'stomp': this.setState('crouch'); this.n = this.phase === 2 ? 3 : 2; break;
        case 'thorn': this.setState('cast'); this.n = 0; sfx.roar(); break;
      } break;
    case 'gorewind': if (this.t < this.wt - 0.25) { this.aimA = Math.atan2(ny, nx); this.len = wall(this.x, this.y, this.aimA, 340, 11); this.face = nx >= 0 ? 1 : -1; } if (this.t >= this.wt) { this.setState('gore'); this.sx = this.x; this.sy = this.y; this.gored = []; sfx.skid(); } break;
    case 'gore': {
      const g = Math.min(this.len, this.t * 330); this.x = this.sx + Math.cos(this.aimA) * g; this.y = this.sy + Math.sin(this.aimA) * g; dust(this.x, this.y, 1, '#4a3a2c');
      hitAll(k => !this.gored.includes(k.kid ?? 0) && touching(this, k), k => { this.gored.push(k.kid ?? 0); this.reactToGuard(k.hurt(D(23), this.x - Math.cos(this.aimA) * 14, this.y - 4 - Math.sin(this.aimA) * 14, { heavy: true }), 0.6); });
      if (g < this.len || this.state !== 'gore') break; shake(4); sfx.boom(); if (this.phase === 2) for (const o of [-0.9, 0, 0.9]) creep(this, this.x, this.y, this.aimA + Math.PI + o, 0.45, 15);
      if (this.goes > 1) aim(this.goes - 1); else { this.setState('rest'); this.stun = 0.9; addText(this.x, this.y - this.h - 10, 'DAZED', '#ffe066'); } break;
    }
    case 'wind': if (this.t < 0.45) this.aimA += clamp(angDiff(this.aimA, Math.atan2(ny, nx)), -2 * dt, 2 * dt); this.face = Math.cos(this.aimA) >= 0 ? 1 : -1; if (this.t >= 0.7) { this.setState('slash'); cone(this, this.aimA, 1.15, 74, 22, 0.6); sfx.swing(true); shake(3); } break;
    case 'slash': if (this.t > 0.25) this.setState('rest'); break;
    case 'crouch': if (this.t >= 0.75) { hitCircle(this.x, this.y, 38, 20); ripple(this); this.n--; if (this.n > 0) { this.setState('crouch'); this.t = 0.2; } else this.setState('rest'); } break;
    case 'cast': if (this.t > 0.35 + this.n * 0.26 && this.n < (this.phase === 2 ? 8 : 5)) { for (const k of knights()) { addSpike(this, k.x, k.y, 0, 0.65, 14, 17, 'thorn'); if (this.phase === 2) addSpike(this, k.x + rand(-34, 34), k.y + rand(-24, 24), 0, 0.65, 14, 17, 'thorn'); } this.n++; } if (this.t > 2.6) this.setState('rest'); break;
    case 'rest': if (this.t > 0.6 * rage) { this.setState('chase'); this.cd = rand(0.8, 1.4) * rage; } break;
  }
};

// ---- THE BRIAR WITCH
const witchOrbs = (c, e, far) => { if (e.state === 'charge') for (let i = 0; i < 3; i++) { const a = G.t * 5 + i * TAU / 3; if ((Math.sin(a) < 0) !== far) continue; if (fxLoop(c, 'orb', '#b77bff', e.x + Math.cos(a) * 20, e.y - 44 + Math.sin(a) * 8, { s: 0.25 + e.t * 0.2, rot: a + 1.57, ph: i * 4 })) continue; c.fillStyle = GLOW.violet.glow; c.beginPath(); c.arc(e.x + Math.cos(a) * 20, e.y - 44 + Math.sin(a) * 8, 3 + e.t * 2, 0, TAU); c.fill(); } }; // orbs circling the witch as they charge: the far ones before the witch, the near ones after
HOOKS.briarwitch = {
  init(e) { e.state = 'intro'; e.phase = 1; e.spikes = []; e.seeds = []; e.cd = 1; e.moves = 0; }, fx(e, dt) { updateSpikes(e, dt); updateSeeds(e, dt); }, sprite: e => e.phase === 2 ? 'briarwitchR' : 'briarwitch',
  ground(c, e) { drawSpikesGround(c, e); drawSeedSpots(c, e); witchOrbs(c, e, true); if (e.state === 'sink' && e.to) warnEllipse(c, e.to[0], e.to[1], 34, 22, Math.min(1, e.t / 0.9), true); if (e.state === 'rise') { c.globalAlpha = 0.5; c.fillStyle = '#0c1210'; c.beginPath(); c.ellipse(e.x, e.y, 22, 9, 0, 0, TAU); c.fill(); c.globalAlpha = 1; } },
  over(c, e) { drawSpikesOver(c, e); drawSeeds(c, e); witchOrbs(c, e, false); },
  scale: e => { const k = e.state === 'sink' ? Math.max(0.02, 1 - Math.max(0, e.t - 0.15) / 0.4) : e.state === 'rise' ? Math.min(1, 0.05 + e.t / 0.3) : 1; return k < 1 ? [0.7 + 0.3 * k, k] : [1, 1 + Math.sin(G.t * 2) * 0.012]; }, hidden: e => e.state === 'sink' && e.t > 0.55,
};
E.briarwitch = function (dt) {
  if (this.dead || this.hp <= 0) return; const { dx, d, nx, ny } = this.toPlayer(), rage = this.phase === 2 ? 0.75 : 1; this.cd -= dt; enrage(this, 'THE WITCH BLOOMS');
  switch (this.state) {
    case 'intro': if (this.t > 1.1) this.setState('chase'); break;
    case 'chase':
      this.face = dx >= 0 ? 1 : -1; if (this.cd > 0) break;
      if (this.moves >= 2 || d > 190) { this.moves = 0; let to = [this.x, this.y]; for (let i = 0; i < 40; i++) { const a = rand(0, TAU), r = rand(0, 70), x = P().x + Math.cos(a) * r, y = P().y + Math.sin(a) * r; if (free(x, y, 14)) { to = [Math.round(x), Math.round(y)]; break; } } this.to = to; this.setState('sink'); sfx.rumble(); break; } // into the ground, and up near you
      this.moves++;
      switch (pick({ creep: 3, nova: 2, hex: 2, sow: count(['seedling', 'sapling']) < 4 ? 1.6 : 0 })) {
        case 'creep': this.setState('raise'); this.n = 0; break; case 'nova': this.setState('aim'); this.n = 0; break; case 'hex': this.setState('charge'); this.warn = null; break; case 'sow': this.setState('summon'); break;
      } break;
    case 'sink': if (this.t > 0.95) { [this.x, this.y] = this.to; this.setState('rise'); hitCircle(this.x, this.y, 30, 21); shake(4); sfx.slam(); dust(this.x, this.y, 20, '#4a3a2c'); if (this.phase === 2) for (let i = 0; i < 6; i++) creep(this, this.x, this.y, i * TAU / 6, 0.5, 15, 34); } break;
    case 'rise': if (this.t > 0.35) { this.setState('chase'); this.cd = 0.35 * rage; } break;
    case 'raise': if (this.t > 0.2 + this.n * 0.5 * rage && this.n < 3) { for (const k of knights()) { const a = Math.atan2(k.y - this.y, k.x - this.x); for (const o of this.phase === 2 ? [-0.32, 0, 0.32] : [0]) creep(this, this.x, this.y, a + o, 0.6, 17); } sfx.rumble(); this.n++; } if (this.t > 2 * rage + 0.3) this.setState('rest'); break; // creepers run at everyone
    case 'aim': if (this.t > 0.6 + this.n * 0.34 && this.n < (this.phase === 2 ? 5 : 3)) { const n = 12; for (let i = 0; i < n; i++) shoot(this.x, this.y, 16, this.n * 0.13 + i * TAU / n, 125, 3, D(12), this.n % 2 ? '#f0708c' : '#c79cff', 'petal'); sfx.whoosh(); this.n++; } if (this.t > (this.phase === 2 ? 2.4 : 1.7)) this.setState('rest'); break;
    case 'charge': if (this.t > 0.7) { const a = Math.atan2(ny, nx); for (let i = 0; i < (this.phase === 2 ? 5 : 3); i++) { const b = shoot(this.x, this.y, 26, a + (i - (this.phase === 2 ? 2 : 1)) * 0.7, 92, 4, D(14), '#c79cff', 'moonorb'); if (b) { b.homing = 1.5; b.life = 4; } } sfx.shoot(); this.setState('rest'); } break; // hexes that follow you
    case 'summon': if (this.t > 0.6) { sow(this, this.phase === 2 ? 4 : 3, 110); sfx.chime(); this.setState('rest'); } break;
    case 'rest': if (this.t > 0.6 * rage) { this.setState('chase'); this.cd = rand(0.4, 0.9) * rage; } break;
  }
};

// ---- Heart-roots (the Heartwood's shield): break all four. They grow thorns under you while they stand.
HOOKS.heartroot = {
  init(e) { e.state = 'idle'; e.noLoot = true; e.cd = rand(1.5, 3.5); e.spikes = []; e.superArmor = true; e.far = true; }, fx: updateSpikes, ground: drawSpikesGround,
  over(c, e) { drawSpikesOver(c, e); const h = G.enemies.find(o => o.kind === 'heartwood' && !o.dead); if (h) { const k = (G.t * 0.8 + (e.seed || 0)) % 1; if (FA.on) { c.globalAlpha = 0.5; pixLine(c, e.x, e.y - 8, h.x, h.y - 6, '#8a5a1a', 3); pixLine(c, e.x, e.y - 8, h.x, h.y - 6, '#ffd23f'); c.globalAlpha = 1; fxLoop(c, 'orb', '#ffd23f', e.x + (h.x - e.x) * k, e.y - 8 + (h.y + 2 - e.y) * k, { s: 0.4, rot: Math.atan2(h.y + 2 - e.y, h.x - e.x) }); return; } c.globalAlpha = 0.3; c.strokeStyle = '#ffd23f'; c.lineWidth = 2; c.beginPath(); c.moveTo(e.x, e.y - 8); c.lineTo(h.x, h.y - 6); c.stroke(); c.globalAlpha = 0.9; c.fillStyle = '#fff6cc'; c.beginPath(); c.arc(e.x + (h.x - e.x) * k, e.y - 8 + (h.y + 2 - e.y) * k, 2, 0, TAU); c.fill(); c.globalAlpha = 1; } },
};
E.heartroot = function (dt) { this.cd -= dt; if (this.cd <= 0) { this.cd = rand(2.6, 3.6); const { d } = this.toPlayer(); if (d < 280) { const p = P(); for (const [x, y] of [[0, 0], [22, 0], [-22, 0], [0, 15], [0, -15]]) addSpike(this, p.x + x, p.y + y, 0, 0.8, 11, 15, 'thorn'); sfx.telegraph(); } } };

// ---- THE HEARTWOOD (final boss)
HOOKS.heartwood = {
  init(e) { e.state = 'intro'; e.phase = 1; e.spikes = []; e.seeds = []; e.arms = []; e.fruit = []; e.cd = 1.4; e.superArmor = true; },
  fx(e, dt) {
    e.ivx = e.ivy = 0; updateSpikes(e, dt); updateSeeds(e, dt);
    if (e.fruit?.length) { for (const f of e.fruit) { f.t += dt; if (f.t >= f.fall) { hitCircle(f.x, f.y, 17, 18); spark(f.x, f.y, 5, '#ffd23f', 12, 130); ring(f.x, f.y, '#ffd23f', 3, 24, 0.25); sfx.hit(true); const n = e.phase === 3 ? 6 : 4, a = rand(0, 1); if (!e.ult) for (let i = 0; i < n; i++) shoot(f.x, f.y, 5, a + i * TAU / n, 105, 3, D(10), '#ffb347', 'seed'); } } e.fruit = e.fruit.filter(f => f.t < f.fall); }
    if (e.shield && !G.enemies.some(o => o.kind === 'heartroot' && !o.dead)) { e.shield = false; banner('ITS HEART IS BARE', 'gold'); ring(e.x, e.y - 20, '#ffffff', 4, 60, 0.4); sfx.clear(); }
  },
  sprite: e => e.phase === 3 ? 'heartwoodR' : 'heartwood', scale: e => { const k = Math.sin(G.t * 1.6) * 0.012; return e.state === 'raise' || e.state === 'charge' ? [0.98, 1.04] : e.state === 'slam' && e.t < 0.15 ? [1.05, 0.94] : [1 - k, 1 + k]; },
  ground(c, e) {
    drawSpikesGround(c, e); drawSeedSpots(c, e); for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + 0.2, l = 34 + (i * 7) % 13; c.strokeStyle = '#14100e'; c.lineWidth = 6; c.beginPath(); c.moveTo(e.x + Math.cos(a) * 12, e.y + Math.sin(a) * 6 - 2); c.lineTo(e.x + Math.cos(a + 0.15) * l, e.y + Math.sin(a + 0.15) * l * 0.55); c.stroke(); c.strokeStyle = '#4d3b2d'; c.lineWidth = 4; c.stroke(); } // its roots
    if (e.state === 'charge') for (const a of e.arms) warnLane(c, e.x, e.y, a, 210, 14, Math.min(1, e.t / 1.1));
    if (e.state === 'raise') for (const a of e.arms) warnLane(c, e.x, e.y, a, 300, 30, Math.min(1, e.t / e.wt));
    if (e.state === 'wind') warnEllipse(c, e.x, e.y, 66, 44, Math.min(1, e.t / 0.85));
    for (const f of e.fruit || []) warnEllipse(c, f.x, f.y, 18, 12, Math.max(0, f.t / f.fall));
  },
  over(c, e) {
    drawSpikesOver(c, e); drawSeeds(c, e); for (const f of e.fruit || []) { const y = f.y - 170 * (1 - f.t / f.fall); if (f.t > 0.25) { if (itemAt(c, 'amber', f.x, y - 6, e.phase === 3 ? { dye: '#ff4a2a', dyeA: 0.4 } : null)) continue; c.fillStyle = '#14100e'; c.beginPath(); c.arc(f.x, y - 5, 7, 0, TAU); c.fill(); c.fillStyle = e.phase === 3 ? '#ff6a3a' : '#ffb03a'; c.beginPath(); c.arc(f.x, y - 5, 6, 0, TAU); c.fill(); c.fillStyle = '#fff0b0'; c.fillRect(Math.round(f.x) - 3, Math.round(y) - 9, 2, 2); } }
    if (e.state === 'spin') for (const a of e.arms) bramble(c, e.x + Math.cos(a) * 14, e.y - 8 + Math.sin(a) * 8, e.x + Math.cos(a) * 205, e.y - 6 + Math.sin(a) * 205, 7);
    if (e.shield && !fxLoop(c, 'hex', '#ffc83a', e.x, e.y - 42, { s: 1.25, a: 0.6 })) { c.globalAlpha = 0.25 + 0.1 * Math.sin(G.t * 5); c.strokeStyle = '#ffd23f'; c.lineWidth = 2; c.beginPath(); c.ellipse(e.x, e.y - 42, 48, 54, 0, 0, TAU); c.stroke(); c.globalAlpha = 1; }
  },
};
E.heartwood = function (dt) {
  if (this.dead || this.hp <= 0) return; const { d, nx, ny } = this.toPlayer(), fast = this.phase === 3 ? 0.75 : this.phase === 2 ? 0.88 : 1; this.cd -= dt; this.face = 1;
  if (this.phase === 1 && this.hp < this.maxHp * 2 / 3) { this.phase = 2; this.growRoots(); banner('ROOTS GUARD ITS HEART', 'red'); }
  if (this.phase === 2 && !this.shield && this.hp < this.maxHp / 3) { this.phase = 3; this.growRoots(); banner('THE HEARTWOOD TURNS', 'red'); sfx.roar(); shake(5); }
  const lanes = n => { const ks = knights(); this.arms = Array.from({ length: n }, (_, i) => { const k = ks[i]; return Math.round((k ? Math.atan2(k.y - this.y, k.x - this.x) : Math.atan2(ny, nx) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.62) * 100) / 100; }); };
  switch (this.state) {
    case 'intro': if (this.t > 1.2) this.setState('chase'); break;
    case 'chase':
      if (this.cd > 0) break;
      switch (pick({ slam: 3, sweep: 2.4, fruit: 2.2, leaves: 1.8, pound: d < 80 ? 3.5 : 0, sow: count(['seedling', 'sapling']) < 3 ? 1.2 : 0 })) {
        case 'slam': this.wt = 0.85 * fast; this.n = this.phase + 1; lanes(this.phase + 2); this.setState('raise'); break;
        case 'sweep': { const n = this.phase === 3 ? 3 : 2, a = Math.atan2(ny, nx) + Math.PI / n; this.arms = Array.from({ length: n }, (_, i) => a + i * TAU / n); this.w = (Math.random() < 0.5 ? -1 : 1) * (0.75 + this.phase * 0.12); this.flip = this.phase > 1; this.hits = {}; this.setState('charge'); this.warn = null; break; }
        case 'fruit': this.setState('cast'); this.n = 0; break; case 'leaves': this.setState('aim'); this.n = 0; break; case 'pound': this.setState('wind'); this.warn = null; break; case 'sow': this.setState('summon'); break;
      } break;
    case 'raise': if (this.t >= this.wt) { this.setState('slam'); shake(4); sfx.slam(); for (const a of this.arms) for (const o of [-8, 8]) for (let i = 0; i < 22; i++) if (!addSpike(this, this.x + Math.cos(a) * (30 + i * 14) - Math.sin(a) * o, this.y + Math.sin(a) * (30 + i * 14) + Math.cos(a) * o, i * 0.015, 0.02, 9, 20, 'thorn') && i > 1) break; } break; // roots tear up the floor, along each lane
    case 'slam': if (this.t > 0.5 * fast) { if (--this.n > 0) { lanes(this.phase + 2); this.wt = 0.7 * fast; this.setState('raise'); } else this.setState('rest'); } break;
    case 'charge': if (this.t >= 1.1) { this.setState('spin'); sfx.whoosh(); } break;
    case 'spin': // its branches sweep the room: walk with them, or dash through
      if (this.flip && this.t > 1.9) { this.flip = false; this.w = -this.w; sfx.whoosh(); } this.arms = this.arms.map(a => a + this.w * dt);
      for (const a of this.arms) hitAll(k => { const x = k.x - this.x, y = k.y - this.y, u = x * Math.cos(a) + y * Math.sin(a); return (this.hits[k.kid ?? 0] || 0) < G.t && u > 8 && u < 208 && Math.abs(y * Math.cos(a) - x * Math.sin(a)) < 6 + k.r * 0.5 && !k.dashing(); }, k => { this.hits[k.kid ?? 0] = G.t + 0.7; k.hurt(D(20), k.x + Math.sin(a) * 10 * Math.sign(this.w), k.y - Math.cos(a) * 10 * Math.sign(this.w)); });
      if (this.t > 3.8) this.setState('rest'); break;
    case 'cast': if (this.t > 0.3 + this.n * 0.2 && this.n < (this.phase === 3 ? 12 : 8)) { const ks = knights(), k = ks[this.n % ks.length], far = this.n % 2 ? 60 : 8, x = k ? k.x + rand(-far, far) : this.x, y = k ? k.y + rand(-far, far) * 0.7 : this.y; if (!solidAt(x, y)) this.fruit.push({ x: Math.round(x), y: Math.round(y), t: 0, fall: 0.95 }); this.n++; } if (this.t > (this.phase === 3 ? 3.4 : 2.6)) this.setState('rest'); break;
    case 'aim': if (this.t > 0.5 + this.n * 0.11 && this.n < (this.phase === 3 ? 26 : 18)) { for (let i = 0; i < 3; i++) shoot(this.x, this.y, 20, this.n * 0.27 + i * TAU / 3, 128, 3, D(12), this.phase === 3 ? '#ff8a3a' : '#8ac068', 'petal'); if (this.n % 3 === 0) sfx.whoosh(); this.n++; } if (this.t > (this.phase === 3 ? 3.8 : 2.9)) this.setState('rest'); break; // a storm of leaves, in a spiral
    case 'wind': if (this.t >= 0.85) { hitAll(k => Math.hypot(k.x - this.x, (k.y - this.y) / 0.66) < 68, k => k.hurt(D(24), this.x, this.y - 4, { heavy: true })); shake(6); hitstop(0.05); sfx.boom(); dust(this.x, this.y, 26, '#4a3a2c'); ring(this.x, this.y, '#ffd23f', 8, 72, 0.3); this.setState('rest'); } break; // too close
    case 'summon': if (this.t > 0.6) { sow(this, this.phase + 2, 150); this.setState('rest'); } break;
    case 'rest': this.arms = this.arms.length ? [] : this.arms; if (this.t > 0.7 * fast) { this.setState('chase'); this.cd = rand(0.5, 1) * fast; } break;
  }
};
E.growRoots = function () {
  if (this.dead) return; const m = G.zone && !G.zone.hall ? G.zone : null, S = m ? [[m.px0 + 62, m.py0 + 58], [m.px1 - 62, m.py0 + 58], [m.px0 + 62, m.py1 - 50], [m.px1 - 62, m.py1 - 50]] : [0, 1, 2, 3].map(i => [this.x + Math.cos(i * TAU / 4 + 0.6) * 100, this.y + Math.sin(i * TAU / 4 + 0.6) * 66]);
  for (let [x, y] of S) { for (let i = 0; i < 12 && !free(x, y, 11); i++) { x += (this.x - x) * 0.1; y += (this.y - y) * 0.06; } G.enemies.push(new Enemy('heartroot', x, y)); spark(x, y, 10, '#ffd23f', 14, 120); ring(x, y, '#ffd23f', 3, 26, 0.3); } this.shield = true; shake(3); sfx.roar();
};
