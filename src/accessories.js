// Accessories in play: their special abilities, their inventory icons, and how capes and charms look on your knight.
// The list of accessories and their stats is in acc_data.js.

import { G, dist, rand, TAU, shake } from './state.js';
import { OUT, makeSprite, outlineGrid } from './sprites.js';
import { spark, ring, addText, banner } from './fx.js';
import { sfx } from './sfx.js';
import { KA, paintedCape, paintedAccIcon } from './knight_art.js';
import { ACCESSORIES, accHas, accIn } from './acc_data.js';
import { ELEMENTS, spell, enemiesIn, strike, blast, hazard, chill } from './skills.js';

const foesNear = (x, y, r) => enemiesIn(x, y, r).filter(e => !e.prop);
const nearest = (p, r) => foesNear(p.x, p.y, r).sort((a, b) => dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y))[0] || null;
const inFight = () => G.level && !G.level.hub;
const wispPos = p => ({ x: p.x - p.face * 12 + Math.sin(G.t * 2.3) * 4, y: p.y - 26 + Math.sin(G.t * 3.1) * 3 });
const orbPos = (p, i) => { const a = G.t * 3 + i * Math.PI; return { x: p.x + Math.cos(a) * 20, y: p.y + Math.sin(a) * 12, z: 8 }; };

