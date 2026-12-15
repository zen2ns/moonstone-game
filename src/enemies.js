// Enemies, their projectiles, and the materials they drop.

import { G, ROOM, clamp, dist, rand, randi, shake, hitstop, TAU } from './state.js';
import { S, OUT, CRYSTALS } from './sprites.js';
import { spark, addText, ring, dust, pixelText } from './fx.js';
import { sfx } from './sfx.js';
import { matColor } from './materials.js';

// Base stats. Rooms scale hp / damage up (see room.js).
export const ENEMY_DEFS = {
  mite:    { hp: 24,  r: 6,  h: 9,  kbRes: 0,    blood: '#e08a3c', drops: [] },
  spitter: { hp: 30,  r: 6,  h: 12, kbRes: 0.2,  blood: '#c07bff', drops: [] },
  brute:   { hp: 140, r: 11, h: 19, kbRes: 0.75, blood: '#ff7a2a', drops: [] },
};

// Material drops are off for now (see the developer chest in room.js) until there are more monsters.

export class Enemy {
  constructor(kind, x, y) {
    const d = ENEMY_DEFS[kind];
    Object.assign(this, {
      kind, x, y, z: 0, ivx: 0, ivy: 0, r: d.r, h: d.h, kbRes: d.kbRes,
      hp: Math.round(d.hp * G.hpMul), maxHp: Math.round(d.hp * G.hpMul),
      state: 'chase', t: 0, cd: rand(0.6, 1.4), flash: 0, stun: 0, face: 1,
      dead: false, superArmor: false, seed: rand(0, TAU), strafe: Math.random() < 0.5 ? -1 : 1,
      hitDone: false, dir: { x: 1, y: 0 }, slam: null,
    });
    if (kind === 'spitter') this.z = 8;
  }

  setState(s) { this.state = s; this.t = 0; }

  hurt(dmg, dx, dy, kb, big, stun = 0) {
    if (this.dead) return;
    this.hp -= dmg;
    this.flash = big ? 0.14 : 0.1;
    let k = kb * (1 - this.kbRes);
    if (this.superArmor) k *= 0.3;
    this.ivx += dx * k; this.ivy += dy * k;
    if (!this.superArmor) {
      this.stun = Math.max(this.stun, (big ? 0.45 : 0.28) + stun);
      if (this.state === 'wind' || this.state === 'charge' || this.state === 'lunge') this.setState('chase');
    } else if (stun >= 0.9) {
      // a strong enough stun (charged hammer) breaks through super armor
      this.superArmor = false; this.stun = stun; this.setState('recover');
    }
    addText(this.x, this.y - this.z - this.h - 6, dmg, big ? '#ffe066' : '#ffffff', big);
    spark(this.x, this.y, this.z + this.h / 2, ENEMY_DEFS[this.kind].blood, big ? 10 : 6, big ? 130 : 90);
    if (this.hp <= 0) this.die();
  }

  die() {
    this.dead = true;
    const col = ENEMY_DEFS[this.kind].blood;
    spark(this.x, this.y, this.z + this.h / 2, col, 18, 150, 0.6);
    spark(this.x, this.y, this.z + this.h / 2, '#ffffff', 6, 110, 0.3);
    ring(this.x, this.y, col, 3, this.r + 16, 0.3);
    sfx.kill();
    if (this.kind === 'brute') { shake(3); hitstop(0.12); }
    for (const [type, a, b] of ENEMY_DEFS[this.kind].drops) {
      for (let i = randi(a, b); i > 0; i--) spawnDrop(type, this.x, this.y);
    }
  }

  update(dt) {
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt);
    this.x += this.ivx * dt; this.y += this.ivy * dt;
    const decay = Math.exp(-9 * dt);
    this.ivx *= decay; this.ivy *= decay;

    if (this.kind === 'spitter') this.z = 8 + Math.sin(G.t * 3 + this.seed) * 2;

    if (this.stun > 0) this.stun -= dt;
    else if (!G.player.dead) this[this.kind](this.chill > 0 ? dt * 0.45 : dt); // chilled = slowed

