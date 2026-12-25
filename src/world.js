// The tile world: what's solid, moving things without walking through walls, and simple steering.
// The dungeon (room.js) fills G.level.tiles; everything that moves goes through here.

import { G, ROOM } from './state.js';

export const TILE = 16;
// tile kinds
export const T = { WALL: 0, FLOOR: 1, OBST: 2 }; // OBST = pillars, tombs... (solid, but ghosts float through)

export function tileAt(tx, ty) {
  const L = G.level;
  if (!L || tx < 0 || ty < 0 || tx >= L.cols || ty >= L.rows) return T.WALL;
  return L.tiles[ty * L.cols + tx];
}
// The stone rings of the portals: solid at the foot, like a pillar (once they have risen).
let gates = [], gatesOf = null, gatesN = 0, through = false;
function gateAt(x, y) {
  const A = G.level?.things; if (!A || through) return false;
  if (A !== gatesOf || A.length !== gatesN) { gatesOf = A; gatesN = A.length; gates = A.filter(t => t.kind === 'portal'); }
  for (const t of gates) if ((t.t || 0) > 0.6 && Math.abs(x - t.x) < 21 && y > t.y - 9 && y < t.y + 3) return true;
  return false;
}
const inGate = (x, y, r) => { const h = Math.max(2, r * 0.5); return [-r, 0, r].some(a => gateAt(x + a, y - h) || gateAt(x + a, y + h)); };
// Is the world pixel (x, y) blocked? ghost = only real walls and locked doors count.
export function solidAt(x, y, ghost = false) {
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  const L = G.level;
  if (L && L.locked.has(ty * L.cols + tx)) return true;
  const t = tileAt(tx, ty);
  return t === T.WALL || (t === T.OBST && !ghost) || (!ghost && gateAt(x, y));
}
// Can a body (feet box: r wide each side, r/2 tall each side) stand at (x, y)?
export function free(x, y, r, ghost = false) {
  const hy = Math.max(2, r * 0.5);
  return !(solidAt(x - r, y - hy, ghost) || solidAt(x + r, y - hy, ghost) || solidAt(x - r, y + hy, ghost) || solidAt(x + r, y + hy, ghost)
    || solidAt(x, y - hy, ghost) || solidAt(x, y + hy, ghost));
}
// e moved from (ox, oy) to (e.x, e.y): undo whatever part of the move goes into a wall, sliding along it.
// Returns true if something blocked the move.
export function slide(e, ox, oy, r, ghost = false) {
  if (!G.level) return false;
  if (!through && !ghost && inGate(ox, oy, r)) { through = true; try { return slide(e, ox, oy, r, ghost); } finally { through = false; } } // (a portal rose right where you stand: walk out of it)
  const nx = e.x, ny = e.y;
  let blocked = false;
  // x first
  e.x = nx; e.y = oy;
  if (!free(e.x, e.y, r, ghost)) { blocked = true; e.x = edge(ox, nx, x => free(x, oy, r, ghost)); }
  e.y = ny;
  if (!free(e.x, e.y, r, ghost)) { blocked = true; e.y = edge(oy, ny, y => free(e.x, y, r, ghost)); }
  if (!free(e.x, e.y, r, ghost)) { e.x = ox; e.y = oy; } // still stuck (e.g. a door shut on you): stay put
  return blocked;
}
// Get as close to b as possible from a (a is known to be free).
function edge(a, b, ok) {
  if (!ok(a)) return a;
  let lo = a, hi = b;
  for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
  return lo;
}
// Walk toward (nx, ny) at speed sp; if a pillar is in the way, try angled directions to get around it.
export function steer(e, nx, ny, sp, dt, ghost = false) {
  if (!through && !ghost && inGate(e.x, e.y, e.r)) { through = true; try { return steer(e, nx, ny, sp, dt, ghost); } finally { through = false; } }
  const step = sp * dt, a0 = Math.atan2(ny, nx);
  const tries = [0, e.strafe * 0.8, -e.strafe * 0.8, e.strafe * 1.5, -e.strafe * 1.5];
  for (const da of tries) {
    const a = a0 + da, x = e.x + Math.cos(a) * step, y = e.y + Math.sin(a) * step;
    if (free(x, y, e.r, ghost)) { e.x = x; e.y = y; return da !== 0; }
  }
  return true;
}
// Finding the way around rock (big rooms and caves): how many steps every tile is from the tile a knight stands on.
// Worked out once per tile a knight steps on, only inside that room, and shared by every monster hunting them.
const fields = new Map();
function field(px, py) {
  const L = G.level, tx = Math.floor(px / TILE), ty = Math.floor(py / TILE), k = ty * L.cols + tx;
  if (fields.L !== L || fields.size > 12) { fields.clear(); fields.L = L; }
  let f = fields.get(k); if (f) return f;
  const z = zoneAt(px, py), m = new Map([[k, 0]]), q = [k]; fields.set(k, m);
  if (z) for (let i = 0; i < q.length; i++) {
    const c = q[i], x = c % L.cols, y = (c - x) / L.cols, d = m.get(c) + 1;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const n = ny * L.cols + nx; if (nx >= z.x0 && nx <= z.x1 && ny >= z.y0 && ny <= z.y1 && !m.has(n) && L.tiles[n] === T.FLOOR) { m.set(n, d); q.push(n); } }
  }
  return m;
}
export const forgetPaths = () => fields.clear(); // (the walls changed: living roots)
export const reachable = (x, y, px, py) => field(px, py).has(Math.floor(y / TILE) * G.level.cols + Math.floor(x / TILE));
// Which way to walk from (x, y) to get to (px, py): a direction, or null if the way is clear (or there isn't one).
export function wayAround(x, y, px, py, fly) {
  const z = zoneAt(x, y); if (!z || !(z.big || z.cave || z.type === 'combat') || clearLine(x, y, px, py, fly)) return null;
  const L = G.level, f = field(px, py); let tx = Math.floor(x / TILE), ty = Math.floor(y / TILE), d = f.get(ty * L.cols + tx) ?? 1e9;
  const D = (a, b) => f.get(b * L.cols + a) ?? 1e9;
  for (let step = 0; step < 2; step++) { // look two tiles ahead, so they cut corners a little
    let best = null;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const n = D(tx + dx, ty + dy); if (n >= d || (dx && dy && (D(tx + dx, ty) > 1e8 || D(tx, ty + dy) > 1e8))) continue;
      if (!best || n < best[2]) best = [tx + dx, ty + dy, n];
    }
    if (!best || (step && !clearLine(x, y, best[0] * TILE + 8, best[1] * TILE + 8, fly))) break;
    [tx, ty, d] = best;
  }
  if (d > 1e8) return null;
  const vx = tx * TILE + 8 - x, vy = ty * TILE + 8 - y, l = Math.hypot(vx, vy) || 1;
  return { x: vx / l, y: vy / l };
}
// Straight line between two points with nothing solid in the way (for line of sight / spawn checks).
export function clearLine(ax, ay, bx, by, ghost = false) {
  const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / 6);
  for (let i = 1; i < n; i++) if (solidAt(ax + (bx - ax) * i / n, ay + (by - ay) * i / n, ghost)) return false;
  return true;
}

// The room or hallway the point is in (null outside everything).
export function zoneAt(x, y) {
  const L = G.level; if (!L) return null;
  const tx = x / TILE, ty = y / TILE;
  for (const z of L.zones) if (tx >= z.x0 && tx < z.x1 + 1 && ty >= z.y0 && ty < z.y1 + 1) return z;
  return null;
}
// Keep ROOM (used by spells and projectiles for "inside the arena") pointing at the area you're in.
export function updateArena() {
  const p = G.player, z = p && zoneAt(p.x, p.y);
  if (!z) return;
  ROOM.x0 = z.x0 * TILE + 4; ROOM.x1 = (z.x1 + 1) * TILE - 4;
  ROOM.y0 = z.y0 * TILE + 4; ROOM.y1 = (z.y1 + 1) * TILE - 2;
}
