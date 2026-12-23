"""Aarohi isolated cloud-ready telephone demo endpoint. Default LIVE_ENABLED=false.
No PSTN purchase, PII collection, callback, CRM, or paid API in disabled mode."""
import asyncio, hmac, json, os, time, uuid
from pathlib import Path
import sys
from private_assets import provision
from fastapi import FastAPI,WebSocket,WebSocketDisconnect
from adapters import PlaybackSession
from failover import Router
from bridge import route, norm, language, PACK, audio
from reception import ReceptionSession
from recognition import Segmenter,Disabled,Sarvam,WhisperLocal,Transcript
MAX_CALL_SECONDS=120
MAX_TURNS=8
ROOT=Path(__file__).resolve().parent
VERIFIED_AUDIO=provision(ROOT,os.environ.get('AUDIO_BUNDLE_KEY'))
def strict_start(provider,msg,token,account):
    s=msg['start']
    if provider=='exotel':
        sid=s['stream_sid'];fmt=s['media_format'];p=s.get('custom_parameters',{})
        if msg.get('stream_sid')!=sid or s['account_sid']!=account or str(fmt['sample_rate'])!='8000' or fmt['encoding']!='base64':raise ValueError('start mismatch')
        supplied=p.get('bridge_token','')
    elif provider=='plivo':
        sid=s['streamId'];fmt=s['mediaFormat'];p=dict(x.split('=',1) for x in msg.get('extra_headers','').split(';') if '=' in x)
        if s['accountId']!=account or str(fmt['sampleRate'])!='8000' or fmt['encoding']!='audio/x-mulaw' or 'inbound' not in s['tracks']:raise ValueError('start mismatch')
        supplied=p.get('bridge_token','')
    else:raise ValueError('unsupported provider')
    if not isinstance(sid,str) or not sid or len(sid)>128 or not hmac.compare_digest(str(supplied),token):raise ValueError('auth')
    return sid
def select_clip(t,previous):
    if not isinstance(t,Transcript) or not t.text.strip():return 'clarify_'+('en' if previous=='en' else 'hi'),previous
    # No false confidence: for unscored transcripts only existing deterministic matching,
    # never a generative answer. 1.0 here enables matching, not an STT score.
    return route(t.text,t.language,t.confidence if t.confidence is not None else 1.0)
def from_env():
    enabled=os.environ.get('LIVE_ENABLED','false').lower()=='true'
    if not enabled:return False,Router(),{},'',Disabled()
    for clip in PACK: audio(clip) # fail closed if private assets not provisioned
    if os.environ.get('CONTROLLED_TEST_ONLY')!='true':raise RuntimeError('Controlled pre-consented test only; no public calls')
    selected=os.environ.get('STT_MODE','disabled')
    if selected=='whisper_local':stt=WhisperLocal(os.environ['WHISPER_MODEL_DIR'])
    elif selected=='sarvam':stt=Sarvam(os.environ['SARVAM_API_KEY'],allow_metered=os.environ.get('ALLOW_METERED_STT')=='true')
    elif selected=='disabled':raise RuntimeError('Configure a recognizer first')
    else:raise RuntimeError('Unknown recognizer')
    cfg=Path(os.environ['PROVIDER_CONFIG']).read_text()
    token=os.environ['BRIDGE_TOKEN']
    if len(token)<32:raise RuntimeError('Strong bridge token required')
    return enabled,Router.from_json(json.loads(cfg)),{'exotel':os.environ.get('EXOTEL_ACCOUNT_SID',''),'plivo':os.environ.get('PLIVO_ACCOUNT_ID','')},token,stt
