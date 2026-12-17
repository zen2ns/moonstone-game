// The Moonstone (in the Workshop): a web of skills you buy with Moonstone Shards. What you unlock lasts forever.
//
// Everything grows out of the MOONSTONE HEART in the middle. You can buy a skill once the one it grows from is yours.
//   COMBAT (up)          - damage, crits, then weapon families (Blades / Heavy / Reach / Shield) and rune elements
//   GENERAL (right)      - health, speed, armor, dodge, dash, regen, gold
//   SPECIAL ROOMS (down) - shops, the gambling idol, springs, altars, chests, secret walls, the witch, trials and duels
//   LIGHT / DARK (left)  - pick ONE, forever. Buying any Light skill seals the Dark side for good, and the other way round.
//                          Light resists the stone (less corruption, a bigger bar, safety). Dark feeds on it
//                          (Moon Surge, devouring, Eclipse, lifesteal, more moon-touched monsters).
//
// x / y: where the skill sits in the web (1 = one step; up is negative). from: the skill it grows out of.
// stats: added to your stats everywhere (blessings.js adds them in), using the same names as pacts plus the stone's own:
//   corrRes, corrCap, cleanse, lastLight, devour, surgeTime, surgeCdr, surgeBlast, eclipse, pactPick, radiance, shadowBane,
//   moonMore, runeDmg, rune_<element>, chestMore, chestShard, shopDisc, gambleLuck, secretSight, witchPick, trialChest
// wstats: weapon stats (the same names as forge upgrades, see player.js wm()), only for the weapons in fam (all if no fam).
// astats: armor stats (the same names as armor upgrades: ward_<el>, attune_<el>, trail_<el>, dashZap...), see armor.js.

import { G } from './state.js';

const BLADES = ['sword', 'dagger', 'greatsword', 'scythe'], HEAVY = ['hammer', 'gauntlets', 'flail'], REACH = ['spear', 'glaive', 'bow'], SHIELD = ['shield'];

export const BRANCHES = {
  core:    { name: 'THE HEART', color: '#f1efff' },
  combat:  { name: 'COMBAT', color: '#ff8a5a' },
  general: { name: 'GENERAL', color: '#7dff9a' },
  rooms:   { name: 'SPECIAL ROOMS', color: '#ffd34a' },
  ember: { name: 'COMBAT / FIRE', color: '#f07a2a' },
  frost: { name: 'COMBAT / ICE', color: '#45c3ee' },
  storm: { name: 'COMBAT / LIGHTNING', color: '#f2d43a' },
  moon:  { name: 'COMBAT / MOON', color: '#a9a2ff' },
  gale:  { name: 'COMBAT / WIND', color: '#86e3d2' },
  venom: { name: 'COMBAT / POISON', color: '#86d84a' },
  stone: { name: 'COMBAT / EARTH', color: '#c89a64' },
  light:   { name: 'LIGHT', color: '#c4f5ff' },
  dark:    { name: 'DARK', color: '#c48cff' },
};

