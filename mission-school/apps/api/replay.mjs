import {createHash} from 'node:crypto'
import {RequestError} from './flow.mjs'

// Only server-validated opaque UUIDs, never contact fields or request bodies.
function fingerprint(kind,id){
 return createHash('sha256').update(kind+':'+id.toLowerCase()).digest('hex')
}
export function keys(session,request){
 return [fingerprint('session',session),...(request?[fingerprint('request',request)]:[])]
}
export function rejectReplay(){
 throw new RequestError('Enquiry erased. Start a new family session.',409)
}
// Pending checks are transaction-local and must not enter state or retry jobs.
export const checkKeys=Symbol('intake replay check')

export function remember(db,lead,ids){
 db.intakeKeys??={}
 db.intakeKeys[lead]=[...new Set([...(db.intakeKeys[lead]||[]),...ids])]
}
export function retire(db,lead,previousRequests){
 const retired=new Set(db.erasedKeys)
 retired.add(fingerprint('session',lead.session_id))
 for(const key of db.intakeKeys?.[lead.id]||[])retired.add(key)
 // Include cached requests written before this guard was installed.
 for(const r of previousRequests)if(r.id===lead.id&&r.owner===lead.session_id)
  retired.add(fingerprint('request',r.key))
 db.erasedKeys=[...retired]
 if(db.intakeKeys)delete db.intakeKeys[lead.id]
}
