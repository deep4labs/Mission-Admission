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
