import {random,hash,hex,keyOK,exact,bodyJSON,json,createPair,revokePair,retirePairs,retryRevokedPairs,pairStatus} from './core.mjs';

export const READ='alfred:read', PROPOSE='alfred:propose';
export const ORIGIN='https://alfred-mcp.manustrozor.workers.dev', RESOURCE=ORIGIN+'/mcp';
// Opt-in exact callback for the owner-private Alfred Site, never a wildcard.
export const SITES_REDIRECT_URI='https://alfred.levelstrawberry4.chatgpt.site/alfred/return';
export const validRedirectUri=(uri,env)=>typeof uri==='string'&&(uri===env.CHATGPT_REDIRECT_URI||(env.ALFRED_SITES_REDIRECT_URI===SITES_REDIRECT_URI&&uri===SITES_REDIRECT_URI));
// A registered client from a retired Site must not retain an old grant.
export async function activeRedirectClient(env,clientId){
 if(typeof clientId!=='string'||!env.OAUTH_PROVIDER)return false;
 const c=await env.OAUTH_PROVIDER.lookupClient(clientId);
 return !!c&&Array.isArray(c.redirectUris)&&c.redirectUris.length===1&&validRedirectUri(c.redirectUris[0],env);
}
const DAY=86400000, AUTH_TTL=10*60000, DEVICE_TTL=365*DAY;
const digest=async value=>hex(await hash(value));
function sameHash(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
const codeOK=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{22}$/.test(value);
const active=(row,now=Date.now())=>row&&Number.isSafeInteger(row.expires)&&row.expires>now;
// Auth credentials NEVER enter OAuth props, JSON access logs, or plaintext D1.
export const deviceConfigOK=env=>typeof env.DEVICE_ENROLLMENT_HASH==='string'&&/^[a-f0-9]{64}$/.test(env.DEVICE_ENROLLMENT_HASH)&&typeof env.DEVICE_ENROLLMENT_EXPIRES_AT==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(env.DEVICE_ENROLLMENT_EXPIRES_AT)&&Number.isFinite(Date.parse(env.DEVICE_ENROLLMENT_EXPIRES_AT));
export async function activeOwner(env,now=Date.now()){
 const row=await env.DB.prepare('SELECT owner,epoch,authorized_epoch,expires,token_hash FROM device_owner WHERE singleton=1').first();
 return active(row,now)?row:null;
}
export async function ownerPropsValid(env,p){
 const row=await activeOwner(env);
 return !!row&&p?.owner===row.owner&&p.epoch===row.epoch&&row.authorized_epoch===row.epoch;
}
async function authenticate(req,env){
 const auth=req.headers.get('Authorization')??'';
 if(!auth.startsWith('Bearer ')||!keyOK(auth.slice(7)))return null;
 const supplied=await digest(auth.slice(7));
 const row=await env.DB.prepare('SELECT owner,epoch,authorized_epoch,expires,token_hash FROM device_owner WHERE singleton=1 AND token_hash=?').bind(supplied).first();
 return active(row)?row:null;
}
function exactCode(body){return exact(body,['code'])&&codeOK(body.code);}
const deviceError=(message,status)=>json({message},status);
const sameScope=(row,request)=>request.redirectUri===row.redirect_uri&&request.clientId===row.client_id&&request.scope.includes(READ)&&request.scope.every(s=>[READ,PROPOSE].includes(s))&&Number(request.scope.includes(PROPOSE))===row.requested_propose&&request.codeChallengeMethod==='S256'&&!!request.codeChallenge&&request.resource===RESOURCE;
export function validAuthRequest(request,env){
 return validRedirectUri(request.redirectUri,env)&&request.responseType==='code'&&request.codeChallengeMethod==='S256'&&typeof request.codeChallenge==='string'&&/^[A-Za-z0-9_-]{43}$/.test(request.codeChallenge)&&request.resource===RESOURCE&&request.scope.includes(READ)&&request.scope.every(s=>[READ,PROPOSE].includes(s));
}
export async function createPhoneAuthorization(env,owner,handle,request,clientName,now=Date.now()){
 const code=random(16), expires=now+AUTH_TTL;
 // Current owner/epoch bound to this request. A device reset cannot resurrect approval.
 const result=await env.DB.prepare(`INSERT INTO device_authorizations(handle_hash,code_hash,owner,epoch,expires,client_name,client_id,redirect_uri,requested_propose)
 SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM device_owner WHERE singleton=1 AND owner=? AND epoch=? AND expires>?)`)
 .bind(await digest(handle),await digest(code),owner.owner,owner.epoch,expires,String(clientName).replace(/[\x00-\x1f\x7f]/g,'').slice(0,100),request.clientId,request.redirectUri,Number(request.scope.includes(PROPOSE)),owner.owner,owner.epoch,now).run();
 if(result.meta?.changes!==1)throw Error('Autorisation expirée.');
 return code;
}
export async function browserAuthorization(env,handle,code,now=Date.now()){
 if(!keyOK(handle)||!codeOK(code))return null;
 return env.DB.prepare(`SELECT a.* FROM device_authorizations a JOIN device_owner d ON d.singleton=1 AND d.owner=a.owner AND d.epoch=a.epoch
 WHERE a.handle_hash=? AND a.code_hash=? AND a.expires>? AND d.expires>?`).bind(await digest(handle),await digest(code),now,now).first();
}
export async function consumePhoneAuthorization(env,row,request,now=Date.now()){
 if(!row||!sameScope(row,request)||row.decision===0)return null;
 // D1 is authoritative: independent of KV consistency, exactly one browser can consume.
 return env.DB.prepare(`DELETE FROM device_authorizations WHERE handle_hash=? AND code_hash=? AND owner=? AND epoch=? AND decision=? AND expires>?
 AND EXISTS(SELECT 1 FROM device_owner WHERE singleton=1 AND owner=? AND epoch=? AND expires>?)
 RETURNING owner,epoch,decision,allowed_propose`).bind(row.handle_hash,row.code_hash,row.owner,row.epoch,row.decision,now,row.owner,row.epoch,now).first();
}
export async function markAuthorized(env,owner,epoch,now=Date.now()){
 const changed=await env.DB.prepare('UPDATE device_owner SET authorized_epoch=epoch WHERE singleton=1 AND owner=? AND epoch=? AND expires>?').bind(owner,epoch,now).run();
 return changed.meta?.changes===1;
}
async function enroll(env,body,oauth,now=Date.now()){
 if(!exact(body,['enrollmentCode'])||!keyOK(body.enrollmentCode))return deviceError('Code d’inscription invalide.',400);
 const supplied=await digest(body.enrollmentCode),expiry=Date.parse(env.DEVICE_ENROLLMENT_EXPIRES_AT);
 // high entropy digest only; no public recovery and no user-selected identity.
 if(!sameHash(supplied,env.DEVICE_ENROLLMENT_HASH)||expiry<=now||expiry>now+60*60000)return deviceError('Code d’inscription invalide ou expiré.',403);
 const previous=await activeOwner(env,0),owner=previous?.owner??random(32),deviceToken=random(32);
 try{
  // Atomic single-use consumption, invalidate ALL old OAuth approvals and previous phone, retire pair.
  // Concurrent reuse raises a unique constraint error and rolls back ALL statements.
  await env.DB.batch([
   env.DB.prepare('INSERT INTO device_enrollments(code_hash,claimed_at) VALUES (?,?)').bind(supplied,now),
   ...retirePairs(env),
   env.DB.prepare('DELETE FROM device_authorizations'),
   env.DB.prepare(`INSERT INTO device_owner(singleton,owner,token_hash,epoch,authorized_epoch,expires)
   VALUES(1,?,?,0,NULL,?) ON CONFLICT(singleton) DO UPDATE SET token_hash=excluded.token_hash,epoch=device_owner.epoch+1,authorized_epoch=NULL,expires=excluded.expires`).bind(owner,await digest(deviceToken),now+DEVICE_TTL)
  ]);
 }catch{return deviceError('Code d’inscription utilisé ou service indisponible.',409);}
 // D1 already prevents all old credentials. Best effort cleanup; retries are retained.
 if(previous){await retryRevokedPairs(env,previous.owner);await revokeGrants(oauth,previous.owner,previous.epoch);}
 return json({deviceToken},201);
}
async function revokeGrants(oauth,owner,throughEpoch){
 // Do not block revocation on eventually consistent KV; authoritative D1 epoch is checked separately.
 try{let cursor;do{const page=await oauth.listUserGrants(owner,{limit:50,cursor});for(const grant of page.items)if(!Number.isSafeInteger(grant.metadata?.epoch)||grant.metadata.epoch<=throughEpoch)await oauth.revokeGrant(grant.id,owner);cursor=page.cursor;}while(cursor);}catch{}
}
const permit=(row,now=Date.now())=>({tokenHash:row.token_hash,epoch:row.epoch,now});
const deviceCurrent=(env,row)=>env.DB.prepare('SELECT owner FROM device_owner WHERE singleton=1 AND owner=? AND token_hash=? AND epoch=? AND expires>?').bind(row.owner,row.token_hash,row.epoch,Date.now()).first();
async function revokeAccess(env,row,oauth){
 const where='EXISTS(SELECT 1 FROM device_owner WHERE singleton=1 AND owner=? AND token_hash=? AND epoch=? AND expires>?)';
 const data=[row.owner,row.token_hash,row.epoch,Date.now()];
 const result=await env.DB.batch([
  ...retirePairs(env,row.owner,{where,data}),
  env.DB.prepare('DELETE FROM device_authorizations WHERE owner=? AND epoch=? AND '+where).bind(row.owner,row.epoch,...data),
  env.DB.prepare('UPDATE device_owner SET epoch=epoch+1,authorized_epoch=NULL WHERE singleton=1 AND owner=? AND token_hash=? AND epoch=? AND expires>?').bind(...data)
 ]);
 if(result.at(-1)?.meta?.changes!==1)return deviceError('Autorisation modifiée, réessaie.',409);
 const relay=await retryRevokedPairs(env,row.owner);
 await revokeGrants(oauth,row.owner,row.epoch);
 return json({supprime:true,relais_revoque:relay});
}
async function phoneDecision(env,row,body,approve,now=Date.now()){
 const code=body?.code;
 if(approve?(!exact(body,['code','allowProposals'])||!codeOK(code)||typeof body.allowProposals!=='boolean'):!exactCode(body))return deviceError('Décision invalide.',400);
 const proposals=approve&&body.allowProposals;
 const result=await env.DB.prepare(`UPDATE device_authorizations SET decision=?,allowed_propose=?
 WHERE code_hash=? AND owner=? AND epoch=? AND expires>? AND decision=0 AND (?=0 OR requested_propose=1)
 AND EXISTS(SELECT 1 FROM device_owner WHERE singleton=1 AND owner=? AND token_hash=? AND epoch=? AND expires>?)`)
 .bind(approve?1:2,Number(proposals),await digest(code),row.owner,row.epoch,now,Number(proposals),row.owner,row.token_hash,row.epoch,now).run();
 return result.meta?.changes===1?json(approve?{approved:true}:{denied:true}):deviceError('Code expiré, décision déjà prise ou permissions non demandées.',409);
}
async function inspectPhone(env,row,body,now=Date.now()){
 if(!exactCode(body))return deviceError('Code invalide.',400);
 const a=await env.DB.prepare(`SELECT a.* FROM device_authorizations a JOIN device_owner d ON d.singleton=1 AND d.owner=a.owner AND d.epoch=a.epoch
 WHERE a.code_hash=? AND a.owner=? AND a.epoch=? AND a.expires>? AND a.decision=0 AND d.token_hash=? AND d.expires>?`).bind(await digest(body.code),row.owner,row.epoch,now,row.token_hash,now).first();
 if(!a)return deviceError('Code expiré ou décision déjà prise.',409);
 return json({code:body.code,expiresAt:new Date(a.expires).toISOString(),scope:a.requested_propose?[READ,PROPOSE]:[READ],clientName:a.client_name,redirectUri:a.redirect_uri});
}
export async function deviceRequest(req,env,oauth){
 const path=new URL(req.url).pathname,method=req.method;
 // Native Android only, no cross-site/browser login. All sensitive input in JSON body/headers.
 if(req.headers.has('Origin'))return deviceError('Origine interdite.',403);
 let body;
 if(method==='POST'){
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('Content-Type')??''))return deviceError('Type invalide.',400);
  try{body=await bodyJSON(req,2048);}catch{return deviceError('Requête invalide.',400);}
 }
 if(path==='/api/device/enroll'&&method==='POST')return enroll(env,body,oauth);
 const row=await authenticate(req,env);
 if(!row)return deviceError('Téléphone non autorisé.',401);
 if(path==='/api/device/status'&&method==='GET'){
  const state=await pairStatus(env,row.owner);
  if(!await deviceCurrent(env,row))return deviceError('Autorisation modifiée.',401);
  return json({...state,authorized:row.authorized_epoch===row.epoch});
 }
 if(path==='/api/device/authorization/inspect'&&method==='POST')return inspectPhone(env,row,body);
 if(path==='/api/device/authorization/approve'&&method==='POST')return phoneDecision(env,row,body,true);
 if(path==='/api/device/authorization/deny'&&method==='POST')return phoneDecision(env,row,body,false);
 if(path==='/api/device/access'&&method==='DELETE')return revokeAccess(env,row,oauth);
 if(path==='/api/device/pair'&&method==='POST'){
  if(!exact(body,[]))return deviceError('Requête invalide.',400);
  if(row.authorized_epoch!==row.epoch)return deviceError('Termine d’abord l’autorisation ChatGPT.',403);
  const p=await createPair(env,row.owner,Date.now(),permit(row));
  return p?json(p,201):deviceError('Association déjà existante ou autorisation modifiée.',409);
 }
 if(path==='/api/device/pair'&&method==='DELETE'){
  const r=await revokePair(env,row.owner,permit(row));
  if(!await deviceCurrent(env,row))return deviceError('Autorisation modifiée.',409);
  return json(r);
 }
 return deviceError('Méthode ou adresse interdite.',405);
}

