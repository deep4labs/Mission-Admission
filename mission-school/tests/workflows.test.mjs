import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import http from 'node:http'
import {build} from '../apps/api/server.mjs'
import {staging} from '../packages/crm-adapter/staging.mjs'
test('ten exported workflow examples against the demo API without n8n runtime',async t=>{
 const key=crypto.randomUUID(),server=build({AUTOMATION_TOKEN:key})
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close())
 const url='http://127.0.0.1:'+server.address().port
 let id,missed
 for(let i=1;i<=10;i++){
 const n=String(i).padStart(2,'0')
 const wf=JSON.parse(readFileSync(new URL('../n8n/workflows/WF'+n+'.json',import.meta.url)))
 const [start,prep,call,note]=wf.nodes
 assert.equal(wf.active,false)
 assert.equal(wf.connections[start.name].main[0][0].node,prep.name)
 assert.equal(wf.connections[prep.name].main[0][0].node,call.name)
 assert.equal(call.parameters.url,'https://demo.invalid/api/wf/'+n)
 assert.equal(call.parameters.options.timeout,120000)
 assert.equal(call.retryOnFail,true)
 assert.equal(call.maxTries,2)
 assert.equal(call.waitBetweenTries,2000)
 assert.equal(wf.settings.saveDataSuccessExecution,'none')
 assert.equal(wf.settings.saveDataErrorExecution,'none')
 assert.equal(wf.settings.saveManualExecutions,false)
 assert.equal(wf.nodes.some(node=>node.credentials),false)
 const b=JSON.parse(note.parameters.content.split('\n').at(-1))
 if(b.id)b.id=id
 if(b.slot)b.slot=(await(await fetch(url+'/api/options')).json()).slots[0]
 // WF07 should actually recover a failed synthetic CRM write, not simply
 // return HTTP 200 on an empty error queue.
 if(i===6)b.fail=true
 const result=Function('$input','$execution',prep.parameters.jsCode)({first:()=>({json:{body:b}})},{id:i})
 const r=await fetch(url+'/api/wf/'+n,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(result[0].json)})
 const d=await r.json()
 assert.equal(r.status,200,JSON.stringify(d))
 if(i===1){assert.equal(d.duplicate,false);id=d.id;assert.ok(id)}
 if(i===2){assert.equal(d.grade,'Class 5');assert.ok(d.reply)}
 if(i===3)assert.equal(d.count,0)
 if(i===4)assert.equal(d.id,id)
 if(i===5){assert.equal(d.id,id);assert.equal(d.slot,b.slot)}
 if(i===6){missed=d.id;assert.notEqual(missed,id)}
 if(i===7)assert.equal(d.count,1)
 if(i===8){
  assert.equal(d.leads.length,2)
  assert.equal(d.leads.find(lead=>lead.id===id).assigned_counsellor,'Anita')
  assert.equal(d.leads.find(lead=>lead.id===missed).source,'Missed call')
  assert.equal(d.errors.length,0)
  assert.equal(d.crmRows,2)
 }
 if(i===9)assert.equal(d.id,id)
 if(i===10)assert.equal(d.count,0)
 }
 const response=await fetch(url+'/api/wf/08',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:'{}'})
 const lead=(await response.json()).leads.find(l=>l.id===id)
 assert.equal(lead.preferred_contact_channel,'none')
 assert.equal(lead.next_followup_at,null)
})

test('WF01 transport reset after committed intake: retry the original request and independently read one durable record',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'wf01-network-')),path=join(dir,'crm.sqlite')
 const key=crypto.randomUUID(),server=build({APP_ENV:'staging',STAGING_DB:path,AUTOMATION_TOKEN:key})
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const origin='http://127.0.0.1:'+server.address().port
 let attempts=0,committed
 // A real local TCP connection is reset *after* the API has committed; this
 // reproduces the ambiguous result that a transport retry must handle.
 const proxy=http.createServer(async(req,res)=>{
  try{
   const chunks=[]
   for await(const chunk of req)chunks.push(chunk)
   const response=await fetch(origin+'/api/wf/01',{method:'POST',headers:{Authorization:req.headers.authorization,'Content-Type':'application/json'},body:Buffer.concat(chunks)})
   const body=await response.text()
   if(++attempts===1){committed=JSON.parse(body);req.socket.destroy();return}
   res.writeHead(response.status,{'content-type':'application/json'});res.end(body)
  }catch{req.socket.destroy()}
 })
 await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve))
 t.after(async()=>{
  await Promise.all([server,proxy].map(s=>new Promise(resolve=>s.close(resolve))))
  rmSync(dir,{recursive:true,force:true})
 })
 const wf=JSON.parse(readFileSync(new URL('../n8n/workflows/WF01.json',import.meta.url)))
 const [,,call,note]=wf.nodes
 const fixture={...JSON.parse(note.parameters.content.split('\n').at(-1)),session_id:crypto.randomUUID(),request_id:crypto.randomUUID(),channel:'none'}
 const prepared=Function('$input','$execution',wf.nodes[1].parameters.jsCode)({first:()=>({json:{body:fixture}})},{id:1})[0].json
 const body=JSON.stringify(prepared)
 const send=()=>fetch('http://127.0.0.1:'+proxy.address().port,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body,signal:AbortSignal.timeout(call.parameters.options.timeout)})
 await assert.rejects(send(),/fetch failed/)
 assert.equal(committed.duplicate,false)
 const response=await send()
 assert.equal(response.status,200)
 assert.deepEqual(await response.json(),committed)
 assert.equal(attempts,call.maxTries)
 const store=staging(path)
 try{
  const readback=store.read('automation')
  assert.equal(readback.leads.length,1)
  assert.equal(readback.leads[0].id,committed.id)
  assert.equal(readback.leads[0].session_id,fixture.session_id)
  assert.equal(readback.leads[0].preferred_contact_channel,'none')
  assert.ok(readback.mirror[committed.id])
 }finally{store.close()}
})
