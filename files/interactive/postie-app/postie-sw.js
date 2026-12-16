/* Cache the Postie interface only. GPS readings remain in IndexedDB.
   No external requests, query strings, or other pages on the blog are cached. */
'use strict';
const prefix='postie-round-';
const cacheName=prefix+'20261216.1';
const assets=['index.html','route-matching.js','round-map.js','walk-store.js','walking-network.js','walking-guide.js','postie.js',
  'postie.css','postie.webmanifest','marker.svg','postie-192.png','postie-512.png'];
const scope=self.registration.scope;
const urls=new Set(assets.map(a=>new URL(a,scope).href));
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await cache.addAll([...urls].map(url=>new Request(url,{cache:'reload'})));
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  const all=await caches.keys();
  await Promise.all(all.filter(k=>k.startsWith(prefix)&&k!==cacheName).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const url=new URL(e.request.url);url.hash='';
  const key=url.href===scope?scope+'index.html':url.href;
  if(!urls.has(key))return;
  e.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    // Prefer the published version online. Use the stored copy when a link drops.
    try {
      const res=await fetch(e.request);
      if(res.ok && !res.redirected)return res;
      return await cache.match(key)||res;
    }catch(err){
      const saved=await cache.match(key);
      if(saved)return saved;
      throw err;
    }
  })());
});
