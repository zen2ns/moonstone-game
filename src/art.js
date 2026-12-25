// The painted monsters: sheets in assets/art/ (listed in art_data.js), one row per animation, 8 frames each.
// Until a sheet has loaded (or if it's missing) the old text-grid sprite stands in for it.
//   S[kind] = standing;  S[kind + '@move3'] = frame 3 of its walk.  Add 'R' for the raging version, 'G' for stone.
//   Every name also works with W (struck: white tint) and T (winding up: orange tint) after it, made when first needed.
import { S } from './sprites.js';
import { G } from './state.js';
import { ART } from './art_data.js';
import { readable, cutFrom, sameDots, pixels } from './pixels.js';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const like = (src, c) => { c.foot = src.foot; c.tall = src.tall; c.px = true; return sameDots(src, c); };
export const tint = (src, color, a) => {
  const c = canvas(src.width, src.height), x = c.getContext('2d');
  x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = a; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  return like(src, c);
};
// Raging bosses: their glow (one range of hues) turns to another color. [from hue, to hue, new hue, least saturation]
const RAGE = {
  warden: [140, 182, 356, 0.22], hound: [160, 210, 352, 0.45], golem: [160, 215, 318, 0.35], matriarch: [300, 350, 0, 0.5], gemcutter: [170, 215, 350, 0.4], prismheart: [180, 225, 335, 0.4],
  elderstag: [165, 290, 350, 0.3], briarwitch: [320, 360, 285, 0.35], heartwood: [30, 55, 356, 0.6],
};
function recolor(src, f) {
  const c = canvas(src.width, src.height), x = c.getContext('2d'), im = new ImageData(new Uint8ClampedArray(pixels(src)), c.width, c.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) f(d, i);
  x.putImageData(im, 0, 0); like(src, c); c._dots = d; return c;
}
const rage = (src, [h0, h1, to, minS]) => recolor(src, (d, i) => {
  const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), df = mx - mn, s = mx ? df / mx : 0;
  if (s < minS || mx < 70) return;
  let h = mx === r ? ((g - b) / df) % 6 : mx === g ? (b - r) / df + 2 : (r - g) / df + 4; h = (h * 60 + 360) % 360;
  if (h < h0 || h > h1) return;
  const q = n => { const k = (n + to / 60) % 6; return mx - df * Math.max(0, Math.min(k, 4 - k, 1)); };
  d[i] = q(5); d[i + 1] = q(3); d[i + 2] = q(1);
});
const stone = src => recolor(src, (d, i) => { const v = d[i] * 0.3 + d[i + 1] * 0.55 + d[i + 2] * 0.15; d[i] = v * 0.86; d[i + 1] = v * 0.86; d[i + 2] = v; });

// a name on S that builds its picture the first time someone asks for it
const lazy = (name, make) => Object.defineProperty(S, name, { configurable: true, enumerable: true, get() { const v = make(); Object.defineProperty(S, name, { configurable: true, enumerable: true, writable: true, value: v }); return v; } });
export function put(name, make) { lazy(name, make); lazy(name + 'W', () => tint(S[name], '#ffffff', RAGE[name.split('@')[0].replace(/R$/, '')] ? 0.35 : 0.6)); lazy(name + 'T', () => tint(S[name], '#ff9a3a', RAGE[name.split('@')[0].replace(/R$/, '')] ? 0.18 : 0.24)); }

// how far a picture's lowest pixel is above the line it stands on
function low(c) { const d = pixels(c); for (let i = d.length - 1; i > 0; i -= 4) if (d[i] > 100) return c.height - 1 - ((i >> 2) / c.width | 0) - (c.foot || 0); return 0; }
// What a monster's shadow looks like, from its picture: one spot under every foot that's on (or near) the floor, and a wide
// soft one under its body. [[middle, how far up, half width]...], and the body's middle and half width.
export function footing(c) {
  if (c.feet) return c.feet;
  const w = c.width, h = c.height, d = pixels(c), base = h - (c.foot || 0), spots = []; let x0 = w, x1 = 0, run = null;
  for (let x = 0; x < w; x++) {
    let y = h - 1; while (y >= 0 && d[(y * w + x) * 4 + 3] < 100) y--;
    if (y >= 0 && y > base - c.tall * 0.55) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
    const up = base - 1 - y; if (y >= 0 && up < Math.max(4, c.tall * 0.14)) { if (!run) spots.push(run = [x, x, up]); run[1] = x; run[2] = Math.min(run[2], up); } else run = null;
  }
  return c.feet = { spots: spots.filter(s => s[1] - s[0] > 1).map(([a, b, up]) => [(a + b) / 2 - w / 2, up, (b - a) / 2 + 2]), mid: (x0 + x1) / 2 - w / 2, half: Math.max(4, (x1 - x0) / 2) };
}
export const hovers = kind => HOVER.has(kind) && !['slime', 'slimelet', 'sapling', 'heartwood', 'briarwitch', 'seedling'].includes(kind);

