const CACHE='lens-ai-v7-aero';
const FILES=['./','./index.html','./style.css','./app.js','./v7.js','./manifest.webmanifest','./icon.svg','./icon-180.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('lens-ai-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>clients.claim())));
// Network first so GitHub updates arrive; cache is the offline fallback.
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok){const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c))}return r}).catch(()=>caches.match(e.request)))});
