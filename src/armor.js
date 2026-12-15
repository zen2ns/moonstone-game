// Armor: helmet, chestplate and boots in three weights.
//   light  = leather   (little protection, no slowdown)
//   medium = chainmail (more protection, a touch slower)
//   heavy  = plate     (most protection, slower)
//   arcane = mystic cloth (little protection, shortens rune cooldowns: `cdr` %)
//   lunar  = moonsilver   (strong protection without plate's slowdown)
// `def` is the % of incoming damage each piece blocks. `speed` changes move speed (dash is unaffected).
// With no helmet you wear your hood. A helmet replaces the hood (the chain coif is a chainmail hood).

import { G, upgradeStats } from './state.js';
import { blessStats } from './blessings.js';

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

// Everything your armor gives you, including forge upgrades:
//   def (0..1 damage blocked), speed (multiplier), cdr (0..1 rune cooldown cut), maxHp, dashCd (0..1),
//   ward / shell / attune: per element (see forge.js).
export function armorStats() {
  const o = { def: 0, speed: 0, cdr: 0, maxHp: 0, dashCd: 0, ward: {}, shell: {}, attune: {}, trail: {} };
  for (const s of ['helmet', 'chest', 'boots']) {
    const it = G.items.find(i => i.id === G.equip[s]), a = it && ARMOR[it.type];
    if (!a) continue;
    o.def += a.def; o.speed += a.speed; o.cdr += a.cdr || 0;
    for (const [k, v] of Object.entries(upgradeStats(it))) {
      const [base, el] = k.split('_');
      if (el) o[base][el] = (o[base][el] || 0) + v;
      else o[k] = (o[k] || 0) + v;
    }
  }
  const b = blessStats(); // run blessings (moon / blood altars)
  o.def += b.def || 0; o.speed += b.speed || 0; o.cdr += b.cdr || 0; o.maxHp += b.maxHp || 0;
  for (const k of ['regen', 'dodge', 'dashCd']) if (b[k]) o[k] = (o[k] || 0) + b[k];
  return { ...o, def: Math.min(0.75, o.def / 100), speed: 1 + o.speed, cdr: Math.min(0.6, o.cdr / 100) };
}
