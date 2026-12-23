"""Speech segmentation and optional recognition, no service activated by default."""
import audioop, io, math, wave, asyncio
from dataclasses import dataclass
from collections import deque
@dataclass(frozen=True)
class Transcript:
    text:str
    language:str
    confidence:float|None=None
class Segmenter:
    """20ms 8kHz mono int16 input, bounded utterance and end silence."""
    def __init__(self,threshold=450,tail=30,max_frames=400):
        self.threshold,self.tail,self.max_frames=threshold,tail,max_frames
        self.reset()
    def reset(self):
        self.pre=deque(maxlen=5);self.frames=[];self.silent=0;self.voiced=0;self.consecutive=0
    def push(self,frame):
        if len(frame)!=320:raise ValueError("Expected one 20ms 8kHz frame")
        voiced=audioop.rms(frame,2)>=self.threshold
        if not self.frames:
            self.pre.append(frame)
            self.consecutive=self.consecutive+1 if voiced else 0
            if self.consecutive>=3:
                self.frames=list(self.pre);self.voiced=self.consecutive
            return None
        self.frames.append(frame)
        if voiced:self.voiced+=1;self.silent=0
        else:self.silent+=1
        if self.silent>=self.tail or len(self.frames)>=self.max_frames:
            result=b''.join(self.frames) if self.voiced>=10 else None
            self.reset();return result
        return None
def wav16k(pcm):
    pcm16=audioop.ratecv(pcm,2,1,8000,16000,None)[0]
    b=io.BytesIO()
    with wave.open(b,'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(16000);w.writeframes(pcm16)
    return b.getvalue()
class Disabled:
    async def recognize(self,pcm):return Transcript('','en',None)
class Sarvam:
    """Opt-in only. STT may consume paid credits; no key or request in defaults."""
    def __init__(self,key,*,allow_metered=False,transport=None):
        if not allow_metered or not key:raise ValueError('Explicit STT billing approval required')
        self.key=key;self.transport=transport
    async def recognize(self,pcm):
        import httpx
        async with httpx.AsyncClient(timeout=12,transport=self.transport) as client:
            r=await client.post('https://api.sarvam.ai/speech-to-text',
              headers={'api-subscription-key':self.key},
              files={'file':('utterance.wav',wav16k(pcm),'audio/wav')},
              data={'model':'saaras:v4','mode':'transcribe','language_code':'unknown'})
            r.raise_for_status();x=r.json()
        # No calibrated recognition confidence is promised by this API.
        return Transcript(str(x.get('transcript',''))[:500], 'hi' if x.get('language_code')=='hi-IN' else 'en',None)
class WhisperLocal:
    """Optional offline multilingual model; model files must be preinstalled."""
    def __init__(self,model_dir):
        from faster_whisper import WhisperModel
        self.model=WhisperModel(model_dir,device='cpu',compute_type='int8',local_files_only=True)
        self.lock=asyncio.Lock()
    async def recognize(self,pcm):
        def run():
            segments,info=self.model.transcribe(io.BytesIO(wav16k(pcm)),beam_size=1,vad_filter=False,condition_on_previous_text=False)
            segments=list(segments)
            # Log probability is a heuristic, not calibrated confidence; exact match still required.
            quality=min((math.exp(min(s.avg_logprob,0)) for s in segments),default=0)
            return Transcript(' '.join(s.text for s in segments).strip()[:500], 'hi' if info.language=='hi' else 'en',quality)
        async with self.lock:return await asyncio.to_thread(run)
