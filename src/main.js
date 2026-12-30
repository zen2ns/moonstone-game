// Entry point: setup, input, main loop, rendering, lighting and HUD.

import { G, W, H, setView, input, consumePressed, rand, TAU, dist, clamp } from './state.js';
import { buildSprites, CRYSTALS, CRYSTAL_ORDER, OUT, heroSprites, S } from './sprites.js';
import { buildCryptSprites } from './crypt_sprites.js';
import { loadFxArt, updateFxs, drawFxs, item } from './fx_art.js';
import { KA, loadKnightArt, paintedPortrait } from './knight_art.js';
import { buildArt, footing, hovers } from './art.js';
import { drawFades } from './deaths.js';
import { buildDecor } from './decor.js';
import { buildHollowsSprites } from './hollows_sprites.js';
import { buildGloamSprites } from './gloam_sprites.js';
import './hollows.js';
import './gloam.js';
import { drawBossGround, drawBossOver, ultOn, PHASES } from './bossphases.js';
import { Player } from './player.js';
import { updateProjectiles, drawProjectile, updateDrops, drawDrop, ENEMY_DEFS } from './enemies.js';
import { MATERIALS, BASE_MATS, ESSENCES, buildMaterialSprites, startMaterials, starterMaterials, haveType, matIconURL, devTick } from './materials.js';
import { initForge, openForge, closeForge, nearForge } from './forge.js';
import { DUNGEONS, dungeon, openDungeonMenu, initDungeonMenu, dungeonMenuKey, setDungeonPreview } from './dungeons.js';
import { dungeonPreview, holdDoors } from './room.js';
import { containEnemies } from './room.js';
import { FLOORS, startRoom, enterHub, newFloor, updateRoom, drawGlyph, drawWalls, drawTraps, thingsToDraw, levelLights, drawMinimap, computeInteract, splashes, drawWakes, roomNetSetup, drawStragglers, setDifficulty } from './room.js';
import { NET, initNet, hostGame, joinGame, online, isClient, ctxRun, nearestKnight, hostNetTick, clientNetTick, clientUse, tagNew, kColor, broadcast, sendLevel, lobbySync, cancelJoin, hangUp } from './net.js';
import { runeIcon } from './skills.js';
import { itemOf } from './state.js';
import { ROOM_LABEL, PROMPT_Y, specialHUD } from './specials.js';
import { blessingDef } from './blessings.js';
import { pixelText } from './fx.js';
import { frame as stone, bar, RAMP, slotURL } from './hud.js';
import { updateFx, dust, drawParticle, drawRings, drawTexts, spark, ring, banner, updateSlashes, slashLights, drawImpacts } from './fx.js';
import { initAudio, toggleMute, toggleMusic, sfx, uiSfx } from './sfx.js';
import { readyMusic, audioTick } from './music.js';
import { startScene, updateStory, resetStory, sceneCam, drawScene, drawStoryHUD, drawStoryWorld, watching } from './story.js';
import { isMuted } from './sfx.js';
if (isMuted()) setTimeout(() => { document.getElementById('mute').textContent = 'SOUND OFF'; });
import { initInventory, weapon } from './weapons.js';
import { ACC, online as savedOnline, rememberCrystal, loggedIn, accountName, createAccount, logIn, logOut, resume, savedCrystal, savedName, saveNow, openGuest, guestHasStuff, nameGuest } from './account.js';
import { updateSpells, drawSpells, spellLights , ELEMENTS } from './skills.js';
import { initUI, toggleInventory, drawPreview, updateWeaponHUD , itemIcon } from './ui.js';
import { initCorruption, requestSurge, drawCorruptionHUD, drawPartyCorruption } from './corruption.js';
import { monsterTurn, drawCursesGround, drawCursesOver, drawNight } from './curses.js';
import { initWorkshop, usePool, updateRing, drawRing } from './workshop.js';
import { updatePets, hostPets, petThings, petShadow, petLights, PETS } from './pets.js';
import { initRanch, openRanch, ranchKey, ranchInfo, ranchGlade, buildRanch, ranchArrive, updateRanch, ranchThings, ranchGround, ranchNames, patable, pat, drawRanchMenu } from './ranch.js';
import { initTree, openTree, closeTree } from './treeui.js';
import { SHARD, have } from './materials.js';
import { free, zoneAt, updateArena } from './world.js';
import { nearX } from './hit.js';
import { VIEW } from './view.js';
import { shadeForest, drawForestAir } from './forest.js';
import { drawTitle, TITLE } from './title.js';
import { openLobby, initLobby, drawLobby } from './lobby.js';
import { picturesReady, picturesLeft } from './pictures.js';
import { SET, initSettings, toggleSettings, zoomSteps } from './settings.js';

// You see about 480 x 270 game pixels, drawn at the real size they have on screen (SS dots per game pixel). Both are set
// in resize: the game fills the window by zooming in a little, never by stretching the picture.
let SS = 2, hudK = 1;
// A circle or ellipse whose radius shrinks below zero (the last frame of an effect) throws an error in the browser; draw it at size 0 instead.
{ const P = CanvasRenderingContext2D.prototype, arc = P.arc, ell = P.ellipse;
  P.arc = function (x, y, r, ...a) { return arc.call(this, x, y, r > 0 ? r : 0, ...a); };
  P.ellipse = function (x, y, rx, ry, ...a) { return ell.call(this, x, y, rx > 0 ? rx : 0, ry > 0 ? ry : 0, ...a); }; }
const canvas = document.getElementById('game');
canvas.width = W * SS; canvas.height = H * SS;
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
const wrap = document.getElementById('wrap');

// Lighting is drawn at half resolution for chunky pixel light.
const light = document.createElement('canvas');
light.width = W / 2; light.height = H / 2;
const lctx = light.getContext('2d');

buildSprites();
buildCryptSprites(); buildHollowsSprites(); buildGloamSprites(); buildArt(); loadKnightArt(); loadFxArt(); setDungeonPreview(dungeonPreview);
buildMaterialSprites(); buildDecor();
startMaterials();
initInventory();
initUI();
initForge();
initDungeonMenu();
initCorruption();
initWorkshop(); G.ranch = { info: ranchInfo, glade: ranchGlade, build: buildRanch }; G.ranchArrive = ranchArrive; initRanch();
initTree();
function $(id) { return document.getElementById(id); }
initNet();
roomNetSetup();
G.player = G.me = new Player(240, 230); G.knights = [];
G.floor = null;

// A fresh start (every visit to the Workshop): no gold or blessings. All your gear and materials stay,
// with an account or as a guest (account.js).
function freshStart() {
  openGuest(); // (nobody logged in: make sure the guest's knight is loaded)
  G.gold = 0; G.goldFrac = 0; G.bless = []; G.sacrificed = 0;
  G.me.refreshStats(); G.me.hp = G.me.maxHp; G.me.dead = false; G.me.ready = false;
}
G.onFreshStart = freshStart;
G.itemIcon = itemIcon; // (gear lying on the ground)
// The whole party is down: back to the Workshop for a fresh start.
G.onKnightDied = () => {
  if (isClient() || G.level?.hub || !G.knights.every(k => k.dead) || G.wiping || G.escaping) return; // (falling in the Workshop is harmless)
  G.wiping = true;
  broadcast(['wipe']); showWipe();
  setTimeout(() => {
    G.wiping = false;
    G.fadeDir = 1; broadcast(['fade']);
    G.onFade = () => { enterHub(); sendLevel(true); $('dead').classList.remove('show'); };
  }, 3500);
};
// ESCAPE RUN in the settings (the host's only): everybody back to the Workshop, just like taking the portal home.
G.storyOn = watching; NET.onStory = startScene;
G.canEscape = () => !G.held() && G.state === 'play' && !isClient() && !!G.level && !G.level.hub && G.fadeDir === 0 && !G.wiping;
G.escapeRun = () => {
  if (!G.canEscape()) return;
  G.escaping = true; G.readyPortal = null; for (const k of G.knights) k.ready = false;
  sfx.portal(); G.fadeDir = 1; broadcast(['fade']);
  G.onFade = () => { G.escaping = false; enterHub(); sendLevel(true); };
};
const showWipe = () => setTimeout(() => $('dead').classList.add('show'), 700);
G.onWin = html => setTimeout(() => { $('win-title').textContent = dungeon().cleared; $('win-sub').textContent = dungeon().fallen; $('win-stats').innerHTML = html; $('win').classList.add('show'); }, 2200);
NET.onWipe = showWipe;
NET.onWin = html => G.onWin(html);
let partyN = 1;
NET.onParty = () => { setDifficulty(); if (G.lobby) uiSfx(G.knights.length >= partyN ? 'open' : 'close'); partyN = G.knights.length; };
NET.onClosed = () => { if (G.lobby) { quitLobby(); say('The host closed the lobby.', true); return; } $('dead').querySelector('h2').textContent = 'HOST LEFT'; $('dead').querySelector('p').textContent = 'The game has ended.'; $('dead-hint').textContent = 'Click to go back to the menu'; $('dead').classList.add('show'); G.hostGone = true; };
// A joined player builds each level from the host's seed.
NET.onLevel = info => {
  if (G.lobby) leaveLobby();
  if (info.fresh) freshStart();
  if (info.hub) { G.ws = info.ws; enterHub({ client: true }); } else newFloor(info.depth, { client: true, seed: info.seed, run: info.run });
  const pos = info.pos[NET.myKid];
  if (pos) { G.me.x = pos[0]; G.me.y = pos[1]; }
  G.me.ivx = G.me.ivy = 0; G.me.ready = false;
  G.cam.x = G.me.x - W / 2; G.cam.y = G.me.y - H / 2;
  if (G.waitLevel || G.fade > 0) { G.waitLevel = false; G.fade = 1; G.fadeDir = -1; }
  $('dead').classList.remove('show');
};

