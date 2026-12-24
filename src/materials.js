// Forging materials: five basic ones plus an essence for each element, each in 3 qualities.
// Quality sets how strong (rare) an upgrade made from it is: 0 = Common, 1 = Rare, 2 = Epic, 3 = Legendary.
// A material in your stash is keyed "type#quality", e.g. "metal#1" = Steel.
// (Essences will later be replaced by elemental monster parts.)

import { G } from './state.js';
import { S, makeSprite } from './sprites.js';
import { ELEMENTS } from './skills.js';

// The rarity colors used everywhere (materials, gear, upgrades): gray, blue, purple, orange.
export const TIER_COLOR = ['#a9a9b8', '#4aa8ff', '#b45cff', '#ffa632', '#eadcff'];
export const TIER_NAME = ['Common', 'Rare', 'Epic', 'Legendary', 'Godlike']; // Godlike is for gear only: no Godlike materials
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

// Which monsters drop each essence (their elites always drop one). Bosses drop some too.
const ESSENCE_FROM = {
  ember: 'Cinder Imps', frost: 'Banshees', storm: 'Revenants', moon: 'Bone Priests and ghosts',
  gale: 'Wraiths', venom: 'Bog Lurkers and slimes', stone: 'Shieldbearers and Gargoyles',
};
// Material TYPES (no quality). MATERIALS.metal.names[1] === 'Steel'.
export const MATERIALS = { ...BASE };
for (const [el, nm] of Object.entries(ESSENCE_NAME)) {
  const c = ELEMENTS[el];
  MATERIALS['ess_' + el] = { names: [`Faint ${nm} Essence`, `Pure ${nm} Essence`, `Radiant ${nm} Essence`, `Primal ${nm} Essence`], color: c.mid, el, from: ESSENCE_FROM[el],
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
// MONSTER PARTS, BOSS TROPHIES and MOONSTONE SHARDS: one quality only (key "bone#0").
//  - Monster parts drop from one kind of monster each. Rare and Epic gear needs them, and so does fusing Rare -> Epic.
//  - Boss trophies drop only from a boss. Every Legendary piece needs one.
//  - Moonstone Shards are what an upgrade costs (plus a material): rare on purpose, so you can't upgrade everything.
//    Fusing Epic -> Legendary also takes three.
// tier: the rarity color they're shown with.
const SINGLE = {
  bone:  { names: ['Bone'], color: '#e6dfc8', tier: 1, from: 'skeletons, archers, Shieldbearers, Bone Priests and Revenants', pal: { B: '#e6dfc8', b: '#a39d88', W: '#ffffff' }, rows: [
    '.oo......oo.', 'oWBo....oBbo', 'oBBBooooBBbo', '.oBBBBBBBBo.', 'oBBBbbbbbBbo', 'obBo....oBbo', '.oo......oo.'] },
  wing:  { names: ['Bat Wing'], color: '#8a6ab8', tier: 1, from: 'bats and Gargoyles', pal: { M: '#8a6ab8', m: '#5a4280', b: '#2e2240' }, rows: [
    'o..........', 'obo.....oo.', 'oMbo..ooMbo', 'oMMbooMMMbo', 'oMmMMMMmMbo', '.oMmoMmoMo.', '..oo.oo.o..'] },
  gel:   { names: ['Slime Gel'], color: '#5fd3a8', tier: 1, from: 'slimes and Bog Lurkers', pal: { G: '#5fd3a8', g: '#2f8a6a', W: '#d6fff0' }, rows: [
    '....oo....', '...oGGo...', '..oGWGGo..', '.oGWGGGgo.', 'oGGGGGGGgo', 'oGGGGGGggo', '.oggggggo.', '..oooooo..'] },
  ecto:  { names: ['Ectoplasm'], color: '#bfe6ff', tier: 1, from: 'ghosts, Wraiths, Banshees and Bone Priests', pal: { E: '#bfe6ff', e: '#7fb0d8', W: '#ffffff' }, rows: [
    '...ooo....', '..oWEEo...', '.oWEEEEo..', '.oEEeEEo..', 'oEEEEEeEo.', 'oEeEEEEEo.', '.oEoEeoEEo', '..o.oo.oo.'] },
  shell: { names: ['Mite Shell'], color: '#e08a3c', tier: 1, from: 'mites', pal: { S: '#e08a3c', s: '#a0521e', H: '#ffc27a' }, rows: [
    '...oooo...', '.ooHHSSoo.', 'oHHSSSSSso', 'oSSsSSsSso', 'oSSSsSSSso', '.osSSSSso.', '..oooooo..'] },
  gland: { names: ['Venom Gland'], color: '#c07bff', tier: 1, from: 'spitters', pal: { V: '#c07bff', v: '#7a3fb0', W: '#f0d8ff', g: '#5fd3a8' }, rows: [
    '....og....', '...ogo....', '..oVVVo...', '.oVWVVVo..', 'oVWVVVVvo.', 'oVVVVVvvo.', '.oVVvvvo..', '..ooooo...'] },
  horn:  { names: ['Brute Horn'], color: '#d8c49a', tier: 2, from: 'brutes', pal: { H: '#d8c49a', h: '#9a8460', W: '#fff4d8' }, rows: [
    '.........o', '........oW', '.......oHo', '......oHHo', '....ooHHho', '..ooHHHHho', 'ooHHHHHhho', 'ohhhhhhho.', '.ooooooo..'] },
  crown: { names: ['Drowned Crown'], color: '#4fb0d8', tier: 3, boss: 'warden', from: 'the Drowned Warden', pal: { C: '#4fb0d8', c: '#2a6a8a', G: '#9fe8ff', W: '#ffffff' }, rows: [
    'o..o..o..o', 'oGoGooGoGo', 'oCGCCCCGCo', 'oCCWCCWCCo', 'oCCCCCCCco', 'occcccccco', '.oooooooo.'] },
  fang:  { names: ['Hellhound Fang'], color: '#ff6a3a', tier: 3, boss: 'hound', from: 'the Crypt Hound', pal: { F: '#fff4e0', f: '#c9b89a', R: '#ff6a3a' }, rows: [
    'oooooo', 'oRRRRo', 'oFFFfo', 'oFFFfo', '.oFFfo', '.oFFo.', '.oFfo.', '..oFo.', '..oo..'] },
  core:  { names: ['Golem Heart'], color: '#9fe8ff', tier: 3, boss: 'golem', from: 'the Moon-Eater Golem', pal: { S: '#6b6680', s: '#4f4c60', C: '#9fe8ff', W: '#ffffff' }, rows: [
    '..oooooo..', '.oSSSSSSo.', 'oSSoCCoSso', 'oSoCWCCoso', 'oSoCCCCoso', 'oSSoCCoSso', '.osssssso.', '..oooooo..'] },
  // ---- from the Geode Hollows (for crystal gear to come; for now they fuse into Moonstone Shards like any part)
  quartz: { names: ['Raw Quartz'], color: '#9fe8ff', tier: 1, hollows: true, from: 'shardlings, geodes, Crystal Sentinels and Prism Knights', pal: { C: '#c4f5ff', c: '#5fd3ee', d: '#2a6fa8', W: '#ffffff', r: '#4a4262', R: '#352f4a' }, rows: [
    '...o..o...', '..oCo.oCo.', '..oCcooCco', '.oWCcdoCdo', '.oCCcdocdo', 'oRrCcdddoo', 'oRRrrrrRRo', '.oooooooo.'] },
  glimsilk: { names: ['Glimmer Silk'], color: '#e8ccff', tier: 1, hollows: true, from: 'Glimmer Spiders and Glintmoths', pal: { S: '#f4ecff', s: '#c4a8e8', W: '#ffffff', g: '#7fe8ff' }, rows: [
    '..oooooo..', '.oSSWSSso.', 'oSgSSSgSso', 'oSSsSSsSso', 'oSSSgSSSso', '.osSSSSso.', '..osSsso..', '...osso...', '....oo....'] },
  ore: { names: ['Glowing Ore'], color: '#b77bff', tier: 1, hollows: true, from: 'Hollow Delvers and Geomancers', pal: { R: '#5e5680', r: '#3a3354', A: '#e0b8ff', a: '#a86ae8', W: '#ffffff' }, rows: [
    '...oooo...', '.ooRRRRoo.', 'oRRAaRRRro', 'oRAWaRRaro', 'oRRaRRAaro', 'oRRRRaarro', '.orrrrrro.', '..oooooo..'] },
  eye:   { names: ["Matriarch's Eye"], color: '#ff9ad0', tier: 3, boss: 'matriarch', hollows: true, from: 'the Crystal Matriarch', pal: { E: '#ff9ad0', e: '#93306a', W: '#ffffff', k: '#1b1626', C: '#e8ccff' }, rows: [
    '..oooooo..', '.oCCCCCCo.', 'oCEEEEEECo', 'oEEeWkeEEo', 'oEEekkeEEo', 'oCEEEEEECo', '.oCCCCCCo.', '..oooooo..'] },
  pick:  { names: ["Gemcutter's Pick"], color: '#ffd34a', tier: 3, boss: 'gemcutter', hollows: true, from: 'the Gemcutter', pal: { M: '#c8ccd8', m: '#6b7288', W: '#ffffff', h: '#8a5a34', H: '#5e3a22', g: '#7fe8ff' }, rows: [
    '.oooooooo..', 'oWMMMMMMmo.', 'ommmogommmo', '.oo.ohHo.oo', '....ohHo...', '....ohHo...', '....ohHo...', '....oHHo...', '.....oo....'] },
  prism: { names: ['Prism Heart'], color: '#eadcff', tier: 3, boss: 'prismheart', hollows: true, from: 'the Prism Heart', pal: { A: '#c4f5ff', B: '#e8ccff', C: '#ffd6ec', W: '#ffffff', d: '#5a2c9a' }, rows: [
    '....oo....', '...oWAo...', '..oWAABo..', '.oAABBBCo.', 'oAABBWBCCo', '.oBBBCCCo.', '..oBCCdo..', '...oCdo...', '....oo....'] },
  // ---- from the Gloamwood (its gear in forge.js wants them)
  sporecap: { names: ['Sporecap'], color: '#c79cff', tier: 1, from: 'Gloomcaps, Sowers, Dryads and puffcaps', pal: { C: '#a878e0', c: '#6a3fa8', W: '#f0e0ff', S: '#e6dfc8', s: '#a39d88' }, rows: [
    '...oooo...', '.ooCCCCoo.', 'oCWWCCCCco', 'oCWCCWCcco', 'occcccccco', '.ooSSSsoo.', '..oSSso...', '..oSSsso..', '..ooooo...'] },
  antler: { names: ['Antler'], color: '#d8c49a', tier: 1, from: 'Stag Knights', pal: { A: '#f0e2c0', a: '#b89a68' }, rows: [
    'oo..oo..oo', 'oAo.oAooAo', 'oAoooAoAao', '.oAAoAoAo.', '..oAAAAao.', '...oAAao..', '...oAao...', '..oAao....', '..ooo.....'] },
  amber: { names: ['Tree Amber'], color: '#ffb347', tier: 1, from: 'Bramlings, Boughshots, Bushlings and Moss Hulks', pal: { A: '#ffc45a', a: '#d07a1e', W: '#fff4c8', k: '#5a2a10' }, rows: [
    '...oooo...', '..oAAAAo..', '.oAWWAAao.', 'oAWAAAAaao', 'oAAAkAAaao', 'oAAkkkAaao', '.oAAkAaao.', '..oaaaao..', '...oooo...'] },
  crownantler: { names: ['Crown of Antlers'], color: '#8ff0b0', tier: 3, boss: 'elderstag', from: 'the Elder Stag', pal: { A: '#f0e2c0', a: '#b89a68', G: '#8ff0b0', g: '#3f8a5a' }, rows: [
    'o.o....o.o', 'AoAo..oAoA', 'oAAo..oAAo', '.oAo..oAo.', '.oAAooAAo.', 'oGaAAAAaGo', 'oggGggGggo', '.oooooooo.'] },
  rose: { names: ['Witch\'s Rose'], color: '#f0708c', tier: 3, boss: 'briarwitch', from: 'the Briar Witch', pal: { R: '#f0708c', r: '#93304a', W: '#ffdce4', G: '#4f8a58' }, rows: [
    '..oooo..', '.oRWWRo.', 'oRWrrRRo', 'oRrRRrRo', 'oRRrrRro', '.orRRro.', '..oGoo..', '.oGoGGo.', '..oGoo..', '...oG...'] },
  heartseed: { names: ['Heartseed'], color: '#ffd23f', tier: 3, boss: 'heartwood', from: 'the Heartwood', pal: { B: '#6a4c34', b: '#3e2a1c', Y: '#ffd23f', W: '#fff6cc', G: '#8ac068' }, rows: [
    '....oGo...', '...oGGo...', '..ooGoo...', '.oBBYBBbo.', 'oBBYWYBBbo', 'oBYWWWYBbo', 'oBBYWYBbbo', '.oBBYBbbo.', '..oBbbbo..', '...oooo...'] },
  shard: { names: ['Moonstone Shard'], color: '#7fe8ff', tier: 2, from: 'bosses, elite monsters, treasure and cleared rooms', pal: { C: '#7fe8ff', c: '#3a9fd0', W: '#ffffff', d: '#235f8a' }, rows: [
    '...oo...', '..oWCo..', '.oWCCco.', '.oCWCco.', 'oCCCCcco', 'oCWCCcdo', '.oCCcdo.', '..oCdo..', '...oo...'] },
};
for (const [k, m] of Object.entries(SINGLE)) MATERIALS[k] = { ...m, single: true };
export const PARTS = ['bone', 'wing', 'gel', 'ecto', 'shell', 'gland', 'horn', 'quartz', 'glimsilk', 'ore', 'sporecap', 'antler', 'amber'];
export const TROPHIES = ['crown', 'fang', 'core', 'eye', 'pick', 'prism', 'crownantler', 'rose', 'heartseed'];
export const SHARD = 'shard#0';
// Which monster part goes with which material (for recipes and fusing), and which boss trophy (Legendary).
export const PART_OF = { metal: 'bone', string: 'bone', wood: 'shell', leather: 'wing', stone: 'horn',
  ess_ember: 'shell', ess_frost: 'ecto', ess_moon: 'ecto', ess_storm: 'wing', ess_gale: 'wing', ess_venom: 'gel', ess_stone: 'horn' };
export const TROPHY_OF = { ess_frost: 'crown', ess_gale: 'crown', string: 'crown', wood: 'crown', ess_moon: 'core', ess_storm: 'core', ess_stone: 'core', stone: 'core',
  ess_ember: 'fang', ess_venom: 'fang', metal: 'fang', leather: 'fang' };
// The rarity color of a material in your stash: its quality, or the fixed tier of a part / trophy / shard.
export const matTier = key => { const { type, q } = splitKey(key); return MATERIALS[type]?.tier ?? q; };

// FUSING (at the forge): turn lower materials into a better one.
//   Common -> Rare: 10 of it.   Rare -> Epic: 12 of it + 3 of its monster part.   Epic -> Legendary: 15 of it + 3 Moonstone Shards.
//   Steep on purpose: better materials should come from harder dungeons. Any 20 monster parts -> 1 Moonstone Shard (forge.js).
export function fuseRecipe(key) {
  const { type, q } = splitKey(key);
  if (MATERIALS[type]?.single || q >= 3) return null;
  const cost = { [key]: [10, 12, 15][q] };
  if (q === 1) cost[matKey(PART_OF[type])] = 3;
  if (q === 2) cost[SHARD] = 3;
  return { cost, out: matKey(type, q + 1) };
}
export const BASE_MATS = Object.keys(BASE);
export const ESSENCES = Object.keys(ESSENCE_NAME).map(e => 'ess_' + e);
export const MAT_TYPES = [...BASE_MATS, ...ESSENCES];

export const matKey = (type, q = 0) => type.includes('#') ? type : type + '#' + q;
export const splitKey = key => { const [type, q] = key.split('#'); return { type, q: Number(q) || 0 }; };
export const matName = key => { const { type, q } = splitKey(key); return MATERIALS[type].names[q]; };
export const matColor = key => MATERIALS[splitKey(key).type].color;
export const have = key => (DEV.on ? DEV_AMOUNT : G.materials[key] || 0);
// total of a material type across all qualities (for the HUD)
export const haveType = type => QUALITIES.reduce((a, q) => a + have(matKey(type, q)), 0);

// Random material quality for loot: deeper floors (and `boost`) give better ones, Legendary is rare.
export function rollQuality(boost = 0) {
  const d = G.tier + boost, r = Math.random();
  return r < 0.025 * d && G.tierBase > 1 ? 2 : r < 0.12 + 0.05 * d ? 1 : 0; // (no Epic ones in the Crypt, except from its bosses; Legendary ones come only from final bosses and from fusing)
}

// DEV MODE (the DEV button on the title screen): infinite materials. Your real materials are set aside while it's on,
// and those are what your account saves, so turning it off gives you back exactly what you had.
const DEV_AMOUNT = 999;
export const DEV = { on: localStorage.getItem('moonstone-dev') === '1', real: null };
export function devTick() { // every frame: keep every material topped up
  if (!DEV.on || !G.materials) return;
  if (!DEV.real) DEV.real = { ...G.materials };
  for (const k in G.materials) G.materials[k] = DEV_AMOUNT;
}
export function setDev(on) {
  DEV.on = on; localStorage.setItem('moonstone-dev', on ? '1' : '0');
  if (!on && DEV.real) { Object.assign(G.materials, DEV.real); DEV.real = null; }
}
export const savedMaterials = () => (DEV.on && DEV.real ? DEV.real : G.materials);

export function startMaterials() {
  DEV.real = null; // a fresh set of materials (new knight / loading a save): set aside again on the next frame
  G.materials = {};
  for (const t of MAT_TYPES) for (const q of QUALITIES) G.materials[matKey(t, q)] = 0;
  for (const t of Object.keys(SINGLE)) G.materials[matKey(t)] = 0;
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
  for (const t of PARTS) G.materials[matKey(t)] += 6;
  for (const t of TROPHIES) G.materials[matKey(t)] += 2;
  G.materials[SHARD] += 12;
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
export const resetMatIcons = () => { for (const k in icons) delete icons[k]; }; // (new pictures have loaded: decor.js)
export function matIconURL(type) {
  type = splitKey(type).type;
  if (icons[type]) return icons[type];
  const src = S['mat_' + type], c = document.createElement('canvas');
  c.width = src.width * 3; c.height = src.height * 3;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  x.drawImage(src, 0, 0, c.width, c.height);
  return (icons[type] = c.toDataURL());
}
