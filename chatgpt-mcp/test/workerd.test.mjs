import test from 'node:test';
import assert from 'node:assert/strict';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { deviceRequest } from '../device-auth.mjs';
import { richSnapshot, previewChange, previewBatch } from '../../mobile/src/data/chatGptRich.ts';
import { budgetPrefs } from '../../mobile/src/data/dailyBudget.ts';
import { parisBudgetDay } from '../../mobile/src/data/localRefresh.ts';
const root=new URL('../',import.meta.url);
const base='https://alfred-mcp.manustrozor.workers.dev',resource=base+'/mcp',relay='https://alfred-mcp-relay.manustrozor.workers.dev';
const site='https://alfred.levelstrawberry4.chatgpt.site',siteCb=site+'/alfred/return';
const cb='https://chatgpt.com/connector_platform_oauth_redirect',serviceSecret='S'.repeat(43),kek='K'.repeat(43);
const random=()=>Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
const digest=async v=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)));
const challenge=async v=>(await digest(v)).toString('base64url');
const rich=(at,publication)=>{
 const now=new Date(at),day=parisBudgetDay(now);
 const snapshot={day,prefs:budgetPrefs(null),data:{accounts:[{id:'synthetic-account',name:'Compte fictif',type:'checking',currency:'EUR',openingBalanceCents:123456,openingDate:day,savingsRules:[]}],pockets:[],allocations:[],transfers:[],recurring:[],transactions:[]}};
 return richSnapshot(snapshot,{historique:0,libelles:false,epargne:true},now,false,publication);
};
const richBatch=at=>{
 const now=new Date(at),day=parisBudgetDay(now),accountId='synthetic-account';
 const transaction=(i)=>({id:'synthetic-op-'+String(i).padStart(3,'0'),accountId,date:day,amountCents:-100-i,label:'Commerce fictif '+i,source:'manual',status:'booked',pocketAssignments:[]});
 const snapshot={day,prefs:budgetPrefs(null),data:{
  accounts:[{id:accountId,name:'Compte fictif',type:'checking',currency:'EUR',openingBalanceCents:123456,openingDate:day,savingsRules:[]}],
  pockets:[],allocations:[],transfers:[],recurring:[],transactions:Array.from({length:100},(_,i)=>transaction(i)),
  bankInternalMovements:[{...transaction(100),source:'bank',label:'Déplacement fictif ignoré'}]
 }};
 return richSnapshot(snapshot,{historique:90,libelles:true,epargne:true},now,true,{enriched:true,revision:2,reminders:null});
};
async function envelope(p,pair,key){
 const iv=crypto.getRandomValues(new Uint8Array(12)),generated=Date.parse(p.genere_le),k=await crypto.subtle.importKey('raw',Buffer.from(key,'base64url'),'AES-GCM',false,['encrypt']);
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode('ALFRED2|'+pair+'|'+generated+'|'+p.jour_budget)},k,new TextEncoder().encode(JSON.stringify(p)));
 return {v:2,pair,generated,day:p.jour_budget,nonce:Buffer.from(iv).toString('base64url'),ciphertext:Buffer.from(ciphertext).toString('base64url')};
}
function cookieMap(){const m=new Map();return {
 receive(r){for(const raw of r.headers.getSetCookie()){const [item]=raw.split(';');const i=item.indexOf('=');const k=item.slice(0,i),v=item.slice(i+1);if(v)m.set(k,v);else m.delete(k);}},
 get header(){return [...m].map(([k,v])=>k+'='+v).join('; ');}
};}
test('real Workerd OAuth + phone approval + consolidated MCP + transferred relay facade compatibility, synthetic only',{timeout:120000},async()=>{
 const bundle=(await build({entryPoints:[new URL('worker.mjs',root).pathname],bundle:true,format:'esm',platform:'browser',external:['cloudflare:workers'],write:false})).outputFiles[0].text;
 const bridgeBundle=(await build({stdin:{contents:"import {createBridge} from './sites-bridge/worker.mjs'; export default {fetch(req,env){return createBridge((url,init)=>env.MCP_TEST.fetch(new Request(url,init)),()=>Date.now()+Number(req.headers.get('x-synthetic-clock-offset')||0)).fetch(req,env)}};",resolveDir:root.pathname,sourcefile:'bridge-test.mjs'},bundle:true,format:'esm',platform:'browser',write:false})).outputFiles[0].text;
 const bridgeKek=random();
 const relayCode=await readFile(new URL('relay/worker.mjs',root),'utf8');
 const enrollmentCode=random(),enrollmentHash=(await digest(enrollmentCode)).toString('hex');
 const closedBindings={PAIR_KEK:kek,ALFRED_RELAY_SECRET:serviceSecret,CHATGPT_REDIRECT_URI:cb};
 let mf;
 mf=new Miniflare(convertV4MiniflareOptions({workers:[
  {name:'mcp',routes:['alfred-mcp.manustrozor.workers.dev/*','evil.example/*'],modules:[{type:'ESModule',path:'worker.mjs',contents:bundle}],compatibilityDate:'2026-12-30',kvNamespaces:['OAUTH_KV'],d1Databases:['DB'],durableObjects:{RELAY:{className:'EncryptedRelay',useSQLite:true}},bindings:{...closedBindings,ALFRED_SITES_REDIRECT_URI:siteCb,DEVICE_ENROLLMENT_HASH:enrollmentHash,DEVICE_ENROLLMENT_EXPIRES_AT:new Date(Date.now()+20*60000).toISOString()},outboundService:async()=>{throw Error('External identity provider forbidden');}},
  {name:'closed',modules:[{type:'ESModule',path:'worker.mjs',contents:bundle}],compatibilityDate:'2026-12-30',kvNamespaces:['OAUTH_KV'],d1Databases:['DB'],durableObjects:{RELAY:{className:'EncryptedRelay',useSQLite:true}},bindings:closedBindings},
  {name:'bridge',routes:['alfred.levelstrawberry4.chatgpt.site/*'],modules:[{type:'ESModule',path:'bridge.mjs',contents:bridgeBundle}],compatibilityDate:'2026-12-30',d1Databases:['DB'],serviceBindings:{MCP_TEST:'mcp'},bindings:{ALFRED_BRIDGE_KEK:bridgeKek}},
  {name:'relay',routes:['alfred-mcp-relay.manustrozor.workers.dev/*'],modules:[{type:'ESModule',path:'relay.mjs',contents:relayCode}],compatibilityDate:'2026-12-30',bindings:{SITE_SECRET:serviceSecret},durableObjects:{RELAY:{className:'EncryptedRelay',scriptName:'mcp'}}}
 ]}));
 try{
  const db=await mf.getD1Database('DB','mcp');
  for(const migration of ['0001_mcp.sql','0002_device_auth.sql']){const sql=await readFile(new URL('migrations/'+migration,root),'utf8');for(const stmt of sql.replace(/^--.*$/gm,'').split(';').map(s=>s.trim()).filter(Boolean))await db.prepare(stmt).run();}
  const worker=await mf.getWorker('mcp'),relayWorker=await mf.getWorker('relay'),bridge=await mf.getWorker('bridge'),bridgeDb=await mf.getD1Database('DB','bridge');
  await bridgeDb.prepare((await readFile(new URL('sites-bridge/drizzle/0001_bridge.sql',root),'utf8')).replace(/^--.*$/gm,'').trim()).run();
  const siteRequest=(path,{method='GET',owner='synthetic-site-owner',headers={},body}={})=>bridge.fetch(site+path,{method,headers:{...(owner?{'oai-authenticated-user-id':owner}:{}),...headers},redirect:'manual',...(body!==undefined?{body}:{})});
  const siteTool=async(name,args={},owner='synthetic-site-owner',clockOffset=0)=>(await(await siteRequest('/mcp',{method:'POST',owner,headers:{'content-type':'application/json','x-synthetic-clock-offset':String(clockOffset)},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})})).json()).result;
  const fetch=(path,opt={})=>worker.fetch(base+path,{redirect:'manual',...opt});
  const relayRequest=(op,data,token)=>({method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(data)});
  const oldRelayCall=(op,data,token)=>relayWorker.fetch(relay+'/v1/'+op,relayRequest(op,data,token));
  const newRelayCall=(op,data,token)=>worker.fetch(base+'/v1/'+op,relayRequest(op,data,token));
  // Miniflare cannot execute a Cloudflare control-plane namespace transfer.
  // Model the documented post-transfer forwarding binding to that SAME single
  // SQL-backed DO. First exercise old APK routes, then switch to new APK host
  // WITHOUT re-pairing, moving keys, changing the OAuth grant or republishing.
  let relayCall=oldRelayCall;
  const form=(path,values,cookies)=>fetch(path,{method:'POST',headers:{Origin:base,'Content-Type':'application/x-www-form-urlencoded',...(cookies?{Cookie:cookies.header}:{})},body:new URLSearchParams(values)});
  const rpc=(method,params={},token)=>fetch('/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
  const tool=async(name,args,token)=>(await(await rpc('tools/call',{name,arguments:args},token)).json()).result;
  const closed=await mf.getWorker('closed');assert.equal((await closed.fetch(base+'/mcp')).status,503);
  assert.equal((await closed.fetch(base+'/.well-known/oauth-authorization-server')).status,503);
  assert.equal((await worker.fetch('https://evil.example/mcp')).status,400);
  // The Android verifier is public even without OAuth configuration; no auth/DB state is required.
  const assets=await closed.fetch(base+'/.well-known/assetlinks.json');
  assert.equal(assets.status,200);assert.match(assets.headers.get('content-type'),/^application\/json/);
  const links=await assets.json();assert.deepEqual(links,[{relation:['delegate_permission/common.handle_all_urls'],target:{
   namespace:'android_app',package_name:'fr.manu.alfred.banque',
   sha256_cert_fingerprints:['3B:32:A7:DB:EF:E2:3A:9B:64:3C:F9:F5:F5:7D:DA:8C:D1:D1:84:1B:5E:9A:EB:16:64:FD:1B:96:B6:01:75:F2']
  }}]);
  const bankWorker=await readFile(new URL('../bank-worker/worker.mjs',root),'utf8');
  assert.ok(bankWorker.includes(links[0].target.sha256_cert_fingerprints[0]));
  assert.equal((await worker.fetch('https://evil.example/.well-known/assetlinks.json')).status,400);
  const appPath='/app/chatgpt';
  for(const path of ['/authorize','/continue','/connected','/continue.js']){
   assert.equal((await fetch(appPath+path+'?code=synthetic')).status,400);
   assert.equal((await fetch(appPath+path,{method:'POST'})).status,405);
   const p=await fetch(appPath+path);assert.equal(p.status,200);
   assert.match(p.headers.get('content-security-policy'),/default-src 'none'/);
   assert.equal(p.headers.get('cache-control'),'no-store');
   assert.equal(p.headers.get('set-cookie'),null);
  }
  const continuePage=await fetch(appPath+'/continue');
  const continueHtml=await continuePage.text();
  assert.match(continueHtml,/<form id="continue" method="post" action="\/authorize" hidden>/);
  assert.match(continuePage.headers.get('content-security-policy'),/script-src 'self'/);
  assert.equal(continuePage.headers.get('referrer-policy'),'strict-origin');
  assert.match(continueHtml,/<script src="\/app\/chatgpt\/continue.js"><\/script>/);
  const handoffScript=await(await fetch(appPath+'/continue.js')).text();
  // Execute the actual served script against inert synthetic DOM/location objects.
  // Never send real device credentials or simulate a provider other than Workerd.
  function runHandoff(path,fragment,{open=null,failErase=false,query=''}={}){
   const fields={phone_code:{value:''},handle:{value:''}},manual={textContent:''},method={hidden:true,open:false},events=[];
   const form={elements:{namedItem:n=>fields[n]},hidden:true,submit(){events.push('submit');}};
   const location={hash:fragment,pathname:path,search:query,assign(v){events.push(['assign',v]);}};
   const document={getElementById:id=>({'open-alfred':open,continue:form,'manual-code':manual,'manual-method':method})[id]};
   const history={replaceState(_state,_title,uri){events.push(['erase',uri]);if(failErase)throw Error('erasure failed');location.hash='';location.search='';}};
   const execute=()=>runInNewContext(handoffScript,{location,document,history});
   if(failErase)assert.throws(execute,/Retour impossible/);else execute();
   return {events,fields,manual,method,form};
  }
  const syntheticFragment='#code='+'c'.repeat(22)+'&handle='+'h'.repeat(43);
  const resumedForm=runHandoff(appPath+'/continue',syntheticFragment);
  assert.deepEqual(resumedForm.events,[['erase',appPath+'/continue'],'submit']);
  assert.equal(resumedForm.fields.phone_code.value,'c'.repeat(22));
  assert.equal(resumedForm.fields.handle.value,'h'.repeat(43));
  const manual=runHandoff(appPath+'/authorize',syntheticFragment);
  assert.deepEqual(manual.events,[['erase',appPath+'/authorize']]);
  assert.equal(manual.manual.textContent,'c'.repeat(22));assert.equal(manual.form.hidden,false);assert.equal(manual.method.hidden,false);assert.equal(manual.method.open,false);
  const fallbackHtml=await(await fetch(appPath+'/authorize')).text();
  assert.match(fallbackHtml,/<details id="manual-method" hidden><summary>Autre méthode<\/summary><form/);
  for(const malformed of ['',syntheticFragment+'&code=x',syntheticFragment+'&next=https://evil.example',syntheticFragment.replace('c','%63'),syntheticFragment.slice(0,-1),syntheticFragment.replace('&handle=','&handle=x#')]){
   const result=runHandoff(appPath+'/continue',malformed);
   assert.deepEqual(result.events,[['erase',appPath+'/continue']]);
   assert.equal(result.fields.phone_code.value,'');assert.equal(result.fields.handle.value,'');
  }
  assert.deepEqual(runHandoff(appPath+'/continue',syntheticFragment,{failErase:true}).events,[['erase',appPath+'/continue']]);
  assert.deepEqual(runHandoff(appPath+'/continue',syntheticFragment,{query:'?x=1'}).events,[['erase',appPath+'/continue']]);
  assert.doesNotMatch(handoffScript,/location\.assign|location\.replace/);

  const unauth=await rpc('tools/list');assert.equal(unauth.status,401);const metadataURL=/resource_metadata="([^"]+)"/.exec(unauth.headers.get('WWW-Authenticate'))[1];
  assert.equal(metadataURL,base+'/.well-known/oauth-protected-resource/mcp');
  const meta=await(await fetch(new URL(metadataURL).pathname)).json();assert.equal(meta.resource,resource);
  const asm=await(await fetch('/.well-known/oauth-authorization-server')).json();assert.equal(asm.issuer,base);assert.equal(asm.registration_endpoint,base+'/register');assert.ok(asm.code_challenge_methods_supported.includes('S256'));
  // Assert the live server's fixed OAuth/MCP discovery directly; the removed standalone package is not a source of authority.
  assert.equal(asm.authorization_endpoint,base+'/authorize');assert.equal(asm.token_endpoint,base+'/token');
  assert.deepEqual([...asm.scopes_supported].sort(),['alfred:propose','alfred:read']);
  assert.ok(meta.authorization_servers.includes(base));
  const transport=await readFile(new URL('../mobile/native/direct/DirectTransport.java',root),'utf8');
  assert.ok(transport.includes('MCP("mcp","ALFRED2","'+base+'/v1/"'));
  // Old Site identity header cannot be used to enroll or reach the new management API.
  assert.equal((await fetch('/api/direct',{headers:{'oai-authenticated-user-id':'fake'}})).status,404);
  const deviceCall=(path,method,body,deviceToken,headers={})=>fetch('/api/device/'+path,{method,headers:{'Content-Type':'application/json',...(deviceToken?{Authorization:'Bearer '+deviceToken}:{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})});
  assert.equal((await deviceCall('status','GET',undefined)).status,401);
  assert.equal((await deviceCall('enroll','POST',{enrollmentCode:random()})).status,403);
  assert.equal((await deviceCall('enroll','POST',{enrollmentCode},undefined,{Origin:base})).status,403);
  const two=await Promise.all([deviceCall('enroll','POST',{enrollmentCode}),deviceCall('enroll','POST',{enrollmentCode})]);
  assert.deepEqual(two.map(r=>r.status).sort(),[201,409]);const ownerDevice=(await two.find(r=>r.status===201).json()).deviceToken;
  assert.ok(/^[A-Za-z0-9_-]{43}$/.test(ownerDevice));
  const rowDevice=await db.prepare('SELECT * FROM device_owner').first();
  assert.equal(rowDevice.token_hash,(await digest(ownerDevice)).toString('hex'));
  assert.ok(!JSON.stringify(rowDevice).includes(ownerDevice));
  assert.equal((await db.prepare('SELECT * FROM device_enrollments').first()).code_hash,enrollmentHash);
  assert.equal((await deviceCall('enroll','POST',{enrollmentCode})).status,409);
  assert.equal((await deviceCall('pair','POST',{},ownerDevice)).status,403);
  assert.deepEqual(await(await deviceCall('status','GET',undefined,ownerDevice)).json(),{association:'absente',authorized:false});
  const register=redirect_uris=>fetch('/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({client_name:'Synthetic test client',redirect_uris,token_endpoint_auth_method:'none',grant_types:['authorization_code','refresh_token'],response_types:['code']})});
  assert.equal((await register(['https://evil.example/return'])).status,400);
  const retiredCallback='https://alfred-passerelle-test.levelstrawberry4.chatgpt.site/alfred/return';
  assert.equal((await register([retiredCallback])).status,400);
  const registration=await register([cb]); assert.equal(registration.status,201,await registration.clone().text());const client=(await registration.json()).client_id;
  async function begin(scope='alfred:read',options={},headers={}){
   const jar=cookieMap(),verifier=random(),q=new URLSearchParams({response_type:'code',client_id:client,redirect_uri:cb,resource,scope,state:'test-state',code_challenge:await challenge(verifier),code_challenge_method:'S256',...options});
   const r=await fetch('/authorize?'+q,{headers});if(r.status!==200)return {r};jar.receive(r);
   const html=await r.text(),handle=/name="handle" value="([^"]+)"/.exec(html)[1],code=/name="phone_code" value="([^"]+)"/.exec(html)[1];
   assert.ok(/^[A-Za-z0-9_-]{22}$/.test(code));
   const params={handle,phone_code:code,decision:'continue'};
   assert.ok(!html.includes("/app/chatgpt/authorize"));assert.ok(!html.includes("Autre méthode"));
   return {r,params,code,jar,verifier};
  }
  async function approve(a,allowProposals=false,extra={}){
   const inspect=await deviceCall('authorization/inspect','POST',{code:a.code},ownerDevice);assert.equal(inspect.status,200,await inspect.clone().text());
   const info=await inspect.json();assert.equal(info.code,a.code);assert.equal(info.redirectUri,cb);assert.equal(info.clientName,'Synthetic test client');
   assert.ok(Date.parse(info.expiresAt)>Date.now());
   const approved=await deviceCall('authorization/approve','POST',{code:a.code,allowProposals},ownerDevice,extra);
   assert.equal(approved.status,200,await approved.clone().text());
   assert.equal((await deviceCall('authorization/approve','POST',{code:a.code,allowProposals},ownerDevice)).status,409);
  }
  async function exchange(a,{wrongVerifier=false,replay=false,allTokens=false}={}){
   const callback=await form('/authorize',a.params,a.jar);
   assert.equal(callback.status,302,await callback.clone().text());
   const back=new URL(callback.headers.get('Location'));assert.equal(back.origin,'https://chatgpt.com');assert.equal(back.searchParams.get('state'),'test-state');
   const code=back.searchParams.get('code');assert.ok(code,back.href);
   const exchange=(verifierArg,resourceArg=resource)=>form('/token',{grant_type:'authorization_code',code,code_verifier:verifierArg,redirect_uri:cb,client_id:client,resource:resourceArg});
   assert.equal((await exchange(a.verifier,'https://evil.example/mcp')).status,400);
   if(wrongVerifier){assert.equal((await exchange(random())).status,400);return null;}
   const tok=await exchange(a.verifier);assert.equal(tok.status,200,await tok.clone().text());const result=await tok.json();assert.ok(result.access_token);
   if(replay)assert.equal((await exchange(a.verifier)).status,400);
   assert.notEqual((await form('/authorize',a.params,a.jar)).status,302);
   return allTokens?result:result.access_token;
  }
  async function grant(scope,opts={}){
   const a=await begin(scope);assert.equal(a.r.status,200);
   await approve(a,scope.includes('alfred:propose')&&!opts.narrow);
   return exchange(a,opts);
  }
  // These synthetic records mimic clients/consents created before the Site URL
  // was retired. A malformed request and a cookie-bound cancellation must not
  // return an OAuth error or state to the old callback, even though library KV
  // still knows that client. Normal current-client errors remain functional.
  const staleKV=await mf.getKVNamespace('OAUTH_KV','mcp'),staleClientKey='client:'+client;
  const validClientRecord=await staleKV.get(staleClientKey,'json');
  const testIP={'CF-Connecting-IP':'198.51.100.27'};
  const liveMalformed=await begin('alfred:read',{resource:'https://evil.example/mcp'},testIP);
  assert.equal(liveMalformed.r.status,302);
  assert.equal(new URL(liveMalformed.r.headers.get('Location')).origin,'https://chatgpt.com');
  const staleConsent=await begin('alfred:read',{},testIP);
  assert.equal(staleConsent.r.status,200);
  const transactionHandle=staleConsent.params.handle;
  const transactionId=(await digest(transactionHandle)).toString('hex');
  const txKey='transaction:'+transactionId,storedTransaction=await staleKV.get(txKey);
  const [txNonce,txCipher]=storedTransaction.split('.');
  const txCryptoKey=await crypto.subtle.importKey('raw',await digest('oauth-transaction-key:'+transactionHandle),'AES-GCM',false,['encrypt','decrypt']);
  const txRecord=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(txNonce,'base64url')},txCryptoKey,Buffer.from(txCipher,'base64url'))));
  assert.equal(txRecord.request.redirectUri,cb);
  txRecord.request.redirectUri=retiredCallback;
  const txNewNonce=crypto.getRandomValues(new Uint8Array(12));
  const txNewCipher=await crypto.subtle.encrypt({name:'AES-GCM',iv:txNewNonce},txCryptoKey,new TextEncoder().encode(JSON.stringify(txRecord)));
  await staleKV.put(txKey,Buffer.from(txNewNonce).toString('base64url')+'.'+Buffer.from(txNewCipher).toString('base64url'),{expirationTtl:600});
  await db.prepare('UPDATE device_authorizations SET redirect_uri=? WHERE handle_hash=?').bind(retiredCallback,transactionId).run();
  await staleKV.put(staleClientKey,JSON.stringify({...validClientRecord,redirectUris:[retiredCallback]}));
  const retiredMalformed=await begin('alfred:read',{resource:'https://evil.example/mcp',redirect_uri:retiredCallback},testIP);
  assert.equal(retiredMalformed.r.status,403);assert.equal(retiredMalformed.r.headers.get('Location'),null);
  const staleCancel=()=>fetch('/authorize',{method:'POST',headers:{Origin:base,'Content-Type':'application/x-www-form-urlencoded',Cookie:staleConsent.jar.header,...testIP},body:new URLSearchParams({...staleConsent.params,decision:'cancel'})});
  const canceledStale=await staleCancel();assert.equal(canceledStale.status,403);assert.equal(canceledStale.headers.get('Location'),null);
  assert.equal(await staleKV.get(txKey),null);assert.equal(await db.prepare('SELECT * FROM device_authorizations WHERE handle_hash=?').bind(transactionId).first(),null);
  assert.notEqual((await staleCancel()).status,302);
  await staleKV.put(staleClientKey,JSON.stringify(validClientRecord));
  // Wrong host, resource and PKCE method cannot begin usable approval.
  for(const options of [{redirect_uri:'https://evil.example/return'},{resource:'https://evil.example/mcp'},{code_challenge_method:'plain'}])assert.notEqual((await begin('alfred:read',options)).r.status,200);
  const pending=await begin('alfred:read',{alfred_app:'1'});assert.equal((await form('/authorize',pending.params,pending.jar)).status,200);
  assert.equal((await deviceCall('authorization/approve','POST',{code:pending.code,allowProposals:false},random())).status,401);
  assert.equal((await deviceCall('authorization/inspect','POST',{code:pending.code},ownerDevice,{Origin:'https://evil.example'})).status,403);
  assert.equal((await deviceCall('authorization/approve','POST',{code:pending.code,allowProposals:true},ownerDevice)).status,409);
  await approve(pending);
  assert.equal((await deviceCall('pair','POST',{},ownerDevice)).status,403);
  // A copied code/handle is insufficient in a different browser.
  assert.notEqual((await form('/authorize',pending.params,cookieMap())).status,302);
  await exchange(pending);
  const refused=await begin();assert.equal((await deviceCall('authorization/deny','POST',{code:refused.code},ownerDevice)).status,200);
  const denial=await form('/authorize',refused.params,refused.jar);assert.equal(denial.status,302);assert.equal(new URL(denial.headers.get('Location')).searchParams.get('error'),'access_denied');
  const stale=await begin();await db.prepare('UPDATE device_authorizations SET expires=? WHERE code_hash=?').bind(Date.now()-1,(await digest(stale.code)).toString('hex')).run();
  assert.equal((await deviceCall('authorization/inspect','POST',{code:stale.code},ownerDevice)).status,409);
  assert.equal((await deviceCall('authorization/approve','POST',{code:stale.code,allowProposals:false},ownerDevice)).status,409);
  assert.notEqual((await form('/authorize',stale.params,stale.jar)).status,302);
  await grant('alfred:read',{wrongVerifier:true});
  const replayed=await grant('alfred:read',{replay:true});assert.equal((await rpc('tools/list',{},replayed)).status,401);
  const token=await grant('alfred:read alfred:propose');
  assert.equal((await rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'Synthetic',version:'1'}},token)).status,200);
  const listed=await rpc('tools/list',{},token);assert.equal(listed.status,200,await listed.clone().text());const toolList=(await listed.json()).result.tools;assert.ok(toolList.some(t=>t.name==='consulter_budget'));const batchDefinition=toolList.find(t=>t.name==='proposer_modifications');assert.ok(batchDefinition);assert.ok(batchDefinition.securitySchemes[0].scopes.includes('alfred:propose'));
  assert.equal((await tool('consulter_budget',{},token)).isError,true);
  assert.equal((await rpc('tools/list',{},'bad-token')).status,401);
  assert.equal((await deviceCall('status','GET',undefined,ownerDevice)).status,200);
  const created=await deviceCall('pair','POST',{},ownerDevice);assert.equal(created.status,201,await created.clone().text());const {code}=await created.json(),[prefix,pair,claim,key,sum]=code.split('.');
  assert.equal((await deviceCall('pair','POST',{},ownerDevice)).status,409);
  assert.equal(prefix,'ALFRED2');assert.equal(sum,Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code.slice(0,code.lastIndexOf('.'))))).subarray(0,16).toString('base64url'));
  const row=await db.prepare('SELECT * FROM pairs').first();assert.notEqual(row.wrapped_key,key);assert.ok(!row.wrapped_key.includes(key));
  const claimed=await relayCall('claim',{pair,claim});assert.equal(claimed.status,200,await claimed.clone().text());const device=(await claimed.json()).token;
  assert.equal((await relayCall('claim',{pair,claim})).status,401);
  const projection=rich(Date.now()),p=projection.payload,e=await envelope(p,pair,key);
  assert.equal((await relayCall('publish',{pair,envelope:e},device)).status,201);
  const read=await tool('consulter_budget',{},token);assert.equal(read.structuredContent.comptes[0].solde_centimes,123456);
  const args={action:'creer_pochette',target:'C1',publication:p.genere_le,name:'Test fictif',cents:10000,rule:'Besoins'};
  assert.equal((await tool('proposer_modification',{...args,publication:'stale'},token)).isError,true);
  const oldClient=await tool('proposer_modifications',{publication:p.genere_le,items:[{action:'classer_operation',target:'O1',rule:'Besoins',category:null},{action:'classer_operation',target:'O2',rule:'Besoins',category:null}]},token);
  assert.equal(oldClient.isError,true);assert.match(oldClient.content[0].text,/compatible/);
  assert.equal((await(await relayCall('commands',{pair},device)).json()).command,null);
  const prop=await tool('proposer_modification',args,token);assert.equal(prop.isError,false,JSON.stringify(prop));
  const command=(await(await relayCall('commands',{pair},device)).json()).command;assert.equal(command.id,prop.structuredContent.id);
  // The old APK and new APK have the exact same pair, token and DO generation.
  // Existing pending proposal ciphertext is unchanged; neither host may replay
  // or supersede it automatically, and the MCP bearer grant is preserved.
  assert.deepEqual((await(await newRelayCall('commands',{pair},device)).json()).command,command);
  assert.equal((await newRelayCall('claim',{pair,claim})).status,401);
  const storedState=await (await oldRelayCall('read',{pair},serviceSecret)).json();assert.deepEqual(storedState.envelope,e);assert.equal(storedState.command.id,command.id);
  assert.equal(storedState.pair_expiry,row.pair_expiry);assert.equal(storedState.last,command.base);
  const liveRow=await db.prepare('SELECT * FROM pairs').first();assert.equal(liveRow.pair_id,pair);assert.equal(liveRow.wrapped_key,row.wrapped_key);assert.equal(liveRow.pair_expiry,row.pair_expiry);
  // Public merged routes cannot exercise privileged methods, even with the
  // internal service secret and an otherwise correct shape or OAuth token.
  for(const [op,body] of [['create',{pair,claim_hash:'a'.repeat(64)}],['read',{pair}],['revoke',{pair}],['propose',{pair,command}]]){
   assert.equal((await newRelayCall(op,body,serviceSecret)).status,404);assert.equal((await newRelayCall(op,body,token)).status,404);
  }
  assert.equal((await newRelayCall('commands',{pair},token)).status,401);
  assert.equal((await newRelayCall('commands',{pair},serviceSecret)).status,401);
  const cors=await worker.fetch(base+'/v1/commands',{...relayRequest('commands',{pair},device),headers:{...relayRequest('commands',{pair},device).headers,Origin:'https://chatgpt.com'}});assert.ok([400,403].includes(cors.status),await cors.clone().text());assert.equal(cors.headers.get('access-control-allow-origin'),null);
  assert.equal((await worker.fetch('https://evil.example/v1/commands',relayRequest('commands',{pair},device))).status,400);
  relayCall=newRelayCall; // exactly the fixed URL change of the new APK

  // An automatic refresh cannot supersede a live proposal or move its base/watermark.
  const newer=await envelope(rich(Date.now()+2).payload,pair,key);
  assert.equal((await relayCall('publish',{pair,envelope:newer,automatic:true},device)).status,423);
  assert.equal((await(await relayCall('commands',{pair},device)).json()).command.id,command.id);
  assert.equal((await tool('consulter_budget',{},token)).structuredContent.comptes[0].solde_centimes,123456);
  // The actual server proposal must be accepted by Android's production preview validator without applying it.
  const aes=await crypto.subtle.importKey('raw',Buffer.from(key,'base64url'),'AES-GCM',false,['decrypt']);
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(command.nonce,'base64url'),additionalData:new TextEncoder().encode('ALFRED-CMD2|'+pair+'|'+command.id+'|'+command.base+'|'+command.expires)},aes,Buffer.from(command.ciphertext,'base64url'));
  const decoded=JSON.parse(new TextDecoder().decode(raw));
  assert.equal(previewChange(projection,decoded).title,'Créer une pochette mensuelle');
  assert.equal(projection.pockets.length,0); // preview never mutates data
  assert.throws(()=>previewChange(projection,{...decoded,base:decoded.base-1}));
  assert.equal((await relayCall('receipt',{pair,id:command.id,status:'applied'},serviceSecret)).status,401);
  assert.equal((await relayCall('receipt',{pair,id:command.id,status:'applied'},device)).status,200);
  assert.equal((await oldRelayCall('receipt',{pair,id:command.id,status:'applied'},device)).status,200);
  assert.equal((await tool('etat_modification',{},token)).structuredContent.dernier_resultat.status,'applied');
  await new Promise(resolve=>setTimeout(resolve,1100));
  // The existing tool descriptors and Site bridge must forward the optional
  // encrypted read-only details, even when the publication has no batch flag.
  const resumedPayload=rich(Date.now(),{enriched:true,reminders:{actifs:true,autorises:true,sains:true,delai_jours:7}}).payload;
  const resumed=await envelope(resumedPayload,pair,key);
  assert.equal((await relayCall('publish',{pair,envelope:resumed,automatic:true},device)).status,201);
  const readToken=await grant('alfred:read alfred:propose',{narrow:true});
  assert.equal((await rpc('tools/call',{name:'proposer_modification',arguments:args},readToken)).status,403);
  assert.equal((await rpc('tools/call',{name:'proposer_modifications',arguments:{}},readToken)).status,403);
  assert.equal((await tool('consulter_budget',{},readToken)).structuredContent.comptes[0].solde_centimes,123456);
  // The actual Sites adapter runs in a separate Workerd worker with a separate D1.
  // No mock OAuth token and no actual finance data: the approved grant reads the synthetic relay fixture above.
  async function linkSite(allowProposals){
   if(allowProposals){const entry=await siteRequest('/?app=1');assert.equal(entry.status,200);assert.match(await entry.text(),/name="app" value="1"/);assert.equal(await bridgeDb.prepare('SELECT * FROM alfred_bridge').first(),null);}
   const siteStart=await siteRequest('/alfred/start',{method:'POST',headers:{Origin:site,'content-type':'application/x-www-form-urlencoded'},body:allowProposals?'app=1':''});
   assert.equal(siteStart.status,303,await siteStart.clone().text());
   const siteBrowser=siteStart.headers.get('set-cookie').split(';')[0];
   const siteAuthUrl=new URL(siteStart.headers.get('location'));assert.equal(siteAuthUrl.origin,base);assert.equal(siteAuthUrl.searchParams.get('redirect_uri'),siteCb);
   assert.equal(siteAuthUrl.searchParams.get('alfred_app'),allowProposals?'1':null);
   const externalAuth=await fetch(siteAuthUrl.pathname+siteAuthUrl.search,{headers:{'CF-Connecting-IP':'198.51.100.10'}});assert.equal(externalAuth.status,200,await externalAuth.clone().text());
   const externalJar=cookieMap();externalJar.receive(externalAuth);
   const externalHtml=await externalAuth.text(),externalHandle=/name="handle" value="([^"]+)"/.exec(externalHtml)[1],externalCode=/name="phone_code" value="([^"]+)"/.exec(externalHtml)[1];
   let formData={handle:externalHandle,phone_code:externalCode,decision:'continue'};
   if(allowProposals){
    const appLink=/href="([^"]+)"[^>]*>Ouvrir Alfred<\/a>/.exec(externalHtml)[1].replace(/&#38;/g,'&');
    assert.equal(appLink,base+appPath+'/authorize#code='+externalCode+'&handle='+externalHandle);
    assert.equal(new URL(appLink).search,'');assert.match(externalHtml,/<details><summary>Autre méthode<\/summary>/);
    const appForm=runHandoff(appPath+'/continue',new URL(appLink).hash);
    formData={handle:appForm.fields.handle.value,phone_code:appForm.fields.phone_code.value,decision:'continue'};
   }else{assert.doesNotMatch(externalHtml,/Ouvrir Alfred|Autre méthode/);assert.match(externalHtml,/Continuer après approbation/);}
   assert.equal(externalHtml.includes('id="open-alfred"'),allowProposals);
   assert.doesNotMatch(externalHtml,/<script|<meta[^>]+http-equiv/i);
   const post=(values,origin=base,cookie=externalJar.header)=>fetch('/authorize',{method:'POST',headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded',Cookie:cookie,'CF-Connecting-IP':'198.51.100.10'},body:new URLSearchParams(values)});
   // GET handoff is inert and Continue before an explicit phone decision cannot grant.
   assert.equal((await fetch(appPath+'/continue')).status,200);
   assert.equal((await post(formData)).status,200);
   assert.equal((await db.prepare('SELECT decision FROM device_authorizations WHERE handle_hash=?').bind((await digest(externalHandle)).toString('hex')).first()).decision,0);
   const externalInfo=await(await deviceCall('authorization/inspect','POST',{code:externalCode},ownerDevice)).json();
   assert.equal(externalInfo.redirectUri,siteCb);
   assert.deepEqual(externalInfo.scope,['alfred:read','alfred:propose']);
   assert.equal((await deviceCall('authorization/approve','POST',{code:externalCode,allowProposals},ownerDevice)).status,200);
   assert.notEqual((await post(formData,'https://evil.example')).status,302);
   assert.notEqual((await post(formData,base,'')).status,302);
   assert.notEqual((await post({...formData,phone_code:'X'.repeat(22)})).status,302);
   const externalRedirect=await post(formData);
   assert.equal(externalRedirect.status,302,await externalRedirect.clone().text());
   assert.notEqual((await post(formData)).status,302);
   const siteReturn=new URL(externalRedirect.headers.get('location'));assert.equal(siteReturn.origin,site);assert.equal(siteReturn.searchParams.get('iss'),base);
   assert.equal((await siteRequest(siteReturn.pathname+siteReturn.search,{owner:'other-site-owner',headers:{cookie:siteBrowser}})).status,403);
   const siteDone=await siteRequest(siteReturn.pathname+siteReturn.search,{headers:{cookie:siteBrowser}});assert.equal(siteDone.status,allowProposals?200:303,await siteDone.clone().text());
   if(allowProposals){const html=await siteDone.text();assert.match(html,/ChatGPT connecté/);assert.ok(html.includes(base+appPath+'/connected'));assert.match(html,/Revenir à Alfred/);assert.doesNotMatch(html,/<script|window\.location\.assign/);assert.match(siteDone.headers.get('set-cookie'),/Max-Age=0/);}else assert.equal(siteDone.headers.get('location'),'/');
   assert.equal((await siteRequest(siteReturn.pathname+siteReturn.search,{headers:{cookie:siteBrowser}})).status,403);
   const bridgeStatus=await siteTool('tester_connexion_alfred');assert.equal(bridgeStatus.isError,false,JSON.stringify(bridgeStatus));assert.equal(JSON.parse(bridgeStatus.content[0].text).propositions,allowProposals);
  }
  await linkSite(false);
  const fromSite=await siteTool('consulter_budget');assert.equal(fromSite.structuredContent.comptes[0].solde_centimes,123456);assert.equal(fromSite.structuredContent.comptes[0].details.budget_initial_centimes,resumedPayload.enrichissement.comptes[0].budget_initial_centimes);assert.equal(fromSite.structuredContent.rappels.delai_jours,7);assert.equal(fromSite.structuredContent.historique.debut_transmis,null);assert.deepEqual(fromSite.structuredContent.previsionnel,resumedPayload.enrichissement.previsionnel);
  assert.equal((await siteTool('test_proposer_modification',args)).isError,true);
  assert.equal((await siteTool('proposer_modifications',{})).isError,true);
  assert.equal((await siteTool('test_consulter_budget',{},'other-site-owner')).isError,true);
  const bridgeStored=await bridgeDb.prepare('SELECT * FROM alfred_bridge').first();assert.equal(bridgeStored.stage,'active');assert.ok(!JSON.stringify(bridgeStored).includes('123456'));assert.equal(bridgeStored.state_hash,null);
  // Force the adapter clock near expiry, not the authorization server clock, to exercise real refresh.
  const refreshed=await siteTool('consulter_budget',{},'synthetic-site-owner',850000);
  assert.equal(refreshed.structuredContent.comptes[0].solde_centimes,123456);
  assert.notEqual((await bridgeDb.prepare('SELECT * FROM alfred_bridge').first()).encrypted,bridgeStored.encrypted);
  assert.equal((await siteRequest('/alfred/forget',{method:'POST',headers:{Origin:site,'content-type':'application/x-www-form-urlencoded'},body:''})).status,303);
  await linkSite(true);
  const proposed=await siteTool('proposer_modification',{...args,publication:fromSite.structuredContent.genere_le});
  assert.equal(proposed.isError,false,JSON.stringify(proposed));
  const bridgeCommand=(await(await relayCall('commands',{pair},device)).json()).command;
  assert.equal(bridgeCommand.id,proposed.structuredContent.id);
  assert.equal(projection.pockets.length,0);
  assert.equal((await relayCall('receipt',{pair,id:bridgeCommand.id,status:'rejected'},device)).status,200);
  // Same real encrypted request flow, selective pocket-only publication.
  await new Promise(resolve=>setTimeout(resolve,1100));
  const scheduleNow=new Date(),sd=parisBudgetDay(scheduleNow),future=new Date(Date.parse(sd)+7*86400000).toISOString().slice(0,10),finish=new Date(Date.parse(sd)+40*86400000).toISOString().slice(0,10);
  const localSchedule={day:sd,prefs:budgetPrefs(null),data:{accounts:[{id:'synthetic-account',name:'Compte fictif',type:'checking',currency:'EUR',openingBalanceCents:123456,openingDate:sd,savingsRules:[]}],pockets:[{id:'fake-pocket',accountId:'synthetic-account',name:'Pochette factice',color:'#146047',budgetFrequency:'monthly',budgetCents:10000,commitment:{kind:'subscription',firstDue:future,frequency:'monthly',interval:1,rates:[{from:sd,amountCents:10000}]}}],allocations:[],transfers:[],recurring:[],transactions:[]}};
  const sp=richSnapshot(localSchedule,{historique:0,libelles:false,epargne:true,familles:['pochettes']},scheduleNow,true,{enriched:true,revision:2,reminders:null,scheduleCapable:true}).payload;
  assert.equal((await relayCall('publish',{pair,envelope:await envelope(sp,pair,key)},device)).status,201);
  const sr=await siteTool('consulter_pochettes');assert.deepEqual(sr.structuredContent.capabilities,['pocket_schedule_v1']);assert.equal(sr.structuredContent.donnees[0].details.engagement.debut,future);
  const sa={action:'modifier_echeancier_pochette',target:'P1',publication:sp.genere_le,schedule:{end_date:finish,rate_date:future,rate_cents:9000}};
  for(const bad of [{...sa,publication:p.genere_le},{...sa,schedule:{rate_cents:500}},{...sa,target:'C1'}])assert.equal((await siteTool('proposer_modification',bad)).isError,true);
  assert.equal((await(await relayCall('commands',{pair},device)).json()).command,null);
  const so=await siteTool('proposer_modification',sa);assert.equal(so.isError,false,JSON.stringify(so));
  const sc=(await(await relayCall('commands',{pair},device)).json()).command;assert.equal(sc.id,so.structuredContent.id);
  const scheduleAes=await crypto.subtle.importKey('raw',Buffer.from(key,'base64url'),'AES-GCM',false,['decrypt']);
  const clearSchedule=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(sc.nonce,'base64url'),additionalData:new TextEncoder().encode('ALFRED-CMD2|'+pair+'|'+sc.id+'|'+sc.base+'|'+sc.expires)},scheduleAes,Buffer.from(sc.ciphertext,'base64url'))));
  assert.deepEqual(clearSchedule.schedule,sa.schedule);assert.equal(clearSchedule.target,'P1');assert.equal(clearSchedule.action,sa.action);
  assert.equal((await relayCall('receipt',{pair,id:sc.id,status:'rejected'},device)).status,200);
  assert.equal((await siteTool('etat_modification')).structuredContent.dernier_resultat.status,'rejected');
  // Publish a synthetic batch-capable phone snapshot and exercise the real
  // MCP via Sites, including >16KiB UTF-8 request and encrypted relay response.
  await new Promise(resolve=>setTimeout(resolve,1100));
  const phone=richBatch(Date.now()),bp=phone.payload;
  assert.equal(bp.analyse_version,1); // new revision after explicit publication confirmation
  assert.equal(bp.operations.length,101);assert.equal(bp.operations.at(-1).ref,'O101');assert.equal(bp.operations.at(-1).ignoree,true);
  assert.equal(bp.operations.slice(0,100).some(x=>x.ignoree),false);
  const largePublication={pair,envelope:await envelope(bp,pair,key)};
  assert.ok(Buffer.byteLength(JSON.stringify(largePublication))>16384);
  assert.equal((await relayCall('publish',largePublication,device)).status,201);
  const batchRead=await siteTool('consulter_operations');
  assert.deepEqual(batchRead.structuredContent.capabilities,['batch_classification_v1']);
  const items=bp.operations.slice(0,100).map(o=>({action:'classer_operation',target:o.ref,rule:'Besoins',category:'雪'.repeat(100)}));
  const batchArgs={publication:bp.genere_le,items};
  assert.ok(Buffer.byteLength(JSON.stringify(batchArgs))>16384);
  for(const bad of [{...batchArgs,publication:p.genere_le},{...batchArgs,items:[items[0],items[0]]},{...batchArgs,items:[items[0],{...items[1],target:'O101'}]},{...batchArgs,items:[items[0],{...items[1],target:'C1'}]},{...batchArgs,items:[items[0],{...items[1],action:'creer_regle'}]},{...batchArgs,items:[...items,items[0]]}]){
   assert.equal((await siteTool('proposer_modifications',bad)).isError,true);
   assert.equal((await(await relayCall('commands',{pair},device)).json()).command,null);
  }
  const big=await siteTool('proposer_modifications',{...batchArgs,items:items.slice(0,80).map(x=>({...x,category:'\ud800'.repeat(100)}))});
  assert.equal(big.isError,true);assert.match(big.content[0].text,/volumineux/);
  const batch=await siteTool('proposer_modifications',batchArgs);
  assert.equal(batch.isError,false,JSON.stringify(batch));assert.equal(batch.structuredContent.count,100);
  const bc=(await(await relayCall('commands',{pair},device)).json()).command;
  assert.equal(bc.count,100);assert.ok(bc.ciphertext.length>16384&&bc.ciphertext.length<60000);assert.equal(bc.base,Date.parse(bp.genere_le));
  const clear=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(bc.nonce,'base64url'),additionalData:new TextEncoder().encode('ALFRED-CMD2|'+pair+'|'+bc.id+'|'+bc.base+'|'+bc.expires)},aes,Buffer.from(bc.ciphertext,'base64url'))));
  assert.deepEqual(clear,{id:bc.id,base:bc.base,expires:bc.expires,action:'classer_operations',items});
  // Validate the actual authenticated payload using Android's production
  // preview path and exact same richSnapshot projection. Preview is read only.
  const before=JSON.stringify(phone),review=previewBatch(phone,clear);
  assert.equal(review.rows.length,100);assert.equal(review.rows[0].target,'O1');
  assert.match(review.rows[0].before,/Commerce fictif/);assert.match(review.rows[0].after,/雪/);
  assert.equal(JSON.stringify(phone),before);
  assert.throws(()=>previewBatch(phone,{...clear,base:clear.base-1}));
  assert.equal((await siteTool('proposer_modifications',{...batchArgs,items:items.slice(0,99)})).isError,true);
  assert.equal((await relayCall('publish',{pair,envelope:await envelope(rich(Date.now()+1).payload,pair,key),automatic:true},device)).status,423);
  assert.equal((await relayCall('receipt',{pair,id:bc.id,status:'applied',count:100,applied:32},device)).status,200);
  const result=await siteTool('etat_modification');assert.equal(result.structuredContent.dernier_resultat.applied,32);assert.equal(result.structuredContent.dernier_resultat.count,100);
  const batch99=await siteTool('proposer_modifications',{...batchArgs,items:items.slice(0,99)});
  assert.equal(batch99.isError,false);assert.equal(batch99.structuredContent.count,99);
  assert.equal((await relayCall('receipt',{pair,id:batch99.structuredContent.id,status:'rejected',count:99,applied:0},device)).status,200);

  const oldApproval=await begin();await approve(oldApproval);
  const access=await deviceCall('access','DELETE',undefined,ownerDevice);assert.equal(access.status,200,await access.clone().text());assert.deepEqual(await access.json(),{supprime:true,relais_revoque:true});
  assert.equal(await db.prepare('SELECT * FROM pairs').first(),null);
  assert.equal((await rpc('tools/list',{},readToken)).status,401);
  assert.equal((await siteTool('test_consulter_budget')).isError,true);
  assert.equal(await bridgeDb.prepare('SELECT * FROM alfred_bridge').first(),null);
  assert.equal((await relayCall('commands',{pair},device)).status,401);
  assert.equal((await oldRelayCall('commands',{pair},device)).status,401);
  assert.notEqual((await form('/authorize',oldApproval.params,oldApproval.jar)).status,302);
  assert.deepEqual(await(await deviceCall('status','GET',undefined,ownerDevice)).json(),{association:'absente',authorized:false});
  assert.deepEqual(await(await deviceCall('access','DELETE',undefined,ownerDevice)).json(),{supprime:true,relais_revoque:true});
  assert.equal((await deviceCall('pair','POST',{},ownerDevice)).status,403);
  const retiring=await grant('alfred:read',{allTokens:true}),fresh=retiring.access_token;assert.ok(retiring.refresh_token);
  assert.equal((await rpc('tools/list',{},fresh)).status,200);
  assert.equal((await tool('consulter_budget',{},fresh)).isError,true);
  // Recovery is explicitly an admin re-provision of the hashed one-time secret, not a public reset.
  const second=await deviceCall('pair','POST',{},ownerDevice);assert.equal(second.status,201);
  const oldPair=(await second.json()).code.split('.');
  const oldRelayToken=(await(await relayCall('claim',{pair:oldPair[1],claim:oldPair[2]})).json()).token;
  const oldPending=await begin();assert.equal(oldPending.r.status,200);await approve(oldPending);
  const oauthKV=await mf.getKVNamespace('OAUTH_KV','mcp'),clientKey='client:'+client;
  const originalClient=await oauthKV.get(clientKey,'json');assert.deepEqual(originalClient.redirectUris,[cb]);
  await oauthKV.put(clientKey,JSON.stringify({...originalClient,redirectUris:[retiredCallback]}));
  assert.equal((await rpc('tools/list',{},retiring.access_token)).status,401);
  const retiredRefresh=await form('/token',{grant_type:'refresh_token',client_id:client,refresh_token:retiring.refresh_token,resource});
  assert.equal(retiredRefresh.status,400,await retiredRefresh.clone().text());assert.equal((await retiredRefresh.json()).error,'invalid_grant');
  await oauthKV.put(clientKey,JSON.stringify(originalClient));
  const replacement=random(),replacementHash=(await digest(replacement)).toString('hex');
  const recoveredEnv={...closedBindings,DB:db,DEVICE_ENROLLMENT_HASH:replacementHash,DEVICE_ENROLLMENT_EXPIRES_AT:new Date(Date.now()+20*60000).toISOString(),RELAY:await mf.getDurableObjectNamespace('RELAY','mcp')};
  const oauthStub={listUserGrants:async()=>({items:[]}),revokeGrant:async()=>{}};
  const nativeEnroll=env=>deviceRequest(new Request(base+'/api/device/enroll',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({enrollmentCode:replacement})}),env,oauthStub);
  assert.equal((await nativeEnroll({...recoveredEnv,DEVICE_ENROLLMENT_EXPIRES_AT:new Date(Date.now()-1000).toISOString()})).status,403);
  assert.equal((await nativeEnroll({...recoveredEnv,DEVICE_ENROLLMENT_EXPIRES_AT:new Date(Date.now()+86400000).toISOString()})).status,403);
  const recovery=await nativeEnroll(recoveredEnv);assert.equal(recovery.status,201,await recovery.clone().text());const newDevice=(await recovery.json()).deviceToken;
  assert.notEqual(newDevice,ownerDevice);
  assert.equal((await deviceCall('status','GET',undefined,ownerDevice)).status,401);
  assert.equal((await rpc('tools/list',{},fresh)).status,401);
  assert.notEqual((await form('/authorize',oldPending.params,oldPending.jar)).status,302);
  assert.deepEqual(await(await deviceCall('status','GET',undefined,newDevice)).json(),{association:'absente',authorized:false});
  assert.equal((await nativeEnroll(recoveredEnv)).status,409);
  assert.equal((await relayCall('commands',{pair:oldPair[1]},oldRelayToken)).status,401);
  assert.equal(await db.prepare('SELECT * FROM pairs').first(),null);
  // Request limits operate independent of client ID; a fresh route/IP is not needed to reject spam.
  const limited=await Promise.all(Array.from({length:10},()=>deviceCall('enroll','POST',{enrollmentCode:random()})));
  assert.ok(limited.some(r=>r.status===429));
 }finally{await mf.dispose();}
});