export const NODES = [
  { id: 'heart', b: 'core', x: 0, y: 0, cost: 1, icon: 'moon', name: 'Moonstone Heart', desc: 'Wake the stone. +5 max HP', stats: { maxHp: 5 } },

  // ---- COMBAT
  { id: 'fury', b: 'combat', from: 'heart', x: 0, y: -1.2, cost: 2, icon: 'fist', name: 'Moon Fury', desc: '+8% weapon damage', stats: { dmg: 0.08 } },
  { id: 'train', b: 'combat', from: 'fury', x: 0, y: -2.4, cost: 3, icon: 'anvil', name: 'Weapon Training', desc: 'Every weapon attacks 6% faster', wstats: { speed: 0.06 } },
  { id: 'bl1', b: 'combat', from: 'train', x: -1.5, y: -3.2, cost: 4, icon: 'sword', fam: BLADES, name: 'Blade Discipline', desc: '+12% damage with blades (sword, daggers, greatsword, scythe)', wstats: { dmg: 0.12 } },
  { id: 'bl2', b: 'combat', from: 'bl1', x: -2.05, y: -4.2, cost: 5, icon: 'sword', fam: BLADES, name: 'Flowing Edge', desc: 'Blades swing 12% faster', wstats: { speed: 0.12 } },
  { id: 'bl3', b: 'combat', from: 'bl2', x: -2.6, y: -5.2, cost: 6, icon: 'sword', fam: BLADES, name: 'Keen Edge', desc: 'Blade hits have a 10% chance to crit (double damage)', wstats: { crit: 0.1 } },
  { id: 'hv1', b: 'combat', from: 'train', x: -0.55, y: -3.5, cost: 4, icon: 'hammer', fam: HEAVY, name: 'Heft', desc: '+12% damage with heavy weapons (hammer, gauntlets, flail)', wstats: { dmg: 0.12 } },
  { id: 'hv2', b: 'combat', from: 'hv1', x: -0.75, y: -4.6, cost: 5, icon: 'hammer', fam: HEAVY, name: 'Earthshaker', desc: 'Heavy weapons knock 40% farther, and big hits stun longer', wstats: { kb: 0.4, bigStun: 0.25 } },
  { id: 'hv3', b: 'combat', from: 'hv2', x: -0.95, y: -5.7, cost: 6, icon: 'hammer', fam: HEAVY, name: 'Crusher', desc: 'Heavy weapons deal 30% more to weakened monsters', wstats: { execute: 0.3 } },
  { id: 'rc1', b: 'combat', from: 'train', x: 0.55, y: -3.5, cost: 4, icon: 'bow', fam: REACH, name: 'Long Arm', desc: '+12% damage with reach weapons (spear, glaive, bow)', wstats: { dmg: 0.12 } },
  { id: 'rc2', b: 'combat', from: 'rc1', x: 0.75, y: -4.6, cost: 5, icon: 'bow', fam: REACH, name: 'Far Reach', desc: 'Reach weapons reach 15% farther, arrows fly 20% faster', wstats: { range: 0.15, arrowSpeed: 0.2 } },
  { id: 'rc3', b: 'combat', from: 'rc2', x: 0.95, y: -5.7, cost: 6, icon: 'bow', fam: REACH, name: 'Piercer', desc: 'Arrows pierce one more monster, glaives bounce once more', wstats: { pierce: 1, bounces: 1 } },
  { id: 'sh1', b: 'combat', from: 'train', x: 1.5, y: -3.2, cost: 4, icon: 'shield', fam: SHIELD, name: 'Bulwark', desc: 'Shield bashes hit 25% harder', wstats: { bashDmg: 0.25 } },
  { id: 'sh2', b: 'combat', from: 'sh1', x: 2.05, y: -4.2, cost: 5, icon: 'shield', fam: SHIELD, name: 'Keen Guard', desc: 'Your parry window is 60% longer', wstats: { parryWin: 0.6 } },
  { id: 'sh3', b: 'combat', from: 'sh2', x: 2.6, y: -5.2, cost: 6, icon: 'shield', fam: SHIELD, name: 'Shield Rush', desc: 'Bashes carry you 30% farther and stun longer', wstats: { lungeDist: 0.3, stunAll: 0.15 } },
  { id: 'crit', b: 'combat', from: 'fury', x: -1.3, y: -1.9, cost: 3, icon: 'star', name: 'Killer Instinct', desc: 'Any weapon hit has a 5% chance to crit (double damage)', wstats: { crit: 0.05 } },
  { id: 'exec', b: 'combat', from: 'crit', x: -2.4, y: -2.6, cost: 4, icon: 'skull', name: 'Executioner', desc: '+20% damage to monsters below 40% health', wstats: { execute: 0.2 } },
  { id: 'attune', b: 'combat', from: 'fury', x: 1.3, y: -1.9, cost: 3, icon: 'rune', name: 'Attunement', desc: 'Runes deal 10% more damage', stats: { runeDmg: 0.1 } },
  { id: 'haste', b: 'combat', from: 'attune', x: 2.45, y: -2.5, cost: 4, icon: 'hourglass', name: 'Rune Haste', desc: 'Runes recharge 12% faster', stats: { cdr: 12 } },
  { id: 'elements', b: 'combat', from: 'haste', x: 7, y: -3, cost: 4, icon: 'rune', name: 'Elemental Mastery', desc: 'Opens the seven elements. Runes deal 5% more damage', stats: { runeDmg: 0.05 } },
  // Each element: TOUCH (your weapon carries it, and its runes and effects get stronger), POWER (its big-hit or kill effect),
  // HEART (resist it, your dash carries it, and its runes and effects get stronger still). Built from the old forge element upgrades.
  { id: 'ember1', b: 'ember', from: 'elements', x: 7.69, y: -4.10, cost: 4, icon: 'flame', name: 'Searing', desc: 'Your weapon hits burn. Ember runes and fire effects +10%', wstats: { burn: 1.5 }, astats: { attune_ember: 0.1 } },
  { id: 'ember2', b: 'ember', from: 'ember1', x: 8.23, y: -4.94, cost: 5, icon: 'flame', name: 'Fireburst', desc: 'Kills explode in flames, and big hits leave burning ground', wstats: { emberKill: 8, firePatch: 1.5 } },
  { id: 'ember3', b: 'ember', from: 'ember2', x: 8.76, y: -5.79, cost: 6, icon: 'heart_ember', name: 'Flame Heart', desc: 'Take 20% less fire damage, dashing leaves fire behind, and ember runes and fire effects +15%', astats: { ward_ember: 20, trail_ember: 2.5, attune_ember: 0.15 } },
  { id: 'frost1', b: 'frost', from: 'elements', x: 8.29, y: -3.14, cost: 4, icon: 'snow', name: 'Frostbite', desc: 'Your weapon hits slow monsters. Frost runes and ice effects +10%', wstats: { chill: 1.5 }, astats: { attune_frost: 0.1 } },
  { id: 'frost2', b: 'frost', from: 'frost1', x: 9.29, y: -3.25, cost: 5, icon: 'snow', name: 'Shatter', desc: '+20% damage to chilled monsters, and big hits fire 2 ice shards', wstats: { shatter: 0.2, icicles: 2 } },
  { id: 'frost3', b: 'frost', from: 'frost2', x: 10.28, y: -3.36, cost: 6, icon: 'heart_frost', name: 'Frost Heart', desc: 'Take 20% less ice damage, dashing leaves frost behind, and frost runes and ice effects +15%', astats: { ward_frost: 20, trail_frost: 1.5, attune_frost: 0.15 } },
  { id: 'storm1', b: 'storm', from: 'elements', x: 7.92, y: -2.08, cost: 4, icon: 'bolt', name: 'Static', desc: 'Every 3rd weapon hit zaps 2 monsters. Storm runes and lightning effects +10%', wstats: { static: 6 }, astats: { attune_storm: 0.1 } },
  { id: 'storm2', b: 'storm', from: 'storm1', x: 8.62, y: -1.37, cost: 5, icon: 'bolt', name: 'Chain Lightning', desc: 'Big hits chain lightning to 2 monsters, and kills call lightning down', wstats: { chain: 2, thunderKill: 8 } },
  { id: 'storm3', b: 'storm', from: 'storm2', x: 9.33, y: -0.66, cost: 6, icon: 'heart_storm', name: 'Storm Heart', desc: 'Take 20% less lightning damage, your dash ends in a zap, and storm runes and lightning effects +15%', astats: { ward_storm: 20, dashZap: 7, attune_storm: 0.15 } },
  { id: 'moon1', b: 'moon', from: 'elements', x: 6.85, y: -1.71, cost: 4, icon: 'crescent', name: 'Moonlit', desc: 'Big weapon hits burst with moonlight. Moon runes and moon effects +10%', wstats: { lunar: 8 }, astats: { attune_moon: 0.1 } },
  { id: 'moon2', b: 'moon', from: 'moon1', x: 6.74, y: -0.72, cost: 5, icon: 'crescent', name: 'Star Seekers', desc: 'Big hits release 2 homing stars, and hits sometimes heal you', wstats: { motes: 2, leech: 0.12 } },
  { id: 'moon3', b: 'moon', from: 'moon2', x: 6.62, y: 0.28, cost: 6, icon: 'heart_moon', name: 'Moon Heart', desc: 'Take 20% less moon damage, kills often reset your dash, and moon runes and moon effects +15%', astats: { ward_moon: 20, killReset: 0.3, attune_moon: 0.15 } },
  { id: 'gale1', b: 'gale', from: 'elements', x: 5.90, y: -2.31, cost: 4, icon: 'wind', name: 'Gusting', desc: 'Your weapon knocks monsters 40% farther. Gale runes and wind effects +10%', wstats: { gust: 0.4 }, astats: { attune_gale: 0.1 } },
  { id: 'gale2', b: 'gale', from: 'gale1', x: 5.05, y: -1.78, cost: 5, icon: 'wind', name: 'Cyclone', desc: 'Big hits spawn a pulling whirlwind, and hits make you faster', wstats: { cyclone: 3, haste: 0.15 } },
  { id: 'gale3', b: 'gale', from: 'gale2', x: 4.20, y: -1.25, cost: 6, icon: 'heart_gale', name: 'Gale Heart', desc: 'Take 20% less wind damage, dashing blasts monsters away, and gale runes and wind effects +15%', astats: { ward_gale: 20, dashGust: 4, attune_gale: 0.15 } },
  { id: 'venom1', b: 'venom', from: 'elements', x: 5.77, y: -3.43, cost: 4, icon: 'venom', name: 'Venomous', desc: 'Your weapon hits poison. Venom runes and poison effects +10%', wstats: { poison: 2 }, astats: { attune_venom: 0.1 } },
  { id: 'venom2', b: 'venom', from: 'venom1', x: 4.83, y: -3.77, cost: 5, icon: 'venom', name: 'Plague', desc: 'Poisoned monsters you kill burst into a toxic cloud, and you deal +20% to poisoned monsters', wstats: { plague: 3, corrode: 0.2 } },
  { id: 'venom3', b: 'venom', from: 'venom2', x: 3.89, y: -4.10, cost: 6, icon: 'heart_venom', name: 'Venom Heart', desc: 'Take 20% less poison damage, dashing leaves poison behind, and venom runes and poison effects +15%', astats: { ward_venom: 20, trail_venom: 2, attune_venom: 0.15 } },
  { id: 'stone1', b: 'stone', from: 'elements', x: 6.57, y: -4.23, cost: 4, icon: 'rock', name: 'Quaking', desc: 'Big weapon hits quake and stun. Stone runes and earth effects +10%', wstats: { quake: 9 }, astats: { attune_stone: 0.1 } },
  { id: 'stone2', b: 'stone', from: 'stone1', x: 6.25, y: -5.17, cost: 5, icon: 'rock', name: 'Fissure', desc: 'Big hits crack the ground forward, and hits give you guard', wstats: { fissure: 6, guardOnHit: 1 } },
  { id: 'stone3', b: 'stone', from: 'stone2', x: 5.92, y: -6.12, cost: 6, icon: 'heart_stone', name: 'Stone Heart', desc: 'Take 20% less earth damage, your dash ends in a quake, and stone runes and earth effects +15%', astats: { ward_stone: 20, dashQuake: 7, attune_stone: 0.15 } },

  // ---- GENERAL
  { id: 'vigor', b: 'general', from: 'heart', x: 1.3, y: 0.5, cost: 2, icon: 'heart', name: 'Vigor', desc: '+15 max HP', stats: { maxHp: 15 } },
  { id: 'swift', b: 'general', from: 'vigor', x: 2.5, y: 0.6, cost: 3, icon: 'boot', name: 'Swift Tide', desc: '+8% move speed', stats: { speed: 0.08 } },
  { id: 'skin', b: 'general', from: 'swift', x: 3.6, y: 0.25, cost: 4, icon: 'helm', name: 'Stone Skin', desc: '+6 armor', stats: { def: 6 } },
  { id: 'luck', b: 'general', from: 'skin', x: 4.7, y: 0.05, cost: 5, icon: 'clover', name: 'Lucky Star', desc: '6% chance to dodge a hit', stats: { dodge: 0.06 } },
  { id: 'well', b: 'general', from: 'luck', x: 5.8, y: -0.1, cost: 6, icon: 'potion', name: 'Moonwell', desc: 'Regenerate 0.5 HP a second', stats: { regen: 0.5 } },
  { id: 'fleet', b: 'general', from: 'swift', x: 3.6, y: 1.25, cost: 4, icon: 'dash', name: 'Fleet Foot', desc: 'Your dash recharges 20% faster', stats: { dashCd: 0.2 } },
  { id: 'pockets', b: 'general', from: 'fleet', x: 4.7, y: 1.55, cost: 5, icon: 'coin', name: 'Deep Pockets', desc: '+25% gold', stats: { goldMul: 0.25 } },
  { id: 'iron', b: 'general', from: 'pockets', x: 5.8, y: 1.85, cost: 6, icon: 'heart2', name: 'Iron Heart', desc: '+25 max HP', stats: { maxHp: 25 } },

  // ---- SPECIAL ROOMS
  { id: 'sense', b: 'rooms', from: 'heart', x: 0, y: 1.3, cost: 2, icon: 'chest', name: 'Treasure Sense', desc: 'Chests you open give 50% more gold and materials', stats: { chestMore: 0.5 } },
  { id: 'tongue', b: 'rooms', from: 'sense', x: -1.6, y: 2.1, cost: 3, icon: 'bag', name: 'Silver Tongue', desc: 'Shop prices are 20% lower for you', stats: { shopDisc: 0.2 } },
  { id: 'idol', b: 'rooms', from: 'tongue', x: -2.3, y: 3.05, cost: 4, icon: 'dice', name: "Idol's Favor", desc: 'The gambling idol rarely comes up empty for you', stats: { gambleLuck: 1 } },
  { id: 'spring', b: 'rooms', from: 'sense', x: -0.5, y: 2.5, cost: 3, icon: 'fountain', name: 'Clear Spring', desc: 'Moon springs cleanse twice as much corruption', stats: { cleanse: 1 } },
  { id: 'altar', b: 'rooms', from: 'spring', x: -0.7, y: 3.6, cost: 4, icon: 'altar', name: 'Altar Seeker', desc: 'Moon altars offer a 4th pact', stats: { pactPick: 1 } },
  { id: 'sight', b: 'rooms', from: 'sense', x: 0.5, y: 2.5, cost: 3, icon: 'eye', name: 'Secret Sight', desc: "Cracked walls hiding secret rooms glow so you can't miss them", stats: { secretSight: 1 } },
  { id: 'hoard', b: 'rooms', from: 'sight', x: 0.7, y: 3.6, cost: 4, icon: 'gem', name: 'Hoarder', desc: 'Chests you open are 25% more likely to hold a Moonstone Shard', stats: { chestShard: 0.25 } },
  { id: 'coven', b: 'rooms', from: 'sense', x: 1.6, y: 2.1, cost: 3, icon: 'hat', name: 'Coven Friend', desc: 'The witch offers a 5th rune', stats: { witchPick: 1 } },
  { id: 'spoils', b: 'rooms', from: 'coven', x: 2.3, y: 3.05, cost: 4, icon: 'crown', name: "Champion's Spoils", desc: 'Arena trials and statue duels give a second chest', stats: { trialChest: 1 } },

  // ---- LIGHT (resist the stone)
  { id: 'steady', b: 'light', side: 'light', from: 'heart', x: -1.4, y: -0.55, cost: 2, icon: 'sun', name: 'Steady Mind', desc: 'You gain 20% less corruption', stats: { corrRes: 0.2 } },
  { id: 'vessel', b: 'light', side: 'light', from: 'steady', x: -2.6, y: -0.9, cost: 3, icon: 'vessel', name: 'Deep Vessel', desc: 'Your corruption bar holds 30% more', stats: { corrCap: 0.3 } },
  { id: 'last', b: 'light', side: 'light', from: 'vessel', x: -3.6, y: -1.6, cost: 4, icon: 'candle', name: 'Last Light', desc: 'Once a run, a killing blow leaves you at 1 HP', stats: { lastLight: 1 } },
  { id: 'radiance', b: 'light', side: 'light', from: 'vessel', x: -3.85, y: -0.6, cost: 4, icon: 'rays', name: 'Radiance', desc: '+15% damage while your corruption bar is under half', stats: { radiance: 0.15 } },
  { id: 'pure', b: 'light', side: 'light', from: 'last', x: -4.7, y: -2.05, cost: 5, icon: 'purity', name: 'Pure Heart', desc: 'You gain another 20% less corruption', stats: { corrRes: 0.2 } },
  { id: 'dawn', b: 'light', side: 'light', from: 'radiance', x: -5.0, y: -0.95, cost: 6, icon: 'dawn', name: 'Dawnbreaker', desc: "Deal 30% more damage to shadows (yours and your friends')", stats: { shadowBane: 0.3 } },

  // ---- DARK (feed the stone)
  { id: 'hunger', b: 'dark', side: 'dark', from: 'heart', x: -1.4, y: 0.65, cost: 2, icon: 'fang', name: 'Hunger', desc: 'Devouring heals twice as much', stats: { devour: 1 } },
  { id: 'blood', b: 'dark', side: 'dark', from: 'hunger', x: -2.6, y: 1.0, cost: 3, icon: 'blood', name: 'Blood Moon', desc: 'Heal 3% of the damage you deal', stats: { lifesteal: 0.03 } },
  { id: 'feast', b: 'dark', side: 'dark', from: 'blood', x: -2.85, y: 2.1, cost: 3, icon: 'feast', name: 'Moon Feast', desc: 'Twice as many monsters are moon-touched (more to devour)', stats: { moonMore: 1 } },
  { id: 'full', b: 'dark', side: 'dark', from: 'blood', x: -3.85, y: 0.55, cost: 4, icon: 'fullmoon', name: 'Full Moon', desc: 'Moon Surge lasts 50% longer', stats: { surgeTime: 0.5 } },
  { id: 'eclipse', b: 'dark', side: 'dark', from: 'feast', x: -3.9, y: 2.55, cost: 5, icon: 'eclipse', name: 'Eclipse', desc: 'The fuller your corruption bar, the harder you hit (up to +25%)', stats: { eclipse: 0.25 } },
  { id: 'eaten', b: 'dark', side: 'dark', from: 'full', x: -5.0, y: 0.8, cost: 6, icon: 'burst', name: 'Moon-Eaten', desc: "Moon Surge's blast is twice as big", stats: { surgeBlast: 1 } },
  { id: 'tide', b: 'dark', side: 'dark', from: 'eaten', x: -5.3, y: 1.9, cost: 6, icon: 'wave', name: 'Black Tide', desc: 'Moon Surge recharges 35% faster', stats: { surgeCdr: 0.35 } },
];
export const NODE = Object.fromEntries(NODES.map(n => [n.id, n]));
export const NODE_OF = id => NODE[id];
export const owns = id => !!(G.tree && G.tree[id]);

