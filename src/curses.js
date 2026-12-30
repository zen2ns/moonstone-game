// ===================== WHAT HAPPENS WHEN YOUR CORRUPTION BAR FILLS =====================
// One of these, picked at random (never the same twice in a row). At 75% the bar already shows which one is coming.
//   shadow   your shadow tears out of you and fights the party                                  (corruption.js)
//   tide     MOONTIDE: the next room's monsters all soak up moon power: tougher, faster, stronger (but all can be devoured)
//   greed    GREED (co-op only): for a few seconds you drink your friends' health
//   black    BLACK MOON: a Moon Surge and more, your hits burst with corruption, but it eats your health (never the last 1)
//   fall     MOONFALL: pieces of the moon crash down around you, on monsters and knights alike
//   dark     NEW MOON: you only see what's near you. Monsters lose you in the dark, and hits they don't see coming land twice as hard
//   pull     GRAVITY: monsters, shots and loot are dragged toward you
// The host runs them. What everyone needs to see is on the knight: corrNext (what's coming), corrEv (what's happening) and
// corrEvK (how much of it is left, 1 to 0: the bar empties with it). Time only runs during fights, so none is wasted on an empty room.
import { G, rand, clamp, TAU, shake, dist } from './state.js';
import { spark, ring, addText, banner } from './fx.js';
import { sfx } from './sfx.js';
import { free, zoneAt } from './world.js';
import { ctxRun, isClient } from './net.js';
import { SPECIAL } from './specials.js';
import { pic } from './decor.js';
import { FA, fxOnce, warnCircle } from './fx_art.js';
import { ATTACKING } from './enemies.js';
import { corrMax } from './moontree.js';

export const EVENTS = { // color: its name on the bar. time: seconds of fighting
  shadow: { name: 'SHADOW', color: '#ff8ae0' }, tide: { name: 'MOONTIDE', color: '#c48aff' }, greed: { name: 'GREED', color: '#ff7a8a', time: 4 },
  black: { name: 'BLACK MOON', color: '#ff9ae0', time: 16 }, fall: { name: 'MOONFALL', color: '#dfe6ff', time: 15 },
  dark: { name: 'NEW MOON', color: '#9aa4e0', time: 30 }, pull: { name: 'GRAVITY', color: '#8fd0ff', time: 15 },
};
export const WARN_AT = 0.75;
// How strongly corruption shows on a knight (cracks, tint, motes): nothing until 75% of the bar, all of it from 95%, and while it's taking its price.
export const corrLook = k => k.corrEv ? 1 : clamp(((k.corr || 0) / ctxRun(k, corrMax) - WARN_AT) / 0.2, 0, 1);
const DRAIN = 0.018, GREED = 0.28, TIDE = { hp: 1.3, dmg: 1.2, speed: 1.15 }, SEEN = 62;
const VIOLET = '#b05fff', VIOLET_L = '#e0b8ff';
const party = () => (G.knights?.length ? G.knights : [G.player]);
const mine = new WeakMap(); // knight -> what only the host needs to remember
const memo = k => { let o = mine.get(k); if (!o) mine.set(k, o = {}); return o; };
const lockedRoom = () => G.level?.rooms.find(m => m.locked) || null;
const foe = e => !e.dead && !e.prop && e.kind !== 'shadow';
const fighting = k => !!lockedRoom() || G.enemies.some(e => foe(e) && dist(e.x, e.y, k.x, k.y) < 260);
const others = k => party().filter(o => o !== k && !o.dead);

