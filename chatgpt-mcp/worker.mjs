import { OAuthProvider, OAuthError, AuthorizationError, authorizationErrorRedirect, insufficientScope } from '@cloudflare/workers-oauth-provider';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { tools } from './relay/contracts/worker/index.js';
import { batchTool, proposalToolName, MAX_MCP_BODY, BatchProposalError } from './relay/contracts/worker/rich.js';
import { bodyJSON, json, callTool, purgeData, keyOK } from './core.mjs';
import {relayRequest} from './relay/worker.mjs';
export {EncryptedRelay} from './relay/worker.mjs';
import { READ, PROPOSE, ORIGIN, RESOURCE, activeOwner, ownerPropsValid, activeRedirectClient, validRedirectUri, validAuthRequest, SITES_REDIRECT_URI, createPhoneAuthorization, browserAuthorization, consumePhoneAuthorization, markAuthorized, deviceConfigOK, deviceRequest, withinRateLimit, purgeDeviceAuth } from './device-auth.mjs';
const activeTools=[...tools,batchTool];

const escape=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const exactOrigin=req=>req.headers.get('Origin')===ORIGIN;
const headers=()=>new Headers({'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",'X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'});
function page(content,status=200,extra,appScript=false){
 // Only the fixed, same-origin fragment-to-form script can run on handoff pages.
 const h=headers();
 if(extra)for(const [k,v] of extra)if(k.toLowerCase()==='set-cookie')h.append(k,v);else if(k.toLowerCase()!=='content-security-policy')h.set(k,v);
 if(appScript)h.set('Content-Security-Policy',h.get('Content-Security-Policy')+"; script-src 'self'");
 // Firefox emits Origin:null for a POST initiated by a no-referrer document.
 // Keep exact origins for the same-origin consent POST without exposing paths.
 if(appScript)h.set('Referrer-Policy','strict-origin');
 return new Response('<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Alfred</title><body><main><h1>Alfred</h1>'+content+'</main></body></html>',{status,headers:h});
}
const redirect=(location,h=new Headers())=>{h.set('Location',location);h.set('Cache-Control','no-store');h.set('Referrer-Policy','no-referrer');return new Response(null,{status:302,headers:h});};
async function smallForm(req){
 if(!exactOrigin(req))throw Error('Origine interdite.');
 const reader=req.body?.getReader();if(!reader)throw Error('Corps absent.');
 const chunks=[];let n=0;
 for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>8192){await reader.cancel();throw Error('Formulaire trop long.');}chunks.push(value);}
 const data=new Uint8Array(n);let i=0;for(const c of chunks){data.set(c,i);i+=c.length;}
 if(!(req.headers.get('content-type')??'').startsWith('application/x-www-form-urlencoded'))throw Error('Type invalide.');
 return new URLSearchParams(new TextDecoder().decode(data));
}

