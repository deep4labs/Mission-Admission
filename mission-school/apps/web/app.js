const $=id=>document.getElementById(id),uuid=()=>crypto.randomUUID()
let sid=sessionStorage.sid||uuid(),id=sessionStorage.lead,access='',options,conversationState={}
sessionStorage.sid=sid
// Optional memory stays in the current tab. Remove legacy cross-session history.
localStorage.removeItem('agyanChat')
let turns=[]
// Only bounded, non-personal refusal state is carried by optional tab memory.
function memoryContactState(state){
 const contactBlocked=state?.contactBlocked===true
 const contactBlockReason=contactBlocked?(['optout','erase','refusal','closure'].includes(state?.contactBlockReason)?state.contactBlockReason:'optout'):null
 return {contactBlocked,contactBlockReason}
}
try{const stored=JSON.parse(sessionStorage.agyanChat||'[]');if(Array.isArray(stored))turns=stored.slice(-20)}catch{}
$('memory').checked=!!sessionStorage.agyanChat
if($('memory').checked)try{const saved=JSON.parse(sessionStorage.agyanContext||'{}');if(saved&&typeof saved==='object'&&!Array.isArray(saved)){conversationState={...saved,...memoryContactState(saved)};if(['hi','hinglish','en'].includes(saved.language))$('language').value=saved.language}}catch{}


async function api(op,data){
 const response=await fetch('/api/'+op,data?{method:'POST',headers:{'Content-Type':'application/json',...(access?{Authorization:'Bearer '+access}:{})},body:JSON.stringify({session_id:sid,request_id:uuid(),...data})}:{})
 const result=await response.json()
 if(!response.ok)throw Object.assign(Error(result.error),{status:response.status})
 return result
}
function task(fn){return async e=>{
 e?.preventDefault();$('notice').textContent=''
 try{await fn()}catch(err){$('notice').textContent=err.message}
}}
function fill(key,list){$(key).replaceChildren(...list.map(v=>new Option(v,v)))}
function localTime(v){return new Date(v).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})+' IST'}
function appointment(l){
 const stamp=t=>new Date(t).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
 const text=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//AGyan360//Mission School//EN','BEGIN:VEVENT','UID:'+l.id+'@mission-school.invalid','DTSTAMP:'+stamp(l.updated_at),'DTSTART:'+stamp(l.slot),'DTEND:'+stamp(Date.parse(l.slot)+1800000),'SUMMARY:अGyan360 - Fictional school visit','END:VEVENT','END:VCALENDAR',''].join('\r\n')
 const link=document.createElement('a')
 link.href='data:text/calendar;charset=utf-8,'+encodeURIComponent(text)
 link.download='Mission-School-Visit.ics'
 link.textContent='Download demo calendar event (.ics)'
 return link
}
async function times(){options=await api('options');$('ai').checked=!!options.aiReady&&$('ai').checked;fill('slot',options.slots)
 for(const item of $('slot').options)item.textContent=localTime(item.value)
 fill('callbackSlot',options.slots);for(const item of $('callbackSlot').options)item.textContent=localTime(item.value)
 $('aiLabel').hidden=!options.aiReady
 $('privateLiveSettings').hidden=options.liveAvailable!==true||!privateLive
 if(options.liveAvailable!==true){endPrivateLive('unavailable');$('privateLiveConsent').checked=false;$('privateLiveHint').hidden=true}
 if(options.sandbox){
 $('token').hidden=true
 $('login').querySelector('button').textContent='View my demo workspace'
 $('logout').textContent='Close dashboard'
 document.querySelector('footer').textContent='अGyan360 · Isolated demo workspace · Fictional records · No external messages'
 }}
