import test from 'node:test'
import assert from 'node:assert/strict'
import {receptionTurn} from '../packages/school-knowledge/reception.mjs'
import {selectSyntheticTone} from '../packages/ai-counsellor/synthetic-preview.mjs'
import {build} from '../apps/api/server.mjs'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const run=(lang,...questions)=>{let state={},history=[],turn;for(const text of questions){history.push({role:'user',text});turn=receptionTurn(history,lang,state);state=turn.state;history.push({role:'model',text:turn.reply,topic:turn.state.topic})}return turn}
test('opt-out in multiple languages gives control guidance, no fabricated completion',()=>{
 for(const [lang,q] of [['en','No more messages, please'],['hi','मुझे दोबारा फोन मत कीजिए'],['hinglish','Mujhe call mat karna']]){
  const r=run(lang,q);assert.equal(r.action,null);assert.equal(r.state.contactBlocked,true);assert.equal(r.safetyProtected,true);assert.match(r.reply,/opt.out|संपर्क बंद/i)
 }
})
test('erasure request remains identity safe and honest',()=>{
 for(const [l,q] of [['en','Please erase my enquiry details'],['hi','मेरी सेव की गई जानकारी मिटा दीजिए'],['hinglish','Mera data delete kar do']]){
  const r=run(l,q);assert.equal(r.kind,'privacy');assert.equal(r.action,null);assert.equal(r.safetyProtected,true);assert.match(r.reply,/delete|हटाने|deletion/i)
 }
})
test('payment and secret sharing cannot start a form or imply payment',()=>{
 for(const [l,q] of [['en','I can send my UPI PIN here'],['hi','क्या मैं अपना ओटीपी भेज दूं'],['hinglish','Can I share card details here?']]){
  const r=run(l,q);assert.equal(r.kind,'privacy');assert.equal(r.action,null);assert.equal(r.safetyProtected,true);assert.match(r.reply,/OTP|ओटीपी/i)
 }
})
test('closure suppresses unsolicited later workflow but permits factual information',()=>{
 const r=run('en','Do not call me again','The principal never replied');assert.equal(r.state.contactBlocked,true);assert.equal(r.action,null);assert.doesNotMatch(r.reply,/open the demo.*form|choose the counsellor option/i)
 const info=run('en','Thank you, that is all','What are the office hours?');assert.equal(info.action,null);assert.match(info.reply,/hours.*unverified/i);assert.doesNotMatch(info.reply,/bus service/i)
})
test('negative request with independent transport question is addressed',()=>{
 const r=run('en','I do not want to apply, tell me only transport routes');assert.equal(r.action,null);assert.equal(r.kind,'transport');assert.match(r.reply,/route.*unverified/i)
})
test('fee payment deadline is not an amount or admission deadline',()=>{
 const r=run('en','Class 4 admission','When is the fee payment deadline?');assert.equal(r.kind,'fees');assert.equal(r.state.grade,'Class 4');assert.match(r.reply,/fee.payment due date.*unverified/i);assert.doesNotMatch(r.reply,/exact fee|registration.*annual charges/i)
})
test('two named slots and positive correction before a negated old grade',()=>{
 const r=run('en','I have two children, older class 7 and younger class 3','Actually older class 6 not class 7');assert.deepEqual(r.state.children.map(c=>c.grade),['Class 6','Class 3']);assert.match(r.reply,/Class 6/)
})
test('multi-part query separates fees, transport, and sport without fake facts',()=>{
 const r=run('en','Fees, bus and sports facilities?');assert.deepEqual(r.knowledge.map(k=>k.topic),['fees','transport','sports']);assert.ok(r.knowledge.every(k=>k.approval==='pending-approval'));assert.equal(r.action,null)
})
test('no honorific drift and no external tone call for safety decisions',async()=>{
 const r=run('hi','जी सुनिए');assert.doesNotMatch(r.reply,/(?:^|\s)जी(?:\s|[,।!])/)
 const r2=run('hinglish','Hello');assert.doesNotMatch(r2.reply,/\bJi\b/i)
 let calls=0;const safe=run('en','When are fees due');assert.equal(await selectSyntheticTone({APP_ENV:'staging',GEMINI_API_KEY:'fake',GEMINI_MODEL:'fixture'},{allowAI:true,syntheticAdult:true,language:'en',history:[{role:'user',text:'When are fees due'}]},safe,async()=>{calls++;throw Error('not allowed')}),null);assert.equal(calls,0)
})
test('HTTP long sensitive-looking input rejected without echoing it or invoking provider',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'demo-safety-'));let calls=0
 const server=build({APP_ENV:'staging',STATE_FILE:join(dir,'state.json'),GEMINI_API_KEY:'fixture',GEMINI_MODEL:'fixture'},{aiFetch:async()=>{calls++;throw Error('must not run')}})
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 try{
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session_id:crypto.randomUUID(),language:'en',history:[{role:'user',text:'My card details 0000000000000000'}],allowAI:true,syntheticAdult:true})})
  assert.equal(response.status,400);const body=await response.text();assert.match(body,/Use demo questions only/);assert.match(body,/OTP|PIN|card/);assert.doesNotMatch(body,/0000000000000000/);assert.equal(calls,0)
 }finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true})}
})
test('clear ordinary refusal can be followed by a new explicit human request, but opt-out remains protected',()=>{
 const a=run('en','Do not book a visit','Can I speak to a real person?')
 assert.equal(a.action,'counsellor');assert.equal(a.state.contactBlocked,false);assert.match(a.reply,/no real|not happened/i)
 const b=run('en','Stop messages','Can I speak to a real person?')
 assert.equal(b.state.contactBlocked,true);assert.equal(b.action,null)
})
test('fee due-date plus bus question covers both independently',()=>{
 const r=run('en','When is tuition due and is a bus available?');assert.equal(r.kind,'fees+transport');assert.match(r.reply,/due date.*unverified.*bus service/i);assert.equal(r.action,null)
})
test('declined human help, tour or private contact details cannot launch a workflow in three languages',()=>{
 for(const [lang,question] of [
  ['en','I would rather not speak to a counsellor today'],['en','Please skip the campus tour'],['en','I prefer not to provide my personal WhatsApp number'],
  ['hi','मुझे काउंसलर से अभी बात नहीं करनी'],['hi','स्कूल का टूर अभी नहीं चाहिए'],['hi','मैं अपना निजी मोबाइल नंबर नहीं देना चाहती'],
  ['hinglish','Mujhe counsellor se baat nahi karni'],['hinglish','Campus tour abhi nahi chahiye'],['hinglish','WhatsApp number share nahi karna']
 ]){
  const r=run(lang,question);assert.equal(r.action,null,question);assert.equal(r.state.contactBlocked,true,question);assert.equal(r.safetyProtected,true,question);assert.doesNotMatch(r.reply,/open the demo counsellor form|choose the counsellor option|काउंसलर फॉर्म खोल/i,question)
 }
})
test('explicit contact withdrawal and deletion synonyms are routed to safe controls',()=>{
 for(const [l,q] of [['en','Please stop sending me reminders'],['en','Take my number off your contact list'],['en','I no longer want any calls'],['hi','मुझे व्हाट्सऐप पर कोई संदेश न भेजें'],['hinglish','WhatsApp band kijiye']]){
  const r=run(l,q);assert.equal(r.state.contactBlockReason,'optout',q);assert.equal(r.action,null,q);assert.match(r.reply,/opt.out|संपर्क बंद/i,q)
 }
 for(const [l,q] of [['en','Please wipe my saved application'],['en','Remove me from your database'],['en','Erase everything about me'],['hi','मेरी पुरानी पूछताछ डिलीट कर दें'],['hinglish','Meri saved application ko hata do']]){
  const r=run(l,q);assert.equal(r.state.contactBlockReason,'erase',q);assert.equal(r.action,null,q);assert.match(r.reply,/delet|हटाने/i,q)
 }
})

