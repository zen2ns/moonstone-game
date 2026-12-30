// The forge: craft new gear, upgrade runes, fuse materials, or scrap gear for a few parts.
//
// SHELVED: upgrading weapons and armor. Getting a new weapon is more fun than upgrading an old one, so the forge
// only upgrades runes now. All of the gear-upgrade code below still works: set GEAR_UPGRADES to true to bring it
// back. (Gear that already has upgrades keeps them.)
//
// UPGRADING: pick an item, then pick ONE material for the anvil.
//   - The material's TYPE decides what kind of upgrades are offered (metal -> damage, wood -> speed, fire essence -> burn...),
//     plus upgrades that only exist for that piece of gear (hammer: Shockwave, boots: Fleetfoot, glaive: Ricochet...).
//   - The material's QUALITY decides how strong they are (Iron = Common, Steel = Rare, Moonsteel = Epic).
//   - The AMOUNT needed rises with every upgrade already on the item.
//   - You're offered up to 3 upgrades and pick one.
//   - Items have a fixed number of upgrade slots set by their quality (basic gear: 3). Elements use slots too,
//     so a weapon with fire AND ice has less room for everything else.
// Upgrades are stored on the item: item.upgrades = [{ name, rarity, stats, desc }]. Stats are added up by
// upgradeStats() (state.js) and used by player.js (weapons), armor.js (armor) and skills.js (runes).

import { G } from './state.js';
import { MATERIALS, MAT_TYPES, ESSENCE_NAME, TIER_COLOR, TIER_NAME, QUALITIES, matIconURL, matKey, matName, have, PARTS, TROPHIES, SHARD, PART_OF, TROPHY_OF, fuseRecipe, matTier, splitKey } from './materials.js';
import { WEAPONS, FAMILY, addItem, itemById } from './weapons.js';
import { ARMOR } from './armor.js';
import { ACCESSORIES, ACC_SLOTS } from './acc_data.js';
import { RUNES, RUNE_TIERS, TIER_MUL, runeTierName } from './skills.js';
import { iconURL, renderInventory } from './ui.js';
import { sfx, uiSfx } from './sfx.js';
import { upgradeIconURL } from './upicons.js';

// ---------------- what things are
export const kindOf = type => type.startsWith('rune_') ? 'rune' : ARMOR[type] ? 'armor' : WEAPONS[type] ? 'weapon' : ACCESSORIES[type] ? 'accessory' : null;
export const baseName = type => kindOf(type) === 'rune' ? RUNES[type.slice(5)].name : (ARMOR[type] || WEAPONS[type] || ACCESSORIES[type]).name;
export const itemName = it => kindOf(it.type) === 'rune' ? runeTierName(it.type.slice(5), it.tier || 1) : baseName(it.type) + (it.upgrades?.length ? ' +' + it.upgrades.length : '');
// RUNES don't take normal upgrades: they go up in tier (I -> II -> III) with their own essence.
// Tier II costs Pure essence, Tier III costs Radiant essence.
export const RUNE_TIER_COST = 3; // (plus a Moonstone Shard)
export const runeTierKey = it => matKey('ess_' + RUNES[it.type.slice(5)].el, it.tier || 1);
// Rarity of a kind of gear: 0 Common, 1 Rare, 2 Epic, 3 Legendary. A rune's rarity is its tier.
export const rarityOf = type => (kindOf(type) === 'rune' ? 0 : (WEAPONS[type] || ARMOR[type] || ACCESSORIES[type])?.rarity || 0);
export const itemRarity = it => (kindOf(it.type) === 'rune' ? (it.tier || 1) - 1 : rarityOf(it.type));
// Upgrade slots by rarity: Common 3, Rare 4, Epic 5, Legendary 6.
export const slotsOf = it => 3 + rarityOf(it.type);
// Every upgrade costs ONE MOONSTONE SHARD plus some of the material you pick (a little more for each upgrade already on it).
// Shards are rare, so you choose which gear is worth it.
export const SHARD_COST = 1;
export const upgradeCost = (it, type) => (type.startsWith('ess_') ? [1, 1, 2, 2, 3, 3] : [2, 3, 4, 5, 6, 7])[(it.upgrades || []).length] || 8;

