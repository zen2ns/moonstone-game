// Tiny synthesized sound effects (no audio files needed). M toggles mute.

let ac = null, master = null, muted = false, nbuf = null;
const VOL = 0.35;

export function initAudio() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain();
    master.gain.value = muted ? 0 : VOL;
    master.connect(ac.destination);
  }
  if (ac.state === 'suspended') ac.resume();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : VOL;
  return muted;
}

function tone(f, f2, d, type = 'square', v = 0.2, delay = 0) {
  if (!ac) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2 && f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + d + 0.02);
}

function noise(d, f, f2, v = 0.2, q = 1.5, delay = 0) {
  if (!ac) return;
  if (!nbuf) {
    nbuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
    const data = nbuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t = ac.currentTime + delay;
  const s = ac.createBufferSource(); s.buffer = nbuf;
  const fl = ac.createBiquadFilter(); fl.type = 'bandpass'; fl.Q.value = q;
  fl.frequency.setValueAtTime(f, t);
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + d);
  const g = ac.createGain();
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + d);
  s.connect(fl); fl.connect(g); g.connect(master);
  s.start(t); s.stop(t + d + 0.02);
}

export const sfx = {
  swing: big => noise(big ? 0.2 : 0.1, big ? 2200 : 2800, big ? 400 : 900, big ? 0.45 : 0.3, 1),
  hit: big => { tone(big ? 150 : 210, 50, big ? 0.16 : 0.08, 'square', 0.18); noise(0.07, 1800, 500, 0.35, 1); },
  kill: () => { tone(600, 1200, 0.08, 'triangle', 0.14); tone(900, 1800, 0.1, 'triangle', 0.1, 0.05); noise(0.18, 3000, 900, 0.22, 2); },
  block: () => { tone(330, 250, 0.07, 'square', 0.12); noise(0.06, 4200, 2000, 0.25, 3); },
  parry: () => { tone(1250, 1250, 0.2, 'triangle', 0.2); tone(1880, 1880, 0.3, 'sine', 0.15, 0.02); noise(0.1, 6500, 3000, 0.3, 4); },
  guardBreak: () => { tone(180, 55, 0.3, 'sawtooth', 0.18); noise(0.2, 900, 200, 0.3, 1); },
  hurt: () => { tone(300, 80, 0.22, 'sawtooth', 0.2); noise(0.14, 1200, 300, 0.3, 1); },
  dash: () => { noise(0.2, 500, 3800, 0.32, 0.9); tone(180, 90, 0.1, 'sine', 0.22); },
  skid: () => noise(0.1, 1600, 600, 0.12, 1.2),
  telegraph: () => tone(520, 760, 0.07, 'square', 0.05),
  shoot: () => tone(950, 380, 0.12, 'triangle', 0.09),
  bruteWind: () => tone(70, 140, 0.7, 'sawtooth', 0.07),
  slam: () => { tone(95, 38, 0.4, 'sine', 0.5); noise(0.35, 500, 90, 0.45, 0.7); },
  pickup: () => tone(1400, 2100, 0.05, 'triangle', 0.07),
  spawn: () => tone(200, 520, 0.16, 'sine', 0.06),
  wave: () => { tone(400, 400, 0.1, 'square', 0.07); tone(600, 600, 0.16, 'square', 0.07, 0.1); },
  clear: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.2, 'square', 0.07, i * 0.09)),
  chest: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, f, 0.14, 'triangle', 0.1, i * 0.06)),
  death: () => { tone(420, 45, 0.9, 'sawtooth', 0.2); noise(0.6, 2200, 150, 0.35, 1); },
  crystal: () => { tone(1000, 1600, 0.09, 'sine', 0.1); tone(1500, 2400, 0.12, 'sine', 0.06, 0.04); },
  bow: power => { tone(power ? 300 : 520, power ? 140 : 260, power ? 0.18 : 0.09, 'triangle', power ? 0.18 : 0.1); noise(power ? 0.16 : 0.07, 3000, 1200, power ? 0.25 : 0.12, 2); },
  chargeFull: () => { tone(1400, 1400, 0.08, 'square', 0.06); tone(2100, 2100, 0.12, 'sine', 0.08, 0.05); },
  fire: () => { noise(0.35, 900, 200, 0.4, 0.8); tone(160, 60, 0.3, 'sawtooth', 0.12); },
  ice: () => { tone(1800, 2600, 0.12, 'triangle', 0.1); noise(0.15, 7000, 4000, 0.2, 3); },
  zap: () => { noise(0.18, 5000, 1500, 0.4, 0.6); tone(90, 60, 0.15, 'square', 0.12); },
  whoosh: () => { noise(0.25, 600, 3000, 0.4, 0.8); tone(200, 120, 0.2, 'sine', 0.15); },
  chime: () => { tone(1320, 1320, 0.25, 'sine', 0.12); tone(1980, 1980, 0.3, 'sine', 0.08, 0.05); },
  boom: () => { tone(110, 40, 0.35, 'sine', 0.45); noise(0.3, 1200, 120, 0.45, 0.7); },
  bubble: () => { tone(300, 600, 0.1, 'sine', 0.1); tone(250, 500, 0.1, 'sine', 0.08, 0.08); },
  rumble: () => { tone(70, 40, 0.3, 'sawtooth', 0.15); noise(0.25, 400, 100, 0.35, 0.8); },
  // rune weight: a low thud under each cast, deeper and longer at higher tiers
  runeCast: t => { tone(150 - t * 22, 38, 0.14 + t * 0.06, 'sine', 0.22 + t * 0.08); if (t >= 2) noise(0.12 + t * 0.05, 700, 90, 0.15 + t * 0.06, 0.7); },
  // rune impact: a short punchy low hit (throttled so big multi-hits don't pile up)
  runeHit: t => { const now = performance.now(); if (now - (sfx._rh || 0) < 70) return; sfx._rh = now; tone(120 - t * 15, 34, 0.1 + t * 0.04, 'sine', 0.18 + t * 0.07); noise(0.06, 1400, 300, 0.12 + t * 0.04, 1); },
  fizzle: () => noise(0.08, 2000, 800, 0.12, 1),
  door: () => { tone(120, 90, 0.5, 'square', 0.05); noise(0.5, 300, 150, 0.15, 1); },
};
