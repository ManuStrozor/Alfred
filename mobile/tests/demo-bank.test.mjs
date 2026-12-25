import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DemoBankStore} from '../src/data/demoBankStore.ts';
import {fictitiousBank} from '../src/data/fictitiousBank.ts';
import {SqliteAlfredRepository} from '../src/data/sqliteRepository.ts';
import {createTestAccount} from '../src/data/reservation.ts';
const d='2026-12-25';
const dbApi=db=>({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});
const readings=v=>[v.real,v.reserve,v.available,v.transactions.length];
test('compte dédié : réimport identique, correction locale conservée, achat ajouté une seule fois',async()=>{
 const db=new DatabaseSync(':memory:'),b=new DemoBankStore(dbApi(db));
 try{await b.prepare();await assert.rejects(b.perform('sync',d),/autorisée/);
 await b.perform('connect',d);assert.equal((await b.view()).real,null);
 assert.equal(await b.perform('sync',d),2);assert.deepEqual(readings(await b.view()),[93000,16000,77000,2]);
 assert.equal(await b.perform('sync',d),0);let v=await b.view();assert.deepEqual(readings(v),[93000,16000,77000,2]);
 const id=v.transactions.find(t=>t.label.includes('Carrefour')).id;
 await b.classify(id,false);await b.perform('sync',d);assert.deepEqual(readings(await b.view()),[93000,20000,73000,2]);
 await b.classify(id,true);
 assert.equal(await b.perform('purchase',d),1);assert.equal(await b.perform('purchase',d),0);assert.equal(await b.perform('sync','2026-12-26'),0);
 assert.deepEqual(readings(await b.view()),[91000,14000,77000,3]);assert.equal((await b.view()).meta.day,d);
 }finally{db.close()}
});
test('panne, révocation, réautorisation, relance et effacement isolés de la base manuelle',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'j5a-')),path=join(dir,'demo.db');let db=new DatabaseSync(path);const personal=new DatabaseSync(join(dir,'manuel.db'));
 try{const budget=new SqliteAlfredRepository(dbApi(personal));await budget.migrate();await createTestAccount(budget,'Personnel',120000,d);const before=await budget.loadAll();
 let b=new DemoBankStore(dbApi(db));await b.prepare();await b.perform('connect',d);await b.perform('sync',d);
 const initial=await b.view();await assert.rejects(b.perform('failure',d),/Panne simulée/);let v=await b.view();
 assert.equal(v.meta.status,'error');assert.equal(v.meta.last,initial.meta.last);assert.deepEqual(readings(v),readings(initial));
 await b.perform('revoke',d);await assert.rejects(b.perform('purchase',d));await assert.rejects(b.perform('sync',d));
 db.close();db=new DatabaseSync(path);b=new DemoBankStore(dbApi(db));await b.prepare();
 assert.equal((await b.view()).meta.status,'revoked');assert.deepEqual(readings(await b.view()),readings(initial));
 await b.perform('connect',d);assert.equal(await b.perform('sync',d),0);await b.perform('reset',d);assert.equal((await b.view()).meta,null);
 assert.equal((await b.loadAll()).accounts.length,0);assert.deepEqual(await budget.loadAll(),before);
 } finally {db.close();personal.close();rmSync(dir,{recursive:true,force:true})}
});
test('un relevé incohérent après insertion et un doublon fournisseur ne modifient pas le dernier import',async()=>{
 const db=new DatabaseSync(':memory:');let failMode='';
 const adapter={read:async(day,rev)=>{const s=await fictitiousBank.read(day,rev);if(failMode==='balance')s.balance+=1;if(failMode==='dup')s.entries.push(s.entries[0]);if(failMode==='id')s.externalAccount='other';return s}};
 const b=new DemoBankStore(dbApi(db),adapter);
 try{await b.prepare();await b.perform('connect',d);await b.perform('sync',d);const initial=await b.view();
 for(const fail of ['balance','dup','id']){failMode=fail;await assert.rejects(b.perform('purchase',d));const v=await b.view();assert.deepEqual(readings(v),readings(initial));assert.deepEqual(v.transactions,initial.transactions);assert.equal(v.meta.last,initial.meta.last);assert.equal(v.meta.revision,1);}
 failMode='';assert.equal(await b.perform('purchase',d),1);
 }finally{db.close()}
});
test('J5b : expiration page 2 après un achat en page 1, reprise atomique après réautorisation, sans doublon',async()=>{
 for(const prior of [1,2]){
  const db=new DatabaseSync(':memory:');try{
   let b=new DemoBankStore(dbApi(db));await b.prepare();await b.perform('connect',d);await b.perform('sync',d);
   if(prior===2)await b.perform('purchase',d);
   const before=await b.view();
   await assert.rejects(b.perform('expire',d),/expirée à la page 2/);
   b=new DemoBankStore(dbApi(db));await b.prepare();
   let v=await b.view();assert.equal(v.meta.status,'expired');assert.equal(v.meta.pending,prior+1);
   assert.equal(v.meta.revision,before.meta.revision);assert.equal(v.meta.last,before.meta.last);assert.deepEqual(v.transactions,before.transactions);assert.deepEqual(readings(v),readings(before));
   for(const action of ['sync','purchase','expire'])await assert.rejects(b.perform(action,d),/autorisée/);
   await b.perform('connect',d);assert.deepEqual(readings(await b.view()),readings(before));
   assert.equal(await b.perform('sync',d),1);v=await b.view();assert.equal(v.meta.pending,null);
   assert.deepEqual(readings(v),[before.real-2000,before.reserve-2000,before.available,before.transactions.length+1]);
   assert.equal(await b.perform('sync',d),0);assert.deepEqual((await b.view()).transactions,v.transactions);
  }finally{db.close()}
 }
});
test('migration SQLite de J5a sans effacer le dernier relevé',async()=>{
 const db=new DatabaseSync(':memory:');try{const b=new DemoBankStore(dbApi(db));await b.prepare();await b.perform('connect',d);await b.perform('sync',d);
 const before=await b.view();db.exec('ALTER TABLE demo_snapshot DROP COLUMN pending_revision');await b.prepare();assert.deepEqual(await b.view(),before);
 }finally{db.close()}
});
