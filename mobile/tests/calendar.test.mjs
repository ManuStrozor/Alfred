import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {MIGRATIONS} from '../src/data/schema.ts';
import {SqliteAlfredRepository} from '../src/data/sqliteRepository.ts';
import {createTestAccount,recordExpense,reservationView} from '../src/data/reservation.ts';
import {saveEnvelope,reassign,envelopeFigures} from '../src/data/envelopes.ts';
import {forecastMonths} from '../src/data/budgetTools.ts';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {nextBoundary,latestBoundary,countBoundaries,annualRule} from '../src/domain/calendar.ts';
const form=(id,frequency,rule,budget=20000)=>({id,name:id,words:[],budget,frequency,calendarRule:rule});
const expiry='2026-12-25';
const adapter=db=>new SqliteAlfredRepository({
 execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),
 withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}
});
const left=(d,id,dt)=>envelopeFigures(d,d.pockets.find(p=>p.id===id),dt).left;
test('Civil calendar: distinct weekdays, strict future, late catch-up, leap and DST',()=>{
 const w={rule:'W5',since:expiry};assert.equal(latestBoundary(w,expiry),null);assert.equal(nextBoundary(w,expiry),'2027-01-01');
 assert.equal(latestBoundary(w,'2027-03-28'),'2027-03-26');assert.equal(nextBoundary(w,'2027-03-28'),'2027-04-02');
 assert.equal(countBoundaries(w,'2026-12-31','2027-01-31'),5);assert.equal(countBoundaries(w,'2027-01-31','2027-02-28'),4);
 assert.equal(annualRule('29','2'),'A02-29');assert.equal(annualRule('30','02'),'');assert.equal(annualRule('2.5','2'),'');
 const y={rule:'A02-29',since:'2026-12-25'};assert.equal(nextBoundary(y,expiry),'2027-02-28');assert.equal(nextBoundary(y,'2027-02-28'),'2028-02-29');
 assert.equal(latestBoundary(y,'2028-02-28'),'2027-02-28');assert.equal(latestBoundary(y,'2028-02-29'),'2028-02-29');
});
for(const engine of ['sqlite','memoire'])test(engine+' : conservation, activation, isolation, renouvellement/calendrier et corrections',async()=>{
 const db=new DatabaseSync(':memory:'),r=engine==='sqlite'?adapter(db):new MemoryAlfredRepository();
 try{
  if(r.migrate)await r.migrate();
  const a=await createTestAccount(r,'A',100000,expiry),b=await createTestAccount(r,'B',80000,expiry);
  await saveEnvelope(r,a,form('w','weekly',undefined),expiry,true);
  await recordExpense(r,a,'w',8000,'avant',expiry,'e1');
  await saveEnvelope(r,b,form('other','weekly','W1',3000),expiry,true);
  await saveEnvelope(r,a,form('y','yearly','A01-01',12000),expiry,true);
  const old=await r.loadAll();await r.refreshCalendar(expiry);assert.equal(left(old,'w',expiry),12000);
  await saveEnvelope(r,a,form('w','weekly','W5'),'2026-12-31',false);
  assert.equal(left(await r.loadAll(),'w','2026-12-31'),12000);
  await recordExpense(r,a,'w',1000,'sur échéance','2027-01-01','e2');
  await recordExpense(r,a,'w',3000,'future','2027-02-01','e3');
  await r.refreshCalendar('2027-01-01');let snap=await r.loadAll();assert.equal(left(snap,'w','2027-01-01'),19000);
  assert.equal(left(snap,'other','2027-01-01'),3000);assert.equal(left(snap,'y','2027-01-01'),12000);
  assert.equal(reservationView(snap,a,'2027-01-01').real,91000);
  await r.refreshCalendar('2027-01-01');assert.deepEqual(await r.loadAll(),snap);
  await reassign(r,a,'e1','y','2027-01-01');snap=await r.loadAll();assert.equal(left(snap,'y','2027-01-01'),12000);assert.equal(left(snap,'w','2027-01-01'),19000);
  await r.removeCreated('expense',a,'e1');await r.removeCreated('expense',a,'e2');assert.equal(left(await r.loadAll(),'w','2027-01-01'),20000);
  await r.refreshCalendar('2027-01-25');snap=await r.loadAll();assert.deepEqual(snap.calendarOpenings.filter(x=>x.pocketId==='w').map(x=>x.day),['2027-01-01','2027-01-22']);
  await recordExpense(r,a,'w',2500,'payé','2027-01-25','e4');
  await saveEnvelope(r,a,form('w','weekly','W1'),'2027-01-25',false);assert.equal(left(await r.loadAll(),'w','2027-01-25'),17500);
  await saveEnvelope(r,a,form('w','weekly','W1',21000),'2027-02-01',false);snap=await r.loadAll();assert.equal(left(snap,'w','2027-02-01'),18000);
  assert.equal(snap.calendarOpenings.filter(x=>x.pocketId==='w').at(-1).target,20000);
  assert.equal(reservationView(snap,b,'2027-02-01').real,80000);
  await saveEnvelope(r,a,form('w','monthly',undefined,21000),'2027-02-01',false);await r.setSalary({accountId:a,monthlyCents:10000});
  await r.confirmSalaryPeriod(a,'2027-02-01','2027-02');assert.equal(left(await r.loadAll(),'w','2027-02-01'),21000);
  await r.cancelMonthly(a,'2027-02');assert.equal(left(await r.loadAll(),'w','2027-02-01'),18000);
  await r.removeCreated('pocket',a,'w');assert.equal((await r.loadAll()).calendarOpenings.some(x=>x.pocketId==='w'),false);
 }finally{db.close()}
});
test('projection par échéance, mois partiel, 4/5 semaines, dépense en cours, salaire et autres comptes',async()=>{
 const r=new MemoryAlfredRepository(),day='2026-12-20',a=await createTestAccount(r,'A',100000,day),b=await createTestAccount(r,'B',30000,day);
 for(const [id,f,rule,n,acct] of [['w','weekly','W5',1000,a],['y','yearly','A02-05',12000,a],['m','monthly',undefined,10000,a],['old','yearly',undefined,500,a],['b','weekly','W1',5000,b]])
  await saveEnvelope(r,acct,form(id,f,rule,n),day,true);
 await r.setSalary({accountId:a,monthlyCents:20000});const before=await r.loadAll(),f=forecastMonths(before,day,3);
 assert.equal(f.start,76500);assert.deepEqual(f.pending,['old']);assert.deepEqual(f.months.map(x=>[x.recurring,x.bridge,x.available]),[[6000,1000,80500],[16000,0,74500],[4000,0,80500]]);
 assert.deepEqual(forecastMonths(before,day,6).months.slice(0,3),f.months);assert.deepEqual(await r.loadAll(),before);
 await recordExpense(r,a,'w',200,'café',day,'now');assert.equal(forecastMonths(await r.loadAll(),day,3).start,76500);
});
test('migration SQLite v6 en place puis fermeture et relance du v7 : aucun budget historique remis à zéro',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'j4b-')),file=join(dir,'upgrade.db');let db=new DatabaseSync(file);
 try{
  for(const m of MIGRATIONS.filter(m=>m.version<=6))db.exec(m.sql);
  db.exec(`PRAGMA user_version=6;
   INSERT INTO accounts(id,name,type,currency,opening_balance_cents,opening_date,created_at,updated_at) VALUES('a','A','checking','EUR',100000,'2026-12-20','t','t');
   INSERT INTO pockets(id,name,color,account_id,budget_frequency,budget_cents,created_at,updated_at) VALUES('w','w','#abc','a','weekly',20000,'t','t');
   INSERT INTO pocket_allocations(id,pocket_id,date,amount_cents,created_at,updated_at) VALUES('f','w','2026-12-20',20000,'t','t');
   INSERT INTO transactions(id,account_id,date,amount_cents,label,source,status,created_at,updated_at) VALUES('t','a','2026-12-25',-8000,'Courses','manual','booked','t','t');
   INSERT INTO pocket_assignments VALUES ('t','w',8000);INSERT INTO salary_setup VALUES(1,'a',150000)`);
  let r=adapter(db);await r.migrate();await r.refreshCalendar('2027-01-01');let d=await r.loadAll();assert.equal(left(d,'w','2027-01-01'),12000);assert.equal(d.pockets[0].schedule,undefined);assert.equal(d.salary.monthlyCents,150000);
  await saveEnvelope(r,'a',form('w','weekly','W5'),'2027-01-01',false);await r.refreshCalendar('2027-01-08');
  const expected=await r.loadAll();db.close();db=new DatabaseSync(file);r=adapter(db);await r.migrate();await r.refreshCalendar('2027-01-08');d=await r.loadAll();assert.deepEqual(d,expected);assert.equal(d.transactions.length,1);assert.equal(left(d,'w','2027-01-08'),20000);
 }finally{db.close();rmSync(dir,{recursive:true,force:true})}
});
