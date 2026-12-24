import {randomUUID} from 'node:crypto'
import {google,hasGoogleIdentity,sync} from '../../integrations/google.mjs'
import {supabase,hasSupabase} from '../../integrations/supabase-crm.mjs'
import {apply} from './flow.mjs'

const names={sheets:'Google Sheets',supabase:'Supabase CRM'}
export function mirrors(env){
 const clients={}
 if(env.APP_ENV==='staging'&&hasGoogleIdentity(env)){
  let client
  clients.sheets=(lead,remove)=>sync(client??=google(env),lead,remove)
 }
 if(hasSupabase(env)){
  let client
  clients.supabase=async(lead,remove)=>{
   client??=supabase(env)
   await client.sync(lead,{remove})
   if(remove&&await client.read(lead.id))throw Error('Deletion unconfirmed')
  }
 }
 return clients
}

export function pending(db){
 return (db.outbox||[]).map(({provider,id,remove})=>({
  id,reason:names[provider]+(remove?' deletion':' sync')+' pending'
 }))
}

// Store only a reference. A newer mutation supersedes any failed upsert.
function enqueue(db,id,provider,remove){
 db.outbox=db.outbox.filter(j=>j.id!==id||j.provider!==provider)
 db.outbox.push({id,provider,remove,key:randomUUID(),attempts:0,after:0})
}
function migrate(db){
 db.outbox??=[]
 db.targets??={}
 db.errors=db.errors.filter(e=>{
  const provider=Object.keys(names).find(p=>e.reason===names[p]+' sync pending')
  if(!provider)return true
  const live=db.leads.some(l=>l.id===e.id)
  if(live)db.targets[e.id]=[...new Set([...(db.targets[e.id]||[]),provider])]
  enqueue(db,e.id,provider,!live)
  return false
 })
}
export function mutate(db,op,input,providers,now=Date.now()){
 migrate(db)
 const before=new Map(db.leads.map(l=>[l.id,JSON.stringify(l)]))
 const failed=new Set(db.errors.filter(e=>e.reason==='Simulated CRM timeout').map(e=>e.id))
 const result=apply(db,op,input,now)
 for(const lead of db.leads){
  const id=lead.id,changed=before.get(id)!==JSON.stringify(lead)||(op==='retry'&&failed.has(id))
  before.delete(id)
  if(!changed||db.errors.some(e=>e.id===id&&e.reason==='Simulated CRM timeout'))continue
  const targets=new Set([...(db.targets[id]||[]),...providers])
  db.targets[id]=[...targets]
  for(const provider of targets)enqueue(db,id,provider,false)
 }
 for(const id of before.keys()){
  const targets=new Set([...providers,...(db.targets[id]||[]),...db.outbox.filter(j=>j.id===id).map(j=>j.provider)])
  for(const provider of targets)enqueue(db,id,provider,true)
  delete db.targets[id]
 }
 return result
}

// Serialize Sheets read/write/readback across all browser workspaces.
// HTTP mutations commit synchronously before any I/O. Re-read after each
// await so an older acknowledgement cannot overwrite a newer edit or erase.
export function worker(clients,read,save){
 let tail=Promise.resolve(),closed=false
 async function run(scope,force){
  if(closed)return 0
  const batch=(read(scope).outbox||[]).filter(j=>force||j.after<=Date.now())
  let done=0
  for(const {key} of batch){
   if(closed)break
   const db=read(scope),job=db.outbox?.find(j=>j.key===key)
   if(!job)continue
   const lead=db.leads.find(l=>l.id===job.id)
   let ok=false
   try{
    if(job.remove===!!lead)throw Error('Inconsistent queue')
    await clients[job.provider](job.remove?{id:job.id}:lead,job.remove)
    ok=true
   }catch{/* No payloads, provider diagnostics or secrets in the queue. */}
   if(closed)break
   const latest=structuredClone(read(scope)),current=latest.outbox?.find(j=>j.key===key)
   if(!current)continue
   if(ok){
    latest.outbox=latest.outbox.filter(j=>j.key!==key)
    done++
   }else{
    current.attempts++
    current.after=Date.now()+Math.min(3600000,30000*2**Math.min(7,current.attempts-1))
   }
   save(scope,latest)
  }
  return done
 }
 return {
  drain(scope,force=false){
   const next=tail.then(()=>run(scope,force))
   tail=next.catch(()=>console.error('CRM queue storage failure'))
   return next
  },
  close(){closed=true}
 }
}
