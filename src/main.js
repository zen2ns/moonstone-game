// Entry point: setup, input, main loop, rendering, lighting and HUD.

import { G, W, H, input, consumePressed, rand, TAU, dist } from './state.js';
import { buildSprites, CRYSTALS, CRYSTAL_ORDER } from './sprites.js';
import { Player } from './player.js';
import { updateProjectiles, drawProjectile, updateDrops, drawDrop } from './enemies.js';
import { MATERIALS, BASE_MATS, ESSENCES, buildMaterialSprites, startMaterials, haveType, matIconURL } from './materials.js';
import { initForge, openForge, closeForge, nearForge } from './forge.js';
import { startRoom, updateRoom, drawGlyph, drawChest, drawForge, drawDoor, drawTorch, TORCHES } from './room.js';
import { pixelText } from './fx.js';
import { updateFx, drawParticles, drawRings, drawTexts, spark, ring, banner, updateSlashes, drawSlashes, drawImpacts } from './fx.js';
import { initAudio, toggleMute, sfx } from './sfx.js';
import { initInventory } from './weapons.js';
import { updateSpells, drawSpells, spellLights , ELEMENTS } from './skills.js';
import { initUI, toggleInventory, drawPreview, updateWeaponHUD } from './ui.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
const wrap = document.getElementById('wrap');

// Lighting is drawn at half resolution for chunky pixel light.
const light = document.createElement('canvas');
light.width = W / 2; light.height = H / 2;
const lctx = light.getContext('2d');

buildSprites();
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
  G.mouse.x = ((e.clientX - r.left) / r.width) * W;
  G.mouse.y = ((e.clientY - r.top) / r.height) * H;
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

function restart() {
  document.getElementById('dead').classList.remove('show');
  G.player = new Player(240, 230);
  G.room = 0; // room 0 = the workshop: forge and chest, no monsters
  G.state = 'play';
  startRoom();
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
    if (G.fade >= 1) { G.fade = 1; G.fadeDir = -1; G.room++; startRoom(); }
    if (G.fade <= 0) { G.fade = 0; G.fadeDir = 0; }
  }

  // Death slow-motion
  const sim = G.state === 'dead' ? dt * 0.3 : dt;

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
      if (d < min) { const push = (min - d) / 2; a.x -= dx / d * push; a.y -= dy / d * push; b.x += dx / d * push; b.y += dy / d * push; }
    }
    if (!p.dead && p.state !== 'dash' && a.kind !== 'spitter') {
      const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy) || 0.01, min = a.r + p.r - 2;
      if (d < min) {
        const push = min - d, share = a.kind === 'brute' ? 0.15 : 0.7;
        a.x += dx / d * push * share; a.y += dy / d * push * share;
        p.x -= dx / d * push * (1 - share); p.y -= dy / d * push * (1 - share);
      }
    }
  }
}

