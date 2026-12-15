// The forge: craft new gear from a recipe list, upgrade gear with materials (pick 1 of 3), or scrap gear for a few parts.
//
// UPGRADES: put 2-6 materials on the table. Each material has its own upgrade pool (metal -> damage, wood -> speed /
// reach, fire essence -> burning hits ...). The forge offers 3 upgrades from the pools of what you put in (more of a
// material = more likely to come from its pool). More materials = better odds of Rare and Epic rolls.
// Upgrades are stored on the item: item.upgrades = [{ name, rarity, stats, desc }]. Stats are added up by
// upgradeStats() (state.js) and used by player.js (weapons), armor.js (armor) and skills.js (runes).

import { G, upgradeStats } from './state.js';
import { MATERIALS, BASE_MATS, ESSENCES, ESSENCE_NAME, matIconURL } from './materials.js';
import { WEAPONS, addItem, itemById } from './weapons.js';
import { ARMOR } from './armor.js';
import { RUNES, ELEMENTS } from './skills.js';
import { iconURL, renderInventory } from './ui.js';
import { sfx } from './sfx.js';

// ---------------- what things are
export const kindOf = type => type.startsWith('rune_') ? 'rune' : ARMOR[type] ? 'armor' : WEAPONS[type] ? 'weapon' : null;
export const baseName = type => kindOf(type) === 'rune' ? RUNES[type.slice(5)].name : (ARMOR[type] || WEAPONS[type]).name;
export const itemName = it => baseName(it.type) + (it.upgrades?.length ? ' +' + it.upgrades.length : '');
export const SLOTS_FOR = { weapon: 4, armor: 3, rune: 3 };

// ---------------- recipes (cost to forge a new one)
const C = (o) => o;
export const RECIPES = {
  // weapons
  sword: C({ metal: 3, wood: 1, leather: 1 }), dagger: C({ metal: 2, leather: 2 }), shield: C({ wood: 3, metal: 2 }),
  greatsword: C({ metal: 5, wood: 1, leather: 1 }), hammer: C({ metal: 4, wood: 2, stone: 2 }), bow: C({ wood: 3, string: 3 }),
  spear: C({ wood: 3, metal: 2 }), gauntlets: C({ metal: 3, leather: 2 }), glaive: C({ metal: 3, string: 1 }),
  scythe: C({ wood: 3, metal: 3 }), flail: C({ metal: 3, wood: 1, stone: 2 }),
  // armor
  leather_cap: C({ leather: 2, string: 1 }), leather_vest: C({ leather: 4, string: 2 }), leather_boots: C({ leather: 2, string: 1 }),
  chain_coif: C({ metal: 3, string: 1 }), chain_hauberk: C({ metal: 5, string: 2 }), chain_greaves: C({ metal: 3, string: 1 }),
  iron_helm: C({ metal: 4, leather: 1 }), plate_cuirass: C({ metal: 7, leather: 2 }), iron_sabatons: C({ metal: 4, leather: 1 }),
  mystic_hood: C({ string: 3, leather: 1, ess_moon: 1 }), mystic_robe: C({ string: 5, leather: 1, ess_moon: 2 }), mystic_slippers: C({ string: 2, leather: 1, ess_moon: 1 }),
  moon_helm: C({ metal: 4, ess_moon: 2 }), moon_plate: C({ metal: 6, ess_moon: 3 }), moon_greaves: C({ metal: 3, ess_moon: 2 }),
};
const BIG_RUNES = ['frost_nova', 'storm_call', 'starfall', 'lunar_blades', 'venom_cloud'];
for (const [k, r] of Object.entries(RUNES)) RECIPES['rune_' + k] = { stone: 2, ['ess_' + r.el]: BIG_RUNES.includes(k) ? 3 : 2 };

export const canAfford = cost => Object.entries(cost).every(([m, n]) => (G.materials[m] || 0) >= n);
const pay = cost => { for (const [m, n] of Object.entries(cost)) G.materials[m] -= n; };