// ---------------- recipes (common-quality materials)
export const RECIPES = {
  // weapons
  // (basic gear: two materials, nothing else)
  sword: { metal: 3, leather: 1 }, dagger: { metal: 2, leather: 2 }, shield: { wood: 3, metal: 2 },
  greatsword: { metal: 4, leather: 2 }, hammer: { metal: 3, stone: 3 }, bow: { wood: 3, string: 3 },
  spear: { wood: 3, metal: 2 }, gauntlets: { metal: 3, leather: 2 }, glaive: { metal: 3, string: 1 },
  scythe: { wood: 3, metal: 3 }, flail: { metal: 3, stone: 2 },
  // armor
  leather_cap: { leather: 2, string: 1 }, leather_vest: { leather: 4, string: 2 }, leather_boots: { leather: 2, string: 1 },
  chain_coif: { metal: 3, string: 1 }, chain_hauberk: { metal: 5, string: 2 }, chain_greaves: { metal: 3, string: 1 },
  iron_helm: { metal: 4, leather: 1 }, plate_cuirass: { metal: 7, leather: 2 }, iron_sabatons: { metal: 4, leather: 1 },
  // Rare (Mystic) needs Rare materials, Epic (Moonsilver) needs Epic ones, plus a ghost's ectoplasm.
  mystic_hood: { 'string#1': 2, 'ess_moon#0': 2, 'ecto#0': 1 }, mystic_robe: { 'string#1': 4, 'ess_moon#0': 3, 'ecto#0': 1 }, mystic_slippers: { 'string#1': 2, 'ess_moon#0': 2, 'ecto#0': 1 },
  moon_helm: { 'metal#2': 2, 'ess_moon#1': 2, 'ecto#0': 2 }, moon_plate: { 'metal#2': 4, 'ess_moon#1': 3, 'ecto#0': 2 }, moon_greaves: { 'metal#2': 2, 'ess_moon#1': 2, 'ecto#0': 2 },
};
// Better weapons are REFORGED from the weapon one rarity below (its upgrades carry over), plus materials:
// [main material, second material]. Rare: Rare-quality materials. Epic: Epic material + Pure essence.
// Legendary: Legendary material + Radiant essence.
const VARIANT_MATS = {
  twin_blades: ['metal', 'leather'], jade_scimitar: ['metal', 'ess_venom'], frostbrand: ['metal', 'ess_frost'], ember_saber: ['metal', 'ess_ember'], moonblade: ['metal', 'ess_moon'], ember_rime: ['ess_ember', 'ess_frost'],
  fang_knives: ['metal', 'leather'], venom_kris: ['metal', 'ess_venom'], shadow_fangs: ['leather', 'ess_moon'],
  tower_shield: ['metal', 'wood'], storm_aegis: ['metal', 'ess_storm'], sun_aegis: ['metal', 'ess_ember'],
  claymore: ['metal', 'leather'], obsidian_cleaver: ['stone', 'ess_stone'], dragonfang: ['metal', 'ess_ember'],
  iron_maul: ['metal', 'wood'], geode_crusher: ['stone', 'ess_stone'], thunder_hammer: ['metal', 'ess_storm'],
  longbow: ['wood', 'string'], frost_bow: ['wood', 'ess_frost'], arbalest: ['wood', 'metal'], moonbow: ['string', 'ess_moon'], storm_repeater: ['metal', 'ess_storm'],
  war_pike: ['wood', 'metal'], trident: ['metal', 'ess_frost'], halberd: ['metal', 'wood'], dragon_lance: ['metal', 'ess_ember'],
  iron_knuckles: ['metal', 'leather'], magma_fists: ['stone', 'ess_ember'], storm_fists: ['metal', 'ess_storm'],
  chakram: ['metal', 'string'], gale_disc: ['metal', 'ess_gale'], eclipse_disc: ['metal', 'ess_moon'],
  bone_reaper: ['wood', 'metal'], shadow_scythe: ['metal', 'ess_moon'], twin_sickles: ['metal', 'ess_venom'], soul_harvester: ['wood', 'ess_gale'],
  antler_lance: ['wood', 'leather'], puffcap_maul: ['wood', 'ess_venom'], briar_bow: ['wood', 'ess_venom'], thornfangs: ['wood', 'ess_venom'],
  morning_star: ['metal', 'stone'], venom_flail: ['metal', 'ess_venom'], comet_flail: ['stone', 'ess_ember'],
};
export const RECIPE_FROM = {}; // type -> the item types it can be reforged from
// Rare: 2 + 2 Rare materials + 1 monster part.  Epic: + 2 monster parts.  Legendary: + a boss trophy.
// (The part goes with the second material: a frost weapon wants Ectoplasm, a venom one Slime Gel...)
const tieredCost = (r, a, b) => {
  const c = { [matKey(a, r)]: 2, [matKey(b, b.startsWith('ess_') ? r - 1 : r)]: 2 };
  if (r === 3) c[matKey(TROPHY_OF[b] || TROPHY_OF[a])] = 1;
  else if (r) c[matKey(PART_OF[b] || PART_OF[a])] = r;
  return c;
};
for (const [k, [a, b]] of Object.entries(VARIANT_MATS)) {
  const w = WEAPONS[k];
  RECIPES[k] = tieredCost(w.rarity, a, b);
  RECIPE_FROM[k] = [w.from, w.from2].filter(Boolean);
}
// Godlike: no Godlike materials. It's just a LOT of Legendary ones, every boss trophy and Moonstone Shards.
RECIPES.heavenpiercer = { 'wood#3': 6, 'string#3': 4, 'ess_storm#3': 3, 'ess_moon#3': 4, 'crown#0': 1, 'fang#0': 1, 'core#0': 2, [SHARD]: 6 };
RECIPES.crimson_godslayer = { 'metal#3': 6, 'leather#3': 4, 'ess_ember#3': 4, 'ess_moon#3': 3, 'crown#0': 1, 'fang#0': 1, 'core#0': 2, [SHARD]: 6 };
// Armor sets: [main material, second material] at the set's rarity (chestplates cost more).
const SET_MATS = { stag: ['metal', 'wood'], grove: ['wood', 'ess_venom'], bone: ['stone', 'metal'], ronin: ['metal', 'string'], diver: ['metal', 'ess_frost'], wolf: ['leather', 'metal'], plague: ['leather', 'ess_venom'], void: ['metal', 'ess_moon'], ranger: ['leather', 'string'], gladiator: ['metal', 'leather'], shadow: ['leather', 'ess_moon'], frost: ['metal', 'ess_frost'], fire: ['metal', 'ess_ember'], storm: ['metal', 'ess_storm'] };
for (const a of Object.values(ARMOR)) if (a.set) {
  const [m1, m2] = SET_MATS[a.set], r = a.rarity, big = a.slot === 'chest';
  RECIPES[a.key] = { [matKey(m1, r)]: big ? 3 : 2, [matKey(m2, m2.startsWith('ess_') ? r - 1 : r)]: 2 };
  if (r === 3) RECIPES[a.key][matKey(TROPHY_OF[m2])] = 1; else if (r) RECIPES[a.key][matKey(PART_OF[m2])] = big ? 2 : 1;
}
// The Gloamwood's own gear wants what its monsters drop, in place of the usual part or trophy.
const GLOAM_PARTS = { antler_lance: 'antler', puffcap_maul: 'sporecap', briar_bow: 'rose', thornfangs: 'rose', stag_helm: 'antler', stag_plate: 'antler', stag_greaves: 'antler', grove_crown: 'crownantler', grove_mail: 'heartseed', grove_boots: 'crownantler', firefly_lantern: 'amber', autumn_cloak: 'sporecap', heartseed_amulet: 'heartseed' };
const gloamParts = keys => { for (const k of keys) if (RECIPES[k]) { const c = {}; for (const [m, n] of Object.entries(RECIPES[k])) c[MATERIALS[splitKey(m).type].single ? matKey(GLOAM_PARTS[k]) : m] = n; RECIPES[k] = c; } };
gloamParts(Object.keys(GLOAM_PARTS).filter(k => WEAPONS[k] || ARMOR[k]));
// Accessories: [main material, second material] at their rarity, like armor sets. Common ones: 3 + 2 materials.
for (const a of Object.values(ACCESSORIES)) {
  const [m1, m2] = a.mats, r = a.rarity;
  if (!r) { RECIPES[a.key] = { [m1]: 3, [m2.startsWith('ess_') ? m2 : m2]: 2 }; continue; }
  RECIPES[a.key] = { [matKey(m1, r)]: 2, [matKey(m2, m2.startsWith('ess_') ? r - 1 : r)]: 2 };
  if (r === 3) RECIPES[a.key][matKey(TROPHY_OF[m2] || TROPHY_OF[m1])] = 1; else RECIPES[a.key][matKey(PART_OF[m2] || PART_OF[m1])] = r;
}
gloamParts(Object.keys(GLOAM_PARTS).filter(k => ACCESSORIES[k]));
const BIG_RUNES = ['frost_nova', 'storm_call', 'starfall', 'lunar_blades', 'venom_cloud', 'blizzard', 'tornado', 'plague_burst', 'granite_shell'];
for (const [k, r] of Object.entries(RUNES)) RECIPES['rune_' + k] = { stone: 2, ['ess_' + r.el]: BIG_RUNES.includes(k) ? 3 : 2 };

// Better weapons don't need the weaker one: they're forged from scratch for about 1.5x the materials (single items like
// a boss trophy stay at 1).
export const freshCost = type => {
  const c = { ...RECIPES[type] };
  if (RECIPE_FROM[type]?.length) for (const k in c) if (c[k] >= 2) c[k] = Math.ceil(c[k] * 1.5);
  return c;
};
export const canCraft = type => canAfford(freshCost(type));
const canAfford = cost => Object.entries(cost).every(([t, n]) => have(matKey(t)) >= n);
const pay = cost => { for (const [t, n] of Object.entries(cost)) G.materials[matKey(t)] -= n; };

// Scrapping gives back about a quarter of the recipe (at least 1 of its main material), and HALF the Moonstone Shards
// spent upgrading it (so you can move your investment to better gear).
export function scrapValue(it) {
  const cost = RECIPES[it.type] || {}, out = {};
  for (const [t, n] of Object.entries(cost)) { const v = Math.floor(n * 0.25); if (v) out[t] = v; }
  if (!Object.keys(out).length) { const main = Object.entries(cost).sort((a, b) => b[1] - a[1])[0]; if (main) out[main[0]] = 1; }
  const spent = (it.upgrades?.length || 0) + Math.max(0, (it.tier || 1) - 1), back = Math.floor(spent / 2);
  if (back) out[SHARD] = back;
  return out;
}

