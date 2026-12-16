// Player accounts: a username and password, and a save with your gear, materials, color and knight name.
// While you're logged in, the game saves every few seconds, and going back to the Workshop doesn't wipe your
// stuff (only gold and blessings reset each run).
//
// ONLINE (Firebase): accounts live in Firebase Authentication and saves in Firestore (saves/{uid}), so you can
// log in from any browser. The username becomes a made-up email (name@players.moonstone.game) because Firebase
// logs in with emails; nothing is ever sent to it. The database rules only let you read and write your own save.
// Every save is also kept in this browser, so the game still works offline (or when a network blocks Firebase),
// and a browser-only account from before is moved online the first time you log in with it.
// SAVE CODES still work as a backup: the whole account as one line of text.
//
// In this browser the password is stored only as a salted SHA-256 hash (for offline logins).

import { G } from './state.js';
import { WEAPONS, initInventory, setNextId } from './weapons.js';
import { ARMOR } from './armor.js';
import { RUNES } from './skills.js';
import { startMaterials, starterMaterials } from './materials.js';

const STORE = 'moonstone-accounts';
// The Firebase web config: this is public by design (it only says WHICH project to talk to). What keeps saves
// safe is Firebase Authentication plus the Firestore rules.
const FIREBASE = {
  apiKey: 'AIzaSyBYq0hmMnjj1V6oANrZ5sgffltMx3DAbxg',
  authDomain: 'moonstone-4a03b.firebaseapp.com',
  projectId: 'moonstone-4a03b',
  storageBucket: 'moonstone-4a03b.firebasestorage.app',
  messagingSenderId: '581025762148',
  appId: '1:581025762148:web:d59dcae91999bc05874871',
};
const SDK = 'https://www.gstatic.com/firebasejs/12.0.0/';
const CLOUD_EVERY = 20; // seconds between online saves (only when something changed)

// Loads Firebase the first time it's needed. null when it can't be reached (offline, or blocked by the network).
let fbP = null;
function cloud() {
  fbP ??= (async () => {
    const [app, auth, fs] = await withTimeout(Promise.all(['app', 'auth', 'firestore'].map(m => import(SDK + 'firebase-' + m + '.js'))), 10000);
    const a = app.initializeApp(FIREBASE);
    return { auth: auth.getAuth(a), db: fs.getFirestore(a), A: auth, F: fs };
  })().catch(() => { fbP = null; return null; }); // (try again next time)
  return fbP;
}
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no({ code: 'timeout' }), ms))]);
const emailOf = name => keyOf(name).replace(/ /g, '_') + '@players.moonstone.game';
const OFFLINE = new Set(['timeout', 'auth/network-request-failed', 'unavailable', 'auth/internal-error']);
const BAD_LOGIN = new Set(['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password', 'auth/invalid-login-credentials']);
// The save in Firestore is one JSON string (Firestore can't hold every shape of data the game uses).
async function cloudLoad(fb, uid) {
  const d = await withTimeout(fb.F.getDoc(fb.F.doc(fb.db, 'saves', uid)), 10000);
  if (!d.exists()) return null;
  const v = d.data(); try { return { save: JSON.parse(v.data), saved: v.saved || 0 }; } catch { return null; }
}
const cloudWrite = (fb, uid, user, save, saved) => fb.F.setDoc(fb.F.doc(fb.db, 'saves', uid), { user, data: JSON.stringify(save), saved });
const CODE_PREFIX = 'MOON1:';
// user: the logged-in account's key (lowercase username), or null for a guest. crystal: your chosen color (a lobby
// may hand you a different one if someone already has yours; that doesn't change your save).
// uid: the Firebase account while logged in online (null = this browser only). note: a message for the title screen.
export const ACC = { user: null, crystal: null, uid: null, note: '' };
export const online = () => !!ACC.uid;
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

// Remember the account in this browser (for offline logins and as a backup of the online save).
async function cacheLocal(name, pass, save, saved, cloudAcc) {
  const a = all(), salt = Math.random().toString(36).slice(2, 12);
  a[keyOf(name)] = { user: name.trim(), salt, hash: await hash(salt, pass), save, saved, made: a[keyOf(name)]?.made || Date.now(), cloud: !!cloudAcc };
  store(a);
}
// STAY LOGGED IN: the account you last logged in with is remembered in this browser until you press LOG OUT.
// (Firebase remembers its own login too, so the online save keeps working.)
const SESSION = 'moonstone-session';
function begin(name, save, uid) {
  localStorage.setItem(SESSION, keyOf(name));
  ACC.user = keyOf(name); ACC.uid = uid || null; ACC.crystal = save.crystal || null;
  loadSave(save); cloudSaved = JSON.stringify(save); cloudT = 0;
}

