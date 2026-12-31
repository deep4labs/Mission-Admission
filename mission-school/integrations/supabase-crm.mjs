import {checkKeys,rejectReplay} from '../apps/api/replay.mjs'
// Server-only Supabase CRM mirror. Requires a staging-only sb_secret key.
const required=['SUPABASE_URL','SUPABASE_SECRET_KEY','SUPABASE_SCHOOL_ID']
export function hasSupabase(env=process.env){return env.APP_ENV==='staging'&&required.every(k=>typeof env[k]==='string'&&env[k].trim())}
export function supabase(env=process.env){
 if(!hasSupabase(env))throw Error('Supabase staging configuration unavailable')
 const base=env.SUPABASE_URL.replace(/\/$/,'')
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base))throw Error('Invalid Supabase URL')
 const key=env.SUPABASE_SECRET_KEY
 if(!key.startsWith('sb_secret_')&&!key.startsWith('eyJ'))throw Error('Supabase backend secret key required')
 async function request(path,init={}){
  const response=await fetch(base+'/rest/v1/'+path,{...init,headers:{apikey:key,...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{}),'Content-Type':'application/json',...(init.headers||{})},signal:AbortSignal.timeout(12000)})
  if(!response.ok)throw Error('Supabase CRM request failed: '+response.status)
  return response.status===204?[]:response.json()
 }
 return {
  async sync(lead,{remove=false}={}){
   if(!lead?.id)throw Error('Lead id required')
   const query='mission_school_leads?school_id=eq.'+encodeURIComponent(env.SUPABASE_SCHOOL_ID)+'&lead_id=eq.'+encodeURIComponent(lead.id)
   if(remove){await request(query,{method:'DELETE',headers:{Prefer:'return=minimal'}});return {removed:true}}
   const body={school_id:env.SUPABASE_SCHOOL_ID,lead_id:lead.id,session_id:lead.session_id||null,payload:lead,updated_at:new Date().toISOString()}
   const rows=await request('mission_school_leads?on_conflict=school_id,lead_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:JSON.stringify([body])})
   if(!Array.isArray(rows)||rows.length!==1||rows[0].lead_id!==lead.id)throw Error('Supabase CRM write was not confirmed')
   return {saved:true,lead_id:lead.id}
  },
  async read(leadId){
   const rows=await request('mission_school_leads?select=lead_id,session_id,payload&school_id=eq.'+encodeURIComponent(env.SUPABASE_SCHOOL_ID)+'&lead_id=eq.'+encodeURIComponent(leadId))
   return rows[0]||null
  }
 }
}

// The Postgres primary is independent of the legacy synthetic REST mirror.
import {createRequire} from 'node:module'
import {initial,stages,RequestError} from '../apps/api/flow.mjs'
import {postgresConnection,verifyBinding} from './postgres-connection.mjs'
export function postgresStore(env){
 const {options,expectedRole}=postgresConnection(env)
 let sql
 try{sql=createRequire(import.meta.url)('postgres')(options)}catch{throw Error('Database client initialization failed')}
 return schoolStore(sql,env.SUPABASE_SCHOOL_ID,env.APP_ENV,expectedRole)
}

