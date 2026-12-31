// Detached staging-only WF05 Calendar contract. Not invoked until a dedicated
// OAuth scope and an independently verified app-created secondary calendar exist.
// No provider API calls occur here unless a caller explicitly supplies one.
import {createHash} from 'node:crypto'
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x)
const secondary=x=>typeof x==='string'&&/^[a-z0-9_-]{8,250}@group\.calendar\.google\.com$/i.test(x)
const sameTime=(x,y)=>typeof x==='string'&&typeof y==='string'&&Number.isFinite(Date.parse(x))&&Date.parse(x)===Date.parse(y)
const slot=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(x)&&Number.isFinite(Date.parse(x))
const fail=message=>{throw Error(message)}
const absent=e=>e?.status===404||e?.status===410
const transient=e=>e?.status===409||e?.status===429||e?.status>=500&&e?.status<=599||e?.ambiguous===true

export function prepareCalendarBooking(request,booked,config){
 if(config?.mode!=='synthetic-staging'||config?.approvedAppCreatedCalendar!==true
   ||!secondary(config?.calendarId)||config.calendarId!==config.pinnedCalendarId
   ||!Number.isInteger(config?.durationMinutes)||config.durationMinutes<1||config.durationMinutes>120)
   fail('Dedicated pinned synthetic Calendar target unavailable')
 // Only the staging API's confirmed lead + actual booked slot may drive a
 // calendar event. Repeated booking uses the persisted slot, not a new input slot.
 if(!uuid(request?.id)||!uuid(request?.request_id)||!uuid(request?.session_id)
   ||!uuid(booked?.id)||booked.id!==request.id||!slot(booked.slot)
   ||(booked.existing!==undefined&&booked.existing!==true&&booked.existing!==false)
   ||(booked.existing!==true&&(!slot(request.slot)||!sameTime(request.slot,booked.slot))))
   fail('Unconfirmed internal visit')
 const start=new Date(booked.slot).toISOString()
 const id='aarohi'+createHash('sha256').update('synthetic-staging-wf05:'+booked.id.toLowerCase()+':'+start).digest('hex')
 const end=new Date(Date.parse(start)+config.durationMinutes*60000).toISOString()
 const body={
  id,summary:'[QA] Aarohi synthetic visit',
  description:'Synthetic staging test only; no actual school visit or attendees.',
  start:{dateTime:start,timeZone:'Asia/Kolkata'},end:{dateTime:end,timeZone:'Asia/Kolkata'},
  visibility:'private',transparency:'transparent',attendees:[],
  reminders:{useDefault:false,overrides:[]},
  extendedProperties:{private:{aarohiQaBooking:id}}
 }
 return {calendarId:config.pinnedCalendarId,eventId:id,sendUpdates:'none',body}
}
export function verifyCalendarEvent(booking,event){
 if(!event||event.id!==booking.eventId||event.status!=='confirmed'||event.summary!==booking.body.summary||
  event.description!==booking.body.description||event.visibility!=='private'||event.transparency!=='transparent'||
  !sameTime(event.start?.dateTime,booking.body.start.dateTime)||!sameTime(event.end?.dateTime,booking.body.end.dateTime)||
  event.extendedProperties?.private?.aarohiQaBooking!==booking.eventId||
  (event.attendees?.length||0)!==0||event.reminders?.useDefault!==false||(event.reminders?.overrides?.length||0)!==0)
   fail('Calendar event conflict or unconfirmed event readback')
 return true
}
// The adapter passed by a future authorized workflow is constrained to the
// pinned target. Never update an unrelated event to resolve a conflict.
export async function ensureCalendarEvent(provider,booking,{wait=attempt=>new Promise(resolve=>setTimeout(resolve,500*2**attempt))}={}){
 for(let attempt=0;attempt<3;attempt++){
  let found,missing=false
  try{found=await provider.get(booking.calendarId,booking.eventId)}
  catch(e){if(absent(e))missing=true;else{if(transient(e)&&attempt<2){await wait(attempt);continue}throw e}}
  if(!missing){verifyCalendarEvent(booking,found);return {eventId:booking.eventId,existing:true}}
  try{
   await provider.insert(booking.calendarId,booking.body,{sendUpdates:booking.sendUpdates})
   // Explicit readback, including the security fields; no success claim from
   // a write response alone.
   const event=await provider.get(booking.calendarId,booking.eventId)
   verifyCalendarEvent(booking,event)
   return {eventId:booking.eventId,existing:false}
  }catch(e){
   if((transient(e)||absent(e))&&attempt<2){await wait(attempt);continue}
   throw e
  }
 }
 fail('Calendar booking not confirmed')
}
// Test cleanup must read the exact QA marker before deleting. Never delete
// anything with a reused/colliding ID or an unapproved destination.
export async function eraseCalendarEvent(provider,booking){
 let event
 try{event=await provider.get(booking.calendarId,booking.eventId)}
 catch(e){if(absent(e))return {absent:true};throw e}
 if(event?.id===booking.eventId&&event.status==='cancelled')return {absent:true}
 verifyCalendarEvent(booking,event)
 try{await provider.remove(booking.calendarId,booking.eventId,{sendUpdates:'none'})}
 catch(e){if(!absent(e)&&!transient(e))throw e}
 try{
  const after=await provider.get(booking.calendarId,booking.eventId)
  if(after?.id===booking.eventId&&after.status==='cancelled')return {absent:true}
 }catch(e){if(absent(e))return {absent:true};throw e}
 fail('Exact Calendar event deletion unconfirmed')
}