// ---------------- sizing
function resize() {
  const dpr = devicePixelRatio || 1; // (real screen dots per CSS pixel)
  const sw = innerWidth * dpr + 0.01, sh = innerHeight * dpr + 0.01, r = Math.min(sw / 480, sh / 270);
  const fits = Math.max(1, Math.floor(r)), up = Math.ceil(r - 0.01), base = r / up >= 0.8 ? Math.max(1, up) : fits; // between two sizes it zooms in, unless that would cut off too much of the room
  const lo = Math.ceil(base / 2), hi = base * 2, n = clamp(Math.round(base * SET.zoom), lo, hi), s = n / dpr; // the zoom setting: from half to double, always whole dots per pixel
  const fit = (room, max) => Math.min(Math.floor(max * base / n / 2) * 2, Math.floor(room / n / 2) * 2), w0 = W, h0 = H; // (never so much more that a big window is an advantage)
  setView(fit(sw, 600), fit(sh, 338));
  wrap.style.width = W * s + 'px';
  wrap.style.height = H * s + 'px';
  wrap.style.position = 'absolute'; // on a whole screen dot, or the browser smears it
  wrap.style.left = Math.max(0, Math.round((innerWidth * dpr - W * n) / 2)) / dpr + 'px';
  wrap.style.top = Math.max(0, Math.round((innerHeight * dpr - H * n) / 2)) / dpr + 'px';
  wrap.style.setProperty('--s', base / dpr); wrap.style.setProperty('--menu', fits / dpr); // (menus are laid out for 480 x 270: they never zoom past what fits)
  SS = VIEW.D = n >= 6 && n % 2 === 0 && base % 2 === 0 ? n / 2 : Math.max(2, n); // (huge screens: half as many dots, each shown exactly twice as big)
  hudK = base / n; // (bars, minimap and text on the edges stay the same size at every zoom)
  if (canvas.width !== W * SS || canvas.height !== H * SS) { canvas.width = W * SS; canvas.height = H * SS; ctx.imageSmoothingEnabled = false; }
  if (light.width !== W / 2 || light.height !== H / 2) { light.width = W / 2; light.height = H / 2; }
  if (W !== w0 || H !== h0) { G.cam.x += (w0 - W) / 2; G.cam.y += (h0 - H) / 2; G.camCut = true; }
  zoomSteps({ n, base, lo, hi });
}
addEventListener('resize', resize);
resize(); initSettings(resize);

// ---------------- input
const BLOCKED = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'];
addEventListener('keydown', e => {
  if (e.target.type === 'range' ? e.code.startsWith('Arrow') : e.target.tagName === 'INPUT') return; // moving a slider, typing a name or lobby code
  if (BLOCKED.includes(e.code)) e.preventDefault();
  initAudio();
  if (!e.repeat) input.pressed.add(e.code);
  input.keys.add(e.code);
  onKey(e.code, e.repeat);
});
addEventListener('keyup', e => input.keys.delete(e.code));
addEventListener('blur', () => { input.keys.clear(); input.lmb = input.rmb = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  G.mouseS.x = ((e.clientX - r.left) / r.width) * W;
  G.mouseS.y = ((e.clientY - r.top) / r.height) * H;
  G.mouse.x = G.mouseS.x + G.cam.x; G.mouse.y = G.mouseS.y + G.cam.y;
});
addEventListener('mousedown', e => {
  initAudio();
  if (e.button === 0) { input.lmb = true; input.lmbPressed = true; }
  if (e.button === 2) { input.rmb = true; input.rmbPressed = true; }
});
addEventListener('contextmenu', e => e.preventDefault());
// every button in every menu clicks (capture: menus stop their clicks from reaching the game)
addEventListener('mousedown', e => { initAudio(); if (e.target.closest?.('button, .tdot, [data-bagtab], .slot, .bagcell')) uiSfx('click'); }, true);
addEventListener('mouseup', e => {
  if (e.button === 0) input.lmb = false;
  if (e.button === 2) input.rmb = false;
});

// ---------------- the title screen's buttons (the scene behind them is title.js). One list of buttons shows at a time.
const menu = $('menu'), views = [...menu.querySelectorAll('.mv')];
let view = 'main', leaving = false, warned = false;
const press = (el, fn) => { // a click, or Enter while it's picked with the keyboard
  el.addEventListener('mousedown', e => { e.stopPropagation(); if (e.button === 0) fn(); });
  el.addEventListener('keydown', e => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); e.stopPropagation(); if (e.repeat) return; initAudio(); uiSfx('click'); fn(); } });
};
const say = (s, bad) => { $('m-status').textContent = $('l-status').textContent = s; $('m-status').classList.toggle('bad', !!bad); };
function go(v) {
  cancelJoin(); view = v === 'login' && loggedIn() ? 'me' : v; warned = false; say('');
  for (const el of views) el.classList.toggle('on', el.dataset.v === view);
  document.activeElement?.blur?.(); const box = menu.querySelector('.mv.on input'); if (box) setTimeout(() => box.focus()); // (ready to type)
}
go('main');
for (const b of menu.querySelectorAll('[data-go]')) press(b, () => go(b.dataset.go));
press($('m-set'), () => toggleSettings(true));
const wake = () => { if (!menu.classList.contains('start')) return false; menu.classList.remove('start'); return true; }; // CLICK TO BEGIN
menu.addEventListener('mousedown', wake);
function menuKey(code) { // arrows or W and S pick a button, Escape goes back
  if (wake()) return;
  if (code === 'Escape') { if (view === 'main') toggleSettings(true); else go('main'); return; }
  const d = { ArrowDown: 1, KeyS: 1, ArrowUp: -1, KeyW: -1 }[code]; if (!d) return;
  const all = [...menu.querySelectorAll('.mv.on input, .mv.on button')], i = all.indexOf(document.activeElement);
  all[i < 0 ? (d > 0 ? 0 : all.length - 1) : (i + d + all.length) % all.length].focus(); uiSfx('click');
}
menu.addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' && ['Escape', 'ArrowUp', 'ArrowDown'].includes(e.code)) { e.preventDefault(); menuKey(e.code); } });

