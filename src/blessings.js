// Everything that changes your stats besides gear:
//   - PACTS from moon altars: strong, last until the run ends, and each one costs corruption (see corruption.js)
//   - the Moonstone skill tree (moontree.js): permanent
//   - Moon Surge (X) while it's going
// stats: dmg (weapon damage, fraction), speed (fraction), def (armor points), cdr (rune cooldown points),
//        dodgeHeal (HP for dashing through an attack), maxHp (flat), dodge (chance), dashCd (fraction), lifesteal (fraction of damage dealt), goldMul (fraction)

import { G } from './state.js';
import { treeStats, corrMax } from './moontree.js';

export const PACTS = {
  fury:   { name: 'Moon Fury',     desc: '+30% weapon damage',               color: '#ff8a5a', stats: { dmg: 0.3 } },
  haste:  { name: 'Lunar Haste',   desc: '+18% speed, dash 35% faster',      color: '#7fe8ff', stats: { speed: 0.18, dashCd: 0.35 } },
  shell:  { name: 'Night Shell',   desc: '+15 armor',                        color: '#b4aecb', stats: { def: 15 } },
  blood:  { name: 'Blood Moon',    desc: 'heal 7% of damage you deal',       color: '#ff4d6d', stats: { lifesteal: 0.07 } },
  arcana: { name: 'Dark Arcana',   desc: 'runes recharge 30% faster',        color: '#b77bff', stats: { cdr: 30 } },
  vigor:  { name: 'Night Vigor',   desc: '+40 max HP',                       color: '#9fffb0', stats: { maxHp: 40 } },
  veil:   { name: 'Shadow Veil',   desc: '15% chance to dodge a hit',        color: '#eafffa', stats: { dodge: 0.15 } },
  well:   { name: 'Moonwell',      desc: 'dodging an attack heals 4 HP',     color: '#7dff9a', stats: { dodgeHeal: 4 } },
  greed:  { name: 'Gilded Moon',   desc: '+80% gold',                        color: '#ffd34a', stats: { goldMul: 0.8 } },
};
export const PACT_COST = 30; // corruption
export const blessingDef = k => PACTS[k];

// Moon Surge (X): what it gives while it lasts.
export const SURGE = { dmg: 0.4, speed: 0.2 };
export const BLACK_MOON = { dmg: 0.2, speed: 0.12 }; // (on top of a Moon Surge: curses.js)

// Sum of your pacts, your skill tree, Moon Surge and Eclipse.
export function blessStats() {
  const o = {};
  const add = st => { for (const [s, v] of Object.entries(st)) o[s] = (o[s] || 0) + v; };
  for (const k of G.bless || []) if (PACTS[k]) add(PACTS[k].stats);
  const t = treeStats(); add(t); { const pt = G.petStats?.('b'); if (pt) add(pt); } // (your pet's talent: pets.js)
  const p = G.player;
  if (p && p.surgeT > 0) add(SURGE);
  if (p && p.corrEv === 'black') add(BLACK_MOON);
  if (p && t.lowHpDmg && p.hp < p.maxHp / 2) o.dmg = (o.dmg || 0) + t.lowHpDmg; // Rage (Berserker)
  if (p && t.guardDmg && p.guard >= 1) o.dmg = (o.dmg || 0) + t.guardDmg;       // Stone Fist
  if (p && t.radiance && (p.corr || 0) < corrMax() / 2) o.dmg = (o.dmg || 0) + t.radiance; // Light: stay clean, hit harder
  if (p && t.eclipse) o.dmg = (o.dmg || 0) + t.eclipse * Math.min(1, (p.corr || 0) / corrMax());
  return o;
}
export function addBlessing(k) {
  (G.bless = G.bless || []).push(k);
  const b = blessingDef(k);
  if (b.stats.maxHp > 0 && G.player) G.player.hp += b.stats.maxHp; // Night Vigor also heals what it adds
}
