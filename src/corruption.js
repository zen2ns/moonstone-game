// CORRUPTION: the Moonstone's power has a price.
//
//   Every knight has a corruption bar (100, bigger with the Deep Vessel skill). It fills when you take the stone's power:
//     - picking up a Moonstone Shard        +SHARD_CORR
//     - Moon Surge (X)                      +SURGE_CORR
//     - devouring a moon-touched monster    +DEVOUR_CORR (and it heals you)
//     - a pact at a moon altar              +PACT_COST (blessings.js)
//   Moon springs heal you and cleanse some of it (never all). Light skills (moontree.js) slow it down.
//   When the bar is full, YOUR SHADOW tears out of you: your gear, your weapon, as strong as you, with corrupted moves.
//   The whole party fights it. Beat it and your bar empties. The bar starts empty every run.
//
// Only the host changes corruption (it runs the world); everyone's bar is sent to the other players with their knight.

import { G, dist, rand, randi, clamp, TAU, angDiff, shake, hitstop } from './state.js';
import { Enemy, ENEMY_DEFS } from './enemies.js';
import { Player } from './player.js';
import { spark, ring, addText, banner, pixelText } from './fx.js';
import { sfx } from './sfx.js';
import { OUT, CRYSTALS } from './sprites.js';
import { zoneAt, free } from './world.js';
import { ctxRun, knight, isClient, toHost, hostHandlers } from './net.js';
import { lockRoom, reviveAll } from './room.js';
import { SPECIAL, PROMPT_Y } from './specials.js';
import { treeStats, corrMax } from './moontree.js';
import { weapon } from './weapons.js';
import { RUNES, ELEMENTS } from './skills.js';
import { rarityOf } from './forge.js';

export const SHARD_CORR = 8, SURGE_CORR = 20, DEVOUR_CORR = 12;
export const SURGE_TIME = 7, SURGE_CD = 14;
const MOON_CHANCE = 0.12;   // how often a monster is moon-touched
const SPRING_CLEANSE = 0.4; // a moon spring takes away this much of a full bar (Clear Spring: twice that)
const VIOLET = '#b05fff', VIOLET_L = '#e0b8ff', VIOLET_D = '#3a1a66';
const party = () => (G.knights && G.knights.length ? G.knights : [G.player]);

// ---------------- the bar
export function addCorruption(k, n) {
  if (!k || k.dead || !G.depth || isClient()) return 0; // (the Workshop is safe)
  const max = maxOf(k);
  if (k.corr >= max) return 0; // full: your shadow is already loose
  const add = n * (1 - Math.min(0.8, ctxRun(k, () => treeStats().corrRes || 0)));
  k.corr = Math.min(max, (k.corr || 0) + add);
  k.corrFlash = 0.4;
  return add;
}
const maxOf = k => ctxRun(k, () => corrMax());
export function cleanse(k, frac) { k.corr = Math.max(0, (k.corr || 0) - maxOf(k) * frac); }

// Every frame, for each knight (player.js passive): timers, little violet motes, and the shadow when the bar is full.
function corrTick(k, dt) {
  k.surgeT = Math.max(0, (k.surgeT || 0) - dt);
  k.surgeCd = Math.max(0, (k.surgeCd || 0) - dt);
  k.corrFlash = Math.max(0, (k.corrFlash || 0) - dt);
  if (k.dead) return;
  const f = (k.corr || 0) / maxOf(k);
  if (k === G.me) { // (each browser makes its own knight's motes; they're sent to the others like any effect)
    if (Math.random() < f * f * dt * 14) G.particles.push({ x: k.x + rand(-6, 6), y: k.y, z: rand(2, 18), vx: 0, vy: 0, vz: rand(6, 14), grav: -4, life: 0.9, max: 0.9, color: Math.random() < 0.5 ? VIOLET : VIOLET_D, size: 1 });
    if (k.surgeT > 0 && Math.random() < dt * 40) G.particles.push({ x: k.x + rand(-8, 8), y: k.y + rand(-2, 2), z: rand(0, 22), vx: 0, vy: 0, vz: rand(20, 40), grav: -10, life: 0.5, max: 0.5, color: Math.random() < 0.6 ? VIOLET : VIOLET_L, size: Math.random() < 0.3 ? 2 : 1 });
  }
  if (isClient() || !G.depth || !G.level || G.fadeDir !== 0 || f < 1) return;
  if (!G.enemies.some(e => e.kind === 'shadow' && !e.dead && e.ownerKid === (k.kid ?? 0))) spawnShadow(k);
}

