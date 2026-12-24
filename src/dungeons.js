// The dungeons you can go down into from the Workshop portal (F at the portal opens a menu to pick one).
// Each run remembers its dungeon in G.run.dungeon (joined players get it with the floor).
//   tierBase: how tough floor 1 is (G.tier, state.js). The Flooded Crypt goes from tier 1 to 3 over its nine
//   floors (Common to Rare gear); the Geode Hollows picks up where it ends and goes from 3 to 5 (Rare to Epic);
//   the Gloamwood goes from 5 to 7 (Epic, with a small chance of Legendary).
// The monsters, bosses and look of each dungeon are in room.js (POOLS, BOSSES, THEMES).
import { G } from './state.js';

export const DUNGEONS = {
  crypt: {
    key: 'crypt', name: 'FLOODED CRYPT', rank: 'D', tierBase: 1, gear: 'COMMON - RARE GEAR', color: '#b77bff', ring: ['#4a1d7a', '#b77bff', '#e0c8ff'],
    blurb: 'Drowned halls full of bones, slime and things that float. Three bosses below.',
    cleared: 'CRYPT CLEARED', fallen: 'The Moon-Eater Golem has fallen.',
  },
  hollows: {
    key: 'hollows', name: 'GEODE HOLLOWS', rank: 'C', tierBase: 3, gear: 'RARE - EPIC GEAR', color: '#7fe8ff', ring: ['#1d4a7a', '#7fe8ff', '#e0fbff'],
    blurb: 'Deep caves of glowing crystal. Everything down here glitters, and most of it bites.',
    cleared: 'HOLLOWS CLEARED', fallen: 'The Prism Heart has shattered.',
  },
  gloam: {
    key: 'gloam', name: 'THE GLOAMWOOD', rank: 'B', tierBase: 5, gear: 'EPIC - LEGENDARY GEAR', color: '#8ff0b0', ring: ['#1d4a34', '#5fe08a', '#f0ffd0'],
    blurb: 'An old forest that never stopped growing. The trees move when you look away.',
    cleared: 'GLOAMWOOD CLEARED', fallen: 'The Heartwood has gone quiet.',
  },
};
export const DUNGEON_KEYS = Object.keys(DUNGEONS);
export const dungeon = () => DUNGEONS[G.run?.dungeon] || DUNGEONS.crypt;

// ---------------- the menu
const $ = id => document.getElementById(id);
let onPick = null;
let preview = null; // (room.js's dungeonPreview: a little painted scene of each dungeon)
export const setDungeonPreview = f => { preview = f; };
export function openDungeonMenu(current, pick) {
  onPick = pick;
  const box = $('dg-list'); box.innerHTML = '';
  for (const d of Object.values(DUNGEONS)) {
    const el = document.createElement('div');
    el.className = 'dg-card' + (d.key === current ? ' on' : '');
    el.style.setProperty('--dc', d.color);
    let pic = null; try { pic = preview?.(d.key); } catch (err) { console.error(err); } // (a card without its picture still works)
    if (pic) el.style.backgroundImage = `url(${pic.toDataURL()})`;
    el.innerHTML = `<div class="dg-rank">${d.rank}</div><div class="dg-name">${d.name}</div>`;
    el.addEventListener('mousedown', e => { e.stopPropagation(); choose(d.key); });
    box.appendChild(el);
  }
  $('dungeons').classList.add('show'); G.dungeonOpen = true;
}
export function closeDungeonMenu() { G.dungeonOpen = false; $('dungeons').classList.remove('show'); }
function choose(key) { const f = onPick; closeDungeonMenu(); f?.(key); }
export function initDungeonMenu() {
  $('dg-close').addEventListener('mousedown', e => { e.stopPropagation(); closeDungeonMenu(); });
  $('dungeons').addEventListener('mousedown', e => { if (e.target.id === 'dungeons') closeDungeonMenu(); });
}
// keys 1 / 2 pick from the menu too
export function dungeonMenuKey(code) {
  const i = { Digit1: 0, Digit2: 1, Digit3: 2 }[code];
  if (i != null && DUNGEON_KEYS[i]) { choose(DUNGEON_KEYS[i]); return true; }
  if (code === 'Escape' || code === 'KeyF') { closeDungeonMenu(); return true; }
  return false;
}
