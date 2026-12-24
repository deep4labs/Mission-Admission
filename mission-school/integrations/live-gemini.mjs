// Explicit CI-only smoke. No secret, prompt or model output is logged.
import {build} from '../apps/api/server.mjs'
if(!process.env.GEMINI_API_KEY){
 console.log('SKIPPED: no authorized Gemini credential')
 process.exit(0)
}
process.env.GEMINI_MODEL ||= 'gemini-3.5-flash-lite'
const server=build({GEMINI_MODEL:process.env.GEMINI_MODEL,GEMINI_API_KEY:process.env.GEMINI_API_KEY})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
try{
 const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session_id:crypto.randomUUID(),allowAI:true,language:'hi',history:[{role:'user',text:'कक्षा 5 में दाखिला चाहिए। क्या फीस की पुष्टि हुई है?'}]})})
 const result=await r.json()
 if(!r.ok||result.engine!=='Gemini'||!/[अ-ह]/.test(result.reply)||/[₹$]/.test(result.reply))throw Error('Unconfirmed Gemini Hindi response')
 console.log('PASS live Gemini via local staging API. Hindi response, no currency symbol.')
}finally{server.close()}
