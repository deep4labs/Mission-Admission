import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {build} from '../apps/api/server.mjs'
import {createLiveGateway} from '../apps/api/live.mjs'
const read=name=>readFileSync(new URL('../apps/web/'+name,import.meta.url),'utf8')
const settle=()=>new Promise(r=>setImmediate(r))
const dom=html=>Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,{
 id,value:'',checked:false,children:[],options:[],dataset:{},classList:{toggle(){}},
 setAttribute(k,v){this[k]=v},addEventListener(){},click(){return this.onclick?.()},
 showModal(){this.open=true},close(){this.open=false},pause(){},focus(){},scrollIntoView(){},
 append(...items){this.children.push(...items)},replaceChildren(...items){this.options=this.children=items}
}]))
test('parent HTML omits staff, diagnostics and timeout tools, still opens chat and visit',async t=>{
 const server=build({APP_ENV:'test'})
 server.listen(0,'127.0.0.1');await once(server,'listening')
 t.after(()=>new Promise(r=>server.close(r)))
 const base='http://127.0.0.1:'+server.address().port
 const html=await (await fetch(base+'/')).text()
 assert.equal(await (await fetch(base+'/index.html')).text(),html)
 assert.doesNotMatch(html,/id="(admin|dashboard|desk|staffSidebar|roiPanel|roiNav|knowledgeNav|knowledgePanel|voiceLab|voiceTiming|fail|records)"|src="\/(roi|performance).js"/)
 for(const id of ['welcomeTalk','language'])assert.equal(html.split('id="'+id+'"').length,2)
 const staff=await (await fetch(base+'/staff')).text()
 assert.match(staff,/data-view="staff"/);assert.match(staff,/id="login"/)
 assert.match(staff,/id="dashboard" hidden>/)
 const els=dom(html),calls=[]
 const get=id=>els[id]
 const context={crypto,sessionStorage:{},localStorage:{removeItem(){}},window:{location:{pathname:'/'},scrollTo(){}},
  document:{getElementById:get,querySelector:()=>({}),querySelectorAll:()=>[],createElement:()=>({})},
  Option:class{constructor(v){this.value=v}},fetch:(url,options)=>{calls.push(url);return fetch(base+url,options)}}
 vm.runInNewContext(read('app.js'),context)
 get('welcomeChat').click()
 assert.equal(get('receptionWorkspace').hidden,false)
 get('welcomeVisit').click()
 assert.equal(get('booking').hidden,false);assert.equal(get('intent').value,'visit')
 get('welcomeEnquiry').click()
 assert.equal(get('intent').value,'enquiry')
 assert.deepEqual(calls,['/api/options'])
})
test('Live language hints, voice and server VAD cover all three starting languages without saving calls',async()=>{
 const sdp='v=0\r\nm=audio 9 RTP/SAVPF 111\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n'
 for(const language of ['en','hi','hinglish']){
  const code=crypto.randomUUID(),calls=[]
  const gateway=createLiveGateway({APP_ENV:'staging',GEMINI_LIVE_API_KEY:crypto.randomUUID(),GEMINI_LIVE_DEMO_CODE:code},async(url,opts)=>{
   calls.push(JSON.parse(opts.body))
   return {ok:true,json:async()=>[{id:'fictional'},{auth_token:'auth_tokens/'+'0'.repeat(64)},{answer_sdp:sdp}][calls.length-1]}
  })
  await gateway.start({language,offer_sdp:sdp,demo_code:code,allowLive:true,syntheticAdult:true},'test')
  const {generation_config:config,store,system_instruction:instructions}=calls[0]
  assert.equal(store,false)
  assert.deepEqual(config.speech_config,[{voice:'Aoede',language:language==='en'?'en-IN':'hi-IN'}])
  assert.deepEqual(config.audio_config,{vad_mode:'auto'})
  assert.ok(!Object.hasOwn(config.audio_config,'activity_handling'),'provider rejects an explicit activity handling override')
  assert.match(instructions,/Keep the same conversation/)
 }
})
test('simulated Live taps, permission denial, retry, interruption, next turn and hang-up',async()=>{
 const els=dom(read('index.html')),get=id=>els[id],calls=[]
 let mic=0,unlocked=0,stopped=false,channel
 const track={enabled:true,stop(){stopped=true}}
 const stream={getTracks:()=>[track],getAudioTracks:()=>[track]}
 class RTCPeerConnection{
  iceGatheringState='complete'
  addTrack(){}
  createDataChannel(){return channel={readyState:'open',send:()=>{},close:()=>{}}}
  createOffer(){return {sdp:'synthetic'}}
  setLocalDescription(desc){this.localDescription=desc}
  setRemoteDescription(){channel.onopen()}
  close(){}
 }
 const ctx={window:{RTCPeerConnection,addEventListener(){},AudioContext:class{
  resume(){unlocked++;this.state='running';return Promise.resolve()} close(){return Promise.resolve()}
  createMediaStreamSource(){return {connect(){}}} createAnalyser(){return {}}
 }},RTCPeerConnection,document:{getElementById:get,addEventListener(){}},sessionStorage:{sid:crypto.randomUUID()},
 navigator:{mediaDevices:{async getUserMedia(){if(++mic===1)throw Object.assign(Error(),{name:'NotAllowedError'});return stream}}},
 fetch:async url=>{calls.push(url);return {ok:true,json:async()=>({ready:true,answer_sdp:'synthetic'})}},
 setTimeout,clearTimeout,setInterval:()=>0,clearInterval}
 vm.runInNewContext(read('live.js'),ctx)
 get('welcomeTalk').click();assert.equal(unlocked,1);await settle()
 assert.equal(mic,0);assert.equal(get('liveStart').disabled,true)
 const start=async()=>{
  get('liveCode').value=crypto.randomUUID();get('liveCode').oninput()
  assert.equal(get('liveStart').disabled,true)
  get('liveConsent').checked=true;get('liveConsent').onchange()
  get('liveStart').click();await settle()
 }
 await start()
 assert.equal(get('liveRetry').hidden,false);assert.equal(get('liveConsent').checked,false)
 assert.deepEqual(calls,['/api/live/status'])
 get('liveRetry').click();await settle();await start()
 assert.equal(track.enabled,true)
 const emit=event_type=>channel.onmessage({data:JSON.stringify({event_type})})
 emit('output.audio.start');emit('output.interrupted')
 assert.equal(get('liveAudio').muted,true);assert.equal(stopped,false)
 get('language').value='hi';emit('output.audio.start')
 assert.equal(get('liveAudio').muted,false)
 assert.equal(calls.filter(x=>x==='/api/live/start').length,1)
 get('liveMute').click();assert.equal(track.enabled,false)
 get('liveStop').click();assert.equal(stopped,true);assert.equal(get('liveCode').value,'')
})

