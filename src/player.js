// The hooded adventurer: movement, dash, and whatever weapons are equipped (see weapons.js for each weapon's moves).

import { upgradeStats, itemOf } from './state.js';
import { G, input, key, ROOM, clamp, angDiff, dist, shake, hitstop, rand, TAU } from './state.js';
import { paintedHero, CELL } from './knight_art.js';
import { playerSprites, heroSprites, shieldSet, S, OUT, CRYSTALS } from './sprites.js';
import { spark, addText, ring, dust, banner, drawSlashes } from './fx.js';
import { slide, solidAt } from './world.js';
import { hitGap, groundGap, bodyGap, swingHits, nearX } from './hit.js';
import { FA, fxSlash } from './fx_art.js';
import { sfx } from './sfx.js';
import { weapon, HOLD_TIME, WEAPONS } from './weapons.js';
import { armorDef, armorStats } from './armor.js';
import { VIEW, knightDots } from './view.js';
import { accWeaponStats, accIn } from './acc_data.js';
import { accHit, accTick, accDash, accKill, accBlock, accHurt, accRevive, drawCape, drawCharm, drawAccWorld } from './accessories.js';
import { blessStats } from './blessings.js';
import { treeWeaponStats } from './moontree.js';
import { helmFx } from './helms.js';
import { slashStyle, sigHit, chargeSig, parrySig, whirlSig } from './signature.js';
import { ARROW } from './arrows.js';
import { drawTurned, snapTurn, bake } from './turn.js';
import { pixels } from './pixels.js';
import { castRune, weaponElements, weaponKill, dashEffects, retaliate, ELEMENTS, elemMul, elemOnHit, kbMul, elemBigHit } from './skills.js';
// which element each weapon upgrade stat belongs to (for the visible effects on your weapon)
const EL_OF_STAT = { burn: 'ember', chill: 'frost', static: 'storm', lunar: 'moon', gust: 'gale', poison: 'venom', quake: 'stone',
  emberKill: 'ember', firePatch: 'ember', shatter: 'frost', deepFreeze: 'frost', icicles: 'frost', chain: 'storm', thunderKill: 'storm',
  leech: 'moon', motes: 'moon', cyclone: 'gale', haste: 'gale', plague: 'venom', corrode: 'venom', fissure: 'stone', guardOnHit: 'stone' };
const ARMOR_EL = { dashZap: 'storm', killReset: 'moon', dashGust: 'gale', dashQuake: 'stone' };

const GUARD_SOAK = 0.6, GUARD_WAIT = 6, GUARD_REFILL = 2; // share of a hit guard can take, seconds without a hit before it refills, how fast (a second)
// ---- General feel knobs. Per-weapon numbers live in weapons.js.
export const TUNING = {
  moveSpeed: 95,
  blockMoveMult: 0.3,      // move speed while blocking (attacking of any kind = no movement)
  dashSpeed: 500,         // starting dash speed; it eases out over dashTime (~75px total)
  dashTime: 0.18, dashCooldown: 0.45, dashIframes: 0.22,
  parryWindow: 0.2,        // seconds after raising the shield that count as a parry
  blockAngle: 1.35,        // radians either side of aim that the shield covers
  comboWindow: 0.32,       // time after a swing to continue the combo
  hurtIframes: 0.75,
  maxHp: 100,
};

const GLOVE = '#5e4636';

// How legs look with each kind of boots: pants color(s), boot color, boot highlight, boot height.
const LEG_STYLE = {
  none:          { pants: ['#2b2536'], boot: '#5a4434', hi: '#7a5e48', bootH: 2 },
  leather_boots: { pants: ['#2b2536'], boot: '#8a5a34', hi: '#b9844e', bootH: 3, cuff: '#5e3a22' },
  chain_greaves: { pants: ['#8d93a8', '#5d6378'], boot: '#5d6378', hi: '#8d93a8', bootH: 2 },
  iron_sabatons: { pants: ['#b8bfd2'], boot: '#7d859c', hi: '#eef1f8', bootH: 3, knee: '#eef1f8' },
  mystic_slippers: { pants: ['#3a2560'], boot: '#5b3a8c', hi: '#e0b84a', bootH: 2 },
  moon_greaves:  { pants: ['#a9b9e0', '#6f7fae'], boot: '#6f7fae', hi: '#eef4ff', bootH: 3, knee: '#8fe3ff' },
  ranger_boots:  { pants: ['#3f7a2a'], boot: '#5e3a22', hi: '#8a5a34', bootH: 4, cuff: '#5fa83a' },
  gladiator_greaves: { pants: ['#c8843a', '#8a5424'], boot: '#8a5424', hi: '#f0b860', bootH: 3, knee: '#f0b860' },
  shadow_treads: { pants: ['#241d33'], boot: '#16111f', hi: '#5a2a99', bootH: 3, cuff: '#a35cf0' },
  frost_greaves: { pants: ['#cfeaf8', '#7fa8c8'], boot: '#7fa8c8', hi: '#ffffff', bootH: 3, knee: '#5fd8ff' },
  flame_sabatons: { pants: ['#7a2020'], boot: '#4a1414', hi: '#e0b84a', bootH: 3, knee: '#f07a2a', cuff: '#e0b84a' },
  storm_boots:   { pants: ['#4a5274', '#2c3148'], boot: '#2c3148', hi: '#f2d43a', bootH: 3, knee: '#f2d43a' },
  wolf_boots:    { pants: ['#555a68'], boot: '#6a4a32', hi: '#b8bdc8', bootH: 4, cuff: '#b8bdc8' },
  stag_greaves:  { pants: ['#4a7a62', '#2a4a3c'], boot: '#2a4a3c', hi: '#e6d4a8', bootH: 3, knee: '#8ff0b0' },
  grove_boots:   { pants: ['#7a5a3c', '#4a3222'], boot: '#4a3222', hi: '#5fa04a', bootH: 4, cuff: '#5fa04a', knee: '#ffd23f' },
  plague_boots:  { pants: ['#2a2433'], boot: '#17121f', hi: '#7a5a3a', bootH: 3, cuff: '#7a5a3a' },
  bone_greaves:  { pants: ['#2a2433'], boot: '#a89a7c', hi: '#fff8e6', bootH: 3, knee: '#e8dfc8' },
  ronin_tabi:    { pants: ['#2a2228'], boot: '#1a1418', hi: '#c84a3a', bootH: 3, cuff: '#c84a3a' },
  diver_boots:   { pants: ['#8a7a5a'], boot: '#3a3a44', hi: '#c8923a', bootH: 4, cuff: '#c8923a', knee: '#f2cf7a' },
  void_greaves:  { pants: ['#2a2140', '#140f22'], boot: '#140f22', hi: '#c48cff', bootH: 3, knee: '#c48cff' },
};
// The scarf is your character's color (the one picked with 1-6), so players can tell each other apart. A chestplate takes its place.
const scarfColors = () => { const c = CRYSTALS[G.crystal]; return { mid: c.mid, dark: c.dark, stripe: c.light }; };
const BTN = { left: { held: 'lmb', buf: 'atkBuffer' }, right: { held: 'rmb', buf: 'rmbBuffer' } };

// ---- Element tint for weapons: the sprite is recolored toward its strongest element (more for stronger
// upgrades), with a soft pulsing outline glow. Cached per image + element + level.
const tintCache = new Map();
const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function tinted(img, el, n) {
  const key = img, sub = el + n;
  let m = tintCache.get(key); if (!m) tintCache.set(key, m = {});
  if (m[sub]) return m[sub];
  const w = img.width, hgt = img.height, c = ELEMENTS[el];
  const make = () => { const cv = document.createElement('canvas'); cv.width = w; cv.height = hgt; return cv; };
  const t = make(), tx = t.getContext('2d'); tx.drawImage(img, 0, 0);
  const d = tx.getImageData(0, 0, w, hgt), px = d.data, out = hexRGB(OUT);
  const D = hexRGB(c.dark), M = hexRGB(c.mid), L = hexRGB(c.light), amt = Math.min(0.72, 0.22 + n * 0.07);
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3] || (px[i] === out[0] && px[i + 1] === out[1] && px[i + 2] === out[2])) continue;
    const lum = (px[i] * 0.3 + px[i + 1] * 0.55 + px[i + 2] * 0.15) / 255;
    const tg = lum < 0.45 ? D.map((v, j) => v + (M[j] - v) * lum / 0.45) : M.map((v, j) => v + (L[j] - v) * (lum - 0.45) / 0.55);
    for (let j = 0; j < 3; j++) px[i + j] = Math.round(px[i + j] + (tg[j] - px[i + j]) * amt);
  }
  tx.putImageData(d, 0, 0);
  const g = make(), gx = g.getContext('2d'); // solid silhouette for the glow
  gx.drawImage(img, 0, 0); gx.globalCompositeOperation = 'source-in'; gx.fillStyle = c.light; gx.fillRect(0, 0, w, hgt);
  return (m[sub] = { img: t, glow: g });
}
const strongest = lv => { let best = null, bn = 0; for (const [el, n] of Object.entries(lv)) if (n > bn) { bn = n; best = el; } return best ? [best, bn] : null; };

// The painted knight is drawn at about 0.75 of its painted size, its weapons a touch larger: whole screen dots per pixel, see view.js.
// It's painted first on this layer, dot for dot as it goes on screen. Only in small windows (2 dots per game pixel) that can't be done:
// there it's painted three dots to a pixel and every second dot goes on screen (the left half takes the other dot of each pair, so both
// sides of the face come out the same).
const KS = 0.75, WS = 1.15, DOTS = 3;
const layers = {};
function layerFor(half, even) { // half = how far it must reach from the feet, in world pixels
  const n = even ? (half > 72 ? 256 : 144) * VIEW.D : half > 72 ? 1024 : 576; if (layers[n]) return layers[n];
  if (Object.keys(layers).length > 3) for (const k in layers) delete layers[k]; // (the window was resized)
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = n; return (layers[n] = { c, g, n }); // (cell: two of its dots are one screen pixel, see turn.js)
}

export class Player {
  constructor(x, y) {
    Object.assign(this, {
      x, y, vx: 0, vy: 0, ivx: 0, ivy: 0, r: 8,
      hp: TUNING.maxHp, maxHp: TUNING.maxHp,
      face: 1, aim: 0, state: 'idle', moving: false,
      action: null, cds: {}, comboKey: null, comboStep: -1, comboTimer: 0,
      atkBuffer: 0, rmbBuffer: 0, dashBuffer: 0, bowSnap: 0,
      dashT: 0, dashCd: 0, dashDir: { x: 1, y: 0 }, iframes: 0, afterT: 0,
      blocking: false, blockT: 0, blockSlot: 'main', guardBreak: 0,
      runeCd: { rune1: 0, rune2: 0 }, runeMax: { rune1: 1, rune2: 1 }, eBuffer: 0, castT: 0, noRuneWarn: 0, glaive: null,
      walkT: 0, flash: 0, dead: false, lookAng: 0, lastMouse: { x: 0, y: 0 }, landT: 0, dashFlash: 0,
    });
  }
  get cx() { return this.x; }
  get cy() { return this.y - 14; }

  // Runs every frame, even during hit-stop, so button presses are never lost.
  bufferInput() {
    if (input.lmbPressed) this.atkBuffer = 0.2;
    if (input.rmbPressed) this.rmbBuffer = 0.2;
    if (input.pressed.has('KeyE')) this.eBuffer = 0.2;
    if (input.pressed.has('Space')) this.dashBuffer = 0.12;
  }

  update(dt) {
    if (this.dead) return;
    const m = G.mouse;
    this.aim = Math.atan2(m.y - this.cy, m.x - this.cx);

    for (const k of ['iframes', 'dashCd', 'comboTimer', 'atkBuffer', 'rmbBuffer', 'dashBuffer', 'flash', 'guardBreak', 'bowSnap', 'landT', 'dashFlash', 'eBuffer', 'castT', 'noRuneWarn', 'hasteT', 'dashStrikeT'])
      this[k] = Math.max(0, this[k] - dt);
    for (const k in this.cds) this.cds[k] = Math.max(0, this.cds[k] - dt);
    this.refreshStats();
    this.passive(dt);
    for (const k in this.runeCd) this.runeCd[k] = Math.max(0, this.runeCd[k] - dt);
    let mx = 0, my = 0;
    if (key('KeyA', 'ArrowLeft')) mx -= 1;
    if (key('KeyD', 'ArrowRight')) mx += 1;
    if (key('KeyW', 'ArrowUp')) my -= 1;
    if (key('KeyS', 'ArrowDown')) my += 1;
    const ml = Math.hypot(mx, my);
    if (ml) { mx /= ml; my /= ml; }
    this.moving = ml > 0;

    // --- Dash (cancels anything)
    if (this.dashBuffer > 0 && this.dashCd <= 0 && this.state !== 'dash' && this.guardBreak <= 0) {
      this.dashBuffer = 0;
      const dx = ml ? mx : Math.cos(this.lookAng), dy = ml ? my : Math.sin(this.lookAng);
      this.dashDir = { x: dx, y: dy };
      this.state = 'dash'; this.action = null; this.blocking = false;
      const ast = armorStats();
      this.dashT = TUNING.dashTime; this.dashCd = TUNING.dashCooldown * (1 - Math.min(0.5, ast.dashCd));
      this.dashMul = 1 + (ast.dashDist || 0); this.dashHit = ast.dashHit || 0; this.dashHits = new Set();
      this.iframes = Math.max(this.iframes, TUNING.dashIframes);
      this.ivx = this.ivy = 0;
      this.dashFlash = 0.05; this.afterT = 0;
      this.iframes = Math.max(this.iframes, TUNING.dashIframes + (ast.dashIfr || 0));
      this.dashFx('start');
      this.lookAng = Math.atan2(dy, dx);
      if (Math.abs(dx) > 0.1) this.face = dx > 0 ? 1 : -1;
      // Burst: kick-off puff behind you, a ring at your feet, a tiny camera push.
      sfx.dash();
      ring(this.x, this.y, '#ffffff', 1, 14, 0.18);
      for (let i = 0; i < 8; i++) {
        const a = Math.atan2(-dy, -dx) + rand(-0.9, 0.9), s = rand(40, 110);
        G.particles.push({ x: this.x, y: this.y - 1, z: rand(0, 3), vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: rand(10, 40), grav: 120, life: 0.35, max: 0.35, color: '#8a8299', size: 2 });
      }
      G.kickX += dx * 1.5; G.kickY += dy * 1.5;
    }

    if (this.state === 'dash') {
      this.dashT -= dt;
      const k = 1 - this.dashT / TUNING.dashTime;          // 0 -> 1 over the dash
      const spd = TUNING.dashSpeed * (this.dashMul || 1) * (1 - 0.55 * k * k);    // fast start, eases out (Fleetfoot boots: farther)
      if (this.dashHit) for (const e of G.enemies) { // Shoulder Charge boots
        if (e.dead || this.dashHits.has(e) || groundGap(e, this.x, this.y) > 9) continue;
        this.dashHits.add(e); this.hurtFoe(e, Math.round(this.dashHit), this.dashDir.x, this.dashDir.y, 220, false, 0.3); hitstop(0.03); shake(0.8); sfx.hit(false);
      }
      this.vx = this.dashDir.x * spd;
      this.vy = this.dashDir.y * spd;
      this.trail(dt);
      this.dashFx('tick');
      // speed streaks
      if (Math.random() < 0.7) {
        const side = rand(-7, 7);
        G.particles.push({ x: this.x - this.dashDir.y * side, y: this.y - 8 + this.dashDir.x * side * 0.5, z: 0, vx: -this.dashDir.x * 60, vy: -this.dashDir.y * 60, vz: 0, grav: 0, life: 0.12, max: 0.12, color: CRYSTALS[G.crystal].light, size: 1 });
      }
      if (this.dashT <= 0) {
        this.state = 'idle'; this.vx *= 0.25; this.vy *= 0.25;
        this.landT = 0.12; // little skid / squash on landing
        dust(this.x, this.y, 4); sfx.skid();
        this.dashStrikeT = 0.8; // Quickdraw upgrade: attacks right after a dash hit harder
        this.dashFx('end');
      }
    } else {
      // Rune skills: right click and E. Casting cancels whatever you were doing.
      if (this.guardBreak <= 0) {
        if (this.rmbBuffer > 0 && this.cast('rune1')) this.rmbBuffer = 0;
        if (this.eBuffer > 0 && this.cast('rune2')) this.eBuffer = 0;
      }
      if (this.action) this.updateAction(dt);
      if (!this.action && this.guardBreak <= 0) this.chooseAction(dt);
      else if (!this.action) this.blocking = false;

      const a = this.action;
      if (a && a.kind === 'lunge') {
        this.vx = Math.cos(a.angle) * a.ab.speed;
        this.vy = Math.sin(a.angle) * a.ab.speed;
      } else {
        let spd = TUNING.moveSpeed * armorStats().speed * (this.hasteT > 0 ? 1 + (this.haste || 0) : 1);
        if (this.blocking) spd *= TUNING.blockMoveMult;
        if (a && a.kind === 'whirl') spd *= a.w.alt.moveMult;              // you can walk while whirling the flail
        else if (a && !(a.kind === 'press' && this.blocking)) spd = 0;                // no moving while attacking, charging or drawing the bow
        if (this.guardBreak > 0) spd = 0;
        if (G.deepAt?.(this.x, this.y) && !armorStats().waders) spd *= 0.55; // wading through deep water (dashing still works)
        const acc = 1 - Math.exp(-20 * dt);
        this.vx += (mx * spd - this.vx) * acc;
        this.vy += (my * spd - this.vy) * acc;
      }
      // Face whatever you did last: attacking/blocking faces the mouse, walking faces where you walk,
      // and moving the mouse while standing still turns you toward it.
      const mouseMoved = Math.hypot(m.x - this.lastMouse.x, m.y - this.lastMouse.y) > 1.5;
      if (a && (a.kind === 'swing' || a.kind === 'lunge')) this.lookAng = a.angle;
      else if (a || this.blocking) this.lookAng = this.aim;
      else if (this.moving && this.guardBreak <= 0) this.lookAng = Math.atan2(my, mx);
      else if (mouseMoved) this.lookAng = this.aim;
      if (Math.abs(Math.cos(this.lookAng)) > 0.05) this.face = Math.cos(this.lookAng) >= 0 ? 1 : -1;
    }

    this.lastMouse.x = m.x; this.lastMouse.y = m.y;
    if (this.moving && !this.action) this.walkT += dt;
    const ox = this.x, oy = this.y;
    this.x += (this.vx + this.ivx) * dt;
    this.y += (this.vy + this.ivy) * dt;
    const decay = Math.exp(-12 * dt);
    this.ivx *= decay; this.ivy *= decay;

    // Walls, pillars and locked doors
    if (slide(this, ox, oy, this.r * 0.8)) { this.ivx *= 0.5; this.ivy *= 0.5; }
  }

