// The story: the Moon tells it, and teaches new players.
//   SCENES   the opening (pictures), waking in the Workshop, the Moon opening the portal. The host starts them for the whole party when
//            somebody hasn't seen them; every browser plays its own copy, so anyone can hold Space and go on ahead.
//   LESSONS  one small step at a time, only on a new player's own screen. The next thing can't be used before this one is done.
// While somebody watches or reads in the Workshop, G.held() is true for everyone (knight.story: 2 watching, 1 reading, sent like any other
// part of a knight), and nothing that moves the party on works: portals, uncleared rooms, special fights (room.js, main.js).
// TIPS     what a shard, a creature's remains and a rune are, the first time each one turns up.
// What you've seen is in G.story { open, les, surge, shard, devour, ate, rune, cast }: saved with your account (account.js). Guests too: in this browser.

import { G, clamp, input } from './state.js';
import { picture } from './pictures.js';
import { drawNightLand } from './title.js';
import { sfx } from './sfx.js';
import { spark, ring, pixelText } from './fx.js';
import { keycap } from './hud.js';
import { WEAPONS } from './weapons.js';
import { RECIPES, canCraft } from './forge.js';
import { matKey, have, SHARD } from './materials.js';

const FONT = '"Press Start 2P", monospace';
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const party = () => (G.knights.length ? G.knights : [G.me]);

// ---------------- what you've seen
G.story = {}; try { localStorage.removeItem('moonstone-story'); } catch { /* private window */ } // (guests used to be remembered here)
function mark(what) { G.story[what] = 1; G.saveSoon?.(); }

// ---------------- who's busy
G.held = () => party().some(k => k.story);
export const watching = () => party().some(k => k.story === 2);
const quiet = fn => { const m = G.fxMute, q = G.ctxQuiet; G.fxMute = G.ctxQuiet = true; try { fn(); } finally { G.fxMute = m; G.ctxQuiet = q; } }; // (only on this screen: the others see and hear their own)

// ---------------- the pictures (asked for when a lobby opens, so the title doesn't wait for them)
const pic = {}; let asked = false;
export function loadStory() { if (asked) return; asked = true; for (const n of ['moonbreak', 'fall', 'burn', 'lost', 'hand', 'hood']) picture(`assets/story/${n}.png`, im => { pic[n] = im; }, true); }
// a picture filling the screen: blown up by whole dots first, so it stays sharp, drifting a little. near: how far it's zoomed in
const big = new Map();
function fill(ctx, s, w, h, im, near, dx, dy) {
  const k = Math.max(w / im.width, h / im.height) * near, n = Math.max(1, Math.ceil(k * s)), key = im.src + n;
  let c = big.get(key); if (!c) { if (big.size > 2) big.delete(big.keys().next().value); c = canvas(im.width * n, im.height * n); const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(im, 0, 0, c.width, c.height); big.set(key, c); }
  const pw = im.width * k, ph = im.height * k, x = -(pw - w) * (0.5 + dx / 2), y = -(ph - h) * (0.5 + dy / 2);
  ctx.imageSmoothingEnabled = true; ctx.drawImage(c, x, y, pw, ph); ctx.imageSmoothingEnabled = false;
  return (px, py) => [x + px * k, y + py * k, k]; // (where a dot of the picture is on the screen)
}
function glow(ctx, x, y, r, rgb, a) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.4, `rgba(${rgb},${a * 0.4})`); g.addColorStop(1, `rgba(${rgb},0)`); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore(); }

