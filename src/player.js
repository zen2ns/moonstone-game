// The Geodling: movement, dash, and whatever weapons are equipped (see weapons.js for each weapon's moves).

import { G, input, key, ROOM, DOOR, clamp, angDiff, dist, shake, hitstop, rand, TAU } from './state.js';
import { playerSprites, S, OUT, CRYSTALS } from './sprites.js';
import { spark, addText, ring, dust, banner } from './fx.js';
import { sfx } from './sfx.js';
import { equipped, leftWeapon, rightAbility } from './weapons.js';

// ---- General feel knobs. Per-weapon numbers live in weapons.js.
export const TUNING = {
  moveSpeed: 92,
  blockMoveMult: 0.3,      // move speed while blocking
  dashSpeed: 320, dashTime: 0.16, dashCooldown: 0.45, dashIframes: 0.2,
  parryWindow: 0.2,        // seconds after raising the shield that count as a parry
  blockAngle: 1.35,        // radians either side of aim that the shield covers
  comboWindow: 0.32,       // time after a swing to continue the combo
  hurtIframes: 0.75,
  maxHp: 100,
};

export class Player {
  constructor(x, y) {
    Object.assign(this, {
      x, y, vx: 0, vy: 0, ivx: 0, ivy: 0, r: 6,
      hp: TUNING.maxHp, maxHp: TUNING.maxHp,
      face: 1, aim: 0, state: 'idle', moving: false,
      action: null, cds: {}, comboKey: null, comboStep: -1, comboTimer: 0,
      atkBuffer: 0, rmbBuffer: 0, dashBuffer: 0, shootCd: 0, bowSnap: 0,
      dashT: 0, dashCd: 0, dashDir: { x: 1, y: 0 }, iframes: 0, afterT: 0,
      blocking: false, blockT: 0, guardBreak: 0,
      walkT: 0, flash: 0, dead: false,
    });
  }
  get cx() { return this.x; }
  get cy() { return this.y - 9; }

  // Runs every frame, even during hit-stop, so button presses are never lost.
  bufferInput() {
    if (input.lmbPressed) this.atkBuffer = 0.2;
    if (input.rmbPressed) this.rmbBuffer = 0.2;
    if (input.pressed.has('Space')) this.dashBuffer = 0.12;
  }

  update(dt) {
    if (this.dead) return;
    const m = G.mouse;
    this.aim = Math.atan2(m.y - this.cy, m.x - this.cx);

    for (const k of ['iframes', 'dashCd', 'comboTimer', 'atkBuffer', 'rmbBuffer', 'dashBuffer', 'flash', 'guardBreak', 'shootCd', 'bowSnap'])
      this[k] = Math.max(0, this[k] - dt);
    for (const k in this.cds) this.cds[k] = Math.max(0, this.cds[k] - dt);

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
      const dx = ml ? mx : Math.cos(this.aim), dy = ml ? my : Math.sin(this.aim);
      this.dashDir = { x: dx, y: dy };
      this.state = 'dash'; this.action = null; this.blocking = false;
      this.dashT = TUNING.dashTime; this.dashCd = TUNING.dashCooldown;
      this.iframes = Math.max(this.iframes, TUNING.dashIframes);
      this.ivx = this.ivy = 0;
      sfx.dash(); dust(this.x, this.y, 6);
    }

