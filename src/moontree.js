// The Moonstone (in the Workshop): a web of skills you buy with Moonstone Shards. What you unlock lasts forever.
//
// Everything grows out of the MOONSTONE HEART in the middle. You can buy a skill once the one it grows from is yours.
//   COMBAT (up)          - damage, weapon families, the Killer's Path, runes and the seven elements
//   GENERAL (right)      - health, gold, and your Body: Swift or Ironhide
//   SPECIAL ROOMS (down) - shops, the gambling idol, springs, altars, chests, secret walls, the witch, trials and duels
//   LIGHT / DARK (left)  - resist the stone, or feed on it
//
// PICK ONE: many skills sit on forks (CHOICES below). Buying any skill on one path of a fork seals the fork's other paths
// forever. A path can lead to another fork (Swift -> Phantom or Windrunner). Light vs Dark is the biggest fork of all.
// Node fields: choice / pick = which fork and which path the skill belongs to (every skill on a path carries them).
//
// Where a skill sits: x / y, or `a` (direction from the skill it grows from, in degrees: 0 = right, -90 = up) and `d`
// (distance, default 1.25). place() then nudges skills apart so nothing overlaps.
//
// stats: added to your stats everywhere (blessings.js), same names as pacts plus the stone's own (see where each is read).
//   Element skill stats (burnHurt, chillDmg, zapMore...) are read through skills.js partyTree(): they work for the whole party.
// wstats: weapon stats (same names as forge upgrades, see player.js wm()), only for the weapons in fam (all if no fam).
// astats: armor stats (same names as armor upgrades: ward_<el>, attune_<el>, guard, thorns, dashIfr, killReset), see armor.js.

import { G } from './state.js';

const BLADES = ['sword', 'dagger', 'greatsword', 'scythe'], HEAVY = ['hammer', 'gauntlets', 'flail'], REACH = ['spear', 'glaive', 'bow'], SHIELD = ['shield'];

export const BRANCHES = {
  core:    { name: 'THE HEART', color: '#f1efff' },
  combat:  { name: 'COMBAT', color: '#ff8a5a' },
  general: { name: 'GENERAL', color: '#7dff9a' },
  rooms:   { name: 'SPECIAL ROOMS', color: '#ffd34a' },
  light:   { name: 'LIGHT', color: '#c4f5ff' },
  dark:    { name: 'DARK', color: '#c48cff' },
  pets:    { name: 'MOON PETS', color: '#ff9ac8' },
  ember: { name: 'COMBAT / FIRE', color: '#f07a2a' },
  frost: { name: 'COMBAT / ICE', color: '#45c3ee' },
  storm: { name: 'COMBAT / LIGHTNING', color: '#f2d43a' },
  moon:  { name: 'COMBAT / MOON', color: '#a9a2ff' },
  gale:  { name: 'COMBAT / WIND', color: '#86e3d2' },
  venom: { name: 'COMBAT / POISON', color: '#86d84a' },
  stone: { name: 'COMBAT / EARTH', color: '#c89a64' },
};

// The forks. name: what the card calls it. paths: each path's name. at: the skill the fork grows from.
export const CHOICES = {
  soul:    { name: 'Light or Dark', at: 'heart', paths: { light: 'the Light', dark: 'the Dark' } },
  light:   { name: 'the Light', at: 'vessel', paths: { guardian: 'Guardian', radiant: 'Radiant' } },
  dark:    { name: 'the Dark', at: 'blood', paths: { glutton: 'Glutton', eater: 'Moon-Eater' } },
  blade:   { name: 'Blade Style', at: 'bl2', paths: { duel: 'Duelist', dance: 'Blade Dancer' } },
  heavy:   { name: 'Heavy Style', at: 'hv2', paths: { crush: 'Crusher', charge: 'Colossus' } },
  reach:   { name: 'Reach Style', at: 'rc2', paths: { sniper: 'Sharpshooter', skirm: 'Skirmisher' } },
  shield:  { name: 'Shield Style', at: 'sh2', paths: { bastion: 'Bastion', rush: 'Charger' } },
  killer:  { name: "Killer's Path", at: 'exec', paths: { assassin: 'Assassin', reaper: 'Reaper', berserk: 'Berserker' } },
  body:    { name: 'Body', at: 'vigor', paths: { swift: 'Swift', bulk: 'Ironhide' } },
  swift:   { name: 'Swift', at: 'luck', paths: { phantom: 'Phantom', runner: 'Windrunner' } },
  bulk:    { name: 'Ironhide', at: 'well', paths: { titan: 'Titan', clad: 'Ironclad' } },
  pack:    { name: 'the Pack', at: 'pet3', paths: { fierce: 'Fierce', loyal: 'Loyal', wild: 'Wild' } },
  fortune: { name: 'Fortune', at: 'tongue', paths: { roller: 'High Roller', haggler: 'Haggler' } },
};

