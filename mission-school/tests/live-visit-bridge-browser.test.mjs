// Real local Chromium QA, with a deliberately simulated native Live channel.
// No external site, real microphone, provider key or hosted record is used.
import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtempSync,rmSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {build} from '../apps/api/server.mjs'
const bin=process.env.CHROMIUM_BIN||['/usr/bin/chromium','/usr/bin/google-chrome','/usr/bin/google-chrome-stable'].find(existsSync)
const wait=ms=>new Promise(r=>setTimeout(r,ms))
test('real Chromium desktop and mobile: simulated Live review, explicit booking, authenticated staff readback and cleanup',{skip:!bin,timeout:120000},async t=>{
 const token=randomUUID(),server=build({APP_ENV:'test',ADMIN_TOKEN:token})
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 const origin='http://127.0.0.1:'+server.address().port
 const profile=mkdtempSync(join(tmpdir(),'aarohi-visit-review-'))
 const browser=spawn(bin,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--disable-background-networking','--disable-sync','--disable-extensions','--disable-component-update','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']})
 let ws
 const api=async(path,body,auth=false)=>{
  const r=await fetch(origin+'/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)}:{})
  assert.equal(r.status,200);return r.json()
 }
 const report=()=>api('report',{},true)
 try{
  const endpoint=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Chromium start timeout')),15000)
   browser.once('error',err=>{clearTimeout(timer);reject(err)})
   browser.once('exit',code=>{clearTimeout(timer);reject(Error('Chromium exited during startup ('+code+')'))})
   browser.stderr.on('data',chunk=>{const match=chunk.toString().match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);if(match){clearTimeout(timer);resolve('http://127.0.0.1:'+match[1])}})
  })
  const pages=await (await fetch(endpoint+'/json/list')).json()
  ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl)
  await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true})})
  let seq=0;const pending=new Map()
  ws.addEventListener('message',e=>{const d=JSON.parse(e.data);if(d.id&&pending.has(d.id)){const [resolve,reject]=pending.get(d.id);pending.delete(d.id);if(d.error)reject(Error(d.error.message));else resolve(d.result)}})
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,[resolve,reject]);ws.send(JSON.stringify({id,method,params}))})
  const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error('Page evaluation failed: '+result.exceptionDetails.text);return result.result.value}
  const until=async expression=>{for(let i=0;i<120;i++){if(await evaluate(expression))return;await wait(50)}throw Error('Page state timeout: '+expression)}
  const script=String.raw`
   window.__review={mic:0,stopped:0,calls:[]};
   const originalFetch=window.fetch.bind(window);
   window.fetch=(input,init)=>{
    const url=new URL(typeof input==='string'?input:input.url,location.href).pathname;
    __review.calls.push(url);
    // Intercept precisely the two native Live endpoints. All form/report
    // requests go to this disposable localhost server, not a real provider.
    if(url==='/api/live/status')return Promise.resolve(new Response(JSON.stringify({ready:true}),{status:200}));
    if(url==='/api/live/start')return Promise.resolve(new Response(JSON.stringify({answer_sdp:'synthetic'}),{status:200}));
    return originalFetch(input,init);
   };
   Object.defineProperty(window,'AudioContext',{configurable:true,value:undefined});
   Object.defineProperty(window,'webkitAudioContext',{configurable:true,value:undefined});
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{
    __review.mic++;const track={enabled:true,stop(){__review.stopped++}};
    return {getTracks:()=>[track],getAudioTracks:()=>[track]};
   }});
   window.RTCPeerConnection=class {
    iceGatheringState='complete';addTrack(){};close(){}
    createDataChannel(){return window.__channel={readyState:'open',send(){},close(){}}}
    createOffer(){return {sdp:'synthetic'}};setLocalDescription(d){this.localDescription=d}
    setRemoteDescription(){__channel.onopen()}
   };
   window.__final=(id,source,text)=>{
    for(const event of [{event_type:'output.transcript.start',transcript_id:id,source},{event_type:'output.transcript.delta',transcript_id:id,text,transcription_type:'final'},{event_type:'output.transcript.stop',transcript_id:id}])
     __channel.onmessage({data:JSON.stringify(event)});
   };
  `;
  await send('Page.enable')
  await send('Page.addScriptToEvaluateOnNewDocument',{source:script})
  for(const width of [1280,390])await t.test(width+'px browser real-rendered workflow',async()=>{
   let target
   try{
    await send('Emulation.setDeviceMetricsOverride',{width,height:width===390?844:900,deviceScaleFactor:1,mobile:width===390})
    await send('Page.navigate',{url:origin})
    await until("document.readyState==='complete'&&document.getElementById('grade')?.options.length>0")
    const noOverflow=async screen=>{const d=await evaluate("({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})");assert.ok(d.scroll<=d.viewport+2,screen+' horizontal overflow '+JSON.stringify(d))}
    assert.equal((await report()).leads.length,0)
    await noOverflow('reception')
    await evaluate("document.getElementById('welcomeTalk').click();true")
    await until("document.getElementById('geminiLiveState').textContent.includes('तैयार')")
    await evaluate("document.getElementById('liveCode').value='fictional';document.getElementById('liveCode').dispatchEvent(new Event('input'));document.getElementById('liveConsent').click();document.getElementById('liveStart').click();true")
    await until("__review.calls.includes('/api/live/start')&&document.getElementById('liveSetup').hidden")
    await evaluate("__final('model','model','Book a school visit for Class 5');true")
    assert.equal(await evaluate("document.getElementById('liveVisitReview').hidden"),true)
    await evaluate("__final('visitor','user','कक्षा पाँच के लिए स्कूल विजिट बुक करना है');true")
    await until("!document.getElementById('liveVisitReview').hidden")
    const rect=await evaluate("(()=>{const d=document.getElementById('liveVisitReview'),r=d.getBoundingClientRect();return {width:r.width,left:r.left,right:r.right,viewport:document.documentElement.clientWidth,visible:getComputedStyle(d).display!=='none'}})()")
    assert.ok(rect.visible&&rect.width>40&&rect.left>=-2&&rect.right<=rect.viewport+2)
    await noOverflow('voice review')
    assert.equal((await report()).leads.length,0)
    await evaluate("document.getElementById('liveVisitReview').click();true")
    await until("!document.getElementById('booking').hidden")
    assert.equal(await evaluate("__review.stopped"),1)
    assert.equal(await evaluate("document.getElementById('geminiLiveDialog').open"),false)
    assert.equal(await evaluate("document.getElementById('grade').value"),'Class 5')
    assert.equal(await evaluate("document.getElementById('channel').value"),'none')
    assert.equal(await evaluate("document.getElementById('consent').checked"),false)
    assert.equal(await evaluate("document.getElementById('slot').selectedIndex"),-1)
    assert.equal((await report()).leads.length,0)
    await noOverflow('review form')
    const parent=width===390?'Dev Demo':'Tara Demo'
    await evaluate("document.getElementById('parent').value="+JSON.stringify(parent)+";document.getElementById('toVisit').click();true")
    await evaluate("document.getElementById('slot').selectedIndex=0;document.getElementById('toConsent').click();true")
    assert.equal(await evaluate("document.getElementById('consent').checked"),false)
    // Native HTML required consent blocks submit; no fixture has been saved.
    await evaluate("document.getElementById('lead').requestSubmit();true")
    assert.equal((await report()).leads.length,0)
    await evaluate("document.getElementById('consent').click();document.getElementById('lead').requestSubmit();true")
    await until("document.getElementById('receipt').textContent.includes('Demo visit reserved')")
    const result=await report()
    assert.equal(result.leads.length,1);assert.equal(result.visits,1)
    target=result.leads[0];assert.equal(target.parent_name,parent);assert.equal(target.grade_interest,'Class 5');assert.equal(target.preferred_contact_channel,'none')
    const options=await api('options');assert.ok(!options.slots.includes(target.slot))
    // Same saved enquiry repeated after confirmation cannot create another lead.
    await evaluate("document.getElementById('lead').requestSubmit();true")
    await until("document.getElementById('receipt').textContent.includes('Existing visit')")
    const repeated=await report();assert.equal(repeated.leads.length,1);assert.equal(repeated.leads[0].id,target.id)
    // Actual authenticated staff desk rendered the same synthetic record.
    await send('Page.navigate',{url:origin+'/staff'})
    await until("document.readyState==='complete'&&document.getElementById('login')&&!document.getElementById('login').hidden")
    await evaluate("document.getElementById('token').value="+JSON.stringify(token)+";document.getElementById('login').requestSubmit();true")
    await until("!document.getElementById('dashboard').hidden&&document.getElementById('records').textContent.includes("+JSON.stringify(parent)+")")
    const shown=await evaluate("document.getElementById('records').textContent")
    assert.ok(shown.includes(target.id.slice(0,8))&&shown.includes('Class 5')&&shown.includes('Visit'))
    await noOverflow('authenticated staff')
   }finally{
    // Use only exact isolated fixture IDs and sessions if any were created.
    const remaining=await report()
    for(const lead of remaining.leads){
     assert.ok(['Tara Demo','Dev Demo'].includes(lead.parent_name))
     const erased=await api('erase',{session_id:lead.session_id,id:lead.id,request_id:randomUUID()})
     assert.equal(erased.removed,1)
    }
    assert.equal((await report()).leads.length,0)
    await evaluate("sessionStorage.clear();true")
   }
  })
 }finally{
  ws?.close();if(browser.exitCode===null&&browser.signalCode===null){const exited=new Promise(r=>browser.once('exit',r));browser.kill('SIGTERM');await Promise.race([exited,wait(3000)])}
  await new Promise(r=>server.close(r));rmSync(profile,{recursive:true,force:true})
 }
})
