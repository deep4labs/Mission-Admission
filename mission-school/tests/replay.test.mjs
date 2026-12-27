import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID as uuid} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {build} from '../apps/api/server.mjs'
import {initial} from '../apps/api/flow.mjs'
import {mutate,worker} from '../apps/api/outbox.mjs'
import {sync} from '../integrations/google.mjs'
import headers from '../integrations/headers.json' with {type:'json'}

const fixture=()=>({parent:'Mira Demo',grade:'Class 5',session:'2027–28',language:'hi',
 intent:'enquiry',consent:true,channel:'none',session_id:uuid(),request_id:uuid()})
async function start(t){
 const dir=mkdtempSync(join(tmpdir(),'replay-')),path=join(dir,'demo.db')
 let server,base,cookie
 const adminToken=uuid()
 const stop=()=>new Promise(r=>server.close(r))
 async function open(){
  server=build({STAGING_DB:path,APP_ENV:'staging',ADMIN_TOKEN:adminToken})
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  base='http://127.0.0.1:'+server.address().port+'/api/'
  cookie=(await fetch(base+'options')).headers.get('set-cookie').split(';')[0]
 }
 await open()
 t.after(async()=>{await stop();rmSync(dir,{recursive:true,force:true})})
 async function post(op,data={}){
  const response=await fetch(base+op,{method:'POST',headers:{cookie,'content-type':'application/json',...(op==='report'?{Authorization:'Bearer '+adminToken}:{})},body:JSON.stringify(data)})
  return {status:response.status,...await response.json()}
 }
 return {post,path,restart:async()=>{await stop();await open()}}
}
test('deleted intake cannot return on exact replay or new request in erased session',async t=>{
 const {post}=await start(t),f=fixture()
 const lead=await post('intake',f)
 assert.ok(lead.id)
 assert.equal((await post('intake',f)).id,lead.id)
 assert.equal((await post('erase',{session_id:f.session_id,request_id:uuid()})).removed,1)
 assert.equal((await post('intake',f)).status,409)
 assert.equal((await post('intake',{...f,request_id:uuid()})).status,409)
 assert.equal((await post('report')).crmRows,0)
 assert.ok((await post('intake',fixture())).id)
})
test('original and duplicate request IDs remain retired across restart and a different cookie',async t=>{
 const {post,restart,path}=await start(t),f=fixture(),duplicate={...f,request_id:uuid()}
 assert.ok((await post('intake',f)).id)
 assert.equal((await post('intake',duplicate)).duplicate,true)
 await post('erase',{session_id:f.session_id,request_id:uuid()})
 await restart()
 for(const r of [f,duplicate])assert.equal((await post('intake',{...fixture(),request_id:r.request_id.toUpperCase()})).status,409)
 const sql=new DatabaseSync(path)
 const markers=sql.prepare('select * from erased_intake_keys').all()
 sql.close()
 assert.equal(markers.length,3)
 for(const m of markers)assert.deepEqual(Object.keys(m),['fingerprint'])
 assert.ok(markers.every(m=>/^[a-f0-9]{64}$/.test(m.fingerprint)))
})
test('ID-only Sheets reconciliation after ambiguous removal never requeues a write',async()=>{
 let db=initial()
 const f=fixture(),{id}=mutate(db,'intake',f,['sheets'])
 const rows=[headers],calls=[]
 const client={read:async()=>rows,write:async(n,row)=>{rows[n-1]=row;if(!row[1])throw Error('lost response')}}
 const q=worker({sheets:(lead,remove)=>{
  if(remove)calls.push(lead)
  return sync(client,lead,remove)
 }},()=>db,(_,next)=>db=next)
 await q.drain('test')
 mutate(db,'erase',f,['sheets'])
 await q.drain('test')
 assert.equal(db.outbox.length,1)
 assert.doesNotMatch(JSON.stringify(db),/Mira|example.invalid|9000000000/)
 assert.throws(()=>mutate(db,'intake',f,['sheets']),{code:409})
 assert.equal(await q.drain('test',true),1)
 assert.deepEqual(calls,[{id},{id}])
 assert.deepEqual(db.outbox,[])
 assert.ok(rows[1].every(x=>x===''))
 assert.throws(()=>mutate(db,'call',f,['sheets']),{code:409})
})
test('30-day retention retires original keys beyond the request cache',()=>{
 const db=initial(),f=fixture(),at=Date.now()
 mutate(db,'intake',f,[],at)
 db.requests=[]
 mutate(db,'retention',{},[],at+30*86400000)
 assert.throws(()=>mutate(db,'intake',{...fixture(),request_id:f.request_id},[]),{code:409})
})
