// Special rooms: the fun surprises on each floor (2 per floor, 3 if you're lucky).
//
//   shop        - a merchant sells gear and armor for gold, plus a healing potion
//   witch       - a witch offers 1 of 3 runes, free
//   gamble      - a golden idol: pay gold, spin, win junk or treasure
//   cursed      - a cursed chest: opening it locks the room and calls elite guardians; beat them for the loot
//   trial       - an obelisk: survive 30 seconds of endless monsters for a reward
//   duel        - a champion statue: challenge it and it comes alive as an elite
//   altar       - a moon altar: the Moonstone offers 3 pacts (strong, for the rest of the run); each costs corruption
//   adventurer  - a lost adventurer asks for some materials and repays you on the next floor
//   mimic       - looks exactly like a treasure room... until you open the chest
//   secret      - hidden behind a cracked wall in another room; break the wall to find it
// (treasure, forge and the moon spring live in room.js and share the same pool.)
//
// Each object in these rooms is a "thing" with a kind; SPECIAL[kind] says how it's drawn, what F does near it,
// and what lights it gives off.

import { G, dist, rand, randi, TAU } from './state.js';
import { crisp, VIEW, knightDots } from './view.js';
import { drawTurned } from './turn.js';
import { S, OUT, weaponIcon, armorIcon } from './sprites.js';
import { Enemy, spawnDrop } from './enemies.js';
import { spark, ring, banner, addText, dust, pixelText } from './fx.js';
import { sfx } from './sfx.js';
import { BASE_MATS, ESSENCES, MATERIALS, matKey, have, haveType, rollQuality, SHARD } from './materials.js';
import { TILE } from './world.js';
import { addItem, WEAPONS } from './weapons.js';
import { RECIPES, baseName, rollGear, rarityOf, foundTier, goldScale } from './forge.js';
import { RUNES, runeIcon } from './skills.js';
import { ARMOR } from './armor.js';
import { ACCESSORIES } from './acc_data.js';
import { KA, paintedArmorIcon } from './knight_art.js';
import { FA, fxLoop, fxOnce, item, itemAt, itemOn, itemTall } from './fx_art.js';
import { accIcon } from './accessories.js';
import { PACTS, PACT_COST, addBlessing, blessingDef } from './blessings.js';
import { treeStats } from './moontree.js';
import { startFight, lockRoom, poolHere, FLOORS, reviveAll } from './room.js';
import { dungeon } from './dungeons.js';

// ---------------- the pool of special rooms (weights: how often each shows up)
export const SPECIAL_POOL = [
  ['shop', 3], ['witch', 2], ['treasure', 3], ['forge', 2], ['heal', 2], ['gamble', 1.5], ['cursed', 1.5], ['trial', 1.5],
  ['duel', 1.5], ['altar', 2.5], ['adventurer', 1.2], ['mimic', 1], ['secret', 1.5],
];
export const ROOM_LABEL = {
  treasure: 'TREASURE', forge: 'FORGE', heal: 'MOON SPRING', boss: 'PORTAL OPEN', start: 'EXPLORE',
  shop: 'SHOP', witch: "WITCH'S HUT", gamble: 'GAMBLING SHRINE', cursed: 'CURSED VAULT', trial: 'ARENA TRIAL', duel: 'STATUE DUEL',
  altar: 'MOON ALTAR', sacrifice: 'BLOOD ALTAR', adventurer: 'LOST ADVENTURER', mimic: 'TREASURE', secret: 'SECRET ROOM',
};
// how high the "F  ..." prompt floats over each thing
export const PROMPT_Y = { portal: 72, pedestal: -14, gamble: 66, obelisk: 66, duelstatue: 68, bloodaltar: 52, cursed: 30, goldpile: 30, npc: 54 };
export const MAP_ICON = {
  boss: '#ff4d5e', portal: '#b77bff', treasure: '#ffe066', mimic: '#ffe066', secret: '#ffe066', forge: '#ff8a3d', heal: '#7dff9a', start: '#7fd6f0',
  shop: '#ffd34a', witch: '#9fe05a', gamble: '#ffb347', cursed: '#b05fd0', trial: '#ff6a4a', duel: '#d6d0cc',
  altar: '#c4f5ff', sacrifice: '#d0204a', adventurer: '#7fd6f0',
};

// ---------------- helpers
const R = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
const RUNE_TYPES = () => Object.keys(RUNES).map(k => 'rune_' + k);
// n different picks, preferring things you don't own yet
function freshPicks(list, n) {
  const r = Math.random;
  const owned = new Set(G.items.map(i => i.type)), fresh = list.filter(k => !owned.has(k));
  const pool = (fresh.length >= n ? fresh : list).slice(), out = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  return out;
}
const priceOf = type => (ARMOR[type] ? ({ light: 14, medium: 18, heavy: 22, arcane: 22, lunar: 28 }[ARMOR[type].tier] || 18) : 26) + Math.round(5 * (G.tier - 1)) + [0, 16, 36, 70, 140][rarityOf(type)];
const iconCache = {};
function iconOf(type) {
  const ck = type + G.crystal + foundTier(type) + KA.v;
  if (!iconCache[ck]) iconCache[ck] = type.startsWith('rune_') ? runeIcon(type.slice(5), foundTier(type)) : ACCESSORIES[type] ? accIcon(type) : ARMOR[type] ? armorIcon(type, ARMOR[type].slot, G.crystal) : weaponIcon(type, G.crystal); // (shops can sell accessories too)
  return iconCache[ck];
}
// Armor over a pedestal is exactly as big as it is on your knight. False: no painted picture for it.
function drawWornSize(ctx, type, x, y) {
  const ck = 'worn' + type + G.crystal + KA.v; if (!(ck in iconCache)) {
    const c = iconCache[ck] = paintedArmorIcon(type, ARMOR[type].slot, G.crystal, true);
    if (c) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let i = d.length - 1; while (i > 0 && !d[i]) i -= 4; c.low = Math.floor(i / 4 / c.width) + 1 - c.height / 2; } // how far its lowest dot is below the middle
  }
  const ic = iconCache[ck]; if (!ic) return false;
  const k = knightDots()[0] / VIEW.D, s = ic.width * k; y += 7 - Math.round(ic.low * (k || 0.75)); // (big or small, it floats just over the stone)
  ctx.save(); ctx.imageSmoothingEnabled = false;
  if (k) ctx.drawImage(ic, Math.round(x - s / 2), Math.round(y - s / 2), s, s);
  else { ctx.translate(x, y); ctx.scale(0.75, 0.75); drawTurned(ctx, ic, ic.width / 2, ic.height / 2); } // (small windows: see view.js)
  ctx.restore(); return true;
}
export function giveGear(type, x, y, verb = 'FOUND') {
  const it = addItem(type); if (foundTier(type) > 1) it.tier = foundTier(type); if (G.run) G.run.items++;
  banner(verb + ': ' + baseName(type).toUpperCase(), 'gold');
  addText(x, y - 30, 'NEW GEAR! (I)', '#ffe066', true);
  sfx.chest();
}
const coins = (n, x, y) => { for (let i = 0; i < n; i++) spawnDrop('gold', x, y); };
const mats = (n, x, y, q = 0) => { for (let i = 0; i < n; i++) spawnDrop(matKey(BASE_MATS[randi(0, BASE_MATS.length - 1)], Math.max(q, rollQuality())), x, y); };
const roomOf = t => t.room;
const me = () => G.player.kid ?? 0;
const anyone = key => (G.knights?.length ? G.knights : [G.player]).some(k => k && (G.ctxRun ? G.ctxRun(k, () => treeStats()[key]) : treeStats()[key])); // someone in the party has this skill
const priceFor = t => t.price ? Math.max(1, Math.round(t.price * (1 - Math.min(0.6, (treeStats().shopDisc || 0) + (G.petHas?.('shop') || 0))))) : 0; // Silver Tongue
const partySize = () => Math.max(1, G.knights?.length || 1);
const foesFor = (n, elites) => { // a list of monsters for this depth: some of them elite
  const pool = poolHere().filter(e => !['mite', 'priest', 'geomancer'].includes(e[0])), out = [];
  const tough = pool.filter(e => !['bat', 'imp', 'shardling', 'glintmoth'].includes(e[0]));
  for (let i = 0; i < n; i++) { const from = i < elites && tough.length ? tough : pool, k = from[randi(0, from.length - 1)][0]; out.push(i < elites ? { kind: k, elite: true } : k); }
  return out;
};
function reward(t, x, y, { gear = true, gold = 10 } = {}) { // a chest pops up with gear, and gold spills out
  if (gear) G.level.things.push({ kind: 'chest', x, y, opened: false, t: 0, item: true, room: roomOf(t) });
  if (gear && (t.kind === 'obelisk' || t.kind === 'duelstatue') && anyone('trialChest')) G.level.things.push({ kind: 'chest', x: x + 28, y, opened: false, t: 0, item: true, room: roomOf(t) }); // Champion's Spoils
  coins(gold, x, y);
  ring(x, y, '#ffe066', 4, 36, 0.4); spark(x, y, 8, '#ffe066', 20, 120, 0.7);
}

