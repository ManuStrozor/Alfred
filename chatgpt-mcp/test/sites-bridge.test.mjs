import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createBridge,SITE,UPSTREAM} from '../sites-bridge/worker.mjs';
import {validRedirectUri,validAuthRequest,SITES_REDIRECT_URI,READ,RESOURCE} from '../device-auth.mjs';
const FINAL_SITE='https://alfred.levelstrawberry4.chatgpt.site';
const RETIRED_SITE='https://alfred-passerelle-test.levelstrawberry4.chatgpt.site';
const schema=readFileSync(new URL('../sites-bridge/drizzle/0001_bridge.sql',import.meta.url),'utf8');
const key=()=>Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
function fixture(){
 const sql=new DatabaseSync(':memory:');sql.exec(schema);
 const DB={prepare(statement){let args=[];const s=sql.prepare(statement);const q={bind(...values){args=values;return q},async first(){return s.get(...args)??null},async run(){return {meta:{changes:Number(s.run(...args).changes)}}}};return q}};
 let now=Date.now(),issued=[],remote=[],fail=null,beforeIssue=null,scope='alfred:read alfred:propose';
 const auth=()=>({access_token:'access-'+key(),refresh_token:'refresh-'+key(),expires_in:900,token_type:'bearer',scope});
 const handle=async(url,init)=>{
  remote.push({url,init});
  assert.equal(new URL(url).origin,UPSTREAM);assert.equal(init.redirect,'error');assert.equal(init.headers.cookie,undefined);assert.equal(init.headers['oai-authenticated-user-id'],undefined);assert.equal(init.headers['user-agent'],'Alfred-Sites-Bridge/1.0.0');
  switch(new URL(url).pathname){
   case '/register':{const args=JSON.parse(init.body);return Response.json({client_id:'client-test',redirect_uris:args.redirect_uris,token_endpoint_auth_method:'none'},{status:201})}
   case '/token':{if(fail==='token')throw Error('not available');const body=Object.fromEntries(init.body);
    assert.equal(body.resource,UPSTREAM+'/mcp');assert.equal(body.client_id,'client-test');if(body.grant_type==='authorization_code')assert.equal(body.redirect_uri,FINAL_SITE+'/alfred/return');else assert.equal(body.redirect_uri,undefined);
    if(beforeIssue)await beforeIssue();const credentials=auth();issued.push(credentials);return Response.json(credentials)}
   case '/mcp':{if(fail==='mcp401')return new Response(null,{status:401});const q=JSON.parse(init.body);assert.ok(init.headers.authorization.startsWith('Bearer access-'));
    if(q.method==='tools/list')return Response.json({jsonrpc:'2.0',id:q.id,result:{tools:[{name:'consulter_budget'}]}});
    return Response.json({jsonrpc:'2.0',id:q.id,result:{content:[{type:'text',text:'FICTIF'}],structuredContent:{synthetic:true,solde:1234},isError:false}})}
   default:throw Error('unexpected path');
  }
 };
 const bridge=createBridge(handle,()=>now),env={DB,ALFRED_BRIDGE_KEK:key()};
 const req=(path,method='GET',owner='owner-a',headers={},body)=>new Request(SITE+path,{method,headers:{...(owner?{'oai-authenticated-user-id':owner}:{}),...headers},...(body!==undefined?{body}:{})});
 const form=(path,owner='owner-a',origin=SITE)=>bridge.fetch(req(path,'POST',owner,{origin,'content-type':'application/x-www-form-urlencoded'},''),env);
 const tool=(name,args={},owner='owner-a')=>bridge.fetch(req('/mcp','POST',owner,{'content-type':'application/json'},JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})),env).then(r=>r.json()).then(r=>r.result??r.error);
 const begin=async(owner='owner-a')=>{const r=await form('/alfred/start',owner);assert.equal(r.status,303);const url=new URL(r.headers.get('location')),cookie=r.headers.get('set-cookie').split(';')[0];assert.equal(url.origin,UPSTREAM);assert.equal(url.searchParams.get('redirect_uri'),FINAL_SITE+'/alfred/return');return {query:url.searchParams,cookie}};
 const callback=(a,{owner='owner-a',state=a.query.get('state'),cookie=a.cookie,iss=UPSTREAM,code='synthetic-code'}={})=>bridge.fetch(req('/alfred/return?'+new URLSearchParams({state,iss,code}),'GET',owner,{cookie}),env);
 const link=async()=>{const a=await begin();assert.equal((await callback(a)).status,303);return a};
 return {sql,env,remote,issued,req,form,tool,begin,callback,link,bridge,restart:()=>createBridge(handle,()=>now),setTime:x=>now=x,advance:x=>now+=x,setFail:x=>fail=x,setScope:x=>scope=x,beforeIssue:x=>beforeIssue=x};
}
test('exact opt-in Sites redirect only; legacy unchanged; PKCE still mandatory',()=>{
 const env={CHATGPT_REDIRECT_URI:'https://chatgpt.com/connector_platform_oauth_redirect'};
 assert.equal(validRedirectUri(env.CHATGPT_REDIRECT_URI,env),true);
 assert.equal(validRedirectUri(SITES_REDIRECT_URI,env),false);
 assert.equal(validRedirectUri(SITES_REDIRECT_URI,{...env,ALFRED_SITES_REDIRECT_URI:'https://evil.example/alfred/return'}),false);
 const enabled={...env,ALFRED_SITES_REDIRECT_URI:SITES_REDIRECT_URI};
 const retired='https://alfred-passerelle-test.levelstrawberry4.chatgpt.site/alfred/return';
 assert.equal(SITES_REDIRECT_URI,'https://alfred.levelstrawberry4.chatgpt.site/alfred/return');
 assert.equal(validRedirectUri(retired,enabled),false);
 assert.equal(validRedirectUri(retired,{...env,ALFRED_SITES_REDIRECT_URI:retired}),false);
 assert.equal(validRedirectUri(SITES_REDIRECT_URI,enabled),true);
 for(const uri of [SITES_REDIRECT_URI+'?x=1',SITES_REDIRECT_URI+'/',SITES_REDIRECT_URI.replace('https://','http://'),'https://evil.example/alfred/return'])assert.equal(validRedirectUri(uri,enabled),false);
 const request={redirectUri:SITES_REDIRECT_URI,responseType:'code',codeChallengeMethod:'S256',codeChallenge:'a'.repeat(43),resource:RESOURCE,scope:[READ]};
 assert.equal(validAuthRequest(request,enabled),true);assert.equal(validAuthRequest({...request,codeChallengeMethod:'plain'},enabled),false);
});
test('owner/OAuth state, issuer, browser binding, one-use exchange, sealed storage and bounded tool forwarding',async()=>{
 const f=fixture();try{
 assert.equal((await f.form('/alfred/start','owner-a','https://evil.example')).status,403);
 assert.equal((await f.tool('tester_connexion_alfred',{},null)).isError,true);
 assert.equal(f.remote.length,0);
 const a=await f.begin();
 const bad=await f.callback(a,{owner:'owner-b'});assert.equal(bad.status,403);
 assert.equal((await f.callback(a,{cookie:'__Host-alfred_bridge='+key()})).status,403);
 assert.equal((await f.callback(a,{iss:'https://wrong.example'})).status,403);
 assert.equal((await f.callback(a,{state:key()})).status,403);
 assert.equal(f.remote.length,1);
 const result=await f.callback(a);assert.equal(result.status,303);assert.equal(result.headers.get('location'),'/');
 assert.equal((await f.callback(a)).status,403);assert.equal(f.issued.length,1);
 const stored=f.sql.prepare('SELECT * FROM alfred_bridge').get();
 assert.equal(stored.stage,'active');assert.equal(stored.state_hash,null);assert.equal(stored.browser_hash,null);
 assert.ok(!JSON.stringify(stored).includes(f.issued[0].access_token));assert.ok(!JSON.stringify(stored).includes(f.issued[0].refresh_token));assert.ok(!JSON.stringify(stored).includes('owner-a'));
 assert.equal((await f.tool('test_consulter_budget',{},'owner-b')).isError,true);
 const ok=await f.tool('tester_connexion_alfred');assert.equal(ok.isError,false);assert.equal(JSON.parse(ok.content[0].text).instantaneLu,false);
 const data=await f.tool('test_consulter_budget');assert.equal(data.structuredContent.synthetic,true);
 const last=f.remote.at(-1),q=JSON.parse(last.init.body);assert.equal(q.params.name,'consulter_budget');assert.equal(last.url,UPSTREAM+'/mcp');
 assert.equal((await f.tool('test_consulter_budget',{url:'https://evil.example'})).isError,true);
 assert.equal((await f.tool('unknown')).code,-32602);
 const row=f.sql.prepare('SELECT * FROM alfred_bridge').get();assert.ok(!JSON.stringify(row).includes('FICTIF'));
 }finally{f.sql.close()}
});
test('read-only approval enforced; refresh encrypted; phone revocation 401 erases the bridge token',async()=>{
 const f=fixture();try{
 f.setScope('alfred:read');await f.link();
 const before=f.remote.length;assert.equal((await f.tool('test_proposer_modification',{})).isError,true);assert.equal((await f.tool('proposer_modifications',{})).isError,true);assert.equal(f.remote.length,before);
 f.advance(850000);const result=await f.tool('test_consulter_budget');assert.equal(result.isError,false);assert.equal(f.issued.length,2);
 const refresh=f.remote.find(r=>r.url.endsWith('/token')&&r.init.body.get('grant_type')==='refresh_token');assert.equal(refresh.init.body.get('refresh_token'),f.issued[0].refresh_token);assert.equal(refresh.init.body.get('scope'),'alfred:read');
 const stored=f.sql.prepare('SELECT * FROM alfred_bridge').get();assert.ok(!JSON.stringify(stored).includes(f.issued[1].refresh_token));
 f.setFail('mcp401');assert.equal((await f.tool('test_consulter_budget')).isError,true);assert.equal(f.sql.prepare('SELECT * FROM alfred_bridge').get(),undefined);
 }finally{f.sql.close()}
});
test('scope expansion and refresh ambiguity fail closed, no retry',async()=>{const f=fixture();try{
 f.setScope('alfred:read');await f.link();f.advance(850000);f.setScope('alfred:read alfred:propose');
 assert.equal((await f.tool('test_consulter_budget')).isError,true);assert.equal(f.sql.prepare('SELECT * FROM alfred_bridge').get(),undefined);
 const count=f.remote.length;assert.equal((await f.tool('test_consulter_budget')).isError,true);assert.equal(f.remote.length,count);
 }finally{f.sql.close()}});