// ---------------- Moon Surge (X): a blast around you, then a few seconds of power. Costs corruption.
export function requestSurge() {
  const k = G.me;
  if (!k || k.dead || k.ready || G.state !== 'play') return;
  if (k.surgeCd > 0) { addText(k.x, k.y - 32, 'SURGE IN ' + Math.ceil(k.surgeCd), '#857d97'); sfx.fizzle(); return; }
  if (isClient()) { toHost(['surge']); k.surgeCd = SURGE_CD; return; } // (the host does it for real and sends it back)
  doSurge(k);
}
export function doSurge(k) {
  if (!k || k.dead || k.surgeCd > 0) return;
  ctxRun(k, () => {
    const st = treeStats(), big = st.surgeBlast ? 2 : 1;
    k.surgeT = SURGE_TIME * (1 + (st.surgeTime || 0)); k.surgeCd = SURGE_CD;
    const R = 56 * big;
    for (const e of G.enemies) {
      if (e.dead || e.prop || e.kind === 'shadow' && e.ownerKid === (k.kid ?? 0) && e.state === 'rise') continue;
      const dx = e.x - k.x, dy = (e.y - k.y) / 0.62, d = Math.hypot(dx, dy);
      if (d > R + e.r) continue;
      e.hurt(Math.round((18 + 8 * G.tier) * (big > 1 ? 1.3 : 1)), dx / (d || 1), dy / (d || 1), 260, true, big > 1 ? 1.2 : 0.3);
    }
    ring(k.x, k.y, VIOLET, 6, R, 0.5); ring(k.x, k.y, VIOLET_L, 2, R * 0.7, 0.35);
    spark(k.x, k.y, 12, VIOLET, 26, 170, 0.7); spark(k.x, k.y, 12, VIOLET_L, 12, 120, 0.5);
    shake(4); hitstop(0.08); sfx.boom(); sfx.chargeFull();
    addText(k.x, k.y - 34, 'MOON SURGE', VIOLET_L, true);
    G.flash = { a: 0.25, max: 0.25, color: VIOLET };
    addCorruption(k, SURGE_CORR);
  });
}

// ---------------- moon-touched monsters: glow violet; when they die they leave remains you can DEVOUR (F)
function onSpawn(e, g) {
  if (!G.depth || G.level?.hub || g.master || e.boss || e.prop || ['pylon', 'slimelet', 'shadow', 'crack'].includes(e.kind)) return;
  if (Math.random() < MOON_CHANCE) e.moon = true;
}
function onMoonDeath(e) {
  const z = zoneAt(e.x, e.y);
  G.level?.things.push({ kind: 'moonremains', x: e.x, y: e.y + 2, t: 0, room: z && !z.hall ? z : null, life: 14, seed: rand(0, TAU) });
}
const REMAINS = {
  range: 22,
  label: t => t.eaten ? null : 'DEVOUR',
  use(t) {
    const k = G.player;
    t.eaten = true; t.t = 0;
    const st = treeStats(), heal = Math.round(k.maxHp * 0.3 * (1 + (st.devour || 0)));
    k.heal(heal);
    addCorruption(k, DEVOUR_CORR);
    spark(t.x, t.y, 4, VIOLET, 14, 90, 0.6); ring(t.x, t.y, VIOLET, 2, 22, 0.3);
    spark(k.x, k.y, 10, '#7dff9a', 8, 80);
    sfx.bubble(); sfx.crystal();
  },
  update(t, dt) { if (!t.eaten && t.t > t.life) t.eaten = true; },
  draw(ctx, t) {
    const x = Math.round(t.x), y = Math.round(t.y);
    const fade = t.eaten ? Math.max(0, 1 - t.t / 0.4) : Math.min(1, (t.life - t.t) / 2);
    if (fade <= 0) return;
    ctx.globalAlpha = fade;
    ctx.fillStyle = VIOLET_D; ctx.beginPath(); ctx.ellipse(x, y, 9, 4, 0, 0, TAU); ctx.fill(); // a pool of moonlight
    ctx.fillStyle = '#6a2ab0'; ctx.beginPath(); ctx.ellipse(x, y, 6, 2.5, 0, 0, TAU); ctx.fill();
    const pulse = Math.floor(G.t * 4 + t.seed) % 2;
    ctx.fillStyle = OUT; ctx.fillRect(x - 3, y - 6, 7, 6); // the glowing heart it left behind
    ctx.fillStyle = pulse ? VIOLET : '#8a3aff'; ctx.fillRect(x - 2, y - 5, 5, 4);
    ctx.fillStyle = VIOLET_L; ctx.fillRect(x - 1, y - 5, 1, 1);
    if (!t.eaten && Math.random() < 0.2) G.particles.push({ x: x + rand(-5, 5), y, z: rand(0, 4), vx: 0, vy: 0, vz: rand(8, 16), grav: -4, life: 0.8, max: 0.8, color: VIOLET, size: 1, _s: 1 });
    ctx.globalAlpha = 1;
    if (!t.eaten && G.interact?.t === t) pixelText(ctx, 'HEALS ' + Math.round(30 * (1 + (treeStats().devour || 0))) + '% HP  +CORRUPTION', x, y - 32, VIOLET_L);
  },
  light: t => t.eaten ? null : [t.x, t.y - 4, 40, 0.7, VIOLET, 0.3],
};

