/* مكتب مشواري — service worker */
self.addEventListener('install', function(e){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil(self.clients.claim()); });
/* شبكة أولاً — الصفحات محتاجة داتا لايف */
self.addEventListener('fetch', function(e){
  if(e.request.method!=='GET') return;
  e.respondWith(fetch(e.request).catch(function(){ return caches.match(e.request); }));
});
/* جاهز لإشعارات الويب لاحقًا */
self.addEventListener('push', function(e){
  var d={};
  try{ d=e.data?e.data.json():{}; }catch(_){ d={body:e.data&&e.data.text()}; }
  e.waitUntil(self.registration.showNotification(d.title||'أوردر جديد في مكتب مشواري', {
    body: d.body||'افتح اللوحة عشان تشوف الأوردر',
    icon: '/ops/icon-192.png',
    badge: '/ops/icon-192.png',
    tag: d.tag||'ds-order',
    renotify: true,
    vibrate: [120,60,120],
    data: { url: d.url||'/ops/office.html' }
  }));
});
self.addEventListener('notificationclick', function(e){
  e.notification.close();
  var url=(e.notification.data&&e.notification.data.url)||'/ops/office.html';
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(list){
    var path=url.split('?')[0];
    for(var i=0;i<list.length;i++){ if(list[i].url.indexOf(path)>=0){ return list[i].focus(); } }
    return self.clients.openWindow(url);
  }));
});
