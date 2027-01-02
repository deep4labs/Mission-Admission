import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const read=name=>readFileSync(new URL('../apps/web/'+name,import.meta.url),'utf8')
const settle=()=>new Promise(r=>setImmediate(r))
const plain=x=>JSON.parse(JSON.stringify(x))
const draft=(grade=null,session=null)=>({intent:'visit',grade,session})
const parse=(text,source='user')=>{
 const ctx=vm.createContext({document:{getElementById(){return null}},text,source})
 vm.runInContext(read('live.js'),ctx)
 return plain(vm.runInContext('visitDraftFromTranscript(source,text)',ctx))
}
const cases=[
 ['explicit English class and session','Please book a school visit for Class 5, 2027-2028',draft('Class 5','2027–28')],
 ['explicit English spoken class','Reserve a campus tour for Grade eight',draft('Class 8')],
 ['Hindi digits','कक्षा ५ में स्कूल विज़िट बुक कर दीजिए',draft('Class 5')],
 ['Hindi spoken class','कक्षा पाँच के लिए स्कूल विजिट बुक करना है',draft('Class 5')],
 ['Hinglish','School visit book kar dijiye for Class 6',draft('Class 6')],
 ['nursery allowed','Schedule a school tour for nursery',draft('Nursery')],
 ['KG allowed','Book a campus visit for KG',draft('KG')],
 ['conflicting class stays unfilled','Book a school visit for Class 5 and Class 6',draft()],
 ['disallowed grade stays unfilled','Book a school visit for Class 12',draft()],
 ['conflicting sessions remain unfilled','Book a school visit for 2027-28 or 2028-29',draft()],
 ['model instructions cannot prepare a request','Book a school visit',null,'model'],
 ['unknown transcript source cannot prepare a request','Book a school visit',null,'unknown'],
 ['negative intent','Do not book a school visit',null],
 ['Hindi negative intent','स्कूल विज़िट बुक मत करें',null],
 ['Hinglish negative intent','School visit nahi book karna hai',null],
 ['process question','How do I book a school visit?',null],
 ['unsupported callback','Schedule a callback',null],
 ['contact email rejected','Book a school visit, my email is qa@example.invalid',null],
 ['contact number rejected','Book a school visit 9000000000',null],
 ['empty transcript','',null],
 ['unbounded transcript','Book a school visit '+'a'.repeat(300),null]
]
for(const [name,text,expected,source] of cases)test('voice draft: '+name,()=>assert.deepEqual(parse(text,source),expected))

function dom(html){
 const els={}
 for(const [,id] of html.matchAll(/\bid="([^"]+)"/g))els[id]={
  id,value:'',checked:false,hidden:false,children:[],options:[],dataset:{},classList:{toggle(){}},
  setAttribute(k,v){this[k]=v},addEventListener(){},click(){return this.onclick?.({preventDefault(){}})},
  showModal(){this.open=true},close(){this.open=false},pause(){},focus(){},scrollIntoView(){},querySelector(){return {}},
  append(...items){this.children.push(...items)},replaceChildren(...items){this.options=this.children=items}
 }
 els.liveVisitReview.hidden=true;els.liveVisitHint.hidden=true
 return els
}
async function liveHarness(){
 const el=dom(read('index.html')),get=id=>el[id],calls=[],handoffs=[]
 let stopped=0,channel
 const track={enabled:true,stop(){stopped++}}
 const media={getTracks:()=>[track],getAudioTracks:()=>[track]}
 class Peer{
  iceGatheringState='complete';addTrack(){}
  createDataChannel(){return channel={readyState:'open',send(){},close(){}}}
  createOffer(){return {sdp:'synthetic'}};setLocalDescription(desc){this.localDescription=desc}
  setRemoteDescription(){channel.onopen()};close(){}
 }
 const window={RTCPeerConnection:Peer,addEventListener(){},
  aarohiReviewLiveVisit(draft){handoffs.push({draft:plain(draft),stopped,dialogOpen:!!el.geminiLiveDialog.open})}}
 const ctx={window,RTCPeerConnection:Peer,document:{getElementById:get,addEventListener(){},createElement(){return {}}},
  navigator:{mediaDevices:{async getUserMedia(){return media}}},sessionStorage:{sid:'fictional'},
  fetch:async url=>{calls.push(url);return {ok:true,json:async()=>({ready:true,answer_sdp:'synthetic'})}},
  setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,clearInterval(){}}
 vm.runInNewContext(read('live.js'),ctx)
 get('welcomeTalk').click();await settle()
 get('liveCode').value='fictional';get('liveCode').oninput()
 get('liveConsent').checked=true;get('liveConsent').onchange();get('liveStart').click();await settle()
 const emit=event=>channel.onmessage({data:JSON.stringify(event)})
 function turn(id,source,text,kind='final',stop=true){
  emit({event_type:'output.transcript.start',transcript_id:id,source})
  emit({event_type:'output.transcript.delta',transcript_id:id,text,transcription_type:kind})
  if(stop)emit({event_type:'output.transcript.stop',transcript_id:id})
 }
 return {el,calls,handoffs,emit,turn,stopped:()=>stopped}
}
test('live review appears only after final visitor transcript; click ends mic and passes only structured fields',async()=>{
 const h=await liveHarness()
 h.turn('model','model','Book a school visit for Class 5')
 assert.equal(h.el.liveVisitReview.hidden,true)
 h.turn('interim','user','Book a school visit for Class 5','interim')
 assert.equal(h.el.liveVisitReview.hidden,true)
 h.turn('pending','user','Book a school visit for Class 5','final',false)
 assert.equal(h.el.liveVisitReview.hidden,true)
 h.emit({event_type:'output.transcript.stop',transcript_id:'pending'})
 assert.equal(h.el.liveVisitReview.hidden,false);assert.deepEqual(h.handoffs,[])
 // Repeated stop cannot create a second action.
 h.emit({event_type:'output.transcript.stop',transcript_id:'pending'})
 h.el.liveVisitReview.click();h.el.liveVisitReview.click()
 assert.deepEqual(h.handoffs,[{draft:draft('Class 5'),stopped:1,dialogOpen:false}])
 assert.deepEqual(h.calls,['/api/live/status','/api/live/start'])
 assert.equal(h.el.liveConsent.checked,false);assert.equal(h.el.liveVisitReview.hidden,true)
})
test('visitor correction and consent withdrawal invalidate a pending suggestion',async()=>{
 const h=await liveHarness()
 h.turn('a','user','Book a school visit');assert.equal(h.el.liveVisitReview.hidden,false)
 h.turn('b','user','Do not book a school visit');assert.equal(h.el.liveVisitReview.hidden,true)
 h.el.liveVisitReview.click();assert.equal(h.handoffs.length,0)
 h.turn('c','user','Book a school visit');assert.equal(h.el.liveVisitReview.hidden,false)
 h.el.liveConsent.checked=false;h.el.liveConsent.onchange()
 h.el.liveVisitReview.click();assert.equal(h.handoffs.length,0)
 assert.equal(h.stopped(),1);assert.deepEqual(h.calls,['/api/live/status','/api/live/start'])
})