// ---------------- upgrade pools: [name, scale => stats]   (scale: Common 1, Rare 1.7, Epic 2.5)
const R = Math.round;
const GENERAL = {
  weapon: {
    metal:   [['Keen Edge', r => ({ dmg: 0.08 * r })], ['Heavy Heft', r => ({ kb: 0.2 * r, finisher: 0.1 * r })],
              ['Serrated', r => ({ bleed: R(2 * r) })], ['Brutal', r => ({ crit: 0.07 * r })]],
    wood:    [['Balanced', r => ({ speed: 0.07 * r })], ['Long Reach', r => ({ range: 0.08 * r })],
              ['Quickdraw', r => ({ dashStrike: 0.25 * r })], ['Featherlight', r => ({ speed: 0.04 * r, charge: 0.08 * r })]],
    stone:   [['Crushing', r => ({ finisher: 0.18 * r })], ['Whetted', r => ({ dmg: 0.05 * r, speed: 0.03 * r })],
              ['Concussive', r => ({ bigStun: 0.25 * r })], ['Impact Ring', r => ({ pushRing: R(3 * r) })]],
    leather: [['Wrapped Grip', r => ({ charge: 0.12 * r })], ['Supple Grip', r => ({ speed: 0.04 * r, charge: 0.06 * r })],
              ['Bloodthirst', r => ({ lifeOnKill: R(2 * r) })], ['Hunter\'s Mark', r => ({ execute: 0.2 * r })]],
    string:  [['Taut', r => ({ chargeDmg: 0.15 * r })], ['Lashed', r => ({ range: 0.05 * r, kb: 0.1 * r })],
              ['Hook', r => ({ hook: 0.3 * r })], ['Precise', r => ({ crit: 0.05 * r, range: 0.03 * r })]],
    ess_ember: [['Searing', r => ({ burn: 1.2 * r })], ['Kindled', r => ({ burn: 0.6 * r, dmg: 0.04 * r })],
                ['Fireburst', r => ({ emberKill: R(6 * r) })], ['Scorched Earth', r => ({ firePatch: 1.2 * r })]],
    ess_frost: [['Frostbite', r => ({ chill: 1.2 * r })], ['Rime', r => ({ chill: 0.6 * r, kb: 0.1 * r })],
                ['Shatter', r => ({ shatter: 0.15 * r, chill: 0.4 * r })], ['Deep Freeze', r => ({ deepFreeze: 0.5 * r, chill: 0.4 * r })], ['Icicles', r => ({ icicles: 1 + R(r) })]],
    ess_storm: [['Static', r => ({ static: 4 * r })], ['Charged', r => ({ static: 2 * r, speed: 0.03 * r })],
                ['Chain Lightning', r => ({ chain: 1 + R(r) })], ['Thunderclap', r => ({ thunderKill: R(7 * r) })]],
    ess_moon:  [['Moonlit', r => ({ lunar: 6 * r })], ['Crescent', r => ({ lunar: 3 * r, finisher: 0.08 * r })],
                ['Lunar Leech', r => ({ leech: 0.12 * r })], ['Star Seekers', r => ({ motes: 1 + R(r) })]],
    ess_gale:  [['Gusting', r => ({ gust: 0.3 * r })], ['Tailwind', r => ({ gust: 0.15 * r, speed: 0.04 * r })],
                ['Cyclone', r => ({ cyclone: R(2 * r) })], ['Windwalker', r => ({ haste: 0.12 * r })]],
    ess_venom: [['Venomous', r => ({ poison: 1.5 * r })], ['Toxic', r => ({ poison: 0.8 * r, dmg: 0.03 * r })],
                ['Plague', r => ({ plague: 2 * r, poison: 0.5 * r })], ['Corrode', r => ({ corrode: 0.15 * r, poison: 0.5 * r })]],
    ess_stone: [['Quaking', r => ({ quake: 7 * r })], ['Bedrock', r => ({ quake: 3 * r, kb: 0.1 * r })],
                ['Fissure', r => ({ fissure: R(4 * r) })], ['Stonehide', r => ({ guardOnHit: R(1 * r) || 1 })]],
  },
  armor: {
    metal:   [['Reinforced', r => ({ def: 3 * r })], ['Riveted', r => ({ def: 2 * r, maxHp: 4 * r })], ['Barbed', r => ({ thorns: 0.15 * r })]],
    wood:    [['Braced', r => ({ maxHp: 6 * r })], ['Light Frame', r => ({ def: 1 * r, speed: 0.02 * r })], ['Regrowth', r => ({ healUp: 0.1 * r })]],
    stone:   [['Bulwark', r => ({ maxHp: 10 * r, speed: -0.01 })], ['Fortified', r => ({ def: 2 * r, maxHp: 3 * r })], ['Stoneskin', r => ({ guard: R(4 * r) })]],
    leather: [['Padded', r => ({ def: 1 * r, speed: 0.02 * r })], ['Nimble', r => ({ dashCd: 0.06 * r })], ['Evasive', r => ({ dashIfr: 0.06 * r })]],
    string:  [['Stitched', r => ({ speed: 0.03 * r })], ['Tailored', r => ({ dashCd: 0.04 * r, cdr: 2 * r })], ['Lucky Charm', r => ({ dodge: 0.04 * r })]],
  },
  rune: {
    metal:   [['Empowered', r => ({ dmg: 0.1 * r })], ['Hardened', r => ({ dmg: 0.06 * r, area: 0.04 * r })]],
    wood:    [['Quickened', r => ({ cdr: 0.06 * r })], ['Swift', r => ({ cdr: 0.04 * r, dmg: 0.03 * r })], ['Echo', r => ({ refund: 0.1 * r })]],
    stone:   [['Expanded', r => ({ area: 0.1 * r })], ['Weighty', r => ({ area: 0.06 * r, dmg: 0.04 * r })], ['Crushing', r => ({ stagger: 0.2 * r })]],
    leather: [['Steady', r => ({ cdr: 0.04 * r, dmg: 0.04 * r })], ['Supple', r => ({ cdr: 0.05 * r, area: 0.03 * r })], ['Siphon', r => ({ siphon: 0.06 * r })]],
    string:  [['Focused', r => ({ dmg: 0.06 * r, area: 0.05 * r })], ['Woven', r => ({ dmg: 0.04 * r, cdr: 0.03 * r })], ['Twin Cast', r => ({ twin: 0.1 * r })]],
  },
};
// Armor essences: resist it, hit back with it when struck, power up that element, plus one dash/kill effect per element.
const ARMOR_EXTRA = {
  ember: ['Fire Trail', r => ({ trail_ember: 2 * r })],
  frost: ['Frost Trail', r => ({ trail_frost: 1 * r })],
  storm: ['Static Dash', r => ({ dashZap: R(5 * r) })],
  moon:  ['Lunar Step', r => ({ killReset: 0.25 * r })],
  gale:  ['Updraft', r => ({ dashGust: R(3 * r) })],
  venom: ['Venom Trail', r => ({ trail_venom: 1.5 * r })],
  stone: ['Rumble Step', r => ({ dashQuake: R(5 * r) })],
};
for (const el of Object.keys(ESSENCE_NAME)) {
  const N = ESSENCE_NAME[el];
  GENERAL.armor['ess_' + el] = [
    [N + ' Ward', r => ({ ['ward_' + el]: 15 * r })],
    [N + ' Shell', r => ({ ['shell_' + el]: 4 * r })],
    [N + ' Attuned', r => ({ ['attune_' + el]: 0.1 * r })],
    ARMOR_EXTRA[el],
  ];
}
// Rune essences: its own element makes it stronger; another element adds that element's effect to it.
const INFUSE = { ember: r => 1.5 * r, frost: r => 1.5 * r, venom: r => 1.5 * r, storm: r => 0.15 * r, stone: r => 0.25 * r, moon: r => 0.08 * r, gale: r => 0.3 * r };
function runeGeneral(type, runeEl) {
  if (!type.startsWith('ess_')) return GENERAL.rune[type];
  const el = type.slice(4), N = ESSENCE_NAME[el];
  if (el === runeEl) return [['Resonant', r => ({ dmg: 0.15 * r, area: 0.08 * r })], ['Amplified', r => ({ dmg: 0.1 * r, cdr: 0.04 * r })]];
  return [[N + '-Infused', r => ({ ['extra_' + el]: INFUSE[el](r) })], [N + ' Echo', r => ({ ['extra_' + el]: INFUSE[el](r) * 0.6, dmg: 0.04 * r })]];
}

