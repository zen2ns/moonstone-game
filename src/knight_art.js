// The painted knight: every armor set is one strip of three pictures (side facing right, front, back) on the same little body,
// so a helmet, a chest piece and boots from different sets can be stacked on top of each other and always line up.
// Also the painted capes, weapons, shields and accessory icons. All sheets are in assets/art/.
// Until a sheet has loaded (or if it's missing) the old text-grid art stands in for it.
import { picture } from './pictures.js';
import { later, S, CRYSTALS, OUT } from './sprites.js';
import { readable, cutFrom, pixels } from './pixels.js';
import { G } from './state.js';
import { ARMOR } from './armor.js';
import { rotations } from './custom_art.js';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const cut = (img, x, y, w, h) => { const c = canvas(w, h); c.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h); return c; };
const fill = (src, color) => { const c = canvas(src.width, src.height), x = c.getContext('2d'); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); return c; };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const KA = { v: 0 }; // the loaded sheets: knight, capes, weapons, trinkets. v goes up when one arrives (icons are made again)

// Repaint every pixel `pick` says yes to in a ramp of colors, keeping its light and shade.
function dye(src, stops, pick) {
  const c = canvas(src.width, src.height), x = c.getContext('2d'); x.drawImage(src, 0, 0);
  const im = x.getImageData(0, 0, c.width, c.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3] || !pick(d[i], d[i + 1], d[i + 2])) continue;
    const l = (d[i] * 0.3 + d[i + 1] * 0.55 + d[i + 2] * 0.15) / 255;
    let k = 1; while (k < stops.length - 1 && l > stops[k][0]) k++;
    const [l0, a] = stops[k - 1], [l1, b] = stops[k], t = Math.max(0, Math.min(1, (l - l0) / (l1 - l0)));
    for (let j = 0; j < 3; j++) d[i + j] = a[j] + (b[j] - a[j]) * t;
  }
  x.putImageData(im, 0, 0); return c;
}
const blue = (r, g, b) => b > r + 14 && b >= g && !(r > 170); // the painted hood and scarf are blue: that's what takes your color
const ramp = k => { const c = CRYSTALS[k], D = rgb(c.dark); return [[0, D.map(v => v * 0.2)], [0.2, D.map(v => v * 0.7)], [0.36, D], [0.54, rgb(c.mid)], [0.85, rgb(c.light)]]; };

