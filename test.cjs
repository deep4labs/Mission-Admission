const vm=require('vm'),fs=require('fs'),assert=require('assert');const nodes={};const get=id=>nodes[id]??={value:id==='lang'?'en':'',checked:false,textContent:'',disabled:false};
let timers=new Map(),tid=0;const flushTimers=()=>{let jobs=[...timers.values()];timers.clear();jobs.forEach(fn=>fn())};
const c=vm.createContext({setTimeout:fn=>{timers.set(++tid,fn);return tid},clearTimeout:id=>timers.delete(id),document:{getElementById:get,querySelectorAll:()=>[]},window:{},console,fetch:()=>new Promise(()=>{}),Map,JSON,Number,Error});vm.runInContext(fs.readFileSync('app.js','utf8'),c);c.data=JSON.parse(fs.readFileSync('faq.json'));vm.runInContext('bank=data.records',c);
const cases=[['What is the one-time admission fee?','NEW_PARENT','FAQ-064'],['नर्सरी की फीस कितनी है','NEW_PARENT','FAQ-061'],['robotics lab hai','UNCLASSIFIED','FAQ-124'],['My child studies here. School timings?','EXISTING_PARENT','FAQ-081'],['teacher vacancy','OTHER','human'],['मेरे बच्चे की शिकायत है','EXISTING_PARENT','human'],['accounts department','OTHER','human'],['vendor','OTHER','human'],['holiday tomorrow','UNCLASSIFIED','human'],['emergency','UNCLASSIFIED','urgent'],['unknown words','UNCLASSIFIED','clarify']];for(const [q,cat,id] of cases){c.q=q;let r=vm.runInContext('route(q,"UNCLASSIFIED")',c);assert.equal(r.category,cat,q);assert.equal(r.id||r.reply,id,q)}
c.q='attendance';assert.equal(vm.runInContext('route(q,"EXISTING_PARENT").reply',c),'human');
assert.equal(c.data.records.length,200);assert(!fs.readFileSync('app.js','utf8').includes('script.google.com'));console.log('PASS 12 routing cases, 200 FAQs, no Phase 1 endpoint');
const natural=[
['Robotics lab hai kya?','UNCLASSIFIED','FAQ-124'],
['आपके स्कूल में रोबोटिक्स लैब है क्या?','UNCLASSIFIED','FAQ-124'],
['क्या आपके यहाँ कंप्यूटर लैब है?','UNCLASSIFIED','FAQ-124'],
['Does your school have a robotics laboratory?','UNCLASSIFIED','FAQ-124'],
['What facilities does the school offer?','UNCLASSIFIED','facilities'],
['आपके स्कूल में क्या क्या सुविधाएं हैं','UNCLASSIFIED','facilities'],
['fees kitni hai','NEW_PARENT','FAQ-063'],
['Nursery fees kitni hai?','NEW_PARENT','FAQ-061'],
['क्लास वन की फीस क्या है','NEW_PARENT','FAQ-062'],
['annual nursery fees please','NEW_PARENT','FAQ-061'],
['admission kaise hoga','NEW_PARENT','FAQ-041'],
['एडमिशन कैसे होगा','NEW_PARENT','FAQ-041'],
['Admission open hai?','NEW_PARENT','FAQ-021'],
['library hai kya','UNCLASSIFIED','FAQ-126'],
['science lab hai kya','UNCLASSIFIED','FAQ-123'],
['school bus available hai kya','UNCLASSIFIED','FAQ-141'],
['bus charges kitne hai','UNCLASSIFIED','FAQ-144'],
['campus visit kab kar sakte hain','NEW_PARENT','FAQ-194'],
['campus visit','NEW_PARENT','FAQ-191'],
['मुझे कॉल बैक चाहिए','NEW_PARENT','FAQ-199'],
['मेरे बच्चे की attendance','EXISTING_PARENT','human'],
['unknown question about astronomy','UNCLASSIFIED','clarify'],
['robotics lab and science lab','UNCLASSIFIED','clarify']
];
for(const [q,cat,id] of natural){c.q=q;let r=vm.runInContext('route(q,"UNCLASSIFIED")',c);assert.equal(r.category,cat,q);assert.equal(r.id||r.reply,id,q)}
get('lang').value='hinglish';c.q='robotics lab hai kya';vm.runInContext('category="UNCLASSIFIED";ask(q,.3,true)',c);assert.match(get('category').textContent,/FAQ/);assert.match(get('reply').textContent,/रोबोटिक्स/);assert.equal(get('question').value,c.q);assert.match(get('heard').textContent,/robotics lab hai kya/);
vm.runInContext('ask(q,0,true)',c);assert.match(get('reply').textContent,/रोबोटिक्स/);console.log('PASS 23 natural-language and ambiguity cases; 2 speech confidence/transcript tests');

