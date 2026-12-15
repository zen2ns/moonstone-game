// Forging materials: five basic ones plus an essence for each element, each in 3 qualities.
// Quality sets how strong (rare) an upgrade made from it is: 0 = Common, 1 = Rare, 2 = Epic, 3 = Legendary.
// A material in your stash is keyed "type#quality", e.g. "metal#1" = Steel.
// (Essences will later be replaced by elemental monster parts.)

import { G } from './state.js';
import { S, makeSprite } from './sprites.js';
import { ELEMENTS } from './skills.js';

// The rarity colors used everywhere (materials, gear, upgrades): gray, blue, purple, orange.
export const TIER_COLOR = ['#a9a9b8', '#4aa8ff', '#b45cff', '#ffa632'];
export const TIER_NAME = ['Common', 'Rare', 'Epic', 'Legendary'];
export const QUALITIES = [0, 1, 2, 3];

// Icons: '.' clear, 'o' outline, other letters from pal.
const BASE = {
  // a cut log: end grain with rings on the left, bark along the side, a little twig
  wood: { names: ['Pine', 'Oak', 'Moonwood', 'Elderwood'], color: '#b07a40', pal: { R: '#f0c98a', r: '#c58a4a', D: '#8a5a34', B: '#8a5a34', b: '#5e3a22', h: '#b07a40', g: '#5fa83a' },
    rows: [
      '..........o..o..',
      '..........oggo..',
      '..ooooooooohoo..',
      '.oRRRoBBBBhBBBo.',
      'oRrrrRobBBBBbBBo',
      'oRrDDrRoBBbBBBbo',
      'oRrDDrRohBBBBBBo',
      'oRrrrRobBBBbBBbo',
      '.oRRRoBBbBBBBBo.',
      '..oooooooooooo..',
    ] },
  // a rough rock with facets and a crack
  stone: { names: ['Rubble', 'Granite', 'Obsidian', 'Starstone'], color: '#8f89a3', pal: { H: '#d6d1e2', S: '#8f89a3', s: '#5e5872', d: '#3d3750' },
    rows: [
      '.....oooo.....',
      '...ooHHHSoo...',
      '..oHHHHSSSSo..',
      '.oHHHSSSSSSso.',
      'oHHSSSdSSSsso.',
      'oHSSSSSdSSssso',
      'oSSSSSdSSSssso',
      'oSSsSSSSSsssdo',
      '.osssSSSssssdo',
      '..oooooooooooo',
    ] },
  // an ingot: shiny top face, darker front with a stamped mark
  metal: { names: ['Iron', 'Steel', 'Moonsteel', 'Sunsteel'], color: '#b8bfd2', pal: { W: '#ffffff', H: '#e4e8f2', M: '#9aa2b8', S: '#6b7288', d: '#4b5163' },
    rows: [
      '...oooooooooo..',
      '..oHWWHHHHHHHo.',
      '.oHHHHHHHHHHHo.',
      'oMMMMMMMMMMMMSo',
      'oMWMMMddMMMMMSo',
      'oMMMMdMMdMMMMSo',
      'oMMMMMddMMMMMSo',
      'oSSSSSSSSSSSSdo',
      '.ooooooooooooo.',
    ] },
  // an animal hide, stretched out flat
  leather: { names: ['Hide', 'Leather', 'Drakeskin', 'Dragonhide'], color: '#b9844e', pal: { L: '#b9844e', l: '#8a5a34', H: '#dba86e' },
    rows: [
      '.o..........o.',
      'oLo.oooooo.oLo',
      'oLLoHHHHHHoLLo',
      '.oLHHLLLLLLLo.',
      '..oHLLLLLLlo..',
      '..oLLLLLLLlo..',
      '..oLLLLLLLlo..',
      '.oLLLLLLLLllo.',
      'oLLoLLLLLLoLlo',
      'oLo.oLLLLo.olo',
      '.o...oooo...o.',
    ] },
  // a spool of thread between two wooden discs, loose end hanging off
  string: { names: ['Twine', 'Silk', 'Moonsilk', 'Starsilk'], color: '#efe6d2', pal: { W: '#c58a4a', w: '#8a5a34', T: '#efe6d2', t: '#b8ae98' },
    rows: [
      '.oooooooooo..',
      'oWWWWWWWWWwo.',
      '.ooooooooooo.',
      '..oTTTTTTto..',
      '..otTTtTTto..',
      '..oTTTTTTtooo',
      '..otTTtTTtTTo',
      '..oTTTTTTtoTo',
      '.ooooooooooTo',
      'oWWWWWWWWWwoo',
      '.oooooooooo..',
    ] },
};
// Essence of each rune element (the element keys match skills.js).
export const ESSENCE_NAME = { ember: 'Fire', frost: 'Ice', storm: 'Lightning', moon: 'Moon', gale: 'Wind', venom: 'Poison', stone: 'Earth' };