// ---------------- the knight
const C = 48, FOOT = 43, NECK = 28, HIP = 38; // one picture; where the feet, neck and hips are in it
const SETS = ['bare', 'light', 'medium', 'heavy', 'arcane', 'lunar', 'ranger', 'gladiator', 'shadow', 'frost', 'fire', 'storm', 'wolf', 'stag', 'grove', 'plague', 'void', 'bone', 'ronin', 'diver'];
const VIEWS = ['side', 'front', 'back'];
const DYED = new Set(['bare', 'light', 'medium', 'gladiator']);
// little live touches on the grand helmets (see helmFx): [kind, x, y] in the side picture, then the front and back ones
const FX = {
  flame_crown: { side: [['flame', 21, 8], ['flame', 25, 6], ['flame', 29, 8]], front: [['flame', 19, 8], ['flame', 24, 5], ['flame', 29, 8]] },
  frost_crown: { side: [['snow', 24, 10]], front: [['snow', 24, 10]] },
  storm_helm: { side: [['spark', 11, 6], ['spark', 30, 6]], front: [['spark', 13, 6], ['spark', 35, 6]] },
  grove_crown: { side: [['twinkle', 17, 9], ['twinkle', 30, 10]], front: [['twinkle', 14, 10], ['twinkle', 34, 10]] },
  stag_helm: { side: [['twinkle', 11, 4], ['twinkle', 30, 4]], front: [['twinkle', 13, 4], ['twinkle', 35, 4]] },
  plague_mask: { side: [['puff', 37, 22]], front: [['glint', 28, 17]] },
  diver_helm: { side: [['bubble', 16, 12]], front: [['bubble', 33, 12]] },
  void_crown: { side: [['orbit', 23, 6]], front: [['orbit', 24, 6]] },
};
// single leftover pixels beside the painting
const STRAY = { frost: { front: [[17, 41]] }, ranger: { front: [[16, 31]] }, grove: { front: [[15, 31]] }, wolf: { front: [[16, 41]] } };
// Heads were painted a little big for the body: every hood and helmet is drawn 10% smaller by leaving out two columns and two
// rows of the head itself. No blurring: every other dot stays exactly as painted. Horns, crests and beaks keep their size.
// Which ones, per set and view: [left column, right column, upper row, lower row]. Picked by trying them all: the eyes keep every
// dot, the outline stays closed and the curves smooth. (From the front and back: the same on both sides.)
const SLIM = {
  bare: { side: [17, 32, 10, 12], front: [17, 30, 10, 12], back: [17, 30, 10, 12] },
  light: { side: [18, 21, 11, 15], front: [17, 30, 9, 12], back: [19, 28, 12, 20] },
  medium: { side: [22, 31, 15, 17], front: [16, 31, 13, 17], back: [19, 28, 17, 25] },
  heavy: { side: [20, 24, 12, 18], front: [18, 29, 9, 12], back: [18, 29, 11, 13] },
  arcane: { side: [18, 27, 13, 15], front: [16, 31, 12, 17], back: [20, 27, 16, 22] },
  lunar: { side: [18, 28, 9, 25], front: [18, 29, 15, 18], back: [17, 30, 9, 11] },
  ranger: { side: [16, 20, 15, 17], front: [18, 29, 12, 17], back: [20, 27, 16, 22] },
  gladiator: { side: [18, 28, 9, 18], front: [16, 31, 9, 12], back: [19, 28, 17, 21] },
  shadow: { side: [18, 21, 12, 17], front: [17, 30, 13, 15], back: [19, 28, 17, 21] },
  frost: { side: [16, 19, 12, 17], front: [18, 29, 15, 17], back: [17, 30, 16, 22] },
  fire: { side: [18, 32, 9, 16], front: [16, 31, 9, 15], back: [20, 27, 9, 20] },
  storm: { side: [15, 19, 12, 14], front: [16, 31, 18, 25], back: [20, 27, 18, 22] },
  wolf: { side: [13, 32, 9, 18], front: [18, 29, 9, 12], back: [18, 29, 9, 22] },
  stag: { side: [17, 22, 9, 17], front: [18, 29, 14, 17], back: [18, 29, 16, 19] },
  grove: { side: [20, 24, 15, 24], front: [15, 32, 18, 24], back: [19, 28, 18, 22] },
  plague: { side: [14, 18, 13, 25], front: [14, 33, 9, 11], back: [19, 28, 9, 25] },
  void: { side: [13, 28, 12, 16], front: [17, 30, 9, 12], back: [19, 28, 13, 16] },
  bone: { side: [14, 28, 12, 17], front: [14, 33, 10, 12], back: [20, 27, 17, 19] },
  ronin: { side: [15, 18, 13, 16], front: [14, 33, 10, 12], back: [20, 27, 11, 13] },
  diver: { side: [20, 33, 18, 25], front: [14, 33, 12, 17], back: [18, 29, 18, 22] },
};
function slimmer(src, set, v) {
  const [l, r, a, b] = SLIM[set][v], o = canvas(C, C), x = o.getContext('2d'), n = canvas(C, C), y = n.getContext('2d');
  y.drawImage(src, 0, 0, l, C, 1, 0, l, C); y.drawImage(src, l + 1, 0, r - l - 1, C, l + 1, 0, r - l - 1, C); y.drawImage(src, r + 1, 0, C - r - 1, C, r, 0, C - r - 1, C);
  x.drawImage(n, 0, 0, C, a, 0, 2, C, a); x.drawImage(n, 0, a + 1, C, b - a - 1, 0, a + 2, C, b - a - 1); x.drawImage(n, 0, b + 1, C, C - b - 1, 0, b + 1, C, C - b - 1);
  o.move = ([k, X, Y]) => [k, X < l ? X + 1 : X > r ? X - 1 : X, Y < a ? Y + 2 : Y < b ? Y + 1 : Y]; // where a spot of the big head is now
  o.big = src; return o;
}
// ---- taking a painted set apart: helmet, chest piece and boots are cut along the dark outline between them (never straight
// through a shoulder guard or a robe). The cut is the cheapest walk from the left edge to the right edge over dark dots.
// Where the painting has no clear outline the line is drawn by hand: [column, row] corners.
const NECKLINE = {
  bare: { side: [[0, 27], [47, 27]], front: [[0, 27], [47, 27]], back: [[0, 27], [47, 27]] },
  frost: { side: [[0, 25], [21, 25], [23, 27], [27, 27], [28, 26], [30, 24], [47, 24]] },
  wolf: { side: [[0, 26], [23, 26], [24, 27], [47, 27]] },
  ranger: { side: [[0, 23], [13, 23], [15, 24], [17, 26], [19, 27], [47, 27]], back: [[0, 26], [27, 26], [29, 25], [31, 23], [32, 21], [34, 21], [35, 22], [47, 22]] },
  void: { side: [[0, 25], [17, 25], [19, 26], [23, 27], [28, 26], [47, 26]], front: [[0, 25], [16, 25], [18, 27], [28, 27], [31, 26], [47, 26]], back: [[0, 26], [17, 26], [19, 27], [28, 27], [30, 26], [47, 26]] },
  ronin: { front: [[0, 25], [17, 25], [19, 27], [27, 27], [29, 26], [47, 26]] },
};
const HIPLINE = {
  arcane: { side: [[0, 40], [26, 40], [27, 41], [47, 41]], front: [[0, 40], [47, 40]], back: [[0, 40], [47, 40]] },
  plague: { side: [[0, 39], [47, 39]] }, wolf: { front: [[0, 40], [16, 40], [17, 38], [30, 38], [31, 40], [47, 40]] },
};
function byHand(corners) {
  const out = [];
  for (let k = 1; k < corners.length; k++) {
    const [a, b] = corners[k - 1], [c, e] = corners[k]; let py = b;
    for (let x = a; x <= c; x++) { const y = Math.round(b + (e - b) * (x - a) / (c - a || 1)), s = Math.sign(y - py); for (let q = py; q !== y; q += s) out.push([x, q]); out.push([x, y]); py = y; }
  }
  return out;
}
function walk(d, home, lo, hi, pull) { // lo/hi: the rows it may use in each column, pull: how much it likes to stay near its home row
  const cost = (x, y) => { const p = (y * C + x) * 4, s = d[p] + d[p + 1] + d[p + 2]; return (d[p + 3] ? (s < 100 ? 0.6 : 1 + s / 45) : 0.35) + Math.abs(y - home) * pull; };
  const far = new Float32Array(C * C).fill(1e9), from = new Int32Array(C * C).fill(-1), open = new Set(), done = new Uint8Array(C * C);
  for (let y = lo(0); y <= hi(0); y++) { far[y * C] = cost(0, y); open.add(y * C); }
  while (open.size) {
    let b = -1; for (const i of open) if (b < 0 || far[i] < far[b] || (far[i] === far[b] && i < b)) b = i;
    open.delete(b); done[b] = 1; const x = b % C, y = (b / C) | 0;
    if (x === C - 1) { const path = []; for (let q = b; q >= 0; q = from[q]) path.push([q % C, (q / C) | 0]); return path; }
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const X = x + i, Y = y + j, id = Y * C + X; if ((!i && !j) || X < 0 || X >= C || Y < lo(X) || Y > hi(X) || done[id]) continue;
      const n = far[b] + cost(X, Y) * (i && j ? 1.35 : 1); if (n < far[id]) { far[id] = n; from[id] = b; open.add(id); }
    }
  }
  return byHand([[0, home], [C - 1, home]]);
}
function above(path) { // 1: over the line, 2: the line itself, 0: under it
  const m = new Uint8Array(C * C), todo = []; for (const [x, y] of path) m[y * C + x] = 2; for (let x = 0; x < C; x++) todo.push([x, 0]);
  while (todo.length) { const [x, y] = todo.pop(); if (x < 0 || y < 0 || x >= C || y >= C || m[y * C + x]) continue; m[y * C + x] = 1; todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
  return m;
}
const cutCache = new Map();
function cuts(set, v, ox, oy) { // for every column: the row where the helmet ends, the chest piece starts and ends, and the boots start
  if (cutCache.has(set + v)) return cutCache.get(set + v);
  const d = (KA.dots ||= readable(KA.knight)).getImageData(ox, oy, C, C).data, [a, b] = v === 'side' ? [18, 30] : [17, 30], mid = x => x >= a && x <= b;
  const neck = above(NECKLINE[set]?.[v] ? byHand(NECKLINE[set][v]) : walk(d, NECK, x => mid(x) ? 26 : 21, x => mid(x) ? 32 : 31, 0.12));
  const hip = above(HIPLINE[set]?.[v] ? byHand(HIPLINE[set][v]) : walk(d, HIP, () => 35, () => 40, 0.25));
  const on = (x, y) => y < C && d[(y * C + x) * 4 + 3] > 0, dark = (x, y) => { const i = (y * C + x) * 4; return d[i] + d[i + 1] + d[i + 2] < 130; }, out = [];
  for (let x = 0; x < C; x++) {
    let up = -1, last = -1, first = C, down = C;
    for (let y = 0; y < C; y++) { if (!on(x, y)) continue; const m = neck[y * C + x]; if (m === 1) up = y; else if (m === 2) { last = Math.max(last, y); first = Math.min(first, y); } else if (down === C) down = y; }
    const head = up < 0 ? 0 : last === up + 1 ? last + 1 : up + 1, top = down < C ? (first === down - 1 ? first : down) : Math.min(first, C - 1); // (the outline itself belongs to both)
    let boots = HIP; for (let y = HIP; y < C; y++) if (hip[y * C + x] === 1 && on(x, y)) boots = y + 1;
    out.push([head, top, on(x, boots) && dark(x, boots) ? boots + 1 : boots, boots]);
  }
  cutCache.set(set + v, out); return out;
}
// Pieces that were painted off the middle line, and how far they move to sit on it: [helmet, chest piece, boots].
const LEAN = {
  light: { back: [0, -1, -1] }, medium: { back: [0, -1, 0] }, heavy: { back: [-1, -1, -1] }, gladiator: { back: [0, -1, 0] }, shadow: { back: [0, -1, 0] }, grove: { back: [0, -1, 0] },
  storm: { back: [-1, -1, -1], side: [0, 1, 1] }, stag: { side: [0, 1, 1] }, void: { front: [1, 1, 1], back: [0, 0, 1], side: [0, 1, 1] },
  bone: { front: [0, 1, 0], back: [0, -1, 0], side: [0, 1, 1] }, ronin: { front: [0, 0, 1], side: [0, 1, 1] }, plague: { side: [0, 0, 1] },
};
const setOf = key => { const t = key && ARMOR[key]?.tier; return SETS.includes(t) ? t : 'bare'; };
const layerCache = new Map(), heroCache = new Map();
function layers(set, v, crystal) { // one set, one view -> head, body, left and right boot
  const key = set + v + (DYED.has(set) ? crystal : '');
  if (layerCache.has(key)) return layerCache.get(key);
  const i = SETS.indexOf(set), ox = (i % 4) * 144 + VIEWS.indexOf(v) * C, oy = Math.floor(i / 4) * C;
  let pic = cut(KA.knight, ox, oy, C, C);
  for (const [x, y] of STRAY[set]?.[v] || []) pic.getContext('2d').clearRect(x, y, 1, 1);
  if (DYED.has(set)) pic = dye(pic, ramp(crystal), blue);
  const part = f => { const o = canvas(C, C); f(o.getContext('2d')); return o; };
  const rect = (x, r) => x.drawImage(pic, ...r, ...r), at = cuts(set, v, ox, oy), piece = f => part(x => { at.forEach((c, X) => { const [a, b] = f(c); if (b > a) x.drawImage(pic, X, a, 1, b - a, X, a, 1, b - a); }); });
  const boots = piece(([, , , r]) => [r, C]);
  if (at.some(c => c[3] > HIP)) { // under a long robe the boots start low: their legs go on up to the hip, where another chest piece may be shorter
    const x = boots.getContext('2d'); for (let X = 18; X < 30; X++) for (let y = HIP; y < at[X][3]; y++) { x.fillStyle = X === 18 || X === 29 || X === 23 || X === 24 ? '#0b0910' : '#231d26'; x.fillRect(X, y, 1, 1); }
  }
  const L = {
    head: piece(([r]) => [0, r]), torso: piece(([, r, s]) => [r, s]),
    legA: part(x => x.drawImage(boots, 0, HIP, 24, C - HIP, 0, HIP, 24, C - HIP)), legB: part(x => x.drawImage(boots, 24, HIP, 24, C - HIP, 24, HIP, 24, C - HIP)),
  };
  if (set === 'plague' && v === 'front') { const t = L.torso.getContext('2d'); for (const [from, to] of [[18, 21], [27, 24]]) t.drawImage(pic, from, 27, 3, 7, to, 27, 3, 7); } // the mask's beak hung there: close the coat
  L.big = L.head; L.head = slimmer(L.head, set, v); // (the icon shows it in full)
  if (v === 'side') for (let y = HIP + 3; y < C; y++) { // the tip of the near boot crosses the middle: keep it on its own leg
    const n = (l, x, w) => { const d = l.getContext('2d').getImageData(x, y, w, 1).data; let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) k++; return k; };
    if (n(L.legB, 24, 24) && n(L.legB, 26, 22) === 0 && n(L.legA, 0, 24)) { rect(L.legA.getContext('2d'), [24, y, 2, 1]); L.legB.getContext('2d').clearRect(24, y, 2, 1); }
  }
  if (v !== 'side') { // the body without its right (M) or left (O) painted arm: that one is holding something
    const bare = (x, edge) => part(o => { o.drawImage(L.torso, 0, 0); const d = o.getImageData(edge, 31, 1, 6).data; o.clearRect(x, 31, 48 - 29, 6); o.fillStyle = '#0b0910'; for (let r = 0; r < 6; r++) if (d[r * 4 + 3]) o.fillRect(edge, 31 + r, 1, 1); });
    L.torsoM = bare(29, 28); L.torsoO = bare(0, 19);
    L.torsoB = part(o => { o.drawImage(L.torsoM, 0, 0, 24, C, 0, 0, 24, C); o.clearRect(0, 31, 24, 6); o.drawImage(L.torsoO, 0, 31, 24, 6, 0, 31, 24, 6); o.drawImage(L.torsoM, 24, 0, 24, C, 24, 0, 24, C); });
  }
  if (v === 'side') { // the same from the side: M without the far arm (a sliver in front of the chest), O without the near one (it hangs over the body)
    const far = o => { const y = set === 'frost' ? 32 : 31, d = o.getImageData(28, y, 1, 37 - y).data; o.clearRect(28, y, C - 28, 37 - y); o.fillStyle = '#0b0910'; for (let r = 0; r < 37 - y; r++) if (d[r * 4 + 3]) o.fillRect(28, y + r, 1, 1); o.clearRect(29, 37, C, 1); };
    const near = o => { o.clearRect(0, 31, 22, 6); o.clearRect(0, 37, 17, 1); if (set !== 'ranger' && set !== 'frost') { o.clearRect(0, 28, 15, 1); o.clearRect(0, 29, 16, 2); o.fillStyle = '#0b0910'; o.fillRect(16, 29, 1, 2); } o.drawImage(L.torso, 23, 31, 4, 6, 18, 31, 4, 6); o.fillStyle = 'rgba(11,9,16,0.35)'; o.fillRect(18, 31, 4, 6); o.fillStyle = '#0b0910'; o.fillRect(17, 31, 1, 6); }; // (the side of the chest it covered, in shade)
    const less = (...cuts) => part(o => { o.drawImage(L.torso, 0, 0); for (const cut of cuts) cut(o); });
    L.torsoM = less(far); L.torsoO = less(near); L.torsoB = less(near, far);
  }
  const lean = LEAN[set]?.[v];
  if (lean) for (const k in L) {
    const by = lean[k === 'head' ? 0 : k.startsWith('torso') ? 1 : k.startsWith('leg') ? 2 : 3]; if (!by) continue;
    const from = L[k]; L[k] = part(x => x.drawImage(from, by, 0));
    if (from.move) L[k].move = spot => { const [q, x, y] = from.move(spot); return [q, x + by, y]; };
  }
  layerCache.set(key, L); return L;
}
// The sleeve of every chest piece, in the colors of its own painting, each from light to dark: shoulder pad, sleeve, cuff, hand.
const SLEEVES = {
  bare: '6b625f 595251 3d3537 / 6b625f 4f4849 332b2d / 5c4a44 473c3c 282226 / b07a52 7a4c34',
  light: '8a6248 573d32 3d2c28 / 817873 584f4f 3d2c28 / 8a6248 573d32 342421 / 9a6e50 5e4030',
  medium: 'c0c7cc 94989c 5c5b5c / a8abad 74777a 474443 / c0c7cc 626468 353536 / 8a5540 643d2e',
  heavy: 'fefdfc bfced9 6f7f94 / b0c1cf 8799ad 4c5364 / e2e9ed 92a7b9 515a6e / 8799ad 515a6e',
  arcane: '5a3a80 40275c 2f1d43 / 54357a 40275c 261737 / d99a5c ba7a47 8a5833 / a0663a 633c2b',
  lunar: 'fbfbfb d7e7ee 8ca6c0 / a6c3d7 7794b0 45526f / e2f1f5 a6c3d7 5b6786 / a6c3d7 586275',
  ranger: '5f664f 4d5341 2a2c28 / 5f664f 454a3a 2a2c28 / 8a5a3c 623c28 3d241b / 764a30 4f2f21',
  gladiator: 'b1875a 775335 4a3322 / b1875a 87603c 4a3322 / 9d734b 60432c 2a1c15 / 9d734b 60432c',
  shadow: '4f3a6e 3f2c57 2b2733 / 4a4358 332f3c 211e28 / 6a3a9c 4a2f70 2b2733 / d4af9a 8f7264',
  frost: 'fbfcfb 78caf1 128ee8 / 79abd1 4c769f 2b4062 / c1f6fb 78caf1 375f8d / 9fe6f7 4792ca',
  fire: 'edbd6f a12f35 671b20 / a12f35 7d2329 4f151a / edbd6f bc803d 8e572a / 9f4c2f 54241d',
  storm: 'faeea2 e6ad2f b37219 / 8292aa 576274 303441 / f3c747 e6ad2f 6f4f25 / 8292aa 4c5567',
  wolf: 'bebebd 939392 4b4a4a / 8a8988 5c5b5a 333131 / d0cdc9 acacac 676666 / be9379 6e5245',
  stag: '799a51 536241 343b2a / 647b43 49553a 2b3123 / 799a51 536241 3e4832 / 939585 5c624c',
  grove: '6d7440 5c6233 38361f / 8d663d 604027 3f2a1b / 5c6233 494128 352b1a / 8d663d 553823',
  plague: '717271 4f4e4d 282827 / 6a6968 454443 2a2928 / 8c8a89 5a5856 343232 / 5c566a 3a3442',
  void: '706ba5 4e4d7d 2e2e4c / 5a5890 3a3665 25243e / 9a4fd0 5a1c89 2e2e4c / 706ba5 3b3d5d',
  bone: 'f9f5ee d7c7b4 7b6759 / b09c8a 7b6759 3f302c / f9f5ee d7c7b4 7b6759 / 937e6e 5e4c43',
  ronin: 'deac5e b73833 891f25 / 565c7a 373b4e 262738 / cb6743 b73833 63151d / 565c7a 373b4e',
  diver: 'e2ca99 a28a5f 635239 / a28a5f 786342 3d2f20 / c4a878 8e7753 564229 / 93918b 5f5c59',
};
const sleeves = new Map();
function armColors(set) {
  if (!sleeves.has(set)) { const [pad, up, cuff, hand] = SLEEVES[set].split(' / ').map(s => s.split(' ').map(h => '#' + h)); sleeves.set(set, { pad, up, cuff, hand: hand[1], handHi: hand[0] }); }
  return sleeves.get(set);
}
// The scarf's wrap round the neck: a clean, outlined band that every helmet sits down into, whatever is worn below it.
const WRAP = { front: [18, 29], side: [17, 28], back: [18, 29] };
function wrap(v, crystal) {
  const cloth = canvas(C, C), x = cloth.getContext('2d'), [l, r] = WRAP[v], c = CRYSTALS[crystal], D = rgb(c.dark), M = rgb(c.mid), mix = k => `rgb(${D.map((q, i) => Math.round(q + (M[i] - q) * k))})`;
  const row = (y, a, b, col) => { x.fillStyle = col; x.fillRect(a, y, b - a + 1, 1); };
  row(26, l + 1, r - 1, c.dark); row(27, l, r, c.dark); row(28, l, r, mix(0.45)); row(29, l, r, mix(0.6)); row(30, l + 1, r - 1, mix(0.35)); row(31, l + 3, r - 3, c.dark);
  x.fillStyle = c.mid; x.fillRect(l + 1, 29, 3, 1); x.fillRect(r - 4, 28, 3, 1); // light on the folds
  x.fillStyle = c.dark; for (const [X, Y] of [[4, 30], [5, 29], [6, 29], [7, 28], [r - l - 1, 29]]) x.fillRect(l + X, Y, 1, 1); // creases
  const o = canvas(C, C), y = o.getContext('2d'), edge = fill(cloth, '#0b0910');
  for (const [a, b] of [[-1, 0], [1, 0], [0, 1]]) y.drawImage(edge, a, b);
  y.drawImage(cloth, 0, 0); return o;
}
function plugs(under, head, brim) { // the odd see-through dot between a helmet and a chest piece from different sets: closed with outline (and pinholes at the waist)
  const o = canvas(C, C), x = o.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#0b0910';
  for (const p of under) x.drawImage(p, 0, 0); x.fillRect(20, 25, 8, 7); x.drawImage(brim, 0, 1); x.drawImage(head, 0, 0);
  const d = x.getImageData(0, 0, C, C).data, out = new Uint8Array(C * C), todo = [0]; x.clearRect(0, 0, C, C);
  while (todo.length) { const i = todo.pop(), X = i % C; if (out[i] || d[i * 4 + 3]) continue; out[i] = 1; if (X) todo.push(i - 1); if (X < C - 1) todo.push(i + 1); if (i >= C) todo.push(i - C); if (i < C * C - C) todo.push(i + C); }
  for (let i = 22 * C; i < 39 * C; i++) if (!d[i * 4 + 3] && !out[i] && (i < 31 * C || (i % C > 17 && i % C < 30))) x.fillRect(i % C, (i / C) | 0, 1, 1);
  return o;
}
// The plain hood and its scarf are one cloth: the hood ends in a round curve, a soft fold runs under it, and the scarf lies
// round that as a crescent with its ends curling up at the sides. Per column, from the side to the middle:
// the hood's last row, then the scarf's first and last (the row between them is the fold).
const JOIN = [[26, 27, 28], [25, 27, 29], [26, 28, 30], [26, 28, 30], [27, 29, 31], [27, 29, 31], [27, 29, 31]];
// From the side: under the face, and at the back, where the scarf starts right at the spot the hood curves in.
const CHIN = [[26, 27, 28], [26, 28, 29], [26, 28, 30], [26, 28, 31], [26, 28, 31], [26, 28, 31], [26, 28, 31]], NAPE = [[23, 24, 26], [23, 25, 28], [24, 26, 29], [25, 27, 30], [25, 27, 30], [26, 28, 31], [26, 28, 31]];
function hoodScarf(head, v, crystal) {
  const l = WRAP[v][0] - 1, r = WRAP[v][1] + 1, c = CRYSTALS[crystal], D = rgb(c.dark), M = rgb(c.mid), mix = k => `rgb(${D.map((q, i) => Math.round(k < 0 ? q * (1 + k) : q + (M[i] - q) * k))})`;
  const hood = canvas(C, C), h = hood.getContext('2d'), cloth = canvas(C, C), x = cloth.getContext('2d'); h.drawImage(head, 0, 0);
  for (let X = l; X <= r; X++) {
    const e = Math.min(X - l, r - X), [end, top, low] = (v !== 'side' ? JOIN : X > 22 ? CHIN : NAPE)[e]; h.clearRect(X, end + 1, 1, C);
    if (top > end + 1) { x.fillStyle = mix(-0.5); x.fillRect(X, end + 1, 1, top - end - 1); }
    for (let y = top; y <= low; y++) { x.fillStyle = mix(y === low && e > 1 ? 0.05 : y === top ? 0.8 : 0.5); x.fillRect(X, y, 1, 1); }
  }
  const o = canvas(C, C), y = o.getContext('2d'), edge = fill(cloth, '#0b0910');
  for (const [a, b] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) y.drawImage(edge, a, b);
  y.drawImage(cloth, 0, 0); hood.move = head.move; hood.big = head.big; return [hood, o];
}
const brimOf = head => { const c = fill(head, '#0b0910'); c.getContext('2d').clearRect(0, 0, C, NECK - 4); return c; }; // only the very bottom of the helmet
// From the side, two helmets need a touch when their own chest piece isn't worn below them.
// Frost: its ice shoulder covered the front of the jaw in the painting, so the rim is drawn on round to the chin: [column, row, how many, color]
const JAW = [[27, 24, 4, '#0a0b11'], [31, 24, 1, '#375f8d'], [32, 24, 1, '#0b0910'], [24, 25, 5, '#0a0b11'], [29, 25, 2, '#375f8d'], [31, 25, 1, '#0b0910'], [26, 26, 1, '#2b4062'], [27, 26, 2, '#4c769f'], [29, 26, 2, '#0b0910'], [27, 27, 2, '#0b0910']];
function withJaw(head) {
  const o = canvas(C, C), x = o.getContext('2d'); x.drawImage(head, 0, 0);
  for (const [X, y, n, col] of JAW) { x.fillStyle = col; x.fillRect(X, y, n, 1); }
  return o;
}
// Plague: the collar tucks into the scarf, and the scarf runs round it at one height.
function tucked(head, scarf) {
  const a = canvas(C, C), b = canvas(C, C), x = b.getContext('2d'); a.getContext('2d').drawImage(head, 0, 0, C, 27, 0, 0, C, 27);
  x.drawImage(scarf, 0, 28, C, C - 28, 0, 28, C, C - 28); x.fillStyle = '#0b0910'; x.fillRect(WRAP.side[0], 27, WRAP.side[1] - WRAP.side[0] + 1, 1);
  return [a, b];
}
// Everything for one outfit: per view the four layers and the scarf, each also in white (hit) and in your color (dash trail).
export function paintedHero(crystal, helm, chest, boots) {
  if (!KA.knight) return null;
  const key = [crystal, helm, chest, boots].join('|');
  if (heroCache.has(key)) return heroCache.get(key);
  const out = {};
  for (const v of VIEWS) {
    const h = layers(setOf(helm), v, crystal), t = layers(setOf(chest), v, crystal), b = layers(setOf(boots), v, crystal);
    const plainHood = !chest && setOf(helm) === 'bare'; let [hood, crescent] = plainHood ? hoodScarf(h.head, v, crystal) : [h.head], scarf = plainHood ? crescent : chest ? canvas(C, C) : wrap(v, crystal); // (a chestplate takes the scarf's place)
    if (v === 'side' && setOf(helm) === 'frost' && setOf(chest) !== 'frost') hood = withJaw(hood);
    if (v === 'side' && setOf(helm) === 'plague' && !chest) [hood, scarf] = tucked(hood, scarf);
    const plain = { legA: b.legA, legB: b.legB, torso: t.torso, plug: plugs([b.legA, b.legB, t.torso, scarf], hood, plainHood ? canvas(C, C) : brimOf(hood)), scarf, brim: plainHood ? canvas(C, C) : brimOf(hood), head: hood, ...(t.torsoM && { torsoM: t.torsoM, torsoO: t.torsoO, torsoB: t.torsoB }) }, white = {}, tint = {};
    for (const [n, p] of Object.entries(plain)) { white[n] = fill(p, '#ffffff'); tint[n] = fill(p, CRYSTALS[crystal].mid); }
    out[v] = { plain, white, tint, scarf: !chest, fx: (FX[helm]?.[v === 'back' ? 'front' : v] || []).map(h.head.move).map(([kind, x, y]) => ({ kind, x, y })) };
    if (setOf(helm) === 'plague' && v === 'side') out[v].over = cut(h.head, 30, 12, 18, 20); // the beak goes in front of your weapon
  }
  out.arm = armColors(setOf(chest));
  if (heroCache.size > 60) heroCache.clear();
  heroCache.set(key, out); return out;
}
export const CELL = { C, FOOT, HIP, X: 24 };

