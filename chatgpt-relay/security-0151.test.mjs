import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{EncryptedRelay,digest,parisDay} from './worker.mjs';
const secret='S'.repeat(43),claim='C'.repeat(43),pair='A'.repeat(22);
async function fixture(){
 const map=new Map(),storage={get:async k=>structuredClone(map.get(k)),put:async(k,v)=>map.set(k,structuredClone(v)),delete:async k=>map.delete(k),list:async()=>new Map([...map].map(([k,v])=>[k,structuredClone(v)])),setAlarm:async()=>{},deleteAlarm:async()=>{}};
 let queue=Promise.resolve();const obj=new EncryptedRelay({storage,blockConcurrencyWhile(fn){const next=queue.then(fn);queue=next.catch(()=>{});return next;}},{SITE_SECRET:secret});
 const env={SITE_SECRET:secret,RELAY:{idFromName:()=>1,get:()=>({fetch:r=>obj.fetch(r)})}};
 const req=(op,body,credential=null)=>worker.fetch(new Request('https://relay.example/v1/'+op,{method:'POST',headers:{'Content-Type':'application/json',...(credential?{Authorization:'Bearer '+credential}:{})},body:JSON.stringify({pair,...body})}),env);
 assert.equal((await req('create',{claim_hash:await digest(claim)},secret)).status,201);
 const {token}=await(await req('claim',{claim})).json();
 const now=Date.now(),envelope={v:2,pair,generated:now,day:parisDay(now),nonce:'N'.repeat(16),ciphertext:'X'.repeat(80)};
 assert.equal((await req('publish',{envelope},token)).status,201);
 const commands=(id,base=now)=>({id:id.repeat(22),base,expires:Date.now()+600000,nonce:'M'.repeat(16),ciphertext:'X'.repeat(80)});
 return {map,req,token,envelope,commands,obj};
}
test('0.15.1: delayed receipts survive expiry and newer order; idempotent and owner-bound',async()=>{
 const f=await fixture(),a=f.commands('Q'),b=f.commands('R');
 assert.equal((await f.req('propose',{command:a},secret)).status,201);
 // Force expiry without running the alarm: the next request must terminalise it.
 f.map.get('p:'+pair).command.expires=Date.now()-1;
 assert.equal((await f.req('propose',{command:b},secret)).status,201);
 assert.equal((await f.req('receipt',{id:a.id,status:'applied'},secret)).status,401);
 assert.equal((await f.req('receipt',{id:a.id,status:'applied'},f.token)).status,200);
 assert.equal((await f.req('receipt',{id:a.id,status:'applied'},f.token)).status,200);
 assert.equal((await f.req('receipt',{id:a.id,status:'rejected'},f.token)).status,409);
 assert.equal((await f.req('receipt',{id:'Z'.repeat(22),status:'applied'},f.token)).status,409);
 let read=await(await f.req('read',{},secret)).json();
 assert.equal(read.command.id,b.id);assert.equal(read.receipt,null);
 assert.equal(read.receipts.find(r=>r.id===a.id).status,'applied');assert.equal(read.receipts.find(r=>r.id===a.id).late,true);
 assert.equal((await f.req('receipt',{id:b.id,status:'unknown'},f.token)).status,200);
 read=await(await f.req('read',{},secret)).json();assert.equal(read.receipt.status,'unknown');assert.equal(read.receipts.length,2);
 assert.equal((await f.req('propose',{command:a},secret)).status,409);
 assert.equal((await f.req('disconnect',{},f.token)).status,200);
 read=await(await f.req('read',{},secret)).json();assert.equal(read.receipt,null);assert.deepEqual(read.receipts,[]);
});
test('0.15.1: receipt from a 0.15.0 record is retained when a new order is proposed',async()=>{
 const f=await fixture(),a=f.commands('Q'),b=f.commands('R');
 assert.equal((await f.req('propose',{command:a},secret)).status,201);
 // State shape left by the former relay after a superseded request.
 const state=f.map.get('p:'+pair);state.receipt={id:a.id,status:'superseded',at:Date.now()};delete state.command;delete state.receipts;
 assert.equal((await f.req('propose',{command:b},secret)).status,201);
 assert.equal((await f.req('receipt',{id:a.id,status:'applied'},f.token)).status,200);
 assert.equal((await(await f.req('commands',{},f.token)).json()).command.id,b.id);
 const read=await(await f.req('read',{},secret)).json();assert.equal(read.receipts[0].status,'applied');
});

test('0.16.2: selective batch counts, unknown and late receipts preserve identity',async()=>{
 const f=await fixture(),a={...f.commands('Q'),count:100,ciphertext:'X'.repeat(60000)},b={...f.commands('R'),count:99};
 for(const c of [{...a,count:1},{...a,count:101},{...a,count:2.5},{...a,ciphertext:'X'.repeat(60001)},{...a,items:[]}])
  assert.equal((await f.req('propose',{command:c},secret)).status,400);
 assert.equal((await f.req('propose',{command:a},f.token)).status,401);
 assert.equal((await f.req('propose',{command:a},secret)).status,201);
 assert.equal((await f.req('propose',{command:b},secret)).status,409);
 const pending=await(await f.req('read',{},secret)).json();assert.deepEqual(pending.command,{id:a.id,expires:a.expires,count:100});
 for(const r of [{id:a.id,status:'applied'},{id:a.id,status:'applied',count:99,applied:32},{id:a.id,status:'unknown',count:100,applied:0},{id:a.id,status:'rejected',count:100,applied:1},{id:a.id,status:'applied',count:100,applied:101}])
  assert.ok([400,409].includes((await f.req('receipt',r,f.token)).status));
 const r={id:a.id,status:'applied',count:100,applied:32};
 assert.equal((await f.req('receipt',r,secret)).status,401);
 assert.equal((await f.req('receipt',r,f.token)).status,200);
 assert.equal((await f.req('receipt',r,f.token)).status,200);
 assert.equal((await f.req('receipt',{...r,applied:31},f.token)).status,409);
 assert.equal((await f.req('propose',{command:b},secret)).status,201);
 f.map.get('p:'+pair).command.expires=Date.now()-1;
 const expired=(await(await f.req('read',{},secret)).json()).receipt;
 assert.equal(expired.status,'expired');assert.equal(expired.count,99);assert.equal(expired.applied,null);
 const c=f.commands('T');assert.equal((await f.req('propose',{command:c},secret)).status,201);
 assert.equal((await f.req('receipt',{id:b.id,status:'unknown',count:99,applied:null},f.token)).status,200);
 const read=await(await f.req('read',{},secret)).json();
 assert.equal(read.command.id,c.id);assert.equal(read.receipt,null);
 assert.equal(read.receipts.find(x=>x.id===b.id).late,true);
 assert.equal(read.receipts.find(x=>x.id===b.id).applied,null);
 assert.equal(read.receipts.find(x=>x.id===a.id).applied,32);
 assert.equal((await f.req('receipt',{id:c.id,status:'rejected'},f.token)).status,200);
 assert.equal((await f.req('propose',{command:a},secret)).status,409);
 assert.ok(!Object.hasOwn((await(await f.req('read',{},secret)).json()).receipt,'count'));
});
