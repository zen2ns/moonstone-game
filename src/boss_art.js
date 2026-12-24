// Bosses drawn as pictures (pixel art made outside the game, cut out of a sheet in assets/ exactly as drawn).
// Until a sheet has loaded, the old text-grid sprites stand in for it.
import { S } from './sprites.js';

const cut = (img, x, y, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h); return c; };
// Struck and wind-up flashes: a strong tint, not a solid shape (someone this big would become a blob of color).
const tint = (c, color, a) => { const o = cut(c, 0, 0, c.width, c.height), x = o.getContext('2d'); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = a; x.fillStyle = color; x.fillRect(0, 0, o.width, o.height); return o; };
const put = (name, c) => { S[name] = c; S[name + 'W'] = tint(c, '#ffffff', 0.65); S[name + 'T'] = tint(c, '#ffb347', 0.5); };

// The Drowned Warden: 64x65 frames, standing then 6 walking; top row calm, second row raging. His sword is underneath,
// pointing right, held at (5, 7).
export const WARDEN_WALK = 6;
export function buildBossArt() {
  for (const r of ['', 'R']) for (let i = 0; i < WARDEN_WALK; i++) put('warden' + i + r, S['warden' + (i < 3 ? 'A' : 'B') + r]); // (stand-ins)
  const img = new Image();
  img.onload = () => {
    ['', 'R'].forEach((r, row) => { for (let i = 0; i <= WARDEN_WALK; i++) put('warden' + (i ? i - 1 : '') + r, cut(img, i * 64, row * 65, 64, 65)); });
    S.wardenSword = cut(img, 0, 130, 58, 15);
  };
  img.src = 'assets/warden.png';
}
