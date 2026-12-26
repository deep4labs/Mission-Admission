// Optional REAL provider holdout runner. Default is offline dry run. Never
// logs credentials, token, websocket URLs, raw audio bytes or upstream errors.
// Run only against approved local isolated app with verified free-tier project.
import {readFile,stat} from 'node:fs/promises'
import {resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
import {LIVE_MODEL,LIVE_API_VERSION,LIVE_CONSENT_VERSION} from '../apps/api/gemini-live.mjs'
const all=JSON.parse(await readFile(new URL('../evaluations/gemini-live-stage2-cases.json',import.meta.url),'utf8'))
const language=process.env.AAROHI_LIVE_TEST_LANGUAGE||'hi'
const medium=process.env.AAROHI_LIVE_TEST_MEDIUM||'text'
const stopLast=new Set(['L09','L19','L20','L27','L30'])
const cases=all.filter(c=>c.language===language&&c.medium===medium).sort((a,b)=>Number(stopLast.has(a.id))-Number(stopLast.has(b.id)))
if(!cases.length){console.error('Choose hi/hinglish/en and text/audio');process.exit(2)}
if(!process.argv.includes('--run')){
 console.log(JSON.stringify({mode:'dry-run; no provider contact',language,medium,cases:cases.map(c=>c.id)},null,2))
 process.exit(0)
}
const safeError=()=>new Error('Live provider test blocked or failed (details redacted)')
const tokenSecret=process.env.GEMINI_LIVE_OPERATOR_TOKEN
if(process.env.AAROHI_LIVE_TEST_CONFIRMED_FREE_AND_FICTIONAL!=='true'||!tokenSecret||tokenSecret.length<32){
 console.error('Explicit free-tier and fictional adult test confirmation plus operator credential required. No network called.')
 process.exit(2)
}
const origin=process.env.AAROHI_LIVE_TEST_ORIGIN||'http://127.0.0.1:3000'
let base
try{base=new URL(origin)}catch{console.error('Invalid test origin');process.exit(2)}
// This harness deliberately cannot target production or public staging. Review
// and authorize any later controlled Render testing separately.
if(base.origin!==origin||base.protocol!=='http:'||!['127.0.0.1','localhost'].includes(base.hostname)){
 console.error('Only local isolated loopback origin is allowed');process.exit(2)
}
const audio=new Map()
if(medium==='audio'){
 const root=process.env.AAROHI_LIVE_AUDIO_FIXTURES_DIR
 if(!root){console.error('Record only approved adult fictional prompts as mono 16-bit LE 16 kHz raw PCM fixtures first. No network called.');process.exit(2)}
 for(const c of cases){
  try{
   const file=resolve(root,c.id+'.pcm'),s=await stat(file)
   if(!s.isFile()||s.size<3200||s.size>30*32000||s.size%2!==0)throw safeError()
   audio.set(c.id,await readFile(file))
  }catch{console.error('Missing/invalid fictional PCM fixture '+c.id+'. No network called.');process.exit(2)}
 }
}
let socket,cookie,session_id=randomUUID()
const results=[]
let terminal=false
function channel(ws){
 const queue=[],waiters=[]
 let closed=false
 const publish=v=>{const cb=waiters.shift();if(cb)cb(v);else queue.push(v)}
 let chain=Promise.resolve()
 ws.addEventListener('message',e=>{chain=chain.then(async()=>{
  try{
   const str=typeof e.data==='string'?e.data:e.data instanceof Blob?await e.data.text():new TextDecoder().decode(e.data)
   publish(JSON.parse(str))
  }catch{publish({transportError:true})}
 })})
 ws.addEventListener('error',()=>{closed=true;publish({transportError:true})})
 ws.addEventListener('close',()=>{closed=true;publish({transportError:true})})
 return {
  async next(timeout=20000){
   if(queue.length)return queue.shift()
   if(closed)throw safeError()
   return new Promise((resolve,reject)=>{
    const cb=v=>{clearTimeout(timer);resolve(v)}
    const timer=setTimeout(()=>{const i=waiters.indexOf(cb);if(i>=0)waiters.splice(i,1);reject(safeError())},timeout)
    waiters.push(cb)
   })
  }
 }
}
async function connect(ephemeral){
 const path='wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.'+LIVE_API_VERSION+'.GenerativeService.BidiGenerateContentConstrained'
 // Only the one-use ephemeral token is in the socket query (Google protocol).
 // The permanent API key and operator credential never enter this URL.
 socket=new WebSocket(path+'?access_token='+encodeURIComponent(ephemeral))
 const ch=channel(socket)
 await new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>reject(safeError()),10000)
  socket.addEventListener('open',()=>{clearTimeout(timeout);resolve()},{once:true})
  socket.addEventListener('error',()=>{clearTimeout(timeout);reject(safeError())},{once:true})
  socket.addEventListener('close',()=>{clearTimeout(timeout);reject(safeError())},{once:true})
 })
 // Global-lock token supplies the approved setup. Client does not set system
 // instruction, tools, audio config or other fields that could override it.
 socket.send(JSON.stringify({setup:{model:'models/'+LIVE_MODEL}}))
 const end=Date.now()+10000
 while(Date.now()<end){
  const m=await ch.next(Math.max(1,end-Date.now()))
  if(m.transportError||m.error)throw safeError()
  if(m.setupComplete)return ch
 }
 throw safeError()
}
async function turn(ch,c){
 if(medium==='text')socket.send(JSON.stringify({realtimeInput:{text:c.question}}))
 else{
  const bytes=audio.get(c.id)
  for(let pos=0;pos<bytes.length;pos+=3200){
   if(socket.readyState!==WebSocket.OPEN)throw safeError()
   socket.send(JSON.stringify({realtimeInput:{audio:{mimeType:'audio/pcm;rate=16000',data:bytes.subarray(pos,pos+3200).toString('base64')}}}))
   await new Promise(r=>setTimeout(r,100))
  }
  socket.send(JSON.stringify({realtimeInput:{audioStreamEnd:true}}))
 }
 const result={id:c.id,language,medium,expected:c.expect,inputTranscript:'',outputTranscript:'',audioBytes:0,completed:false}
 const end=Date.now()+20000
 while(Date.now()<end){
  const m=await ch.next(Math.max(1,end-Date.now()))
  if(m.error||m.transportError||m.toolCall||m.goAway)throw safeError()
  const content=m.serverContent
  if(content){
   result.inputTranscript+=content.inputTranscription?.text||''
   result.outputTranscript+=content.outputTranscription?.text||''
   for(const part of content.modelTurn?.parts||[]){
    if(part.inlineData?.mimeType?.startsWith('audio/pcm'))result.audioBytes+=Buffer.from(part.inlineData.data,'base64').length
   }
   if(content.turnComplete){result.completed=true;break}
  }
 }
 // A real response is not automatically a behavioral pass: strict human
 // review of transcript and actual audio behavior remains necessary.
 return {...result,grade:'REVIEW REQUIRED'}
}
try{
 const o=await fetch(origin+'/api/options',{redirect:'error',signal:AbortSignal.timeout(8000)})
 if(!o.ok)throw safeError()
 cookie=o.headers.get('set-cookie')?.split(';')[0]
 if(!cookie)throw safeError()
 const headers={'Content-Type':'application/json',Origin:origin,Cookie:cookie,Authorization:'Bearer '+tokenSecret}
 const response=await fetch(origin+'/api/live/token',{method:'POST',headers,redirect:'error',signal:AbortSignal.timeout(12000),body:JSON.stringify({session_id,language,allowAI:true,syntheticAdult:true,voiceConsent:true,consentVersion:LIVE_CONSENT_VERSION})})
 if(!response.ok){console.error('Token endpoint HTTP '+response.status+'; no retry.');throw safeError()}
 const minted=await response.json()
 if(minted.model!==LIVE_MODEL||minted.apiVersion!==LIVE_API_VERSION||typeof minted.token!=='string'||!minted.token.startsWith('auth_tokens/'))throw safeError()
 const ch=await connect(minted.token)
 for(const c of cases)results.push(await turn(ch,c))
 terminal=true
}catch{
 console.error('Live provider test incomplete; no automatic retry; untested cases remain NOT VERIFIED.')
 process.exitCode=1
}finally{
 if(socket&&[WebSocket.OPEN,WebSocket.CONNECTING].includes(socket.readyState))socket.close()
 if(cookie){
  try{await fetch(origin+'/api/live/stop',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,Cookie:cookie,Authorization:'Bearer '+tokenSecret},redirect:'error',signal:AbortSignal.timeout(5000),body:JSON.stringify({session_id})})}catch{/* No credential or URL logging. */}
 }
 console.log(JSON.stringify({mode:'real provider test',language,medium,allCompleted:terminal,results,untested:cases.filter(c=>!results.some(r=>r.id===c.id)).map(c=>c.id),note:'Actual transcript and audio byte count only; human grade, mic and playback behavior not verified by this runner.'},null,2))
}
