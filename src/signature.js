// Signature effects: what makes a better weapon FEEL better, not just hit harder.
//
//  1. Slash styles. Every Rare+ weapon's swings leave its own trail instead of the plain crystal crescent:
//     ember flames, frost shards, crackling lightning, dripping venom, twinkling moon stars, wind lines,
//     rock chips, blood spatter, and VOID tears (Shadow Fangs / Shadow Scythe) that rip open along the
//     swing and snap shut. The higher the rarity, the more of it there is. Hits get a matching burst.
//  2. Signature charge attacks for the Legendary and Godlike weapons (see `sig` in weapons.js):
//     lunar_fan · void_step · fire_line · thunder_call · fire_trail · starfall · storm_volley · eclipse ·
//     soul_reap · godslayer. Plus Sun/Storm Aegis parries and the Comet Flail's release.

import { G, rand, TAU, dist, shake, hitstop, ROOM } from './state.js';
import { spark, ring, dust } from './fx.js';
import { spell, blast, enemiesIn, burn, chill, ELEMENTS } from './skills.js';
import { solidAt } from './world.js';
import { FA, fxAt, fxLoop, fxOnce, fxSlash, pixLine, pixRing, itemAt } from './fx_art.js';
import { sfx } from './sfx.js';

let PALS = null;
const pal = k => (PALS ||= {
  ...ELEMENTS,
  void:    { dark: '#06030c', mid: '#7b34e8', light: '#e2c8ff' },
  crimson: { dark: '#5a0f20', mid: '#e8304a', light: '#ffb0bc' },
  blood:   { dark: '#4a0d12', mid: '#c0262f', light: '#ff9a9a' },
})[k];

// Which trail each weapon leaves ('glint' = its crystal color with a bright star at the blade tip).
export const STYLE = {
  twin_blades: 'glint', jade_scimitar: 'venom', frostbrand: 'frost', ember_saber: 'ember', moonblade: 'moon', ember_rime: 'ember',
  fang_knives: 'blood', venom_kris: 'venom', shadow_fangs: 'void', thornfangs: 'venom', puffcap_maul: 'venom', antler_lance: 'glint',
  claymore: 'glint', obsidian_cleaver: 'stone', dragonfang: 'ember', crimson_godslayer: 'crimson',
  iron_maul: 'glint', geode_crusher: 'stone', thunder_hammer: 'storm',
  war_pike: 'glint', trident: 'frost', halberd: 'blood', dragon_lance: 'ember',
  iron_knuckles: 'blood', magma_fists: 'ember', storm_fists: 'storm',
  bone_reaper: 'glint', shadow_scythe: 'void', twin_sickles: 'venom', soul_harvester: 'gale',
  morning_star: 'blood', venom_flail: 'venom', comet_flail: 'ember',
};

export function slashStyle(w, hand) {
  const kind = w && ((hand && w.handStyle?.[hand]) || STYLE[w.key]); // (Ember & Rime: a fire trail and an ice trail)
  if (!kind) return null;
  return { kind, lvl: w.rarity || 1, pal: kind === 'glint' ? null : pal(kind), linger: kind === 'void' ? 0.45 : 0, draw: drawSlashFx, stab: (...a) => STAB(...a) };
}

// A slash's style arriving from another player has lost its drawing functions on the way (functions can't be sent): put them back.
export const reviveStyle = st => st && typeof st.draw !== 'function' ? { ...st, draw: drawSlashFx, stab: (...a) => STAB(...a) } : st;

export const SIG_RAW = { arrowHit: (k, a) => arrowHit0(...a), sigHit: (k, a) => sigHit0(...a), chargeSig: (k, a) => chargeSig0(k, ...a.slice(1)), parrySig: (k, a) => parrySig0(k, ...a.slice(1)), whirlSig: (k, a) => whirlSig0(k, ...a.slice(1)) };

