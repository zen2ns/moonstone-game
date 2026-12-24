// Music: five looping tracks, composed here as notes and played by small synthesized instruments
// (harp, guitar, flute, cello, strings, brass, choir, bells, taiko drums...). Each track is rendered once
// into an audio buffer (in the background, the first time it's needed) and then loops seamlessly:
// the reverb tail at the end is folded back into the start.
//   lobby    - the title screen: slow harp and bells over a soft pad (D minor)
//   workshop - the Workshop: a warm strummed guitar, bass, shaker and a flute tune (F major)
//   dungeon  - the crypt: a low drone, a slow cello, distant taiko and eerie bells (A phrygian)
//   hollows  - the Geode Hollows: crystal bells, a soft choir and drips over a deep drone (E dorian)
//   gloam    - the Gloamwood: a harp, a cello and a flute among old trees, a horn far away (B minor)
//   shadow   - a shadow is loose: a heartbeat, pulsing low strings and a dissonant choir (C# minor)
//   boss     - boss fights: driving taiko, a bass ostinato, brass stabs and a brass lead (E minor)
// audioTick() (called every frame from main.js) picks the track and plays your footsteps.
// N toggles the music (sfx.js toggleMusic), M mutes everything.

import { G } from './state.js';
import { audio, impulse, footstep, readyWeapon } from './sfx.js';
import { weapon } from './weapons.js';

const SR = 32000;
const hz = m => 440 * 2 ** ((m - 69) / 12);

