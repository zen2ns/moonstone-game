// ===================== THE MOON PET RANCH =====================
// A glade of the Workshop (from 12 shards on). Put bait in the bowl, beat a floor boss, and a new pet is waiting by it
// when you come home. The bait's monster parts decide the family, better bait gives better odds. Growing the ranch costs
// shards: more room for pets, the next bait, and a bigger glade (a second bowl at the last level).
// In co-op you see the HOST's ranch and pets (the 'ranch' thing below carries them), but the bowls, the book and the menu
// are always your own.
import { G, TAU, rand, clamp, dist } from './state.js';
import { SHARD, DEV, have, haveType, matKey, matIconURL, TIER_COLOR } from './materials.js';
import { SPECIAL, PROMPT_Y } from './specials.js';
import { free } from './world.js';
import { ring, spark, pixelText, banner, addText } from './fx.js';
import { sfx, uiSfx } from './sfx.js';
import { STATIC_THINGS, isClient, sendLevel, broadcast, online } from './net.js';
import { enterHub, rebuildHub } from './room.js';
import { PETS, KINDS, FAMILIES, TIER_NAME, PROPS, petScale, petURL, petLook, paintPet, drawPet, heading, petShadow, petName, activePet, setActive, talentOf, newPets, hearts, quietly, patOwn, ownNear } from './pets.js';

export const RANCH_AT = 12;                       // shards ever brought back
export const ROOM = [3, 6, 10, 15], GROW = [15, 40, 80]; // pets it has room for, and what each upgrade costs
const BAIT = [5, 9, 14, 20];                      // monster parts for each tier of bait
const ODDS = [[80, 18, 2, 0], [44, 43, 12, 1], [12, 42, 36, 10], [0, 26, 44, 30]]; // common, rare, epic, legendary
const GIFT = [1, 2, 3, 5];                        // shards for letting one go
const SIZE = [[6.4, 5], [7.4, 5.8], [8.4, 6.7], [9.2, 7.4]], mid = lv => [14.8 + SIZE[lv][0], 19.8]; // the glade (tiles from the Moonstone). It grows to the right: on its left are the trees between it and the sparring ring
const bowls = lv => lv >= 3 ? 2 : 1;
export const ranchInfo = () => ({ open: DEV.on || (G.moonFed || 0) >= RANCH_AT, lv: G.pets.lv });
export const ranchGlade = lv => ({ glades: [[...mid(lv), ...SIZE[lv]]], trails: [[[0, 0], [5, 6], [10, 9.8], [15, 12.6], [17, 16], [19.5, 18.3]]], bare: [[mid(lv)[0], mid(lv)[1] + 0.6, SIZE[lv][0] * 0.45, SIZE[lv][1] * 0.4]] });