const randomCrystal = () => CRYSTAL_ORDER[Math.floor(Math.random() * CRYSTAL_ORDER.length)];
G.crystal = randomCrystal(); // (a new knight has a random color)
const myName = () => (savedName() || accountName() || 'KNIGHT').trim().toUpperCase().slice(0, 10); // (change it at the Workshop's mirror shrine)
NET.onStatus = s => say(s);
// The screen is black when the game takes over from the menu, then clears.
function begin() {
  menu.classList.add('go', 'cut'); G.state = 'play';
  setTimeout(() => menu.classList.remove('show'), 60);
}
// Nobody gets in before every picture is there (pictures.js).
async function pictures() { if (!picturesLeft()) return; say('LOADING...'); await picturesReady(); say(''); }
const loggedBackIn = () => Promise.race([resuming, new Promise(r => setTimeout(r, 6000))]); // (still logging you back in? wait for your gear)
// Guests pick a name before their first game (kept with their save, account.js), then HOST or JOIN goes on by itself.
let afterName = null;
async function named(then) {
  if (!loggedIn()) await Promise.race([resumed, new Promise(r => setTimeout(r, 6000))]); // (maybe it's still logging you back in)
  if (view !== 'main' || G.lobby || leaving) return;
  if (loggedIn() || savedName()) { then(); return; }
  $('m-name').value = localStorage.getItem('moonstone-name') || ''; afterName = then; go('name');
}
function doName() {
  const n = $('m-name').value.trim().toUpperCase().slice(0, 10); if (!n) { say('Pick a name.', true); return; }
  if (view !== 'name') return;
  nameGuest(n); go('main'); afterName();
}
press($('m-named'), doName);
$('m-name').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.repeat) doName(); });
press($('m-tojoin'), () => named(() => go('join')));
press($('m-host'), () => named(doHost));
async function doHost() {
  if (leaving) return; leaving = true;
  await pictures();
  await loggedBackIn();
  G.crystal = savedCrystal() || G.crystal; // your saved color, or the random one you saw (change it at the Workshop's mirror shrine)
  rememberCrystal(G.crystal);
  hostGame(myName(), G.crystal);
  freshStart(); setDifficulty(); toggleSettings(false); openLobby();
}
const doJoin = async () => {
  const code = $('m-code').value.trim().toUpperCase();
  if (code.length !== 4) { say('The code has 4 letters.', true); return; }
  if (leaving) return; leaving = true;
  initAudio(); await pictures(); await loggedBackIn(); leaving = false; if (view !== 'join') return;
  joinGame(code, myName(), savedCrystal(), lobby => { if (lobby) { toggleSettings(false); openLobby(); } else { resetStory(); begin(); } freshStart(); }); // (the host hands out a color nobody has; already started? straight into the game)
};
press($('m-join'), doJoin);
$('m-code').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.repeat) doJoin(); });

// ---------------- the lobby (lobby.js): the host starts when they like, alone or together. Later joiners go straight into the game.
NET.onGo = () => { toggleInventory(false); $('lobby').classList.add('go'); }; // (fades to black; the level clears it)
function leaveLobby() {
  toggleInventory(false); resetStory(); G.lobby = false; G.state = 'play';
  NET.out.length = NET.sfxOut.length = 0; // (menu noises from the lobby aren't part of the game)
  $('lobby').classList.add('go'); setTimeout(() => $('lobby').classList.remove('show'), 60);
}
function startGame() {
  if (G.lobby !== true || isClient()) return;
  G.lobby = 'going'; broadcast(['go']); NET.onGo(); document.activeElement?.blur?.();
  setTimeout(() => {
    const tell = !G.story.open || G.knights.some(k => k !== G.me && !k.sawStory); // (somebody here hasn't seen the opening: everyone watches it)
    leaveLobby(); startRoom(); sendLevel(false); if (tell) { broadcast(['story']); startScene(); }
  }, 480);
}
function quitLobby() { // Escape: back to the main menu (the host takes the lobby down with them)
  toggleInventory(false); saveNow(); hangUp(); G.lobby = false; leaving = false; partyN = 1;
  G.crystal = savedCrystal() || G.crystal; // (the host may have given you another color)
  $('lobby').classList.remove('show', 'go'); menu.classList.add('show'); go('main'); uiSfx('close');
}
const quitKey = () => { if (G.lobby === true) quitLobby(); };
const lobbyBag = () => { if (G.lobby === true) toggleInventory(); };
initLobby({ start: startGame, inventory: lobbyBag, quit: quitKey });
setInterval(lobbySync, 250);
function lobbyKey(code) {
  if (code === 'KeyI' || code === 'Tab') lobbyBag();
  else if (code === 'Escape' && G.invOpen) toggleInventory(false);
  else if (code === 'Escape') quitKey();
  else if (code === 'Enter' && !G.invOpen) { uiSfx('click'); startGame(); }
}

// ---------------- accounts (account.js): log in to keep your gear and materials between runs
function showAccount() {
  const on = loggedIn(); G.crystal = savedCrystal() || G.crystal;
  $('m-who').textContent = on ? accountName().toUpperCase() : 'LOG IN';
}
async function doAccount(make) {
  const u = $('m-user').value, pw = $('m-pass').value;
  if (!make && !warned && u.trim() && pw && guestHasStuff()) { warned = true; say('This deletes your guest knight. LOG IN again, or NEW ACCOUNT to keep it.', true); return; }
  say('...');
  for (const b of ['m-in', 'm-new']) $(b).disabled = true;
  const err = await (make ? createAccount(u, pw) : logIn(u, pw)).catch(e => 'Something went wrong: ' + (e.message || e));
  for (const b of ['m-in', 'm-new']) $(b).disabled = false;
  if (err) { say(err, true); return; }
  $('m-pass').value = '';
  showAccount(); go('main');
  if (!savedOnline()) say(ACC.note, true);
}
press($('m-in'), () => doAccount(false));
press($('m-new'), () => doAccount(true));
$('m-pass').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.repeat) doAccount(false); });
press($('m-out'), async () => { await logOut(); G.crystal = randomCrystal(); showAccount(); go('main'); });
picturesReady().then(readyMusic);
const resumed = resume().catch(() => false), resuming = resumed.then(ok => { showAccount(); if (ok && loggedIn()) { if (!savedOnline()) say(ACC.note, true); } return picturesReady(); }).then(() => { TITLE.ready = true; performance.mark('ready'); });
// Keep a copy of the game in this browser, so next time it opens right away (sw.js). Not on your own computer: there, files change all the time.
if ('serviceWorker' in navigator && (!/^(localhost|127\.)/.test(location.hostname) || location.search.includes('keep'))) picturesReady().then(async () => {
  await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); (await navigator.serviceWorker.ready).active.postMessage('fill');
}).catch(() => {}); // (private windows can say no: the game just loads the ordinary way)

const RANCH = { ranchkeeper: () => openRanch('pets'), petbook: () => openRanch('book'), baitbowl: t => openRanch(G.pets.wait[t.n] ? 'meet' : 'bait', t.n) };
function onKey(code, repeat) {
  if (repeat) return;
  if (code === 'KeyM') document.getElementById('mute').textContent = toggleMute() ? 'SOUND OFF' : '';
  if (code === 'KeyN') { const on = toggleMusic(); const m = document.getElementById('mute'); m.textContent = on ? 'MUSIC ON' : 'MUSIC OFF'; clearTimeout(m._t); m._t = setTimeout(() => { if (m.textContent.startsWith('MUSIC')) m.textContent = ''; }, 1500); }
  if (G.setOpen) { if (code === 'Escape' || code === 'KeyP') toggleSettings(false); return; }
  if (G.lobby) { lobbyKey(code); return; }
  if (G.state === 'title') { menuKey(code); return; }
  if (G.scene && code !== 'Escape') return; // (story.js reads Space and clicks itself)
  if (G.dungeonOpen) { dungeonMenuKey(code); return; }
  if (G.forgeOpen) { if (code === 'Escape' || code === 'KeyF') closeForge(); return; }
  if (G.custOpen) { if (code === 'Escape' || code === 'KeyF') closeCustom(); return; }
  if (G.treeOpen) { if (code === 'Escape' || code === 'KeyF') closeTree(); return; }
  if (G.ranchOpen) { ranchKey(code, document.activeElement?.id === 'r-name'); return; }
  if (code === 'KeyF' && G.state === 'play' && !G.paused && !G.invOpen && RANCH[G.interact?.t.kind]) { const t = G.interact.t; input.lmb = input.rmb = false; RANCH[t.kind](t); return; } // (your own pets: done here, not by the host)
  if (code === 'KeyF' && G.state === 'play' && !G.paused && !G.invOpen && G.interact?.t.kind === 'moonstone') { openTree(); input.lmb = input.rmb = false; return; }
  if (['KeyX', 'KeyI', 'Tab'].includes(code) && !G.lessonOk(code)) return; // (a new player: one thing at a time)
  if (code === 'KeyF' && G.held() && G.interact?.t.to === 'dungeon') return;
  if (code === 'KeyX' && G.state === 'play' && !G.paused && !G.invOpen) { requestSurge(); return; } // Moon Surge
  if (code === 'KeyF' && G.state === 'play' && !G.paused && !G.invOpen && G.interact?.t.kind === 'shrine') { openCustom(); return; }
  if (code === 'KeyF' && G.state === 'play' && !G.paused && !G.invOpen && G.interact?.t.to === 'dungeon' && !G.player.ready && !isClient()) { // the Workshop portal: the host picks a dungeon
    const t = G.interact.t; input.lmb = input.rmb = false;
    openDungeonMenu(G.lastDungeon, key => { t.dest = G.lastDungeon = key; G.useKey = true; });
    return;
  }
  if (code === 'KeyF' && G.state === 'play' && !G.paused && !G.invOpen && G.interact?.t.kind === 'moonpool') { usePool(G.interact.t); return; } // (your own skill tree: done here, not by the host)
  if (code === 'KeyF' && G.state === 'play' && !G.paused && !G.invOpen && G.interact) { G.useKey = true; return; } // chests, spring, portals
  if (code === 'KeyF' && G.state === 'play' && !G.paused && !G.invOpen && nearForge()) { openForge(); input.lmb = input.rmb = false; return; }
  if (code === 'KeyF' && G.state === 'play' && !G.paused && !G.invOpen && G.lessonOk('pet')) { const q = patable(); if (q) { pat(q); return; } }
  if ((code === 'KeyI' || code === 'Tab') && G.state === 'play' && !G.paused) {
    toggleInventory();
    input.lmb = input.rmb = false;
    return;
  }
  if (code === 'Escape' && G.invOpen) { toggleInventory(false); return; }
  if (code === 'Escape' || code === 'KeyP') toggleSettings(true);
}

