const vm=require('vm'),fs=require('fs'),assert=require('assert');const nodes={};const get=id=>nodes[id]??={value:id==='lang'?'en':'',checked:false,textContent:'',disabled:false};
const c=vm.createContext({document:{getElementById:get,querySelectorAll:()=>[]},window:{},console,fetch:()=>new Promise(()=>{}),Map,JSON,Number,Error});vm.runInContext(fs.readFileSync('app.js','utf8'),c);c.data=JSON.parse(fs.readFileSync('faq.json'));vm.runInContext('bank=data.records',c);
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
