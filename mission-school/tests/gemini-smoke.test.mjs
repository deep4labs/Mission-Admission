import test from 'node:test'
import assert from 'node:assert/strict'
import {verifyHindiGemini} from '../integrations/verify-gemini.mjs'

test('Gemini live smoke gate is staging-only and verifies a Hindi synthetic response',async()=>{
 const env={APP_ENV:'staging',GEMINI_VERIFY_ON_STARTUP:'true',GEMINI_API_KEY:'synthetic-test-key',GEMINI_MODEL:'gemini-3.5-flash-lite'}
 let calls=0
 const generate=async(d,contents)=>{
  calls++
  assert.equal(d.language,'hi')
  assert.equal(d.mode,'text')
  assert.match(contents[0].parts[0].text,/कक्षा 5/)
  return 'नमस्ते, कक्षा 5 के प्रवेश के लिए स्कूल कार्यालय से पुष्टि आवश्यक है।'
 }
 assert.deepEqual(await verifyHindiGemini(generate,env),{ok:true})
 assert.equal(calls,1)
 assert.deepEqual(await verifyHindiGemini(generate,{...env,APP_ENV:'production'}),{skipped:true})
 assert.deepEqual(await verifyHindiGemini(generate,{...env,GEMINI_API_KEY:''}),{skipped:true})
})
