// Sprites for the Gloamwood: its monsters, its three bosses and its props. The small ones are text grids like in
// hollows_sprites.js (no outlines: outlineGrid adds them; facing right). Bushes and bosses are painted with the same
// leaves and bark as the forest itself (gloam_look.js), then outlined.
import { later, S, OUT, makeSprite, silhouette, outlineGrid } from './sprites.js';
import { LEAF, BARK, GLOW, canvas, clump, trunk } from './gloam_look.js';

const mirror = half => half.map(r => r + [...r].reverse().join(''));

// ---- Bramling: a little ball of thorns with too many opinions. Comes in packs.
const BRAMLING = ['..t...t....', '..tB.Bt.t..', '.tBBBBBBt..', 'tBBbBBeBeB.', '.BBbBBBBBBt', 'tBbBBBkkB..', '.tBBbBBBt..', '..bt.tb....', '..b...b....'];
// ---- Gloomcap: a stout toadstool that jumps
const GLOOMCAP = ['....CCCCCC....', '..CCCWCCCCCC..', '.CCWCCCCCWCCC.', 'CCCCCCWCCCCCCC', 'cCCCCCCCCCCWCc', '.cccccccccccc.', '...ggggggggg..', '....SSSSSSS...', '...SSSeSSeSS..', '...SSSSSSSSS..', '..SsSSSkkSSsS.', '..S.SSSSSSS.S.', '....SsSSSsS...', '....ss..ss....'];
// ---- Boughshot: an archer in a cloak of leaves
const BOUGHSHOT = ['.....LL.......', '....LGGL......', '...LGGGGL..b..', '...GGkkkG..wb.', '...GkekeG..w.b', '...gGkkkg..w.b', '..LGGGGGGSSw.b', '..GGLGGGGSSw.b', '.gGGGLGGg..w.b', '.g.GGGGGg..wb.', '...GgGGG...b..', '...gg.gg......', '...BB.BB......', '...BB.BBB.....'];
// ---- Night Owl: two wing frames
const OWL_UP = mirror(['w.........', 'ww......hf', 'wWw....hFF', 'wWWw..hFYY', '.wWWwwhFYk', '..wWWWhFFF', '...wwWhFFb', '.....whffF', '......hfFf', '.......hFF', '.......t.t']);
const OWL_DOWN = mirror(['........hf', '.......hFF', '......hFYY', '..wwwwhFYk', '.wWWWWhFFF', 'wWWwwWhFFb', 'wWw..whffF', 'ww....hfFf', 'w......hFF', '........t.']);
// ---- Sower: a round gourd with a sack of seeds
const SOWER = ['.....G..G.....', '......GG.G....', '.....gGg......', '...UUUUUUU....', '..UUUUUUUUU...', '.UuUUUeUUeU...', '.UuUUUUUUUU.s.', '.UuUUUkkkUUsSs', '.UuuUUUUUUAsSS', '..uuUUUUUUA.sS', '...uuuuuuu....', '....b...b.....', '...bb..bb.....'];
const SEEDLING = ['..G..G..', '..GG.G..', '...GG...', '..UUUU..', '.UUuUUU.', '.UUUUeU.', '..uuuu..'];
const SAPLING = ['...PPPPP...', '..PPpPPPP..', '.PPkWkWkPP.', '.PkkkkkkkP.', '.pPWkWkWPp.', '..pPPPPPp..', '....GG.....', '.GG.GG.GG..', '..GGGGGG...', '....gG.....', '...gGGg....'];
// ---- Stag Knight: antlers, old armor, a long lance
const STAGKNIGHT = ['..A...A.A...A....', '..AA.AA.AA.AA....', '...AAA...AAA..l..', '.....AHHHA....l..', '....HHHHHHh...L..', '....HHeHHHHH..L..', '....hHHHHHkk..L..', '.....hhHHh....L..', '...MMMMMMMM...L..', '..MMmMMMMmMM..L..', '..MmMCCCCMmM..L..', '..MmMCccCMmSSSL..', '..SS.CCCC..SS.L..', '.....MMMM.....L..', '....mMMMMm....L..', '....MM..MM....L..', '....mm..mm....L..', '...ddd..ddd......'];
// ---- Moss Hulk: a hill that stood up
const MOSSHULK = ['......GGGGG.......', '....GGGLGGGGG.....', '...GGLGGGGGLGG....', '..GGGGRRRRRRGGG...', '..GGRRRRRRRRRGG...', '.GGRRReRRReRRRGG..', '.GRRRRRRRRRRRRRG..', 'GGRrRRRkkkRRRrRRG.', 'GRRrRRRRRRRRRrRRR.', 'RRr.rRRRGRRRr.rRR.', 'RRr.rRRGGGRRr.rRR.', 'RRR..rRRGRRr..RRR.', 'rRr..RRr.RRR..rRr.', '.r...RRr.rRR...r..', '....GRRr.rRRG.....'];
// ---- Dryad: flowers in her hair, a blossom staff
const DRYAD = ['...LLLLL.....', '..LLFLLLL....', '.LLLLLFLLL...', '.LLSSSSSLL...', '.LLSeSSeLL...', '.lLSSSSSLl...', '..lLSkSLl.f..', '..l.SSS.l.FfF', '...BBSBB..fw.', '..SBBBBBS.w..', '..S.BBB.SSw..', '..S.BbB...w..', '...BBBBB..w..', '...BbBbB..w..', '..BBbBbBB....', '..bBbBbBb....', '.bb.b.b.bb...'];
// ---- props
const STUMP = ['...RRRRRRR...', '..RyyYyyYyR..', '..RyYyyyyYR..', '..BRRRRRRRb..', '..BBbBBBbBb..', '..BbBBbBBBb..', '..BBBBbBBbb..', '..BbBBBBbBb..', '.BBbBBbBBBbb.', 'BB.Bb.bB.bBbb'];
const PUFF = ['....YYYY....', '..YYWYYYYY..', '.YYWYYYYyYY.', '.YYYYYYYYYy.', 'YYyYYYYyYYyy', 'YYYYYYYYYYyy', '.YYyYYYYYyy.', '..yyyyyyyy..', '....SSSs....', '...SSSSss...'];
const BELL = ['....GG.....', '...G..GG...', '..G.....G..', '.PPP...PPP.', 'PPLPP.PPLPP', 'PPPPP.PPPPP', 'p.L.p.p.L.p', '....G......', '....G.GG...', '.GG.GG.....', '..GGG......', '....G......'];

