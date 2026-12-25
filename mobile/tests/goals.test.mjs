import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {MIGRATIONS} from '../src/data/schema.ts';
import {SqliteAlfredRepository} from '../src/data/sqliteRepository.ts';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {createTestAccount,reservationView,euroPortfolio,recordExpense} from '../src/data/reservation.ts';
import {saveEnvelope,recordMatched,reassign} from '../src/data/envelopes.ts';
import {saveGoal,goalProgress} from '../src/data/goals.ts';
import {forecastMonths} from '../src/data/budgetTools.ts';
const adapt=db=>new SqliteAlfredRepository({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});
const day='2026-12-25',form={id:'g',name:'Vacances',target:120000,step:15000,saved:0,words:['voyage']};
const vals=(d,a,at=day)=>{const v=reservationView(d,a,at);return [v.real,v.totalReservedCents,v.unallocatedCents]};
const g=(d,at=day)=>goalProgress(d,d.pockets.find(p=>p.id==='g'),at);
for(const engine of ['sqlite','memoire'])test(engine+' : objectif progressif du seul compte de paie ; confirmation, correction de dépense et annulation indépendantes du solde bancaire',async()=>{
 const db=new DatabaseSync(':memory:'),r=engine==='sqlite'?adapt(db):new MemoryAlfredRepository();
 try{if(r.migrate)await r.migrate();
 const a=await createTestAccount(r,'A',100000,day),b=await createTestAccount(r,'B',10000,day);await r.setSalary({accountId:a,monthlyCents:100000});
 await saveGoal(r,a,form,day,true);await assert.rejects(()=>saveGoal(r,b,{...form,id:'b'},day,true));await saveGoal(r,b,{...form,id:'b',step:0,saved:15000},day,true);
 let d=await r.loadAll();assert.deepEqual(vals(d,b),[10000,15000,-5000]);assert.deepEqual(vals(d,a),[100000,0,100000]);assert.equal(g(d).periods,8);assert.equal(g(d).estimate,null);
 let f=forecastMonths(d,day,3);assert.deepEqual(f.months.map(x=>x.available),[185000,270000,355000]);assert.deepEqual(await r.loadAll(),d);
 await r.confirmSalaryPeriod(a,day,'2027-01','2027-01-25');await r.confirmSalaryPeriod(a,day,'2027-01','2027-01-25');d=await r.loadAll();
 assert.deepEqual(vals(d,a),[100000,15000,85000]);assert.equal(g(d).estimate,'2027-07-25');assert.equal(g(d).periods,7);assert.equal(d.transactions.length,0);
 await saveGoal(r,a,{...form,saved:20000},day,false);await saveGoal(r,a,{...form,saved:10000},day,false);await saveGoal(r,a,{...form,saved:10000},day,false);
 await recordMatched(r,a,'Voyage SNCF','',2000,day,'t','auto');await recordMatched(r,a,'Voyage SNCF','',2000,day,'t','auto');
 d=await r.loadAll();assert.deepEqual(vals(d,a),[98000,8000,90000]);assert.equal(d.transactions.length,1);
 await reassign(r,a,'t',null,day);assert.deepEqual(vals(await r.loadAll(),a),[98000,10000,88000]);await reassign(r,a,'t','g',day);await r.removeCreated('expense',a,'t');
 assert.deepEqual(vals(await r.loadAll(),a),[100000,10000,90000]);await saveGoal(r,a,{...form,saved:118000},day,false);
 f=forecastMonths(await r.loadAll(),day,3);assert.deepEqual(f.months.map(x=>x.savings),[2000,0,0]);
 await r.confirmSalaryPeriod(a,'2027-01-25','2027-02','2027-02-25');await r.confirmSalaryPeriod(a,'2027-02-25','2027-03','2027-03-25');
 d=await r.loadAll();assert.deepEqual(vals(d,a,'2027-02-25'),[100000,120000,-20000]);assert.equal(g(d,'2027-02-25').periods,0);
 await r.cancelMonthly(a,'2027-03');await r.cancelMonthly(a,'2027-02');assert.equal(g(await r.loadAll(),'2027-02-25').saved,118000);
 await recordExpense(r,a,'g',125000,'Voyage',day,'t2');assert.deepEqual(vals(await r.loadAll(),a),[-25000,0,-25000]);
 await r.removeCreated('pocket',a,'g');d=await r.loadAll();assert.equal(d.transactions.length,1);assert.deepEqual(vals(d,b),[10000,15000,-5000]);
 }finally{db.close();}
});
test('migration/reprise de la base J4b v8 : cibles historiques intactes, pas de requalification ni d’alimentation rétroactive; une nouvelle réserve survit à la réouverture',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'alfred-goal-')),file=join(dir,'test.db');let db=new DatabaseSync(file);
 try{for(const m of MIGRATIONS.filter(x=>x.version<=8))db.exec(m.sql);db.exec('PRAGMA user_version=8');let r=adapt(db);
 const a=await createTestAccount(r,'A',100000,day);await r.setSalary({accountId:a,monthlyCents:100000});await saveEnvelope(r,a,{id:'weekly',name:'Courses',words:['marché'],frequency:'weekly',calendarRule:'W1',budget:1000},day,true);
 await saveEnvelope(r,a,{id:'annual',name:'Assurance',words:[],frequency:'yearly',calendarRule:'A06-01',budget:60000},day,true);await r.confirmSalaryPeriod(a,day,'2027-01','2027-01-25');db.exec("update pockets set target_cents=90000 where id='weekly'");
 const before=await r.loadAll(),v=vals(before,a);db.close();db=new DatabaseSync(file);r=adapt(db);await r.migrate();const after=await r.loadAll();assert.deepEqual(after,before);assert.deepEqual(vals(after,a),v);
 await saveGoal(r,a,{...form,saved:7500},day,true);await r.confirmSalaryPeriod(a,day,'2027-01','2027-01-25');const snapshot=await r.loadAll();assert.equal(g(snapshot).saved,7500);db.close();
 db=new DatabaseSync(file);r=adapt(db);await r.migrate();assert.deepEqual(await r.loadAll(),snapshot);assert.equal(euroPortfolio(snapshot,day).real,100000);
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});

test('une annulation après dépense ne crée pas de dette fictive sur la paie suivante',async()=>{
 const r=new MemoryAlfredRepository(),a=await createTestAccount(r,'A',100000,day);
 await r.setSalary({accountId:a,monthlyCents:10000});await saveGoal(r,a,form,day,true);
 await r.confirmSalaryPeriod(a,day,'2026-12','2027-01-25');await recordExpense(r,a,'g',2000,'billet',day,'billet');
 await r.cancelMonthly(a,'2026-12');assert.deepEqual(vals(await r.loadAll(),a),[98000,0,98000]);
 await r.confirmSalaryPeriod(a,'2027-01-25','2027-01','2027-02-25');assert.deepEqual(vals(await r.loadAll(),a,'2027-01-25'),[98000,15000,83000]);
});
