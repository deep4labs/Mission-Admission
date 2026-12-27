import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {build} from '../apps/api/server.mjs'
const staff=['report','assign','advance','retry','reconcile','due','retention','simulate','schedule-followup','resolve-complaint','escalations-assign','escalations-accept','escalations-resolve','escalations-note','escalations-priority','counsellor-availability']
test('persistent workspace cookie is not staff authentication; all privileged APIs fail closed',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'staff-auth-'))
 const token=randomUUID(),knowledge=randomUUID(),automation=randomUUID()
 const server=build({APP_ENV:'staging',STAGING_DB:join(dir,'demo.sqlite'),ADMIN_TOKEN:token,KNOWLEDGE_ADMIN_TOKEN:knowledge,AUTOMATION_TOKEN:automation})
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 t.after(async()=>{await new Promise(r=>server.close(r));rmSync(dir,{recursive:true,force:true})})
 const base='http://127.0.0.1:'+server.address().port
 const options=await fetch(base+'/api/options'),cookie=options.headers.get('set-cookie').split(';')[0]
 const post=(op,auth,ck=cookie,body={})=>fetch(base+'/api/'+op,{method:'POST',headers:{'Content-Type':'application/json',...(ck?{Cookie:ck}:{}),...(auth?{Authorization:'Bearer '+auth}:{})},body:JSON.stringify(body)})
 for(const op of [...staff,'knowledge/list','knowledge/history','knowledge/edit','knowledge/approve','knowledge/disable','wf/08']){
  const r=await post(op);assert.equal(r.status,401,op);assert.deepEqual(Object.keys(await r.json()),['error'])
 }
 for(const wrong of [randomUUID(),knowledge,automation]) assert.equal((await post('report',wrong)).status,401)
 assert.equal((await post('report',token,'')).status,401)
 const valid=await post('report',token);assert.equal(valid.status,200);assert.deepEqual((await valid.json()).leads,[])
 assert.equal((await post('knowledge/list',token)).status,401)
 assert.equal((await post('knowledge/list',knowledge)).status,200)
 assert.equal((await post('wf/08',token)).status,401)
 assert.equal((await post('wf/08',automation)).status,200)
 const chat=await post('chat',null,cookie,{session_id:randomUUID(),language:'en',history:[{role:'user',text:'How are you?'}]});assert.equal(chat.status,200)
})
test('missing staff token never grants report access',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'staff-auth-missing-')),server=build({STAGING_DB:join(dir,'demo.sqlite')})
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(async()=>{await new Promise(r=>server.close(r));rmSync(dir,{recursive:true,force:true})})
 const base='http://127.0.0.1:'+server.address().port,cookie=(await fetch(base+'/api/options')).headers.get('set-cookie').split(';')[0]
 assert.equal((await fetch(base+'/api/report',{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:'{}'})).status,401)
})
