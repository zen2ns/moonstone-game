// Weapon sounds. Every weapon has its own voice, built from three things:
//   its MATERIAL (steel rings, iron clanks, bone knocks, wood thunks, crystal chimes, stone cracks...),
//   its SHAPE    (how much air it moves, how heavy it lands, whether it cuts, stabs, pounds or punches),
//   its ELEMENT  (fire whoomps and crackles, frost tinkles and crunches, lightning buzzes, venom bubbles...).
// Each sound is worked out sample by sample the first time it's needed (a few ms), kept, and then just played back, so
// a busy fight costs next to nothing. A few takes of each, plus small pitch changes, keep repeated hits from sounding copied.
//
// A swing is soft, low, rounded air. NEVER bright noise: hiss above ~3 kHz repeated on every click sounds like brushing teeth.

const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
let SR = 44100;

// ---------------- building blocks (each adds into the buffer b, starting at t seconds)
// A struck object: a set of pure tones that ring and die away, high ones first. list = [pitch ratio, loudness, length]
function modes(b, t, f, list, len, v, { at = 0.0006, beat = 0.0016 } = {}) {
  for (const [r, amp, dl] of list) {
    const fr = f * r * rnd(0.996, 1.004); if (fr > 11000) continue;
    const pairs = len * dl > 0.12 ? 2 : 1; // long rings are two tones a hair apart: a slow shimmer, like real metal
    for (let p = 0; p < pairs; p++) {
      const w = TAU * fr * (p ? 1 + beat : 1) / SR, dec = Math.exp(-6.9 / (len * dl * SR)), a = v * amp * rnd(0.65, 1.2) / pairs;
      const i0 = Math.floor(t * SR), n = Math.min(b.length - i0, Math.floor(len * dl * 1.1 * SR)), an = Math.max(1, at * SR);
      const c = 2 * Math.cos(w) * dec, d2 = dec * dec; let y1 = 0, y2 = -Math.sin(w) / dec; // (a decaying sine, two multiplies a sample)
      for (let i = 0; i < n; i++) { const y = c * y1 - d2 * y2; y2 = y1; y1 = y; b[i0 + i] += (i < an ? i / an : 1) * a * y; }
    }
  }
}
// Filtered noise with a free shape. freq(k), env(k): k runs 0 -> 1. mode: 'lp' | 'bp'. Filtered twice, so nothing hisses through.
function air(b, t, d, v, freq, env, q = 1, mode = 'bp') {
  const i0 = Math.floor(t * SR), n = Math.min(b.length - i0, Math.floor(d * SR)), k0 = 1 / q;
  let a = 0, c = 0, a2 = 0, c2 = 0, g = 0, h = 0, e = 0, e2 = 0, el = 0;
  for (let i = 0; i < n; i++) {
    if (i % 16 === 0) { const k = i / n; g = Math.tan(Math.PI * Math.min(0.45, freq(k) / SR)); h = 1 / (1 + g * (g + k0)); e = e2; e2 = env(Math.min(1, k + 16 / n)) * v; el = (e2 - e) / 16; }
    const x = Math.random() * 2 - 1, v3 = x - c, v1 = h * (a + g * v3), v2 = c + g * v1; a = 2 * v1 - a; c = 2 * v2 - c;
    const y = mode === 'lp' ? v2 : v1 * k0, u3 = y - c2, u1 = h * (a2 + g * u3), u2 = c2 + g * u1; a2 = 2 * u1 - a2; c2 = 2 * u2 - c2;
    b[i0 + i] += (e + el * (i % 16)) * (mode === 'lp' ? u2 : u1 * k0) * 3;
  }
}
const bell = p => k => { const x = k < p ? k / p : (1 - k) / (1 - p); return x * x * (3 - 2 * x); }; // swells to a peak at p, then fades
const die = (s = 6) => k => Math.min(1, k * 40) * Math.exp(-s * k) * (1 - k);                       // hits at once, then fades
const glide = (f, f2) => k => f * (f2 / f) ** k;
// The weight of a blow: a low tone whose pitch drops.
function thud(b, t, f, f2, d, v) {
  const i0 = Math.floor(t * SR), n = Math.min(b.length - i0, Math.floor(d * SR)); let ph = 0;
  for (let i = 0; i < n; i++) { const k = i / n; ph += TAU * (f2 + (f - f2) * Math.exp(-k * 9)) / SR; b[i0 + i] += (Math.sin(ph) + (0.5 * Math.sin(2 * ph) + 0.3 * Math.sin(3 * ph)) * Math.exp(-7 * k)) * v * Math.min(1, i / 40) * Math.exp(-4.5 * k) * (1 - k); } // (the overtones let small speakers hear it)
}
// A soft tone with its own shape (bubbles, whistles, magic).
function sing(b, t, d, v, freq, env, h2 = 0) {
  const i0 = Math.floor(t * SR), n = Math.min(b.length - i0, Math.floor(d * SR)); let ph = 0, st = 0, e = env(0) * v, de = 0;
  for (let i = 0; i < n; i++) {
    if (i % 32 === 0) { const e2 = env(Math.min(1, (i + 32) / n)) * v; de = (e2 - e) / 32; st = TAU * freq(i / n) / SR; } // (shape and pitch are updated every 32 samples)
    ph += st; e += de; const s = Math.sin(ph); b[i0 + i] += (h2 ? s + h2 * Math.sin(2 * ph) : s) * e;
  }
}
// A plucked string (Karplus-Strong): bowstrings.
function string(b, t, f, d, v, soft = 0.5) {
  const i0 = Math.floor(t * SR), n = Math.min(b.length - i0, Math.floor(d * SR)), L = Math.max(2, Math.round(SR / f)), s = new Float32Array(L); let lp = 0;
  for (let i = 0; i < L; i++) { lp += (Math.random() * 2 - 1 - lp) * soft; s[i] = lp; }
  const dec = Math.exp(-6.9 / (d * f)); // (loses this much each time around the string)
  for (let i = 0; i < n; i++) { const j = i % L, y = s[j]; s[j] = (y + s[(j + 1) % L]) * 0.5 * dec; b[i0 + i] += y * v * (1 - i / n); }
}
const scatter = (n, span, fn) => { for (let i = 0; i < n; i++) fn(Math.random() ** 1.5 * span, i); };