    if (this.state === 'dash') {
      this.dashT -= dt;
      this.vx = this.dashDir.x * TUNING.dashSpeed;
      this.vy = this.dashDir.y * TUNING.dashSpeed;
      this.trail(dt);
      if (Math.abs(this.dashDir.x) > 0.1) this.face = this.dashDir.x > 0 ? 1 : -1;
      if (this.dashT <= 0) { this.state = 'idle'; this.vx *= 0.3; this.vy *= 0.3; }
    } else {
      if (this.action) this.updateAction(dt);
      if (!this.action && this.guardBreak <= 0) this.chooseAction(dt);
      else if (!this.action) this.blocking = false;

      const a = this.action;
      if (a && a.kind === 'lunge') {
        this.vx = Math.cos(a.angle) * a.ab.speed;
        this.vy = Math.sin(a.angle) * a.ab.speed;
      } else {
        let spd = TUNING.moveSpeed;
        if (this.blocking) spd *= TUNING.blockMoveMult;
        if (a) {
          if (a.kind === 'charge') spd *= a.ab.moveMult;
          else if (a.kind === 'shoot') spd *= a.t < a.dur ? 0 : 0.6;
          else spd = 0; // swings & recovery: feet planted
        }
        if (this.guardBreak > 0) spd = 0;
        const acc = 1 - Math.exp(-20 * dt);
        this.vx += (mx * spd - this.vx) * acc;
        this.vy += (my * spd - this.vy) * acc;
      }
      const faceAng = a && a.kind === 'swing' ? a.angle : this.aim;
      this.face = Math.cos(faceAng) >= 0 ? 1 : -1;
    }

    if (this.moving) this.walkT += dt;
    this.x += (this.vx + this.ivx) * dt;
    this.y += (this.vy + this.ivy) * dt;
    const decay = Math.exp(-12 * dt);
    this.ivx *= decay; this.ivy *= decay;