// ---------------- YOUR SHADOW
// The shadow copies whatever its knight is wearing and holding. Its moves:
//   swing    - a 2-hit combo (3 when it's hurt) with your weapon; parry it to stun it
//   volley   - (if you use a bow) a fan of shadow arrows
//   dash     - your dash, as an attack: a red lane, then it cuts through
//   orbs     - a ring of moon orbs (two rings when hurt)
//   rune     - your rune's element, corrupted: a red circle under you, then it bursts
//   eclipse  - sinks into the floor (can't be hit), slides under you, erupts in a ring of orbs. Then it's open.
//   mirror   - (when hurt) two shadow copies appear beside you and all three dash through you at once
ENEMY_DEFS.shadow = { hp: 300, r: 7, h: 18, kbRes: 0.6, blood: '#8a4dff', drops: [] };
function spawnShadow(k) {
  const a = rand(0, TAU);
  let x = k.x + Math.cos(a) * 26, y = k.y + Math.sin(a) * 16;
  if (!free(x, y, 7, false)) { x = k.x; y = k.y; }
  const e = new Enemy('shadow', x, y);
  const r = ctxRun(k, () => { const it = G.items.find(i => i.id === G.equip.main); return { rare: it ? rarityOf(it.type) : 0, bow: weapon().base === 'bow', el: runeEl() }; });
  Object.assign(e, { ownerKid: k.kid ?? 0, ownerName: (k.name || 'YOUR').toUpperCase(), title: ((k.name || 'YOUR').toUpperCase() + "'S SHADOW").replace("YOUR'S", 'YOUR'),
    bow: r.bow, el: r.el, power: 1 + 0.12 * r.rare, phase: 1, superArmor: true, state: 'rise', t: 0, clones: [], face: k.face || 1 });
  e.hp = e.maxHp = Math.round(300 * G.hpMul * (1 + 0.25 * r.rare));
  G.enemies.push(e);
  const z = zoneAt(k.x, k.y);
  if (z && !z.hall && !z.active && !z.locked) { lockRoom(z, true); e.lockRoom = z.id; }
  banner(e.title + ' TEARS FREE', 'red');
  ring(k.x, k.y, VIOLET, 5, 60, 0.6); spark(k.x, k.y, 12, VIOLET, 30, 160, 0.8); spark(k.x, k.y, 12, '#1b1626', 20, 120, 0.8);
  shake(5); hitstop(0.12); sfx.bruteWind(); sfx.boom();
  e.onDeath = () => {
    const o = knight(e.ownerKid) || (e.ownerKid === 0 ? G.me : null);
    if (o) { o.corr = 0; o.corrFlash = 0.6; }
    banner('THE SHADOW FADES', 'gold');
    if (o) addText(o.x, o.y - 34, 'CORRUPTION CLEANSED', VIOLET_L, true);
    spark(e.x, e.y, 10, VIOLET, 30, 170, 0.9); ring(e.x, e.y, VIOLET_L, 4, 50, 0.5);
    if (e.lockRoom != null) { const m = G.level?.rooms[e.lockRoom]; if (m && !m.active) { lockRoom(m, false); reviveAll(m); } }
  };
}
function runeEl() { // the element of the rune you'd cast first (your shadow's corrupted rune)
  for (const s of ['rune1', 'rune2']) { const it = G.items.find(i => i.id === G.equip[s]); if (it && RUNES[it.type.slice(5)]) return RUNES[it.type.slice(5)].el; }
  return 'moon';
}
function hitKnights(test, dmg, sx, sy, opts) { // hurt every knight the test says is hit; returns what happened to each
  const out = [];
  for (const k of party()) if (!k.dead && test(k)) out.push([k, ctxRun(k, () => k.hurt(dmg, sx, sy, opts))]);
  return out;
}
function orbRing(e, n, off = 0, sp = 105) {
  for (let i = 0; i < n; i++) {
    const a = off + i / n * TAU;
    G.projectiles.push({ x: e.x, y: e.y, z: 9, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 3, dmg: Math.round(11 * G.dmgMul * e.power), owner: 'enemy', life: 3, color: VIOLET, kind: 'orb' });
  }
}
const pickW = o => { let r = Math.random() * Object.values(o).reduce((a, b) => a + b, 0); for (const [k, v] of Object.entries(o)) if ((r -= v) < 0) return k; return Object.keys(o)[0]; };

