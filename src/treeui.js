// The Moonstone skill web menu (the skills themselves are in moontree.js).
// The web is drawn in "game pixels" (the HUD's --s scale): lines in an SVG, skills as little round buttons with pixel icons.
// Hover (or click) a skill to read it on the card to the right; click it again to buy it.
// The web is bigger than its window: drag it (or use the mouse wheel; shift + wheel goes up and down) to look around.
// The first Light or Dark skill asks you to click twice: that choice seals the other side forever.

import { G } from './state.js';
import { SHARD, have, matIconURL } from './materials.js';
import { sfx, uiSfx } from './sfx.js';
import { BRANCHES, NODES, NODE, CHOICES, owns, chosen, chosenSide, sealed, reachable, migrateTree } from './moontree.js';

const U = 27, PAD = 22, DOT = 14; // one web step, the margin, a skill's size (game pixels)
const minX = Math.min(...NODES.map(n => n.x)), maxX = Math.max(...NODES.map(n => n.x));
const minY = Math.min(...NODES.map(n => n.y)), maxY = Math.max(...NODES.map(n => n.y));
const WW = Math.round((maxX - minX) * U + PAD * 2), WH = Math.round((maxY - minY) * U + PAD * 2);
const px = n => Math.round((n.x - minX) * U + PAD), py = n => Math.round((n.y - minY) * U + PAD);
const S = v => `calc(var(--s) * ${v}px)`;

