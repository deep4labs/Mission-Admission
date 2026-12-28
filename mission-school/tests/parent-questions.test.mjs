import test from 'node:test'
import assert from 'node:assert/strict'
import {receptionTurn} from '../packages/school-knowledge/reception.mjs'
function conversation(...questions){
 let state={},history=[],result
 for(const text of questions){
  history.push({role:'user',text})
  result=receptionTurn(history,'hi',state)
  state=result.state
  history.push({role:'model',text:result.reply,topic:state.topic})
 }
 return result
}
const corrected=['मेरे बच्चे का एडमिशन कक्षा 5 में कराना है','नहीं, छठी में']
test('recall the correction directly',()=>assert.match(conversation(...corrected,'मैंने कौन सी क्लास बताई थी?').reply,/आपने कक्षा 6/))
test('new hypothetical grade overrides old context in the answer',()=>{
 const turn=conversation(...corrected,'उसकी फीस कितनी है?','अगर मेरा बच्चा अभी चौथी में है तो अगले साल किस क्लास में जाएगा?')
 assert.match(turn.reply,/कक्षा 4.*कक्षा 5/)
 assert.doesNotMatch(turn.reply,/कक्षा 6/)
})
test('school ends at 8 even for a promotion question',()=>assert.match(conversation('Class 8 ke baad next class?').reply,/कक्षा 9.*8 तक/))
test('monthly difference and conditional annual total without inventing school prices',()=>{
 const turn=conversation('दूसरे स्कूल की फीस 2000 है और यहाँ 2500 मान लो, साल भर में कितना फर्क पड़ेगा?')
 assert.match(turn.reply,/₹500.*अगर.*₹6,000/)
 assert.equal(turn.state.academicYear,null)
})
test('Indian grouping, other values and a real prior session',()=>{
 const r=conversation('कक्षा 5 सत्र 2027-28','₹२,०५० और ₹२,४०० फीस में कितना अंतर है?')
 assert.match(r.reply,/₹350.*₹4,200/)
 assert.equal(r.state.academicYear,'2027–28')
})
test('do not multiply known annual prices',()=>{
 const r=conversation('सालाना फीस 2040 और 3090 में कितना फर्क है?')
 assert.match(r.reply,/₹1,050/)
 assert.doesNotMatch(r.reply,/12,600/)
})
test('keep actual academic years when asking for fees',()=>assert.equal(conversation('सत्र 2028 में फीस क्या है?').state.academicYear,'2028–29'))
test('avoid guessing a price or accepting three amounts',()=>assert.doesNotMatch(conversation('फीस में 3400, 4600 और 5000 का फर्क?').reply,/₹/))
test('privacy comes first',()=>assert.equal(conversation('पासवर्ड और 2000 और 2500 की फीस का फर्क?').kind,'privacy'))
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
test('Pages handoff opens only setup and cannot use mic, play audio or start a call',async()=>{
 for(const [pathname,hash,shouldOpen] of [['/','#aarohi-live',true],['/staff','#aarohi-live',false],['/','',false]]){
  const els={},urls=[]
  let audio=0,mic=0
  const get=id=>els[id]??={id,setAttribute(){},pause(){},replaceChildren(){},showModal(){this.open=true},addEventListener(){},dataset:{}}
  const window={location:{pathname,hash},addEventListener(){},AudioContext:class{constructor(){audio++}}}
  const document={getElementById:get,addEventListener(){}}
  const ctx={window,document,clearTimeout,clearInterval,navigator:{mediaDevices:{getUserMedia(){mic++}}},fetch:async url=>{urls.push(url);return {ok:true,json:async()=>({ready:true})}}}
  vm.runInNewContext(readFileSync(new URL('../apps/web/live.js',import.meta.url),'utf8'),ctx)
  await new Promise(r=>setImmediate(r))
  assert.equal(Boolean(get('geminiLiveDialog').open),shouldOpen)
  assert.deepEqual(urls,shouldOpen?['/api/live/status']:[])
  if(shouldOpen){
   assert.equal(get('liveStart').disabled,true)
   assert.equal(get('liveConsent').checked,false)
   assert.equal(get('liveCode').value,'')
  }
  assert.equal(audio,0)
  assert.equal(mic,0)
 }
})