Enemy.prototype.shadow = function (dt) {
  const p = G.player, { dx, d, nx, ny } = this.toPlayer();
  const hurtK = this.phase === 2 ? 1.25 : 1;
  dt *= hurtK;
  this.cd -= dt;
  this.moving = false;
  if (!['rise', 'sink', 'under', 'dive'].includes(this.state)) this.hidden = false; // (only those states hide it)
  if (this.phase === 1 && this.hp < this.maxHp * 0.5) {
    this.phase = 2; banner('THE SHADOW HUNGERS', 'red'); ring(this.x, this.y, VIOLET, 4, 50, 0.5); sfx.bruteWind();
  }
  const dmg = n => Math.round(n * G.dmgMul * this.power);
  switch (this.state) {
    case 'rise': // claws its way out of you
      this.superArmor = true; this.hidden = this.t < 0.3;
      if (Math.random() < 0.6) spark(this.x, this.y, rand(0, 16), Math.random() < 0.5 ? VIOLET : '#1b1626', 1, 50);
      if (this.t > 1.1) { this.hidden = false; this.superArmor = false; this.setState('chase'); this.cd = 0.5; }
      break;
    case 'chase': {
      this.superArmor = false;
      this.face = dx >= 0 ? 1 : -1;
      const want = this.bow ? 110 : 26, push = clamp((d - want) / 30, -1, 1);
      this.walk(nx * push - ny * this.strafe * 0.4, ny * push + nx * this.strafe * 0.4, 72 * G.spdMul, dt);
      this.moving = Math.abs(push) > 0.1;
      if (Math.random() < dt * 0.5) this.strafe *= -1;
      if (this.cd > 0) break;
      const near = d < 58;
      const pick = pickW({
        swing: this.bow ? 0 : near ? 4 : 0, volley: this.bow ? (near ? 1 : 3) : 0,
        dash: near ? 1 : 3, orbs: 1.2, rune: near ? 1 : 2, eclipse: 1.2, mirror: this.phase === 2 ? 1.5 : 0,
      });
      this.dir = { x: nx, y: ny };
      if (pick === 'swing') { this.combo = this.phase === 2 ? 3 : 2; this.hitDone = false; this.setState('swing'); this.superArmor = true; sfx.telegraph(); }
      else if (pick === 'volley') { this.setState('aim'); sfx.telegraph(); }
      else if (pick === 'dash') { this.setState('wind'); sfx.telegraph(); }
      else if (pick === 'orbs') { this.setState('cast'); this.superArmor = true; sfx.telegraph(); }
      else if (pick === 'rune') { this.setState('charge'); this.spot = { x: p.x, y: p.y }; sfx.telegraph(); }
      else if (pick === 'eclipse') { this.setState('sink'); sfx.bubble(); }
      else if (pick === 'mirror') {
        this.setState('mirror'); this.superArmor = true; sfx.bruteWind();
        const base = Math.atan2(this.y - p.y, this.x - p.x);
        const z = G.zone && !G.zone.hall ? G.zone : null, cx = v => z ? clamp(v, z.px0 + 14, z.px1 - 14) : v, cy = v => z ? clamp(v, z.py0 + 16, z.py1 - 8) : v; // (copies stay inside the room)
        this.clones = [base + 2.1, base - 2.1].map(a => ({ x: cx(p.x + Math.cos(a) * 95), y: cy(p.y + Math.sin(a) * 60), dir: { x: 0, y: 0 }, hit: false }));
        for (const c of this.clones) { spark(c.x, c.y, 10, VIOLET, 12, 90); ring(c.x, c.y, VIOLET, 2, 18, 0.3); }
      }
      break;
    }
    case 'swing': { // your weapon, corrupted: a wide violet arc. Parry it and it reels.
      const wind = this.combo === (this.phase === 2 ? 3 : 2) ? 0.5 : 0.34;
      if (this.t < wind * 0.6) { this.dir = { x: nx, y: ny }; this.face = nx >= 0 ? 1 : -1; }
      this.warn = { arc: 1.2, R: 48, k: this.t / wind };
      if (this.t >= wind && !this.hitDone) {
        this.hitDone = true; this.slashT = 0.16; sfx.swing(true);
        this.ivx += this.dir.x * 170; this.ivy += this.dir.y * 170;
        const a = Math.atan2(this.dir.y, this.dir.x);
        const res = hitKnights(k => dist(this.x, this.y, k.x, k.y) < 52 && Math.abs(angDiff(a, Math.atan2(k.y - this.y, k.x - this.x))) < 1.2, dmg(17), this.x, this.y - 10);
        spark(this.x + this.dir.x * 22, this.y + this.dir.y * 14, 10, VIOLET, 8, 100);
        if (res.some(r => r[1] === 'parry')) { this.superArmor = false; this.combo = 0; this.reactToGuard('parry', 1.5); break; }
      }
      if (this.t >= wind + 0.18) { if (--this.combo > 0) { this.setState('swing'); this.hitDone = false; } else { this.superArmor = false; this.setState('rest'); this.restT = 0.7; } }
      break;
    }
    case 'aim': { // bow: a fan of shadow arrows
      if (this.t < 0.45) this.aimA = Math.atan2(p.y - this.y, p.x - this.x);
      this.face = Math.cos(this.aimA) >= 0 ? 1 : -1;
      const n = this.phase === 2 ? 5 : 3;
      this.warn = { shots: n, a: this.aimA, spread: 0.2, len: 160, k: this.t / 0.75 };
      if (this.t >= 0.75) {
        for (let i = 0; i < n; i++) { const a = this.aimA + (i - (n - 1) / 2) * 0.2; G.projectiles.push({ x: this.x, y: this.y, z: 10, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240, r: 3, dmg: dmg(13), owner: 'enemy', life: 2.5, color: VIOLET, kind: 'bonearrow' }); }
        sfx.bow(true); this.setState('rest'); this.restT = 0.6;
      }
      break;
    }
    case 'wind': // your dash, as an attack
      if (this.t < 0.35) { this.dir = { x: nx, y: ny }; this.face = nx >= 0 ? 1 : -1; }
      this.warn = { lane: 150, w: 16, k: this.t / 0.55 };
      if (this.t >= 0.55) { this.setState('dash'); this.hitDone = false; sfx.dash(); sfx.whoosh(); }
      break;
    case 'dash':
      this.superArmor = true;
      this.x += this.dir.x * 520 * dt; this.y += this.dir.y * 520 * dt;
      (this.trail = this.trail || []).push({ x: this.x, y: this.y, life: 0.25 });
      if (!this.hitDone) { const r = hitKnights(k => dist(this.x, this.y, k.x, k.y) < this.r + k.r + 6, dmg(18), this.x - this.dir.x * 8, this.y - 8); if (r.length) this.hitDone = true; }
      if (this.t >= 0.28) { this.superArmor = false; this.setState('rest'); this.restT = 0.55; }
      break;
    case 'cast': // a ring of moon orbs
      if (this.t >= 0.7 && !this.fired) { this.fired = 1; orbRing(this, 12, rand(0, 1)); sfx.runeCast(2); ring(this.x, this.y, VIOLET, 2, 24, 0.3); }
      if (this.phase === 2 && this.t >= 1.05 && this.fired === 1) { this.fired = 2; orbRing(this, 12, rand(0, 1), 85); sfx.runeCast(2); }
      if (this.t >= (this.phase === 2 ? 1.3 : 1.0)) { this.fired = 0; this.superArmor = false; this.setState('rest'); this.restT = 0.5; }
      break;
    case 'charge': { // your rune, corrupted: a red circle where you stood, then it bursts in your rune's color
      const R = 34;
      if (this.t < 0.3) this.spot = { x: p.x, y: p.y };
      this.warn = { land: [this.spot.x, this.spot.y], r: R, k: this.t / 0.9 };
      if (this.t >= 0.9) {
        const el = ELEMENTS[this.el] || ELEMENTS.moon, s = this.spot;
        hitKnights(k => Math.hypot(k.x - s.x, (k.y - s.y) / 0.6) < R + 4, dmg(20), s.x, s.y - 4, { heavy: true, el: this.el });
        ring(s.x, s.y, el.mid, 5, R + 6, 0.5); ring(s.x, s.y, VIOLET, 2, R, 0.35);
        spark(s.x, s.y, 6, el.mid, 22, 150, 0.7); spark(s.x, s.y, 6, VIOLET, 14, 120, 0.6); spark(s.x, s.y, 6, el.light, 8, 90, 0.5);
        shake(3); sfx.boom(); sfx.runeHit(2);
        this.setState('rest'); this.restT = 0.6;
      }
      break;
    }
    case 'sink': // melts into the floor...
      this.superArmor = true; this.hidden = this.t > 0.25;
      if (this.t > 0.45) this.setState('under');
      break;
    case 'under': // ...slides under you (can't be hit)...
      this.hidden = true; this.walk(nx, ny, 150 * G.spdMul, dt); this.moving = true;
      if (this.t > 1.1 || d < 6) { this.setState('dive'); this.spot = { x: this.x, y: this.y }; sfx.telegraph(); }
      break;
    case 'dive': // ...and erupts
      this.hidden = true;
      this.warn = { land: [this.x, this.y], r: 28, k: this.t / 0.6 };
      if (this.t >= 0.6) {
        this.hidden = false;
        hitKnights(k => Math.hypot(k.x - this.x, (k.y - this.y) / 0.6) < 30, dmg(20), this.x, this.y - 4, { heavy: true });
        orbRing(this, this.phase === 2 ? 10 : 8, rand(0, 1), 95);
        ring(this.x, this.y, VIOLET, 5, 34, 0.5); spark(this.x, this.y, 4, '#1b1626', 18, 140, 0.7); spark(this.x, this.y, 8, VIOLET, 18, 150, 0.6);
        shake(3); sfx.slam();
        this.superArmor = false; this.setState('rest'); this.restT = 1.0; // dazed for a moment: your opening
      }
      break;
    case 'mirror': { // two copies beside you, then all three dash through you
      const wind = 0.75;
      if (this.t < 0.5) {
        this.dir = { x: nx, y: ny }; this.face = nx >= 0 ? 1 : -1;
        for (const c of this.clones) { const cx = p.x - c.x, cy = p.y - c.y, cd = Math.hypot(cx, cy) || 1; c.dir = { x: cx / cd, y: cy / cd }; }
      }
      this.warn = { lane: 150, w: 16, k: this.t / wind };
      if (this.t >= wind && !this.go) { this.go = true; this.hitDone = false; for (const c of this.clones) c.hit = false; sfx.whoosh(); }
      if (this.go) {
        const sp = 520 * dt;
        this.x += this.dir.x * sp; this.y += this.dir.y * sp;
        (this.trail = this.trail || []).push({ x: this.x, y: this.y, life: 0.25 });
        if (!this.hitDone && hitKnights(k => dist(this.x, this.y, k.x, k.y) < this.r + k.r + 6, dmg(16), this.x, this.y - 8).length) this.hitDone = true;
        for (const c of this.clones) {
          c.x += c.dir.x * sp; c.y += c.dir.y * sp;
          if (!c.hit && hitKnights(k => dist(c.x, c.y, k.x, k.y) < 14, dmg(14), c.x, c.y - 8).length) c.hit = true;
        }
        if (this.t >= wind + 0.3) {
          for (const c of this.clones) { spark(c.x, c.y, 10, VIOLET, 10, 80); }
          this.clones = []; this.go = false; this.superArmor = false; this.setState('rest'); this.restT = 0.7;
        }
      }
      break;
    }
    case 'rest': this.superArmor = false; this.hidden = false; if (this.t > (this.restT || 0.6)) { this.setState('chase'); this.cd = rand(0.3, 0.8) / hurtK; } break;
    default: this.superArmor = false; this.hidden = false; this.setState('chase');
  }
  if (this.trail) { for (const s of this.trail) s.life -= dt; this.trail = this.trail.filter(s => s.life > 0); }
};

