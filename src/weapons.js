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
//   `release` says what it is: 'swing', 'shot' (arrow), 'lunge' (dash attack) or 'throw' (glaive).
// Extra swing fields: pose 'thrust' (jab straight out), shock (ring at the fist), wave { dmg, speed, range } (flying crescent).
// `alt.type: 'whirl'` (flail): spin the weapon around you while held.

import { G } from './state.js';
import { RUNES } from './skills.js';

const PI = Math.PI;

// How long you hold left click before it counts as "hold" instead of "tap".
export const HOLD_TIME = 0.18;

export const WEAPONS = {
  sword: {
    name: 'Light Sword', hands: 1, sprite: 'sword',
    info: { primary: '3-hit combo: slash, backslash, big slash', alt: 'Charge a spin slash' },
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
    info: { primary: '3-hit combo: stab, stab, double slash', alt: 'Charge a stab that dashes through enemies' },
    primary: {
      type: 'combo', swings: [
        { wind: 0.02, active: 0.05, recover: 0.07, arc: 0.9, range: 29, dmg: 6, kb: 70, lunge: 20, hitstop: 0.03, shake: 0.3, kick: 0.7, fx: 20, fxW: 7, dir: 1, hand: 'main' },
        { wind: 0.02, active: 0.05, recover: 0.07, arc: 0.9, range: 29, dmg: 6, kb: 70, lunge: 20, hitstop: 0.03, shake: 0.3, kick: 0.7, fx: 20, fxW: 7, dir: -1, hand: 'off' },
        { wind: 0.06, active: 0.07, recover: 0.16, arc: 1.4, range: 33, dmg: 14, kb: 200, lunge: 40, hitstop: 0.06, shake: 0.9, kick: 1.3, fx: 24, fxW: 11, dir: 1, hand: 'both', big: true },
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
    info: { primary: '3-hit combo: shove, shove, big slam', alt: 'Block. Raise it just as a hit lands to PARRY' },
    primary: { type: 'bash', steps: [
      { dur: 0.11, speed: 240, dmg: 5, kb: 260, stun: 0.25 },
      { dur: 0.11, speed: 240, dmg: 5, kb: 260, stun: 0.25 },
      { dur: 0.17, speed: 300, dmg: 11, kb: 430, stun: 0.6, big: true },
    ] },
    alt: { type: 'block' },
  },

  greatsword: {
    name: 'Greatsword', hands: 2, sprite: 'greatsword',
    info: { primary: '3-hit combo: sweep, backsweep, huge cleave', alt: 'Charge a spinning slash' },
    primary: {
      type: 'combo', swings: [
        { wind: 0.16, active: 0.11, recover: 0.22, arc: 1.6, range: 54, dmg: 16, kb: 240, lunge: 70, hitstop: 0.07, shake: 1.2, kick: 1.8, fx: 44, fxW: 15, dir: 1, big: true },
        { wind: 0.15, active: 0.11, recover: 0.22, arc: 1.6, range: 54, dmg: 16, kb: 240, lunge: 70, hitstop: 0.07, shake: 1.2, kick: 1.8, fx: 44, fxW: 15, dir: -1, big: true },
        { wind: 0.24, active: 0.12, recover: 0.34, arc: 2.0, range: 62, dmg: 30, kb: 380, lunge: 105, hitstop: 0.11, shake: 2.6, kick: 3, fx: 50, fxW: 19, dir: 1, big: true },
      ],
    },
    alt: {
      type: 'charge', max: 0.9, release: 'swing',
      make: k => ({ wind: 0.02, active: 0.24, recover: 0.25, arc: PI, range: 56, dmg: Math.round(14 + 26 * k), kb: 230 + 140 * k, lunge: 0, hitstop: 0.06 + 0.05 * k, shake: 1.5 + 1.5 * k, kick: 0, fx: 44, fxW: 16, dir: 1, big: true, spin: true }),
    },
  },

  hammer: {
    name: 'Big Hammer', hands: 2, sprite: 'hammer',
    info: { primary: '3-hit combo: swing, backswing, overhead smash that stuns', alt: 'Charge a ground slam' },
    primary: {
      type: 'combo', swings: [
        { wind: 0.16, active: 0.1, recover: 0.2, arc: 1.4, range: 46, dmg: 13, kb: 260, lunge: 30, hitstop: 0.07, shake: 1.2, kick: 1.5, fx: 34, fxW: 13, dir: 1, big: true },
        { wind: 0.15, active: 0.1, recover: 0.2, arc: 1.4, range: 46, dmg: 13, kb: 260, lunge: 30, hitstop: 0.07, shake: 1.2, kick: 1.5, fx: 34, fxW: 13, dir: -1, big: true },
        { pose: 'smash', shape: 'smash', hitAt: 'end', reach: 30, aoe: 34, wind: 0.26, active: 0.08, recover: 0.34, arc: 1.25, range: 0, dmg: 30, kb: 280, lunge: 30, hitstop: 0.12, shake: 2.8, kick: 2.2, stun: 0.7, fx: 32, fxW: 10, dir: 1, big: true },
      ],
    },
    alt: {
      type: 'charge', max: 1.0, release: 'swing',
      make: k => ({ pose: 'smash', shape: 'smash', hitAt: 'end', reach: 6, aoe: Math.round(40 + 32 * k), wind: 0.05, active: 0.07, recover: 0.35, arc: 1.25, range: 0, dmg: Math.round(14 + 28 * k), kb: 250 + 140 * k, lunge: 0, hitstop: 0.07 + 0.06 * k, shake: 2 + 2 * k, kick: 0, stun: 0.5 + 0.9 * k, fx: 0, fxW: 0, dir: 1, big: true }),
    },
  },

  bow: {
    name: 'Bow', hands: 2, sprite: 'bow',
    info: { primary: '3-shot combo: arrow, arrow, spread of three', alt: 'Draw a power shot (pierces when full)' },
    primary: { type: 'shoot', shots: [
      { load: 0.2, recover: 0.08, dmg: 8, speed: 340, kb: 70 },
      { load: 0.16, recover: 0.08, dmg: 8, speed: 360, kb: 70 },
      { load: 0.28, recover: 0.16, dmg: 7, speed: 380, kb: 120, multi: 3, spread: 0.2 },
    ] },
    alt: {
      type: 'charge', max: 0.9, release: 'shot',
      make: k => ({ dmg: Math.round(10 + 28 * k), speed: 320 + 260 * k, pierce: k >= 1 ? 4 : 1, kb: 110 + 160 * k, power: k >= 1 }),
    },
  },

  // Long reach, narrow thrusts. Pose 'thrust' = the weapon jabs straight out instead of swinging.
  spear: {
    name: 'Spear', hands: 2, sprite: 'spear',
    info: { primary: '3-hit combo: thrust, thrust, wide sweep', alt: 'Charge a long piercing thrust that drives you forward' },
    primary: {
      type: 'combo', swings: [
        { pose: 'thrust', wind: 0.07, active: 0.08, recover: 0.13, arc: 0.32, range: 64, dmg: 11, kb: 170, lunge: 35, hitstop: 0.05, shake: 0.7, kick: 1.4, fx: 0, fxW: 0, dir: 1 },
        { pose: 'thrust', wind: 0.07, active: 0.08, recover: 0.13, arc: 0.32, range: 64, dmg: 11, kb: 170, lunge: 35, hitstop: 0.05, shake: 0.7, kick: 1.4, fx: 0, fxW: 0, dir: -1 },
        { wind: 0.14, active: 0.1, recover: 0.24, arc: 1.7, range: 56, dmg: 20, kb: 280, lunge: 50, hitstop: 0.08, shake: 1.6, kick: 2, fx: 46, fxW: 12, dir: 1, big: true },
      ],
    },
    alt: {
      type: 'charge', max: 0.7, release: 'swing',
      make: k => ({ pose: 'thrust', wind: 0.03, active: 0.12, recover: 0.24, arc: 0.3, range: Math.round(70 + 34 * k), dmg: Math.round(14 + 22 * k), kb: 260 + 140 * k, lunge: 120 + 160 * k, hitstop: 0.07 + 0.04 * k, shake: 1.5 + 1.5 * k, kick: 2.5, fx: 0, fxW: 0, dir: 1, big: true }),
    },
  },

  // Armored fists, one per hand: fast punches.
  gauntlets: {
    name: 'Gauntlets', hands: 2, dual: true, sprite: 'gauntlet',
    info: { primary: '3-hit combo: jab, jab, uppercut', alt: 'Charge a power punch that fires a shockwave' },
    primary: {
      type: 'combo', swings: [
        { pose: 'thrust', wind: 0.03, active: 0.06, recover: 0.08, arc: 0.7, range: 32, dmg: 7, kb: 110, lunge: 28, hitstop: 0.04, shake: 0.5, kick: 1, fx: 0, fxW: 0, dir: 1, hand: 'main' },
        { pose: 'thrust', wind: 0.03, active: 0.06, recover: 0.08, arc: 0.7, range: 32, dmg: 7, kb: 110, lunge: 28, hitstop: 0.04, shake: 0.5, kick: 1, fx: 0, fxW: 0, dir: -1, hand: 'off' },
        { pose: 'thrust', wind: 0.08, active: 0.08, recover: 0.2, arc: 0.9, range: 32, dmg: 16, kb: 300, lunge: 45, hitstop: 0.09, shake: 1.8, kick: 2.5, stun: 0.5, fx: 0, fxW: 0, dir: 1, hand: 'both', big: true, shock: 24 },
      ],
    },
    alt: {
      type: 'charge', max: 0.7, release: 'swing',
      make: k => ({ pose: 'thrust', wind: 0.02, active: 0.1, recover: 0.26, arc: 0.8, range: 34, dmg: Math.round(14 + 20 * k), kb: 300 + 200 * k, lunge: 60, hitstop: 0.08 + 0.05 * k, shake: 2 + 2 * k, kick: 3, stun: 0.3 + 0.5 * k, fx: 0, fxW: 0, dir: 1, hand: 'both', big: true, shock: 30,
        wave: { dmg: Math.round(8 + 14 * k), speed: 320, range: 70 + 60 * k, kb: 260 } }),
    },
  },

  // A bladed disc you throw. It flies out and comes back to your hand; it hits on the way out AND back.
  glaive: {
    name: 'Glaive', hands: 1, sprite: 'glaive',
    info: { primary: '3-throw combo: throw, throw, a big throw that hovers and grinds', alt: 'Charge a throw that ricochets between enemies' },
    primary: { type: 'throw', throws: [
      { dmg: 8, range: 105, speed: 360, kb: 110 },
      { dmg: 8, range: 105, speed: 360, kb: 110 },
      { dmg: 9, range: 120, speed: 380, kb: 150, hover: 0.55, big: true },
    ] },
    alt: { type: 'charge', max: 0.7, release: 'throw', make: k => ({ dmg: Math.round(9 + 9 * k), range: 140, speed: 420, kb: 160, bounces: Math.round(2 + 3 * k), big: true }) },
  },

  // Wide reaping arcs; the third swing spins and pulls enemies in.
  scythe: {
    name: 'Scythe', hands: 2, sprite: 'scythe',
    info: { primary: '3-hit combo: reap, reap, a spinning reap that pulls enemies in', alt: 'Charge a reap that sends a crescent wave flying' },
    primary: {
      type: 'combo', swings: [
        { wind: 0.11, active: 0.1, recover: 0.17, arc: 1.75, range: 52, dmg: 13, kb: 180, lunge: 45, hitstop: 0.06, shake: 1, kick: 1.5, fx: 42, fxW: 14, dir: 1 },
        { wind: 0.11, active: 0.1, recover: 0.17, arc: 1.75, range: 52, dmg: 13, kb: 180, lunge: 45, hitstop: 0.06, shake: 1, kick: 1.5, fx: 42, fxW: 14, dir: -1 },
        { wind: 0.14, active: 0.2, recover: 0.26, arc: PI, range: 56, dmg: 22, kb: -200, lunge: 20, hitstop: 0.09, shake: 2, kick: 0, fx: 44, fxW: 16, dir: 1, big: true, spin: true },
      ],
    },
    alt: {
      type: 'charge', max: 0.8, release: 'swing',
      make: k => ({ wind: 0.03, active: 0.12, recover: 0.24, arc: 1.8, range: 54, dmg: Math.round(12 + 12 * k), kb: 220, lunge: 30, hitstop: 0.07, shake: 1.5 + k, kick: 2, fx: 44, fxW: 16, dir: 1, big: true,
        wave: { dmg: Math.round(10 + 20 * k), speed: 330, range: 150 + 90 * k, kb: 200, big: k >= 1 } }),
    },
  },

  // Spiked ball on a chain: heavy swings. Hold to whirl it around you while you walk.
  flail: {
    name: 'Flail', hands: 1, sprite: 'flail',
    info: { primary: '3-hit combo: swing, swing, overhead slam that stuns', alt: 'Hold to whirl the ball around you (you can walk)' },
    primary: {
      type: 'combo', swings: [
        { wind: 0.12, active: 0.1, recover: 0.18, arc: 1.6, range: 48, dmg: 14, kb: 240, lunge: 30, hitstop: 0.07, shake: 1.2, kick: 1.6, fx: 36, fxW: 12, dir: 1, big: true },
        { wind: 0.12, active: 0.1, recover: 0.18, arc: 1.6, range: 48, dmg: 14, kb: 240, lunge: 30, hitstop: 0.07, shake: 1.2, kick: 1.6, fx: 36, fxW: 12, dir: -1, big: true },
        { pose: 'smash', shape: 'smash', hitAt: 'end', reach: 32, aoe: 28, wind: 0.2, active: 0.08, recover: 0.28, arc: 1.25, range: 0, dmg: 26, kb: 260, lunge: 30, hitstop: 0.11, shake: 2.4, kick: 2, stun: 0.6, fx: 32, fxW: 10, dir: 1, big: true },
      ],
    },
    alt: { type: 'whirl', radius: 30, dmg: 7, every: 0.3, kb: 220, moveMult: 0.55 },
  },

  // Used when you have no weapon.
  fist: {
    name: 'Fists', hands: 1, sprite: null,
    info: { primary: '3-hit combo: jab, jab, haymaker', alt: null },
    primary: { type: 'combo', swings: [
      { wind: 0.04, active: 0.06, recover: 0.1, arc: 0.9, range: 22, dmg: 4, kb: 100, lunge: 20, hitstop: 0.04, shake: 0.4, kick: 0.8, fx: 0, fxW: 0, dir: 1 },
      { wind: 0.04, active: 0.06, recover: 0.1, arc: 0.9, range: 22, dmg: 4, kb: 100, lunge: 20, hitstop: 0.04, shake: 0.4, kick: 0.8, fx: 0, fxW: 0, dir: -1 },
      { wind: 0.08, active: 0.07, recover: 0.18, arc: 1.1, range: 25, dmg: 9, kb: 220, lunge: 35, hitstop: 0.07, shake: 1, kick: 1.5, fx: 0, fxW: 0, dir: 1, big: true },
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
  for (const t of ['shield', 'dagger', 'greatsword', 'hammer', 'bow', 'spear', 'gauntlets', 'glaive', 'scythe', 'flail']) addItem(t);
  for (const t of ['leather_cap', 'leather_vest', 'leather_boots', 'chain_coif', 'chain_hauberk', 'chain_greaves', 'iron_helm', 'plate_cuirass', 'iron_sabatons', 'mystic_hood', 'mystic_robe', 'mystic_slippers', 'moon_helm', 'moon_plate', 'moon_greaves']) addItem(t);
  // Rune stones (skills). For now you start with all of them; later they're found and forged.
  const runes = Object.keys(RUNES).map(k => addItem('rune_' + k));
  G.equip = { main: sword.id, helmet: null, chest: null, boots: null, acc1: null, acc2: null,
    rune1: runes.find(r => r.type === 'rune_firebolt').id, rune2: runes.find(r => r.type === 'rune_moonblink').id };
}

export const itemById = id => G.items.find(i => i.id === id) || null;
export function equipped(slot = 'main') { const it = itemById(G.equip[slot]); return it ? WEAPONS[it.type] || null : null; }
export const weapon = () => equipped('main') || WEAPONS.fist;
export function equip(id) { if (WEAPONS[itemById(id)?.type]) G.equip.main = id; }
export function unequip(slot) { G.equip[slot] = null; }

export const ABILITY_NAMES = { block: 'Block', charge: 'Charge', combo: 'Attack', shoot: 'Shoot', bash: 'Bash' };
