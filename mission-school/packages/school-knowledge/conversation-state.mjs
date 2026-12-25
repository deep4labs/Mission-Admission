import {grades,sessions} from './demo.mjs'

const digitMap=Object.fromEntries('०१२३४५६७८९'.split('').map((c,i)=>[c,String(i)]))
const norm=s=>String(s||'').toLowerCase().replace(/[०-९]/g,c=>digitMap[c]).normalize('NFKC').replace(/[?!.,।؛,:“”‘’()…]/g,' ').replace(/\s+/g,' ').trim()
const patterns=[
 [/\b(?:class|grade)\s*(\d{1,2})\b|कक्षा\s*(\d{1,2})|क्लास\s*(\d{1,2})/i, m=>Number(m[1]||m[2]||m[3])],
 [/\b(?:class|grade)\s*(one|two|three|four|five|six|seven|eight)\b/i,m=>({one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8})[m[1].toLowerCase()]]
]
const yearMatch=s=>[...s.matchAll(/\b(20\d{2})\s*(?:[-–/]\s*(\d{2,4}))?\b/g)].at(-1)||null
const visit=/\b(?:school\s*)?(?:visit|visitt|visti|tour|campus|come\s+to\s+school)\b|स्कूल\s*विजिट|स्कूल\s*आना|विद्यालय\s*देखना|मुलाकात|विज़िट/i
const fees=/\b(?:fee|fees|feez|feees|fess|tuition|cost|charges|how\s+much)\b|फीस|फ़ीस|शुल्क|कितनी\s*(?:फीस|रकम)|और\s*कितनी/i
const admission=/\b(?:admission|admit|enroll|enrol|apply|dakhila|daakhila)\b|दाखिला|दाख़िला|प्रवेश|एडमिशन/i
const document=/\b(?:document|docs|certificate|papers)\b|दस्तावेज|कागज़/i
const gradeAliases={v:5,iv:4,iii:3,ii:2,i:1,vi:6,vii:7,viii:8}
const gradeWords=[
 ['first','one','pehli','pahli','pehla','pahila','पहली','पहला','प्रथम','फर्स्ट','एक','1st'],
 ['second','two','dusri','doosri','दूसरी','दूसरा','सेकंड','दो','2nd'],
 ['third','three','teesri','tisri','तीसरी','तीसरा','थर्ड','तीन','3rd'],
 ['fourth','four','chauthi','chothi','चौथी','चौथा','फोर्थ','चार','4th'],
 ['fifth','five','panchvi','paanchvi','panchwi','पाँचवीं','पांचवीं','पांचवी','पाँचवी','फिफ्थ','पांच','पाँच','5th'],
 ['sixth','six','chhathi','छठी','छठा','सिक्स्थ','छह','6th'],
 ['seventh','seven','satvi','saatvi','सातवीं','सातवी','सेवन्थ','सात','7th'],
 ['eighth','eight','athvi','aathvi','आठवीं','आठवी','एट्थ','आठ','8th']
]
const tokens=s=>s.split(/\s+/)
const numberedGrade=(q,context,index)=> {
 const words=tokens(q),matches=[]
 const marker=/^(?:class|grade|कक्षा|क्लास|kaksha)$/
 const fragment=words.filter(w=>!/^(?:no|nahi|nahin|नहीं|actually|sorry|गलत|मतलब|में|मे|me|mein|please|के|लिए|admission|dakhila|एडमिशन|दाखिला)$/.test(w))
 if(/\b(?:years? old|age)\b|उम्र|आयु/.test(q))return null
 for(const [i,word] of words.entries()){
  const n=gradeWords.findIndex(g=>g.includes(word))
  // An ordinal in a fee or privacy question ("one-time fee", "number do")
  // must not replace the confirmed grade. Use a nearby class marker or an
  // actual short answer to the class question, including a child reference.
  if(n>=0&&(marker.test(words[i-1]||'')||marker.test(words[i+1]||'')||(context&&fragment.length===1)||(index!==null&&i===words.length-1)))matches.push(n+1)
 }
 return matches.at(-1)||null
}
const validTopic=x=>['fees','documents','admission-details','admission','visit','transport','timings','location','eligibility','facilities','counsellor','intro','age','availability','admission-process','admission-charges','uniform','books','curriculum','board','exams','scholarship','sibling','safety','ptm','sports','activities','holidays','refund','complaint','learning-support','contact'].includes(x)?x:null
const validGrade=x=>grades.includes(x)?x:null
const validYear=x=>typeof x==='string'&&/^20\d{2}–\d{2}$/.test(x)?x:null
const childIndex=q=>/\b(?:second child|younger (?:one|child|son|daughter)|younger|dusra bachcha|doosra bachcha|chhota|chhoti)\b|दूसर[ाेी] बच्च|छोट[ाीे] (?:बच्च|बेट|वाल)|दूसरी वाली|दूसरे वाल/u.test(q)?1:/\b(?:first child|older (?:one|child|son|daughter)|elder|bada|badi|pehla bachcha)\b|पहला बच्च|पहले वाली|बड़[ाीे] (?:बच्च|बेट|वाल)/u.test(q)?0:null
const both=/\b(?:two children|two kids|both children|both kids|do bachche|do bachchon|do bacche|dono bachche)\b|दो बच्च|दोनों बच्च|एक बेटा.*एक बेटी/u

