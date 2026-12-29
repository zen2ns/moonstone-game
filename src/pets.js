// ===================== MOON PETS =====================
// Small companions that follow you around and help in fights (about 15% of your own damage with a good one). They can't
// be hurt and monsters ignore them. ranch.js is where you find them; this file is what they are and what they do.
//
// G.pets (yours, saved with your account):
//   list: [{ id, k: kind, nm: the name you gave it }]   active: id or null   met: { kind: how many }
//   lv: ranch level 0-3   baits: what lies in each bowl ({ fam, tier } or null)   wait: a pet waiting at each bowl (kind or null)
//   fed: a floor boss fell since the baits were put out (so they'll have worked when you get home)
//
// Playing together: each browser moves its OWN pet. All of it sits in a plain object on your knight (me.pet), which
// travels with everything else about the knight. Damage is dealt by the host (petHits). What an attack looks like is
// drawn by every browser for itself, from pet.s (the newest shot) whenever pet.sn goes up.
import { G, W, H, TAU, rand, clamp, dist } from './state.js';
import { TIER_COLOR, DEV } from './materials.js';
import { free, steer, wayAround, clearLine, zoneAt } from './world.js';
import { groundGap } from './hit.js';
import { spark, ring, dust, pixelText, addText, banner } from './fx.js';
import { sfx } from './sfx.js';
import { VIEW, knightDots } from './view.js';
import { picture } from './pictures.js';
import { playFx, fxBolt, fxOnce, pixLine } from './fx_art.js';
import { fireBolt, flameAt } from './fire.js';
import { ELEMENTS, burn, chill, poison } from './skills.js';
import { treeStats } from './moontree.js';
import { NET, online, isClient, ctxRun, toHost, tagNew, broadcast } from './net.js';
import { weapon } from './weapons.js';
import { rarityOf } from './forge.js';

export const FAMILIES = { // which monster parts lure which kind of pet
  sky: { name: 'SKY', parts: ['wing', 'ecto', 'glimsilk'], color: '#9fd8ff' },
  beast: { name: 'BEAST', parts: ['bone', 'horn', 'antler'], color: '#ffb35c' },
  goo: { name: 'GOO', parts: ['gel', 'gland', 'sporecap'], color: '#8fe06a' },
  stone: { name: 'STONE', parts: ['shell', 'ore', 'quartz', 'amber'], color: '#c9c2f0' },
};
// cell: its picture's size   fly: how high it floats   hunt: whom it goes for   cyc: seconds from one attack to the next
// dig: it's under the ground until this frame   tint: its splash's color   bites: how many
// lunge: it throws itself at them from this close; otherwise range: it stays this far and shoots
// from / hit: the frames of the attack where it starts moving and where it lands   talent: see TALENTS
export const PETS = {
  owlet:    { name: 'Owlet',         fam: 'sky',   r: 0, cell: 48, foot: 7, fly: 8,  sp: 205, hunt: 'weak',   lunge: 62, from: 3, hit: 6, cyc: 1.5, sound: 'whoosh' },
  hedgehog: { name: 'Hedgehog',      fam: 'beast', r: 0, cell: 48, foot: 7, fly: 0,  sp: 165, hunt: 'guard',  lunge: 74, from: 2, hit: 7, cyc: 1.7, through: true, sound: 'dash' },
  slimelet: { name: 'Slimelet',      fam: 'goo',   r: 0, cell: 48, foot: 7, fly: 0,  sp: 150, hunt: 'near',   lunge: 46, from: 4, hit: 8, cyc: 1.6, area: 17, leap: 14, sound: 'bubble' },
  crab:     { name: 'Pebble Crab',   fam: 'stone', r: 0, cell: 48, foot: 7, fly: 0,  sp: 160, hunt: 'guard',  lunge: 34, from: 3, hit: 6, cyc: 1.3, sound: 'click' },
  ghostkit: { name: 'Ghost Kitten',  fam: 'sky',   r: 1, cell: 48, foot: 7, fly: 7,  sp: 215, hunt: 'archer', lunge: 78, from: 5, hit: 7, cyc: 1.5, sound: 'whoosh' },
  emberfox: { name: 'Ember Fox',     fam: 'beast', r: 1, cell: 48, foot: 7, fly: 0,  sp: 190, hunt: 'near',   range: 100, hit: 6, cyc: 1.6, shot: 'fire' },
  mushling: { name: 'Mushling',      fam: 'goo',   r: 1, cell: 48, foot: 7, fly: 0,  sp: 150, hunt: 'crowd',  range: 95, hit: 8, cyc: 2.1, shot: 'spore' },
  turtle:   { name: 'Crystal Turtle', fam: 'stone', r: 1, cell: 48, foot: 7, fly: 0, sp: 140, hunt: 'guard',  range: 105, hit: 5, cyc: 1.9, shot: 'shard' },
  icewolf:  { name: 'Ice Wolf Pup',  fam: 'beast', r: 2, cell: 56, foot: 6, fly: 0,  sp: 225, hunt: 'weak',   lunge: 58, from: 6, hit: 8, cyc: 1.4, el: 'frost', sound: 'swing' },
  axolotl:  { name: 'Axolotl',       fam: 'goo',   r: 2, cell: 56, foot: 6, fly: 4,  sp: 175, hunt: 'guard',  range: 100, hit: 7, cyc: 1.7, shot: 'bubble' },
  gargoyle: { name: 'Baby Gargoyle', fam: 'stone', r: 2, cell: 56, foot: 6, fly: 0,  sp: 160, hunt: 'crowd',  lunge: 30, from: 5, hit: 7, cyc: 2.2, area: 32, slam: 235, sound: 'slam' },
  dragon:   { name: 'Spark Dragon',  fam: 'sky',   r: 3, cell: 80, foot: 7, fly: 0,  sp: 220, hunt: 'strong', range: 105, hit: 5, cyc: 1.9, shot: 'bolt', glow: '#4aa8ff' },
  kraken:   { name: 'Kraken',        fam: 'goo',   r: 3, cell: 64, foot: 6, fly: 9,  sp: 185, hunt: 'crowd',  range: 110, hit: 7, cyc: 2.1, shot: 'tentacle', glow: '#8a5ad0' },
  frog:     { name: 'Frog',          fam: 'goo',   r: 0, cell: 48, foot: 7, fly: 0,  sp: 165, hunt: 'archer', range: 82, hit: 4, cyc: 1.6, shot: 'tongue' },
  snail:    { name: 'Gem Snail',     fam: 'stone', r: 0, cell: 48, foot: 7, fly: 0,  sp: 150, hunt: 'guard',  lunge: 52, from: 3, hit: 7, cyc: 1.7, area: 18, tint: '#e8a0b8', sound: 'dash' },
  raccoon:  { name: 'Raccoon',       fam: 'beast', r: 1, cell: 48, foot: 7, fly: 0,  sp: 195, hunt: 'weak',   range: 105, hit: 8, cyc: 1.7, shot: 'coin' },
  mole:     { name: 'Mole',          fam: 'stone', r: 1, cell: 48, foot: 7, fly: 0,  sp: 155, hunt: 'crowd',  lunge: 96, from: 1, hit: 7, dig: 4, cyc: 2, area: 24, slam: 150, sound: 'rumble' },
  griffin:  { name: 'Baby Griffin',  fam: 'sky',   r: 2, cell: 56, foot: 6, fly: 9,  sp: 230, hunt: 'strong', range: 105, hit: 6, cyc: 1.8, shot: 'feather' },
  jelly:    { name: 'Jellyfish',     fam: 'goo',   r: 2, cell: 56, foot: 6, fly: 8,  sp: 170, hunt: 'crowd',  lunge: 52, from: 1, hit: 7, cyc: 1.9, area: 38, shock: true, glow: '#6fd8f0' },
  cerberus: { name: 'Cerberus',      fam: 'beast', r: 3, cell: 80, foot: 7, fly: 0,  sp: 230, hunt: 'guard',  lunge: 76, from: 3, hit: 5, cyc: 1.9, bites: 3, sound: 'swing', glow: '#ff9a3c' },
  whale:    { name: 'Star Whale',    fam: 'sky',   r: 3, cell: 80, foot: 7, fly: 14, sp: 195, hunt: 'crowd',  range: 120, hit: 4, cyc: 2.3, shot: 'stars', glow: '#9a8aff' },
  phoenix:  { name: 'Phoenix',       fam: 'stone', r: 3, cell: 64, foot: 6, fly: 11, sp: 235, hunt: 'strong', lunge: 84, from: 5, hit: 8, cyc: 1.9, area: 20, blaze: true, sound: 'fire', glow: '#ff9a3c' },
};
export const KINDS = Object.keys(PETS);
export const TIER_NAME = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY'];
const SHARE = [0.085, 0.105, 0.125, 0.14]; // damage, as a share of what a knight with your weapon does
const FPS = { move: 12, atk: 15, nap: 8 };