def create_app(enabled=False,router=None,accounts=None,token='',recognizer=None):
    app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
    router=router or Router();accounts=accounts or {};recognizer=recognizer or Disabled()
    limit=asyncio.Semaphore(2)
    @app.on_event('startup')
    async def start_benchmark():
        if not enabled and VERIFIED_AUDIO==len(PACK) and (os.environ.get('STT_BENCHMARK')=='true' or os.environ.get('SARVAM_BENCHMARK')=='true'):
            script='sarvam_benchmark.py' if os.environ.get('SARVAM_BENCHMARK')=='true' else 'stt_benchmark.py'
            async def run():
                p=await asyncio.create_subprocess_exec(sys.executable,str(ROOT/script),stdout=asyncio.subprocess.DEVNULL,stderr=asyncio.subprocess.DEVNULL)
                try:
                    await asyncio.wait_for(p.wait(),timeout=240)
                    if p.returncode!=0: (ROOT/'stt_result.json').write_text(json.dumps({'state':'process_failed','returncode':p.returncode}))
                except asyncio.TimeoutError:
                    p.kill();await p.wait();(ROOT/'stt_result.json').write_text(json.dumps({'state':'timeout'}))
            app.state.benchmark_task=asyncio.create_task(run())
    @app.get('/stt-status')
    async def stt_status():
        f=ROOT/'stt_result.json'
        return json.loads(f.read_text()) if f.exists() else {'state':'pending' if (os.environ.get('STT_BENCHMARK')=='true' or os.environ.get('SARVAM_BENCHMARK')=='true') else 'disabled'}
    @app.get('/healthz')
    async def health():return {'ok':True,'service':'Aarohi Phase 3.1','live_enabled':enabled,'mode':'fictional-school-demo','routing_version':'pilot-three-category-v1','routing_categories':['NEW_PARENT','EXISTING_PARENT','OTHER'],'routing_live':False,'audio_assets_present':sum((ROOT/'telephone'/f'{k}.pcm').is_file() for k in PACK),'audio_assets_expected':len(PACK),'audio_assets_verified':VERIFIED_AUDIO}
    @app.websocket('/media/{provider}')
    async def media(ws:WebSocket,provider:str):
        if not enabled or provider not in ('exotel','plivo') or not accounts.get(provider) or len(token)<32 or not router.admit(provider) or limit.locked():
            await ws.close(code=1008);return
        async with limit:
            await ws.accept()
            reception=ReceptionSession();seg=Segmenter();lang='en';session=None;turns=0;closing=False;deadline=0
            async def speak(clip):
                nonlocal deadline
                for item in session.speak(clip,uuid.uuid4().hex):await ws.send_json(item)
                deadline=time.monotonic()+25 # fail closed if no carrier acknowledgement
            try:
                async with asyncio.timeout(MAX_CALL_SECONDS):
                    while True:
                        pending=session and session.pending
                        raw=await asyncio.wait_for(ws.receive_text(),timeout=max(.1,deadline-time.monotonic()) if pending else (8 if session is None else 20))
                        if len(raw)>16384:raise ValueError('oversize')
                        j=json.loads(raw)
                        if not isinstance(j,dict):raise ValueError('invalid event')
                        if j.get('event')=='connected' and session is None:continue
                        if session is None:
                            if j.get('event')!='start':raise ValueError('start expected')
                            sid=strict_start(provider,j,token,accounts[provider])
                            session=PlaybackSession(router,provider,sid)
                            await speak('WELCOME_en');continue
                        if j.get('event')=='stop':
                            if j.get('stream_sid' if provider=='exotel' else 'streamId')==session.sid:return
                            continue
                        if pending and time.monotonic()>deadline:raise TimeoutError('playback timeout')
                        frame=session.receive(j)
                        if pending and session.pending is None:
                            seg.reset()
                            if closing:return
                        if frame is None:continue
                        utterance=seg.push(frame)
                        if utterance is None:continue
                        turns+=1
                        try:t=await asyncio.wait_for(recognizer.recognize(utterance),15);decision=reception.decide(t.text,t.language,t.confidence);clip,lang=decision.clip_id,decision.language
                        except Exception:clip='refer_'+('en' if lang=='en' else 'hi');closing=True
                        if turns>=MAX_TURNS:clip='bye_'+('en' if lang=='en' else 'hi')
                        closing=closing or clip.startswith('bye_')
                        await speak(clip)
            except (WebSocketDisconnect,TimeoutError,ValueError,KeyError,TypeError,RuntimeError):
                pass
            finally:
                try:await ws.close()
                except (RuntimeError,WebSocketDisconnect):pass
    return app
app=create_app() if os.environ.get('LIVE_ENABLED','false').lower()!='true' else create_app(*from_env())