// The Moon breaking open (assets/story/moonbreak.png, 29 frames of 256 x 256, six to a row): whole, then cracks, then the
// shell bursts, the blue crystals inside show and pieces fall. It ends as the broken Moon of the title screen.
const SKY = 0.4, FR = 256, MX = 124, MY = 98, FRAMES = 29, WAITS = { 1: 0.16, 2: 0.16, 3: 0.22, 4: 0.12 }; // (the cracks hold a little longer; the rest: 0.085 s each)
function moonFrame(c) { let n = 0; while (n < FRAMES - 1 && c > 0) { n++; c -= WAITS[n] || 0.085; } return n; }
// the Moon over the forest. crack: 0 whole, then seconds since the Sun hit it
function moonSky(ctx, w, h, t, crack) {
  drawNightLand(ctx, w, h, t);
  const im = pic.moonbreak; if (!im) return;
  const x = Math.round(w / 2), y = Math.round(h * SKY), c = Math.max(0, crack), n = moonFrame(c);
  const dim = clamp(1 - c / 2.5, 0.45, 1); glow(ctx, x, y, 170, '150,165,245', 0.4 * dim); glow(ctx, x, y, 90, '200,215,255', 0.35 * dim);
  ctx.drawImage(im, n % 6 * FR, Math.floor(n / 6) * FR, FR, FR, x - MX, y - MY, FR, FR);
  if (n > 3) glow(ctx, x + 26, y - 6, 60, '110,235,255', 0.5 * clamp((c - 0.5) / 0.4, 0, 1) * (0.8 + 0.2 * Math.sin(t * 5))); // the crystals inside, shining
  if (c > 0.9) rain(ctx, w, h, x + 26, y, c - 0.9);
}
// pieces of the Moon falling all over the land: blue when they break off, violet by the time they come down
function rain(ctx, w, h, x0, y0, c) {
  for (let i = 0; i < 26; i++) {
    const big = i % 3 === 0 ? 2 : 1, k = (c - i * 0.09) / (1.2 + hash(i + 7) * 0.7); if (k <= 0) continue;
    const x1 = w * (0.05 + 0.9 * hash(i * 3 + 1)), y1 = h - 52 + hash(i + 31) * 22, sx = x0 + (hash(i + 13) - 0.4) * 50, sy = y0 + (hash(i + 17) - 0.5) * 50, at = q => [sx + (x1 - sx) * q, sy + (y1 - sy) * q ** 1.4 - Math.sin(q * Math.PI) * 14];
    if (k < 1) for (let j = 26; j >= 0; j--) { const q = k - j * 0.009; if (q < 0) continue; const [x, y] = at(q), z = (j ? j < 9 ? 2 : 1 : 3) + (j < 14 ? big - 1 : 0); ctx.globalAlpha = (1 - j / 27) * Math.min(1, k * 6); ctx.fillStyle = j < 2 ? '#e8fdff' : q < 0.55 ? '#6fe6f5' : q < 0.8 ? '#8f9cff' : '#b05fff'; ctx.fillRect(Math.round(x), Math.round(y), z, z); }
    else { const a = Math.max(0, 1 - (k - 1) * 0.7); ctx.globalAlpha = 1; glow(ctx, x1, y1, 26, '176,95,255', 0.8 * a); ctx.globalAlpha = a; ctx.fillStyle = '#e0b8ff'; ctx.fillRect(Math.round(x1) - 1, Math.round(y1) - 1, 3, 2); }
  }
  ctx.globalAlpha = 1;
}

