// Mi pileta: solo notificaciones (no guarda nada en caché, así siempre ves la última versión)
self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil(self.clients.claim()); });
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