export const NODES = [
  { id: 'heart', b: 'core', x: 0, y: 0, cost: 1, icon: 'moon', name: 'Moonstone Heart', desc: 'Wake the stone. +5 max HP', stats: { maxHp: 5 } },

  // ================= COMBAT
  { id: 'fury', b: 'combat', from: 'heart', a: -90, d: 1.5, cost: 2, icon: 'fist', name: 'Moon Fury', desc: '+8% weapon damage', stats: { dmg: 0.08 } },
  { id: 'train', b: 'combat', from: 'fury', a: -90, d: 1.6, cost: 3, icon: 'anvil', name: 'Weapon Training', desc: 'Every weapon attacks 6% faster', wstats: { speed: 0.06 } },
  // -- Blades
  { id: 'bl1', b: 'combat', from: 'train', a: -150, d: 1.5, cost: 4, icon: 'sword', fam: BLADES, name: 'Blade Discipline', desc: '+12% damage with blades (sword, daggers, greatsword, scythe)', wstats: { dmg: 0.12 } },
  { id: 'bl2', b: 'combat', from: 'bl1', a: -150, cost: 5, icon: 'sword', fam: BLADES, name: 'Flowing Edge', desc: 'Blades swing 12% faster', wstats: { speed: 0.12 } },
  { id: 'bl3', b: 'combat', from: 'bl2', a: -178, choice: 'blade', pick: 'duel', cost: 6, icon: 'sword', fam: BLADES, name: 'Keen Edge', desc: 'DUELIST: blade hits have a 10% chance to crit (double damage)', wstats: { crit: 0.1 } },
  { id: 'blD2', b: 'combat', from: 'bl3', a: -178, choice: 'blade', pick: 'duel', cost: 7, icon: 'skull', fam: BLADES, name: 'Coup de Grace', desc: 'DUELIST: blades deal 30% more to monsters below 40% health', wstats: { execute: 0.3 } },
  { id: 'blW1', b: 'combat', from: 'bl2', a: -128, choice: 'blade', pick: 'dance', cost: 6, icon: 'sword', fam: BLADES, name: 'Flurry', desc: 'BLADE DANCER: blade combos are 15% faster', wstats: { comboSpeed: 0.15 } },
  { id: 'blW2', b: 'combat', from: 'blW1', a: -128, choice: 'blade', pick: 'dance', cost: 7, icon: 'wind', fam: BLADES, name: 'Wide Arcs', desc: 'BLADE DANCER: blade swings are 25% wider', wstats: { arc: 0.25 } },
  // -- Heavy
  { id: 'hv1', b: 'combat', from: 'train', a: -115, d: 1.5, cost: 4, icon: 'hammer', fam: HEAVY, name: 'Heft', desc: '+12% damage with heavy weapons (hammer, gauntlets, flail)', wstats: { dmg: 0.12 } },
  { id: 'hv2', b: 'combat', from: 'hv1', a: -115, cost: 5, icon: 'hammer', fam: HEAVY, name: 'Earthshaker', desc: 'Heavy weapons knock 40% farther, and big hits deal 10% more damage', wstats: { kb: 0.4, bigStun: 0.25 } },
  { id: 'hvC1', b: 'combat', from: 'hv2', a: -133, choice: 'heavy', pick: 'crush', cost: 6, icon: 'hammer', fam: HEAVY, name: 'Crushing Blows', desc: 'CRUSHER: big heavy hits (combo finishers) deal 20% more', wstats: { finisher: 0.2 } },
  { id: 'hvC2', b: 'combat', from: 'hvC1', a: -133, choice: 'heavy', pick: 'crush', cost: 7, icon: 'star', fam: HEAVY, name: 'Concussion', desc: 'CRUSHER: every heavy hit deals 10% more damage', wstats: { stunAll: 0.25 } },
  { id: 'hvJ1', b: 'combat', from: 'hv2', a: -98, choice: 'heavy', pick: 'charge', cost: 6, icon: 'hourglass', fam: HEAVY, name: 'Wind-Up', desc: 'COLOSSUS: heavy charge attacks charge 20% faster', wstats: { charge: 0.2 } },
  { id: 'hvJ2', b: 'combat', from: 'hvJ1', a: -98, choice: 'heavy', pick: 'charge', cost: 7, icon: 'burst', fam: HEAVY, name: 'Colossal Swing', desc: 'COLOSSUS: heavy charge attacks deal 30% more', wstats: { chargeDmg: 0.3 } },
  // -- Reach
  { id: 'rc1', b: 'combat', from: 'train', a: -65, d: 1.5, cost: 4, icon: 'bow', fam: REACH, name: 'Long Arm', desc: '+12% damage with reach weapons (spear, glaive, bow)', wstats: { dmg: 0.12 } },
  { id: 'rc2', b: 'combat', from: 'rc1', a: -65, cost: 5, icon: 'bow', fam: REACH, name: 'Far Reach', desc: 'Reach weapons reach 15% farther, arrows fly 20% faster', wstats: { range: 0.15, arrowSpeed: 0.2 } },
  { id: 'rc3', b: 'combat', from: 'rc2', a: -82, choice: 'reach', pick: 'sniper', cost: 6, icon: 'bow', fam: REACH, name: 'Piercer', desc: 'SHARPSHOOTER: arrows pierce one more monster, glaives bounce once more', wstats: { pierce: 1, bounces: 1 } },
  { id: 'rcS2', b: 'combat', from: 'rc3', a: -82, choice: 'reach', pick: 'sniper', cost: 7, icon: 'eye', fam: REACH, name: 'Dead Eye', desc: 'SHARPSHOOTER: reach weapons crit 12% of the time (double damage)', wstats: { crit: 0.12 } },
  { id: 'rcK1', b: 'combat', from: 'rc2', a: -47, choice: 'reach', pick: 'skirm', cost: 6, icon: 'dash', fam: REACH, name: 'Hit and Run', desc: 'SKIRMISHER: reach weapons deal 40% more right after a dash', wstats: { dashStrike: 0.4 } },
  { id: 'rcK2', b: 'combat', from: 'rcK1', a: -47, choice: 'reach', pick: 'skirm', cost: 7, icon: 'fang', fam: REACH, name: 'Harpoon', desc: 'SKIRMISHER: big reach hits pull monsters to you', wstats: { hook: 0.4 } },
  // -- Shield
  { id: 'sh1', b: 'combat', from: 'train', a: -30, d: 1.5, cost: 4, icon: 'shield', fam: SHIELD, name: 'Bulwark', desc: 'Shield bashes hit 25% harder', wstats: { bashDmg: 0.25 } },
  { id: 'sh2', b: 'combat', from: 'sh1', a: -30, cost: 5, icon: 'shield', fam: SHIELD, name: 'Keen Guard', desc: 'Your parry window is 60% longer', wstats: { parryWin: 0.6 } },
  { id: 'shB1', b: 'combat', from: 'sh2', a: -50, choice: 'shield', pick: 'bastion', cost: 6, icon: 'helm', name: 'Steady Guard', desc: 'BASTION: +6 guard that softens hits and refills when you are not hit', astats: { guard: 6 } },
  { id: 'shB2', b: 'combat', from: 'shB1', a: -50, choice: 'shield', pick: 'bastion', cost: 7, icon: 'shield', name: 'Spiked Shield', desc: 'BASTION: monsters that hit you take 20% of it back', astats: { thorns: 0.2 } },
  { id: 'sh3', b: 'combat', from: 'sh2', a: -12, choice: 'shield', pick: 'rush', cost: 6, icon: 'dash', fam: SHIELD, name: 'Shield Rush', desc: 'CHARGER: bashes carry you 30% farther and hit 10% harder', wstats: { lungeDist: 0.3, stunAll: 0.25 } },
  { id: 'shR2', b: 'combat', from: 'sh3', a: -12, choice: 'shield', pick: 'rush', cost: 7, icon: 'burst', fam: SHIELD, name: 'Battering Ram', desc: 'CHARGER: bashes hit 40% harder', wstats: { bashDmg: 0.4 } },
  // -- the Killer's Path
  { id: 'crit', b: 'combat', from: 'fury', a: -160, d: 1.5, cost: 3, icon: 'star', name: 'Killer Instinct', desc: 'Any weapon hit has a 5% chance to crit (double damage)', wstats: { crit: 0.05 } },
  { id: 'exec', b: 'combat', from: 'crit', a: -160, cost: 4, icon: 'skull', name: 'Executioner', desc: '+20% damage to monsters below 40% health', wstats: { execute: 0.2 } },
  { id: 'ks1', b: 'combat', from: 'exec', a: -128, choice: 'killer', pick: 'assassin', cost: 6, icon: 'dash', name: 'Ambush', desc: 'ASSASSIN: +35% weapon damage right after a dash', wstats: { dashStrike: 0.35 } },
  { id: 'ks2', b: 'combat', from: 'ks1', a: -135, choice: 'killer', pick: 'assassin', cost: 7, icon: 'eclipse', name: 'Shadowstep', desc: 'ASSASSIN: your dash keeps you untouchable a little longer', astats: { dashIfr: 0.1 } },
  { id: 'kr1', b: 'combat', from: 'exec', a: -155, choice: 'killer', pick: 'reaper', cost: 6, icon: 'skull', name: 'Reap', desc: 'REAPER: weapon kills heal you 2 HP', wstats: { lifeOnKill: 2 } },
  { id: 'kr2', b: 'combat', from: 'kr1', a: -160, choice: 'killer', pick: 'reaper', cost: 7, icon: 'feast', name: 'Grim Harvest', desc: 'REAPER: another +15% damage to monsters below 40% health', wstats: { execute: 0.15 } },
  { id: 'kb1', b: 'combat', from: 'exec', a: 180, choice: 'killer', pick: 'berserk', cost: 6, icon: 'fist', name: 'Rage', desc: 'BERSERKER: +15% damage while you are under half health', stats: { lowHpDmg: 0.15 } },
  { id: 'kb2', b: 'combat', from: 'kb1', a: 180, choice: 'killer', pick: 'berserk', cost: 7, icon: 'blood', name: 'Bloodlust', desc: 'BERSERKER: heal 2% of the damage you deal', stats: { lifesteal: 0.02 } },
  // -- runes
  { id: 'attune', b: 'combat', from: 'fury', a: -20, d: 1.5, cost: 3, icon: 'rune', name: 'Attunement', desc: 'Runes deal 10% more damage', stats: { runeDmg: 0.1 } },
  { id: 'haste', b: 'combat', from: 'attune', a: -20, cost: 4, icon: 'hourglass', name: 'Rune Haste', desc: 'Runes recharge 12% faster', stats: { cdr: 12 } },
  { id: 'elements', b: 'combat', from: 'haste', x: 11, y: -4.6, cost: 4, icon: 'rune', name: 'Elemental Mastery', desc: 'Opens the seven elements. Runes deal 5% more damage', stats: { runeDmg: 0.05 } },
  // (the seven elements are added below by ELEMENTS)

  // ================= GENERAL
  { id: 'vigor', b: 'general', from: 'heart', a: 15, d: 1.5, cost: 2, icon: 'heart', name: 'Vigor', desc: '+15 max HP', stats: { maxHp: 15 } },
  { id: 'pockets', b: 'general', from: 'vigor', a: 65, cost: 4, icon: 'coin', name: 'Deep Pockets', desc: '+25% gold', stats: { goldMul: 0.25 } },
  // -- Body: Swift ...
  { id: 'swift', b: 'general', from: 'vigor', a: 3, choice: 'body', pick: 'swift', cost: 3, icon: 'boot', name: 'Swift Tide', desc: 'SWIFT: +8% move speed', stats: { speed: 0.08 } },
  { id: 'fleet', b: 'general', from: 'swift', a: 3, choice: 'body', pick: 'swift', cost: 4, icon: 'dash', name: 'Fleet Foot', desc: 'SWIFT: your dash recharges 20% faster', stats: { dashCd: 0.2 } },
  { id: 'luck', b: 'general', from: 'fleet', a: 3, choice: 'body', pick: 'swift', cost: 5, icon: 'clover', name: 'Lucky Star', desc: 'SWIFT: 6% chance to dodge a hit', stats: { dodge: 0.06 } },
  { id: 'sp1', b: 'general', from: 'luck', a: -12, choice: 'swift', pick: 'phantom', cost: 6, icon: 'eclipse', name: 'Ghost Step', desc: 'PHANTOM: your dash keeps you untouchable a little longer', astats: { dashIfr: 0.12 } },
  { id: 'sp2', b: 'general', from: 'sp1', a: -12, choice: 'swift', pick: 'phantom', cost: 8, icon: 'fullmoon', name: 'Blink', desc: 'PHANTOM: kills have a 25% chance to reset your dash', astats: { killReset: 0.25 } },
  { id: 'sr1', b: 'general', from: 'luck', a: 30, choice: 'swift', pick: 'runner', cost: 6, icon: 'boot', name: 'Second Wind', desc: 'WINDRUNNER: another +10% move speed', stats: { speed: 0.1 } },
  { id: 'sr2', b: 'general', from: 'sr1', a: 30, choice: 'swift', pick: 'runner', cost: 8, icon: 'dash', name: 'Momentum', desc: 'WINDRUNNER: +30% weapon damage right after a dash', wstats: { dashStrike: 0.3 } },
  // -- ... or Ironhide
  { id: 'skin', b: 'general', from: 'vigor', a: 40, choice: 'body', pick: 'bulk', cost: 3, icon: 'helm', name: 'Stone Skin', desc: 'IRONHIDE: +6 armor', stats: { def: 6 } },
  { id: 'iron', b: 'general', from: 'skin', a: 40, choice: 'body', pick: 'bulk', cost: 4, icon: 'heart2', name: 'Iron Heart', desc: 'IRONHIDE: +25 max HP', stats: { maxHp: 25 } },
  { id: 'well', b: 'general', from: 'iron', a: 40, choice: 'body', pick: 'bulk', cost: 5, icon: 'potion', name: 'Moonwell', desc: 'IRONHIDE: dashing through an attack heals 2 HP', stats: { dodgeHeal: 2 } },
  { id: 'bt1', b: 'general', from: 'well', a: 15, choice: 'bulk', pick: 'titan', cost: 6, icon: 'heart', name: "Giant's Blood", desc: 'TITAN: +40 max HP', stats: { maxHp: 40 } },
  { id: 'bt2', b: 'general', from: 'bt1', a: 15, choice: 'bulk', pick: 'titan', cost: 8, icon: 'vessel', name: 'Unbreakable', desc: 'TITAN: +10 guard that softens hits and refills when you are not hit', astats: { guard: 10 } },
  { id: 'bi1', b: 'general', from: 'well', a: 70, choice: 'bulk', pick: 'clad', cost: 6, icon: 'helm', name: 'Plated', desc: 'IRONCLAD: another +8 armor', stats: { def: 8 } },
  { id: 'bi2', b: 'general', from: 'bi1', a: 70, choice: 'bulk', pick: 'clad', cost: 8, icon: 'shield', name: 'Thornmail', desc: 'IRONCLAD: monsters that hit you take 25% of it back', astats: { thorns: 0.25 } },

  // ================= SPECIAL ROOMS
  { id: 'sense', b: 'rooms', from: 'heart', a: 90, d: 1.5, cost: 2, icon: 'chest', name: 'Treasure Sense', desc: 'Chests you open give 50% more gold and materials', stats: { chestMore: 0.5 } },
  { id: 'tongue', b: 'rooms', from: 'sense', a: 145, cost: 3, icon: 'bag', name: 'Silver Tongue', desc: 'Shop prices are 20% lower for you', stats: { shopDisc: 0.2 } },
  { id: 'idol', b: 'rooms', from: 'tongue', a: 165, choice: 'fortune', pick: 'roller', cost: 4, icon: 'dice', name: "Idol's Favor", desc: 'HIGH ROLLER: the gambling idol almost never comes up empty for you', stats: { gambleLuck: 1 } },
  { id: 'roll2', b: 'rooms', from: 'idol', a: 165, choice: 'fortune', pick: 'roller', cost: 5, icon: 'coin', name: 'Double or Nothing', desc: 'HIGH ROLLER: the gambling idol lets you spin 2 more times', stats: { gambleUses: 2 } },
  { id: 'hag1', b: 'rooms', from: 'tongue', a: 120, choice: 'fortune', pick: 'haggler', cost: 4, icon: 'bag', name: 'Haggler', desc: 'HAGGLER: shop prices drop another 15%', stats: { shopDisc: 0.15 } },
  { id: 'hag2', b: 'rooms', from: 'hag1', a: 120, choice: 'fortune', pick: 'haggler', cost: 5, icon: 'coin', name: 'Penny Pincher', desc: 'HAGGLER: +15% gold', stats: { goldMul: 0.15 } },
  { id: 'spring', b: 'rooms', from: 'sense', a: 105, cost: 3, icon: 'fountain', name: 'Clear Spring', desc: 'Moon springs cleanse twice as much corruption', stats: { cleanse: 1 } },
  { id: 'altar', b: 'rooms', from: 'spring', a: 105, cost: 4, icon: 'altar', name: 'Altar Seeker', desc: 'Moon altars offer a 4th pact', stats: { pactPick: 1 } },
  { id: 'sight', b: 'rooms', from: 'sense', a: 75, cost: 3, icon: 'eye', name: 'Secret Sight', desc: "Cracked walls hiding secret rooms glow so you can't miss them", stats: { secretSight: 1 } },
  { id: 'hoard', b: 'rooms', from: 'sight', a: 75, cost: 4, icon: 'gem', name: 'Hoarder', desc: 'Chests you open are 25% more likely to hold a Moonstone Shard', stats: { chestShard: 0.25 } },
  { id: 'coven', b: 'rooms', from: 'sense', a: 40, cost: 3, icon: 'hat', name: 'Coven Friend', desc: 'The witch offers a 5th rune', stats: { witchPick: 1 } },
  { id: 'spoils', b: 'rooms', from: 'coven', a: 40, cost: 4, icon: 'crown', name: "Champion's Spoils", desc: 'Arena trials and statue duels give a second chest', stats: { trialChest: 1 } },

  // ================= LIGHT (resist the stone) ...
  { id: 'steady', b: 'light', from: 'heart', a: -160, d: 1.6, choice: 'soul', pick: 'light', cost: 2, icon: 'sun', name: 'Steady Mind', desc: 'You gain 20% less corruption', stats: { corrRes: 0.2 } },
  { id: 'vessel', b: 'light', from: 'steady', a: -170, choice: 'soul', pick: 'light', cost: 3, icon: 'vessel', name: 'Deep Vessel', desc: 'Your corruption bar holds 30% more', stats: { corrCap: 0.3 } },
  { id: 'last', b: 'light', from: 'vessel', a: -152, choice: 'light', pick: 'guardian', cost: 5, icon: 'candle', name: 'Last Light', desc: 'GUARDIAN: once a run, a killing blow leaves you at 1 HP', stats: { lastLight: 1 } },
  { id: 'pure', b: 'light', from: 'last', a: -160, choice: 'light', pick: 'guardian', cost: 6, icon: 'purity', name: 'Pure Heart', desc: 'GUARDIAN: you gain another 20% less corruption', stats: { corrRes: 0.2 } },
  { id: 'radiance', b: 'light', from: 'vessel', a: -178, choice: 'light', pick: 'radiant', cost: 5, icon: 'rays', name: 'Radiance', desc: 'RADIANT: +15% damage while your corruption bar is under half', stats: { radiance: 0.15 } },
  { id: 'dawn', b: 'light', from: 'radiance', a: -178, choice: 'light', pick: 'radiant', cost: 6, icon: 'dawn', name: 'Dawnbreaker', desc: "RADIANT: deal 30% more damage to shadows (yours and your friends')", stats: { shadowBane: 0.3 } },
  // ================= ... or DARK (feed on it)
  { id: 'hunger', b: 'dark', from: 'heart', a: 160, d: 1.6, choice: 'soul', pick: 'dark', cost: 2, icon: 'fang', name: 'Hunger', desc: 'Devouring heals twice as much', stats: { devour: 1 } },
  { id: 'blood', b: 'dark', from: 'hunger', a: 170, choice: 'soul', pick: 'dark', cost: 3, icon: 'blood', name: 'Blood Moon', desc: 'Heal 3% of the damage you deal', stats: { lifesteal: 0.03 } },
  { id: 'feast', b: 'dark', from: 'blood', a: 178, choice: 'dark', pick: 'glutton', cost: 4, icon: 'feast', name: 'Moon Feast', desc: 'GLUTTON: twice as many monsters are moon-touched (more to devour)', stats: { moonMore: 1 } },
  { id: 'eclipse', b: 'dark', from: 'feast', a: 178, choice: 'dark', pick: 'glutton', cost: 6, icon: 'eclipse', name: 'Eclipse', desc: 'GLUTTON: the fuller your corruption bar, the harder you hit (up to +25%)', stats: { eclipse: 0.25 } },
  { id: 'full', b: 'dark', from: 'blood', a: 140, choice: 'dark', pick: 'eater', cost: 4, icon: 'fullmoon', name: 'Full Moon', desc: 'MOON-EATER: Moon Surge lasts 50% longer', stats: { surgeTime: 0.5 } },
  { id: 'eaten', b: 'dark', from: 'full', a: 140, choice: 'dark', pick: 'eater', cost: 6, icon: 'burst', name: 'Moon-Eaten', desc: "MOON-EATER: Moon Surge's blast is twice as big", stats: { surgeBlast: 1 } },
  { id: 'tide', b: 'dark', from: 'eaten', a: 140, choice: 'dark', pick: 'eater', cost: 7, icon: 'wave', name: 'Black Tide', desc: 'MOON-EATER: Moon Surge recharges 35% faster', stats: { surgeCdr: 0.35 } },
];

