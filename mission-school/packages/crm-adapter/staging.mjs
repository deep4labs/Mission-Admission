import {checkKeys,rejectReplay} from '../../apps/api/replay.mjs'
// अGyan360 isolated staging store. A browser workspace can only address its own records.
import {DatabaseSync} from 'node:sqlite'
import {initial} from '../../apps/api/flow.mjs'
export function staging(path){
 const sql=new DatabaseSync(path)
 sql.exec(`
 PRAGMA foreign_keys=ON;
 PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS erased_intake_keys(fingerprint TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS workspaces(
   scope TEXT PRIMARY KEY, touched INTEGER NOT NULL, state TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS admission_leads(
   scope TEXT REFERENCES workspaces(scope) ON DELETE CASCADE,
   call_id TEXT NOT NULL, phone TEXT NOT NULL, student_class TEXT NOT NULL,
   status TEXT NOT NULL, updated_at TEXT NOT NULL, payload TEXT NOT NULL,
   PRIMARY KEY(scope,call_id));
 CREATE INDEX IF NOT EXISTS by_phone ON admission_leads(scope,phone);
 CREATE TABLE IF NOT EXISTS appointments(
   scope TEXT, call_id TEXT, slot TEXT NOT NULL,
   PRIMARY KEY(scope,call_id), UNIQUE(scope,slot),
   FOREIGN KEY(scope,call_id) REFERENCES admission_leads(scope,call_id) ON DELETE CASCADE);
 `)
 const find=sql.prepare('SELECT state FROM workspaces WHERE scope=?')
 const fetchRows=sql.prepare('SELECT call_id,payload FROM admission_leads WHERE scope=?')
 const upsert=sql.prepare(`INSERT INTO admission_leads VALUES(?,?,?,?,?,?,?)
 ON CONFLICT(scope,call_id) DO UPDATE SET phone=excluded.phone,student_class=excluded.student_class,
 status=excluded.status,updated_at=excluded.updated_at,payload=excluded.payload`)
 function read(scope){
 const row=find.get(scope)
 if(!row)return initial()
 return {...JSON.parse(row.state),mirror:Object.fromEntries(fetchRows.all(scope).map(r=>[r.call_id,JSON.parse(r.payload)]))}
 }
 function save(scope,{mirror,erasedKeys=[],[checkKeys]:checks=[],...state}){
 sql.exec('BEGIN IMMEDIATE')
 try{
 for(const key of checks)if(sql.prepare('SELECT 1 FROM erased_intake_keys WHERE fingerprint=?').get(key))rejectReplay()
 for(const key of erasedKeys)sql.prepare('INSERT OR IGNORE INTO erased_intake_keys VALUES(?)').run(key)
 if(!state.leads.length&&!state.outbox?.length){
 sql.prepare('DELETE FROM workspaces WHERE scope=?').run(scope)
 }else{
 sql.prepare('INSERT INTO workspaces VALUES(?,?,?) ON CONFLICT(scope) DO UPDATE SET touched=excluded.touched,state=excluded.state').run(scope,Date.now(),JSON.stringify(state))
 for(const old of fetchRows.all(scope)){
 if(!Object.hasOwn(mirror,old.call_id))sql.prepare('DELETE FROM admission_leads WHERE scope=? AND call_id=?').run(scope,old.call_id)
 }
 for(const l of Object.values(mirror)){
 if(l.consent_to_store!==true)throw Error('Missing consent')
 upsert.run(scope,l.call_id,l.phone,l.student_class,l.status,l.updated_at,JSON.stringify(l))
 if(l.tour_requested)sql.prepare('INSERT INTO appointments VALUES(?,?,?) ON CONFLICT(scope,call_id) DO UPDATE SET slot=excluded.slot').run(scope,l.call_id,l.tour_date_time)
 }
 }
 sql.exec('COMMIT')
 }catch(err){sql.exec('ROLLBACK');throw err}
 }
 return {read,save,close:()=>sql.close(),scopes:()=>sql.prepare('SELECT scope FROM workspaces').all().map(r=>r.scope)}
}