// ---------------- materials: how each one rings when struck
const MAT = {
  steel:    { list: [[1, 1, 1], [2.76, 0.8, 0.8], [5.4, 0.45, 0.5], [8.93, 0.22, 0.3]], len: 0.42, v: 0.55 },
  fine:     { list: [[1, 0.8, 1], [1.99, 0.35, 0.9], [2.76, 0.9, 0.9], [5.4, 0.5, 0.6], [6.7, 0.25, 0.4]], len: 0.6, v: 0.5 },              // a finer, longer-singing blade
  iron:     { list: [[1, 1, 0.8], [1.58, 0.8, 0.7], [2.24, 0.6, 0.6], [2.92, 0.6, 0.45], [4.1, 0.35, 0.35], [5.3, 0.3, 0.25], [7.1, 0.2, 0.15]], len: 0.32, v: 0.62 }, // thick plate: a clank, not a ring
  bone:     { list: [[1, 1, 1], [2.3, 0.7, 0.6], [3.9, 0.4, 0.4]], len: 0.1, v: 1.25 },
  wood:     { list: [[1, 1, 1], [2.42, 0.5, 0.6], [4.3, 0.2, 0.4]], len: 0.075, v: 0.7 },
  crystal:  { list: [[1, 0.8, 1], [2.32, 0.7, 0.8], [4.25, 0.45, 0.55], [6.63, 0.2, 0.35]], len: 0.5, v: 0.42 },
  obsidian: { list: [[1, 1, 0.7], [1.83, 0.7, 0.5], [3.4, 0.5, 0.4], [5.1, 0.3, 0.3]], len: 0.2, v: 0.6 },
  shell:    { list: [[1, 1, 1], [1.5, 0.5, 0.8], [2.6, 0.25, 0.5]], len: 0.13, v: 0.5 },                                                   // hollow and soft: mushroom, bark
  hide:     { list: [[1, 1, 1], [1.7, 0.4, 0.6]], len: 0.05, v: 0.5 },                                                                     // bare hands, leather
};
// Which note each step of a moon weapon's combo plays (a small rising phrase).
const NOTES = [1, 1.2, 1.5, 1.8];

