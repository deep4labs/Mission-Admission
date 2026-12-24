import {randomUUID} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {google,sync,hasGoogleIdentity} from './google.mjs'

// Invoke once from an authorized staging build or shell. No real parent input.
export async function verifySyntheticLead(client){
 const lead={
  id:randomUUID(),parent_name:'Mira Demo',grade_interest:'Class 5',academic_session:'2027–28',
  lead_status:'New Enquiry',source_branch_or_env:'demo',
  consent_flag:true,language:'hi',created_at:new Date().toISOString(),
  preferred_contact_channel:'none',assigned_counsellor:null,slot:null
 }
 let cleanupRequired=true
 try{
  if(await sync(client,lead)!=='created')throw Error('Staging lead was not freshly created')
  if(await sync(client,lead)!=='duplicate')throw Error('Idempotent replay failed')
  if(await sync(client,{...lead,lead_status:'Contacted'})!=='updated')throw Error('Staging update failed')
  if(await sync(client,lead,true)!=='removed')throw Error('Staging deletion failed')
  cleanupRequired=false
 }finally{
  // A write may reach Google even if its response or readback is lost.
  if(cleanupRequired)await sync(client,lead,true).catch(()=>{throw Error('Staging verification and cleanup could not be confirmed')})
 }
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 if(process.env.APP_ENV!=='staging'||!hasGoogleIdentity(process.env)){
  console.error('SKIPPED: dedicated staging Google identity is not configured')
  process.exitCode=2
 }else{
  try{
   await verifySyntheticLead(google(process.env))
   console.log('PASS: dedicated Render identity created, deduplicated, updated and deleted one synthetic lead in the pinned Google sheet.')
  }catch{
   console.error('FAIL: staging CRM identity or readback verification failed; inspect the dedicated synthetic sheet before retrying. No credentials or record details logged.')
   process.exitCode=1
  }
 }
}
