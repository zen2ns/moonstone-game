// Forging materials: five basic ones plus an essence for each element, each in 3 qualities.
// Quality sets how strong (rare) an upgrade made from it is: 0 = Common, 1 = Rare, 2 = Epic.
// A material in your stash is keyed "type#quality", e.g. "metal#1" = Steel.
// (Essences will later be replaced by elemental monster parts.)

import { G } from './state.js';
import { S, makeSprite } from './sprites.js';
import { ELEMENTS } from './skills.js';

export const TIER_COLOR = ['#cfc6e0', '#5fb8ff', '#c77dff'];
export const TIER_NAME = ['Common', 'Rare', 'Epic'];

const BASE = {
  wood:    { names: ['Pine', 'Oak', 'Moonwood'],        color: '#b07a40', rows: ['.ooooo.', 'oDBBBDo', 'oBbBbBo', 'oDBBBDo', '.ooooo.'], pal: { B: '#b07a40', b: '#8a5a34', D: '#e0b07a' } },
  stone:   { names: ['Rubble', 'Granite', 'Obsidian'],  color: '#8f89a3', rows: ['.ooo..', 'oSSSo.', 'oSsSSo', 'osSSso', '.oooo.'], pal: { S: '#8f89a3', s: '#5e5872' } },
  metal:   { names: ['Iron', 'Steel', 'Moonsteel'],     color: '#b8bfd2', rows: ['..oooo.', '.oHHHHo', 'oMMMMMo', 'oMMMMSo', '.ooooo.'], pal: { H: '#eef1f8', M: '#b8bfd2', S: '#7d859c' } },
  leather: { names: ['Hide', 'Leather', 'Drakeskin'],   color: '#b9844e', rows: ['.oo.oo.', 'oLLoLLo', 'oLlLLLo', '.oLLlo.', '..ooo..'], pal: { L: '#b9844e', l: '#8a5a34' } },
  string:  { names: ['Twine', 'Silk', 'Moonsilk'],      color: '#efe6d2', rows: ['ooooo', 'oWwWo', '.oWo.', 'oWwWo', 'ooooo'], pal: { W: '#efe6d2', w: '#b8ae98' } },
};
// Essence of each rune element (the element keys match skills.js).
export const ESSENCE_NAME = { ember: 'Fire', frost: 'Ice', storm: 'Lightning', moon: 'Moon', gale: 'Wind', venom: 'Poison', stone: 'Earth' };

// Material TYPES (no quality). MATERIALS.metal.names[1] === 'Steel'.
export const MATERIALS = { ...BASE };
for (const [el, nm] of Object.entries(ESSENCE_NAME)) {
  const c = ELEMENTS[el];
  MATERIALS['ess_' + el] = { names: [`Faint ${nm} Essence`, `Pure ${nm} Essence`, `Radiant ${nm} Essence`], color: c.mid, el,
    rows: ['.ooo.', 'oLMMo', 'oMMDo', 'oMDDo', '.ooo.'], pal: { L: c.light, M: c.mid, D: c.dark } };
}
export const BASE_MATS = Object.keys(BASE);
export const ESSENCES = Object.keys(ESSENCE_NAME).map(e => 'ess_' + e);
export const MAT_TYPES = [...BASE_MATS, ...ESSENCES];

export const matKey = (type, q = 0) => type + '#' + q;
export const splitKey = key => { const [type, q] = key.split('#'); return { type, q: Number(q) || 0 }; };
export const matName = key => { const { type, q } = splitKey(key); return MATERIALS[type].names[q]; };
export const matColor = key => MATERIALS[splitKey(key).type].color;
export const have = key => G.materials[key] || 0;
// total of a material type across all qualities (for the HUD)
export const haveType = type => [0, 1, 2].reduce((a, q) => a + have(matKey(type, q)), 0);

export function startMaterials() {
  G.materials = {};
  for (const t of MAT_TYPES) for (const q of [0, 1, 2]) G.materials[matKey(t, q)] = 0;
}
// DEVELOPER CHEST (temporary, until there are enough monsters to drop materials): a big pile of everything.
export function devChestLoot() {
  for (const t of BASE_MATS) { G.materials[matKey(t, 0)] += 25; G.materials[matKey(t, 1)] += 10; G.materials[matKey(t, 2)] += 4; }
  for (const t of ESSENCES) { G.materials[matKey(t, 0)] += 10; G.materials[matKey(t, 1)] += 4; G.materials[matKey(t, 2)] += 2; }
}

export function buildMaterialSprites() {
  for (const [t, m] of Object.entries(MATERIALS)) {
    const img = makeSprite(m.rows, m.pal);
    for (const q of [0, 1, 2]) S['drop_' + matKey(t, q)] = img;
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
