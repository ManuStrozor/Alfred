import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {MIGRATIONS} from '../src/data/schema.ts';
import {SqliteAlfredRepository} from '../src/data/sqliteRepository.ts';
import {euroPortfolio,createTestAccount} from '../src/data/reservation.ts';
import {saveEnvelope,suggestions,recordMatched,reassign,envelopeFigures} from '../src/data/envelopes.ts';
import {planMonthly} from '../src/data/monthly.ts';
const day='2026-12-25';
function adapter(db){return new SqliteAlfredRepository({
 execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),
 withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}
});}
function v4(db){
 for(const m of MIGRATIONS.filter(m=>m.version<=4))db.exec(m.sql);
 db.exec(`PRAGMA user_version=4;
 INSERT INTO accounts(id,name,type,currency,opening_balance_cents,opening_date,created_at,updated_at) VALUES('a','A','checking','EUR',100000,'2026-12-20','t','t');
 INSERT INTO pockets(id,name,color,account_id,merchant_patterns,budget_frequency,created_at,updated_at) VALUES('c','Courses','#abc','a','["Carrefour"]','monthly','t','t');
 INSERT INTO pocket_allocations(id,pocket_id,date,amount_cents,created_at,updated_at) VALUES('f','c','2026-12-20',20000,'t','t');
 INSERT INTO transactions(id,account_id,date,amount_cents,label,source,status,created_at,updated_at) VALUES('t','a','2026-12-25',-8000,'Carrefour','manual','booked','t','t');
 INSERT INTO pocket_assignments VALUES ('t','c',8000);`);
}
const form=(id,name,budget,frequency='monthly')=>({id,name,budget,frequency,words:suggestions(name)});
async function values(r,account='a',date=day){const d=await r.loadAll(),v=euroPortfolio(d,date).rows.find(x=>x.account.id===account).view;
 return [v.real,v.totalReservedCents,v.unallocatedCents,d.transactions.filter(x=>x.accountId===account).length];}
test('J3b→J3c SQLite : 120→200 sans report, sans salaire ; le paiement du même jour survit, dépenses ultérieures et annulation',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'alfred-j3c-')),file=join(dir,'a.db');let db=new DatabaseSync(file);
 try{v4(db);let r=adapter(db);await r.migrate();await r.migrate();
  assert.equal((await r.loadAll()).pockets[0].budgetCents,20000);
  assert.deepEqual(await values(r),[92000,12000,80000,1]);
  const b=await createTestAccount(r,'B',30000,day);await saveEnvelope(r,b,form('bc','Courses',10000),day,true);
  const old=await r.loadAll();assert.equal(planMonthly(old,'a',day,'2027-01').pockets[0].target,20000);
  assert.deepEqual(await values(r),[92000,12000,80000,1]); // preview/cancel is read-only
  await r.confirmMonthly('a',day,'2027-01');assert.deepEqual(await values(r),[92000,20000,72000,1]);
  const p=(await r.loadAll()).pockets.find(p=>p.id==='c');assert.equal(p.budgetCents,20000);
  await recordMatched(r,'a','CARREFOUR','',1000,day,'post','auto');
  await r.confirmMonthly('a',day,'2027-01');
  assert.deepEqual(await values(r),[91000,19000,72000,2]);assert.deepEqual(await values(r,b),[30000,10000,20000,0]);
  db.close();db=new DatabaseSync(file);r=adapter(db);await r.migrate();
  const after=await r.loadAll();assert.equal(after.renewals.length,1);assert.deepEqual(envelopeFigures(after,p,day),{funded:20000,spent:1000,left:19000});
  assert.equal(after.transactions.find(x=>x.id==='t').amountCents,-8000);assert.equal(after.allocations.length,2);
  await reassign(r,'a','t',null,day);assert.deepEqual(await values(r),[91000,19000,72000,2]); // old purchase never touches this month's budget
  await reassign(r,'a','t','c',day);await reassign(r,'a','post',null,day);assert.deepEqual(await values(r),[91000,20000,71000,2]);
  await reassign(r,'a','post','c',day);await r.cancelMonthly('a','2027-01');await r.cancelMonthly('a','2027-01');
  assert.deepEqual(await values(r),[91000,11000,80000,2]);
 }finally{db.close();rmSync(dir,{recursive:true,force:true})}
});
test('hebdomadaire/annuel/ponctuel inchangés, dépassement, renouvellements successifs et modification du budget',async()=>{
 const db=new DatabaseSync(':memory:');try{const r=adapter(db);await r.migrate();
 const a=await createTestAccount(r,'A',10000,day);
 for(const [id,f] of [['c','monthly'],['h','weekly'],['y','yearly'],['p','once']])await saveEnvelope(r,a,form(id,id,id==='c'?20000:600,f),day,true);
 await recordMatched(r,a,'Hyper','',22000,day,'over','c'); // -20€ restant
 await r.confirmMonthly(a,day,'2027-01');
 let d=await r.loadAll();assert.equal(d.renewals[0].pockets.length,1);
 for(const id of ['h','y','p'])assert.equal(envelopeFigures(d,d.pockets.find(p=>p.id===id),day).left,600);
 assert.deepEqual(await values(r,a),[-12000,21800,-33800,1]);
 await recordMatched(r,a,'Lait','',1000,'2027-01-02','l','c');
 await saveEnvelope(r,a,form('c','c',24000),'2027-01-02',false);
 await r.confirmMonthly(a,'2027-01-25','2027-02');d=await r.loadAll();
 assert.deepEqual(envelopeFigures(d,d.pockets.find(p=>p.id==='c'),'2027-01-25'),{funded:24000,spent:0,left:24000});
 await assert.rejects(r.cancelMonthly(a,'2027-01'));
 await r.cancelMonthly(a,'2027-02');d=await r.loadAll();
 assert.equal(envelopeFigures(d,d.pockets.find(p=>p.id==='c'),'2027-01-25').left,23000);
 await assert.rejects(r.confirmMonthly(a,day,'2027-31')); await assert.rejects(r.confirmMonthly(a,'2026-12-32','2027-01'));
 }finally{db.close()}
});
