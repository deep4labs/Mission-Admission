import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {apply,slots,initial} from '../apps/api/flow.mjs'
import {prepareCalendarBooking,ensureCalendarEvent,eraseCalendarEvent,verifyCalendarEvent,prepareCalendarLifecycle,applyCalendarLifecycle} from '../integrations/calendar-booking.mjs'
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


const lifecycleFixture=()=>{
 const db=initial(),now=Date.parse('2026-12-30T12:00:00Z'),session_id=randomUUID()
 const {id}=apply(db,'intake',{parent:'Tara Demo',grade:'Class 6',session:'2027–28',language:'hi',channel:'none',intent:'enquiry',consent:true,session_id},now)
 const [first,second]=slots(db,now)
 const request=(action,fields)=>({id,session_id,request_id:randomUUID(),qa_visit_action:action,...fields})
 const run=r=>apply(db,'qa-visit',r,now)
 const book=request('book',{slot:first}),move=request('reschedule',{expected_slot:first,slot:second}),cancel=request('cancel',{expected_slot:second})
 return {db,now,request,run,book,move,cancel,first,second}
}
const conditionalProvider=()=>{
 const p=mock(),oldInsert=p.insert.bind(p),oldRemove=p.remove.bind(p)
 p.insert=async(cal,body,options)=>{const result=await oldInsert(cal,body,options);p.events.get(body.id).etag='"1"';return result}
 p.patch=async(cal,id,body,options)=>{
  p.calls.push(['patch',cal,id,options])
  const event=p.events.get(id)
  if(!event)throw err(404)
  if(event.etag!==options.ifMatch)throw err(412)
  p.events.set(id,{...event,...structuredClone(body),etag:'"2"'})
 }
 p.remove=async(cal,id,options)=>{
  if(p.events.get(id)?.etag!==options.ifMatch)throw err(412)
  return oldRemove(cal,id,options)
 }
 return p
}
test('QA lifecycle model: exact owner, no-contact, booking generation, reschedule, cancel and stale guards',()=>{
 const f=lifecycleFixture(),a=f.run(f.book)
 assert.equal(a.qaVisit.revision,1)
 assert.equal(f.run({...f.book,request_id:randomUUID()}).existing,true)
 assert.throws(()=>f.run({...f.move,session_id:randomUUID()}),{code:404})
 const b=f.run(f.move)
 assert.equal(b.qaVisit.generation,a.qaVisit.generation)
 assert.equal(b.qaVisit.revision,2)
 assert.equal(f.run({...f.move,request_id:randomUUID()}).existing,true)
 assert.throws(()=>f.run({...f.cancel,expected_slot:f.first}),{code:409})
 const c=f.run(f.cancel)
 assert.equal(c.slot,null)
 assert.equal(c.qaVisit.revision,3)
 assert.equal(f.run({...f.cancel,request_id:randomUUID()}).existing,true)
 const d=f.run(f.book)
 assert.notEqual(d.qaVisit.generation,a.qaVisit.generation)
 assert.equal(f.db.leads[0].slot,f.first)
 f.db.leads[0].preferred_contact_channel='email'
 assert.throws(()=>f.run(f.move),{code:403})
})
test('Calendar lifecycle uses one exact event per generation; conditional move and cancellation read back, no unrelated writes',async()=>{
 const f=lifecycleFixture(),p=conditionalProvider()
 const a=prepareCalendarLifecycle(f.book,f.run(f.book),config)
 p.events.set('unrelated',{summary:'unrelated'})
 assert.equal((await applyCalendarLifecycle(p,a)).existing,false)
 assert.equal((await applyCalendarLifecycle(p,a)).existing,true)
 const b=prepareCalendarLifecycle(f.move,f.run(f.move),config)
 assert.equal(a.eventId,b.eventId)
 assert.equal((await applyCalendarLifecycle(p,b,{wait:async()=>{}})).existing,false)
 assert.equal((await applyCalendarLifecycle(p,b)).existing,true)
 assert.equal(p.events.size,2)
 assert.equal(p.events.get(b.eventId).start.dateTime,new Date(f.second).toISOString())
 const c=prepareCalendarLifecycle(f.cancel,f.run(f.cancel),config)
 assert.equal(c.eventId,a.eventId)
 assert.deepEqual(await applyCalendarLifecycle(p,c),{eventId:c.eventId,absent:true})
 assert.deepEqual(await applyCalendarLifecycle(p,c),{eventId:c.eventId,absent:true})
 assert.equal(p.calls.filter(x=>x[0]==='insert').length,1)
 assert.equal(p.calls.filter(x=>x[0]==='patch').length,1)
 assert.equal(p.calls.filter(x=>x[0]==='delete').length,1)
 assert.deepEqual(p.calls.find(x=>x[0]==='patch')[3],{sendUpdates:'none',ifMatch:'"1"'})
 assert.deepEqual(p.calls.find(x=>x[0]==='delete')[3],{sendUpdates:'none',ifMatch:'"2"'})
 assert.deepEqual([...p.events.keys()],['unrelated'])
 const reopened=prepareCalendarLifecycle(f.book,f.run(f.book),config)
 assert.notEqual(reopened.eventId,a.eventId)
})
test('Calendar lifecycle fails closed for mismatched target, slot, stale/colliding event or absent ETag',async()=>{
 const f=lifecycleFixture(),p=conditionalProvider(),initial=f.run(f.book)
 assert.throws(()=>prepareCalendarLifecycle(f.book,initial,{...config,calendarId:'primary'}),/Dedicated/)
 const a=prepareCalendarLifecycle(f.book,initial,config);await applyCalendarLifecycle(p,a)
 const m=f.run(f.move),b=prepareCalendarLifecycle(f.move,m,config)
 assert.throws(()=>prepareCalendarLifecycle({...f.move,expected_slot:f.second},m,config),/Unconfirmed/)
 p.events.get(a.eventId).etag=undefined
 await assert.rejects(applyCalendarLifecycle(p,b),/conditional/)
 p.events.get(a.eventId).etag='"1"'
 p.events.get(a.eventId).summary='unrelated'
 await assert.rejects(applyCalendarLifecycle(p,b),/conflict/)
 assert.equal(p.calls.some(c=>c[0]==='patch'||c[0]==='delete'),false)
})
test('Calendar lifecycle tolerates lost conditional response without duplicate patch/remove',async()=>{
 const f=lifecycleFixture(),p=conditionalProvider()
 const a=prepareCalendarLifecycle(f.book,f.run(f.book),config);await applyCalendarLifecycle(p,a)
 const b=prepareCalendarLifecycle(f.move,f.run(f.move),config)
 const patch=p.patch.bind(p);p.patch=async(...args)=>{await patch(...args);throw Object.assign(Error('ambiguous'),{ambiguous:true})}
 assert.equal((await applyCalendarLifecycle(p,b)).existing,false)
 const c=prepareCalendarLifecycle(f.cancel,f.run(f.cancel),config)
 const remove=p.remove.bind(p);p.remove=async(...args)=>{await remove(...args);throw Object.assign(Error('ambiguous'),{ambiguous:true})}
 assert.equal((await applyCalendarLifecycle(p,c)).absent,true)
 assert.equal(p.calls.filter(c=>c[0]==='patch').length,1)
 assert.equal(p.calls.filter(c=>c[0]==='delete').length,1)
})
