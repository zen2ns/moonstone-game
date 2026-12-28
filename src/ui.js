// Inventory screen (I / Tab) and the weapon HUD in the corner.

import { G } from './state.js';
import { upgradeIconURL } from './upicons.js';
import { S, weaponIcon, armorIcon } from './sprites.js';
import { ARMOR, TIER_NAME, SETS, armorDef, armorStats } from './armor.js';
import { WEAPONS, itemById, equip, unequip, weapon } from './weapons.js';
import { sfx, uiSfx } from './sfx.js';
import { RUNES, ELEMENTS, runeIcon, runeIn , runeTierName, RUNE_TIERS, TIER_CD } from './skills.js';
import { MAT_TYPES, MATERIALS, TIER_COLOR, TIER_NAME as MAT_TIER, matIconURL, matName, splitKey, matTier } from './materials.js';
import { requestDrop } from './net.js';
import { itemRarity, innateOf, describe, byRarity, describeAcc } from './forge.js';
import { ACCESSORIES, ACC_SLOTS } from './acc_data.js';
import { KA } from './knight_art.js';
import { accIcon } from './accessories.js';

const $ = id => document.getElementById(id);
const iconCache = {};
// class + style that give a slot its rarity border
const rarCls = it => 'r' + itemRarity(it), rarStyle = it => `style="--rar:${TIER_COLOR[itemRarity(it)]}"`;
export function iconURL(type, tier = 1) { // tier: for runes (I-III)
  const k = type + ':' + G.crystal + ':' + tier + ':' + KA.v;
  if (S.weapons?.[WEAPONS[type]?.sprite]?.icon && !S.weapons[WEAPONS[type].sprite].ready) return weaponIcon(type, G.crystal).toDataURL();
  if (!iconCache[k]) iconCache[k] = (type.startsWith('rune_') ? runeIcon(type.slice(5), tier) : ACCESSORIES[type] ? accIcon(type) : ARMOR[type] ? armorIcon(type, ARMOR[type].slot, G.crystal) : weaponIcon(type, G.crystal)).toDataURL();
  return iconCache[k];
}

const SLOTS = [
  { id: 'helmet', label: 'Helmet' },
  { id: 'chest', label: 'Chest' },
  { id: 'boots', label: 'Boots' },
  { id: 'main', label: 'Weapon' },
  { id: 'rune1', label: 'Rune (R)' },
  { id: 'rune2', label: 'Rune (E)' },
  { id: 'cape', label: 'Back' },
  { id: 'neck', label: 'Necklace' },
  { id: 'ring', label: 'Ring' },
  { id: 'charm', label: 'Charm' },
];
const WEARABLE = ['main', 'helmet', 'chest', 'boots', 'rune1', 'rune2', 'cape', 'neck', 'ring', 'charm'];

export function isInventoryOpen() { return G.invOpen; }
let bagTab = 'gear'; // 'gear' (equipment) or 'mats' (materials)
// Item icons as little canvases, for items lying on the ground.
const groundIcons = {};
export function itemIcon(it) {
  const k = it.type + ':' + (it.tier || 1) + ':' + KA.v;
  if (!groundIcons[k]) groundIcons[k] = it.type.startsWith('rune_') ? runeIcon(it.type.slice(5), it.tier || 1) : ACCESSORIES[it.type] ? accIcon(it.type) : ARMOR[it.type] ? armorIcon(it.type, ARMOR[it.type].slot, 'frost') : weaponIcon(it.type, 'frost');
  return groundIcons[k];
}

export function toggleInventory(force) {
  const was = G.invOpen;
  G.invOpen = force ?? !G.invOpen;
  if (G.invOpen !== was) uiSfx(G.invOpen ? 'open' : 'close');
  $('inventory').classList.toggle('show', G.invOpen);
  if (G.invOpen) renderInventory();
  hideTip();
}