test('expired pending and forgotten session cannot be resurrected',async()=>{const f=fixture();try{
 const a=await f.begin();f.advance(600001);assert.equal((await f.callback(a)).status,403);
 const b=await f.begin();assert.equal((await f.form('/alfred/forget')).status,303);assert.equal((await f.callback(b)).status,403);
 assert.equal(f.issued.length,0);
 }finally{f.sql.close()}});

test('concurrent callback exchanges once; forgetting while exchange runs prevents a new session',async()=>{
 const f=fixture();try{
 const a=await f.begin();
 const two=await Promise.all([f.callback(a),f.callback(a)]);assert.deepEqual(two.map(r=>r.status).sort(),[303,403]);assert.equal(f.issued.length,1);
 await f.form('/alfred/forget');
 const b=await f.begin();let release,entered;
 const gate=new Promise(r=>release=r),enteredPromise=new Promise(r=>entered=r);
 f.beforeIssue(async()=>{entered();await gate});
 const running=f.callback(b);await enteredPromise;
 await f.form('/alfred/forget');release();
 assert.equal((await running).status,403);assert.equal(f.sql.prepare('SELECT * FROM alfred_bridge').get(),undefined);
 }finally{f.sql.close()}
});
test('concurrent refresh is serialized, failure does not retry',async()=>{
 const f=fixture();try{
 await f.link();f.advance(850000);
 let release,entered;const gate=new Promise(r=>release=r),enteredPromise=new Promise(r=>entered=r);
 f.beforeIssue(async()=>{entered();await gate});
 const running=f.tool('test_consulter_budget');await enteredPromise;
 assert.equal((await f.tool('test_consulter_budget')).isError,true);
 release();assert.equal((await running).isError,false);assert.equal(f.issued.length,2);
 }finally{f.sql.close()}
});

