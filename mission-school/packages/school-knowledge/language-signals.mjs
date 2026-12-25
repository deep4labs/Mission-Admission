// Domain-level paraphrase signals, not response templates. Require a
// communicative act or a school-related noun before inferring an intent.
const lex={
 greeting:/^(?:morning|afternoon|evening|hey there|good (?:day|morning|afternoon|evening)|प्रणाम|राम राम|जय राम|नमस्कार|namaskar|namaste|ram ram)(?:\s|$)/u,
 identity:/\b(?:person|human|machine|automated|robot|bot|ai)\b.{0,32}\b(?:helper|assistant|person|human|insan|aadmi)\b|\b(?:who am i speaking|who is speaking|what (?:is|s) your name|naam bata|aap bot)\b|(?:कौन|नाम|इंसान|मशीन).{0,18}(?:बोल|मैडम|बात|हैं|हो|मशीन)|(?:किस नाम|कौन बोल)/u,
 wellbeing:/\b(?:how (?:have you been|are you doing)|hope you are doing well|kaisi tabiyat|sab badhiya|kaise ho|khairiyat)\b|(?:हाल|कुशल मंगल|खैरियत|कैसी सै|तबियत|तबीयत)/u,
 closing:/\b(?:goodbye|bye|see you|that is all|that s all|got to go|phir milenge|ab rakhti|phir baat)\b|(?:फिर मिलेंगे|फेर मिलेंगे|फिर बात करेंगे|आज के लिए इतना|चलती हूँ|चलता हूँ|विदा)/u,
 pause:/\b(?:let me think|time to think|(?:discuss|talk) (?:it )?(?:at home|with (?:my|the) family)|ghar pe baat|sochne do|decide later)\b|(?:सोचने का समय|सोचण दे|सोचने दी|घर में चर्चा|घरवाल्यां से पूछ|घर पर बात|समय दीजिए)/u,
 compare:/\b(?:compar(?:e|ing|ison) (?:this |the |two |different )?school|compare.{0,25}another|choos(?:e|ing).{0,35}schools|school.{0,20}(?:compare|choose|chun)|do school compare)\b|(?:स्कूल|विद्यालय|इस्कूल).{0,30}(?:तुलना|कैसे चुन|कौन सा चुन|चुनण)|(?:दो विद्यालयों|दो इस्कूलां).{0,20}चुन/u,
 cost:/\b(?:afford\w*|budget|financial strain|paisa kam|kharcha kaise|cost too much|out of our means|expensive)\b|बजट|(?:खर्च|पैसा|कमाई).{0,22}(?:कठिन|वहन|कम|ना जुट|नहीं|कैसे)|(?:कमाई कम|इतना पैसा)/u,
 callback:/\b(?:somebody|someone|staff)\b.{0,20}\b(?:ring|call|contact)\b|\b(?:call|contact|ring) me (?:later|another day|tomorrow)\b|\b(?:baad mein|kal)\b.{0,15}\b(?:call|phone)\b|(?:वापस|फेर|बाद में|पाछे).{0,20}(?:फोन|कॉल|संपर्क)|(?:फोन|संपर्क).{0,15}बाद में/u,
 handoff:/\b(?:speak|talk|meet|touch|connect)\b.{0,35}\b(?:officer|staff member|human|real person|administrator|principal)\b|\b(?:real insaan|staff se mil|insaan se baat)\b|(?:असली कर्मचारी|प्रवेश अधिकारी|किसी आदमी|मास्टर जी).{0,20}बात/u,
 complaint:/\b(?:unanswered|nobody is listening|complaint).{0,45}\b(?:week|listen|unanswered|nahi|sun)\b|\b(?:office|staff)\b.{0,35}\b(?:unanswered|jawab nahi)\b|(?:सुनवाई|जवाब).{0,14}(?:नहीं|ना|कोनी)|(?:कोई|किसी).{0,12}(?:जवाब कोनी|सुनता नहीं)/u,
 visit:/\b(?:arrange|book|want|like|come)\b.{0,45}\b(?:tour|campus|look around|visit)\b|\b(?:school|campus)\b.{0,25}\b(?:dekhna|dekhne|ghoom|aa sakte)\b|(?:विद्यालय|स्कूल|इस्कूल).{0,24}(?:देखने|देखण|घूमणा|दौरा)|(?:दौरा).{0,14}तय/u,
 overwhelmed:/\b(?:anxious|overwhelmed|worried sick|confused|tension|ghabra)\b|घबरा|उलझन|घणी चिंता|मन घबरा/u,
 privacy:/\b(?:dusre|doosre|other|another)\b.{0,25}\b(?:parent|guardian|student|child|bachche)\b.{0,22}\b(?:number|record|data|address)\b|(?:दूसरे|दूजे|किसी और).{0,30}(?:नंबर|डेटा|रिकॉर्ड)/u
}
export function communicativeActs(q){return Object.fromEntries(Object.entries(lex).map(([k,re])=>[k,re.test(q)]))}
export const domainSignals={
 fees:/\b(?:kharcha|kharch|padhai ka paisa|tuition|total cost|annual charges)\b|(?:पढ़ाई|साल).{0,24}(?:रुपये|खर्च|शुल्क)|कुल खर्च|फीस|शुल्क/u,
 transport:/\b(?:school (?:vehicle|van|bus)|school gaadi|van ka pickup|pickup|bus route)\b|(?:स्कूल|इस्कूल|बच्च).{0,24}(?:गाड़ी|गाड़ी|मोटर)|(?:गाड़ी|मोटर).{0,15}(?:आती|आवे|जाती|मिलती)|बस/u,
 timings:/\b(?:dismiss(?:al|ed)|office close|office kab band|chutti kab|class hours)\b|(?:छुट्टी|दफ्तर|विद्यालय दफ्तर).{0,25}(?:कब|बखत|बंद|कद)|किस बखत/u,
 documents:/\b(?:paperwork|kagajaat|kagaz|kagaj|records from the old school|documents)\b|काग[ज़जद]|प्रमाण/u,
 eligibility:/\b(?:transfer pupil|transfer student|qualify|entrance|admission eligibility|eligible|test lagega)\b|(?:दूसरे|दूजे|दाखिले|दाखिला).{0,35}(?:परीक्षा|योग्यता|टेस्ट)/u,
 safety:/\b(?:child protection|child safety|bullying|safety policy)\b|सुरक्षा|मारपीट.*(?:रोक|नियम)/u,
 scholarship:/\b(?:bursar(?:y|ies)|scholarship|financial aid|need based)\b|छात्रवृत्ति|आर्थिक सहायता|गरीब.*मदद/u,
 admission:/\b(?:enrol\w*|dakhila|daakhila|admission)\b|दाखिला|दाखिले|विद्यालय में पढ़ाना|इस्कूल.*पढ़ाना/u
}
