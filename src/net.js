// Co-op multiplayer (up to 4 knights) over PeerJS / WebRTC. No game server: the HOST's browser runs the world.
//
//   HOST    runs monsters, rooms, loot, drops and everyone's health. 20 times a second it sends each player a
//           snapshot of the world (knights, monsters, projectiles, drops, room state, new effects and sounds).
//   CLIENT  runs only its own knight (so moving and swinging feel instant) and draws everything else from the
//           snapshots. Its hits, dashes and rune casts are sent to the host, which applies them for real.
//
// Each knight has a "profile" (items, equipped gear, materials, gold, blessings, cloak color). The game code was
// written for one player and reads these straight from G (G.items, G.gold...). ctxRun(knight, fn) swaps another
// knight's profile into G while fn runs, so all the existing code (armor, weapon upgrades, runes...) works for
// any knight. The PeerJS library comes from a <script> tag in index.html; its free broker only introduces the
// browsers to each other, after that the game data goes straight between them.

import { G, W, H } from './state.js';
import { Player } from './player.js';
import { Enemy } from './enemies.js';
import { sfx } from './sfx.js';
import { dashEffects, castRune, runeIn } from './skills.js';
import { addItem, WEAPONS } from './weapons.js';
import { CRYSTAL_ORDER } from './sprites.js';
import { banner, addText } from './fx.js';
import { reviveStyle, SIG_RAW } from './signature.js';
import { packHx, unpackHx } from './hollows_rooms.js';

export const NET = {
  role: 'solo',              // solo | host | client
  code: null, peer: null,
  conns: new Map(),          // host: kid -> connection
  host: null,                // client: the connection to the host
  myKid: 0, nextKid: 1, levelSeq: 0,
  out: [],                   // effects made since the last send: [array, object, originKid]
  sfxOut: [],
  snapT: 0, stT: 0, profStr: '',
  onLevel: null, onWipe: null, onWin: null, onClosed: null, onStatus: null,
};
export const MAX_KNIGHTS = 4;
export const isClient = () => NET.role === 'client';
export const isHost = () => NET.role !== 'client';
export const online = () => NET.role === 'client' || NET.conns.size > 0;
const PEER_PREFIX = 'moonstone-knights-';
const PROF = ['items', 'equip', 'materials', 'gold', 'bless', 'sacrificed', 'goldFrac', 'crystal', 'tree'];
const FX = ['particles', 'rings', 'texts', 'slashes', 'impacts'];
const STATIC_THINGS = new Set(['pillar', 'bigpillar', 'tomb', 'statue', 'candle', 'shrine', 'moonstone']);
const HOST_OWNED = ['hp', 'maxHp', 'dead', 'guard', 'ready', 'windRoom', 'corr', 'surgeT', 'surgeCd', 'corrFlash', 'lastLit'];

// ---------------- knights
export function makeKnight(kid, name, color, local) {
  const k = new Player(240, 230);
  Object.assign(k, { kid, name, color, local, ready: false });
  if (!local) k.p = { items: [], equip: {}, materials: {}, gold: 0, bless: [], sacrificed: 0, goldFrac: 0, crystal: color, tree: {} };
  return k;
}
export const knight = kid => G.knights.find(k => k.kid === kid) || null;
export const aliveKnights = () => G.knights.filter(k => !k.dead);
export function nearestKnight(x, y, alive = true) {
  let best = null, bd = 1e9;
  for (const k of G.knights) { if (alive && k.dead) continue; const d = Math.hypot(k.x - x, k.y - y); if (d < bd) { bd = d; best = k; } }
  return best;
}
// a knight's color / gold / blessings, wherever they're kept
export const kColor = k => k === G.me ? G.crystal : k.p?.crystal || k.color || 'frost';
export const kGold = k => k === G.me ? G.gold : k.p?.gold || 0;

// Run fn as if knight k were "the player": their profile is in G and G.player is them.
// diff: (host) send the knight any materials / items they gained or spent. origin: effects made by fn are
// not sent back to that knight (their own browser already drew them).
export function ctxRun(k, fn, opt) {
  if (typeof k === 'number') k = knight(k);
  if (!k || k === G.me) return fn();
  if (opt?.origin) tagNew(NET.myKid, true);
  const save = {}; for (const key of PROF) save[key] = G[key];
  const vis = { shake: G.shake, hitstop: G.hitstop, vignette: G.vignette, kickX: G.kickX, kickY: G.kickY, flash: G.flash };
  const pl = G.player, ck = G.ctxKid;
  for (const key of PROF) G[key] = k.p[key];
  G.player = k; G.ctxKid = k.kid;
  const before = opt?.diff && isHost() && !k.local ? { mats: { ...G.materials }, ids: new Set(G.items.map(i => i.id)) } : null;
  try { return fn(); } finally {
    for (const key of PROF) k.p[key] = G[key];
    if (before) grantDiff(k, before);
    if (opt?.origin) tagNew(k.kid, true);
    for (const key of PROF) G[key] = save[key];
    Object.assign(G, vis); G.player = pl; G.ctxKid = ck;
  }
}
function grantDiff(k, before) {
  const mats = {}, items = [];
  for (const key of new Set([...Object.keys(before.mats), ...Object.keys(k.p.materials)])) {
    const d = (k.p.materials[key] || 0) - (before.mats[key] || 0);
    if (d) mats[key] = d;
  }
  for (const it of k.p.items) if (!before.ids.has(it.id)) { const { id, ...rest } = it; items.push(rest); }
  if (Object.keys(mats).length || items.length) sendTo(k.kid, ['grant', { mats, items }]);
}