// ---------------- building it (workshop.js)
export function buildRanch(m, a, L, cx, cy, lv) {
  const [rx, ry] = SIZE[lv], C = mid(lv), X = t => (cx + C[0] + t) * 16 + 8, Y = t => (cy + C[1] + t) * 16 + 8;
  const block = (x, y, w = 1) => { for (let i = 0; i < w; i++) a.block(Math.floor((x - w * 8 + 8) / 16) + i, Math.floor((y - 4) / 16)); };
  const prop = (i, tx, ty, wide = 1, o = {}) => { const t = a.thing({ kind: 'rprop', i, under: !o.big && (i === 6 || i === 7), x: Math.round(X(tx)), y: Math.round(Y(ty)), ...o }); if (wide) block(t.x, t.y, wide); return t; };
  L.ranch = { x: X(0), y: Y(0.3), rx: (rx - 1.7) * 16, ry: (ry - 1.7) * 16, lv };
  a.thing({ kind: 'ranch', x: X(0), y: Y(0), lv, list: [] });
  prop(0, 0, -ry + 2.1, 3, { big: true, light: [80, '#ffdf9a', 0.2, 26] });
  const kp = a.thing({ kind: 'ranchkeeper', x: X(2.6), y: Y(-ry + 2.6) }); block(kp.x, kp.y);
  const bk = a.thing({ kind: 'petbook', x: X(4.1), y: Y(-ry + 2.6) }); block(bk.x, bk.y);
  for (let i = 0; i < bowls(lv); i++) { const b = a.thing({ kind: 'baitbowl', n: i, x: X(-rx + 2.6 + i * 0.9), y: Y(-0.6 + i * 2.6) }); block(b.x, b.y); }
  // (keep the upper left empty: that's where the path comes in)
  // the more it grows, the more there is to do
  prop(6, rx - 2.2, -1.4, 0); prop(12, 0.4, 1.2, 0, { ball: true }); prop(20, 16.1 - C[0], 17.4 - C[1], 1, { light: [70, '#ffdf9a', 0.18, 14] }); if (lv < 2) prop(19, 5.4, -ry + 2.7); prop(5, -rx + 2.2, 1.9);
  if (lv >= 1) { prop(17, rx * 0.42, ry - 2, 0); prop(7, rx - 2.6, 0.9, 0); prop(20, rx - 1.7, ry * 0.42, 1, { light: [70, '#ffdf9a', 0.18, 14], flip: true }); a.thing({ kind: 'pond', under: true, x: X(-rx * 0.28), y: Y(ry * 0.42) }); prop(15, -rx * 0.36, ry - 1.5); }
  if (lv >= 2) { prop(1, lv > 2 ? 7.2 : 6.7, -ry + 3.4, 2, { big: true, light: [70, '#ffdf9a', 0.18, 20] }); prop(16, rx * 0.2, -0.9); prop(18, rx * 0.62, ry * 0.22, 0); prop(6, rx * 0.12, ry - 1.8, 0); prop(45, -1.6, -1.5, 0); prop(32, -rx * 0.42, -ry + 1.9, 1, { light: [46, '#7fe0d0', 0.16, 12] }); }
  if (lv >= 3) { prop(54, 4, -2); prop(26, rx - 3, ry - 2.6, 1); prop(7, -rx + 3.6, ry - 2.8, 0); prop(62, -rx * 0.62, ry - 1.7, 1, { light: [70, '#ffdf9a', 0.2, 16] }); prop(22, 2.6, 2.2, 0); prop(59, rx * 0.36, ry - 1.4); }
}

