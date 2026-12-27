// Bounded pragmatic reasoning for the synthetic school receptionist. No raw
// guardian text, sensitive traits, or inferred identities are kept as memory.
// The frame combines communicative acts, explicit constraints, topic evidence,
// and the previous conversation rather than using an unconstrained model.
import {catalogue,retrieve} from './knowledge.mjs'
import {normalizeGuardian} from './guardian-intent.mjs'
const rows=new Map(catalogue.map(r=>[r.topic,r]))
const p=(lang,hi,hinglish,en)=>lang==='en'?en:lang==='hinglish'?hinglish:hi
const priorities={
 cost:/\b(?:budget|afford|expensive|cost matters|fees matter|installment|paisa|kharcha|fees zyada)\b|बजट|खर्च|महंग[ाी]|महँग[ाी]|पैसे|फीस.*चिंता/u,
 transport:/\b(?:far away|far from|long commute|no car|can t drive|travel far|distance|doorstep|pick (?:him|her|them) up|school run)\b|बहुत दूर|आना जाना|लाने ले जाने|बस.*चिंता|घर.*दूर/u,
 schedule:/\b(?:working parent|work(?:ing)? (?:until|till|late|full time)|office closes late|office ends late|office hours|after work|shift work|weekends? only|can t leave work|job karta|office se)\b|ऑफिस|नौकरी|काम से छुट्टी|देर तक काम/u,
 safety:/\b(?:safe|safety|bull(?:y|ied|ying)\w*|hurt|harass\w*|security|abuse|secure)\b|सुरक्षा|मार[ताी]|बुली|डर|छेड़छाड़|सुरक्षित/u,
 learning:/\b(?:learning support|learning needs|shy|settle in|struggl\w*|special needs|extra help|slow learner)\b|सीखने|शर्मीला|शर्मीली|पढ़ाई में.*दिक्कत|अलग से मदद/u,
}
const allowed=Object.keys(priorities)
const cut=(q)=>q.replace(/^(?:(?:wait|hold on|one moment|hang on|actually|sorry|listen|रुकिए|रुको|एक मिनट|जरा सुनिए|ज़रा सुनिए|असल में|अच्छा सुनो|achha suno|ek minute)\s+)+/u,'')
const pause=/^(?:give me (?:some )?time|i (?:will|ll) (?:think about it|decide later|ask my family|talk to my family|get back to you)|let me think(?: (?:about|on) (?:it|this|that))?(?: (?:first|for a (?:bit|while|moment)|before (?:we|i) (?:continue|decide|proceed|go further)))?|not now|maybe later|no thanks|abhi nahi|baad mein|main soch kar bataunga|main soch ke bataunga|soch kar bataunga|soch ke bataunga|main sochunga|think karke bataunga|(?:मैं )?(?:सोचकर|सोच कर) बताऊंगा|(?:मैं )?(?:सोचकर|सोच कर) बताऊंगी|बाद में बताऊंगा|बाद में बताऊँगी|अभी नहीं|फिर कभी|घर पर बात करके बताऊंगा)$/u
const cancel=/\b(?:do not|don t|no need to|not ready to) (?:book|schedule|call|contact|apply|register|enrol)|\b(?:no booking|no calls|no follow up|stop reminders|opt out|unsubscribe)\b|(?:बुक|कॉल|फोन|संपर्क|फॉर्म|दाखिला|एडमिशन) (?:मत|नहीं|नही)|(?:मत|नहीं) (?:बुक|करना|करनी|चाहिए)|(?:booking|call|admission|form) (?:mat|nahi|nahin)/u
const pivot=/\b(?:instead (?:tell|explain|show)|but (?:tell|explain|what|how)|rather (?:tell|explain)|just (?:tell|explain|show)|new question|back to|forget (?:that|the )|leave (?:that|it))\b|(?:लेकिन|बस|सिर्फ|केवल|बल्कि) (?:बताइए|बताओ|जानना|जानकारी)|(?:उसको|वो|वह|यह) छोड़िए|दूसरी बात|अलग सवाल|sirf batao|lekin batao/u
const indirectAdmission=/\b(?:looking (?:for|at) (?:a )?(?:new )?school|mov(?:ed|ing) (?:here|to this area)|new to (?:the area|town|city)|shift(?:ing)? to (?:the area|a new city)|school change|change (?:my |our )?(?:child s |his |her )?school|transfer from another school)\b|नया स्कूल ढूंढ|नया स्कूल ढूँढ|शहर बदल|स्कूल बदल|school dhoond|naya school|school badal/u
const followup=/\b(?:could|can|would) (?:someone|the school|a counsellor|you) (?:call|ring|contact|reach out)|\b(?:call|ring|contact) (?:me|us) (?:later|tomorrow|after|next|in the evening)|\b(?:get back to me|have someone call|follow up with me|request a follow up|reach out later)\b|(?:बाद में|कल|शाम को) (?:कॉल|फोन|संपर्क)|(?:कॉल|फोन) (?:करवा|करवाइए|बाद में)|baad mein (?:call|phone)|kal (?:call|phone)/u
const indirectVisit=/\b(?:can|could|may) (?:i|we) (?:come|drop by|stop by|look around)(?: (?:tomorrow|today|this week|after work|in the afternoon|on saturday|on sunday|to the school))?\b|(?:कल|आज|शाम को) (?:आ सकते|आ सकती|स्कूल आना)|(?:kal|aaj) (?:aa sakte|aa sakti|school aa)/u
const staff=/\b(?:speak|talk|connect|put me through) (?:to|with) (?:the |a )?(?:principal|headteacher|administrator|teacher|school staff|manager|admissions team)|\b(?:someone who knows|somebody who knows|someone in charge|a member of staff)\b|(?:प्रधानाचार्य|प्रिंसिपल|प्रशासन|शिक्षक|टीचर) से बात|staff se baat|principal se baat/u
const grievance=/\b(?:no one|nobody) (?:has |is |will )?(?:repli\w*|respond\w*|answer\w*|call(?:ed)? back)|(?:teacher|school|office|staff) (?:hasn t|haven t|isn t|didn t|doesn t|won t|has not|is not|did not) (?:repli\w*|reply|respond\w*|answer\w*|call back)|\b(?:haven t heard back|not responding|no response|ignored my|unanswered|unresolved|charged twice|paid twice|not happy with|been waiting for days|bus (?:didn t|did not|never) (?:come|arrive))\b|कोई जवाब नहीं|जवाब नहीं मिला|सुनवाई नहीं|दो बार पैसे|बस नहीं आई|कोई सुन नहीं रहा/u
const urgent=/\b(?:child|student|son|daughter|kid)\b.{0,45}\b(?:missing|injured|unconscious|in immediate danger|being hurt now|can t breathe)\b|\b(?:missing|injured) (?:child|student)\b|बच्च[ाीे].{0,30}(?:लापता|गायब|बेहोश|सांस नहीं|साँस नहीं|अभी खतरे)|(?:अभी|तुरंत).{0,20}(?:खतरा|मारपीट)/u
const impatient=/\b(?:in a hurry|short on time|only (?:a minute|two minutes|a few minutes)|quick (?:answer|question)|quickly|keep it (?:short|brief)|just the essentials|no long (?:answer|explanation)|get to the point)\b|जल्दी|संक्षेप में|कम समय|सीधे बताइए|लंबा जवाब नहीं|jaldi|short mein/u
const choice=/\b(?:what should i (?:ask|look for|consider)|how (?:do|should) i (?:choose|decide|compare)|which school should|how to decide|what matters|what should we do first|how do we choose)\b|स्कूल कैसे चुन|कैसे तय कर|किस बात का ध्यान|क्या पूछना चाहिए|किसे प्राथमिकता|school kaise chun|kaise decide/u
const uncertainty=/\b(?:not sure|unsure|haven t decided|don t know (?:yet|which class|the class|which year)|not decided yet|maybe class|might be class|could be class)\b|पक्का नहीं|तय नहीं|अभी तय|शायद कक्षा|class decide nahi|pata nahi kaunsi class/u
const askDifferent=/\b(?:not (?:the |about )?(?:fees?|transport|bus|timings?|documents?|visit)|i meant|rather than|instead of)\b|(?:फीस|बस|समय|दस्तावेज|विज़िट) नहीं|मेरा मतलब/u
const serious=/\b(?:bullying|bullied|harassment|abuse|unsafe|teacher hit|child was hit)\b|बुली|बच्चे को मारा|मारपीट|असुरक्षित|छेड़छाड़/u
const overwhelmed=/\b(?:overwhelmed|confus(?:ed|ing)|too much (?:information|to take in)|stressed|i m lost|i am lost|i feel lost)\b|उलझन|बहुत उलझ|समझ नहीं पा|बहुत जानकारी|परेशान हूँ|bahut confuse|tension ho/u
const listener=/अरे मेरी बात तो सुनिए|मेरी बात (?:तो )?सुनिए|आप मेरी बात समझ नहीं रही हैं|आप मेरी बात नहीं समझ रहे|जरा सुनिए|ज़रा सुनिए|पहले मेरी बात|listen to me|you are not listening|you re not understanding me|you don t understand me|let me finish|hold on a second|wait a second/iu
const angry=/\b(?:this is ridiculous|you are useless|you people never listen|very unhelpful|angry|furious|fed up|wasting my time|stop pitching|don t sell me|not interested in your pitch)\b|बहुत गुस्सा|गुस्सा आ रहा|बेकार जवाब|समय बर्बाद|आप सुनते ही नहीं|बंद कीजिए ये|पिच मत|दाखिले के लिए दबाव मत/iu
const comparison=/\b(?:another school|other school|competitor|compared to|cheaper school|lower fees elsewhere|school down the road)\b.{0,50}\b(?:fee|fees|cost|cheaper|better|less)\b|\b(?:fee|fees|cost)\b.{0,40}\b(?:other school|another school|less elsewhere|cheaper elsewhere)\b|दूसरे स्कूल में फीस कम|दूसरे स्कूल की फीस कम|वहाँ फीस कम|वहां फीस कम|दूसरे विद्यालय में कम फीस/iu
const robot=/\b(?:are you (?:a )?(?:machine|bot|robot|ai)|are you human|is this automated|talking to a bot)\b|आप मशीन हो क्या|आप मशीन हैं क्या|क्या आप मशीन|आप इंसान हैं या मशीन|रोबोट हो क्या/iu
const wait=/^(?:wait(?: a moment| a second| please)?|hold on(?: a second)?|one moment|just a second|रुकिए(?: ज़रा| जरा| एक मिनट)?|रुको ज़रा|जरा रुकिए|ज़रा रुकिए|अरे रुकिए|एक मिनट)$/iu
const pivotOnly=/^(?:अच्छा )?(?:छोड़िए|छोड़ो|रहने दीजिए|दूसरी बात बताइए|अलग बात बताइए)(?: दूसरी बात बताइए)?$|^(?:forget that|leave it|different topic|another question|let s talk about something else)$/iu
const respectfulDisagreement=/\b(?:i disagree|that is not what i said|you misunderstood|not quite|i meant something else|no that s wrong|you are mistaken)\b|मैं सहमत नहीं|आप गलत समझी|आप गलत समझ रहे|आप गलत समझ रही|आप मेरी बात गलत समझ|मेरा मतलब वह नहीं|ऐसा नहीं कहा था/u
const acknowledge=/^(?:that helps|makes sense|got it|understood|fair enough|i see|samajh gaya|samajh gayi|समझ गया|समझ गई|बात समझ आ गई|ठीक समझा)$/u
const affirmative=/^(?:yes please|yes do that|sure please|go ahead|okay please|haan please|haan kar dijiye|हाँ कर दीजिए|जी कर दीजिए|जी हाँ करिए)$/u
const decline=/^(?:no thanks|not now|no need|don t|leave it|no|nahi|nahin|नहीं|जी नहीं|रहने दीजिए)$/u
const topicFor={cost:'fees',transport:'transport',schedule:'timings',safety:'safety',learning:'learning-support'}
const topicLabel={
 cost:['कुल खर्च','total kharcha','total cost'],transport:['आने-जाने की सुविधा','travel convenience','travel convenience'],schedule:['समय और पिकअप','timing aur pickup','timings and pickup'],safety:['सुरक्षा','safety','safety'],learning:['सीखने में सहयोग','learning support','learning support']}