// ---------------- abilities that tick on their own (called from Player.passive, once per knight)
export function accTick(p, dt) {
  if (p.dead || !inFight()) return;
  if (accHas('thornAura')) { // Bramble Cape
    p.thornT = (p.thornT || 0) - dt;
    if (p.thornT <= 0) { p.thornT = 0.5; for (const e of foesNear(p.x, p.y, 22)) { strike(e, 4, e.x - p.x, e.y - p.y, 40, false); spark(e.x, e.y, 6, '#a8865c', 3, 50); } }
  }
  if (accHas('frostAura')) for (const e of foesNear(p.x, p.y, 60)) chill(e, 0.4); // Winter's Shroud
  if (accHas('emberTrail') && p.moving) { // Mantle of Embers
    p.emberT = (p.emberT || 0) - dt;
    if (p.emberT <= 0) { p.emberT = 0.2; hazard(p.x, p.y + 1, 9, 'ember', 1.6, 3); }
  }
  if (accHas('orbit')) for (let i = 0; i < 2; i++) { // Pendant of Orbiting Stars
    const o = orbPos(p, i);
    for (const e of foesNear(o.x, o.y, 7)) if ((e.orbHit || 0) < G.t) { e.orbHit = G.t + 0.5; strike(e, 8, e.x - p.x, e.y - p.y, 90, false); spark(o.x, o.y, o.z, '#f1efff', 6, 80); }
  }
  if (accHas('stormStrike')) { // Eye of the Storm
    p.stormT = (p.stormT ?? 2) - dt;
    if (p.stormT <= 0) {
      const t = nearest(p, 150);
      if (t) { p.stormT = 3.5; lightning(t); strike(t, 22, 0, 1, 60, true, 0.3); }
      else p.stormT = 0.5;
    }
  }
  if (accHas('potions')) { // Alchemist's Satchel
    p.potT = (p.potT ?? 2) - dt;
    if (p.potT <= 0) { const t = nearest(p, 150); if (t) { p.potT = 5; potion(p, t); } else p.potT = 0.5; }
  }
  if (accHas('bloom')) { // Heartseed Amulet
    p.bloomT = (p.bloomT ?? 3) - dt;
    if (p.bloomT <= 0) {
      const n = foesNear(p.x, p.y, 54).length;
      if (n) { p.bloomT = 7; blast(p.x, p.y, 54, 16, 'venom', { kb: 160, shake: 1.2 }); ring(p.x, p.y, '#ffd23f', 6, 56, 0.4); spark(p.x, p.y, 8, '#8ac068', 18, 110, 0.6); p.heal(Math.min(12, 2 * n)); }
      else p.bloomT = 0.5;
    }
  }
  if (accHas('cyclone')) { // Ring of the Four Winds
    p.cycT = (p.cycT ?? 3) - dt;
    if (p.cycT <= 0) {
      if (foesNear(p.x, p.y, 50).length) { p.cycT = 6; blast(p.x, p.y, 48, 12, 'gale', { kb: 460, shake: 1.2 }); ring(p.x, p.y, '#eafffa', 6, 52, 0.35); sfx.swing?.(true); }
      else p.cycT = 0.5;
    }
  }
  if (accHas('wisp')) { // Wisp in a Jar
    p.wispT = (p.wispT ?? 1) - dt;
    if (p.wispT <= 0) {
      const t = nearest(p, 170);
      if (t) { p.wispT = 1.5; wispBolt(wispPos(p), t); } else p.wispT = 0.3;
    }
  }
}
function lightning(t) {
  sfx.zap(true); shake(1.5);
  const pts = []; for (let i = 0; i <= 6; i++) pts.push([t.x + (i && i < 6 ? rand(-6, 6) : 0), t.y - 120 + i * 20]);
  spell({ layer: 'air', update() { return this.t < 0.18; }, draw(ctx) {
    const k = 1 - this.t / 0.18;
    for (const [w, c] of [[3, '#f2d43a'], [1, '#ffffff']]) { ctx.globalAlpha = k; ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
    ctx.globalAlpha = 1;
  } });
  ring(t.x, t.y, '#f2d43a', 3, 22, 0.25); spark(t.x, t.y, 4, '#fffbc2', 10, 120);
}
// Alchemist's Satchel: a bottle arcs onto the target and smashes (fire, frost or poison).
function potion(p, t) {
  const kinds = ['ember', 'frost', 'venom'], el = kinds[Math.floor(Math.random() * 3)], c = ELEMENTS[el];
  const x0 = p.x, y0 = p.y - 14, x1 = t.x, y1 = t.y;
  spell({ layer: 'air', x: x0, y: y0, update() {
    const k = Math.min(1, this.t / 0.4);
    this.x = x0 + (x1 - x0) * k; this.y = y0 + (y1 - y0) * k - Math.sin(Math.PI * k) * 26;
    if (k < 1) return true;
    blast(x1, y1, 26, 14, el, { burn: el === 'ember' ? 2 : 0, chill: el === 'frost' ? 2 : 0, shake: 0.8 });
    if (el === 'venom') hazard(x1, y1, 22, 'venom', 2.5, 3);
    sfx.hit?.(false); return false;
  }, draw(ctx) {
    const x = Math.round(this.x), y = Math.round(this.y);
    ctx.fillStyle = OUT; ctx.fillRect(x - 2, y - 3, 5, 6); ctx.fillStyle = c.mid; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillStyle = c.light; ctx.fillRect(x - 1, y - 1, 1, 1);
    ctx.fillStyle = '#c8b89a'; ctx.fillRect(x, y - 3, 1, 2);
  } });
}
// Seraph Wings: glowing feathers fly out in a fan.
function feathers(p) {
  for (let i = 0; i < 5; i++) {
    const a = p.aim + (i - 2) * 0.22, hit = new Set();
    spell({ layer: 'air', depth: true, x: p.x, y: p.y, z: 12, update(dt) {
      this.x += Math.cos(a) * 300 * dt; this.y += Math.sin(a) * 240 * dt;
      for (const e of foesNear(this.x, this.y, 6)) if (!hit.has(e)) { hit.add(e); strike(e, 9, Math.cos(a), Math.sin(a), 120, false); spark(e.x, e.y, e.h / 2, '#f1efff', 5, 80); return false; }
      if (Math.random() < 0.5) G.particles.push({ x: this.x, y: this.y, z: 12, vx: 0, vy: 0, vz: 0, grav: 0, life: 0.25, max: 0.25, color: '#a9a2ff', size: 1 });
      return this.t < 0.5;
    }, draw(ctx) {
      const x = Math.round(this.x), y = Math.round(this.y - 12), dx = Math.round(Math.cos(a) * 3), dy = Math.round(Math.sin(a) * 3);
      ctx.fillStyle = '#a9a2ff'; ctx.fillRect(x - dx, y - dy, 2, 2); ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, 2, 2); ctx.fillStyle = '#e0b84a'; ctx.fillRect(x + dx, y + dy, 1, 1);
    } });
  }
}
// A hit you landed with your weapon (player.js hitEnemy).
export function accHit(p, e) {
  if (e.prop || e.dead) return;
  if (accHas('staticCharge') && (p.chargeN = (p.chargeN || 0) + 1) % 5 === 0) { lightning(e); strike(e, 18, 0, 1, 60, true, 0.3); } // Bottled Lightning
  if (accHas('tremor') && Math.random() < 0.15 && (p.tremorT || 0) < G.t) { p.tremorT = G.t + 0.6; blast(e.x, e.y, 30, 14, 'stone', { stun: 0.5, shake: 1.5 }); } // Idol of the Mountain King
}
function wispBolt(from, target, col = '#7fe8ff', dmg = 10) {
  sfx.chime?.();
  spell({ layer: 'air', x: from.x, y: from.y, update(dt) {
    if (target.dead) return false;
    const tx = target.x, ty = target.y - target.h / 2, d = Math.hypot(tx - this.x, ty - this.y);
    if (d < 6) { strike(target, dmg, tx - from.x, ty - from.y, 80, false); spark(tx, target.y, target.h / 2, '#c4f5ff', 8, 90); return false; }
    const sp = 260 * dt; this.x += (tx - this.x) / d * sp; this.y += (ty - this.y) / d * sp;
    if (Math.random() < 0.6) G.particles.push({ x: this.x, y: this.y + 8, z: 8, vx: 0, vy: 0, vz: 0, grav: 0, life: 0.2, max: 0.2, color: col, size: 1 });
    return this.t < 2;
  }, draw(ctx) { ctx.fillStyle = col; ctx.fillRect(Math.round(this.x) - 2, Math.round(this.y) - 2, 4, 4); ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(this.x) - 1, Math.round(this.y) - 1, 2, 2); } });
}

