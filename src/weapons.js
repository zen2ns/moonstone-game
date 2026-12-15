// All weapons: how they attack, how hard they hit, how they feel.
//
// Left click  = your MAIN-hand weapon's `primary`.
// Right click = your OFF-hand item's `alt` (e.g. shield block, dagger lunge).
//               If the off hand is empty, or you hold a two-handed weapon, it's the main weapon's own `alt`.
//
// Swing fields:
//   wind / active / recover  seconds of anticipation, the swing itself, and follow-through
//   arc     half-width of the swing in radians          range  hit reach in pixels
//   dmg / kb  damage and knockback                        lunge  how far the swing steps you forward
//   hitstop   freeze on hit (weight)    shake / kick  camera shake and directional camera nudge
//   fx / fxW  slash crescent radius (match blade length) and thickness (0 = no crescent)
//   shape 'smash' = hits a circle (radius aoe) `reach` px in front instead of an arc; hitAt 'end' = lands at end of swing
//   stun      extra seconds enemies are stunned         spin  hits all around you

import { G } from './state.js';

const PI = Math.PI;

export const WEAPONS = {
  sword: {
    name: 'Light Sword', hands: 1, sprite: 'sword', idle: 'up',
    info: { left: 'Quick 3-hit slash combo', right: 'Spin slash (off hand empty)' },
    primary: {
      type: 'combo', swings: [
        { wind: 0.05, active: 0.06, recover: 0.12, arc: 1.3, range: 26, dmg: 10, kb: 150, lunge: 30, hitstop: 0.045, shake: 0.6, kick: 1, fx: 19, fxW: 8, dir: 1 },
        { wind: 0.05, active: 0.06, recover: 0.12, arc: 1.3, range: 26, dmg: 10, kb: 150, lunge: 30, hitstop: 0.045, shake: 0.6, kick: 1, fx: 19, fxW: 8, dir: -1 },
        { wind: 0.1, active: 0.07, recover: 0.2, arc: 1.8, range: 30, dmg: 20, kb: 260, lunge: 55, hitstop: 0.08, shake: 1.5, kick: 2, fx: 20, fxW: 11, dir: 1, big: true },
      ],
    },
    alt: {
      type: 'spin', cd: 1.2,
      swing: { wind: 0.06, active: 0.17, recover: 0.16, arc: PI, range: 28, dmg: 14, kb: 200, lunge: 0, hitstop: 0.06, shake: 1, kick: 0, fx: 20, fxW: 9, dir: 1, big: true, spin: true },
    },
  },

  dagger: {
    name: 'Dagger', hands: 1, sprite: 'dagger', idle: 'up',
    info: { left: 'Lightning-fast stabs', right: 'Lunge stab through enemies' },
    primary: {
      type: 'combo', swings: [
        { wind: 0.02, active: 0.05, recover: 0.07, arc: 0.85, range: 21, dmg: 6, kb: 70, lunge: 22, hitstop: 0.03, shake: 0.3, kick: 0.7, fx: 13, fxW: 5, dir: 1 },
        { wind: 0.02, active: 0.05, recover: 0.07, arc: 0.85, range: 21, dmg: 6, kb: 70, lunge: 22, hitstop: 0.03, shake: 0.3, kick: 0.7, fx: 13, fxW: 5, dir: -1 },
      ],
    },
    alt: { type: 'lunge', cd: 1.0, dur: 0.14, speed: 330, dmg: 12, kb: 160 },
  },

  shield: {
    name: 'Shield', hands: 1, offOnly: true, sprite: 'shield',
    info: { left: '—', right: 'Block. Raise it just in time to PARRY' },
    alt: { type: 'block' },
  },

  greatsword: {
    name: 'Greatsword', hands: 2, sprite: 'greatsword', idle: 'shoulder',
    info: { left: 'Heavy, wide sweeping slashes', right: 'Hold to charge a spinning slash' },
    primary: {
      type: 'combo', swings: [
        { wind: 0.17, active: 0.1, recover: 0.24, arc: 1.7, range: 37, dmg: 18, kb: 260, lunge: 90, hitstop: 0.08, shake: 1.5, kick: 2, fx: 29, fxW: 12, dir: 1, big: true },
        { wind: 0.17, active: 0.1, recover: 0.3, arc: 1.7, range: 37, dmg: 22, kb: 300, lunge: 90, hitstop: 0.09, shake: 2, kick: 2.5, fx: 29, fxW: 12, dir: -1, big: true },
      ],
    },
    alt: {
      type: 'charge', max: 0.9, moveMult: 0.35, release: 'swing',
      make: k => ({ wind: 0.02, active: 0.22, recover: 0.25, arc: PI, range: 39, dmg: Math.round(14 + 26 * k), kb: 220 + 140 * k, lunge: 0, hitstop: 0.06 + 0.05 * k, shake: 1.5 + 1.5 * k, kick: 0, fx: 29, fxW: 12, dir: 1, big: true, spin: true }),
    },
  },

  hammer: {
    name: 'Big Hammer', hands: 2, sprite: 'hammer', idle: 'shoulder',
    info: { left: 'Overhead smash: area hit that stuns', right: 'Hold to charge a ground slam' },
    primary: {
      type: 'combo', swings: [
        { pose: 'smash', shape: 'smash', hitAt: 'end', reach: 20, aoe: 17, wind: 0.24, active: 0.08, recover: 0.3, arc: 1.25, range: 0, dmg: 26, kb: 240, lunge: 25, hitstop: 0.1, shake: 2.5, kick: 2, stun: 0.6, fx: 20, fxW: 7, dir: 1, big: true },
      ],
    },
    alt: {
      type: 'charge', max: 1.0, moveMult: 0.3, release: 'swing',
      make: k => ({ pose: 'smash', shape: 'smash', hitAt: 'end', reach: 0, aoe: Math.round(26 + 26 * k), wind: 0.05, active: 0.07, recover: 0.35, arc: 1.25, range: 0, dmg: Math.round(14 + 28 * k), kb: 240 + 140 * k, lunge: 0, hitstop: 0.07 + 0.06 * k, shake: 2 + 2 * k, kick: 0, stun: 0.5 + 0.9 * k, fx: 0, fxW: 0, dir: 1, big: true }),
    },
  },

  bow: {
    name: 'Bow', hands: 2, sprite: 'bow', idle: 'aim',
    info: { left: 'Quick shots (hold to keep firing)', right: 'Hold to draw a power shot (pierces when full)' },
    primary: { type: 'shoot', rate: 0.3, root: 0.1, dmg: 7, speed: 320, kb: 60 },
    alt: {
      type: 'charge', max: 0.8, moveMult: 0.4, release: 'shot',
      make: k => ({ dmg: Math.round(8 + 28 * k), speed: 300 + 260 * k, pierce: k >= 1 ? 4 : 1, kb: 100 + 160 * k, power: k >= 1 }),
    },
  },

  // Used when both hands are empty.
  fist: {
    name: 'Fists', hands: 1, sprite: null,
    primary: { type: 'combo', swings: [
      { wind: 0.04, active: 0.06, recover: 0.12, arc: 0.9, range: 16, dmg: 4, kb: 100, lunge: 20, hitstop: 0.04, shake: 0.4, kick: 0.8, fx: 0, fxW: 0, dir: 1 },
    ] },
    alt: null,
  },
};
for (const [k, w] of Object.entries(WEAPONS)) w.key = k;

