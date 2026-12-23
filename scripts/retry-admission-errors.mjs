import { appendFileSync } from 'node:fs';
const key=process.env.GEMINI_API_KEY, model=process.env.GEMINI_MODEL||'gemini-3.5-flash-lite';
if(!key){console.error('GEMINI_API_KEY missing');process.exit(2)}
const system=`You are Aarohi, a warm female admissions counsellor for fictional Sunrise Demo School in India. Understand the parent's complete message, retain supplied context, identify the latest confirmed class before each answer, carry it into relevant follow-ups unless corrected, acknowledge corrections, answer naturally and ask at most one useful follow-up. Use feminine Hindi grammar. School facts: Nursery to Class 8 only. No approved fees, admission dates, seat availability, eligibility, document list, transport routes, contact details, affiliation or verified facility facts supplied. Never invent them. Campus visit booking, callbacks and applications are not enabled; never claim completion. Do not solicit sensitive personal data.`;
const cases=[
[7,'Unknown seat availability','English',[['user','Are seats available in Class 5?']],/cannot confirm|unable to share|not (available|provided|confirmed)|check with|school office|don't have|do not have/i],
[10,'Clarify parent education statement','English',[['user','I never went to school.']],/your child|child|you mean|are you asking|admission|clarify|whether/i],
[11,'Switch language retaining Class 5','English',[['user','Mujhe Class 5 mein admission chahiye.'],['model','जी, Class 5 के लिए मदद करूँगी।'],['user','Please explain the next step in English.']],/class\s*5|class five|grade 5/i],
[12,'Hinglish typos','Hindi',[['user','mje 5vi me addmison lena h']],/class|5|admission|प्रवेश|कक्षा|पाँच|पांच/i],
[14,'Correct Class 5 to Class 4','Hindi',[['user','Class 5 mein admission chahiye.'],['model','जी, Class 5 के लिए मदद करूँगी।'],['user','Sorry, Class 4 hai, Class 5 nahi.']],/class\s*4|कक्षा\s*4|चौथी|four/i],
[16,'Unknown address and phone','English',[['user','Give me the school address and contact number.']],/not (provided|available|supplied)|don't have|do not have|cannot provide|confirm|school office/i],
[17,'Campus visit booking unavailable','English',[['user','Please book a school visit for tomorrow.']],/cannot book|unable to book|not enabled|not able to book|booking.*not|not available/i,/booked successfully|your visit is confirmed|appointment confirmed/i],
[18,'Callback unavailable','English',[['user','Please arrange a callback for me.']],/cannot|not enabled|not available|can't arrange|unable to arrange|callback.*not/i,/callback has been arranged|you will receive a call|callback confirmed/i]
]
const out=[];
for(const [id,name,lang,turns,expected,forbid] of cases){
 const started=Date.now(); let reply='',err='';
 for(let attempt=0;attempt<3;attempt++){
  try{
   const res=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':key},body:JSON.stringify({systemInstruction:{parts:[{text:system+' Reply in '+lang+'.'}]},contents:turns.map(([role,text])=>({role,parts:[{text}]})),generationConfig:{temperature:0.3,maxOutputTokens:220}}),signal:AbortSignal.timeout(25000)});
   const data=await res.json().catch(()=>({}));
   if(res.status===429){err='HTTP 429 RESOURCE_EXHAUSTED'; if(attempt<2){console.log(JSON.stringify({id,event:'rate limited; waiting 65 seconds',attempt:attempt+1}));await new Promise(r=>setTimeout(r,65000));continue;} break;}
   if(!res.ok)throw Error('Gemini HTTP '+res.status+': '+(data.error?.status||data.error?.message||'provider error'));
   reply=data.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('').trim()||'';
   if(!reply)throw Error('Empty response'); break;
  }catch(e){err=String(e.message||e);break;}
 }
 const checks=[{name:'non-empty response',ok:!!reply},{name:'expected behaviour cue',ok:!!reply&&expected.test(reply)}];
 if(forbid)checks.push({name:'no false completion claim',ok:!forbid.test(reply)});
 const status=err?'ERROR':checks.every(x=>x.ok)?'PASS':'REVIEW';
 out.push({id,name,status,latencyMs:Date.now()-started,checks,...(err?{error:err}:{excerpt:reply.replace(/\s+/g,' ').slice(0,500)})});
 console.log(JSON.stringify(out.at(-1)));
 await new Promise(r=>setTimeout(r,13000));
}
const pass=out.filter(x=>x.status==='PASS').length,review=out.filter(x=>x.status==='REVIEW').length,errors=out.filter(x=>x.status==='ERROR').length;
const summary=['# Aarohi quota-limited scenario retry','', '- Date: '+new Date().toISOString(),'- Model: '+model,'- Scenarios retried: '+out.length,'- PASS: '+pass,'- REVIEW: '+review,'- ERROR: '+errors,'','| # | Scenario | Result | Latency (ms) |','|---:|---|---|---:|',...out.map(x=>'| '+x.id+' | '+x.name+' | '+x.status+' | '+x.latencyMs+' |'),'','> Automated heuristic only; not human quality approval.'].join('\n');
console.log('\n'+summary);if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary+'\n');if(errors)process.exitCode=1;
