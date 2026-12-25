import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {SqliteAlfredRepository} from '../src/data/sqliteRepository.ts';
import {MIGRATIONS} from '../src/data/schema.ts';
import {reservationView,createTestAccount,recordExpense} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {envelopeFigures,planMonthly} from '../src/data/monthly.ts';
import {weeklyDates,protectedFuture,annualOutlook,annualInstalment} from '../src/data/provisions.ts';
import {forecastMonths} from '../src/data/budgetTools.ts';
const form=(id,frequency,budget,calendarRule)=>({id,name:id,words:[],frequency,budget,calendarRule});
const adapter=db=>new SqliteAlfredRepository({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});
const read=(d,a,id,day)=>{const p=d.pockets.find(p=>p.id===id),v=reservationView(d,a,day);return [v.real,envelopeFigures(d,p,day).left,protectedFuture(d,p,day),v.unallocatedCents]};
const fri='2026-12-25',mon='2026-12-28';
for(const engine of ['sqlite','memoire'])test(engine+' : paie hebdomadaire, cumul séparé, chevauchement, dépenses, saut de plusieurs semaines, changement de règle et suppression',async()=>{
 const db=new DatabaseSync(':memory:'),r=engine==='sqlite'?adapter(db):new MemoryAlfredRepository();
 try{if(r.migrate)await r.migrate();
 const a=await createTestAccount(r,'A',150000,fri),b=await createTestAccount(r,'B',10000,fri);
 await r.setSalary({accountId:a,monthlyCents:100000});
 await saveEnvelope(r,a,form('Courses','weekly',20000,'W1'),fri,true);await saveEnvelope(r,b,form('Autre','weekly',5000,'W1'),fri,true);
 await recordExpense(r,a,'Courses',8000,'courses',fri,'e1'); const before=await r.loadAll();
 const e=planMonthly(before,a,fri,'2027-01','2027-01-25'),preview={...before,renewals:[e]};
 assert.deepEqual(read(preview,a,'Courses',fri),[142000,12000,80000,50000]);
 // The Jan 25 forecast provision pays Feb 1, 8, 15, 22 in January, plus Jan 25 itself due that morning.
 assert.equal(forecastMonths(preview,fri,3).months[0].recurring,180000);
 assert.deepEqual(before,await r.loadAll());await r.confirmSalaryPeriod(a,fri,'2027-01','2027-01-25');
 await r.confirmSalaryPeriod(a,fri,'2027-01','2027-01-25');let d=await r.loadAll();
 assert.deepEqual(weeklyDates(d,d.pockets.find(p=>p.id==='Courses'),fri),[mon,'2027-01-04','2027-01-11','2027-01-18']);
 assert.deepEqual(read(d,b,'Autre',fri),[10000,5000,0,5000]);assert.deepEqual(read(d,a,'Courses',fri),read(preview,a,'Courses',fri));assert.equal(d.transactions.length,1);
 await recordExpense(r,a,'Courses',15000,'dépassement',fri,'e2');assert.deepEqual(read(await r.loadAll(),a,'Courses',fri),[127000,-3000,80000,47000]);
 await r.refreshCalendar(mon);assert.deepEqual(read(await r.loadAll(),a,'Courses',mon),[127000,20000,60000,47000]);
 await r.refreshCalendar('2027-01-18');await r.refreshCalendar('2027-01-18');assert.deepEqual(read(await r.loadAll(),a,'Courses','2027-01-18'),[127000,20000,0,107000]);
 await r.confirmSalaryPeriod(a,'2027-01-22','2027-02','2027-03-01');assert.equal(read(await r.loadAll(),a,'Courses','2027-01-22')[2],100000);
 await saveEnvelope(r,a,form('Courses','weekly',10000,'W2'),'2027-01-22',false);assert.equal(read(await r.loadAll(),a,'Courses','2027-01-22')[2],50000);
 await r.removeCreated('pocket',a,'Courses');d=await r.loadAll();assert.equal(reservationView(d,a,'2027-01-22').unallocatedCents,127000);assert.equal(d.transactions.length,2);
 }finally{db.close();}
});
test('annuel : 12 parts exactement, démarrage tardif, report de date, budget utilisable à l’échéance uniquement, annulation et prévision sans double débit',async()=>{
 const db=new DatabaseSync(':memory:'),r=adapter(db);try{await r.migrate();const a=await createTestAccount(r,'A',150000,fri);
 await r.setSalary({accountId:a,monthlyCents:100000});await saveEnvelope(r,a,form('Assurance','yearly',60000,'A02-01'),fri,true);
 assert.equal(Array.from({length:12},(_,i)=>annualInstalment(60005,'2027-'+String(i+1).padStart(2,'0'))).reduce((a,b)=>a+b),60005);
 assert.deepEqual(read(await r.loadAll(),a,'Assurance',fri),[150000,0,0,150000]);
 await r.confirmSalaryPeriod(a,fri,'2027-01','2027-01-25');await r.confirmSalaryPeriod(a,fri,'2027-01','2027-01-25');
 let d=await r.loadAll();assert.deepEqual(read(d,a,'Assurance',fri),[150000,0,5000,145000]);
 assert.equal(annualOutlook(d,d.pockets[0],fri,0).shortfall,50000);
 const f=forecastMonths(d,fri,3);assert.equal(f.months[0].recurring,5000+50000+5000);assert.deepEqual(await r.loadAll(),d);
 await saveEnvelope(r,a,form('Assurance','yearly',60000,'A02-05'),fri,false);await r.confirmSalaryPeriod(a,'2027-01-25','2027-02','2027-02-25');
 await r.refreshCalendar('2027-02-05');assert.deepEqual(read(await r.loadAll(),a,'Assurance','2027-02-05'),[150000,10000,0,140000]);
 await recordExpense(r,a,'Assurance',10000,'Assurance','2027-02-05','bill');assert.deepEqual(read(await r.loadAll(),a,'Assurance','2027-02-05'),[140000,0,0,140000]);
 await r.confirmSalaryPeriod(a,'2027-02-25','2027-03','2027-03-25');assert.deepEqual(read(await r.loadAll(),a,'Assurance','2027-02-25'),[140000,0,5000,135000]);
 await r.cancelMonthly(a,'2027-03');assert.deepEqual(read(await r.loadAll(),a,'Assurance','2027-02-25'),[140000,0,0,140000]);assert.equal((await r.loadAll()).transactions.length,1);
 }finally{db.close();}
});
test('migration SQLite v7 : paie du mois déjà confirmée, dépense inchangée, pas de réinitialisation rétroactive ni de double provision annuelle héritée',async()=>{
 const db=new DatabaseSync(':memory:');try{for(const m of MIGRATIONS.filter(m=>m.version<=7))db.exec(m.sql);db.exec(`PRAGMA user_version=7;
 INSERT INTO accounts(id,name,type,currency,opening_balance_cents,opening_date,created_at,updated_at) VALUES('a','A','checking','EUR',200000,'2026-12-01','t','t');
 INSERT INTO salary_setup VALUES(1,'a',150000);`);
 const old=adapter(db);const d0={accountId:'a',month:'2027-01',day:fri,previousToday:[],pockets:[{id:'m',target:20000,rawFunding:20000}]};
 db.prepare('INSERT INTO envelope_periods VALUES(?,?,?,?)').run('a','2027-01',fri,JSON.stringify(d0));
 for(const [id,f,n,rule] of [['m','monthly',20000,null],['w','weekly',10000,'W1'],['y','yearly',60000,'A03-01']]){
 db.prepare("INSERT INTO pockets(id,name,color,account_id,budget_frequency,budget_cents,calendar_rule,calendar_since,created_at,updated_at) VALUES(?,?,'#abc','a',?,?,?,'2026-12-01','t','t')").run(id,id,f,n,rule);
 db.prepare("INSERT INTO pocket_allocations(id,pocket_id,date,amount_cents,created_at,updated_at) VALUES(?,?,'2026-12-01',?,'t','t')").run('a'+id,id,n);}
 await old.migrate();await old.migrate();await recordExpense(old,'a','m',8000,'course',fri,'historic');
 const before=await old.loadAll();assert.equal(envelopeFigures(before,before.pockets.find(x=>x.id==='m'),fri).left,12000);
 await old.confirmSalaryPeriod('a',fri,'2027-01','2027-01-25');const d=await old.loadAll();assert.equal(d.renewals.length,1);assert.deepEqual(d.transactions,before.transactions);
 assert.equal(envelopeFigures(d,d.pockets.find(x=>x.id==='m'),fri).left,12000);assert.equal(protectedFuture(d,d.pockets.find(x=>x.id==='w'),fri),40000);assert.deepEqual(read(d,'a','y',fri).slice(1,3),[60000,0]);
 }finally{db.close();}
});

test('12 paies, février bissextile et cible non divisible par douze : disponible exact, aucune écriture bancaire',async()=>{
 const r=new MemoryAlfredRepository(),start='2027-03-01',a=await createTestAccount(r,'A',100000,start);
 await r.setSalary({accountId:a,monthlyCents:10000});await saveEnvelope(r,a,form('Assurance','yearly',60005,'A02-29'),start,true);
 for(let i=0;i<12;i++){const day=new Date(Date.UTC(2027,2+i,2)).toISOString().slice(0,10);await r.confirmSalaryPeriod(a,day,day.slice(0,7));}
 let d=await r.loadAll();assert.deepEqual(read(d,a,'Assurance','2028-02-28'),[100000,0,60005,39995]);
 await r.refreshCalendar('2028-02-29');d=await r.loadAll();assert.deepEqual(read(d,a,'Assurance','2028-02-29'),[100000,60005,0,39995]);assert.equal(d.transactions.length,0);
});