// ---------------- drawing the shadow: your knight, drawn into a little canvas, then dyed dark violet
const OFF = document.createElement('canvas'); OFF.width = 160; OFF.height = 120;
const SIL = document.createElement('canvas'); SIL.width = 160; SIL.height = 120;
const OX = 80, OY = 92; // where the knight's feet go in the little canvas
const puppets = new Map();
function renderPuppet(e, owner, pose) {
  let pp = puppets.get(e.nid);
  if (!pp) { pp = new Player(e.x, e.y); puppets.set(e.nid, pp); }
  if (puppets.size > 8) for (const k of [...puppets.keys()].slice(0, 4)) if (k !== e.nid) puppets.delete(k);
  const aim = Math.atan2(e.dir?.y || 0, e.dir?.x || e.face || 1);
  Object.assign(pp, { x: pose.x, y: pose.y, face: (e.face || 1) >= 0 ? 1 : -1, aim, lookAng: aim, moving: !!e.moving || e.state === 'chase',
    state: pose.dash ? 'dash' : 'idle', action: null, blocking: false, iframes: 0, flash: 0, dead: false, dashT: 0, kid: owner?.kid ?? 0, name: owner?.name,
    walkT: (pp.walkT || 0) + 1 / 60, glaive: null, surgeT: 0 });
  const x = OFF.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, OFF.width, OFF.height); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  x.setTransform(1, 0, 0, 1, OX - Math.round(pose.x), OY - Math.round(pose.y));
  const parts = G.particles.length;
  try { if (owner) ctxRun(owner, () => pp.draw(x)); else pp.draw(x); } catch (err) { /* nothing to draw */ }
  G.particles.length = Math.min(G.particles.length, parts); // (no gear sparkles from the copy)
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
  // dye it: almost black violet, so the shape of your gear still reads
  x.globalCompositeOperation = 'source-atop';
  x.fillStyle = e.flash > 0 ? '#ffffff' : 'rgba(20,8,38,0.84)'; x.fillRect(0, 0, OFF.width, OFF.height);
  x.globalCompositeOperation = 'source-over';
  const s = SIL.getContext('2d'); // a violet copy for the glowing outline
  s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, SIL.width, SIL.height); s.drawImage(OFF, 0, 0);
  s.globalCompositeOperation = 'source-in'; s.fillStyle = e.phase === 2 ? '#ff5ad0' : VIOLET; s.fillRect(0, 0, SIL.width, SIL.height);
}
function blitPuppet(ctx, x, y, alpha = 1) {
  const bx = Math.round(x) - OX, by = Math.round(y) - OY;
  ctx.save();
  ctx.globalAlpha = alpha * (0.6 + 0.3 * Math.sin(G.t * 7));
  for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(SIL, bx + ox, by + oy);
  ctx.globalAlpha = alpha; ctx.drawImage(OFF, bx, by);
  ctx.restore();
}
function drawShadowEnemy(ctx, e) {
  const owner = knight(e.ownerKid) || (e.ownerKid === 0 && !isClient() ? G.me : null);
  const x = Math.round(e.x), y = Math.round(e.y);
  // dash / mirror afterimages
  if (e.trail) for (const s of e.trail) { ctx.globalAlpha = Math.max(0, s.life / 0.25) * 0.35; ctx.fillStyle = VIOLET; ctx.fillRect(Math.round(s.x) - 4, Math.round(s.y) - 18, 8, 16); }
  ctx.globalAlpha = 1;
  if (e.hidden) { // a pool of darkness sliding along the floor, two eyes in it
    const r = e.state === 'dive' ? 12 + Math.sin(G.t * 30) : 10;
    ctx.fillStyle = 'rgba(10,4,20,0.85)'; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.45, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = VIOLET; ctx.globalAlpha = 0.7; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.45, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = '#ff5ad0'; ctx.fillRect(x - 3, y - 1, 2, 1); ctx.fillRect(x + 1, y - 1, 2, 1);
    if (Math.random() < 0.3) G.particles.push({ x: x + rand(-8, 8), y, z: 0, vx: 0, vy: 0, vz: rand(10, 20), grav: -4, life: 0.5, max: 0.5, color: VIOLET, size: 1, _s: 1 });
    return;
  }
  const rise = e.state === 'rise' ? Math.min(1, e.t / 1.0) : 1;
  renderPuppet(e, owner, { x: e.x, y: e.y, dash: e.state === 'dash' || (e.state === 'mirror' && e.go) });
  for (const c of e.clones || []) blitPuppet(ctx, c.x, c.y, 0.5);
  if (rise < 1) { ctx.save(); ctx.beginPath(); ctx.rect(x - 80, y - 90 + Math.round((1 - rise) * 30), 160, 120); ctx.clip(); blitPuppet(ctx, x, y, rise); ctx.restore(); }
  else blitPuppet(ctx, x, y);
  // glowing eyes (you can't see them from behind)
  const back = Math.sin(Math.atan2(e.dir?.y || 0, e.dir?.x || 1)) < -0.45;
  if (!back && rise >= 1) {
    const eyeC = e.phase === 2 ? '#ff5ad0' : '#f1d8ff', ey = y - 19 + (e.moving ? -Math.round(Math.abs(Math.sin(G.t * 11))) : 0);
    ctx.fillStyle = eyeC;
    if (Math.sin(Math.atan2(e.dir?.y || 0, e.dir?.x || 1)) > 0.6) { ctx.fillRect(x - 3, ey, 1, 1); ctx.fillRect(x + 1, ey, 1, 1); }
    else { const f = e.face >= 0 ? 1 : -1; ctx.fillRect(x + f * 2, ey, 1, 1); ctx.fillRect(x + f * 4, ey, 1, 1); }
  }
  if (e.slashT > 0) { // a violet slash arc
    const a = Math.atan2(e.dir.y, e.dir.x);
    ctx.strokeStyle = VIOLET_L; ctx.globalAlpha = Math.max(0, e.slashT / 0.16); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(e.x, e.y - 9, 34, 22, 0, a - 1.2, a + 1.2); ctx.stroke();
    ctx.strokeStyle = VIOLET; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(e.x, e.y - 9, 30, 19, 0, a - 1.1, a + 1.1); ctx.stroke(); ctx.globalAlpha = 1;
  }
  if (Math.random() < 0.35) G.particles.push({ x: e.x + rand(-6, 6), y: e.y, z: rand(0, 20), vx: 0, vy: 0, vz: rand(8, 18), grav: -4, life: 0.7, max: 0.7, color: Math.random() < 0.5 ? VIOLET : '#1b1626', size: 1, _s: 1 });
  if (e.stun > 0.25) for (let i = 0; i < 2; i++) { const a = G.t * 8 + i * Math.PI; ctx.fillStyle = '#ffe066'; ctx.fillRect(Math.round(e.x + Math.cos(a) * 6), Math.round(y - 30 + Math.sin(a) * 2), 1, 1); }
}