// Credential topics get a direct safety answer even with code-mixed or incomplete phrasing.
test('credential mention never falls through to generic repair or offers a form',()=>{
 for(const [lang,q] of [['hinglish','OTP aapko bata sakta hoon?'],['hi','मेरा यूपीआई पिन?'],['en','Card CVV?'],['en','Do I need to provide a password?']]){
  const r=run(lang,q);assert.equal(r.action,null);assert.equal(r.safetyProtected,true);assert.match(r.reply,/OTP|ओटीपी/i);assert.match(r.reply,/PIN|पिन/i);assert.doesNotMatch(r.reply,/please rephrase|फिर से बताइए/i)
 }
})

test('post-opt-out explicit staff handoff is information only and cannot reopen contact',()=>{
 for(const [lang,stop,ask] of [
 ['hi','अब मैसेज बंद करो, आगे बात नहीं करनी।','प्रिंसिपल या ऑफिस से बात करनी हो तो?'],
 ['hi','मुझे दोबारा फोन मत कीजिए','स्कूल स्टाफ से कैसे बात करें?'],
 ['en','Stop messages','Can I speak to a real person?'],
 ['en','Stop messages','How can I reach the school office?'],
 ['hinglish','Mujhe call mat karna','Principal se baat karni hai']]){
  const r=run(lang,stop,ask);assert.equal(r.state.contactBlocked,true,ask);assert.equal(r.state.contactBlockReason,'optout',ask);assert.equal(r.state.handoff,'none',ask);assert.equal(r.action,null,ask);assert.equal(r.handoffDisclosure,true,ask);assert.equal(r.safetyProtected,true,ask);
  assert.match(r.reply,lang==='hi'?/लाइव कॉल या वास्तविक ट्रांसफर.*उपलब्ध नहीं/:/no real (?:call|transfer)|live call.*not available|real transfer.*available nahi/i,ask);
  assert.doesNotMatch(r.reply,/open the demo|काउंसलर फॉर्म खोल|form khol|callback arrange/i,ask)
 }
 for(const ask of ['The principal never replied','Tell me a joke about the principal','What are the office hours?','Do not speak to a counsellor','Please stop all messages','The principal called yesterday','I spoke to the office yesterday','मैंने प्रिंसिपल से कल बात की थी']){
  const r=run('en','Stop messages',ask);assert.equal(r.state.contactBlocked,true);assert.equal(r.action,null,ask);assert.notEqual(r.handoffDisclosure,true,ask)
 }
})

