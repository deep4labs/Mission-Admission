const $=id=>document.getElementById(id),uuid=()=>crypto.randomUUID()
let sid=sessionStorage.sid||uuid(),id=sessionStorage.lead,access='',options,conversationState={}
sessionStorage.sid=sid
// Optional memory stays in the current tab. Remove legacy cross-session history.
localStorage.removeItem('agyanChat')
let turns=[]
try{const stored=JSON.parse(sessionStorage.agyanChat||'[]');if(Array.isArray(stored))turns=stored.slice(-20)}catch{}
$('memory').checked=!!sessionStorage.agyanChat
if($('memory').checked)try{const saved=JSON.parse(sessionStorage.agyanContext||'{}');if(saved&&typeof saved==='object'){conversationState=saved;if(['hi','hinglish','en'].includes(saved.language))$('language').value=saved.language}}catch{}


async function api(op,data){
 const response=await fetch('/api/'+op,data?{method:'POST',headers:{'Content-Type':'application/json',...(access?{Authorization:'Bearer '+access}:{})},body:JSON.stringify({session_id:sid,request_id:uuid(),...data})}:{})
 const result=await response.json()
 if(!response.ok)throw Object.assign(Error(result.error),{status:response.status})
 return result
}
function task(fn){return async e=>{
 e?.preventDefault();$('notice').textContent=''
 try{await fn()}catch(err){$('notice').textContent=err.message}
}}
function fill(key,list){$(key).replaceChildren(...list.map(v=>new Option(v,v)))}
function localTime(v){return new Date(v).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})+' IST'}
function appointment(l){
 const stamp=t=>new Date(t).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
 const text=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//AGyan360//Mission School//EN','BEGIN:VEVENT','UID:'+l.id+'@mission-school.invalid','DTSTAMP:'+stamp(l.updated_at),'DTSTART:'+stamp(l.slot),'DTEND:'+stamp(Date.parse(l.slot)+1800000),'SUMMARY:अGyan360 - Fictional school visit','END:VEVENT','END:VCALENDAR',''].join('\r\n')
 const link=document.createElement('a')
 link.href='data:text/calendar;charset=utf-8,'+encodeURIComponent(text)
 link.download='Mission-School-Visit.ics'
 link.textContent='Download demo calendar event (.ics)'
 return link
}
async function times(){options=await api('options');$('ai').checked=!!options.aiReady&&$('ai').checked;fill('slot',options.slots)
 for(const item of $('slot').options)item.textContent=localTime(item.value)
 $('aiLabel').hidden=!options.aiReady
 if(options.sandbox){
 $('token').hidden=true
 $('login').querySelector('button').textContent='View my demo workspace'
 $('logout').textContent='Close dashboard'
 document.querySelector('footer').textContent='अGyan360 · Isolated demo workspace · Fictional records · No external messages'
 }}
