// The unpaid API may only receive predefined fictional adult demonstration
// questions. It never receives a free-text history, client state, IDs, or CRM.
import {faqEntries} from '../school-knowledge/knowledge.mjs'
import {normalizeGuardian} from '../school-knowledge/guardian-intent.mjs'
const safe=new Map(faqEntries.flatMap(e=>Object.values(e.questions).map(q=>[normalizeGuardian(q),{question:q,topic:e.topic}])))
const triples={hi:['बिल्कुल। ','ज़रूर। '],hinglish:['Bilkul. ','Zaroor. '],en:['Of course. ','Certainly. ']}
export async function selectSyntheticTone(env,body,turn,fetcher=fetch){
 if(env.APP_ENV!=='staging'||body.allowAI!==true||body.syntheticAdult!==true||!env.GEMINI_API_KEY||!env.GEMINI_MODEL||!turn.knowledge?.length||turn.safetyProtected||turn.state?.contactBlocked||turn.action||turn.kind==='privacy'||turn.kind==='urgent')return null
 const last=normalizeGuardian(body.history.at(-1)?.text)
 const example=safe.get(last)
 if(!example||!turn.knowledge.some(k=>k.topic===example.topic))return null
 const variants=triples[body.language];if(!variants)return null
 try{
  // Model output is interpreted only as one of two choices; no generated school
  // facts, commitments or arbitrary text are shown. A timeout/quota error falls back.
  const response=await fetcher('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(env.GEMINI_MODEL)+':generateContent',{
   method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':env.GEMINI_API_KEY},
   body:JSON.stringify({contents:[{role:'user',parts:[{text:'Fictional adult operator demo. Choose the more natural polite opening for this sample question in '+body.language+'. Reply only 0 or 1. Sample: '+example.question+' Options: 0 '+variants[0]+' 1 '+variants[1]}]}],generationConfig:{temperature:0,maxOutputTokens:8}}),
   signal:AbortSignal.timeout(4500)
  })
  if(!response.ok)return null
  const value=(await response.json()).candidates?.[0]?.content?.parts?.filter(p=>!p.thought).map(p=>p.text||'').join('').trim()
  if(!/^[01]$/.test(value||''))return null
  return {reply:variants[Number(value)]+turn.reply,engine:'Gemini · grounded demo'}
 }catch{return null}
}
