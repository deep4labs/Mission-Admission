import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {receptionTurn} from '../packages/school-knowledge/reception.mjs'
const html=readFileSync('apps/web/index.html','utf8'),source=readFileSync('apps/web/app.js','utf8')
async function parent({rejectText=null,storage={},chatState=()=>({}),chatReply=null,liveEnabled=false,liveFailure=null}={}){
 const timers=[],requests=[],speech=[],focus=[],scroll=[]
 let starts=0,activeRecognition,aborts=0,stops=0,cancels=0,active=0
 const dom=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],{checked:false,value:'',hidden:true,children:[],options:[],textContent:'',attrs:{},classList:{toggle(){}},replaceChildren(...args){this.children=args;this.options=args},append(...args){this.children.push(...args)},setAttribute(k,v){this.attrs[k]=v},scrollIntoView(){scroll.push(m[1])},focus(){focus.push(m[1])},reset(){},click(){return this.onclick?.({preventDefault(){}})},querySelector(){return {textContent:''}}}]))
 dom.get('reception').hidden=false;dom.get('language').value='hi';dom.get('intent').value='enquiry'
 const options={aiReady:false,sandbox:true,...(liveEnabled?{liveAvailable:true}:{}),slots:[],families:['Mira Demo'],grades:['Class 5'],sessions:['2027–28'],stages:[]}
 const recognition=class{constructor(){activeRecognition=this;this.active=false}start(){assert.equal(active,0,'no duplicate active recognition');starts++;active++;this.active=true;this.onstart?.()}finish(){if(this.active){this.active=false;active--}this.onend?.()}abort(){aborts++;this.finish()}stop(){stops++;this.finish()}deny(){if(this.active){this.active=false;active--}this.onerror({error:'not-allowed'})}}
 const synth={speak(u){speech.push(u)},cancel(){cancels++},getVoices(){return [{lang:'hi-IN',name:'Swara'}]}}
 const ctx={console,crypto:{randomUUID:()=>String(Math.random())},localStorage:{removeItem(){}},sessionStorage:storage,navigator:{userAgent:'mock',onLine:true},window:{scrollTo(){},speechSynthesis:synth,SpeechRecognition:recognition},SpeechSynthesisUtterance:class{constructor(text){this.text=text}},setTimeout:(fn,ms)=>timers.push({fn,ms}),document:{getElementById:id=>dom.get(id),querySelector:()=>({}),querySelectorAll:()=>[],createElement:()=>({children:[],append(...args){this.children.push(...args)}})},Option:function(t,v){this.textContent=t;this.value=v},fetch:async(url,opt)=>{const body=opt?.body&&JSON.parse(opt.body);requests.push({url,body,headers:opt?.headers});if(url.includes('/api/live/'))return {ok:true,json:async()=>url.endsWith('/pair')?{pairCode:'ABCDEF0123456789'}:url.endsWith('/pair-status')?{status:'approved'}:{closedLocally:true}};if(url.endsWith('/chat')&&body.history.at(-1).text===rejectText)return{ok:false,status:400,json:async()=>({error:'rejected sensitive input: '+rejectText})};return{ok:true,json:async()=>url.endsWith('/options')?options:url.endsWith('/chat')?(chatReply?chatReply(body):{reply:'ठीक है',engine:'demo',state:chatState(body),...(body.history.at(-1).text==='School visit'?{action:'visit'}:body.history.at(-1).text==='Fees?'?{knowledge:[{approval:'pending-approval'}]}:body.history.at(-1).text==='counsellor'?{action:'counsellor',handoff:true}:{knowledge:[{approval:'demo-approved'}]})}):{}}}}
 const liveStarts=[],liveStops=[];let currentLive=false
 if(liveEnabled)ctx.AarohiLiveVoice={create:config=>({
  supported:()=>true,active:()=>currentLive,
  start:p=>{assert.ok(config.canContinue(p));liveStarts.push(p);if(liveFailure){config.onEnd(liveFailure);return false}currentLive=true;config.onState('listening');return true},
  stop:reason=>{if(currentLive){currentLive=false;liveStops.push(reason);config.onState('stopped');config.onEnd(reason);void config.reportStop(liveStarts.at(-1).session_id)}}
 })}
 vm.createContext(ctx);vm.runInContext(source,ctx);await new Promise(r=>setImmediate(r))
 const type=async text=>{dom.get('question').value=text;dom.get('question').oninput();await dom.get('chat').onsubmit({preventDefault(){}})}
 const consent=()=>{dom.get('voiceConsent').checked=true;dom.get('voiceConsent').onchange();dom.get('continuousConsent').checked=true;dom.get('continuousConsent').onchange()}
 const say=async(text)=>{const before=speech.length;activeRecognition.onresult({results:[Object.assign([{transcript:text,confidence:.95}],{isFinal:true})]});await new Promise(r=>setImmediate(r));return speech.slice(before)}
 const voiceReply=async(text)=>{await dom.get('mic').click();const chunks=await say(text);assert.ok(chunks.length,'explicit recognized voice turn produces speech');return chunks.at(-1)}
 const queue=async(text)=>{const u=await voiceReply(text);const n=timers.length;u.onend();assert.equal(timers.length,n+1,'voice reply queues exactly one restart');assert.equal(timers.at(-1).ms,450);return timers.at(-1).fn}
 const diagnostic=()=>{const before=speech.length;dom.get('probeSpeak').click();return speech.slice(before)}
 const finish=chunks=>{for(const u of chunks)u.onend?.()}
 const drain=()=>{while(timers.length)timers.shift().fn()}
 return {dom,timers,requests,speech,focus,scroll,type,consent,say,voiceReply,queue,diagnostic,finish,drain,liveStarts,liveStops,liveActive:()=>currentLive,starts:()=>starts,recognition:()=>activeRecognition,active:()=>active,aborts:()=>aborts,stops:()=>stops,cancels:()=>cancels}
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

