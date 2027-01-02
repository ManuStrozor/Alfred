// Encrypted relay implementation. No bank access, plaintext budget, CORS or logs.
// Storage, singleton identity, envelope and credential formats remain unchanged.
const DAY=86400000,PAIR_TTL=90*DAY,CLAIM_TTL=10*60000,MAX_BODY=100000,MAX_RECEIPTS=256,MAX_BATCH=100,MAX_BATCH_CIPHERTEXT=60000;
const idOk=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{22}$/.test(s);
const secretOk=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{43}$/.test(s);
const digestOk=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const enc=new TextEncoder();
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
const fail=(status=400)=>json({ok:false},status);
function exact(o,keys){return o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));}
function b64(a){return btoa(String.fromCharCode(...a)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");}
function token(){return b64(crypto.getRandomValues(new Uint8Array(32)));}
async function digest(s){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(s))),x=>x.toString(16).padStart(2,"0")).join("");}
function equal(a,b){if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
// The transferred DO receives the destination MCP environment. Reuse its
// existing ALFRED_RELAY_SECRET, which already authenticated the old service
// binding. The pre-transfer facade still uses its existing SITE_SECRET.
function serviceSecret(env){
 const merged=env.ALFRED_RELAY_SECRET,legacy=env.SITE_SECRET;
 if(merged!==undefined&&legacy!==undefined&&merged!==legacy)return undefined;
 return merged??legacy;
}
async function isService(r,env){const auth=r.headers.get("Authorization")||"",secret=serviceSecret(env);return secretOk(secret)&&auth.startsWith("Bearer ")&&equal(await digest(auth.slice(7)),await digest(secret));}
function parisDay(ms){const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day;}
function nextParisDay(now){const d=parisDay(now);let l=now,h=now+30*3600000;while(h-l>1){let m=Math.floor((l+h)/2);if(parisDay(m)===d)l=m;else h=m;}return h;}
async function bounded(r){if(Number(r.headers.get("content-length"))>MAX_BODY||!r.body)throw Error();let size=0,chunks=[];const reader=r.body.getReader();for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_BODY){await reader.cancel();throw Error();}chunks.push(value);}const all=new Uint8Array(size);let offset=0;for(const c of chunks){all.set(c,offset);offset+=c.length;}return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(all));}
function envelopeOK(e,now){
 return exact(e,["v","pair","generated","day","nonce","ciphertext"])&&[1,2].includes(e.v)&&idOk(e.pair)&&Number.isSafeInteger(e.generated)&&e.generated>now-DAY&&e.generated<=now+300000&&e.day===parisDay(now)&&parisDay(e.generated)===e.day&&typeof e.nonce==="string"&&/^[A-Za-z0-9_-]{16}$/.test(e.nonce)&&typeof e.ciphertext==="string"&&/^[A-Za-z0-9_-]{23,87403}$/.test(e.ciphertext)&&(e.v===2||e.ciphertext.length<=21867);
}
// Persist terminal outcomes independently of the currently active order. A lost
// HTTP response must not erase a local receipt when another order is proposed.
const commandCount=c=>c?.count;
const batchCountOK=count=>Number.isSafeInteger(count)&&count>=2&&count<=MAX_BATCH;
function receiptShape(b){
 if(!idOk(b.id)||!["applied","rejected","conflict","unknown"].includes(b.status))return false;
 if(exact(b,["pair","id","status"]))return true;
 return exact(b,["pair","id","status","count","applied"])&&batchCountOK(b.count)&&(
  b.status==="applied"?Number.isSafeInteger(b.applied)&&b.applied>=1&&b.applied<=b.count:
  b.status==="unknown"?b.applied===null:b.applied===0);
}
function commandShape(c){
 if(exact(c,["id","base","expires","nonce","ciphertext"]))return typeof c.ciphertext==="string"&&c.ciphertext.length<=3000;
 return exact(c,["id","base","expires","nonce","ciphertext","count"])&&batchCountOK(c.count)&&typeof c.ciphertext==="string"&&c.ciphertext.length<=MAX_BATCH_CIPHERTEXT;
}
function terminal(p,id,status,now,late=false,count=undefined,applied=null){
 const r={id,status,at:now,...(late?{late:true}:{}),...(count===undefined?{}:{count,applied})};
 p.receipts=[...(p.receipts??[]).filter(x=>x.id!==id),r].slice(-MAX_RECEIPTS);
 return r;
}
function expireCommand(p,now){
 if(p.command&&p.command.expires<=now){p.receipt=terminal(p,p.command.id,"expired",now,false,commandCount(p.command));delete p.command;return true;}
 return false;
}
const serviceRoutes=new Set(["create","read","revoke","propose"]);
const appRoutes=new Set(["claim","publish","disconnect","commands","receipt"]);
/** Same facade for old client compatibility, private in-process calls and
 * new public Android endpoint. Origin dispatch, not any client flag, chooses
 * the route set; the merged HTTP handler can never invoke a service route. */
