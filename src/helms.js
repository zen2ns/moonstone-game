// Grand helmets: the showpiece of the better armor sets. Each one is drawn here, pixel by pixel, for the three views
// (side = facing right, front, back), and marks `anchors`: spots that get a little animation every frame
// (flames flickering on a crown, frost twinkling on ice, sparks on gold wings...). See helmFx below.
//
// Coordinates are "head space": the round helmet is x 0..15, y 0..13, same as every other helmet; anything sticking
// out (crowns, horns, wings, beaks, halos) goes into padding around it, so the head itself stays where it always is.
//
// Palette letters: o outline, k shadow, e the knight's glowing eyes, digits / X = the helmet's own colors (HELM_PAL).

import { G } from './state.js';

export const HELM_PAL = {
  frost_crown: { 1: '#cfe6f5', 2: '#ffffff', 3: '#7fa0c4', 4: '#3c6fa0', 5: '#8fe3ff', 6: '#45c3ee', X: '#c4f5ff', k: '#0a1422' },
  flame_crown: { 1: '#4e3a3c', 2: '#73585a', 3: '#2a1e20', 4: '#a8865e', 0: '#6e5236', 5: '#9a6a1a', 6: '#e0b84a', 7: '#f07a2a', 8: '#ffd98a', 9: '#ff4a1a', k: '#120a08' },
  storm_helm:  { 1: '#4a5274', 2: '#6a76a0', 3: '#2c3148', 5: '#a3861d', 6: '#e0b84a', 8: '#fff3b0', X: '#f2d43a', 9: '#ffffff', k: '#0a0c18' },
  wolf_hood:   { 1: '#8a8f9c', 2: '#b8bdc8', 3: '#555a68', 4: '#f2ecd8', 5: '#1a1418', 6: '#c8a888', 7: '#e0b84a' },
  stag_helm:   { 1: '#4a7a62', 2: '#8fc0a0', 3: '#2a4a3c', 4: '#f0e2c0', 5: '#b89a68', 6: '#5fa04a', X: '#8ff0b0', k: '#08120e' },
  grove_crown: { 1: '#7a5a3c', 2: '#a8845a', 3: '#4a3222', 4: '#5fa04a', 5: '#8ac068', 6: '#3a6a30', 7: '#ffd23f', X: '#ffe98a', 9: '#fff6cc', k: '#0c0804' },
  plague_mask: { 1: '#2a2433', 2: '#3e3650', 3: '#17121f', 4: '#d9cfb4', 5: '#a8987a', 6: '#86d84a', 7: '#7a5a3a', 8: '#4a3a2a', X: '#e0ffc0' },
  bone_skull:  { 1: '#e8dfc8', 2: '#fff8e6', 3: '#a89a7c', 4: '#8a7658', 5: '#4a3e30', 6: '#3fe0c0', k: '#0d0a12' },
  ronin_kabuto: { 1: '#9a2a2a', 2: '#c84a3a', 3: '#5a1414', 4: '#2a2228', 6: '#e0b84a', 8: '#3a3540', 9: '#fff3b0', k: '#0d0a12' },
  diver_helm:  { 1: '#c8923a', 2: '#f2cf7a', 3: '#8a5a1e', 4: '#5e3a14', 6: '#e8b45a', 7: '#0f3a44', 8: '#2a2a33', 9: '#fff3c4', X: '#5fe8d8', k: '#0a0806' },
  void_crown:  { 1: '#2a2140', 2: '#4b3f8f', 3: '#140f22', 4: '#7b34e8', 6: '#a9a2ff', 7: '#e2c8ff', X: '#c48cff', 9: '#ffffff', k: '#06030c' },
};

// Little animations: what each anchor kind looks like (colors per helmet).
const FX_COL = {
  frost_crown: ['#ffffff', '#c4f5ff', '#8fe3ff'],
  flame_crown: ['#ff4a1a', '#f07a2a', '#ffd98a'],
  storm_helm:  ['#fff3b0', '#f2d43a', '#ffffff'],
  wolf_hood:   ['#e0b84a', '#fff3c4', '#e0b84a'],
  stag_helm:   ['#8ff0b0', '#eafff0', '#8ff0b0'],
  grove_crown: ['#ffd23f', '#fff6cc', '#8ac068'],
  plague_mask: ['#86d84a', '#c4ff8a', '#4f9a2a'],
  void_crown:  ['#c48cff', '#e2c8ff', '#ffffff'],
  bone_skull:  ['#1a8a78', '#3fe0c0', '#c8fff0'],
  ronin_kabuto: ['#fff3b0', '#e0b84a', '#ffffff'],
  diver_helm:  ['#bff4ff', '#ffffff', '#5fe8d8'],
};

const SIZE = { stag_helm: [7, 10], grove_crown: [6, 12], frost_crown: [3, 10], flame_crown: [4, 10], storm_helm: [6, 9], wolf_hood: [3, 5], plague_mask: [4, 5], void_crown: [5, 9], bone_skull: [5, 5], ronin_kabuto: [4, 7], diver_helm: [3, 4] }; // [side padding, room on top]
export const GRAND_HELMS = Object.keys(SIZE);