const px = (x, X, Y, c, w = 1, h = 1) => { x.fillStyle = c; x.fillRect(Math.round(X), Math.round(Y), w, h); };
// a smooth shaded lump
function lump(x, cx, cy, rx, ry, P) { for (let Y = Math.floor(cy - ry); Y <= cy + ry; Y++) for (let X = Math.floor(cx - rx); X <= cx + rx; X++) { const u = (X - cx) / rx, v = (Y - cy) / ry; if (u * u + v * v <= 1) px(x, X, Y, P[Math.max(0, Math.min(P.length - 1, Math.round(P.length * 0.55 - u * 0.9 - v * 1.6 + ((X + Y) % 2) * 0.35)))]); } }
// a tapering limb along points
function limb(x, pts, w0, w1, P) { let n = 0, L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay); for (let d = 0; d <= l; d += 0.5) { const k = (n + d) / L, w = Math.max(1, Math.round(w0 + (w1 - w0) * k)), X = ax + (bx - ax) * d / l, Y = ay + (by - ay) * d / l; px(x, X - w / 2, Y - w / 2, P[1], w, w); if (w > 1) px(x, X - w / 2, Y - w / 2, P[2], Math.ceil(w / 2), 1); if (w > 2) px(x, X + w / 2 - 1, Y, P[0], 1, 1); } n += l; } }
function outlined(c) { // a dark line around everything painted
  const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data, on = (X, Y) => X >= 0 && Y >= 0 && X < w && Y < h && d[(Y * w + X) * 4 + 3] > 0;
  return canvas(w, h, x => { for (let Y = 0; Y < h; Y++) for (let X = 0; X < w; X++) if (!on(X, Y) && (on(X + 1, Y) || on(X - 1, Y) || on(X, Y + 1) || on(X, Y - 1))) px(x, X, Y, OUT); x.drawImage(c, 0, 0); });
}
const put = (name, make) => { later(S, name, make); later(S, name + 'W', () => silhouette(S[name], '#ffffff')); later(S, name + 'T', () => silhouette(S[name], '#ffb347')); };
const add = (name, rows, pal) => put(name, () => makeSprite(outlineGrid(rows), pal));
const paint = (name, w, h, fn) => put(name, () => outlined(canvas(w, h, fn)));