// ---------------- the host's pets, playing around (every browser plays its own little scene)
let herd = [], herdL = null, ball = null, sendT = 0;
const scene = () => G.level?.things.find(t => t.kind === 'ranch');
const inPen = (x, y, k = 1) => { const r = G.level.ranch; return Math.hypot((x - r.x) / r.rx, (y - r.y) / r.ry) < k && free(x, y, 4); };
function spot(k = 0.95) { const r = G.level.ranch; for (let i = 0; i < 30; i++) { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * k, x = r.x + Math.cos(a) * d * r.rx, y = r.y + Math.sin(a) * d * r.ry; if (inPen(x, y)) return [x, y]; } return [r.x, r.y]; }
const mode = (q, a) => { if (q.a !== a) { q.a = a; q.t = 0; } };
export function updateRanch(dt) {
  const L = G.level, t = L?.hub && L.ranch && scene(); if (!t) { herd = []; herdL = null; return; }
  if (!isClient() && (sendT -= dt) <= 0) { sendT = 0.5; const l = G.pets.list.filter(q => q.id !== G.pets.active).map(q => [q.id, q.k, q.nm || '']); if (JSON.stringify(l) !== JSON.stringify(t.list)) t.list = l; }
  if (herdL !== L) { herdL = L; herd = []; const b = L.things.find(o => o.ball); ball = b ? { t: b, vx: 0, vy: 0, z: 0, vz: 0 } : null; }
  const want = t.list || [];
  herd = herd.filter(q => want.some(w => w[0] === q.id && w[1] === q.k));
  for (const [id, k, nm] of want) { let q = herd.find(o => o.id === id); if (!q) { const [x, y] = spot(); herd.push(q = { id, k, x, y, f: Math.random() < 0.5 ? 1 : -1, a: 'idle', t: 0, t0: rand(0, 9), left: rand(0, 3), job: 'rest' }); } q.nm = nm; }
  for (const q of herd) { const x = q.x, y = q.y; live(q, dt); if (dt > 0) heading(q, (q.x - x) / dt, (q.y - y) / dt, dt); }
  if (ball) { // it rolls when somebody runs into it
    const b = ball, o = b.t; for (const w of [...G.knights, ...herd.filter(q => q.job === 'ball')]) { const d = dist(w.x, w.y, o.x, o.y); if (d < 11 && b.vz <= 0 && b.z < 2) { const a = Math.atan2(o.y - w.y, o.x - w.x) + rand(-0.4, 0.4), s = w.k ? rand(70, 120) : 130; b.vx = Math.cos(a) * s; b.vy = Math.sin(a) * s * 0.8; b.vz = 60; if (w.job) { w.left = Math.min(w.left, 5); } } }
    const nx = o.x + b.vx * dt, ny = o.y + b.vy * dt; if (inPen(nx, o.y, 1.08)) o.x = nx; else b.vx *= -0.7; if (inPen(o.x, ny, 1.08)) o.y = ny; else b.vy *= -0.7;
    b.z = Math.max(0, b.z + b.vz * dt); b.vz = b.z > 0 ? b.vz - 260 * dt : Math.abs(b.vz) > 25 ? -b.vz * 0.5 : 0; const f = Math.exp(-(b.z > 0 ? 0.5 : 1.8) * dt); b.vx *= f; b.vy *= f; o.z = b.z;
  }
}
function live(q, dt) {
  q.t += dt; q.t0 += dt; q.left -= dt;
  if (q.a === 'happy') { if (q.t < 1.3) return; mode(q, 'idle'); }
  if (q.left <= 0) { // what next?
    const r = Math.random(), L = G.level, beds = L.things.filter(t => t.kind === 'rprop' && (t.i === 6 || t.i === 7) && !t.big), pal = herd[Math.floor(Math.random() * herd.length)]; q.pal = null;
    if (q.job === 'nap') { q.job = 'rest'; q.left = 1.5; }
    else if (r < 0.2 && ball) { q.job = 'ball'; q.left = rand(5, 9); }
    else if (r < 0.38 && pal && pal !== q && pal.job !== 'nap') { q.job = 'chase'; q.pal = pal; q.left = rand(4, 7); pal.job = 'flee'; pal.pal = q; pal.left = q.left; }
    else if (r < 0.56) { q.job = 'nap'; q.left = rand(12, 24); const b = beds[Math.floor(Math.random() * beds.length)]; q.to = b && Math.random() < 0.6 && !herd.some(o => o !== q && o.job === 'nap' && o.to?.[0] === b.x) ? [b.x, b.y - 4] : [q.x, q.y]; }
    else if (r < 0.7) { q.job = 'rest'; q.left = rand(1, 3); }
    else { q.job = 'walk'; const p = L.things.find(t => t.kind === 'pond'), wet = p && PETS[q.k].fam === 'goo' && Math.random() < 0.4; q.to = wet ? [p.x + rand(-12, 12), p.y + rand(-4, 4)] : spot(); q.left = rand(4, 8); }
  }
  let to = null, sp = PETS[q.k].sp * 0.28;
  if (q.job === 'walk') to = q.to; else if (q.job === 'nap') { to = q.a === 'nap' ? null : q.to; if (to && dist(q.x, q.y, ...to) < 4) { mode(q, 'nap'); return; } if (q.a === 'nap') return; }
  else if (q.job === 'ball' && ball) { to = [ball.t.x, ball.t.y]; sp *= 2; } else if (q.job === 'chase' && q.pal) { to = [q.pal.x, q.pal.y]; sp *= 2; if (dist(q.x, q.y, ...to) < 13) { mode(q, 'happy'); mode(q.pal, 'happy'); q.pal.left = q.left = 0; return; } }
  else if (q.job === 'flee') { if (!q.to || dist(q.x, q.y, ...q.to) < 8) q.to = spot(); to = q.to; sp *= 1.8; }
  if (!to || dist(q.x, q.y, ...to) < 3) { if (q.job === 'walk') q.left = 0; mode(q, 'idle'); return; }
  const dx = to[0] - q.x, dy = to[1] - q.y, l = Math.hypot(dx, dy), nx = q.x + dx / l * sp * dt, ny = q.y + dy / l * sp * dt;
  if (free(nx, ny, 3)) { q.x = nx; q.y = ny; } else if (free(nx, q.y, 3) && Math.abs(dx) > 4) q.x = nx; else if (free(q.x, ny, 3) && Math.abs(dy) > 4) q.y = ny; else { q.left = 0; q.job = 'rest'; q.to = null; }
  if (Math.abs(dx) > 2) q.f = dx > 0 ? 1 : -1; mode(q, 'move');
}
export function ranchThings(list, vis) {
  if (!G.level?.ranch) return; const me = G.me;
  for (const q of herd) if (vis(q.x, q.y)) list.push({ y: q.y, draw: c => drawPet(c, q) });
  for (const t of G.level.things) if (t.kind === 'baitbowl' && G.pets.wait[t.n] && vis(t.x, t.y)) { const v = guest(t); list.push({ y: v.y, draw: c => drawPet(c, v) }); }
}
const guests = {};
const guest = t => { const k = G.pets.wait[t.n], v = guests[t.n]?.k === k ? guests[t.n] : (guests[t.n] = { k, t0: 0, a: 'idle' }); v.x = t.x + 20; v.y = t.y + 5; v.f = G.me.x < v.x ? -1 : 1; v.t = v.t0 = G.t; return v; };
export function ranchGround(ctx, vis) { if (!G.level?.ranch) return; for (const q of herd) if (vis(q.x, q.y)) petShadow(ctx, q); for (const t of G.level.things) if (t.kind === 'baitbowl' && G.pets.wait[t.n]) petShadow(ctx, guest(t)); }
export function ranchNames(ctx) { let best = null, bd = 40; for (const q of herd) { const d = dist(q.x, q.y, G.me.x, G.me.y); if (d < bd) { bd = d; best = q; } } if (best) pixelText(ctx, petName(best), best.x, best.y - PETS[best.k].cell * 0.62 - PETS[best.k].fly, TIER_COLOR[PETS[best.k].r]); }
// The pet you'd pat with F: yours, or one of those at the ranch.
export function patable() {
  if (G.me?.dead || G.me?.ready) return null; let best = null, bd = 24;
  if (G.level?.ranch) for (const q of herd) { const d = dist(q.x, q.y, G.me.x, G.me.y); if (d < bd && q.a !== 'happy') { bd = d; best = q; } }
  return best || ownNear();
}
export function pat(q) { if (q === G.me.pet) patOwn(); else { mode(q, 'happy'); q.t = 0; q.job = 'rest'; q.left = 2.4; q.f = G.me.x > q.x ? 1 : -1; quietly(() => hearts(q)); } sfx.pickup(); }

