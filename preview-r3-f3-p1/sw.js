const scope=self.registration.scope, prefix='mosquito:'+scope+':'
const key=scope+'active',meta=()=>caches.open(prefix+'meta')
async function current(){return (await (await meta()).match(key))?.json()}
async function select(data){await (await meta()).put(key,Response.json(data))}
const url=(v,f)=>scope+'v/'+v+'/'+f
async function check(r,h){
 if(!r?.ok)throw Error('missing')
 const d=await crypto.subtle.digest('SHA-256',await r.clone().arrayBuffer())
 if(Array.from(new Uint8Array(d),b=>b.toString(16).padStart(2,'0')).join('')!==h)throw Error('digest')
 return r
}
async function validate(v,repair,sources=[]){
 const files='index.html launch.css launch.js index.js index.wasm index.pck index.audio.position.worklet.js index.audio.worklet.js licenses.txt OFL.txt mark.svg client.js touch.js'.split(' ')
 if(!v||v.version==='meta'||!/^[\w-]+$/.test(v.version)||Object.keys(v.hashes).length!==files.length||files.some(f=>!/^[a-f0-9]{64}$/.test(v.hashes[f])))throw Error('manifest')
 const c=await caches.open(prefix+v.version)
 for(const [file,h] of Object.entries(v.hashes)){
  if(!/^[\w.-]+$/.test(file))throw Error('name')
  const u=url(v.version,file)
  try{await check(await c.match(u),h)}catch(e){
   if(!repair)throw e
   // All source manifests came from this worker scope. Verify the actual bytes.
   let copy
   for(const src of sources){
    if(!src || src.version===v.version || src.hashes[file]!==h)continue
    try{
     const prior=await caches.open(prefix+src.version)
     copy=await check(await prior.match(url(src.version,file)),h)
     break
    }catch{}
   }
   await c.put(u,copy||await check(await fetch(u,{cache:'default'}),h))
  }
 }
 return c
}
self.oninstall=e=>e.waitUntil(self.skipWaiting())
self.onactivate=e=>e.waitUntil(clients.claim())
let queue=Promise.resolve()
self.onmessage=e=>{
 const {action,version}=e.data,reply=(type,id)=>e.source.postMessage({type,id})
 queue=queue.then(async()=>{
 const old=await current()||{}
 if(action==='rollback'){
  if(old.active?.version!==version||!old.previous)return
  await validate(old.previous,false)
  await select({active:old.previous,rejected:version})
  return reply('rolled')
 }
 if(action==='switch'){
  if(old.active?.version===e.data.expected)return reply('reload')
  if(old.pending?.version!==e.data.expected)throw Error('changed')
  if(!old.pending||![old.active?.version,old.pending.version].includes(version))throw Error('stale')
  await validate(old.pending,false)
  await select({active:old.pending,previous:old.active})
  return reply('reload')
 }
 if(action==='ready'&&old.active?.version===version){
  if((await clients.matchAll({includeUncontrolled:true})).filter(c=>c.url.startsWith(scope)).length===1){
   for(const k of await caches.keys())if(k.startsWith(prefix)&&![prefix+'meta',prefix+version,prefix+old.previous?.version,prefix+old.pending?.version].includes(k))await caches.delete(k)
  }
 }
 let valid=false
 if(old.active?.version===version){
  try{await validate(old.active,false);valid=true;reply('offline')}catch{}
 }
 let latest
 try{latest=await (await fetch(scope+'release.json',{cache:'no-store'})).json()}catch{if(valid){if(old.pending){await validate(old.pending,false);reply('update',old.pending.version)}return}throw Error('offline')}
 if(latest.version===old.rejected)return reply('failure')
 if(latest.version===old.active?.version){
  for(const f in old.active.hashes)if(old.active.hashes[f]!==latest.hashes?.[f])throw Error('immutable')
  if(valid){
   if(old.pending)await select({...old,pending:null})
   return
  }
 }
 await validate(latest,true,[old.active,old.previous,old.pending])
 if(!old.active||latest.version===old.active.version){
  await select({...old,active:latest,pending:null})
  return reply(latest.version===version?'offline':'newtab',latest.version)
 }
 if(old.active.version!==version&&latest.version!==version)return reply('newtab',old.active.version)
 await select({...old,pending:latest});reply('update',latest.version)
 }).catch(err=>{console.warn(err);reply('failure')})
 e.waitUntil(queue)
}
self.onfetch=e=>{
 const u=new URL(e.request.url)
 if(e.request.method!=='GET'||!u.href.startsWith(scope))return
 const name=u.pathname.slice(new URL(scope).pathname.length)
 if(!name||name==='index.html'||name==='start.html'){
 e.respondWith((async()=>{
  try{
   const old=await current()
   for(const v of [old?.active,old?.previous]){
    if(!v)continue
    try{const c=await validate(v,false);const page=await c.match(url(v.version,'index.html'));if(page)return page}catch{}
   }
  }catch{}
  try{return await fetch(e.request)}catch{return new Response('<meta charset=utf-8>離線資料不完整，請連線後再試。<button onclick="location.reload()">重試</button>',{headers:{'Content-Type':'text/html'}})}
 })());return
 }
 const parts=name.split('/')
 if(parts.length===3&&parts[0]==='v')e.respondWith((async()=>{
 const c=await caches.open(prefix+parts[1]).catch(()=>null)
 return await c?.match(e.request)||fetch(e.request)
 })())
}
