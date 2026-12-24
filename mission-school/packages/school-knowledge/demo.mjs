export const grades=['Nursery','KG',...Array.from({length:8},(_,i)=>'Class '+(i+1))]
export const sessions=['2027–28','2028–29']
export const languages=['hi','hinglish','en']
export function counsel(history,language){
 const questions=history.filter(t=>t.role==='user').map(t=>t.text)
 const q=questions.at(-1).trim()
 const normalizeDigits=t=>t.replace(/[०-९]/g,x=>String('०१२३४५६७८९'.indexOf(x)))
 const n=questions.map(normalizeDigits).flatMap(t=>[...t.trim().matchAll(/(?:class|grade|कक्षा|क्लास|^)(?:\s*)([0-9]{1,2})(?![0-9])/gi)]).at(-1)?.[1]
 const grade=n?'Class '+n:''
 const i=languages.indexOf(language)
 const pick=(...a)=>a[i]
 const handoff=/callback|counsell|visit|tour|मिलना|बात|विज़िट/i.test(q)
 const year=questions.map(normalizeDigits).join(' ').match(/202[78]/g)?.at(-1)
 const reply=n&&!grades.includes(grade)?pick('यह डेमो नर्सरी से कक्षा 8 तक है।','Demo Nursery se Class 8 tak hai.','This demo covers Nursery to Class 8.') :
 handoff?pick('नीचे फॉर्म में काउंसलर या स्कूल विज़िट चुनें। अभी बुकिंग नहीं हुई है।','Form mein counsellor ya visit chunein. Abhi booking nahi hui hai.','Choose a counsellor or visit in the form. No booking has been made.') :
 /fee|फीस|शुल्क|document|दस्तावेज|transport|eligib|age|उम्र|seat|सीट|date|तारीख|bus|सुविधा/i.test(q)?(grade||pick('इस सवाल','Is query','These'))+' '+pick('के लिए यह जानकारी सत्यापित नहीं है। आप काउंसलर से पूछ सकते हैं।','ki ye details verified nahi hain. Counsellor se confirm karein.','details are unverified. Please confirm with a counsellor.') :
 n&&year?pick('कक्षा '+n+' के लिए '+year+' का सत्र चुनें। क्या आप स्कूल आकर बात करना चाहेंगे?',grade+' ke liye '+year+' ka session chunein. Campus visit karna chahenge?', 'Choose the '+year+' session for '+grade+'. Would you like to visit the school?'):
 n?pick('कक्षा '+n+' के लिए आप डेमो फॉर्म भर सकते हैं। किस सत्र के लिए पूछ रहे हैं?',grade+' ke liye demo enquiry kar sakte hain. Kaunsa session?',grade+' is in our demo range. Which session are you considering?'):
 pick('मैं नर्सरी से कक्षा 8 तक दाखिले में मदद कर सकती हूँ। कौन सी कक्षा चाहिए?','Nursery se Class 8 tak enquiry kar sakte hain. Kaunsi class?','I can help with Nursery through Class 8. Which grade do you have in mind?')
 return {reply:reply.trim(),grade,session:sessions.find(s=>s.startsWith(year)),handoff,engine:'Demo FAQ'}
}
