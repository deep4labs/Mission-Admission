import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from '../apps/api/server.mjs'
import {initial,apply,slots,stages,report} from '../apps/api/flow.mjs'
import {counsel} from '../packages/school-knowledge/demo.mjs'
import {normalize,relay} from '../packages/crm-adapter/pilot.mjs'
const uuid=()=>crypto.randomUUID()
const base={parent:'Mira Demo',grade:'Class 5',intent:'visit',session:'2027–28',language:'hi',consent:true,session_id:uuid(),channel:'email'}
const now=Date.now(),day=86400000
function setup(extra={}){
 const db=initial(),{id}=apply(db,'intake',{...base,...extra},now)
 return {db,id}
}
test('no storage without consent',()=>{
 const db=initial()
 for(const props of [{consent:'true'},{consent:false},{student:true}])assert.throws(()=>apply(db,'intake',{...base,...props}))
 assert.deepEqual(db,initial())
})
test('phone normalization and shared number conflict',()=>{
 assert.equal(normalize('+91 90000-00000',' X@EXAMPLE.INVALID ').phone,'9000000000')
 const {db}=setup()
 assert.equal(apply(db,'intake',base).duplicate,true)
 assert.throws(()=>apply(db,'intake',{...base,session_id:uuid(),parent:'Meera Demo'}))
 assert.equal(db.leads.length,1)
})
test('handoff, booking, exclusive slot and full conversion',()=>{
 const {db,id}=setup(),slot=slots(db,now)[0]
 apply(db,'handoff',{id,owner:'Ravi'})
 apply(db,'book',{id,slot})
 const other=apply(db,'intake',{...base,parent:'Dev Demo',session_id:uuid()})
 assert.throws(()=>apply(db,'book',{id:other.id,slot}))
 for(const stage of stages.slice(1))apply(db,'advance',{id,stage})
 assert.equal(report(db).conversion,50)
 assert.equal(db.mirror[id].status,'Enrolled')
})
test('failed sync, retry and reconciliation',()=>{
 const {db,id}=setup({fail:true})
 assert.equal(db.errors.length,1)
 assert.equal(apply(db,'retry',{}).count,1)
 assert.equal(apply(db,'retry',{}).count,0)
 delete db.mirror[id];assert.equal(apply(db,'reconcile',{}).count,1)
})
test('at most one reminder, optout and expiry',()=>{
 const {db,id}=setup()
 assert.equal(apply(db,'due',{},now+day).count,1)
 assert.equal(apply(db,'due',{},now+day).count,0)
 apply(db,'advance',{id,stage:stages[1]});apply(db,'optout',{id})
 assert.equal(apply(db,'due',{},now+3*day).count,0)
 apply(db,'retention',{},now+31*day)
 assert.ok(!JSON.stringify(db).includes(base.parent))
})
test('class correction in Hindi, then English',()=>{
 const answer=counsel(['Class 5','कक्षा 4','Fees?'].map(text=>({role:'user',text})),'en')
 assert.match(answer.reply,/Class 4 details are unverified/)
})
test('demo cannot send to CRM',async()=>await assert.rejects(relay(setup().db.leads[0],{})))
test('HTTP authentication, idempotency, ownership and erasure',async t=>{
 const key=uuid(),server=build({ADMIN_TOKEN:key,AUTOMATION_TOKEN:uuid()})
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close())
 const url='http://127.0.0.1:'+server.address().port
 const post=(op,data={},auth='')=>fetch(url+'/api/'+op,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+auth},body:JSON.stringify({request_id:uuid(),...data})})
 for(const path of ['/','/healthz','/app.js','/style.css','/api/options'])assert.equal((await fetch(url+path)).status,200)
 assert.equal((await post('report')).status,401)
 assert.equal((await post('wf/01',base,key)).status,401)
 const b={...base,request_id:uuid()},result=await(await post('intake',b)).json()
 assert.ok(result.id)
 assert.deepEqual(await(await post('intake',b)).json(),result)
 assert.equal((await post('intake',{...b,grade:'KG'})).status,409)
 assert.equal((await post('optout',{id:result.id,session_id:uuid()})).status,404)
 assert.equal((await post('assign',{id:result.id,owner:'Ravi'},key)).status,200)
 assert.equal((await post('erase',base)).status,200)
 assert.equal((await(await post('report',{},key)).json()).leads.length,0)
})
