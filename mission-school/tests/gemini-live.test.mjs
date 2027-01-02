import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createLiveGateway,LIVE_MODEL} from '../apps/api/live.mjs'
const env={APP_ENV:'staging',GEMINI_LIVE_API_KEY:'synthetic-test-key-not-real',GEMINI_LIVE_DEMO_CODE:'synthetic-access-code'}
const sdp='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n'
const valid={allowLive:true,syntheticAdult:true,demo_code:env.GEMINI_LIVE_DEMO_CODE,language:'hi',offer_sdp:sdp}
const f=()=>{const calls=[];const mock=async(url,options)=>{
 calls.push({url,options,body:JSON.parse(options.body)})
 const value=url.endsWith('/interactions')?{id:'synthetic-id'}:url.endsWith('/auth_tokens')?{auth_token:'auth_tokens/'+'a'.repeat(64)}:{answer_sdp:sdp}
 return {ok:true,json:async()=>value}
};return {calls,mock}}
test('Gemini Live disabled unless a separate staging key and code are configured',async()=>{
 for(const config of [{}, {...env,APP_ENV:'production'}, {...env,GEMINI_LIVE_API_KEY:undefined,GEMINI_API_KEY:'unrelated-text-key'}]){
  const {calls,mock}=f(),g=createLiveGateway(config,mock)
  assert.equal(g.ready(),false);await assert.rejects(g.start(valid,'workspace'),e=>e.code===503);assert.equal(calls.length,0)
 }
})
test('Explicit adult voice consent, isolated workspace and access code required before provider request',async()=>{
 const {calls,mock}=f(),g=createLiveGateway(env,mock)
 for(const [data,scope] of [[{...valid,allowLive:false},'workspace'],[{...valid,syntheticAdult:false},'workspace'],[valid,null],[{...valid,demo_code:'incorrect'},'workspace']])
  await assert.rejects(g.start(data,scope),e=>e.code===403)
 assert.equal(calls.length,0)
})
test('Audio-only input and validated language; reject malformed or video SDP',async()=>{
 const {calls,mock}=f(),g=createLiveGateway(env,mock)
 for(const data of [{...valid,offer_sdp:'hi'},{...valid,offer_sdp:sdp+'m=video 9 UDP/TLS/RTP/SAVPF 96\r\n'},{...valid,language:'arbitrary'}])
  await assert.rejects(g.start(data,'work'),e=>e.code===400)
 assert.equal(calls.length,0)
})
test('Provider interaction is constrained, ephemeral token used for SDP, response never contains credentials',async()=>{
 const {calls,mock}=f(),g=createLiveGateway(env,mock)
 const result=await g.start(valid,'work')
 assert.equal(result.model,LIVE_MODEL);assert.equal(result.sessionLimit,180000);assert.equal(result.answer_sdp,sdp)
 assert.equal(calls.length,3);assert.equal(calls[0].body.store,false);assert.equal(calls[0].body.model,'gemini-live-1')
 assert.match(calls[0].body.system_instruction,/Never repeat a confirmed question/);assert.match(calls[0].body.system_instruction,/Never claim a reservation unless/)
 assert.deepEqual(calls[0].body.tools,[{type:'function',name:'school_visit_dialogue',description:'Retrieve the application’s authoritative fictional booking dialogue or receipt for the latest finalized visitor turn. Takes no user data or booking parameters. Never authorizes a write.',parameters:{type:'object',properties:{}}}])
 assert.equal(calls[0].options.headers['x-goog-api-key'],env.GEMINI_LIVE_API_KEY)
 assert.equal(calls[2].options.headers['x-goog-api-key'],undefined);assert.match(calls[2].url,/:webrtc\?auth_token=/)
 assert.doesNotMatch(JSON.stringify(result),/synthetic-test-key|auth_tokens|synthetic-access-code/)
})
test('Cooldown and per-workspace quota prevent uncontrolled free demo calls',async()=>{
 let now=Date.now();const {calls,mock}=f(),g=createLiveGateway(env,mock,()=>now)
 await g.start(valid,'work')
 await assert.rejects(g.start(valid,'work'),e=>e.code===429)
 for(let i=0;i<4;i++){now+=21000;await g.start(valid,'work')}
 now+=21000;await assert.rejects(g.start(valid,'work'),e=>e.code===429)
 assert.equal(calls.length,15)
})
test('Provider failure gives redacted error and never falls back to text key or paid model',async()=>{
 const mock=async()=>({ok:false,status:429,json:async()=>({error:'secret provider details'})})
 const g=createLiveGateway(env,mock)
 await assert.rejects(g.start(valid,'work'),e=>e.code===429&&!e.message.includes('secret'))
})
