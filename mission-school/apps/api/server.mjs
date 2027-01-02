import {postgresStore} from '../../integrations/supabase-crm.mjs'
import {staging} from '../../packages/crm-adapter/staging.mjs'
import http from 'node:http'
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs'
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {initial,slots,report,ensure,stages,families} from './flow.mjs'
import {grades,sessions,languages} from '../../packages/school-knowledge/demo.mjs'
import {receptionTurn} from '../../packages/school-knowledge/reception.mjs'
import {selectSyntheticTone} from '../../packages/ai-counsellor/synthetic-preview.mjs'
import {generate} from '../../packages/ai-counsellor/gemini.mjs'
import {google,sheetRow} from '../../integrations/google.mjs'
import {verifySyntheticLead} from '../../integrations/verify-render-google.mjs'
import {mirrors,worker,mutate,pending} from './outbox.mjs'
import {hasN8nImport, importStagingWorkflows} from '../../integrations/n8n-import.mjs'
import {performanceCounters} from './performance.mjs'
import {knowledgeAdmin} from './knowledge-admin.mjs'
import {createLiveGateway} from './live.mjs'
import {verifyHindiGemini} from '../../integrations/verify-gemini.mjs'
const hash=x=>createHash('sha256').update(x).digest()
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x)
const staff=['report','assign','advance','retry','reconcile','due','retention','simulate','schedule-followup','resolve-complaint','escalations-assign','escalations-accept','escalations-resolve','escalations-note','escalations-priority','counsellor-availability']
const jobs=['','intake','chat','due','handoff','book','call','retry','report','optout','reconcile']
export function build(env=process.env,dependencies={}){
 if(env.APP_ENV==='production')throw Error('Production HTTP disabled until staff authentication is approved')
 if(env.MISSION_STORAGE&&env.MISSION_STORAGE!=='postgres')throw Error('Unsupported storage mode')
 const pg=dependencies.database||(env.MISSION_DATABASE_URL?postgresStore(env):null)
 if(env.MISSION_STORAGE==='postgres'&&!pg)throw Error('Missing dedicated database')
 const knowledge=knowledgeAdmin(pg),metrics=performanceCounters(),live=createLiveGateway(env,dependencies.liveFetch||fetch)
 const store=pg||(env.STAGING_DB?staging(env.STAGING_DB):null)
 const file=store?null:env.STATE_FILE
 let db=file&&existsSync(file)?JSON.parse(readFileSync(file)):initial()
 function commit(next){
 if(file){writeFileSync(file+'.tmp',JSON.stringify(next),{mode:0o600});renameSync(file+'.tmp',file)}
 db=next
 }
 const clients=dependencies.crmClients||mirrors(env),providers=Object.keys(clients)
 // One explicitly configured, disposable run; normal automation must not
 // accidentally receive test requests while this isolation gate is enabled.
 // Explicit staging-only off switch for hosts without a delete-variable API.
 // Any other non-UUID value still fails closed; no test endpoints become available.
 const configuredRun=env.STAGING_AUTOMATION_TEST_RUN
 const run=env.APP_ENV==='staging'&&configuredRun==='disabled'?undefined:configuredRun
 if(run!==undefined&&!(env.APP_ENV==='staging'&&pg&&uuid(run)&&providers.includes('sheets')))
  throw Error('Isolated automation tests require staging PostgreSQL, Sheets and a run UUID')
 const testPartition=run===undefined?null:'automation-test:'+run
 // Opt-in one exact legacy pair only; never accepts an arbitrary scope or ID.
 const legacyId=env.STAGING_LEGACY_CLEANUP_ID,legacySession=env.STAGING_LEGACY_CLEANUP_SESSION
 if((legacyId!==undefined||legacySession!==undefined)&&!(testPartition&&uuid(legacyId)&&uuid(legacySession)))
  throw Error('Legacy cleanup requires isolated staging and exact lead/session UUIDs')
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
   const current=await read(scope)
   if(current.leads.some(l=>l.consent_flag&&l.preferred_contact_channel!=='none'&&l.next_followup_at&&Date.parse(l.next_followup_at)<=Date.now()))
    await change(scope,'due',record=>({write:mutate(record,'due',{},providers).count>0}))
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
 // Landing on staging should not have to wait for database initialization.
 const path=(req.url||'').split('?',1)[0]
 const url=path==='/index.html'?'/':path, now=Date.now()
 if(url==='/' && (req.method==='GET'||req.method==='HEAD') &&
    env.APP_ENV==='staging' && env.RENDER_SERVICE_ID==='srv-dcmb5se1egvs73dsk5l0'){
  // The Pages site's "Open live demo" link must still reach the full app.
  const source=new URLSearchParams(req.url.slice(path.length)).get('source')
  if(source!=='github'){
   // Never forward the incoming query, referrer or fragment to another origin.
   res.writeHead(302,{'Location':'https://deep4labs.github.io/Mission-Admission/#','Referrer-Policy':'no-referrer'})
   return res.end()
  }
 }
 await startup
 if(url==='/healthz'&&pg)await pg.transaction(null,()=>true)
 if(url==='/healthz')return out({ok:true,mode:'synthetic',storage:pg?'postgres':store?'sqlite':'local',revision:env.RENDER_GIT_COMMIT?.slice(0,12)})
 if(req.method==='GET'&&['/stitch-campus.jpg','/stitch-portrait.jpg'].includes(url)){
  res.setHeader('Content-Type','image/jpeg')
  return res.end(readFileSync(new URL('../web'+url,import.meta.url)))
 }
 if(req.method==='GET'&&url==='/aarohi.png'){
  res.setHeader('Content-Type','image/png')
  return res.end(readFileSync(new URL('../web/aarohi.png',import.meta.url)))
 }
 if(['GET','HEAD'].includes(req.method)&&['/','/staff','/locale.js','/app.js','/style.css','/roi.js','/performance.js','/analytics-core.mjs','/live.js','/visit-dialogue.js'].includes(url)){
 res.setHeader('Content-Type',({'/':'text/html','/staff':'text/html','/locale.js':'text/javascript','/app.js':'text/javascript','/roi.js':'text/javascript','/performance.js':'text/javascript','/analytics-core.mjs':'text/javascript','/live.js':'text/javascript','/visit-dialogue.js':'text/javascript','/style.css':'text/css'})[url]+'; charset=utf-8')
 if(req.method==='HEAD')return res.end()
 if(url==='/'||url==='/staff'){
  const template=readFileSync(new URL('../web/index.html',import.meta.url),'utf8')
  if(url==='/staff')return res.end(template.replace('<body>','<body data-view="staff">'))
  // Keep management panels out of parent HTML. API authorization remains independent.
  const parent=template.replace(/<!-- staff-only -->[\s\S]*?<!-- \/staff-only -->/g,'')
  ensure(!parent.includes('staff-only -->'),'Invalid page template',500)
  return res.end(parent)
 }
 return res.end(readFileSync(new URL('../web'+url,import.meta.url)))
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
 if(url==='/api/live/status'&&req.method==='GET')return out({ready:live.ready(),model:'gemini-live-1'})
 if(url==='/api/options'){
 if(store&&!scope)res.setHeader('Set-Cookie',cookieName+'='+randomBytes(32).toString('hex')+'; Path=/; HttpOnly; SameSite=Strict'+(env.RENDER?'; Secure':''))
 const occupied=new Set(pg?await pg.occupied():[])
 const available=slots(store?await store.read(scope||'empty'):db,now).filter(slot=>!occupied.has(Date.parse(slot)))
 return out({families,grades,stages,sessions,slots:available,sandbox:!!store,aiReady:!!(env.GEMINI_API_KEY&&env.GEMINI_MODEL)})
 }
 ensure(req.method==='POST'&&url.startsWith('/api/'),'Missing route',404)
 ensure(req.headers['content-type']?.split(';')[0]==='application/json','JSON required',415)
 const job=/^\/api\/wf\/(0[1-9]|10)$/.exec(url)
 const legacyAction=url==='/api/staging/legacy/erase'?'erase':url==='/api/staging/legacy/readback'?'readback':null
 const testAction=legacyAction||(url==='/api/staging/automation/erase'?'erase':url==='/api/staging/automation/readback'?'readback':null)
 const automation=!!job||!!testAction
 let op=job?jobs[Number(job[1])]:url.slice(5)
 ensure(automation||op.startsWith('knowledge/')||['live/start','chat','visit-status','visit-confirm','intake','update','optout','erase','handoff','book','request-escalation','telemetry',...staff].includes(op),'Unknown route',404)
 const knowledgeOp=!job&&['knowledge/list','knowledge/history','knowledge/edit','knowledge/approve','knowledge/disable'].includes(op)
 const privileged=automation||staff.includes(op)||knowledgeOp
 if(store&&!automation)ensure(scope,'Refresh to initialise your demo',401)
 // A browser workspace cookie isolates records; it is not a staff credential.
 if(privileged){
 const secret=automation?env.AUTOMATION_TOKEN:knowledgeOp?(env.KNOWLEDGE_ADMIN_TOKEN||env.ADMIN_TOKEN):env.ADMIN_TOKEN
 ensure(secret?.length>=24&&timingSafeEqual(hash(req.headers.authorization||''),hash('Bearer '+secret)),'Access denied',401)
 }
 let size=0;const chunks=[]
 for await(const chunk of req){size+=chunk.length;ensure(size<=40000,'Request too large',413);chunks.push(chunk)}
 const b=JSON.parse(Buffer.concat(chunks).toString())
 ensure(b&&typeof b==='object'&&!Array.isArray(b))
 if(automation){
  if(testPartition)ensure(b.test_run_id===run,'Exact isolated test run required',403)
  else ensure(!testAction&&!Object.hasOwn(b,'test_run_id')&&!Object.hasOwn(b,'test_drop_response'),'Isolated automation tests disabled',403)
 }else ensure(!Object.hasOwn(b,'test_run_id')&&!Object.hasOwn(b,'test_drop_response'),'Test input not allowed',403)
 const isolated=automation&&!!testPartition
 if(Object.hasOwn(b,'qa_visit_action')){
  ensure(isolated&&job?.[1]==='05'&&['book','reschedule','cancel'].includes(b.qa_visit_action),'QA visit lifecycle disabled',403)
  op='qa-visit'
 }
 if(isolated){
  ensure(b.allowAI!==true,'External AI disabled for isolated tests',403)
  if(Object.hasOwn(b,'test_drop_response'))ensure(job&&op==='intake'&&b.test_drop_response===true,'Invalid test fault',400)
 }
 if(testAction){
  // Explicit exact ID and matching session only. This is NOT a general
  // administrative delete endpoint, and has no browser/normal automation path.
  ensure(uuid(b.id)&&uuid(b.session_id),'Exact lead and session required')
  const fields=testAction==='erase'?['test_run_id','id','session_id','confirm']:['test_run_id','id','session_id']
  ensure(Object.keys(b).length===fields.length&&fields.every(k=>Object.hasOwn(b,k)),'Unexpected test fields')
  if(legacyAction)ensure(legacyId&&legacySession&&b.id===legacyId&&b.session_id===legacySession,'Legacy test lead unavailable',404)
  const targetPartition=legacyAction?'automation':testPartition
  if(testAction==='readback'){
   // Separate read transaction, direct SQL rather than the workflow result
   // or state mirror. Return only scoped counts, never payload/credentials.
   const counts=await pg.transaction(targetPartition,async({tx})=>{
    const [row]=await tx`select count(*)::int as records,
      count(*) filter(where session_id=${b.session_id}::uuid)::int as matching_session
      from mission.enquiries where school=${env.SUPABASE_SCHOOL_ID} and scope=${targetPartition} and id=${b.id}::uuid`
    ensure(row.records===row.matching_session,'Test lead unavailable',404)
    const [jobs]=await tx`select count(*)::int as retry_jobs from mission.retry_jobs
      where school=${env.SUPABASE_SCHOOL_ID} and scope=${targetPartition} and lead=${b.id}::uuid`
    return {records:row.records,retryJobs:jobs.retry_jobs}
   })
   return out(counts)
  }
  ensure(b.confirm==='erase-synthetic-test-lead','Explicit exact erasure confirmation required',403)
  const outcome=await change(targetPartition,'erase',next=>{
   const lead=next.leads.find(l=>l.id===b.id&&l.session_id===b.session_id)
   ensure(lead&&next.leads.filter(l=>l.session_id===b.session_id).length===1,'Test lead unavailable',404)
   // Same pinned synthetic validation as the Sheets upsert.
   sheetRow(lead)
   const unrelated=state=>JSON.stringify({leads:state.leads.filter(l=>l.id!==b.id),outbox:(state.outbox||[]).filter(j=>j.id!==b.id),requests:(state.requests||[]).filter(r=>r.id!==b.id&&r.owner!==b.session_id)})
   const before=legacyAction?unrelated(next):null
   const result=mutate(next,'erase',{session_id:b.session_id},providers)
   ensure(result.removed===1,'Exact erasure required',409)
   if(legacyAction)ensure(unrelated(next)===before,'Unrelated records would change',409)
   return {write:true,result}
  })
  await queue.drain(targetPartition,false,b.id)
  const pendingDeletes=((await read(targetPartition)).outbox||[]).filter(j=>j.id===b.id&&j.remove).length
  return out({...outcome.result,pendingDeletes},pendingDeletes?202:200)
 }
 if(!privileged||['intake','call','optout','book','qa-visit','handoff','request-escalation','telemetry'].includes(op))ensure(uuid(b.session_id),'Session required')
 else delete b.session_id
 if(op==='live/start')return out(await live.start(b,scope))
 const partition=job?(testPartition||'automation'):scope
 if(op==='visit-status'){
  const current=await read(partition),lead=current.leads.find(l=>l.session_id===b.session_id)
  return out({booking:lead?{id:lead.id,slot:lead.slot||null,parent:lead.parent_name,grade:lead.grade_interest,session:lead.academic_session,pendingSync:(current.outbox||[]).some(j=>j.id===lead.id)}:null})
 }
 if(op==='visit-confirm'){
  ensure(b.consent===true,'Explicit fictional storage consent is required',403)
  ensure(families.includes(b.parent)&&grades.includes(b.grade)&&sessions.includes(b.session)&&languages.includes(b.language)&&typeof b.slot==='string'&&b.slot.length<=40,'Choose a sample family, class, academic session and available date/time')
  ensure(Object.keys(b).every(k=>['session_id','request_id','consent','parent','grade','session','language','slot'].includes(k)),'Unexpected booking data')
 }
 if(op==='telemetry'){
  ensure(['voice_recognition_failure','guardian_marked_misunderstood','human_escalation_request'].includes(b.signal),'Unknown analytics signal',400)
  metrics.recordSignal(scope,hash(b.session_id).toString('hex'),b.signal)
  return out({recorded:true})
 }
 if(knowledgeOp){
  if(op==='knowledge/list')return out({entries:await knowledge.list(),mode:'synthetic',durable:!!pg})
  if(op==='knowledge/history')return out({history:await knowledge.history(b.id)})
  return out({entry:await knowledge.change(op.split('/')[1],b)})
 }
 ensure(!op.startsWith('knowledge/'),'Unknown route',404)
 if(op==='report'){
 const current=await read(partition)
 const view=report(current)
 view.errors=[...view.errors,...pending(current)]
 return out({...view,performance:metrics.view(partition,current),crmRows:Object.keys(current.mirror).length,storage:pg?'PostgreSQL':store?'SQLite':'simulation'})
 }
 if(op==='chat'){
 ensure(languages.includes(b.language)&&Array.isArray(b.history)&&b.history.length<=20&&b.history.at(-1)?.role==='user')
 ensure(b.history.every(t=>['user','model'].includes(t?.role)&&typeof t.text==='string'&&t.text.trim()&&t.text.length<=800&&!/@|(?:\d[ .-]*){7}/.test(t.text)),'Use demo questions only')
 const turn=await knowledge.resolve(receptionTurn(b.history,b.language,b.state||{}),b.history,b.language)
 // Consent is independent of intake/storage consent. Only the fixed adult demo
 // FAQ question can be sent externally, and only with two explicit booleans.
 turn.state.consent.externalAI=b.allowAI===true&&b.syntheticAdult===true
 const model=turn.adminKnowledge?null:await selectSyntheticTone(env,b,turn,dependencies.aiFetch||fetch)
 if(!job&&scope&&uuid(b.session_id)){metrics.record(scope,hash(b.session_id).toString('hex'),turn,b.history,Date.now()-now);if(turn.action==='counsellor')metrics.recordSignal(scope,hash(b.session_id).toString('hex'),'human_escalation_request')}
 return out({state:turn.state,grade:turn.state.grade||'',session:turn.sessionValid?turn.state.academicYear:undefined,action:turn.action||null,handoff:!!turn.action,
  reply:model?.reply||turn.reply,engine:model?.engine||'Aarohi',intent:turn.kind,knowledge:turn.knowledge})
 }
 ensure(uuid(b.request_id),'Request ID required')
 const owner=b.session_id||'staff',digest=hash(JSON.stringify([op,b])).toString('hex')
 const outcome=await change(partition,['qa-visit','visit-confirm'].includes(op)?'book':['schedule-followup','resolve-complaint'].includes(op)?'update':op,next=>{
  const old=next.requests.find(x=>x.owner===owner&&x.key===b.request_id)
  if(old){
   ensure(old.digest===digest,'Request ID reused',409)
   if(op==='qa-visit'){
    const current=next.leads.find(l=>l.id===b.id&&l.session_id===b.session_id)?.qa_visit
    ensure(current&&current.generation===old.result.qaVisit?.generation&&current.revision===old.result.qaVisit?.revision,'QA visit changed',409)
   }
   return {result:old.result}
  }
  let result
  if(op==='visit-confirm'){
   const existing=next.leads.find(l=>l.session_id===b.session_id)
   if(existing){
    ensure(existing.slot,'Existing enquiry; use its form or start a new fictional family.',409)
    return {result:{id:existing.id,slot:existing.slot,existing:true,parent:existing.parent_name,grade:existing.grade_interest,session:existing.academic_session}}
   }
   // Both existing authoritative operations execute under one DB transaction.
   // If the requested slot conflicts (including database uniqueness), neither
   // the enquiry nor the booking commits, and the mirror outbox never runs.
   const saved=mutate(next,'intake',{session_id:b.session_id,request_id:b.request_id,consent:true,parent:b.parent,grade:b.grade,session:b.session,language:b.language,intent:'visit',channel:'none',student:false},providers,now)
   const booked=mutate(next,'book',{session_id:b.session_id,request_id:b.request_id,id:saved.id,slot:b.slot},providers,now)
   result={id:saved.id,slot:booked.slot,existing:booked.existing===true,parent:b.parent,grade:b.grade,session:b.session}
  }else result=mutate(next,op==='assign'?'handoff':op==='simulate'?'due':op,b,providers,op==='simulate'?now+25*3600000:now)
  if(op!=='erase')next.requests=[...next.requests.slice(-999),{key:b.request_id,digest,owner,result,id:result.id}]
  return {write:true,result,drain:next.outbox.length>0}
 })
 const result=structuredClone(outcome.result)
 if(op==='erase'&&scope)metrics.erase(scope,hash(b.session_id).toString('hex'))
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
 if(op==='visit-confirm'){
  const current=await read(partition)
  result.pendingSync=(current.outbox||[]).some(j=>j.id===result.id)
 }
 // Controlled ambiguous transport outcome: the isolated WF01 write and
 // delivery have committed, but the first response is deliberately lost.
 // A same-request-ID retry returns the saved result, without another write.
 if(isolated&&op==='intake'&&b.test_drop_response===true&&outcome.write&&result.duplicate===false){
  req.socket.destroy()
  return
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
   console.log('Staging n8n import:',result.created,'created,',result.alreadyPresent,'already present; no existing workflow modified or activated')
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

