// Keeps a copy of the game in the player's browser, so opening it again doesn't download (or ask about) every file.
// files.json (made by tools/build.sh) lists every file with its fingerprint. Each time the page opens, that one small list
// is fetched fresh: files whose fingerprint is the same come from the copy, changed ones are downloaded. So a new version
// shows up on the very next reload, and never half of one version and half of another.
// If anything here goes wrong, files simply come from the website like before.
const FILES = 'moonstone-files', ROOT = new URL('./', self.location).href, LIST = ROOT + 'files.json';
// other websites' files that never change (their address has the version in it)
const FIXED = /^https:\/\/(unpkg\.com\/peerjs@[\d.]+\/|www\.gstatic\.com\/firebasejs\/[\d.]+\/|fonts\.gstatic\.com\/)/, FONT = 'https://fonts.googleapis.com/css2';
let list = null; // file -> fingerprint, for the version being played

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

const box = () => caches.open(FILES);
const keyOf = (path, print) => ROOT + path + '?v=' + print;
async function saved() { const r = await (await box()).match(LIST); return r ? r.json() : null; }
async function freshList() {
  const r = await fetch(LIST + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error('list ' + r.status);
  return r.json();
}
async function use(l) {
  list = l; const b = await box();
  await b.put(LIST, new Response(JSON.stringify(l), { headers: { 'Content-Type': 'application/json' } }));
}
async function tidy() { // forget old versions' files
  const b = await box(), keep = new Set(Object.entries(list).map(([p, h]) => keyOf(p, h)));
  for (const q of await b.keys()) if (q.url.startsWith(ROOT) && q.url !== LIST && !keep.has(q.url)) await b.delete(q);
}
// The page is opening: which version is the newest? (No answer in 3 seconds, or offline: play the one we have.)
async function newest() {
  const old = list || await saved().catch(() => null), get = freshList();
  const l = await (old ? Promise.race([get, new Promise(r => setTimeout(r, 3000))]) : get).catch(() => null);
  if (l) await use(l); else if (old) list = old; else throw new Error('no list');
}
// The fingerprint git gives a file, so a wrong or cut-off download is never kept.
async function right(res, print) {
  const d = new Uint8Array(await res.arrayBuffer()), head = new TextEncoder().encode(`blob ${d.length}\0`), all = new Uint8Array(head.length + d.length);
  all.set(head); all.set(d, head.length);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', all))].map(v => v.toString(16).padStart(2, '0')).join('') === print;
}
async function keep(path, print, res) { const copy = res.clone(); if (await right(res, print)) { await (await box()).put(keyOf(path, print), copy); return true; } return false; }

async function file(e, path) {
  list ??= await saved() || (await use(await freshList()), list);
  const print = list[path]; if (!print) return fetch(e.request);
  const hit = await (await box()).match(keyOf(path, print)); if (hit) return hit;
  const res = await fetch(keyOf(path, print)); if (!res.ok) return fetch(e.request);
  e.waitUntil(keep(path, print, res.clone()).catch(() => {}));
  return res;
}
async function fixed(e, url) {
  const b = await box(), hit = await b.match(url), get = async () => { const r = await fetch(url, { mode: 'cors', credentials: 'omit' }); if (r.ok) await b.put(url, r.clone()); return r; };
  if (!hit) return get();
  if (url.startsWith(FONT)) e.waitUntil(get().catch(() => {}));
  return hit;
}

self.addEventListener('fetch', e => {
  const q = e.request, url = q.url.split('#')[0]; if (q.method !== 'GET') return;
  const orNet = p => p.catch(() => fetch(q));
  if (FIXED.test(url) || url.startsWith(FONT)) { e.respondWith(orNet(fixed(e, url))); return; }
  if (!url.startsWith(ROOT)) return;
  const path = decodeURIComponent(url.slice(ROOT.length));
  if (q.mode === 'navigate') {
    if (path.split('?')[0] && path.split('?')[0] !== 'index.html') return;
    e.respondWith(orNet(newest().then(() => file(e, 'index.html')))); return;
  }
  if (path.includes('?') || path === 'files.json') return;
  e.respondWith(orNet(file(e, path)));
});

// The first visit loads the ordinary way. Once the game is up, the page asks for the rest to be put away for next time.
self.addEventListener('message', e => { if (e.data === 'fill') e.waitUntil(fill().catch(() => {})); });
let filling = false;
async function fill() {
  if (filling) return; filling = true;
  try {
    if (!list) { const l = await saved(); if (l) list = l; else await use(await freshList()); }
    const b = await box(), todo = Object.entries(list).filter(([p]) => !p.endsWith('.mp3')); // (songs are kept as they're played)
    const one = async () => { for (let t; (t = todo.shift());) { const [p, h] = t; try {
      if (await b.match(keyOf(p, h))) continue;
      const r = await fetch(ROOT + p); if (r.ok && await keep(p, h, r)) continue; // (straight from the browser's memory of this visit)
      const n = await fetch(keyOf(p, h)); if (n.ok) await keep(p, h, n);
    } catch { /* next time */ } } };
    await Promise.all([one(), one(), one(), one()]); await tidy();
  } finally { filling = false; }
}