export function pickEvent(k) {
  const o = memo(k), pool = Object.keys(EVENTS).filter(n => n !== o.last && (n !== 'greed' || others(k).length));
  return pool[Math.floor(Math.random() * pool.length)];
}
// Host, each frame, before the bar is full: decide what's coming, so you can see it (and run for a moon spring, or not).
export function foretell(k, f) {
  if (f < 0.5) { if (k.corrNext) k.corrNext = ''; return; }
  if (f >= WARN_AT && !k.corrNext) { k.corrNext = pickEvent(k); ring(k.x, k.y, VIOLET, 3, 24, 0.4); addText(k.x, k.y - 36, EVENTS[k.corrNext].name, EVENTS[k.corrNext].color, true); sfx.chime(); }
}
// The bar is full. Returns which event starts (corruption.js brings out the shadow itself).
export function startEvent(k) {
  let n = k.corrNext; if (!EVENTS[n] || (n === 'greed' && !others(k).length)) n = pickEvent(k);
  const o = memo(k), m = lockedRoom(); o.last = n; o.t = 0; o.n = 0; o.level = G.level; o.start = m; o.room = null;
  k.corrNext = ''; k.corrEv = n; k.corrEvK = 1;
  if (n === 'shadow') return n;
  banner(EVENTS[n].name, 'red'); shake(4);
  ring(k.x, k.y, VIOLET, 5, 60, 0.6); ring(k.x, k.y, VIOLET_L, 2, 36, 0.4); spark(k.x, k.y, 12, VIOLET, 26, 160, 0.8);
  if (n === 'black') G.surgeBlast?.(k); else if (n === 'greed') sfx.devour(); else sfx.shadowRise();
  return n;
}
export function endEvent(k) {
  if (!k.corrEv) return; const n = k.corrEv; k.corrEv = ''; k.corrEvK = 0; k.corr = 0; k.corrFlash = 0.6; if (n === 'shadow') return;
  for (const e of G.enemies) if (e.blind) e.blind = false;
  if (!k.dead) { spark(k.x, k.y, 12, VIOLET_L, 14, 90, 0.6); ring(k.x, k.y, VIOLET_L, 3, 30, 0.4); }
}
// Host, each frame while one is going on (not the shadow).
export function tickEvent(k, dt, max) {
  const n = k.corrEv, ev = EVENTS[n], o = memo(k); if (!ev || k.dead) return endEvent(k);
  const on = fighting(k);
  if (ev.time && (on || n === 'greed')) o.t += dt;
  if (n === 'tide') { // waits for the next fight, then lasts until it's won
    const m = lockedRoom();
    if (o.room ? o.room.cleared || G.level !== o.level : false) return endEvent(k);
    if (G.level !== o.level) { o.level = G.level; o.start = null; }
    if (!o.room && m && m !== o.start && m.type !== 'boss' && !m.cleared) { o.room = m; for (const e of G.enemies) soak(e, k); }
    if (!m) o.start = null;
    if (o.room && m) k.corrEvK = clamp(1 - ((m.wave || 0) - 0.5) / Math.max(1, m.waves?.length || 1), 0.12, 1);
  } else k.corrEvK = Math.max(0, 1 - o.t / ev.time);
  if (n === 'dark') { // until the room you're in (or the next one) is won
    if (!o.room) o.room = o.start && !o.start.cleared ? o.start : lockedRoom();
    if (o.room?.cleared) return endEvent(k);
  }
  if (n === 'greed') for (const f of others(k)) {
    const d = Math.min(f.maxHp * GREED / ev.time * dt, Math.max(0, f.hp - 1)); f.hp -= d; k.hp = Math.min(k.maxHp, k.hp + d * 0.5);
    o.took = o.took || new Map(); const q = (o.took.get(f) || 0) + d; o.took.set(f, q);
    if (Math.floor(o.t) !== o.n && q >= 1) { addText(f.x, f.y - 30, '-' + Math.round(q), '#ff7a8a'); addText(k.x, k.y - 30, '+' + Math.round(q * 0.5), '#7dff9a'); o.took.set(f, 0); }
  }
  if (n === 'greed') o.n = Math.floor(o.t);
  if (n === 'black') { k.surgeT = Math.max(k.surgeT || 0, 0.3); if (on) k.hp = Math.max(Math.min(1, k.hp), k.hp - k.maxHp * DRAIN * dt); }
  if (n === 'fall' && on && (o.n -= dt) <= 0 && ev.time - o.t > 0.8) { o.n = 0.5; dropRock(k); }
  if (n === 'pull' && on) drag(k, dt);
  if (ev.time && o.t >= ev.time) return endEvent(k);
  k.corr = max * k.corrEvK;
}

// ---------------- MOONTIDE
function soak(e) { if (e.tide || e.boss || !foe(e) || e.master) return; e.moon = e.tide = true; e.hp = Math.round(e.hp * TIDE.hp); e.maxHp = Math.round(e.maxHp * TIDE.hp); }
export function tideSpawn(e) { // (a monster just appeared)
  if (party().some(k => k.corrEv === 'tide' && memo(k).room && !memo(k).room.cleared)) { soak(e); spark(e.x, e.y, 6, VIOLET, 10, 90); }
}
// Every monster's turn to act goes through here (main.js).
export function monsterTurn(e, k, dt) {
  if (e.kind !== 'shadow' && !e.prop && !e.boss) blindness(e, k, dt);
  if (!e.tide) return e.update(dt);
  const d = G.dmgMul; G.dmgMul = d * TIDE.dmg; try { e.update(dt); } finally { G.dmgMul = d; }
}