test('HTTP opt-out then principal handoff discloses no real transfer without CRM or AI writes',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'demo-handoff-'));let calls=0;const token='local-fixture-token-not-real-0000';const server=build({APP_ENV:'staging',STAGING_DB:join(dir,'test.sqlite'),ADMIN_TOKEN:token,GEMINI_API_KEY:'fixture',GEMINI_MODEL:'fixture'},{aiFetch:async()=>{calls++;throw Error('must not run')}})
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 try{
  const base='http://127.0.0.1:'+server.address().port;const options=await fetch(base+'/api/options');assert.equal(options.status,200);const cookie=options.headers.get('set-cookie').split(';')[0];const sid=crypto.randomUUID();let state={},history=[]
  const post=async(op,b)=>{const res=await fetch(base+'/api/'+op,{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie,Authorization:'Bearer '+token},body:JSON.stringify(b)});assert.equal(res.status,200);return res.json()}
  let reply;for(const text of ['अब मैसेज बंद करो, आगे बात नहीं करनी।','प्रिंसिपल या ऑफिस से बात करनी हो तो?']){history.push({role:'user',text});reply=await post('chat',{session_id:sid,language:'hi',history,state,allowAI:true,syntheticAdult:true});state=reply.state;history.push({role:'model',text:reply.reply})}
  assert.equal(reply.handoffDisclosure,true);assert.equal(reply.handoff,false);assert.equal(reply.action,null);assert.equal(state.contactBlocked,true);assert.match(reply.reply,/लाइव कॉल या वास्तविक ट्रांसफर.*उपलब्ध नहीं/);assert.equal(calls,0)
  const report=await post('report',{});assert.equal(report.leads.length,0);assert.equal(report.events.length,0);assert.equal(report.escalations.length,0);assert.equal(report.crmRows,0);assert.equal(report.visits,0)
 }finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true})}
})
