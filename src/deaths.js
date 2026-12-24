// How monsters die. Every death is made from the monster's own picture, so it fits whatever it looked like that moment:
//   shatter  bone, stone and crystal: breaks into pieces that fly off, bounce and lie there for a moment
//   burst    slimes, mushrooms and seed pods: swells for an instant, then pops into drops
//   drift    ghosts and flames: unravels from the bottom up into wisps
//   ash      living things: stays standing while it turns to glowing ash from the top down, carried off by the air
// Bosses act out their own fall (@die frames) first and then turn to ash.
// Only pictures: every player's screen makes its own from the monsters it saw vanish.
import { S } from './sprites.js';
import { G } from './state.js';
import { ENEMY_DEFS } from './enemies.js';
import { fxOnce, shades } from './fx_art.js';

const HOW = {};
for (const [how, kinds] of Object.entries({
  shatter: 'skeleton archer thrall golem gargoyle bulwark revenant shardling sentinel prismknight geode prismheart gemcutter glimspider brute',
  burst: 'slime slimelet spitter gloomcap bramling bushling sapling sower mite',
  drift: 'ghost wraith banshee wisp imp',
})) for (const k of kinds.split(' ')) HOW[k] = how;
const STYLE = { // seconds, size of the pieces
  shatter: { life: 1.25, cell: 6 }, burst: { life: 0.6, cell: 3 }, drift: { life: 0.75, cell: 2 }, ash: { life: 0.85, cell: 2 },
};
const seen = new Map(); let fades = [];
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rnd = (a, b) => a + Math.random() * (b - a);

export function noteDrawn(e, name, K) { seen.set(e, { name, x: e.x, y: e.y, z: e.z || 0, face: e.face, K, at: G.t, L: G.level }); }

// Cut a picture into little squares: where each one is (feet at 0,0, the way it faced), its color, and how it leaves.
function pieces(f, img, how) {
  const n = STYLE[how].cell, w = img.width, h = img.height, d = img.getContext('2d').getImageData(0, 0, w, h).data, P = [];
  let top = h, bot = 0;
  for (let y = 0; y < h; y += n) for (let x = 0; x < w; x += n) {
    let c = 0, r = 0, g = 0, b = 0, best = -1;
    for (let j = y; j < Math.min(h, y + n); j++) for (let i = x; i < Math.min(w, x + n); i++) { const q = (j * w + i) * 4; if (d[q + 3] < 128) continue; c++; const l = d[q] + d[q + 1] + d[q + 2]; if (l > best) { best = l; r = d[q]; g = d[q + 1]; b = d[q + 2]; } }
    if (c < n * n * 0.3) continue;
    top = Math.min(top, y); bot = Math.max(bot, y);
    P.push({ sx: x, sy: y, x: (x + n / 2 - w / 2) * f.K, up: (h - (img.foot || 0) - y - n / 2) * f.K + f.z, col: `rgb(${r},${g},${b})`, s: rnd(0, 1) });
  }
  const tall = Math.max(8, bot - top), kick = f.kick;
  for (const p of P) {
    const k = (p.sy - top) / tall; // 0 at its head, 1 at its feet
    if (how === 'shatter') Object.assign(p, { t0: 0.05 + k * 0.05 * p.s, vx: p.x * rnd(1, 2.4) + kick[0] * rnd(15, 60), vy: rnd(-26, 26) + kick[1] * 34, vu: rnd(15, 95) + (1 - k) * 25, spin: Math.floor(rnd(0, 4)), rate: rnd(-9, 9), small: p.s < 0.25 });
    else if (how === 'burst') Object.assign(p, { t0: 0.09, vx: p.x * rnd(5, 10) + kick[0] * rnd(0, 40), vy: rnd(-45, 45), vu: rnd(20, 130) });
    else if (how === 'drift') Object.assign(p, { t0: 0.04 + (1 - k) * 0.34 + p.s * 0.12, vx: kick[0] * rnd(4, 22), vy: 0, vu: rnd(26, 60), w: rnd(0, 6) });
    else Object.assign(p, { t0: 0.08 + k * 0.36 + p.s * 0.12, vx: kick[0] * rnd(8, 34) + rnd(-6, 6), vy: 0, vu: rnd(8, 38), w: rnd(0, 6) });
  }
  return P;
}
function start(f, img, how) {
  f.how = how; f.img = img; f.T = 0; f.t1 = G.t; f.P = pieces(f, img, how); f.life = STYLE[how].life + (f.boss ? 0.5 : 0);
  if (f.boss) for (const p of f.P) p.t0 *= 2;
  if (how === 'drift' || how === 'ash') { f.body = canvas(img.width, img.height); f.body.getContext('2d').drawImage(img, 0, 0); f.P.sort((a, b) => a.t0 - b.t0); f.gone = 0; }
}
const EMBER = { shatter: 0, burst: 0, drift: 1, ash: 1 };

