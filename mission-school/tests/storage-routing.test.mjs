import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from '../apps/api/server.mjs'
import {postgresStore} from '../integrations/supabase-crm.mjs'

test('a missing or invalid PostgreSQL selection never falls back to a demo file',()=>{
 assert.throws(()=>build({APP_ENV:'staging',MISSION_STORAGE:'postgres',STAGING_DB:':memory:'}),/Missing dedicated/)
 assert.throws(()=>build({MISSION_STORAGE:'postgress'}),/Unsupported storage/)
 assert.throws(()=>build({APP_ENV:'production',STAGING_DB:':memory:'}),/Production HTTP disabled/)
})
test('dedicated database rejects non-TLS overrides, privileged logins and mixed stores before connecting',()=>{
 const env={APP_ENV:'staging',SUPABASE_SCHOOL_ID:crypto.randomUUID(),MISSION_DATABASE_URL:'postgresql://mission_test:fixture@db.example.supabase.co/postgres'}
 for(const override of [{STAGING_DB:':memory:'},{SUPABASE_SECRET_KEY:'fixture'},
  {MISSION_DATABASE_URL:env.MISSION_DATABASE_URL+'?sslmode=disable'},
  {MISSION_DATABASE_URL:env.MISSION_DATABASE_URL.replace('mission_test','postgres')},
  {MISSION_DATABASE_URL:'malformed'}]){
  assert.throws(()=>postgresStore({...env,...override}),/Invalid dedicated database configuration/)
 }
})


test('isolated automation write gate fails closed without dedicated staging PostgreSQL and Sheets',()=>{
 const run=crypto.randomUUID()
 assert.throws(()=>build({STAGING_AUTOMATION_TEST_RUN:run}),/Isolated automation tests require/)
 assert.throws(()=>build({APP_ENV:'staging',STAGING_AUTOMATION_TEST_RUN:run}),/Isolated automation tests require/)
})
test('disabled isolated test run rejects test routing and exact erase even with correct automation auth',async t=>{
 const token=crypto.randomUUID(),server=build({APP_ENV:'staging',AUTOMATION_TOKEN:token})
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(()=>new Promise(resolve=>server.close(resolve)))
 const base='http://127.0.0.1:'+server.address().port
 for(const path of ['wf/08','staging/automation/erase','staging/automation/readback']){
  const r=await fetch(base+'/api/'+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({test_run_id:crypto.randomUUID()})})
  assert.equal(r.status,403,path)
 }
})
