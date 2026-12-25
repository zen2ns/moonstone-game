// Visual feedback: particles, damage numbers, shockwave rings, banners, and a tiny pixel font.

import { G, rand, TAU } from './state.js';
import { SET } from './settings.js';
import { OUT, CRYSTALS } from './sprites.js';
import { FA, fxRing, fxSlash, fxOnce, fxAt } from './fx_art.js';

// (co-op: G.fxEvent sends friends the call itself, not every spark it makes; it answers 1 when that's taken care of)
export function spark(x, y, z, color, n, speed = 80, life = 0.4, grav = 220, size = 1) {
  const _s = G.fxEvent ? G.fxEvent('s', [x, y, z, color, n, speed, life, grav, size]) : 0;
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), sp = rand(speed * 0.3, speed);
    G.particles.push({
      x, y, z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, vz: rand(20, 90),
      life: rand(life * 0.5, life), max: life, color, size, grav, _s,
    });
  }
}

export function dust(x, y, n, color = '#6b6480') {
  const _s = G.fxEvent ? G.fxEvent('u', [x, y, n, color]) : 0;
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), sp = rand(10, 40);
    G.particles.push({ x, y, z: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.5, vz: rand(5, 25), life: rand(0.2, 0.45), max: 0.45, color, size: 1, grav: 60, _s });
  }
}

export function ring(x, y, color, r0, r1, life = 0.3) {
  G.rings.push({ x, y, color, r0, r1, t: 0, life });
}

export function addText(x, y, str, color = '#fff', big = false) {
  G.texts.push({ x: x + rand(-3, 3), y, str: String(str).toUpperCase(), color, t: 0, big });
}

export function updateFx(dt) {
  for (const p of G.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vz -= p.grav * dt;
    if (p.z < 0) { p.z = 0; p.vz *= -0.35; p.vx *= 0.6; p.vy *= 0.6; }
    p.vx *= Math.exp(-2 * dt); p.vy *= Math.exp(-2 * dt);
    p.life -= dt;
  }
  G.particles = G.particles.filter(p => p.life > 0);
  if (G.particles.length > 500) G.particles.splice(0, G.particles.length - 500); // (the oldest go first in a huge fight)
  for (const t of G.texts) t.t += dt;
  G.texts = G.texts.filter(t => t.t < 0.75);
  for (const r of G.rings) r.t += dt;
  G.rings = G.rings.filter(r => r.t < r.life);
  for (const a of G.afterimages) a.life -= dt;
  G.afterimages = G.afterimages.filter(a => a.life > 0);
}

export function drawParticles(ctx) {
  for (const p of G.particles) {
    ctx.globalAlpha = Math.min(1, p.life / (p.max * 0.5));
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x), Math.round(p.y - p.z), p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

export function drawRings(ctx) {
  for (const r of G.rings) {
    const k = r.t / r.life, rad = r.r0 + (r.r1 - r.r0) * (1 - (1 - k) * (1 - k));
    if (fxRing(ctx, r.color, r.x, r.y, rad, k)) continue; // (painted: fx_art.js)
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, rad, rad * 0.6, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---- Sword slash: a thick crescent that sweeps with the blade, then lingers and fades.
export function updateSlashes(dt) {
  for (const s of G.slashes) s.t += dt;
  G.slashes = G.slashes.filter(s => s.t < s.life);
  for (const i of G.impacts) i.t += dt;
  G.impacts = G.impacts.filter(i => i.t < i.life);
}

const easeOut = k => 1 - Math.pow(1 - k, 3);

function crescent(ctx, cx, cy, R, from, to, a0, a1, w, color, alpha) {
  // a0 = tail angle, a1 = head angle; thickness peaks around 60% toward the head and tapers to points.
  const N = 18, outer = [], inner = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, a = a0 + (a1 - a0) * u;
    const th = w * Math.sin(Math.PI * Math.pow(u, 0.75));
    outer.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]);
    inner.push([cx + Math.cos(a) * (R - th), cy + Math.sin(a) * (R - th)]);
  }
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  outer.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  for (let i = inner.length - 1; i >= 0; i--) ctx.lineTo(inner[i][0], inner[i][1]);
  ctx.closePath();
  ctx.fill();
}

