// Who touches whom. Every monster's body is measured from its painting (art.js), so what you see is what you hit.
//   BODY[kind] = [half its width, its height] in pixels, without thin bits (antlers, tails, swords, wing tips).
//   groundGap = how far a spot on the floor is from its feet (a wide monster has a wide stance). 0 or less = touching.
//   hitGap = the same for something in the air at height z: it also counts if it's over the body on screen.
// Monsters without a line here (crates, shadows, sparring knights) use their own r and h.
const BODY = {
  archer: [10, 27], banshee: [10, 29], bat: [10, 17], boughshot: [12, 27], bramling: [9, 20], briarwitch: [21, 78], brute: [18, 38], bulwark: [11, 27],
  bushling: [11, 24], delver: [11, 29], dryad: [9, 28], elderstag: [32, 78], gargoyle: [18, 34], gemcutter: [29, 62], geode: [12, 27], geomancer: [11, 26],
  ghost: [10, 26], glimspider: [13, 24], glintmoth: [12, 26], gloomcap: [10, 27], golem: [38, 72], heartroot: [9, 32], heartwood: [42, 108], hound: [32, 48],
  imp: [11, 24], lurker: [12, 24], matriarch: [38, 74], mite: [9, 15], mosshulk: [18, 40], nightowl: [14, 24], priest: [10, 28], prismheart: [27, 68],
  prismknight: [14, 39], rat: [9, 15], revenant: [13, 42], sapling: [10, 28], sentinel: [16, 41], shardling: [9, 16], skeleton: [10, 29], slime: [9, 16],
  sower: [9, 27], spitter: [9, 24], stagknight: [13, 42], thrall: [17, 41], warden: [19, 55], wisp: [10, 25], wraith: [11, 29],
};
export const bodyTall = kind => BODY[kind]?.[1];
const big = e => (e.elite ? 1.5 : 1); // (elites are drawn half as big again)
export const halfW = e => (BODY[e.kind] ? BODY[e.kind][0] * big(e) : e.r);
export const stance = e => Math.max(e.r, halfW(e) * 0.7); // half the width of its feet on the floor
export const nearX = (e, x) => { const s = stance(e) - e.r; return Math.max(e.x - s, Math.min(e.x + s, x)); };
export const groundGap = (e, x, y) => Math.hypot(x - nearX(e, x), y - e.y) - e.r;
// distance from a point ON SCREEN to its body
export function bodyGap(e, x, y) {
  const w = halfW(e), b = e.y - (e.z || 0), t = b - (BODY[e.kind] ? BODY[e.kind][1] * big(e) : e.h);
  return Math.hypot(Math.max(0, Math.abs(x - e.x) - w), Math.max(0, t - y, y - b));
}
export const hitGap = (e, x, y, z = 10) => Math.min(groundGap(e, x, y), bodyGap(e, x, y - z));
// A swing from (cx, cy) on screen, standing at (x, y) on the floor: does it reach the body? Returns the angle it's hit at, or null.
// (depth: you can't stand far behind something tall and slap the top of its head)
export function swingHits(e, x, y, cx, cy, a, range, arc) {
  if (groundGap(e, x, y) > range + 16) return null;
  const w = halfW(e), b = e.y - (e.z || 0), t = b - (BODY[e.kind] ? BODY[e.kind][1] * big(e) : e.h), fit = (px, py) => [Math.max(e.x - w, Math.min(e.x + w, px)), Math.max(t, Math.min(b, py))];
  const reach = Math.min(range, Math.hypot(e.x - cx, (t + b) / 2 - cy));
  for (const [px, py] of [fit(cx, cy), fit(cx + Math.cos(a) * reach, cy + Math.sin(a) * reach)]) {
    const d = Math.hypot(px - cx, py - cy); if (d > range) continue;
    const an = Math.atan2(py - cy, px - cx), off = Math.abs(Math.atan2(Math.sin(an - a), Math.cos(an - a)));
    if (d <= 6 || arc >= Math.PI || off <= arc) return d <= 6 ? a : an;
  }
  return null;
}
// ---- monsters hitting knights: the same flattened shapes as the red warnings on the floor
export const SQ = 0.62, ARC = 0.8; // how flat circles and sword arcs are drawn
export const oval = (k, x, y, sq = SQ) => Math.hypot(k.x - x, (k.y - y) / sq);
export const inArc = (k, x, y, a, half, R, sq = ARC) => { const b = Math.atan2((k.y - y) / sq, k.x - x) - a; return oval(k, x, y, sq) < R && Math.abs(Math.atan2(Math.sin(b), Math.cos(b))) < half; };
// How wide the path of a charging body is (wider when it runs up or down the screen): for the warning lane.
export const laneW = (e, dir) => Math.round(2 * (e.r + (stance(e) - e.r) * Math.abs(dir?.y || 0)) + 8);
export const touching = (e, k, more = 0) => groundGap(e, k.x, k.y) < 6 + more;
