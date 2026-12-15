// Armor: helmet, chestplate and boots in three weights.
//   light  = leather   (little protection, no slowdown)
//   medium = chainmail (more protection, a touch slower)
//   heavy  = plate     (most protection, slower)
//   arcane = mystic cloth (little protection, shortens rune cooldowns: `cdr` %)
//   lunar  = moonsilver   (strong protection without plate's slowdown)
// `def` is the % of incoming damage each piece blocks. `speed` changes move speed (dash is unaffected).
// With no helmet you wear your hood. A helmet replaces the hood (the chain coif is a chainmail hood).

import { G } from './state.js';

export const ARMOR = {
  // ---- light: leather
  leather_cap:    { name: 'Leather Cap',    slot: 'helmet', tier: 'light',  def: 3,  speed: 0 },
  leather_vest:   { name: 'Leather Vest',   slot: 'chest',  tier: 'light',  def: 5,  speed: 0 },
  leather_boots:  { name: 'Leather Boots',  slot: 'boots',  tier: 'light',  def: 2,  speed: 0.03 },
  // ---- medium: chainmail
  chain_coif:     { name: 'Chain Coif',     slot: 'helmet', tier: 'medium', def: 6,  speed: -0.02 },
  chain_hauberk:  { name: 'Chain Hauberk',  slot: 'chest',  tier: 'medium', def: 10, speed: -0.03 },
  chain_greaves:  { name: 'Chain Greaves',  slot: 'boots',  tier: 'medium', def: 5,  speed: -0.02 },
  // ---- heavy: plate
  iron_helm:      { name: 'Iron Helm',      slot: 'helmet', tier: 'heavy',  def: 9,  speed: -0.04 },
  plate_cuirass:  { name: 'Plate Cuirass',  slot: 'chest',  tier: 'heavy',  def: 15, speed: -0.06 },
  iron_sabatons:  { name: 'Iron Sabatons',  slot: 'boots',  tier: 'heavy',  def: 7,  speed: -0.04 },
  // ---- arcane: mystic cloth
  mystic_hood:     { name: 'Mystic Hood',     slot: 'helmet', tier: 'arcane', def: 2,  speed: 0.02, cdr: 6 },
  mystic_robe:     { name: 'Mystic Robe',     slot: 'chest',  tier: 'arcane', def: 4,  speed: 0.02, cdr: 10 },
  mystic_slippers: { name: 'Mystic Slippers', slot: 'boots',  tier: 'arcane', def: 1,  speed: 0.04, cdr: 4 },
  // ---- lunar: moonsilver
  moon_helm:       { name: 'Moonsilver Helm',    slot: 'helmet', tier: 'lunar', def: 8,  speed: -0.01 },
  moon_plate:      { name: 'Moonsilver Plate',   slot: 'chest',  tier: 'lunar', def: 13, speed: -0.02 },
  moon_greaves:    { name: 'Moonsilver Greaves', slot: 'boots',  tier: 'lunar', def: 6,  speed: 0 },
};
for (const [k, a] of Object.entries(ARMOR)) a.key = k;

export const TIER_NAME = { light: 'Light · Leather', medium: 'Medium · Chainmail', heavy: 'Heavy · Plate', arcane: 'Arcane · Mystic cloth', lunar: 'Lunar · Moonsilver' };

export const armorDef = slot => {
  const it = G.items.find(i => i.id === G.equip[slot]);
  return it ? ARMOR[it.type] || null : null;
};

// Total protection (0..1) and move-speed multiplier from everything worn.
export function armorStats() {
  let def = 0, speed = 0, cdr = 0;
  for (const s of ['helmet', 'chest', 'boots']) { const a = armorDef(s); if (a) { def += a.def; speed += a.speed; cdr += a.cdr || 0; } }
  return { def: def / 100, speed: 1 + speed, cdr: cdr / 100 };
}
