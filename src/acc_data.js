import { G, upgradeStats } from './state.js';

// Accessories: back items, necklaces, rings and charms. One of each can be worn (four accessory slots).
// The BACK slot (id 'cape', kept for old saves) holds capes, wings, backpacks, quivers, shells and banners:
//   look.back = 'cape' (default) | 'wings' (feathered) | 'dragon' (bat/dragon wings) | 'pack' | 'quiver' | 'shell' | 'banner'
//   innate  = stats that work like armor (same keys as armor upgrades: def, maxHp, speed, dodge, healUp, cdr, ward_*, ...)
//   wstats  = stats that work like weapon upgrades (dmg, crit, burn, chill, leech, ...)
//   ability = a special power (rarer accessories), run by accessories.js; `adesc` says what it does
//   look    = colors for its icon, and for capes and charms how they look on your knight
//   mats    = [main material, second material] for crafting it at the forge (same rules as armor sets)
// Capes and charms show on your knight. Rings and necklaces are too small to see (and hide under hoods and helmets).

export const ACC_SLOTS = { cape: 'Back', neck: 'Necklace', ring: 'Ring', charm: 'Charm' };

export const ACCESSORIES = {
  // ================= CAPES (you can see them)
  traveler_cloak: { name: "Traveler's Cloak", slot: 'cape', rarity: 0, innate: { def: 2, speed: 0.02 }, look: { c1: '#8a5a34', c2: '#5e3a22', c3: '#b9844e' }, mats: ['leather', 'string'], lore: 'Patched, dusty and well loved.' },
  wool_cape:      { name: 'Wool Cape', slot: 'cape', rarity: 0, innate: { maxHp: 8 }, look: { c1: '#8d8798', c2: '#5d5671', c3: '#c4bfd6' }, mats: ['leather', 'string'], lore: 'Warm, heavy and a little itchy.' },
  red_cape:       { name: 'Red Cape', slot: 'cape', rarity: 0, wstats: { dmg: 0.05 }, look: { c1: '#c0303a', c2: '#7a1d24', c3: '#e0b84a' }, mats: ['string', 'leather'], lore: 'Every hero needs one.' },
  hunter_cloak:   { name: "Hunter's Cloak", slot: 'cape', rarity: 1, innate: { dodge: 0.06, speed: 0.03 }, look: { c1: '#3f7a2a', c2: '#2a5220', c3: '#6fb84a' }, mats: ['leather', 'string'], lore: 'Green as the deep woods.' },
  knight_mantle:  { name: "Knight's Mantle", slot: 'cape', rarity: 1, innate: { def: 4, guard: 6 }, look: { c1: '#2f4f8a', c2: '#1d3060', c3: '#e0b84a' }, mats: ['metal', 'string'], lore: 'Blue with a gold trim. Stand tall.' },
  batwing_cape:   { name: 'Batwing Cape', slot: 'cape', rarity: 1, innate: { dashDist: 0.2, dashCd: 0.1 }, look: { c1: '#5a4280', c2: '#2e2240', c3: '#8a6ab8', jag: true }, mats: ['leather', 'ess_gale'], lore: 'Stitched from a hundred bat wings.' },
  bramble_cape:   { name: 'Bramble Cape', slot: 'cape', rarity: 2, innate: { thorns: 0.3 }, ability: 'thornAura', adesc: 'Thorns: monsters right next to you take damage every half second', look: { c1: '#3f6a2f', c2: '#24401c', c3: '#a8865c', jag: true }, mats: ['wood', 'ess_venom'], lore: 'It grows. Slowly. On you.' },
  autumn_cloak:   { name: 'Cloak of Autumn', slot: 'cape', rarity: 2, innate: { speed: 0.04 }, ability: 'leafDash', adesc: 'Falling Leaves: dashing leaves a whirl of razor leaves behind you', look: { c1: '#c8642a', c2: '#7a2f1a', c3: '#ffc45a', jag: true }, mats: ['leather', 'ess_gale'], lore: 'It sheds. Every day. Everywhere.' },
  shadow_cloak:   { name: 'Cloak of Shadows', slot: 'cape', rarity: 2, innate: { dashIfr: 0.06 }, ability: 'shadowStep', adesc: 'Shadow Step: dashing leaves a shadow behind that bursts a moment later', look: { c1: '#241d33', c2: '#110d18', c3: '#a35cf0', fx: 'moon' }, mats: ['leather', 'ess_moon'], lore: 'Where you were is more dangerous than where you are.' },
  ember_mantle:   { name: 'Mantle of Embers', slot: 'cape', rarity: 3, innate: { attune_ember: 0.2, ward_ember: 20 }, ability: 'emberTrail', adesc: 'Burning Steps: you leave burning footprints that hurt monsters', look: { c1: '#a3301d', c2: '#5a1410', c3: '#ffd34a', fx: 'ember' }, mats: ['leather', 'ess_ember'], lore: 'The hem never stops smouldering.' },
  // ---- more back items: packs, quivers, shells, banners, wings
  adventurer_pack:{ name: "Adventurer's Pack", slot: 'cape', rarity: 0, innate: { maxHp: 6, def: 2 }, look: { back: 'pack', c1: '#8a5a34', c2: '#5e3a22', c3: '#c9a26a' }, mats: ['leather', 'string'], lore: 'A bedroll, a pan, and three days of bread.' },
  hunters_quiver: { name: "Hunter's Quiver", slot: 'cape', rarity: 0, wstats: { arrowSpeed: 0.15, crit: 0.03 }, look: { back: 'quiver', c1: '#8a5a34', c2: '#5e3a22', c3: '#e8e0d0' }, mats: ['leather', 'wood'], lore: 'Goose-feather arrows, all straight.' },
  turtle_shell:   { name: 'Turtle Shell', slot: 'cape', rarity: 1, innate: { def: 6, guard: 6, speed: -0.02 }, look: { back: 'shell', c1: '#5f8a3a', c2: '#3a5a24', c3: '#c8b07a' }, mats: ['stone', 'leather'], lore: 'Slow and steady. Mostly steady.' },
  war_banner:     { name: 'War Banner', slot: 'cape', rarity: 1, innate: { healUp: 0.1 }, wstats: { dmg: 0.06 }, look: { back: 'banner', c1: '#c0303a', c2: '#7a1d24', c3: '#e0b84a' }, mats: ['wood', 'string'], lore: 'Plant it and the fight comes to you.' },
  gale_wings:     { name: 'Wings of the Gale', slot: 'cape', rarity: 2, innate: { dashDist: 0.2, speed: 0.04 }, ability: 'galeDash', adesc: 'Gust: dashing beats your wings, blowing nearby monsters away', look: { back: 'wings', c1: '#eafffa', c2: '#86e3d2', c3: '#2f7a73' }, mats: ['string', 'ess_gale'], lore: 'They want to fly. The ceiling disagrees.' },
  alchemist_satchel: { name: "Alchemist's Satchel", slot: 'cape', rarity: 2, innate: { cdr: 6 }, ability: 'potions', adesc: 'Potions: every 5 seconds you lob a random potion (fire, frost or poison) at the closest monster', look: { back: 'pack', c1: '#5a3a6a', c2: '#3a2448', c3: '#86d84a', bottles: true }, mats: ['leather', 'ess_venom'], lore: 'Clinks when you walk. Don\'t shake it.' },
  wyrm_wings:     { name: 'Wings of the Wyrm', slot: 'cape', rarity: 3, innate: { attune_ember: 0.15, dashDist: 0.25, ward_ember: 20 }, ability: 'wyrmDash', adesc: 'Wyrm Landing: where your dash ends, the ground erupts in fire', look: { back: 'dragon', c1: '#a3301d', c2: '#4a1414', c3: '#ffd34a', fx: 'ember' }, mats: ['leather', 'ess_ember'], lore: 'Torn from a dragon that won\'t be needing them.' },
  seraph_wings:   { name: 'Seraph Wings', slot: 'cape', rarity: 3, innate: { attune_moon: 0.15, dashIfr: 0.08, dodgeHeal: 1 }, ability: 'featherStorm', adesc: 'Feather Storm: dashing throws a fan of five glowing feathers ahead of you', look: { back: 'wings', c1: '#f1efff', c2: '#a9a2ff', c3: '#e0b84a', fx: 'moon', big: true }, mats: ['string', 'ess_moon'], lore: 'Each feather is a little piece of moonlight.' },
  winter_shroud:  { name: "Winter's Shroud", slot: 'cape', rarity: 3, innate: { ward_frost: 25, shell_frost: 10 }, ability: 'frostAura', adesc: 'Winter Aura: monsters near you are always slowed', look: { c1: '#cfeaf8', c2: '#8fbcd8', c3: '#ffffff', fx: 'frost' }, mats: ['string', 'ess_frost'], lore: 'Snow falls around you, even underground.' },

  // ================= NECKLACES (hidden under your hood or helmet)
  bone_necklace:  { name: 'Bone Necklace', slot: 'neck', rarity: 0, innate: { maxHp: 6, iframesUp: 0.1 }, look: { c1: '#e6dfc8', c2: '#8a5a34', gem: '#e6dfc8' }, mats: ['string', 'leather'], lore: 'Finger bones on a cord. Charming.' },
  copper_pendant: { name: 'Copper Pendant', slot: 'neck', rarity: 0, innate: { cdr: 5 }, look: { c1: '#c8843a', c2: '#8a5424', gem: '#45c3ee' }, mats: ['metal', 'string'], lore: 'Hums faintly near magic.' },
  wolf_tooth:     { name: 'Wolf Tooth Necklace', slot: 'neck', rarity: 0, wstats: { crit: 0.05 }, look: { c1: '#fff4e0', c2: '#5e3a22', gem: '#fff4e0' }, mats: ['leather', 'string'], lore: 'Taken from a wolf that lost.' },
  amber_amulet:   { name: 'Amber Amulet', slot: 'neck', rarity: 1, innate: { healUp: 0.15 }, look: { c1: '#e0b84a', c2: '#8a5424', gem: '#f07a2a' }, mats: ['metal', 'wood'], lore: 'A bug sleeps inside the amber.' },
  vampire_fang:   { name: 'Vampire Fang', slot: 'neck', rarity: 1, wstats: { leech: 0.12 }, look: { c1: '#c4bfd6', c2: '#3a1520', gem: '#d0204a' }, mats: ['metal', 'leather'], lore: 'Still sharp. Still thirsty.' },
  moon_locket:    { name: 'Moon Locket', slot: 'neck', rarity: 1, innate: { cdr: 10, attune_moon: 0.15 }, look: { c1: '#c4bfd6', c2: '#5d5671', gem: '#a9a2ff' }, mats: ['metal', 'ess_moon'], lore: 'Inside: a tiny painting of the moon.' },
  second_heart:   { name: 'Amulet of the Second Heart', slot: 'neck', rarity: 2, innate: { maxHp: 15, secondWind: 20 }, look: { c1: '#e0b84a', c2: '#7a1d24', gem: '#ff4d5e' }, mats: ['metal', 'ess_stone'], lore: 'It beats when yours stops.' },
  star_pendant:   { name: 'Pendant of Orbiting Stars', slot: 'neck', rarity: 2, innate: { attune_moon: 0.1 }, ability: 'orbit', adesc: 'Orbiting Stars: two little moons circle you and hurt monsters they touch', look: { c1: '#c4bfd6', c2: '#4b3f8f', gem: '#f1efff' }, mats: ['metal', 'ess_moon'], lore: 'Two tiny moons that never stop turning.' },
  heartseed_amulet: { name: 'Heartseed Amulet', slot: 'neck', rarity: 3, innate: { maxHp: 12, healUp: 0.2, ward_venom: 20 }, ability: 'bloom', adesc: 'Bloom: every 7 seconds in a fight, roots burst up around you and you heal 2 for every monster they hit', look: { c1: '#8a5a34', c2: '#4a3222', gem: '#ffd23f' }, mats: ['wood', 'ess_venom'], lore: 'Plant it and you get another Heartwood. Please don\'t.' },
  mountain_heart: { name: 'Heart of the Mountain', slot: 'neck', rarity: 3, innate: { def: 6, ward_stone: 25, dashQuake: 14 }, ability: 'stoneskin', adesc: 'Stoneskin: after 6 seconds without getting hit, the next hit does nothing', look: { c1: '#a8865c', c2: '#5a4632', gem: '#e6d0a6' }, mats: ['stone', 'ess_stone'], lore: 'A stone that remembers being a mountain.' },
  serpent_choker: { name: 'Serpent Choker', slot: 'neck', rarity: 2, wstats: { poison: 2, corrode: 0.15 }, ability: 'toxicCloud', adesc: 'Toxic Blood: getting hit bursts a poison cloud around you', look: { c1: '#4f9a2a', c2: '#1c4212', gem: '#c4ff8a' }, mats: ['leather', 'ess_venom'], lore: 'A snake that bites its own tail. And others.' },
  zephyr_amulet:  { name: 'Zephyr Amulet', slot: 'neck', rarity: 3, innate: { speed: 0.05, dashCd: 0.15, ward_gale: 20 }, ability: 'tailwind', adesc: 'Tailwind: after every dash, +30% move speed and attack speed for 2 seconds', look: { c1: '#eafffa', c2: '#2f7a73', gem: '#86e3d2' }, mats: ['metal', 'ess_gale'], lore: 'A whistle of wind, caught in silver.' },
  storm_eye:      { name: 'Eye of the Storm', slot: 'neck', rarity: 3, innate: { attune_storm: 0.2, ward_storm: 20 }, ability: 'stormStrike', adesc: 'Thunderhead: every few seconds, lightning strikes the closest monster', look: { c1: '#4a5274', c2: '#2c3148', gem: '#f2d43a' }, mats: ['metal', 'ess_storm'], lore: 'Look into it and you can hear thunder.' },

  // ================= RINGS (too small to see)
  iron_ring:      { name: 'Iron Ring', slot: 'ring', rarity: 0, innate: { def: 3 }, look: { c1: '#9a9aab', c2: '#5d6378', gem: '#9a9aab' }, mats: ['metal', 'stone'], lore: 'Plain and sturdy.' },
  silver_ring:    { name: 'Silver Ring', slot: 'ring', rarity: 0, wstats: { dmg: 0.06 }, look: { c1: '#eef1f8', c2: '#9a9aab', gem: '#eef1f8' }, mats: ['metal', 'stone'], lore: 'Monsters hate silver.' },
  jade_ring:      { name: 'Jade Ring', slot: 'ring', rarity: 0, innate: { speed: 0.04 }, look: { c1: '#5fd3a8', c2: '#2f8a6a', gem: '#5fd3a8' }, mats: ['stone', 'metal'], lore: 'Cool to the touch. Light on the feet.' },
  ruby_ring:      { name: 'Ruby Ring', slot: 'ring', rarity: 1, wstats: { burn: 1.2 }, look: { c1: '#e0b84a', c2: '#8a5424', gem: '#d0303a' }, mats: ['metal', 'ess_ember'], lore: 'Warm, like a coal.' },
  sapphire_ring:  { name: 'Sapphire Ring', slot: 'ring', rarity: 1, wstats: { chill: 1.0 }, look: { c1: '#eef1f8', c2: '#9a9aab', gem: '#45c3ee' }, mats: ['metal', 'ess_frost'], lore: 'Frost creeps out of the stone.' },
  emerald_ring:   { name: 'Emerald Ring', slot: 'ring', rarity: 1, wstats: { poison: 1.5 }, look: { c1: '#e0b84a', c2: '#8a5424', gem: '#86d84a' }, mats: ['metal', 'ess_venom'], lore: 'The gem drips. Don\'t lick it.' },
  topaz_ring:     { name: 'Topaz Ring', slot: 'ring', rarity: 1, wstats: { static: 8 }, look: { c1: '#eef1f8', c2: '#9a9aab', gem: '#f2d43a' }, mats: ['metal', 'ess_storm'], lore: 'Your hair stands up when you wear it.' },
  berserker_band: { name: 'Berserker Band', slot: 'ring', rarity: 2, wstats: { dmg: 0.05 }, ability: 'berserk', adesc: 'Berserk: below 40% health, +35% damage and +15% move speed', look: { c1: '#7a1d24', c2: '#3a1520', gem: '#ff4d5e' }, mats: ['metal', 'ess_ember'], lore: 'The angrier you get, the tighter it grips.' },
  quicksilver:    { name: 'Quicksilver Ring', slot: 'ring', rarity: 2, innate: { speed: 0.05 }, wstats: { speed: 0.12 }, look: { c1: '#eef1f8', c2: '#c4bfd6', gem: '#ffffff' }, mats: ['metal', 'ess_gale'], lore: 'It never sits still on your finger.' },
  granite_band:   { name: 'Granite Band', slot: 'ring', rarity: 2, innate: { def: 5, guard: 6 }, ability: 'quakeStep', adesc: 'Landslide: the end of every dash stamps a small quake', look: { c1: '#a8865c', c2: '#5a4632', gem: '#e6d0a6' }, mats: ['stone', 'ess_stone'], lore: 'Heavy as a mountain. Fits like one too.' },
  four_winds:     { name: 'Ring of the Four Winds', slot: 'ring', rarity: 3, innate: { speed: 0.04 }, wstats: { gust: 0.3 }, ability: 'cyclone', adesc: 'Cyclone: every 6 seconds a whirlwind bursts out of you, hurting and throwing back monsters close by', look: { c1: '#eef1f8', c2: '#2f7a73', gem: '#86e3d2' }, mats: ['metal', 'ess_gale'], lore: 'North, south, east and west, all on one finger.' },
  moonstone_ring: { name: 'Moonstone Ring', slot: 'ring', rarity: 3, innate: { cdr: 15, twin: 0.2 }, adesc: 'Echo: runes have a 20% chance to cast twice', look: { c1: '#eef4ff', c2: '#6f7fae', gem: '#7fe8ff' }, mats: ['metal', 'ess_moon'], lore: 'A sliver of the Moonstone itself.' },
  kings_ring:     { name: "Ring of the Old King", slot: 'ring', rarity: 3, innate: { maxHp: 10, def: 4 }, wstats: { dmg: 0.1, lifeOnKill: 3 }, ability: 'royalGuard', adesc: 'Royal Guard: every kill gives you 6 guard', look: { c1: '#e0b84a', c2: '#8a5424', gem: '#d0204a' }, mats: ['metal', 'ess_stone'], lore: 'The old king wore it to his grave. You dug it up.' },

  // ================= CHARMS (hang from your belt)
  lucky_coin:     { name: 'Lucky Coin', slot: 'charm', rarity: 0, innate: { dodge: 0.04 }, look: { c1: '#e0b84a', c2: '#8a5424', shape: 'coin' }, mats: ['metal', 'string'], lore: 'Heads you live, tails you also live.' },
  rabbit_foot:    { name: "Rabbit's Foot", slot: 'charm', rarity: 0, innate: { dashCd: 0.12 }, look: { c1: '#e6dfc8', c2: '#aea48a', shape: 'foot' }, mats: ['leather', 'string'], lore: 'Less lucky for the rabbit.' },
  wax_candle:     { name: 'Wax Candle', slot: 'charm', rarity: 0, innate: { ward_frost: 15, ward_venom: 15 }, look: { c1: '#efe6d2', c2: '#ffb35c', shape: 'candle' }, mats: ['wood', 'string'], lore: 'It never burns down.' },
  sand_hourglass: { name: 'Sand Hourglass', slot: 'charm', rarity: 1, innate: { cdr: 12 }, look: { c1: '#e0b84a', c2: '#c4f5ff', shape: 'hourglass' }, mats: ['wood', 'ess_gale'], lore: 'The sand falls a little faster for you.' },
  owl_feather:    { name: 'Owl Feather', slot: 'charm', rarity: 1, innate: { dashDist: 0.15, dashIfr: 0.05 }, look: { c1: '#c9b89a', c2: '#6b5a44', shape: 'feather' }, mats: ['string', 'ess_gale'], lore: 'Silent as an owl\'s wing.' },
  war_horn:       { name: 'War Horn', slot: 'charm', rarity: 1, wstats: { kb: 0.3, finisher: 0.15 }, look: { c1: '#d8c49a', c2: '#8a5a34', shape: 'horn' }, mats: ['metal', 'leather'], lore: 'Blow it and charge!' },
  wisp_jar:       { name: 'Wisp in a Jar', slot: 'charm', rarity: 2, ability: 'wisp', adesc: 'Wisp: a little wisp flies with you and shoots monsters', look: { c1: '#c4f5ff', c2: '#7fe8ff', shape: 'jar' }, mats: ['wood', 'ess_moon'], lore: 'It likes you. It does NOT like monsters.' },
  firefly_lantern: { name: 'Firefly Lantern', slot: 'charm', rarity: 2, innate: { healUp: 0.12 }, ability: 'fireflies', adesc: 'Fireflies: every monster you kill sets three fireflies loose on the others', look: { c1: '#8a5a34', c2: '#ffe066', shape: 'jar' }, mats: ['wood', 'ess_ember'], lore: 'Shake it gently and they wake up.' },
  cursed_doll:    { name: 'Cursed Doll', slot: 'charm', rarity: 2, innate: { thorns: 0.15 }, ability: 'curse', adesc: 'Hex: monsters that hit you are cursed and take 50% more damage for 4 seconds', look: { c1: '#8a5a34', c2: '#b05fd0', shape: 'doll' }, mats: ['string', 'ess_venom'], lore: 'It has your face. That\'s the point.' },
  bottled_lightning: { name: 'Bottled Lightning', slot: 'charm', rarity: 2, wstats: { static: 4 }, ability: 'staticCharge', adesc: 'Overcharge: every 5th hit you land calls lightning down on that monster', look: { c1: '#c4f5ff', c2: '#f2d43a', shape: 'jar' }, mats: ['wood', 'ess_storm'], lore: 'It rattles. It glows. It bites.' },
  mountain_idol:  { name: 'Idol of the Mountain King', slot: 'charm', rarity: 3, innate: { def: 4, ward_stone: 20, maxHp: 10 }, ability: 'tremor', adesc: 'Tremor: your hits sometimes shake the ground around the monster, hurting everything there', look: { c1: '#a8865c', c2: '#e0b84a', shape: 'idol', fx: 'stone' }, mats: ['stone', 'ess_stone'], lore: 'A little stone king. It frowns at everything.' },
  phoenix_feather:{ name: 'Phoenix Feather', slot: 'charm', rarity: 3, innate: { attune_ember: 0.15, castHeal: 1 }, ability: 'phoenix', adesc: 'Rebirth: once per floor, when you fall you rise again in a burst of fire with half your health', look: { c1: '#ff6a3a', c2: '#ffd34a', shape: 'feather', fx: 'ember' }, mats: ['string', 'ess_ember'], lore: 'Warm to the touch. It wants you to live.' },
  stasis_glass:   { name: 'Stasis Glass', slot: 'charm', rarity: 3, innate: { cdr: 10 }, ability: 'stasis', adesc: 'Stasis: once per room, when your health drops below 30%, every monster in the room freezes for 3 seconds', look: { c1: '#7fe8ff', c2: '#a9a2ff', shape: 'hourglass', fx: 'frost' }, mats: ['metal', 'ess_frost'], lore: 'Time itself, trapped in glass.' },
};
for (const [k, a] of Object.entries(ACCESSORIES)) { a.key = k; a.rarity = a.rarity || 0; }
export const isAcc = type => !!ACCESSORIES[type];

