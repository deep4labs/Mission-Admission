const $=id=>document.getElementById(id),uuid=()=>crypto.randomUUID()
let sid=sessionStorage.sid||uuid(),id=sessionStorage.lead,access='',options,conversationState={}
sessionStorage.sid=sid
let turns=JSON.parse(localStorage.agyanChat||'[]')
$('memory').checked=!!localStorage.agyanChat
async function api(op,data){
 const response=await fetch('/api/'+op,data?{method:'POST',headers:{'Content-Type':'application/json',...(access?{Authorization:'Bearer '+access}:{})},body:JSON.stringify({session_id:sid,request_id:uuid(),...data})}:{})
 const result=await response.json()
 if(!response.ok)throw Error(result.error)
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
 if(!options.aiReady)$('aiLabel').hidden=true
 if(options.sandbox){
 $('token').hidden=true
 $('login').querySelector('button').textContent='View my demo workspace'
 $('logout').textContent='Close dashboard'
 document.querySelector('footer').textContent='अGyan360 · Isolated SQLite workspace · Fictional records · No external messages'
 }}
function render(){
 turns=turns.slice(-20)
 if($('memory').checked)localStorage.agyanChat=JSON.stringify(turns)
 else localStorage.removeItem('agyanChat')
 $('log').replaceChildren()
 for(const t of turns.length?turns:[{text:'नमस्ते! मैं आरोही हूँ। किस कक्षा में दाखिला चाहते हैं?',role:'model'}]){
 const p=document.createElement('p');p.className=t.role;p.textContent=(t.engine?t.engine+' · ':'')+t.text;$('log').append(p)
 }
 $('log').scrollTop=$('log').scrollHeight
 $('optout').disabled=$('erase').disabled=!id
}
$('ai').checked=false
let voiceState='ready'
function setVoice(state){
 voiceState=state
 const labels={ready:'● तैयार · Ready',listening:'● सुन रही हूँ · Listening',thinking:'● सोच रही हूँ · Thinking',speaking:'● बोल रही हूँ · Speaking'}
 $('voiceStatus').textContent=labels[state]||labels.ready
 for(const el of document.querySelectorAll('[data-voice]'))el.classList.toggle('active',el.dataset.voice===state)
}
function showScreen(screen){
 if(screen!=='staff')lock()
 $('portal').hidden=screen==='staff'
 $('admin').hidden=screen!=='staff'
 $('reception').hidden=screen!=='reception'
 $('booking').hidden=screen!=='booking'
 for(const [id,target] of [['home','reception'],['bookingNav','booking'],['desk','staff']])$(id).setAttribute('aria-pressed',String(screen===target))
}
let busy=false
async function send(text,mode='text'){
 if(busy||!text.trim())return
 busy=true
 setVoice('thinking')
 try{
 const before=sid
 const history=[...turns,{role:'user',text}].slice(-20)
 const d=await api('chat',{history,state:conversationState,language:$('language').value,mode,allowAI:$('ai').checked})
 if(before!==sid)return
 conversationState=d.state||conversationState;turns=[...history,{role:'model',text:d.reply,engine:d.engine}];render()
 if(options.grades.includes(d.grade))$('grade').value=d.grade
 if(d.session)$('session').value=d.session
 if(d.action==='visit'||d.handoff){const visit=d.action==='visit'||/visit|tour|विज़िट|स्कूल आना/i.test(text);$('intent').value=visit?'visit':'counsellor';$('intent').onchange();showScreen('booking');if(visit){$('times').hidden=false;$('lead').scrollIntoView({behavior:'smooth',block:'center'});$('slot').focus({preventScroll:true})}else{$('lead').scrollIntoView({behavior:'smooth',block:'center'})}}
 $('question').value=''
 if(mode==='voice'&&'speechSynthesis'in window){
 const u=new SpeechSynthesisUtterance(d.reply);u.lang=$('language').value==='en'?'en-IN':'hi-IN';u.rate=.95;u.onend=u.onerror=()=>setVoice('ready');setVoice('speaking');speechSynthesis.speak(u)}
 }finally{busy=false;if(voiceState!=='speaking')setVoice('ready')}
}
$('memory').onchange=render
$('chat').onsubmit=task(()=>send($('question').value))
for(const button of $('chips').children)button.onclick=task(()=>send(button.textContent))
$('stop').onclick=()=>{window.speechSynthesis?.cancel();setVoice('ready')}
$('mic').onclick=task(()=>{
 const R=window.SpeechRecognition||window.webkitSpeechRecognition
 if(!R)throw Error('Voice unavailable. Please type.')
 const r=new R();r.lang=$('language').value==='en'?'en-IN':'hi-IN'
 r.onresult=e=>task(()=>send(e.results[0][0].transcript,'voice'))()
 r.onstart=()=>setVoice('listening')
 r.onend=()=>{if(voiceState==='listening')setVoice('ready')}
 r.onerror=()=>{$('notice').textContent='Please retry or type your question.';setVoice('ready')}
 r.start()
})
$('clear').onclick=()=>{turns=[];conversationState={};$('memory').checked=false;render();$('stop').click()}
$('intent').onchange=()=>$('times').hidden=$('intent').value!=='visit'
$('lead').onsubmit=task(async()=>{
 const data=Object.fromEntries(['parent','grade','language','session','intent','channel'].map(k=>[k,$(k).value]))
 data.fail=$('fail').checked
 const answer=await api('intake',{...data,consent:$('consent').checked,student:$('student').checked,studentConsent:$('student').checked})
 id=sessionStorage.lead=answer.id;render()
 $('receipt').textContent=answer.duplicate?'Existing enquiry found. Contact settings unchanged.':'Sample enquiry saved.'
 if(answer.slot){$('receipt').textContent+=' Existing visit · '+localTime(answer.slot);return}
 if(data.intent!=='enquiry'&&!data.fail){
 if(!answer.owner)await api('handoff',{id,owner:'Anita'});$('receipt').textContent+=' Assigned to '+(answer.owner||'Anita')+'.'
 if(data.intent==='visit'){
 const result=await api('book',{id,slot:$('slot').value})
 $('receipt').textContent+=' Demo visit reserved · '+localTime(result.slot);await times()
 }}
 if(data.fail&&!answer.duplicate)$('receipt').textContent+=' CRM sync pending. Check sync queue in staff desk. No visit or callback was arranged.'
})
$('optout').onclick=task(async()=>{await api('optout',{id});$('receipt').textContent='Contact stopped. No further reminders.'})
$('reset').onclick=()=>{delete sessionStorage.lead;id=null;sid=sessionStorage.sid=uuid();$('lead').reset();$('ai').checked=false;$('grade').value='Class 5';$('receipt').textContent='';$('clear').click();$('intent').onchange();task(times)()}
$('erase').onclick=task(async()=>{await api('erase',{id});$('reset').click();$('notice').textContent='Enquiry erased.'})
function lock(){access='';$('dashboard').hidden=true;$('login').hidden=false;for(const k of ['records','metrics','activity'])$(k).replaceChildren()}
$('home').onclick=()=>{showScreen('reception');task(times)()}
$('bookingNav').onclick=$('bookFromReception').onclick=$('staffBooking').onclick=()=>{showScreen('booking');window.scrollTo({top:0,behavior:'smooth'})}
$('backReception').onclick=$('staffHome').onclick=$('home').onclick
$('desk').onclick=()=>{showScreen('staff');window.scrollTo({top:0,behavior:'smooth'})}
$('chooseCounsellor').onclick=()=>{$('intent').value='counsellor';$('intent').onchange();$('parent').focus()}
const brandLink=document.querySelector?.('.brand');if(brandLink)brandLink.onclick=e=>{e.preventDefault();$('home').click()}
$('logout').onclick=lock
async function refresh(){
 const d=await api('report',{})
 $('login').hidden=true;$('dashboard').hidden=false
 $('metrics').replaceChildren();$('records').replaceChildren()
 for(const value of [d.leads.length+(d.leads.length===1?' enquiry':' enquiries'),...(d.storage==='SQLite'?[d.crmRows+(d.crmRows===1?' CRM row':' CRM rows')]:[]),d.visits+(d.visits===1?' visit':' visits'),d.conversion+'% enrolled',d.errors.length+' pending sync']){
 const el=document.createElement('div');el.className='stat';el.textContent=value;$('metrics').append(el)}
 for(const l of d.leads){
 const row=document.createElement('section')
 for(const t of [l.parent_name+' · '+l.lead_status,l.summary+' · '+l.priority+' priority',l.assigned_counsellor||'Unassigned',l.slot?'Visit · '+localTime(l.slot):'',l.next_action+' · '+(l.next_followup_at?localTime(l.next_followup_at):'No reminder'),d.errors.find(e=>e.id===l.id)?.reason]){
 if(t){const p=document.createElement('p');p.textContent=options.sandbox?t.replace('Simulated CRM timeout','Injected sync failure'):t;row.append(p)}}
 if(l.slot)row.append(appointment(l),document.createElement('br'))
 const action=(label,op,data)=>{const button=document.createElement('button');button.textContent=label
 button.onclick=task(async()=>{await api(op,{id:l.id,...data});await refresh()});row.append(button)}
 const stage=options.stages[options.stages.indexOf(l.lead_status)+1]
 for(const owner of ['Anita','Ravi'])action('Assign '+owner,'assign',{owner})
 if(stage)action('Move to '+stage,'advance',{stage})
 $('records').append(row)
 }
 $('activity').textContent=d.events.slice().reverse().map(e=>e.at.slice(11,16)+' UTC · '+e.id.slice(0,6)+' · '+(options.sandbox?e.type.replace('Demo CRM synced','Staging CRM synced'):e.type)).join('\n')
}
$('login').onsubmit=task(async()=>{access=$('token').value;$('token').value='';await refresh()})
$('refresh').onclick=task(refresh)
for(const op of ['simulate','retry'])$(op).onclick=task(async()=>{const d=await api(op,{});await refresh();$('notice').textContent=d.count+' processed'})
task(async()=>{await times();for(const [key,values] of Object.entries({parent:options.families,grade:options.grades,session:options.sessions}))fill(key,values);$('grade').value='Class 5';render()})()