// ---------------- instruments (they play into an OfflineAudioContext)
let NB = null; // white noise, shared by every render
function kit(c, dry, verb) {
  if (!NB) { NB = new AudioBuffer({ numberOfChannels: 1, length: SR * 2, sampleRate: SR }); const nd = NB.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; }
  const nb = NB;
  // an output with its own reverb amount
  const bus = (v, rev) => { const g = c.createGain(); g.gain.value = v; g.connect(dry); if (rev && verb) { const s = c.createGain(); s.gain.value = rev; g.connect(s); s.connect(verb); } return g; };
  const osc = (type, f, t, end, dest, det = 0) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(dest); o.start(t); o.stop(end); return o; };
  const lp = (f, q = 0.7, dest, type = 'lowpass') => { const x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; x.connect(dest); return x; };
  const amp = (dest, t, a, hold, r, v) => { const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + a + hold); g.gain.linearRampToValueAtTime(0, t + a + hold + r); g.connect(dest); return g; };
  const perc = (dest, t, a, d, v) => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d); g.connect(dest); return g; };
  const nz = (t, d, dest) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; s.connect(dest); s.start(t, Math.random()); s.stop(t + d); };
  const vib = (o, t, rate = 5, depth = 6, delay = 0.25) => { const l = c.createOscillator(), g = c.createGain(); l.frequency.value = rate; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(depth, t + delay + 0.3); l.connect(g); g.connect(o.detune); l.start(t); l.stop(t + 30); };

  const I = {
    // a soft synth pad: detuned saws through a low filter
    pad(t, notes, dur, v, { cut = 1100, a = 1.2, r = 1.6, rev = 0.5, type = 'sawtooth' } = {}) {
      const o = bus(1, rev), g = amp(o, t, a, Math.max(0, dur - a), r, v / notes.length), f = lp(cut, 0.5, g);
      for (const m of notes) for (const d of [-9, 9]) osc(type, hz(m), t, t + dur + r + 0.1, f, d);
    },
    // harp / guitar: a bright tone whose filter closes fast, plus a pick click
    pluck(t, m, v, { d = 2.2, bright = 3500, rev = 0.4, body = 'sawtooth' } = {}) {
      const o = bus(1, rev), g = perc(o, t, 0.004, d, v), f = lp(bright, 1, g);
      f.frequency.setValueAtTime(bright, t); f.frequency.exponentialRampToValueAtTime(Math.max(hz(m) * 1.2, 200), t + d * 0.35);
      osc(body, hz(m), t, t + d + 0.1, f); osc('triangle', hz(m), t, t + d + 0.1, g, 4);
      const k = perc(o, t, 0.001, 0.02, v * 0.3); nz(t, 0.03, lp(4000, 1, k, 'highpass'));
    },
    // a bell / celesta (FM)
    bell(t, m, v, { d = 2.5, ratio = 3.5, idx = 2.2, rev = 0.6 } = {}) {
      const o = bus(1, rev), g = perc(o, t, 0.002, d, v), car = osc('sine', hz(m), t, t + d + 0.1, g);
      const mod = c.createOscillator(), mg = c.createGain(); mod.frequency.value = hz(m) * ratio;
      mg.gain.setValueAtTime(hz(m) * idx, t); mg.gain.exponentialRampToValueAtTime(hz(m) * 0.05, t + d * 0.5);
      mod.connect(mg); mg.connect(car.frequency); mod.start(t); mod.stop(t + d + 0.1);
    },
    bass(t, m, dur, v, { cut = 380, rev = 0.05 } = {}) {
      const o = bus(1, rev), g = perc(o, t, 0.01, dur + 0.25, v);
      osc('sine', hz(m), t, t + dur + 0.3, g); osc('sawtooth', hz(m), t, t + dur + 0.3, lp(cut, 1, g)).detune.value = 3;
    },
    // a breathy flute with vibrato
    flute(t, m, dur, v, { rev = 0.5 } = {}) {
      const o = bus(1, rev), g = amp(o, t, 0.07, Math.max(0, dur - 0.12), 0.18, v);
      vib(osc('sine', hz(m), t, t + dur + 0.3, g), t, 5, 9); osc('triangle', hz(m) * 2, t, t + dur + 0.3, amp(g, t, 0.05, dur, 0.1, 0.06));
      const b = amp(o, t, 0.03, Math.max(0, dur - 0.1), 0.15, v * 0.25); nz(t, dur + 0.2, lp(hz(m) * 2, 3, b, 'bandpass'));
    },
    // cello / low strings: bowed saws with vibrato
    cello(t, m, dur, v, { cut = 900, a = 0.3, rev = 0.5 } = {}) {
      const o = bus(1, rev), g = amp(o, t, a, Math.max(0, dur - a), 0.6, v), f = lp(cut, 0.8, g);
      vib(osc('sawtooth', hz(m), t, t + dur + 0.7, f, -5), t, 4.6, 10, 0.4); vib(osc('sawtooth', hz(m), t, t + dur + 0.7, f, 5), t, 5.1, 10, 0.4);
    },
    // short bowed strings (ostinatos)
    stac(t, m, dur, v, { cut = 1600, rev = 0.25 } = {}) {
      const o = bus(1, rev), g = perc(o, t, 0.008, dur + 0.12, v), f = lp(cut, 0.8, g);
      osc('sawtooth', hz(m), t, t + dur + 0.2, f, -6); osc('sawtooth', hz(m), t, t + dur + 0.2, f, 6);
    },
    // brass: saws with a filter that blooms open
    brass(t, notes, dur, v, { rev = 0.35, peak = 2600 } = {}) {
      const o = bus(1, rev), g = amp(o, t, 0.05, Math.max(0, dur - 0.05), 0.25, v / notes.length), f = lp(300, 1.2, g);
      f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(peak, t + 0.08); f.frequency.exponentialRampToValueAtTime(peak * 0.45, t + 0.08 + Math.max(0.1, dur));
      for (const m of notes) { vib(osc('sawtooth', hz(m), t, t + dur + 0.4, f, -4), t, 5, 5, 0.3); osc('sawtooth', hz(m), t, t + dur + 0.4, f, 4); }
    },
    // a choir "ah": saws through vowel formants
    choir(t, notes, dur, v, { rev = 0.7, a = 0.8 } = {}) {
      const o = bus(1, rev), g = amp(o, t, a, Math.max(0, dur - a), 1.2, v / notes.length), mix = c.createGain(); mix.gain.value = 1;
      for (const [f, q, l] of [[700, 7, 1], [1150, 9, 0.6], [2700, 12, 0.25]]) { const fl = lp(f, q, amp(g, t, 0.01, dur + 2, 0.1, l), 'bandpass'); mix.connect(fl); }
      for (const m of notes) for (const d of [-12, 0, 11]) vib(osc('sawtooth', hz(m), t, t + dur + 1.4, mix, d), t, 4.8 + d / 30, 12, 0.3);
    },
    // drums
    taiko(t, v, { f = 70, d = 0.6, rev = 0.35 } = {}) {
      const o = bus(1, rev), g = perc(o, t, 0.002, d, v), s = osc('sine', f * 2.2, t, t + d + 0.1, g);
      s.frequency.setValueAtTime(f * 2.2, t); s.frequency.exponentialRampToValueAtTime(f, t + 0.06);
      const k = perc(o, t, 0.001, d * 0.4, v * 0.5); nz(t, d * 0.4, lp(900, 0.7, k));
    },
    kick(t, v) { I.taiko(t, v, { f: 52, d: 0.35, rev: 0.05 }); },
    snare(t, v, { rev = 0.25 } = {}) {
      const o = bus(1, rev), g = perc(o, t, 0.001, 0.2, v); nz(t, 0.22, lp(1800, 0.7, g, 'highpass'));
      const b = perc(o, t, 0.001, 0.1, v * 0.5); osc('triangle', 190, t, t + 0.12, b);
    },
    hat(t, v, { d = 0.05 } = {}) { const o = bus(1, 0.1), g = perc(o, t, 0.001, d, v); nz(t, d + 0.02, lp(7500, 0.7, g, 'highpass')); },
    shaker(t, v) { const o = bus(1, 0.15), g = perc(o, t, 0.02, 0.09, v); nz(t, 0.1, lp(6000, 1.5, g, 'bandpass')); },
    crash(t, v) { const o = bus(1, 0.4), g = perc(o, t, 0.001, 2.2, v); nz(t, 2.3, lp(5000, 0.5, g, 'highpass')); },
    // a reversed-cymbal swell that lands on `t`
    swell(t, dur, v) { const o = bus(1, 0.4), g = c.createGain(); g.gain.setValueAtTime(0.0001, t - dur); g.gain.exponentialRampToValueAtTime(v, t); g.gain.linearRampToValueAtTime(0, t + 0.03); g.connect(o);
      const f = lp(800, 1, g, 'highpass'); f.frequency.setValueAtTime(800, t - dur); f.frequency.exponentialRampToValueAtTime(6000, t); nz(t - dur, dur + 0.05, f); },
    // wind through the halls
    wind(t, dur, v) { const o = bus(1, 0.3), g = amp(o, t, dur * 0.45, 0, dur * 0.55, v), f = lp(500, 4, g, 'bandpass');
      f.frequency.setValueAtTime(350, t); f.frequency.linearRampToValueAtTime(900, t + dur * 0.5); f.frequency.linearRampToValueAtTime(300, t + dur); nz(t, Math.min(dur, 1.9), f); if (dur > 1.9) nz(t + 1.9, dur - 1.9, f); },
  };
  return I;
}

