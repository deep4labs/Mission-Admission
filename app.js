'use strict';
const $=id=>document.getElementById(id), norm=s=>String(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
let bank=[], category='UNCLASSIFIED', grade='', awaitingGrade=false, lastUnmatched=false, lastAnswer=null, lastIntent='', autoLang='en', rec=null, speaking=false, audio=null, clips=new Map(), epoch=0;
const labels={NEW_PARENT:'New parent · Admissions',EXISTING_PARENT:'Existing parent · School administration',OTHER:'Other caller · Department routing',UNCLASSIFIED:'General enquiry'};
const texts={
admissionStart:['Certainly! Which class are you looking for admission to?','ज़रूर जी! आप किस कक्षा में एडमिशन करवाना चाहते हैं?'],
admissionOptions:['Thank you! Would you like to know the admission process, fees, or arrange a campus visit?','धन्यवाद जी! आप एडमिशन प्रक्रिया, फीस या स्कूल विजिट में से किसकी जानकारी चाहेंगे?'],
gradeFee:['The exact fee for this class needs counselor confirmation. Would you like to preview a campus visit or callback?','जी, इस कक्षा की सही फीस काउंसलर से कन्फर्म होगी। आप स्कूल विजिट या कॉलबैक का विकल्प देखना चाहेंगे?'],
repeatHelp:['I can help with admission, fees, facilities, or timings. Which would you like to know?','जी, एडमिशन, फीस, सुविधाएँ या स्कूल टाइमिंग में से किसकी जानकारी चाहिए?'],

howareyou:['I’m doing well, thank you! How may I help you with the school today?','मैं ठीक हूँ, धन्यवाद जी! बताइए, स्कूल से जुड़ी किस जानकारी में आपकी मदद कर सकती हूँ?'],
hello:['Namaste! I’m Aarohi, your AI school receptionist. How may I help you?','नमस्ते जी! मैं आरोही, आपकी एआई स्कूल रिसेप्शनिस्ट हूँ। बताइए, मैं आपकी कैसे मदद कर सकती हूँ?'],
identity:['I’m Aarohi, agyan360’s AI school receptionist. I can help with admissions and school enquiries.','जी, मैं आरोही हूँ, agyan360 की एआई स्कूल रिसेप्शनिस्ट। मैं एडमिशन और स्कूल की जानकारी में मदद कर सकती हूँ।'],
thanks:['You’re very welcome! Is there anything else I can help you with?','आपका स्वागत है जी! क्या मैं किसी और जानकारी में आपकी मदद कर सकती हूँ?'],
bye:['Thank you for calling! Have a wonderful day.','धन्यवाद जी! आपका दिन शुभ हो।'],
help:['Of course! Are you enquiring about a new admission, an existing student, or another school matter?','ज़रूर जी! आप नए एडमिशन, मौजूदा छात्र या स्कूल के किसी अन्य विषय के बारे में पूछना चाहते हैं?'],
well:['Glad to hear that! How may I help you with the school?','यह सुनकर अच्छा लगा जी! बताइए, मैं स्कूल से जुड़ी किस जानकारी में मदद कर सकती हूँ?'],

clarify:['I can help with admissions, fees, school facilities or timings. Please ask one of these questions.','जी, मैं एडमिशन, फीस, स्कूल की सुविधाओं या समय की जानकारी दे सकती हूँ। कृपया इनमें से कोई एक सवाल पूछें।'],
low:['I heard your voice, but could not identify the question. Please check the transcript or choose a different microphone language.','जी, आवाज़ मिली लेकिन सवाल पहचान नहीं पाई। नीचे लिखा सवाल देखें या माइक्रोफोन की भाषा बदलें।'],
facilities:['Our fictional campus includes smart classrooms, science and robotics labs, a library and outdoor sports. Which facility would you like to know about?','जी, डेमो स्कूल में स्मार्ट क्लासरूम, साइंस और रोबोटिक्स लैब, लाइब्रेरी और खेल की सुविधाएँ हैं। आप किस सुविधा के बारे में जानना चाहेंगे?'],
human:['A school staff member would need to help with this. No request has been sent in this demo.','जी, इसके लिए स्कूल स्टाफ से बात करनी होगी। इस डेमो में कोई अनुरोध नहीं भेजा गया है।'],
urgent:['Please contact the school administration directly for urgent help. This demo cannot transfer your call.','जी, तुरंत स्कूल प्रशासन से संपर्क करें। इस डेमो में कॉल ट्रांसफर नहीं हो सकता।'],
welcome:['Namaste! I’m Aarohi, your AI school receptionist. How may I help you?','नमस्ते जी, मैं आरोही, आपकी स्कूल रिसेप्शनिस्ट हूँ। मैं आपकी क्या मदद कर सकती हूँ?']
};
// Match common spoken variants without guessing facts or broadly matching private/student-specific questions.
const filler=new Set('please kindly tell me about is there a an the do you have does school your kya hai hain h kyaah ji batao bataye bataiye ka ki ke mein me mai mujhe क्या है हैं जी बताओ बताइए बताएं का की के में मुझे स्कूल'.split(' '));
const core=q=>norm(q).split(' ').filter(w=>w&&!filler.has(w)).join(' ');
function knownIntent(n){
 const hit=p=>p.test(n), candidates=new Set();
 const add=(p,id)=>{if(hit(p))candidates.add(id)};
 if(hit(/established|establishment|founded|स्थापना|school kab bana|स्कूल कब बना/))return 'FAQ-003';
 if(hit(/sibling|brother|sister|bhai|behen|भाई|बहन/)&&hit(/discount|concession|छूट|रियायत|fees?|फीस/))return 'FAQ-074';
 if(hit(/scholarship|स्कॉलरशिप|छात्रवृत्ति/))return 'FAQ-071';
 if(hit(/cctv|camera|सीसीटीवी|कैमरा/))return 'FAQ-154';
 if(hit(/swimming|swim|स्विमिंग|तैराकी/))return 'FAQ-134';
 if(hit(/medical room|medical facility|infirmary|मेडिकल रूम|चिकित्सा कक्ष/))return 'FAQ-161';
 if(hit(/school.*(?:located|address|location|kahan|kahaan|kidhar|कहाँ|कहां|पता)|(?:where|location|address|कहाँ|कहां|पता).*school|स्कूल.*(?:कहाँ|कहां|पता|लोकेशन)/))return 'FAQ-002';
 if(hit(/cbse|icse|सीबीएसई|आईसीएसई|which board|school board|कौन सा बोर्ड|kaunsa board|kaun sa board/)&&!hit(/number|valid|verify|नंबर/))return 'FAQ-011';
 if(hit(/(?:age|umar|उम्र|आयु)/)){
  if(hit(/nursery|नर्सरी/))return 'FAQ-031';if(hit(/lkg|एल के जी|एलकेजी/))return 'FAQ-032';if(hit(/ukg|यू के जी|यूकेजी/))return 'FAQ-033';if(hit(/class (?:1|one)|कक्षा (?:1|एक)|क्लास (?:1|वन)/))return 'FAQ-034';
 }
 if(hit(/seats? (?:available|availability)|seat (?:hai|milegi)|सीट (?:है|मिलेगी|खाली|उपलब्ध)/))return hit(/nursery|नर्सरी/)?'FAQ-026':'FAQ-027';
 if(hit(/fees?|फीस|फ़ीस|शुल्क|फी[सज़]|charges?|खर्च|किराय/)){
  if(hit(/transport|bus|बस|ट्रांसपोर्ट/))candidates.add('FAQ-144');
  else if(hit(/one time|admission fee|admission charge|एडमिशन (की )?फीस|प्रवेश शुल्क/)&&!hit(/annual|yearly|monthly|सालाना|वार्षिक|महीने/))candidates.add('FAQ-064');
  else if(hit(/nursery|नर्सरी/))candidates.add('FAQ-061');
  else if(hit(/class (1|one|i)\b|कक्षा (1|एक)|क्लास (1|वन)/))candidates.add('FAQ-062');
  else if(hit(/monthly|quarterly|installment|मासिक|तिमाही|किस्त/))candidates.add('FAQ-066');
  else candidates.add('FAQ-063');
 }
 add(/robotics|robotic|coding|computer lab|ai lab|रोबोटिक्स|रोबोटिक|कोडिंग|कंप्यूटर लैब|कम्प्यूटर लैब|ए आई लैब|एआई लैब/,'FAQ-124');
 add(/science lab|physics lab|chemistry lab|biology lab|साइंस लैब|विज्ञान प्रयोगशाला|केमिस्ट्री लैब|फिजिक्स लैब/,'FAQ-123');
 add(/smart class|स्मार्ट क्लास/,'FAQ-122');
 add(/library|लाइब्रेरी|पुस्तकालय/,'FAQ-126');
 add(/sports|outdoor games|खेल|स्पोर्ट्स|क्रिकेट|बास्केटबॉल/,'FAQ-131');
 if(!hit(/fees?|charges|फीस|शुल्क|किराय/))add(/(?:school bus|bus facility|bus service|transport facility|transport service|बस सुविधा|स्कूल बस|ट्रांसपोर्ट सुविधा|bus available|bus hai|transport hai|बस है)/,'FAQ-141');
 add(/(?:admission process|how (?:can|do) i apply|admission kaise|admission ka (?:kya )?process|एडमिशन कैसे|दाखिला कैसे|प्रवेश प्रक्रिया)/,'FAQ-041');
 add(/(?:admissions? (?:open|started)|admission (?:chalu|shuru)|admission.*khul|एडमिशन (?:खुल|शुरू|चालू)|दाखिले खुले)/,'FAQ-021');
 add(/(?:documents?|दस्तावेज़?|कागज|कागज़|डॉक्यूमेंट).*(?:admission|एडमिशन|दाखिला)|(?:admission|एडमिशन|दाखिला).*(?:documents?|दस्तावेज़?|कागज|कागज़|डॉक्यूमेंट)/,'FAQ-051');
 if(hit(/campus (?:visit|tour)|school visit|school dekhna|campus dekhna|स्कूल देखना|स्कूल विजिट|कैंपस विजिट|कैंपस टूर/))candidates.add(hit(/slot|timing|time|when|kab|कब|समय/)?'FAQ-194':'FAQ-191');
 add(/callback|call back|कॉल बैक|कॉलबैक/,'FAQ-199');
 return candidates.size===1?[...candidates][0]:null;
}
// Social openings stay distinct from lead qualification. Do not swallow a real enquiry
// merely because it begins with "hello" or the receptionist's name.
function smallTalk(n){
 const remove=new Set(['ji','jee','जी','aarohi','arohi','arohee','arohie','आरोही','आरोहि','आरोहीजी','आरोई','आरो','hello','hi','hey','namaste','namaskar','नमस्ते','नमस्कार','हेलो','हैलो','हाय']);
 const q=n.split(' ').filter(w=>!remove.has(w)).join(' ').trim();
 if(!q&&n)return 'hello';
 if(/^(?:how (?:are|r|ar) (?:you|u|yu)(?: doing| today)?|how s it going|how do you do|how are you doing today|aap kaisi (?:hain|hai|ho)|aap kaise (?:hain|hai|ho)|kaisi ho|kaise ho|क्या हाल है|कैसी हैं|कैसी हो|कैसे हैं|कैसे हो|आप कैसी हैं|आप कैसी हो|आप कैसे हैं|आप कैसे हो|हाउ आर यू|हाउ आर यु|हाउ आर यू डूइंग|हाउ आर यु डूइंग|हाउ आर यू टुडे|हाउ आर यु टुडे|हाउ आर यू जी|हाऊ आर यू|हाऊ आर यु|हाउ आर यु|हाउ आर यु आर यू|हाउ आर यू आर यू)$/.test(q))return 'howareyou';
 if(/^(?:good morning|good afternoon|good evening|गुड मॉर्निंग|गुड मोर्निंग|गुड इवनिंग|सुप्रभात)$/.test(q))return 'hello';
 if(/^(?:what is your name|what s your name|who are you|are you a robot|are you ai|aapka naam kya hai|tumhara naam kya hai|aap kaun (?:hain|hai)|आपका नाम क्या है|तुम्हारा नाम क्या है|आप कौन हैं|आप कौन हो|व्हाट इज योर नेम)$/.test(q))return 'identity';
 if(/^(?:thank you(?: very much)?|thanks(?: a lot)?|thank u|shukriya|dhanyavad|धन्यवाद|शुक्रिया|थैंक यू|थैंक्यू)$/.test(q))return 'thanks';
 if(/^(?:bye|good bye|goodbye|see you|take care|अलविदा|बाय|फिर मिलेंगे)$/.test(q))return 'bye';
 if(/^(?:i am (?:fine|good|great|well)|i m (?:fine|good|great|well)|fine|main theek (?:hun|hoon)|main thik (?:hun|hoon)|मैं ठीक हूँ|मैं ठीक हूं|मैं अच्छी हूँ|मैं अच्छा हूँ)$/.test(q))return 'well';
 if(/^(?:can you help me|i need help|help me|how can you help|what can you do|aap meri madad kar sakti (?:hain|hai)|madad chahiye|मदद चाहिए|आप क्या कर सकती हैं|मेरी मदद करिए|मेरी मदद करें)$/.test(q))return 'help';
 return null;
}
const gradeWords={'one':'1','first':'1','two':'2','second':'2','three':'3','third':'3','four':'4','fourth':'4','five':'5','fifth':'5','six':'6','sixth':'6','seven':'7','seventh':'7','eight':'8','eighth':'8','nine':'9','ninth':'9','ten':'10','tenth':'10','eleven':'11','eleventh':'11','twelve':'12','twelfth':'12','एक':'1','पहली':'1','दो':'2','दूसरी':'2','तीन':'3','तीसरी':'3','चार':'4','चौथी':'4','पांच':'5','पाँच':'5','पांचवीं':'5','पाँचवीं':'5','छह':'6','छठी':'6','सात':'7','सातवीं':'7','आठ':'8','आठवीं':'8','नौ':'9','नौवीं':'9','दस':'10','दसवीं':'10','ग्यारह':'11','ग्यारहवीं':'11','बारह':'12','बारहवीं':'12','वन':'1','टू':'2','थ्री':'3','फोर':'4','फाइव':'5','सिक्स':'6','सेवन':'7','एट':'8','नाइन':'9','टेन':'10','इलेवन':'11','ट्वेल्व':'12'};
function extractGrade(n,allowBare=false){
 const cleaned=n.replace(/[०-९]/g,x=>String('०१२३४५६७८९'.indexOf(x)));
 if(/(?:^| )nursery(?: |$)|नर्सरी/.test(cleaned))return 'Nursery';
 if(/(?:^| )lkg(?: |$)|एल के जी|एलकेजी/.test(cleaned))return 'LKG';
 if(/(?:^| )ukg(?: |$)|यू के जी|यूकेजी/.test(cleaned))return 'UKG';
 if(/(?:^| )kg(?: |$)|के जी|केजी/.test(cleaned))return 'KG';
 const token='(?:[1-9]|1[0-2])(?:st|nd|rd|th)?|'+Object.keys(gradeWords).join('|');
 const m=cleaned.match(new RegExp('(?:^| )(?:class|grade|कक्षा|क्लास) ('+token+')(?: |$)'))||cleaned.match(new RegExp('(?:^| )('+token+') (?:class|grade|कक्षा|क्लास)(?: |$)'))||(allowBare?cleaned.match(new RegExp('^(?:ji |जी )?('+token+')(?: ji| जी| mein| में)?$')):null);
 if(!m)return '';
 const number=gradeWords[m[1]]||m[1].replace(/(?:st|nd|rd|th)$/,'');return 'Class '+number;
}
// Local intent retrieval: shared meaning across languages, not a generative model.
const meaningGroups=[
 ['location','address','located','where','kahan','kahaan','kidhar','कहाँ','कहां','पता','लोकेशन'],
 ['curriculum','board','cbse','icse','affiliated','affiliation','बोर्ड','सीबीएसई'],
 ['documents','document','papers','paperwork','kagaz','कागज','कागज़','दस्तावेज','दस्तावेज़'],
 ['fee','fees','cost','charges','charge','फीस','फ़ीस','शुल्क','खर्च'],
 ['discount','concession','reduction','छूट','रियायत'],
 ['sibling','brother','sister','भाई','बहन'],
 ['timing','timings','hours','time','समय','टाइमिंग'],
 ['admission','admissions','enrollment','enrolment','एडमिशन','दाखिला','दाख़िला','प्रवेश'],
 ['seat','seats','vacancy','सीट','सीटें'],
 ['available','availability','उपलब्ध'],
 ['bus','transport','बस','ट्रांसपोर्ट'],
 ['visit','tour','देखना','विजिट','टूर'],
 ['cctv','camera','cameras','सीसीटीवी','कैमरा'],
 ['swimming','pool','स्विमिंग','पूल'],
 ['medical','clinic','infirmary','मेडिकल','चिकित्सा'],
 ['playground','मैदान'],
 ['nursery','नर्सरी'],
 ['age','umar','उम्र','आयु'],
 ['apply','application','आवेदन','form','फॉर्म'],
 ['sports','games','खेल','स्पोर्ट्स'],
 ['school','स्कूल'],
 ['established','founded','establishment','स्थापना']
];
const alias=new Map(meaningGroups.flatMap(g=>g.map(w=>[w,g[0]])));
const weak=new Set([...filler,'school','how','what','which','when','can','could','would','i','we','for','to','of','and','my','child','students','student','available','offered','provide','want','need','know','about','tell','क्या','कब','कौन','कितना','कितनी','कितने','बारे','लिए','कर','सकते','चाहिए','chahiye','kitna','kitni','kitne','kab','kaise','bata','kar','sakte','hai','ye','wahan','aapke','school']);
function meaning(q){return new Set(norm(q).split(' ').map(w=>alias.get(w)||w).filter(w=>w&&!weak.has(w)))}
function retrieveMeaning(q){
 const query=meaning(q);if(query.size<2)return null;
 let best=[],max=0;
 for(const r of bank){let score=0;for(const v of Object.values(r.variants).flat()){
 const k=meaning(v);if(!k.size)continue;let common=0;for(const w of query)if(k.has(w))common++;
 if(common<2)continue;
 const s=2*common/(query.size+k.size);if(s>score)score=s;
 }if(score)best.push({id:r.id,score});}
 best.sort((a,b)=>b.score-a.score);if(!best.length||best[0].score<.83||(best[1]&&best[0].score-best[1].score<.13))return null;
 return best[0].id;
}
function route(q, prior=category){
 const n=norm(q), has=p=>p.test(n);
 const social=smallTalk(n);if(social)return {category:prior,topic:'Conversation',reply:social};
 if(has(/accident|emergency|missing child|fire|बेहोश|दुर्घटना|आपातकाल|आग लगी/))return {category:prior,topic:'Urgent school administration',reply:'urgent'};
 if(has(/complaint|shikayat|शिकायत|bullying|मारपीट|report card|attendance|\bmarks\b|result of my|my (?:son|daughter|child).*result|मेरे बच्चे.*रिजल्ट|उपस्थिति|हाजिरी|बकाया फीस|password|bus location|बस कहाँ/))return {category:prior==='NEW_PARENT'?'NEW_PARENT':prior==='EXISTING_PARENT'||has(/my child|my son|my daughter|मेरे बच्चे|मेरा बेटा|मेरी बेटी/)?'EXISTING_PARENT':'UNCLASSIFIED',topic:'School administration',reply:'human'};
 if(has(/vacancy|vacancies|\bjob\b|naukri|नौकरी|भर्ती|career|resume/))return {category:'OTHER',topic:'HR',reply:'human'};
 if(has(/supplier|vendor|invoice|सप्लायर|quotation/))return {category:'OTHER',topic:'Procurement',reply:'human'};
 if(has(/accounts department|account office|लेखा विभाग/))return {category:'OTHER',topic:'Accounts',reply:'human'};
 if(has(/admission|campus visit|campus tour|दाखिला|दाख़िला|एडमिशन|प्रवेश|enrolment|enrollment|नर्सरी की फीस/))prior='NEW_PARENT';
 else if(has(/existing parent|studies here|already studying|padhta hai|padhti hai|पढ़ता है|पढ़ती है/))prior='EXISTING_PARENT';
 if(has(/principal|प्रिंसिपल|holiday|छुट्टी|chhutti|bus route|बस रूट|bus timing/))return {category:prior,topic:has(/bus|बस/)?'Transport':'School administration',reply:'human'};
 if(has(/school timings?|school hours|school kitne baje|स्कूल का समय|स्कूल कितने बजे/))return {category:prior,topic:'School timings',id:'FAQ-081'};
 const resolve=(id)=>{const num=Number(id.slice(4));if(prior==='OTHER')return {category:prior,topic:'School administration',reply:'human'};if(prior==='EXISTING_PARENT'&&![81,85,141,144,147].includes(num))return {category:prior,topic:'Existing parent support',reply:'human'};if(prior==='UNCLASSIFIED'&&(num>=21&&num<=80||num>=191))prior='NEW_PARENT';return {category:prior,topic:'FAQ',id}};
 // Interpret short follow-ups against the last confirmed topic, not unrelated words.
 if(/^(?:and |aur |और )?(?:kitn[aei] (?:hai|hain|hoga|hogi)|how much(?: is it)?|कितन[ाीे] (?:है|हैं|होगा|होगी))$/.test(n)){
  if(lastIntent==='FAQ-141'||lastIntent==='FAQ-144')return resolve('FAQ-144');
  
  if(lastIntent==='FAQ-061'||lastIntent==='FAQ-062'||lastIntent==='FAQ-063'||lastIntent==='gradeFee')return grade==='Nursery'?resolve('FAQ-061'):grade==='Class 1'?resolve('FAQ-062'):grade?{category:'NEW_PARENT',topic:'Class-specific fees',reply:'gradeFee'}:resolve('FAQ-063');
 }
 if(/^(?:and |aur |और )?(?:when|kab|कब|time|timings|समय|किस समय)$/.test(n)&&['FAQ-191','FAQ-192','FAQ-193','FAQ-194'].includes(lastIntent))return resolve('FAQ-194');
 const mentioned=extractGrade(n,awaitingGrade&&prior==='NEW_PARENT');
 if(prior==='NEW_PARENT'&&mentioned&&awaitingGrade&&lastIntent==='FAQ-063'&&!has(/admission|process|visit|bus|transport|एडमिशन|विजिट|बस/)){
  if(mentioned==='Nursery')return {...resolve('FAQ-061'),grade:mentioned};if(mentioned==='Class 1')return {...resolve('FAQ-062'),grade:mentioned};return {category:prior,topic:'Class-specific fees',reply:'gradeFee',grade:mentioned};
 }
 const isFee=has(/fees?|फीस|फ़ीस|शुल्क|charges?|खर्च|किराय/), specificPayment=has(/transport|bus|बस|ट्रांसपोर्ट|one time|admission fee|admission charge|एडमिशन (की )?फीस|प्रवेश शुल्क|monthly|quarterly|installment|मासिक|तिमाही|किस्त|discount|concession|scholarship|छूट|रियायत/);
 if(prior==='NEW_PARENT'&&isFee&&!specificPayment&&(mentioned||grade)){
  const g=mentioned||grade;
  if(g==='Nursery')return {...resolve('FAQ-061'),grade:g};
  if(g==='Class 1')return {...resolve('FAQ-062'),grade:g};
  return {category:prior,topic:'Class-specific fees',reply:'gradeFee',grade:g};
 }
 const exact=bank.filter(r=>Object.values(r.variants).flat().some(v=>norm(v)===n));
 if(exact.length===1)return {...resolve(exact[0].id),...(prior==='NEW_PARENT'&&mentioned?{grade:mentioned}:{})};
 const id=knownIntent(n);if(id)return {...resolve(id),...(prior==='NEW_PARENT'&&mentioned?{grade:mentioned}:{})};
 if(prior==='NEW_PARENT'&&mentioned&&(awaitingGrade||has(/admission|एडमिशन|दाखिला|प्रवेश/)))return {category:prior,topic:'Admission class',reply:'admissionOptions',grade:mentioned};

 if(has(/(?:school|campus|aapke school|आपके स्कूल).*(?:facilities|सुविधा|फैसिलिटी)|(?:facilities|सुविधा|फैसिलिटी).*(?:school|campus|स्कूल)|^facilities(?: kya hai)?$|^kya kya facilities/)&&prior!=='OTHER'&&prior!=='EXISTING_PARENT')return {category:prior,topic:'School facilities',reply:'facilities'};
 const key=core(n);
 if(key.split(' ').length>=2){const matches=bank.filter(r=>Object.values(r.variants).flat().some(v=>core(v)===key));if(matches.length===1)return resolve(matches[0].id)}

 const semantic=retrieveMeaning(n);if(semantic)return resolve(semantic);
 if(prior==='NEW_PARENT'&&has(/admissions?|एडमिशन|दाखिला|दाख़िला|प्रवेश|enrolment|enrollment/))return {category:prior,topic:'New admission',reply:'admissionStart'};
 return {category:prior,topic:'Clarification',reply:'clarify'};
}
function guessLanguage(q){if(/[\u0900-\u097f]/.test(q)||/\b(?:hai|hain|hoon|hun|lena|chahiye|mujhe|aap|kaise|kitna|kitni|kitne|kahan|kidhar|karwana|batao|bataiye|kya|kab|shukriya|dhanyavad|mein)\b/i.test(q))return 'hi';if(/[a-z]/i.test(q))return 'en';return autoLang}
const suffix=()=> $('lang').value==='auto'?autoLang:$('lang').value==='en'?'en':'hi';
function recognitionLanguage(){const choice=$('speechLang').value;return ['en-IN','hi-IN'].includes(choice)?choice:$('lang').value==='hi'?'hi-IN':'en-IN'}
function showInputLanguage(){ $('recognitionInfo').textContent='Microphone: '+(recognitionLanguage()==='hi-IN'?'Hindi (India)':'English / Roman Hinglish (India)')+' · Replies: '+($('lang').value==='auto'?'Auto ('+autoLang+')':$('lang').value); }

function stop(){epoch++; if(rec){try{rec.abort()}catch{}rec=null}if(audio){audio.pause();audio=null}if(window.speechSynthesis)window.speechSynthesis.cancel();speaking=false;$('stop').disabled=true;$('mic').disabled=false}
function output(text,id,silent=false){stop();$('reply').textContent=text;$('state').textContent='Aarohi';if(silent||!$('speak').checked){$('voiceStatus').textContent=silent?'Repeated clarification not spoken.':'Spoken replies are off.';return}const token=epoch;
 const finish=(error)=>{if(token===epoch){$('voiceStatus').textContent=error?'Audio could not play. Tap Replay answer, or Test voice.':'Voice playback completed.';speaking=false;$('mic').disabled=false;$('stop').disabled=true;audio=null}};
 const src=clips.get(id+'_'+suffix());speaking=true;$('mic').disabled=true;$('stop').disabled=false;
 if(src){$('voiceStatus').textContent='Playing local recording…';audio=new Audio(src);audio.onended=()=>finish();audio.onerror=()=>finish(true);audio.play().catch(()=>finish(true));return}
 if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){finish(true);return}
 let u=new SpeechSynthesisUtterance(text);u.lang=suffix()==='en'?'en-IN':'hi-IN';const voices=speechSynthesis.getVoices();const v=voices.find(v=>v.lang.toLowerCase()===u.lang.toLowerCase()&&/female|aditi|raveena|swara|heera|lekha/i.test(v.name))||voices.find(v=>v.lang.toLowerCase()===u.lang.toLowerCase());if(v)u.voice=v;u.rate=.93;u.onstart=()=>{if(token===epoch)$('voiceStatus').textContent='Speaking with browser voice…'};u.onend=()=>finish();u.onerror=()=>finish(true);$('voiceStatus').textContent='Starting browser voice…';try{speechSynthesis.resume();speechSynthesis.speak(u)}catch{finish(true)}
}
// A low confidence number is evidence, not a mandatory rejection of a clearly recognized FAQ.
// Only choose another ASR hypothesis when there is no disagreement about the answer.
function selectSpeech(hypotheses){
 const list=hypotheses.filter(x=>x&&typeof x.transcript==='string'&&x.transcript.trim()).slice(0,5);
 if(!list.length)return {q:'',d:{category,topic:'Speech unclear',reply:'low'},note:'No speech transcript received'};
 const choices=list.map(x=>({q:x.transcript,d:route(x.transcript),confidence:x.confidence}));
 const actionable=x=>x.d.id||!['clarify','low'].includes(x.d.reply);
 const first=choices[0];const recognized=choices.filter(actionable);
 // Strong top result stands; low/unknown confidence plus contradictory results should clarify.
 const unique=new Set(recognized.map(x=>x.d.id||x.d.reply));
 if(unique.size>1 && (!(first.confidence>=.8)||!actionable(first)))return {q:first.q,d:{category,topic:'Speech ambiguous',reply:'low'},note:'Different interpretations; check the transcript'};
 if(actionable(first))return {...first,note:'Recognized'};
 if(unique.size===1&&recognized.length)return {...recognized[0],note:'Matched an alternative transcript'};
 return {q:first.q,d:{category,topic:'Speech unclear',reply:'low'},note:'No matching question; edit the transcript'};
}
function renderAnswer(q,d,spoken=false,note=''){
 if($('lang').value==='auto'){autoLang=guessLanguage(q);showInputLanguage()}
 $('heard').textContent=spoken?'Heard: '+q+(note?' · '+note:''):'';
 if(spoken)$('question').value=q;
 category=d.category;if(d.grade)grade=d.grade;awaitingGrade=d.reply==='admissionStart'||d.id==='FAQ-063'||(awaitingGrade&&!d.grade&&d.reply!=='bye');if(d.reply==='bye'){awaitingGrade=false;grade=''};$('category').textContent=labels[category]+' · '+d.topic;
 const r=bank.find(r=>r.id===d.id);
 const unmatched=spoken&&['low','clarify'].includes(d.reply);const text=r?.answer?.[suffix()]||texts[unmatched?'repeatHelp':d.reply||'clarify'][suffix()==='en'?0:1];lastAnswer={text,id:r?.id||d.reply};if(r||d.reply==='gradeFee')lastIntent=lastAnswer.id;else if(d.reply==='admissionStart'||d.reply==='bye'||d.reply==='admissionOptions')lastIntent='';output(text,lastAnswer.id);lastUnmatched=unmatched;
 if(spoken&&['low','clarify'].includes(d.reply)){$('state').textContent='Check what the microphone heard';$('speechHint').textContent='Change microphone language below, or correct the text and press Ask.'}else $('speechHint').textContent='';
}
function ask(q,confidence=1,spoken=false){if(!bank.length)return;if(spoken){const x=selectSpeech([{transcript:q,confidence}]);renderAnswer(x.q,x.d,true,x.note)}else renderAnswer(q,route(q));}
$('form').onsubmit=e=>{e.preventDefault();ask($('question').value);$('question').value=''};
document.querySelectorAll('[data-query]').forEach(b=>b.onclick=()=>ask(b.dataset.query));
$('replay').onclick=()=>{if(lastAnswer)output(lastAnswer.text,lastAnswer.id);else output(texts.welcome[suffix()==='en'?0:1],'welcome')};
$('voiceTest').onclick=()=>output(texts.hello[suffix()==='en'?0:1],'hello');
$('stop').onclick=()=>{stop();$('state').textContent='Stopped'};
$('reset').onclick=()=>{stop();category='UNCLASSIFIED';grade='';awaitingGrade=false;lastUnmatched=false;lastAnswer=null;lastIntent='';autoLang='en';$('category').textContent='';$('heard').textContent='';$('question').value='';$('preview').textContent='';$('reply').textContent=texts.welcome[suffix()==='en'?0:1];$('state').textContent='Ready';$('speechHint').textContent=''};
$('lang').onchange=showInputLanguage;$('speechLang').onchange=showInputLanguage;
$('mic').onclick=()=>{const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR||!window.isSecureContext){$('state').textContent='Speech recognition unavailable. Type a question instead.';return}if(rec||speaking)return;const r=new SR();rec=r;r.lang=recognitionLanguage();r.interimResults=true;r.maxAlternatives=5;r.continuous=false;const token=++epoch;$('mic').disabled=true;$('stop').disabled=false;$('state').textContent='Listening ('+r.lang+')…';$('heard').textContent='Speak now…';$('speechHint').textContent='';let gotFinal=false;r.onresult=e=>{if(token!==epoch||speaking)return;const result=e.results[e.resultIndex||0];if(!result.isFinal){$('heard').textContent='Listening: '+result[0].transcript;return}gotFinal=true;const x=selectSpeech(Array.from(result));renderAnswer(x.q,x.d,true,x.note)};r.onerror=e=>{if(token===epoch){rec=null;$('state').textContent='Microphone: '+(e?.error||'unavailable')+'. Type a question instead.';$('mic').disabled=false;$('stop').disabled=true}};r.onend=()=>{if(token===epoch){rec=null;$('mic').disabled=false;$('stop').disabled=true;if(!gotFinal&&$('state').textContent.startsWith('Listening')){$('state').textContent='No final speech transcript';$('speechHint').textContent='Speak a short sentence, change microphone language, or type your question.'}}};try{r.start()}catch{r.onerror()}};
$('visit').onclick=()=>{$('preview').textContent='Demo only: Admissions would check an available slot and obtain consent before confirming a visit.'};$('callback').onclick=()=>{$('preview').textContent='Demo only: A counselor callback would require consent and a verified contact number.'};
$('pack').onchange=async()=>{const f=$('pack').files[0];if(!f||f.size>25e6)return;try{const t=await f.text(),start=t.indexOf('const db=');if(start<0)throw Error();const end=t.indexOf(';\nconst norm=',start);if(end<0)throw Error();const p=JSON.parse(t.slice(start+9,end));if(p.demo!==true)throw Error();const next=new Map(),valid=s=>typeof s==='string'&&s.length<500000&&/^data:audio\/mpeg;base64,[A-Za-z0-9+/=]+$/.test(s);for(const r of p.records||[]){const known=bank.find(x=>x.id===r.id);for(const l of ['en','hi'])if(known&&known.answer[l]===r.demoAnswer?.[l]&&valid(r[l]))next.set(r.id+'_'+l,r[l])}clips=next;$('packStatus').textContent=clips.size+' matching local FAQ recordings loaded (not uploaded).'}catch{$('packStatus').textContent='Pack not recognized. Browser voice remains available.'}};
fetch('faq.json',{credentials:'omit'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{if(!d.fictional||d.records.length!==200)throw Error();bank=d.records;showInputLanguage();$('state').textContent='Ready · 200 fictional FAQs · v3.8'}).catch(()=>{$('state').textContent='Knowledge bank unavailable. Please reload.'});
