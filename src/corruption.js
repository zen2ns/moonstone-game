// CORRUPTION: the Moonstone's power has a price.
//
//   Every knight has a corruption bar (100, bigger with the Deep Vessel skill). It fills when you take the stone's power:
//     - picking up a Moonstone Shard        +SHARD_CORR
//     - Moon Surge (X)                      +SURGE_CORR
//     - devouring a moon-touched monster    +DEVOUR_CORR (and it heals you)
//     - a pact at a moon altar              +PACT_COST (blessings.js)
//   Moon springs heal you and cleanse some of it (never all). Light skills (moontree.js) slow it down.
//   When the bar is full, one of seven things happens (curses.js picks and runs them). One is YOUR SHADOW, below: it tears out
//   of you with your gear and your weapon, nearly as strong as you, with corrupted moves, and the whole party fights it.
//   When it's over your bar is empty again. The bar starts empty every run.
//
// Only the host changes corruption (it runs the world); everyone's bar is sent to the other players with their knight.

import { G, H, input, dist, rand, randi, clamp, TAU, angDiff, shake, hitstop } from './state.js';
import { VIEW, crisp } from './view.js';
import { stance } from './hit.js';
import { Enemy, ENEMY_DEFS } from './enemies.js';
import { Player } from './player.js';
import { spark, ring, addText, banner, pixelText } from './fx.js';
import { sfx } from './sfx.js';
import { OUT, CRYSTALS } from './sprites.js';
import { bar, medal, keycap, RAMP } from './hud.js';
import { zoneAt, free } from './world.js';
import { FA, fxLoop, itemAt } from './fx_art.js';
import { ctxRun, knight, isClient, toHost, hostHandlers } from './net.js';
import { lockRoom, lockedRoom, reviveAll } from './room.js';
import { SPECIAL, PROMPT_Y } from './specials.js';
import { treeStats, corrMax } from './moontree.js';
import { weapon, HOLD_TIME } from './weapons.js';
import { RUNES, ELEMENTS, runeIn } from './skills.js';
import { rarityOf } from './forge.js';
import { armorStats } from './armor.js';
import { EVENTS, WARN_AT, corrLook, foretell, startEvent, endEvent, tickEvent, tideSpawn, tickRocks, initCurses } from './curses.js';

export const SHARD_CORR = 8, SURGE_CORR = 20, DEVOUR_CORR = 12;
export const SURGE_TIME = 7, SURGE_CD = 14;
const surgeCdOf = () => SURGE_CD * (1 - (treeStats().surgeCdr || 0)); // Black Tide (Dark) makes it shorter
const MOON_CHANCE = 0.12;   // how often a monster is moon-touched
const SPRING_CLEANSE = 0.4; // a moon spring takes away this much of a full bar (Clear Spring: twice that)
const VIOLET = '#b05fff', VIOLET_L = '#e0b8ff', VIOLET_D = '#3a1a66';
const party = () => (G.knights && G.knights.length ? G.knights : [G.player]);

// ---------------- the bar
export function addCorruption(k, n) {
  if (!k || k.dead || !G.depth || isClient()) return 0; // (the Workshop is safe)
  const max = maxOf(k);
  if (k.corr >= max || k.corrEv) return 0; // (full, or already paying for it)
  const add = n * (1 - Math.min(0.8, ctxRun(k, () => (treeStats().corrRes || 0) + (G.petHas?.('calm') || 0))));
  k.corr = Math.min(max, (k.corr || 0) + add);
  k.corrFlash = 0.4;
  return add;
}
const maxOf = k => ctxRun(k, () => corrMax());
// Your shadow is out fighting: shards and moon-touched remains have to wait until you beat it.
export function shadowOut(k) {
  if (!k) return false;
  return k.corrEv === 'shadow' || shadowHere(k);
}
const shadowHere = k => G.enemies.some(e => e.kind === 'shadow' && !e.dead && e.ownerKid === (k.kid ?? 0));
// The bar is full or something is happening because of it: no Moon Surge and no pacts until it's over.
export const shadowLoose = k => !!k && (!!k.corrEv || shadowOut(k) || (k.corr || 0) >= maxOf(k));
const looseMsg = k => shadowOut(k) ? 'BEAT YOUR SHADOW FIRST' : 'NOT NOW';
function looseNo(k, x, y) { addText(x, y, looseMsg(k), '#ff8ae0', true); sfx.fizzle(); }
export function cleanse(k, frac) {
  if (k.corrEv && k.corrEv !== 'shadow') return endEvent(k); // (a moon spring washes it away)
  k.corr = Math.max(0, (k.corr || 0) - maxOf(k) * frac); }

// Every frame, for each knight (player.js passive): timers, little violet motes, and the shadow when the bar is full.
function corrTick(k, dt) {
  { const f = foes.get(k); if (f) for (const st of ['frozen', 'chill', 'burn', 'poison', 'bleed', 'stun']) if (f[st] > 0) f[st] = Math.max(0, f[st] - dt); } // (a shadow's rune ice and fire wear off you)
  k.surgeT = Math.max(0, (k.surgeT || 0) - dt);
  k.surgeCd = Math.max(0, (k.surgeCd || 0) - dt);
  k.corrFlash = Math.max(0, (k.corrFlash || 0) - dt);
  if (k === G.me && !isClient()) tickRocks();
  if (k.dead) { if (!isClient() && k.corrEv && k.corrEv !== 'shadow') endEvent(k); return; }
  const f = (k.corr || 0) / maxOf(k);
  if (k === G.me) { // (each browser makes its own knight's motes; they're sent to the others like any effect)
    if (Math.random() < corrLook(k) * dt * 14) G.particles.push({ x: k.x + rand(-6, 6), y: k.y, z: rand(2, 18), vx: 0, vy: 0, vz: rand(6, 14), grav: -4, life: 0.9, max: 0.9, color: Math.random() < 0.5 ? VIOLET : VIOLET_D, size: 1 });
    if (k.surgeT > 0 && Math.random() < dt * 40) G.particles.push({ x: k.x + rand(-8, 8), y: k.y + rand(-2, 2), z: rand(0, 22), vx: 0, vy: 0, vz: rand(20, 40), grav: -10, life: 0.5, max: 0.5, color: Math.random() < 0.6 ? VIOLET : VIOLET_L, size: Math.random() < 0.3 ? 2 : 1 });
  }
  if (isClient() || !G.depth || !G.level || G.fadeDir !== 0) return;
  if (k.corrEv && k.corrEv !== 'shadow') return tickEvent(k, dt, maxOf(k));
  if (f < 1) { if (!k.corrEv) foretell(k, f); else if (!shadowHere(k)) endEvent(k); return; } // (cleansed while it was out, then left it behind)
  if (!k.corrEv && startEvent(k) !== 'shadow') return;
  if (!shadowHere(k)) spawnShadow(k);
}

