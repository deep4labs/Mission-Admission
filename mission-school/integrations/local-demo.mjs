// Private single-operator QA. No shared deployment, .env, or real CRM.
import {createInterface} from 'node:readline/promises'
import {Writable} from 'node:stream'
import {mkdtemp,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {randomBytes} from 'node:crypto'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {build} from '../apps/api/server.mjs'
import {LIVE_MODEL} from '../apps/api/gemini-live.mjs'

export async function startLocal({mode='demo',confirmed=false,key='',liveFetch}={}){
 if(!['demo','smoke','mic'].includes(mode))throw Error('Unsupported mode')
 if(mode!=='demo'&&(!confirmed||typeof key!=='string'||!/^[\x21-\x7e]{16,512}$/.test(key)))throw Error('Private test confirmation required')
 const dir=await mkdtemp(join(tmpdir(),'aarohi-private-'))
 const env={APP_ENV:'staging',STAGING_DB:join(dir,'demo.sqlite')}
 let server
 async function close(){
  delete env.GEMINI_LIVE_API_KEY
  delete env.GEMINI_LIVE_OPERATOR_TOKEN
  if(server?.listening)await new Promise(resolve=>{server.close(resolve);server.closeAllConnections()})
  await rm(dir,{force:true,recursive:true,maxRetries:3})
 }
 try{
  if(mode!=='demo')Object.assign(env,{
   GEMINI_LIVE_ENABLED:'true',GEMINI_LIVE_FREE_TIER_VERIFIED:'true',GEMINI_LIVE_MODEL:LIVE_MODEL,
   GEMINI_LIVE_API_KEY:key,GEMINI_LIVE_OPERATOR_TOKEN:randomBytes(32).toString('hex'),
   GEMINI_LIVE_BROWSER_ENABLED:String(mode==='mic')
  })
  server=build(env,{liveFetch})
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
  const origin='http://127.0.0.1:'+server.address().port
  env.GEMINI_LIVE_ALLOWED_ORIGIN=origin
  // Only the temporary operator bearer is given to the loopback test agent.
  async function runAgent(pairCode){
   if(mode==='demo'||mode==='mic'&&!/^[A-F0-9]{16}$/.test(pairCode))throw Error('Invalid request')
   const smoke=mode==='smoke'
   const script=fileURLToPath(new URL(smoke?'verify-live-stage2.mjs':'approve-live-pair.mjs',import.meta.url))
   const childEnv={AAROHI_LIVE_TEST_ORIGIN:origin,AAROHI_LIVE_TEST_CONFIRMED_FREE_AND_FICTIONAL:'true',
    GEMINI_LIVE_OPERATOR_TOKEN:env.GEMINI_LIVE_OPERATOR_TOKEN,...(smoke?{}:{AAROHI_LIVE_PAIR_CODE:pairCode})}
   for(const k of ['SystemRoot','WINDIR','TEMP','TMP'])if(process.env[k])childEnv[k]=process.env[k]
   return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[script,...(smoke?['--run']:[])],{env:childEnv,stdio:['ignore','pipe','ignore'],timeout:155000})
    let output=''
    child.stdout.on('data',b=>{if(output.length<150000)output+=b})
    child.on('error',reject)
    child.on('close',exit=>{
     if(!smoke)return resolve({approved:exit===0})
     resolve(smokeSummary(output,exit))
    })
   })
  }
  return {origin,close,runAgent}
 }catch(e){await close();throw e}
}

export function smokeSummary(output,exit){
 let data
 try{data=JSON.parse(output)}catch{}
 const rows=Array.isArray(data?.results)?data.results.slice(0,5):[]
 const finished=rows.filter(r=>r?.completed===true)
 const audio=finished.filter(r=>Number.isSafeInteger(r.audioBytes)&&r.audioBytes>0)
 return {completed:finished.length,withAudio:audio.length,expected:5,
  result:exit===0&&data?.allCompleted===true&&audio.length===5?'AUDIO_RECEIVED':'INCOMPLETE',
  humanReviewRequired:true,physicalMicTested:false}
}

async function prompt(label,hidden=false){
 if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error('Private terminal required')
 const input=process.stdin,output=hidden?new Writable({write(_d,_e,cb){cb()}}):process.stdout
 const rl=createInterface({input,output,terminal:true,historySize:0})
 const abort=new AbortController()
 rl.once('SIGINT',()=>abort.abort())
 process.stdout.write(label)
 try{return (await rl.question('',{signal:abort.signal})).trim()}
 finally{rl.close();if(hidden)console.log()}
}
async function main(){
 if(Number(process.versions.node.split('.')[0])<24)throw Error('Use Node 24+')
 const mode=process.argv[2]||'demo'
 if(process.argv.length>3||!['demo','smoke','mic'].includes(mode))throw Error('Invalid mode')
 console.log('Aarohi | Local synthetic test only. Never use real family details.')
 if(mode!=='demo'){
  console.log('Only use the dedicated Aarohi Live Free Sandbox (gen-lang-client-0988286151).')
  console.log('Check free quota and billing OFF first. Stop if unsure. No automatic retry.')
  console.log(mode==='mic'?'With your consent, live microphone audio goes to Google.':'Five fictional Hindi text prompts go to Google for audio responses.')
  if(await prompt('Adult operator, fictional data, verified free project and consent? Type FREE to continue: ')!=='FREE'){
   console.log('Cancelled. No provider request.');return
  }
 }
 const app=await startLocal({mode,confirmed:mode!=='demo',key:mode==='demo'?'':await prompt('Dedicated sandbox key (hidden, never send in chat): ',true)})
 try{
  if(mode==='smoke'){
   console.log('Checking five prompts. Wait up to 155 seconds.')
   const summary=await app.runAgent()
   console.log('AAROHI_SMOKE_SUMMARY',JSON.stringify(summary))
   if(summary.result!=='AUDIO_RECEIVED')process.exitCode=1
   return
  }
  console.log('Open this address on the same computer:',app.origin)
  if(process.platform==='win32')spawn('rundll32.exe',['url.dll,FileProtocolHandler',app.origin],{stdio:'ignore',windowsHide:true}).on('error',()=>{}).unref()
  if(mode==='mic'){
   const code=await prompt('Enter ONLY the 16-character pairing code from your own browser: ',true)
   if(!(await app.runAgent(code.toUpperCase())).approved)throw Error('Approval unavailable')
   console.log('Approved once. Check approval in the browser, then click the mic. Stop in the browser before exiting.')
  }
  await prompt('Press Enter here to close the local server and remove temporary demo data. ')
 }finally{await app.close()}
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(()=>{
 console.error('Local test stopped. Check Node 24+, the private terminal and selected mode. Do not send credentials.');process.exitCode=1
})
