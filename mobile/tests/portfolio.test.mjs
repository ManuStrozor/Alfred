import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SqliteAlfredRepository } from '../src/data/sqliteRepository.ts';
import { euroPortfolio, setReservation, createTestAccount, createTestPocket } from '../src/data/reservation.ts';
const day='2026-12-24';
test('J2 SQLite : ancienne réserve J1, homonymes, isolation des comptes, dépassement et reprise', async()=>{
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
   async function check(br,ba,rt,at){
     const d=await r.loadAll(),g=euroPortfolio(d,day),av=g.rows.find(x=>x.account.id===a).view,bv=g.rows.find(x=>x.account.id===b).view;
     assert.deepEqual([av.real,av.totalReservedCents,av.unallocatedCents],[100000,20000,80000]);
     assert.deepEqual([bv.real,bv.totalReservedCents,bv.unallocatedCents],[40000,br,ba]);
     assert.deepEqual([g.real,g.reserved,g.available],[140000,rt,at]);assert.equal(d.transactions.length+d.transfers.length,0);
   }
   await check(10000,30000,30000,110000);
   await assert.rejects(setReservation(r,a,q,0,day));await check(10000,30000,30000,110000);
   db.close();r=await open();await check(10000,30000,30000,110000);
   await setReservation(r,b,q,50000,day);await check(50000,-10000,70000,70000);
   // Une ancienne réserve sans compte est attribuée au principal, une seule fois.
   await r.addPocket({id:'old',name:'Ancienne',color:'#146047'});await setReservation(r,a,'old',1000,day);
   const d=await r.loadAll();
   // Les archives et les devises hors périmètre ne doivent jamais gonfler le total EUR.
   d.accounts.push({...d.accounts[0],id:'usd',currency:'USD'},{...d.accounts[0],id:'archive',archivedAt:day});
   const g=euroPortfolio(d,day);assert.equal(g.rows.length,2);assert.deepEqual([g.real,g.reserved,g.available],[140000,71000,69000]);
 } finally {db?.close();rmSync(dir,{recursive:true,force:true});}
});
