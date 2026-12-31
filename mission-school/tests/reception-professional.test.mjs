import test from 'node:test'
import assert from 'node:assert/strict'
import {receptionTurn} from '../packages/school-knowledge/reception.mjs'

const turn=(text,language='hi',prior={})=>receptionTurn([{role:'user',text}],language,prior)

test('interruptions and active listening pause the receptionist without an admissions pitch',()=>{
 for(const text of ['अरे मेरी बात तो सुनिए','आप मेरी बात समझ नहीं रही हैं','रुकिए जरा']){
  const r=turn(text)
  assert.match(r.reply,/सुन|रुक|माफ़|बात/i)
  assert.doesNotMatch(r.reply,/दाखिले की प्रक्रिया|फॉर्म भरें|कक्षा बताइए/)
 }
})

test('fee objections respond empathetically and never invent discounts or payment policy',()=>{
 for(const text of ['इतनी महंगी फीस क्यों है?','अभी पैसे की थोड़ी दिक्कत है']){
  const r=turn(text)
  assert.match(r.reply,/समझ|चिंता|फीस|खर्च/)
  assert.match(r.reply,/पुष्टि|लिखित/)
  assert.doesNotMatch(r.reply,/छूट मिलेगी|किस्त मिल जाएगी|discount guaranteed|we offer a concession/)
 }
})

test('guardian decision to think is respected without a follow-up question or contact promise',()=>{
 const r=turn('मैं सोचकर बताऊंगा')
 assert.match(r.reply,/आराम से सोचिए|कोई अनुरोध|कोई संपर्क/)
 assert.doesNotMatch(r.reply,/[?？]|फॉर्म|कॉल करूँगी|बुकिंग करूँगी/)
 assert.equal(r.action,null)
})

test('comparing a cheaper other school is treated as a fair choice, not a sales objection',()=>{
 const r=turn('दूसरे स्कूल में फीस कम है')
 assert.match(r.reply,/उचित तुलना|तुलना/)
 assert.match(r.reply,/कुल सालाना खर्च|total annual cost/)
 assert.doesNotMatch(r.reply,/हमारा स्कूल बेहतर|दूसरे स्कूल खराब|छूट मिलेगी/)
})

test('robot identity question is answered transparently',()=>{
 const r=turn('आप मशीन हो क्या?')
 assert.match(r.reply,/AI रिसेप्शनिस्ट|AI receptionist/)
 assert.match(r.reply,/इंसान नहीं|not a human/)
})

test('topic pivot politely invites the guardian to continue and avoids pitching',()=>{
 const r=turn('अच्छा छोड़िए दूसरी बात बताइए')
 assert.match(r.reply,/दूसरी बात बताइए|What would you like to talk about instead/)
 assert.doesNotMatch(r.reply,/दाखिले|admission|फॉर्म भर/)
})

test('self-correction and respectful disagreement acknowledge misunderstanding',()=>{
 const r=turn('आप गलत समझ रही हैं')
 assert.match(r.reply,/गलत समझ|misunderstood/)
 assert.match(r.reply,/अपने शब्दों में|your own words/)
})

test('human counsellor escalation is offered honestly as a demo option',()=>{
 const r=turn('I want to speak to a human counsellor','en')
 assert.match(r.reply,/demo counsellor|demo form/)
 assert.match(r.reply,/no real transfer|real transfer has not/i)
 assert.equal(r.action,'counsellor')
})

test('Hinglish fee concerns and pause are understood',()=>{
 assert.match(turn('fees bahut expensive hain','hinglish').reply,/budget|fees|kharcha/i)
 assert.match(turn('main soch kar bataunga','hinglish').reply,/sochiye|request|contact/i)
})


test('fee-only worry uses topic-specific empathy and the verified fee boundary in Hindi, Hinglish and English',()=>{
 const cases=[
  ['hi','मुझे कक्षा 6 की फीस की चिंता है, कितनी फीस होगी?',/फीस की चिंता/,/फीस की सही रकम सत्यापित नहीं/,/सुरक्षित और सहज|शिक्षक की मदद/],
  ['hinglish','Class 6 ki fees ko lekar chinta hai',/Fees ki chinta/,/Exact fees verified nahi/,/safe aur comfortable|teacher support/],
  ['en','I am worried about Class 6 fees',/concern about the fees/,/exact fee is unverified/i,/safe and comfortable|teacher support/i],
 ]
 for(const [lang,q,empathy,boundary,offTopic] of cases){
  const r=turn(q,lang)
  assert.equal(r.state.grade,'Class 6')
  assert.equal(r.kind,'empathy')
  assert.deepEqual(r.knowledge.map(k=>k.topic),['fees'])
  assert.equal(r.knowledge[0].approval,'pending-approval')
  assert.equal(r.action,null)
  assert.match(r.reply,empathy)
  assert.match(r.reply,boundary)
  assert.doesNotMatch(r.reply,offTopic)
 }
})

test('general child anxiety and genuinely mixed safety and fee concerns retain wellbeing advice',()=>{
 const generic=turn('I am worried about my child','en')
 assert.match(generic.reply,/safe and comfortable/)
 const mixed=turn('मुझे अपने बच्चे की सुरक्षा और कक्षा 6 की फीस की चिंता है')
 assert.deepEqual(mixed.knowledge.map(k=>k.topic),['safety','fees'])
 assert.match(mixed.reply,/सुरक्षित और सहज/)
 assert.match(mixed.reply,/फीस की सही रकम सत्यापित नहीं/)
 assert.equal(mixed.action,null)
})
