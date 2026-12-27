import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {mkdtemp,rm,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {build} from '../apps/api/server.mjs'
test('isolated HTTP security audit',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'mission-security-'))
 const token=()=>randomBytes(32).toString('hex')
 const admin=token(),knowledge=token(),automation=token(),wrong=token()
 const server=build({APP_ENV:'test',STAGING_DB:join(dir,'audit.sqlite'),ADMIN_TOKEN:admin,KNOWLEDGE_ADMIN_TOKEN:knowledge,AUTOMATION_TOKEN:automation})
 t.after(async()=>{await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true})})
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const base='http://127.0.0.1:'+server.address().port
 async function workspace(){const r=await fetch(base+'/api/options');assert.equal(r.status,200);const c=r.headers.get('set-cookie');assert.ok(c);return c.split(';')[0]}
 const a=await workspace(),b=await workspace(),sa=randomUUID(),sb=randomUUID()
 assert.ok(a!==b)
 async function post(route,cookie,credential,body={}){return fetch(base+'/api/'+route,{method:'POST',headers:{'content-type':'application/json',...(cookie?{cookie}:{}),...(credential?{authorization:'Bearer '+credential}:{})},body:JSON.stringify(body)})}
 const staff=['report','assign','advance','retry','reconcile','due','retention','simulate','schedule-followup','resolve-complaint','escalations-assign','escalations-accept','escalations-resolve','escalations-note','escalations-priority','counsellor-availability']
 const kn=['knowledge/list','knowledge/history','knowledge/edit','knowledge/approve','knowledge/disable']
 const jobs=Array.from({length:10},(_,i)=>'wf/'+String(i+1).padStart(2,'0'))
 const source=await readFile(new URL('../apps/api/server.mjs',import.meta.url),'utf8')
 assert.deepEqual([...source.match(/const staff=\[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map(x=>x[1]),staff)
 assert.deepEqual([...source.match(/const knowledgeOp=.*?\[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map(x=>x[1]),kn)
 assert.equal([...source.match(/const jobs=\[([^\]]+)\]/)[1].matchAll(/'([^']*)'/g)].length-1,jobs.length)
 for(const route of [...staff,...kn,...jobs]) await t.test(route+' rejects missing and wrong credentials',async()=>{
  for(const credential of [undefined,wrong]){const r=await post(route,a,credential);assert.ok([401,403].includes(r.status),'unexpected HTTP '+r.status)}
 })
 await t.test('valid tokens succeed',async()=>{
  for(const [route,key] of [['report',admin],['knowledge/list',knowledge],['wf/09',automation]]){const r=await post(route,a,key);assert.equal(r.status,200,route)}
 })
 const fixture={parent:'Mira Demo',grade:'Class 5',session:'2027–28',language:'en',channel:'none',intent:'enquiry',consent:true}
 let id
 await t.test('seed fictional B record',async()=>{const r=await post('intake',b,undefined,{...fixture,session_id:sb,request_id:randomUUID()});assert.equal(r.status,200);id=(await r.json()).id;assert.ok(id)})
 await t.test('A cannot read B via report',async()=>{assert.ok(id);const r=await post('report',a,admin);assert.equal(r.status,200);assert.ok(!(await r.json()).leads.some(x=>x.id===id));const denied=await post('report',a);assert.ok([401,403].includes(denied.status))})
 await t.test('A cannot update or erase B',async()=>{assert.ok(id);for(const [cookie,session_id] of [[a,sa],[a,sb],[b,sa]]){const r=await post('update',cookie,undefined,{...fixture,grade:'Class 6',id,session_id,request_id:randomUUID()});assert.ok([401,403,404].includes(r.status),'unexpected HTTP '+r.status)}const erase=await post('erase',a,undefined,{session_id:sb,request_id:randomUUID()});assert.equal(erase.status,200);assert.equal((await erase.json()).removed,0);const r=await post('report',b,admin);assert.equal(r.status,200);const lead=(await r.json()).leads.find(x=>x.id===id);assert.ok(lead);assert.equal(lead.grade_interest,'Class 5')})
 await t.test('unauthenticated staff HTML contains no seeded CRM record',async()=>{assert.ok(id);const r=await fetch(base+'/staff',{headers:{cookie:b}});assert.equal(r.status,200);const html=await r.text();assert.ok(!html.includes(id));assert.ok(!html.includes('family0@example.invalid'));assert.match(html,/<tbody[^>]*id=["']records["'][^>]*>\s*<\/tbody>/i);const api=await post('report',b);assert.ok([401,403].includes(api.status))})
})