// ---------------- sending
const rep = function (key, v) {
  if (typeof v === 'number') return Number.isInteger(v) ? v : Math.round(v * 100) / 100;
  if (typeof v === 'function') return undefined;
  if (v && typeof v === 'object') {
    if (v.key && WEAPONS[v.key] === v) return { $w: v.key }; // (a weapon's definition: just its name)
    if (v instanceof Player) return { $k: v.kid };
    if (v instanceof Enemy) return { $e: v.nid };
    if (v.doors && v.links && v.tpl) return { $r: v.id };
    if (v instanceof Set || v instanceof Map || (typeof HTMLCanvasElement !== 'undefined' && v instanceof HTMLCanvasElement)) return undefined;
  }
  return v;
};
let enemyMap = new Map(), knightMap = new Map();
const rev = (k, v) => {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    if (v.$w !== undefined) return WEAPONS[v.$w] || null;
    if (v.$k !== undefined) return knightMap.get(v.$k) || knight(v.$k);
    if (v.$e !== undefined) return enemyMap.get(v.$e) || G.enemies.find(e => e.nid === v.$e) || null;
    if (v.$r !== undefined) return G.level?.rooms[v.$r] || null;
  }
  return v;
};
function sendRaw(conn, msg) { sendStr(conn, JSON.stringify(msg, rep)); }
function sendStr(conn, str) { if (conn && conn.open) { try { conn.send(str); } catch (e) { console.warn('send failed', e); } } }

// ---------------- deltas (the big lag fix)
// Sending every monster's and knight's whole state 20 times a second was most of the traffic. Now, after the
// first full copy, only the fields that CHANGED are sent. For an object that is still the same object (like a
// knight's current swing, which carries the whole weapon), only its changed fields go, as { $p: {...} }.
// The channel is reliable and in order, so a delta always lands on top of the one before it. If anyone may have
// missed one (just joined, skipped because their connection was backed up, between floors), they get a full copy.
const isPlain = v => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype && !(v.key && WEAPONS[v.key] === v);
const recs = new WeakMap(); // thing -> Map(field -> { v, s, sub })
function delta(obj, skip, key = obj) {
  let rec = recs.get(key); if (!rec) recs.set(key, rec = new Map());
  const out = {};
  for (const f of Object.keys(obj)) {
    if (skip && skip.has(f)) continue;
    const v = obj[f]; if (typeof v === 'function') continue;
    const r = rec.get(f);
    if (r && r.v === v && isPlain(v)) {                     // same object as last time: just its changed fields
      let d = null;
      for (const sf of Object.keys(v)) {
        const s = JSON.stringify(v[sf], rep); if (s === undefined) continue;
        if (r.sub.get(sf) !== s) { r.sub.set(sf, s); (d ||= {})[sf] = v[sf]; }
      }
      if (d) out[f] = { $p: d };
      continue;
    }
    const s = JSON.stringify(v, rep); if (s === undefined) continue;
    if (r && r.s === s && !isPlain(v)) continue;           // unchanged
    const sub = new Map();
    if (isPlain(v)) for (const sf of Object.keys(v)) { const ss = JSON.stringify(v[sf], rep); if (ss !== undefined) sub.set(sf, ss); }
    rec.set(f, { v, s, sub });
    out[f] = v;
  }
  return out;
}
// apply a delta (or a full copy) onto a thing. Returns false if a patch had nothing to land on (then ask for a full copy).
function patch(t, d) {
  let ok = true;
  for (const f of Object.keys(d)) {
    const v = d[f];
    if (v && typeof v === 'object' && v.$p) { if (t[f] && typeof t[f] === 'object') Object.assign(t[f], v.$p); else ok = false; }
    else t[f] = v;
  }
  return ok;
}

export function sendTo(kid, msg) { sendRaw(NET.conns.get(kid), msg); }
export function broadcast(msg, except) { for (const [kid, c] of NET.conns) if (kid !== except) sendRaw(c, msg); }
export function toHost(msg) { sendRaw(NET.host, msg); }

// Effects (particles, rings, damage numbers, slashes, impacts) made this frame get tagged and queued for sending.
export function tagNew(origin, queue = true) {
  for (const a of FX) for (const o of G[a]) if (!o._s) { o._s = 1; if (queue && online()) NET.out.push([a, o, origin]); }
  for (const b of G.projectiles) if (!b._s) { b._s = 1; if (queue && isClient() && b.mine) NET.out.push(['projectiles', b, origin]); }
}

