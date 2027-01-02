import { tools } from '../relay/contracts/worker/index.js';
import { batchTool, proposalToolName, MAX_MCP_BODY } from '../relay/contracts/worker/rich.js';

// Definitive origin on the existing private Site project. Reject the old host
// after the slug cutover; accepting it would let a future slug owner act as
// the OAuth callback target. No dynamic Host or Origin trust.
export const SITE='https://alfred.levelstrawberry4.chatgpt.site';
export const UPSTREAM='https://alfred-mcp.manustrozor.workers.dev';
const RESOURCE=UPSTREAM+'/mcp', CALLBACK=SITE+'/alfred/return';
const APP_RETURN=UPSTREAM+'/app/chatgpt/connected';
const READ='alfred:read', PROPOSE='alfred:propose';
const MIN=60000, DAY=86400000, PENDING=10*MIN, SESSION=30*DAY;
const encoder=new TextEncoder(), decoder=new TextDecoder('utf-8',{fatal:true});
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const from64=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(value.length/4)*4,'=')),c=>c.charCodeAt(0));
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const hash=async s=>b64(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(s))));
const keyOK=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{43}$/.test(s)&&from64(s).length===32&&b64(from64(s))===s;
const exact=(v,ks)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>ks.includes(k));
const escape=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const opaque=s=>typeof s==='string'&&s.length>0&&s.length<=4096&&!/[\x00-\x20\x7f]/.test(s);
const scopeOK=scopes=>Array.isArray(scopes)&&scopes.includes(READ)&&scopes.length<=2&&new Set(scopes).size===scopes.length&&scopes.every(x=>x===READ||x===PROPOSE);
const scopes=s=>typeof s==='string'?s.trim().split(/\s+/):[];
const headers={'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'};
const cookieName='__Host-alfred_bridge';
const setCookie=(value,ttl)=>cookieName+'='+value+'; Path=/; Max-Age='+ttl+'; HttpOnly; Secure; SameSite=Lax';
const cookie=(r)=>{const values=(r.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(cookieName+'=')).map(x=>x.slice(cookieName.length+1));return values.length===1&&keyOK(values[0])?values[0]:null};
const json=(value,status=200)=>Response.json(value,{status,headers});
const rpc=(id,result)=>json({jsonrpc:'2.0',id,result});
const rpcError=(id,code,message)=>json({jsonrpc:'2.0',id,error:{code,message}});
const toolError=message=>({content:[{type:'text',text:message}],isError:true});
const redirect=(location,clear=false,value=null)=>new Response(null,{status:303,headers:{...headers,location,...(clear?{'set-cookie':setCookie('',0)}:value?{'set-cookie':setCookie(value,600)}:{})}});
// Form documents must expose only their origin so browser POSTs keep a genuine Origin header.
// Callback/error pages and redirects continue to use no-referrer; exact Origin validation remains mandatory.
function page(content,status=200,clear=false,formPage=false,scriptNonce=null){
 return new Response('<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Assistant budgétaire personnel privé, connecté à Alfred."><title>Alfred · connexion privée</title><style>body{font:18px system-ui;max-width:38rem;margin:3rem auto;padding:1.5rem;color:#171923;background:#f6f7fb}button{font:inherit;padding:.75rem 1rem;margin:.5rem 0;border-radius:12px;border:1px solid #6464db;background:#ececfb;color:#222}a{color:#3939ad}h1{font-size:1.6rem}</style><main><h1>Alfred · connexion privée</h1>'+content+'</main></html>',{status,headers:{...headers,...(formPage?{'referrer-policy':'strict-origin'}:{}),'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://alfred-mcp.manustrozor.workers.dev; base-uri 'none'; frame-ancestors 'none'"+(scriptNonce?"; script-src 'nonce-"+scriptNonce+"'":''),'x-frame-options':'DENY',...(clear?{'set-cookie':setCookie('',0)}:{})}});
}
const home='<p>Alfred consulte les données que tu choisis de partager et prépare des propositions à valider sur ton téléphone. Aucun accès bancaire direct ni instantané stocké dans cette passerelle privée.</p>';
const reset='<form method="post" action="/alfred/forget"><button>Oublier la session de la passerelle</button></form><p>Pour révoquer réellement tous les droits de connexion, utilise « Déconnecter » dans Alfred Android.</p>';
const startForm='<form method="post" action="/alfred/start"><button>Autoriser via Alfred</button></form>';
// Android mode is UI-only; starting a pending OAuth transaction never grants access.
function appStartPage(){
 const nonce=random();
 return page('<p>Connecte ChatGPT à Alfred. Tu confirmeras les permissions sur ton téléphone.</p><form id="alfred-start" method="post" action="/alfred/start"><input type="hidden" name="app" value="1"><button>Connecter ChatGPT</button></form><p><a href="/">Autre méthode</a></p><script nonce="'+nonce+'">document.getElementById("alfred-start").requestSubmit();</script>',200,false,true,nonce);
}
function appConnectedPage(clear=false,auto=true){
 const nonce=auto?random():null,link='<p><a id="alfred-return" href="'+APP_RETURN+'">Revenir à Alfred</a></p>';
 const renew='<form method="post" action="/alfred/forget"><input type="hidden" name="app" value="1"><button>Modifier les autorisations</button></form><p>Tu devras confirmer de nouveau sur le téléphone. Cela ne supprime aucune donnée locale.</p>';
 return page('<p>ChatGPT connecté.</p>'+link+(auto?'<script nonce="'+nonce+'">window.location.assign(document.getElementById("alfred-return").href);</script>':renew),200,clear,!auto,nonce);
}
function appRetryPage(clear=false){return page('<p>Impossible de vérifier la connexion. Réessaie depuis Alfred.</p><p><a href="/?app=1">Réessayer</a></p>',503,clear);}
const failure=()=>page('<p>Autorisation refusée, expirée ou service indisponible. Recommence depuis la passerelle.</p><p><a href="/">Retour à Alfred</a></p>',403,true);

async function owner(req){
 const id=req.headers.get('oai-authenticated-user-id');
 return typeof id==='string'&&id.length>0&&id.length<=256&&!/[\x00-\x20\x7f]/.test(id)?hash('alfred-sites-owner-v1|'+id):null;
}
function ready(env){return env?.DB&&keyOK(env.ALFRED_BRIDGE_KEK)}
async function aes(env){return crypto.subtle.importKey('raw',from64(env.ALFRED_BRIDGE_KEK),'AES-GCM',false,['encrypt','decrypt'])}
const aad=(own,gen,kind)=>encoder.encode('ALFRED-SITES1|'+own+'|'+gen+'|'+kind);
async function seal(env,own,gen,kind,obj){
 const iv=crypto.getRandomValues(new Uint8Array(12)),data=encoder.encode(JSON.stringify(obj));
 const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(own,gen,kind)},await aes(env),data));
 return b64(iv)+'.'+b64(cipher);
}
async function open(env,own,gen,kind,value){
 const [iv,enc,...extra]=value.split('.');if(extra.length||!iv||!enc||value.length>65536)throw Error('invalid envelope');
 return JSON.parse(decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:from64(iv),additionalData:aad(own,gen,kind)},await aes(env),from64(enc))));
}
async function boundedJSON(response,max=262144){
 if(!response.body||Number(response.headers.get('content-length'))>max)throw Error('body');
 const reader=response.body.getReader(),chunks=[];let len=0;
 for(;;){const {done,value}=await reader.read();if(done)break;len+=value.length;if(len>max){await reader.cancel();throw Error('body');}chunks.push(value)}
 const data=new Uint8Array(len);let offset=0;for(const c of chunks){data.set(c,offset);offset+=c.length;}
 return JSON.parse(decoder.decode(data));
}
async function smallForm(req){
 if(req.headers.get('origin')!==SITE||req.headers.get('sec-fetch-site')==='cross-site')throw Error('origin');
 if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(req.headers.get('content-type')||''))throw Error('content type');
 if(Number(req.headers.get('content-length'))>512)throw Error('body');
 const reader=req.body?.getReader(),chunks=[];let size=0;
 if(reader)for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>512){await reader.cancel();throw Error('body')}chunks.push(value)}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
 return new URLSearchParams(decoder.decode(bytes));
}
function remoteCredentials(body,clientId,allowed,now){
 const grant=scopes(body?.scope);
 if(!opaque(clientId)||!opaque(body?.access_token)||!opaque(body?.refresh_token)||String(body.token_type).toLowerCase()!=='bearer'||!Number.isSafeInteger(body.expires_in)||body.expires_in<=0||body.expires_in>900||!scopeOK(grant)||!grant.every(s=>allowed.includes(s)))throw Error('token contract');
 return {clientId,access:body.access_token,refresh:body.refresh_token,scope:grant,accessExpires:now+body.expires_in*1000};
}
const row=(env,own)=>env.DB.prepare('SELECT * FROM alfred_bridge WHERE owner_hash=?').bind(own).first();
const drop=(env,own,gen)=>env.DB.prepare('DELETE FROM alfred_bridge WHERE owner_hash=? AND generation=?').bind(own,gen).run();
async function cleanup(env,own,now){
 // Short-lived pending/exchange and refresh leases are never retried after uncertain exchange.
 await env.DB.prepare("DELETE FROM alfred_bridge WHERE owner_hash=? AND (expires_at<=? OR (stage='refreshing' AND lease_until<=?))").bind(own,now,now).run();
}
const canonical=[...tools,batchTool].filter(t=>!t.name.endsWith('_importe'));
const expose=Object.freeze(canonical.map(t=>({...t})));
const available=[{name:'tester_connexion_alfred',description:'Teste l’autorisation de la passerelle privée contre Cloudflare sans lire d’instantané.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false}},...expose];
// Accept cached pre-promotion clients without advertising duplicate tools or changing privileges.
const routes=new Map(canonical.flatMap(t=>[[t.name,t.name],['test_'+t.name,t.name]]));
const connectMessage='Alfred n’est pas connecté. Ouvre '+SITE+' et valide la connexion sur ton téléphone.';

export function createBridge(fetcher=fetch,clock=()=>Date.now()){
 const callUpstream=(path,init)=>fetcher(UPSTREAM+path,{...init,headers:{...init.headers,'user-agent':'Alfred-Sites-Bridge/1.0.0'},redirect:'error',signal:AbortSignal.timeout(10000)});
 async function token(values){
  const res=await callUpstream('/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded',accept:'application/json'},body:new URLSearchParams(values)});
  if(res.status!==200)throw Error('token rejected');return boundedJSON(res,32768);
 }
 async function start(req,env,own,now){
  const form=await smallForm(req);const appFlow=form.get('app')==='1'&&form.getAll('app').length===1&&[...form.keys()].length===1;
  if([...form.keys()].length!==0&&!appFlow)throw Error('form');
  await cleanup(env,own,now);
  if(await row(env,own))return page(home+'<p>Une connexion existe ou une autorisation attend ta décision.</p>'+reset,409,false,true);
  const state=random(),browser=random(),verifier=random(),gen=random();
  const reg=await callUpstream('/register',{method:'POST',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify({client_name:'Alfred – connexion privée',redirect_uris:[CALLBACK],token_endpoint_auth_method:'none',grant_types:['authorization_code','refresh_token'],response_types:['code']})});
  if(reg.status!==201)throw Error('registration');
  const data=await boundedJSON(reg,32768);
  if(!opaque(data.client_id)||data.client_secret||data.token_endpoint_auth_method!=='none'||!Array.isArray(data.redirect_uris)||data.redirect_uris.length!==1||data.redirect_uris[0]!==CALLBACK)throw Error('registration contract');
  const saved=await env.DB.prepare('INSERT OR IGNORE INTO alfred_bridge(owner_hash,generation,stage,expires_at,state_hash,browser_hash,encrypted) VALUES(?,?,?,?,?,?,?)').bind(own,gen,'pending',now+PENDING,await hash(state),await hash(browser),await seal(env,own,gen,'pending',{clientId:data.client_id,verifier,...(appFlow?{appFlow:true}:{})})).run();
  if(saved.meta?.changes!==1)return page(home+'<p>Une autre autorisation a démarré.</p>'+reset,409,false,true);
  const query=new URLSearchParams({response_type:'code',client_id:data.client_id,redirect_uri:CALLBACK,resource:RESOURCE,scope:READ+' '+PROPOSE,state,code_challenge:await hash(verifier),code_challenge_method:'S256'});
  // Hint only for browser UX, never used to determine scope or authorization.
  if(appFlow)query.set('alfred_app','1');
  return redirect(UPSTREAM+'/authorize?'+query,false,browser);
 }
 async function callback(req,env,own,now,url){
  const q=url.searchParams,state=q.get('state'),browser=cookie(req);
  if(!keyOK(state)||!browser||q.getAll('state').length!==1||q.getAll('iss').length!==1||q.get('iss')!==UPSTREAM)return failure();
  const code=q.get('code'),err=q.get('error');
  if((!!code===!!err)||(code&&(!opaque(code)||q.getAll('code').length!==1))||(err&&q.getAll('error').length!==1))return failure();
  const claim=await env.DB.prepare("UPDATE alfred_bridge SET stage='exchanging',state_hash=NULL,browser_hash=NULL WHERE owner_hash=? AND stage='pending' AND expires_at>? AND state_hash=? AND browser_hash=? RETURNING generation,encrypted").bind(own,now,await hash(state),await hash(browser)).first();
  if(!claim)return failure();
  try{
   if(err)throw Error('denied');
   const pending=await open(env,own,claim.generation,'pending',claim.encrypted);
   if(!opaque(pending?.clientId)||!keyOK(pending?.verifier))throw Error('pending');
   const body=await token({grant_type:'authorization_code',code,code_verifier:pending.verifier,redirect_uri:CALLBACK,client_id:pending.clientId,resource:RESOURCE});
   const current=clock(),credentials=remoteCredentials(body,pending.clientId,[READ,PROPOSE],current);
   const encrypted=await seal(env,own,claim.generation,'session',credentials);
   const out=await env.DB.prepare("UPDATE alfred_bridge SET stage='active',expires_at=?,encrypted=?,lease_until=NULL WHERE owner_hash=? AND generation=? AND stage='exchanging' AND expires_at>?").bind(current+SESSION,encrypted,own,claim.generation,current).run();
   if(out.meta?.changes!==1)throw Error('stale callback');
   if(pending.appFlow===true){
    const check=await proxy(env,own,'tester_connexion_alfred',{},current);
    return check.isError?appRetryPage(true):appConnectedPage(true);
   }
   return redirect('/',true);
  }catch{await drop(env,own,claim.generation);return failure()}
 }
 async function session(env,own,now){
  await cleanup(env,own,now);const r=await row(env,own);
  if(!r||r.stage!=='active')return null;
  let creds;try{creds=await open(env,own,r.generation,'session',r.encrypted);if(!opaque(creds.clientId)||!opaque(creds.access)||!opaque(creds.refresh)||!scopeOK(creds.scope)||!Number.isFinite(creds.accessExpires))throw Error('invalid stored token')}catch{await drop(env,own,r.generation);return null}
  if(creds.accessExpires>now+MIN)return {...creds,generation:r.generation};
  const lease=await env.DB.prepare("UPDATE alfred_bridge SET stage='refreshing',lease_until=? WHERE owner_hash=? AND generation=? AND stage='active' AND encrypted=? AND expires_at>?").bind(now+2*MIN,own,r.generation,r.encrypted,now).run();
  if(lease.meta?.changes!==1)return null;
  try{
   const body=await token({grant_type:'refresh_token',refresh_token:creds.refresh,client_id:creds.clientId,resource:RESOURCE,scope:creds.scope.join(' ')});
   const current=clock(),fresh=remoteCredentials(body,creds.clientId,creds.scope,current);
   const out=await env.DB.prepare("UPDATE alfred_bridge SET stage='active',encrypted=?,lease_until=NULL WHERE owner_hash=? AND generation=? AND stage='refreshing' AND expires_at>? AND lease_until>?").bind(await seal(env,own,r.generation,'session',fresh),own,r.generation,current,current).run();
   if(out.meta?.changes!==1)throw Error('stale refresh');
   return {...fresh,generation:r.generation};
  }catch{await drop(env,own,r.generation);return null}
 }
 async function proxy(env,own,name,args,now){
  const creds=await session(env,own,now);if(!creds)return toolError(connectMessage);
  const check=name==='tester_connexion_alfred',upstream=routes.get(name);
  if(!check&&!upstream)return toolError('Outil inconnu.');
  if(proposalToolName(upstream)&&!creds.scope.includes(PROPOSE))return toolError('Permission de proposition refusée dans Alfred.');
  if(!exact(args,check?[]:Object.keys(canonical.find(t=>t.name===upstream)?.inputSchema?.properties||{})))return toolError('Arguments invalides.');
  // Never forward browser, Sites, cookie or client-provided headers. Fixed resource and allowlisted tool only.
  const id=random(),body=JSON.stringify({jsonrpc:'2.0',id,method:check?'tools/list':'tools/call',params:check?{}:{name:upstream,arguments:args}});
  if(encoder.encode(body).length>MAX_MCP_BODY)return toolError('Arguments trop volumineux.');
  let response;
  try{response=await callUpstream('/mcp',{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream',authorization:'Bearer '+creds.access},body});
   if(response.status===401){await drop(env,own,creds.generation);return toolError(connectMessage)}
   if(response.status!==200)return toolError(proposalToolName(upstream)?'Demande refusée ou résultat incertain : vérifie Alfred, ne répète pas la proposition.':'Alfred a refusé la demande ou est indisponible.');
   const v=await boundedJSON(response);
   if(v.jsonrpc!=='2.0'||v.id!==id||!v.result||v.error)throw Error('rpc response');
   const current=await row(env,own);if(!current||current.generation!==creds.generation||current.stage!=='active'||current.expires_at<=clock())return toolError(proposalToolName(upstream)?'Résultat incertain : vérifie les propositions dans Alfred avant toute répétition.':connectMessage);
   if(check){if(!Array.isArray(v.result.tools)||!v.result.tools.some(t=>t.name==='consulter_budget'))throw Error('tools');return {content:[{type:'text',text:JSON.stringify({mode:'connexion_privee',autorisation:true,propositions:creds.scope.includes(PROPOSE),instantaneLu:false})}],isError:false}}
   if(!Array.isArray(v.result.content)||v.result.content.length>4||!v.result.content.every(c=>c.type==='text'&&typeof c.text==='string'))throw Error('tool result');
   // The real MCP remains authoritative on freshness, scope, classification and validation.
   return {content:v.result.content.map(c=>({type:'text',text:c.text})),...(v.result.structuredContent?{structuredContent:v.result.structuredContent}:{}),isError:v.result.isError===true};
  }catch{return toolError(proposalToolName(upstream)?'Résultat incertain : vérifie Alfred avant toute répétition.':'Alfred est indisponible. Aucune opération n’a été répétée.')}
 }
 return {async fetch(req,env){
  const url=new URL(req.url),path=url.pathname,now=clock();
  // Sites routes only its own HTTPS host; prevent host/resource confusion.
  if(url.origin!==SITE||req.url.length>8192)return json({error:'invalid request'},400);
  const pathAllowed=['/','/alfred/start','/alfred/return','/alfred/forget','/mcp'];
  if(!pathAllowed.includes(path))return json({error:'not_found'},404);
  try{
   if(path==='/mcp'&&req.method==='POST'){
    const q=await boundedJSON(req,MAX_MCP_BODY);
    if(!q||q.jsonrpc!=='2.0'||typeof q.method!=='string')return rpcError(q?.id??null,-32600,'Requête invalide.');
    if(q.method==='server/discover')return rpc(q.id,{supportedVersions:['2026-07-28'],capabilities:{tools:{}}});
    if(q.method==='initialize')return rpc(q.id,{protocolVersion:'2026-07-28',capabilities:{tools:{}},serverInfo:{name:'alfred-sites-bridge',version:'1.0.0'}});
    if(q.method==='notifications/initialized')return new Response(null,{status:202});
    if(q.method==='tools/list')return rpc(q.id,{tools:available});
    if(q.method!=='tools/call')return rpcError(q.id,-32601,'Méthode inconnue.');
    const own=await owner(req);
    if(!own||!ready(env))return rpc(q.id,toolError('Identité Sites ou configuration requise.'));
    const name=q.params?.name,args=q.params?.arguments??{};
    if(typeof name!=='string'||(!routes.has(name)&&name!=='tester_connexion_alfred')||!exact(args,Object.keys(args||{})))return rpcError(q.id,-32602,'Outil ou arguments non admis.');
    return rpc(q.id,await proxy(env,own,name,args,now));
   }
   const own=await owner(req);
   if(!own||!ready(env))return page('<p>Identité propriétaire ou configuration manquante.</p>',403);
   if(path==='/'&&req.method==='GET'){
    await cleanup(env,own,now);let r=await row(env,own);
    if(url.search==='?app=1'){
     if(r?.stage==='active'){
      const checked=await proxy(env,own,'tester_connexion_alfred',{},now);
      if(!checked.isError)return appConnectedPage(false,false);
      r=await row(env,own);if(r)return appRetryPage();
     }
     if(!r)return appStartPage();
     return page('<p>Une connexion est déjà en cours. Si tu as annulé la demande, réinitialise-la avant de recommencer.</p>'+reset,200,false,true);
    }
    return page(home+(r?.stage==='active'?'<p>Autorisation enregistrée. Elle doit être vérifiée par le plugin avant toute lecture.</p>'+reset:r?'<p>Autorisation en attente ou renouvellement en cours.</p>'+reset:startForm),200,false,true);
   }
   if(path==='/alfred/start'&&req.method==='POST')return await start(req,env,own,now);
   if(path==='/alfred/return'&&req.method==='GET')return await callback(req,env,own,now,url);
   if(path==='/alfred/forget'&&req.method==='POST'){
    const form=await smallForm(req),appFlow=form.get('app')==='1'&&form.getAll('app').length===1&&[...form.keys()].length===1;
    if([...form.keys()].length!==0&&!appFlow)throw Error('form');
    await env.DB.prepare('DELETE FROM alfred_bridge WHERE owner_hash=?').bind(own).run();return redirect(appFlow?'/?app=1':'/',true);
   }
   return json({error:'method'},405);
  }catch{return path==='/mcp'?rpcError(null,-32000,'Service indisponible.'):failure()}
 }};
}
export default createBridge();
