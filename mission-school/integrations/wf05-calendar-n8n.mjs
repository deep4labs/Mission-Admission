// Generates only additions to the existing inactive WF05 graph. No new workflow, scheduling, or provider calls here.
export function createWf05CalendarPatch(helperSource,{calendarId,pinnedCalendarId,credentialId,credentialName,durationMinutes=30}){
 if(typeof calendarId!=='string'||!/^[a-z0-9_-]{8,250}@group\.calendar\.google\.com$/i.test(calendarId)||calendarId!==pinnedCalendarId||!credentialId||!credentialName||!Number.isInteger(durationMinutes)||durationMinutes<1||durationMinutes>120)throw Error('Verified secondary QA target required')
 const helper=helperSource.replace(/^import \{createHash\} from 'node:crypto'\s*$/m,"const {createHash}=require('crypto')").replace(/^export /gm,'')
 if(helper.includes('import {createHash}')||!helper.includes("require('crypto')"))throw Error('Unexpected Calendar helper source')
 const cfg={mode:'synthetic-staging',approvedAppCreatedCalendar:true,calendarId,pinnedCalendarId,durationMinutes}
 const base='https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(calendarId)+'/events'
 const common=`\nconst base=${JSON.stringify(base)};\nconst current=$('Prepare QA Calendar').first().json;\nconst t=current.transition;\n`
 const prepare=helper+`\nconst request=$('Prepare request').first().json;\nconst confirmed=$input.first().json;\nif(!uuid(request.test_run_id))throw Error('Isolated staging run required');\nconst transition=prepareCalendarLifecycle(request,confirmed,${JSON.stringify(cfg)});\nreturn [{json:{confirmed,transition}}];`
 const plan=helper+common+`\nconst reply=$input.first().json;\nconst status=Number(reply.statusCode),event=reply.body;\nconst url=base+'/'+encodeURIComponent(t.eventId);\nconst noWrite=()=>[{json:{mutation:'none'}}];\nconst write=(method,destination,body,etag)=>[{json:{mutation:'write',method,url:destination,body,etag}}];\nif(t.action==='cancel'&&(status===404||status===410||status===200&&event?.id===t.eventId&&event.status==='cancelled'))return noWrite();\nif(status===200&&t.desired&&verified(t.desired,event))return noWrite();\nif(t.action==='book'){\n if(status!==404)throw Error('Calendar booking conflict or provider unavailable');\n return write('POST',base+'?sendUpdates=none',t.desired.body,null);\n}\nif(status!==200||!t.previous)throw Error('Calendar previous event unavailable');\nverifyCalendarEvent(t.previous,event);\nif(!exactEtag(event))throw Error('Calendar conditional mutation unavailable');\nif(t.action==='reschedule'){const {id,...body}=t.desired.body;return write('PATCH',url+'?sendUpdates=none',body,event.etag);}\nif(t.action==='cancel')return write('DELETE',url+'?sendUpdates=none',null,event.etag);\nthrow Error('Unknown QA Calendar action');`
 const verify=helper+common+`\nconst reply=$input.first().json,status=Number(reply.statusCode),event=reply.body;\nconst noWrite=$('Plan QA mutation').first().json.mutation==='none';\nif(t.action==='cancel'){\n if(!(status===404||status===410||status===200&&event?.id===t.eventId&&event.status==='cancelled'))throw Error('QA Calendar removal unconfirmed');\n return [{json:{...current.confirmed,calendar:{eventId:t.eventId,status:'cancelled',existing:noWrite}}}];\n}\nif(status!==200)throw Error('QA Calendar readback unavailable');\nverifyCalendarEvent(t.desired,event);\nreturn [{json:{...current.confirmed,calendar:{eventId:t.eventId,status:t.action==='book'?'booked':'rescheduled',existing:noWrite}}}];`
 const code=(name,jsCode,position)=>({name,type:'n8n-nodes-base.code',typeVersion:2,position,parameters:{mode:'runOnceForAllItems',language:'javaScript',jsCode}})
 const cond=(name,left,right,position)=>({name,type:'n8n-nodes-base.if',typeVersion:2.2,position,parameters:{conditions:{options:{caseSensitive:true,leftValue:'',typeValidation:'strict',version:2},conditions:[{leftValue:left,rightValue:right,operator:{type:'string',operation:'equals'}}],combinator:'and'},options:{}}})
 const auth={authentication:'predefinedCredentialType',nodeCredentialType:'googleCalendarOAuth2Api'}
 const readOptions={timeout:60000,response:{response:{fullResponse:true,neverError:true,responseFormat:'json'}}}
 const http=(name,parameters,position)=>({name,type:'n8n-nodes-base.httpRequest',typeVersion:4.2,position,parameters:{...auth,...parameters},credentials:{googleCalendarOAuth2Api:{id:credentialId,name:credentialName}}})
 const eventUrl="={{ "+JSON.stringify(base+"/")+" + encodeURIComponent($('Prepare QA Calendar').first().json.transition.eventId) }}"
 const nodes=[
 cond('QA Calendar?', "={{ Object.hasOwn($('Prepare request').first().json,'qa_visit_action')?'qa':'normal' }}",'qa',[560,192]),
 code('Return internal booking','return $input.all();',[820,368]),
 code('Prepare QA Calendar',prepare,[820,80]),
 http('Read existing QA event',{method:'GET',url:eventUrl,options:readOptions},[1080,80]),
 code('Plan QA mutation',plan,[1340,80]),
 cond('Provider write?',"={{ $json.mutation }}",'write',[1600,80]),
 http('Write QA event',{method:'={{ $json.method }}',url:'={{ $json.url }}',sendHeaders:'={{ !!$json.etag }}',specifyHeaders:'json',jsonHeaders:"={{ JSON.stringify($json.etag ? {'If-Match':$json.etag} : {}) }}",sendBody:"={{ $json.method!=='DELETE' }}",specifyBody:'json',jsonBody:'={{ JSON.stringify($json.body || {}) }}',options:{timeout:60000,response:{response:{fullResponse:true,neverError:true,responseFormat:'autodetect'}}}},[1860,-64]),
 http('Readback QA event',{method:'GET',url:eventUrl,options:readOptions},[2120,80]),
 code('Verify QA event',verify,[2380,80])
 ]
 const links=[['Visit booking','QA Calendar?',0],['QA Calendar?','Prepare QA Calendar',0],['QA Calendar?','Return internal booking',1],['Prepare QA Calendar','Read existing QA event',0],['Read existing QA event','Plan QA mutation',0],['Plan QA mutation','Provider write?',0],['Provider write?','Write QA event',0],['Provider write?','Readback QA event',1],['Write QA event','Readback QA event',0],['Readback QA event','Verify QA event',0]]
 return {nodes,operations:[...nodes.map(node=>({type:'addNode',node})),...links.map(([source,target,sourceIndex])=>({type:'addConnection',source,target,sourceIndex,targetIndex:0}))]}
}
