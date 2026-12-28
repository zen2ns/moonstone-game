// The bars and frames on screen while you play, carved from the same moon-marked stone as the dungeon.
import { OUT } from './sprites.js';

const STONE = { hi: '#b3acc6', light: '#8a83a0', mid: '#5e5872', dark: '#3a3450' }, PIT = '#15111f';
export const RAMP = { // light on top, then the color, then its shade
  hp: ['#ffb0a8', '#f0586a', '#c8324c', '#8a1c3a'], low: ['#ffd9a0', '#ff8a4a', '#e0522a', '#96281c'],
  corr: ['#e6c4ff', '#b05fff', '#7f35d0', '#4a1c86'], loose: ['#ffd0f4', '#ff5ad0', '#c42a9a', '#7a1466'],
  boss: ['#ff9c96', '#d83a50', '#a62340', '#661430'], shield: ['#dcf8ff', '#5fc8e8', '#2f8fc0', '#1b5580'],
};
const cache = new Map();
function made(key, w, h, paint) {
  let c = cache.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')); cache.set(key, c); return c;
}
const box = (x, col, X, Y, W, H) => { x.fillStyle = col; x.fillRect(X, Y, W, H); };

// a stone frame (corners knocked off) around a dark hollow; the hollow starts 2 pixels in
export function frame(ctx, x, y, w, h, key = '') {
  ctx.drawImage(made('f' + w + ',' + h + key, w, h, c => {
    box(c, OUT, 1, 0, w - 2, h); box(c, OUT, 0, 1, w, h - 2);
    box(c, STONE.mid, 1, 1, w - 2, h - 2); box(c, STONE.light, 1, 1, w - 2, 1); box(c, STONE.light, 1, 1, 1, h - 2);
    box(c, STONE.dark, 1, h - 2, w - 2, 1); box(c, STONE.dark, w - 2, 2, 1, h - 3);
    for (let i = 7; i < w - 6; i += 11 + (i * 7) % 9) { box(c, STONE.hi, i, 1, 2, 1); box(c, OUT, i + 5, h - 2, 1, 1); } // chips and cracks
    box(c, STONE.hi, 1, 1, 2, 1); box(c, STONE.hi, 1, 2, 1, 1);
    box(c, OUT, 2, 2, w - 4, h - 4); if (h > 7) box(c, PIT, 2, 3, w - 4, h - 5);
  }), x, y);
}
// a framed bar, w x h over all, filled f (0..1). lag: the part just lost, still draining away
export function bar(ctx, x, y, w, h, f, ramp, lag = 0) {
  frame(ctx, x, y, w, h);
  const iw = w - 4, ih = h - 4, n = Math.ceil(iw * Math.max(0, Math.min(1, f))), m = Math.ceil(iw * Math.min(1, lag));
  if (m > n) box(ctx, '#f2d2a0', x + 2 + n, y + 2, m - n, ih);
  if (!n) return;
  const [hi, light, mid, dark] = ramp;
  box(ctx, mid, x + 2, y + 2, n, ih); box(ctx, light, x + 2, y + 2, n, Math.max(1, Math.floor(ih / 2)));
  if (ih > 2) { box(ctx, dark, x + 2, y + 1 + ih, n, 1); ctx.fillStyle = hi; for (let i = 1; i < n - 1; i += 23) ctx.fillRect(x + 2 + i, y + 2, Math.min(9, n - 1 - i), 1); }
  if (n < iw) box(ctx, hi, x + 1 + n, y + 2, 1, ih); // the bright edge where it ends
}
// a round stone medal with a picture set in it
const PIC = {
  heart: { p: ['.aa...bb.', 'aHHa.bbbc', 'aHabbbbbc', 'abbbbbbcc', '.bbbbbcc.', '..bbbcc..', '...bcc...', '....c....'], c: { a: '#ff8a90', H: '#ffe4dc', b: '#e0405a', c: '#8f1c3c' } },
  moon: { p: ['..aab..', '.Ha....', 'aa.....', 'ab.....', 'bb....c', '.bbbbc.', '..bcc..'], c: { a: '#dcb0ff', H: '#ffffff', b: '#a85af0', c: '#5c2a9c' } },
  // what a full corruption bar brings (curses.js)
  shadow: { p: ['..aaa..', '.abbba.', 'abbbbba', 'aHbbHba', 'abbbbba', '.abbba.', 'a.a.a.a'], c: { a: '#b05fff', b: '#2a1244', H: '#ff8ae0' } },
  tide: { p: ['...aa..', '..a..a.', '.a...a.', 'ab..a..', 'bb....a', 'cbbabba', '.ccbbc.'], c: { a: '#e0b8ff', b: '#a85af0', c: '#5c2a9c' } },
  greed: { p: ['.a...a.', 'abb.bba', 'abbbbba', '.abbba.', '..aba..', '...c...', '...c...'], c: { a: '#ff9aa4', b: '#e0405a', c: '#ff4d5e' } },
  black: { p: ['..aaa..', '.abbba.', 'abbbbba', 'abbbbba', 'abbbbba', '.abbba.', '..aaa..'], c: { a: '#ff9ae0', b: '#120818' } },
  fall: { p: ['a....a.', '.a....a', '..a....', '...bbb.', '..bbbbc', '..bbbcc', '...bcc.'], c: { a: '#8f98d8', b: '#f0f3ff', c: '#9aa4e0' } },
  dark: { p: ['.......', '.aaaaa.', 'a.....a', 'a.bHb.a', 'a.....a', '.aaaaa.', '.......'], c: { a: '#7f88c8', b: '#c9d0ff', H: '#ffffff' } },
  pull: { p: ['a..a..a', '.a.a.a.', '...b...', 'aabHbaa', '...b...', '.a.a.a.', 'a..a..a'], c: { a: '#5f9ad8', b: '#8fd0ff', H: '#ffffff' } },
};
export function medal(ctx, cx, cy, r, pic, tint) {
  const P = PIC[pic], n = r * 2 + 1;
  ctx.drawImage(made('m' + r + pic + (tint || ''), n, n, c => {
    const disc = (q, col, ox = 0, oy = 0) => { c.fillStyle = col; for (let y = -q; y <= q; y++) { const w = Math.floor(Math.sqrt((q + 0.35) ** 2 - y * y)); c.fillRect(r - w + ox, r + y + oy, w * 2 + 1, 1); } };
    disc(r, OUT); disc(r - 1, STONE.dark); disc(r - 2, STONE.light); c.fillStyle = STONE.mid; for (let y = 0; y <= r - 2; y++) { const w = Math.floor(Math.sqrt((r - 1.65) ** 2 - y * y)); c.fillRect(r - w, r + y, w * 2 + 1, 1); }
    box(c, STONE.hi, r - 2, 2, 4, 1); disc(r - 3, OUT); disc(r - 4, tint || PIT);
    const X = r - Math.floor(P.p[0].length / 2), Y = r - Math.floor(P.p.length / 2);
    P.p.forEach((row, j) => [...row].forEach((q, i) => { if (P.c[q]) box(c, P.c[q], X + i, Y + j, 1, 1); }));
  }), cx - r, cy - r);
}
// a key you press: a small raised stone, lit when it's ready
export function keycap(ctx, x, y, w, lit) {
  ctx.drawImage(made('k' + w + lit, w, w, c => {
    box(c, OUT, 1, 0, w - 2, w); box(c, OUT, 0, 1, w, w - 2);
    const [a, b, d] = lit ? ['#c48aff', '#7a35c8', '#4a1c86'] : ['#4f4769', '#332e44', '#221d31'];
    box(c, b, 1, 1, w - 2, w - 2); box(c, a, 1, 1, w - 2, 1); box(c, d, 1, w - 3, w - 2, 2);
  }), x, y);
}
// the square a weapon or rune sits in, as a picture for the page
export const slotURL = () => { const c = document.createElement('canvas'); c.width = c.height = 22; frame(c.getContext('2d'), 0, 0, 22, 22, 's'); return c.toDataURL(); };
