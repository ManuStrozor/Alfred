import worker,{BankOwner} from './alfred-worker.mjs';
const origin='https://alfred.test.workers.dev',kid='12345678-1234-4234-8234-123456789abc';
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
const check=(v,m)=>{if(!v)throw Error(m);};
export default {async test(controller,env){
 const key=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const pem='-----BEGIN PRIVATE KEY-----\n'+btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('pkcs8',key.privateKey))))+'\n-----END PRIVATE KEY-----';
 const token=b64(crypto.getRandomValues(new Uint8Array(32)));const e={PUBLIC_ORIGIN:origin,EB_APP_ID:kid,EB_PRIVATE_KEY:pem,OWNER_TOKEN_HASH:b64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),STATE_KEY:b64(crypto.getRandomValues(new Uint8Array(32)))};
 const data=new Map(),storage={get:async k=>data.get(k),put:async(k,v)=>data.set(k,v),delete:async k=>data.delete(k),setAlarm:async()=>{}};const obj=new BankOwner({storage},e);e.OWNER={idFromName:()=>1,get:()=>obj};
 const call=(action,owner=token,args={})=>worker.fetch(new Request(origin+'/api/'+action,{method:'POST',headers:{Authorization:'Bearer '+owner,'Content-Type':'application/json'},body:JSON.stringify(args)}),e);
 const metrics=async()=>await (await env.STUB.fetch('https://probe.invalid/metrics')).json();
 await env.STUB.fetch('https://probe.invalid/reset');
 check((await call('banks','unauthenticated')).status===401,'anonyme non bloqué');
 const r=await call('banks'),j=await r.json();let n=await metrics();
 if(env.ENABLED==='no'){
  check(r.status===422&&j.error==='UNAVAILABLE'&&n.initial===0,'cas ancien non reproduit');
  console.log('Date 2026-03-01 sans flag : 422 UNAVAILABLE, aucun appel au fournisseur');return;
 }
 check(r.status===200&&j.banks[0]==='Banque fictive'&&n.initial===2,'flag ne rétablit pas le catalogue');
 console.log('Date 2026-03-01 avec fetch_redirect_error : 200, deux appels au fournisseur factice');
 // Full paired API path using only mocked provider, no real access.
 check((await call('begin',token,{bank:'Banque fictive'})).status===200,'consentement simulé non démarré');
 const state=await (await env.STUB.fetch('https://probe.invalid/state')).text();
 check((await worker.fetch(new Request(origin+'/callback?state='+state+'&code=factice'),e)).status===200,'retour simulé refusé');
 const finish=await (await call('finish')).json();check(finish.status==='active'&&finish.accounts.length===1,'session simulée non terminée');
 const k=finish.accounts[0].key;
 const old=await (await call('sync',token,{key:k})).json();check(old.balance===10000&&old.balanceKind===undefined&&old.entries.length===1,'compatibilité ancien APK');
 const newer=await (await call('sync',token,{key:k,balanceMode:'available'})).json();check(newer.balance===9500&&newer.balanceKind==='available'&&newer.balanceType==='ITAV'&&newer.entries.length===1&&newer.entries[0].cents===-500,'nouvel APK : snapshot / BOOK');
 await env.STUB.fetch('https://probe.invalid/available-only');
 const denied=await call('sync',token,{key:k});check(denied.status===422&&(await denied.json()).error==='BALANCE','ancien APK ne doit pas recevoir un solde disponible');
 const got=await (await call('sync',token,{key:k,balanceMode:'available'})).json();check(got.balance===9500&&got.balanceKind==='available','disponible seul Revolut');
 await env.STUB.fetch('https://probe.invalid/incomplete');
 const incomplete=await call('sync',token,{key:k,balanceMode:'available'});check(incomplete.status===422&&(await incomplete.json()).error==='PROVIDER_503','relevé incomplet non renvoyé');
 await env.STUB.fetch('https://probe.invalid/ambiguous');
 const ambiguous=await call('sync',token,{key:k,balanceMode:'available'});check(ambiguous.status===422&&(await ambiguous.json()).error==='BALANCE','solde contradictoire non renvoyé');
 console.log('Flux Worker : ancien APK strict, disponible opt-in, BOOK seul, disponibilité unique, refus pagination incomplète et ambiguïté.');
 const beforeRedirect=await metrics();
 await env.STUB.fetch('https://probe.invalid/redirect');
 const rr=await call('banks'),jj=await rr.json(),nn=await metrics();
 check(rr.status===422&&jj.error==='UNAVAILABLE'&&nn.initial===beforeRedirect.initial+1&&nn.redirected===0,'redirection non bloquée');
 console.log('302 : requête échouée, aucune requête ni Authorization au domaine de destination');
}};