// Scrapping gives back about a quarter of the recipe (at least 1 of its main material).
export function scrapValue(it) {
  const cost = RECIPES[it.type] || {}, out = {};
  for (const [m, n] of Object.entries(cost)) { const v = Math.floor(n * 0.25); if (v) out[m] = v; }
  if (!Object.keys(out).length) { const main = Object.entries(cost).sort((a, b) => b[1] - a[1])[0]; if (main) out[main[0]] = 1; }
  return out;
}

// ---------------- upgrade pools: [name, rarity-scale => stats]
const POOLS = {
  weapon: {
    metal:   [['Keen Edge', r => ({ dmg: 0.08 * r })], ['Heavy Heft', r => ({ kb: 0.2 * r, finisher: 0.1 * r })]],
    wood:    [['Balanced', r => ({ speed: 0.07 * r })], ['Long Reach', r => ({ range: 0.08 * r })]],
    stone:   [['Crushing', r => ({ finisher: 0.18 * r })], ['Whetted', r => ({ dmg: 0.05 * r, speed: 0.03 * r })]],
    leather: [['Wrapped Grip', r => ({ charge: 0.12 * r })], ['Supple Grip', r => ({ speed: 0.04 * r, charge: 0.06 * r })]],
    string:  [['Taut', r => ({ chargeDmg: 0.15 * r })], ['Lashed', r => ({ range: 0.05 * r, kb: 0.1 * r })]],
    ess_ember: [['Searing', r => ({ burn: 1.2 * r })], ['Kindled', r => ({ burn: 0.6 * r, dmg: 0.04 * r })]],
    ess_frost: [['Frostbite', r => ({ chill: 1.2 * r })], ['Rime', r => ({ chill: 0.6 * r, kb: 0.1 * r })]],
    ess_storm: [['Static', r => ({ static: 4 * r })], ['Charged', r => ({ static: 2 * r, speed: 0.03 * r })]],
    ess_moon:  [['Moonlit', r => ({ lunar: 6 * r })], ['Crescent', r => ({ lunar: 3 * r, finisher: 0.08 * r })]],
    ess_gale:  [['Gusting', r => ({ gust: 0.3 * r })], ['Tailwind', r => ({ gust: 0.15 * r, speed: 0.04 * r })]],
    ess_venom: [['Venomous', r => ({ poison: 1.5 * r })], ['Toxic', r => ({ poison: 0.8 * r, dmg: 0.03 * r })]],
    ess_stone: [['Quaking', r => ({ quake: 7 * r })], ['Bedrock', r => ({ quake: 3 * r, kb: 0.1 * r })]],
  },
  armor: {
    metal:   [['Reinforced', r => ({ def: 3 * r })], ['Riveted', r => ({ def: 2 * r, maxHp: 4 * r })]],
    wood:    [['Braced', r => ({ maxHp: 6 * r })], ['Light Frame', r => ({ def: 1 * r, speed: 0.02 * r })]],
    stone:   [['Bulwark', r => ({ maxHp: 10 * r, speed: -0.01 })], ['Fortified', r => ({ def: 2 * r, maxHp: 3 * r })]],
    leather: [['Padded', r => ({ def: 1 * r, speed: 0.02 * r })], ['Nimble', r => ({ dashCd: 0.06 * r })]],
    string:  [['Stitched', r => ({ speed: 0.03 * r })], ['Tailored', r => ({ dashCd: 0.04 * r, cdr: 2 * r })]],
  },
  rune: {
    metal:   [['Empowered', r => ({ dmg: 0.1 * r })]],
    wood:    [['Quickened', r => ({ cdr: 0.06 * r })]],
    stone:   [['Expanded', r => ({ area: 0.1 * r })]],
    leather: [['Steady', r => ({ cdr: 0.04 * r, dmg: 0.04 * r })]],
    string:  [['Focused', r => ({ dmg: 0.06 * r, area: 0.05 * r })]],
  },
};
// Armor essences: resist it, hit back with it when struck, or power up that element.
for (const el of Object.keys(ESSENCE_NAME)) {
  const N = ESSENCE_NAME[el];
  POOLS.armor['ess_' + el] = [
    [N + ' Ward', r => ({ ['ward_' + el]: 15 * r })],
    [N + ' Shell', r => ({ ['shell_' + el]: 4 * r })],
    [N + ' Attuned', r => ({ ['attune_' + el]: 0.1 * r })],
  ];
}
// Rune essences: its own element makes it stronger; another element adds that element's effect to it.
const INFUSE = { ember: r => ({ extra_ember: 1.5 * r }), frost: r => ({ extra_frost: 1.5 * r }), venom: r => ({ extra_venom: 1.5 * r }),
  storm: r => ({ extra_storm: 0.15 * r }), stone: r => ({ extra_stone: 0.25 * r }), moon: r => ({ extra_moon: 0.08 * r }), gale: r => ({ extra_gale: 0.3 * r }) };