function setCrystal(k) {
  if (G.crystal === k) return;
  G.crystal = k; rememberCrystal(k);
  const c = CRYSTALS[k], p = G.player;
  sfx.crystal();
  spark(p.x, p.y, 10, c.mid, 16, 110);
  ring(p.x, p.y, c.light, 2, 20, 0.3);
}

document.getElementById('win').addEventListener('mousedown', e => { e.stopPropagation(); document.getElementById('win').classList.remove('show'); });

$('dead').addEventListener('mousedown', () => { if (G.hostGone) location.reload(); });

// ---------------- the mirror shrine (Workshop): change your color and name. Colors other knights have are taken.
function drawCustom() {
  const taken = new Map(G.knights.filter(k => k !== G.me).map(k => [kColor(k), k.name]));
  $('c-colors').innerHTML = CRYSTAL_ORDER.map(k => `<span data-c="${k}" class="${k === G.crystal ? 'on' : ''} ${taken.has(k) ? 'taken' : ''}" style="background:${CRYSTALS[k].mid};box-shadow:0 0 6px ${CRYSTALS[k].glow}" title="${CRYSTALS[k].name}${taken.has(k) ? ' (' + taken.get(k) + ')' : ''}"></span>`).join('');
  $('c-cname').textContent = CRYSTALS[G.crystal].name;
}
function openCustom() {
  G.custOpen = true; input.lmb = input.rmb = false;
  $('c-name').value = G.me.name || '';
  drawCustom(); $('custom').classList.add('show'); uiSfx('open');
}
function closeCustom() {
  if (!G.custOpen) return;
  G.custOpen = false; $('custom').classList.remove('show');
  const n = $('c-name').value.trim().toUpperCase().slice(0, 10);
  if (n && n !== G.me.name) { G.me.name = n; }
  saveNow();
  $('c-name').blur();
}
$('custom').addEventListener('mousedown', e => {
  e.stopPropagation();
  const c = e.target.dataset.c;
  if (c && !e.target.classList.contains('taken')) { setCrystal(c); drawCustom(); }
  if (e.target.id === 'c-done' || e.target.id === 'c-close') closeCustom();
});
$('c-name').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') closeCustom(); });

// ---------------- simulation
// The host (or a solo game) runs the whole world; a joined player runs only its own knight (see net.js).
function step(dt) {
  const p = G.me;
  p.bufferInput();
  if (!G.level) return; // (a joined player waits for the host's level)
  updateStory(dt);
  G.shake *= Math.exp(-dt * 12);
  G.kickX *= Math.exp(-dt * 18); G.kickY *= Math.exp(-dt * 18);
  G.vignette = Math.max(0, G.vignette - dt * 2.5);
  if (G.flash) { G.flash.a -= dt * G.flash.max * 7; if (G.flash.a <= 0) G.flash = null; }
  // A hit freezes the action for an instant. Playing together it only freezes YOUR knight: freezing the host's whole world
  // on every hit made everyone else's game stutter.
  const frozen = G.hitstop > 0;
  if (frozen) { if (online()) G.hitstop = Math.min(G.hitstop, 0.08); G.hitstop -= dt; if (!online()) return; }
  G.t += dt;

  // Room transition fade (a joined player waits at black until the host's next level arrives)
  if (G.fadeDir !== 0) {
    G.fade += G.fadeDir * dt * 3;
    if (G.fade >= 1) { G.fade = 1; if (!G.waitLevel) { G.fadeDir = -1; const f = G.onFade; G.onFade = null; if (f) f(); } }
    if (G.fade <= 0) { G.fade = 0; G.fadeDir = 0; }
  }

  updateCamera(dt);
  const busy = G.scene || G.invOpen || G.forgeOpen || G.custOpen || G.treeOpen || G.dungeonOpen || G.setOpen || G.ranchOpen;
  if (frozen) { /* mid-hit */ }
  else if (!p.dead && !p.ready && !busy) p.update(dt);
  else if (!p.dead) { p.passive(dt); p.ivx *= Math.exp(-9 * dt); p.ivy *= Math.exp(-9 * dt); }
  updatePets(dt); updateRanch(dt);

  if (isClient()) {
    separate([p]); updateRing();
    tagNew(NET.myKid, true); G.fxMute = true; try { updateSpells(dt); } finally { G.fxMute = false; } tagNew(NET.myKid, false); // our rune visuals stay on our screen (the host's are the real ones)
    const others = G.projectiles.filter(b => !b.mine);
    G.projectiles = G.projectiles.filter(b => b.mine); updateProjectiles(dt); G.projectiles.push(...others);
    updateFx(dt);
    updateSlashes(dt); updateFxs(dt);
    const z = zoneAt(p.x, p.y); if (z) G.zone = z;
    updateArena(); holdDoors(); splashes(dt);
    G.interact = computeInteract(p);
    if (G.useKey) { G.useKey = false; if (G.interact) clientUse(G.interact.t); }
    clientNetTick(dt);
    return;
  }
  for (const k of G.knights) if (k !== p) { // (the host hands out safety time too, and a guest never hears about some of it: count it down here, or they stay untouchable)
    k.iframes = Math.max(0, (k.iframes || 0) - dt);
    k.dashAge = k.state === 'dash' ? (k.dashAge || 0) + dt : 0; if (k.dashAge > 0.6) k.state = 'idle'; // (their game froze mid-dash)
    ctxRun(k, () => k.passive(dt));
  }
  takeTurns();
  for (const e of G.enemies) { // each monster goes after the closest knight
    const k = nearestKnight(e.x, e.y);
    if (e.kind === 'shadow') { const pl = G.player; if (k) G.player = k; try { e.update(dt); } finally { G.player = pl; } } // (a shadow runs as its own knight: corruption.js)
    else if (k) ctxRun(k, () => monsterTurn(e, k, dt)); else e.update(dt);
  }
  containEnemies(); // (monsters can't leave a room while its doors are shut: room.js)
  separate(G.knights.length ? G.knights : [p]);
  updateSpells(dt);
  updateProjectiles(dt);
  updateDrops(dt);
  updateFx(dt);
  updateSlashes(dt); updateFxs(dt);
  updateRoom(dt); updateRing(); hostPets(dt);
  hostNetTick(dt);
}

// Bodies push each other apart. Only our own knight gets pushed on this screen (the others are moved by their own browsers).
// Monsters take turns: only the 3 closest to each knight go in close; the rest hold back a little and circle (enemies.js walk).
function takeTurns() {
  const lists = new Map();
  for (const e of G.enemies) {
    e.waiting = false;
    if (e.dead || e.prop || e.boss || e.kind === 'shadow') continue;
    const k = nearestKnight(e.x, e.y); if (!k) continue;
    if (!lists.has(k)) lists.set(k, []);
    lists.get(k).push([Math.hypot(k.x - e.x, k.y - e.y), e]);
  }
  for (const l of lists.values()) { l.sort((a, b) => a[0] - b[0]); l.forEach(([, e], i) => { e.waiting = i >= 3; }); }
}
function separate(knights) {
  const es = G.enemies, client = isClient();
  for (let i = 0; i < es.length; i++) {
    const a = es[i]; if (a.kind === 'spar') continue; // (a knight's stand-in: not a body)
    if (!client) for (let j = i + 1; j < es.length; j++) {
      const b = es[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, min = a.r + b.r;
      if (d < min) {
        if (a.prop && b.prop) continue;
        const push = min - d, sa = a.prop ? 0 : b.prop ? 1 : 0.5, sb = 1 - sa;
        nudge(a, -dx / d * push * sa, -dy / d * push * sa); nudge(b, dx / d * push * sb, dy / d * push * sb);
      } else if (d < min + 16 && !a.prop && !b.prop && !a.boss && !b.boss && a.kind !== 'shadow' && b.kind !== 'shadow') {
        const push = (min + 16 - d) * 0.05; // (not touching, but too close: drift apart a little each frame, even while attacking)
        nudge(a, -dx / d * push, -dy / d * push); nudge(b, dx / d * push, dy / d * push);
      }
    }
    for (const p of knights) {
      if (p.dead || !((p.state !== 'dash' || a.prop) && a.kind !== 'spitter' && !(a.fly && a.z > 6) && a.kind !== 'crack')) continue;
      const dx = (a.prop ? a.x : nearX(a, p.x)) - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy) || 0.01, min = a.r + p.r - 2; // (big monsters have a wide stance)
      if (d < min) {
        const push = min - d, share = client ? 0 : a.prop || a.boss ? 0 : a.kind === 'brute' ? 0.15 : 0.7;
        nudge(a, dx / d * push * share, dy / d * push * share);
        if (p === G.me) nudge(p, -dx / d * push * (1 - share), -dy / d * push * (1 - share));
      }
    }
  }
}


