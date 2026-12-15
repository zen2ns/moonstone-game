// All weapons: how they attack, how hard they hit, how they feel.
//
// You carry ONE weapon. Everything is on LEFT CLICK:
//   tap  -> the weapon's `primary` (combo / quick shot / shield bash)
//   hold -> the weapon's `alt` (charge up and release, or block for the shield)
// Right click is saved for magic (coming later).
//
// Swing fields:
//   wind / active / recover  seconds of anticipation, the swing itself, and follow-through
//   arc     half-width of the swing in radians          range  hit reach in pixels
//   dmg / kb  damage and knockback                        lunge  how far the swing steps you forward
//   hitstop   freeze on hit (weight)    shake / kick  camera shake and directional camera nudge
//   fx / fxW  slash crescent radius (match blade length) and thickness (0 = no crescent)
//   shape 'smash' = hits a circle (radius aoe) `reach` px in front instead of an arc; hitAt 'end' = lands at end of swing
//   stun      extra seconds enemies are stunned         spin  hits all around you
// Charge (`alt.type: 'charge'`): `max` seconds to full; on release `make(k)` (k = 0.25..1) builds the attack,
//   `release` says what it is: 'swing', 'shot' (arrow) or 'lunge' (dash attack).

import { G } from './state.js';

const PI = Math.PI;

// How long you hold left click before it counts as "hold" instead of "tap".
export const HOLD_TIME = 0.18;