// ---------------- elements. a = how strong, m = 'swing' | 'hit' | 'big' | 'charge'
const EL = {
  ember(b, a, m, st) {
    const big = m === 'big', d = m === 'swing' ? 0.3 : big ? 0.7 : 0.36;
    air(b, 0, d, a * 1.3, k => 220 + (big ? 700 : 520) * Math.sin(Math.PI * Math.min(1, k * 1.6 + 0.1)), bell(0.22), 0.8, 'lp');  // whoomp
    scatter(big ? 20 : m === 'swing' ? 6 : 11, d * 0.95, t => air(b, t, rnd(0.004, 0.014), a * rnd(0.5, 1.5), () => rnd(700, 2400), die(3), 1.6)); // crackle
    if (big) thud(b, 0, 110, 38, 0.5, a * 1.1);
  },
  frost(b, a, m) {
    const big = m === 'big';
    scatter(big ? 15 : m === 'swing' ? 4 : 8, big ? 0.35 : 0.15, t => modes(b, t, rnd(1500, 3400), [[1, 1, 1], [2.32, 0.4, 0.6]], rnd(0.08, 0.26), a * rnd(0.12, 0.34)));  // falling slivers
    if (m !== 'swing') scatter(big ? 16 : 7, big ? 0.12 : 0.05, t => air(b, t, rnd(0.006, 0.016), a * 1.3, () => rnd(1100, 2600), die(3), 1.4));                               // the crunch
  },
  storm(b, a, m) {
    const big = m === 'big', n = m === 'swing' ? 3 : big ? 9 : 5, h = pick([98, 110, 123]);
    if (m !== 'swing') air(b, 0, big ? 0.05 : 0.025, a * 2.4, glide(2600, 700), die(4), 0.7);                                                            // the snap
    scatter(n, big ? 0.4 : 0.16, t => { const i0 = Math.floor(t * SR), L = Math.min(b.length - i0, Math.floor(rnd(0.014, 0.05) * SR)), f = rnd(850, 1900), v = a * rnd(0.3, 0.6); // arcs: a mains-hum buzz
      for (let i = 0; i < L; i++) { const s = ((i * h * 2 / SR) % 1) * 2 - 1; b[i0 + i] += Math.tanh(s * 3) * Math.sin(TAU * f * i / SR + 3 * s) * v * Math.sin(Math.PI * i / L); } });
    if (big) { air(b, 0.03, 0.8, a * 1.6, glide(420, 70), die(3), 0.7, 'lp'); thud(b, 0, 130, 36, 0.6, a * 1.3); }                                       // thunder
  },
  venom(b, a, m) {
    const big = m === 'big', bub = big ? 12 : m === 'swing' ? 3 : 6;
    scatter(bub, big ? 0.5 : 0.2, t => { const f = rnd(240, 620); sing(b, t, rnd(0.03, 0.075), a * rnd(0.35, 0.7), k => f * (1 + 1.3 * k * k), bell(0.3)); });          // bubbles pop upward
    if (m !== 'swing') { air(b, 0, big ? 0.2 : 0.1, a * 1.1, glide(900, 260), die(4), 2.2, 'lp'); air(b, 0.03, big ? 0.5 : 0.24, a * 0.22, () => 2100, bell(0.2), 1.2); } // a wet splat, then a faint sizzle
  },
  moon(b, a, m, st) {
    const f = 392 * NOTES[st % 4], big = m === 'big', d = m === 'swing' ? 0.4 : big ? 1.1 : 0.6, e = k => Math.min(1, k * d / 0.018) * Math.exp(-4.6 * k) * (1 - k);
    [[1, 0.5], [1.004, 0.4], [1.5, 0.3], [2.003, 0.3], [3.01, 0.12]].forEach(([r, v]) => sing(b, 0, d, a * v * (m === 'swing' ? 0.55 : 0.75), () => f * r, e)); // a soft glass bell
    if (big) { thud(b, 0, 120, 49, 0.7, a); [1.2, 1.8].forEach(r => sing(b, 0.05, d, a * 0.18, () => f * r, e)); }
  },
  gale(b, a, m) {
    const d = m === 'swing' ? 0.26 : m === 'big' ? 0.65 : 0.3, f = rnd(520, 640);
    air(b, 0, d, a * 1.5, k => f * (1 + 0.9 * Math.sin(Math.PI * k)), bell(0.35), 7);                                    // wind whistling through
    sing(b, 0, d, a * 0.16, k => f * (1 + 0.9 * Math.sin(Math.PI * k)), bell(0.4)); air(b, 0, d, a * 0.8, () => 340, bell(0.3), 0.8, 'lp');
  },
  stone(b, a, m) {
    if (m === 'swing') return; const big = m === 'big';
    air(b, 0, big ? 0.16 : 0.07, a * 2, glide(1300, 260), die(5), 0.8, 'lp');
    scatter(big ? 18 : 6, big ? 0.45 : 0.16, t => modes(b, t + 0.012, rnd(420, 1500), MAT.wood.list, rnd(0.02, 0.05), a * rnd(0.2, 0.55)));      // rubble bouncing
    if (big) thud(b, 0, 95, 34, 0.55, a * 1.3);
  },
  blood(b, a, m, st) { // the Crimson Godslayer: a dark, sour chord and a heartbeat
    const d = m === 'swing' ? 0.35 : m === 'big' ? 1.1 : 0.55, e = k => Math.min(1, k * d / 0.02) * Math.exp(-4 * k) * (1 - k);
    [110, 116.6, 164.8, 220.9].forEach((f, i) => sing(b, 0, d, a * (0.34 - i * 0.05), k => f * (1 - 0.07 * k), e, 0.6));
    if (m !== 'swing') { thud(b, 0, 100, 40, 0.3, a); if (m === 'big') { thud(b, 0.24, 84, 38, 0.32, a * 0.8); } air(b, 0, 0.14, a * 1.2, glide(1000, 280), die(4), 2, 'lp'); }
  },
  holy(b, a, m, st) { // Heavenpiercer: a bright open fifth, like a choir catching the note
    const d = m === 'swing' ? 0.4 : m === 'big' ? 1.3 : 0.6, f = 523.25 * [1, 1.125, 1.25][st % 3], e = k => Math.min(1, k * d / 0.03) * Math.exp(-3.6 * k) * (1 - k);
    [[1, 0.4], [1.005, 0.3], [1.498, 0.3], [2, 0.25], [2.996, 0.1]].forEach(([r, v]) => sing(b, 0, d, a * v * 0.7, k => f * r * (1 + 0.004 * Math.sin(k * d * 34)), e));
    if (m === 'big') thud(b, 0, 130, 50, 0.5, a * 0.7);
  },
  leaf(b, a, m) { // thorns and vines: leaves rustling low, a creak of green wood
    scatter(m === 'big' ? 14 : m === 'swing' ? 5 : 8, m === 'big' ? 0.3 : 0.14, t => air(b, t, rnd(0.012, 0.03), a * 0.9, () => rnd(800, 1900), bell(0.3), 1.5));
    if (m !== 'swing') scatter(3, 0.05, t => modes(b, t, rnd(500, 900), MAT.wood.list, 0.045, a * 0.5));
  },
};

