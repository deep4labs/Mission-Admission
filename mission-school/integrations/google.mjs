import {renderOidcToken} from './render-oidc.mjs'
import {createSign,createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import headers from './headers.json' with {type:'json'}
import {families,stages} from '../apps/api/flow.mjs'
import {grades,sessions} from '../packages/school-knowledge/demo.mjs'
const pin='33964e6f26bdea0f72a6a6d95bb0853e519546fb1257e8e5fd03ec9ed6a79912'
export const authorized=id=>typeof id==='string'&&createHash('sha256').update(id).digest('hex')===pin
export function sheetRow(l){
 const i=families.indexOf(l.parent_name)
 if(i<0||!grades.includes(l.grade_interest)||!sessions.includes(l.academic_session)||!stages.includes(l.lead_status)||l.source_branch_or_env!=='demo'||l.consent_flag!==true||!/^([0-9a-f-]{36})$/.test(l.id))throw Error('Synthetic staging only')
 const language={hi:'Hindi',en:'English',hinglish:'Hinglish'}[l.language]
 if(!language)throw Error('Unknown language')
 const date=v=>new Date(v).toISOString()
 return [date(l.created_at),'demo-'+l.id,'अGyan360 · Sunrise Demo School',language,l.parent_name,'TEST-'+(i===4?0:i),l.grade_interest,'',!!l.slot,l.slot?date(l.slot):'',l.intent==='complaint'?'Complaint':l.intent==='followup'?'Follow-up':'Admissions',!!l.assigned_counsellor,l.grade_interest+' · '+l.academic_session+' · '+(l.intent==='complaint'?'Sample complaint · '+l.complaint_category+' · ':l.intent==='followup'?'Sample follow-up · ':'')+(l.preferred_contact_channel==='none'?'No contact':'Demo only'),l.lead_status,'','','','','','Disabled',false,true,'',!!l.slot,false,stages.indexOf(l.lead_status)>=6]
}
export async function sync(client,lead,remove=false){
 if(remove&&!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(lead?.id||''))throw Error('Invalid synthetic lead ID')
 const row=remove?null:sheetRow(lead),key=remove?'demo-'+lead.id:row[1]
 const all=await client.read()
 if(JSON.stringify(all[0])!==JSON.stringify(headers))throw Error('Schema mismatch')
 const matches=all.flatMap((r,i)=>r[1]===key?[i]:[])
 if(matches.length>1)throw Error('Multiple rows require review')
 const idx=matches[0]??all.length
 if(idx>=999)throw Error('Staging capacity')
 const same=JSON.stringify(all[idx])===JSON.stringify(row)
 if(remove&&matches.length===0)return 'absent'
 if(!remove&&same)return 'duplicate'
 await client.write(idx+1,remove?Array(26).fill(''):row)
 const check=(await client.read()).filter(r=>r[1]===key)
 if(remove?check.length:check.length!==1||JSON.stringify(check[0])!==JSON.stringify(row))throw Error('Unconfirmed CRM write')
 return remove?'removed':matches.length?'updated':'created'
}
const encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url')
export const secretFile='/etc/secrets/mission-school-staging-google.json'
export function hasGoogleIdentity(env){return !!(env.GOOGLE_APPLICATION_CREDENTIALS||env.STAGING_GOOGLE_ACCOUNT||env.STAGING_GOOGLE_ACCOUNT_FILE)}
export function google(env,request=fetch,read=readFileSync){
 const id=env.STAGING_SHEET_ID
 if(!authorized(id)||env.APP_ENV!=='staging')throw Error('Disabled')
 const oidc=env.GOOGLE_APPLICATION_CREDENTIALS?renderOidcToken(env,request):null
 if(!oidc&&!hasGoogleIdentity(env))throw Error('Dedicated staging Google identity missing')
 let serviceKey=null
 if(!oidc){
  try{
   if(env.STAGING_GOOGLE_ACCOUNT_FILE&&env.STAGING_GOOGLE_ACCOUNT_FILE!==secretFile)throw Error()
   if(env.STAGING_GOOGLE_ACCOUNT_FILE&&env.STAGING_GOOGLE_ACCOUNT)throw Error()
   serviceKey=JSON.parse(env.STAGING_GOOGLE_ACCOUNT_FILE?read(secretFile,'utf8'):env.STAGING_GOOGLE_ACCOUNT)
   if(serviceKey?.type!=='service_account'||!serviceKey.client_email?.endsWith('.iam.gserviceaccount.com')||!serviceKey.private_key?.includes('PRIVATE KEY'))throw Error()
  }catch{throw Error('Invalid dedicated staging service identity')}
 }
 const origin='https://oauth2.googleapis.com/token'
 let access,expires=0
 async function token(){
 if(oidc)return oidc()
 const {client_email,private_key}=serviceKey
 const now=Math.floor(Date.now()/1000)
 if(access&&expires>now)return access
 const claims={iss:client_email,scope:'https://www.googleapis.com/auth/spreadsheets',aud:origin,iat:now,exp:now+600}
 const signing=encode({alg:'RS256',typ:'JWT'})+'.'+encode(claims)
 const signature=createSign('RSA-SHA256').update(signing).sign(private_key,'base64url')
 const res=await request(origin,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:signing+'.'+signature})})
 if(!res.ok)throw Error('Google authorization')
 access=(await res.json()).access_token
 if(!access)throw Error('No token')
 expires=now+480
 return access
 }
 async function values(range,row){
 const res=await request('https://sheets.googleapis.com/v4/spreadsheets/'+id+'/values/Admission_Leads!'+range+(row?'?valueInputOption=RAW':'?valueRenderOption=UNFORMATTED_VALUE'),{method:row?'PUT':'GET',redirect:'error',headers:{authorization:'Bearer '+await token(),'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),body:row?JSON.stringify({values:[row]}):undefined})
 if(!res.ok)throw Error('Sheet unavailable')
 return (await res.json()).values
 }
 return {read:()=>values('A1:Z1000'),write:(n,row)=>values('A'+n+':Z'+n,row)}
}
