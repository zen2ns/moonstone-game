// Rune skills. Equip a rune stone in the Right-click slot or the E slot to cast its skill.
// Each rune has an element, a cooldown and a cast() that spawns "spells" (short-lived effects
// with their own update / draw). Enemies can also carry statuses: burn, chill (slow) and frozen.

import { G, ROOM, clamp, dist, rand, shake, hitstop, TAU, angDiff, itemOf, upgradeStats } from './state.js';
import { spark, ring, addText, dust } from './fx.js';
import { FA, fxAt, fxLoop, fxOnce, fxBolt, fxBeam, fxSlash, fxRing, pixRing, itemAt, itemOn, shades } from './fx_art.js';
import { flameAt, burntFloor } from './fire.js';
import { sfx } from './sfx.js';
import { armorStats } from './armor.js';
import { solidAt, free } from './world.js';
import { hitGap, groundGap, stance, halfW } from './hit.js';
import { treeStats } from './moontree.js';

export const ELEMENTS = {
  ember: { name: 'Ember', dark: '#a3301d', mid: '#f07a2a', light: '#ffd98a' },
  frost: { name: 'Frost', dark: '#1d6fa3', mid: '#45c3ee', light: '#c4f5ff' },
  storm: { name: 'Storm', dark: '#a3861d', mid: '#f2d43a', light: '#fffbc2' },
  moon:  { name: 'Moon',  dark: '#4b3f8f', mid: '#a9a2ff', light: '#f1efff' },
  gale:  { name: 'Gale',  dark: '#2f7a73', mid: '#86e3d2', light: '#eafffa' },
  venom: { name: 'Venom', dark: '#2f7a1f', mid: '#86d84a', light: '#e0ffc0' },
  stone: { name: 'Stone', dark: '#5a4632', mid: '#a8865c', light: '#e6d0a6' },
};

// ---------------- helpers
// Rune upgrades (forge) for the spell being cast / updated: damage multiplier, area, and extra element effects.
const PLAIN = { mul: 1, area: 1, extra: null };
let active = PLAIN;
const alive = () => G.enemies.filter(e => !e.dead);
const foes = () => G.enemies.filter(e => !e.dead && !e.prop); // for auto-targeting: don't waste chains on crates
const enemiesIn = (x, y, r) => alive().filter(e => groundGap(e, x, y) < r);

