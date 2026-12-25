import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {build} from '../apps/api/server.mjs'

const staffToken='fictional-staff-token-please-never-use-in-production'
const guardianSession='a12b3c4d-1234-4234-9234-a12b3c4d1234'
const uuid=()=>crypto.randomUUID()

test('HTTP guardian escalation and authenticated staff inbox lifecycle end-to-end',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'mission-escalation-'))
 const server=build({APP_ENV:'staging',STATE_FILE:join(dir,'state.json'),ADMIN_TOKEN:staffToken})
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const base='http://127.0.0.1:'+server.address().port
 const call=async(op,data={},token='')=>{
  const response=await fetch(base+'/api/'+op,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({session_id:guardianSession,request_id:uuid(),...data})})
  return {status:response.status,body:await response.json()}
 }
 try{
  const intake=await call('intake',{parent:'Mira Demo',grade:'Class 5',session:'2026-27',language:'hi',channel:'phone',intent:'counsellor',consent:true})
  assert.equal(intake.status,200)
  const requested=await call('request-escalation',{id:intake.body.id,requestType:'human',consent:true})
  assert.equal(requested.status,200);assert.equal(requested.body.status,'pending')
  const denied=await call('report')
  assert.equal(denied.status,401,'staff inbox must reject unauthenticated access')
  const report=await call('report',{},staffToken)
  assert.equal(report.status,200);assert.equal(report.body.escalations[0].status,'pending')
  const assign=await call('escalations-assign',{escalationId:requested.body.id,assignedTo:'Anita',staffName:'Staff'},staffToken)
  assert.equal(assign.body.status,'assigned')
  const accepted=await call('escalations-accept',{escalationId:requested.body.id,staffName:'Anita'},staffToken)
  assert.equal(accepted.body.status,'accepted')
  await call('escalations-note',{escalationId:requested.body.id,note:'Fictional summary checked',staffName:'Anita'},staffToken)
  const resolved=await call('escalations-resolve',{escalationId:requested.body.id,resolution:'Synthetic request completed',staffName:'Anita'},staffToken)
  assert.equal(resolved.body.status,'resolved')
  const final=await call('report',{},staffToken)
  assert.equal(final.body.escalations[0].status,'resolved')
  assert.equal(final.body.escalations[0].notes.length,1)
  assert.equal(final.body.escalations[0].history.length,5)
 }finally{
  await new Promise(resolve=>server.close(resolve))
  await rm(dir,{recursive:true,force:true})
 }
})
