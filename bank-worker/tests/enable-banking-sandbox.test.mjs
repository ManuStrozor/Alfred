import test from 'node:test';
import assert from 'node:assert/strict';
import { sandboxClient } from './enable-banking-sandbox-adapter.mjs';
const id='11111111-1111-4111-8111-111111111111',uid='22222222-2222-4222-8222-222222222222',callback='http://127.0.0.1:38765/alfred/sandbox/callback';
const bank={country:'FR',name:'Mock ASPSP'}, tx={entry_reference:'abc',booking_date:'2026-01-19',credit_debit_indicator:'DBIT',transaction_amount:{currency:'EUR',amount:'6.94'},status:'BOOK'};
const good=(o,status=200)=>({ok:status<300,status,json:async()=>structuredClone(o)});
function fixture(mod=()=>null){
  let now=Date.parse('2026-01-20T13:00:00Z');const calls=[];
  const fetcher=async(url,opt)=>{
    assert.equal(new URL(url).origin,'https://api.enablebanking.com');assert.equal(opt.redirect,'error');assert.equal(opt.headers.Authorization,'Bearer test-not-a-token');
    const p=url.replace('https://api.enablebanking.com','');const body=opt.body && JSON.parse(opt.body); calls.push([p,opt.method,body]);
    const override=mod(p,opt);if(override)return override;
    if(p==='/application')return good({active:true,kid:id,environment:'SANDBOX',services:['AIS'],redirect_urls:[callback]});
    if(p==='/aspsps?country=FR&service=AIS')return good({aspsps:[bank]});
    if(p==='/auth'){assert.deepEqual(body.aspsp,bank);assert.deepEqual(Object.keys(body.access).sort(),['balances','transactions','valid_until']);return good({url:'https://auth.enablebanking.com/ais/start?sessionid=123'});}
    if(p==='/sessions')return good({session_id:id,aspsp:bank,access:{valid_until:'2026-01-21T13:00:00Z'},accounts:[{uid,currency:'EUR'}]});
    if(opt.method==='DELETE' && p==='/sessions/'+id)return good({});
    if(p.endsWith('/balances'))return good({balances:[{balance_type:'CLBD',balance_amount:{currency:'EUR',amount:'34.67'}}]});
    if(p.endsWith('status=BOOK'))return good({transactions:[tx],continuation_key:'page/2'});
    if(p.endsWith('continuation_key=page%2F2'))return good({transactions:[tx,{...tx,entry_reference:'def',credit_debit_indicator:'CRDT'}]});
    throw new Error('URL inattendue : '+p);
  };
  const c=sandboxClient({appId:id,callback,token:()=> 'test-not-a-token',fetcher,now:()=>now,stateId:()=> 'test-state'});
  return {c,calls,later:(n)=>now+=n,connect:async()=>{await c.begin();await c.complete('test-state','synthetic-code');}};
}
test('consentement, débit/crédit au centime, pagination, doublons et révocation',async()=>{
  const {c,connect}=fixture(); await connect();
  const a=await c.sync();assert.equal(a.balanceCents,3467);assert.deepEqual(a.transactions.map(t=>t.cents),[-694,694]);assert.deepEqual(await c.sync(),a);
  await c.revoke();assert.equal(c.snapshot(),null);await assert.rejects(c.sync());
});
test('refuse la production avant la sélection de banque',async()=>{
  const {c,calls}=fixture(p=>p==='/application'&&good({environment:'PRODUCTION',active:true,kid:id,services:['AIS'],redirect_urls:[callback]}));
  await assert.rejects(c.begin(),/non sandbox/);assert.equal(calls.length,1);
});
test('pas de repli sur une vraie banque ou une adresse externe',async()=>{
  await assert.rejects(fixture(p=>p.startsWith('/aspsps')&&good({aspsps:[{name:'Revolut',country:'FR'}]})).c.begin(),/non configurée/);
  await assert.rejects(fixture(p=>p==='/auth'&&good({url:'https://example.org/'})).c.begin(),/inattendu/);
});
test('retour étranger, expiré, refusé ou rejoué ne crée pas de session',async()=>{
  const {c,later,calls}=fixture();await c.begin();await assert.rejects(c.complete('other','c'));
  later(600001);await assert.rejects(c.complete('test-state','c'));await c.begin();await assert.rejects(c.complete('test-state','c','access_denied'));
  await assert.rejects(c.complete('test-state','c'));assert.equal(calls.filter(([p])=>p==='/sessions').length,0);
});
test('une panne de page, une boucle, ou une référence absente conserve le relevé précédent',async()=>{
  let override;const {c,connect}=fixture(p=>p.includes('continuation_key=')&&override);await connect();
  const before=await c.sync();
  for(const bad of [good({},500),good({transactions:[],continuation_key:'page/2'}),good({transactions:[{...tx,entry_reference:null,transaction_id:'non-stable'}]}),good({transactions:[{...tx,booking_date:'2026-02-01'}]})]){
    override=bad;await assert.rejects(c.sync());assert.deepEqual(c.snapshot(),before);
  }
});
test('révocation réessayable ; refus des requêtes après expiration',async()=>{
  let deny=true;const {c,connect,later}=fixture((p,o)=>o.method==='DELETE'&&deny&&good({},429));await connect();await c.sync();
  await assert.rejects(c.revoke(),/429/); assert.ok(c.snapshot()); later(86400001); await assert.rejects(c.sync(),/active/);
  deny=false;await c.revoke();assert.equal(c.snapshot(),null);
});
test('parcours complet du programme via un vrai retour HTTP local, transport bancaire simulé',async()=>{
  const {run}=await import('./enable-banking-sandbox-probe.mjs');const {c,calls}=fixture();const lines=[];
  await run({client:c,open:async()=>{
    assert.equal((await fetch(callback+'?state=wrong&code=test')).status,400);
    assert.equal((await fetch(callback+'?state=test-state&code=test')).status,200);
  },report:(...args)=>lines.push(args)});
  assert.equal(lines.length,1);assert.deepEqual(lines[0].slice(1),[2,'34.67','EUR']);
  assert.equal(calls.at(-1)[1],'DELETE');assert.equal(c.snapshot(),null);
});
test('session refusée sur la deuxième page : aucun import partiel ; réautorisation sans doublon (transport injecté)',async()=>{
 let expired=false;
 const {c,connect}=fixture(p=>expired && p.endsWith('continuation_key=page%2F2') && good({},401));
 await connect();const old=await c.sync();expired=true;
 await assert.rejects(c.sync(),{status:401});assert.deepEqual(c.snapshot(),old);
 await c.revoke();expired=false;await connect();const recovered=await c.sync();assert.deepEqual(recovered,old);
 assert.deepEqual(await c.sync(),recovered);
});