// ---------------- the things in it
const cell = (ctx, sheet, n, size, cols, x, y, s, flip, foot = 2) => { const im = PROPS[sheet]; if (!im) return; const w = size * s; ctx.save(); ctx.translate(Math.round(x), Math.round(y)); if (flip) ctx.scale(-1, 1); ctx.drawImage(im, n % cols * size, Math.floor(n / cols) * size, size, size, -w / 2, -w + foot * s, w, w); ctx.restore(); };
const THINGS = {
  rprop: { draw(ctx, t) { if (t.big) cell(ctx, 'big', t.i, 64, 4, t.x, t.y, 1, t.flip, 4); else cell(ctx, 'props', t.i, 32, 8, t.x, t.y - (t.z || 0), petScale(), t.flip, t.ball ? 10 : 3); }, light: t => t.light ? [t.x, t.y - t.light[3], t.light[0], 0.8, t.light[1], t.light[2]] : null },
  ranch: { draw() { } },
  pond: { draw(ctx, t) { const x = Math.round(t.x), y = Math.round(t.y); for (const [rx, ry, c, o] of [[27, 13, '#1b1626', 0], [26, 12, '#5a6a5c', 0], [23, 10, '#10233e', 1], [21, 8, '#1c4060', 1]]) { ctx.fillStyle = c; for (let j = -ry; j <= ry; j++) { const w = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.5)) ** 2) + Math.sin(j * 1.7 + rx) * 0.8); ctx.fillRect(x - w, y + j + o, w * 2 + 1, 1); } } ctx.fillStyle = '#4f8fb0'; for (let i = 0; i < 5; i++) { const u = (G.t * 0.25 + i * 0.21) % 1, w = 3 + (i % 3); ctx.globalAlpha = Math.sin(u * Math.PI) * 0.8; ctx.fillRect(x - 15 + (i * 13) % 27, y - 4 + (i * 5) % 10, w, 1); } ctx.globalAlpha = 1; ctx.fillStyle = '#2f6a4a'; ctx.fillRect(x + 11, y - 3, 6, 3); ctx.fillRect(x - 17, y + 3, 5, 3); ctx.fillStyle = '#4f9a62'; ctx.fillRect(x + 11, y - 3, 5, 1); ctx.fillRect(x - 17, y + 3, 4, 1); ctx.fillStyle = '#f0a8d0'; ctx.fillRect(x + 13, y - 4, 2, 2); }, light: t => [t.x, t.y, 60, 0.6, '#7fd0f0', 0.12], flat: true },
  baitbowl: {
    range: 28, use() { }, label: t => G.pets.wait[t.n] ? 'NEW PET' : G.pets.baits[t.n] ? null : 'BAIT',
    draw(ctx, t) { const b = G.pets.baits[t.n]; cell(ctx, 'props', b ? (b.tier > 1 ? 2 : 1) : 0, 32, 8, t.x, t.y, petScale(), false, 9); if (b) { ctx.fillStyle = FAMILIES[b.fam].color; for (let i = 0; i < 3; i++) { const u = (G.t * 0.5 + i / 3) % 1; ctx.globalAlpha = Math.sin(u * Math.PI); ctx.fillRect(Math.round(t.x + Math.sin(i * 4 + G.t) * 5), Math.round(t.y - 13 - u * 12), 1, 1); } ctx.globalAlpha = 1; } if (G.pets.wait[t.n]) { const y = t.y - 40 + Math.round(Math.sin(G.t * 4) * 1.5); pixelText(ctx, '!', t.x + 20, y, '#ffe066', 2); } },
    light: t => [t.x, t.y - 6, 44, 0.6, G.pets.baits[t.n] ? FAMILIES[G.pets.baits[t.n].fam].color : '#9fd8ff', 0.16],
  },
  ranchkeeper: {
    range: 34, use() { }, label: () => 'RANCH',
    draw(ctx, t) { const d = dist(t.x, t.y, G.me.x, G.me.y); if (d > 74) keeperAt = G.t; const w = G.t - keeperAt, n = G.t < cheer ? 2 : d < 74 && w < 2 ? (w * 3.2 % 2 < 1 ? 3 : 4) : 0; ctx.globalAlpha = 0.3; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(Math.round(t.x), Math.round(t.y), 9, 3.5, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; cell(ctx, 'keeper', n, 64, 6, t.x, t.y, petScale(), t.x > G.me.x + 6, 8); },
    light: t => [t.x, t.y - 14, 60, 0.7, '#7fe8ff', 0.12],
  },
  petbook: { range: 28, use() { }, label: () => 'BOOK', draw(ctx, t) { cell(ctx, 'props', 4, 32, 8, t.x, t.y, petScale(), false, 3); }, light: t => [t.x, t.y - 14, 40, 0.6, '#ffdf9a', 0.12] },
};
let keeperAt = 0, cheer = 0;

