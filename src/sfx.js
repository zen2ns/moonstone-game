// Sound effects, all synthesized (no audio files). M mutes everything, N turns the music on/off (music.js).
//
// Effects are built like real foley rather than chiptune beeps: filtered noise for air, cloth, gravel and fire,
// a falling sine for the body of an impact, clusters of inharmonic partials for metal, bells and crystals,
// little bursts of clicks for bones and debris, and a shared room reverb so everything sits in the crypt.
// Every sound varies its pitch a little each time so repeated hits don't sound copy-pasted.
// (net.js wraps every sfx.* below so the host's sounds play for everyone; keep arguments plain values.)

let ac = null, master = null, sfxBus = null, musicBus = null, verbIn = null, nbuf = null;
let muted = localStorage.getItem('moonstone-mute') === '1', musicOn = localStorage.getItem('moonstone-music') !== '0';
const VOL = 0.55, MUSIC_VOL = 0.12; // (music sits well under the sound effects)

// A room reverb tail: decaying stereo noise (also used by music.js).
export function impulse(c, secs, decay) {
  const n = Math.floor(c.sampleRate * secs), b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** decay; }
  return b;
}

export function initAudio() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor(); // glue + keeps big fights from clipping
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
    master = ac.createGain(); master.gain.value = muted ? 0 : VOL;
    master.connect(comp); comp.connect(ac.destination);
    sfxBus = ac.createGain(); sfxBus.connect(master);
    musicBus = ac.createGain(); musicBus.gain.value = musicOn ? MUSIC_VOL : 0; musicBus.connect(master);
    const verb = ac.createConvolver(); verb.buffer = impulse(ac, 1.8, 3.2);
    verbIn = ac.createGain(); const wet = ac.createGain(); wet.gain.value = 0.5;
    verbIn.connect(verb); verb.connect(wet); wet.connect(sfxBus);
  }
  if (ac.state === 'suspended') ac.resume();
}
export const audio = () => ({ ac, musicBus });

export function toggleMute() {
  muted = !muted; localStorage.setItem('moonstone-mute', muted ? '1' : '0');
  if (master) master.gain.setTargetAtTime(muted ? 0 : VOL, ac.currentTime, 0.02);
  return muted;
}
export function toggleMusic() {
  musicOn = !musicOn; localStorage.setItem('moonstone-music', musicOn ? '1' : '0');
  if (musicBus) musicBus.gain.setTargetAtTime(musicOn ? MUSIC_VOL : 0, ac.currentTime, 0.3);
  return musicOn;
}
export const isMuted = () => muted;