// ---------------- abilities that react to something
// Dashing (phase 'start' / 'tick' / 'end').
export function accDash(p, phase) {
  if (phase === 'start' && accHas('tailwind')) { p.tailwindT = G.t + 2; spark(p.x, p.y, 6, '#eafffa', 6, 70); } // Zephyr Amulet
  if (!inFight()) return;
  if (phase === 'start' && accHas('galeDash')) { blast(p.x, p.y, 34, 8, 'gale', { kb: 380, shake: 0.8 }); } // Wings of the Gale
  if (phase === 'start' && accHas('leafDash')) { // Cloak of Autumn
    const x = p.x, y = p.y; let next = 0.05;
    spell({ layer: 'air', life: 1.3, update() { if (this.t > next) { next += 0.32; for (const e of foesNear(x, y, 26)) strike(e, 7, e.x - x, e.y - y, 30, false); } return this.t < this.life; },
      draw(ctx) { const k = Math.min(1, this.t * 6, (this.life - this.t) * 4); for (let i = 0; i < 12; i++) { const a = this.t * 8 + i * 1.7, r = (8 + (i * 7) % 18) * k; ctx.fillStyle = ['#ffc45a', '#e07a2a', '#a83a1a'][i % 3]; ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y - 6 - (i * 5) % 14 + Math.sin(a) * r * 0.5), 3, 2); } } });
  }
  if (phase === 'start' && accHas('featherStorm')) feathers(p);                                          // Seraph Wings
  if (phase === 'end' && accHas('wyrmDash')) blast(p.x, p.y, 36, 20, 'ember', { burn: 2.5, shake: 1.5 }); // Wings of the Wyrm
  if (phase === 'end' && accHas('quakeStep')) blast(p.x, p.y, 28, 10, 'stone', { stun: 0.6, kb: 150, shake: 1 }); // Granite Band
  if (phase !== 'start' || !accHas('shadowStep')) return;
  const x = p.x, y = p.y; // Cloak of Shadows: a shadow stays behind and bursts
  spell({ layer: 'air', depth: true, x, y, update() {
    if (this.t >= 0.45) { blast(x, y, 30, 18, 'moon', { kb: 200, shake: 1 }); sfx.runeHit?.(1); return false; }
    return true;
  }, draw(ctx) {
    const k = this.t / 0.45;
    ctx.globalAlpha = 0.5; ctx.fillStyle = '#110d18'; ctx.beginPath(); ctx.ellipse(x, y - 10, 6, 11, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.3 + 0.5 * k; ctx.strokeStyle = '#a35cf0'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y, 30 * k, 18 * k, 0, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
  } });
}
// A kill.
export function accKill(p) {
  if (accHas('royalGuard')) p.addGuard(6);
  if (accHas('fireflies') && inFight()) { // Firefly Lantern
    const near = foesNear(p.x, p.y, 190).filter(e => !e.dead);
    for (let i = 0; i < 3 && near.length; i++) wispBolt({ x: p.x + rand(-14, 14), y: p.y - 14 + rand(-8, 8) }, near[i % near.length], '#ffe066', 9);
  }
}
// About to be hit: Stoneskin blocks one hit after 6 quiet seconds. Returns true if the hit is stopped.
export function accBlock(p) {
  if (!accHas('stoneskin') || (p.sinceHit || 0) < 6) return false;
  p.sinceHit = 0; p.iframes = 0.4;
  ring(p.x, p.y - 8, '#e6d0a6', 4, 22, 0.3); spark(p.x, p.y, 10, '#a8865c', 10, 90); addText(p.cx, p.cy - 20, 'STONESKIN', '#e6d0a6'); sfx.block();
  return true;
}
// Just got hit (sx, sy = where the hit came from).
export function accHurt(p, sx, sy) {
  if (accHas('toxicCloud') && (p.toxT || 0) < G.t) { p.toxT = G.t + 1.5; hazard(p.x, p.y, 30, 'venom', 3, 4); spark(p.x, p.y, 8, '#86d84a', 10, 80); } // Serpent Choker
  if (accHas('curse')) { // Cursed Doll: hex whoever hit you
    const e = G.enemies.filter(o => !o.dead && !o.prop).sort((a, b) => dist(a.x, a.y, sx, sy) - dist(b.x, b.y, sx, sy))[0];
    if (e && dist(e.x, e.y, sx, sy) < 60) { e.curseT = G.t + 4; addText(e.x, e.y - e.h - 12, 'HEXED', '#b05fd0'); spark(e.x, e.y, e.h / 2, '#b05fd0', 8, 70); }
  }
  if (accHas('stasis') && p.hp > 0 && p.hp < p.maxHp * 0.3 && p.stasisRoom !== G.zone) { // Stasis Glass
    p.stasisRoom = G.zone;
    banner('TIME STOPS', 'gold'); sfx.ice(); shake(3);
    ring(p.x, p.y, '#7fe8ff', 6, 120, 0.5);
    for (const e of G.enemies) if (!e.dead && !e.prop) { e.stun = Math.max(e.stun, 3); chill(e, 4.5); spark(e.x, e.y, e.h / 2, '#c4f5ff', 6, 60); }
  }
}
// Falling: Phoenix Feather brings you back once per floor. Returns true if you rise again.
export function accRevive(p) {
  if (!accHas('phoenix') || p.phoenixFloor === G.seed) return false;
  p.phoenixFloor = G.seed;
  p.hp = Math.round(p.maxHp * 0.5); p.iframes = 1.2;
  banner('REBIRTH!', 'gold'); sfx.fire(); shake(5);
  blast(p.x, p.y, 50, 35, 'ember', { kb: 320, burn: 3, shake: 3 });
  ring(p.x, p.y, '#ffd34a', 6, 60, 0.5);
  return true;
}