// ---------------- bait
const parts = fam => FAMILIES[fam].parts.reduce((n, t) => n + haveType(t), 0);
function spend(fam, n) { // the plainest parts first, from the biggest pile
  for (let q = 0; q < 4 && n > 0; q++) while (n > 0) { const k = FAMILIES[fam].parts.map(t => matKey(t, q)).sort((a, b) => (G.materials[b] || 0) - (G.materials[a] || 0))[0]; if (!(G.materials[k] > 0)) break; G.materials[k]--; n--; }
}
export function lure(fam, tier) { // who shows up
  const w = ODDS[tier].slice(), has = r => KINDS.filter(k => PETS[k].fam === fam && PETS[k].r === r);
  if (!has(3).length) { w[2] += w[3]; w[3] = 0; } if (!has(2).length) { w[1] += w[2]; w[2] = 0; }
  let q = Math.random() * w.reduce((a, b) => a + b, 0), r = 0; while (r < 3 && (q -= w[r]) >= 0) r++; while (!has(r).length) r--;
  const l = has(r).flatMap(k => G.pets.met[k] ? [k] : [k, k]); return l[Math.floor(Math.random() * l.length)]; // (sooner one you've never met)
}
// Home from a run: did the bait work?
export function ranchArrive() {
  const P = G.pets; if (!P.fed) return; P.fed = false; let n = 0;
  for (let i = 0; i < 2; i++) { const b = P.baits[i]; if (b && !P.wait[i]) { P.wait[i] = lure(b.fam, b.tier); P.baits[i] = null; n++; } }
  if (n) setTimeout(() => { banner(n > 1 ? 'NEW PETS AT THE RANCH' : 'A NEW PET AT THE RANCH', 'gold'); sfx.chime(); }, 2600);
}

