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
import {forecastMonths} from '../src/data/budgetTools.ts';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';

test('J3c SQLite v5 → J4a : période réellement confirmée, conservation, suppression des débits avant/après et relance',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'j4a-')),file=join(dir,'upgrade.db');let db=new DatabaseSync(file);
 try{
  v4(db);db.exec(MIGRATIONS.find(x=>x.version===5).sql);db.exec('PRAGMA user_version=5');
  db.prepare('INSERT INTO envelope_periods VALUES(?,?,?,?)').run('a','2027-01',day,JSON.stringify({accountId:'a',month:'2027-01',day,previousToday:['t'],pockets:[{id:'c',target:20000,rawFunding:20000}]}));
  let r=adapter(db);await r.migrate();const before=await r.loadAll();assert.equal(before.salary,undefined);assert.equal(before.renewals.length,1);assert.deepEqual(await values(r),[92000,20000,72000,1]);
  await r.setSalary({accountId:'a',monthlyCents:150000});
  await recordMatched(r,'a','CARREFOUR','',1000,day,'post','auto');assert.deepEqual(await values(r),[91000,19000,72000,2]);
  await r.removeCreated('expense','a','t');assert.deepEqual(await values(r),[99000,19000,80000,1]); // old period unaffected
  await r.removeCreated('expense','a','post');await assert.rejects(r.removeCreated('expense','a','post'));
  assert.deepEqual(await values(r),[100000,20000,80000,0]);
  db.close();db=new DatabaseSync(file);r=adapter(db);await r.migrate();
  assert.deepEqual((await r.loadAll()).salary,{accountId:'a',monthlyCents:150000});assert.equal(forecastMonths(await r.loadAll(),day,3).months[0].month,'2027-02');
 }finally{db.close();rmSync(dir,{recursive:true,force:true})}
});
for(const mode of ['sqlite','memoire'])test(mode+' : paie explicite, projection non comptabilisée, suppression protégée, compte B indépendant',async()=>{
 const db=new DatabaseSync(':memory:'),r=mode==='sqlite'?adapter(db):new MemoryAlfredRepository();
 try{if(r.migrate)await r.migrate();const a=await createTestAccount(r,'A',100000,day),b=await createTestAccount(r,'B',30000,day);
  await saveEnvelope(r,a,form('courses','Courses',40000),day,true);await saveEnvelope(r,b,form('bb','Courses B',3000),day,true);
  await assert.rejects(r.confirmSalaryPeriod(a,day,'2027-01'));await assert.rejects(r.setSalary({accountId:'absent',monthlyCents:1}));
  await assert.rejects(r.setSalary({accountId:a,monthlyCents:-1}));await r.setSalary({accountId:a,monthlyCents:150000});
  const data=await r.loadAll(), f=forecastMonths(data,day,3);
  assert.deepEqual(f.months.map(x=>x.available),[170000,280000,390000]);assert.equal(f.start,60000);assert.equal(forecastMonths(data,day,6).months.length,6);
  assert.deepEqual(await values(r,a),[100000,40000,60000,0]);await recordMatched(r,a,'Carrefour','',8000,day,'ticket','courses');
  assert.equal(forecastMonths(await r.loadAll(),day,3).months[0].available,170000);
  await assert.rejects(r.removeCreated('account',a,a));await assert.rejects(r.removeCreated('expense',b,'ticket'));await assert.rejects(r.removeCreated('pocket',b,'courses'));
  await assert.rejects(r.confirmSalaryPeriod(b,day,'2027-01'));await r.confirmSalaryPeriod(a,day,'2027-01');
  assert.deepEqual(await values(r,a),[92000,40000,52000,1]);
  await r.setSalary({accountId:a,monthlyCents:160000});assert.equal(forecastMonths(await r.loadAll(),day,3).months[0].available,172000);
  await r.removeCreated('pocket',a,'courses');assert.deepEqual(await values(r,a),[92000,0,92000,1]);assert.deepEqual((await r.loadAll()).transactions[0].pocketAssignments,[]);
  await r.removeCreated('expense',a,'ticket');await r.removeCreated('account',a,a);assert.equal((await r.loadAll()).salary,undefined);assert.deepEqual(await values(r,b),[30000,3000,27000,0]);
 }finally{db.close()}
});
test('hebdomadaire/annuel : réserve de départ exclue, aucune répétition mensuelle fictive',async()=>{
 const r=new MemoryAlfredRepository(),a=await createTestAccount(r,'A',100000,day);
 await saveEnvelope(r,a,form('w','Courses',5000,'weekly'),day,true);await saveEnvelope(r,a,form('y','Assurance',7000,'yearly'),day,true);
 await r.setSalary({accountId:a,monthlyCents:10000});const f=forecastMonths(await r.loadAll(),day,3);
 assert.equal(f.budget,0);assert.equal(f.start,88000);assert.deepEqual(f.months.map(m=>m.available),[98000,108000,118000]);
});