// a berry bush: a breakable prop... or a Bushling, waiting
function bush(x, awake) {
  if (awake) for (const X of [6, 11, 17]) { px(x, X, 19, BARK[3], 2, 4); px(x, X, 19, BARK[5], 1, 4); }
  const b = awake ? 11 : 13; clump(x, 8, b + 1, 6.5, 6, LEAF[0], 0.3, false); clump(x, 17, b + 1, 6.5, 6, LEAF[0], 0.7, false); clump(x, 12.5, b - 3, 7.5, 6.5, LEAF[0], 0.5, false);
  for (const [X, Y] of [[6, 1], [10, -5], [15, 3], [19, 0], [13, -1]]) if (!awake || Y < 0) { px(x, X, b + Y, GLOW.rose.D, 2, 2); px(x, X, b + Y, GLOW.rose.M); }
  if (awake) { px(x, 7, b + 1, '#0b0f0c', 13, 6); for (let i = 0; i < 6; i++) { px(x, 8 + i * 2, b + 1, '#f4ecd0', 1, 2); px(x, 9 + i * 2, b + 5, '#f4ecd0', 1, 2); } px(x, 11, b + 3, GLOW.rose.M, 5, 2); for (const X of [9, 15]) { px(x, X, b - 4, '#0b0f0c', 4, 4); px(x, X + 1, b - 3, '#ffe27a', 2, 2); } }
}
function stag(x, rage) {
  const F = ['#231c18', '#3a2e26', '#54443a', '#6e5b4c', '#8a7460'], A = ['#5a4a30', '#a08a5a', '#e0cc98'], eye = rage ? '#ff3a3a' : '#8ffff0', leaf = LEAF[rage ? 2 : 0];
  for (const [X, l] of [[18, 0], [44, 0], [13, 1], [39, 1]]) { limb(x, [[X, 44], [X + (l ? -1 : 2), 54], [X + (l ? 1 : 3), 64]], 5, 3, l ? F.slice(1) : F); px(x, X - 1 + (l ? 0 : 2), 64, '#14100e', 5, 3); }
  lump(x, 27, 41, 20, 10.5, F); lump(x, 42, 38, 9, 10, F); limb(x, [[43, 36], [48, 28], [51, 22]], 13, 8, F.slice(1)); lump(x, 54, 21, 7, 5, F); lump(x, 60, 23, 4.5, 3.2, F); px(x, 62, 22, '#14100e', 2, 2); limb(x, [[49, 19], [45, 16]], 3, 1, F.slice(1)); limb(x, [[8, 38], [4, 43]], 4, 2, F.slice(1));
  for (const [s, o] of [[0, 0], [1, 4]]) { const P = s ? A : A.map(() => '#7a683f'), X = 52 + o; limb(x, [[X, 17], [X - 5, 9], [X - 14, 4], [X - 17, 0]], 3, 1, P); limb(x, [[X - 5, 9], [X - 3, 1]], 2, 1, P); limb(x, [[X - 10, 6], [X - 9, 0]], 2, 1, P); limb(x, [[X, 16], [X + 7, 9], [X + 9, 2]], 2, 1, P); }
  for (const [X, Y, P] of [[38, 4, GLOW.moon], [49, 1, GLOW.violet], [61, 5, GLOW.moon]]) { px(x, X, Y, P.M, 3, 3); px(x, X + 1, Y + 1, P.L); }
  clump(x, 20, 32, 9, 4, leaf, 0.2, false); clump(x, 33, 30, 8, 4.5, leaf, 0.6, false); clump(x, 45, 33, 5, 5, leaf, 0.9, false); px(x, 55, 19, '#0b0f0c', 4, 3); px(x, 56, 19, eye, 2, 2); for (const [X, Y] of [[15, 30], [27, 27], [38, 28]]) { px(x, X, Y, GLOW.gold.M, 2, 2); px(x, X, Y, GLOW.gold.L); }
}
function witch(x, rage) {
  const G2 = ['#243a30', '#3a5a46', '#56805e', '#7aa87a', '#a8d09c'], eye = rage ? '#ff3a3a' : '#ffe27a', leaf = LEAF[rage ? 2 : 1];
  trunk(x, 26, 64, 21, 26, 0.35); limb(x, [[26, 40], [26, 28]], 15, 11, BARK.slice(2)); // she's part of the tree from the waist down
  for (const s of [-1, 1]) { const a = X => 26 + s * X; limb(x, [[a(5), 30], [a(14), 33], [a(18), 24], [a(20), 17]], 5, 3, BARK.slice(2)); for (const [dx, dy] of [[-3, -6], [0, -8], [3, -5]]) limb(x, [[a(20), 17], [a(20 + dx * 1.2), 17 + dy]], 2, 1, BARK.slice(3)); limb(x, [[a(7), 15], [a(11), 26], [a(9), 38]], 5, 2, leaf.slice(1)); }
  lump(x, 26, 18, 7.5, 8.5, G2); clump(x, 26, 10, 10.5, 6, leaf, 0.4, false);
  for (const s of [-1, 1]) { limb(x, [[26 + s * 5, 7], [26 + s * 9, 1]], 2, 1, BARK.slice(3)); limb(x, [[26 + s * 1, 5], [26 + s * 3, 0]], 2, 1, BARK.slice(3)); }
  for (const X of [22, 28]) { px(x, X, 17, '#0b0f0c', 3, 3); px(x, X + 1, 18, eye, 2, 1); } px(x, 23, 23, '#0b0f0c', 7, 1); px(x, 24, 24, '#0b0f0c', 5, 1); px(x, 26, 20, G2[1], 1, 2);
  for (const [X, Y, P] of [[18, 9, GLOW.rose], [32, 7, GLOW.violet], [25, 6, GLOW.rose], [15, 48, GLOW.rose], [35, 52, GLOW.violet]]) { px(x, X, Y, P.M, 3, 3); px(x, X + 1, Y + 1, P.L); } px(x, 24, 34, GLOW.rose.D, 5, 5); px(x, 25, 35, rage ? '#ff6a4a' : GLOW.rose.M, 3, 3); px(x, 26, 36, '#ffffff');
}
function heart(x, rage) {
  const leaf = LEAF[rage ? 2 : 0], back = LEAF[rage ? 2 : 1], H = rage ? { L: '#fff0c0', M: '#ff8a3a', D: '#a3301d' } : { L: '#fff6cc', M: '#ffd23f', D: '#a8741c' };
  for (const [X, Y, r] of [[18, 30, 15], [72, 29, 16], [45, 20, 20]]) clump(x, X, Y, r, r * 0.8, back, X / 90, false);
  for (const s of [-1, 1]) { const a = X => 45 + s * X; limb(x, [[a(10), 58], [a(24), 50], [a(31), 58], [a(35), 70]], 10, 5, BARK.slice(2)); for (const [dx, dy] of [[-5, 10], [0, 12], [5, 9]]) limb(x, [[a(35), 70], [a(35 + dx), 70 + dy]], 4, 1, BARK.slice(2)); limb(x, [[a(8), 44], [a(18), 34], [a(26), 28]], 8, 3, BARK.slice(2)); }
  trunk(x, 45, 96, 34, 58, 0.62);
  for (const s of [-1, 1]) { const X = 45 + s * 8; for (let j = 0; j < 7; j++) px(x, X - 4 + (s < 0 ? j * 0.3 : -j * 0.3), 49 + j, '#0a0c0a', 8, 1); px(x, X - 2, 51, H.D, 5, 4); px(x, X - 1, 52, rage ? '#ff3a2a' : H.M, 3, 2); px(x, X, 52, '#ffffff'); limb(x, [[X - s * 5, 48], [X + s * 6, 45]], 3, 2, BARK.slice(3)); }
  for (let i = 0; i < 15; i++) px(x, 38 + i, 62 + Math.round(Math.sin(i * 1.3) * 1.4) + Math.abs(i - 7) * 0.25, '#0a0c0a', 1, 5 - Math.round(Math.abs(i - 7) * 0.4)); px(x, 41, 62, '#cbb98a', 1, 2); px(x, 48, 62, '#cbb98a', 1, 2);
  for (let j = 0; j < 13; j++) { const w = Math.round(7 * Math.sin((j + 1.5) / 14.5 * Math.PI)); px(x, 45 - w, 73 + j, '#0a0c0a', w * 2 + 1); } for (const [r, c] of [[4.6, H.D], [3.4, H.M], [1.7, H.L]]) lump(x, 45, 79, r, r * 1.15, [c]); // its heart, glowing in the hollow
  for (const [X, Y, r] of [[30, 27, 13], [60, 26, 13], [45, 30, 13], [22, 38, 8], [69, 38, 8], [45, 12, 15]]) clump(x, X, Y, r, r * 0.75, leaf, X / 77, false);
  for (const [X, Y] of [[25, 24], [38, 14], [52, 22], [66, 27], [58, 11], [33, 34], [18, 36]]) { const P = rage ? GLOW.gold : GLOW.moon; px(x, X, Y, P.M, 3, 3); px(x, X + 1, Y, P.L, 1, 2); } clump(x, 32, 93, 6, 2.5, LEAF[0], 0.3, false); clump(x, 60, 94, 5, 2, LEAF[0], 0.8, false);
}