// ---------------- the opening: [what the Moon says, how the picture is drawn (t: seconds into it, u: 0 to 1 over the whole of it), what else happens, 1: the words go at the top, how many seconds longer it stays]
const OPENING = [
  ['I was the night, once. I kept the dark gentle, and the whole world slept safely under me.', (c, s, w, h, t) => moonSky(c, w, h, t, 0)],
  ['Then the Sun called me evil, and broke me into pieces.', (c, s, w, h, t) => {
    const hit = t - 1.3; moonSky(c, w, h, 9 + t, Math.max(0, hit)); const x = w / 2, y = h * SKY;
    if (hit < 0) { const q = clamp(t / 1.3, 0, 1); glow(c, x, y, 60 + 220 * q * q, '255,170,70', 0.95 * q); } // the Sun, rising behind it
    else if (hit < 1) { const q = 1 - hit; glow(c, x, y, 300, '255,180,80', 0.9 * q); c.globalAlpha = q ** 3; c.fillStyle = '#fff4d8'; c.fillRect(0, 0, w, h); c.globalAlpha = 1; }
  }, () => { const s0 = sc; setTimeout(() => quiet(() => sfx.boom()), 1300); setTimeout(() => sc === s0 && sc.i === 1 && quiet(() => sfx.crystal()), 1850); }, 0, 1.9],
  ['My pieces fell to the earth. There is great power in them, but no thought. Everything they touched was changed.', (c, s, w, h, t, u) => {
    const at = pic.fall && fill(c, s, w, h, pic.fall, 1.2, 0, 0.1 + u * 0.9); if (at) { const [x, y] = at(214, 148); glow(c, x, y, 90, '176,95,255', 0.35 + 0.15 * Math.sin(t * 2.4)); }
  }],
  ['Now the days grow longer every year. The forests burn, and there is no one left to end the day.', (c, s, w, h, t, u) => {
    const at = pic.burn && fill(c, s, w, h, pic.burn, 1.1, u * 0.6 - 0.3, 0.6 - u * 1.2); if (!at) return; const [x, y] = at(198, 0); glow(c, x, y, 230, '255,190,90', 0.3 + 0.08 * Math.sin(t * 1.7)); embers(c, w, h, t);
  }],
  ['So I looked for help, and I found you. You have done terrible things. I know all of them.', (c, s, w, h, t, u) => { if (pic.lost) fill(c, s, w, h, pic.lost, 1.03, 0, 0.9); mist(c, w, h, t); }, null, 1],
  ['I do not need good people. I only need someone who wants a second chance.', (c, s, w, h, t, u) => {
    const at = pic.hand && fill(c, s, w, h, pic.hand, 1.06, 0.4 - u * 0.8, 0); if (at) { const [x, y] = at(205, 98); glow(c, x, y, 70 + 10 * Math.sin(t * 2), '170,210,255', 0.35 + 0.35 * u); }
  }],
  ['Give me your light, and I will give you the night. Rise, Moon Knight.', (c, s, w, h, t, u) => {
    const at = pic.hood && fill(c, s, w, h, pic.hood, 1 + 0.08 * u, 0, -0.4); if (!at) return;
    const o = clamp((t - 2.8) / 0.5, 0, 1); if (!o) return; // two white eyes open in the dark
    for (const ex of [181, 219]) { const [x, y, k] = at(ex, 82), a = 5 * k, b = 9 * k * o; glow(c, x, y, 34 * o, '200,220,255', 0.6 * o); c.fillStyle = '#ffffff'; c.fillRect(x - a, y - b / 2, a * 2, b); c.fillRect(x - a - 2 * k, y - b / 4, a * 2 + 4 * k, b / 2); }
  }, () => { setTimeout(() => quiet(() => sfx.chime()), 2800); }],
];
const hash = n => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };
function embers(c, w, h, t) { for (let i = 0; i < 40; i++) { const v = 14 + hash(i) * 26, y = h - (t * v + hash(i + 50) * h) % h, x = hash(i + 99) * w + Math.sin(t * 1.3 + i) * 8; c.globalAlpha = 0.9 * (y / h); c.fillStyle = i % 3 ? '#ffb347' : '#fff0a8'; c.fillRect(Math.round(x), Math.round(y), i % 5 ? 1 : 2, 1); } c.globalAlpha = 1; }
function mist(c, w, h, t) { for (let i = 0; i < 5; i++) { const x = ((hash(i) * w + t * (3 + i)) % (w + 240)) - 120; const g = c.createRadialGradient(x, h * 0.82, 0, x, h * 0.82, 110); g.addColorStop(0, 'rgba(120,125,190,.10)'); g.addColorStop(1, 'rgba(120,125,190,0)'); c.fillStyle = g; c.fillRect(x - 110, h * 0.82 - 110, 220, 220); } }

// ---------------- the two scenes in the real Workshop: [what the Moon says, where the camera looks]
const WAKE = [
  ['You are awake. Good. This stone is all that is left of me, and this forest is the last of the night.', 'moonstone'],
  ['You gave me your light. I will not forget it.', 'moonstone'],
  ['In return you carry some of my power. It will change you, so be careful how much of it you take.', 'moonstone'],
];
const PORTAL = [
  ['A shard of my heart already lies in the old crypt, where it fell when I was broken.', 'moonstone'],
  ['I will open the way for you.', 'portal', () => { sc.power = 0; quiet(() => sfx.chime()); }], // (her light flows from the stone to the portal, and it wakes)
  ['Go down and bring my shard back to me, and we can begin to put things right.', 'portal'],
];
const STEPS = [...OPENING.map(([say, draw, on, top, more]) => ({ say, draw, on, top, more })), ...WAKE.map(([say, look, on]) => ({ say, look, on })), ...PORTAL.map(([say, look, on]) => ({ say, look, on }))];
const FIRST = OPENING.length, CPS = 34;
const need = st => st.say ? st.say.length / CPS + 2.6 + (st.more || 0) : 3.4; // how long a step stays: time to be written, and to be read

