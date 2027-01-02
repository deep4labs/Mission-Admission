// Runs only against a disposable local cluster created by this test.
// Never read a service URL or a pre-existing Postgres database.
import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {randomUUID,randomInt} from 'node:crypto'
import postgres from 'postgres'
import {schoolStore} from '../integrations/supabase-crm.mjs'
import {mutate,worker} from '../apps/api/outbox.mjs'
import {build} from '../apps/api/server.mjs'
import {readAutomationLead} from '../integrations/verify-wf01-readback.mjs'

const path=mkdtempSync(join(tmpdir(),'mission-pg-')),port=randomInt(40000,59000)
const connection=user=>postgres({host:'127.0.0.1',port,user,max:user==='postgres'?1:4,database:'postgres',connect_timeout:3})
const schoolA=randomUUID(),schoolB=randomUUID(),person=randomUUID()
let root,a,b,A,B,started=false
before(async()=>{
 execFileSync('initdb',['-D',path,'-U','postgres','--auth=trust','--locale=C','-E','UTF8'])
 execFileSync('pg_ctl',['-D',path,'-l',join(path,'log'),'-o',"-k '' -h 127.0.0.1 -p "+port,'-w','start'])
 started=true
 root=connection('postgres')
 await root.unsafe(`
  create role anon; create role authenticated; create role service_role;
  create schema auth; create table auth.users(id uuid primary key);
  grant usage on schema auth to authenticated;
  create function auth.uid() returns uuid language sql stable as
   $$select current_setting('test.uid')::uuid$$;
  create function auth.jwt() returns jsonb language sql stable as
   $$select jsonb_build_object('aal',current_setting('test.aal'))$$;
 `)
 for(const file of readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')).sort())
  await root.unsafe(readFileSync('supabase/migrations/'+file,'utf8'))
 await root.unsafe('create role mission_a login in role mission_runtime; create role mission_b login in role mission_runtime')
 await root`insert into mission.schools values(${schoolA},'Sunrise Demo'),(${schoolB},'Moonrise Demo')`
 await root`insert into mission.runtime_schools values('mission_a',${schoolA},'staging'),('mission_b',${schoolB},'staging')`
 await root`insert into auth.users values(${person})`
 await root`insert into mission.staff values(${schoolA},${person},'admin')`
 a=connection('mission_a');b=connection('mission_b')
 A=schoolStore(a,schoolA,'staging');B=schoolStore(b,schoolB,'staging')
})
after(async()=>{
 await Promise.all([a,b,root].filter(Boolean).map(db=>db.end()))
 if(started)execFileSync('pg_ctl',['-D',path,'-m','fast','-w','stop'])
 rmSync(path,{recursive:true,force:true})
})
const input={session_id:randomUUID(),parent:'Mira Demo',grade:'Class 5',intent:'visit',session:'2027–28',language:'hi',consent:true,channel:'email'}
const change=(store,op,data=input,now=Date.now())=>store.transaction('same',async io=>{
 const db=await io.read(),result=mutate(db,op,data,['sheets'],now)
 await io.save(db,op)
 return result
})
test('concurrent intake is deduplicated, school B may independently admit the same fixture',async()=>{
 const [one,two]=await Promise.all([change(A,'intake'),change(A,'intake')])
 assert.equal(one.id,two.id)
 assert.notEqual(one.duplicate,two.duplicate)
 assert.notEqual((await change(B,'intake')).id,one.id)
 assert.equal((await A.read('same')).leads.length,1)
})
test('RLS denies cross-school reads, writes, mismatched login and wrong environment',async()=>{
 assert.equal((await b`select * from mission.enquiries where school=${schoolA}`).length,0)
 assert.equal((await b`select * from mission.retry_jobs where school=${schoolA}`).length,0)
 await assert.rejects(b`insert into mission.workspaces values(${schoolA},'bad','{}')`,{code:'42501'})
 await assert.rejects(schoolStore(b,schoolA,'staging').read('same'),/binding mismatch/)
 await assert.rejects(schoolStore(a,schoolA,'production').read('same'),/binding mismatch/)
})
test('staff reads require both school membership and MFA, counsellors see only assigned leads',async()=>{
 await root.begin(async tx=>{
  await tx`select set_config('test.uid',${person},true),set_config('test.aal','aal1',true)`
  await tx`set local role authenticated`
  assert.equal((await tx`select * from mission.enquiries`).length,0)
  await tx`select set_config('test.aal','aal2',true)`
  assert.deepEqual((await tx`select school from mission.enquiries`).map(r=>r.school),[schoolA])
  await tx`reset role`
  await tx`update mission.staff set role='counsellor'`
  await tx`set local role authenticated`
  assert.equal((await tx`select * from mission.enquiries`).length,0)
 })
})
test('visit and opt-out persist through reconnect and duplicate intake',async()=>{
 const {id}=(await A.read('same')).leads[0]
 const {slots}=await import('../apps/api/flow.mjs')
 await change(A,'book',{id,session_id:input.session_id,slot:slots(await A.read('same'),Date.now())[0]})
 await change(A,'optout',{id,session_id:input.session_id})
 await change(A,'intake')
 const reopened=schoolStore(connection('mission_a'),schoolA,'staging')
 try{
  const [l]=(await reopened.read('same')).leads
  assert.equal(l.preferred_contact_channel,'none')
  assert.equal(l.next_followup_at,null)
  assert.ok(l.slot)
  assert.equal((await a`select * from mission.appointments`).length,1)
  assert.equal((await a`select * from mission.consents where revoked_at is not null`).length,1)
 }finally{await reopened.close()}
})
test('last-lead erasure leaves only ID and delivery metadata, retry survives reconnect',async()=>{
 const {id}=(await A.read('same')).leads[0]
 await change(A,'erase')
 const failed=worker({sheets(){throw Error('offline')}},A.read,null,A)
 await failed.drain('same')
 const [job]=await a`select * from mission.retry_jobs`
 assert.deepEqual(Object.keys(job).sort(),['attempts','due_ms','job_id','lead','provider','remove','school','scope'].sort())
 assert.equal(job.attempts,1)
 assert.equal(job.remove,true)
 assert.equal((await a`select * from mission.appointments`).length,0)
 assert.equal((await a`select * from mission.consents`).length,0)
 assert.doesNotMatch(JSON.stringify(await A.read('same')),/Mira|example.invalid|offline/)
 const reopened=schoolStore(connection('mission_a'),schoolA,'staging')
 try{
  const calls=[]
  const retry=worker({sheets(...args){calls.push(args)}},reopened.read,null,reopened)
  assert.equal(await retry.drain('same',true),1)
  assert.deepEqual(calls,[[{id},true]])
  assert.deepEqual(await reopened.scopes(),[])
 }finally{await reopened.close()}
})
test('30-day retention atomically replaces pending writes with deletions',async()=>{
 const at=Date.parse((await B.read('same')).leads[0].created_at)+30*86400000
 assert.equal((await change(B,'retention',{},at-1)).removed,0)
 assert.equal((await change(B,'retention',{},at)).removed,1)
 const state=await B.read('same')
 assert.equal(state.leads.length,0)
 assert.equal(state.outbox[0].remove,true)
 assert.equal((await root`select * from mission.audit_events where kind='erase'`).length,1)
})
const fixture=input
test('HTTP staging uses PostgreSQL for intake and report',async t=>{
 const input={...fixture,session_id:randomUUID()}
 const store=schoolStore(connection('mission_a'),schoolA,'staging','mission_a')
 const adminToken=randomUUID(),server=build({APP_ENV:'staging',ADMIN_TOKEN:adminToken},{database:store})
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 t.after(()=>new Promise(r=>server.close(r)))
 const base='http://127.0.0.1:'+server.address().port
 const cookie=(await fetch(base+'/api/options')).headers.get('set-cookie').split(';')[0]
 const call=async(op,changes={},expected=200)=>{
  const res=await fetch(base+'/api/'+op,{method:'POST',headers:{cookie,'Content-Type':'application/json',...(op==='report'?{Authorization:'Bearer '+adminToken}:{})},body:JSON.stringify({...input,request_id:randomUUID(),...changes})})
  assert.equal(res.status,expected)
  return res.json()
 }
 await call('intake',{consent:false},403)
 const lead=await call('intake')
 await call('book',{id:lead.id,slot:'bad',qa_visit_action:'book'},403)
 await call('book',{id:crypto.randomUUID(),slot:'bad'},404)
 assert.equal((await call('intake')).id,lead.id)
 assert.equal((await call('report')).storage,'PostgreSQL')
 await call('update',{id:lead.id,grade:'Class 4',session:'2028–29',consent:false},403)
 await call('optout',{id:lead.id})
 assert.equal((await call('update',{id:lead.id,grade:'Class 4',session:'2028–29',intent:'complaint',complaintCategory:'fees'})).updated,true)
 const [corrected]=await a`select grade_interest,academic_session,channel,opted_out_at,expires_at=created_at+interval '720 hours' as retention_ok,payload->>'complaint_category' as complaint from mission.enquiries where id=${lead.id}`
 assert.equal(corrected.grade_interest,'Class 4');assert.equal(corrected.academic_session,'2028–29');assert.equal(corrected.channel,'none');assert.ok(corrected.opted_out_at);assert.ok(corrected.retention_ok);assert.equal(corrected.complaint,'fees')

 assert.equal((await call('erase')).removed,1)
 await call('intake',{},409)
})

test('authenticated WF01 replay matches exactly one independent PostgreSQL automation record',async t=>{
 const store=schoolStore(connection('mission_a'),schoolA,'staging','mission_a')
 const token=randomUUID(),server=build({APP_ENV:'staging',AUTOMATION_TOKEN:token},{database:store})
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(()=>new Promise(resolve=>server.close(resolve)))
 const base='http://127.0.0.1:'+server.address().port
 const payload={...fixture,session_id:randomUUID(),request_id:randomUUID(),channel:'none'}
 const call=async()=>{const res=await fetch(base+'/api/wf/01',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload)});assert.equal(res.status,200);return res.json()}
 const lead=await call()
 const forbidden=await fetch(base+'/api/wf/05',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({id:lead.id,session_id:payload.session_id,request_id:randomUUID(),qa_visit_action:'book',slot:'bad'})})
 assert.equal(forbidden.status,403)
 assert.equal(lead.duplicate,false)
 assert.deepEqual(await call(),lead)
 const rows=await readAutomationLead(A,schoolA,lead.id)
 assert.equal(rows.length,1)
 assert.equal(rows[0].id,lead.id)
 assert.equal(rows[0].session_id,payload.session_id)
 assert.equal(rows[0].preferred_contact_channel,'none')
 assert.deepEqual(await readAutomationLead(A,schoolA,randomUUID()),[])
 assert.deepEqual(await readAutomationLead(B,schoolB,lead.id),[])
})