// ---------------- setup
export function initNet() {
  G.knights = []; G.ctxRun = ctxRun; G.knightByKid = knight;
  // sounds the host makes are replayed on every client
  for (const name of Object.keys(sfx)) {
    const f = sfx[name];
    sfx[name] = (...a) => { if (isHost() && online() && !G.ctxQuiet) NET.sfxOut.push([name, a]); return f(...a); };
    sfx[name].raw = f;
  }
  // clients never damage monsters themselves: their hits go to the host
  const ohit = Player.prototype.hitEnemy;
  Player.prototype.hitEnemy = function (e, ...a) {
    if (G.noHurt) return; // (a copy of someone else's attack, just for looks)
    if (isClient()) { if (this === G.me && e && e.nid != null && !e.dead) toHost(['hit', e.nid, a, this.dashStrikeT || 0]); return; }
    return ohit.call(this, e, ...a);
  };
  const oeh = Enemy.prototype.hurt, oed = Enemy.prototype.die;
  Enemy.prototype.hurt = function (...a) {
    if (G.noHurt) return;
    // a guest's own special (an explosion, a lightning strike...): the damage goes to the host
    if (isClient()) { if (G.hurtFwd && this.nid != null && !this.dead) toHost(['ehurt', this.nid, a]); return; }
    return oeh.apply(this, a);
  };
  Enemy.prototype.die = function (...a) { if (isClient() || G.noHurt) return; return oed.apply(this, a); };
  const ofire = Player.prototype.fireArrow;
  Player.prototype.fireArrow = function (...a) { if (G.noHurt) return; return ofire.apply(this, a); }; // (the real arrows are sent as they are)

  // monsters hitting a remote knight: the host works out the hit, the knight's browser gets the knockback
  const oh = Player.prototype.hurt;
  Player.prototype.hurt = function (...a) {
    if (isClient()) return 'miss';
    if (this === G.me) return oh.apply(this, a);
    const b = { ivx: this.ivx, ivy: this.ivy };
    const r = oh.apply(this, a);
    if (r !== 'miss') sendTo(this.kid, ['hurt', { dvx: this.ivx - b.ivx, dvy: this.ivy - b.ivy, iframes: this.iframes, guardBreak: this.guardBreak, flash: this.flash, r }]);
    return r;
  };
  // RUNES: a rune's spell (the firebolt itself, the nova...) is drawn by code, which can't be sent. So every
  // browser casts everyone's runes itself, just for looks: only the host's copy does real damage (monsters
  // ignore hits on other browsers). Inside a rune, the sparks it makes are not sent (everyone makes their own),
  // except damage numbers, which only the host knows. Its sounds aren't sent either, for the same reason.
  G.runeScope = (fn, mark) => {
    if (!online()) return fn();
    tagNew(NET.myKid, true); // (send whatever was made before the rune)
    const q = G.ctxQuiet, n = G.spells.length; G.ctxQuiet = true; G.inScope = (G.inScope || 0) + 1;
    try { return fn(); } finally {
      G.ctxQuiet = q; G.inScope--;
      for (let i = n; i < G.spells.length; i++) { G.spells[i].rune = 1; if (mark) G.spells[i][mark] = 1; } // (spells it made are handled the same way)

      for (const a of FX) for (const o of G[a]) if (!o._s) { o._s = 1; if (a === 'texts' && isHost()) NET.out.push([a, o, -1]); }
    }
  };
  // WEAPON SPECIALS (waves, thrown glaives, signature charge attacks and on-hit bursts) are drawn by code too, so
  // they work like runes: the knight who did it announces it ('mir'), and everyone else plays a copy for looks
  // (a "ghost": it can't hurt anything). The real one still deals the damage: on the host as usual, or for a
  // guest, its hits and explosions are sent to the host.
  G.ghostScope = fn => { const g = G.noHurt; G.noHurt = true; try { return G.runeScope(fn, 'ghost'); } finally { G.noHurt = g; } };
  G.fwdScope = fn => { const f = G.hurtFwd; G.hurtFwd = true; try { return G.runeScope(fn, 'fwd'); } finally { G.hurtFwd = f; } };
  G.mirrored = (name, p, args, run) => {
    if (!online() || G.inScope || !p || p.kid == null || (isClient() && p !== G.me)) return run();
    const msg = ['mir', name, p.kid, args];
    if (isClient()) { toHost(msg); return G.fwdScope(run); }
    broadcast(msg); return G.runeScope(run);
  };
  for (const m of ['launchWave', 'throwGlaive']) {
    const o = Player.prototype[m]; MIR[m] = (k, a) => o.apply(k, a);
    Player.prototype[m] = function (...a) { return G.mirrored(m, this, a, () => o.apply(this, a)); };
  }
  Object.assign(MIR, SIG_RAW);
  const ocast = Player.prototype.cast;
  Player.prototype.cast = function (slot) { return G.runeScope(() => ocast.call(this, slot)); };
  G.netHook = (what, p, arg) => {
    if (what === 'cast' && isHost() && online() && runeIn(arg)) { broadcast(['rcast', p.kid, arg, p.aim, G.mouse.x, G.mouse.y]); return; } // everyone draws the host's rune themselves
    if (!isClient() || p !== G.me) return;
    if (what === 'dash') toHost(['dash', arg]);
    if (what === 'ehurt') { if (arg[0].nid != null && !arg[0].dead) toHost(['ehurt', arg[0].nid, arg[1]]); return 'sent'; }
    if (what === 'cast' && runeIn(arg)) toHost(['cast', arg, p.aim, G.mouse.x, G.mouse.y]);
  };
}