// ---------------- the tracks. Each score gets (I, at) where at(bar, beat) is the time in seconds.
const SONGS = {
  lobby: { bpm: 70, bars: 16, verb: 3.2, wet: 0.45, score(I, at) {
    const ch = [[50, 53, 57, 62], [46, 50, 53, 58], [45, 48, 53, 57], [48, 52, 55, 60], [50, 53, 57, 62], [43, 50, 55, 58], [46, 50, 53, 58], [45, 49, 52, 57]];
    const root = [38, 34, 41, 36, 38, 31, 34, 33];
    ch.forEach((c, i) => {
      const b = i * 2;
      I.pad(at(b, 0), c, at(2, 0), 0.22, { cut: 900 });
      I.bass(at(b, 0), root[i], at(1, 2), 0.3); I.bass(at(b + 1, 0), root[i], at(0, 3), 0.18);
      for (let k = 0; k < 16; k++) { const n = c[[0, 1, 2, 3, 2, 3, 1, 2][k % 8]] + 12 * (k % 8 >= 3 && k % 8 <= 5 ? 1 : 0) + 12;
        I.pluck(at(b, k / 2), n, (k % 4 ? 0.12 : 0.18) * (0.85 + Math.random() * 0.3), { d: 2.4, bright: 2600, rev: 0.6 }); }
    });
    for (const [b, bt, m, d] of [[0, 0, 74, 2], [0, 2, 77, 2], [1, 0, 76, 1], [1, 1, 74, 3], [2, 0, 74, 2], [2, 2, 70, 2], [3, 0, 72, 2], [3, 2, 74, 2],
      [4, 0, 72, 3], [4, 3, 69, 1], [5, 0, 72, 2], [5, 2, 77, 2], [6, 0, 76, 3], [6, 3, 74, 1], [7, 0, 72, 4], [8, 0, 81, 2], [8, 2, 77, 2], [9, 0, 76, 1], [9, 1, 77, 1], [9, 2, 74, 2],
      [10, 0, 74, 2], [10, 2, 79, 2], [11, 0, 77, 2], [11, 2, 74, 2], [12, 0, 77, 2], [12, 2, 74, 2], [13, 0, 72, 2], [13, 2, 70, 2], [14, 0, 73, 3], [14, 3, 76, 1], [15, 0, 73, 2], [15, 2, 69, 2]])
      I.bell(at(b, bt), m + 12, 0.11, { d: Math.min(4, 1.2 + d), idx: 1.6 });
  } },

  workshop: { bpm: 96, bars: 16, verb: 1.6, wet: 0.25, score(I, at) {
    const ch = [[53, 57, 60, 65], [50, 53, 57, 62], [46, 50, 53, 58], [48, 52, 55, 60]], ch2 = [[53, 57, 60, 65], [45, 52, 57, 60], [46, 50, 53, 58], [48, 52, 55, 60]];
    const roots = [41, 38, 34, 36], roots2 = [41, 33, 34, 36];
    for (let b = 0; b < 16; b++) {
      const c = (b >= 8 ? ch2 : ch)[b % 4], r = (b >= 8 ? roots2 : roots)[b % 4];
      for (const [bt, up, v] of [[0, 0, 0.16], [1.5, 1, 0.09], [2, 0, 0.13], [3, 1, 0.08], [3.5, 0, 0.1]]) // strums
        (up ? [...c].reverse() : c).forEach((m, i) => I.pluck(at(b, bt) + i * 0.014, m, v * (0.85 + Math.random() * 0.3), { d: 1.3, bright: 3200, rev: 0.2, body: 'triangle' }));
      I.bass(at(b, 0), r, at(0, 1.4), 0.38); I.bass(at(b, 2), r + (b % 2 ? 7 : 0), at(0, 1), 0.3); if (b % 4 === 3) I.bass(at(b, 3.5), r + 2, at(0, 0.4), 0.22);
      for (let k = 0; k < 8; k++) I.shaker(at(b, k / 2), k % 2 ? 0.07 : 0.035);
      I.kick(at(b, 0), 0.32); I.kick(at(b, 2.5), 0.18); I.snare(at(b, 1), 0.06); I.snare(at(b, 3), 0.07);
      if (b < 4) [0, 1, 2, 3].forEach(k => I.bell(at(b, k), c[(k + b) % 4] + 24, 0.05, { d: 1.2, ratio: 4, idx: 1 })); // a little kalimba intro
    }
    for (const [b, bt, m, d] of [[4, 0, 72, 1], [4, 1, 74, 1], [4, 2, 77, 2], [5, 0, 74, 1.5], [5, 1.5, 72, 0.5], [5, 2, 69, 2], [6, 0, 70, 1], [6, 1, 72, 1], [6, 2, 74, 1], [6, 3, 77, 1], [7, 0, 76, 3], [7, 3, 72, 1],
      [8, 0, 77, 1.5], [8, 1.5, 76, 0.5], [8, 2, 74, 1], [8, 3, 72, 1], [9, 0, 69, 2], [9, 2, 72, 2], [10, 0, 70, 1], [10, 1, 74, 1], [10, 2, 77, 1.5], [10, 3.5, 79, 0.5], [11, 0, 79, 2], [11, 2, 76, 2],
      [12, 0, 81, 2], [12, 2, 79, 1], [12, 3, 77, 1], [13, 0, 76, 1], [13, 1, 72, 1], [13, 2, 69, 2], [14, 0, 70, 1.5], [14, 1.5, 74, 0.5], [14, 2, 72, 1], [14, 3, 70, 1], [15, 0, 72, 3]])
      I.flute(at(b, bt), m, at(0, d) * 0.92, 0.13);
  } },

  dungeon: { bpm: 72, bars: 16, verb: 4, wet: 0.55, score(I, at) {
    I.pad(at(0, 0), [33, 40, 45], at(16, 0), 0.28, { cut: 420, a: 2.5, r: 2.5, rev: 0.4 }); // the drone (its tail folds into the loop)
    [[57, 60, 64], [53, 57, 60, 64], [58, 62, 65], [56, 59, 64]].forEach((c, i) => I.pad(at(i * 4, 0), c, at(4, 0), 0.1, { cut: 650, a: 2, r: 2 }));
    [45, 48, 45, 46, 41, 43, 46, 40].forEach((m, i) => I.cello(at(i * 2, 0), m, at(2, 0) - 0.3, 0.16, { cut: 750 }));
    for (let b = 0; b < 16; b++) {
      I.taiko(at(b, 0), 0.4, { f: 55, d: 1, rev: 0.6 }); I.taiko(at(b, 2.5), 0.16, { f: 62, d: 0.8, rev: 0.6 });
      if (b % 4 === 3) { I.taiko(at(b, 3), 0.25, { f: 66, d: 0.7, rev: 0.6 }); I.taiko(at(b, 3.5), 0.3, { f: 58, d: 0.9, rev: 0.6 }); }
      if (b % 2 === 0) { const mot = b % 8 < 4 ? [57, 58, 60, 58] : [57, 58, 64, 63]; mot.forEach((m, k) => I.pluck(at(b, 1 + k * 0.5), m, 0.11, { d: 2.6, bright: 1500, rev: 0.7 })); }
      if (b % 3 === 1) I.bell(at(b, 2), [82, 88, 81, 84, 82][b % 5], 0.05, { d: 4, ratio: 2.76, idx: 1.2, rev: 0.9 });
    }
    for (const b of [0, 5, 9, 13]) I.wind(at(b, 1), at(3, 0), 0.12);
  } },

  // the Geode Hollows: shimmering crystal bells over a deep drone, a soft choir, drips echoing in the dark (E dorian)
  hollows: { bpm: 80, bars: 16, verb: 4.5, wet: 0.6, score(I, at) {
    I.pad(at(0, 0), [28, 35, 40], at(16, 0), 0.26, { cut: 380, a: 2.5, r: 2.5, rev: 0.4 });
    const ch = [[52, 55, 59, 62], [50, 54, 57, 61], [48, 52, 55, 59], [50, 54, 57, 62]];
    ch.forEach((c, i) => { I.choir(at(i * 4, 0), c.slice(0, 3), at(4, 0) - 0.4, 0.13, { a: 1.6 }); I.pad(at(i * 4, 0), c, at(4, 0), 0.07, { cut: 900, a: 2, r: 2, type: 'triangle' }); });
    for (let b = 0; b < 16; b++) {
      const c = ch[Math.floor(b / 4)];
      // a glittering arpeggio of crystal bells, sparser at first
      const pat = [0, 2, 1, 3, 2, 3, 1, 2];
      for (let k = 0; k < 8; k++) if (b >= 4 || k % 2 === 0) I.bell(at(b, k / 2), c[pat[k]] + 24, (k % 4 ? 0.045 : 0.07) * (0.8 + Math.random() * 0.4), { d: 2.2, ratio: 3.01, idx: 1.4, rev: 0.8 });
      I.taiko(at(b, 0), 0.22, { f: 50, d: 1.1, rev: 0.7 }); if (b % 2) I.taiko(at(b, 2.5), 0.12, { f: 58, d: 0.8, rev: 0.7 });
      if (b >= 8) for (let k = 0; k < 4; k++) I.shaker(at(b, k + 0.5), 0.03);
      if (b % 3 === 2) I.pluck(at(b, 3.25), [88, 91, 86, 93][b % 4], 0.05, { d: 0.6, bright: 6000, rev: 0.95, body: 'sine' }); // a drip
      if (b % 2 === 0) I.bass(at(b, 0), c[0] - 24, at(1, 3), 0.22);
    }
    for (const [b, bt, m, d] of [[8, 0, 71, 2], [8, 2, 74, 2], [9, 0, 73, 3], [9, 3, 69, 1], [10, 0, 71, 2], [10, 2, 67, 2], [11, 0, 69, 4],
      [12, 0, 74, 2], [12, 2, 76, 2], [13, 0, 73, 2], [13, 2, 69, 2], [14, 0, 71, 3], [14, 3, 74, 1], [15, 0, 71, 4]])
      I.flute(at(b, bt), m, at(0, d) * 0.9, 0.08, { rev: 0.8 });
  } },

  // the Gloamwood: a slow waltzing harp under old trees, a low horn far off, a cello and a flute answering each other (B minor)
  gloam: { bpm: 84, bars: 16, verb: 4, wet: 0.5, score(I, at) {
    I.pad(at(0, 0), [35, 42, 47], at(16, 0), 0.22, { cut: 420, a: 2.5, r: 2.5, rev: 0.4 });
    const ch = [[47, 54, 59, 62], [43, 50, 55, 59], [50, 57, 62, 66], [45, 52, 57, 61], [47, 54, 59, 62], [40, 52, 55, 59], [43, 50, 59, 62], [42, 49, 54, 58]];
    ch.forEach((c, i) => {
      const b = i * 2; I.pad(at(b, 0), c.slice(1), at(2, 0), 0.09, { cut: 800, a: 1.4, r: 1.6 });
      I.cello(at(b, 0), c[0], at(2, 0) - 0.3, 0.13, { cut: 700 });
      for (let k = 0; k < 16; k++) if (![5, 7, 13].includes(k)) I.pluck(at(b, k / 2), c[[0, 1, 2, 3, 2, 3, 1, 2][k % 8]] + (k % 8 > 2 ? 12 : 0), (k % 4 ? 0.09 : 0.14) * (0.8 + Math.random() * 0.4), { d: 2.2, bright: 2200, rev: 0.6 });
      if (i % 2 === 0) I.choir(at(b + 1, 0), [c[1], c[2]], at(1, 0), 0.08, { a: 1.2 });
    });
    for (let b = 0; b < 16; b++) {
      I.taiko(at(b, 0), b < 4 ? 0.14 : 0.26, { f: 52, d: 1, rev: 0.6 }); if (b >= 4) { I.taiko(at(b, 1.5), 0.1, { f: 64, d: 0.5, rev: 0.6 }); I.taiko(at(b, 2.5), 0.15, { f: 58, d: 0.7, rev: 0.6 }); }
      if (b >= 8) for (let k = 0; k < 8; k++) I.shaker(at(b, k / 2), k % 2 ? 0.045 : 0.02);
      if (b % 4 === 1) { I.bell(at(b, 2.5), 95, 0.03, { d: 1, ratio: 2, idx: 0.6, rev: 0.9 }); I.bell(at(b, 2.75), 90, 0.03, { d: 1.2, ratio: 2, idx: 0.6, rev: 0.9 }); } // a night bird
    }
    for (const b of [0, 7, 12]) I.wind(at(b, 0), at(3, 0), 0.1);
    for (const [b, bt, m, d] of [[2, 0, 66, 2], [2, 2, 62, 1], [2, 3, 64, 1], [3, 0, 66, 4], [4, 0, 74, 2], [4, 2, 73, 1], [4, 3, 69, 1], [5, 0, 66, 3], [6, 0, 69, 2], [6, 2, 64, 2], [7, 0, 61, 3],
      [8, 0, 71, 1.5], [8, 1.5, 73, 0.5], [8, 2, 74, 2], [9, 0, 78, 2], [9, 2, 76, 1], [9, 3, 74, 1], [10, 0, 76, 2], [10, 2, 71, 2], [11, 0, 67, 3], [12, 0, 74, 1.5], [12, 1.5, 73, 0.5], [12, 2, 71, 2], [13, 0, 67, 2], [13, 2, 71, 2], [14, 0, 70, 3], [14, 3, 73, 1], [15, 0, 66, 3]])
      I.flute(at(b, bt), m, at(0, d) * 0.92, 0.1, { rev: 0.7 });
    for (const [b, m, d] of [[4, 47, 3], [8, 47, 2], [12, 43, 3]]) I.brass(at(b, 0), [m, m + 7], at(0, d), 0.12, { peak: 700 }); // a hunting horn, far away
  } },

  shadow: { bpm: 116, bars: 16, verb: 2.6, wet: 0.4, score(I, at) {
    const chords = [[61, 64, 67], [62, 65, 69], [61, 64, 68], [60, 64, 67]];
    for (let b = 0; b < 16; b++) {
      I.kick(at(b, 0), 0.34); I.kick(at(b, 0.35), 0.2); // a heartbeat
      if (b >= 4) { I.kick(at(b, 2), 0.26); I.kick(at(b, 2.35), 0.15); }
      const pat = b < 8 ? [37, 37, 38, 37] : [37, 40, 38, 43];
      for (let k = 0; k < 16; k++) I.stac(at(b, k / 4), pat[Math.floor(k / 4)] + (k % 4 === 2 ? 12 : 0), at(0, 0.18), k % 4 ? 0.1 : 0.16, { cut: 1100 });
      if (b % 2 === 0) { const c = chords[(b / 2) % 4]; I.choir(at(b, 0), b >= 8 ? c.map(m => m + 12) : c, at(2, 0) - 0.2, b >= 8 ? 0.34 : 0.26); }
      if (b % 2 === 1) I.bell(at(b, 3), b % 4 === 1 ? 85 : 86, 0.07, { d: 2.5, ratio: 1.41, idx: 3, rev: 0.8 });
      if (b >= 8) I.snare(at(b, 3.5), 0.08);
    }
    for (const b of [4, 8, 12, 16]) I.swell(at(b, 0), at(0, 2), 0.25);
    for (const b of [0, 8]) I.crash(at(b, 0), 0.18);
    for (const b of [8, 12]) { I.brass(at(b, 0), [37, 44, 49], at(1, 0), 0.4, { peak: 1600 }); I.taiko(at(b, 0), 0.3, { f: 45, d: 1.2 }); }
  } },

  boss: { bpm: 140, bars: 16, verb: 2, wet: 0.3, score(I, at) {
    const ch = [[52, 55, 59], [48, 52, 55], [50, 54, 57], [47, 51, 54]], roots = [40, 36, 38, 35];
    for (let b = 0; b < 16; b++) {
      const g = Math.floor(b / 2) % 4, c = ch[g], r = roots[g], late = b >= 8;
      [0, 0, 12, 0, 7, 0, 10, 12].forEach((o, k) => { I.stac(at(b, k / 2), r + o - 12, at(0, 0.4), k % 2 ? 0.2 : 0.28, { cut: 900, rev: 0.1 }); I.bass(at(b, k / 2), r + o - 12, at(0, 0.35), 0.2); });
      for (let k = 0; k < 16; k++) I.stac(at(b, k / 4), c[[0, 1, 2, 1][k % 4]] + 12, at(0, 0.2), 0.07, { cut: 2400 });
      I.taiko(at(b, 0), 0.7, { f: 50, d: 0.7 }); I.taiko(at(b, 1.5), 0.45, { f: 55, d: 0.6 }); I.taiko(at(b, 2), 0.6, { f: 50, d: 0.7 });
      I.snare(at(b, 1), 0.25); I.snare(at(b, 3), 0.3);
      for (let k = 0; k < 8; k++) I.hat(at(b, k / 2), k % 2 ? 0.08 : 0.05);
      if (b % 4 === 3) [3, 3.25, 3.5, 3.75].forEach((bt, i) => I.taiko(at(b, bt), 0.35 + i * 0.08, { f: 90 - i * 10, d: 0.4 }));
      if (b % 2 === 0) { I.brass(at(b, 0), c.map(m => m + (late ? 12 : 0)), at(0, 1), 0.5); I.brass(at(b, 1.5), c, at(0, 0.4), 0.35); I.brass(at(b, 2), c, at(0, 1), 0.4); I.choir(at(b, 0), c, at(2, 0) - 0.2, 0.22, { a: 0.3 }); }
      else I.brass(at(b, 3), c, at(0, 0.8), 0.35);
    }
    for (const [b, bt, m, d] of [[8, 0, 76, 2], [8, 2, 79, 2], [9, 0, 78, 1], [9, 1, 76, 1], [9, 2, 74, 2], [10, 0, 72, 3], [10, 3, 74, 1], [11, 0, 76, 4],
      [12, 0, 76, 2], [12, 2, 79, 2], [13, 0, 81, 2], [13, 2, 83, 2], [14, 0, 78, 3], [14, 3, 75, 1], [15, 0, 71, 4]]) I.brass(at(b, bt), [m], at(0, d) * 0.95, 0.22, { peak: 3200 });
    for (const b of [0, 8]) I.crash(at(b, 0), 0.22);
    I.swell(at(8, 0), at(0, 4), 0.2);
  } },
};