test('a failed queue insert rolls back both erasure and the audit mutation',async()=>{
 const auditCount=async()=>(await root`select id from mission.audit_events where kind='erase'`).length
 const beforeFailure=await auditCount()
 const input={...fixture,session_id:randomUUID()}
 const {id}=await change(A,'intake',input)
 await assert.rejects(A.transaction('same',async io=>{
  const state=await io.read()
  mutate(state,'erase',input,['sheets'])
  state.outbox[0].provider='invalid'
  await io.save(state,'erase')
 }),{code:'23514'})
 const restored=await A.read('same')
 assert.equal(restored.leads[0].id,id)
 assert.equal(restored.outbox[0].remove,false)
 assert.equal(await auditCount(),beforeFailure)
})

test('PostgreSQL retirement survives workspace removal and remains school-specific',async()=>{
 const data={...fixture,session_id:randomUUID(),request_id:randomUUID(),parent:'Tara Demo'}
 const submit=(store,scope,op,body)=>store.transaction(scope,async io=>{
  const state=await io.read()
  const result=mutate(state,op,body,[])
  await io.save(state,op)
  return result
 })
 await submit(A,'original','intake',data)
 await submit(A,'original','erase',data)
 assert.equal((await A.scopes()).includes('original'),false)
 await assert.rejects(submit(A,'fresh','intake',{...data,session_id:randomUUID()}),{code:409})
 await assert.rejects(submit(A,'fresh','call',{...data,request_id:randomUUID()}),{code:409})
 assert.ok((await submit(B,'fresh','intake',data)).id)
})