// ---------------- NEW MOON: a monster only finds you when you're close for a moment, or when you hit it
function blindness(e, k, dt) {
  if (k.corrEv !== 'dark') { if (e.blind) e.blind = false; return; }
  if (e.flash > 0) e.awareT = G.t + 4;
  const d = dist(e.x, e.y, k.x, k.y); e.seeT = clamp((e.seeT || 0) + (d < SEEN ? dt : -dt * 0.5), 0, 0.8);
  if (e.seeT >= 0.8) e.awareT = G.t + 2.5;
  const aware = (e.awareT || 0) > G.t || (!e.blind && ATTACKING.has(e.state));
  if (e.blind && aware) addText(e.x, e.y - e.z - e.h - 8, '!', '#ffe066', true);
  e.blind = !aware;
  if (e.blind) { // wanders about, not doing much (stunned for exactly this frame, so its own thinking waits)
    e.stun = Math.max(e.stun, dt); e.wanderA = (e.wanderA ?? rand(0, TAU)) + rand(-2.5, 2.5) * dt; e.ivx += Math.cos(e.wanderA) * 190 * dt; e.ivy += Math.sin(e.wanderA) * 150 * dt; e.moving = true;
  }
}
export function curseDmg(k, e) { return k.corrEv === 'dark' && !e.prop ? (e.blind ? 2 : 1.15) : 1; } // (what a weapon hit is multiplied by)

// ---------------- BLACK MOON: every weapon hit bursts, hurting whatever is around what you hit
export function curseHit(k, e, dmg) {
  if (k.corrEv !== 'black' || isClient() || e.prop) return; const o = memo(k); if (G.t - (o.burst || 0) < 0.07) return; o.burst = G.t;
  ring(e.x, e.y, VIOLET, 3, 32, 0.3); spark(e.x, e.y, e.h / 2, Math.random() < 0.5 ? VIOLET : '#1b1626', 8, 130, 0.5);
  for (const q of G.enemies) { if (!foe(q) || q === e) continue; const dx = q.x - e.x, dy = (q.y - e.y) / 0.65, d = Math.hypot(dx, dy); if (d < 36 + q.r) q.hurt(Math.max(1, Math.round(dmg * 0.4)), dx / (d || 1), dy / (d || 1), 60, false); }
}

// ---------------- MOONFALL
const FALL = 1.05, ROCK_R = 26;
function dropRock(k) {
  const near = G.enemies.filter(e => foe(e) && dist(e.x, e.y, k.x, k.y) < 190), at = near.length && Math.random() < 0.5 ? near[Math.floor(Math.random() * near.length)] : k;
  for (let i = 0; i < 12; i++) {
    const a = rand(0, TAU), r = at === k ? rand(0, 85) : rand(0, 14), x = at.x + Math.cos(a) * r, y = at.y + Math.sin(a) * r * 0.7; if (!free(x, y, 5)) continue;
    G.level.things.push({ kind: 'moonrock', x: Math.round(x), y: Math.round(y), t: 0, flip: Math.random() < 0.5, room: zoneAt(x, y) }); return;
  }
}
function rockLands(t) {
  t.hit = true; shake(2); sfx.boom(); ring(t.x, t.y, '#dfe6ff', 4, ROCK_R + 4, 0.4); spark(t.x, t.y, 3, '#dfe6ff', 12, 130, 0.6); spark(t.x, t.y, 3, VIOLET, 8, 100, 0.5);
  const near = (o, r) => Math.hypot(o.x - t.x, (o.y - t.y) / 0.62) < ROCK_R + r;
  for (const e of G.enemies) if (foe(e) && near(e, e.r * 0.6)) { const dx = e.x - t.x, dy = e.y - t.y, d = Math.hypot(dx, dy) || 1; e.hurt(Math.round(34 + 12 * G.tier), dx / d, dy / d, 180, true); }
  for (const q of party()) if (!q.dead && near(q, 2)) ctxRun(q, () => q.hurt(Math.round(15 * G.dmgMul), t.x, t.y - 4, { heavy: true }));
}
export function tickRocks() { // host, once a frame (specials.js moves their clocks)
  const L = G.level; if (!L) return; let gone = false;
  for (const t of L.things) if (t.kind === 'moonrock') { if (t.t >= FALL && !t.hit) rockLands(t); if (t.t > FALL + 0.5) gone = t.gone = true; }
  if (gone) L.things = L.things.filter(t => !t.gone);
}
const ROCK = {
  draw(ctx, t) {
    if (t.t < FALL) {
      const k = t.t / FALL; if (!warnCircle(ctx, t.x, t.y, ROCK_R, ROCK_R * 0.62, k)) { ctx.globalAlpha = 0.4; ctx.strokeStyle = '#ff4d5e'; ctx.beginPath(); ctx.ellipse(t.x, t.y, ROCK_R, ROCK_R * 0.62, 0, 0, TAU); ctx.stroke(); } ctx.globalAlpha = 1;
      const h = (1 - k * k) * 190, im = pic('crystalD'); if (!im || h > 170) return; const x = Math.round(t.x), y = Math.round(t.y - h);
      ctx.fillStyle = '#dfe6ff'; for (let i = 1; i < 7; i++) { ctx.globalAlpha = 0.35 * (1 - i / 7); ctx.fillRect(x - 5 + (i * 5) % 11, y - im.height - i * 7, 1, 6); ctx.fillRect(x + 4 - (i * 7) % 9, y - im.height + 4 - i * 6, 1, 5); }
      ctx.globalAlpha = 1; ctx.save(); ctx.translate(x, y - (im.height >> 1)); ctx.scale(t.flip ? -1 : 1, -1); ctx.drawImage(im, -(im.width >> 1), -(im.height >> 1)); ctx.restore(); // (point first)
    } else if (FA.on && t.t < FALL + 0.45) fxOnce(ctx, 'crit', { dark: '#3a3470', mid: '#a9b4f0', light: '#ffffff' }, (t.t - FALL) / 0.45, t.x, t.y - 6, { s: 0.9 });
    ctx.globalAlpha = 1;
  },
  light: t => [t.x, t.y - 6, t.t < FALL ? 40 : 80, 0.7, '#cdd6ff', t.t < FALL ? 0.2 : 0.4],
};