// Push a body a little, but never into a wall.
function nudge(e, mx, my) { if (free(e.x + mx, e.y + my, (e.r || 6) * 0.8, e.fly)) { e.x += mx; e.y += my; } }

// ---------------- camera: follows you, leaning a little toward the mouse
function updateCamera(dt) {
  const p = G.me;
  let tx = p.x - W / 2 + (G.mouseS.x - W / 2) * 0.18, ty = p.y - 12 - H / 2 + (G.mouseS.y - H / 2) * 0.18;
  // Inside a room the camera locks onto it: a room that fits on screen is framed in the middle,
  // a bigger one scrolls only as far as its walls. In hallways it follows you freely.
  const z = zoneAt(p.x, p.y);
  if (z && !z.hall) {
    const lock = (t, a, b, view) => b - a <= view ? (a + b) / 2 - view / 2 : clamp(t, a, b - view);
    tx = lock(tx, z.px0 - 12, z.px1 + 12, W);
    ty = lock(ty, z.py0 - 40, z.py1 + 14, H); // top edge includes the tall north wall
  }
  const look = sceneCam(); if (look) { tx = look.x - W / 2; ty = look.y - H / 2 + 26; } // (a scene has the camera: story.js)
  const k = G.camCut ? 1 : 1 - Math.exp(-dt * (z && !z.hall ? 6 : 9)); G.camCut = false; // a slightly softer glide when it snaps onto a room
  G.cam.x += (tx - G.cam.x) * k; G.cam.y += (ty - G.cam.y) * k;
  G.mouse.x = G.mouseS.x + G.cam.x; G.mouse.y = G.mouseS.y + G.cam.y;
}
const vis = (x, y, pad = 40) => x > G.cam.x - pad && x < G.cam.x + W + pad && y > G.cam.y - pad && y < G.cam.y + H + pad + 40;

// ---------------- rendering
function shadow(x, y, rx, a = 0.35) {
  ctx.fillStyle = `rgba(0,0,0,${a})`;
  ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(y), rx, rx * 0.45, 0, 0, TAU); ctx.fill();
}

// A painted monster's shadow fits its body, with a darker spot under every foot that's down. Big ones kick up dust as they step.
function monsterShadow(e) {
  const img = e.alpha === 0 || e.hidden ? null : S[e.sprite?.()], air = e.fly || e.kind === 'spitter' || hovers(e.kind);
  if (!img?.px || e.prop) { if (e.alpha !== 0) shadow(e.x, e.y, e.r + 1, air ? 0.2 : 0.35); return; }
  const f = footing(img), k = e.elite ? 1.5 : 1, s = e.face < 0 ? -1 : 1, up = clamp(1 - (e.z || 0) / 90, 0.45, 1), a = e.alpha ?? 1, rx = f.half * 0.86 * k * up;
  ctx.fillStyle = `rgba(4,3,10,${(air ? 0.24 : 0.38) * a * up})`; ctx.beginPath(); ctx.ellipse(Math.round(e.x + f.mid * s * k), Math.round(e.y - 2), rx, clamp(rx * 0.3, 3, 11), 0, 0, TAU); ctx.fill();
  if (air || e.z > 2) return;
  ctx.fillStyle = `rgba(4,3,10,${0.5 * a})`; for (const [x, h, w] of f.spots) { ctx.beginPath(); ctx.ellipse(Math.round(e.x + x * s * k), Math.round(e.y - h * k), w * k, clamp(w * 0.4, 1.5, 4) * k, 0, 0, TAU); ctx.fill(); }
  if (e.boss && img.width > 60 && e._mv > 14) { const n = Math.floor((e._ph || 0) / 4); if (n !== e._stepN) { e._stepN = n; const q = f.spots[Math.abs(n) % Math.max(1, f.spots.length)]; if (q) dust(e.x + q[0] * s, e.y - q[1], 3, '#6a6478'); } }
}