test('knowledge revisions and immutable review history are school isolated',async()=>{
 const {knowledgeAdmin}=await import('../apps/api/knowledge-admin.mjs')
 const ka=knowledgeAdmin(A),kb=knowledgeAdmin(B),id='synthetic-isolation-test'
 const data={id,version:0,topic:'fees',source:'fictional fixture',fictional:true,questions:{en:'Test cost',hi:'परीक्षण खर्च',hinglish:'test kharcha'},answers:{en:'Fictional answer',hi:'काल्पनिक उत्तर',hinglish:'fictional jawab'}}
 await ka.change('edit',data)
 assert.equal((await ka.list()).find(r=>r.id===id).approval,'pending-approval')
 assert.equal((await kb.list()).some(r=>r.id===id),false)
 assert.equal((await b`select * from mission.knowledge_entries where school=${schoolA}`).length,0)
 await assert.rejects(b`insert into mission.knowledge_entries(school,id,version,approval,payload) values(${schoolA},'forbidden-test',1,'pending-approval','{}')`,{code:'42501'})
 await ka.change('approve',{id,version:1,confirm:true})
 assert.equal((await ka.history(id)).length,2);assert.equal((await kb.history(id)).length,0)
 await assert.rejects(a`delete from mission.knowledge_history where id=${id}`,{code:'42501'})
 await ka.change('disable',{id,version:2});assert.equal((await ka.list()).find(r=>r.id===id).approval,'disabled')
})


