// Music: seven recorded tracks in assets/music, each in two versions (name-1.mp3, name-2.mp3).
//   lobby (the title screen), workshop, dungeon (the crypt), hollows, gloam, shadow (a shadow is loose), boss
// One version is picked at random; when it ends the other one plays, and so on. Every recording has its own ending
// that rings out, so songs aren't blended over each other (two keys would clash): the next one starts once the last
// notes have died away, or in a fight while they're still ringing. Only a change of place or danger crossfades.
// audioTick() (called every frame from main.js) picks the track and plays your footsteps.
// N toggles the music (sfx.js toggleMusic), M mutes everything.

import { G } from './state.js';
import { audio, footstep, splashStep, readyWeapon } from './sfx.js';
import { weapon } from './weapons.js';

// ---------------- loading. The mp3s are kept as they are (small); only the last few played stay decoded (big).
const KEEP = 3, LOUD = 0.16;
const files = {}, songs = new Map(), busy = {}, failed = {};
const fetchFile = id => files[id] || (files[id] = fetch(new URL(`../assets/music/${id}.mp3`, import.meta.url))
  .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
  .catch(e => { delete files[id]; throw e; }));
const prefetch = name => { for (const v of [1, 2]) fetchFile(`${name}-${v}`).catch(() => {}); };

// Where the sound really starts and ends, and how much to turn it up or down so every track is equally loud.
function measure(buf) {
  const d = buf.getChannelData(0), n = d.length; let a = 0, b = n - 1, sq = 0;
  while (a < n && Math.abs(d[a]) < 0.004) a++;
  while (b > a && Math.abs(d[b]) < 0.004) b--;
  for (let i = a; i < b; i += 4) sq += d[i] * d[i];
  const rms = Math.sqrt(sq * 4 / (b - a || 1)) || 1, w = buf.sampleRate / 4 | 0;
  // when its ending has faded to this fraction of the song's usual loudness
  const faded = k => { let i = b; for (; i > a + w; i -= w) { let q = 0; for (let j = i - w; j < i; j++) q += d[j] * d[j]; if (Math.sqrt(q / w) > rms * k) break; } return i / buf.sampleRate; };
  return { buf, from: a / buf.sampleRate, to: (b + 1) / buf.sampleRate, vol: Math.min(2.5, LOUD / rms), calm: faded(0.05), fight: faded(0.25) };
}
// The song if it's ready to play; if not, starts getting it ready.
function want(id) {
  const s = songs.get(id);
  if (s) { songs.delete(id); songs.set(id, s); return s; }
  if (busy[id] || performance.now() < (failed[id] || 0)) return null;
  busy[id] = true;
  fetchFile(id).then(b => audio().ac.decodeAudioData(b.slice(0))).then(b => {
    songs.set(id, measure(b));
    for (const k of songs.keys()) { if (songs.size <= KEEP) break; if (k !== id && k !== cur?.id) songs.delete(k); }
  }).catch(e => { failed[id] = performance.now() + 8000; console.warn('music', id, e); }).finally(() => { delete busy[id]; });
  return null;
}

// ---------------- the player
let cur = null;        // what's playing: { name, v, id, src, gain, next (when the following song should start) }
const pick = {};       // the version of each track to play next
const nextOf = name => pick[name] || (pick[name] = Math.random() < 0.5 ? 1 : 2);
const fight = name => name === 'boss' || name === 'shadow';
// Start a song at time `at`. With a fade, whatever's playing fades out under it; without, it's left to ring out.
function play(name, song, at, fade = 0) {
  const { ac, musicBus } = audio(), v = nextOf(name), old = cur;
  if (old) { old.src.onended = null; if (fade) { old.gain.gain.cancelScheduledValues(at); old.gain.gain.setTargetAtTime(0, at, fade / 3); old.src.stop(at + fade * 2); } }
  const src = ac.createBufferSource(), gain = ac.createGain(); src.buffer = song.buf;
  if (fade && old) { gain.gain.setValueAtTime(0, at); gain.gain.setTargetAtTime(song.vol, at, fade / 3); } else gain.gain.value = song.vol;
  src.connect(gain); gain.connect(musicBus); src.start(at, song.from, song.to - song.from);
  cur = { name, v, id: `${name}-${v}`, src, gain, next: at + (fight(name) ? song.fight : song.calm + 0.7) - song.from };
  pick[name] = 3 - v; // the other version comes next
  const go = () => { if (cur?.src !== src) return; follow(); if (cur.src === src) setTimeout(go, 1000); }; src.onended = go; // (so it also moves on when the tab is in the background)
}
// The same track's other version (or this one again, if that one can't be loaded).
function follow() {
  const { name } = cur, t = audio().ac.currentTime, at = Math.max(t, cur.next), song = want(`${name}-${nextOf(name)}`);
  if (song) play(name, song, at);
  else if (t >= cur.next + 1) { const s = songs.get(cur.id); if (s) { pick[name] = cur.v; play(name, s, t); } }
}

export const nowPlaying = () => cur?.name ?? null; // (for testing)
export const musicState = () => ({ cur: cur && { id: cur.id, vol: cur.gain.gain.value, left: cur.next - audio().ac.currentTime }, decoded: [...songs.keys()], files: Object.keys(files) });

// Which track should be playing right now.
export function musicFor() {
  if (G.state === 'title' || G.scene === 'opening') return 'lobby';
  if (!G.depth) return 'workshop';
  if (G.enemies.some(e => e.boss && !e.dead)) return 'boss';
  if (G.enemies.some(e => e.kind === 'shadow' && !e.dead)) return 'shadow';
  return { hollows: 'hollows', gloam: 'gloam' }[G.run?.dungeon] || 'dungeon';
}

let held = null, stepD = 0, px = null, py = 0;
export function audioTick(dt) {
  const { ac } = audio(); if (!ac || ac.state !== 'running') return;
  const name = musicFor();
  if (name !== cur?.name) {
    const song = want(`${name}-${nextOf(name)}`);
    if (song) {
      play(name, song, ac.currentTime, fight(name) ? 1 : 2.4);
      if (name === 'lobby') prefetch('workshop'); else if (G.depth) { prefetch('boss'); prefetch('shadow'); } // so fights never wait for a download
    }
  } else {
    const left = cur.next - ac.currentTime;
    if (left < 20) want(`${name}-${nextOf(name)}`);
    if (left < 0.1) follow();
  }
  // whatever weapon you're holding, get its sounds ready
  if (G.state === 'play') { const k = weapon()?.key; if (k && k !== held) readyWeapon(held = k); }
  // your own footsteps
  const p = G.me || G.player;
  if (G.state === 'play' && p && !p.dead && px !== null && !(p.dashT > 0) && !G.paused) {
    const d = Math.hypot(p.x - px, p.y - py);
    if (d > 0.05 && d < 20) { stepD += d; if (stepD > 17) { stepD = 0; G.deepAt?.(p.x, p.y) ? splashStep(0.45) : footstep(G.depth ? 0.5 : 0.4); } } else stepD = Math.min(stepD, 12);
  }
  if (p) { px = p.x; py = p.y; }
}

// Start downloading the title music before any click, so it's ready when the sound can start (main.js: once the pictures are in, so it doesn't slow them down).
export const readyMusic = () => { fetchFile(`lobby-${nextOf('lobby')}`).catch(() => {}); };
