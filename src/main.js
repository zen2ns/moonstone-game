// Entry point: setup, input, main loop, rendering, lighting and HUD.

import { G, W, H, input, consumePressed, rand, TAU, dist, clamp } from './state.js';
import { buildSprites, CRYSTALS, CRYSTAL_ORDER, OUT } from './sprites.js';
import { buildCryptSprites } from './crypt_sprites.js';
import { Player } from './player.js';
import { updateProjectiles, drawProjectile, updateDrops, drawDrop, ENEMY_DEFS } from './enemies.js';
import { MATERIALS, BASE_MATS, ESSENCES, buildMaterialSprites, startMaterials, haveType, matIconURL } from './materials.js';
import { initForge, openForge, closeForge, nearForge } from './forge.js';
import { FLOORS, startRoom, enterHub, updateRoom, drawGlyph, drawWalls, drawTraps, thingsToDraw, levelLights, drawMinimap } from './room.js';
import { ROOM_LABEL, PROMPT_Y, specialHUD } from './specials.js';
import { blessingDef } from './blessings.js';
import { pixelText } from './fx.js';
import { updateFx, drawParticles, drawRings, drawTexts, spark, ring, banner, updateSlashes, drawSlashes, drawImpacts } from './fx.js';
import { initAudio, toggleMute, sfx } from './sfx.js';
import { initInventory } from './weapons.js';
import { updateSpells, drawSpells, spellLights , ELEMENTS } from './skills.js';
import { initUI, toggleInventory, drawPreview, updateWeaponHUD } from './ui.js';
import { free, zoneAt } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
const wrap = document.getElementById('wrap');

// Lighting is drawn at half resolution for chunky pixel light.
const light = document.createElement('canvas');
light.width = W / 2; light.height = H / 2;
const lctx = light.getContext('2d');

buildSprites();
buildCryptSprites();
buildMaterialSprites();
startMaterials();
initInventory();
initUI();
initForge();
G.player = new Player(240, 230);
G.floor = null;

// ---------------- sizing
function resize() {
  const s = Math.max(1, Math.floor(Math.min(innerWidth / W, (innerHeight - 8) / H)));
  wrap.style.width = W * s + 'px';
  wrap.style.height = H * s + 'px';
  wrap.style.setProperty('--s', s);
}
addEventListener('resize', resize);
resize();

// ---------------- input
const BLOCKED = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'];
addEventListener('keydown', e => {
  if (BLOCKED.includes(e.code)) e.preventDefault();
  if (!e.repeat) input.pressed.add(e.code);
  input.keys.add(e.code);
  onKey(e.code, e.repeat);
});
addEventListener('keyup', e => input.keys.delete(e.code));
addEventListener('blur', () => { input.keys.clear(); input.lmb = input.rmb = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  G.mouseS.x = ((e.clientX - r.left) / r.width) * W;
  G.mouseS.y = ((e.clientY - r.top) / r.height) * H;
  G.mouse.x = G.mouseS.x + G.cam.x; G.mouse.y = G.mouseS.y + G.cam.y;
});
addEventListener('mousedown', e => {
  initAudio();
  if (e.button === 0) { input.lmb = true; input.lmbPressed = true; }
  if (e.button === 2) { input.rmb = true; input.rmbPressed = true; }
});
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mouseup', e => {
  if (e.button === 0) input.lmb = false;
  if (e.button === 2) input.rmb = false;
});

const overlay = document.getElementById('overlay');
overlay.addEventListener('mousedown', e => {
  if (e.button !== 0) return;
  e.stopPropagation();
  initAudio();
  overlay.classList.remove('show');
  if (G.state === 'title') { G.state = 'play'; startRoom(); }
  G.paused = false;
});

function onKey(code, repeat) {
  if (repeat) return;
  const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].indexOf(code);
  if (idx >= 0 && G.state === 'play') setCrystal(CRYSTAL_ORDER[idx]);
  if (code === 'KeyM') document.getElementById('mute').textContent = toggleMute() ? 'SOUND OFF' : '';
  if (G.forgeOpen) { if (code === 'Escape' || code === 'KeyF') closeForge(); return; }
  if (code === 'KeyF' && G.state === 'play' && !G.paused && !G.invOpen && G.interact) { G.useKey = true; return; } // chests, spring, portals
  if (code === 'KeyF' && G.state === 'play' && !G.paused && !G.invOpen && nearForge()) { openForge(); input.lmb = input.rmb = false; return; }
  if ((code === 'KeyI' || code === 'Tab') && G.state === 'play' && !G.paused) {
    toggleInventory();
    input.lmb = input.rmb = false;
    return;
  }
  if (code === 'Escape' && G.invOpen) { toggleInventory(false); return; }
  if ((code === 'Escape' || code === 'KeyP' || code === 'KeyH') && G.state === 'play') {
    G.paused = !G.paused;
    overlay.classList.toggle('show', G.paused);
    document.getElementById('start').textContent = 'Click to resume';
  }
  if (code === 'KeyR' && G.state === 'dead') restart();
}

