import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';
import {LiveRepository} from '../src/data/liveBank.ts';import {saveEnvelope,reassign} from '../src/data/envelopes.ts';import {reservationView,createTestAccount} from '../src/data/reservation.ts';
const day='2026-12-25',key='A'.repeat(43), id='eb:'+key,e=(cents,date=day)=>({id:'B'.repeat(43),date,label:'CARREFOUR',cents});
const s={key,currency:'EUR',institution:'Établissement de test',accountName:'Compte exemple',from:'2026-12-01',asOf:day,balance:100000,entries:[]};
async function setup(){const db=new DatabaseSync(':memory:');const r=new LiveRepository({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});await r.enableLive();return r;}
test('solde, débit, règle pochette, double lecture : aucun double comptage; autre compte intact',async()=>{const r=await setup();const manual=await createTestAccount(r,'Manuel',72000,day);await r.importStatement(s);await saveEnvelope(r,id,{id:'courses',name:'Courses',budget:20000,frequency:'once',words:['Carrefour']},day,true);const after={...s,balance:96000,entries:[e(-4000)]};assert.equal(await r.importStatement(after),1);assert.equal(await r.importStatement(after),0);let d=await r.loadAll();let v=reservationView(d,id,day);assert.deepEqual([v.real,v.totalReservedCents,v.unallocatedCents],[96000,16000,80000]);assert.equal(reservationView(d,manual,day).real,72000);await reassign(r,id,d.transactions[0].id,null,day);await r.importStatement(after);assert.equal(reservationView(await r.loadAll(),id,day).totalReservedCents,20000);});
test('refus atomique si référence absente/collision, solde contradictoire, jour antérieur ou intervalle manquant',async()=>{const r=await setup();await r.importStatement({...s,entries:[e(-1000)]});const before=await r.loadAll();for(const bad of [{...s,entries:[]},{...s,entries:[e(-1000),e(-1000)]},{...s,entries:[e(-1000)],balance:99999},{...s,from:'2026-12-28',asOf:'2026-12-29',entries:[]},{...s,entries:[e(-1000,'2026-12-24')]},{...s,currency:'DKK'}])await assert.rejects(r.importStatement(bad));assert.deepEqual(await r.loadAll(),before);});
const avail=(balance,entries=[],observedAt='2026-12-25T10:00:00.000Z',overrides={})=>({...s,balance,entries,balanceKind:'available',balanceType:'ITAV',observedAt,...overrides});
test('disponible bancaire, pending puis BOOK : une seule ligne et une seule affectation de pochette, sans débiter le dernier instantané',async()=>{
 const r=await setup();const manual=await createTestAccount(r,'Manuel',72000,day);
 await r.importStatement(avail(100000));await saveEnvelope(r,id,{id:'courses',name:'Courses',budget:20000,frequency:'once',words:['Carrefour']},day,true);
 const view=async()=>{const d=await r.loadAll(),v=reservationView(d,id,day);return [v.real,v.totalReservedCents,v.unallocatedCents,d.transactions.filter(x=>x.accountId===id).length];};
 assert.deepEqual(await view(),[100000,20000,80000,0]);
 await r.importStatement(avail(95000,[],'2026-12-25T11:00:00.000Z'));assert.deepEqual(await view(),[95000,20000,75000,0]); // pending already reflected, pocket not fabricated
 const booked=avail(95000,[e(-5000)],'2026-12-25T12:00:00.000Z');assert.equal(await r.importStatement(booked),1);assert.deepEqual(await view(),[95000,15000,80000,1]);
 assert.equal(await r.importStatement(booked),0);assert.deepEqual(await view(),[95000,15000,80000,1]);
 const d=await r.loadAll();assert.equal(reservationView(d,manual,day).real,72000);assert.equal(d.accounts.find(x=>x.id===id).openingBalanceCents,0);assert.equal(d.bankBalanceReferences[id].amountCents,95000);
 await reassign(r,id,d.transactions[0].id,null,day);assert.deepEqual(await view(),[95000,20000,75000,1]);
});
test('instantané disponible zéro et négatif, protection des relevés incomplets, périmés et types non conformes',async()=>{
 const r=await setup();await r.importStatement(avail(0));assert.equal(reservationView(await r.loadAll(),id,day).real,0);
 await r.importStatement(avail(-500,[e(-500)],'2026-12-25T11:00:00.000Z'));const before=await r.loadAll();assert.equal(reservationView(before,id,day).real,-500);
 for(const bad of [avail(-1100,[],'2026-12-25T12:00:00.000Z'),avail(-1100,[e(-500)],'2026-12-25T09:00:00.000Z'),avail(-1100,[e(-500)],'2026-12-25T11:00:00.000Z'),avail(-1100,[e(-500)],'2026-12-25T12:00:00.000Z',{balanceType:'ITBD'}),{...s,balance:200,entries:[e(-500)]},avail(-500,[e(-500),e(-500)],'2026-12-25T12:00:00.000Z')])await assert.rejects(r.importStatement(bad));
 assert.deepEqual(await r.loadAll(),before);
});
test('pas de débit manuel sur l’instantané, compte manuel et historique booked restent autonomes, migration additive',async()=>{
 const r=await setup();const manual=await createTestAccount(r,'Autre',10000,day);await r.importStatement({...s,entries:[e(-1000)]});
 const stable=await r.loadAll();assert.equal(reservationView(stable,id,day).real,100000);assert.equal(stable.bankBalanceReferences,undefined);
 await r.importStatement(avail(99000,[e(-1000)]));const d=await r.loadAll();assert.equal(reservationView(d,id,day).real,99000);assert.equal(d.transactions.length,1);
 await assert.rejects(r.addTransaction({id:'m',accountId:id,label:'local',date:day,amountCents:-100,source:'manual',status:'booked',pocketAssignments:[]}),/synchronisé/);
 await assert.rejects(r.addTransfer({id:'t',fromAccountId:id,toAccountId:manual,label:'local',date:day,amountCents:100}),/synchronisé/);
 assert.deepEqual(await r.loadAll(),d);
});
