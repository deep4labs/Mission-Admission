// Only use quantities supplied in the current question. Never quote demo prices.
const money=/फीस|फ़ीस|शुल्क|रुप|₹|\b(?:fees?|costs?|rs|inr|rupees?|tuition|charges?|paise)\b/u
export function academicYear(q) {
 const matches=[...q.matchAll(/\b(20\d{2})(?:\s*[-–/]\s*(\d{2,4}))?\b/g)]
 return matches.filter(m=>{
  const before=q.slice(0,m.index),after=q.slice(m.index+m[0].length)
  if(/(?:₹|\b(?:rs|inr|rupees?))\s*$/.test(before)||/^\s*(?:रुप|प्रति माह|हर महीने|per month|monthly|rupees?|inr|rs\b)/.test(after))return false
  if(m[2]||/(?:सत्र|सेशन|session|academic year|for|in)\s*$/.test(before)||/^\s*(?:का सत्र|के सत्र|session)/.test(after))return true
  return !money.test(q)||/^(?:2027|2028)$/.test(m[1])&&!/फीस (?:है )?\d|fees? (?:is )?\d/.test(q)
 }).at(-1)||null
}
export function schoolQuestion(raw,q,state,t,gradeWords){
 raw=raw.normalize('NFKC').toLowerCase().replace(/[०-९]/g,c=>String('०१२३४५६७८९'.indexOf(c)))
 const next=/अगल[ेीा] (?:साल|सत्र|क्लास|कक्षा|सेशन)|के बाद (?:किस|कौन)|\b(?:next (?:year|class|grade|session)|agl[aei] (?:saal|sal|class)|promoted to|after (?:class|grade))\b/u
 if(next.test(q)&&/क्लास|कक्षा|किसमें|\b(?:class|grade|kaksha)\b/.test(q)&&!money.test(q)&&!/फेल|फिर से|repeat|fail|नहीं|not promoted|दो बच्च|two children/.test(q)){
  const words=q.split(' '),grades=new Set()
  for(const [i,w] of words.entries()){
   const marker=/^(?:class|grade|कक्षा|क्लास|kaksha)$/
   const idx=gradeWords.findIndex(row=>row.includes(w))
   const n=idx>=0?idx+1:/^[1-9](?:वीं|वी|th)?$/.test(w)?parseInt(w,10):0
   if(n&&(marker.test(words[i-1])||marker.test(words[i+1])||/^(?:में|me|mein)$/.test(words[i+1])||words[i+1]==='के'&&words[i+2]==='बाद'))grades.add(n)
  }
  if(grades.size===1){
   const [n]=grades
   const extra=n>=8?t(' इस डेमो स्कूल में पढ़ाई कक्षा 8 तक है।',' Is demo school mein Class 8 tak padhai hai.',' This demo school only goes up to Class 8.'):''
   return t('कक्षा '+n+' पास करने पर अगली कक्षा '+(n+1)+' होगी।','Class '+n+' pass karne par agli class '+(n+1)+' hogi.','After passing Class '+n+', the next grade is Class '+(n+1)+'.')+extra
  }
 }
 if(/कौन सी (?:क्लास|कक्षा) (?:बता|बोली|कही)|(?:class|grade) did i (?:say|mention|tell)|kaunsi class bata/.test(q)&&state.grade){
  const grade=state.grade.replace('Class ','कक्षा ')
  return t('आपने '+grade+' बताई थी।','Aapne '+state.grade+' batayi thi.','You mentioned '+state.grade+'.')
 }
 if(/(?:what|which) (?:classes|grades) do you (?:offer|have|teach)|कौन कौन सी (?:कक्षा|क्लास)|किस क्लास तक|कहां तक पढ़ाई|kis class tak/.test(q)&&!money.test(q))
  return t('यहाँ नर्सरी से कक्षा 8 तक पढ़ाई होती है।','Yahan Nursery se Class 8 tak padhai hoti hai.','We offer Nursery through Class 8.')
 if(!money.test(raw)||!/फर्क|फ़र्क|अंतर|बचत|कितन[ाी] (?:ज्यादा|ज़्यादा|कम|बचे)|\b(?:difference|save|more|less|cheaper|farq|fark|bachat)\b/u.test(q))return
 if(/[-–/%.]\d|\d\s*%|\d\s*(?:k\b|lakh)|हजार|हज़ार|लाख|\b(?:thousand|lakh|k)\b|सेशन|सत्र|session|academic year|per term|quarterly|तिमाही/.test(raw))return
 const values=raw.replace(/(\d),(?=\d{3}\b)/g,'$1').match(/\d+/g)?.map(Number)
 if(values?.length!==2||values.some(v=>v<10||v>999999))return
 const delta=Math.abs(values[0]-values[1])
 const rupees=n=>'₹'+n.toLocaleString('en-IN')
 const a=rupees(delta),b=rupees(delta*12)
 const monthly=/महीन|मासिक|माह|monthly|month|mahine|mahina/.test(q)
 const yearly=/सालाना|वार्षिक|annual|yearly|per year|प्रति वर्ष|saalana/.test(q)
 if(yearly&&monthly)return t('दोनों रकम एक ही अवधि की हैं या एक मासिक और दूसरी सालाना है?','Dono fees ek hi period ki hain ya ek monthly aur doosri yearly hai?','Are both amounts for the same period, or is one monthly and one annual?')
 if(yearly)return t('आपके उदाहरण में सालाना फर्क '+a+' है।','Aapke example mein yearly fark '+a+' hai.','In your example the annual difference is '+a+'.')
 return t('आपकी बताई रकम में '+a+' का फर्क है। अगर दोनों मासिक फीस हैं तो 12 महीने में '+b+' का फर्क होगा।','Aapki rakam mein '+a+' ka fark hai. Dono monthly fees hain to 12 mahine mein '+b+' ka fark hoga.','The amounts you gave differ by '+a+'. If both are monthly fees, that is '+b+' over 12 months.')
}