function register(kind, img) {
  const a = ART[kind], sheet = readable(img), cut = (c, r) => { const o = canvas(a.w, a.h); o.getContext('2d').drawImage(img, c * a.w, r * a.h, a.w, a.h, 0, 0, a.w, a.h); o.foot = a.foot; o.tall = a.top; o.px = true; return cutFrom(o, sheet, c * a.w, r * a.h); };
  const step = (c, r) => { const o = cut(c, r); o.foot += low(o); return o; }; // a walking frame: its lowest foot is ON the floor, never above it
  const walks = !HOVER.has(kind) && kind !== 'warden';
  const add = (name, c, r) => {
    put(name, walks && name.includes('@move') ? () => step(c, r) : () => cut(c, r));
    if (RAGE[kind]) put(name + 'R', () => rage(S[name], RAGE[kind]));
    if (kind === 'gargoyle') put(name + 'S', () => stone(S[name]));
  };
  add(kind, 0, 0);
  a.a.forEach((n, r) => { for (let i = 0; i < 8; i++) add(kind + '@' + n + i, i, r + 1); });
  a.ready = true;
}
export function buildArt() {
  for (const kind of Object.keys(ART)) { const img = new Image(); img.onload = () => register(kind, img); img.src = `assets/art/${kind}.png`; }
}

// ---------------- which frame to show
// Winding up: the first five attack frames, over about as long as the wind-up lasts. Striking: the last three.
const WIND = new Set(['wind', 'charge', 'aim', 'dive', 'cast', 'crouch', 'volley', 'summon', 'bitewind', 'aimcharge', 'howl', 'raise', 'rockfall', 'eyecharge', 'orbs', 'thrustwind', 'spinwind', 'tidewind',
  'breathwind', 'surface', 'swing', 'rushwind', 'scream', 'gorewind', 'mend']);