// ---------------- building blocks
const vary = (x, p = 0.07) => x * (1 + (Math.random() * 2 - 1) * p);
const rnd = (a, b) => a + Math.random() * (b - a);
const T = d => ac.currentTime + (d || 0);
// An output for one sound: straight to the effects bus, plus some of it into the reverb.
function out(v = 1, rev = 0.15) {
  const g = ac.createGain(); g.gain.value = v; g.connect(sfxBus);
  if (rev) { const s = ac.createGain(); s.gain.value = rev; g.connect(s); s.connect(verbIn); }
  return g;
}
function envelope(g, t, a, d, v) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.01, d));
}
// A tone: type, start/end pitch, length, volume. Used for the low "body" of impacts, bells and magic.
function tone(o, type, f, f2, d, v, { a = 0.003, delay = 0, filter } = {}) {
  const t = T(delay), s = ac.createOscillator(), g = ac.createGain();
  s.type = type; s.frequency.setValueAtTime(f, t);
  if (f2 && f2 !== f) s.frequency.exponentialRampToValueAtTime(f2, t + d);
  envelope(g, t, a, d, v);
  let n = s;
  if (filter) { const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = filter; s.connect(fl); n = fl; }
  n.connect(g); g.connect(o); s.start(t); s.stop(t + d + 0.05);
  return s;
}
// Filtered noise: air, cloth, gravel, flesh, fire. type = lowpass | highpass | bandpass, f -> f2 sweeps the filter.
function noise(o, d, v, { type = 'bandpass', f = 1000, f2, q = 1, a = 0.002, delay = 0 } = {}) {
  if (!nbuf) {
    nbuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const data = nbuf.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t = T(delay), s = ac.createBufferSource(); s.buffer = nbuf; s.loop = true;
  const fl = ac.createBiquadFilter(); fl.type = type; fl.Q.value = q;
  fl.frequency.setValueAtTime(f, t);
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + d);
  const g = ac.createGain(); envelope(g, t, a, d, v);
  s.connect(fl); fl.connect(g); g.connect(o);
  s.start(t, Math.random() * 1.4); s.stop(t + d + 0.05);
}
// Metal / glass / bells: a cluster of inharmonic partials that ring out (higher ones fade faster).
const METAL = [1, 2.76, 5.4, 8.93], BELL = [1, 2.0, 2.76, 4.07, 5.43], GLASS = [1, 2.32, 4.25, 6.63];
function ring(o, f, d, v, { ratios = METAL, delay = 0, a = 0.001 } = {}) {
  ratios.forEach((r, i) => { if (f * r < 15000) tone(o, 'sine', f * r, f * r * 0.998, d / (1 + i * 0.55), v / (1 + i * 0.8), { a, delay }); });
}
// Many tiny clicks: bones rattling, debris, fire crackle, sparks.
function clicks(o, n, span, v, { f = 2500, spread = 0.5, q = 6, delay = 0, d = 0.03 } = {}) {
  for (let i = 0; i < n; i++) noise(o, d * rnd(0.6, 1.4), v * rnd(0.5, 1), { f: f * rnd(1 - spread, 1 + spread), q, delay: delay + Math.random() * span });
}
// The body of an impact: a falling sine thump with a little crunch.
function thump(o, f, d, v, delay = 0) { tone(o, 'sine', f, f * 0.38, d, v, { delay }); tone(o, 'triangle', f * 1.5, f * 0.5, d * 0.5, v * 0.3, { delay }); }
// Grit: soft-clips what goes through it, for the crunch of a solid hit.
let crushCurve = null;
function grit(o, drive = 4) {
  if (!crushCurve) { crushCurve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; crushCurve[i] = Math.tanh(x * drive); } }
  const w = ac.createWaveShaper(); w.curve = crushCurve; w.oversample = '2x'; w.connect(o); return w;
}
// Don't stack the same sound many times in one instant (big AoE hits, many arrows).
const last = {};
const busy = (name, ms) => { const n = performance.now(); if (n - (last[name] || 0) < ms) return true; last[name] = n; return false; };
const ok = () => !!ac && ac.state === 'running';

const BONES = ['skeleton', 'archer', 'bulwark', 'priest', 'revenant', 'warden', 'hound', 'stagknight'];
const GOO = ['slime', 'slimelet', 'lurker', 'gloomcap', 'sower', 'seedling', 'sapling'];
const SPIRIT = ['ghost', 'wraith', 'banshee', 'shadow'];
const HEAVY = ['brute', 'gargoyle', 'mimic', 'golem', 'thrall', 'mosshulk', 'bushling', 'heartwood', 'heartroot', 'elderstag', 'briarwitch'];
const CRYSTAL = ['shardling', 'geode', 'wisp', 'sentinel', 'prismknight', 'glintmoth', 'prismheart', 'prism'];