// Slashes are drawn by their knight (player.js draw): the part of the crescent ABOVE the knight's middle goes behind
// them (and behind the weapon), the part below goes in front of the body but still under the weapon.
export function drawSlashes(ctx, cr, owner, side) {
  for (const s of G.slashes) {
    const p = s.owner;
    if (!p || p !== owner) continue;
    if (s.stab) { if ((Math.sin(s.ang) < -0.2) === (side < 0)) s.style?.stab?.(ctx, s); continue; }
    ctx.save(); ctx.beginPath();
    if (side < 0) ctx.rect(p.cx - 300, p.cy - 300, 600, 300); else ctx.rect(p.cx - 300, p.cy, 600, 300);
    ctx.clip();
    drawSlash(ctx, s, cr, side > 0);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
function drawSlash(ctx, s, cr, emit) {
  {
    const p = s.owner;
    const crystal = p !== G.player && p.p?.crystal ? CRYSTALS[p.p.crystal] || cr : cr; // another knight's swing: their color
    const cx = p.cx, cy = p.cy;
    const { from, to } = s;
    const k = Math.min(1, s.t / s.active);
    const head = from + (to - from) * easeOut(k);
    // tail chases the head; after the swing it catches up so the crescent shrinks away
    const life0 = s.life0 || s.life, st = s.style, P = st?.pal;
    const after = Math.min(1, Math.max(0, (s.t - s.active) / (life0 - s.active)));
    const tailK = Math.max(0, easeOut(k) - 0.85) + after * 0.85;
    const tail = from + (to - from) * Math.min(tailK, easeOut(k) - 0.02);
    const R = s.R + after * 1.5;
    const fade = 1 - after;
    if (s.t < life0 && fxSlash(ctx, cx, cy, R + 1 + (P && st.lvl >= 3 ? 1.5 : 0), tail, head, s.w + 2.5, P || crystal, fade, P ? st.lvl : 0)) { /* painted (fx_art.js) */ }
    else if (s.t < life0) {
      if (st?.kind === 'void') { // a black blade of nothing, edged in purple
        crescent(ctx, cx, cy, R + 2, from, to, tail, head, s.w + 4, P.mid, 0.6 * fade);
        crescent(ctx, cx, cy, R + 1, from, to, tail, head, s.w + 1, P.light, 0.9 * fade);
        crescent(ctx, cx, cy, R, from, to, tail, head, s.w, P.dark, fade);
      } else if (P) { // an element's colors; Legendary+ adds a wide glow
        if (st.lvl >= 3) crescent(ctx, cx, cy, R + 3, from, to, tail, head, s.w + 6, P.mid, 0.25 * fade);
        crescent(ctx, cx, cy, R + 1, from, to, tail, head, s.w + 2, P.dark, 0.6 * fade);
        crescent(ctx, cx, cy, R, from, to, tail, head, s.w, P.mid, 0.9 * fade);
        crescent(ctx, cx, cy, R, from, to, tail, head, s.w * 0.45, P.light, fade);
      } else {
        crescent(ctx, cx, cy, R + 1, from, to, tail, head, s.w + 2, crystal.mid, 0.55 * fade);
        crescent(ctx, cx, cy, R, from, to, tail, head, s.w, crystal.light, 0.9 * fade);
        crescent(ctx, cx, cy, R, from, to, tail, head, s.w * 0.45, '#ffffff', fade);
      }
    }
    if (st?.draw) st.draw(ctx, s, cx, cy, tail, head, R, fade, emit);
  }
  ctx.globalAlpha = 1;
}
// Light from slashes (they're drawn under the room's lighting now, so they glow on their own).
export function slashLights() {
  const out = [];
  for (const s of G.slashes) if (s.owner && s.t < (s.life0 || s.life)) {
    const c = s.style?.pal?.mid || CRYSTALS[G.crystal].glow;
    out.push([s.owner.cx, s.owner.cy, (s.R || s.len || 30) + 12, 0.6, c, 0.22]);
  }
  return out;
}
// One particle (particles are depth-sorted with everything else in main.js).
export function drawParticle(ctx, p) {
  ctx.globalAlpha = Math.min(1, p.life / (p.max * 0.5));
  ctx.fillStyle = p.color;
  ctx.fillRect(Math.round(p.x), Math.round(p.y - p.z), p.size, p.size);
  ctx.globalAlpha = 1;
}

export function drawImpacts(ctx, crystal) {
  for (const i of G.impacts) {
    const k = i.t / i.life;
    if (FA.on) { // a painted flash, and a cut across it
      fxAt(ctx, 'cross', crystal, 1 + k * 3, i.x, i.y, { s: i.big ? 0.85 : 0.55, rot: i.ang - 0.75, a: 1.2 - k });
      fxOnce(ctx, i.big ? 'crit' : 'hit', crystal, 0.1 + k * 0.45, i.x, i.y, { s: i.big ? 0.8 : 0.7 }); continue;
    }
    const L = (i.big ? 30 : 20) * (0.6 + 0.4 * (1 - k)), wd = (i.big ? 5 : 3.5) * (1 - k);
    const ca = Math.cos(i.ang), sa = Math.sin(i.ang);
    const diamond = (len, wid, col, a) => {
      ctx.globalAlpha = a;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(i.x + ca * len / 2, i.y + sa * len / 2);
      ctx.lineTo(i.x - sa * wid, i.y + ca * wid);
      ctx.lineTo(i.x - ca * len / 2, i.y - sa * len / 2);
      ctx.lineTo(i.x + sa * wid, i.y - ca * wid);
      ctx.closePath();
      ctx.fill();
    };
    diamond(L + 6, wd + 2, crystal.mid, 0.8 * (1 - k));
    diamond(L, wd, '#ffffff', 1);
    if (k < 0.4) { // bright burst at the moment of impact
      ctx.globalAlpha = 1 - k / 0.4;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(i.x, i.y, (i.big ? 9 : 6) * (1 - k), 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// ---- 3x5 pixel font
const F = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110',
  E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101',
  I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100',
  Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111',
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111',
  4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001010010010',
  8: '111101111101111', 9: '111101111001111',
  '!': '010010010000010', '+': '000010111010000', '-': '000000111000000', ' ': '000000000000000',
  '%': '101001010100101', '.': '000000000000010', ',': '000000000010100', '?': '111001011000010', "'": '010010000000000',
  '/': '001001010100100', ':': '000010000010000',
};

const words = new Map(); // small texts, each painted once and kept (the ones used longest ago are forgotten first)
export function pixelText(ctx, str, x, y, color, scale = 1) {
  str = String(str); const w = str.length * 4 * scale - scale, key = scale + color + '|' + str; let c = words.get(key);
  if (c) { words.delete(key); words.set(key, c); }
  else {
    c = document.createElement('canvas'); c.width = Math.max(1, w + 2); c.height = 5 * scale + 2; const g2 = c.getContext('2d');
    const pass = (col, ox, oy) => {
      g2.fillStyle = col;
      for (let i = 0; i < str.length; i++) {
        const g = F[str[i]] || F[' '];
        for (let j = 0; j < 15; j++) if (g[j] === '1') g2.fillRect(1 + i * 4 * scale + (j % 3) * scale + ox, 1 + Math.floor(j / 3) * scale + oy, scale, scale);
      }
    };
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) pass(OUT, ox, oy);
    pass(color, 0, 0);
    words.set(key, c); if (words.size > 300) words.delete(words.keys().next().value);
  }
  const was = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false; ctx.drawImage(c, Math.round(x - w / 2) - 1, Math.round(y) - 1); ctx.imageSmoothingEnabled = was;
}

export function drawTexts(ctx) {
  for (const t of G.texts) {
    if (!SET.numbers && /^\d+$/.test(t.str)) continue; // (damage numbers turned off)
    const rise = 14 * (1 - Math.pow(1 - Math.min(1, t.t / 0.5), 3));
    ctx.globalAlpha = t.t > 0.55 ? 1 - (t.t - 0.55) / 0.2 : 1;
    const pop = t.t < 0.08 ? 2 : t.big ? 2 : 1;
    pixelText(ctx, t.str, t.x, t.y - rise, t.color, pop);
  }
  ctx.globalAlpha = 1;
}

// ---- Big center banners (HTML text on top of the canvas)
let bannerTimer = null;
export function banner(text, cls = '') {
  const el = document.getElementById('banner');
  el.textContent = text;
  el.className = '';
  void el.offsetWidth; // restart CSS animation
  el.className = 'show ' + cls;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => (el.className = ''), 1600);
}