// ---------------- how they look
// Capes hang from your shoulders. Called by Player.drawBody in local space (feet at 0,0, facing right).
// part: 'behind' (side and front views, before the body), 'over' (back view, over the torso) or 'top' (back view, after the
// head: wings, packs, quivers, shells and banners sit on your back, between you and the camera, so they cover the hood).
export function drawCape(ctx, part, { back, front, bob, walking, dashing, col, white, tint }) {
  const a = accIn('cape');
  if (!a) return;
  if (paintedCape(ctx, part, a, { back, front, bob, walking, dashing, white, tint })) return;
  if (a.look.back && a.look.back !== 'cape') return drawBackItem(ctx, part, a, { back, front, bob, walking, dashing, col });
  if (part === 'top') return; // plain capes hang from under the hood
  const { c1, c2, c3, jag } = a.look, t = G.t;
  if (part === 'over' && back) { // seen from behind: it covers your back
    const sw = Math.sin(t * (walking ? 11 : 3)) * (walking ? 1 : 0.5);
    for (let x = -6; x <= 5; x++) {
      const len = 10 + Math.round(sw * ((x + 6) % 2 ? 1 : -1) * 0.5) - (jag && x % 2 ? 1 : 0);
      ctx.fillStyle = OUT; ctx.fillRect(x, -13 + bob, 1, len + 2);
      ctx.fillStyle = col(x === -6 || x === 5 ? c2 : (x + 6) % 4 === 1 ? c2 : c1); ctx.fillRect(x, -12 + bob, 1, len);
      ctx.fillStyle = col(c3); ctx.fillRect(x, -12 + bob, 1, 1);
    }
    ctx.fillStyle = OUT; ctx.fillRect(-7, -12 + bob, 1, 10); ctx.fillRect(6, -12 + bob, 1, 10);
    return;
  }
  if (part !== 'behind' || back) return;
  if (front) { // facing you: just the edges show at your sides
    const sw = Math.round(Math.sin(t * (walking ? 11 : 3)) * (walking ? 1 : 0.4));
    for (const x of [-7, 5]) {
      ctx.fillStyle = OUT; ctx.fillRect(x - 1, -12 + bob, 4, 12 + sw);
      ctx.fillStyle = col(c1); ctx.fillRect(x, -11 + bob, 2, 10 + sw);
      ctx.fillStyle = col(c2); ctx.fillRect(x + (x < 0 ? 0 : 1), -11 + bob, 1, 10 + sw);
      ctx.fillStyle = col(c3); ctx.fillRect(x, -11 + bob, 2, 1);
    }
    return;
  }
  // side view: it streams out behind you, more when you run, flat when you dash
  const n = dashing ? 9 : walking ? 6 : 4;
  const cols = [];
  for (let i = 0; i < n; i++) {
    const top = -11 + bob + Math.round(i * (dashing ? 0.2 : walking ? 0.5 : 0.8));
    const len = Math.max(2, Math.round((dashing ? 5 - i * 0.35 : walking ? 10 - i * 1.1 : 10 - i * 0.8) + Math.sin(t * 9 - i * 0.9) * (walking || dashing ? 1 : 0.4) * (i / n)) - (jag && i % 2 ? 1 : 0));
    cols.push([-5 - i, top, len]);
  }
  for (const [x, top, len] of cols) { ctx.fillStyle = OUT; ctx.fillRect(x - 1, top - 1, 3, len + 2); }
  cols.forEach(([x, top, len], i) => {
    ctx.fillStyle = col(i % 3 === 1 ? c2 : c1); ctx.fillRect(x, top, 1, len);
    ctx.fillStyle = col(c2); ctx.fillRect(x, top + len - 1, 1, 1);
    ctx.fillStyle = col(c3); ctx.fillRect(x, top, 1, 1);
  });
}
// Back items that aren't capes. Local space: feet at (0,0), facing right, so your back is toward -x in the side view.
// part 'behind' is drawn before your body, 'over' after it (but before your head).
function drawBackItem(ctx, part, a, { back, front, bob, walking, dashing, col }) {
  const { back: kind, c1, c2, c3 } = a.look, t = G.t, side = !back && !front;
  const R = (x, y, w, h, c) => { ctx.fillStyle = c === OUT ? OUT : col(c); ctx.fillRect(Math.round(x), Math.round(y + bob), w, h); };
  const behind = part === 'behind', over = part === 'over', top = part === 'top'; // 'top': back view, after the head (it's nearer to you than the hood)
  if (kind === 'pack') {
    if (side && behind) {
      R(-11, -12, 7, 11, OUT); R(-10, -11, 5, 9, c1); R(-10, -11, 1, 9, c2); R(-10, -11, 5, 3, c2); R(-8, -9, 1, 1, c3); R(-10, -3, 5, 1, c2);
      if (a.look.bottles) { R(-11, -16, 3, 5, OUT); R(-10, -15, 1, 3, c3); R(-8, -17, 4, 6, OUT); R(-7, -16, 2, 4, '#c4f5ff'); R(-7, -14, 2, 2, '#f07a2a'); }
      else { R(-12, -15, 8, 4, OUT); R(-11, -14, 6, 2, c3); R(-9, -14, 1, 2, c2); }
    }
    if (front && behind) for (const x of [-8, 6]) { R(x, -12, 3, 8, OUT); R(x + 1, -11, 1, 6, c1); }
    if (front && over) for (const x of [-3, 2]) R(x, -12, 1, 5, c2);                                   // shoulder straps
    if (back && top) {
      R(-6, -12, 12, 11, OUT); R(-5, -11, 10, 9, c1); R(-5, -11, 10, 3, c2); R(-1, -9, 2, 1, c3);
      R(-3, -6, 6, 3, c2); R(-2, -5, 4, 1, c1);
      if (a.look.bottles) { R(-6, -14, 3, 3, OUT); R(-5, -13, 1, 2, c3); R(3, -14, 3, 3, OUT); R(4, -13, 1, 2, '#f07a2a'); }
    }
    return;
  }
  if (kind === 'quiver') {
    const strip = (x0, y0, x1, y1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let s = 0; s <= n; s++) R(x0 + (x1 - x0) * s / n - 1, y0 + (y1 - y0) * s / n - 1, 4, 4, OUT);
      for (let s = 0; s <= n; s++) R(x0 + (x1 - x0) * s / n, y0 + (y1 - y0) * s / n, 2, 2, s % 4 === 0 ? c2 : c1); };
    const fletch = (x, y) => { for (const [dx, dy] of [[0, 0], [2, -1], [-2, -1]]) { R(x + dx - 1, y + dy - 3, 3, 4, OUT); R(x + dx, y + dy - 2, 1, 2, c3); R(x + dx, y + dy - 2, 1, 1, '#d8463c'); } };
    if (side && behind) { fletch(-11, -15); strip(-7, -3, -10, -14); }
    if (front && behind) fletch(-11, -14);
    if (back && top) { strip(-5, -3, 7, -12); fletch(9, -14); }
    return;
  }
  if (kind === 'shell') {
    const shell = (cx, cy, rx, ry) => {
      for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d > 1.25) continue;
        R(x, y, 1, 1, d > 1 ? OUT : d > 0.72 ? c3 : ((x - cx + 40) % 4 === 0 || (y - cy + 40) % 4 === 0) ? c2 : c1);
      }
    };
    if (side && behind) shell(-8, -8, 4.5, 6.5);
    if (front && behind) for (const x of [-9, 7]) { R(x - 1, -14, 4, 12, OUT); R(x, -13, 2, 10, c2); R(x + (x < 0 ? 0 : 1), -13, 1, 10, c3); }
    if (back && top) shell(-0.5, -8, 7.5, 6.5);
    return;
  }
  if (kind === 'banner') {
    if (!(behind && !back) && !(top && back)) return;
    const px = back ? -7 : -8;
    R(px - 1, -34, 3, 32, OUT); R(px, -33, 1, 30, '#6b4a2a'); R(px - 1, -37, 3, 3, OUT); R(px, -36, 1, 2, c3);
    const W = 10;
    for (let i = 0; i < W; i++) { const dy = Math.round(Math.sin(t * (walking ? 9 : 4) - i * 0.7) * (i / W) * 1.6); R(px - 1 - i, -33 + dy, 1, 11, OUT); }
    for (let i = 0; i < W; i++) {
      const dy = Math.round(Math.sin(t * (walking ? 9 : 4) - i * 0.7) * (i / W) * 1.6), x = px - 1 - i;
      R(x, -32 + dy, 1, 9, c1); R(x, -32 + dy, 1, 1, c2); if (i % 2 === 0) R(x, -23 + dy, 1, 1, c2);
      if (i >= 3 && i <= 5) R(x, -29 + dy, 1, 3, c3);
    }
    return;
  }
  if (kind === 'wings' || kind === 'dragon') {
    const flap = Math.sin(t * (walking ? 6 : 2)) * (walking ? 0.07 : 0.035) + (dashing ? -0.18 : 0), big = a.look.big ? 1.25 : 1;
    const wing = (rx, ry, dir) => {
      if (kind === 'wings') { // feathered: a fan of thick feathers, coloured tips, a soft covert blob at the root
        const F = [[0.3, 11], [0.7, 14], [1.1, 13], [1.5, 9]];
        for (const pass of [0, 1]) for (const [ang0, L0] of F) {
          const ang = ang0 + flap, L = L0 * big;
          for (let s = 0; s <= L; s++) {
            const x = rx + dir * Math.cos(ang) * s, y = ry - Math.sin(ang) * s;
            if (pass === 0) R(x - 1, y - 1, 4, 4, OUT); else R(x, y, 2, 2, s > L - 3 ? c2 : s < 3 ? c3 : c1);
          }
        }
        R(rx - (dir < 0 ? 3 : 0), ry - 2, 4, 4, OUT); R(rx - (dir < 0 ? 2 : -1), ry - 1, 2, 2, c1);
      } else { // dragon: bony fingers with leathery skin stretched between them
        const B = [[0.1, 12], [0.65, 16], [1.15, 13]].map(([ang, L]) => [ang + flap, L * big]);
        const tips = B.map(([ang, L]) => [rx + dir * Math.cos(ang) * L, ry - Math.sin(ang) * L]);
        const pts = [[rx, ry], ...tips];
        // the skin between two fingers sags toward the root: that gives the scalloped bat-wing edge
        const webs = [];
        for (let i = 0; i < tips.length - 1; i++) { const a0 = B[i][0], a1 = B[i + 1][0], am = (a0 + a1) / 2, Lm = Math.min(B[i][1], B[i + 1][1]) * 0.82;
          const m = [rx + dir * Math.cos(am) * Lm, ry - Math.sin(am) * Lm]; webs.push([tips[i], m], [m, tips[i + 1]]); }
        const inTri = (x, y, A, Bp, C) => { const s = (p, q, r) => (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1]); const d1 = s([x, y], A, Bp), d2 = s([x, y], Bp, C), d3 = s([x, y], C, A); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        for (const pass of [0, 1]) for (let y = Math.floor(Math.min(...ys)) - 1; y <= Math.max(...ys) + 1; y++) for (let x = Math.floor(Math.min(...xs)) - 1; x <= Math.max(...xs) + 1; x++) {
          let inside = false;
          for (const [p0, p1] of webs) if (inTri(x + 0.5, y + 0.5, [rx, ry], p0, p1)) inside = true;
          if (!inside) continue;
          if (pass === 0) R(x - 1, y - 1, 3, 3, OUT); else R(x, y, 1, 1, (x + y) % 5 === 0 ? c2 : c1);
        }
        for (const [tx, ty] of tips) { const n = Math.ceil(Math.hypot(tx - rx, ty - ry)); for (let s = 0; s <= n; s++) R(rx + (tx - rx) * s / n, ry + (ty - ry) * s / n, 1, 1, c2); R(tx, ty - 1, 1, 2, c3); }
      }
    };
    if (side && behind) wing(-3, -11, -1);
    if (front && behind) { wing(-4, -11, -1); wing(3, -11, 1); }
    if (back && top) { wing(-3, -10, -1); wing(2, -10, 1); }
  }
}
// A charm hanging from your belt (side and front views).
export function drawCharm(ctx, { back, front, bob, walking, col }) {
  const a = accIn('charm');
  if (!a || back) return;
  const sw = Math.round(Math.sin(G.t * (walking ? 11 : 3)) * (walking ? 1 : 0)), x = (front ? 2 : -4) + sw, y = -8 + bob;
  ctx.fillStyle = OUT; ctx.fillRect(x - 1, y, 4, 5);
  ctx.fillStyle = col(a.look.c2); ctx.fillRect(x, y + 1, 2, 3);
  ctx.fillStyle = col(a.look.c1); ctx.fillRect(x, y + 1, 2, 2);
}
// In world space, after the knight: orbiting moons, the wisp, and the magic coming off legendary capes and charms.
export function drawAccWorld(ctx, p, far = false) { // far: before the knight, only what is on the far side of you
  if (p.dead) return;
  if (accHas('orbit')) for (let i = 0; i < 2; i++) {
    const o = orbPos(p, i); if ((o.y < p.y) !== far) continue; const x = Math.round(o.x), y = Math.round(o.y - o.z);
    ctx.fillStyle = OUT; ctx.fillRect(x - 2, y - 2, 5, 5); ctx.fillStyle = '#a9a2ff'; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillStyle = '#f1efff'; ctx.fillRect(x - 1, y - 1, 1, 1);
  }
  if (far) return;
  if (accHas('wisp')) {
    const w = wispPos(p), x = Math.round(w.x), y = Math.round(w.y), f = Math.floor(G.t * 8) % 2;
    ctx.globalAlpha = 0.35; ctx.fillStyle = '#7fe8ff'; ctx.beginPath(); ctx.arc(x, y, 5 + f, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = '#c4f5ff'; ctx.fillRect(x - 2, y - 2, 4, 4); ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1, y - 1, 2, 2);
    ctx.fillStyle = OUT; ctx.fillRect(x - 1, y, 1, 1); ctx.fillRect(x + 1, y, 1, 1);
  }
  if (accHas('frostAura') && Math.random() < 0.25 && !G.paused) { const a = rand(0, TAU), r = rand(10, 55); G.particles.push({ x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.6, z: rand(10, 30), vx: rand(-5, 5), vy: 0, vz: -12, grav: 0, life: 1, max: 1, color: Math.random() < 0.5 ? '#ffffff' : '#c4f5ff', size: 1 }); }
  for (const s of ['cape', 'charm']) { // legendary glow: a few sparks of their element
    const a = accIn(s), el = a?.look.fx;
    if (!el || G.paused || Math.random() > (s === 'cape' ? 0.3 : 0.12)) continue;
    const c = ELEMENTS[el];
    G.particles.push({ x: p.x - (s === 'cape' ? p.face * rand(3, 8) : p.face * 4), y: p.y, z: s === 'cape' ? rand(2, 12) : 6, vx: -p.face * rand(5, 15), vy: 0, vz: el === 'ember' ? rand(15, 30) : rand(-5, 10), grav: el === 'ember' ? -10 : 10, life: 0.5, max: 0.5, color: Math.random() < 0.5 ? c.mid : c.light, size: 1 });
  }
}

