// Receptionist behavior layer. It works even when the guardian has not
// consented to the external language model. Conversation history is ephemeral.
import {normalizeGuardian} from './guardian-intent.mjs'
const pick=(lang,hi,hinglish,en)=>lang==='en'?en:lang==='hinglish'?hinglish:hi
const correction=/\b(?:i mean|actually|sorry|rather|not class|instead|nahi|nahin|galat)\b|मतलब|नहीं|गलत|माफ़? कीजिए|बल्कि/iu
const upset=/\b(?:you (?:keep|are) repeating|same question|same answer|again and again|stop (?:asking|repeating)|don t (?:repeat|ask again)|already (?:told|said|answered)|not listening|you don t understand|frustrated|annoyed|irritated|nonsense|stupid|bekaar|baar baar)\b|बार\s*बार|एक ही सवाल|वही सवाल|फिर वही|पहले ही बताया|समझ नहीं रहे|सुन नहीं रहे|परेशान कर/iu
const misunderstanding=/\b(?:i (?:can t|cannot|don t|do not) understand|i didn t understand|what do you mean|say (?:that )?again|repeat (?:that|please)|speak slowly|simpler|samajh nahi aaya|samajh nahi aayi|fir se bolo|phir se bolo|dobara batao)\b|समझ नहीं (?:आया|आई|आता|पाई)|क्या मतलब|फिर से (?:बताइए|बोलिए)|दोबारा (?:बताएं|बताइए|बोलिए)|धीरे बोल/iu
const worried=/\b(?:worried|nervous|anxious|scared|afraid|shy|struggl\w*|my child cries|bully\w*|chinta|pareshan)\b|चिंता|घबराहट|घबरा|डर (?:रहा|रही|लग)|शर्मीला|शर्मीली|परेशान|रोता|रोती|बुली/iu
const affordability=/\b(?:can t afford|cannot afford|too expensive|financial problem|money problem|money is tight|struggling financially|budget|scholarship|discount|concession|installment|instalment|fees zyada|paisa nahi|fee is too high|why are fees so high|expensive fees|fees? (?:bahut )?expensive)\b|(?:फीस|fees?) (?:बहुत )?(?:ज्यादा|ज़्यादा|महंगी|महँगी|महँगा|महंगा)|(?:पैसे|रुपये) (?:की थोड़ी )?(?:दिक्कत|कमी)|अभी पैसे की|आर्थिक|किश्त|छूट|छात्रवृत्ति|इतनी महंगी फीस|इतनी महँगी फीस/iu
const urgent=/\b(?:urgent|emergency|immediate danger|injured|accident|missing child)\b|आपातकाल|इमरजेंसी|तुरंत मदद|चोट लग|बच्चा गायब/iu
const stop=/^(?:stop|stop talking|leave it|never mind|forget it|cancel|bas|bas karo|rehne do|रुकिए|रुको|बस|बस कीजिए|बस करो|रहने दो|रहने दीजिए|छोड़िए|छोड़ो)$/iu
const human=/\b(?:real (?:person|human)|human (?:agent|staff)|school office|talk to (?:the )?receptionist|human being|someone real|insaan se baat)\b|असल इंसान|इंसान से बात|स्कूल ऑफिस|स्कूल कार्यालय|मानव स्टाफ/iu
const conversational=/^(?:ok(?:ay)?|yes|no|haan|han|ji|nahi|ठीक है|जी|हाँ|हां|नहीं|अच्छा)$/iu
const offTopic=/\b(?:weather|cricket score|stock market|politics|sing a song|play music|tell me a joke|recipe|cook food)\b|मौसम|क्रिकेट स्कोर|गाना गाओ|खाना बनाओ|चुटकुला सुनाओ/iu
const soundsWrong=/^(?:अमृत खाओ|अमृत खा[ओए]|amrit khao|अमृत खा लो|अमृत खा|blah blah|asdf|xyz abc)$/iu