// ---- the seven elements: a root skill, a PICK ONE fork of two paths, and a Heart (resist it, strengthen it).
// Element skills never give you an element: they make what it already does stronger, so they only matter once a weapon,
// rune or accessory of yours uses it. They read effects (burning, chilled, zapped...), never one particular rune.
const ELEMENTS = [
  ['ember', 'Fire', 'flame', ['Kindling', 'Burns hurt 50% more', { burnHurt: 0.5 }],
    ['Inferno', ['Spreading Flames', 'Burning monsters set the monsters next to them on fire', { fireSpread: 1 }], ['Wildfire', 'Burning monsters explode in flames when they die', { fireBurst: 1 }]],
    ['Searing', ['Stoke the Flames', 'Burns last 60% longer', { burnLong: 0.6 }], ['Scorch', 'Burning monsters take 20% more damage', { burnDmg: 0.2 }]]],
  ['frost', 'Ice', 'snow', ['Brittle', 'Chilled monsters take 20% more damage', { chillDmg: 0.2 }],
    ['Glacier', ['Flash Freeze', 'Hitting a chilled monster has a 15% chance to freeze it solid', { freezeChance: 0.15 }], ['Permafrost', 'Chill lasts 50% longer and slows monsters even more', { chillUp: 0.5 }]],
    ['Icicle', ['Ice Lance', 'Big weapon hits on chilled monsters fire 2 ice shards', { chillShards: 2 }], ['Shardstorm', 'Every ice shard volley fires one more shard, and shards hit 60% harder', { icicleUp: 0.6 }]]],
  ['storm', 'Lightning', 'bolt', ['Arc', 'Your lightning jumps to 1 more monster', { zapMore: 1 }],
    ['Storm Caller', ['Thunderstruck', 'Monsters killed by lightning call down a thunderbolt', { boltKill: 1 }], ['Thunderhead', 'Thunderbolts are 50% bigger and stronger', { boltUp: 0.5 }]],
    ['Conductor', ['Overcharge', 'Lightning deals 20% more damage', { stormUp: 0.2 }], ['Shocked', 'Monsters hit by lightning take 15% more damage for 3 seconds', { shockMark: 0.15 }]]],
  ['moon', 'Moon', 'crescent', ['Full Bloom', 'Moonlight bursts and moon blasts are 40% bigger', { moonBig: 0.4 }],
    ['Lunar Healer', ['Moonleech', 'Moon damage heals you a little (8% of it)', { moonHeal: 0.08 }], ['Silver Blood', 'Monsters killed by moon magic heal you 3 HP', { moonKillHeal: 3 }]],
    ['Starcaller', ['Moonmark', 'Monsters hit by moon magic take 15% more damage for 3 seconds', { moonMark: 0.15 }], ['Shooting Stars', 'Every moonlight burst also lets loose a homing star', { burstStar: 1 }]]],
  ['gale', 'Wind', 'wind', ['Gale Force', 'All your knockback is 25% stronger (weapons, runes and blasts)', { kbUp: 0.25 }],
    ['Rampart', ['Wall Slam', 'Monsters you knock hard into a wall take damage', { wallSlam: 1 }], ['Shatterwall', 'Wall slams deal twice the damage', { slamUp: 1 }]],
    ['Bowler', ['Bowling', 'Monsters you send flying hurt the monsters they hit and knock them away', { windBowl: 1 }], ['Strike!', 'Bowled-over monsters take twice the damage', { bowlUp: 1 }]]],
  ['venom', 'Poison', 'venom', ['Virulence', 'Poisoned monsters take 20% more damage', { poisonDmg: 0.2 }],
    ['Plague', ['Plague Burst', 'Poisoned monsters burst into a toxic cloud when they die', { toxicBurst: 1 }], ['Pestilence', 'Toxic clouds are 50% bigger and last 50% longer', { cloudUp: 0.5 }]],
    ['Venom', ['Lingering Venom', 'Poison lasts 50% longer and ticks faster', { poisonUp: 0.5 }], ['Festering', 'Every hit on a poisoned monster makes its poison hurt more (up to +3 a tick)', { poisonStack: 3 }]]],
  ['stone', 'Earth', 'rock', ['Cracked Armor', 'Monsters hit by earth take 20% more damage for 3 seconds', { stoneCrack: 0.2 }],
    ['Tremor', ['Aftershock', 'Quakes and earth blasts are 30% bigger', { quakeUp: 0.3 }], ['Echo Quake', 'Your quakes rumble again a moment later (a bit smaller)', { quakeEcho: 0.5 }]],
    ['Fortress', ['Stonewall', 'Your earth hits give you guard', { stoneGuard: 1 }], ['Stone Fist', '+12% damage while you have guard', { guardDmg: 0.12 }]]],
];
{
  const hub = NODES.find(n => n.id === 'elements');
  ELEMENTS.forEach(([el, nm, icon, root, A, B], i) => {
    const ray = -68 + i * 360 / 7, f = el;
    CHOICES[el] = { name: nm, at: el + 'R', paths: { a: A[0], b: B[0] } };
    NODES.push({ id: el + 'R', b: el, from: 'elements', a: ray, d: 1.9, cost: 4, icon, name: root[0], desc: root[1], stats: root[2] });
    [[A, 'a', -30], [B, 'b', 30]].forEach(([P, pk, off]) => {
      const up = P[0].toUpperCase() + ': ';
      NODES.push({ id: el + pk + '1', b: el, from: el + 'R', a: ray + off, d: 1.35, choice: el, pick: pk, cost: 6, icon, name: P[1][0], desc: up + P[1][1], stats: P[1][2] });
      NODES.push({ id: el + pk + '2', b: el, from: el + pk + '1', a: ray + off * 0.6, d: 1.35, choice: el, pick: pk, cost: 8, icon, name: P[2][0], desc: up + P[2][1], stats: P[2][2] });
    });
    NODES.push({ id: el + 'H', b: el, from: el + 'R', a: ray, d: 1.9, cost: 7, icon: 'heart_' + el, name: nm === 'Wind' ? 'Gale Heart' : nm === 'Lightning' ? 'Storm Heart' : nm === 'Poison' ? 'Venom Heart' : nm === 'Earth' ? 'Stone Heart' : nm === 'Ice' ? 'Frost Heart' : nm === 'Fire' ? 'Flame Heart' : 'Moon Heart',
      desc: `Take 20% less ${nm.toLowerCase()} damage, and ${nm.toLowerCase()} runes and effects are 15% stronger`, astats: { ['ward_' + el]: 20, ['attune_' + el]: 0.15 } });
  });
}