const actionSet=['visit','counsellor','complaint','followup']
export function situationFrame(history,prior={}){
 const raw=history.filter(t=>t?.role==='user').at(-1)?.text||'',q=normalizeGuardian(raw),before=prior?.dialogue||{}
 const remembered=Array.isArray(before.priorities)?before.priorities.filter(x=>allowed.includes(x)).slice(0,5):[]
 const current=allowed.filter(x=>priorities[x].test(q))
 const all=[...new Set([...current,...remembered])].slice(0,5)
 const concise=impatient.test(q)||before.style==='brief'&&!/detail(?:ed|s)?|in depth|विस्तार|detail mein/u.test(q)
 const interrupted=cut(q)!==q||pivot.test(q)
 const revised=q.match(/^(?:not (?:the |about )?(?:fees?|transport|bus|timings?|documents?|visit)|i meant|(?:फीस|बस|समय|दस्तावेज|विज़िट) नहीं|मेरा मतलब)\s+(?:(?:just|but|instead|please|no|rather)\s+)*(?:(?:tell|show|explain)(?: me)?|(?:बताइए|बताओ|जानना है))?\s*(.+)$/u)?.[1]
 const positive=q.match(/(?:\b(?:just|instead|please) (?:tell|show|explain)(?: me)?|(?:बस|सिर्फ|सीधे) (?:बताइए|बताओ))\s+(.+)$/u)?.[1]
 const focus=revised||positive||cut(q)
 const cancelled=cancel.test(q),paused=pause.test(q)||decline.test(q)
 return {q,focus,explicitCorrection:!!revised,positive:!!positive,overwhelmed:overwhelmed.test(q),listener:listener.test(q),angry:angry.test(q),comparison:comparison.test(q),robot:robot.test(q),wait:wait.test(q),pivotOnly:pivotOnly.test(q),disagreement:respectfulDisagreement.test(q),current,all,concise,interrupted:interrupted||listener.test(q)||wait.test(q)||pivotOnly.test(q),cancelled,paused,urgent:urgent.test(q),followup:followup.test(q),indirectVisit:indirectVisit.test(q),staff:staff.test(q),grievance:grievance.test(q),serious:serious.test(q),uncertain:uncertainty.test(q),choice:choice.test(q),indirect:indirectAdmission.test(q),ack:acknowledge.test(q),affirm:affirmative.test(q),previousOffer:actionSet.includes(before.offer)?before.offer:null,pivot:askDifferent.test(q)||pivot.test(q)}
}
export function rememberSituation(frame,kind,action,prior={}){
 return {priorities:frame.all,style:frame.concise?'brief':'normal',posture:kind==='urgent'?'urgent':kind==='stop'||frame.paused?'paused':kind==='frustration'?'frustrated':'engaged',offer:actionSet.includes(action)?action:null,repairAttempts:kind==='repair'?Math.min(3,(Number.isInteger(prior?.dialogue?.repairAttempts)?Math.max(0,Math.min(3,prior.dialogue.repairAttempts)):0)+1):0}
}
// Facts are drawn only from the local catalogue. Situation-specific advice is
// framed as questions to ask or options, never as a school's actual policy.
export function situationReply(frame,state,lang,old,prior){
 const t=(...x)=>p(lang,...x),q=frame.q
 const out=(kind,reply,topics=[],action=null)=>({kind,reply,rows:topics.map(k=>rows.get(k)).filter(Boolean),action})
 const answer=topic=>rows.get(topic)?.answers[lang]||''
 const name=code=>p(lang,...topicLabel[code])
 if(frame.robot)return out('social',t('मैं आरोही हूँ, स्कूल की AI रिसेप्शनिस्ट—इंसान नहीं। मैं उपलब्ध स्कूल जानकारी में मदद कर सकती हूँ।','Main Aarohi hoon, school ki AI receptionist—insaan nahi. Main school ki available information mein madad kar sakti hoon.','I’m Aarohi, the school’s AI receptionist—not a human. I can help with the school information available to me.'))
 if(frame.wait)return out('social',t('जी, रुकती हूँ। आप अपनी बात पूरी कर लीजिए।','Ji, rukti hoon. Aap apni baat poori kar lijiye.','Of course, I’ll pause. Please finish what you were saying.'))
 if(frame.listener)return out('empathy',t('माफ़ कीजिए, मैं आपकी बात पूरी तरह सुन नहीं पाई। आप अपनी बात कहिए—मैं पहले सुनूँगी, बिना बीच में दाखिले की बात किए।','Maaf kijiye, main aapki baat poori tarah sun nahi paayi. Aap kahiye—main pehle sunungi, admission ki baat beech mein nahi laungi.','I’m sorry—I didn’t fully hear you. Please go ahead. I’ll listen first, without steering the conversation back to admissions.'))
 if(frame.pivotOnly)return out('social',t('जी, बिल्कुल। दूसरी बात बताइए—मैं सुन रही हूँ।','Ji, bilkul. Doosri baat batayein—main sun rahi hoon.','Of course. What would you like to talk about instead? I’m listening.'))
 if(frame.disagreement)return out('repair',t('माफ़ कीजिए, मैंने आपकी बात गलत समझी हो सकती है। मैं अपना अनुमान छोड़ती हूँ—आप जो कहना चाह रहे हैं, उसे अपने शब्दों में बताइए।','Maaf kijiye, maine aapki baat galat samjhi ho sakti hai. Main apna assumption chhodti hoon—jo kehna chahte hain, apne words mein batayein.','I’m sorry—I may have misunderstood. I’ll set my assumption aside. Please tell me what you meant in your own words.'))
 if(frame.angry)return out('empathy',t('माफ़ कीजिए, मेरी बात से आपको परेशानी हुई। मैं दबाव नहीं डालूँगी और न ही कोई दावा करूँगी। आप चाहें तो अपनी मुख्य चिंता बताइए; मैं उसी पर जवाब दूँगी।','Maaf kijiye, meri baat se aapko pareshani hui. Main pressure nahi daalungi aur koi claim nahi karungi. Aap chahein to apni main concern batayein; main usi par jawab dungi.','I’m sorry this has been frustrating. I won’t pressure you or make claims. If you want, tell me the main concern and I’ll address just that.'))
 if(frame.comparison)return out('guidance',t('यह उचित तुलना है। सिर्फ मासिक फीस नहीं—कुल सालाना खर्च, शामिल और अलग शुल्क, आने-जाने का समय, बच्चे की ज़रूरतें और स्कूल से मिली लिखित जानकारी साथ रखकर तुलना करें। दूसरे स्कूल या हमारे स्कूल की नीति/फीस मैं बिना प्रमाण नहीं बताऊँगी।','Yeh fair comparison hai. Sirf monthly fee nahi—total annual cost, included aur extra charges, commute, bachche ki needs aur dono schools ki written details compare karein. Kisi school ki fee ya policy bina evidence nahi bataungi.','That’s a fair comparison. Compare total annual cost, included versus extra charges, commute, your child’s needs, and written information from both schools—not just monthly tuition. I can’t assert either school’s fees or policies without verified information.'))
 if(frame.urgent)return out('urgent',t('यह तत्काल सुरक्षा का मामला हो सकता है। अभी सीधे स्कूल प्रशासन से संपर्क करें और तत्काल खतरा हो तो स्थानीय आपातकालीन मदद लें। इस डेमो में वास्तविक सहायता या ट्रांसफर उपलब्ध नहीं है।','Yeh urgent safety ka matter ho sakta hai. Abhi school administration aur immediate khatre mein local emergency help se contact karein. Is demo mein real transfer nahi hai.','This may be an urgent safety issue. Contact the school administration now and seek local emergency assistance if there is immediate danger. This demo cannot dispatch help.'))
 // Negated actions must never become a form or implied consent. If the speaker
 // continues with an actual question, answer that part instead of ending chat.
 if(frame.cancelled){
  const tail=q.match(/(?:\b(?:but|instead|just|rather)\b|लेकिन|बल्कि|बस|सिर्फ|केवल|lekin|sirf)\s+(.+)$/u)?.[1]
  const ranked=tail?retrieve(tail):[],row=ranked[0]
  state.informationOnly=true;state.intent='information'
  if(row&&!['visit','counsellor','complaint'].includes(row.topic))return out(row.topic==='admission-process'?'admission':row.topic,t('ठीक है, कोई बुकिंग या संपर्क अनुरोध नहीं करूँगी। ','Theek hai, koi booking ya contact request nahi karungi. ','Understood, I won’t make a booking or contact request. ')+row.answers[lang],[row.topic])
  return null // keep established opt-out language in reception.mjs
 }
 if(frame.paused&&pause.test(q)){state.informationOnly=true;return out('stop',t('बिल्कुल, आराम से सोचिए। कोई अनुरोध या संपर्क शुरू नहीं होगा। जब चाहें, यहीं से बात आगे बढ़ा सकते हैं।','Bilkul, aaram se sochiye. Koi request ya contact shuru nahi hoga. Jab chahein, yahin se baat aage badha sakte hain.','Of course. Take your time. No request or contact will be initiated. You can return whenever you’re ready.'))}
 if(frame.explicitCorrection||frame.positive&&old.kind==='frustration'){
  const row=retrieve(frame.focus)[0]
  if(row){const kind=row.topic==='admission-process'?'admission':row.topic;return out(kind,(old.kind==='frustration'?t('माफ़ कीजिए, मैं सीधे जवाब देती हूँ। ','Maaf kijiye, seedha jawab deti hoon. ','I’m sorry. Let me answer directly. '):t('समझ गई, अब इसी बात पर। ','Samajh gayi, ab isi baat par. ','Understood, let’s focus on that. '))+row.answers[lang],[row.topic])}
 }
 if(frame.overwhelmed&&!retrieve(frame.focus)[0]&&old.kind!=='rephrase')return out('empathy',t('समझ सकती हूँ, स्कूल चुनने में बहुत सारी जानकारी होती है। एक बार में एक बात देखेंगे। जो आपके लिए सबसे ज़रूरी है, उससे शुरू कर सकते हैं।','Samajh sakti hoon, school choose karte waqt bahut details hoti hain. Ek baar mein ek baat dekhenge. Jo sabse important hai usse shuru karein.','School decisions can feel overwhelming. Let’s take one thing at a time and start with what matters most to you.'))
 if(frame.ack)return out('ack',t('जी, खुशी है कि बात स्पष्ट हुई।','Ji, achha laga ki baat clear hui.','I’m glad that made sense.'))
 if(frame.affirm&&frame.previousOffer){const a=frame.previousOffer;return out(a==='visit'?'visit':a==='complaint'?'complaint':a==='followup'?'followup':'human',t('जी, संबंधित डेमो फॉर्म खोल सकते हैं। अभी कोई वास्तविक बुकिंग, कॉल या अनुरोध दर्ज नहीं हुआ है।','Ji, sambandhit demo form khol sakte hain. Abhi real booking, call ya request nahi hui hai.','You can open the relevant demo form. No real booking, call or request has been made.'),[],a)}
 if(frame.serious&&/\b(?:policy|prevent|prevention|how do you handle|what is the rule|what if)\b|नीति|नियम|कैसे रोक/u.test(q)&&!/my (?:child|son|daughter).*?(?:was|is being)|मेरे बच्चे.*मारा/u.test(q))return out('safety',answer('safety'),['safety'])
 if(frame.serious||frame.grievance){
  if(frame.serious){return out('complaint',t('यह चिंता गंभीरता से लेने योग्य है। बच्चे की सुरक्षा को प्राथमिकता दें और सीधे स्कूल प्रशासन से बात करें। यहाँ निजी विवरण न लिखें। नमूना शिकायत फॉर्म उपलब्ध है; किसी वास्तविक अधिकारी को सूचना नहीं गई है।','Yeh serious concern hai. Bachche ki safety pehle rakhein aur seedhe school administration se baat karein. Private details yahan na dein. Sample complaint form available hai; real notification nahi gayi.','That concern deserves to be taken seriously. Prioritise the child’s safety and contact the school administration directly. Please omit private details here. A sample complaint form is available; no real officer has been notified.'),['safety','complaint'],'complaint')}
  // A recognised service failure deserves acknowledgement, not an unrelated
  // admission sales question or a promise that a real complaint was filed.
  return out('complaint',t('माफ़ कीजिए, इस तरह इंतज़ार करना परेशान कर सकता है। स्कूल प्रशासन से जवाब की स्थिति और अगला कदम स्पष्ट करवाइए। नमूना शिकायत दर्ज करने का विकल्प है; अभी कोई वास्तविक शिकायत भेजी नहीं गई है।','Maaf kijiye, aise intezar karna pareshan kar sakta hai. School administration se response aur next step clear karwayein. Sample complaint ka option hai; real complaint nahi bheji gayi.','I’m sorry you’ve had to wait. Ask the school administration for the status and a clear next step. You can open a sample complaint form; no real complaint has been sent.'),['complaint'],'complaint')
 }
 if(frame.indirectVisit&&!state.informationOnly){return out('visit',t('आप डेमो विज़िट के उपलब्ध समय फॉर्म में देख सकते हैं। बताई तारीख या समय पर वास्तविक स्कूल खुला है या स्लॉट मिलेगा, इसकी पुष्टि नहीं है।','Demo visit slots form mein dekh sakte hain. Bataye din ya time par real school open hai ya slot milega, yeh verified nahi hai.','You can view available sample visit slots in the form. Actual school opening hours and availability at the requested time are not verified.'),['visit'],'visit')}
 if(frame.followup)return out('followup',t('ज़रूर, आप डेमो फॉलो-अप फॉर्म में अनुरोध चुन सकते हैं। किसी वास्तविक कॉल का समय तय नहीं हुआ है।','Zaroor, demo follow-up form mein request chunein. Kisi real call ka time tay nahi hua.','Certainly, you can choose a request in the demo follow-up form. No real callback or time has been arranged.'),['counsellor'],'followup')
 if(frame.staff&&old.kind==='support')return out('support',t('शिकायत या स्कूल से जुड़ी चिंता के लिए संबंधित कर्मचारी से सीधे बात करना उचित है। डेमो काउंसलर फॉर्म का विकल्प है; वास्तविक ट्रांसफर नहीं हुआ है।','Complaint ya school concern ke liye sambandhit staff se baat karna behtar hai. Demo counsellor form hai; real transfer nahi hua.','For a complaint or school concern, contact the appropriate school administration staff. The demo counsellor form is available; no real transfer has taken place.'),['complaint'],'counsellor')
 if(frame.staff)return out('human',t('जी, इसके लिए स्कूल के संबंधित कर्मचारी से बात करना उचित रहेगा। डेमो काउंसलर फॉर्म का विकल्प है। अभी किसी वास्तविक व्यक्ति से ट्रांसफर नहीं हुआ है।','Ji, sambandhit school staff se baat karna behtar hoga. Demo counsellor form available hai. Abhi real transfer nahi hua.','That is best handled by the relevant school staff member. You can open the demo counsellor form; no real transfer has taken place.'),['counsellor'],'counsellor')
 if(frame.uncertain){
  // Preserve an already confirmed grade if a tentative guess is supplied.
  const previous=state.grade?t('पहले बताई कक्षा अभी नहीं बदलूँगी। ','Pehle batayi class abhi nahi badloongi. ','I’ll keep the previously confirmed class unchanged for now. '):''
  return out('clarify',previous+t('कोई जल्दी नहीं। कक्षा या सत्र की पुष्टि होने पर ही उसे तय मानेंगे। फिलहाल सामान्य जानकारी ले सकते हैं।','Koi jaldi nahi. Class ya session confirm hone par hi tay maanenge. Filhaal general jaankari le sakte hain.','No rush. We can leave the new class or session undecided until you confirm it. You can explore general information for now.'))
 }
 if(frame.choice){
  const selected=frame.all.length?frame.all:['cost','transport','safety','learning']
  return out('guidance',t('स्कूल चुनते समय पहले अपनी ज़रूरतों की तुलना करें: ','School choose karte waqt apni needs compare karein: ','When choosing a school, compare your own priorities first: ')+selected.map(name).join(', ')+t('। हर बिंदु का लिखित जवाब स्कूल से लें; यहाँ वास्तविक नीतियाँ सत्यापित नहीं हैं।','. Har point ka written answer school se lein; real policies verified nahi hain.','. Ask the school for a written answer on each; its actual policies are not verified here.'),selected.map(x=>topicFor[x]))
 }
 // Preserve established empathy and FAQ behavior on clearly expressed topics.
 // When the request is indirect, infer a likely constraint, state the uncertainty,
 // then give practical questions rather than an invented school commitment.
 const implicit=frame.current.filter(code=>code==='schedule'||code==='transport'&&!/\b(?:bus|route|transport)\b|बस|परिवहन/u.test(q))
 if(implicit.length&&old.kind!=='urgent'&&!frame.pivot){
  const codes=[...new Set([...implicit,...frame.current.filter(x=>x==='cost'||x==='safety')])].slice(0,3)
  const topics=codes.map(x=>topicFor[x]);if(codes.includes('schedule')&&!topics.includes('transport'))topics.push('transport')
  return out('guidance',t('समझ गई, आपके लिए ','Samajh gayi, aapke liye ','I understand that ')+codes.map(name).join(', ')+t(' अहम हो सकता है। ',' important ho sakta hai. ',' may be important. ')+topics.map(answer).join(' ')+' '+t('समय या रूट तय करने से पहले स्कूल से पिकअप और ड्रॉप की व्यवस्था की पुष्टि करें।','Time ya route decide karne se pehle pickup aur drop arrangement school se confirm karein.','Before deciding, confirm the pickup and drop-off arrangements with the school.'),topics)
 }
 if(frame.indirect&&!state.grade&&!state.informationOnly){state.intent='admission';return out('admission',t('नया स्कूल चुनना बड़ा फैसला है। मैं जानकारी व्यवस्थित करने में मदद करूँगी। किस कक्षा के लिए स्कूल देख रहे हैं?','Naya school choose karna bada decision hai. Main information organize karne mein madad karungi. Kis class ke liye school dekh rahe hain?','Choosing a new school is a big decision. I can help you organise the information. Which class are you considering?'))}
 return null
}
