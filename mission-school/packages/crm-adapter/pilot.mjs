export function normalize(phone,email){
 const digits=phone.replace(/[ ()-]/g,'').replace(/^(?:\+91|91|0)(?=[6-9]\d{9}$)/,'')
 if(digits&&!/^[6-9]\d{9}$/.test(digits))throw Error('phone')
 return {phone:digits,email:email.trim().toLowerCase()}
}
export function match(rows,c){
 const hits=rows.filter(x=>x.session_id===c.session_id||c.phone&&x.phone===c.phone||c.email&&x.email===c.email)
 if(!hits.length)return 'new'
 return hits.length===1&&['session_id','phone','email','parent_name','student_name','academic_session','grade_interest'].every(k=>hits[0][k]===c[k])?'duplicate':'conflict'
}
export function pilot(l){
 if(!l.consent_flag)throw Error('consent')
 return {schema_version:'1.0',action:'post_call',call_id:l.id,language:{hi:'Hindi',en:'English',hinglish:'Hinglish'}[l.language],
 parent_name:l.parent_name,phone:l.phone,student_class:l.grade_interest,locality:'',tour_requested:!!l.slot,tour_date_time:l.slot||'',
 callback_requested:!!l.assigned_counsellor&&l.preferred_contact_channel==='phone',consent_to_store:true,summary:l.summary,faq_topic:'Admissions',escalation_needed:!!l.assigned_counsellor}
}
export async function relay(l,env,send=fetch){
 if(l.source_branch_or_env==='demo'||!env.CRM_ENDPOINT||!env.AAROHI_PHASE1_WEBHOOK_SECRET||env.CRM_VERIFIED!=='yes')throw Error('TODO_VERIFY_CRM_ENDPOINT')
 if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(env.CRM_ENDPOINT))throw Error('endpoint')
 const r=await send(env.CRM_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...pilot(l),webhook_secret:env.AAROHI_PHASE1_WEBHOOK_SECRET}),signal:AbortSignal.timeout(15000),redirect:'manual'})
 let result=r
 if(r.status===302){
 const url=new URL(r.headers.get('location'))
 if(url.origin!=='https://script.googleusercontent.com')throw Error('redirect')
 result=await send(url,{redirect:'error',signal:AbortSignal.timeout(10000)})
 }
 const data=await result.json()
 if(!result.ok||data.ok!==true||data.call_id!==l.id)throw Error('reconcile')
 return data
}
