// Weapons drawn as pictures (not built from letter grids). The picture is a sword pointing up and to the right
// (handle bottom-left) on a white background. From it we make:
//   - the 40x40 inventory icon (the picture itself, shrunk), and
//   - the sprite your knight holds (the picture turned to point RIGHT and shrunk to game size).
// The canvases exist right away and get painted once the picture has loaded.

const OUT = '#1b1626';
export const PICTURE_WEAPONS = {
  crimson_godslayer: { src: 'assets/crimson_godslayer.jpg', len: 46, grip: 4 }, // len: held length in game pixels, grip: pixels from the pommel
};

// Remove the white background: flood fill from the edges, so white highlights inside the drawing stay.
function cutOut(img) {
  const W = img.naturalWidth, H = img.naturalHeight, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const id = x.getImageData(0, 0, W, H), d = id.data, bg = new Uint8Array(W * H), st = [];
  const white = k => d[k * 4] > 215 && d[k * 4 + 1] > 215 && d[k * 4 + 2] > 215;
  const seed = k => { if (!bg[k] && white(k)) { bg[k] = 1; st.push(k); } };
  for (let i = 0; i < W; i++) { seed(i); seed((H - 1) * W + i); }
  for (let j = 0; j < H; j++) { seed(j * W); seed(j * W + W - 1); }
  while (st.length) {
    const k = st.pop(), i = k % W, j = (k / W) | 0;
    if (i > 0) seed(k - 1); if (i < W - 1) seed(k + 1); if (j > 0) seed(k - W); if (j < H - 1) seed(k + W);
  }
  for (let k = 0; k < W * H; k++) if (bg[k]) d[k * 4 + 3] = 0;
  x.putImageData(id, 0, 0);
  return c;
}
// The box around the visible pixels.
function bounds(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) if (d[(j * c.width + i) * 4 + 3] > 128) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
  return { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
// Shrink to crisp pixels: each output pixel is the average of the solid source pixels under it (or empty).
function shrink(src, b, f, out) {
  const s = src.getContext('2d').getImageData(0, 0, src.width, src.height).data, W = src.width;
  const N = out.width, M = out.height, o = out.getContext('2d'), od = o.createImageData(N, M);
  const ox = (N - b.w / f) / 2, oy = (M - b.h / f) / 2; // centered
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const sx0 = b.x0 + (i - ox) * f, sy0 = b.y0 + (j - oy) * f;
    let r = 0, g = 0, bl = 0, a = 0, n = 0;
    for (let y = Math.floor(sy0); y < Math.floor(sy0 + f); y++) for (let x = Math.floor(sx0); x < Math.floor(sx0 + f); x++) {
      n++; if (x < 0 || y < 0 || x >= W || y >= src.height) continue;
      const k = (y * W + x) * 4; if (s[k + 3] > 128) { r += s[k]; g += s[k + 1]; bl += s[k + 2]; a++; }
    }
    const k = (j * N + i) * 4;
    if (n && a > n * 0.4) { od.data[k] = r / a; od.data[k + 1] = g / a; od.data[k + 2] = bl / a; od.data[k + 3] = 255; }
  }
  o.putImageData(od, 0, 0);
}
// A 1-pixel dark outline around it, like every other sprite.
function outline(c) {
  const t = document.createElement('canvas'); t.width = c.width; t.height = c.height;
  const x = t.getContext('2d');
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) x.drawImage(c, a, b);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = OUT; x.fillRect(0, 0, t.width, t.height);
  x.globalCompositeOperation = 'source-over'; x.drawImage(c, 0, 0);
  const cx = c.getContext('2d'); cx.clearRect(0, 0, c.width, c.height); cx.drawImage(t, 0, 0);
}

// Fills S.weapons[key] = { img, px, py, icon } for every picture weapon.
export function addPictureWeapons(S) {
  for (const [key, o] of Object.entries(PICTURE_WEAPONS)) {
    const held = document.createElement('canvas'), icon = document.createElement('canvas');
    held.width = o.len + 2; held.height = 12; icon.width = 40; icon.height = 40;
    const entry = (S.weapons[key] = { img: held, px: o.grip, py: 6, icon });
    const img = new Image();
    img.onload = () => {
      const cut = cutOut(img);
      // icon: the picture as drawn (diagonal), fit into 38x38
      const b = bounds(cut);
      shrink(cut, b, Math.max(b.w, b.h) / 37, icon); outline(icon);
      // held: turn it 45 degrees clockwise so it points right, then shrink so it's `len` pixels long
      const D = Math.ceil(Math.hypot(cut.width, cut.height)), r = document.createElement('canvas');
      r.width = D; r.height = D;
      const rx = r.getContext('2d'); rx.translate(D / 2, D / 2); rx.rotate(Math.PI / 4); rx.drawImage(cut, -cut.width / 2, -cut.height / 2);
      const rb = bounds(r), f = rb.w / o.len;
      held.width = o.len + 2; held.height = Math.ceil(rb.h / f) + 2;
      shrink(r, rb, f, held); outline(held);
      // the grip: `grip` pixels in from the pommel end, on the blade's center line there
      const hd = held.getContext('2d').getImageData(0, 0, held.width, held.height).data;
      const col = i => { const ys = []; for (let j = 0; j < held.height; j++) if (hd[(j * held.width + i) * 4 + 3]) ys.push(j); return ys; };
      let first = 0; while (first < held.width && !col(first).length) first++;
      const ys = col(Math.min(held.width - 1, first + o.grip));
      entry.px = first + o.grip; entry.py = ys.length ? Math.round((ys[0] + ys[ys.length - 1]) / 2) : held.height >> 1;
      entry.ready = true;
    };
    img.src = o.src;
  }
}
