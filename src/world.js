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
// Is the world pixel (x, y) blocked? ghost = only real walls and locked doors count.
export function solidAt(x, y, ghost = false) {
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  const L = G.level;
  if (L && L.locked.has(ty * L.cols + tx)) return true;
  const t = tileAt(tx, ty);
  return t === T.WALL || (t === T.OBST && !ghost);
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
  const step = sp * dt, a0 = Math.atan2(ny, nx);
  const tries = [0, e.strafe * 0.8, -e.strafe * 0.8, e.strafe * 1.5, -e.strafe * 1.5];
  for (const da of tries) {
    const a = a0 + da, x = e.x + Math.cos(a) * step, y = e.y + Math.sin(a) * step;
    if (free(x, y, e.r, ghost)) { e.x = x; e.y = y; return da !== 0; }
  }
  return true;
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