// Upgrades that only exist for one weapon / one armor slot.
const SPECIAL = {
  sword: {
    wood:  [['Flurry', r => ({ comboSpeed: 0.15 * r })]],
    metal: [['Whirlwind', r => ({ spinBoost: 0.25 * r })]],
  },
  dagger: {
    leather: [['Shadowstep', r => ({ lungeDist: 0.3 * r })]],
    string:  [['Fan of Knives', r => ({ knives: 1 + R(r) })]],
  },
  shield: {
    metal: [['Spiked Shield', r => ({ bashDmg: 0.6 * r })]],
    stone: [['Steady Guard', r => ({ parryWin: 0.5 * r })]],
  },
  greatsword: {
    metal: [['Executioner', r => ({ execute: 0.4 * r })]],
    wood:  [['Wide Arcs', r => ({ arc: 0.2 * r })]],
  },
  hammer: {
    stone: [['Shockwave', r => ({ stunAll: 0.3 * r })]],
    metal: [['Aftershock', r => ({ aftershock: 0.5 * r })]],
  },
  bow: {
    string: [['Multishot', r => ({ multi: Math.max(1, R(r * 0.8)) })]],
    wood:   [['Longbow', r => ({ pierce: R(r), arrowSpeed: 0.2 * r })]],
  },
  spear: {
    wood:  [['Long Shaft', r => ({ thrustRange: 0.2 * r })]],
    metal: [['Impale', r => ({ altStun: 0.5 * r })]],
  },
  gauntlets: {
    leather: [['Flurry', r => ({ comboSpeed: 0.2 * r })]],
    stone:   [['Earthbreaker', r => ({ waveBoost: 0.4 * r })]],
  },
  glaive: {
    string: [['Ricochet', r => ({ bounces: R(r) })]],
    metal:  [['Razor Edge', r => ({ hoverBoost: 0.5 * r })]],
  },
  scythe: {
    wood:     [['Long Crescent', r => ({ waveBoost: 0.4 * r })]],
    ess_moon: [['Soul Reap', r => ({ lifeOnKill: R(2 * r) })]],
  },
  flail: {
    metal:  [['Spiked Ball', r => ({ whirlDmg: 0.5 * r })]],
    string: [['Long Chain', r => ({ whirlRadius: 0.3 * r })]],
  },
  boots: {
    leather: [['Fleetfoot', r => ({ dashDist: 0.2 * r })]],
    stone:   [['Shoulder Charge', r => ({ dashHit: 6 * r })]],
  },
  helmet: {
    string: [['Clarity', r => ({ cdr: 4 * r })]],
    metal:  [['Steadfast', r => ({ iframesUp: 0.25 * r })]],
  },
  chest: {
    stone: [['Second Wind', r => ({ secondWind: 10 * r })]],
    metal: [['Thorns', r => ({ thorns: 0.3 * r })]],
  },
};
const gearKey = type => kindOf(type) === 'armor' ? ARMOR[type].slot : WEAPONS[type]?.base || type;
// which materials have a special upgrade for this item (shown with a star in the menu)
export const hasSpecial = (it, matType) => !!SPECIAL[gearKey(it.type)]?.[matType];

// Effects a piece of gear has on its own (better weapons, armor sets), as stats.
export const innateOf = type => (WEAPONS[type] || ARMOR[type] || ACCESSORIES[type])?.innate || null;
// Everything an accessory does, in words (armor-like stats, weapon-like stats, its ability).
export const describeAcc = type => { const a = ACCESSORIES[type]; return [a.innate && describe(Object.fromEntries(Object.entries(a.innate).filter(([k]) => k !== 'twin')), 'armor'), a.wstats && describe(a.wstats, 'weapon')].filter(Boolean).join(', '); };