export async function relayRequest(r,env,mode){
 const path=new URL(r.url).pathname;
 if(r.method!=="POST"||!path.startsWith("/v1/"))return fail(404);
 const op=path.slice(4);
 if(mode==='service'?!serviceRoutes.has(op):mode==='app'?!appRoutes.has(op):mode==='legacy'?!serviceRoutes.has(op)&&!appRoutes.has(op):true)return fail(404);
 if(!secretOk(serviceSecret(env))||!env.RELAY)return fail(503);
 if(serviceRoutes.has(op)&&!await isService(r,env))return fail(401);
 if(appRoutes.has(op)&&op!=="claim"&&!/^Bearer [A-Za-z0-9_-]{43}$/.test(r.headers.get("Authorization")||""))return fail(401);
 if(!r.headers.get("content-type")?.toLowerCase().startsWith("application/json")||r.headers.get("Origin"))return fail(400);
 let body;try{body=await bounded(r);}catch{return fail(400);}
 if(!idOk(body?.pair))return fail(400);
 // One serialised SQLite DO prevents arbitrary attacker-created object IDs.
 const stub=env.RELAY.get(env.RELAY.idFromName("alfred-relay-v1"));
 return stub.fetch(new Request("https://relay.internal/"+op,{method:"POST",headers:{"Authorization":r.headers.get("Authorization")||"","Content-Type":"application/json"},body:JSON.stringify(body)}));
}
// Historical facade, kept for local tests and the old APK during the transfer.
// Never deploy this wrapper once its namespace has been transferred.
export default {fetch(r,env){return relayRequest(r,env,'legacy');}};
export class EncryptedRelay{
 constructor(state,env){this.state=state;this.env=env;this.s=state.storage;}
 async fetch(request){try{
 // Queue whole request (crypto awaits do not interleave claim or publish).
 return await this.state.blockConcurrencyWhile(()=>this.handle(request));
 }catch{return fail(503);}}
 async schedule(){const all=await this.s.list();let next=Infinity;const now=Date.now();for(const [k,p] of all){
  if(k==="rate")continue;
  const deadline=p.pair_expiry;
  if(deadline<=now){await this.s.delete(k);continue;}
  next=Math.min(next,deadline);
  if(p.claim_hash){if(p.claim_expiry<=now){delete p.claim_hash;await this.s.put(k,p);}else next=Math.min(next,p.claim_expiry);}
  if(expireCommand(p,now))await this.s.put(k,p);else if(p.command)next=Math.min(next,p.command.expires);
  if(p.envelope){if(p.expires<=now){delete p.envelope;delete p.expires;await this.s.put(k,p);}else next=Math.min(next,p.expires);}
 }if(next!==Infinity)await this.s.setAlarm(next);else await this.s.deleteAlarm();}
 async alarm(){await this.state.blockConcurrencyWhile(()=>this.schedule());}
 async handle(r){
 const op=new URL(r.url).pathname.slice(1),now=Date.now();
 if(serviceRoutes.has(op)&&!await isService(r,this.env))return fail(401);
 if(!serviceRoutes.has(op)&&!appRoutes.has(op))return fail(404);
 const b=await bounded(r);if(!idOk(b?.pair))return fail(400);
 const key="p:"+b.pair;let p=await this.s.get(key);
 if(op==="create"){
  if(!exact(b,["pair","claim_hash"])||!digestOk(b.claim_hash)||p)return fail(409);
  // Only service creates storage; bounded number of outstanding pairs.
  await this.schedule();if((await this.s.list({prefix:"p:",limit:128})).size>=128)return fail(429);
  p={claim_hash:b.claim_hash,claim_expiry:now+CLAIM_TTL,pair_expiry:now+PAIR_TTL,last:0,attempts:0,revoked:false};
  await this.s.put(key,p);await this.schedule();return json({ok:true,claim_expiry:p.claim_expiry,pair_expiry:p.pair_expiry},201);
 }
 if(!p)return fail(404);
 // Read retains watermark even after clear/revoke until pair lifetime expires.
 if(p.pair_expiry<=now){await this.s.delete(key);return fail(404);}
 if(expireCommand(p,now))await this.s.put(key,p);
 if(op==="read"&&exact(b,["pair"])){
  if(p.envelope&&p.expires<=now){delete p.envelope;delete p.expires;await this.s.put(key,p);}
  return json({ok:true,last:p.last,paired:!!p.token_hash&&!p.revoked,revoked:p.revoked,claim_expiry:p.claim_expiry,pair_expiry:p.pair_expiry,envelope:p.envelope??null,expires:p.expires??null,stored:p.last_write??null,command:p.command&&p.command.expires>now?{id:p.command.id,expires:p.command.expires,...(p.command.count===undefined?{}:{count:p.command.count})}:null,receipt:p.receipt??null,receipts:(p.receipts??[]).slice(-20)});
 }
 if(op==="revoke"){
  if(!exact(b,["pair"]))return fail(400);
  delete p.envelope;delete p.expires;delete p.command;delete p.receipt;delete p.receipts;
  p.revoked=true;if(p.token_hash)p.revoked_token_hash=p.token_hash;delete p.token_hash;delete p.claim_hash;
  // Keep the tombstone until pair expiry, even for an unclaimed pair.
  if(p.revoked)p.claim_expiry=p.pair_expiry;
  await this.s.put(key,p);await this.schedule();return json({ok:true,last:p.last});
 }
 if(p.revoked){
  const auth=r.headers.get("Authorization")||"";
  if(op==="disconnect"&&exact(b,["pair"])&&p.revoked_token_hash&&auth.startsWith("Bearer ")&&secretOk(auth.slice(7))&&equal(await digest(auth.slice(7)),p.revoked_token_hash))return json({ok:true});
  return fail(401);
 }
 if(op==="propose"){
  const c=b.command; if(!exact(b,["pair","command"])||!commandShape(c)||!idOk(c.id)||!Number.isSafeInteger(c.base)||c.base!==p.last||p.envelope?.v!==2||p.expires<=now||p.envelope.day!==parisDay(now)||!p.token_hash||!Number.isSafeInteger(c.expires)||c.expires<=now||c.expires>now+15*60000||!(/^[A-Za-z0-9_-]{16}$/.test(c.nonce))||typeof c.ciphertext!=="string"||!(/^[A-Za-z0-9_-]{23,60000}$/.test(c.ciphertext)))return fail(400);
  if(p.command&&p.command.expires>now||p.receipt?.id===c.id||(p.commandIds??[]).includes(c.id)||(p.receipts??[]).some(x=>x.id===c.id))return fail(409);
  if(p.receipt&&!(p.receipts??[]).some(x=>x.id===p.receipt.id))p.receipts=[...(p.receipts??[]),p.receipt].slice(-MAX_RECEIPTS);
  p.commandIds=[...(p.commandIds??[]),c.id].slice(-256);p.command=c;delete p.receipt;await this.s.put(key,p);await this.schedule();return json({ok:true,id:c.id},201);
 }
 if(op==="claim"){
  if(!exact(b,["pair","claim"])||!secretOk(b.claim)||!p.claim_hash||p.claim_expiry<=now||p.attempts>=5)return fail(401);
  p.attempts++;
  if(!equal(await digest(b.claim),p.claim_hash)){await this.s.put(key,p);return fail(401);}
  const credential=token();p.token_hash=await digest(credential);delete p.claim_hash;p.attempts=0;
  await this.s.put(key,p);await this.schedule();return json({ok:true,token:credential,pair_expiry:p.pair_expiry});
 }
 const auth=r.headers.get("Authorization")||"";
 if(!p.token_hash||!auth.startsWith("Bearer ")||!secretOk(auth.slice(7))||!equal(await digest(auth.slice(7)),p.token_hash))return fail(401);
 if(op==="disconnect"&&exact(b,["pair"])){
  p.revoked=true;p.claim_expiry=p.pair_expiry;p.revoked_token_hash=p.token_hash;delete p.token_hash;delete p.envelope;delete p.expires;delete p.command;delete p.receipt;delete p.receipts;
  await this.s.put(key,p);await this.schedule();return json({ok:true});
 }
 if(op==="commands"&&exact(b,["pair"])){return json({ok:true,command:p.command&&p.command.expires>now&&p.command.base===p.last?p.command:null});}
 if(op==="receipt"){
  if(!receiptShape(b))return fail(400);
  // Existing v2 records may contain only the latest receipt. Migrate lazily.
  const prior=(p.receipts??[]).find(x=>x.id===b.id)??(p.receipt?.id===b.id?p.receipt:null);
  const known=prior??(p.command?.id===b.id?p.command:null);
  // Counts are part of the command/receipt identity. A legacy uncounted
  // receipt cannot complete a counted batch, and replay cannot change counts.
  if(!known||known.count!==b.count)return fail(409);
  if(prior?.status===b.status)return prior.applied===b.applied?json({ok:true}):fail(409);
  if(prior&&["expired","superseded"].includes(prior.status)){
   const r=terminal(p,b.id,b.status,now,true,b.count,b.applied);
   // A late receipt must not overwrite the outcome or active order of another id.
   if(p.receipt?.id===b.id)p.receipt=r;
   await this.s.put(key,p);return json({ok:true});
  }
  if(prior||!p.command||p.command.id!==b.id)return fail(409);
  p.receipt=terminal(p,b.id,b.status,now,false,b.count,b.applied);delete p.command;await this.s.put(key,p);await this.schedule();return json({ok:true});
 }
 const automatic=exact(b,["pair","envelope","automatic"])&&b.automatic===true&&b.envelope?.v===2;
 if(op!=="publish"||(!exact(b,["pair","envelope"])&&!automatic)||!envelopeOK(b.envelope,now)||b.envelope.pair!==b.pair)return fail(400);
 // Automatic sharing cannot overwrite the base of a live proposal. Both proposal
 // creation and publication execute in this same serialised DO critical section.
 if(automatic&&p.command&&p.command.expires>now)return fail(423);
 const e=b.envelope;
 // Older or equal generation cannot overwrite a newer publication, even if a different nonce.
 if(e.generated<=p.last||(p.nonces??[]).includes(e.nonce))return fail(409);
 // Bound authorised write frequency; changing budget does not trigger a write.
 if(p.last_write&&now-p.last_write<1000)return fail(429);
 p.nonces=[...(p.nonces??[]),e.nonce].slice(-256);p.last=e.generated;p.last_write=now;p.envelope=e;if(p.command){p.receipt=terminal(p,p.command.id,"superseded",now,false,commandCount(p.command));delete p.command;}p.expires=e.v===2?p.pair_expiry:Math.min(e.generated+DAY,now+DAY,nextParisDay(now));if(p.expires<=now)return fail(400);
 await this.s.put(key,p);await this.schedule();return json({ok:true,expires:p.expires},201);
 }
}
export {digest,parisDay,nextParisDay,envelopeOK};
