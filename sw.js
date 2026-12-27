// swingverse service worker. Written by the build (vite.config.js).
'use strict'
const VERSION="1b7874802fc8250704483d55b3162390bd8678fcde8b8fdf3568b00ace24dabc"
const SHELL=["index.html","manifest.webmanifest","favicon.ico","apple-touch-icon.png","icon-192.png","icon-512.png","share.jpg","assets/actors-Bjj21Fm7.js","assets/barlow-condensed-latin-800-italic-BaEn-VSx.woff2","assets/barlow-condensed-latin-800-italic-CIcWFzQg.woff","assets/barlow-latin-500-normal-BAaAwKGi.woff","assets/barlow-latin-500-normal-BRhHB0xN.woff2","assets/courses-8bIKU5yT.css","assets/courses-B4UeNa8a.js","assets/cut-worker-CQS5gbSd.js","assets/hits-Dz0sgJAs.js","assets/index-CHNiJ6mG.css","assets/index-CZsfexeM.js","assets/index-DnQPKrS8.js","assets/island-CywSkp1e.js","assets/kai-BRDl81Fd.js","assets/measure-BQXOO1UQ.js","assets/net-DsYDrpHS.js","assets/nia-D91JLl9n.js","assets/pack-Brptbws5.js","assets/pick-nwkne9pL.js","assets/radio-3HIVhXB8.css","assets/radio-D8kDmgja.js","assets/scalp-CeLXK1IT.js","assets/shade-worker-OCrXWlPD.js","assets/strands-b0Bx7DRY.js","assets/tam-_lvcV-WH.js","assets/worker-gOrC3NaM.js","assets/workshop-worker-DNPWGw4t.js","assets/world-DeZJ-J3c.js","scene/db290ace022575b2-0","island/index.json","island/plan.json"]
const ROOT=self.registration.scope
const CACHE='swingverse-shell-'+VERSION,FILES='swingverse-files-v1'
const ok=res=>res&&res.status===200&&(res.type==='basic'||res.type==='default')
const open=name=>caches.open(name)
const fixed=new Set(['share.jpg','manifest.webmanifest','favicon.ico','apple-touch-icon.png','icon-192.png','icon-512.png'])
const cacheable=path=>path.startsWith('assets/')||path.startsWith('island/')||path.startsWith('scene/')||fixed.has(path)
async function put(name,key,res){if(!ok(res))return res;const c=await open(name);await c.put(key,res.clone());return res}
async function network(req,name,key){
  try{return await put(name,key??req,await fetch(req))}
  catch(error){const hit=await (await open(name)).match(key??req);if(hit)return hit;throw error}
}
self.addEventListener('install',event=>{
  event.waitUntil(open(CACHE).then(c=>c.addAll(SHELL.map(path=>new URL(path,ROOT).href))).then(()=>self.skipWaiting()))
})
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('swingverse-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()))
})
self.addEventListener('fetch',event=>{
  const req=event.request
  if(req.method!=='GET')return
  const url=new URL(req.url),root=new URL(ROOT)
  if(url.origin!==root.origin||!url.pathname.startsWith(root.pathname))return
  if(req.headers.has('range'))return
  const path=url.pathname.slice(root.pathname.length)
  if(req.mode==='navigate'){
    event.respondWith(network(req,CACHE,ROOT+'index.html'))
    return
  }
  if(path==='island/index.json'||path==='island/plan.json'){
    event.respondWith(network(req,FILES,ROOT+path))
    return
  }
  event.respondWith((async()=>{
    if(cacheable(path)){
      const hit=await (await open(FILES)).match(req)
      if(hit)return hit
    }
    try{
      const res=await fetch(req)
      return cacheable(path)?await put(FILES,req,res):res
    }catch(error){
      const cached=await (await open(CACHE)).match(req)
      if(cached)return cached
      throw error
    }
  })())
})