// Only display source status actually returned by the server; do not suggest a booking or staff connection occurred.
function replyBadge(d){
 if(d.handoffDisclosure===true&&!d.action&&!d.handoff)return 'staff-disclosure'
 if(['complaint','followup','counsellor'].includes(d.action)||(!d.action&&d.handoff))return 'staff-offered'
 if(d.action==='visit')return 'visit-offered'
 const rows=Array.isArray(d.knowledge)?d.knowledge:[]
 if(rows.some(row=>row?.approval==='pending-approval'))return 'pending'
 if(rows.length&&rows.every(row=>row?.approval==='demo-approved'))return 'demo'
 return ''
}
function badgeLabel(b,language){
 const labels={
  'staff-disclosure':['स्टाफ से बात करने की जानकारी · लाइव ट्रांसफर नहीं','Staff se baat ki jaankari · live transfer nahi','Staff contact information · no live transfer'],
  'staff-offered':['स्टाफ से बात करने का विकल्प','Staff se baat ka option','Staff help offered'],
  'visit-offered':['विजिट फॉर्म उपलब्ध','Visit form available','Visit form available'],
  pending:['स्कूल से पुष्टि करें','School se confirm karein','School confirmation needed'],
  demo:['डेमो जानकारी','Demo jaankari','Demo information']
 }
 return labels[b]?.[language==='en'?2:language==='hinglish'?1:0]||''
}
function render(){
 turns=turns.slice(-20)
 if($('memory').checked){
  sessionStorage.agyanChat=JSON.stringify(turns)
  const {version,grade,academicYear,intent,topic,language,children,activeChild,informationOnly,answeredTopics,pending,dialogue}=conversationState
  sessionStorage.agyanContext=JSON.stringify({version,grade,academicYear,intent,topic,language,children,activeChild,informationOnly,answeredTopics,pending,dialogue,...memoryContactState(conversationState)})
 }else{delete sessionStorage.agyanChat;delete sessionStorage.agyanContext}
 $('log').replaceChildren()
 for(const t of turns.length?turns:[{text:'नमस्ते! मैं आरोही हूँ, स्कूल की AI रिसेप्शनिस्ट। बताइए, मैं आपकी क्या मदद कर सकती हूँ?',role:'model'}]){
 const p=document.createElement('p');p.className=t.role;p.textContent=t.text
 if(t.role==='model'){
  const grounding=badgeLabel(t.badge,$('language').value)
  const provider=t.engine==='Gemini · grounded demo'?'Gemini':t.engine==='Demo FAQ'?'Demo FAQ':''
  const label=[provider,grounding].filter(Boolean).join(' · ')
  if(label){const badge=document.createElement('span');badge.className='reply-badge';badge.textContent=label;p.append?.(badge)}
 }
 $('log').append(p)
 }
 $('log').scrollTop=$('log').scrollHeight
 $('optout').disabled=$('erase').disabled=!id; $('updateChoice').hidden=!id; if(!id)$('updateLead').checked=false
}
$('ai').checked=false; $('syntheticAdult').checked=false; $('voiceConsent').checked=false; $('privateLiveConsent').checked=false
let voiceState='ready',voiceTurnActive=false,micPermissionDenied=false
function setVoice(state){
 voiceState=state
 const labels={ready:'● तैयार · Ready',starting:'● माइक शुरू हो रहा है',listening:'● सुन रही हूँ · Listening',thinking:'● जवाब तैयार हो रहा है',speaking:'● बोल रही हूँ · Speaking',stopped:'● बातचीत रुकी · Stopped'}
 const active=['starting','listening','speaking'].includes(state)||(state==='thinking'&&voiceTurnActive)
 $('voiceStatus').textContent=labels[state]||labels.ready
 $('micLabel').textContent=active?'बात खत्म करें':'आरोही से बात करें'
 $('mic').setAttribute?.('aria-pressed',String(active))
 $('mic').disabled=state==='thinking'&&!voiceTurnActive
 $('stop').hidden=!active
 for(const el of document.querySelectorAll('[data-voice]'))el.classList.toggle('active',el.dataset.voice===state)
}
function showMicConsent(open){
 $('micConsentPanel').hidden=!open
 $('voicePrivacyToggle').setAttribute?.('aria-expanded',String(open))
 $('mic').setAttribute?.('aria-expanded',String(open))
 refreshMicConsent()
}
function refreshMicConsent(){
 $('voicePermission').textContent=micPermissionDenied?'ब्राउज़र ने माइक की अनुमति नहीं दी':$('voiceConsent').checked?'माइक की सहमति दी गई · ब्राउज़र की अनुमति अलग है':'माइक बंद · पहले सहमति दें'
 $('voicePrivacyToggle').hidden=$('micConsentPanel').hidden&&!$('voiceConsent').checked&&!micPermissionDenied
}
function positionNotice(screen){
 const dock=screen==='reception'?$('micConsentPanel').parentElement:$('noticeDock')
 // Keep the existing shared status node and move only its presentation, not its messages.
 if(!dock?.insertBefore)return
 if(screen==='reception')dock.insertBefore($('notice'),$('liveSpeech'))
 else dock.appendChild($('notice'))
}
$('voicePrivacyToggle').onclick=()=>{showMicConsent($('micConsentPanel').hidden)}
showMicConsent(false)
function showScreen(screen){
 if(screen!=='staff')lock()
 if(screen!=='knowledge')lockKnowledge()
 $('knowledgePanel').hidden=screen!=='knowledge'
 $('roiPanel')&&($('roiPanel').hidden=screen!=='roi')
 if(screen!=='reception')$('stop').click()
 positionNotice(screen)
 $('portal').hidden=!['reception','booking'].includes(screen)
 $('admin').hidden=screen!=='staff'
 $('reception').hidden=screen!=='reception'
 $('booking').hidden=screen!=='booking'
 for(const [id,target] of [['home','reception'],['bookingNav','booking'],['desk','staff'],['knowledgeNav','knowledge'],['roiNav','roi']])$(id).setAttribute('aria-pressed',String(screen===target))
}
function step(index){
 for(const [i,key] of ['familyStep','visitStep','consentStep'].entries()){
  $(key).hidden=i!==index
  $('step'+i).classList.toggle('active',i===index)
  $('step'+i).setAttribute('aria-current',i===index?'step':'false')
 }
 if(index===2){
  const fields=['parent','grade','session','intent','channel']
  if($('intent').value==='visit')fields.push('slot'); if($('intent').value==='complaint')fields.push('complaintCategory')
  $('summary').textContent=fields.map(k=>$(k).selectedOptions[0]?.textContent).join(' · ')
 }
 $(['parent','intent','consent'][index]).focus()
}
function booking(intent){
 $('intent').value=intent
 $('intent').onchange()
 if(intent==='counsellor')$('escalationType').value='human'
 if(intent==='complaint')$('escalationType').value='urgent-complaint'
 $('escalationType').onchange()
 showScreen('booking')
 step(0)
 window.scrollTo({top:0})
}
$('toVisit').onclick=$('editVisit').onclick=()=>step(1)
$('toFamily').onclick=()=>step(0)
$('toConsent').onclick=task(()=>{
 if($('intent').value==='visit'&&!$('slot').value)throw Error('No free visits. Choose another next step.')
 step(2)
})
let probeOnly=false,probeStart=0,replyStart=0,voiceMetrics={},busy=false,recognition,voiceVersion=0,autoListenVersion=0,chatVersion=0,muted=false,lastSpoken='',pendingAction=null,voiceFailures=0,micTimeout,lastFinalTranscript='',lastFinalAt=0
const clock=()=>globalThis.performance?.now?.()??Date.now()
// Operator pairing is kept apart from the existing staff token and ordinary
// text API. No permanent credential is ever asked for or stored by this UI.
const LIVE_CONSENT_VERSION='2026-12-26-fictional-adult-google-live-v1'
let livePairId='',livePairReady=false,livePairBusy=false,liveEpoch=0
const liveParams=()=>({session_id:sid,language:$('language').value,allowAI:$('privateLiveConsent').checked===true,syntheticAdult:$('syntheticAdult').checked===true,voiceConsent:$('voiceConsent').checked===true,consentVersion:LIVE_CONSENT_VERSION})
const liveAllowed=params=>options?.liveAvailable===true&&params.session_id===sid&&params.language===$('language').value&&$('privateLiveConsent').checked===true&&$('syntheticAdult').checked===true&&$('voiceConsent').checked===true&&!busy&&!muted&&!$('reception').hidden&&conversationState.contactBlocked!==true
async function liveApi(op,body){
 const r=await fetch('/api/live/'+op,{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',keepalive:op==='stop',body:JSON.stringify(body)})
 if(!r.ok)throw Object.assign(Error('Live demo unavailable'),{status:r.status})
 return r.json()
}
function liveMessage(reason){
 const messages={
  authorization:['ऑपरेटर की अनुमति नहीं मिली। अपना सवाल टाइप करें।','Operator approval unavailable. Type your question.'],
  quota:['Live की free limit अभी उपलब्ध नहीं है। अपना सवाल टाइप करें।','Live free quota unavailable. Type your question.'],
  permission:['माइक की अनुमति नहीं मिली। अपना सवाल टाइप करें।','Microphone permission unavailable. Type your question.'],
  unsupported:['इस ब्राउज़र में Live माइक उपलब्ध नहीं है। अपना सवाल टाइप करें।','Live microphone unsupported. Type your question.'],
  private:['निजी जानकारी का संकेत मिला। Live बातचीत बंद है। असली जानकारी साझा न करें।','Possible private information detected. Live ended; do not share real information.'],
  'spoken-stop':['Live बातचीत रोक दी गई। कोई CRM या संपर्क सेटिंग नहीं बदली गई।','Live conversation stopped. No CRM or contact setting changed.'],
  stopped:['Live बातचीत बंद है। फिर से माइक अपने आप नहीं खुलेगा।','Live conversation ended. Microphone will not restart automatically.'],
  consent:['Live की सहमति वापस ली गई। माइक बंद है।','Live consent withdrawn. Microphone stopped.'],
  text:['Live माइक बंद है। अब सवाल टाइप कर सकते हैं।','Live mic stopped; you can type now.'],
  expiry:['Live डेमो का समय खत्म हुआ। अपना सवाल टाइप करें।','Live demo expired. Type your question.']
 }
 const fallback=['Live जुड़ नहीं पाया। माइक और आवाज़ बंद हैं; अपना सवाल टाइप करें।','Live unavailable. Mic and playback stopped; type your question.']
 return (messages[reason]||fallback)[$('language').value==='en'?1:0]
}
function resetPair(){
 livePairId='';livePairReady=false;livePairBusy=false
 $('privateLivePairCode').hidden=true;$('privateLivePairCode').textContent=''
 $('privateLivePair').disabled=false;$('privateLivePair').textContent='ऑपरेटर कोड बनाएं'
}
const privateLive=globalThis.AarohiLiveVoice?.create({
 canContinue:liveAllowed,requestToken:params=>liveApi('token',params),
 reportStop:session_id=>liveApi('stop',{session_id}).catch(()=>{}),
 onState:state=>{voiceTurnActive=state!=='stopped';setVoice(state)},
 onTranscript:(input,output)=>{$('privateLiveInput').textContent=input?'आप: '+input:'';$('privateLiveOutput').textContent=output?'आरोही (Live): '+output:''},
 onEnd:reason=>{liveEpoch++;resetPair();$('privateLiveTranscript').hidden=true;$('privateLivePairStatus').textContent=liveMessage(reason);$('notice').textContent=liveMessage(reason);voiceTurnActive=false;setVoice('stopped')}
})
function endPrivateLive(reason='stopped'){
 const active=privateLive?.active()===true,paired=!!livePairId||livePairReady||livePairBusy
 if(!active&&!paired)return
 const previous=sid;liveEpoch++
 if(active)privateLive.stop(reason)
 else{resetPair();void liveApi('stop',{session_id:previous}).catch(()=>{});$('privateLivePairStatus').textContent=liveMessage(reason)}
 $('privateLiveTranscript').hidden=true;$('privateLiveInput').textContent='';$('privateLiveOutput').textContent=''
}
$('privateLiveConsent').onchange=()=>{
 if(!$('privateLiveConsent').checked)endPrivateLive('consent')
 else $('privateLivePairStatus').textContent='माइक और 18+ काल्पनिक डेमो की सहमति चुनें। फिर ऑपरेटर कोड बनाएं।'
 $('privateLiveHint').hidden=!$('privateLiveConsent').checked
}
$('privateLivePair').onclick=task(async()=>{
 if(!privateLive||!liveAllowed(liveParams())){
  $('privateLivePairStatus').textContent='तीनों सहमतियां जरूरी हैं। माइक की सहमति ऊपर और 18+ की सहमति Privacy में दें।';return
 }
 if(livePairReady||livePairBusy||privateLive.active())return
 const generation=++liveEpoch,params=liveParams()
 livePairBusy=true;$('privateLivePair').disabled=true
 try{
  if(!livePairId){
   const result=await liveApi('pair',params)
   if(generation!==liveEpoch||!liveAllowed(params)){void liveApi('stop',{session_id:params.session_id}).catch(()=>{});return}
   if(typeof result.pairCode!=='string'||!/^[A-F0-9]{16}$/.test(result.pairCode))throw Error('Pairing unavailable')
   livePairId=result.pairCode;$('privateLivePairCode').textContent=livePairId;$('privateLivePairCode').hidden=false
   $('privateLivePairStatus').textContent='यह कोड निजी ऑपरेटर को दें। 2 मिनट में अनुमति जांचें।'
   $('privateLivePair').textContent='ऑपरेटर की अनुमति जांचें'
  }else{
   const result=await liveApi('pair-status',{session_id:params.session_id})
   if(generation!==liveEpoch||!liveAllowed(params))return
   if(result.status==='approved'){
    livePairReady=true;livePairId='';$('privateLivePairCode').textContent='';$('privateLivePairCode').hidden=true
    $('privateLivePairStatus').textContent='एक Live डेमो की अनुमति मिली। ऊपर आरोही से बात करें दबाएं।'
    $('privateLivePair').textContent='ऑपरेटर की अनुमति मिली'
   }else if(result.status==='pending')$('privateLivePairStatus').textContent='ऑपरेटर की अनुमति अभी बाकी है। माइक बंद है।'
   else{resetPair();$('privateLivePairStatus').textContent='कोड खत्म या डेमो बंद है। अपना सवाल टाइप करें।'}
  }
 }catch(e){if(generation===liveEpoch){resetPair();$('privateLivePairStatus').textContent=liveMessage(e?.status===429?'quota':'authorization')}}
 finally{if(generation===liveEpoch){livePairBusy=false;$('privateLivePair').disabled=livePairReady}}
})
function startPrivateLive(){
 const params=liveParams()
 if(privateLive?.active()){endPrivateLive('stopped');return}
 if(!privateLive||!liveAllowed(params)){
  $('notice').textContent='Live के लिए माइक, 18+ काल्पनिक डेमो और Google Live की सहमति जरूरी है।'
  if(!$('voiceConsent').checked){showMicConsent(true);$('voiceConsent').focus?.()}
  return
 }
 if(!livePairReady){$('parentSettings').open=true;$('privateLivePair').focus?.();$('notice').textContent='पहले Settings में ऑपरेटर की अनुमति लें। माइक बंद है।';return}
 if(!privateLive.supported()){endPrivateLive('unsupported');$('notice').textContent=liveMessage('unsupported');return}
 // Start from THIS click (AudioContext gesture). Never use legacy recognition
 // simultaneously or relay this stream into ordinary chat/history.
 autoListenVersion++;voiceVersion++;stopListening();speech()?.cancel()
 pendingAction=null;$('chatAction').hidden=true;$('replyJump').hidden=true
 $('privateLiveTranscript').hidden=false;$('privateLiveInput').textContent='';$('privateLiveOutput').textContent=''
 voiceTurnActive=true;void privateLive.start(params)
}
function measureVoice(key,start){
 if(!start)return
 voiceMetrics[key]=Math.round(clock()-start)
 $('voiceTiming').textContent=Object.entries(voiceMetrics).map(([k,v])=>k+': '+v+' ms').join(' · ')
}
function spokenText(text,language){
 // Normalize common school abbreviations and digits for clearer Indian Hindi TTS.
 let value=String(text).replace(/\bAI\b/gi,'ए आई').replace(/\bFAQ\b/gi,'एफ ए क्यू').replace(/\bKG\b/gi,'के जी').replace(/\bCBSE\b/gi,'सी बी एस ई').replace(/\bICSE\b/gi,'आई सी एस ई')
 value=value.replace(/कक्षा\s*([1-8])\b/g,(_,n)=>'कक्षा '+['','एक','दो','तीन','चार','पाँच','छह','सात','आठ'][Number(n)])
 value=value.replace(/\bClass\s*([1-8])\b/gi,(_,n)=>'Class '+['','one','two','three','four','five','six','seven','eight'][Number(n)])
 return value.replace(/\s+/g,' ').trim()
}
function voiceSentences(text){
 // Short sentence chunks let browser TTS add prosodic pauses; don't split decimal/abbreviation punctuation.
 return String(text).match(/[^।!?;]+[।!?;]?/gu)?.map(s=>s.trim()).filter(Boolean)||[String(text)]
}
function voiceLocaleFor(text,preferred){
 if(preferred==='en')return 'en-IN'
 if(preferred==='hinglish'&&!/\p{Script=Devanagari}/u.test(text))return 'en-IN'
 return 'hi-IN'
}
function voiceDiagnostics(){
 const R=window.SpeechRecognition||window.webkitSpeechRecognition
 const voices=speech()?.getVoices?.()||[]
 const hindi=voices.filter(v=>/^hi(-|$)/i.test(v.lang))
 const indian=voices.filter(v=>/IN/i.test(v.lang))
 const femaleHints=voices.filter(v=>/female|swara|lekha|heera|aditi|veena/i.test(v.name))
 $('voiceDiagBrowser').textContent=navigator.userAgent
 $('voiceDiagSpeech').textContent=('speechSynthesis'in window)?'Supported':'Not supported'
 $('voiceDiagRecognition').textContent=R?'Supported (browser/cloud dependent)':'Not supported — text fallback'
 $('voiceDiagHindi').textContent=hindi.length+' Hindi voice(s); '+indian.length+' Indian locale voice(s)'
 $('voiceDiagFemale').textContent=femaleHints.length?'Voice name hints: '+femaleHints.map(v=>v.name).join(', '):'No reliable female voice metadata; browser voice gender may be unknown'
 $('voiceDiagNetwork').textContent=navigator.onLine?'Online (not proof of speech service availability)':'Offline — speech recognition may fail'
 $('voiceDiagPermission').textContent='Permission: '+($('voiceConsent').checked?'consented in this page':'not granted by this page')
 $('voiceDiagChecklist').textContent='Physical handset status: NOT VERIFIED here. Check mic permission, headset echo, Hindi clarity, Hinglish names, silence timeout, interruption and background noise on the target Android phone.'
}
const speech=()=>window.speechSynthesis||globalThis.speechSynthesis
function stopListening(){
 const r=recognition;recognition=null
 if(micTimeout)window.clearTimeout?.(micTimeout)
 r?.abort()
 $('liveSpeech').textContent=''
}
// Playback is output-only by default. Only a reply to a recognized voice turn
// carries the explicit listening lifecycle version captured by listen().
function speak(text,resumeVersion=null){
 if(muted){$('notice').textContent='आवाज़ बंद है। लिखित जवाब पढ़ें या Settings में आवाज़ चालू करें।';return}
 if(!text||!('speechSynthesis'in window)||!globalThis.SpeechSynthesisUtterance){$('notice').textContent='Voice output unavailable. Please use the text reply.';return}
 stopListening()
 const version=++voiceVersion,engine=speech()
 engine.cancel()
 const spoken=spokenText(text,$('language').value),chunks=voiceSentences(spoken)
 const voices=engine.getVoices?.()||[]
 const femaleHints=voices.filter(v=>/female|swara|lekha|heera|aditi|veena/i.test(v.name))
 let started=false
 const queuedAt=clock()
 setVoice('speaking')
 chunks.forEach((chunk,index)=>{
  if(version!==voiceVersion)return // Ignore remaining chunks after an interrupted playback.
  const u=new SpeechSynthesisUtterance(chunk)
  u.lang=voiceLocaleFor(chunk,$('language').value)
  u.rate=Number($('speechRate').value)||.95
  u.pitch=1.02
  const choices=voices.filter(v=>v.lang?.toLowerCase()===u.lang.toLowerCase())
  // Female identity is not exposed reliably by browser APIs. Prefer recognizable
  // Indian feminine voice names when present, otherwise best matching locale.
  u.voice=choices.find(v=>/female|swara|lekha|heera|aditi|veena/i.test(v.name))||choices.find(v=>/india|indian/i.test(v.name))||choices[0]||null
  u.onstart=()=>{if(version===voiceVersion&&!started){started=true;measureVoice('Speech start',queuedAt);measureVoice('Reply to speech',replyStart);replyStart=0}}
  u.onend=()=>{if(version===voiceVersion&&index===chunks.length-1){setVoice('ready');if(resumeVersion!==null&&$('continuousConsent').checked&&$('voiceConsent').checked&&!muted&&!busy&&resumeVersion===autoListenVersion){setTimeout(()=>{if(version===voiceVersion&&resumeVersion===autoListenVersion&&$('continuousConsent').checked&&$('voiceConsent').checked&&!muted&&!busy)listen(false)},450)}}}
  u.onerror=()=>{if(version===voiceVersion){voiceVersion++;engine.cancel();setVoice('ready');$('notice').textContent='Speech playback failed; the written reply is still available.'}}
  engine.speak(u)
 })
}
async function send(text,mode='text',resumeVersion=null){
 if(!text.trim())return
 if(mode==='text')endPrivateLive('text')
 if(mode==='text')autoListenVersion++ // A typed turn invalidates any queued continuous restart.
 if(busy)return
 if(mode==='text')voiceVersion++
 $('replyJump').hidden=true
 busy=true
 voiceTurnActive=mode==='voice'
 stopListening();speech()?.cancel()
 setVoice('thinking')
 try{
 const before=sid,version=voiceVersion,chat=chatVersion
 if(!options)await times()
 const history=[...turns,{role:'user',text}].slice(-20)
 const requestedAt=clock()
 const d=await api('chat',{history,state:conversationState,language:$('language').value,mode,allowAI:$('ai').checked,syntheticAdult:$('syntheticAdult').checked})
 if(before!==sid||chat!==chatVersion)return
 measureVoice('Chat response',requestedAt);replyStart=requestedAt
 conversationState=d.state||conversationState;if(d.intent==='privacy')history[history.length-1]={role:'user',text:'[Private demo input omitted]'};turns=[...history,{role:'model',text:d.reply,engine:d.engine,topic:d.state?.topic,badge:replyBadge(d)}];render()
 if(options.grades.includes(d.grade))$('grade').value=d.grade
 if(d.session)$('session').value=d.session
 pendingAction=['visit','complaint','followup','counsellor'].includes(d.action)?d.action:d.handoff?'counsellor':null
 $('chatAction').hidden=!pendingAction
 $('chatAction').textContent=pendingAction==='visit'?'डेमो विज़िट फॉर्म खोलें':pendingAction==='complaint'?'नमूना शिकायत फॉर्म खोलें':pendingAction==='followup'?'डेमो फॉलो-अप फॉर्म खोलें':'डेमो काउंसलर फॉर्म खोलें'
 $('question').value=''
 // Show the acknowledgement in chat only. A spoken acknowledgement would
 // re-arm continuous recognition when synthesis ends.
 if(d.intent==='stop'){
  autoListenVersion++;voiceVersion++;lastSpoken=''
  $('continuousConsent').checked=false
  stopListening();speech()?.cancel();setVoice('ready')
  return
 }
 lastSpoken=d.reply
 if(mode==='voice'&&version===voiceVersion)speak(d.reply,resumeVersion)
 if(mode==='text'&&!$('reception').hidden){
  const lang=$('language').value,visit=pendingAction==='visit'
  $('replyJump').textContent=lang==='en'?(visit?'Answer and visit form — view':'Answer ready — view'):lang==='hinglish'?(visit?'Jawab aur visit form dekhein':'Jawab aa gaya — dekhein'):(visit?'जवाब और विजिट फॉर्म देखें':'जवाब आ गया · देखें')
  $('replyJump').hidden=false
 }

 }catch(err){
  const lang=$('language').value
  if(err.status===400){
   // A rejected turn never joins the transcript or conversation state. Clear
   // the input and stale offer; show only fixed, localized safety guidance.
   $('question').value='';pendingAction=null;$('chatAction').hidden=true;$('chatAction').textContent='';$('replyJump').hidden=true
   autoListenVersion++
   $('notice').textContent=lang==='en'?'Do not share OTP, PIN, bank or card details, or private contact information. Use fictional demo questions only.':lang==='hinglish'?'OTP, PIN, bank ya card details aur private contact information share na karein. Sirf fictional demo questions poochhein.':'OTP, PIN, बैंक या कार्ड की जानकारी और निजी संपर्क विवरण साझा न करें। केवल काल्पनिक डेमो सवाल पूछें।'
  }else $('notice').textContent=lang==='en'?'Chat could not connect. Please try again or type later.':'बातचीत जुड़ नहीं पाई। फिर कोशिश करें या टाइप करें।'
 }finally{busy=false;voiceTurnActive=false;if(voiceState!=='speaking'&&voiceState!=='stopped')setVoice('ready');else if(voiceState==='stopped')$('mic').disabled=false}
}
$('memory').onchange=render
$('question').oninput=()=>{endPrivateLive('text');autoListenVersion++}
$('chat').onsubmit=task(()=>send($('question').value))
$('replyJump').onclick=()=>{const heading=$('transcriptTitle');heading.focus?.({preventScroll:true});heading.scrollIntoView?.({block:'start',behavior:'instant'})}
for(const group of ['chips','moreTopics'])for(const button of $(group).children)button.onclick=task(()=>send(button.dataset.question||button.textContent))
$('chatAction').onclick=()=>{if(pendingAction)booking(pendingAction)}
$('stop').onclick=()=>{endPrivateLive('stopped');voiceVersion++;voiceTurnActive=false;stopListening();speech()?.cancel();setVoice(busy?'stopped':'ready')}
$('mute').onclick=()=>{muted=!muted;$('mute').setAttribute('aria-pressed',String(muted));$('mute').textContent=muted?'आवाज़ चालू करें':'आवाज़ बंद करें';if(muted)$('stop').click()}
$('repeat').onclick=()=>{endPrivateLive('stopped');if(lastSpoken&&!busy)speak(lastSpoken)}
$('voiceConsent').onchange=()=>{if(!$('voiceConsent').checked){endPrivateLive('consent');$('privateLiveConsent').checked=false;$('privateLiveHint').hidden=true;$('continuousConsent').checked=false;$('stop').click()}else $('notice').textContent='माइक की अनुमति मिल गई। बात शुरू करने के लिए फिर से बटन दबाएं।';refreshMicConsent();voiceDiagnostics()};
$('continuousConsent').onchange=()=>{if($('continuousConsent').checked&&!$('voiceConsent').checked){$('continuousConsent').checked=false;$('notice').textContent='पहले माइक की अनुमति दें।';return}if(!$('continuousConsent').checked)$('stop').click();voiceDiagnostics()};
$('resumeVoice').onclick=task(()=>{if($('privateLiveConsent').checked){$('notice').textContent='Live के लिए ऊपर मुख्य माइक का इस्तेमाल करें।';return}listen(false)});
$('syntheticAdult').onchange=()=>{if(!$('syntheticAdult').checked){endPrivateLive('consent');$('privateLiveConsent').checked=false;$('privateLiveHint').hidden=true}};
$('language').onchange=()=>endPrivateLive('consent');
$('voiceDiagRefresh').onclick=voiceDiagnostics;
if(typeof window!=='undefined'&&typeof window.addEventListener==='function'){window.addEventListener('online',()=>{$('voiceDiagNetwork').textContent='Online — retry speech if needed';$('notice').textContent='Network restored. You can retry voice or use text.'});
window.addEventListener('offline',()=>{endPrivateLive('network');$('voiceDiagNetwork').textContent='Offline — speech recognition may fail';$('notice').textContent='Network unavailable. Typed demo questions remain available.'});
if(speech()?.addEventListener)speech().addEventListener('voiceschanged',voiceDiagnostics);
window.addEventListener('pagehide',()=>endPrivateLive('stopped'));
document.addEventListener?.('visibilitychange',()=>{if(document.hidden)endPrivateLive('stopped')});}

function listen(probe=false){
 const R=window.SpeechRecognition||window.webkitSpeechRecognition
 if(!R)throw Error('इस ब्राउज़र में माइक पहचान उपलब्ध नहीं है। कृपया टाइप करें।')
 if(!$('voiceConsent').checked){showMicConsent(true);$('voiceConsent').focus?.();throw Error('माइक चालू करने से पहले आवाज़ की सहमति चुनें।')}
 if(busy)return
 micPermissionDenied=false;showMicConsent(false)
 $('stop').click();probeOnly=probe;probeStart=clock()
 const resumeVersion=autoListenVersion,r=recognition=new R();voiceTurnActive=!probe;setVoice('starting');r.lang=$('language').value==='en'?'en-IN':'hi-IN'
 r.continuous=false;r.interimResults=true;r.maxAlternatives=3
 // Consume one final utterance only. Stop the microphone before replying so
 // Aarohi's own synthesized speech cannot become the next guardian question.
 const retryVoice=()=>{voiceFailures++;void api('telemetry',{signal:'voice_recognition_failure'}).catch(()=>{});$('liveSpeech').textContent='';$('notice').textContent=voiceFailures>=2?($('language').value==='en'?'Try typing or choose the demo counsellor option.':'कृपया सवाल टाइप करें या डेमो काउंसलर विकल्प चुनें।'):$('language').value==='en'?'I could not hear that clearly. Speak again or type your question.':$('language').value==='hinglish'?'Awaaz saaf nahi mili. Dobara boliye ya sawal type kijiye.':'आवाज़ साफ़ नहीं मिली। दोबारा बोलिए या सवाल टाइप कीजिए।';setVoice('ready')}
 r.onresult=e=>{
  if(recognition!==r)return
  const final=Array.from(e.results).filter(result=>result.isFinal===true)
  $('liveSpeech').textContent=Array.from(e.results).map(result=>result[0]?.transcript||'').join(' ').trim()
  if(!final.length)return
  const parts=final.map(result=>result[0])
  const text=parts.map(part=>part?.transcript||'').join(' ').trim()
  recognition=null;if(micTimeout)window.clearTimeout?.(micTimeout);r.stop();$('liveSpeech').textContent=''
  const now=clock(),normalized=text.toLocaleLowerCase('hi-IN').replace(/[\\s।,.!?]+/g,'')
  if(!text||parts.some(part=>typeof part?.confidence==='number'&&part.confidence>0&&part.confidence<.42)){retryVoice();$('notice').textContent='आवाज़ साफ़ नहीं मिली। कृपया धीरे बोलें, पास आएँ या सवाल टाइप करें।';return}
  if(normalized&&normalized===lastFinalTranscript&&now-lastFinalAt<2200){$('voiceProbeStatus').textContent='Duplicate transcription ignored (same utterance within 2.2s).';setVoice('ready');return}
  lastFinalTranscript=normalized;lastFinalAt=now
  voiceFailures=0;measureVoice('Speech recognition',probeStart);if(probeOnly){$('voiceProbeStatus').textContent='Recognized: '+text+' (manual pronunciation/noise check needed)';setVoice('ready');probeOnly=false;return} task(()=>send(text,'voice',resumeVersion))()
 }
 r.onnomatch=()=>{if(recognition!==r)return;recognition=null;r.stop();retryVoice()}
 r.onstart=()=>{if(recognition===r){setVoice('listening');micTimeout=window.setTimeout?.(()=>{if(recognition===r){stopListening();retryVoice()}},14000)}}
 r.onend=()=>{if(recognition!==r)return;recognition=null;if(micTimeout)window.clearTimeout?.(micTimeout);if(['starting','listening'].includes(voiceState))retryVoice()}
 r.onerror=e=>{if(recognition!==r)return;recognition=null;if(micTimeout)window.clearTimeout?.(micTimeout);retryVoice();if(e?.error==='not-allowed'||e?.error==='service-not-allowed'){micPermissionDenied=true;$('voiceConsent').checked=false;$('continuousConsent').checked=false;autoListenVersion++;showMicConsent(true);voiceDiagnostics();$('notice').textContent='माइक की अनुमति नहीं मिली। कृपया ब्राउज़र में अनुमति दें या टाइप करें।'}}
 r.onspeechend=()=>{if(recognition===r)r.stop()}
 try{r.start()}catch{recognition=null;retryVoice()}
}
$('mic').onclick=task(()=>{if(privateLive?.active()){endPrivateLive('stopped');return}if($('privateLiveConsent').checked){startPrivateLive();return}if(recognition||voiceState==='speaking'||(voiceState==='thinking'&&voiceTurnActive)){ $('stop').click();setVoice('stopped');return }listen(false)})
$('probeListen').onclick=task(()=>{endPrivateLive('stopped');listen(true)})
$('probeSpeak').onclick=()=>{endPrivateLive('stopped');if(!busy){$('voiceProbeStatus').textContent='Playing sample if speech synthesis is available; assess clarity manually.';speak($('language').value==='en'?'Hello! I’m Aarohi. Class five fees and school transport.':$('language').value==='hinglish'?'Namaste! Main Aarohi hoon. Class five ki fees aur bus ki jaankari.':'नमस्ते! कक्षा पाँच की फीस और बस की जानकारी। मैं आरोही, स्कूल की ए आई रिसेप्शनिस्ट हूँ।',null)}}

$('clear').onclick=()=>{endPrivateLive('stopped');$('privateLiveConsent').checked=false;$('privateLiveHint').hidden=true;chatVersion++;turns=[];conversationState={};lastSpoken='';voiceFailures=0;pendingAction=null;$('chatAction').hidden=true;$('replyJump').hidden=true;$('memory').checked=false;$('ai').checked=false;$('syntheticAdult').checked=false;render();$('stop').click()}
$('intent').onchange=()=>{$('times').hidden=$('intent').value!=='visit';$('complaintFields').hidden=$('intent').value!=='complaint'}
$('escalationType').onchange=()=>{const selected=$('escalationType').value;$('callbackFields').hidden=selected!=='callback';$('escalationConsentWrap').hidden=!selected;$('escalationConsent').checked=false}
$('lead').onsubmit=task(async()=>{
 const data=Object.fromEntries(['parent','grade','language','session','intent','channel'].map(k=>[k,$(k).value]))
 if($('escalationType').value==='urgent-complaint'){data.intent='complaint';data.complaintCategory=$('complaintCategory').value}
 data.fail=$('fail').checked
 if(data.intent==='complaint')data.complaintCategory=$('complaintCategory').value
 const slot=$('slot').value
 $('submit').disabled=true
 try{
 const updating=!!id&&$('updateLead').checked
 const answer=await api(updating?'update':'intake',{...data,...(updating?{id}:{}),consent:$('consent').checked,student:$('student').checked,studentConsent:$('student').checked})
 id=sessionStorage.lead=answer.id;render()
 $('receipt').textContent=answer.updated?'Sample enquiry corrected. Contact settings unchanged.':answer.duplicate?'Existing enquiry found. Contact settings unchanged.':'Sample enquiry saved in the demo CRM.'
 $('updateLead').checked=false
 if(answer.slot){$('receipt').textContent+=' Existing visit · '+localTime(answer.slot);return}
 if(data.intent==='visit'&&!data.fail){
 const result=await api('book',{id,slot})
 $('receipt').textContent+=' Demo visit reserved · '+localTime(result.slot);await times()
 }
 if($('escalationType').value&&!data.fail){
  if(!$('escalationConsent').checked)throw Error('Please consent to share this demo enquiry summary before submitting an escalation.')
  const payload={id,requestType:$('escalationType').value,consent:true}
  if(payload.requestType==='callback'){if(!$('callbackSlot').value)throw Error('Choose a callback time first.');payload.callbackAt=new Date($('callbackSlot').value).toISOString()}
  const request=await api('request-escalation',payload)
  const labels={human:'Human counsellor assistance', 'urgent-complaint':'Urgent complaint review','principal-meeting':'Principal meeting request',callback:'Callback request'}
  $('receipt').textContent+=' '+labels[payload.requestType]+' submitted successfully to the staff inbox (status: '+request.status+'). This is not a confirmed live transfer or completed callback.'
 }
 if(data.fail&&!answer.duplicate)$('receipt').textContent+=' CRM sync pending. Check sync queue in staff desk. No external message or callback was sent.'
 }finally{$('submit').disabled=false}
})
$('optout').onclick=task(async()=>{await api('optout',{id});$('receipt').textContent='Contact stopped. No further reminders.'})
$('reset').onclick=()=>{endPrivateLive('stopped');delete sessionStorage.lead;id=null;sid=sessionStorage.sid=uuid();$('lead').reset();$('ai').checked=false;$('syntheticAdult').checked=false;$('voiceConsent').checked=false;$('continuousConsent').checked=false;micPermissionDenied=false;showMicConsent(false);$('grade').value='Class 5';$('receipt').textContent='';$('clear').click();$('intent').onchange();step(0);task(times)()}
$('erase').onclick=task(async()=>{const result=await api('erase',{id});$('reset').click();$('notice').textContent=result.pendingDeletes?'Erased locally. Remote deletion pending in this workspace.':'Enquiry erased.'})
let reportData,deskVersion=0
function lock(){
 deskVersion++
 access=''
 reportData=null
 $('dashboard').hidden=true
 $('login').hidden=false
 $('lead-search').value=''
 $('filter').value='all'
 for(const k of ['records','metrics','activity','byGrade','byLanguage','empty','performanceMetrics','gapTopics'])$(k).replaceChildren()
}
$('home').onclick=()=>{showScreen('reception');task(times)()}
$('bookingNav').onclick=$('staffBooking').onclick=()=>booking('visit')
$('bookFromReception').onclick=()=>booking('enquiry')
$('backReception').onclick=$('staffHome').onclick=$('home').onclick
$('desk').onclick=()=>{showScreen('staff');window.scrollTo({top:0})}
$('chooseCounsellor').onclick=()=>booking('counsellor')
$('walkIn').onclick=()=>{$('reset').click();booking('enquiry')}
$('overview').onclick=()=>window.scrollTo({top:0})
$('pipelineNav').onclick=()=>$('lead-search').focus()
$('analyticsNav').onclick=()=>$('analytics').scrollIntoView({block:'center'})
const brandLink=document.querySelector?.('.brand');if(brandLink)brandLink.onclick=e=>{e.preventDefault();$('home').click()}
$('logout').onclick=lock
async function refresh(){
 const version=deskVersion
 const d=await api('report',{})
 if(version!==deskVersion||$('admin').hidden)return
 reportData=d
 window.missionSchoolAnalyticsData=d
 $('login').hidden=true;$('dashboard').hidden=false
 $('metrics').replaceChildren();$('records').replaceChildren()
 for(const value of [d.leads.length+(d.leads.length===1?' enquiry':' enquiries'),...(['SQLite','PostgreSQL'].includes(d.storage)?[d.crmRows+(d.crmRows===1?' CRM row':' CRM rows')]:[]),d.visits+(d.visits===1?' visit':' visits'),d.conversion+'% enrolled',d.errors.filter(e=>!e.reason.endsWith('deletion pending')).length+' pending sync',d.errors.filter(e=>e.reason.endsWith('deletion pending')).length+' pending deletions']){
 const el=document.createElement('div');el.className='stat';el.textContent=value;$('metrics').append(el)}
 for(const [id,field] of [['byGrade','grade_interest'],['byLanguage','language'],['byLanguage','preferred_contact_channel']]){
  const target=$(id)
  if(field!=='preferred_contact_channel')target.replaceChildren()
  const groups={}
  for(const lead of d.leads)(groups[lead[field]]??=[]).push(lead)
  for(const [name,items] of Object.entries(groups)){
   const label=document.createElement('label'),bar=document.createElement('progress')
   bar.max=d.leads.length
   bar.value=items.length
   label.textContent=({hi:'हिन्दी',en:'English',hinglish:'Hinglish',none:'No contact',phone:'Phone',email:'Email'}[name]||name)+' · '+items.length
   label.append(bar)
   target.append(label)
  }
  if(!d.leads.length)target.textContent='No enquiries yet'
 }
 const m=d.performance||{};$('performanceMetrics').replaceChildren()
 for(const [key,label] of Object.entries({conversations:'Conversations (24h)',turns:'Chat turns',admissionEnquiries:'Admission enquiries',qualifiedLeads:'Qualified leads',unanswered:'Missed / unanswered turns',knowledgeGaps:'Knowledge gap turns',repeated:'Repeated guardian questions',visits:'Visit bookings',followupScheduled:'Follow-ups scheduled',followupProcessed:'Simulated follow-ups processed',escalated:'Counsellor assignments',complaintsOpen:'Open complaints',averageLatencyMs:'Average server response (ms)',maxLatencyMs:'Max server response (ms)',crmSyncFailures:'Current CRM sync failures',pendingSync:'Pending sync',pendingDeletions:'Pending deletions'})){
  const item=document.createElement('div'),val=document.createElement('strong'),text=document.createElement('span');item.className='performance-stat';val.textContent=m[key]??'—';text.textContent=label;item.append(val,text);$('performanceMetrics').append(item)
 }
 $('gapTopics').textContent=Object.entries(m.gapTopics||{}).map(([topic,count])=>topic+' · '+count).join(' | ')||'No measured gaps in the current window.'
 pipeline()
 $('activity').textContent=d.events.slice().reverse().map(e=>e.at.slice(11,16)+' UTC · '+e.id.slice(0,6)+' · '+(options.sandbox?e.type.replace('Demo CRM synced','Staging CRM synced'):e.type)).join('\n')
}
function pipeline(){
 if(!reportData)return
 const {leads,errors}=reportData,query=$('lead-search').value.trim().toLowerCase()
 const rows=$('records')
 rows.replaceChildren()
 for(const l of leads){
  const failed=errors.filter(e=>e.id===l.id).map(e=>e.reason)
  if(![l.parent_name,l.id].some(value=>value.toLowerCase().includes(query)))continue
  if(!({all:true,visits:l.slot,assigned:l.assigned_counsellor,retry:failed.length})[$('filter').value])continue
  const row=document.createElement('tr')
  function cell(label,...lines){
   const td=document.createElement('td')
   td.dataset.label=label
   for(const text of lines){
    const line=document.createElement('div')
    line.textContent=text
    td.append(line)
   }
   row.append(td)
   return td
  }
  cell('Parent & ID',l.parent_name,l.id.slice(0,8))
  cell('Class',l.grade_interest,l.academic_session)
  const stage=cell('Stage',l.lead_status,l.next_action,l.priority+' priority')
  const status=cell('Status',...failed,l.slot?'Visit · '+localTime(l.slot):'No visit',l.next_followup_at?localTime(l.next_followup_at):'No reminder')
  if(l.slot)status.append(appointment(l))
  if(l.preferred_contact_channel!=='none'&&!l.optout_at){
   const date=document.createElement('input');date.type='datetime-local';date.setAttribute('aria-label','Sample follow-up time')
   const schedule=document.createElement('button');schedule.type='button';schedule.textContent='Schedule follow-up'
   schedule.onclick=task(async()=>{if(!date.value)throw Error('Choose a future time in your device timezone');await api('schedule-followup',{id:l.id,at:new Date(date.value).toISOString()});await refresh()})
   status.append(date,schedule)
  }
  if(l.intent==='complaint'){
   const cs=document.createElement('select');cs.setAttribute('aria-label','Sample complaint status');for(const v of ['open','reviewing','resolved'])cs.append(new Option(v,v));cs.value=l.complaint_status||'open'
   cs.onchange=task(async()=>{await api('resolve-complaint',{id:l.id,status:cs.value});await refresh()});status.append(cs)
  }
  const owner=cell('Counsellor')
  const select=document.createElement('select')
  select.setAttribute('aria-label','Assign counsellor for '+l.parent_name)
  if(!l.assigned_counsellor)select.append(new Option('Unassigned',''))
  for(const name of ['Anita','Ravi'])select.append(new Option(name,name))
  select.value=l.assigned_counsellor||''
  select.onchange=task(async()=>{
   const chosen=select.value
   select.value=l.assigned_counsellor||''
   if(chosen){await api('assign',{id:l.id,owner:chosen});await refresh()}
  })
  owner.append(select)
  const next=options.stages[options.stages.indexOf(l.lead_status)+1]
  if(next){
   const advance=document.createElement('button')
   advance.textContent='Move to '+next
   advance.onclick=task(async()=>{await api('advance',{id:l.id,stage:next});await refresh()})
   stage.append(advance)
  }
  rows.append(row)
 }
 $('pipeline').hidden=!rows.children.length
 $('empty').textContent=rows.children.length?'':leads.length?'No matches. Try another filter.':'No enquiries yet. Start a walk-in enquiry above.'
}
$('lead-search').oninput=$('filter').onchange=pipeline
$('login').onsubmit=task(async()=>{access=$('token').value;$('token').value='';await refresh()})
$('refresh').onclick=task(refresh)
for(const op of ['simulate','retry'])$(op).onclick=task(async()=>{const d=await api(op,{});await refresh();$('notice').textContent=d.count+' processed'})
task(async()=>{await times();for(const [key,values] of Object.entries({parent:options.families,grade:options.grades,session:options.sessions}))fill(key,values);$('grade').value='Class 5';render()})()

// Staff knowledge access is separate from the browser-scoped demo desk.
let knowledgeAccess='',knowledgeRows=[],faqVersion=0,faqSelected=null
async function knowledgeApi(op,data={}){
 const response=await fetch('/api/knowledge/'+op,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+knowledgeAccess},body:JSON.stringify(data)})
 const result=await response.json();if(!response.ok)throw Error(result.error||'Knowledge request failed');return result
}
function lockKnowledge(){knowledgeAccess='';knowledgeRows=[];faqSelected=null;faqVersion=0;$('knowledgeToken').value='';$('knowledgeDesk').hidden=true;$('knowledgeLogin').hidden=false;$('knowledgeList').replaceChildren();$('faqHistory').replaceChildren();for(const k of ['faqId','faqSource','faqQhi','faqAhi','faqQhinglish','faqAhinglish','faqQen','faqAen'])$(k).value=''}
$('knowledgeNav').onclick=()=>{showScreen('knowledge');window.scrollTo({top:0})}
$('roiNav').onclick=()=>{showScreen('roi');window.scrollTo({top:0})}
$('knowledgeLogout').onclick=lockKnowledge
async function knowledgeLoad(){
 const result=await knowledgeApi('list');knowledgeRows=result.entries;fill('faqTopic',[...new Set(knowledgeRows.map(r=>r.topic))]);knowledgeRender()
 $('knowledgeLogin').hidden=true;$('knowledgeDesk').hidden=false
}
function knowledgeRender(){
 const q=$('knowledgeSearch').value.toLowerCase(),f=$('knowledgeFilter').value
 const rows=knowledgeRows.filter(r=>(f==='all'||r.approval===f)&&(!q||[r.id,r.topic,...Object.values(r.questions)].join(' ').toLowerCase().includes(q)))
 $('knowledgeCount').textContent=rows.length+' of '+knowledgeRows.length+' FAQs · '+knowledgeRows.filter(r=>r.approval==='pending-approval').length+' pending'
 $('knowledgeList').replaceChildren()
 for(const r of rows){const b=document.createElement('button');b.type='button';b.className='faq-row';b.textContent=r.questions.hi+' · '+r.topic+' · '+r.approval;b.onclick=task(()=>selectFaq(r));$('knowledgeList').append(b)}
}
async function selectFaq(row){
 faqSelected=row?.id||null;faqVersion=row?.version||0;$('faqId').value=row?.id||'';$('faqId').readOnly=!!row;$('faqTopic').value=row?.topic||'fees';$('faqSource').value=row?.source||''
 for(const l of ['hi','hinglish','en']){$('faqQ'+l).value=row?.questions?.[l]||'';$('faqA'+l).value=row?.answers?.[l]||''}
 $('faqFictional').checked=false;$('faqReview').checked=false;$('faqState').textContent=row?row.approval+' · revision '+faqVersion:'New draft'
 $('faqApprove').disabled=!row||row.approval!=='pending-approval'||!faqVersion;$('faqDisable').disabled=!row||row.approval==='disabled'
 $('faqHistory').replaceChildren()
 if(row){const d=await knowledgeApi('history',{id:row.id});$('faqHistory').textContent=d.history.map(h=>new Date(h.occurred_at).toLocaleString()+' · '+h.action+' · v'+h.version+' · '+h.snapshot.approval).join('\n')||'Built-in catalogue; no changes yet'}
}
$('knowledgeLogin').onsubmit=task(async()=>{knowledgeAccess=$('knowledgeToken').value;$('knowledgeToken').value='';try{await knowledgeLoad()}catch(e){lockKnowledge();throw e}})
$('knowledgeSearch').oninput=$('knowledgeFilter').onchange=knowledgeRender
$('knowledgeNew').onclick=task(()=>selectFaq(null))
async function knowledgeSave(op,body){
 const d=await knowledgeApi(op,body);await knowledgeLoad();await selectFaq(d.entry)
}
$('knowledgeForm').onsubmit=task(()=>knowledgeSave('edit',{id:$('faqId').value,version:faqVersion,topic:$('faqTopic').value,source:$('faqSource').value,fictional:$('faqFictional').checked,questions:Object.fromEntries(['hi','hinglish','en'].map(l=>[l,$('faqQ'+l).value])),answers:Object.fromEntries(['hi','hinglish','en'].map(l=>[l,$('faqA'+l).value]))}))
$('faqApprove').onclick=task(()=>knowledgeSave('approve',{id:faqSelected,version:faqVersion,confirm:$('faqReview').checked}))
$('faqDisable').onclick=task(()=>knowledgeSave('disable',{id:faqSelected,version:faqVersion}))

