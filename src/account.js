// Player accounts, kept in this browser (no server): a username and password, and a save with your gear,
// materials, color and knight name. While you're logged in, the game saves every few seconds, and going back
// to the Workshop no longer wipes your stuff (only gold and blessings reset each run).
//
// A save lives in the browser it was made in. To move it to another computer, copy its SAVE CODE (a block of
// text) and load it there; you still need the password to log in.
//
// The password is stored only as a salted SHA-256 hash. It keeps other people on the same computer out of your
// save; it is not bank-level security (anyone with the save code or the browser's storage could edit a save).

import { G } from './state.js';
import { WEAPONS, initInventory, setNextId } from './weapons.js';
import { ARMOR } from './armor.js';
import { RUNES } from './skills.js';
import { startMaterials, starterMaterials } from './materials.js';

const STORE = 'moonstone-accounts';
const CODE_PREFIX = 'MOON1:';
// user: the logged-in account's key (lowercase username), or null for a guest. crystal: your chosen color (a lobby
// may hand you a different one if someone already has yours; that doesn't change your save).
export const ACC = { user: null, crystal: null };
export const rememberCrystal = c => { ACC.crystal = c; };

const all = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };
const store = a => localStorage.setItem(STORE, JSON.stringify(a));
const keyOf = name => name.trim().toLowerCase();
export const loggedIn = () => !!ACC.user;
export const accountName = () => ACC.user && all()[ACC.user]?.user;

async function hash(salt, pass) {
  const data = new TextEncoder().encode(salt + ':' + pass);
  if (crypto?.subtle) return [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map(b => b.toString(16).padStart(2, '0')).join('');
  let h = 2166136261; for (const b of data) h = Math.imul(h ^ b, 16777619); // (very old browsers only)
  return (h >>> 0).toString(16);
}
const okName = n => /^[a-z0-9 _-]{3,16}$/i.test(n.trim());

// Returns an error message, or null when it worked.
export async function createAccount(name, pass) {
  if (!okName(name)) return 'Usernames are 3-16 letters, numbers, spaces, _ or -.';
  if (pass.length < 4) return 'Pick a password of at least 4 characters.';
  const a = all(), k = keyOf(name);
  if (a[k]) return 'That username is taken on this computer. Log in instead?';
  const salt = Math.random().toString(36).slice(2, 12);
  // a brand-new knight: bare fists and the starter materials
  initInventory(); starterMaterials();
  const save = { name: name.trim().toUpperCase().slice(0, 10), crystal: null, items: G.items, equip: G.equip, materials: G.materials };
  a[k] = { user: name.trim(), salt, hash: await hash(salt, pass), save, made: Date.now() };
  store(a);
  ACC.user = k; ACC.crystal = null; lastSaved = '';
  return null;
}
export async function logIn(name, pass) {
  const a = all(), acc = a[keyOf(name)];
  if (!acc) return 'No account with that name on this computer. Make one, or load a save code.';
  if (await hash(acc.salt, pass) !== acc.hash) return 'Wrong password.';
  ACC.user = keyOf(name); ACC.crystal = acc.save.crystal || null;
  loadSave(acc.save);
  return null;
}
export function logOut() { saveNow(); ACC.user = null; }

// Put a save into the game (skipping anything that no longer exists in this version of the game).
function loadSave(s) {
  const known = t => WEAPONS[t] || ARMOR[t] || (t.startsWith('rune_') && RUNES[t.slice(5)]);
  initInventory(); startMaterials();
  G.items = (s.items || []).filter(it => it && known(it.type));
  const ids = new Set(G.items.map(i => i.id));
  for (const [slot, id] of Object.entries(s.equip || {})) if (slot in G.equip) G.equip[slot] = ids.has(id) ? id : null;
  for (const [k, n] of Object.entries(s.materials || {})) if (k in G.materials && n > 0) G.materials[k] = n;
  setNextId(Math.max(0, ...G.items.map(i => i.id)) + 1);
  lastSaved = '';
}
export const savedCrystal = () => ACC.user ? all()[ACC.user]?.save.crystal : null;
export const savedName = () => ACC.user ? all()[ACC.user]?.save.name : null;

let lastSaved = '';
export function saveNow() {
  if (!ACC.user || G.state !== 'play') return; // (on the title screen the save is already up to date)
  const a = all(), acc = a[ACC.user];
  if (!acc) return;
  const save = { name: G.me?.name || acc.save.name, crystal: ACC.crystal || acc.save.crystal, items: G.items, equip: G.equip, materials: G.materials };
  const str = JSON.stringify(save);
  if (str === lastSaved) return;
  acc.save = save; acc.saved = Date.now(); store(a); lastSaved = str;
}
setInterval(saveNow, 3000);
addEventListener('beforeunload', saveNow);
addEventListener('pagehide', saveNow);

// SAVE CODE: the whole account as one line of text, to carry it to another computer.
export function saveCode() {
  saveNow();
  const acc = all()[ACC.user];
  return acc ? CODE_PREFIX + btoa(unescape(encodeURIComponent(JSON.stringify(acc)))) : '';
}
// Returns [error, username]. A code for an account this computer already has replaces that save.
export function loadCode(code) {
  try {
    code = code.trim();
    if (!code.startsWith(CODE_PREFIX)) return ['That doesn\'t look like a Moonstone save code.'];
    const acc = JSON.parse(decodeURIComponent(escape(atob(code.slice(CODE_PREFIX.length)))));
    if (!acc.user || !acc.salt || !acc.hash || !acc.save) return ['That save code is broken or incomplete.'];
    const a = all(); a[keyOf(acc.user)] = acc; store(a);
    return [null, acc.user];
  } catch { return ['That save code is broken or incomplete.']; }
}
