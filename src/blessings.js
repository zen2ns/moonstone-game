// Run blessings: buffs that last until the run ends (death or returning to the Workshop).
// Moon altars offer 1 of 3 BLESSINGS; blood altars give a random DARK blessing for some of your max HP.
// stats: dmg (weapon damage, fraction), speed (fraction), def (armor points), cdr (rune cooldown points),
//        regen (HP/s), maxHp (flat), dodge (chance), dashCd (fraction), lifesteal (fraction of damage dealt), goldMul (fraction)

import { G } from './state.js';

export const BLESSINGS = {
  fury:  { name: 'Moon Fury',   desc: '+15% weapon damage',          color: '#ff8a5a', stats: { dmg: 0.15 } },
  swift: { name: 'Swift Tide',  desc: '+12% move speed',             color: '#7fe8ff', stats: { speed: 0.12 } },
  stone: { name: 'Stone Skin',  desc: '+8 armor',                    color: '#b4aecb', stats: { def: 8 } },
  leech: { name: 'Blood Moon',  desc: 'heal 4% of damage you deal',  color: '#ff4d6d', stats: { lifesteal: 0.04 } },
  runes: { name: 'Rune Haste',  desc: 'runes recharge 15% faster',   color: '#b77bff', stats: { cdr: 15 } },
  well:  { name: 'Moonwell',    desc: 'regenerate 0.6 HP a second',  color: '#7dff9a', stats: { regen: 0.6 } },
  vigor: { name: 'Vigor',       desc: '+20 max HP',                  color: '#9fffb0', stats: { maxHp: 20 } },
  luck:  { name: 'Lucky Star',  desc: '8% chance to dodge a hit',    color: '#ffe066', stats: { dodge: 0.08 } },
  fleet: { name: 'Fleet Foot',  desc: 'dash recharges 25% faster',   color: '#eafffa', stats: { dashCd: 0.25 } },
  greed: { name: 'Greed',       desc: '+50% gold',                   color: '#ffd34a', stats: { goldMul: 0.5 } },
};
export const DARK_BLESSINGS = {
  wrath:   { name: 'Wrath',       desc: '+35% weapon damage',               color: '#ff3a2a', stats: { dmg: 0.35 } },
  vampire: { name: 'Vampire',     desc: 'heal 9% of damage you deal',       color: '#d0204a', stats: { lifesteal: 0.09 } },
  frenzy:  { name: 'Blood Haste', desc: '+25% speed, dash 40% faster',      color: '#ff6a8a', stats: { speed: 0.25, dashCd: 0.4 } },
  arcana:  { name: 'Dark Arcana', desc: 'runes recharge 35% faster',        color: '#a03af0', stats: { cdr: 35 } },
  iron:    { name: 'Iron Blood',  desc: '+18 armor',                        color: '#c4bfd6', stats: { def: 18 } },
};
export const SACRIFICE_HP = 15;
export const blessingDef = k => BLESSINGS[k] || DARK_BLESSINGS[k];

// Sum of every blessing this run (plus the max HP the blood altars took).
export function blessStats() {
  const o = {};
  if (!G.run) return o;
  for (const k of G.run.bless || []) for (const [s, v] of Object.entries(blessingDef(k).stats)) o[s] = (o[s] || 0) + v;
  if (G.run.sacrificed) o.maxHp = (o.maxHp || 0) - G.run.sacrificed;
  return o;
}
export function addBlessing(k) {
  if (!G.run) return;
  (G.run.bless = G.run.bless || []).push(k);
  const b = blessingDef(k);
  if (b.stats.maxHp > 0 && G.player) G.player.hp += b.stats.maxHp; // Vigor also heals what it adds
}