function runePool(mat, runeEl) {
  if (!mat.startsWith('ess_')) return POOLS.rune[mat];
  const el = mat.slice(4);
  if (el === runeEl) return [['Resonant', r => ({ dmg: 0.15 * r, area: 0.08 * r })], ['Amplified', r => ({ dmg: 0.1 * r, cdr: 0.04 * r })]];
  return [[ESSENCE_NAME[el] + '-Infused', INFUSE[el]]];
}

// ---------------- describing stats in words
const pct = v => Math.round(v * 100) + '%';
const sec = v => (Math.round(v * 10) / 10) + 's';
const int = v => Math.round(v);
export function describe(stats, kind) {
  const out = [];
  for (const [k, v] of Object.entries(stats)) {
    const [base, el] = k.split('_'), E = el && ESSENCE_NAME[el];
    switch (base) {
      case 'dmg': out.push(`+${pct(v)} damage`); break;
      case 'speed': out.push(kind === 'armor' ? `${v > 0 ? '+' : ''}${pct(v)} move speed` : `attacks ${pct(v)} faster`); break;
      case 'range': out.push(`+${pct(v)} reach`); break;
      case 'kb': out.push(`+${pct(v)} knockback`); break;
      case 'finisher': out.push(`3rd hits & charged attacks +${pct(v)} damage`); break;
      case 'charge': out.push(`charge ${pct(v)} faster`); break;
      case 'chargeDmg': out.push(`charged attacks +${pct(v)} damage`); break;
      case 'burn': out.push(`hits burn (${sec(v)})`); break;
      case 'chill': out.push(`hits chill / slow (${sec(v)})`); break;
      case 'poison': out.push(`hits poison (${sec(v)})`); break;
      case 'static': out.push(`every 3rd hit arcs lightning to 2 enemies (${int(v)})`); break;
      case 'lunar': out.push(`big hits release a moon burst (${int(v)})`); break;
      case 'gust': out.push(`+${pct(v)} knockback (wind)`); break;
      case 'quake': out.push(`big hits cause a quake that stuns (${int(v)})`); break;
      case 'def': out.push(`+${int(v)}% protection`); break;
      case 'maxHp': out.push(`+${int(v)} max HP`); break;
      case 'dashCd': out.push(`dash cooldown -${pct(v)}`); break;
      case 'cdr': out.push(kind === 'armor' ? `rune cooldowns -${int(v)}%` : `cooldown -${pct(v)}`); break;
      case 'area': out.push(`+${pct(v)} area`); break;
      case 'ward': out.push(`take ${int(v)}% less ${E} damage`); break;
      case 'shell': out.push(`when hit, a ${E} burst hits enemies near you (${int(v)})`); break;
      case 'attune': out.push(`${E} runes and effects +${pct(v)}`); break;
      case 'extra':
        out.push({ ember: `also burns (${sec(v)})`, frost: `also chills (${sec(v)})`, venom: `also poisons (${sec(v)})`, storm: `also shocks (stun ${sec(v)})`,
          stone: `also staggers (stun ${sec(v)})`, moon: `+${pct(v)} damage (moonlight)`, gale: `+${pct(v)} knockback (wind)` }[el]); break;
    }
  }
  return out.join(', ');
}

