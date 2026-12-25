// Turning a picture without smearing it. Everything that points at an angle (weapons, arrows, spinning bones and rocks)
// is worked out once per angle at exactly the size it has on screen, from the original drawing: each screen pixel takes
// the color of the part of the drawing that lands on it, and the edge is either there or not, never half see-through.
const TURNS = 64, STEP = Math.PI * 2 / TURNS, SUB = 4;
export const snapTurn = a => Math.round(a / STEP) * STEP; // the nearest angle a picture can be drawn at

const sources = new WeakMap(), done = new Map(); let ids = 0, area = 0; // (area: how many dots are being kept, so memory stays small)
function source(img) {
  let s = sources.get(img); const w = img.width, h = img.height;
  if (s && s.w === w && s.h === h) return s; // (a picture still loading changes size once)
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
  s = { id: ++ids, w, h, d: x.getImageData(0, 0, w, h).data }; sources.set(img, s); return s;
}
// img turned to angle number k around (px, py), K screen pixels to each of its own. -> { img, ox, oy }
function turned(img, px, py, k, K, flip) {
  const S = source(img), key = `${S.id}|${px}|${py}|${k}|${K}|${flip ? 1 : 0}`, hit = done.get(key);
  if (hit) { done.delete(key); done.set(key, hit); return hit; } // (the ones used longest ago are forgotten first)
  const { w, h, d } = S, a = k * STEP, c = Math.cos(a), s = Math.sin(a), up = flip ? -1 : 1;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const u of [-px, w - px]) for (const v of [-py * up, (h - py) * up]) { const X = (u * c - v * s) * K, Y = (u * s + v * c) * K; x0 = Math.min(x0, X); y0 = Math.min(y0, Y); x1 = Math.max(x1, X); y1 = Math.max(y1, Y); }
  x0 = Math.floor(x0); y0 = Math.floor(y0); const W = Math.max(1, Math.ceil(x1) - x0), H = Math.max(1, Math.ceil(y1) - y0);
  const o = document.createElement('canvas'); o.width = W; o.height = H; const g = o.getContext('2d'), im = g.createImageData(W, H), q = im.data;
  for (let Y = 0, i = 0; Y < H; Y++) for (let X = 0; X < W; X++, i += 4) {
    if (K >= 2) { // big enough: each dot takes the one color it lands on, nothing is mixed
      const u = (X + x0 + 0.5) / K, v = (Y + y0 + 0.5) / K, sx = Math.floor(px + u * c + v * s + 1e-6), sy = Math.floor(py + (v * c - u * s) * up + 1e-6); if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
      const p = (sy * w + sx) * 4; if (d[p + 3] >= 24) { q[i] = d[p]; q[i + 1] = d[p + 1]; q[i + 2] = d[p + 2]; q[i + 3] = d[p + 3]; } continue;
    }
    let R = 0, G = 0, B = 0, A = 0, n = 0;
    for (let j = 0; j < SUB * SUB; j++) {
      const u = (X + x0 + (j % SUB + 0.5) / SUB) / K, v = (Y + y0 + ((j / SUB | 0) + 0.5) / SUB) / K;
      const sx = Math.floor(px + u * c + v * s), sy = Math.floor(py + (v * c - u * s) * up); if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
      const p = (sy * w + sx) * 4, al = d[p + 3]; if (al < 24) continue;
      R += d[p] * al; G += d[p + 1] * al; B += d[p + 2] * al; A += al; n++;
    }
    if (n * 2 >= SUB * SUB) { q[i] = R / A; q[i + 1] = G / A; q[i + 2] = B / A; q[i + 3] = A / n; }
  }
  g.putImageData(im, 0, 0);
  const out = { img: o, ox: -x0, oy: -y0 }; done.set(key, out); area += W * H;
  while (done.size > 1600 || (area > 24e6 && done.size > 1)) { const [k0, t] = done.entries().next().value; area -= t.img.width * t.img.height; done.delete(k0); }
  return out;
}
// Draw img with its spot (px, py) at 0,0 of wherever ctx is now, turned by `ang` on top of any turn ctx already has.
// flip: upside down (a weapon in your left hand). dx, dy: shifted by whole screen pixels (glows).
// ctx.cell: how many of ctx's pixels make one screen pixel (the knight is painted at double size first).
export function drawTurned(ctx, img, px, py, ang = 0, flip = false, dx = 0, dy = 0) {
  if (!img.width) return;
  const m = ctx.getTransform(), cell = ctx.cell || 1, K = Math.round(Math.hypot(m.a, m.b) / cell * 1000) / 1000; if (!K) return;
  const mirror = m.a * m.d - m.b * m.c < 0, base = Math.atan2(m.b, m.a), k = ((Math.round((mirror ? base - ang : base + ang) / STEP) % TURNS) + TURNS) % TURNS;
  const T = turned(img, px, py, k, K, mirror !== flip);
  ctx.save(); ctx.setTransform(cell, 0, 0, cell, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(T.img, Math.round(m.e / cell) - T.ox + dx, Math.round(m.f / cell) - T.oy + dy); ctx.restore();
}
// A little picture made of rectangles, painted once and kept, so it can be turned like the others.
const baked = new Map();
export function bake(key, w, h, cx, cy, paint) {
  let c = baked.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.translate(cx, cy); paint(x); baked.set(key, c); return c;
}