function render(){
 turns=turns.slice(-20)
 if($('memory').checked){
  sessionStorage.agyanChat=JSON.stringify(turns)
  const {version,grade,academicYear,intent,topic,language,children,activeChild,informationOnly,answeredTopics,pending,dialogue}=conversationState
  sessionStorage.agyanContext=JSON.stringify({version,grade,academicYear,intent,topic,language,children,activeChild,informationOnly,answeredTopics,pending,dialogue})
 }else{delete sessionStorage.agyanChat;delete sessionStorage.agyanContext}
 $('log').replaceChildren()
 for(const t of turns.length?turns:[{text:'नमस्ते! मैं आरोही हूँ, स्कूल की AI रिसेप्शनिस्ट। बताइए, मैं आपकी क्या मदद कर सकती हूँ?',role:'model'}]){
 const p=document.createElement('p');p.className=t.role;p.textContent=(t.engine?t.engine+' · ':'')+t.text;$('log').append(p)
 }
 $('log').scrollTop=$('log').scrollHeight
 $('optout').disabled=$('erase').disabled=!id; $('updateChoice').hidden=!id; if(!id)$('updateLead').checked=false
}
$('ai').checked=false; $('syntheticAdult').checked=false; $('voiceConsent').checked=false
let voiceState='ready'
function setVoice(state){
 voiceState=state
 const labels={ready:'● तैयार · Ready',listening:'● सुन रही हूँ · Listening',thinking:'● सोच रही हूँ · Thinking',speaking:'● बोल रही हूँ · Speaking'}
 $('voiceStatus').textContent=labels[state]||labels.ready
 for(const el of document.querySelectorAll('[data-voice]'))el.classList.toggle('active',el.dataset.voice===state)
}
function showScreen(screen){
 if(screen!=='staff')lock()
 if(screen!=='reception')$('stop').click()
 $('portal').hidden=screen==='staff'
 $('admin').hidden=screen!=='staff'
 $('reception').hidden=screen!=='reception'
 $('booking').hidden=screen!=='booking'
 for(const [id,target] of [['home','reception'],['bookingNav','booking'],['desk','staff']])$(id).setAttribute('aria-pressed',String(screen===target))
}
function step(index){
 for(const [i,key] of ['familyStep','visitStep','consentStep'].entries()){
  $(key).hidden=i!==index
  $('step'+i).classList.toggle('active',i===index)
  $('step'+i).setAttribute('aria-current',i===index?'step':'false')
 }
 if(index===2){
  const fields=['parent','grade','session','intent','channel']
  if($('intent').value==='visit')fields.push('slot'); if($('intent').value==='complaint')fields.push('complaintCategory')
  $('summary').textContent=fields.map(k=>$(k).selectedOptions[0]?.textContent).join(' · ')
 }
 $(['parent','intent','consent'][index]).focus()
}
function booking(intent){
 $('intent').value=intent
 $('intent').onchange()
 showScreen('booking')
 step(0)
 window.scrollTo({top:0})
}
$('toVisit').onclick=$('editVisit').onclick=()=>step(1)
$('toFamily').onclick=()=>step(0)
$('toConsent').onclick=task(()=>{
 if($('intent').value==='visit'&&!$('slot').value)throw Error('No free visits. Choose another next step.')
 step(2)
})
let busy=false,recognition,voiceVersion=0,chatVersion=0,muted=false,lastSpoken='',pendingAction=null,voiceFailures=0,micTimeout
const speech=()=>window.speechSynthesis||globalThis.speechSynthesis
function stopListening(){
 const r=recognition;recognition=null
 if(micTimeout)window.clearTimeout?.(micTimeout)
 r?.abort()
 $('liveSpeech').textContent=''
}
function speak(text){
 if(muted||!text||!('speechSynthesis'in window)||!globalThis.SpeechSynthesisUtterance)return
 stopListening()
 const version=++voiceVersion,engine=speech()
 engine.cancel()
 const u=new SpeechSynthesisUtterance(text)
 u.lang=$('language').value==='en'?'en-IN':'hi-IN'
 u.rate=Number($('speechRate').value)||.95
 const voices=engine.getVoices?.()||[]
 const language=u.lang.toLowerCase()
 const choices=voices.filter(v=>v.lang?.toLowerCase()===language)
 // Browser voices often do not disclose gender. Prefer a known Indian female
 // voice when available, otherwise a matching locale and browser default.
 u.voice=choices.find(v=>/female|swara|lekha|heera|rishi female|aditi|veena/i.test(v.name))||choices[0]||null
 u.onend=u.onerror=()=>{if(version===voiceVersion)setVoice('ready')}
 setVoice('speaking');engine.speak(u)
}
async function send(text,mode='text'){
 if(busy||!text.trim())return
 busy=true
 stopListening();speech()?.cancel()
 setVoice('thinking')
 try{
 const before=sid,version=voiceVersion,chat=chatVersion
 if(!options)await times()
 const history=[...turns,{role:'user',text}].slice(-20)
 const d=await api('chat',{history,state:conversationState,language:$('language').value,mode,allowAI:$('ai').checked,syntheticAdult:$('syntheticAdult').checked})
 if(before!==sid||chat!==chatVersion)return
 conversationState=d.state||conversationState;if(d.intent==='privacy')history[history.length-1]={role:'user',text:'[Private demo input omitted]'};turns=[...history,{role:'model',text:d.reply,engine:d.engine,topic:d.state?.topic}];render()
 if(options.grades.includes(d.grade))$('grade').value=d.grade
 if(d.session)$('session').value=d.session
 pendingAction=['visit','complaint','followup','counsellor'].includes(d.action)?d.action:d.handoff?'counsellor':null
 $('chatAction').hidden=!pendingAction
 $('chatAction').textContent=pendingAction==='visit'?'डेमो विज़िट फॉर्म खोलें':pendingAction==='complaint'?'नमूना शिकायत फॉर्म खोलें':pendingAction==='followup'?'डेमो फॉलो-अप फॉर्म खोलें':'डेमो काउंसलर फॉर्म खोलें'
 $('question').value=''
 lastSpoken=d.reply
 if(mode==='voice'&&version===voiceVersion)speak(d.reply)

 }catch(err){$('notice').textContent=err.status===400?($('language').value==='en'?'Use fictional demo questions only. Please remove private contact information.':'केवल काल्पनिक सवाल पूछें। निजी संपर्क जानकारी हटाएँ।'):($('language').value==='en'?'Chat could not connect. Please try again or type later.':'बातचीत जुड़ नहीं पाई। फिर कोशिश करें या टाइप करें।')}finally{busy=false;if(voiceState!=='speaking')setVoice('ready')}
}
$('memory').onchange=render
$('chat').onsubmit=task(()=>send($('question').value))
for(const button of $('chips').children)button.onclick=task(()=>send(button.dataset.question||button.textContent))
$('chatAction').onclick=()=>{if(pendingAction)booking(pendingAction)}
$('stop').onclick=()=>{voiceVersion++;stopListening();speech()?.cancel();setVoice('ready')}
$('mute').onclick=()=>{muted=!muted;$('mute').setAttribute('aria-pressed',String(muted));$('mute').textContent=muted?'आवाज़ चालू करें':'आवाज़ बंद करें';if(muted)$('stop').click()}
$('repeat').onclick=()=>{if(lastSpoken&&!busy)speak(lastSpoken)}
$('voiceConsent').onchange=()=>{if(!$('voiceConsent').checked)$('stop').click()}