// ---- Items you own and what's equipped. (Armor & accessories come later.)
let nextId = 1;
export function addItem(type) { const it = { id: nextId++, type }; G.items.push(it); return it; }

export function initInventory() {
  G.items = [];
  const sword = addItem('sword'), shield = addItem('shield');
  for (const t of ['dagger', 'dagger', 'greatsword', 'hammer', 'bow']) addItem(t);
  G.equip = { main: sword.id, off: shield.id, helmet: null, chest: null, boots: null, acc1: null, acc2: null };
}

export const itemById = id => G.items.find(i => i.id === id) || null;
export function equipped(slot) { const it = itemById(G.equip[slot]); return it ? WEAPONS[it.type] : null; }

export function equip(id, hand) {
  const it = itemById(id); if (!it) return;
  const w = WEAPONS[it.type];
  if (w.offOnly) hand = 'off';
  for (const s of ['main', 'off']) if (G.equip[s] === id) G.equip[s] = null;
  if (w.hands === 2) { G.equip.main = id; G.equip.off = null; return; }
  if (hand === 'off') {
    if (equipped('main')?.hands === 2) G.equip.main = null;
    G.equip.off = id;
  } else {
    G.equip.main = id;
  }
}
export function unequip(slot) { G.equip[slot] = null; }

// What left click uses, and which hand holds it.
export function leftWeapon() {
  const m = equipped('main');
  if (m) return { w: m, slot: 'main' };
  const o = equipped('off');
  if (o && !o.offOnly) return { w: o, slot: 'off' };
  return { w: WEAPONS.fist, slot: 'main' };
}

// What right click does, and which hand does it.
export function rightAbility() {
  const m = equipped('main'), o = equipped('off');
  if (m && m.hands === 2) return m.alt ? { w: m, ab: m.alt, slot: 'main' } : null;
  if (o) return o.alt ? { w: o, ab: o.alt, slot: 'off' } : null;
  if (m && m.alt) return { w: m, ab: m.alt, slot: 'main' };
  return null;
}

export const ABILITY_NAMES = { block: 'Block', spin: 'Spin', lunge: 'Lunge', charge: 'Charge' };
