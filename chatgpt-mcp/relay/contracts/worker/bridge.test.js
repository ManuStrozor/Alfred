import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './index.js';
const origin="https://alfred-demo-budget-mcp.levelstrawberry4.chatgpt.site";
function dbFixture(){
  const raw=new DatabaseSync(':memory:');raw.exec(readFileSync(new URL('../drizzle/0000_snapshots.sql',import.meta.url),'utf8'));raw.exec(readFileSync(new URL('../drizzle/0001_direct_pairs.sql',import.meta.url),'utf8'));
  return {raw,prepare(sql){return{bind(...params){return{async run(){return{meta:{changes:Number(raw.prepare(sql).run(...params).changes)}}},async first(){return raw.prepare(sql).get(...params)??null}}}}}};
}
const civil=(ms=Date.now())=>Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));
const add=(d,days)=>new Date(Date.parse(d)+days*86400000).toISOString().slice(0,10);
function synthetic(){
  const now=Date.now(),date=civil(now),day=date.year+'-'+date.month+'-'+date.day;
  return {schema_version:1,devise:"EUR",genere_le:new Date(now).toISOString(),jour_budget:day,cycle:{debut:add(day,-24),fin_exclue:add(day,6),mois:day.slice(0,7),estime:true},disponible_centimes:24000,reserves_centimes:50000,depensees_centimes:26000,total_donut_centimes:100000,jours_restants:6,marge_journaliere_centimes:4000,rythme_unite:"day",rythme:"Économe",confort:"Grand soleil",
    repartition:[{regle:"Besoins",centimes:40000,reserves_centimes:30000,depensees_centimes:10000},{regle:"Envies",centimes:11000,reserves_centimes:5000,depensees_centimes:6000},{regle:"Épargne",centimes:15000,reserves_centimes:10000,depensees_centimes:5000},{regle:"Dette",centimes:10000,reserves_centimes:5000,depensees_centimes:5000},{regle:"Reste",centimes:24000,reserves_centimes:0,depensees_centimes:0}]};
}
function call(db, path, method, owner, body, extraHeaders={}){
  const headers={"Content-Type":"application/json","Origin":origin,"X-Alfred-Import":"1",...extraHeaders};if(owner)headers["oai-authenticated-user-id"]=owner;
  return worker.fetch(new Request(origin+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),{DB:db});
}
const store=(db,s,owner='owner-one')=>call(db,'/api/snapshot','POST',owner,{consentement:true,instantane:s});
const rpc=(db,name,args={},owner='owner-one')=>call(db,'/mcp','POST',owner,{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}});
test('No authentication or service-only request: reject',async()=>{
  const db=dbFixture(),s=synthetic();assert.equal((await store(db,s,null)).status,401);
  assert.equal((await call(db,'/api/snapshot','GET',null)).status,401);
  const t=(await (await rpc(db,'consulter_budget_importe',{},null)).json()).result;assert.equal(t.isError,true);assert.match(t.content[0].text,/Identité/);assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM alfred_snapshots').get().n,0);
});
test('Reject cross-origin, missing intent, no consent and oversize',async()=>{
  const db=dbFixture(),s=synthetic();
  assert.equal((await call(db,'/api/snapshot','POST','owner-one',{consentement:true,instantane:s},{Origin:'https://example.test'})).status,403);
  assert.equal((await call(db,'/api/snapshot','POST','owner-one',{consentement:true,instantane:s},{'X-Alfred-Import':''})).status,403);
  assert.equal((await call(db,'/api/snapshot','POST','owner-one',{consentement:false,instantane:s})).status,400);
  assert.equal((await store(db,{...s,surplus:'x'.repeat(17000)})).status,400);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM alfred_snapshots').get().n,0);
});
test('Strict schema, rejects personal data, foreign currency, inaccurate totals and day count',async()=>{
  const db=dbFixture(),s=synthetic();
  for(const p of [{...s,iban:'fictitious'}, {...s,devise:'USD'}, {...s,jour_budget:'2020-01-01'}, {...s,total_donut_centimes:1},
    {...s,disponible_centimes:23999},{...s,jours_restants:5},{...s,marge_journaliere_centimes:3999},
    {...s,rythme:'Nouveau'},{...s,genere_le:'2020-01-01T00:00:00.000Z'}, {...s,confort:'test'},
    {...s,cycle:{...s.cycle,fin_exclue:s.jour_budget}}, {...s,repartition:[...s.repartition,{...s.repartition[0]}]},
    {...s,repartition:s.repartition.map((x,i)=>i===0?{...x,nom_pochette:'fictitious'}:x)}]){
    assert.equal((await store(db,p)).status,400);
  }
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM alfred_snapshots').get().n,0);
});
test('Owner-isolated import, read-only MCP, simulation removed, no fallback',async()=>{
  const db=dbFixture(),s=synthetic();
  const before=(await(await rpc(db,'consulter_budget_importe')).json()).result;
  assert.equal(before.isError,true);assert.match(before.content[0].text,/Aucun instantané/);
  const response=await store(db,s);assert.equal(response.status,201);const accepted=await response.json();assert.ok(Date.parse(accepted.instantane.expire_le)<=Date.parse(s.genere_le)+86400000);
  const read=(await(await rpc(db,'consulter_budget_importe')).json()).result.structuredContent;assert.equal(read.disponible_eur,240);assert.equal(read.compte,'Compte sélectionné');assert.equal(read.mode,'instantane_importe');
  assert.equal((await(await rpc(db,'simuler_depense_importee',{montant_eur:85})).json()).result.isError,true);
  const donut=(await(await rpc(db,'expliquer_donut_importe')).json()).result.structuredContent;assert.equal(donut.repartition.length,5);assert.equal(donut.total_donut_centimes,100000);
  assert.equal((await(await rpc(db,'consulter_budget_importe',{},'owner-two')).json()).result.isError,true);
  assert.equal((await(await call(db,'/api/snapshot','GET','owner-two')).json()).instantane,null);
  assert.deepEqual((await(await rpc(db,'consulter_budget')).json()).result.structuredContent,read);
  assert.equal((await(await rpc(db,'consulter_budget_importe')).json()).result.structuredContent.disponible_eur,240);
});
test('Negative available does not inflate donut',async()=>{
  const db=dbFixture(),s=synthetic();s.disponible_centimes=-3000;s.marge_journaliere_centimes=-500;s.total_donut_centimes=76000;s.repartition[4].centimes=-3000;s.rythme='Déficit';s.confort='Tempête';
  assert.equal((await store(db,s)).status,201);
  const result=(await(await rpc(db,'consulter_budget')).json()).result.structuredContent;assert.equal(result.disponible_eur,-30);assert.equal(result.rythme_maximum_eur_jour,-5);
});
test('Expiry actively removes row on next consultation; explicit revocation; no cross-tenant deletes',async()=>{
  const db=dbFixture(),s=synthetic();assert.equal((await store(db,s)).status,201);
  db.raw.prepare("UPDATE alfred_snapshots SET expires_at_ms=? WHERE owner_id='owner-one'").run(Date.now()-1);
  assert.equal((await(await rpc(db,'consulter_budget_importe')).json()).result.isError,true);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM alfred_snapshots').get().n,0);
  assert.equal((await store(db,s)).status,201);
  assert.equal((await call(db,'/api/snapshot','DELETE','owner-two')).status,200);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM alfred_snapshots').get().n,1);
  assert.equal((await call(db,'/api/snapshot','DELETE','owner-one')).status,200);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM alfred_snapshots').get().n,0);
});
test('No older replacement and no accidental write on invalid tool',async()=>{
  const db=dbFixture(),s=synthetic();assert.equal((await store(db,s)).status,201);
  const older={...s,genere_le:new Date(Date.parse(s.genere_le)-10).toISOString()};assert.equal((await store(db,older)).status,409);
  assert.equal((await(await rpc(db,'simuler_depense_importee',{montant_eur:1.003})).json()).result.isError,true);
  assert.equal((await(await rpc(db,'simuler_depense_importee',{montant_eur:85,compte:'other'})).json()).result.isError,true);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM alfred_snapshots').get().n,1);
});
test('Site code contains local file preview and separate confirm control',async()=>{
 const html=await(await call(dbFixture(),'/','GET','owner-one')).text();
 assert.match(html,/Aperçu local uniquement/);assert.match(html,/Confirmer l’import/);assert.match(html,/consulter_budget/);assert.match(html,/Supprimer l’instantané/);
 const script=html.match(/<script>([\s\S]*)<\/script>/)[1];assert.doesNotThrow(()=>new Function(script));
});
test('Every tool name fails closed without snapshot, and for expired/revoked snapshots',async()=>{
  const db=dbFixture(),s=synthetic();
  const names=['consulter_budget','consulter_budget_importe','expliquer_donut','expliquer_donut_importe','consulter_operations','consulter_deplacements','consulter_pochettes','consulter_previsions','consulter_regles','consulter_cycles'];
  const check=async(owner='owner-one')=>{for(const name of names){
    const t=(await(await rpc(db,name,name.startsWith('simuler')?{montant_eur:15}:{},owner)).json()).result;
    assert.equal(t.isError,true,name);assert.match(t.content[0].text,/Aucun instantané.*Connexion ChatGPT/);assert.equal(t.structuredContent,undefined);
  }};
  await check();assert.equal((await store(db,s)).status,201);await check('owner-two');
  db.raw.prepare("UPDATE alfred_snapshots SET expires_at_ms=? WHERE owner_id='owner-one'").run(Date.now()-1);await check();
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM alfred_snapshots').get().n,0);
  assert.equal((await store(db,s)).status,201);await call(db,'/api/snapshot','DELETE','owner-one');await check();
});
test('Canonical names and aliases read custom imported values, not the former fixed figures',async()=>{
  const db=dbFixture(),s=synthetic();
  s.disponible_centimes=91325;s.repartition[4].centimes=91325;s.total_donut_centimes=167325;s.marge_journaliere_centimes=Math.floor(91325/6);
  assert.equal((await store(db,s)).status,201);
  for(const [name,alias,args] of [['consulter_budget','consulter_budget_importe',{}],['expliquer_donut','expliquer_donut_importe',{}]]){
    const a=(await(await rpc(db,name,args)).json()).result, b=(await(await rpc(db,alias,args)).json()).result;
    assert.equal(a.isError,false,name);assert.deepEqual(a,b);assert.equal(a.structuredContent.mode,'instantane_importe');
    assert.equal(a.structuredContent.fictif,undefined);
    if(name==='consulter_budget'){assert.equal(a.structuredContent.disponible_eur,913.25);assert.equal(a.structuredContent.rythme_maximum_eur_jour,152.2);}
    if(name==='expliquer_donut')assert.equal(a.structuredContent.total_donut_centimes,167325);
  }
  for(const amount of [0,-5,1.001,100001,'85',null])assert.equal((await(await rpc(db,'simuler_depense',{montant_eur:amount})).json()).result.isError,true);
  assert.equal((await(await rpc(db,'simuler_depense',{montant_eur:0.03})).json()).result.isError,true);
  assert.equal((await(await rpc(db,'simuler_depense',{montant_eur:1000})).json()).result.isError,true);
  assert.equal((await(await rpc(db,'consulter_budget')).json()).result.structuredContent.disponible_centimes,91325);
});