const conversational=[
 ['Ji Aarohi, how r u?','howareyou'],['ji arohi how are you','howareyou'],
 ['नमस्ते आरोही आप कैसी हैं','howareyou'],['हेलो आरोही हाउ आर यू','howareyou'],
 ['hello','hello'],['good morning Aarohi','hello'],['आपका नाम क्या है','identity'],
 ['what is your name Aarohi','identity'],['thank you ji','thanks'],['शुक्रिया जी','thanks'],
 ['bye Aarohi','bye'],['can you help me','help'],['मैं ठीक हूँ','well']
];
for(const [q,id] of conversational){c.q=q;let r=vm.runInContext('route(q,"UNCLASSIFIED")',c);assert.equal(r.reply,id,q);assert.equal(r.category,'UNCLASSIFIED',q)}
c.q='Hello Aarohi robotics lab hai kya';assert.equal(vm.runInContext('route(q,"UNCLASSIFIED").id',c),'FAQ-124');c.q='Hi Aarohi admission fees';assert.equal(vm.runInContext('route(q,"UNCLASSIFIED").id',c),'FAQ-064');
for(const [h,answer] of [
 [[{transcript:'ji arohi how r u',confidence:.2}],'howareyou'],
 [[{transcript:'unknown garbled words',confidence:.3},{transcript:'hello आरोही हाउ आर यू',confidence:.2}],'howareyou'],
 [[{transcript:'robotics lab',confidence:.3},{transcript:'science lab',confidence:.2}],'low'],
 [[{transcript:'bad unmatched phrase',confidence:.2}],'low']
]){c.h=h;const d=vm.runInContext('selectSpeech(h).d',c);assert.equal(d.reply,answer)}
console.log('PASS 15 conversational cases and 4 ASR hypothesis tests');
get('lang').value='hinglish';get('speechLang').value='auto';assert.equal(vm.runInContext('recognitionLanguage()',c),'en-IN');
get('speechLang').value='hi-IN';assert.equal(vm.runInContext('recognitionLanguage()',c),'hi-IN');
get('speechLang').value='en-IN';get('lang').value='hi';assert.equal(vm.runInContext('recognitionLanguage()',c),'en-IN');
get('speechLang').value='auto';assert.equal(vm.runInContext('recognitionLanguage()',c),'hi-IN');
get('speak').checked=true;c.q='bad unmatched phrase';vm.runInContext('ask(q,.2,true)',c);assert.equal(get('state').textContent,'Check what the microphone heard');assert.equal(get('mic').disabled,false);assert.match(get('speechHint').textContent,/microphone language/);
console.log('PASS 5 independent microphone language and non-repeating fallback checks');
const admissionPhrases=['admission lena hai','mujhe admission chahiye','admission karwana hai','I want admission','I am looking for admission','मुझे एडमिशन लेना है','बच्चे का दाखिला करवाना है','admission चाहिए','admission','new admission','enrollment','namaste admission lena hai'];
for(const q of admissionPhrases){c.q=q;assert.equal(vm.runInContext('route(q,"UNCLASSIFIED").reply',c),'admissionStart',q)}
get('reset').onclick();get('lang').value='en';get('speak').checked=true;
let spoken=[],aborted=false; c.window.isSecureContext=true;
c.window.SpeechSynthesisUtterance=c.SpeechSynthesisUtterance=function(t){this.text=t};
c.window.speechSynthesis=c.speechSynthesis={cancel(){},resume(){},getVoices(){return []},speak(u){spoken.push(u.text);u.onstart();u.onend()}};
let sr;c.window.SpeechRecognition=function(){sr=this;this.start=()=>{};this.abort=()=>{aborted=true}};
get('mic').onclick();const result=[{transcript:'admission lena hai',confidence:.2}];result.isFinal=true;sr.onresult({results:[result],resultIndex:0});assert.match(get('state').textContent,/Understanding/);flushTimers();
assert(aborted);assert.match(get('heard').textContent,/admission lena hai · Recognized/);assert.match(spoken.at(-1),/Which class/);
for(const q of ['class five','fees kitni hai','campus visit']){c.q=q;vm.runInContext('ask(q,.2,true)',c);assert.equal(get('voiceStatus').textContent,'Voice playback completed.'); if(q==='class five')assert.match(spoken.at(-1),/admission process/);if(q==='fees kitni hai')assert.match(spoken.at(-1),/counselor confirmation/);}
get('reset').onclick();get('lang').value='hinglish';c.q='मुझे एडमिशन लेना है';vm.runInContext('ask(q,.2,true)',c);assert.match(spoken.at(-1),/किस कक्षा/);
c.q='पांचवीं कक्षा';vm.runInContext('ask(q,.2,true)',c);assert.match(spoken.at(-1),/एडमिशन प्रक्रिया/);
c.q='fees kitni hai';vm.runInContext('ask(q,.2,true)',c);assert.match(spoken.at(-1),/काउंसलर/);
get('replay').onclick();assert.match(spoken.at(-1),/काउंसलर/);get('voiceTest').onclick();assert.match(spoken.at(-1),/आरोही/);
console.log('PASS 12 admission variants, 7-turn multilingual microphone/voice simulation, replay and voice test');
get('reset').onclick();get('lang').value='auto';c.q='admission lena hai';vm.runInContext('ask(q,.2,true)',c);assert.match(spoken.at(-1),/किस कक्षा/);
c.q='Nursery';vm.runInContext('ask(q,.2,true)',c);assert.match(spoken.at(-1),/admission process/);
c.q='fees kitni hai';vm.runInContext('ask(q,.2,true)',c);assert.match(spoken.at(-1),/चौरासी हजार/);
get('reset').onclick();c.q='school bus available hai kya';vm.runInContext('ask(q,.2,true)',c);c.q='aur kitna hai';vm.runInContext('ask(q,.2,true)',c);assert.match(get('category').textContent,/FAQ/);assert.equal(vm.runInContext('lastIntent',c),'FAQ-144');
get('reset').onclick();c.q='fee structure';vm.runInContext('ask(q,.2,true)',c);c.q='class 1';vm.runInContext('ask(q,.2,true)',c);assert.equal(vm.runInContext('lastIntent',c),'FAQ-062');
for(const [q,id] of [['school kidhar hai','FAQ-002'],['is it a CBSE school','FAQ-011'],['nursery age kitni chahiye','FAQ-031'],['sibling discount fees','FAQ-074'],['school mein CCTV hai','FAQ-154'],['swimming pool hai','FAQ-134'],['medical room hai','FAQ-161'],['school establishment year','FAQ-003']]){c.q=q;const r=vm.runInContext('route(q,"UNCLASSIFIED")',c);assert.equal(r.id,id,q)}
console.log('PASS context memory, automatic reply language and cross-language intent tests');

