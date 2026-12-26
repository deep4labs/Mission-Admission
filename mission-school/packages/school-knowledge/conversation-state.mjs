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
const childIndex=q=>{
 const slots=[
  /\b(?:first (?:child|kid|one)|older (?:one|child|son|daughter|(?=class|grade))|older (?=class|grade)|elder|bada|badi|pehla bachcha|first (?=is|in|class|grade|should|needs|was|not))\b|पहला बच्च|पहले वाली|बड़[ाीे] (?:बच्च|बेट|वाल)/u,
  /\b(?:second (?:child|kid|one)|younger (?:one|child|son|daughter)|younger|dusra bachcha|doosra bachcha|chhota|chhoti|second (?=is|in|class|grade|should|needs|was|not))\b|दूसर[ाेी] बच्च|छोट[ाीे] (?:बच्च|बेट|वाल)|दूसरी वाली|दूसरे वाल/u,
  /\b(?:third (?:child|kid|one)|third (?=is|in|class|grade|should|needs|was|not)|teesra bachcha)\b|तीसर[ाेी] बच्च|तीसरे वाल|तीसरी वाली/u,
  /\b(?:fourth (?:child|kid|one)|fourth (?=is|in|class|grade|should|needs|was|not)|chautha bachcha)\b|चौथ[ाेी] बच्च|चौथे वाल|चौथी वाली/u
 ];const i=slots.findIndex(re=>re.test(q));return i<0?null:i
}
const both=/\b(?:two children|two kids|both children|both kids|do bachche|do bachchon|do bacche|dono bachche)\b|दो बच्च|दोनों बच्च|एक बेटा.*एक बेटी/u
const childCount=q=>/\b(?:four children|four kids|4 children|4 kids|char bachche)\b|चार बच्च/u.test(q)?4:/\b(?:three children|three kids|3 children|3 kids|teen bachche)\b|तीन बच्च/u.test(q)?3:both.test(q)?2:0
const uncertain=/\b(?:not sure|unsure|haven t decided|not decided|maybe class|might be class|could be class|don t know (?:yet|which class|which year|the class))\b|पक्का नहीं|तय नहीं|शायद कक्षा|class decide nahi/u
// A new versioned state is a bounded projection of previous turns. Do not
// replay an overlapping rolling transcript on top of it: that can reassign an
// old class to the wrong child after the transcript drops its early turns.
const childSlot=c=>({grade:validGrade(c?.grade),academicYear:validYear(c?.academicYear)})