function setCrystal(k) {
  if (G.crystal === k) return;
  G.crystal = k;
  const c = CRYSTALS[k], p = G.player;
  sfx.crystal();
  spark(p.x, p.y, 10, c.mid, 16, 110);
  ring(p.x, p.y, c.light, 2, 20, 0.3);
}

document.getElementById('win').addEventListener('mousedown', e => { e.stopPropagation(); document.getElementById('win').classList.remove('show'); });

function restart() {
  document.getElementById('dead').classList.remove('show');
  G.player = new Player(240, 230);
  G.state = 'play';
  enterHub(); // back to the Workshop
}

// ---------------- simulation
function step(dt) {
  const p = G.player;
  p.bufferInput();
  G.shake *= Math.exp(-dt * 12);
  G.kickX *= Math.exp(-dt * 18); G.kickY *= Math.exp(-dt * 18);
  G.vignette = Math.max(0, G.vignette - dt * 2.5);
  if (G.flash) { G.flash.a -= dt * G.flash.max * 7; if (G.flash.a <= 0) G.flash = null; }
  if (G.hitstop > 0) { G.hitstop -= dt; return; }
  G.t += dt;

  // Room transition fade
  if (G.fadeDir !== 0) {
    G.fade += G.fadeDir * dt * 3;
    if (G.fade >= 1) { G.fade = 1; G.fadeDir = -1; const f = G.onFade; G.onFade = null; if (f) f(); }
    if (G.fade <= 0) { G.fade = 0; G.fadeDir = 0; }
  }

  // Death slow-motion
  const sim = G.state === 'dead' ? dt * 0.3 : dt;

  updateCamera(dt);
  p.update(sim);
  for (const e of G.enemies) e.update(sim);
  separate();
  updateSpells(sim);
  updateProjectiles(sim);
  updateDrops(sim);
  updateFx(sim);
  updateSlashes(sim);
  updateRoom(sim);
}

function separate() {
  const p = G.player, es = G.enemies;
  for (let i = 0; i < es.length; i++) {
    const a = es[i];
    for (let j = i + 1; j < es.length; j++) {
      const b = es[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, min = a.r + b.r;
      if (d < min) {
        if (a.prop && b.prop) continue;
        const push = min - d, sa = a.prop ? 0 : b.prop ? 1 : 0.5, sb = 1 - sa;
        nudge(a, -dx / d * push * sa, -dy / d * push * sa); nudge(b, dx / d * push * sb, dy / d * push * sb);
      }
    }
    if (!p.dead && (p.state !== 'dash' || a.prop) && a.kind !== 'spitter' && !(a.fly && a.z > 6)) {
      const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy) || 0.01, min = a.r + p.r - 2;
      if (d < min) {
        const push = min - d, share = a.prop || a.boss ? 0 : a.kind === 'brute' ? 0.15 : 0.7;
        nudge(a, dx / d * push * share, dy / d * push * share);
        nudge(p, -dx / d * push * (1 - share), -dy / d * push * (1 - share));
      }
    }
  }
}

// Push a body a little, but never into a wall.
function nudge(e, mx, my) { if (free(e.x + mx, e.y + my, (e.r || 6) * 0.8, e.fly)) { e.x += mx; e.y += my; } }

