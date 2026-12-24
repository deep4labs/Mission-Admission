import {postgresStore} from '../../integrations/supabase-crm.mjs'
import {staging} from '../../packages/crm-adapter/staging.mjs'
import http from 'node:http'
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs'
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {initial,slots,report,ensure,stages,families} from './flow.mjs'
import {grades,sessions,languages,counsel} from '../../packages/school-knowledge/demo.mjs'
import {deriveConversationState} from '../../packages/school-knowledge/conversation-state.mjs'
import {generate} from '../../packages/ai-counsellor/gemini.mjs'
import {google} from '../../integrations/google.mjs'
import {verifySyntheticLead} from '../../integrations/verify-render-google.mjs'
import {mirrors,worker,mutate,pending} from './outbox.mjs'
import {hasN8nImport, importStagingWorkflows} from '../../integrations/n8n-import.mjs'
import {verifyHindiGemini} from '../../integrations/verify-gemini.mjs'
const hash=x=>createHash('sha256').update(x).digest()
const staff=['report','assign','advance','retry','reconcile','due','retention','simulate']
const jobs=['','intake','chat','due','handoff','book','call','retry','report','optout','reconcile']
export function build(env=process.env,dependencies={}){
 if(env.APP_ENV==='production')throw Error('Production HTTP disabled until staff authentication is approved')
 if(env.MISSION_STORAGE&&env.MISSION_STORAGE!=='postgres')throw Error('Unsupported storage mode')
 const pg=dependencies.database||(env.MISSION_DATABASE_URL?postgresStore(env):null)
 if(env.MISSION_STORAGE==='postgres'&&!pg)throw Error('Missing dedicated database')
 const store=pg||(env.STAGING_DB?staging(env.STAGING_DB):null)
 const file=store?null:env.STATE_FILE
 let db=file&&existsSync(file)?JSON.parse(readFileSync(file)):initial()
 function commit(next){
 if(file){writeFileSync(file+'.tmp',JSON.stringify(next),{mode:0o600});renameSync(file+'.tmp',file)}
 db=next
 }
 const clients=mirrors(env),providers=Object.keys(clients)
 const read=scope=>store?store.read(scope):db
 const save=(scope,next)=>store?store.save(scope,next):commit(next)
 const queue=worker(clients,read,save,pg)
 // SQLite and file updates remain synchronous. PostgreSQL serializes the
 // read/modify/write cycle on a transaction-scoped school + workspace lock.
 function change(scope,kind,edit){
  if(pg)return pg.transaction(scope,async io=>{
   const state=await io.read()
   const outcome=edit(state)
   if(outcome.write)await io.save(state,kind)
   return outcome
  })
  const state=structuredClone(read(scope))
  const outcome=edit(state)
  if(outcome.write)save(scope,state)
  return outcome
 }
 let closing=false
 async function sweep(retention){
  for(const scope of store?await store.scopes():[null]){
   if(closing)return
   if(retention)await change(scope,'retention',record=>{
    const legacy=record.errors.length
    const result=mutate(record,'retention',{},providers)
    return {write:result.removed||legacy!==record.errors.length}
   })
   if((await read(scope)).outbox?.some(j=>j.after<=Date.now()))void queue.drain(scope)
  }
 }
 const schedule=retention=>sweep(retention).catch(()=>console.error('School maintenance failed'))
 const startup=schedule(true)
 const timer=setInterval(()=>schedule(true),3600000);timer.unref()
 const retryTimer=setInterval(()=>schedule(false),30000);retryTimer.unref()
 const rates=new Map()
 const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
 function out(data,code=200){res.writeHead(code,{'content-type':'application/json'});res.end(JSON.stringify(data))}
 try{
 await startup
 const url=req.url, now=Date.now()
 if(url==='/healthz'&&pg)await pg.transaction(null,()=>true)
 if(url==='/healthz')return out({ok:true,mode:'synthetic',storage:pg?'postgres':store?'sqlite':'local',revision:env.RENDER_GIT_COMMIT?.slice(0,12)})
 if(req.method==='GET'&&url==='/aarohi.png'){
  res.setHeader('Content-Type','image/png')
  return res.end(readFileSync(new URL('../web/aarohi.png',import.meta.url)))
 }
 if(req.method==='GET'&&['/','/app.js','/style.css'].includes(url)){
 res.setHeader('Content-Type',({'/':'text/html','/app.js':'text/javascript','/style.css':'text/css'})[url]+'; charset=utf-8')
 return res.end(readFileSync(new URL('../web'+(url==='/'?'/index.html':url),import.meta.url)))
 }
 const ip=req.socket.remoteAddress
 if(rates.size>500)for(const [key,value] of rates)if(value.until<=now)rates.delete(key)
 const rate=rates.get(ip)
 if(!rate||rate.until<=now)rates.set(ip,{until:now+60000,n:1})
 else ensure(++rate.n<=120,'Wait a minute',429)
 const cookieName=env.RENDER?'__Host-agyan':'agyan'
 const cookie=req.headers.cookie?.split(/; */).find(c=>c.startsWith(cookieName+'='))?.split('=')[1]
 const workspace=/^[a-f0-9]{64}$/.test(cookie||'')?cookie:null
 const scope=workspace?hash(workspace).toString('hex'):null
 if(url==='/api/options'){
 if(store&&!scope)res.setHeader('Set-Cookie',cookieName+'='+randomBytes(32).toString('hex')+'; Path=/; HttpOnly; SameSite=Strict'+(env.RENDER?'; Secure':''))
 const occupied=new Set(pg?await pg.occupied():[])
 const available=slots(store?await store.read(scope||'empty'):db,now).filter(slot=>!occupied.has(Date.parse(slot)))
 return out({families,grades,stages,sessions,slots:available,sandbox:!!store,aiReady:!!(env.GEMINI_API_KEY&&env.GEMINI_MODEL)})
 }
 ensure(req.method==='POST'&&url.startsWith('/api/'),'Missing route',404)
 ensure(req.headers['content-type']?.split(';')[0]==='application/json','JSON required',415)
 const job=/^\/api\/wf\/(0[1-9]|10)$/.exec(url)
 const op=job?jobs[Number(job[1])]:url.slice(5)
 ensure(job||['chat','intake','optout','erase','handoff','book',...staff].includes(op),'Unknown route',404)
 const privileged=!!job||staff.includes(op)
 if(store&&!job)ensure(scope,'Refresh to initialise your demo',401)
 if(privileged&&(!store||job)){
 const secret=job?env.AUTOMATION_TOKEN:env.ADMIN_TOKEN
 ensure(secret?.length>=24&&timingSafeEqual(hash(req.headers.authorization||''),hash('Bearer '+secret)),'Access denied',401)
 }
 let size=0;const chunks=[]
 for await(const chunk of req){size+=chunk.length;ensure(size<=40000,'Request too large',413);chunks.push(chunk)}
 const b=JSON.parse(Buffer.concat(chunks).toString())
 ensure(b&&typeof b==='object'&&!Array.isArray(b))
 const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x)
 if(!privileged||['intake','call','optout','book','handoff'].includes(op))ensure(uuid(b.session_id),'Session required')
 else delete b.session_id
 const partition=job?'automation':scope
 if(op==='report'){
 const current=await read(partition)
 const view=report(current)
 view.errors=[...view.errors,...pending(current)]
 return out({...view,crmRows:Object.keys(current.mirror).length,storage:pg?'PostgreSQL':store?'SQLite':'simulation'})
 }
 if(op==='chat'){
 ensure(languages.includes(b.language)&&Array.isArray(b.history)&&b.history.length<=20&&b.history.at(-1)?.role==='user')
 ensure(b.history.every(t=>['user','model'].includes(t?.role)&&typeof t.text==='string'&&t.text.trim()&&t.text.length<=800&&!/@|(?:\d[ .-]*){7}/.test(t.text)),'Use demo questions only')
 const derived=deriveConversationState(b.history,b.language,b.state||{})
 const answer=counsel(b.history,b.language)
 const context={...answer,...derived,grade:derived.state.grade||answer.grade,session:derived.sessionValid?derived.state.academicYear:undefined,handoff:derived.action==='visit'||derived.state.intent==='counsellor'}
 if(derived.clarification==='past-session'||derived.clarification==='unavailable-session'){
  const reply=b.language==='en'?(derived.sessionPast?'2025–26 is a past admission session. Did you mean 2027–28 or 2028–29?':'That admission session is not available in this demo. Would you like 2027–28 or 2028–29?'):b.language==='hinglish'?(derived.sessionPast?'2025–26 past session hai. Aap 2027–28 ya 2028–29 ke liye pooch rahe hain?':'Ye session demo mein available nahi hai. 2027–28 ya 2028–29?'):(derived.sessionPast?'2025–26 बीता हुआ सत्र है। क्या आप 2027–28 या 2028–29 के लिए पूछ रहे हैं?':'यह सत्र डेमो में उपलब्ध नहीं है। क्या आप 2027–28 या 2028–29 के लिए पूछ रहे हैं?')
  return out({...context,reply,engine:'Aarohi',clarification:derived.clarification})
 }
 if(derived.clarification==='grade'){
  const reply=b.language==='en'?'Of course. Which class is the admission for?':b.language==='hinglish'?'Bilkul. Admission kis class ke liye chahiye?':'बिल्कुल। किस कक्षा में दाखिले के लिए जानकारी चाहिए?'
  return out({...context,reply,engine:'Aarohi'})
 }
 if(env.GEMINI_API_KEY&&env.GEMINI_MODEL&&b.allowAI===true){
 try{
 const reply=await generate({...b,state:derived.state,topic:derived.state.topic,sessionPast:derived.sessionPast,sessionUnavailable:derived.sessionUnavailable},b.history.map(({role,text})=>({role,parts:[{text}]})))
 if(reply)return out({...context,reply:reply.replace(/\[(?:Latest confirmed class|Admission intent):[^\]]*\]\s*/gi,'').trim(),engine:'Gemini'})
 }catch{}
 }
 const fallback=derived.state.topic==='fees'?(b.language==='en'?'For '+(derived.state.grade||'this class')+', schools commonly have separate heads such as registration/admission, tuition, annual or activity charges, books, uniform and optional transport. These are general examples only; this demo has no approved fee amounts or official schedule. Would you like a checklist of questions to ask about the fee breakdown?':b.language==='hinglish'?' '+(derived.state.grade||'Is class')+' ke liye aam taur par registration/admission, tuition, annual/activity charges, books, uniform aur optional transport jaise fee heads ho sakte hain. Ye sirf general examples hain; demo school ka approved fee schedule ya amount available nahi hai. Kya aap fee breakdown poochne ke liye questions chahenge?':' '+(derived.state.grade||'इस कक्षा')+' के लिए आम तौर पर registration/admission, tuition, annual/activity charges, books, uniform और optional transport जैसे शुल्क मद हो सकते हैं। ये केवल सामान्य उदाहरण हैं; इस डेमो स्कूल की स्वीकृत फीस या कोई राशि उपलब्ध नहीं है। क्या फीस का विवरण पूछने के लिए सवालों की सूची चाहिए?'):derived.action==='visit'?(b.language==='en'?'For '+(derived.state.grade||'the requested class')+', sample visit slots are shown in the form. Choose a time and give the required consent to save a demo booking; this is not a real campus appointment.':b.language==='hinglish'?' '+(derived.state.grade||'Is class')+' ke liye sample visit slots form mein hain. Time select karke consent dein; tab demo booking save hogi. Ye real campus appointment nahi hai.':' '+(derived.state.grade||'इस कक्षा')+' के लिए नमूना विज़िट समय फॉर्म में उपलब्ध हैं। समय चुनें और आवश्यक सहमति दें; तभी डेमो बुकिंग सेव होगी। यह वास्तविक कैंपस अपॉइंटमेंट नहीं है.'):answer.reply; return out({...context,...answer,reply:fallback,grade:derived.state.grade||answer.grade,session:derived.sessionValid?derived.state.academicYear:undefined,handoff:context.handoff,action:derived.action,state:derived.state})
 }
 ensure(uuid(b.request_id),'Request ID required')
 const owner=b.session_id||'staff',digest=hash(JSON.stringify([op,b])).toString('hex')
 const outcome=await change(partition,op,next=>{
  const old=next.requests.find(x=>x.owner===owner&&x.key===b.request_id)
  if(old){ensure(old.digest===digest,'Request ID reused',409);return {result:old.result}}
  const result=mutate(next,op==='assign'?'handoff':op==='simulate'?'due':op,b,providers,op==='simulate'?now+25*3600000:now)
  if(op!=='erase')next.requests=[...next.requests.slice(-999),{key:b.request_id,digest,owner,result,id:result.id}]
  return {write:true,result,drain:next.outbox.length>0}
 })
 const result=structuredClone(outcome.result)
 if(outcome.drain){
  const synced=await queue.drain(partition,op==='retry')
  if(op==='retry'){
   result.count+=synced
   await change(partition,null,latest=>{
    const saved=latest.requests.find(r=>r.key===b.request_id&&r.owner===owner)
    if(saved)saved.result=result
    return {write:!!saved}
   })
  }
  if(op==='erase'||op==='retention')result.pendingDeletes=(await read(partition)).outbox?.filter(j=>j.remove).length||0
 }
 out(result)
 }catch(e){if(e.code==='23505')return out({error:'Duplicate or unavailable slot'},409);out({error:Number.isInteger(e.code)&&e.code>=400&&e.code<=599?e.message:'Unable to process request'},Number.isInteger(e.code)&&e.code>=400&&e.code<=599?e.code:e instanceof SyntaxError?400:500)}
 })
 server.on('close',()=>{closing=true;clearInterval(timer);clearInterval(retryTimer);queue.close();store?.close()})
 return server
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 if(process.env.APP_ENV==='production')throw Error('Demo only')
 const env={STATE_FILE:'.demo.json',...process.env}
 if(!env.ADMIN_TOKEN&&!env.RENDER){env.ADMIN_TOKEN=randomBytes(24).toString('hex');console.log('Local staff login for this run',env.ADMIN_TOKEN)}
 if(env.APP_ENV==='staging'&&env.GEMINI_VERIFY_ON_STARTUP==='true'){
  void verifyHindiGemini(generate,env).then(result=>{
   if(result.ok)console.log('PASS: staging Gemini Hindi counselling smoke test')
   else console.log('SKIP: staging Gemini key/model not configured')
  }).catch(()=>{
   console.error('FAIL: staging Gemini Hindi counselling smoke test; response and credentials were not logged')
  })
 }
 if(hasN8nImport(env)){
  void importStagingWorkflows(env).then(result=>{
   console.log('Staging n8n import:',result.created,'created,',result.alreadyPresent,'already present; all remain inactive pending credential setup')
  }).catch(()=>{
   console.error('Staging n8n import failed; workflow details and API credentials were not logged')
  })
 }
 if(env.APP_ENV==='staging'&&env.STAGING_GOOGLE_VERIFY_ON_STARTUP==='true'){
  try{
   await verifySyntheticLead(google(env))
   console.log('PASS: staging Sheets identity, synthetic lead readback, duplicate prevention and cleanup verified')
  }catch{
   console.error('FAIL: staging Sheets verification could not be confirmed; no credentials or record details logged')
  }
 }
 build(env).listen(Number(env.PORT||3000),env.RENDER?'0.0.0.0':'127.0.0.1')
}
