// Inventory screen (I / Tab) and the weapon HUD in the corner.

import { G } from './state.js';
import { weaponIcon, armorIcon } from './sprites.js';
import { ARMOR, SKILLS, SKILL_KEY, TIER_NAME, armorStats, skillFor } from './armor.js';
import { WEAPONS, itemById, equip, unequip, equipped, buttonMap, abilityOf, describe, ABILITY_NAMES } from './weapons.js';
import { sfx } from './sfx.js';

const $ = id => document.getElementById(id);
const iconCache = {};
function iconURL(type) {
  const k = type + ':' + G.crystal;
  if (!iconCache[k]) iconCache[k] = (ARMOR[type] ? armorIcon(type, ARMOR[type].slot, G.crystal) : weaponIcon(type, G.crystal)).toDataURL();
  return iconCache[k];
}

// 'main' = LEFT hand (left click), 'off' = RIGHT hand (right click)
const SLOTS = [
  { id: 'helmet', label: 'Helmet' },
  { id: 'chest', label: 'Chestplate' },
  { id: 'boots', label: 'Boots' },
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

  const equippedIds = new Set(['main', 'off', 'helmet', 'chest', 'boots'].map(s => G.equip[s]));
  const bag = G.items.filter(i => !equippedIds.has(i.id));
  let html = '';
  for (let i = 0; i < 20; i++) {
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
  const sk = s => { const k = skillFor(s); return `<div><b>${SKILL_KEY[s]}</b> ${k ? `${k.name}: ${k.desc}` : '—'}</div>`; };
  const st = armorStats();
  $('loadout').innerHTML =
    `<div><b>LEFT CLICK</b> ${line(B.left)}</div>` +
    `<div><b>RIGHT CLICK</b> ${line(B.right)}</div>` +
    sk('helmet') + sk('chest') + sk('boots') +
    `<div><b>ARMOR</b> blocks ${Math.round(st.def * 100)}% damage · speed ${Math.round(st.speed * 100)}%</div>`;
}

// ---- interactions
function onClick(e, button) {
  const el = e.target.closest('.slot');
  if (!el || !G.invOpen) return;
  e.preventDefault();
  const id = Number(el.dataset.item);
  const slot = el.dataset.slot;
  if (slot && ['main', 'off', 'helmet', 'chest', 'boots'].includes(slot)) {
    if (id) { unequip(slot); sfx.pickup(); }
  } else if (id) {
    const it = itemById(id);
    if (ARMOR[it.type]) { G.equip[ARMOR[it.type].slot] = id; sfx.block(); }
    else { equip(id, button === 2 ? 'off' : 'main'); sfx.crystal(); }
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
  const ar = ARMOR[it.type];
  if (ar) {
    const sk = ar.skill ? SKILLS[ar.skill] : null;
    tip.innerHTML = `<h4>${ar.name}</h4><p class="hands">${TIER_NAME[ar.tier]}</p>` +
      `<p><b>Blocks</b> ${ar.def}% damage</p>` +
      (ar.speed ? `<p><b>Speed</b> ${ar.speed > 0 ? '+' : ''}${Math.round(ar.speed * 100)}%</p>` : '') +
      (sk ? `<p><b>${SKILL_KEY[ar.slot]}</b> ${sk.name}: ${sk.desc} (${sk.cd}s)</p>` : '<p class="hint">No skill</p>') +
      `<p class="hint">${el.dataset.slot ? 'Click to take off' : 'Click to wear'}</p>`;
    tip.classList.add('show');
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
  const k = [L?.w.key, L?.mode, R?.w.key, R?.mode, G.crystal, G.equip.helmet, G.equip.chest, G.equip.boots].join();
  if (k !== hudKey) {
    hudKey = k;
    const icon = s => s && s.w.key !== 'fist' ? `<img src="${iconURL(s.w.key)}" alt="">` : '<span class="none">—</span>';
    $('weapons').innerHTML =
      `<div class="wbox"><span class="btn">L</span>${icon(L)}<em>${name(L)}</em><i id="lcd"></i></div>` +
      `<div class="wbox"><span class="btn">R</span>${icon(R)}<em>${name(R)}</em><i id="rcd"></i></div>` +
      ['helmet', 'chest', 'boots'].map(s => { const k = skillFor(s); return `<div class="wbox skill${k ? '' : ' empty'}"><span class="btn">${SKILL_KEY[s]}</span>${k ? `<b>${k.name.split(' ').map(w => w[0]).join('')}</b><em>${k.name}</em>` : '<span class="none">—</span>'}<i id="cd-${s}"></i></div>`; }).join('') +
      `<span class="invhint">I: INVENTORY</span>`;
  }
  // cooldown overlay for spin / lunge and armor skills
  const p = G.player;
  for (const s of ['helmet', 'chest', 'boots']) {
    const el = $('cd-' + s), k = skillFor(s);
    if (el) el.style.height = (k ? 100 * (p.skillCd[s] || 0) / k.cd : 0) + '%';
  }
  for (const [s, id] of [[L, 'lcd'], [R, 'rcd']]) {
    const el = $(id); if (!el) continue;
    const ab = abilityOf(s);
    const left = s && ab?.cd ? p.cds[s.w.key + ':' + s.slot + ':' + s.mode] || 0 : 0;
    el.style.height = (100 * left / (ab?.cd || 1)) + '%';
  }
}