// ---------------- rolling upgrades
export const RARITY = [{ name: 'Common', color: '#e9e4f5', scale: 1 }, { name: 'Rare', color: '#5fb8ff', scale: 1.7 }, { name: 'Epic', color: '#c77dff', scale: 2.5 }];
// Chance of [common, rare, epic] for how many materials are on the table.
export function rarityOdds(n) {
  if (n >= 6) return [0, 0.5, 0.5];
  if (n >= 4) return [0.3, 0.55, 0.15];
  return [0.75, 0.25, 0];
}
function rollRarity(n) { const o = rarityOdds(n); let r = Math.random(); for (let i = 0; i < 3; i++) { if ((r -= o[i]) < 0) return i; } return 0; }

function poolFor(it, mat) {
  const kind = kindOf(it.type);
  return kind === 'rune' ? runePool(mat, RUNES[it.type.slice(5)].el) : POOLS[kind][mat] || [];
}

// table = { metal: 2, ess_ember: 1, ... }  ->  3 different upgrade options
export function rollUpgrades(it, table) {
  const n = Object.values(table).reduce((a, b) => a + b, 0), kind = kindOf(it.type);
  const bag = [];
  for (const [mat, c] of Object.entries(table)) for (const t of poolFor(it, mat)) bag.push({ t, w: c });
  const picks = [];
  while (picks.length < 3 && bag.length) {
    let r = Math.random() * bag.reduce((a, b) => a + b.w, 0), i = 0;
    while ((r -= bag[i].w) > 0 && i < bag.length - 1) i++;
    picks.push(bag.splice(i, 1)[0].t);
  }
  // not enough different options from what's on the table? top up from the basic materials
  const extra = BASE_MATS.flatMap(m => poolFor(it, m)).filter(t => !picks.includes(t)).sort(() => Math.random() - 0.5);
  while (picks.length < 3 && extra.length) picks.push(extra.pop());
  return picks.map(([name, make]) => {
    const rarity = rollRarity(n), stats = make(RARITY[rarity].scale);
    for (const k in stats) stats[k] = Math.round(stats[k] * 100) / 100;
    return { name, rarity, stats, desc: describe(stats, kind) };
  });
}

// ---------------- the menu
const $ = id => document.getElementById(id);
const F = { tab: 'craft', cat: 'weapon', sel: null, item: null, table: {}, options: null, msg: '' };

export function nearForge() { const f = G.forge, p = G.player; return f && p && !p.dead && Math.hypot(p.x - (f.x + 2), p.y - f.y) < 30; }
export function openForge() {
  G.forgeOpen = true; F.options = null; F.table = {}; F.msg = '';
  $('forge').classList.add('show'); render(); sfx.chest();
}
export function closeForge() {
  if (F.options) return; // you have to pick one of the rolled upgrades first
  G.forgeOpen = false; $('forge').classList.remove('show');
}

const matRow = (cost, have = true) => Object.entries(cost).map(([m, n]) =>
  `<span class="cost ${have && (G.materials[m] || 0) < n ? 'short' : ''}"><img src="${matIconURL(m)}" alt="">${n}</span>`).join('');
const worn = () => new Set(['main', 'helmet', 'chest', 'boots', 'rune1', 'rune2'].map(s => G.equip[s]));
const itemCell = (it, sel) => `<div class="slot filled ${sel ? 'sel' : ''} ${worn().has(it.id) ? 'worn' : ''}" data-item="${it.id}"><img src="${iconURL(it.type)}" alt="">${it.upgrades?.length ? `<b class="plus">+${it.upgrades.length}</b>` : ''}</div>`;
const tableCount = () => Object.values(F.table).reduce((a, b) => a + b, 0);