test('isolated WF01–WF10 run: real PostgreSQL, transport reset, scoped exact erasure and provider readback',async t=>{
 const run=randomUUID(),scope='automation-test:'+run,token=randomUUID()
 const store=schoolStore(connection('mission_a'),schoolA,'staging','mission_a')
 const {sync}=await import('../integrations/google.mjs')
 const headers=(await import('../integrations/headers.json',{with:{type:'json'}})).default
 const sheet=[headers]
 const client={read:async()=>structuredClone(sheet),write:async(n,row)=>{sheet[n-1]=structuredClone(row)}}
 const server=build({APP_ENV:'staging',AUTOMATION_TOKEN:token,STAGING_AUTOMATION_TEST_RUN:run,SUPABASE_SCHOOL_ID:schoolA},
  {database:store,crmClients:{sheets:(lead,remove)=>sync(client,lead,remove)}})
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(()=>new Promise(resolve=>server.close(resolve)))
 const base='http://127.0.0.1:'+server.address().port
 const auth={Authorization:'Bearer '+token,'Content-Type':'application/json'}
 const post=(path,body,headers=auth)=>fetch(base+'/api/'+path,{method:'POST',headers,body:JSON.stringify(body)})
 async function call(path,body,status=200,headers=auth){
  const r=await post(path,body,headers);assert.equal(r.status,status,path);return r.json()
 }
 const wf=(n,body={},status=200)=>call('wf/'+n,{request_id:randomUUID(),test_run_id:run,...body},status)
 const baseline=(await A.read('automation')).leads.map(l=>l.id)
 await call('wf/08',{},403)
 await wf('08',{test_run_id:randomUUID()},403)
 await call('wf/08',{test_run_id:run},401,{'Content-Type':'application/json'})
 await wf('02',{allowAI:true},403)
 assert.equal((await wf('08')).leads.length,0)
 const intake={...fixture,session_id:randomUUID(),channel:'none',request_id:randomUUID(),test_run_id:run,test_drop_response:true}
 await wf('01',{...intake,consent:false},403)
 // The actual HTTP connection is destroyed only after the first committed result.
 await assert.rejects(post('wf/01',intake),/fetch failed/)
 const lead=await call('wf/01',intake)
 assert.equal(lead.duplicate,false)
 assert.deepEqual(await call('wf/01',intake),lead)
 const exact={test_run_id:run,id:lead.id,session_id:intake.session_id}
 const verify=()=>call('staging/automation/readback',exact)
 assert.deepEqual(await verify(),{records:1,retryJobs:0})
 assert.equal((await a`select id from mission.enquiries where school=${schoolA} and scope=${scope} and id=${lead.id}`).length,1)
 assert.equal(sheet.filter(r=>r[1]==='demo-'+lead.id).length,1)
 const duplicate=await wf('01',{...intake,request_id:randomUUID(),test_drop_response:true})
 assert.equal(duplicate.duplicate,true);assert.equal(duplicate.id,lead.id)
 assert.equal(sheet.filter(r=>r[1]==='demo-'+lead.id).length,1)
 const counselling=await wf('02',{language:'hi',history:[{role:'user',text:'Class 5 admission'}],allowAI:false})
 assert.equal(counselling.engine,'Aarohi')
 assert.equal((await wf('03')).count,0)
 assert.equal((await wf('04',{id:lead.id,session_id:intake.session_id,owner:'Anita'})).id,lead.id)
 const slot=(await (await fetch(base+'/api/options')).json()).slots[0]
 const booking=await wf('05',{id:lead.id,session_id:intake.session_id,slot})
 assert.equal(booking.slot,slot)
 assert.equal((await wf('05',{id:lead.id,session_id:intake.session_id,slot})).existing,true)
 const missed={...fixture,parent:'Kabir Demo',session_id:randomUUID(),channel:'none',fail:true}
 const other=await wf('06',missed)
 assert.notEqual(other.id,lead.id)
 assert.equal(sheet.filter(r=>r[1]==='demo-'+other.id).length,0)
 assert.ok((await wf('07')).count>=1)
 assert.equal(sheet.filter(r=>r[1]==='demo-'+other.id).length,1)
 assert.equal((await wf('08')).leads.length,2)
 // QA lifecycle is isolated, no-contact, exact-session and idempotent.
 const qa={id:other.id,session_id:missed.session_id}
 const [oldSlot,newSlot]=(await (await fetch(base+'/api/options')).json()).slots
 const first={...qa,qa_visit_action:'book',slot:oldSlot,request_id:randomUUID(),test_run_id:run}
 const b0=await call('wf/05',first)
 assert.equal(b0.qaVisit.revision,1)
 assert.deepEqual(await call('wf/05',first),b0)
 assert.equal((await wf('05',{...first,request_id:randomUUID()})).existing,true)
 await wf('05',{...qa,session_id:randomUUID(),qa_visit_action:'reschedule',expected_slot:oldSlot,slot:newSlot},404)
 await wf('04',{...qa,qa_visit_action:'cancel',expected_slot:oldSlot},403)
 const move={...qa,qa_visit_action:'reschedule',expected_slot:oldSlot,slot:newSlot,request_id:randomUUID(),test_run_id:run}
 const b1=await call('wf/05',move)
 assert.equal(b1.qaVisit.generation,b0.qaVisit.generation)
 assert.equal(b1.qaVisit.revision,2)
 assert.deepEqual(await call('wf/05',move),b1)
 await call('wf/05',first,409)
 assert.equal((await a`select slot from mission.appointments where lead=${other.id}`)[0].slot.toISOString(),new Date(newSlot).toISOString())
 const cancel={...qa,qa_visit_action:'cancel',expected_slot:newSlot,request_id:randomUUID(),test_run_id:run}
 const b2=await call('wf/05',cancel)
 assert.equal(b2.slot,null)
 assert.equal(b2.qaVisit.revision,3)
 assert.deepEqual(await call('wf/05',cancel),b2)
 assert.equal((await a`select lead from mission.appointments where lead=${other.id}`).length,0)
 await call('wf/05',move,409)
 const b3=await wf('05',{...qa,qa_visit_action:'book',slot:oldSlot})
 assert.notEqual(b3.qaVisit.generation,b0.qaVisit.generation)
 await call('wf/05',cancel,409)
 await wf('05',{...qa,qa_visit_action:'cancel',expected_slot:oldSlot})
 assert.equal((await a`select lead from mission.appointments where lead=${other.id}`).length,0)
 await wf('09',{id:lead.id,session_id:intake.session_id})
 assert.equal((await wf('10')).count,0)
 const erase=(body,status=200)=>call('staging/automation/erase',{...body,confirm:'erase-synthetic-test-lead'},status)
 await erase({...exact,session_id:randomUUID()},404)
 if(baseline.length)await erase({...exact,id:baseline[0]},404)
 await call('staging/automation/erase',{...exact,confirm:'no'},403)
 assert.deepEqual(await erase(exact),{removed:1,pendingDeletes:0})
 assert.deepEqual(await verify(),{records:0,retryJobs:0})
 assert.equal((await a`select id from mission.enquiries where id=${lead.id}`).length,0)
 assert.equal((await a`select lead from mission.appointments where lead=${lead.id}`).length,0)
 assert.equal((await a`select lead from mission.consents where lead=${lead.id}`).length,0)
 assert.equal(sheet.filter(r=>r[1]==='demo-'+lead.id).length,0)
 await call('wf/01',intake,409)
 await call('wf/01',{...intake,request_id:randomUUID()},409)
 assert.deepEqual(await erase({test_run_id:run,id:other.id,session_id:missed.session_id}),{removed:1,pendingDeletes:0})
 assert.deepEqual((await A.read('automation')).leads.map(l=>l.id),baseline)
 assert.equal((await A.read(scope)).leads.length,0)
 assert.equal((await a`select lead from mission.retry_jobs where scope=${scope}`).length,0)
 // Other existing disposable workspaces may be mirrored by the normal
 // server maintenance sweep. Verify only our two exact test IDs.
 assert.equal(sheet.filter(r=>r[1]==='demo-'+lead.id||r[1]==='demo-'+other.id).length,0)
 assert.deepEqual(await call('staging/automation/readback',{test_run_id:run,id:other.id,session_id:missed.session_id}),{records:0,retryJobs:0})
})