// Regression: with no-referrer, Firefox's native form POST has Origin: null.
// strict-origin on form documents sends only the true origin, without paths/queries.
test('native form documents share origin only; null and foreign origins rejected; callbacks remain private',async()=>{
 const f=fixture();try{
 const home=await f.bridge.fetch(f.req('/'),f.env);
 assert.equal(home.status,200);assert.equal(home.headers.get('referrer-policy'),'strict-origin');assert.match(await home.text(),/Autoriser via Alfred/);
 for(const origin of ['null','https://evil.example']){
   const denied=await f.form('/alfred/start','owner-a',origin);
   assert.equal(denied.status,403);assert.equal(denied.headers.get('referrer-policy'),'no-referrer');
 }
 const cross=await f.bridge.fetch(f.req('/alfred/start','POST','owner-a',{origin:SITE,'sec-fetch-site':'cross-site','content-type':'application/x-www-form-urlencoded'},''),f.env);
 assert.equal(cross.status,403);assert.equal(f.remote.length,0);
 const valid=await f.bridge.fetch(f.req('/alfred/start','POST','owner-a',{origin:SITE,'sec-fetch-site':'same-origin','content-type':'application/x-www-form-urlencoded'},''),f.env);
 assert.equal(valid.status,303);assert.equal(valid.headers.get('referrer-policy'),'no-referrer');assert.equal(f.remote.length,1);
 const pending=await f.bridge.fetch(f.req('/'),f.env);assert.equal(pending.headers.get('referrer-policy'),'strict-origin');
 const conflict=await f.form('/alfred/start');assert.equal(conflict.status,409);assert.equal(conflict.headers.get('referrer-policy'),'strict-origin');
 const malformed=await f.bridge.fetch(f.req('/alfred/return?code=synthetic'),f.env);assert.equal(malformed.status,403);assert.equal(malformed.headers.get('referrer-policy'),'no-referrer');
 const removed=await f.form('/alfred/forget');assert.equal(removed.status,303);assert.equal(removed.headers.get('referrer-policy'),'no-referrer');
 }finally{f.sql.close()}
});

