// The latest guardian utterance determines the reply; earlier turns supply
// context only for genuine follow-ups. No storage or external AI is needed.
export const normalizeGuardian = text => String(text||'').normalize('NFKC').toLocaleLowerCase('en-IN')
 .replace(/[०-९]/g,c=>String('०१२३४५६७८९'.indexOf(c)))
 .replace(/[’‘]/g,"'").replace(/[\p{P}\p{S}]+/gu,' ').replace(/\s+/g,' ').trim()
const tr=(language,hi,hinglish,en)=>language==='en'?en:language==='hinglish'?hinglish:hi
const regex={
 greeting:/\b(?:hi+|hii+|hello+|hey+|good\s+(?:morning|afternoon|evening)|namaste|namaskar|namaskaar)\b|नमस्[त्]*ते|नमस्कार|सुप्रभात|शुभ\s*(?:प्रभात|संध्या)|हेलो|हैलो|हाय/iu,
 identity:/\b(?:what(?:s| is| s)? (?:your|ur) name|who (?:are|r) you|your name|aap(?:ka| ka) naam|tumhara naam|naam kya|kon ho|kaun ho|who am i talking to)\b|(?:आपका|आप का|तुम्हारा|तेरा)\s*नाम|नाम\s*क्या|आप\s*(?:कौन|कोन)\s*(?:हैं|हो)|कौन\s*बोल|(?:तुम|आप)\s*(?:कौन|कोन)\s*(?:हो|हैं|है)/iu,
 wellbeing:/\b(?:how (?:are|r) (?:you|u)|how are you doing|how r u|how s it going|kaise (?:ho|hain|hai)|kaisi (?:ho|hain|hai)|kya haal|sab theek)\b|(?:आप|तुम)\s*(?:कैसे|कैसी)\s*(?:हैं|हो|है)(?![\p{L}\p{M}])|(?:कैसे|कैसी)\s*(?:हैं|हो)(?![\p{L}\p{M}])|क्या\s*हाल/iu,
 thanks:/\b(?:thank(?:s| you| u)|thx|shukriya|dhanyavaad|dhanyavad)\b|धन्यवाद|शुक्रिया|आभार/iu,
 wellbeingReply:/^(?:i(?: m| am) (?:fine|good|well|great)|fine|doing well|main theek hoon|main thik hu|मैं ठीक हूँ|मैं ठीक हूं|बढ़िया)$/iu,
 goodbye:/^(?:bye|goodbye|good night|see you|take care|alvida|phir milenge|अलविदा|फिर मिलेंगे|बाय|शुभ रात्रि)$/iu,
 ai:/\b(?:are you (?:a )?(?:human|robot|ai|real person)|are you real|is this (?:ai|a robot)|bot ho|ai ho|insaan ho)\b|(?:आप|तुम)\s*(?:इंसान|मनुष्य|रोबोट|एआई|AI)\s*(?:हो|हैं|है)/iu,
 schoolName:/\b(?:what(?:s| is| s)? (?:the )?school name|school (?:ka )?naam|which school)\b|स्कूल\s*का\s*नाम|विद्यालय\s*का\s*नाम|कौन\s*सा\s*स्कूल/iu,
 complaint:/\b(?:complaint|complain|existing (?:student|parent)|already (?:studying|enrolled|admitted)|my child (?:already|studies)|shikayat|principal|teacher se baat)\b|शिकायत|समस्या|पहले से\s*(?:पढ़|दाखिल)|बच्च[ाे]\s*स्कूल में पढ़|प्रिंसिपल|प्रधानाचार्य|शिक्षक से|टीचर से/iu,
 fees:/\b(?:fee(?:s|z|es)?|fess|tuition|cost|charges|how much|kitni fees|kitna kharcha)\b|फ[़ी]ीस|फ़ीस|फीस|शुल्क|कितनी\s*(?:रकम|फीस|फीसें)|खर्च/iu,
 documents:/\b(?:document(?:s)?|docs|certificate(?:s)?|papers|kagaz)\b|दस्तावेज़?|काग[ज़ज]|प्रमाणपत्र/iu,
 visit:/\b(?:visit(?:t)?|visti|tour|campus visit|come to (?:the )?school|school aana|school dekhna)\b|विज[़ि]ट|विज़िट|स्कूल\s*(?:आना|देखना|जाना)|मुलाकात|विद्यालय\s*देखना/iu,
 counsellor:/\b(?:counsell?or|callback|call me|talk to (?:a |the )?(?:person|someone|staff)|human help|staff se baat)\b|काउंसलर|काउन्सलर|कॉल\s*(?:करें|करना|कीजिए)|स्टाफ से बात|किसी से बात/iu,
 transport:/\b(?:transport|bus|pickup|pick up|route)\b|बस|वाहन|परिवहन/iu,
 timings:/\b(?:timing(?:s)?|time|hours|open|close|schedule|kab khulta)\b|समय|टाइमिंग|कब\s*(?:खुलता|बंद)|कितने बजे/iu,
 location:/\b(?:address|location|where (?:is|s) (?:the )?school|school kahan)\b|पता|कहाँ\s*(?:है|स्थित)|कहां\s*(?:है|स्थित)|लोकेशन/iu,
 eligibility:/\b(?:eligib\w*|age|seat(?:s)?|available|availability|date(?:s)?|deadline)\b|उम्र|आयु|योग्यता|सीट|तारीख|अंतिम तिथि/iu,
 facilities:/\b(?:facilit\w*|curriculum|board|cbse|icse|sports|classroom|library|teachers?|medium|english medium)\b|सुविधा|पाठ्यक्रम|बोर्ड|खेल|लाइब्रेरी|माध्यम|शिक्षक/iu,
 admission:/\b(?:admission|admit|enroll|enrol|apply|dakhila|daakhila|nursery|kg|class|grade|kaksha)\b|एडमिशन|दाख[ि़]ला|दाखिला|प्रवेश|कक्षा|क्लास|नर्सरी|केजी/iu,
 help:/\b(?:help me|can you help(?: me)?|what can you do|kya (?:aap )?madad kar (?:sakte|sakti) ho)\b|^(?:help|मदद(?: कीजिए| चाहिए)?)$|आप क्या कर सकती हैं/iu,
 noAdmission:/\b(?:not interested|don t want admission|do not want admission|no admission|admission nahi chahiye)\b|दाखिला नहीं चाहिए|एडमिशन नहीं चाहिए/iu,
 unclear:/^(?:what|why|how|huh|hmm+|ok(?:ay)?|yes|no|haan|han|nahi|क्या|क्यों|कैसे|हां|हाँ|नहीं|ठीक है|अच्छा)$/iu,
 follow:/^(?:और(?: बताइए| कितनी| कितना| क्या| जानकारी)?|कितना|कितनी|बताइए|और बताओ|फिर|आगे|tell me more|more details|and how much|how much|aur kitni|aur kitna|aur batao|aur bataiye|kitni|kitna|next|then)$/iu
}
const specific=['fees','documents','visit','counsellor','transport','timings','location','eligibility','facilities','admission']
export function guardianTurn(history,language,derived){
 const raw=history.filter(t=>t.role==='user').at(-1)?.text||''
 const lastAnswer=history.slice(0,-1).filter(t=>t.role==='model').at(-1)?.text||''
 const q=normalizeGuardian(raw)
 const pick=(...x)=>tr(language,...x)
 const has=k=>regex[k].test(q)
 const greet=has('greeting'),identity=has('identity'),wellbeing=has('wellbeing'),thanks=has('thanks')
 const social=[]
 if(greet)social.push(pick(/morning|सुप्रभात/.test(q)?'सुप्रभात!':'नमस्कार!','Namaste!','Hello!'))
 if(identity||has('ai'))social.push(pick('मैं आरोही हूँ, Sunrise Demo School की AI रिसेप्शनिस्ट।','Main Aarohi hoon, Sunrise Demo School ki AI receptionist.','I’m Aarohi, the AI receptionist for Sunrise Demo School.'))
 if(wellbeing)social.push(pick('मैं ठीक हूँ, पूछने के लिए धन्यवाद।','Main theek hoon, poochhne ke liye shukriya.','I’m doing well, thanks for asking.'))
 if(thanks&&!wellbeing)social.push(pick('आपका स्वागत है!','Aapka swagat hai!','You’re welcome!'))
 if(has('wellbeingReply'))return {kind:'social',immediate:true,reply:pick('यह सुनकर अच्छा लगा! बताइए, मैं आपकी कैसे मदद कर सकती हूँ?','Yeh sunkar achha laga! Batayiye, main kaise madad karun?','Glad to hear that! How can I help you?')}
 if(has('goodbye'))return {kind:'social',immediate:true,reply:pick('आपसे बात करके अच्छा लगा। आपका दिन शुभ हो!','Aapse baat karke achha laga. Aapka din shubh ho!','It was lovely speaking with you. Have a great day!')}
 if(has('noAdmission'))return {kind:'social',immediate:true,reply:pick('बिल्कुल, कोई बात नहीं। क्या आपको स्कूल से जुड़ी किसी और जानकारी की ज़रूरत है?','Bilkul, koi baat nahi. School ki koi aur jaankari chahiye?','Of course. Is there anything else about the school I can help you with?')}
 if(has('complaint'))return {kind:'support',immediate:true,reply:pick('समझ गई। यदि यह किसी मौजूदा विद्यार्थी या शिकायत का विषय है, तो स्कूल प्रशासन से बात करना बेहतर होगा। कृपया यहाँ व्यक्तिगत जानकारी न दें। क्या मामला पढ़ाई, फीस या किसी अन्य सुविधा से जुड़ा है?','Samajh gayi. Existing student ya complaint ke liye school administration se baat karna behtar hoga. Personal details yahan na dein. Kya baat padhai, fees ya kisi aur facility ki hai?','I understand. An existing-student concern or complaint is best handled by the school administration. Please don’t share personal details here. Is it about learning, fees, or another school service?')}
 // A greeting combined with a genuine school question must not swallow it.
 const observed=specific.filter(k=>has(k))
 const topics=observed.filter(k=>k!=='admission')
 let kind=topics[0]||observed[0]
 if(has('schoolName')&&!kind) return {kind:'identity',immediate:true,reply:[...social,pick('यह Sunrise Demo School का डेमो है। आप स्कूल के बारे में क्या जानना चाहेंगे?','Yeh Sunrise Demo School ka demo hai. Aap kya jaana chahenge?','This is the Sunrise Demo School demo. What would you like to know about the school?')].join(' ')}
 // Grade/year fragments: resolve only when the guardian is discussing admission.
 const {state}=derived
 if(!kind&&state.intent&&(/^(?:20\d{2}(?:\s+\d{2,4})?|\d{1,2})$/.test(q)))kind='admission'
 if(!kind&&!social.length&&has('follow')&&state.topic)kind=state.topic==='admission-details'?'eligibility':state.topic
 if(social.length&&!kind&&!has('help')){
  if(greet&&!identity&&!wellbeing&&!thanks&&!has('ai'))social.push(pick('बताइए, मैं आपकी कैसे मदद कर सकती हूँ?','Batayiye, main kaise madad kar sakti hoon?','How can I help you?'))
  else if(wellbeing&&!identity&&!state.intent)social.push(pick('आपका दिन कैसा जा रहा है?','Aapka din kaisa ja raha hai?','How is your day going?'))
  return {kind:'social',immediate:true,reply:social.join(' ')}
 }
 if(has('help'))return {kind:'help',immediate:true,reply:pick('ज़रूर! मैं स्कूल दाखिले, फीस से जुड़ी सामान्य जानकारी, ज़रूरी दस्तावेज़ और डेमो स्कूल विज़िट में मदद कर सकती हूँ। आप क्या जानना चाहेंगे?','Zaroor! Main admission, fees ki general jaankari, documents aur demo school visit mein madad kar sakti hoon. Aap kya jaana chahenge?','Of course! I can help with admissions, general fee information, documents and arranging a demo school visit. What would you like to know?')}
 const prefix=social.length?social.join(' ')+' ':''
 const grade=state.grade?(state.grade.startsWith('Class ')?pick('कक्षा '+state.grade.slice(6),state.grade,state.grade):state.grade):pick('दाखिले', 'admission','admission')
 const invalidClass=q.match(/(?:\b(?:class|grade|kaksha)\s*|कक्षा\s*|क्लास\s*)(\d{1,2})\b/i)
 if(kind==='admission'&&invalidClass&&(+invalidClass[1]<1||+invalidClass[1]>8))return {kind:'admission',immediate:true,reply:prefix+pick('इस डेमो में नर्सरी से कक्षा 8 तक के दाखिले की जानकारी है। आपकी बताई कक्षा अभी शामिल नहीं है। क्या आप किसी और कक्षा के बारे में पूछ रहे हैं?','Demo Nursery se Class 8 tak hai. Aapki batayi class abhi shamil nahi hai. Kisi aur class ke baare mein poochna chahenge?','This demo covers Nursery through Class 8. The class you mentioned is not included. Are you asking about another grade?')}
 const amountFollow=/^(?:और (?:कितना|कितनी)|कितना|कितनी|फीस कितनी|कितनी फीस|and how much|how much|how much fees|aur kitni|aur kitna|kitni|kitna|kitni fees|exact fee(?:s)?|फीस की रकम)$/iu.test(q)
 if(kind==='fees'&&amountFollow&&state.topic==='fees')return {kind:'fees',immediate:true,reply:prefix+pick(grade+' की सही फीस की रकम मेरे पास सत्यापित नहीं है। मैं अनुमान लगाकर गलत रकम नहीं बताऊँगी। आधिकारिक फीस स्कूल कार्यालय से पुष्टि करनी होगी।',grade+' ki exact fees mere paas verified nahi hai. Main guess karke galat amount nahi bataungi. School office se confirm karna hoga.','I don’t have a verified fee amount for '+grade+'. I won’t guess. Please confirm the official amount with the school office.')}
 if(/^(?:yes|haan|han|हाँ|हां|जी|जरूर|ज़रूर|ok|okay)$/iu.test(q)&&state.topic==='fees'&&/चेकलिस्ट|checklist/i.test(lastAnswer))return {kind:'fees',immediate:true,reply:pick('ज़रूर। स्कूल से ये पाँच बातें पूछें: 1. दाखिला शुल्क एक बार का है या सालाना? 2. मासिक ट्यूशन फीस कितनी है? 3. किताबें और यूनिफॉर्म अलग हैं? 4. ट्रांसपोर्ट शुल्क कितना है? 5. कोई अतिरिक्त वार्षिक शुल्क है? ये सामान्य सवाल हैं, स्कूल की आधिकारिक फीस नहीं।','Zaroor. School se admission fee, monthly tuition, books/uniform, transport aur annual charges alag-alag poochhein. Yeh general checklist hai.','Certainly. Ask about one-time admission fees, monthly tuition, separate books and uniform costs, transport and annual charges. This is a general checklist, not the official schedule.')}
 const responses={
  fees:pick(grade+' के लिए सामान्य तौर पर रजिस्ट्रेशन, ट्यूशन, किताबें, यूनिफॉर्म और वैकल्पिक ट्रांसपोर्ट का खर्च हो सकता है। इस डेमो स्कूल की फीस की रकम सत्यापित नहीं है। क्या आपको फीस के अलग-अलग मदों की चेकलिस्ट चाहिए?',grade+' ke liye registration, tuition, books, uniform aur optional transport ka kharcha ho sakta hai. Demo school ki exact fees verified nahi hai. Fee breakdown ki checklist chahiye?','For '+grade+', typical fees can include registration, tuition, books, uniform and optional transport. This demo has no confirmed fee figures. Would you like a checklist of fee heads?'),
  documents:pick('आमतौर पर जन्म प्रमाणपत्र, पिछली कक्षा की रिपोर्ट या ट्रांसफर सर्टिफिकेट (यदि लागू हो), अभिभावक का पहचान/पता प्रमाण और फोटो तैयार रखने से मदद मिलती है। स्कूल की अंतिम सूची की पुष्टि आवश्यक है।','Aam taur par birth certificate, previous report/transfer certificate (agar lagu ho), parent ID/address proof aur photos tayyar rakhein. Final school list confirm karni hogi.','Typical documents include age proof, previous report or transfer certificate if applicable, parent ID/address proof and photographs. Confirm the school’s final list.'),
  visit:pick('ज़रूर। फॉर्म में उपलब्ध डेमो स्कूल विज़िट का समय चुनें। स्कूल देखते समय कक्षाएँ, शिक्षक और सुरक्षा के बारे में पूछ सकते हैं। समय और सहमति देने के बाद ही नमूना बुकिंग होगी।','Zaroor. Form mein demo school visit ka slot chunein. Classrooms, teachers aur safety ke baare mein pooch sakte hain. Slot aur consent ke baad hi sample booking hogi.','Certainly. Choose a demo visit slot in the form. At a visit, ask about classrooms, teachers and safety. A sample booking requires your selected slot and consent.'),
  counsellor:pick('ज़रूर। फॉर्म में काउंसलर से बात करने का विकल्प चुन सकते हैं। यह केवल डेमो अनुरोध है; अभी कोई कॉल या वास्तविक ट्रांसफर नहीं हुआ है।','Zaroor. Form mein counsellor ka option chunein. Yeh demo request hai; abhi koi call ya transfer nahi hua hai.','Certainly. Choose the counsellor option in the form. This is a demo request; no actual call or transfer has occurred.'),
  transport:pick('स्कूल बस के रूट, स्टॉप और शुल्क की पुष्टि अभी उपलब्ध नहीं है। आप काउंसलर से अपने क्षेत्र के लिए ये तीनों बातें पूछ सकते हैं।','Bus route, stop aur charges verified nahi hain. Counsellor se apne area ke liye confirm karein.','Bus routes, stops and charges are not confirmed here. A counsellor can help you check these for your area.'),
  timings:pick('स्कूल और कार्यालय का आधिकारिक समय इस डेमो में उपलब्ध नहीं है। क्या आप कक्षा का समय पूछ रहे हैं या स्कूल ऑफिस/विज़िट का?', 'School aur office timings verified nahi hain. Aap class timing pooch rahe hain ya office/visit timing?', 'Official school and office hours aren’t confirmed in this demo. Are you asking about class hours or the admissions office/visit?'),
  location:pick('यह एक काल्पनिक स्कूल का डेमो है, इसलिए इसकी वास्तविक लोकेशन या पता उपलब्ध नहीं है। क्या आप डेमो विज़िट विकल्प देखना चाहेंगे?','Yeh fictional school demo hai, isliye real address available nahi hai. Demo visit options dekhna chahenge?','This is a fictional school demo, so it does not have a verified physical address. Would you like to explore the demo visit options?'),
  eligibility:pick('दाखिले की उम्र, सीट या अंतिम तारीख स्कूल की नीति और सत्र पर निर्भर होती है। इस डेमो में इनकी पुष्टि नहीं है। आप बताइए, किस जानकारी की ज़रूरत है?','Age, seats aur dates school policy aur session par depend karte hain; demo mein verified nahi hain. Kaunsi detail chahiye?','Admission age, seats and dates depend on school policy and session; they aren’t verified here. Which specific detail do you need?'),
  facilities:pick('स्कूल का बोर्ड, पढ़ाई का माध्यम और सुविधाएँ यहाँ सत्यापित नहीं हैं। आप किस सुविधा के बारे में जानना चाहते हैं?','School board, medium aur facilities yahan verified nahi hain. Kaunsi facility ke baare mein jaanna chahenge?','The school’s board, medium and facilities are not verified here. Which facility would you like to know about?'),
  admission:state.grade?(derived.sessionValid?pick(grade+' के सत्र '+state.academicYear+' के लिए डेमो दाखिले की जानकारी दे सकती हूँ। क्या आप प्रक्रिया, फीस या स्कूल विज़िट के बारे में जानना चाहेंगे?',grade+' ke '+state.academicYear+' session ke liye demo admission guidance de sakti hoon. Process, fees ya visit?', 'For '+grade+' in '+state.academicYear+', I can guide you through the demo admission process. Would you like the process, fees or a visit?'):pick(grade+' में दाखिले के लिए समझ गई। आप सत्र 2027–28 के लिए पूछ रहे हैं या 2028–29 के लिए?',grade+' mein admission samajh gayi. Session 2027–28 ya 2028–29?', 'Got it, admission for '+grade+'. Are you interested in 2027–28 or 2028–29?')):pick('ज़रूर, दाखिले में मदद करूँगी। किस कक्षा में प्रवेश चाहिए?', 'Zaroor, admission mein madad karungi. Kaunsi class ke liye?', 'Of course, I can help with admissions. Which class are you considering?')
 }
 if(topics.length>1){
  const selected=topics.slice(0,2).filter(k=>responses[k])
  const first=responses[selected[0]]?.replace(/[^.!?।]+\?\s*$/,'').trim()
  const second=responses[selected[1]]
  if(first&&second)return {kind:selected.join('+'),immediate:false,reply:prefix+first+' '+second,action:selected.includes('visit')?'visit':selected.includes('counsellor')?'counsellor':null}
 }
 if(kind&&responses[kind])return {kind,immediate:false,reply:prefix+responses[kind],action:kind==='visit'?'visit':kind==='counsellor'?'counsellor':null}
 if(has('unclear')&&state.grade&&/^(?:ok(?:ay)?|ठीक है|अच्छा|yes|haan|हाँ|हां)$/.test(q))return {kind:'ack',immediate:true,reply:pick('ठीक है। आप आगे किस बारे में जानना चाहेंगे?', 'Theek hai. Aage kis baare mein jaanna chahenge?', 'Of course. What would you like to know next?')}
 return {kind:'clarify',immediate:false,reply:pick('माफ़ कीजिए, आपका सवाल पूरी तरह समझ नहीं पाई। क्या आप दाखिले, फीस, स्कूल विज़िट या किसी अन्य विषय के बारे में पूछ रहे हैं?', 'Maaf kijiye, sawal poori tarah samajh nahi paayi. Admission, fees, school visit ya kisi aur baat ke baare mein pooch rahe hain?', 'Sorry, I didn’t quite understand. Are you asking about admissions, fees, a school visit, or something else?')}
}
