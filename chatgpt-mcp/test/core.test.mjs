import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createPair, callTool, revokePair, purgeData} from '../core.mjs';
import relay, {EncryptedRelay} from '../../chatgpt-relay/worker.mjs';

test('key isolation, stale reads, replay, revocation when relay unavailable, purge',async()=>{
 const raw=new DatabaseSync(':memory:');
 for(const name of ['0001_mcp.sql','0002_device_auth.sql'])raw.exec(readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8'));
 const DB={prepare(sql){return{bind(...params){return{async run(){return {meta:{changes:Number(raw.prepare(sql).run(...params).changes)}}},async first(){return raw.prepare(sql).get(...params)??null},async all(){return {results:raw.prepare(sql).all(...params)}}}}}},async batch(stmts){return Promise.all(stmts.map(s=>s.run()));}};
 const secret='S'.repeat(43),map=new Map(),storage={get:async k=>structuredClone(map.get(k)),put:async(k,v)=>map.set(k,structuredClone(v)),delete:async k=>map.delete(k),list:async()=>new Map([...map].map(([k,v])=>[k,structuredClone(v)])),setAlarm:async()=>{},deleteAlarm:async()=>{}};
 const object=new EncryptedRelay({storage,blockConcurrencyWhile:fn=>fn()},{ALFRED_RELAY_SECRET:secret});
 const relayEnv={SITE_SECRET:secret,RELAY:{idFromName:()=>1,get:()=>({fetch:r=>object.fetch(r)})}};
 const request=(op,body,credential)=>relay.fetch(new Request('https://relay.example/v1/'+op,{method:'POST',headers:{'Content-Type':'application/json',...(credential?{Authorization:'Bearer '+credential}:{})},body:JSON.stringify(body)}),relayEnv);
 const env={DB,PAIR_KEK:'K'.repeat(43),ALFRED_RELAY_SECRET:secret,RELAY:relayEnv.RELAY};
 const unavailable={idFromName:()=>1,get:()=>({fetch:async()=>{throw Error('offline');}})};
 const a='owner-a',b='owner-b',now=Date.now(),day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date(now));
 try{
  const c=await createPair(env,a),[prefix,pair,claim,key]=c.code.split('.');assert.equal(prefix,'ALFRED2');
  const device=(await(await request('claim',{pair,claim})).json()).token;
  const p={schema_version:2,devise:'EUR',genere_le:new Date(now).toISOString(),jour_budget:day,scope:{historique:0,libelles:false,epargne:true},comptes:[{ref:'C1',nom:'C1',type:'checking',hors_budget:false,solde_centimes:123456,observe_le:new Date(now).toISOString(),budget:null}],pochettes:[],operations:[],deplacements:[],previsions:[],regles:[],cycles:[],paie:null,historique:{debut:null,total:0,transmis:0,tronque:false,deplacements_total:0,deplacements_transmis:0}};
  const iv=crypto.getRandomValues(new Uint8Array(12)),k=await crypto.subtle.importKey('raw',Buffer.from(key,'base64url'),'AES-GCM',false,['encrypt']);
  const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode('ALFRED2|'+pair+'|'+now+'|'+day)},k,new TextEncoder().encode(JSON.stringify(p)));
  const e={v:2,pair,generated:now,day,nonce:Buffer.from(iv).toString('base64url'),ciphertext:Buffer.from(ciphertext).toString('base64url')};
  assert.equal((await request('publish',{pair,envelope:e},device)).status,201);
  assert.equal((await request('publish',{pair,envelope:e},device)).status,409);
  const old=await callTool(env,a,'consulter_budget',{},now+2*86400000);assert.equal(old.instantane_ancien,true);assert.equal(old.comptes[0].solde_centimes,123456);
  const args={action:'creer_pochette',target:'C1',publication:p.genere_le,name:'Fictif',cents:10000,rule:'Besoins'};
  await assert.rejects(callTool(env,a,'proposer_modification',args,now+2*86400000));
  await assert.rejects(callTool(env,b,'consulter_budget',{},now));
  await assert.rejects(callTool({...env,PAIR_KEK:'Q'.repeat(43)},a,'consulter_budget',{},now));
  const other=await createPair(env,b);assert.ok(other);const wrapped=raw.prepare('SELECT wrapped_key FROM pairs WHERE owner=?').get(a).wrapped_key;
  raw.prepare('UPDATE pairs SET wrapped_key=? WHERE owner=?').run(raw.prepare('SELECT wrapped_key FROM pairs WHERE owner=?').get(b).wrapped_key,a);
  await assert.rejects(callTool(env,a,'consulter_budget',{},now));
  raw.prepare('UPDATE pairs SET wrapped_key=? WHERE owner=?').run(wrapped,a);
  assert.doesNotMatch(JSON.stringify([...map]),/123456|Fictif/);
  const revoked=await revokePair({...env,RELAY:unavailable},a);assert.equal(revoked.relais_revoque,false);assert.equal(raw.prepare('SELECT * FROM pairs WHERE owner=?').get(a),undefined);
  await assert.rejects(callTool(env,a,'consulter_budget',{},now));
  const pending=raw.prepare('SELECT * FROM revoked_pairs WHERE owner=?').get(a);
  assert.equal(pending.pair_id,pair);assert.ok(!JSON.stringify(pending).includes(key));
  const repeat=await revokePair({...env,RELAY:unavailable},a);assert.equal(repeat.relais_revoque,false);
  assert.equal((await revokePair(env,a)).relais_revoque,true);
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM revoked_pairs').get().n,0);
  await purgeData(env,now+91*86400000);assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM pairs').get().n,0);
 }finally{raw.close();}
});
