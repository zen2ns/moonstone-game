// Weapons drawn as pictures: pixel art made outside the game, used EXACTLY as drawn (never shrunk or smoothed).
// The picture is a sword pointing up and to the right (handle bottom-left) on a transparent background.
//   - Inventory icon: the picture itself.
//   - In your hand: the picture, turned only in exact quarter turns (90 degrees), which never smears a pixel.
//     So it always shows at one of the four diagonals, just like the drawing.
// (assets/crimson_godslayer.jpg is the original image; the .png is its pixels read back out at 1 art pixel = 1 game pixel.)
// A BOW picture is upright with its belly facing forward (right); px/py is where the string's middle is (your hand),
// `half` is how far the string reaches up and down, and the game draws the string (so it can pull back).

export const PICTURE_WEAPONS = {
  crimson_godslayer: { src: 'assets/crimson_godslayer.png', grip: 6 }, // grip: pixels up the handle from the pommel
  heavenpiercer: { src: 'assets/heavenpiercer.png', px: 1, py: 32, rot: 0, half: 28, string: '#585858' }, // (heavenpiercer.jpg: the original drawing, flipped to face forward)
};

export function addPictureWeapons(S) {
  for (const [key, o] of Object.entries(PICTURE_WEAPONS)) {
    const pic = document.createElement('canvas');
    pic.width = pic.height = 1;
    // rot: the picture points up-right, so turning it a further 45 degrees makes it point the way you aim.
    // snap: only ever turn it by whole quarter turns (see drawWeapon in player.js).
    const entry = (S.weapons[key] = { img: pic, px: o.px || 0, py: o.py || 0, rot: o.rot ?? Math.PI / 4, snap: true, icon: pic, half: o.half, string: o.string });
    const img = new Image();
    img.onload = () => {
      pic.width = img.naturalWidth; pic.height = img.naturalHeight;
      const x = pic.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0);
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
