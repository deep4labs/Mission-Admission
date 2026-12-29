import {createHash} from 'node:crypto'
import {readdir,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const API_HOST='n8n-service-tztm.onrender.com'
const APP_HOST='agyan360-mission-school-staging.onrender.com'
const WORKFLOW_DIR=fileURLToPath(new URL('../n8n/workflows/',import.meta.url))

export function hasN8nImport(env=process.env){
 return env.APP_ENV==='staging'&&env.N8N_IMPORT_ON_STARTUP==='true'&&typeof env.N8N_API_KEY==='string'&&env.N8N_API_KEY.length>=20
}
function endpoints(env){
 const api=new URL(env.N8N_API_URL||'https://'+API_HOST)
 const origin=new URL(env.N8N_DEMO_API_ORIGIN||'https://'+APP_HOST)
 if(api.protocol!=='https:'||api.hostname!==API_HOST)throw Error('N8N API must target the approved staging host')
 if(origin.protocol!=='https:'||origin.hostname!==APP_HOST)throw Error('Workflow API origin must target Mission School staging')
 return {api:new URL('/api/v1/',api),origin:origin.origin}
}
function replaceOrigin(value,origin){
 if(typeof value==='string')return value.replaceAll('https://demo.invalid',origin)
 if(Array.isArray(value))return value.map(v=>replaceOrigin(v,origin))
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,replaceOrigin(v,origin)]))
 return value
}
// Both names identify the same checked-in workflows. The existing cloud
// editor uses "Aarohi • WF01 • Lead intake"; never import a second copy
// merely because an operator renamed the original.
function workflowNumber(name){
 const match=/^(?:अGyan360\s+WF(0[1-9]|10)\s+|Aarohi\s*•\s*WF(0[1-9]|10)\s*•\s*)/u.exec(name||'')
 return match?.[1]||match?.[2]
}
function matchesWorkflow(workflow,source,num){
 if(workflow.name===source.name||workflowNumber(workflow.name)===num)return true
 return Array.isArray(workflow.nodes)&&workflow.nodes.some(node=>
  node.type==='n8n-nodes-base.webhook'&&node.parameters?.path==='agyan360-demo-'+num||
  node.type==='n8n-nodes-base.httpRequest'&&
   ['https://demo.invalid/api/wf/'+num,'https://'+APP_HOST+'/api/wf/'+num].includes(node.parameters?.url))
}
async function listWorkflows(api,headers,fetchImpl){
 const existing=[],cursors=new Set()
 let cursor
 do{
  const url=new URL('workflows?limit=250',api)
  if(cursor)url.searchParams.set('cursor',cursor)
  const response=await fetchImpl(url,{headers,signal:AbortSignal.timeout(15000)})
  if(!response.ok)throw Error('n8n workflow listing failed ('+response.status+')')
  const page=await response.json()
  if(!Array.isArray(page.data)||page.data.some(w=>!w||typeof w.name!=='string'))throw Error('Invalid n8n workflow inventory')
  existing.push(...page.data)
  cursor=page.nextCursor
  if(cursor&&(typeof cursor!=='string'||cursors.has(cursor)))throw Error('Invalid n8n pagination')
  if(cursor)cursors.add(cursor)
 }while(cursor)
 return existing
}
export async function importStagingWorkflows(env=process.env,{fetchImpl=fetch,workflowDir=WORKFLOW_DIR}={}){
 if(!hasN8nImport(env))return {skipped:true,created:0,alreadyPresent:0}
 const {api,origin}=endpoints(env),headers={Accept:'application/json','Content-Type':'application/json','X-N8N-API-KEY':env.N8N_API_KEY}
 const existing=await listWorkflows(api,headers,fetchImpl)
 const files=(await readdir(workflowDir)).filter(name=>/^WF\d+\.json$/.test(name)).sort()
 const result={skipped:false,created:0,alreadyPresent:0,items:[]}
 // Inventory every candidate before creating anything; an ambiguous match
 // should not leave a partially imported second set of scheduled jobs.
 const plans=[]
 for(const file of files){
  const raw=await readFile(join(workflowDir,file),'utf8'),source=JSON.parse(raw),num=file.slice(2,-5)
  if(source.active!==false||workflowNumber(source.name)!==num)throw Error('Invalid inactive workflow export: '+file)
  const matches=existing.filter(w=>matchesWorkflow(w,source,num))
  if(matches.length>1)throw Error('Ambiguous existing workflows for '+file+'; no import performed')
  plans.push({file,raw,source,matches})
 }
 for(const {file,raw,source,matches} of plans){
  if(matches.length){
   result.alreadyPresent++;result.items.push({name:source.name,action:'already-present'});continue
  }
  const body={name:source.name,nodes:replaceOrigin(source.nodes,origin),connections:source.connections,settings:source.settings||{}}
  const key=createHash('sha256').update(raw).digest('hex').slice(0,32)
  const response=await fetchImpl(new URL('workflows',api),{method:'POST',headers:{...headers,'Idempotency-Key':key},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)})
  if(!response.ok)throw Error('n8n workflow import failed for '+file+' ('+response.status+')')
  const created=await response.json(),workflow=created.data||created
  result.created++;result.items.push({name:source.name,id:workflow.id,action:'created-inactive'})
  existing.push({name:source.name,id:workflow.id})
 }
 return result
}
