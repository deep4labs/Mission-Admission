import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {build} from '../apps/api/server.mjs'
test('ten exported workflow examples against the demo API without n8n runtime',async t=>{
 const key=crypto.randomUUID(),server=build({AUTOMATION_TOKEN:key})
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close())
 const url='http://127.0.0.1:'+server.address().port
 let id
 for(let i=1;i<=10;i++){
 const n=String(i).padStart(2,'0')
 const wf=JSON.parse(readFileSync(new URL('../n8n/workflows/WF'+n+'.json',import.meta.url)))
 const [start,prep,call,note]=wf.nodes
 assert.equal(wf.active,false)
 assert.equal(wf.connections[start.name].main[0][0].node,prep.name)
 assert.equal(wf.connections[prep.name].main[0][0].node,call.name)
 assert.equal(call.parameters.url,'https://demo.invalid/api/wf/'+n)
 const b=JSON.parse(note.parameters.content.split('\n').at(-1))
 if(b.id)b.id=id
 if(b.slot)b.slot=(await(await fetch(url+'/api/options')).json()).slots[0]
 const result=Function('$input','$execution',prep.parameters.jsCode)({first:()=>({json:{body:b}})},{id:i})
 const r=await fetch(url+'/api/wf/'+n,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(result[0].json)})
 const d=await r.json()
 assert.equal(r.status,200,JSON.stringify(d))
 if(i===1)id=d.id
 if(i===8)assert.equal(d.leads.length,2)
 }
})
