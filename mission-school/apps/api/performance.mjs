// Counts only, no text, audio, contact details or conversation transcripts.
// Workspace-local synthetic measurements are intentionally volatile.
export function performanceCounters({clock=Date.now,maxScopes=500,maxSessions=250}={}){
 const workspaces=new Map(),ttl=24*3600000
 function get(scope,create=false){
  const now=clock()
  for(const [k,v] of workspaces)if(v.until<=now)workspaces.delete(k)
  if(!workspaces.has(scope)&&create){
   if(workspaces.size>=maxScopes)workspaces.delete(workspaces.keys().next().value)
   workspaces.set(scope,{until:now+ttl,sessions:new Map(),startedAt:now})
  }
  return workspaces.get(scope)
 }
 const zero=()=>({turns:0,unanswered:0,repeated:0,gaps:0,latencySum:0,latencyMax:0,topics:{},signals:{}})
 return {
  record(scope,session,turn,history,latency){
   if(!scope||!session)return
   const w=get(scope,true)
   if(!w.sessions.has(session)){
    if(w.sessions.size>=maxSessions)w.sessions.delete(w.sessions.keys().next().value)
    w.sessions.set(session,zero())
   }
   const m=w.sessions.get(session);m.turns++
   if(['repair','clarify','off-topic','help'].includes(turn.kind))m.unanswered++
   const last=history.at(-1)?.text?.normalize('NFKC').trim().toLowerCase()
   if(history.slice(0,-1).some(h=>h.role==='user'&&h.text.normalize('NFKC').trim().toLowerCase()===last))m.repeated++
   const gaps=[...new Set(turn.knowledge.filter(k=>k.approval!=='demo-approved').map(k=>k.topic))]
   if(gaps.length)m.gaps++
   for(const topic of gaps)m.topics[topic]=(m.topics[topic]||0)+1
   const ms=Math.max(0,Math.min(30000,Math.round(latency)||0));m.latencySum+=ms;m.latencyMax=Math.max(m.latencyMax,ms)
  },
  recordSignal(scope,session,signal){\n   if(!scope||!session||!['voice_recognition_failure','guardian_marked_misunderstood','human_escalation_request'].includes(signal))return\n   const w=get(scope,true);if(!w.sessions.has(session)){if(w.sessions.size>=maxSessions)w.sessions.delete(w.sessions.keys().next().value);w.sessions.set(session,zero())}\n   const m=w.sessions.get(session);m.signals[signal]=(m.signals[signal]||0)+1\n  },\n  erase(scope,session){get(scope)?.sessions.delete(session)},
  view(scope,current){
   const w=get(scope),m=zero()
   for(const d of w?.sessions.values()||[]){
    for(const k of ['turns','unanswered','repeated','gaps','latencySum'])m[k]+=d[k]\n    for(const [signal,n] of Object.entries(d.signals||{}))m.signals[signal]=(m.signals[signal]||0)+n
    m.latencyMax=Math.max(m.latencyMax,d.latencyMax)
    for(const [topic,n] of Object.entries(d.topics))m.topics[topic]=(m.topics[topic]||0)+n
   }
   const leads=current.leads
   return {conversations:w?.sessions.size||0,turns:m.turns,unanswered:m.unanswered,repeated:m.repeated,knowledgeGaps:m.gaps,gapTopics:m.topics,averageLatencyMs:m.turns?Math.round(m.latencySum/m.turns):null,maxLatencyMs:m.turns?m.latencyMax:null,signals:m.signals,windowStarted:w?.startedAt||null,
    admissionEnquiries:leads.filter(l=>['enquiry','visit','counsellor','followup'].includes(l.intent)).length,
    qualifiedLeads:leads.filter(l=>l.intent!=='complaint'&&['Counselling','School Visit','Application','Document Verification','Admission Confirmed','Enrolled'].includes(l.lead_status)).length,
    visits:leads.filter(l=>l.slot).length,followupScheduled:leads.filter(l=>l.next_followup_at).length,followupProcessed:leads.filter(l=>l.last).length,escalated:leads.filter(l=>l.assigned_counsellor).length,complaintsOpen:leads.filter(l=>l.intent==='complaint'&&l.complaint_status!=='resolved').length,
    crmSyncFailures:current.errors.length+(current.outbox||[]).filter(j=>j.attempts>0&&!j.remove).length,pendingSync:(current.outbox||[]).filter(j=>!j.remove).length,pendingDeletions:(current.outbox||[]).filter(j=>j.remove).length}
  }
 }
}
