// Deliberate staging-only smoke. Synthetic families only; no actual contact.
// Optional followup hold permits independent PostgreSQL/Sheets verification.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs'
const origin='https://agyan360-mission-school-staging.onrender.com'
const [revision,phase='dialogue']=process.argv.slice(2)
assert.match(revision||'',/^[a-f0-9]{12,40}$/)
const checkpoint=process.env.AAROHI_FOLLOWUP_CHECKPOINT
let cookie='',payload,id
const pass=name=>console.log(JSON.stringify({pass:name}))
async function req(path,data){
 const r=await fetch(origin+path,{method:data?'POST':'GET',headers:{...(cookie?{Cookie:cookie}:{}),...(path==='/api/report'&&process.env.AAROHI_ADMIN_TOKEN?{Authorization:'Bearer '+process.env.AAROHI_ADMIN_TOKEN}:{}),...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(35000)})
 if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
 return {status:r.status,body:await r.json()}
}
const post=(op,data={})=>req('/api/'+op,{request_id:randomUUID(),...data})
async function health(){const r=await req('/healthz');assert.equal(r.status,200);assert.equal(r.body.storage,'postgres');assert.equal(r.body.revision,revision.slice(0,12));pass('exact live PostgreSQL revision')}
async function dialogue(){
 await health();assert.equal((await req('/api/options')).body.sandbox,true)
 let history=[],state={};const session_id=randomUUID()
 for(const [q,intent,check,action] of [
  ['We moved here and are looking for a new school','admission',/Which class/,null],
  ['Class 5','admission',/Class 5/,null],
  ['My office closes late and I cannot pick her up','guidance',/pickup.*unverified|unverified.*pickup/is,null],
  ['Not fees, tell me the documents','documents',/document/i,null],
  ['Maybe class 4, not sure','clarify',/previously confirmed/,null],
  ['Wait, actually Class 4','admission',/Class 4/,null],
  ['I want admission for two children','admission',/child|Class 4|session/i,null],
  ['older child Class 4 and younger child Class 2','admission',/Class 4.*Class 2/,null],
  ['Her fees','clarify',/Which child/,null],
  ['second','fees',/Class 2/,null],
  ['I will think about it','stop',/No request/,null],
  ['Could someone call me tomorrow?','followup',/No real callback/,'followup'],
  ['No thanks','stop',/No request/,null],
  ['My child is missing','urgent',/emergency assistance/,null]
 ]){
  history=[...history,{role:'user',text:q}].slice(-20)
  const r=await post('chat',{session_id,history,state,language:'en',allowAI:false,syntheticAdult:false});assert.equal(r.status,200);assert.equal(r.body.intent,intent);assert.match(r.body.reply,check);assert.equal(r.body.action,action);assert.equal(r.body.engine,'Aarohi')
  state=r.body.state;history.push({role:'model',text:r.body.reply,topic:state.topic});pass('dialogue '+intent)
 }
 const report=await post('report',{});assert.equal(report.body.leads.length,0);pass('no chat-only CRM record')
}
async function followup(){
 if(!checkpoint)throw Error('checkpoint required');await health();assert.equal((await req('/api/options')).body.sandbox,true)
 payload={request_id:randomUUID(),session_id:randomUUID(),parent:'Kabir Demo',grade:'Class 3',session:'2027–28',language:'en',intent:'followup',channel:'none',consent:true}
 writeFileSync(checkpoint,JSON.stringify({cookie,payload,id}),{mode:0o600})
 const r=await post('intake',payload);assert.equal(r.status,200);id=r.body.id;assert.ok(id)
 writeFileSync(checkpoint,JSON.stringify({cookie,payload,id}),{mode:0o600})
 const report=await post('report',{});const saved=report.body.leads.find(l=>l.id===id)
 assert.equal(saved.intent,'followup');assert.equal(saved.next_action,'Review sample follow-up');assert.equal(saved.preferred_contact_channel,'none');assert.equal(saved.next_followup_at,null);assert.equal(report.body.errors.filter(e=>e.id===id).length,0);pass('consented sample follow-up with no contact, no reminder and clean sync queue')
}
async function cleanup(){
 if(!payload)return
 const erased=await post('erase',{id,session_id:payload.session_id});assert.equal(erased.status,200);assert.equal(erased.body.pendingDeletes,0)
 assert.equal((await post('intake',payload)).status,409);assert.equal((await post('intake',{...payload,request_id:randomUUID()})).status,409)
 const report=await post('report',{});assert.ok(!report.body.leads.some(l=>l.id===id));pass('follow-up erased; exact and fresh-ID replay blocked')
 if(checkpoint)unlinkSync(checkpoint)
}
try{
 if(phase==='dialogue')await dialogue()
 else if(phase==='followup'){try{await followup()}catch(e){await cleanup().catch(()=>{});throw e}}
 else if(phase==='cleanup'){({cookie,payload,id}=JSON.parse(readFileSync(checkpoint,'utf8')));await cleanup()}
 else throw Error('unknown phase')
}catch(e){console.error('FAIL intelligence smoke:',e.code||'unknown',String(e.stack||'').split('\n').find(l=>l.includes('verify-intelligence.mjs:'))?.trim()||'');process.exitCode=1}