let sc = null; // the scene on this screen: { i: step, t: seconds into it, hold: how long Space has been down, out: fading }
export function startScene() {
  if (sc || !G.level?.hub) return;
  loadStory(); sc = { i: 0, t: 0, hold: 0, all: 0 }; G.scene = 'opening'; G.me.story = 2; enter();
}
function enter() {
  const st = STEPS[sc.i]; if (st.say) quiet(() => sfx.chime()); st.on?.();
  document.body.classList.add('scene');
  G.scene = sc.i < FIRST ? 'opening' : 'workshop'; // (music.js: the title's music plays on under the pictures)
  if (sc.i === FIRST) G.camCut = true;
}
function next() {
  const st = STEPS[sc.i], full = st.say.length / CPS;
  if (st.say && sc.t < full) { sc.t = full; return; } // (first the rest of the words)
  if (sc.i + 1 >= STEPS.length) return endScene();
  sc.i++; sc.t = 0; enter();
}
function endScene() {
  sc = null; G.scene = false; document.body.classList.remove('scene'); G.me.story = 0; mark('open'); big.clear();
  G.camCut = true; Object.assign(G.me, { atkBuffer: 0, rmbBuffer: 0, dashBuffer: 0, eBuffer: 0 }); input.lmb = input.rmb = false; input.pressed.clear(); spaceUp = false;
}
let spaceUp = true; // (Space is still down from skipping: it isn't a dash)
export function sceneCam() { // where the camera looks during a scene, or null
  if (!sc || sc.i < FIRST) return null;
  const t = G.level?.things.find(o => o.kind === STEPS[sc.i].look); return t ? { x: t.x, y: t.y - (t.kind === 'portal' ? 6 : 4) } : null;
}
function updateScene(dt) {
  if (!G.level?.hub) { endScene(); return; }
  const st = STEPS[sc.i], me = G.me; sc.t += dt; sc.all += dt;
  me.lookAng = me.aim = -Math.PI / 2; me.moving = false; me.story = 2;
  // hold Space to skip everything, tap it (or click) for the next line
  if (input.keys.has('Space')) { sc.hold += dt; if (sc.hold > 0.9) return endScene(); } else { const tap = sc.hold > 0 && sc.hold < 0.35; sc.hold = 0; if (tap) return next(); }
  if (input.lmbPressed) { input.lmbPressed = false; if (sc.all > 0.6) return next(); }
  if (sc.power !== undefined && sc.power < 9) { // the Moon's light reaches the portal, and it opens
    const was = sc.power; sc.power += dt;
    if (was < REACH && sc.power >= REACH) quiet(() => { G.shake = 3; sfx.portal(); G.flash = { a: 0.28, max: 0.28, color: '#cfd8ff' }; const p = gate(); if (p) { ring(p.x, p.y - 30, '#8e92f2', 4, 70, 0.8); ring(p.x, p.y - 30, '#f2f4ff', 2, 42, 0.6); spark(p.x, p.y, 34, '#dfe6ff', 24, 110, 0.9, 60); } });
  }
  if (sc.t > need(st)) next();
}
const LEAVE = 0.5, REACH = 1.9; // (seconds: her light leaves the stone, and arrives)
const gate = () => G.level?.things.find(o => o.to === 'dungeon');
// How far the Workshop's portal is open on this screen, 0 to 1. It's dark until the Moon opens it in the first scene.
G.portalOpen = () => !sc ? 1 : sc.power === undefined ? 0 : clamp((sc.power - REACH) / 0.7, 0, 1);
function moonlight(ctx) { // two strands winding round each other, from the stone up to the portal
  const a = G.level?.things.find(o => o.kind === 'moonstone'), b = gate(); if (!a || !b) return;
  const T = sc.power, x0 = a.x, y0 = a.y - 26, x1 = b.x, y1 = b.y - 34, head = clamp((T - LEAVE) / (REACH - LEAVE), 0, 1), tail = clamp((T - REACH) / 0.6, 0, 1);
  const swell = clamp(T / LEAVE, 0, 1) * (1 - tail); if (swell > 0) glow(ctx, x0, y0, 34 + 10 * Math.sin(T * 9), '190,205,255', 0.7 * swell);
  if (head <= 0 || tail >= 1) return;
  const n = 90; for (let i = 0; i <= n; i++) {
    const q = i / n; if (q > head || q < tail) continue; const old = (head - q) * 1.1, w = Math.sin(q * Math.PI) * 9;
    for (const s of [1, -1]) { const x = x0 + (x1 - x0) * q + s * Math.sin(q * 13 - T * 7) * w, y = y0 + (y1 - y0) * q, r = old < 0.12 ? 2 : 1; ctx.globalAlpha = clamp(1 - old * 0.7, 0.15, 1); ctx.fillStyle = old < 0.15 ? '#ffffff' : s > 0 ? '#c4d0ff' : '#8e92f2'; ctx.fillRect(Math.round(x), Math.round(y), r, 2); }
  }
  ctx.globalAlpha = 1; if (head < 1) glow(ctx, x0 + (x1 - x0) * head, y0 + (y1 - y0) * head, 26, '215,225,255', 0.9);
}