    this.x = clamp(this.x, ROOM.x0 + this.r, ROOM.x1 - this.r);
    this.y = clamp(this.y, ROOM.y0 + 2, ROOM.y1);
  }

  toPlayer() {
    const p = G.player, dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy) || 1;
    return { dx, dy, d, nx: dx / d, ny: dy / d };
  }

  // Slag Mite: scuttles at you, flashes, then lunges.
  mite(dt) {
    const p = G.player, { dx, d, nx, ny } = this.toPlayer();
    this.cd -= dt;
    switch (this.state) {
      case 'chase': {
        const sp = 48 * G.spdMul;
        this.x += nx * sp * dt; this.y += ny * sp * dt;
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
      this.setState('rest');
      addText(this.x, this.y - this.h - 10, 'STUN', '#ffe066');
    } else if (res === 'block' || res === 'break') {
      this.ivx = -this.dir.x * 160; this.ivy = -this.dir.y * 160;
      this.setState('rest');
    }
  }

  // Voidglass Spitter: floats at range and fires crystal shards.
  spitter(dt) {
    const { dx, d, nx, ny } = this.toPlayer();
    this.face = dx >= 0 ? 1 : -1;
    this.cd -= dt;
    switch (this.state) {
      case 'chase': {
        const want = 115, push = clamp((d - want) / 40, -1, 1);
        const sp = 42 * G.spdMul;
        this.x += (nx * push - ny * this.strafe * 0.6) * sp * dt;
        this.y += (ny * push + nx * this.strafe * 0.6) * sp * dt;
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
          const n = G.room >= 2 ? 3 : 1, base = Math.atan2(ny, nx);
          for (let i = 0; i < n; i++) {
            const a = base + (i - (n - 1) / 2) * 0.28;
            G.projectiles.push({ x: this.x, y: this.y, z: this.z + 6, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, r: 3, dmg: Math.round(10 * G.dmgMul), owner: 'enemy', life: 3.5, color: '#d08cff' });
          }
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
        const sp = 26 * G.spdMul;
        this.x += nx * sp * dt; this.y += ny * sp * dt;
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

  drawGround(ctx) {
    // brute slam warning
    if (this.kind === 'brute' && this.state === 'wind' && this.slam) {
      const s = this.slam, k = Math.min(1, this.t / 0.85);
      ctx.globalAlpha = 0.18 + k * 0.25;
      ctx.fillStyle = '#ff3a2a';
      ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r * k, s.r * 0.6 * k, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = '#ff6a4a'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r, s.r * 0.6, 0, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  draw(ctx) {
    const telegraph = (this.state === 'wind' || this.state === 'charge');
    let img = S[this.kind];
    if (this.flash > 0) img = S[this.kind + 'W'];
    else if (telegraph && Math.floor(this.t * 14) % 2 === 0) img = S[this.kind + 'T'];
    const jit = telegraph ? Math.round(rand(-1, 1)) : 0;
    let sy = 1, sx = 1;
    if (this.kind === 'brute' && this.state === 'wind') { sy = 1 + Math.min(1, this.t / 0.85) * 0.15; sx = 1 / sy; }
    if (this.kind === 'brute' && this.state === 'recover' && this.t < 0.15) { sy = 0.8; sx = 1.2; }
    if (this.flash > 0) { sx *= 1.25; sy *= 0.78; } // squash when struck

    ctx.save();
    ctx.translate(Math.round(this.x + jit), Math.round(this.y - this.z));
    if (this.face < 0) ctx.scale(-1, 1);
    ctx.scale(sx, sy);
    ctx.drawImage(img, -Math.floor(img.width / 2), -img.height);
    ctx.restore();

    const top = Math.round(this.y - this.z - img.height - 4);
    if (this.kind === 'mite' && this.state === 'wind') pixelText(ctx, '!', this.x, top - 6, '#ffe066');
    if (this.stun > 0.25) {
      for (let i = 0; i < 2; i++) {
        const a = G.t * 8 + i * Math.PI;
        ctx.fillStyle = '#ffe066';
        ctx.fillRect(Math.round(this.x + Math.cos(a) * 6), Math.round(top - 2 + Math.sin(a) * 2), 1, 1);
      }
    }
    if (this.hp < this.maxHp) {
      const w = this.kind === 'brute' ? 22 : 12, x0 = Math.round(this.x - w / 2);
      ctx.fillStyle = OUT; ctx.fillRect(x0 - 1, top - 1, w + 2, 4);
      ctx.fillStyle = '#3a1520'; ctx.fillRect(x0, top, w, 2);
      ctx.fillStyle = '#ff4d5e'; ctx.fillRect(x0, top, Math.ceil(w * this.hp / this.maxHp), 2);
    }
  }
}

// ---------------- projectiles
export function updateProjectiles(dt) {
  const p = G.player;
  for (const b of G.projectiles) {
    if (b.dead) continue;
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (Math.random() < 0.6) G.particles.push({ x: b.x, y: b.y, z: b.z, vx: 0, vy: 0, vz: 0, grav: 0, life: 0.2, max: 0.2, color: b.color, size: 1 });
    if (b.x < ROOM.x0 - 6 || b.x > ROOM.x1 + 6 || b.y < ROOM.y0 - 8 || b.y > ROOM.y1 + 4 || b.life <= 0) {
      b.dead = true; spark(b.x, b.y, b.z, b.color, 5, 60); continue;
    }
    const len = Math.hypot(b.vx, b.vy) || 1;
    if (b.owner === 'enemy') {
      if (!p.dead && dist(b.x, b.y, p.x, p.y) < b.r + p.r) {
        const res = p.hurt(b.dmg, b.x - (b.vx / len) * 12, b.y - b.z - (b.vy / len) * 12);
        if (res === 'parry') {
          const sp = len * 1.9;
          b.owner = 'player';
          b.vx = Math.cos(p.aim) * sp; b.vy = Math.sin(p.aim) * sp;
          b.dmg = Math.round(b.dmg * 2.4); b.color = CRYSTALS[G.crystal].light; b.life = 3;
        } else if (res !== 'miss') b.dead = true;
      }
    } else {
      b.hitSet = b.hitSet || new Set();
      for (const e of G.enemies) {
        if (e.dead || b.hitSet.has(e)) continue;
        if (dist(b.x, b.y, e.x, e.y) < b.r + e.r + 2) {
          b.hitSet.add(e);
          if (b.weapon) G.player.hitEnemy(e, b.dmg, b.vx / len, b.vy / len, b.kb ?? 160, !!b.power);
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
  if (b.kind === 'arrow') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(b.vy, b.vx));
    const L = b.power ? 14 : 10;
    ctx.fillStyle = OUT; ctx.fillRect(-L / 2 - 1, -1, L + 4, 3);
    ctx.fillStyle = b.power ? b.color : '#c9a26b'; ctx.fillRect(-L / 2, 0, L, 1);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(L / 2, -1, 2, 3); ctx.fillRect(L / 2 + 2, 0, 1, 1);
    ctx.fillStyle = b.power ? '#ffffff' : CRYSTALS[G.crystal].mid;
    ctx.fillRect(-L / 2 - 1, -1, 2, 1); ctx.fillRect(-L / 2 - 1, 1, 2, 1);
    ctx.restore();
    return;
  }
  ctx.fillStyle = OUT; ctx.fillRect(x - 2, y - 1, 5, 3); ctx.fillRect(x - 1, y - 2, 3, 5);
  ctx.fillStyle = b.color; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillRect(x - 2, y, 5, 1); ctx.fillRect(x, y - 2, 1, 5);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, 1, 1);
}

// ---------------- material drops
export function spawnDrop(type, x, y) {
  const a = rand(0, TAU), sp = rand(25, 70);
  G.drops.push({ type, x, y, z: 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, vz: rand(60, 110), t: 0 });
}

export function updateDrops(dt) {
  const p = G.player;
  for (const d of G.drops) {
    d.t += dt;
    d.z += d.vz * dt; d.vz -= 260 * dt;
    if (d.z < 0) { d.z = 0; d.vz *= -0.4; d.vx *= 0.5; d.vy *= 0.5; }
    const pd = dist(d.x, d.y, p.x, p.y);
    if (!p.dead && d.t > 0.5 && pd < 60) {
      const pull = 260 * (1 - pd / 70);
      d.vx += ((p.x - d.x) / pd) * pull * dt * 6;
      d.vy += ((p.y - d.y) / pd) * pull * dt * 6;
      d.vx *= Math.exp(-4 * dt); d.vy *= Math.exp(-4 * dt);
    } else { d.vx *= Math.exp(-3 * dt); d.vy *= Math.exp(-3 * dt); }
    d.x += d.vx * dt; d.y += d.vy * dt;
    d.x = clamp(d.x, ROOM.x0, ROOM.x1); d.y = clamp(d.y, ROOM.y0, ROOM.y1);
    if (!p.dead && d.t > 0.5 && pd < 8) {
      d.dead = true;
      G.materials[d.type] = (G.materials[d.type] || 0) + 1;
      sfx.pickup();
      addText(p.x, p.y - 22, '+1', matColor(d.type));
    }
  }
  G.drops = G.drops.filter(d => !d.dead);
}

export function drawDrop(ctx, d) {
  const img = S['drop_' + d.type];
  const bob = d.z === 0 ? Math.round(Math.sin(G.t * 4 + d.x) * 1) : 0;
  ctx.drawImage(img, Math.round(d.x - img.width / 2), Math.round(d.y - d.z - img.height + bob - 1));
  if (Math.floor(G.t * 3 + d.x) % 4 === 0) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(d.x - 1), Math.round(d.y - d.z - img.height + bob - 1), 1, 1);
  }
}