const prompt='<p>Alfred consulte uniquement les instantanés que tu partages depuis Android. Les propositions restent à valider dans Alfred. Aucun accès bancaire direct.</p>';
// These are public Android App Links, NOT an additional authentication channel.
// Only the existing consent's independent phone decision + browser cookie can grant access.
const APP_PATH='/app/chatgpt';
const APP_LINKS=[{relation:['delegate_permission/common.handle_all_urls'],target:{
 namespace:'android_app',package_name:'fr.manu.alfred.banque',
 sha256_cert_fingerprints:['3B:32:A7:DB:EF:E2:3A:9B:64:3C:F9:F5:F5:7D:DA:8C:D1:D1:84:1B:5E:9A:EB:16:64:FD:1B:96:B6:01:75:F2']
}}];
function consentPage(handle,code,waiting=false,extra,site=false,appLaunch=false){
 const form='<form method="post" action="/authorize"><input type="hidden" name="handle" value="'+escape(handle)+'"><input type="hidden" name="phone_code" value="'+escape(code)+'"><button name="decision" value="continue">Continuer après approbation</button> <button name="decision" value="cancel">Annuler</button></form>';
 const manual='<p>Dans Alfred Android, ouvre la connexion ChatGPT et copie le code ci-dessous pour vérifier puis approuver cette demande. Ne valide aucun code que tu n’as pas demandé.</p><p><code>'+escape(code)+'</code></p>'+(waiting?'<p>Autorisation du téléphone encore en attente.</p>':'<p>Ce code expire dans dix minutes.</p>')+form;
 if(!site||!appLaunch)return page(prompt+manual,200,extra);
 const link=ORIGIN+APP_PATH+'/authorize#code='+encodeURIComponent(code)+'&handle='+encodeURIComponent(handle);
 return page(prompt+'<p>Vérifie et autorise la connexion dans Alfred. Ne valide aucune demande que tu n’as pas lancée.</p>'+(waiting?'<p>Autorisation du téléphone encore en attente.</p>':'')+'<p><a '+(appLaunch?'id="open-alfred" ':'')+'rel="noreferrer" href="'+escape(link)+'">Ouvrir Alfred</a></p><details><summary>Autre méthode</summary>'+manual+'</details>'+(appLaunch?'<script src="/app/chatgpt/continue.js"></script>':''),200,extra,appLaunch);
}
const continuationScript=`'use strict';
{
 const open=document.getElementById('open-alfred');
 if(location.pathname==='/authorize'&&open){
  // One best-effort attempt; browsers that require a gesture keep the actual link.
  location.assign(open.href);
 }else{
  const fragment=location.hash,hadQuery=!!location.search;
  // Erase the fragment even on failure. Never move it into a query or a new URL.
  try { history.replaceState(null,'',location.pathname); }
  catch { throw new Error('Retour impossible.'); }
  const match=/^#code=([A-Za-z0-9_-]{22})&handle=([A-Za-z0-9_-]{43})$/.exec(fragment);
  const form=document.getElementById('continue');
  if(match&&form&&!hadQuery){
   form.elements.namedItem('phone_code').value=match[1];
   form.elements.namedItem('handle').value=match[2];
   if(location.pathname==='/app/chatgpt/continue')form.submit();
   else if(location.pathname==='/app/chatgpt/authorize'){
    document.getElementById('manual-code').textContent=match[1];
    form.hidden=false;
   }
  }
 }
}`;
function appPage(req,url){
 const {pathname:path}=url;
 if(!['/.well-known/assetlinks.json',APP_PATH+'/authorize',APP_PATH+'/continue',APP_PATH+'/connected',APP_PATH+'/continue.js'].includes(path))return null;
 if(req.method!=='GET'||url.search)return json({message:'Requête invalide.'},req.method!=='GET'?405:400);
 if(path==='/.well-known/assetlinks.json')return json(APP_LINKS,200,{'Cache-Control':'public, max-age=3600'});
 if(path===APP_PATH+'/continue.js')return new Response(continuationScript,{headers:{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
 if(path===APP_PATH+'/continue')return page('<p>Si la connexion ne se termine pas automatiquement, reviens dans ton navigateur initial et utilise « Autre méthode » pour continuer après approbation.</p><form id="continue" method="post" action="/authorize" hidden><input type="hidden" name="phone_code"><input type="hidden" name="handle"><input type="hidden" name="decision" value="continue"></form><script src="/app/chatgpt/continue.js"></script>',200,undefined,true);
 if(path===APP_PATH+'/authorize')return page('<p>Si Alfred ne s’est pas ouvert, utilise le code ci-dessous dans Alfred Android ou retourne à la page d’autorisation dans ton navigateur et utilise « Autre méthode ».</p><form id="continue" method="post" action="/authorize" hidden><p><code id="manual-code"></code></p><input type="hidden" name="phone_code"><input type="hidden" name="handle"><button name="decision" value="continue">Continuer après approbation</button> <button name="decision" value="cancel">Annuler</button></form><script src="/app/chatgpt/continue.js"></script>',200,undefined,true);
 return page('<p>Retourne dans Alfred pour vérifier l’état de la connexion ChatGPT.</p>');
}
const defaultHandler={async fetch(req,env){
 const url=new URL(req.url),path=url.pathname,method=req.method,oauth=env.OAUTH_PROVIDER;
 try{
  if(path==='/authorize'&&method==='GET'){
   const owner=await activeOwner(env);
   if(!owner)return page('<p>Inscris d’abord ton téléphone dans Alfred Android.</p>',403);
   const request=await oauth.parseAuthRequest(req);
   if(!validAuthRequest(request,env))throw Error('Client ou permissions non autorisés.');
   const description=await oauth.describeConsent(request), consent=await oauth.beginConsent(request);
   const code=await createPhoneAuthorization(env,owner,consent.handle,request,description.clientName);
   const site=request.redirectUri===SITES_REDIRECT_URI, appHint=url.searchParams.getAll('alfred_app');
   return consentPage(consent.handle,code,false,consent.headers,site,site&&appHint.length===1&&appHint[0]==='1');
  }
  if(path==='/authorize'&&method==='POST'){
   const f=await smallForm(req.clone());
   if(f.getAll('handle').length!==1||f.getAll('phone_code').length!==1||f.getAll('decision').length!==1)throw Error('Formulaire invalide.');
   const handle=f.get('handle'),code=f.get('phone_code'),decision=f.get('decision');
   if(!['continue','cancel'].includes(decision))throw Error('Décision invalide.');
   const row=await browserAuthorization(env,handle,code);
   if(!row)throw Error('Code invalide ou expiré.');
   if(decision==='cancel'||row.decision===2){
    // Library binds the transaction to its original browser cookie and exact redirect.
    const denied=await oauth.denyConsent(req,handle);
    const canceled=await env.DB.prepare('DELETE FROM device_authorizations WHERE handle_hash=? AND owner=? AND epoch=? RETURNING handle_hash').bind(row.handle_hash,row.owner,row.epoch).first();
    if(!canceled)return page('<p>Cette demande a déjà été terminée. Vérifie la connexion dans Alfred Android.</p>',409);
    // A cookie-bound consent may predate a callback policy change. Consume it
    // as usual but never forward even an OAuth error to a retired callback.
    if(!validAuthRequest(denied.request,env)||denied.request.redirectUri!==row.redirect_uri||denied.request.clientId!==row.client_id||!await activeRedirectClient(env,row.client_id)){
     const safeHeaders=new Headers(denied.headers);safeHeaders.delete('Location');
     return page('<p>Autorisation annulée. Recommence depuis la connexion actuelle.</p>',403,safeHeaders);
    }
    return redirect(denied.redirectTo,denied.headers);
   }
   if(!validRedirectUri(row.redirect_uri,env)||!await activeRedirectClient(env,row.client_id))throw Error('Client non autorisé.');
   if(row.decision===0)return consentPage(handle,code,true,undefined,row.redirect_uri===SITES_REDIRECT_URI);
   const approved=await oauth.approveConsent(req,handle);
   if(!validAuthRequest(approved.request,env))throw Error('Client non autorisé.');
   const ticket=await consumePhoneAuthorization(env,row,approved.request);
   if(!ticket||ticket.decision!==1)throw Error('Autorisation révoquée ou expirée.');
   const scopes=ticket.allowed_propose?[READ,PROPOSE]:[READ];approved.request.scope=scopes;
   const granted=await oauth.completeAuthorization({request:approved.request,userId:ticket.owner,metadata:{epoch:ticket.epoch},scope:scopes,props:{owner:ticket.owner,epoch:ticket.epoch}});
   if(!await markAuthorized(env,ticket.owner,ticket.epoch))return redirect(authorizationErrorRedirect(approved.request,'access_denied'),approved.headers);
   return redirect(granted.redirectTo,approved.headers);
  }
  if(path.startsWith('/api/device/'))return await deviceRequest(req,env,oauth);
  if(path==='/'&&method==='GET')return page(prompt+'<p>Connexion et révocation depuis Alfred Android uniquement.</p>');
  return json({message:'Introuvable.'},404);
 }catch(e){
  if(e instanceof AuthorizationError&&e.redirectTo&&validRedirectUri(e.redirectUri,env))return redirect(e.redirectTo);
  if(path.startsWith('/api/device/'))return json({message:'Action refusée ou indisponible.'},503);
  return page('<p>Action refusée ou indisponible. Recommence depuis la connexion.</p>',403);
 }
}};

const apiHandler={async fetch(req,env,ctx){
 const auth=ctx.auth,p=ctx.props,current=(await activeOwner(env))?.owner;
 if(!current||!await ownerPropsValid(env,p)||!await activeRedirectClient(env,auth?.clientId)||auth?.userId!==current||auth?.audience!==RESOURCE||!Number.isFinite(auth.expiresAt)||auth.expiresAt<=Date.now()/1000)return json({message:'Identité non autorisée.'},401,{'WWW-Authenticate':'Bearer error="invalid_token", resource_metadata="'+ORIGIN+'/.well-known/oauth-protected-resource/mcp"'});
 if(!auth.scope.includes(READ))return insufficientScope(auth,[READ]);
 if(req.headers.has('Origin') && ![ORIGIN,'https://chatgpt.com'].includes(req.headers.get('Origin')))return json({message:'Origine interdite.'},403);
 if(new URL(req.url).pathname!=='/mcp')return json({message:'Introuvable.'},404);
 if(req.method!=='POST')return json({message:'Transport MCP sans session : utiliser POST.'},405,{'Allow':'POST'});
 let parsed;
 if(req.method==='POST'){
  try{parsed=await bodyJSON(req,MAX_MCP_BODY);}catch{return json({message:'Requête invalide.'},400);}
  // Scope is checked on the actual method before MCP dispatch.
  if(Array.isArray(parsed))return json({message:'Lot MCP non pris en charge.'},400);
  if(parsed?.method==='tools/call'&&proposalToolName(parsed.params?.name)&&!auth.scope.includes(PROPOSE))return insufficientScope(auth,[READ,PROPOSE]);
 }
 const s=new Server({name:'alfred',version:'0.16.5'},{capabilities:{tools:{}}});
 s.setRequestHandler(ListToolsRequestSchema,async()=>({tools:activeTools.map(t=>{const securitySchemes=[{type:'oauth2',scopes:proposalToolName(t.name)?[READ,PROPOSE]:[READ]}];return {...t,securitySchemes,_meta:{securitySchemes}};})}));
 s.setRequestHandler(CallToolRequestSchema,async request=>{
  if(!activeTools.some(x=>x.name===request.params.name))return {content:[{type:'text',text:'Outil non autorisé.'}],isError:true};
  if(proposalToolName(request.params.name)&&!auth.scope.includes(PROPOSE))return {content:[{type:'text',text:'Permission de proposition requise.'}],isError:true};
  try{const data=await callTool(env,current,request.params.name,request.params.arguments??{});if(!await ownerPropsValid(env,p)||!await activeRedirectClient(env,auth.clientId))throw Error('Autorisation révoquée.');return {content:[{type:'text',text:JSON.stringify(data)}],structuredContent:data,isError:false};}
  catch(e){return {content:[{type:'text',text:e instanceof BatchProposalError?e.message:'Instantané absent, obsolète, association inactive ou paramètres invalides. Vérifie Alfred Android et republie si nécessaire.'}],isError:true};}
 });
 const transport=new WebStandardStreamableHTTPServerTransport({enableJsonResponse:true});
 await s.connect(transport);
 const response=await transport.handleRequest(req,{parsedBody:parsed});
 const h=new Headers(response.headers);h.set('Cache-Control','no-store');h.set('X-Content-Type-Options','nosniff');
 return new Response(response.body,{status:response.status,headers:h});
}};
function provider(env){
 return new OAuthProvider({
  apiRoute:'/mcp',apiHandler,defaultHandler,authorizeEndpoint:'/authorize',tokenEndpoint:'/token',clientRegistrationEndpoint:'/register',
  clientIdMetadataDocumentEnabled:false,scopesSupported:[READ,PROPOSE],requiredScopes:[READ],resourceMetadata:{resource:RESOURCE,authorization_servers:[ORIGIN]},
  onError:()=>{},
  tokenExchangeCallback:async({props,userId,resource,clientId,env:exchangeEnv})=>{
   if(resource!==RESOURCE||userId!==(await activeOwner(env))?.owner||!await ownerPropsValid(env,props)||!await activeRedirectClient(exchangeEnv,clientId))throw new OAuthError('invalid_grant',{description:'Autorisation révoquée.'});
  },
  accessTokenTTL:900,refreshTokenTTL:30*86400,clientRegistrationTTL:90*86400,
  clientRegistrationCallback:({clientMetadata:c})=>{
   if(!Array.isArray(c.redirect_uris)||c.redirect_uris.length!==1||!validRedirectUri(c.redirect_uris[0],env))return {description:'URI de retour non autorisée.'};
  }
 });
}
function configured(env){
 return env.DB&&env.OAUTH_KV&&env.RELAY&&deviceConfigOK(env)&&keyOK(env.PAIR_KEK)&&keyOK(env.ALFRED_RELAY_SECRET)&&env.PAIR_KEK!==env.ALFRED_RELAY_SECRET&&typeof env.CHATGPT_REDIRECT_URI==='string'&&/^https:\/\/chatgpt\.com\/(?:connector_platform_oauth_redirect|connector\/oauth\/[A-Za-z0-9_-]+)$/.test(env.CHATGPT_REDIRECT_URI);
}
async function boundProtocolBody(req,max=16384){
 if(!req.body||Number(req.headers.get('content-length'))>max)throw Error('Corps invalide.');
 const reader=req.body.getReader(),chunks=[];let n=0;
 for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw Error('Corps trop volumineux.');}chunks.push(value);}
 const bytes=new Uint8Array(n);let i=0;for(const c of chunks){bytes.set(c,i);i+=c.length;}
 return new Request(req.url,{method:req.method,headers:req.headers,body:bytes,redirect:'manual'});
}
export default {
 async fetch(req,env,ctx){
  const url=new URL(req.url);
  if(url.origin!==ORIGIN)return json({message:'Hôte non autorisé.'},400);
  if(req.url.length>8192)return json({message:'Requête invalide.'},400);
  // Public immutable verification + browser handoff assets have no data or side effects.
  const appResponse=appPage(req,url);if(appResponse)return appResponse;
  if(!configured(env))return json({message:'Service indisponible.'},503);
  const path=url.pathname;
  // Android uses the existing pair credential and encrypted protocol, not an
  // OAuth token. Only app routes are exposed. The relay enforces its original
  // streamed 100k bound (rich snapshots exceed the OAuth form body limit).
  if(path.startsWith('/v1/'))try{return await relayRequest(req,env,'app');}catch{return json({ok:false},503);}
  if(req.method==='POST'&&path!=='/mcp')try{req=await boundProtocolBody(req);}catch{return json({message:'Requête invalide.'},400);}
  try{if(!await withinRateLimit(req,env))return json({message:'Trop de tentatives. Réessaie plus tard.'},429,{'Retry-After':'60'});return await provider(env).fetch(req,env,ctx);}catch{return json({message:'Service indisponible.'},503);}
 },
 async scheduled(_event,env){if(configured(env)){await purgeData(env);await purgeDeviceAuth(env);await provider(env).purgeExpiredData(env);}}
};
