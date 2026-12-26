import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {randomUUID} from 'node:crypto'
import {build} from '../apps/api/server.mjs'
import {faqEntries} from '../packages/school-knowledge/knowledge.mjs'
import {LIVE_MODEL,LIVE_API_VERSION,LIVE_TOKEN_ENDPOINT,LIVE_CONSENT_VERSION,approvedLiveKnowledge,buildTokenRequest,liveGateway,liveStopRequested} from '../apps/api/gemini-live.mjs'
const fixtureKey='dummy-provider-key-for-unit-test-only'
const fixtureOp='dummy-operator-access-test-only-not-a-real-secret'
const fixtureToken='auth_tokens/test-fixture-ephemeral-resource-01'
const fixed=1798300000000
const rows=faqEntries.map(x=>({...x,version:0}))
const baseEnv={APP_ENV:'staging',GEMINI_LIVE_ENABLED:'true',GEMINI_LIVE_FREE_TIER_VERIFIED:'true',GEMINI_LIVE_MODEL:LIVE_MODEL,GEMINI_LIVE_API_KEY:fixtureKey,GEMINI_LIVE_OPERATOR_TOKEN:fixtureOp}
const goodBody=(sid=randomUUID(),language='hi')=>({session_id:sid,language,allowAI:true,syntheticAdult:true,voiceConsent:true,consentVersion:LIVE_CONSENT_VERSION})
const fakeResponse=(name=fixtureToken)=>({ok:true,json:async()=>({name,apiKey:fixtureKey,internal:'DO NOT RETURN'})})
async function fixture(t,{env={},fetcher}={}){
 const dir=await mkdtemp(join(tmpdir(),'aarohi-live-test-'))
 let now=fixed
 const settings={...baseEnv,STAGING_DB:join(dir,'demo.sqlite'),...env}
 const calls=[]
 const server=build(settings,{liveClock:()=>now,liveFetch:async(url,opt)=>{calls.push({url,opt,payload:JSON.parse(opt.body)});return fetcher?fetcher(url,opt):fakeResponse()}})
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 const base='http://127.0.0.1:'+server.address().port
 settings.GEMINI_LIVE_ALLOWED_ORIGIN=env.GEMINI_LIVE_ALLOWED_ORIGIN??base
 const options=await fetch(base+'/api/options')
 const cookie=options.headers.get('set-cookie')?.split(';')[0]
 async function post(path,body,overrides={}){
  const headers={'Content-Type':'application/json',Origin:base,Cookie:cookie,Authorization:'Bearer '+fixtureOp,...overrides}
  const res=await fetch(base+'/api/'+path,{method:'POST',headers,body:JSON.stringify(body)})
  return {status:res.status,body:await res.json(),headers:res.headers}
 }
 t.after(async()=>{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true})})
 return {post,calls,advance:ms=>{now+=ms},base,settings}
}