// ---------------- room templates (merged into room.js TEMPLATES)
// Doorway lanes run through the middle of every wall (dcx / dcy), so NPCs sit off to the sides.
export const SPECIAL_TEMPLATES = {
  shop: { type: 'shop', size: [15, 15, 11, 11], build(m, a, r) {
    const nx = m.dcx + 4;
    a.thing({ kind: 'npc', who: 'merchant', x: nx * TILE + 8, y: (m.ty0 + 2) * TILE + 2 });
    for (let x = nx - 1; x <= nx + 1; x++) a.block(x, m.ty0 + 1);
    const first = rollGear({ boost: 0.5 }), wares = [first, rollGear({ boost: 0.5, exclude: [first] })];
    [m.dcx - 3, m.dcx].forEach((x, i) => a.thing({ kind: 'pedestal', item: wares[i], price: priceOf(wares[i]), x: x * TILE + 8, y: m.dcy * TILE + 10 }));
    a.thing({ kind: 'pedestal', potion: true, price: Math.round(10 + 4 * (G.tier - 1)), x: (m.dcx + 3) * TILE + 8, y: m.dcy * TILE + 10 });
    a.crate(m.tx0 + 1, m.ty0 + 1); a.crate(m.tx0 + 2, m.ty0 + 1); a.urn(m.tx0 + 1, m.ty0 + 2);
    a.candle(m.tx0 + 1, m.ty1 - 1); a.candle(m.tx1 - 1, m.ty1 - 1);
    a.carpet = true;
  } },
  witch: { type: 'witch', size: [15, 15, 11, 11], build(m, a, r) {
    const nx = m.dcx - 4;
    a.thing({ kind: 'npc', who: 'witch', x: nx * TILE + 8, y: (m.ty0 + 2) * TILE + 2 });
    a.thing({ kind: 'cauldron', x: (nx + 2) * TILE + 8, y: (m.ty0 + 2) * TILE + 4 });
    a.block(nx, m.ty0 + 1); a.block(nx + 2, m.ty0 + 1);
    const runes = freshPicks(RUNE_TYPES(), anyone('witchPick') ? 5 : 4); // Coven Friend: a 5th rune
    runes.forEach((rk, i) => a.thing({ kind: 'pedestal', item: rk, price: 0, group: 'witch' + m.id, x: m.dcx * TILE + 8 + (i - (runes.length - 1) / 2) * (runes.length > 4 ? 38 : 44), y: m.dcy * TILE + 10 }));
    a.puddle(m.px0 + 22, m.py1 - 14, 16, 7); a.urn(m.tx1 - 1, m.ty0 + 1); a.urn(m.tx1 - 2, m.ty0 + 1);
    a.moss = 0.7;
  } },
  gamble: { type: 'gamble', size: [13, 13, 11, 11], build(m, a) {
    a.thing({ kind: 'gamble', x: m.dcx * TILE + 8, y: (m.dcy - 1) * TILE + 4, uses: 0, spin: 0 });
    for (let x = m.dcx - 1; x <= m.dcx + 1; x++) a.block(x, m.dcy - 2);
    for (const [x, y] of [[m.tx0 + 1, m.ty0 + 1], [m.tx1 - 1, m.ty0 + 1], [m.tx0 + 1, m.ty1 - 1], [m.tx1 - 1, m.ty1 - 1]]) a.candle(x, y);
    a.urn(m.tx0 + 2, m.ty1); a.urn(m.tx1 - 2, m.ty1);
  } },
  cursed: { type: 'cursed', size: [15, 17, 11, 11], build(m, a) {
    a.thing({ kind: 'cursed', x: m.dcx * TILE + 8, y: m.dcy * TILE + 12, armed: false, opened: false, t: 0 });
    for (const [x, y] of [[m.dcx - 4, m.dcy - 2], [m.dcx + 4, m.dcy - 2], [m.dcx - 4, m.dcy + 2], [m.dcx + 4, m.dcy + 2]]) a.pillar(x, y);
    a.moss = 0.4;
  } },
  trial: { type: 'trial', size: [17, 19, 11, 13], build(m, a) {
    a.thing({ kind: 'obelisk', x: m.dcx * TILE + 8, y: (m.dcy - 1) * TILE + 2, state: 'idle', time: 0, spawnT: 0 });
    a.block(m.dcx, m.dcy - 2);
    for (const [x, y] of [[m.tx0 + 3, m.ty0 + 2], [m.tx1 - 3, m.ty0 + 2], [m.tx0 + 3, m.ty1 - 2], [m.tx1 - 3, m.ty1 - 2]]) a.pillar(x, y);
  } },
  duel: { type: 'duel', size: [15, 17, 11, 13], build(m, a) {
    a.thing({ kind: 'duelstatue', x: m.dcx * TILE + 8, y: (m.dcy - 1) * TILE + 2, woke: false });
    a.block(m.dcx, m.dcy - 2);
    for (const [x, y] of [[m.tx0 + 1, m.ty0 + 1], [m.tx1 - 1, m.ty0 + 1]]) a.candle(x, y);
    a.statue(m.tx0 + 2, m.ty1 - 1); a.statue(m.tx1 - 2, m.ty1 - 1);
  } },
  altar: { type: 'altar', size: [15, 15, 11, 11], build(m, a, r) {
    a.thing({ kind: 'moonaltar', x: m.dcx * TILE + 8, y: (m.dcy - 2) * TILE + 6 });
    for (let x = m.dcx - 1; x <= m.dcx + 1; x++) a.block(x, m.dcy - 3);
    // 3 pacts (4 if someone in the party has the Dark Pact skill)
    const n = 3 + ((G.knights?.length ? G.knights : [G.player]).some(k => G.ctxRun ? G.ctxRun(k, () => treeStats().pactPick) : treeStats().pactPick) ? 1 : 0);
    const keys = Object.keys(PACTS), picks = [];
    while (picks.length < n && keys.length) picks.push(keys.splice(Math.floor(Math.random() * keys.length), 1)[0]);
    picks.forEach((bk, i) => a.thing({ kind: 'pedestal', pact: bk, price: 0, group: 'altar' + m.id, x: m.dcx * TILE + 8 + (i - (n - 1) / 2) * 44, y: (m.dcy + 1) * TILE + 10 }));
    for (const [x, y] of [[m.tx0 + 1, m.ty0 + 1], [m.tx1 - 1, m.ty0 + 1], [m.tx0 + 1, m.ty1 - 1], [m.tx1 - 1, m.ty1 - 1]]) a.candle(x, y);
  } },
  adventurer: { type: 'adventurer', size: [13, 15, 11, 11], build(m, a, r) {
    const want = BASE_MATS[Math.floor(r() * BASE_MATS.length)];
    a.thing({ kind: 'campfire', x: (m.dcx + 2) * TILE + 8, y: (m.dcy - 2) * TILE + 12 });
    a.block(m.dcx + 2, m.dcy - 2);
    a.thing({ kind: 'npc', who: 'adventurer', want, n: 3, done: false, x: (m.dcx - 1) * TILE + 8, y: (m.dcy - 2) * TILE + 12 });
    a.crate(m.tx0 + 1, m.ty1 - 1); a.urn(m.tx1 - 1, m.ty1 - 1);
  } },
  mimic: { type: 'mimic', size: [11, 11, 9, 9], build(m, a) { // a perfect copy of the treasure room
    a.thing({ kind: 'chest', x: m.dcx * TILE + 8, y: m.dcy * TILE + 12, opened: false, t: 1, item: true, mimic: true });
    for (const [x, y] of [[m.tx0 + 1, m.ty0 + 1], [m.tx1 - 1, m.ty0 + 1], [m.tx0 + 1, m.ty1 - 1], [m.tx1 - 1, m.ty1 - 1]]) a.candle(x, y);
    a.carpet = true;
  } },
  secret: { type: 'secret', size: [11, 11, 9, 9], build(m, a) {
    a.thing({ kind: 'chest', x: (m.dcx - 2) * TILE + 8, y: m.dcy * TILE + 12, opened: false, t: 1, item: true });
    a.thing({ kind: 'goldpile', x: (m.dcx + 2) * TILE + 8, y: m.dcy * TILE + 12, taken: false });
    for (const [x, y] of [[m.tx0 + 1, m.ty0 + 1], [m.tx1 - 1, m.ty0 + 1], [m.tx0 + 1, m.ty1 - 1], [m.tx1 - 1, m.ty1 - 1]]) a.candle(x, y);
    a.moss = 0.8;
  } },
};