// QA lifecycle events keep one provider event ID for a generation, even when
// the authoritative visit slot changes. A new booking after cancellation gets
// a fresh generation; a cancelled Google event ID is never recycled.
export function prepareCalendarLifecycle(request,confirmed,config){
 const q=confirmed?.qaVisit
 if(!uuid(q?.generation)||!Number.isInteger(q?.revision)||q.revision<1||
    q.action!==request?.qa_visit_action||!['book','reschedule','cancel'].includes(q.action)||
    confirmed.id!==request.id||!uuid(request.id)||!uuid(request.session_id)||!uuid(request.request_id))
  fail('Unconfirmed QA visit lifecycle')
 if(q.action==='book'){
  if(!slot(q.slot)||q.previousSlot!==null||!sameTime(q.slot,confirmed.slot)||!sameTime(request.slot,q.slot))fail('Unconfirmed QA booking')
 }else{
  if(!slot(q.previousSlot)||!sameTime(request.expected_slot,q.previousSlot)||
    (q.action==='cancel'?(q.slot!==null||confirmed.slot!==null||Object.hasOwn(request,'slot')):
       (!slot(q.slot)||!sameTime(q.slot,confirmed.slot)||!sameTime(q.slot,request.slot)||sameTime(q.slot,q.previousSlot))))
   fail('Unconfirmed QA visit transition')
 }
 // Reuse the pinned target verification and security-only event body.
 const mapped=date=>prepareCalendarBooking({...request,slot:date},{id:confirmed.id,slot:date},config)
 const id='aarohiq'+createHash('sha256').update('synthetic-staging-wf05-lifecycle:'+confirmed.id.toLowerCase()+':'+q.generation.toLowerCase()).digest('hex')
 const exact=date=>{
  const b=mapped(date); b.eventId=id;b.body.id=id;b.body.extendedProperties.private.aarohiQaBooking=id;return b
 }
 return {action:q.action,eventId:id,revision:q.revision,desired:q.slot===null?null:exact(q.slot),previous:q.previousSlot===null?null:exact(q.previousSlot)}
}
const verified=(b,e)=>{try{verifyCalendarEvent(b,e);return true}catch{return false}}
const exactEtag=e=>typeof e?.etag==='string'&&e.etag.length>0&&e.etag.length<=512

// The provider contract uses a pinned calendar; mutable operations must send
// If-Match from independently verified readback, and never patch/delete a
// mismatched event. A response alone is not success.
export async function applyCalendarLifecycle(provider,transition,{wait=attempt=>new Promise(resolve=>setTimeout(resolve,500*2**attempt))}={}){
 if(transition.action==='book')return ensureCalendarEvent(provider,transition.desired,{wait})
 const before=transition.previous,after=transition.desired
 if(!before||!['reschedule','cancel'].includes(transition.action)||
    (transition.action==='reschedule'&&(!after||after.eventId!==before.eventId||after.calendarId!==before.calendarId))||
    (transition.action==='cancel'&&after!==null))fail('Unconfirmed QA visit transition')
 for(let attempt=0;attempt<3;attempt++){
  let event
  try{event=await provider.get(before.calendarId,before.eventId)}
  catch(e){
   if(absent(e)&&transition.action==='cancel')return {eventId:before.eventId,absent:true}
   if(transient(e)&&attempt<2){await wait(attempt);continue}throw e
  }
  if(transition.action==='cancel'&&event?.id===before.eventId&&event.status==='cancelled')return {eventId:before.eventId,absent:true}
  if(after&&verified(after,event))return {eventId:after.eventId,existing:true}
  verifyCalendarEvent(before,event)
  if(!exactEtag(event))fail('Calendar conditional mutation unavailable')
  try{
   if(after){const {id,...patch}=after.body;await provider.patch(before.calendarId,before.eventId,patch,{sendUpdates:'none',ifMatch:event.etag})}
   else await provider.remove(before.calendarId,before.eventId,{sendUpdates:'none',ifMatch:event.etag})
  }catch(e){
   // Precondition failure, lost response or transient provider error: read
   // back again. A changed unrelated event will fail the exact guard.
   if(!(e?.status===412||transient(e)||absent(e)))throw e
  }
  try{
   const readback=await provider.get(before.calendarId,before.eventId)
   if(after&&verified(after,readback))return {eventId:after.eventId,existing:false}
   if(!after&&readback?.id===before.eventId&&readback.status==='cancelled')return {eventId:before.eventId,absent:true}
   if(!verified(before,readback))fail('Calendar event conflict or unconfirmed event readback')
  }catch(e){
   if(!after&&absent(e))return {eventId:before.eventId,absent:true}
   if(!(absent(e)||transient(e)))throw e
  }
  if(attempt<2)await wait(attempt)
 }
 fail('QA Calendar lifecycle mutation unconfirmed')
}
