/* Cache the Postie interface only. GPS readings remain in IndexedDB.
   No external requests, query strings, or other pages on the blog are cached. */
'use strict';
const prefix='postie-round-';
const cacheName=prefix+'20261225.3';
const assets=['index.html','route-matching.js','round-map.js','walk-store.js','walking-network.js','walking-guide.js','postie.js',
  'postie.css','postie.webmanifest','marker.svg','postie-192.png','postie-512.png','sorting.js','sorting-duties.pdf',
  'scan.js','scan.css','scan-ocr.js','scan-core.js','scan-route.js'];
const scope=self.registration.scope;
const urls=new Set(assets.map(a=>new URL(a,scope).href));
// Model data are large. Cache only on first use, never wait for them
// during a normal map visit. No photos or delivery records enter CacheStorage.
const models=new Set(['runtime','wasm','tokens','detect','read','encode','decode']
  .map(name=>new URL('scan-data/'+name+'.js',scope).href));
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
  if(!urls.has(key)&&!models.has(key))return;
  e.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    // Use a single installed release for the whole shift, even on a flaky
    // connection. An updated worker takes over after the old tabs close.
    const hit=await cache.match(key);
    if(hit)return hit;
    const response=await fetch(e.request);
    if(models.has(key)&&response.ok){
      try{await cache.put(key,response.clone());}catch{/* Low storage: the current scan can still run. */}
    }
    return response;
  })());
});
