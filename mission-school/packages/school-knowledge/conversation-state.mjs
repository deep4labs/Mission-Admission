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
const gradeAliases={v:5,iv:4,iii:3,ii:2,i:1}
export function deriveConversationState(history=[],language='hi',prior={}){
 const turns=history.filter(t=>t&&['user','model'].includes(t.role)&&typeof t.text==='string')
 const users=turns.filter(t=>t.role==='user')
 const last=norm(users.at(-1)?.text)
 const state={grade:prior.grade||null,academicYear:prior.academicYear||null,intent:prior.intent||null,topic:prior.topic||null,language:['hi','hinglish','en'].includes(language)?language:'hi'}
 for(const t of users){
  const q=norm(t.text)
  let grade=null
  let latest=-1
  for(const [re,fn] of patterns){for(const m of q.matchAll(new RegExp(re.source,'gi'))){if(m.index>=latest){grade=fn(m);latest=m.index}}}
  const roman=q.match(/\bclass\s*(i{1,3}|iv|v|vi{0,2})\b/i)
  if(!grade&&roman)grade=gradeAliases[roman[1].toLowerCase()]||null
  if(!grade){const ordinal=q.match(/\b(?:class|grade|kaksha)\s*(\d{1,2})(?:st|nd|rd|th)\b|\b(\d{1,2})(?:st|nd|rd|th)\s*(?:class|grade)\b/i);if(ordinal)grade=Number(ordinal[1]||ordinal[2])}
  if(!grade&&state.intent==='admission'&&/^[1-8]$/.test(q))grade=Number(q)
  if(grade&&grade>=1&&grade<=8)state.grade='Class '+grade
  else if(/\bnursery\b|नर्सरी/i.test(q))state.grade='Nursery'
  else if(/\b(?:kg|kindergarten)\b|केजी|किंडरगार्टन/i.test(q))state.grade='KG'
  const ym=yearMatch(q)
  if(ym){const start=Number(ym[1]);state.academicYear=start+'–'+String(start+1).slice(-2)}
  if(visit.test(q))state.intent='visit'
  else if(admission.test(q))state.intent='admission'
  else if(/\b(?:counsell?or|call\s+me|callback|talk\s+to\s+someone)\b|काउंसलर|बात\s*करना/i.test(q))state.intent='counsellor'
  if(fees.test(q))state.topic='fees'
  else if(document.test(q))state.topic='documents'
  else if(visit.test(q))state.topic='visit'
  else if(/\b(?:eligib|age|transport|bus|seat|date|timing|time)\w*\b|उम्र|योग्यता|बस|सीट|तारीख|समय/i.test(q))state.topic='admission-details'
  else if(admission.test(q))state.topic='admission'
 }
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
