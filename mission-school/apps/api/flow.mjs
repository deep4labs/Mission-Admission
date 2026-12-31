import {normalize,match,pilot} from '../../packages/crm-adapter/pilot.mjs'
import {grades,languages,sessions} from '../../packages/school-knowledge/demo.mjs'
export const stages=['New Enquiry','Contacted','Counselling','School Visit','Application','Document Verification','Admission Confirmed','Enrolled']
export const families=['Mira Demo','Kabir Demo','Tara Demo','Dev Demo','Meera Demo']
export const intents=['enquiry','counsellor','visit','followup','complaint']
export const complaintCategories=['admissions','fees','transport','learning-support','safety','other']
const validateIntent=b=>intents.includes(b.intent)&&(b.intent!=='complaint'||complaintCategories.includes(b.complaintCategory))
const summary=b=>b.grade+' · '+b.intent+' · '+b.session+(b.intent==='complaint'?' · '+b.complaintCategory:'')
const nextAction=b=>b.intent==='complaint'?'Review sample complaint':b.intent==='followup'?'Review sample follow-up':'Review enquiry'

export function initial(){return {leads:[],mirror:{},errors:[],events:[],requests:[],escalations:[],counsellors:{Anita:{available:true,status:'Available'},Ravi:{available:true,status:'Available'},Principal:{available:false,status:'Meeting by appointment'}}}}
export function slots(db,now){
 const list=[]
 for(let i=1;i<=7;i++){
 const date=new Date(now+19800000+i*86400000)
 if(date.getUTCDay()===0)continue
 for(const hour of ['10','14']){
 const s=date.toISOString().slice(0,10)+'T'+hour+':00:00+05:30'
 if(!db.leads.some(l=>l.slot===s))list.push(s)
 }}
 return list
}
// Only application-defined request errors can cross the PostgreSQL
// credential-redaction boundary. Driver errors always remain generic.
export class RequestError extends Error{
 constructor(message,code=400){super(message);this.code=code}
}
export function ensure(ok,message='Invalid request',code=400){
 if(!ok)throw new RequestError(message,code)
}
export function report(db){
 const leads=db.leads, enrolled=leads.filter(l=>l.lead_status===stages.at(-1)).length
 db.escalations??=[];db.counsellors??={Anita:{available:true,status:'Available'},Ravi:{available:true,status:'Available'},Principal:{available:false,status:'Meeting by appointment'}}
 return {leads,events:db.events.slice(-50),errors:db.errors,escalations:db.escalations.map(e=>({...e,notes:e.notes||[]})),counsellors:db.counsellors,enrolled,conversion:Math.round(100*enrolled/(leads.length||1)),visits:leads.filter(l=>l.slot).length}
}
export function apply(db,op,b,now=Date.now()){
 const at=new Date(now).toISOString(),future=h=>new Date(now+h*3600000).toISOString()
 const event=(l,type)=>db.events.push({id:l.id,type,at})
 const sync=(l,fail=false)=>{
 l.updated_at=at
 db.errors=db.errors.filter(e=>e.id!==l.id)
 if(fail){db.errors.push({id:l.id,reason:'Simulated CRM timeout'});event(l,'Sync pending');return}
 db.mirror[l.id]={...pilot(l),status:l.lead_status,updated_at:at}
 event(l,'Demo CRM synced')
 }
 if(op==='intake'||op==='call'){
 ensure(b.consent===true,'Storage consent required',403)
 const i=families.indexOf(b.parent)
 ensure(i>=0&&grades.includes(b.grade)&&sessions.includes(b.session)&&languages.includes(b.language)&&['none','phone','email'].includes(b.channel))
 ensure(validateIntent(b))
 ensure(!b.student||b.studentConsent===true,'Student consent required',403)
 const contact=normalize('900000000'+(i===4?0:i),'family'+i+'@example.invalid')
 const candidate={...contact,session_id:b.session_id,parent_name:b.parent,student_name:b.student?'Student '+(i+1):null,grade_interest:b.grade,academic_session:b.session}
 const status=match(db.leads,candidate)
 ensure(status!=='conflict','Possible shared contact. Review separately.',409)
 if(status==='duplicate'){
 const existing=db.leads.find(l=>l.session_id===b.session_id)
 return {duplicate:true,id:existing.id,slot:existing.slot,owner:existing.assigned_counsellor}
 }
 const l={...candidate,id:crypto.randomUUID(),project:'Mission School',brand:'अGyan360',language:b.language,lead_status:stages[0],source:op==='call'?'Missed call':'Portal',source_branch_or_env:'demo',consent_flag:true,consent_timestamp:at,preferred_contact_channel:b.channel,next_followup_at:b.channel==='none'?null:future(24),assigned_counsellor:null,created_at:at,priority:b.intent==='enquiry'?'Normal':'High',summary:summary(b),intent:b.intent,complaint_category:b.intent==='complaint'?b.complaintCategory:null,complaint_status:b.intent==='complaint'?'open':null,next_action:nextAction(b)}
 db.leads.push(l);event(l,'Consent recorded');sync(l,b.fail===true)
 return {id:l.id,duplicate:false}
 }
 if(op==='erase'||op==='retention'){
 db.escalations??=[];
 const remove=db.leads.filter(l=>op==='erase'?l.session_id===b.session_id:Date.parse(l.created_at)<=now-30*86400000)
 for(const l of remove){
 db.leads.splice(db.leads.indexOf(l),1);delete db.mirror[l.id]
 for(const k of ['errors','events','requests'])db[k]=db[k].filter(e=>e.id!==l.id&&e.owner!==l.session_id)
 db.escalations=db.escalations.filter(e=>e.leadId!==l.id)
 }
 if(remove.length)event({id:'anonymous'},'Removed '+remove.length+' expired or erased records')
 return {removed:remove.length}
 }
 if(op==='retry'||op==='reconcile'||op==='due'){
 let count=0
 for(const l of db.leads){
 if(op==='retry'&&db.errors.some(e=>e.id===l.id&&e.reason==='Simulated CRM timeout')){sync(l);count++}
 if(op==='reconcile'&&db.mirror[l.id]?.updated_at!==l.updated_at&&!db.errors.some(e=>e.id===l.id)){db.errors.push({id:l.id,reason:'Review version mismatch'});count++}
 if(op==='due'&&l.consent_flag&&l.preferred_contact_channel!=='none'&&l.next_followup_at&&Date.parse(l.next_followup_at)<=now&&(!l.last||now-Date.parse(l.last)>=86400000)){
 event(l,'Simulated '+l.preferred_contact_channel+' reminder · '+l.next_action);l.last=at;l.next_followup_at=null;sync(l);count++
 }}
 return {count}
 }
 db.escalations??=[];db.counsellors??={Anita:{available:true,status:'Available'},Ravi:{available:true,status:'Available'},Principal:{available:false,status:'Meeting by appointment'}}
 if(op==='request-escalation'){
  const lead=db.leads.find(x=>x.session_id===b.session_id&&x.id===b.id)
  ensure(lead&&lead.consent_flag,'Enquiry and storage consent required',403)
  if(b.requestType==='callback'||b.requestType==='principal-meeting')ensure(!lead.optout_at&&lead.preferred_contact_channel!=='none','Contact consent is required for callback or meeting coordination',403)
  ensure(['human','urgent-complaint','principal-meeting','callback'].includes(b.requestType),'Invalid escalation type')
  if(b.requestType==='urgent-complaint')ensure(lead.intent==='complaint','Urgent complaint escalation requires a complaint enquiry',409)
  ensure(b.consent===true,'Escalation summary consent required',403)
  const callbackAt=b.requestType==='callback'?Date.parse(b.callbackAt):null
  if(b.requestType==='callback')ensure(Number.isFinite(callbackAt)&&callbackAt>=now&&callbackAt<Date.parse(lead.created_at)+30*86400000,'Choose a callback time within the consent retention window')
  const existing=db.escalations.find(e=>e.leadId===lead.id&&e.status!=='resolved'&&e.requestType===b.requestType)
  if(existing)return {id:existing.id,status:existing.status,duplicate:true,createdAt:existing.createdAt}
  const priority=b.requestType==='urgent-complaint'?'Urgent':b.requestType==='principal-meeting'?'High':'Normal'
  const e={id:crypto.randomUUID(),leadId:lead.id,session_id:lead.session_id,requestType:b.requestType,priority,status:'pending',assignedTo:null,acceptedAt:null,resolvedAt:null,callbackAt:callbackAt?new Date(callbackAt).toISOString():null,consentAt:at,retentionUntil:new Date(Date.parse(lead.created_at)+30*86400000).toISOString(),summary:(lead.summary||'Admission enquiry')+' · '+b.requestType,notes:[],history:[{at,action:'Requested by guardian',status:'pending'}],createdAt:at,updatedAt:at,firstResponseAt:null}
  db.escalations.push(e);event(lead,'Human assistance requested · '+b.requestType)
  return {id:e.id,status:e.status,createdAt:e.createdAt,callbackAt:e.callbackAt}
 }
 if(op==='escalations-assign'||op==='escalations-accept'||op==='escalations-resolve'||op==='escalations-note'||op==='escalations-priority'||op==='counsellor-availability'){
  if(op==='counsellor-availability'){
   ensure(['Anita','Ravi','Principal'].includes(b.staffName)&&typeof b.available==='boolean','Invalid availability')
   db.counsellors[b.staffName]={available:b.available,status:b.available?'Available':'Unavailable'}
   db.events.push({id:'staff',type:'Counsellor availability changed · '+b.staffName,at})
   return {staffName:b.staffName,available:b.available}
  }
  const e=db.escalations.find(x=>x.id===b.escalationId);ensure(e,'Escalation unavailable',404)
  const audit=(action)=>{e.updatedAt=at;e.history.push({at,action,status:e.status,staff:b.staffName||'Staff'});if(e.history.length>100)e.history=e.history.slice(-100)}
  if(op==='escalations-assign'){
   ensure(['Anita','Ravi','Principal'].includes(b.assignedTo),'Choose a known staff member')
   ensure(db.counsellors[b.assignedTo]?.available,'Staff member unavailable',409)
   e.assignedTo=b.assignedTo;e.status='assigned';e.firstResponseAt??=at;audit('Assigned to '+b.assignedTo)
  }else if(op==='escalations-accept'){
   ensure(e.status==='assigned'&&e.assignedTo===b.staffName,'Only the assigned counsellor can accept this request',403)
   e.status='accepted';e.acceptedAt=at;e.firstResponseAt??=at;audit('Accepted by '+b.staffName)
  }else if(op==='escalations-resolve'){
   ensure(['assigned','accepted','pending'].includes(e.status),'Escalation cannot be resolved from this status',409)
   ensure(typeof b.resolution==='string'&&b.resolution.trim().length>=3&&b.resolution.length<=500&&!/@|(?:\\d[ .-]*){7}/.test(b.resolution),'Add a short resolution note without contact details')
   e.status='resolved';e.resolvedAt=at;e.resolution=b.resolution.trim();audit('Resolved')
  }else if(op==='escalations-note'){
   ensure(typeof b.note==='string'&&b.note.trim().length>=2&&b.note.length<=500&&!/@|(?:\\d[ .-]*){7}/.test(b.note),'Staff note must be 2–500 characters and contain no contact details')
   e.notes.push({at,staff:b.staffName||'Staff',note:b.note.trim()});if(e.notes.length>50)e.notes=e.notes.slice(-50);audit('Staff note added')
  }else if(op==='escalations-priority'){
   ensure(['Low','Normal','High','Urgent'].includes(b.priority),'Invalid priority')
   e.priority=b.priority;audit('Priority changed to '+b.priority)
  }
  const lead=db.leads.find(x=>x.id===e.leadId);if(lead)event(lead,'Escalation '+e.status+' · '+e.id.slice(0,8))
  return {id:e.id,status:e.status,updatedAt:e.updatedAt,responseMinutes:e.firstResponseAt?Math.max(0,Math.round((Date.parse(e.firstResponseAt)-Date.parse(e.createdAt))/60000)):null}
 }
 const l=db.leads.find(x=>x.id===b.id)
 ensure(l&&(!b.session_id||l.session_id===b.session_id),'Enquiry unavailable',404)
 if(op==='update'){
  ensure(b.consent===true,'Storage consent required',403)
  ensure(grades.includes(b.grade)&&sessions.includes(b.session)&&languages.includes(b.language)&&validateIntent(b),'Invalid correction')
  if(b.parent!==undefined)ensure(b.parent===l.parent_name,'Start a new family to change the sample parent',409)
  l.grade_interest=b.grade;l.academic_session=b.session;l.language=b.language
  l.intent=b.intent;l.complaint_category=b.intent==='complaint'?b.complaintCategory:null;l.complaint_status=b.intent==='complaint'?(l.complaint_status||'open'):null;l.summary=summary(b)
  if(l.lead_status===stages[0])l.next_action=nextAction(b)
  // Do not change identity, storage receipt, creation time, appointment,
  // contact channel, revocation or retention when a grade is corrected.
  event(l,'Enquiry corrected');sync(l)
  return {id:l.id,updated:true,slot:l.slot,owner:l.assigned_counsellor}
 }else if(op==='optout'){
 l.preferred_contact_channel='none';l.next_followup_at=null;l.optout_at=at;event(l,'Contact stopped')
 }else if(op==='book'){
 if(l.slot)return {id:l.id,slot:l.slot,existing:true}
 ensure(slots(db,now).includes(b.slot),'Choose a free slot',409)
 l.slot=b.slot;l.next_action='Confirm attendance'
 if(l.preferred_contact_channel!=='none')l.next_followup_at=new Date(Math.max(now,Date.parse(b.slot)-86400000)).toISOString()
 event(l,'Visit reserved in demo calendar')
 }else if(op==='qa-visit'){
 // Only the isolated WF05 route can dispatch this operation. It is not a
 // general booking change API; never act on a real/contact-enabled enquiry.
 ensure(l.preferred_contact_channel==='none'&&l.consent_flag,'QA no-contact enquiry required',403)
 const action=b.qa_visit_action,prior=l.qa_visit
 ensure(['book','reschedule','cancel'].includes(action),'Invalid QA visit action')
 if(action==='cancel')ensure(!Object.hasOwn(b,'slot'),'Cancellation must not supply a new slot')
 const duplicate=()=>({id:l.id,slot:l.slot??null,qaVisit:structuredClone(prior),existing:true})
 if(action==='book'){
  if(l.slot){
   ensure(prior?.action==='book'&&prior.slot===l.slot&&b.slot===l.slot,'QA visit already reserved',409)
   return duplicate()
  }
  ensure(!b.expected_slot&&slots(db,now).includes(b.slot),'Choose a free slot',409)
  l.slot=b.slot
  l.qa_visit={action,generation:crypto.randomUUID(),revision:1,slot:l.slot,previousSlot:null}
 }else{
  ensure(prior&&typeof b.expected_slot==='string','Exact QA visit required',409)
  // A fresh retry of the last transition is harmless, but an older slot
  // cannot reschedule/cancel a newer booking.
  if(prior.action===action&&prior.previousSlot===b.expected_slot&&
    (action==='cancel'?l.slot==null:b.slot===l.slot))return duplicate()
  ensure(l.slot&&prior.slot===l.slot&&b.expected_slot===l.slot,'QA visit changed',409)
  const previousSlot=l.slot
  if(action==='reschedule'){
   ensure(b.slot!==previousSlot&&slots(db,now).includes(b.slot),'Choose a free slot',409)
   l.slot=b.slot
  }else{
   l.slot=null
  }
  l.qa_visit={action,generation:prior.generation,revision:prior.revision+1,slot:l.slot,previousSlot}
 }
 l.next_followup_at=null
 l.next_action=action==='cancel'?'Review enquiry':'Confirm attendance'
 event(l,'QA visit '+action);sync(l)
 return {id:l.id,slot:l.slot,qaVisit:structuredClone(l.qa_visit),existing:false}
 }else if(op==='handoff'){
 ensure(['Anita','Ravi'].includes(b.owner))
 if(l.assigned_counsellor===b.owner)return {id:l.id}
 l.assigned_counsellor=b.owner;l.priority='High';l.next_action='Counsellor review';event(l,'Simulated staff alert · '+b.owner)
 }else if(op==='schedule-followup'){
  ensure(l.consent_flag&&l.preferred_contact_channel!=='none'&&!l.optout_at,'Contact consent unavailable',409)
  const scheduled=Date.parse(b.at)
  ensure(Number.isFinite(scheduled)&&scheduled>=now&&scheduled<Date.parse(l.created_at)+30*86400000,'Choose a future time within the retention window')
  ensure(!l.last||scheduled-Date.parse(l.last)>=86400000,'Allow 24 hours between simulated follow-ups',409)
  l.next_followup_at=new Date(scheduled).toISOString();event(l,'Sample follow-up scheduled')
 }else if(op==='resolve-complaint'){
  ensure(l.intent==='complaint','Not a complaint',409)
  ensure(['open','reviewing','resolved'].includes(b.status),'Choose a complaint status')
  ensure(l.complaint_status!==b.status,'Complaint status unchanged',409)
  l.complaint_status=b.status;l.next_action=b.status==='resolved'?'Complaint reviewed (demo)':'Review sample complaint'
  if(b.status==='resolved')l.next_followup_at=null
  event(l,'Sample complaint '+b.status)
 }else if(op==='advance'){
 const index=stages.indexOf(l.lead_status)+1
 ensure(stages[index]&&b.stage===stages[index],'Refresh pipeline',409)
 l.lead_status=b.stage;l.next_action=['','Arrange counselling','Plan visit','Start application','Complete application','Verify documents','Finish enrolment','Complete'][index]
 l.next_followup_at=index===7||l.preferred_contact_channel==='none'?null:future(24);event(l,b.stage)
 }else ensure(false,'Unknown action',404)
 sync(l);return {id:l.id,slot:l.slot,status:l.lead_status}
}
