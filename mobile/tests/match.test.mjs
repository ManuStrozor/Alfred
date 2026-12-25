import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SqliteAlfredRepository } from '../src/data/sqliteRepository.ts';
import { euroPortfolio, setReservation, createTestAccount, createTestPocket, recordExpense } from '../src/data/reservation.ts';
const day='2026-12-24';
import {planCharge,matchCharge,charges} from '../src/data/reconciliation.ts';
import {buildMonthlyForecast} from '../src/domain/forecast.ts';
test('J3b SQLite : prévu, payé, rapproché une seule fois ; persistance et annulation',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'alfred-j2-')); let db;
 async function open(){
   db=new DatabaseSync(join(dir,'portfolio.db'));
   const r=new SqliteAlfredRepository({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),
     withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});
   await r.migrate(); return r;
 }
 try {
   let r=await open();
   const a='j1-account', p='j1-pocket';
   await r.addAccount({id:a,name:'A',currency:'EUR',type:'checking',openingBalanceCents:100000,openingDate:day,pinned:true,savingsRules:[]});
   await r.addPocket({id:p,name:'Réserve',color:'#146047',accountId:a});
   await setReservation(r,a,p,20000,day);
   const b=await createTestAccount(r,'B',40000,day);
   await createTestPocket(r,b,'Réserve');
   const q=(await r.loadAll()).pockets.find(k=>k.accountId===b).id;
   await setReservation(r,b,q,10000,day);


   const totals=async()=>{const d=await r.loadAll();return euroPortfolio(d,day).rows.map(x=>[x.view.real,x.view.totalReservedCents,x.view.unallocatedCents]);};
   await planCharge(r,a,'Courses',8000,day,'plan');await planCharge(r,a,'Courses',8000,day,'plan');
   assert.deepEqual(await totals(),[[100000,20000,80000],[40000,10000,30000]]);
   await recordExpense(r,a,p,8000,'Supermarché',day,'debit');
   const expected=[[92000,12000,80000],[40000,10000,30000]];
   assert.deepEqual(await totals(),expected);
   await assert.rejects(matchCharge(r,b,'plan','debit'));
   const projected=async()=>buildMonthlyForecast(await r.loadAll(),'2026-12',1)[0].balancesCents[a];
   assert.equal(await projected(),84000);
   await matchCharge(r,a,'plan','debit');await matchCharge(r,a,'plan','debit');
   db.close();r=await open();
   assert.deepEqual(await totals(),expected);
   const d=await r.loadAll();
   assert.equal(charges(d,a)[0].paid.id,'debit');assert.equal(d.transactions.length,1);assert.equal(d.recurring.length,1);
   assert.equal(d.allocations.length,2);assert.equal(d.transfers.length,0);assert.equal(await projected(),92000);
   await planCharge(r,a,'Autre',8000,day,'plan2');await assert.rejects(matchCharge(r,a,'plan2','debit'));
   await matchCharge(r,a,'plan','debit',true);assert.equal(charges(await r.loadAll(),a).every(x=>!x.paid),true);
   assert.deepEqual(await totals(),expected);
 } finally {db?.close();rmSync(dir,{recursive:true,force:true});}
});