const status = s => NET.onStatus && NET.onStatus(s);
const randomCode = () => Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random() * 24)]).join('');

// Host: open a lobby. Works offline too (then it's just solo).
// Relay (TURN) servers from Metered, for networks that block direct connections (like school Wi-Fi).
// Browsers only use the relay when a direct connection fails. The key below is a front-end key: it can only
// fetch relay settings, so it's fine for it to be public.
const TURN = { app: 'moonstone', key: '2e278432e51888eb146a998338ff0ede33ca' };
let iceCache = null;
async function peerOptions() {
  const opt = { debug: 1 };
  if (!TURN.key) return opt;
  try {
    if (!iceCache) {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
      const r = await fetch(`https://${TURN.app}.metered.live/api/v1/turn/credentials?apiKey=${TURN.key}`, { signal: ctl.signal });
      clearTimeout(t);
      if (r.ok) iceCache = await r.json();
    }
    if (Array.isArray(iceCache) && iceCache.length) opt.config = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, ...iceCache] };
    if (opt.config && location.hash === '#relay') opt.config.iceTransportPolicy = 'relay'; // testing: always go through the relay (like school Wi-Fi)
  } catch { /* no relay: direct connections only */ }
  return opt;
}
const netError = e => e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error' || e.type === 'socket-closed'
  ? 'Could not reach the lobby server (' + e.type + '). This network may block it.' : 'Connection problem: ' + e.type;

export async function hostGame(name, color) {
  NET.role = 'host'; NET.myKid = 0;
  G.me = makeKnight(0, name, color, true); G.player = G.me; G.knights = [G.me];
  if (!window.Peer) { status('Playing solo (could not load the multiplayer library).'); return; }
  status('Opening a lobby...');
  const opts = await peerOptions();
  const tryOpen = (n = 0) => {
    const code = randomCode();
    const peer = new window.Peer(PEER_PREFIX + code, opts);
    peer.on('open', () => { NET.peer = peer; NET.code = code; status('Lobby code: ' + code); });
    peer.on('error', e => {
      if (e.type === 'unavailable-id' && n < 4) { peer.destroy(); tryOpen(n + 1); return; }
      if (!NET.code) status('Playing solo. ' + netError(e));
    });
    peer.on('connection', conn => onClientConnection(conn));
  };
  tryOpen();
}

function onClientConnection(conn) {
  let kid = null;
  conn.on('data', raw => {
    let msg; try { msg = JSON.parse(raw, rev); } catch { return; }
    if (msg[0] === 'hello') {
      if (G.knights.length >= MAX_KNIGHTS) { sendRaw(conn, ['full']); setTimeout(() => conn.close(), 500); return; }
      kid = NET.nextKid++;
      const taken = new Set(G.knights.map(kColor)), free = CRYSTAL_ORDER.filter(c => !taken.has(c));
      const want = msg[1].color, color = free.includes(want) ? want : free[Math.floor(Math.random() * free.length)] || 'frost'; // their saved color if it's free, else a random one nobody has yet
      const k = makeKnight(kid, String(msg[1].name || 'KNIGHT').slice(0, 10), color, false);
      k.x = G.me.x + 14; k.y = G.me.y;
      G.knights.push(k);
      NET.conns.set(kid, conn); conn.needFull = true;
      sendRaw(conn, ['welcome', kid, color]);
      sendRaw(conn, ['level', levelInfo(false)]);
      banner(k.name.toUpperCase() + ' JOINED', 'gold');
      NET.onParty && NET.onParty();
      return;
    }
    if (kid != null) onHostMessage(kid, msg);
  });
  conn.on('close', () => {
    if (kid == null) return;
    const k = knight(kid);
    NET.conns.delete(kid);
    G.knights = G.knights.filter(x => x.kid !== kid);
    if (k) banner(k.name.toUpperCase() + ' LEFT', 'red');
    NET.onParty && NET.onParty();
  });
}