    // Walls (the open door lets you walk north out of the room)
    const inDoor = G.doorOpen >= 1 && Math.abs(this.x - DOOR.x) < DOOR.w / 2 - 6;
    this.x = clamp(this.x, ROOM.x0 + this.r, ROOM.x1 - this.r);
    this.y = clamp(this.y, inDoor ? 30 : ROOM.y0, ROOM.y1);
  }

  trail(dt) {
    this.afterT -= dt;
    if (this.afterT <= 0) { this.afterT = 0.025; G.afterimages.push({ x: this.x, y: this.y, face: this.face, life: 0.18 }); }
  }

  // ---------------- choosing what to do with the buttons
  chooseAction(dt) {
    const R = rightAbility();
    const rType = R ? R.ab.type : null;

    if (rType === 'block' && input.rmb && this.atkBuffer <= 0) {
      if (!this.blocking) { this.blocking = true; this.blockT = 0; }
      this.blockT += dt;
      return;
    }
    this.blocking = false;

    if (R) {
      const cdKey = R.w.key + ':' + R.slot;
      const ready = !this.cds[cdKey];
      if (rType === 'charge' && input.rmb) { this.startCharge(R); return; }
      if (this.rmbBuffer > 0 && ready && rType === 'spin') {
        this.rmbBuffer = 0; this.cds[cdKey] = R.ab.cd;
        this.startSwing(R.ab.swing, R.w, R.slot, 'alt');
        return;
      }
      if (this.rmbBuffer > 0 && ready && rType === 'lunge') {
        this.rmbBuffer = 0; this.cds[cdKey] = R.ab.cd;
        this.startLunge(R);
        return;
      }
    }

    if (this.atkBuffer > 0 || (input.lmb && !input.rmb)) this.startPrimary();
  }

  startPrimary() {
    const { w, slot } = leftWeapon();
    const p = w.primary;
    if (!p) return;
    if (p.type === 'combo') {
      const step = this.comboTimer > 0 && this.comboKey === w.key ? (this.comboStep + 1) % p.swings.length : 0;
      this.comboKey = w.key; this.comboStep = step;
      this.startSwing(p.swings[step], w, slot, 'primary', step, p.swings.length);
    } else if (p.type === 'shoot') {
      if (this.shootCd > 0) return;
      this.atkBuffer = 0;
      this.shootCd = p.rate;
      this.vx = this.vy = 0;
      this.fireArrow({ dmg: p.dmg, speed: p.speed, kb: p.kb, pierce: 1 });
      this.action = { kind: 'shoot', t: 0, dur: p.root, w, slot, angle: this.aim };
    }
  }

  startSwing(def, w, slot, src, step = 0, n = 1) {
    const dir = def.pose === 'smash' ? (Math.cos(this.aim) >= 0 ? 1 : -1) : def.dir;
    this.action = { kind: 'swing', def, w, slot, src, step, n, t: 0, angle: this.aim, dir, hit: new Set(), active: false, landed: false, smashed: false };
    this.blocking = false;
    this.atkBuffer = 0;
    this.vx = this.vy = 0; // plant your feet
  }

  startLunge(R) {
    this.action = { kind: 'lunge', t: 0, ab: R.ab, w: R.w, slot: R.slot, angle: this.aim, hit: new Set() };
    this.iframes = Math.max(this.iframes, R.ab.dur);
    this.ivx = this.ivy = 0;
    sfx.dash(); sfx.swing(false);
  }

  startCharge(R) {
    this.action = { kind: 'charge', t: 0, ab: R.ab, w: R.w, slot: R.slot, full: false };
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
      case 'lunge': {
        this.trail(dt);
        for (const e of G.enemies) {
          if (e.dead || a.hit.has(e)) continue;
          if (dist(this.cx, this.cy, e.x, e.y - e.z - e.h / 2) < e.r + 10) {
            a.hit.add(e);
            e.hurt(a.ab.dmg, Math.cos(a.angle), Math.sin(a.angle), a.ab.kb, true);
            G.impacts.push({ x: e.x, y: e.y - e.z - e.h / 2, ang: a.angle + 1.2, t: 0, life: 0.12, big: false });
            hitstop(0.05); shake(0.8); sfx.hit(false);
          }
        }
        if (a.t >= a.ab.dur) { this.vx *= 0.2; this.vy *= 0.2; this.action = { kind: 'recover', t: 0, dur: 0.12, slot: a.slot, w: a.w }; }
        return;
      }
      case 'charge': {
        const k = Math.min(1, a.t / a.ab.max);
        const c = CRYSTALS[G.crystal];
        if (k >= 1 && !a.full) {
          a.full = true;
          sfx.chargeFull();
          ring(this.x, this.y, '#ffffff', 2, 18, 0.25);
          spark(this.cx, this.cy, 4, c.light, 10, 80);
        }
        if (!a.full && Math.random() < 0.5) {
          const ang = rand(0, TAU);
          G.particles.push({ x: this.x + Math.cos(ang) * 14, y: this.y + Math.sin(ang) * 8, z: 9, vx: -Math.cos(ang) * 50, vy: -Math.sin(ang) * 30, vz: 0, grav: 0, life: 0.25, max: 0.25, color: c.light, size: 1 });
        }
        if (!input.rmb) {
          const kk = Math.max(0.25, k);
          this.action = null;
          if (a.ab.release === 'swing') this.startSwing(a.ab.make(kk), a.w, a.slot, 'alt');
          else {
            this.fireArrow(a.ab.make(kk));
            this.action = { kind: 'shoot', t: 0, dur: 0.18, w: a.w, slot: a.slot, angle: this.aim };
          }
        }
        return;
      }
      case 'shoot':
        if (a.t >= Math.max(a.dur, 0.12)) this.action = null;
        return;
      case 'recover':
        if (a.t >= a.dur) this.action = null;
        return;
    }
  }

  updateSwing(a) {
    const d = a.def;
    if (!a.active && a.t >= d.wind) {
      a.active = true;
      this.ivx += Math.cos(a.angle) * d.lunge;
      this.ivy += Math.sin(a.angle) * d.lunge * 0.8;
      sfx.swing(d.big);
      if (d.big) dust(this.x, this.y, 4);
      if (d.fx) {
        const { from, to } = this.swingRange(a);
        G.slashes.push({ owner: this, from, to, R: d.fx, w: d.fxW, t: 0, active: d.active, life: d.active + (d.big ? 0.18 : 0.13), big: !!d.big });
      }
    }
    if (d.hitAt === 'end') {
      if (!a.smashed && a.t >= d.wind + d.active) { a.smashed = true; this.smash(a); }
    } else if (a.active && a.t <= d.wind + d.active) this.checkHits(a);

    const end = d.wind + d.active + d.recover;
    const isLast = a.step === a.n - 1;
    // Buffered click during recovery chains straight into the next combo swing.
    if (a.src === 'primary' && this.atkBuffer > 0 && !isLast && a.t >= d.wind + d.active + d.recover * 0.35) {
      this.comboTimer = TUNING.comboWindow;
      this.action = null;
      this.startPrimary();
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
    sfx.hit(d.big);
  }

  checkHits(a) {
    const d = a.def, px = this.cx, py = this.cy;
    let landed = false;
    for (const e of G.enemies) {
      if (e.dead || a.hit.has(e)) continue;
      const ex = e.x, ey = e.y - e.z - e.h / 2;
      const dd = dist(px, py, ex, ey);
      if (dd > d.range + e.r) continue;
      const ang = Math.atan2(ey - py, ex - px);
      if (!d.spin && dd > e.r + 4 && Math.abs(angDiff(a.angle, ang)) > d.arc) continue;
      a.hit.add(e);
      e.hurt(d.dmg, Math.cos(ang), Math.sin(ang), d.kb, d.big, d.stun);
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
    spark(cx, cy, 0, '#cfc6e0', 8, 110);
    G.impacts.push({ x: cx, y: cy - 2, ang: 0, t: 0, life: 0.14, big: true });
    let landed = false;
    for (const e of G.enemies) {
      if (e.dead) continue;
      const R = d.aoe + e.r, ex = (e.x - cx) / R, ey = (e.y - cy) / (R * 0.7);
      if (ex * ex + ey * ey > 1) continue;
      let nx = e.x - cx, ny = e.y - cy, l = Math.hypot(nx, ny);
      if (l < 2) { nx = Math.cos(a.angle); ny = Math.sin(a.angle); l = 1; }
      e.hurt(d.dmg, nx / l, ny / l, d.kb, true, d.stun);
      landed = true;
    }
    for (const b of G.projectiles) {
      if (b.owner === 'enemy' && dist(b.x, b.y, cx, cy) < d.aoe + 4) { b.dead = true; spark(b.x, b.y, b.z, '#ffffff', 5, 80); }
    }
    sfx.slam();
    shake(landed ? d.shake : d.shake * 0.5);
    if (landed) { hitstop(d.hitstop); G.kickX += Math.cos(a.angle) * d.kick; G.kickY += Math.sin(a.angle) * d.kick; }
  }

  fireArrow(o) {
    const a = this.aim, c = CRYSTALS[G.crystal];
    G.projectiles.push({
      kind: 'arrow', x: this.x + Math.cos(a) * 8, y: this.y + Math.sin(a) * 6, z: 9,
      vx: Math.cos(a) * o.speed, vy: Math.sin(a) * o.speed, r: o.power ? 4 : 3,
      dmg: o.dmg, kb: o.kb, owner: 'player', life: 1.4, color: o.power ? c.light : '#e8dcc0',
      pierce: o.pierce || 1, hitSet: new Set(), power: !!o.power,
    });
    this.bowSnap = 0.12;
    this.ivx -= Math.cos(a) * (o.power ? 60 : 15);
    this.ivy -= Math.sin(a) * (o.power ? 60 : 15);
    sfx.bow(o.power);
    if (o.power) { shake(1.5); spark(this.cx + Math.cos(a) * 10, this.cy + Math.sin(a) * 8, 0, c.light, 10, 100); }
  }

  // Called by enemies. Returns 'miss' | 'parry' | 'block' | 'break' | 'hit'.
  hurt(dmg, sx, sy, opts = {}) {
    if (this.dead || this.iframes > 0 || this.state === 'dash') return 'miss';
    const away = Math.atan2(this.cy - sy, this.cx - sx);

    if (this.blocking) {
      const a = Math.atan2(sy - this.cy, sx - this.cx);
      if (Math.abs(angDiff(this.aim, a)) < TUNING.blockAngle) {
        const shX = this.cx + Math.cos(this.aim) * 10, shY = this.cy + Math.sin(this.aim) * 7;
        if (this.blockT < TUNING.parryWindow) {
          hitstop(0.13); shake(2.5); sfx.parry();
          ring(shX, shY + 6, '#ffffff', 2, 26, 0.3);
          spark(shX, shY, 0, '#fff8c0', 16, 150);
          addText(shX, shY - 14, 'PARRY!', '#fff8b0', true);
          this.iframes = 0.25;
          return 'parry';
        }
        if (opts.heavy) {
          this.guardBreak = 0.55; this.blocking = false;
          this.ivx += Math.cos(away) * 200; this.ivy += Math.sin(away) * 200;
          shake(3); hitstop(0.06); sfx.guardBreak();
          addText(this.cx, this.cy - 14, 'GUARD BREAK', '#ff9d5c');
          spark(shX, shY, 0, '#ffb070', 10, 120);
          return 'break';
        }
        this.ivx += Math.cos(away) * 90; this.ivy += Math.sin(away) * 90;
        spark(shX, shY, 0, '#ffe7a0', 8, 110);
        shake(1); hitstop(0.04); sfx.block();
        return 'block';
      }
    }

    this.hp -= dmg;
    this.iframes = TUNING.hurtIframes;
    this.flash = 0.1;
    this.action = null;
    this.ivx += Math.cos(away) * 170; this.ivy += Math.sin(away) * 170;
    shake(4); hitstop(0.09); sfx.hurt();
    G.vignette = 1;
    addText(this.cx, this.cy - 12, dmg, '#ff5c6c');
    spark(this.cx, this.y, 8, CRYSTALS[G.crystal].mid, 8, 100);
    if (this.hp <= 0) this.die();
    return 'hit';
  }

  die() {
    this.hp = 0;
    this.dead = true;
    const c = CRYSTALS[G.crystal];
    spark(this.x, this.y, 8, c.mid, 30, 170, 0.9);
    spark(this.x, this.y, 8, '#857d97', 20, 140, 0.9);
    ring(this.x, this.y, c.light, 4, 50, 0.6);
    shake(6); hitstop(0.25); sfx.death();
    G.state = 'dead';
    banner('SHATTERED', 'red');
    setTimeout(() => document.getElementById('dead').classList.add('show'), 900);
  }

  heal(n) {
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + n);
    if (this.hp > before) addText(this.cx, this.cy - 14, '+' + Math.round(this.hp - before), '#7dff9a');
  }

  // ---------------- drawing
  bob() {
    if (this.moving && this.state !== 'dash') return -Math.round(Math.abs(Math.sin(this.walkT * 11)) * 1.5);
    return 0;
  }

  // Where a weapon in `slot` is and how it's angled right now.
  weaponPose(w, slot) {
    const bob = this.bob(), a = this.action;
    const mine = a && a.slot === slot && a.w === w;
    if (mine && a.kind === 'swing') {
      const d = a.def, { from, to } = this.swingRange(a);
      let ang;
      if (a.t < d.wind) ang = from - a.dir * (d.big ? 0.6 : 0.4) * Math.sin((a.t / d.wind) * Math.PI / 2);
      else ang = from + (to - from) * (1 - Math.pow(1 - Math.min(1, (a.t - d.wind) / d.active), 3));
      return { ang, hx: this.cx + Math.cos(ang) * 4, hy: this.cy + Math.sin(ang) * 3, behind: Math.sin(ang) < -0.35 };
    }
    if (mine && a.kind === 'lunge') return { ang: a.angle, hx: this.cx + Math.cos(a.angle) * 7, hy: this.cy + Math.sin(a.angle) * 5 };
    if (mine && a.kind === 'charge') {
      const k = Math.min(1, a.t / a.ab.max), jit = a.full ? rand(-0.5, 0.5) : 0;
      if (w.key === 'hammer') return { ang: -Math.PI / 2 - this.face * (0.3 + 0.3 * k), hx: this.x + this.face * 2 + jit, hy: this.y - 14 + bob, behind: true };
      if (w.key === 'greatsword') { const ang = this.aim + Math.PI - this.face * 0.6; return { ang, hx: this.cx - Math.cos(this.aim) * 2 + jit, hy: this.cy + 1, behind: Math.sin(ang) < 0 }; }
    }
    if (w.idle === 'aim' || (mine && (a.kind === 'shoot' || a.kind === 'charge'))) {
      return { ang: this.aim, hx: this.cx + Math.cos(this.aim) * 5, hy: this.cy + Math.sin(this.aim) * 4 + 1, behind: Math.sin(this.aim) < -0.35 };
    }
    if (w.idle === 'shoulder') return { ang: -Math.PI / 2 - this.face * 0.75, hx: this.x + this.face * 4, hy: this.y - 7 + bob, behind: true };
    if (slot === 'off') return { ang: -Math.PI / 2 - this.face * 0.45, hx: this.x - this.face * 7, hy: this.y - 7 + bob };
    return { ang: -Math.PI / 2 + this.face * 0.55, hx: this.x + this.face * 6, hy: this.y - 8 + bob };
  }

  drawWeapon(ctx, w, pose) {
    const spr = S.weapons[w.sprite];
    if (!spr) return;
    ctx.save();
    ctx.translate(Math.round(pose.hx), Math.round(pose.hy));
    ctx.rotate(pose.ang);
    ctx.drawImage(spr.img, -spr.px, -spr.py);
    if (w.key === 'bow') this.drawBowString(ctx);
    ctx.restore();
  }

  drawBowString(ctx) {
    const a = this.action;
    const charging = a && a.kind === 'charge';
    const k = charging ? Math.min(1, a.t / a.ab.max) : 0;
    const pull = charging ? 1 + k * 5 : 0;
    ctx.strokeStyle = '#efe6d2'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0.5, -7.5); ctx.lineTo(0.5 - pull, 0.5); ctx.lineTo(0.5, 8.5); ctx.stroke();
    if (charging || (this.shootCd <= 0.12 && this.bowSnap <= 0)) { // nocked arrow
      const x0 = Math.round(-pull);
      ctx.fillStyle = '#c9a26b'; ctx.fillRect(x0, 0, 11, 1);
      ctx.fillStyle = '#dfe2ee'; ctx.fillRect(x0 + 11, -1, 2, 3); ctx.fillRect(x0 + 13, 0, 1, 1);
      ctx.fillStyle = CRYSTALS[G.crystal].mid; ctx.fillRect(x0 - 1, -1, 2, 1); ctx.fillRect(x0 - 1, 1, 2, 1);
      if (charging && a.full) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x0 + 13, 0, 1, 1); }
    }
  }

  drawShield(ctx, sp, bob) {
    if (this.blocking) {
      // Big shield held up in front, with a "pop" when raised. Glows white during the parry window.
      const sx = Math.round(this.cx + Math.cos(this.aim) * 8);
      const sy = Math.round(this.cy + Math.sin(this.aim) * 5 + 2);
      const pop = this.blockT < 0.09 ? 1.35 - (this.blockT / 0.09) * 0.35 : 1;
      const big = sp.bigShield;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(pop, pop);
      if (this.blockT < TUNING.parryWindow) {
        for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(sp.bigShieldWhite, -Math.floor(big.width / 2) + ox, -Math.floor(big.height / 2) + oy);
      }
      ctx.drawImage(big, -Math.floor(big.width / 2), -Math.floor(big.height / 2));
      ctx.restore();
      return;
    }
    // Not blocking: small shield held in the off hand, in front of the body.
    ctx.save();
    ctx.translate(Math.round(this.x - this.face * 8), Math.round(this.y - 6 + bob));
    if (this.guardBreak > 0) ctx.rotate(this.face * -0.8);
    ctx.drawImage(sp.shield, -4, -5);
    ctx.restore();
  }

  draw(ctx) {
    if (this.dead) return;
    const sp = playerSprites(G.crystal);
    const x = Math.round(this.x), y = Math.round(this.y), bob = this.bob();
    const a = this.action;
    const blink = this.iframes > 0 && this.flash <= 0 && this.state !== 'dash' && !(a && a.kind === 'lunge') && Math.floor(G.t * 24) % 2 === 0;

    ctx.save();
    if (blink) ctx.globalAlpha = 0.45;

    // Build the list of held items with their poses, then draw back-to-front.
    const held = [];
    for (const slot of ['main', 'off']) {
      const w = equipped(slot);
      if (!w) continue;
      if (w.key === 'shield') {
        const front = !this.blocking || Math.sin(this.aim) > -0.35;
        held.push({ behind: !front, draw: () => this.drawShield(ctx, sp, bob) });
      } else {
        const pose = this.weaponPose(w, slot);
        held.push({ behind: !!pose.behind, draw: () => this.drawWeapon(ctx, w, pose) });
      }
    }
    for (const h of held) if (h.behind) h.draw();

    // feet
    const fo = this.moving && this.state !== 'dash' ? (Math.sin(this.walkT * 11) > 0 ? 1 : 0) : 0;
    for (const [fx, off] of [[-5, fo], [1, 1 - fo]]) {
      ctx.fillStyle = OUT; ctx.fillRect(x + fx, y - 3 - off, 4, 3);
      ctx.fillStyle = '#4a4458'; ctx.fillRect(x + fx + 1, y - 3 - off, 2, 2);
    }

    // body (squash & stretch)
    const fullCharge = a && a.kind === 'charge' && a.full && Math.floor(G.t * 16) % 2 === 0;
    const img = this.flash > 0 || fullCharge ? sp.white : sp.body;
    ctx.save();
    ctx.translate(x, y - 2 + bob);
    if (this.face < 0) ctx.scale(-1, 1);
    let sx = 1, sy = 1;
    if (this.state === 'dash' || (a && a.kind === 'lunge')) { sx = 1.15; sy = 0.85; }
    else if (a && a.kind === 'swing') {
      const d = a.def, m = d.big ? 1.6 : 1;
      if (a.t < d.wind) { const k = a.t / d.wind; sx = 1 + 0.07 * k * m; sy = 1 - 0.06 * k * m; }
      else if (a.t < d.wind + d.active + 0.06) { sx = 0.95; sy = 1.06; }
    } else if (a && a.kind === 'charge') { const k = Math.min(1, a.t / a.ab.max); sx = 1 + 0.06 * k; sy = 1 - 0.06 * k; }
    else if (this.blocking) { sx = 1.06; sy = 0.94; }
    ctx.scale(sx, sy);
    ctx.drawImage(img, -8, -15);
    ctx.restore();

    for (const h of held) if (!h.behind) h.draw();

    // charge meter
    if (a && a.kind === 'charge') {
      const k = Math.min(1, a.t / a.ab.max), w = 14, bx = x - 7, by = y - 25;
      ctx.globalAlpha = 1;
      ctx.fillStyle = OUT; ctx.fillRect(bx - 1, by - 1, w + 2, 4);
      ctx.fillStyle = '#2a2438'; ctx.fillRect(bx, by, w, 2);
      ctx.fillStyle = a.full ? '#ffffff' : CRYSTALS[G.crystal].light; ctx.fillRect(bx, by, Math.round(w * k), 2);
    }
    ctx.restore();
  }

  drawAfterimages(ctx) {
    const sp = playerSprites(G.crystal);
    for (const a of G.afterimages) {
      ctx.save();
      ctx.globalAlpha = (a.life / 0.18) * 0.5;
      ctx.translate(Math.round(a.x), Math.round(a.y) - 2);
      if (a.face < 0) ctx.scale(-1, 1);
      ctx.drawImage(sp.tint, -8, -15);
      ctx.restore();
    }
  }
}
