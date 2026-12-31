import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './index.js';
const origin="https://alfred-demo-budget-mcp.levelstrawberry4.chatgpt.site",secret='S'.repeat(43),calls=[];
function fixture(){
 const raw=new DatabaseSync(':memory:');for(const file of ['0000_snapshots.sql','0001_direct_pairs.sql'])raw.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'));
 const DB={prepare(sql){return{bind(...params){return{async run(){return{meta:{changes:Number(raw.prepare(sql).run(...params).changes)}}},async first(){return raw.prepare(sql).get(...params)??null}}}}}};
 const env={DB,ALFRED_RELAY_SECRET:secret};
 const relay=new Map();const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
 async function fetch(url,options){
  assert.equal(new URL(url).origin,'https://alfred-chatgpt-relay.manustrozor.workers.dev');assert.equal(options.headers.Authorization,'Bearer '+secret);
  assert.equal(options.redirect,'error');const op=new URL(url).pathname.split('/').pop(),b=JSON.parse(options.body);calls.push({op,b});
  if(op==='create'){const now=Date.now(),r={ok:true,claim_expiry:now+600000,pair_expiry:now+90*86400000,last:0,paired:false,revoked:false,envelope:null,expires:null};relay.set(b.pair,r);return reply(r,201);}
  const r=relay.get(b.pair);if(!r)return reply({ok:false},404);
  if(op==='read')return reply(r);
  if(op==='revoke'){r.revoked=true;r.paired=false;r.envelope=null;return reply({ok:true,last:r.last});}
  return reply({ok:false},400);
 }
 function call(path,method,owner='owner-one',b,extra={}){return worker.fetch(new Request(origin+path,{method,headers:{"Content-Type":"application/json",Origin:origin,"X-Alfred-Import":"1",...(owner?{"oai-authenticated-user-id":owner}:{}),...extra},...(b===undefined?{}:{body:JSON.stringify(b)})}),env);}
 const rpc=(owner='owner-one',name='consulter_budget',args={})=>call('/mcp','POST',owner,{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}).then(r=>r.json()).then(r=>r.result);
 return {raw,relay,env,fetch,call,rpc};
}
function day(ms){const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;}
function snapshot(remaining=24000,generation=Date.now()-1){
 const d=day(generation),add=n=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
 return {schema_version:1,devise:"EUR",genere_le:new Date(generation).toISOString(),jour_budget:d,cycle:{debut:add(-24),fin_exclue:add(6),mois:d.slice(0,7),estime:true},disponible_centimes:remaining,reserves_centimes:0,depensees_centimes:0,total_donut_centimes:remaining,jours_restants:6,marge_journaliere_centimes:Math.floor(remaining/6),rythme_unite:"day",rythme:null,confort:null,repartition:["Besoins","Envies","Épargne","Dette","Reste"].map(regle=>({regle,centimes:regle==="Reste"?remaining:0,reserves_centimes:0,depensees_centimes:0}))};
}
async function encrypt(s,pair,key){
 const nonce=crypto.getRandomValues(new Uint8Array(12)),generated=Date.parse(s.genere_le),d=s.jour_budget;
 const k=await crypto.subtle.importKey('raw',Buffer.from(key,'base64url'),'AES-GCM',false,['encrypt']);
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:new TextEncoder().encode('ALFRED1|'+pair+'|'+generated+'|'+d),tagLength:128},k,new TextEncoder().encode(JSON.stringify(s)));
 return {v:1,pair,generated,day:d,nonce:Buffer.from(nonce).toString('base64url'),ciphertext:Buffer.from(ciphertext).toString('base64url')};
}
function expiry(g){let l=g,h=g+30*3600000,d=day(g);while(h-l>1){let m=Math.floor((l+h)/2);if(day(m)===d)l=m;else h=m;}return h;}
test('direct site protocol: owner-only consent, key never relay, correct decrypt, no stale fallback, revocation and manual newer',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetch;
 try{
  assert.equal((await f.call('/api/direct','POST',null,{consentement:true})).status,401);
  assert.equal((await f.call('/api/direct','POST','owner-one',{consentement:true},{Origin:'https://evil.local'})).status,403);
  assert.equal((await f.call('/api/direct','POST','owner-one',{consentement:false})).status,400);
  const old=snapshot(24000,Date.now()-1000);assert.equal((await f.call('/api/snapshot','POST','owner-one',{instantane:old,consentement:true})).status,201);
  const created=await f.call('/api/direct','POST','owner-one',{consentement:true});assert.equal(created.status,201);
  const {code}=await created.json(),[version,pair,claim,key,checksum]=code.split('.');assert.equal(version,'ALFRED1');assert.equal(key.length,43);assert.notEqual(key,claim);assert.equal(checksum.length,22);const content=code.split(".").slice(0,4).join(".");assert.equal(Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(content))).subarray(0,16).toString("base64url"),checksum);
  assert.deepEqual(Object.keys(calls.find(x=>x.op==='create').b).sort(),['claim_hash','pair']);assert.doesNotMatch(JSON.stringify(calls),new RegExp(key+'|'+claim));
  assert.equal((await f.call('/api/direct','POST','owner-one',{consentement:true})).status,409);
  assert.equal((await f.rpc()).structuredContent.disponible_eur,240);
  assert.equal((await f.rpc('owner-two')).isError,true);
  const direct=snapshot(34567,Date.now()),e=await encrypt(direct,pair,key),r=f.relay.get(pair);Object.assign(r,{paired:true,last:e.generated,envelope:e,expires:expiry(e.generated),stored:Date.now()});
  const result=await f.rpc();assert.equal(result.structuredContent.disponible_eur,345.67);assert.equal(result.structuredContent.mode,'instantane_publie');
  const sim=await f.rpc('owner-one','simuler_depense',{montant_eur:10});assert.equal(sim.isError,true);
  assert.equal((await f.rpc('owner-two')).isError,true);
  assert.equal(f.raw.prepare('SELECT COUNT(*) AS n FROM alfred_snapshots').get().n,1);
  // Relay alteration can't decrypt even when the owner is authenticated.
  r.envelope={...e,ciphertext:e.ciphertext.slice(0,-4)+'AAAA'};assert.equal((await f.rpc()).isError,true);
  r.envelope=e;r.expires=Date.now()-1;assert.equal((await f.rpc()).isError,true); // old manual stays inactive
  assert.equal((await f.call('/api/snapshot','POST','owner-one',{instantane:old,consentement:true})).status,409);
  assert.equal((await f.call('/api/direct','DELETE','owner-two')).status,200);assert.equal(r.revoked,false);
  assert.equal((await f.call('/api/direct','DELETE')).status,200);assert.equal(r.revoked,true);assert.equal((await f.rpc()).isError,true);
  assert.equal(f.raw.prepare('SELECT COUNT(*) AS n FROM alfred_direct_pairs').get().n,0);
  assert.equal(f.raw.prepare('SELECT COUNT(*) AS n FROM alfred_snapshots').get().n,0);
  const newer=snapshot(12345);assert.equal((await f.call('/api/snapshot','POST','owner-one',{instantane:newer,consentement:true})).status,201);assert.equal((await f.rpc()).structuredContent.disponible_eur,123.45);
 }finally{globalThis.fetch=original;}
});
test('disabled relay preserves old manual only if no pair; configured pair fails closed when secret/relay unavailable',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetch;try{
 const s=snapshot();assert.equal((await f.call('/api/snapshot','POST','owner-one',{instantane:s,consentement:true})).status,201);
 delete f.env.ALFRED_RELAY_SECRET;assert.equal((await f.rpc()).structuredContent.disponible_eur,240);
 f.env.ALFRED_RELAY_SECRET=secret;assert.equal((await f.call('/api/direct','POST','owner-one',{consentement:true})).status,201);
 delete f.env.ALFRED_RELAY_SECRET;assert.equal((await f.rpc()).isError,true);
 const removed=await f.call('/api/snapshot','DELETE');assert.equal(removed.status,200);assert.equal((await removed.json()).relais_revoque,false);assert.equal((await f.rpc()).isError,true);assert.equal(f.raw.prepare('SELECT COUNT(*) AS n FROM alfred_direct_pairs').get().n,0);
 }finally{globalThis.fetch=original;}
});

test('0.15.1: expired Site key is erased on next authorised access, watermark remains',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetch;
 try{
  const created=await f.call('/api/direct','POST','owner-one',{consentement:true});assert.equal(created.status,201);
  const old=Date.now()-1000;
  f.raw.prepare('UPDATE alfred_direct_pairs SET pair_expiry_ms=? WHERE owner_id=?').run(old,'owner-one');
  assert.equal((await f.rpc('owner-two')).isError,true);
  assert.notEqual(f.raw.prepare('SELECT aead_key FROM alfred_direct_pairs WHERE owner_id=?').get('owner-one').aead_key,'');
  assert.equal((await f.rpc()).isError,true);
  const row=f.raw.prepare('SELECT aead_key,watermark_ms FROM alfred_direct_pairs WHERE owner_id=?').get('owner-one');
  assert.equal(row.aead_key,'');assert.equal(row.watermark_ms,old);
  assert.equal((await f.call('/api/direct','DELETE')).status,200);
 }finally{globalThis.fetch=original;}
});
