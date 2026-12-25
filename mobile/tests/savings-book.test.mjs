import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {SqliteAlfredRepository} from '../src/data/sqliteRepository.ts';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {createTestAccount,euroPortfolio} from '../src/data/reservation.ts';
import {bookTransfer} from '../src/data/bookedTransfers.ts';
import {createBook,saveBookRate,bookOutlook} from '../src/data/savingsBook.ts';
const adapt=db=>new SqliteAlfredRepository({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});
const day='2026-12-25';
for(const backend of ['sqlite','memoire'])test(backend+' : taux datés, simulation sans écritures, suppression sans effet sur les soldes',async()=>{
 const db=new DatabaseSync(':memory:'),r=backend==='sqlite'?adapt(db):new MemoryAlfredRepository();try{
 if(r.migrate)await r.migrate();
 const a=await createTestAccount(r,'Courant',30000,day),id=await createBook(r,'Livret test',100000,day,200),before=await r.loadAll();
 const view=d=>bookOutlook(d,d.accounts.find(x=>x.id===id),day,10000);
 assert.deepEqual(view(before),{year:2026,next:2027,real:100000,annualInterest:0,paid:120000,interest:3200,projected:223200});
 assert.deepEqual(await r.loadAll(),before);await saveBookRate(r,id,'2027-07-01',400);
 let d=await r.loadAll();assert.equal(view(d).interest,5100); // last half: 12*1000 + 10800 monthly deposit-quincenas = 22800 at extra 2%/24 = 19
 await saveBookRate(r,id,'2027-07-01',300);assert.equal(view(await r.loadAll()).interest,4150);
 await saveBookRate(r,id,'2027-07-01',null);assert.equal(view(await r.loadAll()).interest,3200);
 for(const [from,bps] of [['2027-02-31',100],['2027-01-03',100],['2025-01-01',200],['2027-01-01',-1],['2027-01-01',10001],['2027-01-01',1.5]])await assert.rejects(()=>saveBookRate(r,id,from,bps));
 await assert.rejects(()=>saveBookRate(r,a,'2027-01-01',200));
 for(const [v,rate] of [[-1,200],[123,NaN],[123,10001]])await assert.rejects(()=>createBook(r,'invalid',v,day,rate));
 d=await r.loadAll();assert.deepEqual(d,before);assert.equal(euroPortfolio(d,day).real,130000);
 await r.removeCreated('account',id,id);assert.deepEqual((await r.loadAll()).accounts.map(a=>a.id),[a]);
 }finally{db.close();}
});
test('date de valeur : versement le 15 vs le 16 ; retrait le 31/12 ; solde réel inchangé par les intérêts',async()=>{
 const r=new MemoryAlfredRepository(),start='2026-01-01';
 const a=await createTestAccount(r,'Courant',100000,start),b=await createBook(r,'Livret',100000,start,240); 
 for(const [id,date,amount,from,to] of [['t1','2026-12-15',10000,a,b],['t2','2026-12-16',20000,a,b],['t3','2026-12-31',5000,b,a]]){
 await bookTransfer(r,{id,date,label:id,amountCents:amount,fromAccountId:from,toAccountId:to},date);}
 const d=await r.loadAll(),book=d.accounts.find(x=>x.id===b),v=bookOutlook(d,book,'2026-12-31',0);
 assert.equal(v.annualInterest,2405);assert.equal(v.real,125000);assert.equal(v.interest,3000);assert.equal(v.projected,128000);assert.equal(euroPortfolio(d,'2026-12-31').real,200000);
});
test('mise à jour depuis la base v9 J4d et relance : conserve comptes, virements et taux',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'j4e-')),path=join(dir,'test.db');let db=new DatabaseSync(path);
 try{let r=adapt(db);await r.migrate();const ca=await createTestAccount(r,'Courant',25000,day);
 const before=await r.loadAll();db.close();db=new DatabaseSync(path);r=adapt(db);await r.migrate();assert.deepEqual(await r.loadAll(),before);
 const id=await createBook(r,'Livret',100000,day,200);await bookTransfer(r,{id:'tr',date:day,label:'Versement noté',amountCents:10000,fromAccountId:ca,toAccountId:id},day);
 await saveBookRate(r,id,'2027-01-16',300);const saved=await r.loadAll();db.close();db=new DatabaseSync(path);r=adapt(db);await r.migrate();assert.deepEqual(await r.loadAll(),saved);
 assert.equal(euroPortfolio(saved,day).real,125000);assert.equal(bookOutlook(saved,saved.accounts.find(x=>x.id===id),day,0).real,110000);
 }finally{db.close();rmSync(dir,{recursive:true,force:true})}
});