function slotHTML(s) {
  const it = itemById(G.equip[s.id]);
  let inner = '';
  if (it) inner = `<img src="${iconURL(it.type, it.tier)}" alt="">`;
  else if (s.locked) inner = '<span class="lock">SOON</span>';
  const cls = ['slot', s.locked ? 'locked' : '', it ? 'filled ' + rarCls(it) : ''].join(' ');
  return `<div class="eslot"><div class="${cls}" data-slot="${s.id}" ${it ? `data-item="${it.id}" ${rarStyle(it)}` : ''}>${inner}</div><label>${s.label}</label></div>`;
}

export function renderInventory() {
  const bySlot = Object.fromEntries(SLOTS.map(s => [s.id, slotHTML(s)]));
  $('equip-left').innerHTML = bySlot.helmet + bySlot.chest + bySlot.boots;
  $('equip-right').innerHTML = bySlot.main + bySlot.rune1 + bySlot.rune2;
  $('equip-bottom').innerHTML = bySlot.cape + bySlot.neck + bySlot.ring + bySlot.charm + petSlot();
  document.querySelector('#bag-tabs [data-bagtab="pets"]').style.display = G.pets?.list.length ? '' : 'none'; if (bagTab === 'pets' && !G.pets.list.length) bagTab = 'gear';

  for (const t of document.querySelectorAll('#bag-tabs span')) t.classList.toggle('on', t.dataset.bagtab === bagTab);
  let html = '', n = 0;
  if (bagTab === 'gear') {
    const worn = new Set(WEARABLE.map(s => G.equip[s]));
    const bag = byRarity(G.items.filter(i => !worn.has(i.id))); // rarest first
    n = bag.length;
    for (let i = 0; i < Math.max(30, Math.ceil(n / 6) * 6); i++) {
      const it = bag[i];
      html += it ? `<div class="slot filled ${rarCls(it)}" ${rarStyle(it)} data-item="${it.id}"><img src="${iconURL(it.type, it.tier)}" alt=""></div>` : '<div class="slot empty"></div>';
    }
  } else if (bagTab === 'pets') {
    const l = G.pets.list.filter(q => q.id !== G.pets.active); for (let i = 0; i < 30; i++) html += l[i] ? petCell(l[i]) : '<div class="slot empty"></div>';
  } else { // materials: every kind you have, rarest first, with how many
    const keys = Object.keys(G.materials).filter(k => G.materials[k] > 0 && k !== 'shard#0') // (Moonstone Shards are money: top right, next to your gold)
      .sort((a, b) => matTier(b) - matTier(a) || MAT_TYPES.indexOf(splitKey(a).type) - MAT_TYPES.indexOf(splitKey(b).type));
    n = keys.length;
    for (let i = 0; i < Math.max(30, Math.ceil(n / 6) * 6); i++) {
      const k = keys[i];
      html += k ? `<div class="slot filled mat q${matTier(k)}" data-mat="${k}" style="--tier:${TIER_COLOR[matTier(k)]}"><img src="${matIconURL(k)}" alt=""><b>${G.materials[k]}</b></div>` : '<div class="slot empty"></div>';
    }
  }
  $('bag').innerHTML = html;
  renderLoadout();
}

const petCell = (q, more = '') => `<div class="slot filled r${G.petDefs[q.k].r}" style="--rar:${TIER_COLOR[G.petDefs[q.k].r]}" data-pet="${q.id}"><img src="${G.petURL(q.k)}" alt="">${more}</div>`;
function petSlot() { // your moon pet (pets.js): it follows you, wherever you go
  const q = G.pets?.list.find(o => o.id === G.pets.active);
  return `<div class="eslot">${q ? petCell(q) : '<div class="slot" data-pet=""></div>'}<label>Pet</label></div>`;
}
function renderLoadout() {
  const w = weapon(), st = armorStats();
  $('loadout').innerHTML =
    `<div><b>TAP</b> ${w.name}: ${w.info.primary}</div>` +
    `<div><b>HOLD</b> ${w.info.alt ?? '—'}</div>` +
    ['rune1', 'rune2'].map(s => { const r = runeIn(s); return `<div><b>${s === 'rune1' ? 'RIGHT CLICK' : 'E'}</b> ${r ? r.name : '— no rune —'}</div>`; }).join('') +
    `<div><b>ARMOR</b> blocks ${Math.round(st.def * 100)}% damage · speed ${Math.round(st.speed * 100)}%${st.cdr ? ` · rune cooldowns -${Math.round(st.cdr * 100)}%` : ''}</div>`;
}