// Bound persistent rate counters; no raw IPs stored. Exact Cloudflare-provided ingress header only.
// Limits complement, not replace, Cloudflare WAF/limits at deployment time.
const ratePolicy={
 '/register':[12,120],'/authorize':[30,300],'/token':[60,600],'/api/device/enroll':[8,80],
 '/api/device/authorization/inspect':[30,300],'/api/device/authorization/approve':[24,240],'/api/device/authorization/deny':[15,150],
 '/api/device/pair':[15,150],'/api/device/access':[15,150],'/api/device/status':[60,600]
};
export async function withinRateLimit(req,env,now=Date.now()){
 const path=new URL(req.url).pathname,policy=ratePolicy[path];
 if(!policy)return true;
 const minute=Math.floor(now/60000),expires=(minute+2)*60000;
 const ip=req.headers.get('CF-Connecting-IP')??'unknown';
 const bucket=await digest(env.DEVICE_ENROLLMENT_HASH+'|rate|'+ip.slice(0,64));
 const stmt=key=>env.DB.prepare(`INSERT INTO auth_rate_limits(bucket,requests,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET requests=requests+1 RETURNING requests`).bind(path+'|'+minute+'|'+key,expires).first();
 const global=await stmt('all');
 if(global.requests>policy[1])return false;
 const local=await stmt(bucket);
 return local.requests<=policy[0];
}
export async function purgeDeviceAuth(env,now=Date.now()){
 await env.DB.batch([
  env.DB.prepare('DELETE FROM device_authorizations WHERE expires<=?').bind(now),
  env.DB.prepare('DELETE FROM auth_rate_limits WHERE expires<=?').bind(now)
 ]);
 // At expiry, pair data must become inaccessible and the relay cleanup remains retryable.
 const result=await env.DB.prepare('SELECT owner,token_hash,epoch FROM device_owner WHERE singleton=1 AND expires<=?').bind(now).first();
 if(result){
  const where='EXISTS(SELECT 1 FROM device_owner WHERE singleton=1 AND owner=? AND token_hash=? AND epoch=? AND expires<=?)';
  await env.DB.batch(retirePairs(env,result.owner,{where,data:[result.owner,result.token_hash,result.epoch,now]}));
 }
 await retryRevokedPairs(env,null,now);
}