// ---------------- pixel icons (9x9): x = main color, o = accent
const ICONS = {
  moon: ['....x....', '...xox...', '..xooox..', '.xooooox.', '.xooooox.', '..xooox..', '..xooox..', '...xox...', '....x....'],
  fist: ['.........', '..xxxx...', '.xxxxxx..', '.x.x.x.x.', '.xxxxxxx.', '.xxxxxxx.', '..xxxxx..', '...xxx...', '...xxx...'],
  anvil: ['.........', '.........', 'xxxxxxxx.', '.xxxxxxxx', '...xxxx..', '....xx...', '...xxxx..', '..xxxxxx.', '.........'],
  sword: ['.......xx', '......xxx', '.....xxx.', '....xxx..', '.o.xxx...', '..ooo....', '..oo.....', '.o..o....', 'o........'],
  hammer: ['.xxxxxx..', '.xxxxxx..', '.xxxxxx..', '...oo....', '...oo....', '...oo....', '...oo....', '...oo....', '...oo....'],
  bow: ['..xx.....', '....x....', '.....x...', 'o....x...', 'ooooooooo', 'o....x...', '.....x...', '....x....', '..xx.....'],
  shield: ['xxxxxxxxx', 'xoooxooox', 'xoooxooox', 'xxxxxxxxx', 'xoooxooox', '.xooxoox.', '..xoxox..', '...xxx...', '....x....'],
  star: ['....x....', '....x....', '...xxx...', 'xxxxxxxxx', '.xxxxxxx.', '..xxxxx..', '..xx.xx..', '.xx...xx.', '.x.....x.'],
  skull: ['..xxxxx..', '.xxxxxxx.', 'xxxxxxxxx', 'xx..x..xx', 'xx..x..xx', 'xxxxxxxxx', '.xxx.xxx.', '..x.x.x..', '..xxxxx..'],
  rune: ['....x....', '...xxx...', '..xxoxx..', '.xxxoxxx.', 'xxoooooxx', '.xxxoxxx.', '..xxoxx..', '...xxx...', '....x....'],
  hourglass: ['xxxxxxxxx', '.x.....x.', '..xooox..', '...xox...', '....x....', '...x.x...', '..x.o.x..', '.xooooox.', 'xxxxxxxxx'],
  flame: ['....x....', '...xx....', '...xox...', '..xooxx..', '.xxoooxx.', '.xooooox.', '.xooooox.', '..xooox..', '...xxx...'],
  bolt: ['....xxxx.', '...xxxx..', '..xxxx...', '.xxxxxxx.', '....xxx..', '...xxx...', '..xxx....', '.xx......', 'x........'],
  venom: ['....x....', '....x....', '...xox...', '...xox...', '..xooox..', '.xooooox.', '.xooooox.', '..xooox..', '...xxx...'],
  crescent: ['..xxxx...', '.xxx.....', 'xxx......', 'xxx......', 'xxx......', 'xxx......', 'xxx......', '.xxx.....', '..xxxx...'],
  heart: ['.........', '.xx...xx.', 'xxxx.xxxx', 'xxxxxxxxx', 'xxxxxxxxx', '.xxxxxxx.', '..xxxxx..', '...xxx...', '....x....'],
  heart2: ['.xx...xx.', 'xxxx.xxxx', 'xxxxoxxxx', 'xxxoooxxx', 'xxxxoxxxx', '.xxxxxxx.', '..xxxxx..', '...xxx...', '....x....'],
  boot: ['..xxx....', '..xxx....', '..xxx....', '..xxx....', '..xxxx...', '..xxxxxx.', '.xxxxxxxx', '.xxxxxxxx', '.oo...oo.'],
  helm: ['..xxxxx..', '.xxxxxxx.', 'xxxxxxxxx', 'xx.....xx', 'xx.xxx.xx', 'xx.xxx.xx', 'xxxxxxxxx', '.xx...xx.', '.........'],
  clover: ['...xx....', '..xxxx...', '...xx.xx.', '.xx.xxxx.', 'xxxx.xx..', '.xx.xx...', '....xo...', '.....o...', '......o..'],
  potion: ['...xxx...', '....x....', '...xxx...', '..x...x..', '.x.....x.', '.xooooox.', '.xooooox.', '..xooox..', '...xxx...'],
  dash: ['....x....', '.....x...', 'xxx...x..', '.......x.', 'xxxxx...x', '.......x.', 'xxx...x..', '.....x...', '....x....'],
  coin: ['..xxxxx..', '.xooooox.', 'xoooxooox', 'xooxxxoox', 'xoooxooox', 'xooxxxoox', 'xoooxooox', '.xooooox.', '..xxxxx..'],
  chest: ['.........', '.xxxxxxx.', 'xooooooox', 'xxxxxxxxx', 'xoooxooox', 'xoooxooox', 'xooooooox', 'xxxxxxxxx', '.........'],
  bag: ['...x.x...', '....x....', '...xxx...', '..xooox..', '.xooooox.', 'xoooxooox', 'xooxxxoox', 'xoooxooox', '.xxxxxxx.'],
  dice: ['xxxxxxxxx', 'x.......x', 'x.o...o.x', 'x.......x', 'x...o...x', 'x.......x', 'x.o...o.x', 'x.......x', 'xxxxxxxxx'],
  fountain: ['....o....', '...o.o...', '..o...o..', '....o....', '.xxxxxxx.', 'xooooooox', '.xxxxxxx.', '...xxx...', '.xxxxxxx.'],
  altar: ['....o....', '...ooo...', '....o....', 'xxxxxxxxx', '.xxxxxxx.', '..x...x..', '..x...x..', '..x...x..', '.xxxxxxx.'],
  eye: ['.........', '...xxx...', '.xx...xx.', 'x..ooo..x', 'x.ooxoo.x', 'x..ooo..x', '.xx...xx.', '...xxx...', '.........'],
  paw: ['..x...x..', '.xxx.xxx.', '..x...x..', 'x..xxx..x', 'xxxxxxxxx', 'x.xxxxx.x', '.xxxxxxx.', '.xxxxxxx.', '..xx.xx..'],
  claw: ['.........', 'x..x..x..', 'xx.xx.xx.', '.x..x..x.', '.xx.xx.xx', '..x..x..x', '..x..x..x', '...o..o..', '.........'],
  gem: ['.........', '..xxxxx..', '.xooooox.', 'xooooooox', '.xooooox.', '..xooox..', '...xox...', '....x....', '.........'],
  hat: ['....x....', '....xx...', '...xxx...', '...xxxx..', '..xxxxx..', '..xoooox.', '..xxxxxx.', 'xxxxxxxxx', '.........'],
  crown: ['.........', 'x...x...x', 'xx.xxx.xx', 'xxxxxxxxx', 'xoxxoxxox', 'xxxxxxxxx', 'xxxxxxxxx', '.........', '.........'],
  sun: ['....x....', '.x.....x.', '...xxx...', '..xooox..', 'x.xooox.x', '..xooox..', '...xxx...', '.x.....x.', '....x....'],
  vessel: ['..xxxxx..', '...x.x...', '..x...x..', '.x.....x.', 'x.ooooo.x', 'x.ooooo.x', 'x.ooooo.x', '.x.....x.', '..xxxxx..'],
  candle: ['....o....', '...ooo...', '....o....', '...xxx...', '...xxx...', '...xxx...', '...xxx...', '...xxx...', '.xxxxxxx.'],
  rays: ['x...x...x', '.x..x..x.', '..x.x.x..', '...xxx...', 'xxxxoxxxx', '...xxx...', '..x.x.x..', '.x..x..x.', 'x...x...x'],
  purity: ['.........', '.xx...xx.', 'xooxxxoox', 'xoooxooox', 'xooooooox', '.xooooox.', '..xooox..', '...xox...', '....x....'],
  dawn: ['.........', '....x....', 'x..xxx..x', '.xxoooxx.', '..xooox..', 'xxxxxxxxx', '..x...x..', 'x.......x', '.........'],
  fang: ['xxxxxxxxx', 'x.......x', '.x.....x.', '.xo...ox.', '..o...o..', '..o...o..', '...o.o...', '.........', '.........'],
  blood: ['....x....', '....x....', '...xox...', '...xox...', '..xooox..', '.xooooox.', '.xooooox.', '..xooox..', '...xxx...'],
  feast: ['..xxxxx..', '.xxxxxxx.', 'xxxxxxxxx', 'xxooxooxx', 'xxooxooxx', 'xxxxxxxxx', '.xxx.xxx.', '..x.x.x..', '..xxxxx..'],
  fullmoon: ['..xxxxx..', '.xxoxxxx.', 'xxxxxxoxx', 'xoxxxxxxx', 'xxxxoxxxx', 'xxxxxxxox', '.xxoxxxx.', '..xxxxx..', '.........'],
  eclipse: ['..xxxxx..', '.xooooox.', 'xooooooox', 'xooooooox', 'xooooooox', 'xooooooox', 'xooooooox', '.xooooox.', '..xxxxx..'],
  burst: ['x...x...x', '.x.xxx.x.', '..xooox..', '.xooooox.', 'xxoooooxx', '.xooooox.', '..xooox..', '.x.xxx.x.', 'x...x...x'],
  wave: ['.........', '...xxx...', '..x...x..', '.x..o..x.', 'x..o.o..x', '..o...o..', 'oo.....oo', '.........', '.........'],
  snow: ['....x....', '.x..x..x.', '..x.x.x..', '...xox...', 'xxxxoxxxx', '...xox...', '..x.x.x..', '.x..x..x.', '....x....'],
  wind: ['.........', 'xxxxxx...', '......x..', '.xxxxx...', '.........', 'xxxxxxxx.', '........x', '..xxxxxx.', '.........'],
  rock: ['.........', '...xxx...', '..xooxx..', '.xooxxxx.', '.xoxxxxx.', 'xxxxxxxxx', 'xxxxxxxxx', '.xxxxxxx.', '.........'],
};
const ICON_COL = { // [main, accent]
  snow: ['#45c3ee', '#fff'], wind: ['#86e3d2', '#fff'], rock: ['#a8865c', '#e6d0a6'],
  moon: ['#e9e4f5', '#b05fff'], fist: ['#ffd0b0', '#ff8a5a'], anvil: ['#a39db8', '#fff'], sword: ['#e9e4f5', '#c98a1a'], hammer: ['#a39db8', '#8a5a2a'],
  bow: ['#c98a1a', '#e9e4f5'], shield: ['#a39db8', '#5a7ab0'], star: ['#ffe066', '#fff'], skull: ['#e9e4f5', '#000'], rune: ['#7d7896', '#7fe8ff'],
  hourglass: ['#c98a1a', '#ffe9a0'], flame: ['#f07a2a', '#ffd98a'], bolt: ['#ffe066', '#fff'], venom: ['#7ac94a', '#a39db8'], crescent: ['#c9c2f0', '#fff'],
  heart: ['#ff5c6c', '#fff'], heart2: ['#ff5c6c', '#fff'], boot: ['#a8784a', '#5a4030'], helm: ['#a39db8', '#fff'], clover: ['#7dff9a', '#3a8a4a'],
  potion: ['#c4bfd6', '#7dff9a'], dash: ['#7fe8ff', '#fff'], coin: ['#c98a1a', '#ffd34a'], chest: ['#8a5a2a', '#c98a1a'], bag: ['#8a5a2a', '#ffd34a'],
  dice: ['#e9e4f5', '#ff5c6c'], fountain: ['#a39db8', '#7fd6f0'], altar: ['#a39db8', '#b05fff'], eye: ['#e9e4f5', '#ffd34a'], gem: ['#7fe8ff', '#c4f5ff'],
  paw: ['#ff9ac8', '#fff'], claw: ['#ff9ac8', '#fff'],
  hat: ['#5a3a8a', '#9fe05a'], crown: ['#ffd34a', '#ff5c6c'], sun: ['#ffe9a0', '#fff'], vessel: ['#c4bfd6', '#c4f5ff'], candle: ['#f1efff', '#ffd34a'],
  rays: ['#ffe9a0', '#fff'], purity: ['#c4f5ff', '#fff'], dawn: ['#ffd34a', '#fff'], fang: ['#e9e4f5', '#fff'], blood: ['#c2304a', '#ff6b80'],
  feast: ['#c48cff', '#ff5ad0'], fullmoon: ['#f1efff', '#c9c2f0'], eclipse: ['#ff5ad0', '#1b1626'], burst: ['#c48cff', '#ff5ad0'], wave: ['#c48cff', '#8a4dff'],
};
// the element hearts: a heart in that element's colors
for (const [el, m, a] of [['ember', '#f07a2a', '#ffd98a'], ['frost', '#45c3ee', '#c4f5ff'], ['storm', '#f2d43a', '#fffbc2'], ['moon', '#a9a2ff', '#f1efff'], ['gale', '#86e3d2', '#eafffa'], ['venom', '#86d84a', '#e0ffc0'], ['stone', '#a8865c', '#e6d0a6']]) { ICONS['heart_' + el] = ICONS.heart2; ICON_COL['heart_' + el] = [m, a]; }
const iconCache = {};
function iconURL(k) {
  if (iconCache[k]) return iconCache[k];
  const g = ICONS[k] || ICONS.moon, [cx, co] = ICON_COL[k] || ['#f1efff', '#b05fff'];
  const c = document.createElement('canvas'); c.width = 11; c.height = 11;
  const x = c.getContext('2d');
  const pix = (col, ox, oy) => { x.fillStyle = col; g.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') x.fillRect(i + 1 + ox, j + 1 + oy, 1, 1); })); };
  for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) pix('#0b0910', ox, oy); // dark outline
  g.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') { x.fillStyle = ch === 'o' ? co : cx; x.fillRect(i + 1, j + 1, 1, 1); } }));
  return (iconCache[k] = c.toDataURL());
}

