// Forging materials: five basic ones plus an essence for each element.
// (Essences will later be replaced by elemental monster parts.)

import { G } from './state.js';
import { S, makeSprite } from './sprites.js';
import { ELEMENTS } from './skills.js';

const BASE = {
  wood:    { name: 'Wood',    color: '#b07a40', rows: ['.ooooo.', 'oDBBBDo', 'oBbBbBo', 'oDBBBDo', '.ooooo.'], pal: { B: '#b07a40', b: '#8a5a34', D: '#e0b07a' } },
  stone:   { name: 'Stone',   color: '#8f89a3', rows: ['.ooo..', 'oSSSo.', 'oSsSSo', 'osSSso', '.oooo.'], pal: { S: '#8f89a3', s: '#5e5872' } },
  metal:   { name: 'Metal',   color: '#b8bfd2', rows: ['..oooo.', '.oHHHHo', 'oMMMMMo', 'oMMMMSo', '.ooooo.'], pal: { H: '#eef1f8', M: '#b8bfd2', S: '#7d859c' } },
  leather: { name: 'Leather', color: '#b9844e', rows: ['.oo.oo.', 'oLLoLLo', 'oLlLLLo', '.oLLlo.', '..ooo..'], pal: { L: '#b9844e', l: '#8a5a34' } },
  string:  { name: 'String',  color: '#efe6d2', rows: ['ooooo', 'oWwWo', '.oWo.', 'oWwWo', 'ooooo'], pal: { W: '#efe6d2', w: '#b8ae98' } },
};
// Essence of each rune element (the element keys match skills.js).
export const ESSENCE_NAME = { ember: 'Fire', frost: 'Ice', storm: 'Lightning', moon: 'Moon', gale: 'Wind', venom: 'Poison', stone: 'Earth' };

export const MATERIALS = { ...BASE };
for (const [el, nm] of Object.entries(ESSENCE_NAME)) {
  const c = ELEMENTS[el];
  MATERIALS['ess_' + el] = { name: nm + ' Essence', color: c.mid, el, rows: ['.ooo.', 'oLMMo', 'oMMDo', 'oMDDo', '.ooo.'], pal: { L: c.light, M: c.mid, D: c.dark } };
}
export const BASE_MATS = Object.keys(BASE);
export const ESSENCES = Object.keys(ESSENCE_NAME).map(e => 'ess_' + e);

export function startMaterials() {
  G.materials = {};
  for (const k of Object.keys(MATERIALS)) G.materials[k] = 0;
}
// DEVELOPER CHEST (temporary, until there are enough monsters to drop materials): a big pile of everything.
export function devChestLoot() {
  for (const k of BASE_MATS) G.materials[k] += 25;
  for (const k of ESSENCES) G.materials[k] += 10;
}

export function buildMaterialSprites() {
  for (const [k, m] of Object.entries(MATERIALS)) S['drop_' + k] = makeSprite(m.rows, m.pal);
}

// Bigger icon for menus (3x).
const icons = {};
export function matIconURL(k) {
  if (icons[k]) return icons[k];
  const src = S['drop_' + k], c = document.createElement('canvas');
  c.width = src.width * 3; c.height = src.height * 3;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  x.drawImage(src, 0, 0, c.width, c.height);
  return (icons[k] = c.toDataURL());
}
