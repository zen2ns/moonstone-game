// Accessories in play: their special abilities, their inventory icons, and how capes and charms look on your knight.
// The list of accessories and their stats is in acc_data.js.

import { G, dist, rand, TAU, shake } from './state.js';
import { OUT, makeSprite, outlineGrid } from './sprites.js';
import { spark, ring, addText, banner } from './fx.js';
import { sfx } from './sfx.js';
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
  if (accHas('wisp')) { // Wisp in a Jar
    p.wispT = (p.wispT ?? 1) - dt;
    if (p.wispT <= 0) {
      const t = nearest(p, 170);
      if (t) { p.wispT = 1.5; wispBolt(wispPos(p), t); } else p.wispT = 0.3;
    }
  }
}
function lightning(t) {
  sfx.zap(); shake(1.5);
  const pts = []; for (let i = 0; i <= 6; i++) pts.push([t.x + (i && i < 6 ? rand(-6, 6) : 0), t.y - 120 + i * 20]);
  spell({ layer: 'air', update() { return this.t < 0.18; }, draw(ctx) {
    const k = 1 - this.t / 0.18;
    for (const [w, c] of [[3, '#f2d43a'], [1, '#ffffff']]) { ctx.globalAlpha = k; ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
    ctx.globalAlpha = 1;
  } });
  ring(t.x, t.y, '#f2d43a', 3, 22, 0.25); spark(t.x, t.y, 4, '#fffbc2', 10, 120);
}
function wispBolt(from, target) {
  sfx.chime?.();
  spell({ layer: 'air', x: from.x, y: from.y, update(dt) {
    if (target.dead) return false;
    const tx = target.x, ty = target.y - target.h / 2, d = Math.hypot(tx - this.x, ty - this.y);
    if (d < 6) { strike(target, 10, tx - from.x, ty - from.y, 80, false); spark(tx, target.y, target.h / 2, '#c4f5ff', 8, 90); return false; }
    const sp = 260 * dt; this.x += (tx - this.x) / d * sp; this.y += (ty - this.y) / d * sp;
    if (Math.random() < 0.6) G.particles.push({ x: this.x, y: this.y + 8, z: 8, vx: 0, vy: 0, vz: 0, grav: 0, life: 0.2, max: 0.2, color: '#7fe8ff', size: 1 });
    return this.t < 2;
  }, draw(ctx) { ctx.fillStyle = '#7fe8ff'; ctx.fillRect(Math.round(this.x) - 2, Math.round(this.y) - 2, 4, 4); ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(this.x) - 1, Math.round(this.y) - 1, 2, 2); } });
}

// ---------------- abilities that react to something
// Dashing (phase 'start' / 'tick' / 'end').
export function accDash(p, phase) {
  if (phase !== 'start' || !inFight() || !accHas('shadowStep')) return;
  const x = p.x, y = p.y; // Cloak of Shadows: a shadow stays behind and bursts
  spell({ layer: 'ground', update() {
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
export function accKill(p) { if (accHas('royalGuard')) p.addGuard(6); }
// About to be hit: Stoneskin blocks one hit after 4 quiet seconds. Returns true if the hit is stopped.
export function accBlock(p) {
  if (!accHas('stoneskin') || (p.sinceHit || 0) < 4) return false;
  p.sinceHit = 0; p.iframes = 0.4;
  ring(p.x, p.y - 8, '#e6d0a6', 4, 22, 0.3); spark(p.x, p.y, 10, '#a8865c', 10, 90); addText(p.cx, p.cy - 20, 'STONESKIN', '#e6d0a6'); sfx.block();
  return true;
}
// Just got hit (sx, sy = where the hit came from).
export function accHurt(p, sx, sy) {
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
// part: 'behind' (side and front views, before the body) or 'over' (back view, over the torso).
export function drawCape(ctx, part, { back, front, bob, walking, dashing, col }) {
  const a = accIn('cape');
  if (!a) return;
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
export function drawAccWorld(ctx, p) {
  if (p.dead) return;
  if (accHas('orbit')) for (let i = 0; i < 2; i++) {
    const o = orbPos(p, i), x = Math.round(o.x), y = Math.round(o.y - o.z);
    ctx.fillStyle = OUT; ctx.fillRect(x - 2, y - 2, 5, 5); ctx.fillStyle = '#a9a2ff'; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillStyle = '#f1efff'; ctx.fillRect(x - 1, y - 1, 1, 1);
  }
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
const iconCache = {};
export function accIcon(type) {
  if (iconCache[type]) return iconCache[type];
  const a = ACCESSORIES[type], L = a.look;
  const rows = a.slot === 'cape' ? CAPE_ROWS(L.jag) : a.slot === 'neck' ? NECK_ROWS : a.slot === 'ring' ? RING_ROWS : CHARM_ROWS[L.shape] || CHARM_ROWS.coin;
  const pal = a.slot === 'cape' ? { A: L.c1, B: L.c2, C: L.c2, T: L.c3 } : a.slot === 'charm' ? { A: L.c1, B: L.c2, W: '#ffffff' } : { A: L.c1, B: L.c2, G: L.gem, W: '#ffffff' };
  const spr = makeSprite(outlineGrid(rows), pal);
  const c = document.createElement('canvas'); c.width = 40; c.height = 40;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  const s = Math.max(1, Math.floor(34 / Math.max(spr.width, spr.height)));
  x.drawImage(spr, Math.floor((40 - spr.width * s) / 2), Math.floor((40 - spr.height * s) / 2), spr.width * s, spr.height * s);
  return (iconCache[type] = c);
}