// a small square picture of a knight's head and shoulders (32x32, shown at half size: one art pixel = one screen pixel)
export function paintedPortrait(crystal, helm, chest) {
  const H = paintedHero(crystal, helm, chest, null); if (!H) return null;
  const c = canvas(32, 32), x = c.getContext('2d'), P = H.front.plain;
  x.fillStyle = '#13101b'; x.fillRect(0, 0, 32, 32);
  for (const n of ['torso', 'scarf', 'brim', 'head']) x.drawImage(P[n], -8, n === 'brim' ? -3 : -4);
  return c;
}

// ---------------- icons (40x40)
function fitIcon(src, max = 3, min = 1) { // the picture's own pixels, as big as whole steps allow, in the middle
  const w = src.width, h = src.height, d = src.getContext('2d').getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const c = canvas(40, 40), x = c.getContext('2d'); if (x1 < 0) return c;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, s = Math.max(min, Math.min(max, Math.floor(40 / Math.max(bw, bh))));
  x.imageSmoothingEnabled = false;
  x.drawImage(src, x0, y0, bw, bh, Math.floor((40 - bw * s) / 2), Math.floor((40 - bh * s) / 2), bw * s, bh * s);
  return c;
}
// Just the boots, as a matching pair standing a little apart: no hands, coat or robe. The shaft goes up a few rows, and each boot gets its own outline.
const BOOT_EDGE = { arcane: [18, 29], plague: [18, 29], wolf: [17, 30] }; // (further out hangs the robe or coat)
function bootPair(L, set) {
  const o = canvas(C, C), x = o.getContext('2d', { willReadFrequently: true }), [a, b] = BOOT_EDGE[set] || [0, C - 1], UP = 3;
  const light = (leg, from, to) => { const q = leg.getContext('2d').getImageData(from, HIP, to - from + 1, C - HIP).data; let s = 0; for (let i = 0; i < q.length; i += 4) if (q[i + 3]) s += q[i] + q[i + 1] + q[i + 2]; return s; };
  const left = light(L.legA, a, 23) >= light(L.legB, 24, b), leg = left ? L.legA : L.legB, from = left ? a : 24, w = left ? 24 - a : b - 23; // the better lit one, and the same one mirrored
  for (const flip of [false, true]) {
    x.save(); if (flip) { x.translate(C, 0); x.scale(-1, 1); }
    const X = from + (left ? -1 : 1); x.drawImage(leg, from, HIP, w, C - HIP, X, HIP, w, C - HIP);
    for (let i = 1; i <= UP; i++) x.drawImage(leg, from, HIP, w, 1, X, HIP - i, w, 1);
    x.restore();
  }
  const img = x.getImageData(0, 0, C, C), d = img.data, on = new Uint8Array(C * C); for (let i = 0; i < C * C; i++) on[i] = d[i * 4 + 3] ? 1 : 0;
  const has = (X, Y) => X >= 0 && Y >= 0 && X < C && Y < C && on[Y * C + X]; x.fillStyle = '#0b0910';
  for (let y = 0; y < C; y++) for (let X = 0; X < C; X++) { // color never ends at the open air: the outline goes all the way round
    const i = (y * C + X) * 4; if (has(X, y) && d[i] + d[i + 1] + d[i + 2] > 110 && !(has(X - 1, y) && has(X + 1, y) && has(X, y + 1))) x.fillRect(X, y, 1, 1);
    if (y === HIP - UP && has(X, y) && has(X - 1, y) && has(X + 1, y)) x.fillRect(X, y - 1, 1, 1);
  }
  return o;
}
export function paintedArmorIcon(key, slot, crystal, worn = false) { // worn: one dot per dot of the knight, for armor floating in the world
  if (!KA.knight || setOf(key) === 'bare') return null;
  const L = layers(setOf(key), 'front', crystal);
  if (slot === 'helmet') return fitIcon(worn ? L.head : L.big, 1);
  if (slot === 'chest') return fitIcon(L.torso, worn ? 1 : 2, worn ? 1 : 2);
  return fitIcon(bootPair(L, setOf(key)), worn ? 1 : 2, worn ? 1 : 2);
}
const TRINKETS = ['bone_necklace', 'copper_pendant', 'wolf_tooth', 'amber_amulet', 'vampire_fang', 'moon_locket', 'second_heart', 'star_pendant', 'heartseed_amulet', 'mountain_heart', 'serpent_choker', 'zephyr_amulet', 'storm_eye',
  'iron_ring', 'silver_ring', 'jade_ring', 'ruby_ring', 'sapphire_ring', 'emerald_ring', 'topaz_ring', 'berserker_band', 'quicksilver', 'granite_band', 'four_winds', 'moonstone_ring', 'kings_ring',
  'lucky_coin', 'rabbit_foot', 'wax_candle', 'sand_hourglass', 'owl_feather', 'war_horn', 'wisp_jar', 'firefly_lantern', 'cursed_doll', 'bottled_lightning', 'mountain_idol', 'phoenix_feather', 'stasis_glass'];