// ---------------- the weapons
// kind: how it moves and lands. s: size 0..1 (bigger = lower, longer, heavier). f: the pitch its material rings at.
const V = (kind, mat, s, f, el = null, x = {}) => ({ kind, mat, s, f, el, ...x });
const VOICE = {
  fist: V('punch', 'hide', 0.2, 210),
  sword: V('cut', 'steel', 0.4, 980), twin_blades: V('cut', 'fine', 0.3, 1240), jade_scimitar: V('cut', 'crystal', 0.38, 860, 'venom'), frostbrand: V('cut', 'crystal', 0.42, 1120, 'frost'),
  ember_saber: V('cut', 'steel', 0.42, 820, 'ember'), moonblade: V('cut', 'fine', 0.42, 784, 'moon'), ember_rime: V('cut', 'fine', 0.36, 1040, 'ember', { el2: 'frost' }),
  dagger: V('stab', 'steel', 0.12, 1700), fang_knives: V('stab', 'bone', 0.14, 1480), venom_kris: V('stab', 'steel', 0.14, 1420, 'venom'), shadow_fangs: V('stab', 'obsidian', 0.14, 940, 'moon'), thornfangs: V('stab', 'wood', 0.16, 820, 'venom', { el2: 'leaf' }),
  shield: V('bash', 'iron', 0.45, 430), tower_shield: V('bash', 'iron', 0.8, 265), storm_aegis: V('bash', 'iron', 0.55, 390, 'storm'), sun_aegis: V('bash', 'fine', 0.6, 520, 'ember'),
  greatsword: V('cut', 'steel', 0.8, 560), claymore: V('cut', 'fine', 0.86, 470), obsidian_cleaver: V('cut', 'obsidian', 0.92, 520, 'stone'), dragonfang: V('cut', 'bone', 0.95, 460, 'ember'), crimson_godslayer: V('cut', 'iron', 1, 390, 'blood'),
  hammer: V('pound', 'iron', 0.8, 340), iron_maul: V('pound', 'iron', 0.95, 250), geode_crusher: V('pound', 'crystal', 0.9, 640, 'stone'), puffcap_maul: V('pound', 'shell', 0.85, 190, 'venom', { soft: true }), thunder_hammer: V('pound', 'iron', 1, 300, 'storm'),
  bow: V('bow', 'wood', 0.25, 247), longbow: V('bow', 'wood', 0.5, 147), frost_bow: V('bow', 'crystal', 0.4, 175, 'frost'), arbalest: V('bow', 'iron', 0.7, 110, null, { crank: true }), briar_bow: V('bow', 'wood', 0.6, 196, 'leaf'),
  moonbow: V('bow', 'fine', 0.4, 196, 'moon'), storm_repeater: V('bow', 'iron', 0.45, 131, 'storm', { crank: true }), heavenpiercer: V('bow', 'fine', 0.6, 131, 'holy'),
  spear: V('stab', 'steel', 0.42, 1300), war_pike: V('stab', 'steel', 0.55, 1010), trident: V('stab', 'fine', 0.52, 1180, 'frost', { tines: 3 }), halberd: V('cut', 'iron', 0.75, 690, null, { haft: true }), antler_lance: V('stab', 'bone', 0.6, 640, null, { tines: 2 }), dragon_lance: V('stab', 'steel', 0.72, 760, 'ember'),
  gauntlets: V('punch', 'iron', 0.35, 620), iron_knuckles: V('punch', 'iron', 0.48, 480), magma_fists: V('punch', 'obsidian', 0.5, 420, 'ember'), storm_fists: V('punch', 'iron', 0.45, 540, 'storm'),
  glaive: V('disc', 'steel', 0.3, 1480), chakram: V('disc', 'fine', 0.26, 1760), gale_disc: V('disc', 'fine', 0.34, 1320, 'gale'), eclipse_disc: V('disc', 'fine', 0.4, 1175, 'moon'),
  scythe: V('cut', 'steel', 0.66, 720), bone_reaper: V('cut', 'bone', 0.68, 540), shadow_scythe: V('cut', 'obsidian', 0.7, 620, 'moon'), twin_sickles: V('cut', 'steel', 0.34, 1380, 'venom'), soul_harvester: V('cut', 'fine', 0.76, 587, 'gale'),
  flail: V('chain', 'iron', 0.65, 470), morning_star: V('chain', 'iron', 0.78, 380), venom_flail: V('chain', 'iron', 0.7, 430, 'venom'), comet_flail: V('chain', 'obsidian', 0.85, 400, 'ember'),
  // (monsters' blades, and hits that don't come from a weapon)
  foe: V('cut', 'iron', 0.55, 520), blow: V('cut', 'hide', 0.45, 180),
};
export const hasVoice = k => !!VOICE[k];
const chain = (b, t, span, n, v) => scatter(n, span, d => modes(b, t + d, rnd(1300, 2900), [[1, 1, 1], [1.6, 0.6, 0.7]], rnd(0.025, 0.07), v * rnd(0.5, 1))); // links clinking