// ---------------- GRAVITY
function drag(k, dt) {
  for (const e of G.enemies) {
    if (!foe(e) || e.boss || e.hidden) continue; const dx = k.x - e.x, dy = k.y - e.y, d = Math.hypot(dx, dy); if (d > 175 || d < 22) continue;
    const f = 430 * (1 - (e.kbRes || 0) * 0.5) * dt; e.ivx += dx / d * f; e.ivy += dy / d * f;
  }
  for (const b of G.projectiles) {
    if (b.owner !== 'enemy') continue; const dx = k.x - b.x, dy = k.y - b.y, d = Math.hypot(dx, dy); if (d > 150 || d < 8) continue;
    const s = Math.hypot(b.vx, b.vy); b.vx += dx / d * 190 * dt; b.vy += dy / d * 190 * dt; const q = s / (Math.hypot(b.vx, b.vy) || 1); b.vx *= q; b.vy *= q; // (bends, doesn't speed up)
  }
  for (const d of G.drops) { if (d.still || d.dead) continue; const dx = k.x - d.x, dy = k.y - d.y, q = Math.hypot(dx, dy); if (q > 9 && q < 200) { d.x += dx / q * 70 * dt; d.y += dy / q * 70 * dt; } }
}

// ---------------- what it looks like
export function drawCursesGround(ctx) {
  for (const k of party()) {
    if (k.dead || !k.corrEv) continue; const x = Math.round(k.x), y = Math.round(k.y);
    if (k.corrEv === 'pull' || k.corrEv === 'black') { // rings of dots, falling in (gravity) or welling out (black moon)
      const inw = k.corrEv === 'pull', R = inw ? 92 : 30; ctx.fillStyle = inw ? '#8fd0ff' : VIOLET;
      for (let j = 0; j < (inw ? 3 : 2); j++) { let u = (G.t * (inw ? 0.55 : 0.9) + j / (inw ? 3 : 2)) % 1; if (inw) u = 1 - u; const r = 8 + R * u, n = Math.round(r * 1.1); ctx.globalAlpha = 0.5 * Math.sin(Math.PI * u); for (let i = 0; i < n; i++) { const a = i / n * TAU + G.t * (inw ? 1.2 : 0.4); ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.55), 1, 1); } }
    }
    if (k.corrEv === 'tide') { ctx.globalAlpha = 0.75; ctx.fillStyle = '#160a26'; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + Math.sin(G.t * 0.7 + i) * 0.3, r = 9 + 5 * Math.sin(G.t * 1.6 + i * 2.1); ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.45, 7, 3, 0, 0, TAU); ctx.fill(); } } // your shadow, spilling over the floor
    ctx.globalAlpha = 1;
  }
}
export function drawCursesOver(ctx) { // GREED: their life running to you, bead by bead
  for (const k of party()) if (k.corrEv === 'greed' && !k.dead) for (const o of others(k)) {
    const dx = k.x - o.x, dy = k.y - o.y, d = Math.hypot(dx, dy) || 1, n = Math.min(40, Math.ceil(d / 9));
    for (let i = 0; i < n; i++) { const u = (i / n + G.t * 0.9) % 1, w = Math.sin(u * Math.PI) * Math.sin(u * 9 + G.t * 5) * 7; ctx.globalAlpha = 0.9 * Math.sin(Math.PI * u) + 0.1; ctx.fillStyle = i % 3 ? '#e0405a' : '#ffb0b8'; const s = i % 4 ? 1 : 2; ctx.fillRect(Math.round(o.x + dx * u - dy / d * w), Math.round(o.y - 11 + dy * u + dx / d * w), s, s); }
    ctx.globalAlpha = 1;
  }
}
let night = 0, hole = null;
export function drawNight(ctx, cam, w, h) { // NEW MOON, on that knight's own screen only
  const k = G.me, want = k && k.corrEv === 'dark' && !k.dead ? 1 : 0; night += (want - night) * 0.06; if (night < 0.01) { night = 0; return; }
  const S = 256; if (!hole) { hole = document.createElement('canvas'); hole.width = hole.height = S; const x = hole.getContext('2d'), g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); g.addColorStop(0, 'rgba(5,4,14,0)'); g.addColorStop(0.42, 'rgba(5,4,14,0.05)'); g.addColorStop(0.72, 'rgba(5,4,14,0.72)'); g.addColorStop(1, 'rgba(5,4,14,0.95)'); x.fillStyle = g; x.fillRect(0, 0, S, S); }
  const R = (G.level?.rooms.some(m => m.active && m.type === 'boss' && !m.cleared) ? 210 : 128) + Math.sin(G.t * 1.7) * 3, x0 = Math.round(k.x - R), y0 = Math.round(k.y - 10 - R), x1 = Math.round(k.x + R), y1 = Math.round(k.y - 10 + R), X = cam.x - 20, Y = cam.y - 20, X1 = cam.x + w + 20, Y1 = cam.y + h + 20;
  ctx.save(); ctx.globalAlpha = night; ctx.imageSmoothingEnabled = true; ctx.fillStyle = 'rgba(5,4,14,0.95)';
  if (y0 > Y) ctx.fillRect(X, Y, X1 - X, y0 - Y); if (y1 < Y1) ctx.fillRect(X, y1, X1 - X, Y1 - y1); if (x0 > X) ctx.fillRect(X, y0, x0 - X, y1 - y0); if (x1 < X1) ctx.fillRect(x1, y0, X1 - x1, y1 - y0);
  ctx.drawImage(hole, x0, y0, x1 - x0, y1 - y0); ctx.restore();
}
// Corruption showing on your knight: violet cracks spreading from the heart once the bar is nearly full (corrLook; drawn over the body only, player.js).
const CRACKS = [[[-1, 0], [-1, 1], [-2, 2], [-3, 2], [-3, 3], [-4, 4]], [[1, 0], [2, -1], [2, -2], [3, -3], [3, -4], [4, -5], [3, -6], [4, -7]], [[0, 1], [0, 2], [1, 3], [1, 4], [0, 5], [1, 6], [1, 7]], [[-1, -1], [-2, -2], [-2, -3], [-3, -4], [-2, -5], [-3, -6], [-4, -7], [-3, -8], [-4, -9], [-4, -10]], [[2, 1], [3, 1], [4, 2], [4, 3], [5, 4]], [[-2, 3], [-2, 4], [-3, 5], [-2, 6], [-3, 7]]];
export function drawCracks(g, k, x, y, unit) { // unit: how many of its dots make one screen pixel's worth
  const q = corrLook(k); if (q <= 0) return; const a0 = g.globalAlpha, s = k.face < 0 ? -1 : 1, pulse = 0.75 + 0.25 * Math.sin(G.t * (3 + q * 4));
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = '#7a35e0'; g.globalAlpha = 0.16 * q * pulse; g.fillRect(x - 30 * unit, y - 40 * unit, 60 * unit, 44 * unit);
  CRACKS.forEach((c, j) => { const n = Math.ceil(c.length * clamp(q * 1.25 - j * 0.05, 0, 1)); for (let i = 0; i < n; i++) { g.globalAlpha = pulse; g.fillStyle = i === n - 1 ? '#f4e2ff' : i % 3 ? '#b05fff' : '#d9a8ff'; g.fillRect(x + (c[i][0] * s - 0.5) * unit, y + (c[i][1] - 9) * unit, unit, unit); } });
  g.globalAlpha = a0; g.globalCompositeOperation = 'source-over';
}
export function initCurses() { G.drawCracks = drawCracks; SPECIAL.moonrock = ROCK; G.curseDmg = curseDmg; G.curseHit = curseHit; }
