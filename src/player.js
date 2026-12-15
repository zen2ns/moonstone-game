// The Geodling: movement, dash, sword combo (left click) and shield block/parry (right click).

import { G, input, key, ROOM, DOOR, clamp, angDiff, dist, shake, hitstop, rand, TAU } from './state.js';
import { playerSprites, S, OUT, CRYSTALS } from './sprites.js';
import { spark, addText, ring, dust, banner } from './fx.js';
import { sfx } from './sfx.js';

// ---- Tuning knobs. Change these numbers to change how combat feels.
export const TUNING = {
  moveSpeed: 92,
  blockMoveMult: 0.3,      // move speed while blocking
  attackMoveMult: 0,       // move speed while swinging (0 = you plant your feet to attack)
  dashSpeed: 320, dashTime: 0.16, dashCooldown: 0.45, dashIframes: 0.2,
  parryWindow: 0.2,        // seconds after raising the shield that count as a parry
  blockAngle: 1.35,        // radians either side of aim that the shield covers
  comboWindow: 0.32,       // time after a swing to continue the combo
  hurtIframes: 0.75,
  maxHp: 100,
};

// The 3-hit sword combo: slash, backslash, big finisher.
// wind = anticipation before the strike, active = the swing itself, recover = follow-through.
// hitstop = how long the game freezes when you connect (a big part of "weight").
// lunge = how far each swing steps you forward (light sword: barely; save big lunges for heavy weapons).
// fx = radius of the slash crescent (matches the blade length), fxW = its thickness.
export const SWINGS = [
  { wind: 0.05, active: 0.06, recover: 0.12, arc: 1.3,  range: 26, dmg: 10, kb: 150, lunge: 30, hitstop: 0.045, kick: 1.5, fx: 19, fxW: 8,  dir: 1 },
  { wind: 0.05, active: 0.06, recover: 0.12, arc: 1.3,  range: 26, dmg: 10, kb: 150, lunge: 30, hitstop: 0.045, kick: 1.5, fx: 19, fxW: 8,  dir: -1 },
  { wind: 0.1,  active: 0.07, recover: 0.2,  arc: 1.8,  range: 30, dmg: 20, kb: 260, lunge: 55, hitstop: 0.08,  kick: 3.5, fx: 20, fxW: 11, dir: 1, big: true },
];