export function schoolStore(sql,school,environment,expectedRole){
 async function transaction(scope,fn,{delivery=false}={}){
  try{return await sql.begin(async tx=>{
   const [binding]=await tx`select school,environment,current_user::text as runtime_role from mission.runtime_schools
    where login=current_user and not exists(select 1 from pg_roles
      where rolname=current_user and (rolsuper or rolbypassrls))`
   verifyBinding(binding,school,environment,expectedRole)
   // Shared provider writes must be sequential even across server replicas.
   if(delivery)await tx`select pg_advisory_xact_lock(7170001)`
   if(scope!=null)await tx`select pg_advisory_xact_lock(hashtextextended(${school+':'+scope},0))`
   async function read(){
    const [row]=await tx`select metadata from mission.workspaces where school=${school} and scope=${scope}`
    if(!row)return initial()
    const state={...initial(),...row.metadata}
    const rows=await tx`select payload,mirror from mission.enquiries where school=${school} and scope=${scope}`
    for(const {payload,mirror} of rows){
     state.leads.push(payload)
     if(mirror)state.mirror[payload.id]=mirror
    }
    state.outbox=await tx`select lead as id,provider,remove,job_id as key,attempts,due_ms::float8 as after
     from mission.retry_jobs where school=${school} and scope=${scope} order by due_ms,job_id`
    return state
   }
   async function save(state,kind){
    const {leads,mirror,outbox=[],erasedKeys=[],[checkKeys]:checks=[],...metadata}=state
    // Serialize matching identities across workspace changes as well as retries.
    for(const key of [...new Set([...checks,...erasedKeys])].sort())
     await tx`select pg_advisory_xact_lock(hashtextextended(${school+':replay:'+key},0))`
    if(checks.length&&(await tx`select 1 from mission.erased_intake_keys
      where school=${school} and fingerprint=any(${checks}::text[]) limit 1`).length)rejectReplay()
    if(erasedKeys.length)await tx`insert into mission.erased_intake_keys(school,fingerprint)
      select ${school}::uuid,unnest(${erasedKeys}::text[]) on conflict do nothing`
    await tx`insert into mission.workspaces(school,scope,metadata) values(${school},${scope},${tx.json(metadata)})
     on conflict(school,scope) do update set metadata=excluded.metadata`
    const ids=leads.map(l=>l.id)
    await tx`delete from mission.enquiries where school=${school} and scope=${scope} and not(id=any(${ids}::uuid[]))`
    for(const l of leads){
     if(!l.consent_flag)throw Error('Storage consent required')
     const rows=await tx`insert into mission.enquiries as e
      (school,scope,id,session_id,grade_interest,academic_session,language,stage,consent_timestamp,
       channel,opted_out_at,next_followup_at,expires_at,created_at,updated_at,payload,mirror)
      values(${school},${scope},${l.id},${l.session_id},${l.grade_interest},${l.academic_session},${l.language},
       ${stages.indexOf(l.lead_status)},${l.consent_timestamp},${l.preferred_contact_channel},${l.optout_at||null},
       ${l.next_followup_at},${l.created_at}::timestamptz+interval '720 hours',${l.created_at},${l.updated_at},
       ${tx.json(l)},${mirror[l.id]?tx.json(mirror[l.id]):null})
      on conflict(id) do update set stage=excluded.stage,channel=excluded.channel,
       grade_interest=excluded.grade_interest,academic_session=excluded.academic_session,language=excluded.language,
       opted_out_at=excluded.opted_out_at,next_followup_at=excluded.next_followup_at,
       updated_at=excluded.updated_at,payload=excluded.payload,mirror=excluded.mirror
      where e.school=excluded.school and e.scope=excluded.scope and e.session_id=excluded.session_id
       and (e.opted_out_at is null or excluded.opted_out_at is not null) returning id`
     if(!rows.length)throw Error('Invalid lead transition')
     for(const purpose of ['storage',...(l.student_name?['student']:[]),
      ...(l.preferred_contact_channel==='none'?[]:[l.preferred_contact_channel])]){
      await tx`insert into mission.consents(school,lead,purpose,granted_at)
       values(${school},${l.id},${purpose},${l.consent_timestamp}) on conflict do nothing`
     }
     if(l.optout_at)await tx`update mission.consents set revoked_at=${l.optout_at}
      where school=${school} and lead=${l.id} and purpose in ('email','phone') and revoked_at is null`
     if(l.slot)await tx`insert into mission.appointments(school,lead,slot)
      values(${school},${l.id},${l.slot}) on conflict(lead) do update set slot=excluded.slot`
     else if(l.qa_visit?.action==='cancel'&&l.qa_visit.slot===null)await tx`delete from mission.appointments where school=${school} and lead=${l.id}`
    }
    await tx`delete from mission.retry_jobs where school=${school} and scope=${scope}`
    for(const j of outbox)await tx`insert into mission.retry_jobs
     (school,scope,lead,provider,remove,job_id,attempts,due_ms)
     values(${school},${scope},${j.id},${j.provider},${j.remove},${j.key},${j.attempts},${j.after})`
    if(kind)await tx`insert into mission.audit_events(school,kind) values(${school},${kind})`
    if(!leads.length&&!outbox.length)await tx`delete from mission.workspaces where school=${school} and scope=${scope}`
   }
   return fn({read,save,tx})
  })}catch(e){
   if(!expectedRole)throw e
   if(e instanceof RequestError)throw e
   if(e?.code==='23505')throw Object.assign(Error('Duplicate or unavailable slot'),{code:'23505'})
   throw Error('School database operation failed')
  }
 }
 return {
  knowledgeList:()=>transaction(null,async({tx})=>(await tx`select payload from mission.knowledge_entries where school=${school} order by id`).map(r=>r.payload)),
  knowledgeHistory:id=>transaction(null,async({tx})=>tx`select id,version,action,snapshot,occurred_at from mission.knowledge_history where school=${school} and id=${id} order by version desc`),
  knowledgeChange:(id,action,edit)=>transaction('knowledge-admin',async({tx})=>{
   const [old]=await tx`select payload from mission.knowledge_entries where school=${school} and id=${id}`
   const next=edit(old?.payload)
   await tx`insert into mission.knowledge_entries(school,id,version,approval,payload) values(${school},${id},${next.version},${next.approval},${tx.json(next)}) on conflict(school,id) do update set version=excluded.version,approval=excluded.approval,payload=excluded.payload,updated_at=now()`
   await tx`insert into mission.knowledge_history(school,id,version,action,snapshot) values(${school},${id},${next.version},${action},${tx.json(next)})`
   return next
  }),
  transaction,read:scope=>transaction(scope,c=>c.read()),
  occupied:()=>transaction(null,async({tx})=>(await tx`select slot from mission.appointments where school=${school}`).map(r=>+r.slot)),
  scopes:()=>transaction(null,async({tx})=>(await tx`select scope from mission.workspaces where school=${school}`).map(r=>r.scope)),
  close:async()=>{try{await sql.end({timeout:5})}catch{if(!expectedRole)throw Error('Database close failed')}}
 }
}