// The mimic: opening the chest wakes it up and locks the room.
export function wakeMimic(c) {
  const m = c.room;
  G.level.things.splice(G.level.things.indexOf(c), 1);
  const e = new Enemy('mimic', c.x, c.y - 2);
  e.hp = e.maxHp = Math.round(e.maxHp * G.hpMul);
  e.onDeath = d => { G.level.things.push({ kind: 'chest', x: d.x, y: d.y + 6, opened: false, t: 0, item: true, room: m }); };
  G.enemies.push(e);
  banner("IT'S A MIMIC!", 'red'); sfx.bruteWind(); shake3();
  startFight(m, [], () => banner('THE MIMIC DROPPED ITS TREASURE', 'gold'));
}
const shake3 = () => { G.shake = Math.max(G.shake || 0, 3); };

// A gift waiting on the next floor from the adventurer you helped.
export function placeGifts(start) {
  if (!G.run || !G.run.owed) return;
  for (let i = 0; i < G.run.owed; i++) G.level.things.push({ kind: 'chest', x: (start.dcx - 2 + i * 4) * TILE + 8, y: (start.dcy - 2) * TILE + 12, opened: false, t: 1, item: true, gift: true, room: start });
  G.run.owed = 0;
  setTimeout(() => banner('A GIFT FROM THE ADVENTURER', 'gold'), 1800);
}

// ---------------- per-frame (only the room you're in)
export function updateSpecials(dt, rooms) { // rooms: the rooms that have a knight in them
  for (const t of G.level.things) {
    const sp = SPECIAL[t.kind];
    if (!sp) continue;
    t.t = (t.t || 0) + dt;
    if (sp.update && rooms.has(t.room)) sp.update(t, dt, t.room);
  }
}
// Text for the top HUD while something special is going on (the trial countdown).
export function specialHUD() {
  const z = G.zone;
  if (!z || z.hall || !G.level) return null;
  const o = G.level.things.find(t => t.kind === 'obelisk' && t.room === z && t.state === 'running');
  return o ? 'SURVIVE  ' + Math.ceil(o.time) : null;
}

