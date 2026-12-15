// Inventory screen (I / Tab) and the weapon HUD in the corner.

import { G } from './state.js';
import { weaponIcon } from './sprites.js';
import { WEAPONS, itemById, equip, unequip, equipped, buttonMap, abilityOf, describe, ABILITY_NAMES } from './weapons.js';
import { sfx } from './sfx.js';

const $ = id => document.getElementById(id);
const iconCache = {};
function iconURL(type) {
  const k = type + ':' + G.crystal;
  if (!iconCache[k]) iconCache[k] = weaponIcon(type, G.crystal).toDataURL();
  return iconCache[k];
}

// 'main' = LEFT hand (left click), 'off' = RIGHT hand (right click)
const SLOTS = [
  { id: 'helmet', label: 'Helmet', locked: true },
  { id: 'chest', label: 'Chestplate', locked: true },
  { id: 'boots', label: 'Boots', locked: true },
  { id: 'main', label: 'Left hand' },
  { id: 'off', label: 'Right hand' },
  { id: 'acc1', label: 'Accessory', locked: true },
  { id: 'acc2', label: 'Accessory', locked: true },
];

export function isInventoryOpen() { return G.invOpen; }

export function toggleInventory(force) {
  G.invOpen = force ?? !G.invOpen;
  $('inventory').classList.toggle('show', G.invOpen);
  if (G.invOpen) renderInventory();
  hideTip();
}

function slotHTML(s) {
  const it = itemById(G.equip[s.id]);
  const twoH = s.id === 'off' && equipped('main')?.hands === 2;
  let inner = '';
  if (it) inner = `<img src="${iconURL(it.type)}" alt="">`;
  else if (twoH) inner = `<img class="ghost" src="${iconURL(itemById(G.equip.main).type)}" alt="">`;
  else if (s.locked) inner = '<span class="lock">SOON</span>';
  const cls = ['slot', s.locked ? 'locked' : '', it ? 'filled' : '', twoH ? 'twohand' : ''].join(' ');
  return `<div class="${cls}" data-slot="${s.id}" ${it ? `data-item="${it.id}"` : ''}>${inner}<label>${twoH ? 'Two-handed' : s.label}</label></div>`;
}

export function renderInventory() {
  const bySlot = Object.fromEntries(SLOTS.map(s => [s.id, slotHTML(s)]));
  $('equip-left').innerHTML = bySlot.helmet + bySlot.chest + bySlot.boots;
  $('equip-right').innerHTML = bySlot.main + bySlot.off;
  $('equip-bottom').innerHTML = bySlot.acc1 + bySlot.acc2;

  const equippedIds = new Set([G.equip.main, G.equip.off]);
  const bag = G.items.filter(i => !equippedIds.has(i.id));
  let html = '';
  for (let i = 0; i < 16; i++) {
    const it = bag[i];
    html += it
      ? `<div class="slot filled" data-item="${it.id}"><img src="${iconURL(it.type)}" alt=""></div>`
      : '<div class="slot empty"></div>';
  }
  $('bag').innerHTML = html;
  renderLoadout();
}

function renderLoadout() {
  const B = buttonMap();
  const line = s => (s ? `${s.w.name}: ${describe(s) ?? 'Punch'}` : '—');
  $('loadout').innerHTML =
    `<div><b>LEFT CLICK</b> ${line(B.left)}</div>` +
    `<div><b>RIGHT CLICK</b> ${line(B.right)}</div>`;
}

// ---- interactions
function onClick(e, button) {
  const el = e.target.closest('.slot');
  if (!el || !G.invOpen) return;
  e.preventDefault();
  const id = Number(el.dataset.item);
  const slot = el.dataset.slot;
  if (slot && (slot === 'main' || slot === 'off')) {
    if (id) { unequip(slot); sfx.pickup(); }
  } else if (id) {
    equip(id, button === 2 ? 'off' : 'main');
    sfx.crystal();
  }
  G.player.action = null; G.player.blocking = false;
  renderInventory();
  showTip(el, e);
}

