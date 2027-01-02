// Deterministic, fictional-only visit dialogue. No model/provider call decides a booking.
// Only bounded synthetic choices are stored; the server owns every booking and receipt.
(() => {
 const aliases=['Mira Demo','Kabir Demo','Tara Demo','Dev Demo','Meera Demo']
 const grades=['Nursery','KG',...Array.from({length:8},(_,i)=>'Class '+(i+1))]
 const years=['2027–28','2028–29']
 const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[०-९]/g,c=>String('०१२३४५६७८९'.indexOf(c))).replace(/[’‘]/g,"'").trim()
 const clean=s=>normalize(s).replace(/[.!?।,]+$/g,'').trim()
 const negative=/\b(?:no|not|cancel|stop|don't|dont|nahi|nahin|mat|radd)\b|नहीं|नही|मत|रद्द|रुक/
 const question=/\?|\b(?:how|when|what|can you tell|kaise|kab|kya hai)\b|कैसे|कब|क्या है/
 const request=/\b(?:book|booking|reserve|schedule)\b|बुक|आरक्षित/
 const visit=/\b(?:visit|tour|campus|school)\b|विज़िट|विजिट|भ्रमण/
 const statusAsk=/\b(?:already|existing|status|my booking|my visit|check booking|booked)\b|पहले से|मेरी (?:बुकिंग|विज़िट|विजिट)|बुक हुई|स्थिति|स्टेटस/
 const confirm=/^(?:yes|yes confirm|yes book it|yes book|confirm|confirm booking|book it|i agree|haan|han|haa|haan book karo|haan confirm|हाँ|हां|जी हाँ|हाँ बुक करें|हां बुक करें|हाँ पक्का करें|हां पक्का करें|पक्का करें|बुक करें)$/
 const digits={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,ek:1,do:2,teen:3,char:4,chaar:4,panch:5,paanch:5,chhe:6,saat:7,aath:8,'एक':1,'दो':2,'तीन':3,'चार':4,'पांच':5,'पाँच':5,'छह':6,'सात':7,'आठ':8,nine:9,ten:10,eleven:11,twelve:12,nau:9,das:10,gyarah:11,barah:12,'नौ':9,'दस':10,'ग्यारह':11,'बारह':12}
 const privacy=s=>/@|(?:\d[ .-]*){7}/.test(s.replace(/\b202[78]\s*[-–—/]\s*(?:20)?(?:28|29)\b/g,' '))
 const slotLabel=slot=>new Date(slot).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})+' IST'
 const pick=(lang,en,hi,hinglish)=>lang==='en'?en:lang==='hinglish'?hinglish:hi
 const optionNumber=text=>{const v=clean(text).replace(/^(?:slot|option|number|विकल्प|समय|नंबर|स्लॉट)\s*/,'');return /^\d{1,2}$/.test(v)?Number(v):digits[v]||null}
 const onlyOne=values=>{const a=[...new Set(values)];return a.length===1?a[0]:null}
 function fields(text,stage){
  const s=normalize(text),out={}
  const parents=aliases.filter(v=>new RegExp('(?:^|\\s)'+v.toLowerCase()+'(?:\\s|$|[.,!?])').test(s))
  if(/कबीर\s*डेमो/.test(s))parents.push('Kabir Demo')
  if(/तारा\s*डेमो/.test(s))parents.push('Tara Demo')
  if(/देव\s*डेमो/.test(s))parents.push('Dev Demo')
  const parent=onlyOne(parents)
  if(parent)out.parent=parent
  else if(stage==='parent'&&aliases[optionNumber(s)-1]&&optionNumber(s))out.parent=aliases[optionNumber(s)-1]
  const classMatches=[]
  for(const m of s.matchAll(/(?:\bclass\b|\bgrade\b|कक्षा|क्लास)\s+(?:([1-8])(?!\d)|([a-z]+)|([\u0900-\u097f]+))/g)){
   const n=Number(m[1])||digits[m[2]||m[3]];if(n>=1&&n<=8)classMatches.push('Class '+n)
  }
  if(/\bnursery\b|नर्सरी/.test(s))classMatches.push('Nursery')
  if(/\bkg\b|केजी|के जी/.test(s))classMatches.push('KG')
  if(stage==='grade'&&/^[1-8]$/.test(clean(s)))classMatches.push('Class '+clean(s))
  if(stage==='grade'&&digits[clean(s)]>=1&&digits[clean(s)]<=8)classMatches.push('Class '+digits[clean(s)])
  const grade=onlyOne(classMatches);if(grade)out.grade=grade
  const sessions=[]
  for(const m of s.matchAll(/\b(2027|2028)\s*[-–—/]\s*(?:20)?(28|29)\b/g)){
   const year=m[1]+'–'+m[2];if(years.includes(year))sessions.push(year)
  }
  if(stage==='session'&&[1,2].includes(optionNumber(s)))sessions.push(years[optionNumber(s)-1])
  const session=onlyOne(sessions);if(session)out.session=session
  return out
 }
 function chooseSlot(text,slots){
  const s=clean(text),num=optionNumber(s)
  if(num)return slots[num-1]||null
  const normalized=s.replace(/\b(?:at|on|ist)\b|बजे|को/g,' ').replace(/\s+/g,' ').trim()
  const exact=slots.filter(slot=>clean(slotLabel(slot)).replace(/\bist\b/g,'').trim()===normalized)
  if(exact.length===1)return exact[0]
  // Natural date/time only if the currently offered selection resolves uniquely.
  const months=[['jan','january','जनवरी'],['feb','february','फरवरी'],['mar','march','मार्च'],['apr','april','अप्रैल'],['may','मई'],['jun','june','जून'],['jul','july','जुलाई'],['aug','august','अगस्त'],['sep','sept','september','सितंबर','सितम्बर'],['oct','october','अक्टूबर'],['nov','november','नवंबर','नवम्बर'],['dec','december','दिसंबर','दिसम्बर']]
  const named=months.flat().sort((a,b)=>b.length-a.length).join('|')
  const day=new RegExp('(?:^|\\s)(\\d{1,2})\\s*('+named+')(?:\\s|$)|(?:^|\\s)('+named+')\\s*(\\d{1,2})(?:\\s|$)').exec(s)
  const hour=/\b(\d{1,2})(?::00)?\s*(am|pm)\b|(?:सुबह|दोपहर)\s*(\d{1,2})|\b(\d{1,2})\s*(?:baje|बजे)/.exec(s)
  if(!day||!hour)return null
  const d=Number(day[1]||day[4]),month=months.findIndex(names=>names.includes(day[2]||day[3]))+1,h=Number(hour[1]||hour[3]||hour[4]),mer=hour[2]||(s.includes('सुबह')?'am':s.includes('दोपहर')?'pm':null)
  const matches=slots.filter(slot=>{
   const p=Object.fromEntries(new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'numeric',hour:'numeric',hour12:true}).formatToParts(new Date(slot)).map(x=>[x.type,x.value]))
   return Number(p.day)===d&&Number(p.month)===month&&Number(p.hour)===h&&(!mer||String(p.dayPeriod).toLowerCase()===mer)
  })
  return onlyOne(matches)
 }
 function factory(api,storage,getSession,getLanguage,uuid){
  let draft=null,listed=[]
  const key='aarohiVisitDraft'
  const refreshDraft=()=>{
   if(draft?.sid===getSession())return
   draft=null;listed=[]
   try{const raw=JSON.parse(storage[key]||'null');if(raw?.sid===getSession()&&['parent','grade','session','slot','confirm'].includes(raw.stage)){
    draft={sid:raw.sid,stage:raw.stage,parent:aliases.includes(raw.parent)?raw.parent:null,grade:grades.includes(raw.grade)?raw.grade:null,session:years.includes(raw.session)?raw.session:null,slot:typeof raw.slot==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(raw.slot)?raw.slot:null,request:typeof raw.request==='string'&&/^[a-f0-9-]{36}$/i.test(raw.request)?raw.request:null}
    // Slot index choices rely on the exact shown list; after refresh ask again.
    if(draft.stage==='slot')draft.slot=null
   }}catch{}
  }
  const save=()=>{if(draft)storage[key]=JSON.stringify(draft);else delete storage[key]}
  const reset=()=>{draft=null;listed=[];delete storage[key]}
  const say=(en,hi,hinglish)=>({handled:true,reply:pick(getLanguage(),en,hi,hinglish)})
  const showStatus=b=>{
   if(!b?.slot)return b?say('A demo enquiry exists, but no visit is reserved. Review it using the form, or begin a new fictional family.','डेमो पूछताछ पहले से है, लेकिन विज़िट बुक नहीं है। पुराने रिकॉर्ड के लिए फॉर्म देखें या नया काल्पनिक परिवार चुनें।','Demo enquiry pehle se hai, lekin visit book nahi hai. Form check karein ya nayi fictional family chunein.'):say('There is no saved visit for this session. Say “book a school visit” to start.','इस सेशन में कोई विज़िट बुक नहीं है। शुरू करने के लिए कहें, “स्कूल विज़िट बुक करें।”','Is session mein visit book nahi hai. Shuru karne ke liye “school visit book karo” boliye.')
   const time=slotLabel(b.slot),detail=[b.parent,b.grade,b.session,time].filter(Boolean).join(' · '),sync=b.pendingSync?' CRM mirror sync pending.':'',hiSync=b.pendingSync?' CRM की दूसरी कॉपी का सिंक बाकी है।':''
   return {...say('Existing demo visit: '+detail+'. No second booking was made.'+sync,'पहले से डेमो विज़िट बुक है: '+detail+'। दूसरी बुकिंग नहीं बनाई गई।'+hiSync,'Pehle se demo visit booked hai: '+detail+'. Doosri booking nahi banayi.'+sync),id:b.id,booked:true}
  }
  async function status(){return (await api('visit-status',{})).booking}
  async function times(){listed=(await api('options')).slots.filter(x=>typeof x==='string');return listed}
  async function next(){
   if(!draft.parent){draft.stage='parent';save();const choices=aliases.map((a,i)=>(i+1)+'. '+a).join(' · ');return say('Which fictional parent? '+choices,'कौन-सा काल्पनिक अभिभावक? '+choices,'Kaunsa fictional parent? '+choices)}
   if(!draft.grade){draft.stage='grade';save();return say('Which class: Nursery, KG, or Class 1–8?','कौन-सी कक्षा: नर्सरी, KG या कक्षा 1–8?','Kaunsi class: Nursery, KG, ya Class 1–8?')}
   if(!draft.session){draft.stage='session';save();return say('Which academic session: 1. 2027–28 or 2. 2028–29?','कौन-सा सत्र: 1. 2027–28 या 2. 2028–29?','Kaunsa session: 1. 2027–28 ya 2. 2028–29?')}
   if(!draft.slot){draft.stage='slot';await times();save();if(!listed.length)return say('No sample visit slots are available. Nothing has been booked.','अभी कोई डेमो समय उपलब्ध नहीं है। कुछ बुक नहीं किया गया।','Abhi koi demo slot available nahi. Kuch book nahi hua.')
    const choices=listed.map((a,i)=>(i+1)+'. '+slotLabel(a)).join('\n')
    return say('Which available visit time? Reply with the number or exact date and time. Times in IST.\n'+choices,'कौन-सा उपलब्ध समय चाहिए? नंबर या तारीख और समय बताएं। समय IST में है।\n'+choices,'Kaunsa available visit slot? Number ya exact date aur time batayein. IST.\n'+choices)}
   draft.stage='confirm';save()
   const detail=[draft.parent,draft.grade,draft.session,slotLabel(draft.slot)].join(' · ')
   return {...say('Please confirm '+detail+'. This is fictional; may I save this demo enquiry and reserve the time for up to 30 days, with no contact or external message? Reply exactly “yes” to confirm, or “no” to stop.','पुष्टि करें: '+detail+'। यह काल्पनिक डेमो है। क्या मैं इसे 30 दिन तक सेव करके यह समय बुक कर दूं? कोई संपर्क या बाहरी संदेश नहीं भेजा जाएगा। पुष्टि के लिए “हाँ”, रोकने के लिए “नहीं” लिखें।','Confirm karein: '+detail+'. Yeh fictional demo hai. Kya main 30 din tak save karke ye time reserve kar doon? Koi contact ya external message nahi jayega. “Haan” confirm ya “nahi” stop.'),awaitingConfirmation:true}
  }
  async function handle(input,context={}){
   refreshDraft();const raw=String(input||''),s=normalize(raw),c=clean(raw)
   // A principal meeting must not initiate or advance a campus-visit booking.
   if(/\b(?:principal|headmaster|headmistress)\b|प्रिंसिपल|प्रधानाचार्य|प्रधानाचार्या/u.test(s)){if(draft)reset();return null}
   const looksVisit=(request.test(s)&&visit.test(s)&&!question.test(s))||/^(?:book(?:ing)?\s*(?:karo|kar do|kar dijiye|please)|बुक(?:िंग)?\s*(?:करो|कर दो|करें|कर दीजिए))$/.test(c)
   const askStatus=statusAsk.test(s)&&(request.test(s)||visit.test(s)||/बुक हुई/.test(s))
   if(!draft&&!looksVisit&&!askStatus)return null
   if(privacy(s))return {...say('Please use only the offered fictional aliases; do not share contact details. Nothing was saved.','केवल दिए गए काल्पनिक नाम इस्तेमाल करें। निजी संपर्क जानकारी न दें। कुछ सेव नहीं किया गया।','Sirf sample aliases use karein. Contact details na dein. Kuch save nahi hua.'),omit:true}
   if(negative.test(s)){
    if(draft){reset();return say('Stopped. No new booking was made.','रोक दिया। कोई नई बुकिंग नहीं हुई।','Rok diya. Koi nayi booking nahi hui.')}
    if(askStatus||looksVisit)return say('I will not book or change anything. Check your existing visit using “booking status”.','मैं कोई बुकिंग या बदलाव नहीं करूंगी। पहले से बुक विज़िट के लिए “बुकिंग स्टेटस” पूछें।','Main kuch book ya change nahi karungi. Existing visit ke liye booking status poochein.')
   }
   if(askStatus){const result=await status();if(result?.slot)reset();return showStatus(result)}
   if(!draft){
    const existing=await status();if(existing)return showStatus(existing)
    if(context.native&&!context.isCurrent?.())return null
    draft={sid:getSession(),parent:null,grade:null,session:null,slot:null,request:null,stage:'parent'}
   }
   if(question.test(s)&&!looksVisit)return next()
   const nativeExplicit=context.native&&/^(?:yes|haan|han|हाँ|हां)\b|^(?:हाँ|हां)/.test(c)&&/30|thirty|तीस/.test(s)&&/save|store|सेव|सहेज/.test(s)&&/book|reserve|बुक/.test(s)
   if(draft.stage==='confirm'&&(confirm.test(c)||nativeExplicit)){
    // A native yes alone is valid only after the full consent prompt was sent
    // and model transcript confirms it was spoken. The model never authorizes
    // a write. Explicit full voice consent is accepted after the displayed prompt.
    if(context.native&&!context.canConfirm?.(!!nativeExplicit))return next()
    const existing=await status();if(existing){reset();return showStatus(existing)}
    if(context.native&&!context.canConfirm?.(!!nativeExplicit))return next()
    const data={parent:draft.parent,grade:draft.grade,session:draft.session,language:getLanguage(),slot:draft.slot,consent:true,request_id:draft.request||uuid()}
    draft.request=data.request_id;save()
    try{
     const b=await api('visit-confirm',data);reset()
     if(b.existing)return showStatus(b)
     const time=slotLabel(b.slot),detail=[b.parent,b.grade,b.session,time].join(' · '),sync=b.pendingSync?' CRM mirror sync pending.':'',hiSync=b.pendingSync?' CRM की दूसरी कॉपी का सिंक बाकी है।':''
     return {...say('Demo visit booked in the CRM: '+detail+'. No external contact or message.'+sync,'CRM में डेमो विज़िट बुक हो गई: '+detail+'। कोई बाहरी संपर्क या संदेश नहीं।'+hiSync,'CRM mein demo visit book ho gayi: '+detail+'. Koi external contact ya message nahi.'+sync),id:b.id,booked:true}
    }catch(error){
     // A lost response may already be committed: read back before another attempt.
     try{const saved=await status();if(saved?.slot){reset();return showStatus(saved)}}catch{}
     if(error.status===409){draft.slot=null;draft.request=null;return next()}
     return say('I cannot confirm the result yet. Ask for booking status before trying again. Nothing is claimed as booked.','अभी नतीजे की पुष्टि नहीं हो सकी। फिर कोशिश करने से पहले बुकिंग स्टेटस पूछें। मैं अभी बुकिंग का दावा नहीं कर रही।','Abhi result confirm nahi hua. Retry se pehle booking status poochein; main booking ka dawa nahi kar rahi.')
    }
   }
   if(draft.stage==='confirm'&&/\b(?:change|different|other|correct)\b|बदल|दूसरा|सुधार/.test(s)){draft.slot=null;draft.request=null}
   const data=fields(s,draft.stage),changed=Object.keys(data).some(k=>draft[k]!==data[k])
   if(changed){Object.assign(draft,data);draft.slot=null;draft.request=null}
   if(draft.stage==='slot'&&!changed){if(!listed.length){await times();return next()}const selected=chooseSlot(s,listed);if(selected){draft.slot=selected;draft.request=null}}
   return next()
  }
  return {handle,reset}
 }

 // Native Events data-channel adapter. A model function_call can only request
 // the authoritative reply to ONE completed user transcript, never write data.
 // Exact outgoing function_result follows Gemini Live Interactions tool protocol.
 function nativeTool({process,send,isActive,onGuidance=()=>{}}){
  let current=null,generation=0
  const seenCalls=new Set(),seenTurns=new Set()
  const validId=id=>typeof id==='string'&&id.length>0&&id.length<=128&&/^[\x21-\x7e]+$/.test(id)
  function active(turn){return isActive()&&current===turn&&turn.generation===generation}
  function emit(call,result,error=false){
   if(!isActive())return false
   try{send({event_type:'function_result',call_id:call.call_id,name:call.name,is_error:error,result});return true}catch{return false}
  }
  function flush(turn){
   if(!active(turn)||!turn.done)return
   for(const call of turn.calls.splice(0)){
    clearTimeout(call.timer)
    if(!turn.result?.handled){emit(call,{message:'No actionable booking dialogue in the latest finalized user turn. Do not claim a reservation.'},true);continue}
    const r=turn.result
    if(emit(call,{reply:r.reply.replace(/लिखें/g,'बोलें'),booking_confirmed:r.booked===true,awaiting_confirmation:r.awaitingConfirmation===true}))turn.delivered=true
   }
  }
  function begin(id){
   if(!isActive()||!validId(id)||seenTurns.has(id)||seenTurns.size>=48)return
   seenTurns.add(id)
   const previous=current
   if(previous)for(const c of previous.calls.splice(0)){clearTimeout(c.timer);emit(c,{message:'Previous user turn interrupted. Ask for booking status if uncertain.'},true)}
   current={id,generation,done:false,started:false,calls:[],result:null,delivered:false,spoken:false,consentPrompt:previous?.result?.awaitingConfirmation===true&&previous.delivered===true,consentSpoken:previous?.spoken===true}
  }
  async function finish(id,text){
   const turn=current
   if(!turn||turn.id!==id||turn.started||!active(turn)||typeof text!=='string'||!text.trim()||text.length>300)return
   turn.started=true
   try{
    const result=await process(text,{native:true,isCurrent:()=>active(turn),canConfirm:explicit=>active(turn)&&turn.consentPrompt&&(explicit||turn.consentSpoken)})
    if(!active(turn))return
    turn.result=result||null;turn.done=true
    if(result?.handled)onGuidance(result)
   }catch{
    if(!active(turn))return
    turn.result={handled:true,reply:'Booking status is unconfirmed. Do not claim the visit was booked. Ask the visitor to check booking status.'};turn.done=true
   }
   flush(turn)
  }
  function modelFinal(text){
   if(!current?.result?.awaitingConfirmation||!current.delivered||typeof text!=='string')return
   const s=normalize(text)
   // The transcript is evidence the consent question was read, not approval.
   // Only a separate newer final USER transcript can confirm.
   current.spoken=/confirm|may i|do you agree|permission|consent|पुष्टि|क्या मैं|सहमति|kya main/.test(s)&&/\b(?:30|thirty|tees)\b|तीस/.test(s)&&/save|store|retain|सेव|सहेज|संग्रह/.test(s)&&/book|reserv|बुक|आरक्षित/.test(s)&&/no (?:contact|external|messages)|without contact|koi (?:contact|external)|कोई (?:संपर्क|बाहरी)|संपर्क नहीं/.test(s)
  }
  function call(event){
   if(!isActive()||!validId(event?.call_id)||!validId(event?.name)||seenCalls.has(event.call_id)||seenCalls.size>=64)return
   seenCalls.add(event.call_id)
   let args=event.arguments??{}
   try{if(typeof args==='string')args=JSON.parse(args)}catch{args=null}
   if(event.name!=='school_visit_dialogue'||!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length!==0){
    emit(event,{message:'Unknown tool or unexpected input. No write is authorized through this tool.'},true);return
   }
   if(!current||!active(current)){emit(event,{message:'Wait for a finalized visitor transcript. No reservation made.'},true);return}
   const turn=current,entry={call_id:event.call_id,name:event.name,timer:null}
   turn.calls.push(entry)
   if(!turn.done)entry.timer=setTimeout(()=>{
    const i=turn.calls.indexOf(entry);if(i<0||!active(turn))return
    turn.calls.splice(i,1);emit(entry,{message:'The finalized booking reply is not available yet. Do not claim success; ask for booking status.'},true)
   },15000)
   flush(turn)
  }
  return {begin,finish,modelFinal,call,reset(){if(current)for(const c of current.calls)clearTimeout(c.timer);generation++;current=null;seenCalls.clear();seenTurns.clear()}}
 }
 globalThis.aarohiCreateNativeVisitTool=nativeTool

 globalThis.aarohiCreateVisitDialogue=factory
})()
