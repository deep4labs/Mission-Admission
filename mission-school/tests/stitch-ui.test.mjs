import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
test('Stitch screens retain reception, booking, staff navigation and explicit AI opt-in',async()=>{
 const html=fs.readFileSync('apps/web/index.html','utf8'),source=fs.readFileSync('apps/web/app.js','utf8')
 const dom=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],{id:m[1],checked:false,value:'',hidden:false,children:[],options:[],textContent:'',attrs:{},classList:{toggle(){}},replaceChildren(...args){this.children=args;this.options=args},append(...args){this.children.push(...args)},setAttribute(k,v){this.attrs[k]=v},scrollIntoView(){},focus(){},reset(){},click(){return this.onclick?.({preventDefault(){}})},querySelector(){return {textContent:''}}}]))
 for(const id of ['booking','admin','dashboard','times'])dom.get(id).hidden=true
 dom.get('language').value='hi';dom.get('intent').value='enquiry'
 const states=['ready','listening','thinking','speaking'].map(s=>({dataset:{voice:s},classList:{toggle(){}}})),brand={},footer={},requests=[]
 const mk=()=>({textContent:'',children:[],append(...args){this.children.push(...args)}})
 let mode='fees'
 const options={aiReady:true,sandbox:true,slots:['2027-01-10T05:00:00Z'],families:['Mira Demo'],grades:['Class 5'],sessions:['2027–28'],stages:['New','Qualified']}
 const ctx={console,crypto:{randomUUID:()=>String(Math.random())},localStorage:{removeItem(k){delete this[k]}},sessionStorage:{},window:{scrollTo(){},speechSynthesis:{cancel(){}}},document:{getElementById:id=>dom.get(id),querySelector:s=>s==='.brand'?brand:footer,querySelectorAll:()=>states,createElement:mk},Option:function(t,v){this.textContent=t;this.value=v},fetch:async(url,opt)=>{requests.push({url,body:opt?.body?JSON.parse(opt.body):null});return{ok:true,json:async()=>url.endsWith('/options')?options:url.endsWith('/chat')?{reply:'ठीक है',engine:'demo',state:{grade:'Class 5'},grade:'Class 5',...(mode==='visit'?{action:'visit'}:{})}:{} }}}
 vm.createContext(ctx);vm.runInContext(source,ctx);await new Promise(r=>setImmediate(r))
 assert.equal(dom.get('ai').checked,false)
 assert.equal(dom.get('booking').hidden,true)
 await dom.get('bookingNav').click();assert.equal(dom.get('booking').hidden,false);assert.equal(dom.get('reception').hidden,true)
 await dom.get('backReception').click();await new Promise(r=>setImmediate(r))
 assert.equal(dom.get('reception').hidden,false);assert.equal(dom.get('ai').checked,false)
 dom.get('question').value='Fees?';await dom.get('chat').onsubmit({preventDefault(){}})
 assert.equal(requests.find(x=>x.url.endsWith('/chat')).body.allowAI,false);assert.equal(dom.get('reception').hidden,false)
 dom.get('ai').checked=true;await dom.get('home').click();await new Promise(r=>setImmediate(r));assert.equal(dom.get('ai').checked,true)
 mode='visit';dom.get('question').value='School visit';await dom.get('chat').onsubmit({preventDefault(){}})
 assert.equal(dom.get('booking').hidden,false);assert.equal(dom.get('intent').value,'visit');assert.equal(dom.get('times').hidden,false)
 await dom.get('desk').click();assert.equal(dom.get('admin').hidden,false);assert.equal(dom.get('portal').hidden,true)
 await dom.get('staffHome').click();assert.equal(dom.get('reception').hidden,false)
 await dom.get('reset').click();await new Promise(r=>setImmediate(r));assert.equal(dom.get('ai').checked,false)
})