// What a blow does to its target, by the kind of weapon.
const LAND = {
  cut(b, o, s, big) { air(b, 0, 0.05 + 0.05 * s, 1.5, glide(2300 - 900 * s, 420), k => die(3)(k) * (0.65 + 0.35 * Math.sin(k * 40)), 0.9); thud(b, 0, 250 - 110 * s, 80 - 30 * s, 0.1 + 0.13 * s, 0.6 + 0.55 * s); }, // a bite, then weight
  stab(b, o, s, big) { air(b, 0, 0.03 + 0.03 * s, 1.5, glide(1900, 480), die(4), 1.1); thud(b, 0.003, 330 - 140 * s, 110 - 30 * s, 0.07 + 0.08 * s, 0.75);
    for (let i = 1; i < (o.tines || 1); i++) modes(b, i * 0.013, o.f * (1 + i * 0.12), MAT[o.mat].list, MAT[o.mat].len * 0.4, MAT[o.mat].v * 0.5); },
  pound(b, o, s, big) { thud(b, 0, 170 - 60 * s, 42, 0.24 + 0.16 * s, 0.8); air(b, 0, 0.12, o.soft ? 1.6 : 1.3, glide(o.soft ? 520 : 1000, 150), die(4), 0.7, 'lp');
    if (o.soft) { sing(b, 0.005, 0.2, 0.55, k => 150 + 90 * Math.sin(k * 7), die(3)); air(b, 0.03, 0.35, 0.55, () => 700, bell(0.2), 0.7, 'lp'); } },                                                        // (a mushroom: boing, and a puff)
  punch(b, o, s, big) { thud(b, 0, 230 - 70 * s, 66, 0.13 + 0.05 * s, 0.75); air(b, 0, 0.04, 1.4, glide(1300, 380), die(4), 0.8, 'lp'); },
  bash(b, o, s, big) { thud(b, 0, 200 - 70 * s, 56, 0.16 + 0.1 * s, 0.6); air(b, 0, 0.05, 1, glide(1100, 300), die(4), 0.8, 'lp'); },
  disc(b, o, s, big) { air(b, 0, 0.045, 1.2, glide(2200, 700), die(4), 1.2); thud(b, 0, 300, 120, 0.07, 0.45); },
  bow(b, o, s, big) { modes(b, 0, 340 - 90 * s, MAT.wood.list, 0.09, 1); thud(b, 0, 240, 90, 0.09, 0.8); air(b, 0, 0.035, 1.1, glide(1700, 500), die(4), 1); },                                                 // an arrow thocking home
  chain(b, o, s, big) { thud(b, 0, 180 - 50 * s, 48, 0.2 + 0.1 * s, 0.7); air(b, 0, 0.07, 1.2, glide(1200, 260), die(4), 0.8, 'lp'); chain(b, 0.03, 0.14, big ? 9 : 5, 0.16); },
};
// How much of a material's ring you hear on a hit (you're hitting monsters, not anvils: short, except for big ones).
const RING = { cut: 0.8, stab: 0.7, pound: 0.8, punch: 0.7, bash: 1.1, disc: 1, bow: 0, chain: 0.75 };