  trail(dt) {
    this.afterT -= dt;
    if (this.afterT <= 0) { this.afterT = 0.018; G.afterimages.push({ x: this.x, y: this.y, face: this.face, back: Math.sin(this.lookAng) < -0.45, front: Math.sin(this.lookAng) > 0.6, life: 0.22 }); }
  }

  // ---------------- choosing what to do with the buttons
  // Left click only: tap = primary attack, hold = the weapon's special (charge, or block for the shield).
  chooseAction(dt) {
    this.blocking = false;
    if (this.atkBuffer <= 0) return;
    this.atkBuffer = 0;
    const w = weapon();
    if (this.glaive && !G.spells.includes(this.glaive)) this.glaive = null;
    if (w.base === 'glaive' && this.glaive) { this.glaive.again = true; return; } // clicked while it's flying: throw again the moment it's back
    if (w.alt && input.lmb) {
      // Still holding: wait to see if it's a tap or a hold. The shield goes up right away so parries are instant.
      this.action = { kind: 'press', t: 0, w, slot: 'main' };
      if (w.alt.type === 'block') { this.blocking = true; this.blockT = 0; this.blockSlot = 'main'; }
      return;
    }
    this.startPrimary(w);
  }

  startPrimary(w) {
    const ab = w.primary, s = { w, slot: 'main', mode: 'primary' };
    if (ab.type === 'combo') return this.startCombo(s, ab, 'left');
    if (ab.type === 'shoot') {
      const shot = ab.shots[this.nextStep(w, ab.shots.length)];
      this.action = { kind: 'load', t: 0, dur: shot.load, ab: shot, w, slot: 'main', btn: 'left', combo: true };
      return;
    }
    if (ab.type === 'throw') {
      const th = ab.throws[this.nextStep(w, ab.throws.length)];
      this.action = { kind: 'throw', t: 0, dur: 0.09, ab: th, w, slot: 'main', combo: true };
      return;
    }
    if (ab.type === 'bash') return this.startLunge(ab.steps[this.nextStep(w, ab.steps.length)], w, false, true);
  }

  // Which hit of a 3-hit combo comes next (keeps going only if you click again soon after the last hit).
  nextStep(w, n) {
    const step = this.comboTimer > 0 && this.comboKey === w.key + ':main' ? (this.comboStep + 1) % n : 0;
    this.comboKey = w.key + ':main'; this.comboStep = step; this.comboTimer = 0;
    return step;
  }

  // Dash attack (shield bash, dagger stab-dash). `ab`: { dur, speed, dmg, kb, stun? }
  startLunge(ab, w, iframes, combo = false) {
    this.blocking = false;
    const s = this.wm();
    if (s.lungeDist) ab = { ...ab, dur: ab.dur * (1 + s.lungeDist) };
    if (s.bashDmg && w.base === 'shield') ab = { ...ab, dmg: Math.round(ab.dmg * (1 + s.bashDmg)) };
    if (iframes && s.knives) for (let i = 0; i < s.knives; i++) this.fireArrow({ dmg: 6, speed: 420, kb: 80, angOff: (i - (s.knives - 1) / 2) * 0.25 });
    this.action = { kind: 'lunge', t: 0, ab, w, slot: 'main', btn: 'left', angle: this.aim, hit: new Set(), combo };
    if (iframes) this.iframes = Math.max(this.iframes, ab.dur);
    this.ivx = this.ivy = 0;
    sfx.dash(); sfx.weapon(w.key, ab.big ? 'swingBig' : 'swing', this.comboStep || 0);
  }

  startCombo(s, ab, btn) {
    const ck = s.w.key + ':' + s.slot;
    const step = this.comboTimer > 0 && this.comboKey === ck ? (this.comboStep + 1) % ab.swings.length : 0;
    this.comboKey = ck; this.comboStep = step;
    this.startSwing(ab.swings[step], s, 'primary', btn, step, ab.swings.length);
  }

  // ---- forge upgrades on the equipped weapon
  wm() {
    const it = itemOf('main'), s = upgradeStats(it), inn = it && WEAPONS[it.type]?.innate;
    if (inn) for (const [k, v] of Object.entries(inn)) s[k] = (s[k] || 0) + v;
    for (const [k, v] of Object.entries(accWeaponStats())) s[k] = (s[k] || 0) + v; // rings, capes...
    for (const [k, v] of Object.entries(treeWeaponStats((it && WEAPONS[it.type]?.base) || weapon().base))) s[k] = (s[k] || 0) + v; // the Moonstone's weapon skills
    return s;
  }
  // Every weapon hit goes through here so upgrades apply (damage, knockback, elements).
  // `quiet`: a big hit whose element bursts (whirlwinds, moonlight...) already went off.
  hitEnemy(e, dmg, dx, dy, kb, big, stun = 0, quiet = false) {
    let s = this.wm();
    const hs = this.action?.w?.handStats, hd = this.action?.def?.hand; // a blade's own element (Ember & Rime)
    if (hs && hd) { s = { ...s }; for (const h of hd === 'both' ? ['main', 'off'] : [hd]) for (const [k, v] of Object.entries(hs[h] || {})) s[k] = (s[k] || 0) + v; }
    let m = e.hp < e.maxHp * 0.4 ? 1 + (s.execute || 0) : 1;
    if (e.chill > 0 && s.shatter) m *= 1 + s.shatter;          // Shatter: more damage to chilled enemies
    if (e.poison > 0 && s.corrode) m *= 1 + s.corrode;         // Corrode: more damage to poisoned enemies
    if (this.dashStrikeT > 0 && s.dashStrike) m *= 1 + s.dashStrike; // Quickdraw
    m *= G.curseDmg?.(this, e) ?? 1; // New Moon: hits from the dark (curses.js)
    m *= elemMul(e); // the Moonstone's element skills (Brittle, Virulence, Moonmark, Cracked Armor)
    const crit = s.crit && Math.random() < s.crit;
    if (crit) m *= 2;
    const wasAlive = !e.dead;
    const bl = blessStats();
    const d = dmg * (1 + (s.dmg || 0) + (bl.dmg || 0)) * (big ? 1 + (s.finisher || 0) + (s.bigStun || 0) * 0.4 : 1) * (1 + (s.stunAll || 0) * 0.4) * m; // (stun upgrades hit harder now: nothing stuns)
    if (bl.lifesteal && !e.prop && !e.dead) this.hp = Math.min(this.maxHp, this.hp + d * bl.lifesteal * (1 + (this.healUp || 0))); // Blood Moon / Vampire
    let k = kb * (1 + (s.kb || 0) + (s.gust || 0)) * kbMul();
    if (big && s.hook) k = -Math.abs(k) * Math.min(0.9, s.hook); // Hook: big hits pull enemies in
    e.hurt(Math.max(1, Math.round(d)), dx, dy, k, big, stun);
    G.curseHit?.(this, e, d);
    if (this.action && /swing|lunge|whirl/.test(this.action.kind)) { sigHit(this.action.w, e, big); accHit(this, e); } // the weapon's own hit burst, accessory on-hit powers
    elemOnHit(e);
    if (big && !e.prop) elemBigHit(this, e);
    if (crit) { spark(e.x, e.y - e.z - e.h / 2, 0, '#ffe066', 8, 110); addText(e.x, e.y - e.z - e.h - 14, 'CRIT', '#ffe066'); }
    if (e.prop) return; // crates and urns: no on-kill or element effects
    if (wasAlive && e.dead) {
      if (s.lifeOnKill) this.heal(s.lifeOnKill);
      weaponKill(e, s);
      const st = armorStats();
      accKill(this);
      if (st.killReset && Math.random() < st.killReset) { this.dashCd = 0; ring(this.x, this.y, '#a9a2ff', 1, 14, 0.2); } // Lunar Step
    }
    weaponElements(e, s, big && !quiet);
  }
  // Charged attacks: Taut upgrades add damage.
  charged(o) {
    const m = 1 + (this.wm().chargeDmg || 0);
    if (m === 1) return o;
    const r = { ...o, dmg: Math.round(o.dmg * m) };
    if (o.wave) r.wave = { ...o.wave, dmg: Math.round(o.wave.dmg * m) };
    return r;
  }
  // Attack speed and reach upgrades.
  scaleSwing(def, src) {
    const s = this.wm(), sp = 1 + (s.speed || 0) + (src === 'primary' ? s.comboSpeed || 0 : 0);
    let rg = 1 + (s.range || 0);
    if (def.pose === 'thrust') rg += s.thrustRange || 0;
    if (def.spin && s.spinBoost) { rg += s.spinBoost; def = { ...def, dmg: Math.round(def.dmg * (1 + s.spinBoost)) }; }
    if (s.arc && !def.spin) def = { ...def, arc: Math.min(Math.PI, def.arc * (1 + s.arc)), fxW: def.fxW && def.fxW * (1 + s.arc / 2) };
    if (src === 'alt' && s.altStun) def = { ...def, dmg: Math.round(def.dmg * (1 + s.altStun * 0.4)) };
    if (sp === 1 && rg === 1) return def;
    return { ...def, wind: def.wind / sp, active: def.active / sp, recover: def.recover / sp, range: def.range * rg, fx: def.fx * rg,
      reach: def.reach && def.reach * rg, aoe: def.aoe && def.aoe * rg };
  }
  // Guard: a grey shield bar that soaks damage before your HP (Stoneskin armor, Stonehide weapons).
  addGuard(n) { const g = this.guard || 0; this.guard = Math.max(g, Math.min(Math.max(20, armorStats().guard || 0), g + n)); }
  // Max HP from armor upgrades.
  refreshStats() {
    const st = armorStats(), m = TUNING.maxHp + Math.round(st.maxHp);
    this.healUp = st.healUp || 0; this.dodgeHeal = st.dodgeHeal || 0;
    if (m !== this.maxHp) { this.hp = Math.max(1, Math.min(m, this.hp + Math.max(0, m - this.maxHp))); this.maxHp = m; }
  }

  startSwing(def, s, src, btn, step = 0, n = 1) {
    def = this.scaleSwing(def, src);
    const dir = def.pose === 'smash' ? (Math.cos(this.aim) >= 0 ? 1 : -1) : def.dir;
    this.action = { kind: 'swing', def, w: s.w, slot: s.slot, spec: s, src, btn, step, n, t: 0, angle: this.aim, dir, hit: new Set(), active: false, landed: false, smashed: false };
    this.blocking = false;
    this[BTN[btn].buf] = 0;
    this.vx = this.vy = 0; // plant your feet
  }

  swingRange(a) {
    const d = a.def;
    if (d.pose === 'smash') return { from: a.angle - a.dir * 2.4, to: a.angle + a.dir * 0.15 };
    return { from: a.angle - a.dir * d.arc, to: a.angle + a.dir * d.arc };
  }

