"""One-time controlled benchmark. Uses only three approved synthetic demo recordings."""
import asyncio,os,json,time
from pathlib import Path
from recognition import Sarvam
ROOT=Path(__file__).resolve().parent
RESULT=ROOT/'stt_result.json'
def status(x):
 t=RESULT.with_suffix('.tmp');t.write_text(json.dumps(x,ensure_ascii=False));os.replace(t,RESULT)
async def main():
 status({'state':'running','model':'saaras:v4','samples':[]})
 rows=[]
 if os.environ.get('ALLOW_FREE_CREDIT_TEST')!='true':status({'state':'blocked','reason':'credit test not enabled'});return
 try:
  recognizer=Sarvam(os.environ['SARVAM_API_KEY'],allow_metered=True)
  for clip,language,expected in [
   ('ask_en','en','How can I help with admissions?'),
   ('ask_hi','hi','जी, एडमिशन के बारे में आप क्या जानना चाहेंगे?'),
   ('FAQ-124_hi','hinglish','जी, डेमो में कंप्यूटर, AI और रोबोटिक्स लैब तथा कोडिंग है।')]:
   pcm=(ROOT/'telephone'/f'{clip}.pcm').read_bytes()
   if len(pcm)>16000*6:raise ValueError('test cap')
   start=time.monotonic()
   t=await asyncio.wait_for(recognizer.recognize(pcm),timeout=12)
   rows.append({'sample':clip,'language':language,'reference':expected,'transcript':t.text,'seconds':round(time.monotonic()-start,2),'audio_seconds':round(len(pcm)/16000,2)})
   status({'state':'running','model':'saaras:v4','samples':rows})
  status({'state':'completed','model':'saaras:v4','samples':rows,'calls':3,'note':'Controlled demo clips only; real phone speech still needs testing.'})
 except Exception as e:
  status({'state':'failed','model':'saaras:v4','samples':rows,'error_type':type(e).__name__})
asyncio.run(main())
