import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {build} from '../apps/api/server.mjs'
import {LIVE_MODEL,LIVE_CONSENT_VERSION} from '../apps/api/gemini-live.mjs'
const operator='fixture-admin-operator-long-not-real-secret'
const key='fixture-provider-key-not-real'
const body=(id=randomUUID(),lang='hi')=>({session_id:id,language:lang,allowAI:true,voiceConsent:true,syntheticAdult:true,consentVersion:LIVE_CONSENT_VERSION})
async function fixture(t,{browser=true}={}){
 let now=1798300000000,calls=0
 const dir=await mkdtemp(join(tmpdir(),'aarohi-browser-gate-'))
 const env={APP_ENV:'staging',STAGING_DB:join(dir,'demo.sqlite'),GEMINI_LIVE_ENABLED:'true',GEMINI_LIVE_BROWSER_ENABLED:browser?'true':'false',GEMINI_LIVE_FREE_TIER_VERIFIED:'true',GEMINI_LIVE_MODEL:LIVE_MODEL,GEMINI_LIVE_API_KEY:key,GEMINI_LIVE_OPERATOR_TOKEN:operator}
 const server=build(env,{liveClock:()=>now,liveFetch:async()=>{calls++;return{ok:true,json:async()=>({name:'auth_tokens/fixture-only-ephemeral-00001'})}}})
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 const base='http://127.0.0.1:'+server.address().port;env.GEMINI_LIVE_ALLOWED_ORIGIN=base
 async function workspace(){const res=await fetch(base+'/api/options');return {cookie:res.headers.get('set-cookie')?.split(';')[0],opts:await res.json()}}
 async function post(op,b,w,auth=false,extra={}){
  const res=await fetch(base+'/api/'+op,{method:'POST',headers:{'Content-Type':'application/json',Origin:base,Cookie:w.cookie,...(auth?{Authorization:'Bearer '+operator}:{}),...extra},body:JSON.stringify(b)})
  return {status:res.status,body:await res.json()}
 }
 t.after(async()=>{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true})})
 return {workspace,post,base,calls:()=>calls,advance:ms=>now+=ms}
}
test('browser flag defaults unavailable even when Stage 2 control-plane token mint is enabled',async t=>{
 const f=await fixture(t,{browser:false}),w=await f.workspace()
 assert.equal(w.opts.liveAvailable,undefined)
 const page=await fetch(f.base+'/');assert.doesNotMatch(page.headers.get('content-security-policy'),/generativelanguage/)
 assert.equal((await f.post('live/pair',body(),w)).status,503)
 assert.equal((await f.post('live/token',body(),w)).status,403)
 assert.equal(f.calls(),0)
 const direct=await f.post('live/token',body(),w,true);assert.equal(direct.status,200)
 assert.equal(f.calls(),1)
})
test('explicit pairing never mints; only secret-bearing separate operator can approve exact browser session',async t=>{
 const f=await fixture(t),w=await f.workspace(),other=await f.workspace(),b=body()
 assert.equal(w.opts.liveAvailable,true)
 const page=await fetch(f.base+'/');assert.match(page.headers.get('content-security-policy'),/connect-src 'self' wss:\/\/generativelanguage\.googleapis\.com/)
 assert.equal((await f.post('live/pair',{...b,voiceConsent:false},w)).status,403)
 assert.equal((await f.post('live/pair',b,w,false,{Origin:'https://evil.invalid'})).status,403)
 const pair=await f.post('live/pair',b,w);assert.equal(pair.status,200)
 assert.match(pair.body.pairCode,/^[A-F0-9]{16}$/);assert.equal(f.calls(),0)
 const approval={session_id:randomUUID(),pairCode:pair.body.pairCode}
 assert.equal((await f.post('live/approve-pair',approval,other)).status,403)
 assert.equal((await f.post('live/token',b,w)).status,403)
 assert.equal((await f.post('live/pair-status',{session_id:b.session_id},w)).body.status,'pending')
 assert.equal((await f.post('live/approve-pair',approval,other,true)).status,200)
 assert.equal((await f.post('live/pair-status',{session_id:b.session_id},w)).body.status,'approved')
 assert.equal((await f.post('live/token',b,other)).status,403)
 assert.equal((await f.post('live/token',{...b,language:'en'},w)).status,403)
 assert.equal((await f.post('live/token',b,w)).status,200)
 assert.equal(f.calls(),1);assert.equal((await f.post('live/token',b,w)).status,403)
 assert.equal((await f.post('live/approve-pair',approval,other,true)).status,409)
 assert.equal((await f.post('live/stop',{session_id:b.session_id},w)).status,200)
 assert.equal((await f.post('live/pair-status',{session_id:b.session_id},w)).body.status,'closed')
 f.advance(180001);assert.equal((await f.post('live/pair',b,w)).status,409)
})
test('expired pairing, unapproved session, consent revocation and one-time grants fail closed',async t=>{
 const f=await fixture(t),w=await f.workspace(),operatorW=await f.workspace()
 const first=body(),p=await f.post('live/pair',first,w);f.advance(120001)
 assert.equal((await f.post('live/approve-pair',{session_id:randomUUID(),pairCode:p.body.pairCode},operatorW,true)).status,409)
 const second=body(),p2=await f.post('live/pair',second,w)
 assert.equal((await f.post('live/stop',{session_id:second.session_id},w)).status,200)
 assert.equal((await f.post('live/approve-pair',{session_id:randomUUID(),pairCode:p2.body.pairCode},operatorW,true)).status,409)
 const third=body(),p3=await f.post('live/pair',third,w)
 assert.equal((await f.post('live/approve-pair',{session_id:randomUUID(),pairCode:p3.body.pairCode},operatorW,true)).status,200)
 assert.equal((await f.post('live/token',{...third,syntheticAdult:false},w)).status,403)
 f.advance(180001)
 assert.equal((await f.post('live/token',third,w)).status,403)
 assert.equal(f.calls(),0)
})
test('candidate serves same-origin scripts and worklet with no credentials in public options or HTML',async t=>{
 const f=await fixture(t),w=await f.workspace()
 for(const file of ['/','/live-voice.js','/live-audio-worklet.js']){
  const r=await fetch(f.base+file);assert.equal(r.status,200)
  if(file.endsWith('.js'))assert.match(r.headers.get('content-type'),/text\/javascript/)
  assert.doesNotMatch(await r.text(),new RegExp(operator+'|'+key))
 }
 assert.doesNotMatch(JSON.stringify(w.opts),new RegExp(operator+'|'+key))
})
