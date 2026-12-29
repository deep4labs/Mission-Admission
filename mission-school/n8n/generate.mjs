import {writeFileSync} from 'node:fs'
const names=['Lead intake','Aarohi counselling','Due reminders','Counsellor handoff','Visit booking','Missed call','Retry sync','Demo report','Stop contact','Reconciliation']
const session_id='00000000-0000-4000-8000-000000000001'
const lead={session_id,parent:'Mira Demo',grade:'Class 5',intent:'enquiry',session:'2027–28',language:'hi',consent:true,channel:'email'}
const ref={session_id,id:'USE_WF01_RESULT_ID'}
const examples=[lead,{language:'hi',history:[{role:'user',text:'कक्षा 5 में दाखिला चाहिए'}]}, {},{...ref,owner:'Anita'},{...ref,slot:'USE_AVAILABLE_SLOT'},{...lead,parent:'Dev Demo',session_id:session_id.slice(0,-1)+'2'}, {},{},ref,{}]
for(const [i,title] of names.entries()){
 const num=String(i+1).padStart(2,'0'),name='अGyan360 WF'+num+' '+title
 const scheduled=[3,7,10].includes(i+1)
 const example=scheduled?{}:{...examples[i],request_id:crypto.randomUUID()}
 const node=(type,name,version,x,parameters,notes)=>({id:crypto.randomUUID(),name,type:'n8n-nodes-base.'+type,typeVersion:version,position:[x,0],parameters,notes,notesInFlow:true})
 const start=scheduled?node('scheduleTrigger','Schedule',1.2,0,{rule:{interval:[{field:'minutes',minutesInterval:30}]}},'Every 30 minutes on an isolated demo only'):
 {...node('webhook','Receive',2,0,{httpMethod:'POST',authentication:'headerAuth',responseMode:'lastNode',path:'agyan360-demo-'+num,options:{}},'Use an inbound Header Auth credential'),webhookId:crypto.randomUUID()}
 const validate=node('code','Prepare request',2,260,{jsCode:scheduled?
 "const n=String($execution.id);if(!/^\\d+$/.test(n)||BigInt(n)>281474976710655n)throw Error('Invalid execution ID');const hex=BigInt(n).toString(16).padStart(12,'0');return [{json:{request_id:'00000000-0000-4000-8000-'+hex}}]":
 "const b=$input.first().json.body;if(!b||typeof b.request_id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(b.request_id))throw Error('Request ID required');return [{json:b}]"},'Keep the request ID stable on retry')
 const call={...node('httpRequest',title,4.2,520,{method:'POST',url:'https://demo.invalid/api/wf/'+num,authentication:'genericCredentialType',genericAuthType:'httpHeaderAuth',sendBody:true,specifyBody:'json',jsonBody:'={{ JSON.stringify($json) }}',options:{timeout:120000}},'API enforces permissions, validation and consent'),retryOnFail:true,maxTries:2,waitBetweenTries:2000}
 const note=node('stickyNote','Setup',1,0,{content:'## '+name+'\nSet demo host and Header Auth. Fail closed after two attempts. Synthetic input only.\n'+JSON.stringify(example),width:720,height:240},'Setup');note.position=[0,-340]
 const edge=n=>({main:[[{node:n.name,type:'main',index:0}]]})
 const flow={name,nodes:[start,validate,call,note],connections:{[start.name]:edge(validate),[validate.name]:edge(call)},active:false,settings:{executionOrder:'v1',timezone:'Asia/Kolkata',saveDataSuccessExecution:'none',saveDataErrorExecution:'none',saveManualExecutions:false,saveExecutionProgress:false}}
 writeFileSync('n8n/workflows/WF'+num+'.json',JSON.stringify(flow,null,2))
}