// ---- Moon pets (pets.js): they show up here once you have your first one. Read through treeStats: petDmg, petHaste, petCrit,
// petTalent, petSave, petWild, petTwice.
NODES.push(
  { id: 'pet1', b: 'pets', x: 10.6, y: 3.6, cost: 2, icon: 'paw', name: 'Companion', desc: 'Your pet hits 5% harder', stats: { petDmg: 0.05 } },
  { id: 'pet2', b: 'pets', from: 'pet1', a: 60, d: 1.4, cost: 3, icon: 'dash', name: 'Quick Paws', desc: 'Your pet attacks 5% faster', stats: { petHaste: 0.05 } },
  { id: 'pet3', b: 'pets', from: 'pet2', a: 90, d: 1.4, cost: 4, icon: 'eye', name: 'Sharp Eyes', desc: 'Your pet lands 5% more critical hits', stats: { petCrit: 0.05 } },
);
for (const [pick, a, list] of [
  ['fierce', 160, [['fang', 'Big Bite', 'your pet hits 6% harder', { petDmg: 0.06 }], ['skull', 'Hunter', 'your pet hits 6% harder', { petDmg: 0.06 }], ['crown', 'Alpha', 'your pet hits 6% harder, with 5% more critical hits', { petDmg: 0.06, petCrit: 0.05 }]]],
  ['loyal', 90, [['heart', 'Best Friend', "your pet's talent is 35% stronger", { petTalent: 0.35 }], ['shield', 'Bond', "your pet's talent is 35% stronger", { petTalent: 0.35 }], ['heart2', 'Devoted', 'below 30% health, your pet heals you for 20%, once a floor', { petSave: 0.2 }]]],
  ['wild', 20, [['dash', 'Zoomies', 'your pet attacks 6% faster', { petHaste: 0.06 }], ['rune', 'Wild Magic', 'some of its hits burn, chill or poison', { petWild: 0.15 }], ['claw', 'Feral', 'every fourth attack is followed by a quick second one', { petTwice: 1 }]]],
]) list.forEach(([icon, name, desc, stats], i) => NODES.push({ id: 'pet' + pick[0] + (i + 1), b: 'pets', from: i ? 'pet' + pick[0] + i : 'pet3', a: a + (i ? (90 - a) * 0.12 * i : 0), d: 1.4, choice: 'pack', pick, cost: [5, 6, 8][i], icon, name, desc: pick[0].toUpperCase() + pick.slice(1) + ': ' + desc, stats }));