test('legacy cleanup is opt-in, exact-pair, synthetic-only and preserves other automation records',async t=>{
 const run=randomUUID(),token=randomUUID(),scope='automation',session_id=randomUUID()
 const store=schoolStore(connection('mission_a'),schoolA,'staging','mission_a')
 const {sync}=await import('../integrations/google.mjs')
 const headers=(await import('../integrations/headers.json',{with:{type:'json'}})).default
 const sheet=[headers],client={read:async()=>structuredClone(sheet),write:async(n,row)=>{sheet[n-1]=structuredClone(row)}}
 const payload={...fixture,parent:'Kabir Demo',channel:'none',session_id,request_id:randomUUID()}
 const lead=await A.transaction(scope,async io=>{
  const state=await io.read(),result=mutate(state,'intake',payload,['sheets'])
  state.requests.push({owner:session_id,key:payload.request_id,digest:'fixture',result,id:result.id})
  await io.save(state,'intake');return result
 })
 const current=await A.read(scope)
 const others=current.leads.filter(l=>l.id!==lead.id).map(l=>l.id)
 await sync(client,current.leads.find(l=>l.id===lead.id))
 const env={APP_ENV:'staging',AUTOMATION_TOKEN:token,STAGING_AUTOMATION_TEST_RUN:run,SUPABASE_SCHOOL_ID:schoolA}
 const deps={database:store,crmClients:{sheets:(l,remove)=>sync(client,l,remove)}}
 assert.throws(()=>build({...env,STAGING_LEGACY_CLEANUP_ID:lead.id},deps),/Legacy cleanup requires/)
 const server=build({...env,STAGING_LEGACY_CLEANUP_ID:lead.id,STAGING_LEGACY_CLEANUP_SESSION:session_id},deps)
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(()=>new Promise(resolve=>server.close(resolve)))
 const base='http://127.0.0.1:'+server.address().port
 const auth={Authorization:'Bearer '+token,'Content-Type':'application/json'}
 const exact={test_run_id:run,id:lead.id,session_id}
 async function call(path,body,status=200,headers=auth){
  const response=await fetch(base+'/api/staging/legacy/'+path,{method:'POST',headers,body:JSON.stringify(body)})
  assert.equal(response.status,status,path);return response.json()
 }
 await call('readback',exact,401,{'Content-Type':'application/json'})
 await call('readback',{...exact,test_run_id:randomUUID()},403)
 await call('readback',{...exact,id:randomUUID()},404)
 await call('erase',{...exact,session_id:randomUUID(),confirm:'erase-synthetic-test-lead'},404)
 await call('erase',{...exact,confirm:'no'},403)
 assert.equal((await call('readback',exact)).records,1)
 assert.deepEqual(await call('erase',{...exact,confirm:'erase-synthetic-test-lead'}),{removed:1,pendingDeletes:0})
 assert.deepEqual(await call('readback',exact),{records:0,retryJobs:0})
 assert.equal(sheet.filter(r=>r[1]==='demo-'+lead.id).length,0)
 assert.deepEqual((await A.read(scope)).leads.map(l=>l.id),others)
 assert.equal((await a`select id from mission.enquiries where id=${lead.id}`).length,0)
 // Same and fresh request identifiers cannot resurrect this erased session.
 await assert.rejects(A.transaction(scope,async io=>{const state=await io.read();mutate(state,'intake',payload,[]);await io.save(state,'intake')}),{code:409})
 await assert.rejects(A.transaction(scope,async io=>{const state=await io.read();mutate(state,'intake',{...payload,request_id:randomUUID()},[]);await io.save(state,'intake')}),{code:409})
})


