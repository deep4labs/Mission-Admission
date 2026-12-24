import {build} from '../apps/api/server.mjs'
import assert from 'node:assert/strict'
const uuid=()=>crypto.randomUUID()
const server=build({STAGING_DB:':memory:'})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
try{
 const url='http://127.0.0.1:'+server.address().port+'/api/'
 const options=await fetch(url+'options')
 const cookie=options.headers.get('set-cookie').split(';')[0],session_id=uuid()
 const {slots}=await options.json()
 async function post(op,data={}){
 const r=await fetch(url+op,{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify({...data,session_id,request_id:uuid()})})
 assert.equal(r.status,200);return r.json()
 }
 const intake={grade:'Class 5',session:'2027–28',language:'hi',intent:'visit',consent:true,parent:'Mira Demo',channel:'none'}
 const {id}=await post('intake',intake)
 const snapshot=async()=>{const r=await post('report');assert.equal(r.leads.length,1);const {session_id,...record}=r.leads[0];return record}
 const initial=await snapshot()
 const again=await post('intake',intake)
 assert.equal(again.duplicate,true);assert.equal(again.id,id)
 await post('handoff',{id,owner:'Anita'})
 await post('book',{id,slot:slots[0]})
 const visit=await snapshot()
 console.log(JSON.stringify({initial,visit}))
}finally{server.close()}