// Builders: what each kind of sound is made of. [length in seconds, fill(b, voice, step)]
const BUILD = {
  swing: [0.55, (b, o, st) => swing(b, o, st, false)],
  swingBig: [0.75, (b, o, st) => swing(b, o, st, true)],
  hit: [0.7, (b, o, st) => hit(b, o, st, false)],
  hitBig: [1.2, (b, o, st) => hit(b, o, st, true)],
  smash: [1.4, (b, o, st) => { // overhead slams: the weapon, and the ground giving way
    thud(b, 0, 105, 34, 0.5, 1.1); air(b, 0, 0.45, 1.3, glide(750, 110), die(4), 0.7, 'lp'); scatter(10, 0.35, t => modes(b, 0.03 + t, rnd(350, 1000), MAT.wood.list, 0.035, rnd(0.1, 0.24)));
    hit(b, o, st, true); if (o.kind === 'chain') chain(b, 0.05, 0.3, 8, 0.14); }],
  shot: [0.7, (b, o, st) => shot(b, o, st, false)],
  shotBig: [1.3, (b, o, st) => shot(b, o, st, true)],
  guard: [0.9, (b, o) => { const m = MAT[o.mat]; modes(b, 0, o.f, m.list, m.len * 1.5, m.v * 1.6); thud(b, 0, 210, 80, 0.12, 0.9); air(b, 0, 0.03, 0.9, glide(1800, 600), die(4), 1); if (o.el) EL[o.el](b, 0.3, 'hit', 0); }],
  charge: [1.0, (b, o) => { // fully charged: the weapon itself hums, ready
    const m = MAT[o.mat], dull = m.len < 0.15; modes(b, 0, o.kind === 'bow' ? 620 : Math.max(500, dull ? o.f * 1.5 : o.f), dull ? MAT.fine.list : m.list, 0.6, 0.2, { at: 0.02, beat: 0.004 });
    sing(b, 0, 0.35, 0.22, k => 180 + 180 * k, bell(0.6)); if (o.el) EL[o.el](b, 0.5, 'swing', 2); }],
  catch: [0.35, (b, o) => { modes(b, 0.004, o.f * 1.15, MAT[o.mat].list, 0.2, 0.22); thud(b, 0, 260, 130, 0.07, 0.5); air(b, 0, 0.03, 0.6, () => 700, die(4), 0.8, 'lp'); }],
  draw: [0.9, (b, o, st) => { // putting it in your hand
    const m = MAT[o.mat], metal = m.len > 0.25; if (metal && o.kind !== 'bow') air(b, 0, 0.2, 0.35, glide(900, 2300), bell(0.7), 4);
    if (o.kind === 'chain') chain(b, 0, 0.3, 12, 0.2); if (o.kind === 'bow') string(b, 0.05, o.f, 0.4, 0.8); modes(b, metal ? 0.13 : 0.03, o.kind === 'bow' ? 340 : o.f, m.list, metal ? 0.7 : m.len, m.v); thud(b, 0.02, 190, 90, 0.09, 0.4); if (o.el) EL[o.el](b, 0.45, 'hit', 1); }],
};
function swing(b, o, st, big) {
  const s = o.s, d = (0.13 + 0.17 * s) * (big ? 1.25 : 1), f = (1050 - 700 * s) * (big ? 0.85 : 1), blade = o.kind === 'cut' || o.kind === 'stab' || o.kind === 'disc';
  const thrust = o.kind === 'stab' || o.kind === 'punch';
  air(b, 0, d, 1, k => f * (0.5 + 0.9 * Math.sin(Math.PI * (thrust ? Math.min(1, k * 1.5 + 0.15) : k)) ** 1.3), bell(thrust ? 0.3 : 0.5), 1.7);       // the air it pushes: up as it nears you, down as it passes
  air(b, 0, d, 0.7 + s * 0.5, () => 150 + 130 * (1 - s), bell(0.5), 0.8, 'lp');                                                                            // and its weight
  const m = MAT[o.mat];
  if (blade && m.len > 0.15) modes(b, d * 0.35, o.f, m.list.slice(0, 3), m.len * (big ? 0.8 : 0.45), m.v * (big ? 0.1 : 0.06), { at: d * 0.35 });             // the edge sings, faintly
  if (o.kind === 'disc') for (let i = 0; i < 4; i++) air(b, d * 0.4 + i * 0.045, 0.05, 0.5 - i * 0.1, () => f * 1.1, bell(0.5), 2);                           // spinning away: fup-fup-fup
  if (o.kind === 'chain') chain(b, 0, d, big ? 8 : 5, 0.1);
  if (o.el) EL[o.el](b, big ? 0.36 : 0.24, 'swing', st); if (o.el2) EL[o.el2](b, big ? 0.3 : 0.2, 'swing', st);
}
function hit(b, o, st, big) {
  const m = MAT[o.mat];
  LAND[o.kind](b, o, Math.min(1, o.s + (big ? 0.2 : 0)), big);
  if (RING[o.kind]) modes(b, 0, o.f * (big ? 0.92 : 1), m.list, m.len * (m.len < 0.15 ? 1 : big ? 0.95 : 0.5), m.v * RING[o.kind] * (big ? 1.15 : 1.25));
  if (o.haft) modes(b, 0.004, 300, MAT.wood.list, 0.08, 0.7); // (a long wooden handle knocks too)
  if (m.v > 0.4 && m.len > 0.15 && o.kind !== 'bow') air(b, 0, 0.007, 1.6, () => 3600 - 1400 * o.s, die(3), 0.8); // the 'tk' of a hard edge landing
  if (o.el) EL[o.el](b, big ? 0.7 : 0.5, big ? 'big' : 'hit', st); if (o.el2) EL[o.el2](b, big ? 0.6 : 0.45, big ? 'big' : 'hit', st);
}
function shot(b, o, st, big) {
  if (o.crank) { modes(b, 0, 540, MAT.iron.list, 0.07, 0.6); thud(b, 0, 210, 80, 0.1, 1); scatter(3, 0.09, t => modes(b, 0.06 + t, rnd(900, 1500), MAT.iron.list, 0.03, 0.16)); } // a crossbow's clack
  string(b, 0, o.f * (big ? 0.9 : 1), big ? 0.42 : 0.24, o.crank ? 1.6 : 3.4, 0.4); thud(b, 0, o.f * 1.4, o.f * 0.6, big ? 0.2 : 0.11, big ? 1.1 : 0.6);                         // twang and thump
  modes(b, 0.002, 460 - 260 * o.s, MAT.wood.list, 0.06, 0.4);                                                                                                                     // the limbs knock
  air(b, 0.015, big ? 0.32 : 0.17, big ? 0.7 : 0.4, k => (big ? 1000 : 1250) * (1 - 0.55 * k), bell(0.2), 2);                                                                      // the arrow leaving
  if (o.el) EL[o.el](b, big ? 0.6 : 0.7, big ? 'big' : 'swing', st);
}

