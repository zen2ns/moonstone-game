// The arena: drawing the room, enemy waves, the reward chest and the exit door.

import { G, W, H, ROOM, DOOR, clamp, dist, rand, randi, TAU } from './state.js';
import { S, OUT, CRYSTALS } from './sprites.js';
import { Enemy, spawnDrop } from './enemies.js';
import { spark, ring, banner, addText, dust } from './fx.js';
import { sfx } from './sfx.js';
import { devChestLoot, BASE_MATS, matKey } from './materials.js';

export const TORCHES = [{ x: 120, y: 26 }, { x: 360, y: 26 }];

// Each room is 3 waves; later rooms add more enemies and tougher stats.
function buildWaves(room) {
  const e = room - 1;
  return [
    [['mite', 3 + e]],
    [['mite', 2 + e], ['spitter', 1 + e]],
    [['brute', 1 + Math.floor(e / 2)], ['mite', 2 + e], ['spitter', 1 + Math.floor(e / 2)]],
  ];
}

export function startRoom() {
  const r = G.room;
  G.enemies = []; G.projectiles = []; G.drops = []; G.glyphs = []; G.slashes = []; G.impacts = []; G.particles = []; G.texts = []; G.rings = [];
  G.wave = 0; G.waves = buildWaves(r); G.waveDelay = 1.3;
  G.spells = []; G.roomCleared = false; G.doorOpen = 0; G.chest = null;
  G.forge = { x: 84, y: 96 };
  G.devChest = { x: 396, y: 96, opened: false, t: 1, dev: true }; // DEVELOPER CHEST: remove later
  if (r === 0) { G.waves = []; G.roomCleared = true; } // the workshop: no monsters, door already opening
  G.hpMul = 1 + 0.35 * (r - 1);
  G.dmgMul = 1 + 0.15 * (r - 1);
  G.spdMul = 1 + 0.05 * (r - 1);
  G.floor = buildFloor(r * 7919 + 17);
  const p = G.player;
  p.x = DOOR.x; p.y = ROOM.y1 - 10; p.ivx = p.ivy = p.vx = p.vy = 0;
  banner(r ? 'ROOM ' + r : 'WORKSHOP');
}

function spawnWave(list) {
  const p = G.player;
  let delay = 0;
  for (const [kind, n] of list) {
    for (let i = 0; i < n; i++) {
      let x, y, tries = 0;
      do {
        x = rand(ROOM.x0 + 30, ROOM.x1 - 30);
        y = rand(ROOM.y0 + 20, ROOM.y1 - 15);
        tries++;
      } while (tries < 30 && (dist(x, y, p.x, p.y) < 100 || G.glyphs.some(g => dist(g.x, g.y, x, y) < 26)));
      G.glyphs.push({ kind, x, y, t: -delay, spawned: false });
      delay += 0.12;
    }
  }
}