test('primary voice consent opens from the mic only; settings helper appears at appropriate stages and denial revokes consent',async()=>{
 const f=await parent();const el=id=>f.dom.get(id)
 assert.equal(el('voicePrivacyToggle').hidden,true);assert.equal(el('micConsentPanel').hidden,true)
 assert.equal(el('voiceConsent').checked,false);assert.equal(el('continuousConsent').checked,false)
 await el('mic').click();assert.equal(f.starts(),0);assert.equal(el('micConsentPanel').hidden,false)
 assert.equal(el('voicePrivacyToggle').hidden,false);assert.equal(el('mic').attrs['aria-expanded'],'true')
 f.consent();assert.equal(f.starts(),0)
 await el('mic').click();assert.equal(f.starts(),1);assert.equal(el('micConsentPanel').hidden,true)
 assert.equal(el('voicePrivacyToggle').hidden,false)
 f.recognition().deny();f.drain();assert.equal(f.starts(),1);assert.equal(f.active(),0)
 assert.equal(el('voiceConsent').checked,false);assert.equal(el('continuousConsent').checked,false)
 assert.equal(el('micConsentPanel').hidden,false);assert.equal(el('voicePrivacyToggle').hidden,false)
 await el('mic').click();assert.equal(f.starts(),1,'denial must require fresh explicit consent')
 f.consent();assert.equal(f.starts(),1);await el('mic').click();assert.equal(f.starts(),2)
})
test('transcript badge reflects source status or offered action without claiming a booking or connection',async()=>{
 const f=await parent();const badge=()=>f.dom.get('log').children.at(-1).children[0]?.textContent
 await f.type('Fees?');assert.equal(badge(),'स्कूल से पुष्टि करें')
 await f.type('School visit');assert.equal(badge(),'विजिट फॉर्म उपलब्ध')
 await f.type('counsellor');assert.equal(badge(),'स्टाफ से बात करने का विकल्प')
 await f.type('Admission process');assert.equal(badge(),'डेमो जानकारी')
 assert.ok(f.requests.every(x=>!['/api/intake','/api/handoff','/api/book'].includes(x.url)))
})

test('HTTP 400 private input clears pending offer and shows fixed localized OTP safety guidance without echo or history',async()=>{
 const rejected='Synthetic private test marker'
 for(const lang of ['hi','hinglish','en']){
  const f=await parent({rejectText:rejected});const el=id=>f.dom.get(id)
  el('language').value=lang
  await f.type('School visit')
  assert.equal(el('chatAction').hidden,false)
  const rendered=JSON.stringify(el('log').children)
  await f.type(rejected)
  assert.match(el('notice').textContent,/OTP/);assert.match(el('notice').textContent,/PIN/);assert.match(el('notice').textContent,/bank|बैंक/i)
  assert.doesNotMatch(el('notice').textContent,/Synthetic private test marker/)
  assert.equal(el('question').value,'');assert.equal(el('chatAction').hidden,true);assert.equal(el('replyJump').hidden,true)
  assert.equal(JSON.stringify(el('log').children),rendered,'rejected turn never enters transcript')
  el('chatAction').click()
  assert.ok(f.requests.every(x=>!['/api/intake','/api/handoff','/api/book'].includes(x.url)))
  await f.type('Fees?')
  const h=f.requests.filter(x=>x.url.endsWith('/chat')).at(-1).body.history
  assert.ok(h.every(turn=>turn.text!==rejected),'rejected input must not be replayed')
 }
})

