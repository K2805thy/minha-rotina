// Service worker do "Minha rotina": funciona sem internet e recebe notificações.
const VERSAO = 'rotina-v7';
const ARQUIVOS = ['./', './index.html', './config.js', './afirmacoes.js', './planner.js', './planner.css', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/favicon.png', './icons/badge-96.png', './icons/logo.svg'];
const abs = p => new URL(p, self.registration.scope).href;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Arquivos do próprio app: tenta a internet primeiro (para pegar atualizações) e usa a cópia se estiver sem rede.
  if (url.origin === location.origin) {
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(VERSAO).then(x => x.put(req, c)); return r; })
      .catch(() => caches.match(req).then(r => r || caches.match('./index.html'))));
    return;
  }
  // Biblioteca do Supabase e fontes: usa a cópia guardada e atualiza por trás.
  if (url.hostname === 'cdn.jsdelivr.net' || url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com')) {
    e.respondWith(caches.open(VERSAO).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
  }
  // Chamadas ao banco (supabase.co) não passam pelo cache.
});
// Recebe o aviso e SEMPRE mostra uma notificação com o texto (se algo falhar, mostra o mínimo).
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { try { d = { body: e.data ? e.data.text() : '' }; } catch (__) { d = {}; } }
  const title = String(d.title || 'Minha rotina');
  const opts = { body: String(d.body || ''), icon: abs('icons/icon-192.png'), badge: abs('icons/badge-96.png'),
    lang: 'pt-BR', data: { url: abs('./') } };
  if (d.tag) { opts.tag = String(d.tag); opts.renotify = true; }
  e.waitUntil(self.registration.showNotification(title, opts)
    .catch(() => self.registration.showNotification(title, { body: opts.body })));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if ('focus' in c) return c.focus(); }
    return self.clients.openWindow(abs('./'));
  }));
});