test('switching tabs retains the unopened pilot form and never starts a microphone',async()=>{
 const els=dom(read('index.html')),get=id=>els[id]
 let closeCount=0,mic=0,visibility
 const document={getElementById:get,hidden:false,addEventListener(k,fn){if(k==='visibilitychange')visibility=fn}}
 const window={addEventListener(){},AudioContext:class{
  async resume(){this.state='running'}
  async close(){closeCount++}
 },RTCPeerConnection:class{}}
 const ctx={document,window,clearInterval,clearTimeout,
  navigator:{mediaDevices:{async getUserMedia(){mic++;throw Error()}}},
  fetch:async()=>({ok:true,json:async()=>({ready:true})})}
 vm.runInNewContext(read('live.js'),ctx)
 get('welcomeTalk').click();await settle()
 const original=get('geminiLiveState').textContent
 assert.match(original,/Ready/)
 const input=get('liveCode'),consent=get('liveConsent'),start=get('liveStart')
 input.value='fictional';input.oninput()
 document.hidden=true;visibility()
 assert.equal(input.value,'fictional');assert.equal(consent.checked,false);assert.equal(start.disabled,true)
 assert.equal(closeCount,1)
 document.hidden=false;visibility()
 assert.equal(get('geminiLiveState').textContent,original)
 consent.checked=true;consent.onchange()
 document.hidden=true;visibility();start.click();await settle()
 assert.equal(mic,0)
 get('liveClose').click()
 assert.equal(input.value,'');assert.equal(consent.checked,false)
})
