import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {randomUUID} from 'node:crypto'
import {createWf05CalendarPatch} from '../integrations/wf05-calendar-n8n.mjs'
import {prepareCalendarLifecycle} from '../integrations/calendar-booking.mjs'

const source=readFileSync(new URL('../integrations/calendar-booking.mjs',import.meta.url),'utf8')
const target='synthetic-calendar-229930@group.calendar.google.com'
const config={calendarId:target,pinnedCalendarId:target,credentialId:'existing-staging-fixture',credentialName:'Synthetic calendar OAuth',durationMinutes:30}
const patch=createWf05CalendarPatch(source,config)
const node=name=>patch.nodes.find(n=>n.name===name)
const require=createRequire(import.meta.url)
function run(name,input,refs={}){
 const n=node(name)
 const accessor=label=>({first:()=>({json:refs[label]})})
 return new Function('$input','$','require',n.parameters.jsCode)({first:()=>({json:input}),all:()=>[{json:input}]},accessor,require)[0].json
}
function fixture(){
 const lead=randomUUID(),gen=randomUUID(),session=randomUUID(),testRun=randomUUID()
 const first='2027-01-01T10:00:00+05:30',second='2027-01-01T14:00:00+05:30'
 const request=(action,extra={})=>({id:lead,session_id:session,request_id:randomUUID(),test_run_id:testRun,qa_visit_action:action,...extra})
 function prepared(action,revision,slot,previousSlot,requestExtra){
  const req=request(action,requestExtra)
  const confirmed={id:lead,slot,existing:false,qaVisit:{generation:gen,revision,action,slot,previousSlot}}
  const calculated=run('Prepare QA Calendar',confirmed,{'Prepare request':req})
  return {req,confirmed,calculated}
 }
 return {lead,gen,first,second,book:()=>prepared('book',1,first,null,{slot:first}),move:()=>prepared('reschedule',2,second,first,{expected_slot:first,slot:second}),cancel:()=>prepared('cancel',3,null,second,{expected_slot:second})}
}
const plan=(f,status,body)=>run('Plan QA mutation',{statusCode:status,body},{'Prepare QA Calendar':f.calculated})
const verify=(f,p,status,body)=>run('Verify QA event',{statusCode:status,body},{'Prepare QA Calendar':f.calculated,'Plan QA mutation':p})
const actual=(f,etag='"v1"')=>({...f.calculated.transition.desired.body,status:'confirmed',etag})

