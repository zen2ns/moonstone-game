// The hooded adventurer: movement, dash, and whatever weapons are equipped (see weapons.js for each weapon's moves).

import { G, input, key, ROOM, DOOR, clamp, angDiff, dist, shake, hitstop, rand, TAU } from './state.js';
import { playerSprites, heroSprites, S, OUT, CRYSTALS } from './sprites.js';
import { spark, addText, ring, dust, banner } from './fx.js';
import { sfx } from './sfx.js';
import { equipped, buttonMap, abilityOf } from './weapons.js';
import { armorDef, armorStats, skillFor, SKILL_KEY } from './armor.js';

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
};
const SCARF = { mid: '#d8463c', dark: '#8e2630', stripe: '#f2c46a' }; // red scarf with gold stripes
const BTN = { left: { held: 'lmb', buf: 'atkBuffer' }, right: { held: 'rmb', buf: 'rmbBuffer' } };

export class Player {
  constructor(x, y) {
    Object.assign(this, {
      x, y, vx: 0, vy: 0, ivx: 0, ivy: 0, r: 8,
      hp: TUNING.maxHp, maxHp: TUNING.maxHp,
      face: 1, aim: 0, state: 'idle', moving: false,
      action: null, cds: {}, comboKey: null, comboStep: -1, comboTimer: 0,
      atkBuffer: 0, rmbBuffer: 0, dashBuffer: 0, bowSnap: 0,
      dashT: 0, dashCd: 0, dashDir: { x: 1, y: 0 }, iframes: 0, afterT: 0,
      blocking: false, blockT: 0, blockSlot: 'off', guardBreak: 0,
      walkT: 0, flash: 0, dead: false, skillCd: { helmet: 0, chest: 0, boots: 0 }, skillBuf: null, hasteT: 0, bulwarkT: 0, lookAng: 0, lastMouse: { x: 0, y: 0 }, landT: 0, dashFlash: 0,
    });
  }
  get cx() { return this.x; }
  get cy() { return this.y - 14; }

  // Runs every frame, even during hit-stop, so button presses are never lost.
  bufferInput() {
    if (input.lmbPressed) this.atkBuffer = 0.2;
    if (input.rmbPressed) this.rmbBuffer = 0.2;
    if (input.pressed.has('Space')) this.dashBuffer = 0.12;
    for (const s of ['helmet', 'chest', 'boots']) if (input.pressed.has('Key' + SKILL_KEY[s])) this.skillBuf = { slot: s, t: 0.2 };
  }

