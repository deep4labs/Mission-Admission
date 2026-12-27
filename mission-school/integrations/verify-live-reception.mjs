// Deliberate one-time staging smoke. Never runs from a scheduler or production.
// The optional hold phase lets operators verify exactly one synthetic Sheet row
// and the PostgreSQL evidence before cleanup. Checkpoint contains an opaque
// demo session cookie; stored mode 0600 outside the repository and never logged.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs'
import {performance} from 'node:perf_hooks'
const origin='https://agyan360-mission-school-staging.onrender.com'
const revision=process.argv[2]
const phase=process.argv[3]||'all',checkpoint=process.env.AAROHI_SMOKE_CHECKPOINT
assert.match(revision||'',/^[0-9a-f]{12,40}$/)
if(phase!=='all'&&!checkpoint)throw Error('Checkpoint path required')
let cookie='',payload=null,id=null
async function req(path,body){
 const headers={...(cookie?{Cookie:cookie}:{}),...(path==='/api/report'&&process.env.AAROHI_ADMIN_TOKEN?{Authorization:'Bearer '+process.env.AAROHI_ADMIN_TOKEN}:{}),...(body?{'Content-Type':'application/json'}:{})}
 const start=performance.now()
 const r=await fetch(origin+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(35000)})
 if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
 const data=await r.json()
 return {status:r.status,data,ms:Math.round(performance.now()-start)}
}
const post=(name,body={})=>req('/api/'+name,{request_id:randomUUID(),...body})
const pass=(name,extra={})=>console.log(JSON.stringify({pass:name,...extra}))
async function health(){const r=await req('/healthz');assert.equal(r.status,200);assert.equal(r.data.ok,true);assert.equal(r.data.storage,'postgres');assert.equal(r.data.revision,revision.slice(0,12));pass('health',r.data)}
async function prepare(){
 await health()
 const options=(await req('/api/options')).data
 assert.ok(cookie&&options.sandbox&&options.slots.length)
 let history=[],state={}
 for(const [question,kind,pattern,grade] of [
  ['Hello','social',/आरोही/],['Mere bete ka admission karana hai','admission',/किस कक्षा/],['Fifth','admission',/कक्षा 5/,'Class 5'],['नहीं चौथी में','admission',/कक्षा 4/,'Class 4'],['फीस कितनी है और बस भी आती है क्या','fees+transport',/फीस.*बस सेवा/,'Class 4'],['अच्छा सुनो','social',/सुन रही/,'Class 4'],['मुझे किसी इंसान से बात करनी है','human',/काउंसलर/,'Class 4']
 ]){
  history.push({role:'user',text:question});const r=await post('chat',{session_id:randomUUID(),history,state,language:'hi',allowAI:false,syntheticAdult:false})
  assert.equal(r.status,200);assert.equal(r.data.intent,kind);assert.match(r.data.reply,pattern);assert.equal(r.data.engine,'Aarohi')
  if(grade)assert.equal(r.data.grade,grade)
  history.push({role:'model',text:r.data.reply,topic:r.data.state.topic});state=r.data.state
  pass('chat '+kind,{ms:r.ms})
 }
 // Optional adult synthetic canonical sample only. Quota/unavailability
 // must leave a grounded local answer working; the actual engine is reported.
 const ai=await post('chat',{session_id:randomUUID(),history:[{role:'user',text:'monthly fees'}],language:'en',allowAI:true,syntheticAdult:true})
 assert.equal(ai.status,200);assert.match(ai.data.reply,/unverified/)
 pass('explicit adult synthetic AI sample',{engine:ai.data.engine,ms:ai.ms})
 payload={request_id:randomUUID(),session_id:randomUUID(),parent:'Mira Demo',grade:'Class 5',session:'2027–28',language:'hi',intent:'visit',channel:'email',consent:true}
 const denied=await post('intake',{...payload,request_id:randomUUID(),consent:false});assert.equal(denied.status,403);pass('missing storage consent rejected')
 if(checkpoint)writeFileSync(checkpoint,JSON.stringify({cookie,payload,id}),{mode:0o600})
 const lead=await post('intake',payload);assert.equal(lead.status,200);assert.ok(lead.data.id);assert.equal(lead.data.duplicate,false);id=lead.data.id
 if(checkpoint)writeFileSync(checkpoint,JSON.stringify({cookie,payload,id}),{mode:0o600})
 const dup=await post('intake',{...payload,request_id:randomUUID()});assert.equal(dup.data.id,id);assert.equal(dup.data.duplicate,true);pass('create and duplicate suppression')
 const assign=await post('handoff',{id,session_id:payload.session_id,owner:'Anita'});assert.equal(assign.status,200)
 const bookData={id,session_id:payload.session_id,slot:options.slots[0]}
 assert.equal((await post('book',bookData)).status,200);assert.equal((await post('book',bookData)).data.existing,true);pass('counsellor assignment and idempotent visit')
 assert.equal((await post('optout',{id,session_id:payload.session_id})).status,200)
 const report=await post('report',{});assert.equal(report.data.storage,'PostgreSQL')
 const saved=report.data.leads.find(l=>l.id===id);assert.ok(saved);assert.equal(saved.preferred_contact_channel,'none');assert.equal(saved.next_followup_at,null);assert.ok(saved.slot);assert.equal(saved.assigned_counsellor,'Anita')
 assert.equal(report.data.leads.filter(l=>l.id===id).length,1);assert.equal(report.data.errors.filter(e=>e.id===id).length,0);pass('persistent opt-out, assignment update, clean sync queue')
 const corrected={...payload,request_id:randomUUID(),id,grade:'Class 4',session:'2028–29',intent:'complaint',complaintCategory:'transport'}
 assert.equal((await post('update',{...corrected,consent:false})).status,403)
 const update=await post('update',{...corrected,request_id:randomUUID()});assert.equal(update.status,200);assert.equal(update.data.updated,true)
 const after=await post('report',{}),record=after.data.leads.find(l=>l.id===id)
 assert.equal(record.grade_interest,'Class 4');assert.equal(record.academic_session,'2028–29');assert.equal(record.complaint_category,'transport');assert.equal(record.preferred_contact_channel,'none');assert.ok(record.slot);assert.equal(after.data.errors.filter(e=>e.id===id).length,0)
 pass('consented class/session correction and structured sample complaint persist; opt-out unchanged')
}
async function cleanup(){
 if(!payload)return
 try{
  const result=await post('erase',{id,session_id:payload.session_id});assert.equal(result.status,200);assert.equal(result.data.pendingDeletes,0);pass('erasure and empty pending deletion queue')
  assert.equal((await post('intake',payload)).status,409)
  assert.equal((await post('intake',{...payload,request_id:randomUUID()})).status,409);pass('exact and fresh-ID replay return 409')
  const view=await post('report',{});assert.equal(view.data.leads.some(l=>l.id===id),false);pass('deleted lead absent')
 }finally{if(checkpoint)try{unlinkSync(checkpoint)}catch{}}
}
try{
 if(phase==='cleanup'){({cookie,payload,id}=JSON.parse(readFileSync(checkpoint,'utf8')));await cleanup()}
 else {try{await prepare()}catch(e){await cleanup().catch(()=>{});throw e}if(phase==='all')await cleanup()}
}catch(e){console.error('FAIL staging smoke:',e?.code||'unknown',String(e?.stack||'').split('\n').find(l=>l.includes('verify-live-reception.mjs:'))?.trim()||'');process.exitCode=1}
