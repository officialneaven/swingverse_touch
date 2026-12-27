// swingverse service worker. Written by the build (vite.config.js).
'use strict'
const VERSION="9a173e9cbe7289d55a151372c423e4179ac24353b0a6a924deadab57e2a72016"
const SHELL=["index.html","manifest.webmanifest","favicon.ico","apple-touch-icon.png","icon-192.png","icon-512.png","share.jpg","assets/actors-BmioI8YA.js","assets/barlow-condensed-latin-800-italic-BaEn-VSx.woff2","assets/barlow-condensed-latin-800-italic-CIcWFzQg.woff","assets/barlow-latin-500-normal-BAaAwKGi.woff","assets/barlow-latin-500-normal-BRhHB0xN.woff2","assets/courses-8bIKU5yT.css","assets/courses-Dn7IJd_1.js","assets/cut-worker-CQS5gbSd.js","assets/hits-C6uXBvAF.js","assets/index-BSlDEs22.js","assets/index-C7wy5nD4.css","assets/index-DG_pPNUa.js","assets/island-Cr8j7j8b.js","assets/kai-oaJFD4dm.js","assets/manhattan-lUBqzold.js","assets/measure-BQXOO1UQ.js","assets/net-DsYDrpHS.js","assets/nia-D_bnt_QZ.js","assets/pack-CSjCf8q-.js","assets/pick-vGAB_Fos.js","assets/radio-3HIVhXB8.css","assets/radio-D8kDmgja.js","assets/scalp-z1vD1MhG.js","assets/shade-worker-OCrXWlPD.js","assets/strands-FciSOpUG.js","assets/sunset-DQNrkLNH.js","assets/tam-C5QKKbhq.js","assets/worker-gOrC3NaM.js","assets/workshop-worker-DNPWGw4t.js","assets/world-B3sA4iHs.js","scene/db290ace022575b2-0","island/index.json","island/plan.json"]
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