// ---------------- the small thing each of them does for you (Loyal skills make it stronger)
// a: goes with your armor's numbers   b: with your blessings'   the rest: hostPets below
const TALENTS = {
  owlet: { say: '+10% GOLD', b: { goldMul: 0.1 } }, hedgehog: { say: 'SPIKES BACK', a: { thorns: 0.12 } }, slimelet: { say: 'HEALS AFTER A ROOM', heal: 3 }, crab: { say: 'SMALL SHIELD', guard: 4, every: 14 },
  ghostkit: { say: '+4% DODGE', a: { dodge: 0.04 } }, emberfox: { say: '+4% DAMAGE', b: { dmg: 0.04 } }, mushling: { say: '+15% HEALING', a: { healUp: 0.15 } }, turtle: { say: '+4% ARMOR', a: { def: 4 } },
  icewolf: { say: '+5% SPEED', a: { speed: 0.05 } }, axolotl: { say: 'BIG HEAL AFTER A ROOM', heal: 6 }, gargoyle: { say: 'STONE SHIELD', guard: 7, every: 11 },
  dragon: { say: 'FASTER RUNES', a: { cdr: 8 } }, kraken: { say: 'EXTRA LOOT', loot: 0.12 }, phoenix: { say: 'REVIVES YOU ONCE', revive: 0.35 },
  frog: { say: 'FASTER DASH', a: { dashCd: 0.08 } }, snail: { say: 'ELEMENTS HURT LESS', a: Object.fromEntries(['ember', 'frost', 'storm', 'moon', 'gale', 'venom', 'stone'].map(e => ['ward_' + e, 15])) },
  raccoon: { say: 'CHEAPER SHOPS', shop: 0.12 }, mole: { say: 'SEES SECRET ROOMS', sight: 1 }, griffin: { say: 'KILLS CAN RESET YOUR DASH', a: { killReset: 0.15 } }, jelly: { say: 'DODGING HEALS', a: { dodgeHeal: 2 } },
  cerberus: { say: 'HITS HEAL YOU', b: { lifesteal: 0.03 } }, whale: { say: 'LESS CORRUPTION', calm: 0.2 },
};
G.petHas = s => { const v = TALENTS[G.player?.pet?.k]?.[s]; return v ? v * talentUp() : 0; }; // (shop: specials.js, sight: room.js, calm: corruption.js)
export const talentOf = k => TALENTS[k].say;
const talentUp = () => 1 + (treeStats().petTalent || 0);
G.petStats = side => { // called while your stats are added up (armor.js, blessings.js), for whichever knight is "the player"
  const T = TALENTS[G.player?.pet?.k]?.[side]; if (!T) return null;
  const m = talentUp(), o = {}; for (const s in T) o[s] = T[s] * m; return o;
};

// ---------------- your collection
export const newPets = () => ({ list: [], active: null, met: {}, lv: 0, baits: [null, null], wait: [null, null], fed: false, next: 1 });
G.newPets = s => { // (also: a save, skipping anything this version of the game doesn't know)
  const p = { ...newPets(), ...(s || {}) };
  p.list = (p.list || []).filter(q => q && PETS[q.k]); p.next = Math.max(p.next || 1, ...p.list.map(q => q.id + 1));
  if (!p.list.some(q => q.id === p.active)) p.active = null;
  p.wait = [0, 1].map(i => PETS[p.wait?.[i]] ? p.wait[i] : null); p.baits = [0, 1].map(i => FAMILIES[p.baits?.[i]?.fam] ? p.baits[i] : null);
  G.pets = p; if (G.me) G.me.pet = null; return p;
};
G.newPets();
export const activePet = () => G.pets.list.find(q => q.id === G.pets.active) || null;
export const petName = q => (q.nm || PETS[q.k].name).toUpperCase();
export function setActive(id) { G.pets.active = G.pets.active === id ? null : id; G.player.refreshStats?.(); }
G.petBoss = () => { if (G.pets.baits.some(b => b)) G.pets.fed = true; }; // a floor boss fell (or, in dev mode, you just walked in)