// Client: join a lobby by its code.
export async function joinGame(code, name, color, onJoined) {
  if (!window.Peer) { status('Could not load the multiplayer library. Check your internet connection.'); return; }
  NET.role = 'client';
  status('Connecting...');
  const peer = new window.Peer(await peerOptions());
  // reached the lobby server but the connection itself never opens: usually a network blocking direct connections
  const slow = setTimeout(() => { if (!NET.code) status('Still connecting... If this never finishes, this network may be blocking the connection.'); }, 12000);
  NET.peer = peer;
  let joined = false;
  peer.on('open', () => {
    const conn = peer.connect(PEER_PREFIX + code.toUpperCase().trim(), { serialization: 'raw', reliable: true });
    NET.host = conn;
    conn.on('open', () => sendRaw(conn, ['hello', { name, color }]));
    conn.on('data', raw => {
      let msg; try { msg = JSON.parse(raw, rev); } catch { return; }
      if (msg[0] === 'welcome') {
        clearTimeout(slow); joined = true; NET.myKid = msg[1]; color = G.crystal = msg[2] || 'frost'; status('Joined!'); NET.code = code.toUpperCase().trim();
        G.me = makeKnight(NET.myKid, name, color, true); G.player = G.me; G.knights = [G.me];
        knightMap = new Map([[NET.myKid, G.me]]);
        onJoined && onJoined();
      } else if (msg[0] === 'full') status('That lobby is full (4 knights).');
      else onClientMessage(msg);
    });
    conn.on('close', () => { if (joined) NET.onClosed && NET.onClosed(); else status('Could not join that lobby.'); });
  });
  peer.on('error', e => { clearTimeout(slow); status(e.type === 'peer-unavailable' ? 'No lobby with that code.' : netError(e)); if (!joined) NET.role = 'solo'; });
}

// Dropping gear or materials on the ground (from the inventory). The host makes the drop; anyone can pick it up.
export function requestDrop(what) {
  if (isClient()) toHost(['drop', what]);
  else dropFrom(G.me, what);
}
function dropFrom(k, what) {
  const a = k.aim ?? 0, d = { x: k.x + Math.cos(a) * 8, y: k.y + Math.sin(a) * 6, z: 6, vx: Math.cos(a) * 40, vy: Math.sin(a) * 25, vz: 70, t: 0, still: true, lockKid: k.kid ?? 0 };
  if (what.item && what.item.type) G.drops.push({ ...d, type: 'item', item: what.item });
  else if (what.mat && what.n > 0) G.drops.push({ ...d, type: what.mat, n: Math.min(999, what.n | 0) });
}

// ---------------- host side
export const hostHandlers = {}; // filled in by main.js: use (a thing), etc.
function onHostMessage(kid, msg) {
  const k = knight(kid);
  if (!k) return;
  switch (msg[0]) {
    case 'st': { // the knight's own state (position, animation, aim...), sent ~30 times a second
      const s = msg[1], stale = s.seq !== NET.levelSeq; delete s.seq;
      // A report sent before they got the new floor still has their spot on the OLD floor. Applying it would drop
      // them somewhere random on the new map (often inside a combat or boss room, which then locks).
      if (stale) for (const f of ['x', 'y', 'vx', 'vy', 'ivx', 'ivy', 'state', 'action', 'dashDir']) delete s[f];
      for (const f of [...HOST_OWNED, 'local', 'kid', 'p', 'color']) delete s[f];
      if (s.name !== undefined) s.name = String(s.name).slice(0, 10) || k.name; // (renamed at the mirror shrine)
      if (!patch(k, s) && performance.now() - (k._askSt || 0) > 500) { k._askSt = performance.now(); sendTo(kid, ['fullst']); } // (we lost track: ask for all of it)
      if (msg[2]) { // their profile changed (forged something, equipped something, changed color)
        const p = msg[2];
        k.p.items = p.items; k.p.equip = p.equip; k.p.materials = p.materials; k.p.crystal = p.crystal; k.p.tree = p.tree || {};
      }
      break;
    }
    case 'hit': { const e = enemyByNid(msg[1]); if (e && !e.dead) ctxRun(k, () => { k.dashStrikeT = msg[3]; Player.prototype.hitEnemy.call(k, e, ...msg[2]); }, { diff: true }); break; }
    case 'ehurt': { const e = enemyByNid(msg[1]); if (e && !e.dead) ctxRun(k, () => e.hurt(...msg[2]), { diff: true }); break; }
    case 'dash': ctxRun(k, () => dashEffects(k, msg[1]), { origin: true }); break;
    case 'cast': if (runeIn(msg[1])) { G.runeScope(() => castAs(k, msg[1], msg[2], msg[3], msg[4], { diff: true })); broadcast(['rcast', kid, msg[1], msg[2], msg[3], msg[4]], kid); } break;
    case 'use': hostHandlers.use && hostHandlers.use(k, msg[1]); break;
    case 'surge': hostHandlers.surge && hostHandlers.surge(k); break; // Moon Surge (X)
    case 'dgn': hostHandlers.dgn && hostHandlers.dgn(k, msg[1]); break; // picked a dungeon at the Workshop portal
    case 'drop': dropFrom(k, msg[1] || {}); break;
    case 'mir': replay(k, msg[1], msg[3]); broadcast(['mir', msg[1], kid, msg[3]], kid); break; // a guest's weapon special: show it here and to the others
    case 'full': { const c = NET.conns.get(kid); if (c) c.needFull = true; break; } // they missed something: send a full copy
    case 'fx': for (const [a, o] of msg[1]) {
      o._s = 1; o._o = kid;
      if (a === 'slashes') { if (!o.owner) continue; o.style = reviveStyle(o.style); }
      if (a === 'projectiles') { o.ghost = true; o.mine = false; o.kid = kid; }
      G[a].push(o); NET.out.push([a, o, kid]);
    } break;
  }
}
const enemyByNid = nid => G.enemies.find(e => e.nid === nid);
const MIR = {}; // name -> (knight, args) => do it again, for looks
function replay(k, name, args) { if (name === "sigHit" && !args?.[1]) return; if (MIR[name] && k) G.ghostScope(() => ctxRun(k, () => MIR[name](k, args || []))); }
// cast knight k's rune as if they aimed at (mx, my)
function castAs(k, slot, aim, mx, my, opt) {
  ctxRun(k, () => {
    const m = { x: G.mouse.x, y: G.mouse.y };
    G.mouse.x = mx; G.mouse.y = my; k.aim = aim; k.runeCd = k.runeCd || {}; k.runeCd[slot] = 0;
    try { castRune(k, slot); } finally { G.mouse.x = m.x; G.mouse.y = m.y; }
  }, opt);
}