const redEdge = document.createElement('canvas'); // (the red edge of the screen when you're hurt)
let titleDt = 0;
function render() {
  ctx.setTransform(SS, 0, 0, SS, 0, 0);
  ctx.fillStyle = '#0b0910';
  ctx.fillRect(0, 0, W, H);
  if (!G.level) { const v = [ctx, SS * hudK, W / hudK, H / hudK, titleDt]; drawTitle(...v, !!G.lobby); if (G.lobby) drawLobby(...v); return; }

  const cam = { x: Math.round(G.cam.x), y: Math.round(G.cam.y) };
  const still = !SET.shake, sx = still ? 0 : (G.shake > 0.4 ? Math.round(rand(-G.shake, G.shake)) : 0) + Math.round(G.kickX);
  const sy = still ? 0 : (G.shake > 0.4 ? Math.round(rand(-G.shake, G.shake)) : 0) + Math.round(G.kickY);
  ctx.translate(sx - cam.x, sy - cam.y);

  const fl = G.level.canvas, fx0 = clamp(cam.x - 20, 0, fl.width - 1), fy0 = clamp(cam.y - 20, 0, fl.height - 1);
  ctx.drawImage(fl, fx0, fy0, Math.min(W + 40, fl.width - fx0), Math.min(H + 40, fl.height - fy0), fx0, fy0, Math.min(W + 40, fl.width - fx0), Math.min(H + 40, fl.height - fy0));
  drawTraps(ctx, cam);
  drawWalls(ctx, cam);

  for (const g of G.glyphs) drawGlyph(ctx, g);
  drawBossGround(ctx); // a boss's room-filling attacks
  for (const e of G.enemies) if (vis(e.x, e.y, e.far ? 320 : 40)) e.drawGround(ctx);
  drawSpells(ctx, 'ground');
  drawFxs(ctx, true); drawRings(ctx); // shockwave rings lie on the floor, under everyone

  drawWakes(ctx); drawCursesGround(ctx);

  const p = G.player;
  // shadows
  for (const k of G.knights.length ? G.knights : [p]) if (!k.dead && vis(k.x, k.y)) shadow(k.x, k.y, 9, 0.35 * (1 - 0.8 * (k.wade || 0)));
  for (const e of G.enemies) if (vis(e.x, e.y) && e.kind !== 'crack' && e.kind !== 'spar') monsterShadow(e);
  for (const b of G.projectiles) shadow(b.x, b.y, 2, 0.25);
  for (const d of G.drops) shadow(d.x, d.y, 2, 0.25);

  for (const k of G.knights.length ? G.knights : [p]) if (k.pet && PETS[k.pet.k] && vis(k.pet.x, k.pet.y)) petShadow(ctx, k.pet); ranchGround(ctx, vis);
  p.drawAfterimages(ctx);

  // depth-sorted draw
  const list = [...(G.knights.length ? G.knights : [p]).map(k => ({ y: k.y, draw: c => ctxRun(k, () => k.draw(c)) })), ...G.enemies.filter(e => vis(e.x, e.y, e.far ? 320 : 40)), ...thingsToDraw(cam)];
  petThings(list, vis); ranchThings(list, vis);
  for (const d of G.drops) if (vis(d.x, d.y)) list.push({ y: d.y, draw: c => drawDrop(c, d) });
  for (const b of G.projectiles) if (vis(b.x, b.y)) list.push({ y: b.y, draw: c => drawProjectile(c, b) });
  for (const pt of G.particles) if (vis(pt.x, pt.y)) list.push({ y: pt.y, draw: c => drawParticle(c, pt) }); // sparks, embers, dust: in front of or behind things by where they are
  // Air spells: area effects (a spot and a radius) are split in two, so the half behind a knight or monster standing in
  // them is drawn behind it and the near half in front. Flying things (waves) are sorted by where they are.
  // Anything else (hit flashes, bolts from the sky) stays on top.
  // Whatever stands up from a floor spell (flames, spikes, whirlwinds) is sorted by where it stands. Wide airy things (w: half
  // their width) also go in front of any pillar or rock they touch, so a tornado is never hidden behind one.
  const topSpells = [], rocks = [...(G.level?.things || []).map(t => [t.x, t.y, 48]), ...(G.level?.hx || []).filter(h => typeof h.y === 'number').map(h => [h.x, h.y + 7, 40]), ...G.enemies.filter(e => e.prop).map(e => [e.x, e.y, 22])];
  const inFront = (x, y, w, deep = 99) => { let to = y; for (const [X, Y, tall] of rocks) if (Y > to && Y - y < Math.min(tall, deep) && Math.abs(X - x) < w + 14) to = Y + 0.01; return to; };
  for (const s of G.spells) if (s.stand) for (const q of s.stand()) list.push({ y: q.w ? inFront(q.x, q.y, q.w) : q.y, draw: c => { q.draw(c); c.globalAlpha = 1; } });
  for (const s of G.spells) {
    if (s.layer !== 'air' || !s.draw) continue;
    if (typeof s.x === 'number' && typeof s.y === 'number' && s.r) {
      const half = side => c => { c.save(); c.beginPath(); if (side < 0) c.rect(cam.x - 60, cam.y - 60, W + 120, s.y - cam.y + 60); else c.rect(cam.x - 60, s.y, W + 120, cam.y + H + 60 - s.y); c.clip(); s.draw(c); c.restore(); c.globalAlpha = 1; };
      list.push({ y: s.y - 0.01, draw: half(-1) }, { y: inFront(s.x, s.y + 0.01, s.r, s.r * 0.7), draw: half(1) });
    } else if (s.depth && typeof s.y === 'number') list.push({ y: s.y, draw: c => { s.draw(c); c.globalAlpha = 1; } });
    else topSpells.push(s);
  }
  list.sort((a, b) => a.y - b.y);
  drawFades(ctx);
  for (const o of list) o.draw(ctx);
  for (const s of topSpells) s.draw(ctx);
  drawFxs(ctx, false);
  drawBossOver(ctx); drawCursesOver(ctx);
  ctx.globalAlpha = 1;

  drawLighting(sx, sy, cam);
  drawForestAir(ctx, cam, W, H); drawNight(ctx, cam, W, H);
  drawImpacts(ctx, CRYSTALS[G.crystal]);
  drawNameTags(); drawRing(ctx); ranchNames(ctx);
  drawTexts(ctx);
  drawStoryWorld(ctx);
  if (G.scene) { /* nothing to press */ }
  else if (G.interact) pixelText(ctx, 'F  ' + G.interact.label, G.interact.t.x, G.interact.t.y - (PROMPT_Y[G.interact.t.kind] ?? 26) * (1 + (G.interact.t.stage || 0) * 0.14), '#ffe066'); // (stage: the Workshop's growing Moonstone)
  else if (G.forge && nearForge() && !G.forgeOpen) pixelText(ctx, 'F  FORGE', G.forge.x + 2, G.forge.y - 42, '#ffe066');
  else { const q = patable(); if (q) pixelText(ctx, 'F  PET', q.x, q.y - PETS[q.k].cell * 0.62 - PETS[q.k].fly - (q === G.me.pet ? 0 : 7), '#ffe066'); }

  ctx.setTransform(SS, 0, 0, SS, 0, 0);
  if (G.vignette > 0) {
    if (redEdge.width !== W || redEdge.height !== H) { redEdge.width = W; redEdge.height = H; const x = redEdge.getContext('2d'), g = x.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.9); g.addColorStop(0, 'rgba(255,40,60,0)'); g.addColorStop(1, 'rgba(255,40,60,1)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
    ctx.globalAlpha = Math.min(1, 0.45 * G.vignette); ctx.imageSmoothingEnabled = true; ctx.drawImage(redEdge, 0, 0, W, H); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 1;
  }
  if (G.flash) { ctx.globalAlpha = G.flash.a; ctx.fillStyle = G.flash.color; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; } // rune cast flash
  drawStragglers(ctx);
  const w = W, h = H, D = VIEW.D; // the edges of the screen don't zoom
  ctx.setTransform(SS * hudK, 0, 0, SS * hudK, 0, 0); setView(Math.floor(w / hudK), Math.floor(h / hudK)); VIEW.D = D * hudK;
  try { if (!G.scene) { drawMinimap(ctx); drawBossBar(); drawParty(); drawCorruptionHUD(ctx); drawStoryHUD(ctx, Math.floor(w / hudK), Math.floor(h / hudK)); } } finally { setView(w, h); VIEW.D = D; ctx.setTransform(SS, 0, 0, SS, 0, 0); }
  if (G.fade > 0) { ctx.fillStyle = `rgba(5,4,10,${G.fade})`; ctx.fillRect(0, 0, W, H); }
  if (G.scene) { ctx.setTransform(SS * hudK, 0, 0, SS * hudK, 0, 0); drawScene(ctx, SS * hudK, W / hudK, H / hudK); ctx.setTransform(SS, 0, 0, SS, 0, 0); return; }
  drawCursor();
}

// a small green check mark: this knight is ready at the portal
function drawCheck(ctx, x, y) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = OUT; ctx.fillRect(x - 4, y - 1, 3, 3); ctx.fillRect(x - 2, y + 1, 3, 3); ctx.fillRect(x, y - 3, 3, 5); ctx.fillRect(x + 2, y - 5, 3, 4);
  ctx.fillStyle = '#7dff9a'; ctx.fillRect(x - 3, y, 1, 1); ctx.fillRect(x - 2, y + 1, 1, 1); ctx.fillRect(x - 1, y + 2, 1, 1); ctx.fillRect(x, y + 1, 1, 1); ctx.fillRect(x + 1, y, 1, 1); ctx.fillRect(x + 1, y - 1, 1, 1); ctx.fillRect(x + 2, y - 2, 1, 1); ctx.fillRect(x + 3, y - 3, 1, 1); ctx.fillRect(x + 3, y - 4, 1, 1);
}
// Names over the knights (multiplayer), and a check mark when they're waiting at a portal.
function drawNameTags() {
  if (G.knights.length < 2) return;
  for (const k of G.knights) {
    if (!vis(k.x, k.y)) continue;
    const c = CRYSTALS[kColor(k)];
    pixelText(ctx, k.name || 'KNIGHT', k.x, k.y - (k.dead ? 34 : 40), k === G.me ? '#e6dfc8' : c.light);
    if (k.ready) drawCheck(ctx, k.x, k.y - 49);
  }
}

