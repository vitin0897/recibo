const V='recibo-v12';
const CORE=['./','index.html','orcamentos.js','orcamentos.css','manifest.json','icon-192.png','icon-512.png'];
const FRESH=/(config\.json|logo\.(png|jpe?g|webp|svg))$/i;
const ASSET_HOSTS=new Set(['cdnjs.cloudflare.com','cdn.jsdelivr.net','fonts.googleapis.com','fonts.gstatic.com']);
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==V).map(n=>caches.delete(n)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const url=new URL(e.request.url);
  if(url.origin!==location.origin&&!ASSET_HOSTS.has(url.hostname))return;
  const save=r=>{const copy=r.clone();caches.open(V).then(c=>c.put(e.request,copy)).catch(()=>{});return r;};
  if(url.origin===location.origin&&FRESH.test(url.pathname)){
    e.respondWith(fetch(e.request).then(save).catch(()=>caches.match(e.request)));
    return;
  }
  e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(save).catch(()=>{
    if(e.request.mode==='navigate'&&url.origin===location.origin)return caches.match('index.html');
    return Response.error();
  })));
});