// Light vs Dark: which side you chose (null until you buy one of them). The other side is sealed forever.
export function chosenSide() {
  for (const id of Object.keys(G.tree || {})) { const n = NODE[id]; if (n?.side) return n.side; }
  return null;
}
export const sealed = n => !!n.side && !!chosenSide() && chosenSide() !== n.side;
export const reachable = n => !n.from || owns(n.from);

// Everything you've unlocked, added up.
export function treeStats() {
  const o = {};
  for (const id of Object.keys(G.tree || {})) { const n = NODE[id]; if (n?.stats) for (const [k, v] of Object.entries(n.stats)) o[k] = (o[k] || 0) + v; }
  return o;
}
// Weapon skills that apply to a weapon (base = 'sword', 'bow', ...).
export function treeWeaponStats(base) {
  const o = {};
  for (const id of Object.keys(G.tree || {})) { const n = NODE[id]; if (n?.wstats && (!n.fam || n.fam.includes(base))) for (const [k, v] of Object.entries(n.wstats)) o[k] = (o[k] || 0) + v; }
  return o;
}

// Armor-side skills (element wards, dash effects, attunement), added up the same way armor upgrades are (see armor.js).
export function treeArmorStats() {
  const o = {};
  for (const id of Object.keys(G.tree || {})) { const n = NODE[id]; if (n?.astats) for (const [k, v] of Object.entries(n.astats)) o[k] = (o[k] || 0) + v; }
  return o;
}

// The old 3-column tree (before the web): anything bought there is refunded in shards, once.
const OLD = { l1: 2, l2: 3, l3: 4, l4: 5, l5: 6, l6: 8, m1: 2, m2: 3, m3: 4, m4: 5, m5: 6, m6: 8, d1: 2, d2: 3, d3: 4, d4: 5, d5: 6, d6: 8 };
export function migrateTree() {
  let back = 0;
  for (const id of Object.keys(G.tree || {})) if (OLD[id]) { back += OLD[id]; delete G.tree[id]; }
  if (back) G.materials['shard#0'] = (G.materials['shard#0'] || 0) + back;
  return back;
}

// ---- corruption: how big the bar is (the same for everyone, Deep Vessel makes it bigger)
export const CORR_MAX = 100;
export const corrMax = () => Math.round(CORR_MAX * (1 + (treeStats().corrCap || 0)));