test('generated patch preserves ordinary WF05 response and pins all requests to verified secondary Calendar',()=>{
 assert.throws(()=>createWf05CalendarPatch(source,{...config,calendarId:'primary'}),/Verified secondary/)
 assert.throws(()=>createWf05CalendarPatch(source,{...config,pinnedCalendarId:'other-calendar-123@group.calendar.google.com'}),/Verified secondary/)
 const original={id:randomUUID(),slot:'example',existing:true}
 assert.deepEqual(run('Return internal booking',original),original)
 assert.ok(patch.operations.every(o=>['addNode','addConnection','addNodeGroup'].includes(o.type)))
 assert.ok(patch.operations.some(o=>o.source==='QA Calendar?'&&o.sourceIndex===1&&o.target==='Return internal booking'))
 for(const n of ['Read existing QA event','Readback QA event','Insert QA event','Patch QA event','Delete QA event'])assert.equal(node(n).credentials.googleCalendarOAuth2Api.id,config.credentialId)
 for(const [name,method] of [['Insert QA event','POST'],['Patch QA event','PATCH'],['Delete QA event','DELETE']]){const p=node(name).parameters;assert.equal(p.method,method);assert.notEqual(typeof p.sendBody,'string');assert.notEqual(typeof p.sendHeaders,'string')}
 assert.equal(node('Patch QA event').parameters.headerParameters.parameters[0].name,'If-Match')
 assert.equal(node('Delete QA event').parameters.headerParameters.parameters[0].name,'If-Match')
 assert.match(node('Read existing QA event').parameters.url,/calendar\/v3\/calendars\/synthetic-calendar-229930%40group\.calendar\.google\.com\/events/)
 assert.doesNotMatch(JSON.stringify(patch),/https:\/\/www\.googleapis\.com\/calendar\/v3\/calendars\/primary/)
})
test('generated booking code agrees exactly with shared mapping and sends no PII or notifications',()=>{
 const f=fixture().book(),p=plan(f,404,{error:{code:404}})
 const expected=prepareCalendarLifecycle(f.req,f.confirmed,{...config,mode:'synthetic-staging',approvedAppCreatedCalendar:true})
 assert.deepEqual(f.calculated.transition,expected)
 assert.equal(p.method,'POST')
 assert.match(p.url,/sendUpdates=none$/)
 assert.deepEqual(p.body.attendees,[])
 assert.equal(p.body.reminders.useDefault,false)
 assert.equal(p.body.visibility,'private')
 assert.equal(p.body.transparency,'transparent')
 assert.doesNotMatch(JSON.stringify(p.body),new RegExp(f.req.id))
 assert.equal(verify(f,p,200,actual(f)).calendar.status,'booked')
 const retry=plan(f,200,actual(f))
 assert.equal(retry.mutation,'none')
 assert.equal(verify(f,retry,200,actual(f)).calendar.existing,true)
 assert.throws(()=>plan(f,410,{error:{code:410}}),/conflict/)
 assert.throws(()=>verify(f,p,404,{}),/unavailable/)
})
test('generated reschedule is exact, conditional and stable across duplicate replay',()=>{
 const f=fixture(),b=f.book(),m=f.move()
 assert.equal(b.calculated.transition.eventId,m.calculated.transition.eventId)
 const p=plan(m,200,actual(b))
 assert.equal(p.method,'PATCH')
 assert.equal(p.etag,'"v1"')
 assert.equal(p.body.id,undefined)
 assert.equal(Date.parse(p.body.start.dateTime),Date.parse(f.second))
 assert.match(p.url,/sendUpdates=none$/)
 assert.equal(verify(m,p,200,actual(m,'"v2"')).calendar.status,'rescheduled')
 assert.equal(plan(m,200,actual(m,'"v2"')).mutation,'none')
 assert.throws(()=>plan(m,200,{...actual(b),etag:undefined}),/conditional/)
 assert.throws(()=>plan(m,200,{...actual(b),summary:'unrelated'}),/conflict/)
 assert.throws(()=>verify(m,p,200,actual(b)),/conflict/)
})
test('generated cancel only conditionally deletes exact previous synthetic event and verifies absence',()=>{
 const f=fixture(),m=f.move(),c=f.cancel(),p=plan(c,200,actual(m,'"v2"'))
 assert.equal(p.method,'DELETE')
 assert.equal(p.etag,'"v2"')
 assert.match(p.url,/sendUpdates=none$/)
 assert.equal(verify(c,p,410,{}).calendar.status,'cancelled')
 assert.equal(plan(c,404,{}).mutation,'none')
 assert.equal(plan(c,200,{id:c.calculated.transition.eventId,status:'cancelled'}).mutation,'none')
 assert.throws(()=>plan(c,200,{...actual(m),attendees:[{email:'synthetic@example.invalid'}]}),/conflict/)
 assert.throws(()=>verify(c,p,200,actual(m)),/unconfirmed/)
})
test('generated provider branch refuses non-isolated, unconfirmed, mismatched or unavailable provider states',()=>{
 const f=fixture().book()
 assert.throws(()=>run('Prepare QA Calendar',f.confirmed,{'Prepare request':{...f.req,test_run_id:undefined}}),/Isolated/)
 assert.throws(()=>run('Prepare QA Calendar',{...f.confirmed,id:randomUUID()},{'Prepare request':f.req}),/Unconfirmed/)
 assert.throws(()=>plan(f,403,{}),/conflict/)
 assert.throws(()=>plan(f,429,{}),/conflict/)
 assert.throws(()=>plan(f,200,{...actual(f),summary:'unrelated'}),/conflict/)
})
