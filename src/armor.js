// Armor: helmet, chestplate and boots in three weights.
//   light  = leather   (little protection, no slowdown)
//   medium = chainmail (more protection, a touch slower)
//   heavy  = plate     (most protection, slower)
//   arcane = mystic cloth (little protection, shortens rune cooldowns: `cdr` %)
//   lunar  = moonsilver   (strong protection without plate's slowdown)
// Better sets (rarity 1-3) also have `innate` effects (same stat keys as forge upgrades), and wearing all three
// pieces of a set gives its SETS bonus. Legendary sets each belong to an element.
// `def` is the % of incoming damage each piece blocks. `speed` changes move speed (dash is unaffected).
// With no helmet you wear your hood. A helmet replaces the hood (the chain coif is a chainmail hood).

import { G, upgradeStats } from './state.js';
import { blessStats } from './blessings.js';
import { accArmorStats } from './acc_data.js';
import { treeArmorStats } from './moontree.js';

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

  // ---- RARE · ranger: forest leathers, fast and light
  ranger_hood:    { name: 'Ranger Hood',    slot: 'helmet', tier: 'ranger', rarity: 1, set: 'ranger', def: 4, speed: 0.02, innate: { dashCd: 0.08 }, lore: 'A green hood with a hawk feather.' },
  ranger_jerkin:  { name: 'Ranger Jerkin',  slot: 'chest',  tier: 'ranger', rarity: 1, set: 'ranger', def: 6, speed: 0.03, innate: { dodge: 0.05 }, lore: 'Leather and a quiver strap.' },
  ranger_boots:   { name: 'Ranger Boots',   slot: 'boots',  tier: 'ranger', rarity: 1, set: 'ranger', def: 3, speed: 0.05, innate: { dashDist: 0.15 }, lore: 'Soft soles for quiet feet.' },
  // ---- RARE · gladiator: bronze, for fighting up close
  gladiator_helm:    { name: 'Gladiator Helm',    slot: 'helmet', tier: 'gladiator', rarity: 1, set: 'gladiator', def: 7,  speed: -0.01, innate: { maxHp: 6 }, lore: 'Bronze with a red crest. The crowd loves it.' },
  gladiator_harness: { name: 'Gladiator Harness', slot: 'chest',  tier: 'gladiator', rarity: 1, set: 'gladiator', def: 10, speed: -0.02, innate: { thorns: 0.15 }, lore: 'A bronze breastplate and a red war skirt.' },
  gladiator_greaves: { name: 'Gladiator Greaves', slot: 'boots',  tier: 'gladiator', rarity: 1, set: 'gladiator', def: 5,  speed: 0,     innate: { dashHit: 6 }, lore: 'Shin guards for shoving through a crowd.' },
  // ---- EPIC · shadow: black cloth, for not getting hit at all
  shadow_cowl:    { name: 'Shadow Cowl',   slot: 'helmet', tier: 'shadow', rarity: 2, set: 'shadow', def: 5, speed: 0.03, innate: { killReset: 0.25 }, lore: 'A masked hood. Only the eyes show.' },
  shadow_garb:    { name: 'Shadow Garb',   slot: 'chest',  tier: 'shadow', rarity: 2, set: 'shadow', def: 8, speed: 0.03, innate: { dodge: 0.08 }, lore: 'Wrapped black cloth with a violet sash.' },
  shadow_treads:  { name: 'Shadow Treads', slot: 'boots',  tier: 'shadow', rarity: 2, set: 'shadow', def: 4, speed: 0.05, innate: { dashIfr: 0.08 }, lore: 'You hear nothing. Then it\'s too late.' },
  // ---- LEGENDARY · Frost Knight (frost)
  frost_crown:    { name: 'Frost Knight Crown',    slot: 'helmet', tier: 'frost', rarity: 3, set: 'frost', element: 'frost', def: 11, speed: -0.02, innate: { ward_frost: 30, attune_frost: 0.2 }, lore: 'A helm crowned with ice that never melts.' },
  frost_plate:    { name: 'Frost Knight Plate',    slot: 'chest',  tier: 'frost', rarity: 3, set: 'frost', element: 'frost', def: 17, speed: -0.03, innate: { shell_frost: 10, maxHp: 10 }, lore: 'Plate armor forged in a glacier.' },
  frost_greaves:  { name: 'Frost Knight Greaves',  slot: 'boots',  tier: 'frost', rarity: 3, set: 'frost', element: 'frost', def: 8,  speed: -0.01, innate: { trail_frost: 2 }, lore: 'Frost spreads wherever they step.' },
  // ---- LEGENDARY · Fire King (ember)
  flame_crown:    { name: 'Fire King Crown',     slot: 'helmet', tier: 'fire', rarity: 3, set: 'fire', element: 'ember', def: 10, speed: -0.01, innate: { ward_ember: 30, attune_ember: 0.25 }, lore: 'A crown of living flame on a crimson helm.' },
  flame_mail:     { name: 'Fire King Mail',      slot: 'chest',  tier: 'fire', rarity: 3, set: 'fire', element: 'ember', def: 15, speed: -0.02, innate: { shell_ember: 10, castHeal: 1 }, lore: 'Gold-trimmed plate, warm as a hearth.' },
  flame_sabatons: { name: 'Fire King Sabatons',  slot: 'boots',  tier: 'fire', rarity: 3, set: 'fire', element: 'ember', def: 7,  speed: 0,     innate: { trail_ember: 3 }, lore: 'They leave burning footprints.' },
  // ---- LEGENDARY · Storm Lord (storm)
  storm_helm:     { name: 'Storm Lord Helm',  slot: 'helmet', tier: 'storm', rarity: 3, set: 'storm', element: 'storm', def: 9,  speed: 0,    innate: { ward_storm: 30, attune_storm: 0.25 }, lore: 'Horns of gold that call the lightning.' },
  storm_mail:     { name: 'Storm Lord Mail',  slot: 'chest',  tier: 'storm', rarity: 3, set: 'storm', element: 'storm', def: 13, speed: 0,    innate: { shell_storm: 10, cdr: 8 }, lore: 'Slate plate humming with static.' },
  // ---- RARE · wolfpelt: a grey wolf's hide, for wearing down a fight
  wolf_hood:      { name: 'Wolfpelt Hood',  slot: 'helmet', tier: 'wolf', rarity: 1, set: 'wolf', def: 5, speed: 0.01, innate: { dodgeHeal: 1 }, lore: 'The head of a great grey wolf, worn as a hood. Its eyes still shine.' },
  wolf_coat:      { name: 'Wolfpelt Coat',  slot: 'chest',  tier: 'wolf', rarity: 1, set: 'wolf', def: 8, speed: 0.01, innate: { maxHp: 8 }, lore: 'A fur mantle with a necklace of fangs.' },
  wolf_boots:     { name: 'Wolfpelt Boots', slot: 'boots',  tier: 'wolf', rarity: 1, set: 'wolf', def: 3, speed: 0.04, innate: { dashHit: 5 }, lore: 'Fur-lined, for running down prey.' },
  // ---- EPIC · stag knight (the Gloamwood): dash straight through them
  stag_helm:      { name: 'Stag Knight Helm',    slot: 'helmet', tier: 'stag', rarity: 2, set: 'stag', def: 8, speed: 0, innate: { maxHp: 8, dashDist: 0.1 }, lore: 'The antlers grew after it was forged.' },
  stag_plate:     { name: 'Stag Knight Plate',   slot: 'chest',  tier: 'stag', rarity: 2, set: 'stag', def: 12, speed: 0, innate: { dashHit: 8 }, lore: 'Green steel, a wreath of leaves, no scratches on the back.' },
  stag_greaves:   { name: 'Stag Knight Greaves', slot: 'boots',  tier: 'stag', rarity: 2, set: 'stag', def: 5, speed: 0.03, innate: { dashCd: 0.12 }, lore: 'They leave hoofprints.' },
  // ---- LEGENDARY · heart of the wood (the Gloamwood): it grows back, and it has thorns
  grove_crown:    { name: 'Crown of the Wood', slot: 'helmet', tier: 'grove', rarity: 3, set: 'grove', element: 'venom', def: 9,  speed: 0,    innate: { healUp: 0.2, attune_venom: 0.2 }, lore: 'Still in leaf. It will be spring as long as you wear it.' },
  grove_mail:     { name: 'Heartwood Mail',    slot: 'chest',  tier: 'grove', rarity: 3, set: 'grove', element: 'venom', def: 14, speed: 0,    innate: { maxHp: 18, thorns: 0.3 }, lore: 'Bark as hard as iron, and something warm glowing under it.' },
  grove_boots:    { name: 'Rootwalkers',       slot: 'boots',  tier: 'grove', rarity: 3, set: 'grove', element: 'venom', def: 6,  speed: 0.03, innate: { trail_venom: 3, dodgeHeal: 2 }, lore: 'Brambles spring up where you step.' },
  // ---- EPIC · plague doctor: herbs and leather, for poison and runes
  plague_mask:    { name: 'Plague Doctor Mask',  slot: 'helmet', tier: 'plague', rarity: 2, set: 'plague', def: 6, speed: 0,    innate: { ward_venom: 30, cdr: 6 }, lore: 'A beaked mask stuffed with herbs, under a wide hat. The goggles glow.' },
  plague_coat:    { name: 'Plague Doctor Coat',  slot: 'chest',  tier: 'plague', rarity: 2, set: 'plague', def: 10, speed: 0.01, innate: { castHeal: 2, attune_venom: 0.2 }, lore: 'A long waxed coat with a vial on the belt.' },
  plague_boots:   { name: 'Plague Doctor Boots', slot: 'boots',  tier: 'plague', rarity: 2, set: 'plague', def: 4, speed: 0.03, innate: { trail_venom: 2 }, lore: 'Every step leaves a little poison behind.' },
  // ---- LEGENDARY · Void Sovereign (moon)
  void_crown:     { name: 'Void Sovereign Crown',   slot: 'helmet', tier: 'void', rarity: 3, set: 'void', element: 'moon', def: 10, speed: 0,     innate: { ward_moon: 30, attune_moon: 0.25 }, lore: 'Obsidian spires under a broken halo. Something looks out through the eyes.' },
  void_mail:      { name: 'Void Sovereign Mail',    slot: 'chest',  tier: 'void', rarity: 3, set: 'void', element: 'moon', def: 15, speed: -0.01, innate: { shell_moon: 10, killReset: 0.15 }, lore: 'Black plate with a star burning in its chest.' },
  void_greaves:   { name: 'Void Sovereign Greaves', slot: 'boots',  tier: 'void', rarity: 3, set: 'void', element: 'moon', def: 7,  speed: 0.02,  innate: { trail_moon: 2, dashIfr: 0.06 }, lore: 'Starlight pools where they step.' },
  // ---- RARE · Bone Warden: a beast's skull and ribs, for standing your ground
  bone_skull:     { name: 'Bone Warden Skull',   slot: 'helmet', tier: 'bone', rarity: 1, set: 'bone', def: 7,  speed: -0.01, innate: { maxHp: 6 }, lore: 'The horned skull of something huge. Ghost-fire still burns in its eyes.' },
  bone_ribs:      { name: 'Bone Warden Ribcage', slot: 'chest',  tier: 'bone', rarity: 1, set: 'bone', def: 10, speed: -0.02, innate: { thorns: 0.12, guard: 4 }, lore: 'A ribcage strapped over black cloth.' },
  bone_greaves:   { name: 'Bone Warden Greaves', slot: 'boots',  tier: 'bone', rarity: 1, set: 'bone', def: 5,  speed: 0,     innate: { dashHit: 5 }, lore: 'Shin bones, lashed on with sinew.' },
  // ---- RARE · Ronin: red lacquered samurai armor, for striking fast and dashing through
  ronin_kabuto:   { name: 'Ronin Kabuto',   slot: 'helmet', tier: 'ronin', rarity: 1, set: 'ronin', def: 5, speed: 0.02, innate: { dodge: 0.04 }, lore: 'A lacquered helm with a gold crescent and an iron mask that never smiles.' },
  ronin_do:       { name: 'Ronin Armor',    slot: 'chest',  tier: 'ronin', rarity: 1, set: 'ronin', def: 7, speed: 0.02, innate: { maxHp: 4, dashDist: 0.1 }, lore: 'Red lacquered plates, laced with gold cord.' },
  ronin_tabi:     { name: 'Ronin Tabi',     slot: 'boots',  tier: 'ronin', rarity: 1, set: 'ronin', def: 3, speed: 0.04, innate: { dashCd: 0.08 }, lore: 'Split-toe boots. Quiet, and quick.' },
  // ---- EPIC · Deep Diver: a brass diving suit from the flooded crypt
  diver_helm:     { name: 'Deep Diver Helmet', slot: 'helmet', tier: 'diver', rarity: 2, set: 'diver', def: 9,  speed: -0.03, innate: { maxHp: 6, ward_frost: 20 }, lore: 'A brass diving helmet with a glowing porthole. Bubbles still rise from it.' },
  diver_suit:     { name: 'Deep Diver Suit',   slot: 'chest',  tier: 'diver', rarity: 2, set: 'diver', def: 14, speed: -0.04, innate: { guard: 5, maxHp: 8 }, lore: 'Waxed canvas under a riveted brass collar.' },
  diver_boots:    { name: 'Deep Diver Boots',  slot: 'boots',  tier: 'diver', rarity: 2, set: 'diver', def: 7,  speed: -0.03, innate: { guard: 3, healUp: 0.1 }, lore: 'Lead-weighted, for walking the bottom of the crypt.' },
  storm_boots:    { name: 'Storm Lord Boots', slot: 'boots',  tier: 'storm', rarity: 3, set: 'storm', element: 'storm', def: 6,  speed: 0.03, innate: { dashZap: 10, dashDist: 0.1 }, lore: 'Every step is a thunderclap.' },
};
// Older sets: mystic cloth is Rare, moonsilver is Epic.
for (const k of ['mystic_hood', 'mystic_robe', 'mystic_slippers']) ARMOR[k].rarity = 1;
for (const k of ['moon_helm', 'moon_plate', 'moon_greaves']) ARMOR[k].rarity = 2;
for (const [k, a] of Object.entries(ARMOR)) { a.key = k; a.rarity = a.rarity || 0; }