function models(history){return history.filter(t=>t?.role==='model'&&typeof t.text==='string').map(t=>t.text)}
function gradeName(state,lang){
 return state.grade?.startsWith('Class ')?pick(lang,'कक्षा '+state.grade.slice(6),state.grade,state.grade):state.grade||''
}
function repairReplies(lang){return [
 pick(lang,'माफ़ कीजिए, आपकी बात साफ़ समझ नहीं पाई। कृपया एक बार फिर थोड़ा साफ़ बोलिए।','Maaf kijiye, aapki baat saaf samajh nahi paayi. Ek baar phir thoda saaf boliye.','Sorry, I couldn’t quite understand you. Could you say that again, a little more clearly?'),
 pick(lang,'लगता है आवाज़ ठीक से नहीं पहुँच रही। आप चाहें तो अपना सवाल टाइप कर सकते हैं।','Lagta hai awaaz theek se nahi aa rahi. Aap chahein to apna sawal type kar sakte hain.','It sounds like I’m missing part of what you’re saying. You can type your question instead.'),
 pick(lang,'कोई बात नहीं। यदि बातचीत में अभी भी दिक्कत हो रही है, तो फॉर्म में काउंसलर का विकल्प चुन सकते हैं। यह डेमो अनुरोध है।','Koi baat nahi. Agar baat abhi bhi clear nahi ho rahi, form mein counsellor ka option hai. Yeh demo request hai.','No problem. If we’re still having trouble, you can choose the counsellor option in the form. This is a demo request.'),
 pick(lang,'मैं यहीं हूँ। जब सुविधाजनक हो, अपना सवाल टाइप कर दीजिए।','Main yahin hoon. Jab theek lage, apna sawal type kar dijiye.','I’m here when you’re ready. You can type your question whenever convenient.')]
}
function repeatCount(history,lang){
 const prev=models(history);const all=repairReplies(lang).map(normalizeGuardian);let i=0
 for(let n=prev.length-1;n>=0;n--){if(!all.includes(normalizeGuardian(prev[n])))break;i++}
 return i
}
function repair(history,lang,previousRepairs=0){
 const count=Math.max(previousRepairs,repeatCount(history,lang));const replies=repairReplies(lang)
 // Do not endlessly repeat even the final escalation. Silence/ack is a
 // short statement and never asks the guardian the same question again.
 return {kind:'repair',immediate:true,action:null,reply:replies[Math.min(count,replies.length-1)]}
}
function simpleContext(state,lang){
 const g=gradeName(state,lang)
 if(state.topic==='fees')return pick(lang,(g?g+' की ':'')+'फीस की सही रकम यहाँ उपलब्ध नहीं है। स्कूल कार्यालय से ही पुष्टि होगी।','Exact fee verified nahi hai. School office se confirm karna hoga.','The exact fee is not verified here. Only the school office can confirm it.')
 if(state.topic==='visit'||state.intent==='visit')return pick(lang,'फॉर्म में एक डेमो विज़िट समय चुनिए। वास्तविक स्कूल विज़िट की पुष्टि नहीं हुई है।','Form mein demo visit ka slot chunein. Real visit confirm nahi hui hai.','Choose a demo visit slot in the form. No real visit is confirmed.')
 if(state.topic==='documents')return pick(lang,'आमतौर पर जन्म प्रमाणपत्र, पिछली रिपोर्ट और अभिभावक के पहचान प्रमाण जैसे दस्तावेज़ तैयार रखने होते हैं। अंतिम सूची स्कूल से पुष्टि करें।','Birth certificate, previous report aur parent ID tayyar rakhein. Final list school se confirm karein.','Usually, prepare age proof, a previous school report and parent identification. Confirm the final list with the school.')
 if(g&&state.academicYear)return pick(lang,'आपने '+g+' और '+state.academicYear+' सत्र बताया है। वह जानकारी याद है।','Aapne '+g+' aur '+state.academicYear+' session bataya tha. Ye jaankari yaad hai.','I have your '+g+' and '+state.academicYear+' session already.')
 if(g)return pick(lang,'आपने '+g+' बताया है। कक्षा दोबारा बताने की ज़रूरत नहीं है।','Aapne '+g+' bataya hai. Class dobara batane ki zaroorat nahi.','You’ve already told me '+g+'. You don’t need to repeat the class.')
 return pick(lang,'आप अपनी सुविधा से सीधे बताइए कि किस बारे में मदद चाहिए।','Aap apni suvidha se seedha bataiye ki kis baare mein madad chahiye.','Just tell me in your own words what you need help with.')
}
export function dialoguePolicy(history,lang,derived,turn){
 const raw=history.filter(t=>t?.role==='user').at(-1)?.text||'',q=normalizeGuardian(raw),state=derived.state
 const say=(kind,reply,action=null)=>({kind,reply,action,immediate:true})
 const tr=(...v)=>pick(lang,...v)
 if(/^(?:no|nahi|nahin|नहीं|ना|जी नहीं)$/.test(q))return say('ack',tr('ठीक है, कोई बात नहीं।','Theek hai, koi baat nahi.','Of course, no problem.'))
 if(stop.test(q))return say('stop',tr('ठीक है। मैं रुकती हूँ। जब ज़रूरत हो, आप फिर बात कर सकते हैं।','Theek hai, main rukti hoon. Jab zaroorat ho, phir baat kar sakte hain.','Of course. I’ll stop here. You can talk again whenever you need.'))
 if(urgent.test(q))return say('urgent',tr('यदि किसी बच्चे की सुरक्षा या तत्काल मदद का मामला है, तो अभी सीधे स्कूल प्रशासन से संपर्क करें। खतरा हो तो स्थानीय आपातकालीन मदद लें। इस डेमो में तत्काल सहायता उपलब्ध नहीं है।','Agar bachche ki safety ya urgent help ka matter hai, abhi seedhe school administration se contact karein. Khatra ho to local emergency help lein. Demo urgent help nahi de sakta.','If a child’s safety or urgent help is involved, contact the school administration directly now. In immediate danger, seek local emergency assistance. This demo cannot provide emergency help.'))
 if(upset.test(q))return say('frustration',tr('माफ़ कीजिए, आपको बार-बार वही बात बतानी पड़ी। अब मैं वही सवाल नहीं दोहराऊँगी।','Maaf kijiye, aapko baar-baar wahi baat batani padi. Ab main wahi sawal nahi dohraungi.','I’m sorry you had to repeat yourself. I won’t ask the same question again.')+' '+simpleContext(state,lang))
 if(misunderstanding.test(q))return say('rephrase',tr('कोई बात नहीं, मैं आसान शब्दों में बताती हूँ।','Koi baat nahi, main aasaan shabdon mein batati hoon.','No problem. Let me put that more simply.')+' '+simpleContext(state,lang))
 if(affordability.test(q))return say('empathy',tr('समझ सकती हूँ—फीस और परिवार का बजट बड़ा मुद्दा हो सकता है। सही कुल फीस, अतिरिक्त खर्च, अलग शुल्क और किश्तों या भुगतान योजना की उपलब्धता स्कूल कार्यालय से लिखित में पूछना बेहतर रहेगा। मैं कोई छूट, किश्त या नीति बिना पुष्टि के नहीं बता सकती।','Samajh sakti hoon—fees aur family budget important hain. Total fee, extra charges aur kisi payment plan ya installment ki availability school office se written mein poochhna behtar rahega. Bina confirmation main discount, installment ya policy nahi bata sakti.','I understand—fees and the family budget matter. Ask the school office for the verified total cost, extra charges and whether any payment plans or instalments are available, in writing. I can’t confirm or promise discounts, payment plans or policies without evidence.'))
 if(worried.test(q))return say('empathy',tr('आपकी चिंता समझ सकती हूँ। बच्चे को सुरक्षित और सहज महसूस होना ज़रूरी है। स्कूल से शिक्षक की मदद, सीखने के सहयोग और बच्चे के अनुकूल वातावरण के बारे में बात करें।','Aapki chinta samajh sakti hoon. Bachche ka safe aur comfortable feel karna zaroori hai. School se teacher support aur learning environment par baat karein.','I understand your concern. Your child should feel safe and comfortable. Ask the school about teacher support, learning needs and how they help children settle in.'))
 if(human.test(q)&&!/\b(?:fees?|address|location|timings?|hours)\b|फीस|पता|समय/iu.test(q))return say('human',tr('ज़रूर। फॉर्म में काउंसलर का विकल्प चुन सकते हैं। अभी किसी वास्तविक व्यक्ति से कॉल या ट्रांसफर नहीं हुआ है।','Zaroor. Form mein counsellor ka option chun sakte hain. Abhi real call ya transfer nahi hua.','Of course. Choose the counsellor option in the form. No real call or transfer has occurred yet.'),'counsellor')
 if(offTopic.test(q))return say('off-topic',tr('मैं स्कूल की रिसेप्शनिस्ट हूँ, इसलिए उस विषय में भरोसेमंद मदद नहीं कर पाऊँगी। स्कूल से जुड़ी जानकारी में मैं आपकी मदद कर सकती हूँ।','Main school receptionist hoon, isliye us topic par bharosemand madad nahi kar paungi. School ki jaankari mein madad kar sakti hoon.','I’m a school receptionist, so I’m not the right person for that topic. I can help with school-related information.'))
 if(turn.kind==='clarify'){
  if(soundsWrong.test(q)||q.split(' ').length<=5||repeatCount(history,lang)>0||conversational.test(q))return repair(history,lang,derived.previousRepairs)
  // A longer coherent novel question may be interpreted by the optional
  // model only after explicit consent; otherwise use the safe repair reply.
  return {...repair(history,lang,derived.previousRepairs),immediate:false}
 }
 if(correction.test(q)&&state.grade&&turn.kind==='admission'){
  const grade=gradeName(state,lang)
  const message=tr('समझ गई, '+grade+'।','Samajh gayi, '+grade+'.','Got it, '+grade+'.')
  return {...turn,reply:turn.reply.includes(grade)?turn.reply:message+' '+turn.reply,immediate:true}
 }
 return turn
}

