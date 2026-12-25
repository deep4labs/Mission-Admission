import test from 'node:test'
import assert from 'node:assert/strict'
import {dialoguePolicy,avoidRepeatedQuestions} from '../packages/school-knowledge/dialogue-policy.mjs'
import {deriveConversationState} from '../packages/school-knowledge/conversation-state.mjs'
import {guardianTurn} from '../packages/school-knowledge/guardian-intent.mjs'
import {build} from '../apps/api/server.mjs'
const U=text=>({role:'user',text}),M=text=>({role:'model',text})
function route(h,lang='hi'){const d=deriveConversationState(h,lang);return dialoguePolicy(h,lang,d,guardianTurn(h,lang,d))}
test('garbled Hindi uses simple speech repair and no admission question',()=>{const a=route([U('अमृत खाओ')]);assert.equal(a.kind,'repair');assert.match(a.reply,/साफ़ समझ नहीं पाई/);assert.doesNotMatch(a.reply,/नर्सरी|कक्षा|दाखिले/);assert.equal(a.immediate,true)})
test('three unclear turns get progressively different non-repeating responses',()=>{let h=[];const replies=[];for(let i=0;i<4;i++){h.push(U('अमृत खाओ'));const a=route(h);replies.push(a.reply);h.push(M(a.reply))};assert.equal(new Set(replies).size,4);assert.match(replies[1],/टाइप/);assert.match(replies[2],/काउंसलर/);assert.doesNotMatch(replies[3],/\?/);assert.equal(route([...h,U('अमृत खाओ')]).reply,replies[3])})
test('unclear English question is plain and short',()=>assert.match(route([U('xyz abc')],'en').reply,/couldn’t quite understand/))
test('guardian correction: choose last class rather than first in a single sentence',()=>assert.equal(deriveConversationState([U('Class 5 nahi, class 7 admission')],'hi').state.grade,'Class 7'))
test('guardian correction: choose latest year in one message',()=>assert.equal(deriveConversationState([U('2025 नहीं 2027')],'hi').state.academicYear,'2027–28'))
const cases=[
 ['You keep repeating the same questions!','en','frustration',/sorry.*repeat/i],
 ['बार बार वही सवाल क्यों','hi','frustration',/माफ़ कीजिए/],
 ["I can't understand your question",'en','rephrase',/more simply/],
 ['आपकी बात समझ नहीं आई','hi','rephrase',/आसान शब्दों/],
 ['I am worried about my child','en','empathy',/understand your concern/i],
 ['Fees बहुत ज्यादा हैं','hi','empathy',/किश्त|खर्च/],
 ['I cannot afford fees','en','empathy',/payment plans/],
 ['बच्चा गायब है','hi','urgent',/तत्काल मदद/],
 ['Can I speak to a real person?','en','human',/No real call/],
 ['इंसान से बात करनी है','hi','human',/काउंसलर/],
 ['Stop talking','en','stop',/stop here/],
 ['बस करो','hinglish','stop',/rukti/],
 ['No','en','ack',/no problem/i],
 ['Tell me a joke','en','off-topic',/school receptionist/i]
]
for(const [q,lang,kind,match] of cases)test('people sense: '+q,()=>{const r=route([U(q)],lang);assert.equal(r.kind,kind);assert.match(r.reply,match)})
test('frustration after known class acknowledges it, does not ask for class again',()=>{const r=route([U('Class 5 admission'),M('Which session?'),U('I already told you, stop asking same question')],'en');assert.match(r.reply,/Class 5/);assert.doesNotMatch(r.reply,/\?/);assert.doesNotMatch(r.reply,/which class/i)})
test('misunderstanding after fee question rephrases the actual context',()=>{const r=route([U('कक्षा 5 में दाखिला'),U('Fees?'),M('Would you like a checklist?'),U('समझ नहीं आया')],'hi');assert.match(r.reply,/फीस की सही रकम/);assert.doesNotMatch(r.reply,/चेकलिस्ट चाहिए/);assert.doesNotMatch(r.reply,/\?/);})
test('same previous question stripped but useful new answer retained',()=>{const r=avoidRepeatedQuestions([M('Which session are you interested in?')],'Admission is for Class 5. Which session are you interested in?','en');assert.equal(r,'Admission is for Class 5.')})
test('different specific question preserved',()=>assert.equal(avoidRepeatedQuestions([M('Which class?')],'Which session?','en'),'Which session?'))
test('HTTP repeated unclear questions use progressive repair, explicit AI consent off',async t=>{
 const server=build({});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close())
 const history=[];const base='http://127.0.0.1:'+server.address().port;const replies=[]
 for(let i=0;i<3;i++){history.push(U('अमृत खाओ'));const res=await fetch(base+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session_id:crypto.randomUUID(),history,language:'hi',allowAI:false,mode:'voice'})});assert.equal(res.status,200);const r=await res.json();assert.equal(r.action,null);assert.equal(r.handoff,false);assert.equal(r.intent,'repair');history.push(M(r.reply));replies.push(r.reply)}
 assert.equal(new Set(replies).size,3);assert.match(replies[2],/काउंसलर/)
})
test('model must not re-ask an already known grade even with different punctuation',()=>{assert.equal(avoidRepeatedQuestions([], 'I can help. Which grade?', 'en', {grade:'Class 5'}),'I can help.')})
test('semantic repeated question about class suppressed even when language changes',()=>{assert.equal(avoidRepeatedQuestions([M('Which grade?')],'दाखिले में मदद करूँगी। किस कक्षा के लिए पूछ रहे हैं?', 'hi'),'दाखिले में मदद करूँगी।')})
test('known session does not get asked again',()=>{assert.equal(avoidRepeatedQuestions([], 'ठीक है। आप किस सत्र के लिए पूछ रहे हैं?', 'hi',{academicYear:'2027–28'}),'ठीक है।')})
