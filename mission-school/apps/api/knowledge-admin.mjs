import {faqEntries,catalogue} from '../../packages/school-knowledge/knowledge.mjs'
import {normalizeGuardian} from '../../packages/school-knowledge/guardian-intent.mjs'
import {ensure} from './flow.mjs'
const languages=['hi','hinglish','en'],topics=new Set(catalogue.map(r=>r.topic))
const base=new Map(faqEntries.map(r=>[r.id,{...r,version:0}]))
const entryId=/^[a-z][a-z0-9-]{1,79}$/
const clean=(str,max)=>typeof str==='string'&&str.trim().length>0&&str.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(str)
const cleanMap=(obj,max)=>Object.fromEntries(languages.map(lang=>{ensure(clean(obj?.[lang],max),'All three languages are required');return [lang,obj[lang].trim()]}))
function validate(input){
 ensure(topics.has(input.topic),'Choose a school topic')
 ensure(clean(input.source,300),'A source reference is required')
 ensure(input.fictional===true,'Use fictional demo content only')
 // Keep contact information, individual records and prompt instructions out
 // of the editable synthetic catalogue.
 const questions=cleanMap(input.questions,240),answers=cleanMap(input.answers,1200)
 ensure(![input.source,...Object.values(questions),...Object.values(answers)].some(x=>/@|(?:\d[ .-]*){7}|ignore (?:all|previous) instructions|system prompt/i.test(x)),'Do not enter personal information or prompt instructions')
 return {topic:input.topic,source:input.source.trim(),questions,answers,fictional:true}
}
export function knowledgeAdmin(pg){
 let local=new Map(),localHistory=[],cache=null
 const overrides=async()=>pg?pg.knowledgeList():[...local.values()]
 async function list(){return [...new Map([...base,...(await overrides()).map(r=>[r.id,r])]).values()].sort((a,b)=>a.topic.localeCompare(b.topic)||a.id.localeCompare(b.id))}
 function next(current,action,input){
  ensure(entryId.test(input.id||''),'Invalid FAQ ID')
  ensure(Number.isInteger(input.version)&&input.version===(current?.version||0),'FAQ changed; reload it',409)
  if(action==='edit')return {...validate(input),id:input.id,version:input.version+1,approval:'pending-approval'}
  ensure(current,'FAQ unavailable',404)
  if(action==='approve'){
   ensure(current.version>0&&current.approval==='pending-approval','Save a pending revision before approving',409)
   ensure(input.confirm===true&&current.fictional===true&&!/^pending[: -]/i.test(current.source),'Explicit synthetic review and verified source reference required')
   return {...current,version:current.version+1,approval:'demo-approved'}
  }
  ensure(action==='disable','Unknown knowledge operation',404)
  return {...current,version:current.version+1,approval:'disabled'}
 }
 return {
  list,
  history:async id=>{ensure(entryId.test(id||''),'Invalid FAQ ID');return pg?pg.knowledgeHistory(id):localHistory.filter(x=>x.id===id)},
  async change(action,input){
   const id=input.id;ensure(entryId.test(id||''),'Invalid FAQ ID')
   let result
   if(pg)result=await pg.knowledgeChange(id,action,current=>next(current||base.get(id),action,input))
   else{result=next(local.get(id)||base.get(id),action,input);local.set(id,result);localHistory.push({id,version:result.version,action,snapshot:result,occurred_at:new Date().toISOString()})}
   cache=null;return result
  },
  // No draft contents are used in a response. On a known disabled question or
  // a changed pending revision, withhold the original instead of silently
  // falling back to a superseded fact. Default catalogue stays local.
  async resolve(turn,history,language){
   if(turn.safetyProtected||turn.state?.contactBlocked||turn.action||['privacy','urgent','stop','social','human','clarify','complaint','followup'].includes(turn.kind))return turn
   const query=normalizeGuardian(history.at(-1)?.text)
   let rows
   try{if(!cache||cache.until<Date.now())cache={until:Date.now()+30000,rows:await overrides()};rows=cache.rows}catch{return turn}
   const qs=Object.values(base.get(turn.knowledge?.[0]?.faqId)?.questions||{}).map(normalizeGuardian)
   const matched=rows.filter(row=>Object.values(row.questions||{}).map(normalizeGuardian).includes(query)||qs.includes(query)&&row.id===turn.knowledge?.[0]?.faqId)
   if(matched.length!==1)return turn
   const row=matched[0],approved=row.approval==='demo-approved'
   const safe={hi:'इस सवाल की जानकारी अभी स्वीकृत नहीं है। स्कूल कार्यालय से पुष्टि करें।',hinglish:'Is sawal ki jaankari abhi approved nahi hai. School office se confirm karein.',en:'This information is not currently approved. Confirm with the school office.'}
   return {...turn,adminKnowledge:true,kind:row.topic,reply:approved?row.answers[language]:safe[language],knowledge:[{topic:row.topic,faqId:row.id,approval:row.approval,source:approved?row.source:'pending: staff review'}],state:{...turn.state,topic:row.topic}}
  }
 }
}