// Short notes (plucks, bells, bass, strings, drums) are rendered once per distinct note into a small sample and
// then reused, which makes a whole song render many times faster than building every note from oscillators.
// [which argument is the volume, how long the sample is, its default reverb]; drums and plucks get 2 takes each.
const SAMP = {
  pluck: [1, a => (a[2]?.d ?? 2.2) + 0.1, 0.4], bell: [1, a => (a[2]?.d ?? 2.5) + 0.1, 0.6], bass: [2, a => a[1] + 0.35, 0.05], stac: [2, a => a[1] + 0.25, 0.25],
  taiko: [0, a => (a[1]?.d ?? 0.6) + 0.05, 0.35], kick: [0, () => 0.4, 0.05], snare: [0, () => 0.3, 0.25], hat: [0, a => (a[1]?.d ?? 0.05) + 0.05, 0.1], shaker: [0, () => 0.15, 0.15],
};
const TAKES = ['pluck', 'taiko', 'kick', 'snare', 'hat', 'shaker'];
function sample(k, a, len) {
  const m = new OfflineAudioContext(1, Math.ceil(len * SR), SR);
  kit(m, m.destination, null)[k](0, ...a);
  return m.startRendering();
}

// Render a song into a seamlessly looping buffer.
async function render(name) {
  const s = SONGS[name], beat = 60 / s.bpm, L = s.bars * 4 * beat, TAIL = 4.5;
  const n = Math.ceil(L * SR), c = new OfflineAudioContext(2, n + Math.ceil(TAIL * SR), SR);
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 3; comp.connect(c.destination);
  const dry = c.createGain(); dry.connect(comp);
  const verb = c.createConvolver(); verb.buffer = impulse(c, s.verb, 2.6); const wet = c.createGain(); wet.gain.value = s.wet; verb.connect(wet); wet.connect(comp);
  const ev = [], I = { ...kit(c, dry, verb) };
  for (const k of Object.keys(SAMP)) I[k] = (t, ...a) => ev.push({ k, t, a });
  s.score(I, (bar, bt = 0) => (bar * 4 + bt) * beat);
  const bufs = {}, jobs = [], buses = {};
  for (const e of ev) {
    const [vi, len, rev] = SAMP[e.k], a = e.a.slice(), o = a[a.length - 1];
    e.v = a[vi]; a[vi] = 1; e.rev = o && typeof o === 'object' && o.rev != null ? o.rev : rev;
    e.key = e.k + JSON.stringify(a) + (TAKES.includes(e.k) ? '#' + (Math.random() * 2 | 0) : '');
    if (!bufs[e.key]) { const key = e.key; bufs[key] = 1; jobs.push(sample(e.k, a, len(a)).then(b => { bufs[key] = b; })); }
  }
  await Promise.all(jobs);
  const busFor = r => buses[r] || (buses[r] = (() => { const g = c.createGain(); g.connect(dry); if (r) { const x = c.createGain(); x.gain.value = r; g.connect(x); x.connect(verb); } return g; })());
  for (const e of ev) { const b = c.createBufferSource(); b.buffer = bufs[e.key]; const g = c.createGain(); g.gain.value = e.v; b.connect(g); g.connect(busFor(e.rev)); b.start(e.t); }
  const full = await c.startRendering();
  const buf = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: SR });
  let sq = 0, peak = 0;
  for (let ch = 0; ch < 2; ch++) {
    const src = full.getChannelData(ch), d = buf.getChannelData(ch);
    d.set(src.subarray(0, n));
    for (let i = n; i < src.length; i++) d[i - n] += src[i]; // the tail wraps around to the start
    for (let i = 0; i < n; i++) { sq += d[i] * d[i]; peak = Math.max(peak, Math.abs(d[i])); }
  }
  const k = Math.min(0.16 / Math.sqrt(sq / (2 * n) || 1e-9), 0.95 / (peak || 1)); // even out the tracks' loudness
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < n; i++) d[i] *= k; }
  return buf;
}