// ---- what you're wearing (works for whichever knight G.player / G.items are set to, see net.js ctxRun)
export const ACC_SLOT_IDS = Object.keys(ACC_SLOTS);
export const accIn = slot => { const it = G.items.find(i => i.id === G.equip?.[slot]); return it ? ACCESSORIES[it.type] || null : null; };
export function accWorn() {
  const out = [];
  for (const s of ACC_SLOT_IDS) { const it = G.items.find(i => i.id === G.equip?.[s]); if (it && ACCESSORIES[it.type]) out.push({ it, a: ACCESSORIES[it.type] }); }
  return out;
}
export const accHas = ab => accWorn().some(w => w.a.ability === ab);
const tailwind = () => accHas('tailwind') && G.player && (G.player.tailwindT || 0) > G.t;
const berserking = () => accHas('berserk') && G.player && !G.player.dead && G.player.hp < G.player.maxHp * 0.4;
// Stats that act like armor (added up in armor.js armorStats): innate stats + forge upgrades on each accessory.
export function accArmorStats() {
  const list = [];
  for (const { it, a } of accWorn()) { if (a.innate) list.push(a.innate); list.push(upgradeStats(it)); }
  if (berserking()) list.push({ speed: 0.15 });
  if (tailwind()) list.push({ speed: 0.3 });
  return list;
}
// Stats that act like weapon upgrades (added in player.js wm()).
export function accWeaponStats() {
  const s = {};
  for (const { a } of accWorn()) for (const [k, v] of Object.entries(a.wstats || {})) s[k] = (s[k] || 0) + v;
  if (berserking()) s.dmg = (s.dmg || 0) + 0.35;
  if (tailwind()) s.speed = (s.speed || 0) + 0.3;
  return s;
}