// ---------------- camera: follows you, leaning a little toward the mouse
function updateCamera(dt) {
  const p = G.player;
  let tx = p.x - W / 2 + (G.mouseS.x - W / 2) * 0.18, ty = p.y - 12 - H / 2 + (G.mouseS.y - H / 2) * 0.18;
  // Inside a room the camera locks onto it: a room that fits on screen is framed in the middle,
  // a bigger one scrolls only as far as its walls. In hallways it follows you freely.
  const z = zoneAt(p.x, p.y);
  if (z && !z.hall) {
    const lock = (t, a, b, view) => b - a <= view ? (a + b) / 2 - view / 2 : clamp(t, a, b - view);
    tx = lock(tx, z.px0 - 12, z.px1 + 12, W);
    ty = lock(ty, z.py0 - 40, z.py1 + 14, H); // top edge includes the tall north wall
  }
  const k = 1 - Math.exp(-dt * (z && !z.hall ? 6 : 9)); // a slightly softer glide when it snaps onto a room
  G.cam.x += (tx - G.cam.x) * k; G.cam.y += (ty - G.cam.y) * k;
  G.mouse.x = G.mouseS.x + G.cam.x; G.mouse.y = G.mouseS.y + G.cam.y;
}
const vis = (x, y, pad = 40) => x > G.cam.x - pad && x < G.cam.x + W + pad && y > G.cam.y - pad && y < G.cam.y + H + pad + 40;

