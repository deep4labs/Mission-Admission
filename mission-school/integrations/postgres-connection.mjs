import {readFileSync} from 'node:fs'
import {X509Certificate} from 'node:crypto'
import {checkServerIdentity} from 'node:tls'

export const POOLER_HOST='aws-0-ap-northeast-1.pooler.supabase.com'
export const POOLER_ROLE='mission_school_staging'
export const POOLER_USER=POOLER_ROLE+'.kvvwkgsjwqawppzpkgcw'
export const CA_PATH='/etc/secrets/supabase-ca.crt'
export function postgresConnection(env,readCA=readFileSync){
 const invalid=()=>{throw Error('Invalid dedicated database configuration')}
 let url
 const raw=env.MISSION_DATABASE_URL
 if(typeof raw!=='string'||/[?#\s]/.test(raw))invalid()
 try{url=new URL(raw)}catch{invalid()}
 const direct=/^db\.[a-z0-9]+\.supabase\.co$/.test(url.hostname)&&/^mission_[a-z0-9_]+$/.test(url.username)
 const pooled=env.APP_ENV==='staging'&&url.hostname===POOLER_HOST&&url.port==='5432'&&url.username===POOLER_USER&&url.pathname==='/postgres'
 if(!['staging','production'].includes(env.APP_ENV)||!(direct||pooled)||url.protocol!=='postgresql:'||url.search||url.hash||!url.password||!/^([0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12})$/.test(env.SUPABASE_SCHOOL_ID||'')||env.STAGING_DB||env.SUPABASE_SECRET_KEY)invalid()
 const ssl={rejectUnauthorized:true}
 if(pooled){
  let ca
  try{ca=readCA(CA_PATH,'utf8');if(!new X509Certificate(ca).ca)throw Error('Not a CA')}catch{throw Error('Supabase CA certificate missing or invalid')}
  Object.assign(ssl,{ca,servername:POOLER_HOST,checkServerIdentity:(_host,cert)=>checkServerIdentity(POOLER_HOST,cert)})
 }
 let password
 try{password=decodeURIComponent(url.password)}catch{invalid()}
 if(!password||url.pathname!=='/postgres'||(url.port&&url.port!=='5432'))invalid()
 return {options:{host:url.hostname,port:5432,database:'postgres',username:url.username,password,ssl,max:4,connect_timeout:8,idle_timeout:20,debug:false,onnotice:()=>{},onparameter:()=>{}},expectedRole:pooled?POOLER_ROLE:url.username}
}
export function verifyBinding(binding,school,environment,expectedRole){
 if(expectedRole&&binding?.runtime_role!==expectedRole)throw Error('Database runtime role mismatch')
 if(binding?.school!==school||binding?.environment!==environment)throw Error('School database binding mismatch')
}