export const WEAPONS = {
  sword: {
    name: 'Light Sword', hands: 1, sprite: 'sword',
    info: { primary: 'Quick 3-hit slash combo', alt: 'Charge a spin slash' },
    primary: {
      type: 'combo', swings: [
        { wind: 0.05, active: 0.07, recover: 0.12, arc: 1.3, range: 38, dmg: 10, kb: 160, lunge: 30, hitstop: 0.045, shake: 0.6, kick: 1, fx: 29, fxW: 11, dir: 1 },
        { wind: 0.05, active: 0.07, recover: 0.12, arc: 1.3, range: 38, dmg: 10, kb: 160, lunge: 30, hitstop: 0.045, shake: 0.6, kick: 1, fx: 29, fxW: 11, dir: -1 },
        { wind: 0.1, active: 0.08, recover: 0.2, arc: 1.8, range: 42, dmg: 20, kb: 270, lunge: 55, hitstop: 0.08, shake: 1.5, kick: 2, fx: 31, fxW: 15, dir: 1, big: true },
      ],
    },
    alt: {
      type: 'charge', max: 0.6, release: 'swing',
      make: k => ({ wind: 0.02, active: 0.18, recover: 0.16, arc: PI, range: 40, dmg: Math.round(10 + 12 * k), kb: 190 + 90 * k, lunge: 0, hitstop: 0.05 + 0.03 * k, shake: 0.8 + 0.8 * k, kick: 0, fx: 30, fxW: 12, dir: 1, big: true, spin: true }),
    },
  },

  // A pair of daggers, one in each hand: stabs alternate hands.
  dagger: {
    name: 'Twin Daggers', hands: 2, dual: true, sprite: 'dagger',
    info: { primary: 'Lightning-fast stabs, alternating hands', alt: 'Charge a stab that dashes through enemies' },
    primary: {
      type: 'combo', swings: [
        { wind: 0.02, active: 0.05, recover: 0.06, arc: 0.9, range: 29, dmg: 5, kb: 70, lunge: 20, hitstop: 0.03, shake: 0.3, kick: 0.7, fx: 20, fxW: 7, dir: 1, hand: 'main' },
        { wind: 0.02, active: 0.05, recover: 0.06, arc: 0.9, range: 29, dmg: 5, kb: 70, lunge: 20, hitstop: 0.03, shake: 0.3, kick: 0.7, fx: 20, fxW: 7, dir: -1, hand: 'off' },
        { wind: 0.02, active: 0.05, recover: 0.06, arc: 0.9, range: 29, dmg: 5, kb: 70, lunge: 20, hitstop: 0.03, shake: 0.3, kick: 0.7, fx: 20, fxW: 7, dir: 1, hand: 'main' },
        { wind: 0.04, active: 0.06, recover: 0.14, arc: 1.1, range: 31, dmg: 9, kb: 170, lunge: 34, hitstop: 0.05, shake: 0.6, kick: 1, fx: 22, fxW: 9, dir: -1, hand: 'off', big: true },
      ],
    },
    alt: {
      type: 'charge', max: 0.5, release: 'lunge',
      make: k => ({ dur: 0.12 + 0.06 * k, speed: 330 + 90 * k, dmg: Math.round(8 + 12 * k), kb: 150 + 80 * k, iframes: true }),
    },
  },

  // Tap = shove forward with the shield. Hold = raise it to block (raise it right as a hit lands to PARRY).
  shield: {
    name: 'Shield', hands: 1, sprite: 'shield',
    info: { primary: 'Shield bash: shove forward, knocking enemies back', alt: 'Block. Raise it just as a hit lands to PARRY' },
    primary: { type: 'bash', dur: 0.13, speed: 260, dmg: 6, kb: 330, stun: 0.35 },
    alt: { type: 'block' },
  },

  greatsword: {
    name: 'Greatsword', hands: 2, sprite: 'greatsword',
    info: { primary: 'Heavy, wide sweeping slashes', alt: 'Charge a spinning slash' },
    primary: {
      type: 'combo', swings: [
        { wind: 0.17, active: 0.11, recover: 0.24, arc: 1.7, range: 54, dmg: 18, kb: 270, lunge: 80, hitstop: 0.08, shake: 1.5, kick: 2, fx: 44, fxW: 16, dir: 1, big: true },
        { wind: 0.17, active: 0.11, recover: 0.3, arc: 1.7, range: 54, dmg: 22, kb: 310, lunge: 80, hitstop: 0.09, shake: 2, kick: 2.5, fx: 44, fxW: 16, dir: -1, big: true },
      ],
    },
    alt: {
      type: 'charge', max: 0.9, release: 'swing',
      make: k => ({ wind: 0.02, active: 0.24, recover: 0.25, arc: PI, range: 56, dmg: Math.round(14 + 26 * k), kb: 230 + 140 * k, lunge: 0, hitstop: 0.06 + 0.05 * k, shake: 1.5 + 1.5 * k, kick: 0, fx: 44, fxW: 16, dir: 1, big: true, spin: true }),
    },
  },

  hammer: {
    name: 'Big Hammer', hands: 2, sprite: 'hammer',
    info: { primary: 'Overhead smash: big area hit that stuns', alt: 'Charge a ground slam' },
    primary: {
      type: 'combo', swings: [
        { pose: 'smash', shape: 'smash', hitAt: 'end', reach: 30, aoe: 30, wind: 0.24, active: 0.08, recover: 0.3, arc: 1.25, range: 0, dmg: 26, kb: 250, lunge: 25, hitstop: 0.1, shake: 2.5, kick: 2, stun: 0.6, fx: 32, fxW: 10, dir: 1, big: true },
      ],
    },
    alt: {
      type: 'charge', max: 1.0, release: 'swing',
      make: k => ({ pose: 'smash', shape: 'smash', hitAt: 'end', reach: 6, aoe: Math.round(40 + 32 * k), wind: 0.05, active: 0.07, recover: 0.35, arc: 1.25, range: 0, dmg: Math.round(14 + 28 * k), kb: 250 + 140 * k, lunge: 0, hitstop: 0.07 + 0.06 * k, shake: 2 + 2 * k, kick: 0, stun: 0.5 + 0.9 * k, fx: 0, fxW: 0, dir: 1, big: true }),
    },
  },

  bow: {
    name: 'Bow', hands: 2, sprite: 'bow',
    info: { primary: 'Quick arrow', alt: 'Draw a power shot (pierces when full)' },
    primary: { type: 'shoot', load: 0.22, recover: 0.1, dmg: 9, speed: 340, kb: 70 },
    alt: {
      type: 'charge', max: 0.9, release: 'shot',
      make: k => ({ dmg: Math.round(10 + 28 * k), speed: 320 + 260 * k, pierce: k >= 1 ? 4 : 1, kb: 110 + 160 * k, power: k >= 1 }),
    },
  },

  // Used when both hands are empty.
  // Used when you have no weapon.
  fist: {
    name: 'Fists', hands: 1, sprite: null,
    info: { primary: 'Punch', alt: null },
    primary: { type: 'combo', swings: [
      { wind: 0.04, active: 0.06, recover: 0.12, arc: 0.9, range: 22, dmg: 4, kb: 100, lunge: 20, hitstop: 0.04, shake: 0.4, kick: 0.8, fx: 0, fxW: 0, dir: 1 },
    ] },
    alt: null,
  },
};
for (const [k, w] of Object.entries(WEAPONS)) w.key = k;

// ---- Items you own and what's equipped.
let nextId = 1;
export function addItem(type) { const it = { id: nextId++, type }; G.items.push(it); return it; }

export function initInventory() {
  G.items = [];
  const sword = addItem('sword');
  for (const t of ['shield', 'dagger', 'greatsword', 'hammer', 'bow']) addItem(t);
  for (const t of ['leather_cap', 'leather_vest', 'leather_boots', 'chain_coif', 'chain_hauberk', 'chain_greaves', 'iron_helm', 'plate_cuirass', 'iron_sabatons']) addItem(t);
  G.equip = { main: sword.id, helmet: null, chest: null, boots: null, acc1: null, acc2: null };
}

export const itemById = id => G.items.find(i => i.id === id) || null;
export function equipped(slot = 'main') { const it = itemById(G.equip[slot]); return it ? WEAPONS[it.type] || null : null; }
export const weapon = () => equipped('main') || WEAPONS.fist;
export function equip(id) { if (WEAPONS[itemById(id)?.type]) G.equip.main = id; }
export function unequip(slot) { G.equip[slot] = null; }

export const ABILITY_NAMES = { block: 'Block', charge: 'Charge', combo: 'Attack', shoot: 'Shoot', bash: 'Bash' };
