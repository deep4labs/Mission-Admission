// Mobile voice layout regression; real browser geometry, simulated TTS only.
// No external site, account, real microphone, or real CRM is accessed.
// Run: node tests/browser.local.mjs  (CHROMIUM_BIN may override executable)
import {spawn} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {build} from '../apps/api/server.mjs'
import {randomUUID} from 'node:crypto'
const token=randomUUID(),server=build({ADMIN_TOKEN:token})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const origin='http://127.0.0.1:'+server.address().port
const profile=mkdtempSync(join(tmpdir(),'aarohi-chromium-'))
const browser=spawn(process.env.CHROMIUM_BIN||'chromium',['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']})
let ws
const wait=ms=>new Promise(r=>setTimeout(r,ms))
try{
 const endpoint=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Chromium start timeout')),15000)
  browser.on('error',err=>{clearTimeout(timer);reject(err)})
  browser.once('exit',code=>{clearTimeout(timer);reject(Error('Chromium executable unavailable or exited during startup ('+code+')'))})
  browser.stderr.on('data',chunk=>{const match=chunk.toString().match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);if(match){clearTimeout(timer);resolve('http://127.0.0.1:'+match[1])}})
 })
 const pages=await (await fetch(endpoint+'/json/list')).json()
 ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl)
 await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true})})
 let seq=0;const pending=new Map()
 ws.addEventListener('message',e=>{const d=JSON.parse(e.data);if(d.id&&pending.has(d.id)){const [resolve,reject]=pending.get(d.id);pending.delete(d.id);if(d.error)reject(Error(d.error.message));else resolve(d.result)}})
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,[resolve,reject]);ws.send(JSON.stringify({id,method,params}))})
 const evaluate=async(expression)=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error('Page evaluation failed');return result.result.value}
 const until=async(expression)=>{for(let i=0;i<80;i++){if(await evaluate(expression))return;await wait(50)}throw Error('Page state timeout: '+expression)}
 const script=`
  window.__voice={started:0,stopped:0,spoken:[],cancelled:0};
  window.SpeechRecognition=class {
   constructor(){window.__recognition=this}
   start(){__voice.started++;this.onstart?.()}
   stop(){__voice.stopped++;this.onend?.()}
   abort(){__voice.stopped++;this.onend?.()}
  };
  Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
   cancel(){__voice.cancelled++},getVoices(){return [{name:'Swara',lang:'hi-IN'}]},
   speak(u){__voice.spoken.push({text:u.text,rate:u.rate,lang:u.lang,stopped:__voice.stopped});u.onend?.()}
  }});
  window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
 `
 await send('Page.enable')
 await send('Page.addScriptToEvaluateOnNewDocument',{source:script})
 for(const width of [320,360,390,412,1280]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<761})
  await send('Page.navigate',{url:origin})
  await until("document.readyState==='complete'&&document.getElementById('grade')?.options.length>0")
  const geo=await evaluate("(()=>{const c=document.querySelector('.voice-actions'),m=document.getElementById('mic');return {container:c.clientWidth,mic:m.clientWidth,viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,buttons:[...c.querySelectorAll('button')].map(b=>({id:b.id,width:b.clientWidth,scroll:b.scrollWidth,height:b.clientHeight}))}})()")
  if(width<761)assert.ok(geo.mic>=geo.container-4,'Speak button is full width '+JSON.stringify(geo))
  assert.ok(geo.buttons.every(b=>b.width>=44&&b.height>=44&&b.scroll<=b.width+2),'Voice controls have readable labels '+JSON.stringify(geo))
  await evaluate("document.getElementById('mute').click();document.getElementById('probeSpeak').click();true")
  assert.match(await evaluate("document.getElementById('notice').textContent"),/आवाज़ बंद है/)
  assert.equal(await evaluate('__voice.spoken.length'),0)
  await evaluate("document.getElementById('mute').click();document.getElementById('probeSpeak').click();true")
  await until('__voice.spoken.length>=1')
  assert.equal(await evaluate("__voice.spoken[0].lang"),'hi-IN')
  console.log('PASS '+width+'px mobile voice layout and mute/unmute test (simulated voice engine) '+JSON.stringify(geo))
 }
}finally{
 ws?.close();if(browser.exitCode===null&&browser.signalCode===null){const exited=new Promise(r=>browser.once('exit',r));browser.kill('SIGTERM');await Promise.race([exited,wait(3000)])}await new Promise(r=>server.close(r));rmSync(profile,{recursive:true,force:true})
}