export class Player {
  constructor(x, y) {
    Object.assign(this, {
      x, y, vx: 0, vy: 0, ivx: 0, ivy: 0, r: 6,
      hp: TUNING.maxHp, maxHp: TUNING.maxHp,
      face: 1, aim: 0, state: 'idle', moving: false,
      swing: null, comboStep: -1, comboTimer: 0, atkBuffer: 0, dashBuffer: 0,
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
    if (input.pressed.has('Space')) this.dashBuffer = 0.12;
  }

  update(dt) {
    if (this.dead) return;
    const m = G.mouse;
    this.aim = Math.atan2(m.y - this.cy, m.x - this.cx);

    for (const k of ['iframes', 'dashCd', 'comboTimer', 'atkBuffer', 'dashBuffer', 'flash', 'guardBreak'])
      this[k] = Math.max(0, this[k] - dt);

    let mx = 0, my = 0;
    if (key('KeyA', 'ArrowLeft')) mx -= 1;
    if (key('KeyD', 'ArrowRight')) mx += 1;
    if (key('KeyW', 'ArrowUp')) my -= 1;
    if (key('KeyS', 'ArrowDown')) my += 1;
    const ml = Math.hypot(mx, my);
    if (ml) { mx /= ml; my /= ml; }
    this.moving = ml > 0;

    // --- Dash (cancels attacks and blocking)
    if (this.dashBuffer > 0 && this.dashCd <= 0 && this.state !== 'dash' && this.guardBreak <= 0) {
      this.dashBuffer = 0;
      const dx = ml ? mx : Math.cos(this.aim), dy = ml ? my : Math.sin(this.aim);
      this.dashDir = { x: dx, y: dy };
      this.state = 'dash'; this.swing = null; this.blocking = false;
      this.dashT = TUNING.dashTime; this.dashCd = TUNING.dashCooldown;
      this.iframes = Math.max(this.iframes, TUNING.dashIframes);
      this.ivx = this.ivy = 0;
      sfx.dash(); dust(this.x, this.y, 6);
    }

    if (this.state === 'dash') {
      this.dashT -= dt;
      this.vx = this.dashDir.x * TUNING.dashSpeed;
      this.vy = this.dashDir.y * TUNING.dashSpeed;
      this.afterT -= dt;
      if (this.afterT <= 0) { this.afterT = 0.025; G.afterimages.push({ x: this.x, y: this.y, face: this.face, life: 0.18 }); }
      if (Math.abs(this.dashDir.x) > 0.1) this.face = this.dashDir.x > 0 ? 1 : -1;
      if (this.dashT <= 0) { this.state = 'idle'; this.vx *= 0.3; this.vy *= 0.3; }
    } else {
      if (this.state === 'attack') this.updateSwing(dt);

      if (this.state !== 'attack') {
        const wantBlock = input.rmb && this.guardBreak <= 0;
        if (wantBlock) {
          if (!this.blocking) { this.blocking = true; this.blockT = 0; }
          this.blockT += dt;
        } else this.blocking = false;

        if (this.guardBreak <= 0 && (this.atkBuffer > 0 || (input.lmb && !input.rmb))) this.startSwing();
      }

      let spd = TUNING.moveSpeed;
      if (this.blocking) spd *= TUNING.blockMoveMult;
      if (this.state === 'attack') spd *= TUNING.attackMoveMult;
      if (this.guardBreak > 0) spd = 0;
      const acc = 1 - Math.exp(-20 * dt);
      this.vx += (mx * spd - this.vx) * acc;
      this.vy += (my * spd - this.vy) * acc;

      this.face = this.state === 'attack'
        ? (Math.cos(this.swing.angle) >= 0 ? 1 : -1)
        : (Math.cos(this.aim) >= 0 ? 1 : -1);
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

  startSwing() {
    const step = this.comboTimer > 0 ? (this.comboStep + 1) % SWINGS.length : 0;
    this.swing = { def: SWINGS[step], step, t: 0, angle: this.aim, hit: new Set(), active: false };
    this.state = 'attack';
    this.blocking = false;
    this.comboStep = step;
    this.atkBuffer = 0;
    this.vx = this.vy = 0; // plant your feet
  }

  updateSwing(dt) {
    const s = this.swing, d = s.def;
    s.t += dt;
    if (!s.active && s.t >= d.wind) {
      s.active = true;
      this.ivx += Math.cos(s.angle) * d.lunge;
      this.ivy += Math.sin(s.angle) * d.lunge * 0.8;
      sfx.swing(d.big);
      if (d.big) dust(this.x, this.y, 4);
      G.slashes.push({
        owner: this, angle: s.angle, arc: d.arc, dir: d.dir, R: d.fx, w: d.fxW,
        t: 0, active: d.active, life: d.active + (d.big ? 0.18 : 0.13), big: !!d.big,
      });
    }
    if (s.active && s.t <= d.wind + d.active) this.checkHits();

    const end = d.wind + d.active + d.recover;
    const isLast = s.step === SWINGS.length - 1;
    // Buffered click during recovery chains straight into the next swing (snappy combos).
    if (this.atkBuffer > 0 && !isLast && s.t >= d.wind + d.active + d.recover * 0.35) {
      this.comboTimer = TUNING.comboWindow;
      this.startSwing();
      return;
    }
    if (s.t >= end) {
      this.state = 'idle';
      this.swing = null;
      this.comboTimer = isLast ? 0 : TUNING.comboWindow;
    }
  }

  checkHits() {
    const s = this.swing, d = s.def;
    const px = this.cx, py = this.cy;
    let landed = false;
    for (const e of G.enemies) {
      if (e.dead || s.hit.has(e)) continue;
      const ex = e.x, ey = e.y - e.z - e.h / 2;
      const dd = dist(px, py, ex, ey);
      if (dd > d.range + e.r) continue;
      const a = Math.atan2(ey - py, ex - px);
      if (dd > e.r + 4 && Math.abs(angDiff(s.angle, a)) > d.arc) continue;
      s.hit.add(e);
      e.hurt(d.dmg, Math.cos(a), Math.sin(a), d.kb, d.big);
      G.impacts.push({ x: ex, y: ey, ang: s.angle + d.dir * 0.9, t: 0, life: d.big ? 0.16 : 0.11, big: !!d.big });
      landed = true;
    }
    // Slashing enemy shots destroys them; the finisher knocks them back as your own.
    for (const b of G.projectiles) {
      if (b.owner !== 'enemy' || b.dead) continue;
      const by = b.y - b.z;
      const dd = dist(px, py, b.x, by);
      if (dd > d.range + 3) continue;
      if (Math.abs(angDiff(s.angle, Math.atan2(by - py, b.x - px))) > d.arc) continue;
      if (d.big) {
        const sp = Math.hypot(b.vx, b.vy) * 1.8;
        b.owner = 'player'; b.vx = Math.cos(s.angle) * sp; b.vy = Math.sin(s.angle) * sp;
        b.dmg = Math.round(b.dmg * 2); b.color = CRYSTALS[G.crystal].light; b.life = 3;
      } else {
        b.dead = true;
      }
      spark(b.x, b.y, b.z, '#ffffff', 6, 90);
      landed = true;
    }
    if (landed && !s.landed) {
      s.landed = true;
      hitstop(d.hitstop);
      shake(d.big ? 4 : 2);
      G.kickX += Math.cos(s.angle) * d.kick;
      G.kickY += Math.sin(s.angle) * d.kick;
      sfx.hit(d.big);
    }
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
          hitstop(0.13); shake(4); sfx.parry();
          ring(shX, shY + 6, '#ffffff', 2, 26, 0.3);
          spark(shX, shY, 0, '#fff8c0', 16, 150);
          addText(shX, shY - 14, 'PARRY!', '#fff8b0', true);
          this.iframes = 0.25;
          return 'parry';
        }
        if (opts.heavy) {
          this.guardBreak = 0.55; this.blocking = false;
          this.ivx += Math.cos(away) * 200; this.ivy += Math.sin(away) * 200;
          shake(5); hitstop(0.06); sfx.guardBreak();
          addText(this.cx, this.cy - 14, 'GUARD BREAK', '#ff9d5c');
          spark(shX, shY, 0, '#ffb070', 10, 120);
          return 'break';
        }
        this.ivx += Math.cos(away) * 90; this.ivy += Math.sin(away) * 90;
        spark(shX, shY, 0, '#ffe7a0', 8, 110);
        shake(2); hitstop(0.04); sfx.block();
        return 'block';
      }
    }

    this.hp -= dmg;
    this.iframes = TUNING.hurtIframes;
    this.flash = 0.1;
    this.swing = null; if (this.state === 'attack') this.state = 'idle';
    this.ivx += Math.cos(away) * 170; this.ivy += Math.sin(away) * 170;
    shake(6); hitstop(0.09); sfx.hurt();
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
    shake(10); hitstop(0.25); sfx.death();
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
  swordPose() {
    const s = this.swing;
    if (!s) {
      return { ang: -Math.PI / 2 + this.face * 0.55, hx: this.x + this.face * 6, hy: this.y - 8 + this.bob() };
    }
    const d = s.def;
    const from = s.angle - d.dir * d.arc, to = s.angle + d.dir * d.arc;
    let ang;
    if (s.t < d.wind) ang = from - d.dir * (d.big ? 0.8 : 0.5) * Math.sin((s.t / d.wind) * Math.PI / 2);
    else {
      const p = Math.min(1, (s.t - d.wind) / d.active);
      ang = from + (to - from) * (1 - Math.pow(1 - p, 3));
    }
    return { ang, hx: this.cx + Math.cos(ang) * 4, hy: this.cy + Math.sin(ang) * 3, from, to };
  }

  bob() {
    if (this.moving && this.state !== 'dash') return -Math.round(Math.abs(Math.sin(this.walkT * 11)) * 1.5);
    return 0;
  }

  draw(ctx) {
    if (this.dead) return;
    const sp = playerSprites(G.crystal);
    const c = CRYSTALS[G.crystal];
    const x = Math.round(this.x), y = Math.round(this.y), bob = this.bob();
    const blink = this.iframes > 0 && this.flash <= 0 && this.state !== 'dash' && Math.floor(G.t * 24) % 2 === 0;

    ctx.save();
    if (blink) ctx.globalAlpha = 0.45;

    const sword = this.swordPose();
    const swordBehind = Math.sin(sword.ang) < -0.35 && this.swing;
    const shieldFront = this.blocking && Math.sin(this.aim) > -0.35;

    const drawSword = () => {
      ctx.save();
      ctx.translate(Math.round(sword.hx), Math.round(sword.hy));
      ctx.rotate(sword.ang);
      ctx.drawImage(S.sword, -1, -3);
      ctx.restore();
    };
    const drawShield = () => {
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
          const o = sp.bigShieldWhite;
          for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(o, -Math.floor(big.width / 2) + ox, -Math.floor(big.height / 2) + oy);
        }
        ctx.drawImage(big, -Math.floor(big.width / 2), -Math.floor(big.height / 2));
        ctx.restore();
        return;
      }
      // Not blocking: small shield held in the off hand, in front of the body.
      const sx = this.x - this.face * 8, sy = this.y - 6 + bob;
      ctx.save();
      ctx.translate(Math.round(sx), Math.round(sy));
      if (this.guardBreak > 0) ctx.rotate(this.face * -0.8);
      ctx.drawImage(sp.shield, -4, -5);
      ctx.restore();
    };

    // (idle shield is drawn in front of the body, below)
    if (swordBehind) drawSword();
    if (this.blocking && !shieldFront) drawShield();

    // feet
    const fo = this.moving && this.state !== 'dash' ? (Math.sin(this.walkT * 11) > 0 ? 1 : 0) : 0;
    for (const [fx, off] of [[-5, fo], [1, 1 - fo]]) {
      ctx.fillStyle = OUT; ctx.fillRect(x + fx, y - 3 - off, 4, 3);
      ctx.fillStyle = '#4a4458'; ctx.fillRect(x + fx + 1, y - 3 - off, 2, 2);
    }

    // body
    const img = this.flash > 0 ? sp.white : sp.body;
    ctx.save();
    ctx.translate(x, y - 2 + bob);
    if (this.face < 0) ctx.scale(-1, 1);
    // squash & stretch: crouch on wind-up, stretch on the strike, flatten while dashing / bracing
    let sx = 1, sy = 1;
    if (this.state === 'dash') { sx = 1.15; sy = 0.85; }
    else if (this.swing) {
      const s = this.swing, d = s.def;
      if (s.t < d.wind) { const k = s.t / d.wind; sx = 1 + 0.07 * k * (d.big ? 1.6 : 1); sy = 1 - 0.06 * k * (d.big ? 1.6 : 1); }
      else if (s.t < d.wind + d.active + 0.06) { sx = 0.95; sy = 1.06; }
    } else if (this.blocking) { sx = 1.06; sy = 0.94; }
    ctx.scale(sx, sy);
    ctx.drawImage(img, -8, -15);
    ctx.restore();

    if (!swordBehind) drawSword();
    if (shieldFront || !this.blocking) drawShield();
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