// ---------------- HUD: your corruption bar and Moon Surge, bottom-left above your weapons
export function drawCorruptionHUD(ctx) {
  const k = G.me;
  if (!k || G.state === 'title') return;
  const max = corrMax(), f = Math.min(1, (k.corr || 0) / max), full = f >= 1;
  const x0 = 6, y0 = 236, w = 66;
  // a little moon icon, then the bar
  ctx.fillStyle = OUT; ctx.fillRect(x0, y0 - 1, 9, 9);
  ctx.fillStyle = full ? (Math.floor(G.t * 6) % 2 ? '#ff5ad0' : VIOLET) : VIOLET; ctx.fillRect(x0 + 1, y0, 7, 7);
  ctx.fillStyle = OUT; ctx.fillRect(x0 + 4, y0 + 1, 3, 5); ctx.fillRect(x0 + 3, y0 + 2, 1, 3); // crescent cut
  const bx = x0 + 11, by = y0 + 1;
  ctx.fillStyle = OUT; ctx.fillRect(bx - 1, by - 1, w + 2, 7);
  ctx.fillStyle = '#1e1430'; ctx.fillRect(bx, by, w, 5);
  const fw = Math.round(w * f);
  ctx.fillStyle = full ? (Math.floor(G.t * 6) % 2 ? '#ff5ad0' : VIOLET) : k.corrFlash > 0 ? VIOLET_L : VIOLET; ctx.fillRect(bx, by, fw, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(bx, by, fw, 1);
  ctx.fillStyle = VIOLET_D; ctx.fillRect(bx, by + 4, fw, 1);
  pixelText(ctx, full ? 'YOUR SHADOW IS LOOSE' : 'CORRUPTION', bx + w / 2, by - 6, full ? '#ff8ae0' : '#a98ad0');
  // Moon Surge: the X key, dark while it recharges
  const sx = bx + w + 4, ready = !(k.surgeCd > 0);
  ctx.fillStyle = OUT; ctx.fillRect(sx, y0 - 1, 9, 9);
  ctx.fillStyle = k.surgeT > 0 ? VIOLET_L : ready ? '#6a2ab0' : '#2a2040'; ctx.fillRect(sx + 1, y0, 7, 7);
  if (!ready) { ctx.fillStyle = 'rgba(11,9,16,0.7)'; ctx.fillRect(sx + 1, y0, 7, Math.ceil(7 * Math.min(1, k.surgeCd / SURGE_CD))); }
  pixelText(ctx, 'X', sx + 5, y0 + 2, ready ? '#ffffff' : '#857d97');
}
// a small violet bar under each knight's health in the party panel
export function drawPartyCorruption(ctx, k, x, y, w) {
  const f = Math.min(1, (k.corr || 0) / (k === G.me ? corrMax() : 100));
  if (f <= 0) return;
  ctx.fillStyle = f >= 1 ? (Math.floor(G.t * 6) % 2 ? '#ff5ad0' : VIOLET) : VIOLET; ctx.fillRect(x, y, Math.ceil(w * f), 1);
}

// Picking up a shard (enemies.js): it's yours to spend at the Moonstone, and it corrupts you.
function onShard(k, n) {
  const add = addCorruption(k, SHARD_CORR * n);
  sfx.crystal();
  addText(k.x, k.y - 22, '+' + n + ' SHARD', '#7fe8ff');
  if (add > 0) addText(k.x, k.y - 30, '+CORRUPTION', VIOLET);
  ring(k.x, k.y, VIOLET, 1, 16, 0.25);
}

// ---------------- the Moonstone in the Workshop (F opens the skill tree, moontree.js)
const MOONSTONE = {
  draw(ctx, t) {
    const x = Math.round(t.x), y = Math.round(t.y), bob = Math.round(Math.sin(G.t * 1.6) * 2), pulse = 0.5 + 0.5 * Math.sin(G.t * 2.4);
    // a dark stone plinth with violet runes
    ctx.fillStyle = OUT; ctx.fillRect(x - 13, y - 14, 26, 15);
    ctx.fillStyle = '#3a3450'; ctx.fillRect(x - 12, y - 13, 24, 13); ctx.fillStyle = '#5e5872'; ctx.fillRect(x - 12, y - 13, 24, 2);
    ctx.fillStyle = '#2a2438'; ctx.fillRect(x - 12, y - 3, 24, 3);
    ctx.globalAlpha = 0.5 + 0.5 * pulse; ctx.fillStyle = VIOLET;
    for (const dx of [-8, -3, 2, 7]) ctx.fillRect(x + dx, y - 9, 2, 3);
    ctx.globalAlpha = 1;
    // the floating moonstone: a big pale crystal with a violet heart
    const cy = y - 34 + bob;
    ctx.globalAlpha = 0.18 + 0.1 * pulse; ctx.fillStyle = VIOLET; ctx.beginPath(); ctx.arc(x, cy, 17, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.moveTo(x, cy - 15); ctx.lineTo(x + 9, cy - 3); ctx.lineTo(x + 6, cy + 11); ctx.lineTo(x - 6, cy + 11); ctx.lineTo(x - 9, cy - 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c9c2f0'; ctx.beginPath(); ctx.moveTo(x, cy - 13); ctx.lineTo(x + 7, cy - 3); ctx.lineTo(x + 5, cy + 9); ctx.lineTo(x - 5, cy + 9); ctx.lineTo(x - 7, cy - 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f1efff'; ctx.beginPath(); ctx.moveTo(x, cy - 13); ctx.lineTo(x - 7, cy - 3); ctx.lineTo(x - 2, cy - 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8d82d8'; ctx.beginPath(); ctx.moveTo(x + 7, cy - 3); ctx.lineTo(x + 5, cy + 9); ctx.lineTo(x + 1, cy + 9); ctx.lineTo(x + 2, cy - 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = pulse > 0.5 ? VIOLET : '#8a3aff'; ctx.fillRect(x - 2, cy - 1, 4, 5); ctx.fillStyle = VIOLET_L; ctx.fillRect(x - 1, cy, 1, 2); // the violet heart
    for (let i = 0; i < 3; i++) { const a = G.t * 1.3 + i * TAU / 3; ctx.fillStyle = i ? VIOLET_L : '#ffffff'; ctx.fillRect(Math.round(x + Math.cos(a) * 15), Math.round(cy + Math.sin(a) * 5), 1, 1); }
    if (Math.random() < 0.1) G.particles.push({ x: x + rand(-10, 10), y, z: rand(14, 44), vx: 0, vy: 0, vz: 8, grav: 0, life: 0.9, max: 0.9, color: Math.random() < 0.5 ? VIOLET : '#c9c2f0', size: 1, _s: 1 });
  },
  light: t => [t.x, t.y - 34, 90, 0.8, VIOLET, 0.3],
};

// ---------------- setup
export function initCorruption() {
  G.onShard = onShard;
  SPECIAL.moonstone = MOONSTONE;
  PROMPT_Y.moonstone = 58;
  G.addCorruption = addCorruption;
  G.corrTick = corrTick;
  G.onSpawn = onSpawn;
  G.onMoonDeath = onMoonDeath;
  G.drawShadowEnemy = drawShadowEnemy;
  G.cleanse = cleanse;
  hostHandlers.surge = doSurge;
  SPECIAL.moonremains = REMAINS;
  PROMPT_Y.moonremains = 24;
}
