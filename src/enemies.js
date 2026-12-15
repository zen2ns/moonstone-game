// Enemies, breakable props, the miniboss, their projectiles, and the materials they drop.

import { G, clamp, dist, rand, randi, shake, hitstop, TAU, angDiff } from './state.js';
import { S, OUT, CRYSTALS } from './sprites.js';
import { spark, addText, ring, dust, pixelText, banner } from './fx.js';
import { sfx } from './sfx.js';
import { matColor, matKey, matName } from './materials.js';
import { addItem } from './weapons.js';
import { slide, steer, solidAt, free, clearLine } from './world.js';
import { blessStats } from './blessings.js';

// Base stats. Deeper floors scale hp / damage up (see room.js).
//   drops: [material, chance] rolled on death.  fly: floats over pillars and tombs.  prop: a breakable object, not a monster.
export const ENEMY_DEFS = {
  mite:     { hp: 24,  r: 6,  h: 9,  kbRes: 0,    blood: '#e08a3c', drops: [] },
  spitter:  { hp: 30,  r: 6,  h: 12, kbRes: 0.2,  blood: '#c07bff', drops: [], fly: true },
  brute:    { hp: 140, r: 11, h: 19, kbRes: 0.75, blood: '#ff7a2a', drops: [['stone', 0.6], ['metal', 0.4]] },
  // ---- Flooded Crypt
  skeleton: { hp: 42,  r: 6,  h: 16, kbRes: 0.1,  blood: '#e6dfc8', drops: [['metal', 0.35]] },
  archer:   { hp: 30,  r: 6,  h: 15, kbRes: 0.1,  blood: '#e6dfc8', drops: [['string', 0.35], ['wood', 0.2]] },
  slime:    { hp: 40,  r: 7,  h: 9,  kbRes: 0.3,  blood: '#5fd3a8', drops: [['ess_venom', 0.12]] },
  slimelet: { hp: 12,  r: 4,  h: 5,  kbRes: 0,    blood: '#5fd3a8', drops: [] },
  bat:      { hp: 14,  r: 5,  h: 7,  kbRes: 0,    blood: '#8a6ab8', drops: [['leather', 0.25]], fly: true },
  ghost:    { hp: 34,  r: 6,  h: 12, kbRes: 0.4,  blood: '#bfe6ff', drops: [['ess_moon', 0.15]], fly: true },
  // ---- bosses (title = the name on the health bar)
  warden:   { hp: 950, r: 14, h: 34, kbRes: 0.95, blood: '#e6dfc8', drops: [], boss: true, title: 'THE DROWNED WARDEN' },
  hound:    { hp: 820, r: 12, h: 18, kbRes: 0.95, blood: '#e6dfc8', drops: [], boss: true, title: 'THE CRYPT HOUND' },
  golem:    { hp: 1300, r: 18, h: 34, kbRes: 1, blood: '#8a84a0', drops: [], boss: true, title: 'THE MOON-EATER GOLEM' },
  pylon:    { hp: 60,  r: 6,  h: 14, kbRes: 1,    blood: '#9fe8ff', drops: [] },
  mimic:    { hp: 230, r: 8,  h: 12, kbRes: 0.6,  blood: '#b07a48', drops: [['wood', 0.5]] },
  // ---- props
  crack:    { hp: 1,   r: 10, h: 16, kbRes: 1,    blood: '#6b6480', drops: [], prop: true }, // the cracked wall hiding a secret room
  crate:    { hp: 8,   r: 7,  h: 13, kbRes: 1,    blood: '#b07a48', drops: [['wood', 0.35]], prop: true },
  urn:      { hp: 4,   r: 5,  h: 11, kbRes: 1,    blood: '#a39db8', drops: [['heal', 0.35], ['stone', 0.2]], prop: true },
};