export function paintedAccIcon(type, a) {
  const i = TRINKETS.indexOf(type);
  if (i >= 0 && KA.trinkets) { const c = canvas(40, 40); c.getContext('2d').drawImage(KA.trinkets, (i % 8) * 32, Math.floor(i / 8) * 32, 32, 32, 4, 4, 32, 32); return c; }
  if (a.slot === 'cape' && KA.capes) return fitIcon(cape(a, 'back').plain, 2);
  return null;
}

// ---------------- capes, packs, wings and banners
const CW = 64, CH = 56, CAPES = ['cape', 'jag', 'pack', 'potion', 'quiver', 'shell', 'banner', 'gale', 'wyrm', 'seraph'];
const capeCache = new Map();
const capeKind = L => { const b = L.back || 'cape'; return b === 'cape' ? (L.jag ? 'jag' : 'cape') : b === 'pack' ? (L.bottles ? 'potion' : 'pack') : b === 'dragon' ? 'wyrm' : b === 'wings' ? (L.big ? 'seraph' : 'gale') : b; };
function patch(c, ragged) { // see-through spots in the upper part of a cape or pack (armor showed through them) take the color of the cloth below
  const x = c.getContext('2d'), w = c.width, D = x.getImageData(0, 0, w, c.height), d = D.data, on = (X, Y) => d[(Y * w + X) * 4 + 3] > 200;
  for (let y = c.height - 2 - (ragged ? 8 : 3); y >= 0; y--) {
    let l = 0, r = w - 1; while (l < w && !on(l, y)) l++; while (r > l && !on(r, y)) r--;
    for (let X = l + 1; X < r; X++) if (!on(X, y)) { const from = on(X, y + 1) ? ((y + 1) * w + X) * 4 : (y * w + X - 1) * 4, to = (y * w + X) * 4; for (let k = 0; k < 4; k++) d[to + k] = d[from + k]; }
  }
  x.putImageData(D, 0, 0);
}
function cape(a, v) {
  const kind = capeKind(a.look), key = [a.look.c1, a.look.c2, kind, v].join('|');
  if (capeCache.has(key)) return capeCache.get(key);
  const i = CAPES.indexOf(kind);
  let p = cut(KA.capes, (i % 2) * 192 + VIEWS.indexOf(v) * CW, Math.floor(i / 2) * CH, CW, CH);
  if (i < 2) p = dye(p, [[0, [8, 6, 12]], [0.12, rgb(a.look.c2).map(x => x * 0.55)], [0.26, rgb(a.look.c2)], [0.4, rgb(a.look.c1)], [0.62, rgb(a.look.c3)]], () => true);
  if (v === 'back' && i < 6 && kind !== 'quiver') patch(p, kind === 'jag');
  if (v === 'front' && i < 2) p = hemmed(p, 33);
  const o = { kind, plain: p, white: fill(p, '#ffffff') }; capeCache.set(key, o); return o;
}
// Facing you, a cape ends above your ankles: its lower half is gathered up (rows left out evenly), so the hem keeps its shape.
const HEM = 46;
function hemmed(p, top) {
  const d = p.getContext('2d').getImageData(0, 0, CW, CH).data; let low = CH - 1; while (low > 0 && !d.subarray(low * CW * 4, (low + 1) * CW * 4).some((q, i) => i % 4 === 3 && q)) low--;
  if (low <= HEM) return p;
  const c = canvas(CW, CH), x = c.getContext('2d'), solid = 4; x.drawImage(p, 0, 0, CW, top, 0, 0, CW, top); // (the last rows, the hem itself, stay whole)
  for (let r = top; r <= HEM; r++) { const from = r > HEM - solid ? low - (HEM - r) : top + Math.round((r - top) * (low - solid - top) / (HEM - solid - top)); x.drawImage(p, 0, from, CW, 1, 0, r, CW, 1); }
  return c;
}
const dimmed = p => { const c = canvas(p.width, p.height), x = c.getContext('2d'); x.drawImage(p, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(11,9,16,0.45)'; x.fillRect(0, 0, c.width, c.height); return c; };
// The part of a cape that lies over your shoulders and holds it on: [first column, last column, first row, last row], on the 48x48 knight.
const COLLAR = {
  front: [[14, 15, 29, 31], [16, 17, 28, 31], [18, 19, 28, 30], [20, 27, 28, 29], [28, 29, 28, 30], [30, 31, 28, 31], [32, 33, 29, 31]],
  side: [[11, 12, 31, 36], [13, 14, 29, 35], [15, 16, 28, 32], [17, 19, 28, 31], [20, 23, 28, 30], [24, 28, 28, 29]],
};
const collars = new Map();
function collar(look, v, flat) {
  const key = [look.c1, look.c2, look.c3, v, flat].join('|'); if (collars.has(key)) return collars.get(key);
  const cloth = canvas(C, C), x = cloth.getContext('2d');
  COLLAR[v].forEach(([a, b, y0, y1], i) => { x.fillStyle = i % 2 ? look.c1 : look.c2; x.fillRect(a, y0, b - a + 1, y1 - y0 + 1); x.fillStyle = look.c2; x.fillRect(a, y1, b - a + 1, 1); x.fillStyle = look.c3; if (i % 2) x.fillRect(a, y0 + 1, 1, 1); });
  const [px, py] = v === 'front' ? [23, 29] : [26, 29]; x.fillStyle = '#8a5a1a'; x.fillRect(px, py, 2, 2); x.fillStyle = '#ffd34a'; x.fillRect(px, py, 2, 1); // the clasp
  const o = canvas(C, C), y = o.getContext('2d'), edge = fill(cloth, '#0b0910'); for (const [a, b] of [[-1, 0], [1, 0], [0, 1]]) y.drawImage(edge, a, b); y.drawImage(cloth, 0, 0);
  const out = flat ? fill(o, flat) : o; collars.set(key, out); return out;
}
// Same three moments as drawCape in accessories.js: 'behind' the body, 'over' the back, or 'top' (after the head).
export function paintedCape(ctx, part, a, { back, front, bob, walking, dashing, white, tint }) {
  if (!KA.capes) return false;
  const v = back ? 'back' : front ? 'front' : 'side', c = cape(a, v), cloth = c.kind === 'cape' || c.kind === 'jag', wing = ['gale', 'wyrm', 'seraph'].includes(c.kind);
  if (cloth && !back && part === 'over') { const from = v === 'side' ? 16 : 0; ctx.drawImage(collar(a.look, v, white ? '#ffffff' : tint), from, 0, C - from, C, from - 24, -FOOT + bob, C - from, C); return true; } // (from the side, the part behind your back is drawn with the cape, under your weapon)
  if (part !== (!back ? 'behind' : cloth || c.kind === 'pack' || c.kind === 'potion' || c.kind === 'shell' ? 'over' : 'top')) return true;
  const img = white ? c.white : tint ? fillTint(c, tint) : c.plain, t = G.t, X = -32, Y = -51 + bob;
  if (cloth) { // it hangs from the shoulders: every row lower down swings a bit more, and streams back when you run
    const top = 33, wind = G.state === 'title' ? 1 : 0, amp = wind ? 2.2 : walking ? 1.6 : 0.8, sp = wind ? 3.2 : walking ? 10 : 2.6, pull = wind ? 0.3 : !back && !front ? (dashing ? 0.95 : walking ? 0.4 : 0.05) : 0;
    if (front) { const c2 = cape(a, 'back'), short = (c2.short ||= { plain: hemmed(c2.plain, top) }), im = white ? (short.white ||= fill(short.plain, '#ffffff')) : tint ? fillTint(short, tint) : (short.dim ||= dimmed(short.plain)); for (let r = 0; r < CH - 2; r++) ctx.drawImage(im, 0, r, CW, 1, X + (r > top ? Math.round(Math.sin(t * sp - r * 0.35) * amp * (r - top) / 18) : 0), Y + r, CW, 1); } // its inside, behind you
    ctx.drawImage(img, 0, 0, CW, top, X, Y, CW, top);
    for (let r = top; r < CH; r++) { const k = (r - top) / 18, dx = Math.round(Math.sin(t * sp - r * 0.35) * amp * k - (r - top) * pull - (back || front ? 0 : 3 * Math.max(0, 1 - k))), dy = dashing && !back && !front ? -Math.round((r - top) * 0.45) : 0; ctx.drawImage(img, 0, r, CW, 1, X + dx, Y + r + dy, CW, 1); }
    if (!back && !front) ctx.drawImage(collar(a.look, v, white ? '#ffffff' : tint), -24, -FOOT + bob);
  } else if (wing) { // the tips beat, the roots stay put
    const beat = Math.sin(t * (walking ? 9 : 2.6)) * (walking ? 3 : 1.6) + (dashing ? 4 : 0);
    for (let x = 0; x < CW; x += 2) { const d = Math.max(0, Math.abs(x - 31) - 8) / 22; ctx.drawImage(img, x, 0, 2, CH, X + x, Y - Math.round(beat * d), 2, CH); }
  } else if (c.kind === 'banner') { // the pole stands still, the cloth waves
    const pole = v === 'side' ? 26 : v === 'front' ? 22 : 24;
    ctx.drawImage(img, pole, 0, CW - pole, CH, X + pole, Y, CW - pole, CH);
    for (let x = 0; x < pole; x++) { const k = (pole - x) / pole; ctx.drawImage(img, x, 0, 1, CH, X + x, Y + Math.round(Math.sin(t * (walking ? 9 : 4) + x * 0.35) * 1.8 * k), 1, CH); }
  } else ctx.drawImage(img, X, Y);
  return true;
}
const fillTint = (c, color) => (c['t' + color] ||= fill(c.plain, color));

// ---------------- weapons and shields: [sheet x, y, cell w, h, grip x, y]
const AT = { swords: [0, 0], daggers: [0, 80], fists: [0, 128], flails: [96, 0], great: [176, 0], hammers: [112, 80], scythes: [208, 80], shields: [0, 184], spears: [112, 164], bows: [112, 224] };
const W = {
  sword: ['swords', 0, 0, 48, 20, 15, 9], jade_scimitar: ['swords', 48, 0, 48, 20, 14, 11], frostbrand: ['swords', 0, 20, 48, 20, 14, 9], ember_saber: ['swords', 48, 20, 48, 20, 15, 10],
  ember_rime_f: ['swords', 0, 40, 48, 20, 14, 9], ember_rime_i: ['swords', 48, 40, 48, 20, 14, 9], moonblade: ['swords', 0, 60, 48, 20, 12, 9], twin_blades: ['swords', 48, 60, 48, 20, 16, 9],
  dagger: ['daggers', 0, 0, 32, 16, 10, 7], fang_knives: ['daggers', 32, 0, 32, 16, 10, 8], venom_kris: ['daggers', 0, 16, 32, 16, 9, 7], thornfangs: ['daggers', 32, 16, 32, 16, 8, 8], shadow_fangs: ['daggers', 0, 32, 32, 16, 9, 7],
  greatsword: ['great', 0, 0, 64, 20, 16, 9], claymore: ['great', 0, 20, 64, 20, 17, 9], obsidian_cleaver: ['great', 0, 40, 64, 20, 19, 9], dragonfang: ['great', 0, 60, 64, 20, 16, 9],
  hammer: ['hammers', 0, 0, 48, 24, 13, 11], iron_maul: ['hammers', 48, 0, 48, 24, 13, 11], geode_crusher: ['hammers', 0, 24, 48, 24, 12, 12], puffcap_maul: ['hammers', 48, 24, 48, 24, 14, 12], thunder_hammer: ['hammers', 0, 48, 48, 24, 12, 11],
  spear: ['spears', 0, 0, 64, 20, 22, 9], war_pike: ['spears', 64, 0, 64, 20, 17, 9], trident: ['spears', 0, 20, 64, 20, 21, 9], halberd: ['spears', 64, 20, 64, 20, 20, 10], antler_lance: ['spears', 0, 40, 64, 20, 20, 9], dragon_lance: ['spears', 64, 40, 64, 20, 19, 9],
  scythe: ['scythes', 0, 0, 48, 28, 16, 8], bone_reaper: ['scythes', 48, 0, 48, 28, 16, 9], shadow_scythe: ['scythes', 0, 28, 48, 28, 16, 7], twin_sickles: ['scythes', 48, 28, 48, 28, 15, 16], soul_harvester: ['scythes', 0, 56, 48, 28, 23, 13],
  flail: ['flails', 0, 0, 40, 20, 10, 9], flailBall: ['flails', 40, 0, 40, 20, 19, 9], morning_star: ['flails', 0, 20, 40, 20, 8, 9], morning_starBall: ['flails', 40, 20, 40, 20, 19, 9],
  venom_flail: ['flails', 0, 40, 40, 20, 9, 9], venom_flailBall: ['flails', 40, 40, 40, 20, 19, 9], comet_flail: ['flails', 0, 60, 40, 20, 8, 9], comet_flailBall: ['flails', 40, 60, 40, 20, 19, 9],
  gauntlet: ['fists', 0, 0, 28, 28, 13, 14], iron_knuckles: ['fists', 28, 0, 28, 28, 13, 14], magma_fists: ['fists', 56, 0, 28, 28, 13, 14], storm_fists: ['fists', 84, 0, 28, 28, 13, 14],
  glaive: ['fists', 0, 28, 28, 28, 13, 13], chakram: ['fists', 28, 28, 28, 28, 13, 13], gale_disc: ['fists', 56, 28, 28, 28, 13, 13], eclipse_disc: ['fists', 84, 28, 28, 28, 13, 13],
  bow: ['bows', 0, 0, 32, 40, 12, 19], longbow: ['bows', 32, 0, 32, 40, 11, 19], frost_bow: ['bows', 64, 0, 32, 40, 11, 19], briar_bow: ['bows', 96, 0, 32, 40, 11, 19], moonbow: ['bows', 0, 40, 32, 40, 11, 19],
  arbalest: ['bows', 32, 40, 32, 40, 12, 18], storm_repeater: ['bows', 64, 40, 32, 40, 12, 18],
};
const SHIELDS = ['shield', 'tower_shield', 'storm_aegis', 'sun_aegis'];
function trim(c, gx, gy) { // cut away the empty edge around a picture; the grip moves with it
  const w = c.width, h = c.height, d = pixels(c); let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const img = cut(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1); if (c._cell) cutFrom(img, c._cell[0], c._cell[1] + x0, c._cell[2] + y0);
  return { img, px: gx - x0, py: gy - y0 };
}
const lazyRots = (o, name, make) => Object.defineProperty(o, name, { configurable: true, get() { const v = make(); Object.defineProperty(o, name, { value: v, writable: true }); return v; } });
function buildWeapons() {
  const dots = readable(KA.weapons);
  for (const [k, [sheet, x, y, w, h, gx, gy]] of Object.entries(W)) {
    const old = S.weapons[k] || {}, n = { half: old.half, string: old.string, crossbow: old.crossbow, painted: true, ...trim(cutFrom(cut(KA.weapons, AT[sheet][0] + x, AT[sheet][1] + y, w, h), dots, AT[sheet][0] + x, AT[sheet][1] + y), gx, gy) };
    lazyRots(n, 'rots', () => rotations(n.img, n.px, n.py, 48)); // turned, for the inventory icon (in your hand it's turn.js)
    n.flips = sheet === 'scythes'; // facing left: the right way up
    S.weapons[k] = n;
  }
  const big = {}; SHIELDS.forEach((k, i) => { big[k] = [0, 32].map(y => trim(cutFrom(cut(KA.weapons, AT.shields[0] + i * 28, AT.shields[1] + y, 28, 32), dots, AT.shields[0] + i * 28, AT.shields[1] + y), 14, 16).img); });
  const set = ([b, s]) => ({ shield: s, bigShield: b, bigShieldWhite: fill(b, '#ffffff') });
  for (const k of SHIELDS.slice(1)) S.shields[k] = set(big[k]);
  KA.baseShield = {}; for (const c of Object.keys(CRYSTALS)) later(KA.baseShield, c, () => set(big.shield.map(p => dye(p, ramp(c), (r, g, b) => b > 150 && b > r + 60)))); // the plain shield's gem is your color
}

const warm = i => { if (i >= SETS.length * 3) return; layers(SETS[(i / 3) | 0], VIEWS[i % 3], G.crystal); setTimeout(warm, 60, i + 1); }; // every set is taken apart ahead of time, bit by bit, so changing gear never makes the game wait
export function loadKnightArt() {
  for (const n of ['knight', 'capes', 'weapons', 'trinkets']) {
    picture(`assets/art/${n}.png`, img => { KA[n] = img; if (n === 'weapons') buildWeapons(); KA.v++; if (n === 'knight') warm(0); });
  }
}