// Remove an already asked identical question without removing useful facts.
// Do not blanket-repeat a question from the last 20 turns on every answer.
function questionKey(text){
 const q=normalizeGuardian(text)
 if(/\b(?:which|what|what s) (?:school )?(?:class|grade)|\b(?:kaunsi|kaun si) class|\b(?:which grade|which class)\b|किस कक्षा|कौन सी कक्षा|कौन सी क्लास|किस क्लास/iu.test(q))return 'grade'
 if(/\b(?:which|what) (?:academic )?(?:session|year)|\b(?:kaunsa|kaun sa) session|किस सत्र|कौन सा सत्र|किस साल/iu.test(q)||(/2027/.test(q)&&/2028/.test(q)&&/सत्र|session|year/i.test(q)))return 'session'
 if(/(?:fee|fees|फीस|शुल्क).*?(?:checklist|चेकलिस्ट)|(?:checklist|चेकलिस्ट).*?(?:fee|fees|फीस|शुल्क)/iu.test(q))return 'fee-checklist'
 if(/\b(?:would you like|do you want) (?:to )?(?:visit|book|come)|विज़िट.*(?:चाहेंगे|चाहती)|स्कूल आना चाहेंगे/iu.test(q))return 'visit-offer'
 return null
}
export function avoidRepeatedQuestions(history,reply,lang,state={}){
 const prev=models(history)
 const previousQuestions=prev.flatMap(t=>t.match(/[^.!?।\n]+[?？]/gu)||[])
 const asked=new Set(previousQuestions.map(normalizeGuardian))
 const keys=new Set(previousQuestions.map(questionKey).filter(Boolean))
 let result=String(reply||'').replace(/[^.!?।\n]+[?？]/gu,s=>{
  const key=questionKey(s)
  const known=key==='grade'&&state.grade||key==='session'&&['2027–28','2028–29'].includes(state.academicYear)
  return asked.has(normalizeGuardian(s))||known||key&&keys.has(key)?'':s
 }).replace(/\s{2,}/g,' ').trim()
 if(!result)return pick(lang,'मैंने आपकी बात समझ ली है। जो जानकारी चाहिए, सीधे बता दीजिए।','Main aapki baat samajh gayi. Jo jaankari chahiye, seedhe bata dijiye.','I understand. Tell me what information you need in your own words.')
 return result
}