export function grandHelm(view, key) {
  const [pad, top] = SIZE[key];
  const W = 16 + pad * 2, H = 14 + top, cx = 7.5, cy = 7, rx = 7.7, ry = 6.9;
  const g = Array.from({ length: H }, () => Array(W).fill('.'));
  const anchors = [];
  let over = null; // a part of the helmet that sticks out in front of the face and should be drawn over held weapons
  const inDome = (x, y) => x >= 0 && y >= 0 && x < 16 && y < 14 && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  const P = (x, y, ch) => { const X = Math.round(x) + pad, Y = Math.round(y) + top; if (Y >= 0 && Y < H && X >= 0 && X < W) g[Y][X] = ch; };
  const get = (x, y) => { const X = Math.round(x) + pad, Y = Math.round(y) + top; return Y >= 0 && Y < H && X >= 0 && X < W ? g[Y][X] : '.'; };
  const A = (x, y, kind) => anchors.push({ x: Math.round(x) + pad, y: Math.round(y) + top, kind });
  const ty = x => { for (let y = 0; y < 14; y++) if (inDome(Math.round(x), y)) return y; return 7; };
  const front = view === 'front', side = view === 'side', back = view === 'back';
  const mirror = (pts, f) => { for (const [x, y, c] of pts) { f(x, y, c); f(15 - x, y, c); } };
  // a tapering spike/shard from a dome column: wBase wide at the bottom, leaning `lean` px by the tip
  const spike = (xc, h, lean, wBase, cols, anchor) => {
    const base = ty(xc) + 1;
    for (let k = 0; k < h; k++) {
      const f = k / h, mx = xc + lean * f * f, half = Math.max(0, (wBase - 1) / 2 * (1 - f));
      for (let px = Math.round(mx - half); px <= Math.round(mx + half); px++) P(px, base - k, px < mx - 0.4 ? cols[0] : px > mx + 0.4 ? cols[2] : cols[1]);
    }
    const tx = xc + lean, tyy = base - h;
    P(tx, tyy, cols[3] || cols[1]);
    if (anchor) A(tx, tyy - 1, anchor);
  };
  const line = (pts, ch, ch2) => { // polyline, 1px (ch2: a second pixel row under it for thickness)
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let s = 0; s <= n; s++) { const x = x0 + (x1 - x0) * s / n, y = y0 + (y1 - y0) * s / n; if (ch2) P(x, y + 1, ch2); P(x, y, ch); }
    }
  };
  const tri = (a, b, c, ch) => { // fill a triangle (head space)
    const x0 = Math.floor(Math.min(a[0], b[0], c[0])), x1 = Math.ceil(Math.max(a[0], b[0], c[0])), y0 = Math.floor(Math.min(a[1], b[1], c[1])), y1 = Math.ceil(Math.max(a[1], b[1], c[1]));
    const s = (p, q, r) => (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1]);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const p = [x, y], d1 = s(p, a, b), d2 = s(p, b, c), d3 = s(p, c, a); if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) P(x, y, ch); }
  };
  // the round helmet: outline + shading (shade(x, y) picks the inside color)
  const dome = shade => {
    for (let y = 0; y < 14; y++) for (let x = 0; x < 16; x++) {
      if (!inDome(x, y)) continue;
      const edge = !inDome(x + 1, y) || !inDome(x - 1, y) || !inDome(x, y + 1) || !inDome(x, y - 1);
      P(x, y, edge ? 'o' : shade(x, y));
    }
  };
  const metal = (x, y) => (y >= 11 || (x >= 12 && y >= 4) ? '3' : x < cx - 3 && y < 7 ? '2' : '1');
  const eyes = front ? [5, 10] : side ? [13] : [];

  if (key === 'frost_crown') {
    // GLACIER CROWN: frosted steel, a glowing visor, and a crown of huge ice shards (swept back in profile)
    dome(metal);
    for (const [x, y] of front || back ? [[3, 4], [4, 5], [4, 6], [12, 3], [11, 4]] : [[3, 4], [4, 5], [4, 6], [6, 10]]) P(x, y, '5'); // frost veins
    if (front) {
      for (let x = 3; x <= 12; x++) for (const y of [7, 8]) P(x, y, eyes.includes(x) ? 'X' : 'k');
      for (let y = 6; y <= 10; y++) { P(7, y, '2'); P(8, y, '1'); }                   // nose guard
      for (const x of [4, 11]) { P(x, 11, '5'); P(x, 12, '6'); }                     // icicles on the cheek guards
    }
    if (side) { for (let x = 9; x <= 14; x++) for (const y of [7, 8]) P(x, y, x === 13 ? 'X' : 'k'); P(12, 11, '5'); P(12, 12, '6'); }
    const C = ['2', '5', '6', '2'];
    const shards = side ? [[1.5, 4, -3, 2], [4, 7, -4, 3], [7, 10, -4, 3.5], [10, 6, -3, 3]] : [[1.5, 4, -2, 2], [13.5, 4, 2, 2], [4, 7, -1.5, 3], [11, 7, 1.5, 3], [7.5, 10, 0, 4]];
    for (const [x, h, l, w] of shards) spike(x, h, l, w, C, 'twinkle');
    if (!back) A(side ? 11 : 7.5, 13, 'snow');
  }

  if (key === 'flame_crown') {
    // MOLTEN CROWN: blackened iron cracked with lava, ram horns, a gold crown whose points burn
    dome(metal);
    const veins = side ? [[4, 3], [5, 4], [4, 5], [4, 6], [8, 10], [9, 11]] : [[3, 3], [4, 4], [4, 5], [3, 6], [12, 4], [11, 5], [12, 6], [6, 10], [7, 11], [10, 10]];
    for (const [x, y] of veins) P(x, y, '7');
    for (let x = 0; x < 16; x++) { if (inDome(x, 2) && get(x, 2) !== 'o') P(x, 2, '6'); if (inDome(x, 3) && get(x, 3) !== 'o') P(x, 3, '5'); } // gold band
    if (front) {
      for (let x = 4; x <= 11; x++) { P(x, 6, '3'); P(x, 7, 'k'); P(x, 8, 'k'); }
      for (const [x, y, c] of [[4, 7, '7'], [5, 7, '8'], [6, 8, '8']]) { P(x, y, c); P(15 - x, y, c); }          // angry burning eyes
      for (let x = 6; x <= 9; x++) for (const y of [10, 11]) P(x, y, (x + y) % 2 ? '3' : 'k');                   // grille
    }
    if (side) { for (let x = 9; x <= 14; x++) { P(x, 7, 'k'); P(x, 8, 'k'); } P(11, 7, '7'); P(12, 7, '8'); P(13, 8, '8'); for (let y = 10; y <= 11; y++) P(13, y, 'k'); }
    // ram horns
    const drawHorn = (pts, flip, inward) => pts.forEach(([x, y], i) => {
      const X = flip ? 15 - x : x, n = pts.length, tip = i >= n - 2;
      P(X + (flip ? -inward : inward), y, tip ? '5' : '0');                     // the thick back of the horn
      P(X, y, tip ? (i === n - 1 ? '8' : '6') : i % 2 ? '4' : '0');             // ridged front
    });
    const hornF = [[1, 7], [0, 6], [-1, 5], [-2, 4], [-2, 3], [-3, 2], [-3, 1], [-2, 0], [-2, -1], [-1, -2]];
    const hornS = [[6, 5], [5, 4], [4, 3], [3, 2], [2, 1], [2, 0], [2, -1], [3, -2], [4, -3]];
    if (side) drawHorn(hornS, false, 1);
    else { drawHorn(hornF, false, 1); drawHorn(hornF, true, 1); }
    // crown points, the middle ones on fire
    const pts = side ? [[3, 2, 0], [6, 3, 1], [9, 3, 1], [12, 2, 0]] : [[3, 2, 0], [5, 3, 1], [7, 4, 2], [8, 4, 2], [10, 3, 1], [12, 2, 0]];
    for (const [x, h, fire] of pts) {
      const t = ty(x) + 2;
      for (let k = 1; k <= h; k++) P(x, t - k - 1, k === h ? '8' : '6');
      if (fire) { const f = fire === 2 ? 4 : 3; for (let k = 1; k <= f; k++) P(x, t - h - 1 - k, k === 1 ? '9' : k === f ? '8' : '7'); A(x, t - h - 2 - f, 'flame'); }
    }
  }

  if (key === 'storm_helm') {
    // TEMPEST CROWN: slate helm with a glowing T visor, golden wings made of lightning, a bolt for a crest
    dome(metal);
    for (let x = 0; x < 16; x++) if (inDome(x, 5) && get(x, 5) !== 'o') P(x, 5, '6');
    for (let x = 0; x < 16; x++) if (inDome(x, 10) && get(x, 10) !== 'o' && x % 2 === 0) P(x, 10, '5');
    if (front) { for (let x = 3; x <= 12; x++) P(x, 7, eyes.includes(x) ? 'X' : 'k'); for (let y = 8; y <= 11; y++) { P(7, y, 'k'); P(8, y, 'k'); } P(7, 9, 'X'); P(8, 9, 'X'); }
    if (side) { for (let x = 9; x <= 14; x++) P(x, 7, x === 13 ? 'X' : 'k'); for (let y = 8; y <= 11; y++) P(12, y, 'k'); }
    // wings: three jagged feathers a side (one wing, swept back, in profile)
    // each wing: a dark-gold fan filled in between four golden feathers, bright at the tips
    const drawWing = (flip, dx = 0, dy = 0) => {
      const m = ([x, y]) => [(flip ? 15 - x : x) + dx, y + dy];
      const root = m([1, 7]), tips = [[-1, -6], [-4, -4], [-6, -1], [-5, 3]].map(m);
      for (let i = 0; i < tips.length - 1; i++) tri(root, tips[i], tips[i + 1], '5');
      tips.forEach((tp, i) => {
        const mid = [(root[0] + tp[0]) / 2 + (flip ? 1 : -1) * (i % 2 ? 0.5 : -0.5), (root[1] + tp[1]) / 2]; // a slight lightning kink
        line([root, mid, tp], '6');
        P(tp[0], tp[1], '8'); A(tp[0], tp[1] - 1, 'spark');
      });
    };
    if (side) drawWing(false, 3, -1); else { drawWing(false); drawWing(true); }
    const bolt = [[7, -1], [8, -1], [8, -2], [7, -3], [7, -4], [8, -4], [8, -5], [9, -6]];
    bolt.forEach(([x, y], i) => P(x + (side ? 1 : 0), y + 1, i === bolt.length - 1 ? 'X' : '6'));
    A(9 + (side ? 1 : 0), -6, 'spark');
  }

  if (key === 'wolf_hood') {
    // WOLFPELT HOOD: a grey wolf's head worn over yours: ears, a snout over your brow, fangs, amber wolf eyes
    dome((x, y) => ((x * 3 + y * 5) % 7 === 0 ? '3' : y >= 11 || x >= 13 ? '3' : x < 5 && y < 6 ? '2' : '1'));
    const ear = (x0, flip) => { // pointed ear: [x offset, height]
      for (const [dx, h] of [[0, 2], [1, 4], [2, 3], [3, 1]]) {
        const x = flip ? 15 - (x0 + dx) : x0 + dx, t = ty(x);
        for (let k = 1; k <= h; k++) P(x, t - k + 1, k === h ? '3' : (dx === 1 || dx === 2) && k <= h - 1 ? '6' : '1');
      }
    };
    if (front) {
      ear(1, false); ear(1, true);
      for (let y = 8; y <= 12; y++) for (let x = 4; x <= 11; x++) if (get(x, y) !== 'o') P(x, y, 'k');
      P(5, 9, 'e'); P(5, 10, 'e'); P(10, 9, 'e'); P(10, 10, 'e');
      for (const [x, y, c] of [[7, 3, '2'], [8, 3, '2'], [6, 4, '2'], [7, 4, '2'], [8, 4, '2'], [9, 4, '2'], [6, 5, '6'], [7, 5, '6'], [8, 5, '6'], [9, 5, '6'], [6, 6, '6'], [7, 6, '5'], [8, 6, '5'], [9, 6, '6'], [7, 7, '6'], [8, 7, '6']]) P(x, y, c); // snout + nose
      for (const x of [5, 10]) { P(x, 4, '7'); A(x, 4, 'glint'); }                                       // wolf eyes
      for (const x of [6, 9]) P(x, 8, '4');                                                                 // fangs over your face
      P(4, 7, '4'); P(11, 7, '4');
    }
    if (side) {
      ear(5, false);
      for (let y = 8; y <= 12; y++) for (let x = 9; x <= 14; x++) if (get(x, y) !== 'o' && get(x, y) !== '.') P(x, y, 'k');
      P(13, 9, 'e'); P(13, 10, 'e');
      for (let x = 10; x <= 15; x++) P(x, 4, '2');
      for (let x = 10; x <= 16; x++) P(x, 5, '1');
      for (let x = 10; x <= 17; x++) P(x, 6, '6');
      for (let x = 11; x <= 16; x++) P(x, 7, '6');
      P(17, 5, '5'); P(17, 6, '5');                                                                          // nose
      for (const x of [12, 14, 16]) P(x, 8, '4');                                                            // fangs
      P(10, 3, '7'); A(10, 3, 'glint');
    }
    if (back) { ear(1, false); ear(1, true); for (let y = 2; y <= 11; y++) P(7.5, y, '3'); }
  }

  if (key === 'stag_helm') {
    // STAG KNIGHT: green steel with a narrow visor, a collar of leaves, and a wide pair of antlers
    dome(metal);
    if (front) { for (let x = 3; x <= 12; x++) P(x, 7, eyes.includes(x) ? 'X' : 'k'); for (let y = 8; y <= 12; y++) P(7.5, y, '3'); for (const x of [5, 10]) for (const y of [10, 12]) P(x, y, 'k'); }
    if (side) { for (let x = 9; x <= 15; x++) P(x, 7, x === 13 ? 'X' : 'k'); for (const x of [11, 13]) for (const y of [10, 12]) P(x, y, 'k'); }
    for (let x = 1; x <= 14; x += 2) if (get(x, 13) !== '.' || inDome(x, 12)) P(x, 12, '6');
    const antler = (bx, d, big) => { line([[bx, 2], [bx + d * 2, -1], [bx + d * 5, -3], [bx + d * 6, -7]], '4', '5'); line([[bx + d * 2, -1], [bx + d * 1, -5]], '4'); line([[bx + d * 5, -3], [bx + d * 3, -7]], '4'); if (big) line([[bx + d * 5, -3], [bx + d * 8, -4]], '4'); A(bx + d * 6, -8, 'twinkle'); };
    if (side) { antler(6, -1, true); antler(9, -0.6, false); } else { antler(3, -1, true); antler(12, 1, true); }
  }

  if (key === 'grove_crown') {
    // CROWN OF THE WOOD: a helm of bark, glowing from inside, with a little tree growing out of it
    dome((x, y) => ((x * 3 + (y >> 1)) % 5 === 0 ? '3' : y >= 11 || x >= 13 ? '3' : (x * 3 + (y >> 1)) % 5 === 1 ? '2' : '1'));
    if (front) { for (const x of [5, 10]) { P(x - 1, 7, 'k'); P(x, 7, 'X'); P(x + 1, 7, 'k'); P(x, 8, '7'); P(x - 1, 8, 'k'); P(x + 1, 8, 'k'); } line([[7.5, 3], [7, 5], [8, 6]], '7'); line([[6, 11], [9, 11]], 'k'); }
    if (side) { P(12, 7, 'k'); P(13, 7, 'X'); P(14, 7, 'k'); P(13, 8, '7'); line([[8, 3], [9, 5]], '7'); }
    for (const [x, h, l] of side ? [[3, 7, -5], [7, 9, -4], [11, 6, -1]] : [[2, 6, -4], [5, 9, -2], [10, 9, 2], [13, 6, 4]]) { spike(x, h, l, 2.4, ['2', '1', '3'], 'glint'); const tx = x + l, y = ty(x) + 1 - h; for (const [a, b, c] of [[-2, 1, '6'], [-1, 0, '4'], [0, -1, '5'], [1, 0, '4'], [2, 1, '6'], [0, 1, '4'], [-1, 2, '6'], [1, 2, '4']]) P(tx + a, y + b, c); P(tx, y, '7'); }
    for (let x = 1; x <= 14; x++) if (x % 2) P(x, ty(x) + 1, '4'); else P(x, ty(x) + 2, '6');
  }

  if (key === 'plague_mask') {
    // PLAGUE DOCTOR: wide-brimmed hat, a bone-white beaked mask, round goggles glowing green
    dome((x, y) => (y >= 11 || x >= 13 ? '3' : x < 5 && y < 6 ? '2' : '1'));
    const hat = () => {
      for (let x = -4; x <= 19; x++) { const droop = x < -1 || x > 16 ? 1 : 0; P(x, 3 + droop, '3'); if (x > -4 && x < 19) P(x, 2 + droop, x < 4 ? '2' : '1'); }
      for (let y = -3; y <= 1; y++) for (let x = (y < -2 ? 4 : 3); x <= (y < -2 ? 11 : 12); x++) P(x, y, y >= 0 ? '7' : x <= 4 ? '2' : x >= 11 ? '3' : '1');
      for (let x = 5; x <= 10; x++) P(x, -4, '2');
    };
    if (front) {
      for (let y = 5; y <= 12; y++) for (let x = 4; x <= 11; x++) if (get(x, y) !== 'o') P(x, y, x >= 9 ? '5' : '4');
      for (const gx of [5, 9]) { for (let y = 6; y <= 9; y++) for (let x = gx - 1; x <= gx + 2; x++) P(x, y, '8'); P(gx, 7, 'X'); P(gx + 1, 7, '6'); P(gx, 8, '6'); P(gx + 1, 8, '6'); A(gx, 7, 'glint'); }
      for (const [y, x0, x1] of [[9, 6, 9], [10, 6, 9], [11, 7, 8], [12, 7, 8]]) for (let x = x0; x <= x1; x++) P(x, y, x === x1 && y < 11 ? '5' : '4');
      A(7.5, 12, 'puff');
    }
    if (side) {
      for (let y = 5; y <= 11; y++) for (let x = 9; x <= 14; x++) if (get(x, y) !== 'o' && get(x, y) !== '.') P(x, y, '4');
      for (let y = 5; y <= 8; y++) for (let x = 11; x <= 14; x++) P(x, y, '8');
      P(12, 6, 'X'); P(13, 6, '6'); P(12, 7, '6'); P(13, 7, '6'); A(12, 6, 'glint');
      for (let x = 13; x <= 19; x++) P(x, 8, '4');
      for (let x = 13; x <= 18; x++) P(x, 9, x > 15 ? '5' : '4');
      for (let x = 14; x <= 17; x++) P(x, 10, '5');
      P(19, 9, '5');
      for (let y = 8; y <= 10; y++) P(11, y, '7');
      A(19, 9, 'puff');
      over = { x: 13 + pad, y: 7 + top, w: W - 13 - pad, h: 5 }; // the beak (with its outline)
    }
    hat();
  }

  if (key === 'void_crown') {
    // VOID SOVEREIGN: an obsidian helm under a broken halo, black spires tipped with violet light, tall glowing eyes
    if (side) { for (let y = -9; y <= 8; y++) for (let x = -3; x <= 4; x++) { const d = ((x - 0.5) / 2.6) ** 2 + ((y + 1) / 7.5) ** 2; if (d > 0.62 && d < 1.12 && !(y > -2 && y < 1)) P(x, y, y < -1 ? '7' : '4'); } A(0.5, -8, 'orbit'); }
    else {
      for (let y = -8; y <= 14; y++) for (let x = -4; x <= 19; x++) {
        const d = Math.hypot(x - 7.5, (y - 4) * 1.05), ang = Math.atan2(y - 4, x - 7.5);
        if (d > 10.4 && d < 11.8 && y < 11 && Math.abs(Math.sin(ang * 3 + 0.4)) > 0.12) P(x, y, y < 0 ? '7' : '4'); // broken in three places
      }
      A(7.5, 4, 'orbit');
    }
    dome(metal);
    if (front || back) for (let y = 1; y <= 5; y++) { P(7, y, '2'); }
    if (front) {
      for (let y = 6; y <= 10; y++) for (let x = 3; x <= 12; x++) P(x, y, 'k');
      for (const x of [5, 10]) for (let y = 6; y <= 9; y++) P(x, y, y === 7 || y === 8 ? '9' : 'X');
      P(7, 4, 'X'); P(8, 4, 'X'); P(7, 3, '7'); A(7.5, 3.5, 'glint');
    }
    if (side) { for (let y = 6; y <= 10; y++) for (let x = 9; x <= 14; x++) P(x, y, 'k'); for (let y = 6; y <= 9; y++) P(13, y, y === 7 || y === 8 ? '9' : 'X'); }
    const C = ['2', '3', '3', '7'];
    const sp = side ? [[11, 4, -2, 2], [8, 9, -3, 2.5], [5, 6, -3, 2]] : [[3, 6, -1, 2], [12, 6, 1, 2], [5, 3, 0, 1.5], [10, 3, 0, 1.5], [7.5, 9, 0, 3]];
    for (const [x, h, l, w] of sp) spike(x, h, l, w, C, h >= 6 ? 'twinkle' : null);
  }

  if (key === 'bone_skull') {
    // BONE WARDEN: a great horned beast skull worn as a helm: cracked bone, ghost-fire in the eye sockets, a row of teeth, curling horns
    dome((x, y) => (y >= 11 || x >= 13 || (y >= 9 && (x <= 3 || x >= 11)) ? '3' : x < 6 && y < 4 ? '2' : '1'));
    const horn = pts => { line(pts, '4', '5'); const [tx, tyy] = pts[pts.length - 1]; P(tx, tyy, '1'); };
    if (side) { horn([[6, 2], [4, 0], [2, -1], [0, -1], [-2, 0], [-3, 2], [-3, 4], [-2, 5]]); P(5, 1, '4'); P(6, 1, '4'); P(5, 0, '5'); }
    else { horn([[3, 3], [1, 1], [-1, 0], [-3, 1], [-4, 3], [-3, 5]]); horn([[12, 3], [14, 1], [16, 0], [18, 1], [19, 3], [18, 5]]); for (const x of [2, 13]) { P(x, 2, '4'); P(x, 3, '5'); } } // (thick at the root)
    for (const [x, y] of side ? [[7, 2], [7, 3], [6, 4], [6, 5]] : back ? [[7, 2], [8, 3], [8, 4], [7, 5], [7, 6]] : [[10, 1], [10, 2], [11, 3]]) P(x, y, '3'); // cracks
    if (front) {
      for (const sx of [4, 9]) for (let y = 5; y <= 7; y++) for (let x = sx; x <= sx + 2; x++) P(x, y, (y === 5 && (x === sx || x === sx + 2)) ? '3' : 'k'); // eye sockets
      for (const ex of [5, 10]) { P(ex, 7, '6'); P(ex, 6, '6'); A(ex, 5, 'flame'); }   // ghost-fire eyes
      P(7, 8, 'k'); P(8, 8, 'k');                                                         // nose holes
      for (const x of [4, 5, 6, 9, 10, 11]) P(x, 4, '2');                                 // brow ridges
      for (const x of [3, 12]) { P(x, 8, '3'); P(x, 9, '3'); }                           // hollow cheeks
      for (let x = 5; x <= 10; x++) P(x, 9, x === 7 || x === 8 ? '1' : '3');             // jaw line
      for (let x = 4; x <= 11; x++) { P(x, 10, x % 2 ? '2' : '3'); P(x, 11, 'k'); }       // teeth
      P(3, 10, '3'); P(12, 10, '3');
    }
    if (side) {
      for (let y = 5; y <= 7; y++) for (let x = 11; x <= 13; x++) P(x, y, 'k');
      P(12, 6, '6'); P(12, 7, '6'); A(12, 5, 'flame');
      P(14, 8, 'k');
      for (const x of [11, 12, 13]) P(x, 4, '2'); P(10, 8, '3'); P(10, 9, '3');
      for (let x = 10; x <= 14; x++) { P(x, 10, x % 2 ? '2' : '3'); P(x, 11, 'k'); }
      for (let x = 14; x <= 16; x++) P(x, 9, x === 16 ? '3' : '1');                         // the snout juts out
    }
  }

  if (key === 'ronin_kabuto') {
    // RONIN: a red lacquered kabuto with a gold crescent crest, a flared neck guard of laced plates, and a grim iron face mask
    dome((x, y) => (y >= 11 || x >= 13 ? '3' : x < 5 && y < 5 ? '2' : y === 3 || y === 6 ? '3' : '1')); // (ridged bowl)
    for (let y = 8; y <= 12; y++) {                                                       // the neck guard flares out in layers
      const fl = y - 7, x0 = (front || back) ? 1 - fl : side ? 2 - fl : 0, x1 = (front || back) ? 14 + fl : 6;
      for (let x = x0; x <= x1; x++) if (get(x, y) === '.' || get(x, y) === 'o' || back || (side && x <= 6)) P(x, y, y % 2 ? '3' : y === 10 && x % 3 === 0 ? '6' : '1');
    }
    if (front) {
      for (let y = 6; y <= 11; y++) for (let x = 3; x <= 12; x++) P(x, y, 'k');              // face opening
      P(5, 7, 'e'); P(10, 7, 'e');
      for (let y = 9; y <= 11; y++) for (let x = 4; x <= 11; x++) P(x, y, y === 10 && x >= 6 && x <= 9 ? 'k' : '8'); // iron mask
      P(6, 11, '9'); P(9, 11, '9');                                                         // mask's teeth
      for (let x = 2; x <= 13; x++) P(x, 5, '6');                                           // gold brim
      // the crescent crest: two gold horns curving up from the brow
      for (const [x, y] of [[7, 4], [8, 4], [6, 3], [9, 3], [5, 2], [10, 2], [4, 1], [11, 1], [3, -1], [12, -1], [3, 0], [12, 0], [2, -2], [13, -2], [2, -3], [13, -3]]) P(x, y, y < -1 ? '9' : '6');
      A(2, -4, 'twinkle'); A(13, -4, 'twinkle');
    }
    if (side) {
      for (let y = 6; y <= 11; y++) for (let x = 10; x <= 14; x++) if (get(x, y) !== '.') P(x, y, 'k');
      P(13, 7, 'e');
      for (let y = 9; y <= 11; y++) for (let x = 11; x <= 15; x++) P(x, y, y === 10 && x >= 13 ? 'k' : '8');
      for (let x = 8; x <= 15; x++) P(x, 5, '6');
      for (const [x, y] of [[13, 4], [14, 3], [15, 2], [15, 1], [16, 0], [16, -1], [16, -2]]) P(x, y, y < -1 ? '9' : '6'); // the crest, edge-on
      A(16, -3, 'twinkle');
    }
    if (back) for (let y = 1; y <= 7; y++) P(7.5, y, '3');
  }

  if (key === 'diver_helm') {
    // DEEP DIVER: a brass diving helmet: a riveted porthole glowing sea-green with your eyes behind it, an air valve
    // on top with bubbles rising out, an air hose down the back, a heavy bolted collar
    dome(metal);
    for (let y = -3; y <= 0; y++) for (const x of [7, 8]) P(x, y, y === -3 ? '2' : x === 7 ? '1' : '3'); // the valve
    P(6, -3, '3'); P(9, -3, '3'); A(7.5, -4, 'bubble');
    for (let x = 1; x <= 14; x++) P(x, 12, x % 3 === 1 ? '9' : '4');                                   // bolted collar
    const port = (pcx, pcy, r) => {
      for (let y = -2; y <= 15; y++) for (let x = -2; x <= 17; x++) {
        const d = Math.hypot(x - pcx, (y - pcy) * 1.05);
        if (d < r - 1.1) P(x, y, '7'); else if (d < r) P(x, y, '6');
      }
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; P(pcx + Math.cos(a) * (r - 0.5), pcy + Math.sin(a) * (r - 0.5), '9'); } // rivets
    };
    if (front) { port(7.5, 7, 4.6); for (const x of [6, 9]) { P(x, 7, 'X'); P(x, 8, 'X'); } A(5.5, 5, 'glint'); }
    if (side) {
      port(11.5, 7, 3.4); P(12, 7, 'X'); P(12, 8, 'X'); A(10.5, 5.5, 'glint');
      line([[1, 9], [-1, 10], [-2, 12], [-2, 14]], '8');                                                   // air hose
    }
    if (back) { for (const [x, y] of [[4, 4], [11, 4], [4, 9], [11, 9]]) P(x, y, '9'); line([[7.5, 9], [7.5, 13]], '8'); }
  }

  // outline anything that sticks out of the dome (crowns, horns, wings, beaks...)
  const solid = (y, x) => y >= 0 && x >= 0 && y < H && x < W && g[y][x] !== '.' && g[y][x] !== 'o';
  const add = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y][x] === '.' && (solid(y - 1, x) || solid(y + 1, x) || solid(y, x - 1) || solid(y, x + 1))) add.push([y, x]);
  for (const [y, x] of add) g[y][x] = 'o';
  return { rows: g.map(r => r.join('')), anchors, over };
}