export function updateRoom(dt) {
  for (const g of G.glyphs) {
    g.t += dt;
    if (!g.spawned && g.t >= 0.9) {
      g.spawned = true;
      G.enemies.push(new Enemy(g.kind, g.x, g.y));
      spark(g.x, g.y, 4, '#b77bff', 10, 80);
      ring(g.x, g.y, '#b77bff', 2, 16, 0.25);
      sfx.spawn();
    }
  }
  G.glyphs = G.glyphs.filter(g => g.t < 1.1);
  G.enemies = G.enemies.filter(e => !e.dead);

  const busy = G.enemies.length > 0 || G.glyphs.some(g => !g.spawned);
  if (!G.roomCleared && !busy && !G.player.dead) {
    if (G.wave < G.waves.length) {
      G.waveDelay -= dt;
      if (G.waveDelay <= 0) {
        spawnWave(G.waves[G.wave]);
        G.wave++;
        G.waveDelay = 1.0;
        if (G.wave > 1) banner('WAVE ' + G.wave);
        sfx.wave();
      }
    } else {
      G.roomCleared = true;
      banner('ROOM CLEARED', 'gold');
      sfx.clear();
      G.chest = { x: DOOR.x, y: 150, opened: false, t: 0 };
      spark(DOOR.x, 150, 4, '#ffe066', 20, 110);
      ring(DOOR.x, 150, '#ffe066', 4, 30, 0.4);
      setTimeout(() => sfx.door(), 300);
    }
  }

  if (G.roomCleared) G.doorOpen = Math.min(1, G.doorOpen + dt * 1.2);

  // Reward chest: walk into it to open.
  const c = G.chest, p = G.player;
  if (c) {
    c.t += dt;
    if (!c.opened && dist(c.x, c.y, p.x, p.y) < 14) {
      c.opened = true;
      sfx.chest();
      spark(c.x, c.y, 8, '#ffe066', 24, 130, 0.7);
      ring(c.x, c.y, '#fff3b0', 4, 36, 0.4);
      const n = 3 + G.room;
      for (let i = 0; i < n; i++) spawnDrop(matKey(BASE_MATS[randi(0, BASE_MATS.length - 1)]), c.x, c.y - 2);
      p.heal(25);
    }
  }

  // DEVELOPER CHEST (temporary): walk into it for a big pile of every material.
  const dc = G.devChest;
  if (dc) {
    dc.t += dt;
    if (!dc.opened && dist(dc.x, dc.y, p.x, p.y) < 14) {
      dc.opened = true; dc.t = 0;
      devChestLoot();
      sfx.chest();
      spark(dc.x, dc.y, 8, '#7fd6f0', 24, 130, 0.7);
      addText(dc.x, dc.y - 24, '+ MATERIALS', '#7fd6f0', true);
    }
  }

  // Leave through the door
  if (G.doorOpen >= 1 && p.y < 44 && G.fadeDir === 0) {
    G.fadeDir = 1;
  }
}

