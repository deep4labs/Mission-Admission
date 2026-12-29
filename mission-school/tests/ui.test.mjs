import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
test('timeout receipt is explicit and visit cannot silently bypass failed intake',async()=>{
 const html=readFileSync(new URL('../apps/web/index.html',import.meta.url),'utf8')
 const elements=Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(([,id])=>[id,{
 children:[],value:'',replaceChildren(...items){this.options=items},append(){},querySelector(){return {}}
 }]))
 const calls=[]
 async function fetch(url,config){
 calls.push(url)
 if(config)assert.equal(JSON.parse(config.body).fail,true)
 return {ok:true,json:async()=>config?{id:crypto.randomUUID(),duplicate:false}:{families:[],grades:[],sessions:[],slots:[]}}
 }
 runInNewContext(readFileSync(new URL('../apps/web/app.js',import.meta.url),'utf8'),{crypto,fetch,sessionStorage:{},localStorage:{removeItem(){}},Option:class{},document:{getElementById:k=>elements[k],createElement:()=>({})}})
 await new Promise(resolve=>setImmediate(resolve))
 elements.intent.value='visit'
 elements.fail.checked=elements.consent.checked=true
 await elements.lead.onsubmit()
 assert.deepEqual(calls,['/api/options','/api/intake'])
 assert.match(elements.receipt.textContent,/CRM sync pending/)
})
