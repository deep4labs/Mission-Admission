// Isolated synthetic operator voice controller. No browser storage, CRM,
// permanent secrets or automatic reconnect. Loaded before the existing app.
;(function(root){
 const MODEL='gemini-live-1',VERSION='v1beta'
 const PATH='wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained'
 const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}]+/gu,' ').replace(/\s+/g,' ').trim()
 const stopRequested=text=>{
  const q=normalize(text)
  return /^(?:(?:please|aarohi|आरोही|प्लीज|कृपया) )*(?:stop(?: now)?|stop (?:talking|speaking|listening)(?: now)?|(?:do not|don t) (?:talk|speak|listen)(?: anymore)?|be quiet|shut up|wait(?: a moment| a second)?|hold on(?: a second)?|one moment|just a second|(?:जरा |ज़रा |अरे )?रुकिए(?: ज़रा| जरा| एक मिनट)?|रुको (?:जरा|ज़रा)|एक मिनट|(?:zara |jara )?rukiye(?: zara| jara)?|(?:theek hai |thik hai |okay )?bas(?: ab (?:chup raho|band karo))?|(?:ab )?(?:chup raho|band karo|ruk jao|bas karo|bolna band karo|mat bolo)|(?:अब )?(?:बस|बस करो|बंद करो|चुप रहो|रुको|रुकिए|बोलना बंद करो|बोलना बंद कीजिए|मत बोलो|चुप हो जाओ|बोलना रोक दो)|ठीक है बस(?: अब चुप रहो)?)(?: please| अभी| अब| प्लीज)?$/u.test(q)
   || /\b(?:unsubscribe|opt out|stop (?:all )?(?:contact|calls?|messages?|reminders?|follow up)|do not (?:contact|call|message) me|no more (?:calls?|messages?)|(?:call|message|whatsapp|contact) mat karna|delete my (?:data|details|enquiry|record)|forget everything about me)\b|(?:कॉल|मैसेज|संपर्क|व्हाट्सऐप|फोन)(?:\s+\S+){0,3}\s+(?:मत|बंद|नहीं)|(?:मेरी|मेरा|अपनी|अपना)(?:\s+\S+){0,5}\s+(?:हटा|मिटा|डिलीट|मिटाएं|हटाएं)/u.test(q)
 }
 const likelySensitive=s=>/@|(?:[0-9०-९][ .-]*){7}|(?:\botp\b|\bpin\b|\bpassword\b|ओटीपी|पिन|पासवर्ड)[^\n]{0,30}[0-9०-९]{3,6}/iu.test(String(s||''))
 const validToken=(t,now)=>t?.model===MODEL&&t.apiVersion===VERSION&&t.uses===1&&t.mode==='synthetic-operator-only'&&typeof t.token==='string'&&/^auth_tokens\/[A-Za-z0-9._~-]{16,512}$/.test(t.token)&&
  Date.parse(t.expireTime)>now&&Date.parse(t.expireTime)<=now+200000&&Date.parse(t.newSessionExpireTime)>now&&Date.parse(t.newSessionExpireTime)<=Date.parse(t.expireTime)
 const stopTracks=stream=>{for(const t of stream?.getTracks?.()||[])try{t.stop()}catch{}}
 function create(options){
  const env=options.env||root,now=options.now||Date.now,
   schedule=options.setTimeout||env.setTimeout.bind(env),cancel=options.clearTimeout||env.clearTimeout.bind(env)
  let current=null
  const state=(r,s)=>{if(current===r&&!r.closed)options.onState?.(s)}
  const valid=r=>current===r&&!r.closed&&options.canContinue?.(r.params)===true
  const supported=()=>!!(env.isSecureContext&&env.navigator?.mediaDevices?.getUserMedia&&(env.AudioContext||env.webkitAudioContext)&&env.AudioWorkletNode&&env.WebSocket&&env.btoa&&env.atob)
  function flush(r){
   for(const source of r.sources){try{source.onended=null;source.stop();source.disconnect()}catch{}}
   r.sources.clear();r.nextAudio=0
  }
  function dispose(r,reason='stopped',report=true){
   if(!r||r.closed)return
   r.closed=true;if(current===r)current=null
   for(const timer of r.timers)cancel(timer);r.timers.clear()
   // Synchronous local cleanup comes first, before the best-effort server stop.
   try{if(r.worklet){r.worklet.port.onmessage=null;r.worklet.port.close?.();r.worklet.disconnect()}}catch{}
   try{r.input?.disconnect()}catch{};try{r.gain?.disconnect()}catch{}
   stopTracks(r.stream);r.stream=null;flush(r)
   try{if(r.socket&&r.socket.readyState<2)r.socket.close(1000,'demo ended')}catch{}
   try{r.rejectReady?.(Error('closed'))}catch{}
   try{const closing=r.context?.close();closing?.catch?.(()=>{})}catch{}
   r.inputText=r.outputText=''
   try{options.onTranscript?.('','')}catch{}
   options.onState?.('stopped');options.onEnd?.(reason)
   if(report&&r.requested&&!r.reported){r.reported=true;void Promise.resolve().then(()=>options.reportStop?.(r.params.session_id)).catch(()=>{})}
  }
  function timer(r,fn,ms){const t=schedule(()=>{r.timers.delete(t);if(current===r&&!r.closed)fn()},ms);r.timers.add(t);return t}
  function removeTimer(r,t){cancel(t);r.timers.delete(t)}
  function ensure(r){if(!valid(r)){dispose(r,'consent');throw Error('closed')}}
  function send(r,payload){
   ensure(r)
   if(r.socket?.readyState!==1||r.socket.bufferedAmount>131072){dispose(r,'network');throw Error('closed')}
   r.socket.send(JSON.stringify(payload))
  }
  function base64(buffer){
   const bytes=new Uint8Array(buffer);if(!bytes.length||bytes.length>6400||bytes.length%2)throw Error('invalid frame')
   let binary='';for(const b of bytes)binary+=String.fromCharCode(b)
   return env.btoa(binary)
  }
  function play(r,part){
   ensure(r)
   const mime=String(part.mimeType||''),m=/^audio\/pcm(?:;\s*rate=(16000|24000|48000))?$/i.exec(mime)
   if(!m||typeof part.data!=='string'||part.data.length>400000)throw Error('bad audio')
   const rate=Number(m[1]||24000),raw=env.atob(part.data)
   if(raw.length%2||!raw.length)throw Error('bad audio')
   const samples=raw.length/2,context=r.context
   const startAt=Math.max(context.currentTime+.025,r.nextAudio||0)
   if(startAt-context.currentTime+samples/rate>8)throw Error('audio queue full')
   const buffer=context.createBuffer(1,samples,rate),channel=buffer.getChannelData(0)
   for(let i=0;i<samples;i++){const n=raw.charCodeAt(i*2)|(raw.charCodeAt(i*2+1)<<8);channel[i]=(n>=32768?n-65536:n)/32768}
   const source=context.createBufferSource();source.buffer=buffer;source.connect(context.destination);r.sources.add(source)
   r.nextAudio=startAt+samples/rate;state(r,'speaking')
   source.onended=()=>{r.sources.delete(source);try{source.disconnect()}catch{};if(valid(r)&&!r.sources.size&&r.complete)state(r,'listening')}
   source.start(startAt)
  }
  async function process(r,event){
   if(!valid(r)){if(current===r&&!r.closed)dispose(r,'consent');return}
   let message
   try{
    const data=event.data,raw=typeof data==='string'?data:typeof data?.text==='function'?await data.text():new TextDecoder().decode(data)
    if(!valid(r))return
    if(raw.length>600000)throw Error('oversize')
    message=JSON.parse(raw)
   }catch{dispose(r,'provider');return}
   if(!valid(r))return
   if(message.error){dispose(r,Number(message.error.code)===429?'quota':'provider');return}
   if(message.goAway||message.toolCall){dispose(r,'provider');return} // no resumption or tools
   if(message.setupComplete){r.resolveReady?.();r.resolveReady=r.rejectReady=null;return}
   const c=message.serverContent;if(!c)return
   // Input and output transcription messages can arrive independently. No raw
   // transcript is persisted, placed in ordinary history, or sent to local CRM.
   // Track confirmed utterance boundaries. An interruption may precede, follow,
   // or carry the new input transcription; do not append it to a prior question.
   if(c.interrupted){
    flush(r);r.outputText='';r.complete=false
    if(!r.interruptInputStarted){r.inputText='';r.inputFinished=false}
   }
   if(typeof c.inputTranscription?.text==='string'){
    if(r.complete||r.inputFinished){
     r.interruptInputStarted=r.sources.size>0||(!r.complete&&!!r.outputText)
     r.inputText=r.outputText='';r.complete=false;r.inputFinished=false
    }
    r.inputText+=c.inputTranscription.text
    r.inputFinished=c.inputTranscription.finished===true
    if(r.inputText.length>1200||likelySensitive(r.inputText)){dispose(r,'private');return}
    if(stopRequested(r.inputText)){dispose(r,'spoken-stop');return}
   }
   if(c.interrupted){
    r.interruptInputStarted=false;options.onInterruption?.();state(r,'listening')
    options.onTranscript?.(r.inputText,'')
    return // never enqueue an interrupted generation's remaining audio
   }
   if(typeof c.outputTranscription?.text==='string'){
    r.outputText+=c.outputTranscription.text
    if(r.outputText.length>1600||likelySensitive(r.outputText)){dispose(r,'private');return}
   }
   options.onTranscript?.(r.inputText,r.outputText)
   if(c.inputTranscription?.finished===true&&!r.sources.size)state(r,'thinking')
   try{for(const part of c.modelTurn?.parts||[])if(part.inlineData)play(r,part.inlineData)}catch{dispose(r,'playback');return}
   if(c.turnComplete){r.complete=true;r.interruptInputStarted=false;if(!r.sources.size)state(r,'listening')}
  }
  async function start(params){
   // Explicit caller-side click plus current consent are mandatory. This
   // controller never starts by itself, on a retry, or on a status callback.
   if(current)return false
   if(options.canContinue?.(params)!==true){options.onEnd?.('consent');return false}
   if(!supported()){options.onEnd?.('unsupported');return false}
   const r=current={params,closed:false,requested:true,reported:false,sources:new Set(),timers:new Set(),nextAudio:0,inputText:'',outputText:'',complete:false,inputFinished:false,interruptInputStarted:false}
   state(r,'starting')
   try{
    // AudioContext activation is synchronous in the explicit gesture; mic is
    // not requested until the approved token and socket setup are verified.
    const Audio=env.AudioContext||env.webkitAudioContext
    r.context=new Audio()
    if(r.context.sampleRate<16000||!r.context.audioWorklet)throw Error('unsupported')
    const startTimer=timer(r,()=>dispose(r,'network'),25000)
    await r.context.resume();ensure(r)
    r.requested=true
    let token
    try{token=await options.requestToken(params)}catch(e){if(valid(r))dispose(r,e?.status===429?'quota':e?.status===403?'authorization':'network');return false}
    ensure(r)
    if(!validToken(token,now())){dispose(r,'provider');return false}
    const expire=Date.parse(token.expireTime),connectBy=Date.parse(token.newSessionExpireTime)
    timer(r,()=>dispose(r,'expiry'),Math.max(1,expire-now()))
    let socketURL=PATH+'?access_token='+encodeURIComponent(token.token)
    r.socket=new env.WebSocket(socketURL);socketURL='';token=null
    r.socket.binaryType='arraybuffer'
    const ready=new Promise((resolve,reject)=>{r.resolveReady=resolve;r.rejectReady=reject})
    let chain=Promise.resolve()
    r.socket.onmessage=e=>{chain=chain.then(()=>process(r,e)).catch(()=>{if(valid(r))dispose(r,'provider')})}
    r.socket.onclose=e=>{if(valid(r))dispose(r,e?.code===1013?'quota':'network')}
    r.socket.onerror=()=>{if(valid(r))dispose(r,'network')}
    r.socket.onopen=()=>{
     if(!valid(r)||now()>=connectBy){dispose(r,'expiry');return}
     try{send(r,{setup:{model:'models/'+MODEL}})}catch{dispose(r,'network')}
    }
    await ready;ensure(r)
    removeTimer(r,startTimer)
    const permissionTimer=timer(r,()=>dispose(r,'permission'),30000)
    let stream
    try{stream=await env.navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false})}
    catch{if(valid(r))dispose(r,'permission');return false}
    if(!valid(r)){stopTracks(stream);dispose(r,'consent');return false}
    r.stream=stream
    await r.context.audioWorklet.addModule('/live-audio-worklet.js');ensure(r)
    removeTimer(r,permissionTimer)
    const tracks=stream.getAudioTracks?.()||stream.getTracks?.()||[]
    if(!tracks.length||tracks.some(t=>t.readyState==='ended'))throw Error('no mic')
    for(const t of tracks)t.addEventListener?.('ended',()=>{if(valid(r))dispose(r,'permission')},{once:true})
    r.input=r.context.createMediaStreamSource(stream)
    r.worklet=new env.AudioWorkletNode(r.context,'aarohi-live-pcm',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]})
    r.gain=r.context.createGain();r.gain.gain.value=0
    r.worklet.port.onmessage=e=>{
     if(!valid(r)){dispose(r,'consent');return}
     try{send(r,{realtimeInput:{audio:{mimeType:'audio/pcm;rate=16000',data:base64(e.data)}}})}catch{dispose(r,'network')}
    }
    r.input.connect(r.worklet);r.worklet.connect(r.gain);r.gain.connect(r.context.destination)
    state(r,'listening');return true
   }catch{if(current===r&&!r.closed)dispose(r,'network');return false}
  }
  return {start,stop:reason=>dispose(current,reason||'stopped'),active:()=>!!current,supported}
 }
 root.AarohiLiveVoice=Object.freeze({create,stopRequested,likelySensitive})
})(globalThis)
