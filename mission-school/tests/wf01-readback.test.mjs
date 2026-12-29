import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {verifyWF01Readback,verifyStagingWF01} from '../integrations/verify-wf01-readback.mjs'
import {sheetRow} from '../integrations/google.mjs'
import headers from '../integrations/headers.json' with {type:'json'}

const lead={id:randomUUID(),parent_name:'Mira Demo',grade_interest:'Class 5',academic_session:'2027–28',
 lead_status:'New Enquiry',source_branch_or_env:'demo',consent_flag:true,language:'hi',
 created_at:new Date().toISOString(),preferred_contact_channel:'none',assigned_counsellor:null,slot:null}
const row=sheetRow(lead)

test('exact synthetic lead readback independently checks primary and mirror with no writes',async()=>{
 const dependencies={readLead:async id=>{assert.equal(id,lead.id);return [lead]},readSheet:async()=>[headers,row]}
 assert.deepEqual(await verifyWF01Readback(lead.id,dependencies),{postgres:'PASS',sheets:'PASS',duplicateRows:0})
 assert.deepEqual(await verifyWF01Readback(lead.id,{...dependencies,readSheet:async()=>[headers,row,['unrelated','demo-'+randomUUID()]]}),{postgres:'PASS',sheets:'PASS',duplicateRows:0})
})
test('readback rejects missing/duplicate or stale rows, wrong schema, mismatched primary and non-synthetic input',async()=>{
 const deps={readLead:async()=>[lead],readSheet:async()=>[headers,row]}
 for(const readSheet of [async()=>[headers],async()=>[headers,row,row],async()=>[['bad schema'],row],async()=>[headers,row.map((v,i)=>i===13?'Contacted':v)]])
  await assert.rejects(verifyWF01Readback(lead.id,{...deps,readSheet}),/Sheets/)
 for(const readLead of [async()=>[],async()=>[lead,lead],async()=>[{...lead,id:randomUUID()}]])
  await assert.rejects(verifyWF01Readback(lead.id,{...deps,readLead}),/PostgreSQL/)
 await assert.rejects(verifyWF01Readback(lead.id,{...deps,readLead:async()=>[{...lead,source_branch_or_env:'production'}]}),/Synthetic staging only/)
})
test('live readback refuses missing UUID, database, and production before connecting',async()=>{
 await assert.rejects(verifyWF01Readback('invalid',{}),/UUID required/)
 await assert.rejects(verifyStagingWF01({APP_ENV:'production',MISSION_DATABASE_URL:'never-connect'},lead.id),/Dedicated staging/)
 await assert.rejects(verifyStagingWF01({APP_ENV:'staging'},lead.id),/Dedicated staging/)
})
