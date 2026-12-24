// Small pixel icons for forge upgrades (shown on the upgrade cards and the item's upgrade list).
// Each upgrade gets a symbol + color from its main stat: a blade for damage, a flame for burn, a boot for dash...

import { makeSprite } from './sprites.js';

// 9x9 symbols. o outline, X color, L lighter, D darker, W white.
const SYM = {
  blade:  ['.......oo', '......oLo', '.....oLXo', '....oLXo.', '.o.oLXo..', '.ooLXo...', '..oDo....', '.oDooo...', 'oDo......'],
  fist:   ['.........', '..oooooo.', '.oLLLLLXo', '.oXoXoXDo', '.oXXXXXDo', 'oLXXXXXDo', 'oXXXXXDo.', '.ooXXDo..', '...ooo...'],
  burst:  ['....o....', '.o.oLo.o.', '..oLXLo..', '.oLXWXLo.', 'oLXWWWXLo', '.oDXWXDo.', '..oDXDo..', '.o.oDo.o.', '....o....'],
  feather:['......oo.', '.....oLXo', '....oLXDo', '...oLXDo.', '..oLXDo..', '.oLXDo...', '.oXDo....', '.oo......', 'o........'],
  arrows: ['.........', '.........', '.o.....o.', 'oLo...oLo', 'oXXXXXXXo', 'oDo...oDo', '.o.....o.', '.........', '.........'],
  hourglass: ['.ooooooo.', '.oXXXXXo.', '..oLLLo..', '...oLo...', '...oXo...', '..oXDXo..', '.oDDDDDo.', '.ooooooo.', '.........'],
  star:   ['....o....', '...oLo...', 'ooooXoooo', 'oLXXWXXDo', '.oXXXXDo.', '..oXDXo..', '.oXDoDXo.', '.oDo.oDo.', '.oo...oo.'],
  drop:   ['....o....', '...oLo...', '...oXo...', '..oLXXo..', '.oLXXXDo.', '.oXWXXDo.', '.oXXXDDo.', '..oDDDo..', '...ooo...'],
  boot:   ['..oooo...', '..oLXo...', '..oXXo...', '..oXXo...', '..oXXoo..', '..oXXXXo.', '.oLXXXXXo', '.oDDDDDDo', '.oooooooo'],
  stun:   ['..ooooo..', '.oLLLLXo.', 'oLoooooXo', 'oXoLXoXDo', 'oXoXooXDo', 'oXooooXDo', '.oXXXXDo.', '..ooooo..', '.........'],
  ring:   ['..ooooo..', '.oLLLLXo.', 'oLo...oXo', 'oXo...oXo', 'oXo...oDo', 'oXo...oDo', '.oXXXDDo.', '..ooooo..', '.........'],
  hook:   ['....oo...', '...oLXo..', '...oXo...', '...oXo...', '.o.oXo...', 'oXooXo...', 'oXXXDo...', '.oDDo....', '..oo.....'],
  heart:  ['.........', '.oo...oo.', 'oLXo.oLXo', 'oLXXoXXDo', 'oXWXXXXDo', '.oXXXXDo.', '..oXXDo..', '...oDo...', '....o....'],
  skull:  ['..ooooo..', '.oLLLLXo.', 'oLXXXXXDo', 'oXooXooDo', 'oXooXooDo', '.oXXoXXo.', '..oXXXo..', '..oXoXo..', '...ooo...'],
  flame:  ['....o....', '...oLo...', '..oLXo...', '..oLXXo..', '.oLXWXo..', '.oXWWXDo.', '.oXWWXDo.', '..oXXDo..', '...ooo...'],
  snow:   ['....o....', '.o.oLo.o.', 'oLooXooLo', '.ooXLXoo.', 'oLXLWLXLo', '.ooXLXoo.', 'oLooXooLo', '.o.oLo.o.', '....o....'],
  crack:  ['ooooooooo', 'oLLXoXXDo', 'oLXXoXXDo', 'oXXoXXXDo', 'oXXXoXXDo', 'oXXoXXXDo', 'oXXXoXXDo', 'oDDDoDDDo', 'ooooooooo'],
  shard:  ['......oo.', '.....oLo.', '....oLXo.', '...oLXo..', '..oLXDo..', '..oXDo...', '.oXDo....', '.oDo.....', '.oo......'],
  bolt:   ['....oooo.', '...oLXo..', '..oLXo...', '.oLXXooo.', '.ooooXXo.', '...oXXo..', '..oXDo...', '..oDo....', '..oo.....'],
  moon:   ['...oooo..', '..oLXo...', '.oLXo....', '.oXXo....', '.oXXo....', '.oXXDo...', '..oXDDoo.', '...oDDDo.', '....ooo..'],
  swirl:  ['..ooooo..', '.oLXXXXo.', 'oLoooooXo', 'oXoLXXooo', 'oXoXoooo.', 'oXooXXo..', '.oXooooo.', '..oXXXXo.', '...oooo..'],
  rock:   ['.........', '...oooo..', '..oLLXXo.', '.oLXXXXDo', 'oLXXXDXDo', 'oXXXXXDDo', 'oDXXXDDDo', '.oooooooo', '.........'],
  shield: ['ooooooooo', 'oLLLXXXDo', 'oLXXXXXDo', 'oLXXWXXDo', 'oXXWWWXDo', '.oXXWXDo.', '.oXXXXDo.', '..oXXDo..', '...ooo...'],
  clover: ['..oo.oo..', '.oLXoLXo.', '.oXXoXDo.', 'oooXXXooo', 'oLXXXXXDo', '.oXDoXDo.', '..oo.oo..', '....oo...', '.....o...'],
  spike:  ['....o....', '...oLo...', 'o..oXo..o', 'oLooXooDo', '.oXXXXXo.', 'oLooXooDo', 'o..oXo..o', '...oDo...', '....o....'],
  twin:   ['ooooo....', 'oLXXDo...', 'oXoooooo.', 'oXoLXXDo.', 'oDoXooDo.', '.ooXooDo.', '..oXXXDo.', '..oDDDDo.', '..oooooo.'],
};