test('opt-in tab memory persists validated refusal state across refresh and removes it when disabled, cleared or reset',async()=>{
 const storage={}
 const chatState=body=>body.history.at(-1).text==='Stop messages'?{contactBlocked:true,contactBlockReason:'optout',untrustedExtra:'never retain me'}:body.state
 const first=await parent({storage,chatState})
 first.dom.get('memory').checked=true;first.dom.get('memory').onchange()
 await first.type('Stop messages')
 let saved=JSON.parse(storage.agyanContext)
 assert.equal(saved.contactBlocked,true);assert.equal(saved.contactBlockReason,'optout');assert.equal(saved.untrustedExtra,undefined)
 const refreshed=await parent({storage,chatState})
 assert.equal(refreshed.dom.get('memory').checked,true)
 await refreshed.type('Fees?')
 const sent=refreshed.requests.filter(x=>x.url.endsWith('/chat')).at(-1).body.state
 assert.equal(sent.contactBlocked,true);assert.equal(sent.contactBlockReason,'optout')
 refreshed.dom.get('memory').checked=false;refreshed.dom.get('memory').onchange()
 assert.equal(storage.agyanChat,undefined);assert.equal(storage.agyanContext,undefined)
 await refreshed.type('Fees?')
 assert.equal(refreshed.requests.filter(x=>x.url.endsWith('/chat')).at(-1).body.state.contactBlocked,true,'memory off does not undo safety within current tab')
 assert.equal(storage.agyanContext,undefined)
 const clean=await parent({storage,chatState});assert.equal(clean.dom.get('memory').checked,false)
 await clean.type('Fees?');assert.equal(clean.requests.filter(x=>x.url.endsWith('/chat')).at(-1).body.state.contactBlocked,undefined)
 for(const action of ['clear','reset']){
  const f=await parent({storage,chatState});f.dom.get('memory').checked=true;f.dom.get('memory').onchange()
  await f.type('Stop messages');assert.equal(JSON.parse(storage.agyanContext).contactBlocked,true)
  f.dom.get(action).click();assert.equal(storage.agyanChat,undefined,action);assert.equal(storage.agyanContext,undefined,action)
  await f.type('Fees?');assert.equal(f.requests.filter(x=>x.url.endsWith('/chat')).at(-1).body.state.contactBlocked,undefined,action)
 }
})
test('restored contact memory rejects non-boolean values and restricts block reasons',async()=>{
 for(const [blocked,reason,wantBlocked,wantReason] of [['true','optout',false,null],[false,'erase',false,null],[true,'unexpected private value',true,'optout'],[true,'closure',true,'closure']]){
  const storage={agyanChat:'[]',agyanContext:JSON.stringify({contactBlocked:blocked,contactBlockReason:reason})}
  const f=await parent({storage,chatState:body=>body.state});await f.type('Fees?')
  const state=f.requests.filter(x=>x.url.endsWith('/chat')).at(-1).body.state
  assert.equal(state.contactBlocked,wantBlocked);assert.equal(state.contactBlockReason,wantReason)
  const saved=JSON.parse(storage.agyanContext);assert.equal(saved.contactBlocked,wantBlocked);assert.equal(saved.contactBlockReason,wantReason)
 }
})

test('post-opt-out handoff disclosure badge is informational and never opens a form',async()=>{
 const f=await parent({chatReply:body=>{const r=receptionTurn(body.history,body.language,body.state);return {reply:r.reply,state:r.state,engine:'Aarohi',knowledge:r.knowledge,action:r.action,handoff:!!r.action,handoffDisclosure:r.handoffDisclosure===true}}});const el=id=>f.dom.get(id)
 await f.type('अब मैसेज बंद करो, आगे बात नहीं करनी।');assert.equal(el('chatAction').hidden,true)
 await f.type('प्रिंसिपल या ऑफिस से बात करनी हो तो?');const bubble=el('log').children.at(-1)
 assert.match(bubble.textContent,/लाइव कॉल या वास्तविक ट्रांसफर.*उपलब्ध नहीं/);assert.equal(bubble.children[0]?.textContent,'स्टाफ से बात करने की जानकारी · लाइव ट्रांसफर नहीं');assert.equal(el('chatAction').hidden,true)
 el('chatAction').click();assert.ok(f.requests.every(x=>!['/api/intake','/api/handoff','/api/book','/api/request-escalation'].includes(x.url)))
})