export const sfx = {
  // ---- weapons and combat
  // A weapon swing: a tight, fast-falling "swish" (the dash is a wide rising rush, so they never sound alike),
  // with a thin steely edge on top and some weight underneath. Big swings are slower, lower and heavier.
  swing: big => { if (!ok() || busy('swing', 30)) return; const o = out(1, 0.1);
    if (big) {
      noise(o, 0.2, 0.45, { f: vary(5200), f2: vary(1500), q: 3, a: 0.04 });
      noise(o, 0.16, 0.2, { type: 'highpass', f: 7500, f2: 4000, a: 0.03 });
      tone(o, 'sine', vary(330), 160, 0.15, 0.08, { a: 0.03 });
    } else {
      noise(o, 0.09, 0.42, { f: vary(7000), f2: vary(2400), q: 3.5, a: 0.015 });
      noise(o, 0.07, 0.16, { type: 'highpass', f: 9000, f2: 5500, a: 0.01 });
    } },
  // A weapon connecting: a sharp crack, a gritty slicing thwack, and a deep punch you feel. Big hits add a sub-boom,
  // more crunch and flying debris.
  hit: big => { if (!ok() || busy('hit', 28)) return; const o = out(1, big ? 0.18 : 0.1), g = grit(o, big ? 5 : 3.5);
    noise(o, 0.012, big ? 0.6 : 0.5, { type: 'highpass', f: 4500 });                                          // the crack
    noise(g, big ? 0.1 : 0.07, big ? 0.5 : 0.42, { f: vary(big ? 2600 : 3300), f2: big ? 1000 : 1300, q: 1.4 }); // the slice
    ring(o, vary(big ? 1900 : 2500), big ? 0.18 : 0.12, big ? 0.06 : 0.05, { ratios: [1, 2.76] });              // steel biting
    tone(g, 'sine', vary(big ? 300 : 420), big ? 120 : 180, big ? 0.09 : 0.05, big ? 0.32 : 0.22);            // a light punch (no big thud)
    if (big) clicks(o, 5, 0.08, 0.14, { f: 3200 }); },
  kill: kind => { if (!ok() || busy('kill', 40)) return; const o = out(1, 0.25);
    if (CRYSTAL.includes(kind)) { ring(o, vary(2900), 0.35, 0.1, { ratios: [1, 2.41, 3.93] }); clicks(o, 12, 0.3, 0.22, { f: 5200, q: 6, d: 0.03 }); noise(o, 0.16, 0.3, { type: 'highpass', f: 3800 }); thump(o, vary(200), 0.08, 0.12); }
    else if (BONES.includes(kind)) { clicks(o, 9, 0.28, 0.3, { f: 2600, q: 9, d: 0.04 }); thump(o, vary(240), 0.1, 0.18); noise(o, 0.12, 0.25, { f: 900, q: 2 }); }
    else if (GOO.includes(kind)) { noise(o, 0.3, 0.55, { type: 'lowpass', f: 1800, f2: 220, q: 9 }); tone(o, 'sine', vary(320), 90, 0.2, 0.3); noise(o, 0.12, 0.25, { type: 'lowpass', f: 700, q: 6, delay: 0.1 }); }
    else if (SPIRIT.includes(kind)) { tone(o, 'sine', vary(780), 230, 0.7, 0.14, { a: 0.03 }); tone(o, 'sine', vary(790), 236, 0.7, 0.12, { a: 0.03 }); noise(o, 0.6, 0.25, { f: 1500, f2: 350, q: 2, a: 0.05 }); }
    else if (HEAVY.includes(kind)) { thump(o, vary(120), 0.3, 0.45); noise(o, 0.45, 0.5, { type: 'lowpass', f: 1000, f2: 140 }); clicks(o, 8, 0.35, 0.18, { f: 1400, delay: 0.05 }); }
    else { noise(o, 0.16, 0.45, { f: vary(1300), f2: 450, q: 2 }); tone(o, 'sine', vary(380), 140, 0.12, 0.25); noise(o, 0.08, 0.2, { type: 'lowpass', f: 600, delay: 0.06 }); } },
  breakProp: kind => { if (!ok() || busy('prop', 40)) return; const o = out(1, 0.15);
    if (kind === 'urn') { ring(o, vary(1900), 0.25, 0.12, { ratios: GLASS }); clicks(o, 10, 0.25, 0.22, { f: 4200, q: 4 }); noise(o, 0.2, 0.3, { type: 'highpass', f: 2500 }); }
    else if (kind === 'crack') { thump(o, 70, 0.5, 0.8); noise(o, 0.6, 0.55, { type: 'lowpass', f: 900, f2: 120 }); clicks(o, 14, 0.5, 0.2, { f: 1500 }); }
    else { noise(o, 0.1, 0.5, { f: vary(1100), q: 3 }); clicks(o, 7, 0.18, 0.3, { f: 1200, q: 5 }); thump(o, 160, 0.1, 0.35); } }, // wood
  block: () => { if (!ok() || busy('block', 35)) return; const o = out(1, 0.2);
    ring(o, vary(560), 0.35, 0.2); noise(o, 0.05, 0.35, { f: 3200, q: 2 }); thump(o, 220, 0.06, 0.3); },
  parry: () => { if (!ok()) return; const o = out(1, 0.45);
    ring(o, vary(1250, 0.03), 1.1, 0.32); ring(o, vary(1880, 0.03), 0.8, 0.18, { delay: 0.01 }); noise(o, 0.1, 0.45, { type: 'highpass', f: 5000 }); thump(o, 300, 0.08, 0.3); },
  guardBreak: () => { if (!ok()) return; const o = out(1, 0.3);
    thump(o, 120, 0.35, 0.8); noise(o, 0.4, 0.6, { type: 'lowpass', f: 1600, f2: 180 }); ring(o, 310, 0.4, 0.18); ring(o, 333, 0.35, 0.12); clicks(o, 6, 0.2, 0.2, { f: 2000 }); },
  hurt: () => { if (!ok() || busy('hurt', 60)) return; const o = out(1, 0.12);
    thump(o, vary(170), 0.16, 0.65); noise(o, 0.16, 0.5, { type: 'lowpass', f: 2000, f2: 300 });
    tone(o, 'sawtooth', vary(210), 140, 0.14, 0.09, { a: 0.01, filter: 700 }); }, // (a grunt)
  dash: () => { if (!ok() || busy('dash', 40)) return; const o = out(1, 0.1);
    noise(o, 0.24, 0.45, { f: vary(450), f2: vary(2300), q: 1.2, a: 0.03 }); noise(o, 0.12, 0.15, { type: 'lowpass', f: 500, delay: 0.02 }); },
  skid: () => { if (!ok() || busy('skid', 80)) return; const o = out(1, 0.05);
    noise(o, 0.14, 0.2, { type: 'lowpass', f: 1300, f2: 400 }); clicks(o, 4, 0.1, 0.08, { f: 1800 }); },
  telegraph: () => { if (!ok() || busy('tele', 70)) return; const o = out(1, 0.1); // a monster winds up: a sharp intake of air and a glint
    noise(o, 0.2, 0.22, { f: 600, f2: 2000, q: 2, a: 0.16 }); ring(o, vary(2400), 0.2, 0.04, { delay: 0.12 }); },
  shoot: () => { if (!ok() || busy('shoot', 45)) return; const o = out(1, 0.15);
    noise(o, 0.14, 0.28, { f: vary(1600), f2: 600, q: 2 }); tone(o, 'sine', vary(520), 240, 0.12, 0.1); },
  bow: power => { if (!ok() || busy('bow', 40)) return; const o = out(1, 0.1);
    tone(o, 'triangle', vary(power ? 170 : 230), power ? 150 : 210, power ? 0.25 : 0.15, power ? 0.25 : 0.16, { filter: 1500 }); // the string
    noise(o, power ? 0.22 : 0.13, power ? 0.4 : 0.25, { f: 2600, f2: 1100, q: 1.5, a: 0.02 }); if (power) thump(o, 140, 0.1, 0.3); },
  bruteWind: () => { if (!ok() || busy('growl', 120)) return; const o = out(1, 0.3); // a big monster growls / gathers itself
    [70, 73.5, 105].forEach(f => tone(o, 'sawtooth', vary(f), f * 1.5, 0.8, 0.12, { a: 0.3, filter: 480 })); noise(o, 0.8, 0.25, { type: 'lowpass', f: 320, a: 0.3 }); },
  slam: () => { if (!ok() || busy('slam', 50)) return; const o = out(1, 0.3);
    thump(o, vary(95), 0.55, 1); noise(o, 0.55, 0.6, { type: 'lowpass', f: 1100, f2: 120 }); clicks(o, 10, 0.4, 0.16, { f: 1400, delay: 0.04 }); },
  boom: () => { if (!ok() || busy('boom', 60)) return; const o = out(1, 0.35);
    thump(o, vary(70), 0.7, 1); noise(o, 0.8, 0.8, { type: 'lowpass', f: 2600, f2: 90 }); clicks(o, 12, 0.6, 0.14, { f: 1600, delay: 0.05 }); },
  rumble: () => { if (!ok() || busy('rumble', 80)) return; const o = out(1, 0.2);
    noise(o, 0.7, 0.6, { type: 'lowpass', f: 260, a: 0.12 }); thump(o, 60, 0.5, 0.5); clicks(o, 6, 0.5, 0.12, { f: 900 }); },
  death: () => { if (!ok()) return; const o = out(1, 0.6);
    thump(o, 100, 1.3, 1); noise(o, 1.3, 0.5, { type: 'lowpass', f: 2000, f2: 90 }); tone(o, 'sine', 110, 52, 2, 0.3, { a: 0.05 }); ring(o, 220, 3, 0.18, { ratios: BELL, delay: 0.1 }); },
  // ---- elements and magic
  fire: () => { if (!ok() || busy('fire', 60)) return; const o = out(1, 0.2);
    noise(o, 0.5, 0.55, { f: 400, f2: 1300, q: 0.8, a: 0.05 }); clicks(o, 10, 0.45, 0.14, { f: 3000, spread: 0.6, q: 3 }); thump(o, 80, 0.3, 0.3); },
  ice: () => { if (!ok() || busy('ice', 60)) return; const o = out(1, 0.35);
    ring(o, vary(2600), 0.35, 0.12, { ratios: GLASS }); noise(o, 0.16, 0.3, { type: 'highpass', f: 6000 }); clicks(o, 6, 0.15, 0.15, { f: 5000, q: 4 }); },
  // Lightning: a tearing crack, an electric fizz, then thunder that rolls away. big = a full thunderbolt from the sky.
  zap: big => { if (!ok() || busy(big ? 'bolt' : 'zap', big ? 120 : 70)) return; const o = out(1, big ? 0.55 : 0.3), g = grit(o, 5);
    noise(o, 0.03, big ? 0.75 : 0.55, { type: 'highpass', f: 1800 });                                     // the crack
    noise(g, big ? 0.12 : 0.08, big ? 0.5 : 0.35, { f: 2600, f2: 900, q: 0.7 });                                  // tearing air
    for (let i = 0; i < (big ? 6 : 4); i++) noise(o, 0.035, 0.12, { f: rnd(3000, 5500), q: 0.8, delay: 0.02 + i * rnd(0.018, 0.03) }); // fizz
    noise(o, big ? 1.6 : 0.6, big ? 0.7 : 0.4, { type: 'lowpass', f: big ? 500 : 650, f2: 70, a: 0.04 });   // the thunder...
    if (big) { noise(o, 1.6, 0.55, { type: 'lowpass', f: 280, f2: 60, a: 0.25, delay: 0.3 }); noise(o, 1.2, 0.35, { type: 'lowpass', f: 220, f2: 50, a: 0.3, delay: 0.85 }); tone(o, 'sine', 62, 32, 1.4, 0.45, { a: 0.03 }); } // ...rolling away
    else tone(o, 'sine', 80, 40, 0.45, 0.25, { a: 0.02 }); },
  whoosh: () => { if (!ok() || busy('whoosh', 50)) return; const o = out(1, 0.2);
    noise(o, 0.4, 0.5, { f: 300, f2: 1800, q: 1, a: 0.12 }); noise(o, 0.3, 0.2, { f: 900, f2: 3200, q: 2, a: 0.1, delay: 0.04 }); },
  bubble: () => { if (!ok() || busy('bubble', 60)) return; const o = out(1, 0.2);
    for (let i = 0; i < 3; i++) tone(o, 'sine', rnd(350, 500), rnd(800, 1100), 0.06, 0.13, { delay: i * rnd(0.04, 0.08) }); noise(o, 0.25, 0.1, { type: 'lowpass', f: 600 }); },
  runeCast: t => { if (!ok() || busy('cast', 40)) return; const o = out(1, 0.3);
    noise(o, 0.24 + t * 0.06, 0.2 + t * 0.05, { f: 500, f2: 2000, q: 1.5, a: 0.08 }); tone(o, 'sine', 150 - t * 22, 38, 0.14 + t * 0.06, 0.25 + t * 0.08);
    ring(o, 1100 + t * 150, 0.35, 0.05, { ratios: BELL }); if (t >= 2) noise(o, 0.12 + t * 0.05, 0.15 + t * 0.06, { type: 'lowpass', f: 700, f2: 90 }); },
  runeHit: t => { if (!ok() || busy('runeHit', 70)) return; const o = out(1, 0.2);
    thump(o, 120 - t * 15, 0.12 + t * 0.05, 0.35 + t * 0.12); noise(o, 0.08, 0.15 + t * 0.05, { type: 'lowpass', f: 1600, f2: 300 }); },
  // ---- magic sparkle and the moon
  crystal: () => { if (!ok() || busy('crystal', 50)) return; const o = out(1, 0.5);
    ring(o, vary(1500, 0.03), 0.6, 0.1, { ratios: BELL }); ring(o, vary(2250, 0.03), 0.5, 0.07, { ratios: BELL, delay: 0.05 }); },
  chime: () => { if (!ok() || busy('chime', 50)) return; const o = out(1, 0.5);
    ring(o, 1320, 0.9, 0.11, { ratios: BELL }); ring(o, 1980, 0.8, 0.07, { ratios: BELL, delay: 0.06 }); },
  chargeFull: () => { if (!ok() || busy('charge', 60)) return; const o = out(1, 0.4);
    ring(o, 1800, 0.45, 0.12, { ratios: GLASS }); ring(o, 2700, 0.4, 0.07, { ratios: GLASS, delay: 0.04 }); },
  surge: () => { if (!ok()) return; const o = out(1, 0.5); // Moon Surge: a deep violet bloom
    thump(o, 70, 0.9, 0.9); noise(o, 0.9, 0.5, { f: 300, f2: 2400, q: 1, a: 0.25 });
    [220, 277, 330, 415].forEach((f, i) => tone(o, 'sawtooth', f, f * 1.01, 1.6, 0.05, { a: 0.2, delay: i * 0.03, filter: 1400 })); ring(o, 880, 1.6, 0.08, { ratios: BELL, delay: 0.2 }); },
  devour: () => { if (!ok()) return; const o = out(1, 0.35); // gulping down moon-touched remains
    noise(o, 0.35, 0.5, { type: 'lowpass', f: 1400, f2: 250, q: 8 }); tone(o, 'sine', 300, 90, 0.3, 0.3); tone(o, 'sine', 150, 300, 0.5, 0.15, { delay: 0.2, a: 0.1 });
    ring(o, 990, 0.9, 0.06, { ratios: BELL, delay: 0.25 }); },
  shadowRise: () => { if (!ok()) return; const o = out(1, 0.7); // your shadow tears loose
    noise(o, 1.6, 0.5, { type: 'highpass', f: 600, f2: 4000, a: 1.4 }); // a reversed swell
    [55, 58.3, 82.4].forEach(f => tone(o, 'sawtooth', f, f * 0.94, 2.4, 0.14, { a: 1.2, filter: 600 }));
    thump(o, 60, 1.2, 1, 1.45); noise(o, 1.4, 0.55, { type: 'lowpass', f: 1800, f2: 100, delay: 1.45 }); ring(o, 311, 3, 0.15, { ratios: BELL, delay: 1.45 }); ring(o, 440, 3, 0.12, { ratios: BELL, delay: 1.47 }); },
  roar: () => { if (!ok() || busy('roar', 600)) return; const o = out(1, 0.6); // a boss wakes
    [62, 65.5, 93, 124].forEach(f => tone(o, 'sawtooth', f * 1.4, f, 1.6, 0.16, { a: 0.15, filter: 900 }));
    noise(o, 1.5, 0.6, { f: 700, f2: 250, q: 1.5, a: 0.15 }); thump(o, 55, 1.2, 0.8); clicks(o, 14, 1, 0.12, { f: 1200, delay: 0.2 }); },
  bossDie: () => { if (!ok()) return; const o = out(1, 0.7);
    thump(o, 60, 1.6, 1); noise(o, 1.8, 0.7, { type: 'lowpass', f: 2500, f2: 70 }); clicks(o, 24, 1.4, 0.15, { f: 1400 });
    [262, 330, 392, 523].forEach((f, i) => ring(o, f, 3, 0.09, { ratios: BELL, delay: 0.6 + i * 0.12 })); },
  portal: () => { if (!ok() || busy('portal', 300)) return; const o = out(1, 0.6);
    noise(o, 1, 0.4, { f: 300, f2: 3000, q: 3, a: 0.4 }); [440, 554, 659, 880].forEach((f, i) => ring(o, f, 1.4, 0.06, { ratios: BELL, delay: 0.1 + i * 0.09 })); },
  // ---- the world
  pickup: () => { if (!ok() || busy('pickup', 35)) return; const o = out(1, 0.25); ring(o, vary(2200, 0.05), 0.14, 0.06, { ratios: GLASS }); noise(o, 0.03, 0.08, { type: 'highpass', f: 5000 }); },
  coin: () => { if (!ok() || busy('coin', 45)) return; const o = out(1, 0.25);
    const f = vary(2900, 0.04); ring(o, f, 0.3, 0.09); ring(o, f * 1.19, 0.35, 0.07, { delay: 0.055 }); },
  buy: () => { if (!ok()) return; const o = out(1, 0.25); for (let i = 0; i < 5; i++) ring(o, vary(2700, 0.08), 0.3, 0.07, { delay: i * rnd(0.04, 0.07) }); noise(o, 0.2, 0.1, { type: 'highpass', f: 4000 }); },
  heal: () => { if (!ok() || busy('heal', 80)) return; const o = out(1, 0.5);
    [660, 830, 990].forEach((f, i) => ring(o, f, 0.8, 0.06, { ratios: BELL, delay: i * 0.07 })); tone(o, 'sine', 330, 495, 0.6, 0.08, { a: 0.2 }); },
  item: () => { if (!ok()) return; const o = out(1, 0.5); [784, 988, 1175, 1568].forEach((f, i) => ring(o, f, 0.9, 0.08, { ratios: BELL, delay: i * 0.08 })); },
  spawn: () => { if (!ok() || busy('spawn', 120)) return; const o = out(0.5, 0.3); // a soft magical puff (no low thump)
    noise(o, 0.3, 0.18, { f: 900, f2: 2200, q: 1.5, a: 0.08 }); ring(o, vary(1500), 0.3, 0.03, { ratios: [1, 2.0, 2.76] }); },
  wave: () => { if (!ok()) return; const o = out(1, 0.5); ring(o, 160, 2, 0.3, { ratios: [1, 1.48, 2.1, 2.9, 3.6] }); thump(o, 90, 0.5, 0.5); }, // a gong
  clear: () => { if (!ok()) return; const o = out(1, 0.5); [523, 659, 784, 1046].forEach((f, i) => ring(o, f, 1.2, 0.09, { ratios: BELL, delay: i * 0.1 })); },
  chest: () => { if (!ok()) return; const o = out(1, 0.35);
    tone(o, 'sawtooth', 95, 70, 0.35, 0.07, { filter: 900, a: 0.05 }); noise(o, 0.35, 0.15, { f: 900, q: 8, a: 0.05 }); // the creak
    noise(o, 0.04, 0.3, { f: 2200, q: 3, delay: 0.32 }); thump(o, 140, 0.1, 0.3, 0.32); // the lid thunks
    [1568, 1976, 2349, 3136].forEach((f, i) => ring(o, f, 0.6, 0.05, { ratios: BELL, delay: 0.38 + i * 0.06 })); },
  door: () => { if (!ok() || busy('door', 300)) return; const o = out(0.55, 0.3); // iron bars dropping shut: a light metal clank, no big thud
    ring(o, vary(640), 0.35, 0.09); ring(o, vary(910), 0.3, 0.06, { delay: 0.05 }); noise(o, 0.06, 0.12, { f: 2600, q: 2 }); noise(o, 0.05, 0.08, { f: 2200, q: 2, delay: 0.06 }); },
  fizzle: () => { if (!ok() || busy('fizzle', 90)) return; const o = out(1, 0.05);
    noise(o, 0.12, 0.25, { type: 'lowpass', f: 900, f2: 200 }); tone(o, 'sine', 180, 120, 0.1, 0.12); },
  // ---- menus (these may stay simple)
  click: () => { if (!ok() || busy('click', 30)) return; const o = out(1, 0); noise(o, 0.015, 0.2, { type: 'highpass', f: 4000 }); tone(o, 'sine', 1300, 1100, 0.03, 0.05); },
  open: () => { if (!ok() || busy('open', 80)) return; const o = out(1, 0.2); noise(o, 0.18, 0.25, { f: 600, f2: 2400, q: 1, a: 0.06 }); thump(o, 180, 0.08, 0.2); }, // a bag / book opening
  close: () => { if (!ok() || busy('open', 80)) return; const o = out(1, 0.2); noise(o, 0.14, 0.22, { f: 2200, f2: 600, q: 1, a: 0.02 }); thump(o, 150, 0.08, 0.25, 0.08); },
  equip: kind => { if (!ok()) return; const o = out(1, 0.2);
    if (kind === 'armor') { ring(o, vary(420), 0.3, 0.14); noise(o, 0.12, 0.2, { f: 1500, q: 2 }); }
    else if (kind === 'weapon') { noise(o, 0.25, 0.3, { type: 'highpass', f: 3000, f2: 6000, a: 0.08 }); ring(o, vary(1600), 0.5, 0.08, { delay: 0.18 }); } // a blade drawn
    else { noise(o, 0.1, 0.2, { f: 1200, q: 2 }); ring(o, 2200, 0.3, 0.05, { ratios: GLASS }); } },
};

// Menu sounds only you should hear (not sent to the rest of the party).
export const uiSfx = (n, ...a) => (sfx[n].raw || sfx[n])(...a);

// Footsteps: local only (every knight hears just their own), called from music.js.
let stepAlt = 0;
export function footstep(v = 1) {
  if (!ok()) return;
  const o = out(v, 0.05); stepAlt ^= 1;
  noise(o, 0.05, 0.18, { type: 'lowpass', f: vary(stepAlt ? 900 : 750, 0.1), q: 1.2 });
  thump(o, vary(stepAlt ? 95 : 85), 0.06, 0.16);
  if (Math.random() < 0.3) clicks(o, 2, 0.04, 0.04, { f: 2200 }); // a bit of grit
}
