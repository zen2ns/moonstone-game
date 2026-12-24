// Every bow and crossbow shoots its own kind of arrow: how it looks, the trail it leaves, and (for the better
// bows) what it does when it hits. The hit bursts themselves are in signature.js (arrowHit), next to the
// other weapon specials.
//
//   bow            a plain wooden arrow
//   longbow        a long arrow that hits harder the farther it flies (up to +50%)
//   frost_bow      an ice-crystal arrow that shatters into a small frost burst
//   arbalest       a thick iron bolt that staggers what it hits
//   moonbow        a crescent-headed arrow trailing stars, with a moon pulse on every hit
//   storm_repeater a crackling lightning bolt that arcs to a second monster
//   heavenpiercer  an arrow of light that explodes into light when it hits
import { G, rand } from './state.js';
import { OUT, CRYSTALS } from './sprites.js';
import { fxLoop, itemAt } from './fx_art.js';
import { drawTurned, bake } from './turn.js';

// trail: the color of the little trail it leaves; streak: a longer streak of light behind it
export const ARROW = {
  longbow:        { shaft: '#b08850', head: '#e4e8f0', fletch: '#5fa83a', L: 13, trail: '#ffffff' },
  frost_bow:      { shaft: '#7fa8c8', head: 'ice', fletch: '#bff0ff', L: 11, trail: '#bff0ff', flake: '#ffffff' },
  arbalest:       { shaft: '#4a5068', head: '#eef1f8', fletch: '#8a5424', L: 10, thick: true, trail: '#c8ccd8' },
  briar_bow:      { shaft: '#7a5a3c', head: '#c4ff8a', fletch: '#f0708c', L: 12, trail: '#8ac068', flake: '#ffdce4' },
  moonbow:        { shaft: '#b9b2ff', head: 'crescent', fletch: '#7d74c8', L: 12, trail: '#b9b2ff', flake: '#f1efff' },
  storm_repeater: { zap: true, L: 11, trail: '#f2d43a', flake: '#ffffff' },
  heavenpiercer:  { shaft: '#fff3c4', head: '#ffffff', fletch: '#e0b84a', L: 15, glow: '#ffe9a0', trail: '#fff3c4', flake: '#ffe066', streak: true },
};
export const arrowLook = b => ARROW[b.look];

// damage when it hits (the Longbow: farther = harder)
export function arrowDmg(b) {
  if (b.look === 'longbow' && b.x0 != null) return Math.round(b.dmg * (1 + Math.min(0.5, Math.hypot(b.x - b.x0, b.y - b.y0) / 360)));
  return b.dmg;
}
export const arrowStun = b => (b.look === 'arbalest' ? (b.power ? 0.5 : 0.25) : 0);

// extra trail, each frame it flies
export function arrowTrail(b) {
  const A = ARROW[b.look]; if (!A) return;
  if (A.flake && Math.random() < 0.35) G.particles.push({ x: b.x + rand(-2, 2), y: b.y + rand(-2, 2), z: b.z + rand(-2, 2), vx: rand(-10, 10), vy: rand(-10, 10), vz: rand(0, 15), grav: 0, life: 0.35, max: 0.35, color: A.flake, size: 1 });
  if (A.streak) for (let i = 1; i <= 2; i++) G.particles.push({ x: b.x - b.vx * 0.012 * i, y: b.y - b.vy * 0.012 * i, z: b.z, vx: 0, vy: 0, vz: 0, grav: 0, life: 0.22, max: 0.22, color: i === 1 ? '#ffffff' : A.trail, size: 1 });
}

// draw it (the canvas is already turned to point along its flight)
export function drawArrow(ctx, b) {
  const A = ARROW[b.look]; if (!A) return false;
  const L = (A.L || 10) + (b.power ? 4 : 0), h = L / 2;
  if (A.zap && fxLoop(ctx, 'bolt2', '#f2d43a', h + 2, 0, { s: b.power ? 0.85 : 0.6, fps: 22 })) return true;
  if (b.look === 'frost_bow' && fxLoop(ctx, 'icelance', '#6fd0f4', h + 3, 0, { s: b.power ? 0.55 : 0.4, fps: 18 })) return true;
  if (b.look === 'moonbow' && fxLoop(ctx, 'smoketrail', '#b9b2ff', 0, 0, { s: 0.45, fps: 20 })) itemAt(ctx, 'moonorb', h, 0, { turn: true });
  if (b.look === 'heavenpiercer' && fxLoop(ctx, 'bolt2', { dark: '#c98a1a', mid: '#ffe066', light: '#fffbe0' }, h + 5, 0, { s: b.power ? 1.1 : 0.9, fps: 20 })) return true;
  if (A.zap) { // a jagged bolt of lightning
    const pts = [[-h - 2, 0], [-h / 2, -1], [0, 1], [h / 2, -1], [h + 2, 0]];
    for (const [col, w] of [[OUT, 3], ['#f2d43a', 2], ['#ffffff', 1]]) {
      ctx.fillStyle = col;
      for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], n = Math.max(1, Math.abs(x1 - x0)); for (let s = 0; s <= n; s++) ctx.fillRect(Math.round(x0 + (x1 - x0) * s / n - w / 2), Math.round(y0 + (y1 - y0) * s / n - w / 2), w, w); }
    }
    if ((G.t * 30 | 0) % 2) { ctx.fillStyle = '#ffffff'; ctx.fillRect(h + 1, -2, 1, 1); ctx.fillRect(-h, 2, 1, 1); }
    return true;
  }
  const th = A.thick ? 2 : 1;
  if (A.glow) { ctx.globalAlpha = 0.35 + 0.15 * Math.sin(G.t * 20); ctx.fillStyle = A.glow; ctx.fillRect(-h - 2, -2, L + 6, 5); ctx.globalAlpha = 1; }
  drawTurned(ctx, bake('arrow' + b.look + L, 40, 14, 20, 6, ctx => {
  ctx.fillStyle = OUT; ctx.fillRect(-h - 1, -1, L + 4, th + 2);                       // outline
  ctx.fillStyle = A.shaft; ctx.fillRect(-h, 0, L, th);                                // shaft
  if (A.head === 'ice') { ctx.fillStyle = OUT; ctx.fillRect(h, -2, 4, 5); ctx.fillStyle = '#8fe3ff'; ctx.fillRect(h, -1, 3, 3); ctx.fillStyle = '#ffffff'; ctx.fillRect(h + 1, 0, 2, 1); ctx.fillRect(h + 3, 0, 1, 1); }
  else if (A.head === 'crescent') { ctx.fillStyle = OUT; ctx.fillRect(h, -3, 3, 7); ctx.fillStyle = '#f1efff'; ctx.fillRect(h + 1, -2, 1, 5); ctx.fillRect(h, -2, 1, 1); ctx.fillRect(h, 2, 1, 1); ctx.fillRect(h + 2, 0, 1, 1); }
  else { ctx.fillStyle = A.head; ctx.fillRect(h, -1, 2, th + 2); ctx.fillRect(h + 2, 0, 1, th); }
  ctx.fillStyle = A.fletch; ctx.fillRect(-h - 1, -1, 2, 1); ctx.fillRect(-h - 1, th, 2, 1);
  if (A.thick) { ctx.fillStyle = '#8d93a8'; ctx.fillRect(-h + 2, 0, L - 4, 1); }   // a highlight along the iron
  }), 20, 6);
  return true;
}
