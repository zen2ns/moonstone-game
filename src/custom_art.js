// Weapons drawn as pictures: pixel art made outside the game, used EXACTLY as drawn (never shrunk or smoothed).
// The picture is a sword pointing up and to the right (handle bottom-left) on a transparent background.
//   - Inventory icon: the picture itself.
//   - In your hand: the picture, turned only in exact quarter turns (90 degrees), which never smears a pixel.
//     So it always shows at one of the four diagonals, just like the drawing.
// (assets/crimson_godslayer.jpg is the original image; the .png is its pixels read back out at 1 art pixel = 1 game pixel.)
// A BOW picture is upright with its belly facing forward (right); px/py is where the string's middle is (your hand),
// `half` is how far the string reaches up and down, and the game draws the string (so it can pull back).
// `turns`: instead of quarter turns, the picture is pre-drawn at that many angles all the way round (RotSprite: blown up
// 8x with Scale2x, which keeps edges sharp, turned, then read back at 1 art pixel = 1 game pixel). No blur, and it
// can point (almost) exactly where you aim.

export const PICTURE_WEAPONS = {
  crimson_godslayer: { src: 'assets/crimson_godslayer.png', grip: 6 }, // grip: pixels up the handle from the pommel
  heavenpiercer: { src: 'assets/heavenpiercer.png', px: 1, py: 32, rot: 0, half: 28, string: '#585858', turns: 32 }, // (heavenpiercer.jpg: the original drawing, flipped to face forward)
};

export function addPictureWeapons(S) {
  for (const [key, o] of Object.entries(PICTURE_WEAPONS)) {
    const pic = document.createElement('canvas');
    pic.width = pic.height = 1;
    // rot: the picture points up-right, so turning it a further 45 degrees makes it point the way you aim.
    // snap: only ever turn it by whole quarter turns (see drawWeapon in player.js).
    // (a picture that turns freely gets a square icon: itself turned to the up-right diagonal, so it fits the item boxes)
    const icon = o.turns ? document.createElement('canvas') : pic;
    const entry = (S.weapons[key] = { img: pic, px: o.px || 0, py: o.py || 0, rot: o.rot ?? Math.PI / 4, snap: true, turns: o.turns, icon, half: o.half, string: o.string });
    const img = new Image();
    img.onload = () => {
      pic.width = img.naturalWidth; pic.height = img.naturalHeight;
      const x = pic.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0);
      if (o.turns) {
        entry.rots = rotations(pic, o.px, o.py, o.turns);
        const R = entry.rots[(o.turns * 7) / 8], n = Math.max(R.img.width, R.img.height); // (7/8 of a full turn = pointing up-right)
        icon.width = icon.height = n;
        const ix = icon.getContext('2d'); ix.imageSmoothingEnabled = false; ix.drawImage(R.img, Math.floor((n - R.img.width) / 2), Math.floor((n - R.img.height) / 2));
      }
      if (o.px != null) { entry.ready = true; return; } // (a bow: its hand spot is given)
      // the grip: start at the pommel (the solid pixel farthest down-left) and move `grip` pixels up the handle
      const W = pic.width, d = x.getImageData(0, 0, W, pic.height).data;
      let best = null;
      for (let j = 0; j < pic.height; j++) for (let i = 0; i < W; i++) if (d[(j * W + i) * 4 + 3] && (!best || j - i > best[1] - best[0])) best = [i, j];
      const g = Math.round(o.grip / Math.SQRT2);
      entry.px = best[0] + g; entry.py = best[1] - g;
      entry.ready = true;
    };
    img.src = o.src;
  }
}

// ---------------- RotSprite
// Scale2x: doubles a picture, rounding off its diagonal stair-steps without inventing new colors.
function scale2x(px, w, h) {
  const out = new Uint32Array(w * h * 4), W = w * 2, at = (x, y) => px[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const P = at(x, y), A = at(x, y - 1), B = at(x + 1, y), C = at(x - 1, y), D = at(x, y + 1);
    const i = y * 2 * W + x * 2;
    out[i] = C === A && C !== D && A !== B ? A : P;
    out[i + 1] = A === B && A !== C && B !== D ? B : P;
    out[i + W] = D === C && D !== B && C !== A ? C : P;
    out[i + W + 1] = B === D && B !== A && D !== C ? D : P;
  }
  return out;
}
// The picture turned to `n` angles around (px, py). Each is { img, ox, oy }: draw img at (hand - ox, hand - oy).
export function rotations(pic, px, py, n) {
  const w = pic.width, h = pic.height, src = new Uint32Array(pic.getContext('2d').getImageData(0, 0, w, h).data.buffer.slice(0));
  let big = src, bw = w, bh = h;
  for (let i = 0; i < 3; i++) { big = scale2x(big, bw, bh); bw *= 2; bh *= 2; } // 8x
  const out = [];
  for (let k = 0; k < n; k++) {
    const a = k * 2 * Math.PI / n, c = Math.cos(a), s = Math.sin(a);
    // the turned picture's box, around the hand
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [u, v] of [[-px, -py], [w - px, -py], [-px, h - py], [w - px, h - py]]) { const X = u * c - v * s, Y = u * s + v * c; x0 = Math.min(x0, X); y0 = Math.min(y0, Y); x1 = Math.max(x1, X); y1 = Math.max(y1, Y); }
    x0 = Math.floor(x0); y0 = Math.floor(y0); x1 = Math.ceil(x1); y1 = Math.ceil(y1);
    const cw = x1 - x0, ch = y1 - y0, cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const id = cv.getContext('2d').createImageData(cw, ch), o32 = new Uint32Array(id.data.buffer);
    for (let Y = 0; Y < ch; Y++) for (let X = 0; X < cw; X++) {
      const u = X + x0 + 0.5, v = Y + y0 + 0.5, sx = px + u * c + v * s, sy = py - u * s + v * c; // (turn back into the picture)
      const bx = Math.floor(sx * 8), by = Math.floor(sy * 8);
      if (bx >= 0 && by >= 0 && bx < bw && by < bh) o32[Y * cw + X] = big[by * bw + bx];
    }
    cv.getContext('2d').putImageData(id, 0, 0);
    out.push({ img: cv, ox: -x0, oy: -y0 });
  }
  return out;
}
