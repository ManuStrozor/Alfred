import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{EncryptedRelay,digest,parisDay,nextParisDay} from './worker.mjs';
const secret='S'.repeat(43),claim='C'.repeat(43),pair='A'.repeat(22),other='B'.repeat(22);
function fixture(){
 const m=new Map();let alarm=null,queue=Promise.resolve();
 const storage={get:async k=>structuredClone(m.get(k)),put:async(k,v)=>m.set(k,structuredClone(v)),delete:async k=>m.delete(k),list:async(options={})=>new Map([...m].filter(([k])=>!options.prefix||k.startsWith(options.prefix)).slice(0,options.limit??m.size).map(([k,v])=>[k,structuredClone(v)])),setAlarm:async a=>{alarm=a;},deleteAlarm:async()=>{alarm=null;}};
 const state={storage,blockConcurrencyWhile(fn){const next=queue.then(fn);queue=next.catch(()=>{});return next;}};
 const obj=new EncryptedRelay(state,{SITE_SECRET:secret});
 const env={SITE_SECRET:secret,RELAY:{idFromName:()=>1,get:()=>({fetch:r=>obj.fetch(r)})}};
 const req=(op,body,credential=null)=>worker.fetch(new Request('https://relay.example/v1/'+op,{method:'POST',headers:{'Content-Type':'application/json',...(credential?{Authorization:'Bearer '+credential}:{})},body:JSON.stringify(body)}),env);
 return {m,req,obj,get alarm(){return alarm;}};
}
const create=(f,p=pair,c=claim)=>digest(c).then(h=>f.req('create',{pair:p,claim_hash:h},secret));
const envelope=(pair= 'A'.repeat(22),at=Date.now(),nonce='N'.repeat(16))=>({v:1,pair,generated:at,day:parisDay(at),nonce,ciphertext:'X'.repeat(80)});
test('service auth, invalid paths, maximum claims and owner isolation',async()=>{
 const f=fixture();assert.equal((await f.req('create',{pair,claim_hash:await digest(claim)})).status,401);
 assert.equal((await create(f)).status,201);assert.equal((await create(f)).status,409);
 assert.equal((await f.req('read',{pair},claim)).status,401);assert.equal((await f.req('read',{pair:other},secret)).status,404);
 for(let i=0;i<5;i++)assert.equal((await f.req('claim',{pair,claim:'Z'.repeat(43)})).status,401);
 assert.equal((await f.req('claim',{pair,claim})).status,401);
});
test('one claim only, single active ciphertext, no read or revoke with app credential, explicit disconnect',async()=>{
 const f=fixture();await create(f);const {token}=await(await f.req('claim',{pair,claim})).json();
 assert.match(token,/^[A-Za-z0-9_-]{43}$/);assert.equal((await f.req('claim',{pair,claim})).status,401);
 assert.equal((await f.req('read',{pair},token)).status,401);assert.equal((await f.req('revoke',{pair},token)).status,401);
 const e=envelope();assert.equal((await f.req('publish',{pair,envelope:e},token)).status,201);
 const read=await(await f.req('read',{pair},secret)).json();assert.deepEqual(read.envelope,e);assert.equal(read.last,e.generated);assert.ok(read.expires<=nextParisDay(Date.now()));assert.ok(read.expires<=e.generated+86400000);
 assert.equal((await f.req('publish',{pair,envelope:e},token)).status,409);
 assert.equal((await f.req('publish',{pair,envelope:{...e,generated:e.generated+1}},token)).status,409);
 assert.equal((await f.req('publish',{pair,envelope:{...e,generated:e.generated+2,nonce:'M'.repeat(16)}},'W'.repeat(43))).status,401);
 assert.equal((await f.req('disconnect',{pair},token)).status,200);
 assert.equal((await f.req('disconnect',{pair},token)).status,200);assert.equal((await f.req('disconnect',{pair},'W'.repeat(43))).status,401);
 const revoked=await(await f.req('read',{pair},secret)).json();assert.equal(revoked.envelope,null);assert.equal(revoked.revoked,true);assert.equal(revoked.last,e.generated);
 assert.equal((await f.req('publish',{pair,envelope:envelope(pair,Date.now()+1,'M'.repeat(16))},token)).status,401);
 const data=JSON.stringify([...f.m]);assert.doesNotMatch(data,new RegExp(token+'|'+claim));
});
test('malformed, future, stale, wrong pair/day, raw data, or cross owner denied without touching valid record',async()=>{
 const f=fixture();await create(f);await create(f,other,'D'.repeat(43));const {token}=await(await f.req('claim',{pair,claim})).json();
 const now=Date.now();for(const e of [envelope(other),envelope(pair,now+600000),envelope(pair,now-86400001),{...envelope(),day:'2000-01-01'},{...envelope(),montant:100},{...envelope(),ciphertext:'abc'},{...envelope(),nonce:'bad'}])assert.equal((await f.req('publish',{pair,envelope:e},token)).status,400);
 assert.equal((await f.req('publish',{pair:other,envelope:envelope(other)},token)).status,401);assert.equal((await f.req('publish',{pair,envelope:envelope()},'bad')).status,401);
 assert.equal((await(await f.req('read',{pair},secret)).json()).envelope,null);
});
test('expiration and DO alarm erase ciphertext; expiry is not a fallback or re-pair opportunity',async()=>{
 const f=fixture();await create(f);const {token}=await(await f.req('claim',{pair,claim})).json();const e=envelope();await f.req('publish',{pair,envelope:e},token);
 f.m.get('p:'+pair).expires=Date.now()-1;await f.obj.alarm();const s=await(await f.req('read',{pair},secret)).json();assert.equal(s.envelope,null);assert.equal(s.last,e.generated);assert.ok(f.alarm>Date.now());
 assert.equal((await f.req('revoke',{pair},secret)).status,200);assert.equal((await f.req('claim',{pair,claim})).status,401);
});