  updateAction(dt) {
    const a = this.action;
    a.t += dt;
    switch (a.kind) {
      case 'swing': return this.updateSwing(a);
      case 'press': {
        if (this.blocking) this.blockT += dt;
        if (!input.lmb) { // let go
          this.action = null; this.blocking = false;
          if (a.t < HOLD_TIME) this.startPrimary(a.w); // it was a tap
          return;
        }
        if (a.t >= HOLD_TIME && a.w.alt.type === 'charge') this.action = { kind: 'charge', t: 0, ab: a.w.alt, w: a.w, slot: 'main', btn: 'left', full: false };
        if (a.t >= HOLD_TIME && a.w.alt.type === 'whirl') {
          const s = this.wm(), al = a.w.alt;
          this.action = { kind: 'whirl', t: 0, w: { ...a.w, alt: { ...al, radius: al.radius * (1 + (s.whirlRadius || 0)), dmg: Math.round(al.dmg * (1 + (s.whirlDmg || 0))) } }, slot: 'main', ang: this.aim, hits: new Map() };
        }
        return;
      }
      case 'lunge': {
        this.trail(dt);
        for (const e of G.enemies) {
          if (e.dead || a.hit.has(e)) continue;
          if (bodyGap(e, this.cx, this.cy) < 14 && groundGap(e, this.x, this.y) < 26) {
            a.hit.add(e);
            G.player.hitEnemy(e, a.ab.dmg, Math.cos(a.angle), Math.sin(a.angle), a.ab.kb, true, a.ab.stun || 0);
            G.impacts.push({ x: e.x, y: e.y - e.z - e.h / 2, ang: a.angle + 1.2, t: 0, life: 0.12, big: false });
            hitstop(a.ab.big ? 0.09 : 0.05); shake(a.ab.big ? 1.8 : 0.8); sfx.weapon(a.w.key, a.ab.big ? 'hitBig' : 'hit', this.comboStep || 0);
          }
        }
        if (a.t >= a.ab.dur) {
          this.vx *= 0.2; this.vy *= 0.2;
          this.action = { kind: 'recover', t: 0, dur: a.ab.big ? 0.2 : 0.1, slot: a.slot, w: a.w };
          if (a.combo) this.comboTimer = TUNING.comboWindow + 0.1;
        }
        return;
      }
      case 'load': // bow: pull the string back, then loose the arrow
        if (a.t >= a.dur) {
          const ab = a.ab;
          const n = (ab.multi || 1) + (this.wm().multi || 0);
          for (let i = 0; i < n; i++) this.fireArrow({ dmg: ab.dmg, speed: ab.speed, kb: ab.kb, pierce: ab.pierce || 1, angOff: (i - (n - 1) / 2) * (ab.spread || 0.15) });
          this.action = { kind: 'recover', t: 0, dur: ab.recover, slot: a.slot, w: a.w };
          if (a.combo) this.comboTimer = TUNING.comboWindow + 0.1;
        }
        return;
      case 'charge': {
        const k = Math.min(1, a.t / (a.ab.max * (1 - Math.min(0.6, this.wm().charge || 0))));
        const c = CRYSTALS[G.crystal];
        if (k >= 1 && !a.full) {
          a.full = true;
          sfx.weapon(a.w.key, 'charge');
          ring(this.x, this.y, '#ffffff', 2, 22, 0.25);
          spark(this.cx, this.cy, 6, c.light, 10, 80);
        }
        if (!a.full && Math.random() < 0.5) {
          const ang = rand(0, TAU);
          G.particles.push({ x: this.x + Math.cos(ang) * 18, y: this.y + Math.sin(ang) * 10, z: 13, vx: -Math.cos(ang) * 60, vy: -Math.sin(ang) * 34, vz: 0, grav: 0, life: 0.25, max: 0.25, color: c.light, size: 1 });
        }
        if (!input[BTN[a.btn].held]) {
          const kk = Math.max(0.25, k), made = this.charged(a.ab.make(kk));
          this.action = null;
          if (a.ab.release === 'swing') this.startSwing(made, { w: a.w, slot: a.slot }, 'alt', a.btn);
          else if (a.ab.release === 'lunge') this.startLunge(made, a.w, true);
          else if (a.ab.release === 'throw') this.action = { kind: 'throw', t: 0, dur: 0.09, ab: made, w: a.w, slot: 'main' };
          else {
            this.fireArrow(made);
            this.action = { kind: 'recover', t: 0, dur: 0.2, w: a.w, slot: a.slot };
          }
          if (made.sig) chargeSig(this, this.action?.kind === 'swing' ? this.action.def : made, kk); // Legendary charge attacks
        }
        return;
      }
      case 'recover':
        if (a.t >= a.dur) this.action = null;
        return;
      case 'throw': // glaive leaves your hand at the end of the wind-up
        if (a.t >= a.dur) { this.throwGlaive(a.ab, a.combo); this.action = { kind: 'recover', t: 0, dur: 0.12, slot: 'main', w: a.w }; }
        return;
      case 'whirl': { // flail spinning around you while the button is held
        const al = a.w.alt;
        if (!input.lmb) { this.action = { kind: 'recover', t: 0, dur: 0.15, slot: 'main', w: a.w }; whirlSig(this, a.w, a.t); return; }
        const prev = a.ang;
        a.ang += dt * 12 * this.face;
        if (Math.floor(a.ang / Math.PI) !== Math.floor(prev / Math.PI)) sfx.weapon(a.w.key, 'swing', (a.half = (a.half || 0) + 1));
        const bx = this.x + Math.cos(a.ang) * al.radius, by = this.y + Math.sin(a.ang) * al.radius * 0.6;
        for (const e of G.enemies) {
          if (e.dead || a.t - (a.hits.get(e) ?? -9) < al.every || hitGap(e, bx, by, 12) > 9) continue;
          a.hits.set(e, a.t);
          const nx = e.x - this.x, ny = e.y - this.y, l = Math.hypot(nx, ny) || 1;
          G.player.hitEnemy(e, al.dmg, nx / l, ny / l, al.kb, false, 0.1);
          G.impacts.push({ x: e.x, y: e.y - e.z - e.h / 2, ang: a.ang + 1.5, t: 0, life: 0.1, big: false });
          hitstop(0.03); shake(0.6); sfx.weapon(a.w.key, 'hit');
        }
        for (const b of G.projectiles) if (b.owner === 'enemy' && dist(bx, by, b.x, b.y) < 10) { b.dead = true; spark(b.x, b.y, b.z, '#ffffff', 5, 80); }
        return;
      }
    }
  }

  updateSwing(a) {
    const d = a.def;
    if (!a.active && a.t >= d.wind) {
      a.active = true;
      this.ivx += Math.cos(a.angle) * d.lunge;
      this.ivy += Math.sin(a.angle) * d.lunge * 0.8;
      sfx.weapon(a.w.key, d.big ? 'swingBig' : 'swing', a.step);
      if (d.big) dust(this.x, this.y, 4);
      if (d.shock) {
        const fx = this.x + Math.cos(a.angle) * 16, fy = this.y + Math.sin(a.angle) * 12;
        ring(fx, fy, '#ffffff', 2, d.shock, 0.22); ring(fx, fy, CRYSTALS[G.crystal].mid, 2, d.shock * 0.7, 0.3); dust(fx, fy, 6);
      }
      if (d.wave) this.launchWave(a.angle, d.wave);
      if (d.waves) for (const [da, wv] of d.waves) this.launchWave(a.angle + da, wv); // (two waves in an X)
      const sty = slashStyle(a.w, d.hand); // a better weapon's own trail (signature.js)
      if (d.fx) {
        const { from, to } = this.swingRange(a), life0 = d.active + (d.big ? 0.18 : 0.13) + (sty && sty.lvl >= 3 ? 0.06 : 0);
        G.slashes.push({ owner: this, from, to, R: d.fx, w: d.fxW, t: 0, active: d.active, life0, life: life0 + (sty?.linger || 0), big: !!d.big, style: sty });
        if (a.w.dual && d.hand === 'both' && d.arc <= 2.2) G.slashes.push({ ...G.slashes[G.slashes.length - 1], from: to, to: from, style: slashStyle(a.w, 'off') }); // the other blade's cut, crossing it
      } else if (sty && d.pose === 'thrust') {
        G.slashes.push({ owner: this, stab: true, ang: a.angle, len: d.range, t: 0, active: d.active, life0: d.active + 0.14, life: d.active + 0.14, style: sty });
      }
    }
    if (d.hitAt === 'end') {
      if (!a.smashed && a.t >= d.wind + d.active) { a.smashed = true; this.smash(a); }
    } else if (a.active && a.t <= d.wind + d.active) this.checkHits(a);

    const end = d.wind + d.active + d.recover;
    const isLast = a.step === a.n - 1;
    // Buffered click during recovery chains straight into the next combo swing.
    if (a.src === 'primary' && this[BTN[a.btn].buf] > 0 && !isLast && a.t >= d.wind + d.active + d.recover * 0.35) {
      this.comboTimer = TUNING.comboWindow;
      this.startCombo(a.spec, a.spec.w.primary, a.btn);
      return;
    }
    if (a.t >= end) {
      this.action = null;
      if (a.src === 'primary') this.comboTimer = isLast ? 0 : TUNING.comboWindow;
    }
  }

  landHit(a) {
    if (a.landed) return;
    a.landed = true;
    const d = a.def;
    hitstop(d.hitstop);
    shake(d.shake);
    G.kickX += Math.cos(a.angle) * d.kick;
    G.kickY += Math.sin(a.angle) * d.kick;
    sfx.weapon(a.w.key, d.big ? 'hitBig' : 'hit', a.step);
  }

  checkHits(a) {
    const d = a.def, px = this.cx, py = this.cy;
    let landed = false;
    for (const e of G.enemies) {
      if (e.dead || a.hit.has(e)) continue;
      const ang = swingHits(e, this.x, this.y, px, py, a.angle, d.range, d.spin ? 9 : d.arc);
      if (ang === null) continue;
      const ex = e.x, ey = e.y - e.z - e.h / 2;
      a.hit.add(e);
      G.player.hitEnemy(e, d.dmg, Math.cos(ang), Math.sin(ang), d.kb, d.big, d.stun);
      G.impacts.push({ x: ex, y: ey, ang: ang + a.dir * 1.2, t: 0, life: d.big ? 0.16 : 0.11, big: !!d.big });
      landed = true;
    }
    // Slashing enemy shots destroys them; big swings knock them back as your own.
    for (const b of G.projectiles) {
      if (b.owner !== 'enemy' || b.dead) continue;
      const by = b.y - b.z, dd = dist(px, py, b.x, by);
      if (dd > d.range + 3) continue;
      const ang = Math.atan2(by - py, b.x - px);
      if (!d.spin && Math.abs(angDiff(a.angle, ang)) > d.arc) continue;
      if (d.big) {
        const sp = Math.hypot(b.vx, b.vy) * 1.8;
        b.owner = 'player'; b.vx = Math.cos(ang) * sp; b.vy = Math.sin(ang) * sp;
        b.dmg = Math.round(b.dmg * 2); b.color = CRYSTALS[G.crystal].light; b.life = 3;
      } else b.dead = true;
      spark(b.x, b.y, b.z, '#ffffff', 6, 90);
      landed = true;
    }
    if (landed) this.landHit(a);
  }

  // Area hit (hammer). Lands at the end of the swing.
  smash(a) {
    const d = a.def, c = CRYSTALS[G.crystal];
    const cx = this.x + Math.cos(a.angle) * d.reach, cy = this.y + Math.sin(a.angle) * d.reach * 0.7;
    ring(cx, cy, '#ffffff', 3, d.aoe + 4, 0.25);
    ring(cx, cy, c.mid, 2, d.aoe, 0.4);
    dust(cx, cy, 8 + Math.round(d.aoe / 3), '#8c7f78');
    spark(cx, cy, 0, '#cfc6e0', 10, 120);
    G.impacts.push({ x: cx, y: cy - 2, ang: 0, t: 0, life: 0.14, big: true });
    let landed = false;
    for (const e of G.enemies) {
      if (e.dead) continue;
      const R = d.aoe + e.r, ex = (nearX(e, cx) - cx) / R, ey = (e.y - cy) / (R * 0.7);
      if (ex * ex + ey * ey > 1) continue;
      let nx = e.x - cx, ny = e.y - cy, l = Math.hypot(nx, ny);
      if (l < 2) { nx = Math.cos(a.angle); ny = Math.sin(a.angle); l = 1; }
      G.player.hitEnemy(e, d.dmg, nx / l, ny / l, d.kb, true, d.stun);
      landed = true;
    }
    for (const b of G.projectiles) {
      if (b.owner === 'enemy' && dist(b.x, b.y, cx, cy) < d.aoe + 4) { b.dead = true; spark(b.x, b.y, b.z, '#ffffff', 5, 80); }
    }
    const af = this.wm().aftershock;
    if (af) G.spells.push({ layer: 'ground', t: 0, update() {
      if (this.t < 0.35) return true;
      ring(cx, cy, c.mid, 3, d.aoe * 1.25, 0.35); dust(cx, cy, 8, '#8c7f78'); sfx.slam(); shake(d.shake * 0.5);
      for (const e of G.enemies) if (!e.dead && groundGap(e, cx, cy) < d.aoe * 1.25) G.player.hitEnemy(e, Math.round(d.dmg * af), e.x - cx, e.y - cy, d.kb * 0.5, false, 0.3);
      return false;
    }, draw() {} });
    sfx.weapon(a.w.key, 'smash');
    shake(landed ? d.shake : d.shake * 0.5);
    if (landed) { hitstop(d.hitstop); G.kickX += Math.cos(a.angle) * d.kick; G.kickY += Math.sin(a.angle) * d.kick; }
  }