// Material TYPES (no quality). MATERIALS.metal.names[1] === 'Steel'.
export const MATERIALS = { ...BASE };
for (const [el, nm] of Object.entries(ESSENCE_NAME)) {
  const c = ELEMENTS[el];
  MATERIALS['ess_' + el] = { names: [`Faint ${nm} Essence`, `Pure ${nm} Essence`, `Radiant ${nm} Essence`, `Primal ${nm} Essence`], color: c.mid, el,
    // a corked glass vial of glowing essence
    rows: [
      '....ooo....',
      '...oKKko...',
      '....oGo....',
      '...oGgGo...',
      '..oGWLLGo..',
      '.oGWLLMMGo.',
      'oGLLMMMMDGo',
      'oGLMMMMMDGo',
      'oGMMMMMDDGo',
      '.oGMMDDDGo.',
      '..ooooooo..',
    ], pal: { K: '#b07a40', k: '#6b4226', G: '#dfe8f5', g: '#9fb0c8', W: '#ffffff', L: c.light, M: c.mid, D: c.dark } };
}
export const BASE_MATS = Object.keys(BASE);
export const ESSENCES = Object.keys(ESSENCE_NAME).map(e => 'ess_' + e);
export const MAT_TYPES = [...BASE_MATS, ...ESSENCES];

export const matKey = (type, q = 0) => type.includes('#') ? type : type + '#' + q;
export const splitKey = key => { const [type, q] = key.split('#'); return { type, q: Number(q) || 0 }; };
export const matName = key => { const { type, q } = splitKey(key); return MATERIALS[type].names[q]; };
export const matColor = key => MATERIALS[splitKey(key).type].color;
export const have = key => G.materials[key] || 0;
// total of a material type across all qualities (for the HUD)
export const haveType = type => QUALITIES.reduce((a, q) => a + have(matKey(type, q)), 0);

// Random material quality for loot: deeper floors (and `boost`) give better ones, Legendary is rare.
export function rollQuality(boost = 0) {
  const d = Math.max(1, G.depth || 1) + boost, r = Math.random();
  return r < 0.012 * d ? 3 : r < 0.06 * d ? 2 : r < 0.18 + 0.06 * d ? 1 : 0;
}

export function startMaterials() {
  G.materials = {};
  for (const t of MAT_TYPES) for (const q of QUALITIES) G.materials[matKey(t, q)] = 0;
}
// What a new knight starts with: enough for exactly one basic weapon of your choice
// (sword, dagger, shield, spear, gauntlets, glaive or scythe). A bow needs more string: find one in the crypt.
export function starterMaterials() {
  startMaterials();
  Object.assign(G.materials, { [matKey('metal')]: 3, [matKey('wood')]: 3, [matKey('leather')]: 2, [matKey('string')]: 1 });
}
// DEVELOPER CHEST (temporary, until there are enough monsters to drop materials): a big pile of everything.
export function devChestLoot() {
  for (const t of BASE_MATS) { G.materials[matKey(t, 0)] += 25; G.materials[matKey(t, 1)] += 10; G.materials[matKey(t, 2)] += 4; G.materials[matKey(t, 3)] += 2; }
  for (const t of ESSENCES) { G.materials[matKey(t, 0)] += 10; G.materials[matKey(t, 1)] += 8; G.materials[matKey(t, 2)] += 6; G.materials[matKey(t, 3)] += 2; }
}

export function buildMaterialSprites() {
  for (const [t, m] of Object.entries(MATERIALS)) {
    const img = makeSprite(m.rows, m.pal);
    for (const q of QUALITIES) S['drop_' + matKey(t, q)] = img;
    S['mat_' + t] = img;
  }
}

// Bigger icon for menus (3x).
const icons = {};
export function matIconURL(type) {
  type = splitKey(type).type;
  if (icons[type]) return icons[type];
  const src = S['mat_' + type], c = document.createElement('canvas');
  c.width = src.width * 3; c.height = src.height * 3;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  x.drawImage(src, 0, 0, c.width, c.height);
  return (icons[type] = c.toDataURL());
}
