// Enemies, breakable props, the miniboss, their projectiles, and the materials they drop.

import { G, clamp, dist, rand, randi, shake, hitstop, TAU, angDiff } from './state.js';
import { crisp } from './view.js';
import { S, OUT, CRYSTALS } from './sprites.js';
import { spark, addText, ring, dust, pixelText, banner } from './fx.js';
import { sfx } from './sfx.js';
import { matColor, matKey, matName, PARTS, SHARD, MATERIALS, rollQuality } from './materials.js';
import { addItem } from './weapons.js';
import { hitGap, touching, laneW, oval, inArc, bodyTall, stance, SQ, ARC } from './hit.js';
import { slide, steer, solidAt, free, clearLine, zoneAt, wayAround } from './world.js';
import { blessStats } from './blessings.js';
import { goldScale } from './forge.js';
import { arrowTrail, arrowDmg, arrowStun, drawArrow } from './arrows.js';
import { artFrame } from './art.js';
import { noteDrawn } from './deaths.js';
import { FA, fxAt, fxLoop, fxOnce, fxBeam, fxSlash, fxSwipe, fxWave, itemAt, itemOn, playFx, pixLine, pixRing, warnCircle, warnRect, warnWedge, warnTrail } from './fx_art.js';
import { fireCone } from './fire.js';

// Base stats. Deeper floors scale hp / damage up (see room.js).
//   size: drawn this many times bigger than its sprite (default 1; keep it in steps of 0.5 so the pixels stay crisp); its height and body grow with it (elites are 0.5 bigger again).
//   drops: [material, chance] rolled on death.  fly: floats over pillars and tombs.  prop: a breakable object, not a monster.
// Monsters that ignore small hits, and the states in which a monster is in the middle of an attack (see hurt()).
const HEAVY = new Set(['brute', 'thrall', 'gargoyle', 'revenant']);
// Monsters that live in their own file (the Geode Hollows: hollows.js) plug in here, by kind:
//   init(e)  hurt(e, dmg, dx, dy, kb, big) -> false = no damage, a number = the damage to take instead
//   fx(e, dt) (runs even while stunned)  die(e)  sprite(e) -> sprite name  scale(e) -> [sx, sy]
//   rot(e) -> angle it's turned  hidden(e) -> true = don't draw it  ground(ctx, e) (under everything)  over(ctx, e) (over its body)
export const HOOKS = {};
export const PROJ_DRAW = {}; // how other files' monster projectiles look, by kind
const ATTACKING = new Set(['wind', 'charge', 'lunge', 'aim', 'aimcharge', 'dive', 'swoop', 'cast', 'slash', 'swing', 'spin', 'leap', 'land', 'crouch',
  'bitewind', 'bite', 'chomp', 'rushwind', 'rush', 'thrust', 'cleave', 'breathwind', 'breath', 'beam', 'scream', 'tideslam', 'summon']);
export const ENEMY_DEFS = {
  mite:     { hp: 24, size: 1,  r: 6,  h: 9,  kbRes: 0,    blood: '#e08a3c', drops: [['shell', 0.15]] },
  spitter:  { hp: 30, size: 1.5,  r: 6,  h: 12, kbRes: 0.2,  blood: '#c07bff', drops: [['gland', 0.3]], fly: true },
  brute:    { hp: 140, size: 2, r: 11, h: 19, kbRes: 0.75, blood: '#ff7a2a', drops: [['stone', 0.6], ['metal', 0.4], ['horn', 0.6]] },
  // ---- Flooded Crypt
  skeleton: { hp: 42, size: 1.5,  r: 6,  h: 16, kbRes: 0.1,  blood: '#e6dfc8', drops: [['metal', 0.35], ['bone', 0.25]] },
  archer:   { hp: 30, size: 1.5,  r: 6,  h: 15, kbRes: 0.1,  blood: '#e6dfc8', drops: [['string', 0.35], ['wood', 0.2], ['bone', 0.15]] },
  slime:    { hp: 40, size: 1,  r: 7,  h: 9,  kbRes: 0.3,  blood: '#5fd3a8', el: 'venom', drops: [['ess_venom', 0.12], ['gel', 0.25]] },
  slimelet: { hp: 12,  r: 4,  h: 5,  kbRes: 0,    blood: '#5fd3a8', drops: [] },
  bat:      { hp: 14, size: 1,  r: 5,  h: 7,  kbRes: 0,    blood: '#8a6ab8', drops: [['leather', 0.25], ['wing', 0.25]], fly: true },
  // the two newest first-crypt monsters
  rat:      { hp: 11,  r: 4,  h: 6,  kbRes: 0,    blood: '#b05a5a', drops: [['leather', 0.12]] },
  thrall:   { hp: 120, size: 2.5, r: 7, h: 18, kbRes: 0.65, blood: '#7d9a86', drops: [['gel', 0.3], ['bone', 0.3], ['metal', 0.2]] },
  ghost:    { hp: 34, size: 1.5,  r: 6,  h: 12, kbRes: 0.4,  blood: '#bfe6ff', el: 'moon', drops: [['ess_moon', 0.15], ['ecto', 0.3]], fly: true },
  // ---- newer crypt monsters. el = its element: it drops that essence often, and its elites always do.
  bulwark:  { hp: 50, size: 1.5,  r: 7,  h: 16, kbRes: 0.4,  blood: '#e6dfc8', el: 'stone', drops: [['ess_stone', 0.3], ['metal', 0.35], ['bone', 0.3]] },
  imp:      { hp: 26, size: 1.5,  r: 6,  h: 12, kbRes: 0.1,  blood: '#f07a2a', el: 'ember', drops: [['ess_ember', 0.3], ['leather', 0.3]] },
  wraith:   { hp: 55, size: 1.5,  r: 6,  h: 14, kbRes: 0.3,  blood: '#86e3d2', el: 'gale',  drops: [['ess_gale', 0.3], ['ecto', 0.35]], fly: true },
  lurker:   { hp: 75, size: 1.5,  r: 8,  h: 11, kbRes: 0.5,  blood: '#86d84a', el: 'venom', drops: [['ess_venom', 0.3], ['gel', 0.35], ['leather', 0.3]] },
  priest:   { hp: 60, size: 1.5,  r: 6,  h: 15, kbRes: 0.2,  blood: '#a9a2ff', el: 'moon',  drops: [['ess_moon', 0.3], ['bone', 0.4], ['ecto', 0.2]] },
  revenant: { hp: 170, size: 2, r: 9,  h: 17, kbRes: 0.75, blood: '#f2d43a', el: 'storm', drops: [['ess_storm', 0.35], ['metal', 0.7], ['bone', 0.4]] },
  gargoyle: { hp: 95, size: 2,  r: 8,  h: 13, kbRes: 0.6,  blood: '#a8865c', el: 'stone', drops: [['ess_stone', 0.35], ['stone', 0.7], ['wing', 0.35]], fly: true },
  banshee:  { hp: 80, size: 1.5,  r: 6,  h: 15, kbRes: 0.4,  blood: '#45c3ee', el: 'frost', drops: [['ess_frost', 0.35], ['ecto', 0.4]], fly: true },
  // ---- bosses (title = the name on the health bar)
  warden:   { hp: 950, r: 14, h: 34, kbRes: 0.95, blood: '#e6dfc8', drops: [], boss: true, title: 'THE DROWNED WARDEN' },
  hound:    { hp: 820, r: 12, h: 18, kbRes: 0.95, blood: '#e6dfc8', drops: [], boss: true, title: 'THE CRYPT HOUND' },
  golem:    { hp: 1300, r: 18, h: 34, kbRes: 1, blood: '#8a84a0', drops: [], boss: true, final: true, title: 'THE MOON-EATER GOLEM' },
  pylon:    { hp: 60, size: 1.5,  r: 6,  h: 14, kbRes: 1,    blood: '#9fe8ff', drops: [] },
  mimic:    { hp: 230, size: 1.5, r: 8,  h: 12, kbRes: 0.6,  blood: '#b07a48', drops: [['wood', 0.5]] },
  // ---- props
  crack:    { hp: 1,   r: 10, h: 16, kbRes: 1,    blood: '#6b6480', drops: [], prop: true }, // the cracked wall hiding a secret room
  crate:    { hp: 8,   r: 7,  h: 13, kbRes: 1,    blood: '#b07a48', drops: [['wood', 0.35]], prop: true },
  urn:      { hp: 4,   r: 5,  h: 11, kbRes: 1,    blood: '#a39db8', drops: [['heal', 0.35], ['stone', 0.2]], prop: true },
  keg:      { hp: 6,   r: 6,  h: 13, kbRes: 1,    blood: '#8a5a34', drops: [], prop: true }, // powder keg: blows up when broken
};

