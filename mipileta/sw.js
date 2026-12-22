// Mi pileta: notificaciones y caché de imágenes (el html, css y js siempre se piden nuevos)
var FOTOS = 'mp-fotos-v2', IMGS = 'mp-img-v1';
self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil(caches.keys().then(function(ks){ return Promise.all(ks.filter(function(k){ return k === 'mp-fotos-v1'; }).map(function(k){ return caches.delete(k); })); }).then(function(){ return self.clients.claim(); })); });

// Fotos de Supabase (pileta, limpiezas, historias): cada archivo tiene su nombre único y no cambia,
// así que se guardan por su ruta (sin el token de la firma) y la próxima vez salen del celular al instante.
// Stickers e imágenes de la app: se muestran del celular y se actualizan en segundo plano.
self.addEventListener('fetch', function(e){
  var r = e.request; if(r.method !== 'GET') return;
  var u = new URL(r.url);
  if(/\/storage\/v1\/object\/(sign|public)\//.test(u.pathname)){
    var clave = u.origin + u.pathname;
    e.respondWith(caches.open(FOTOS).then(function(c){
      return c.match(clave).then(function(hit){
        if(hit) return hit;
        // siempre con CORS, así la app también puede dibujar la foto (por ejemplo, en la imagen para compartir)
        return fetch(r.url, { mode: 'cors', credentials: 'omit' }).then(function(res){ if(res.ok) c.put(clave, res.clone()); return res; });
      });
    }));
    return;
  }
  if(u.origin === self.location.origin && /\/img\//.test(u.pathname)){
    e.respondWith(caches.open(IMGS).then(function(c){
      return c.match(r, { ignoreSearch: true }).then(function(hit){
        var red = fetch(r).then(function(res){ if(res.ok) c.put(r, res.clone()); return res; }).catch(function(){ return hit; });
        return hit || red;
      });
    }));
  }
});

self.addEventListener('push', function(e){
  var d = {}; try { d = e.data ? e.data.json() : {}; } catch(x){ d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'José Carrizo', {
    body: d.body || '', icon: 'img/icono-192.png', badge: 'img/icono-192.png', tag: d.tag || undefined,
    renotify: !!d.tag, vibrate: [200, 100, 200], data: { url: d.url || './' }
  }));
});
self.addEventListener('notificationclick', function(e){
  e.notification.close();
  var url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(cs){
    for(var i = 0; i < cs.length; i++){ if(cs[i].url.indexOf(self.registration.scope) === 0 && 'focus' in cs[i]){ cs[i].navigate(url).catch(function(){}); return cs[i].focus(); } }
    return self.clients.openWindow(url);
  }));
});