// ---------------- the Moon talking while you play, one line at a time, fading by itself. In a dungeon nothing waits for it: you
// can walk into a fight while she talks and she goes on, at the top of the screen. She only starts in the middle of a fight about
// something that just dropped (sayNow).
let talk = [], line = null;
const fighting = () => !!G.level?.rooms.some(m => m.locked || (m.active && !m.cleared)) || G.enemies.some(e => !e.prop && !e.dead && e.kind !== 'spar' && Math.hypot(e.x - G.me.x, e.y - G.me.y) < 260);
const menuUp = () => G.invOpen || G.forgeOpen || G.treeOpen || G.custOpen || G.dungeonOpen || G.ranchOpen || G.setOpen;
export const say = (...lines) => { talk.push(...lines.map(say => ({ say }))); };
const sayNow = (...lines) => { const i = talk.findIndex(l => !l.now); talk.splice(i < 0 ? talk.length : i, 0, ...lines.map(say => ({ say, now: true }))); }; // (before anything that can wait)
function updateTalk(dt) {
  const going = !!line; if (line && (line.t += dt) > line.say.length / CPS + 2.4) line = null;
  if (!line && talk.length && (going || talk[0].now || !fighting()) && !menuUp() && G.fadeDir === 0) { line = { say: talk.shift().say, t: 0 }; quiet(() => sfx.chime()); }
  G.saying = line?.say || ''; const s = !G.depth && (line || talk.length && !menuUp()) ? 1 : 0; if ((G.me.story || 0) !== s) G.me.story = s;
}

