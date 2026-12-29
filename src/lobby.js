// The lobby: after HOST or JOIN, before the game starts. Everyone stands in their own light under the join code, and the
// host starts whenever they like (alone is fine). Nothing else runs yet: only the inventory and the settings open.
// While it's open G.lobby is set and G.state is still 'title'; main.js starts the game, net.js keeps everyone's looks in step.

import { G, clamp } from './state.js';
import { CRYSTALS } from './sprites.js';
import { NET, MAX_KNIGHTS, isClient, kColor } from './net.js';
import { uiSfx } from './sfx.js';
import { paintKnight } from './title.js';

const $ = id => document.getElementById(id);
const FONT = '"Press Start 2P", monospace';
let shown = 0, since = new Map(); // (how far it has faded in; kid -> how long they've been here)

export function openLobby() {
  G.lobby = true; shown = 0; since = new Map();
  $('lobby').classList.toggle('guest', isClient());
  $('menu').classList.remove('show'); $('lobby').classList.add('show');
  document.activeElement?.blur?.();
}

export function initLobby({ start, inventory, settings }) {
  const on = (id, fn) => $(id).addEventListener('mousedown', e => { e.stopPropagation(); e.preventDefault(); if (e.button === 0) fn(); });
  on('l-start', start); on('l-inv', inventory); on('l-set', settings);
  on('l-code', async () => { // click the code to copy it
    if (!NET.code) return;
    try { await navigator.clipboard.writeText(NET.code); } catch { return; }
    uiSfx('click'); $('l-label').textContent = 'COPIED'; clearTimeout(on.t); on.t = setTimeout(() => { $('l-label').textContent = 'JOIN CODE'; }, 1200);
  });
}

// Drawn over the title screen's sky (main.js render). s = screen dots per art dot, w x h = the view in art dots.
export function drawLobby(ctx, s, w, h, dt) {
  const code = NET.code || '····'; if ($('l-letters').textContent !== code) $('l-letters').textContent = code;
  shown = Math.min(1, shown + dt * 2);
  const GAP = 6, pw = Math.min(100, Math.floor((w - 20 - GAP * 3) / 4)), x0 = Math.round((w - pw * 4 - GAP * 3) / 2), top = Math.round(h * 0.27), bot = Math.round(h * 0.8), ground = bot - 34;
  for (const kid of since.keys()) if (!G.knights.some(k => k.kid === kid)) since.delete(kid);
  ctx.save(); ctx.setTransform(s, 0, 0, s, 0, 0); ctx.imageSmoothingEnabled = false; ctx.textAlign = 'center';
  ctx.globalAlpha = shown; ctx.fillStyle = 'rgba(8,6,24,.5)'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < MAX_KNIGHTS; i++) {
    const k = G.knights[i], x = x0 + i * (pw + GAP), mid = x + Math.floor(pw / 2), c = k ? CRYSTALS[kColor(k)] || CRYSTALS.frost : null, t = k ? (since.get(k.kid) || 0) + dt : 0;
    if (k) since.set(k.kid, t);
    const here = clamp(t * 2.5, 0, 1), dark = k && kColor(k) === 'onyx', col = dark ? '#8a86ac' : c ? c.mid : '#5a5690';
    // the panel: light rising from the floor, brighter where somebody stands
    ctx.globalAlpha = shown;
    const g = ctx.createLinearGradient(0, top, 0, bot); g.addColorStop(0, col + '00'); g.addColorStop(1, col + (k ? '4d' : '1f')); ctx.fillStyle = g; ctx.fillRect(x, top, pw, bot - top);
    const l = ctx.createLinearGradient(0, top, 0, bot); l.addColorStop(0, col + '00'); l.addColorStop(0.6, col + (k ? 'b0' : '50')); l.addColorStop(1, col + (k ? 'ff' : '70')); ctx.fillStyle = l;
    ctx.fillRect(x, top, 1, bot - top); ctx.fillRect(x + pw - 1, top, 1, bot - top); ctx.fillRect(x, bot - 1, pw, 1); ctx.fillRect(x, bot - 20, pw, 1);
    ctx.globalAlpha = shown * (k ? 0.55 : 0.18); ctx.fillStyle = col;
    for (let j = -5; j <= 5; j++) { const r = Math.round(pw * 0.4 * Math.sqrt(1 - (j / 5.6) ** 2)); ctx.fillRect(mid - r, ground + j, r * 2, 1); } // the ground they stand on
    if (!k) { ctx.globalAlpha = shown * (0.45 + 0.2 * Math.sin(G.t * 2 + i)); ctx.fillStyle = '#b9b6dc'; ctx.font = '6px ' + FONT; ctx.fillText('WAITING', mid, ground - 26); continue; }
    if (t < 0.6) { const q = 1 - t / 0.6; ctx.globalAlpha = shown * q * 0.8; const b = ctx.createLinearGradient(0, top, 0, ground); b.addColorStop(0, c.light + '00'); b.addColorStop(1, c.light); ctx.fillStyle = b; const r = Math.round(pw * 0.4 * q); ctx.fillRect(mid - r, top, r * 2, ground - top); } // a beam sets them down
    const pet = k === G.me ? G.pets?.list.find(q => q.id === G.pets.active)?.k : k.lpet;
    if (pet) G.titlePet?.(ctx, mid + Math.round(pw * 0.24), ground + 2, G.t + i * 3, shown * here, pet, 0); // (normal size, or the big ones cover the next knight)
    ctx.save(); ctx.translate(mid, ground); ctx.scale(2, 2); // (up close: twice the size)
    paintKnight(ctx, pet ? -8 : 0, 0, s * 2, k, 1, shown * here); ctx.restore();
    ctx.globalAlpha = shown * here; ctx.fillStyle = k === G.me ? '#ffffff' : dark ? '#c9c6e0' : c.light; ctx.font = '7px ' + FONT; ctx.fillText(k.name || 'KNIGHT', mid, bot - 6);
  }
  ctx.restore();
}