// Wear every piece of a set for its bonus (on top of each piece's own effects).
export const SETS = {
  ranger:    { name: 'Ranger',       pieces: ['ranger_hood', 'ranger_jerkin', 'ranger_boots'], bonus: { speed: 0.08, dashCd: 0.15 }, desc: '+8% move speed, dash cooldown -15%' },
  gladiator: { name: 'Gladiator',    pieces: ['gladiator_helm', 'gladiator_harness', 'gladiator_greaves'], bonus: { maxHp: 20, thorns: 0.3 }, desc: '+20 max HP, attackers take 30% back' },
  shadow:    { name: 'Shadow',       pieces: ['shadow_cowl', 'shadow_garb', 'shadow_treads'], bonus: { dodge: 0.1, killReset: 0.5 }, desc: '+10% dodge, kills often reset your dash' },
  frost:     { name: 'Frost Knight', pieces: ['frost_crown', 'frost_plate', 'frost_greaves'], bonus: { shell_frost: 14, attune_frost: 0.3, guard: 15 }, desc: 'frost effects +30%, a 15 guard that refills, a bigger frost burst when hit' },
  fire:      { name: 'Fire King',    pieces: ['flame_crown', 'flame_mail', 'flame_sabatons'], bonus: { attune_ember: 0.35, castHeal: 2, secondWind: 20 }, desc: 'fire effects +35%, casting a rune heals you, once per room rise from a fatal hit' },
  wolf:      { name: 'Wolfpelt',     pieces: ['wolf_hood', 'wolf_coat', 'wolf_boots'], bonus: { maxHp: 10, dodgeHeal: 2, dashHit: 8 }, desc: '+10 max HP, dodging an attack heals you, dashing through enemies bites them' },
  plague:    { name: 'Plague Doctor', pieces: ['plague_mask', 'plague_coat', 'plague_boots'], bonus: { attune_venom: 0.3, cdr: 10, ward_venom: 20 }, desc: 'venom effects +30%, rune cooldowns -10%, poison barely hurts you' },
  stag:      { name: 'Stag Knight', pieces: ['stag_helm', 'stag_plate', 'stag_greaves'], bonus: { dashHit: 14, dashDist: 0.15, guard: 8 }, desc: 'dashing through enemies gores them, longer dashes, an 8 guard that refills' },
  grove:     { name: 'Heart of the Wood', pieces: ['grove_crown', 'grove_mail', 'grove_boots'], bonus: { healUp: 0.4, thorns: 0.4, attune_venom: 0.3 }, desc: 'all healing +40%, attackers take 40% back, venom effects +30%' },
  void:      { name: 'Void Sovereign', pieces: ['void_crown', 'void_mail', 'void_greaves'], bonus: { attune_moon: 0.3, dodge: 0.08, killReset: 0.4 }, desc: 'moon effects +30%, +8% dodge, kills often reset your dash' },
  bone:      { name: 'Bone Warden', pieces: ['bone_skull', 'bone_ribs', 'bone_greaves'], bonus: { guard: 10, thorns: 0.2 }, desc: 'a 10 guard that refills, attackers take 20% back' },
  ronin:     { name: 'Ronin',       pieces: ['ronin_kabuto', 'ronin_do', 'ronin_tabi'], bonus: { killReset: 0.35, dashHit: 8, speed: 0.05 }, desc: 'kills often reset your dash, dashing through enemies cuts them, +5% move speed' },
  diver:     { name: 'Deep Diver',  pieces: ['diver_helm', 'diver_suit', 'diver_boots'], bonus: { guard: 10, maxHp: 15, waders: 1 }, desc: 'a 10 guard that refills, +15 max HP, deep water doesn\'t slow you' },
  storm:     { name: 'Storm Lord',   pieces: ['storm_helm', 'storm_mail', 'storm_boots'], bonus: { attune_storm: 0.3, cdr: 10, dashZap: 12 }, desc: 'storm effects +30%, rune cooldowns -10%, bigger dash zaps' },
};