// ---------------- the menu
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let tab = 'pets', focus = null, slot = 0, meet = null, sure = null, seenK = null, shown = null;
const shard = () => `<img src="${matIconURL(SHARD)}" alt="">`;
export function openRanch(what = 'pets', n = 0) {
  tab = what; slot = n; sure = null; seenK = null; meet = what === 'meet' ? n : null; if (meet != null) tab = 'pets';
  const P = G.pets; focus = P.list.find(q => q.id === focus)?.id ?? P.active ?? P.list[0]?.id ?? null; if (tab === 'pets' && meet == null && !P.list.length) tab = 'bait';
  G.ranchOpen = true; $('ranch').classList.add('show'); uiSfx('open'); render();
}
export function closeRanch() { if (!G.ranchOpen) return; G.ranchOpen = false; document.activeElement?.blur?.(); $('ranch').classList.remove('show'); uiSfx('close'); }
function render() {
  const P = G.pets, room = ROOM[P.lv], box = $('r-body');
  for (const e of document.querySelectorAll('#r-tabs span')) e.classList.toggle('on', e.dataset.rtab === tab);
  $('r-shards').innerHTML = shard() + have(SHARD); $('r-tabs').style.visibility = meet != null ? 'hidden' : '';
  if (tab === 'bait') { box.className = 'r-bait'; box.innerHTML = baitHTML(P); return; }
  if (tab === 'book') { box.className = 'r-book'; box.innerHTML = bookHTML(P); show(seenK); return; }
  box.className = 'r-pets'; let cells = '';
  for (let i = 0; i < ROOM[3]; i++) { const q = P.list[i]; cells += q ? `<div class="r-cell${q.id === focus ? ' on' : ''}${q.id === P.active ? ' act' : ''}" data-pet="${q.id}" style="--tier:${TIER_COLOR[PETS[q.k].r]}"><img src="${petURL(q.k)}" alt=""></div>` : `<div class="r-cell ${i < room ? 'empty' : 'shut'}"></div>`; }
  const up = P.lv < 3 && meet == null ? `<button id="r-grow" class="${have(SHARD) >= GROW[P.lv] ? '' : 'poor'}">BIGGER RANCH ${shard()}${GROW[P.lv]}</button>` : '';
  box.innerHTML = `<div class="r-left"><div class="r-grid">${cells}</div>${meet != null && P.list.length >= room ? '<p class="r-note">FULL: PICK ONE TO SWAP</p>' : up}</div><div class="r-card">${cardHTML(P, room)}</div>`;
  const q = P.list.find(o => o.id === focus); show(meet != null ? P.wait[meet] : q?.k);
}
function cardHTML(P, room) {
  const q = P.list.find(o => o.id === focus), k = meet != null ? P.wait[meet] : q?.k; if (!k) return '';
  const D = PETS[k], head = `<canvas id="r-pic" width="64" height="58"></canvas>`, tail = `<p class="r-tier" style="color:${TIER_COLOR[D.r]}">${TIER_NAME[D.r]}</p><p class="r-tal">${talentOf(k)}</p>`, gift = `LET GO ${shard()}${GIFT[D.r]}`;
  if (meet != null) return `${head}<h4>${D.name.toUpperCase()}</h4>${tail}<button data-do="keep" class="${P.list.length >= room ? 'poor' : 'go'}">KEEP</button><button data-do="free">${sure === 'free' ? 'SURE?' : gift}</button>`;
  return `${head}<input id="r-name" maxlength="12" spellcheck="false" autocomplete="off" value="${esc(petName(q))}">${tail}<button data-do="take" class="${q.id === P.active ? '' : 'go'}">${q.id === P.active ? 'STAY HERE' : 'FOLLOW ME'}</button><button data-do="let">${sure === 'let' ? 'SURE?' : gift}</button>`;
}
function baitHTML(P) {
  const n = bowls(P.lv), top = Array.from({ length: n }, (_, i) => { const b = P.baits[i], w = P.wait[i]; return `<div class="r-bowl${i === slot ? ' on' : ''}" data-bowl="${i}" style="--fc:${b ? FAMILIES[b.fam].color : '#4f4769'}">${w ? `<img src="${petURL(w)}" alt="">` : `<i class="r-prop" style="--n:${b ? (b.tier > 1 ? 2 : 1) : 0}"></i>`}</div>`; }).join('');
  const free = !P.baits[slot] && !P.wait[slot];
  const cols = Object.entries(FAMILIES).map(([f, F]) => { const own = parts(f); return `<div class="r-fam" style="--fc:${F.color}"><h4>${F.name}</h4><div class="r-parts">${F.parts.map(t => `<img src="${matIconURL(matKey(t, 0))}" alt="">`).join('')}</div><b>${own}</b>${BAIT.map((c, t) => t > P.lv ? `<button class="shut" style="--tier:${TIER_COLOR[t]}">${TIER_NAME[t]}</button>` : `<button data-bait="${f}:${t}" class="${free && own >= c ? '' : 'poor'}" style="--tier:${TIER_COLOR[t]}">${TIER_NAME[t]}<b>${c}</b></button>`).join('')}</div>`; }).join('');
  return `<div class="r-bowls">${top}</div><div class="r-fams">${cols}</div>`;
}
function bookHTML(P) {
  const met = k => P.met[k] > 0, k = seenK && met(seenK) ? seenK : null;
  return `<div class="r-left"><div class="r-grid book">${KINDS.slice().sort((a, b) => PETS[a].r - PETS[b].r).map(q => `<div class="r-cell${met(q) ? '' : ' dark'}${q === seenK ? ' on' : ''}" data-kind="${q}" style="--tier:${TIER_COLOR[PETS[q].r]}"><img src="${petURL(q, !met(q))}" alt=""></div>`).join('')}</div><p class="r-note">${KINDS.filter(met).length} / ${KINDS.length}</p></div>` +
    `<div class="r-card">${k ? `<canvas id="r-pic" width="64" height="58"></canvas><h4>${PETS[k].name.toUpperCase()}</h4><p class="r-tier" style="color:${TIER_COLOR[PETS[k].r]}">${TIER_NAME[PETS[k].r]}</p><p class="r-tal">${talentOf(k)}</p>` : ''}</div>`;
}
function show(k) { shown = k ? { k, t: 0, t0: 0, a: 'move' } : null; }
export function drawRanchMenu(dt) { // the pet on the card, moving
  const c = G.ranchOpen && shown && $('r-pic'); if (!c) return; shown.t += dt; shown.t0 += dt; if (shown.t > (shown.a === 'atk' ? 0.62 : 2.4)) { shown.t = 0; shown.a = shown.a === 'atk' ? 'move' : 'atk'; }
  const x = c.getContext('2d'); x.clearRect(0, 0, 64, 58); const [row, n, z] = petLook(shown); paintPet(x, shown.k, row, n, 32, 54 - Math.round(z * 0.8), 1, Math.min(1, 64 / PETS[shown.k].cell));
}
function press(e) {
  e.stopPropagation(); const P = G.pets, el = e.target; if (el.id === 'ranch' || el.id === 'r-close') { closeRanch(); return; } if (el.id === 'r-name') return;
  if (document.activeElement?.id === 'r-name') document.activeElement.blur();
  const on = a => el.closest(`[data-${a}]`)?.dataset[a], q = P.list.find(o => o.id === focus);
  if (on('rtab')) { tab = on('rtab'); sure = null; sfx.pickup(); if (tab === 'pets' && !P.list.length) tab = 'bait'; render(); return; }
  if (on('kind')) { seenK = on('kind'); render(); return; }
  if (on('bowl')) { slot = +on('bowl'); if (P.wait[slot]) { meet = slot; tab = 'pets'; } render(); return; }
  if (on('pet')) {
    const id = +on('pet'); if (meet != null && P.list.length >= ROOM[P.lv]) { if (sure !== id) { sure = focus2 = id; for (const c of document.querySelectorAll('.r-cell')) c.classList.toggle('on', c.dataset.pet === String(id)); document.querySelector('#ranch .r-note').textContent = 'SWAP? CLICK AGAIN'; return; } release(P.list.find(o => o.id === id)); keep(); return; }
    focus = id; sure = null; sfx.pickup(); if (meet == null) render(); return;
  }
  if (on('bait')) { const [f, t] = on('bait').split(':'); if (P.baits[slot] || P.wait[slot] || parts(f) < BAIT[t]) { sfx.fizzle(); return; } spend(f, BAIT[t]); P.baits[slot] = { fam: f, tier: +t }; P.fed = false; sfx.item(); sfx.bubble(); render(); return; }
  if (el.closest('#r-grow')) { grow(); return; }
  switch (on('do')) {
    case 'keep': if (P.list.length >= ROOM[P.lv]) sfx.fizzle(); else keep(); break;
    case 'free': if (sure !== 'free') { sure = 'free'; render(); break; } { const k = P.wait[meet]; P.met[k] = (P.met[k] || 0) + 1; P.wait[meet] = null; gift(k); closeRanch(); } break;
    case 'take': setActive(q.id); sfx.chime(); render(); break;
    case 'let': if (sure !== 'let') { sure = 'let'; render(); break; } release(q); focus = P.active ?? P.list[0]?.id ?? null; sure = null; if (!P.list.length) tab = 'bait'; render(); break;
  }
}
let focus2 = null;
const gift = k => { G.materials[SHARD] = (G.materials[SHARD] || 0) + GIFT[PETS[k].r]; sfx.coin(); addText(G.me.x, G.me.y - 30, '+' + GIFT[PETS[k].r], '#7fe8ff', true); };
function release(q) { const P = G.pets; if (!q) return; if (P.active === q.id) setActive(q.id); P.list = P.list.filter(o => o !== q); gift(q.k); }
function keep() {
  const P = G.pets, k = P.wait[meet], first = !P.list.length; P.wait[meet] = null; const q = { id: P.next++, k, nm: '', got: Date.now() }; P.list.push(q); P.met[k] = (P.met[k] || 0) + 1;
  if (first || P.active == null) setActive(q.id); focus = q.id; meet = null; sure = null; tab = 'pets'; cheer = G.t + 2.5; sfx.item(); sfx.chime(); render(); requestAnimationFrame(() => { const i = $('r-name'); if (i) { i.focus(); i.select(); } });
}
function grow() {
  const P = G.pets; if (P.lv >= 3 || have(SHARD) < GROW[P.lv]) { sfx.fizzle(); return; }
  G.materials[SHARD] -= GROW[P.lv]; P.lv++; sfx.crystal(); sfx.chargeFull(); cheer = G.t + 4;
  if (isClient() || !G.level?.ranch) { render(); return; } // (you're visiting: yours grows at home)
  closeRanch(); G.fadeDir = 1; broadcast(['fade']); // the trees make room
  G.onFade = () => { rebuildHub(); sendLevel(false); banner('THE RANCH GROWS', 'gold'); ring(G.me.x, G.me.y, '#8fe06a', 6, 90, 0.9); };
}
export function ranchKey(code, typing) { if (typing) { if (code === 'Enter' || code === 'Escape') document.activeElement.blur(); return; } if (code === 'Escape' || code === 'KeyF') closeRanch(); }

