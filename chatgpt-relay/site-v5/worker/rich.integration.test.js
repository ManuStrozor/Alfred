import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './index.js';
const origin='https://alfred-demo-budget-mcp.levelstrawberry4.chatgpt.site',secret='S'.repeat(43),enc=new TextEncoder();
const day=ms=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date(ms));
const rich=(at=Date.now())=>({schema_version:2,devise:'EUR',genere_le:new Date(at).toISOString(),jour_budget:day(at),scope:{historique:30,libelles:false,epargne:true},comptes:[{ref:'C1',nom:'C1',type:'checking',hors_budget:false,solde_centimes:91234,observe_le:new Date(at).toISOString(),budget:null}],pochettes:[],operations:[{ref:'O1',compte:'C1',date:day(at),montant_centimes:-12500,libelle:null,categorie:'Courses',regle:'Besoins',statut:'booked',paie:false,historique_seul:false,ignoree:false,pochettes:[]}],deplacements:[],previsions:[],regles:[],cycles:[],paie:null,historique:{debut:day(at),total:1,transmis:1,tronque:false,deplacements_total:0,deplacements_transmis:0}});
async function encrypt(payload,pair,key){
 const nonce=crypto.getRandomValues(new Uint8Array(12)),generated=Date.parse(payload.genere_le),d=payload.jour_budget;
 const k=await crypto.subtle.importKey('raw',Buffer.from(key,'base64url'),'AES-GCM',false,['encrypt']);
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:enc.encode('ALFRED2|'+pair+'|'+generated+'|'+d)},k,enc.encode(JSON.stringify(payload)));
 return {v:2,pair,generated,day:d,nonce:Buffer.from(nonce).toString('base64url'),ciphertext:Buffer.from(ciphertext).toString('base64url')};
}
test('real Site handler + relay using synthetic isolated DO and SQLite; persist, stale, queue, auth, receipt, revoke', {skip:!process.env.ALFRED_RELAY_MODULE}, async()=>{
 const {default:relay,EncryptedRelay}=await import(process.env.ALFRED_RELAY_MODULE);
 const map=new Map(),storage={get:async k=>structuredClone(map.get(k)),put:async(k,v)=>map.set(k,structuredClone(v)),delete:async k=>map.delete(k),list:async()=>new Map([...map].map(([k,v])=>[k,structuredClone(v)])),setAlarm:async()=>{},deleteAlarm:async()=>{}};
 const object=new EncryptedRelay({storage,blockConcurrencyWhile:fn=>fn()},{SITE_SECRET:secret});
 const relayEnv={SITE_SECRET:secret,RELAY:{idFromName:()=>1,get:()=>({fetch:r=>object.fetch(r)})}};
 const req=(op,body,credential)=>relay.fetch(new Request('https://relay.example/v1/'+op,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+credential},body:JSON.stringify(body)}),relayEnv);
 const raw=new DatabaseSync(':memory:');for(const file of ['0000_snapshots.sql','0001_direct_pairs.sql'])raw.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'));
 const DB={prepare(sql){return{bind(...params){return{async run(){return{meta:{changes:Number(raw.prepare(sql).run(...params).changes)}}},async first(){return raw.prepare(sql).get(...params)??null}}}}}};
 const env={DB,ALFRED_RELAY_SECRET:secret};const originalFetch=globalThis.fetch,realNow=Date.now;
 globalThis.fetch=async(url,opt)=>{assert.equal(new URL(url).origin,'https://alfred-chatgpt-relay.manustrozor.workers.dev');return relay.fetch(new Request(url,opt),relayEnv);};
 const reqSite=(path,body,owner='owner-one',method='POST')=>worker.fetch(new Request(origin+path,{method,headers:{'Content-Type':'application/json',Origin:origin,'X-Alfred-Import':'1','oai-authenticated-user-id':owner},...(body?{body:JSON.stringify(body)}:{})}),env);
 const rpc=async(name,args={},owner='owner-one')=>(await(await reqSite('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}},owner)).json()).result;
 try{
  const {code}=await(await reqSite('/api/direct',{consentement:true})).json(),[,pair,claim,key]=code.split('.');
  const {token}=await(await req('claim',{pair,claim},null)).json();
  const p=rich(),envelope=await encrypt(p,pair,key);assert.equal((await req('publish',{pair,envelope},token)).status,201);
  const state=await(await req('read',{pair},secret)).json();assert.equal(state.expires,state.pair_expiry);assert.ok(state.expires>Date.now()+86400000);
  assert.equal((await rpc('consulter_budget')).structuredContent.comptes[0].solde_centimes,91234);
  assert.equal((await rpc('consulter_operations')).structuredContent.donnees[0].categorie,'Courses');
  assert.equal((await rpc('consulter_budget',{},'owner-two')).isError,true);
  const args={action:'creer_pochette',target:'C1',publication:p.genere_le,name:'Test',cents:10000,rule:'Besoins'};
  assert.equal((await rpc('proposer_modification',{...args,publication:'old'})).isError,true);
  assert.equal((await rpc('proposer_modification',{...args,action:'virement'})).isError,true);
  assert.equal((await rpc('proposer_modification',args,'owner-two')).isError,true);
  const proposed=(await rpc('proposer_modification',args));assert.equal(proposed.isError,false,JSON.stringify(proposed));assert.match(proposed.structuredContent.statut,/confirmer/);
  assert.equal((await rpc('proposer_modification',args)).isError,true);
  const got=(await(await req('commands',{pair},token)).json()).command;assert.equal(got.id,proposed.structuredContent.id);
  const k=await crypto.subtle.importKey('raw',Buffer.from(key,'base64url'),'AES-GCM',false,['decrypt']);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(got.nonce,'base64url'),additionalData:enc.encode('ALFRED-CMD2|'+pair+'|'+got.id+'|'+got.base+'|'+got.expires)},k,Buffer.from(got.ciphertext,'base64url'));
  const cmd=JSON.parse(new TextDecoder().decode(plain));assert.equal(cmd.cents,args.cents);assert.equal(cmd.action,args.action);assert.equal(cmd.publication,undefined);
  assert.doesNotMatch(JSON.stringify([...map]),/Courses|91234|Test/);
  assert.equal((await req('receipt',{pair,id:got.id,status:'applied'},secret)).status,401);
  assert.equal((await req('receipt',{pair,id:got.id,status:'applied'},token)).status,200);
  assert.equal((await req('receipt',{pair,id:got.id,status:'applied'},token)).status,200);
  assert.equal((await rpc('etat_modification')).structuredContent.dernier_resultat.status,'applied');
  Date.now=()=>realNow()+2*86400000;
  const stale=await rpc('consulter_budget');assert.equal(stale.isError,false,JSON.stringify(stale));assert.equal(stale.structuredContent.instantane_ancien,true);assert.ok(stale.structuredContent.anciennete_minutes>=2880);
  assert.equal((await rpc('proposer_modification',args)).isError,true);
  assert.equal((await reqSite('/api/direct',null,'owner-one','DELETE')).status,200);
  assert.equal((await rpc('consulter_budget')).isError,true);
  assert.equal((await req('commands',{pair},token)).status,401);
 }finally{globalThis.fetch=originalFetch;Date.now=realNow;}
});