// ---------------- Moon Surge (X): a blast around you, then a few seconds of power. Costs corruption.
export function requestSurge() {
  const k = G.me;
  if (!k || k.dead || k.ready || G.state !== 'play') return;
  if (shadowLoose(k)) { looseNo(k, k.x, k.y - 32); return; }
  if (k.surgeCd > 0) { addText(k.x, k.y - 32, 'SURGE IN ' + Math.ceil(k.surgeCd), '#857d97'); sfx.fizzle(); return; }
  if (isClient()) { toHost(['surge']); k.surgeCd = surgeCdOf(); return; } // (the host does it for real and sends it back)
  doSurge(k);
}
export function doSurge(k) {
  if (!k || k.dead || k.surgeCd > 0 || shadowLoose(k)) return;
  ctxRun(k, () => { k.surgeT = SURGE_TIME * (1 + (treeStats().surgeTime || 0)); k.surgeCd = surgeCdOf(); });
  surgeBlast(k);
  addText(k.x, k.y - 34, 'MOON SURGE', VIOLET_L, true);
  ctxRun(k, () => addCorruption(k, SURGE_CORR));
}
function surgeBlast(k) { // (Black Moon opens with one too)
  ctxRun(k, () => {
    const st = treeStats(), big = st.surgeBlast ? 2 : 1;
    const R = 56 * big;
    for (const e of G.enemies) {
      if (e.dead || e.prop || e.kind === 'shadow' && e.ownerKid === (k.kid ?? 0) && e.state === 'rise') continue;
      const dx = e.x - k.x, dy = (e.y - k.y) / 0.62, d = Math.hypot(dx, dy);
      if (d > R + stance(e)) continue;
      e.hurt(Math.round((18 + 8 * G.tier) * (big > 1 ? 1.3 : 1)), dx / (d || 1), dy / (d || 1), 260, true, big > 1 ? 1.2 : 0.3);
    }
    ring(k.x, k.y, VIOLET, 6, R, 0.5); ring(k.x, k.y, VIOLET_L, 2, R * 0.7, 0.35);
    spark(k.x, k.y, 12, VIOLET, 26, 170, 0.7); spark(k.x, k.y, 12, VIOLET_L, 12, 120, 0.5);
    shake(4); hitstop(0.08); sfx.surge();
    G.flash = { a: 0.25, max: 0.25, color: VIOLET };
  });
}

// ---------------- moon-touched monsters: glow violet; when they die they leave remains you can DEVOUR (F)
function onSpawn(e, g) {
  if (!G.depth || G.level?.hub || g.master || e.boss || e.prop || ['pylon', 'slimelet', 'shadow', 'crack'].includes(e.kind)) return;
  const feast = (G.knights?.length ? G.knights : [G.player]).some(k => k && ctxRun(k, () => treeStats().moonMore)); // Moon Feast (Dark)
  if (Math.random() < MOON_CHANCE * (feast ? 2 : 1)) e.moon = true;
  tideSpawn(e);
}
function onMoonDeath(e) {
  const z = zoneAt(e.x, e.y);
  G.level?.things.push({ kind: 'moonremains', x: e.x, y: e.y + 2, t: 0, room: z && !z.hall ? z : null, life: 14, seed: rand(0, TAU) });
}
const REMAINS = {
  range: 22,
  label: t => t.eaten ? null : shadowOut(G.player) ? looseMsg(G.player) : 'DEVOUR',
  use(t) {
    const k = G.player;
    if (shadowOut(k)) { looseNo(k, t.x, t.y - 34); return; }
    t.eaten = true; t.t = 0;
    const st = treeStats(), heal = Math.round(k.maxHp * 0.3 * (1 + (st.devour || 0)));
    k.heal(heal);
    addCorruption(k, DEVOUR_CORR);
    spark(t.x, t.y, 4, VIOLET, 14, 90, 0.6); ring(t.x, t.y, VIOLET, 2, 22, 0.3);
    spark(k.x, k.y, 10, '#7dff9a', 8, 80);
    sfx.devour();
  },
  update(t, dt) { if (G.held?.()) t.life += dt; /* (it waits while somebody reads what it is) */ if (!t.eaten && t.t > t.life) t.eaten = true; },
  draw(ctx, t) {
    const x = Math.round(t.x), y = Math.round(t.y);
    const fade = t.eaten ? Math.max(0, 1 - t.t / 0.4) : Math.min(1, (t.life - t.t) / 2);
    if (fade <= 0) return;
    ctx.globalAlpha = fade;
    if (FA.on && FA.items) { // a heart of moonlight, floating over a pool of it
      const P = { dark: '#2a0f4a', mid: '#7a2ae0', light: '#e0b8ff' }, bob = Math.round(Math.sin(G.t * 3 + t.seed) * 1.5), beat = 1 + 0.12 * Math.max(0, Math.sin(G.t * 6 + t.seed)) ** 4;
      fxLoop(ctx, 'pool', P, x, y, { s: 0.55, sy: 0.5, ph: t.seed * 2 }); if (!t.eaten) fxLoop(ctx, 'darkfire', P, x, y + 1, { s: 0.2, a: 0.75, ph: t.seed * 3 });
      itemAt(ctx, 'heartgem', x, y - 11 + bob - (t.eaten ? t.t * 30 : 0), { s: beat }); if (!t.eaten && Math.random() < 0.2) G.particles.push({ x: x + rand(-6, 6), y, z: rand(0, 6), vx: 0, vy: 0, vz: rand(8, 16), grav: -4, life: 0.8, max: 0.8, color: VIOLET, size: 1, _s: 1 });
    } else {
    ctx.fillStyle = VIOLET_D; ctx.beginPath(); ctx.ellipse(x, y, 9, 4, 0, 0, TAU); ctx.fill(); // a pool of moonlight
    ctx.fillStyle = '#6a2ab0'; ctx.beginPath(); ctx.ellipse(x, y, 6, 2.5, 0, 0, TAU); ctx.fill();
    const pulse = Math.floor(G.t * 4 + t.seed) % 2;
    ctx.fillStyle = OUT; ctx.fillRect(x - 3, y - 6, 7, 6); // the glowing heart it left behind
    ctx.fillStyle = pulse ? VIOLET : '#8a3aff'; ctx.fillRect(x - 2, y - 5, 5, 4);
    ctx.fillStyle = VIOLET_L; ctx.fillRect(x - 1, y - 5, 1, 1);
    if (!t.eaten && Math.random() < 0.2) G.particles.push({ x: x + rand(-5, 5), y, z: rand(0, 4), vx: 0, vy: 0, vz: rand(8, 16), grav: -4, life: 0.8, max: 0.8, color: VIOLET, size: 1, _s: 1 }); }
    ctx.globalAlpha = 1;
    if (!t.eaten && G.interact?.t === t) pixelText(ctx, 'HEALS ' + Math.round(30 * (1 + (treeStats().devour || 0))) + '% HP  +CORRUPTION', x, y - 32, VIOLET_L);
  },
  light: t => t.eaten ? null : [t.x, t.y - 4, 40, 0.7, VIOLET, 0.3],
};