// The animated bits, drawn right after the helmet (inside the knight's flipped/squashed transform).
export function helmFx(ctx, key, anchors, hx, hy) {
  const [c0, c1, c2] = FX_COL[key] || ['#fff', '#fff', '#fff'], t = G.t;
  anchors.forEach((a, i) => {
    const x = hx + a.x, y = hy + a.y, ph = i * 1.7;
    switch (a.kind) {
      case 'flame': { // a flickering tongue of fire, and an ember drifting up
        const h = 2 + (Math.sin(t * 23 + ph) > 0 ? 1 : 0) + (Math.sin(t * 37 + ph * 2) > 0.5 ? 1 : 0), lean = Math.sin(t * 9 + ph) > 0.4 ? 1 : 0;
        ctx.fillStyle = c0; ctx.fillRect(x, y, 1, 1);
        ctx.fillStyle = c1; ctx.fillRect(x, y - 1, 1, 1); if (h > 2) ctx.fillRect(x + lean, y - 2, 1, 1);
        ctx.fillStyle = c2; ctx.fillRect(x + lean, y - h, 1, 1);
        const k = (t * 1.6 + ph * 0.3) % 1;
        ctx.globalAlpha = 1 - k; ctx.fillStyle = k < 0.5 ? c2 : c1; ctx.fillRect(x + Math.round(Math.sin(t * 5 + ph) * 1.5), Math.round(y - 3 - k * 9), 1, 1); ctx.globalAlpha = 1;
        break;
      }
      case 'twinkle': { // a star that blinks on now and then
        const k = (t * 0.9 + ph * 0.37) % 1;
        if (k < 0.18) { const s = k < 0.06 || k > 0.12 ? 1 : 2; ctx.fillStyle = c1; ctx.fillRect(x - s, y, s * 2 + 1, 1); ctx.fillRect(x, y - s, 1, s * 2 + 1); ctx.fillStyle = c0; ctx.fillRect(x, y, 1, 1); }
        break;
      }
      case 'snow': // frost flakes drifting down past the helm
        for (let j = 0; j < 2; j++) { const k = (t * 0.5 + j * 0.5 + ph) % 1; ctx.globalAlpha = 1 - k; ctx.fillStyle = j ? c1 : c0; ctx.fillRect(Math.round(x + Math.sin(t * 2 + j * 3) * 3 + (j ? 4 : -4)), Math.round(y - 14 + k * 16), 1, 1); }
        ctx.globalAlpha = 1;
        break;
      case 'spark': { // a crackle of lightning off the tip
        const k = (t * 2.3 + ph * 0.41) % 1;
        if (k < 0.12) { ctx.fillStyle = c2; const d = Math.sin(ph * 7) > 0 ? 1 : -1; ctx.fillRect(x, y, 1, 1); ctx.fillRect(x + d, y - 1, 1, 1); ctx.fillRect(x, y - 2, 1, 1); ctx.fillStyle = c1; ctx.fillRect(x + d * 2, y - 2, 1, 1); }
        else if (k < 0.4) { ctx.fillStyle = c0; ctx.fillRect(x, y, 1, 1); }
        break;
      }
      case 'puff': // herb smoke curling from the beak
        for (let j = 0; j < 3; j++) { const k = (t * 0.7 + j / 3) % 1; ctx.globalAlpha = 0.7 * (1 - k); ctx.fillStyle = j % 2 ? c1 : c2; const s = k > 0.5 ? 2 : 1; ctx.fillRect(Math.round(x + k * 4), Math.round(y - k * 10 + Math.sin(t * 3 + j) ), s, s); }
        ctx.globalAlpha = 1;
        break;
      case 'bubble': // air bubbles rising out of a diving helmet's valve
        for (let j = 0; j < 3; j++) {
          const k = (t * 0.55 + j / 3) % 1, bx = Math.round(x + Math.sin(k * 7 + j * 2) * 1.5), by = Math.round(y - k * 12);
          ctx.globalAlpha = 1 - k * 0.8;
          if (k > 0.35) { ctx.fillStyle = c2; ctx.fillRect(bx - 1, by, 1, 1); ctx.fillRect(bx + 1, by, 1, 1); ctx.fillRect(bx, by - 1, 1, 1); ctx.fillRect(bx, by + 1, 1, 1); ctx.fillStyle = c1; ctx.fillRect(bx - 1, by - 1, 1, 1); }
          else { ctx.fillStyle = c0; ctx.fillRect(bx, by, 1, 1); }
        }
        ctx.globalAlpha = 1;
        break;
      case 'glint': { // eyes / glass catching the light
        const k = (t * 0.6 + ph * 0.23) % 1;
        if (k < 0.08) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, 1, 1); }
        break;
      }
      case 'orbit': { // a mote of light circling the halo
        const side = a.x < 8, rx = side ? 2.2 : 11, ry = side ? 7 : 10.6;
        for (let j = 0; j < 2; j++) {
          const ang = t * 2.2 + j * Math.PI, mx = Math.round(x + Math.cos(ang) * rx), my = Math.round(y + Math.sin(ang) * ry + (side ? 7 : 0));
          ctx.fillStyle = c2; ctx.fillRect(mx, my, 1, 1); ctx.globalAlpha = 0.6; ctx.fillStyle = c0; ctx.fillRect(mx - 1, my, 1, 1); ctx.fillRect(mx + 1, my, 1, 1); ctx.globalAlpha = 1;
        }
        break;
      }
    }
  });
}