test('Site revocation can be confirmed idempotently by the previously paired app only',async()=>{
 const f=fixture();await create(f);const {token}=await(await f.req('claim',{pair,claim})).json();
 assert.equal((await f.req('revoke',{pair},secret)).status,200);
 assert.equal((await f.req('disconnect',{pair},token)).status,200);
 assert.equal((await f.req('disconnect',{pair},'Z'.repeat(43))).status,401);
 assert.equal((await f.req('publish',{pair,envelope:envelope()},token)).status,401);
});
test('v2 persistence, app-only delivery, service-only proposal, expiration and supersession',async()=>{
 const f=fixture();await create(f);const {token}=await(await f.req('claim',{pair,claim})).json();
 const now=Date.now(),e={...envelope(pair,now),v:2};assert.equal((await f.req('publish',{pair,envelope:e},token)).status,201);
 const read=await(await f.req('read',{pair},secret)).json();assert.equal(read.expires,read.pair_expiry);assert.ok(read.expires>now+86400000);
 const c={id:'Q'.repeat(22),base:e.generated,expires:now+600000,nonce:'M'.repeat(16),ciphertext:'X'.repeat(100)};
 assert.equal((await f.req('propose',{pair,command:c},token)).status,401);assert.equal((await f.req('propose',{pair,command:{...c,base:0}},secret)).status,400);
 assert.equal((await f.req('propose',{pair,command:c},secret)).status,201);assert.equal((await f.req('propose',{pair,command:c},secret)).status,409);
 assert.equal((await f.req('commands',{pair},secret)).status,401);assert.deepEqual((await(await f.req('commands',{pair},token)).json()).command,c);
 assert.equal((await f.req('receipt',{pair,id:c.id,status:'applied'},token)).status,200);assert.equal((await f.req('receipt',{pair,id:c.id,status:'applied'},token)).status,200);
 assert.equal((await(await f.req('commands',{pair},token)).json()).command,null);assert.equal((await(await f.req('read',{pair},secret)).json()).receipt.status,'applied');
 assert.equal((await f.req('propose',{pair,command:c},secret)).status,409);
 const c2={...c,id:'R'.repeat(22)};assert.equal((await f.req('propose',{pair,command:c2},secret)).status,201);f.m.get('p:'+pair).command.expires=Date.now()-1;await f.obj.alarm();
 assert.equal((await(await f.req('read',{pair},secret)).json()).receipt.status,'expired');
 assert.equal((await f.req('revoke',{pair},secret)).status,200);assert.equal((await f.req('commands',{pair},token)).status,401);
});
