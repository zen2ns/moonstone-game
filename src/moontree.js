// The Moonstone (in the Workshop): a skill tree you buy with Moonstone Shards. What you unlock lasts forever.
// Three branches, each a chain of 6 (you unlock them in order):
//   LIGHT  - resist the stone: less corruption, a bigger bar, cleaner springs, safety
//   MOON   - plain strength: health, speed, damage, dash, runes, regen
//   DARK   - feed the stone: stronger devouring, Moon Surge and altars, power from corruption itself
// stats use the same names as run blessings (blessings.js) plus a few of the stone's own:
//   corrRes (less corruption gained), corrCap (bigger bar), cleanse (more from moon springs), lastLight,
//   devour (more healing), surgeTime, pactPick (one more pact at moon altars), eclipse (damage from a full bar), surgeBlast.

import { G } from './state.js';

export const BRANCHES = [
  { id: 'light', name: 'LIGHT', color: '#c4f5ff', nodes: [
    { id: 'l1', name: 'Steady Mind', desc: 'You gain 20% less corruption', cost: 2, stats: { corrRes: 0.2 } },
    { id: 'l2', name: 'Stone Skin', desc: '+6 armor', cost: 3, stats: { def: 6 } },
    { id: 'l3', name: 'Clear Spring', desc: 'Moon springs cleanse twice as much', cost: 4, stats: { cleanse: 1 } },
    { id: 'l4', name: 'Lucky Star', desc: '6% chance to dodge a hit', cost: 5, stats: { dodge: 0.06 } },
    { id: 'l5', name: 'Deep Vessel', desc: 'Your corruption bar holds 30% more', cost: 6, stats: { corrCap: 0.3 } },
    { id: 'l6', name: 'Last Light', desc: 'Once a run, a killing blow leaves you at 1 HP', cost: 8, stats: { lastLight: 1 } },
  ] },
  { id: 'moon', name: 'MOON', color: '#e8f8ff', nodes: [
    { id: 'm1', name: 'Vigor', desc: '+15 max HP', cost: 2, stats: { maxHp: 15 } },
    { id: 'm2', name: 'Swift Tide', desc: '+8% move speed', cost: 3, stats: { speed: 0.08 } },
    { id: 'm3', name: 'Moon Fury', desc: '+10% weapon damage', cost: 4, stats: { dmg: 0.1 } },
    { id: 'm4', name: 'Fleet Foot', desc: 'Dash recharges 20% faster', cost: 5, stats: { dashCd: 0.2 } },
    { id: 'm5', name: 'Rune Haste', desc: 'Runes recharge 12% faster', cost: 6, stats: { cdr: 12 } },
    { id: 'm6', name: 'Moonwell', desc: 'Regenerate 0.5 HP a second', cost: 8, stats: { regen: 0.5 } },
  ] },
  { id: 'dark', name: 'DARK', color: '#c48cff', nodes: [
    { id: 'd1', name: 'Hunger', desc: 'Devouring heals twice as much', cost: 2, stats: { devour: 1 } },
    { id: 'd2', name: 'Blood Moon', desc: 'Heal 3% of the damage you deal', cost: 3, stats: { lifesteal: 0.03 } },
    { id: 'd3', name: 'Full Moon', desc: 'Moon Surge lasts 50% longer', cost: 4, stats: { surgeTime: 0.5 } },
    { id: 'd4', name: 'Dark Pact', desc: 'Moon altars offer a 4th pact', cost: 5, stats: { pactPick: 1 } },
    { id: 'd5', name: 'Eclipse', desc: 'The fuller your corruption bar, the harder you hit (up to +25%)', cost: 6, stats: { eclipse: 0.25 } },
    { id: 'd6', name: 'Moon-Eaten', desc: "Moon Surge's blast is twice as big and stuns", cost: 8, stats: { surgeBlast: 1 } },
  ] },
];
const NODE = Object.fromEntries(BRANCHES.flatMap(b => b.nodes.map((n, i) => [n.id, { ...n, branch: b, i }])));

export const NODE_OF = id => NODE[id];
export const owns = id => !!(G.tree && G.tree[id]);
// Everything you've unlocked, added up.
export function treeStats() {
  const o = {};
  for (const id of Object.keys(G.tree || {})) { const n = NODE[id]; if (n) for (const [k, v] of Object.entries(n.stats)) o[k] = (o[k] || 0) + v; }
  return o;
}

// ---- corruption: how big the bar is (the same for everyone, Deep Vessel makes it bigger)
export const CORR_MAX = 100;
export const corrMax = () => Math.round(CORR_MAX * (1 + (treeStats().corrCap || 0)));

