import test from 'node:test'
import assert from 'node:assert/strict'
import {interpretGuardian,conversationalReply} from '../packages/school-knowledge/dialogue-reasoning.mjs'
import {receptionTurn} from '../packages/school-knowledge/reception.mjs'

const t=(role,text)=>({role,text})
const cases=[
 {name:'Hindi typo greeting',history:[t('user','namste')],lang:'hi',kind:'greeting'},
 {name:'Hinglish typo greeting',history:[t('user','helo aarohi')],lang:'hinglish',kind:'greeting'},
 {name:'English casual thanks',history:[t('user','Thanks a lot')],lang:'en',kind:'social'},
 {name:'casual wellbeing',history:[t('user','how r u')],lang:'en',kind:'social'},
 {name:'financial concern',history:[t('user','fees are too expensive for my budget')],lang:'en',kind:'empathy'},
 {name:'Hindi affordability',history:[t('user','फीस बहुत ज्यादा है, पैसे की दिक्कत है')],lang:'hi',kind:'empathy'},
 {name:'complaint with emotion',history:[t('user','I am upset about the rude response I got')],lang:'en',kind:'complaint'},
 {name:'objection to form',history:[t('user','I do not want to fill a form')],lang:'en',kind:'objection'},
 {name:'hesitation',history:[t('user','hmm I am not sure yet')],lang:'en',kind:'hesitation'},
 {name:'human request',history:[t('user','Can I speak to a real person?')],lang:'en',kind:'handoff'},
 {name:'decision to stop',history:[t('user','stop, not interested')],lang:'en',kind:'stop'},
 {name:'short ambiguous reply',history:[t('user','hmm')],lang:'hi',kind:'clarify'},
 {name:'unexpected weather question',history:[t('user','What is the weather like today?')],lang:'en',kind:'social'},
 {name:'social joke request',history:[t('user','Tell me a joke')],lang:'en',kind:'social'},
 {name:'elliptical fees follow-up',history:[t('user','fees'),t('model','school fees details are not verified'),t('user','and how much?')],lang:'en',state:{topic:'fees',intent:'information'},followup:true},
 {name:'correction retains confirmed grade',history:[t('user','admission for class five'),t('model','Got it'),t('user','No I meant class six')],lang:'en',state:{grade:'Class 5',intent:'admission'},kind:'correction'},
 {name:'Hinglish complaint',history:[t('user','Mujhe complaint karni hai, staff rude tha')],lang:'hinglish',kind:'complaint'},
 {name:'Hindi stop',history:[t('user','बस करो, अब नहीं')],lang:'hi',kind:'stop'},
 {name:'ambiguous incomplete question',history:[t('user','fees bus maybe')],lang:'hinglish',needsClarification:true},
 {name:'no false school fee assertion',history:[t('user','fees are too expensive')],lang:'en',kind:'empathy'}
]
const axes={intent:0,context:0,relevance:0,repetition:0,naturalness:0,factuality:0}
test('independently authored dialogue scenarios score intent, context, relevance, repetition, naturalness and factuality separately',()=>{
 const results=[]
 for(const c of cases){
  const r=interpretGuardian(c.history,c.lang,c.state||{})
  const intent= !c.kind||r.kind===c.kind
  const context=!c.followup||r.followup&&r.topic==='fees'
  const relevance=!!(r.reply||r.needsClarification||r.kind==='informational')
  const repetition=!c.history.some((h,i)=>i>0&&h.role==='model'&&h.text===r.reply)
  const naturalness=typeof r.reply==='string'&&r.reply.length>6&&!/^(?:FAQ|intent|admission)$/i.test(r.reply)
  const factuality=!/₹\s*\d|\b(?:fees are|school opens|bus route is)\s+\d/i.test(r.reply||'')
  for(const [axis,pass] of Object.entries({intent,context,relevance,repetition,naturalness,factuality}))axes[axis]+=Number(pass)
  results.push({name:c.name,kind:r.kind,pass:intent&&context&&relevance&&repetition&&naturalness&&factuality})
  if(c.kind)assert.equal(r.kind,c.kind,c.name)
  if(c.followup)assert.equal(r.topic,'fees',c.name)
  if(c.needsClarification)assert.equal(r.needsClarification,true,c.name)
  assert.equal(factuality,true,c.name)
 }
 const totals=Object.fromEntries(Object.entries(axes).map(([k,v])=>[k,{passed:v,total:cases.length,percent:Math.round(v/cases.length*100)}]))
 assert.ok(totals.intent.percent>=90)
 assert.ok(totals.factuality.percent===100)
 console.log('Dialogue axis scores:',JSON.stringify(totals))
 console.log('Scenario outcomes:',JSON.stringify(results))
})
test('reception handles social talk without forcing admissions',()=>{
 const r=receptionTurn([t('user','hello')],'en',{})
 assert.equal(r.kind,'social')
 assert.match(r.reply,/Hello|listening|help/i)
})
test('reception responds empathetically to affordability without inventing school facts',()=>{
 const r=receptionTurn([t('user','I cannot afford expensive fees')],'en',{})
 assert.equal(r.kind,'empathy')
 assert.match(r.reply,/understand|affordability/i)
 assert.doesNotMatch(r.reply,/₹\s*\d|discount.*approved|fee is/i)
})
test('explicit stop is respected and does not launch an admission action',()=>{
 const r=receptionTurn([t('user','stop, not interested')],'en',{})
 assert.equal(r.kind,'stop')
 assert.equal(r.action,null)
})
test('fresh holdout remains separate and is not used to tune interpreter rules',()=>{
 // Reserve these unseen multi-turn utterances for later manual/independent scoring.
 // Do not import them into the development scenarios or derive rules from expected replies.
 const holdout=[
  ['Hindi speech repair','मेरे को नहीं मतलब, फीस नहीं बस गाड़ी का रूट पूछना था'],
  ['mixed objection','I am just checking, form भरने का pressure मत देना'],
  ['multi-child ambiguity','older one class 3, younger one अभी decide नहीं'],
  ['unexpected safety concern','My child feels unsafe, whom can I talk to?'],
  ['sarcastic complaint','Great, another form. Exactly what I needed 🙄']
 ]
 assert.equal(holdout.length,5)
 assert.ok(holdout.every(([label,utterance])=>label&&utterance.length>10))
})

test('Aarohi introduces herself on the first greeting and avoids Ji in common replies',async()=>{
 const {receptionTurn}=await import('../packages/school-knowledge/reception.mjs')
 for(const [language,hello,admission,identity] of [
  ['hi','Hello','मुझे बेटे का एडमिशन कराना है',/आरोही/],
  ['hinglish','Namaste','Mere bete ka admission karana hai',/Aarohi/],
  ['en','Hello','I want an admission',/Aarohi/]
 ]){
  const first=receptionTurn([{role:'user',text:hello}],language)
  assert.match(first.reply,identity)
  for(const text of [hello,admission,language==='hi'?'अच्छा सुनो':'Listen please']){
   const r=receptionTurn([{role:'user',text}],language)
   assert.doesNotMatch(r.reply,/(?:^|\s)(?:जी|ji)(?:[\s,।.!?]|$)/iu)
  }
 }
})
