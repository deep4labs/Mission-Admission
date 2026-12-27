import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import '../apps/web/live-voice.js'
const {create,stopRequested,likelySensitive}=globalThis.AarohiLiveVoice
const fixed=1798300000000
const token={model:'gemini-live-1',apiVersion:'v1beta',uses:1,mode:'synthetic-operator-only',token:'auth_tokens/fixture-ephemeral-only-111',expireTime:new Date(fixed+180000).toISOString(),newSessionExpireTime:new Date(fixed+45000).toISOString()}
const params={session_id:'synthetic-session',language:'hi',allowAI:true,syntheticAdult:true,voiceConsent:true}
const tick=()=>new Promise(r=>setImmediate(r))
const pcm=Buffer.alloc(3200,0).toString('base64')
function fixture({tokenRequest,mediaRequest,unsupported=false}={}){
 const states=[],ends=[],transcripts=[],requested=[],reported=[],sockets=[],contexts=[],worklets=[],mediaOptions=[],sources=[],timers=new Map()
 let time=fixed,id=0,allowed=true,interruptions=0,legacyRecognition=0
 const track={readyState:'live',stops:0,stop(){this.stops++;this.readyState='ended'},addEventListener(e,fn){this[e]=fn}}
 const stream={getTracks:()=>[track],getAudioTracks:()=>[track]}
 class Audio{
  constructor(){this.sampleRate=48000;this.currentTime=0;this.destination={};this.closed=0;this.audioWorklet={addModule:async path=>assert.equal(path,'/live-audio-worklet.js')};contexts.push(this)}
  async resume(){this.resumed=true}
  async close(){this.closed++}
  createMediaStreamSource(s){assert.equal(s,stream);return{connect(){},disconnect(){}}}
  createGain(){return{gain:{value:1},connect(){},disconnect(){}}}
  createBuffer(c,n,r){const f=new Float32Array(n);return {c,n,r,getChannelData:()=>f}}
  createBufferSource(){const s={started:false,stops:0,connect(){},disconnect(){},start(at){this.started=true;this.at=at},stop(){this.stops++}};sources.push(s);return s}
 }
 class Worklet{
  constructor(_ctx,name){assert.equal(name,'aarohi-live-pcm');this.port={onmessage:null,close(){this.closed=true}};worklets.push(this)}
  connect(){}disconnect(){this.disconnected=true}
  frame(data=new Uint8Array(3200).buffer){this.port.onmessage?.({data})}
 }
 class Socket{
  constructor(url){this.url=url;this.readyState=0;this.bufferedAmount=0;this.sent=[];this.closes=0;sockets.push(this)}
  send(text){assert.equal(this.readyState,1);this.sent.push(JSON.parse(text))}
  open(){this.readyState=1;this.onopen?.()}
  msg(data){this.onmessage?.({data:JSON.stringify(data)})}
  close(){this.closes++;this.readyState=3;this.onclose?.({code:1000})}
  fail(code=1006){this.readyState=3;this.onclose?.({code})}
 }
 const env={isSecureContext:!unsupported,navigator:{mediaDevices:{getUserMedia:async o=>{mediaOptions.push(o);return mediaRequest?mediaRequest():stream}}},AudioContext:Audio,AudioWorkletNode:Worklet,WebSocket:Socket,btoa,atob,SpeechRecognition:class{constructor(){legacyRecognition++}}}
 const controller=create({env,now:()=>time,setTimeout:(fn,ms)=>{const k=++id;timers.set(k,{fn,ms});return k},clearTimeout:k=>timers.delete(k),
  canContinue:()=>allowed,requestToken:async p=>{requested.push(p);return tokenRequest?tokenRequest():token},
  reportStop:sid=>{reported.push(sid)},onState:s=>states.push(s),onEnd:r=>ends.push(r),onTranscript:(i,o)=>transcripts.push({i,o}),onInterruption:()=>interruptions++})
 async function ready(){
  const starting=controller.start(params);await tick()
  const ws=sockets.at(-1);assert.ok(ws,'token obtained then socket');assert.equal(mediaOptions.length,0,'permission not requested before setup')
  ws.open();assert.deepEqual(ws.sent,[{setup:{model:'models/gemini-live-1'}}])
  ws.msg({setupComplete:{}});assert.equal(await starting,true)
  return ws
 }
 return {controller,ready,states,ends,transcripts,requested,reported,sockets,contexts,worklets,mediaOptions,sources,timers,track,stream,
  revoke:()=>allowed=false,interruptions:()=>interruptions,legacy:()=>legacyRecognition,
  expire:()=>{const hit=[...timers.values()].find(t=>t.ms>=170000);assert.ok(hit);hit.fn()}}
}
test('no consent or unsupported browser is inert: no provider, mic, context or legacy recognition',async()=>{
 const f=fixture();f.revoke()
 assert.equal(await f.controller.start(params),false);assert.equal(f.requested.length,0);assert.equal(f.mediaOptions.length,0);assert.equal(f.contexts.length,0)
 const unsupported=fixture({unsupported:true})
 assert.equal(await unsupported.controller.start(params),false);assert.deepEqual(unsupported.ends,['unsupported']);assert.equal(unsupported.requested.length,0);assert.equal(unsupported.legacy(),0)
})
test('explicit Live start sends only fixed setup and streamed PCM; no new connection on repeated start',async()=>{
 const f=fixture(),ws=await f.ready()
 assert.equal(f.controller.active(),true);assert.equal(f.mediaOptions.length,1);assert.equal(f.mediaOptions[0].video,false)
 assert.deepEqual(f.mediaOptions[0].audio,{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true})
 assert.match(ws.url,/^wss:\/\/generativelanguage\.googleapis\.com\/ws\/google\.ai\.generativelanguage\.v1beta\.GenerativeService\.BidiGenerateContentConstrained\?access_token=/)
 f.worklets[0].frame();assert.deepEqual(ws.sent.at(-1),{realtimeInput:{audio:{mimeType:'audio/pcm;rate=16000',data:pcm}}})
 assert.equal(await f.controller.start(params),false);assert.equal(f.requested.length,1);assert.equal(f.sockets.length,1);assert.equal(f.legacy(),0)
 f.controller.stop();await tick()
 assert.equal(f.track.stops,1);assert.equal(ws.closes,1);assert.equal(f.contexts[0].closed,1);assert.deepEqual(f.reported,[params.session_id])
})
test('provider barge-in stops every active/queued playback node and continues the same mic/socket',async()=>{
 const f=fixture(),ws=await f.ready()
 ws.msg({serverContent:{outputTranscription:{text:'पहला जवाब'},modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:pcm}},{inlineData:{mimeType:'audio/pcm;rate=24000',data:pcm}}]}}})
 await tick();assert.equal(f.sources.length,2);assert.ok(f.sources.every(s=>s.started));assert.equal(f.states.at(-1),'speaking')
 ws.msg({serverContent:{interrupted:true,inputTranscription:{text:'दूसरा सवाल'}}});await tick()
 assert.equal(f.interruptions(),1);assert.ok(f.sources.every(s=>s.stops===1));assert.equal(f.states.at(-1),'listening');assert.equal(f.controller.active(),true);assert.equal(f.track.stops,0)
 assert.deepEqual(f.transcripts.at(-1),{i:'दूसरा सवाल',o:''})
 f.worklets[0].frame();assert.equal(ws.sent.length,2);assert.equal(f.sockets.length,1);assert.equal(f.requested.length,1)
 f.controller.stop()
})
test('explicit stop closes capture/socket/playback immediately; stale frames and provider events cannot send or restart',async()=>{
 const f=fixture(),ws=await f.ready(),stale=f.worklets[0].port.onmessage
 ws.msg({serverContent:{modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:pcm}}]}}});await tick()
 f.controller.stop('stopped')
 assert.equal(f.controller.active(),false);assert.equal(f.track.stops,1);assert.equal(ws.closes,1);assert.equal(f.sources[0].stops,1);assert.equal(f.worklets[0].port.closed,true)
 const sent=ws.sent.length;stale({data:new Uint8Array(3200).buffer});ws.msg({serverContent:{outputTranscription:{text:'stale'},modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm',data:pcm}}]}}})
 f.controller.stop();await tick()
 assert.equal(ws.sent.length,sent);assert.equal(f.sources.length,1);assert.equal(f.sockets.length,1);assert.deepEqual(f.transcripts.at(-1),{i:'',o:''});assert.deepEqual(f.reported,[params.session_id])
})
test('stop while token fetch pending invalidates request and cannot connect when stale response arrives',async()=>{
 let release
 const f=fixture({tokenRequest:()=>new Promise(r=>{release=r})})
 const pending=f.controller.start(params);await tick()
 assert.equal(f.requested.length,1);f.controller.stop();assert.equal(f.contexts[0].closed,1)
 release(token);assert.equal(await pending,false);await tick()
 assert.equal(f.sockets.length,0);assert.equal(f.mediaOptions.length,0);assert.deepEqual(f.reported,[params.session_id])
})
test('stop while permission pending stops subsequently returned tracks and creates no worklet',async()=>{
 let release
 const f=fixture({mediaRequest:()=>new Promise(r=>{release=r})})
 const pending=f.controller.start(params);await tick()
 const ws=f.sockets[0];ws.open();ws.msg({setupComplete:{}});await tick()
 assert.equal(f.mediaOptions.length,1);f.controller.stop();release(f.stream)
 assert.equal(await pending,false);assert.equal(f.track.stops,1);assert.equal(f.worklets.length,0);assert.equal(ws.closes,1)
})
test('mic permission denial closes socket and does not retry or use legacy recognition',async()=>{
 const f=fixture({mediaRequest:async()=>{throw Error('denied')}})
 const pending=f.controller.start(params);await tick()
 const ws=f.sockets[0];ws.open();ws.msg({setupComplete:{}})
 assert.equal(await pending,false);await tick()
 assert.deepEqual(f.ends,['permission']);assert.equal(ws.closes,1);assert.equal(f.mediaOptions.length,1);assert.equal(f.requested.length,1);assert.equal(f.legacy(),0)
})
test('consent withdrawal during active stream immediately stops on next callback without sending that frame',async()=>{
 const f=fixture(),ws=await f.ready(),sent=ws.sent.length
 f.revoke();f.worklets[0].frame()
 assert.equal(ws.sent.length,sent);assert.equal(f.track.stops,1);assert.equal(ws.closes,1);assert.deepEqual(f.ends,['consent']);assert.equal(f.controller.active(),false)
})
test('quota, auth denial, malformed token and provider close never start or restart mic automatically',async()=>{
 for(const [error,reason] of [[429,'quota'],[403,'authorization'],[503,'network']]){
  const f=fixture({tokenRequest:async()=>{throw Object.assign(Error('fixture'),{status:error})}})
  assert.equal(await f.controller.start(params),false);assert.deepEqual(f.ends,[reason]);assert.equal(f.sockets.length,0);assert.equal(f.mediaOptions.length,0)
 }
 const malformed=fixture({tokenRequest:async()=>({...token,token:'permanent-key-should-not-connect'})})
 assert.equal(await malformed.controller.start(params),false);assert.equal(malformed.sockets.length,0);assert.deepEqual(malformed.ends,['provider'])
 const f=fixture(),ws=await f.ready();ws.fail(1013)
 assert.equal(f.track.stops,1);assert.deepEqual(f.ends,['quota']);assert.equal(f.sockets.length,1)
})
test('slow network backpressure, go-away and unexpected tool call close instead of reconnecting',async()=>{
 for(const kind of ['backpressure','goAway','toolCall']){
  const f=fixture(),ws=await f.ready()
  if(kind==='backpressure'){ws.bufferedAmount=150000;f.worklets[0].frame()}
  else{ws.msg({[kind]:{}});await tick()}
  assert.equal(f.controller.active(),false);assert.equal(f.track.stops,1);assert.equal(f.sockets.length,1)
 }
})
test('spoken stop and suspected private transcript close locally; no sensitive output displayed',async()=>{
 for(const [input,reason] of [['Stop talking now.','spoken-stop'],['अब बंद करो','spoken-stop'],['my fictional OTP is 123456','private']]){
  const f=fixture(),ws=await f.ready();ws.msg({serverContent:{inputTranscription:{text:input}}});await tick()
  assert.deepEqual(f.ends,[reason]);assert.equal(f.track.stops,1);assert.ok(!f.transcripts.some(x=>x.i===input))
 }
 const f=fixture(),ws=await f.ready();ws.msg({serverContent:{outputTranscription:{text:'example@invalid.test'}}});await tick()
 assert.deepEqual(f.ends,['private']);assert.ok(!f.transcripts.some(x=>x.o.includes('@')))
 assert.equal(stopRequested('nearest bus stop'),false);assert.equal(stopRequested('बस का स्टॉप कहां है'),false);assert.equal(stopRequested('Mujhe call mat karna'),true);assert.equal(stopRequested('please stop now'),true);assert.equal(stopRequested('ab ruk jao'),true)
 assert.equal(likelySensitive('Class 8'),false)
})
test('token expiry ends session; no resumption or second token',async()=>{
 const f=fixture(),ws=await f.ready();f.expire();await tick()
 assert.equal(f.controller.active(),false);assert.equal(ws.closes,1);assert.equal(f.track.stops,1);assert.deepEqual(f.ends,['expiry']);assert.equal(f.requested.length,1)
})
test('worklet emits correctly sized mono little-endian PCM at 16kHz for 48k and 44.1k sources',()=>{
 const source=readFileSync('apps/web/live-audio-worklet.js','utf8')
 for(const sampleRate of [48000,44100]){
  let Processor,packets=[]
  const ctx={sampleRate,AudioWorkletProcessor:class{constructor(){this.port={postMessage:b=>packets.push(b)}}},registerProcessor:(name,cls)=>{assert.equal(name,'aarohi-live-pcm');Processor=cls}}
  vm.runInNewContext(source,ctx);const worklet=new Processor()
  const input=new Float32Array(sampleRate/10).fill(.5)
  for(let off=0;off<input.length;off+=128){const out=new Float32Array(128).fill(1);assert.equal(worklet.process([[input.subarray(off,off+128)]],[[out]]),true);assert.ok(out.every(n=>n===0))}
  assert.equal(packets.length,1);assert.equal(packets[0].byteLength,3200);const data=new DataView(packets[0]);assert.equal(data.getInt16(0,true),16384);assert.equal(data.getInt16(3198,true),16384)
 }
})

// Confirmed regression: provider interruption must not concatenate a new stop
// request with the preceding question or discard split stop transcription.
test('spoken stop in barge-in after earlier question closes the active session',async()=>{
 const f=fixture(),ws=await f.ready();
 ws.msg({serverContent:{inputTranscription:{text:'What are the fees?',finished:true}}});await tick()
 ws.msg({serverContent:{modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:pcm}}]}}});await tick()
 ws.msg({serverContent:{interrupted:true,inputTranscription:{text:'stop'}}});await tick()
 assert.deepEqual(f.ends,['spoken-stop']);assert.equal(f.track.stops,1);assert.equal(ws.closes,1);assert.equal(f.sources[0].stops,1)
})
test('interruption before subsequent split Hindi stop resets preceding utterance',async()=>{
 const f=fixture(),ws=await f.ready()
 ws.msg({serverContent:{inputTranscription:{text:'फीस कितनी है'}}});await tick()
 ws.msg({serverContent:{outputTranscription:{text:'जवाब'}}});await tick()
 ws.msg({serverContent:{interrupted:true}});await tick()
 ws.msg({serverContent:{inputTranscription:{text:'अब बंद '}}});await tick()
 ws.msg({serverContent:{inputTranscription:{text:'करो',finished:true}}});await tick()
 assert.deepEqual(f.ends,['spoken-stop']);assert.equal(f.track.stops,1);assert.equal(ws.closes,1)
})
test('first new input arrives before interruption event: retain split stop command',async()=>{
 const f=fixture(),ws=await f.ready()
 ws.msg({serverContent:{inputTranscription:{text:'fees',finished:true}}});await tick()
 ws.msg({serverContent:{outputTranscription:{text:'answer'},modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:pcm}}]}}});await tick()
 ws.msg({serverContent:{inputTranscription:{text:'अब बंद '}}});await tick()
 ws.msg({serverContent:{interrupted:true}});await tick()
 ws.msg({serverContent:{inputTranscription:{text:'करो',finished:true}}});await tick()
 assert.deepEqual(f.ends,['spoken-stop']);assert.equal(f.track.stops,1);assert.equal(ws.closes,1)
})
test('ordinary split bus stop question is not mistaken for an explicit stop',async()=>{
 const f=fixture(),ws=await f.ready()
 ws.msg({serverContent:{inputTranscription:{text:'nearest bus '}}});await tick()
 ws.msg({serverContent:{inputTranscription:{text:'stop',finished:true}}});await tick()
 assert.equal(f.controller.active(),true);assert.equal(f.transcripts.at(-1).i,'nearest bus stop');assert.deepEqual(f.ends,[]);f.controller.stop()
})

test('completed provider turn with queued playback preserves subsequent split stop across interruption',async()=>{
 const f=fixture(),ws=await f.ready()
 ws.msg({serverContent:{inputTranscription:{text:'fees',finished:true}}});await tick()
 ws.msg({serverContent:{modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:pcm}}]},turnComplete:true}});await tick()
 ws.msg({serverContent:{inputTranscription:{text:'अब बंद '}}});await tick()
 ws.msg({serverContent:{interrupted:true}});await tick()
 ws.msg({serverContent:{inputTranscription:{text:'करो',finished:true}}});await tick()
 assert.deepEqual(f.ends,['spoken-stop']);assert.equal(f.track.stops,1);assert.equal(ws.closes,1)
})
