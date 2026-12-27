// Native Gemini Live audio via WebRTC. No audio or transcripts are persisted here.
const el=id=>document.getElementById(id)
const dialog=el('geminiLiveDialog')
if(dialog&&typeof dialog.showModal==='function'){
 const talk=el('welcomeTalk'),textChat=el('welcomeChat'),workspaceTalk=el('workspaceLive')
 const state=el('geminiLiveState'),orb=el('liveOrb'),audio=el('liveAudio'),setup=el('liveSetup'),controls=el('liveControls'),start=el('liveStart'),consent=el('liveConsent'),code=el('liveCode'),caption=el('liveCaptions')
 let ready=false,peer=null,stream=null,channel=null,attempt=0,timer=null,connectTimer=null,deadline=0,muted=false,connecting=false,active=false
 const texts=new Map()
 function status(text,mode='ready'){state.textContent=text;orb.dataset.state=mode}
 function updateStart(){start.disabled=!ready||!consent.checked||!code.value.trim()||connecting||active}
 function release(message='Conversation ended. Microphone is off.'){
  attempt++;connecting=false;active=false;clearInterval(timer);timer=null;clearTimeout(connectTimer);connectTimer=null
  const old=peer,oldChannel=channel;peer=null;channel=null
  stream?.getTracks().forEach(track=>track.stop());stream=null
  if(oldChannel?.readyState==='open'){try{oldChannel.send(JSON.stringify({event_type:'interaction.cancel'}))}catch{};setTimeout(()=>{try{old?.close()}catch{}},250)}else if(old)try{old.close()}catch{}
  audio.pause();audio.srcObject=null;muted=false;el('liveMute').setAttribute('aria-pressed','false');el('liveMute').textContent='Mute mic'
  el('livePlay').hidden=true;controls.hidden=true;setup.hidden=false;consent.checked=false;code.value='';texts.clear();caption.replaceChildren();caption.hidden=true
  status(message);updateStart()
 }
 async function availability(){
  const generation=attempt
  ready=false;updateStart();status('Checking Live availability…')
  try{
   const response=await fetch('/api/live/status',{cache:'no-store'}),data=await response.json()
   if(generation!==attempt||!dialog.open)return
   ready=response.ok&&data.ready===true
   status(ready?'Ready · Start when you are comfortable.':'Gemini Live sandbox is not configured yet. Use existing voice or text.')
  }catch{if(generation===attempt)status('Live availability could not be checked. Use text chat.')}
  updateStart()
 }
 function addCaption(entry){
  if(!entry)return
  const text=entry.parts.join('').trim()
  if(!text)return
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
   case 'output.audio.start':status('Aarohi is speaking','speaking');break
   case 'output.audio.stop':case 'output.interrupted':status(muted?'Microphone muted':'Listening · Speak naturally',muted?'ready':'listening');break
   case 'output.transcript.start':texts.set(event.transcript_id,{source:event.source||'model',parts:[]});break
   case 'output.transcript.delta':if(event.transcription_type!=='interim'&&typeof event.text==='string')texts.get(event.transcript_id)?.parts.push(event.text);break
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
  if(!ready||!consent.checked||!code.value.trim()||connecting||active)return
  if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection){status('Live voice is unavailable on this browser. Use text chat.');return}
  const version=++attempt,access=code.value.trim()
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
    audio.srcObject=e.streams[0]||new MediaStream([e.track]);audio.play().catch(()=>{el('livePlay').hidden=false})
   }
   events.onmessage=e=>message(e.data,version)
   events.onopen=()=>{
    if(version!==attempt)return
    clearTimeout(connectTimer);connectTimer=null;connecting=false;active=true;setup.hidden=true;controls.hidden=false;el('liveMute').disabled=false;code.value=''
    stream.getAudioTracks().forEach(track=>{track.enabled=true})
    deadline=Date.now()+180000;status('Connected · Listening','listening')
    timer=setInterval(()=>{const left=Math.max(0,deadline-Date.now());el('liveTimer').textContent='Session remaining: '+Math.ceil(left/1000)+'s';if(!left)release('Three-minute pilot session ended. Microphone is off.')},1000)
   }
   events.onclose=()=>{if(version===attempt)release('Live connection closed. Microphone is off.')}
   connection.onconnectionstatechange=()=>{
    if(version===attempt&&['failed','closed'].includes(connection.connectionState))release('Live connection lost. You can retry or use text chat.')
   }
   connectTimer=setTimeout(()=>{if(version===attempt&&connecting)release('Live connection timed out. Try again or use text chat.')},45000)
   status('Connecting securely to Gemini Live…','thinking')
   await connection.setLocalDescription(await connection.createOffer());await waitIce(connection)
   if(version!==attempt)return
   const response=await fetch('/api/live/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session_id:sessionStorage.sid,allowLive:true,syntheticAdult:true,demo_code:access,language:el('welcomeLanguage').value,offer_sdp:connection.localDescription.sdp})})
   if(version!==attempt)return
   const result=await response.json()
   if(!response.ok)throw Error(result.error||'Gemini Live is unavailable.')
   await connection.setRemoteDescription({type:'answer',sdp:result.answer_sdp})
  }catch(error){
   if(version===attempt)release(error?.name==='NotAllowedError'?'Microphone permission was denied. Allow it in browser site settings or use text.':error?.message?.startsWith('Gemini Live')||error?.message?.startsWith('Incorrect Live')||error?.message?.startsWith('Live demo')?error.message:'Could not connect to Live. Check your network and microphone permission.')
  }
 }
 const openLive=()=>{release();dialog.showModal();void availability()}
 talk.onclick=openLive;workspaceTalk.onclick=openLive;el('mobileLive').onclick=openLive
 consent.onchange=()=>{if(!consent.checked&&(active||connecting))release('Consent withdrawn. Microphone is off.');else updateStart()}
 code.oninput=updateStart;start.onclick=()=>void connect()
 el('liveStop').onclick=()=>release()
 el('liveMute').onclick=()=>{if(!active||!stream)return;muted=!muted;stream.getAudioTracks().forEach(track=>{track.enabled=!muted});el('liveMute').setAttribute('aria-pressed',String(muted));el('liveMute').textContent=muted?'Unmute mic':'Mute mic';status(muted?'Microphone muted':'Listening · Speak naturally',muted?'ready':'listening')}
 el('livePlay').onclick=()=>audio.play().then(()=>{el('livePlay').hidden=true}).catch(()=>status('Tap Enable voice playback to hear Aarohi.'))
 el('liveClose').onclick=()=>{release();dialog.close()}
 el('liveFallback').onclick=()=>{release();dialog.close();textChat?.click()}
 dialog.addEventListener('cancel',()=>release());dialog.addEventListener('close',()=>release())
 window.addEventListener('pagehide',()=>release())
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&(connecting||active))release('Session ended while the page was hidden. Microphone is off.')})
}