const STRIKE = new Set(['lunge', 'slash', 'spin', 'leap', 'land', 'bite', 'chomp', 'rush', 'thrust', 'cleave', 'breath', 'beam', 'tideslam', 'slam', 'swoop', 'hop', 'spit', 'drop', 'stomp', 'jump', 'gore', 'recover', 'volley2']);
const HOVER = new Set(['ghost', 'wraith', 'banshee', 'spitter', 'bat', 'glintmoth', 'wisp', 'nightowl', 'prismheart', 'slime', 'slimelet', 'lurker', 'sapling', 'heartwood', 'briarwitch', 'seedling']); // (always in motion)
const SPEED = { mite: 16, rat: 16, bat: 16, shardling: 14, bramling: 14, glintmoth: 14, nightowl: 11, imp: 13, hound: 13, golem: 7, brute: 8, thrall: 6, sentinel: 7, mosshulk: 7, warden: 8, matriarch: 11, slime: 9, slimelet: 11, lurker: 7, sapling: 8, heartwood: 6, briarwitch: 7, prismheart: 8 }; // frames a second (10)
// [animation, first frame, last frame, seconds it takes (then it holds), loops?] where a monster's own states need more than the rule above
const W = (a, t) => [a, 0, 4, t], H = a => [a, 5, 7, 0.2];
const PLAY = {
  geode: { shut: ['atk', 7, 7, 1], roll: ['atk', 7, 7, 1] },
  brute: { wind: W('atk', 0.85) }, skeleton: { wind: W('atk', 0.45) }, thrall: { wind: W('atk', 0.8) }, archer: { aim: ['atk', 0, 7, 0.75] }, revenant: { rushwind: [null], rush: ['move', 0, 7, 0.4, true], swing: ['atk', 0, 7, 0.55] },
  lurker: { surface: [null], up: ['atk', 0, 7, 0.5] }, gargoyle: { perch: [null], dazed: [null], chase: ['move', 0, 7, 0.7, true] }, slime: { hop: ['move', 2, 2, 1] }, slimelet: { hop: ['move', 2, 2, 1] },
  hound: { howl: ['atk2', 0, 7, 0.7], breathwind: ['atk2', 0, 4, 0.5], breath: ['atk', 5, 6, 0.15], charge: ['move', 0, 7, 0.35, true], dig: W('atk', 0.4), leap: ['atk', 4, 5, 0.2], land: ['atk', 6, 7, 0.2] },
  golem: { raise: W('atk', 0.7), recover: ['atk', 5, 7, 0.18], rockfall: W('atk', 0.6), eyecharge: ['atk2', 0, 4, 0.8], beam: ['atk2', 4, 7, 0.4, true], orbs: ['atk2', 0, 7, 0.8], shieldup: ['atk2', 0, 3, 0.5] },
  warden: { wind: W('atk', 0.55), cleave: H('atk'), thrustwind: ['atk2', 0, 3, 0.45], thrust: ['atk2', 4, 7, 0.2], spinwind: ['atk3', 0, 2, 0.45], spin: ['atk3', 3, 7, 0.42], tidewind: ['atk4', 0, 4, 0.8], tideslam: ['atk4', 5, 7, 0.2], summon: ['atk4', 0, 4, 0.6], volley: ['atk4', 0, 4, 0.6], volley2: ['atk4', 4, 4, 1],
    crouch: ['atk4', 0, 2, 0.4], leap: ['atk4', 3, 4, 0.3], land: ['atk4', 5, 7, 0.2] },
  matriarch: { hop: ['atk', 3, 4, 0.3], land: ['atk', 5, 7, 0.2], crouch: ['atk', 0, 2, 0.6], charge: ['atk2', 0, 7, 0.8], summon: ['atk2', 0, 7, 0.8], cast: ['atk', 0, 7, 1.1] },
  gemcutter: { wind: W('atk', 0.8), slam: H('atk'), charge: ['atk2', 0, 7, 0.8], raise: W('atk', 0.7), rush: ['move', 0, 7, 0.35, true], rushwind: ['atk', 0, 2, 0.5] },
  prismheart: { charge: ['atk', 0, 4, 1], spin: ['atk', 3, 6, 0.4, true], raise: ['atk', 0, 7, 1], wind: ['atk', 0, 7, 0.9], aim: ['atk', 0, 7, 0.8] },
  elderstag: { gorewind: ['atk', 0, 3, 0.6], gore: ['atk', 4, 7, 0.4], wind: ['atk', 0, 3, 0.6], slash: ['atk', 4, 7, 0.22], crouch: ['atk2', 0, 7, 0.8], cast: ['atk2', 0, 4, 0.5] },
  briarwitch: { sink: [null], rise: [null], raise: ['atk', 0, 7, 0.5], aim: ['atk2', 0, 7, 0.7], charge: ['atk2', 0, 7, 0.7], summon: ['atk', 0, 7, 0.6] },
  heartwood: { raise: W('atk', 0.85), slam: H('atk'), charge: ['atk2', 0, 4, 1.1], spin: ['atk2', 3, 5, 0.4, true], wind: W('atk', 0.85), cast: ['atk2', 0, 7, 0.8], aim: ['atk2', 0, 7, 0.8], summon: ['atk2', 0, 7, 0.6] },
};
const has = (kind, n) => (kind + '@' + n + '0') in S;
export function artFrame(e) {
  const a = ART[e.kind]; if (!a?.ready) return null;
  // is it walking? (measured, so it's also right on a joined player's screen)
  if (e._at !== G.t) {
    const dt = G.t - (e._at ?? G.t); if (dt > 0 && dt < 0.5) { const v = Math.hypot(e.x - e._ax, e.y - e._ay) / dt; e._mv = (e._mv || 0) * 0.8 + v * 0.2; e._vx = (e._vx || 0) * 0.8 + (e.x - e._ax) / dt * 0.2; e._wt = (e._wt || e.seed || 0) + dt;
      // its legs move as fast as it does (and backwards when it backs away), so its feet don't slide over the floor
      const sp = SPEED[e.kind] || 10; e._ph = (e._ph ?? (e.seed || 0) * 8) + dt * (HOVER.has(e.kind) ? sp : Math.max(sp * 0.4, Math.min(sp * 1.5, e._mv * 8 / (a.top * 0.72))) * (e._vx * (e.face || 1) < -e._mv * 0.45 ? -1 : 1)); }
    e._at = G.t; e._ax = e.x; e._ay = e.y;
  }
  const end = RAGE[e.kind] && e.phase >= (['golem', 'prismheart', 'heartwood'].includes(e.kind) ? 3 : 2) ? 'R' : e.kind === 'gargoyle' && (e.state === 'perch' || e.state === 'dazed') ? 'S' : '';
  const st = e.state; let p = PLAY[e.kind]?.[st];
  if (!p && !(e.t > 1.2) && has(e.kind, 'atk')) p = WIND.has(st) ? W('atk', 0.5) : STRIKE.has(st) ? H('atk') : null;
  if (p) {
    if (!p[0] || !has(e.kind, p[0])) return e.kind + end;
    const [n, f0, f1, dur, loop] = p, k = e.t / dur, m = f1 - f0 + 1;
    return e.kind + '@' + n + (f0 + (loop ? Math.floor(k * m) % m : Math.min(m - 1, Math.floor(k * m)))) + end;
  }
  if (has(e.kind, 'move') && ((e._mv || 0) > 5 || HOVER.has(e.kind))) return e.kind + '@move' + ((Math.floor(e._ph || 0) % 8) + 8) % 8 + end;
  return e.kind + end;
}

