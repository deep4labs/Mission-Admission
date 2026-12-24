import {readFileSync} from 'node:fs'

const STS='https://sts.googleapis.com/v1/token'
const SHEETS='https://www.googleapis.com/auth/spreadsheets'

/**
 * Exchanges Render-managed OIDC credentials for a short-lived, Sheets-scoped
 * Google service-account token. Never logs or persists the subject token.
 * Render supplies GOOGLE_APPLICATION_CREDENTIALS on supported workspaces.
 */
export function renderOidcToken(env,request=fetch,read=readFileSync){
  if(env.APP_ENV!=='staging'||!env.GOOGLE_APPLICATION_CREDENTIALS||
     !env.GCP_SERVICE_ACCOUNT_EMAIL||!env.GCP_WORKLOAD_IDENTITY_PROVIDER)
    throw Error('Staging Google identity is not configured')

  const config=JSON.parse(read(env.GOOGLE_APPLICATION_CREDENTIALS,'utf8'))
  if(config.type!=='external_account'||
     config.token_url!==STS||
     config.subject_token_type!=='urn:ietf:params:oauth:token-type:jwt'||
     !/^\/\/iam\.googleapis\.com\/projects\/\d+\/locations\/global\/workloadIdentityPools\/[-\w]+\/providers\/[-\w]+$/.test(config.audience)||
     !config.credential_source?.file)
    throw Error('Untrusted Google credential configuration')

  const provider=env.GCP_WORKLOAD_IDENTITY_PROVIDER.replace(/^https:\/\/iam\.googleapis\.com\//,'')
  if(config.audience!=='//iam.googleapis.com/'+provider)
    throw Error('Staging Google identity provider mismatch')

  const uri=new URL(config.service_account_impersonation_url||'')
  const prefix='/v1/projects/-/serviceAccounts/'
  if(uri.protocol!=='https:'||uri.hostname!=='iamcredentials.googleapis.com'||
     !uri.pathname.startsWith(prefix)||
     decodeURIComponent(uri.pathname.slice(prefix.length))!==env.GCP_SERVICE_ACCOUNT_EMAIL+':generateAccessToken'||
     uri.search||uri.hash)
    throw Error('Staging service-account mismatch')

  let cached=null,expiry=0
  return async function getToken(){
    if(cached&&Date.now()<expiry-60000)return cached
    const subject=read(config.credential_source.file,'utf8').trim()
    if(!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(subject))
      throw Error('Missing Render identity token')
    const form=new URLSearchParams({
      grant_type:'urn:ietf:params:oauth:grant-type:token-exchange',
      audience:config.audience,
      requested_token_type:'urn:ietf:params:oauth:token-type:access_token',
      subject_token_type:config.subject_token_type,
      subject_token:subject,
      scope:'https://www.googleapis.com/auth/cloud-platform'
    })
    const exchanged=await request(STS,{
      method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:form,redirect:'error',signal:AbortSignal.timeout(10000)
    })
    if(!exchanged.ok)throw Error('Google identity exchange failed')
    const intermediate=(await exchanged.json()).access_token
    if(typeof intermediate!=='string'||!intermediate)throw Error('Missing exchanged token')
    const delegated=await request(uri.toString(),{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{Authorization:'Bearer '+intermediate,'Content-Type':'application/json'},
      body:JSON.stringify({scope:[SHEETS],lifetime:'600s'})
    })
    if(!delegated.ok)throw Error('Staging service-account impersonation failed')
    const body=await delegated.json()
    if(typeof body.accessToken!=='string'||!body.accessToken)throw Error('Missing Sheets token')
    cached=body.accessToken
    expiry=Date.parse(body.expireTime)
    if(!Number.isFinite(expiry)||expiry<=Date.now())throw Error('Invalid Sheets-token lifetime')
    return cached
  }
}
