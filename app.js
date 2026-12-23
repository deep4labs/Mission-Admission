'use strict';
const $=id=>document.getElementById(id), norm=s=>String(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
let bank=[], category='UNCLASSIFIED', rec=null, speaking=false, audio=null, clips=new Map(), epoch=0;
const labels={NEW_PARENT:'New parent · Admissions',EXISTING_PARENT:'Existing parent · School administration',OTHER:'Other caller · Department routing',UNCLASSIFIED:'General enquiry'};
const texts={
clarify:['Could you please clarify your question?','जी, कृपया अपना सवाल थोड़ा स्पष्ट करें।'],
human:['A school staff member would need to help with this. No request has been sent in this demo.','जी, इसके लिए स्कूल स्टाफ से बात करनी होगी। इस डेमो में कोई अनुरोध नहीं भेजा गया है।'],
urgent:['Please contact the school administration directly for urgent help. This demo cannot transfer your call.','जी, तुरंत स्कूल प्रशासन से संपर्क करें। इस डेमो में कॉल ट्रांसफर नहीं हो सकता।'],
welcome:['Namaste! I’m Aarohi, your AI school receptionist. How may I help you?','नमस्ते जी, मैं आरोही, आपकी स्कूल रिसेप्शनिस्ट हूँ। मैं आपकी क्या मदद कर सकती हूँ?']
};
function route(q, prior=category){
 const n=norm(q), has=p=>p.test(n);
 if(has(/accident|emergency|missing child|fire|बेहोश|दुर्घटना|आपातकाल|आग लगी/))return {category:prior,topic:'Urgent school administration',reply:'urgent'};
 if(has(/complaint|shikayat|शिकायत|bullying|मारपीट|report card|attendance|marks|उपस्थिति|हाजिरी|बकाया फीस|password|bus location|बस कहाँ/))return {category:prior==='NEW_PARENT'?'NEW_PARENT':prior==='EXISTING_PARENT'||has(/my child|my son|my daughter|मेरे बच्चे|मेरा बेटा|मेरी बेटी/)?'EXISTING_PARENT':'UNCLASSIFIED',topic:'School administration',reply:'human'};
 if(has(/vacancy|vacancies|\bjob\b|naukri|नौकरी|भर्ती|career|resume/))return {category:'OTHER',topic:'HR',reply:'human'};
 if(has(/supplier|vendor|invoice|सप्लायर|quotation/))return {category:'OTHER',topic:'Procurement',reply:'human'};
 if(has(/accounts department|account office|लेखा विभाग/))return {category:'OTHER',topic:'Accounts',reply:'human'};
 if(has(/admission|campus visit|campus tour|दाखिला|एडमिशन|प्रवेश|नर्सरी की फीस/))prior='NEW_PARENT';
 else if(has(/existing parent|studies here|already studying|padhta hai|padhti hai|पढ़ता है|पढ़ती है/))prior='EXISTING_PARENT';
 if(has(/principal|प्रिंसिपल|holiday|छुट्टी|chhutti|bus route|बस रूट|bus timing/))return {category:prior,topic:has(/bus|बस/)?'Transport':'School administration',reply:'human'};
 if(has(/school timings?|school hours|school kitne baje|स्कूल का समय|स्कूल कितने बजे/))return {category:prior,topic:'School timings',id:'FAQ-081'};
 if(prior!=='EXISTING_PARENT'&&prior!=='OTHER'&&has(/fees?|फीस|फ़ीस/)&&has(/nursery|नर्सरी/))return {category:'NEW_PARENT',topic:'Admission fees',id:'FAQ-061'};
 const hits=bank.filter(r=>Object.values(r.variants).flat().some(v=>norm(v)===n));
 if(hits.length===1){const r=hits[0],num=Number(r.id.slice(4));if(prior==='OTHER')return {category:prior,topic:'School administration',reply:'human'};if(prior==='EXISTING_PARENT'&&![81,85,141,144,147].includes(num))return {category:prior,topic:'Existing parent support',reply:'human'};if(prior==='UNCLASSIFIED'&&(num>=21&&num<=60||num>=191))prior='NEW_PARENT';return {category:prior,topic:'FAQ',id:r.id}}
 return {category:prior,topic:'Clarification',reply:'clarify'};
}
const suffix=()=> $('lang').value==='en'?'en':'hi';
function stop(){epoch++; if(rec){try{rec.abort()}catch{}rec=null}if(audio){audio.pause();audio=null}if(window.speechSynthesis)window.speechSynthesis.cancel();speaking=false;$('stop').disabled=true;$('mic').disabled=false}
function output(text,id){stop();$('reply').textContent=text;$('state').textContent='Aarohi';if(!$('speak').checked)return;const token=epoch;
 const finish=()=>{if(token===epoch){speaking=false;$('mic').disabled=false;$('stop').disabled=true;audio=null}};
 const src=clips.get(id+'_'+suffix());speaking=true;$('mic').disabled=true;$('stop').disabled=false;
 if(src){audio=new Audio(src);audio.onended=finish;audio.onerror=finish;audio.play().catch(finish);return}
 if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){finish();return}
 let u=new SpeechSynthesisUtterance(text);u.lang=suffix()==='en'?'en-IN':'hi-IN';const voices=speechSynthesis.getVoices();const v=voices.find(v=>v.lang.toLowerCase()===u.lang.toLowerCase()&&/female|aditi|raveena|swara|heera|lekha/i.test(v.name))||voices.find(v=>v.lang.toLowerCase()===u.lang.toLowerCase());if(v)u.voice=v;u.rate=.93;u.onend=finish;u.onerror=finish;speechSynthesis.speak(u)
}
function ask(q,confidence=1){if(!bank.length)return;const d=confidence<.8?{category,topic:'Low confidence',reply:'clarify'}:route(q);category=d.category;$('category').textContent=labels[category]+' · '+d.topic;const r=bank.find(r=>r.id===d.id);output(r?.answer?.[suffix()]||texts[d.reply||'clarify'][suffix()==='en'?0:1],r?.id||d.reply)}
$('form').onsubmit=e=>{e.preventDefault();ask($('question').value);$('question').value=''};
document.querySelectorAll('[data-query]').forEach(b=>b.onclick=()=>ask(b.dataset.query));
$('stop').onclick=()=>{stop();$('state').textContent='Stopped'};
$('reset').onclick=()=>{stop();category='UNCLASSIFIED';$('category').textContent='';$('question').value='';$('preview').textContent='';$('reply').textContent=texts.welcome[suffix()==='en'?0:1];$('state').textContent='Ready'};
$('mic').onclick=()=>{const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR||!window.isSecureContext){$('state').textContent='Speech recognition unavailable. Type a question instead.';return}if(rec||speaking)return;const r=new SR();rec=r;r.lang=suffix()==='en'?'en-IN':'hi-IN';r.interimResults=false;r.continuous=false;const token=++epoch;$('mic').disabled=true;$('stop').disabled=false;$('state').textContent='Listening…';r.onresult=e=>{if(token!==epoch||speaking)return;const x=e.results[0][0];rec=null;ask(x.transcript,x.confidence||0)};r.onerror=()=>{if(token===epoch){rec=null;$('state').textContent='Microphone unavailable. Type a question instead.';$('mic').disabled=false;$('stop').disabled=true}};r.onend=()=>{if(token===epoch){rec=null;$('mic').disabled=false;$('stop').disabled=true}};try{r.start()}catch{r.onerror()}};
$('visit').onclick=()=>{$('preview').textContent='Demo only: Admissions would check an available slot and obtain consent before confirming a visit.'};$('callback').onclick=()=>{$('preview').textContent='Demo only: A counselor callback would require consent and a verified contact number.'};
$('pack').onchange=async()=>{const f=$('pack').files[0];if(!f||f.size>25e6)return;try{const t=await f.text(),start=t.indexOf('const db=');if(start<0)throw Error();const end=t.indexOf(';\nconst norm=',start);if(end<0)throw Error();const p=JSON.parse(t.slice(start+9,end));if(p.demo!==true)throw Error();const next=new Map(),valid=s=>typeof s==='string'&&s.length<500000&&/^data:audio\/mpeg;base64,[A-Za-z0-9+/=]+$/.test(s);for(const r of p.records||[]){const known=bank.find(x=>x.id===r.id);for(const l of ['en','hi'])if(known&&known.answer[l]===r.demoAnswer?.[l]&&valid(r[l]))next.set(r.id+'_'+l,r[l])}clips=next;$('packStatus').textContent=clips.size+' matching local FAQ recordings loaded (not uploaded).'}catch{$('packStatus').textContent='Pack not recognized. Browser voice remains available.'}};
fetch('faq.json',{credentials:'omit'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{if(!d.fictional||d.records.length!==200)throw Error();bank=d.records;$('state').textContent='Ready · 200 fictional FAQs'}).catch(()=>{$('state').textContent='Knowledge bank unavailable. Please reload.'});