export function levelInfo(fresh) {
  const pos = {};
  for (const k of G.knights) pos[k.kid] = [k.x, k.y];
  return { seq: NET.levelSeq, hub: !G.depth, depth: G.depth, seed: G.seed, run: G.run, pos, fresh, ws: G.depth ? null : G.ws }; // (ws: the host's Workshop, workshop.js)
}
export function sendLevel(fresh) { NET.levelSeq++; broadcast(['level', levelInfo(fresh)]); for (const c of NET.conns.values()) c.needFull = true; }

const KNIGHT_SKIP = new Set(['p', 'glaive']);
// full: everything; otherwise only what changed (the gear list only when it changed)
const packKnight = (k, full) => {
  let s; if (full) { s = { ...k }; delete s.p; delete s.glaive; } else s = delta(k, KNIGHT_SKIP);
  const p = k === G.me ? equipProfile(G.items, G.equip, G.crystal, G.tree) : equipProfile(k.p.items, k.p.equip, k.p.crystal, k.p.tree);
  const ps = JSON.stringify(p), o = { kid: k.kid, name: k.name, s, gold: kGold(k), bless: k === G.me ? G.bless : k.p.bless, sac: k === G.me ? G.sacrificed : k.p.sacrificed };
  if (full || ps !== k._ps) o.p = p;
  if (!full) k._ps = ps;
  return o;
};
const packEnemy = (e, full) => full ? { ...e } : Object.assign(delta(e), { nid: e.nid });
const MAX_FX_PARTICLES = 70; // a big fight can make hundreds of sparks; friends get a sample (they're just sparks)

// what other browsers need to draw a knight: their color and the gear they have on
function equipProfile(items, equip, crystal, tree) {
  const ids = new Set(Object.values(equip || {}).filter(Boolean));
  return { crystal, equip, items: (items || []).filter(i => ids.has(i.id)), tree };
}

// Host: every frame. Sends snapshots ~20 times a second.
export function hostNetTick(dt) {
  tagNew(NET.myKid, true);
  if (!online()) { NET.out.length = 0; NET.sfxOut.length = 0; return; }
  NET.snapT -= dt;
  if (NET.snapT > 0) return;
  NET.snapT = 0.05;
  const L = G.level;
  const base = {
    seq: NET.levelSeq,
    k: G.knights.map(k => packKnight(k, false)),
    e: G.enemies.map(e => packEnemy(e, false)),
    p: G.projectiles, d: G.drops, g: G.glyphs,
    th: L ? L.things.filter(t => !STATIC_THINGS.has(t.kind)).map(t => { t.tid ??= ++tidN; return t; }) : [],
    rm: L ? L.rooms.map(m => [m.cleared ? 1 : 0, m.active ? 1 : 0, m.locked ? 1 : 0, m.seen ? 1 : 0, m.visited ? 1 : 0, m.wave || 0, m.waves ? m.waves.length : 0]) : [],
    tr: L ? L.traps.map(t => t.state === 'up' ? 2 : t.state === 'warn' ? 1 : 0) : [],
    hz: L ? { sh: L.shooters.map(s => s.state === 'aim' ? 1 : 0), da: L.darts.map(d => [Math.round(d.x), Math.round(d.y), d.vx]), fa: L.falls.map(f => [f.x, f.y, f.t, f.fall, f.done ? 1 : 0]), hx: packHx(L) } : null,
    sw: L?.secretWall?.broken ? 1 : 0,
    sfx: NET.sfxOut,
  };
  // the shared part is turned into text once (it used to be done again for every friend)
  const bs = JSON.stringify(base, rep);
  let fs = null; // the full copy, made only if someone needs it
  let parts = 0; const out = NET.out.filter(o => o[0] !== 'particles' || ++parts <= MAX_FX_PARTICLES || Math.random() < MAX_FX_PARTICLES / NET.out.length);
  for (const [kid, c] of NET.conns) {
    // their connection is backed up (slow Wi-Fi): skip this one instead of piling up lag, and catch them up after
    if ((c.dataChannel?.bufferedAmount || 0) > 96 * 1024) { c.needFull = true; continue; }
    const fx = JSON.stringify(out.filter(o => o[2] !== kid).map(o => [o[0], o[1]]), rep);
    let b = bs;
    if (c.needFull) { fs ??= JSON.stringify({ ...base, f: 1, k: G.knights.map(k => packKnight(k, true)), e: G.enemies.map(e => packEnemy(e, true)) }, rep); b = fs; c.needFull = false; }
    sendStr(c, '["snap",' + b.slice(0, -1) + ',"fx":' + fx + '}]');
  }
  NET.out = []; NET.sfxOut = [];

}
let tidN = 0;

