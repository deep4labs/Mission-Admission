// Optional real Chromium test of this application's localhost UI.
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
 for(const width of [1280,390]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:width===390?844:900,deviceScaleFactor:1,mobile:width===390})
  await send('Page.navigate',{url:origin})
  await until("document.readyState==='complete'&&document.getElementById('grade')?.options.length>0")
  const noOverflow=async screen=>{const dims=await evaluate("({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})");assert.ok(dims.scroll<=dims.viewport+2,screen+' horizontal overflow '+JSON.stringify(dims))}
  await noOverflow('reception '+width)
  assert.equal(await evaluate("document.getElementById('ai').checked"),false)
  assert.equal(await evaluate("document.getElementById('syntheticAdult').checked"),false)
  const chat=async(text,pattern)=>{const before=await evaluate("document.querySelector('#log p:last-child')?.textContent");await evaluate(`document.getElementById('question').value=${JSON.stringify(text)};document.getElementById('chat').requestSubmit();true`);await until(`document.querySelector('#log p:last-child')?.className==='model'&&document.querySelector('#log p:last-child')?.textContent!==${JSON.stringify(before)}&&${pattern}.test(document.querySelector('#log p:last-child').textContent)`)}
  await chat('Hello','/आरोही/')
  await chat('Mere bete ka admission karana hai','/किस कक्षा/')
  await chat('Fifth','/कक्षा 5/')
  await evaluate("document.getElementById('mic').click();true")
  await until("document.getElementById('notice').textContent.includes('सहमति')")
  assert.equal(await evaluate('__voice.started'),0)
  await evaluate("document.getElementById('voiceConsent').checked=true;document.getElementById('mic').click();true")
  await until('__voice.started===1')
  await evaluate(`{const r=__recognition,result=(text,final)=>Object.assign([{transcript:text,confidence:.9}],{isFinal:final});r.onresult({results:[result('अधूरा',false)]});r.onresult({results:[result('धन्यवाद',true)]});r.onresult({results:[result('धन्यवाद',true)]});true}`)
  await until('__voice.spoken.length===1')
  assert.equal(await evaluate('__voice.spoken[0].stopped>=1'),true)
  assert.equal(await evaluate("__voice.spoken[0].lang"),'hi-IN')
  await evaluate("document.getElementById('speechRate').value='0.8';document.getElementById('repeat').click();true")
  assert.equal(await evaluate('__voice.spoken.at(-1).rate'),.8)
  await evaluate("document.getElementById('mute').click();document.getElementById('repeat').click();true")
  assert.equal(await evaluate('__voice.spoken.length'),2)
  await evaluate("document.getElementById('bookingNav').click();true")
  await until("!document.getElementById('booking').hidden")
  await noOverflow('booking '+width)
  await evaluate("document.getElementById('desk').click();true")
  await until("!document.getElementById('admin').hidden")
  await noOverflow('staff '+width)
  await evaluate(`document.getElementById('token').value=${JSON.stringify(token)};document.getElementById('login').requestSubmit();true`)
  await until("!document.getElementById('dashboard').hidden")
  await noOverflow('dashboard '+width)
  console.log('PASS Chromium '+width+'px: chat, all three screens, no horizontal overflow, simulated permission, final voice, no feedback, repeat, rate, mute')
 }
}finally{
 ws?.close();if(browser.exitCode===null&&browser.signalCode===null){const exited=new Promise(r=>browser.once('exit',r));browser.kill('SIGTERM');await Promise.race([exited,wait(3000)])}await new Promise(r=>server.close(r));rmSync(profile,{recursive:true,force:true})
}
