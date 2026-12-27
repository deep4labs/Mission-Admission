import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from '../apps/api/server.mjs'
test('welcome links and assets ignore query parameters without accepting unknown routes',async t=>{
 const server=build({})
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(()=>new Promise(resolve=>server.close(resolve)))
 const base='http://127.0.0.1:'+server.address().port
 for(const path of ['/','/?source=school','/index.html','/index.html?source=school']){
  const r=await fetch(base+path);assert.equal(r.status,200,path)
  assert.match(r.headers.get('content-type'),/text\/html/)
  assert.match(await r.text(),/Aarohi|आरोही/i)
 }
 const staff=await fetch(base+'/staff');assert.equal(staff.status,200);assert.match(await staff.text(),/data-view="staff"/)
 const parent=await fetch(base+'/');assert.doesNotMatch(await parent.text(),/data-view="staff"/)
 for(const path of ['/admin','/dashboard','/knowledge','/roi'])assert.equal((await fetch(base+path)).status,404,path)
 for(const path of ['/locale.js','/app.js?v=1','/live.js?v=1','/style.css?v=1','/stitch-campus.jpg?v=1']){
  const r=await fetch(base+path);assert.equal(r.status,200,path);await r.arrayBuffer()
 }
 for(const path of ['/healthz?probe=1','/api/options?source=school','/api/live/status?probe=1']){
  const r=await fetch(base+path);assert.equal(r.status,200,path);await r.json()
 }
 for(const path of ['/not-a-route?source=school','/api/not-a-route?source=school']){
  const r=await fetch(base+path);assert.equal(r.status,404,path);await r.json()
 }
 const badPost=await fetch(base+'/api/not-a-route?x=1',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})
 assert.equal(badPost.status,404);await badPost.json()
})
