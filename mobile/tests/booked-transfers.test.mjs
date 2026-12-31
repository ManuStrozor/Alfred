import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {MIGRATIONS} from '../src/data/schema.ts';
import {SqliteAlfredRepository} from '../src/data/sqliteRepository.ts';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {createTestAccount,reservationView,euroPortfolio} from '../src/data/reservation.ts';
import {previewTransfer,bookTransfer,eraseTransfer} from '../src/data/bookedTransfers.ts';
import {saveGoal} from '../src/data/goals.ts';
import {saveEnvelope,reassign} from '../src/data/envelopes.ts';
import {forecastMonths} from '../src/data/budgetTools.ts';
const adapt=db=>new SqliteAlfredRepository({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});
const day='2026-12-25', t=(a,b)=>({id:'transfer1',fromAccountId:a,toAccountId:b,date:day,amountCents:15000,label:'Free'});
async function seed(r){
 const a=await createTestAccount(r,'A',100000,day),b=await createTestAccount(r,'B',40000,day),c=await createTestAccount(r,'C',10000,day);
 await r.setSalary({accountId:a,monthlyCents:200000});
 await saveEnvelope(r,a,{id:'weekly',name:'Courses',words:['Free'],frequency:'weekly',calendarRule:'W1',budget:5000},day,true);
 await saveEnvelope(r,a,{id:'annual',name:'Assurance',words:[],frequency:'yearly',calendarRule:'A06-01',budget:60000},day,true);
 await saveGoal(r,a,{id:'goal',name:'Voyage',target:100000,step:10000,saved:70000,words:['Free']},day,true);
 await r.confirmSalaryPeriod(a,day,'2027-01','2027-01-25');
 return {a,b,c};
}
for(const engine of ['sqlite','memoire'])test(engine+' : double clic, deux soldes, prévision unique et provisions inchangées ; annulation depuis la destination',async()=>{
 const db=new DatabaseSync(':memory:'),r=engine==='sqlite'?adapt(db):new MemoryAlfredRepository();
 try{if(r.migrate)await r.migrate();
 const {a,b,c}=await seed(r),tr=t(a,b),old=await r.loadAll(),p=euroPortfolio(old,day),f=forecastMonths(old,day,3);
 const preview=previewTransfer(old,tr,day);assert.equal(preview.sourceBalance,85000);assert.equal(preview.destBalance,55000);assert.ok(preview.sourceFree<0);
 await Promise.all([bookTransfer(r,tr,day),bookTransfer(r,tr,day)]);await bookTransfer(r,tr,day);
 const d=await r.loadAll(),next=euroPortfolio(d,day);assert.deepEqual({...d,transfers:old.transfers},old);assert.equal(d.transfers.length,1);
 assert.equal(p.real,next.real);assert.equal(p.reserved,next.reserved);assert.equal(p.available,next.available);
 assert.equal(reservationView(d,a,day).real,85000);assert.equal(reservationView(d,b,day).real,55000);assert.deepEqual(reservationView(d,c,day),reservationView(old,c,day));
 assert.deepEqual(forecastMonths(d,day,3).months.map(x=>x.available),f.months.map(x=>x.available-15000));
 await assert.rejects(()=>r.removeCreated('account',b,b));await assert.rejects(()=>r.removeCreated('expense',a,tr.id));await assert.rejects(()=>reassign(r,a,tr.id,'goal',day));
 for(const patch of [{amountCents:0},{amountCents:-1},{amountCents:0.1},{amountCents:Number.MAX_SAFE_INTEGER},{fromAccountId:b},{toAccountId:'absent'},{date:'2027-01-01'}])
  await assert.rejects(()=>bookTransfer(r,{...tr,id:'invalid',...patch},day));
 assert.throws(()=>previewTransfer({...d,accounts:d.accounts.map(x=>x.id===b?{...x,currency:'USD'}:x)},tr,day));
 assert.throws(()=>previewTransfer({...d,accounts:d.accounts.map(x=>x.id===b?{...x,archivedAt:day}:x)},tr,day));
 await assert.rejects(()=>bookTransfer(r,{...tr,toAccountId:c},day));await assert.rejects(()=>eraseTransfer(r,tr.id,c,day));
 assert.deepEqual(await r.loadAll(),d);await eraseTransfer(r,tr.id,b,day);assert.deepEqual(await r.loadAll(),old);
 }finally{db.close();}
});
test('base J4c v8 peuplée vers J4d v9, redémarrage avec virement puis suppression atomique',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'alfred-transfers-')),file=join(dir,'j4c.db');let db=new DatabaseSync(file);
 try{for(const m of MIGRATIONS.filter(x=>x.version<=8))db.exec(m.sql);db.exec('PRAGMA user_version=8');let r=adapt(db);
 const {a,b}=await seed(r),before=await r.loadAll();db.close();db=new DatabaseSync(file);r=adapt(db);await r.migrate();assert.equal(db.prepare('PRAGMA user_version').get().user_version,MIGRATIONS.at(-1).version);
 const migrated={...before,pockets:before.pockets.map(p=>p.budgetFrequency==='goal'?{...p,paydayFundingCents:0}:p)};assert.deepEqual(await r.loadAll(),migrated);await bookTransfer(r,t(a,b),day);db.close();db=new DatabaseSync(file);r=adapt(db);await r.migrate();const d=await r.loadAll();
 assert.equal(d.transfers.length,1);assert.equal(reservationView(d,a,day).real,85000);assert.equal(reservationView(d,b,day).real,55000);await eraseTransfer(r,'transfer1',b,day);assert.deepEqual(await r.loadAll(),migrated);
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});