get('reset').onclick();get('lang').value='en';
const gradePhrases=["I want to take admission in class fifth.", "I’m looking for admission in fifth standard", "Could I admit my daughter to grade V?", "I want admission in class 5th", "I need admission in fifth", "I want to enroll my child in grade five", "Mujhe class fifth mein admission lena hai", "मुझे पाँचवीं कक्षा में एडमिशन लेना है", "क्लास फिफ्थ में एडमिशन चाहिए", "class 5 में एडमिशन चाहिए", "admission in class ५", "I want add mission in class fifth"];
for(const q of gradePhrases){c.q=q;let r=vm.runInContext('route(q,"UNCLASSIFIED")',c);assert.equal(r.category,'NEW_PARENT',q);assert.equal(r.grade,'Class 5',q);assert.equal(r.reply||r.id,q.startsWith('Could I')?'FAQ-027':'admissionOptions',q)}
get('mic').onclick();let a=[{transcript:'I want to take admission',confidence:.6}];a.isFinal=true;sr.onresult({results:[a],resultIndex:0});assert.match(get('state').textContent,/Understanding/);
let b=[{transcript:'in class fifth',confidence:.6}];b.isFinal=false;sr.onresult({results:[a,b],resultIndex:1});assert.equal(timers.size,0);assert.match(get('state').textContent,/Listening/);
b.isFinal=true;sr.onresult({results:[a,b],resultIndex:1});assert.equal(timers.size,1);flushTimers();assert.match(spoken.at(-1),/Class 5/);assert.match(get('heard').textContent,/I want to take admission in class fifth/);
for(const [q,expected] of [['What is the procedure?','FAQ-041'],['What documents do I need?','FAQ-051'],['Are there seats available?','FAQ-027'],['How much are the fees?','gradeFee']]){c.q=q;vm.runInContext('ask(q,.4,true)',c);assert.equal(vm.runInContext('lastIntent',c),expected,q)}
assert.match(spoken.at(-1),/Class 5/);assert.equal(vm.runInContext('grade',c),'Class 5');
get('reset').onclick();c.h=[{transcript:'I want admission',confidence:.4},{transcript:'I want admission in class fifth',confidence:.3}];assert.equal(vm.runInContext('selectSpeech(h).d.grade',c),'Class 5');
c.h=[{transcript:'I want admission in class fifth',confidence:.4},{transcript:'I want admission in class sixth',confidence:.3}];assert.equal(vm.runInContext('selectSpeech(h).d.reply',c),'gradeUnclear');
console.log('PASS 12 full-sentence Class 5 paraphrases, buffered multi-segment speech, 4 contextual follow-ups and ambiguous class checks');
get('reset').onclick();get('lang').value='auto';get('speak').checked=true;
c.q='मैं क्लास 9th में एडमिशन लेना चाहता हूँ';vm.runInContext('ask(q,.4,true)',c);assert.match(spoken.at(-1),/कक्षा 9/);
assert.deepEqual(Array.from(vm.runInContext('offeredTopics',c)),['process','fees','visit']);
for(const q of ['सब एक-एक करके बताइए','sab ek ek karke bataiye','Tell me all three one by one','all of them','everything please','तीनों बताइए','ek ek karke batao','सभी बारी-बारी से बताइए','one by one please']){
 c.q=q;const d=vm.runInContext('route(q,"NEW_PARENT")',c);assert.equal(d.reply,'topicSeries',q);assert.deepEqual(Array.from(d.topics),['process','fees','visit'],q)
}
let before=spoken.length;c.q='सब एक-एक करके बताइए';vm.runInContext('ask(q,.3,true)',c);
assert.equal(spoken.length-before,3);assert.match(spoken[before],/रजिस्ट्रेशन/);assert.match(spoken[before+1],/कक्षा 9/);assert.match(spoken[before+2],/साढ़े बारह/);assert.match(get('reply').textContent,/एडमिशन प्रक्रिया:[\s\S]+फीस:[\s\S]+स्कूल विजिट:/);
assert.equal(vm.runInContext('grade',c),'Class 9');assert.deepEqual(Array.from(vm.runInContext('coveredTopics',c)),['process','fees','visit']);
c.q='next';assert.equal(vm.runInContext('route(q,"NEW_PARENT").reply',c),'topicsDone');
before=spoken.length;get('replay').onclick();assert.equal(spoken.length-before,3);
get('reset').onclick();get('lang').value='en';c.q='Admission in class 9th';vm.runInContext('ask(q,.3,true)',c);
c.q='second option';vm.runInContext('ask(q,.4,true)',c);assert.match(spoken.at(-1),/Class 9/);assert.deepEqual(Array.from(vm.runInContext('coveredTopics',c)),['fees']);
c.q='next';vm.runInContext('ask(q,.4,true)',c);assert.match(spoken.at(-1),/registration/);
c.q='next';vm.runInContext('ask(q,.4,true)',c);assert.match(spoken.at(-1),/10 AM/);
c.q='fees and campus visit';before=spoken.length;vm.runInContext('ask(q,.4,true)',c);assert.equal(spoken.length-before,2);assert.match(spoken[before],/Class 9/);assert.match(spoken[before+1],/10 AM/);
c.q='tell me all facilities';assert.notEqual(vm.runInContext('route(q,"NEW_PARENT").reply',c),'topicSeries');
get('reset').onclick();assert.equal(vm.runInContext('offeredTopics.length',c),0);
console.log('PASS Class 9 all-topics scenario, 9 multilingual requests, ordered voice queue, next/replay, explicit multiple topics and memory reset');
