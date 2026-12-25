import test from 'node:test'
import assert from 'node:assert/strict'
import {rootCertificates} from 'node:tls'
import {postgresConnection,verifyBinding,POOLER_HOST,POOLER_USER,POOLER_ROLE,CA_PATH} from '../integrations/postgres-connection.mjs'
const school='6ffde531-247a-49b1-a07f-58db59e71c2f'
const base=`postgresql://${POOLER_USER}:synthetic@${POOLER_HOST}:5432/postgres`
const env={APP_ENV:'staging',SUPABASE_SCHOOL_ID:school,MISSION_DATABASE_URL:base}
const ca=rootCertificates[0]
const read=(path,encoding)=>{assert.equal(path,CA_PATH);assert.equal(encoding,'utf8');return ca}
test('exact pooler, CA and verified TLS options',()=>{const c=postgresConnection(env,read);assert.equal(c.expectedRole,POOLER_ROLE);assert.equal(c.options.ssl.ca,ca);assert.equal(c.options.ssl.rejectUnauthorized,true);assert.equal(c.options.ssl.servername,POOLER_HOST);assert.equal(c.options.ssl.checkServerIdentity('ignored',{subjectaltname:`DNS:${POOLER_HOST}`}),undefined);assert.equal(c.options.ssl.checkServerIdentity(POOLER_HOST,{subjectaltname:'DNS:wrong.example'}).code,'ERR_TLS_CERT_ALTNAME_INVALID')})
for(const [name,url] of Object.entries({host:base.replace('aws-0','aws-1'),port:base.replace(':5432',':6543'),suffix:base.replace('kvvwkgsjwqawppzpkgcw','other'),admin:base.replace(POOLER_USER,'postgres.kvvwkgsjwqawppzpkgcw'),password:base.replace(':synthetic',''),query:base+'?sslmode=disable',database:base.replace('/postgres','/other')}))test(`reject ${name}`,()=>assert.throws(()=>postgresConnection({...env,MISSION_DATABASE_URL:url},read)))
for(const key of ['STAGING_DB','SUPABASE_SECRET_KEY'])test(`reject ${key}`,()=>assert.throws(()=>postgresConnection({...env,[key]:'synthetic'},read)))
test('reject production pooler',()=>assert.throws(()=>postgresConnection({...env,APP_ENV:'production'},read)))
test('reject missing and malformed CA',()=>{assert.throws(()=>postgresConnection(env,()=>{throw Error('missing')}),/CA certificate/);assert.throws(()=>postgresConnection(env,()=> 'invalid'),/CA certificate/)})
test('direct configuration remains supported',()=>assert.equal(postgresConnection({...env,MISSION_DATABASE_URL:'postgresql://mission_example:synthetic@db.example.supabase.co:5432/postgres'}).expectedRole,'mission_example'))
test('actual current_user without suffix required',()=>{const b={school,environment:'staging',runtime_role:POOLER_ROLE};verifyBinding(b,school,'staging',POOLER_ROLE);assert.throws(()=>verifyBinding({...b,runtime_role:POOLER_USER},school,'staging',POOLER_ROLE));assert.throws(()=>verifyBinding({...b,runtime_role:'postgres'},school,'staging',POOLER_ROLE));assert.throws(()=>verifyBinding({...b,school:'other'},school,'staging',POOLER_ROLE));assert.throws(()=>verifyBinding(undefined,school,'staging',POOLER_ROLE))})

for(const suffix of ['?','?host=evil.example','?application_name=x','?sslmode=require','?port=6543','#'])test('reject delimiter '+suffix,()=>assert.throws(()=>postgresConnection({...env,MISSION_DATABASE_URL:base+suffix},read),/Invalid dedicated/))
test('actual Postgres.js effective options',async()=>{
 const {default:postgres}=await import('postgres')
 const {options}=postgresConnection(env,read)
 const sql=postgres(options)
 try{assert.deepEqual(sql.options.host,[POOLER_HOST]);assert.deepEqual(sql.options.port,[5432]);assert.equal(sql.options.ssl.rejectUnauthorized,true);assert.equal(sql.options.ssl.servername,POOLER_HOST);assert.equal(sql.options.ssl.ca,ca);assert.equal(sql.options.ssl.checkServerIdentity('ignored',{subjectaltname:'DNS:wrong.example'}).code,'ERR_TLS_CERT_ALTNAME_INVALID')}finally{await sql.end()}
})
test('driver failures cannot expose synthetic credentials',async()=>{
 const {schoolStore}=await import('../integrations/supabase-crm.mjs')
 const sql={begin:async()=>{throw Object.assign(Error(base),{code:500})},end:async()=>{throw Error(base)}}
 const store=schoolStore(sql,school,'staging',POOLER_ROLE)
 await assert.rejects(store.read('fixture'),{message:'School database operation failed'})
 await store.close()
 assert.throws(()=>postgresConnection({...env,MISSION_DATABASE_URL:base+'?secret=synthetic'},read),{message:'Invalid dedicated database configuration'})
})

test('only application-defined errors preserve public HTTP status, raw driver faults are redacted',async()=>{
 const {schoolStore}=await import('../integrations/supabase-crm.mjs')
 const {RequestError}=await import('../apps/api/flow.mjs')
 for(const code of [400,403,404,409]){
  const safe=new RequestError('Safe request error',code)
  const store=schoolStore({begin:async()=>{throw safe}},school,'staging',POOLER_ROLE)
  await assert.rejects(store.read('fixture'),{message:'Safe request error',code})
  const unsafe=schoolStore({begin:async()=>{throw Object.assign(Error(base),{code})}},school,'staging',POOLER_ROLE)
  await assert.rejects(unsafe.read('fixture'),{message:'School database operation failed'})
 }
})
