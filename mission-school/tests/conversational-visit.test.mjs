import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {build} from '../apps/api/server.mjs'
import '../apps/web/visit-dialogue.js'

const fixtures={parent:'Tara Demo',grade:'Class 5',session:'2027–28',language:'hi',consent:true}
async function run(fn){
 const token=randomUUID(),server=build({APP_ENV:'test',ADMIN_TOKEN:token})
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port
 const sid=randomUUID(),storage={};let language='hi',writes=0
 async function raw(op,data,session=sid,staff=false){
  const res=await fetch(base+'/api/'+op,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json',...(staff?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({session_id:session,request_id:randomUUID(),...data})})
  const result=await res.json();return {status:res.status,result}
 }
 async function api(op,data){if(op==='visit-confirm')writes++;const r=await raw(op,data);if(r.status!==200)throw Object.assign(Error(r.result.error),{status:r.status});return r.result}
 const make=()=>globalThis.aarohiCreateVisitDialogue(api,storage,()=>sid,()=>language,randomUUID)
 const read=async()=> (await raw('report',{},sid,true)).result
 try{await fn({raw,api,make,read,sid,storage,setLanguage:v=>language=v,writes:()=>writes})}finally{await new Promise(r=>server.close(r))}
}
test('actual conversational Hindi/Hinglish booking, no write before yes, truthful duplicate and scoped status',()=>run(async({raw,api,make,read,writes,storage,sid})=>{
 let agent=make()
 assert.match((await agent.handle('book karo')).reply,/काल्पनिक अभिभावक/)
 assert.equal((await read()).leads.length,0)
 assert.match((await agent.handle('Tara Demo')).reply,/कक्षा/)
 assert.match((await agent.handle('कक्षा पाँच')).reply,/2027–28/)
 assert.match((await agent.handle('2027-28')).reply,/उपलब्ध समय/)
 assert.equal(writes(),0)
 // Reload preserves only the bounded draft; the list is refreshed and must be chosen again.
 assert.doesNotMatch(storage.aarohiVisitDraft,/book karo|कक्षा पाँच/)
 agent=make();assert.match((await agent.handle('slot 1')).reply,/उपलब्ध समय/)
 assert.match((await agent.handle('slot 1')).reply,/30 दिन/)
 assert.equal((await read()).leads.length,0)
 const result=await agent.handle('हाँ');assert.match(result.reply,/बुक हो गई/)
 assert.equal(writes(),1)
 const saved=await read();assert.equal(saved.leads.length,1);assert.equal(saved.visits,1)
 const lead=saved.leads[0];assert.equal(lead.id,result.id);assert.equal(lead.preferred_contact_channel,'none');assert.equal(lead.grade_interest,'Class 5')
 assert.equal((await raw('visit-status',{},randomUUID())).result.booking,null)
 assert.match((await make().handle('booking status')).reply,/पहले से/)
 assert.match((await agent.handle('book karo')).reply,/पहले से/)
 assert.equal(writes(),1);assert.equal((await read()).leads.length,1)
 assert.equal((await raw('erase',{id:lead.id})).result.removed,1)
 assert.equal((await read()).leads.length,0)
}))
test('cancel, private details and ambiguity do not write; server rejects missing consent, bad slot, arbitrary contact and stale replay',()=>run(async({raw,api,make,read,writes})=>{
 const a=make();assert.equal(await a.handle('How to book a school visit?'),null)
 assert.match((await a.handle('Book a school visit for Class 6')).reply,/काल्पनिक/)
 const privateInput=await a.handle('owner@example.invalid');assert.equal(privateInput.omit,true)
 assert.match((await a.handle('no')).reply,/रोक/)
 assert.equal(writes(),0);assert.equal((await read()).leads.length,0)
 const slots=(await api('options')).slots,slot=slots[0],request_id=randomUUID()
 assert.equal((await raw('visit-confirm',{...fixtures,slot,consent:false})).status,403)
 assert.equal((await raw('visit-confirm',{...fixtures,slot,channel:'email'})).status,400)
 assert.equal((await raw('visit-confirm',{...fixtures,slot:'2099-01-01T00:00:00.000Z'})).status,409)
 assert.equal((await read()).leads.length,0)
 const one=await raw('visit-confirm',{...fixtures,slot,request_id})
 assert.equal(one.status,200);assert.equal(one.result.slot,slot)
 const replay=await raw('visit-confirm',{...fixtures,slot,request_id});assert.equal(replay.result.id,one.result.id)
 const repeat=await raw('visit-confirm',{...fixtures,slot:slots[1]});assert.equal(repeat.result.existing,true);assert.equal(repeat.result.slot,slot)
 assert.equal((await read()).leads.length,1)
 await raw('erase',{id:one.result.id})
 assert.equal((await raw('visit-confirm',{...fixtures,slot,request_id})).status,409)
 assert.equal((await read()).leads.length,0)
}))
test('English/Hinglish confirmed flow and explicit refusal; no model or synthetic provider',()=>run(async({make,setLanguage,read,writes,raw})=>{
 setLanguage('en');const a=make()
 assert.match((await a.handle('Please reserve a campus visit for Class 2 in 2028–29')).reply,/Which fictional parent/)
 assert.match((await a.handle('Dev Demo')).reply,/available visit time/)
 assert.match((await a.handle('option 2')).reply,/30 days/)
 assert.equal((await read()).leads.length,0)
 assert.match((await a.handle('maybe')).reply,/Please confirm/)
 assert.match((await a.handle('no')).reply,/Stopped/)
 assert.equal(writes(),0)
 setLanguage('hinglish')
 assert.match((await a.handle('school visit book karo')).reply,/fictional parent/)
 await a.handle('Kabir Demo');await a.handle('Class 3');await a.handle('2');await a.handle('slot 1')
 const result=await a.handle('haan');assert.match(result.reply,/book ho gayi/)
 assert.equal((await read()).visits,1);await raw('erase',{id:result.id})
}))