// ---- interactions
function onClick(e, button) {
  const el = e.target.closest('.slot');
  if (!el || !G.invOpen) return;
  e.preventDefault();
  const id = Number(el.dataset.item);
  const slot = el.dataset.slot;
  if (el.dataset.pet != null) { if (el.dataset.pet) { G.setPet(+el.dataset.pet); uiSfx('equip'); } else if (G.pets.list.length) bagTab = 'pets'; renderInventory(); hideTip(); return; }
  if (slot && WEARABLE.includes(slot)) {
    if (id) { unequip(slot); sfx.pickup(); }
  } else if (id) {
    const it = itemById(id);
    if (it.type.startsWith('rune_')) {
      // Click: the right-click slot (or E if that's the empty one). Right-click: the E slot.
      const slot = button === 2 ? 'rune2' : !G.equip.rune1 ? 'rune1' : !G.equip.rune2 ? 'rune2' : 'rune1';
      G.equip[slot] = id; uiSfx('equip', 'weapon');
    } else if (ARMOR[it.type]) { G.equip[ARMOR[it.type].slot] = id; uiSfx('equip', 'armor'); }
    else if (ACCESSORIES[it.type]) { G.equip[ACCESSORIES[it.type].slot] = id; uiSfx('equip'); }
    else { equip(id); uiSfx('equip', 'weapon', it.type); }
  }
  G.player.action = null; G.player.blocking = false;
  G.player.refreshStats();
  renderInventory();
  showTip(el, e);
}