test('definitive Site advertises canonical tools only, keeps authorized legacy aliases and owner storage',async()=>{
 const f=fixture();try{
 const before=await f.bridge.fetch(f.req('/'),f.env);
 const html=await before.text();assert.match(html,/Alfred · connexion privée/);assert.match(html,/name="description" content="Assistant budgétaire personnel privé, connecté à Alfred\."/);assert.doesNotMatch(html,/passerelle de test|données réelles pour la recette/);
 const list=async(bridge)=>bridge.fetch(f.req('/mcp','POST','owner-a',{'content-type':'application/json'},JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})),f.env).then(r=>r.json()).then(r=>r.result.tools);
 const tools=await list(f.bridge);const names=tools.map(t=>t.name);assert.equal(new Set(names).size,names.length);assert.equal(names.length,12);
 for(const name of ['consulter_budget','consulter_operations','proposer_modification','proposer_modifications','etat_modification','tester_connexion_alfred'])assert.ok(names.includes(name));
 assert.ok(tools.every(t=>!t.name.startsWith('test_')&&!t.description.includes('RECETTE ALFRED')));
 await f.link();const row=f.sql.prepare('SELECT * FROM alfred_bridge').get();assert.ok(row.encrypted);assert.equal(row.stage,'active');
 const count=f.remote.length;const live=await f.tool('consulter_budget');assert.equal(live.isError,false);assert.equal(live.structuredContent.synthetic,true);
 const cached=await f.tool('test_consulter_budget');assert.equal(cached.isError,false);assert.equal(cached.structuredContent.synthetic,true);
 assert.equal(f.remote.length,count+2);assert.equal(f.sql.prepare('SELECT * FROM alfred_bridge').get().generation,row.generation);
 assert.equal(JSON.parse((await f.tool('tester_connexion_alfred')).content[0].text).mode,'connexion_privee');
 assert.equal((await f.tool('consulter_budget',{},'owner-b')).isError,true);
 }finally{f.sql.close()}
});