// ---- The Moonstone's element skills (moontree.js): they make what an element already does stronger.
// Statuses don't remember who caused them, so these work for the whole party: the best of every knight's skills.
let PT = {}, ptT = -1;
export const partyTree = () => PT;
function refreshPT() {
  if (G.t - ptT < 0.25 && ptT >= 0) return;
  ptT = G.t;
  const o = {};
  for (const k of (G.knights?.length ? G.knights : [G.player])) {
    if (!k) continue;
    const t = G.ctxRun ? G.ctxRun(k, () => treeStats()) : treeStats();
    for (const [a, v] of Object.entries(t)) o[a] = Math.max(o[a] || 0, v);
  }
  PT = o;
  G.chillSlow = PT.chillUp ? 0.3 : 0.45; // Permafrost: chilled monsters are slower still (enemies.js)
}
let elNow = null, boltNow = false; // the element of the effect hitting right now (a blast, a zap...), and "it's a thunderbolt"
// Extra damage from statuses and marks (used by runes here and by weapon hits in player.js).
export function elemMul(e) {
  let m = 1;
  if (e.chill > 0 && PT.chillDmg) m *= 1 + PT.chillDmg;          // Brittle
  if (e.poison > 0 && PT.poisonDmg) m *= 1 + PT.poisonDmg;       // Virulence
  if (e.moonMarkT > G.t && PT.moonMark) m *= 1 + PT.moonMark;    // Moonmark
  if (e.crackT > G.t && PT.stoneCrack) m *= 1 + PT.stoneCrack;   // Cracked Armor
  if (e.burn > 0 && PT.burnDmg) m *= 1 + PT.burnDmg;             // Scorch
  if (e.shockT > G.t && PT.shockMark) m *= 1 + PT.shockMark;     // Shocked
  return m;
}
// After any hit: Flash Freeze.
export function elemOnHit(e) {
  if (PT.poisonStack && e.poison > 0) e.pStack = Math.min(PT.poisonStack, (e.pStack || 0) + 1); // Festering: every hit on a poisoned monster makes its poison hurt more
  if (PT.freezeChance && e.chill > 0 && !e.dead && !e.boss && !e.prop && !(e.frozen > 0) && !(e.thawT > G.t) && Math.random() < PT.freezeChance) {
    freeze(e, 1.2); addText(e.x, e.y - e.z - e.h - 14, 'FROZEN', '#c4f5ff');
  }
}
export const kbMul = () => 1 + (PT.kbUp || 0); // Gale Force
// A big weapon hit landed (player.js): Ice Lance.
export function elemBigHit(p, e) {
  if (PT.chillShards && e.chill > 0) iceShards(p, PT.chillShards, 5);
}
let moonBank = 0, guardT = 0;
// What an element's hit leaves behind: marks, healing, guard.
function elemAfter(e, el, n) {
  if (el === 'moon') {
    if (PT.moonMark) e.moonMarkT = G.t + 3;
    if (PT.moonHeal && G.player && !G.player.dead) { moonBank += n * PT.moonHeal; if (moonBank >= 1) { const h = Math.floor(moonBank); moonBank -= h; G.player.heal(h); } }
  }
  if (el === 'storm' && PT.shockMark) e.shockT = G.t + 3;
  if (el === 'stone') {
    if (PT.stoneCrack) e.crackT = G.t + 3;
    if (PT.stoneGuard && G.player?.addGuard && G.t > guardT) { guardT = G.t + 0.8; G.player.addGuard(1); }
  }
}
// A monster died: Wildfire, Plague Burst, Thunderstruck (enemies.js calls this).
G.elemDeath = e => {
  if (e.prop || ['crack', 'pylon', 'slimelet'].includes(e.kind)) return;
  const was = active, wasEl = elNow; active = PLAIN;
  if (e.burn > 0 && PT.fireBurst) { blast(e.x, e.y, 30, 8, 'ember', { kb: 180, burn: 2, shake: 0.8, hitstop: 0.02 }); sfx.fire(); }
  if (e.poison > 0 && PT.toxicBurst) {
    hazard(e.x, e.y, 26, 'venom', 3, 2);
    for (const o of enemiesIn(e.x, e.y, 34)) poison(o, 4);
    ring(e.x, e.y, '#86d84a', 2, 30, 0.35);
  }
  if (PT.moonKillHeal && e._el === 'moon' && G.t - (e._elT || 0) < 0.25 && G.player && !G.player.dead) G.player.heal(PT.moonKillHeal); // Silver Blood
  if (PT.boltKill && e._el === 'storm' && !e._bolt && G.t - (e._elT || 0) < 0.25) skyBolt(e.x, e.y, 10);
  active = was; elNow = wasEl;
};
// A monster moving fast from a hit: Wall Slam and Bowling (enemies.js calls this every frame).
G.elemKnock = (e, blocked) => {
  if (e.prop || e.dead || e.boss) return;
  const sp = Math.hypot(e.ivx || 0, e.ivy || 0);
  if (sp < 150) return;
  if (blocked && PT.wallSlam && !(e.slamT > G.t)) {
    e.slamT = G.t + 0.6;
    const n = Math.round((4 + sp * 0.025) * (1 + (PT.slamUp || 0))); // Shatterwall
    e.ivx *= 0.2; e.ivy *= 0.2;
    e.hurt(n, 0, 0, 0, true, PT.slamUp ? 1 : 0.5);
    dust(e.x, e.y, 8, '#8a83a0'); shake(0.8); addText(e.x, e.y - e.z - e.h - 14, 'SLAM', '#eafffa');
  }
  if (PT.windBowl && !(e.bowlT > G.t)) {
    for (const o of alive()) {
      if (o === e || o.prop || o.boss || o.bowlT > G.t || dist(o.x, o.y, e.x, e.y) > e.r + o.r + 2) continue;
      o.bowlT = G.t + 0.5; e.bowlT = G.t + 0.3;
      const dx = o.x - e.x, dy = o.y - e.y, l = Math.hypot(dx, dy) || 1;
      o.hurt(Math.round((3 + sp * 0.015) * (1 + (PT.bowlUp || 0))), dx / l, dy / l, sp * 0.7, true, PT.bowlUp ? 0.9 : 0.4); // (Strike!)
      ring(o.x, o.y, '#86e3d2', 2, 14, 0.2);
    }
  }
};
function strike(e, dmg, ax, ay, kb, big, stun = 0) {
  const d = Math.hypot(ax, ay) || 1, x = active.extra, el = elNow || active.el;
  if (x) kb *= 1 + (x.kb || 0);
  let mul = elemMul(e) * (1 + (x?.stun || 0) * 0.4);
  if (el === 'storm' && PT.stormUp) mul *= 1 + PT.stormUp; // Overcharge
  kb *= kbMul();
  const n = Math.max(1, Math.round(dmg * active.mul * mul));
  if (el) { e._el = el; e._elT = G.t; e._bolt = boltNow; }
  e.hurt(n, ax / d, ay / d, kb, big, stun);
  if (el) elemAfter(e, el, n);
  elemOnHit(e);
  if (active.rune) runeHitFX(e, ax / d, ay / d, big);
  if (active.siphon) siphon(n * active.siphon);
  if (x) { if (x.burn) burn(e, x.burn); if (x.chill) chill(e, x.chill); if (x.poison) poison(e, x.poison); }
}
// ---- Rune impact feel (visual only, no numbers): every rune hit gets a punchy flash, sparks along the
// hit direction, a camera bump. Everything scales with the rune's tier.
function runeHitFX(e, ux, uy, big) {
  const t = active.tier, c = ELEMENTS[active.el], hx = e.x, hy = e.y - e.z - e.h / 2;
  if (big) { shake(0.8 + 0.5 * t); sfx.runeHit(t); }
  G.kickX += ux * (0.6 + 0.4 * t); G.kickY += uy * (0.4 + 0.3 * t);
  const n = big ? 4 + t * 3 : 2 + t;
  for (let i = 0; i < n; i++) {
    const a = Math.atan2(uy, ux) + rand(-0.6, 0.6), s = rand(90, 170) + t * 30;
    G.particles.push({ x: e.x, y: e.y, z: e.z + e.h / 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: rand(10, 50), grav: 260, life: 0.22, max: 0.22, color: i % 3 ? c.mid : '#ffffff', size: i % 4 || t < 2 ? 1 : 2 });
  }
  spell({ x: hx, y: hy, a: Math.atan2(uy, ux), R: (big ? 4 : 3) + t, life: 0.12, ctx: PLAIN,
    update() { return this.t < this.life; },
    draw(ctx) {
      if (FA.on) { fxOnce(ctx, big ? 'crit' : 'hit', c, 0.12 + this.t / this.life * 0.5, this.x, this.y, { s: this.R / 7 }); return; }
      const k = this.t / this.life, ca = Math.cos(this.a), sa = Math.sin(this.a), L = this.R * 2.6 * (0.6 + 0.4 * (1 - k)), W = this.R * 0.45 * (1 - k);
      ctx.fillStyle = c.mid; ctx.globalAlpha = 0.85 * (1 - k); // element streak along the hit
      ctx.beginPath(); ctx.moveTo(this.x + ca * L / 2, this.y + sa * L / 2); ctx.lineTo(this.x - sa * (W + 1.5), this.y + ca * (W + 1.5));
      ctx.lineTo(this.x - ca * L / 2, this.y - sa * L / 2); ctx.lineTo(this.x + sa * (W + 1.5), this.y - ca * (W + 1.5)); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 1 - k; // white-hot core
      ctx.beginPath(); ctx.arc(this.x, this.y, this.R * (1 - k), 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    } });
}
// A quick full-screen tint in the element's color (kept faint).
function screenFlash(color, a) { if (!G.flash || G.flash.a < a) G.flash = { color, a, max: a }; }

// Damage over time: no knockback, no stagger.
function tick(e, n, color) {
  if ((e.dead && e.kind !== 'spar') || e.inv || e.shield) return; // (nor a boss that can't be hurt right now)
  n = Math.max(1, Math.round(n * active.mul)); if (e.boss && G.bossCap) n = G.bossCap(e, n);
  e.hp -= n; e.flash = Math.max(e.flash, 0.05);
  addText(e.x, e.y - e.z - e.h - 6, n, color);
  if (e.hp <= 0) e.die();
}
// Siphon rune upgrade: rune damage slowly heals you.
let siphonBank = 0;
function siphon(v) { siphonBank += v; if (siphonBank >= 1) { const h = Math.floor(siphonBank); siphonBank -= h; G.player.heal(h); } }
const burn = (e, t) => { e.burn = Math.max(e.burn || 0, t * (1 + (PT.burnLong || 0))); }; // Stoke the Flames
const chill = (e, t) => { e.chill = Math.max(e.chill || 0, t * (1 + (PT.chillUp || 0))); }; // Permafrost
const poison = (e, t) => { // Lingering Venom: longer
  e.poison = Math.max(e.poison || 0, t * (1 + (PT.poisonUp || 0)));
};
function freeze(e, t) { // (just thawed: too warm to freeze again for a few seconds, only slowed)
  if (!(e.frozen > 0)) { if (e.thawT > G.t) { chill(e, t + 1.5); return; } e.thawT = G.t + t + 5; }
  if (!(e.frozen > 0)) spell({ layer: 'air', e, update() { return e.frozen > 0 && !e.dead; }, draw: ctx => drawIce(ctx, e), end() { spark(e.x, e.y, e.h / 2, '#c4f5ff', 10, 90); } });
  e.frozen = Math.max(e.frozen || 0, t); e.stun = Math.max(e.stun, t); chill(e, t + 1.5);
}
function particle(x, y, z, color, o = {}) {
  G.particles.push({ x, y, z, vx: o.vx ?? rand(-15, 15), vy: o.vy ?? rand(-8, 8), vz: o.vz ?? rand(10, 40), grav: o.grav ?? 40, life: o.life ?? 0.4, max: o.life ?? 0.4, color, size: o.size ?? 1 });
}
function blast(x, y, r, dmg, el, o = {}) {
  const c = ELEMENTS[el];
  r *= active.area;
  if (el === 'moon' && PT.moonBig) r *= 1 + PT.moonBig;                                   // Full Bloom
  if (el === 'moon' && PT.burstStar && !o.noStar) motes(x, y - 6, 1, 5);                // Shooting Stars
  if (el === 'stone' && PT.quakeEcho && !o.echo) { const r0 = r, d0 = dmg, o0 = o; spell({ update() { if (this.t < 0.35) return; blast(x, y, r0 * 0.75, Math.max(1, Math.round(d0 * PT.quakeEcho)), 'stone', { ...o0, echo: true, shake: 0.8 }); return false; } }); } // Echo Quake
  if (el === 'stone' && PT.quakeUp) { r *= 1 + PT.quakeUp; o = { ...o, stun: (o.stun || 0) + 0.3 }; } // Aftershock
  let hit = 0;
  const wasEl = elNow; elNow = el;
  for (const e of enemiesIn(x, y, r)) {
    strike(e, dmg, e.x - x, e.y - y, o.kb ?? 220, true, o.stun || 0);
    if (o.burn) burn(e, o.burn);
    if (o.chill) chill(e, o.chill);
    hit++;
  }
  elNow = wasEl;
  if (!FA.on || el !== 'ember') ring(x, y, c.mid, 2, r, 0.3); if (!FA.on) ring(x, y, c.light, 2, r * 0.6, 0.22);
  spark(x, y, 6, c.mid, 16, 150, 0.5); spark(x, y, 6, c.light, 8, 100, 0.35);
  const t = active.rune ? active.tier : 0;
  eruption(x, y, r, el, Math.max(1, t));
  shake((o.shake ?? 1.5) * (t ? 1 + 0.35 * t : 1));
  if (hit) hitstop(o.hitstop ?? 0.05);
  if (t) { // rune blast: a fast white shockwave, a bright core, flying debris and a scorch mark left on the floor
    if (!FA.on) ring(x, y, '#ffffff', r * 0.3, r * 1.15, 0.16);
    dust(x, y, 4 + t * 3, c.dark);
    for (let i = 0; i < 4 + t * 3; i++) { const a = rand(0, TAU), s = rand(60, 140); G.particles.push({ x, y, z: 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: rand(60, 120), grav: 380, life: 0.5, max: 0.5, color: i % 2 ? c.dark : c.mid, size: 2 }); }
    if (t >= 2) screenFlash(c.light, 0.04 * t);
    spell({ layer: 'ground', x, y, r, life: 1.2 + t * 0.4, ctx: PLAIN,
      update() { return this.t < this.life; },
      draw(ctx) {
        const k = this.t / this.life;
        if (FA.on && el === 'ember') { burntFloor(ctx, this.x, this.y, this.r * 0.75, 0.8 * (1 - k), c, this.x); return; }
        if (FA.on) { fxLoop(ctx, 'scorch', { dark: '#0d0a14', mid: '#1d1624', light: this.t < 0.5 ? c.mid : c.dark }, this.x, this.y, { s: this.r / 24, sy: 0.55, a: 0.75 * (1 - k) }); return; }
        if (this.t < 0.09) { ctx.globalAlpha = 1 - this.t / 0.09; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(this.x, this.y, this.r * 0.55, this.r * 0.28, 0, 0, TAU); ctx.fill(); }
        ctx.globalAlpha = 0.35 * (1 - k); ctx.fillStyle = '#0b0910';
        ctx.beginPath(); ctx.ellipse(this.x, this.y, this.r * 0.6, this.r * 0.3, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 0.3 * (1 - k); ctx.fillStyle = c.dark;
        ctx.beginPath(); ctx.ellipse(this.x, this.y, this.r * 0.35, this.r * 0.17, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      } });
  }
  return hit;
}
function spell(o) { const s = Object.assign({ t: 0, layer: 'air', ctx: active, kid: G.ctxKid }, o); G.spells.push(s); return s; }

// ---- Animated element bursts: little pixel sprites that erupt outward in a ring (used by every blast and nova).
// ember: tongues of flame · frost: ice crystals that grow and shatter · storm: crackling bolts · moon: spinning stars
// gale: swirling wind crescents · venom: bubbles that swell and pop · stone: rock spikes punching out of the ground
const OUTL = '#1b1626';
function flame(ctx, fx, fy, hgt, lean) { // a teardrop flame, row by row (red rim, orange body, yellow core)
  if (fxLoop(ctx, 'flame', ELEMENTS.ember, fx, fy, { s: (hgt + 3) / 44, ph: fx * 0.7 + fy, flip: lean < 0 })) return;
  for (let i = 0; i < hgt; i++) {
    const k = i / hgt, w = k < 0.35 ? 2 : k < 0.7 ? 1 : 0, ox = Math.round(fx + lean * k * k);
    ctx.fillStyle = '#c23a1d'; ctx.fillRect(ox - w - 1, fy - i, w * 2 + 3, 1);
    ctx.fillStyle = '#f07a2a'; ctx.fillRect(ox - w, fy - i, w * 2 + 1, 1);
    if (k < 0.55) { ctx.fillStyle = k < 0.2 ? '#fff1b8' : '#ffd36a'; ctx.fillRect(ox - (w > 1 ? 1 : 0), fy - i, w > 1 ? 3 : 1, 1); }
  }
  ctx.fillStyle = '#ff9a3a'; ctx.fillRect(Math.round(fx + lean), fy - hgt - 1, 1, 1);
}
function crystal(ctx, x, y, h, c) { // an upright ice / rock shard with an outline
  ctx.fillStyle = OUTL; ctx.fillRect(x - 2, y - h, 5, h + 1); ctx.fillRect(x - 1, y - h - 1, 3, 1);
  ctx.fillStyle = c[0]; ctx.fillRect(x - 1, y - h + 1, 3, h - 1);
  ctx.fillStyle = c[1]; ctx.fillRect(x - 1, y - h + 1, 1, h - 1);
  ctx.fillStyle = c[2]; ctx.fillRect(x, y - h, 1, 1);
}
function star4(ctx, x, y, s, c1, c2) { // a 4-point twinkle star
  ctx.fillStyle = c1; ctx.fillRect(x - s, y, s * 2 + 1, 1); ctx.fillRect(x, y - s, 1, s * 2 + 1);
  ctx.fillStyle = c2; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, 1, 1);
}
// The painted blast: a big burst in the middle, and smaller pieces of the element thrown up around its edge.
//   el: [middle, its radius on the sheet, how flat] · [around the edge, size]
const BURST = {
  ember: ['blast', 42, 0.85, 'flame', 0.42], frost: ['shatter', 33, 0.8, 'icespike', 0.36], storm: ['zap', 40, 0.8, 'crackle', 0.4], moon: ['stars', 30, 0.8, 'collect', 0.6],
  gale: ['spin', 42, 0.65, 'puff', 0.8], venom: ['splash', 32, 0.8, 'smoke', 0.5], stone: ['slam', 30, 0.8, 'earthspike', 0.42],
};
function paintedEruption(x, y, r, el, tier) {
  const c = ELEMENTS[el], [mid, R0, sq, edge, es] = BURST[el], n = Math.max(4, Math.min(11, Math.round(r / 8) + tier)), life = 0.5 + 0.06 * tier, spin = rand(0, TAU);
  const bits = Array.from({ length: n }, (_, i) => ({ a: spin + i / n * TAU + rand(-0.2, 0.2), d: rand(0.62, 0.98), s: rand(0.75, 1.2) * (0.75 + Math.min(0.5, r / 120)), dl: rand(0, 0.12), ph: rand(0, 12) }));
  if (el === 'stone' || el === 'frost') spell({ layer: 'ground', ctx: PLAIN, update() { return this.t < 0.9; }, draw(ctx) { const k = this.t / 0.9; fxAt(ctx, 'cracks', el === 'stone' ? { dark: '#120d14', mid: '#2a2018', light: '#5a4632' } : c, Math.min(7, k * 26), x, y, { s: r / 50, sy: 0.55, a: 1.3 * (1 - k) }); } });
  spell({ layer: 'air', x, y, r, ctx: PLAIN, update() { return this.t < life; },
    draw(ctx) {
      const k = this.t / life, s = r / R0;
      fxOnce(ctx, mid, c, k, x, y - r * 0.12, { s, sy: sq, a: el === 'ember' || el === 'stone' ? 1.5 - k * 1.5 : 1 });
      if (el === 'gale') { fxOnce(ctx, mid, c, Math.max(0, k * 1.15 - 0.15), x, y - r * 0.12 - 4, { s: s * 0.7, sy: sq, flip: true }); fxOnce(ctx, 'poof', c, k, x, y, { s: s * 0.8, sy: 0.6, a: 0.45 }); }
      if (el === 'moon') fxOnce(ctx, 'flash', c, k, x, y - r * 0.12, { s: r / 34, sy: sq });
      if (el === 'storm') fxOnce(ctx, 'crackle', c, k, x, y, { s: r / 28, sy: 0.7 });
      if (el === 'venom') fxOnce(ctx, 'poof', c, k, x, y - 3, { s: r / 40, sy: 0.8, a: 0.6 });
      if (el === 'stone') fxOnce(ctx, 'debris', c, k, x, y - r * 0.2, { s: r / 24 });
      for (const b of bits) {
        const q = Math.min(1, Math.max(0, (this.t - b.dl) / (life - 0.12))), out = edge === 'flame' || edge === 'smoke' || edge === 'puff' || edge === 'collect' ? 0.45 + 0.55 * (1 - (1 - q) * (1 - q)) : 1;
        if (q <= 0) continue;
        const bx = x + Math.cos(b.a) * r * b.d * out, by = y + Math.sin(b.a) * r * b.d * out * 0.55, o = { s: es * b.s, flip: Math.cos(b.a) < 0 };
        if (edge === 'flame') { o.s *= Math.min(1, q * 6) * (1 - q * 0.75); fxLoop(ctx, 'flame', c, bx, by, { ...o, ph: b.ph, fps: 16 }); } else fxOnce(ctx, edge, c, q, bx, by, o);
      }
    } });
}
function eruption(x, y, r, el, tier = 1) {
  if (FA.on) { paintedEruption(x, y, r, el, tier); return; }
  const n = Math.max(8, Math.min(22, Math.round(r / 4.5) + tier * 2)), life = 0.4 + 0.08 * tier;
  const bits = Array.from({ length: n }, (_, i) => ({ a: i / n * TAU + rand(-0.15, 0.15), d: rand(0.55, 1.05), s: rand(0.75, 1.25), ph: rand(0, 10) }));
  spell({ layer: 'air', x, y, r, ctx: PLAIN, update() { return this.t < life; },
    draw(ctx) {
      const k = this.t / life, out = 1 - (1 - k) * (1 - k), fade = Math.min(1, (1 - k) / 0.35);
      for (const b of bits) {
        const rad = r * b.d * (el === 'stone' || el === 'frost' ? 0.85 : 0.25 + 0.75 * out);
        const bx = Math.round(x + Math.cos(b.a) * rad), by = Math.round(y + Math.sin(b.a) * rad * 0.5);
        if (el === 'ember') {
          const h = Math.round((11 - 7 * k) * b.s + Math.sin(G.t * 22 + b.ph) * 1.5);
          if (h > 1) flame(ctx, bx, by, h, Math.cos(b.a) * 2.5);
        } else if (el === 'frost') { // grows, holds, then shatters into falling bits
          if (k < 0.7) crystal(ctx, bx, by, Math.round(Math.min(1, k / 0.18) * 9 * b.s), ['#45c3ee', '#c4f5ff', '#ffffff']);
          else { const q = (k - 0.7) / 0.3; ctx.globalAlpha = 1 - q; ctx.fillStyle = '#c4f5ff'; ctx.fillRect(bx - 2 - Math.round(q * 4), by - 6 + Math.round(q * q * 8), 2, 2); ctx.fillRect(bx + 1 + Math.round(q * 4), by - 4 + Math.round(q * q * 8), 1, 2); ctx.globalAlpha = 1; }
        } else if (el === 'storm') { // a crackling bolt that redraws itself every few frames
          const seed = Math.floor(G.t * 24) + b.ph * 7, j = v => (Math.sin(seed * 12.9898 + v * 78.233) * 43758.5453) % 1;
          ctx.globalAlpha = fade;
          let px = Math.round(x + Math.cos(b.a) * rad * 0.55), py = Math.round(y + Math.sin(b.a) * rad * 0.28) - 6;
          for (let s = 0; s < 3; s++) {
            const nx = Math.round(px + Math.cos(b.a) * 5 + j(s) * 4), ny = Math.round(py + Math.sin(b.a) * 3 + j(s + 5) * 4);
            for (const [col, w] of [['#a3861d', 3], ['#f2d43a', 2], ['#fffbc2', 1]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(px + 0.5, py + 0.5); ctx.lineTo(nx + 0.5, ny + 0.5); ctx.stroke(); }
            px = nx; py = ny;
          }
          ctx.globalAlpha = 1;
        } else if (el === 'moon') {
          ctx.globalAlpha = fade; const tw = Math.sin(G.t * 30 + b.ph) > 0 ? 3 : 2;
          star4(ctx, bx, by - 6 - Math.round(out * 6), Math.round(tw * b.s), '#a9a2ff', '#f1efff'); ctx.globalAlpha = 1;
        } else if (el === 'gale') { // little swirls spinning outward
          ctx.globalAlpha = fade; const sp = this.t * 14 + b.ph, R = 4 * b.s;
          for (const [col, w] of [['#2f7a73', 3], ['#86e3d2', 2], ['#eafffa', 1]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(bx, by - 5, R, sp, sp + 3.6); ctx.stroke(); }
          ctx.globalAlpha = 1;
        } else if (el === 'venom') { // bubbles: swell, then pop into droplets
          const q = Math.min(1, k / 0.75), br = Math.max(1, Math.round((1 + 3 * q) * b.s)), cy = by - 3 - Math.round(out * 6);
          if (k < 0.75) { ctx.fillStyle = OUTL; ctx.beginPath(); ctx.arc(bx, cy, br + 1, 0, TAU); ctx.fill(); ctx.fillStyle = '#86d84a'; ctx.beginPath(); ctx.arc(bx, cy, br, 0, TAU); ctx.fill(); ctx.fillStyle = '#e0ffc0'; ctx.fillRect(bx - Math.ceil(br / 2), cy - Math.ceil(br / 2), 1, 1); }
          else { ctx.fillStyle = '#c9ff8a'; const o = Math.round(br + (k - 0.75) * 30); ctx.fillRect(bx - o, cy, 1, 1); ctx.fillRect(bx + o, cy, 1, 1); ctx.fillRect(bx, cy - o, 1, 1); ctx.fillRect(bx, cy + o, 1, 1); }
        } else if (el === 'stone') { // spikes punch up, then sink back
          const h = Math.round((k < 0.25 ? k / 0.25 : k > 0.7 ? Math.max(0, 1 - (k - 0.7) / 0.3) : 1) * 10 * b.s);
          if (h > 1) crystal(ctx, bx, by, h, ['#a8865c', '#e6d0a6', '#fff4e0']);
        }
      }
    } });
}

// Where a blink to t really lands: never inside rock or a pillar, but at the last open spot on the way there.
function landing(p, t) {
  const d = dist(p.x, p.y, t.x, t.y), n = Math.ceil(d / 4);
  for (let i = n; i > 0; i--) { const x = p.x + (t.x - p.x) * i / n, y = p.y + (t.y - p.y) * i / n; if (free(x, y, p.r)) return { x, y }; }
  return { x: p.x, y: p.y };
}
// Ground position the mouse points at, kept inside the room.
function target(p, max = 999) {
  let tx = G.mouse.x, ty = G.mouse.y + 8;
  const d = dist(p.x, p.y, tx, ty);
  if (d > max) { tx = p.x + (tx - p.x) / d * max; ty = p.y + (ty - p.y) / d * max; }
  return { x: clamp(tx, ROOM.x0 + 4, ROOM.x1 - 4), y: clamp(ty, ROOM.y0 + 4, ROOM.y1 - 2) };
}

// A spell projectile flying along the ground at height z.
function missile(p, o) {
  const a = p.aim;
  return spell({
    x: p.x + Math.cos(a) * 10, y: p.y + Math.sin(a) * 7, z: 12, ang: a,
    vx: Math.cos(a) * o.speed, vy: Math.sin(a) * o.speed, hit: new Set(), ...o,
    update(dt) {
      this.x += this.vx * dt; this.y += this.vy * dt;
      if (Math.random() < 0.8) particle(this.x, this.y, this.z, ELEMENTS[this.el][Math.random() < 0.5 ? 'mid' : 'light'], { vz: 0, grav: 0, life: 0.25 });
      const out = this.x < ROOM.x0 - 4 || this.x > ROOM.x1 + 4 || this.y < ROOM.y0 - 6 || this.y > ROOM.y1 + 4 || solidAt(this.x, this.y);
      if (this.t > this.life || out) { this.onEnd?.(); return false; }
      for (const e of alive()) {
        if (this.hit.has(e) || hitGap(e, this.x, this.y, this.z ?? 10) > this.r) continue;
        this.hit.add(e);
        if (this.onHit(e) === 'stop') { this.onEnd?.(); return false; }
      }
    },
    light() { return [this.x, this.y - this.z, 26, 0.7, ELEMENTS[this.el].mid, 0.35]; },
  });
}

// Jagged lightning between points.
function drawBolt(ctx, pts, el, w = 1) {
  const c = ELEMENTS[el];
  const path = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], n = Math.max(2, Math.round(dist(ax, ay, bx, by) / 9));
    for (let k = 1; k < n; k++) path.push([ax + (bx - ax) * k / n + rand(-4, 4), ay + (by - ay) * k / n + rand(-4, 4)]);
    path.push(pts[i]);
  }
  if (fxBolt(ctx, path, c, w > 0 ? 1 : 0.5)) return;
  for (const [col, lw] of [[c.dark, 3 + w], [c.mid, 1 + w], ['#ffffff', 1]]) {
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
    path.forEach(([x, y], i) => i ? ctx.lineTo(Math.round(x) + 0.5, Math.round(y) + 0.5) : ctx.moveTo(Math.round(x) + 0.5, Math.round(y) + 0.5));
    ctx.stroke();
  }
}
function drawIce(ctx, e) {
  if (fxAt(ctx, 'icespike', ELEMENTS.frost, 4, e.x, e.y - e.z + 3 - 19 * Math.max(0.5, (halfW(e) * 2 + 4) / 46, (e.h + 4) / 58), { s: Math.max(0.5, (halfW(e) * 2 + 4) / 46, (e.h + 4) / 58), a: 0.8 })) { fxLoop(ctx, 'twinkle', ELEMENTS.frost, e.x, e.y - e.z - e.h / 2, { s: 0.6, ph: e.x }); return; }
  const w = halfW(e) * 2 + 4, h = e.h + 7, x = Math.round(e.x - w / 2), y = Math.round(e.y - e.z - h + 2);
  ctx.globalAlpha = 0.45; ctx.fillStyle = '#9fe6ff'; ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 0.9; ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 2, y + 2, 2, 4); ctx.fillRect(x + 4, y + 2, 1, 1);
  ctx.globalAlpha = 1;
}
function drawCrescent(ctx, x, y, ang, R, el, alpha = 1) {
  const c = ELEMENTS[el];
  if (fxSlash(ctx, x, y, R + 2, ang - 1.25, ang + 1.25, R * 0.75, c, alpha)) return;
  ctx.globalAlpha = alpha;
  for (const [col, lw] of [[c.dark, 4], [c.mid, 2], [c.light, 1]]) {
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
    ctx.arc(x, y, R, ang - 1.1, ang + 1.1); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---------------- rune tiers
// Every rune starts at Tier I and can be forged up twice with its own essence. Each tier has a new name,
// hits harder (TIER_MUL), reaches farther (TIER_AREA), recovers faster (TIER_CD), and gets its own bonus.
export const TIER_MUL = [1, 1.3, 1.6], TIER_AREA = [1, 1.15, 1.3], TIER_CD = [1, 0.9, 0.8];
export const RUNE_TIERS = {
  ember_nova:      [['Ember Nova'], ['Flame Nova', 'burns longer'], ['Inferno', 'leaves a ring of burning ground']],
  firebolt:        [['Firebolt'], ['Twin Fireball', 'throws 2 fireballs'], ['Meteor Volley', 'throws 3 fireballs']],
  frost_lance:     [['Frost Lance'], ['Glacier Lance', 'freezes the first enemy hit'], ['Winter\'s Fan', 'throws 3 lances that freeze']],
  frost_nova:      [['Glacial Burst'], ['Deep Freeze', 'freezes longer'], ['Absolute Zero', 'freezes much longer']],
  chain_lightning: [['Chain Lightning'], ['Forked Lightning', 'jumps through 7 enemies'], ['Storm Chain', 'jumps through 10 enemies, farther']],
  storm_call:      [['Thunderstorm'], ['Tempest', '9 lightning strikes'], ['Cataclysm', '12 lightning strikes']],
  moonblink:       [['Moonblink'], ['Moonstep', 'blinks farther'], ['Eclipse Step', 'blinks even farther; moon bursts where you leave and land']],
  starfall:        [['Starfall'], ['Star Shower', '2 falling stars'], ['Meteor Storm', '3 falling stars']],
  lunar_blades:    [['Lunar Blades'], ['Lunar Ring', '4 blades'], ['Full Moon', '5 blades']],
  gale_burst:      [['Gale Burst'], ['Tempest Gust', 'longer, wider gust'], ['Hurricane', 'huge gust that leaves a whirlwind']],
  venom_cloud:     [['Venom Cloud'], ['Toxic Fog', 'bigger cloud, lasts longer'], ['Plague Mist', 'huge cloud, lasts much longer']],
  stone_spikes:    [['Earthsplitter'], ['Rift', 'longer line of spikes'], ['Worldbreaker', 'even longer line, ends in a quake']],
  flame_wall:      [['Flame Wall'], ['Blazing Wall', 'a longer wall that burns longer'], ['Wall of Inferno', 'a huge wall that explodes as it dies down']],
  blizzard:        [['Blizzard'], ['Whiteout', 'freezes every enemy caught in it once'], ['Eternal Winter', 'frozen enemies inside keep shattering for big damage']],
  bolt_step:       [['Thunder Step'], ['Storm Step', 'farther; lightning arcs to nearby enemies when you land'], ['Skybreaker Step', 'even farther; lightning strikes around where you land']],
  tornado:         [['Tornado'], ['Twister', 'lasts longer and pulls harder'], ['Maelstrom', 'two tornadoes']],
  wind_blades:     [['Wind Blades'], ['Gale Blades', '5 blades'], ['Tempest Blades', '7 blades']],
  toxic_darts:     [['Toxic Darts'], ['Venom Volley', '5 darts'], ['Plague Volley', 'darts leave poison puddles']],
  plague_burst:    [['Plague Burst'], ['Pandemic', 'bigger bursts'], ['Blight', 'enemies poisoned by a burst burst too']],
  boulder:         [['Boulder'], ['Landslide', 'a bigger boulder'], ['Avalanche', 'three boulders']],
  granite_shell:   [['Granite Shell'], ['Granite Fortress', 'more guard, 4 rocks, lasts longer'], ['Mountain Heart', 'the most guard, 6 rocks']],
};
let T = 1; // tier of the rune being cast right now (1-3)

// ---------------- the runes
export const RUNES = {
  ember_nova: {
    name: 'Ember Nova', el: 'ember', cd: 7,
    desc: 'Erupt in a ring of fire around you. Burns enemies.',
    cast(p) {
      sfx.fire();
      blast(p.x, p.y, 54, 14, 'ember', { kb: 280, burn: T > 1 ? 4.5 : 3, shake: 2.2, hitstop: 0.07 });
      if (T >= 3) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; hazard(p.x + Math.cos(a) * 42, p.y + Math.sin(a) * 26, 13, 'ember', 3, 3); }
      spell({ layer: 'ground', x: p.x, y: p.y, update() { return this.t < 0.35; },
        stand() { // a second, inner burst of flame chasing the first
          const k = this.t / 0.35, n = 10, out = [];
          for (let i = 0; i < n; i++) { const a = i / n * TAU + 0.3, rr = 54 * 0.55 * Math.sqrt(k), h = Math.round(13 * (1 - k) + Math.sin(G.t * 25 + i) * 1.5); const X = Math.round(this.x + Math.cos(a) * rr), Y = Math.round(this.y + Math.sin(a) * rr * 0.5); if (h > 1) out.push({ x: X, y: Y, draw: c => flame(c, X, Y, h, Math.cos(a) * 2) }); }
          return out;
        },
        light() { return [this.x, this.y, 140 * (1 - this.t / 0.35), 0.9, '#ff8a3d', 0.45]; } });
    },
  },
  firebolt: {
    name: 'Firebolt', el: 'ember', cd: 3,
    desc: 'Hurl a fireball that explodes on impact and burns.',
    cast(p) {
      sfx.fire();
      for (let i = 0; i < T; i++) {
      const m = missile(p, { el: 'ember', speed: 290, life: 0.9, r: 4,
        onHit() { return 'stop'; },
        onEnd() { sfx.boom(); blast(this.x, this.y, 30, 12, 'ember', { burn: 2.5, kb: 200 }); },
        draw(ctx) {
          const x = Math.round(this.x), y = Math.round(this.y - this.z);
          if (fxLoop(ctx, 'firebolt', ELEMENTS.ember, x, y, { rot: this.ang, s: 0.75, fps: 18 })) return;
          ctx.fillStyle = '#a3301d'; ctx.fillRect(x - 3, y - 2, 6, 5); ctx.fillRect(x - 2, y - 3, 4, 7);
          ctx.fillStyle = '#f07a2a'; ctx.fillRect(x - 2, y - 2, 4, 4);
          ctx.fillStyle = '#ffd98a'; ctx.fillRect(x - 1, y - 1, 2, 2);
        } });
      const a = p.aim + (i - (T - 1) / 2) * 0.22; m.ang = a; m.vx = Math.cos(a) * 290; m.vy = Math.sin(a) * 290;
      }
    },
  },
  frost_lance: {
    name: 'Frost Lance', el: 'frost', cd: 4,
    desc: 'A spear of ice that pierces every enemy in a line and chills them (slowed).',
    cast(p) {
      sfx.ice();
      const tier = T, n = T >= 3 ? 3 : 1;
      for (let i = 0; i < n; i++) {
      const m = missile(p, { el: 'frost', speed: 430, life: 0.65, r: 5,
        onHit(e) { strike(e, 12, this.vx, this.vy, 150, true, 0.1); chill(e, 3); if (tier >= 2 && !this.froze) { this.froze = true; freeze(e, 0.9); } hitstop(0.03); spark(e.x, e.y, e.h / 2, '#c4f5ff', 6, 80); },
        onEnd() { spark(this.x, this.y, this.z, '#c4f5ff', 8, 80); },
        draw(ctx) {
          if (fxLoop(ctx, 'icelance', ELEMENTS.frost, this.x, this.y - this.z, { rot: this.ang, s: 0.85, fps: 18 })) return;
          ctx.save(); ctx.translate(Math.round(this.x), Math.round(this.y - this.z)); ctx.rotate(this.ang);
          ctx.fillStyle = '#1d6fa3'; ctx.fillRect(-10, -2, 18, 4);
          ctx.fillStyle = '#45c3ee'; ctx.fillRect(-9, -1, 15, 2);
          ctx.fillStyle = '#c4f5ff'; ctx.fillRect(-6, -1, 12, 1); ctx.fillRect(6, -1, 3, 2);
          ctx.fillStyle = '#ffffff'; ctx.fillRect(8, -1, 2, 2);
          ctx.restore();
        } });
      const a = p.aim + (i - (n - 1) / 2) * 0.2; m.ang = a; m.vx = Math.cos(a) * 430; m.vy = Math.sin(a) * 430;
      }
    },
  },
  frost_nova: {
    name: 'Glacial Burst', el: 'frost', cd: 10,
    desc: 'Flash-freeze every enemy close to you, locking them in ice.',
    cast(p) {
      sfx.ice();
      const R = 62 * active.area, hits = enemiesIn(p.x, p.y, R);
      for (const e of hits) { strike(e, 6, e.x - p.x, e.y - p.y, 60, false); freeze(e, [1.8, 2.5, 3.4][T - 1]); }
      ring(p.x, p.y, '#c4f5ff', 4, R, 0.4); ring(p.x, p.y, '#45c3ee', 2, 44, 0.3);
      eruption(p.x, p.y, R, 'frost', T); eruption(p.x, p.y, R * 0.55, 'frost', 1);
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * TAU;
        particle(p.x, p.y, 4, i % 2 ? '#c4f5ff' : '#45c3ee', { vx: Math.cos(a) * 160, vy: Math.sin(a) * 90, vz: 30, grav: 80, life: 0.45, size: 2 });
      }
      shake(1.5); if (hits.length) hitstop(0.06);
    },
  },
  chain_lightning: {
    name: 'Chain Lightning', el: 'storm', cd: 5,
    desc: 'Lightning jumps from your hand through up to 5 enemies.',
    cast(p) {
      const es = foes();
      let first = null, best = 1e9;
      for (const e of es) { // nearest to the cursor, within reach of you
        const dm = dist(G.mouse.x, G.mouse.y + 8, e.x, e.y);
        if (dist(p.x, p.y, e.x, e.y) < 170 && dm < best) { best = dm; first = e; }
      }
      if (!first) { sfx.fizzle(); spell({ pts: [[p.cx, p.cy], [p.cx + Math.cos(p.aim) * 40, p.cy + Math.sin(p.aim) * 40]], update() { return this.t < 0.1; }, draw(ctx) { drawBolt(ctx, this.pts, 'storm', 0); } }); return 0.6; }
      sfx.zap();
      const chain = [first];
      const maxN = [5, 7, 10][T - 1], reach = T >= 3 ? 115 : 90;
      while (chain.length < maxN) {
        const last = chain[chain.length - 1];
        let nxt = null, nd = reach;
        for (const e of es) if (!chain.includes(e) && dist(last.x, last.y, e.x, e.y) < nd) { nd = dist(last.x, last.y, e.x, e.y); nxt = e; }
        if (!nxt) break;
        chain.push(nxt);
      }
      let px = p.x, py = p.y;
      for (const e of chain) { strike(e, 11, e.x - px, e.y - py, 120, true, 0.35); px = e.x; py = e.y; }
      hitstop(0.05); shake(1.2);
      const pts = [[p.cx + Math.cos(p.aim) * 6, p.cy + Math.sin(p.aim) * 4], ...chain.map(e => [e.x, e.y - e.z - e.h / 2])];
      spell({ pts, update() { return this.t < 0.22; }, draw(ctx) { drawBolt(ctx, this.pts, 'storm'); },
        light() { const [x, y] = this.pts[1]; return [x, y, 80, 0.8, '#ffe45c', 0.35]; } });
    },
  },
  storm_call: {
    name: 'Thunderstorm', el: 'storm', cd: 11,
    desc: 'Call down 6 lightning strikes on nearby enemies over 2 seconds.',
    cast(p) {
      sfx.zap();
      spell({ layer: 'air', n: 0, next: 0, strikes: [], max: [6, 9, 12][T - 1],
        update(dt) {
          this.next -= dt;
          if (this.n < this.max && this.next <= 0) {
            this.next = 0.32; this.n++;
            const es = foes().filter(e => dist(e.x, e.y, G.player.x, G.player.y) < 190);
            const e = es.length ? es[Math.floor(rand(0, es.length))] : null;
            const x = e ? e.x : G.player.x + rand(-60, 60), y = e ? e.y : G.player.y + rand(-40, 40);
            this.strikes.push({ x, y, t: 0 });
            sfx.zap();
            blast(x, y, 20, 14, 'storm', { stun: 0.4, kb: 90, shake: 2 });
          }
          for (const s of this.strikes) s.t += dt;
          return this.n < this.max || this.strikes.some(s => s.t < 0.45);
        },
        draw(ctx) { for (const s of this.strikes) if (FA.on) { if (s.t < 0.45) fxOnce(ctx, 'bolt', ELEMENTS.storm, s.t / 0.45, s.x, s.y, { s: 0.95, flip: s.x % 2 > 1 }); } else if (s.t < 0.18) drawBolt(ctx, [[s.x + rand(-8, 8), 0], [s.x, s.y]], 'storm', 1); },
        light() { const s = this.strikes[this.strikes.length - 1]; return s && s.t < 0.18 ? [s.x, s.y, 120, 0.9, '#ffe45c', 0.4] : [0, 0, 0, 0]; } });
    },
  },
  moonblink: {
    name: 'Moonblink', el: 'moon', cd: 5,
    desc: 'Blink toward the cursor in a flash of moonlight, cutting through enemies in the way.',
    cast(p) {
      sfx.chime();
      const t = landing(p, target(p, [100, 135, 170][T - 1])), sx = p.x, sy = p.y;
      if (T >= 3) blast(sx, sy, 26, 8, 'moon', { kb: 160, shake: 1 });
      const L = dist(sx, sy, t.x, t.y) || 1, ux = (t.x - sx) / L, uy = (t.y - sy) / L;
      let hit = 0;
      for (const e of alive()) { // anyone close to the line we cross
        const k = clamp(((e.x - sx) * ux + (e.y - sy) * uy) / L, 0, 1);
        if (groundGap(e, sx + ux * L * k, sy + uy * L * k) < 12) { strike(e, 13, ux, uy, 140, true, 0.3); hit++; }
      }
      for (let i = 0; i <= 6; i++) G.afterimages.push({ x: sx + (t.x - sx) * i / 6, y: sy + (t.y - sy) * i / 6, face: p.face, back: false, front: false, life: 0.12 + i * 0.03 });
      p.x = t.x; p.y = t.y; p.iframes = Math.max(p.iframes, 0.25);
      if (Math.abs(ux) > 0.1) p.face = ux > 0 ? 1 : -1;
      spark(sx, sy, 10, '#a9a2ff', 10, 90); spark(t.x, t.y, 10, '#f1efff', 12, 110);
      ring(t.x, t.y, '#a9a2ff', 2, 22, 0.25);
      if (T >= 3) blast(t.x, t.y, 30, 10, 'moon', { kb: 180, shake: 1.2 });
      if (hit) { hitstop(0.06); shake(1.5); }
      spell({ sx, sy: sy - 12, ex: t.x, ey: t.y - 12, update() { return this.t < 0.25; },
        draw(ctx) {
          const k = this.t / 0.25;
          if (fxBeam(ctx, this.sx, this.sy, this.ex, this.ey, 3 * (1 - k * 0.7), ELEMENTS.moon, 1 - k)) { fxOnce(ctx, 'collect', ELEMENTS.moon, k, this.sx, this.sy, { s: 0.9 }); fxOnce(ctx, 'stars', ELEMENTS.moon, k * 0.6, this.ex, this.ey, { s: 0.7 }); return; }
          ctx.globalAlpha = 1 - k;
          for (const [col, lw] of [['#4b3f8f', 5], ['#a9a2ff', 3], ['#ffffff', 1]]) { ctx.strokeStyle = col; ctx.lineWidth = lw * (1 - k * 0.6); ctx.beginPath(); ctx.moveTo(this.sx, this.sy); ctx.lineTo(this.ex, this.ey); ctx.stroke(); }
          ctx.globalAlpha = 1;
        } });
    },
  },
  starfall: {
    name: 'Starfall', el: 'moon', cd: 9,
    desc: 'A falling star crashes down at the cursor after a short delay. Huge damage.',
    cast(p) {
      sfx.chime();
      const t0 = target(p, 170), offs = [[0, 0], [34, 16], [-34, -14]];
      for (let k = 0; k < T; k++) {
      const t = { x: clamp(t0.x + offs[k][0], ROOM.x0 + 4, ROOM.x1 - 4), y: clamp(t0.y + offs[k][1], ROOM.y0 + 4, ROOM.y1 - 2) }, dl = k * 0.2;
      spell({ layer: 'ground', x: t.x, y: t.y, fell: false, t: -dl,
        update() {
          if (!this.fell && this.t >= 0.55) {
            this.fell = true; sfx.boom();
            blast(this.x, this.y, 40, 28, 'moon', { stun: 0.7, kb: 260, shake: 3.5, hitstop: 0.1 });
            dust(this.x, this.y, 14, '#a9a2ff');
          }
          return this.t < 0.75;
        },
        draw(ctx) {
          if (this.t < 0) return;
          const k = Math.min(1, this.t / 0.55);
          if (!this.fell) { // telegraph circle on the ground
            if (FA.on) {
              fxLoop(ctx, 'rune', ELEMENTS.moon, this.x, this.y, { s: 40 / 61, sy: 0.5, a: 0.35 + 0.6 * k }); return;
            }
            ctx.strokeStyle = '#a9a2ff'; ctx.lineWidth = 1; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(this.t * 30);
            ctx.beginPath(); ctx.ellipse(this.x, this.y, 40, 18, 0, 0, TAU); ctx.stroke();
            ctx.globalAlpha = 0.18; ctx.fillStyle = '#a9a2ff';
            ctx.beginPath(); ctx.ellipse(this.x, this.y, 40 * k, 18 * k, 0, 0, TAU); ctx.fill();
            ctx.globalAlpha = 1;
            const sx = Math.round(this.x - 40 * (1 - k)), sy = Math.round(this.y - 170 * (1 - k * k));
            ctx.fillStyle = '#4b3f8f'; ctx.fillRect(sx - 4, sy - 1, 9, 3); ctx.fillRect(sx - 1, sy - 4, 3, 9);
            ctx.fillStyle = '#f1efff'; ctx.fillRect(sx - 3, sy, 7, 1); ctx.fillRect(sx, sy - 3, 1, 7);
            ctx.fillStyle = '#ffffff'; ctx.fillRect(sx - 1, sy - 1, 3, 3);
            particle(sx + 40 * (1 - k) * 0, sy, 0, Math.random() < 0.5 ? '#a9a2ff' : '#f1efff', { vz: 0, grav: 0, life: 0.3 });
          }
        },
        stand() { if (!FA.on || this.fell || this.t < 0) return []; const k = Math.min(1, this.t / 0.55); return [{ x: this.x, y: 1e7, draw: c => fxLoop(c, 'orb', ELEMENTS.moon, this.x - 40 * (1 - k), this.y - 170 * (1 - k * k), { s: 1.3, rot: 1.35, fps: 20 }) }]; },
        light() { return this.fell ? [this.x, this.y, 150 * (1 - (this.t - 0.55) / 0.2), 0.9, '#b9b4ff', 0.45] : [this.x, this.y, 40 * Math.max(0, this.t) / 0.55, 0.6, '#a9a2ff', 0.3]; } });
      }
    },
  },
  lunar_blades: {
    name: 'Lunar Blades', el: 'moon', cd: 13,
    desc: 'Three moon blades circle you for 6 seconds, slicing anything they touch.',
    cast(p) {
      sfx.chime();
      spell({ hits: new Map(), nb: T + 2,
        update(dt) {
          const P = G.player;
          for (let i = 0; i < this.nb; i++) {
            const a = this.t * 5.5 + i * TAU / this.nb, bx = P.x + Math.cos(a) * 26, by = P.y + Math.sin(a) * 16;
            for (const e of alive()) {
              const key = e, last = this.hits.get(key) ?? -1;
              if (this.t - last < 0.4 || hitGap(e, bx, by, 10) > 7) continue;
              this.hits.set(key, this.t);
              strike(e, 5, e.x - P.x, e.y - P.y, 140, false);
              sfx.hit(false);
            }
          }
          return this.t < 6 && !G.player.dead;
        },
        stand() { // (each blade on its own: behind you on the far side, in front on the near side)
          const fade = this.t > 5.6 ? (6 - this.t) / 0.4 : 1;
          return Array.from({ length: this.nb }, (_, i) => { const a = this.t * 5.5 + i * TAU / this.nb, y = p.y + Math.sin(a) * 16; return { x: p.x, y, draw: c => drawCrescent(c, p.x + Math.cos(a) * 26, y - 10, a + Math.PI / 2, 6, 'moon', fade) }; });
        },
        light() { return [p.x, p.y - 10, 60, 0.6, '#a9a2ff', 0.25]; } });
    },
  },
  gale_burst: {
    name: 'Gale Burst', el: 'gale', cd: 5,
    desc: 'Blast a gust of wind ahead: throws enemies back and sends their projectiles flying back.',
    cast(p) {
      sfx.whoosh();
      const a = p.aim;
      let hit = 0;
      for (const e of alive()) {
        const d = dist(p.x, p.y, e.x, e.y);
        if (groundGap(e, p.x, p.y) < [105, 135, 165][T - 1] && Math.abs(angDiff(a, Math.atan2(e.y - p.y, e.x - p.x))) < [0.75, 0.85, 1][T - 1]) { strike(e, 7, Math.cos(a), Math.sin(a), 560, true, 0.5); hit++; }
      }
      for (const b of G.projectiles) {
        if (b.owner !== 'enemy' || dist(p.x, p.y, b.x, b.y) > 110 || Math.abs(angDiff(a, Math.atan2(b.y - p.y, b.x - p.x))) > 0.9) continue;
        const sp = Math.hypot(b.vx, b.vy) * 1.6;
        b.owner = 'player'; b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp; b.dmg *= 2; b.color = '#86e3d2'; b.life = 2;
      }
      for (let i = 0; i < 22; i++) {
        const aa = a + rand(-0.7, 0.7), s = rand(140, 300);
        particle(p.x + Math.cos(aa) * 8, p.y + Math.sin(aa) * 6, rand(2, 16), i % 3 ? '#eafffa' : '#86e3d2', { vx: Math.cos(aa) * s, vy: Math.sin(aa) * s * 0.7, vz: 0, grav: 0, life: 0.35, size: i % 4 ? 1 : 2 });
      }
      G.kickX += Math.cos(a) * 2; G.kickY += Math.sin(a) * 2;
      { const reach = [105, 135, 165][T - 1], cone = [0.75, 0.85, 1][T - 1];
        const sw = Array.from({ length: 9 + T * 2 }, () => ({ a: a + rand(-cone, cone) * 0.8, d: rand(0.2, 0.4), v: rand(0.7, 1.1), s: rand(3, 6), ph: rand(0, 6) }));
        spell({ ctx: PLAIN, update() { return this.t < 0.4; },
          draw(ctx) {
            const k = this.t / 0.4, fade = 1 - k;
            if (FA.on) {
              fxLoop(ctx, 'breath', ELEMENTS.gale, p.x + Math.cos(a) * 8, p.y - 9 + Math.sin(a) * 6, { rot: a, s: reach / 98 * (0.5 + 0.6 * k), a: fade * 0.8, fps: 22 });
              for (const w of sw) { const dd = reach * (w.d + k * w.v); fxOnce(ctx, 'puff', ELEMENTS.gale, k, p.x + Math.cos(w.a) * dd, p.y - 6 + Math.sin(w.a) * dd * 0.7, { s: w.s / 6, a: fade }); fxLoop(ctx, 'wind', ELEMENTS.gale, p.x + Math.cos(w.a) * dd * 0.8, p.y - 9 + Math.sin(w.a) * dd * 0.6, { rot: w.a, s: 0.35, ph: w.ph * 2, a: fade }); }
              return;
            }
            for (const w of sw) {
              const dd = reach * (w.d + k * w.v), bx = p.x + Math.cos(w.a) * dd, by = p.y - 8 + Math.sin(w.a) * dd * 0.7, sp = this.t * 18 + w.ph;
              ctx.globalAlpha = fade;
              for (const [col, lw] of [['#2f7a73', 3], ['#86e3d2', 2], ['#eafffa', 1]]) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(bx, by, w.s, sp, sp + 3.8); ctx.stroke(); }
              ctx.strokeStyle = '#eafffa'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(bx - Math.cos(w.a) * 10, by - Math.sin(w.a) * 7); ctx.lineTo(bx - Math.cos(w.a) * 3, by - Math.sin(w.a) * 2); ctx.stroke(); // speed line
            }
            ctx.globalAlpha = 1;
          } });
      }
      if (T >= 3) cyclone(clamp(p.x + Math.cos(a) * 90, ROOM.x0 + 10, ROOM.x1 - 10), clamp(p.y + Math.sin(a) * 65, ROOM.y0 + 10, ROOM.y1 - 6), 4);
      if (hit) { hitstop(0.05); shake(1.5); }
      spell({ x: p.x, y: p.y - 10, a, update() { return this.t < 0.28; },
        draw(ctx) {
          const k = this.t / 0.28;
          if (FA.on) { for (let i = 0; i < 2; i++) fxSlash(ctx, this.x, this.y, 22 + k * 60 + i * 16, this.a - 0.7, this.a + 0.7, 5, ELEMENTS.gale, 1 - k); return; }
          ctx.globalAlpha = 1 - k;
          for (let i = 0; i < 3; i++) {
            const r = 18 + k * 80 + i * 12;
            ctx.strokeStyle = i === 1 ? '#86e3d2' : '#eafffa'; ctx.lineWidth = 2 - i * 0.5;
            ctx.beginPath(); ctx.ellipse(this.x, this.y, r, r * 0.7, 0, this.a - 0.6, this.a + 0.6); ctx.stroke();
          }
          ctx.globalAlpha = 1;
        } });
    },
  },
  venom_cloud: {
    name: 'Venom Cloud', el: 'venom', cd: 11,
    desc: 'Leave a toxic cloud at the cursor for 5 seconds. Poisons and slows anything inside.',
    cast(p) {
      sfx.bubble();
      const t = target(p, 150);
      const life = [5, 6.5, 8][T - 1];
      spell({ layer: 'ground', x: t.x, y: t.y, r: 36 * active.area, next: 0, life,
        update(dt) {
          this.next -= dt;
          if (this.next <= 0) {
            this.next = 0.4;
            for (const e of enemiesIn(this.x, this.y, this.r)) { tick(e, 3, '#c9ff8a'); chill(e, 0.5); }
          }
          if (Math.random() < 0.5) particle(this.x + rand(-this.r, this.r), this.y + rand(-this.r, this.r) * 0.5, rand(0, 6), Math.random() < 0.5 ? '#86d84a' : '#e0ffc0', { vx: 0, vy: 0, vz: rand(8, 22), grav: 0, life: 0.6 });
          return this.t < this.life;
        },
        stand() {
          if (!FA.on) return []; const f = Math.min(1, this.t / 0.25, (this.life - this.t) / 0.4), R = this.r / 36;
          return Array.from({ length: 6 }, (_, i) => { const a = i * 2.4 + this.t * 0.25, rr = this.r * (i ? 0.5 : 0), bx = this.x + Math.cos(a) * rr; const by = this.y - 1 + Math.sin(a) * rr * 0.5; return { x: bx, y: by, w: 18 * R, draw: c => fxLoop(c, 'gas', ELEMENTS.venom, bx, by, { s: R * (0.85 + (i % 3) * 0.15), ph: i * 5, a: 0.62 * f, flip: i % 2 > 0, fps: 8 }) }; });
        },
        draw(ctx) {
          const f = Math.min(1, this.t / 0.25, (this.life - this.t) / 0.4), R = this.r / 36;
          // sludge on the floor under the cloud
          drawHazard(ctx, this.pool || (this.pool = { x: this.x, y: this.y + 4, r: this.r * 0.8, el: 'venom', dur: 1e9, t: 1, spots: Array.from({ length: 8 }, () => { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * 0.75; return { x: Math.cos(a) * this.r * 0.8 * d, y: Math.sin(a) * this.r * 0.4 * d, ph: rand(0, 10), s: rand(0.7, 1.2) }; }) }));
          if (FA.on) { // (the rolling clouds of it: stand)
            fxLoop(ctx, 'bubbles', ELEMENTS.venom, this.x, this.y + 4, { s: R, a: f }); return;
          }
          // wisps of gas: each puff is born low, swells as it rises, and thins out (like smoke)
          for (let i = 0; i < 14; i++) {
            const k = (this.t * 0.45 + i / 14) % 1, a = i * 2.4 + this.t * 0.3, rr = this.r * (0.15 + (i % 5) * 0.15);
            const bx = this.x + Math.cos(a) * rr, by = this.y - 2 + Math.sin(a) * rr * 0.45 - k * 16, s = (5 + k * 8) * R;
            const al = Math.sin(k * Math.PI) * f;
            ctx.globalAlpha = 0.22 * al; ctx.fillStyle = '#2f6e1c'; ctx.beginPath(); ctx.arc(bx, by + 1, s, 0, TAU); ctx.fill();
            ctx.globalAlpha = 0.26 * al; ctx.fillStyle = '#6fc23a'; ctx.beginPath(); ctx.arc(bx, by, s * 0.8, 0, TAU); ctx.fill();
            ctx.globalAlpha = 0.3 * al; ctx.fillStyle = '#c9ff8a'; ctx.fillRect(Math.round(bx - s * 0.4), Math.round(by - s * 0.45), 2, 1);
          }
          ctx.globalAlpha = 1;
        },
        light() { return [this.x, this.y, 70, 0.5, '#86d84a', 0.2]; } });
    },
  },
  stone_spikes: {
    name: 'Earthsplitter', el: 'stone', cd: 6,
    desc: 'A line of stone spikes bursts out of the ground toward the cursor.',
    cast(p) {
      sfx.rumble();
      const a = p.aim, ux = Math.cos(a), uy = Math.sin(a) * 0.75, hit = new Set();
      const N = [8, 11, 14][T - 1], quake = T >= 3;
      spell({ layer: 'ground', spikes: [], n: 0, x0: p.x, y0: p.y,
        update(dt) {
          while (this.n < N && this.t >= this.n * 0.045) {
            const d = 18 + this.n * 15, x = this.x0 + ux * d, y = this.y0 + uy * d;
            this.n++;
            if (x < ROOM.x0 || x > ROOM.x1 || y < ROOM.y0 || y > ROOM.y1) { this.n = N; break; }
            this.spikes.push({ x, y, t: 0, big: this.n === N });
            if (quake && this.n === N) blast(x, y, 36, 12, 'stone', { stun: 0.6, kb: 200, shake: 2.5 });
            dust(x, y, 4, '#a8865c'); shake(0.8);
            for (const e of enemiesIn(x, y, 13)) if (!hit.has(e)) { hit.add(e); strike(e, 11, ux, uy, 160, true, 0.35); hitstop(0.03); }
          }
          for (const s of this.spikes) s.t += dt;
          return this.n < N || this.spikes.some(s => s.t < 0.55);
        },
        stand() {
          return this.spikes.map(s => ({ x: s.x, y: s.y, draw: ctx => {
            if (fxOnce(ctx, 'icespike', ELEMENTS.stone, Math.min(1, s.t / 0.56), s.x, s.y, { s: s.big ? 0.95 : 0.6, flip: s.x % 2 > 1 })) return;
            const k = s.t < 0.08 ? s.t / 0.08 : s.t > 0.4 ? Math.max(0, 1 - (s.t - 0.4) / 0.15) : 1;
            const h = Math.round(16 * k), w = 5, x = Math.round(s.x), y = Math.round(s.y);
            if (h <= 0) return;
            ctx.fillStyle = '#1b1626'; ctx.beginPath(); ctx.moveTo(x - w - 1, y + 1); ctx.lineTo(x, y - h - 1); ctx.lineTo(x + w + 1, y + 1); ctx.fill();
            ctx.fillStyle = '#a8865c'; ctx.beginPath(); ctx.moveTo(x - w, y); ctx.lineTo(x, y - h); ctx.lineTo(x + w, y); ctx.fill();
            ctx.fillStyle = '#e6d0a6'; ctx.beginPath(); ctx.moveTo(x - 1, y); ctx.lineTo(x, y - h); ctx.lineTo(x - w + 1, y); ctx.fill();
            ctx.fillStyle = '#5a4632'; ctx.fillRect(x - w, y - 1, w * 2, 1);
          } }));
        } });
    },
  },
  // ======== more runes: every element has three ========
  flame_wall: {
    name: 'Flame Wall', el: 'ember', cd: 8,
    desc: 'Raise a wall of fire at the cursor. Anything that crosses it burns.',
    cast(p) {
      sfx.fire();
      const t = target(p, 130), a = p.aim, px = -Math.sin(a), py = Math.cos(a) * 0.7, N = [5, 7, 9][T - 1], dur = [4, 5, 6][T - 1], big = T >= 3, R = 11 * active.area;
      const pts = [];
      for (let i = 0; i < N; i++) { const o = (i - (N - 1) / 2) * 12 * active.area; pts.push([clamp(t.x + px * o, ROOM.x0 + 4, ROOM.x1 - 4), clamp(t.y + py * o, ROOM.y0 + 4, ROOM.y1 - 2)]); }
      blast(t.x, t.y, 24, 8, 'ember', { burn: 3, kb: 150, shake: 1.2 });
      pts.forEach(([x, y], i) => spell({ update() { if (this.t < Math.abs(i - (N - 1) / 2) * 0.05) return true; hazard(x, y, R, 'ember', dur, 4); dust(x, y, 2, '#a3301d'); return false; } }));
      if (big) spell({ update() { if (this.t < dur - 0.2) return true; sfx.boom(); for (const [x, y] of pts) blast(x, y, 16, 9, 'ember', { burn: 3, kb: 200, shake: 0.6, hitstop: 0.01 }); return false; } });
    },
  },
  blizzard: {
    name: 'Blizzard', el: 'frost', cd: 12,
    desc: 'Call a snowstorm at the cursor. It chills and hurts everything inside and pelts it with ice.',
    cast(p) {
      sfx.ice();
      const t = target(p, 150), tier = T, life = [4, 4.5, 5][T - 1];
      spell({ layer: 'air', x: t.x, y: t.y, r: [44, 52, 62][T - 1] * active.area, next: 0, shard: 0, life, froze: new Set(),
        flakes: Array.from({ length: 46 }, () => ({ x: rand(-1, 1), y: rand(-1, 1), z: rand(0, 40), s: rand(30, 60) })),
        update(dt) {
          if ((this.next -= dt) <= 0) {
            this.next = 0.5;
            for (const e of enemiesIn(this.x, this.y, this.r)) {
              tick(e, 3, '#c4f5ff'); chill(e, 1.5);
              if (tier >= 2 && !this.froze.has(e)) { this.froze.add(e); freeze(e, 1.5); }
              else if (tier >= 3 && e.frozen > 0) strike(e, 9, e.x - this.x, e.y - this.y, 40, true);
            }
          }
          if ((this.shard -= dt) <= 0) { // an ice shard falls on someone
            this.shard = 0.3;
            const es = enemiesIn(this.x, this.y, this.r);
            if (es.length) { const e = es[Math.floor(Math.random() * es.length)]; strike(e, 5, 0, 1, 30, false); spark(e.x, e.y, e.h, '#c4f5ff', 6, 70); }
          }
          for (const f of this.flakes) { f.z -= f.s * dt; if (f.z < 0) { f.z = 40; f.x = rand(-1, 1); f.y = rand(-1, 1); } }
          return this.t < this.life;
        },
        draw(ctx) {
          const fade = Math.min(1, this.t / 0.3, (this.life - this.t) / 0.4);
          if (FA.on) {
            fxLoop(ctx, 'rune', ELEMENTS.frost, this.x, this.y, { s: this.r / 61, sy: 0.5, a: 0.35 * fade });
            for (let i = 0; i < 4; i++) { const a = this.t * 1.6 + i * 1.57; fxLoop(ctx, 'mist', ELEMENTS.frost, this.x + Math.cos(a) * this.r * 0.4, this.y - 4 + Math.sin(a) * this.r * 0.2, { s: this.r / 75, a: 0.5 * fade, ph: i * 4, flip: i % 2 > 0 }); }
            for (let i = 0; i < 2; i++) fxLoop(ctx, 'wind', ELEMENTS.frost, this.x, this.y - 10 - i * 14, { s: this.r / 60, sy: 0.7, a: 0.8 * fade, ph: i * 6, flip: i > 0, fps: 16 });
          } else {
          ctx.globalAlpha = 0.2 * fade; ctx.fillStyle = '#c4f5ff'; ctx.beginPath(); ctx.ellipse(this.x, this.y, this.r, this.r * 0.5, 0, 0, TAU); ctx.fill();
          ctx.globalAlpha = 0.5 * fade; ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 1;
          for (let i = 0; i < 3; i++) { const s = this.t * 3 + i * 2.1; ctx.beginPath(); ctx.ellipse(this.x, this.y - 8 - i * 7, this.r * (0.45 + i * 0.15), this.r * 0.18, 0, s, s + 2.2); ctx.stroke(); }
          }
          ctx.globalAlpha = fade;
          for (const f of this.flakes) {
            const x = Math.round(this.x + f.x * this.r * 0.9 + Math.sin(this.t * 4 + f.s) * 3), y = Math.round(this.y + f.y * this.r * 0.45 - f.z), big = f.s > 52;
            ctx.fillStyle = f.s > 45 ? '#ffffff' : '#9fe6ff'; ctx.fillRect(x, y, big ? 2 : 1, big ? 2 : 1);
          }
          ctx.globalAlpha = 1;
        },
        light() { return [this.x, this.y, 90, 0.45, '#5fd8ff', 0.2]; } });
    },
  },
  bolt_step: {
    name: 'Thunder Step', el: 'storm', cd: 5,
    desc: 'Turn into lightning and strike to the cursor, shocking every enemy you pass through.',
    cast(p) {
      sfx.zap();
      const t = landing(p, target(p, [95, 120, 145][T - 1])), sx = p.x, sy = p.y, tier = T;
      const L = dist(sx, sy, t.x, t.y) || 1, ux = (t.x - sx) / L, uy = (t.y - sy) / L;
      let hit = 0;
      for (const e of alive()) { // anyone close to the line we cross
        const k = clamp(((e.x - sx) * ux + (e.y - sy) * uy) / L, 0, 1);
        if (groundGap(e, sx + ux * L * k, sy + uy * L * k) < 12) { strike(e, 12, ux, uy, 120, true, 0.5); hit++; }
      }
      for (let i = 0; i <= 4; i++) G.afterimages.push({ x: sx + (t.x - sx) * i / 4, y: sy + (t.y - sy) * i / 4, face: p.face, back: false, front: false, life: 0.08 + i * 0.03 });
      p.x = t.x; p.y = t.y; p.iframes = Math.max(p.iframes, 0.25);
      if (Math.abs(ux) > 0.1) p.face = ux > 0 ? 1 : -1;
      blast(t.x, t.y, 22, 6, 'storm', { kb: 140, stun: 0.3, shake: 1 });
      if (tier >= 2) { const near = foes().filter(e => dist(e.x, e.y, t.x, t.y) < 90).sort((a, b) => dist(a.x, a.y, t.x, t.y) - dist(b.x, b.y, t.x, t.y)); if (near.length) { strike(near[0], 6, near[0].x - t.x, near[0].y - t.y, 60, false, 0.2); zapFrom(near[0], 3, 8); } }
      if (tier >= 3) for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; spell({ update() { if (this.t < 0.15 + i * 0.12) return true; skyBolt(clamp(t.x + Math.cos(a) * 32, ROOM.x0 + 6, ROOM.x1 - 6), clamp(t.y + Math.sin(a) * 22, ROOM.y0 + 6, ROOM.y1 - 4), 12); return false; } }); }
      if (hit) { hitstop(0.05); shake(1.4); }
      const pts = [[sx, sy - 12], [t.x, t.y - 12]];
      spell({ update() { return this.t < 0.22; }, draw(ctx) { ctx.globalAlpha = 1 - this.t / 0.22; drawBolt(ctx, pts, 'storm', 2); ctx.globalAlpha = 1; },
        light() { return [t.x, t.y - 12, 80, 0.8, '#ffe45c', 0.4]; } });
    },
  },
  tornado: {
    name: 'Tornado', el: 'gale', cd: 9,
    desc: 'Send a slow tornado toward the cursor. It drags enemies in, batters them, and eats their shots.',
    cast(p) {
      sfx.whoosh();
      const n = T >= 3 ? 2 : 1, life = [3, 4, 4.5][T - 1], pull = [2, 3, 3][T - 1], sc = 1.2 * active.area;
      for (let i = 0; i < n; i++) {
        const a = p.aim + (n > 1 ? (i ? 0.4 : -0.4) : 0);
        spell({ layer: 'ground', x: p.x + Math.cos(a) * 16, y: p.y + Math.sin(a) * 12, vx: Math.cos(a) * 55, vy: Math.sin(a) * 44, every: 0, life,
          update(dt) {
            this.x = clamp(this.x + this.vx * dt, ROOM.x0 + 8, ROOM.x1 - 8); this.y = clamp(this.y + this.vy * dt, ROOM.y0 + 8, ROOM.y1 - 4);
            for (const e of enemiesIn(this.x, this.y, 60 * sc)) { e.x += (this.x - e.x) * dt * pull; e.y += (this.y - e.y) * dt * pull; }
            if ((this.every -= dt) <= 0) { this.every = 0.3; for (const e of enemiesIn(this.x, this.y, 20 * sc)) strike(e, 5, e.x - this.x, e.y - this.y, 40, false, 0.2); }
            for (const b of G.projectiles) if (b.owner === 'enemy' && dist(this.x, this.y, b.x, b.y) < 18 * sc) { b.dead = true; spark(b.x, b.y, b.z, '#eafffa', 4, 60); }
            if (Math.random() < 0.6) particle(this.x + rand(-10, 10), this.y + rand(-4, 4), rand(0, 30), Math.random() < 0.5 ? '#86e3d2' : '#eafffa', { vx: rand(-60, 60), vy: rand(-20, 20), vz: rand(10, 40), grav: 0, life: 0.3 });
            return this.t < this.life;
          },
          stand() { return [{ x: this.x, y: this.y, w: 24 * sc, draw: c => drawTwister(c, this.x, this.y, this.t, Math.min(1, (this.life - this.t) / 0.3, this.t / 0.15), sc) }]; } });
      }
    },
  },
  wind_blades: {
    name: 'Wind Blades', el: 'gale', cd: 4,
    desc: 'Throw a fan of wind blades that slice through enemies and shove them back.',
    cast(p) {
      sfx.whoosh();
      const n = [3, 5, 7][T - 1], R = 7 * active.area;
      for (let i = 0; i < n; i++) {
        const a = p.aim + (i - (n - 1) / 2) * 0.2;
        const m = missile(p, { el: 'gale', speed: 330, life: 0.55, r: 6,
          onHit(e) { strike(e, 7, this.vx, this.vy, 300, false, 0.15); },
          draw(ctx) { drawCrescent(ctx, this.x - Math.cos(this.ang) * 4, this.y - this.z - Math.sin(this.ang) * 3, this.ang, R, 'gale', Math.min(1, (this.life - this.t) / 0.15)); } });
        m.ang = a; m.vx = Math.cos(a) * 330; m.vy = Math.sin(a) * 330;
      }
    },
  },
  toxic_darts: {
    name: 'Toxic Darts', el: 'venom', cd: 3,
    desc: 'Spit a volley of poison darts. Each one poisons what it hits.',
    cast(p) {
      sfx.bubble();
      const n = [3, 5, 5][T - 1], tier = T;
      for (let i = 0; i < n; i++) {
        const a = p.aim + (i - (n - 1) / 2) * 0.12 + rand(-0.03, 0.03), sp = rand(330, 380);
        const m = missile(p, { el: 'venom', speed: sp, life: 0.7, r: 3,
          onHit(e) { strike(e, 5, this.vx, this.vy, 60, false); poison(e, 4); return 'stop'; },
          onEnd() { if (tier >= 3) hazard(this.x, this.y, 14, 'venom', 2.5, 2); spark(this.x, this.y, this.z, '#86d84a', 4, 50); },
          draw(ctx) {
            if (fxLoop(ctx, 'bolt2', ELEMENTS.venom, this.x, this.y - this.z, { rot: this.ang, s: 0.6, fps: 18 })) return;
            ctx.save(); ctx.translate(Math.round(this.x), Math.round(this.y - this.z)); ctx.rotate(this.ang);
            ctx.fillStyle = '#1b1626'; ctx.fillRect(-5, -2, 11, 3);
            ctx.fillStyle = '#2f7a1f'; ctx.fillRect(-3, -1, 5, 1); ctx.fillStyle = '#86d84a'; ctx.fillRect(2, -1, 2, 1); ctx.fillStyle = '#e0ffc0'; ctx.fillRect(4, -1, 1, 1);
            ctx.fillStyle = '#c9ff8a'; ctx.fillRect(-5, -2, 2, 1); ctx.fillRect(-5, 0, 2, 1);
            ctx.restore();
          } });
        m.ang = a; m.vx = Math.cos(a) * sp; m.vy = Math.sin(a) * sp;
      }
    },
  },
  plague_burst: {
    name: 'Plague Burst', el: 'venom', cd: 8,
    desc: 'Every poisoned enemy near you bursts, hurting and poisoning those around it. More poison, bigger burst. (Nothing poisoned? You let out a small toxic puff instead.)',
    cast(p) {
      sfx.bubble();
      const tier = T, R = [40, 50, 58][T - 1];
      const first = alive().filter(e => e.poison > 0 && dist(p.x, p.y, e.x, e.y) < 170);
      if (!first.length) { blast(p.x, p.y, 36, 5, 'venom', { kb: 140 }); for (const e of enemiesIn(p.x, p.y, 36 * active.area)) poison(e, 4); return 2; }
      const done = new Set();
      const burst = e => {
        if (done.has(e) || e.dead) return;
        done.add(e);
        const dmg = 8 + Math.round(Math.min(6, e.poison) * 3);
        e.poison = 0;
        blast(e.x, e.y, R * 0.6, dmg, 'venom', { kb: 160, shake: 0.8 });
        for (const o of enemiesIn(e.x, e.y, R * active.area)) if (o !== e) poison(o, 4);
        hazard(e.x, e.y, 16, 'venom', 1.5, 2);
        for (let i = 0; i < 10; i++) particle(e.x, e.y, e.h / 2, i % 2 ? '#86d84a' : '#e0ffc0', { vx: rand(-90, 90), vy: rand(-50, 50), vz: rand(20, 70), grav: 140, life: 0.5, size: 2 });
      };
      first.forEach((e, i) => spell({ update() { if (this.t < i * 0.07) return true; burst(e); return false; } }));
      if (tier >= 3) spell({ update() { // the newly poisoned burst too
        if (this.t < 0.35 + first.length * 0.07) return true;
        alive().filter(o => o.poison > 0 && !done.has(o) && dist(p.x, p.y, o.x, o.y) < 230).forEach((o, i) => spell({ update() { if (this.t < i * 0.07) return true; burst(o); return false; } }));
        return false;
      } });
    },
  },
  boulder: {
    name: 'Boulder', el: 'stone', cd: 7,
    desc: 'Roll a huge boulder forward. It flattens everything in its path and shatters against the wall.',
    cast(p) {
      sfx.rumble();
      const n = T >= 3 ? 3 : 1, R = (T >= 2 ? 11 : 9) * active.area;
      for (let i = 0; i < n; i++) {
        const a = p.aim + (i - (n - 1) / 2) * 0.3;
        spell({ layer: 'air', x: p.x + Math.cos(a) * 14, y: p.y + Math.sin(a) * 10, vx: Math.cos(a) * 210, vy: Math.sin(a) * 160, rot: 0, hit: new Set(),
          update(dt) {
            this.x += this.vx * dt; this.y += this.vy * dt; this.rot += dt * 9 * (this.vx < 0 ? -1 : 1);
            if (Math.random() < 0.4) dust(this.x, this.y + 2, 1, '#a8865c');
            for (const e of alive()) if (!this.hit.has(e) && groundGap(e, this.x, this.y) < R) { this.hit.add(e); strike(e, 16, this.vx, this.vy, 380, true, 0.5); hitstop(0.03); shake(1); }
            const wall = solidAt(this.x + Math.sign(this.vx) * R, this.y) || solidAt(this.x, this.y + Math.sign(this.vy) * R * 0.6) || this.x < ROOM.x0 || this.x > ROOM.x1 || this.y < ROOM.y0 || this.y > ROOM.y1;
            if (wall || this.t > 1.6) { sfx.boom(); blast(this.x, this.y, 30, 14, 'stone', { kb: 220, stun: 0.6, shake: 2.2 }); dust(this.x, this.y, 10, '#a8865c'); return false; }
          },
          draw(ctx) { drawBoulder(ctx, this.x, this.y, R, this.rot); } });
      }
    },
  },
  granite_shell: {
    name: 'Granite Shell', el: 'stone', cd: 14,
    desc: 'Encase yourself in stone: gain guard that soaks up hits, knock back enemies around you, and send rocks circling you.',
    cast(p) {
      sfx.rumble();
      const n = [3, 4, 6][T - 1], life = [4, 5, 6][T - 1];
      p.guard = Math.max(p.guard || 0, [15, 22, 30][T - 1]);
      blast(p.x, p.y, 40, 8, 'stone', { kb: 240, stun: 0.8, shake: 2 });
      dust(p.x, p.y, 12, '#a8865c');
      const rock = (s, i) => { const a = s.ang + i / n * TAU; return [p.x + Math.cos(a) * 24, p.y + Math.sin(a) * 15]; };
      spell({ layer: 'air', life, hits: new Map(), ang: 0,
        update(dt) {
          if (p.dead) return false;
          this.ang += dt * 5;
          for (let i = 0; i < n; i++) {
            const [rx, ry] = rock(this, i);
            for (const e of enemiesIn(rx, ry, 7)) { if (this.t - (this.hits.get(e) ?? -9) < 0.4) continue; this.hits.set(e, this.t); strike(e, 7, e.x - p.x, e.y - p.y, 200, false, 0.25); }
            for (const b of G.projectiles) if (b.owner === 'enemy' && dist(rx, ry, b.x, b.y) < 8) { b.dead = true; spark(b.x, b.y, b.z, '#e6d0a6', 4, 60); }
          }
          return this.t < this.life;
        },
        stand() { const fade = clamp((this.life - this.t) / 0.3, 0, 1); return Array.from({ length: n }, (_, i) => { const [x, y] = rock(this, i); return { x, y, draw: c => { c.globalAlpha = fade; drawRock(c, x, y - 10); } }; }); } });
    },
  },
};
for (const [k, r] of Object.entries(RUNES)) r.key = k;

