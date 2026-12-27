import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {build} from '../apps/api/server.mjs'
test('isolated SQLite CRM round trip, recovery, restart, booking and deletion',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'mission-')),path=join(dir,'stage.sqlite')
 let server,url
 const adminToken=crypto.randomUUID()
 async function start(){
 server=build({STAGING_DB:path,ADMIN_TOKEN:adminToken})
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 url='http://127.0.0.1:'+server.address().port
 }
 const stop=()=>new Promise(r=>server.close(r))
 await start()
 const sql=new DatabaseSync(path)
 t.after(async()=>{sql.close();await stop();rmSync(dir,{recursive:true})})
 async function open(){const r=await fetch(url+'/api/options');return [r.headers.get('set-cookie').split(';')[0],await r.json()]}
 const [one,config]=await open(),[two]=await open()
 const uuid=()=>crypto.randomUUID(),session_id=uuid()
 async function post(op,b={},cookie=one){
 const r=await fetch(url+'/api/'+op,{method:'POST',headers:{cookie,'Content-Type':'application/json',Authorization:'Bearer '+adminToken},body:JSON.stringify({session_id,request_id:uuid(),...b})})
 assert.equal(r.status,200);return r.json()
 }
 const {id}=await post('intake',{parent:'Mira Demo',grade:'Class 5',intent:'visit',session:'2027–28',language:'hi',consent:true,channel:'email',fail:true})
 const count=()=>sql.prepare('select count(*) as n from admission_leads').get().n
 assert.equal(count(),0)
 assert.equal((await post('retry')).count,1)
 assert.equal(count(),1)
 assert.equal((await post('report',{},two)).leads.length,0)
 await post('book',{id,slot:config.slots[0]})
 await post('advance',{id,stage:'Contacted'})
 assert.equal(sql.prepare('select status from admission_leads').get().status,'Contacted')
 assert.equal(sql.prepare('select slot from appointments').get().slot,config.slots[0])
 await stop();await start()
 assert.equal((await post('report')).crmRows,1)
 await post('optout',{id})
 assert.equal((await post('simulate')).count,0)
 await post('erase',{id})
 assert.equal(count(),0)
 assert.equal(sql.prepare('select count(*) n from appointments').get().n,0)
})