export function deriveConversationState(history=[],language='hi',prior={}){
 const turns=history.filter(t=>t&&['user','model'].includes(t.role)&&typeof t.text==='string')
 const users=turns.filter(t=>t.role==='user')
 const last=norm(users.at(-1)?.text)
 prior=prior&&typeof prior==='object'&&!Array.isArray(prior)?prior:{}
 const state={grade:validGrade(prior.grade),academicYear:validYear(prior.academicYear),intent:['admission','visit','counsellor','information'].includes(prior.intent)?prior.intent:null,topic:validTopic(prior.topic),language:['hi','hinglish','en'].includes(language)?language:'hi',
  children:[{grade:null,academicYear:null}],activeChild:0,corrected:[],known:{},answeredTopics:[],pending:null,informationOnly:prior.informationOnly===true,consent:{externalAI:false,storage:false},handoff:'none'}
 // Replay only bounded, non-personal class/session slots; no names or transcripts in the returned state.
 const oldChildren=Array.isArray(prior.children)?prior.children.slice(0,2).map(c=>({grade:validGrade(c?.grade),academicYear:validYear(c?.academicYear)})):[]
 if(oldChildren.length===2&&!users.some(t=>both.test(norm(t.text)))){state.children=oldChildren;state.activeChild=prior.activeChild===1?1:0}
 else if(state.grade)state.children[0]={grade:state.grade,academicYear:state.academicYear}
 const changeChild=(index)=>{if(index===null)return;while(state.children.length<=index)state.children.push({grade:null,academicYear:null});state.activeChild=index;state.grade=state.children[index].grade;state.academicYear=state.children[index].academicYear}

 for(const t of users){
  const q=norm(t.text)
  if(both.test(q)&&state.children.length===1){state.children.push({grade:null,academicYear:null});state.activeChild=0}
  const index=childIndex(q);changeChild(index)
  let grade=null
  let latest=-1
  for(const [re,fn] of patterns){for(const m of q.matchAll(new RegExp(re.source,'gi'))){if(m.index>=latest){grade=fn(m);latest=m.index}}}
  const roman=q.match(/\bclass\s*(i{1,3}|iv|v|vi{0,2})\b/i)
  if(!grade&&roman)grade=gradeAliases[roman[1].toLowerCase()]||null
  if(!grade){const ordinal=q.match(/\b(?:class|grade|kaksha)\s*(\d{1,2})(?:st|nd|rd|th)\b|\b(\d{1,2})(?:st|nd|rd|th)\s*(?:class|grade)\b/i);if(ordinal)grade=Number(ordinal[1]||ordinal[2])}
  if(!grade&&(state.intent==='admission'||state.intent==='visit')&&/^[1-8]$/.test(q))grade=Number(q)
  if(!grade)grade=numberedGrade(q,state.intent==='admission'||state.intent==='visit'||index!==null,index)
  if(grade&&state.grade&&state.grade!=='Class '+grade&&/नहीं|गलत|मतलब|nahi|actually|instead|sorry|i mean/.test(q))state.corrected.push('grade')
  if(grade&&grade>=1&&grade<=8)state.grade='Class '+grade
  else if(grade&&grade>8)state.grade=null
  else if(/\bnursery\b|नर्सरी/i.test(q))state.grade='Nursery'
  else if(/\b(?:kg|kindergarten)\b|केजी|किंडरगार्टन/i.test(q))state.grade='KG'
  const ym=yearMatch(q)
  if(ym){const start=Number(ym[1]);state.academicYear=start+'–'+String(start+1).slice(-2)}
  state.children[state.activeChild]={grade:state.grade,academicYear:state.academicYear}
  if(/सिर्फ जानकारी|केवल जानकारी|अभी जानकारी|just (?:information|looking)|only (?:information|asking)|sirf (?:jaankari|information)|not ready to apply/.test(q)){state.informationOnly=true;state.intent='information'}
  else if(visit.test(q))state.intent='visit'
  else if(admission.test(q)){state.intent='admission';if(/चाहिए|कराना|karana|want|apply|chahiye/.test(q))state.informationOnly=false}
  else if(/\b(?:counsell?or|call\s+me|callback|talk\s+to\s+someone)\b|काउंसलर|बात\s*करना/i.test(q))state.intent='counsellor'
  if(fees.test(q))state.topic='fees'
  else if(document.test(q))state.topic='documents'
  else if(visit.test(q))state.topic='visit'
  else if(/\b(?:transport|bus|route|pickup)\b|बस|परिवहन|ट्रांसपोर्ट/i.test(q))state.topic='transport'
  else if(/\b(?:timing|time|hours)\w*\b|समय|कितने बजे/i.test(q))state.topic='timings'
  else if(/\b(?:eligib|age|seat|date)\w*\b|उम्र|योग्यता|सीट|तारीख/i.test(q))state.topic='admission-details'
  else if(admission.test(q))state.topic='admission'
 }
 state.known={grade:state.grade,academicYear:state.academicYear}
 state.corrected=[...new Set(state.corrected)]
 const lastYear=users.length?yearMatch(last):null
 const currentYear=new Date().getFullYear()
 const requestedStart=lastYear?Number(lastYear[1]):(state.academicYear?Number(state.academicYear.slice(0,4)):null)
 const available=sessions.includes(state.academicYear)
 const past=!!(requestedStart&&requestedStart<currentYear)
 const unavailable=!!(state.academicYear&&!available&&!past)
 let clarification=null
 if(lastYear&&(past||unavailable)){
  clarification=past?'past-session':'unavailable-session'
 }else if(!state.grade&&state.intent==='admission'&&/^(?:yes|haan|हाँ|दाखिला|admission|need admission)$/.test(last)){
  clarification='grade'
 }else if(state.topic==='fees'&&/^(?:and how much|aur kitni|और कितनी|kitni|कितनी)$/.test(last)){
  clarification=null
 }
 const action=visit.test(last)?'visit':/\b(?:counsell?or|call\s+me|callback|talk\s+to\s+someone)\b|काउंसलर|बात\s*करना/i.test(last)?'counsellor':null
 return {state,clarification,action,sessionValid:!!(state.academicYear&&available),sessionPast:past,sessionUnavailable:unavailable,lastMessage:last}
}