// ---------------- ARROW BURSTS: what each bow's arrows do when they hit (see arrows.js for how they look).
// e = the monster the arrow hit (it already took the arrow, so the burst skips it), or null where an arrow ended.
export const arrowHit = (look, x, y, dmg, power, e) => G.mirrored ? G.mirrored('arrowHit', G.player, [look, x, y, dmg, power, e], () => arrowHit0(look, x, y, dmg, power, e)) : arrowHit0(look, x, y, dmg, power, e);
G.arrowHit = arrowHit;
function arrowHit0(look, x, y, dmg, power, e0) {
  const P = G.player, big = power ? 1.5 : 1;
  const around = (r, d, kb, stun = 0) => { for (const e of enemiesIn(x, y, r)) if (!e.dead && e !== e0) P.hitEnemy(e, Math.max(1, Math.round(d)), (e.x - x) || 1, e.y - y, kb, false, stun); };
  if (look === 'longbow') spark(x, y, 6, '#ffffff', 6, 110, 0.25);
  if (look === 'frost_bow') { // shatters into a little frost burst
    ring(x, y, '#bff0ff', 2, 16 * big, 0.25); spark(x, y, 6, '#e8fbff', 10, 120, 0.4); spark(x, y, 6, '#8fe3ff', 6, 80, 0.3);
    around(16 * big, dmg * 0.35, 60);
    for (const e of enemiesIn(x, y, 16 * big)) if (!e.dead) chill(e, 1.5);
  }
  if (look === 'arbalest') { spark(x, y, 6, '#eef1f8', 10, 150, 0.3); spark(x, y, 6, '#ffd34a', 4, 120, 0.2); ring(x, y, '#c8ccd8', 2, 10 * big, 0.15); }
  if (look === 'briar_bow') { // brambles spring up where it lands
    ring(x, y, '#8ac068', 2, 18 * big, 0.25); spark(x, y, 5, '#f0708c', 5, 70, 0.4); around(18 * big, dmg * 0.25, 0);
    const n = big > 1 ? 7 : 5, R0 = 18 * big, a0 = rand(0, TAU); let tick = 0.4;
    spell({ layer: 'ground', life: 1.6, update(dt) { tick -= dt; if (tick <= 0) { tick = 0.4; for (const e of enemiesIn(x, y, R0)) if (!e.dead && !e.prop) { P.hitEnemy(e, Math.max(1, Math.round(dmg * 0.1)), 0, 1, 0, false, 0); chill(e, 0.5); } } return this.t < this.life; },
      stand() { const k = Math.min(1, this.t * 6, (this.life - this.t) * 5); return Array.from({ length: n }, (_, i) => { const a = a0 + i * TAU / n, d = i ? R0 * 0.6 : 0, X = Math.round(x + Math.cos(a) * d), Y = Math.round(y + Math.sin(a) * d * 0.6), H = Math.round((8 + (i * 5) % 5) * k); return { x: X, y: Y, draw: ctx => { ctx.fillStyle = '#14101c'; ctx.fillRect(X - 2, Y - H, 4, H + 1); ctx.fillStyle = '#6a8a48'; ctx.fillRect(X - 1, Y - H + 1, 2, H - 1); ctx.fillStyle = '#e8f0c8'; ctx.fillRect(X - 1, Y - H, 1, 2); if (i % 2) { ctx.fillStyle = '#f0708c'; ctx.fillRect(X, Y - H - 1, 2, 2); } } }; }); } });
  }
  if (look === 'moonbow') { // a pulse of moonlight
    ring(x, y, '#b9b2ff', 2, 15 * big, 0.3); ring(x, y, '#f1efff', 1, 9 * big, 0.2); spark(x, y, 8, '#f1efff', 8, 90, 0.45);
    around(15 * big, dmg * 0.3, 50);
  }
  if (look === 'storm_repeater') { // arcs on to the nearest other monster
    let to = null, bd = 70; for (const e of G.enemies) { if (e.dead || e === e0 || e.prop) continue; const d = dist(e.x, e.y, x, y); if (d < bd) { bd = d; to = e; } }
    if (to) {
      const pts = [[x, y - 8]]; for (let i = 1; i < 5; i++) pts.push([x + (to.x - x) * i / 5 + rand(-4, 4), y - 8 + (to.y - y) * i / 5 + rand(-4, 4)]); pts.push([to.x, to.y - 8]);
      spell({ layer: 'air', life: 0.14, update() { return this.t < this.life; }, draw(ctx) { const a = 1 - this.t / this.life; ctx.globalAlpha = 0.6 * a; zig(ctx, pts, '#f2d43a', 3); ctx.globalAlpha = a; zig(ctx, pts, '#ffffff', 1); ctx.globalAlpha = 1; }, light() { return [to.x, to.y, 40, 0.8, '#fffbc2', 0.4]; } });
      P.hitEnemy(to, Math.max(1, Math.round(dmg * 0.5)), (to.x - x) || 1, to.y - y, 60, false, 0.2);
      spark(to.x, to.y, 8, '#f2d43a', 6, 100, 0.25);
    }
  }
  if (look === 'heavenpiercer') { lightBurst(x, y, 24 * big); around(24 * big, dmg * 0.5, 160, 0.15); }
}
// An explosion of light: a white flash, a gold ring and rays shooting out.
function lightBurst(x, y, r) {
  const spin = rand(0, TAU);
  spell({ layer: 'air', life: 0.32, update() { return this.t < this.life; },
    draw(ctx) {
      const k = this.t / this.life, a = 1 - k, cy = y - 8;
      if (FA.on) { const P = { dark: '#c98a1a', mid: '#ffe066', light: '#fff3c4' }; fxOnce(ctx, 'flash', P, k, x, cy, { s: r / 22 }); fxOnce(ctx, 'crit', P, k, x, cy, { s: r / 16, rot: spin }); fxOnce(ctx, 'stars', P, k, x, cy, { s: r / 34 }); return; }
      ctx.globalAlpha = 0.55 * a; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, cy, r * (0.35 + 0.5 * k), 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.9 * a; ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, cy, r * (0.5 + 0.7 * k), 0, TAU); ctx.stroke();
      ctx.lineWidth = 1;
      for (let i = 0; i < 8; i++) { // rays
        const an = spin + i * TAU / 8, r0 = r * (0.3 + 0.6 * k), r1 = r * (0.7 + 1.1 * k);
        ctx.strokeStyle = i % 2 ? '#fff3c4' : '#ffffff'; ctx.beginPath(); ctx.moveTo(x + Math.cos(an) * r0, cy + Math.sin(an) * r0 * 0.8); ctx.lineTo(x + Math.cos(an) * r1, cy + Math.sin(an) * r1 * 0.8); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    light() { return [x, y - 8, r * 3, 1, '#fff3c4', 0.6 * (1 - this.t / this.life)]; } });
  spark(x, y, 8, '#ffe066', 10, 140, 0.4); spark(x, y, 8, '#ffffff', 8, 100, 0.3);
}

// ---------------- little helpers
let EMIT = true; // (a slash is drawn in two halves; only one of them spawns particles)
const part = (x, y, z, vx, vy, vz, grav, life, color, size = 1) => EMIT && G.particles.push({ x, y, z, vx, vy, vz, grav, life, max: life, color, size });
function later(t, fn) { spell({ life: t, update() { if (this.t >= this.life) { fn(); return false; } } }); }
function star(ctx, x, y, s, c1, c2) {
  if (s > 1 && fxAt(ctx, 'hit', { dark: c2, mid: c2, light: c1 }, 2, x, y, { s: s / 9 })) return;
  ctx.fillStyle = c1;
  ctx.fillRect(Math.round(x - s), Math.round(y), s * 2 + 1, 1); ctx.fillRect(Math.round(x), Math.round(y - s), 1, s * 2 + 1);
  if (s > 1) { ctx.fillStyle = c2; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); }
}
function zig(ctx, pts, col, w) { if (FA.on) { for (let i = 1; i < pts.length; i++) pixLine(ctx, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], col, w); return; } ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
// A tear in space: a jagged black slit with a purple glow, `open` 0..1.
function tear(ctx, x, y, ang, len, open, seed, P) {
  if (open <= 0.02) return;
  if (FA.on) { // a slit in the air with the swirling dark behind it
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(ang + Math.PI / 2); const s = len / 82; ctx.scale(Math.max(0.12, open * 0.42), 1); ctx.globalAlpha = 1;
    fxLoop(ctx, 'portal', { dark: '#06030c', mid: '#3a1478', light: P.light }, 0, 0, { s, ph: seed, fps: 16 }); ctx.restore();
    if (open > 0.6) fxLoop(ctx, 'arcs', P, x, y, { s: len / 60, ph: seed, a: 0.7 }); return;
  }
  const ca = Math.cos(ang), sa = Math.sin(ang), N = 7, top = [], bot = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, along = (u - 0.5) * len, j1 = ((seed * (i + 3) * 7919) % 100) / 100, j2 = ((seed * (i + 5) * 104729) % 100) / 100;
    const hw = open * Math.sin(Math.PI * u) * (2.2 + 2.2 * j1);
    top.push([x + ca * along - sa * hw, y + sa * along + ca * hw]);
    bot.push([x + ca * along + sa * hw * (0.6 + j2), y + sa * along - ca * hw * (0.6 + j2)]);
  }
  const shape = grow => {
    ctx.beginPath();
    top.forEach(([px, py], i) => { const dx = px - x, dy = py - y; (i ? ctx.lineTo : ctx.moveTo).call(ctx, x + dx * grow, y + dy * grow); });
    for (let i = bot.length - 1; i >= 0; i--) { const dx = bot[i][0] - x, dy = bot[i][1] - y; ctx.lineTo(x + dx * grow, y + dy * grow); }
    ctx.closePath(); ctx.fill();
  };
  ctx.globalAlpha = 0.35 * open; ctx.fillStyle = P.mid; shape(1.7);
  ctx.globalAlpha = 0.9; ctx.fillStyle = P.light; shape(1.18);
  ctx.globalAlpha = 1; ctx.fillStyle = P.dark; shape(1);
  if (open > 0.5) { ctx.fillStyle = P.light; const k = (G.t * 7 + seed) % 1; ctx.fillRect(Math.round(x + ca * (k - 0.5) * len * 0.6), Math.round(y + sa * (k - 0.5) * len * 0.6), 1, 1); }
}