// ---------------- the lessons. dungeon: also taught to somebody who joins in the middle of a run
const LESSONS = [
  { id: 'move', keys: ['W', 'A', 'S', 'D'], what: 'MOVE', dungeon: 1, done: m => (m.walk = (m.walk || 0) + (G.me.moving ? m.dt : 0)) > 0.6 },
  { id: 'dash', keys: ['SPACE'], what: 'DASH', dungeon: 1, done: () => G.me.state === 'dash' },
  { id: 'forge', keys: ['F'], what: 'FORGE A WEAPON', say: ['Good. Now you will need something sharp. Use my forge.'], at: 'forge', done: () => !!G.equip.main },
  { id: 'attack', keys: ['CLICK'], what: 'ATTACK', dungeon: 1, done: m => !!G.me.action && !G.forgeOpen && (m.hit = (m.hit || 0) + m.dt) > 0.1 },
  { id: 'special', keys: ['HOLD CLICK'], what: 'SPECIAL', done: m => { m.held = input.lmb && !G.forgeOpen ? (m.held || 0) + m.dt : m.held > 0.7 ? 9 : 0; return m.held >= 9; } },
  { id: 'portal', keys: ['F'], what: 'ENTER THE PORTAL', say: ['You are ready. Go into the crypt, and I will be with you.'], at: 'portal', done: () => G.me.ready },
];
const did = new Set(); let les = null, memo = {}, tick = 0;
const learning = () => !G.story.les && G.state === 'play' && !!G.level && !G.me?.dead;
const current = () => learning() ? LESSONS.find(l => !did.has(l.id) && (!G.depth || l.dungeon)) || null : null;
function updateLessons(dt) {
  const l = current();
  if (l !== les) {
    les = l; memo = {}; if (!l) return;
    if (l.say) say(...l.say);
    if (l.id === 'move' && G.depth) say('You are new here. I am the Moon, or what is left of me. Stay close to your friends.');
    if (l.id === 'forge' && !Object.keys(RECIPES).some(t => WEAPONS[t] && canCraft(t))) for (const t of ['metal', 'wood']) { const k = matKey(t); G.materials[k] = Math.max(3, G.materials[k] || 0); } // (always enough for a first weapon)
  }
  if (!l) return;
  memo.dt = dt;
  if (l.done(memo)) { did.add(l.id); tick = 0.7; quiet(() => sfx.pickup()); if (l.id === 'portal') mark('les'); }
}
// Can you use this yet? (t: a thing, or 'forge', 'bag', 'pet', 'surge'.) Only ever asked about your own knight.
G.lessonOk = t => {
  const l = current(); if (!l) return true;
  if (l.id === 'portal') return t.to === 'dungeon';
  if (l.id === 'forge') return t === 'forge';
  return !!G.depth && l.id === 'attack';
};
// ---------------- the first time something turns up. The Moon explains it right then, fight or not, and a small prompt shows the key.
let mine = null, near = null, tip = null; // tip: { keys, what, at }, what the prompt says now
const SEEN = 320; // (about a screen away)
const remains = () => { let b = null, bd = SEEN; for (const t of G.level.things) if (t.kind === 'moonremains' && !t.eaten) { const d = Math.hypot(t.x - G.me.x, t.y - G.me.y); if (d < bd) { bd = d; b = t; } } return b; };
function updateTips() {
  tip = null; const st = G.story, n = have(SHARD), got = mine !== null && n > mine && G.depth; mine = n;
  if (G.state !== 'play' || G.me.dead) return;
  if (got && !st.shard) { mark('shard'); sayNow('That is a piece of me. Bring it home to my stone, and I will share my power with you.', 'But every piece you pick up corrupts you. Watch the purple bar: when it is full, my power turns against you.'); }
  if (near) { if (near.eaten && near.t < 1) mark('ate'); if (near.eaten || G.interact?.t !== near) near = null; }
  if (!st.devour || !st.ate) {
    const t = G.depth ? remains() : null;
    if (t && !st.devour) { mark('devour'); sayNow('Some of my power lived in that creature. Devour what it leaves behind, and it will heal you. It corrupts you a little, too.'); }
    if (t && !st.ate) { tip = { keys: ['F'], what: 'DEVOUR', at: t }; if (G.interact?.t === t) near = t; }
  }
  if (current()) return; // (the first lessons come first)
  if (!st.surge && G.depth && G.fadeDir === 0) { mark('surge'); say('If you are ever close to death, press X, and I will lend you my power. But it will corrupt you, so save it for when you truly need it.'); }
  if (!st.rune && G.items.some(i => i.type.startsWith('rune_'))) { mark('rune'); st.cast = 0; sayNow('You have a rune now. It is a spell, and it is yours to cast. Put it on first.'); }
  if (st.rune && !st.cast && !tip) {
    const slot = ['rune1', 'rune2'].find(q => G.equip[q]);
    if (!slot) { if (G.items.some(i => i.type.startsWith('rune_'))) tip = { keys: ['I'], what: 'EQUIP YOUR RUNE' }; }
    else if (G.me.runeCd?.[slot] > 0) mark('cast'); else tip = { keys: [slot === 'rune1' ? 'RIGHT CLICK' : 'E'], what: 'CAST' };
  }
}
G.lessonForge = () => current()?.id === 'forge';