// ---------------- forge effects on weapons and armor
// Lightning that jumps from enemy `e` to up to n others nearby.
function zapFrom(e, n, dmg) {
  n += PT.zapMore || 0; // Arc
  const others = alive().filter(o => o !== e && dist(o.x, o.y, e.x, e.y) < 75).sort((a, b) => dist(a.x, a.y, e.x, e.y) - dist(b.x, b.y, e.x, e.y)).slice(0, n);
  if (!others.length) return;
  const pts = [[e.x, e.y - e.z - e.h / 2]];
  const wasEl = elNow; elNow = 'storm';
  for (const o of others) { strike(o, dmg, o.x - e.x, o.y - e.y, 60, false, 0.2); pts.push([o.x, o.y - o.z - o.h / 2]); }
  elNow = wasEl;
  sfx.zap();
  spell({ pts, update() { return this.t < 0.16; }, draw(ctx) { drawBolt(ctx, this.pts, 'storm', 0); } });
}
// Called after each weapon hit with the weapon's upgrade stats. `big` = 3rd combo hit or charged attack.
let staticCount = 0;
export function weaponElements(e, s, big) {
  const att = armorStats().attune, A = el => 1 + (att[el] || 0);
  if (s.burn) burn(e, s.burn * A('ember'));
  if (s.chill) chill(e, s.chill * A('frost'));
  if (s.poison) poison(e, s.poison * A('venom'));
  if (s.static && ++staticCount % 3 === 0) zapFrom(e, 2, Math.round(s.static * A('storm')));
  if (big && s.lunar) blast(e.x, e.y, 26, Math.round(s.lunar * A('moon')), 'moon', { kb: 120, shake: 1, hitstop: 0.03 });
  if (s.leech && Math.random() < s.leech) G.player.heal(3);
  if (s.haste) { G.player.hasteT = 1.5; G.player.haste = s.haste; }
  if (s.guardOnHit) G.player.addGuard(s.guardOnHit);
  if (s.bleed) { e.bleed = 3; e.bleedDmg = Math.max(e.bleedDmg || 0, s.bleed); }
  if (s.thermal && e.burn > 0 && e.chill > 0 && !e.dead && !(e.thermT > G.t)) { // Thermal Shock (Ember & Rime): fire meets ice, the monster bursts in steam
    e.thermT = G.t + 1.2; e.chill = 0;
    blast(e.x, e.y, 26, Math.round(s.thermal * Math.max(A('ember'), A('frost'))), 'ember', { kb: 160, shake: 1.2, hitstop: 0.04 });
    spark(e.x, e.y, e.h / 2, '#f4fbff', 14, 120, 0.6); addText(e.x, e.y - e.h - 14, 'STEAM', '#f4fbff'); sfx.bubble();
  }
  if (big) {
    if (s.deepFreeze && e.chill > 0 && !e.dead) freeze(e, s.deepFreeze);
    if (s.chain) zapFrom(e, Math.round(s.chain), Math.round(6 * A('storm')));
    if (s.firePatch) hazard(e.x, e.y, 18, 'ember', s.firePatch, Math.round(3 * A('ember')));
    if (s.icicles) iceShards(G.player, Math.round(s.icicles), Math.round(5 * A('frost')));
    if (s.motes) motes(e.x, e.y - 6, Math.round(s.motes), Math.round(5 * A('moon')));
    if (s.cyclone) cyclone(e.x, e.y, Math.round(s.cyclone * A('gale')));
    if (s.fissure) fissure(G.player, G.player.aim, 5, Math.round(s.fissure * A('stone')));
    if (s.pushRing) { ring(e.x, e.y, '#ffffff', 2, 34, 0.25); for (const o of enemiesIn(e.x, e.y, 34)) if (o !== e) o.hurt(Math.round(s.pushRing), o.x - e.x, o.y - e.y, 320, false); }
  }
  if (big && s.quake) { blast(e.x, e.y, 24, Math.round(s.quake * A('stone')), 'stone', { kb: 80, stun: 0.35, shake: 1.2, hitstop: 0.03 }); dust(e.x, e.y, 8, '#a8865c'); }
}
// ---- bigger element effects from forge upgrades
// A patch of element on the ground that hurts enemies standing in it (fire trail, venom cloud...).
function hazard(x, y, r, el, dur, dmg) {
  if (el === 'venom' && PT.cloudUp) { r *= 1 + PT.cloudUp; dur *= 1 + PT.cloudUp; } // Pestilence
  const c = ELEMENTS[el];
  const spots = Array.from({ length: Math.max(2, Math.round(r / (el === 'ember' ? 3.5 : 4))) }, () => { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * 0.75; return { x: Math.cos(a) * r * d, y: Math.sin(a) * r * d * 0.5, ph: rand(0, 10), s: rand(0.7, 1.2) }; });
  spell({ layer: 'ground', x, y, every: 0, spots, r, el, dur,
    update(dt) {
      if (this.t > dur) return false;
      if ((this.every -= dt) <= 0) {
        this.every = 0.4;
        for (const e of enemiesIn(x, y, r)) {
          if ((e['hz_' + el] || 0) > G.t) continue; // overlapping patches don't stack
          e['hz_' + el] = G.t + 0.38;
          tick(e, dmg, c.light); if (el === 'ember') burn(e, 1.5); if (el === 'frost') chill(e, 1.5); if (el === 'venom') poison(e, 2); }
      }
      if (Math.random() < 0.12) particle(x + rand(-r, r) * 0.6, y + rand(-r, r) * 0.3, 2, Math.random() < 0.5 ? c.mid : c.light, { vz: rand(8, 24), grav: el === 'ember' ? -20 : 10, life: 0.4 });
    },
    draw(ctx) { drawHazard(ctx, this); }, stand() { return hazardStands(this); },
    light() { return el === 'ember' ? [x, y, r * 2, 0.8, c.mid, 0.25] : null; } });
}
// ---- Lingering ground effects, drawn as little animated pixel sprites instead of flat circles.
const HZ = {
  ember: { scorch: '#2a120c', glow: '#a3301d' },
  frost: { sheet: '#7fc8e8', sheetHi: '#c4f5ff', deep: '#1d6fa3' },
  venom: { sludge: '#2f6e1c', mid: '#4f9a2a', hi: '#9fe05a', deep: '#1c4212' },
};
function hazardStands(h) {
  if (!FA.on || (h.el !== 'ember' && h.el !== 'frost')) return [];
  const fade = Math.min(1, (h.dur - h.t) / 0.5, h.t / 0.12), x = Math.round(h.x), y = Math.round(h.y), r = h.r, E = ELEMENTS[h.el];
  if (h.el === 'ember') { // flares up, then dies down to low flames, so it never hides a fight
    const tall = 4.5 + 9 * Math.pow(Math.max(0, 1 - h.t / 0.55), 1.5), few = h.t > 0.45 && h.spots.length > 3 ? h.spots.filter((_, i) => i % 2 === 0) : h.spots;
    return few.map(s => ({ x: x + s.x, y: y + s.y + 1, draw: c => flameAt(c, x + s.x, y + s.y + 1, tall * s.s * fade, E, s.ph) }));
  }
  const few = h.spots.length > 5 ? h.spots.filter((_, i) => i % 2 === 0) : h.spots;
  return few.map(s => ({ x: x + s.x, y: y + s.y + 1, draw: c => fxAt(c, 'icespike', E, Math.min(4, h.t * 24), x + s.x, y + s.y + 1, { s: 0.24 * s.s + 0.05, a: fade, flip: s.ph > 5 }) }));
}
function drawHazard(ctx, h) {
  const left = h.dur - h.t, fade = Math.min(1, left / 0.5, h.t / 0.12), x = Math.round(h.x), y = Math.round(h.y), r = h.r;
  if (FA.on) {
    const E = ELEMENTS[h.el];
    if (h.el === 'ember') {
      burntFloor(ctx, x, y, r, 0.85 * fade, E, h.x);
    } else if (h.el === 'frost') {
      fxLoop(ctx, 'lava', { dark: '#174a72', mid: '#5fb8de', light: '#d8f6ff' }, x, y, { s: r / 28, sy: 0.5, a: 0.55 * fade, fps: 3 });
      fxLoop(ctx, 'mist', E, x, y, { s: r / 48, a: 0.35 * fade, ph: h.x, fps: 7 });
    } else if (h.el === 'venom') {
      fxLoop(ctx, 'lava', { dark: '#17380f', mid: '#4f9a2a', light: '#b6f06a' }, x, y, { s: r / 28, sy: 0.55, a: 0.9 * fade, ph: h.x, fps: 9 });
      fxLoop(ctx, 'bubbles', E, x, y + 2, { s: r / 26, sy: 0.6, a: fade, ph: h.y });
    } else {
      fxLoop(ctx, 'sigil', E, x, y, { s: r / 30, sy: 0.5, a: 0.6 * fade }); fxLoop(ctx, h.el === 'storm' ? 'arcs' : h.el === 'gale' ? 'wind' : 'twinkle', E, x, y - 3, { s: r / 28, sy: 0.7, a: fade, ph: h.x });
    }
    return;
  }
  if (h.el === 'ember') {
    // scorched ground with a glowing rim of embers
    ctx.globalAlpha = 0.55 * fade; ctx.fillStyle = HZ.ember.scorch; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.5, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.35 * fade; ctx.fillStyle = HZ.ember.glow; ctx.beginPath(); ctx.ellipse(x, y, r * 0.7, r * 0.33, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    for (const s of h.spots) { // flickering pixel flames
      const fx = Math.round(x + s.x), fy = Math.round(y + s.y), flick = Math.sin(G.t * 16 + s.ph) * 0.5 + Math.sin(G.t * 23 + s.ph * 2) * 0.5;
      const hgt = Math.max(2, Math.round((7 + flick * 2.5) * s.s * fade)), lean = Math.sin(G.t * 7 + s.ph) * 1.2;
      // teardrop flame, row by row: wide hot base, tapering, leaning tip; red rim, orange body, yellow core
      for (let i = 0; i < hgt; i++) {
        const k = i / hgt, w = k < 0.35 ? 2 : k < 0.7 ? 1 : 0, ox = Math.round(fx + lean * k * k);
        ctx.fillStyle = '#c23a1d'; ctx.fillRect(ox - w - 1, fy - i, w * 2 + 3, 1);
        ctx.fillStyle = '#f07a2a'; ctx.fillRect(ox - w, fy - i, w * 2 + 1, 1);
        if (k < 0.55) { ctx.fillStyle = k < 0.2 ? '#fff1b8' : '#ffd36a'; ctx.fillRect(ox - (w > 1 ? 1 : 0), fy - i, w > 1 ? 3 : 1, 1); }
      }
      ctx.fillStyle = '#ff9a3a'; ctx.fillRect(Math.round(fx + lean), fy - hgt - 1, 1, 1); // licking tip
    }
  } else if (h.el === 'frost') {
    // a sheet of ice with cracks, crystal shards sticking up and twinkles
    ctx.globalAlpha = 0.45 * fade; ctx.fillStyle = HZ.frost.sheet; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.5, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.6 * fade; ctx.fillStyle = HZ.frost.sheetHi; ctx.beginPath(); ctx.ellipse(x - r * 0.2, y - r * 0.1, r * 0.45, r * 0.18, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.7 * fade; ctx.fillStyle = HZ.frost.deep;
    for (const s of h.spots) ctx.fillRect(Math.round(x + s.x * 0.6), Math.round(y + s.y * 0.6), Math.round(3 * s.s), 1); // cracks
    ctx.globalAlpha = fade;
    for (const s of h.spots) {
      const sx = Math.round(x + s.x), sy = Math.round(y + s.y), hg = Math.round(3 + 3 * s.s);
      ctx.fillStyle = '#1b1626'; ctx.fillRect(sx - 2, sy - hg, 4, hg + 1); ctx.fillRect(sx - 1, sy - hg - 1, 2, 1);
      ctx.fillStyle = '#45c3ee'; ctx.fillRect(sx - 1, sy - hg + 1, 2, hg - 1);
      ctx.fillStyle = '#c4f5ff'; ctx.fillRect(sx - 1, sy - hg, 1, hg);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(sx - 1, sy - hg, 1, 1);
      if (Math.sin(G.t * 5 + s.ph * 3) > 0.92) { ctx.fillRect(sx + 2, sy - hg - 2, 1, 3); ctx.fillRect(sx + 1, sy - hg - 1, 3, 1); } // twinkle
    }
  } else if (h.el === 'venom') {
    // bubbling toxic sludge: lumpy pool, shiny highlights, bubbles that swell and pop
    ctx.globalAlpha = 0.8 * fade;
    ctx.fillStyle = HZ.venom.deep; ctx.beginPath(); ctx.ellipse(x, y + 1, r, r * 0.5, 0, 0, TAU); ctx.fill();
    for (const s of h.spots) { ctx.fillStyle = HZ.venom.sludge; ctx.beginPath(); ctx.ellipse(x + s.x * 0.8, y + s.y * 0.8, r * 0.4 * s.s, r * 0.2 * s.s, 0, 0, TAU); ctx.fill(); }
    ctx.fillStyle = HZ.venom.mid; ctx.beginPath(); ctx.ellipse(x, y, r * 0.75, r * 0.34, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = HZ.venom.hi; ctx.fillRect(Math.round(x - r * 0.4), Math.round(y - r * 0.15), Math.round(r * 0.3), 1); ctx.fillRect(Math.round(x + r * 0.1), Math.round(y + r * 0.08), 2, 1);
    ctx.globalAlpha = fade;
    for (const s of h.spots) {
      const cyc = (G.t * 1.3 + s.ph) % 1.6;
      if (cyc > 1.1) continue;
      const bx = Math.round(x + s.x * 0.7), by = Math.round(y + s.y * 0.7), br = Math.round(1 + cyc * 2.2 * s.s);
      if (cyc > 1.0) { ctx.fillStyle = HZ.venom.hi; ctx.fillRect(bx - br - 1, by - br, 1, 1); ctx.fillRect(bx + br + 1, by - br, 1, 1); ctx.fillRect(bx, by - br * 2 - 1, 1, 1); continue; } // pop!
      ctx.fillStyle = '#1b1626'; ctx.beginPath(); ctx.arc(bx, by - br, br + 1, 0, TAU); ctx.fill();
      ctx.fillStyle = HZ.venom.mid; ctx.beginPath(); ctx.arc(bx, by - br, br, 0, TAU); ctx.fill();
      ctx.fillStyle = HZ.venom.hi; ctx.fillRect(bx - Math.ceil(br / 2), by - br - Math.ceil(br / 2), 1, 1);
    }
  } else if (h.el === 'moon') {
    // a pool of starlight: a faint violet glow with stars twinkling in it
    ctx.globalAlpha = 0.3 * fade; ctx.fillStyle = '#4b3f8f'; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.5, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.35 * fade; ctx.fillStyle = '#a9a2ff'; ctx.beginPath(); ctx.ellipse(x, y, r * 0.55, r * 0.26, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = fade;
    h.spots.forEach((s, i) => { if ((G.t * 1.5 + i * 0.37) % 1 < 0.5) { ctx.fillStyle = i % 2 ? '#f1efff' : '#ffffff'; ctx.fillRect(Math.round(x + s.x * 0.7), Math.round(y + s.y * 0.7), 1, 1); } });
  }
  ctx.globalAlpha = 1;
}

// Homing moon motes.
function motes(x, y, n, dmg) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU);
    spell({ x, y, z: 12, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90,
      update(dt) {
        if (this.t > 2.5) return false;
        let T = null, bd = 1e9;
        for (const e of alive()) { const d = dist(this.x, this.y, e.x, e.y); if (d < bd) { bd = d; T = e; } }
        if (T && this.t > 0.15) { const dx = T.x - this.x, dy = T.y - this.y, l = Math.hypot(dx, dy) || 1; this.vx += dx / l * 900 * dt; this.vy += dy / l * 900 * dt; }
        const sp = Math.hypot(this.vx, this.vy); if (sp > 220) { this.vx *= 220 / sp; this.vy *= 220 / sp; }
        this.x += this.vx * dt; this.y += this.vy * dt;
        if (Math.random() < 0.6) particle(this.x, this.y, this.z, '#a9a2ff', { vz: 0, grav: 0, life: 0.25 });
        if (T && bd < T.r + 4) { const w = elNow; elNow = 'moon'; strike(T, dmg, this.vx, this.vy, 60, false); elNow = w; spark(this.x, this.y, this.z, '#f1efff', 6, 80); return false; }
      },
      draw(ctx) { if (fxLoop(ctx, 'orb', ELEMENTS.moon, this.x, this.y - this.z, { s: 0.45, rot: Math.atan2(this.vy, this.vx), fps: 18 })) return; ctx.fillStyle = '#f1efff'; ctx.fillRect(Math.round(this.x) - 1, Math.round(this.y - this.z) - 1, 3, 3); ctx.fillStyle = '#a9a2ff'; ctx.fillRect(Math.round(this.x), Math.round(this.y - this.z), 1, 1); },
      light() { return [this.x, this.y - this.z, 18, 0.7, '#a9a2ff', 0.35]; } });
  }
}
// A little whirlwind that pulls enemies in.
function cyclone(x, y, dmg) {
  const c = ELEMENTS.gale;
  spell({ layer: 'ground', x, y, every: 0,
    update(dt) {
      if (this.t > 1.6) return false;
      for (const e of enemiesIn(x, y, 55)) { e.x += (x - e.x) * dt * 2.2; e.y += (y - e.y) * dt * 2.2; }
      if ((this.every -= dt) <= 0) { this.every = 0.35; for (const e of enemiesIn(x, y, 22)) strike(e, dmg, e.x - x, e.y - y, 0, false, 0.15); }
      particle(x + rand(-14, 14), y + rand(-6, 6), rand(0, 20), Math.random() < 0.5 ? c.light : c.mid, { vx: rand(-60, 60), vy: rand(-20, 20), vz: rand(10, 40), grav: 0, life: 0.3 });
    },
    stand() { return [{ x, y, w: 22, draw: c => this.show(c) }]; },
    show(ctx) {
      const a = Math.min(1, (1.6 - this.t) / 0.3, this.t / 0.15);
      if (FA.on) { drawTwister(ctx, x, y, this.t, a, 0.9); return; }
      // dust swirl on the ground
      ctx.globalAlpha = 0.35 * a; ctx.fillStyle = '#5a6a6a'; ctx.beginPath(); ctx.ellipse(x, y, 16, 6, 0, 0, TAU); ctx.fill();
      // funnel: rings widen as they go up, each spinning; drawn back half then front half
      for (let i = 0; i < 7; i++) {
        const R = 4 + i * 2.6, cy = y - 2 - i * 4.2, sway = Math.sin(this.t * 6 + i * 0.6) * i * 0.6, s = this.t * (14 - i);
        ctx.globalAlpha = (0.55 + i * 0.05) * a; ctx.lineWidth = 2; ctx.strokeStyle = '#3f8a7c';
        ctx.beginPath(); ctx.ellipse(x + sway, cy, R, R * 0.35, 0, s, s + 3.6); ctx.stroke();
        ctx.lineWidth = 1; ctx.strokeStyle = i % 2 ? c.mid : c.light;
        ctx.beginPath(); ctx.ellipse(x + sway, cy, R, R * 0.35, 0, s + 0.4, s + 3.2); ctx.stroke();
      }
      // debris caught in the wind
      ctx.globalAlpha = a;
      for (let i = 0; i < 6; i++) {
        const an = this.t * 9 + i * 1.05, hgt = 4 + (i * 5) % 24, R = 5 + hgt * 0.55;
        ctx.fillStyle = i % 2 ? '#8c7f78' : '#eafffa'; ctx.fillRect(Math.round(x + Math.cos(an) * R), Math.round(y - hgt + Math.sin(an) * R * 0.3), i % 3 ? 1 : 2, 1);
      }
      ctx.globalAlpha = 1;
    } });
}
// A bigger whirlwind for the Tornado rune (same look as cyclone(), scaled).
function drawTwister(ctx, x, y, t, a, sc) {
  const c = ELEMENTS.gale;
  if (FA.on) { // a painted funnel: coils of wind, wider toward the top, with dust boiling at its foot
    const q = shades(c);
    fxLoop(ctx, 'mist', { dark: '#3a4a4a', mid: '#6f8583', light: '#a8bdb8' }, x, y + 2, { s: 0.45 * sc, sy: 0.6, a: 0.8 * a });
    for (let i = 0; i < 11; i++) {
      const R = (3 + i * 1.9) * sc, cy = y - 1 - i * 3.2 * sc, X = x + Math.sin(t * 6 + i * 0.5) * i * 0.5, s = t * (13 - i * 0.6) + i;
      pixRing(ctx, X, cy + 1, R, R * 0.34, q[0], 0.55 * a, 3, 2, s); pixRing(ctx, X, cy, R, R * 0.34, q[1], 0.8 * a, 2, 1, s + 0.5); pixRing(ctx, X, cy - 1, R * 0.94, R * 0.32, i % 3 ? q[2] : '#ffffff', a, 1, 1, s + 1.1);
    }
    for (let i = 0; i < 6; i++) { const an = t * 9 + i * 1.05, h = (4 + (i * 7) % 30) * sc, R = 6 + h * 0.6; itemAt(ctx, i % 2 ? 'petal' : 'rock', x + Math.cos(an) * R, y - h + Math.sin(an) * R * 0.3, { s: 0.3, rot: an * 2, a }); }
    return;
  }
  ctx.globalAlpha = 0.35 * a; ctx.fillStyle = '#5a6a6a'; ctx.beginPath(); ctx.ellipse(x, y, 16 * sc, 6 * sc, 0, 0, TAU); ctx.fill();
  for (let i = 0; i < 8; i++) {
    const R = (4 + i * 2.6) * sc, cy = y - 2 - i * 4.2 * sc, sway = Math.sin(t * 6 + i * 0.6) * i * 0.6, s = t * (14 - i);
    ctx.globalAlpha = (0.55 + i * 0.05) * a; ctx.lineWidth = 2; ctx.strokeStyle = '#3f8a7c';
    ctx.beginPath(); ctx.ellipse(x + sway, cy, R, R * 0.35, 0, s, s + 3.6); ctx.stroke();
    ctx.lineWidth = 1; ctx.strokeStyle = i % 2 ? c.mid : c.light;
    ctx.beginPath(); ctx.ellipse(x + sway, cy, R, R * 0.35, 0, s + 0.4, s + 3.2); ctx.stroke();
  }
  ctx.globalAlpha = a;
  for (let i = 0; i < 8; i++) {
    const an = t * 9 + i * 0.8, hgt = (4 + (i * 5) % 30) * sc, R = 5 + hgt * 0.55;
    ctx.fillStyle = i % 2 ? '#8c7f78' : '#eafffa'; ctx.fillRect(Math.round(x + Math.cos(an) * R), Math.round(y - hgt + Math.sin(an) * R * 0.3), i % 3 ? 1 : 2, 1);
  }
  ctx.globalAlpha = 1;
}
// A rolling boulder (cracks turn as it rolls) and a little rock (Granite Shell).
function drawBoulder(ctx, x, y, R, rot) {
  const cx = Math.round(x), cy = Math.round(y - R);
  ctx.globalAlpha = 0.35; ctx.fillStyle = '#0b0910'; ctx.beginPath(); ctx.ellipse(cx, Math.round(y), R, R * 0.4, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  if (itemAt(ctx, 'boulder2', cx, cy, { fit: 1, s: (R * 2 + 2) / 16, rot: Math.round(rot * 2.5) / 2.5, dye: '#a8865c', dyeA: 0.45 })) return;
  ctx.fillStyle = '#1b1626'; ctx.beginPath(); ctx.arc(cx, cy, R + 1, 0, TAU); ctx.fill();
  ctx.fillStyle = '#7a6448'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
  ctx.fillStyle = '#a8865c'; ctx.beginPath(); ctx.arc(cx - 1, cy - 1, R - 2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e6d0a6'; ctx.beginPath(); ctx.arc(cx - R * 0.35, cy - R * 0.4, R * 0.28, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) { const a = rot + i * 2.1; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * 0.2, cy + Math.sin(a) * R * 0.2); ctx.lineTo(cx + Math.cos(a + 0.3) * R * 0.85, cy + Math.sin(a + 0.3) * R * 0.85); ctx.stroke(); }
}
function drawRock(ctx, x, y) {
  x = Math.round(x); y = Math.round(y);
  if (itemAt(ctx, 'boulder2', x, y, { s: 0.65, rot: G.t * 4, dye: '#a8865c', dyeA: 0.45 })) return;
  ctx.fillStyle = '#1b1626'; ctx.fillRect(x - 3, y - 3, 7, 6);
  ctx.fillStyle = '#7a6448'; ctx.fillRect(x - 2, y - 2, 5, 4);
  ctx.fillStyle = '#a8865c'; ctx.fillRect(x - 2, y - 2, 4, 2);
  ctx.fillStyle = '#e6d0a6'; ctx.fillRect(x - 2, y - 2, 1, 1);
}
// A crack that runs along the ground, bursting under enemies.
function fissure(p, ang, n, dmg) {
  spell({ layer: 'ground', k: 0,
    update() {
      while (this.k < n && this.t >= this.k * 0.06) {
        this.k++;
        const x = p.x + Math.cos(ang) * this.k * 18, y = p.y + Math.sin(ang) * this.k * 14;
        if (x < ROOM.x0 || x > ROOM.x1 || y < ROOM.y0 || y > ROOM.y1) { this.k = n; break; }
        blast(x, y, 13, dmg, 'stone', { kb: 140, stun: 0.4, shake: 0.5, hitstop: 0.02 }); dust(x, y, 4, '#a8865c');
      }
      return this.k < n;
    } });
}
function iceShards(p, n, dmg) {
  if (PT.icicleUp) { n += 1; dmg = Math.round(dmg * (1 + PT.icicleUp)); } // Shardstorm
  for (let i = 0; i < n; i++) {
    const a = p.aim + (i - (n - 1) / 2) * 0.22;
    const m = missile(p, { el: 'frost', speed: 320, r: 4, life: 0.55,
      onHit(e) { strike(e, dmg, this.vx, this.vy, 100, false); chill(e, 2); return 'stop'; },
      draw(ctx) { if (itemAt(ctx, 'shard', this.x, this.y - this.z, { rot: this.ang, s: 0.85 })) return; const l = 6, cs = Math.cos(this.ang), sn = Math.sin(this.ang), x = this.x, y = this.y - this.z;
        for (const [col, w] of [['#1d6fa3', 3], ['#c4f5ff', 1]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x - cs * l, y - sn * l); ctx.lineTo(x + cs * l, y + sn * l); ctx.stroke(); } } });
    m.ang = a; m.vx = Math.cos(a) * 320; m.vy = Math.sin(a) * 320;
  }
}
function skyBolt(x, y, dmg) {
  sfx.zap(true);
  spell({ update() { return this.t < (FA.on ? 0.45 : 0.18); }, draw(ctx) { if (fxOnce(ctx, 'bolt', ELEMENTS.storm, this.t / 0.45, x, y, { s: 0.85, flip: x % 2 > 1 })) return; drawBolt(ctx, [[x + rand(-6, 6), y - 90], [x, y - 8]], 'storm', 1); } });
  const up = 1 + (PT.boltUp || 0); // Thunderhead
  boltNow = true; blast(x, y, 30 * up, Math.round(dmg * up), 'storm', { kb: 120, stun: 0.4, shake: 1.5, hitstop: 0.04 }); boltNow = false; // (a bolt's kills don't call more bolts)
}

// Things that happen when a weapon hit kills an enemy.
export function weaponKill(e, s) {
  const att = armorStats().attune, A = el => 1 + (att[el] || 0);
  if (s.emberKill) { blast(e.x, e.y, 30, Math.round(s.emberKill * A('ember')), 'ember', { kb: 180, burn: 2.5, shake: 1.2, hitstop: 0.03 }); sfx.fire(); }
  if (s.thunderKill) skyBolt(e.x, e.y, Math.round(s.thunderKill * A('storm')));
  if (s.plague && e.poison > 0) {
    hazard(e.x, e.y, 26, 'venom', 3, Math.max(1, Math.round(s.plague * A('venom'))));
    for (const o of enemiesIn(e.x, e.y, 34)) poison(o, 4);
    ring(e.x, e.y, '#86d84a', 2, 30, 0.35);
  }
}

// Things that happen when you dash, from armor upgrades: element trails, bursts at the start or end.
export function dashEffects(p, phase) {
  const st = armorStats();
  if (phase === 'tick') {
    p.trailT = (p.trailT || 0) - 1 / 60;
    if (p.trailT <= 0) { p.trailT = 0.045; for (const [el, v] of Object.entries(st.trail)) hazard(p.x, p.y, 10, el, 2.2, Math.max(1, Math.round(v))); }
  }
  if (phase === 'start' && st.dashGust) {
    ring(p.x, p.y, '#86e3d2', 3, 40, 0.3);
    for (const e of enemiesIn(p.x, p.y, 40)) strike(e, Math.round(st.dashGust), e.x - p.x, e.y - p.y, 420, false);
  }
  if (phase === 'end') {
    if (st.dashZap) { zapFrom({ x: p.x, y: p.y, z: 0, h: 16 }, 3, Math.round(st.dashZap)); ring(p.x, p.y, '#f2d43a', 2, 20, 0.2); }
    if (st.dashQuake) { blast(p.x, p.y, 34, Math.round(st.dashQuake), 'stone', { kb: 160, stun: 0.5, shake: 1.2, hitstop: 0.03 }); dust(p.x, p.y, 8, '#a8865c'); }
  }
}

// Armor "Shell" upgrades: when you get hit, burst back at enemies near you.
export function retaliate(p) {
  const st = armorStats();
  for (const [el, v0] of Object.entries(st.shell)) {
    const v = Math.round(v0 * (1 + (st.attune[el] || 0))), c = ELEMENTS[el];
    ring(p.x, p.y, c.mid, 4, 46, 0.3); spark(p.x, p.y, 10, c.light, 12, 110);
    for (const e of enemiesIn(p.x, p.y, 46)) {
      strike(e, el === 'storm' ? Math.round(v * 1.5) : v, e.x - p.x, e.y - p.y, el === 'gale' ? 450 : 140, false, el === 'stone' || el === 'moon' ? 0.6 : 0);
      if (el === 'ember') burn(e, 2.5);
      if (el === 'frost') chill(e, 3);
      if (el === 'venom') poison(e, 3);
    }
  }
}

// ---------------- casting
export const RUNE_SLOTS = { rune1: 'Right click', rune2: 'E' };
export function runeIn(slot) {
  const it = itemOf(slot), r = it && RUNES[it.type.slice(5)];
  if (!r) return null;
  const tier = it.tier || 1;
  return Object.assign(Object.create(r), { tier, name: runeTierName(r.key, tier) });
}
export const runeTierName = (key, tier = 1) => RUNE_TIERS[key][tier - 1][0];

// Try to cast the rune in `slot`. Returns true if something was cast.
export function castRune(p, slot) {
  const r = runeIn(slot);
  if (!r) { if (!p.noRuneWarn) { addText(p.x, p.y - 34, 'NO RUNE', '#857d97'); p.noRuneWarn = 0.6; } return true; }
  if (p.runeCd[slot] > 0) return false;
  const c = ELEMENTS[r.el];
  p.action = null; p.blocking = false;
  p.lookAng = p.aim;
  if (Math.abs(Math.cos(p.aim)) > 0.1) p.face = Math.cos(p.aim) > 0 ? 1 : -1;
  p.castT = 0.2; p.castColor = c.mid;
  if (FA.on) spell({ layer: 'ground', ctx: PLAIN, update() { return this.t < 0.4; }, draw(ctx) { fxLoop(ctx, 'sigil', c, p.x, p.y, { s: 0.45 + 0.13 * r.tier, sy: 0.55, a: 1.4 - this.t / 0.3, fps: 24 }); } }); // a rune lights up under your feet
  ring(p.cx + Math.cos(p.aim) * 8, p.cy + Math.sin(p.aim) * 6, c.light, 1, 10, 0.18);
  { // cast punch: recoil kick away from the aim, a burst at your hand, (all bigger at higher tiers)
    const t = r.tier, hx = p.cx + Math.cos(p.aim) * 9, hy = p.cy + Math.sin(p.aim) * 6;
    G.kickX -= Math.cos(p.aim) * (1.5 + t); G.kickY -= Math.sin(p.aim) * (1 + t * 0.7);
    shake(0.6 + 0.5 * t); sfx.runeCast(t);
    if (!FA.on) ring(hx, hy, '#ffffff', 2, 8 + t * 5, 0.14); if (t >= 2 && !FA.on) ring(p.x, p.y, c.mid, 4, 18 + t * 6, 0.25);
    for (let i = 0; i < 5 + t * 3; i++) { const a = p.aim + rand(-0.9, 0.9), s = rand(60, 140); G.particles.push({ x: hx, y: hy + 12, z: 12, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: rand(-20, 30), grav: 120, life: 0.2, max: 0.2, color: i % 2 ? c.light : '#ffffff', size: 1 }); }
    screenFlash(c.light, 0.03 + 0.03 * t);
  }
  // forge upgrades on this rune + armor attuned to its element
  const u = upgradeStats(itemOf(slot)), st = armorStats(), ti = r.tier - 1, tsk = treeStats();
  T = r.tier;
  active = {
    mul: (1 + (u.dmg || 0) + (st.attune[r.el] || 0) + (u.extra_moon || 0) + (tsk.runeDmg || 0) + (tsk['rune_' + r.el] || 0)) * TIER_MUL[ti], area: (1 + (u.area || 0)) * TIER_AREA[ti],
    extra: { burn: u.extra_ember, chill: u.extra_frost, poison: u.extra_venom, stun: (u.extra_storm || 0) + (u.extra_stone || 0) + (u.stagger || 0), kb: u.extra_gale },
    siphon: u.siphon || 0, rune: true, tier: r.tier, el: r.el,
  };
  const override = r.cast(p);
  if ((u.twin || st.twin) && Math.random() < (u.twin || 0) + (st.twin || 0)) { // Twin Cast: the rune fires a second time
    const ctx2 = active;
    const T2 = T;
    spell({ update() { if (this.t < 0.25) return true; active = ctx2; T = T2; r.cast(p); T = 1; active = this.ctx; addText(p.x, p.y - 34, 'TWIN', ELEMENTS[r.el].light); return false; } });
  }
  active = PLAIN; T = 1;
  const cd = (override ?? r.cd) * TIER_CD[ti] * (1 - st.cdr) * (1 - Math.min(0.5, u.cdr || 0)); // mystic gear / Quickened shorten cooldowns
  p.runeCd[slot] = cd; p.runeMax[slot] = cd;
  if (st.castHeal && !G.isClient?.() && G.depth && p.hp < p.maxHp && !(p.castAt > G.t) && G.enemies.some(e => !e.dead && !e.prop)) { p.castAt = G.t + 5; p.heal(st.castHeal); } // (once every 5 seconds, only in a fight)
  if (u.refund && Math.random() < u.refund) { p.runeCd[slot] = 0.4; addText(p.x, p.y - 34, 'ECHO', c.light); } // Echo: sometimes no cooldown
  return true;
}

// ---------------- per-frame
export function updateSpells(dt) {
  for (const s of G.spells) {
    s.t += dt;
    const run = () => { active = s.ctx || PLAIN; if (s.update(dt) === false) { s.dead = true; s.end?.(); } };
    const go = () => { if (s.kid != null && G.ctxRun && G.knightByKid?.(s.kid)) G.ctxRun(s.kid, run, { origin: !s.rune, diff: true }); else run(); }; // another knight's rune
    if (s.ghost && G.ghostScope) G.ghostScope(go); else if (s.fwd && G.fwdScope) G.fwdScope(go); else if (s.rune && G.runeScope) G.runeScope(go); else go(); // (every browser runs its own copy, see net.js)
  }
  active = PLAIN;
  G.spells = G.spells.filter(s => !s.dead);

  // statuses on enemies
  refreshPT();
  for (const e of G.enemies) {
    if (e.dead && e.kind !== 'spar') continue; // (the host's own stand-in in the sparring ring burns too)
    if (e.burn > 0) {
      e.burn -= dt; e.burnTick = (e.burnTick ?? 0.5) - dt;
      if (e.burnTick <= 0) {
        e.burnTick = 0.5; tick(e, Math.round(2 * (1 + (PT.burnHurt || 0))), '#ffb36b'); // Kindling
        if (PT.fireSpread && !e.dead && Math.random() < 0.4) { // Spreading Flames: catches the nearest monster that isn't burning yet
          const o = alive().find(o => o !== e && !o.prop && !(o.burn > 0) && dist(o.x, o.y, e.x, e.y) < e.r + o.r + 14);
          if (o) { o.burn = 2; spark(o.x, o.y, o.h / 2, '#f07a2a', 5, 60); }
        }
      }
      if (Math.random() < 0.35) particle(e.x + rand(-e.r, e.r), e.y, e.z + rand(2, e.h), Math.random() < 0.5 ? '#f07a2a' : '#ffd98a', { vz: rand(20, 40), grav: -10, life: 0.45 });
    }
    if (e.chill > 0) {
      e.chill -= dt;
      if (Math.random() < 0.15) particle(e.x + rand(-e.r, e.r), e.y, e.z + rand(2, e.h), '#c4f5ff', { vz: -10, grav: 20, life: 0.5 });
    }
    if (e.frozen > 0) e.frozen -= dt;
    if (e.bleed > 0) {
      e.bleed -= dt; e.bleedTick = (e.bleedTick ?? 0.5) - dt;
      if (e.bleedTick <= 0) { e.bleedTick = 0.5; tick(e, e.bleedDmg || 2, '#ff6b6b'); }
      if (Math.random() < 0.25) particle(e.x + rand(-e.r, e.r), e.y, e.z + rand(2, e.h), Math.random() < 0.5 ? '#d8463c' : '#8e2630', { vz: 0, grav: 60, life: 0.4 });
    }
    if (e.poison > 0) {
      e.poison -= dt; e.poisonTick = (e.poisonTick ?? 0.5) - dt;
      if (e.poisonTick <= 0) { e.poisonTick = PT.poisonUp ? 0.35 : 0.5; tick(e, 2 + (e.pStack || 0), '#c9ff8a'); }
      if (e.poison <= 0) e.pStack = 0;
      if (Math.random() < 0.25) particle(e.x + rand(-e.r, e.r), e.y, e.z + rand(2, e.h), Math.random() < 0.5 ? '#86d84a' : '#2f7a1f', { vz: rand(5, 15), grav: -5, life: 0.5 });
    }
  }
}
export function drawSpells(ctx, layer) {
  for (const s of G.spells) if (s.layer === layer && s.draw) s.draw(ctx);
}
export function spellLights() {
  const out = [];
  for (const s of G.spells) if (s.light) { const l = s.light(); if (l && l[2] > 0) out.push(l); }
  return out;
}

// ---------------- rune stone icons (40x40): a carved stone with the skill's glyph glowing on it
const GLYPHS = {
  ember_nova:      ['x...x...x', '.x..x..x.', '..xxxxx..', '..x...x..', 'xxx...xxx', '..x...x..', '..xxxxx..', '.x..x..x.', 'x...x...x'],
  firebolt:        ['....x....', '...xx....', '...xxx...', '..xxx.x..', '..xx..x..', '.xx...xx.', '.x.....x.', '.xx...xx.', '..xxxxx..'],
  frost_lance:     ['....x....', '...xxx...', '..x.x.x..', '....x....', '....x....', '..x.x.x..', '...xxx...', '....x....', '....x....'],
  frost_nova:      ['....x....', '.x..x..x.', '..x.x.x..', '...xxx...', 'xxxxxxxxx', '...xxx...', '..x.x.x..', '.x..x..x.', '....x....'],
  chain_lightning: ['.....xx..', '....xx...', '...xx....', '..xxxxxx.', '.....xx..', '....xx...', '...xx....', '..xx.....', '.xx......'],
  storm_call:      ['..xxx....', '.x...xx..', 'x......x.', 'xxxxxxxxx', '....xx...', '...xx....', '..xxxx...', '....xx...', '...x.....'],
  moonblink:       ['...xxx...', '.xx......', '.x.......', 'x....x...', 'x...xxxxx', 'x....x...', '.x.......', '.xx......', '...xxx...'],
  starfall:        ['....x....', '....x....', '...xxx...', 'xxxxxxxxx', '.xxxxxxx.', '..xxxxx..', '..xx.xx..', '.xx...xx.', '.x.....x.'],
  lunar_blades:    ['..xxx....', '.x...x...', '.....x.x.', 'x...x...x', 'x..x.x..x', 'x...x...x', '.x.x.....', '...x...x.', '....xxx..'],
  gale_burst:      ['.....xx..', 'xxxxx..x.', '.......x.', 'xxxxxxx..', '.........', 'xxxxxxxx.', '........x', 'xxxx...x.', '....xxx..'],
  venom_cloud:     ['....x....', '...xxx...', '..xx.xx..', '.xx...xx.', '.x.....x.', '.xx...xx.', '..xxxxx..', 'x.......x', '.x..x..x.'],
  stone_spikes:    ['.........', '....x....', '....x....', '...xxx...', '.x.xxx.x.', '.x.xxx.x.', 'xxxxxxxxx', 'x.......x', 'xxxxxxxxx'],
  flame_wall:      ['.x...x...', '.x..xx..x', 'xx..x.x.x', 'x.xx..xxx', 'x..x...x.', '.xx.x.xx.', '.........', 'xxxxxxxxx', 'x.x.x.x.x'],
  blizzard:        ['x.......x', '..x.x.x..', '.x.xxx.x.', '..xx.xx..', '.xx...xx.', '..xx.xx..', '.x.xxx.x.', '..x.x.x..', 'x.......x'],
  bolt_step:       ['......x..', '.....xx..', 'xxx.xxxxx', '...xxxx..', '..xxxx...', 'xxxxx.x..', '....x....', '...x.....', '..x......'],
  tornado:         ['xxxxxxxxx', '.xxxxxxx.', '..xxxxx..', '...xxxx..', '...xxx...', '....xxx..', '....xx...', '.....x...', '....x....'],
  wind_blades:     ['.xx...xx.', '...x....x', '....x...x', '.xx.x.xx.', '...xx...x', '....x...x', '.xx.x.xx.', '...x....x', '.xx...xx.'],
  toxic_darts:     ['.....xx..', '......xx.', '.xx..xxxx', '..xx.....', '.xxxx.xx.', '.......xx', '.xx...xxx', '..xx.....', '.xxxx....'],
  plague_burst:    ['x...x...x', '.x.xxx.x.', '..xx.xx..', '.xx...xx.', 'xx.x.x.xx', '.xx...xx.', '..xx.xx..', '.x.xxx.x.', 'x...x...x'],
  boulder:         ['...xxxx..', '..x....x.', 'xx.x....x', '..x.x...x', 'xx...x..x', '..x...x.x', '..x.....x', '...x...x.', '....xxx..'],
  granite_shell:   ['xxxxxxxxx', 'x...x...x', 'x.x.x.x.x', 'x...x...x', 'xxxxxxxxx', '.x..x..x.', '.x.x.x.x.', '..x...x..', '...xxx...'],
};
const iconCache = {};
// Tier I: plain grey stone. Tier II: element-tinted stone in a silver band with two gems, brighter glyph.
// Tier III: dark polished stone in a gold crown setting, four gems, white-hot glyph with a halo and sparkles.
const mixC = (a, b, t) => { const p = h => [16, 8, 0].map(s => (parseInt(h.slice(1), 16) >> s) & 255), A = p(a), B = p(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
export function runeIcon(key, tier = 1) {
  const ck = key + ':' + tier;
  if (iconCache[ck]) return iconCache[ck];
  const c = document.createElement('canvas'); c.width = c.height = 40;
  const x = c.getContext('2d'), el = ELEMENTS[RUNES[key].el];
  const px1 = (px, py, col) => { x.fillStyle = col; x.fillRect(px, py, 1, 1); };
  // stone colors per tier
  const base = tier === 1 ? ['#a39db8', '#6e6880', '#5e5872', '#3f3a4f']
    : tier === 2 ? [mixC('#b4aecb', el.light, 0.25), mixC('#6e6880', el.dark, 0.3), mixC('#5e5872', el.dark, 0.35), mixC('#3f3a4f', el.dark, 0.3)]
    : [mixC('#5a5470', el.mid, 0.25), mixC('#2c2739', el.dark, 0.35), mixC('#241f31', el.dark, 0.4), '#15111d'];
  const rim = tier === 2 ? ['#eef1f8', '#9aa2b8'] : tier === 3 ? ['#fff3b0', '#d8a93a'] : null;
  // stone: a rounded, slightly uneven slab (tier III gets crown points on top)
  const inStone = (px, py) => ((px - 19.5) / 14.5) ** 2 + ((py - 20) / 16.5) ** 2 <= 1 && !(tier === 1 && py < 8 && px > 28);
  for (let py = 0; py < 40; py++) for (let px = 0; px < 40; px++) {
    if (!inStone(px, py)) {
      if (inStone(px + 1, py) || inStone(px - 1, py) || inStone(px, py + 1) || inStone(px, py - 1)) px1(px, py, '#1b1626');
      continue;
    }
    const edge = !inStone(px + 2, py + 2), hi = !inStone(px - 2, py - 2);
    const ring = rim && (!inStone(px + 1, py) || !inStone(px - 1, py) || !inStone(px, py + 1) || !inStone(px, py - 1) || (tier === 3 && (!inStone(px + 2, py) || !inStone(px - 2, py) || !inStone(px, py + 2) || !inStone(px, py - 2))));
    if (ring) { px1(px, py, hi || py < 20 ? rim[0] : rim[1]); continue; }
    px1(px, py, hi ? base[0] : edge ? base[3] : (px * 7 + py * 13) % 23 === 0 ? base[2] : base[1]);
  }
  if (tier === 3) { // gold crown points on top
    for (const [cx, h] of [[13, 4], [19.5, 6], [26, 4]]) {
      const X = Math.round(cx);
      for (let k = 0; k < h; k++) { const w = Math.max(0, Math.floor((h - k) / 2)); x.fillStyle = '#1b1626'; x.fillRect(X - w - 1, 3 - k, w * 2 + 3, 1); }
      for (let k = 0; k < h; k++) { const w = Math.max(0, Math.floor((h - k) / 2) - 1); x.fillStyle = k > h - 2 ? '#fff3b0' : '#d8a93a'; x.fillRect(X - w, 3 - k, w * 2 + 1, 1); }
    }
  }
  // gems set into the rim
  const gem = (gx, gy) => { x.fillStyle = '#1b1626'; x.fillRect(gx - 2, gy - 2, 5, 5); x.fillStyle = el.dark; x.fillRect(gx - 1, gy - 1, 3, 3); x.fillStyle = el.mid; x.fillRect(gx - 1, gy - 1, 2, 2); px1(gx - 1, gy - 1, '#ffffff'); };
  if (tier === 2) { gem(5, 20); gem(34, 20); }
  if (tier === 3) { gem(5, 20); gem(34, 20); gem(19, 36); gem(19, 5); }
  // glow behind the glyph
  const g = GLYPHS[key], ox = 11, oy = 11;
  if (tier > 1) {
    x.globalAlpha = tier === 3 ? 0.5 : 0.3; x.fillStyle = tier === 3 ? el.light : el.mid;
    g.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === 'x') x.fillRect(ox + i * 2 - 2, oy + j * 2 - 2, 6, 6); }));
    x.globalAlpha = 1;
  }
  // glyph, 2px per cell, with a dark carved edge
  x.fillStyle = tier === 3 ? '#1b1626' : el.dark;
  g.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === 'x') x.fillRect(ox + i * 2 - 1, oy + j * 2 - 1, 4, 4); }));
  g.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch !== 'x') return;
    x.fillStyle = tier === 3 ? ((i + j) % 3 ? el.light : '#ffffff') : tier === 2 ? ((i + j) % 2 ? el.mid : el.light) : (i + j) % 3 ? el.mid : el.light;
    x.fillRect(ox + i * 2, oy + j * 2, 2, 2);
  }));
  if (tier === 3) for (const [sx, sy] of [[9, 9], [31, 12], [10, 30], [29, 30]]) { // sparkles
    px1(sx, sy, '#ffffff'); px1(sx - 1, sy, el.light); px1(sx + 1, sy, el.light); px1(sx, sy - 1, el.light); px1(sx, sy + 1, el.light);
  }
  return (iconCache[ck] = c);
}

// (used by accessories.js)
export { spell, enemiesIn, strike, blast, hazard, chill, burn, poison };