  update(dt) {
    if (this.dead) return;
    const m = G.mouse;
    this.aim = Math.atan2(m.y - this.cy, m.x - this.cx);

    for (const k of ['iframes', 'dashCd', 'comboTimer', 'atkBuffer', 'rmbBuffer', 'dashBuffer', 'flash', 'guardBreak', 'bowSnap', 'landT', 'dashFlash'])
      this[k] = Math.max(0, this[k] - dt);
    for (const k in this.cds) this.cds[k] = Math.max(0, this.cds[k] - dt);
    for (const k in this.skillCd) this.skillCd[k] = Math.max(0, this.skillCd[k] - dt);
    this.hasteT = Math.max(0, this.hasteT - dt);
    this.bulwarkT = Math.max(0, this.bulwarkT - dt);

    // Armor skills on Q / E / C
    if (this.skillBuf) {
      this.skillBuf.t -= dt;
      const sk = skillFor(this.skillBuf.slot);
      if (sk && this.skillCd[sk.slot] <= 0 && this.guardBreak <= 0) {
        sk.use(this);
        this.skillCd[sk.slot] = sk.cd;
        this.skillBuf = null;
      } else if (!sk || this.skillBuf.t <= 0) this.skillBuf = null;
    }
    if (this.hasteT > 0 && this.moving && Math.random() < 0.3) dust(this.x, this.y, 1);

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
      this.dashT = TUNING.dashTime; this.dashCd = TUNING.dashCooldown;
      this.iframes = Math.max(this.iframes, TUNING.dashIframes);
      this.ivx = this.ivy = 0;
      this.dashFlash = 0.05; this.afterT = 0;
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
      const spd = TUNING.dashSpeed * (1 - 0.55 * k * k);    // fast start, eases out
      this.vx = this.dashDir.x * spd;
      this.vy = this.dashDir.y * spd;
      this.trail(dt);
      // speed streaks
      if (Math.random() < 0.7) {
        const side = rand(-7, 7);
        G.particles.push({ x: this.x - this.dashDir.y * side, y: this.y - 8 + this.dashDir.x * side * 0.5, z: 0, vx: -this.dashDir.x * 60, vy: -this.dashDir.y * 60, vz: 0, grav: 0, life: 0.12, max: 0.12, color: CRYSTALS[G.crystal].light, size: 1 });
      }
      if (this.dashT <= 0) {
        this.state = 'idle'; this.vx *= 0.25; this.vy *= 0.25;
        this.landT = 0.12; // little skid / squash on landing
        dust(this.x, this.y, 4); sfx.skid();
      }
    } else {
      if (this.action) this.updateAction(dt);
      if (!this.action && this.guardBreak <= 0) this.chooseAction(dt);
      else if (!this.action) this.blocking = false;

      const a = this.action;
      if (a && a.kind === 'lunge') {
        this.vx = Math.cos(a.angle) * a.ab.speed;
        this.vy = Math.sin(a.angle) * a.ab.speed;
      } else {
        let spd = TUNING.moveSpeed * armorStats().speed * (this.hasteT > 0 ? 1.3 : 1);
        if (this.blocking) spd *= TUNING.blockMoveMult;
        if (a) spd = 0;                // no moving while attacking, charging or drawing the bow
        if (this.guardBreak > 0) spd = 0;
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
    if (this.afterT <= 0) { this.afterT = 0.018; G.afterimages.push({ x: this.x, y: this.y, face: this.face, back: Math.sin(this.lookAng) < -0.45, front: Math.sin(this.lookAng) > 0.6, life: 0.22 }); }
  }

  // ---------------- choosing what to do with the buttons
  chooseAction(dt) {
    const B = buttonMap();
    const btns = [['left', B.left], ['right', B.right]];

    // Shield: hold its button to block.
    for (const [btn, s] of btns) {
      const ab = abilityOf(s);
      if (ab && ab.type === 'block' && input[BTN[btn].held]) {
        if (!this.blocking) { this.blocking = true; this.blockT = 0; this.blockSlot = s.slot; }
        this.blockT += dt;
        return;
      }
    }
    this.blocking = false;

    for (const [btn, s] of btns) {
      const ab = abilityOf(s);
      if (!ab) continue;
      const held = input[BTN[btn].held], pressed = this[BTN[btn].buf] > 0;
      const otherHeld = input[BTN[btn === 'left' ? 'right' : 'left'].held];
      const cdKey = s.w.key + ':' + s.slot + ':' + s.mode;
      switch (ab.type) {
        case 'combo':
          if (pressed || (held && !otherHeld)) return this.startCombo(s, ab, btn);
          break;
        case 'shoot':
          if (pressed || held) { this[BTN[btn].buf] = 0; this.action = { kind: 'load', t: 0, dur: ab.load, ab, w: s.w, slot: s.slot, btn }; return; }
          break;
        case 'charge':
          if (held) { this.action = { kind: 'charge', t: 0, ab, w: s.w, slot: s.slot, btn, full: false }; return; }
          break;
        case 'spin':
          if (pressed && !this.cds[cdKey]) {
            this[BTN[btn].buf] = 0; this.cds[cdKey] = ab.cd;
            return this.startSwing(ab.swing, s, 'alt', btn);
          }
          break;
        case 'lunge':
          if (pressed && !this.cds[cdKey]) {
            this[BTN[btn].buf] = 0; this.cds[cdKey] = ab.cd;
            this.action = { kind: 'lunge', t: 0, ab, w: s.w, slot: s.slot, btn, angle: this.aim, hit: new Set() };
            this.iframes = Math.max(this.iframes, ab.dur);
            this.ivx = this.ivy = 0;
            sfx.dash(); sfx.swing(false);
            return;
          }
          break;
      }
    }
  }

  startCombo(s, ab, btn) {
    const ck = s.w.key + ':' + s.slot;
    const step = this.comboTimer > 0 && this.comboKey === ck ? (this.comboStep + 1) % ab.swings.length : 0;
    this.comboKey = ck; this.comboStep = step;
    this.startSwing(ab.swings[step], s, 'primary', btn, step, ab.swings.length);
  }

  startSwing(def, s, src, btn, step = 0, n = 1) {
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
      case 'lunge': {
        this.trail(dt);
        for (const e of G.enemies) {
          if (e.dead || a.hit.has(e)) continue;
          if (dist(this.cx, this.cy, e.x, e.y - e.z - e.h / 2) < e.r + 14) {
            a.hit.add(e);
            e.hurt(a.ab.dmg, Math.cos(a.angle), Math.sin(a.angle), a.ab.kb, true);
            G.impacts.push({ x: e.x, y: e.y - e.z - e.h / 2, ang: a.angle + 1.2, t: 0, life: 0.12, big: false });
            hitstop(0.05); shake(0.8); sfx.hit(false);
          }
        }
        if (a.t >= a.ab.dur) { this.vx *= 0.2; this.vy *= 0.2; this.action = { kind: 'recover', t: 0, dur: 0.12, slot: a.slot, w: a.w }; }
        return;
      }
      case 'load': // bow: pull the string back, then loose the arrow
        if (a.t >= a.dur) {
          const ab = a.ab;
          this.fireArrow({ dmg: ab.dmg, speed: ab.speed, kb: ab.kb, pierce: 1 });
          this.action = { kind: 'recover', t: 0, dur: ab.recover, slot: a.slot, w: a.w };
        }
        return;
      case 'charge': {
        const k = Math.min(1, a.t / a.ab.max);
        const c = CRYSTALS[G.crystal];
        if (k >= 1 && !a.full) {
          a.full = true;
          sfx.chargeFull();
          ring(this.x, this.y, '#ffffff', 2, 22, 0.25);
          spark(this.cx, this.cy, 6, c.light, 10, 80);
        }
        if (!a.full && Math.random() < 0.5) {
          const ang = rand(0, TAU);
          G.particles.push({ x: this.x + Math.cos(ang) * 18, y: this.y + Math.sin(ang) * 10, z: 13, vx: -Math.cos(ang) * 60, vy: -Math.sin(ang) * 34, vz: 0, grav: 0, life: 0.25, max: 0.25, color: c.light, size: 1 });
        }
        if (!input[BTN[a.btn].held]) {
          const kk = Math.max(0.25, k);
          this.action = null;
          if (a.ab.release === 'swing') this.startSwing(a.ab.make(kk), { w: a.w, slot: a.slot }, 'alt', a.btn);
          else {
            this.fireArrow(a.ab.make(kk));
            this.action = { kind: 'recover', t: 0, dur: 0.2, w: a.w, slot: a.slot };
          }
        }
        return;
      }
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
      if (!d.spin && dd > e.r + 6 && Math.abs(angDiff(a.angle, ang)) > d.arc) continue;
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
    spark(cx, cy, 0, '#cfc6e0', 10, 120);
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
      kind: 'arrow', x: this.x + Math.cos(a) * 12, y: this.y + Math.sin(a) * 8, z: 13,
      vx: Math.cos(a) * o.speed, vy: Math.sin(a) * o.speed, r: o.power ? 5 : 4,
      dmg: o.dmg, kb: o.kb, owner: 'player', life: 1.4, color: o.power ? c.light : '#e8dcc0',
      pierce: o.pierce || 1, hitSet: new Set(), power: !!o.power,
    });
    this.bowSnap = 0.12;
    this.ivx -= Math.cos(a) * (o.power ? 60 : 15);
    this.ivy -= Math.sin(a) * (o.power ? 60 : 15);
    sfx.bow(o.power);
    if (o.power) { shake(1.5); spark(this.cx + Math.cos(a) * 14, this.cy + Math.sin(a) * 10, 0, c.light, 10, 100); }
  }

  // Called by enemies. Returns 'miss' | 'parry' | 'block' | 'break' | 'hit'.
  hurt(dmg, sx, sy, opts = {}) {
    if (this.dead || this.iframes > 0 || this.state === 'dash') return 'miss';
    const away = Math.atan2(this.cy - sy, this.cx - sx);

    if (this.blocking) {
      const a = Math.atan2(sy - this.cy, sx - this.cx);
      if (Math.abs(angDiff(this.aim, a)) < TUNING.blockAngle) {
        const shX = this.cx + Math.cos(this.aim) * 12, shY = this.cy + Math.sin(this.aim) * 8;
        if (this.blockT < TUNING.parryWindow) {
          hitstop(0.13); shake(2.5); sfx.parry();
          ring(shX, shY + 8, '#ffffff', 2, 30, 0.3);
          spark(shX, shY, 0, '#fff8c0', 16, 150);
          addText(shX, shY - 16, 'PARRY!', '#fff8b0', true);
          this.iframes = 0.25;
          return 'parry';
        }
        if (opts.heavy) {
          this.guardBreak = 0.55; this.blocking = false;
          this.ivx += Math.cos(away) * 200; this.ivy += Math.sin(away) * 200;
          shake(3); hitstop(0.06); sfx.guardBreak();
          addText(this.cx, this.cy - 18, 'GUARD BREAK', '#ff9d5c');
          spark(shX, shY, 0, '#ffb070', 10, 120);
          return 'break';
        }
        this.ivx += Math.cos(away) * 90; this.ivy += Math.sin(away) * 90;
        spark(shX, shY, 0, '#ffe7a0', 8, 110);
        shake(1); hitstop(0.04); sfx.block();
        return 'block';
      }
    }

    // armor soaks a share of the hit; Bulwark halves what's left
    dmg = Math.max(1, Math.round(dmg * (1 - armorStats().def) * (this.bulwarkT > 0 ? 0.5 : 1)));
    if (this.bulwarkT > 0) spark(this.cx, this.cy, 0, '#cfd6ea', 6, 90);
    this.hp -= dmg;
    this.iframes = TUNING.hurtIframes;
    this.flash = 0.1;
    this.action = null;
    this.ivx += Math.cos(away) * 170; this.ivy += Math.sin(away) * 170;
    shake(4); hitstop(0.09); sfx.hurt();
    G.vignette = 1;
    addText(this.cx, this.cy - 18, dmg, '#ff5c6c');
    spark(this.cx, this.y, 12, CRYSTALS[G.crystal].mid, 8, 100);
    if (this.hp <= 0) this.die();
    return 'hit';
  }

  die() {
    this.hp = 0;
    this.dead = true;
    const c = CRYSTALS[G.crystal];
    spark(this.x, this.y, 12, c.mid, 30, 170, 0.9);
    spark(this.x, this.y, 12, '#4a4458', 20, 140, 0.9);
    ring(this.x, this.y, c.light, 4, 50, 0.6);
    shake(6); hitstop(0.25); sfx.death();
    G.state = 'dead';
    banner('DEFEATED', 'red');
    setTimeout(() => document.getElementById('dead').classList.add('show'), 900);
  }

  heal(n) {
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + n);
    if (this.hp > before) addText(this.cx, this.cy - 18, '+' + Math.round(this.hp - before), '#7dff9a');
  }

  // ---------------- drawing
  bob() {
    if (this.moving && this.state !== 'dash' && !this.action) return -Math.round(Math.abs(Math.sin(this.walkT * 11)) * 1.5);
    return 0;
  }

  // Angle that points forward for the current facing (a = angle when facing right).
  fwd(a) { return this.face > 0 ? a : Math.PI - a; }

  // Where a weapon in `slot` is and how it's angled right now. Weapons are held in front of the body.
  weaponPose(w, slot) {
    const f = this.face, bob = this.bob(), a = this.action;
    const mine = a && a.slot === slot && a.w === w;
    if (mine && a.kind === 'swing') {
      const d = a.def, { from, to } = this.swingRange(a);
      let ang;
      if (a.t < d.wind) ang = from - a.dir * (d.big ? 0.6 : 0.4) * Math.sin((a.t / d.wind) * Math.PI / 2);
      else ang = from + (to - from) * (1 - Math.pow(1 - Math.min(1, (a.t - d.wind) / d.active), 3));
      return { ang, hx: this.cx + Math.cos(ang) * 6, hy: this.cy + Math.sin(ang) * 4, behind: Math.sin(ang) < -0.5 };
    }
    if (mine && a.kind === 'lunge') return { ang: a.angle, hx: this.cx + Math.cos(a.angle) * 10, hy: this.cy + Math.sin(a.angle) * 6 };
    if (mine && a.kind === 'charge' && w.key === 'hammer') {
      const k = Math.min(1, a.t / a.ab.max), jit = a.full ? rand(-0.5, 0.5) : 0;
      return { ang: -Math.PI / 2 - f * (0.3 + 0.3 * k), hx: this.x + f * 3 + jit, hy: this.y - 28, behind: true };
    }
    if (mine && a.kind === 'charge' && w.key === 'greatsword') {
      const jit = a.full ? rand(-0.5, 0.5) : 0, ang = this.aim + Math.PI - f * 0.6;
      return { ang, hx: this.cx - Math.cos(this.aim) * 3 + jit, hy: this.cy + 2, behind: Math.sin(ang) < -0.3 };
    }
    if (w.key === 'bow') { const ba = mine && (a.kind === 'load' || a.kind === 'charge') ? this.aim : this.lookAng; return { ang: ba, hx: this.cx + Math.cos(ba) * 9, hy: this.cy + Math.sin(ba) * 6 + 1, behind: Math.sin(ba) < -0.5 }; }
    if (w.hands === 2) return { ang: this.fwd(w.key === 'hammer' ? -1.25 : -1.05), hx: this.x + f * 6, hy: this.y - 10 + bob, two: true };
    if (slot === 'off') return { ang: this.fwd(0.85), hx: this.x - f * 6, hy: this.y - 9 + bob };
    return { ang: this.fwd(0.5), hx: this.x + f * 8, hy: this.y - 10 + bob };
  }

  drawGlove(ctx, x, y) {
    x = Math.round(x); y = Math.round(y);
    ctx.fillStyle = OUT; ctx.fillRect(x - 2, y - 2, 4, 4);
    ctx.fillStyle = GLOVE; ctx.fillRect(x - 1, y - 1, 2, 2);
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
    this.drawGlove(ctx, pose.hx, pose.hy);
    if (w.hands === 2 && w.key !== 'bow') this.drawGlove(ctx, pose.hx + Math.cos(pose.ang) * 5, pose.hy + Math.sin(pose.ang) * 5);
  }

  drawBowString(ctx) {
    const a = this.action;
    let k = 0;
    if (a && a.kind === 'load') k = Math.min(1, a.t / a.dur) * 0.7;
    if (a && a.kind === 'charge') k = Math.min(1, a.t / a.ab.max);
    const drawing = k > 0;
    const pull = drawing ? 1 + k * 8 : 0;
    ctx.strokeStyle = '#efe6d2'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0.5, -12.5); ctx.lineTo(0.5 - pull, 0.5); ctx.lineTo(0.5, 13.5); ctx.stroke();
    if (drawing || this.bowSnap <= 0) { // nocked arrow
      const x0 = Math.round(-pull);
      ctx.fillStyle = OUT; ctx.fillRect(x0 - 2, -1, 20, 3);
      ctx.fillStyle = '#c9a26b'; ctx.fillRect(x0, 0, 15, 1);
      ctx.fillStyle = '#dfe2ee'; ctx.fillRect(x0 + 15, -1, 2, 3); ctx.fillRect(x0 + 17, 0, 1, 1);
      ctx.fillStyle = CRYSTALS[G.crystal].mid; ctx.fillRect(x0 - 2, -1, 3, 1); ctx.fillRect(x0 - 2, 1, 3, 1);
      if (a && a.kind === 'charge' && a.full) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x0 + 15, 0, 3, 1); }
    }
    if (drawing) { // pulling hand on the string
      ctx.fillStyle = OUT; ctx.fillRect(-pull - 2, -1, 4, 4);
      ctx.fillStyle = GLOVE; ctx.fillRect(-pull - 1, 0, 2, 2);
    }
  }

  drawShield(ctx, sp, slot, bob) {
    if (this.blocking && this.blockSlot === slot) {
      // Big shield held up in front, with a "pop" when raised. Glows white during the parry window.
      const sx = Math.round(this.cx + Math.cos(this.aim) * 11);
      const sy = Math.round(this.cy + Math.sin(this.aim) * 7 + 2);
      const pop = this.blockT < 0.09 ? 1.3 - (this.blockT / 0.09) * 0.3 : 1;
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
    // Not blocking: smaller shield held in that hand, in front of the body.
    const f = this.face;
    const hx = slot === 'off' ? this.x - f * 7 : this.x + f * 9, hy = this.y - 9 + bob;
    ctx.save();
    ctx.translate(Math.round(hx), Math.round(hy));
    if (this.guardBreak > 0) ctx.rotate(f * -0.8);
    ctx.drawImage(sp.shield, -Math.floor(sp.shield.width / 2), -Math.floor(sp.shield.height / 2));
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

    // Aiming up (away from the camera)? Show his back. Aiming down? Show his front.
    const faceAng = this.lookAng;
    const back = Math.sin(faceAng) < -0.45, front = Math.sin(faceAng) > 0.6;
    const idleItem = slot => !(a && a.slot === slot && (a.kind === 'swing' || a.kind === 'lunge'));

    // Held items with their poses, drawn back-to-front.
    const held = [];
    for (const slot of ['off', 'main']) {
      const w = equipped(slot);
      if (!w) continue;
      if (w.key === 'shield') {
        const front = !(this.blocking && this.blockSlot === slot) || Math.sin(this.aim) > -0.35;
        held.push({ behind: !front || (back && !(this.blocking && this.blockSlot === slot)), draw: () => this.drawShield(ctx, sp, slot, bob) });
      } else {
        const pose = this.weaponPose(w, slot);
        held.push({ behind: !!pose.behind || (back && idleItem(slot) && w.key !== 'bow'), draw: () => this.drawWeapon(ctx, w, pose) });
      }
    }
    for (const h of held) if (h.behind) h.draw();

    // body (squash & stretch), drawn facing right then mirrored
    const a2 = a;
    const fullCharge = a2 && a2.kind === 'charge' && a2.full && Math.floor(G.t * 16) % 2 === 0;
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
    ctx.scale(sx, sy);
    this.drawBody(ctx, sp, { white, bob, dashing, back, front, walking: this.moving && !dashing && !a2 });
    ctx.restore();

    for (const h of held) if (!h.behind) h.draw();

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

    // Red striped scarf. Tail = list of [x, y, height] columns; the last column is a frayed fringe.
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
    if (chest === 'plate_cuirass') {
      const sides = back || front ? [-7, 4] : [-6, 2];
      for (const sx of sides) {
        ctx.fillStyle = OUT; ctx.fillRect(sx, -12 + bob, 5, 4);
        ctx.fillStyle = col('#b8bfd2'); ctx.fillRect(sx + 1, -11 + bob, 3, 2);
        if (!white && !tint) { ctx.fillStyle = '#eef1f8'; ctx.fillRect(sx + 1, -11 + bob, 3, 1); }
      }
    }
    // from behind, the two scarf ends hang down his back
    if (back) {
      const sw = Math.round(Math.sin(t * (walking ? 11 : 4)) * (walking ? 1 : 0.5));
      scarf([[-2, -11 + bob, 4], [-1, -11 + bob, 5], [0, -11 + bob, 5], [1 + sw, -11 + bob, 4], [1 + sw, -11 + bob, 4]]);
    }
    ctx.drawImage(head, -9, -26 + bob + (dashing ? 1 : 0));
  }

  drawAfterimages(ctx) {
    const sp = playerSprites(G.crystal);
    for (const a of G.afterimages) {
      ctx.save();
      ctx.globalAlpha = (a.life / 0.22) * 0.55;
      ctx.translate(Math.round(a.x), Math.round(a.y));
      if (a.face < 0) ctx.scale(-1, 1);
      ctx.scale(1.2, 0.85);
      this.drawBody(ctx, sp, { tint: true, dashing: true, back: !!a.back, front: !!a.front });
      ctx.restore();
    }
  }
}