export function initRanch() {
  Object.assign(SPECIAL, THINGS); Object.assign(PROMPT_Y, { baitbowl: 26, ranchkeeper: 44, petbook: 34 }); STATIC_THINGS.add('rprop'); STATIC_THINGS.add('pond');
  const d = document.createElement('div'); d.id = 'ranch';
  d.innerHTML = '<div class="inv-panel"><div class="inv-head"><h3>RANCH</h3><div class="tabs" id="r-tabs"><span data-rtab="pets">PETS</span><span data-rtab="bait">BAIT</span><span data-rtab="book">BOOK</span></div><span id="r-shards"></span><span id="r-close">✕</span></div><div id="r-body"></div></div>';
  $('wrap').appendChild(d); d.addEventListener('mousedown', press); d.addEventListener('contextmenu', e => e.preventDefault());
  const name = e => { if (e.target.id !== 'r-name') return; const q = G.pets.list.find(o => o.id === focus); if (!q) return; const v = e.target.value.trim().toUpperCase().replace(/[^A-Z0-9 '!?.-]/g, '').slice(0, 12); q.nm = v === PETS[q.k].name.toUpperCase() ? '' : v; if (e.type === 'focusout') e.target.value = petName(q); };
  d.addEventListener('input', name); d.addEventListener('focusout', name); d.addEventListener('keydown', e => { if (e.target.id === 'r-name') { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') e.target.blur(); } });
}
