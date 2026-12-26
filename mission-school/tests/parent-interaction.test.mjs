import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const html=readFileSync('apps/web/index.html','utf8'),source=readFileSync('apps/web/app.js','utf8')
async function parent(){
 const timers=[],requests=[],speech=[],focus=[],scroll=[]
 let starts=0,activeRecognition
 const dom=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],{checked:false,value:'',hidden:true,children:[],options:[],textContent:'',attrs:{},classList:{toggle(){}},replaceChildren(...args){this.children=args;this.options=args},append(...args){this.children.push(...args)},setAttribute(k,v){this.attrs[k]=v},scrollIntoView(){scroll.push(m[1])},focus(){focus.push(m[1])},click(){return this.onclick?.({preventDefault(){}})},querySelector(){return {textContent:''}}}]))
 dom.get('reception').hidden=false;dom.get('language').value='hi';dom.get('intent').value='enquiry'
 const options={aiReady:false,sandbox:true,slots:[],families:['Mira Demo'],grades:['Class 5'],sessions:['2027–28'],stages:[]}
 const recognition=class{constructor(){activeRecognition=this}start(){starts++;this.onstart?.()}abort(){this.onend?.()}stop(){this.onend?.()}}
 const synth={speak(u){speech.push(u)},cancel(){},getVoices(){return [{lang:'hi-IN',name:'Swara'}]}}
 const ctx={console,crypto:{randomUUID:()=>String(Math.random())},localStorage:{removeItem(){}},sessionStorage:{},window:{scrollTo(){},speechSynthesis:synth,SpeechRecognition:recognition},SpeechSynthesisUtterance:class{constructor(text){this.text=text}},setTimeout:(fn,ms)=>timers.push({fn,ms}),document:{getElementById:id=>dom.get(id),querySelector:()=>({}),querySelectorAll:()=>[],createElement:()=>({})},Option:function(t,v){this.textContent=t;this.value=v},fetch:async(url,opt)=>{const body=opt?.body&&JSON.parse(opt.body);requests.push({url,body});return{ok:true,json:async()=>url.endsWith('/options')?options:url.endsWith('/chat')?{reply:'ठीक है',engine:'demo',state:{},...(body.history.at(-1).text==='School visit'?{action:'visit'}:{})}:{}}}}
 vm.createContext(ctx);vm.runInContext(source,ctx);await new Promise(r=>setImmediate(r))
 const type=async text=>{dom.get('question').value=text;dom.get('question').oninput();await dom.get('chat').onsubmit({preventDefault(){}})}
 const queue=()=>{dom.get('repeat').click();speech.at(-1).onend();assert.equal(timers.at(-1).ms,450);return timers.at(-1).fn}
 return {dom,timers,requests,speech,focus,scroll,type,queue,starts:()=>starts,recognition:()=>activeRecognition}
}
test('continuous restart is invalidated by typed input and text submission, but a deliberate continuous voice cycle still works',async()=>{
 const f=await parent()
 await f.type('Fees?')
 f.dom.get('voiceConsent').checked=true;f.dom.get('continuousConsent').checked=true
 const restart=f.queue()
 await f.type('School visit')
 restart();assert.equal(f.starts(),0,'typed response must not reopen the microphone')
 assert.equal(f.requests.filter(x=>x.url.endsWith('/chat')).length,2)
 const pending=f.queue();f.dom.get('question').value='next';f.dom.get('question').oninput();pending()
 assert.equal(f.starts(),0,'typing before submission must also cancel the queued restart')
 const explicit=f.queue();explicit();assert.equal(f.starts(),1,'continuous voice with explicit consent remains available')
 f.dom.get('question').value='typing';f.dom.get('question').oninput()
 const beforeTimers=f.timers.length
 f.recognition().onresult({results:[Object.assign([{transcript:'Fees?',confidence:.95}],{isFinal:true})]})
 await new Promise(r=>setImmediate(r))
 f.speech.at(-1).onend()
 assert.equal(f.timers.length,beforeTimers,'typing while recognition is active also suppresses a later restart')
})
test('new typed answer exposes a visit-specific jump without moving focus or page until explicitly activated',async()=>{
 const f=await parent()
 f.focus.length=0;f.scroll.length=0
 await f.type('School visit')
 assert.equal(f.dom.get('replyJump').hidden,false)
 assert.match(f.dom.get('replyJump').textContent,/विजिट/)
 assert.equal(f.dom.get('chatAction').hidden,false)
 assert.deepEqual(f.focus,[]);assert.deepEqual(f.scroll,[])
 f.dom.get('replyJump').click()
 assert.deepEqual(f.focus,['transcriptTitle']);assert.deepEqual(f.scroll,['transcriptTitle'])
 f.dom.get('clear').click();assert.equal(f.dom.get('replyJump').hidden,true)
})