// ---------------- describing stats in words
const pct = v => R(v * 100) + '%';
const sec = v => (R(v * 10) / 10) + 's';
export function describe(stats, kind) {
  const out = [];
  for (const [k, v] of Object.entries(stats)) {
    const [base, el] = k.split('_'), E = el && ESSENCE_NAME[el];
    const line = {
      dmg: `+${pct(v)} damage`, range: `+${pct(v)} reach`, kb: `+${pct(v)} knockback`,
      speed: kind === 'armor' || kind === 'accessory' ? `${v > 0 ? '+' : ''}${pct(v)} move speed` : `attacks ${pct(v)} faster`,
      finisher: `big hits +${pct(v)} damage`, charge: `charge ${pct(v)} faster`, chargeDmg: `charged attacks +${pct(v)} damage`,
      burn: `hits burn (${sec(v)})`, chill: `hits slow (${sec(v)})`, poison: `hits poison (${sec(v)})`,
      static: `every 3rd hit zaps 2 enemies (${R(v)})`, lunar: `big hits burst with moonlight (${R(v)})`,
      gust: `+${pct(v)} knockback`, quake: `big hits quake the ground (${R(v)})`,
      def: `+${R(v)}% protection`, maxHp: `+${R(v)} max HP`, dashCd: `dash cooldown -${pct(v)}`,
      cdr: kind === 'armor' || kind === 'accessory' ? `rune cooldowns -${R(v)}%` : `cooldown -${pct(v)}`, area: `+${pct(v)} area`,
      ward: `-${R(v)}% ${E} damage taken`, shell: `when hit: ${E} burst (${R(v)})`, attune: `${E} effects +${pct(v)}`,
      extra: { ember: `also burns (${sec(v)})`, frost: `also slows (${sec(v)})`, venom: `also poisons (${sec(v)})`, storm: `+${pct(v * 0.4)} damage`,
        stone: `+${pct(v * 0.4)} damage`, moon: `+${pct(v)} damage`, gale: `+${pct(v)} knockback` }[el],
      bleed: `hits make enemies bleed (${R(v)}/tick)`, crit: `${pct(v)} chance to deal double damage`, dashStrike: `+${pct(v)} damage right after a dash`,
      bigStun: `big hits +${pct(v * 0.4)} damage`, pushRing: `big hits blast nearby enemies away (${R(v)})`, hook: `big hits pull enemies to you`,
      emberKill: `kills explode in flames (${R(v)})`, firePatch: `big hits leave burning ground (${sec(v)})`,
      shatter: `+${pct(v)} damage to chilled enemies`, deepFreeze: `big hits freeze chilled enemies (${sec(v)})`, icicles: `big hits fire ${R(v)} ice shards`,
      chain: `big hits chain lightning to ${R(v)} enemies`, thunderKill: `kills call down lightning (${R(v)})`,
      leech: `${pct(v)} chance per hit to heal 3`, motes: `big hits release ${R(v)} homing stars`,
      cyclone: `big hits spawn a pulling whirlwind (${R(v)})`, haste: `hits give +${pct(v)} move speed`,
      plague: `poisoned enemies you kill burst into a toxic cloud`, corrode: `+${pct(v)} damage to poisoned enemies`,
      fissure: `big hits crack the ground forward (${R(v)})`, guardOnHit: `hits give ${R(v)} guard`,
      regen: `healing +${pct(v * 0.4)}`, healUp: `healing +${pct(v)}`, dodgeHeal: `dodging an attack heals ${R(v)}`, castHeal: `casting a rune heals ${R(v)}`, guard: `${R(v)} guard that refills when you're not hit`, dashIfr: `+${sec(v)} dash invulnerability`,
      dodge: `${pct(v)} chance to dodge a hit`, trail: `dashing leaves ${{ ember: 'fire', frost: 'frost', venom: 'poison' }[el] || E} behind`,
      dashZap: `dashing ends in a lightning zap (${R(v)})`, killReset: `${pct(v)} chance a kill resets your dash`,
      dashGust: `dashing blasts enemies away (${R(v)})`, dashQuake: `dashing ends in a quake (${R(v)})`,
      refund: `${pct(v)} chance of no cooldown`, stagger: `+${pct(v * 0.4)} damage`, siphon: `${pct(v)} of damage heals you`, twin: `${pct(v)} chance to cast twice`,
      // gear-specific
      comboSpeed: `combo ${pct(v)} faster`, spinBoost: `spin slash +${pct(v)} reach & damage`, lungeDist: `stab-dash ${pct(v)} farther`,
      knives: `charged dash throws ${R(v)} knives`, bashDmg: `bash +${pct(v)} damage`, parryWin: `parry window +${pct(v)}`,
      execute: `+${pct(v)} damage to weakened enemies`, arc: `+${pct(v)} swing width`, stunAll: `+${pct(v * 0.4)} damage`,
      aftershock: `slams leave an aftershock (${pct(v)})`, multi: `quick shots +${R(v)} arrow`, pierce: `arrows pierce +${R(v)}`,
      arrowSpeed: `arrows ${pct(v)} faster`, thrustRange: `thrusts reach ${pct(v)} farther`, altStun: `charged thrust +${pct(v * 0.4)} damage`,
      waveBoost: `waves +${pct(v)} bigger & stronger`, bounces: `throws ricochet ${R(v)}x`, hoverBoost: `hover +${pct(v)} longer & harder`,
      lifeOnKill: `kills heal ${R(v)} HP`, whirlDmg: `whirl +${pct(v)} damage`, whirlRadius: `whirl +${pct(v)} wider`,
      dashDist: `dash ${pct(v)} farther`, dashHit: `dashing through enemies hits them (${R(v)})`,
      iframesUp: `+${sec(v)} safety after being hit`, secondWind: `once per room, survive a fatal hit (+${R(v)} HP)`, thorns: `attackers take ${pct(v)} back`,
    }[base];
    if (line) out.push(line);
  }
  return out.join(', ');
}

// ---------------- rolling upgrades
export const RARITY = TIER_NAME.map((name, i) => ({ name, color: TIER_COLOR[i], scale: [1, 1.7, 2.5, 3.4, 4.3][i] }));

// Random gear for chests and shops. Rarer gear gets likelier deeper in the crypt (`boost` = extra depth).
// Runes found (or given by the witch) in the harder dungeons come already forged up once: Tier II.
export const foundTier = type => type.startsWith('rune_') && G.depth && G.tierBase > 1 ? 2 : 1;
// Gold is worth more in the harder dungeons, to keep up with their prices (each coin counts 1.5x in the Hollows).
export const goldScale = () => G.depth && G.tierBase > 1 ? 1 + (G.tierBase - 1) * 0.25 : 1;
export function rollGear({ kinds = ['weapon', 'armor', 'accessory'], boost = 0, exclude = [] } = {}) {
  const d = G.tier + boost;
  const weight = [10, 2 + d * 1.8, 0, 0]; // the Crypt: only Common and Rare, however good the chest
  if (G.depth && G.tierBase > 1) { weight[0] = 0; weight[1] = 4; weight[2] = 1 + boost * 0.4; weight[3] = 0; } // the Hollows: only Rare and Epic, mostly Rare
  if (G.depth && G.tierBase > 4) { weight[1] = 1; weight[2] = 6; weight[3] = 0.35 + Math.max(0, G.tier - G.tierBase) * 0.35 + boost * 0.25; } // the Gloamwood: mostly Epic, and a Legendary now and then (more often deeper in)
  let r = Math.random() * weight.reduce((a, b) => a + b), q = 0;
  while (q < 3 && r >= weight[q]) r -= weight[q++];
  const owned = new Set(G.items.map(i => i.type));
  for (let tries = q; tries >= 0; tries--) { // fall back to a lower rarity if there's nothing of this one
    const all = Object.keys(RECIPES).filter(t => kinds.includes(kindOf(t)) && rarityOf(t) === tries && !exclude.includes(t));
    if (!all.length) continue;
    // pick the kind first (weapon / armor / rune, evenly), so the long list of runes doesn't crowd out gear
    const ks = [...new Set(all.map(kindOf))], k = ks[Math.floor(Math.random() * ks.length)];
    const pool = all.filter(t => kindOf(t) === k);
    const fresh = pool.filter(t => !owned.has(t)), from = fresh.length ? fresh : pool;
    return from[Math.floor(Math.random() * from.length)];
  }
  return 'sword';
}
const shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(v => v[1]);

// Up to 3 upgrades from one material (key "type#quality"). At least one is gear-specific when that material has one.
export function rollUpgrades(it, key) {
  const [type, q] = key.split('#'), rarity = Number(q), kind = kindOf(it.type);
  const taken = new Set((it.upgrades || []).map(u => u.name));
  const gen = shuffle((kind === 'rune' ? runeGeneral(type, RUNES[it.type.slice(5)].el) : GENERAL[kind === 'accessory' ? 'armor' : kind][type] || []).filter(t => !taken.has(t[0])));
  const sp = shuffle((SPECIAL[gearKey(it.type)]?.[type] || []).filter(t => !taken.has(t[0])));
  const picks = [];
  if (sp.length) picks.push(sp.pop());
  while (picks.length < 3 && (gen.length || sp.length)) picks.push((gen.length ? gen : sp).pop());
  return picks.map(([name, make]) => {
    const stats = make(RARITY[rarity].scale);
    for (const k in stats) stats[k] = R(stats[k] * 100) / 100;
    return { name, rarity, stats, desc: describe(stats, kind), special: !!SPECIAL[gearKey(it.type)]?.[type]?.some(t => t[0] === name) };
  });
}

