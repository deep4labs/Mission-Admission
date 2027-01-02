// Native Gemini Live audio via WebRTC. No audio or transcripts are persisted here.
// A finished visitor transcript can suggest a review form, never save data.
function visitDraftFromTranscript(source,text){
 if(source!=='user'||typeof text!=='string'||!text.trim()||text.length>300)return null
 const digits='०१२३४५६७८९'
 const value=text.normalize('NFKC').toLowerCase().replace(/[०-९]/g,c=>String(digits.indexOf(c))).replace(/[’‘]/g,"'").trim()
 // Fail closed on contact information, negative instructions and questions
 // about the booking process rather than a request to reserve a visit.
 const withoutSession=value.replace(/\b(?:2027\s*[-–—/]\s*(?:20)?28|2028\s*[-–—/]\s*(?:20)?29)\b/g,' ')
 if(/@|(?:\d[ .-]*){7}/.test(withoutSession)||/\b(?:not|no|never|cancel|don't|dont|do not|nahi|nahin|mat|kaise|kab|how|when|what|fees)\b|नहीं|नही|मत|रद्द|कैसे|कब|फीस/.test(value))return null
 const visit=/\b(?:school\s+visit|campus\s+visit|school\s+tour|campus\s+tour)\b|स्कूल\s*(?:विज़िट|विजिट|भ्रमण)|कैंपस\s*(?:विज़िट|विजिट)|विद्यालय\s*भ्रमण/
 const ask=/\b(?:book|reserve|schedule|karna\s+hai|kar\s+do|kar\s+dijiye|karni\s+hai|chah(?:ta|ti)\s+hoon)\b|बुक|आरक्षित|करना है|करनी है|कर दीजिए|कर दें|चाहता|चाहती/
 if(!visit.test(value)||!ask.test(value))return null
 const words={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,ek:1,do:2,teen:3,char:4,chaar:4,paanch:5,panch:5,chhe:6,chhah:6,saat:7,aath:8,'एक':1,'दो':2,'तीन':3,'चार':4,'पांच':5,'पाँच':5,'छह':6,'सात':7,'आठ':8}
 const candidates=new Set()
 for(const match of value.matchAll(/(?:\bclass\b|\bgrade\b|कक्षा|क्लास)\s+(?:([1-8])(?!\d)|([a-z]+)|([\u0900-\u097f]+))/g)){
  const number=Number(match[1])||words[match[2]||match[3]]
  if(number)candidates.add('Class '+number)
 }
 if(/\bnursery\b|नर्सरी/.test(value))candidates.add('Nursery')
 if(/\bkg\b|केजी|के जी/.test(value))candidates.add('KG')
 const sessions=new Set()
 for(const match of value.matchAll(/\b(2027|2028)\s*[-–—/]\s*(?:20)?(28|29)\b/g)){
  if((match[1]==='2027'&&match[2]==='28')||(match[1]==='2028'&&match[2]==='29'))sessions.add(match[1]+'–'+match[2])
 }
 // Keep only allowlisted optional values, never prose or raw transcripts.
 return {intent:'visit',grade:candidates.size===1?[...candidates][0]:null,session:sessions.size===1?[...sessions][0]:null}
}
const el=id=>document.getElementById(id)
const dialog=el('geminiLiveDialog')
if(dialog&&typeof dialog.showModal==='function'){
 const talk=el('welcomeTalk'),textChat=el('welcomeChat')
 const L=text=>window.aarohiTranslate?.(text)||text
 const state=el('geminiLiveState'),orb=el('liveOrb'),audio=el('liveAudio'),setup=el('liveSetup'),controls=el('liveControls'),start=el('liveStart'),consent=el('liveConsent'),code=el('liveCode'),caption=el('liveCaptions')
 let ready=false,peer=null,stream=null,channel=null,attempt=0,timer=null,connectTimer=null,deadline=0,muted=false,connecting=false,active=false
 const texts=new Map(),retry=el('liveRetry'),visitReview=el('liveVisitReview'),visitHint=el('liveVisitHint'),visitChat=el('liveVisitChat')
 let pendingVisit=null
 const nativeResult=el('liveBookingResult')
 const nativeTool=window.aarohiCreateNativeVisitTool?.({
  process:(text,context)=>window.aarohiNativeVisitTurn?.(text,context),
  send:event=>{if(channel?.readyState!=='open')throw Error('Live tool unavailable');channel.send(JSON.stringify(event))},
  isActive:()=>active&&consent.checked&&channel?.readyState==='open',
  onGuidance:result=>{if(nativeResult){nativeResult.textContent=result.reply;nativeResult.hidden=false;nativeResult.scrollTop=0}}
 })
 function clearVisit(){pendingVisit=null;visitReview.hidden=true;visitHint.hidden=true;if(visitChat)visitChat.hidden=true}
 let context=null,meterTimer=null,drainTimer=null
 // Unlock audio directly in a tap. The analyser is only attached after explicit mic consent.
 function unlockAudio(){
  const Context=window.AudioContext||window.webkitAudioContext
  if(!Context)return
  try{
   context??=new Context()
   if(context.state!=='running')void context.resume().catch(()=>{})
  }catch{} // Native WebRTC playback still works without Web Audio.
 }
 function closeAudioContext(){
  if(context){void context.close().catch(()=>{});context=null}
 }
 function resumeOutput(){
  clearTimeout(drainTimer);drainTimer=null;audio.muted=false
 }
 function interruptOutput(){
  // Keep consuming RTP while silencing the previous turn. The provider handles
  // turn cancellation via VAD. interaction.cancel would terminate the whole call.
  audio.muted=true
  clearTimeout(drainTimer)
  drainTimer=setTimeout(resumeOutput,250)
 }
 function watchMic(media){
  if(!context||context.state!=='running')return
  try{
   const source=context.createMediaStreamSource(media),meter=context.createAnalyser()
   meter.fftSize=1024
   source.connect(meter)
   const samples=new Float32Array(meter.fftSize)
   let consecutive=0
   meterTimer=setInterval(()=>{
    if(!active||muted||orb.dataset.state!=='speaking'){consecutive=0;return}
    meter.getFloatTimeDomainData(samples)
    let power=0
    for(const sample of samples)power+=sample*sample
    consecutive=power/samples.length>0.004?consecutive+1:0
    if(consecutive>=3)interruptOutput()
   },25)
  }catch{} // Remote interruption events remain available on unsupported devices.
 }
 function status(text,mode='ready'){state.textContent=L(text);orb.dataset.state=mode}
 function updateStart(){start.disabled=!ready||!consent.checked||!code.value.trim()||connecting||active}
 function release(message='Conversation ended. Microphone is off.'){
  attempt++;connecting=false;active=false;clearInterval(timer);timer=null;clearTimeout(connectTimer);connectTimer=null
  clearInterval(meterTimer);meterTimer=null
  closeAudioContext()
  retry.hidden=true;el('liveTimer').textContent=''
  const old=peer,oldChannel=channel;peer=null;channel=null
  stream?.getTracks().forEach(track=>track.stop());stream=null
  if(oldChannel?.readyState==='open'){try{oldChannel.send(JSON.stringify({event_type:'interaction.cancel'}))}catch{};setTimeout(()=>{try{old?.close()}catch{}},250)}else if(old)try{old.close()}catch{}
  audio.pause();audio.srcObject=null;resumeOutput();muted=false;el('liveMute').setAttribute('aria-pressed','false');el('liveMute').textContent=L('Mute mic')
  el('livePlay').hidden=true;controls.hidden=true;setup.hidden=false;consent.checked=false;code.value='';texts.clear();caption.replaceChildren();caption.hidden=true;clearVisit();nativeTool?.reset();if(nativeResult){nativeResult.hidden=true;nativeResult.textContent=''}
  status(message);updateStart()
 }
 async function availability(){
  const generation=attempt
  ready=false;retry.hidden=true;updateStart();status('Checking Live availability…')
  try{
   const response=await fetch('/api/live/status',{cache:'no-store'}),data=await response.json()
   if(generation!==attempt||!dialog.open)return
   ready=response.ok&&data.ready===true
   status(ready?'Ready · Start when you are comfortable.':'Gemini Live sandbox is not configured yet. Use existing voice or text.')
  }catch{if(generation===attempt)status('Live availability could not be checked. Use text chat.')}
  if(generation===attempt)retry.hidden=ready
  updateStart()
 }
 function addCaption(entry){
  if(!entry)return
  const text=entry.parts.join('').trim()
  if(entry.source==='user')clearVisit()
  if(entry.source==='user'&&entry.finalParts?.length)void nativeTool?.finish(entry.id,entry.finalParts.join('').trim())
  if(entry.source==='model'&&entry.finalParts?.length)nativeTool?.modelFinal(entry.finalParts.join('').trim())
  if(!text)return
  if(entry.source==='user'){
   if(active&&consent.checked&&typeof window.aarohiReviewLiveVisit==='function'){
    pendingVisit=visitDraftFromTranscript(entry.source,text)
    visitReview.hidden=!pendingVisit
    visitHint.hidden=!pendingVisit
    if(visitChat)visitChat.hidden=!pendingVisit
    if(pendingVisit)visitHint.textContent=L('Visit request heard. Nothing is booked yet.')
   }
  }
  const line=document.createElement('p');line.className=entry.source==='user'?'live-caption-user':'live-caption-model'
  // Text stays in the live dialog only, never sent to CRM or stored.
  line.textContent=(entry.source==='user'?'You: ':'Aarohi: ')+text
  caption.append(line);while(caption.childElementCount>12)caption.firstElementChild.remove()
  caption.hidden=false;caption.scrollTop=caption.scrollHeight
 }
 function message(raw,version){
  if(version!==attempt)return
  let event;try{event=JSON.parse(raw)}catch{return}
  switch(event.event_type){
   case 'interaction.connected':status('Listening · Speak naturally','listening');break
   case 'interaction.status_update':
    if(event.status==='idle')status(muted?'Microphone muted':'Listening · Speak naturally',muted?'ready':'listening')
    else if(event.status==='in_progress'||event.status==='processing')status('Thinking…','thinking')
    break
   case 'output.audio.start':resumeOutput();status('Aarohi is speaking','speaking');break
   case 'output.interrupted':
    interruptOutput()
    for(const [id,entry] of texts)if(entry.source==='model')texts.delete(id)
    status(muted?'Microphone muted':'Listening · Speak naturally',muted?'ready':'listening');break
   case 'output.audio.stop':status(muted?'Microphone muted':'Listening · Speak naturally',muted?'ready':'listening');break
   case 'output.transcript.start':
    if(event.source==='user'&&orb.dataset.state==='speaking')interruptOutput()
    if(event.source==='user')nativeTool?.begin(event.transcript_id)
    texts.set(event.transcript_id,{id:event.transcript_id,source:event.source||'model',parts:[],finalParts:[]});break
   case 'output.transcript.delta':if(event.transcription_type!=='interim'&&typeof event.text==='string')texts.get(event.transcript_id)?.parts.push(event.text);if(event.transcription_type==='final'&&typeof event.text==='string')texts.get(event.transcript_id)?.finalParts.push(event.text);break
   case 'function_call':nativeTool?.call(event);break
   case 'output.transcript.stop':addCaption(texts.get(event.transcript_id));texts.delete(event.transcript_id);break
   case 'interaction.completed':release('Live conversation completed. Microphone is off.');break
   case 'interaction.requires_reconnection':release('Live needs a new connection. Please start another session.');break
   case 'error':release('Live connection stopped. Try again or use text chat.');break
  }
 }
 function waitIce(connection){
  if(connection.iceGatheringState==='complete')return Promise.resolve()
  return new Promise((resolve,reject)=>{
   const done=()=>{clearTimeout(timeout);connection.removeEventListener('icegatheringstatechange',onState);resolve()}
   const onState=()=>{if(connection.iceGatheringState==='complete')done()}
   const timeout=setTimeout(()=>{connection.removeEventListener('icegatheringstatechange',onState);if(connection.localDescription?.sdp)resolve();else reject(Error('Could not prepare connection.'))},5000)
   connection.addEventListener('icegatheringstatechange',onState)
  })
 }
 async function connect(){
  if(document.hidden||!ready||!consent.checked||!code.value.trim()||connecting||active)return
  if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection){status('Live voice is unavailable on this browser. Use text chat.');return}
  const version=++attempt,access=code.value.trim()
  unlockAudio();retry.hidden=true
  connecting=true;updateStart();status('Waiting for microphone permission…','thinking');controls.hidden=false;el('liveMute').disabled=true
  try{
   const media=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false})
   if(version!==attempt||!dialog.open){media.getTracks().forEach(track=>track.stop());return}
   stream=media;stream.getAudioTracks().forEach(track=>{track.enabled=false})
   const connection=peer=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]})
   for(const track of media.getAudioTracks())connection.addTrack(track,media)
   const events=channel=connection.createDataChannel('events')
   connection.ontrack=e=>{
    if(version!==attempt)return
    audio.srcObject=e.streams[0]||new MediaStream([e.track]);audio.play().catch(()=>{if(version===attempt)el('livePlay').hidden=false})
   }
   events.onmessage=e=>message(e.data,version)
   events.onopen=()=>{
    if(version!==attempt)return
    clearTimeout(connectTimer);connectTimer=null;connecting=false;active=true;setup.hidden=true;controls.hidden=false;el('liveMute').disabled=false;code.value=''
    stream.getAudioTracks().forEach(track=>{track.enabled=true})
    watchMic(stream)
    deadline=Date.now()+180000;status('Connected · Listening','listening')
    timer=setInterval(()=>{const left=Math.max(0,deadline-Date.now());el('liveTimer').textContent=L('Session remaining:')+' '+Math.ceil(left/1000)+'s';if(!left)release('Three-minute pilot session ended. Microphone is off.')},1000)
   }
   events.onclose=()=>{if(version===attempt)release('Live connection closed. Microphone is off.')}
   connection.onconnectionstatechange=()=>{
    if(version===attempt&&['failed','closed'].includes(connection.connectionState))release('Live connection lost. You can retry or use text chat.')
   }
   connectTimer=setTimeout(()=>{if(version===attempt&&connecting)release('Live connection timed out. Try again or use text chat.')},45000)
   status('Connecting securely to Gemini Live…','thinking')
   await connection.setLocalDescription(await connection.createOffer());await waitIce(connection)
   if(version!==attempt)return
   const response=await fetch('/api/live/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session_id:sessionStorage.sid,allowLive:true,syntheticAdult:true,demo_code:access,language:el('language').value,offer_sdp:connection.localDescription.sdp})})
   if(version!==attempt)return
   const result=await response.json()
   if(version!==attempt)return
   if(!response.ok)throw Error(result.error||'Gemini Live is unavailable.')
   await connection.setRemoteDescription({type:'answer',sdp:result.answer_sdp})
  }catch(error){
   if(version!==attempt)return
   release(error?.name==='NotAllowedError'?'Microphone permission was denied. Allow it in browser site settings or use text.':error?.message?.startsWith('Gemini Live')||error?.message?.startsWith('Incorrect Live')||error?.message?.startsWith('Live demo')?error.message:'Could not connect to Live. Check your network and microphone permission.')
   retry.hidden=false
  }
 }
 const openLive=()=>{
  el('stop')?.click()
  release();unlockAudio();dialog.showModal();void availability()
 }
 retry.onclick=()=>{unlockAudio();code.focus();void availability()}
 talk.onclick=openLive;el('mobileLive').onclick=openLive
 // A Pages link only opens the setup screen. Starting audio still needs a tap.
 if(window.location?.pathname==='/'&&window.location.hash==='#aarohi-live'){
  release();dialog.showModal();void availability()
 }
 consent.onchange=()=>{if(!consent.checked&&(active||connecting))release('Consent withdrawn. Microphone is off.');else updateStart()}
 code.oninput=updateStart;start.onclick=()=>void connect()
 el('liveStop').onclick=()=>release()
 el('liveMute').onclick=()=>{if(!active||!stream)return;muted=!muted;stream.getAudioTracks().forEach(track=>{track.enabled=!muted});el('liveMute').setAttribute('aria-pressed',String(muted));el('liveMute').textContent=L(muted?'Unmute mic':'Mute mic');status(muted?'Microphone muted':'Listening · Speak naturally',muted?'ready':'listening')}
 el('livePlay').onclick=()=>audio.play().then(()=>{el('livePlay').hidden=true}).catch(()=>status('Tap Enable voice playback to hear Aarohi.'))
 el('liveClose').onclick=()=>{release();dialog.close()}
 el('liveFallback').onclick=()=>{release();dialog.close();textChat?.click()}
 // Always-visible manual booking: no microphone, provider request or pilot code.
 const manualVisit=el('liveManualVisit')
 if(manualVisit)manualVisit.onclick=()=>{release();dialog.close();void window.aarohiReviewLiveVisit?.({intent:'visit'})}
 if(visitChat)visitChat.onclick=()=>{
  if(!active||!consent.checked||!pendingVisit||typeof window.aarohiContinueVisitInChat!=='function')return
  const draft=pendingVisit
  release();dialog.close();window.aarohiContinueVisitInChat(draft)
 }
 visitReview.onclick=()=>{
  if(!active||!consent.checked||!pendingVisit||typeof window.aarohiReviewLiveVisit!=='function')return
  const draft=pendingVisit
  // End the live microphone connection first. Only the allowlisted suggestion
  // is handed to the existing consent/review form; no server mutation here.
  release();dialog.close();void window.aarohiReviewLiveVisit(draft)
 }
 dialog.addEventListener('cancel',()=>release());dialog.addEventListener('close',()=>{if(!dialog.open)release()})
 window.addEventListener('pagehide',()=>release())
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)return
  // The tap unlocks audio before there is a call. Keep the unopened form intact.
  if(!connecting&&!active){closeAudioContext();return}
  release('Session ended while the page was hidden. Microphone is off.')
 })
}