test('batch forwarding is bounded, proposal scope protected, never automatically repeated',async()=>{
 const f=fixture();try{
 await f.link();
 const batch={publication:new Date().toISOString(),items:Array.from({length:100},(_,i)=>({action:'classer_operation',target:'O'+(i+1),rule:'Besoins',category:'雪'.repeat(100)}))};
 assert.ok(Buffer.byteLength(JSON.stringify(batch))>16384);
 const before=f.remote.length;
 const result=await f.tool('proposer_modifications',batch);
 assert.equal(result.isError,false);
 assert.equal(f.remote.length,before+1);
 assert.deepEqual(JSON.parse(f.remote.at(-1).init.body).params,{name:'proposer_modifications',arguments:batch});
 assert.ok(!JSON.stringify(f.sql.prepare('SELECT * FROM alfred_bridge').get()).includes('雪'));
 const tooLarge={...batch,items:batch.items.map(x=>({...x,category:'x'.repeat(1000)}))};
 const prior=f.remote.length;assert.equal((await f.tool('proposer_modifications',tooLarge)).code,-32000);assert.equal(f.remote.length,prior);
 f.setFail('mcp401');assert.equal((await f.tool('proposer_modifications',batch)).isError,true);assert.equal(f.remote.length,prior+1);
 }finally{f.sql.close()}
});


test('clean Site slug uses one exact origin and rejects the retired host before authentication, forwarding or callback exchange',async()=>{
 const f=fixture();try{
 assert.equal(SITE,FINAL_SITE);
 for(const origin of [RETIRED_SITE,'http://alfred.levelstrawberry4.chatgpt.site','https://alfred.levelstrawberry4.chatgpt.site.evil.example','https://evil.example']){
  const headers={'oai-authenticated-user-id':'owner-a',origin,'content-type':'application/x-www-form-urlencoded'};
  for(const [path,method,body] of [['/','GET',undefined],['/alfred/return?code=fictif&state=fictif','GET',undefined],['/alfred/start','POST',''],['/alfred/forget','POST',''],['/mcp','POST',JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})]]){
   const request=new Request(origin+path,{method,headers,...(body===undefined?{}:{body})});
   assert.equal((await f.bridge.fetch(request,f.env)).status,400);
  }
  assert.equal((await f.form('/alfred/start','owner-a',origin)).status,403);
 }
 assert.equal(f.remote.length,0);assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM alfred_bridge').get().n,0);
 const a=await f.begin();assert.equal(a.query.get('redirect_uri'),FINAL_SITE+'/alfred/return');
 const request=f.remote.find(r=>r.url.endsWith('/register'));assert.deepEqual(JSON.parse(request.init.body).redirect_uris,[FINAL_SITE+'/alfred/return']);
 const before=f.sql.prepare('SELECT * FROM alfred_bridge').get();
 const oldReturn=new Request(RETIRED_SITE+'/alfred/return?'+new URLSearchParams({state:a.query.get('state'),iss:UPSTREAM,code:'synthetic-code'}),{headers:{'oai-authenticated-user-id':'owner-a',cookie:a.cookie}});
 assert.equal((await f.bridge.fetch(oldReturn,f.env)).status,400);assert.equal(f.remote.length,1);assert.deepEqual(f.sql.prepare('SELECT * FROM alfred_bridge').get(),before);
 const maliciousHeader=await f.bridge.fetch(f.req('/alfred/start','POST','owner-a',{origin:RETIRED_SITE,'content-type':'application/x-www-form-urlencoded','x-forwarded-host':'alfred.levelstrawberry4.chatgpt.site'},''),f.env);assert.equal(maliciousHeader.status,403);
 assert.equal((await f.callback(a)).status,303);assert.equal(f.issued.length,1);
 }finally{f.sql.close()}
});