// ---------------- making and playing them
const LOUD = { swing: 0.028, swingBig: 0.042, hit: 0.13, hitBig: 0.18, smash: 0.22, shot: 0.1, shotBig: 0.17, guard: 0.15, charge: 0.055, catch: 0.05, draw: 0.08 }; // how loud each kind should be (same for every weapon)
const WET = { swing: 0.05, swingBig: 0.09, hit: 0.1, hitBig: 0.2, smash: 0.26, shot: 0.1, shotBig: 0.25, guard: 0.2, charge: 0.3, catch: 0.1, draw: 0.2 };
const TAKES = { swing: 3, swingBig: 2, hit: 4, hitBig: 3, shot: 3 };
const SOON = { bow: ['shot', 'hit', 'shotBig', 'hitBig', 'charge'], disc: ['swing', 'hit', 'catch', 'swingBig', 'hitBig', 'charge'], bash: ['swing', 'hit', 'guard', 'swingBig', 'hitBig'], pound: ['swingBig', 'hitBig', 'smash', 'charge'], chain: ['swingBig', 'hitBig', 'smash', 'swing', 'hit'] };
const made = new Map(), asked = new Set();

// Loudness as you'd hear it: the loudest 50 ms, with deep bass counted less (small speakers and ears both miss it).
function loudness(b) {
  const L = Math.floor(SR * 0.05), k = 1 - Math.exp(-TAU * 180 / SR); let lp = 0, sum = 0, best = 0;
  const q = new Float32Array(b.length);
  for (let i = 0; i < b.length; i++) { lp += k * (b[i] - lp); const x = b[i] - lp * 0.8; q[i] = x * x; sum += q[i]; if (i >= L) sum -= q[i - L]; if (sum > best) best = sum; }
  return Math.sqrt(best / L);
}
// Keep the deep bass to a fair share of the sound, so you hear the metal, bone or crystal on top of the weight (on any speakers).
function balance(b, share) {
  const k = 1 - Math.exp(-TAU * 330 / SR), n = b.length, low = new Float32Array(n); let p = 0, L = 0, H = 0;
  for (let i = 0; i < n; i++) low[i] = p += k * (b[i] - p); // (filtered forwards, then backwards, so the bass lines up exactly with the sound it came from)
  p = 0; for (let i = n - 1; i >= 0; i--) { low[i] = p += k * (low[i] - p); L += p * p; const h = b[i] - p; H += h * h; }
  const g = Math.sqrt(share / (1 - share) * H / (L || 1)); if (g >= 1) return;
  for (let i = 0; i < b.length; i++) b[i] -= low[i] * (1 - g);
}
export function render(key, what, st = 0, sr = SR) { // -> samples (also used to test the sounds)
  SR = sr; const [d, fill] = BUILD[what]; let b = new Float32Array(Math.floor(d * SR)); fill(b, VOICE[key], st);
  let end = b.length; while (end > 2000 && Math.abs(b[end - 1]) < 1e-4) end--; b = b.slice(0, end); // (drop the silent tail)
  if (!what.startsWith('swing')) balance(b, VOICE[key].kind === 'pound' || what === 'smash' ? 0.46 : VOICE[key].mat === 'hide' ? 0.5 : 0.32);
  const g = LOUD[what] / (loudness(b) || 1), n = b.length, fade = Math.floor(SR * 0.03);
  for (let i = 0; i < n; i++) b[i] = Math.tanh(b[i] * g * 1.6) / 1.6 * (i > n - fade ? (n - i) / fade : 1); // (rounds off the sharpest peaks: warmer, and never harsh)
  return b;
}
function keep(ac, id, b) { const a = ac.createBuffer(1, b.length, ac.sampleRate); a.getChannelData(0).set(b); made.set(id, a); return a; }
const idOf = (key, what, st, take) => `${key}.${what}.${st}.${take}`;
const get = (ac, key, what, st, take) => made.get(idOf(key, what, st, take)) || keep(ac, idOf(key, what, st, take), render(key, what, st, ac.sampleRate));
// Get all of a weapon's sounds ready as soon as it's in your hand. A background thread does the work, so the game never hitches.
const inWorker = typeof document === 'undefined';
let worker = null, ctx = null;
if (inWorker) self.onmessage = e => { const [id, key, what, st, sr] = e.data, b = render(key, what, st, sr); self.postMessage([id, b], [b.buffer]); };
export function prepareWeapon(ac, key) {
  const o = VOICE[key]; if (!o || o.ready) return; o.ready = true; ctx = ac;
  if (!worker) try { worker = new Worker(new URL('./weapon_sfx.js', import.meta.url), { type: 'module' }); worker.onmessage = e => { if (!made.has(e.data[0])) keep(ctx, ...e.data); }; worker.onerror = () => { worker = null; }; } catch { return; } // (without it, each sound is simply made when first needed)
  for (const w of SOON[o.kind] || ['swing', 'hit', 'swingBig', 'hitBig', 'charge']) for (const st of steps(o, w)) for (let t = 0; t < takes(o, w); t++) { const id = idOf(key, w, st, t); if (!asked.has(id) && !made.has(id)) { asked.add(id); worker.postMessage([id, key, w, st, ac.sampleRate]); } }
}
const tuned = o => o.el === 'moon' || o.el === 'holy'; // (only these play a different note each step)
const steps = (o, w) => tuned(o) && !['guard', 'catch', 'draw', 'charge', 'smash'].includes(w) ? [0, 1, 2] : [0];