const EL = { ember: '#f07a2a', frost: '#45c3ee', storm: '#f2d43a', moon: '#a9a2ff', gale: '#86e3d2', venom: '#86d84a', stone: '#a8865c' };
const EL_SYM = { ember: 'flame', frost: 'snow', storm: 'bolt', moon: 'moon', gale: 'swirl', venom: 'drop', stone: 'rock' };
const STEEL = '#cfd5e6', GOLD = '#ffe066', RED = '#ff5c6c', WHITE = '#f4f6ff';

// main stat -> [symbol, color]
const BY_STAT = {
  dmg: ['blade', STEEL], kb: ['fist', STEEL], finisher: ['burst', GOLD], speed: ['feather', '#86e3d2'], range: ['arrows', STEEL],
  charge: ['hourglass', GOLD], chargeDmg: ['burst', '#ff9a3d'], crit: ['star', GOLD], bleed: ['drop', '#d8463c'], dashStrike: ['boot', GOLD],
  bigStun: ['stun', '#f2d43a'], pushRing: ['ring', WHITE], hook: ['hook', STEEL], lifeOnKill: ['heart', RED], execute: ['skull', WHITE],
  burn: ['flame', EL.ember], emberKill: ['burst', EL.ember], firePatch: ['flame', '#d8463c'],
  chill: ['snow', EL.frost], shatter: ['crack', EL.frost], deepFreeze: ['snow', '#c4f5ff'], icicles: ['shard', EL.frost],
  static: ['bolt', EL.storm], chain: ['bolt', '#fffbc2'], thunderKill: ['burst', EL.storm],
  lunar: ['moon', EL.moon], leech: ['drop', EL.moon], motes: ['star', EL.moon],
  gust: ['swirl', EL.gale], cyclone: ['swirl', '#eafffa'], haste: ['feather', EL.gale],
  poison: ['drop', EL.venom], plague: ['skull', EL.venom], corrode: ['drop', '#2f7a1f'],
  quake: ['rock', EL.stone], fissure: ['crack', EL.stone], guardOnHit: ['shield', EL.stone],
  // armor
  def: ['shield', STEEL], maxHp: ['heart', RED], dashCd: ['boot', '#86e3d2'], dashIfr: ['boot', WHITE], dashDist: ['boot', '#86e3d2'],
  cdr: ['hourglass', '#a9a2ff'], regen: ['heart', '#7dff9a'], healUp: ['heart', '#7dff9a'], dodgeHeal: ['heart', '#86e3d2'], castHeal: ['heart', '#a9a2ff'], guard: ['shield', '#cfc6e0'], dodge: ['clover', '#7dff9a'], thorns: ['spike', STEEL],
  dashZap: ['boot', EL.storm], killReset: ['moon', EL.moon], dashGust: ['swirl', EL.gale], dashQuake: ['rock', EL.stone],
  // runes
  area: ['ring', '#a9a2ff'], refund: ['hourglass', '#a9a2ff'], stagger: ['stun', '#f2d43a'], siphon: ['heart', '#c77dff'], twin: ['twin', '#a9a2ff'],
  // gear-specific
  comboSpeed: ['feather', GOLD], spinBoost: ['swirl', STEEL], lungeDist: ['boot', STEEL], knives: ['blade', GOLD], bashDmg: ['shield', '#ff9a3d'],
  parryWin: ['shield', WHITE], arc: ['arrows', GOLD], stunAll: ['stun', GOLD], aftershock: ['rock', GOLD], multi: ['arrows', GOLD],
  pierce: ['shard', STEEL], arrowSpeed: ['feather', STEEL], thrustRange: ['arrows', STEEL], altStun: ['stun', STEEL], waveBoost: ['burst', '#a9a2ff'],
  bounces: ['ring', GOLD], hoverBoost: ['swirl', GOLD], whirlDmg: ['burst', STEEL], whirlRadius: ['ring', STEEL], dashHit: ['boot', '#ff9a3d'],
  iframesUp: ['shield', GOLD], secondWind: ['heart', GOLD],
};
// stats tied to an element: ward_ember, shell_frost, attune_storm, trail_venom, extra_moon
const BY_PREFIX = { ward: 'shield', shell: 'spike', attune: 'star', trail: 'boot', extra: null };

function iconFor(stats) {
  for (const k of Object.keys(stats)) {
    if (BY_STAT[k]) return BY_STAT[k];
    const [pre, el] = k.split('_');
    if (EL[el] && pre in BY_PREFIX) return [BY_PREFIX[pre] || EL_SYM[el], EL[el]];
  }
  return ['star', WHITE];
}

const mix = (hex, t, to) => { // t: 0..1 toward `to` (0 = black, 255 = white)
  const n = parseInt(hex.slice(1), 16);
  return '#' + [16, 8, 0].map(s => Math.round(((n >> s) & 255) * (1 - t) + to * t).toString(16).padStart(2, '0')).join('');
};

const cache = {};
export function upgradeIconURL(u) {
  const [sym, col] = iconFor(u.stats || {});
  const key = sym + col;
  if (cache[key]) return cache[key];
  const img = makeSprite(SYM[sym], { X: col, L: mix(col, 0.45, 255), D: mix(col, 0.4, 0), W: '#ffffff' });
  const c = document.createElement('canvas');
  c.width = img.width * 3; c.height = img.height * 3;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  x.drawImage(img, 0, 0, c.width, c.height);
  return (cache[key] = c.toDataURL());
}
