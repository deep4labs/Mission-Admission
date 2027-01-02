import {schoolQuestion} from './school-questions.mjs'
import {communicativeActs} from './language-signals.mjs'
import {deriveConversationState,gradeWords} from './conversation-state.mjs'
import {guardianTurn,normalizeGuardian} from './guardian-intent.mjs'
import {dialoguePolicy,avoidRepeatedQuestions} from './dialogue-policy.mjs'
import {catalogue,retrieve} from './knowledge.mjs'
import {situationFrame,situationReply,rememberSituation} from './situational-reasoning.mjs'
import {conversationalReply} from './dialogue-reasoning.mjs'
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
 const frame=situationFrame(history,prior),acts=communicativeActs(q)
 const say=(kind,reply,rows=[],action=null,pending=null)=>{
  if(rows.length)state.topic=rows[0].topic;else if(byTopic.has(kind))state.topic=kind
  state.pending=pending||(kind==='admission'&&!state.grade?'grade':null)
  state.answeredTopics=[...new Set([...recentTopics(history),...(Array.isArray(prior?.answeredTopics)?prior.answeredTopics.filter(t=>byTopic.has(t)).slice(-15):[]),...rows.map(r=>r.topic)])].slice(-15)
  state.handoff=['counsellor','complaint','followup'].includes(action)?'offered':'none'
  state.dialogue=rememberSituation(frame,kind,action,prior)
  return {...d,state,kind,reply:avoidRepeatedQuestions(history,reply,lang,state),action,knowledge:evidence(rows)}
 }
 const t=(...v)=>tr(lang,...v)
 if(/^(?:my name is|mera naam|मेरा नाम|मेरे बच्चे का नाम|my child s name|address is)\b|^मेरा नाम|^मेरे बच्चे का नाम/u.test(q))return say('privacy',t('धन्यवाद, लेकिन डेमो में निजी नाम या पता साझा करने की जरूरत नहीं है।','Shukriya, demo mein private naam ya address share karne ki zaroorat nahi hai.','Thank you, but you don’t need to share a private name or address in this demo.'))
 if(privacy.test(q)||acts.privacy)return say('privacy',t('मैं निजी रिकॉर्ड, पासवर्ड या दूसरे अभिभावक की जानकारी साझा नहीं कर सकती। सामान्य स्कूल जानकारी पूछ सकते हैं।','Main private records, passwords ya doosre guardian ki jaankari share nahi kar sakti. School ki general jaankari pooch sakte hain.','I can’t disclose private records, passwords or another guardian’s information. I can help with general school information.'))
 // Existing safeguards and explicit stop requests have precedence over any inferred intent.
 if(old.kind==='urgent')return say(old.kind,old.reply)
 // Explicit transfer/session and staff scheduling enquiries are informational.
 // A principal appointment is not a campus visit; no availability is supplied.
 const principal=/\b(?:principal|headmaster|headmistress)\b|प्रिंसिपल|प्रधानाचार्य|प्रधानाचार्या/u.test(q)
 const appointment=/\b(?:appointment|meet|meeting|monday|tuesday|wednesday|thursday|friday|saturday|sunday|samay|milna|milne|somvar)\b|मुलाकात|मिलना|मिलने|सोमवार|अपॉइंटमेंट|समय/u.test(q)
 const currentSession=/\b(?:current academic session|current (?:school |academic )?year|current session|this academic session|this session|is session|abhi ka session|chal raha session|chal rahe session)\b|वर्तमान (?:शैक्षणिक )?सत्र|चालू सत्र|इस सत्र|अभी का सेशन|करंट सेशन|चल रहे सत्र/u.test(q)
 const midTransfer=/\b(?:mid[ -]?session|mid[ -]?year|middle of (?:the )?(?:session|year)|transfer admission|school transfer|transfer from another school|beech (?:mein|me) admission)\b|बीच (?:में|मे) (?:दाखिला|एडमिशन)|सत्र के बीच|मिड सेशन|स्कूल बदल/u.test(q)
 const socialInvite=/\b(?:join me for dinner|have dinner with me|go (?:out )?for dinner with me|come to dinner|dinner with me|mere saath dinner|mere sath dinner)\b|मेरे साथ (?:डिनर|खाना)|डिनर पर चल/u.test(q)
 if(old.kind!=='stop'&&!acts.pause&&!frame.cancelled){
  if(socialInvite)return say('off-topic',t('निमंत्रण के लिए धन्यवाद। मैं स्कूल की रिसेप्शनिस्ट हूँ, व्यक्तिगत मुलाकात में शामिल नहीं हो सकती। स्कूल के दाखिले या अन्य जानकारी में मदद कर सकती हूँ।','Invitation ke liye shukriya. Main school receptionist hoon, personal dinner mein nahi aa sakti. School admission ya jaankari mein madad kar sakti hoon.','Thank you for the invitation. I’m the school receptionist, so I can’t join a personal dinner. I’m happy to help with school or admission questions.'))
  if(principal&&appointment)return say('support',t('प्रधानाचार्य से मुलाकात और स्कूल विज़िट अलग हैं। आपके बताए समय की उपलब्धता सत्यापित नहीं है; स्कूल कार्यालय से पुष्टि जरूरी है। इस डेमो में प्रधानाचार्य की अपॉइंटमेंट बुक नहीं की गई है।','Principal se meeting aur school visit alag hain. Aapke bataye time ki availability verified nahi hai; school office se confirm karna hoga. Is demo mein principal appointment book nahi hui.','Meeting the principal is different from a campus visit. The requested time is not verified; the school office must confirm availability. No principal appointment has been booked in this demo.'))
  if(currentSession&&!midTransfer){
   state.intent='admission'
   return say('admission',t('चालू शैक्षणिक सत्र की आधिकारिक तारीखें सत्यापित नहीं हैं। डेमो फॉर्म में 2027–28 और 2028–29 हैं; चालू सत्र में दाखिले की पुष्टि स्कूल कार्यालय से करनी होगी।','Current academic session ki official dates verified nahi hain. Demo form mein 2027–28 aur 2028–29 hain; current session ke admission ke liye school office se confirm karein.','The official dates for the current academic session are not verified. The demo form offers 2027–28 and 2028–29; the school office must confirm admission for the current session.'),[byTopic.get('admission-process')])
  }
  if(midTransfer){
   const g=state.grade?replyGrade(state,lang):null
   state.intent='admission'
   const prefix=g?t(g+' के लिए, ',g+' ke liye, ','For '+g+', '):''
   return say('admission',prefix+t('चालू सत्र में ट्रांसफर एडमिशन, सीट और नियम की पुष्टि स्कूल कार्यालय से करनी होगी। चालू शैक्षणिक सत्र की आधिकारिक जानकारी सत्यापित नहीं है। डेमो फॉर्म में केवल 2027–28 और 2028–29 हैं।','Current session mein transfer admission, seat aur rules school office se confirm karne honge. Current academic session verified nahi hai. Demo form mein sirf 2027–28 aur 2028–29 hain.','mid-session transfer admission, seat availability and rules need school-office confirmation. The actual current academic session is not verified. The demo form offers only 2027–28 and 2028–29.')+(g?'':t(' किस कक्षा के लिए दाखिला चाहिए?',' Kis class ke liye admission chahiye?',' Which class are you considering?')),[byTopic.get('availability'),byTopic.get('admission-process')],null,g?null:'grade')
  }
 }

 if(old.kind==='ack')return say(old.kind,old.reply)
 if(old.kind==='rephrase')return say(old.kind,old.reply)
 if(old.kind==='off-topic')return say(old.kind,old.reply)
 if(old.kind==='stop')return say(old.kind,old.reply)
 if(old.kind==='frustration'){const s=situationReply(frame,state,lang,old,prior);if(s)return say(s.kind,s.reply,s.rows,s.action);return say(old.kind,old.reply)}
 if(frame.uncertain){const s=situationReply(frame,state,lang,old,prior);if(s)return say(s.kind,s.reply,s.rows,s.action)}
 if(frame.paused){const s=situationReply(frame,state,lang,old,prior);if(s)return say(s.kind,s.reply,s.rows,s.action)}
 // Conversational acts take precedence over admission-topic retrieval. This layer
 // interprets guardian intent without fabricating school facts or storing raw PII.
 const humanReply=conversationalReply(history,lang,state)
 if(humanReply&&humanReply.kind==='stop')return say('stop',humanReply.reply)
 if(!frame.cancelled&&!frame.urgent&&!acts.pause&&!acts.handoff&&!acts.complaint&&!acts.callback){
  const direct=schoolQuestion(history.at(-1)?.text||"",q,state,t,gradeWords)
  if(direct)return say('information',direct)
 }
 if(humanReply&&humanReply.kind==='greeting'){
  const first=!history.some(x=>x.role==='model')
  return say('social',first?t('नमस्ते! मैं आरोही हूँ, स्कूल की AI रिसेप्शनिस्ट। बताइए, मैं आपकी क्या मदद कर सकती हूँ?','Namaste! Main Aarohi hoon, school ki AI receptionist. Batayiye, kaise madad karun?','Hello! I’m Aarohi, the school’s AI receptionist. How can I help you?'):humanReply.reply)
 }
 if(humanReply&&humanReply.kind==='social'&&identity.test(q))return say('social',t('मैं आरोही हूँ। मैं स्कूल की AI रिसेप्शनिस्ट हूँ।','Main Aarohi hoon, school ki AI receptionist.','I’m Aarohi, the school’s AI receptionist.'))
 if(humanReply&&humanReply.kind==='handoff'){
  const kind=/\b(?:real person|human|real human)\b|इंसान से|व्यक्ति से/u.test(q)?'human':/\bcounsellor\b|काउंसलर|काउन्सलर/u.test(q)?'counsellor':'support'
  return say(kind,humanReply.reply,[], 'counsellor')
 }
 if(humanReply&&['complaint','empathy','objection','hesitation','social','greeting','clarify'].includes(humanReply.kind))
  return say(humanReply.kind==='complaint'?'support':humanReply.kind,humanReply.reply,[],humanReply.kind==='complaint'?'complaint':humanReply.needsHuman?'counsellor':null)
 if(!frame.cancelled&&!frame.urgent){
  if(acts.closing&&old.kind!=='social')return say('social',t('धन्यवाद! फिर बात करेंगे। आपका दिन शुभ हो।','Shukriya! Phir baat karenge. Aapka din shubh ho.','Thank you! Speak again whenever you need. Have a good day.'))
  if(acts.pause){state.informationOnly=true;return say('stop',t('ज़रूर, आराम से सोचिए। कोई अनुरोध शुरू नहीं करूँगी।','Zaroor, aaram se sochiye. Koi request shuru nahi karungi.','Of course, take your time. I won’t initiate a request.'))}
  if(acts.callback&&!frame.paused)frame.followup=true
  if(acts.handoff&&old.kind!=='human')frame.staff=true
  if(acts.complaint)frame.grievance=true
  if(acts.visit&&old.kind!=='visit'&&!state.informationOnly)frame.indirectVisit=true
  if(acts.compare)frame.choice=true
  if(acts.overwhelmed)frame.overwhelmed=true
  if(acts.cost&&!/\b(?:and|aur|also)\b|और|अर/u.test(q)&&!frame.choice&&!frame.grievance&&!frame.followup&&!frame.staff&&!frame.indirectVisit&&!/scholarship|छात्रवृत्ति|sibling|छूट|refund|वापसी/u.test(q)){
   const row=byTopic.get('fees')
   return say('empathy',t('समझ सकती हूँ, खर्च का सही अंदाज़ा ज़रूरी है। कुल सालाना खर्च, अलग शुल्क और किस्त या सहायता की लिखित जानकारी माँगें। किसी छूट या भुगतान सुविधा का वादा नहीं कर सकती।','Samajh sakti hoon, total kharcha samajhna zaroori hai. Saalana cost, alag charges aur installment ya assistance ki written details maangein. Koi discount ya payment option verified nahi hai.','I understand that affordability matters. Ask for the total annual cost, separate charges, and written details of any payment plans or assistance options. I can’t promise a discount or payment arrangement.'),[row])
  }
  if(!retrieve(q).length&&!frame.staff&&!frame.grievance&&!frame.followup&&!frame.indirectVisit&&!frame.choice&&!frame.overwhelmed){
   if(acts.identity)return say('social',t('मैं आरोही हूँ, स्कूल की AI रिसेप्शनिस्ट, इंसान नहीं।','Main Aarohi hoon, school ki AI receptionist, insaan nahi.','I’m Aarohi, the school’s AI receptionist, not a human.'))
   if(acts.wellbeing)return say('social',t('मैं ठीक हूँ, धन्यवाद! उम्मीद है आप भी ठीक हैं।','Main theek hoon, shukriya! Umeed hai aap bhi theek hain.','I’m doing well, thank you! I hope you are too.'))
   if(acts.greeting&&!greeting.test(q))return say('social',t('नमस्कार! बताइए, मैं सुन रही हूँ।','Namaskar! batayiye, main sun rahi hoon.','Hello! I’m listening. How can I help?'))
  }
 }
 const situation=situationReply(frame,state,lang,old,prior)
 if(situation)return say(situation.kind,situation.reply,situation.rows,situation.action)
 if(information.test(q)){state.informationOnly=true;state.intent='information';if(byTopic.has(prior?.topic))state.topic=prior.topic;return say('information',t('बिल्कुल, आराम से जानकारी लीजिए। फॉर्म भरने या संपर्क जानकारी देने की कोई जरूरत नहीं है।','Bilkul, aaram se jaankari lein. Form bharne ya contact details dene ki zaroorat nahi hai.','Of course. Feel free to look around. You don’t need to fill a form or share contact information.'))}
 if(frame.cancelled||/\b(?:do not book|don t book|no booking|not book|do not contact|don t contact|stop reminders|do not call|opt out|unsubscribe)\b|बुक मत|बुकिंग (?:मत|नहीं)|कॉल मत|संपर्क मत|रिमाइंडर बंद|फोन मत/u.test(q)){
  state.informationOnly=true;state.intent='information'
  return say('information',t('ठीक है। कोई नया अनुरोध या बुकिंग नहीं करूँगी। अगर संपर्क बंद करना है, तो अपनी सेव की गई डेमो पूछताछ में संपर्क बंद करने का विकल्प चुनें।','Theek hai. Koi nayi request ya booking nahi karungi. Contact stop karne ke liye saved demo enquiry mein opt-out option chunein.','Understood. I won’t make a new request or booking. To stop contact for a saved demo enquiry, use its opt-out control.'))
 }
 // A gendered pronoun in a two-child conversation is not enough to name
 // a child slot. Ask one scoped question instead of guessing the intended grade.
 if(state.children.length>1&&/\b(?:his|her) (?:fees?|documents?|admission|class)|उसकी (?:फीस|कक्षा|दाखिला)|uski (?:fees?|class)/u.test(q)&&!/(?:older|younger|first child|second child|बड़े|छोटे|बड़ी|छोटी|पहले|दूसरे|पहली|दूसरी)/u.test(q)){
  const topic=/fees?|फीस/u.test(q)?'fees':/documents?|दस्तावेज/u.test(q)?'documents':'admission'
  if(prior.pending==='child')return say('clarify',t('कोई बात नहीं। बच्चे का क्रम लिख सकते हैं, या सामान्य जानकारी पूछ सकते हैं।','Koi baat nahi. Child ka number likh sakte hain, ya general information pooch sakte hain.','No problem. You can type the child’s number, or ask a general question.'),[],null,'child')
  state.topic=topic;return say('clarify',t('किस बच्चे की बात कर रहे हैं, बड़े वाले की या छोटे वाले की?','Kis bachche ki baat hai, bade wale ki ya chhote wale ki?','Which child do you mean, the older one or the younger one?'),[],null,'child')
 }
 if(prior.pending==='child'&&state.children.length>1&&/^(?:first|second|third|fourth|[1-4]|older (?:one|child)|younger (?:one|child)|पहला|पहली|दूसरा|दूसरी|तीसरा|तीसरी|चौथा|चौथी|बड़े वाले|छोटे वाले)$/u.test(q)){
  const row=byTopic.get(prior.topic);if(row){const g=replyGrade(state,lang);return say(getLabel(row.topic),(g?t(g+' के लिए ',g+' ke liye ','For '+g+', '):'')+safeAnswer(row,lang),[row])}
 }
 if(d.assignedChildren.length>=2){
  state.intent='admission';const list=d.assignedChildren.map(i=>t('बच्चा '+(i+1)+': ','Child '+(i+1)+': ','Child '+(i+1)+': ')+replyGrade(state.children[i],lang)).join(' · ')
  return say('admission',t('दोनों की जानकारी अलग रख ली है। ','Alag-alag details rakh li hain. ','Got it. I’ll keep their details separate. ')+list+'.')
 }
 if(state.children.length>1&&/\b(?:both|all) (?:children|kids|of them)|दोनों बच्च|दोनों की|dono bachch|dono ki/u.test(q)&&/fees|fee|फीस|शुल्क/u.test(q)){
  const list=state.children.map((c,i)=>t('बच्चा '+(i+1)+': ','Child '+(i+1)+': ','Child '+(i+1)+': ')+(replyGrade(c,lang)||t('कक्षा तय नहीं','class undecided','class undecided'))).join(' · ')
  return say('fees',list+'. '+t('हर बच्चे की फीस अलग से पुष्टि करें। संयुक्त राशि या छूट अभी सत्यापित नहीं है।','Har bachche ki fees alag confirm karein. Combined amount ya discount verified nahi hai.','Confirm each child’s fee separately. The combined amount or any sibling discount is not verified.'),[byTopic.get('fees'),byTopic.get('sibling')])
 }
 if(state.children.length>1&&state.children.some(c=>!c.grade)&&/\b(?:two children|two kids|three children|three kids|four children|four kids|both children|do bachche|do bacche|teen bachche|char bachche)\b|[दोतीनचार]+ बच्च|एक बेटा.*एक बेटी/u.test(q)&&state.grade){
  const next=state.children.findIndex(c=>!c.grade)
  state.intent='admission';return say('admission',t('हर बच्चे की कक्षा अलग रखूँगी। बच्चे '+(next+1)+' की कक्षा बताइए।','Har bachche ki class alag rakhungi. Child '+(next+1)+' ki class batayein.','Of course, I’ll keep each child separate. Please tell me the class for child '+(next+1)+'.'),[],null,'grade:'+next)
 }
 if(state.children.length>2&&!state.grade&&/\b(?:three|four|3|4) (?:children|kids)|तीन बच्च|चार बच्च|teen bachche|char bachche/u.test(q)){
  state.intent='admission';return say('admission',t('हर बच्चे की कक्षा अलग रखूँगी। पहले बच्चे की कक्षा बताइए।','Har bachche ki class alag rakhungi. Pehle child ki class batayein.','I’ll keep each child’s details separate. Please tell me the class for child 1.'),[],null,'grade:0')
 }
 if(/\b(?:two children|two kids|both children|do bachche|do bacche)\b|दो बच्च|एक बेटा.*एक बेटी/u.test(q)&&!state.grade){
  state.intent='admission';return say('admission',t('समझ गई, दो बच्चों के लिए अलग-अलग जानकारी रखूँगी। पहले बड़े बच्चे की कक्षा बताइए।','Samajh gayi, dono bachchon ki jaankari alag rakhoongi. Pehle bade bachche ki class batayiye.','Understood, I’ll keep the two children’s details separate. Which class is the older child considering?'),[],null,'grade:0')
 }
 if(attention.test(q))return say('social',t('बताइए। मैं सुन रही हूँ।','Batayiye. Main sun rahi hoon.','Of course. I’m listening.'))
 if(identity.test(q))return say('social',t('मैं आरोही हूँ। मैं स्कूल की AI रिसेप्शनिस्ट हूँ और स्कूल से जुड़ी जानकारी देने में आपकी मदद कर सकती हूँ।','Main Aarohi hoon, school ki AI receptionist. School ki jaankari mein madad kar sakti hoon.','My name is Aarohi. I’m the school’s AI receptionist.'))
 if(greeting.test(q)){const first=!history.some(x=>x.role==='model');return say('social',first?t('नमस्ते! मैं आरोही हूँ, स्कूल की AI रिसेप्शनिस्ट। बताइए, मैं आपकी क्या मदद कर सकती हूँ?','Namaste! Main Aarohi hoon, school ki AI receptionist. Batayiye, kaise madad karun?','Hello! I’m Aarohi, the school’s AI receptionist. How can I help you?'):t('नमस्ते! बताइए।','Namaste! Batayiye.','Hello again! I’m listening.'))}
 if(/^(?:ok|okay|haan|han|ji|ठीक है|जी|हाँ|हां|अच्छा|alright)$/.test(q)&&old.kind==='repair')return say('ack',t('ठीक है।','Theek hai.','Of course.'))
 if(!['social','help','ack','repair','clarify','off-topic'].includes(old.kind)&&d.clarification?.endsWith('session'))return say('admission',pastReply(d,lang))
 if(['urgent','frustration','rephrase','stop','human','privacy'].includes(old.kind))return say(old.kind,old.reply,[],old.action||null)
 // A short ordinal after an admission question or a correction is a class answer.
 if(state.grade&&gradeFragment.test(frame.focus)&&(state.intent==='admission'||state.intent==='visit'||state.intent==='information'||/^(?:class|grade|कक्षा|क्लास|kaksha) /.test(q))){state.intent=state.intent||'admission'
  const grade=replyGrade(state,lang)
  if(state.children.length>1&&state.children.some(c=>!c.grade)&&typeof prior.pending==='string'&&prior.pending.startsWith('grade:')){const next=state.children.findIndex(c=>!c.grade);return say('admission',t(grade+' समझ गई। अब बच्चे '+(next+1)+' की कक्षा बताइए।',grade+' samajh gayi. Ab child '+(next+1)+' ki class batayein.','Got it, '+grade+'. Please tell me the class for child '+(next+1)+'.'),[],null,'grade:'+next)}
  return say('admission',(correction.test(q)||frame.interrupted)?t('समझ गई। '+grade+' के लिए दाखिले की जानकारी चाहिए।','Samajh gayi. '+grade+' ke liye admission ki jaankari chahiye.','Understood, you mean '+grade+'.'):t('ठीक है, '+grade+' के लिए। आप फीस या दाखिले की प्रक्रिया के बारे में जान सकते हैं।','Theek hai, '+grade+' ke liye. Fees ya admission process ke baare mein pooch sakte hain.','Got it, '+grade+'. You can ask about fees or the admission process.'))
 }
 const invalid=q.match(/(?:\b(?:class|grade|kaksha)\s*|कक्षा\s*|क्लास\s*)(9|1[0-9]|[2-9][0-9])(?:\b|$)/u)
 if(invalid){state.grade=null;state.children[state.activeChild].grade=null;state.known.grade=null;return say('admission',t('कक्षा '+invalid[1]+' इस डेमो में उपलब्ध नहीं है। यहाँ नर्सरी से कक्षा 8 तक की जानकारी है।','Class '+invalid[1]+' demo mein available nahi hai. Nursery se Class 8 tak ki jaankari hai.','Class '+invalid[1]+' is not included in this demo. It covers Nursery through Class 8.'))}
 if(state.grade&&/\b(?:older|younger|elder|second child|first child|bada|badi|chhota|chhoti)\b|बड़[ाीे] (?:बच्च|बेट|वाल)|छोट[ाीे] (?:बच्च|बेट|वाल)|पहले बच्च|दूसरे बच्च/u.test(q)&&!amount.test(q)&&!/fees|फीस|bus|बस|documents|दस्तावेज/.test(q)){
  state.intent='admission';const g=replyGrade(state,lang);return say('admission',t('इस बच्चे के लिए '+g+' समझ गई। दोनों बच्चों की कक्षाएँ अलग रखूँगी।','Is bachche ke liye '+g+' samajh gayi. Dono ki classes alag rakhoongi.','Understood, '+g+' for this child. I’ll keep the two grades separate.'))
 }
 if(d.clarification?.endsWith('session'))return say('admission',pastReply(d,lang))
 // A generic admission enquiry should ask for the class only when unknown.
 if(admit.test(q)&&want.test(q)&&!state.grade&&!/fees|फीस|documents|दस्तावेज|bus|बस|प्रक्रिया|process/.test(q)){
  state.intent='admission'
  return say('admission',t('ज़रूर। किस कक्षा के लिए दाखिले की जानकारी चाहिए?','Zaroor. Admission kis class ke liye chahiye?','Of course. Which class are you considering?'))
 }
 // Grounded lexical retrieval. Split conjunctions and independently rank questions.
 const focus=frame.focus||q
 const rawParts=focus.split(/\s+(?:and|also|aur|और|अर|तथा|एवं)\s+/u).filter(Boolean)
 const parts=frame.pivot&&rawParts.length>1?rawParts.slice(-1):rawParts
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
  if(frame.concise&&rows.every(r=>r.status==='pending-approval')){
   answer=rows.map(r=>safeAnswer(r,lang).match(/^.*?[.!?।](?:\s|$)/u)?.[0]?.trim()||safeAnswer(r,lang)).join(' ')+' '+t('अंतिम पुष्टि स्कूल से करें।','Final confirmation school se karein.','Confirm the details with the school.')
  }
  if(topics.includes('fees')&&grade)answer=t(grade+' के लिए ',grade+' ke liye ','For '+grade+', ')+answer
  if(old.kind==='empathy'){
   // A fee-only worry needs empathy about costs, not unrelated child
   // wellbeing or teacher support. Keep genuine mixed or general concerns.
   const financialOnly=topics.every(topic=>['fees','admission-charges','refund','scholarship','sibling'].includes(topic))
   const prefix=old.empathyFocus==='general-worry'&&financialOnly&&!frame.current.some(code=>['safety','learning'].includes(code))
     ?t('आपकी फीस की चिंता समझ सकती हूँ।','Fees ki chinta samajh sakti hoon.','I understand your concern about the fees.')
     :old.reply
   answer=prefix+' '+answer
  }
  else if(frame.overwhelmed)answer=t('समझ गई, एक बात से शुरू करते हैं। ','Samajh gayi, ek baat se shuru karte hain. ','I understand; let’s take this one thing at a time. ')+answer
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
 if(old.kind==='repair'&&d.previousRepairs>=2)return say('repair',old.reply,[], 'counsellor')
 if(old.kind==='repair'&&(admit.test(q)||/दाखिला|विद्यालय में पढ़ाना|इस्कूल.*पढ़ाना|enroll|dakhila/.test(q))){state.intent='admission';return say('admission',t('ज़रूर। किस कक्षा के लिए दाखिले की जानकारी चाहिए?','Zaroor. Admission kis class ke liye chahiye?','Certainly. Which class is the admission for?'))}
 return say(old.kind,old.reply,[],old.action||null)
}
