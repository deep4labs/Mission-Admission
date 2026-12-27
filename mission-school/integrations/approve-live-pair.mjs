// Local synthetic operator only. This never uses a browser or sends a key to it.
import {randomUUID} from 'node:crypto'
const secret=process.env.GEMINI_LIVE_OPERATOR_TOKEN
const code=process.env.AAROHI_LIVE_PAIR_CODE
const base=process.env.AAROHI_LIVE_TEST_ORIGIN||'http://127.0.0.1:3000'
if(process.env.AAROHI_LIVE_TEST_CONFIRMED_FREE_AND_FICTIONAL!=='true'||!secret||secret.length<32||!/^[A-F0-9]{16}$/.test(code||'')){
 console.error('Explicit free-tier fictional operator confirmation, pairing code and secure operator credential required. No network called.');process.exit(2)
}
try{
 const origin=new URL(base)
 if(origin.origin!==base||origin.protocol!=='http:'||!['127.0.0.1','localhost'].includes(origin.hostname))throw Error()
 const response=await fetch(base+'/api/options',{redirect:'error',signal:AbortSignal.timeout(8000)})
 const cookie=response.headers.get('set-cookie')?.split(';')[0]
 if(!response.ok||!cookie)throw Error()
 const result=await fetch(base+'/api/live/approve-pair',{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
  headers:{'Content-Type':'application/json',Origin:base,Cookie:cookie,Authorization:'Bearer '+secret},
  body:JSON.stringify({session_id:randomUUID(),pairCode:code})})
 if(!result.ok){console.error('Pair approval HTTP '+result.status+'; no retry.');process.exitCode=1}
 else if((await result.json()).approved===true)console.log('One fictional browser session authorized; click the existing mic explicitly before the grant expires.')
 else throw Error()
}catch{console.error('Pair approval failed or local origin unavailable. Details redacted.');process.exitCode=1}