// ---------------- YOUR SHADOW
// The shadow IS your knight: a copy of you (a real Player) that runs the same weapon and rune code you do
// (player.js, skills.js), with your gear, upgrades and buffs, aimed at the party instead of at monsters.
// A little brain (shadowBrain) presses its buttons like a player would:
//   - your weapon: full combos when you're in reach, and your weapon's charged special (or flail spin) now and then
//   - your runes: whichever you have equipped, on their real cooldowns
//   - your dash: to dodge your swings and to close the gap (it can't be hit mid-dash, just like you)
//   - your shield: it blocks your swings from the front, and a well-timed block is a parry
// Every few seconds it uses a shadow move instead:
//   orbs     - a ring of moon orbs (two rings when hurt)
//   burst    - your rune's element, corrupted: a red circle under you, then it bursts
//   eclipse  - sinks into the floor (can't be hit), slides under you, erupts. Then it's open.
//   mirror   - (when hurt) two shadow copies appear beside you and all three dash through you at once
// Its hits on you go through your own armor, dodge, block and parry like any monster's.
ENEMY_DEFS.shadow = { hp: 300, r: 7, h: 18, kbRes: 0.6, blood: '#8a4dff', drops: [] };
// It's a copy of you, a little weaker: more so when you have to face it alone. (e.soft: how hard its hits land)
const SOFT = { solo: { hp: 2, dmg: 0.8, pace: 0.85 }, party: { hp: 2.3, dmg: 0.9, pace: 0.95 } }, softer = () => SOFT[party().length > 1 ? 'party' : 'solo'];

const bodies = new WeakMap(); // shadow -> its Player copy (on the host, where it fights)
function bodyOf(e) {
  let pp = bodies.get(e);
  if (!pp) {
    pp = new Player(e.x, e.y);
    Object.assign(pp, { kid: e.ownerKid, name: e.ownerName, isShadow: true, face: e.face || 1 });
    pp.passive = () => {}; pp.dashFx = () => {}; pp.hurt = () => 'miss'; // (the shadow Enemy takes the hits, not the copy)
    pp.heal = n => { if (!e.dead) e.hp = Math.min(e.maxHp, e.hp + n * 1.25); }; // your lifesteal skills heal it too (it has about twice your health)
    pp.trail = function (dt) { this.afterT -= dt; if (this.afterT <= 0) { this.afterT = 0.03; (e.trail = e.trail || []).push({ x: this.x, y: this.y, life: 0.25 }); } };
    bodies.set(e, pp);
  }
  return pp;
}
const ownerOf = e => knight(e.ownerKid) || (e.ownerKid === 0 && !isClient() ? G.me : null);

// The knights, dressed up as monsters so your weapon and rune code can hit them.
const foes = new WeakMap();
function foeOf(k) {
  let f = foes.get(k);
  if (!f) {
    f = { knight: k, kind: 'knightfoe', z: 0, h: 16, r: 7, flash: 0, stun: 0,
      get x() { return k.x; }, set x(v) { if (free(v, k.y, 6, false)) k.x = v; },
      get y() { return k.y; }, set y(v) { if (free(k.x, v, 6, false)) k.y = v; },
      get hp() { return k.hp; }, set hp(v) {}, get maxHp() { return k.maxHp; }, get dead() { return k.dead; }, set dead(v) {},
      hurt(n, dx, dy, kb, big) { // (sent to the knight once the shadow is done this frame: see flushHits)
        pending.push({ k, e: curShadow, dmg: Math.max(1, Math.round(n * G.dmgMul * (curShadow?.soft ?? 1))), sx: k.x - (dx || 0) * 12, sy: k.y - 14 - (dy || 0) * 12, big: !!big });
      },
      die() {} };
    foes.set(k, f);
  }
  return f;
}
ENEMY_DEFS.knightfoe = { hp: 100, r: 7, h: 16, blood: '#e8435f', drops: [] };

// Run fn as the shadow: its owner's gear, the copy as "the player", the knights as "the monsters".
// Anything it makes (spells, arrows) keeps hitting knights after this, and its hits land on the knights at the end.
let curShadow = null, pending = [], sbDepth = 0;
function asShadow(e, fn) {
  const owner = ownerOf(e);
  sbDepth++;
  try { return owner ? ctxRun(owner, () => inside(e, fn)) : inside(e, fn); }
  finally { if (--sbDepth === 0) flushHits(); }
}
function inside(e, fn) {
  const pp = bodyOf(e), keep = { enemies: G.enemies, player: G.player, shots: G.projectiles, kickX: G.kickX, kickY: G.kickY, flash: G.flash };
  const nS = G.spells.length, nSl = G.slashes.length, cur = curShadow;
  G.enemies = party().filter(k => !k.dead).map(foeOf); G.player = pp; G.projectiles = []; curShadow = e;
  try { return fn(pp); } finally {
    const made = G.projectiles;
    G.enemies = keep.enemies; G.player = keep.player; G.projectiles = keep.shots; curShadow = cur;
    G.kickX = keep.kickX; G.kickY = keep.kickY; G.flash = keep.flash; // (your screen doesn't kick when IT casts)
    for (const b of made) { adoptShot(b, e); G.projectiles.push(b); }
    for (let i = nS; i < G.spells.length; i++) adoptSpell(e, G.spells[i]);
    for (let i = nSl; i < G.slashes.length; i++) G.slashes[i]._s = 1; // (its slashes are drawn with it, not sent as yours)
  }
}
function adoptSpell(e, s) {
  if (s._shadow) return;
  s._shadow = true; s.kid = null;
  const u = s.update;
  if (u) s.update = function (dt) { return asShadow(e, () => u.call(this, dt)); };
}
function adoptShot(b, e) {
  if (b.owner !== 'player') return;
  Object.assign(b, { owner: 'enemy', mine: false, kid: undefined, shadow: true, dmg: Math.max(1, Math.round(b.dmg * G.dmgMul * (e.soft ?? 1))) });
  if (b.kind === 'arrow') b.color = VIOLET_L;
}
function flushHits() {
  const list = pending; pending = [];
  for (const h of list) {
    if (h.k.dead) continue;
    const r = ctxRun(h.k, () => h.k.hurt(h.dmg, h.sx, h.sy, { heavy: h.big }));
    if (r === 'parry' && h.e && !h.e.dead) staggerShadow(h.e, 1.3);
  }
}
function staggerShadow(e, t) {
  e.stun = Math.max(e.stun, t); e.flash = 0.12;
  const pp = bodies.get(e); if (pp) { pp.action = null; pp.blocking = false; }
  if (e.b) { e.b.combo = 0; e.b.holdT = 0; }
  ring(e.x, e.y, '#fff8c0', 2, 22, 0.3); addText(e.x, e.y - 30, 'STAGGERED', '#fff8b0');
}