// ---------------- the things themselves
export const SPECIAL = {
  // A stone pedestal with something floating over it: gear to buy, a rune to take, a potion, or a pact orb.
  pedestal: {
    range: 20,
    label(t) {
      if (t.sold || t.gone) return null;
      if (t.group && (t.picked || []).includes(me())) return null; // you already chose here
      if (t.pact && (G.bless || []).includes(t.pact)) return null;
      if (t.pact) return G.shadowLoose?.(G.player) ? G.looseMsg(G.player) : 'ACCEPT THE PACT';
      if (t.shards) return 'BUY';
      return t.price ? 'BUY  ' + priceFor(t) + 'G' : 'TAKE';
    },
    use(t) {
      if (t.pact && G.shadowLoose?.(G.player)) { addText(t.x, t.y - 34, G.looseMsg(G.player), '#ff8ae0', true); sfx.fizzle(); return; } // a pact would corrupt you more
      if (t.shards) { // the Workshop's shard shop (workshop.js): paid in Moonstone shards, sold out for the day
        if ((G.materials[SHARD] || 0) < t.shards) { t.deny = G.t; sfx.fizzle(); return; }
        G.materials[SHARD] -= t.shards; sfx.buy(); t.sold = true; t.t = 0;
        const day = G.ws?.day; if (G.shopSold?.day !== day) G.shopSold = { day, list: [] }; G.shopSold.list.push(t.daily);
        giveGear(t.item, t.x, t.y, 'BOUGHT'); spark(t.x, t.y - 18, 4, '#7fe8ff', 16, 100);
        return;
      }
      const price = priceFor(t);
      if (price && G.gold < price) { addText(t.x, t.y - 34, 'NOT ENOUGH GOLD', '#ff5c6c', true); sfx.fizzle(); return; }
      G.gold -= price; if (price) sfx.buy();
      t.sold = true; t.t = 0;
      if (t.potion) { G.player.heal(Math.round(G.player.maxHp * 0.5)); sfx.heal(); addText(t.x, t.y - 34, 'HEALED', '#7dff9a', true); }
      else if (t.pact) { addBlessing(t.pact); G.addCorruption?.(G.player, PACT_COST); const b = blessingDef(t.pact); banner(b.name.toUpperCase(), 'gold'); addText(t.x, t.y - 36, b.desc.toUpperCase(), b.color, true); sfx.chime(); sfx.crystal(); ring(G.player.x, G.player.y, b.color, 4, 40, 0.5); ring(G.player.x, G.player.y, '#b05fff', 2, 28, 0.4); }
      else giveGear(t.item, t.x, t.y, t.price ? 'BOUGHT' : 'THE WITCH GIVES YOU');
      spark(t.x, t.y - 18, 4, '#ffe066', 16, 100);
      if (t.group) { const picked = [...(t.picked || []), me()]; for (const o of G.level.things) if (o.group === t.group) o.picked = picked;
        if (picked.length >= partySize()) for (const o of G.level.things) if (o !== t && o.group === t.group && !o.sold) { o.gone = true; o.t = 0; spark(o.x, o.y - 18, 4, '#b77bff', 12, 80); } }
      if (t.group?.startsWith('witch')) { const w = G.level.things.find(o => o.who === 'witch' && o.room === t.room); if (w) w.say = 'USE IT WELL, DEARIE'; }
    },
    draw(ctx, t) {
      const x = Math.round(t.x), y = Math.round(t.y);
      const done = t.group && (t.picked || []).includes(G.player.kid ?? 0); // you already chose: the rest look faded to you
      // stone pedestal
      const lift = itemOn(ctx, 'pedestal2', x, y + 1) ? 10 : 0;
      if (!lift) { R(ctx, x - 7, y - 12, 14, 13, OUT); R(ctx, x - 6, y - 11, 12, 3, '#7a7393'); R(ctx, x - 6, y - 11, 12, 1, '#a39db8');
      R(ctx, x - 4, y - 8, 8, 6, '#5e5872'); R(ctx, x - 4, y - 8, 2, 6, '#6b6480'); R(ctx, x - 6, y - 2, 12, 2, '#4a4560'); }
      if (t.gone && t.t > 0.3) return;
      if (t.sold) return;
      const bob = Math.round(Math.sin(G.t * 3 + x) * 1.5), cy = y - 24 - lift + bob;
      ctx.globalAlpha = t.gone ? Math.max(0, 1 - t.t / 0.3) : done ? 0.35 : 1;
      // glow under the item
      ctx.globalAlpha *= 0.35; ctx.fillStyle = t.pact ? blessingDef(t.pact).color : t.potion ? '#ff5c6c' : t.item.startsWith('rune_') ? '#b77bff' : '#ffe066';
      ctx.beginPath(); ctx.ellipse(x, y - 12 - lift, 7, 2, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = t.gone ? Math.max(0, 1 - t.t / 0.3) : done ? 0.35 : 1;
      if (t.pact) drawBlessOrb(ctx, x, cy, blessingDef(t.pact).color);
      else if (t.potion) drawPotion(ctx, x, cy);
      else if (!ARMOR[t.item] || !drawWornSize(ctx, t.item, x, cy)) { const ic = iconOf(t.item), s0 = t.item.startsWith("rune_") ? 26 : ACCESSORIES[t.item] || WEAPONS[t.item]?.base === 'glaive' ? 20 : WEAPONS[t.item]?.base === 'gauntlets' ? ic.width : ic.width > 40 ? ic.width : 40, s = crisp(s0 / ic.width) * ic.width; ctx.imageSmoothingEnabled = false; ctx.drawImage(ic, Math.round(x - s / 2), Math.round(cy - s / 2), s, s); }
      ctx.globalAlpha = 1;
      if (t.gone) return;
      if (t.price) { const p = priceFor(t); pixelText(ctx, p + 'G', x, y + 3, G.gold >= p ? '#ffd34a' : '#ff5c6c'); }
      if (t.shards) { // the price in shards, with a little shard; it shakes when you can't pay
        const ok = (G.materials[SHARD] || 0) >= t.shards, j = G.t - (t.deny || -9) < 0.4 ? Math.round(Math.sin(G.t * 60) * 2) : 0, s = String(t.shards), px = x + j - s.length * 2 + 3;
        pixelText(ctx, s, px - 4, y + 3, ok ? '#7fe8ff' : '#ff5c6c');
        R(ctx, px + s.length * 2, y, 3, 5, OUT); R(ctx, px + s.length * 2 + 1, y + 1, 1, 3, '#7fe8ff');
      }
      if (G.interact && G.interact.t === t) { // name (and what it does) over the nearest one
        const name = t.pact ? blessingDef(t.pact).name.toUpperCase() : t.potion ? 'HEALING POTION' : baseName(t.item).toUpperCase();
        const desc = t.pact ? blessingDef(t.pact).desc.toUpperCase() : t.potion ? 'HEALS HALF YOUR HP' : null;
        pixelText(ctx, name, x, cy - (t.pact ? 29 : 22), '#ffffff');
        if (desc) pixelText(ctx, desc, x, cy - (t.pact ? 22 : 15), t.pact ? blessingDef(t.pact).color : '#7dff9a');
        if (t.pact) pixelText(ctx, 'COSTS ' + PACT_COST + ' CORRUPTION', x, cy - 15, '#c48cff');
      }
    },
    light: t => (t.sold || t.gone) ? null : [t.x, t.y - 24, 34, 0.6, t.pact ? blessingDef(t.pact).color : t.potion ? '#ff5c6c' : '#ffe066', 0.2],
  },

  // People. They talk when you come close.
  npc: {
    range: 26, talk: 60,
    label(t) {
      if (t.who !== 'adventurer' || t.done) return null;
      return `GIVE ${t.n} ${t.want.toUpperCase()}`;
    },
    use(t) { // the adventurer's request
      if (haveType(t.want) < t.n) { t.say = `YOU DON'T HAVE ${t.n} ${t.want.toUpperCase()}...`; sfx.fizzle(); return; }
      let left = t.n;
      for (let q = 0; q < 3 && left > 0; q++) { const k = matKey(t.want, q), take = Math.min(left, have(k)); G.materials[k] -= take; left -= take; }
      t.done = true; sfx.chime();
      if (G.depth >= FLOORS) { t.say = "THANK YOU! TAKE THIS, IT'S ALL I HAVE"; reward(t, t.x + 22, t.y + 8, { gold: 10 }); }
      else { t.say = "THANK YOU! I'LL REPAY YOU ON THE NEXT FLOOR"; if (G.run) G.run.owed = (G.run.owed || 0) + 1; }
    },
    update(t) {
      if (!t.say) t.say = { merchant: 'COIN FOR WARES, TRAVELER', witch: 'CHOOSE ONE, DEARIE. ONLY ONE.' }[t.who] ||
        (t.done ? '' : `I LOST MY PACK... SPARE ${t.n} ${t.want.toUpperCase()}?`);
    },
    draw(ctx, t) {
      if (t.who === 'merchant') drawMerchant(ctx, t); else if (t.who === 'witch') drawWitch(ctx, t); else drawAdventurer(ctx, t);
      if (G.player && dist(t.x, t.y, G.player.x, G.player.y) < 60 && t.say) pixelText(ctx, t.say, t.x, t.y - (t.who === 'adventurer' ? 46 : 62), '#eafffa');
    },
    light: t => t.who === 'merchant' ? [t.x + 12, t.y - 26, 60, 0.8, '#ffb35c', 0.25] : null,
  },
  cauldron: {
    draw(ctx, t) {
      const x = Math.round(t.x), y = Math.round(t.y);
      if (itemTall(ctx, 'cauldron', x, y + 1)) { fxLoop(ctx, 'steam', '#7fe05a', x, y - 24, { s: 0.5, a: 0.5, fps: 9 }); return; }
      R(ctx, x - 9, y - 11, 18, 12, OUT); R(ctx, x - 8, y - 10, 16, 10, '#2c2836'); R(ctx, x - 8, y - 10, 16, 2, '#4a4458');
      R(ctx, x - 7, y - 10, 14, 2, '#6fd34a');
      for (let i = 0; i < 3; i++) { const k = (G.t * 1.5 + i * 0.33) % 1; R(ctx, x - 4 + i * 4, Math.round(y - 11 - k * 5), 2, 2, k > 0.8 ? '#c9ff8a' : '#6fd34a'); }
      R(ctx, x - 10, y - 3, 3, 3, '#ff7a2a'); R(ctx, x + 7, y - 3, 3, 3, '#ff7a2a'); R(ctx, x - 6, y, 12, 1, '#ffb35c'); // fire under it
      if (Math.random() < 0.2) G.particles.push({ x: x + rand(-5, 5), y, z: 12, vx: 0, vy: 0, vz: 14, grav: -4, life: 0.9, max: 0.9, color: '#6fd34a', size: 1 });
    },
    light: t => [t.x, t.y - 10, 50, 0.7, '#6fd34a', 0.25],
  },

  // Gambling shrine: a golden idol. Feed it gold, it spins three reels.
  gamble: {
    range: 30,
    label: t => t.spin > 0 ? null : t.uses >= (t.max || 4) ? null : `GAMBLE  ${Math.round((10 + t.uses * 5) * goldScale())}G`,
    use(t) {
      const cost = Math.round((10 + t.uses * 5) * goldScale());
      if (G.gold < cost) { addText(t.x, t.y - 40, 'NOT ENOUGH GOLD', '#ff5c6c', true); sfx.fizzle(); return; }
      G.gold -= cost; t.uses++; t.spin = 1.1; t.cost = cost; t.luck = !!treeStats().gambleLuck; t.max = Math.max(t.max || 4, 4 + (treeStats().gambleUses || 0)); // (Double or Nothing) sfx.chime();
    },
    update(t, dt) {
      if (t.spin <= 0) return;
      t.spin -= dt;
      if (Math.floor(t.spin * 12) !== Math.floor((t.spin + dt) * 12)) sfx.pickup();
      if (t.spin > 0) return;
      let r = Math.random(); const x = t.x, y = t.y + 14;
      if (t.luck && r < 0.35) r = 0.35 + Math.random() * 0.65; // Idol's Favor: it almost never comes up empty
      if (r < 0.35) { t.result = 'NOTHING... THE IDOL LAUGHS'; sfx.fizzle(); }
      else if (r < 0.57) { t.result = 'DOUBLE GOLD!'; coins(Math.round(t.cost * 2 / goldScale()), x, y); sfx.crystal(); }
      else if (r < 0.8) { t.result = 'MATERIALS'; mats(5, x, y); sfx.chest(); }
      else if (r < 0.9) { t.result = 'ESSENCE!'; for (let i = 0; i < 2; i++) spawnDrop(matKey(ESSENCES[randi(0, ESSENCES.length - 1)], 1), x, y); sfx.crystal(); }
      else if (r < 0.97) { t.result = 'JACKPOT: GEAR!'; giveGear(rollGear({ boost: 1.5 }), x, y, 'JACKPOT'); }
      else { t.result = 'A MOONSTONE SHARD!'; spawnDrop(SHARD, x, y); sfx.chime(); }
      addText(t.x, t.y - 46, t.result, '#ffd34a', true);
      if (t.uses >= (t.max || 4)) setTimeout(() => addText(t.x, t.y - 56, 'THE IDOL GOES QUIET', '#857d97', true), 900);
      ring(t.x, t.y - 20, '#ffd34a', 3, 30, 0.4);
    },
    draw(ctx, t) {
      const x = Math.round(t.x), y = Math.round(t.y), on = t.uses < (t.max || 4), hop = t.spin > 0 ? Math.round(Math.sin(G.t * 40)) : 0;
      if (itemTall(ctx, 'idol', x + hop, y + 1, on ? undefined : { dye: '#1a1820', dyeA: 0.55 })) {
        if (t.spin > 0 && Math.floor(G.t * 12) % 2) for (const dx of [-6, 5]) R(ctx, x + hop + dx, y - 38, 2, 2, '#ffffff'); // its eyes flash
        if (t.spin > 0) fxLoop(ctx, 'twinkle', '#ffd34a', x, y - 40, { s: 0.9 });
        else if (t.t < 0.7 && t.result) fxOnce(ctx, 'collect', '#ffd34a', t.t / 0.7, x, y - 32, { s: 1.1 });
      } else {
      R(ctx, x - 15, y - 8, 30, 9, OUT); R(ctx, x - 14, y - 7, 28, 7, '#5e5872'); R(ctx, x - 14, y - 7, 28, 1, '#8a83a0'); // plinth
      // golden idol head
      R(ctx, x - 11, y - 34, 22, 27, OUT);
      R(ctx, x - 10, y - 33, 20, 25, on ? '#c98a1a' : '#7a6a4a'); R(ctx, x - 10, y - 33, 20, 3, on ? '#ffd34a' : '#9a8a6a'); R(ctx, x - 10, y - 33, 3, 25, on ? '#e8b030' : '#8a7a5a');
      R(ctx, x - 13, y - 38, 26, 5, OUT); R(ctx, x - 12, y - 37, 24, 3, on ? '#ffd34a' : '#9a8a6a'); // crown band
      for (const dx of [-9, -3, 3, 9]) { R(ctx, x + dx - 1, y - 42, 3, 4, OUT); R(ctx, x + dx, y - 41, 1, 3, on ? '#ffe9a0' : '#9a8a6a'); }
      R(ctx, x - 7, y - 27, 5, 4, OUT); R(ctx, x + 2, y - 27, 5, 4, OUT); // eyes: gems
      const eye = t.spin > 0 ? (Math.floor(G.t * 16) % 2 ? '#ff4d5e' : '#7fe8ff') : on ? '#ff4d5e' : '#3a2a2a';
      R(ctx, x - 6, y - 26, 3, 2, eye); R(ctx, x + 3, y - 26, 3, 2, eye);
      R(ctx, x - 5, y - 18, 10, 6, OUT); R(ctx, x - 4, y - 17, 8, 1, '#1b1626'); R(ctx, x - 4, y - 15, 8, 2, on ? '#8a5a1a' : '#4a3a2a'); } // mouth / coin slot
      // the reels
      if (t.spin > 0 || (t.t < 2.5 && t.result)) {
        const sym = ['#ffd34a', '#ff4d5e', '#7fe8ff', '#7dff9a', '#b77bff'], SYM = ['coin0', 'heartgem', 'moonorb', 'healorb', 'skull2'];
        for (let i = 0; i < 3; i++) {
          const rx = x - 13 + i * 9, ry = y - 58;
          if (FA.items) { // three little windows with a picture in each
            const X = x - 24 + i * 16, Y = y - 78, k = t.spin > 0 ? Math.floor(G.t * 20 + i * 3) % 5 : (t.uses * 3 + i) % 5;
            R(ctx, X, Y, 16, 16, OUT); R(ctx, X + 1, Y + 1, 14, 14, '#8a6a2a'); R(ctx, X + 2, Y + 2, 12, 12, '#1b1626'); const im = item(SYM[k]), s = Math.min(1, 10 / Math.max(im.width, im.height)); itemAt(ctx, SYM[k], X + 8, Y + 8, { s }); continue;
          }
          R(ctx, rx, ry, 8, 10, OUT); R(ctx, rx + 1, ry + 1, 6, 8, '#e6dfc8');
          const k = t.spin > 0 ? Math.floor(G.t * 20 + i * 3) % 5 : (t.uses * 3 + i) % 5;
          R(ctx, rx + 2, ry + 3, 4, 4, sym[k]);
        }
      }
      if (on && Math.random() < 0.06) G.particles.push({ x: x + rand(-10, 10), y, z: rand(10, 34), vx: 0, vy: 0, vz: 6, grav: 0, life: 0.5, max: 0.5, color: '#fff3b0', size: 1 });
    },
    light: t => [t.x, t.y - 22, 64, 0.8, '#ffd34a', t.uses < (t.max || 4) ? 0.3 : 0.08],
  },

  // Cursed chest: wrapped in chains, oozing purple. Opening it locks the doors and calls elite guardians.
  cursed: {
    range: 22,
    label: t => t.armed ? null : 'OPEN',
    use(t) {
      t.armed = true; t.t = 0;
      banner('A CURSE! THE GUARDIANS WAKE', 'red'); sfx.bruteWind(); shake3();
      ring(t.x, t.y - 6, '#b05fd0', 5, 60, 0.6);
      startFight(t.room, [foesFor(2 + Math.min(2, Math.round(G.tier) - 1), 2)], () => {
        t.opened = true; t.t = 0; sfx.chest(); banner('THE CURSE IS BROKEN', 'gold');
        giveGear(rollGear({ boost: 1 }), t.x, t.y);
        coins(14, t.x, t.y); for (let i = 0; i < 2; i++) spawnDrop(matKey(ESSENCES[randi(0, ESSENCES.length - 1)], G.tierBase > 1 && Math.random() < 0.35 ? 2 : 1), t.x, t.y);
        spark(t.x, t.y, 8, '#e0b0ff', 24, 130, 0.7);
      });
    },
    draw(ctx, t) {
      const img = t.opened ? S.chestOpen : S.chest, x = Math.round(t.x), y = Math.round(t.y);
      if (!t.opened) fxLoop(ctx, 'darkfire', '#9a4ad8', x, y - 1, { s: 0.42, a: 0.55, fps: 10 });
      if (itemOn(ctx, t.opened ? 'cursedOpen' : 'cursed', x + (t.armed && !t.opened ? Math.round(Math.sin(G.t * 30)) : 0), y + 1)) return;
      ctx.drawImage(img, x - img.width / 2, y - img.height);
      if (!t.opened) { // purple tint, chains and a skull lock
        ctx.fillStyle = '#b05fd0'; ctx.globalAlpha = 0.35 + 0.15 * Math.sin(G.t * 4); ctx.fillRect(x - img.width / 2 + 1, y - img.height + 1, img.width - 2, img.height - 2); ctx.globalAlpha = 1;
        for (let i = 0; i < img.width; i += 2) { R(ctx, x - img.width / 2 + i, y - img.height + 2 + Math.floor(i * 0.5), 2, 1, '#8a83a0'); R(ctx, x + img.width / 2 - i - 2, y - img.height + 2 + Math.floor(i * 0.5), 2, 1, '#c4bfd6'); }
        R(ctx, x - 3, y - 8, 6, 5, OUT); R(ctx, x - 2, y - 7, 4, 3, '#e6dfc8'); R(ctx, x - 1, y - 6, 1, 1, '#1b1626'); R(ctx, x + 1, y - 6, 1, 1, '#1b1626');
        if (Math.random() < 0.25) G.particles.push({ x: x + rand(-7, 7), y, z: rand(0, 6), vx: 0, vy: 0, vz: rand(8, 20), grav: -6, life: 0.8, max: 0.8, color: Math.random() < 0.5 ? '#b05fd0' : '#5a2a99', size: 1 });
      }
    },
    light: t => t.opened ? null : [t.x, t.y - 6, 54, 0.7, '#b05fd0', 0.3],
  },

  // Trial obelisk: survive 30 seconds of monsters that never stop coming.
  obelisk: {
    range: 30,
    label: t => t.state === 'idle' ? 'BEGIN THE TRIAL' : null,
    use(t) {
      t.state = 'running'; t.time = 30; t.spawnT = 0.5;
      lockRoom(t.room, true);
      banner('SURVIVE 30 SECONDS', 'red'); sfx.wave(); shake3();
      ring(t.x, t.y - 20, '#ff6a4a', 5, 70, 0.6);
    },
    update(t, dt, m) {
      if (t.state !== 'running' || (G.knights?.length ? G.knights : [G.player]).every(k => k.dead)) return;
      t.time -= dt; t.spawnT -= dt;
      const alive = G.enemies.filter(e => !e.dead && !e.prop).length + G.glyphs.filter(g => !g.spawned).length;
      if (t.spawnT <= 0 && alive < 8) {
        t.spawnT = 3.4 - Math.min(1.2, (30 - t.time) * 0.04);
        for (const kind of foesFor(randi(2, 3), 0)) {
          let x = 0, y = 0;
          for (let k = 0; k < 30; k++) { x = rand(m.px0 + 16, m.px1 - 16); y = rand(m.py0 + 16, m.py1 - 10); if (!(G.knights?.length ? G.knights : [G.player]).some(o => !o.dead && dist(x, y, o.x, o.y) < 70)) break; }
          G.glyphs.push({ kind, x, y, t: rand(-0.3, 0), spawned: false });
        }
        sfx.spawn();
      }
      if (t.time <= 0) {
        t.state = 'done';
        G.glyphs = G.glyphs.filter(g => g.spawned);
        for (const e of G.enemies) if (!e.dead && !e.prop) e.die();
        G.projectiles = G.projectiles.filter(b => b.owner !== 'enemy');
        lockRoom(m, false); sfx.clear(); reviveAll(m);
        banner('TRIAL COMPLETE', 'gold');
        reward(t, t.x, t.y + 26, { gold: 12 });
      }
    },
    draw(ctx, t) {
      const x = Math.round(t.x), y = Math.round(t.y), run = t.state === 'running', done = t.state === 'done';
      if (FA.on && FA.items) {
        const k = run ? t.time / 30 : 0;
        if (run) { fxLoop(ctx, 'flamering', '#ff7a3a', x, y - 2, { s: 0.75, sy: 0.55, a: 0.8 }); for (let i = 0; i < 30; i++) { const a = -Math.PI / 2 + i / 30 * TAU; R(ctx, Math.round(x + Math.cos(a) * 30) - 1, Math.round(y - 2 + Math.sin(a) * 15) - 1, 2, 2, i / 30 < k ? '#ffb35c' : '#3a2530'); } }
        itemTall(ctx, 'obelisk', x, y + 2, done ? { dye: '#15131c', dyeA: 0.6 } : undefined);
        if (run) { ctx.globalAlpha = 0.35 + 0.35 * Math.sin(G.t * 9); itemOn(ctx, 'obelisk', x, y + 2, { dye: '#ff5a3a', dyeA: 0.7 }); ctx.globalAlpha = 1; }
        return;
      }
      R(ctx, x - 9, y - 4, 18, 5, OUT); R(ctx, x - 8, y - 3, 16, 3, '#5e5872');
      R(ctx, x - 6, y - 40, 12, 37, OUT); R(ctx, x - 5, y - 39, 10, 35, '#2c2836'); R(ctx, x - 5, y - 39, 2, 35, '#4a4458');
      R(ctx, x - 3, y - 44, 6, 5, OUT); R(ctx, x - 2, y - 43, 4, 4, '#2c2836');
      const c = done ? '#4a4458' : run ? (Math.floor(G.t * 6) % 2 ? '#ff4d5e' : '#ff8a3d') : '#ff6a4a';
      // crossed swords sigil
      for (let i = 0; i < 9; i++) { R(ctx, x - 4 + i, y - 32 + i, 1, 1, c); R(ctx, x + 4 - i, y - 32 + i, 1, 1, c); }
      R(ctx, x - 1, y - 18, 3, 1, c); R(ctx, x, y - 20, 1, 5, c); // hourglass base
      if (run) { // sand ring of the countdown
        const k = t.time / 30;
        ctx.strokeStyle = '#ff8a3d'; ctx.lineWidth = 2; ctx.globalAlpha = 0.8;
        ctx.beginPath(); ctx.ellipse(x, y - 2, 18, 8, 0, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.stroke(); ctx.globalAlpha = 1;
      }
    },
    light: t => t.state === 'done' ? null : [t.x, t.y - 26, t.state === 'running' ? 90 : 50, 0.8, '#ff6a4a', t.state === 'running' ? 0.35 : 0.2],
  },

  // Statue duel: a champion frozen in stone. Challenge it and it comes alive as an elite.
  duelstatue: {
    range: 30,
    label: t => t.woke ? null : 'CHALLENGE THE CHAMPION',
    use(t) {
      t.woke = true; t.t = 0;
      dust(t.x, t.y, 20, '#8a83a0'); spark(t.x, t.y, 20, '#c4bfd6', 20, 140); sfx.boom(); shake3();
      banner('THE CHAMPION AWAKENS', 'red');
      G.glyphs.push({ kind: dungeon().key === 'gloam' ? (G.tier >= 6 ? 'mosshulk' : 'stagknight') : dungeon().key === 'hollows' ? (G.tier >= 4 ? 'prismknight' : 'sentinel') : G.tier >= 1.5 ? 'brute' : 'skeleton', x: t.x, y: t.y + 18, t: 0.2, spawned: false, elite: true, big: true });
      startFight(t.room, [], () => { banner('CHAMPION DEFEATED', 'gold'); reward(t, t.x, t.y + 24, { gold: 12 }); });
    },
    draw(ctx, t) {
      const x = Math.round(t.x), y = Math.round(t.y);
      if (FA.items) {
        if (t.woke) { itemOn(ctx, 'rubble2', x, y + 1); return; }
        itemTall(ctx, 'champion', x, y + 1); const g = 0.4 + 0.6 * Math.abs(Math.sin(G.t * 1.6)); ctx.globalAlpha = g; R(ctx, x - 3, y - 52, 2, 1, '#ff6a4a'); R(ctx, x + 1, y - 52, 2, 1, '#ff6a4a'); ctx.globalAlpha = 1; return;
      }
      R(ctx, x - 11, y - 8, 22, 9, OUT); R(ctx, x - 10, y - 7, 20, 7, '#5e5872'); R(ctx, x - 10, y - 7, 20, 1, '#8a83a0');
      if (t.woke) { for (const [dx, dy] of [[-6, -9], [3, -10], [7, -9], [-2, -11]]) { R(ctx, x + dx - 1, y + dy - 1, 4, 3, OUT); R(ctx, x + dx, y + dy, 2, 1, '#8a83a0'); } return; }
      // an armored warrior holding a greatsword point-down
      R(ctx, x - 7, y - 38, 14, 31, OUT);
      R(ctx, x - 6, y - 37, 12, 9, '#8a83a0'); R(ctx, x - 6, y - 37, 12, 2, '#a39db8'); R(ctx, x - 4, y - 33, 8, 1, '#3a3450'); // helm + visor
      R(ctx, x - 6, y - 28, 12, 12, '#6b6480'); R(ctx, x - 6, y - 28, 3, 12, '#8a83a0'); R(ctx, x - 1, y - 26, 2, 8, '#4a4458');
      R(ctx, x - 5, y - 16, 4, 8, '#5e5872'); R(ctx, x + 1, y - 16, 4, 8, '#5e5872');
      R(ctx, x + 6, y - 30, 3, 26, OUT); R(ctx, x + 7, y - 29, 1, 24, '#c4bfd6'); R(ctx, x + 4, y - 31, 7, 2, '#6b6480'); // sword
      const glow = 0.5 + 0.5 * Math.sin(G.t * 3);
      ctx.globalAlpha = glow; R(ctx, x - 3, y - 33, 2, 1, '#ff6a4a'); R(ctx, x + 1, y - 33, 2, 1, '#ff6a4a'); ctx.globalAlpha = 1;
      R(ctx, x - 6, y - 12, 3, 2, '#3b5a33');
    },
    light: t => t.woke ? null : [t.x, t.y - 30, 30, 0.6, '#ff6a4a', 0.15],
  },

  // Moon altar: just the centerpiece; the blessings sit on pedestals in front of it.
  moonaltar: {
    draw(ctx, t) {
      const x = Math.round(t.x), y = Math.round(t.y);
      if (FA.items) { fxLoop(ctx, 'motes', '#c4f5ff', x, y - 40, { s: 0.9, a: 0.7, fps: 8 }); itemTall(ctx, 'moonaltar', x, y + 1); return; }
      R(ctx, x - 22, y - 16, 44, 17, OUT); R(ctx, x - 21, y - 15, 42, 15, '#8a83a0'); R(ctx, x - 21, y - 15, 42, 3, '#c4bfd6'); R(ctx, x - 21, y - 3, 42, 3, '#5e5872');
      R(ctx, x - 6, y - 32, 13, 17, OUT); R(ctx, x - 5, y - 31, 11, 16, '#a39db8');
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(x + 0.5, y - 40, 8, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e8f8ff'; ctx.beginPath(); ctx.arc(x + 0.5, y - 40, 7, 0, TAU); ctx.fill();
      ctx.fillStyle = '#8a83a0'; ctx.beginPath(); ctx.arc(x + 3.5, y - 42, 6, 0, TAU); ctx.fill(); // crescent
      if (Math.random() < 0.15) G.particles.push({ x: x + rand(-18, 18), y, z: rand(0, 14), vx: 0, vy: 0, vz: 10, grav: 0, life: 0.8, max: 0.8, color: '#c4f5ff', size: 1 });
    },
    light: t => [t.x, t.y - 30, 90, 0.8, '#c4f5ff', 0.3],
  },

  campfire: {
    draw(ctx, t) {
      const x = Math.round(t.x), y = Math.round(t.y);
      if (itemOn(ctx, 'firewood', x, y + 3)) { fxLoop(ctx, 'campfire', '#ff8a2a', x, y - 2, { s: 0.42, fps: 13 }); return; }
      for (const [dx, dy] of [[-6, 0], [4, -1], [-1, 1]]) { R(ctx, x + dx - 1, y + dy - 2, 8, 3, OUT); R(ctx, x + dx, y + dy - 1, 6, 1, '#6b4a2a'); }
      for (let i = 0; i < 4; i++) {
        const f = Math.sin(G.t * 14 + i * 2), h = 5 + Math.round(f * 2) + (i % 2) * 2, fx = x - 4 + i * 3;
        R(ctx, fx - 1, y - h - 2, 3, h, '#c23a1d'); R(ctx, fx, y - h - 1, 1, h - 1, '#f07a2a'); R(ctx, fx, y - 4, 1, 2, '#ffd36a');
      }
      if (Math.random() < 0.15) G.particles.push({ x: x + rand(-3, 3), y, z: 8, vx: rand(-5, 5), vy: 0, vz: 20, grav: -10, life: 0.7, max: 0.7, color: '#ffb35c', size: 1 });
    },
    light: t => [t.x, t.y - 6, 80 + Math.sin(G.t * 12) * 4, 0.9, '#ff8a3d', 0.35],
  },

  goldpile: {
    range: 22,
    label: t => t.taken ? null : 'TAKE THE GOLD',
    use(t) { t.taken = true; coins(25, t.x, t.y); sfx.crystal(); },
    draw(ctx, t) {
      if (t.taken) return;
      const x = Math.round(t.x), y = Math.round(t.y);
      if (itemOn(ctx, 'treasure', x, y + 1)) { if (Math.floor(G.t * 3) % 4 === 0) R(ctx, x + Math.round(rand(-9, 9)), y - Math.round(rand(2, 16)), 1, 1, '#ffffff'); return; }
      for (const [dx, dy, w] of [[-8, 0, 16], [-6, -2, 12], [-4, -4, 8], [-2, -6, 4]]) { R(ctx, x + dx - 1, y + dy - 2, w + 2, 3, OUT); R(ctx, x + dx, y + dy - 1, w, 2, '#e8b030'); R(ctx, x + dx, y + dy - 1, w, 1, '#ffd34a'); }
      if (Math.floor(G.t * 3) % 4 === 0) R(ctx, x + Math.round(rand(-6, 6)), y - Math.round(rand(2, 7)), 1, 1, '#ffffff');
    },
    light: t => t.taken ? null : [t.x, t.y - 4, 40, 0.7, '#ffd34a', 0.25],
  },
};

// ---------------- little drawings
function drawBlessOrb(ctx, x, y, c) {
  if (FA.on && FA.items) { // a pearl of moonlight in the blessing's color, with sparks circling it
    fxLoop(ctx, 'motes', c, x, y, { s: 0.45, fps: 9, a: 0.8 }); itemAt(ctx, 'blessorb', x, y, { dye: c, dyeA: 0.62 });
    for (let i = 0; i < 3; i++) { const a = G.t * 3 + i * TAU / 3; R(ctx, Math.round(x + Math.cos(a) * 11), Math.round(y + Math.sin(a) * 4), 1, 1, '#ffffff'); }
    return;
  }
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(x, y, 7, 0, TAU); ctx.fill();
  ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, 6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.globalAlpha *= 0.7; ctx.beginPath(); ctx.arc(x - 2, y - 2, 2, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  for (let i = 0; i < 3; i++) { const a = G.t * 3 + i * TAU / 3; R(ctx, Math.round(x + Math.cos(a) * 9), Math.round(y + Math.sin(a) * 4), 1, 1, c); }
}
function drawPotion(ctx, x, y) {
  if (itemAt(ctx, 'potion', x, y)) return;
  R(ctx, x - 5, y - 4, 10, 10, OUT); R(ctx, x - 2, y - 8, 4, 5, OUT);
  R(ctx, x - 4, y - 3, 8, 8, '#d0204a'); R(ctx, x - 4, y - 3, 8, 2, '#ff5c6c'); R(ctx, x - 3, y - 2, 1, 2, '#ffd0d8');
  R(ctx, x - 1, y - 7, 2, 4, '#c4bfd6'); R(ctx, x - 2, y - 9, 4, 2, '#8a5a34');
}
// The merchant: a big hooded trader behind a stall, lantern on a pole.
// Painted people breathe: everything above the waist rises and sinks by a pixel.
function person(ctx, n, x, y, sp) {
  const im = item(n); if (!im) return false;
  const up = Math.sin(G.t * sp + x) > 0.2 ? 1 : 0, cut = Math.round(im.height * 0.62), X = Math.round(x - im.width / 2), Y = Math.round(y - im.height + 1);
  ctx.globalAlpha = 0.35; ctx.fillStyle = '#05040a'; ctx.beginPath(); ctx.ellipse(x, y - 1, im.width * 0.42, 4, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  if (up) ctx.drawImage(im, 0, cut - 1, im.width, 1, X, Y + cut - 1, im.width, 1);
  ctx.drawImage(im, 0, 0, im.width, cut, X, Y - up, im.width, cut); ctx.drawImage(im, 0, cut, im.width, im.height - cut, X, Y + cut, im.width, im.height - cut); return true;
}
function drawMerchant(ctx, t) {
  const x = Math.round(t.x), y = Math.round(t.y), bob = Math.round(Math.sin(G.t * 2) * 0.6);
  if (person(ctx, 'merchant', x, y, 1.9)) return;
  // pack on his back
  R(ctx, x - 12, y - 30 + bob, 24, 14, OUT); R(ctx, x - 11, y - 29 + bob, 22, 12, '#6b4a2a'); R(ctx, x - 11, y - 29 + bob, 22, 2, '#8a5a34');
  // hood and robe
  R(ctx, x - 8, y - 36 + bob, 16, 24, OUT); R(ctx, x - 7, y - 35 + bob, 14, 22, '#4a3a6a'); R(ctx, x - 7, y - 35 + bob, 3, 22, '#5e4a85');
  R(ctx, x - 5, y - 32 + bob, 10, 7, '#1b1626'); // shadowed face
  R(ctx, x - 3, y - 30 + bob, 1, 1, '#ffd34a'); R(ctx, x + 2, y - 30 + bob, 1, 1, '#ffd34a'); // glinting eyes
  R(ctx, x - 2, y - 26 + bob, 4, 3, '#8a8098'); // beard
  // stall counter
  R(ctx, x - 22, y - 14, 44, 15, OUT); R(ctx, x - 21, y - 13, 42, 13, '#6b4a2a'); R(ctx, x - 21, y - 13, 42, 3, '#8a5a34');
  for (let i = 0; i < 5; i++) R(ctx, x - 21 + i * 9, y - 10, 8, 4, i % 2 ? '#c23a4e' : '#e6dfc8'); // striped cloth
  R(ctx, x - 16, y - 18, 5, 4, '#ffd34a'); R(ctx, x - 15, y - 19, 3, 1, '#fff3b0'); // coins on the counter
  R(ctx, x + 10, y - 19, 4, 5, '#7fe8ff'); R(ctx, x + 15, y - 18, 3, 4, '#ff5c6c'); // bottles
  // lantern pole
  R(ctx, x + 18, y - 46, 2, 32, '#3a2a1a'); R(ctx, x + 14, y - 46, 6, 2, '#3a2a1a');
  const fl = Math.floor(G.t * 8) % 2;
  R(ctx, x + 12, y - 44, 5, 7, OUT); R(ctx, x + 13, y - 43, 3, 5, fl ? '#ffd36a' : '#ffb35c');
}
// The witch: pointed hat, green skin, crooked nose.
function drawWitch(ctx, t) {
  const x = Math.round(t.x), y = Math.round(t.y), bob = Math.round(Math.sin(G.t * 2.5) * 0.8);
  if (person(ctx, 'witch', x, y, 2.4)) return;
  R(ctx, x - 8, y - 22 + bob, 16, 22, OUT); R(ctx, x - 7, y - 21 + bob, 14, 21, '#3a2a5a'); R(ctx, x - 7, y - 21 + bob, 3, 21, '#4f3a7a'); // robe
  R(ctx, x - 5, y - 30 + bob, 11, 9, OUT); R(ctx, x - 4, y - 29 + bob, 9, 7, '#7fb84a'); // face
  R(ctx, x - 3, y - 27 + bob, 2, 1, '#1b1626'); R(ctx, x + 2, y - 27 + bob, 2, 1, '#1b1626'); // eyes
  R(ctx, x + 4, y - 26 + bob, 3, 2, '#7fb84a'); R(ctx, x + 6, y - 25 + bob, 1, 1, '#5a8a3a'); // nose
  R(ctx, x - 2, y - 23 + bob, 4, 1, '#3a5a2a');
  // hat
  R(ctx, x - 11, y - 32 + bob, 22, 3, OUT); R(ctx, x - 10, y - 31 + bob, 20, 1, '#2a2040');
  for (let i = 0; i < 9; i++) { const w = Math.max(1, 9 - i); R(ctx, x - Math.floor(w / 2) - 1 + Math.floor(i / 3), y - 33 - i + bob, w + 2, 1, OUT); R(ctx, x - Math.floor(w / 2) + Math.floor(i / 3), y - 33 - i + bob, w, 1, '#2a2040'); }
  R(ctx, x - 4, y - 34 + bob, 8, 1, '#9fe05a'); // hat band
  R(ctx, x - 9, y - 30 + bob, 2, 8, '#c4bfd6'); // grey hair
  R(ctx, x + 7, y - 16 + bob, 6, 2, '#8a5a34'); // ladle arm
}
// The lost adventurer: sits by his fire, bandaged, sword resting beside him.
function drawAdventurer(ctx, t) {
  const x = Math.round(t.x), y = Math.round(t.y);
  if (person(ctx, 'adventurer', x, y, 1.5)) { if (t.done && t.t < 3) itemAt(ctx, 'heartgem', x, y - 48 + Math.round(Math.sin(G.t * 4) * 2), { dye: '#ff4d6a', dyeA: 0.6 }); return; }
  R(ctx, x - 8, y - 12, 16, 12, OUT); R(ctx, x - 7, y - 11, 14, 10, '#6b6480'); R(ctx, x - 7, y - 11, 14, 2, '#8a83a0'); // body (sitting)
  R(ctx, x - 6, y - 20, 12, 9, OUT); R(ctx, x - 5, y - 19, 10, 7, '#e0b48a'); // face
  R(ctx, x - 6, y - 23, 12, 5, OUT); R(ctx, x - 5, y - 22, 10, 3, '#8a83a0'); R(ctx, x - 5, y - 22, 10, 1, '#c4bfd6'); // helmet
  R(ctx, x - 3, y - 16, 1, 1, '#1b1626'); R(ctx, x + 2, y - 16, 1, 1, '#1b1626');
  R(ctx, x - 5, y - 18, 10, 1, '#f4efe0'); // bandage
  R(ctx, x - 7, y - 10, 14, 2, '#c23a4e'); // red scarf
  R(ctx, x - 13, y - 22, 2, 20, OUT); R(ctx, x - 12, y - 21, 1, 18, '#c4bfd6'); R(ctx, x - 14, y - 6, 5, 2, '#6b4a2a'); // sword
  if (t.done) { R(ctx, x + 8, y - 24, 3, 3, '#ff5c6c'); } // a happy heart
}