// ---------------- 1. slash trails (called by drawSlashes in fx.js, after the crescent)
function drawSlashFx(ctx, s, cx, cy, tail, head, R, fade, emit = true) {
  EMIT = emit;
  try { slashFx(ctx, s, cx, cy, tail, head, R, fade); } finally { EMIT = true; }
}
function slashFx(ctx, s, cx, cy, tail, head, R, fade) {
  const st = s.style, P = st.pal, lvl = st.lvl, p = s.owner;
  const dz = Math.max(4, p.y - p.cy), swinging = s.t < s.active + 0.02;
  const at = (a, r = R - s.w * 0.4) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  const [hx, hy] = at(head);
  const dirA = head + (s.to > s.from ? Math.PI / 2 : -Math.PI / 2); // the way the blade is moving
  const emit = n => { for (let i = 0; i < n; i++) if (Math.random() < 0.55) return true; return false; };
  ctx.save();
  switch (st.kind) {
    case 'glint': {
      if (swinging || s.t < s.life0) { const sz = 2 + lvl + (swinging ? 1 : 0); ctx.globalAlpha = fade; star(ctx, hx, hy, sz, '#ffffff', '#ffffff'); }
      break;
    }
    case 'ember': {
      if (swinging) for (let i = 0; i < lvl; i++) { const [x, y] = at(rand(tail, head), R - rand(0, s.w)); part(x, y + dz, dz, rand(-25, 25), rand(-12, 12), rand(25, 60), -30, rand(0.3, 0.55), [P.mid, P.light, '#ffef9a'][i % 3], i % 3 ? 1 : 2); }
      if (lvl >= 2) for (let i = 0; i < 4 + lvl * 2; i++) { // flame tongues licking off the outside of the arc
        const u = (i + 0.5) / (4 + lvl * 2), a = tail + (head - tail) * u, fl = (2 + lvl) * (0.6 + 0.4 * Math.sin(G.t * 40 + i * 2.1)) * fade * Math.sin(Math.PI * u);
        if (fl < 0.8) continue;
        const [bx, by] = at(a, R - 1), ox = Math.cos(a), oy = Math.sin(a);
        if (fxLoop(ctx, 'flame', P, bx, by, { s: 0.1 + fl * 0.035, rot: (a + Math.PI / 2) * 0.6, ph: i * 5, fps: 18, a: fade })) continue;
        ctx.globalAlpha = 0.9 * fade; ctx.fillStyle = P.mid;
        ctx.beginPath(); ctx.moveTo(bx - oy * 2, by + ox * 2); ctx.lineTo(bx + ox * fl * 1.6, by + oy * fl * 1.6 - fl * 0.5); ctx.lineTo(bx + oy * 2, by - ox * 2); ctx.fill();
        ctx.fillStyle = P.light; ctx.fillRect(Math.round(bx + ox * fl * 0.6), Math.round(by + oy * fl * 0.6 - 1), 1, 1);
      }
      break;
    }
    case 'frost': {
      if (swinging) for (let i = 0; i < lvl; i++) { const [x, y] = at(rand(tail, head), R - rand(0, s.w)); part(x, y + dz, dz, rand(-30, 30), rand(-15, 15), rand(20, 50), 300, 0.5, i % 2 ? P.light : '#ffffff', 1); }
      s.shards ||= Array.from({ length: 3 + lvl * 2 }, () => ({ u: rand(0.1, 0.95), r: rand(-3, 4), h: rand(3, 4 + lvl) }));
      for (const sh of s.shards) { // ice shards frozen along the trail
        const a = s.from + (s.to - s.from) * sh.u;
        if ((s.to > s.from ? a > head : a < head) && swinging) continue;
        const [x, y] = at(a, R + sh.r), h = sh.h * fade, ox = Math.cos(a), oy = Math.sin(a);
        if (itemAt(ctx, 'shard', x, y, { rot: a, s: h / 8, a: fade })) continue;
        ctx.globalAlpha = fade; ctx.fillStyle = P.mid;
        ctx.beginPath(); ctx.moveTo(x + ox * h, y + oy * h); ctx.lineTo(x - oy * 1.5, y + ox * 1.5); ctx.lineTo(x - ox * h * 0.4, y - oy * h * 0.4); ctx.lineTo(x + oy * 1.5, y - ox * 1.5); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
      break;
    }
    case 'storm': {
      for (let b = 0; b < (lvl >= 3 ? 2 : 1); b++) { // lightning crawling along the arc, new shape every frame
        const pts = []; const N = 9;
        for (let i = 0; i <= N; i++) pts.push(at(tail + (head - tail) * i / N, R - s.w * 0.4 + rand(-3, 3) * (i && i < N ? 1 : 0)));
        ctx.globalAlpha = 0.6 * fade; zig(ctx, pts, P.mid, 3); ctx.globalAlpha = fade; zig(ctx, pts, '#ffffff', 1);
      }
      if (EMIT && swinging && Math.random() < 0.6) spark(hx, hy + dz, dz, P.light, 2 + lvl, 120, 0.2);
      break;
    }
    case 'venom': {
      if (swinging) for (let i = 0; i < lvl; i++) { const [x, y] = at(rand(tail, head), R - rand(0, s.w)); part(x, y + dz, dz, rand(-8, 8), rand(-4, 4), rand(0, 15), 260, rand(0.5, 0.8), i % 2 ? P.mid : P.dark, 2); }
      if (lvl >= 2) for (let i = 0; i < 2 + lvl; i++) { // little bubbles riding the arc
        const u = ((i * 0.37 + s.t * 1.5) % 1), a = tail + (head - tail) * u, [x, y] = at(a, R - s.w * 0.5), r = 1 + (i % 2) + lvl * 0.3;
        if (itemAt(ctx, 'gasorb', x, y, { s: r / 5.5, a: fade })) continue;
        ctx.globalAlpha = fade * 0.9; ctx.strokeStyle = P.light; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      }
      break;
    }
    case 'moon': {
      const n = 3 + lvl * 2;
      for (let i = 0; i < n; i++) { // twinkling stars left in the arc
        const u = (i + 0.5) / n, a = s.from + (s.to - s.from) * u;
        if ((s.to > s.from ? a > head : a < head)) continue;
        const [x, y] = at(a, R - s.w * (0.2 + 0.6 * ((i * 0.618) % 1))), tw = Math.sin(G.t * 18 + i * 2.4);
        ctx.globalAlpha = fade; star(ctx, x, y, tw > 0.3 ? 2 : 1, i % 2 ? P.light : '#ffffff', P.mid);
      }
      if (swinging && lvl >= 3) part(hx, hy + dz, dz, rand(-15, 15), rand(-8, 8), rand(10, 30), 0, 0.5, P.light, 1);
      break;
    }
    case 'gale': {
      for (let l = 0; l < 2 + (lvl >= 3 ? 1 : 0); l++) { // wind lines streaming past the outside of the arc
        const r = R + 3 + l * 4, sh = 0.25 * l;
        if (fxSlash(ctx, cx, cy, r + 1, tail - sh * 0.2, head - sh * (head - tail) * 0.2, 2, P, fade * (0.8 - l * 0.2))) continue;
        ctx.globalAlpha = fade * (0.8 - l * 0.2); ctx.strokeStyle = l ? P.mid : P.light; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(cx, cy, r, Math.min(tail, head) + sh * Math.abs(head - tail) * 0.3, Math.max(tail, head) - sh * 0.2); ctx.stroke();
      }
      if (swinging) { const [x, y] = at(head, R + 4); part(x, y + dz, dz, Math.cos(dirA) * 90, Math.sin(dirA) * 50, 0, 0, 0.3, P.light, 1); }
      break;
    }
    case 'stone': {
      if (swinging) for (let i = 0; i < lvl; i++) { const [x, y] = at(rand(tail, head), R - rand(0, s.w)); part(x, y + dz, dz, rand(-40, 40), rand(-20, 20), rand(50, 100), 420, 0.6, i % 2 ? P.mid : P.dark, 2); }
      if (EMIT && swinging && s.big && lvl >= 2 && Math.random() < 0.3) dust(hx, hy + dz, 2, P.mid);
      break;
    }
    case 'blood': case 'crimson': {
      const n = st.kind === 'crimson' ? 3 : lvl;
      if (swinging) for (let i = 0; i < n; i++) { const [x, y] = at(rand(tail, head), R - rand(0, s.w * 0.6)); part(x, y + dz, dz, Math.cos(dirA) * rand(40, 110), Math.sin(dirA) * rand(20, 60), rand(20, 60), 380, rand(0.4, 0.7), i % 2 ? P.mid : P.dark, i % 3 ? 1 : 2); }
      if (st.kind === 'crimson') { // a dark red echo of the swing, plus glowing embers of blood
        if (FA.on) fxSlash(ctx, cx, cy, R + 7, tail, head, 4, P, 0.8 * fade); else {
        ctx.globalAlpha = 0.5 * fade; ctx.strokeStyle = P.dark; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx, cy, R + 5, Math.min(tail, head), Math.max(tail, head)); ctx.stroke();
        ctx.globalAlpha = 0.8 * fade; ctx.strokeStyle = P.light; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(cx, cy, R + 5, Math.min(tail, head), Math.max(tail, head)); ctx.stroke(); }
        if (swinging) part(hx, hy + dz, dz, rand(-20, 20), rand(-10, 10), rand(20, 50), -10, 0.6, '#ffe0e4', 1);
      }
      break;
    }
    case 'void': {
      // the swing rips the air: tears open where the blade passes and snap shut after
      s.rifts ||= Array.from({ length: 1 + lvl }, (_, i) => ({ u: (i + 0.6) / (1.3 + lvl), len: rand(9, 13) + lvl * 2, seed: Math.floor(rand(1, 97)), x: null }));
      const shut = s.life0 + 0.25;
      for (const r of s.rifts) {
        const a = s.from + (s.to - s.from) * r.u;
        if (r.x == null) { if (s.to > s.from ? a > head : a < head) continue; [r.x, r.y] = at(a); r.ang = a + Math.PI / 2 + rand(-0.4, 0.4); r.t0 = s.t; }
        const age = s.t - r.t0, open = age < 0.06 ? age / 0.06 : s.t < shut ? 1 : Math.max(0, 1 - (s.t - shut) / 0.12);
        tear(ctx, r.x, r.y, r.ang, r.len, open, r.seed, P);
        if (open > 0.3 && Math.random() < 0.4) { const k = rand(0, TAU); part(r.x + Math.cos(k) * 9, r.y + Math.sin(k) * 6 + dz, dz, -Math.cos(k) * 45, -Math.sin(k) * 30, 0, 0, 0.18, P.mid, 1); }
        if (EMIT && !r.popped && s.t >= shut + 0.1) { r.popped = true; spark(r.x, r.y + dz, dz, P.light, 4, 70, 0.25); }
      }
      break;
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

// Hits with a styled weapon get a burst in its colors (void: a small tear across the enemy).
export const sigHit = (w, e, big) => G.mirrored ? G.mirrored('sigHit', G.player, [w, e, big], () => sigHit0(w, e, big)) : sigHit0(w, e, big); // (co-op: everyone sees it, see net.js)
function sigHit0(w, e, big) {
  const st = slashStyle(w);
  if (!st || e.prop) return;
  const hy = e.y - e.z - e.h / 2;
  if (st.kind === 'glint') { spark(e.x, e.y, e.z + e.h / 2, '#ffffff', 2 + st.lvl, 120, 0.18); return; }
  const P = st.pal;
  spark(e.x, e.y, e.z + e.h / 2, P.mid, 3 + st.lvl * 2, 130, 0.3);
  spark(e.x, e.y, e.z + e.h / 2, P.light, 2 + st.lvl, 90, 0.2);
  if (st.kind === 'void') {
    const ang = rand(-0.8, 0.8) + Math.PI / 4, seed = Math.floor(rand(1, 97)), len = 10 + st.lvl * 3 + (big ? 6 : 0);
    spell({ layer: 'air', x: e.x, y: hy, life: 0.32, update() { return this.t < this.life; },
      draw(ctx) { const k = this.t / this.life, open = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8; tear(ctx, this.x, this.y, ang, len, open, seed, P); ctx.globalAlpha = 1; } });
  }
  if (st.kind === 'crimson' && big) ring(e.x, e.y, P.mid, 2, 18, 0.2);
}

// ---------------- 2. signature charge attacks
// P = the knight, ab = the charged attack (already built), k = charge 0.25..1. Called right after the release.
export const chargeSig = (P, ab, k) => G.mirrored ? G.mirrored('chargeSig', P, [P, ab, k], () => chargeSig0(P, ab, k)) : chargeSig0(P, ab, k); // (co-op: everyone sees it, see net.js)
function chargeSig0(P, ab, k) {
  const sig = ab.sig, ang = P.aim, x0 = P.x, y0 = P.y, ca = Math.cos(ang), sa = Math.sin(ang);
  const when = ab.hitAt === 'end' ? (ab.wind || 0) + (ab.active || 0) : ab.wind || 0;
  const D = f => Math.max(1, Math.round((ab.dmg || 10) * f));
  switch (sig) {
    case 'frostfire': // Ember & Rime: a ring of alternating fire and ice waves, eight at full charge
      later(when, () => {
        const n = k >= 1 ? 8 : 6;
        for (let i = 0; i < n; i++) P.launchWave(ang + i * TAU / n, { dmg: D(0.55), speed: 330, range: 140 + 40 * k, kb: 200, el: i % 2 ? 'frost' : 'ember', big: true });
        for (let i = 0; i < 16; i++) { const a = rand(0, TAU); part(P.x + Math.cos(a) * 16, P.y + Math.sin(a) * 10, 8, Math.cos(a) * 60, Math.sin(a) * 36, 30, 0, 0.6, i % 2 ? '#bff0ff' : '#ffb36b', 1); }
        sfx.fire(); sfx.ice();
      });
      break;

    case 'lunar_fan':
 // Moonblade: a fan of moon crescents, five at full charge
      later(when, () => {
        const n = k >= 1 ? 5 : 3;
        for (let i = 0; i < n; i++) P.launchWave(ang + (i - (n - 1) / 2) * 0.32, { dmg: D(0.6), speed: 360, range: 160 + 40 * k, kb: 180, el: 'moon', big: true });
        for (let i = 0; i < 10; i++) { const a = rand(0, TAU); part(P.x + Math.cos(a) * 20, P.y + Math.sin(a) * 12, 10, Math.cos(a) * 40, Math.sin(a) * 25, 20, 0, 0.6, '#f1efff', 1); }
      });
      break;

    case 'void_step': { // Shadow Fangs: the dash leaves a line of tears in space that snap shut behind you
      const C = pal('void'), rifts = [];
      let lx = P.x, ly = P.y;
      spell({ layer: 'air', life: (ab.dur || 0.2) + 0.75, closing: false,
        update() {
          if (this.t < (ab.dur || 0.2) + 0.02 && dist(P.x, P.y, lx, ly) > 11) { lx = P.x; ly = P.y; rifts.push({ x: P.x, y: P.y - 10, t0: this.t, seed: Math.floor(rand(1, 97)), ang: ang + rand(-0.5, 0.5) }); }
          const shut = (ab.dur || 0.2) + 0.35;
          if (!this.closing && this.t >= shut) { // SNAP: every tear closes at once and hurts whatever is in it
            this.closing = true;
            for (const r of rifts) {
              for (const e of enemiesIn(r.x, r.y + 10, 16)) if (!e.dead) P.hitEnemy(e, D(0.7), e.x - r.x || 1, e.y - r.y, -120, true, 0.25);
              spark(r.x, r.y + 10, 10, C.light, 5, 110, 0.3); spark(r.x, r.y + 10, 10, C.mid, 4, 60, 0.3);
            }
            if (rifts.length) { shake(1.8); hitstop(0.05); sfx.hit(true); }
          }
          return this.t < this.life;
        },
        draw(ctx) {
          const shut = (ab.dur || 0.2) + 0.35;
          for (const r of rifts) {
            const age = this.t - r.t0, open = this.t < shut ? Math.min(1, age / 0.07) * (1 + 0.08 * Math.sin(G.t * 30 + r.seed)) : Math.max(0, 1 - (this.t - shut) / 0.1);
            tear(ctx, r.x, r.y, r.ang, 16, open, r.seed, C);
            if (this.t >= shut && this.t < shut + 0.15) { ctx.globalAlpha = 1 - (this.t - shut) / 0.15; ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(r.x - 8), Math.round(r.y), 17, 1); }
          }
          ctx.globalAlpha = 1;
        } });
      break;
    }

    case 'fire_line': // Dragonfang: the cleave lands, then a line of fire pillars marches out ahead of you
      later(when, () => {
        const n = 3 + Math.round(3 * k);
        for (let i = 0; i < n; i++) later(i * 0.07, () => { const x = x0 + ca * (34 + i * 22), y = y0 + sa * (34 + i * 22) * 0.85; if (!solidAt(x, y)) { blast(x, y, 17, D(0.45), 'ember', { burn: 2, shake: 0.8, kb: 140 }); sfx.hit(false); } });
      });
      break;

    case 'fire_trail': // Dragon Lance: the lunge leaves fire pillars all along the path behind you
      later(when + (ab.active || 0) * 0.6, () => {
        const n = 4 + Math.round(2 * k), len = Math.max(30, dist(x0, y0, P.x, P.y));
        for (let i = 0; i < n; i++) later(i * 0.05, () => { const u = (i + 0.5) / n, x = x0 + (P.x - x0) * u, y = y0 + (P.y - y0) * u; blast(x, y, 15, D(0.4), 'ember', { burn: 2, shake: 0.6, kb: 120 }); });
        void len;
      });
      break;

    case 'thunder_call': // Thunder Hammer / Storm Fists: lightning strikes the nearest enemies, one after another
      later(when, () => {
        const n = (ab.boltN || 3) + Math.round((ab.boltK || 3) * k);
        const near = G.enemies.filter(e => !e.dead && !e.prop && dist(P.x, P.y, e.x, e.y) < 160).sort((a, b) => dist(P.x, P.y, a.x, a.y) - dist(P.x, P.y, b.x, b.y)).slice(0, n);
        const spots = near.map(e => [e, e.x, e.y]);
        while (spots.length < Math.min(n, 3)) { const a = rand(0, TAU), r = rand(30, 70); spots.push([null, P.x + Math.cos(a) * r, P.y + Math.sin(a) * r * 0.7]); }
        spots.forEach(([e, x, y], i) => later(i * 0.09, () => { if (e && !e.dead) { x = e.x; y = e.y; } bolt(x, y); blast(x, y, 15, D(0.55), 'storm', { stun: 0.3, shake: 1, kb: 100 }); }));
      });
      break;

    case 'starfall': // Moonbow: stars fall along the shot's path
      { const n = 2 + Math.round(3 * k);
        for (let i = 0; i < n; i++) later(0.12 + i * 0.08, () => { const x = x0 + ca * (50 + i * 32), y = y0 + sa * (50 + i * 32) * 0.85; if (x < ROOM.x0 || x > ROOM.x1 || y < ROOM.y0 || y > ROOM.y1) return; fallingStar(x, y, () => blast(x, y, 18, D(0.5), 'moon', { shake: 0.8 })); }); }
      break;

    case 'verdict': { // Heavenpiercer, HEAVEN'S VERDICT: the great arrow brands a line of light runes on the floor as it
      // flies. A moment later they explode into light one after another down the line, and where the arrow ends a
      // great judgment burst goes off and throws a ring of exploding light arrows out in every direction.
      let end = 0; // how far the arrow gets before a wall
      while (end < 420) { const x = x0 + ca * (end + 8), y = y0 + sa * (end + 8); if (solidAt(x, y) || x < ROOM.x0 || x > ROOM.x1 || y < ROOM.y0 || y > ROOM.y1) break; end += 8; }
      const sp = ab.speed || 560, n = Math.max(2, Math.min(4 + Math.round(4 * k), Math.floor(end / 30))), runes = [];
      for (let i = 0; i < n; i++) {
        const d = 30 + (end - 30) * i / Math.max(1, n - 1) * 0.92;
        runes.push([x0 + ca * d, y0 + sa * d * 0.85, d / sp]);
      }
      const ex = x0 + ca * end, ey = y0 + sa * end * 0.85, t0 = end / sp;
      spell({ layer: 'ground', life: t0 + 0.4 + n * 0.06, update() { return this.t < this.life; },
        draw(ctx) { // the runes, glowing brighter until they go off
          runes.forEach(([x, y, at], i) => {
            const age = this.t - at, boom = t0 + 0.3 + i * 0.06; if (age < 0 || this.t > boom) return;
            const p = Math.min(1, age / 0.1), f = 0.5 + 0.5 * Math.min(1, age / (boom - at)), r = 9 * p;
            if (fxLoop(ctx, 'sigil', { dark: '#c98a1a', mid: '#ffe066', light: '#ffffff' }, x, y, { s: (r + 4) / 30, sy: 0.55, a: f, ph: i * 3 })) return;
            ctx.globalAlpha = 0.35 * f; ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.ellipse(x, y, r + 3, (r + 3) * 0.5, 0, 0, TAU); ctx.fill();
            ctx.globalAlpha = f; ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.5, 0, 0, TAU); ctx.stroke();
            ctx.fillStyle = '#ffffff'; const s = Math.round(r * 0.6); ctx.fillRect(Math.round(x) - s, Math.round(y), s * 2 + 1, 1); ctx.fillRect(Math.round(x), Math.round(y - s * 0.5), 1, Math.round(s) + 1);
          });
          ctx.globalAlpha = 1;
        },
        light() { return [ex, ey, 40, 0.5, '#fff3c4', 0.4]; } });
      runes.forEach(([x, y], i) => later(t0 + 0.3 + i * 0.06, () => { lightBurst(x, y, 22 + 6 * k); blast(x, y, 22 + 6 * k, D(0.45), 'moon', { kb: 140, shake: 0.6, hitstop: 0.02, stun: 0.15, noStar: true }); sfx.hit(false); }));
      later(t0 + 0.36 + n * 0.06, () => { // the judgment burst at the end
        lightBurst(ex, ey, 40 + 14 * k); lightBurst(ex, ey, 22);
        blast(ex, ey, 40 + 14 * k, D(0.9), 'moon', { kb: 260, shake: 2.2, hitstop: 0.07, stun: 0.35 }); sfx.hit(true);
        const m = 6 + Math.round(4 * k), spin = rand(0, TAU);
        for (let i = 0; i < m; i++) P.fireArrow({ at: [ex - ca * 6, ey - sa * 6], ang: spin + i * TAU / m, dmg: D(0.3), speed: 300, kb: 90, pierce: 2, life: 0.45 });
      });
      break;
    }

    case 'storm_volley':
 // Storm Repeater: the thunder bolt brings four more with it
      for (let i = 0; i < 4; i++) later(0.04 + i * 0.03, () => P.fireArrow({ dmg: D(0.35), speed: 520, kb: 80, pierce: 2, angOff: (i < 2 ? -1 : 1) * (0.12 + (i % 2) * 0.12) }));
      break;

    case 'eclipse': { // Eclipse Disc: a black hole opens where you aim and drags enemies in, then collapses
      const C = pal('moon'), r0 = Math.min(110, Math.max(40, dist(P.x, P.y, G.mouse.x, G.mouse.y)));
      const hx = P.x + ca * r0, hy = P.y + sa * r0 * 0.85, life = 1.1 + 0.5 * k, tick = { t: 0 };
      spell({ layer: 'air', x: hx, y: hy, r: 40, life,
        update(dt) {
          tick.t += dt;
          for (const e of G.enemies) {
            if (e.dead || e.prop || e.boss) continue;
            const d = dist(e.x, e.y, this.x, this.y);
            if (d > 75 || d < 3) continue;
            const f = Math.min(1, 140 * dt / d), nx = e.x + (this.x - e.x) * f, ny = e.y + (this.y - e.y) * f;
            if (!solidAt(nx, ny)) { e.x = nx; e.y = ny; }
          }
          if (tick.t > 0.25) { tick.t = 0; for (const e of enemiesIn(this.x, this.y, 22)) P.hitEnemy(e, D(0.2), 1, 0, 0, false, 0.1); }
          if (Math.random() < 0.8) { const a = rand(0, TAU); part(this.x + Math.cos(a) * 40, this.y + Math.sin(a) * 26, 8, -Math.cos(a) * 110, -Math.sin(a) * 70, 0, 0, 0.35, Math.random() < 0.5 ? C.mid : C.light, 1); }
          if (this.t >= this.life) { blast(this.x, this.y, 40, D(1), 'moon', { shake: 2.5, kb: 300 }); return false; }
          return true;
        },
        draw(ctx) {
          const g = Math.min(1, this.t / 0.15), R = (10 + 3 * k) * g, y = this.y - 8;
          if (FA.on) {
            fxLoop(ctx, 'rune', C, this.x, this.y, { s: 70 / 61 * g, sy: 0.6, a: 0.45 });
            fxLoop(ctx, 'pool', { dark: '#06030c', mid: '#1c1040', light: C.mid }, this.x, y, { s: (R + 5) / 28, fps: 16 }); pixRing(ctx, this.x, y, R + 5, R + 5, C.light, 1, 1); pixRing(ctx, this.x, y, R + 11, (R + 11) * 0.4, C.mid, 0.9, 1, 3, G.t * 6);
            fxLoop(ctx, 'motes', C, this.x, y, { s: 1, fps: 20 }); return;
          }
          ctx.globalAlpha = 0.25 * g; ctx.fillStyle = C.mid; ctx.beginPath(); ctx.ellipse(this.x, this.y, 70, 42, 0, 0, TAU); ctx.fill();
          ctx.globalAlpha = 1; ctx.strokeStyle = C.light; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(this.x, y, R + 2, 0, TAU); ctx.stroke();
          ctx.fillStyle = '#06030c'; ctx.beginPath(); ctx.arc(this.x, y, R, 0, TAU); ctx.fill();
          ctx.strokeStyle = C.mid; ctx.lineWidth = 1;
          for (let i = 0; i < 3; i++) { const a = G.t * 6 + i * 2.1; ctx.beginPath(); ctx.arc(this.x, y, R + 6 + i * 3, a, a + 1.4); ctx.stroke(); }
        },
        light() { return [this.x, this.y - 8, 50, 0.6, C.mid, 0.3]; } });
      sfx.dash();
      break;
    }

    case 'soul_reap': // Soul Harvester: the spin throws wind crescents in every direction
      later(when, () => { const n = k >= 1 ? 8 : 6; for (let i = 0; i < n; i++) P.launchWave(ang + i * TAU / n, { dmg: D(0.5), speed: 330, range: 130 + 40 * k, kb: 160, el: 'gale', big: k >= 1 }); });
      break;

    case 'godslayer': // Crimson Godslayer: a ring of crimson waves, a blood eruption at your feet, and the sky flashes red
      later(when, () => {
        const C = pal('crimson'), n = k >= 1 ? 10 : 6;
        for (let i = 0; i < n; i++) P.launchWave(ang + (i + 0.5) * TAU / n, { dmg: D(0.45), speed: 360, range: 150 + 60 * k, kb: 220, big: true, color: { ...C, glow: '#ff3050' } });
        if (!G.flash || G.flash.a < 0.12) G.flash = { color: '#ff3050', a: 0.12, max: 0.12 };
        ring(P.x, P.y, C.light, 4, 70, 0.35); ring(P.x, P.y, C.mid, 4, 50, 0.45);
        for (let i = 0; i < 24; i++) { const a = rand(0, TAU), s = rand(60, 160); part(P.x, P.y, 6, Math.cos(a) * s, Math.sin(a) * s * 0.6, rand(60, 140), 380, 0.7, i % 2 ? C.mid : C.dark, 2); }
        shake(3);
      });
      break;
  }
}

// A lightning bolt from the sky.
function bolt(x, y) {
  const pts = []; for (let i = 0; i <= 8; i++) pts.push([x + (i && i < 8 ? rand(-5, 5) : 0), y - 120 + i * 15]);
  spell({ layer: 'air', life: FA.on ? 0.42 : 0.16, update() { return this.t < this.life; },
    draw(ctx) { if (fxOnce(ctx, 'bolt', ELEMENTS.storm, this.t / this.life, x, y, { s: 0.95, flip: x % 2 > 1 })) return; const a = 1 - this.t / this.life; ctx.globalAlpha = 0.6 * a; zig(ctx, pts, '#f2d43a', 4); ctx.globalAlpha = a; zig(ctx, pts, '#ffffff', 2); ctx.globalAlpha = 1; },
    light() { return [x, y, 60, 0.9, '#fffbc2', 0.5]; } });
  sfx.hit(true);
}
// A star streaking down onto a spot, then `land()`.
// A silver arrow dropping straight down out of the sky (Heavenpiercer).
function skyArrow(x, y, land) {
  spell({ layer: 'air', life: 0.2, update() { if (this.t >= this.life) { land(); return false; } return true; },
    draw(ctx) {
      const k = this.t / this.life, ay = Math.round(y - 120 * (1 - k)), ax = Math.round(x);
      ctx.globalAlpha = 0.35; ctx.fillStyle = '#dfe6ff'; ctx.fillRect(ax - 1, ay - 40, 3, 40);
      ctx.globalAlpha = 1; ctx.fillStyle = '#000000'; ctx.fillRect(ax - 1, ay - 16, 3, 18);
      ctx.fillStyle = '#c0c0c0'; ctx.fillRect(ax, ay - 15, 1, 12); ctx.fillStyle = '#f0f0f0'; ctx.fillRect(ax, ay - 3, 1, 3);
      ctx.fillStyle = '#0020ff'; ctx.fillRect(ax - 1, ay - 16, 1, 2); ctx.fillRect(ax + 1, ay - 16, 1, 2);
      ctx.globalAlpha = 0.3; ctx.fillStyle = '#dfe6ff'; ctx.beginPath(); ctx.ellipse(x, y, 8 * k + 2, 4 * k + 1, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    } });
}
function fallingStar(x, y, land) {
  spell({ layer: 'air', life: 0.22, update() { if (this.t >= this.life) { land(); return false; } return true; },
    draw(ctx) {
      const k = this.t / this.life, sy = y - 110 * (1 - k), sx = x - 30 * (1 - k);
      if (fxLoop(ctx, 'orb', ELEMENTS.moon, sx, sy, { s: 1.1, rot: 1.3, fps: 20 })) { fxLoop(ctx, 'sigil', ELEMENTS.moon, x, y, { s: 0.4, sy: 0.5, a: k }); return; }
      ctx.globalAlpha = 0.6; ctx.strokeStyle = '#a9a2ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx - 18, sy - 60 * 0.6); ctx.lineTo(sx, sy); ctx.stroke();
      ctx.globalAlpha = 1; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx - 9, sy - 18); ctx.lineTo(sx, sy); ctx.stroke();
      star(ctx, sx, sy, 3, '#ffffff', '#f1efff');
      ctx.globalAlpha = 0.3; ctx.fillStyle = '#a9a2ff'; ctx.beginPath(); ctx.ellipse(x, y, 10 * k + 2, 5 * k + 1, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    } });
}

// Shields: a perfect parry with the Sun Aegis bursts into sunfire; the Storm Aegis calls lightning on nearby enemies.
export const parrySig = (P, w) => G.mirrored ? G.mirrored('parrySig', P, [P, w], () => parrySig0(P, w)) : parrySig0(P, w); // (co-op: everyone sees it, see net.js)
function parrySig0(P, w) {
  if (w?.key === 'sun_aegis') { blast(P.x + Math.cos(P.aim) * 14, P.y + Math.sin(P.aim) * 10, 40, 22, 'ember', { burn: 3, shake: 2, kb: 320 }); if (!G.flash || G.flash.a < 0.08) G.flash = { color: '#ffd98a', a: 0.08, max: 0.08 }; }
  if (w?.key === 'storm_aegis') chargeSig(P, { sig: 'thunder_call', dmg: 22, boltN: 2, boltK: 0 }, 1);
}
// Flails: letting go of a long whirl hurls the ball. The Comet Flail throws a burning comet; the Venom Flail splashes poison.
export const whirlSig = (P, w, held) => G.mirrored ? G.mirrored('whirlSig', P, [P, w, held], () => whirlSig0(P, w, held)) : whirlSig0(P, w, held); // (co-op: everyone sees it, see net.js)
function whirlSig0(P, w, held) {
  if (held < 0.6) return;
  const ca = Math.cos(P.aim), sa = Math.sin(P.aim), x = P.x + ca * 64, y = P.y + sa * 54;
  if (w?.key === 'comet_flail') {
    const dmg = Math.round(18 + 14 * Math.min(1, held / 2));
    spell({ layer: 'air', life: 0.2, update() { if (this.t >= this.life) { blast(x, y, 30, dmg, 'ember', { burn: 3, shake: 2.2, kb: 260 }); return false; } return true; },
      draw(ctx) {
        const k = this.t / this.life, bx = P.x + (x - P.x) * k, by = P.y - 12 + (y - P.y) * k - Math.sin(Math.PI * k) * 24;
        if (fxLoop(ctx, 'firebolt', ELEMENTS.ember, bx, by, { rot: P.aim, s: 1.2, fps: 20 })) return;
        ctx.fillStyle = '#f07a2a'; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(bx - ca * 6, by - sa * 4, 5, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1; ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(bx, by, 4, 0, TAU); ctx.fill();
        if (Math.random() < 0.8) part(bx, by + 12, 12, rand(-20, 20), rand(-10, 10), rand(10, 40), -20, 0.4, Math.random() < 0.5 ? '#f07a2a' : '#ffef9a', 1);
      } });
  }
  if (w?.key === 'venom_flail') later(0.1, () => blast(x, y, 26, 12, 'venom', { shake: 1.2 }));
}
void burn;

// Thrusting weapons (spears, gauntlets) have no crescent: a styled weapon leaves a streak along the jab instead.
function drawStab(ctx, s) {
  const st = s.style, P = st.pal || { dark: '#5a6a8a', mid: '#a9c4ff', light: '#ffffff' }, p = s.owner;
  const k = Math.min(1, s.t / s.active), fade = 1 - Math.max(0, (s.t - s.active) / (s.life0 - s.active));
  if (fade <= 0) return;
  const ca = Math.cos(s.ang), sa = Math.sin(s.ang), x0 = p.cx + ca * 8, y0 = p.cy + sa * 6, L = s.len * (0.5 + 0.5 * k);
  const x1 = x0 + ca * L, y1 = y0 + sa * L * 0.85, dz = Math.max(4, p.y - p.cy);
  const lane = (w, col, a) => { ctx.globalAlpha = a * fade; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x0 - sa * w * 0.3, y0 + ca * w * 0.3); ctx.lineTo(x1, y1); ctx.lineTo(x0 + sa * w * 0.3, y0 - ca * w * 0.3); ctx.fill(); };
  if (FA.on) { const f = 1 + Math.min(1, s.t / s.life0) * 7; fxAt(ctx, 'thrust', P, f, x0, y0, { s: L / 34, rot: Math.atan2(y1 - y0, x1 - x0) }); fxAt(ctx, 'hit', P, 2, x1, y1, { s: 0.25 + 0.08 * st.lvl, a: fade }); }
  else { lane(6 + st.lvl, P.mid, 0.5); lane(3, P.light, 0.9); }
  if (st.kind === 'storm') { const pts = []; for (let i = 0; i <= 6; i++) pts.push([x0 + (x1 - x0) * i / 6 + (i && i < 6 ? rand(-3, 3) : 0), y0 + (y1 - y0) * i / 6 + (i && i < 6 ? rand(-3, 3) : 0)]); ctx.globalAlpha = fade; zig(ctx, pts, '#ffffff', 1); }
  if (st.kind === 'void') tear(ctx, x1, y1, s.ang + Math.PI / 2, 10 + st.lvl * 2, fade, 37, P);
  if (s.t < s.active && Math.random() < 0.7) part(x1, y1 + dz, dz, ca * 60 + rand(-20, 20), sa * 40 + rand(-15, 15), rand(10, 40), st.kind === 'ember' ? -30 : 300, 0.35, Math.random() < 0.5 ? P.mid : P.light, 1);
  ctx.globalAlpha = 1;
}
export const STAB = drawStab;
