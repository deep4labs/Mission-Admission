// Capture mono PCM16 little-endian at 16kHz. The output is intentionally
// silent, so microphone never routes into speakers. Maintain sample phase
// across worklet blocks (48k/44.1k commonly used by browser hardware).
class AarohiLivePCM extends AudioWorkletProcessor{
 constructor(){
  super();this.phase=0;this.sum=0;this.count=0;this.buffer=new ArrayBuffer(3200);this.view=new DataView(this.buffer);this.offset=0
 }
 process(inputs,outputs){
  const input=inputs[0]?.[0]
  for(const output of outputs[0]||[])output.fill(0)
  if(!input)return true
  for(const sample of input){
   this.sum+=sample;this.count++;this.phase+=16000
   if(this.phase>=sampleRate){
    this.phase-=sampleRate
    const v=Math.max(-1,Math.min(1,this.sum/this.count));this.sum=0;this.count=0
    this.view.setInt16(this.offset,Math.round(v<0?v*32768:v*32767),true);this.offset+=2
    if(this.offset===this.buffer.byteLength){
     this.port.postMessage(this.buffer,[this.buffer]);this.buffer=new ArrayBuffer(3200);this.view=new DataView(this.buffer);this.offset=0
    }
   }
  }
  return true
 }
}
registerProcessor('aarohi-live-pcm',AarohiLivePCM)