const takes = (o, w) => tuned(o) && steps(o, w).length > 1 ? 1 : TAKES[w] || 1;
const lastTake = {}, lastAt = {};
export function playWeapon(ac, out, key, what, step = 0) {
  step = Math.max(0, step | 0); // (-1 before your first swing)
  const o = VOICE[key] || VOICE.sword; if (!VOICE[key]) key = 'sword';
  const now = ac.currentTime, id = key + what; if (now - (lastAt[id] ?? -9) < 0.03) return; lastAt[id] = now; // (a sweep through five monsters is one sound)
  const stp = steps(o, what), st = stp[step % stp.length], n = takes(o, what);
  let t = Math.floor(Math.random() * n); if (n > 1 && t === lastTake[id]) t = (t + 1) % n;
  for (let i = 0; i < n && !made.has(idOf(key, what, st, t)); i++) t = (t + 1) % n; // (use one that's ready, if any is)
  lastTake[id] = t; // never the same take twice in a row
  const s = ac.createBufferSource(); s.buffer = get(ac, key, what, st, t);
  const sw = what.startsWith('swing'), v = tuned(o) ? 0.006 : sw ? 0.05 : 0.035;
  s.playbackRate.value = (1 + rnd(-v, v)) * (sw && !tuned(o) ? [1, 1.07, 0.97, 1.1][step % 4] : 1); // back and forth, not the same whoosh twice
  const g = out(rnd(0.9, 1.05) * (/hit|smash/.test(what) ? 1.5 : /shot|guard/.test(what) ? 1.2 : 1), WET[what] * (tuned(o) || o.el === 'frost' ? 1.8 : 1));
  if (sw && ac.createStereoPanner) { const p = ac.createStereoPanner(), d = step % 2 ? 1 : -1, L = s.buffer.duration * 0.5; p.pan.setValueAtTime(-0.3 * d, now); p.pan.linearRampToValueAtTime(0.3 * d, now + L); s.connect(p); p.connect(g); } // it crosses in front of you
  else s.connect(g);
  s.start(); prepareWeapon(ac, key);
}