// ---------------- every frame of the game (main.js step)
export function updateStory(dt) {
  if (sc) { updateScene(dt); return; }
  if (!input.keys.has('Space')) spaceUp = true; if (!spaceUp) G.me.dashBuffer = 0;
  tick = Math.max(0, tick - dt); updateLessons(dt); updateTips(); updateTalk(dt);
}
export const sceneAt = (i, t = 0) => { if (sc) { sc.i = i; sc.t = 0; enter(); sc.t = t; } }; // (for testing)
export function resetStory() { talk = []; line = null; mine = near = tip = null; les = null; memo = {}; did.clear(); if (sc) { sc = null; G.scene = false; document.body.classList.remove('scene'); } }

// ---------------- drawing. w x h: the screen in dots that don't zoom
function wrap(ctx, text, max) { const out = []; let l = ''; for (const q of text.split(' ')) { const n = l ? l + ' ' + q : q; if (ctx.measureText(n).width > max && l) { out.push(l); l = q; } else l = n; } if (l) out.push(l); return out; }
// the Moon's words, written out letter by letter, glowing. (x, y): middle of the first line
function words(ctx, text, t, x, y, max, a, up = false) {
  ctx.save(); ctx.font = '7px ' + FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = a;
  const lines = wrap(ctx, text, max); let left = Math.floor(t * CPS); if (up) y -= (lines.length - 1) * 12;
  for (const l of lines) {
    const x0 = Math.round(x - ctx.measureText(l).width / 2), part = l.slice(0, Math.max(0, left)); left -= l.length + 1;
    ctx.shadowColor = 'rgba(5,4,14,.95)'; ctx.shadowBlur = 0; ctx.fillStyle = '#0b0818'; ctx.fillText(part, x0 + 1, y + 1);
    ctx.shadowColor = '#8ea2ff'; ctx.shadowBlur = 14; ctx.fillStyle = '#eef0ff'; ctx.fillText(part, x0, y); y += 12;
  }
  ctx.restore();
}
export function drawScene(ctx, s, w, h) { // over everything
  if (!sc) return;
  const st = STEPS[sc.i], long = need(st), u = clamp(sc.t / long, 0, 1), bar = 22;
  ctx.save(); ctx.imageSmoothingEnabled = false;
  if (st.draw) {
    ctx.fillStyle = '#07060b'; ctx.fillRect(0, 0, w, h); ctx.save(); st.draw(ctx, s, w, h, sc.t, u); ctx.restore();
    const dark = Math.max(1 - sc.t / 0.7, 1 - (long - sc.t) / 0.5); if (dark > 0) { ctx.globalAlpha = Math.min(1, dark); ctx.fillStyle = '#07060b'; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; } // each picture fades in and out
  } else {
    if (sc.i === FIRST && sc.t < 1.6) { ctx.globalAlpha = 1 - sc.t / 1.6; ctx.fillStyle = '#07060b'; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; } // your eyes open
  }
  ctx.save(); if (st.top) { ctx.translate(0, h); ctx.scale(1, -1); } // (the same shade behind the words, upside down)
  const g = ctx.createLinearGradient(0, h - 96, 0, h); g.addColorStop(0, 'rgba(7,6,11,0)'); g.addColorStop(0.55, 'rgba(7,6,11,.72)'); g.addColorStop(1, 'rgba(7,6,11,.95)'); ctx.fillStyle = g; ctx.fillRect(0, h - 96, w, 96); ctx.restore();
  ctx.fillStyle = '#07060b'; ctx.fillRect(0, 0, w, bar); ctx.fillRect(0, h - bar, w, bar);
  if (st.say) words(ctx, st.say, sc.t, w / 2, st.top ? bar + 24 : h - bar - 34, Math.min(400, w - 60), st.draw ? clamp((long - sc.t) / 0.4, 0, 1) : 1);
  // SKIP: the key fills up while you hold it
  const x = w - 62, y = h - 15; ctx.globalAlpha = sc.hold > 0 ? 1 : 0.6; ctx.fillStyle = '#1b1626'; ctx.fillRect(x - 31, y - 2, 58, 9); ctx.fillStyle = '#7a35c8'; ctx.fillRect(x - 31, y - 2, Math.round(58 * clamp(sc.hold / 0.9, 0, 1)), 9);
  pixelText(ctx, 'HOLD SPACE', x - 2, y, '#ffffff'); pixelText(ctx, 'SKIP', x + 42, y, '#b9b6dc'); ctx.globalAlpha = 1;
  ctx.restore();
}
export function drawStoryHUD(ctx, w, h) { // the lesson and the Moon's words, while you play
  if (sc || menuUp()) return;
  const y = h - 58, boss = G.enemies.some(e => (e.boss || e.kind === 'shadow') && !e.dead), ty = !G.depth ? y : boss ? 92 : 70; // (in a dungeon her words stay clear of the fighting, and below a boss's health bar)
  if (line) { const a = clamp(Math.min(line.t / 0.3, (line.say.length / CPS + 2.4 - line.t) / 0.5), 0, 1); const g = ctx.createRadialGradient(w / 2, ty - 24, 10, w / 2, ty - 24, 190); g.addColorStop(0, `rgba(7,6,16,${0.72 * a})`); g.addColorStop(1, 'rgba(7,6,16,0)'); ctx.save(); ctx.translate(0, (ty - 24) * 0.72); ctx.scale(1, 0.28); ctx.fillStyle = g; ctx.fillRect(w / 2 - 190, ty - 214, 380, 380); ctx.restore(); words(ctx, line.say, line.t, w / 2, ty - 16, Math.min(330, w - 60), a, true); }
  const l = les || tip; if (!l || !G.depth && (line || talk.length)) return;
  const kw = l.keys.map(k => Math.max(11, k.length * 4 + 7)), tw = l.what.length * 4, all = kw.reduce((a, b) => a + b + 2, 0) + 6 + tw; let x = Math.round(w / 2 - all / 2);
  ctx.fillStyle = 'rgba(11,9,24,.78)'; ctx.fillRect(x - 6, y - 5, all + 12, 19); ctx.fillStyle = '#7a35c8'; ctx.fillRect(x - 6, y - 5, all + 12, 1); ctx.fillRect(x - 6, y + 13, all + 12, 1);
  l.keys.forEach((k, i) => { if (kw[i] === 11) keycap(ctx, x, y - 1, 11, true); else { ctx.fillStyle = '#1b1626'; ctx.fillRect(x, y - 1, kw[i], 11); ctx.fillStyle = '#7a35c8'; ctx.fillRect(x + 1, y, kw[i] - 2, 9); ctx.fillStyle = '#c48aff'; ctx.fillRect(x + 1, y, kw[i] - 2, 1); ctx.fillStyle = '#4a1c86'; ctx.fillRect(x + 1, y + 7, kw[i] - 2, 2); } pixelText(ctx, k, x + Math.floor(kw[i] / 2) + 1, y + 2, '#ffffff'); x += kw[i] + 2; });
  pixelText(ctx, l.what, x + 6 + tw / 2, y + 2, '#ffe066');
}
export function drawStoryWorld(ctx) { // an arrow over the thing the lesson is about, and a little moon over everyone who's reading
  if (sc?.power < REACH + 0.6) moonlight(ctx);
  const at = !sc && (les || tip)?.at; if (at) { const t = at === 'forge' ? G.forge : at === 'portal' ? G.level.things.find(o => o.to === 'dungeon') : at; if (t) { const x = Math.round(t.x + (at === 'forge' ? 2 : 0)), y = Math.round(t.y - (t === at ? 46 : 58) + Math.sin(G.t * 5) * 2); for (let i = 0; i < 6; i++) { ctx.fillStyle = '#1b1626'; ctx.fillRect(x - 6 + i, y + i - 1, 13 - i * 2, 3); } for (let i = 0; i < 5; i++) { ctx.fillStyle = i ? '#ffe066' : '#fff6c8'; ctx.fillRect(x - 4 + i, y + i, 9 - i * 2, 1); } } }
  if (G.knights.length > 1) for (const k of G.knights) if (k.story && !k.dead) { const x = Math.round(k.x), y = Math.round(k.y - 51); ctx.fillStyle = '#1b1626'; ctx.fillRect(x - 3, y - 4, 7, 9); ctx.fillRect(x - 4, y - 3, 9, 7); ctx.fillStyle = '#e8e6ff'; ctx.fillRect(x - 2, y - 3, 5, 7); ctx.fillRect(x - 3, y - 2, 7, 5); ctx.fillStyle = '#1b1626'; ctx.fillRect(x + 1, y - 2, 3, 4); }
}
