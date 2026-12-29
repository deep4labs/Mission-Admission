import {fileURLToPath} from 'node:url'
import {postgresStore} from './supabase-crm.mjs'
import {google,sheetRow} from './google.mjs'
import headers from './headers.json' with {type:'json'}

const validId=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)

export async function readAutomationLead(store,school,id){
 if(!validId(id))throw Error('Synthetic lead UUID required')
 return store.transaction('automation',async({tx})=>
  (await tx`select payload from mission.enquiries where school=${school} and scope='automation' and id=${id}::uuid`).map(row=>row.payload))
}

// Read only: one exact synthetic workflow lead, independently from the HTTP
// response. No intake, retry, reconciliation, deletion, or provider writes.
export async function verifyWF01Readback(id,{readLead,readSheet}){
 if(!validId(id))throw Error('Synthetic lead UUID required')
 const rows=await readLead(id)
 if(!Array.isArray(rows)||rows.length!==1||rows[0]?.id!==id)throw Error('PostgreSQL readback not confirmed')
 const expected=sheetRow(rows[0]) // rejects non-synthetic records
 const sheet=await readSheet()
 if(!Array.isArray(sheet)||JSON.stringify(sheet[0])!==JSON.stringify(headers))throw Error('Sheets schema not confirmed')
 const matching=sheet.filter(row=>row[1]==='demo-'+id)
 if(matching.length!==1||JSON.stringify(matching[0])!==JSON.stringify(expected))throw Error('Sheets readback not confirmed')
 return {postgres:'PASS',sheets:'PASS',duplicateRows:0}
}

export async function verifyStagingWF01(env,id){
 if(env.APP_ENV!=='staging'||!validId(id)||!env.MISSION_DATABASE_URL)throw Error('Dedicated staging PostgreSQL and exact synthetic lead UUID required')
 // Existing adapter enforces the TLS/runtime school binding. Do not read
 // unrelated workspaces or assume that the API response proves durability.
 const store=postgresStore(env)
 try{
  const sheets=google(env)
  return await verifyWF01Readback(id,{
   readLead:leadId=>readAutomationLead(store,env.SUPABASE_SCHOOL_ID,leadId),
   readSheet:()=>sheets.read()
  })
 }finally{await store.close()}
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{
  const result=await verifyStagingWF01(process.env,process.argv[2])
  console.log('PASS: exact synthetic WF01 lead independently matched PostgreSQL and one Sheets row; no writes performed.',JSON.stringify(result))
 }catch{
  // No driver errors, credentials, lead IDs or row contents in logs.
  console.error('FAIL: exact synthetic WF01 PostgreSQL/Sheets readback could not be confirmed. No writes performed.')
  process.exitCode=1
 }
}