export function drawGlyph(ctx, g) {
  if (g.t < 0) return;
  const k = Math.min(1, g.t / 0.9);
  ctx.globalAlpha = 0.4 + 0.5 * k;
  ctx.strokeStyle = '#b77bff'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(g.x, g.y, 4 + 8 * k, (4 + 8 * k) * 0.55, 0, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#e0b0ff';
  for (let i = 0; i < 4; i++) {
    const a = g.t * 4 + i * (TAU / 4), rr = 12 - 6 * k;
    ctx.fillRect(Math.round(g.x + Math.cos(a) * rr), Math.round(g.y + Math.sin(a) * rr * 0.55), 1, 1);
  }
  ctx.globalAlpha = 1;
}

// The forge: a stone furnace with a glowing mouth, and an anvil.
export function drawForge(ctx, f) {
  const x = Math.round(f.x), y = Math.round(f.y), fl = Math.floor(G.t * 8) % 3;
  // furnace
  ctx.fillStyle = OUT; ctx.fillRect(x - 15, y - 25, 18, 26);
  ctx.fillStyle = '#5e5872'; ctx.fillRect(x - 14, y - 24, 16, 24);
  ctx.fillStyle = '#8f89a3'; ctx.fillRect(x - 14, y - 24, 16, 2);
  for (let by = y - 20; by < y; by += 4) { ctx.fillStyle = '#4a4558'; ctx.fillRect(x - 14, by, 16, 1); ctx.fillRect(x - 10 + ((by / 4) % 2) * 4, by - 3, 1, 3); }
  ctx.fillStyle = OUT; ctx.fillRect(x - 11, y - 13, 10, 10);
  ctx.fillStyle = '#a3301d'; ctx.fillRect(x - 10, y - 12, 8, 8);
  ctx.fillStyle = '#f07a2a'; ctx.fillRect(x - 9, y - 10 + (fl === 1 ? 1 : 0), 6, 6);
  ctx.fillStyle = '#ffd98a'; ctx.fillRect(x - 8 + fl, y - 7, 3, 3);
  ctx.fillStyle = OUT; ctx.fillRect(x - 12, y - 31, 6, 7);                      // chimney
  ctx.fillStyle = '#4a4558'; ctx.fillRect(x - 11, y - 30, 4, 6);
  if (Math.random() < 0.08) G.particles.push({ x: x - 9, y: y - 2, z: 30, vx: 0, vy: 0, vz: 18, grav: -5, life: 0.8, max: 0.8, color: '#6b6480', size: 2 });
  // anvil
  ctx.fillStyle = OUT; ctx.fillRect(x + 4, y - 10, 15, 5); ctx.fillRect(x + 8, y - 6, 7, 7);
  ctx.fillStyle = '#7d859c'; ctx.fillRect(x + 5, y - 9, 13, 3); ctx.fillRect(x + 9, y - 6, 5, 6);
  ctx.fillStyle = '#b8bfd2'; ctx.fillRect(x + 5, y - 9, 13, 1);
}

export function drawChest(ctx, c) {
  const img = c.opened ? S.chestOpen : S.chest;
  const pop = c.t < 0.2 ? Math.round((1 - c.t / 0.2) * -6) : 0;
  ctx.drawImage(img, Math.round(c.x - img.width / 2), Math.round(c.y - img.height + pop));
  if (c.dev) { // label the developer chest
    ctx.fillStyle = '#7fd6f0'; ctx.fillRect(Math.round(c.x) - 6, Math.round(c.y) - img.height - 7, 13, 5);
    ctx.fillStyle = '#13101b'; ctx.fillRect(Math.round(c.x) - 5, Math.round(c.y) - img.height - 6, 11, 3);
    ctx.fillStyle = '#7fd6f0'; for (let i = 0; i < 3; i++) ctx.fillRect(Math.round(c.x) - 4 + i * 4, Math.round(c.y) - img.height - 5, 2, 1);
  }
  if (!c.opened && Math.floor(G.t * 4) % 3 === 0) {
    ctx.fillStyle = '#fff3b0';
    ctx.fillRect(Math.round(c.x + rand(-6, 6)), Math.round(c.y - rand(4, 12)), 1, 1);
  }
}

export function drawDoor(ctx) {
  const x0 = DOOR.x - DOOR.w / 2, y0 = 14, w = DOOR.w, h = 34;
  ctx.fillStyle = '#4f4769'; ctx.fillRect(x0 - 3, y0 - 4, w + 6, h + 4);
  ctx.fillStyle = '#625a80'; ctx.fillRect(x0 - 3, y0 - 4, w + 6, 1);
  ctx.fillStyle = '#0b0910'; ctx.fillRect(x0, y0, w, h);
  if (G.doorOpen > 0) {
    const gl = ctx.createLinearGradient(0, y0, 0, y0 + h);
    gl.addColorStop(0, 'rgba(90,180,255,0)');
    gl.addColorStop(1, `rgba(120,210,255,${0.35 * G.doorOpen})`);
    ctx.fillStyle = gl; ctx.fillRect(x0, y0, w, h);
  }
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
  const lift = Math.round(G.doorOpen * h);
  ctx.fillStyle = '#6b6480';
  for (let bx = x0 + 2; bx < x0 + w - 1; bx += 5) ctx.fillRect(bx, y0 - lift, 2, h);
  ctx.fillRect(x0, y0 + 10 - lift, w, 2);
  ctx.fillStyle = '#8a83a0';
  for (let bx = x0 + 2; bx < x0 + w - 1; bx += 5) ctx.fillRect(bx, y0 - lift + h - 2, 2, 2);
  ctx.restore();
  // keystone crystal lights up when open
  const c = CRYSTALS[G.crystal];
  ctx.fillStyle = OUT; ctx.fillRect(DOOR.x - 2, y0 - 8, 5, 5);
  ctx.fillStyle = G.doorOpen > 0 ? c.light : '#3d3750'; ctx.fillRect(DOOR.x - 1, y0 - 7, 3, 3);
}

export function drawTorch(ctx, t) {
  ctx.fillStyle = '#2a2233'; ctx.fillRect(t.x - 2, t.y, 5, 2); ctx.fillRect(t.x - 1, t.y + 2, 3, 5);
  const f = Math.floor(G.t * 9 + t.x) % 3;
  ctx.fillStyle = '#c23a1d'; ctx.fillRect(t.x - 2, t.y - 4, 5, 4);
  ctx.fillStyle = '#ff7a2a'; ctx.fillRect(t.x - 1, t.y - 6 - (f === 1 ? 1 : 0), 3, 6);
  ctx.fillStyle = '#ffd36a'; ctx.fillRect(t.x, t.y - 4 - (f === 2 ? 1 : 0), 1, 3);
  if (f === 0) { ctx.fillStyle = '#ff9a3a'; ctx.fillRect(t.x + (G.t * 7 % 2 > 1 ? 1 : -1), t.y - 8, 1, 1); }
}

// ---- Static background: tiled floor + walls, generated from a seed so each room looks a bit different.
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildFloor(seed) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const r = mulberry32(seed);
  const px = (X, Y, col) => { x.fillStyle = col; x.fillRect(X, Y, 1, 1); };
  const pick = arr => arr[Math.floor(r() * arr.length)];

  // floor tiles
  for (let ty = 48; ty < 258; ty += 16) {
    for (let tx = 16; tx < 464; tx += 16) {
      x.fillStyle = pick(['#2a2536', '#2c2739', '#29243a', '#2e2a3b']);
      x.fillRect(tx, ty, 16, 16);
      x.fillStyle = '#353047'; x.fillRect(tx, ty, 15, 1); x.fillRect(tx, ty, 1, 15);
      x.fillStyle = '#1b1724'; x.fillRect(tx, ty + 15, 16, 1); x.fillRect(tx + 15, ty, 1, 16);
      for (let i = 0; i < 5; i++) px(tx + 1 + Math.floor(r() * 14), ty + 1 + Math.floor(r() * 14), r() < 0.5 ? '#231f2f' : '#363145');
      if (r() < 0.18) {
        let cx = tx + 2 + Math.floor(r() * 12), cy = ty + 2 + Math.floor(r() * 12);
        for (let i = 0; i < 6; i++) {
          px(cx, cy, '#1a1622');
          cx = clamp(cx + Math.floor(r() * 3) - 1, tx + 1, tx + 14);
          cy = clamp(cy + (r() < 0.5 ? 1 : 0), ty + 1, ty + 14);
        }
      }
      if (r() < 0.04) {
        const cx = tx + 4 + Math.floor(r() * 8), cy = ty + 6 + Math.floor(r() * 6);
        px(cx - 1, cy, '#2b6688'); px(cx + 1, cy, '#2b6688'); px(cx, cy, '#3f8fb8'); px(cx, cy - 1, '#7fd6f0'); px(cx, cy - 2, '#3f8fb8');
      }
    }
  }
  // shadows cast by walls
  for (let i = 0; i < 8; i++) {
    x.fillStyle = `rgba(0,0,0,${0.45 - i * 0.055})`;
    x.fillRect(16, 48 + i, 448, 1);
    x.fillRect(16 + i, 48, 1, 210);
    x.fillRect(463 - i, 48, 1, 210);
  }
  // north wall face (bricks)
  x.fillStyle = '#221d2e'; x.fillRect(16, 8, 448, 40);
  for (let row = 0; row < 5; row++) {
    const by = 8 + row * 8, off = (row % 2) * 8;
    for (let bx = 16 - off; bx < 464; bx += 16) {
      const a = Math.max(16, bx), b = Math.min(464, bx + 15);
      if (b <= a) continue;
      x.fillStyle = pick(['#3a3350', '#383149', '#3d3654', '#352f48']);
      x.fillRect(a, by, b - a, 7);
      x.fillStyle = '#4a4263'; x.fillRect(a, by, b - a, 1);
      if (r() < 0.35) px(a + Math.floor(r() * (b - a)), by + 2 + Math.floor(r() * 4), '#2a2438');
    }
  }
  x.fillStyle = '#14101c'; x.fillRect(16, 47, 448, 1);
  // outer wall caps
  x.fillStyle = '#16121f';
  x.fillRect(0, 0, W, 8); x.fillRect(0, 0, 16, H); x.fillRect(464, 0, 16, H); x.fillRect(0, 258, W, 12);
  x.fillStyle = '#2b2540';
  x.fillRect(16, 7, 448, 1); x.fillRect(15, 8, 1, 250); x.fillRect(464, 8, 1, 250); x.fillRect(16, 258, 448, 1);
  return c;
}