// Returns an error message, or null when it worked. ACC.note says whether it's online.
export async function createAccount(name, pass) {
  if (!okName(name)) return 'Usernames are 3-16 letters, numbers, spaces, _ or -.';
  if (pass.length < 6) return 'Pick a password of at least 6 characters.';
  if (all()[keyOf(name)]) return 'That username is already on this computer. Log in instead?';
  // a brand-new knight: bare fists and the starter materials
  initInventory(); starterMaterials();
  const save = { name: name.trim().toUpperCase().slice(0, 10), crystal: null, items: G.items, equip: G.equip, materials: G.materials }, now = Date.now();
  const fb = await cloud();
  let uid = null;
  if (fb) {
    try {
      uid = (await withTimeout(fb.A.createUserWithEmailAndPassword(fb.auth, emailOf(name), pass), 10000)).user.uid;
      await withTimeout(cloudWrite(fb, uid, name.trim(), save, now), 10000);
    } catch (e) {
      if (e.code === 'auth/email-already-in-use') return 'That username is taken. Pick another, or log in.';
      if (e.code === 'auth/too-many-requests') return 'Too many tries. Wait a minute and try again.';
      if (!OFFLINE.has(e.code) && !uid) return 'Couldn\'t make the account (' + (e.code || 'error') + ').';
      uid = uid || null; // made, but the first save didn't go through: it will next time
    }
  }
  await cacheLocal(name, pass, save, now, !!uid);
  begin(name, save, uid);
  ACC.note = uid ? 'Saved online: log in from any browser.' : 'Can\'t reach the save server, so this account is saved on THIS computer only for now.';
  return null;
}
export async function logIn(name, pass) {
  const local = all()[keyOf(name)], localOk = !!local && await hash(local.salt, pass) === local.hash;
  const offline = () => {
    if (!local) return 'Can\'t reach the save server, and this computer has no account with that name.';
    if (!localOk) return 'Wrong password.';
    begin(name, local.save, null);
    ACC.note = 'Can\'t reach the save server: playing from this computer\'s save. It goes online next time you log in with a connection.';
    return null;
  };
  const fb = await cloud();
  if (!fb) return offline();
  let uid = null, moved = false;
  try {
    uid = (await withTimeout(fb.A.signInWithEmailAndPassword(fb.auth, emailOf(name), pass), 10000)).user.uid;
  } catch (e) {
    if (OFFLINE.has(e.code)) return offline();
    if (e.code === 'auth/too-many-requests') return 'Too many tries. Wait a minute and try again.';
    if (!BAD_LOGIN.has(e.code)) return 'Couldn\'t log in (' + (e.code || 'error') + ').';
    if (!localOk) return local ? 'Wrong password.' : 'Wrong username or password.';
    // an account that only lived in this browser: move it online now
    try { uid = (await withTimeout(fb.A.createUserWithEmailAndPassword(fb.auth, emailOf(name), pass), 10000)).user.uid; moved = true; }
    catch (e2) {
      if (e2.code === 'auth/email-already-in-use') return 'Someone already has that username online. Wrong password?';
      if (e2.code === 'auth/weak-password') { const r = offline(); if (!r) ACC.note = 'Your password is too short to go online (6+ characters). Playing from this computer\'s save.'; return r; }
      return offline();
    }
  }
  // the newest of the online save and this browser's copy wins
  let c = null; try { c = await cloudLoad(fb, uid); } catch { }
  const useLocal = localOk && (!c || (local.saved || 0) > c.saved);
  let save = useLocal ? local.save : c ? c.save : null, saved = useLocal ? (local.saved || Date.now()) : c ? c.saved : Date.now();
  const restore = pendingCode && keyOf(pendingCode.user) === keyOf(name);
  if (restore) { save = pendingCode.save; saved = Date.now(); pendingCode = null; } // a save code you loaded before logging in
  if (!save) { initInventory(); starterMaterials(); save = { name: name.trim().toUpperCase().slice(0, 10), crystal: null, items: G.items, equip: G.equip, materials: G.materials }; }
  if (useLocal || !c || restore) try { await withTimeout(cloudWrite(fb, uid, name.trim(), save, saved), 10000); } catch { }
  await cacheLocal(name, pass, save, saved, true);
  begin(name, save, uid);
  ACC.note = restore ? 'Restored your save code backup.' : moved ? 'Your account is online now: log in from any browser.' : 'Saved online.';
  return null;
}
export async function logOut() {
  saveNow(); await pushCloud(true);
  const fb = ACC.uid && await cloud(); if (fb) fb.A.signOut(fb.auth).catch(() => { });
  ACC.user = null; ACC.uid = null; localStorage.removeItem(SESSION);
}
// On page load: log back in to the remembered account, without the password. Returns true if it did.
export async function resume() {
  const k = localStorage.getItem(SESSION), local = k && all()[k];
  if (!local) { localStorage.removeItem(SESSION); return false; }
  const fb = local.cloud ? await cloud() : null;
  let uid = null, c = null;
  if (fb) try {
    await withTimeout(fb.auth.authStateReady(), 10000);
    const u = fb.auth.currentUser;
    if (u && u.email === emailOf(local.user)) { uid = u.uid; c = await cloudLoad(fb, uid); }
  } catch { }
  if (G.state === "play" || ACC.user) return false; // (already playing as a guest, or logged in by hand meanwhile)
  const useCloud = c && c.saved > (local.saved || 0);
  if (useCloud) { const a = all(); a[k] = { ...local, save: c.save, saved: c.saved }; store(a); }
  begin(local.user, useCloud ? c.save : local.save, uid);
  ACC.note = uid ? 'Saved online.' : local.cloud ? 'Can\'t reach the save server: playing from this computer\'s save for now.' : '';
  return true;
}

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