// ---------------- client side
let pendingLevel = null;
function onClientMessage(msg) {
  switch (msg[0]) {
    case 'level': NET.levelSeq = msg[1].seq; NET.onLevel && NET.onLevel(msg[1]); break;
    case 'snap': if (msg[1].seq === NET.levelSeq && G.level) applySnap(msg[1]); else NET.missed = true; break;
    case 'fullst': stRec = null; break; // the host lost track of our knight: send all of it next time
    case 'hurt': { const h = msg[1], p = G.me; p.ivx += h.dvx; p.ivy += h.dvy; p.iframes = Math.max(p.iframes, h.iframes); p.flash = h.flash;
      if (h.r === 'break') { p.guardBreak = h.guardBreak; p.blocking = false; p.action = null; }
      if (h.r === 'hit') { p.action = null; G.vignette = 1; G.shake = Math.max(G.shake, 4); G.hitstop = Math.max(G.hitstop, 0.06); }
      break; }
    case 'grant': {
      for (const [key, d] of Object.entries(msg[1].mats)) { G.materials[key] = (G.materials[key] || 0) + d; if (key === 'shard#0' && d > 0 && G.depth) G.moonFed = (G.moonFed || 0) + d; } // (shards found feed your Moonstone)
      for (const o of msg[1].items) { const it = addItem(o.type); Object.assign(it, o, { id: it.id }); }
      break;
    }
    case 'mir': { const k = msg[2] === NET.myKid ? G.me : knightMap.get(msg[2]); if (k && (k === G.me || k.p)) replay(k, msg[1], msg[3]); break; }
    case 'rcast': { const k = knightMap.get(msg[1]); if (k && k !== G.me && k.p) G.runeScope(() => castAs(k, msg[2], msg[3], msg[4], msg[5])); break; } // another knight's rune, just for looks
    case 'tp': G.me.x = msg[1]; G.me.y = msg[2]; G.me.ivx = G.me.ivy = 0; break;
    case 'respawn': Object.assign(G.me, { dead: false, x: msg[1], y: msg[2], hp: msg[3], iframes: 1.5, action: null, state: 'idle' }); break;
    case 'fade': G.fadeDir = 1; G.onFade = null; G.waitLevel = true; break;
    case 'wipe': NET.onWipe && NET.onWipe(); break;
    case 'win': NET.onWin && NET.onWin(msg[1]); break;
  }
}