// ---------------- the menu
const $ = id => document.getElementById(id);
let msg = '', focus = 'heart', confirmId = null;
const state = n => owns(n.id) ? 'own' : sealed(n) ? 'sealed' : !reachable(n) ? 'locked' : have(SHARD) >= n.cost ? 'buy' : 'open';
const pathName = (c, p) => CHOICES[c].paths[p];
const isForkStart = n => n.choice && CHOICES[n.choice].at === n.from; // the first skill of a path on a fork
// The fork that sealed n (n's own, or one it grows from), and the path you took there.
function sealer(n) {
  for (let m = n; m; m = m.from && NODE[m.from]) if (m.choice) { const c = chosen(m.choice); if (c && c !== m.pick) return { c: m.choice, took: c, lost: m.pick }; }
  return null;
}

function build() { // the web's shape never changes: build the DOM once, then render() only swaps classes
  const area = $('t-web');
  area.style.width = S(WW); area.style.height = S(WH);
  // a rift between Light and Dark
  const heart = NODE.heart, rx0 = px(heart) - 14, ry = py(heart);
  let rift = `M ${rx0} ${ry}`;
  for (let i = 1, x = rx0; x > px(NODE.vessel) - 40; i++) { x = rx0 - i * 9; rift += ` L ${x} ${ry + (i % 2 ? -2 : 2)}`; }
  const lines = NODES.filter(n => n.from).map(n => { const p = NODE[n.from]; return `<line data-l="${n.id}"${n.b === 'pets' ? ' data-pet="1"' : ''} x1="${px(p)}" y1="${py(p)}" x2="${px(n)}" y2="${py(n)}"/>`; }).join('');
  const label = (t, x, y, c, cls = '') => `<span class="tlabel ${cls}" style="left:${S(x)};top:${S(y)};color:${c}">${t}</span>`;
  // "PICK ONE" just past each fork, between its paths
  const forks = Object.entries(CHOICES).filter(([c]) => c !== 'soul').map(([c, ch]) => {
    const at = NODE[ch.at], starts = NODES.filter(n => n.choice === c && n.from === ch.at);
    const mx = starts.reduce((s, n) => s + px(n), 0) / starts.length, my = starts.reduce((s, n) => s + py(n), 0) / starts.length;
    return label('PICK ONE', px(at) + (mx - px(at)) * 0.55, py(at) + (my - py(at)) * 0.55, '#ffd34a', 'small center fork' + (c === 'pack' ? ' petb' : ''));
  }).join('');
  area.innerHTML =
    `<svg viewBox="0 0 ${WW} ${WH}" preserveAspectRatio="none"><path class="trift" d="${rift}"/>${lines}</svg>` +
    label('COMBAT', px(heart) + 10, py(NODE.fury) + 4, BRANCHES.combat.color) +
    label('GENERAL', px(NODE.vigor) - 8, py(NODE.vigor) - 15, BRANCHES.general.color) +
    label('ELEMENTS', px(NODE.elements) - 11, py(NODE.elements) - 13, '#f1efff', 'small') +
    label('SPECIAL ROOMS', px(NODE.sense) + 6, py(NODE.sense) - 16, BRANCHES.rooms.color) +
    label('LIGHT', px(NODE.steady) - 8, py(NODE.steady) - 14, BRANCHES.light.color) +
    label('DARK', px(NODE.hunger) - 6, py(NODE.hunger) + 8, BRANCHES.dark.color) +
    ['ember', 'frost', 'storm', 'moon', 'gale', 'venom', 'stone'].map(el => { const h = NODE.elements, t = NODE[el + 'H'], k = 1.18;
      return label({ ember: 'FIRE', frost: 'ICE', storm: 'LIGHTNING', moon: 'MOON', gale: 'WIND', venom: 'POISON', stone: 'EARTH' }[el], px(h) + (px(t) - px(h)) * k, py(h) + (py(t) - py(h)) * k, BRANCHES[el].color, 'center'); }).join('') +
    label('MOON PETS', px(NODE.pet1) - 28, py(NODE.pet1) - 14, BRANCHES.pets.color, 'petb') +
    label('LIGHT OR DARK: PICK ONE', px(NODE.vessel) - 40, py(heart) + 3, '#857d97', 'small') + forks +
    NODES.map(n => `<button class="tdot" data-node="${n.id}" style="left:${S(px(n) - DOT / 2)};top:${S(py(n) - DOT / 2)};--bc:${BRANCHES[n.b].color}">` +
      `<img src="${iconURL(n.icon)}" alt=""></button>`).join('');
}
function render() {
  $('t-web').classList.toggle('nopets', !G.petsMet); // (the pets' corner: from your first pet on)
  $('t-shards').innerHTML = `<img src="${matIconURL(SHARD)}" alt="">${have(SHARD)}`;
  for (const n of NODES) {
    const el = document.querySelector(`#t-web [data-node="${n.id}"]`);
    el.className = 'tdot ' + (n.b === 'pets' ? 'petb ' : '') + state(n) + (n.id === focus ? ' focus' : '') + (confirmId === n.id ? ' confirm' : '');
    const ln = document.querySelector(`#t-web [data-l="${n.id}"]`);
    if (ln) { ln.setAttribute('class', owns(n.id) ? 'on' : sealed(n) ? 'sealed' : (reachable(n) ? (isForkStart(n) && !chosen(n.choice) ? 'fork open' : 'open') : '')); ln.style.setProperty('--bc', BRANCHES[n.b].color); }
  }
  const side = chosenSide();
  document.querySelector('#t-web .trift').setAttribute('class', 'trift' + (side ? ' ' + side : ''));
  // the card
  const n = NODE[focus], st = state(n), b = BRANCHES[n.b], sl = sealer(n);
  const why = st === 'own' ? '<span class="tok">UNLOCKED</span>'
    : st === 'sealed' ? `<span class="tbad">SEALED: you took ${pathName(sl.c, sl.took)}</span>`
    : st === 'locked' ? `<span class="tbad">Needs ${NODE[n.from].name} first</span>`
    : `<span class="tcost ${st === 'buy' ? '' : 'short'}"><img src="${matIconURL(SHARD)}" alt="">${n.cost}</span>${st === 'buy' ? '<span class="tok">CLICK TO BUY</span>' : ''}`;
  const fork = n.choice && !chosen(n.choice) ? `<p class="tfork">PICK ONE: ${Object.values(CHOICES[n.choice].paths).join(' or ')}. The other${Object.keys(CHOICES[n.choice].paths).length > 2 ? 's close' : ' closes'} forever.</p>` : '';
  $('t-card').innerHTML = `<div class="tcard-ic" style="--bc:${b.color}"><img src="${iconURL(n.icon)}" alt=""></div>` +
    `<h4 style="color:${b.color}">${n.name}</h4><p class="tbranch">${b.name}</p>` +
    `<p class="tdesc">${n.desc}</p>${fork}<div class="twhy">${why}</div>`;
  const total = NODES.filter(x => owns(x.id)).length, all = NODES.filter(x => G.petsMet || x.b !== 'pets').length;
  $('t-hint').textContent = msg || `${total} / ${all} skills. Drag to look around, hover a skill to read it, click to buy it.`;
}
export function openTree() {
  G.treeOpen = true; msg = ''; confirmId = null;
  const back = migrateTree() + (G.treeRefund || 0); G.treeRefund = 0;
  if (back) msg = `The Moonstone has changed: some of your skills were refunded (+${back} shards).`;
  if (!$('t-web').firstChild) build();
  render(); $('moontree').classList.add('show'); uiSfx('open'); uiSfx('chime');
  const v = $('t-view'), k = $('t-web').offsetWidth / WW; // (game pixels -> screen pixels)
  v.scrollLeft = px(NODE.heart) * k - v.clientWidth * 0.42; v.scrollTop = py(NODE.heart) * k - v.clientHeight * 0.5;
}
export function closeTree() { if (!G.treeOpen) return; G.treeOpen = false; $('moontree').classList.remove('show'); uiSfx('close'); G.onTreeClose?.(); }
function buy(n) {
  const st = state(n);
  if (st === 'own') { msg = n.name + ' is already yours.'; return; }
  if (st === 'sealed') { const s = sealer(n); msg = `You took ${pathName(s.c, s.took)}. ${pathName(s.c, s.lost)} is closed to you forever.`; sfx.fizzle(); return; }
  if (st === 'locked') { msg = `Unlock ${NODE[n.from].name} first.`; sfx.fizzle(); return; }
  if (st === 'open') { msg = `You need ${n.cost} Moonstone Shards for ${n.name}.`; sfx.fizzle(); return; }
  if (n.choice && !chosen(n.choice) && confirmId !== n.id) { // a fork: ask once more
    confirmId = n.id;
    const others = Object.entries(CHOICES[n.choice].paths).filter(([p]) => p !== n.pick).map(([, nm]) => nm).join(' and ');
    msg = `This choice is forever: taking ${pathName(n.choice, n.pick)} seals ${others} for good. Click ${n.name} again to take it.`;
    sfx.telegraph?.(); return;
  }
  const first = n.choice && !chosen(n.choice);
  confirmId = null;
  G.materials[SHARD] -= n.cost; (G.tree = G.tree || {})[n.id] = true;
  msg = first ? `You took ${pathName(n.choice, n.pick).toUpperCase()}. ${n.name.toUpperCase()} UNLOCKED.` : `${n.name.toUpperCase()} UNLOCKED: ${n.desc}`;
  sfx.chargeFull(); sfx.crystal();
  G.player?.refreshStats?.();
}
export function initTree() {
  const root = $('moontree');
  root.addEventListener('mousedown', e => {
    e.stopPropagation();
    if (e.target.id === 't-close') { closeTree(); return; }
    const el = e.target.closest('[data-node]');
    if (!el) return;
    const n = NODE[el.dataset.node];
    if (confirmId && confirmId !== n.id) confirmId = null;
    focus = n.id; buy(n); render();
  });
  const view = $('t-view');
  let drag = null;
  view.addEventListener('mousedown', e => { if (e.target.closest('[data-node]')) return; drag = { x: e.clientX, y: e.clientY, l: view.scrollLeft, t: view.scrollTop }; view.classList.add('drag'); });
  window.addEventListener('mousemove', e => { if (!drag) return; view.scrollLeft = drag.l - (e.clientX - drag.x); view.scrollTop = drag.t - (e.clientY - drag.y); });
  window.addEventListener('mouseup', () => { drag = null; view.classList.remove('drag'); });
  view.addEventListener('wheel', e => { e.preventDefault(); if (e.shiftKey) view.scrollTop += e.deltaY; else { view.scrollLeft += e.deltaY + e.deltaX; } }, { passive: false });
  root.addEventListener('mouseover', e => {
    const el = e.target.closest('[data-node]');
    if (!el || el.dataset.node === focus) return;
    focus = el.dataset.node; msg = ''; render();
  });
}