let lastSaved = '', cloudSaved = '', cloudT = 0, pushing = null;
export function saveNow() {
  if (!ACC.user || G.state !== 'play') return; // (on the title screen the save is already up to date)
  const a = all(), acc = a[ACC.user];
  if (!acc) return;
  const save = { name: G.me?.name || acc.save.name, crystal: ACC.crystal || acc.save.crystal, items: G.items, equip: G.equip, materials: G.materials };
  const str = JSON.stringify(save);
  if (str === lastSaved) return;
  acc.save = save; acc.saved = Date.now(); store(a); lastSaved = str;
}
// The online save: at most every CLOUD_EVERY seconds, and only when it changed (Firebase's free plan limits writes).
async function pushCloud(now) {
  if (!ACC.uid) return;
  if (pushing) { if (!now) return; await pushing; } // (a save on its way: wait for it, then send the newest)
  const acc = all()[ACC.user];
  if (!acc || JSON.stringify(acc.save) === cloudSaved) return;
  if (!now && Date.now() - cloudT < CLOUD_EVERY * 1000) return;
  const fb = await cloud(); if (!fb || !ACC.uid) return;
  cloudT = Date.now();
  const str = JSON.stringify(acc.save);
  pushing = withTimeout(cloudWrite(fb, ACC.uid, acc.user, acc.save, acc.saved || Date.now()), 10000).then(() => { cloudSaved = str; }, () => { });
  await pushing; pushing = null;
}
setInterval(() => { saveNow(); pushCloud(false); }, 3000);
const leaving = () => { saveNow(); pushCloud(true); };
addEventListener('beforeunload', leaving);
addEventListener('pagehide', leaving);
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') leaving(); });

// SAVE CODE: the whole account as one line of text, to carry it to another computer.
export function saveCode() {
  saveNow();
  const acc = all()[ACC.user];
  return acc ? CODE_PREFIX + btoa(unescape(encodeURIComponent(JSON.stringify(acc)))) : '';
}
// Returns [error, username]. A code for an account this computer already has replaces that save. For an online
// account the code waits until you log in, then replaces the online save (so you still need the password).
let pendingCode = null;
export function loadCode(code) {
  try {
    code = code.trim();
    if (!code.startsWith(CODE_PREFIX)) return ['That doesn\'t look like a Moonstone save code.'];
    const acc = JSON.parse(decodeURIComponent(escape(atob(code.slice(CODE_PREFIX.length)))));
    if (!acc.user || !acc.salt || !acc.hash || !acc.save) return ['That save code is broken or incomplete.'];
    if (acc.cloud) { pendingCode = acc; return [null, acc.user]; }
    const a = all(); a[keyOf(acc.user)] = { ...acc, saved: Date.now() }; store(a);
    return [null, acc.user];
  } catch { return ['That save code is broken or incomplete.']; }
}
