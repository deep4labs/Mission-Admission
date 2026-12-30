import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {apply,slots,initial} from '../apps/api/flow.mjs'
import {prepareCalendarBooking,ensureCalendarEvent,eraseCalendarEvent,verifyCalendarEvent} from '../integrations/calendar-booking.mjs'
const req={id:randomUUID(),session_id:randomUUID(),request_id:randomUUID(),slot:'2026-12-31T10:00:00+05:30'}
const target='test-calendar-123456@group.calendar.google.com'
const config={mode:'synthetic-staging',approvedAppCreatedCalendar:true,calendarId:target,pinnedCalendarId:target,durationMinutes:30}
const booking=()=>prepareCalendarBooking(req,{id:req.id,slot:req.slot},config)
const err=status=>Object.assign(Error('fixture provider'),{status})
const mock=()=>{
 const events=new Map(),calls=[]
 return {events,calls,
  async get(cal,id){calls.push(['get',cal,id]);if(!events.has(id))throw err(404);return structuredClone(events.get(id))},
  async insert(cal,body,options){calls.push(['insert',cal,body.id,options]);if(events.has(body.id))throw err(409);events.set(body.id,{...structuredClone(body),status:'confirmed'});return {id:body.id}},
  async remove(cal,id,options){calls.push(['delete',cal,id,options]);events.delete(id)}
 }
}
test('mapping uses actual booked slot and stable exact event ID; no real details escape',()=>{
 const b=booking(),again=prepareCalendarBooking({...req,request_id:randomUUID(),slot:'2027-01-01T14:00:00+05:30'},{id:req.id,slot:'2026-12-31T04:30:00.000Z',existing:true},config)
 assert.equal(b.eventId,again.eventId)
 assert.match(b.eventId,/^[a-v0-9]{5,1024}$/)
 assert.equal(b.calendarId,target)
 assert.deepEqual(b.body.attendees,[])
 assert.deepEqual(b.body.reminders,{useDefault:false,overrides:[]})
 assert.equal(b.body.visibility,'private')
 assert.equal(b.body.transparency,'transparent')
 assert.equal(b.sendUpdates,'none')
 assert.doesNotMatch(JSON.stringify(b.body),new RegExp(req.id))
 assert.equal(b.body.start.dateTime,'2026-12-31T04:30:00.000Z')
 assert.equal(b.body.end.dateTime,'2026-12-31T05:00:00.000Z')
})
test('fails closed without proven synthetic scope, pinned target or authoritative booking',()=>{
 for(const bad of [{...config,mode:'production'},{...config,approvedAppCreatedCalendar:false},{...config,calendarId:'primary'},{...config,calendarId:'other-calendar@group.calendar.google.com'},{...config,durationMinutes:0}]){
  assert.throws(()=>prepareCalendarBooking(req,{id:req.id,slot:req.slot},bad),/Dedicated/)
 }
 for(const bad of [{slot:req.slot},{id:randomUUID(),slot:req.slot},{id:req.id,slot:'bad'},{id:req.id,slot:'2027-01-01T14:00:00+05:30'}]){
  assert.throws(()=>prepareCalendarBooking(req,bad,config),/Unconfirmed/)
 }
})
test('new + fresh-request replay causes exactly one insert and exact readback',async()=>{
 const p=mock(),b=booking()
 assert.deepEqual(await ensureCalendarEvent(p,b),{eventId:b.eventId,existing:false})
 assert.deepEqual(await ensureCalendarEvent(p,b),{eventId:b.eventId,existing:true})
 assert.equal(p.calls.filter(c=>c[0]==='insert').length,1)
 assert.equal(p.events.size,1)
 assert.deepEqual(p.calls.find(c=>c[0]==='insert')[3],{sendUpdates:'none'})
})
test('ambiguous insert response and conflict retry read back stable event without duplication',async()=>{
 for(const failure of [err(409),err(429),err(503),Object.assign(Error('timeout'),{ambiguous:true})]){
  const p=mock(),b=booking(),insert=p.insert.bind(p)
  p.insert=async(...args)=>{await insert(...args);throw failure}
  assert.deepEqual(await ensureCalendarEvent(p,b,{wait:async()=>{}}),{eventId:b.eventId,existing:true})
  assert.equal(p.calls.filter(c=>c[0]==='insert').length,1)
  assert.equal(p.events.size,1)
 }
})
test('no mistaken duplicate update/delete when event ID collides with wrong content',async()=>{
 const p=mock(),b=booking()
 p.events.set(b.eventId,{...structuredClone(b.body),summary:'unrelated'})
 await assert.rejects(ensureCalendarEvent(p,b),/conflict/)
 await assert.rejects(eraseCalendarEvent(p,b),/conflict/)
 assert.equal(p.calls.some(c=>c[0]==='insert'||c[0]==='delete'),false)
})
test('readback rejects added attendee/default reminder and writes must independently verify',async()=>{
 const b=booking()
 for(const changed of [{...b.body,status:'confirmed',attendees:[{email:'test@example.invalid'}]},{...b.body,status:'confirmed',reminders:{useDefault:true}}]){
  assert.throws(()=>verifyCalendarEvent(b,changed),/conflict/)
 }
 const p=mock(),insert=p.insert.bind(p)
 p.insert=async(...args)=>{await insert(...args);p.events.get(b.eventId).reminders={useDefault:true}}
 await assert.rejects(ensureCalendarEvent(p,b),/conflict/)
})
test('exact cleanup is idempotent and leaves neighboring events unchanged',async()=>{
 const p=mock(),b=booking()
 await ensureCalendarEvent(p,b)
 p.events.set('other',{summary:'unrelated'})
 assert.deepEqual(await eraseCalendarEvent(p,b),{absent:true})
 assert.deepEqual(await eraseCalendarEvent(p,b),{absent:true})
 assert.equal(p.calls.filter(c=>c[0]==='delete').length,1)
 assert.equal(p.events.size,1)
 assert.equal(p.events.get('other').summary,'unrelated')
})
test('actual booking model includes authoritative lead ID for new and already-booked response',()=>{
 const db=initial(),now=Date.parse('2026-12-30T12:00:00Z'),session_id=randomUUID()
 const lead=apply(db,'intake',{parent:'Mira Demo',grade:'Class 6',session:'2027–28',language:'hi',channel:'none',intent:'enquiry',consent:true,session_id},now)
 const slot=slots(db,now)[0]
 const first=apply(db,'book',{id:lead.id,session_id,slot},now)
 const replay=apply(db,'book',{id:lead.id,session_id,slot:slots(db,now)[1]},now)
 assert.equal(first.id,lead.id)
 assert.deepEqual(replay,{id:lead.id,slot:first.slot,existing:true})
 assert.equal(db.leads.filter(l=>l.slot).length,1)
 const b=prepareCalendarBooking({id:lead.id,session_id,request_id:randomUUID(),slot},first,config)
 assert.equal(prepareCalendarBooking({id:lead.id,session_id,request_id:randomUUID(),slot:'2027-01-01T14:00:00+05:30'},replay,config).eventId,b.eventId)
})

test('malformed GET response is never interpreted as Calendar absence',async()=>{
 const p=mock(),b=booking()
 p.get=async()=>undefined
 await assert.rejects(ensureCalendarEvent(p,b),/conflict/)
 assert.equal(p.calls.some(c=>c[0]==='insert'),false)
})
test('cancelled exact event readback is idempotently absent for cleanup, not treated as a live booking',async()=>{
 const p=mock(),b=booking()
 p.events.set(b.eventId,{id:b.eventId,status:'cancelled'})
 assert.deepEqual(await eraseCalendarEvent(p,b),{absent:true})
 await assert.rejects(ensureCalendarEvent(p,b),/conflict/)
 assert.equal(p.calls.some(c=>c[0]==='delete'||c[0]==='insert'),false)
})