const GOLD = new Map(); // gold-tinted silhouettes for elites
function goldSil(img) {
  if (!GOLD.has(img)) { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#ffd34a'; x.fillRect(0, 0, c.width, c.height); GOLD.set(img, c); }
  return GOLD.get(img);
}
const VIOLET = new Map(); // violet silhouettes for moon-touched monsters
function violetSil(img) {
  if (!VIOLET.has(img)) { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#b05fff'; x.fillRect(0, 0, c.width, c.height); VIOLET.set(img, c); }
  return VIOLET.get(img);
}
// Every knight (multiplayer) or just you. Area attacks use hitAll so they hit everyone in range.
const party = () => (G.knights && G.knights.length ? G.knights : [G.player]);
function hitAll(test, fn) {
  for (const k of party()) if (!k.dead && test(k)) (G.ctxRun ? G.ctxRun(k, () => fn(k)) : fn(k));
}
let NID = 0;
// Pick a key at random, weighted by its value: pickW({ a: 2, b: 1 }) gives 'a' two times in three.
function pickW(o) { let r = Math.random() * Object.values(o).reduce((a, b) => a + b, 0); for (const [k, v] of Object.entries(o)) if ((r -= v) < 0) return k; return Object.keys(o)[0]; }
// ---- Shockwaves you have to dash through (Golem quake rings, Banshee screams): a glowing danger band on the
// floor, a thick bright rim, and a crest of spikes popping up all along it, so they read as "DODGE THIS".
const SHOCK = {
  quake: { band: '#ff3a1a', rim: ['#3a0a08', '#ff4a2a', '#ffd34a', '#fff6d0'], spike: ['#c8401e', '#ffb04a', '#fff6d0'] },
  frost: { band: '#45c3ee', rim: ['#0c2f4a', '#45c3ee', '#c4f5ff', '#ffffff'], spike: ['#45c3ee', '#c4f5ff', '#ffffff'] },
};
function drawShockwave(ctx, q, maxR, P) {
  const R = q.R, ry = R / 1.6, f = Math.max(0, 1 - R / maxR), pulse = 0.75 + 0.25 * Math.sin(G.t * 28);
  if (fxWave(ctx, q.x, q.y, R, ry, 0, TAU, { dark: P.rim[0], mid: P.rim[1], light: P.rim[2] }, P === SHOCK.quake ? 'flame' : P === SHOCK.frost ? 'icespike' : P.crest || 'icespike', Math.min(1, f * 1.8))) return;
  ctx.globalAlpha = 0.28 * f; ctx.strokeStyle = P.band; ctx.lineWidth = 12; // glowing danger band
  ctx.beginPath(); ctx.ellipse(q.x, q.y, R, ry, 0, 0, TAU); ctx.stroke();
  const rim = [[7, P.rim[0], 0.8], [4, P.rim[1], 1], [2, P.rim[2], pulse], [1, P.rim[3], pulse]];
  for (const [lw, col, al] of rim) { ctx.globalAlpha = al * Math.min(1, f * 1.6); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.ellipse(q.x, q.y, R, ry, 0, 0, TAU); ctx.stroke(); }
  ctx.globalAlpha = Math.min(1, f * 1.8);
  const n = Math.max(10, Math.round(R * 0.6));
  for (let i = 0; i < n; i++) { // the crest: spikes that bob up and down as the ring rolls
    const a = i / n * TAU, sx = Math.round(q.x + Math.cos(a) * R), sy = Math.round(q.y + Math.sin(a) * ry);
    const h = Math.round(4 + 3 * Math.abs(Math.sin(G.t * 18 + i * 1.7)));
    ctx.fillStyle = '#1b1626'; ctx.fillRect(sx - 2, sy - h - 1, 4, h + 2);
    ctx.fillStyle = P.spike[0]; ctx.fillRect(sx - 1, sy - h, 2, h);
    ctx.fillStyle = P.spike[1]; ctx.fillRect(sx - 1, sy - h, 1, h - 1);
    ctx.fillStyle = P.spike[2]; ctx.fillRect(sx - 1, sy - h, 1, 1);
  }
  ctx.globalAlpha = 1;
}

export class Enemy {
  constructor(kind, x, y) {
    const d = ENEMY_DEFS[kind], hp = d.prop ? d.hp : Math.round(d.hp * G.hpMul), k = d.size || 1;
    Object.assign(this, {
      nid: ++NID, kind, x, y, z: 0, ivx: 0, ivy: 0, k, r: Math.min(12, d.r * (1 + (k - 1) * 0.5)), h: bodyTall(kind) ?? Math.round(d.h * k), kbRes: d.kbRes, prop: !!d.prop, boss: !!d.boss, fly: !!d.fly,
      hp, maxHp: hp,
      state: 'chase', t: 0, cd: rand(0.6, 1.4), flash: 0, stun: 0, face: 1, alpha: 1,
      dead: false, superArmor: !!d.boss, seed: rand(0, TAU), strafe: Math.random() < 0.5 ? -1 : 1,
      hitDone: false, dir: { x: 1, y: 0 }, slam: null,
    });
    if (kind === 'spitter') this.z = 8;
    if (kind === 'bat') { this.z = 14; this.state = 'flutter'; }
    if (kind === 'ghost') this.z = 4;
    if (kind === 'slime' || kind === 'slimelet') this.state = 'idle';
    if (kind === 'warden') { this.state = 'intro'; this.phase = 1; this.summons = 0; this.swingA = 0; this.waves = []; this.walkT = 0; }
    if (kind === 'hound') { this.state = 'intro'; this.phase = 1; this.summons = 0; this.fires = []; this.breathA = 0; }
    if (kind === 'golem') { this.state = 'intro'; this.phase = 1; this.shields = 0; this.shield = false; this.rocks = []; this.quakes = []; }
    if (kind === 'bulwark') this.guardA = 0;
    if (kind === 'imp') this.bombs = [];
    if (kind === 'wraith') this.z = 6;
    if (kind === 'lurker') this.state = 'dive';
    if (kind === 'gargoyle') { this.state = 'perch'; this.superArmor = false; }
    if (kind === 'banshee') { this.z = 6; this.rings = []; }
    if (kind === 'pylon') { this.state = 'idle'; this.cd = rand(1.2, 2.4); }
    if (kind === 'mimic') { this.state = 'wake'; this.cd = 1; }
    if (kind === 'rat') this.cd = rand(0.2, 0.8);
    HOOKS[kind]?.init?.(this);
  }

  setState(s) { this.state = s; this.t = 0; }
  // Elite: a tougher, faster, glowing version of a normal monster (statue duels, cursed vaults). Drops extra gold.
  makeElite() {
    this.elite = true; this.h = Math.round((bodyTall(this.kind) ?? this.h) * 1.5);
    this.hp = this.maxHp = Math.round(this.maxHp * 3.2);
    this.kbRes = Math.max(this.kbRes, 0.5);
    return this;
  }

  hurt(dmg, dx, dy, kb, big, stun = 0) {
    if (this.dead || this.hidden) return; // (a shadow under the floor can't be hit)
    if (this.inv) { // a boss in the middle of a phase (bossphases.js): can't be hurt
      spark(this.x, this.y, this.h / 2 + 4, '#c4bfd6', 4, 70);
      if ((this.shieldTxt || 0) < G.t && this.alpha > 0.5) { this.shieldTxt = G.t + 0.6; addText(this.x, this.y - this.z - this.h - 14, 'IMMUNE', '#c4bfd6'); }
      return;
    }
    if (this.kind === 'ghost' && this.state === 'fade' && this.t > 0.25) return; // faded out: can't be hit
    if (this.kind === 'hound' && (this.state === 'under' || (this.state === 'dig' && this.t > 0.3))) return; // underground
    if (this.kind === 'lurker' && (this.state === 'under' || this.state === 'surface')) return; // under the floor
    if (this.kind === 'banshee' && this.state === 'fade' && this.t > 0.25) return;
    if (this.kind === 'bulwark' && (this.state === 'chase' || this.state === 'wind') && !big && (dx || dy) && Math.abs(angDiff(this.guardA, Math.atan2(-dy, -dx))) < 1.1) {
      // hit from the front: the shield takes it (charged hits break through, and so does anything from the side or back)
      this.flash = 0.05; this.ivx += dx * kb * 0.3; this.ivy += dy * kb * 0.3;
      spark(this.x + Math.cos(this.guardA) * 8, this.y + Math.sin(this.guardA) * 5, 8, '#e6d0a6', 6, 90); sfx.block();
      if ((this.blockTxt || 0) < G.t) { this.blockTxt = G.t + 0.5; addText(this.x, this.y - this.h - 8, 'BLOCKED', '#c4bfd6'); }
      return;
    }
    if (this.kind === 'gargoyle' && this.state === 'perch') { dmg = Math.max(1, Math.round(dmg * 0.2)); kb *= 0.1; } // stone skin
    if (this.kind === 'crack' && this.sturdy && this.sturdy()) { spark(this.x, this.y, 8, '#6b6480', 4, 60); return; } // can't break out mid-fight
    if (this.shield) { // the Golem's crystal shield: no damage until the pylons are broken
      this.flash = 0.06; spark(this.x, this.y, this.h / 2 + 6, '#9fe8ff', 4, 70);
      if ((this.shieldTxt || 0) < G.t) { this.shieldTxt = G.t + 0.6; addText(this.x, this.y - this.h - 14, 'SHIELDED', '#9fe8ff'); }
      return;
    }
    if (this.crys > 0) { // crystal armor (a Geomancer's spell): soaks damage until it shatters
      this.crys -= dmg; this.flash = 0.05; spark(this.x, this.y, this.h / 2 + 4, '#c4f5ff', 5, 80);
      addText(this.x, this.y - this.z - this.h - 6, dmg, '#7fe8ff', big);
      if (this.crys <= 0) { this.crys = 0; ring(this.x, this.y, '#7fe8ff', 3, this.r + 14, 0.3); spark(this.x, this.y, this.h / 2, '#ffffff', 12, 140); addText(this.x, this.y - this.h - 16, 'SHATTERED', '#c4f5ff'); sfx.block(); }
      return;
    }
    const hk = HOOKS[this.kind]?.hurt;
    if (hk) { const r = hk(this, dmg, dx, dy, kb, big); if (r === false) return; if (typeof r === 'number') dmg = r; }
    if (this.curseT > G.t) dmg = Math.round(dmg * 1.5); // hexed by a Cursed Doll
    if (this.boss && G.bossCap) dmg = G.bossCap(this, dmg); // (no skipping past a boss's phases)
    this.hp -= dmg;
    this.flash = big ? 0.14 : 0.1;
    if (this.prop) {
      this.wobble = 0.25;
      spark(this.x, this.y, this.h / 2, ENEMY_DEFS[this.kind].blood, 5, 70);
      if (this.hp <= 0) this.die();
      return;
    }
    // Hits hurt and push monsters, but NEVER stun them or cancel their attacks, however big (so you can't win by clicking
    // fast: watch for the warning and dodge, block or parry). Only a parry, a monster's own mistake (running into a wall)
    // or ice stops one. Mid-attack they barely budge; HEAVY monsters barely budge from small hits at any time.
    let k = kb * (1 - this.kbRes);
    if (this.superArmor) k *= 0.3;
    else if (ATTACKING.has(this.state) || (!big && HEAVY.has(this.kind))) k *= 0.35;
    // Hit after hit pushes less and less (it digs its heels in), so fast swings can't hold it away forever.
    const dug = Math.max(0, (this.dug || 0) - (G.t - (this.dugT || 0)) * 0.8);
    if (!this.boss) k /= 1 + dug;
    this.dug = Math.min(4, dug + 1); this.dugT = G.t;
    this.ivx += dx * k; this.ivy += dy * k;
    if (this.kind === 'bulwark' && big && this.state !== 'rest' && !(this.brokeT > G.t)) { this.brokeT = G.t + 4; this.setState('rest'); addText(this.x, this.y - this.h - 16, 'GUARD BROKEN', '#ffe066'); } // shield knocked aside
    addText(this.x + (G.petBlow ? rand(-7, 7) : 0), this.y - this.z - this.h - 6, dmg, G.petBlow ? '#ffb8d8' : big ? '#ffe066' : this.kind === 'gargoyle' && this.state === 'perch' ? '#8a8a8a' : '#ffffff', big);
    spark(this.x, this.y, this.z + this.h / 2, ENEMY_DEFS[this.kind].blood, big ? 10 : 6, big ? 130 : 90);
    if (this.hp <= 0) this.die();
  }

  die() {
    if (this.dead || (this.boss && G.bossHeld?.(this))) return;
    this.dead = true;
    const def = ENEMY_DEFS[this.kind], col = def.blood;
    if (this.prop) { // splinters / shards
      if (this.kind !== 'keg') sfx.breakProp(this.kind);
      for (let i = 0; i < 12; i++) { const a = rand(0, TAU), s = rand(40, 110); G.particles.push({ x: this.x, y: this.y, z: rand(2, this.h), vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: rand(30, 90), grav: 300, life: 0.6, max: 0.6, color: i % 3 ? col : '#3a2416', size: i % 4 ? 1 : 2 }); }
    } else {
      spark(this.x, this.y, this.z + this.h / 2, col, 18, 150, 0.6);
      spark(this.x, this.y, this.z + this.h / 2, '#ffffff', 6, 110, 0.3);
      ring(this.x, this.y, col, 3, this.r + 16, 0.3);
      sfx.kill(this.kind);
    }
    if (this.kind === 'brute') { shake(3); hitstop(0.12); }
    if (this.kind === 'keg') this.explode();
    HOOKS[this.kind]?.die?.(this);
    if (this.kind === 'slime') for (const s of [-1, 1]) { // splits in two
      const e = new Enemy('slimelet', this.x + s * 5, this.y); e.ivx = s * 120; e.ivy = rand(-40, 40); G.enemies.push(e);
    }
    if (this.kind === 'priest') for (const e of G.enemies) if (e.master === this.nid && !e.dead) e.die(); // its skeletons fall apart
    G.elemDeath?.(this); // the Moonstone's element skills: Wildfire, Plague Burst, Thunderstruck (skills.js)
    if (this.noLoot) return; // raised by a Bone Priest: no loot
    if (this.moon) G.onMoonDeath?.(this); // moon-touched: leaves remains you can devour (corruption.js)
    if (!this.prop && G.run) G.run.kills++;
    if (this.boss) this.bossDeath();
    const share = this.boss || this.prop ? 1 : 1 + 0.45 * (party().length - 1), rolls = () => Math.floor(share + Math.random()); // (with friends there's more gold and healing to go around; materials go to EVERY knight when someone picks them up, so they drop as if you were alone)
    for (const [type, chance] of def.drops) for (let i = type === 'heal' ? rolls() : 1; i > 0; i--) if (Math.random() < chance) spawnDrop(type === 'heal' ? 'heal' : matKey(type, def.hq && MATERIALS[type] && !MATERIALS[type].single ? Math.max(1, rollQuality(2)) : 0), this.x, this.y);
    if (!this.prop && !this.boss && def.drops.length && G.petLoot?.()) { const own = def.drops.find(([t]) => PARTS.includes(t)); if (own) spawnDrop(matKey(own[0]), this.x, this.y); } // (a Kraken's talent)
    if (this.elite) { // elites: always a monster part, sometimes a Moonstone Shard
      const own = def.drops.find(([t]) => PARTS.includes(t)); spawnDrop(matKey(own ? own[0] : PARTS[randi(0, PARTS.length - 1)]), this.x, this.y);
      if (Math.random() < 0.35) spawnDrop(SHARD, this.x, this.y);
      if (def.el) spawnDrop(matKey('ess_' + def.el, Math.random() < 0.3 ? 1 : 0), this.x, this.y); // elemental elites: always their essence
    }
    // gold
    const coins = this.boss ? 20 : this.elite ? randi(7, 10) : this.kind === 'mimic' ? 12 : this.prop ? (Math.random() < (this.kind === 'urn' ? 0.35 : 0.25) ? randi(1, 2) : 0)
      : this.kind === 'slimelet' || this.kind === 'pylon' || this.kind === 'crack' ? 0 : Math.random() < 0.75 ? randi(1, 2) : 0;
    for (let i = Math.round((coins + (def.hq && coins ? randi(0, 2) : 0)) * share); i > 0; i--) spawnDrop('gold', this.x, this.y);
    if (this.onDeath) this.onDeath(this);
  }

  update(dt) {
    const ox = this.x, oy = this.y;
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt);
    this.wobble = Math.max(0, (this.wobble || 0) - dt);
    if (this.prop) return;
    this.x += this.ivx * dt; this.y += this.ivy * dt;
    const decay = Math.exp(-9 * dt);
    this.ivx *= decay; this.ivy *= decay;

    if (this.kind === 'spitter') this.z = 8 + Math.sin(G.t * 3 + this.seed) * 2;

    if (this.kind === 'golem') this.golemFx(dt); // falling rocks and quake rings keep going even while it's stunned
    if (this.kind === 'warden') this.wardenFx(dt); // tidal waves
    if (this.kind === 'hound') this.houndFx(dt);   // ghost-fire on the floor
    if (this.kind === 'imp') this.impFx(dt);       // fire bombs in the air
    if (this.kind === 'banshee') this.bansheeFx(dt); // scream rings
    HOOKS[this.kind]?.fx?.(this, dt);
    if (this.slashT > 0) this.slashT -= dt;
    if (this.boss && G.bossUlt?.(this, dt)) return; // in a phase: bossphases.js moves it
    if (this.stun > 0) this.stun -= dt;
    else if (!G.player.dead) this[this.kind]((this.chill > 0 ? dt * (G.chillSlow ?? 0.45) : dt) * (this.elite ? 1.2 : 1) * (this.tide ? 1.15 : 1)); // chilled = slowed, elites are quicker

    if (!this.fly && this.kind !== 'lurker' && G.deepAt?.(this.x, this.y)) { this.x = ox + (this.x - ox) * 0.55; this.y = oy + (this.y - oy) * 0.55; } // wading
    const blocked = slide(this, ox, oy, this.r, this.fly);
    G.elemKnock?.(this, blocked); // Wall Slam, Bowling (skills.js)
  }

  toPlayer() {
    const p = G.player, dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy) || 1;
    return { dx, dy, d, nx: dx / d, ny: dy / d };
  }
  around(nx, ny) { return wayAround(this.x, this.y, G.player.x, G.player.y, this.fly) || { x: nx, y: ny }; } // (which way to jump: past whatever is in between)
  walk(nx, ny, sp, dt) {
    let l = Math.hypot(nx, ny); if (l <= 0.01) return;
    nx /= l; ny /= l;
    const way = !this.boss && wayAround(this.x, this.y, G.player.x, G.player.y, this.fly); // rock in the way: go around it
    if (way) { nx = way.x; ny = way.y; l = 1; }
    if (this.waiting && !way) { // not its turn: hold back at a little distance and circle, instead of piling on
      const p = G.player, px = p.x - this.x, py = p.y - this.y, pd = Math.hypot(px, py) || 1, ux = px / pd, uy = py / pd;
      const inward = nx * ux + ny * uy, hold = 62;
      if (inward > 0 && pd < hold + 30) {
        const k = Math.min(1, (hold + 30 - pd) / 30); nx -= ux * inward * k; ny -= uy * inward * k;
        if (pd < hold) { nx -= ux * 0.6; ny -= uy * 0.6; }
        nx += -uy * this.strafe * 0.5 * k; ny += ux * this.strafe * 0.5 * k;
      }
    }
    const s = this.spread(nx, ny); nx += s.x; ny += s.y;
    const l2 = Math.hypot(nx, ny) || 1; nx /= l2; ny /= l2;
    // caught on a corner (barely moved for a third of a second): step off to one side for a bit, the other side next time
    const st = this.stuck ||= { x: this.x, y: this.y, t: 0, slip: 0, s: this.strafe || 1 }; st.t += dt;
    if (st.slip > 0) { st.slip -= dt; const a = st.s * 1.75, c = Math.cos(a), q = Math.sin(a); [nx, ny] = [nx * c - ny * q, nx * q + ny * c]; }
    if (st.t > 0.35) { if (Math.hypot(this.x - st.x, this.y - st.y) < sp * Math.min(1, l) * st.t * 0.3 && !this.waiting) { if (st.slip <= 0) { st.slip = 0.55 + (st.n = (st.n || 0) + 1) % 4 * 0.3; st.s = -st.s; } } st.x = this.x; st.y = this.y; st.t = 0; }
    steer(this, nx, ny, sp * Math.min(1, l), dt, this.fly);
  }
  // Monsters don't bunch up: each one steers away from others close by, and if another monster is already
  // between it and the knight, it swings around to come from a different side instead of queuing behind.
  spread(nx, ny) {
    let x = 0, y = 0;
    if (this.boss || this.prop) return { x, y };
    const p = G.player, pd = p ? Math.hypot(p.x - this.x, p.y - this.y) : 0;
    for (const o of G.enemies) {
      if (o === this || o.dead || o.prop || o.kind === 'shadow' || o.hidden) continue;
      const dx = this.x - o.x, dy = this.y - o.y, d = Math.hypot(dx, dy) || 0.01, R = this.r + o.r + 30;
      if (d >= R * 1.6) continue;
      if (d < R) { const w = (1 - d / R) ** 2 * 2.4; x += dx / d * w; y += dy / d * w; } // personal space
      if (p && Math.hypot(p.x - o.x, p.y - o.y) < pd && -(dx * nx + dy * ny) / d > 0.6) { // o is in the way: go around it
        const side = (nx * -dy - ny * -dx) >= 0 ? -1 : 1, w = (1 - d / (R * 1.6)) * 0.9;
        x += -ny * side * w; y += nx * side * w;
      }
    }
    const m = Math.hypot(x, y); if (m > 1.6) { x *= 1.6 / m; y *= 1.6 / m; }
    return { x, y };
  }

  // Crypt Rat: tiny and quick, always in a pack. Skitters around you in little zigzags, then darts in for a nip.
  rat(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    this.cd -= dt;
    switch (this.state) {
      case 'chase': {
        const zig = Math.sin(G.t * 9 + this.seed * 3) * 0.8, close = d < 34 ? -0.4 : 1;
        this.walk(nx * close - ny * zig * this.strafe, ny * close + nx * zig * this.strafe, 74 * G.spdMul, dt);
        this.face = dx >= 0 ? 1 : -1;
        if (d < 44 && this.cd <= 0) { this.setState('wind'); this.dir = { x: nx, y: ny }; }
        break;
      }
      case 'wind': // a quick crouch (it flashes): short, so watch for it
        if (this.t < 0.15) this.dir = { x: nx, y: ny };
        this.warn = { lane: 230 * 0.16, w: laneW(this, this.dir), k: this.t / 0.3 };
        if (this.t >= 0.3) { this.setState('lunge'); this.hitDone = false; sfx.skid(); }
        break;
      case 'lunge':
        this.x += this.dir.x * 230 * dt; this.y += this.dir.y * 230 * dt;
        if (!this.hitDone && touching(this, p)) {
          this.hitDone = true;
          this.reactToGuard(p.hurt(Math.round(6 * G.dmgMul), this.x, this.y - 3), 1.2);
        }
        if (this.t >= 0.16 && this.state === 'lunge') this.setState('rest');
        break;
      case 'rest':
        if (this.t > 0.45) { this.setState('chase'); this.cd = rand(0.7, 1.5); this.strafe *= -1; }
        break;
    }
  }

  // Drowned Thrall: a huge, bloated corpse from the flooded halls. Shambles slowly; up close it raises both arms
  // and smashes the floor in front of it (a big splash), from farther away it retches up a glob of black water.
  thrall(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    this.cd -= dt;
    switch (this.state) {
      case 'chase': {
        this.walk(nx, ny, 22 * G.spdMul, dt);
        this.face = dx >= 0 ? 1 : -1;
        if (d < 58 && this.cd <= 0) {
          this.setState('wind'); this.superArmor = true; this.dir = { x: nx, y: ny };
          this.slam = { x: this.x + nx * 22, y: this.y + ny * 14, r: 34 };
          sfx.bruteWind();
        } else if (d > 90 && d < 200 && this.cd <= 0 && Math.random() < dt * 1.5) { this.setState('aim'); this.aimA = Math.atan2(ny, nx); sfx.telegraph(); }
        break;
      }
      case 'wind': {
        const s = this.slam;
        this.warn = { land: [s.x, s.y], r: s.r, k: this.t / 0.95 };
        if (this.t >= 0.95) {
          shake(5); hitstop(0.04); sfx.slam(); sfx.bubble();
          ring(s.x, s.y, '#7fd6f0', 5, s.r + 4, 0.35); spark(s.x, s.y, 0, '#7fd6f0', 14, 120); dust(s.x, s.y, 10, '#4f6a5a');
          const ex = (p.x - s.x) / s.r, ey = (p.y - s.y) / (s.r * 0.6);
          if (ex * ex + ey * ey <= 1) {
            const res = p.hurt(Math.round(24 * G.dmgMul), this.x, this.y - 12, { heavy: true });
            if (res === 'parry') { this.stun = 1.8; this.flash = 0.12; addText(this.x, this.y - this.h - 10, 'STUN', '#ffe066'); }
          }
          this.superArmor = false; this.setState('recover');
        }
        break;
      }
      case 'aim': // tracks you, then locks and retches
        if (this.t < 0.4) this.aimA = Math.atan2(ny, nx);
        this.warn = { shots: 1, spread: 0, a: this.aimA, len: 110, k: this.t / 0.6 };
        if (this.t >= 0.6) { shoot(this.x, this.y, 14, this.aimA, 120, 4, Math.round(12 * G.dmgMul), '#2f5652'); sfx.bubble(); this.setState('recover'); }
        break;
      case 'recover':
        if (this.t > 0.9) { this.setState('chase'); this.cd = rand(1.4, 2.2); }
        break;
    }
  }

  // Slag Mite: scuttles at you, flashes, then lunges.
  mite(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    this.cd -= dt;
    switch (this.state) {
      case 'chase': {
        this.walk(nx, ny, 48 * G.spdMul, dt);
        this.face = dx >= 0 ? 1 : -1;
        if (d < 60 && this.cd <= 0) { this.setState('wind'); this.dir = { x: nx, y: ny }; sfx.telegraph(); }
        break;
      }
      case 'wind': // keeps turning toward you, then locks for the last moment: dash sideways, don't just back off
        if (this.t < 0.3) this.dir = { x: nx, y: ny };
        this.warn = { lane: 270 * 0.24, w: laneW(this, this.dir), k: this.t / 0.5 };
        if (this.t >= 0.5) { this.setState('lunge'); this.hitDone = false; }
        break;
      case 'lunge':
        this.x += this.dir.x * 270 * dt; this.y += this.dir.y * 270 * dt;
        if (!this.hitDone && touching(this, p)) {
          this.hitDone = true;
          const res = p.hurt(Math.round(15 * G.dmgMul), this.x, this.y - 5);
          this.reactToGuard(res, 1.4);
        }
        if (this.t >= 0.24 && this.state === 'lunge') this.setState('rest');
        break;
      case 'rest':
        if (this.t > 0.55) { this.setState('chase'); this.cd = rand(0.5, 1.1); }
        break;
    }
  }

  reactToGuard(res, parryStun) {
    if (res === 'parry') {
      this.stun = parryStun; this.flash = 0.12;
      this.ivx = -this.dir.x * 220; this.ivy = -this.dir.y * 220;
      this.setState(this.kind === 'bat' ? 'flutter' : this.kind === 'slime' || this.kind === 'slimelet' ? 'idle' : 'rest');
      addText(this.x, this.y - this.h - 10, 'STUN', '#ffe066');
    } else if (res === 'block' || res === 'break') {
      this.ivx = -this.dir.x * 160; this.ivy = -this.dir.y * 160;
      this.setState(this.kind === 'bat' ? 'flutter' : this.kind === 'slime' || this.kind === 'slimelet' ? 'idle' : 'rest');
    }
  }

  // Voidglass Spitter: floats at range and fires crystal shards.
  spitter(dt) {
    const { dx, d, nx, ny } = this.toPlayer();
    this.face = dx >= 0 ? 1 : -1;
    this.cd -= dt;
    switch (this.state) {
      case 'chase': {
        const push = clamp((d - 115) / 40, -1, 1);
        this.walk(nx * push - ny * this.strafe * 0.6, ny * push + nx * this.strafe * 0.6, 42 * G.spdMul, dt);
        if (Math.random() < dt * 0.4) this.strafe *= -1;
        if (this.cd <= 0 && d < 230) { this.setState('charge'); sfx.telegraph(); }
        break;
      }
      case 'charge':
        if (this.t < 0.35) this.aimA = Math.atan2(ny, nx);
        this.warn = { shots: G.tier >= 1.5 ? 3 : 1, spread: 0.28, a: this.aimA, len: 120, k: this.t / 0.6 };
        if (Math.random() < 0.6) {
          const a = rand(0, TAU);
          G.particles.push({ x: this.x + Math.cos(a) * 11, y: this.y + Math.sin(a) * 7, z: this.z + 6, vx: -Math.cos(a) * 45, vy: -Math.sin(a) * 28, vz: 0, grav: 0, life: 0.22, max: 0.22, color: '#e0b0ff', size: 1 });
        }
        if (this.t >= 0.6) {
          const n = G.tier >= 1.5 ? 3 : 1, base = this.aimA;
          for (let i = 0; i < n; i++) shoot(this.x, this.y, this.z + 6, base + (i - (n - 1) / 2) * 0.28, 135, 3, Math.round(14 * G.dmgMul), '#d08cff');
          sfx.shoot();
          this.setState('chase');
          this.cd = rand(1.8, 2.6);
        }
        break;
    }
  }

  // Slag Brute: slow, tanky, telegraphed ground slam that breaks your guard.
  brute(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    this.cd -= dt;
    switch (this.state) {
      case 'chase': {
        this.walk(nx, ny, 26 * G.spdMul, dt);
        this.face = dx >= 0 ? 1 : -1;
        if (d < 60 && this.cd <= 0) {
          this.setState('wind'); this.superArmor = true;
          this.slam = { x: this.x + nx * 18, y: this.y + ny * 12, r: 40 };
          sfx.bruteWind();
        }
        break;
      }
      case 'wind':
        if (this.t >= 0.85) {
          const s = this.slam;
          shake(7); hitstop(0.05); sfx.slam();
          ring(s.x, s.y, '#ff8a3d', 6, s.r + 6, 0.35);
          dust(s.x, s.y, 16, '#8c7f78');
          spark(s.x, s.y, 0, '#ff7a2a', 10, 120);
          const ex = (p.x - s.x) / s.r, ey = (p.y - s.y) / (s.r * 0.6);
          this.dir = { x: nx, y: ny };
          if (ex * ex + ey * ey <= 1) {
            const res = p.hurt(Math.round(32 * G.dmgMul), this.x, this.y - 10, { heavy: true });
            if (res === 'parry') { this.stun = 2; this.flash = 0.12; addText(this.x, this.y - this.h - 10, 'STUN', '#ffe066'); }
          }
          this.superArmor = false;
          this.setState('recover');
        }
        break;
      case 'recover':
        if (this.t > 1.0) { this.setState('chase'); this.cd = rand(1.2, 2.0); }
        break;
    }
  }

  // ---------------- Flooded Crypt
  // Skeleton: walks up, raises its rusty sword (flashes), then slashes in front of it.
  skeleton(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    this.cd -= dt;
    switch (this.state) {
      case 'chase':
        this.walk(nx, ny, 40 * G.spdMul, dt);
        this.face = dx >= 0 ? 1 : -1;
        if (d < 40 && this.cd <= 0) { this.setState('wind'); this.dir = { x: nx, y: ny }; sfx.telegraph(); }
        break;
      case 'wind': // raises its sword, still turning toward you, then steps in and slashes
        if (this.t < 0.35) this.dir = { x: nx, y: ny };
        this.warn = { arc: 1.15, R: 42, k: this.t / 0.55 };
        if (this.t >= 0.55) {
          this.setState('slash'); sfx.swing(false);
          this.ivx += this.dir.x * 150; this.ivy += this.dir.y * 150; // the step in
          const a = Math.atan2(this.dir.y, this.dir.x);
          if (inArc(p, this.x, this.y, a, 1.15, 45)) this.reactToGuard(p.hurt(Math.round(17 * G.dmgMul), this.x, this.y - 8), 1.6);
        }
        break;
      case 'slash':
        if (this.t > 0.15) this.setState('rest');
        break;
      case 'rest':
        if (this.t > 0.55) { this.setState('chase'); this.cd = rand(0.6, 1.2); }
        break;
    }
  }

  // Skeleton Archer: keeps its distance, draws (aim line), then looses a fast bone arrow.
  archer(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    this.face = dx >= 0 ? 1 : -1;
    this.cd -= dt;
    switch (this.state) {
      case 'chase': {
        const push = clamp((d - 125) / 40, -1, 1);
        this.walk(nx * push - ny * this.strafe * 0.5, ny * push + nx * this.strafe * 0.5, 34 * G.spdMul, dt);
        if (Math.random() < dt * 0.5) this.strafe *= -1;
        if (this.cd <= 0 && d < 250 && clearLine(this.x, this.y - 6, p.x, p.y - 6)) { this.setState('aim'); sfx.telegraph(); }
        break;
      }
      case 'aim':
        if (this.t < 0.45) this.aimA = Math.atan2(p.y - this.y, p.x - this.x); // tracks you, then locks
        if (this.t >= 0.8) {
          shoot(this.x, this.y, 10, this.aimA, 250, 3, Math.round(15 * G.dmgMul), '#e6dfc8', 'bonearrow');
          sfx.bow(false);
          this.setState('chase'); this.cd = rand(1.8, 2.6);
        }
        break;
    }
  }

  // Slime: bounces toward you; landing on you hurts. Splits into two slimelets when it dies.
  slime(dt) { this.hopper(dt, 0.9, 0.5, 85, 14, 13); }
  slimelet(dt) { this.hopper(dt, 0.45, 0.35, 110, 8, 6); }
  hopper(dt, rest, air, sp, hgt, dmg) {
    const p = G.player, { dx, nx, ny } = this.toPlayer();
    this.face = dx >= 0 ? 1 : -1;
    if (this.state === 'idle' || this.state === 'chase' || this.state === 'rest') {
      if (this.state !== 'idle') this.setState('idle');
      this.z = 0;
      if (this.t > rest) { this.setState('hop'); this.dir = this.around(nx, ny); }
    } else if (this.state === 'hop') {
      const k = this.t / air, left = Math.max(0, air - this.t) * sp * G.spdMul;
      this.warn = { land: [this.x + this.dir.x * left, this.y + this.dir.y * left], r: this.r + 6, k };
      this.z = Math.sin(Math.min(1, k) * Math.PI) * hgt;
      this.x += this.dir.x * sp * G.spdMul * dt; this.y += this.dir.y * sp * G.spdMul * dt;
      if (k >= 1) {
        this.z = 0; this.setState('idle'); this.land = 0.15;
        dust(this.x, this.y, 4, '#2f8a6e');
        if (touching(this, p)) this.reactToGuard(p.hurt(Math.round(dmg * G.dmgMul), this.x, this.y - 4), 1.2);
      }
    }
    this.land = Math.max(0, (this.land || 0) - dt);
  }

  // Bat: flutters around you, then dives in a straight line.
  bat(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    this.cd -= dt;
    this.z = 12 + Math.sin(G.t * 9 + this.seed) * 3;
    switch (this.state) {
      case 'flutter': {
        const push = clamp((d - 55) / 30, -1, 1), wob = 0.8 + Math.sin(G.t * 4 + this.seed) * 0.4;
        this.walk(nx * push - ny * this.strafe * wob, ny * push + nx * this.strafe * wob, 70 * G.spdMul, dt);
        this.face = dx >= 0 ? 1 : -1;
        if (Math.random() < dt * 0.7) this.strafe *= -1;
        if (this.cd <= 0 && d < 90) { this.setState('dive'); this.dir = { x: nx, y: ny }; sfx.telegraph(); }
        break;
      }
      case 'dive':
        if (this.t < 0.22) this.dir = { x: nx, y: ny };
        this.warn = { lane: 250 * 0.35, w: laneW(this, this.dir), k: this.t / 0.4 };
        if (this.t >= 0.4) { this.setState('lunge'); this.hitDone = false; }
        break;
      case 'lunge':
        this.x += this.dir.x * 250 * dt; this.y += this.dir.y * 250 * dt;
        if (!this.hitDone && touching(this, p)) { this.hitDone = true; this.reactToGuard(p.hurt(Math.round(12 * G.dmgMul), this.x, this.y - 8), 1.4); }
        if (this.t >= 0.35 && this.state === 'lunge') { this.setState('flutter'); this.cd = rand(1.2, 2.2); }
        break;
      default: this.setState('flutter');
    }
  }

  // Ghost: drifts through pillars, fades out, reappears near you and casts slow homing wisps.
  ghost(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    this.face = dx >= 0 ? 1 : -1;
    this.cd -= dt;
    this.z = 4 + Math.sin(G.t * 2.5 + this.seed) * 3;
    switch (this.state) {
      case 'chase':
        this.alpha = 0.85;
        this.walk(nx * (d > 70 ? 1 : -0.6), ny * (d > 70 ? 1 : -0.6), 28 * G.spdMul, dt);
        if (this.cd <= 0) { this.setState(Math.random() < 0.5 ? 'fade' : 'cast'); if (this.state === 'cast') sfx.telegraph(); }
        break;
      case 'fade':
        this.alpha = Math.max(0.08, 0.85 - this.t * 2.5);
        if (this.t >= 0.6) { // reappear somewhere around you
          const z = G.zone;
          for (let i = 0; i < 12; i++) {
            const a = rand(0, TAU), x = p.x + Math.cos(a) * 75, y = p.y + Math.sin(a) * 55;
            if (free(x, y, this.r, true) && (!z || (x > z.px0 && x < z.px1 && y > z.py0 && y < z.py1))) { this.x = x; this.y = y; break; }
          }
          this.setState('appear'); ring(this.x, this.y, '#bfe6ff', 2, 16, 0.25);
        }
        break;
      case 'appear':
        this.alpha = Math.min(0.85, this.t * 3);
        if (this.t >= 0.3) { this.setState('cast'); sfx.telegraph(); }
        break;
      case 'cast':
        this.alpha = 0.85;
        if (this.t >= 0.6) {
          const base = Math.atan2(ny, nx);
          for (let i = -1; i <= 1; i++) { const b = shoot(this.x, this.y, this.z + 8, base + i * 0.5, 80, 3, Math.round(12 * G.dmgMul), '#9fe0ff'); b.homing = 1.6; b.life = 4; }
          sfx.chime();
          this.setState('chase'); this.cd = rand(2.2, 3.2);
        }
        break;
      default: this.setState('chase');
    }
  }

  // ---------------- newer crypt monsters (each has an element and drops its essence)
  // Shieldbearer (Earth): hides behind a tower shield. Hits from the front bounce off (charged hits break through and
  // knock the shield aside). The shield turns slowly, so circle around it, or wait out its shield bash and punish.
  bulwark(dt) {
    const p = G.player, { d, nx, ny } = this.toPlayer();
    this.cd -= dt;
    if (this.state === 'chase' || this.state === 'wind') this.guardA += clamp(angDiff(this.guardA, Math.atan2(ny, nx)), -2.2 * dt, 2.2 * dt);
    this.face = Math.cos(this.guardA) >= 0 ? 1 : -1;
    switch (this.state) {
      case 'chase':
        this.walk(nx, ny, 30 * G.spdMul, dt);
        if (d < 52 && this.cd <= 0) { this.setState('wind'); sfx.telegraph(); }
        break;
      case 'wind':
        this.dir = { x: Math.cos(this.guardA), y: Math.sin(this.guardA) };
        this.warn = { lane: 220 * 0.22, w: laneW(this, this.dir), k: this.t / 0.6 };
        if (this.t >= 0.6) { this.setState('lunge'); this.hitDone = false; sfx.whoosh(); }
        break;
      case 'lunge':
        this.x += this.dir.x * 220 * dt; this.y += this.dir.y * 220 * dt;
        if (!this.hitDone && touching(this, p)) {
          this.hitDone = true;
          const res = p.hurt(Math.round(16 * G.dmgMul), this.x, this.y - 6, { heavy: true });
          if (res !== 'miss' && res !== 'parry') { p.ivx += this.dir.x * 170; p.ivy += this.dir.y * 170; dust(p.x, p.y, 6, '#a8865c'); }
          this.reactToGuard(res, 1.6);
        }
        if (this.t >= 0.22 && this.state === 'lunge') this.setState('rest');
        break;
      case 'rest': // shield lowered: open to hits from any side
        if (this.t > 0.9) { this.setState('chase'); this.cd = rand(0.8, 1.4); }
        break;
      default: this.setState('chase');
    }
  }

  // Cinder Imp (Fire): keeps its distance and lobs fire bombs. A red circle marks where each one lands.
  imp(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    this.face = dx >= 0 ? 1 : -1;
    this.cd -= dt;
    switch (this.state) {
      case 'chase': {
        const push = clamp((d - 140) / 40, -1, 1);
        this.walk(nx * push - ny * this.strafe * 0.5, ny * push + nx * this.strafe * 0.5, 38 * G.spdMul, dt);
        if (Math.random() < dt * 0.5) this.strafe *= -1;
        if (this.cd <= 0 && d < 240) { this.setState('aim'); sfx.telegraph(); }
        break;
      }
      case 'aim':
        if (this.t >= 0.45) {
          const n = G.depth >= 3 ? 2 : 1;
          for (let i = 0; i < n; i++) this.bombs.push({ x0: this.x, y0: this.y, x: p.x + (i ? rand(-34, 34) : (p.vx || 0) * 0.3), y: p.y + (i ? rand(-22, 22) : (p.vy || 0) * 0.3), t: 0, fall: 0.95 });
          sfx.whoosh(); this.setState('chase'); this.cd = rand(2.0, 2.8);
        }
        break;
      default: this.setState('chase');
    }
  }
  impFx(dt) {
    for (const b of this.bombs) {
      b.t += dt;
      if (!b.done && b.t >= b.fall) {
        b.done = true; sfx.fire(); shake(2);
        if (!playFx('blast', b.x, b.y - 3, '#ff7a2a', { life: 0.45, s: 24 / 45 })) ring(b.x, b.y, '#ffd98a', 3, 24, 0.25); spark(b.x, b.y, 2, '#f07a2a', 12, 110); spark(b.x, b.y, 2, '#ffd34a', 6, 80);
        hitAll(k => Math.hypot(k.x - b.x, (k.y - b.y) / 0.62) < 24, k => k.hurt(Math.round(14 * G.dmgMul), b.x, b.y - 6));
      }
    }
    this.bombs = this.bombs.filter(b => !b.done);
  }

  // Wraith (Wind): circles at mid range, marks a long lane, then rides the wind straight through you.
  // From floor 7 it dashes twice in a row.
  wraith(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    this.cd -= dt;
    this.z = 6 + Math.sin(G.t * 3 + this.seed) * 2;
    switch (this.state) {
      case 'chase': {
        this.face = dx >= 0 ? 1 : -1;
        const push = clamp((d - 95) / 30, -1, 1);
        this.walk(nx * push - ny * this.strafe * 0.7, ny * push + nx * this.strafe * 0.7, 46 * G.spdMul, dt);
        if (Math.random() < dt * 0.6) this.strafe *= -1;
        if (this.cd <= 0 && d < 170) { this.setState('wind'); this.dashes = G.depth >= 7 ? 2 : 1; sfx.telegraph(); }
        break;
      }
      case 'wind':
        if (this.t < 0.4) { this.dir = { x: nx, y: ny }; this.face = nx >= 0 ? 1 : -1; }
        this.warn = { lane: 520 * 0.3, w: laneW(this, this.dir), k: this.t / 0.6 };
        if (this.t >= 0.6) { this.setState('lunge'); this.hitDone = false; sfx.whoosh(); }
        break;
      case 'lunge':
        this.x += this.dir.x * 520 * dt; this.y += this.dir.y * 520 * dt;
        if (Math.random() < 0.8) G.particles.push({ x: this.x + rand(-4, 4), y: this.y, z: this.z + rand(2, 12), vx: -this.dir.x * 60, vy: -this.dir.y * 60, vz: 0, grav: 0, life: 0.3, max: 0.3, color: '#86e3d2', size: 1 });
        if (!this.hitDone && touching(this, p)) { this.hitDone = true; this.reactToGuard(p.hurt(Math.round(18 * G.dmgMul), this.x, this.y - 8), 1.4); }
        if (this.t >= 0.3 && this.state === 'lunge') {
          if (--this.dashes > 0) { this.setState('wind'); this.t = 0.15; sfx.telegraph(); } else this.setState('rest');
        }
        break;
      case 'rest': if (this.t > 0.8) { this.setState('chase'); this.cd = rand(1.4, 2.2); } break;
      default: this.setState('chase');
    }
  }

  // Bog Lurker (Poison): swims under the floor toward you (can't be hit), bursts up under a red circle,
  // then sits out of the water spitting poison: that's when you hit it.
  lurker(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    switch (this.state) {
      case 'under':
        this.walk(nx, ny, 62 * G.spdMul, dt);
        if (d < 14 || this.t > 3.2) { this.setState('surface'); sfx.rumble(); }
        break;
      case 'surface':
        if (this.t < 0.3) this.walk(nx, ny, 40 * G.spdMul, dt);
        if (this.t >= 0.65) {
          this.setState('up'); this.spat = false; shake(2); sfx.slam();
          dust(this.x, this.y, 12, '#3f6a2f'); spark(this.x, this.y, 2, '#86d84a', 12, 120); ring(this.x, this.y, '#86d84a', 3, 28, 0.3);
          hitAll(k => Math.hypot(k.x - this.x, (k.y - this.y) / 0.62) < 26, k => k.hurt(Math.round(18 * G.dmgMul), this.x, this.y + 4, { heavy: true }));
        }
        break;
      case 'up':
        this.face = dx >= 0 ? 1 : -1;
        if (this.t < 0.45) this.aimA = Math.atan2(ny, nx);
        if (this.t >= 0.7 && !this.spat) {
          this.spat = true; sfx.shoot();
          for (let i = -1; i <= 1; i++) shoot(this.x, this.y, 6, this.aimA + i * 0.3, 120, 3, Math.round(12 * G.dmgMul), '#86d84a');
        }
        if (this.t > 2.0) this.setState('sink');
        break;
      case 'sink': if (this.t > 0.35) this.setState('under'); break;
      case 'dive': if (this.t > 0.5) this.setState('under'); break; // just spawned: sinks into the floor
      default: this.setState('under');
    }
  }

  // Bone Priest (Moon): stays far back and raises skeletons (up to 3 at a time). Hit it mid-spell to stop it;
  // kill it and its skeletons fall apart. When it has enough skeletons it throws slow homing moonfire instead.
  priest(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    this.face = dx >= 0 ? 1 : -1;
    this.cd -= dt;
    switch (this.state) {
      case 'chase': {
        const push = clamp((d - 170) / 40, -1, 1);
        this.walk(nx * push - ny * this.strafe * 0.4, ny * push + nx * this.strafe * 0.4, 30 * G.spdMul, dt);
        if (Math.random() < dt * 0.4) this.strafe *= -1;
        if (d < 50 && (this.blinkAt || 0) < G.t) { // too close: blinks away
          this.blinkAt = G.t + 4; ring(this.x, this.y, '#a9a2ff', 2, 18, 0.3);
          const z = G.zone;
          for (let i = 0; i < 16; i++) {
            const a = rand(0, TAU), x = p.x + Math.cos(a) * 150, y = p.y + Math.sin(a) * 100;
            if (free(x, y, this.r) && (!z || (x > z.px0 + 12 && x < z.px1 - 12 && y > z.py0 + 12 && y < z.py1 - 8))) { this.x = x; this.y = y; break; }
          }
          ring(this.x, this.y, '#a9a2ff', 2, 18, 0.3); sfx.chime(); break;
        }
        if (this.cd <= 0) {
          const mine = G.enemies.filter(e => e.master === this.nid && !e.dead).length + G.glyphs.filter(g => g.master === this.nid && !g.spawned).length;
          this.setState(mine < 3 ? 'cast' : 'aim'); sfx.telegraph();
        }
        break;
      }
      case 'cast': // raising the dead (the glyphs show where)
        if (this.t >= 1.0) {
          for (let i = 0; i < 2; i++) {
            let x = this.x, y = this.y;
            for (let tries = 0; tries < 12; tries++) { const a = rand(0, TAU), tx = this.x + Math.cos(a) * 30, ty = this.y + Math.sin(a) * 20; if (free(tx, ty, 7)) { x = tx; y = ty; break; } }
            G.glyphs.push({ kind: 'skeleton', x, y, t: 0.2, spawned: false, master: this.nid });
          }
          sfx.spawn(); this.setState('chase'); this.cd = rand(3.5, 4.5);
        }
        break;
      case 'aim':
        if (this.t >= 0.6) {
          const b = shoot(this.x, this.y, 14, Math.atan2(ny, nx), 85, 4, Math.round(14 * G.dmgMul), '#a9a2ff', 'moonorb'); b.homing = 1.4; b.life = 4.5;
          sfx.chime(); this.setState('chase'); this.cd = rand(2.2, 3.0);
        }
        break;
      default: this.setState('chase');
    }
  }

  // Revenant (Lightning): a dead knight. Doesn't flinch while attacking. A three-swing combo (each swing shows
  // its arc; parry any of them to stun it) or a charge down a lane that breaks your guard.
  revenant(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    this.cd -= dt;
    switch (this.state) {
      case 'chase':
        this.superArmor = false;
        this.walk(nx, ny, 34 * G.spdMul, dt);
        this.face = dx >= 0 ? 1 : -1;
        if (this.cd > 0) break;
        this.dir = { x: nx, y: ny };
        if (d < 52) { this.combo = 3; this.hitDone = false; this.setState('swing'); this.superArmor = true; sfx.bruteWind(); }
        else if (d < 170) { this.setState('rushwind'); this.superArmor = true; sfx.bruteWind(); }
        else this.cd = 0.3;
        break;
      case 'swing': {
        const wind = this.combo === 3 ? 0.5 : 0.32;
        if (this.t < wind * 0.6) { this.dir = { x: nx, y: ny }; this.face = nx >= 0 ? 1 : -1; }
        this.warn = { arc: 1.2, R: 50, k: this.t / wind };
        if (this.t >= wind && !this.hitDone) {
          this.hitDone = true; this.slashT = 0.15; sfx.swing(true); sfx.zap();
          this.ivx += this.dir.x * 170; this.ivy += this.dir.y * 170;
          spark(this.x + this.dir.x * 24, this.y + this.dir.y * 16, 10, '#f2d43a', 6, 90);
          const a = Math.atan2(this.dir.y, this.dir.x);
          if (inArc(p, this.x, this.y, a, 1.2, 53)) {
            const res = p.hurt(Math.round(17 * G.dmgMul), this.x, this.y - 10);
            if (res === 'parry' || res === 'block') { this.superArmor = false; this.combo = 0; this.reactToGuard(res, 1.4); break; }
          }
        }
        if (this.t >= wind + 0.18) {
          if (--this.combo > 0) { this.setState('swing'); this.hitDone = false; }
          else { this.superArmor = false; this.setState('rest'); }
        }
        break;
      }
      case 'rushwind': // lowers its shoulder: the lane shows where it'll charge
        if (this.t < 0.45) { this.dir = { x: nx, y: ny }; this.face = nx >= 0 ? 1 : -1; }
        if (this.t >= 0.75) { this.setState('rush'); this.hitDone = false; sfx.whoosh(); }
        break;
      case 'rush':
        this.x += this.dir.x * 300 * dt; this.y += this.dir.y * 300 * dt;
        if (Math.random() < 0.6) spark(this.x, this.y, 8, '#f2d43a', 1, 40);
        if (!this.hitDone && touching(this, p)) {
          this.hitDone = true;
          const res = p.hurt(Math.round(20 * G.dmgMul), this.x, this.y - 8, { heavy: true });
          if (res === 'parry') { this.superArmor = false; this.reactToGuard(res, 1.6); break; }
        }
        if (this.t >= 0.45) { this.superArmor = false; this.setState('rest'); }
        break;
      case 'rest': this.superArmor = false; if (this.t > 1.0) { this.setState('chase'); this.cd = rand(0.6, 1.1); } break;
      default: this.superArmor = false; this.setState('chase');
    }
  }

  // Gargoyle (Earth): sits still as a stone statue (hits barely scratch it). Wakes when you come near, flies
  // around you, then dives onto a red circle and cracks the floor. After landing it's dazed: hit it then.
  gargoyle(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    switch (this.state) {
      case 'perch':
        this.z = Math.max(0, this.z - 60 * dt);
        if ((d < 110 && this.t > 0.6) || this.t > 2.5) { this.setState('chase'); sfx.whoosh(); }
        break;
      case 'chase': {
        this.z = Math.min(22, this.z + 50 * dt);
        this.face = dx >= 0 ? 1 : -1;
        const push = clamp((d - 70) / 30, -1, 1);
        this.walk(nx * push - ny * this.strafe, ny * push + nx * this.strafe, 75 * G.spdMul, dt);
        if (Math.random() < dt * 0.5) this.strafe *= -1;
        if (this.t > 1.6 && d < 200) { this.setState('dive'); this.superArmor = true; this.leapTo = { x: p.x, y: p.y }; sfx.telegraph(); }
        break;
      }
      case 'dive':
        this.z = Math.min(30, this.z + 30 * dt);
        if (this.t < 0.45) this.leapTo = { x: p.x, y: p.y };
        if (this.t >= 0.75) { this.setState('swoop'); this.from = { x: this.x, y: this.y, z: this.z }; sfx.whoosh(); }
        break;
      case 'swoop': {
        const k = Math.min(1, this.t / 0.25), f = this.from, to = this.leapTo;
        this.x = f.x + (to.x - f.x) * k; this.y = f.y + (to.y - f.y) * k; this.z = f.z * (1 - k);
        if (k >= 1) {
          shake(4); sfx.slam(); dust(this.x, this.y, 14, '#a8865c'); ring(this.x, this.y, '#e6d0a6', 4, 32, 0.3);
          hitAll(k2 => Math.hypot(k2.x - this.x, (k2.y - this.y) / 0.62) < 30, k2 => k2.hurt(Math.round(20 * G.dmgMul), this.x, this.y, { heavy: true }));
          this.superArmor = false; this.setState('dazed');
        }
        break;
      }
      case 'dazed': if (this.t > 1.3) this.setState('perch'); break;
      default: this.superArmor = false; this.setState('chase');
    }
  }

  // Banshee (Ice): screams out a ring of freezing sound (dash through it), throws a fan of icy wisps,
  // and fades out to reappear near you.
  banshee(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    this.face = dx >= 0 ? 1 : -1;
    this.cd -= dt;
    this.z = 6 + Math.sin(G.t * 2 + this.seed) * 3;
    switch (this.state) {
      case 'chase': {
        this.alpha = 0.9;
        const push = clamp((d - 90) / 30, -1, 1);
        this.walk(nx * push - ny * this.strafe * 0.6, ny * push + nx * this.strafe * 0.6, 32 * G.spdMul, dt);
        if (Math.random() < dt * 0.4) this.strafe *= -1;
        if (this.cd <= 0) { this.setState(d < 120 ? pickW({ scream: 2, cast: 1 }) : pickW({ cast: 2, fade: 1.5 })); if (this.state !== 'fade') sfx.telegraph(); }
        break;
      }
      case 'scream':
        if (this.t >= 0.8) {
          this.rings.push({ x: this.x, y: this.y, R: 8, hit: [] });
          if (G.depth >= 8) this.rings.push({ x: this.x, y: this.y, R: 8, delay: 0.45, hit: [] });
          sfx.ice(); shake(2); this.setState('chase'); this.cd = rand(2.0, 2.8);
        }
        break;
      case 'cast':
        if (this.t >= 0.6) {
          const base = Math.atan2(ny, nx);
          for (let i = -2; i <= 2; i++) shoot(this.x, this.y, this.z + 8, base + i * 0.32, 95, 3, Math.round(12 * G.dmgMul), '#c4f5ff');
          sfx.ice(); this.setState('chase'); this.cd = rand(2.0, 2.8);
        }
        break;
      case 'fade':
        this.alpha = Math.max(0.08, 0.9 - this.t * 2.5);
        if (this.t >= 0.6) {
          const z = G.zone;
          for (let i = 0; i < 12; i++) {
            const a = rand(0, TAU), x = p.x + Math.cos(a) * 80, y = p.y + Math.sin(a) * 55;
            if (free(x, y, this.r, true) && (!z || (x > z.px0 && x < z.px1 && y > z.py0 && y < z.py1))) { this.x = x; this.y = y; break; }
          }
          this.alpha = 0.9; ring(this.x, this.y, '#c4f5ff', 2, 16, 0.25); this.setState('scream'); sfx.telegraph();
        }
        break;
      default: this.setState('chase');
    }
  }
  bansheeFx(dt) {
    for (const q of this.rings) {
      if (q.delay > 0) { q.delay -= dt; continue; }
      q.R += 140 * dt;
      hitAll(k => !q.hit.includes(k.kid ?? 0) && Math.abs(Math.hypot(k.x - q.x, (k.y - q.y) * 1.6) - q.R) < 7, k => { if (k.hurt(Math.round(13 * G.dmgMul), q.x, q.y) !== 'miss') q.hit.push(k.kid ?? 0); });
    }
    this.rings = this.rings.filter(q => q.R < 160);
  }

  // ---------------- MINIBOSS: The Drowned Warden
  // A giant armored skeleton with a rusted greatsword. Cleaves up close, leaps onto you, fires rings of bone shards,
  // and has two phases where it can't be hurt (bossphases.js). Below half health it gets angrier: faster, double cleaves, double rings.
  warden(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    const rage = this.phase === 2 ? 0.75 : 1; // shorter wind-ups in phase 2
    if (this.phase === 1 && this.hp < this.maxHp / 2) {
      this.phase = 2; banner('THE WARDEN RAGES', 'red'); shake(5); sfx.bruteWind();
      ring(this.x, this.y, '#7fe8ff', 4, 60, 0.5);
    }
    if (this.state !== 'leap' && this.state !== 'land') this.face = dx >= 0 ? 1 : -1;
    this.cd -= dt;
    const aim = Math.atan2(ny, nx);
    switch (this.state) {
      case 'intro':
        if (this.t > 1.6) { this.setState('chase'); this.cd = 0.6; }
        break;
      case 'chase': {
        this.walk(nx, ny, (this.phase === 2 ? 38 : 30) * G.spdMul, dt);
        this.walkT += dt;
        if (this.cd > 0) break;
        this.dir = { x: nx, y: ny }; this.swingA = aim;
        const pick = d < 62 ? pickW({ wind: 5, spinwind: this.phase === 2 ? 4 : 2 })
          : d < 150 ? pickW({ thrustwind: 3.5, crouch: 3, tidewind: 2, volley: 1.5 })
          : pickW({ crouch: 3.5, tidewind: 3.5, volley: 3 });
        this.setState(pick);
        if (pick === 'wind') this.combo = this.phase === 2 ? 2 : 1;
        if (pick === 'crouch') this.leapTo = { x: p.x, y: p.y };
        if (pick === 'volley') sfx.telegraph(); else sfx.bruteWind();
        break;
      }
      // Thrust: pulls the sword back (lane on the floor), then charges forward point-first.
      case 'thrustwind':
        if (this.t < 0.45 * rage) { this.dir = { x: nx, y: ny }; this.swingA = aim; }
        if (this.t >= 0.8 * rage) { this.setState('thrust'); this.hitDone = false; sfx.whoosh(); shake(2); }
        break;
      case 'thrust': {
        const sp = 320 * G.spdMul, mx = this.dir.x * sp * dt, my = this.dir.y * sp * dt;
        if (!this.hitDone) hitAll(k => dist(this.x + this.dir.x * 22, this.y + this.dir.y * 14, k.x, k.y) < 20, k => { this.hitDone = true; k.hurt(Math.round(24 * G.dmgMul), this.x, this.y - 12, { heavy: true }); });
        if (Math.random() < 0.7) dust(this.x, this.y, 1, '#5a6a7a');
        if (!free(this.x + mx, this.y + my, this.r, false) || this.t > 0.38) { this.setState('rest'); dust(this.x, this.y, 8, '#5a6a7a'); }
        else { this.x += mx; this.y += my; }
        break;
      }
      // Sweep: holds the sword low behind, then spins all the way round (twice when it rages, drifting toward you).
      case 'spinwind':
        if (this.t >= 0.85 * rage) { this.setState('spin'); this.spins = this.phase === 2 ? 2 : 1; this.hitDone = false; sfx.swing(true); }
        break;
      case 'spin':
        if (this.phase === 2) this.walk(nx, ny, 55 * G.spdMul, dt);
        if (!this.hitDone && this.t > 0.08) {
          this.hitDone = true; shake(3);
          hitAll(k => { const ex = (k.x - this.x) / 66, ey = (k.y - this.y) / 42; return ex * ex + ey * ey <= 1; }, k => k.hurt(Math.round(22 * G.dmgMul), this.x, this.y - 12, { heavy: true }));
        }
        if (this.t >= 0.42) { if (--this.spins > 0) { this.setState('spin'); this.hitDone = false; sfx.swing(true); } else this.setState('rest'); }
        break;
      // Tidal wave: raises the sword overhead (water gathers), then slams it down and a wave rolls out toward you.
      case 'tidewind':
        this.swingA = aim;
        if (Math.random() < 0.5) { const a = rand(0, TAU); G.particles.push({ x: this.x + Math.cos(a) * 30, y: this.y + Math.sin(a) * 18, z: 1, vx: -Math.cos(a) * 50, vy: -Math.sin(a) * 30, vz: rand(30, 70), grav: 120, life: 0.4, max: 0.4, color: Math.random() < 0.5 ? '#7fe8ff' : '#3f6f8a', size: 1 }); }
        if (this.t >= 0.95 * rage) {
          this.setState('tideslam'); sfx.slam(); shake(5); hitstop(0.04);
          ring(this.x + Math.cos(aim) * 26, this.y + Math.sin(aim) * 16, '#9fe0ff', 5, 40, 0.35);
          this.waves.push({ x: this.x, y: this.y, a: aim, R: 18, half: 0.75, hit: [] });
          if (this.phase === 2) this.waves.push({ x: this.x, y: this.y, a: aim + Math.PI, R: 18, half: 0.75, hit: [] }); // and one behind it
        }
        break;
      case 'tideslam':
        if (this.t > 0.5) this.setState('rest');
        break;
      case 'wind': // greatsword raised behind
        this.swingA = Math.atan2(this.dir.y, this.dir.x);
        if (this.t >= 0.75 * rage) {
          this.setState('cleave'); sfx.swing(true); shake(4);
          const a = this.swingA;
          ring(this.x + Math.cos(a) * 30, this.y + Math.sin(a) * 18, '#d6d0cc', 6, 40, 0.25);
          for (let i = 0; i < 14; i++) { const aa = a + rand(-1.2, 1.2), s = rand(80, 160); G.particles.push({ x: this.x + Math.cos(aa) * 40, y: this.y + Math.sin(aa) * 26, z: 6, vx: Math.cos(aa) * s, vy: Math.sin(aa) * s * 0.6, vz: rand(20, 60), grav: 200, life: 0.35, max: 0.35, color: i % 2 ? '#9fe0ff' : '#d6d0cc', size: 1 }); }
          if (inArc(p, this.x, this.y, a, 1.35, 69)) {
            const res = p.hurt(Math.round(26 * G.dmgMul), this.x, this.y - 14, { heavy: true });
            if (res === 'parry') { this.stun = 1.4; this.flash = 0.12; addText(this.x, this.y - this.h - 10, 'STAGGER', '#ffe066'); this.setState('rest'); this.combo = 0; }
          }
        }
        break;
      case 'cleave':
        if (this.t >= 0.25) {
          if (--this.combo > 0) { this.setState('wind'); this.dir = { x: nx, y: ny }; this.t = 0.3 * rage; }
          else this.setState('rest');
        }
        break;
      case 'crouch': // gathers itself, then jumps
        if (this.t >= 0.5 * rage) { this.setState('leap'); this.from = { x: this.x, y: this.y }; sfx.whoosh(); }
        break;
      case 'leap': {
        const k = Math.min(1, this.t / 0.75), to = this.leapTo;
        this.x = this.from.x + (to.x - this.from.x) * k; this.y = this.from.y + (to.y - this.from.y) * k;
        this.z = Math.sin(k * Math.PI) * 60;
        if (k >= 1) {
          this.z = 0; this.setState('land'); sfx.slam(); shake(7); hitstop(0.06);
          ring(this.x, this.y, '#9fe0ff', 6, 56, 0.4); ring(this.x, this.y, '#ffffff', 4, 36, 0.25); dust(this.x, this.y, 22, '#5a6a7a');
          for (let i = 0; i < 16; i++) { const a = rand(0, TAU); G.particles.push({ x: this.x + Math.cos(a) * 20, y: this.y + Math.sin(a) * 12, z: 1, vx: Math.cos(a) * 90, vy: Math.sin(a) * 50, vz: rand(40, 90), grav: 300, life: 0.5, max: 0.5, color: i % 2 ? '#3f6f8a' : '#9fe0ff', size: 1 }); } // splash
          hitAll(k => oval(k, this.x, this.y) < 54, k => k.hurt(Math.round(24 * G.dmgMul), this.x, this.y - 10, { heavy: true }));
          if (this.phase === 2) this.boneRing(10, 0);
        }
        break;
      }
      case 'land':
        if (this.t > 0.6) this.setState('rest');
        break;
      case 'volley':
        if (this.t >= 0.6 * rage) {
          this.boneRing(12, 0);
          if (this.phase === 2) { this.setState('volley2'); break; }
          this.setState('rest');
        }
        break;
      case 'volley2':
        if (this.t >= 0.35) { this.boneRing(12, Math.PI / 12); this.setState('rest'); }
        break;
      case 'summon':
        if (this.t >= 1.0) {
          const z = G.zone;
          for (const s of [-1, 1]) {
            const x = clamp(this.x + s * 50, z.px0 + 14, z.px1 - 14), y = clamp(this.y + 10, z.py0 + 14, z.py1 - 10);
            G.glyphs.push({ kind: 'skeleton', x, y, t: 0, spawned: false });
          }
          this.setState('rest');
        }
        break;
      case 'rest':
        if (this.t > (this.phase === 2 ? 0.6 : 0.95)) { this.setState('chase'); this.cd = rand(0.4, 1.0) * rage; }
        break;
      default: this.setState('chase');
    }
  }
  // ---------------- MINIBOSS: The Crypt Hound
  // A huge skeletal dog wreathed in ghost-fire. Circles you fast, snaps when you're close, pounces from mid range,
  // and from far away lines up a charge across the room: dodge it and it slams into the wall, dazed (your opening).
  // Two phases where it can't be hurt (bossphases.js). Below half it frenzies: red fire, double bites, double charges, bone shards on landing.
  hound(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    const rage = this.phase === 2 ? 0.75 : 1;
    if (this.phase === 1 && this.hp < this.maxHp / 2) {
      this.phase = 2; banner('THE HOUND FRENZIES', 'red'); shake(5); sfx.bruteWind();
      ring(this.x, this.y, '#ff6a4a', 4, 60, 0.5);
    }
    if (!['charge', 'leap', 'bite'].includes(this.state)) this.face = dx >= 0 ? 1 : -1;
    this.cd -= dt; this.moving = false;
    const aim = Math.atan2(ny, nx);
    switch (this.state) {
      case 'intro':
        if (this.t > 1.4) { this.setState('chase'); this.cd = 0.5; }
        break;
      case 'chase': {
        // circles you at mid range, drifting in and out
        const want = d > 95 ? 1 : d < 55 ? -0.7 : 0.1;
        this.walk(nx * want - ny * this.strafe * 0.9, ny * want + nx * this.strafe * 0.9, (this.phase === 2 ? 98 : 82) * G.spdMul, dt);
        this.moving = true;
        { const vx = nx * want - ny * this.strafe * 0.9, vy = ny * want + nx * this.strafe * 0.9; this.turnT = (this.turnT || 0) - dt; // it runs the way it's heading, and turns on you to attack
          if (Math.abs(vx) > Math.hypot(vx, vy) * 0.4) { const f = vx > 0 ? 1 : -1; if (f !== this.runF && this.turnT <= 0) { this.runF = f; this.turnT = 0.4; } } if (this.runF) this.face = this.runF; }
        if (Math.random() < dt * 0.35) this.strafe *= -1;
        if (this.cd > 0) break;
        this.face = dx >= 0 ? 1 : -1;
        const pick = d < 48 ? 'bitewind'
          : d > 105 ? pickW({ aimcharge: 4, burrow: 2.5, crouch: 2, breathwind: 1.5 })
          : pickW({ crouch: 3, breathwind: 3.5, burrow: 2.5 });
        this.dir = { x: nx, y: ny };
        if (pick === 'bitewind') { this.setState('bitewind'); this.combo = this.phase === 2 ? 2 : 1; sfx.telegraph(); }
        else if (pick === 'aimcharge') { this.setState('aimcharge'); this.charges = this.phase === 2 ? 2 : 1; sfx.bruteWind(); }
        else if (pick === 'crouch') { this.setState('crouch'); this.leapTo = { x: p.x, y: p.y }; sfx.telegraph(); }
        else if (pick === 'breathwind') { this.setState('breathwind'); this.breathA = aim; sfx.bruteWind(); }
        else { this.setState('dig'); sfx.rumble?.(); dust(this.x, this.y, 12, '#6a6478'); }
        break;
      }
      // Ghost-fire breath: head low, fire gathers in its jaws (cone on the floor), then it breathes, slowly turning to follow you.
      case 'breathwind':
        if (this.t < 0.4 * rage) this.breathA = aim;
        this.face = Math.cos(this.breathA) >= 0 ? 1 : -1;
        if (this.t >= 0.7 * rage) { this.setState('breath'); this.tickT = 0; sfx.fire?.(); }
        break;
      case 'breath': {
        const turn = (this.phase === 2 ? 1.5 : 1.0) * dt, da = angDiff(this.breathA, aim);
        this.breathA += clamp(da, -turn, turn);
        this.face = Math.cos(this.breathA) >= 0 ? 1 : -1;
        const fire = this.phase === 2 ? ['#ff6a4a', '#ffd0a0', '#b0302a'] : ['#7fe8ff', '#e8fbff', '#2f9fbf'];
        for (let i = 0; i < 1; i++) { const a = this.breathA + rand(-0.4, 0.4), s = rand(120, 200), mx = this.x + this.face * 12; G.particles.push({ x: mx, y: this.y, z: 10, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.65, vz: rand(-10, 15), grav: 0, life: 0.45, max: 0.45, color: fire[i], size: i ? 1 : 2 }); }
        if ((this.tickT -= dt) <= 0) {
          this.tickT = 0.16;
          hitAll(k => { return inArc(k, this.x, this.y, this.breathA, 0.42, 100); },
            k => k.hurt(Math.round(7 * G.dmgMul), this.x, this.y - 8));
        }
        if (this.t >= 1.15) this.setState('rest');
        break;
      }
      // Burrow: digs into the floor, a mound of dirt hunts you down, stops (red circle), then it bursts out under you.
      case 'dig':
        this.alpha = Math.max(0, 1 - this.t / 0.5);
        if (Math.random() < 0.6) dust(this.x + rand(-8, 8), this.y, 1, '#6a6478');
        if (this.t >= 0.5) { this.setState('under'); this.alpha = 0; this.fly = true; } // (underground: passes under pillars)
        break;
      case 'under':
        this.alpha = 0;
        { const sp = (this.phase === 2 ? 130 : 105) * G.spdMul * dt, z = G.zone;
          this.x += nx * Math.min(sp, d); this.y += ny * Math.min(sp, d);
          if (z) { this.x = clamp(this.x, z.px0 + 14, z.px1 - 14); this.y = clamp(this.y, z.py0 + 14, z.py1 - 10); } }
        if (Math.random() < 0.7) dust(this.x + rand(-5, 5), this.y + rand(-2, 2), 1, '#8c7f78');
        if (this.t >= 1.5 || d < 8) {
          if (!free(this.x, this.y, this.r, false)) for (let i = 0; i < 24; i++) { // not inside a pillar: the nearest open spot
            const a = i / 8 * TAU, R = 14 + Math.floor(i / 8) * 10, x = this.x + Math.cos(a) * R, y = this.y + Math.sin(a) * R * 0.7;
            if (free(x, y, this.r, false)) { this.x = x; this.y = y; break; }
          }
          this.setState('surface'); sfx.telegraph();
        }
        break;
      case 'surface':
        this.alpha = 0;
        if (Math.random() < 0.8) dust(this.x + rand(-14, 14), this.y + rand(-8, 8), 1, '#8c7f78');
        if (this.t >= 0.6 * rage) {
          this.alpha = 1; this.z = 18; this.fly = false; this.setState('land'); sfx.slam(); shake(6); hitstop(0.05);
          ring(this.x, this.y, this.phase === 2 ? '#ff6a4a' : '#7fe8ff', 5, 46, 0.35); dust(this.x, this.y, 20, '#6a6478');
          hitAll(k => oval(k, this.x, this.y) < 42, k => k.hurt(Math.round(22 * G.dmgMul), this.x, this.y - 8, { heavy: true }));
          if (this.phase === 2) this.boneRing(8, rand(0, 1));
        }
        break;
      case 'bitewind': // head low, jaws open
        this.dir = { x: nx, y: ny };
        if (this.t >= 0.4 * rage) {
          this.setState('bite'); sfx.swing(true); shake(2);
          this.ivx = this.dir.x * 330; this.ivy = this.dir.y * 330; // snaps forward
          this.face = this.dir.x >= 0 ? 1 : -1;
          if (inArc(p, this.x, this.y, Math.atan2(this.dir.y, this.dir.x), 1.1, 48)) {
            const res = p.hurt(Math.round(18 * G.dmgMul), this.x, this.y - 8);
            if (res === 'parry') { this.stun = 1.2; this.flash = 0.12; addText(this.x, this.y - this.h - 10, 'STAGGER', '#ffe066'); this.setState('rest'); this.combo = 0; }
          }
        }
        break;
      case 'bite':
        if (this.t >= 0.25) {
          if (--this.combo > 0) { this.setState('bitewind'); this.t = 0.2 * rage; }
          else this.setState('rest');
        }
        break;
      case 'aimcharge': // locks a line on you, then commits
        if (this.t < 0.5 * rage) this.dir = { x: nx, y: ny };
        this.face = this.dir.x >= 0 ? 1 : -1;
        if (this.t >= 0.85 * rage) { this.setState('charge'); this.hitDone = false; sfx.whoosh(); }
        break;
      case 'charge': {
        const sp = 340 * G.spdMul, mx = this.dir.x * sp * dt, my = this.dir.y * sp * dt;
        this.moving = true;
        if ((this.ghostT = (this.ghostT || 0) - dt) <= 0) { this.ghostT = 0.03; (this.ghosts = this.ghosts || []).push({ x: this.x, y: this.y, face: this.face, life: 0.2 }); }
        if (this.phase === 2 && (this.trailT = (this.trailT || 0) - dt) <= 0) { this.trailT = 0.07; this.fires.push({ x: this.x, y: this.y, t: 0, life: 2.6 }); } // frenzied: a trail of fire
        if (!this.hitDone && touching(this, p)) {
          this.hitDone = true; p.hurt(Math.round(24 * G.dmgMul), this.x, this.y - 8, { heavy: true });
        }
        if (!free(this.x + mx, this.y + my, this.r, false) || this.t > 2) { // slams into the wall
          shake(6); sfx.slam(); hitstop(0.05); dust(this.x + this.dir.x * 12, this.y + this.dir.y * 8, 14, '#6a6478');
          ring(this.x + this.dir.x * 12, this.y + this.dir.y * 8, '#d6d0cc', 3, 30, 0.3);
          if (--this.charges > 0) { this.setState('aimcharge'); this.t = 0.35; }
          else { this.stun = 1.5; addText(this.x, this.y - this.h - 14, 'DAZED', '#ffe066'); this.setState('rest'); }
        } else { this.x += mx; this.y += my; }
        break;
      }
      case 'crouch':
        if (this.t >= 0.45 * rage) { this.setState('leap'); this.from = { x: this.x, y: this.y }; sfx.whoosh(); }
        break;
      case 'leap': {
        const k = Math.min(1, this.t / 0.5), to = this.leapTo;
        this.x = this.from.x + (to.x - this.from.x) * k; this.y = this.from.y + (to.y - this.from.y) * k;
        this.z = Math.sin(k * Math.PI) * 36;
        if (k >= 1) {
          this.z = 0; this.setState('land'); sfx.slam(); shake(5); hitstop(0.04);
          ring(this.x, this.y, this.phase === 2 ? '#ff6a4a' : '#7fe8ff', 5, 44, 0.35); dust(this.x, this.y, 16, '#5a6a7a');
          hitAll(k => oval(k, this.x, this.y) < 38, k => k.hurt(Math.round(20 * G.dmgMul), this.x, this.y - 8, { heavy: true }));
          if (this.phase === 2) this.boneRing(8, rand(0, 1));
        }
        break;
      }
      case 'land':
        this.z = Math.max(0, this.z - dt * 120);
        if (this.t > 0.45) this.setState('rest');
        break;
      case 'howl':
        if (this.t >= 1.0) {
          shake(4); ring(this.x, this.y, '#9fe0ff', 4, 80, 0.5); ring(this.x, this.y, '#ffffff', 2, 50, 0.3);
          const z = G.zone;
          for (let i = 0; i < 3; i++) {
            const a = i / 3 * TAU + rand(0, 1);
            G.glyphs.push({ kind: 'bat', x: clamp(this.x + Math.cos(a) * 60, z.px0 + 14, z.px1 - 14), y: clamp(this.y + Math.sin(a) * 40, z.py0 + 14, z.py1 - 10), t: 0, spawned: false });
          }
          this.setState('rest');
        }
        break;
      case 'rest':
        if (this.t > (this.phase === 2 ? 0.4 : 0.7)) { this.setState('chase'); this.cd = rand(0.3, 0.8) * rage; }
        break;
      default: this.setState('chase');
    }
  }

  // ---------------- FINAL BOSS: The Moon-Eater Golem
  // A slow hulk of stone and moonstone. Sweeps a beam from its eye (hide behind pillars or dash through it),
  // drops rocks around the room (red circles), and pounds the ground to send out quake rings (dash through them).
  // At 2/3 and 1/3 health it raises a crystal shield: break the pylons around the room to shatter it, which stuns it.
  // Last phase: the moonstone burns violet, it sweeps both ways, throws moon orbs, and everything is faster.
  golem(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    if (!this.shield && this.shields < 2 && this.hp < this.maxHp * [2 / 3, 1 / 3][this.shields]) {
      this.shields++; this.shield = true; this.setState('shieldup'); this.beam = null;
      banner('CRYSTAL SHIELD: BREAK THE PYLONS', 'red'); sfx.bruteWind(); shake(4);
      ring(this.x, this.y - 18, '#9fe8ff', 4, 50, 0.5);
      const z = G.zone, n = 2 + this.shields;
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU + rand(-0.3, 0.3);
        let x = 0, y = 0;
        for (let k = 0; k < 20; k++) {
          x = clamp(z.px0 + z.pw / 2 + Math.cos(a) * z.pw * 0.36 + rand(-20, 20), z.px0 + 20, z.px1 - 20);
          y = clamp(z.py0 + z.ph / 2 + Math.sin(a) * z.ph * 0.36 + rand(-14, 14), z.py0 + 24, z.py1 - 12);
          if (free(x, y, 8, false)) break;
        }
        const e = new Enemy('pylon', x, y); G.enemies.push(e);
        ring(x, y, '#9fe8ff', 3, 24, 0.35); spark(x, y, 8, '#c4f5ff', 12, 100);
      }
    }
    if (this.shield && !G.enemies.some(e => e.kind === 'pylon' && !e.dead)) {
      this.shield = false; this.phase = this.shields + 1; this.stun = 2.6; this.setState('recover');
      banner(this.phase === 3 ? 'THE MOONSTONE BURNS' : 'SHIELD SHATTERED', this.phase === 3 ? 'red' : 'gold');
      shake(8); hitstop(0.12); sfx.boom();
      ring(this.x, this.y - 18, '#ffffff', 5, 70, 0.5); spark(this.x, this.y, 24, '#9fe8ff', 30, 200, 0.8);
      addText(this.x, this.y - this.h - 14, 'STUNNED', '#ffe066', true);
    }
    const fast = this.phase === 3 ? 0.75 : 1;
    if (this.state !== 'beam') this.face = dx >= 0 ? 1 : -1;
    this.cd -= dt;
    const eye = this.eyePos();
    switch (this.state) {
      case 'intro':
        if (this.t > 1.8) { this.setState('walk'); this.cd = 0.8; }
        break;
      case 'walk': {
        if (d > 64) this.walk(nx, ny, (this.phase === 3 ? 24 : 18) * G.spdMul, dt);
        if (this.cd > 0) break;
        const opts = this.shield ? ['rockfall', 'rockfall', 'orbs'] : d < 72 ? ['raise', 'raise', 'eyecharge', 'rockfall'] : ['eyecharge', 'eyecharge', 'rockfall', 'raise'];
        if (this.phase === 3 && !this.shield) opts.push('orbs');
        const pick = opts[Math.floor(Math.random() * opts.length)];
        this.setState(pick);
        if (pick === 'eyecharge') { this.beamA = Math.atan2(p.y - eye.y, p.x - eye.x); sfx.telegraph(); }
        else sfx.bruteWind();
        break;
      }
      case 'raise': // both fists up
        if (this.t >= 0.8 * fast) {
          shake(8); sfx.slam(); hitstop(0.06); dust(this.x, this.y, 26, '#6a6478');
          this.quakes.push({ x: this.x, y: this.y, R: 14, hit: false, delay: 0 });
          if (this.phase >= 2) this.quakes.push({ x: this.x, y: this.y, R: 14, hit: false, delay: 0.45 });
          this.setState('recover');
        }
        break;
      case 'eyecharge': // the eye tracks you, then locks
        if (this.t < 0.6 * fast) this.beamA = Math.atan2(p.y - eye.y, p.x - eye.x);
        if (this.t >= 0.95 * fast) {
          this.sweepDir = Math.random() < 0.5 ? -1 : 1; this.beamA0 = this.beamA - this.sweepDir * 0.85;
          this.sweeps = this.phase >= 2 ? 2 : 1; this.setState('beam'); this.beamHit = 0; sfx.boom(); shake(3);
        }
        break;
      case 'beam': {
        const k = Math.min(1, this.t / (1.4 * fast));
        this.beamA = this.beamA0 + this.sweepDir * 1.7 * k;
        this.beamEnd = this.traceBeam(eye, this.beamA);
        this.beamHit -= dt;
        if (this.beamHit <= 0 && !p.dead && segDist(p.x, p.y - 6, eye.x, eye.y, this.beamEnd.x, this.beamEnd.y) < 8) {
          const res = p.hurt(Math.round(12 * G.dmgMul), this.beamEnd.x, this.beamEnd.y);
          if (res !== 'miss') this.beamHit = 0.45;
        }
        if (Math.random() < 0.7) G.particles.push({ x: this.beamEnd.x, y: this.beamEnd.y, z: 4, vx: rand(-60, 60), vy: rand(-30, 30), vz: rand(20, 60), grav: 200, life: 0.3, max: 0.3, color: Math.random() < 0.5 ? '#ffffff' : this.phase === 3 ? '#ff9ae0' : '#9fe8ff', size: 1 });
        if (k >= 1) {
          if (--this.sweeps > 0) { this.beamA0 = this.beamA; this.sweepDir *= -1; this.t = 0; }
          else { this.beamEnd = null; this.setState('recover'); }
        }
        break;
      }
      case 'rockfall': // arms up; rocks rain down after a moment
        if (this.t >= 0.6 * fast) {
          shake(3); sfx.slam();
          const z = G.zone, n = 5 + this.phase * 2 + (this.shield ? 2 : 0);
          this.rocks.push({ x: p.x, y: p.y, t: 0, fall: 1.05 });
          for (let i = 1; i < n; i++) this.rocks.push({ x: rand(z.px0 + 16, z.px1 - 16), y: rand(z.py0 + 16, z.py1 - 10), t: -i * 0.09, fall: 1.05 });
          this.setState('recover');
        }
        break;
      case 'orbs': // a ring of slow moon orbs
        if (this.t >= 0.5) {
          const n = this.phase === 3 ? 12 : 8;
          sfx.shoot();
          for (let i = 0; i < n; i++) { const b = shoot(eye.x, eye.y + 6, 14, i / n * TAU + rand(0, 0.3), 75, 4, Math.round(9 * G.dmgMul), this.phase === 3 ? '#ff9ae0' : '#9fe8ff', 'moonorb'); b.life = 4.5; }
          this.setState('recover');
        }
        break;
      case 'shieldup':
        if (this.t > 1.0) { this.setState('walk'); this.cd = 0.6; }
        break;
      case 'recover':
        if (this.t > (this.phase === 3 ? 0.55 : 0.9)) { this.setState('walk'); this.cd = rand(0.5, 1.1) * fast; }
        break;
      default: this.setState('walk');
    }
  }
  eyePos() { return { x: this.x, y: this.y - this.z - (S.golem.px ? 48 : S.golem.height - 12) }; }
  // The beam stops at walls and pillars, so pillars are cover.
  traceBeam(o, a) {
    const cx = Math.cos(a), cy = Math.sin(a) * 0.75 + 0.25; // aimed down at the floor a little
    const l = Math.hypot(cx, cy), ux = cx / l, uy = cy / l;
    let x = o.x, y = o.y;
    for (let s = 0; s < 320; s += 4) {
      const nx2 = o.x + ux * s, ny2 = o.y + uy * s;
      if (s > 20 && solidAt(nx2, ny2 + 6)) break;
      x = nx2; y = ny2;
    }
    return { x, y };
  }
  golemFx(dt) {
    const p = G.player;
    for (const r of this.rocks) {
      r.t += dt;
      if (!r.done && r.t >= r.fall) {
        r.done = true; shake(2); dust(r.x, r.y, 8, '#6a6478'); spark(r.x, r.y, 4, '#8a84a0', 8, 90);
        if (Math.random() < 0.5) sfx.slam();
        hitAll(k => oval(k, r.x, r.y) < 17, k => k.hurt(Math.round(12 * G.dmgMul), r.x, r.y - 10, { heavy: true }));
        for (const e of G.enemies) if (!e.dead && !e.boss && e.kind !== 'pylon' && dist(r.x, r.y, e.x, e.y) < 15) e.hurt(20, 0, 0, 0, true);
      }
    }
    this.rocks = this.rocks.filter(r => !r.done || r.t < r.fall + 0.25);
    for (const q of this.quakes) {
      if (q.delay > 0) { q.delay -= dt; continue; }
      q.R += 150 * dt;
      q.hitK = q.hitK || [];
      hitAll(k => !q.hitK.includes(k.kid ?? 0) && Math.abs(Math.hypot(k.x - q.x, (k.y - q.y) * 1.6) - q.R) < 7, k => { if (k.hurt(Math.round(13 * G.dmgMul), q.x, q.y) !== 'miss') q.hitK.push(k.kid ?? 0); });
      for (let i = 0; i < 2; i++) { const a = rand(0, TAU); G.particles.push({ x: q.x + Math.cos(a) * q.R, y: q.y + Math.sin(a) * q.R / 1.6, z: 0, vx: 0, vy: 0, vz: rand(40, 80), grav: 220, life: 0.35, max: 0.35, color: Math.random() < 0.5 ? '#ff6a2a' : '#ffd34a', size: Math.random() < 0.3 ? 2 : 1 }); }
    }
    this.quakes = this.quakes.filter(q => q.R < 190);
  }
  // Mimic: a treasure chest with teeth. Wakes up, then hops after you and lunges to bite.
  mimic(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    this.face = dx >= 0 ? 1 : -1;
    this.cd -= dt;
    switch (this.state) {
      case 'wake':
        this.x += Math.sin(this.t * 60) * 0.6;
        if (this.t > 0.9) this.setState('idle');
        break;
      case 'idle': case 'chase': case 'rest':
        this.z = 0;
        if (d < 46 && this.cd <= 0) { this.setState('wind'); this.dir = { x: nx, y: ny }; sfx.telegraph(); }
        else if (this.t > 0.4) { this.setState('hop'); this.dir = this.around(nx, ny); }
        break;
      case 'hop': {
        const k = this.t / 0.38;
        this.z = Math.sin(Math.min(1, k) * Math.PI) * 9;
        this.x += this.dir.x * 125 * G.spdMul * dt; this.y += this.dir.y * 125 * G.spdMul * dt;
        if (k >= 1) {
          this.z = 0; this.setState('idle'); dust(this.x, this.y, 5, '#5e3a22'); sfx.block();
          if (touching(this, p)) p.hurt(Math.round(10 * G.dmgMul), this.x, this.y - 4);
        }
        break;
      }
      case 'wind':
        if (this.t >= 0.4) {
          this.setState('chomp'); sfx.swing(true);
          this.ivx = this.dir.x * 360; this.ivy = this.dir.y * 360;
          if (d < 38) { const res = p.hurt(Math.round(16 * G.dmgMul), this.x, this.y - 6); if (res === 'parry') { this.stun = 1; addText(this.x, this.y - 20, 'STAGGER', '#ffe066'); } }
          this.cd = 1.3;
        }
        break;
      case 'chomp':
        if (this.t > 0.3) this.setState('idle');
        break;
      default: this.setState('idle');
    }
  }

  // Crystal pylon: sits still, fires a slow moon orb at you now and then.
  pylon(dt) {
    this.cd -= dt;
    if (this.cd <= 0) {
      this.cd = rand(2.2, 3.2);
      const { nx, ny } = this.toPlayer();
      shoot(this.x, this.y, 16, Math.atan2(ny, nx), 85, 3, Math.round(8 * G.dmgMul), '#9fe8ff', 'moonorb');
      sfx.shoot();
    }
  }

  // The Warden's tidal waves: arcs of water rolling outward. Dash through or get out of the way.
  wardenFx(dt) {
    for (const w of this.waves) {
      w.R += 165 * dt;
      hitAll(k => !w.hit.includes(k.kid ?? 0) && Math.abs(Math.hypot(k.x - w.x, (k.y - w.y) / 0.62) - w.R) < 9 && Math.abs(angDiff(w.a, Math.atan2((k.y - w.y) / 0.62, k.x - w.x))) < w.half,
        k => { w.hit.push(k.kid ?? 0); k.hurt(Math.round(20 * G.dmgMul), w.x, w.y, { heavy: true }); });
      if (Math.random() < 0.8) { const a = w.a + rand(-w.half, w.half); G.particles.push({ x: w.x + Math.cos(a) * w.R, y: w.y + Math.sin(a) * w.R * 0.62, z: 2, vx: Math.cos(a) * 40, vy: Math.sin(a) * 25, vz: rand(30, 60), grav: 200, life: 0.35, max: 0.35, color: Math.random() < 0.5 ? '#e8fbff' : '#7fe8ff', size: 1 }); }
    }
    this.waves = this.waves.filter(w => w.R < 300);
    if (this.phase === 2 && Math.random() < dt * 14) G.particles.push({ x: this.x + rand(-9, 9), y: this.y, z: this.h + rand(-6, 4), vx: rand(-8, 8), vy: 0, vz: rand(20, 40), grav: -10, life: 0.7, max: 0.7, color: Math.random() < 0.5 ? '#9fe0ff' : '#c4bfd6', size: 1 }); // steam pouring off it
  }
  // The Hound's ghost-fire left on the floor (frenzied charges).
  houndFx(dt) {
    for (const f of this.fires) {
      f.t += dt;
      hitAll(k => dist(f.x, f.y, k.x, k.y) < 9 && (k.fireT || 0) < G.t, k => { k.fireT = G.t + 0.5; k.hurt(Math.round(6 * G.dmgMul), f.x, f.y); });
    }
    this.fires = this.fires.filter(f => f.t < f.life);
  }
  // A powder keg going off: hurts monsters a lot, knights some, and sets off other kegs nearby (chain reactions!).
  explode() {
    const x = this.x, y = this.y;
    sfx.boom(); shake(6); hitstop(0.06);
    ring(x, y, '#ffd34a', 5, 46, 0.35); ring(x, y, '#ff4d2a', 3, 30, 0.25);
    spark(x, y, 6, '#ffd34a', 20, 170, 0.6); spark(x, y, 6, '#ff6a2a', 14, 130, 0.5); dust(x, y, 16, '#5a5066');
    hitAll(k => Math.hypot(k.x - x, (k.y - y) / 0.65) < 42, k => k.hurt(Math.round(16 * G.dmgMul), x, y, { heavy: true }));
    setTimeout(() => { // (a moment later, so chains go off one after another)
      for (const e of G.enemies) if (!e.dead && e !== this && Math.hypot(e.x - x, (e.y - y) / 0.65) < 46 + e.r) e.hurt(e.prop ? 99 : 40, e.x - x, e.y - y, 260, true, 0.4);
    }, 90);
  }
  boneRing(n, off) {
    sfx.shoot(); shake(2);
    for (let i = 0; i < n; i++) shoot(this.x, this.y, 16, off + i / n * TAU, 110, 3, Math.round(12 * G.dmgMul), '#e6dfc8', 'bone');
  }
  bossDeath() {
    shake(10); hitstop(0.25); sfx.bossDie();
    banner(ENEMY_DEFS[this.kind].title.replace('THE ', '') + ' DEFEATED', 'gold');
    G.onBossDown?.(this.kind); // (a statue for the trophy hall, workshop.js)
    for (const e of G.enemies) if (e !== this && !e.dead && !e.prop) e.die(); // its minions crumble with it
    G.glyphs = G.glyphs.filter(g => g.big);
    G.projectiles = G.projectiles.filter(b => b.owner !== 'enemy');
    if (this.kind === 'golem') { this.rocks = []; this.quakes = []; this.beamEnd = null; }
    for (let i = 0; i < 4; i++) setTimeout(() => { ring(this.x + rand(-20, 20), this.y + rand(-14, 6), i % 2 ? '#9fe0ff' : '#ffffff', 4, 50, 0.4); spark(this.x, this.y, 20, '#e6dfc8', 24, 180, 0.7); sfx.boom(); }, i * 160);
    for (let i = 0; i < 10; i++) spawnDrop(matKey(['metal', 'stone', 'leather', 'string', 'wood'][i % 5], i < 3 ? 1 : 0), this.x, this.y);
    for (const e of ['ess_moon', 'ess_frost', 'ess_venom']) spawnDrop(matKey(e, 1), this.x, this.y);
    const rank = G.tierBase > 4 ? 2 : G.tierBase > 1 ? 1 : 0; // Crypt 0, Hollows 1, Gloamwood 2
    if (ENEMY_DEFS[this.kind].final) for (const e of rank ? ['ess_moon', 'ess_moon', 'ess_stone', 'ess_storm'] : ['ess_moon']) spawnDrop(matKey(e, 2), this.x, this.y);
    // Epic and Legendary materials (for the best weapons and armor), more on deeper floors
    const BM = ['metal', 'stone', 'leather', 'string', 'wood'], ES = ['ess_ember', 'ess_frost', 'ess_storm', 'ess_moon', 'ess_gale', 'ess_venom', 'ess_stone'];
    for (let i = 0; i < [1, 3, 5][rank]; i++) spawnDrop(matKey(BM[randi(0, 4)], 2), this.x, this.y);
    if (ENEMY_DEFS[this.kind].final) for (let i = 0; i < [0, 1, 3][rank]; i++) spawnDrop(matKey(BM[randi(0, 4)], 3), this.x, this.y); // Legendary: only the final bosses, and none in the Crypt
    spawnDrop(matKey(ES[randi(0, 6)], 2), this.x, this.y);
    // its trophy (for Legendary gear) and Moonstone Shards (for upgrades): every knight gets them all (pickUp)
    const trophy = ENEMY_DEFS[this.kind].trophy || { warden: 'crown', hound: 'fang', golem: 'core' }[this.kind];
    if (trophy) spawnDrop(matKey(trophy), this.x, this.y);
    for (let j = ENEMY_DEFS[this.kind].final ? 3 : 2; j > 0; j--) spawnDrop(SHARD, this.x, this.y);
    spawnDrop(matKey(PARTS[randi(0, PARTS.length - 1)]), this.x, this.y);
  }

  drawGround(ctx) {
    HOOKS[this.kind]?.ground?.(ctx, this);
    // Regular enemies' attack warnings (set during their wind-ups): a lane for lunges, a wedge for slashes, a circle
    // where a hop lands, lines for shots. They fill in as the attack gets closer.
    const w = this.warn;
    if (w && !this.dead && (['wind', 'dive', 'hop', 'charge', 'swing'].includes(this.state) || (this.kind === 'shadow' && ['aim', 'mirror'].includes(this.state) && !this.go))) {
      const k = clamp(w.k, 0, 1), red = k > 0.82 ? '#ff2a1a' : '#ff6a4a';
      if (w.lane && FA.on) warnRect(ctx, this.x, this.y, Math.atan2(this.dir.y, this.dir.x), w.lane + this.r, w.w, k);
      else if (w.lane) {
        const a = Math.atan2(this.dir.y, this.dir.x), L = w.lane + this.r;
        ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(a);
        ctx.globalAlpha = 0.14 + k * 0.26; ctx.fillStyle = '#ff3a2a'; ctx.fillRect(0, -w.w / 2, L * k, w.w);
        ctx.globalAlpha = 0.8; ctx.fillStyle = red; ctx.fillRect(0, -w.w / 2, L, 1); ctx.fillRect(0, w.w / 2 - 1, L, 1); ctx.fillRect(L - 1, -w.w / 2, 1, w.w);
        ctx.restore();
      }
      if (w.arc && FA.on) warnWedge(ctx, this.x, this.y, Math.atan2(this.dir.y, this.dir.x), w.arc, w.R, k, ARC);
      else if (w.arc) {
        const a = Math.atan2(this.dir.y, this.dir.x);
        ctx.globalAlpha = 0.14 + k * 0.28; ctx.fillStyle = '#ff3a2a';
        ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.ellipse(this.x, this.y, w.R * k, w.R * 0.62 * k, 0, a - w.arc, a + w.arc); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 0.8; ctx.strokeStyle = red; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(this.x, this.y, w.R, w.R * 0.62, 0, a - w.arc, a + w.arc); ctx.stroke();
      }
      if (w.land) warnEllipse(ctx, w.land[0], w.land[1], w.r, w.r * 0.6, k, this.kind === 'shadow' && this.state === 'charge'); // (the Shadow's corrupted rune is a spell)
      if (w.shots && FA.on) for (let i = 0; i < w.shots; i++) { const a = w.a + (i - (w.shots - 1) / 2) * w.spread; warnTrail(ctx, [[this.x, this.y], [this.x + Math.cos(a) * w.len, this.y + Math.sin(a) * w.len]], k); }
      else if (w.shots) {
        ctx.globalAlpha = 0.25 + k * 0.45; ctx.strokeStyle = red; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
        for (let i = 0; i < w.shots; i++) { const a = w.a + (i - (w.shots - 1) / 2) * w.spread; ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(this.x + Math.cos(a) * w.len * k, this.y + Math.sin(a) * w.len * k); ctx.stroke(); }
        ctx.setLineDash([]);
      }
      ctx.globalAlpha = 1;
    }
    if (this.kind === 'imp') for (const b of this.bombs) warnEllipse(ctx, b.x, b.y, 24, 15, Math.min(1, b.t / b.fall));
    if (this.kind === 'shadow' && this.state === 'mirror' && !this.go) for (const c of this.clones || []) warnLane(ctx, c.x, c.y, Math.atan2(c.dir.y, c.dir.x), 150, 16, this.t / 0.75);
    if (this.kind === 'lurker') {
      if (this.state === 'under' || this.state === 'surface' || this.state === 'dive' || this.state === 'sink') { // ripples and a fin cutting the water
        if (this.state === 'surface') warnEllipse(ctx, this.x, this.y, 26, 16, Math.min(1, this.t / 0.65));
        const x = Math.round(this.x), y = Math.round(this.y), r = 6 + (G.t * 10 % 4);
        if (FA.on && FA.items) { // murky water boiling up around a fin
          const W = { dark: '#14281c', mid: '#3f7050', light: '#a8d8a0' }; fxLoop(ctx, 'ripple', W, x, y, { s: 0.75, sy: 0.5, fps: 14 }); fxLoop(ctx, 'bubbles', W, x + 5, y + 2, { s: 0.35, ph: 4, fps: 14 });
          itemOn(ctx, 'fin', x, y + 1, { flip: this.face < 0 });
        } else {
        ctx.globalAlpha = 0.5; ctx.strokeStyle = '#86d84a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y, r + 3, (r + 3) * 0.5, 0, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1; ctx.fillStyle = '#24401c'; ctx.beginPath(); ctx.ellipse(x, y, 7, 3, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = OUT; ctx.fillRect(x - 2, y - 6, 4, 5); ctx.fillStyle = '#86d84a'; ctx.fillRect(x - 1, y - 5, 2, 4); ctx.fillRect(x + 1, y - 3, 1, 2); }
      }
      if (this.state === 'up' && !this.spat) { // the spit it's about to fire
        const k = clamp(this.t / 0.7, 0, 1);
        if (FA.on) for (let i = -1; i <= 1; i++) { const a = this.aimA + i * 0.3; warnTrail(ctx, [[this.x, this.y], [this.x + Math.cos(a) * 110, this.y + Math.sin(a) * 110]], k); } else {
        ctx.globalAlpha = 0.25 + k * 0.45; ctx.strokeStyle = k > 0.82 ? '#ff2a1a' : '#ff6a4a'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
        for (let i = -1; i <= 1; i++) { const a = this.aimA + i * 0.3; ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(this.x + Math.cos(a) * 110 * k, this.y + Math.sin(a) * 110 * k); ctx.stroke(); }
        ctx.setLineDash([]); ctx.globalAlpha = 1; }
      }
    }
    if (this.kind === 'revenant' && this.state === 'rushwind') warnLane(ctx, this.x, this.y, Math.atan2(this.dir.y, this.dir.x), 300 * 0.45 + this.r, laneW(this, this.dir) - 8 + 6, this.t / 0.75);
    if (this.kind === 'gargoyle') {
      if ((this.state === 'dive' || this.state === 'swoop') && this.leapTo) warnEllipse(ctx, this.leapTo.x, this.leapTo.y, 30, 18, this.state === 'swoop' ? 1 : Math.min(1, this.t / 0.75));
      if (this.z > 2) { ctx.globalAlpha = 0.3; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(this.x, this.y, 9, 4, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    }
    if (this.kind === 'banshee') {
      if (this.state === 'scream') warnEllipse(ctx, this.x, this.y, 40, 25, Math.min(1, this.t / 0.8));
      for (const q of this.rings) if (!(q.delay > 0)) { // the freezing ring of sound
        drawShockwave(ctx, q, 160, SHOCK.frost);
      }
    }
    if (this.kind === 'priest' && this.state === 'cast') warnEllipse(ctx, this.x, this.y, 22, 13, Math.min(1, this.t), true);
    if (this.kind === 'brute' && this.state === 'wind' && this.slam) {
      const s = this.slam;
      warnEllipse(ctx, s.x, s.y, s.r, s.r * 0.6, Math.min(1, this.t / 0.85));
    }
    if (this.kind === 'warden') {
      if (this.state === 'wind') { // cleave arc warning
        const k = Math.min(1, this.t / (0.75 * (this.phase === 2 ? 0.75 : 1)));
        if (!warnWedge(ctx, this.x, this.y, this.swingA, 1.35, 66, k, ARC)) {
        ctx.globalAlpha = 0.15 + k * 0.25; ctx.fillStyle = '#ff3a2a';
        ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.ellipse(this.x, this.y, 66 * k, 40 * k, 0, this.swingA - 1.35, this.swingA + 1.35); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 0.8; ctx.strokeStyle = '#ff6a4a'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(this.x, this.y, 66, 40, 0, this.swingA - 1.35, this.swingA + 1.35); ctx.stroke(); ctx.globalAlpha = 1; }
      }
      if ((this.state === 'crouch' || this.state === 'leap') && this.leapTo) {
        warnEllipse(ctx, this.leapTo.x, this.leapTo.y, 52, 30, this.state === 'leap' ? Math.min(1, this.t / 0.75) : 0.1);
      }
      const rage = this.phase === 2 ? 0.75 : 1;
      if (this.state === 'thrustwind') warnLane(ctx, this.x, this.y, this.swingA, 320 * 0.38 + 22, 26, this.t / (0.8 * rage));
      if (this.state === 'spinwind') warnEllipse(ctx, this.x, this.y, 66, 42, Math.min(1, this.t / (0.85 * rage)));
      if (this.state === 'tidewind') {
        warnCone(ctx, this.x, this.y, this.swingA, 0.75, 110, this.t / (0.95 * rage));
        if (this.phase === 2) warnCone(ctx, this.x, this.y, this.swingA + Math.PI, 0.75, 110, this.t / (0.95 * rage));
      }
      for (const w of this.waves || []) { // the rolling water
        const f = Math.max(0, 1 - w.R / 300);
        if (fxWave(ctx, w.x, w.y, w.R, w.R * 0.62, w.a - w.half, w.a + w.half, { dark: '#1d4a66', mid: '#3f8fc0', light: '#c8f4ff' }, 'splash', Math.min(1, f * 1.7))) continue;
        for (const [lw, col, al] of [[7, '#1d4a66', 0.6], [4, '#3f8fc0', 0.85], [2, '#7fe8ff', 1], [1, '#e8fbff', 1]]) {
          ctx.globalAlpha = al * f; ctx.strokeStyle = col; ctx.lineWidth = lw;
          ctx.beginPath(); ctx.ellipse(w.x, w.y - (lw === 1 ? 2 : 0), w.R, w.R * 0.62, 0, w.a - w.half, w.a + w.half); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    }
    if (this.kind === 'hound') {
      if (this.state === 'aimcharge' || this.state === 'charge') { // the lane it's about to run down
        const k = this.state === 'charge' ? 1 : Math.min(1, this.t / 0.85), a = Math.atan2(this.dir.y, this.dir.x);
        if (!warnRect(ctx, this.x, this.y, a, 340, laneW(this, { y: Math.sin(a) }), this.state === 'charge' ? 0.3 : k)) {
        ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(a);
        ctx.globalAlpha = this.state === 'charge' ? 0.12 : 0.12 + k * 0.2; ctx.fillStyle = '#ff3a2a'; ctx.fillRect(0, -this.r, 340, this.r * 2);
        ctx.globalAlpha = 0.7; ctx.fillStyle = '#ff6a4a'; ctx.fillRect(0, -this.r, 340 * k, 1); ctx.fillRect(0, this.r - 1, 340 * k, 1);
        ctx.restore(); ctx.globalAlpha = 1; }
      }
      if ((this.state === 'crouch' || this.state === 'leap') && this.leapTo) warnEllipse(ctx, this.leapTo.x, this.leapTo.y, 36, 22, this.state === 'leap' ? Math.min(1, this.t / 0.5) : 0.1);
      const rage = this.phase === 2 ? 0.75 : 1, hot = this.phase === 2 ? ['#ff6a4a', '#ffd0a0', '#b0302a'] : ['#7fe8ff', '#e8fbff', '#2f9fbf'];
      if (this.state === 'breathwind') warnCone(ctx, this.x, this.y, this.breathA, 0.42, 98, this.t / (0.7 * rage), ARC);
      if (this.state === 'breath' && FA.on) { const P = { dark: hot[2], mid: hot[0], light: hot[1] }; for (const o of [-0.26, 0.26, 0]) fxLoop(ctx, 'breath', P, this.x + Math.cos(this.breathA) * 6, this.y - 8, { rot: Math.atan2(Math.sin(this.breathA + o) * 0.62, Math.cos(this.breathA + o)), s: 0.95, fps: 20, ph: o * 20 + 6 }); }
      else if (this.state === 'breath') { // the breath itself, flickering
        fireCone(ctx, this.x + this.face * 12, this.y - 6, this.breathA, 0.42, 92, { dark: hot[2], mid: hot[0], light: hot[1] }, Math.min(1, this.t / 0.25));
      }
      if (this.state === 'under' || this.state === 'surface' || (this.state === 'dig' && this.t > 0.3)) { // the dirt mound moving under the floor
        if (this.state === 'surface') warnEllipse(ctx, this.x, this.y, 40, 24, Math.min(1, this.t / (0.6 * rage)));
        const x = Math.round(this.x), y = Math.round(this.y), wob = Math.sin(G.t * 30) > 0 ? 1 : 0;
        if (FA.items) { itemOn(ctx, 'dirt', x, y + 5 - wob); fxLoop(ctx, 'flame', { dark: hot[2], mid: hot[0], light: hot[1] }, x, y - 4 - wob, { s: 0.22 }); } else {
        ctx.fillStyle = '#2a2438'; ctx.beginPath(); ctx.ellipse(x, y, 11, 5, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#5a5066'; ctx.beginPath(); ctx.ellipse(x, y - 1 - wob, 9, 4, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#8c7f78'; ctx.fillRect(x - 4, y - 4 - wob, 3, 1); ctx.fillRect(x + 2, y - 3 - wob, 2, 1);
        ctx.fillStyle = hot[0]; ctx.fillRect(x - 1, y - 3 - wob, 1, 1); ctx.fillRect(x + 4, y - 2, 1, 1); } // ghost-fire leaking out
      }
      for (const f of this.fires || []) { // ghost-fire left by a frenzied charge
        const a = Math.min(1, (f.life - f.t) / 0.5), x = Math.round(f.x), y = Math.round(f.y), fl = Math.floor(G.t * 12 + x) % 3;
        if (fxLoop(ctx, 'flame', { dark: hot[2], mid: hot[0], light: hot[1] }, x, y + 3, { s: 0.36, a, ph: x % 12, flip: x % 2 > 0 })) continue;
        ctx.globalAlpha = 0.3 * a; ctx.fillStyle = hot[2]; ctx.beginPath(); ctx.ellipse(x, y, 8, 4, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = a; ctx.fillStyle = hot[0]; ctx.fillRect(x - 2, y - 3 - fl, 2, 3 + fl); ctx.fillRect(x + 1, y - 2, 2, 2);
        ctx.fillStyle = hot[1]; ctx.fillRect(x - 1, y - 2 - fl, 1, 1);
        ctx.globalAlpha = 1;
      }
    }
    if (this.kind === 'golem') {
      for (const r of this.rocks) if (!r.done && r.t > 0) warnEllipse(ctx, r.x, r.y, 15, 9, Math.min(1, r.t / r.fall));
      for (const q of this.quakes) if (q.delay <= 0) { // a ring of cracking stone rolling outward
        drawShockwave(ctx, q, 190, SHOCK.quake);
      }
      if (this.state === 'raise') warnEllipse(ctx, this.x, this.y, 60, 38, Math.min(1, this.t / 0.8));
    }
    if (this.kind === 'archer' && this.state === 'aim') { // aim line
      const a = this.aimA, locked = this.t >= 0.45;
      if (warnTrail(ctx, [[this.x, this.y - 8], [this.x + Math.cos(a) * 220, this.y - 8 + Math.sin(a) * 220]], locked ? 1 : 0.2)) return;
      ctx.strokeStyle = locked ? '#ff4d6d' : '#ffb347'; ctx.globalAlpha = locked ? 0.7 : 0.35; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(this.x, this.y - 8); ctx.lineTo(this.x + Math.cos(a) * 220, this.y - 8 + Math.sin(a) * 220); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }

  sprite() {
    const af = artFrame(this); if (af) return af; // (painted: art.js)
    const hs = HOOKS[this.kind]?.sprite; if (hs) return hs(this);
    if (this.kind === 'bat') return Math.floor(G.t * 10 + this.seed) % 2 ? 'batB' : 'bat';
    if (this.kind === 'mimic') return this.state === 'wake' ? (Math.floor(this.t * 12) % 2 ? 'mimicOpen' : 'mimic') : this.state === 'hop' || this.state === 'chomp' || (this.state === 'wind' && this.t > 0.15) ? 'mimicOpen' : 'mimic';
    if (this.kind === 'hound') return (this.moving && Math.floor(G.t * 12) % 2 ? 'houndB' : 'hound') + (this.phase === 2 ? 'R' : '');
    if (this.kind === 'golem') return this.phase === 3 ? 'golemR' : 'golem';
    if (this.kind === 'gargoyle') return this.state === 'perch' || this.state === 'dazed' ? 'gargoyleS' : 'gargoyle';
    if (this.kind === 'warden') return 'warden' + (this.state === 'chase' ? 'AB'[Math.floor(G.t * 3) % 2] : '') + (this.phase === 2 ? 'R' : '');
    return this.kind;
  }

  draw(ctx) {
    if (HOOKS[this.kind]?.hidden?.(this) || (this.ult && this.alpha < 0.05)) return;
    if (this.kind === 'crack') return; // drawn as part of the wall (room.js)
    if (G.grassHide?.(ctx, this)) return; // in the Gloamwood's tall grass (gloam_rooms.js)
    if (this.kind === 'shadow') { G.drawShadowEnemy?.(ctx, this); return; } // a knight's shadow (corruption.js)
    if (this.kind === 'imp') for (const b of this.bombs) { // fire bombs flying in an arc
      const k = Math.min(1, b.t / b.fall), bx = Math.round(b.x0 + (b.x - b.x0) * k), by = Math.round(b.y0 + (b.y - b.y0) * k - Math.sin(k * Math.PI) * 46 - 8);
      if (fxLoop(ctx, 'firebolt', '#ff7a2a', bx, by, { s: 0.6, rot: Math.atan2(b.y - b.y0 - Math.cos(k * Math.PI) * 144, b.x - b.x0), fps: 18 })) continue;
      ctx.fillStyle = OUT; ctx.fillRect(bx - 3, by - 3, 6, 6); ctx.fillStyle = '#a3301d'; ctx.fillRect(bx - 2, by - 2, 4, 4); ctx.fillStyle = '#ffd34a'; ctx.fillRect(bx - 1, by - 4 - (Math.floor(G.t * 12) % 2), 2, 2);
    }
    if (this.kind === 'lurker' && ['under', 'surface', 'dive', 'sink'].includes(this.state) && !(this.state === 'dive' && this.t < 0.25) && !(this.state === 'sink' && this.t < 0.2)) return; // under the floor
    const telegraph = ['wind', 'charge', 'aim', 'dive', 'cast', 'crouch', 'volley', 'summon', 'bitewind', 'aimcharge', 'howl', 'raise', 'rockfall', 'eyecharge', 'orbs', 'thrustwind', 'spinwind', 'tidewind', 'breathwind', 'surface', 'swing', 'rushwind', 'scream'].includes(this.state);
    const base = this.sprite();
    let img = S[base];
    if (this.flash > 0) img = S[base + 'W'];
    else if (telegraph && Math.floor(this.t * 14) % 2 === 0) img = S[base + 'T'];
    const jit = telegraph && !this.boss ? Math.round(rand(-1, 1)) : this.prop && this.wobble > 0 ? Math.round(Math.sin(this.wobble * 60)) : 0;
    let sy = 1, sx = 1;
    if (this.kind === 'brute' && this.state === 'wind') { sy = 1 + Math.min(1, this.t / 0.85) * 0.15; sx = 1 / sy; }
    if (this.kind === 'brute' && this.state === 'recover' && this.t < 0.15) { sy = 0.8; sx = 1.2; }
    if (this.kind === 'slime' || this.kind === 'slimelet') {
      if (this.state === 'idle' && this.land > 0) { sy = 0.7; sx = 1.3; }
      else if (this.state === 'idle') { const k = Math.sin(G.t * 6 + this.seed) * 0.06; sy = 1 + k; sx = 1 - k; }
      else { sy = 1.15; sx = 0.88; }
    }
    if (this.kind === 'warden' && this.state === 'crouch') { sy = 0.86; sx = 1.12; }
    if (this.kind === 'hound' && (this.state === 'crouch' || this.state === 'bitewind' || this.state === 'aimcharge')) { sy = 0.85; sx = 1.1; }
    if (this.kind === 'hound' && this.state === 'howl') { sy = 1.08; sx = 0.95; }
    if (this.kind === 'hound' && this.state === 'land' && this.t < 0.12) { sy = 0.8; sx = 1.2; }
    if (this.kind === 'golem' && (this.state === 'raise' || this.state === 'rockfall')) { const k = Math.min(1, this.t / 0.6); sy = 1 + k * 0.08; sx = 1 - k * 0.04; }
    if (this.kind === 'golem' && this.state === 'recover' && this.t < 0.12) { sy = 0.9; sx = 1.08; }
    if (this.kind === 'pylon') sy = 1 + Math.sin(G.t * 4 + this.seed) * 0.04;
    if (this.kind === 'warden' && this.state === 'land' && this.t < 0.15) { sy = 0.8; sx = 1.2; }
    if (img.px) sx = sy = 1; // (painted ones act it out themselves; squashing them would bend their pixels)
    { const hsc = HOOKS[this.kind]?.scale?.(this); if (hsc) { const even = q => !img.px || q < 0.5 ? q : Math.abs(q - 1) <= 0.25 ? 1 : crisp(q); sx *= even(hsc[0]); sy *= even(hsc[1]); } }
    if (this.flash > 0 && !this.boss && !this.prop && !img.px) { sx *= 1.25; sy *= 0.78; } // squash when struck
    if (this.prop && this.wobble > 0 && !img.px) sx = 1 + Math.sin(this.wobble * 60) * 0.12;
    const K = crisp((img.px ? 1 : this.k || 1) + (this.elite ? 0.5 : 0)), foot = img.foot || 0; sx *= K; sy *= K; // its size (painted ones are drawn at full size already)
    if (img.px) noteDrawn(this, base, K);

    if (this.kind === 'warden' && !img.px && this.wardenPose(img).rise >= 1) this.drawSword(ctx, false);
    if (this.elite) { // elite glow: a pulsing golden outline
      const gi = goldSil(S[base + 'W'] || img), a = 0.55 + 0.35 * Math.sin(G.t * 6);
      ctx.save(); ctx.globalAlpha = a; ctx.filter = 'none';
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        ctx.save(); ctx.translate(Math.round(this.x + ox), Math.round(this.y - this.z + oy)); if (this.face < 0) ctx.scale(-1, 1); ctx.scale(sx, sy);
        ctx.drawImage(gi, -Math.floor(gi.width / 2), foot - gi.height); ctx.restore();
      }
      ctx.restore();
      if (Math.random() < 0.15) G.particles.push({ x: this.x + rand(-this.r, this.r), y: this.y, z: rand(0, this.h), vx: 0, vy: 0, vz: 20, grav: 0, life: 0.5, max: 0.5, color: '#ffd34a', size: 1 });
    }
    if (this.moon) { // moon-touched: a pulsing violet outline and rising motes (devour it when it dies)
      const vi = violetSil(S[base + 'W'] || img), a = 0.5 + 0.35 * Math.sin(G.t * 5 + this.seed);
      ctx.save(); ctx.globalAlpha = a;
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        ctx.save(); ctx.translate(Math.round(this.x + ox), Math.round(this.y - this.z + oy)); if (this.face < 0) ctx.scale(-1, 1); ctx.scale(sx, sy);
        ctx.drawImage(vi, -Math.floor(vi.width / 2), foot - vi.height); ctx.restore();
      }
      ctx.restore();
      if (Math.random() < 0.2) G.particles.push({ x: this.x + rand(-this.r, this.r), y: this.y, z: rand(0, this.h), vx: 0, vy: 0, vz: 16, grav: -4, life: 0.7, max: 0.7, color: Math.random() < 0.6 ? '#b05fff' : '#e0b8ff', size: 1 });
    }
    if (this.ghosts) { // the Hound's ghost-fire afterimages while charging
      const gi = img.px ? S[base] : S[this.phase === 2 ? 'houndT' : 'houndW'];
      for (const g of this.ghosts) { g.life -= 1 / 60; ctx.save(); ctx.globalAlpha = Math.max(0, g.life / 0.2) * 0.35; ctx.translate(Math.round(g.x), Math.round(g.y)); if (g.face < 0) ctx.scale(-1, 1); ctx.drawImage(gi, -Math.floor(gi.width / 2), foot - gi.height); ctx.restore(); }
      this.ghosts = this.ghosts.filter(g => g.life > 0);
    }
    const wd = this.kind === 'warden' ? this.wardenPose(img) : null;
    if (wd) { // he is big enough to hide a knight: see through him while yours is behind him
      const me = G.me || G.player, hid = !me.dead && Math.abs(me.x - this.x) < 30 && me.y < this.y && me.y > this.y - this.z - 60;
      this.see = (this.see ?? 1) + ((hid ? 0.5 : 1) - (this.see ?? 1)) * 0.15;
    }
    ctx.save();
    ctx.globalAlpha = this.alpha * (wd ? this.see : 1);
    ctx.translate(Math.round(this.x + jit), Math.round(this.y - this.z));
    if (wd) {
      if (wd.rise < 1) { ctx.beginPath(); ctx.rect(-90, -120, 180, 120); ctx.clip(); }
      ctx.translate(0, Math.round((1 - wd.rise) * (img.tall || img.height) + (img.px ? 0 : wd.bob)));
      if (wd.lean && !img.px) ctx.rotate(wd.lean * this.face);
    }
    if (this.prop && !/dummy|target/.test(this.kind) ? (Math.round(this.x) * 7 + Math.round(this.y) * 13) & 4 : this.face < 0) ctx.scale(-1, 1); // (crates and urns: half of them the other way round)
    { const rot = HOOKS[this.kind]?.rot?.(this); if (rot) { const c = (img.tall || img.height) * K / 2; ctx.translate(0, -c); ctx.rotate(rot); ctx.translate(0, c); } } // (rolling)
    ctx.scale(sx, sy);
    ctx.drawImage(img, -Math.floor(img.width / 2), foot - img.height);
    ctx.restore();
    if (wd) this.drawWardenFx(ctx, wd);
    HOOKS[this.kind]?.over?.(ctx, this);
    if (this.crys > 0) G.drawCrys?.(ctx, this);
    if (this.kind === 'warden' && !img.px && this.wardenPose(img).rise >= 1) this.drawSword(ctx, true);
    if (this.kind === 'golem') this.drawGolemFx(ctx, img);
    if (this.kind === 'revenant' && this.slashT > 0) { // crackling slash arc
      const a = Math.atan2(this.dir.y, this.dir.x);
      if (!fxSwipe(ctx, this.x, this.y - 9, a, 1.2, 34, 0.67, 1 - this.slashT / 0.15, 8, '#f2d43a', this.face)) {
      ctx.strokeStyle = '#fffbc2'; ctx.globalAlpha = Math.max(0, this.slashT / 0.15); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(this.x, this.y - 9, 30, 20, 0, a - 1.2, a + 1.2); ctx.stroke(); ctx.globalAlpha = 1; }
    }
    if (this.kind === 'skeleton' && this.state === 'slash') { // slash arc
      const a = Math.atan2(this.dir.y, this.dir.x);
      if (!fxSwipe(ctx, this.x, this.y - 8, a, 1.1, 27, 0.67, this.t / 0.15, 6, { dark: '#5a5870', mid: '#b8b4c8', light: '#ffffff' }, this.face)) {
      ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = Math.max(0, 1 - this.t / 0.15); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(this.x, this.y - 8, 24, 16, 0, a - 1.1, a + 1.1); ctx.stroke(); ctx.globalAlpha = 1; }
    }
    if (this.prop) return;

    const top = Math.round(this.y - this.z - (img.tall || img.height) * K - 4);
    if (this.stun > 0.25) {
      for (let i = 0; i < 2; i++) {
        const a = G.t * 8 + i * Math.PI;
        { const X = Math.round(this.x + Math.cos(a) * 7), Y = Math.round(top - 2 + Math.sin(a) * 2.5); ctx.fillStyle = '#8a4a1a'; ctx.fillRect(X - 1, Y - 1, 3, 3); ctx.fillStyle = '#ffd34a'; ctx.fillRect(X - 1, Y, 3, 1); ctx.fillRect(X, Y - 1, 1, 3); }
        ctx.fillStyle = '#fff6c0';
        ctx.fillRect(Math.round(this.x + Math.cos(a) * 6), Math.round(top - 2 + Math.sin(a) * 2), 1, 1);
      }
    }
    if (this.elite) { ctx.fillStyle = OUT; ctx.fillRect(Math.round(this.x) - 4, top - 7, 9, 5); ctx.fillStyle = '#ffd34a'; ctx.fillRect(Math.round(this.x) - 3, top - 5, 7, 2); ctx.fillRect(Math.round(this.x) - 3, top - 6, 1, 1); ctx.fillRect(Math.round(this.x), top - 6, 1, 1); ctx.fillRect(Math.round(this.x) + 3, top - 6, 1, 1); } // crown
    if (this.hp < this.maxHp && !this.boss) {
      const w = img.px ? Math.round(clamp(img.tall * 0.45, 12, 24) * K) : Math.round(12 * K * (HEAVY.has(this.kind) ? 1.3 : 1)), x0 = Math.round(this.x - w / 2);
      ctx.fillStyle = OUT; ctx.fillRect(x0 - 1, top - 1, w + 2, 4);
      ctx.fillStyle = '#3a1520'; ctx.fillRect(x0, top, w, 2);
      ctx.fillStyle = '#ff4d5e'; ctx.fillRect(x0, top, Math.ceil(w * this.hp / this.maxHp), 2);
    }
  }

  drawGolemFx(ctx, img) {
    const e = this.eyePos(), hot = this.phase === 3 ? '#ff9ae0' : '#9fe8ff';
    if (this.state === 'eyecharge') { // thin aiming line, flickering faster as it locks
      const end = this.traceBeam(e, this.beamA), on = this.t > 0.6 ? Math.floor(this.t * 20) % 2 : 1;
      if (on && FA.on) { ctx.globalAlpha = 0.8; pixLine(ctx, e.x, e.y, end.x, end.y, this.t > 0.6 ? '#ff6a4a' : hot); ctx.globalAlpha = 1; fxLoop(ctx, 'sigil', this.t > 0.6 ? '#ff5a3a' : hot, end.x, end.y, { s: 0.35, sy: 0.6 }); }
      else if (on) { ctx.globalAlpha = 0.6; ctx.strokeStyle = this.t > 0.6 ? '#ff6a4a' : hot; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(end.x, end.y); ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(G.t * 30); ctx.fillRect(e.x - 2, e.y - 1, 4, 3); ctx.globalAlpha = 1;
    }
    if (this.state === 'beam' && this.beamEnd) { // the beam: glow, colored body, white-hot core
      const b = this.beamEnd, w = 3 + Math.sin(G.t * 40);
      if (fxBeam(ctx, e.x, e.y, b.x, b.y, w + 1, hot)) { fxAt(ctx, 'hit', hot, 1 + Math.floor(G.t * 24) % 3, b.x, b.y, { s: 0.8 }); fxAt(ctx, 'hit', hot, 2, e.x, e.y, { s: 0.45 }); fxLoop(ctx, 'sparks', hot, b.x, b.y, { s: 0.6, fps: 24 }); } else {
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.35; ctx.strokeStyle = hot; ctx.lineWidth = w + 6; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.globalAlpha = 1; ctx.strokeStyle = hot; ctx.lineWidth = w + 1; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, w - 2); ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(b.x, b.y, 4 + Math.random() * 2, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.5; ctx.fillStyle = hot; ctx.beginPath(); ctx.ellipse(b.x, b.y + 2, 9, 5, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    }
    if (this.shield) { // shimmering crystal shell
      const cx = this.x, cy = this.y - (img.tall || img.height) / 2, SX = img.px ? 52 : 30, SY = img.px ? 48 : 26;
      if (!fxLoop(ctx, 'hex', '#7fd8ff', cx, cy, { s: SX / 42, sy: SY / SX, a: 0.7 })) {
      ctx.globalAlpha = 0.18 + 0.06 * Math.sin(G.t * 5); ctx.fillStyle = '#9fe8ff'; ctx.beginPath(); ctx.ellipse(cx, cy, SX, SY, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.8; ctx.strokeStyle = '#c4f5ff'; ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + G.t * 0.6; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * SX, cy + Math.sin(a) * SY); ctx.lineTo(cx + Math.cos(a + TAU / 6) * SX, cy + Math.sin(a + TAU / 6) * SY); ctx.stroke(); }
      ctx.globalAlpha = 1; }
    }
    for (const r of this.rocks) { // falling boulders
      if (r.t <= 0) continue;
      const h = r.done ? 0 : Math.max(0, (r.fall - r.t) * 260), x = Math.round(r.x), y = Math.round(r.y - h - 5);
      if (FA.items) { r.done ? fxOnce(ctx, 'debris', '#7a7490', (r.t - r.fall) / 0.25, r.x, r.y - 4, { s: 0.8 }) : itemAt(ctx, 'boulder2', x, y - 2, { rot: r.t * 7 }); continue; }
      if (r.done) { ctx.globalAlpha = Math.max(0, 1 - (r.t - r.fall) / 0.25); }
      ctx.fillStyle = OUT; ctx.fillRect(x - 5, y - 4, 11, 9); ctx.fillRect(x - 4, y - 5, 9, 11);
      ctx.fillStyle = '#5a5470'; ctx.fillRect(x - 4, y - 3, 9, 7); ctx.fillRect(x - 3, y - 4, 7, 9);
      ctx.fillStyle = '#8a84a0'; ctx.fillRect(x - 3, y - 3, 4, 2); ctx.fillStyle = '#3a3450'; ctx.fillRect(x, y + 2, 4, 2);
      ctx.globalAlpha = 1;
    }
  }

  // How the Warden's body moves: rising out of the water at the start, a heavy walking bob, leaning back into
  // wind-ups and forward into swings. lean: radians (+ = toward where it faces).
  wardenPose(img) {
    const s = this.state, t = this.t, rise = s === 'intro' ? Math.min(1, t / 1.3) : 1;
    let lean = 0, bob = 0;
    if (s === 'chase') bob = Math.abs(Math.sin(G.t * Math.PI * 7 / 3)) * -1.5; // (in step with his walk: two steps every 6 frames)
    else if (s === 'wind' || s === 'thrustwind') lean = -0.12 * Math.min(1, t / 0.3);
    else if (s === 'cleave' || s === 'thrust') lean = 0.14;
    else if (s === 'tidewind') lean = -0.06;
    else if (s === 'tideslam') lean = 0.18 * Math.max(0, 1 - t / 0.5);
    else if (s === 'spinwind') lean = 0.08;
    else if (s === 'rest' || s === 'land') bob = Math.sin(t * 6) * 0.8; // heaving breaths
    return { rise, lean, bob, img };
  }
  drawWardenFx(ctx, wd) {
    const s = this.state, t = this.t, f = this.face, eyeX = this.x + f * 3, eyeY = this.y - this.z - 49;
    if (s === 'intro' && wd.rise < 1) { // water pouring off it as it rises
      for (let i = 0; i < 2; i++) G.particles.push({ x: this.x + rand(-14, 14), y: this.y + rand(-2, 2), z: 2, vx: rand(-40, 40), vy: rand(-10, 10), vz: rand(30, 80), grav: 260, life: 0.4, max: 0.4, color: Math.random() < 0.5 ? '#7fe8ff' : '#3f6f8a', size: 1 });
      if (!fxLoop(ctx, 'ripple', '#5fb0d8', this.x, this.y, { s: 1.1, sy: 0.45 })) { ctx.globalAlpha = 0.5; ctx.strokeStyle = '#9fe0ff'; ctx.beginPath(); ctx.ellipse(this.x, this.y, 18 + Math.sin(t * 9) * 3, 7, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
    }
    const WP = this.phase === 2 ? { dark: '#6a1020', mid: '#ff5a5a', light: '#ffe0d8' } : { dark: '#1d4a66', mid: '#7fc8e8', light: '#f0fcff' };
    if (s === 'cleave' && fxSwipe(ctx, this.x, this.y - 12, this.swingA, 1.3, 66, 0.6, t / 0.24, 18, WP, f)) { /* painted */ }
    else if (s === 'cleave' && t < 0.2) { // the swing's trail
      const k = t / 0.2, a = this.swingA;
      ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(this.x, this.y - 12, 56, 34, 0, a - 1.3, a - 1.3 + 2.6 * Math.min(1, k * 2.5)); ctx.stroke();
      ctx.strokeStyle = '#9fe0ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(this.x, this.y - 12, 48, 29, 0, a - 1.2, a - 1.2 + 2.4 * Math.min(1, k * 2.5)); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (s === 'spin' && FA.on) { const h = this.swingA + f * t / 0.42 * TAU * 1.4; ctx.save(); ctx.translate(this.x, this.y - 10); ctx.scale(1, 0.62); fxSlash(ctx, 0, 0, 66, h - f * 5, h, 16, WP, Math.min(1, 2 * (1 - t / 0.42)), 0.6); ctx.restore(); }
    else if (s === 'spin') { // a full circle of steel
      ctx.globalAlpha = 0.7 * (1 - t / 0.42); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(this.x, this.y - 10, 58, 36, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#9fe0ff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(this.x, this.y - 10, 50, 31, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (s === 'thrust') for (let i = 0; i < 3; i++) { // speed lines
      const o = (i - 1) * 7; ctx.globalAlpha = 0.6; ctx.fillStyle = '#e8fbff';
      ctx.fillRect(Math.round(this.x - this.dir.x * (20 + i * 6) - this.dir.y * o), Math.round(this.y - 12 - this.dir.y * 12 + this.dir.x * o * 0.6), 6, 1); ctx.globalAlpha = 1;
    }
    if (s === 'tidewind' || s === 'summon' || s === 'volley') { // power gathering: glowing eyes and a swirl
      const k = Math.min(1, t / 0.8), col = s === 'summon' ? '#7dff9a' : '#7fe8ff';
      if (fxLoop(ctx, 'sigil', col, this.x, this.y, { s: 0.9 * k, sy: 0.5, a: 0.8 })) { fxLoop(ctx, 'motes', col, this.x, this.y - 18, { s: 1.2, a: k }); fxLoop(ctx, 'runes', col, this.x, this.y - 30, { s: 1, a: k * 0.8 }); } else {
      ctx.globalAlpha = 0.5 * k; ctx.strokeStyle = col; ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) { const r = 22 - i * 5 + Math.sin(t * 8 + i) * 2, st = t * (4 + i) * f; ctx.beginPath(); ctx.ellipse(this.x, this.y - 18, r, r * 0.45, 0, st, st + 2.5); ctx.stroke(); }
      ctx.globalAlpha = 1; }
    }
    if (this.phase === 2 || s === 'tidewind' || s === 'spinwind' || s === 'thrustwind' || s === 'wind') { // eye glow
      const col = this.phase === 2 ? '#ff4d5e' : '#7fe8ff';
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(G.t * 10); ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(eyeX, eyeY, 7, 3, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    }
  }
  // The Warden's greatsword. Held point-down at rest, raised behind in the wind-up, swept through in the cleave.
  drawSword(ctx, front) {
    const f = this.face, pull = this.state === 'thrustwind' ? -8 * Math.min(1, this.t / 0.3) : this.state === 'thrust' ? 8 : 0;
    const hx = this.x + f * 19 + (pull ? this.dir.x * pull : 0), hy = this.y - this.z - 21 + (pull ? this.dir.y * pull * 0.6 : 0) + (this.state === 'tidewind' || this.state === 'summon' ? -3 : 0);
    let a = Math.PI / 2 - f * 0.35;                                   // resting: point down and forward
    if (this.state === 'wind') { const k = Math.min(1, this.t / 0.3); a = this.swingA - f * (1.2 + 1.4 * k); }
    else if (this.state === 'cleave') { const k = Math.min(1, this.t / 0.1); a = this.swingA - f * 2.6 + f * 4 * k; }
    else if (this.state === 'crouch' || this.state === 'leap') a = -Math.PI / 2 + f * 0.4;
    else if (this.state === 'thrustwind') a = this.swingA;                                   // pulled back, point at you
    else if (this.state === 'thrust') a = this.swingA;
    else if (this.state === 'spinwind') a = this.swingA + Math.PI + f * 0.5;                  // low behind
    else if (this.state === 'spin') a = this.swingA + Math.PI + f * (0.5 + this.t / 0.42 * TAU);
    else if (this.state === 'tidewind' || this.state === 'summon') a = -Math.PI / 2 + Math.sin(this.t * 20) * 0.05; // straight up
    else if (this.state === 'tideslam') a = this.swingA + f * 0.15;                           // driven into the floor
    const behind = Math.sin(a) < -0.2;
    if (behind === front) return;
    ctx.save(); ctx.translate(Math.round(hx), Math.round(hy)); ctx.rotate(a);
    ctx.fillStyle = OUT; ctx.fillRect(-3, -3, 46, 7); ctx.fillRect(6, -6, 5, 13);
    ctx.fillStyle = '#5a3a22'; ctx.fillRect(-2, -1, 9, 3);            // grip
    ctx.fillStyle = '#6b7288'; ctx.fillRect(7, -5, 3, 11);            // crossguard
    ctx.fillStyle = '#9aa2b8'; ctx.fillRect(10, -2, 31, 5);           // blade
    ctx.fillStyle = '#d6dbe6'; ctx.fillRect(10, -2, 31, 1);
    ctx.fillStyle = '#8a4a2a'; ctx.fillRect(16, 1, 4, 2); ctx.fillRect(27, 0, 3, 2); ctx.fillRect(34, 1, 3, 2); // rust
    ctx.fillStyle = '#9aa2b8'; ctx.fillRect(41, -1, 2, 3);
    if (this.phase === 2) { ctx.fillStyle = '#7fe8ff'; ctx.globalAlpha = 0.5 + 0.3 * Math.sin(G.t * 10); ctx.fillRect(11, -1, 29, 1); ctx.globalAlpha = 1; }
    ctx.restore();
  }
}

// Distance from a point to a line segment.
function segDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1, t = clamp(((px - ax) * vx + (py - ay) * vy) / l2, 0, 1);
  return Math.hypot(px - ax - vx * t, py - ay - vy * t);
}
// A danger lane (a rectangle from x,y along angle a) and a danger cone, filling in as k goes 0 -> 1.
function warnLane(ctx, x, y, a, len, w, k) {
  if (warnRect(ctx, x, y, a, len, w, k)) return;
  k = clamp(k, 0, 1);
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  ctx.globalAlpha = 0.14 + k * 0.26; ctx.fillStyle = '#ff3a2a'; ctx.fillRect(0, -w / 2, len * k, w);
  ctx.globalAlpha = 0.8; ctx.fillStyle = k > 0.82 ? '#ff2a1a' : '#ff6a4a'; ctx.fillRect(0, -w / 2, len, 1); ctx.fillRect(0, w / 2 - 1, len, 1); ctx.fillRect(len - 1, -w / 2, 1, w);
  ctx.restore(); ctx.globalAlpha = 1;
}
function warnCone(ctx, x, y, a, half, R, k, sq = SQ) {
  if (warnWedge(ctx, x, y, a, half, R, k, sq)) return;
  k = clamp(k, 0, 1);
  ctx.globalAlpha = 0.14 + k * 0.28; ctx.fillStyle = '#ff3a2a';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.ellipse(x, y, R * k, R * 0.62 * k, 0, a - half, a + half); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 0.8; ctx.strokeStyle = k > 0.82 ? '#ff2a1a' : '#ff6a4a'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.ellipse(x, y, R, R * 0.62, 0, a - half, a + half); ctx.closePath(); ctx.stroke();
  ctx.globalAlpha = 1;
}
function warnEllipse(ctx, x, y, rx, ry, k, magic = false) {
  if (warnCircle(ctx, x, y, rx, ry, k, magic)) return;
  ctx.globalAlpha = 0.18 + k * 0.25;
  ctx.fillStyle = '#ff3a2a';
  ctx.beginPath(); ctx.ellipse(x, y, rx * k, ry * k, 0, 0, TAU); ctx.fill();
  ctx.globalAlpha = 0.8;
  ctx.strokeStyle = '#ff6a4a'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 1;
}

// ---------------- projectiles
function shoot(x, y, z, a, sp, r, dmg, color, kind) {
  const b = { x, y, z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r, dmg, owner: 'enemy', life: 3.5, color, kind };
  G.projectiles.push(b);
  return b;
}

const arrowKnight = b => (b.kid != null && G.knightByKid ? G.knightByKid(b.kid) || G.player : G.player);
export function updateProjectiles(dt) {
  for (const b of G.projectiles) {
    if (b.dead) continue;
    const p = b.owner === 'enemy' ? (party().filter(k => !k.dead).sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y))[0] || G.player) : G.player;
    if (b.homing && b.owner === 'enemy' && !p.dead) { // slowly turns toward you
      const sp = Math.hypot(b.vx, b.vy), a = Math.atan2(b.vy, b.vx), want = Math.atan2(p.y - b.y, p.x - b.x);
      const na = a + clamp(angDiff(a, want), -b.homing * dt, b.homing * dt);
      b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
    }
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (Math.random() < 0.6) G.particles.push({ x: b.x, y: b.y, z: b.z, vx: 0, vy: 0, vz: 0, grav: 0, life: 0.2, max: 0.2, color: b.color, size: 1, _s: 1 }); // (each browser makes its own trail)
    if (solidAt(b.x, b.y) || b.life <= 0) {
      b.dead = true; spark(b.x, b.y, b.z, b.color, 5, 60); if (b.owner === 'enemy') playFx('hit', b.x, b.y - b.z, b.color, { life: 0.25, s: 0.4 });
      if (b.look === 'heavenpiercer' && !b.ghost && G.arrowHit && (b.bursts || 0) < 4) { const hk = arrowKnight(b); G.ctxRun ? G.ctxRun(hk, () => G.arrowHit(b.look, b.x, b.y, b.dmg, !!b.power, null), { diff: true }) : G.arrowHit(b.look, b.x, b.y, b.dmg, !!b.power, null); } // (it bursts into light wherever it ends)
      continue;
    }
    const len = Math.hypot(b.vx, b.vy) || 1;
    if (b.ghost) continue; // another player's arrow: their own browser handles what it hits
    if (b.look) arrowTrail(b);

    if (b.owner === 'enemy') {
      hitAll(k => !b.dead && b.owner === 'enemy' && dist(b.x, b.y, k.x, k.y) < b.r + k.r, k => {
        const res = k.hurt(b.dmg, b.x - (b.vx / len) * 12, b.y - b.z - (b.vy / len) * 12);
        if (res === 'parry') {
          const sp = len * 1.9;
          b.owner = 'player'; b.homing = 0; b.kid = k.kid;
          b.vx = Math.cos(k.aim) * sp; b.vy = Math.sin(k.aim) * sp;
          b.dmg = Math.round(b.dmg * 2.4); b.color = CRYSTALS[G.crystal].light; b.life = 3;
        } else if (res !== 'miss') b.dead = true;
      });
    } else {
      b.hitSet = b.hitSet || new Set();
      for (const e of G.enemies) {
        if (e.dead || b.hitSet.has(e)) continue;
        if (hitGap(e, b.x, b.y, b.z) < b.r) {
          if (HOOKS[e.kind]?.reflect?.(e, b)) break; // (a mirror shield: the arrow glances off)
          b.hitSet.add(e);
          const hk = arrowKnight(b);
          if (b.weapon) {
            const hit = () => {
              hk.hitEnemy(e, arrowDmg(b), b.vx / len, b.vy / len, b.kb ?? 160, !!b.power, arrowStun(b));
              if (b.look && G.arrowHit && (b.bursts = (b.bursts || 0) + 1) <= 4) G.arrowHit(b.look, e.x, e.y, b.dmg, !!b.power, e); // the bow's own burst (at most 4 per arrow)
            };
            G.ctxRun ? G.ctxRun(hk, hit, { diff: true }) : hit();
          }

          else e.hurt(b.dmg, b.vx / len, b.vy / len, b.kb ?? 160, b.kind !== 'arrow' || b.power);
          G.impacts.push({ x: e.x, y: e.y - e.z - e.h / 2, ang: Math.atan2(b.vy, b.vx), t: 0, life: 0.1, big: !!b.power });
          hitstop(b.power ? 0.06 : 0.03); shake(b.power ? 1.5 : 0.4); sfx.weapon(b.weapon && b.look ? b.look : 'dagger', b.power ? 'hitBig' : 'hit');
          b.pierce = (b.pierce ?? 1) - 1;
          if (b.pierce <= 0) { b.dead = true; break; }
        }
      }
    }
  }
  G.projectiles = G.projectiles.filter(b => !b.dead);
}

export function drawProjectile(ctx, b) {
  const x = Math.round(b.x), y = Math.round(b.y - b.z);
  if (b.owner === 'enemy' && PROJ_DRAW[b.kind]) { PROJ_DRAW[b.kind](ctx, b, x, y); return; }
  if (b.kind === 'arrow' || b.kind === 'bonearrow') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(b.vy, b.vx));
    if (b.owner !== 'enemy' && b.look && drawArrow(ctx, b)) { ctx.restore(); return; } // (each bow's own arrow)
    const L = b.power ? 14 : 10, bone = b.kind === 'bonearrow' && b.owner === 'enemy';
    if (itemAt(ctx, bone ? 'bonearrow' : b.power ? 'magicarrow' : 'arrow', 0, 0, { turn: true })) { if (b.power) fxLoop(ctx, 'bolt2', b.color, 8, 0, { s: 0.7, fps: 20, a: 0.8 }); ctx.restore(); return; }
    ctx.fillStyle = OUT; ctx.fillRect(-L / 2 - 1, -1, L + 4, 3);
    ctx.fillStyle = bone ? '#e6dfc8' : b.power ? b.color : '#c9a26b'; ctx.fillRect(-L / 2, 0, L, 1);
    ctx.fillStyle = bone ? '#ff4d6d' : '#ffffff'; ctx.fillRect(L / 2, -1, 2, 3); ctx.fillRect(L / 2 + 2, 0, 1, 1);
    ctx.fillStyle = b.power ? '#ffffff' : bone ? '#aea48a' : CRYSTALS[G.crystal].mid;
    ctx.fillRect(-L / 2 - 1, -1, 2, 1); ctx.fillRect(-L / 2 - 1, 1, 2, 1);
    ctx.restore();
    return;
  }
  if (b.kind === 'bone' && b.owner === 'enemy' && itemAt(ctx, 'bone1', x, y, { rot: G.t * 14 + b.x * 0.1 })) return;
  if (fxLoop(ctx, 'orb', b.color, x, y, { s: Math.max(0.38, b.r / 7), rot: Math.atan2(b.vy, b.vx), fps: 18, ph: b.r })) return;
  if (b.kind === 'moonorb' && b.owner === 'enemy') { // pulsing moon orb
    const r = 3 + Math.round(Math.sin(G.t * 12 + b.x) * 0.6);
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(x, y, r + 1, 0, TAU); ctx.fill();
    ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1, y - 1, 2, 2);
    return;
  }
  if (b.kind === 'bone' && b.owner === 'enemy') { // spinning bone shard
    ctx.save(); ctx.translate(x, y); ctx.rotate(G.t * 14 + b.x * 0.1);
    ctx.fillStyle = OUT; ctx.fillRect(-4, -2, 9, 4);
    ctx.fillStyle = '#e6dfc8'; ctx.fillRect(-3, -1, 7, 2); ctx.fillStyle = '#aea48a'; ctx.fillRect(-3, 0, 7, 1);
    ctx.restore(); return;
  }
  ctx.fillStyle = OUT; ctx.fillRect(x - 2, y - 1, 5, 3); ctx.fillRect(x - 1, y - 2, 3, 5);
  ctx.fillStyle = b.color; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillRect(x - 2, y, 5, 1); ctx.fillRect(x, y - 2, 1, 5);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, 1, 1);
}

// ---------------- material drops (and heal orbs from urns)
export function spawnDrop(type, x, y) {
  const a = rand(0, TAU), sp = rand(25, 70);
  G.drops.push({ type, x, y, z: 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, vz: rand(60, 110), t: 0 });
}

export function updateDrops(dt) {
  for (const d of G.drops) {
    if (d.still) { updateStillDrop(d, dt); continue; }
    const p = party().filter(k => !k.dead).sort((a, c) => dist(a.x, a.y, d.x, d.y) - dist(c.x, c.y, d.x, d.y))[0] || G.player;
    d.t += dt;
    d.z += d.vz * dt; d.vz -= 260 * dt;
    if (d.z < 0) { d.z = 0; d.vz *= -0.4; d.vx *= 0.5; d.vy *= 0.5; }
    const pd = dist(d.x, d.y, p.x, p.y);
    if (!p.dead && d.t > 0.5 && pd < 110 && d.type !== SHARD) { // (Moonstone Shards wait on the floor: taking one is your choice)
      const pull = 80 + 260 * (1 - pd / 120);
      d.vx += ((p.x - d.x) / (pd || 1)) * pull * dt * 6;
      d.vy += ((p.y - d.y) / (pd || 1)) * pull * dt * 6;
      d.vx *= Math.exp(-4 * dt); d.vy *= Math.exp(-4 * dt);
    } else { d.vx *= Math.exp(-3 * dt); d.vy *= Math.exp(-3 * dt); }
    // left behind (you walked out of the room, or far away): it flies straight to you, through anything
    if (!d.home && d.type !== SHARD && !p.dead && d.t > 0.6 && (pd > 170 || zoneAt(p.x, p.y) !== zoneAt(d.x, d.y))) d.home = G.t;
    if (d.home) {
      const sp = Math.min(700, 220 + (G.t - d.home) * 900), k = Math.min(1, sp * dt / (pd || 1));
      d.x += (p.x - d.x) * k; d.y += (p.y - d.y) * k; d.z = Math.max(d.z, 6); d.vx = d.vy = 0;
    } else {
      // pillars, tombs and other obstacles never catch a drop (it hops over them); only real walls and locked doors do
      const ox = d.x, oy = d.y;
      d.x += d.vx * dt; if (solidAt(d.x, d.y, true)) { d.x = ox; d.vx *= -0.4; }
      d.y += d.vy * dt; if (solidAt(d.x, d.y, true)) { d.y = oy; d.vy *= -0.4; }
      if (solidAt(d.x, d.y)) { const q = Math.hypot(p.x - d.x, p.y - d.y) || 1; d.vx += (p.x - d.x) / q * 200 * dt; d.vy += (p.y - d.y) / q * 200 * dt; d.z = Math.max(d.z, 4); } // resting on one: slide off toward you
    }
    if (!p.dead && d.t > 0.5 && pd < (d.type === SHARD ? 11 : 14)) { shareOut(d, p); (G.ctxRun ? G.ctxRun(p, () => pickUp(d, p), { diff: true }) : pickUp(d, p)); }
  }
  G.drops = G.drops.filter(d => !d.dead);
}
// Something a knight dropped: it doesn't fly to anyone. Walk over it to pick it up (the one who dropped it has to step
// away first).
function updateStillDrop(d, dt) {
  d.t += dt;
  d.z += d.vz * dt; d.vz -= 260 * dt;
  if (d.z < 0) { d.z = 0; d.vz *= -0.4; d.vx *= 0.5; d.vy *= 0.5; }
  d.vx *= Math.exp(-4 * dt); d.vy *= Math.exp(-4 * dt);
  const ox = d.x, oy = d.y;
  d.x += d.vx * dt; d.y += d.vy * dt;
  if (solidAt(d.x, d.y, true)) { d.x = ox; d.y = oy; d.vx = d.vy = 0; }
  for (const k of party()) {
    if (k.dead) continue;
    const kd = dist(d.x, d.y, k.x, k.y);
    if ((k.kid ?? 0) === d.lockKid) { if (kd > 26) d.lockKid = -1; continue; }
    if (d.type === SHARD && kd < 13 && G.shadowOut?.(k)) { if (!(d.warnT > G.t)) { d.warnT = G.t + 2; addText(k.x, k.y - 30, 'BEAT YOUR SHADOW FIRST', '#ff8ae0'); } continue; } // a shard would corrupt you more
    if (d.t > 0.4 && kd < 13) { (G.ctxRun ? G.ctxRun(k, () => pickUp(d, k), { diff: true }) : pickUp(d, k)); break; }
  }
}
// Found materials, monster parts, trophies and Moonstone Shards go to EVERY knight, fallen ones too, whoever touches them.
// (Not what a friend dropped on purpose: that's a gift. And only the one who touches a shard is corrupted by it.)
function shareOut(d, p) {
  if (!G.ctxRun || ['heal', 'gold', 'item'].includes(d.type)) return;
  for (const k of party()) if (k !== p) G.ctxRun(k, () => {
    G.materials[d.type] = (G.materials[d.type] || 0) + (d.n || 1);
    if (!k.dead) addText(k.x, k.y - 22, '+' + (d.n || 1) + (d.type === SHARD ? ' SHARD' : ''), d.type === SHARD ? '#7fe8ff' : matColor(d.type));
  }, { diff: true });
}
function pickUp(d, p) {
  {
      d.dead = true;
      if (d.type === 'heal') { p.heal(8); sfx.heal(); return; }
      if (d.type === 'gold') {
        G.goldFrac = (G.goldFrac || 0) + (1 + (blessStats().goldMul || 0)) * goldScale(); const n = Math.floor(G.goldFrac); G.goldFrac -= n;
        G.gold += n; if (G.run) G.run.gold = (G.run.gold || 0) + n; sfx.coin(); if (n) addText(p.x + rand(-4, 4), p.y - 22, '+' + n, '#ffd34a'); return;
      }
      if (d.type === 'item') {
        const it = addItem(d.item.type); Object.assign(it, d.item, { id: it.id });
        sfx.item(); addText(p.x, p.y - 26, 'GOT IT! (I)', '#ffe066', true);
        return;
      }
      const n = d.n || 1;
      G.materials[d.type] = (G.materials[d.type] || 0) + n;
      if (d.type === SHARD) { G.moonFed = (G.moonFed || 0) + n; G.onShard?.(p, n); return; } // (pickups run on the host: a shard found feeds the HOST's Moonstone once, however many knights get one; guests also count their own, net.js 'grant') // corrupts you (corruption.js)
      sfx.pickup();
      addText(p.x, p.y - 22, '+' + n + (d.n ? ' ' + matName(d.type).toUpperCase() : ''), matColor(d.type));
  }
}

export function drawDrop(ctx, d) {
  const bob = d.z === 0 ? Math.round(Math.sin(G.t * 4 + d.x) * 1) : 0;
  if (d.type === 'heal') { // little green orb
    if (itemOn(ctx, 'healorb', d.x, d.y - d.z + bob)) return;
    const x = Math.round(d.x), y = Math.round(d.y - d.z - 4 + bob);
    ctx.fillStyle = OUT; ctx.fillRect(x - 3, y - 2, 7, 5); ctx.fillRect(x - 2, y - 3, 5, 7);
    ctx.fillStyle = '#3fbf5f'; ctx.fillRect(x - 2, y - 1, 5, 3); ctx.fillRect(x - 1, y - 2, 3, 5);
    ctx.fillStyle = '#c9ffd6'; ctx.fillRect(x - 1, y - 1, 1, 1);
    return;
  }
  if (d.type === 'gold' && itemOn(ctx, ['coin0', 'coin1', 'coin2', 'coin1'][Math.floor(G.t * 9 + d.x) % 4], d.x, d.y - d.z + bob)) { if (Math.floor(G.t * 4 + d.x) % 9 === 0) fxLoop(ctx, 'twinkle', '#ffe066', d.x + 2, d.y - d.z - 6, { s: 0.25 }); return; }
  if (d.type === 'gold') { // spinning coin
    const x = Math.round(d.x), y = Math.round(d.y - d.z - 3 + bob), w = [3, 2, 1, 2][Math.floor(G.t * 8 + d.x) % 4];
    ctx.fillStyle = OUT; ctx.fillRect(x - w - 1, y - 3, w * 2 + 3, 7); ctx.fillRect(x - w, y - 4, w * 2 + 1, 9);
    ctx.fillStyle = '#c98a1a'; ctx.fillRect(x - w, y - 3, w * 2 + 1, 7);
    ctx.fillStyle = '#ffd34a'; ctx.fillRect(x - w, y - 3, Math.max(1, w * 2), 6);
    ctx.fillStyle = '#fff3b0'; ctx.fillRect(x - w, y - 2, 1, 2);
    return;
  }
  if (d.type === 'item') { // a piece of gear someone dropped: its icon, glowing a little
    const img = G.itemIcon && G.itemIcon(d.item);
    if (!img) return;
    const s = crisp(14 / img.width) * img.width, x = Math.round(d.x - s / 2), y = Math.round(d.y - d.z - s + bob - 1);
    if (!fxLoop(ctx, 'sigil', '#ffd34a', d.x, d.y, { s: 0.36, sy: 0.45, a: 0.9 })) {     ctx.globalAlpha = 0.35 + 0.15 * Math.sin(G.t * 4); ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.ellipse(d.x, d.y, 8, 3, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    ctx.drawImage(img, x, y, s, s);
    return;
  }
  const img = S['drop_' + d.type];
  if (!img) return;
  if (d.n > 1) ctx.drawImage(img, Math.round(d.x - img.width / 2) + 3, Math.round(d.y - d.z - img.height + bob - 3)); // a little pile
  ctx.drawImage(img, Math.round(d.x - img.width / 2), Math.round(d.y - d.z - img.height + bob - 1));
  if (Math.floor(G.t * 3 + d.x) % 4 === 0) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(d.x - 1), Math.round(d.y - d.z - img.height + bob - 1), 1, 1);
  }
}

// (for monsters in other files: hollows.js)
export { HEAVY, ATTACKING, hitAll, party as partyOf, shoot, warnLane, warnEllipse, warnCone, drawShockwave, SHOCK, pickW };