export const NODE = Object.fromEntries(NODES.map(n => [n.id, n]));
export const NODE_OF = id => NODE[id];
export const owns = id => !!(G.tree && G.tree[id]);

// ---- where everything sits: follow the directions, then push apart anything too close (to other skills or to lines)
(function place() { // (worked out on plain lists of numbers: this runs every time the game starts)
  for (const n of NODES) if (n.x === undefined) { const p = NODE[n.from], a = n.a * Math.PI / 180, d = n.d || 1.25; n.x = p.x + Math.cos(a) * d; n.y = p.y + Math.sin(a) * d; }
  const N = NODES.length, X = Float64Array.from(NODES, n => n.x), Y = Float64Array.from(NODES, n => n.y), MIN = 1.0, LMIN = 0.55;
  const fixed = NODES.map(n => n.id === 'heart' || n.id === 'elements' || n.id === 'pet1'), at = Object.fromEntries(NODES.map((n, i) => [n.id, i]));
  const Q = Int32Array.from(NODES.map((n, i) => i).filter(i => NODES[i].from)), P = Q.map(i => at[NODES[i].from]), M = Q.length;
  for (let it = 0, moved = true; it < 160 && moved; it++) { // (the quick checks only skip what couldn't move anything)
    moved = false;
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const dx = X[j] - X[i], dy = Y[j] - Y[i]; if (dx > MIN || dx < -MIN || dy > MIN || dy < -MIN) continue;
      const d = Math.hypot(dx, dy) || 0.01;
      if (d >= MIN) continue;
      const push = (MIN - d) / 2, ux = dx / d, uy = dy / d; moved = true;
      if (!fixed[i]) { X[i] -= ux * push; Y[i] -= uy * push; }
      if (!fixed[j]) { X[j] += ux * push; Y[j] += uy * push; }
    }
    for (let n = 0; n < N; n++) { // keep skills off other skills' lines
      if (fixed[n]) continue;
      for (let k = 0; k < M; k++) {
        const p = P[k], q = Q[k]; if (p === n || q === n) continue;
        const nx = X[n], ny = Y[n], px = X[p], py = Y[p], qx = X[q], qy = Y[q];
        if ((nx < px - LMIN && nx < qx - LMIN) || (nx > px + LMIN && nx > qx + LMIN) || (ny < py - LMIN && ny < qy - LMIN) || (ny > py + LMIN && ny > qy + LMIN)) continue;
        const sx = qx - px, sy = qy - py, l2 = sx * sx + sy * sy || 1, t = Math.max(0, Math.min(1, ((nx - px) * sx + (ny - py) * sy) / l2));
        const cx = px + sx * t, cy = py + sy * t, dx = nx - cx, dy = ny - cy, d = Math.hypot(dx, dy) || 0.01;
        if (t > 0.05 && t < 0.95 && d < LMIN) { moved = true; X[n] += dx / d * (LMIN - d) * 0.5; Y[n] += dy / d * (LMIN - d) * 0.5; }
      }
    }
  }
  NODES.forEach((n, i) => { n.x = X[i]; n.y = Y[i]; });
})();