// ---------------- rendering
function shadow(x, y, rx, a = 0.35) {
  ctx.fillStyle = `rgba(0,0,0,${a})`;
  ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(y), rx, rx * 0.45, 0, 0, TAU); ctx.fill();
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b0910';
  ctx.fillRect(0, 0, W, H);
  if (!G.level) return;

  const cam = { x: Math.round(G.cam.x), y: Math.round(G.cam.y) };
  const sx = (G.shake > 0.4 ? Math.round(rand(-G.shake, G.shake)) : 0) + Math.round(G.kickX);
  const sy = (G.shake > 0.4 ? Math.round(rand(-G.shake, G.shake)) : 0) + Math.round(G.kickY);
  ctx.translate(sx - cam.x, sy - cam.y);

  const fl = G.level.canvas, fx0 = clamp(cam.x - 20, 0, fl.width - 1), fy0 = clamp(cam.y - 20, 0, fl.height - 1);
  ctx.drawImage(fl, fx0, fy0, Math.min(W + 40, fl.width - fx0), Math.min(H + 40, fl.height - fy0), fx0, fy0, Math.min(W + 40, fl.width - fx0), Math.min(H + 40, fl.height - fy0));
  drawTraps(ctx, cam);
  drawWalls(ctx, cam);

  for (const g of G.glyphs) drawGlyph(ctx, g);
  for (const e of G.enemies) if (vis(e.x, e.y)) e.drawGround(ctx);
  drawSpells(ctx, 'ground');

  const p = G.player;
  // shadows
  if (!p.dead) shadow(p.x, p.y, 9);
  for (const e of G.enemies) if (vis(e.x, e.y) && e.kind !== 'crack') shadow(e.x, e.y, e.r + 1, e.fly || e.kind === 'spitter' ? 0.2 : 0.35);
  for (const b of G.projectiles) shadow(b.x, b.y, 2, 0.25);
  for (const d of G.drops) shadow(d.x, d.y, 2, 0.25);

  p.drawAfterimages(ctx);

  // depth-sorted draw
  const list = [p, ...G.enemies.filter(e => vis(e.x, e.y)), ...thingsToDraw(cam)];
  for (const d of G.drops) list.push({ y: d.y, draw: c => drawDrop(c, d) });
  for (const b of G.projectiles) list.push({ y: b.y, draw: c => drawProjectile(c, b) });
  list.sort((a, b) => a.y - b.y);
  for (const o of list) o.draw(ctx);
  drawSpells(ctx, 'air');

  drawParticles(ctx);
  drawRings(ctx);
  drawLighting(sx, sy, cam);
  drawSlashes(ctx, CRYSTALS[G.crystal]);
  drawImpacts(ctx, CRYSTALS[G.crystal]);
  drawTexts(ctx);
  if (G.interact) pixelText(ctx, 'F  ' + G.interact.label, G.interact.t.x, G.interact.t.y - (PROMPT_Y[G.interact.t.kind] ?? 26), '#ffe066');
  else if (G.forge && nearForge() && !G.forgeOpen) pixelText(ctx, 'F  FORGE', G.forge.x + 2, G.forge.y - 42, '#ffe066');

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (G.vignette > 0) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.9);
    g.addColorStop(0, 'rgba(255,40,60,0)');
    g.addColorStop(1, `rgba(255,40,60,${0.45 * G.vignette})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (G.flash) { ctx.globalAlpha = G.flash.a; ctx.fillStyle = G.flash.color; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; } // rune cast flash
  drawMinimap(ctx);
  drawBossBar();
  if (G.fade > 0) { ctx.fillStyle = `rgba(5,4,10,${G.fade})`; ctx.fillRect(0, 0, W, H); }
  drawCursor();
}

// Big health bar for the miniboss.
function drawBossBar() {
  const b = G.enemies.find(e => e.boss && !e.dead);
  if (!b) return;
  const w = 220, x0 = Math.round(W / 2 - w / 2), y0 = H - 22;
  const angry = b.kind === 'golem' ? b.phase === 3 : b.phase === 2;
  pixelText(ctx, ENEMY_DEFS[b.kind].title, W / 2, y0 - 8, b.shield ? '#9fe8ff' : angry ? '#ff4d5e' : '#e6dfc8');
  ctx.fillStyle = OUT; ctx.fillRect(x0 - 2, y0 - 2, w + 4, 8);
  ctx.fillStyle = '#3a1520'; ctx.fillRect(x0, y0, w, 4);
  ctx.fillStyle = b.shield ? '#5fc8e8' : angry ? '#ff4d5e' : '#c23a4e'; ctx.fillRect(x0, y0, Math.ceil(w * Math.max(0, b.hp) / b.maxHp), 4);
  ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x0, y0, Math.ceil(w * Math.max(0, b.hp) / b.maxHp), 1);
  for (const f of [1 / 3, 2 / 3]) { ctx.fillStyle = OUT; ctx.fillRect(x0 + Math.round(w * f), y0, 1, 4); }
}

function drawLighting(sx, sy, cam) {
  const p = G.player, c = CRYSTALS[G.crystal];
  const lights = [];
  const flick = Math.sin(G.t * 13) * 3 + Math.sin(G.t * 7.3) * 2;
  lights.push(...levelLights(cam, flick));
  const z = G.zone;
  if (z && !z.hall) lights.push([(z.px0 + z.px1) / 2, (z.py0 + z.py1) / 2, Math.max(z.pw, z.ph) * 0.85, 0.45]); // the room you're in is dimly lit
  if (!p.dead) lights.push([p.x, p.cy, 150, 0.45]);
  if (!p.dead) lights.push([p.x, p.cy, 80, 0.9, c.glow, 0.2]);
  if (!p.dead) for (const [el, n] of Object.entries(p.weaponElementLevels())) lights.push([p.x, p.cy, 18 + Math.min(n, 9) * 2.5, 0.8, ELEMENTS[el].mid, 0.07 + Math.min(n, 9) * 0.012]); // glow from weapon element upgrades
  for (const e of G.enemies) {
    if (!vis(e.x, e.y)) continue;
    if (e.kind === 'ghost') lights.push([e.x, e.y - e.z - 6, 30, 0.5, '#9fe0ff', 0.2 * e.alpha]);
    if (e.kind === 'hound') lights.push([e.x, e.y - e.z - 12, 50, 0.6, e.phase === 2 ? '#ff6a4a' : '#7fe8ff', 0.3]);
    if (e.kind === 'golem') { lights.push([e.x, e.y - 22, 70, 0.7, e.phase === 3 ? '#ff9ae0' : '#9fe8ff', 0.3]); if (e.beamEnd) lights.push([e.beamEnd.x, e.beamEnd.y, 50, 0.9, '#ffffff', 0.35]); for (const r of e.rocks) if (!r.done && r.t > 0) lights.push([r.x, r.y, 22, 0.4, '#ff6a4a', 0.1]); }
    if (e.kind === 'pylon') lights.push([e.x, e.y - 8, 40, 0.7, '#9fe8ff', 0.3]);
    if (e.kind === 'warden') lights.push([e.x, e.y - 30, 46, 0.6, '#7fe8ff', e.phase === 2 ? 0.35 : 0.2]);
    if (e.kind === 'brute') lights.push([e.x, e.y - 10, 34, 0.7, '#ff6a1f', 0.25]);
    if (e.kind === 'spitter') lights.push([e.x, e.y - e.z - 6, e.state === 'charge' ? 34 : 22, 0.6, '#b77bff', 0.25]);
  }
  for (const b of G.projectiles) lights.push([b.x, b.y - b.z, 22, 0.7, b.color, 0.3]);
  for (const d of G.drops) lights.push([d.x, d.y - 2, 12, 0.5]);
  lights.push(...spellLights());

  lctx.globalCompositeOperation = 'source-over';
  lctx.clearRect(0, 0, light.width, light.height);
  lctx.fillStyle = 'rgba(6,4,16,0.55)';
  lctx.fillRect(0, 0, light.width, light.height);
  lctx.globalCompositeOperation = 'destination-out';
  for (const [wx, wy, r, i] of lights) {
    const x = wx - cam.x, y = wy - cam.y;
    if (x < -r || y < -r || x > W + r || y > H + r) continue;
    const g = lctx.createRadialGradient(x / 2, y / 2, 0, x / 2, y / 2, r / 2);
    g.addColorStop(0, `rgba(0,0,0,${i})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.fillRect(x / 2 - r / 2, y / 2 - r / 2, r, r);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(light, 0, 0, W, H);
  // colored glow on top
  ctx.translate(sx - cam.x, sy - cam.y);
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, y, r, , col, a] of lights) {
    if (!col) continue;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 0.6);
    g.addColorStop(0, hexA(col, a));
    g.addColorStop(1, hexA(col, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

function drawCursor() {
  if (G.state === 'title') return;
  const x = Math.round(G.mouseS.x), y = Math.round(G.mouseS.y), c = CRYSTALS[G.crystal];
  ctx.fillStyle = '#1b1626';
  ctx.fillRect(x - 4, y - 1, 9, 3); ctx.fillRect(x - 1, y - 4, 3, 9);
  ctx.fillStyle = c.light;
  ctx.fillRect(x - 3, y, 2, 1); ctx.fillRect(x + 2, y, 2, 1);
  ctx.fillRect(x, y - 3, 1, 2); ctx.fillRect(x, y + 2, 1, 2);
}

// ---------------- HUD
const $ = id => document.getElementById(id);
function updateHUD() {
  const p = G.player, c = CRYSTALS[G.crystal];
  $('hpfill').style.width = (100 * p.hp / p.maxHp) + '%';
  $('hptext').textContent = `${Math.ceil(p.hp)}/${p.maxHp}`;
  $('dashpip').classList.toggle('ready', p.dashCd <= 0);
  $('roominfo').textContent = G.depth ? `CRYPT ${G.depth}/${FLOORS}` : 'WORKSHOP';
  const z = G.zone, act = G.level && G.level.rooms.find(m => m.active && !m.cleared);
  $('waveinfo').textContent = !G.depth ? 'ENTER THE PORTAL' : act ? (act.type === 'boss' ? (G.depth >= FLOORS ? 'FINAL BOSS' : 'MINIBOSS') : (act.waves.length > 1 ? `WAVE ${Math.max(1, act.wave)}/${act.waves.length}  ` : '') + `${G.enemies.filter(e => !e.dead && !e.prop).length + G.glyphs.filter(g => !g.spawned && !g.big).length} LEFT`)
    : specialHUD() || (z && !z.hall ? (ROOM_LABEL[z.type] || '') : '');
  const ess = ESSENCES.reduce((a, k) => a + haveType(k), 0);
  const mats = BASE_MATS.map(k => `<div class="mat" title="${MATERIALS[k].names[0]}"><img src="${matIconURL(k)}" alt="">${haveType(k)}</div>`).join('') +
    `<div class="mat" title="essences"><img src="${matIconURL('ess_moon')}" alt="">${ess}</div>`;
  if ($('mats').innerHTML !== mats) $('mats').innerHTML = mats;
  const gold = `<i></i>${G.gold}`;
  if ($('gold').innerHTML !== gold) $('gold').innerHTML = gold;
  const bl = (G.run?.bless || []).map(k => { const b = blessingDef(k); return `<span title="${b.desc}" style="color:${b.color}">${b.name}</span>`; }).join('');
  if ($('bless').innerHTML !== bl) $('bless').innerHTML = bl;
  $('crystal').innerHTML = `<i style="background:${c.mid};box-shadow:0 0 6px ${c.glow}"></i>${c.name}`;
  document.body.classList.toggle('playing', G.state !== 'title');
}

// ---------------- loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(1 / 30, (now - last) / 1000);
  last = now;
  if (G.state !== 'title' && !G.paused && !G.invOpen && !G.forgeOpen) step(dt);
  else if (G.invOpen || G.forgeOpen) G.t += dt; // keep the preview breathing
  render();
  updateHUD();
  updateWeaponHUD();
  drawPreview();
  consumePressed();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Handy for tweaking in the browser console: window.G
window.G = G;