// ---------------- pictures: 9 frames of each: moving, attacking, falling asleep; 8 walking away from you
const ART = {}, SHADE = {};
export const PROPS = {}; // the ranch's things (ranch.js)
for (const k of KINDS) picture(`assets/pets/${k}.png`, im => { ART[k] = im; });
for (const n of ['props', 'big', 'keeper']) picture(`assets/pets/${n}.png`, im => { PROPS[n] = im; });
const ROW = { move: 0, atk: 1, nap: 2, up: 3 };
export const petScale = () => { const n = knightDots()[0]; return n ? n / VIEW.D : 0.75; }; // (its dots are as big as your knight's)
function shaded(k) { // never met: only its shape
  if (SHADE[k] || !ART[k]) return SHADE[k];
  const c = document.createElement('canvas'), P = PETS[k]; c.width = c.height = P.cell; const x = c.getContext('2d');
  x.drawImage(ART[k], 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#2c2740'; x.fillRect(0, 0, P.cell, P.cell); return (SHADE[k] = c);
}
const BREATH = {}; // standing still, breathed out: everything above its feet sinks one dot
function breath(k) {
  if (BREATH[k] || !ART[k]) return BREATH[k];
  const n = PETS[k].cell, h = n - PETS[k].foot - 7, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d');
  x.drawImage(ART[k], 0, h, n, n - h, 0, h, n, n - h); x.clearRect(0, h, n, 1); x.drawImage(ART[k], 0, 0, n, h, 0, 1, n, h); return (BREATH[k] = c);
}
// (x, y) = where it stands. f: 1 faces right, -1 left
export function paintPet(ctx, k, row, frame, x, y, f, s = petScale(), dark = false) {
  const P = PETS[k], one = dark || row === 'out', im = dark ? shaded(k) : one ? breath(k) : ART[k]; if (!im) return;
  if (row === 'up') { f = 1; if (im.height < P.cell * 4) row = 'move'; } // (an older picture still in the browser's memory)
  const c = P.cell, w = c * s, q = VIEW.D, X = Math.round((x - w / 2) * q) / q, Y = Math.round((y - (c - P.foot) * s) * q) / q;
  ctx.imageSmoothingEnabled = false;
  if (f < 0) { ctx.save(); ctx.translate(X * 2 + w, 0); ctx.scale(-1, 1); }
  ctx.drawImage(im, one ? 0 : frame * c, one ? 0 : ROW[row] * c, c, c, X, Y, w, w);
  if (f < 0) ctx.restore();
}
export const petFace = {}; // kind -> a cropped picture for the menus
export function petURL(k, dark) {
  const key = k + (dark ? '-' : ''); if (petFace[key] || !ART[k]) return petFace[key] || '';
  const P = PETS[k], t = document.createElement('canvas'); t.width = t.height = P.cell; const x = t.getContext('2d', { willReadFrequently: true });
  x.drawImage(dark ? shaded(k) : ART[k], 0, 0); const d = x.getImageData(0, 0, P.cell, P.cell).data; let a = 99, b = 99, c = 0, e = 0;
  for (let j = 0; j < P.cell; j++) for (let i = 0; i < P.cell; i++) if (d[(j * P.cell + i) * 4 + 3] > 99) { a = Math.min(a, i); c = Math.max(c, i); b = Math.min(b, j); e = Math.max(e, j); }
  const o = document.createElement('canvas'), n = Math.max(c - a, e - b) + 1; o.width = o.height = n; o.getContext('2d').drawImage(t, a - ((n - (c - a + 1)) >> 1), b - (n - (e - b + 1)), P.cell, P.cell, 0, 0, P.cell, P.cell);
  return (petFace[key] = o.toDataURL());
}
// Is it heading up the screen? (vx, vy) = how fast it's going. It has to mean it, and keeps its back to you a moment after it stops
export function heading(v, vx, vy, dt) {
  if (v.a !== 'move' && v.a !== 'idle') { v.up = false; v.upT = 0; return; }
  const go = v.a === 'move' && vy < -7 && -vy > Math.abs(vx) * (v.up ? 0.75 : 1.25);
  if (go === !!v.up) { v.upT = 0; return; } if ((v.upT = (v.upT || 0) + dt) > (v.a === 'idle' ? 0.35 : 0.08)) { v.up = go; v.upT = 0; }
}
// Which picture for what it's doing, how long it's been at it, and how high off the ground it is.
// v: { k, a: 'idle' | 'move' | 'atk' | 'nap' | 'happy', t }
export function petLook(v) {
  const P = PETS[v.k], fl = P.fly, float = fl ? fl + Math.sin(v.t0 * 3) * 1.5 : 0;
  if (v.a === 'atk') { const n = Math.min(8, Math.floor(v.t * FPS.atk)), up = P.leap && n > P.from && n < P.hit ? Math.sin((v.t * FPS.atk - P.from) / (P.hit - P.from) * Math.PI) * P.leap : 0; return ['atk', n, (P.fly && P.lunge ? fl * (n >= P.from && n <= P.hit ? 0.25 : 1) : float) + Math.max(0, up)]; }
  if (v.a === 'nap') return ['nap', Math.min(8, Math.floor(v.t * FPS.nap)), Math.max(0, float * (1 - v.t * 2))];
  if (v.a === 'happy') return ['move', fl ? Math.floor(v.t * 14) % 8 : 0, float + Math.abs(Math.sin(v.t * 9)) * 6];
  if (v.a === 'move') return [v.up ? 'up' : 'move', Math.floor(v.t * FPS.move) % 8, float];
  if (v.up) return ['up', fl ? Math.floor(v.t * 7) % 8 : 0, float];
  return fl ? ['move', Math.floor(v.t * 7) % 8, float] : [(v.t0 || v.t) % 1.3 < 0.65 ? 'move' : 'out', 0, 0];
}
const under = v => PETS[v.k].dig && v.a === 'atk' && v.t * FPS.atk >= 1 && v.t * FPS.atk < PETS[v.k].dig;
function mound(ctx, x, y, t) { // earth heaving up over a mole
  x = Math.round(x); y = Math.round(y); for (const [w, h, c] of [[10, 5, '#1b1626'], [9, 4, '#5a4632'], [6, 5, '#7a6044']]) for (let j = 0; j < h; j++) { const r = Math.round(w * Math.sqrt(1 - (j / h) ** 2)); ctx.fillStyle = c; ctx.fillRect(x - r, y - j, r * 2, 1); }
  ctx.fillStyle = '#a8865c'; for (let i = 0; i < 5; i++) { const u = (t * 5 + i * 0.37) % 1; ctx.fillRect(x - 8 + i * 4, y - 3 - Math.round(Math.sin(u * Math.PI) * 7), 2, 2); }
}
export function drawPet(ctx, v) {
  if (under(v)) { mound(ctx, v.x, v.y, v.t); return; }
  const [row, n, z] = petLook(v); paintPet(ctx, v.k, row, n, v.x, v.y - z, v.f);
  if (v.a === 'nap' && v.t > 1.2) for (let i = 0; i < 2; i++) { const q = (v.t * 0.5 + i * 0.5) % 1; ctx.globalAlpha = Math.sin(q * Math.PI); pixelText(ctx, 'Z', v.x + 8 + q * 5, v.y - 14 - q * 11, '#c9c2f0'); ctx.globalAlpha = 1; }
}
export function petShadow(ctx, v) { const w = PETS[v.k].cell * 0.17; ctx.globalAlpha = 0.3; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(Math.round(v.x), Math.round(v.y), w, w * 0.4, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }

G.titlePet = (ctx, x, y, t, a, kind, walk = 26) => { // on the title screen, beside your knight: it looks out over the valley, potters about, hops
  const q = kind ? { k: kind } : activePet(); if (!q || !PETS[q.k] || !ART[q.k]) return; const P = PETS[q.k], u = t % 13, go = (s, l) => clamp((u - s) / l, 0, 1), w = Math.round(P.cell * 0.2);
  const v = { k: q.k, t: u, t0: t, a: 'idle', f: u > 4.5 && u < 7.5 ? 1 : -1 }; x += Math.round((P.cell - 48) * (walk ? 0.4 : -0.06) + (go(4.5, 1) - go(7.5, 1)) * walk);
  if (walk && (u > 4.5 && u < 5.5 || u > 7.5 && u < 8.5)) v.a = 'move'; else if (u > 10 && u < 11.4) { v.a = 'happy'; v.t = u - 10; }
  const [row, n, z] = petLook(v); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(6,4,20,.5)'; for (let j = -2; j <= 2; j++) { const l = Math.round(w * Math.sqrt(1 - (j / 3) ** 2)); ctx.fillRect(x - l, y + j, l * 2, 1); }
  paintPet(ctx, q.k, row, n, x, y - Math.round(z), v.f, 1); ctx.globalAlpha = 1;
};

// ---------------- your pet, each frame (only in your own browser)
const me = { lvl: null, cd: 0, t: 0, act: null, target: null, look: 0, idle: 0, hits: 0, dummy: 0, stuck: 0, lost: 0, on: false, v: 0, turn: 0, out: 0, spot: null, kv: 0, still: 1, weave: 0, fuss: 0, slip: false }; // what it's thinking (stays here)
let later = []; // blows on their way: { t, go }
const ASLEEP = new Set(['sleep', 'perch', 'under', 'surface', 'hide', 'hidden', 'dormant']);
const canHit = e => !e.dead && !e.hidden && !e.prop && e.kind !== 'spar' && e.kind !== 'crack' && !ASLEEP.has(e.state) && !(e.alpha < 0.05);
const FAR = new Set(['archer', 'spitter', 'priest', 'witch', 'geomancer', 'banshee', 'shaman', 'caster', 'slinger', 'mage']);
const swift = () => 1 + (treeStats().petHaste || 0);
const set = (p, a) => { if (p.a !== a) { p.a = a; p.n++; } };
export function updatePets(dt) {
  const k = G.me, q = activePet(); G.petsMet = Object.keys(G.pets.met).length;
  if (!q || !G.level) { if (k?.pet) k.pet = null; later = []; return; }
  let p = k.pet;
  if (!p || p.id !== q.id || me.lvl !== G.level) { const [x, y] = beside(k, PETS[q.k], [32, 38, 26, 44], k.x - 30 * (k.face || 1), k.y) || [k.x, k.y]; p = k.pet = { id: q.id, k: q.k, x, y, f: k.x < x ? -1 : 1, a: 'idle', n: 0, s: null, sn: 0 }; me.lvl = G.level; me.on = false; me.spot = null; me.stuck = me.lost = me.out = me.v = 0; me.act = me.target = null; later = []; me.cd = 0.6; me.idle = 0; }
  p.nm = q.nm || ''; const P = PETS[p.k];
  for (const l of later) l.t -= dt; const due = later.filter(l => l.t <= 0); if (due.length) { later = later.filter(l => l.t > 0); for (const l of due) l.go(); }
  me.cd -= dt * swift(); me.t += dt;
  for (const e of G.enemies) if (e.prop && e.wobble > 0.15 && (e.kind === 'dummy' || e.kind === 'cartdummy' || e.kind === 'target') && dist(e.x, e.y, k.x, k.y) < 200) { me.dummy = 1.5; me.dumb = e; }
  me.dummy -= dt;
  footsteps(k, dt);
  const shut = zoneAt(k.x, k.y), out = shut?.locked && !k.dead && (!within(p, shut) || !free(p.x, p.y, 3, true)); // the doors closed between you: it slips in after you
  if (out) { me.act = me.target = null; me.look = 0; later = []; if ((me.out += dt) > 1.2 || !thread(p, k, 270, dt)) blink(p, P, k, shut); return; } me.out = 0;
  if (me.act) { act(p, P, dt); return; }
  if (p.a === 'happy') { if (me.t < 1.3) return; set(p, 'idle'); }

  const far = dist(p.x, p.y, k.x, k.y);
  me.lost = far < 120 || clearLine(p.x, p.y, k.x, k.y, true) ? 0 : me.lost + dt; // (lost: walls between you)
  if (far > 300 || me.lost > 1.8 || (me.stuck > 1.2 && far > 70)) { me.target = null; if (blink(p, P, k)) return; }
  if ((me.look -= dt) <= 0) { me.look = 0.25; me.target = k.dead ? null : pick(p, P, k); }
  const e = me.target;
  if (e && !e.dead && !k.dead) {
    me.idle = 0; const gap = groundGap(e, p.x, p.y), sees = clearLine(p.x, p.y, e.x, e.y);
    const want = P.range ? P.range * 0.85 : P.lunge * 0.8;
    if (me.cd <= 0 && gap < (P.range || P.lunge) && sees) { start(p, P, e); return; }
    if (gap > want || !sees) go(p, P, e.x, e.y, P.sp, dt); // closer
    else if (gap < want * 0.55 && me.cd > 0.25 && open(p.x, p.y, p.x + Math.sign(p.x - e.x) * 7, p.y + Math.sign(p.y - e.y) * 5)) go(p, P, p.x * 2 - e.x, p.y * 2 - e.y, P.sp * 0.55, dt, e); // and a step back while it catches its breath
    else { set(p, 'idle'); face(p, e.x - p.x, dt, 0.12); }
    me.on = false; me.spot = null; return;
  }
  follow(p, P, k, far, dt);
}
const within = (p, m) => p.x > m.px0 + 3 && p.x < m.px1 - 3 && p.y > m.py0 + 3 && p.y < m.py1 - 2;
const extra = P => (P.cell - 48) * 0.4; // (big ones need more room)
// Nothing to fight. While you walk it trails along a good way behind, at your pace, by its own way. When you stop it comes over
// and settles down next to you. Which way you look makes no difference to it (that goes with your mouse), and if you
// walk back past it, it just waits until you're ahead again.
function follow(p, P, k, far, dt) {
  const gap = 48 + extra(P); let want = 0, to = null;
  if (me.still < 0.22) { me.spot = null; me.fuss = 0; me.idle = 0; if (far > gap + 9) me.on = true; else if (far < gap - 6) me.on = false; if (me.on) want = clamp(me.kv + (far - gap) * 3.5, 40, Math.max(P.sp, 240)); }
  else {
    me.on = false; if (p.a === 'nap') { if (far > gap + 9) set(p, 'idle'); else return; }
    if (!me.spot || (far > gap + 30 && !me.slip)) { if (!me.spot) me.fuss = 0; me.slip = false; me.spot = settle(p, P, k, far); } to = me.spot; const d = to ? dist(p.x, p.y, ...to) : 0;
    if (d > 2.5 && !(me.stuck > 0.3 && far < gap)) want = clamp(d * 5, 45, far > gap + 20 ? Math.max(P.sp, 240) : 125);
  }
  if (to && want && (me.fuss += dt) > 1.6) { if (far > gap + 25) { if (me.fuss > 3 && blink(p, P, k)) return; } else if (far > 15) { me.spot = [p.x, p.y]; want = 0; } } // (good enough where it is)
  me.v = want ? me.v + (want - me.v) * (1 - Math.exp(-dt * 11)) : 0;
  if (!want) { set(p, 'idle'); me.stuck = 0; face(p, k.x - p.x, dt, 0.3, 9); if (me.still > 0.3) me.idle += dt; if (me.idle > 9) set(p, 'nap'); return; }
  const v = Math.max(me.v, 30); let x = to ? to[0] : k.x, y = to ? to[1] : k.y;
  if (!open(p.x, p.y, x, y)) { // its own way: the furthest of your footsteps it can walk straight to, else around the rocks
    if (to && (me.slip ||= far < 10)) { const l = dist(p.x, p.y, x, y) || 1, m = Math.min(l, v * dt); face(p, x - p.x, dt); p.x += (x - p.x) / l * m; p.y += (y - p.y) / l * m; set(p, 'move'); return; } // (squeezed in with you against a rock: a step aside)
    let s = null, n = -1, b = 40; steps.forEach((q, i) => { const l = dist(p.x, p.y, ...q); if (l <= b) { b = l; n = i; } });
    for (let i = steps.length - 1; i > n && !s; i--) { const l = dist(p.x, p.y, ...steps[i]); if (l > 4 && l < 170 && open(p.x, p.y, steps[i][0], steps[i][1])) s = steps[i]; }
    if (!s && n >= 0) me.weave = Math.max(me.weave, 0.15); // (never back the way it came: squeeze through where you did)
    if (me.stuck > 0.25 || me.weave > 0) { me.weave = me.stuck > 0.25 ? 0.4 : me.weave - dt; if (thread(p, k, v, dt)) { me.stuck = 0; return; } }
    if (s) [x, y] = s;
  }
  go(p, P, x, y, v, dt);
}
// Exactly in your footsteps, whatever is in the way (you came through there, so it can): through a closing door, or off a corner. It joins your trail where nothing stands in between, if it can.
function thread(p, k, sp, dt) {
  let n = -1, b = 110; for (const clear of [true, false]) { if (n < 0) for (let i = 0; i < steps.length; i++) { const l = dist(p.x, p.y, ...steps[i]); if (l <= b && (!clear || l < 1 || open(p.x, p.y, steps[i][0], steps[i][1], false, 2))) { b = l; n = i; } } } if (n < 0) return false;
  const s = b > 7 ? steps[n] : steps[n + 1] || [k.x, k.y], dx = s[0] - p.x, dy = s[1] - p.y, l = Math.hypot(dx, dy) || 1, m = Math.min(l, sp * dt); p.x += dx / l * m; p.y += dy / l * m; face(p, dx, dt); set(p, 'move'); return true;
}
// Is there room for a pet to stand here: no wall, no furniture, no crate, no monster, nobody else?
function roomy(x, y, P, k) {
  const L = G.level; if (!free(x, y, 6) || (!P.fly && L.deepT?.[Math.floor(y / 16) * L.cols + Math.floor(x / 16)])) return false;
  for (const e of G.enemies) if (!e.dead && dist(e.x, e.y, x, y) < e.r + 8) return false;
  for (const t of L.things) if (t.x != null && !t.flat && !t.under && t.kind !== 'ranch' && dist(t.x, t.y, x, y) < 13) return false;
  for (const o of G.knights) if (o !== k && !o.dead && dist(o.x, o.y, x, y) < 16) return false;
  return true;
}
// An open spot near you at one of these distances, on the side of (x, y) if it can be. m: it has to be in this room.
function beside(k, P, ds, x, y, m) {
  const a0 = Math.atan2(y - k.y, x - k.x), n = extra(P) * 0.8;
  for (const d of ds) for (let i = 0; i < 16; i++) { const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU / 16, X = k.x + Math.cos(a) * (d + n), Y = k.y + Math.sin(a) * (d + n); if ((!m || within({ x: X, y: Y }, m)) && roomy(X, Y, P, k) && open(k.x, k.y, X, Y, true)) return [X, Y]; }
  for (let i = steps.length - 1; i >= 0; i--) { const [X, Y] = steps[i], d = dist(X, Y, k.x, k.y); if (d > 24 && d < 90 && (!m || within({ x: X, y: Y }, m)) && roomy(X, Y, P, k)) return [X, Y]; }
  return null;
}
// Where to wait while you stand still: next to you, on the side it comes from (not in front of you or behind you, where one hides the other)
function settle(p, P, k, far) {
  const R = 27 + extra(P) * 0.8; if (far > R - 6 && far < R + 9 && Math.abs(p.x - k.x) > R * 0.6 && roomy(p.x, p.y, P, k)) return [p.x, p.y];
  let best = null, bs = 1e9;
  for (const d of [R, R + 8, R - 5]) for (let i = 0; i < 16; i++) {
    const a = i * TAU / 16, x = k.x + Math.cos(a) * d, y = k.y + Math.sin(a) * d; let s = dist(p.x, p.y, x, y) + Math.abs(Math.sin(a)) ** 2 * 26 + Math.abs(d - R); if (s >= bs) continue;
    const l = clamp(((k.x - p.x) * (x - p.x) + (k.y - p.y) * (y - p.y)) / (dist(p.x, p.y, x, y) ** 2 || 1), 0, 1); if (far > 14 && dist(p.x + (x - p.x) * l, p.y + (y - p.y) * l, k.x, k.y) < 13) s += 45; // (not straight through you)
    if (s < bs && roomy(x, y, P, k) && open(k.x, k.y, x, y, true)) { bs = s; best = [x, y]; }
  }
  if (best) return best;
  for (let i = steps.length - 1; i >= 0; i--) { const d = dist(...steps[i], k.x, k.y); if (d > 22 && d < 60) return steps[i]; } return far > 14 ? [p.x, p.y] : null;
}
function blink(p, P, k, m) { // far behind, with no way to you: it turns up a little way off and walks the rest
  const at = beside(k, P, [50, 42, 58, 34, 27], p.x, p.y, m); if (!at) return false;
  poof(p); [p.x, p.y] = at; p.f = k.x > p.x ? 1 : -1; set(p, 'idle'); me.stuck = me.lost = me.out = me.v = me.idle = me.fuss = 0; me.on = false; me.spot = null; poof(p); return true;
}
function face(p, dx, dt, after = 0.09, least = 0) { // it turns round once it means it, not at every wobble
  const s = Math.sign(dx); if (!s || s === p.f || Math.abs(dx) <= least) { me.turn = 0; return; } if ((me.turn += dt) > after) { p.f = s; me.turn = 0; }
}
const poof = p => quietly(() => dust(p.x, p.y, 5, '#8a83a0'));
// Room enough for it to go straight from one spot to the other (flying ones too: they fly low, so lampposts and pillars are in their way; air: only walls count; not just a thin line of sight, which would catch it on corners)
function open(ax, ay, bx, by, air = false, r = 4.5) { const n = Math.ceil(dist(ax, ay, bx, by) / 5); for (let i = 1; i <= n; i++) if (!free(ax + (bx - ax) * i / n, ay + (by - ay) * i / n, r, air)) return false; return true; }
// Where you've walked: the way after you through halls and doorways, however they turn
let steps = [], stepsL = null, was = [0, 0];
function footsteps(k, dt) {
  const m = dist(was[0], was[1], k.x, k.y), v = m > 60 ? 0 : m / Math.max(dt, 0.001); if (stepsL !== G.level || m > 60) { steps = []; stepsL = G.level; } was = [k.x, k.y];
  me.kv += (Math.min(v, 170) - me.kv) * (1 - Math.exp(-dt * 12)); me.still = v < 12 ? me.still + dt : 0; // how fast you're going, how long you've stood still
  const l = steps[steps.length - 1]; if (!l || dist(...l, k.x, k.y) > 6) { steps.push([k.x, k.y]); if (steps.length > 90) steps.shift(); }
}
function go(p, P, x, y, sp, dt, from) {
  const ox = p.x, oy = p.y; let dx = x - p.x, dy = y - p.y;
  if (!from && !open(p.x, p.y, x, y)) {
    const w = wayAround(p.x, p.y, x, y); if (w) { dx = w.x; dy = w.y; }
  }
  const o = { x: p.x, y: p.y, r: 4, strafe: (p.id % 2) ? 1 : -1 }, l = Math.hypot(dx, dy) || 1, s = Math.min(sp, from ? 1e9 : Math.hypot(x - p.x, y - p.y) / dt);
  steer(o, dx, dy, s, dt);
  p.x = o.x; p.y = o.y; const m = Math.hypot(p.x - ox, p.y - oy); me.stuck = m < s * dt * 0.25 ? me.stuck + dt : 0;
  face(p, from ? from.x - p.x : p.x - ox, dt, 0.09, from ? 2 : 12 * dt);
  set(p, 'move');
}
// Whom to go for. Everybody has their own idea of a good target.
function pick(p, P, k) {
  const z = zoneAt(k.x, k.y); let best = null, bs = 1e9;
  for (const e of G.enemies) {
    if (!canHit(e)) continue; const dk = dist(e.x, e.y, k.x, k.y); if (dk > 210 || zoneAt(e.x, e.y) !== z) continue;
    if (!clearLine(p.x, p.y, e.x, e.y) && !wayAround(p.x, p.y, e.x, e.y)) continue;
    let s = dist(e.x, e.y, p.x, p.y) + (e === me.target ? -30 : 0);
    if (P.hunt === 'weak') s += e.hp * 0.9; else if (P.hunt === 'strong') s -= Math.min(400, e.hp) * 0.5; else if (P.hunt === 'guard') s = dk + s * 0.2;
    else if (P.hunt === 'archer') s -= FAR.has(e.kind) || (e.kind || '').includes('arch') ? 140 : 0; else if (P.hunt === 'crowd') for (const o of G.enemies) if (o !== e && canHit(o) && dist(o.x, o.y, e.x, e.y) < 44) s -= 28;
    if (s < bs) { bs = s; best = e; }
  }
  if (!best && me.dummy > 0 && me.dumb && !me.dumb.dead) return me.dumb;
  return best;
}

// ---------------- attacking
// What a knight with your weapon deals per second, more or less (so a pet keeps up with you all game long).
const PACE = [36, 50, 63, 85, 115];
export const petDps = () => { const w = weapon(), r = w.key === 'fist' ? 0 : rarityOf(w.key) || 0; return PACE[r] * SHARE[PETS[G.me.pet.k].r] * (1 + (treeStats().petDmg || 0)); };
function start(p, P, e) {
  p.f = e.x > p.x ? 1 : -1; set(p, 'idle'); set(p, 'atk'); me.cd = P.cyc;
  me.act = { t: 0, e, x: p.x, y: p.y, hit: false, tx: e.x, ty: e.y };
}
function act(p, P, dt) {
  const A = me.act, e = A.e, hitT = P.hit / FPS.atk; A.t += dt * Math.min(1.4, swift());
  if (P.lunge && !A.hit) { // follows them until it lands
    const s = P.from / FPS.atk, u = clamp((A.t - s) / ((P.dig ? P.dig / FPS.atk : hitT) - s), 0, 1), d = dist(A.x, A.y, e.x, e.y) || 1, stop = P.through ? -e.r - 8 : P.area > 25 ? e.r + 12 : e.r + 5, q = Math.max(0, d - stop) / d;
    if (!e.dead) { A.tx = A.x + (e.x - A.x) * q; A.ty = A.y + (e.y - A.y) * q + 1; }
    const v = u * u * (3 - 2 * u), nx = A.x + (A.tx - A.x) * v, ny = A.y + (A.ty - A.y) * v; if (!A.stop && (open(p.x, p.y, nx, ny, false, 3) || !free(p.x, p.y, 3))) { p.x = nx; p.y = ny; } else A.stop = true; // (something solid in the way: it stops there, not on the other side)
  }
  if (!A.hit && A.t >= hitT) { A.hit = true; land(p, P, e); }
  if (A.t >= 9 / FPS.atk) { me.act = null; set(p, 'idle'); }
}
const STAR = 0.32, coinT = (a, b) => Math.max(0.09, dist(a.x, a.y, b.x, b.y) / 260); // seconds a star falls, a coin flies
const chain = (e, more, reach) => { const hits = [e]; for (let i = 0; i < more; i++) { const l = hits[hits.length - 1], n = G.enemies.filter(o => canHit(o) && !hits.includes(o) && dist(o.x, o.y, l.x, l.y) < reach).sort((a, b) => dist(a.x, a.y, l.x, l.y) - dist(b.x, b.y, l.x, l.y))[0]; if (!n) break; hits.push(n); } return hits; };
const near = (x, y, r) => G.enemies.filter(e => (canHit(e) || (e === me.dumb && me.dummy > 0)) && groundGap(e, x, y) < r);
function land(p, P, e) {
  const T = treeStats(), each = petDps() * (P.cyc + 0.3), blow = (o, m, x) => hit(o, each * m, p, x);
  const shoot = (kind, ...a) => { p.s = [kind, ...a]; p.sn++; };
  const wait = (t, go) => later.push({ t, go });
  if (T.petTwice && ++me.hits % 4 === 0) wait(0.16, () => { if (!e.dead) { shoot('claw', e.nid); blow(e, 0.5); } }); // Feral
  switch (P.shot) {
    case 'fire': { const t = dist(p.x, p.y, e.x, e.y) / 230; shoot('fire', e.nid, t); wait(t, () => { if (!e.dead) blow(e, 0.85, { burn: 1.5 }); }); return; }
    case 'shard': { const t = dist(p.x, p.y, e.x, e.y) / 300; shoot('shard', e.nid, t); for (let i = 0; i < 3; i++) wait(t + i * 0.07, () => { if (!e.dead) blow(e, 0.34); }); return; }
    case 'bubble': { const t = dist(p.x, p.y, e.x, e.y) / 150; shoot('bubble', e.nid, t); wait(t, () => { for (const o of near(e.x, e.y, 14)) blow(o, o === e ? 0.9 : 0.4, { kb: 200, chill: 0.8 }); }); return; }
    case 'spore': { const x = e.x, y = e.y, t = 0.55; shoot('spore', Math.round(x), Math.round(y), t); wait(t, () => { for (const o of near(x, y, 24)) blow(o, 0.55, { poison: 2.2 }); }); return; }
    case 'bolt': { // jumps from one to the next
      const hits = chain(e, 3, 75);
      shoot('bolt', ...hits.map(o => o.nid)); hits.forEach((o, i) => blow(o, [0.85, 0.4, 0.3, 0.2][i])); return;
    }
    case 'tongue': { shoot('tongue', e.nid); wait(0.1, () => { if (!e.dead) blow(e, 1, { kb: 150, pull: dist(p.x, p.y, e.x, e.y) > 34 }); }); return; }
    case 'coin': { // stolen, and thrown: it bounces from one to the next
      const hits = chain(e, 2, 80), at = [p, ...hits]; let t = 0; shoot('coin', ...hits.map(o => o.nid)); hits.forEach((o, i) => { t += coinT(at[i], o); wait(t, () => { if (!o.dead) blow(o, [0.8, 0.45, 0.35][i]); }); }); return;
    }
    case 'feather': { const hits = [e, e, ...G.enemies.filter(o => o !== e && canHit(o) && dist(o.x, o.y, e.x, e.y) < 80).slice(0, 2)]; shoot('feather', ...hits.map(o => o.nid)); hits.forEach((o, i) => wait(dist(p.x, p.y, o.x, o.y) / 260 + i * 0.06, () => { if (!o.dead) blow(o, i < 2 ? 0.42 : 0.35, { kb: 90 }); })); return; }
    case 'stars': { // they come down on whoever is there
      const all = [e, ...G.enemies.filter(o => o !== e && canHit(o) && dist(o.x, o.y, e.x, e.y) < 75).slice(0, 3)], hits = Array.from({ length: 5 }, (_, i) => all[i % all.length]); shoot('stars', ...hits.map(o => o.nid));
      hits.forEach((o, i) => wait(STAR + i * 0.12, () => { for (const q of near(o.x, o.y, 11)) blow(q, q === o ? 0.17 : 0.09); })); return;
    }
    case 'tentacle': {
      const hits = [e, ...G.enemies.filter(o => o !== e && canHit(o) && dist(o.x, o.y, e.x, e.y) < 70).slice(0, 2)];
      shoot('tentacle', ...hits.map(o => o.nid)); wait(0.2, () => hits.forEach((o, i) => { if (!o.dead) blow(o, i ? 0.5 : 0.75, { kb: 140 }); })); return;
    }
  }
  if (P.bites) { // a head for each of them, or all three for one
    const all = [e, ...near(p.x, p.y, 34).filter(o => o !== e)].filter(o => !o.dead && groundGap(o, p.x, p.y) < 34); if (!all.length) return;
    const hits = Array.from({ length: P.bites }, (_, i) => all[i % all.length]); shoot('bites', ...hits.map(o => o.nid)); hits.forEach((o, i) => wait(i * 0.09, () => { if (!o.dead) blow(o, 0.3, { burn: 1 }); })); return;
  }
  if (P.shock) { const all = near(p.x, p.y, P.area); shoot('shock', ...all.slice(0, 6).map(o => o.nid)); for (const o of all) blow(o, 0.62, { kb: 80 }); return; }
  const all = P.area ? near(p.x, p.y, P.area) : e.dead || groundGap(e, p.x, p.y) > 22 ? [] : [e]; if (P.area && !e.dead && !all.includes(e) && groundGap(e, p.x, p.y) < P.area + 12) all.push(e);
  shoot(P.slam ? 'stomp' : P.blaze ? 'blaze' : P.area ? 'splat' : 'claw', P.area ? Math.round(p.x) : e.nid, Math.round(p.y));
  for (const o of all) blow(o, P.area ? (P.r === 3 ? 0.58 : P.r ? 0.75 : 0.95) : 1, { kb: P.slam || 70, chill: P.el === 'frost' ? 2 : 0, burn: P.blaze ? 1.5 : 0 });
  if (P.blaze) { const x = p.x, y = p.y; for (let i = 1; i < 5; i++) wait(i * 0.45, () => { for (const o of near(x, y, 18)) blow(o, 0.1); }); }
}
const WILD = [{ burn: 2 }, { chill: 1.5 }, { poison: 2 }];
function hit(e, n, p, x = {}) {
  const T = treeStats(), crit = Math.random() < 0.08 + (T.petCrit || 0); n = Math.max(1, Math.round(n * rand(0.9, 1.1) * (crit ? 1.6 : 1)));
  if (T.petWild && Math.random() < T.petWild) x = { ...x, ...WILD[Math.floor(Math.random() * 3)] };
  const dx = e.x - p.x, dy = e.y - p.y, l = (Math.hypot(dx, dy) || 1) * (x.pull ? -1 : 1), m = [n, Math.round(dx / l * 100) / 100, Math.round(dy / l * 100) / 100, x.kb || 40, crit ? 1 : 0, x.burn || 0, x.chill || 0, x.poison || 0];
  if (isClient()) toHost(['pet', e.nid, m]); else petHit(e, m);
}
export function petHit(e, m) { // (host)
  if (!e || (e.dead && e.kind !== 'spar') || e.kind === 'spar') return; const [n, dx, dy, kb, crit, b, c, po] = m.map(v => +v || 0);
  G.petBlow = true; try { e.hurt(clamp(n, 1, 150), dx, dy, Math.min(240, kb), false); } finally { G.petBlow = false; } if (crit) spark(e.x, e.y, 10, '#ffe066', 6, 110);
  if (e.dead || e.prop) return; if (b) burn(e, Math.min(3, b)); if (c) chill(e, Math.min(3, c)); if (po) poison(e, Math.min(3, po));
}
G.netPet = (k, nid, m) => { const e = G.enemies.find(o => o.nid === nid); if (e) ctxRun(k, () => petHit(e, m), { diff: true }); };

// ---------------- talents that do something now and then (host, for every knight)
export function hostPets(dt) {
  for (const k of G.knights.length ? G.knights : [G.me]) if (k && k.petWas !== (k.pet?.k || '')) { k.petWas = k.pet?.k || ''; ctxRun(k, () => k.refreshStats?.()); } // (healing and the like are worked out ahead of time)
  if (!G.depth) return;
  for (const k of G.knights.length ? G.knights : [G.me]) {
    const T = TALENTS[k.pet?.k]; if (!T || k.dead) continue; const s = side.get(k) || {}; side.set(k, s);
    if (T.guard && (s.g = (s.g ?? 3) - dt) <= 0) { s.g = T.every; ctxRun(k, () => { const n = Math.round(T.guard * talentUp()); if ((k.guard || 0) < n) { k.guard = n; ring(k.x, k.y, '#c9c2f0', 3, 18, 0.3); } }); }
    if (k.hp < k.maxHp * 0.3 && s.saved !== G.seed) ctxRun(k, () => { if (!treeStats().petSave) return; s.saved = G.seed; k.heal(k.maxHp * treeStats().petSave); sfx.heal(); ring(k.x, k.y, '#ff8ab0', 3, 26, 0.4); }); // Devoted
  }
}
const side = new WeakMap();
G.onRoomClear = () => { for (const k of G.knights.length ? G.knights : [G.me]) { const T = TALENTS[k.pet?.k]; if (T?.heal && !k.dead) ctxRun(k, () => { if (k.hp < k.maxHp) { k.heal(T.heal * talentUp()); ring(k.x, k.y, '#7dff9a', 3, 20, 0.3); } }); } };
G.petRevive = k => { // the Phoenix: once a run
  const T = TALENTS[k.pet?.k]; if (!T?.revive || k.phxRun === (G.run?.start ?? -1)) return false; k.phxRun = G.run?.start ?? -1;
  k.hp = Math.round(k.maxHp * Math.min(0.7, T.revive * talentUp())); k.iframes = 1.5; ring(k.x, k.y, '#ffd34a', 5, 54, 0.5); spark(k.x, k.y, 10, '#ff9a3c', 26, 150, 0.8); sfx.fire(); addText(k.x, k.y - 34, 'REBIRTH', '#ffd34a', true); return true;
};
G.petLoot = () => { for (const k of G.knights.length ? G.knights : [G.me]) if (TALENTS[k.pet?.k]?.loot && Math.random() < ctxRun(k, () => TALENTS[k.pet.k].loot * talentUp())) return true; return false; };

// ---------------- drawing everybody's pets and what they throw
const seen = new Map(); let shots = [], drawnT = 0;
export function quietly(fn) { // (every browser draws these itself: don't send the sparks and sounds to the others too)
  tagNew(NET.myKid, true); const m = G.fxMute, q = G.ctxQuiet; G.fxMute = true; G.ctxQuiet = true; try { fn(); } finally { G.fxMute = m; G.ctxQuiet = q; if (online()) tagNew(NET.myKid, false); else for (const a of ['particles', 'rings', 'texts', 'fxs']) for (const o of G[a]) o._s ??= 1; }
}
const foe = nid => G.enemies.find(e => e.nid === nid);
export function petViews(dt) {
  const out = [];
  for (const k of G.knights.length ? G.knights : [G.me]) {
    const p = k?.pet; if (!p || !PETS[p.k]) { seen.delete(k); continue; }
    let v = seen.get(k); if (!v || v.k !== p.k || dist(v.x, v.y, p.x, p.y) > 90) seen.set(k, v = { k: p.k, x: p.x, y: p.y, t: 0, n: p.n, a: p.a, sn: p.sn, t0: rand(0, 9) });
    const own = k === G.me, q = own ? 1 : 1 - Math.exp(-dt * 16), ox = v.x, oy = v.y; v.x += (p.x - v.x) * q; v.y += (p.y - v.y) * q; v.f = p.f; v.t += dt * (p.a === 'atk' && own ? Math.min(1.4, swift()) : 1); v.t0 += dt; v.own = own; v.p = p; v.nm = p.nm;
    if (v.n !== p.n || v.a !== p.a) { v.n = p.n; v.a = p.a; v.t = 0; if (p.a === 'happy') quietly(() => hearts(v)); if (p.a === 'atk' && PETS[p.k].sound && on(v)) quietly(() => sfx[PETS[p.k].sound]?.()); }
    if (dt > 0 && dist(ox, oy, v.x, v.y) < 13) { const m = 1 - Math.exp(-dt * 18); v.vx = (v.vx || 0) + ((v.x - ox) / dt - (v.vx || 0)) * m; v.vy = (v.vy || 0) + ((v.y - oy) / dt - (v.vy || 0)) * m; heading(v, v.vx, v.vy, dt); }
    if (v.sn !== p.sn) { v.sn = p.sn; if (p.s) quietly(() => show(v, p.s)); }
    out.push(v);
  }
  return out;
}
const on = v => v.x > G.cam.x - 40 && v.x < G.cam.x + W + 40 && v.y > G.cam.y - 40 && v.y < G.cam.y + H + 60;
export const hearts = v => { sfx.chime?.(); for (let i = 0; i < 5; i++) shots.push({ kind: 'heart', t: -i * 0.13, life: 0.9, x: v.x + rand(-9, 9), y: v.y + 1, z: 14 + rand(0, 6) }); };
function show(v, s) {
  const [kind, a, b, c] = s, P = PETS[v.k], mx = v.x + v.f * P.cell * 0.2, my = v.y - P.fly - P.cell * 0.26, e = typeof a === 'number' ? foe(a) : null;
  if (kind === 'fire' || kind === 'bubble' || kind === 'shard') { if (!e) return; for (let i = 0; i < (kind === 'shard' ? 3 : 1); i++) shots.push({ kind, t: -i * 0.07, life: b, x: mx, y: v.y, z: v.y - my, e, i, tx: e.x, ty: e.y, tz: e.h / 2 }); sfx[{ fire: 'fire', bubble: 'bubble', shard: 'crystal' }[kind]]?.(); }
  else if (kind === 'spore') { shots.push({ kind, t: 0, life: c, x: v.x, y: v.y, z: 22, tx: a, ty: b, tz: 0 }); sfx.bubble(); }
  else if (kind === 'bolt') { const pts = s.slice(1).map(foe).filter(Boolean); if (!pts.length) return; const path = [[mx + v.f * 6, my - 2], ...pts.map(o => [o.x, o.y - (o.z || 0) - o.h / 2])]; shots.push({ kind, t: 0, life: 0.28, path, y: Math.max(v.y, ...pts.map(o => o.y)) + 1 }); for (const o of pts) playFx('hit', o.x, o.y - o.h / 2, ELEMENTS.frost, { life: 0.25, s: 0.5 }); sfx.zap(); }
  else if (kind === 'tentacle') { for (const n of s.slice(1)) { const o = foe(n); if (o) shots.push({ kind, t: 0, life: 0.62, x: o.x + (o.r + 4) * (o.nid % 2 ? 1 : -1), y: o.y + 2, f: o.nid % 2 ? -1 : 1, big: Math.min(1.5, 0.8 + o.r / 20) }); } sfx.whoosh(); }
  else if (kind === 'stomp') { ring(a, b, '#c9c2f0', 4, 34, 0.3); dust(a, b, 12, '#8a83a0'); if (v.own) G.shake = Math.max(G.shake, 1.2); }
  else if (kind === 'splat') { const c = P.tint || '#8fe06a'; ring(a, b, c, 3, 17, 0.22); spark(a, b, 2, c, 8, 70); }
  else if (kind === 'tongue') { if (!e) return; shots.push({ kind, t: 0, life: 0.3, v, e, y: v.y + 1 }); sfx.bubble(); }
  else if (kind === 'coin') { let at = { x: v.x, y: v.y, z: v.y - my }, t = 0; for (const o of s.slice(1).map(foe)) { if (!o) break; const n = { x: o.x, y: o.y, z: (o.z || 0) + o.h / 2 }, l = coinT(at, n); shots.push({ kind, t: -t, life: l, x: at.x, y: at.y, z: at.z, e: o, tx: n.x, ty: n.y, tz: n.z }); t += l; at = n; } sfx.coin(); }
  else if (kind === 'feather') { s.slice(1).map(foe).forEach((o, i) => { if (o) shots.push({ kind, i, t: -i * 0.06, life: Math.max(0.08, dist(v.x, v.y, o.x, o.y) / 260), x: mx, y: v.y, z: v.y - my, e: o, tx: o.x, ty: o.y, tz: o.h / 2 }); }); sfx.whoosh(); }
  else if (kind === 'stars') { s.slice(1).map(foe).forEach((o, i) => { if (o) shots.push({ kind, i, t: -i * 0.12, life: STAR, x: o.x - 34, y: o.y, z: 92, e: o, tx: o.x, ty: o.y, tz: 0 }); }); sfx.chime(); }
  else if (kind === 'shock') { ring(v.x, v.y - 4, '#6fd8f0', 5, 38, 0.3); for (const o of s.slice(1).map(foe)) if (o) { const oy = o.y - (o.z || 0) - o.h / 2; shots.push({ kind: 'bolt', t: 0, life: 0.24, path: [[v.x, my + 3], [o.x, oy]], y: Math.max(v.y, o.y) + 1 }); } sfx.zap(); }
  else if (kind === 'bites') s.slice(1).map(foe).forEach((o, i) => { if (o) shots.push({ kind: 'bite', i, t: -i * 0.09, life: 0.22, e: o, x: o.x, y: o.y + 1, h: (o.z || 0) + o.h / 2 }); });
  else if (kind === 'blaze') { ring(a, b, '#ff9a3c', 3, 22, 0.25); spark(a, b, 4, '#ffd98a', 12, 110); shots.push({ kind, t: 0, life: 1.9, x: a, y: b, spots: Array.from({ length: 6 }, (_, i) => [Math.cos(i * 1.05) * (i ? 11 : 0) + rand(-2, 2), Math.sin(i * 1.05) * (i ? 7 : 0), rand(0, 9), rand(0.7, 1.1)]) }); }
  else if (kind === 'claw' && e) playFx('hit', e.x, e.y - (e.z || 0) - e.h / 2, v.k === 'icewolf' ? ELEMENTS.frost : ELEMENTS.gale, { life: 0.22, s: 0.45 });
}
const HEART = ['.x.x.', 'xxxxx', 'xxxxx', '.xxx.', '..x..'];
function drawHeart(ctx, x, y, a) { ctx.globalAlpha = a; x = Math.round(x) - 2; y = Math.round(y); ctx.fillStyle = '#1b1626'; for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) HEART.forEach((r, m) => [...r].forEach((ch, n) => { if (ch === 'x') ctx.fillRect(x + n + i, y + m + j, 1, 1); })); ctx.fillStyle = '#ff6b9a'; HEART.forEach((r, m) => [...r].forEach((ch, n) => { if (ch === 'x') ctx.fillRect(x + n, y + m, 1, 1); })); ctx.fillStyle = '#ffd0e0'; ctx.fillRect(x + 1, y + 1, 1, 1); ctx.globalAlpha = 1; }
// one of these for each frame, sorted in with everyone else by where it stands
export function petThings(list, vis) {
  const dt = clamp(G.t - drawnT, 0, 0.1); drawnT = G.t;
  const vs = petViews(dt); for (const v of vs) if (vis(v.x, v.y)) list.push({ y: v.y, draw: c => drawPet(c, v) });
  for (const s of shots) {
    s.t += dt; if (s.t < 0) continue; const u = Math.min(1, s.t / s.life);
    if (s.e && !s.e.dead) { s.tx = s.e.x; s.ty = s.e.y; s.tz = (s.e.z || 0) + s.e.h / 2; }
    if (s.tx != null) { s.X = s.x + (s.tx - s.x) * u; s.Y = s.y + (s.ty - s.y) * u; s.Z = s.z + (s.tz - s.z) * u + (s.kind === 'spore' ? Math.sin(u * Math.PI) * 34 : 0); }
    if (u >= 1 && !s.end) { s.end = true; quietly(() => over(s)); }
    list.push({ y: s.Y ?? s.y, draw: c => drawShot(c, s, u) });
  }
  shots = shots.filter(s => s.t < s.life); return vs;
}
function over(s) {
  const x = s.X, y = s.Y, z = s.Z;
  if (s.kind === 'fire') { playFx('hit', x, y - z, ELEMENTS.ember, { life: 0.28, s: 0.6 }); spark(x, y, z, '#ffb36b', 7, 80); }
  if (s.kind === 'shard') spark(x, y, z, '#9fe8ff', 4, 80);
  if (s.kind === 'coin') { spark(x, y, z, '#ffe066', 6, 90); sfx.click(); }
  if (s.kind === 'feather') spark(x, y, z, '#c4e8ff', 4, 80);
  if (s.kind === 'stars') { ring(x, y, '#c9b8ff', 2, 13, 0.22); spark(x, y, 4, s.i % 2 ? '#ffe9a0' : '#c9b8ff', 7, 100); if (!s.i) sfx.crystal(); }
  if (s.kind === 'bite') spark(s.e.x, s.e.y, s.h, '#ffb36b', 4, 90);
  if (s.kind === 'bubble') { ring(x, y - z, '#9fd8ff', 3, 13, 0.2); spark(x, y, z, '#c4f5ff', 8, 80); sfx.bubble(); }
  if (s.kind === 'spore') { ring(x, y, '#86d84a', 4, 24, 0.35); for (let i = 0; i < 16; i++) { const a = rand(0, TAU), r = rand(4, 22); G.particles.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.6, z: rand(1, 9), vx: Math.cos(a) * 12, vy: Math.sin(a) * 6, vz: rand(4, 18), grav: 0, life: rand(0.5, 1), max: 1, color: i % 3 ? '#86d84a' : '#c9a0f0', size: i % 2 ? 2 : 1, _s: 1 }); } }
}
function drawShot(ctx, s, u) {
  if (s.kind === 'heart') { drawHeart(ctx, s.x + Math.sin(s.t * 5 + s.z) * 2, s.y - s.z - u * 18, 1 - u * u); return; }
  if (s.kind === 'bolt') { ctx.globalAlpha = u > 0.6 ? (1 - u) / 0.4 : 1; fxBolt(ctx, s.path, BOLT, u < 0.4 ? 2 : 1); ctx.globalAlpha = 1; return; }
  if (s.kind === 'tentacle') { tentacle(ctx, s, u); return; }
  if (s.kind === 'tongue') { // out, stuck to it, and back
    const v = s.v, x0 = v.x + v.f * 9, y0 = v.y - 9, k = u < 0.35 ? u / 0.35 : 1 - (u - 0.35) / 0.65, x1 = x0 + (s.e.x - x0) * k, y1 = y0 + (s.e.y - s.e.h / 2 - (s.e.z || 0) - y0) * k; pixLine(ctx, x0, y0, x1, y1, '#5a1a34', 4); pixLine(ctx, x0, y0, x1, y1, '#f07a9a', 2);
    ctx.fillStyle = '#5a1a34'; ctx.fillRect(Math.round(x1) - 3, Math.round(y1) - 3, 6, 6); ctx.fillStyle = '#ff9ab8'; ctx.fillRect(Math.round(x1) - 2, Math.round(y1) - 2, 4, 4); return;
  }
  if (s.kind === 'bite') { // two rows of teeth snapping shut
    const X = Math.round(s.e.x + (s.i - 1) * 5), Y = Math.round(s.e.y - s.h), g = Math.round((1 - Math.min(1, u * 2.2)) * 8) + 1; ctx.globalAlpha = u > 0.6 ? (1 - u) / 0.4 : 1;
    for (const d of [-1, 1]) for (let i = -2; i <= 2; i++) { const h = i % 2 ? 3 : 5, x = X + i * 3 - 1, y = d < 0 ? Y - g - 5 : Y + g + 5 - h; ctx.fillStyle = '#7a2416'; ctx.fillRect(x - 1, y - 1, 5, h + 2); ctx.fillStyle = '#ffd98a'; ctx.fillRect(x, y, 3, h); ctx.fillStyle = '#fff6dc'; ctx.fillRect(x, d < 0 ? y : y + h - 2, 2, 2); }
    ctx.globalAlpha = 1; return;
  }
  if (s.kind === 'blaze') { const k = Math.min(1, u * 8, (1 - u) * 4); for (const [a, b, ph, q] of s.spots) flameAt(ctx, s.x + a, s.y + b, 9 * q * k, ELEMENTS.ember, ph); return; }
  const x = s.X, y = s.Y - s.Z, a = Math.atan2(s.ty - s.tz - s.y + s.z, s.tx - s.x);
  if (s.kind === 'fire') fireBolt(ctx, x, y, a, 4, ELEMENTS.ember, s.t * 12);
  else if (s.kind === 'shard') { const o = (s.i - 1) * 5 * Math.sin(u * Math.PI), X = Math.round(x - Math.sin(a) * o), Y = Math.round(y + Math.cos(a) * o); ctx.fillStyle = '#17324a'; ctx.fillRect(X - 2, Y - 2, 5, 5); ctx.fillStyle = '#5fc8f0'; ctx.fillRect(X - 1, Y - 2, 3, 5); ctx.fillRect(X - 2, Y - 1, 5, 3); ctx.fillStyle = '#e8fbff'; ctx.fillRect(X - 1, Y - 1, 2, 2); }
  else if (s.kind === 'bubble') { const X = Math.round(x), Y = Math.round(y + Math.sin(s.t * 9) * 2), r = 5; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const d = Math.hypot(i, j); if (d > r + 0.3) continue; ctx.fillStyle = d > r - 0.8 ? '#e0f8ff' : d > r - 1.8 ? '#6fc0f0' : 'rgba(110,190,240,.35)'; ctx.fillRect(X + i, Y + j, 1, 1); } ctx.fillStyle = '#fff'; ctx.fillRect(X - 2, Y - 3, 2, 1); ctx.fillRect(X - 3, Y - 2, 1, 2); }
  else if (s.kind === 'coin') { const X = Math.round(x), Y = Math.round(y), w = Math.round(Math.abs(Math.cos(s.t * 24)) * 3) + 1; ctx.fillStyle = '#5a3a10'; ctx.fillRect(X - w - 1, Y - 3, w * 2 + 2, 7); ctx.fillRect(X - w, Y - 4, w * 2, 9); ctx.fillStyle = '#ffc93c'; ctx.fillRect(X - w, Y - 3, w * 2, 7); ctx.fillStyle = '#fff2b0'; ctx.fillRect(X - w, Y - 3, Math.max(1, w - 1), 3); }
  else if (s.kind === 'feather') { const c = Math.cos(a), n = Math.sin(a); pixLine(ctx, x - c * 7, y - n * 7, x + c * 5, y + n * 5, '#1d3a5a', 5); pixLine(ctx, x - c * 6, y - n * 6, x + c * 4, y + n * 4, s.i % 2 ? '#fff4dc' : '#8fc8f0', 3); pixLine(ctx, x - c * 6, y - n * 6, x + c * 5, y + n * 5, '#ffffff', 1); }
  else if (s.kind === 'stars') { const X = Math.round(x), Y = Math.round(y), c = s.i % 2 ? '#ffe9a0' : '#c9b8ff'; for (let i = 1; i < 6; i++) { ctx.globalAlpha = 0.6 - i * 0.1; ctx.fillStyle = c; ctx.fillRect(X - i * 3, Y - i * 8, 2, 5); } ctx.globalAlpha = 1; ctx.fillStyle = '#2a1f5a'; ctx.fillRect(X - 5, Y - 2, 11, 5); ctx.fillRect(X - 2, Y - 5, 5, 11); ctx.fillStyle = c; ctx.fillRect(X - 4, Y - 1, 9, 3); ctx.fillRect(X - 1, Y - 4, 3, 9); ctx.fillRect(X - 2, Y - 2, 5, 5); ctx.fillStyle = '#fff'; ctx.fillRect(X - 1, Y - 1, 3, 3); }
  else if (s.kind === 'spore') { const X = Math.round(x), Y = Math.round(y); ctx.fillStyle = '#1b2a16'; ctx.fillRect(X - 3, Y - 2, 7, 5); ctx.fillRect(X - 2, Y - 3, 5, 7); ctx.fillStyle = '#86d84a'; ctx.fillRect(X - 2, Y - 2, 5, 5); ctx.fillStyle = '#d6ffa0'; ctx.fillRect(X - 1, Y - 2, 2, 2); }
}
const BOLT = { dark: '#1d4ad0', mid: '#4aa8ff', light: '#c4ecff' };
function tentacle(ctx, s, u) { // up out of the floor, a wind-up, and a slap
  const up = Math.min(1, u * 3.2) * Math.min(1, (1 - u) * 3.5), slap = clamp((u - 0.22) * 6, 0, 1), n = Math.round(34 * s.big), rim = '#2a1548', dots = [];
  ctx.fillStyle = 'rgba(10,6,20,.55)'; ctx.beginPath(); ctx.ellipse(Math.round(s.x), Math.round(s.y), 8 * s.big, 3.5 * s.big, 0, 0, TAU); ctx.fill();
  let x = s.x, y = s.y;
  for (let i = 0; i < n * up; i++) { const k = i / n, a = -Math.PI / 2 + s.f * ((slap * 2.9 - 0.9 * (1 - slap)) * k * k + Math.sin(k * 5 - u * 9) * 0.28); x += Math.cos(a) * 0.95; y += Math.sin(a) * 0.95; dots.push([Math.round(x), Math.round(y), (1 - k) ** 0.8 * 3.4 * s.big + 0.4, i, a]); }
  const disc = (X, Y, r, c) => { ctx.fillStyle = c; const m = Math.ceil(r); for (let j = -m; j <= m; j++) { const w = Math.floor(Math.sqrt(Math.max(0, r * r - j * j)) + 0.35); if (Math.abs(j) <= r) ctx.fillRect(X - w, Y + j, w * 2 + 1, 1); } };
  for (const [X, Y, r] of dots) disc(X, Y, r + 1.1, rim);
  for (const [X, Y, r] of dots) disc(X, Y, r, '#6c3fb0');
  for (const [X, Y, r, i, a] of dots) { const sx = Math.sin(a) * s.f, cy = -Math.cos(a) * s.f; if (r > 1) { ctx.fillStyle = '#9a6ae0'; ctx.fillRect(Math.round(X + sx * r * 0.6), Math.round(Y + cy * r * 0.6), 1, 1); } if (i % 5 === 2) { ctx.fillStyle = '#7fe8dc'; ctx.fillRect(Math.round(X - sx * r * 0.7), Math.round(Y - cy * r * 0.7), r > 2 ? 2 : 1, r > 2 ? 2 : 1); } }
}
export function petLights(out) {
  for (const v of seen.values()) { const c = PETS[v.k].glow; out.push([v.x, v.y - 8, c ? 46 : 30, 0.5, c || '#cfd8ff', c ? 0.2 : 0.05]); }
  for (const s of shots) if (s.t > 0 && (s.kind === 'fire' || s.kind === 'blaze')) out.push([s.X ?? s.x, (s.Y ?? s.y) - 6, 34, 0.6, '#ff9a3c', 0.25]); else if (s.kind === 'stars') out.push([s.X, s.Y - s.Z, 36, 0.6, '#c9b8ff', 0.3]); else if (s.kind === 'bolt') for (const [x, y] of s.path) out.push([x, y, 40, 0.6, '#4aa8ff', 0.3]);
}

// ---------------- a pat
export function patOwn() { const p = G.me.pet; if (!p) return; me.act = null; me.t = 0; me.idle = 0; p.f = G.me.x > p.x ? 1 : -1; set(p, 'idle'); set(p, 'happy'); }
export function ownNear() { // close enough to pat your own, with nothing going on?
  const p = G.me?.pet, k = G.me; if (!p || k.dead || k.ready || k.moving || me.act || me.target || p.a === 'happy' || p.a === 'atk' || dist(p.x, p.y, k.x, k.y) > 38 + extra(PETS[p.k]) * 0.8) return null;
  if (G.depth && (G.zone?.locked || G.zone?.active)) return null;
  return p;
}
