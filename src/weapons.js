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
import { WEAPON_DEFS } from './sprites.js';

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
    info: { primary: '3-hit combo: swing, backswing, overhead smash', alt: 'Charge a ground slam' },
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
      { dmg: 12, range: 110, speed: 440, kb: 110 },
      { dmg: 12, range: 110, speed: 440, kb: 110 },
      { dmg: 14, range: 120, speed: 440, kb: 150, hover: 0.55, big: true },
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
    info: { primary: '3-hit combo: swing, swing, overhead slam', alt: 'Hold to whirl the ball around you (you can walk)' },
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
for (const [k, w] of Object.entries(WEAPONS)) { w.key = k; w.base = k; w.rarity = 0; }

// ---------------- Better weapons: Rare (blue), Epic (purple) and Legendary (orange) versions of every weapon.
// A variant starts from its base weapon's moves, hits harder (`mult`), and can change its moves:
//   mod(swing, i) / altMod(attack, k)  tweak each combo step / the charged attack
//   primary / alt                      replace them completely
// `innate` = effects it always has, using the same stat keys as forge upgrades (see forge.js describe()).
// `from` = the weapon you reforge into this one at the forge (its upgrades carry over).
const MULT = [1, 1.25, 1.5, 1.8, 2.2];
const scaleAtk = (o, m) => {
  if (!o) return o;
  const r = { ...o };
  if (r.dmg) r.dmg = Math.round(r.dmg * m);
  if (r.wave) r.wave = { ...r.wave, dmg: Math.round(r.wave.dmg * m) };
  return r;
};
function variant(baseKey, o) {
  const b = WEAPONS[baseKey], { mult, mod, altMod, info, primary, alt, ...rest } = o, m = mult || MULT[o.rarity];
  const prim = { ...b.primary };
  for (const f of ['swings', 'steps', 'shots', 'throws']) if (prim[f]) prim[f] = prim[f].map((s, i) => (mod || (x => x))(scaleAtk(s, m), i));
  let a = b.alt;
  if (a?.make) { const mk = a.make, am = altMod || (x => x); a = { ...a, make: k => am(scaleAtk(mk(k), m), k) }; }
  else if (a?.type === 'whirl') a = { ...a, dmg: Math.round(a.dmg * m) };
  return { ...b, ...rest, info: { ...b.info, ...info }, primary: primary || prim, alt: alt !== undefined ? alt : a, base: baseKey };
}
const wave = (dmg, range, el, big = false) => ({ dmg, speed: 340, range, kb: 200, el, big });
const CRIMSON = { dark: '#5a0f20', mid: '#e8304a', light: '#ffb0bc', glow: '#ff3050' }; // the Crimson Godslayer's waves
const onBig = extra => (s, i) => (s.big ? { ...s, ...extra } : s);