async function pairLive(f){
 const el=id=>f.dom.get(id)
 el('voiceConsent').checked=true;el('voiceConsent').onchange()
 el('syntheticAdult').checked=true;el('syntheticAdult').onchange()
 el('privateLiveConsent').checked=true;el('privateLiveConsent').onchange()
 await el('privateLivePair').click()
 assert.equal(el('privateLivePairCode').textContent,'ABCDEF0123456789')
 assert.equal(f.liveStarts.length,0)
 await el('privateLivePair').click()
 assert.equal(el('privateLivePairCode').textContent,'')
 assert.equal(f.liveStarts.length,0)
}
test('Stage 3 hidden by default; when available, pair and explicit mic click are distinct and no operator secret is sent',async()=>{
 const off=await parent();assert.equal(off.dom.get('privateLiveSettings').hidden,true)
 const f=await parent({liveEnabled:true}),el=id=>f.dom.get(id)
 assert.equal(el('privateLiveSettings').hidden,false);assert.equal(el('privateLiveConsent').checked,false)
 await el('privateLivePair').click();assert.ok(f.requests.every(r=>!r.url.endsWith('/live/pair')))
 await pairLive(f);assert.equal(f.starts(),0)
 await el('mic').click();assert.equal(f.liveStarts.length,1);assert.equal(f.starts(),0);assert.equal(f.liveActive(),true)
 assert.equal(el('micLabel').textContent,'बात खत्म करें');assert.equal(el('privateLiveTranscript').hidden,false)
 assert.ok(f.requests.filter(r=>r.url.includes('/api/live/')).every(r=>!r.headers.Authorization&&!r.headers['x-goog-api-key']&&!('request_id' in r.body)))
 await el('mic').click();assert.equal(f.liveActive(),false);assert.deepEqual(f.liveStops,['stopped']);assert.equal(el('privateLiveTranscript').hidden,true);assert.equal(f.starts(),0)
})
test('typed input immediately stops Live and the ordinary text fallback never reopens either mic',async()=>{
 const f=await parent({liveEnabled:true}),el=id=>f.dom.get(id)
 await pairLive(f);await el('mic').click();assert.equal(f.liveActive(),true)
 await f.type('Fees?');assert.equal(f.liveActive(),false);assert.deepEqual(f.liveStops,['text']);assert.equal(f.liveStarts.length,1);assert.equal(f.starts(),0)
 assert.equal(f.requests.filter(r=>r.url.endsWith('/chat')).length,1)
})
test('revoking microphone, adult or Live consent and changing language stop the active operator session',async()=>{
 for(const key of ['voiceConsent','syntheticAdult','privateLiveConsent','language']){
  const f=await parent({liveEnabled:true}),el=id=>f.dom.get(id);await pairLive(f);await el('mic').click()
  if(key==='language')el(key).value='en';else el(key).checked=false
  el(key).onchange();assert.equal(f.liveActive(),false,key);assert.equal(f.liveStops.length,1,key);assert.equal(f.liveStarts.length,1,key);assert.equal(f.starts(),0)
 }
})
test('Live quota failure shows explicit text fallback; no old speech or new Live connection is started',async()=>{
 const f=await parent({liveEnabled:true,liveFailure:'quota'}),el=id=>f.dom.get(id)
 await pairLive(f);await el('mic').click();assert.match(el('notice').textContent,/free limit/)
 assert.equal(f.liveStarts.length,1);assert.equal(f.starts(),0);assert.equal(f.liveActive(),false)
 await f.type('Fees?');assert.equal(f.requests.filter(r=>r.url.endsWith('/chat')).length,1);assert.equal(f.liveStarts.length,1);assert.equal(f.starts(),0)
})

test('spoken stop remains a silent chat acknowledgement and cannot re-arm recognition',async()=>{
 const f=await parent({chatReply:body=>{
  const t=receptionTurn(body.history,body.language,body.state)
  return {reply:t.reply,intent:t.kind,state:t.state,action:t.action}
 }})
 f.consent()
 const oldRestart=await f.queue('बस का स्टॉप कहां है')
 await f.dom.get('mic').click()
 const silent=await f.say('आरोही, अब मत बोलो।')
 assert.equal(silent.length,0)
 assert.equal(f.dom.get('continuousConsent').checked,false)
 const before=f.speech.length,starts=f.starts()
 f.dom.get('repeat').click()
 oldRestart();f.drain()
 assert.equal(f.speech.length,before)
 assert.equal(f.starts(),starts)
 assert.equal(f.active(),0)
 assert.equal(f.dom.get('chatAction').hidden,true)
 await f.type('फीस की जानकारी चाहिए')
 assert.equal(f.requests.at(-1).body.history.at(-1).text,'फीस की जानकारी चाहिए')
})