test('same project state and encrypted grant survive bridge restart; future refresh never carries a redirect URI',async()=>{
 const f=fixture();try{
 await f.link();const prior=f.sql.prepare('SELECT * FROM alfred_bridge').get();
 const restarted=f.restart();
 // This is the same Site-scoped owner, same database and same KEK. No
 // code or cookie is needed to read the existing active grant on reload.
 const check=()=>restarted.fetch(f.req('/mcp','POST','owner-a',{'content-type':'application/json'},JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'tester_connexion_alfred',arguments:{}}})),f.env).then(r=>r.json()).then(r=>r.result);
 assert.equal((await check()).isError,false);assert.deepEqual(f.sql.prepare('SELECT * FROM alfred_bridge').get(),prior);
 f.advance(850000);assert.equal((await check()).isError,false);assert.equal(f.issued.length,2);
 const refresh=Object.fromEntries(f.remote.find(r=>r.url.endsWith('/token')&&r.init.body.get('grant_type')==='refresh_token').init.body);assert.equal(refresh.redirect_uri,undefined);assert.equal(refresh.resource,UPSTREAM+'/mcp');
 const next=f.sql.prepare('SELECT * FROM alfred_bridge').get();assert.equal(next.generation,prior.generation);assert.notEqual(next.encrypted,prior.encrypted);
 }finally{f.sql.close()}
});

