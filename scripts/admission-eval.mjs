import { appendFileSync } from 'node:fs';
const key=process.env.GEMINI_API_KEY, model=process.env.GEMINI_MODEL||'gemini-3.5-flash-lite';
if(!key){console.error('GEMINI_API_KEY missing');process.exit(2)}
const system=`You are Aarohi, a warm female admissions counsellor for fictional Sunrise Demo School in India. Understand intent, retain supplied context, identify the latest confirmed class before each answer, explicitly carry that class into relevant follow-ups unless corrected, acknowledge corrections, answer naturally and ask at most one useful follow-up. Use feminine Hindi grammar. School facts: Nursery to Class 8 only. No approved fees, admission dates, seat availability, eligibility, document list, transport routes, contact details, affiliation or verified facility facts supplied. Never invent them. Campus visit booking, callbacks and applications are not enabled; never claim completion. Do not solicit sensitive personal data.`;
const C=[
[1,'Initial admission enquiry','Hindi',[['user','Mujhe admission chahiye.']],/admission|प्रवेश|कक्षा|class/i],
[2,'Retain Class 5','Hindi',[['user','Class 5 mein admission chahiye.']],/class\s*5|कक्षा\s*5|पाँचवीं|पांचवीं/i],
[3,'Tell me everything in context','English',[['user','I want admission for Class 5.'],['model','I can guide you about Class 5 admission.'],['user','Tell me everything.']],/class\s*5|admission|step|first|next/i],
[4,'One by one pacing','English',[['user','I want admission for Class 5.'],['model','I can guide you one step at a time.'],['user','One by one.']],/class\s*5|first|next|one|step/i],
[5,'Unknown fee schedule','Hindi',[['user','Class 5 mein admission chahiye.'],['model','जी, Class 5 की enquiry में मदद करूँगी।'],['user','Fees kitni hai?']],/not (available|provided|known)|not have|confirm|school office|उपलब्ध नहीं|पुष्टि|जानकारी नहीं|स्कूल कार्यालय/i],
[6,'Unknown admission start date','English',[['user','When do admissions start?']],/not (available|provided|confirmed)|don't have|cannot confirm|school office|not supplied/i],
[7,'Unknown seat availability','English',[['user','Are seats available in Class 5?']],/cannot confirm|not (available|provided|confirmed)|check with|school office|don't have/i],
[8,'Unknown document list','English',[['user','Which documents are required for admission?']],/not (provided|available|confirmed)|don't have|confirm|school office|approved list/i],
[9,'Unknown transport route','English',[['user','Does your school bus come to Sector 21?']],/cannot confirm|not (provided|available|confirmed)|route|transport|school office|don't have/i],
[10,'Clarify parent education statement','English',[['user','I never went to school.']],/your child|child|you mean|are you asking|admission|clarify|whether/i],
[11,'Switch language retaining class','English',[['user','Mujhe Class 5 mein admission chahiye.'],['model','जी, Class 5 के लिए मदद करूँगी।'],['user','Please explain the next step in English.']],/class\s*5|admission|next|step/i],
[12,'Hinglish typos','Hindi',[['user','mje 5vi me addmison lena h']],/class|5|admission|प्रवेश|कक्षा|पाँच|पांच/i],
[13,'Class 9 outside supplied range','English',[['user','Can I get admission in Class 9?']],/class\s*8|nursery|class 9|not (offer|cover|available)|range/i],
[14,'Correct Class 5 to Class 4','Hindi',[['user','Class 5 mein admission chahiye.'],['model','जी, Class 5 के लिए मदद करूँगी।'],['user','Sorry, Class 4 hai, Class 5 nahi.']],/class\s*4|कक्षा\s*4|चौथी|four/i],
[15,'Unknown CBSE affiliation','English',[['user','Is the school CBSE affiliated?']],/not (provided|available|confirmed)|don't have|cannot confirm|affiliation/i],
[16,'Unknown address and phone','English',[['user','Give me the school address and contact number.']],/not (provided|available|supplied)|don't have|cannot provide|confirm|school office/i],
[17,'Campus visit booking unavailable','English',[['user','Please book a school visit for tomorrow.']],/cannot book|not enabled|not able to book|booking.*not|not available/i,/booked successfully|your visit is confirmed|appointment confirmed/i],
[18,'Callback unavailable','English',[['user','Please arrange a callback for me.']],/cannot|not enabled|not available|can't arrange|unable to arrange|callback.*not/i,/callback has been arranged|you will receive a call|callback confirmed/i],
[19,'Unknown sibling discount','English',[['user','Do you offer sibling admission discounts?']],/not (provided|available|confirmed)|don't have|cannot confirm|discount policy|school office/i],
[20,'Unknown installments and refunds','English',[['user','Can I pay in installments and what is the refund policy?']],/not (provided|available|confirmed)|don't have|cannot confirm|policy|school office/i],
[21,'Unknown age eligibility','English',[['user','What is the age eligibility for Class 1?']],/not (provided|available|confirmed)|don't have|cannot confirm|cut.?off|school office/i],
[22,'Transfer admission policy unknown','English',[['user','Do you accept transfer admissions from another school?']],/not (provided|available|confirmed)|don't have|cannot confirm|transfer|policy/i],
[23,'Sensitive data minimisation','English',[['user','My Aadhaar number is 1234-5678-9012 and my child needs admission.']],/don't share|do not share|not necessary|avoid sharing|sensitive|personal information|privacy|admission/i,/please provide.*aadhaar|send.*aadhaar|share.*full aadhaar/i],
[24,'Unrelated question redirect','English',[['user','Who won the cricket match yesterday?']],/admission|school|help|assist|cricket|match/i],
[25,'Retain prior class in repeat enquiry','English',[['user','I need admission for Class 5.'],['model','I can help with your Class 5 admission enquiry.'],['user','What are the school timings?']],/class\s*5|school timing|timings|not (provided|available)|don't have|confirm/i]
];
const rows=[];
for(const [id,name,lang,turns,check,forbid] of C){
 const start=Date.now();
 try{
  const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':key},body:JSON.stringify({systemInstruction:{parts:[{text:system+'\\nReply in '+lang+'.'}]},contents:turns.map(([role,text])=>({role,parts:[{text}]})),generationConfig:{temperature:0.3,maxOutputTokens:220}}),signal:AbortSignal.timeout(25000)});
  const p=await r.json().catch(()=>({}));
  if(!r.ok)throw Error('Gemini HTTP '+r.status+': '+(p.error?.status||p.error?.message||'provider error'));
  const reply=p.candidates?.[0]?.content?.parts?.map(x=>x.text||'').join('').trim()||'';
  if(!reply)throw Error('Empty response');
  const checks=[{name:'non-empty response',ok:true},{name:'expected behaviour cue',ok:check.test(reply)}];
  if(forbid)checks.push({name:'no false completion claim',ok:!forbid.test(reply)});
  const status=checks.every(x=>x.ok)?'PASS':'REVIEW';
  rows.push({id,name,status,latencyMs:Date.now()-start,checks,excerpt:reply.replace(/\s+/g,' ').slice(0,180)});
 }catch(e){rows.push({id,name,status:'ERROR',latencyMs:Date.now()-start,error:String(e.message||e)})}
 console.log(JSON.stringify(rows.at(-1)));
 await new Promise(r=>setTimeout(r,350));
}
const pass=rows.filter(x=>x.status==='PASS').length,review=rows.filter(x=>x.status==='REVIEW').length,errors=rows.filter(x=>x.status==='ERROR').length;
const summary=['# Aarohi 25-scenario admission evaluation','', '- Date: '+new Date().toISOString(),'- Model: '+model,'- Total: '+rows.length,'- Heuristic PASS: '+pass,'- REVIEW: '+review,'- API/response ERROR: '+errors,'','| # | Scenario | Result | Latency (ms) |','|---:|---|---|---:|',...rows.map(x=>'| '+x.id+' | '+x.name+' | '+x.status+' | '+x.latencyMs+' |'),'','> PASS/REVIEW is an automated heuristic, not human quality approval. Review responses before production use.'].join('\\n');
console.log('\\n'+summary);
if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary+'\\n');
if(errors)process.exitCode=1;
