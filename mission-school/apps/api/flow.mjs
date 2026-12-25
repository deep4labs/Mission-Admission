import {normalize,match,pilot} from '../../packages/crm-adapter/pilot.mjs'
import {grades,languages,sessions} from '../../packages/school-knowledge/demo.mjs'
export const stages=['New Enquiry','Contacted','Counselling','School Visit','Application','Document Verification','Admission Confirmed','Enrolled']
export const families=['Mira Demo','Kabir Demo','Tara Demo','Dev Demo','Meera Demo']
export const intents=['enquiry','counsellor','visit','followup','complaint']
export const complaintCategories=['admissions','fees','transport','learning-support','safety','other']
const validateIntent=b=>intents.includes(b.intent)&&(b.intent!=='complaint'||complaintCategories.includes(b.complaintCategory))
const summary=b=>b.grade+' · '+b.intent+' · '+b.session+(b.intent==='complaint'?' · '+b.complaintCategory:'')
const nextAction=b=>b.intent==='complaint'?'Review sample complaint':b.intent==='followup'?'Review sample follow-up':'Review enquiry'

export function initial(){return {leads:[],mirror:{},errors:[],events:[],requests:[]}}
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
 return {leads,events:db.events.slice(-50),errors:db.errors,enrolled,conversion:Math.round(100*enrolled/(leads.length||1)),visits:leads.filter(l=>l.slot).length}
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
 const remove=db.leads.filter(l=>op==='erase'?l.session_id===b.session_id:Date.parse(l.created_at)<=now-30*86400000)
 for(const l of remove){
 db.leads.splice(db.leads.indexOf(l),1);delete db.mirror[l.id]
 for(const k of ['errors','events','requests'])db[k]=db[k].filter(e=>e.id!==l.id&&e.owner!==l.session_id)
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
 if(l.slot)return {slot:l.slot,existing:true}
 ensure(slots(db,now).includes(b.slot),'Choose a free slot',409)
 l.slot=b.slot;l.next_action='Confirm attendance'
 if(l.preferred_contact_channel!=='none')l.next_followup_at=new Date(Math.max(now,Date.parse(b.slot)-86400000)).toISOString()
 event(l,'Visit reserved in demo calendar')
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
