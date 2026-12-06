const PREFIX='404-echoes:'+self.registration.scope+':';
const CACHE=PREFIX+'0.8.8';
const HOME=new URL('./index.html',self.registration.scope).href;
const FILES=['./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./playtest.html'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const r=event.request;if(r.method!=='GET'||!r.url.startsWith(self.registration.scope))return;
 if(r.mode==='navigate'){event.respondWith(fetch(r).then(async res=>{if(res.ok&&(new URL(r.url).pathname===new URL(self.registration.scope).pathname||new URL(r.url).pathname===new URL(HOME).pathname)){const c=await caches.open(CACHE);await c.put(HOME,res.clone());}return res;}).catch(async()=>{const c=await caches.open(CACHE);return (await c.match(r))||(new URL(r.url).pathname===new URL(self.registration.scope).pathname?await c.match(HOME):undefined)||Response.error()}));return;}
 event.respondWith(caches.open(CACHE).then(async c=>(await c.match(r))||fetch(r)));
});