function showTip(el) {
  const tip = $('tooltip');
  const id = Number(el.dataset.item);
  const it = id ? itemById(id) : null;
  if (el.dataset.pet) {
    const q = G.pets.list.find(o => o.id === +el.dataset.pet); if (!q) { hideTip(); return; } const D = G.petDefs[q.k];
    tip.innerHTML = `<h4>${q.nm || D.name}</h4><p class="hands" style="color:${TIER_COLOR[D.r]}">${G.petTalent(q.k)}</p>`; tip.classList.add('show'); return;
  }
  if (el.dataset.mat) {
    const k = el.dataset.mat, { q } = splitKey(k);
    const M = MATERIALS[splitKey(k).type], kindLine = !M.single ? MAT_TIER[q] : k === 'shard#0' ? 'Upgrade crystal' : M.boss ? 'Boss trophy' : 'Monster part';
    const use = !M.single ? 'Used at the forge (FUSE turns 4 into 1 better).' : k === 'shard#0' ? 'Every upgrade at the forge costs one.' : M.boss ? 'Needed for Legendary gear.' : 'Needed for Rare and Epic gear, and for fusing.';
    tip.innerHTML = `<h4>${matName(k)}</h4><p class="hands" style="color:${TIER_COLOR[matTier(k)]}">${kindLine}</p><p>You have <b>${G.materials[k] || 0}</b>. ${use}</p>${M.from ? `<p class="hint">From ${M.from}.</p>` : ''}<p class="hint">Q: drop one · Shift+Q: drop them all</p>`;
    tip.classList.add('show');
    return;
  }
  if (!it) {
    if (el.classList.contains('locked')) { tip.innerHTML = '<h4>Coming soon</h4><p>Accessories will go here.</p>'; tip.classList.add('show'); }
    else hideTip();
    return;
  }
  const action = el.dataset.slot ? 'Click to take off' : ARMOR[it.type] || ACCESSORIES[it.type] ? 'Click to wear' : 'Click to equip';
  const ar = ARMOR[it.type], acc = ACCESSORIES[it.type];
  const ups = (it.upgrades || []).map(u => `<p style="color:${u.rarity ? TIER_COLOR[u.rarity] : '#e9e4f5'}"><img class="uicon sm" src="${upgradeIconURL(u)}" alt="">${u.name}: <span style="color:#cfc6e0">${u.desc}</span></p>`).join('');
  const plus = it.upgrades?.length ? ' +' + it.upgrades.length : '';
  if (it.type.startsWith('rune_')) {
    const r = RUNES[it.type.slice(5)], el = ELEMENTS[r.el];
    const tier = it.tier || 1;
    tip.innerHTML = `<h4>${runeTierName(r.key, tier)}</h4><p class="hands"><span style="color:${el.mid}">${el.name}</span> rune · Tier ${['I', 'II', 'III'][tier - 1]} · ${Math.round(r.cd * TIER_CD[tier - 1] * 10) / 10}s cooldown</p>` +
      (tier > 1 ? `<p style="color:#ffe066">${RUNE_TIERS[r.key].slice(1, tier).map(t => t[1]).join(', ')}</p>` : '') +
      `<p>${r.desc}</p>` + ups +
      `<p class="hint">${action === 'Click to take off' ? action : 'Click: Right-click slot · Right-click: E slot'}</p>`;
  } else if (acc) {
    const r = itemRarity(it), st = describeAcc(it.type);
    tip.innerHTML = `<h4 style="color:${r ? TIER_COLOR[r] : '#fff'}">${acc.name}${plus}</h4><p class="hands"><span style="color:${TIER_COLOR[r]}">${MAT_TIER[r]}</span> · ${ACC_SLOTS[acc.slot]}</p>` +
      (acc.lore ? `<p class="lore">${acc.lore}</p>` : '') + (st ? `<p class="innate">${st}</p>` : '') +
      (acc.adesc ? `<p style="color:#ffe066">★ ${acc.adesc}</p>` : '') + ups +
      `<p class="hint">${action}</p>`;
  } else if (ar) {
    const r = itemRarity(it), inn = innateOf(it.type);
    tip.innerHTML = `<h4 style="color:${r ? TIER_COLOR[r] : '#fff'}">${ar.name}${plus}</h4><p class="hands"><span style="color:${TIER_COLOR[r]}">${MAT_TIER[r]}</span> · ${TIER_NAME[ar.tier]}</p>` +
      (ar.lore ? `<p class="lore">${ar.lore}</p>` : '') + (inn ? `<p class="innate">${describe(inn, 'armor')}</p>` : '') + setInfo(ar) +
      `<p><b>Blocks</b> ${ar.def}% damage</p>` +
      ups + (ar.cdr ? `<p><b>Rune cooldowns</b> -${ar.cdr}%</p>` : '') +
      (ar.speed ? `<p><b>Speed</b> ${ar.speed > 0 ? '+' : ''}${Math.round(ar.speed * 100)}%</p>` : '') +
      `<p class="hint">${action}</p>`;
  } else {
    const w = WEAPONS[it.type];
    const r = itemRarity(it), inn = innateOf(it.type);
    tip.innerHTML = `<h4 style="color:${r ? TIER_COLOR[r] : '#fff'}">${w.name}${plus}</h4><p class="hands" style="color:${TIER_COLOR[r]}">${MAT_TIER[r]}${w.dual ? ' · dual wield' : w.crossbow ? ' · crossbow' : ''}</p>` +
      (w.lore ? `<p class="lore">${w.lore}</p>` : '') + (inn ? `<p class="innate">${describe(inn, 'weapon')}</p>` : '') + ups +
      `<p><b>Tap</b> ${w.info.primary}</p>` +
      (w.info.alt ? `<p><b>Hold</b> ${w.info.alt}</p>` : '') +
      `<p class="hint">${action}</p>`;
  }
  tip.innerHTML += '<p class="hint">Q: drop it</p>';
  tip.classList.add('show');
}
let hovered = null;
// Armor sets: wearing every piece gives a bonus (see armor.js SETS).
function setInfo(ar) {
  const set = ar.set && SETS[ar.set];
  if (!set) return '';
  const n = set.pieces.filter(p => armorDef(ARMOR[p].slot)?.key === p).length;
  return `<p class="setb ${n === set.pieces.length ? 'on' : ''}">${set.name} set (${n}/${set.pieces.length}): ${set.desc}</p>`;
}
function hideTip() { $('tooltip').classList.remove('show'); }