// What your weapon wants: how close to stand, and how its buttons work.
function weaponInfo(w) {
  const p = w.primary || {}, alt = w.alt || {};
  let reach = 34, ranged = false;
  if (p.type === 'combo') { const s = p.swings[0]; reach = s.reach ? s.reach + (s.aoe || 16) * 0.7 : s.range; }
  else if (p.type === 'shoot') { reach = 170; ranged = true; }
  else if (p.type === 'throw') { reach = 110; ranged = true; }
  else if (p.type === 'bash') reach = 42;
  const n = (p.swings || p.steps || p.shots || p.throws || [0]).length;
  return { reach, ranged, n, alt: alt.type || null, altMax: alt.max || 0.6 };
}

// The brain: where to walk, where to aim, which buttons to press this frame.
function shadowBrain(e, pp, T, dt) {
  const b = e.b, info = e.info, a = pp.action, keys = new Set();
  let lmb = false;
  b.runeWait -= dt * (e.pace ?? 1); b.dodgeT -= dt; b.strafeT -= dt;
  const dx = T.x - pp.x, dy = T.y - pp.y, d = Math.hypot(dx, dy) || 1, nx = dx / d, ny = dy / d;
  const lead = info.ranged ? 0.22 : 0.06; // aim a little ahead of where you're going
  b.mx = T.x + (T.vx || 0) * lead; b.my = T.y - 12 + (T.vy || 0) * lead;
  // walking: keep your weapon's distance, circling a little
  if (b.strafeT <= 0) { b.strafeT = rand(0.8, 2); b.strafe = Math.random() < 0.5 ? -1 : 1; }
  const want = info.ranged ? info.reach * 0.6 : Math.max(14, info.reach * 0.6), side = info.ranged ? 0.8 : 0.4;
  const push = clamp((d - want) / 22, -1, 1);
  let mx = nx * push - ny * b.strafe * side, my = ny * push + nx * b.strafe * side;
  const press = (x, y) => { if (x > 0.3) keys.add('KeyD'); if (x < -0.3) keys.add('KeyA'); if (y > 0.3) keys.add('KeyS'); if (y < -0.3) keys.add('KeyW'); };
  // holding the button: a charge, a flail spin or the shield up
  if (b.holdT > 0) {
    b.holdT -= dt; lmb = b.holdT > 0;
    if (!lmb) b.atkCd = rand(0.35, 0.7);
    if (info.alt === 'whirl') press(nx, ny); // (it walks at you while the flail spins)
    else if (info.alt !== 'block') { mx = my = 0; }
    press(mx, my);
    return { keys, lmb };
  }
  // in a combo: keep clicking while you're in reach
  if (b.combo > 0) {
    if (d > info.reach + 30) b.combo = 0;
    else if (pp.atkBuffer <= 0 && (!a || (a.kind === 'swing' && a.t >= a.def.wind + a.def.active))) { pp.atkBuffer = 0.15; b.combo--; }
    if (!b.combo) b.atkCd = rand(0.3, 0.75);
    press(mx * 0.3, my * 0.3);
    return { keys, lmb };
  }
  if (a || pp.state === 'dash') { press(mx, my); return { keys, lmb }; }
  b.atkCd -= dt * (e.pace ?? 1);
  // your swing is coming: dash out of it (or put the shield up)
  const tA = T.action, swinging = tA && (tA.kind === 'swing' || tA.kind === 'lunge') && d < 50;
  if (swinging && b.dodgeT <= 0) {
    b.dodgeT = 1.1;
    if (info.alt === 'block' && Math.random() < 0.7) { b.holdT = rand(0.45, 0.7); pp.atkBuffer = 0.2; return { keys, lmb: true }; }
    if (pp.dashCd <= 0 && Math.random() < 0.5) { const s = Math.random() < 0.5 ? 1 : -1; press(-nx * 0.5 - ny * s, -ny * 0.5 + nx * s); pp.dashBuffer = 0.12; return { keys, lmb }; }
  }
  // your runes, when they're ready
  if (b.runeWait <= 0 && d < 190) {
    const ready = ['rune1', 'rune2'].filter(s => runeIn(s) && !(pp.runeCd[s] > 0));
    if (ready.length) {
      const s = ready[Math.floor(Math.random() * ready.length)];
      pp[s === 'rune1' ? 'rmbBuffer' : 'eBuffer'] = 0.2; b.runeWait = rand(1.1, 2.4);
      return { keys, lmb };
    }
    b.runeWait = 0.5;
  }
  // too far: dash in
  if (!info.ranged && d > want + 70 && pp.dashCd <= 0 && Math.random() < dt * 1.5) { press(nx, ny); pp.dashBuffer = 0.12; return { keys, lmb }; }
  // in reach: attack
  if (b.atkCd <= 0 && d < info.reach + (info.ranged ? 0 : 12)) {
    const r = Math.random();
    if (info.alt === 'charge' && r < 0.3) { b.holdT = HOLD_TIME + info.altMax * rand(0.85, 1.15) + 0.05; pp.atkBuffer = 0.2; return { keys, lmb: true }; }
    if (info.alt === 'whirl' && r < 0.25) { b.holdT = HOLD_TIME + rand(1, 1.8); pp.atkBuffer = 0.2; return { keys, lmb: true }; }
    b.combo = Math.random() < 0.25 ? Math.max(1, info.n - 1) : info.n;
    return { keys, lmb };
  }
  press(mx, my);
  return { keys, lmb };
}
// Press the brain's buttons for the copy: its own keys, mouse and click, put back right after.
function withInput(b, ctl, fn) {
  const keep = { keys: input.keys, pressed: input.pressed, lmb: input.lmb, rmb: input.rmb, lp: input.lmbPressed, rp: input.rmbPressed }, m = { x: G.mouse.x, y: G.mouse.y };
  Object.assign(input, { keys: ctl.keys, pressed: new Set(), lmb: ctl.lmb, rmb: false, lmbPressed: false, rmbPressed: false });
  G.mouse.x = b.mx; G.mouse.y = b.my;
  try { fn(); } finally {
    Object.assign(input, { keys: keep.keys, pressed: keep.pressed, lmb: keep.lmb, rmb: keep.rmb, lmbPressed: keep.lp, rmbPressed: keep.rp });
    G.mouse.x = m.x; G.mouse.y = m.y;
  }
}
// What other browsers need to draw the copy mid-swing (sent with the shadow).
function poseOf(pp) {
  const a = pp.action;
  return { state: pp.state, face: pp.face, aim: pp.aim, lookAng: pp.lookAng, moving: pp.moving, walkT: pp.walkT, dashT: pp.dashT, dashDir: pp.dashDir,
    castT: pp.castT, castColor: pp.castColor, blocking: pp.blocking, blockT: pp.blockT, bowSnap: pp.bowSnap, landT: pp.landT, guardBreak: pp.guardBreak,
    action: a ? { kind: a.kind, t: a.t, dur: a.dur, angle: a.angle, ang: a.ang, dir: a.dir, step: a.step, n: a.n, src: a.src, full: a.full, slot: a.slot, btn: a.btn,
      def: a.def, ab: a.ab && { max: a.ab.max }, w: a.w && { key: a.w.key } } : null };
}