export function drawFades(ctx) {
  for (const [e, q] of seen) {
    if (G.enemies.includes(e) && !e.dead) { if (G.t - q.at > 2 || q.at > G.t) seen.delete(e); continue; }
    seen.delete(e);
    if (q.L !== G.level || !(e.dead || e.gone || e.hp <= e.maxHp * 0.35) || Math.abs(G.t - q.at) >= 0.3) continue;
    let near = null, nd = 1e9; for (const p of G.knights?.length ? G.knights : [G.player]) if (p) { const d = Math.hypot(p.x - e.x, p.y - e.y); if (d < nd) { nd = d; near = p; } }
    const kick = near && nd > 1 ? [(e.x - near.x) / nd, (e.y - near.y) / nd] : [0, 0]; // away from whoever is nearest
    const f = { ...q, kind: e.kind, t0: G.t, kick, boss: (e.kind + '@die0') in S, end: /[RS]$/.test(q.name) ? q.name.slice(-1) : '' };
    if (!f.boss) { const img = S[q.name]; if (!img?.px) continue; start(f, img, HOW[e.kind] || 'ash'); }
    fades.push(f); if (fades.length > 24) fades.shift();
  }
  if (!fades.length) return;
  fades = fades.filter(f => f.L === G.level && G.t >= f.t0 && !(f.how && G.t - f.t1 > f.life) && G.t - f.t0 < 5);
  for (const f of fades) {
    const X = Math.round(f.x), Y = Math.round(f.y), dir = f.face < 0 ? -1 : 1;
    if (f.boss && !f.how) { // its own fall, frame by frame; it lies there a moment, then turns to ash
      const t = G.t - f.t0, img = S[f.kind + '@die' + Math.min(7, Math.floor(t / 1.1 * 8)) + (f.end === 'R' ? 'R' : '')]; if (!img?.px) continue;
      ctx.save(); ctx.translate(X, Y - Math.round(f.z * Math.max(0, 1 - t * 2))); if (dir < 0) ctx.scale(-1, 1); ctx.drawImage(img, -Math.floor(img.width / 2), (img.foot || 0) - img.height); ctx.restore();
      if (t > 1.5) { f.z = 0; f.K = 1; start(f, img, 'ash'); }
      continue;
    }
    const t = G.t - f.t1, { how, img, P } = f, n = STYLE[how].cell * f.K, blood = ENEMY_DEFS[f.kind]?.blood || '#ffffff', H = Math.min(60, (img.tall ? img.height - img.tall : img.height) * f.K);
    const mid = Y - f.z - Math.round(H * 0.42), big = Math.max(0.45, Math.min(1.3, H / 46));
    const body = (pic, sx = 1, sy = 1) => { ctx.save(); ctx.translate(X, Math.round(Y - f.z)); ctx.scale(dir * f.K * sx, f.K * sy); ctx.drawImage(pic, -Math.floor(pic.width / 2), (pic.foot ?? img.foot ?? 0) - pic.height); ctx.restore(); };
    if (how === 'shatter') {
      if (t < 0.06) { body(S[f.name + 'W'] || img); continue; }
      if (t < 0.4) fxOnce(ctx, 'hit', '#ffffff', t / 0.4, X, mid, { s: big * 0.8, a: 0.9 });
      for (const p of P) {
        const q = Math.max(0, t - p.t0), g = 330; let u = p.up + p.vu * q - g * q * q / 2, go = q, rest = false;
        if (u < 0) { // it hit the floor: one low bounce, then it lies still
          const hit = (p.vu + Math.sqrt(p.vu * p.vu + 2 * g * Math.max(0, p.up))) / g, b = q - hit, v = 34 + 26 * p.s; u = Math.max(0, v * b - g * b * b / 2); rest = b > 2 * v / g; go = hit + Math.min(b, 2 * v / g) * 0.45;
        }
        const left = f.life - t, a = left < 0.35 ? left / 0.35 : 1; if (p.s > 0.9 && rest) continue;
        const x = X + dir * p.x + p.vx * go, y = Y + p.vy * go - u, c = p.small ? n / 2 : n; ctx.globalAlpha = a;
        const r = (p.spin + Math.floor(go * p.rate)) & 3;
        ctx.save(); ctx.translate(Math.round(x), Math.round(y)); if (r) ctx.rotate(r * Math.PI / 2); ctx.drawImage(img, p.sx, p.sy, STYLE[how].cell * (p.small ? 0.5 : 1), STYLE[how].cell * (p.small ? 0.5 : 1), -c / 2, -c / 2, c, c); ctx.restore();
      }
    } else if (how === 'burst') {
      if (t < 0.09) { const k = t / 0.09; body(S[f.name + 'W'] || img, 1 + k * 0.22, 1 + k * 0.16); continue; }
      fxOnce(ctx, 'splat', blood, (t - 0.09) / (f.life - 0.09), X, mid + 4, { s: big * 1.15 });
      for (const p of P) { if (p.s > 0.55) continue; const q = t - p.t0, u = p.up + p.vu * q - 200 * q * q, x = X + dir * p.x + p.vx * Math.min(q, 0.35), y = Y + p.vy * Math.min(q, 0.35) - Math.max(0, u), c = u <= 0 ? 1 : q > 0.3 ? 1 : 2; ctx.globalAlpha = Math.min(1, (f.life - t) / 0.2); ctx.fillStyle = p.s < 0.25 ? blood : p.col; ctx.fillRect(Math.round(x), Math.round(y), u <= 0 ? 2 : c, c); }
    } else { // ash and wisps: the picture is eaten away square by square, and every square floats off
      const b = f.body.getContext('2d'), c = STYLE[how].cell;
      while (f.gone < P.length && P[f.gone].t0 <= t) { const p = P[f.gone++]; b.clearRect(p.sx, p.sy, c, c); }
      if (f.gone < P.length) { if (t < 0.06 && !f.boss) body(S[f.name + 'W'] || img); else { ctx.globalAlpha = how === 'drift' ? 0.85 : 1; f.body.foot = img.foot; body(f.body); } }
      if (how === 'drift' && t < 0.5) fxOnce(ctx, 'mist', blood, t / 0.5, X, mid, { s: big * 0.7, a: 0.6 });
      const last = 0.42, hot = shades(blood)[2]; for (let i = f.gone - 1; i >= 0; i--) {
        const p = P[i], q = t - p.t0; if (q > last) break; if (p.s > (f.boss ? 0.5 : 0.7)) continue;
        const k = q / last, x = X + dir * p.x + p.vx * q + Math.sin(q * 9 + p.w) * 2.5 * k, y = Y - p.up - p.vu * q;
        ctx.globalAlpha = 1 - k * k; ctx.fillStyle = k < 0.16 ? hot : EMBER[how] && p.s < 0.4 ? blood : p.col; const z = k < 0.5 ? 2 : 1; ctx.fillRect(Math.round(x), Math.round(y), z, z);
      }
    }
    ctx.globalAlpha = 1;
  }
}