export function initUI() {
  const inv = $('inventory');
  inv.addEventListener('mousedown', e => { e.stopPropagation(); if (e.button === 0 || e.button === 2) onClick(e, e.button); });
  inv.addEventListener('contextmenu', e => e.preventDefault());
  inv.addEventListener('mouseover', e => { const el = e.target.closest('.slot'); hovered = el; if (el) showTip(el); else hideTip(); });
  $('bag-tabs').addEventListener('mousedown', e => { const t = e.target.dataset.bagtab; if (t) { bagTab = t; sfx.pickup(); renderInventory(); hideTip(); } });
  // Q drops what the mouse is over (Shift+Q: a whole stack of materials)
  addEventListener('keydown', e => {
    if (!G.invOpen || e.code !== 'KeyQ' || !hovered || !hovered.isConnected) return;
    if (G.player.dead) return;
    const mat = hovered.dataset.mat, id = Number(hovered.dataset.item);
    if (mat) {
      const n = e.shiftKey ? G.materials[mat] || 0 : Math.min(1, G.materials[mat] || 0);
      if (!n) return;
      G.materials[mat] -= n;
      requestDrop({ mat, n });
    } else if (id) {
      const it = itemById(id);
      if (!it) return;
      for (const s of Object.keys(G.equip)) if (G.equip[s] === id) G.equip[s] = null;
      G.items = G.items.filter(i => i !== it);
      const { id: _, ...rest } = it;
      requestDrop({ item: rest });
      G.player.action = null; G.player.blocking = false; G.player.refreshStats();
    } else return;
    sfx.block();
    renderInventory();
    const again = hovered.dataset.mat ? document.querySelector(`#bag [data-mat="${hovered.dataset.mat}"]`) : null; // still some left: keep pointing at it
    hovered = again; if (again) showTip(again); else hideTip();
  });
  $('inv-close').addEventListener('mousedown', e => { e.stopPropagation(); toggleInventory(false); });
}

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
  p.fullSize = true; p.draw(ctx); p.fullSize = false; // (up close: the whole painting)
  Object.assign(p, saved);
}

// ---- Corner HUD: weapon on left click, runes on right click and E (with cooldown shading)
let hudKey = '';
export function updateWeaponHUD() {
  const w = weapon(), p = G.player;
  const k = [w.key, G.crystal, G.equip.rune1, G.equip.rune2, runeIn('rune1')?.tier, runeIn('rune2')?.tier].join();
  if (k !== hudKey) {
    hudKey = k;
    const icon = w.key !== 'fist' ? `<img src="${iconURL(w.key)}" alt="">` : '<span class="none">—</span>';
    const rune = (slot, btn) => {
      const r = runeIn(slot);
      return `<div class="wbox skill ${r ? '' : 'empty'}"><span class="btn">${btn}</span>` +
        (r ? `<img src="${iconURL('rune_' + r.key, r.tier)}" alt="">` : '<b>✦</b>') + `<i id="cd-${slot}"></i></div>`;
    };
    $('weapons').innerHTML =
      `<div class="wbox"><span class="btn">L</span>${icon}</div>` + rune('rune1', 'R') + rune('rune2', 'E') +
      `<span class="invhint">I: INVENTORY</span>`;
  }
  for (const s of ['rune1', 'rune2']) {
    const el = $('cd-' + s);
    if (el) el.style.height = (p && p.runeCd[s] > 0 ? 100 * p.runeCd[s] / p.runeMax[s] : 0) + '%';
  }
}