function spawnShadow(k) {
  const a = rand(0, TAU);
  let x = k.x + Math.cos(a) * 26, y = k.y + Math.sin(a) * 16;
  if (!free(x, y, 7, false)) { x = k.x; y = k.y; }
  const e = new Enemy('shadow', x, y), soft = softer();
  const r = ctxRun(k, () => { const it = G.items.find(i => i.id === G.equip.main); return { rare: it ? rarityOf(it.type) : 0, el: runeEl(), info: weaponInfo(weapon()), def: armorStats().def || 0 }; });
  Object.assign(e, { ownerKid: k.kid ?? 0, ownerName: (k.name || 'YOUR').toUpperCase(), title: ((k.name || 'YOUR').toUpperCase() + "'S SHADOW").replace("YOUR'S", 'YOUR'),
    el: r.el, info: r.info, soft: soft.dmg, pace: soft.pace, power: (1 + 0.12 * r.rare) * soft.dmg, phase: 1, superArmor: true, state: 'rise', t: 0, clones: [], face: k.face || 1,
    b: { mx: k.x, my: k.y, combo: 0, holdT: 0, atkCd: 0.6, runeWait: rand(1.5, 3), dodgeT: 0, strafe: 1, strafeT: 0, shadowCd: rand(4, 6) } });
  // It's you: 2 to 2.3 times your max health (so your armor and skill tree make it tougher too), and some of your armor's damage reduction.
  e.hp = e.maxHp = Math.round((k.maxHp || 100) * soft.hp * G.hpMul * (1 + 0.1 * r.rare));
  e.def = Math.min(0.3, r.def);
  G.enemies.push(e);
  const pp = bodyOf(e); pp.runeCd = { rune1: rand(0.5, 1.5), rune2: rand(1.5, 3) };
  const z = zoneAt(k.x, k.y);
  if (z && !z.hall && !lockedRoom()) { lockRoom(z, true); e.lockRoom = z.id; }
  banner(e.title + ' TEARS FREE', 'red');
  ring(k.x, k.y, VIOLET, 5, 60, 0.6); spark(k.x, k.y, 12, VIOLET, 30, 160, 0.8); spark(k.x, k.y, 12, '#1b1626', 20, 120, 0.8);
  shake(5); hitstop(0.12); sfx.shadowRise();
  e.onDeath = () => {
    const o = ownerOf(e);
    if (o) { endEvent(o); o.corr = 0; o.corrFlash = 0.6; }
    banner('THE SHADOW FADES', 'gold');
    if (o) addText(o.x, o.y - 34, 'CORRUPTION CLEANSED', VIOLET_L, true);
    spark(e.x, e.y, 10, VIOLET, 30, 170, 0.9); ring(e.x, e.y, VIOLET_L, 4, 50, 0.5);
    if (e.lockRoom != null) { const m = G.level?.rooms[e.lockRoom]; const o2 = G.enemies.find(x => x !== e && x.kind === 'shadow' && !x.dead); if (o2 && m && !m.active) o2.lockRoom = e.lockRoom; else if (m && !m.active) { lockRoom(m, false); reviveAll(m); } }
  };
}
function runeEl() { // the element of the rune you'd cast first (for its corrupted burst)
  for (const s of ['rune1', 'rune2']) { const it = G.items.find(i => i.id === G.equip[s]); if (it && RUNES[it.type.slice(5)]) return RUNES[it.type.slice(5)].el; }
  return 'moon';
}
// The shadow's counter-burst: a violet blast that hurts and throws back every knight close to it.
function shadowRepel(e) {
  e.repelT = G.t + 0.3; e.stun = 0;
  const pp = bodies.get(e); if (pp) { pp.action = null; pp.blocking = false; }
  if (e.b) { e.b.combo = 0; e.b.holdT = 0; e.b.atkCd = 0.25; }
  ring(e.x, e.y, VIOLET, 3, 46, 0.35); ring(e.x, e.y, VIOLET_L, 2, 30, 0.25); spark(e.x, e.y, 10, VIOLET, 22, 170, 0.6);
  addText(e.x, e.y - 30, 'REPEL', VIOLET_L, true); shake(3); hitstop(0.06); sfx.surge();
  for (const [k] of hitKnights(k => Math.hypot(k.x - e.x, (k.y - e.y) / 0.7) < 40, Math.round(16 * G.dmgMul * e.power), e.x, e.y - 8, { heavy: true })) {
    const d = Math.hypot(k.x - e.x, k.y - e.y) || 1; k.ivx = (k.ivx || 0) + (k.x - e.x) / d * 320; k.ivy = (k.ivy || 0) + (k.y - e.y) / d * 240;
  }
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

function startShadowMove(e, p, nx, ny) {
  const hurtK = e.phase === 2 ? 1.25 : 1;
  e.b.shadowCd = rand(5.5, 8.5) / hurtK;
  e.dir = { x: nx, y: ny };
  const pick = pickW({ orbs: 1, burst: 0.9, eclipse: 1.1, mirror: e.phase === 2 ? 1.6 : 0 });
  if (pick === 'orbs') { e.setState('cast'); e.superArmor = true; sfx.telegraph(); }
  else if (pick === 'burst') { e.setState('charge'); e.spot = { x: p.x, y: p.y }; sfx.telegraph(); }
  else if (pick === 'eclipse') { e.setState('sink'); sfx.bubble(); }
  else {
    e.setState('mirror'); e.superArmor = true; sfx.bruteWind();
    const base = Math.atan2(e.y - p.y, e.x - p.x);
    const z = G.zone && !G.zone.hall ? G.zone : null, cx = v => z ? clamp(v, z.px0 + 14, z.px1 - 14) : v, cy = v => z ? clamp(v, z.py0 + 16, z.py1 - 8) : v; // (copies stay inside the room)
    e.clones = [base + 2.1, base - 2.1].map(a => ({ x: cx(p.x + Math.cos(a) * 95), y: cy(p.y + Math.sin(a) * 60), dir: { x: 0, y: 0 }, hit: false }));
    for (const c of e.clones) { spark(c.x, c.y, 10, VIOLET, 12, 90); ring(c.x, c.y, VIOLET, 2, 18, 0.3); }
  }
}

Enemy.prototype.shadow = function (dt) {
  const p = G.player, { dx, d, nx, ny } = this.toPlayer();
  const hurtK = this.phase === 2 ? 1.25 : 1;
  dt *= hurtK;
  this.moving = false;
  if (!['rise', 'sink', 'under', 'dive'].includes(this.state)) this.hidden = false; // (only those states hide it)
  if (this.phase === 1 && this.hp < this.maxHp * 0.5) {
    this.phase = 2; banner('THE SHADOW HUNGERS', 'red'); ring(this.x, this.y, VIOLET, 4, 50, 0.5); sfx.bruteWind();
  }
  const pp = bodyOf(this), dmg = n => Math.round(n * G.dmgMul * this.power);
  switch (this.state) {
    case 'rise': // claws its way out of you
      this.superArmor = true; this.hidden = this.t < 0.3;
      if (Math.random() < 0.6) spark(this.x, this.y, rand(0, 16), Math.random() < 0.5 ? VIOLET : '#1b1626', 1, 50);
      if (this.t > 1.1) { this.hidden = false; this.superArmor = false; this.setState('fight'); }
      break;
    case 'fight': { // it fights like you do: your weapon, your runes, your dash
      this.superArmor = false;
      const busy = pp.action || pp.state === 'dash' || this.b.holdT > 0 || this.b.combo > 0;
      this.b.shadowCd -= dt;
      if (this.b.shadowCd <= 0 && !busy) { startShadowMove(this, p, nx, ny); break; }
      asShadow(this, body => {
        body.x = this.x; body.y = this.y;
        this.info = weaponInfo(weapon());
        const ctl = shadowBrain(this, body, p, dt);
        withInput(this.b, ctl, () => body.update(dt));
      });
      this.x = pp.x; this.y = pp.y; this.face = pp.face; this.moving = pp.moving;
      this.dir = { x: Math.cos(pp.lookAng), y: Math.sin(pp.lookAng) };
      break;
    }
    case 'cast': // a ring of moon orbs
      this.face = dx >= 0 ? 1 : -1;
      if (this.t >= 0.7 && !this.fired) { this.fired = 1; orbRing(this, 12, rand(0, 1)); sfx.runeCast(2); ring(this.x, this.y, VIOLET, 2, 24, 0.3); }
      if (this.phase === 2 && this.t >= 1.05 && this.fired === 1) { this.fired = 2; orbRing(this, 12, rand(0, 1), 85); sfx.runeCast(2); }
      if (this.t >= (this.phase === 2 ? 1.3 : 1.0)) { this.fired = 0; this.superArmor = false; this.setState('rest'); this.restT = 0.5; }
      break;
    case 'charge': { // your rune, corrupted: a red circle where you stood, then it bursts in your rune's color
      const R = 34;
      this.face = dx >= 0 ? 1 : -1;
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
    case 'rest': this.superArmor = false; this.hidden = false; this.face = dx >= 0 ? 1 : -1; if (this.t > (this.restT || 0.6)) this.setState('fight'); break;
    default: this.superArmor = false; this.hidden = false; this.setState('fight');
  }
  if (this.state !== 'fight') { // (the copy stands where the shadow is, its cooldowns still ticking)
    Object.assign(pp, { x: this.x, y: this.y, vx: 0, vy: 0, action: null, blocking: false, state: this.state === 'mirror' && this.go ? 'dash' : 'idle',
      face: this.face || 1, lookAng: Math.atan2(this.dir?.y || 0, this.dir?.x || this.face || 1), moving: this.moving });
    if (this.moving) pp.walkT += dt;
    for (const s in pp.runeCd) pp.runeCd[s] = Math.max(0, pp.runeCd[s] - dt);
    pp.dashCd = Math.max(0, pp.dashCd - dt);
  }
  this.pose = poseOf(pp);
  if (this.trail) { for (const s of this.trail) s.life -= dt; this.trail = this.trail.filter(s => s.life > 0); }
};
// Hitting the shadow: like hitting you. It can't be hit mid-dash, its shield blocks from the front, and it only
// flinches every so often (like your own moment of safety after a hit), so you can't just lock it down.
function shadowHurt(ohurt) {
  return function (dmg, dx, dy, kb, big, stun = 0) {
    if (this.kind !== 'shadow' || isClient()) return ohurt.apply(this, arguments);
    const bane = treeStats().shadowBane; if (bane) { dmg = Math.round(dmg * (1 + bane)); arguments[0] = dmg; } // Dawnbreaker
    const pp = bodies.get(this);
    if (pp && this.state === 'fight') {
      if (pp.state === 'dash') return;
      if (pp.blocking && (dx || dy) && Math.abs(angDiff(pp.aim, Math.atan2(-dy, -dx))) < 1.3) {
        const sx = this.x + Math.cos(pp.aim) * 10, sy = this.y + Math.sin(pp.aim) * 6;
        if (pp.blockT < 0.2) { // a parry: it counters right away
          hitstop(0.1); sfx.parry(); ring(sx, sy, '#ffffff', 2, 24, 0.25); spark(sx, sy, 12, '#fff8c0', 12, 130); addText(sx, sy - 22, 'PARRY!', '#fff8b0', true);
          if (this.b) { this.b.holdT = 0; this.b.atkCd = 0; this.b.combo = this.info?.n || 3; }
          return;
        }
        if (!big) { spark(sx, sy, 10, '#ffe7a0', 8, 110); sfx.block(); this.ivx += dx * 80; this.ivy += dy * 80; if ((this.blockTxt || 0) < G.t) { this.blockTxt = G.t + 0.5; addText(this.x, this.y - 30, 'BLOCKED', '#c4bfd6'); } return; }
        pp.guardBreak = 0.55; pp.blocking = false; pp.action = null; if (this.b) this.b.holdT = 0; addText(this.x, this.y - 30, 'GUARD BREAK', '#ff9d5c'); sfx.guardBreak();
      }
    }
    if ((this.repelT || 0) > G.t) return; // (mid counter-burst)
    if (this.def) { dmg = Math.max(1, Math.round(dmg * (1 - this.def))); arguments[0] = dmg; } // your armor protects it too
    const st0 = this.stun;
    const r = ohurt.call(this, dmg, dx, dy, kb, big, stun);
    if (pp && this.state === 'fight' && !this.dead) { // you can't just stand there and wail on it: 5 hits in under 2s and it bursts you away
      this.hitLog = (this.hitLog || []).filter(t => G.t - t < 1.8); this.hitLog.push(G.t);
      if (this.hitLog.length >= 5 && !((this.repelCd || 0) > G.t)) { this.hitLog = []; this.repelCd = G.t + 3.5; shadowRepel(this); }
    }
    if (pp && this.stun > st0) {
      if (!big && stun < 0.9) this.stun = st0; // small hits never make it flinch
      else if ((this.poiseT || 0) > G.t && stun < 0.9) this.stun = st0; // (still steady from the last flinch)
      else { this.poiseT = G.t + 1.6; pp.action = null; pp.blocking = false; if (this.b) { this.b.combo = 0; this.b.holdT = 0; } }
    }
    return r;
  };
}

// ---------------- drawing the shadow: your knight, drawn into a little canvas, then dyed dark violet
const OFF = document.createElement('canvas'); OFF.width = 320; OFF.height = 240; // (as many dots to a pixel as the screen has)
const SIL = document.createElement('canvas'); SIL.width = 320; SIL.height = 240;
const OX = 80, OY = 92; // where the knight's feet go in the little canvas
const shows = new WeakMap(); // (other browsers: a copy posed from what the host sends)
function displayBody(e) {
  let pp = shows.get(e);
  if (!pp) { pp = new Player(e.x, e.y); shows.set(e, pp); }
  const s = e.pose || {};
  Object.assign(pp, s, { x: e.x, y: e.y, kid: e.ownerKid, dead: false, glaive: null, iframes: 0, flash: 0, action: s.action ? { ...s.action } : null });
  return pp;
}
function renderBody(e, owner, pp) {
  const x = OFF.getContext('2d'), D = VIEW.D;
  if (OFF.width !== 160 * D) for (const c of [OFF, SIL]) { c.width = 160 * D; c.height = 120 * D; }
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, OFF.width, OFF.height); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  x.setTransform(D, 0, 0, D, D * (OX - Math.round(pp.x)), D * (OY - Math.round(pp.y)));
  const parts = G.particles.length, fl = pp.flash, ifr = pp.iframes;
  pp.flash = 0; pp.iframes = 0; const fm = G.fxMute; G.fxMute = true;
  try { if (owner) ctxRun(owner, () => pp.draw(x)); else pp.draw(x); } catch (err) { /* nothing to draw */ } finally { G.fxMute = fm; }
  pp.flash = fl; pp.iframes = ifr;
  G.particles.length = Math.min(G.particles.length, parts); // (no gear sparkles from the copy)
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
  // dye it: almost black violet, so the shape of your gear and weapon still reads
  x.globalCompositeOperation = 'source-atop';
  x.fillStyle = e.flash > 0 ? '#ffffff' : 'rgba(20,8,38,0.76)'; x.fillRect(0, 0, OFF.width, OFF.height);
  x.globalCompositeOperation = 'source-over';
  const s = SIL.getContext('2d'); // a violet copy for the glowing outline
  s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, SIL.width, SIL.height); s.drawImage(OFF, 0, 0);
  s.globalCompositeOperation = 'source-in'; s.fillStyle = e.phase === 2 ? '#ff5ad0' : VIOLET; s.fillRect(0, 0, SIL.width, SIL.height);
}
function blitBody(ctx, x, y, alpha = 1) {
  const bx = Math.round(x) - OX, by = Math.round(y) - OY;
  ctx.save();
  ctx.globalAlpha = alpha * (0.6 + 0.3 * Math.sin(G.t * 7));
  for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(SIL, bx + ox, by + oy, 160, 120);
  ctx.globalAlpha = alpha; ctx.drawImage(OFF, bx, by, 160, 120);
  ctx.restore();
}
function drawShadowEnemy(ctx, e) {
  const owner = ownerOf(e);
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
  const pp = isClient() ? displayBody(e) : bodyOf(e);
  if (!isClient()) { pp.x = e.x; pp.y = e.y; }
  renderBody(e, owner, pp);
  for (const c of e.clones || []) blitBody(ctx, c.x, c.y, 0.5);
  if (rise < 1) { ctx.save(); ctx.beginPath(); ctx.rect(x - 80, y - 90 + Math.round((1 - rise) * 30), 160, 120); ctx.clip(); blitBody(ctx, x, y, rise); ctx.restore(); }
  else blitBody(ctx, x, y);
  // glowing eyes (you can't see them from behind)
  const look = e.pose?.lookAng ?? Math.atan2(e.dir?.y || 0, e.dir?.x || 1), face = e.pose?.face ?? e.face ?? 1;
  if (Math.sin(look) >= -0.45 && rise >= 1) {
    const eyeC = e.phase === 2 ? '#ff5ad0' : '#f1d8ff', ey = y - 19 + (e.moving && !e.pose?.action ? -Math.round(Math.abs(Math.sin(G.t * 11))) : 0);
    ctx.fillStyle = eyeC;
    if (Math.sin(look) > 0.6) { ctx.fillRect(x - 3, ey, 1, 1); ctx.fillRect(x + 1, ey, 1, 1); }
    else { const f = face >= 0 ? 1 : -1; ctx.fillRect(x + f * 2, ey, 1, 1); ctx.fillRect(x + f * 4, ey, 1, 1); }
  }
  if (Math.random() < 0.35) G.particles.push({ x: e.x + rand(-6, 6), y: e.y, z: rand(0, 20), vx: 0, vy: 0, vz: rand(8, 18), grav: -4, life: 0.7, max: 0.7, color: Math.random() < 0.5 ? VIOLET : '#1b1626', size: 1, _s: 1 });
  if (e.stun > 0.25) for (let i = 0; i < 2; i++) { const a = G.t * 8 + i * Math.PI; ctx.fillStyle = '#ffe066'; ctx.fillRect(Math.round(e.x + Math.cos(a) * 6), Math.round(y - 30 + Math.sin(a) * 2), 1, 1); }
}