// ---- forks
// The path you took on a fork (null if you haven't bought anything on it yet).
export function chosen(choice) {
  for (const id of Object.keys(G.tree || {})) { const n = NODE[id]; if (n?.choice === choice) return n.pick; }
  return null;
}
export const chosenSide = () => chosen('soul');
// Sealed: you took another path on its fork (or on any fork it grows from).
export function sealed(n) {
  for (let m = n; m; m = m.from && NODE[m.from]) { if (m.choice) { const c = chosen(m.choice); if (c && c !== m.pick) return true; } }
  return false;
}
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
// Armor-side skills (element wards, attunement, guard, thorns, dash...), added up the same way armor upgrades are (see armor.js).
export function treeArmorStats() {
  const o = {};
  for (const id of Object.keys(G.tree || {})) { const n = NODE[id]; if (n?.astats) for (const [k, v] of Object.entries(n.astats)) o[k] = (o[k] || 0) + v; }
  return o;
}

// ---- old saves: skills that are gone come back as shards, and so does any path that now sits on a fork you took
// another path of (the cheaper side goes). Runs on load and when the Moonstone opens.
const OLD = { l1: 2, l2: 3, l3: 4, l4: 5, l5: 6, l6: 8, m1: 2, m2: 3, m3: 4, m4: 5, m5: 6, m6: 8, d1: 2, d2: 3, d3: 4, d4: 5, d5: 6, d6: 8, // the 3-column tree
  hv3: 6, ember1: 4, ember2: 5, ember3: 6, ember4: 7, frost1: 4, frost2: 5, frost3: 6, frost4: 7, storm1: 4, storm2: 5, storm3: 6, storm4: 7, // the first web
  moon1: 4, moon2: 5, moon3: 6, moon4: 7, gale1: 4, gale2: 5, gale3: 6, gale4: 7, venom1: 4, venom2: 5, venom3: 6, venom4: 7, stone1: 4, stone2: 5, stone3: 6, stone4: 7 };
