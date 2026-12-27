// Lightweight, privacy-preserving dialogue interpretation for the school receptionist.
// This layer handles conversational intent and uncertainty; it never creates school facts.
const clean=s=>String(s||'').normalize('NFKC').toLowerCase()
 .replace(/[०१२३४५६७८९]/g,c=>'0123456789'['०१२३४५६७८९'.indexOf(c)])
 .replace(/[!?.,،؛:…'"`~]/g,' ').replace(/[^\p{L}\p{M}\p{N}\s]/gu,' ')
 .replace(/\s+/g,' ').trim()
const variants={
 hi:{hello:'नमस्ते! जी, बताइए।',thanks:'आपका स्वागत है।',wellbeing:'मैं ठीक हूँ, धन्यवाद। आप कैसी मदद चाहेंगे?',stop:'ठीक है, मैं यहीं रुकती हूँ।',complaint:'यह सुनकर अफ़सोस हुआ। आप चाहें तो मैं शिकायत या किसी कर्मचारी से बात करने का विकल्प बता सकती हूँ।',money:'मैं समझ सकती हूँ कि खर्च चिंता का विषय है। कुल खर्च, किश्तों और किसी भुगतान योजना की लिखित पुष्टि स्कूल से लें। बिना पुष्टि के छूट या किश्त का वादा नहीं करूँगी।',clarify:'मैं आपकी बात समझना चाहती हूँ। क्या आप जानकारी पूछ रहे हैं, किसी समस्या का समाधान चाहते हैं, या किसी व्यक्ति से बात करना चाहते हैं?',correct:'समझ गई—मैं आपकी पिछली बात सुधारकर आगे बढ़ूँगी।',objection:'ठीक है, कोई दबाव नहीं। आप चाहें तो केवल जानकारी ले सकते हैं।',hesitation:'कोई जल्दी नहीं है। आराम से बताइए, मैं सुन रही हूँ।',handoff:'मैं स्कूल प्रशासन के लिए डेमो काउंसलर फॉर्म खोल सकती हूँ। वास्तविक ट्रांसफर नहीं हुआ है; कोई वास्तविक कॉल बैक नहीं हुआ है। शिकायत या प्रशासनिक बात के लिए स्टाफ को अनुरोध स्वीकार करना होगा।'},
 hinglish:{hello:'Namaste! Ji, bataiye.',thanks:'Aapka welcome hai.',wellbeing:'Main theek hoon, thanks. Aapko kis tarah help chahiye?',stop:'Theek hai, main yahin rukti hoon.',complaint:'Yeh sunkar afsos hua. Aap chahein to complaint ya staff se baat karne ka option bata sakti hoon.',money:'Samajh sakti hoon ki fees concern hai. Bina confirmation discount ya installment promise nahi karungi. Total cost chahiye ya assistance ke options school se poochna chahenge?',clarify:'Main aapki baat samajhna chahti hoon. Aap information chahte hain, kisi issue ka solution, ya kisi person se baat?',correct:'Samajh gayi—main aapki pichhli baat correct karke aage badhungi.',objection:'Theek hai, koi pressure nahi. Aap sirf information bhi le sakte hain.',hesitation:'Koi jaldi nahi. Aaram se batayein, main sun rahi hoon.',handoff:'School administration review ke liye demo counsellor form khol sakti hoon. Real transfer ya callback active nahi hai; staff ko request accept karni hogi.'},
 en:{hello:'Hello! Of course—how can I help?',thanks:'You’re welcome.',wellbeing:'I’m doing well, thank you. What can I help you with?',stop:'Of course. I’ll stop here.',complaint:'I’m sorry that happened. If you’d like, I can help you find the complaint or staff-support option.',money:'I understand that affordability matters. I can’t promise a discount or instalment plan without confirmation. Would you like to ask the school about total cost, payment plans, or possible assistance?',clarify:'I want to understand what you need. Are you looking for information, help with a problem, or a person to speak with?',correct:'Got it—I’ll correct my understanding and continue from there.',objection:'That’s completely fine. No pressure; you can just explore information.',hesitation:'Take your time. I’m listening.',handoff:'I can open the demo counsellor form for school administration to review. No real call has been placed; a real transfer has not happened; a staff member must accept the request.'}}
const rx={
 stop:/^(?:stop(?: talking)?(?: not interested)?|not interested|cancel|leave it|forget it|no more|don't continue|do not continue|unsubscribe|रोक|बंद करो|नहीं चाहिए|रहने दो|मत करो|बस करो(?: अब नहीं)?|जाने दो|अभी नहीं)$/iu,
 hello:/^(?:hii+|hlo+|hi+|helo+|hello+|hey+|namaste|namste|namsate|namaskar)(?: aarohi)?$|^(?:नमस्ते|नमस्कार|हाय|हैलो|सुप्रभात|good morning|good evening)$/iu,
 thanks:/\b(thanks|thank you|thx|shukriya|dhanyavaad)\b|शुक्रिया|धन्यवाद/u,
 wellbeing:/\b(how are you|how r u|how's it going|kaisi ho|kaise ho|kya haal)\b|कैसी हो|कैसे हो|क्या हाल/u,
 complaint:/\b(complaint|complain|bad experience|upset|angry|rude|problem|issue|unhappy|disappointed)\b|शिकायत|परेशान|गुस्सा|नाराज़|नाराज|समस्या|दिक्कत|बुरा अनुभव/u,
 money:/\b(can't afford|cannot afford|too expensive|expensive|budget|money problem|fees too high|costly|installment|instalment)\b|महंगा|महँगा|बजट|पैसे नहीं|पैसे.*(?:दिक्कत|कमी)|अफोर्ड|किस्त|फीस ज्यादा|शुल्क ज्यादा|आर्थिक समस्या/u,
 correction:/\b(no i meant|i mean|actually|correction|not that|wrong|rather|sorry i meant|instead)\b|मेरा मतलब|मतलब|नहीं मेरा|गलत समझे|असल में|दरअसल|सुधार/u,
 objection:/\b(don't want|do not want|not going to|won't apply|no form|no booking|why should i|why do you need|stop asking|don't ask)\b|फॉर्म नहीं|बुकिंग नहीं|क्यों बताऊँ|क्यों चाहिए|नहीं भरना|नहीं करना/u,
 hesitation:/\b(maybe|perhaps|i'm not sure|not sure|hmm|uh|umm|let me think|confused|hesitate)\b|शायद|पता नहीं|सोचने दो|हम्म|अभी तय नहीं/u,
 handoff:/\b(human|real person|actual person|staff|counsellor|counselor|manager|principal|call someone|talk to someone)\b|इंसान से|व्यक्ति से|स्टाफ|काउंसलर|प्रिंसिपल|किसी से बात/u,
 social:/\b(?:what can you do|tell me a joke|weather|cricket score)\b|क्या कर सकती/u
}
const languageKey=l=>l==='en'?'en':l==='hinglish'?'hinglish':'hi'
export function interpretGuardian(history=[],language='hi',state={}){
 const users=history.filter(t=>t?.role==='user'&&typeof t.text==='string')
 const current=clean(history.filter(t=>t?.role==='user'&&typeof t.text==='string').at(-1)?.text),previous=clean(users.at(-2)?.text||'')
 const key=languageKey(language),t=variants[key]
 const has=k=>rx[k].test(current)
 const confirmed={grade:state.grade||null,academicYear:state.academicYear||null,topic:state.topic||null,intent:state.intent||null}
 // Correction must not erase confirmed context; reception state owns explicit slot updates.
 if(has('stop'))return {kind:'stop',reply:t.stop,stop:true,confirmed}
 if(rx.hello.test(current))return {kind:'greeting',reply:t.hello,confirmed}
 if(has('thanks'))return {kind:'social',reply:t.thanks,confirmed}
 if(has('wellbeing'))return {kind:'social',reply:t.wellbeing,confirmed}
 if(has('money')||(current.includes('पैसे')&&(current.includes('दिक्कत')||current.includes('कमी')))||(current.includes('फीस')&&(current.includes('ज्यादा')||current.includes('महंगी')||current.includes('महँगी'))))return {kind:'empathy',reply:t.money,confirmed}
 if(has('complaint'))return {kind:'complaint',reply:t.complaint,confirmed,needsHuman:true}
 if(has('objection'))return {kind:'objection',reply:t.objection,confirmed}
 if(has('hesitation')&&current.length>3&&!/(?:fees?|bus|transport|admission|class|grade|फीस|बस|कक्षा)/u.test(current))return {kind:'hesitation',reply:t.hesitation,confirmed}
 if(has('handoff'))return {kind:'handoff',reply:t.handoff,confirmed,needsHuman:true}
 if(has('correction'))return {kind:'correction',reply:t.correct,confirmed,correction:true}
 if(has('social'))return {kind:'social',reply:t.clarify,confirmed,needsClarification:true}
 if(current.length<3||/^(hmm+|umm+|uh+|acha|achha|accha|ok|okay|haan|han|yes|ji|जी|हाँ|हां|अच्छा|ठीक)$/u.test(current))
  return {kind:'clarify',reply:t.clarify,confirmed,needsClarification:true}
 // Use prior topic only for elliptical follow-ups. Never infer a new school fact.
 const followup=/^(and|aur|और|what about|uska|uski|उसका|उसकी|how about|phir|फिर|kitna|kitni|कितना|कितनी|more|details|और बताओ|और बताइए)/u.test(current)
 return {kind:'informational',confirmed,followup,topic:followup?confirmed.topic:null,needsClarification:!followup&&!confirmed.intent&&!confirmed.topic}
}
export function conversationalReply(history,language='hi',state={}){
 const result=interpretGuardian(history,language,state)
 if(['informational','correction'].includes(result.kind))return null
 if(result.kind==='empathy'&&/\b(?:financial aid|scholarship|sibling discount)\b/u.test(clean(history.filter(t=>t?.role==='user'&&typeof t.text==='string').at(-1)?.text)))return null
 return result
}