$('mic').onclick=task(()=>{
 const R=window.SpeechRecognition||window.webkitSpeechRecognition
 if(!R)throw Error('इस ब्राउज़र में माइक पहचान उपलब्ध नहीं है। कृपया टाइप करें।')
 if(!$('voiceConsent').checked)throw Error('माइक चालू करने से पहले आवाज़ की सहमति चुनें।')
 if(busy)return
 $('stop').click()
 const r=recognition=new R();r.lang=$('language').value==='en'?'en-IN':'hi-IN'
 r.continuous=false;r.interimResults=true;r.maxAlternatives=3
 // Consume one final utterance only. Stop the microphone before replying so
 // Aarohi's own synthesized speech cannot become the next guardian question.
 const retryVoice=()=>{voiceFailures++;$('liveSpeech').textContent='';$('notice').textContent=voiceFailures>=2?($('language').value==='en'?'Try typing or choose the demo counsellor option.':'कृपया सवाल टाइप करें या डेमो काउंसलर विकल्प चुनें।'):$('language').value==='en'?'I could not hear that clearly. Speak again or type your question.':$('language').value==='hinglish'?'Awaaz saaf nahi mili. Dobara boliye ya sawal type kijiye.':'आवाज़ साफ़ नहीं मिली। दोबारा बोलिए या सवाल टाइप कीजिए।';setVoice('ready')}
 r.onresult=e=>{
  if(recognition!==r)return
  const final=Array.from(e.results).filter(result=>result.isFinal===true)
  $('liveSpeech').textContent=Array.from(e.results).map(result=>result[0]?.transcript||'').join(' ').trim()
  if(!final.length)return
  const parts=final.map(result=>result[0])
  const text=parts.map(part=>part?.transcript||'').join(' ').trim()
  recognition=null;if(micTimeout)window.clearTimeout?.(micTimeout);r.stop();$('liveSpeech').textContent=''
  if(!text||parts.every(part=>typeof part?.confidence==='number'&&part.confidence>0&&part.confidence<.25)){retryVoice();return}
  voiceFailures=0; task(()=>send(text,'voice'))()
 }
 r.onnomatch=()=>{if(recognition!==r)return;recognition=null;r.stop();retryVoice()}
 r.onstart=()=>{if(recognition===r){setVoice('listening');micTimeout=window.setTimeout?.(()=>{if(recognition===r){stopListening();retryVoice()}},14000)}}
 r.onend=()=>{if(recognition!==r)return;recognition=null;if(micTimeout)window.clearTimeout?.(micTimeout);if(voiceState==='listening')retryVoice()}
 r.onerror=e=>{if(recognition!==r)return;recognition=null;if(micTimeout)window.clearTimeout?.(micTimeout);retryVoice();if(e?.error==='not-allowed'||e?.error==='service-not-allowed')$('notice').textContent='माइक की अनुमति नहीं मिली। कृपया ब्राउज़र में अनुमति दें या टाइप करें।'}
 r.start()
})
$('clear').onclick=()=>{chatVersion++;turns=[];conversationState={};lastSpoken='';voiceFailures=0;pendingAction=null;$('chatAction').hidden=true;$('memory').checked=false;$('ai').checked=false;$('syntheticAdult').checked=false;render();$('stop').click()}
$('intent').onchange=()=>{$('times').hidden=$('intent').value!=='visit';$('complaintFields').hidden=$('intent').value!=='complaint'}
$('lead').onsubmit=task(async()=>{
 const data=Object.fromEntries(['parent','grade','language','session','intent','channel'].map(k=>[k,$(k).value]))
 data.fail=$('fail').checked
 if(data.intent==='complaint')data.complaintCategory=$('complaintCategory').value
 const slot=$('slot').value
 $('submit').disabled=true
 try{
 const updating=!!id&&$('updateLead').checked
 const answer=await api(updating?'update':'intake',{...data,...(updating?{id}:{}),consent:$('consent').checked,student:$('student').checked,studentConsent:$('student').checked})
 id=sessionStorage.lead=answer.id;render()
 $('receipt').textContent=answer.updated?'Sample enquiry corrected. Contact settings unchanged.':answer.duplicate?'Existing enquiry found. Contact settings unchanged.':data.intent==='complaint'?'Sample complaint registered. No real complaint sent.':data.intent==='followup'?'Sample follow-up request saved. No real callback arranged.':'Sample enquiry saved.'
 $('updateLead').checked=false
 if(answer.slot){$('receipt').textContent+=' Existing visit · '+localTime(answer.slot);return}
 if(data.intent!=='enquiry'&&!data.fail){
 if(!answer.owner)await api('handoff',{id,owner:'Anita'});$('receipt').textContent+=' Assigned to '+(answer.owner||'Anita')+'.'
 if(data.intent==='visit'){
 const result=await api('book',{id,slot})
 $('receipt').textContent+=' Demo visit reserved · '+localTime(result.slot);await times()
 }}
 if(data.fail&&!answer.duplicate)$('receipt').textContent+=' CRM sync pending. Check sync queue in staff desk. No visit or callback was arranged.'
 }finally{$('submit').disabled=false}
})
$('optout').onclick=task(async()=>{await api('optout',{id});$('receipt').textContent='Contact stopped. No further reminders.'})
$('reset').onclick=()=>{delete sessionStorage.lead;id=null;sid=sessionStorage.sid=uuid();$('lead').reset();$('ai').checked=false;$('syntheticAdult').checked=false;$('voiceConsent').checked=false;$('grade').value='Class 5';$('receipt').textContent='';$('clear').click();$('intent').onchange();step(0);task(times)()}
$('erase').onclick=task(async()=>{const result=await api('erase',{id});$('reset').click();$('notice').textContent=result.pendingDeletes?'Erased locally. Remote deletion pending in this workspace.':'Enquiry erased.'})
let reportData,deskVersion=0
function lock(){
 deskVersion++
 access=''
 reportData=null
 $('dashboard').hidden=true
 $('login').hidden=false
 $('lead-search').value=''
 $('filter').value='all'
 for(const k of ['records','metrics','activity','byGrade','byLanguage','empty'])$(k).replaceChildren()
}
$('home').onclick=()=>{showScreen('reception');task(times)()}
$('bookingNav').onclick=$('staffBooking').onclick=()=>booking('visit')
$('bookFromReception').onclick=()=>booking('enquiry')
$('backReception').onclick=$('staffHome').onclick=$('home').onclick
$('desk').onclick=()=>{showScreen('staff');window.scrollTo({top:0})}
$('chooseCounsellor').onclick=()=>booking('counsellor')
$('walkIn').onclick=()=>{$('reset').click();booking('enquiry')}
$('overview').onclick=()=>window.scrollTo({top:0})
$('pipelineNav').onclick=()=>$('lead-search').focus()
$('analyticsNav').onclick=()=>$('analytics').scrollIntoView({block:'center'})
const brandLink=document.querySelector?.('.brand');if(brandLink)brandLink.onclick=e=>{e.preventDefault();$('home').click()}
$('logout').onclick=lock
async function refresh(){
 const version=deskVersion
 const d=await api('report',{})
 if(version!==deskVersion||$('admin').hidden)return
 reportData=d
 $('login').hidden=true;$('dashboard').hidden=false
 $('metrics').replaceChildren();$('records').replaceChildren()
 for(const value of [d.leads.length+(d.leads.length===1?' enquiry':' enquiries'),...(['SQLite','PostgreSQL'].includes(d.storage)?[d.crmRows+(d.crmRows===1?' CRM row':' CRM rows')]:[]),d.visits+(d.visits===1?' visit':' visits'),d.conversion+'% enrolled',d.errors.filter(e=>!e.reason.endsWith('deletion pending')).length+' pending sync',d.errors.filter(e=>e.reason.endsWith('deletion pending')).length+' pending deletions']){
 const el=document.createElement('div');el.className='stat';el.textContent=value;$('metrics').append(el)}
 for(const [id,field] of [['byGrade','grade_interest'],['byLanguage','language'],['byLanguage','preferred_contact_channel']]){
  const target=$(id)
  if(field!=='preferred_contact_channel')target.replaceChildren()
  const groups={}
  for(const lead of d.leads)(groups[lead[field]]??=[]).push(lead)
  for(const [name,items] of Object.entries(groups)){
   const label=document.createElement('label'),bar=document.createElement('progress')
   bar.max=d.leads.length
   bar.value=items.length
   label.textContent=({hi:'हिन्दी',en:'English',hinglish:'Hinglish',none:'No contact',phone:'Phone',email:'Email'}[name]||name)+' · '+items.length
   label.append(bar)
   target.append(label)
  }
  if(!d.leads.length)target.textContent='No enquiries yet'
 }
 pipeline()
 $('activity').textContent=d.events.slice().reverse().map(e=>e.at.slice(11,16)+' UTC · '+e.id.slice(0,6)+' · '+(options.sandbox?e.type.replace('Demo CRM synced','Staging CRM synced'):e.type)).join('\n')
}
function pipeline(){
 if(!reportData)return
 const {leads,errors}=reportData,query=$('lead-search').value.trim().toLowerCase()
 const rows=$('records')
 rows.replaceChildren()
 for(const l of leads){
  const failed=errors.filter(e=>e.id===l.id).map(e=>e.reason)
  if(![l.parent_name,l.id].some(value=>value.toLowerCase().includes(query)))continue
  if(!({all:true,visits:l.slot,assigned:l.assigned_counsellor,retry:failed.length})[$('filter').value])continue
  const row=document.createElement('tr')
  function cell(label,...lines){
   const td=document.createElement('td')
   td.dataset.label=label
   for(const text of lines){
    const line=document.createElement('div')
    line.textContent=text
    td.append(line)
   }
   row.append(td)
   return td
  }
  cell('Parent & ID',l.parent_name,l.id.slice(0,8))
  cell('Class',l.grade_interest,l.academic_session)
  const stage=cell('Stage',l.lead_status,l.next_action,l.priority+' priority')
  const status=cell('Status',...failed,l.slot?'Visit · '+localTime(l.slot):'No visit',l.next_followup_at?localTime(l.next_followup_at):'No reminder')
  if(l.slot)status.append(appointment(l))
  const owner=cell('Counsellor')
  const select=document.createElement('select')
  select.setAttribute('aria-label','Assign counsellor for '+l.parent_name)
  if(!l.assigned_counsellor)select.append(new Option('Unassigned',''))
  for(const name of ['Anita','Ravi'])select.append(new Option(name,name))
  select.value=l.assigned_counsellor||''
  select.onchange=task(async()=>{
   const chosen=select.value
   select.value=l.assigned_counsellor||''
   if(chosen){await api('assign',{id:l.id,owner:chosen});await refresh()}
  })
  owner.append(select)
  const next=options.stages[options.stages.indexOf(l.lead_status)+1]
  if(next){
   const advance=document.createElement('button')
   advance.textContent='Move to '+next
   advance.onclick=task(async()=>{await api('advance',{id:l.id,stage:next});await refresh()})
   stage.append(advance)
  }
  rows.append(row)
 }
 $('pipeline').hidden=!rows.children.length
 $('empty').textContent=rows.children.length?'':leads.length?'No matches. Try another filter.':'No enquiries yet. Start a walk-in enquiry above.'
}
$('lead-search').oninput=$('filter').onchange=pipeline
$('login').onsubmit=task(async()=>{access=$('token').value;$('token').value='';await refresh()})
$('refresh').onclick=task(refresh)
for(const op of ['simulate','retry'])$(op).onclick=task(async()=>{const d=await api(op,{});await refresh();$('notice').textContent=d.count+' processed'})
task(async()=>{await times();for(const [key,values] of Object.entries({parent:options.families,grade:options.grades,session:options.sessions}))fill(key,values);$('grade').value='Class 5';render()})()