// The Twin Blades' 4-hit combo (Ember & Rime swings the same way, harder).
const TWIN_SWINGS = [
  { wind: 0.04, active: 0.06, recover: 0.09, arc: 1.2, range: 36, dmg: 10, kb: 130, lunge: 26, hitstop: 0.04, shake: 0.5, kick: 0.9, fx: 26, fxW: 9, dir: 1, hand: 'main' },
  { wind: 0.04, active: 0.06, recover: 0.09, arc: 1.2, range: 36, dmg: 10, kb: 130, lunge: 26, hitstop: 0.04, shake: 0.5, kick: 0.9, fx: 26, fxW: 9, dir: -1, hand: 'off' },
  { wind: 0.04, active: 0.06, recover: 0.09, arc: 1.2, range: 36, dmg: 10, kb: 130, lunge: 26, hitstop: 0.04, shake: 0.5, kick: 0.9, fx: 26, fxW: 9, dir: 1, hand: 'main' },
  { wind: 0.08, active: 0.09, recover: 0.18, arc: 1.9, range: 40, dmg: 24, kb: 270, lunge: 50, hitstop: 0.07, shake: 1.4, kick: 1.8, fx: 30, fxW: 14, dir: -1, hand: 'both', big: true },
];
const VARIANTS = {
  // ---- sword
  twin_blades: variant('sword', {
    name: 'Twin Blades', rarity: 1, sprite: 'twin_blades', hands: 2, dual: true, from: 'sword',
    lore: 'A matched pair of blue-steel sabers.',
    info: { primary: '4-hit combo: slash, slash, slash, cross-slash with both blades', alt: 'Charge a spin with both blades' },
    primary: { type: 'combo', swings: TWIN_SWINGS },
    altMod: s => ({ ...s, hand: 'both' }),
    innate: { speed: 0.08, crit: 0.06 },
  }),
  jade_scimitar: variant('sword', {
    name: 'Jade Scimitar', rarity: 1, sprite: 'jade_scimitar', from: 'sword', element: 'venom',
    lore: 'A curved blade of green crypt-glass. Its edge sweats poison.',
    info: { primary: '3-hit combo: slash, backslash, a big slash that throws a venom wave' },
    mod: onBig({ wave: wave(10, 110, 'venom') }),
    innate: { poison: 2, crit: 0.05 },
  }),
  frostbrand: variant('sword', {
    name: 'Frostbrand', rarity: 2, sprite: 'frostbrand', from: 'twin_blades', element: 'frost',
    lore: 'A blade of never-melting ice.',
    innate: { chill: 2.5, shatter: 0.3, icicles: 2 },
  }),
  ember_saber: variant('sword', {
    name: 'Ember Saber', rarity: 2, sprite: 'ember_saber', from: 'twin_blades', element: 'ember',
    lore: 'Its curved edge still glows from the forge.',
    info: { primary: '3-hit combo: slash, backslash, a big slash that throws a fire wave' },
    mod: onBig({ wave: wave(14, 140, 'ember') }),
    innate: { burn: 2.5, firePatch: 1.5 },
  }),
  moonblade: variant('sword', {
    name: 'Moonblade', rarity: 3, sprite: 'moonblade', from: 'frostbrand', from2: 'ember_saber', element: 'moon',
    lore: 'Forged under a full moon. It sings when swung.',
    info: { primary: '3-hit combo: slash, backslash, a big slash that throws a moon crescent', alt: 'LUNAR FAN: a spin slash that throws a fan of moon crescents (five at full charge)' },
    mod: onBig({ wave: wave(18, 170, 'moon', true) }),
    altMod: s => ({ ...s, sig: 'lunar_fan' }),
    innate: { lunar: 10, motes: 2, leech: 0.1 },
  }),

  // Ember & Rime: a legendary pair of sabers, fire in the right hand and ice in the left. The Twin Blades' 4-hit combo;
  // each blade brings its own element (handStats, by the hand that swings), and the cross-slash throws a fire wave and an
  // ice wave in an X. Hitting something that is burning AND chilled bursts it in steam (thermal).
  ember_rime: variant('sword', {
    name: 'Ember & Rime', rarity: 3, sprite: 'ember_rime_f', spriteOff: 'ember_rime_i', hands: 2, dual: true, from: 'ember_saber', from2: 'frostbrand', element: 'ember',
    lore: 'Twin sabers, one forged in a volcano and one in a glacier. Where they cross, steam screams.',
    info: { primary: '4-hit combo: fire slash, ice slash, fire slash, then a cross-slash with both blades that throws a fire wave and an ice wave', alt: 'FROSTFIRE: a spin with both blades that throws a ring of fire and ice waves (eight at full charge)' },
    primary: { type: 'combo', swings: TWIN_SWINGS.map((s, i) => ({ ...scaleAtk(s, MULT[3] / MULT[1]), ...(i === 3 ? { waves: [[-0.2, wave(20, 180, 'ember', true)], [0.2, wave(20, 180, 'frost', true)]] } : {}) })) },
    altMod: s => ({ ...s, hand: 'both', sig: 'frostfire' }),
    handStats: { main: { burn: 3, firePatch: 1.5 }, off: { chill: 2.5, icicles: 2 } },
    handStyle: { main: 'ember', off: 'frost', both: 'ember' },
    innate: { speed: 0.08, crit: 0.08, shatter: 0.3, thermal: 12 },
  }),

  // ---- twin daggers
  fang_knives: variant('dagger', {
    name: 'Fang Knives', rarity: 1, sprite: 'fang_knives', from: 'dagger',
    lore: 'Serrated bone knives. Wounds don\'t close.',
    innate: { bleed: 3, crit: 0.1 },
  }),
  venom_kris: variant('dagger', {
    name: 'Venom Kris', rarity: 2, sprite: 'venom_kris', from: 'fang_knives', element: 'venom',
    lore: 'Wavy blades that drip green.',
    innate: { poison: 3, plague: 4, corrode: 0.25 },
  }),
  shadow_fangs: variant('dagger', {
    name: 'Shadow Fangs', rarity: 3, sprite: 'shadow_fangs', from: 'venom_kris', element: 'moon',
    lore: 'Daggers cut from the dark between stars.',
    info: { alt: 'VOID STEP: a shadow dash that throws knives and rips tears in space behind you. They snap shut on anything inside' },
    altMod: s => ({ ...s, dur: s.dur * 1.25, sig: 'void_step' }),
    innate: { crit: 0.25, knives: 3, lungeDist: 0.5, dashStrike: 0.6, execute: 0.4 },
  }),

  thornfangs: variant('dagger', {
    name: 'Thornfangs', rarity: 3, sprite: 'thornfangs', from: 'venom_kris', from2: 'shadow_fangs', element: 'venom',
    lore: 'Two thorns from the Briar Witch. They are still growing.',
    innate: { poison: 4, plague: 8, corrode: 0.4, bleed: 3, lungeDist: 0.4, crit: 0.15 },
  }),

  // ---- shield
  tower_shield: variant('shield', {
    name: 'Tower Shield', rarity: 1, sprite: 'tower_shield', from: 'shield',
    lore: 'A wall you can carry.',
    innate: { guardOnHit: 1, parryWin: 0.4, bashDmg: 0.3 },
  }),
  storm_aegis: variant('shield', {
    name: 'Storm Aegis', rarity: 2, sprite: 'storm_aegis', from: 'tower_shield', element: 'storm',
    lore: 'Lightning answers every blow it takes.',
    info: { primary: '3-hit combo: shove, shove, a big slam that chains lightning', alt: 'Block. A perfect PARRY calls lightning down on nearby enemies' },
    innate: { static: 6, chain: 3, parryWin: 0.5 },
  }),
  sun_aegis: variant('shield', {
    name: 'Sun Aegis', rarity: 3, sprite: 'sun_aegis', from: 'storm_aegis', element: 'ember',
    lore: 'A shield of sunfire. Anything that touches it burns.',
    info: { alt: 'Block. A perfect PARRY bursts into a blast of sunfire' },
    innate: { burn: 3, firePatch: 2, bashDmg: 1, parryWin: 0.6, pushRing: 10 },
  }),

  // ---- greatsword
  claymore: variant('greatsword', {
    name: 'Claymore', rarity: 1, sprite: 'claymore', from: 'greatsword',
    lore: 'A highland blade, long as a man is tall.',
    innate: { finisher: 0.2, kb: 0.3 },
  }),
  obsidian_cleaver: variant('greatsword', {
    name: 'Obsidian Cleaver', rarity: 2, sprite: 'obsidian_cleaver', from: 'claymore', element: 'stone',
    lore: 'Volcanic glass, sharper than any steel.',
    innate: { quake: 10, bigStun: 0.4, execute: 0.3 },
  }),
  dragonfang: variant('greatsword', {
    name: 'Dragonfang', rarity: 3, sprite: 'dragonfang', from: 'obsidian_cleaver', element: 'ember',
    lore: 'Carved from a dragon\'s tooth. It remembers the fire.',
    info: { primary: '3-hit combo: sweep, backsweep, a huge cleave that throws a fire wave', alt: 'DRAGON\'S WRATH: an overhead cleave, then a line of fire pillars marches out ahead of you' },
    mod: (s, i) => (i === 2 ? { ...s, wave: wave(22, 180, 'ember', true) } : s),
    altMod: (s, k) => ({ ...s, pose: 'smash', shape: 'smash', hitAt: 'end', reach: 30, aoe: Math.round(30 + 12 * k), spin: false, arc: 1.25, range: 0, wind: 0.12, active: 0.08, recover: 0.34, stun: 0.4, sig: 'fire_line' }),
    innate: { burn: 3, emberKill: 10, firePatch: 2 },
  }),

  // ---- GODLIKE
  crimson_godslayer: variant('greatsword', {
    name: 'Crimson Godslayer', rarity: 4, sprite: 'crimson_godslayer',
    lore: 'A blade that has drunk the blood of gods. It is still thirsty.',
    info: { primary: '3-hit combo: every swing throws a crimson wave, the last one a huge one', alt: 'GODSLAYER: a spinning slash that throws a giant wave AND a ring of crimson waves in every direction' },
    mod: (s, i) => ({ ...s, wave: { ...wave(i === 2 ? 40 : 20, i === 2 ? 260 : 170, null, i === 2), color: CRIMSON } }),
    altMod: (s, k) => ({ ...s, wave: { ...wave(Math.round(25 + 35 * k), 200 + 120 * k, null, true), color: CRIMSON }, sig: 'godslayer' }),
    innate: { leech: 0.25, lifeOnKill: 4, execute: 0.5, crit: 0.12, finisher: 0.25 },
  }),

  heavenpiercer: variant('bow', {
    name: 'Heavenpiercer', rarity: 4, sprite: 'heavenpiercer',
    lore: 'A bow of silver and starlight. Its arrows do not stop for anything.',
    info: { primary: '3-shot combo: piercing arrow, piercing arrow, a fan of five that goes through everything', alt: 'HEAVEN\'S VERDICT: a huge arrow that brands runes of light along its path. They explode one after another, then a judgment burst at the end throws exploding light arrows in every direction' },
    mod: (s, i) => (i === 2 ? { ...s, multi: 5, spread: 0.12, pierce: 99, speed: 460 } : { ...s, pierce: 3, speed: s.speed + 80 }),
    altMod: (s, k) => ({ ...s, pierce: 99, sig: 'verdict' }),
    innate: { crit: 0.2, execute: 0.4, finisher: 0.25, leech: 0.1 },
  }),

  // ---- hammer
  iron_maul: variant('hammer', {
    name: 'Iron Maul', rarity: 1, sprite: 'iron_maul', from: 'hammer',
    lore: 'A block of iron on a stick. It works.',
    innate: { kb: 0.3, bigStun: 0.3, stunAll: 0.15 },
  }),
  geode_crusher: variant('hammer', {
    name: 'Geode Crusher', rarity: 2, sprite: 'geode_crusher', from: 'iron_maul', element: 'stone',
    lore: 'Stone and crystal, ripped from the cave wall.',
    innate: { quake: 10, fissure: 4, guardOnHit: 1 },
  }),
  puffcap_maul: variant('hammer', {
    name: 'Puffcap Maul', rarity: 2, sprite: 'puffcap_maul', from: 'iron_maul', element: 'venom',
    lore: 'A giant toadstool on a stick. Hold your breath.',
    innate: { poison: 3, plague: 5, quake: 6 },
  }),
  thunder_hammer: variant('hammer', {
    name: 'Thunder Hammer', rarity: 3, sprite: 'thunder_hammer', from: 'geode_crusher', element: 'storm',
    lore: 'Every smash is a thunderclap.',
    info: { alt: 'THUNDERCALL: a ground slam that calls lightning down on the nearest enemies (up to six)' },
    altMod: s => ({ ...s, sig: 'thunder_call', boltN: 3, boltK: 3 }),
    innate: { static: 8, chain: 3, thunderKill: 12 },
  }),

  // ---- bow (and its crossbow branch)
  longbow: variant('bow', {
    name: 'Longbow', rarity: 1, sprite: 'longbow', from: 'bow',
    lore: 'Yew and silk. Arrows fly true and far.',
    innate: { pierce: 1, arrowSpeed: 0.3 },
  }),
  frost_bow: variant('bow', {
    name: 'Frost Bow', rarity: 2, sprite: 'frost_bow', from: 'longbow', element: 'frost',
    lore: 'A bow carved from glacier ice.',
    innate: { chill: 2.5, shatter: 0.3, deepFreeze: 0.5 },
  }),
  arbalest: variant('bow', {
    name: 'Arbalest', rarity: 2, sprite: 'arbalest', from: 'longbow', crossbow: true,
    lore: 'A heavy crossbow. Slow to load, and nothing stops its bolts.',
    info: { primary: '3-shot combo: heavy bolt, heavy bolt, a volley of three', alt: 'Wind up a bolt that pierces everything' },
    primary: { type: 'shoot', shots: [
      { load: 0.3, recover: 0.12, dmg: 18, speed: 480, kb: 190, pierce: 2 },
      { load: 0.3, recover: 0.12, dmg: 18, speed: 480, kb: 190, pierce: 2 },
      { load: 0.38, recover: 0.2, dmg: 14, speed: 480, kb: 170, multi: 3, spread: 0.12, pierce: 2 },
    ] },
    alt: { type: 'charge', max: 1.0, release: 'shot', make: k => ({ dmg: Math.round(18 + 36 * k), speed: 420 + 260 * k, pierce: k >= 1 ? 8 : 2, kb: 200 + 200 * k, power: k >= 1 }) },
    innate: { crit: 0.15 },
  }),
  briar_bow: variant('bow', {
    name: 'Briar Bow', rarity: 3, sprite: 'briar_bow', from: 'frost_bow', from2: 'arbalest', element: 'venom',
    lore: 'Grown, not carved. Its arrows take root.',
    info: { primary: 'Arrows burst into brambles that hold on: they hurt and slow whatever is close by' },
    innate: { poison: 4, corrode: 0.3, multi: 1, pierce: 1 },
  }),
  moonbow: variant('bow', {
    name: 'Moonbow', rarity: 3, sprite: 'moonbow', from: 'frost_bow', element: 'moon',
    lore: 'Its string is a strand of moonlight.',
    info: { alt: 'STARFALL: a power shot, and stars fall from the sky along its path' },
    altMod: s => ({ ...s, sig: 'starfall' }),
    innate: { multi: 1, lunar: 8, motes: 2 },
  }),
  storm_repeater: variant('bow', {
    name: 'Storm Repeater', rarity: 3, sprite: 'storm_repeater', from: 'arbalest', crossbow: true, element: 'storm',
    lore: 'A crossbow that loads itself with lightning.',
    info: { primary: '3-shot combo: rapid bolt, rapid bolt, a burst of five', alt: 'STORM VOLLEY: a thunder bolt with four more bolts right behind it' },
    primary: { type: 'shoot', shots: [
      { load: 0.08, recover: 0.05, dmg: 11, speed: 520, kb: 70 },
      { load: 0.08, recover: 0.05, dmg: 11, speed: 520, kb: 70 },
      { load: 0.14, recover: 0.14, dmg: 10, speed: 520, kb: 110, multi: 5, spread: 0.1 },
    ] },
    alt: { type: 'charge', max: 0.8, release: 'shot', make: k => ({ dmg: Math.round(20 + 34 * k), speed: 460 + 240 * k, pierce: k >= 1 ? 6 : 2, kb: 180 + 160 * k, power: k >= 1, sig: 'storm_volley' }) },
    innate: { static: 6, chain: 2 },
  }),

  // ---- spear (and its halberd branch)
  war_pike: variant('spear', {
    name: 'War Pike', rarity: 1, sprite: 'war_pike', from: 'spear',
    lore: 'Extra long. Keep them at a distance.',
    innate: { thrustRange: 0.25, range: 0.1 },
  }),
  trident: variant('spear', {
    name: 'Trident', rarity: 2, sprite: 'trident', from: 'war_pike', element: 'frost',
    lore: 'Three prongs, cold as the deep sea.',
    info: { primary: '3-hit combo: wide thrust, wide thrust, a sweep that throws ice shards' },
    mod: s => (s.pose === 'thrust' ? { ...s, arc: 0.6 } : s),
    innate: { icicles: 3, chill: 2 },
  }),
  halberd: variant('spear', {
    name: 'Halberd', rarity: 2, sprite: 'halberd', from: 'war_pike',
    lore: 'Axe, hook and spike in one.',
    info: { primary: '3-hit combo: thrust, thrust, a full spin with the axe that hooks enemies in' },
    mod: (s, i) => (i === 2 ? { ...s, arc: PI, spin: true, active: 0.18, kb: -160 } : s),
    innate: { bleed: 3, hook: 0.5, kb: 0.2 },
  }),
  antler_lance: variant('spear', {
    name: 'Antler Lance', rarity: 2, sprite: 'antler_lance', from: 'war_pike',
    lore: 'Made for charging. So charge.',
    innate: { dashStrike: 0.7, thrustRange: 0.2, bleed: 3, kb: 0.2 },
  }),
  dragon_lance: variant('spear', {
    name: 'Dragon Lance', rarity: 3, sprite: 'dragon_lance', from: 'trident', from2: 'halberd', element: 'ember',
    lore: 'Its head is a frozen flame.',
    info: { alt: 'BLAZING CHARGE: a long lunging thrust that leaves a trail of fire pillars behind you' },
    altMod: s => ({ ...s, sig: 'fire_trail' }),
    innate: { burn: 3, firePatch: 2, dashStrike: 0.5, thrustRange: 0.15 },
  }),

  // ---- gauntlets
  iron_knuckles: variant('gauntlets', {
    name: 'Iron Knuckles', rarity: 1, sprite: 'iron_knuckles', from: 'gauntlets',
    lore: 'Spiked knuckles. Every jab draws blood.',
    innate: { crit: 0.1, bleed: 2 },
  }),
  magma_fists: variant('gauntlets', {
    name: 'Magma Fists', rarity: 2, sprite: 'magma_fists', from: 'iron_knuckles', element: 'ember',
    lore: 'Cooled lava, still hot inside.',
    altMod: s => ({ ...s, wave: s.wave && { ...s.wave, el: 'ember' } }),
    innate: { burn: 2.5, emberKill: 8, waveBoost: 0.3 },
  }),
  storm_fists: variant('gauntlets', {
    name: 'Storm Fists', rarity: 3, sprite: 'storm_fists', from: 'magma_fists', element: 'storm',
    lore: 'Punch faster than lightning. Then the lightning arrives.',
    info: { alt: 'THUNDER PUNCH: a power punch with a storm shockwave, and lightning strikes the nearest enemies' },
    altMod: s => ({ ...s, wave: s.wave && { ...s.wave, el: 'storm' }, sig: 'thunder_call', boltN: 2, boltK: 2 }),
    innate: { static: 8, chain: 2, haste: 0.2, comboSpeed: 0.2 },
  }),

  // ---- glaive
  chakram: variant('glaive', {
    name: 'Chakram', rarity: 1, sprite: 'chakram', from: 'glaive',
    lore: 'A war ring. It always finds another target.',
    innate: { bounces: 1, crit: 0.1 },
  }),
  gale_disc: variant('glaive', {
    name: 'Gale Disc', rarity: 2, sprite: 'gale_disc', from: 'chakram', element: 'gale',
    lore: 'It rides the wind and drags the wind along.',
    innate: { gust: 0.4, cyclone: 4, bounces: 1, hoverBoost: 0.3 },
  }),
  eclipse_disc: variant('glaive', {
    name: 'Eclipse Disc', rarity: 3, sprite: 'eclipse_disc', from: 'gale_disc', element: 'moon',
    lore: 'A sliver of eclipse, ringed with moonlight.',
    info: { alt: 'ECLIPSE: a ricochet throw, and a black hole opens where you aim. It drags enemies in, then collapses' },
    altMod: s => ({ ...s, sig: 'eclipse' }),
    innate: { lunar: 8, motes: 2, leech: 0.12, bounces: 2 },
  }),

  // ---- scythe (and its twin sickles branch)
  bone_reaper: variant('scythe', {
    name: 'Bone Reaper', rarity: 1, sprite: 'bone_reaper', from: 'scythe',
    lore: 'A scythe with a skull for a collar.',
    innate: { lifeOnKill: 2, execute: 0.25 },
  }),
  shadow_scythe: variant('scythe', {
    name: 'Shadow Scythe', rarity: 2, sprite: 'shadow_scythe', from: 'bone_reaper', element: 'moon',
    lore: 'Its blade is made of shadow. It drinks what it cuts.',
    altMod: s => ({ ...s, wave: s.wave && { ...s.wave, el: 'moon' } }),
    innate: { leech: 0.15, lunar: 6, waveBoost: 0.3 },
  }),
  twin_sickles: variant('scythe', {
    name: 'Venom Sickles', rarity: 2, sprite: 'twin_sickles', hands: 2, dual: true, from: 'bone_reaper', element: 'venom',
    lore: 'Two poisoned sickles. Fast and nasty.',
    info: { primary: '3-hit combo: hook, hook, a spinning reap with both that pulls enemies in', alt: 'Charge a double reap that throws a toxic crescent' },
    mod: (s, i) => ({ ...s, wind: s.wind * 0.6, recover: s.recover * 0.7, range: s.range - 10, fx: 30, hand: i === 2 ? 'both' : i === 0 ? 'main' : 'off' }),
    altMod: s => ({ ...s, hand: 'both', range: s.range - 10, fx: 30, wave: s.wave && { ...s.wave, el: 'venom' } }),
    innate: { poison: 2.5, corrode: 0.2, speed: 0.1 },
  }),
  soul_harvester: variant('scythe', {
    name: 'Soul Harvester', rarity: 3, sprite: 'soul_harvester', from: 'shadow_scythe', from2: 'twin_sickles', element: 'gale',
    lore: 'A double-bladed scythe that reaps souls from the air.',
    info: { primary: '3-hit combo: reap, reap, a spinning reap that pulls enemies in and throws a crescent', alt: 'SOUL STORM: a full spin that throws wind crescents in every direction' },
    mod: (s, i) => (i === 2 ? { ...s, wave: wave(16, 170, 'gale', true) } : s),
    altMod: s => ({ ...s, arc: PI, spin: true, wave: null, sig: 'soul_reap' }),
    innate: { lifeOnKill: 4, motes: 2, leech: 0.1, waveBoost: 0.5 },
  }),

  // ---- flail
  morning_star: variant('flail', {
    name: 'Morning Star', rarity: 1, sprite: 'morning_star', from: 'flail',
    lore: 'Longer spikes, heavier ball.',
    innate: { bleed: 3, whirlDmg: 0.3 },
  }),
  venom_flail: variant('flail', {
    name: 'Venom Flail', rarity: 2, sprite: 'venom_flail', from: 'morning_star', element: 'venom',
    lore: 'A ball of hardened poison that cracks on impact.',
    info: { alt: 'Whirl the ball around you. Let go after a long whirl to splash a burst of poison' },
    innate: { poison: 3, plague: 4, whirlRadius: 0.2 },
  }),
  comet_flail: variant('flail', {
    name: 'Comet Flail', rarity: 3, sprite: 'comet_flail', from: 'venom_flail', element: 'ember',
    lore: 'A burning star on a chain.',
    info: { alt: 'Whirl the ball around you. Let go after a long whirl to hurl a burning comet' },
    innate: { burn: 3, quake: 10, firePatch: 1.5, whirlDmg: 0.6 },
  }),
};
for (const [k, w] of Object.entries(VARIANTS)) { w.key = k; WEAPONS[k] = w; }
// Weapon families (base type -> every version of it, common first) for the forge and loot.
export const FAMILY = {};
for (const w of Object.values(WEAPONS)) if (w.key !== 'fist') (FAMILY[w.base] = FAMILY[w.base] || []).push(w.key);
Object.assign(WEAPON_DEFS, WEAPONS); // so sprites.js can draw icons without importing this file

// ---- Items you own and what's equipped.
let nextId = 1;
export const setNextId = n => { nextId = n; }; // (loading a saved account)
export function addItem(type) { const it = { id: nextId++, type }; G.items.push(it); return it; }

export function initInventory() {
  G.items = [];
  // Every run starts with bare fists. Forge your first weapon in the Workshop (see starterMaterials); everything
  // else is found in the crypt.
  G.equip = { main: null, helmet: null, chest: null, boots: null, cape: null, neck: null, ring: null, charm: null, rune1: null, rune2: null };
}

export const itemById = id => G.items.find(i => i.id === id) || null;
export function equipped(slot = 'main') { const it = itemById(G.equip[slot]); return it ? WEAPONS[it.type] || null : null; }
export const weapon = () => equipped('main') || WEAPONS.fist;
export function equip(id) { if (WEAPONS[itemById(id)?.type]) G.equip.main = id; }
export function unequip(slot) { G.equip[slot] = null; }

export const ABILITY_NAMES = { block: 'Block', charge: 'Charge', combo: 'Attack', shoot: 'Shoot', bash: 'Bash' };
