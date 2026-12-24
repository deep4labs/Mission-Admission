import test from 'node:test'
import assert from 'node:assert/strict'
import {hasSupabase,supabase} from '../integrations/supabase-crm.mjs'
test('Supabase CRM requires staging-only server secret and upserts/readbacks one synthetic lead idempotently',async t=>{
 const env={APP_ENV:'staging',SUPABASE_URL:'https://demo-project.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_test_only',SUPABASE_SCHOOL_ID:'sunrise-demo'}
 assert.equal(hasSupabase(env),true)
 assert.equal(hasSupabase({...env,APP_ENV:'production'}),false)
 assert.equal(hasSupabase({...env,SUPABASE_SECRET_KEY:''}),false)
 const rows=new Map(),original=globalThis.fetch
 globalThis.fetch=async(url,options)=>{
  assert.equal(new Headers(options.headers).get('apikey'),'sb_secret_test_only')
  assert.equal(new Headers(options.headers).get('authorization'),null)
  assert.equal(new Headers(options.headers).get('authorization'),null)
  const u=new URL(url),id=u.searchParams.get('lead_id')?.replace('eq.','')
  if(options.method==='POST'){
   const value=JSON.parse(options.body)[0];rows.set(value.lead_id,value)
   return {ok:true,status:201,json:async()=>[value]}
  }
  if(!options.method||options.method==='GET')return {ok:true,status:200,json:async()=>rows.has(id)?[rows.get(id)]:[]}
  if(options.method==='DELETE'){rows.delete(id);return {ok:true,status:204}}
  throw Error('unexpected method')
 }
 t.after(()=>{globalThis.fetch=original})
 const client=supabase(env),lead={id:'demo-0001',session_id:'session-demo',parent:'Synthetic Mira',grade:'Class 5',consent_to_store:true}
 await client.sync(lead)
 await client.sync(lead)
 assert.equal(rows.size,1)
 const read=await client.read(lead.id)
 assert.equal(read.payload.parent,'Synthetic Mira')
 await client.sync(lead,{remove:true})
 assert.equal(await client.read(lead.id),null)
})
