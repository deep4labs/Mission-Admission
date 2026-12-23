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
get('lang').value='hinglish';c.q='robotics lab hai kya';vm.runInContext('category="UNCLASSIFIED";ask(q,.3,true)',c);assert.match(get('category').textContent,/Speech unclear/);assert.equal(get('question').value,c.q);assert.match(get('heard').textContent,/robotics lab hai kya/);
vm.runInContext('ask(q,0,true)',c);assert.match(get('reply').textContent,/रोबोटिक्स/);console.log('PASS 23 natural-language and ambiguity cases; 2 speech confidence/transcript tests');
