const qualifiedStages=['Counselling','School Visit','Application','Document Verification','Admission Confirmed','Enrolled'];
const applicationStages=['Application','Document Verification','Admission Confirmed','Enrolled'];
const confirmedStages=['Admission Confirmed','Enrolled'];
export function aggregateAdmissionMetrics(leads=[]){
 const qualified=leads.filter(l=>qualifiedStages.includes(l.lead_status)).length;
 const applications=leads.filter(l=>applicationStages.includes(l.lead_status)).length;
 const confirmed=leads.filter(l=>confirmedStages.includes(l.lead_status)).length;
 const total=leads.length;
 return {uniqueEnquiries:total,qualifiedLeads:qualified,applications,confirmedAdmissions:confirmed,conversionRate:total?confirmed/total*100:null,schoolVisits:leads.filter(l=>!!l.slot).length,pendingFollowups:leads.filter(l=>!!l.next_followup_at).length,completedFollowups:leads.filter(l=>!!l.last).length,complaints:leads.filter(l=>l.intent==='complaint').length,openComplaints:leads.filter(l=>l.intent==='complaint'&&l.complaint_status!=='resolved').length};
}
export function filterRecordsByRange(records,from,to,field='created_at'){
 const start=new Date(from+'T00:00:00+05:30').getTime(),end=new Date(to+'T23:59:59.999+05:30').getTime();
 return records.filter(row=>{const value=Date.parse(row?.[field]);return Number.isFinite(value)&&value>=start&&value<=end});
}
