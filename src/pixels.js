// Reading the dots of a picture that lives on the graphics card makes the whole game wait (20 ms or more, every time).
// So each painted sheet also keeps a copy in ordinary memory, and every picture cut from it remembers where it came from.
export function readable(img) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); return x;
}
export const cutFrom = (c, sheet, x, y) => { c._cell = [sheet, x, y]; return c; };
export const sameDots = (src, c) => { c._cell = src._cell; c._dots = src._dots; return c; }; // (a tinted copy has the same shape)
export function pixels(c) { // the picture's dots, 4 numbers each
  if (c._dots) return c._dots;
  if (c._cell) { const [s, x, y] = c._cell; return s.getImageData(x, y, c.width, c.height).data; }
  if (c.getContext) return c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  return readable(c).getImageData(0, 0, c.width, c.height).data;
}