const GOLD = new Map(); // gold-tinted silhouettes for elites
function goldSil(img) {
  if (!GOLD.has(img)) { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#ffd34a'; x.fillRect(0, 0, c.width, c.height); GOLD.set(img, c); }
  return GOLD.get(img);
}
// Every knight (multiplayer) or just you. Area attacks use hitAll so they hit everyone in range.
const party = () => (G.knights && G.knights.length ? G.knights : [G.player]);
function hitAll(test, fn) {
  for (const k of party()) if (!k.dead && test(k)) (G.ctxRun ? G.ctxRun(k, () => fn(k)) : fn(k));
}
let NID = 0;
export class Enemy {
  constructor(kind, x, y) {
    const d = ENEMY_DEFS[kind], hp = d.prop ? d.hp : Math.round(d.hp * G.hpMul);
    Object.assign(this, {
      nid: ++NID, kind, x, y, z: 0, ivx: 0, ivy: 0, r: d.r, h: d.h, kbRes: d.kbRes, prop: !!d.prop, boss: !!d.boss, fly: !!d.fly,
      hp, maxHp: hp,
      state: 'chase', t: 0, cd: rand(0.6, 1.4), flash: 0, stun: 0, face: 1, alpha: 1,
      dead: false, superArmor: !!d.boss, seed: rand(0, TAU), strafe: Math.random() < 0.5 ? -1 : 1,
      hitDone: false, dir: { x: 1, y: 0 }, slam: null,
    });
    if (kind === 'spitter') this.z = 8;
    if (kind === 'bat') { this.z = 14; this.state = 'flutter'; }
    if (kind === 'ghost') this.z = 4;
    if (kind === 'slime' || kind === 'slimelet') this.state = 'idle';
    if (kind === 'warden') { this.state = 'intro'; this.phase = 1; this.summons = 0; this.swingA = 0; }
    if (kind === 'hound') { this.state = 'intro'; this.phase = 1; this.summons = 0; }
    if (kind === 'golem') { this.state = 'intro'; this.phase = 1; this.shields = 0; this.shield = false; this.rocks = []; this.quakes = []; }
    if (kind === 'pylon') { this.state = 'idle'; this.cd = rand(1.2, 2.4); }
    if (kind === 'mimic') { this.state = 'wake'; this.cd = 1; }
  }

  setState(s) { this.state = s; this.t = 0; }
  // Elite: a tougher, faster, glowing version of a normal monster (statue duels, cursed vaults). Drops extra gold.
  makeElite() {
    this.elite = true;
    this.hp = this.maxHp = Math.round(this.maxHp * 3.2);
    this.kbRes = Math.max(this.kbRes, 0.5);
    return this;
  }

  hurt(dmg, dx, dy, kb, big, stun = 0) {
    if (this.dead) return;
    if (this.kind === 'ghost' && this.state === 'fade' && this.t > 0.25) return; // faded out: can't be hit
    if (this.kind === 'crack' && this.sturdy && this.sturdy()) { spark(this.x, this.y, 8, '#6b6480', 4, 60); return; } // can't break out mid-fight
    if (this.shield) { // the Golem's crystal shield: no damage until the pylons are broken
      this.flash = 0.06; spark(this.x, this.y, this.h / 2 + 6, '#9fe8ff', 4, 70);
      if ((this.shieldTxt || 0) < G.t) { this.shieldTxt = G.t + 0.6; addText(this.x, this.y - this.h - 14, 'SHIELDED', '#9fe8ff'); }
      return;
    }
    this.hp -= dmg;
    this.flash = big ? 0.14 : 0.1;
    if (this.prop) {
      this.wobble = 0.25;
      spark(this.x, this.y, this.h / 2, ENEMY_DEFS[this.kind].blood, 5, 70);
      if (this.hp <= 0) this.die();
      return;
    }
    let k = kb * (1 - this.kbRes);
    if (this.superArmor) k *= 0.3;
    this.ivx += dx * k; this.ivy += dy * k;
    if (this.boss) { /* the Warden shrugs off stuns; only a parry staggers him */ }
    else if (!this.superArmor) {
      this.stun = Math.max(this.stun, (big ? 0.45 : 0.28) + stun);
      if (['wind', 'charge', 'lunge', 'aim', 'dive', 'cast', 'slash'].includes(this.state)) this.setState(this.kind === 'bat' ? 'flutter' : 'chase');
    } else if (stun >= 0.9) {
      // a strong enough stun (charged hammer) breaks through super armor
      this.superArmor = false; this.stun = stun; this.setState('recover');
    }
    addText(this.x, this.y - this.z - this.h - 6, dmg, big ? '#ffe066' : '#ffffff', big);
    spark(this.x, this.y, this.z + this.h / 2, ENEMY_DEFS[this.kind].blood, big ? 10 : 6, big ? 130 : 90);
    if (this.hp <= 0) this.die();
  }

  die() {
    if (this.dead) return;
    this.dead = true;
    const def = ENEMY_DEFS[this.kind], col = def.blood;
    if (this.prop) { // splinters / shards
      sfx.block();
      for (let i = 0; i < 12; i++) { const a = rand(0, TAU), s = rand(40, 110); G.particles.push({ x: this.x, y: this.y, z: rand(2, this.h), vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: rand(30, 90), grav: 300, life: 0.6, max: 0.6, color: i % 3 ? col : '#3a2416', size: i % 4 ? 1 : 2 }); }
    } else {
      spark(this.x, this.y, this.z + this.h / 2, col, 18, 150, 0.6);
      spark(this.x, this.y, this.z + this.h / 2, '#ffffff', 6, 110, 0.3);
      ring(this.x, this.y, col, 3, this.r + 16, 0.3);
      sfx.kill();
    }
    if (this.kind === 'brute') { shake(3); hitstop(0.12); }
    if (this.kind === 'slime') for (const s of [-1, 1]) { // splits in two
      const e = new Enemy('slimelet', this.x + s * 5, this.y); e.ivx = s * 120; e.ivy = rand(-40, 40); G.enemies.push(e);
    }
    if (!this.prop && G.run) G.run.kills++;
    if (this.boss) this.bossDeath();
    for (const [type, chance] of def.drops) if (Math.random() < chance) spawnDrop(type === 'heal' ? 'heal' : matKey(type), this.x, this.y);
    // gold
    const coins = this.boss ? 20 : this.elite ? randi(7, 10) : this.kind === 'mimic' ? 12 : this.prop ? (Math.random() < (this.kind === 'urn' ? 0.35 : 0.25) ? randi(1, 2) : 0)
      : this.kind === 'slimelet' || this.kind === 'pylon' || this.kind === 'crack' ? 0 : Math.random() < 0.75 ? randi(1, 2) : 0;
    for (let i = 0; i < coins; i++) spawnDrop('gold', this.x, this.y);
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
    if (this.stun > 0) this.stun -= dt;
    else if (!G.player.dead) this[this.kind]((this.chill > 0 ? dt * 0.45 : dt) * (this.elite ? 1.2 : 1)); // chilled = slowed, elites are quicker

    slide(this, ox, oy, this.r, this.fly);
  }

  toPlayer() {
    const p = G.player, dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy) || 1;
    return { dx, dy, d, nx: dx / d, ny: dy / d };
  }
  walk(nx, ny, sp, dt) { const l = Math.hypot(nx, ny); if (l > 0.01) steer(this, nx / l, ny / l, sp * Math.min(1, l), dt, this.fly); }

  // Slag Mite: scuttles at you, flashes, then lunges.
  mite(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    this.cd -= dt;
    switch (this.state) {
      case 'chase': {
        this.walk(nx, ny, 48 * G.spdMul, dt);
        this.face = dx >= 0 ? 1 : -1;
        if (d < 50 && this.cd <= 0) { this.setState('wind'); this.dir = { x: nx, y: ny }; sfx.telegraph(); }
        break;
      }
      case 'wind':
        if (this.t >= 0.42) { this.setState('lunge'); this.hitDone = false; }
        break;
      case 'lunge':
        this.x += this.dir.x * 240 * dt; this.y += this.dir.y * 240 * dt;
        if (!this.hitDone && dist(this.x, this.y, p.x, p.y) < this.r + p.r + 3) {
          this.hitDone = true;
          const res = p.hurt(Math.round(9 * G.dmgMul), this.x, this.y - 5);
          this.reactToGuard(res, 1.4);
        }
        if (this.t >= 0.22 && this.state === 'lunge') this.setState('rest');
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
        if (Math.random() < 0.6) {
          const a = rand(0, TAU);
          G.particles.push({ x: this.x + Math.cos(a) * 11, y: this.y + Math.sin(a) * 7, z: this.z + 6, vx: -Math.cos(a) * 45, vy: -Math.sin(a) * 28, vz: 0, grav: 0, life: 0.22, max: 0.22, color: '#e0b0ff', size: 1 });
        }
        if (this.t >= 0.6) {
          const n = G.depth >= 2 ? 3 : 1, base = Math.atan2(ny, nx);
          for (let i = 0; i < n; i++) shoot(this.x, this.y, this.z + 6, base + (i - (n - 1) / 2) * 0.28, 120, 3, Math.round(10 * G.dmgMul), '#d08cff');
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
            const res = p.hurt(Math.round(20 * G.dmgMul), this.x, this.y - 10, { heavy: true });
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
        if (d < 30 && this.cd <= 0) { this.setState('wind'); this.dir = { x: nx, y: ny }; sfx.telegraph(); }
        break;
      case 'wind':
        if (this.t >= 0.5) {
          this.setState('slash'); sfx.swing(false);
          const a = Math.atan2(this.dir.y, this.dir.x);
          if (d < 32 && Math.abs(angDiff(a, Math.atan2(p.y - this.y, p.x - this.x))) < 1.2) this.reactToGuard(p.hurt(Math.round(10 * G.dmgMul), this.x, this.y - 8), 1.6);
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
          shoot(this.x, this.y, 10, this.aimA, 210, 3, Math.round(9 * G.dmgMul), '#e6dfc8', 'bonearrow');
          sfx.bow(false);
          this.setState('chase'); this.cd = rand(1.8, 2.6);
        }
        break;
    }
  }

  // Slime: bounces toward you; landing on you hurts. Splits into two slimelets when it dies.
  slime(dt) { this.hopper(dt, 0.9, 0.5, 85, 14, 8); }
  slimelet(dt) { this.hopper(dt, 0.45, 0.35, 110, 8, 4); }
  hopper(dt, rest, air, sp, hgt, dmg) {
    const p = G.player, { dx, nx, ny } = this.toPlayer();
    this.face = dx >= 0 ? 1 : -1;
    if (this.state === 'idle' || this.state === 'chase' || this.state === 'rest') {
      if (this.state !== 'idle') this.setState('idle');
      this.z = 0;
      if (this.t > rest) { this.setState('hop'); this.dir = { x: nx, y: ny }; }
    } else if (this.state === 'hop') {
      const k = this.t / air;
      this.z = Math.sin(Math.min(1, k) * Math.PI) * hgt;
      this.x += this.dir.x * sp * G.spdMul * dt; this.y += this.dir.y * sp * G.spdMul * dt;
      if (k >= 1) {
        this.z = 0; this.setState('idle'); this.land = 0.15;
        dust(this.x, this.y, 4, '#2f8a6e');
        if (dist(this.x, this.y, p.x, p.y) < this.r + p.r + 4) this.reactToGuard(p.hurt(Math.round(dmg * G.dmgMul), this.x, this.y - 4), 1.2);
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
        if (this.t >= 0.32) { this.setState('lunge'); this.hitDone = false; }
        break;
      case 'lunge':
        this.x += this.dir.x * 250 * dt; this.y += this.dir.y * 250 * dt;
        if (!this.hitDone && dist(this.x, this.y, p.x, p.y) < this.r + p.r + 3) { this.hitDone = true; this.reactToGuard(p.hurt(Math.round(7 * G.dmgMul), this.x, this.y - 8), 1.4); }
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
          for (let i = -1; i <= 1; i++) { const b = shoot(this.x, this.y, this.z + 8, base + i * 0.5, 75, 3, Math.round(8 * G.dmgMul), '#9fe0ff'); b.homing = 1.6; b.life = 4; }
          sfx.chime();
          this.setState('chase'); this.cd = rand(2.2, 3.2);
        }
        break;
      default: this.setState('chase');
    }
  }

  // ---------------- MINIBOSS: The Drowned Warden
  // A giant armored skeleton with a rusted greatsword. Cleaves up close, leaps onto you, fires rings of bone shards,
  // and raises skeletons at 2/3 and 1/3 health. Below half health it gets angrier: faster, double cleaves, double rings.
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
        if (this.summons < 2 && this.hp < this.maxHp * [2 / 3, 1 / 3][this.summons]) { this.summons++; this.setState('summon'); sfx.bruteWind(); break; }
        if (this.cd > 0) break;
        if (d < 62) { this.setState('wind'); this.dir = { x: nx, y: ny }; this.combo = this.phase === 2 ? 2 : 1; sfx.bruteWind(); }
        else if (Math.random() < 0.5) { this.setState('crouch'); this.leapTo = { x: p.x, y: p.y }; sfx.bruteWind(); }
        else { this.setState('volley'); sfx.telegraph(); }
        break;
      }
      case 'wind': // greatsword raised behind
        this.swingA = Math.atan2(this.dir.y, this.dir.x);
        if (this.t >= 0.75 * rage) {
          this.setState('cleave'); sfx.swing(true); shake(4);
          const a = this.swingA;
          ring(this.x + Math.cos(a) * 30, this.y + Math.sin(a) * 18, '#d6d0cc', 6, 40, 0.25);
          for (let i = 0; i < 14; i++) { const aa = a + rand(-1.2, 1.2), s = rand(80, 160); G.particles.push({ x: this.x + Math.cos(aa) * 40, y: this.y + Math.sin(aa) * 26, z: 6, vx: Math.cos(aa) * s, vy: Math.sin(aa) * s * 0.6, vz: rand(20, 60), grav: 200, life: 0.35, max: 0.35, color: i % 2 ? '#9fe0ff' : '#d6d0cc', size: 1 }); }
          if (d < 66 && Math.abs(angDiff(a, aim)) < 1.35) {
            const res = p.hurt(Math.round(20 * G.dmgMul), this.x, this.y - 14, { heavy: true });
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
          hitAll(k => dist(this.x, this.y, k.x, k.y) < 52, k => k.hurt(Math.round(18 * G.dmgMul), this.x, this.y - 10, { heavy: true }));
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
  // Howls up bats at 2/3 and 1/3 health. Below half it frenzies: red fire, double bites, double charges, bone shards on landing.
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
        if (this.summons < 2 && this.hp < this.maxHp * [2 / 3, 1 / 3][this.summons]) { this.summons++; this.setState('howl'); sfx.bruteWind(); break; }
        // circles you at mid range, drifting in and out
        const want = d > 95 ? 1 : d < 55 ? -0.7 : 0.1;
        this.walk(nx * want - ny * this.strafe * 0.9, ny * want + nx * this.strafe * 0.9, (this.phase === 2 ? 98 : 82) * G.spdMul, dt);
        this.moving = true;
        if (Math.random() < dt * 0.35) this.strafe *= -1;
        if (this.cd > 0) break;
        if (d < 48) { this.setState('bitewind'); this.dir = { x: nx, y: ny }; this.combo = this.phase === 2 ? 2 : 1; sfx.telegraph(); }
        else if (d > 105 && Math.random() < 0.6) { this.setState('aimcharge'); this.dir = { x: nx, y: ny }; this.charges = this.phase === 2 ? 2 : 1; sfx.bruteWind(); }
        else { this.setState('crouch'); this.leapTo = { x: p.x, y: p.y }; sfx.telegraph(); }
        break;
      }
      case 'bitewind': // head low, jaws open
        this.dir = { x: nx, y: ny };
        if (this.t >= 0.4 * rage) {
          this.setState('bite'); sfx.swing(true); shake(2);
          this.ivx = this.dir.x * 330; this.ivy = this.dir.y * 330; // snaps forward
          this.face = this.dir.x >= 0 ? 1 : -1;
          if (d < 46 && Math.abs(angDiff(Math.atan2(this.dir.y, this.dir.x), aim)) < 1.1) {
            const res = p.hurt(Math.round(14 * G.dmgMul), this.x, this.y - 8);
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
        if (!this.hitDone && dist(this.x, this.y, p.x, p.y) < this.r + p.r + 4) {
          this.hitDone = true; p.hurt(Math.round(18 * G.dmgMul), this.x, this.y - 8, { heavy: true });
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
          hitAll(k => dist(this.x, this.y, k.x, k.y) < 36, k => k.hurt(Math.round(16 * G.dmgMul), this.x, this.y - 8, { heavy: true }));
          if (this.phase === 2) this.boneRing(8, rand(0, 1));
        }
        break;
      }
      case 'land':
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
  eyePos() { return { x: this.x, y: this.y - this.z - (S.golem.height - 12) }; }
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
        hitAll(k => dist(r.x, r.y, k.x, k.y) < 15, k => k.hurt(Math.round(12 * G.dmgMul), r.x, r.y - 10, { heavy: true }));
        for (const e of G.enemies) if (!e.dead && !e.boss && e.kind !== 'pylon' && dist(r.x, r.y, e.x, e.y) < 15) e.hurt(20, 0, 0, 0, true);
      }
    }
    this.rocks = this.rocks.filter(r => !r.done || r.t < r.fall + 0.25);
    for (const q of this.quakes) {
      if (q.delay > 0) { q.delay -= dt; continue; }
      q.R += 150 * dt;
      q.hitK = q.hitK || [];
      hitAll(k => !q.hitK.includes(k.kid ?? 0) && Math.abs(Math.hypot(k.x - q.x, (k.y - q.y) * 1.6) - q.R) < 7, k => { if (k.hurt(Math.round(13 * G.dmgMul), q.x, q.y) !== 'miss') q.hitK.push(k.kid ?? 0); });
      if (Math.random() < 0.5) { const a = rand(0, TAU); G.particles.push({ x: q.x + Math.cos(a) * q.R, y: q.y + Math.sin(a) * q.R / 1.6, z: 0, vx: 0, vy: 0, vz: rand(30, 60), grav: 200, life: 0.3, max: 0.3, color: '#8a84a0', size: 1 }); }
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
        else if (this.t > 0.4) { this.setState('hop'); this.dir = { x: nx, y: ny }; }
        break;
      case 'hop': {
        const k = this.t / 0.38;
        this.z = Math.sin(Math.min(1, k) * Math.PI) * 9;
        this.x += this.dir.x * 125 * G.spdMul * dt; this.y += this.dir.y * 125 * G.spdMul * dt;
        if (k >= 1) {
          this.z = 0; this.setState('idle'); dust(this.x, this.y, 5, '#5e3a22'); sfx.block();
          if (dist(this.x, this.y, p.x, p.y) < this.r + p.r + 4) p.hurt(Math.round(10 * G.dmgMul), this.x, this.y - 4);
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

  boneRing(n, off) {
    sfx.shoot(); shake(2);
    for (let i = 0; i < n; i++) shoot(this.x, this.y, 16, off + i / n * TAU, 105, 3, Math.round(9 * G.dmgMul), '#e6dfc8', 'bone');
  }
  bossDeath() {
    shake(10); hitstop(0.25); sfx.death();
    banner(ENEMY_DEFS[this.kind].title.replace('THE ', '') + ' DEFEATED', 'gold');
    for (const e of G.enemies) if (e !== this && !e.dead && !e.prop) e.die(); // its minions crumble with it
    G.glyphs = G.glyphs.filter(g => g.big);
    G.projectiles = G.projectiles.filter(b => b.owner !== 'enemy');
    if (this.kind === 'golem') { this.rocks = []; this.quakes = []; this.beamEnd = null; }
    for (let i = 0; i < 4; i++) setTimeout(() => { ring(this.x + rand(-20, 20), this.y + rand(-14, 6), i % 2 ? '#9fe0ff' : '#ffffff', 4, 50, 0.4); spark(this.x, this.y, 20, '#e6dfc8', 24, 180, 0.7); sfx.boom(); }, i * 160);
    for (let i = 0; i < 10; i++) spawnDrop(matKey(['metal', 'stone', 'leather', 'string', 'wood'][i % 5], i < 3 ? 1 : 0), this.x, this.y);
    for (const e of ['ess_moon', 'ess_frost', 'ess_venom']) spawnDrop(matKey(e, 1), this.x, this.y);
    if (this.kind === 'golem') for (const e of ['ess_moon', 'ess_moon', 'ess_stone', 'ess_storm']) spawnDrop(matKey(e, 2), this.x, this.y);
    // Epic and Legendary materials (for the best weapons and armor), more on deeper floors
    const BM = ['metal', 'stone', 'leather', 'string', 'wood'], ES = ['ess_ember', 'ess_frost', 'ess_storm', 'ess_moon', 'ess_gale', 'ess_venom', 'ess_stone'];
    for (let i = 0; i < 2 + G.depth; i++) spawnDrop(matKey(BM[randi(0, 4)], 2), this.x, this.y);
    for (let i = 0; i < G.depth; i++) spawnDrop(matKey(BM[randi(0, 4)], 3), this.x, this.y);
    for (let i = 0; i < 2; i++) spawnDrop(matKey(ES[randi(0, 6)], 2), this.x, this.y);
  }

  drawGround(ctx) {
    if (this.kind === 'brute' && this.state === 'wind' && this.slam) {
      const s = this.slam;
      warnEllipse(ctx, s.x, s.y, s.r, s.r * 0.6, Math.min(1, this.t / 0.85));
    }
    if (this.kind === 'warden') {
      if (this.state === 'wind') { // cleave arc warning
        const k = Math.min(1, this.t / (0.75 * (this.phase === 2 ? 0.75 : 1)));
        ctx.globalAlpha = 0.15 + k * 0.25; ctx.fillStyle = '#ff3a2a';
        ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.ellipse(this.x, this.y, 66 * k, 40 * k, 0, this.swingA - 1.35, this.swingA + 1.35); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 0.8; ctx.strokeStyle = '#ff6a4a'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(this.x, this.y, 66, 40, 0, this.swingA - 1.35, this.swingA + 1.35); ctx.stroke(); ctx.globalAlpha = 1;
      }
      if ((this.state === 'crouch' || this.state === 'leap') && this.leapTo) {
        warnEllipse(ctx, this.leapTo.x, this.leapTo.y, 52, 30, this.state === 'leap' ? Math.min(1, this.t / 0.75) : 0.1);
      }
    }
    if (this.kind === 'hound') {
      if (this.state === 'aimcharge' || this.state === 'charge') { // the lane it's about to run down
        const k = this.state === 'charge' ? 1 : Math.min(1, this.t / 0.85), a = Math.atan2(this.dir.y, this.dir.x);
        ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(a);
        ctx.globalAlpha = this.state === 'charge' ? 0.12 : 0.12 + k * 0.2; ctx.fillStyle = '#ff3a2a'; ctx.fillRect(0, -this.r, 340, this.r * 2);
        ctx.globalAlpha = 0.7; ctx.fillStyle = '#ff6a4a'; ctx.fillRect(0, -this.r, 340 * k, 1); ctx.fillRect(0, this.r - 1, 340 * k, 1);
        ctx.restore(); ctx.globalAlpha = 1;
      }
      if ((this.state === 'crouch' || this.state === 'leap') && this.leapTo) warnEllipse(ctx, this.leapTo.x, this.leapTo.y, 36, 22, this.state === 'leap' ? Math.min(1, this.t / 0.5) : 0.1);
    }
    if (this.kind === 'golem') {
      for (const r of this.rocks) if (!r.done && r.t > 0) warnEllipse(ctx, r.x, r.y, 15, 9, Math.min(1, r.t / r.fall));
      for (const q of this.quakes) if (q.delay <= 0) { // a ring of cracking stone rolling outward
        ctx.globalAlpha = Math.max(0, 1 - q.R / 190);
        ctx.strokeStyle = '#2a2438'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(q.x, q.y, q.R, q.R / 1.6, 0, 0, TAU); ctx.stroke();
        ctx.strokeStyle = '#8a84a0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(q.x, q.y, q.R, q.R / 1.6, 0, 0, TAU); ctx.stroke();
        ctx.strokeStyle = '#d6d0e6'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(q.x, q.y - 1, q.R, q.R / 1.6, 0, Math.PI, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (this.state === 'raise') warnEllipse(ctx, this.x, this.y, 60, 38, Math.min(1, this.t / 0.8));
    }
    if (this.kind === 'archer' && this.state === 'aim') { // aim line
      const a = this.aimA, locked = this.t >= 0.45;
      ctx.strokeStyle = locked ? '#ff4d6d' : '#ffb347'; ctx.globalAlpha = locked ? 0.7 : 0.35; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(this.x, this.y - 8); ctx.lineTo(this.x + Math.cos(a) * 220, this.y - 8 + Math.sin(a) * 220); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }

  sprite() {
    if (this.kind === 'bat') return Math.floor(G.t * 10 + this.seed) % 2 ? 'batB' : 'bat';
    if (this.kind === 'mimic') return this.state === 'wake' ? (Math.floor(this.t * 12) % 2 ? 'mimicOpen' : 'mimic') : this.state === 'hop' || this.state === 'chomp' || (this.state === 'wind' && this.t > 0.15) ? 'mimicOpen' : 'mimic';
    if (this.kind === 'hound') return (this.moving && Math.floor(G.t * 12) % 2 ? 'houndB' : 'hound') + (this.phase === 2 ? 'R' : '');
    if (this.kind === 'golem') return this.phase === 3 ? 'golemR' : 'golem';
    return this.kind;
  }

  draw(ctx) {
    if (this.kind === 'crack') return; // drawn as part of the wall (room.js)
    const telegraph = ['wind', 'charge', 'aim', 'dive', 'cast', 'crouch', 'volley', 'summon', 'bitewind', 'aimcharge', 'howl', 'raise', 'rockfall', 'eyecharge', 'orbs'].includes(this.state);
    const base = this.sprite();
    let img = S[base];
    if (this.flash > 0) img = S[base + 'W'];
    else if (telegraph && Math.floor(this.t * 14) % 2 === 0) img = S[base + 'T'];
    const jit = telegraph && !this.boss ? Math.round(rand(-1, 1)) : 0;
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
    if (this.flash > 0 && !this.boss && !this.prop) { sx *= 1.25; sy *= 0.78; } // squash when struck
    if (this.prop && this.wobble > 0) sx = 1 + Math.sin(this.wobble * 60) * 0.12;

    if (this.kind === 'warden') this.drawSword(ctx, false);
    if (this.elite) { // elite glow: a pulsing golden outline
      const gi = goldSil(S[base + 'W'] || img), a = 0.55 + 0.35 * Math.sin(G.t * 6);
      ctx.save(); ctx.globalAlpha = a; ctx.filter = 'none';
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        ctx.save(); ctx.translate(Math.round(this.x + ox), Math.round(this.y - this.z + oy)); if (this.face < 0) ctx.scale(-1, 1); ctx.scale(sx, sy);
        ctx.drawImage(gi, -Math.floor(gi.width / 2), -gi.height); ctx.restore();
      }
      ctx.restore();
      if (Math.random() < 0.15) G.particles.push({ x: this.x + rand(-this.r, this.r), y: this.y, z: rand(0, this.h), vx: 0, vy: 0, vz: 20, grav: 0, life: 0.5, max: 0.5, color: '#ffd34a', size: 1 });
    }
    if (this.ghosts) { // the Hound's ghost-fire afterimages while charging
      const gi = S[this.phase === 2 ? 'houndT' : 'houndW'];
      for (const g of this.ghosts) { g.life -= 1 / 60; ctx.save(); ctx.globalAlpha = Math.max(0, g.life / 0.2) * 0.35; ctx.translate(Math.round(g.x), Math.round(g.y)); if (g.face < 0) ctx.scale(-1, 1); ctx.drawImage(gi, -Math.floor(gi.width / 2), -gi.height); ctx.restore(); }
      this.ghosts = this.ghosts.filter(g => g.life > 0);
    }
    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.translate(Math.round(this.x + jit), Math.round(this.y - this.z));
    if (this.face < 0) ctx.scale(-1, 1);
    ctx.scale(sx, sy);
    ctx.drawImage(img, -Math.floor(img.width / 2), -img.height);
    ctx.restore();
    if (this.kind === 'warden') this.drawSword(ctx, true);
    if (this.kind === 'golem') this.drawGolemFx(ctx, img);
    if (this.kind === 'skeleton' && this.state === 'slash') { // slash arc
      const a = Math.atan2(this.dir.y, this.dir.x);
      ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = Math.max(0, 1 - this.t / 0.15); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(this.x, this.y - 8, 24, 16, 0, a - 1.1, a + 1.1); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (this.prop) return;

    const top = Math.round(this.y - this.z - img.height - 4);
    if ((this.kind === 'mite' || this.kind === 'skeleton' || this.kind === 'bat') && (this.state === 'wind' || this.state === 'dive')) pixelText(ctx, '!', this.x, top - 6, '#ffe066');
    if (this.stun > 0.25) {
      for (let i = 0; i < 2; i++) {
        const a = G.t * 8 + i * Math.PI;
        ctx.fillStyle = '#ffe066';
        ctx.fillRect(Math.round(this.x + Math.cos(a) * 6), Math.round(top - 2 + Math.sin(a) * 2), 1, 1);
      }
    }
    if (this.elite) { ctx.fillStyle = OUT; ctx.fillRect(Math.round(this.x) - 4, top - 7, 9, 5); ctx.fillStyle = '#ffd34a'; ctx.fillRect(Math.round(this.x) - 3, top - 5, 7, 2); ctx.fillRect(Math.round(this.x) - 3, top - 6, 1, 1); ctx.fillRect(Math.round(this.x), top - 6, 1, 1); ctx.fillRect(Math.round(this.x) + 3, top - 6, 1, 1); } // crown
    if (this.hp < this.maxHp && !this.boss) {
      const w = this.kind === 'brute' || this.elite ? 22 : 12, x0 = Math.round(this.x - w / 2);
      ctx.fillStyle = OUT; ctx.fillRect(x0 - 1, top - 1, w + 2, 4);
      ctx.fillStyle = '#3a1520'; ctx.fillRect(x0, top, w, 2);
      ctx.fillStyle = '#ff4d5e'; ctx.fillRect(x0, top, Math.ceil(w * this.hp / this.maxHp), 2);
    }
  }

  drawGolemFx(ctx, img) {
    const e = this.eyePos(), hot = this.phase === 3 ? '#ff9ae0' : '#9fe8ff';
    if (this.state === 'eyecharge') { // thin aiming line, flickering faster as it locks
      const end = this.traceBeam(e, this.beamA), on = this.t > 0.6 ? Math.floor(this.t * 20) % 2 : 1;
      if (on) { ctx.globalAlpha = 0.6; ctx.strokeStyle = this.t > 0.6 ? '#ff6a4a' : hot; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(end.x, end.y); ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(G.t * 30); ctx.fillRect(e.x - 2, e.y - 1, 4, 3); ctx.globalAlpha = 1;
    }
    if (this.state === 'beam' && this.beamEnd) { // the beam: glow, colored body, white-hot core
      const b = this.beamEnd, w = 3 + Math.sin(G.t * 40);
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.35; ctx.strokeStyle = hot; ctx.lineWidth = w + 6; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.globalAlpha = 1; ctx.strokeStyle = hot; ctx.lineWidth = w + 1; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, w - 2); ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(b.x, b.y, 4 + Math.random() * 2, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.5; ctx.fillStyle = hot; ctx.beginPath(); ctx.ellipse(b.x, b.y + 2, 9, 5, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    }
    if (this.shield) { // shimmering crystal shell
      const cx = this.x, cy = this.y - img.height / 2;
      ctx.globalAlpha = 0.18 + 0.06 * Math.sin(G.t * 5); ctx.fillStyle = '#9fe8ff'; ctx.beginPath(); ctx.ellipse(cx, cy, 30, 26, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.8; ctx.strokeStyle = '#c4f5ff'; ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + G.t * 0.6; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 30, cy + Math.sin(a) * 26); ctx.lineTo(cx + Math.cos(a + TAU / 6) * 30, cy + Math.sin(a + TAU / 6) * 26); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    for (const r of this.rocks) { // falling boulders
      if (r.t <= 0) continue;
      const h = r.done ? 0 : Math.max(0, (r.fall - r.t) * 260), x = Math.round(r.x), y = Math.round(r.y - h - 5);
      if (r.done) { ctx.globalAlpha = Math.max(0, 1 - (r.t - r.fall) / 0.25); }
      ctx.fillStyle = OUT; ctx.fillRect(x - 5, y - 4, 11, 9); ctx.fillRect(x - 4, y - 5, 9, 11);
      ctx.fillStyle = '#5a5470'; ctx.fillRect(x - 4, y - 3, 9, 7); ctx.fillRect(x - 3, y - 4, 7, 9);
      ctx.fillStyle = '#8a84a0'; ctx.fillRect(x - 3, y - 3, 4, 2); ctx.fillStyle = '#3a3450'; ctx.fillRect(x, y + 2, 4, 2);
      ctx.globalAlpha = 1;
    }
  }

  // The Warden's greatsword. Held point-down at rest, raised behind in the wind-up, swept through in the cleave.
  drawSword(ctx, front) {
    const f = this.face, hx = this.x + f * 13, hy = this.y - this.z - 13;
    let a = Math.PI / 2 - f * 0.35;                                   // resting: point down and forward
    if (this.state === 'wind') { const k = Math.min(1, this.t / 0.3); a = this.swingA - f * (1.2 + 1.4 * k); }
    else if (this.state === 'cleave') { const k = Math.min(1, this.t / 0.1); a = this.swingA - f * 2.6 + f * 4 * k; }
    else if (this.state === 'crouch' || this.state === 'leap') a = -Math.PI / 2 + f * 0.4;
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
function warnEllipse(ctx, x, y, rx, ry, k) {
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
    if (Math.random() < 0.6) G.particles.push({ x: b.x, y: b.y, z: b.z, vx: 0, vy: 0, vz: 0, grav: 0, life: 0.2, max: 0.2, color: b.color, size: 1 });
    if (solidAt(b.x, b.y) || b.life <= 0) {
      b.dead = true; spark(b.x, b.y, b.z, b.color, 5, 60); continue;
    }
    const len = Math.hypot(b.vx, b.vy) || 1;
    if (b.ghost) continue; // another player's arrow: their own browser handles what it hits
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
        if (dist(b.x, b.y, e.x, e.y) < b.r + e.r + 2) {
          b.hitSet.add(e);
          const hk = b.kid != null && G.knightByKid ? G.knightByKid(b.kid) || G.player : G.player;
          if (b.weapon) (G.ctxRun ? G.ctxRun(hk, () => hk.hitEnemy(e, b.dmg, b.vx / len, b.vy / len, b.kb ?? 160, !!b.power), { diff: true }) : hk.hitEnemy(e, b.dmg, b.vx / len, b.vy / len, b.kb ?? 160, !!b.power));
          else e.hurt(b.dmg, b.vx / len, b.vy / len, b.kb ?? 160, b.kind !== 'arrow' || b.power);
          G.impacts.push({ x: e.x, y: e.y - e.z - e.h / 2, ang: Math.atan2(b.vy, b.vx), t: 0, life: 0.1, big: !!b.power });
          hitstop(b.power ? 0.06 : 0.03); shake(b.power ? 1.5 : 0.4);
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
  if (b.kind === 'arrow' || b.kind === 'bonearrow') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(b.vy, b.vx));
    const L = b.power ? 14 : 10, bone = b.kind === 'bonearrow' && b.owner === 'enemy';
    ctx.fillStyle = OUT; ctx.fillRect(-L / 2 - 1, -1, L + 4, 3);
    ctx.fillStyle = bone ? '#e6dfc8' : b.power ? b.color : '#c9a26b'; ctx.fillRect(-L / 2, 0, L, 1);
    ctx.fillStyle = bone ? '#ff4d6d' : '#ffffff'; ctx.fillRect(L / 2, -1, 2, 3); ctx.fillRect(L / 2 + 2, 0, 1, 1);
    ctx.fillStyle = b.power ? '#ffffff' : bone ? '#aea48a' : CRYSTALS[G.crystal].mid;
    ctx.fillRect(-L / 2 - 1, -1, 2, 1); ctx.fillRect(-L / 2 - 1, 1, 2, 1);
    ctx.restore();
    return;
  }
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
    if (!p.dead && d.t > 0.5 && pd < 110) {
      const pull = 80 + 260 * (1 - pd / 120);
      d.vx += ((p.x - d.x) / pd) * pull * dt * 6;
      d.vy += ((p.y - d.y) / pd) * pull * dt * 6;
      d.vx *= Math.exp(-4 * dt); d.vy *= Math.exp(-4 * dt);
    } else { d.vx *= Math.exp(-3 * dt); d.vy *= Math.exp(-3 * dt); }
    const ox = d.x, oy = d.y;
    d.x += d.vx * dt; d.y += d.vy * dt;
    if (solidAt(d.x, d.y)) { d.x = ox; d.y = oy; d.vx *= -0.5; d.vy *= -0.5; }
    if (!p.dead && d.t > 0.5 && pd < 14) (G.ctxRun ? G.ctxRun(p, () => pickUp(d, p), { diff: true }) : pickUp(d, p));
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
  if (solidAt(d.x, d.y)) { d.x = ox; d.y = oy; d.vx = d.vy = 0; }
  for (const k of party()) {
    if (k.dead) continue;
    const kd = dist(d.x, d.y, k.x, k.y);
    if ((k.kid ?? 0) === d.lockKid) { if (kd > 26) d.lockKid = -1; continue; }
    if (d.t > 0.4 && kd < 13) { (G.ctxRun ? G.ctxRun(k, () => pickUp(d, k), { diff: true }) : pickUp(d, k)); break; }
  }
}
function pickUp(d, p) {
  {
      d.dead = true;
      if (d.type === 'heal') { p.heal(8); sfx.pickup(); addText(p.x, p.y - 22, '+8', '#7dff9a'); return; }
      if (d.type === 'gold') {
        G.goldFrac = (G.goldFrac || 0) + (1 + (blessStats().goldMul || 0)); const n = Math.floor(G.goldFrac); G.goldFrac -= n;
        G.gold += n; if (G.run) G.run.gold = (G.run.gold || 0) + n; sfx.pickup(); if (n) addText(p.x + rand(-4, 4), p.y - 22, '+' + n, '#ffd34a'); return;
      }
      if (d.type === 'item') {
        const it = addItem(d.item.type); Object.assign(it, d.item, { id: it.id });
        sfx.chime(); addText(p.x, p.y - 26, 'GOT IT! (I)', '#ffe066', true);
        return;
      }
      const n = d.n || 1;
      G.materials[d.type] = (G.materials[d.type] || 0) + n;
      sfx.pickup();
      addText(p.x, p.y - 22, '+' + n + (d.n ? ' ' + matName(d.type).toUpperCase() : ''), matColor(d.type));
  }
}

export function drawDrop(ctx, d) {
  const bob = d.z === 0 ? Math.round(Math.sin(G.t * 4 + d.x) * 1) : 0;
  if (d.type === 'heal') { // little green orb
    const x = Math.round(d.x), y = Math.round(d.y - d.z - 4 + bob);
    ctx.fillStyle = OUT; ctx.fillRect(x - 3, y - 2, 7, 5); ctx.fillRect(x - 2, y - 3, 5, 7);
    ctx.fillStyle = '#3fbf5f'; ctx.fillRect(x - 2, y - 1, 5, 3); ctx.fillRect(x - 1, y - 2, 3, 5);
    ctx.fillStyle = '#c9ffd6'; ctx.fillRect(x - 1, y - 1, 1, 1);
    return;
  }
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
    const s = 14, x = Math.round(d.x - s / 2), y = Math.round(d.y - d.z - s + bob - 1);
    ctx.globalAlpha = 0.35 + 0.15 * Math.sin(G.t * 4); ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.ellipse(d.x, d.y, 8, 3, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = false; ctx.drawImage(img, x, y, s, s);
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
