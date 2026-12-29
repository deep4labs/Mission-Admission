import test from 'node:test'
import assert from 'node:assert/strict'
import {hasN8nImport,importStagingWorkflows} from '../integrations/n8n-import.mjs'
const env={APP_ENV:'staging',N8N_IMPORT_ON_STARTUP:'true',N8N_API_URL:'https://n8n-service-tztm.onrender.com',N8N_API_KEY:'test-api-key-not-a-secret',N8N_DEMO_API_ORIGIN:'https://agyan360-mission-school-staging.onrender.com'}

test('n8n staging importer creates ten inactive synthetic workflows idempotently',async()=>{
 assert.equal(hasN8nImport(env),true)
 assert.equal(hasN8nImport({...env,APP_ENV:'production'}),false)
 const existing=[],created=[],originalFetch=globalThis.fetch
 const fake=async(url,options={})=>{
  assert.equal(new URL(url).hostname,'n8n-service-tztm.onrender.com')
  assert.equal(options.headers['X-N8N-API-KEY'],env.N8N_API_KEY)
  if(!options.method)return {ok:true,json:async()=>({data:[...existing]})}
  assert.equal(options.method,'POST')
  assert.ok(options.headers['Idempotency-Key'])
  const body=JSON.parse(options.body)
  assert.equal(body.active,undefined)
  assert.equal(body.nodes.some(n=>n.credentials),false)
  assert.ok(body.nodes.some(n=>String(n.parameters?.url||'').startsWith(env.N8N_DEMO_API_ORIGIN)))
  const workflow={id:'synthetic-'+(created.length+1),name:body.name}
  created.push(workflow);existing.push(workflow)
  return {ok:true,json:async()=>workflow}
 }
 const first=await importStagingWorkflows(env,{fetchImpl:fake})
 assert.equal(first.created,10)
 assert.equal(first.alreadyPresent,0)
 assert.equal(created.length,10)
 const second=await importStagingWorkflows(env,{fetchImpl:fake})
 assert.equal(second.created,0)
 assert.equal(second.alreadyPresent,10)
 assert.equal(created.length,10)
 globalThis.fetch=originalFetch
})

test('renamed cloud workflows on a later inventory page are preserved without imports',async()=>{
 const calls=[]
 const data=Array.from({length:10},(_,i)=>({name:'Aarohi • WF'+String(i+1).padStart(2,'0')+' • existing',id:'existing-'+i,active:false}))
 const result=await importStagingWorkflows(env,{fetchImpl:async(url,options)=>{
  assert.equal(options.method,undefined,'no creation or modification')
  calls.push(url.searchParams.get('cursor'))
  return {ok:true,json:async()=>url.searchParams.has('cursor')?{data}:{data:[{name:'Unrelated workflow'}],nextCursor:'next'}}
 }})
 assert.deepEqual(calls,[null,'next'])
 assert.equal(result.created,0)
 assert.equal(result.alreadyPresent,10)
})

test('duplicate aliases, repeated cursors and malformed inventory fail closed before writes',async()=>{
 const duplicate=[{name:'अGyan360 WF10 Reconciliation'},{name:'Aarohi • WF10 • Reconciliation'}]
 for(const [page,error] of [
  [{data:duplicate},/Ambiguous existing workflows for WF10/],
  [{data:[],nextCursor:'loop'},/Invalid n8n pagination/],
  [{unexpected:[]},/Invalid n8n workflow inventory/]
 ]){
  await assert.rejects(importStagingWorkflows(env,{fetchImpl:async(_url,options)=>{
   assert.equal(options.method,undefined)
   return {ok:true,json:async()=>page}
  }}),error)
 }
})

test('renamed workflow with the same webhook path is not duplicated',async()=>{
 const existing=[{name:'Operator renamed intake',nodes:[{type:'n8n-nodes-base.webhook',parameters:{path:'agyan360-demo-01'}}]}]
 const written=[]
 const result=await importStagingWorkflows(env,{fetchImpl:async(_url,options)=>{
  if(!options.method)return {ok:true,json:async()=>({data:existing})}
  const body=JSON.parse(options.body)
  written.push(body.name)
  return {ok:true,json:async()=>({id:'new-'+written.length})}
 }})
 assert.equal(result.alreadyPresent,1)
 assert.equal(result.created,9)
 assert.ok(!written.some(n=>n.includes('WF01')))
})