// ---------------- HUD (bottom-left, above your weapons): your corruption bar with Moon Surge, and your health under it
export function drawCorruptionHUD(ctx) {
  const k = G.me;
  if (!k || G.state === 'title') return;
  const max = corrMax(), f = Math.min(1, (k.corr || 0) / max), full = f >= 1 || !!k.corrEv;
  const blink = Math.floor(G.t * 6) % 2, x0 = 6, cy = H - 44, hy = H - 30;
  // corruption: a moon in a stone medal, and the bar
  bar(ctx, x0 + 9, cy - 4, 76, 8, f, full ? (blink ? RAMP.loose : RAMP.corr) : k.corrFlash > 0 ? [RAMP.corr[0], RAMP.corr[0], RAMP.corr[1], RAMP.corr[2]] : RAMP.corr);
  const ev = k.corrEv || (f >= WARN_AT && k.corrNext) || '', E = EVENTS[ev]; // (what's happening, or what's about to)
  medal(ctx, x0 + 6, cy, 7, E ? ev : 'moon', (k.corrEv || full) && blink ? '#6a1458' : '#1e1430');
  pixelText(ctx, E ? E.name : 'CORRUPTION', x0 + 48, cy - 11, E ? (k.corrEv || !blink ? E.color : '#ffffff') : '#b9a0dc');
  // Moon Surge: the X key, dark while it recharges
  const sx = x0 + 87, ready = !(k.surgeCd > 0) && !shadowLoose(k);
  keycap(ctx, sx, cy - 5, 11, ready || k.surgeT > 0);
  if (!ready) { ctx.fillStyle = 'rgba(11,9,16,0.6)'; ctx.fillRect(sx + 1, cy - 4, 9, Math.ceil(9 * Math.min(1, k.surgeCd / surgeCdOf()))); }
  pixelText(ctx, 'X', sx + 6, cy - 2, ready ? '#ffffff' : '#857d97');
  // your health: a heart in a bigger medal, the bar, and the numbers on it
  const hf = Math.max(0, Math.min(1, k.hp / (k.maxHp || 1))), low = hf <= 0.35;
  const lag = k._hpLag = Math.max(hf, (k._hpLag ?? hf) - 0.6 / 60); // the part you just lost drains away slowly
  bar(ctx, x0 + 11, hy - 6, 87, 12, hf, low ? RAMP.low : RAMP.hp, lag);
  if (k.guard >= 1) { ctx.fillStyle = '#e4def0'; ctx.fillRect(x0 + 13, hy + 3, Math.ceil(83 * Math.min(1, k.guard / 30)), 1); }
  medal(ctx, x0 + 7, hy, 8, 'heart', low && blink && !k.dead ? '#7a2018' : '#2a0f1c');
  pixelText(ctx, k.dead ? 'DOWN' : Math.ceil(Math.max(0, k.hp)) + ' / ' + Math.round(k.maxHp), x0 + 57, hy - 3, '#ffffff');
}
// the small violet bar above each knight's health in the party panel (everyone can see everyone's corruption)
export function drawPartyCorruption(ctx, k, x, y, w) {
  const f = Math.min(1, (k.corr || 0) / (k === G.me ? corrMax() : 100));
  ctx.fillStyle = OUT; ctx.fillRect(x, y, w, 4);
  ctx.fillStyle = '#1e1430'; ctx.fillRect(x + 1, y + 1, w - 2, 2);
  if (f <= 0) return;
  ctx.fillStyle = f >= 1 ? (Math.floor(G.t * 6) % 2 ? '#ff5ad0' : VIOLET) : k.corrFlash > 0 ? VIOLET_L : VIOLET; ctx.fillRect(x + 1, y + 1, Math.ceil((w - 2) * f), 2);
  ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(x + 1, y + 1, Math.ceil((w - 2) * f), 1);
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
    const sc = crisp(1 + (t.stage || 0) * 0.14); ctx.save(); if (sc !== 1) { ctx.translate(x, y); ctx.scale(sc, sc); ctx.translate(-x, -y); } // (it grows as you bring it shards: workshop.js)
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
    ctx.restore();
    if (Math.random() < 0.1 + (t.stage || 0) * 0.04) G.particles.push({ x: x + rand(-10, 10) * sc, y, z: rand(14, 44) * sc, vx: 0, vy: 0, vz: 8, grav: 0, life: 0.9, max: 0.9, color: Math.random() < 0.5 ? VIOLET : '#c9c2f0', size: 1, _s: 1 });
  },
  light: t => [t.x, t.y - 34 * (1 + (t.stage || 0) * 0.14), 90 + (t.stage || 0) * 22, 0.8, VIOLET, 0.3 + (t.stage || 0) * 0.03],
};

// ---------------- setup
export function initCorruption() {
  G.onShard = onShard;
  initCurses(); G.surgeBlast = surgeBlast;
  G.shadowLoose = shadowLoose; G.shadowOut = shadowOut; G.looseMsg = looseMsg;
  SPECIAL.moonstone = MOONSTONE;
  PROMPT_Y.moonstone = 58;
  G.addCorruption = addCorruption;
  G.corrTick = corrTick;
  G.onSpawn = onSpawn;
  G.onMoonDeath = onMoonDeath;
  G.drawShadowEnemy = drawShadowEnemy;
  Enemy.prototype.hurt = shadowHurt(Enemy.prototype.hurt); // (hitting a shadow is like hitting a knight)
  G.cleanse = cleanse;
  hostHandlers.surge = doSurge;
  SPECIAL.moonremains = REMAINS;
  PROMPT_Y.moonremains = 24;
}