export function deriveConversationState(history=[],language='hi',prior={}){
 const turns=history.filter(t=>t&&['user','model'].includes(t.role)&&typeof t.text==='string')
 const users=turns.filter(t=>t.role==='user')
 const last=norm(users.at(-1)?.text)
 prior=prior&&typeof prior==='object'&&!Array.isArray(prior)?prior:{}
 const state={version:2,grade:validGrade(prior.grade),academicYear:validYear(prior.academicYear),intent:['admission','visit','counsellor','information'].includes(prior.intent)?prior.intent:null,topic:validTopic(prior.topic),language:['hi','hinglish','en'].includes(language)?language:'hi',
  children:[{grade:null,academicYear:null}],activeChild:0,corrected:[],known:{},answeredTopics:[],pending:null,informationOnly:prior.informationOnly===true,consent:{externalAI:false,storage:false},handoff:'none'}
 // Replay only bounded, non-personal class/session slots; no names or transcripts in the returned state.
 const oldChildren=Array.isArray(prior.children)?prior.children.slice(0,4).map(childSlot):[]
 if(prior.version===2&&oldChildren.length){state.children=oldChildren;state.activeChild=Number.isInteger(prior.activeChild)&&prior.activeChild>=0&&prior.activeChild<oldChildren.length?prior.activeChild:0;Object.assign(state,state.children[state.activeChild])}
 else if(state.grade||state.academicYear)state.children[0]={grade:state.grade,academicYear:state.academicYear}
 const changeChild=(index)=>{if(index===null)return;while(state.children.length<=index)state.children.push({grade:null,academicYear:null});state.activeChild=index;state.grade=state.children[index].grade;state.academicYear=state.children[index].academicYear}

 const newTurns=prior.version===2&&oldChildren.length?users.slice(-1):users
 let assignedChildren=[]
 for(const t of newTurns){
  const whole=norm(t.text),count=childCount(whole)
  if(count>state.children.length){while(state.children.length<count)state.children.push({grade:null,academicYear:null});if(count>=2){state.activeChild=0;Object.assign(state,state.children[0]);state.intent=state.intent||'admission'}}
  // A conjunction between explicit children denotes separate assignments; a
  // conjunction between topics does not. Each child receives its own class.
  const parts=whole.split(/\s+(?:and|aur|और|तथा|एवं)\s+/u)
  const explicit=parts.filter(x=>childIndex(x)!==null)
  const clauses=explicit.length>=2?explicit:[whole]
  for(const q of clauses){
  const selected=prior.pending==='child'&&/^(?:first|second|third|fourth|1|2|3|4|पहला|पहली|दूसरा|दूसरी|तीसरा|तीसरी|चौथा|चौथी)$/.test(q)?({'first':0,'second':1,'third':2,'fourth':3,'1':0,'2':1,'3':2,'4':3,'पहला':0,'पहली':0,'दूसरा':1,'दूसरी':1,'तीसरा':2,'तीसरी':2,'चौथा':3,'चौथी':3})[q]:null
  const pendingGrade=typeof prior.pending==='string'?/^grade:([0-3])$/.exec(prior.pending):null
  const shortGrade=/^(?:(?:class|grade|कक्षा|क्लास) )?(?:[1-8]|[1-8](?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|one|two|three|four|five|six|seven|eight|nursery|kg|पहली|दूसरी|तीसरी|चौथी|पाँचवीं|पांचवीं|छठी|सातवीं|आठवीं|नर्सरी|केजी)(?: में| me| mein)?$/u.test(q)
  const explicitIndex=childIndex(q)
  const index=selected!==null&&selected<state.children.length?selected:explicitIndex!==null?explicitIndex:pendingGrade&&shortGrade&&Number(pendingGrade[1])<state.children.length?Number(pendingGrade[1]):null;changeChild(index)
  const previousGrade=state.grade,previousYear=state.academicYear
  const tentative=uncertain.test(q)
  let grade=null
  let latest=-1
  for(const [re,fn] of patterns){for(const m of q.matchAll(new RegExp(re.source,'gi'))){if(!/(?:\b(?:not|except|rather than|instead of)\s*)$/u.test(q.slice(0,m.index).trimEnd()+' ')&&m.index>=latest){grade=fn(m);latest=m.index}}}
  const roman=q.match(/\bclass\s*(i{1,3}|iv|v|vi{0,2})\b/i)
  if(!grade&&roman)grade=gradeAliases[roman[1].toLowerCase()]||null
  if(!grade){const ordinal=q.match(/\b(?:class|grade|kaksha)\s*(\d{1,2})(?:st|nd|rd|th)\b|\b(\d{1,2})(?:st|nd|rd|th)\s*(?:class|grade)\b/i);if(ordinal)grade=Number(ordinal[1]||ordinal[2])}
  if(!grade&&(state.intent==='admission'||state.intent==='visit')&&/^[1-8]$/.test(q))grade=Number(q)
  if(!grade&&selected===null&&!/\bnot (?:class|grade)\b|कक्षा.+नहीं|नहीं कक्षा/u.test(q))grade=numberedGrade(q,state.intent==='admission'||state.intent==='visit'||index!==null,index)
  if(selected!==null)grade=null
  if(grade&&state.grade&&state.grade!=='Class '+grade&&/नहीं|गलत|मतलब|nahi|actually|instead|sorry|i mean|not class|rather|correction/.test(q)&&!tentative)state.corrected.push('grade')
  if(grade&&grade>=1&&grade<=8)state.grade='Class '+grade
  else if(grade&&grade>8)state.grade=null
  else if(/\bnursery\b|नर्सरी/i.test(q))state.grade='Nursery'
  else if(/\b(?:kg|kindergarten)\b|केजी|किंडरगार्टन/i.test(q))state.grade='KG'
  const ym=yearMatch(q)
  if(ym){const start=Number(ym[1]);state.academicYear=start+'–'+String(start+1).slice(-2);if(!tentative&&state.children.length>1&&/\b(?:both|all) (?:children|kids|of them|for)|दोनों (?:बच्च|के लिए|का सत्र)|dono ke liye/u.test(q))for(const child of state.children)child.academicYear=state.academicYear}
  if(tentative){state.grade=previousGrade;state.academicYear=previousYear}
  state.children[state.activeChild]={grade:state.grade,academicYear:state.academicYear}
  if(index!==null&&state.grade&&(grade||/nursery|kindergarten|\bkg\b|नर्सरी|केजी/.test(q)))assignedChildren.push(state.activeChild)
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
 return {state,clarification,action,previousRepairs:Math.min(3,Math.max(0,Number.isInteger(prior?.dialogue?.repairAttempts)?prior.dialogue.repairAttempts:0)),assignedChildren:[...new Set(assignedChildren)],sessionValid:!!(state.academicYear&&available),sessionPast:past,sessionUnavailable:unavailable,lastMessage:last}
}
