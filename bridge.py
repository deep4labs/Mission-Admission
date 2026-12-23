"""Isolated Model 2 socket simulator. No live phone, CRM, provider calls or client PII.
Injected recognizer is a test fixture; do not expose as a live endpoint.
"""
import asyncio, base64, hashlib, hmac, json, pathlib, re, unicodedata, uuid
from websockets.exceptions import ConnectionClosed
ROOT=pathlib.Path(__file__).resolve().parent
PACK=json.loads((ROOT/'telephone/manifest.json').read_text())
FA= json.loads((ROOT/'faq.json').read_text())['records']
ALIASES=json.loads((ROOT/'aliases.json').read_text())
def norm(q):
    q=unicodedata.normalize('NFKC',q).lower()
    return ' '.join(''.join(c if unicodedata.category(c)[0] in 'LMN' else ' ' for c in q).split())
def language(q,default):
    if re.search(r'[\u0900-\u097f]',q):return 'hi'
    if re.search(r'\b(kya|kaise|hai|hain|kitni|ki|ka|ke|mein|haan|nahi|aur|chahiye)\b',q): return 'hinglish'
    if re.search(r'\b(what|where|when|which|how|the|is|are|can|please|does|do)\b',q):return 'en'
    return default
def audio(id):
    if id not in PACK:raise ValueError('Unknown clip')
    data=(ROOT/'telephone'/f'{id}.pcm').read_bytes()
    if not hmac.compare_digest(hashlib.sha256(data).hexdigest(),PACK[id]['pcm_sha256']) or len(data)%320:raise ValueError('Audio integrity')
    return data
def route(text,lang,confidence):
    q=norm(text)
    if not isinstance(confidence,(float,int)) or not .8<=confidence<=1 or not q:return 'clarify_'+('en' if lang=='en' else 'hi'),lang
    lang=language(q,lang); suffix='en' if lang=='en' else 'hi'
    if q in ('bye','thanks','thank you','धन्यवाद','अलविदा'):return 'bye_'+suffix,lang
    if re.search(r'fees?|फीस|फ़ीस',q):
        if re.search(r'nursery|नर्सरी',q):return 'FAQ-061_'+suffix,lang
        if re.search(r'(?:class|क्लास|कक्षा) (?:1|one|i)(?: |$)',q):return 'FAQ-062_'+suffix,lang
    if q in ('fees','school fees','फीस','fees kitni hai'):return 'fees_'+suffix,lang
    if q in ('bus','school bus','transport','स्कूल बस'):return 'bus_'+suffix,lang
    if q in ('tour','campus tour','campus visit','स्कूल विजिट'):return 'tour_'+suffix,lang
    if re.search(r'\b(counsell?or|human|callback|principal)\b|काउंसलर|प्रिंसिपल',q):return 'refer_'+suffix,lang
    candidates=[]
    for r in FA:
        if q in {norm(v) for vs in r['variants'].values() for v in vs}|{norm(v) for v in ALIASES.get(r['id'],[])}:candidates.append(r['id'])
    if len(candidates)==1:
        id=candidates[0]+'_'+suffix
        return (id if id in PACK else 'refer_'+suffix),lang
    return 'clarify_'+suffix,lang
async def session(ws,token,recognizer):
    """Provider protocol simulator. Injected recognizer receives post-playback frames only."""
    sid=mark=None; lang='en'; close_on_mark=False
    async def play(id):
        nonlocal mark,close_on_mark
        mark=uuid.uuid4().hex
        close_on_mark=id.startswith('bye_')
        data=audio(id)
        for start in range(0,len(data),1600):
            await ws.send(json.dumps({'event':'media','stream_sid':sid,'media':{'payload':base64.b64encode(data[start:start+1600]).decode()}}))
        await ws.send(json.dumps({'event':'mark','stream_sid':sid,'mark':{'name':mark}}))
    try:
      async with asyncio.timeout(120):
        async for raw in ws:
            x=json.loads(raw); kind=x.get('event')
            if kind=='connected':continue
            if kind=='start' and sid is None:
                cfg=x['start']; params=cfg.get('custom_parameters',{})
                if not hmac.compare_digest(str(params.get('bridge_token','')),token):await ws.close(1008,'Unauthorized');return
                if int(cfg['media_format']['sample_rate'])!=8000 or cfg['media_format']['encoding']!='base64':await ws.close(1008,'Unsupported format');return
                sid=cfg['stream_sid'];lang=params.get('language','en')
                if lang not in ('en','hi','hinglish'):lang='en'
                await play('WELCOME_'+('en' if lang=='en' else 'hi'))
            elif sid and x.get('stream_sid')==sid:
                if kind=='stop':return
                if kind=='mark' and x.get('mark',{}).get('name')==mark:
                    mark=None
                    if close_on_mark:await ws.close();return
                elif kind=='media' and mark is None:
                    frame=base64.b64decode(x['media']['payload'],validate=True)
                    if len(frame)!=320:continue
                    result=await recognizer(frame,8000)
                    if result is not None:
                        id,lang=route(result['text'],lang,result['confidence'])
                        await play(id)
    except (ValueError,KeyError,TypeError,TimeoutError,ConnectionClosed):
        await ws.close(1008,'Protocol or timeout')
