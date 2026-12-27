import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {build} from '../apps/api/server.mjs'
import headers from '../integrations/headers.json' with {type:'json'}

test('staging intake mirrors one synthetic lead to Sheets and prevents duplicate rows',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'mission-sheets-')),path=join(dir,'crm.sqlite')
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}})
 const sheetId='18ZATt__e4Y9DwWyVi7BWn_4x7_MvETN-GSluoHAUqnU'
 const email='mission-school-stage@example-project.iam.gserviceaccount.com'
 const adminToken=randomUUID()
 const env={APP_ENV:'staging',ADMIN_TOKEN:adminToken,STAGING_DB:path,STAGING_SHEET_ID:sheetId,STAGING_GOOGLE_ACCOUNT:JSON.stringify({type:'service_account',client_email:email,private_key:privateKey})}
 let rows=[headers],offline=false
 const original=globalThis.fetch
 globalThis.fetch=async(url,options={})=>{
  const target=String(url)
  if(target==='https://oauth2.googleapis.com/token'){
   const assertion=new URLSearchParams(options.body).get('assertion')
   const claims=JSON.parse(Buffer.from(assertion.split('.')[1],'base64url'))
   assert.equal(claims.iss,email)
   assert.equal(claims.scope,'https://www.googleapis.com/auth/spreadsheets')
   return {ok:true,json:async()=>({access_token:'mock-staging-token'})}
  }
  assert.ok(target.startsWith('https://sheets.googleapis.com/v4/spreadsheets/'+sheetId+'/'))
  assert.equal(options.headers.authorization,'Bearer mock-staging-token')
  if(options.method==='PUT'){
   if(offline)throw Error('network unavailable')
   const match=/Admission_Leads!A(\d+):Z\d+/.exec(target)
   rows[Number(match[1])-1]=JSON.parse(options.body).values[0]
   return {ok:true,json:async()=>({})}
  }
  return {ok:true,json:async()=>({values:structuredClone(rows)})}
 }
 const server=build(env)
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(async()=>{globalThis.fetch=original;await new Promise(resolve=>server.close(resolve));rmSync(dir,{recursive:true,force:true})})
 const base='http://127.0.0.1:'+server.address().port
 const options=await original(base+'/api/options')
 const cookie=options.headers.get('set-cookie').split(';')[0]
 const session_id=randomUUID()
 async function intake(){
  const response=await original(base+'/api/intake',{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify({session_id,request_id:randomUUID(),parent:'Mira Demo',grade:'Class 5',intent:'enquiry',session:'2027–28',language:'hi',consent:true,channel:'none'})})
  assert.equal(response.status,200)
  return response.json()
 }
 const first=await intake()
 assert.equal(first.duplicate,false)
 assert.equal(rows.length,2)
 assert.equal(rows[1][1],'demo-'+first.id)
 const second=await intake()
 assert.equal(second.duplicate,true)
 assert.equal(second.id,first.id)
 assert.equal(rows.length,2)
 assert.equal(rows.filter(row=>row[1]==='demo-'+first.id).length,1)
 const {slots}=await options.json()
 async function post(op,b={}){
  const response=await original(base+'/api/'+op,{method:'POST',headers:{cookie,'Content-Type':'application/json',...(['report','retry'].includes(op)?{Authorization:'Bearer '+adminToken}:{})},body:JSON.stringify({session_id,request_id:randomUUID(),id:first.id,...b})})
  assert.equal(response.status,200)
  return response.json()
 }
 await post('handoff',{owner:'Anita'})
 await post('book',{slot:slots[0]})
 assert.equal(rows[1][8],true)
 assert.equal(rows[1][9],new Date(slots[0]).toISOString())
 assert.equal(rows[1][11],true)
 assert.equal((await intake()).slot,slots[0])
 assert.equal(rows.length,2)
 offline=true
 assert.equal((await post('erase')).pendingDeletes,1)
 const report=await post('report')
 assert.equal(report.crmRows,0)
 assert.equal(report.leads.length,0)
 assert.equal(report.errors[0].reason,'Google Sheets deletion pending')
 async function replay(){
  const response=await original(base+'/api/intake',{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify({session_id,request_id:randomUUID(),parent:'Mira Demo',grade:'Class 5',intent:'enquiry',session:'2027–28',language:'hi',consent:true,channel:'none'})})
  assert.equal(response.status,409)
  assert.equal((await post('report')).leads.length,0)
 }
 await replay()
 offline=false
 assert.equal((await post('retry')).count,1)
 await replay()
 assert.equal(rows.length,2)
 assert.equal(rows[1].every(cell=>cell===''),true)
 assert.equal((await post('retry')).count,0)
})
