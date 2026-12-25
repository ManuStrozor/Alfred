import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SqliteAlfredRepository } from '../src/data/sqliteRepository.ts';
import { euroPortfolio, setReservation, createTestAccount, createTestPocket, recordExpense } from '../src/data/reservation.ts';
const day='2026-12-24';
for(const assigned of [true,false]) test('J3a SQLite : dépense '+(assigned?'affectée':'libre')+', idempotence et persistance',async()=>{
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

   const args=[a,assigned?p:null,8000,'Courses',day,'expense-test'];
   await assert.rejects(recordExpense(r,a,q,8000,'Courses',day,'bad'));
   await assert.rejects(recordExpense(r,a,p,0,'Courses',day,'bad'));
   await recordExpense(r,...args);await recordExpense(r,...args);
   await assert.rejects(recordExpense(r,a,p,9000,'Modifiée',day,'expense-test'));
   db.close();r=await open();
   const d=await r.loadAll(),g=euroPortfolio(d,day),v=id=>{const x=g.rows.find(k=>k.account.id===id).view;return [x.real,x.totalReservedCents,x.unallocatedCents]};
   assert.deepEqual(v(a),assigned?[92000,12000,80000]:[92000,20000,72000]);assert.deepEqual(v(b),[40000,10000,30000]);
   assert.deepEqual([g.real,g.reserved,g.available],assigned?[132000,22000,110000]:[132000,30000,102000]);
   assert.equal(d.transactions.length,1);assert.equal(d.allocations.length,2);assert.equal(d.transfers.length,0);
   assert.deepEqual(d.transactions[0].pocketAssignments,assigned?[{pocketId:p,amountCents:8000}]:[]);
 } finally {db?.close();rmSync(dir,{recursive:true,force:true});}
});
