import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from '../apps/api/server.mjs'
import {knowledgeAdmin} from '../apps/api/knowledge-admin.mjs'
import {performanceCounters} from '../apps/api/performance.mjs'
import {calculateROI} from '../apps/web/roi.js'
import {apply,initial} from '../apps/api/flow.mjs'
import {receptionTurn} from '../packages/school-knowledge/reception.mjs'
import {randomUUID} from 'node:crypto'
const token=randomUUID(),fixture={id:'sandbox-transport-example',topic:'transport',source:'Synthetic test fixture V1',fictional:true,questions:{hi:'नमूना बस परीक्षण',hinglish:'sample gaadi check',en:'synthetic shuttle test'},answers:{hi:'यह केवल काल्पनिक परीक्षण है।',hinglish:'Yeh fictional test hai.',en:'This is a fictional test.'}}
test('FAQ admin requires separate authorization and does not expose drafts',async t=>{
 const server=build({KNOWLEDGE_ADMIN_TOKEN:token,AUTOMATION_TOKEN:randomUUID()})
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close())
 const url='http://127.0.0.1:'+server.address().port
 const post=async(op,b={},auth=token)=>{const r=await fetch(url+'/api/'+op,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+auth},body:JSON.stringify(b)});return [r.status,await r.json()]}
 assert.equal((await post('knowledge/list',{},'bad'))[0],401)
 assert.equal((await post('knowledge/list'))[1].entries.length,210)
 assert.equal((await post('knowledge/edit',{...fixture,fictional:false,version:0}))[0],400)
 let [status,d]=await post('knowledge/edit',{...fixture,version:0});assert.equal(status,200);assert.equal(d.entry.approval,'pending-approval')
 const ask=()=>post('chat',{session_id:randomUUID(),history:[{role:'user',text:fixture.questions.en}],language:'en'})
 assert.notEqual((await ask())[1].reply,fixture.answers.en)
 assert.equal((await post('knowledge/approve',{id:fixture.id,version:1,confirm:false}))[0],400)
 assert.equal((await post('knowledge/approve',{id:fixture.id,version:1,confirm:true}))[0],200)
 assert.equal((await ask())[1].reply,fixture.answers.en)
 assert.equal((await post('knowledge/edit',{...fixture,version:1}))[0],409)
 assert.equal((await post('knowledge/disable',{id:fixture.id,version:2}))[0],200)
 assert.notEqual((await ask())[1].reply,fixture.answers.en)
 assert.deepEqual((await post('knowledge/history',{id:fixture.id}))[1].history.map(x=>x.action),['edit','approve','disable'])
})
test('editing an approved FAQ revokes approval and source is required',async()=>{
 const k=knowledgeAdmin()
 let e=await k.change('edit',{...fixture,version:0});await k.change('approve',{id:e.id,version:1,confirm:true})
 e=await k.change('edit',{...fixture,version:2});assert.equal(e.approval,'pending-approval')
 await assert.rejects(k.change('edit',{...fixture,version:3,source:''}),/source/i)
 const reply=await k.resolve(receptionTurn([{role:'user',text:fixture.questions.en}],'en'),[{role:'user',text:fixture.questions.en}],'en')
 assert.notEqual(reply.reply,fixture.answers.en)
})
const b={session_id:randomUUID(),parent:'Mira Demo',grade:'Class 5',session:'2027–28',language:'hi',consent:true,channel:'email',intent:'complaint',complaintCategory:'fees'}
test('scheduled synthetic followup processed once; complaint resolution and opt-out suppress reminders',()=>{
 const db=initial(),time=Date.now(),{id}=apply(db,'intake',b,time)
 apply(db,'schedule-followup',{id,at:new Date(time+60000).toISOString()},time)
 assert.equal(apply(db,'due',{},time+60000).count,1)
 assert.equal(apply(db,'due',{},time+60000).count,0)
 assert.equal(db.leads[0].last,new Date(time+60000).toISOString())
 apply(db,'resolve-complaint',{id,status:'reviewing'},time+60000)
 apply(db,'resolve-complaint',{id,status:'resolved'},time+60000)
 assert.equal(db.leads[0].complaint_status,'resolved')
 apply(db,'optout',{id,session_id:b.session_id},time+60000)
 assert.throws(()=>apply(db,'schedule-followup',{id,at:new Date(time+86400000).toISOString()},time+60000),/consent/)
 assert.equal(apply(db,'due',{},time+3*86400000).count,0)
})
test('schedule never extends retention',()=>{
 const db=initial(),time=Date.now(),{id}=apply(db,'intake',b,time)
 assert.throws(()=>apply(db,'schedule-followup',{id,at:new Date(time+30*86400000).toISOString()},time),/retention/)
})
test('performance scope isolation, counts and erasure without storing transcript',()=>{
 let now=Date.now();const metrics=performanceCounters({clock:()=>now}),db=initial()
 const turn={kind:'repair',knowledge:[{topic:'fees',approval:'pending-approval'}]}
 const history=[{role:'user',text:'sample question'},{role:'model',text:'response'},{role:'user',text:'sample question'}]
 metrics.record('school-a','session-a',turn,history,45);metrics.record('school-a','session-a',turn,history,55)
 const result=metrics.view('school-a',db)
 assert.equal(result.conversations,1);assert.equal(result.turns,2);assert.equal(result.unanswered,2);assert.equal(result.repeated,2);assert.equal(result.averageLatencyMs,50);assert.equal(result.gapTopics.fees,2)
 assert.equal(metrics.view('school-b',db).turns,0);assert.ok(!JSON.stringify(result).includes('sample question'))
 metrics.erase('school-a','session-a');assert.equal(metrics.view('school-a',db).turns,0)
 metrics.record('school-a','session-b',turn,history,20);now+=24*3600000;assert.equal(metrics.view('school-a',db).turns,0)
})
test('ROI excludes salary from net financial benefit and handles zero cost',()=>{
 const input={enquiries:200,missed:15,recovery:50,duration:8,salary:20000,workHours:176,conversion:10,fee:40000,margin:35,cost:1000,setup:0,capacity:20},r=calculateROI(input)
 assert.equal(r.recovered,15);assert.equal(r.additional,1.5);assert.equal(r.annualRevenue,60000);assert.equal(r.annualContribution,21000)
 assert.equal(r.monthlyContribution,1750);assert.equal(r.netMonthly,750);assert.equal(r.roi,75)
 assert.ok(r.staffCapacityValue>0)
 assert.equal(calculateROI({...input,cost:0}).roi,null)
 assert.equal(calculateROI({...input,enquiries:0}).netMonthly,-1000)
 assert.throws(()=>calculateROI({...input,missed:101}),/Invalid/)
})
test('cost empathy and multi-question recognition does not create an intake',()=>{
 const turn=receptionTurn([{role:'user',text:'हमारे घर का बजट कम है'}],'hi')
 assert.equal(turn.kind,'empathy');assert.equal(turn.action,null);assert.match(turn.reply,/लिखित/)
 const two=receptionTurn([{role:'user',text:'फीस कितनी सै अर बस भी आवे सै'}],'hi');assert.deepEqual(two.knowledge.map(k=>k.topic).sort(),['fees','transport'])
})
