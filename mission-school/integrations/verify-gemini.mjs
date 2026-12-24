const prompt='नमस्ते, मुझे कक्षा 5 में प्रवेश के बारे में जानकारी चाहिए। कृपया प्रवेश प्रक्रिया समझाइए।'
export async function verifyHindiGemini(generate,env=process.env){
 if(env.APP_ENV!=='staging'||env.GEMINI_VERIFY_ON_STARTUP!=='true'||!env.GEMINI_API_KEY||!env.GEMINI_MODEL)return {skipped:true}
 const reply=await generate({language:'hi',mode:'text'},[{role:'user',parts:[{text:prompt}]}])
 if(typeof reply!=='string'||!reply.trim()||!/[\u0900-\u097F]/.test(reply))throw Error('Gemini Hindi response not confirmed')
 return {ok:true}
}
