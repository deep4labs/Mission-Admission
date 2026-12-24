import test from 'node:test'
import assert from 'node:assert/strict'
import {hasN8nImport,importStagingWorkflows} from '../integrations/n8n-import.mjs'

test('n8n staging importer creates ten inactive synthetic workflows idempotently',async()=>{
 const env={APP_ENV:'staging',N8N_IMPORT_ON_STARTUP:'true',N8N_API_URL:'https://n8n-service-tztm.onrender.com',N8N_API_KEY:'test-api-key-not-a-secret',N8N_DEMO_API_ORIGIN:'https://agyan360-mission-school-staging.onrender.com'}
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
