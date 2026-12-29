// Every painted picture is loaded through here. The old hand-coded art used to stand in for a picture that hadn't arrived
// yet (or that failed to), so it could flash up, or stay, anywhere. Now a failed picture is asked for again until it
// comes, and main.js lets nobody into the game before picturesReady().
// Players get the .webp copies (tools/build.sh makes them: the same dots, half the size). On your own computer it's the .png
// itself, so a picture you've just changed shows right away. (?webp in the address: use the copies there too.)
const at = src => /^(localhost|127\.)/.test(location.hostname) && !location.search.includes('webp') ? src : src.replace(/\.png$/, '.webp');
const jobs = []; let left = 0;
const rest = ms => new Promise(r => setTimeout(r, ms));
async function get(src) {
  for (let n = 0; ; n++) {
    const img = new Image(); img.src = n ? `${at(src)}?again=${n}` : at(src); // (a new address, so a broken copy isn't handed back)
    if (await new Promise(r => { img.onload = () => r(true); img.onerror = () => r(false); })) { try { await img.decode(); } catch { /* it's unpacked when it's first drawn instead */ } return img; } // (decode: unpacked on the side, so the game isn't held up)
    await rest(Math.min(8000, 400 * 2 ** n));
  }
}
// use(img) runs once, as soon as it's there. extra: nice to have (the title's scenery), the game doesn't wait for it.
export function picture(src, use, extra = false) {
  if (!extra) left++;
  const job = get(src).then(img => { try { use(img); } finally { if (!extra) left--; } });
  if (!extra) jobs.push(job);
}
export const picturesReady = () => Promise.all(jobs);
export const picturesLeft = () => left;