// ---------------- the player
const ready = {}, queue = [];
let rendering = false, cur = null, src = null, gain = null;
function pump() {
  if (rendering || !queue.length) return;
  const name = queue.shift(); if (ready[name]) return pump();
  rendering = true;
  render(name).then(b => { ready[name] = b; }).catch(e => console.warn('music', name, e)).finally(() => { rendering = false; pump(); });
}
function want(name) { // render what's needed now first, then the rest in the background
  if (ready[name]) return ready[name];
  const i = queue.indexOf(name); if (i > 0) queue.splice(i, 1); if (i !== 0) queue.unshift(name);
  for (const k of Object.keys(SONGS)) if (!ready[k] && !queue.includes(k)) queue.push(k);
  pump(); return null;
}
function play(name, fade) {
  const { ac, musicBus } = audio(), t = ac.currentTime;
  if (src) { const s = src; gain.gain.cancelScheduledValues(t); gain.gain.setTargetAtTime(0, t, fade / 3); setTimeout(() => { try { s.stop(); } catch (e) { /* (already) */ } }, fade * 1000 + 600); }
  cur = name; src = gain = null;
  if (!name) return;
  src = ac.createBufferSource(); src.buffer = ready[name]; src.loop = true;
  gain = ac.createGain(); gain.gain.setValueAtTime(0, t); gain.gain.setTargetAtTime(1, t, fade / 3);
  src.connect(gain); gain.connect(musicBus); src.start(t);
}