function render() {
  for (const t of document.querySelectorAll('#forge .tabs span')) t.classList.toggle('on', t.dataset.tab === F.tab);
  // materials column
  $('forge-mats').innerHTML = Object.entries(MATERIALS).map(([k, m]) =>
    `<div class="fmat ${F.tab === 'upgrade' && F.item ? 'pick' : ''}" data-mat="${k}" title="${m.name}"><img src="${matIconURL(k)}" alt=""><span>${G.materials[k] || 0}</span></div>`).join('');
  const main = $('forge-main');
  if (F.tab === 'craft') main.innerHTML = renderCraft();
  else if (F.tab === 'upgrade') main.innerHTML = renderUpgrade();
  else main.innerHTML = renderScrap();
  $('forge-hint').textContent = F.msg || {
    craft: 'Pick something to forge. Esc / F: close',
    upgrade: F.options ? 'Choose one upgrade' : F.item ? 'Click materials on the left to put them on the table (2-6). More = rarer upgrades.' : 'Pick an item to upgrade',
    scrap: 'Scrap gear you don\'t need for a few parts back',
  }[F.tab];
}

function renderCraft() {
  const types = Object.keys(RECIPES).filter(t => kindOf(t) === F.cat);
  const cats = ['weapon', 'armor', 'rune'].map(c => `<span class="cat ${F.cat === c ? 'on' : ''}" data-cat="${c}">${c === 'weapon' ? 'WEAPONS' : c === 'armor' ? 'ARMOR' : 'RUNES'}</span>`).join('');
  const grid = types.map(t => `<div class="slot filled ${F.sel === t ? 'sel' : ''} ${canAfford(RECIPES[t]) ? '' : 'dim'}" data-recipe="${t}"><img src="${iconURL(t)}" alt=""></div>`).join('');
  let detail = '<p class="muted">Select a recipe</p>';
  if (F.sel) {
    const cost = RECIPES[F.sel], ok = canAfford(cost);
    detail = `<h4>${baseName(F.sel)}</h4><div class="costs">${matRow(cost)}</div>` +
      `<button class="fbtn" data-act="craft" ${ok ? '' : 'disabled'}>FORGE</button>`;
  }
  return `<div class="cats">${cats}</div><div class="fcols"><div class="fgrid">${grid}</div><div class="fdetail">${detail}</div></div>`;
}

function renderUpgrade() {
  if (F.options) {
    const it = itemById(F.item);
    return `<h4 class="ftitle">${itemName(it)}: choose an upgrade</h4><div class="cards">` + F.options.map((o, i) =>
      `<div class="card" data-pick="${i}" style="border-color:${RARITY[o.rarity].color}"><b style="color:${RARITY[o.rarity].color}">${o.name}</b><em>${RARITY[o.rarity].name}</em><p>${o.desc}</p></div>`).join('') + '</div>';
  }
  const grid = G.items.map(it => itemCell(it, it.id === F.item)).join('');
  let detail = '<p class="muted">Select an item</p>';
  const it = itemById(F.item);
  if (it) {
    const kind = kindOf(it.type), max = SLOTS_FOR[kind], ups = it.upgrades || [], n = tableCount();
    const odds = rarityOdds(n).map((p, i) => p ? `<span style="color:${RARITY[i].color}">${Math.round(p * 100)}%</span>` : '').filter(Boolean).join(' ');
    detail = `<h4>${itemName(it)}</h4><p class="muted">Upgrades ${ups.length}/${max}</p>` +
      ups.map(u => `<p class="up" style="color:${RARITY[u.rarity].color}">${u.name}<span>${u.desc}</span></p>`).join('') +
      (ups.length >= max ? '<p class="muted">Fully upgraded</p>' :
        `<div class="table">${Object.entries(F.table).map(([m, c]) => `<span class="cost" data-unmat="${m}"><img src="${matIconURL(m)}" alt="">${c}</span>`).join('') || '<span class="muted">empty table</span>'}</div>` +
        (n ? `<p class="muted">Odds: ${odds}</p>` : '') +
        `<button class="fbtn" data-act="roll" ${n >= 2 ? '' : 'disabled'}>FORGE UPGRADE</button>`);
  }
  return `<div class="fcols"><div class="fgrid">${grid}</div><div class="fdetail">${detail}</div></div>`;
}

