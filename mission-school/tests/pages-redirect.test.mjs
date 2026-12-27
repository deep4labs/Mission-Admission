import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {build} from '../apps/api/server.mjs'

const staging={APP_ENV:'staging',RENDER:'true',RENDER_SERVICE_ID:'srv-dcmb5se1egvs73dsk5l0'}
async function open(t,env){
 const server=build(env)
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>new Promise(resolve=>server.close(resolve)))
 return (path,method='GET')=>fetch('http://127.0.0.1:'+server.address().port+path,{method,redirect:'manual'})
}
test('Render home sends visitors to a fixed Pages URL without forwarding query data',async t=>{
 const get=await open(t,staging)
 for(const path of ['/','/index.html','/?source=school','/index.html?next=https://example.invalid','/?x=fictional']){
  for(const method of ['GET','HEAD']){
   const r=await get(path,method)
   assert.equal(r.status,302)
   assert.equal(r.headers.get('location'),'https://deep4labs.github.io/Mission-Admission/#')
   assert.equal(r.headers.get('referrer-policy'),'no-referrer')
   assert.equal(r.headers.get('cache-control'),'no-store')
   assert.equal(await r.text(),'')
  }
 }
 assert.equal((await get('/','POST')).status,404)
})
test('GitHub handoff, staff login, live status, assets and health stay on Render',async t=>{
 const get=await open(t,staging)
 for(const path of ['/?source=github','/index.html?source=github','/?lang=hi&source=github']){
  const r=await get(path)
  assert.equal(r.status,200)
  assert.match(await r.text(),/id="geminiLiveDialog"/)
 }
 const staff=await get('/staff')
 assert.equal(staff.status,200)
 assert.match(await staff.text(),/data-view="staff"/)
 for(const path of ['/healthz','/api/live/status','/api/options','/live.js','/style.css']){
  const r=await get(path)
  assert.equal(r.status,200,path)
  assert.equal(r.headers.get('location'),null)
  await r.arrayBuffer()
 }
 assert.equal((await get('/dashboard')).status,404)
})
test('other services and local previews keep their own landing pages',async t=>{
 for(const env of [{APP_ENV:'staging'},{...staging,RENDER_SERVICE_ID:'other'},{...staging,APP_ENV:'test'}]){
  const get=await open(t,env)
  assert.equal((await get('/')).status,200)
 }
})