// Accessible compact navigation for Android/mobile layouts.
const mobileToggle=document.getElementById('mobileNavToggle'),mainNav=document.getElementById('mainNav')
if(mobileToggle&&mainNav&&typeof mobileToggle.addEventListener==='function'&&typeof mainNav.addEventListener==='function'){
 const closeMenu=(restore=false)=>{mainNav.classList.remove('mobile-nav-open');mobileToggle.setAttribute('aria-expanded','false');mobileToggle.textContent='☰ मेनू';if(restore)mobileToggle.focus()}
 mobileToggle.addEventListener('click',()=>{const open=mainNav.classList.toggle('mobile-nav-open');mobileToggle.setAttribute('aria-expanded',String(open));mobileToggle.textContent=open?'✕ बंद':'☰ मेनू'})
 mainNav.addEventListener('click',e=>{if(e.target.closest('button'))closeMenu(mainNav.contains(document.activeElement))})
 const escapeMenu=e=>{if(e.key==='Escape'&&mainNav.classList.contains('mobile-nav-open')){e.preventDefault();closeMenu(true)}}
 mobileToggle.addEventListener('keydown',escapeMenu);mainNav.addEventListener('keydown',escapeMenu)
}

// Secure staff-only human escalation inbox. Every mutation uses the existing staff bearer token.
function escalationApi(op,data={}){return api(op,data)}
function renderEscalations(){
 if(!reportData)return
 const list=reportData.escalations||[],available=reportData.counsellors||{}
 $('escalationAvailability').replaceChildren()
 for(const name of ['Anita','Ravi','Principal']){
  const wrap=document.createElement('label');wrap.className='consent'
  const check=document.createElement('input');check.type='checkbox';check.checked=!!available[name]?.available;check.setAttribute('aria-label',name+' available')
  check.onchange=task(async()=>{await escalationApi('counsellor-availability',{staffName:name,available:check.checked});await refresh()})
  const text=document.createElement('span');text.textContent=name+' · '+(available[name]?.status||'Unknown')
  wrap.append(check,text);$('escalationAvailability').append(wrap)
 }
 $('escalationSummary').replaceChildren()
 for(const [label,value] of [['Open requests',list.filter(e=>e.status!=='resolved').length],['Urgent',list.filter(e=>e.priority==='Urgent'&&e.status!=='resolved').length],['Pending',list.filter(e=>e.status==='pending').length],['Resolved',list.filter(e=>e.status==='resolved').length]]){
  const card=document.createElement('div');card.className='performance-stat';const strong=document.createElement('strong');strong.textContent=value;const span=document.createElement('span');span.textContent=label;card.append(strong,span);$('escalationSummary').append(card)
 }
 $('escalationInbox').replaceChildren()
 for(const e of [...list].sort((a,b)=>({Urgent:0,High:1,Normal:2,Low:3}[a.priority]??4)-({Urgent:0,High:1,Normal:2,Low:3}[b.priority]??4)||Date.parse(a.createdAt)-Date.parse(b.createdAt))){
  const lead=reportData.leads.find(l=>l.id===e.leadId),card=document.createElement('article');card.className='escalation-card'
  const title=document.createElement('h3');title.textContent=(lead?.parent_name||'Fictional guardian')+' · '+e.requestType.replaceAll('-',' ')
  const meta=document.createElement('p');meta.textContent='Lead '+e.leadId.slice(0,8)+' · '+(lead?.grade_interest||'Grade n/a')+' · '+e.status+' · '+e.priority+' priority'
  const summary=document.createElement('p');summary.textContent='Conversation summary: '+e.summary+' (No transcript stored in escalation record.)'
  const timing=document.createElement('p');const response=e.firstResponseAt?Math.max(0,Math.round((Date.parse(e.firstResponseAt)-Date.parse(e.createdAt))/60000))+' min to first staff response':'Waiting '+Math.max(0,Math.round((Date.now()-Date.parse(e.createdAt))/60000))+' min for first response';timing.textContent=timingLabel(e,timing,response)
  const callback=document.createElement('p');callback.textContent=e.callbackAt?'Callback requested for '+localTime(e.callbackAt)+' · scheduled only, not placed':'No callback time requested'
  card.append(title,meta,summary,timing,callback)
  if(e.status!=='resolved'){
   const actions=document.createElement('div');actions.className='actions'
   const staff=document.createElement('select');staff.setAttribute('aria-label','Assign staff for escalation '+e.id.slice(0,8));for(const name of ['Anita','Ravi','Principal'])staff.append(new Option(name,name));staff.value=e.assignedTo||'Anita'
   const assign=document.createElement('button');assign.type='button';assign.textContent='Assign';assign.onclick=task(async()=>{await escalationApi('escalations-assign',{escalationId:e.id,assignedTo:staff.value,staffName:'Staff'});await refresh();renderEscalations()})
   actions.append(staff,assign)
   if(e.status==='assigned'){
    const accept=document.createElement('button');accept.type='button';accept.textContent='Accept as '+e.assignedTo;accept.onclick=task(async()=>{await escalationApi('escalations-accept',{escalationId:e.id,staffName:e.assignedTo});await refresh();renderEscalations()});actions.append(accept)
   }
   const priority=document.createElement('select');priority.setAttribute('aria-label','Escalation priority');for(const p of ['Low','Normal','High','Urgent'])priority.append(new Option(p,p));priority.value=e.priority;priority.onchange=task(async()=>{await escalationApi('escalations-priority',{escalationId:e.id,priority:priority.value});await refresh();renderEscalations()});actions.append(priority)
   const note=document.createElement('textarea');note.rows=2;note.maxLength=500;note.placeholder='Staff-only note (synthetic details only)';note.setAttribute('aria-label','Staff note for escalation')
   const addNote=document.createElement('button');addNote.type='button';addNote.textContent='Add staff note';addNote.onclick=task(async()=>{if(note.value.trim().length<2)throw Error('Enter a short staff note');await escalationApi('escalations-note',{escalationId:e.id,note:note.value,staffName:'Staff'});await refresh();renderEscalations()})
   const resolution=document.createElement('textarea');resolution.rows=2;resolution.maxLength=500;resolution.placeholder='Resolution note (required to close)';resolution.setAttribute('aria-label','Escalation resolution note')
   const resolve=document.createElement('button');resolve.type='button';resolve.textContent='Mark resolved';resolve.onclick=task(async()=>{if(resolution.value.trim().length<3)throw Error('Add a resolution note first');await escalationApi('escalations-resolve',{escalationId:e.id,resolution:resolution.value,staffName:'Staff'});await refresh();renderEscalations()})
   actions.append(note,addNote,resolution,resolve);card.append(actions)
  }
  const notes=document.createElement('details'),notesSummary=document.createElement('summary');notesSummary.textContent='Staff notes & escalation history';notes.append(notesSummary)
  const noteList=document.createElement('ul');for(const n of e.notes||[]){const item=document.createElement('li');item.textContent=localTime(n.at)+' · '+n.staff+': '+n.note;noteList.append(item)}notes.append(noteList)
  const history=document.createElement('ol');for(const h of e.history||[]){const item=document.createElement('li');item.textContent=localTime(h.at)+' · '+h.action+' · '+h.status;history.append(item)}notes.append(history);card.append(notes)
  if(reportData.errors?.some(err=>err.id===e.leadId)){const pending=document.createElement('p');pending.className='delivery-warning';pending.textContent='CRM mirror sync pending; the internal escalation request is saved. Retry sync from the existing CRM queue.';card.append(pending)}
  $('escalationInbox').append(card)
 }
 $('escalationEmpty').hidden=list.length>0
}
function timingLabel(e,el,response){el.textContent='Response time: '+response;return el.textContent}
$('escalationsNav').onclick=()=>{$('escalationsPanel').hidden=false;renderEscalations();$('escalationsPanel').scrollIntoView({block:'start'})}
$('escalationsRefresh').onclick=task(async()=>{await refresh();renderEscalations()})
$('escalationsRetry').onclick=task(async()=>{const result=await escalationApi('retry',{});await refresh();renderEscalations();$('notice').textContent='CRM retry finished · '+(result.count||0)+' records processed. External notifications remain disabled.'})