// The party along the bottom of the screen: portrait, name, health and the two equipped runes for each knight.
const portraits = new Map();
function portrait(k) {
  const p = k === G.me ? { crystal: G.crystal, items: G.items, equip: G.equip } : k.p || {};
  const find = slot => (p.items || []).find(i => i.id === p.equip?.[slot])?.type || null;
  const key = [p.crystal, find('helmet'), find('chest'), KA.v].join('|');
  if (!portraits.has(key)) { const pic = paintedPortrait(p.crystal || 'frost', find('helmet'), find('chest')); if (pic) portraits.set(key, pic); }
  if (!portraits.has(key)) {
    const c = document.createElement('canvas'); c.width = 16; c.height = 16;
    const x = c.getContext('2d'), hs = heroSprites(p.crystal || 'frost', find('helmet'), find('chest')).front;
    x.fillStyle = '#13101b'; x.fillRect(0, 0, 16, 16);
    if (hs.torso) x.drawImage(hs.torso, 8 - Math.floor(hs.torso.width / 2), 11);
    if (hs.head) x.drawImage(hs.head, 8 - Math.floor(hs.head.width / 2), 13 - hs.head.height);
    portraits.set(key, c);
  }
  return { img: portraits.get(key), runes: ['rune1', 'rune2'].map(s => (p.items || []).find(i => i.id === p.equip?.[s]) || null) };
}
const runeIcons = new Map();
function drawParty() {
  const ks = G.knights.length ? G.knights : [G.player];
  const pw = 62, x0 = Math.round(W / 2 + 24 - (ks.length * pw) / 2), y0 = H - 23; // (between the weapon slots and the minimap)
  ks.forEach((k, i) => {
    const x = x0 + i * pw, c = CRYSTALS[kColor(k)], { img, runes } = portrait(k);
    stone(ctx, x - 2, y0 - 2, 20, 20);
    ctx.drawImage(img, x, y0, 16, 16);
    ctx.fillStyle = OUT; ctx.fillRect(x + 5, y0 - 3, 6, 3); ctx.fillStyle = c.mid; ctx.fillRect(x + 6, y0 - 2, 4, 1); ctx.fillStyle = c.light; ctx.fillRect(x + 6, y0 - 2, 2, 1); // your crystal, set in the frame
    if (k.dead) { ctx.globalAlpha = 0.65; ctx.fillStyle = '#13101b'; ctx.fillRect(x, y0, 16, 16); ctx.globalAlpha = 1; pixelText(ctx, 'X', x + 8, y0 + 5, '#ff5c6c'); }
    pixelText(ctx, (k.name || 'YOU').slice(0, 10), x + 19 + 20, y0 - 5, k === G.me ? '#ffffff' : c.light);
    const bw = 40, f = Math.max(0, k.hp / (k.maxHp || 1));
    bar(ctx, x + 18, y0 + 3, bw + 3, 7, f, f > 0.35 ? RAMP.hp : RAMP.low);
    if (k.guard >= 1) { ctx.fillStyle = '#cfc6e0'; ctx.fillRect(x + 20, y0 + 7, Math.ceil((bw - 1) * Math.min(1, k.guard / 30)), 1); }
    drawPartyCorruption(ctx, k, x + 19, y0 + 0, bw + 1); // corruption: a small violet bar just above the health bar
    runes.forEach((it, j) => {
      const rx = x + 20 + j * 12, ry = y0 + 11;
      ctx.fillStyle = OUT; ctx.fillRect(rx - 1, ry - 1, 10, 10);
      ctx.fillStyle = '#1b1626'; ctx.fillRect(rx, ry, 8, 8);
      if (!it) return;
      const key = it.type + (it.tier || 1);
      if (!runeIcons.has(key)) runeIcons.set(key, runeIcon(it.type.slice(5), it.tier || 1));
      ctx.imageSmoothingEnabled = false; ctx.drawImage(runeIcons.get(key), rx, ry, 8, 8);
      const slot = 'rune' + (j + 1), cd = k.runeCd?.[slot] || 0, mx = k.runeMax?.[slot] || 1;
      if (cd > 0) { ctx.globalAlpha = 0.7; ctx.fillStyle = '#0b0910'; ctx.fillRect(rx, ry, 8, Math.ceil(8 * Math.min(1, cd / mx))); ctx.globalAlpha = 1; }
    });
    if (k.ready) drawCheck(ctx, x + 50, y0 + 10);
  });
}

// Big health bar for the miniboss.
function drawBossBar() {
  const b = G.enemies.find(e => e.boss && !e.dead) || G.enemies.find(e => e.kind === 'shadow' && !e.dead); // (a knight's shadow gets one too)
  if (!b) return;
  const w = 220, x0 = Math.round(W / 2 - w / 2), y0 = 30; // (top of the screen: the party's health bars are at the bottom)
  const angry = b.kind === 'golem' ? b.phase === 3 : b.phase === 2, sh = b.kind === 'shadow';
  pixelText(ctx, b.title || ENEMY_DEFS[b.kind].title, W / 2, y0 - 11, sh ? (angry ? '#ff8ae0' : '#e0b8ff') : b.shield || b.inv ? '#9fe8ff' : angry ? '#ff4d5e' : '#e6dfc8');
  bar(ctx, x0 - 3, y0 - 3, w + 6, 10, b.hp / b.maxHp, sh ? (angry ? RAMP.loose : RAMP.corr) : b.shield || b.inv ? RAMP.shield : angry ? RAMP.hp : RAMP.boss);
  for (const s of [-1, 1]) { // a pointed stone at each end
    const X = s < 0 ? x0 - 3 : x0 + w + 2; for (let i = 0; i < 6; i++) { ctx.fillStyle = OUT; ctx.fillRect(X + s * i, y0 - 4 + i, 1, 12 - i * 2); if (i && i < 5) { ctx.fillStyle = s < 0 ? '#8a83a0' : '#5e5872'; ctx.fillRect(X + s * i, y0 - 3 + i, 1, 10 - i * 2); } }
    ctx.fillStyle = sh ? '#b05fff' : '#7fe8ff'; ctx.fillRect(X + s, y0 + 1, 2 * s, 2);
  }
  for (const f of [...(PHASES[b.kind] || []).map(p => p.at), ...(ENEMY_DEFS[b.kind].final ? [1 / 3, 2 / 3] : [])]) { ctx.fillStyle = OUT; ctx.fillRect(x0 + Math.round(w * f), y0 - 1, 1, 6); }
}

