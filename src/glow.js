// A soft round glow that fades out into nothing, with no edge to see. Used by plants, crystals, candles and lamps.
const made = new Map();
export function softGlow(ctx, x, y, r, col, a) { // r: about how far it reaches while you can still make it out
  let c = made.get(col);
  if (!c) {
    if (made.size > 60) made.clear(); c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'), q = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    const [R, G, B] = [1, 3, 5].map(i => parseInt((col.length === 4 ? '#' + [...col.slice(1)].map(v => v + v).join('') : col).slice(i, i + 2), 16));
    for (let i = 0; i <= 12; i++) { const k = i / 12; q.addColorStop(k, `rgba(${R},${G},${B},${Math.pow(1 - k, 2.2).toFixed(3)})`); } // (falls away quickly at first, then very gently)
    g.fillStyle = q; g.fillRect(0, 0, 96, 96); made.set(col, c);
  }
  const a0 = ctx.globalAlpha, s = ctx.imageSmoothingEnabled, R = r * 1.9; ctx.globalAlpha = Math.min(1, a0 * a * 1.5); ctx.imageSmoothingEnabled = true; ctx.drawImage(c, x - R, y - R, R * 2, R * 2); ctx.globalAlpha = a0; ctx.imageSmoothingEnabled = s;
}
