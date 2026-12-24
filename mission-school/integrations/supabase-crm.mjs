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