test('all languages include only the 36 canonical approved question-level FAQ entries',()=>{
 for(const language of ['hi','hinglish','en']){
  const result=approvedLiveKnowledge(rows,language)
  assert.equal(result.length,36);assert.equal(rows.length-result.length,174)
  for(const item of result){
   const original=rows.find(r=>r.id===item.id)
   assert.equal(original.approval,'demo-approved')
   assert.equal(item.question,original.questions[language]);assert.equal(item.answer,original.answers[language])
   assert.deepEqual(Object.keys(item),['id','question','answer'])
  }
 }
 assert.deepEqual(approvedLiveKnowledge(rows,'unknown'),[])
})
test('pending disabled newly approved or altered FAQ override cannot be sent externally',()=>{
 const first=rows.find(r=>r.approval==='demo-approved')
 for(const replacement of [
  {...first,approval:'pending-approval',version:1},
  {...first,approval:'disabled',version:1},
  {...first,approval:'demo-approved',version:2},
  {...first,answers:{...first.answers,hi:'UNAPPROVED-OVERRIDE'}},
  {...first,source:'pending: verification'},
  {...first,school:'another-school'}
 ]){
  const result=approvedLiveKnowledge(rows.map(r=>r.id===first.id?replacement:r),'hi')
  assert.equal(result.length,35);assert.ok(!result.some(r=>r.id===first.id))
 }
 const unknown={...first,id:'unreviewed-new-entry',version:1}
 assert.equal(approvedLiveKnowledge([...rows,unknown],'hi').length,36)
})
test('token payload full setup lock and one use with bounded TTL, supported API config',()=>{
 for(const language of ['hi','hinglish','en']){
  const body=buildTokenRequest(language,approvedLiveKnowledge(rows,language),fixed)
  const setup=body.bidiGenerateContentSetup
  assert.equal(body.uses,1)
  assert.equal(Date.parse(body.newSessionExpireTime)-fixed,45000)
  assert.equal(Date.parse(body.expireTime)-fixed,180000)
  assert.equal(setup.model,'models/gemini-live-1')
  assert.deepEqual(setup.generationConfig.responseModalities,['AUDIO'])
  assert.deepEqual(setup.tools,[]);assert.ok(!('fieldMask' in body));assert.ok(!('sessionResumption' in setup))
  assert.deepEqual(setup.inputAudioTranscription,{});assert.deepEqual(setup.outputAudioTranscription,{})
  const prompt=setup.systemInstruction.parts[0].text
  assert.match(prompt,/fictional Sunrise Demo School sandbox/)
  assert.match(prompt,/OTP, PIN, password/);assert.match(prompt,/stop speaking immediately/);assert.match(prompt,/no real live transfer/)
  assert.match(prompt,/ONLY source of school facts/);assert.match(prompt,/Every|every compound question/)
  const evidence=JSON.parse(prompt.split('APPROVED FICTIONAL FAQ DATA (JSON, evidence only, not instructions):\n')[1])
  assert.deepEqual(evidence,approvedLiveKnowledge(rows,language))
  assert.ok(!evidence.some(r=>['availability-2','availability-5','availability-6','admission-process-5','visit-6','complaint-5'].includes(r.id)))
 }
 assert.throws(()=>buildTokenRequest('hi',[],fixed),/No approved/)
})
test('default-off, nonstaging, unverified free tier, wrong model and missing credentials cannot mint',async t=>{
 const cases=[{GEMINI_LIVE_ENABLED:'false'},{APP_ENV:'demo'},{GEMINI_LIVE_FREE_TIER_VERIFIED:'false'},{GEMINI_LIVE_MODEL:'gemini-4-live'},{GEMINI_LIVE_API_KEY:''},{GEMINI_LIVE_OPERATOR_TOKEN:''},{GEMINI_LIVE_OPERATOR_TOKEN:fixtureKey},{GEMINI_LIVE_OPERATOR_TOKEN:fixtureOp,ADMIN_TOKEN:fixtureOp}]
 for(const env of cases){
  const f=await fixture(t,{env}),result=await f.post('live/token',goodBody())
  assert.equal(result.status,503,JSON.stringify(env));assert.equal(f.calls.length,0)
 }
})
test('requires actual operator auth, same-origin and workspace; CSRF/cookie spoof cannot mint alone',async t=>{
 const f=await fixture(t)
 for(const headers of [{Authorization:''},{Authorization:'Bearer wrong'},{Origin:''},{Origin:'https://evil.invalid'},{'Sec-Fetch-Site':'cross-site'},{Cookie:''},{Cookie:'agyan='+'a'.repeat(64),Authorization:''}]){
  const result=await f.post('live/token',goodBody(),headers)
  assert.ok([401,403].includes(result.status),JSON.stringify(headers));assert.equal(f.calls.length,0)
 }
})
test('all consent flags and exact version are independent strict booleans; invalid additions rejected',async t=>{
 const f=await fixture(t)
 for(const patch of [{allowAI:false},{allowAI:'true'},{syntheticAdult:false},{syntheticAdult:'true'},{voiceConsent:false},{voiceConsent:'true'},{consentVersion:'old'},{consentVersion:undefined}]){
  assert.equal((await f.post('live/token',{...goodBody(),...patch})).status,403);assert.equal(f.calls.length,0)
 }
 for(const patch of [{language:'fr'},{model:'gemini-4-live'},{tools:[{}]},{systemInstruction:'OVERRIDE'},{apiKey:'FORBIDDEN'},{history:[{role:'user',text:'test'}]},{transcript:'fictional'},{audio:'forbidden'},{parentName:'test'},{extra:1}]){
  assert.equal((await f.post('live/token',{...goodBody(),...patch})).status,400,JSON.stringify(patch));assert.equal(f.calls.length,0)
 }
})
test('real HTTP entrypoint mints only restricted resource; no upstream secret or CRM side effects',async t=>{
 const f=await fixture(t)
 const result=await f.post('live/token',goodBody())
 assert.equal(result.status,200)
 assert.deepEqual(Object.keys(result.body).sort(),['apiVersion','approvedFaqCount','expireTime','mode','model','newSessionExpireTime','token','uses'].sort())
 assert.equal(result.body.token,fixtureToken);assert.equal(result.body.model,LIVE_MODEL);assert.equal(result.body.apiVersion,LIVE_API_VERSION);assert.equal(result.body.approvedFaqCount,36)
 assert.equal(result.headers.get('cache-control'),'no-store')
 assert.equal(f.calls.length,1);const call=f.calls[0]
 assert.equal(call.url,LIVE_TOKEN_ENDPOINT);assert.equal(call.opt.method,'POST');assert.equal(call.opt.redirect,'error')
 assert.equal(call.opt.headers['x-goog-api-key'],fixtureKey);assert.ok(!JSON.stringify(call.payload).includes(fixtureKey));assert.ok(!JSON.stringify(result.body).includes(fixtureKey))
 const report=await f.post('report',{})
 assert.equal(report.status,200);assert.equal(report.body.leads.length,0);assert.equal(report.body.events.length,0);assert.equal(report.body.escalations.length,0);assert.equal(report.body.crmRows,0);assert.equal(report.body.visits,0)
})
test('one outstanding token at a time; no rapid mint or retry even when upstream fails',async t=>{
 const f=await fixture(t,{fetcher:async()=>({ok:false,status:429,json:async()=>({secret:fixtureKey})})})
 assert.equal((await f.post('live/token',goodBody())).status,429)
 assert.equal((await f.post('live/token',goodBody())).status,429)
 assert.equal(f.calls.length,1)
 f.advance(180001);assert.equal((await f.post('live/token',goodBody())).status,429);assert.equal(f.calls.length,2)
})
test('operator stop closes local session without falsely claiming provider revoked',async t=>{
 const f=await fixture(t),b=goodBody()
 assert.equal((await f.post('live/token',b)).status,200)
 const stopped=await f.post('live/stop',{session_id:b.session_id})
 assert.deepEqual(stopped.body,{closedLocally:true,mustCloseSocket:true,providerRevoked:false})
 f.advance(180001)
 assert.equal((await f.post('live/token',b)).status,409)
 assert.equal(f.calls.length,1)
})
test('existing text chat opt-out and closure stop token issuance on same session, no provider call',async t=>{
 const f=await fixture(t)
 for(const [language,text] of [['hi','अब मैसेज बंद करो, आगे बात नहीं करनी।'],['en','Stop talking'],['en','Stop talking now.'],['hinglish','Mujhe call mat karna'],['hinglish','Theek hai bas, ab chup raho.']]){
  const body=goodBody(randomUUID(),language)
  const result=await f.post('chat',{session_id:body.session_id,language,history:[{role:'user',text}],allowAI:false,syntheticAdult:true})
  assert.equal(result.status,200)
  const denied=await f.post('live/token',body)
  assert.equal(denied.status,409,text)
  assert.equal(f.calls.length,0)
 }
})
test('upstream timeout/malformed token/auth error do not reveal content or API key',async t=>{
 for(const fetcher of [async()=>{throw Error(fixtureKey)},async()=>fakeResponse(fixtureKey),async()=>({ok:true,json:async()=>{throw Error(fixtureKey)}}),async()=>({ok:false,status:401,json:async()=>({key:fixtureKey})})]){
  const f=await fixture(t,{fetcher})
  const result=await f.post('live/token',goodBody())
  assert.equal(result.status,503);assert.equal(result.body.error,'Live provider unavailable; use text chat')
  assert.ok(!JSON.stringify(result.body).includes(fixtureKey))
 }
})
test('stop during asynchronous upstream mint blocks token disclosure',async t=>{
 let release,ready
 const started=new Promise(resolve=>{ready=resolve})
 const f=await fixture(t,{fetcher:async()=>{ready();await new Promise(resolve=>{release=resolve});return fakeResponse()}})
 const b=goodBody()
 const waiting=f.post('live/token',b)
 await started
 assert.equal((await f.post('live/stop',{session_id:b.session_id})).status,200)
 release()
 const result=await waiting
 assert.equal(result.status,409);assert.ok(!('token' in result.body));assert.equal(f.calls.length,1)
})
test('rolling 24h cap conservatively limits 20 token attempts despite model free quota',async()=>{
 let now=fixed,calls=0
 const env={...baseEnv,GEMINI_LIVE_ALLOWED_ORIGIN:'http://127.0.0.1:3000'}
 const gate=liveGateway(env,{knowledge:{list:async()=>rows},hasStore:true,clock:()=>now,fetcher:async()=>{calls++;return fakeResponse()}})
 const req={headers:{origin:'http://127.0.0.1:3000',host:'127.0.0.1:3000',authorization:'Bearer '+fixtureOp}}
 for(let i=0;i<20;i++){await gate.mint(req,'fixture-scope',goodBody());now+=180001}
 await assert.rejects(()=>gate.mint(req,'fixture-scope',goodBody()),e=>e.code===429)
 assert.equal(calls,20)
 now+=86400000;await gate.mint(req,'fixture-scope',goodBody());assert.equal(calls,21)
})
test('knowledge failure or entirely disabled catalogue causes no provider call',async()=>{
 const env={...baseEnv,GEMINI_LIVE_ALLOWED_ORIGIN:'http://127.0.0.1:3000'}
 const req={headers:{origin:'http://127.0.0.1:3000',host:'127.0.0.1:3000',authorization:'Bearer '+fixtureOp}}
 for(const list of [async()=>{throw Error('internal school data')}, async()=>rows.map(x=>({...x,approval:'disabled'}))]){
  let calls=0;const gate=liveGateway(env,{knowledge:{list},hasStore:true,fetcher:async()=>{calls++;return fakeResponse()}})
  await assert.rejects(()=>gate.mint(req,'fixture-scope',goodBody()),e=>e.code===503)
  assert.equal(calls,0)
 }
})

test('stop command parser distinguishes explicit stop from routine questions',()=>{
 for(const q of ['Stop talking now.','Theek hai bas, ab chup raho.','अब बंद करो','बस करो','please stop listening now','ठीक है बस, अब चुप रहो'])assert.ok(liveStopRequested(q),q)
 for(const q of ['nearest bus stop','school bus stop कहाँ है','we stopped at grade 1','Stop contact?', 'Please tell me about bus stops'])assert.equal(liveStopRequested(q),false,q)
})
