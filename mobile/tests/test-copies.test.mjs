import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {LiveRepository} from '../src/data/liveBank.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {reservationView,createTestAccount} from '../src/data/reservation.ts';
import {testCopyScenario,testCopyAmbiguous} from '../src/data/testCopies.ts';
import {toForecastInput} from '../src/data/repositories.ts';

const today='2026-12-26', key='A'.repeat(43), id='eb:'+key;
const line=(ch,cents,date,label)=>({id:ch.repeat(43),cents,date,label});
const rent=line('R',-40000,'2026-11-27','VIREMENT LOYER');
const credit=line('C',10000,'2026-12-24','VIREMENT TEST');
const zero=line('Z',0,'2026-12-24','OPÉRATION NEUTRE');
const base={key,currency:'EUR',institution:'Faux établissement',accountName:'Compte exemple',from:'2026-11-27',asOf:today,balance:100000,entries:[rent,credit,zero]};
const available=(x=base,observedAt='2026-12-26T10:00:00Z')=>({...x,balanceKind:'available',balanceType:'ITAV',observedAt});
function dbAdapter(db){return {execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}}}
async function setup(mode='available'){
 const db=new DatabaseSync(':memory:'),r=new LiveRepository(dbAdapter(db));await r.enableLive();
 await r.importStatement(mode==='available'?available():base);
 await saveEnvelope(r,id,{id:'loyer',name:'Loyer',budget:50000,frequency:'monthly',words:['LOYER']},today,true);
 return {r,db};
}
function figures(v){return [v.simulated,v.reserved,v.available]}
function actual(d){const v=reservationView(d,id,today);return [v.real,v.totalReservedCents,v.unallocatedCents]}
test('migration additive 0.4.4 : historique et solde intacts, copie persistante lors de la réouverture',async()=>{
 const {r,db}=await setup();
 const before=await r.loadAll(),watermark=await r.since(key);
 db.exec('DROP TABLE mb_test_copies'); // exact previous table set after original 0.4.4 state
 const upgrade=new LiveRepository(dbAdapter(db));await upgrade.enableLive();
 assert.deepEqual(await upgrade.loadAll(),before);assert.equal(await upgrade.since(key),watermark);
 assert.deepEqual(await upgrade.listTestCopies(),[]);
 const original=before.transactions.find(t=>t.label===rent.label);
 await upgrade.addTestCopy(original.id,today,today);
 const reopened=new LiveRepository(dbAdapter(db));await reopened.enableLive();
 const copies=await reopened.listTestCopies();assert.equal(copies.length,1);
 assert.equal(copies[0].label,rent.label);assert.equal(copies[0].amountCents,rent.cents);assert.equal(copies[0].date,today);
 assert.notEqual(copies[0].id,original.id);assert.equal(copies[0].pocketId,'loyer');
 assert.ok(!('externalId' in copies[0])&&!('payConfirmed' in copies[0])&&!('forecastOccurrenceId' in copies[0]));
 assert.deepEqual(figures(testCopyScenario(before,copies,id,today)),[60000,10000,50000]);
 assert.deepEqual(await reopened.loadAll(),before);assert.equal(await reopened.since(key),watermark);
});
test('copies multiples, débits et crédits, zéro, choix manuel, suppression, comptes séparés',async()=>{
 for(const mode of ['available','booked']){
 const {r}=await setup(mode);const other=await createTestAccount(r,'Autre exemple',20000,today);
 const before=await r.loadAll(),snapshot=toForecastInput(before);const originals=before.transactions;
 for(const [label,k] of [[rent.label,'rent1'],[rent.label,'rent2'],[credit.label,'credit'],[zero.label,'zero']]){
   await r.addTestCopy(originals.find(t=>t.label===label).id,today,today,'test-copy-'+k);
 }
 let all=await r.listTestCopies();assert.equal(all.length,4);assert.deepEqual(figures(testCopyScenario(before,all,id,today)),[30000,0,30000]);
 assert.deepEqual(figures(testCopyScenario(before,all,other,today)),[20000,0,20000]);
 await r.removeTestCopy('test-copy-rent2');all=await r.listTestCopies();
 assert.deepEqual(figures(testCopyScenario(before,all,id,today)),[70000,10000,60000]);
 await r.reassignTestCopy('test-copy-rent1',null,today);all=await r.listTestCopies();
 assert.deepEqual(figures(testCopyScenario(before,all,id,today)),[70000,50000,20000]);
 assert.equal(all.find(c=>c.id==='test-copy-rent1').automatic,false);
 await r.reassignTestCopy('test-copy-rent1','auto',today);all=await r.listTestCopies();
 assert.deepEqual(figures(testCopyScenario(before,all,id,today)),[70000,10000,60000]);
 assert.deepEqual(await r.loadAll(),before);assert.deepEqual(toForecastInput(await r.loadAll()),snapshot);
 for(const c of all)await r.removeTestCopy(c.id);
 assert.deepEqual(await r.listTestCopies(),[]);
 assert.deepEqual(await r.loadAll(),before);assert.deepEqual(actual(before),[100000,50000,50000]);
 }
});
test('copie au même jour/montant/libellé qu’une vraie opération ultérieure : aucun doublon ni rejet',async()=>{
 const {r}=await setup();const before=await r.loadAll();
 await r.addTestCopy(before.transactions.find(t=>t.label===rent.label).id,today,today,'test-copy-rent');
 const later=available({...base,balance:60000,entries:[...base.entries,line('N',rent.cents,today,rent.label)]},'2026-12-26T11:00:00Z');
 assert.equal(await r.importStatement(later),1);assert.equal(await r.importStatement(later),0);
 const d=await r.loadAll();assert.equal(d.transactions.length,4);assert.deepEqual(actual(d),[60000,10000,50000]);
 const copies=await r.listTestCopies();assert.equal(copies.length,1);
 assert.deepEqual(figures(testCopyScenario(d,copies,id,today)),[20000,0,20000]);
 await r.removeTestCopy(copies[0].id);assert.deepEqual(await r.loadAll(),d);
});
test('correspondance ambiguë, date invalide, copie interdite d’une copie et suppression de pochette propre',async()=>{
 const {r}=await setup();
 await saveEnvelope(r,id,{id:'autre',name:'Autre loyer',budget:10000,frequency:'monthly',words:['LOYER']},today,true);
 const initial=await r.loadAll(),orig=initial.transactions.find(t=>t.label===rent.label);
 for(const date of ['2026-12-32','2026-11-26','2026-12-27']) await assert.rejects(r.addTestCopy(orig.id,date,today));
 await r.addTestCopy(orig.id,today,today,'test-copy-1');
 let c=(await r.listTestCopies())[0];assert.equal(c.pocketId,null);assert.ok(testCopyAmbiguous(initial,c));
 await assert.rejects(r.addTestCopy(c.id,today,today));
 await assert.rejects(r.addTestCopy(orig.id,today,today,c.id));
 await r.reassignTestCopy(c.id,'loyer',today);assert.equal((await r.listTestCopies())[0].pocketId,'loyer');
 await r.removeCreated('pocket',id,'loyer');c=(await r.listTestCopies())[0];assert.equal(c.pocketId,null);
 assert.equal((await r.loadAll()).transactions.length,3);
});
