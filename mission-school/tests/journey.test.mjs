import test from 'node:test'
import assert from 'node:assert/strict'
import {initial,apply,slots} from '../apps/api/flow.mjs'
import {counsel} from '../packages/school-knowledge/demo.mjs'
test('repeat enquiry does not rebook, override assignment or duplicate alerts',()=>{
 const db=initial(),b={session_id:crypto.randomUUID(),parent:'Mira Demo',grade:'Class 5',intent:'visit',session:'2027–28',language:'hi',consent:true,channel:'none'}
 const {id}=apply(db,'intake',b)
 const [first,second]=slots(db,Date.now())
 apply(db,'handoff',{id,owner:'Ravi'})
 apply(db,'book',{id,slot:first})
 apply(db,'handoff',{id,owner:'Ravi'})
 assert.equal(apply(db,'book',{id,slot:second}).slot,first)
 assert.equal(apply(db,'intake',b).owner,'Ravi')
 assert.equal(db.events.filter(e=>e.type.includes('staff alert')).length,1)
})
test('Hindi numerals and session continuity',()=>{
 const result=counsel(['कक्षा ५','२०२८','फीस'].map(text=>({role:'user',text})),'hi')
 assert.equal(result.grade,'Class 5')
 assert.equal(result.session,'2028–29')
 assert.match(result.reply,/सत्यापित नहीं/)
})