export const TIER_NAME = { stag: 'Medium · Stag Knight', grove: 'Heavy · Living wood', light: 'Light · Leather', medium: 'Medium · Chainmail', heavy: 'Heavy · Plate', arcane: 'Arcane · Mystic cloth', lunar: 'Lunar · Moonsilver',
  ranger: 'Light · Ranger leathers', gladiator: 'Medium · Bronze', shadow: 'Light · Shadow cloth', frost: 'Heavy · Frost Knight', fire: 'Heavy · Fire King', storm: 'Medium · Storm Lord',
  wolf: 'Light · Wolf pelt', plague: 'Light · Plague leathers', void: 'Heavy · Void Sovereign',
  bone: 'Medium · Bone', ronin: 'Light · Lacquered plate', diver: 'Heavy · Brass diving suit' };

export const armorDef = slot => {
  const it = G.items.find(i => i.id === G.equip[slot]);
  return it ? ARMOR[it.type] || null : null;
};

// Everything your armor gives you, including forge upgrades:
//   def (0..1 damage blocked), speed (multiplier), cdr (0..1 rune cooldown cut), maxHp, dashCd (0..1),
//   ward / shell / attune: per element (see forge.js).
export function armorStats() {
  const o = { def: 0, speed: 0, cdr: 0, maxHp: 0, dashCd: 0, ward: {}, shell: {}, attune: {}, trail: {} };
  const add = stats => { for (const [k, v] of Object.entries(stats)) {
    const [base, el] = k.split('_');
    if (el) o[base][el] = (o[base][el] || 0) + v;
    else o[k] = (o[k] || 0) + v;
  } };
  const worn = new Set();
  for (const s of ['helmet', 'chest', 'boots']) {
    const it = G.items.find(i => i.id === G.equip[s]), a = it && ARMOR[it.type];
    if (!a) continue;
    worn.add(a.key);
    o.def += a.def; o.speed += a.speed; o.cdr += a.cdr || 0;
    add(upgradeStats(it));
    if (a.innate) add(a.innate);
  }
  for (const set of Object.values(SETS)) if (set.pieces.every(p => worn.has(p))) add(set.bonus);
  for (const s of accArmorStats()) add(s); // capes, necklaces, rings and charms (see acc_data.js)
  add(treeArmorStats()); // the Moonstone's element hearts
  { const pt = G.petStats?.('a'); if (pt) add(pt); } // your pet's talent (pets.js)
  const b = blessStats(); // run blessings (moon / blood altars)
  o.def += b.def || 0; o.speed += b.speed || 0; o.cdr += b.cdr || 0; o.maxHp += b.maxHp || 0;
  for (const k of ['dodgeHeal', 'dodge', 'dashCd']) if (b[k]) o[k] = (o[k] || 0) + b[k];
  if (o.regen) o.healUp = (o.healUp || 0) + o.regen * 0.4; // (old upgrades that healed over time: they make healing stronger now)
  if (o.guard) o.guard = Math.min(30, o.guard);
  return { ...o, def: Math.min(0.75, o.def / 100), speed: 1 + o.speed, cdr: Math.min(0.6, o.cdr / 100) };
}
