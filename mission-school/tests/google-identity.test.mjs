import test from 'node:test'
import assert from 'node:assert/strict'
import {renderOidcToken} from '../integrations/render-oidc.mjs'
import {google,authorized,sheetRow,sync} from '../integrations/google.mjs'
const provider='projects/123456789/locations/global/workloadIdentityPools/staging/providers/render'
const email='mission-school-stage@example-project.iam.gserviceaccount.com'
const config={
 type:'external_account',
 audience:'//iam.googleapis.com/'+provider,
 subject_token_type:'urn:ietf:params:oauth:token-type:jwt',
 token_url:'https://sts.googleapis.com/v1/token',
 credential_source:{file:'/var/lib/render/oidc/google.jwt'},
 service_account_impersonation_url:'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/'+email+':generateAccessToken'
}
const env={APP_ENV:'staging',GCP_WORKLOAD_IDENTITY_PROVIDER:provider,GCP_SERVICE_ACCOUNT_EMAIL:email,GOOGLE_APPLICATION_CREDENTIALS:'/var/lib/render/google-creds.json'}
test('Render keyless identity exchanges only for a Sheets-scoped service account and caches access token',async()=>{
 const seen=[]
 const request=async(url,options)=>{
  seen.push({url,options})
  if(url.includes('sts.googleapis.com'))return {ok:true,json:async()=>({access_token:'intermediate-token'})}
  if(url.includes('iamcredentials.googleapis.com'))return {ok:true,json:async()=>({accessToken:'sheets-token',expireTime:new Date(Date.now()+600000).toISOString()})}
  throw Error('Unexpected destination')
 }
 const read=path=>path===env.GOOGLE_APPLICATION_CREDENTIALS?JSON.stringify(config):'header.payload.signature'
 const token=renderOidcToken(env,request,read)
 assert.equal(await token(),'sheets-token')
 assert.equal(await token(),'sheets-token')
 assert.equal(seen.length,2)
 assert.equal(new URLSearchParams(seen[0].options.body).get('audience'),config.audience)
 assert.equal(JSON.parse(seen[1].options.body).scope[0],'https://www.googleapis.com/auth/spreadsheets')
 assert.ok(!JSON.stringify(seen).includes('PRIVATE KEY'))
})
test('Rejects mismatched projects and impersonation, never accepts a non-staging environment',()=>{
 const read=path=>path===env.GOOGLE_APPLICATION_CREDENTIALS?JSON.stringify(config):'header.payload.signature'
 assert.throws(()=>renderOidcToken({...env,APP_ENV:'production'},fetch,read))
 assert.throws(()=>renderOidcToken({...env,GCP_SERVICE_ACCOUNT_EMAIL:'someone-else@example.iam.gserviceaccount.com'},fetch,read))
 assert.throws(()=>renderOidcToken({...env,GCP_WORKLOAD_IDENTITY_PROVIDER:provider+'-other'},fetch,read))
})
test('Synthetic sheet adapter is locked to a single staging document and rejects empty credentials',()=>{
 assert.equal(authorized('18ZATt__e4Y9DwWyVi7BWn_4x7_MvETN-GSluoHAUqnU'),true)
 assert.equal(authorized('1V6MrugkTk-Wv-n-7zGUDEAm6ntseTYaDAa5eexqSDXE'),false)
 assert.throws(()=>google({APP_ENV:'staging',STAGING_SHEET_ID:'1V6MrugkTk-Wv-n-7zGUDEAm6ntseTYaDAa5eexqSDXE'}))
 assert.throws(()=>google({APP_ENV:'staging',STAGING_SHEET_ID:'18ZATt__e4Y9DwWyVi7BWn_4x7_MvETN-GSluoHAUqnU'}))
})
test('Synthetic sheet upsert is replay-safe and verifies Google readback',async()=>{
 const head=JSON.parse((await import('../integrations/headers.json',{with:{type:'json'}})).default?JSON.stringify((await import('../integrations/headers.json',{with:{type:'json'}})).default):'[]')
 let rows=[head]
 const client={read:async()=>structuredClone(rows),write:async(n,row)=>{rows[n-1]=structuredClone(row)}}
 const lead={id:'b5ad2a07-6794-45b9-81b5-66051678c8a9',parent_name:'Mira Demo',grade_interest:'Class 5',academic_session:'2027–28',lead_status:'New Enquiry',source_branch_or_env:'demo',consent_flag:true,language:'hi',created_at:'2026-12-24T06:00:00.000Z',preferred_contact_channel:'none',assigned_counsellor:null}
 assert.equal(sheetRow(lead).length,26)
 assert.equal(await sync(client,lead),'created')
 assert.equal(await sync(client,lead),'duplicate')
 assert.equal(rows.length,2)
 assert.equal(await sync(client,{...lead,lead_status:'Contacted'}),'updated')
 assert.equal(await sync(client,lead,true),'removed')
})