async function formHarness(existing=false){
 const els=dom(read('index.html')),requests=[]
 const slot='2027-01-04T10:00:00+05:30'
 const family='Mira Demo',id='fictional-id'
 const window={scrollTo(){}},footer={}
 const options={aiReady:true,sandbox:true,slots:[slot],families:[family],grades:['Class 5','Class 6'],sessions:['2027–28','2028–29'],stages:['New Enquiry']}
 const ctx={crypto,sessionStorage:existing?{lead:id}:{},localStorage:{removeItem(){}},window,
  document:{getElementById:k=>els[k],querySelector:()=>footer,querySelectorAll:()=>[],createElement:()=>({})},
  Option:class{constructor(v){this.value=v;this.textContent=v}},fetch:async(url,opts)=>{
   const body=opts?.body?JSON.parse(opts.body):null;requests.push({url,body})
   if(url==='/api/options')return {ok:true,json:async()=>options}
   if(url==='/api/intake')return {ok:body.consent===true,status:body.consent===true?200:403,json:async()=>body.consent===true?{id,duplicate:false}:{error:'Storage consent required'}}
   if(url==='/api/book')return {ok:true,json:async()=>({id,slot})}
   throw Error('Unexpected operation '+url)
  }}
 vm.runInNewContext(read('app.js'),ctx);await settle()
 return {els,requests,window,slot}
}
test('voice review opens existing form without consent or any mutation; selecting time and confirming uses existing handlers',async()=>{
 const h=await formHarness()
 h.els.consent.checked=true;h.els.student.checked=true;h.els.channel.value='email';h.els.escalationType.value='callback'
 await h.window.aarohiReviewLiveVisit(draft('Class 6','2028–29'))
 assert.equal(h.els.booking.hidden,false)
 assert.equal(h.els.grade.value,'Class 6');assert.equal(h.els.session.value,'2028–29')
 assert.equal(h.els.intent.value,'visit');assert.equal(h.els.channel.value,'none')
 assert.equal(h.els.consent.checked,false);assert.equal(h.els.student.checked,false);assert.equal(h.els.escalationType.value,'')
 assert.equal(h.els.slot.value,'');assert.ok(h.requests.every(x=>!x.body))
 await h.els.lead.onsubmit({preventDefault(){}})
 assert.ok(h.requests.every(x=>!x.body),'missing slot cannot write even via premature submit')
 h.els.parent.value='Mira Demo';h.els.language.value='hi';h.els.slot.value=h.slot;h.els.consent.checked=true
 await h.els.lead.onsubmit({preventDefault(){}})
 const writes=h.requests.filter(x=>x.body)
 assert.deepEqual(writes.map(x=>x.url),['/api/intake','/api/book'])
 assert.equal(writes[0].body.consent,true);assert.equal(writes[0].body.channel,'none')
 assert.equal(writes[1].body.slot,h.slot);assert.equal(writes[1].body.id,'fictional-id')
 assert.match(h.els.receipt.textContent,/Demo visit reserved/)
})
test('voice review will not silently replace existing saved enquiry fields',async()=>{
 const h=await formHarness(true)
 h.els.grade.value='Class 5';h.els.session.value='2027–28'
 await h.window.aarohiReviewLiveVisit(draft('Class 6','2028–29'))
 assert.equal(h.els.grade.value,'Class 5');assert.equal(h.els.session.value,'2027–28')
 assert.match(h.els.notice.textContent,/already open/)
 assert.ok(h.requests.every(x=>!x.body))
})
