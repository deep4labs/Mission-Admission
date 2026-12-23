"""Wire-format adapter for verified Exotel/Plivo protocol fixtures.
DotVoice and Edesy remain disabled until their actual account/protocol is verified.
No provider credentials, carrier calls, callback URLs, or public servers.
"""
import base64, audioop, json
from bridge import audio
def b64(data):return base64.b64encode(data).decode()
def decode(payload):return base64.b64decode(payload,validate=True)
def encode_audio(provider,clip,sid,mark):
    pcm=audio(clip)
    if provider=='exotel':
        messages=[{'event':'media','stream_sid':sid,'media':{'payload':b64(pcm[i:i+1600])}} for i in range(0,len(pcm),1600)]
        return messages+[{'event':'mark','stream_sid':sid,'mark':{'name':mark}}]
    if provider=='plivo':
        # Use documented 8 kHz G.711 mu-law; avoid linear16 endianness ambiguity.
        data=audioop.lin2ulaw(pcm,2)
        messages=[{'event':'playAudio','media':{'contentType':'audio/x-mulaw','sampleRate':8000,'payload':b64(data[i:i+800])}} for i in range(0,len(data),800)]
        return messages+[{'event':'checkpoint','streamId':sid,'name':mark}]
    raise NotImplementedError('Provider protocol not validated')
def is_ack(provider,event,sid,mark):
    if provider=='exotel':return event.get('event')=='mark' and event.get('stream_sid')==sid and event.get('mark',{}).get('name')==mark
    if provider=='plivo':return event.get('event')=='playedStream' and event.get('streamId')==sid and event.get('name')==mark
    return False
def inbound_frame(provider,event,sid,playing):
    if playing or event.get('event')!='media':return None
    if provider=='exotel':
        if event.get('stream_sid')!=sid:return None
        frame=decode(event['media']['payload'])
        return frame if len(frame)==320 else None
    if provider=='plivo':
        if event.get('streamId')!=sid or event['media'].get('track')!='inbound':return None
        frame=decode(event['media']['payload'])
        return audioop.ulaw2lin(frame,2) if len(frame)==160 else None
    return None

class PlaybackSession:
    """Pin one admitted call to one provider; no mid-call rerouting."""
    def __init__(self, router, provider, sid, t=None):
        if provider not in ('exotel','plivo'):
            raise NotImplementedError('Provider protocol not validated')
        if not router.admit(provider,t):
            raise PermissionError('Carrier route not acknowledged or ready')
        self.provider, self.sid, self.pending = provider, sid, None
    def speak(self, clip, mark):
        if self.pending is not None:raise RuntimeError('Previous playback pending')
        messages=encode_audio(self.provider,clip,self.sid,mark)
        self.pending=mark
        return messages
    def receive(self,event):
        if self.pending and is_ack(self.provider,event,self.sid,self.pending):
            self.pending=None
            return None
        return inbound_frame(self.provider,event,self.sid,self.pending is not None)