// ---------------- rendering
function shadow(x, y, rx, a = 0.35) {
  ctx.fillStyle = `rgba(0,0,0,${a})`;
  ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(y), rx, rx * 0.45, 0, 0, TAU); ctx.fill();
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b0910';
  ctx.fillRect(0, 0, W, H);
  if (!G.floor) return;

  const sx = (G.shake > 0.4 ? Math.round(rand(-G.shake, G.shake)) : 0) + Math.round(G.kickX);
  const sy = (G.shake > 0.4 ? Math.round(rand(-G.shake, G.shake)) : 0) + Math.round(G.kickY);
  ctx.translate(sx, sy);

  ctx.drawImage(G.floor, 0, 0);
  drawDoor(ctx);
  for (const t of TORCHES) drawTorch(ctx, t);

  for (const g of G.glyphs) drawGlyph(ctx, g);
  for (const e of G.enemies) e.drawGround(ctx);
  drawSpells(ctx, 'ground');

  const p = G.player;
  // shadows
  if (!p.dead) shadow(p.x, p.y, 9);
  for (const e of G.enemies) shadow(e.x, e.y, e.r + 1, e.kind === 'spitter' ? 0.2 : 0.35);
  for (const b of G.projectiles) shadow(b.x, b.y, 2, 0.25);
  for (const d of G.drops) shadow(d.x, d.y, 2, 0.25);
  if (G.chest) shadow(G.chest.x, G.chest.y, 8);
  if (G.devChest) shadow(G.devChest.x, G.devChest.y, 8);
  if (G.forge) shadow(G.forge.x + 2, G.forge.y, 18);

  p.drawAfterimages(ctx);

  // depth-sorted draw
  const list = [p, ...G.enemies];
  for (const d of G.drops) list.push({ y: d.y, draw: c => drawDrop(c, d) });
  for (const b of G.projectiles) list.push({ y: b.y, draw: c => drawProjectile(c, b) });
  if (G.chest) list.push({ y: G.chest.y, draw: c => drawChest(c, G.chest) });
  if (G.devChest) list.push({ y: G.devChest.y, draw: c => drawChest(c, G.devChest) });
  if (G.forge) list.push({ y: G.forge.y, draw: c => drawForge(c, G.forge) });
  list.sort((a, b) => a.y - b.y);
  for (const o of list) o.draw(ctx);
  drawSpells(ctx, 'air');

  drawParticles(ctx);
  drawRings(ctx);
  drawLighting(sx, sy);
  drawSlashes(ctx, CRYSTALS[G.crystal]);
  drawImpacts(ctx, CRYSTALS[G.crystal]);
  drawTexts(ctx);
  if (G.forge && nearForge() && !G.forgeOpen) pixelText(ctx, 'F  FORGE', G.forge.x + 2, G.forge.y - 42, '#ffe066');

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (G.vignette > 0) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.9);
    g.addColorStop(0, 'rgba(255,40,60,0)');
    g.addColorStop(1, `rgba(255,40,60,${0.45 * G.vignette})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (G.flash) { ctx.globalAlpha = G.flash.a; ctx.fillStyle = G.flash.color; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; } // rune cast flash
  if (G.fade > 0) { ctx.fillStyle = `rgba(5,4,10,${G.fade})`; ctx.fillRect(0, 0, W, H); }
  drawCursor();
}

function drawLighting(sx, sy) {
  const p = G.player, c = CRYSTALS[G.crystal];
  const lights = [];
  const flick = Math.sin(G.t * 13) * 3 + Math.sin(G.t * 7.3) * 2;
  for (const t of TORCHES) lights.push([t.x, t.y, 120 + flick, 0.95, '#ff8a3d', 0.22]);
  lights.push([W / 2, H / 2 + 20, 320, 0.5]);
  if (!p.dead) lights.push([p.x, p.cy, 80, 0.9, c.glow, 0.2]);
  if (!p.dead) for (const [el, n] of Object.entries(p.weaponElementLevels())) lights.push([p.x, p.cy, 18 + Math.min(n, 9) * 2.5, 0.8, ELEMENTS[el].mid, 0.07 + Math.min(n, 9) * 0.012]); // glow from weapon element upgrades
  for (const e of G.enemies) {
    if (e.kind === 'brute') lights.push([e.x, e.y - 10, 34, 0.7, '#ff6a1f', 0.25]);
    if (e.kind === 'spitter') lights.push([e.x, e.y - e.z - 6, e.state === 'charge' ? 34 : 22, 0.6, '#b77bff', 0.25]);
  }
  for (const b of G.projectiles) lights.push([b.x, b.y - b.z, 22, 0.7, b.color, 0.3]);
  for (const d of G.drops) lights.push([d.x, d.y - 2, 12, 0.5]);
  lights.push(...spellLights());
  if (G.doorOpen > 0) lights.push([240, 40, 60 * G.doorOpen, 0.8, '#78d2ff', 0.2]);
  if (G.chest && !G.chest.opened) lights.push([G.chest.x, G.chest.y - 5, 40, 0.8, '#ffe066', 0.2]);
  if (G.forge) lights.push([G.forge.x - 6, G.forge.y - 8, 70 + flick, 0.9, '#ff8a3d', 0.3]);
  if (G.devChest && !G.devChest.opened) lights.push([G.devChest.x, G.devChest.y - 5, 40, 0.8, '#7fd6f0', 0.2]);

  lctx.globalCompositeOperation = 'source-over';
  lctx.clearRect(0, 0, light.width, light.height);
  lctx.fillStyle = 'rgba(6,4,16,0.55)';
  lctx.fillRect(0, 0, light.width, light.height);
  lctx.globalCompositeOperation = 'destination-out';
  for (const [x, y, r, i] of lights) {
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
  ctx.translate(sx, sy);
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
  const x = Math.round(G.mouse.x), y = Math.round(G.mouse.y), c = CRYSTALS[G.crystal];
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
  $('roominfo').textContent = G.room ? 'ROOM ' + G.room : 'WORKSHOP';
  $('waveinfo').textContent = !G.room ? 'EXIT NORTH' : G.roomCleared ? 'CLEARED - EXIT NORTH' : `WAVE ${Math.max(1, G.wave)}/${G.waves.length || 3}`;
  const ess = ESSENCES.reduce((a, k) => a + haveType(k), 0);
  const mats = BASE_MATS.map(k => `<div class="mat" title="${MATERIALS[k].names[0]}"><img src="${matIconURL(k)}" alt="">${haveType(k)}</div>`).join('') +
    `<div class="mat" title="essences"><img src="${matIconURL('ess_moon')}" alt="">${ess}</div>`;
  if ($('mats').innerHTML !== mats) $('mats').innerHTML = mats;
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
