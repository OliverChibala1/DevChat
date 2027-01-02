// Never cache authenticated API requests, audio recordings, or profile photos.
const CACHE='devchat-shell-v12';
const files=['/','/app.js','/style.css','/icon-192.png','/icon-512.png','/maskable-192.png','/maskable-512.png','/favicon.png','/manifest.webmanifest'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(files)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('devchat-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||!files.includes(u.pathname))return;
 e.respondWith(fetch(e.request).then(response=>{if(response.ok){const copy=response.clone();e.waitUntil(caches.open(CACHE).then(cache=>cache.put(u.pathname,copy)))}return response}).catch(async()=>{const cached=await caches.match(u.pathname);return cached||new Response('DevChat is offline. Reconnect to use your account.',{status:503})}));
});

// Generic notification only: no private content is sent to the push provider.
self.addEventListener('push',event=>{event.waitUntil(self.registration.showNotification('DevChat',{body:'New activity. Tap to open DevChat.',icon:'/icon-192.png',badge:'/icon-192.png',tag:'devchat-update',renotify:true,data:{url:'/'}}))});
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil((async()=>{for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true})){if(new URL(client.url).origin===self.location.origin){await client.focus();client.postMessage({type:'check-inbox'});return}}await self.clients.openWindow('/')})())});
