"""Offline benchmark on existing demo responses, not live caller speech."""
import os,time,json,hashlib,urllib.request,audioop,unicodedata,re
from pathlib import Path
ROOT=Path(__file__).resolve().parent
RESULT=ROOT/'stt_result.json'
MODEL=ROOT/'ggml-tiny.bin'
MODEL_URL='https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin'
SHA1='bd577a113a864445d4c299885e0cb97d4ba92b5f'
def status(data):
    tmp=RESULT.with_suffix('.tmp');tmp.write_text(json.dumps(data,ensure_ascii=False));os.replace(tmp,RESULT)
def ensure_model():
    if MODEL.exists() and hashlib.sha1(MODEL.read_bytes()).hexdigest()==SHA1:return MODEL
    tmp=MODEL.with_suffix('.tmp');h=hashlib.sha1();n=0
    try:
        with urllib.request.urlopen(MODEL_URL,timeout=30) as r,open(tmp,'wb') as f:
            while True:
                b=r.read(512*1024)
                if not b:break
                n+=len(b)
                if n>85*1024*1024:raise ValueError('model too large')
                f.write(b);h.update(b)
        if h.hexdigest()!=SHA1:raise ValueError('model digest mismatch')
        os.replace(tmp,MODEL)
    finally:
        if tmp.exists():tmp.unlink()
    return MODEL
def main():
    t=time.monotonic();status({'state':'downloading_model','model':'whisper-tiny-multilingual'})
    try:
        path=ensure_model()
        status({'state':'loading_model','model':'whisper-tiny-multilingual'})
        from pywhispercpp.model import Model
        import numpy as np
        model=Model(str(path),n_threads=1,print_progress=False,print_realtime=False,print_timestamps=False)
        tests=[('ask_en','en',['admission']),('ask_hi','hi',['एडमिशन','एडमिश','admission']),('FAQ-124_hi','hi',['robot','रोबोट','रोबॉट','coding','कोडिंग'])]
        rows=[]
        for name,lang,words in tests:
            status({'state':'recognizing','model':'whisper-tiny-multilingual','samples':rows,'current':name})
            pcm=(ROOT/'telephone'/f'{name}.pcm').read_bytes()
            pcm16=audioop.ratecv(pcm,2,1,8000,16000,None)[0]
            x=np.frombuffer(pcm16,dtype='<i2').astype('float32')/32768.0
            start=time.monotonic()
            segments=model.transcribe(x,language=lang,translate=False)
            transcript=' '.join(s.text for s in segments).strip()
            match=any(w in transcript.lower() for w in words)
            rows.append({'sample':name,'language_hint':lang,'transcript':transcript[:300],'keyword_match':match,'seconds':round(time.monotonic()-start,2),'audio_seconds':round(len(pcm)/16000,2)})
        status({'state':'completed','model':'whisper-tiny-multilingual','samples':rows,'passed_keyword_checks':sum(r['keyword_match'] for r in rows),'elapsed_seconds':round(time.monotonic()-t,2),'note':'Known demo clips with language hints; not real callers or spontaneous multilingual test.'})
    except Exception as e:
        status({'state':'failed','error_type':type(e).__name__,'elapsed_seconds':round(time.monotonic()-t,2)})
if __name__=='__main__':main()