function renderScrap() {
  const grid = G.items.map(it => itemCell(it, it.id === F.item)).join('');
  let detail = '<p class="muted">Select an item</p>';
  const it = itemById(F.item);
  if (it) detail = `<h4>${itemName(it)}</h4>${worn().has(it.id) ? '<p class="muted">(you have this on: it will be taken off)</p>' : ''}<p class="muted">You get back:</p><div class="costs">${matRow(scrapValue(it), false)}</div>` +
    `<button class="fbtn danger" data-act="scrap">SCRAP</button>`;
  return `<div class="fcols"><div class="fgrid">${grid}</div><div class="fdetail">${detail}</div></div>`;
}

function onClick(e) {
  const t = e.target.closest('[data-tab],[data-cat],[data-recipe],[data-item],[data-mat],[data-unmat],[data-act],[data-pick]');
  if (!t || !G.forgeOpen) return;
  F.msg = '';
  const d = t.dataset;
  if (d.tab && !F.options) { F.tab = d.tab; F.sel = null; F.item = null; F.table = {}; }
  else if (d.cat) { F.cat = d.cat; F.sel = null; }
  else if (d.recipe) F.sel = d.recipe;
  else if (d.item && !F.options) { F.item = Number(d.item); F.table = {}; }
  else if (d.mat && F.tab === 'upgrade' && F.item && !F.options) {
    if (tableCount() < 6 && (G.materials[d.mat] || 0) > (F.table[d.mat] || 0)) { F.table[d.mat] = (F.table[d.mat] || 0) + 1; sfx.pickup(); }
  } else if (d.unmat) { if (--F.table[d.unmat] <= 0) delete F.table[d.unmat]; }
  else if (d.act === 'craft' && F.sel && canAfford(RECIPES[F.sel])) {
    pay(RECIPES[F.sel]); addItem(F.sel); sfx.chest(); F.msg = `Forged ${baseName(F.sel)}! (it's in your backpack)`;
  } else if (d.act === 'roll' && F.item) {
    const it = itemById(F.item);
    pay(F.table); F.options = rollUpgrades(it, F.table); F.table = {}; sfx.crystal();
  } else if (d.pick !== undefined && F.options) {
    const it = itemById(F.item), o = F.options[Number(d.pick)];
    (it.upgrades = it.upgrades || []).push(o); F.options = null; sfx.chargeFull();
    F.msg = `${o.name} added to ${itemName(it)}`;
    G.player.refreshStats?.();
  } else if (d.act === 'scrap' && F.item) {
    const it = itemById(F.item), back = scrapValue(it);
    for (const s of Object.keys(G.equip)) if (G.equip[s] === it.id) G.equip[s] = null;
    for (const [m, n] of Object.entries(back)) G.materials[m] += n;
    G.items = G.items.filter(i => i !== it); F.item = null; sfx.guardBreak();
    F.msg = `Scrapped ${itemName(it)}`;
    G.player.refreshStats?.();
  }
  render();
  if (G.invOpen) renderInventory();
}

export function initForge() {
  $('forge').addEventListener('mousedown', e => { e.stopPropagation(); onClick(e); });
  $('forge').addEventListener('contextmenu', e => e.preventDefault());
  $('forge-close').addEventListener('mousedown', e => { e.stopPropagation(); closeForge(); });
}
