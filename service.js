/* Elfmeter-König 3D: Service Worker
   Legt das Spiel auf dem Gerät ab, damit es sofort startet und ohne Netz läuft.
   Im Hintergrund wird nach einer neuen index.html gesehen; beim nächsten Start ist sie da. */
const VORNE = 'elfmeter-koenig-3d-';
const LAGER = VORNE + 'v1';
const DATEIEN = ['index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
const adresse = d => new URL(d, self.registration.scope).href;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(LAGER).then(c => c.addAll(DATEIEN.map(adresse))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // nur eigene alte Lager löschen: andere Seiten auf derselben Adresse bleiben unberührt
  e.waitUntil(caches.keys()
    .then(l => Promise.all(l.filter(n => n.startsWith(VORNE) && n !== LAGER).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

const marke = r => r && (r.headers.get('etag') || r.headers.get('last-modified'));

// Die Seite gibt es erst kurz nach dem Aufruf: warten, bis sie Nachrichten annimmt
async function melden(id) {
  for (let i = 0; i < 40; i++) {
    const c = await self.clients.get(id);
    if (c) return c.postMessage('neue-version');
    await new Promise(r => setTimeout(r, 250));
  }
}

async function auffrischen(url, alt, seite) {
  const neu = await fetch(url, { cache: 'no-cache' });
  if (!neu.ok || neu.redirected) return neu;
  const anders = alt && marke(alt) !== marke(neu);
  if (!alt || anders) {
    await (await caches.open(LAGER)).put(url, neu.clone());
    if (anders && seite) await melden(seite);
  }
  return neu;
}

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  u.search = u.hash = '';
  const url = u.href === adresse('./') ? adresse('index.html') : u.href;
  if (!DATEIEN.some(d => adresse(d) === url)) return; // alles andere geht normal ins Netz
  e.respondWith((async () => {
    const alt = await (await caches.open(LAGER)).match(url);
    const frisch = auffrischen(url, alt, e.request.mode === 'navigate' && e.resultingClientId);
    if (!alt) return frisch;
    e.waitUntil(frisch.catch(() => {}));
    return alt;
  })());
});