// ---------------- inventory icons (40x40)
const CAPE_ROWS = (jag) => [
  '...TTTTTT...',
  '..TTCCCCTT..',
  '..AAAAAAAA..',
  '.AAABAAABAA.',
  '.AAABAAABAA.',
  '.AAABAAABAAA',
  'AAAABAAAABAA',
  'AAAABAAAABAA',
  'AAAABAAAABAA',
  'AAAABAAAABAA',
  'AAAABAAAABAA',
  'BAAABAAAABAB',
  jag ? 'B.B.B.B.B.B.' : 'BBBBBBBBBBBB',
];
const NECK_ROWS = [
  'AA..........AA',
  '.A..........A.',
  '.AA........AA.',
  '..A........A..',
  '..AA......AA..',
  '...AA....AA...',
  '....AAAAAA....',
  '......BB......',
  '.....BGGB.....',
  '....BGWGGB....',
  '....BGGGGB....',
  '.....BGGB.....',
  '......BB......',
];
const RING_ROWS = [
  '.....GG.....',
  '....GWGG....',
  '...BGGGGB...',
  '..AAABBAAA..',
  '.AA......AA.',
  'AA........AA',
  'A..........A',
  'A..........A',
  'AA........AA',
  '.AA......AA.',
  '..AAAAAAAA..',
  '...BBBBBB...',
];
const CHARM_ROWS = {
  coin: ['..AAAA..', '.AWAAAA.', 'AWABBAAA', 'AABAABAA', 'AABBBBAA', 'AAAAAABA', '.AAAABA.', '..BBBB..'],
  foot: ['..B..', '.AAA.', '.AAA.', '.AAA.', 'AAAA.', 'AAAAA', '.AAAA', '.B.B.'],
  candle: ['..B..', '.BWB.', '..B..', '.AAA.', '.AWA.', '.AAA.', '.AAA.', 'BBBBB'],
  hourglass: ['AAAAA', '.BBB.', '.BBB.', '..B..', '..W..', '.BBB.', '.BBB.', 'AAAAA'],
  feather: ['.....A', '....AA', '...AAB', '..AAB.', '.AAB..', 'AAB...', 'AB....', 'B.....'],
  horn: ['A......', 'AA.....', 'BAA....', '.BAAA..', '..BAAA.', '...BBAA', '.....BA'],
  jar: ['.BBB.', 'AAAAA', 'AWWAA', 'AWWWA', 'AAWAA', 'AAAAA', '.AAA.'],
  doll: ['.AAA.', 'ABABA', '.AAA.', 'BAAAB', '.AAA.', '.A.A.'],
};
const BACK_ROWS = {
  pack: ['..CCCCCC..', '.CBBBBBBC.', 'AAAAAAAAAA', 'ABBBBBBBBA', 'ABBBTTBBBA', 'AAAAAAAAAA', 'AAAAAAAAAA', 'AABBBBBBAA', 'AABAAAABAA', 'AABBBBBBAA', 'AAAAAAAAAA', '.AAAAAAAA.'],
  quiver: ['T.T.T...', 'TTTTT...', '.BBB....', '.AAAB...', '..AAAB..', '..BBBB..', '...AAAB.', '...AAAB.', '....AAAB', '....BBBB', '.....AAB', '.....AA.'],
  shell: ['....AAAA....', '..AABBBBAA..', '.ABBAAAABBA.', '.ABAAAAAABA.', 'ABBAABBAABBA', 'ABAABAABAABA', 'ABBAABBAABBA', '.ABAAAAAABA.', '.ABBAAAABBA.', '..AABBBBAA..', '..TTTTTTTT..'],
  banner: ['T.........', 'B.........', 'BAAAAAAA..', 'BAAAAAAAA.', 'BAATTAAAA.', 'BAATTAAA..', 'BAAAAAAAA.', 'BABABABA..', 'B.........', 'B.........', 'B.........', 'B.........'],
  wings: ['BB..........BB', 'AAB........BAA', 'AAAB......BAAA', '.AAAA....AAAA.', '.BAAAA..AAAAB.', '..BAAATTAAAB..', '...BAATTAAB...', '....B.TT.B....'],
  dragon: ['T............T', 'BB..........BB', 'BAB........BAB', 'BAAB......BAAB', 'BAAAB....BAAAB', 'BAAAAB..BAAAAB', '.BAAAABBBAAAB.', '..BABA.BABAB..'],
};
CHARM_ROWS.idol = ['.B.B.B.', '.BBBBB.', '..AAA..', '.AWAWA.', '.AAAAA.', '..AAA..', '.AAAAA.', 'AAAAAAA'];
const iconCache = {}; let iconV = 0;
export function accIcon(type) {
  if (iconV !== KA.v) { iconV = KA.v; for (const k of Object.keys(iconCache)) delete iconCache[k]; }
  if (iconCache[type]) return iconCache[type];
  const a = ACCESSORIES[type], L = a.look;
  const painted = paintedAccIcon(type, a); if (painted) return (iconCache[type] = painted);
  const rows = a.slot === 'cape' ? (BACK_ROWS[L.back] || CAPE_ROWS(L.jag)) : a.slot === 'neck' ? NECK_ROWS : a.slot === 'ring' ? RING_ROWS : CHARM_ROWS[L.shape] || CHARM_ROWS.coin;
  const pal = a.slot === 'cape' ? { A: L.c1, B: L.c2, C: L.back === 'pack' ? L.c3 : L.c2, T: L.c3 } : a.slot === 'charm' ? { A: L.c1, B: L.c2, W: '#ffffff' } : { A: L.c1, B: L.c2, G: L.gem, W: '#ffffff' };
  const spr = makeSprite(outlineGrid(rows), pal);
  const c = document.createElement('canvas'); c.width = 40; c.height = 40;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  const s = Math.max(1, Math.floor(34 / Math.max(spr.width, spr.height)));
  x.drawImage(spr, Math.floor((40 - spr.width * s) / 2), Math.floor((40 - spr.height * s) / 2), spr.width * s, spr.height * s);
  return (iconCache[type] = c);
}