  // A crescent of energy that flies forward, cutting through every enemy (scythe, gauntlet power punch).
  launchWave(ang, wv) {
    const wb = this.wm().waveBoost || 0;
    if (wb) wv = { ...wv, dmg: Math.round(wv.dmg * (1 + wb)), range: wv.range * (1 + wb), big: true };
    const c = wv.color || (wv.el ? { ...ELEMENTS[wv.el], glow: ELEMENTS[wv.el].mid } : CRYSTALS[G.crystal]), cs = Math.cos(ang), sn = Math.sin(ang);
    sfx.weapon(weapon().key, 'swingBig', 1);
    G.spells.push({ layer: 'air', depth: true, t: 0, x: this.x + cs * 14, y: this.y + sn * 10, z: 12, went: 0, hit: new Set(),
      update(dt) {
        this.x += cs * wv.speed * dt; this.y += sn * wv.speed * dt * 0.85; this.went += wv.speed * dt;
        if (this.went > wv.range || solidAt(this.x, this.y) || this.x < ROOM.x0 - 4 || this.x > ROOM.x1 + 4 || this.y < ROOM.y0 - 6 || this.y > ROOM.y1 + 4) { spark(this.x, this.y, this.z, c.light, 6, 70); return false; }
        for (const e of G.enemies) {
          if (e.dead || this.hit.has(e) || hitGap(e, this.x, this.y, this.z) > 11) continue;
          this.hit.add(e);
          G.player.hitEnemy(e, wv.dmg, cs, sn, wv.kb, true, 0.2);
          G.impacts.push({ x: e.x, y: e.y - e.z - e.h / 2, ang: ang + 1.2, t: 0, life: 0.12, big: !!wv.big });
          hitstop(0.04); shake(0.8);
        }
        for (const b of G.projectiles) if (b.owner === 'enemy' && dist(this.x, this.y, b.x, b.y) < 12) { b.dead = true; spark(b.x, b.y, b.z, '#ffffff', 5, 80); }
        if (Math.random() < 0.7) G.particles.push({ x: this.x + rand(-6, 6), y: this.y + rand(-4, 4), z: this.z, vx: 0, vy: 0, vz: 0, grav: 0, life: 0.22, max: 0.22, color: Math.random() < 0.5 ? c.mid : c.light, size: 1 });
      },
      draw(ctx) {
        const fade = 1 - 0.6 * this.went / wv.range, R = wv.big ? 13 : 10;
        const ox = this.x - cs * 7, oy = this.y - this.z - sn * 6;
        if (fxSlash(ctx, ox, oy, R + 2, ang - 1.35, ang + 1.35, R * 0.75, c, fade)) return;
        ctx.globalAlpha = fade;
        for (const [col, lw] of [[c.dark, 5], [c.mid, 3], [c.light, 1]]) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.ellipse(ox, oy, R, R, 0, ang - 1.15, ang + 1.15); ctx.stroke(); }
        ctx.globalAlpha = 1;
      },
      light() { return [this.x, this.y - this.z, 40, 0.7, c.glow, 0.3]; } });
  }

  // Glaive: flies out, (hovers / ricochets), then comes back to your hand. Hits on the way out and back.
  throwGlaive(ab, combo) {
    const gs = this.wm();
    ab = { ...ab, bounces: (ab.bounces || 0) + (ab.hover ? 0 : gs.bounces || 0), hover: ab.hover && ab.hover * (1 + (gs.hoverBoost || 0)) };
    const hoverDmg = Math.round(5 * (1 + (gs.hoverBoost || 0)));
    const P = this, c = CRYSTALS[G.crystal], a0 = this.aim, W0 = weapon();
    // One throw can only cut so many different monsters: 2, +1 for each rarity, +1 for each extra ricochet you've added.
    const cap = 2 + (W0.rarity || 0) + Math.max(0, Math.round((gs.bounces || 0) - (W0.innate?.bounces || 0))), struck = new Set();
    const canCut = e => e.prop || struck.has(e) || struck.size < cap;
    sfx.weapon(W0.key, ab.big ? 'swingBig' : 'swing', combo ? this.comboStep || 0 : 2);
    const g = { layer: 'air', t: 0, x: this.x + Math.cos(a0) * 10, y: this.y + Math.sin(a0) * 7, z: 12,
      vx: Math.cos(a0) * ab.speed, vy: Math.sin(a0) * ab.speed * 0.85, state: 'out', went: 0, hits: new Map(), done: new Set(),
      bounces: ab.bounces || 0, target: null, spin: 0, ht: 0, bt: 0, sprite: weapon().sprite,
      recall() { if (this.state !== 'back') { this.state = 'back'; this.hits.clear(); this.bt = 0; } },
      hitE(e, dx, dy) {
        const l = Math.hypot(dx, dy) || 1, hover = this.state === 'hover';
        if (!e.prop) struck.add(e);
        G.player.hitEnemy(e, hover ? hoverDmg : !combo && this.state === 'back' ? Math.ceil(ab.dmg / 2) : ab.dmg, // (a charged throw hits half as hard on its way back)
          dx / l, dy / l, hover ? 60 : ab.kb, !!ab.big && !hover, 0, this.burst);
        if (ab.big && !hover) this.burst = true; // one burst a throw, not one for every monster it cuts
        G.impacts.push({ x: e.x, y: e.y - e.z - e.h / 2, ang: this.spin, t: 0, life: 0.1, big: false });
        hitstop(0.03); shake(0.5); sfx.weapon(W0.key, ab.big && !hover ? 'hitBig' : 'hit', combo ? P.comboStep || 0 : 2);
      },
      update(dt) {
        this.spin += dt * 28;
        if (this.state === 'out') {
          this.x += this.vx * dt; this.y += this.vy * dt; this.went += ab.speed * dt;
          const wall = this.x < ROOM.x0 || this.x > ROOM.x1 || this.y < ROOM.y0 || this.y > ROOM.y1 || solidAt(this.x, this.y);
          if (wall) spark(this.x, this.y, this.z, '#ffffff', 5, 70);
          if (this.went >= ab.range || wall) {
            this.x = clamp(this.x, ROOM.x0, ROOM.x1); this.y = clamp(this.y, ROOM.y0, ROOM.y1);
            if (this.bounces) this.state = 'seek';
            else if (ab.hover) { this.state = 'hover'; this.ht = ab.hover; ring(this.x, this.y, c.light, 2, 16, 0.2); }
            else this.recall();
          }
        } else if (this.state === 'hover') {
          this.ht -= dt; if (this.ht <= 0) this.recall();
        } else if (this.state === 'seek') { // ricochet from enemy to enemy
          if (!this.target || this.target.dead) {
            let best = null, bd = 150;
            for (const e of G.enemies) if (!e.dead && !e.prop && !this.done.has(e) && canCut(e) && dist(this.x, this.y, e.x, e.y) < bd) { bd = dist(this.x, this.y, e.x, e.y); best = e; }
            this.target = this.bounces > 0 ? best : null;
            if (!this.target) this.recall();
          }
          const T = this.target;
          if (T) {
            const dx = T.x - this.x, dy = T.y - this.y, d = Math.hypot(dx, dy) || 1;
            this.x += dx / d * ab.speed * dt; this.y += dy / d * ab.speed * dt;
            if (hitGap(T, this.x, this.y, this.z) < 3) { this.done.add(T); this.hits.set(T, this.t); this.hitE(T, dx, dy); this.bounces--; this.target = null; ring(this.x, this.y, c.light, 2, 12, 0.15); }
          }
        }
        if (this.state === 'back') {
          this.bt += dt;
          const dx = P.x - this.x, dy = P.y - this.y, d = Math.hypot(dx, dy) || 1, s = Math.min(ab.speed * 1.2, 160 + this.bt * 700);
          this.x += dx / d * s * dt; this.y += dy / d * s * dt;
          if (d < 10 || P.dead) { // caught it
            P.glaive = null;
            if (combo) P.comboTimer = TUNING.comboWindow + 0.3;
            if (this.again) P.atkBuffer = 0.2;
            sfx.weapon(W0.key, 'catch'); spark(P.cx, P.cy, 0, c.light, 5, 60);
            return false;
          }
        }
        const every = this.state === 'hover' ? 0.12 : 0.35;
        for (const e of G.enemies) {
          if (e.dead || !canCut(e) || (this.state === 'seek' && e === this.target) || hitGap(e, this.x, this.y, this.z) > 6 || this.t - (this.hits.get(e) ?? -9) < every) continue;
          this.hits.set(e, this.t);
          const back = this.state === 'back';
          this.hitE(e, back ? P.x - this.x : e.x - this.x, back ? P.y - this.y : e.y - this.y);
        }
        for (const b of G.projectiles) if (b.owner === 'enemy' && dist(this.x, this.y, b.x, b.y) < 9) { b.dead = true; spark(b.x, b.y, b.z, '#ffffff', 5, 80); }
        if (Math.random() < 0.5) G.particles.push({ x: this.x, y: this.y, z: this.z, vx: 0, vy: 0, vz: 0, grav: 0, life: 0.18, max: 0.18, color: c.light, size: 1 });
      },
      draw(ctx) {
        const spr = S.weapons[this.sprite] || S.weapons.glaive;
        P.elementAura(ctx, this.x, this.y - this.z, 0, 0, 5, this.y);
        ctx.save(); ctx.translate(Math.round(this.x), Math.round(this.y - this.z));
        P.elTurn(ctx, spr.img, spr.px + 0.5, spr.py + 0.5, this.spin); ctx.restore();
      },
      light() { return [this.x, this.y - this.z, 30, 0.6, c.glow, 0.25]; } };
    this.glaive = g;
    G.spells.push(g);
  }

  fireArrow(o) {
    const ws = this.wm();
    o = { ...o, speed: o.speed * (1 + (ws.arrowSpeed || 0)), pierce: (o.pierce || 1) + (ws.pierce || 0) };
    const a = o.ang ?? this.aim + (o.angOff || 0), c = CRYSTALS[G.crystal], look = o.knife ? null : weapon()?.key, A = ARROW[look]; // (each bow has its own arrows: arrows.js)
    const ox = o.at ? o.at[0] : this.x + Math.cos(a) * 12, oy = o.at ? o.at[1] : this.y + Math.sin(a) * 8;
    G.projectiles.push({ look, x0: ox, y0: oy,
      kind: 'arrow', x: ox, y: oy, z: o.at ? 8 : 13,
      vx: Math.cos(a) * o.speed, vy: Math.sin(a) * o.speed, r: o.power ? 5 : 4,
      dmg: o.dmg, kb: o.kb, owner: 'player', life: o.life || 1.4, color: A ? A.trail : o.power ? c.light : '#e8dcc0',
      pierce: o.pierce || 1, hitSet: new Set(), power: !!o.power, weapon: true, mine: true, kid: this.kid,
    });
    if (o.at) return; // (a spell shot it, not your bow)
    this.bowSnap = 0.12;
    this.ivx -= Math.cos(a) * (o.power ? 60 : 15);
    this.ivy -= Math.sin(a) * (o.power ? 60 : 15);
    if (look && weapon().base === 'bow') sfx.weapon(look, o.power ? 'shotBig' : 'shot', this.comboStep || 0); else sfx.weapon('dagger', 'swing', 1);
    if (o.power) { shake(1.5); spark(this.cx + Math.cos(a) * 14, this.cy + Math.sin(a) * 10, 0, c.light, 10, 100); }
  }

  // Armor upgrades that tick on their own: Stoneskin (guard that refills when you haven't been hit for a while).
  // (Nothing heals over time: gear heals you for dodging, for casting, or makes other healing stronger.)
  // In multiplayer the host runs this for every knight.
  passive(dt) {
    this.refreshStats();
    const st = armorStats();
    this.sinceHit = (this.sinceHit || 0) + dt;
    if (st.guard && this.sinceHit > GUARD_WAIT && (this.guard || 0) < st.guard) this.guard = Math.min(st.guard, (this.guard || 0) + GUARD_REFILL * dt);
    accTick(this, dt); // accessory abilities (orbiting stars, wisp, auras...)
    G.corrTick?.(this, dt); // corruption, Moon Surge, your shadow (corruption.js)
  }
  // Multiplayer hooks (see net.js): a joined player's dash effects, rune casts and direct hits also go to the host.
  dashFx(phase) { dashEffects(this, phase); accDash(this, phase); G.netHook?.('dash', this, phase); }
  cast(slot) { const ok = castRune(this, slot); if (ok) G.netHook?.('cast', this, slot); return ok; }
  hurtFoe(e, ...a) { if (G.netHook?.('ehurt', this, [e, a]) === 'sent') return; e.hurt(...a); }

  // An attack reached you mid-dash: it passes through, and some gear heals you for it (once every 2 seconds, only in a fight).
  dashing() {
    if (this.state !== 'dash') return false;
    if (this.dodgeHeal && !this.dead && this.hp < this.maxHp && G.depth && !(this.dodgeAt > G.t) && G.enemies.some(e => !e.dead && !e.prop)) {
      this.dodgeAt = G.t + 2; this.heal(this.dodgeHeal); ring(this.x, this.y, '#7dff9a', 2, 18, 0.25);
    }
    return true;
  }
  // Called by enemies. Returns 'miss' | 'parry' | 'block' | 'break' | 'hit'.
  hurt(dmg, sx, sy, opts = {}) {
    if (this.dead || this.dashing() || this.iframes > 0) return 'miss';
    { const dg = armorStats().dodge; if (dg && Math.random() < dg) { this.iframes = 0.3; addText(this.cx, this.cy - 20, 'DODGE', '#eafffa'); return 'miss'; } } // Lucky Charm
    if (accBlock(this)) return 'miss'; // Stoneskin
    const away = Math.atan2(this.cy - sy, this.cx - sx);

    if (this.blocking && !opts.unblock) {
      const a = Math.atan2(sy - this.cy, sx - this.cx);
      if (Math.abs(angDiff(this.aim, a)) < TUNING.blockAngle) {
        const shX = this.cx + Math.cos(this.aim) * 12, shY = this.cy + Math.sin(this.aim) * 8;
        if (this.blockT < TUNING.parryWindow * (1 + (this.wm().parryWin || 0))) {
          hitstop(0.13); shake(2.5); sfx.parry();
          ring(shX, shY + 8, '#ffffff', 2, 30, 0.3);
          spark(shX, shY, 0, '#fff8c0', 16, 150);
          addText(shX, shY - 16, 'PARRY!', '#fff8b0', true);
          parrySig(this, weapon());
          this.iframes = 0.25;
          return 'parry';
        }
        if (opts.heavy) {
          this.guardBreak = 0.55; this.blocking = false; this.action = null;
          this.ivx += Math.cos(away) * 200; this.ivy += Math.sin(away) * 200;
          shake(3); hitstop(0.06); sfx.guardBreak();
          addText(this.cx, this.cy - 18, 'GUARD BREAK', '#ff9d5c');
          spark(shX, shY, 0, '#ffb070', 10, 120);
          return 'break';
        }
        this.ivx += Math.cos(away) * 90; this.ivy += Math.sin(away) * 90;
        spark(shX, shY, 0, '#ffe7a0', 8, 110);
        shake(1); hitstop(0.04); sfx.weapon(weapon().key, 'guard');
        return 'block';
      }
    }

    // armor soaks a share of the hit; Bulwark halves what's left
    const st = armorStats(); let soak = 0;
    dmg = Math.max(1, Math.round(dmg * (1 - st.def) * (1 - Math.min(0.8, (st.ward[opts.el] || 0) / 100))));
    this.sinceHit = 0;
    if (this.guard >= 1) { // guard soaks up to 60% of a hit: it softens blows, but something always gets through
      this.guard -= (soak = Math.min(Math.floor(this.guard), Math.floor(dmg * GUARD_SOAK))); dmg -= soak;
      if (soak) { spark(this.cx, this.cy, 0, '#cfc6e0', 8, 90); sfx.block?.(); }
    }
    this.hp -= dmg;
    this.iframes = TUNING.hurtIframes + (st.iframesUp || 0);
    this.flash = 0.1;
    this.action = null;
    this.ivx += Math.cos(away) * 170; this.ivy += Math.sin(away) * 170;
    shake(4); hitstop(0.09); sfx.hurt();
    G.vignette = 1;
    addText(this.cx, this.cy - 18, dmg, '#ff5c6c');
    spark(this.cx, this.y, 12, CRYSTALS[G.crystal].mid, 8, 100);
    if (this.hp <= 0 && !this.lastLit && blessStats().lastLight) { // Last Light (skill tree): once a run
      this.lastLit = true; this.hp = 1; ring(this.x, this.y, '#c4f5ff', 3, 34, 0.5); addText(this.cx, this.cy - 26, 'LAST LIGHT', '#c4f5ff', true);
    }
    if (this.hp <= 0 && st.secondWind && this.windRoom !== G.zone) { // Second Wind chest: survive once per room
      this.windRoom = G.zone; this.hp = Math.round(st.secondWind); ring(this.x, this.y, '#7dff9a', 3, 30, 0.4); addText(this.cx, this.cy - 26, 'SECOND WIND', '#7dff9a');
    }
    if (st.thorns) for (const e of G.enemies) if (!e.dead && groundGap(e, sx, sy) < 12) { e.hurt(Math.max(1, Math.round(dmg * st.thorns)), e.x - this.x, e.y - this.y, 120, false); break; }
    accHurt(this, sx, sy);
    if (this.hp <= 0 && !accRevive(this) && !G.petRevive?.(this)) this.die();
    else retaliate(this); // Shell upgrades on armor
    return 'hit';
  }

  die() {
    this.hp = 0;
    this.dead = true;
    const c = CRYSTALS[G.crystal];
    spark(this.x, this.y, 12, c.mid, 30, 170, 0.9);
    spark(this.x, this.y, 12, '#4a4458', 20, 140, 0.9);
    ring(this.x, this.y, c.light, 4, 50, 0.6);
    shake(6); hitstop(0.15); sfx.death();
    this.action = null; this.blocking = false; this.ready = false;
    if (!G.level?.hub) banner((this.name || 'YOU').toUpperCase() + ' FELL  -  BACK WHEN THE ROOM IS CLEARED', 'red');
    G.onKnightDied?.(this); // the host checks whether the whole party is down
  }

  heal(n) {
    const before = this.hp; n *= 1 + (this.healUp || 0);
    this.hp = Math.min(this.maxHp, this.hp + n);
    if (this.hp > before) addText(this.cx, this.cy - 18, '+' + Math.round(this.hp - before), '#7dff9a');
  }

  // ---------------- drawing
  bob() {
    if (this.moving && this.state !== 'dash' && !this.action) return -Math.round(Math.abs(Math.sin(this.walkT * 11)) * 1.2) * (this.kScale === KS && !this.even ? 4 / 3 : 1); // (two whole screen pixels, so the shrunk picture doesn't shimmer)
    return 0;
  }

  // Angle that points forward for the current facing (a = angle when facing right).
  fwd(a) { return this.face > 0 ? a : Math.PI - a; }

  // Where a weapon in `slot` is and how it's angled right now. Weapons are held in front of the body.
  // While painting: from a spot in the world to the same spot on the bigger painting, and back.
  toArt(px, py) { const x = Math.round(this.x), y = Math.round(this.y), k = this.kScale || 1; return [x + (px - x) / k, y + (py - y) / k]; }
  toWorld(px, py) { const x = Math.round(this.x), y = Math.round(this.y), k = this.kScale || 1; return [x + (px - x) * k, y + (py - y) * k]; }
  inWorld(ctx, f) { const x = Math.round(this.x), y = Math.round(this.y), k = 1 / (this.kScale || 1); ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.translate(-x, -y); f(); ctx.restore(); }
  heldPose(w, slot) { // hands that rest by your side belong to the painting; hands in a swing are where the swing really is
    this.atRest = false; const o = this.weaponPose(w, slot), pair = w.dual && w.base !== 'gauntlets';
    if (pair) o.flip = o.cut ? o.cut < 0 : Math.cos(o.ang) < 0; // a pair of blades: the edge faces down in both hands, and leads the way in a slash
    if (w.base === 'gauntlets') o.flip = Math.cos(o.ang) < -1e-6; // thumbs stay underneath, whichever way you punch
    if (!this.atRest && !o.whirl) [o.hx, o.hy] = this.toArt(o.hx, o.hy);
    const a = this.action; o.carried = this.atRest && !o.near && !(a && (a.kind === 'charge' || a.kind === 'load')) && (w.base !== 'bow' || !!o.rest); // just carrying it
    if (w.base === 'glaive') o.guard = !(o.carried && this.flatView()); // a disc is in front of you, except when you just carry it sideways: then your body covers it, clear of your near arm (facing away: see draw)
    return o;
  }
  // Holding the button down: the weapon swings back and is held there, low enough to keep the face clear.
  // (Positions are on the painting: feet 0, hips -5, chest -10, chin -16.) It trembles a little once it's fully charged.
  chargePose(w, slot, a) {
    const f = this.face, off = slot === 'off', s = Math.sin(this.aim), up = s < -0.45, turned = up || s > 0.6, side = Math.abs(s);
    const e = 1 - Math.pow(1 - Math.min(1, a.t / 0.18), 3), k = Math.min(1, a.t / a.ab.max), jit = a.full ? rand(-0.5, 0.5) : 0;
    const high = up && w.base === 'gauntlets', y0 = high ? -14 : -8; // (facing away, fists start raised: see weaponPose)
    const at = (ang, dx, dy, more) => { // ease there from where the hand hangs; angles are for facing right
      const [x0, a0] = high ? off ? [-9, Math.PI + 0.9] : [9, -0.9] : !w.dual ? [8, -0.5] : !off ? [8, 0.35] : turned ? [-6, Math.PI - 0.35] : [-5, 0.35];
      return { ang: this.fwd(a0 + (ang - a0) * e), hx: this.x + f * (x0 + (dx - x0) * e) + jit, hy: this.y + y0 + (dy - y0) * e, ...more };
    };
    const tilt = Math.max(-0.5, Math.min(0.5, s * 0.6)); // which way fists and discs lean toward your aim
    if (w.base === 'spear') return { ang: this.aim, hx: this.x + f * (4 - 7 * e - 3 * k + 17 * side) + jit, hy: this.y - 7 + side * 2, behind: up, one: turned };
    if (w.base === 'gauntlets') return off ? at(tilt, 9, up ? -15 : -9, { behind: up }) : at(tilt, -7 - 2 * k, up ? -12 : -7, { behind: up }); // one fist guards, the other is cocked back
    if (w.base === 'glaive') return at(tilt, -9 - 2 * k, -6, { behind: up });
    if (w.dual) return turned ? at(off ? Math.PI - 0.95 : 0.95, off ? -8 : 8, -7, { behind: up }) : off ? at(Math.PI + 0.3, -7 - k, -10) : at(Math.PI - 0.25, -5 - k, -6);
    if (w.base === 'hammer') { const o = at(-2.05 - 0.45 * k, 7 - k, -9, { split: true, one: true }); o.ang = this.fwd(-1.5 - (0.55 + 0.45 * k) * e); return o; } // over the shoulder, ready to come down
    const long = w.base === 'greatsword' || w.base === 'scythe';
    return at(Math.PI - (long ? 0.3 : 0.4) + 0.2 * k, -6 - k, -7, { flip: f < 0, one: w.base !== 'greatsword', guard: w.base === 'greatsword' && s > 0.6 });
  }
  weaponPose(w, slot) {
    const f = this.face, bob = this.bob(), a = this.action;
    // For twin daggers `slot` is the hand ('main' / 'off'); a swing only moves the hand it uses.
    const mine = a && a.w && a.w.key === w.key && !(w.dual && a.kind === 'swing' && (a.def.hand || 'main') !== slot && a.def.hand !== 'both');
    if (mine && a.kind === 'swing' && a.def.pose === 'thrust') {
      // jab straight out: pull back, punch forward, ease back
      const d = a.def;
      let off;
      if (a.t < d.wind) off = -5 * (a.t / d.wind);
      else if (a.t < d.wind + d.active) off = -5 + 18 * (1 - Math.pow(1 - (a.t - d.wind) / d.active, 3));
      else off = 13 - 11 * Math.min(1, (a.t - d.wind - d.active) / d.recover);
      const ang = a.angle, sd = w.dual && d.hand === 'both' ? (slot === 'off' ? -3 : 3) : 0;
      return { ang, hx: this.cx + Math.cos(ang) * (4 + off) - Math.sin(ang) * sd, hy: this.cy + 2 + Math.sin(ang) * (4 + off) * 0.75 + Math.cos(ang) * sd, behind: Math.sin(ang) < -0.5 };
    }
    if (mine && a.kind === 'whirl') return { whirl: true, ang: a.ang, hx: this.cx + Math.cos(a.ang) * 6, hy: this.cy + 2 + Math.sin(a.ang) * 4, behind: Math.sin(a.ang) < -0.3 };
    if (mine && a.kind === 'throw') { const k = Math.min(1, a.t / a.dur); return { ang: this.aim + k * 3, hx: this.cx + Math.cos(this.aim) * (2 + 8 * k), hy: this.cy + 1 + Math.sin(this.aim) * (2 + 8 * k) * 0.7 }; }
    if (mine && a.kind === 'swing') {
      const d = a.def, { from, to } = this.swingRange(a), second = w.dual && slot === 'off' && d.hand === 'both', spin = second && d.arc > 2.2;
      let ang;
      if (a.t < d.wind) ang = from - a.dir * (d.big ? 0.6 : 0.4) * Math.sin((a.t / d.wind) * Math.PI / 2);
      else ang = from + (to - from) * (1 - Math.pow(1 - Math.min(1, (a.t - d.wind) / d.active), 3));
      let cut = a.dir;
      if (w.dual && d.hand === 'both' && d.arc > 1.45 && d.arc <= 2.2) ang = a.angle + (ang - a.angle) * 1.45 / d.arc; // a cross-cut ends with the blades out to the sides, not behind your back
      if (spin) ang += Math.PI; else if (second) { ang = 2 * a.angle - ang; cut = -cut; } // both hands: the second blade crosses the first (or is on the other side of a full spin)
      const out = w.base === 'greatsword' && !this.flatView() ? 6 : 9; // (closer to your chest, so both hands reach it)
      return { ang, cut, hx: this.cx + Math.cos(ang) * out, hy: this.cy + 3 + Math.sin(ang) * 6, behind: Math.sin(ang) < -0.5 };
    }
    if (mine && a.kind === 'lunge') { const o = !w.dual ? 0 : w.base === 'gauntlets' ? (slot === 'off' ? 3 : 0) : slot === 'off' ? -4 : 3; return { ang: a.angle, hx: this.cx + Math.cos(a.angle) * (10 - o) - Math.sin(a.angle) * o, hy: this.cy + Math.sin(a.angle) * 6 + o }; }
    if (mine && a.kind === 'charge' && w.base !== 'bow') { this.atRest = true; return this.chargePose(w, slot, a); }
    const up = Math.sin(this.lookAng) < -0.45, flat = !up && Math.sin(this.lookAng) <= 0.6; // seen from behind / from the side
    const mainX = this.x + f * (flat ? 8 : 7), offX = this.x - f * 6, handY = this.y - 8 + bob; // where the hands hang
    const aiming = mine && (a.kind === 'load' || a.kind === 'charge');
    this.atRest = true;
    if (aiming) this.bowT = G.t;
    if (w.base === 'bow' && !aiming && !(Math.abs(G.t - (this.bowT ?? -9)) < 0.45)) { const g = this.gripOf(w); return { ang: this.fwd(0.12), hx: g ? this.x + f * Math.min(16, 8 + g) : mainX + f, hy: handY - (g ? 2 : 1), rest: true, carried: !up, hang: up && !g }; } // held out beside you, clear of your body, no arrow on it
    if (w.base === 'bow') { const ba = aiming ? this.aim : this.lookAng, out = Math.min(17, 9 + this.gripOf(w)) || 13; return { ang: ba, hx: this.x + Math.cos(ba) * out, hy: this.y - 10 + Math.sin(ba) * out * 0.62, behind: Math.sin(ba) < -0.5 }; }
    if (w.hands === 2 && !w.dual) {
      if (w.base === 'spear' || w.base === 'scythe') return { ang: this.fwd(-1.38), hx: this.x + f * (flat ? 11 : 10), hy: handY - 1, one: true, hang: up, flip: f < 0 }; // stood upright beside you
      if (up) return { ang: this.fwd(-1.05), hx: mainX, hy: handY, one: true, hang: true };
      if (w.base === 'greatsword' && !flat) return { ang: this.fwd(-0.5), hx: this.x + f * 3, hy: handY, guard: true }; // facing the camera: ready in front of you, both hands on the handle
      return { ang: this.fwd(-2.3), hx: this.x + f * 6, hy: handY - 1, one: true }; // resting on the shoulder, held in one hand
    }
    if (w.base === 'flail') return { ang: this.fwd(1.2), hx: mainX, hy: handY - 1, hang: up };
    if (w.base === 'gauntlets' && up) { const d = slot === 'off' ? -1 : 1; return { ang: this.fwd(d > 0 ? -0.9 : Math.PI + 0.9), hx: this.x + f * d * 9, hy: this.y - 14 + bob }; } // facing away: fists up, ready in front of you
    if (w.base === 'gauntlets' && flat) return slot === 'off' ? { ang: this.fwd(0.35), hx: this.x - f * 5, hy: handY + 1, hang: true, near: true } : { ang: this.fwd(0.35), hx: mainX, hy: handY }; // from the side: one at each hip, both pointing forward (like twin daggers)
    if (w.base === 'gauntlets') return { ang: this.fwd(slot === 'off' ? Math.PI - 0.35 : 0.35), hx: slot === 'off' ? offX : mainX, hy: handY, hang: true }; // worn on the painted hands
    if (slot === 'off' && w.dual && flat) return { ang: this.fwd(0.35), hx: this.x - f * 5, hy: handY + 1, hang: true, near: true }; // from the side: a blade at each hip, both pointing forward
    if (slot === 'off') return { ang: this.fwd(w.dual ? Math.PI - 0.35 : 0.85), hx: offX, hy: handY, hang: true };
    if (w.dual) return { ang: this.fwd(0.35), hx: mainX, hy: handY, hang: up };
    return { ang: this.fwd(-0.5), hx: mainX, hy: handY, hang: up };
  }

  // An arm from the shoulder straight to a hand at (hx, hy): a slim sleeve and cuff in the colors of your chest piece.
  // side 1 = the shoulder you face with (from the side: the far one), -1 = the other one (from the side: the near one).
  drawArm(ctx, hx, hy, side = 1) {
    if (this.armLog) { this.armLog[side > 0 ? 'main' : 'off'] = true; return; } // (only asking which arms will be drawn)
    const A = this.armCol; if (!A) return this.drawGlove(ctx, hx, hy);
    const sx = Math.round(this.x + this.face * (this.flatView() ? side * 3 : side * 5)), sy = Math.round(this.y - 12 + this.bob());
    hx = Math.round(hx); hy = Math.round(hy);
    const n = Math.max(1, Math.ceil(Math.hypot(hx - sx, hy - sy))), P = [];
    for (let i = 0; i <= n; i++) P.push([Math.round(sx + (hx - sx) * i / n), Math.round(sy + (hy - sy) * i / n), i < 2 ? A.pad : i > n * 0.6 ? A.cuff : A.up]);
    ctx.fillStyle = OUT; for (const [x, y] of P) { ctx.fillRect(x - 2, y - 1, 4, 2); ctx.fillRect(x - 1, y - 2, 2, 4); }
    for (const [x, y, c] of P) { ctx.fillStyle = c[2]; ctx.fillRect(x - 1, y - 1, 2, 2); }
    for (const [x, y, c] of P) { ctx.fillStyle = c[1]; ctx.fillRect(x - 1, y - 1, 2, 1); }
    ctx.fillStyle = A.pad[0]; ctx.fillRect(sx - 1, sy - 1, 2, 1);
    this.drawHand(ctx, hx, hy);
  }
  flatView() { const s = Math.sin(this.lookAng); return s <= 0.6 && s >= -0.45; } // seen from the side
  drawHand(ctx, hx, hy) {
    if (this.armLog) return;
    const A = this.armCol; if (!A) return this.drawGlove(ctx, hx, hy); hx = Math.round(hx); hy = Math.round(hy);
    ctx.fillStyle = OUT; ctx.fillRect(hx - 2, hy - 1, 5, 3); ctx.fillRect(hx - 1, hy - 2, 3, 5);
    ctx.fillStyle = A.hand; ctx.fillRect(hx - 1, hy - 1, 3, 3);
    ctx.fillStyle = A.handHi; ctx.fillRect(hx - 1, hy - 1, 2, 1);
  }
  // Which shoulder a hand at (hx, hy) belongs to, so no arm crosses your chest. Seen from the side, your near arm is part of
  // the painting, so a hand close to where it hangs only needs the hand.
  armTo(hx, hy, side) {
    const dx = (hx - this.x) * this.face, a = this.action, held = a && a.kind === 'charge';
    if (this.flatView() && dx < -1) return { hx, hy, side: -1, only: Math.hypot(dx + 5, hy - this.y + 7) < 4.5 };
    return { hx, hy, side: held && dx < -1 ? -1 : held && dx > 1 ? 1 : side };
  }
  // How far a bow's handle is in front of its string (the point it turns around), read from the picture. Crossbows are held by the stock.
  gripOf(w) {
    const spr = S.weapons[w.sprite]; if (w.base !== 'bow' || !spr || spr.crossbow) return 0;
    if (spr.grip == null) { const W = spr.img.width, d = pixels(spr.img), row = Math.round(spr.py) * W; let a = Math.ceil(spr.px) + 3; while (a < W && d[(row + a) * 4 + 3] < 100) a++; let b = a; while (b < W && d[(row + b) * 4 + 3] >= 100) b++; spr.grip = a < W ? (a + b - 1) / 2 - spr.px : 0; }
    return spr.grip * (this.wScale || 1);
  }
  // The arms holding a weapon: [{ hx, hy, side, only (just the hand), under (reaches round behind your body) }].
  armsOf(w, pose, hand) {
    const side = hand === 'off' ? -1 : 1, c = Math.cos(pose.ang), s = Math.sin(pose.ang), a = this.action, flat = this.flatView();
    if (pose.hang) return [];
    if (w.base === 'gauntlets') return [this.armTo(pose.hx - c * 4, pose.hy - s * 4, side)];
    const drawing = w.base === 'bow' && a && (a.kind === 'load' || a.kind === 'charge');
    let far = null; // the other hand: on the string, or somewhere else on the handle
    if (drawing) { const pull = this.gripOf(w) + (this.wScale || 1) * (1 + 8 * (a.kind === 'load' ? Math.min(1, a.t / a.dur) * 0.7 : Math.min(1, a.t / a.ab.max))); far = [pose.hx - c * pull, pose.hy - s * pull]; }
    else if (w.hands === 2 && !w.dual && w.base !== 'bow' && !pose.one) { const g = w.base === 'spear' ? -8 : w.base === 'greatsword' ? -5 : 5; far = [pose.hx + c * g, pose.hy + s * g]; } // (a spear: further back, so a jab is still in reach)
    if (!far) return [this.armTo(pose.hx, pose.hy, side)];
    const near = [pose.hx, pose.hy], X = p => (p[0] - this.x) * this.face;
    // each hand gets the shoulder on its own side; one that still has to cross goes behind your chest
    const [r, l] = X(near) >= X(far) ? [near, far] : [far, near];
    if (flat) return [{ hx: r[0], hy: r[1], side: 1, under: true }, { hx: l[0], hy: l[1], side: -1 }]; // from the side your near arm lies over the far one
    if (w.base === 'greatsword') return [{ hx: l[0], hy: l[1], side: -1 }, { hx: r[0], hy: r[1], side: 1 }]; // both arms in plain sight, across your chest
    return [{ hx: l[0], hy: l[1], side: -1, under: X(l) > 2 }, { hx: r[0], hy: r[1], side: 1, under: X(r) < -2 }];
  }

  drawGlove(ctx, x, y) {
    x = Math.round(x); y = Math.round(y);
    ctx.fillStyle = OUT; ctx.fillRect(x - 2, y - 2, 4, 4);
    ctx.fillStyle = GLOVE; ctx.fillRect(x - 1, y - 1, 2, 2);
  }

  // Draw a weapon image with its element tint + glow (or plain if no element upgrades).
  elDraw(ctx, img, x, y) {
    const s = strongest(this.weaponElementLevels());
    if (!s) { ctx.drawImage(img, x, y); return; }
    const t = tinted(img, s[0], s[1]);
    ctx.globalAlpha = Math.min(0.55, 0.18 + s[1] * 0.05) * (0.7 + 0.3 * Math.sin(G.t * 5));
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(t.glow, x + ox, y + oy);
    ctx.globalAlpha = 1;
    ctx.drawImage(t.img, x, y);
  }

  // The same, turned: worked out at the size it has on screen, so no pixel gets smeared (turn.js).
  elTurn(ctx, img, px, py, ang, flip = false) {
    const s = strongest(this.weaponElementLevels());
    if (!s) { drawTurned(ctx, img, px, py, ang, flip); return; }
    const t = tinted(img, s[0], s[1]);
    ctx.globalAlpha = Math.min(0.55, 0.18 + s[1] * 0.05) * (0.7 + 0.3 * Math.sin(G.t * 5));
    for (const [ox, oy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) drawTurned(ctx, t.glow, px, py, ang, flip, ox, oy);
    ctx.globalAlpha = 1;
    drawTurned(ctx, t.img, px, py, ang, flip);
  }

  // Element upgrades on your weapon: level per element = sum of (rarity + 1) of its upgrades. Common 1, Rare 2, Epic 3.
  weaponElementLevels() {
    const it = itemOf('main'), out = {};
    for (const u of it?.upgrades || []) for (const k of Object.keys(u.stats)) { const el = EL_OF_STAT[k]; if (el) out[el] = (out[el] || 0) + u.rarity + 1; }
    return out;
  }
  // For the particles around the weapon: upgrades plus the weapon's own element (frost bow, ember saber...).
  weaponAuraLevels() {
    const out = this.weaponElementLevels(), it = itemOf('main'), w = it && WEAPONS[it.type];
    if (w?.element) out[w.element] = (out[w.element] || 0) + 2 + w.rarity;
    return out;
  }
  // Element upgrades (Ward / Shell / Attuned) on one armor piece, same scale as weapons.
  armorElementLevels(slot) {
    const it = itemOf(slot), out = {};
    for (const u of it?.upgrades || []) for (const k of Object.keys(u.stats)) { const el = k.split('_')[1]; if (ELEMENTS[el]) out[el] = (out[el] || 0) + u.rarity + 1; }
    const el = it && armorDef(slot)?.element; // legendary sets glow with their element
    if (el) out[el] = (out[el] || 0) + 3;
    return out;
  }
  allElementLevels() {
    const out = this.weaponElementLevels();
    for (const s of ['helmet', 'chest', 'boots']) for (const [el, n] of Object.entries(this.armorElementLevels(s))) out[el] = (out[el] || 0) + n;
    return out;
  }
  // Show element upgrades on the weapon: flames, frost, sparks... More and bigger with stronger upgrades.
  // (x, sy) = screen point of the hand, ang/len = along the weapon, gy = ground y for particles.
  // soft = armor: just a faint hint (few, tiny particles), so the weapon stays the main show.
  elementAura(ctx, x, sy, ang, len, spread = 2, gy = this.y, levels = this.weaponAuraLevels(), soft = false) {
    if (G.paused || G.invOpen || G.forgeOpen || G.state === 'title') return;
    for (const [el, n] of Object.entries(levels)) {
      const c = ELEMENTS[el], sz = soft || n < 6 ? 1 : 2;
      if (el === 'storm' && Math.random() < (soft ? 0.01 : 0.025) * Math.min(n, 6)) { // little lightning crackles along the weapon
        const t0 = rand(0.2, 0.7), t1 = Math.min(1, t0 + rand(0.15, 0.3));
        ctx.strokeStyle = Math.random() < 0.5 ? c.light : c.mid; ctx.lineWidth = 1; ctx.beginPath();
        for (let i = 0; i <= 4; i++) {
          const t = t0 + (t1 - t0) * i / 4, j = i % 4 ? rand(-2, 2) : 0;
          const px = x + Math.cos(ang) * len * t - Math.sin(ang) * j + (len ? 0 : rand(-spread, spread)), py = sy + Math.sin(ang) * len * t + Math.cos(ang) * j;
          i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.stroke();
      }
      for (let k = soft ? 0.03 + n * 0.02 : 0.1 + Math.min(n, 9) * 0.035; k > 0; k--) {
        if (Math.random() > k) continue;
        const t = rand(0.3, 1), px = x + Math.cos(ang) * len * t + rand(-spread, spread), py = sy + Math.sin(ang) * len * t + rand(-spread, spread);
        const P = { x: px, y: gy, z: gy - py, vx: 0, vy: 0, vz: 0, grav: 0, life: 0.4, max: 0.4, color: c.mid, size: sz };
        const pick = (...cs) => cs[Math.floor(Math.random() * cs.length)];
        if (el === 'ember') Object.assign(P, { vz: rand(10, 20), grav: -20, vx: rand(-4, 4), life: rand(0.2, 0.35), color: pick(c.light, c.mid, c.mid, c.dark), size: Math.max(1, sz - (Math.random() < 0.4 ? 1 : 0)) });
        else if (el === 'frost') Object.assign(P, { vz: rand(-6, 4), grav: 15, vx: rand(-5, 5), life: 0.6, color: pick(c.light, c.mid, '#ffffff'), size: Math.random() < 0.6 ? 1 : sz });
        else if (el === 'storm') Object.assign(P, { vx: rand(-20, 20), vy: rand(-8, 8), vz: rand(-12, 12), life: 0.1, color: pick(c.light, c.mid), size: 1 });
        else if (el === 'moon') Object.assign(P, { vz: rand(3, 8), grav: -3, vx: rand(-4, 4), life: 0.5, color: pick(c.light, c.mid, c.mid), size: Math.random() < 0.5 ? 1 : sz });
        else if (el === 'gale') Object.assign(P, { vx: rand(-22, 22), vy: rand(-6, 6), vz: rand(-4, 4), life: 0.2, color: pick(c.light, c.mid), size: 1 });
        else if (el === 'venom') Object.assign(P, { grav: 90, life: 0.45, color: pick(c.mid, c.dark, c.light), size: Math.random() < 0.5 ? 1 : sz });
        else if (el === 'stone') Object.assign(P, { vz: rand(5, 20), grav: 150, vx: rand(-10, 10), life: 0.5, color: pick(c.mid, c.dark, c.light), size: Math.random() < 0.5 ? 1 : sz });
        P.max = P.life;
        G.particles.push(P);
      }
    }
  }

  // The arms holding it. (While it just hangs at your side, the painted arm is already there.) An arm that goes behind your body
  // is drawn with `under`, before the body; after that only its hand still shows, on the weapon.
  drawHold(ctx, w, pose, hand, under = false) {
    for (const q of this.armsOf(w, pose, hand)) { if (under && !q.under) continue; if (!under && (q.only || q.under) && !this.armLog) this.drawHand(ctx, q.hx, q.hy); else if (!q.only) this.drawArm(ctx, q.hx, q.hy, q.side); }
  }

  drawWeapon(ctx, w, pose, hand) {
    const spr = S.weapons[(hand === 'off' && w.spriteOff) || w.sprite]; // (Ember & Rime: a different blade in each hand)
    if (!spr) return;
    if (pose.whirl) { // flail: chain from your hand out to the spinning ball
      this.inWorld(ctx, () => {
      const a = this.action, al = a.w.alt, c = CRYSTALS[G.crystal]; // the action's copy has Long Chain etc. applied
      const bx = Math.round(this.x + Math.cos(a.ang) * al.radius), by = Math.round(this.y - 8 + Math.sin(a.ang) * al.radius * 0.6);
      if (FA.on) { // a streak behind the ball, and a chain of links
        ctx.save(); ctx.translate(this.x, this.y - 8); ctx.scale(1, 0.6); fxSlash(ctx, 0, 0, al.radius + 3, a.ang - 1.9, a.ang - 0.05, 7, c, 0.75); ctx.restore();
        const n = Math.ceil(Math.hypot(bx - pose.hx, by - pose.hy) / 3); for (let i = 0; i <= n; i++) { const X = Math.round(pose.hx + (bx - pose.hx) * i / n), Y = Math.round(pose.hy + (by - pose.hy) * i / n + Math.sin(i / n * Math.PI) * 2); ctx.fillStyle = OUT; ctx.fillRect(X - 2, Y - 1, 4, 3); ctx.fillStyle = i % 2 ? '#c4c9da' : '#7d839c'; ctx.fillRect(X - 1, Y, 2, 1); }
      } else {
      ctx.globalAlpha = 0.25; ctx.strokeStyle = c.light; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(this.x, this.y - 8, al.radius, al.radius * 0.6, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
      for (const [col, lw] of [[OUT, 3], ['#9aa0b8', 1]]) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(pose.hx, pose.hy); ctx.lineTo(bx, by); ctx.stroke(); }
      }
      const ball = S.weapons[w.sprite + 'Ball'] || S.weapons.flailBall;
      this.elDraw(ctx, ball.img, bx - ball.px, by - ball.py);
      this.elementAura(ctx, bx, by, 0, 0, 4);
      });
      if (Math.sin(this.lookAng) >= -0.45) this.drawArm(ctx, ...this.toArt(pose.hx, pose.hy)); // (seen from behind: drawn before your body, see draw)
      return;
    }
    const g = this.gripOf(w); if (g) pose = { ...pose, hx: pose.hx - Math.cos(pose.ang) * g, hy: pose.hy - Math.sin(pose.ang) * g }; // (your hand is on the handle; from here on: the middle of the string)
    ctx.save();
    ctx.translate(Math.round(pose.hx), Math.round(pose.hy)); ctx.scale(this.wScale || 1, this.wScale || 1);
    // picture weapons are drawn diagonally (rot turns them to face forward), and only turn in whole quarter turns (snap)
    // so their pixels stay exactly as drawn
    const turn = pose.ang + (spr.rot || 0);
    const flip = spr.crossbow ? Math.cos(pose.ang) < 0 : !!(pose.flip && (spr.flips || w.dual)), quarter = spr.snap && !spr.turns; // (flipped: right side up when it points left)
    this.elTurn(ctx, spr.img, spr.px, spr.py + (flip ? 1 : 0), quarter ? Math.round(turn / (Math.PI / 2)) * (Math.PI / 2) : turn, flip);
    if (w.base === 'bow' && !spr.crossbow) this.drawBowString(ctx, snapTurn(turn), spr.half || 13, spr.string, pose.rest);
    ctx.restore();
    const [ax, ay] = this.toWorld(pose.hx, pose.hy), al = Math.max(4, spr.img.width - spr.px - 2) * (this.wScale || 1) * (this.kScale || 1);
    this.inWorld(ctx, () => this.elementAura(ctx, ax, ay, pose.ang, al, w.base === 'bow' ? 6 : 2));
  }

  drawBowString(ctx, ang, half = 13, color = '#efe6d2', rest = false) {
    const a = this.action;
    let k = 0;
    if (a && a.kind === 'load') k = Math.min(1, a.t / a.dur) * 0.7;
    if (a && a.kind === 'charge') k = Math.min(1, a.t / a.ab.max);
    const drawing = k > 0;
    const pull = drawing ? 1 + k * 8 : 0;
    const cs = Math.cos(ang), sn = Math.sin(ang), at = (x, y) => [x * cs - y * sn, x * sn + y * cs];
    { // the string, in whole screen pixels
      const m = ctx.getTransform(), cell = ctx.cell || 1, K = m.a / cell, n = Math.max(1, Math.round(K * 0.75)), [ax, ay] = at(0.5, 0.5 - half), [bx, by] = at(0.5 - pull, 0.5), [ex, ey] = at(0.5, half + 0.5);
      ctx.save(); ctx.setTransform(cell, 0, 0, cell, 0, 0); ctx.fillStyle = color;
      for (const [x0, y0, x1, y1] of [[ax, ay, bx, by], [bx, by, ex, ey]]) { const L = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * K); for (let i = 0; i <= L; i++) ctx.fillRect(Math.round(m.e / cell + (x0 + (x1 - x0) * i / L) * K), Math.round(m.f / cell + (y0 + (y1 - y0) * i / L) * K), n, n); }
      ctx.restore();
    }
    if (drawing || (this.bowSnap <= 0 && !rest)) { // nocked arrow
      const fl = CRYSTALS[G.crystal].mid, hot = !!(a && a.kind === 'charge' && a.full);
      const pic = bake('nocked' + fl + hot, 20, 3, 2, 1, c => {
        c.fillStyle = OUT; c.fillRect(-2, -1, 20, 3);
        c.fillStyle = '#c9a26b'; c.fillRect(0, 0, 15, 1);
        c.fillStyle = '#dfe2ee'; c.fillRect(15, -1, 2, 3); c.fillRect(17, 0, 1, 1);
        c.fillStyle = fl; c.fillRect(-2, -1, 3, 1); c.fillRect(-2, 1, 3, 1);
        if (hot) { c.fillStyle = '#ffffff'; c.fillRect(15, 0, 3, 1); }
      });
      drawTurned(ctx, pic, 2 + Math.round(pull), 1, ang);
    }
    if (drawing && !this.armCol) { // pulling hand on the string
      const [hx, hy] = at(-pull, 0.5).map(Math.round);
      ctx.fillStyle = OUT; ctx.fillRect(hx - 2, hy - 2, 4, 4);
      ctx.fillStyle = GLOVE; ctx.fillRect(hx - 1, hy - 1, 2, 2);
    }
  }

  drawShield(ctx, sp, slot, bob, back) {
    this.inWorld(ctx, () => this.elementAura(ctx, this.x + this.face * 7, this.y - 7, 0, 0, 5));
    const bashing = this.action && this.action.kind === 'lunge' && this.action.w.base === 'shield';
    sp = shieldSet(weapon().key, G.crystal);
    if ((this.blocking && this.blockSlot === slot) || bashing) {
      // Big shield held up in front, with a "pop" when raised. Glows white during the parry window.
      const ang = bashing ? this.action.angle : this.aim;
      const [sx, sy] = this.toArt(this.cx + Math.cos(ang) * (bashing ? 14 : 12), this.cy + Math.sin(ang) * 7 + 4).map(Math.round);
      const pop = bashing ? 1.1 : this.blockT < 0.09 ? 1.3 - (this.blockT / 0.09) * 0.3 : 1;
      const big = sp.bigShield;
      if (!back) this.drawArm(ctx, sx, sy);
      ctx.save();
      ctx.translate(sx, sy);
      const kd = this.even ? knightDots()[0] : 0, ps = pop * (this.wScale || 1), PS = kd ? Math.round(ps * kd) / kd : ps; ctx.scale(PS, PS);
      if (!bashing && this.blockT < TUNING.parryWindow * (1 + (this.wm().parryWin || 0))) {
        for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(sp.bigShieldWhite, -Math.floor(big.width / 2) + ox, -Math.floor(big.height / 2) + oy);
      }
      this.elDraw(ctx, big, -Math.floor(big.width / 2), -Math.floor(big.height / 2));
      ctx.restore();
      return;
    }
    // Not blocking: smaller shield held in that hand, in front of the body.
    const f = this.face;
    const hx = slot === 'off' ? this.x - f * 7 : this.x + f * 9, hy = this.y - 9 + bob;
    ctx.save();
    ctx.translate(Math.round(hx), Math.round(hy));
    if (this.guardBreak > 0) ctx.rotate(f * -0.8);
    ctx.scale(this.wScale || 1, this.wScale || 1);
    this.elDraw(ctx, sp.shield, -Math.floor(sp.shield.width / 2), -Math.floor(sp.shield.height / 2));
    ctx.restore();
  }

  draw(ctx) {
    if (this.dead) { // a little gravestone (with a pulsing soul above it) until the room is cleared
      const x = Math.round(this.x), y = Math.round(this.y), c = CRYSTALS[G.crystal];
      ctx.fillStyle = OUT; ctx.fillRect(x - 6, y - 15, 12, 16); ctx.fillRect(x - 4, y - 17, 8, 2);
      ctx.fillStyle = '#6b6480'; ctx.fillRect(x - 5, y - 14, 10, 14); ctx.fillRect(x - 3, y - 16, 6, 2);
      ctx.fillStyle = '#8a83a0'; ctx.fillRect(x - 5, y - 14, 2, 14);
      ctx.fillStyle = '#3d3750'; ctx.fillRect(x - 1, y - 12, 2, 7); ctx.fillRect(x - 3, y - 10, 6, 2);
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(G.t * 4); ctx.fillStyle = c.light;
      ctx.fillRect(x - 1, y - 24 + Math.round(Math.sin(G.t * 2) * 2), 3, 3); ctx.globalAlpha = 1;
      return;
    }
    const sp = playerSprites(G.crystal);
    const x = Math.round(this.x), y = Math.round(this.y), bob = this.bob();
    const a = this.action;
    const blink = this.iframes > 0 && this.flash <= 0 && this.state !== 'dash' && !(a && a.kind === 'lunge') && Math.floor(G.t * 24) % 2 === 0;

    ctx.save();
    if (blink) ctx.globalAlpha = 0.45;
    const painted = !!paintedHero(G.crystal, null, null, null), shrink = painted && !this.fullSize, out = ctx;
    const D = VIEW.D, [KD, WD] = knightDots(), even = this.even = shrink && KD > 0, dots = even ? KD : DOTS;
    this.kScale = !shrink ? 1 : even ? KD / D : KS; this.wScale = !shrink ? 1 : even ? WD / KD : WS;
    const layer = shrink ? layerFor(a && a.kind === 'whirl' ? a.w.alt.radius + 26 : 72, even) : null;
    const begin = () => { if (!layer) return; const { g, n } = layer; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, n, n); g.imageSmoothingEnabled = false; g.cell = even ? 1 : 2; g.setTransform(dots, 0, 0, dots, n / 2 - x * dots, n / 2 - y * dots); ctx = g; };
    // standing in deep water (room.js wading): you sink a little, and what's under the surface shows faintly through it
    const wade = this.state === 'dash' ? 0 : this.wade || 0, sink = Math.round(2 * wade), WET = 5;
    const drown = () => { const { g } = layer, k = this.kScale; g.save(); g.setTransform(dots, 0, 0, dots, layer.n / 2 - x * dots, layer.n / 2 - y * dots); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
      for (const [up, a] of [[WET, 0.45], [WET - 2, 0.45]]) { g.globalAlpha = a * wade; g.fillRect(x - 80, y - up / k, 160, 80); } g.restore(); };
    const end = body => { if (!layer) return; if (body && !this.isShadow && (this.corr >= 75 || this.corrEv)) { const { g } = layer; g.save(); g.setTransform(dots, 0, 0, dots, layer.n / 2 - x * dots, layer.n / 2 - y * dots); G.drawCracks?.(g, this, x, y, 1); g.restore(); } if (body && wade) drown(); ctx = out; if (sink) { ctx.save(); ctx.translate(0, sink); try { put(); } finally { ctx.restore(); } } else put(); };
    const put = () => { if (even) { const s = layer.n / D; ctx.imageSmoothingEnabled = false; ctx.drawImage(layer.c, x - s / 2, y - s / 2, s, s); return; } const s = layer.n / DOTS * KS; const N = layer.n, h = N / 2; ctx.imageSmoothingEnabled = false; ctx.drawImage(layer.c, h + 0.5, 0.5, h - 2, N - 2, x, y - s / 2, s / 2 - 0.5, s - 0.5); ctx.drawImage(layer.c, 1.5, 0.5, h - 2, N - 2, x - s / 2 + 0.5, y - s / 2, s / 2 - 0.5, s - 0.5); };

    // Aiming up (away from the camera)? Show his back. Aiming down? Show his front.
    const faceAng = this.lookAng;
    const back = Math.sin(faceAng) < -0.45, front = Math.sin(faceAng) > 0.6;
    const idleItem = hand => !(a && (a.kind === 'lunge' || (a.kind === 'swing' && (!a.def.hand || a.def.hand === hand || a.def.hand === 'both'))));

    // Held items with their poses, drawn back-to-front.
    const held = [];
    const w = weapon();
    this.armCol = paintedHero(G.crystal, armorDef('helmet')?.key, armorDef('chest')?.key, armorDef('boots')?.key)?.arm;
    this.busyArm = { main: false, off: false }; // which painted arms are left out of the body, because they're drawn holding something
    if (w.base === 'shield') {
      const up = this.blocking || (a && a.kind === 'lunge'); this.busyArm.main = !!up;
      held.push({ behind: (up && (back || Math.sin(this.aim) < -0.35)) || (back && !up), deep: !!up, draw: () => this.drawShield(ctx, sp, 'main', bob, back) });
    } else if (w.sprite && !(w.base === 'glaive' && this.glaive && G.spells.includes(this.glaive))) {
      for (const hand of w.dual ? ['off', 'main'] : ['main']) {
        const pose = this.heldPose(w, hand);
        const behind = !!pose.behind || (back && idleItem(hand) && (w.base !== 'bow' || pose.rest));
        // carried: the weapon goes behind your body, so no handle lies across your chest. Seen from the side, the arm holding it is your far one.
        const glove = w.base === 'gauntlets', drawn = !glove && w.base !== 'spear' && w.base !== 'bow' && a && a.kind === 'charge'; // (drawn back, ready to swing: the same)
        const parts = [{ behind: behind || !!pose.split || ((pose.carried || drawn) && !pose.guard), draw: () => this.drawWeapon(ctx, w, pose, hand) }];
        if (!pose.whirl && this.armsOf(w, pose, hand).some(q => q.under)) parts.unshift({ behind: true, draw: () => this.drawHold(ctx, w, pose, hand, true) });
        if (!pose.whirl) parts.push({ behind: behind || (pose.carried && !front && !pose.guard), draw: () => this.drawHold(ctx, w, pose, hand) });
        if (w.base === 'bow' && front) { // facing the camera: the bow is nearer than your body and arms, with your hands closed around it
          const bow = parts[parts.length - 2], hold = parts[parts.length - 1]; bow.behind = hold.behind = false; parts.splice(parts.indexOf(bow), 1); parts.push(bow, { behind: false, draw: () => { for (const q of this.armsOf(w, pose, hand)) this.drawHand(ctx, q.hx, q.hy); } });
        }
        if (pose.near) parts.push({ behind: false, draw: () => this.drawHand(ctx, pose.hx, pose.hy) }); // (the near hip: blade and hand lie over your body)
        if (pose.hang && !glove && back && accIn('cape')) parts.push({ behind: true, draw: () => this.drawHand(ctx, pose.hx, pose.hy) }); // (the cape covers the painted hand)
        if (back && accIn('cape') && !pose.whirl) for (const q of parts) q.behind = true; // from behind, your cape or pack is nearer than anything in your hands
        if (back && a && (a.kind === 'charge' || a.kind === 'load' || !idleItem(hand)) && !pose.whirl) for (const q of parts) q.behind = q.deep = true; // attacking away from the camera: your head and body (and cape) are nearer than your arms
        if (back && pose.whirl) parts.push({ behind: true, deep: true, draw: () => this.drawArm(ctx, ...this.toArt(pose.hx, pose.hy)) });
        held.push(...(glove ? parts.reverse() : parts)); // (a gauntlet goes over the arm)
      }
    }
    if (painted) { // which painted arms to leave out: exactly the ones about to be drawn
      const log = this.armLog = { main: false, off: false };
      if (w.base === 'shield') log.main = this.busyArm.main;
      else if (held.length) for (const hand of w.dual ? ['off', 'main'] : ['main']) { const pose = this.heldPose(w, hand); if (pose.whirl) log.main = true; else this.drawHold(ctx, w, pose, hand); }
      this.armLog = null; this.busyArm = log;
    }
    const cr = this !== G.player && this.p?.crystal ? CRYSTALS[this.p.crystal] || CRYSTALS[G.crystal] : CRYSTALS[G.crystal];
    drawAccWorld(ctx, this, true);
    drawSlashes(ctx, cr, this, -1); // the part of your swing that's behind you
    begin();
    // these are drawn from inside the body, so the body, head and (seen from behind) the cape cover them the right way
    const base = ctx.getTransform();
    this.farHeld = deep => { ctx.save(); ctx.setTransform(base); for (const h of held) if (h.behind && !h.done && (!deep || h.deep)) { h.done = true; h.draw(); } ctx.restore(); if (!deep) this.farHeld = null; }; // (deep: only what goes under everything)

    // body (squash & stretch), drawn facing right then mirrored
    const a2 = a;
    const full = a2 && a2.kind === 'charge' && a2.full; if (!full) this.fullT = null; else this.fullT ??= G.t; // (when the charge filled up)
    const fullCharge = full && G.t - this.fullT < 0.07;
    const white = this.flash > 0 || fullCharge || this.dashFlash > 0;
    ctx.save();
    ctx.translate(x, y);
    if (this.face < 0) ctx.scale(-1, 1);
    let sx = 1, sy = 1;
    const dashing = this.state === 'dash' || (a2 && a2.kind === 'lunge');
    if (dashing) { sx = 1.25; sy = 0.82; }
    else if (this.landT > 0) { const k = this.landT / 0.12; sx = 1 + 0.15 * k; sy = 1 - 0.15 * k; }
    else if (a2 && a2.kind === 'swing') {
      const d = a2.def, m = d.big ? 1.6 : 1;
      if (a2.t < d.wind) { const k = a2.t / d.wind; sx = 1 + 0.06 * k * m; sy = 1 - 0.05 * k * m; }
      else if (a2.t < d.wind + d.active + 0.06) { sx = 0.96; sy = 1.05; }
    } else if (a2 && a2.kind === 'charge') { const k = Math.min(1, a2.t / a2.ab.max); sx = 1 + 0.05 * k; sy = 1 - 0.05 * k; }
    else if (this.blocking) { sx = 1.05; sy = 0.95; }
    if (!painted) ctx.scale(sx, sy); // (the painted knight acts it out; squashing him would bend his pixels)
    this.overHead = null;
    this.drawBody(ctx, sp, { white, bob, dashing, back, front, walking: this.moving && !dashing && !a2 });
    if (full && !white) { const over = this.overHead; ctx.globalAlpha = 0.1 + 0.1 * Math.sin((G.t - this.fullT) * 14);     this.drawBody(ctx, sp, { white: true, bob, back, front }); ctx.globalAlpha = 1; this.overHead = over; }
    ctx.restore();
    end(true);
    if (wade > 0.5) { // the waterline around your legs
      const c = G.waterCol(), Y = y + sink - WET, r = 6 + (Math.sin(G.t * 3) > 0 ? 1 : 0), al = ctx.globalAlpha; ctx.globalAlpha = al * 0.7; ctx.fillStyle = c.foam;
      for (let i = -r; i <= r; i++) { const h = Math.round(Math.sqrt(1 - (i / (r + 0.5)) ** 2) * 2); if ((i + Math.floor(G.t * 4)) % 5) ctx.fillRect(x + i, Y + h, 1, 1); } ctx.globalAlpha = al;
    }
    // element upgrades on armor show where that piece is: head, body, feet
    for (const [slot, oy, spr] of [['helmet', 20, 5], ['chest', 9, 4], ['boots', 2, 4]]) {
      const lv = this.armorElementLevels(slot);
      if (Object.keys(lv).length) this.elementAura(ctx, this.x, this.y - oy + bob, 0, 0, spr, this.y, lv, true);
    }

    drawSlashes(ctx, cr, this, 1); // the part in front of you: over your body, under the weapon
    begin();
    for (const h of held) if (!h.behind) h.draw();
    if (this.overHead) { // e.g. the plague doctor's beak sticks out past your weapon
      const o = this.overHead; ctx.save(); ctx.setTransform(o.m); ctx.drawImage(o.spr, o.x, o.y); ctx.restore();
    }
    end();
    drawAccWorld(ctx, this);

    // (your guard is shown under your health bar in the corner, not over your head)
    // charge meter (right-click charges only; quick shots have none)
    if (a && a.kind === 'charge') {
      const k = Math.min(1, a.t / a.ab.max), w = 16, bx = x - 8, by = y - 32;
      ctx.globalAlpha = 1;
      ctx.fillStyle = OUT; ctx.fillRect(bx - 1, by - 1, w + 2, 4);
      ctx.fillStyle = '#2a2438'; ctx.fillRect(bx, by, w, 2);
      ctx.fillStyle = a.full ? '#ffffff' : CRYSTALS[G.crystal].light; ctx.fillRect(bx, by, Math.round(w * k), 2);
    }
    ctx.restore();
  }

  // The hero, in local space: feet at (0,0), facing right.
  //   legs (y -6..0) -> torso (y -12..-6) -> big hood head (y -26..-12)
  //   back = seen from behind (aiming up): no face. front = facing the camera (aiming down).
  drawBody(ctx, sp, { white = false, tint = false, bob = 0, dashing = false, walking = false, back = false, front = false } = {}) {
    const t = G.t;
    const helm = armorDef('helmet')?.key, chest = armorDef('chest')?.key, boots = armorDef('boots')?.key || 'none';
    const col = c => (white ? '#ffffff' : tint ? CRYSTALS[G.crystal].mid : c);
    const hero = paintedHero(G.crystal, helm, chest, armorDef('boots')?.key);
    if (hero) return this.drawPainted(ctx, hero[back ? 'back' : front ? 'front' : 'side'], { white, tint, bob, dashing, walking, back, front, col, helm });

    drawCape(ctx, 'behind', { back, front, bob, walking, dashing, col });
    if (!tint) this.farHeld?.();
    // legs: two little legs that step when walking and kick back when dashing
    const ph = Math.sin(this.walkT * 11);
    for (const [lx, sgn] of [[-4, 1], [0, -1]]) {
      let ox = 0, lift = 0;
      if (walking) { ox = Math.round(ph * sgn * 1.4); lift = ph * sgn > 0.3 ? 1 : 0; }
      if (dashing) ox = sgn > 0 ? -2 : 1;
      const X = lx + ox, Y = -6 - lift;
      const L = LEG_STYLE[boots] || LEG_STYLE.none, bh = L.bootH;
      ctx.fillStyle = OUT; ctx.fillRect(X, Y, 4, 6);
      for (let r = 0; r < 5 - bh; r++) { ctx.fillStyle = col(L.pants[r % L.pants.length]); ctx.fillRect(X + 1, Y + r, 2, 1); }
      if (L.knee && !white && !tint) { ctx.fillStyle = L.knee; ctx.fillRect(X + 1, Y, 1, 1); }
      ctx.fillStyle = col(L.boot); ctx.fillRect(X + 1, Y + 5 - bh, 2, bh);
      if (!white && !tint) { ctx.fillStyle = L.cuff || L.hi; ctx.fillRect(X + 1, Y + 5 - bh, 2, 1); }
    }

    // Striped scarf in your character color. Tail = list of [x, y, height] columns; the last column is a frayed fringe.
    const SCARF = scarfColors();
    const scarf = pts => {
      ctx.fillStyle = OUT;
      pts.forEach(([px, py, h], i) => { if (i < pts.length - 1) ctx.fillRect(px - 1, py - 1, 3, h + 2); });
      pts.forEach(([px, py, h], i) => {
        if (i === pts.length - 1) { // fringe: loose threads
          ctx.fillStyle = OUT; ctx.fillRect(px, py - 1, 1, h + 3);
          ctx.fillStyle = col(SCARF.mid); ctx.fillRect(px, py, 1, 1); ctx.fillRect(px, py + 2, 1, 1); if (h > 2) ctx.fillRect(px, py + h, 1, 1);
          return;
        }
        ctx.fillStyle = col(i % 3 === 2 ? SCARF.stripe : SCARF.mid); ctx.fillRect(px, py, 1, h);
        ctx.fillStyle = col(SCARF.dark); ctx.fillRect(px, py + h - 1, 1, 1);
      });
    };

    // scarf tail flapping out behind when seen from the side
    if (!back && !front) {
      const n = dashing ? 12 : walking ? 9 : 7, amp = dashing ? 0.6 : walking ? 1.1 : 0.6;
      const pts = [];
      for (let i = 0; i < n; i++) pts.push([-4 - i, Math.round(-11 + bob + i * (dashing ? 0.05 : walking ? 0.3 : 0.6) + Math.sin(t * 11 - i * 0.8) * amp * (i / n)), 3]);
      scarf(pts);
    }

    const V = heroSprites(G.crystal, helm, chest)[back ? 'back' : front ? 'front' : 'side'];
    const torso = white ? V.torsoW : tint ? V.torsoT : V.torso;
    const head = white ? V.headW : tint ? V.headT : V.head;
    ctx.drawImage(torso, -5, -12 + bob);
    // plate shoulder guards
    if (chest === 'plate_cuirass' || chest === 'moon_plate') {
      const moon = chest === 'moon_plate';
      const sides = back || front ? [-7, 4] : [-6, 2];
      for (const sx of sides) {
        ctx.fillStyle = OUT; ctx.fillRect(sx, -12 + bob, 5, 4);
        ctx.fillStyle = col(moon ? '#a9b9e0' : '#b8bfd2'); ctx.fillRect(sx + 1, -11 + bob, 3, 2);
        if (!white && !tint) { ctx.fillStyle = moon ? '#eef4ff' : '#eef1f8'; ctx.fillRect(sx + 1, -11 + bob, 3, 1); }
      }
    }
    drawCharm(ctx, { back, front, bob, walking, col });
    drawCape(ctx, 'over', { back, front, bob, walking, dashing, col });
    // scarf wrapped around the neck, always on top of any armor (shows who is who)
    ctx.fillStyle = col(SCARF.mid); ctx.fillRect(-3, -11 + bob, 5, 1);
    ctx.fillStyle = col(SCARF.stripe); ctx.fillRect(-1, -11 + bob, 1, 1);
    ctx.fillStyle = col(SCARF.dark); ctx.fillRect(2, -11 + bob, 1, 1);
    if (front) { // ends hanging down the chest
      const sw = Math.round(Math.sin(t * (walking ? 11 : 4)) * (walking ? 0.6 : 0.3));
      ctx.fillStyle = OUT; ctx.fillRect(-3 + sw, -10 + bob, 4, 4);
      ctx.fillStyle = col(SCARF.mid); ctx.fillRect(-2 + sw, -10 + bob, 1, 3);
      ctx.fillStyle = col(SCARF.dark); ctx.fillRect(-1 + sw, -10 + bob, 1, 3);
      ctx.fillStyle = col(SCARF.stripe); ctx.fillRect(-2 + sw, -8 + bob, 1, 1);
    }
    // from behind, the two scarf ends hang down his back
    if (back) {
      const sw = Math.round(Math.sin(t * (walking ? 11 : 4)) * (walking ? 1 : 0.5));
      scarf([[-2, -11 + bob, 4], [-1, -11 + bob, 5], [0, -11 + bob, 5], [1 + sw, -11 + bob, 4], [1 + sw, -11 + bob, 4]]);
    }
    ctx.drawImage(head, V.hx, V.hy + bob + (dashing ? 1 : 0));
    if (V.over && !white && !tint) this.overHead = { m: ctx.getTransform(), spr: V.over.spr, x: V.hx + V.over.x, y: V.hy + bob + (dashing ? 1 : 0) + V.over.y };
    if (V.fx && !white && !tint) helmFx(ctx, helm, V.fx, V.hx, V.hy + bob + (dashing ? 1 : 0)); // flames, frost, sparks on grand helmets
    if (back) drawCape(ctx, 'top', { back, front, bob, walking, dashing, col }); // wings, packs, banners: nearer to you than the head
  }

  // An attack that carries you forward is a step: the leading foot lifts and lands ahead, your body moves over it, and the back
  // foot catches up. (The feet take turns from swing to swing.) Long lunges are a run. Returns how far each foot is from its
  // usual place: [[x forward, y down, lift] for the back boot, the same for the front one], or null.
  stride() {
    const a = this.action; if (!a || (a.kind !== 'swing' && a.kind !== 'lunge')) return null;
    const vx = Math.cos(a.angle) * this.face, vy = Math.sin(a.angle) * 0.7, foot = (d, lift) => [Math.round(vx * d), Math.round(vy * d), lift];
    const run = gone => { const k = Math.cos(gone / 13 * Math.PI), s = Math.sin(gone / 13 * Math.PI); return [foot(-4 * k, s > 0.35 ? 2 : 0), foot(4 * k, s < -0.35 ? 2 : 0)]; }; // (one step every 13 pixels)
    if (a.kind === 'lunge') return run(a.t * a.ab.speed);
    const d = a.def; if (!(d.lunge > 0)) return null;
    const went = 1 - Math.exp(-12 * Math.max(0, a.t - d.wind)), far = d.lunge / 12; // (how much of the push is done, and how long it is: see update)
    if (far > 9) return went < 0.9 ? run(far * went) : [foot(0, 0), foot(0, 0)];
    const D = clamp(far + 1.5, 4, 6), reach = Math.min(1, a.t / (d.wind + d.active * 0.4)), end = d.wind + d.active + d.recover, t1 = d.wind + d.active + d.recover * 0.2, up = clamp((a.t - t1) / (end - t1) / 0.7, 0, 1);
    const lead = foot(D * (reach - went), reach > 0.1 && reach < 0.95 ? 2 : 0), rear = foot(-D * went * (1 - up), up > 0.1 && up < 0.9 ? 1 : 0);
    return (a.step || 0) % 2 ? [lead, rear] : [rear, lead];
  }

  // The painted knight (knight_art.js): cape, boots that step, body, scarf, head, each its own layer.
  drawPainted(ctx, V, { white, tint, bob, dashing, walking, back, front, col, helm }) {
    const P = white ? V.white : tint ? V.tint : V.plain, t = G.t, X = -CELL.X, Y = -CELL.FOOT, SC = scarfColors(), side = !back && !front;
    const cape = { back, front, bob, walking, dashing, col, white, tint: tint ? CRYSTALS[G.crystal].mid : null };
    drawCape(ctx, 'behind', cape);
    const onBack = back && accIn('cape'); // (seen from behind, the cape is nearer than your body)
    if (!tint) this.farHeld?.(!!onBack);
    const ph = Math.sin(this.walkT * 11), st = tint ? null : this.stride();
    for (const [leg, sgn] of [['legA', 1], ['legB', -1]]) {
      let ox = 0, lift = 0;
      if (walking) { ox = side ? Math.round(ph * sgn * 2) : 0; lift = ph * sgn > 0.25 ? 2 : 0; }
      if (dashing) ox = sgn > 0 ? -3 : 1;
      if (st) { const [sx, sy, up] = st[sgn > 0 ? 0 : 1]; ox = sx; lift = up - sy; }
      // the top of the leg stays at the hip and the foot swings; the thigh stretches up so there's never a gap under a bobbing body
      const N = CELL.C, H = CELL.HIP, F = CELL.FOOT - 1, img = P[leg];
      for (let i = 1; i <= 4; i++) ctx.drawImage(img, 0, H, N, 1, X, Y + H - lift - i, N, 1);
      for (let r = H; r < N; r++) ctx.drawImage(img, 0, r, N, 1, X + Math.round(ox * Math.min(1, (r - H) / (F - H))), Y + r - lift, N, 1);
    }
    if (!white && !tint) { ctx.fillStyle = OUT; ctx.fillRect(-4, -18 + bob, 8, 7); } // (no gap at the neck, whatever is worn together)
    const B = tint ? null : this.busyArm;
    ctx.drawImage((B && (B.main && B.off ? P.torsoB : B.main ? P.torsoM : B.off ? P.torsoO : null)) || P.torso, X, Y + bob);
    ctx.drawImage(P.plug, X, Y + bob);
    const tail = (from = 0) => { if (!V.scarf) return; // the long end of the scarf always flies out to the side, whichever way you face
      const n = dashing ? 14 : walking ? 12 : 10, amp = dashing ? 0.7 : walking ? 1.3 : 0.7, pts = [];
      for (let i = 0; i < n; i++) pts.push([-4 - i, Math.round(-16 + bob + i * (dashing ? 0.05 : walking ? 0.3 : 0.62) + Math.sin(t * 11 - i * 0.7) * amp * (i / n)), i > n - 3 ? 2 : 3]);
      pts.splice(0, from);
      ctx.fillStyle = OUT; for (const [px, py, h] of pts) ctx.fillRect(px - 1, py - 1, 3, h + 2);
      pts.forEach(([px, py, h], i) => { ctx.fillStyle = col(SC.mid); ctx.fillRect(px, py, 1, h); ctx.fillStyle = col(SC.dark); ctx.fillRect(px, py + h - 1, 1, 1); if (i % 4 === 1) { ctx.fillStyle = col(SC.stripe); ctx.fillRect(px, py, 1, 1); } });
    };
    drawCharm(ctx, { back, front, bob, walking, col });
    if (!tint && onBack) this.farHeld?.(); // (your hands and weapon: over your body, under the cape)
    drawCape(ctx, 'over', cape);
    tail(); // over the cape
    const dip = dashing ? 1 : 0;
    ctx.drawImage(P.scarf, X, Y + bob);
    if (!white && !tint) ctx.drawImage(P.brim, X, Y + bob + dip + 1); // the dark edge under the helmet, where it sits on the scarf
    ctx.drawImage(P.head, X, Y + bob + dip);
    if (V.over && !white && !tint) this.overHead = { m: ctx.getTransform(), spr: V.over, x: X + 30, y: Y + bob + dip + 12 };
    if (V.fx.length && !white && !tint) helmFx(ctx, helm, V.fx, X, Y + bob + dip);
    if (back) { // wings, quivers and banners go on after the head: the scarf goes over them again, below the helmet
      drawCape(ctx, 'top', cape);
      const N = CELL.C, r = 29; ctx.drawImage(P.scarf, 0, r, N, N - r, X, Y + bob + r, N, N - r); tail(5);
    }
  }

  drawAfterimages(ctx) {
    const sp = playerSprites(G.crystal);
    for (const a of G.afterimages) {
      ctx.save();
      ctx.globalAlpha = (a.life / 0.22) * 0.55;
      ctx.translate(Math.round(a.x), Math.round(a.y));
      if (a.face < 0) ctx.scale(-1, 1);
      if (paintedHero(G.crystal, null, null, null)) { const k = (knightDots()[0] || KS * VIEW.D) / VIEW.D; ctx.scale(k, k); } else ctx.scale(1.2, 0.85);
      this.drawBody(ctx, sp, { tint: true, dashing: true, back: !!a.back, front: !!a.front });
      ctx.restore();
    }
  }
}
