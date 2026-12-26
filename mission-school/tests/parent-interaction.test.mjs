import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const html=readFileSync('apps/web/index.html','utf8'),source=readFileSync('apps/web/app.js','utf8')
async function parent(){
 const timers=[],requests=[],speech=[],focus=[],scroll=[]
 let starts=0,activeRecognition,aborts=0,stops=0,cancels=0,active=0
 const dom=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],{checked:false,value:'',hidden:true,children:[],options:[],textContent:'',attrs:{},classList:{toggle(){}},replaceChildren(...args){this.children=args;this.options=args},append(...args){this.children.push(...args)},setAttribute(k,v){this.attrs[k]=v},scrollIntoView(){scroll.push(m[1])},focus(){focus.push(m[1])},click(){return this.onclick?.({preventDefault(){}})},querySelector(){return {textContent:''}}}]))
 dom.get('reception').hidden=false;dom.get('language').value='hi';dom.get('intent').value='enquiry'
 const options={aiReady:false,sandbox:true,slots:[],families:['Mira Demo'],grades:['Class 5'],sessions:['2027–28'],stages:[]}
 const recognition=class{constructor(){activeRecognition=this;this.active=false}start(){assert.equal(active,0,'no duplicate active recognition');starts++;active++;this.active=true;this.onstart?.()}finish(){if(this.active){this.active=false;active--}this.onend?.()}abort(){aborts++;this.finish()}stop(){stops++;this.finish()}deny(){if(this.active){this.active=false;active--}this.onerror({error:'not-allowed'})}}
 const synth={speak(u){speech.push(u)},cancel(){cancels++},getVoices(){return [{lang:'hi-IN',name:'Swara'}]}}
 const ctx={console,crypto:{randomUUID:()=>String(Math.random())},localStorage:{removeItem(){}},sessionStorage:{},navigator:{userAgent:'mock',onLine:true},window:{scrollTo(){},speechSynthesis:synth,SpeechRecognition:recognition},SpeechSynthesisUtterance:class{constructor(text){this.text=text}},setTimeout:(fn,ms)=>timers.push({fn,ms}),document:{getElementById:id=>dom.get(id),querySelector:()=>({}),querySelectorAll:()=>[],createElement:()=>({})},Option:function(t,v){this.textContent=t;this.value=v},fetch:async(url,opt)=>{const body=opt?.body&&JSON.parse(opt.body);requests.push({url,body});return{ok:true,json:async()=>url.endsWith('/options')?options:url.endsWith('/chat')?{reply:'ठीक है',engine:'demo',state:{},...(body.history.at(-1).text==='School visit'?{action:'visit'}:{})}:{}}}}
 vm.createContext(ctx);vm.runInContext(source,ctx);await new Promise(r=>setImmediate(r))
 const type=async text=>{dom.get('question').value=text;dom.get('question').oninput();await dom.get('chat').onsubmit({preventDefault(){}})}
 const consent=()=>{dom.get('voiceConsent').checked=true;dom.get('voiceConsent').onchange();dom.get('continuousConsent').checked=true;dom.get('continuousConsent').onchange()}
 const say=async(text)=>{const before=speech.length;activeRecognition.onresult({results:[Object.assign([{transcript:text,confidence:.95}],{isFinal:true})]});await new Promise(r=>setImmediate(r));return speech.slice(before)}
 const voiceReply=async(text)=>{await dom.get('mic').click();const chunks=await say(text);assert.ok(chunks.length,'explicit recognized voice turn produces speech');return chunks.at(-1)}
 const queue=async(text)=>{const u=await voiceReply(text);const n=timers.length;u.onend();assert.equal(timers.length,n+1,'voice reply queues exactly one restart');assert.equal(timers.at(-1).ms,450);return timers.at(-1).fn}
 const diagnostic=()=>{const before=speech.length;dom.get('probeSpeak').click();return speech.slice(before)}
 const finish=chunks=>{for(const u of chunks)u.onend?.()}
 const drain=()=>{while(timers.length)timers.shift().fn()}
 return {dom,timers,requests,speech,focus,scroll,type,consent,say,voiceReply,queue,diagnostic,finish,drain,starts:()=>starts,recognition:()=>activeRecognition,active:()=>active,aborts:()=>aborts,stops:()=>stops,cancels:()=>cancels}
}
test('continuous restart is invalidated by typed input and text submission, but a deliberate continuous voice cycle still works',async()=>{
 const f=await parent()
 await f.type('Fees?')
 f.consent()
 const restart=await f.queue('first voice question')
 const count=f.starts()
 await f.type('School visit')
 restart();assert.equal(f.starts(),count,'typed response must not reopen the microphone')
 assert.equal(f.requests.filter(x=>x.url.endsWith('/chat')).length,3)
 const pending=await f.queue('second voice question');const starts=f.starts();f.dom.get('question').value='next';f.dom.get('question').oninput();pending()
 assert.equal(f.starts(),starts,'typing before submission must also cancel the queued restart')
 const explicit=await f.queue('third voice question');const n=f.starts();explicit();assert.equal(f.starts(),n+1,'continuous voice with explicit consent remains available')
 f.dom.get('question').value='typing';f.dom.get('question').oninput()
 const beforeTimers=f.timers.length
 await f.say('fourth voice question')
 f.speech.at(-1).onend()
 assert.equal(f.timers.length,beforeTimers,'typing while recognition is active also suppresses a later restart')
})
test('new typed answer exposes a visit-specific jump without moving focus or page until explicitly activated',async()=>{
 const f=await parent()
 f.focus.length=0;f.scroll.length=0
 await f.type('School visit')
 assert.equal(f.dom.get('replyJump').hidden,false)
 assert.match(f.dom.get('replyJump').textContent,/विजिट/)
 assert.equal(f.dom.get('chatAction').hidden,false)
 assert.deepEqual(f.focus,[]);assert.deepEqual(f.scroll,[])
 f.dom.get('replyJump').click()
 assert.deepEqual(f.focus,['transcriptTitle']);assert.deepEqual(f.scroll,['transcriptTitle'])
 f.dom.get('clear').click();assert.equal(f.dom.get('replyJump').hidden,true)
})
// The existing UI has no separate playback-consent checkbox: mute means
// playback disabled; unmuted plus a deliberate playback click enables it.
// Mic consent and continuous-listening consent remain distinct.
test('A: muted with listening consent OFF: sample cannot play or start recognition',async()=>{
 const f=await parent();assert.equal(f.dom.get('voiceConsent').checked,false);assert.equal(f.dom.get('continuousConsent').checked,false)
 f.dom.get('mute').click();assert.equal(f.diagnostic().length,0);f.drain();assert.equal(f.starts(),0)
})
test('B: unmuted sample with listening consent OFF plays without opening mic',async()=>{
 const f=await parent();const chunks=f.diagnostic();assert.ok(chunks.length);f.finish(chunks);f.drain();assert.equal(f.starts(),0);assert.equal(f.active(),0)
})
test('C: muted with listening consent ON: explicit mic works but sample cannot play',async()=>{
 const f=await parent();f.consent();f.dom.get('mute').click();assert.equal(f.diagnostic().length,0)
 await f.dom.get('mic').click();assert.equal(f.starts(),1);assert.equal(f.active(),1)
 f.dom.get('stop').click();f.drain();assert.equal(f.active(),0);assert.equal(f.starts(),1)
})
test('D: diagnostic playback with both listening consents ON must not restart recognition',async()=>{
 const f=await parent();f.consent();assert.equal(f.starts(),0)
 const chunks=f.diagnostic();assert.ok(chunks.length);f.finish(chunks);f.drain()
 assert.equal(f.starts(),0,'diagnostic playback incorrectly restarted recognition')
})
test('E: diagnostics during active recognition stop it and ignore stale recognition callbacks',async()=>{
 const f=await parent();f.consent();await f.dom.get('mic').click();const r=f.recognition()
 const chunks=f.diagnostic();assert.ok(chunks.length);assert.equal(f.active(),0);assert.equal(f.aborts(),1)
 r.onend();r.onresult({results:[Object.assign([{transcript:'stale',confidence:1}],{isFinal:true})]})
 f.finish(chunks);f.drain();assert.equal(f.starts(),1);assert.equal(f.active(),0)
 assert.equal(f.requests.filter(x=>x.url.endsWith('/chat')).length,0)
})
test('F: a diagnostic completion invalidates a previously queued genuine continuous restart',async()=>{
 const f=await parent();f.consent();await f.queue('first valid voice turn');const starts=f.starts()
 const chunks=f.diagnostic();assert.ok(chunks.length);f.finish(chunks);f.drain()
 assert.equal(f.starts(),starts);assert.equal(f.active(),0);assert.equal(f.timers.length,0)
})
test('G: typing with consent ON does not start recognition',async()=>{
 const f=await parent();f.consent();await f.type('Fees?');f.drain()
 assert.equal(f.starts(),0);assert.equal(f.speech.length,0)
})
test('H: consent alone is inert; deliberate mic start and valid voice completion permit a single continuous restart',async()=>{
 const f=await parent();assert.equal(f.starts(),0)
 await f.dom.get('mic').click();assert.equal(f.starts(),0)
 f.consent();assert.equal(f.starts(),0)
 const done=await f.voiceReply('valid voice reply');done.onend();done.onend();f.drain()
 assert.equal(f.starts(),2);assert.equal(f.active(),1)
 f.dom.get('stop').click();assert.equal(f.active(),0)
})
test('I: stop, mute and consent revocation invalidate delayed restart and stop active recognition',async()=>{
 for(const action of ['stop','mute','revoke']){
  const f=await parent();f.consent();await f.queue('valid voice turn');const starts=f.starts()
  if(action==='revoke'){f.dom.get('voiceConsent').checked=false;f.dom.get('voiceConsent').onchange()}else f.dom.get(action).click()
  f.drain();assert.equal(f.starts(),starts,action);assert.equal(f.active(),0,action)
  if(action==='mute')f.dom.get('mute').click();if(action==='revoke')f.consent()
  await f.dom.get('mic').click();const count=f.starts();assert.equal(f.active(),1)
  if(action==='revoke'){f.dom.get('voiceConsent').checked=false;f.dom.get('voiceConsent').onchange()}else f.dom.get(action).click()
  f.drain();assert.equal(f.active(),0,action);assert.equal(f.starts(),count,action)
 }
})
test('J: permission denial yields safe text fallback and no repeated permission request',async()=>{
 const f=await parent();f.consent();await f.dom.get('mic').click();f.recognition().deny();f.drain()
 assert.match(f.dom.get('notice').textContent,/ब्राउज़र में अनुमति/);assert.equal(f.active(),0);assert.equal(f.starts(),1)
 await f.type('Fees?');f.drain();assert.equal(f.starts(),1);assert.equal(f.requests.filter(x=>x.url.endsWith('/chat')).length,1)
})
test('K: repeated diagnostic playback and stale completions create no listeners or restart timers',async()=>{
 const f=await parent();f.consent();const old=f.diagnostic();const recent=f.diagnostic();assert.ok(old.length&&recent.length)
 f.finish(old);f.finish(recent);f.finish(recent);assert.equal(f.timers.length,0);f.drain();assert.equal(f.starts(),0);assert.equal(f.active(),0)
})
test('L: diagnostic error or interruption cannot restart listening; errored genuine reply also cannot restart',async()=>{
 const f=await parent();f.consent();const sample=f.diagnostic();sample[0].onerror();f.finish(sample);f.drain();assert.equal(f.starts(),0)
 const interrupted=f.diagnostic();f.dom.get('stop').click();f.finish(interrupted);f.drain();assert.equal(f.starts(),0)
 const reply=await f.voiceReply('voice reply');const starts=f.starts();reply.onerror();reply.onend();f.drain();assert.equal(f.starts(),starts);assert.equal(f.active(),0)
})
test('manual replay of a typed answer is playback-only even with continuous consent',async()=>{
 const f=await parent();f.consent();await f.type('Fees?');const before=f.speech.length
 f.dom.get('repeat').click();const chunks=f.speech.slice(before);assert.ok(chunks.length)
 f.finish(chunks);f.drain();assert.equal(f.starts(),0)
})
