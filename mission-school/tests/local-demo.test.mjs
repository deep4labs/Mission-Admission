import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {startLocal,smokeSummary} from '../integrations/local-demo.mjs'
import {LIVE_CONSENT_VERSION} from '../apps/api/gemini-live.mjs'
const key='synthetic-fixture-for-mocked-tests'
test('local demo serves assets, uses disposable SQLite and never enables external AI',async t=>{
 const app=await startLocal()
 t.after(()=>app.close())
 assert.match(app.origin,/^http:\/\/127\.0\.0\.1:\d+$/)
 for(const path of ['/','/live-voice.js','/live-audio-worklet.js','/app.js','/style.css','/aarohi.png']){
  const res=await fetch(app.origin+path)
  assert.equal(res.status,200)
  assert.ok((await res.arrayBuffer()).byteLength>100)
 }
 assert.equal((await (await fetch(app.origin+'/healthz')).json()).storage,'sqlite')
 const opts=await (await fetch(app.origin+'/api/options')).json()
 assert.equal(opts.aiReady,false);assert.notEqual(opts.liveAvailable,true)
 await assert.rejects(app.runAgent())
})
test('local Live startup requires explicit confirmation, mode and a dedicated key',async()=>{
 await assert.rejects(startLocal({mode:'mic',key}))
 await assert.rejects(startLocal({mode:'smoke',confirmed:true}))
 await assert.rejects(startLocal({mode:'production'}))
})
test('a single private pairing can be approved locally without issuing a token or accessing a microphone',async t=>{
 let calls=0
 const app=await startLocal({mode:'mic',key,confirmed:true,liveFetch:async()=>{calls++;throw Error()}})
 t.after(()=>app.close())
 const o=await fetch(app.origin+'/api/options')
 assert.equal((await o.json()).liveAvailable,true)
 const session_id=randomUUID()
 const post=async(op,data)=>fetch(app.origin+'/api/live/'+op,{method:'POST',headers:{
  'Content-Type':'application/json',Origin:app.origin,Cookie:o.headers.get('set-cookie').split(';')[0]
 },body:JSON.stringify({session_id,...data})})
 const r=await post('pair',{allowAI:true,voiceConsent:true,syntheticAdult:true,language:'hi',consentVersion:LIVE_CONSENT_VERSION})
 assert.equal(r.status,200)
 const {pairCode}=await r.json()
 assert.deepEqual(await app.runAgent(pairCode),{approved:true})
 assert.equal((await (await post('pair-status',{})).json()).status,'approved')
 assert.deepEqual(await app.runAgent(pairCode),{approved:false})
 assert.equal(calls,0)
})
test('upstream failure is summarized without leaking provider diagnostics or retrying',async t=>{
 let calls=0
 const app=await startLocal({mode:'smoke',key,confirmed:true,liveFetch:async()=>{calls++;return {ok:false,status:403}}})
 t.after(()=>app.close())
 const summary=await app.runAgent()
 assert.equal(calls,1);assert.equal(summary.result,'INCOMPLETE');assert.equal(summary.withAudio,0)
 assert.ok(!JSON.stringify(summary).includes(key))
})
test('completed turns with missing audio are incomplete, transcripts never enter shareable results',()=>{
 const data={allCompleted:true,results:Array.from({length:5},()=>({completed:true,audioBytes:320,outputTranscript:'private'}))}
 const good=smokeSummary(JSON.stringify(data),0)
 assert.equal(good.result,'AUDIO_RECEIVED');assert.equal(good.physicalMicTested,false)
 assert.ok(!JSON.stringify(good).includes('private'))
 data.results[3].audioBytes=0
 assert.equal(smokeSummary(JSON.stringify(data),0).result,'INCOMPLETE')
 assert.equal(smokeSummary('not-json',1).result,'INCOMPLETE')
})