test('explicit staging-only disabled gate rejects isolated operations while regular automation survives',async t=>{
 const token=randomUUID(),run=randomUUID()
 const db=schoolStore(connection('mission_a'),schoolA,'staging','mission_a')
 const env={APP_ENV:'staging',AUTOMATION_TOKEN:token,STAGING_AUTOMATION_TEST_RUN:'disabled',SUPABASE_SCHOOL_ID:schoolA}
 const deps={database:db,crmClients:{sheets:async()=>{}}}
 assert.throws(()=>build({...env,STAGING_AUTOMATION_TEST_RUN:'typo'},deps),/Isolated automation tests require/)
 const server=build(env,deps)
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(()=>new Promise(resolve=>server.close(resolve)))
 const base='http://127.0.0.1:'+server.address().port+'/api/'
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'}
 const exact={test_run_id:run,id:randomUUID(),session_id:randomUUID()}
 async function status(path,body,expected){const r=await fetch(base+path,{method:'POST',headers,body:JSON.stringify(body)});assert.equal(r.status,expected,path);await r.text()}
 await status('staging/automation/readback',exact,403)
 await status('staging/automation/erase',{...exact,confirm:'erase-synthetic-test-lead'},403)
 await status('wf/05',{...exact,request_id:randomUUID(),qa_visit_action:'book'},403)
 await status('wf/08',{request_id:randomUUID()},200)
})


