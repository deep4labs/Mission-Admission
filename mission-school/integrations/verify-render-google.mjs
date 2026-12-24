import {randomUUID} from 'node:crypto'
import {google,sync} from './google.mjs'

// Only run from a one-off staging shell after Render identity provisioning.
// Never execute on every deploy or with a real parent.
if(process.env.APP_ENV!=='staging'||(!process.env.GOOGLE_APPLICATION_CREDENTIALS&&!process.env.STAGING_GOOGLE_ACCOUNT)){
 console.error('SKIPPED: dedicated staging Google identity is not configured')
 process.exitCode=2
}else{
 const id=randomUUID()
 const lead={
  id,parent_name:'Mira Demo',grade_interest:'Class 5',academic_session:'2027–28',
  lead_status:'New Enquiry',source_branch_or_env:'demo',
  consent_flag:true,language:'hi',created_at:new Date().toISOString(),
  preferred_contact_channel:'none',assigned_counsellor:null,slot:null
 }
 const client=google(process.env)
 let inserted=false
 try{
  const first=await sync(client,lead)
  inserted=['created','updated','duplicate'].includes(first)
  if(first!=='created')throw Error('Staging lead was not freshly created')
  if(await sync(client,lead)!=='duplicate')throw Error('Idempotent replay failed')
  if(await sync(client,{...lead,lead_status:'Contacted'})!=='updated')throw Error('Staging update failed')
  if(await sync(client,lead,true)!=='removed')throw Error('Staging deletion failed')
  inserted=false
  console.log('PASS: dedicated Render identity created, deduplicated, updated and deleted one synthetic lead in the pinned Google sheet.')
 }catch{
  console.error('FAIL: staging CRM identity or readback verification failed; no credentials or record details logged.')
  process.exitCode=1
 }finally{
  if(inserted){
   try{await sync(client,lead,true)}
   catch{console.error('WARNING: test cleanup could not be verified; inspect the dedicated synthetic sheet.')}
  }
 }
}
