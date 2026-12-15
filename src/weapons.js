// All weapons: how they attack, how hard they hit, how they feel.
//
// You have a LEFT hand (left click) and a RIGHT hand (right click). Any weapon can go in either hand;
// two-handed weapons fill both. What each button does:
//   - Left click:  the left-hand weapon's `primary` attack (a shield there blocks instead).
//   - Right click: the right-hand weapon's `alt` special move (shield = block). If the left button
//                  isn't attacking (e.g. it's holding a shield), the right hand uses its `primary` instead.
//   - Empty hand: that button borrows the other weapon's other move.
//   - Two-handed: left = primary, right = alt.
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
    name: 'Light Sword', hands: 1, sprite: 'sword',
    info: { primary: 'Quick 3-hit slash combo', alt: 'Spin slash (1.2s cooldown)' },
    primary: {
      type: 'combo', swings: [
        { wind: 0.05, active: 0.07, recover: 0.12, arc: 1.3, range: 38, dmg: 10, kb: 160, lunge: 30, hitstop: 0.045, shake: 0.6, kick: 1, fx: 29, fxW: 11, dir: 1 },
        { wind: 0.05, active: 0.07, recover: 0.12, arc: 1.3, range: 38, dmg: 10, kb: 160, lunge: 30, hitstop: 0.045, shake: 0.6, kick: 1, fx: 29, fxW: 11, dir: -1 },
        { wind: 0.1, active: 0.08, recover: 0.2, arc: 1.8, range: 42, dmg: 20, kb: 270, lunge: 55, hitstop: 0.08, shake: 1.5, kick: 2, fx: 31, fxW: 15, dir: 1, big: true },
      ],
    },
    alt: {
      type: 'spin', cd: 1.2,
      swing: { wind: 0.06, active: 0.18, recover: 0.16, arc: PI, range: 40, dmg: 14, kb: 210, lunge: 0, hitstop: 0.06, shake: 1, kick: 0, fx: 30, fxW: 12, dir: 1, big: true, spin: true },
    },
  },

  dagger: {
    name: 'Dagger', hands: 1, sprite: 'dagger',
    info: { primary: 'Lightning-fast stabs', alt: 'Lunge stab through enemies (1s cooldown)' },
    primary: {
      type: 'combo', swings: [
        { wind: 0.02, active: 0.05, recover: 0.07, arc: 0.9, range: 29, dmg: 6, kb: 80, lunge: 22, hitstop: 0.03, shake: 0.3, kick: 0.7, fx: 20, fxW: 7, dir: 1 },
        { wind: 0.02, active: 0.05, recover: 0.07, arc: 0.9, range: 29, dmg: 6, kb: 80, lunge: 22, hitstop: 0.03, shake: 0.3, kick: 0.7, fx: 20, fxW: 7, dir: -1 },
      ],
    },
    alt: { type: 'lunge', cd: 1.0, dur: 0.15, speed: 340, dmg: 12, kb: 170 },
  },

  shield: {
    name: 'Shield', hands: 1, sprite: 'shield',
    info: { primary: null, alt: 'Block. Raise it just in time to PARRY' },
    alt: { type: 'block' },
  },

  greatsword: {
    name: 'Greatsword', hands: 2, sprite: 'greatsword',
    info: { primary: 'Heavy, wide sweeping slashes', alt: 'Hold to charge a spinning slash' },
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
    info: { primary: 'Overhead smash: big area hit that stuns', alt: 'Hold to charge a ground slam' },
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
    info: { primary: 'Load and fire an arrow (hold to keep firing)', alt: 'Hold to draw a power shot (pierces when full)' },
    primary: { type: 'shoot', load: 0.22, recover: 0.1, dmg: 9, speed: 340, kb: 70 },
    alt: {
      type: 'charge', max: 0.9, release: 'shot',
      make: k => ({ dmg: Math.round(10 + 28 * k), speed: 320 + 260 * k, pierce: k >= 1 ? 4 : 1, kb: 110 + 160 * k, power: k >= 1 }),
    },
  },

  // Used when both hands are empty.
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

// ---- Items you own and what's equipped. (Armor & accessories come later.)
// Slot ids: 'main' = LEFT hand, 'off' = RIGHT hand.
let nextId = 1;
export function addItem(type) { const it = { id: nextId++, type }; G.items.push(it); return it; }

export function initInventory() {
  G.items = [];
  const sword = addItem('sword'), shield = addItem('shield');
  for (const t of ['dagger', 'dagger', 'greatsword', 'hammer', 'bow']) addItem(t);
  for (const t of ['leather_cap', 'leather_vest', 'leather_boots', 'chain_coif', 'chain_hauberk', 'chain_greaves', 'iron_helm', 'plate_cuirass', 'iron_sabatons']) addItem(t);
  G.equip = { main: sword.id, off: shield.id, helmet: null, chest: null, boots: null, acc1: null, acc2: null };
}

export const itemById = id => G.items.find(i => i.id === id) || null;
export function equipped(slot) { const it = itemById(G.equip[slot]); return it ? WEAPONS[it.type] : null; }

export function equip(id, hand) {
  const it = itemById(id); if (!it) return;
  const w = WEAPONS[it.type];
  for (const s of ['main', 'off']) if (G.equip[s] === id) G.equip[s] = null;
  if (w.hands === 2) { G.equip.main = id; G.equip.off = null; return; }
  if (equipped('main')?.hands === 2) G.equip.main = null; // a 1-hand item bumps a 2-hander out
  G.equip[hand === 'off' ? 'off' : 'main'] = id;
}
export function unequip(slot) { G.equip[slot] = null; }

// What each mouse button does right now: { w, slot, mode: 'primary' | 'alt' } or null.
export function buttonMap() {
  const L = equipped('main'), R = equipped('off');
  const use = (w, slot, mode) => ({ w, slot, mode });
  if (L && L.hands === 2) return { left: use(L, 'main', 'primary'), right: L.alt ? use(L, 'main', 'alt') : null };

  let left;
  if (L) left = L.primary ? use(L, 'main', 'primary') : use(L, 'main', 'alt');
  else if (R && R.primary) left = use(R, 'off', 'primary');
  else left = use(WEAPONS.fist, 'main', 'primary');
  const leftAttacks = left.mode === 'primary';

  let right = null;
  if (R) {
    if (!R.primary) right = use(R, 'off', 'alt');                         // shield
    else if (left.w === R && left.slot === 'off') right = R.alt ? use(R, 'off', 'alt') : null;
    else if (leftAttacks && R.alt) right = use(R, 'off', 'alt');
    else right = use(R, 'off', 'primary');
  } else if (L && L.primary && L.alt) right = use(L, 'main', 'alt');
  return { left, right };
}
export const abilityOf = s => (s ? (s.mode === 'primary' ? s.w.primary : s.w.alt) : null);
export const describe = s => (s ? s.w.info[s.mode] : null);

export const ABILITY_NAMES = { block: 'Block', spin: 'Spin', lunge: 'Lunge', charge: 'Charge', combo: 'Attack', shoot: 'Shoot' };
