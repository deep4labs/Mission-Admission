import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
test('Stitch screens retain reception, booking, staff navigation and explicit AI opt-in',async()=>{
 const html=fs.readFileSync(new URL('../apps/web/index.html',import.meta.url),'utf8'),source=fs.readFileSync(new URL('../apps/web/app.js',import.meta.url),'utf8')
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
 // One spoken utterance must submit once, only after the final result.
 let activeSpeech,stops=0,spoken=[]
 ctx.window.SpeechRecognition=class {constructor(){activeSpeech=this}start(){this.onstart?.()}stop(){stops++;this.onend?.()}abort(){this.onend?.()}}
 ctx.SpeechSynthesisUtterance=class {constructor(text){this.text=text}}
 ctx.speechSynthesis={speak(u){spoken.push({text:u.text,rate:u.rate,lang:u.lang});u.onend?.()},cancel(){},getVoices(){return [{name:'Swara',lang:'hi-IN'}]}};ctx.window.speechSynthesis=ctx.speechSynthesis
 const beforeVoice=requests.filter(x=>x.url.endsWith('/chat')).length
 await dom.get('mic').click();assert.match(dom.get('notice').textContent,/सहमति/);assert.equal(activeSpeech,undefined)
 dom.get('voiceConsent').checked=true
 await dom.get('mic').click()
 const speech=activeSpeech
 const result=(text,final,confidence=.9)=>Object.assign([{transcript:text,confidence}],{isFinal:final})
 speech.onresult({results:[result('अधूरा',false)]})
 assert.equal(requests.filter(x=>x.url.endsWith('/chat')).length,beforeVoice)
 speech.onresult({results:[result('नमस्ते',true)]})
 speech.onresult({results:[result('नमस्ते',true)]})
 await new Promise(r=>setImmediate(r))
 assert.equal(requests.filter(x=>x.url.endsWith('/chat')).length,beforeVoice+1)
 assert.equal(stops,1);assert.equal(spoken.length,1);assert.equal(spoken[0].lang,'hi-IN')
 dom.get('speechRate').value='0.8';dom.get('repeat').click();assert.equal(spoken.at(-1).rate,0.8)
 const spokenCount=spoken.length;dom.get('mute').click();dom.get('repeat').click();assert.equal(spoken.length,spokenCount);dom.get('mute').click()

 await dom.get('mic').click()
 activeSpeech.onresult({results:[result('अमृत खाओ',true,.10)]})
 await new Promise(r=>setImmediate(r))
 assert.equal(requests.filter(x=>x.url.endsWith('/chat')).length,beforeVoice+1)
 assert.match(dom.get('notice').textContent,/आवाज़ साफ़ नहीं मिली/);assert.equal(spoken.length,spokenCount)

 dom.get('ai').checked=true;await dom.get('home').click();await new Promise(r=>setImmediate(r));assert.equal(dom.get('ai').checked,true)
 mode='visit';dom.get('question').value='School visit';await dom.get('chat').onsubmit({preventDefault(){}})
 assert.equal(dom.get('reception').hidden,false);assert.equal(dom.get('chatAction').hidden,false);await dom.get('chatAction').click();assert.equal(dom.get('booking').hidden,false);assert.equal(dom.get('intent').value,'visit');assert.equal(dom.get('times').hidden,false)
 await dom.get('toVisit').click()
 assert.equal(dom.get('familyStep').hidden,true)
 assert.equal(dom.get('visitStep').hidden,false)
 for(const [key,value] of Object.entries({parent:'Mira Demo',grade:'Class 5',session:'2027–28',intent:'visit',channel:'none',slot:options.slots[0]})){
  dom.get(key).value=value
  dom.get(key).selectedOptions=[{textContent:value}]
 }
 await dom.get('toConsent').click()
 assert.equal(dom.get('consentStep').hidden,false)
 assert.match(dom.get('summary').textContent,/Mira Demo · Class 5/)
 assert.equal(dom.get('step2').attrs['aria-current'],'step')
 await dom.get('editVisit').click()
 assert.equal(dom.get('visitStep').hidden,false)
 assert.equal(requests.some(x=>x.url.endsWith('/intake')),false)
 await dom.get('desk').click();assert.equal(dom.get('admin').hidden,false);assert.equal(dom.get('portal').hidden,true)
 await dom.get('staffHome').click();assert.equal(dom.get('reception').hidden,false)
 await dom.get('reset').click();await new Promise(r=>setImmediate(r));assert.equal(dom.get('ai').checked,false)
})

test('Stitch portrait is served under the existing same-origin policy',async t=>{
 const {build}=await import('../apps/api/server.mjs')
 const {createHash}=await import('node:crypto')
 const server=build({})
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 t.after(()=>new Promise(r=>server.close(r)))
 const origin='http://127.0.0.1:'+server.address().port
 const page=await fetch(origin+'/')
 assert.match(page.headers.get('content-security-policy'),/default-src 'self'/)
 const css=await (await fetch(origin+'/style.css')).text()
 assert.match(css,/--avatar:url\("\/aarohi.png"\)/)
 const image=await fetch(origin+'/aarohi.png')
 assert.equal(image.headers.get('content-type'),'image/png')
 assert.equal(createHash('sha256').update(new Uint8Array(await image.arrayBuffer())).digest('hex'),
  'e6d7b1d69a13140e16e46002c6b890b3d4030c34965dafe668665fb3421dd259')
})

test('modern reception shows native live as the primary voice entry point and hides the browser backup in settings',()=>{
 const html=fs.readFileSync(new URL('../apps/web/index.html',import.meta.url),'utf8'),live=fs.readFileSync(new URL('../apps/web/live.js',import.meta.url),'utf8')
 const chat=html.slice(html.indexOf('<div id="receptionWorkspace"'),html.indexOf('<div id="booking"'))
 assert.match(chat,/modern-reception/)
 assert.match(chat,/id="mobileLive"[^>]*>.*Talk to Aarohi/)
 assert.doesNotMatch(chat,/id="workspaceLive"/)
 assert.equal((html.match(/id="language"/g)||[]).length,1)
 assert.doesNotMatch(html,/id="welcomeLanguage"/)
 assert.match(html,/id="desk"[^>]*hidden/)
 assert.match(chat,/<details[^>]*id="browserVoiceFallback">/)
 assert.ok(chat.indexOf('id="browserVoiceFallback"')<chat.indexOf('id="mic"'))
 assert.ok(chat.indexOf('id="mobileLive"')<chat.indexOf('id="log"'))
 assert.doesNotMatch(chat,/class="voice-card"|Live Transcript/)
 assert.match(html,/id="liveFallback"[^>]*>Continue with text chat/)
 assert.match(live,/talk.onclick=openLive;el\('mobileLive'\).onclick=openLive/)
 assert.match(live,/textChat\?\.click\(\)/)
})