function applySnap(s) {
  const L = G.level, me = G.me;
  if (s.f) NET.missed = false;
  let lost = NET.missed; // a delta arrived for something we never got a full copy of

  // knights
  const seen = new Set();
  for (const kk of s.k) {
    seen.add(kk.kid);
    if (kk.kid === NET.myKid) {
      const wasDead = me.dead;
      for (const f of HOST_OWNED) if (kk.s[f] !== undefined) me[f] = kk.s[f];
      if (me.dead && !wasDead) { me.action = null; me.blocking = false; }
      G.gold = kk.gold; G.bless = kk.bless || []; G.sacrificed = kk.sac || 0;
      continue;
    }
    let k = knightMap.get(kk.kid);
    if (!k) { if (!s.f && !kk.p) { lost = true; continue; } k = Object.create(Player.prototype); knightMap.set(kk.kid, k); Object.assign(k, kk.s); }
    const { x, y, ...rest } = kk.s;
    if (!patch(k, rest)) lost = true;
    if (x !== undefined) { k._tx = x; k._ty = y ?? k._ty; } else if (y !== undefined) k._ty = y;
    if (k.x === undefined || Math.hypot(k.x - k._tx, k.y - k._ty) > 80) { k.x = k._tx; k.y = k._ty; }
    if (kk.p) k._eq = kk.p;
    k.kid = kk.kid; k.name = kk.name; k.local = false; k.p = { tree: {}, ...k._eq, gold: kk.gold, bless: kk.bless, sacrificed: kk.sac, materials: {}, goldFrac: 0 };

  }
  for (const kid of [...knightMap.keys()]) if (!seen.has(kid) && kid !== NET.myKid) knightMap.delete(kid);
  G.knights = [...knightMap.values()].sort((a, b) => a.kid - b.kid);
  // monsters (moved smoothly toward their new positions)
  const next = new Map();
  for (const d of s.e) {
    let e = enemyMap.get(d.nid);
    if (!e) { if (d.kind === undefined) { lost = true; continue; } e = Object.create(Enemy.prototype); Object.assign(e, d); e._tx = e.x; e._ty = e.y; }
    else {
      const { x, y, ...rest } = d; if (!patch(e, rest)) lost = true;
      if (x !== undefined) e._tx = x; if (y !== undefined) e._ty = y;
      if (Math.hypot(e.x - e._tx, e.y - e._ty) > 60) { e.x = e._tx; e.y = e._ty; }
    }

    next.set(d.nid, e);
  }
  enemyMap = next; G.enemies = [...next.values()];
  G.projectiles = [...G.projectiles.filter(b => b.mine), ...s.p.filter(b => !(b.ghost && b.kid === NET.myKid)).map(b => (b._s = 1, b.mine = false, b))];
  G.drops = s.d; G.glyphs = s.g;
  L.things = L.staticThings.concat(s.th);
  G.forge = s.th.find(t => t.kind === 'forge') || null;
  s.rm.forEach((r, i) => {
    const m = L.rooms[i]; if (!m) return;
    m.cleared = !!r[0]; m.active = !!r[1]; m.seen = !!r[3]; m.visited = !!r[4]; m.wave = r[5]; m.waves = { length: r[6] };
    if (!!r[2] !== !!m.locked) NET.lockRoom && NET.lockRoom(m, !!r[2]);
  });
  s.tr.forEach((v, i) => { if (L.traps[i]) L.traps[i].state = v === 2 ? 'up' : v === 1 ? 'warn' : 'down'; });
  if (s.hz) { // dart statues, darts, falling rocks
    s.hz.sh.forEach((v, i) => { if (L.shooters[i]) L.shooters[i].state = v ? 'aim' : 'idle'; });
    L.darts = s.hz.da.map(([x, y, vx]) => ({ x, y, vx }));
    L.falls = s.hz.fa.map(([x, y, t, fall, done]) => ({ x, y, t, fall, done: !!done }));
    unpackHx(L, s.hz.hx); // the Hollows' traps
  }
  if (s.sw && L.secretWall && !L.secretWall.broken) NET.breakWall && NET.breakWall(L.secretWall);
  for (const [a, o] of s.fx) { if (a === 'slashes') { if (!o.owner) continue; o.style = reviveStyle(o.style); } o._s = 1; G[a].push(o); }
  for (const [name, a] of s.sfx) sfx[name]?.raw?.(...a);
  if (lost && !s.f && performance.now() - askedFull > 500) { askedFull = performance.now(); NET.missed = false; toHost(['full']); }
}
let askedFull = 0, stRec = null;

// Client: every frame. Moves other knights and monsters smoothly, and sends our knight's state ~30 times a second.
export function clientNetTick(dt) {
  const k = 1 - Math.exp(-dt * 16);
  for (const e of G.enemies) if (e._tx !== undefined) { e.x += (e._tx - e.x) * k; e.y += (e._ty - e.y) * k; }
  for (const o of G.knights) if (o !== G.me && o._tx !== undefined) { o.x += (o._tx - o.x) * k; o.y += (o._ty - o.y) * k; }
  for (const g of G.glyphs) g.t += dt;
  for (const b of G.projectiles) if (!b.mine) { b.x += b.vx * dt; b.y += b.vy * dt; }
  tagNew(NET.myKid, true);
  NET.stT -= dt;
  if (NET.stT > 0 || !NET.host?.open || G.waitLevel) return; // (between floors: wait for the new one)
  NET.stT = 1 / 30;
  if (!stRec) { stRec = {}; recs.delete(stRec); } // (a fresh key = a full copy)
  const st = delta(G.me, ST_SKIP, stRec); st.seq = NET.levelSeq;
  // the whole inventory is only checked for changes 4 times a second (turning it into text is the slow part)
  let prof = null;
  if ((NET.profT = (NET.profT || 0) - 1) <= 0) {
    NET.profT = 8;
    const p = { items: G.items, equip: G.equip, materials: G.materials, crystal: G.crystal, tree: G.tree }, ps = JSON.stringify(p);
    if (ps !== NET.profStr) { prof = p; NET.profStr = ps; }
  }
  toHost(['st', st, prof]);

  if (NET.out.length) { toHost(['fx', NET.out.map(o => [o[0], o[1]])]); NET.out = []; }
}
const ST_SKIP = new Set(['p', 'glaive', ...HOST_OWNED]);
export function clientUse(t) { toHost(['use', t.tid]); }
export { STATIC_THINGS };
