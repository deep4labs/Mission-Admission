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


test('mock native events: finalized visitor conversation has real HTTP booking result; model, malformed tool, interim and replay cannot authorize',()=>run(async({make,read,writes,raw})=>{
 const agent=make(),sent=[],visible=[];let active=true
 const tool=globalThis.aarohiCreateNativeVisitTool({process:(text,ctx)=>agent.handle(text,ctx),send:e=>sent.push(e),isActive:()=>active,onGuidance:r=>visible.push(r)})
 const call=(id,args={},name='school_visit_dialogue')=>tool.call({event_type:'function_call',call_id:id,name,arguments:args})
 call('before');assert.equal(sent.at(-1).is_error,true)
 tool.begin('partial');call('partial-call')
 assert.equal(writes(),0);assert.equal((await read()).leads.length,0)
 // New user turn interrupts pending partial tool call.
 tool.begin('start');assert.equal(sent.at(-1).is_error,true)
 call('bad-parameters',{parent:'Mira Demo'});assert.equal(sent.at(-1).is_error,true)
 call('unknown',{},'invented_tool');assert.equal(sent.at(-1).is_error,true)
 const turn=async(id,text,{withTool=true,after=false}={})=>{
  tool.begin(id)
  if(withTool&&!after)call('call-'+id)
  await tool.finish(id,text)
  if(withTool&&after)call('call-'+id)
  return visible.at(-1)
 }
 await turn('request','school visit book karo',{after:true});assert.match(sent.at(-1).result.reply,/काल्पनिक/)
 await turn('parent','विकल्प चार');assert.match(sent.at(-1).result.reply,/कक्षा/)
 await turn('class','कक्षा छह');await turn('class-correction','कक्षा छः')
 // Explicit valid correction to a known grade.
 await turn('class-valid','Class 6');await turn('year','2027-28')
 const prompt=await turn('slot','slot one',{withTool:false});assert.equal(prompt.awaitingConfirmation,true)
 assert.equal((await read()).leads.length,0)
 // No tool result delivered for the preceding consent question: bare yes is held.
 await turn('early-yes','हाँ');assert.equal(writes(),0);assert.equal(sent.at(-1).result.awaiting_confirmation,true)
 // Model says "yes" but this is neither the consent prompt nor a final user turn.
 tool.modelFinal('Yes, booked');assert.equal(writes(),0)
 await turn('unheard-yes','हाँ');assert.equal(writes(),0)
 const promptResult=sent.at(-1).result
 assert.equal(promptResult.awaiting_confirmation,true)
 tool.modelFinal(promptResult.reply)
 assert.equal(writes(),0)
 const booked=await turn('explicit-user-yes','हाँ')
 assert.equal(booked.booked,true);assert.match(booked.reply,/बुक हो गई/)
 assert.equal(sent.at(-1).event_type,'function_result')
 assert.equal(sent.at(-1).name,'school_visit_dialogue')
 assert.equal(sent.at(-1).call_id,'call-explicit-user-yes')
 assert.equal(sent.at(-1).is_error,false)
 assert.equal(sent.at(-1).result.booking_confirmed,true)
 assert.equal(writes(),1);assert.equal((await read()).leads.length,1)
 const lead=(await read()).leads[0];assert.equal(lead.parent_name,'Dev Demo');assert.equal(lead.preferred_contact_channel,'none')
 // Replayed call or transcript and repeated actual user request cannot duplicate.
 const n=sent.length;call('call-explicit-user-yes');await tool.finish('explicit-user-yes','हाँ');assert.equal(sent.length,n)
 await turn('repeat','book karo');assert.match(sent.at(-1).result.reply,/पहले से/)
 assert.equal(writes(),1)
 active=false;tool.begin('inactive');call('inactive-call');await tool.finish('inactive','हाँ')
 assert.equal(writes(),1)
 await raw('erase',{id:lead.id})
}))
test('native explicit full consent can confirm after tool prompt, but stopped session and failed tool send cannot',()=>run(async({make,writes,read,raw})=>{
 const agent=make(),sent=[];let active=true,failSend=false
 const tool=globalThis.aarohiCreateNativeVisitTool({process:(t,c)=>agent.handle(t,c),isActive:()=>active,send:e=>{if(failSend)throw Error('channel closed');sent.push(e)}})
 const turn=async(id,text)=>{tool.begin(id);tool.call({name:'school_visit_dialogue',call_id:'c-'+id,arguments:'{}'});await tool.finish(id,text)}
 await turn('start','Book a school visit for Class 5 in 2027–28');await turn('alias','Tara Demo')
 failSend=true;await turn('slot','slot 1')
 failSend=false;await turn('blocked','हाँ, 30 दिन सेव करके बुक करें');assert.equal(writes(),0)
 assert.equal(sent.at(-1).result.awaiting_confirmation,true)
 const validConsent='हाँ, 30 दिन सेव करके बुक करें'
 await turn('valid',validConsent);assert.equal(writes(),1)
 assert.equal(sent.at(-1).result.booking_confirmed,true)
 active=false;await turn('stopped','हाँ');assert.equal(writes(),1)
 const l=(await read()).leads[0];await raw('erase',{id:l.id})
}))
