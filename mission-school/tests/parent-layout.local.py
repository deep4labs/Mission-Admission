from playwright.sync_api import sync_playwright
import json,os,time,tempfile
from pathlib import Path
from urllib.parse import urlparse
# Optional browser QA: start the existing app in synthetic local mode, then run
# CHROMIUM_BIN=/path/to/chromium python tests/parent-layout.local.py
# Requires locally installed Python Playwright and Chromium; no external service.
out=os.environ.get('AAROHI_SCREENSHOT_DIR') or tempfile.mkdtemp(prefix='aarohi-parent-ui-')
Path(out).mkdir(parents=True,exist_ok=True)
base=os.environ.get('AAROHI_LOCAL_URL','http://127.0.0.1:3000')
assert urlparse(base).hostname in ('127.0.0.1','localhost'), 'Use local synthetic server only'

with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--single-process','--no-zygote','--disable-gpu'])
 ctx=b.new_context(viewport={'width':1440,'height':900},device_scale_factor=1)
 page=ctx.new_page()
 def guard(route):
  target=urlparse(route.request.url)
  if target.hostname not in ('127.0.0.1','localhost') or (route.request.method!='GET' and target.path!='/api/chat'):
   route.abort()
  else: route.continue_()
 page.route('**/*',guard)

 errs=[];page.on('pageerror',lambda e: errs.append(str(e)))
 # Simulate voice capability and capture calls. No real mic, audio or external service.
 page.add_init_script("""window.__voice={created:0,started:0,stopped:0,spoken:[],cancelled:0};
 window.SpeechRecognition=class{constructor(){window.__recognition=this;__voice.created++}start(){__voice.started++;this.onstart?.()}stop(){__voice.stopped++;this.onend?.()}abort(){__voice.stopped++;this.onend?.()}};
 Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{cancel(){__voice.cancelled++},getVoices(){return [{name:'Swara',lang:'hi-IN'}]},speak(u){__voice.spoken.push({text:u.text,lang:u.lang,rate:u.rate});u.onend?.()}}});
 window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};""")
 r=page.goto(base.rstrip('/')+'/',wait_until='domcontentloaded',timeout=15000);print('HTTP',r.status)
 page.locator('#log p').first.wait_for(timeout=15000)
 assert page.locator('#reception').is_visible()
 assert page.locator('#booking').is_hidden()
 for w,h in [(320,640),(360,800),(390,844),(412,915),(768,1024),(1280,800),(1440,900)]:
  page.set_viewport_size({'width':w,'height':h});page.evaluate('scrollTo(0,0)')
  page.wait_for_timeout(100)
  g=page.evaluate("""()=>{const q=s=>document.querySelector(s),rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom,client:e.clientWidth,scroll:e.scrollWidth}};return {viewport:innerWidth,height:innerHeight,document:document.documentElement.scrollWidth,mic:rect(q('#mic')),micLabel:rect(q('#micLabel')),container:rect(q('.voice-actions')),input:rect(q('#question')),language:rect(q('#language')),topics:[...q('#chips').children].map(rect),settings:q('#parentSettings').open,menu:rect(q('#mobileNavToggle'))}}""")
  assert g['viewport']==g['document'],g
  assert g['mic']['w']>=g['container']['w']-3 and g['mic']['h']>=56 and g['mic']['bottom']<=h,g
  assert g['input']['bottom']<=h and g['input']['w']>=100 and g['input']['h']>=44,g
  assert g['language']['bottom']<=h and g['language']['h']>=44,g
  assert len(g['topics'])==4 and all(t['w']>=44 and t['h']>=44 and t['scroll']<=t['client']+2 for t in g['topics']),g
  assert g['micLabel']['scroll']<=g['micLabel']['client']+2,g
  assert not g['settings'],g
  print('VIEWPORT PASS',w,h,'mic',g['mic'],'input',g['input'],'language',g['language'],'topic bottom',round(max(t['bottom'] for t in g['topics'])))
  if w in [320,390,768,1440]: page.screenshot(path=f'{out}/Aarohi-step3-{w}px.png',full_page=False,animations='disabled')
 # Direct consent and stop behavior on emulated handset.
 page.set_viewport_size({'width':390,'height':844})
 page.locator('#mic').click()
 assert page.locator('#micConsentPanel').is_visible() and not page.locator('#voiceConsent').is_checked()
 assert page.evaluate('__voice.started')==0 and 'सहमति' in page.locator('#notice').inner_text()
 page.screenshot(path=f'{out}/Aarohi-step3-390px-consent.png',animations='disabled')
 page.locator('#voiceConsent').check()
 assert page.evaluate('__voice.started')==0
 page.locator('#mic').click()
 assert page.evaluate('__voice.started')==1
 assert 'बात खत्म करें' in page.locator('#mic').inner_text()
 page.locator('#mic').click()
 assert page.evaluate('__voice.stopped')>=1 and 'आरोही से बात करें' in page.locator('#mic').inner_text()
 assert 'रुकी' in page.locator('#voiceStatus').inner_text()
 page.locator('#voiceConsent').uncheck()
 assert page.evaluate('__voice.started')==1
 assert page.locator('#continuousConsent').is_checked()==False
 page.locator('#voicePrivacyToggle').click()
 # Actual local chat submission, response, no external providers.
 page.locator('#language').select_option('hinglish')
 page.locator('#question').fill('Fees?');page.locator('#chat button').click()
 page.locator('#log p.model').last.wait_for()
 page.wait_for_function("() => document.querySelectorAll('#log p').length>=2")
 assert page.locator('#language').input_value()=='hinglish'
 assert 'verified' in page.locator('#log').inner_text().lower()
 assert page.evaluate('__voice.started')==1 and page.evaluate('__voice.spoken.length')==0
 print('PASS explicit consent, consent alone no start, primary stop, revoke, text fallback, preserve language.')
 # Check school-visit quick topic routes to existing demo form.
 page.locator('#chips .topic-visit').click()
 page.locator('#chatAction').wait_for(state='visible')
 page.locator('#chatAction').click()
 assert page.locator('#booking').is_visible()
 assert page.locator('#intent').input_value()=='visit'
 assert page.locator('#reception').is_hidden()
 assert page.evaluate("document.querySelector('#noticeDock').contains(document.querySelector('#notice'))")
 page.locator('#backReception').click()
 assert page.locator('#reception').is_visible()
 assert page.evaluate("document.querySelector('.voice-body').contains(document.querySelector('#notice'))")
 page.locator('#mobileNavToggle').click()
 assert page.locator('#desk').is_visible()
 page.locator('#desk').click()
 assert page.locator('#admin').is_visible() and page.locator('#reception').is_hidden()
 page.locator('#staffHome').click()
 assert page.locator('#reception').is_visible()
 print('PASS existing booking/navigation and notice movement; no intake, staff authentication or live external actions.')
 assert not errs,errs
 print('PAGE ERRORS',errs)
 b.close()