test('conversation confirmation is atomic across isolated PostgreSQL workspaces; no lost-slot intake or duplicate',async()=>{
 const db=schoolStore(connection('mission_a'),schoolA,'staging')
 const token=randomUUID(),server=build({APP_ENV:'test',ADMIN_TOKEN:token},{database:db})
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port
 const init=async()=>{const r=await fetch(origin+'/api/options');assert.equal(r.status,200);return {cookie:r.headers.get('set-cookie').split(';')[0],slots:(await r.json()).slots,sid:randomUUID()}}
 const call=async(w,op,data={})=>{const r=await fetch(origin+'/api/'+op,{method:'POST',headers:{'Content-Type':'application/json',Cookie:w.cookie},body:JSON.stringify({session_id:w.sid,request_id:randomUUID(),...data})});return {status:r.status,result:await r.json()}}
 let w1,w2,success
 try{
  w1=await init();w2=await init()
  const slot=w1.slots.find(x=>w2.slots.includes(x));assert.ok(slot)
  const f={parent:'Tara Demo',grade:'Class 7',session:'2027–28',language:'hi',slot,consent:true}
  assert.equal((await call(w1,'visit-status')).result.booking,null)
  assert.equal((await call(w1,'visit-confirm',{...f,consent:false})).status,403)
  const outcomes=await Promise.all([call(w1,'visit-confirm',f),call(w2,'visit-confirm',f)])
  assert.deepEqual(outcomes.map(r=>r.status).sort(),[200,409])
  success=outcomes[0].status===200?w1:w2
  const loser=success===w1?w2:w1
  const confirmed=(await call(success,'visit-status')).result.booking
  assert.equal(confirmed.slot,slot)
  assert.equal((await call(loser,'visit-status')).result.booking,null)
  const row=await root`select channel,grade_interest from mission.enquiries where id=${confirmed.id}`
  assert.deepEqual(row.map(r=>[r.channel,r.grade_interest]),[['none','Class 7']])
  assert.equal((await root`select lead from mission.appointments where lead=${confirmed.id}`).length,1)
  const lostRows=await root`select id from mission.enquiries where session_id=${loser.sid}`
  assert.equal(lostRows.length,0)
  const repeated=await call(success,'visit-confirm',{...f,slot:w1.slots.at(-1)})
  assert.equal(repeated.result.id,confirmed.id);assert.equal(repeated.result.existing,true);assert.equal(repeated.result.slot,slot)
  assert.equal((await call({...loser,sid:success.sid},'visit-status')).result.booking,null)
 }finally{
  for(const w of [w1,w2].filter(Boolean)){
   const current=(await call(w,'visit-status')).result.booking
   if(current){assert.equal((await call(w,'erase',{id:current.id})).result.removed,1);assert.equal((await root`select id from mission.enquiries where id=${current.id}`).length,0);assert.equal((await root`select lead from mission.appointments where lead=${current.id}`).length,0)}
  }
  await new Promise(r=>server.close(r))
 }
})
