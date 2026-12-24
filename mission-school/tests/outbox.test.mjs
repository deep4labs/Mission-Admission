import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {staging} from '../packages/crm-adapter/staging.mjs'
import {initial} from '../apps/api/flow.mjs'
import {mutate,worker} from '../apps/api/outbox.mjs'
import {build} from '../apps/api/server.mjs'
const parent={parent:'Mira Demo',grade:'Class 5',session:'2027–28',intent:'visit',channel:'email',language:'hi',consent:true,session_id:crypto.randomUUID()}
const targets=['sheets','supabase']
function file(t){
 const dir=mkdtempSync(join(tmpdir(),'aarohi-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 return join(dir,'db.sqlite')
}
test('failed last-lead erase persists ID-only work across restart, retries providers independently',async t=>{
 const path=file(t)
 let store=staging(path)
 const state=initial(),{id}=mutate(state,'intake',parent,targets)
 store.save('a',state)
 const clients={sheets(){throw Error('offline')},supabase(){}}
 const queue=worker(clients,store.read,store.save)
 assert.equal(await queue.drain('a'),1)
 const next=store.read('a')
 mutate(next,'erase',parent,[])
 store.save('a',next)
 assert.equal(await queue.drain('a'),1)
 const saved=store.read('a')
 assert.equal(saved.outbox.length,1)
 assert.equal(saved.outbox[0].remove,true)
 assert.equal(saved.outbox[0].attempts,1)
 assert.equal(saved.outbox[0].provider,'sheets')
 assert.doesNotMatch(JSON.stringify(saved),/Mira|9000000000|example.invalid|offline/)
 assert.deepEqual(saved.mirror,{})
 store.close()
 store=staging(path)
 let args
 const restarted=worker({sheets(...a){args=a}},store.read,store.save)
 assert.equal(await restarted.drain('a'),0)
 assert.equal(await restarted.drain('a',true),1)
 assert.deepEqual(args,[{id},true])
 assert.deepEqual(store.scopes(),[])
 store.close()
})
test('startup retention schedules both targets even with credentials offline',async t=>{
 const path=file(t),store=staging(path),state=initial()
 mutate(state,'intake',parent,targets,Date.now()-31*86400000)
 state.outbox=[]
 store.save('a',state)
 const server=build({STAGING_DB:path,APP_ENV:'staging'})
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 await new Promise(r=>server.close(r))
 const expired=store.read('a')
 assert.equal(expired.leads.length,0)
 assert.deepEqual(expired.outbox.map(j=>j.provider),targets)
 assert.ok(expired.outbox.every(j=>j.remove))
 store.close()
})
test('erase racing slow write supersedes its acknowledgement and prevents resurrection',async()=>{
 let db=initial()
 const {id}=mutate(db,'intake',parent,['sheets'])
 const gate=Promise.withResolvers(),calls=[]
 const queue=worker({async sheets(l,remove){calls.push([l.id,remove]);if(!remove)await gate.promise}},()=>db,(_,next)=>db=next)
 const write=queue.drain('a')
 await new Promise(r=>setImmediate(r))
 mutate(db,'erase',parent,['sheets'])
 const erase=queue.drain('a')
 gate.resolve()
 await Promise.all([write,erase])
 assert.deepEqual(calls,[[id,false],[id,true]])
 assert.deepEqual(db.outbox,[])
 assert.deepEqual(db.leads,[])
})

test('retention boundary, delayed retries and safe replay after lost acknowledgement',async()=>{
 let db=initial()
 const now=Date.now(),expiry=now+30*86400000
 const {id}=mutate(db,'intake',parent,['sheets'],now)
 assert.equal(mutate(db,'retention',{},[],expiry-1).removed,0)
 assert.equal(mutate(db,'retention',{},[],expiry).removed,1)
 assert.equal(mutate(db,'retention',{},[],expiry+1).removed,0)
 assert.equal(db.outbox.length,1)
 const calls=[]
 const queue=worker({sheets(lead,remove){
  calls.push([lead,remove])
  if(calls.length===1)throw Error('response lost')
  return 'absent'
 }},()=>db,(_,updated)=>db=updated)
 await queue.drain('a')
 assert.ok(db.outbox[0].after>Date.now())
 await queue.drain('a')
 assert.equal(calls.length,1)
 db.outbox[0].after=Date.now()-1
 assert.equal(await queue.drain('a'),1)
 assert.deepEqual(calls,[[{id},true],[{id},true]])
 assert.deepEqual(db.outbox,[])
})
