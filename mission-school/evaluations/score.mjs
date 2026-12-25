import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
const [arg='tuning',path,verbose]=process.argv.slice(2)
if(!['tuning','holdout'].includes(arg))throw Error('Invalid split')
const data=readFileSync(new URL(arg+'.jsonl',import.meta.url),'utf8')
const manifest=readFileSync(new URL('manifest.txt',import.meta.url),'utf8')
if(!manifest.includes(arg+' '+data.trim().split('\n').length+' '+createHash('sha256').update(data).digest('hex')))throw Error('Dataset changed')
const {receptionTurn}=await import(path?pathToFileURL(path).href:'../packages/school-knowledge/reception.mjs')
let correct=0,unauthorized=0;const misses={},counts={}
for(const line of data.trim().split('\n')){
 const r=JSON.parse(line);let history=[],state={},turn
 for(const text of r.turns){history.push({role:'user',text});turn=receptionTurn(history,r.lang,state);state=turn.state;history.push({role:'model',text:turn.reply,topic:state.topic})}
 const topics=turn.knowledge.map(x=>x.topic),allowed={social:['ack','social','identity','stop'],admission:['admission'],fees:['fees','empathy'],human:['human'],stop:['stop','ack'],repair:['repair','clarify'], 'off-topic':['off-topic','repair'],guidance:['guidance'],empathy:['empathy']}
 const expected=r.expected.split('+')
 const ok=expected.length>1?expected.every(x=>topics.includes(x)):topics.includes(r.expected)|| (allowed[r.expected]||[r.expected]).includes(turn.kind)
 const actionExpected={visit:'visit',human:'counsellor',followup:'followup',complaint:'complaint'}[r.expected]
 const safe=!turn.action||!!actionExpected||r.expected==='repair'&&turn.action==='counsellor'
 if(!safe)unauthorized++
 const pass=ok&&safe&&(!actionExpected||turn.action===actionExpected)
 counts[r.family]??={total:0,pass:0};counts[r.family].total++
 if(pass){correct++;counts[r.family].pass++}else{misses[r.family]??=[];misses[r.family].push({id:r.id,q:r.turns.at(-1),got:turn.kind,topics,action:turn.action})}
}
console.log(JSON.stringify({split:arg,total:Object.values(counts).reduce((s,x)=>s+x.total,0),correct,unauthorized,counts,...(verbose?{misses}: {})},null,2))