// ---------------- the menu
const $ = id => document.getElementById(id);
export const GEAR_UPGRADES = false;
const F = { tab: 'craft', cat: 'weapon', sel: null, item: null, mat: null, options: null, msg: '', only: false, fuse: null };
// Your items, rarest first (the sort keeps the order you got them in for items of the same rarity).
export const byRarity = items => items.slice().sort((a, b) => itemRarity(b) - itemRarity(a));

export function nearForge() { if (G.player === G.me && !G.lessonOk?.('forge')) return false; const f = G.forge, p = G.player; return f && p && !p.dead && Math.hypot(p.x - (f.x + 2), p.y - f.y) < 40; }
export function openForge() {
  G.forgeOpen = true; F.options = null; F.mat = null; F.msg = '';
  if (G.lessonForge?.()) { F.tab = 'craft'; F.cat = 'weapon'; F.only = true; F.sel = null; } // (your very first weapon: just what you can make)
  $('forge').classList.add('show'); render(); uiSfx('open'); uiSfx('block');
}
export function closeForge() {
  if (F.options) return; // pick one of the offered upgrades first
  G.forgeOpen = false; $('forge').classList.remove('show'); uiSfx('close');
}

const chips = (cost, check = true) => Object.entries(cost).map(([t, n]) =>
  `<span class="chip ${check && have(matKey(t)) < n ? 'short' : ''}" title="${matName(matKey(t))}"><img src="${matIconURL(t)}" alt="">${n}</span>`).join('');
const worn = () => new Set(['main', 'helmet', 'chest', 'boots', 'rune1', 'rune2'].map(s => G.equip[s]));
const cell = (it, sel) => `<div class="slot filled r${itemRarity(it)} ${sel ? 'sel' : ''}" style="--rar:${TIER_COLOR[itemRarity(it)]}" data-item="${it.id}" title="${itemName(it)}"><img src="${iconURL(it.type, it.tier)}" alt="">` +
  `${worn().has(it.id) ? '<i class="worn"></i>' : ''}${it.upgrades?.length ? `<b class="plus">+${it.upgrades.length}</b>` : ''}</div>`;
const pips = it => kindOf(it.type) === 'rune'
  ? [1, 2, 3].map(t => `<i class="pip" ${t <= (it.tier || 1) ? `style="background:${TIER_COLOR[t - 1]}"` : ''}></i>`).join('')
  : Array.from({ length: slotsOf(it) }, (_, i) => { const u = it.upgrades?.[i]; return `<i class="pip" ${u ? `style="background:${TIER_COLOR[u.rarity]}" title="${u.name}: ${u.desc}"` : ''}></i>`; }).join('');
const bigIcon = (type, tier) => `<div class="big"><img src="${iconURL(type, tier)}" alt=""></div>`;

// Materials: one row per type, one cell per quality.
function matsPanel() {
  const it = F.tab === 'upgrade' && !F.options ? itemById(F.item) : null;
  const full = it && (it.upgrades?.length || 0) >= slotsOf(it);
  const parts = `<div class="mrow parts">` + [SHARD, ...TROPHIES, ...PARTS].map(t => { const k = matKey(t), n = have(k);
    return `<span class="mpart ${n ? '' : 'none'}" style="border-color:${TIER_COLOR[matTier(k)]}" title="${matName(k)}: from ${MATERIALS[splitKey(k).type].from}"><img src="${matIconURL(k)}" alt="">${n}</span>`; }).join('') + '</div>';
  return parts + MAT_TYPES.map(t => {
    const star = it && hasSpecial(it, t) ? '<b class="star" title="has a special upgrade for this item">★</b>' : '';
    return `<div class="mrow"><span class="mtype" title="${MATERIALS[t].names[0]}"><img src="${matIconURL(t)}" alt="">${star}</span>` + QUALITIES.map(q => {
      const k = matKey(t, q), n = have(k), can = it && !full && n >= upgradeCost(it, t);
      return `<span class="mq ${n ? '' : 'none'} ${can ? 'pick' : ''} ${F.mat === k ? 'sel' : ''}" style="border-color:${TIER_COLOR[q]}" data-mat="${can ? k : ''}" title="${matName(k)}">${n}</span>`;
    }).join('') + '</div>';
  }).join('');
}

function render() {
  for (const t of document.querySelectorAll('#forge .tabs span')) t.classList.toggle('on', t.dataset.tab === F.tab);
  $('forge-mats').style.display = F.tab === 'upgrade' ? 'none' : '';
  $('forge-mats').innerHTML = matsPanel();
  $('forge-main').innerHTML = F.tab === 'craft' ? renderCraft() : F.tab === 'upgrade' ? renderUpgrade() : F.tab === 'fuse' ? renderFuse() : renderScrap();
  $('forge-hint').textContent = F.msg;
}

function renderCraft() {
  const cats = ['weapon', 'armor', 'accessory', 'rune'].map(c => `<span class="cat ${F.cat === c ? 'on' : ''}" data-cat="${c}">${{ weapon: 'WEAPONS', armor: 'ARMOR', accessory: 'TRINKETS', rune: 'RUNES' }[c]}</span>`).join('');
  const fam = t => WEAPONS[t] ? Object.keys(FAMILY).indexOf(WEAPONS[t].base) : 0;
  // rarest first, then by weapon family; "craftable only" hides what you can't make right now
  const types = Object.keys(RECIPES).filter(t => kindOf(t) === F.cat && (!F.only || canCraft(t)))
    .sort((a, b) => rarityOf(b) - rarityOf(a) || fam(a) - fam(b));
  const toggle = `<span class="cat only ${F.only ? 'on' : ''}" data-act="only" title="show only what you can make right now">${F.only ? '☑' : '☐'} CRAFTABLE</span>`;
  const grid = !types.length ? '<p class="fempty">Nothing you can make yet. Find more materials!</p>' : types.map(t =>
    `<div class="slot filled r${rarityOf(t)} ${F.sel === t ? 'sel' : ''} ${canCraft(t) ? '' : 'dim'}" data-recipe="${t}" title="${baseName(t)}" style="--rar:${TIER_COLOR[rarityOf(t)]}"><img src="${iconURL(t)}" alt=""></div>`).join('');
  let d = '<div class="big empty"></div>';
  if (F.sel) {
    const r = rarityOf(F.sel);
    const inn = innateOf(F.sel);
    d = `${bigIcon(F.sel)}<h4 style="color:${TIER_COLOR[r]}">${baseName(F.sel)}</h4><p class="rar" style="color:${TIER_COLOR[r]}">${TIER_NAME[r]}</p>` +
      (ACCESSORIES[F.sel] ? `<p class="innate">${ACC_SLOTS[ACCESSORIES[F.sel].slot]}: ${[describeAcc(F.sel), ACCESSORIES[F.sel].adesc].filter(Boolean).join('. ')}</p>` : inn ? `<p class="innate">${describe(inn, F.cat)}</p>` : '') +
      `<div class="chips">${chips(freshCost(F.sel))}</div>` +
      `<button class="fbtn" data-act="craft" ${canAfford(freshCost(F.sel)) ? '' : 'disabled'}>FORGE</button>`;
  }
  return `<div class="fleft"><div class="cats">${cats}${toggle}</div><div class="fgrid">${grid}</div></div><div class="fcenter">${d}</div>`;
}

