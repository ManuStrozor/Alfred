import worker,{BankOwner} from './alfred-worker.mjs';
const origin='https://alfred.test.workers.dev',kid='12345678-1234-4234-8234-123456789abc';
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
const check=(v,m)=>{if(!v)throw Error(m);};
export default {async test(controller,env){
 const key=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const pem='-----BEGIN PRIVATE KEY-----\n'+btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('pkcs8',key.privateKey))))+'\n-----END PRIVATE KEY-----';
 const token=b64(crypto.getRandomValues(new Uint8Array(32)));const e={PUBLIC_ORIGIN:origin,EB_APP_ID:kid,EB_PRIVATE_KEY:pem,OWNER_TOKEN_HASH:b64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),STATE_KEY:b64(crypto.getRandomValues(new Uint8Array(32)))};
 const obj=new BankOwner({storage:{}},e);e.OWNER={idFromName:()=>1,get:()=>obj};
 const call=(action,owner=token)=>worker.fetch(new Request(origin+'/api/'+action,{method:'POST',headers:{Authorization:'Bearer '+owner,'Content-Type':'application/json'},body:'{}'}),e);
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
 await env.STUB.fetch('https://probe.invalid/redirect');
 const rr=await call('banks'),jj=await rr.json(),nn=await metrics();
 check(rr.status===422&&jj.error==='UNAVAILABLE'&&nn.initial===3&&nn.redirected===0,'redirection non bloquée');
 console.log('302 : requête échouée, aucune requête ni Authorization au domaine de destination');
}};
