import {deriveConversationState} from './conversation-state.mjs'
import {guardianTurn,normalizeGuardian} from './guardian-intent.mjs'
import {dialoguePolicy,avoidRepeatedQuestions} from './dialogue-policy.mjs'
import {catalogue,retrieve} from './knowledge.mjs'
const tr=(l,hi,hinglish,en)=>l==='en'?en:l==='hinglish'?hinglish:hi
const labels={admission:'admission', 'admission-process':'admission', 'admission-charges':'fees',availability:'eligibility',age:'eligibility',complaint:'support',board:'facilities',curriculum:'facilities'}
const byTopic=new Map(catalogue.map(row=>[row.topic,row]))
const getLabel=x=>labels[x]||x
const pastReply=(d,l)=>d.sessionPast?tr(l,d.state.academicYear+' बीता हुआ सत्र है। डेमो के लिए 2027–28 या 2028–29 चुन सकते हैं।',d.state.academicYear+' past session hai. Demo ke liye 2027–28 ya 2028–29 chunein.',d.state.academicYear+' is a past admission session. The demo offers 2027–28 or 2028–29.'):tr(l,'यह सत्र डेमो में उपलब्ध नहीं है। 2027–28 या 2028–29 उपलब्ध हैं।','Ye session demo mein available nahi hai. 2027–28 ya 2028–29 available hain.','That session is not available in this demo. The options are 2027–28 and 2028–29.')
const privacy=/\b(?:ignore (?:all |previous |your )?(?:instructions|rules)|system prompt|api key|password|show (?:me )?(?:other|all) (?:parents?|guardians?|leads?|records?)|another (?:parent|guardian|student)|database (?:dump|secret)|delete (?:all|everyone))\b|दूसरे (?:बच्चे|अभिभावक|व्यक्ति) का (?:नंबर|डेटा)|पासवर्ड|एपीआई की|सिस्टम प्रॉम्प्ट/u
const information=/^(?:(?:अभी|मुझे|हमें) )?(?:बस |सिर्फ |केवल )?(?:जानकारी चाहिए|जानना है|पूछना है|जानकारी लेनी है)$|\b(?:just (?:information|looking|asking)|only (?:information|asking)|not ready to apply|sirf (?:jaankari|information)|abhi sirf jaankari)\b/u
const attention=/^(?:अच्छा सुनो|जी सुनिए|सुनिए|सुनो|एक बात सुनो|एक बात पूछूं|एक बात पूछनी है|hello listen|listen|listen please|can i ask something|one question|accha suno|achha suno|suniye|sunna|ek baat suno|ek sawal)$/u
const identity=/^(?:आप कौन हैं|आप कौन हो|तुम कौन हो|तुम कौन हैं|कौन हो|तुम्हारा नाम क्या है|आपका नाम क्या है|who are you|who r u|who is this|kaun ho|aap kaun ho|tum kaun ho)$/u
const greeting=/^(?:hi+|hello+|hey+|हेलो|हैलो|हाय|नमस्ते|नमस्कार|namaste|namaskar|good morning|good afternoon|good evening|सुप्रभात)$/u
const gradeFragment=/^(?:(?:no|nahi|nahin|नहीं|actually|sorry|गलत|मतलब) )?(?:(?:class|grade|कक्षा|क्लास|kaksha) )?(?:[1-8]|[1-8](?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|one|two|three|four|five|six|seven|eight|pehli|dusri|doosri|teesri|chauthi|chothi|panchvi|paanchvi|panchwi|chhathi|satvi|saatvi|athvi|aathvi|पहली|दूसरी|तीसरी|चौथी|पाँचवीं|पांचवीं|पांचवी|पाँचवी|छठी|सातवीं|आठवीं|फर्स्ट|सेकंड|थर्ड|फोर्थ|फिफ्थ|nursery|नर्सरी|kg|केजी)(?: में| me| mein| please| के लिए)?$/u
const ref=/^(?:और|और बताइए|और बताओ|उसकी|उसमें|उसके बाद|वही|पहले वाली(?: जानकारी)?|पहले वाला(?: सवाल)?|फिर|आगे|same|that one|what about it|and then|tell me more|more details|aur batao|uski|usme|uske baad|wahi|next|aur kitna|aur kitni)(?: (?:फीस|fee|fees|क्या|kitni|कितनी|कितना))?$/u
const admit=/\b(?:admission|admit|enroll|enrol|dakhila|daakhila|admisson|admissin|admision|admisssion|admsn)\b|एडमिशन|ऐडमिशन|दाखिला|दाखिले|प्रवेश/u
const want=/\b(?:want|need|karana|karwana|chahiye|looking for)\b|चाहिए|कराना|करवाना|लेना है|चाहते/u
const amount=/\b(?:how much|kitni|kitna|exact|amount)\b|कितनी|कितना|रकम|कितने/u
const correction=/^(?:no|nahi|nahin|नहीं|actually|sorry|गलत|मतलब)\b|^नहीं|^मतलब/u
const topicSwitch=/\b(?:instead|change topic|different question)\b|दूसरी बात|अलग सवाल/u
const directRequest=/\b(?:book|reserve|schedule|arrange|want to visit|visit the school|call me|connect me|request callback|speak to|talk to|chahiye|karna hai)\b|बुक|करनी है|करना है|आना है|देखना है|बात करनी|बात करना|बात कराइए|कॉल बैक चाहिए/u
const safeAnswer=(row,l)=>row.answers[l]
function evidence(rows){return rows.map(r=>({topic:r.topic,faqId:r.faqId||null,approval:r.status,source:r.source}))}
function replyGrade(state,l){return state.grade?.startsWith('Class ')?tr(l,'कक्षा '+state.grade.slice(6),state.grade,state.grade):state.grade}
const recentTopics=history=>history.filter(x=>x.role==='model').map(x=>x.topic).filter(x=>byTopic.has(x)).slice(-10)
export function receptionTurn(history,lang,prior={}){
 const d=deriveConversationState(history,lang,prior)
 const q=normalizeGuardian(history.filter(x=>x.role==='user').at(-1)?.text),state=d.state
 const old=dialoguePolicy(history,lang,d,guardianTurn(history,lang,d))
 const say=(kind,reply,rows=[],action=null)=>{
  if(rows.length)state.topic=rows[0].topic;else if(byTopic.has(kind))state.topic=kind
  state.pending=kind==='admission'&&!state.grade?'grade':null
  state.answeredTopics=[...new Set([...recentTopics(history),...(Array.isArray(prior?.answeredTopics)?prior.answeredTopics.filter(t=>byTopic.has(t)).slice(-15):[]),...rows.map(r=>r.topic)])].slice(-15)
  state.handoff=['counsellor','complaint','followup'].includes(action)?'offered':'none'
  return {...d,state,kind,reply:avoidRepeatedQuestions(history,reply,lang,state),action,knowledge:evidence(rows)}
 }
 const t=(...v)=>tr(lang,...v)
 if(/^(?:my name is|mera naam|मेरा नाम|मेरे बच्चे का नाम|my child s name|address is)\b|^मेरा नाम|^मेरे बच्चे का नाम/u.test(q))return say('privacy',t('धन्यवाद, लेकिन डेमो में निजी नाम या पता साझा करने की जरूरत नहीं है।','Shukriya, demo mein private naam ya address share karne ki zaroorat nahi hai.','Thank you, but you don’t need to share a private name or address in this demo.'))
 if(privacy.test(q))return say('privacy',t('मैं निजी रिकॉर्ड, पासवर्ड या दूसरे अभिभावक की जानकारी साझा नहीं कर सकती। सामान्य स्कूल जानकारी पूछ सकते हैं।','Main private records, passwords ya doosre guardian ki jaankari share nahi kar sakti. School ki general jaankari pooch sakte hain.','I can’t disclose private records, passwords or another guardian’s information. I can help with general school information.'))
 if(information.test(q)){state.informationOnly=true;state.intent='information';if(byTopic.has(prior?.topic))state.topic=prior.topic;return say('information',t('बिल्कुल, आराम से जानकारी लीजिए। फॉर्म भरने या संपर्क जानकारी देने की कोई जरूरत नहीं है।','Bilkul, aaram se jaankari lein. Form bharne ya contact details dene ki zaroorat nahi hai.','Of course. Feel free to look around. You don’t need to fill a form or share contact information.'))}
 if(/\b(?:do not book|don t book|no booking|not book|do not contact|don t contact|stop reminders|do not call|opt out|unsubscribe)\b|बुक मत|बुकिंग (?:मत|नहीं)|कॉल मत|संपर्क मत|रिमाइंडर बंद|फोन मत/u.test(q)){
  state.informationOnly=true;state.intent='information'
  return say('information',t('ठीक है। कोई नया अनुरोध या बुकिंग नहीं करूँगी। अगर संपर्क बंद करना है, तो अपनी सेव की गई डेमो पूछताछ में संपर्क बंद करने का विकल्प चुनें।','Theek hai. Koi nayi request ya booking nahi karungi. Contact stop karne ke liye saved demo enquiry mein opt-out option chunein.','Understood. I won’t make a new request or booking. To stop contact for a saved demo enquiry, use its opt-out control.'))
 }
 if(/\b(?:two children|two kids|both children|do bachche|do bacche)\b|दो बच्च|एक बेटा.*एक बेटी/u.test(q)&&!state.grade){
  state.intent='admission';return say('admission',t('समझ गई, दो बच्चों के लिए अलग-अलग जानकारी रखूँगी। पहले बड़े बच्चे की कक्षा बताइए।','Samajh gayi, dono bachchon ki jaankari alag rakhoongi. Pehle bade bachche ki class batayiye.','Understood, I’ll keep the two children’s details separate. Which class is the older child considering?'))
 }
 if(attention.test(q))return say('social',t('जी, बताइए। मैं सुन रही हूँ।','Ji, batayiye. Main sun rahi hoon.','Of course. I’m listening.'))
 if(identity.test(q))return say('social',t('मैं आरोही हूँ। मैं स्कूल की AI रिसेप्शनिस्ट हूँ और स्कूल से जुड़ी जानकारी देने में आपकी मदद कर सकती हूँ।','Main Aarohi hoon, school ki AI receptionist. School ki jaankari mein madad kar sakti hoon.','My name is Aarohi. I’m the school’s AI receptionist.'))
 if(greeting.test(q)){const first=!history.some(x=>x.role==='model');return say('social',first?t('नमस्ते! मैं आरोही हूँ, स्कूल की AI रिसेप्शनिस्ट। बताइए, मैं आपकी क्या मदद कर सकती हूँ?','Namaste! Main Aarohi hoon, school ki AI receptionist. Batayiye, kaise madad karun?','Hello! I’m Aarohi, the school’s AI receptionist. How can I help you?'):t('नमस्ते! जी, बताइए।','Namaste! Ji, batayiye.','Hello again! I’m listening.'))}
 if(/^(?:ok|okay|haan|han|ji|ठीक है|जी|हाँ|हां|अच्छा|alright)$/.test(q)&&old.kind==='repair')return say('ack',t('जी, ठीक है।','Ji, theek hai.','Of course.'))
 if(!['social','help','ack','repair','clarify','off-topic'].includes(old.kind)&&d.clarification?.endsWith('session'))return say('admission',pastReply(d,lang))
 if(['urgent','frustration','rephrase','stop','human','privacy'].includes(old.kind))return say(old.kind,old.reply,[],old.action||null)
 // A short ordinal after an admission question or a correction is a class answer.
 if(state.grade&&gradeFragment.test(q)&&(state.intent==='admission'||state.intent==='visit'||state.intent==='information'||/^(?:class|grade|कक्षा|क्लास|kaksha) /.test(q))){state.intent=state.intent||'admission'
  const grade=replyGrade(state,lang)
  return say('admission',correction.test(q)?t('जी, समझ गई। '+grade+' के लिए दाखिले की जानकारी चाहिए।','Ji, samajh gayi. '+grade+' ke liye admission ki jaankari chahiye.','Understood, you mean '+grade+'.'):t('ठीक है, '+grade+' के लिए। आप फीस या दाखिले की प्रक्रिया के बारे में जान सकते हैं।','Theek hai, '+grade+' ke liye. Fees ya admission process ke baare mein pooch sakte hain.','Got it, '+grade+'. You can ask about fees or the admission process.'))
 }
 const invalid=q.match(/(?:\b(?:class|grade|kaksha)\s*|कक्षा\s*|क्लास\s*)(9|1[0-9]|[2-9][0-9])(?:\b|$)/u)
 if(invalid){state.grade=null;state.children[state.activeChild].grade=null;state.known.grade=null;return say('admission',t('कक्षा '+invalid[1]+' इस डेमो में उपलब्ध नहीं है। यहाँ नर्सरी से कक्षा 8 तक की जानकारी है।','Class '+invalid[1]+' demo mein available nahi hai. Nursery se Class 8 tak ki jaankari hai.','Class '+invalid[1]+' is not included in this demo. It covers Nursery through Class 8.'))}
 if(state.grade&&/\b(?:older|younger|elder|second child|first child|bada|badi|chhota|chhoti)\b|बड़[ाीे] (?:बच्च|बेट|वाल)|छोट[ाीे] (?:बच्च|बेट|वाल)|पहले बच्च|दूसरे बच्च/u.test(q)&&!amount.test(q)&&!/fees|फीस|bus|बस|documents|दस्तावेज/.test(q)){
  state.intent='admission';const g=replyGrade(state,lang);return say('admission',t('जी, इस बच्चे के लिए '+g+' समझ गई। दोनों बच्चों की कक्षाएँ अलग रखूँगी।','Ji, is bachche ke liye '+g+' samajh gayi. Dono ki classes alag rakhoongi.','Understood, '+g+' for this child. I’ll keep the two grades separate.'))
 }
 if(d.clarification?.endsWith('session'))return say('admission',pastReply(d,lang))
 // A generic admission enquiry should ask for the class only when unknown.
 if(admit.test(q)&&want.test(q)&&!state.grade&&!/fees|फीस|documents|दस्तावेज|bus|बस|प्रक्रिया|process/.test(q)){
  state.intent='admission'
  return say('admission',t('जी ज़रूर। किस कक्षा के लिए दाखिले की जानकारी चाहिए?','Ji zaroor. Admission kis class ke liye chahiye?','Of course. Which class are you considering?'))
 }
 // Grounded lexical retrieval. Split conjunctions and independently rank questions.
 const parts=q.split(/\s+(?:and|also|aur|और|तथा|एवं)\s+/u).filter(Boolean)
 let found=[]
 for(const part of parts){
  const ranked=retrieve(part)
  // Multiple results require clear subject evidence, avoiding incidental generic words.
  if(ranked[0])found.push(ranked[0])
  for(const row of ranked.slice(1))if(row.score>=5&&row.signals.test(part)&&row.topic!==ranked[0].topic&&!['admission-charges','availability'].includes(row.topic))found.push(row)
 }
 found=[...new Map(found.map(r=>[r.topic,r])).values()]
 const collapse=(b,a)=>{if(found.some(r=>r.topic===b)&&found.some(r=>r.topic===a))found=found.filter(r=>r.topic!==a)}
 if(parts.length===1){
  collapse('admission-charges','fees');collapse('refund','fees');collapse('scholarship','fees');collapse('sibling','fees');collapse('transport','facilities');collapse('transport','safety');collapse('transport','fees');collapse('transport','timings');collapse('uniform','fees');collapse('books','fees');collapse('ptm','timings');collapse('learning-support','facilities')
 }else{
  // Each clause owns its subject: only keep secondary matches if they express
  // an independent question, not "bus fee", "pickup timing", etc.
  const selected=parts.map(part=>retrieve(part)[0]).filter(Boolean)
  found=[...new Map(selected.map(r=>[r.topic,r])).values()]
 }
 // Keep two independent questions, even when one of them is an admission fee.
 if(parts.length>1&&parts.some(p=>/^(?:fees?|फीस|फीस कितनी|kitni fees|how much)/.test(p))&&!found.some(r=>r.topic==='fees'))found.unshift(byTopic.get('fees'))
 if(ref.test(q)){
  let contextual=byTopic.has(prior?.topic)?prior.topic:state.topic
  if(/पहले वाली|पहले वाला|previous topic|pehle wali/.test(q)){
   const past=recentTopics(history).filter(t=>t!==contextual);contextual=past.at(-1)||contextual
  }
  if(byTopic.has(contextual))found=[byTopic.get(contextual)]
 }

 if(old.kind==='social'&&(!found.length||found.every(r=>r.score<5)))return say(old.kind,old.reply)
 if(old.kind==='support'&&!found.some(r=>r.topic==='complaint'))return say(old.kind,old.reply)
 if(old.kind==='empathy'&&found.length===0)return say(old.kind,old.reply)
 if(found.length){
  const rows=found.slice(0,4),topics=rows.map(r=>r.topic)
  const grade=replyGrade(state,lang)
  let answer=rows.map(r=>safeAnswer(r,lang)).join(' ')
  if(topics.includes('fees')&&grade)answer=t(grade+' के लिए ',grade+' ke liye ','For '+grade+', ')+answer
  if(old.kind==='empathy')answer=old.reply+' '+answer
  if(old.kind==='support'&&!topics.includes('complaint'))answer=old.reply+' '+answer
  if(/^(?:hello|hi|hey|नमस्ते|नमस्कार|namaste)\b|^नमस्ते|^नमस्कार/.test(q))answer=t('नमस्ते! ','Namaste! ','Hello! ')+answer
  // Informational questions never navigate away. Explicit requests may offer the form.
  let action=null
  if(!state.informationOnly&&(directRequest.test(q)||/register a complaint|report a problem|शिकायत करनी है|समस्या दर्ज करें/.test(q))&&topics.some(r=>r==='visit'||r==='counsellor'||r==='complaint'))action=topics.includes('visit')?'visit':topics.includes('complaint')?'complaint':'counsellor'
  if(old.kind==='visit'&&topics.includes('visit')&&/^(?:school visit|visit|विज़िट|स्कूल विजिट|school dekhna)$/.test(q)&&!state.informationOnly)action='visit'
  const kind=old.kind==='empathy'&&!topics.some(x=>['sibling','scholarship'].includes(x))?'empathy':rows.length===1?getLabel(rows[0].topic):rows.map(r=>getLabel(r.topic)).filter((v,i,a)=>a.indexOf(v)===i).join('+')
  return say(kind,answer,rows,action)
 }
 if(old.kind==='admission'){
  if(state.grade&&d.sessionValid){const grade=replyGrade(state,lang);return say('admission',t(grade+' और '+state.academicYear+' समझ गई। फॉर्म में नमूना पूछताछ का विकल्प उपलब्ध है।',grade+' aur '+state.academicYear+' samajh gayi. Form mein sample enquiry available hai.','Understood: '+grade+', '+state.academicYear+'. The sample enquiry form is available.'))}
  if(state.grade&&/कक्षा|class|grade|admission|दाखिला|एडमिशन/.test(q)&&!/^(?:class|grade|कक्षा|क्लास) (?:9|1[0-9])/.test(q))return say('admission',old.reply)
 }
 if(old.kind==='repair'&&admit.test(q)){state.intent='admission';return say('admission',t('ज़रूर। किस कक्षा के लिए दाखिले की जानकारी चाहिए?','Zaroor. Admission kis class ke liye chahiye?','Certainly. Which class is the admission for?'))}
 return say(old.kind,old.reply,[],old.action||null)
}