const glows = new Map(); // color -> a soft round glow, painted once
function glow(col) {
  let c = glows.get(col); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, hexA(col, 1)); g.addColorStop(1, hexA(col, 0)); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  glows.set(col, c); return c;
}
const warm = document.createElement('canvas'), wctx = warm.getContext('2d'); // (the coloured glows are gathered here at half size, then laid over the picture in one go)
function drawLighting(sx, sy, cam) {
  const p = G.player, c = CRYSTALS[G.crystal];
  const lights = [];
  const flick = Math.sin(G.t * 13) * 3 + Math.sin(G.t * 7.3) * 2;
  lights.push(...levelLights(cam, flick));
  const z = G.zone;
  if (z && !z.hall) lights.push([(z.px0 + z.px1) / 2, (z.py0 + z.py1) / 2, Math.max(z.pw, z.ph) * (ultOn() ? 1.2 : 0.85), ultOn() ? 0.95 : 0.45]); // the room you're in is dimly lit
  for (const k of G.knights) if (k !== p && !k.dead) { lights.push([k.x, k.y - 14, 120, 0.4]); lights.push([k.x, k.y - 14, 70, 0.8, CRYSTALS[kColor(k)].glow, 0.2]); }
  for (const k of G.knights.length ? G.knights : [p]) if (!k.dead && k.surgeT > 0) lights.push([k.x, k.y - 12, 70, 0.8, '#b05fff', 0.35]); // Moon Surge
  for (const e of G.enemies) if (e.kind === 'shadow' && !e.dead && !e.hidden) lights.push([e.x, e.y - 12, 50, 0.4, '#b05fff', 0.25]);
  if (!p.dead) lights.push([p.x, p.cy, 150, 0.45]);
  if (!p.dead) lights.push([p.x, p.cy, 80, 0.9, c.glow, 0.2]);
  if (!p.dead) for (const [el, n] of Object.entries(p.weaponElementLevels())) lights.push([p.x, p.cy, 18 + Math.min(n, 9) * 2.5, 0.8, ELEMENTS[el].mid, 0.07 + Math.min(n, 9) * 0.012]); // glow from weapon element upgrades
  for (const e of G.enemies) {
    if (!vis(e.x, e.y)) continue;
    if (e.kind === 'ghost') lights.push([e.x, e.y - e.z - 6, 30, 0.5, '#9fe0ff', 0.2 * e.alpha]);
    if (e.kind === 'hound') lights.push([e.x, e.y - e.z - 12, 50, 0.6, e.phase === 2 ? '#ff6a4a' : '#7fe8ff', 0.3]);
    if (e.kind === 'golem') { lights.push([e.x, e.y - 22, 70, 0.7, e.phase === 3 ? '#ff9ae0' : '#9fe8ff', 0.3]); if (e.beamEnd) lights.push([e.beamEnd.x, e.beamEnd.y, 50, 0.9, '#ffffff', 0.35]); for (const r of e.rocks) if (!r.done && r.t > 0) lights.push([r.x, r.y, 22, 0.4, '#ff6a4a', 0.1]); }
    if (e.kind === 'pylon') lights.push([e.x, e.y - 8, 40, 0.7, '#9fe8ff', 0.3]);
    if (e.kind === 'warden') lights.push([e.x, e.y - 38, 58, 0.6, '#7fe8ff', e.phase === 2 ? 0.35 : 0.2]);
    if (e.kind === 'brute') lights.push([e.x, e.y - 10, 34, 0.7, '#ff6a1f', 0.25]);
    if (e.kind === 'spitter') lights.push([e.x, e.y - e.z - 6, e.state === 'charge' ? 34 : 22, 0.6, '#b77bff', 0.25]);
  }
  for (const b of G.projectiles) lights.push([b.x, b.y - b.z, 22, 0.7, b.color, 0.3]);
  for (const d of G.drops) lights.push(d.type === SHARD ? [d.x, d.y - 3, 26, 0.7, '#7fe8ff', 0.3] : [d.x, d.y - 2, 12, 0.5]); // (shards glow so you can find them)
  lights.push(...spellLights(), ...slashLights()); petLights(lights);

  lctx.globalCompositeOperation = 'source-over';
  lctx.clearRect(0, 0, light.width, light.height);
  lctx.fillStyle = 'rgba(6,4,16,0.55)';
  lctx.fillRect(0, 0, light.width, light.height);
  lctx.globalCompositeOperation = 'destination-out';
  for (const [wx, wy, r, i] of lights) {
    const x = wx - cam.x, y = wy - cam.y;
    if (x < -r || y < -r || x > W + r || y > H + r) continue;
    lctx.globalAlpha = Math.min(1, Math.max(0, i));
    lctx.drawImage(glow('#000000'), x / 2 - r / 2, y / 2 - r / 2, r, r);
  }
  lctx.globalAlpha = 1;
  shadeForest(lctx, cam); // (around the Workshop: darker the deeper between the trees)
  ctx.save();
  ctx.setTransform(SS, 0, 0, SS, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(light, 0, 0, W, H);
  // colored glow on top
  if (warm.width !== light.width || warm.height !== light.height) { warm.width = light.width; warm.height = light.height; }
  wctx.globalCompositeOperation = 'source-over'; wctx.globalAlpha = 1; wctx.fillStyle = '#000'; wctx.fillRect(0, 0, warm.width, warm.height); wctx.globalCompositeOperation = 'lighter';
  for (const [x, y, r, , col, a] of lights) {
    if (!col || !vis(x, y, r)) continue;
    const q = r * 0.6; wctx.globalAlpha = Math.min(1, Math.max(0, a));
    wctx.drawImage(glow(col), (x - q + sx - cam.x) / 2, (y - q + sy - cam.y) / 2, q, q);
  }
  ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = true; ctx.drawImage(warm, 0, 0, W, H);
  ctx.restore();
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

function drawCursor() {
  if (G.state === 'title') return;
  ctx.setTransform(SS * hudK, 0, 0, SS * hudK, 0, 0);
  const x = Math.round(G.mouseS.x / hudK), y = Math.round(G.mouseS.y / hudK), c = CRYSTALS[G.crystal];
  ctx.fillStyle = '#1b1626';
  ctx.fillRect(x - 4, y - 1, 9, 3); ctx.fillRect(x - 1, y - 4, 3, 9);
  ctx.fillStyle = c.light;
  ctx.fillRect(x - 3, y, 2, 1); ctx.fillRect(x + 2, y, 2, 1);
  ctx.fillRect(x, y - 3, 1, 2); ctx.fillRect(x, y + 2, 1, 2);
}

// ---------------- HUD
let hudPics = null;
const label = (id, t) => { const el = $(id); if (el._t !== t) el.textContent = el._t = t; }; // (only touch the page when it changes)
function updateHUD() {
  const c = CRYSTALS[G.crystal];
  label('roominfo', G.depth ? `${{ crypt: 'CRYPT', hollows: 'HOLLOWS', gloam: 'GLOAMWOOD' }[dungeon().key]} ${G.depth}/${FLOORS}` : 'WORKSHOP');
  const z = G.zone, act = G.level && G.level.rooms.find(m => m.active && !m.cleared);
  label('waveinfo', !G.depth ? (NET.code ? 'CODE ' + NET.code + '   ' + G.knights.length + '/4 KNIGHTS' : 'FORGE A WEAPON, THEN THE PORTAL') : act ? (act.type === 'boss' ? (G.depth >= FLOORS ? 'FINAL BOSS' : 'MINIBOSS') : (act.waves.length > 1 ? `WAVE ${Math.max(1, act.wave)}/${act.waves.length}  ` : '') + `${G.enemies.filter(e => !e.dead && !e.prop).length + G.glyphs.filter(g => !g.spawned && !g.big).length + (act.queue?.length || 0)} LEFT`)
    : specialHUD() || (z && !z.hall ? (ROOM_LABEL[z.type] || '') : ''));
  if (!hudPics && item('coin0') && S['drop_' + SHARD]) { hudPics = [item('coin0'), S['drop_' + SHARD]].map(im => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); return `<img src="${c.toDataURL()}" style="width:calc(var(--s) * ${im.width}px)" alt="">`; }); document.documentElement.style.setProperty('--slot', `url(${slotURL()})`); } // (the very coin and shard you pick up)
  const [coin, gem] = hudPics || ['', ''];
  const gold = `${coin}${G.gold}`;
  if ($('gold').innerHTML !== gold) $('gold').innerHTML = gold;
  const sh = `${gem}${have(SHARD)}`; // Moonstone Shards: money for the Moonstone's skill tree
  if ($('shards').innerHTML !== sh) $('shards').innerHTML = sh;
  const bl = (G.bless || []).map(k => { const b = blessingDef(k); return `<span title="${b.desc}" style="color:${b.color}">${b.name}</span>`; }).join('');
  if ($('bless').innerHTML !== bl) $('bless').innerHTML = bl;
  document.body.classList.toggle('playing', G.state !== 'title');
}

// ---------------- loop
let last = performance.now();
function frame(now) {
  const real = (now - last) / 1000, dt = Math.min(1 / 30, real);
  last = now;
  // Playing together, a slow computer must not slow the world down for everyone: catch up with a few small steps (up to 0.1s).
  const steps = online() ? Math.min(3, Math.max(1, Math.ceil(Math.min(0.1, real) * 30 - 0.01))) : 1, sdt = steps > 1 ? Math.min(0.1, real) / steps : dt;
  // Each part runs on its own: if one of them hits a bug, the game reports it and keeps going instead of freezing.
  titleDt = dt;
  guarded('audio', () => { devTick(); audioTick(dt); });
  guarded('update', () => {
    if (G.state !== 'title' && !G.paused && (online() || (!G.invOpen && !G.forgeOpen && !G.custOpen && !G.treeOpen && !G.dungeonOpen && !G.setOpen && !G.ranchOpen))) for (let i = 0; i < steps; i++) step(sdt);
    else if (G.invOpen || G.forgeOpen || G.treeOpen || G.ranchOpen || G.state === 'title') G.t += dt; // keep the preview breathing
  });
  guarded('draw', () => { G.fxMute = true; try { render(); } finally { G.fxMute = false; tagNew(NET.myKid, false); } }, () => { ctx.reset?.(); ctx.imageSmoothingEnabled = false; }); // (a drawing bug can leave the canvas mid-change)
  guarded('hud', () => { updateHUD(); updateWeaponHUD(); drawPreview(); drawRanchMenu(dt); });
  consumePressed();
  requestAnimationFrame(frame);
}
// Run one part of a frame; if it throws, log it, show a small note in the corner (once per kind of error), and carry on.
const seenErr = new Set();
function guarded(part, fn, cleanup) {
  try { fn(); } catch (err) {
    cleanup?.();
    const msg = part + ': ' + (err && err.message || err), where = (err && err.stack || '').split('\n')[1]?.trim().replace(/^at /, '').replace(location.origin, '') || '';
    if (seenErr.has(msg)) return;
    seenErr.add(msg); console.error(err);
    let box = document.getElementById('bugnote');
    if (!box) { box = document.createElement('div'); box.id = 'bugnote'; document.body.appendChild(box); }
    box.textContent = 'Bug caught (the game kept going): ' + msg + (where ? '  @ ' + where : '');
    box.style.cssText = 'position:fixed;left:8px;bottom:8px;max-width:70vw;padding:6px 10px;background:rgba(40,10,20,.92);color:#ffb0bc;font:12px monospace;border:1px solid #e8304a;border-radius:4px;z-index:99999;pointer-events:none';
    clearTimeout(box.hideT); box.hideT = setTimeout(() => box.remove(), 15000);
  }
}
requestAnimationFrame(frame);
// A hidden (or covered) tab gets no animation frames. Online, the game must keep going anyway (the host runs everyone's world),
// so a tiny background worker ticks the simulation 30 times a second while the tab is hidden.
const ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'], { type: 'text/javascript' })));
ticker.onmessage = () => {
  const now = performance.now();
  if (!online() || now - last < 100) return; // the normal frames are running
  let left = Math.min(0.25, (now - last) / 1000); // the browser may tick us late: catch up in small steps
  last = now;
  while (left > 0.001 && G.state !== 'title' && !G.paused) { const dt = Math.min(1 / 30, left); left -= dt; step(dt); }
  consumePressed();
};

// Handy for tweaking in the browser console: window.G
window.G = G;
