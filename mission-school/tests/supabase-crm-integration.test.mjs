import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {build} from '../apps/api/server.mjs'
import {supabase} from '../integrations/supabase-crm.mjs'

test('staging API mirrors a synthetic enquiry to Supabase, replays idempotently and erases it',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'mission-supabase-')),path=join(dir,'crm.sqlite')
 const env={APP_ENV:'staging',STAGING_DB:path,SUPABASE_URL:'https://demo-project.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_test_only',SUPABASE_SCHOOL_ID:'sunrise-demo'}
 const rows=new Map(),original=globalThis.fetch
 globalThis.fetch=async(url,options={})=>{
  assert.equal(new Headers(options.headers).get('apikey'),'sb_secret_test_only')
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
 const server=build(env)
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(async()=>{globalThis.fetch=original;await new Promise(resolve=>server.close(resolve));rmSync(dir,{recursive:true,force:true})})
 const base='http://127.0.0.1:'+server.address().port
 const options=await original(base+'/api/options'),cookie=options.headers.get('set-cookie').split(';')[0]
 const session_id=randomUUID()
 async function intake(){
  const response=await original(base+'/api/intake',{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify({session_id,request_id:randomUUID(),parent:'Mira Demo',grade:'Class 5',intent:'enquiry',session:'2027–28',language:'hi',consent:true,channel:'none'})})
  assert.equal(response.status,200)
  return response.json()
 }
 const first=await intake()
 assert.equal(first.duplicate,false)
 assert.equal(rows.size,1)
 const stored=await supabase(env).read(first.id)
 assert.equal(stored.payload.parent_name,'Mira Demo')
 const second=await intake()
 assert.equal(second.duplicate,true)
 assert.equal(second.id,first.id)
 assert.equal(rows.size,1)
 const erased=await original(base+'/api/erase',{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify({session_id,request_id:randomUUID()})})
 assert.equal(erased.status,200)
 assert.equal(rows.size,0)
})