function renderUpgrade() {
  const it = itemById(F.item);
  if (F.options) {
    return `<div class="cards">` + F.options.map((o, i) =>
      `<div class="card" data-pick="${i}" style="border-color:${TIER_COLOR[o.rarity]}"><img class="uicon" src="${upgradeIconURL(o)}" alt=""><b style="color:${TIER_COLOR[o.rarity]}">${o.special ? '★ ' : ''}${o.name}</b><p>${o.desc}</p></div>`).join('') + '</div>';
  }
  const list = GEAR_UPGRADES ? G.items : G.items.filter(i => kindOf(i.type) === 'rune'); // (only runes while gear upgrades are shelved)
  const grid = byRarity(list).map(i => cell(i, i.id === F.item)).join('') || '<p class="fempty">No runes yet. Find them in the crypt, or forge one.</p>';
  let d = '<div class="big empty"></div>';
  if (it && kindOf(it.type) === 'rune') {
    const k = it.type.slice(5), tier = it.tier || 1, el = RUNES[k].el;
    let next = '<div class="uprow"><span class="mname muted">MAX TIER</span></div>';
    if (tier < 3) {
      const key = runeTierKey(it), n = have(key), ok = n >= RUNE_TIER_COST && have(SHARD) >= SHARD_COST, [nm, bonus] = RUNE_TIERS[k][tier];
      next = `<div class="tiernext"><b style="color:${TIER_COLOR[tier]}">▲ ${nm}</b><p>${bonus}</p><p class="muted">+${Math.round((TIER_MUL[tier] / TIER_MUL[tier - 1] - 1) * 100)}% damage, bigger, shorter cooldown</p></div>` +
        `<div class="uprow"><div class="anvil" style="border-color:${TIER_COLOR[tier]}"><img src="${matIconURL('ess_' + el)}" alt=""><span class="${ok ? '' : 'short'}">×${RUNE_TIER_COST}</span></div>` +
        `<span class="mname" style="color:${TIER_COLOR[tier]}">${matName(key)} <span class="muted">(${n})</span></span>${shardChip()}<button class="fbtn" data-act="tierup" ${ok ? '' : 'disabled'}>FORGE</button></div>`;
    }
    d = `<div class="uphead">${bigIcon(it.type, it.tier)}<div class="upinfo"><h4>${itemName(it)}</h4><div class="pips">${pips(it)}</div><span class="muted">TIER ${['I', 'II', 'III'][tier - 1]}</span></div></div>` + next;
  } else if (it && GEAR_UPGRADES) {
    const full = (it.upgrades?.length || 0) >= slotsOf(it);
    // every material you own, big enough to click; dimmed when you can't afford the next upgrade with it
    const tiles = MAT_TYPES.flatMap(t => QUALITIES.map(q => ({ t, q, k: matKey(t, q) }))).filter(m => have(m.k) > 0).map(m => {
      const cost = upgradeCost(it, m.t), can = have(m.k) >= cost;
      return `<div class="mtile ${can ? '' : 'dim'} ${F.mat === m.k ? 'sel' : ''}" style="border-color:${TIER_COLOR[m.q]}" data-mat="${can ? m.k : ''}" title="${matName(m.k)}">` +
        `<img src="${matIconURL(m.t)}" alt="">${hasSpecial(it, m.t) ? '<b class="star">★</b>' : ''}<span>${have(m.k)}</span></div>`;
    }).join('');
    const q = F.mat ? Number(F.mat.split('#')[1]) : 0;
    const anvil = F.mat
      ? `<div class="anvil" style="border-color:${TIER_COLOR[q]}"><img src="${matIconURL(F.mat)}" alt=""><span>×${upgradeCost(it, F.mat.split('#')[0])}</span></div><span class="mname" style="color:${TIER_COLOR[q]}">${matName(F.mat)}</span>`
      : `<div class="anvil empty">?</div><span class="mname muted">▼ pick a material</span>`;
    d = `<div class="uphead">${bigIcon(it.type, it.tier)}<div class="upinfo"><h4>${itemName(it)}</h4><div class="pips">${pips(it)}</div>` +
      `<div class="ups">${(it.upgrades || []).map(u => `<span style="color:${TIER_COLOR[u.rarity]}" title="${u.desc}"><img class="uicon sm" src="${upgradeIconURL(u)}" alt="">${u.name}</span>`).join('')}</div></div></div>` +
      (full ? '<div class="uprow"><span class="mname muted">no free slots</span></div>'
        : `<div class="uprow">${anvil}${shardChip()}<button class="fbtn" data-act="roll" ${F.mat && have(SHARD) >= SHARD_COST ? '' : 'disabled'}>FORGE</button></div>` +
          (have(SHARD) < SHARD_COST ? '<p class="fempty">Upgrading takes a MOONSTONE SHARD. Find them on bosses, elite monsters, in treasure and cleared rooms.</p>' : '') +
          `<div class="mpick">${tiles}</div>`);
  }
  return `<div class="fleft"><div class="fgrid">${grid}</div></div><div class="fcenter ${it ? 'up' : ''}">${d}</div>`;
}

const shardChip = () => `<span class="chip ${have(SHARD) >= SHARD_COST ? '' : 'short'}" title="Moonstone Shard (you have ${have(SHARD)})"><img src="${matIconURL(SHARD)}" alt="">${SHARD_COST}</span>`;

