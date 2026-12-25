import {test} from 'node:test'
import assert from 'node:assert/strict'
import {guardianTurn,normalizeGuardian} from '../packages/school-knowledge/guardian-intent.mjs'
import {deriveConversationState} from '../packages/school-knowledge/conversation-state.mjs'
import {build} from '../apps/api/server.mjs'
const turns=(...q)=>q.map(text=>({role:'user',text}))
const route=(q,lang='hi',prefix=[])=>{const h=turns(...prefix,q);return guardianTurn(h,lang,deriveConversationState(h,lang))}
const cases=[
 ['Hi!!!','hi','social',/नमस्कार/],
 ['Hello','en','social',/Hello/],
 ['नमस्ते।','hi','social',/नमस्कार/],
 ['Good morning!','hi','social',/सुप्रभात/],
 ["What's your name?",'en','social',/Aarohi/],
 ['What is your name','hi','social',/आरोही/],
 ['आपका नाम क्या है?','hi','social',/आरोही/],
 ['aapka naam kya hai','hinglish','social',/Aarohi/],
 ['How are you???','hi','social',/मैं ठीक हूँ/],
 ['how r u','en','social',/doing well/],
 ['आप कैसी हैं।','hi','social',/ठीक हूँ/],
 ['Kaise ho','hinglish','social',/theek hoon/],
 ['Hey how are you whats your name','en','social',/Aarohi.*doing well/],
 ['Hi! What is your name? How are you?','hi','social',/आरोही.*ठीक हूँ/],
 ['Are you a robot?','en','social',/AI receptionist/],
 ['Thank you!','hi','social',/स्वागत/],
 ['Bye','en','social',/lovely speaking/],
 ['What can you do?','hi','help',/दाखिले.*फीस/],
 ['School ka naam?','hinglish','identity',/Sunrise Demo School/],
 ['hello fees?','hi','fees',/नमस्कार.*फीस/],
 ['What documents?','en','documents',/Typical documents/],
 ['school visit','hi','visit',/डेमो स्कूल विज़िट/],
 ['Call me','en','counsellor',/no actual call/],
 ['School bus route?','hi','transport',/रूट/],
 ['What time does school open?','en','timings',/hours/],
 ['स्कूल कहाँ है?','hi','location',/लोकेशन/],
 ['CBSE board?','en','facilities',/board/],
 ['My child already studies here, complaint.','en','support',/administration/],
 ['मेरे बच्चे की शिकायत है','hi','support',/स्कूल प्रशासन/],
 ['I do not want admission','en','social',/Of course/],
 ['xyz abc?','hi','clarify',/समझ नहीं पाई/],
 ['कक्षा ५ में दाखिला चाहिए','hi','admission',/कक्षा 5/],
 ['Class 5 admission','en','admission',/Class 5/],
 ['Nursery admission','en','admission',/Nursery/],
 ['fees?','hi','fees',/फीस/]
]
for(const [q,lang,kind,pattern] of cases)test('guardian: '+q,()=>{const x=route(q,lang);assert.equal(x.kind,kind);assert.match(x.reply,pattern)})
test('social questions after fees are not sticky and do not trigger a form',()=>{for(const q of ['Hi','Your name?','How are you','Thanks']){const x=route(q,'en',['class 5 admission','fees?']);assert.equal(x.kind,'social');assert.equal(x.action,undefined);assert.doesNotMatch(x.reply,/tuition|Nursery through/)}})
test('unknown question after fees asks clarification rather than assuming fees',()=>assert.equal(route('purple elephant?','hi',['class 5 admission','fees']).kind,'clarify'))
test('genuine short fee follow-up preserves class',()=>{const x=route('और कितनी?','hi',['कक्षा 5 में दाखिला','फीस?']);assert.equal(x.kind,'fees');assert.match(x.reply,/कक्षा 5/)})
test('punctuation and speech text are normalized without stripping Devanagari vowels',()=>assert.equal(normalizeGuardian('नमस्ते…  फीस？！'),'नमस्ते फीस'))
test('HTTP latest intent replies use no AI consent and no false handoff',async t=>{
 const server=build({});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close())
 const base='http://127.0.0.1:'+server.address().port
 const history=turns('Class 5 admission','fees?','What is your name?')
 const response=await fetch(base+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session_id:crypto.randomUUID(),history,language:'hi',allowAI:false})})
 assert.equal(response.status,200)
 const result=await response.json();assert.equal(result.handoff,false);assert.equal(result.action,null);assert.equal(result.grade,'Class 5');assert.match(result.reply,/आरोही/)
})
test('guardian says they are fine, keep ordinary conversation',()=>assert.match(route("I'm fine!",'en').reply,/Glad to hear/))
test('two school questions separated by punctuation are both answered',()=>{const a=route('Hello! Fees? School visit?','en',['Class 5 admission']);assert.match(a.reply,/fees/);assert.match(a.reply,/visit slot/);assert.equal(a.action,'visit')})
test('an out-of-range class does not silently inherit a prior class',()=>assert.match(route('class 9 admission','en',['Class 5 admission']).reply,/not included/))
test('direct amount follow-up is concise, not a repeated fee overview',()=>{const x=route('और कितनी?','hi',['कक्षा 5 में दाखिला','फीस?']);assert.match(x.reply,/सही फीस की रकम/);assert.doesNotMatch(x.reply,/रजिस्ट्रेशन/);assert.equal(x.immediate,true)})
test('yes to fee checklist delivers actual checklist',()=>{const h=[...turns('कक्षा 5 में दाखिला','Fees?'),{role:'model',text:'क्या आपको फीस की चेकलिस्ट चाहिए?'},{role:'user',text:'हाँ!'}];const x=guardianTurn(h,'hi',deriveConversationState(h,'hi'));assert.match(x.reply,/मासिक ट्यूशन/);assert.equal(x.kind,'fees')})
test('thanks does not repeat the generic opening',()=>assert.equal(route('Thank you','en',['Class 5 admission']).reply,'You’re welcome!'))
