// The settings menu (Escape). Like the inventory: a solo game waits while it's open, a shared one keeps going.
// Everything is remembered in this browser. (main.js uses SET.zoom in resize; sfx.js the volumes; fx.js the numbers.)

import { G, input } from './state.js';
import { uiSfx, setVolumes, isMuted, toggleMute } from './sfx.js';
import { saveNow } from './account.js';
import { DEV, setDev } from './materials.js';

const KEY = 'moonstone-settings', $ = id => document.getElementById(id);
export const SET = { zoom: 1, master: 100, music: 50, sound: 50, shake: true, numbers: true }; // (zoom: 1 = whatever fits the window best)
try { const was = JSON.parse(localStorage.getItem(KEY)) || {}; for (const k in SET) if (typeof was[k] === typeof SET[k]) SET[k] = was[k]; } catch { /* a broken save: the usual settings */ }
const save = () => localStorage.setItem(KEY, JSON.stringify(SET));
const volumes = () => setVolumes(SET.master / 100, SET.music / 50, SET.sound / 50); // (music and sounds: the middle is the normal loudness)
volumes();

// zoom steps: whole numbers of screen dots per game pixel, so the picture stays sharp. main.js tells us which ones this window has.
let steps = { n: 2, base: 2, lo: 1, hi: 4 }, onZoom = () => {};
export function zoomSteps(s) { steps = s; if (G.setOpen) show(); }

function show() {
  const z = $('s-zoom'); z.min = steps.lo; z.max = steps.hi; z.value = steps.n; $('s-zoom-n').textContent = Math.round(steps.n / steps.base * 100) + '%';
  for (const k of ['master', 'music', 'sound']) { const v = k === 'master' && isMuted() ? 0 : SET[k]; $('s-' + k).value = v; $('s-' + k + '-n').textContent = v; }
  const flip = (id, on) => { $(id).textContent = on ? 'ON' : 'OFF'; $(id).classList.toggle('on', on); };
  flip('s-shake', SET.shake); flip('s-numbers', SET.numbers); flip('s-full', !!document.fullscreenElement); flip('s-dev', DEV.on);
  $('s-escape').style.display = G.canEscape?.() ? '' : 'none'; // (only in a dungeon, and only for the host)
  $('s-leave').style.display = G.state === 'title' && !G.lobby ? 'none' : '';
}
export function toggleSettings(force) {
  const was = !!G.setOpen; G.setOpen = force ?? !was; if (G.setOpen === was) return;
  uiSfx(G.setOpen ? 'open' : 'close'); input.lmb = input.rmb = false; input.keys.clear();
  $('settings').classList.toggle('show', G.setOpen); $('s-keys').classList.remove('show'); $('s-leave').textContent = 'LEAVE GAME'; $('s-escape').textContent = 'ESCAPE RUN';
  if (G.setOpen) show(); else document.activeElement?.blur?.();
}

export function initSettings(resize) {
  onZoom = resize; const el = $('settings');
  el.addEventListener('mousedown', e => { e.stopPropagation(); if (e.target === el || e.target.id === 's-close') toggleSettings(false); });
  $('s-zoom').addEventListener('input', e => { $('s-zoom-n').textContent = Math.round(e.target.value / steps.base * 100) + '%'; }); // (while you drag, only the number changes: zooming moves the slider away under your mouse)
  $('s-zoom').addEventListener('change', e => { SET.zoom = e.target.value / steps.base; save(); onZoom(); });
  for (const k of ['master', 'music', 'sound']) $('s-' + k).addEventListener('input', e => {
    SET[k] = +e.target.value; if (k === 'master' && isMuted()) { toggleMute(); $('mute').textContent = ''; } save(); volumes(); show();
  });
  for (const k of ['master', 'sound']) $('s-' + k).addEventListener('change', () => uiSfx('click')); // (hear how loud it is now)
  for (const k of ['shake', 'numbers']) $('s-' + k).addEventListener('click', () => { SET[k] = !SET[k]; save(); show(); });
  $('s-dev').addEventListener('click', () => { setDev(!DEV.on); show(); }); // (infinite materials; your real ones are kept safe)
  $('s-full').addEventListener('click', async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen(); await navigator.keyboard?.lock?.(['Escape']); } } catch { /* the browser said no */ } // (lock: Escape still opens this menu; hold it to leave full screen)
  });
  document.addEventListener('fullscreenchange', show);
  $('s-controls').addEventListener('click', () => $('s-keys').classList.toggle('show'));
  $('s-escape').addEventListener('click', e => { if (e.target.textContent !== 'SURE?') { e.target.textContent = 'SURE?'; return; } toggleSettings(false); G.escapeRun(); });
  $('s-leave').addEventListener('click', e => { if (e.target.textContent !== 'SURE?') { e.target.textContent = 'SURE?'; return; } saveNow(); location.reload(); });
}