export function buildGloamSprites() {
  add('bramling', BRAMLING, { t: '#c8b088', B: '#5a7a3a', b: '#38522a', e: '#ffd34a', k: '#1a120e' });
  add('gloomcap', GLOOMCAP, { C: '#7a4ab0', c: '#4a2a78', W: '#d8b8ff', g: '#2a1a40', S: '#d8d0b8', s: '#a0967c', e: '#1a1420', k: '#5a4a3c' });
  add('boughshot', BOUGHSHOT, { L: '#8ac068', G: '#3f7a45', g: '#28523a', k: '#121a16', e: '#ffe27a', S: '#b89a70', B: '#4d3b2d', b: '#a07a48', w: '#e8f0d8' });
  const owl = { W: '#5a5a86', w: '#3a3a5e', h: '#4a4a72', F: '#8a8ab4', f: '#c4c4e0', Y: '#ffd34a', k: '#14101c', b: '#e09a3a', t: '#e09a3a' };
  add('nightowl', OWL_UP, owl); add('nightowlB', OWL_DOWN, owl);
  add('sower', SOWER, { G: '#5fa04a', g: '#3a6a34', U: '#e08a3c', u: '#a8561e', e: '#1a1010', k: '#4a1e10', A: '#c86a2a', S: '#b89a70', s: '#7a5e3e', b: '#4d3b2d' });
  add('seedling', SEEDLING, { G: '#8fe070', U: '#a87a4a', u: '#6e4a2c', e: '#ffe27a' });
  add('sapling', SAPLING, { P: '#f0708c', p: '#a83a58', k: '#2a0f1a', W: '#fff4e0', G: '#5fa04a', g: '#3a6a34' });
  add('stagknight', STAGKNIGHT, { A: '#d8c49a', H: '#7a6250', h: '#54443a', e: '#8ffff0', k: '#1a1412', M: '#7f8f88', m: '#4e5e58', C: '#3f7a45', c: '#8ac068', S: '#6a5444', L: '#8a6a44', l: '#e4ecf0', d: '#2a2622' });
  add('mosshulk', MOSSHULK, { G: '#3f7a45', L: '#8ac068', R: '#5e6a62', r: '#3c4640', e: '#ffe27a', k: '#161c18' });
  add('dryad', DRYAD, { L: '#4f9a5a', l: '#2f6a42', F: '#ff9ab0', f: '#f0708c', S: '#b8d8a0', e: '#2a1a30', k: '#8a4a50', B: '#8a4a9a', b: '#5a2a6e', w: '#7a5e3e' });
  paint('urnG', 26, 23, x => bush(x, false)); put('bushling', () => S.urnG); paint('bushlingA', 26, 25, x => bush(x, true));
  add('crateG', STUMP, { R: BARK[5], y: '#c8a878', Y: '#9a7a50', B: BARK[4], b: BARK[2] });
  add('puffcap', PUFF, { Y: '#e0c24a', y: '#a88428', W: '#fff6cc', S: '#d8d0b8', s: '#a0967c' });
  add('dewbell', BELL, { G: '#3f7a45', P: GLOW.moon.M, p: GLOW.moon.D, L: GLOW.moon.L }); add('hushbell', BELL, { G: '#3f7a45', P: GLOW.violet.M, p: GLOW.violet.D, L: GLOW.violet.L });
  paint('heartroot', 26, 32, x => { trunk(x, 13, 31, 11, 21, 0.2); limb(x, [[13, 14], [6, 9], [7, 3]], 5, 2, BARK.slice(2)); limb(x, [[13, 14], [20, 8], [18, 2]], 5, 2, BARK.slice(2)); lump(x, 13, 15, 5, 6, ['#a8741c', '#ffd23f', '#fff6cc']); });
  for (const [n, f, w, h, up] of [['elderstag', stag, 68, 68, 9], ['briarwitch', witch, 54, 68, 4], ['heartwood', heart, 92, 100, 3]]) for (const rage of [false, true]) paint(n + (rage ? 'R' : ''), w, h + up, x => { x.translate(0, up); f(x, rage); }); // (up: room for the tips on top)
}