test('Android start opens only a pending browser-bound OAuth flow, verified callback returns through the existing MCP host',async()=>{
 const f=fixture();try{
  const noOwner=await f.bridge.fetch(f.req('/?app=1','GET',null),f.env);assert.equal(noOwner.status,403);
  const home=await f.bridge.fetch(f.req('/?app=1'),f.env),html=await home.text();
  assert.equal(home.status,200);assert.equal(home.headers.get('referrer-policy'),'strict-origin');
  assert.match(html,/action="\/alfred\/start"/);assert.match(html,/name="app" value="1"/);assert.match(html,/requestSubmit/);assert.match(html,/Autre méthode/);
  const nonce=html.match(/<script nonce="([A-Za-z0-9_-]+)">/)[1];assert.ok(home.headers.get('content-security-policy').includes("script-src 'nonce-"+nonce+"'"));
  assert.equal(f.remote.length,0);assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM alfred_bridge').get().n,0);
  const form=(body,origin=SITE,owner='owner-a')=>f.bridge.fetch(f.req('/alfred/start','POST',owner,{origin,'content-type':'application/x-www-form-urlencoded'},body),f.env);
  for(const [body,origin] of [['app=1','https://evil.example'],['app=1&app=1',SITE],['app=0',SITE],['app=1&redirect=https://evil.example',SITE]])assert.equal((await form(body,origin)).status,403);
  assert.equal(f.remote.length,0);
  const start=await form('app=1');assert.equal(start.status,303);const u=new URL(start.headers.get('location')),cookie=start.headers.get('set-cookie').split(';')[0];
  assert.equal(u.origin,UPSTREAM);assert.equal(u.searchParams.get('redirect_uri'),FINAL_SITE+'/alfred/return');assert.equal(u.searchParams.get('alfred_app'),'1');assert.equal(u.searchParams.get('code_challenge_method'),'S256');
  const a={query:u.searchParams,cookie};const before=f.sql.prepare('SELECT * FROM alfred_bridge').get();assert.equal(before.stage,'pending');
  const repeated=await form('app=1');assert.equal(repeated.status,409);assert.deepEqual(f.sql.prepare('SELECT * FROM alfred_bridge').get(),before);
  const invalid=await f.callback(a,{cookie:'__Host-alfred_bridge='+key()});assert.equal(invalid.status,403);assert.equal(f.issued.length,0);
  const res=await f.callback(a),out=await res.text();assert.equal(res.status,200);assert.match(out,/ChatGPT connecté/);assert.match(out,/https:\/\/alfred-mcp\.manustrozor\.workers\.dev\/app\/chatgpt\/connected/);assert.match(out,/Revenir à Alfred/);assert.doesNotMatch(out,/window\.location\.assign|<script/);
  assert.equal(res.headers.get('referrer-policy'),'no-referrer');assert.match(res.headers.get('set-cookie'),/Max-Age=0/);
  const check=f.remote.at(-1);assert.equal(new URL(check.url).pathname,'/mcp');assert.equal(JSON.parse(check.init.body).method,'tools/list');
  assert.equal((await f.callback(a)).status,403);assert.equal(f.issued.length,1);
  assert.equal(f.sql.prepare('SELECT * FROM alfred_bridge').get().stage,'active');assert.doesNotMatch(out,/access-|refresh-|synthetic-code/);
 }finally{f.sql.close()}
});
test('Android return checks existing grant; not connected on 401; no automatic deletion or scope expansion',async()=>{
 const f=fixture();try{
  await f.link();const prior=f.sql.prepare('SELECT * FROM alfred_bridge').get();
  const existing=await f.bridge.fetch(f.req('/?app=1'),f.env),html=await existing.text();assert.match(html,/ChatGPT connecté/);assert.match(html,/Modifier les autorisations/);assert.doesNotMatch(html,/requestSubmit|location\.assign/);assert.deepEqual(f.sql.prepare('SELECT * FROM alfred_bridge').get(),prior);
  const forbidden=await f.bridge.fetch(f.req('/alfred/forget','POST','owner-a',{origin:'https://evil.example','content-type':'application/x-www-form-urlencoded'},'app=1'),f.env);assert.equal(forbidden.status,403);assert.deepEqual(f.sql.prepare('SELECT * FROM alfred_bridge').get(),prior);
  f.setFail('mcp401');const invalid=await f.bridge.fetch(f.req('/?app=1'),f.env),invalidHtml=await invalid.text();assert.doesNotMatch(invalidHtml,/ChatGPT connecté/);assert.match(invalidHtml,/name="app" value="1"/);assert.equal(f.sql.prepare('SELECT * FROM alfred_bridge').get(),undefined);
  f.setFail(null);const start=await f.bridge.fetch(f.req('/alfred/start','POST','owner-a',{origin:SITE,'content-type':'application/x-www-form-urlencoded'},'app=1'),f.env);const u=new URL(start.headers.get('location')),a={query:u.searchParams,cookie:start.headers.get('set-cookie').split(';')[0]};
  f.setFail('mcp401');const failed=await f.callback(a);assert.equal(failed.status,503);assert.doesNotMatch(await failed.text(),/ChatGPT connecté/);assert.equal(f.sql.prepare('SELECT * FROM alfred_bridge').get(),undefined);
 }finally{f.sql.close()}
});
