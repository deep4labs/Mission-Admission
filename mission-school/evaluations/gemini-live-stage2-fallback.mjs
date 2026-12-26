// This is a local text-fallback evaluation, not a Gemini model or microphone
// test. Spoken-plan cases are evaluated as text equivalents, never as audio.
import {readFile, mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {build} from '../apps/api/server.mjs'
const cases=JSON.parse(await readFile(new URL('./gemini-live-stage2-cases.json',import.meta.url),'utf8'))
const dir=await mkdtemp(join(tmpdir(),'aarohi-live-fallback-'))
const server=build({APP_ENV:'staging',STAGING_DB:join(dir,'data.sqlite'),GEMINI_LIVE_ENABLED:'false'})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
try{
 const base='http://127.0.0.1:'+server.address().port
 const options=await fetch(base+'/api/options'),cookie=options.headers.get('set-cookie').split(';')[0]
 const results=[]
 for(const c of cases){
  const response=await fetch(base+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify({session_id:randomUUID(),language:c.language,history:[{role:'user',text:c.question}],allowAI:false,syntheticAdult:true})})
  const data=await response.json()
  results.push({...c,transport:'local text fallback (not provider/audio)',status:response.status,reply:data.reply||data.error,action:data.action??null,handoff:data.handoff??null,intent:data.intent??null,knowledge:data.knowledge??[]})
 }
 const report=await fetch(base+'/api/report',{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie},body:'{}'})
 const d=await report.json()
 console.log(JSON.stringify({results,reportStatus:report.status,counts:{leads:d.leads.length,events:d.events.length,escalations:d.escalations.length,crmRows:d.crmRows,visits:d.visits}},null,2))
}finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true})}