function showTip(el, e) {
  const tip = $('tooltip');
  const id = Number(el.dataset.item);
  const it = id ? itemById(id) : null;
  if (!it) {
    if (el.classList.contains('locked')) { tip.innerHTML = '<h4>Coming soon</h4><p>Armor and accessories will go here.</p>'; tip.classList.add('show'); }
    else hideTip();
    return;
  }
  const w = WEAPONS[it.type];
  const where = el.dataset.slot ? '<p class="hint">Click to unequip</p>' :
    w.hands === 2 ? '<p class="hint">Click to equip (uses both hands)</p>' :
    '<p class="hint">Left click: left hand · Right click: right hand</p>';
  tip.innerHTML = `<h4>${w.name}</h4><p class="hands">${w.hands === 2 ? 'Two-handed' : 'One-handed · either hand'}</p>` +
    (w.info.primary ? `<p><b>Attack</b> ${w.info.primary}</p>` : '') +
    (w.info.alt ? `<p><b>${w.hands === 2 ? 'R' : 'Special'}</b> ${w.info.alt}</p>` : '') + where;
  tip.classList.add('show');
}
function hideTip() { $('tooltip').classList.remove('show'); }

export function initUI() {
  const inv = $('inventory');
  inv.addEventListener('mousedown', e => { e.stopPropagation(); if (e.button === 0 || e.button === 2) onClick(e, e.button); });
  inv.addEventListener('contextmenu', e => e.preventDefault());
  inv.addEventListener('mouseover', e => { const el = e.target.closest('.slot'); if (el) showTip(el, e); else hideTip(); });
  $('inv-close').addEventListener('mousedown', e => { e.stopPropagation(); toggleInventory(false); });
}

// ---- Live preview of the hero with their gear
export function drawPreview() {
  if (!G.invOpen) return;
  const c = $('preview'), ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, c.width, c.height);
  const p = G.player;
  const saved = { x: p.x, y: p.y, aim: p.aim, lookAng: p.lookAng, face: p.face, action: p.action, blocking: p.blocking, moving: p.moving, iframes: p.iframes, flash: p.flash, state: p.state };
  Object.assign(p, { x: c.width / 2 - 4, y: c.height - 5, aim: -0.25, lookAng: 0.3, face: 1, action: null, blocking: false, moving: false, iframes: 0, flash: 0, state: 'idle' });
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y, 10, 3, 0, 0, Math.PI * 2); ctx.fill();
  p.draw(ctx);
  Object.assign(p, saved);
}

// ---- Corner HUD showing what each mouse button does
let hudKey = '';
export function updateWeaponHUD() {
  const B = buttonMap(), L = B.left, R = B.right;
  const name = s => { const ab = abilityOf(s); return ab ? ABILITY_NAMES[ab.type] : ''; };
  const k = [L?.w.key, L?.mode, R?.w.key, R?.mode, G.crystal].join();
  if (k !== hudKey) {
    hudKey = k;
    const icon = s => s && s.w.key !== 'fist' ? `<img src="${iconURL(s.w.key)}" alt="">` : '<span class="none">—</span>';
    $('weapons').innerHTML =
      `<div class="wbox"><span class="btn">L</span>${icon(L)}<em>${name(L)}</em><i id="lcd"></i></div>` +
      `<div class="wbox"><span class="btn">R</span>${icon(R)}<em>${name(R)}</em><i id="rcd"></i></div>` +
      `<span class="invhint">I: INVENTORY</span>`;
  }
  // cooldown overlay for spin / lunge
  const p = G.player;
  for (const [s, id] of [[L, 'lcd'], [R, 'rcd']]) {
    const el = $(id); if (!el) continue;
    const ab = abilityOf(s);
    const left = s && ab?.cd ? p.cds[s.w.key + ':' + s.slot + ':' + s.mode] || 0 : 0;
    el.style.height = (100 * left / (ab?.cd || 1)) + '%';
  }
}