export const nowPlaying = () => cur; // (for testing)

// Which track should be playing right now.
export function musicFor() {
  if (G.state === 'title') return 'lobby';
  if (!G.depth) return 'workshop';
  if (G.enemies.some(e => e.boss && !e.dead)) return 'boss';
  if (G.enemies.some(e => e.kind === 'shadow' && !e.dead)) return 'shadow';
  return { hollows: 'hollows', gloam: 'gloam' }[G.run?.dungeon] || 'dungeon';
}

let held = null, stepD = 0, px = null, py = 0;
export function audioTick(dt) {
  const { ac } = audio(); if (!ac || ac.state !== 'running') return;
  const name = musicFor();
  if (name !== cur && want(name)) play(name, name === 'boss' || name === 'shadow' ? 1 : 2.4);
  // whatever weapon you're holding, get its sounds ready
  if (G.state === 'play') { const k = weapon()?.key; if (k && k !== held) readyWeapon(held = k); }
  // your own footsteps
  const p = G.me || G.player;
  if (G.state === 'play' && p && !p.dead && px !== null && !(p.dashT > 0) && !G.paused) {
    const d = Math.hypot(p.x - px, p.y - py);
    if (d > 0.05 && d < 20) { stepD += d; if (stepD > 17) { stepD = 0; footstep(G.depth ? 0.5 : 0.4); } } else stepD = Math.min(stepD, 12);
  }
  if (p) { px = p.x; py = p.y; }
}

// Start rendering right away (this needs no click), so the title music is ready when the sound can start.
setTimeout(() => want('lobby'), 200);
