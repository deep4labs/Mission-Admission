import test from 'node:test'
import assert from 'node:assert/strict'
import {initial,apply} from '../apps/api/flow.mjs'

const session='a12b3c4d-1234-4234-9234-a12b3c4d1234'
const now=Date.parse('2026-12-25T10:00:00.000Z')
function lead(db,{channel='phone',intent='counsellor',fail=false}={}){
 const saved=apply(db,'intake',{session_id:session,request_id:'req-intake',parent:'Mira Demo',grade:'Class 5',session:'2027–28',language:'hi',channel,intent,complaintCategory:intent==='complaint'?'safety':undefined,consent:true,fail},now)
 return saved.id
}
function request(db,id,requestType='human',extra={}){
 return apply(db,'request-escalation',{session_id:session,id,requestType,consent:true,...extra},now+1000)
}

test('guardian request creates pending escalation only after consent and existing lead',()=>{
 const db=initial(),id=lead(db)
 const result=request(db,id)
 assert.equal(result.status,'pending')
 assert.equal(db.escalations.length,1)
 assert.equal(db.escalations[0].assignedTo,null)
 assert.equal(db.escalations[0].history[0].status,'pending')
 assert.equal(db.escalations[0].summary,'Class 5 · counsellor · 2027–28 · human')
})
test('callback requires contact opt-in and a future time within retention',()=>{
 const db=initial(),id=lead(db,{channel:'none'})
 assert.throws(()=>request(db,id,'callback',{callbackAt:new Date(now+3600000).toISOString()}),/Contact consent/)
 const db2=initial(),id2=lead(db2)
 const result=request(db2,id2,'callback',{callbackAt:new Date(now+3600000).toISOString()})
 assert.equal(result.status,'pending')
 assert.equal(result.callbackAt,new Date(now+3600000).toISOString())
})
test('staff assignment, acceptance, notes, priority and resolution are audited',()=>{
 const db=initial(),id=lead(db),created=request(db,id)
 const assigned=apply(db,'escalations-assign',{escalationId:created.id,assignedTo:'Anita',staffName:'Staff'},now+60000)
 assert.equal(assigned.status,'assigned')
 assert.equal(assigned.responseMinutes,1)
 assert.equal(apply(db,'escalations-accept',{escalationId:created.id,staffName:'Anita'},now+120000).status,'accepted')
 apply(db,'escalations-note',{escalationId:created.id,note:'Synthetic notes reviewed',staffName:'Anita'},now+130000)
 apply(db,'escalations-priority',{escalationId:created.id,priority:'Urgent',staffName:'Anita'},now+140000)
 assert.equal(apply(db,'escalations-resolve',{escalationId:created.id,resolution:'Demo request resolved',staffName:'Anita'},now+180000).status,'resolved')
 const item=db.escalations[0]
 assert.equal(item.priority,'Urgent')
 assert.equal(item.notes.length,1)
 assert.equal(item.history.length,6)
 assert.ok(item.resolvedAt)
})
test('opt-out blocks callback; CRM timeout does not fake delivery or assignment',()=>{
 const opted=initial(),optedId=lead(opted)
 apply(opted,'optout',{session_id:session,id:optedId},now+500)
 assert.throws(()=>request(opted,optedId,'callback',{callbackAt:new Date(now+3600000).toISOString()}),/Contact consent/)
 const db=initial(),id=lead(db,{fail:true}),item=request(db,id,'human')
 assert.equal(item.status,'pending')
 assert.equal(db.escalations[0].assignedTo,null)
 assert.ok(db.errors.some(e=>e.id===id&&e.reason==='Simulated CRM timeout'))
})
test('retention erase removes escalation history with its guardian record',()=>{
 const db=initial(),id=lead(db),item=request(db,id)
 apply(db,'erase',{session_id:session},now+2000)
 assert.equal(db.escalations.length,0)
 assert.equal(db.leads.length,0)
})