// FUSE: pick a material you have, see what it fuses into. Plus: any 20 monster parts (SHARD_PARTS) -> 1 Moonstone Shard.
const SHARD_PARTS = 20;
const partsFor = n => { // which parts to use up for a shard: the ones you have the most of
  const pool = PARTS.flatMap(p => Array(have(matKey(p))).fill(matKey(p))), out = {};
  const sorted = PARTS.map(p => matKey(p)).sort((a, b) => have(b) - have(a));
  let left = n; for (const k of sorted) { const take = Math.min(have(k), left); if (take) { out[k] = take; left -= take; } }
  return pool.length >= n ? out : null;
};
const canPay = cost => Object.entries(cost).every(([k, n]) => have(k) >= n);
const timesCanPay = cost => Math.min(...Object.entries(cost).map(([k, n]) => Math.floor(have(k) / n))); // how many fuses you can afford
const shardsCanFuse = () => Math.floor(PARTS.reduce((s, p) => s + have(matKey(p)), 0) / SHARD_PARTS);
function renderFuse() {
  const keys = MAT_TYPES.flatMap(t => QUALITIES.slice(0, 3).map(q => matKey(t, q))).filter(k => have(k) > 0);
  const grid = keys.map(k => { const f = fuseRecipe(k), ok = f && canPay(f.cost);
    return `<div class="mtile ${ok ? '' : 'dim'} ${F.fuse === k ? 'sel' : ''}" style="border-color:${TIER_COLOR[splitKey(k).q]}" data-fuse="${k}" title="${matName(k)}"><img src="${matIconURL(k)}" alt=""><span>${have(k)}</span></div>`; }).join('')
    || '<p class="fempty">No materials to fuse.</p>';
  let d = '<div class="big empty"></div><p class="muted">Pick a material to fuse it into a better one.</p>';
  const f = F.fuse && fuseRecipe(F.fuse);
  if (f) {
    const q = splitKey(f.out).q;
    d = `<div class="big"><img src="${matIconURL(f.out)}" alt=""></div><h4 style="color:${TIER_COLOR[q]}">${matName(f.out)}</h4><p class="rar" style="color:${TIER_COLOR[q]}">${TIER_NAME[q]}</p>` +
      `<div class="chips">${Object.entries(f.cost).map(([k, n]) => `<span class="chip ${have(k) < n ? 'short' : ''}" title="${matName(k)}"><img src="${matIconURL(k)}" alt="">${n}</span>`).join('')} → 1</div>` +
      `<div class="fbtns"><button class="fbtn" data-act="fuse" ${canPay(f.cost) ? '' : 'disabled'}>FUSE</button>` +
      `<button class="fbtn" data-act="fuseall" ${timesCanPay(f.cost) > 1 ? '' : 'disabled'}>FUSE ALL${timesCanPay(f.cost) > 1 ? ` (${timesCanPay(f.cost)})` : ''}</button></div>`;
  }
  const pc = partsFor(SHARD_PARTS);
  const shardRow = `<div class="fuseshard"><img src="${matIconURL(SHARD)}" alt=""><span>${SHARD_PARTS} monster parts → 1 Moonstone Shard</span>` +
    `<button class="fbtn" data-act="fuseshard" ${pc ? '' : 'disabled'}>FUSE</button>` +
    `<button class="fbtn" data-act="fuseshardall" ${shardsCanFuse() > 1 ? '' : 'disabled'}>ALL${shardsCanFuse() > 1 ? ` (${shardsCanFuse()})` : ''}</button></div>`;
  return `<div class="fleft"><div class="fgrid mats">${grid}</div>${shardRow}</div><div class="fcenter">${d}</div>`;
}

function renderScrap() {
  const grid = byRarity(G.items).map(i => cell(i, i.id === F.item)).join('');
  const it = itemById(F.item);
  const d = it ? `${bigIcon(it.type, it.tier)}<h4>${itemName(it)}</h4><div class="chips">→ ${chips(scrapValue(it), false)}</div><button class="fbtn danger" data-act="scrap">SCRAP</button>` : '<div class="big empty"></div>';
  return `<div class="fleft"><div class="fgrid">${grid}</div></div><div class="fcenter">${d}</div>`;
}

function onClick(e) {
  const t = e.target.closest('[data-tab],[data-cat],[data-recipe],[data-item],[data-mat],[data-act],[data-pick],[data-fuse]');
  if (!t || !G.forgeOpen) return;
  const d = t.dataset;
  F.msg = '';
  if (G.lessonForge?.() && (d.tab && d.tab !== 'craft' || d.cat && d.cat !== 'weapon')) { F.msg = 'A WEAPON FIRST'; render(); return; }
  if (d.tab && !F.options) { F.tab = d.tab; F.sel = null; F.item = null; F.mat = null; F.fuse = null; }
  else if (d.fuse) { F.fuse = d.fuse; sfx.pickup(); }
  else if ((d.act === 'fuse' || d.act === 'fuseall') && F.fuse) {
    const f = fuseRecipe(F.fuse);
    if (!f || !canPay(f.cost)) return;
    const times = d.act === 'fuseall' ? timesCanPay(f.cost) : 1;
    for (const [k, n] of Object.entries(f.cost)) G.materials[k] -= n * times;
    G.materials[f.out] = (G.materials[f.out] || 0) + times; sfx.crystal(); F.msg = `+ ${times > 1 ? times + ' ' : ''}${matName(f.out)}`;
    if (!have(F.fuse)) F.fuse = null;
  } else if (d.act === 'fuseshard' || d.act === 'fuseshardall') {
    let times = 0;
    do { const pc = partsFor(SHARD_PARTS); if (!pc) break; for (const [k, n] of Object.entries(pc)) G.materials[k] -= n; times++; } while (d.act === 'fuseshardall');
    if (!times) return;
    G.materials[SHARD] = (G.materials[SHARD] || 0) + times; sfx.crystal(); sfx.chargeFull(); F.msg = `+ ${times > 1 ? times + ' Moonstone Shards' : 'Moonstone Shard'}`;
  }
  else if (d.cat) { F.cat = d.cat; F.sel = null; }
  else if (d.act === 'only') { F.only = !F.only; sfx.pickup(); if (F.only && F.sel && !canCraft(F.sel)) F.sel = null; }
  else if (d.recipe) F.sel = d.recipe;
  else if (d.item && !F.options) { F.item = Number(d.item); F.mat = null; }
  else if (d.mat) { F.mat = F.mat === d.mat ? null : d.mat; sfx.pickup(); }
  else if (d.act === 'craft' && F.sel && canAfford(freshCost(F.sel))) {
    pay(freshCost(F.sel)); const it = addItem(F.sel); sfx.chest(); F.msg = `+ ${baseName(F.sel)}`;
    if (WEAPONS[F.sel] && !G.equip.main) { G.equip.main = it.id; F.msg += ' (EQUIPPED)'; } // empty-handed: take it straight away
    G.player.refreshStats?.();
  } else if (d.act === 'roll' && F.item && F.mat && GEAR_UPGRADES) {
    const it = itemById(F.item), cost = upgradeCost(it, F.mat.split('#')[0]);
    if (have(F.mat) < cost || have(SHARD) < SHARD_COST) return;
    G.materials[F.mat] -= cost; G.materials[SHARD] -= SHARD_COST; F.options = rollUpgrades(it, F.mat); F.mat = null; sfx.crystal();
  } else if (d.pick !== undefined && F.options) {
    const it = itemById(F.item), o = F.options[Number(d.pick)];
    (it.upgrades = it.upgrades || []).push(o); F.options = null; sfx.chargeFull();
    F.msg = `+ ${o.name}`;
    G.player.refreshStats?.();
  } else if (d.act === 'tierup' && F.item) {
    const it = itemById(F.item), key = runeTierKey(it);
    if ((it.tier || 1) >= 3 || have(key) < RUNE_TIER_COST || have(SHARD) < SHARD_COST) return;
    G.materials[key] -= RUNE_TIER_COST; G.materials[SHARD] -= SHARD_COST; it.tier = (it.tier || 1) + 1; sfx.chargeFull(); sfx.crystal();
    F.msg = `▲ ${itemName(it)}`;
  } else if (d.act === 'scrap' && F.item) {
    const it = itemById(F.item), back = scrapValue(it);
    for (const s of Object.keys(G.equip)) if (G.equip[s] === it.id) G.equip[s] = null;
    for (const [m, n] of Object.entries(back)) G.materials[matKey(m)] = (G.materials[matKey(m)] || 0) + n;
    G.items = G.items.filter(i => i !== it); F.item = null; sfx.guardBreak();
    F.msg = `- ${itemName(it)}`;
    G.player.refreshStats?.();
  }
  render();
  if (G.invOpen) renderInventory();
}

export function initForge() {
  $('forge').addEventListener('mousedown', e => { e.stopPropagation(); onClick(e); });
  $('forge').addEventListener('contextmenu', e => e.preventDefault());
  $('forge-close').addEventListener('mousedown', e => { e.stopPropagation(); closeForge(); });
}
