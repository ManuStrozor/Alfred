import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parisDay} from './worker.mjs';
// This smoke test is intentionally hardwired to loopback. Never targets production.
const url='http://127.0.0.1:8790/v1/',service='S'.repeat(43),claim='C'.repeat(43),pair='A'.repeat(22);
const req=(op,body,credential)=>fetch(url+op,{method:'POST',headers:{'Content-Type':'application/json',...(credential?{Authorization:'Bearer '+credential}:{})},body:JSON.stringify(body)});
let ready=false;
for(let i=0;i<80;i++){try{const r=await req('read',{pair});if(r.status===401){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,500));}
assert.ok(ready,'Local Worker unavailable');
assert.equal((await req('create',{pair,claim_hash:createHash('sha256').update(claim).digest('hex')},service)).status,201);
const r=await req('claim',{pair,claim});assert.equal(r.status,200);const {token}=await r.json();
const generation=Date.now(),envelope={v:1,pair,generated:generation,day:parisDay(generation),nonce:'N'.repeat(16),ciphertext:'X'.repeat(80)};
assert.equal((await req('publish',{pair,envelope},token)).status,201);
assert.equal((await req('read',{pair},token)).status,401);
const saved=await(await req('read',{pair},service)).json();assert.deepEqual(saved.envelope,envelope);
assert.equal((await req('publish',{pair,envelope},token)).status,409);
assert.equal((await req('disconnect',{pair},token)).status,200);
const revoked=await(await req('read',{pair},service)).json();assert.equal(revoked.envelope,null);assert.equal(revoked.revoked,true);assert.equal(revoked.last,generation);
console.log('Cloudflare local DO : create, claim, publish, no read for app, replay refusal, revoke OK');
