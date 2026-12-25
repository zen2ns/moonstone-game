// Shared game state, constants and small math helpers.

export let W = 480, H = 270; // how much of the world you see, in game pixels: at least this, a little more when the window has room for it (main.js, resize)
export function setView(w, h) { W = w; H = h; }
export const TAU = Math.PI * 2;

// The area (room or hallway) you're standing in, in world pixels. Kept up to date by world.js.
export const ROOM = { x0: 24, y0: 56, x1: 456, y1: 252 };

export const G = {
  t: 0,
  gold: 0,                  // spent at shops and gambling shrines; lost when you die
  run: null,
  bless: [], sacrificed: 0, // pacts taken at moon altars this run (blessings.js)
  tree: {},                 // the Moonstone skill tree: what you've unlocked (moontree.js)
  knights: [], me: null,     // every knight in the game (multiplayer) and the one this browser controls                // the current crypt run: boss order, start time, kills, gear found
  state: 'title',           // title | play | dead
  paused: false,
  player: null,
  enemies: [], projectiles: [], particles: [], drops: [], texts: [], glyphs: [], afterimages: [], rings: [],
  slashes: [], impacts: [], fxs: [], spells: [],
  shake: 0, hitstop: 0, vignette: 0, kickX: 0, kickY: 0,
  depth: 0,                 // 0 = the Workshop, 1+ = crypt floor number
  // how tough this floor is: 1 on floor 1, 2 on floor 5, 3 on floor 9 (monster HP/damage, loot quality, prices).
  // Deeper dungeons start tougher (dungeons.js tierBase): the Geode Hollows goes from 3 to 5.
  get tier() { return (this.depth ? this.tierBase || 1 : 1) + (Math.max(1, this.depth || 1) - 1) / 4; },
  tierBase: 1,
  level: null, zone: null,  // the current dungeon floor (room.js) and the room/hallway you're in
  cam: { x: 0, y: 0 },      // camera (world pixel at the top-left of the screen)
  mouseS: { x: W / 2, y: H / 2 }, // mouse on screen (G.mouse is the same point in the world)
  onFade: null,
  hpMul: 1, dmgMul: 1, spdMul: 1,
  materials: {}, forgeOpen: false, forge: null,
  items: [], equip: {}, invOpen: false,
  crystal: 'frost',
  mouse: { x: W / 2, y: H / 2 },
  fade: 0, fadeDir: 0,
  floor: null,
};

export const input = {
  keys: new Set(), pressed: new Set(),
  lmb: false, rmb: false, lmbPressed: false, rmbPressed: false,
};
export function consumePressed() { input.pressed.clear(); input.lmbPressed = false; input.rmbPressed = false; }
export const key = (...codes) => codes.some(c => input.keys.has(c));

// Upgrades on an item, added together: { dmg: 0.16, burn: 1.2, ... } (see forge.js).
export const itemOf = slot => G.items.find(i => i.id === G.equip[slot]) || null;
export function upgradeStats(it) {
  const s = {};
  for (const u of it?.upgrades || []) for (const [k, v] of Object.entries(u.stats)) s[k] = (s[k] || 0) + v;
  return s;
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const randi = (a, b) => Math.floor(rand(a, b + 1));
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
export function angDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
export function shake(n) { G.shake = Math.max(G.shake, n); }
export function hitstop(s) { G.hitstop = Math.max(G.hitstop, s); }