export function migrateTree() {
  let back = 0;
  const give = id => { back += NODE[id]?.cost ?? OLD[id] ?? 0; delete G.tree[id]; };
  for (const id of Object.keys(G.tree || {})) if (!NODE[id]) give(id);
  for (const c of Object.keys(CHOICES)) { // two paths of one fork: keep the one you spent more on
    const spent = {};
    for (const id of Object.keys(G.tree)) { const n = NODE[id]; if (n.choice === c) spent[n.pick] = (spent[n.pick] || 0) + n.cost; }
    const picks = Object.keys(spent).sort((a, b) => spent[b] - spent[a]);
    for (const p of picks.slice(1)) for (const id of Object.keys(G.tree)) { const n = NODE[id]; if (n.choice === c && n.pick === p) give(id); }
  }
  for (let again = true; again;) { again = false; for (const id of Object.keys(G.tree)) { const n = NODE[id]; if (n.from && !G.tree[n.from]) { give(id); again = true; } } } // (nothing left hanging)
  if (back) G.materials['shard#0'] = (G.materials['shard#0'] || 0) + back;
  return back;
}

// ---- corruption: how big the bar is (the same for everyone, Deep Vessel makes it bigger)
export const CORR_MAX = 100;
export const corrMax = () => Math.round(CORR_MAX * (1 + (treeStats().corrCap || 0)));
