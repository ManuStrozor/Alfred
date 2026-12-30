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

const zero=(char='Z',cents=0)=>({id:char.repeat(43),date:day,label:'CARREFOUR',cents});
test('opérations bancaires neutres BOOK, débit et crédit : import, relecture SQLite, doublons et budget inchangé',async()=>{
 for(const mode of ['available','booked']){
  const r=await setup();const manual=await createTestAccount(r,'Manuel',72000,day);
  const statement=(balance,entries=[],observedAt='2026-12-25T10:00:00.000Z')=>mode==='available'?avail(balance,entries,observedAt):{...s,balance,entries};
  await r.importStatement(statement(100000));
  await saveEnvelope(r,id,{id:'courses',name:'Courses',budget:20000,frequency:'once',words:['Carrefour']},day,true);
  // Zéro pending absent du relevé BOOK. Sa confirmation, débit et crédit à 0, ne touchent pas la poche.
  const neutral=[zero(),zero('Y',-0)];
  assert.equal(await r.importStatement(statement(100000,neutral,'2026-12-25T11:00:00.000Z')),2);
  let d=await r.loadAll();let v=reservationView(d,id,day);
  assert.deepEqual([v.real,v.totalReservedCents,v.unallocatedCents],[100000,20000,80000]);
  assert.equal(d.transactions.length,2);
  assert.ok(d.transactions.every(t=>t.amountCents===0&&t.source==='bank'&&t.pocketAssignments.length===0&&!t.payConfirmed&&!t.forecastOccurrenceId));
  const later=statement(98000,[...neutral,e(-4000),{...zero('C',2000),label:'Opération bancaire'}],'2026-12-25T12:00:00.000Z');
  assert.equal(await r.importStatement(later),2);assert.equal(await r.importStatement(later),0);
  d=await r.loadAll();v=reservationView(d,id,day);
  assert.deepEqual([v.real,v.totalReservedCents,v.unallocatedCents,d.transactions.length],[98000,16000,82000,4]);
  assert.equal(reservationView(d,manual,day).real,72000);
  for(const bad of [
   {...later,entries:[...later.entries,zero('Q',0.001)]},
   {...later,entries:[...later.entries,zero('Q',NaN)]},
   {...later,entries:[...later.entries,zero('Q','0')]},
   {...later,entries:[...later.entries,{...zero('Q'),date:'2026-12-32'}]},
   {...later,entries:[...later.entries,{...zero('Q'),id:''}]},
   {...later,entries:[...later.entries,zero()]},
   {...later,entries:later.entries.filter(t=>t.id!==neutral[0].id)},
  ])await assert.rejects(r.importStatement(bad));
  await assert.rejects(r.addTransaction({id:'m0',accountId:manual,label:'saisie',date:day,amountCents:0,source:'manual',status:'booked',pocketAssignments:[]}),/0 centime/);
  const tx=d.transactions.find(t=>t.amountCents===0);
  for(const invalid of [{...tx,externalId:undefined},{...tx,status:'pending'},{...tx,payConfirmed:true},{...tx,forecastOccurrenceId:'prevue'},{...tx,pocketAssignments:[{pocketId:'courses',amountCents:0}]}])await assert.rejects(r.updateTransaction(invalid),/0 centime/);
  assert.deepEqual(await r.loadAll(),d);
 }
});
test('un relevé initial avec ligne neutre et 3 000 références distinctes est lisible; limites et intégrité conservées',async()=>{
 const r=await setup(); const rows=Array.from({length:3000},(_,i)=>({...zero(),id:String(i).padStart(43,'X'),label:i===0?'':('L'.repeat(130)),cents:i===1?-100:i===2?100:0}));
 const x=avail(100000,rows);
 assert.equal(await r.importStatement(x),3000);
 const d=await r.loadAll();assert.equal(d.transactions.length,3000);assert.equal(reservationView(d,id,day).real,100000);
 assert.equal(await r.importStatement(x),0);
 await assert.rejects(r.importStatement({...x,entries:[...rows,zero()]}));
 assert.deepEqual(await r.loadAll(),d);
});
test('élargissement historique 90 jours: anciens débits sans provision ni changement du solde disponible/comptabilisé, et déduplication',async()=>{
 for(const mode of ['available','booked']){
  const r=await setup();
  const statement=(entries,extra={})=>mode==='available'?avail(100000,entries,'2026-12-25T10:00:00Z',extra):{...s,entries,...extra};
  await r.importStatement(statement([]));
  await saveEnvelope(r,id,{id:'courses',name:'Courses',budget:20000,frequency:'once',words:['Carrefour']},day,true);
  const old={...e(-4000,'2026-10-01'),id:'Q'.repeat(43)};
  const expanded=statement([old],{from:'2026-09-27',...(mode==='available'?{observedAt:'2026-12-25T11:00:00Z'}:{})});
  assert.equal(await r.importStatement(expanded),1);
  let d=await r.loadAll(),v=reservationView(d,id,day);
  assert.deepEqual([v.real,v.totalReservedCents,v.unallocatedCents],[100000,20000,80000]);
  assert.equal(d.accounts.find(a=>a.id===id).openingDate,'2026-12-01');
  assert.equal(d.transactions[0].pocketAssignments.length,0);
  await assert.rejects(reassign(r,id,d.transactions[0].id,'courses',day),/historique/i);
  assert.equal(await r.importStatement(expanded),0);
  await assert.rejects(r.importStatement({...expanded,entries:[]}),/manque/);
  assert.deepEqual(await r.loadAll(),d);
 }
});
test('historique personnalisé sans solde: 3 ans, isolement des budgets, recouvrement, déduplication et promotion',async()=>{
 for(const mode of ['available','booked']){
  const r=await setup();
  const statement=(balance,entries=[],observedAt='2026-12-25T10:00:00Z')=>mode==='available'?avail(balance,entries,observedAt):{...s,balance,entries};
  const old={...e(-4000,'2023-12-01'),id:'Q'.repeat(43)};
  const recent={...e(-1000,day),id:'R'.repeat(43)};
  const actual={...e(-2000,day),id:'S'.repeat(43)};
  await r.importStatement(statement(100000,[actual]));
  await saveEnvelope(r,id,{id:'courses',name:'Courses',budget:20000,frequency:'once',words:['Carrefour']},day,true);
  const oldState=await r.loadAll(),oldReference=oldState.bankBalanceReferences,oldSince=await r.since(key);
  const history={historyOnly:true,key,currency:'EUR',institution:s.institution,accountName:s.accountName,from:'2023-12-01',to:day,metadataVersion:1,entries:[old,recent,actual]};
  assert.equal(await r.importHistorical(history),2);
  let d=await r.loadAll(),v=reservationView(d,id,day);
  assert.deepEqual([v.real,v.totalReservedCents,v.unallocatedCents],[100000,20000,80000]);
  assert.deepEqual(d.bankBalanceReferences,oldReference);assert.equal(await r.since(key),oldSince);
  assert.equal(d.transactions.length,3);assert.equal(d.bankHistoryOnlyIds.length,2);
  assert.ok(d.transactions.find(t=>t.externalId===old.id));assert.equal(await r.importHistorical(history),0);
  await assert.rejects(reassign(r,id,d.transactions.find(t=>t.externalId===recent.id).id,'courses',day),/historique/i);
  const before=await r.loadAll();
  for(const bad of [{...history,balance:123},{...history,to:'2023-12-01'},{...history,entries:[old,{...actual,cents:-1}]},{...history,entries:[old,old]}])await assert.rejects(r.importHistorical(bad));
  assert.deepEqual(await r.loadAll(),before);
  // Current sync confirms only the overlapping recent posting. One accounting effect, old read remains historical.
  await r.importStatement(statement(99000,[actual,recent],'2026-12-25T11:00:00Z'));
  d=await r.loadAll();v=reservationView(d,id,day);
  assert.equal(d.transactions.length,3);assert.deepEqual(d.bankHistoryOnlyIds,[d.transactions.find(t=>t.externalId===old.id).id]);
  assert.deepEqual([v.real,v.totalReservedCents,v.unallocatedCents],[99000,19000,80000]);
  await r.importStatement(statement(99000,[actual,recent],'2026-12-25T11:00:00Z'));
  assert.deepEqual(await r.loadAll(),d);
 }
});
test('historique sans compte initial refusé et filtre/restauration sans toucher solde',async()=>{
 const r=await setup(),old={...e(-4000,'2024-02-01'),id:'Q'.repeat(43),label:'To EUR'};
 const history={historyOnly:true,key,currency:'EUR',institution:s.institution,accountName:s.accountName,from:'2024-01-01',to:'2024-02-28',metadataVersion:1,entries:[old]};
 await assert.rejects(r.importHistorical(history),/Synchronise/);
 await r.importStatement(avail(100000));await r.importHistorical(history);
 let d=await r.loadAll(),t=d.transactions[0];
 await r.markCustomMovement(t.id,true);d=await r.loadAll();assert.equal(d.transactions.length,0);assert.equal(d.bankInternalMovements.length,1);assert.equal(reservationView(d,id,day).real,100000);
 await r.markCustomMovement(t.id,false);d=await r.loadAll();assert.equal(d.transactions.length,1);assert.equal(d.bankHistoryOnlyIds.length,1);assert.equal(reservationView(d,id,day).real,100000);
});
test('migration historique seule 0.4.8 additive conserve données et références existantes',async()=>{
 const db=new DatabaseSync(':memory:'),adapter={execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}};
 const r=new LiveRepository(adapter);await r.enableLive();
 await r.importStatement(avail(98000,[e(-2000)]));const previous=await r.loadAll(),since=await r.since(key);
 db.exec('DROP TABLE mb_history_only');
 const migrated=new LiveRepository(adapter);await migrated.enableLive();
 assert.deepEqual(await migrated.loadAll(),previous);assert.equal(await migrated.since(key),since);
});

test('incomplete independent OTHR snapshots: 0 then 300 exactly, stable prior rows retained, no double deduction or watermark advance',async()=>{
 const r=await setup(),gap={missing:2,ambiguous:0,withheld:3};
 const other=(balance,entries,observedAt,extra={})=>({...s,balance,entries,observedAt,balanceKind:'other',balanceType:'OTHR',referenceDateKnown:false,metadataVersion:1,...extra});
 await r.importStatement(other(0,[e(-1000)],'2026-12-25T10:00:00Z'));
 const since=await r.since(key);assert.equal(reservationView(await r.loadAll(),id,day).real,0);
 assert.equal(await r.importStatement(other(30000,[],'2026-12-25T11:00:00Z',{referenceGap:gap})),0);
 let d=await r.loadAll();assert.equal(reservationView(d,id,day).real,30000);assert.equal(d.transactions.length,1);assert.equal(d.accounts[0].excludedFromBudget,true);assert.equal(d.bankReferenceGaps[id].withheld,3);assert.equal(await r.since(key),since);
 await assert.rejects(r.importStatement(other(0,[],'2026-12-25T09:00:00Z',{referenceGap:gap})));assert.equal(reservationView(await r.loadAll(),id,day).real,30000);
 await assert.rejects(r.importStatement(other(40000,[e(-1000)],'2026-12-25T12:00:00Z',{referenceGap:gap})));
 const full=other(30000,[e(-1000),{...e(-1000),id:'C'.repeat(43)}],'2026-12-25T12:00:00Z');
 assert.equal(await r.importStatement(full),1);assert.equal(await r.importStatement(full),0);d=await r.loadAll();assert.equal(d.transactions.length,2);assert.equal(d.bankReferenceGaps,undefined);assert.equal(reservationView(d,id,day).real,30000);
});
test('first partial snapshot creates only an independently reported balance; booked mode cannot invent opening',async()=>{
 const r=await setup(),gap={missing:1,ambiguous:0,withheld:2};
 await assert.rejects(r.importStatement({...s,balance:30000,balanceKind:'booked',balanceType:'CLBD',observedAt:'2026-12-25T10:00:00Z',metadataVersion:1,referenceGap:gap}));
 assert.equal((await r.loadAll()).accounts.length,0);
 await r.importStatement({...s,balance:30000,balanceKind:'other',balanceType:'OTHR',referenceDateKnown:false,observedAt:'2026-12-25T10:00:00Z',metadataVersion:1,referenceGap:gap});
 const d=await r.loadAll();assert.equal(reservationView(d,id,day).real,30000);assert.equal(d.transactions.length,0);assert.equal(d.bankReferenceGaps[id].withheld,2);assert.equal(await r.since(key),s.from);
});
test('rate limit per account: first read free, attempted reads survive reloading, exactly five minutes, other accounts independent',async()=>{
 const r=await setup(),now=Date.now(),other='C'.repeat(43);
 assert.equal(await r.claimBankRead(key,now),0);assert.equal(await r.claimBankRead(key,now+1),300);
 assert.equal(await r.claimBankRead(other,now+1),0);await r.enableLive();
 assert.equal(await r.claimBankRead(key,now+299000),1);assert.equal(await r.claimBankRead(key,now+300000),0);
 assert.equal(await r.claimBankRead(other,now+300000),1);
});

const obs=(fingerprint='F',ref=null,overrides={})=>({reference:ref&&ref.repeat(43),fingerprint:fingerprint.repeat(43),duplicate:false,date:day,cents:-1000,label:'CARREFOUR',...overrides});
const observationStatement=(observations,extra={})=>({...s,balance:30000,balanceKind:'other',balanceType:'OTHR',referenceDateKnown:false,observedAt:'2026-12-25T10:00:00Z',metadataVersion:1,reconcileVersion:1,observations,...extra});
test('isolated missing reference auto reconciled once; later unique reference attaches to same local transaction and replays idempotently',async()=>{
 const r=await setup();
 const x=observationStatement([obs()]);assert.equal(await r.importStatement(x),1);
 let d=await r.loadAll();const original=d.transactions[0];assert.match(original.externalId,/^local:/);assert.equal(d.bankReferenceGaps,undefined);assert.equal(reservationView(d,id,day).real,30000);
 assert.equal(await r.importStatement(x),0);assert.equal(await r.importStatement(observationStatement([obs('F','R')],{observedAt:'2026-12-25T11:00:00Z'})),0);
 d=await r.loadAll();assert.equal(d.transactions.length,1);assert.equal(d.transactions[0].id,original.id);assert.equal(d.bankReconciliation[id].slots[0].observation.reference,'R'.repeat(43));assert.equal(reservationView(d,id,day).real,30000);
});
test('identical observations preserve multiplicity pending; distinct confirm, ignore, restore and re-read never double count',async()=>{
 const r=await setup(),x=observationStatement([obs(),obs(),obs('G','S',{cents:-2000,label:'FREE'})]);
 assert.equal(await r.importStatement(x),1);let d=await r.loadAll();let slots=d.bankReconciliation[id].slots;assert.equal(slots.length,2);assert.equal(d.bankReferenceGaps[id].withheld,2);assert.equal(d.transactions.length,1);
 await r.resolveBankReview(id,slots[0].id,'distinct');await r.resolveBankReview(id,slots[1].id,'ignore');
 d=await r.loadAll();assert.equal(d.transactions.length,2);assert.equal(reservationView(d,id,day).real,30000);
 assert.equal(await r.importStatement(x),0);d=await r.loadAll();assert.equal(d.transactions.length,2);assert.equal(d.bankReferenceGaps,undefined);
 await r.resolveBankReview(id,slots[1].id,'restore');await r.resolveBankReview(id,slots[1].id,'distinct');d=await r.loadAll();assert.equal(d.transactions.length,3);assert.equal(reservationView(d,id,day).real,30000);
 assert.equal(await r.importStatement(x),0);assert.equal((await r.loadAll()).transactions.length,3);
 await assert.rejects(r.resolveBankReview(id,slots[1].id,'distinct'));
});
test('changed date or missing stable reference holds review while confirmed association preserves the original and independent booked balance',async()=>{
 const r=await setup(),book=(observations,extra={})=>observationStatement(observations,{balanceKind:'booked',balanceType:'CLBD',referenceDateKnown:undefined,...extra});
 await r.importStatement(book([obs('F','R')]));let d=await r.loadAll(),original=d.transactions[0];assert.equal(d.bankBalanceReferences[id].balanceType,'CLBD');
 const changed=obs('G',null,{date:'2026-12-24'});
 await r.importStatement(book([changed],{balance:31000,observedAt:'2026-12-25T11:00:00Z'}));d=await r.loadAll();assert.equal(d.transactions.length,1);assert.equal(reservationView(d,id,day).real,31000);assert.ok(d.bankReferenceGaps[id]);
 const review=d.bankReconciliation[id].slots.find(s=>s.status==='pending');await r.resolveBankReview(id,review.id,'associate',original.externalId);
 assert.equal(await r.importStatement(book([changed],{balance:31000,observedAt:'2026-12-25T12:00:00Z'})),0);d=await r.loadAll();assert.equal(d.transactions.length,1);assert.equal(d.transactions[0].id,original.id);assert.equal(d.transactions[0].date,day);assert.equal(reservationView(d,id,day).real,31000);assert.equal(d.bankReferenceGaps,undefined);
});
test('historical observations and decisions never alter the current balance; deleted account cannot reimport automatically',async()=>{
 const r=await setup();await r.importStatement(observationStatement([]));const hist={historyOnly:true,key,currency:'EUR',institution:s.institution,accountName:s.accountName,from:'2026-11-01',to:'2026-11-30',entries:[],metadataVersion:1,reconcileVersion:1,observations:[obs('J',null,{date:'2026-11-01',cents:-1100})]};
 assert.equal(await r.importHistorical(hist),1);let d=await r.loadAll();assert.equal(d.transactions.length,1);assert.equal(d.bankHistoryOnlyIds.length,1);assert.equal(reservationView(d,id,day).real,30000);
 assert.equal(await r.importHistorical(hist),0);await r.deleteAccountCascade(id,'SUPPRIMER');d=await r.loadAll();assert.equal(d.bankReconciliation,undefined);await assert.rejects(r.importStatement(observationStatement([])));
});
test('an observation cannot claim an independently observed existing row, and a later coexistence never rolls back the valid balance',async()=>{
 const r=await setup();
 await r.importStatement(observationStatement([obs('F','R')]));
 const pair=observationStatement([obs('F','R'),obs('G',null)],{observedAt:'2026-12-25T11:00:00Z'});
 await r.importStatement(pair);let d=await r.loadAll();const pending=d.bankReconciliation[id].slots.find(s=>s.status==='pending');
 await assert.rejects(r.resolveBankReview(id,pending.id,'associate',d.transactions[0].externalId));assert.equal(d.transactions.length,1);
 await r.resolveBankReview(id,pending.id,'distinct');d=await r.loadAll();assert.equal(d.transactions.length,2);
 await r.importStatement(observationStatement([obs('F','R'),obs('G',null)],{balance:32000,observedAt:'2026-12-25T12:00:00Z'}));
 d=await r.loadAll();assert.equal(d.transactions.length,2);assert.equal(reservationView(d,id,day).real,32000);
});
test('same merchant with changed amount or date is held rather than guessed as a new missing-reference transaction',async()=>{
 const r=await setup();await r.importStatement(observationStatement([obs()]));
 const changed=obs('G',null,{date:'2026-12-24',cents:-1001});
 await r.importStatement(observationStatement([changed],{balance:31000,observedAt:'2026-12-25T11:00:00Z'}));
 const d=await r.loadAll();assert.equal(d.transactions.length,1);assert.equal(d.bankReconciliation[id].slots.filter(s=>s.status==='pending').length,1);assert.equal(reservationView(d,id,day).real,31000);
});
test('account-scoped reconciliation survives reopen and never merges same-shaped entries across accounts',async()=>{
 const r=await setup(),second='K'.repeat(43),secondId='eb:'+second;
 await r.importStatement(observationStatement([obs()]));await r.importStatement(observationStatement([obs()],{key:second,accountName:'Autre compte'}));
 let d=await r.loadAll();assert.equal(d.transactions.length,2);assert.notEqual(d.transactions[0].externalId,d.transactions[1].externalId);
 await r.enableLive();assert.equal(await r.importStatement(observationStatement([obs()])),0);assert.equal(await r.importStatement(observationStatement([obs()],{key:second,accountName:'Autre compte'})),0);
 d=await r.loadAll();assert.equal(reservationView(d,id,day).real,30000);assert.equal(reservationView(d,secondId,day).real,30000);
 const malformed=[obs(),obs('F',null,{cents:-900})];await assert.rejects(r.importStatement(observationStatement(malformed)));assert.equal((await r.loadAll()).transactions.length,2);
});
test('migration from 0.9.5 snapshot schema preserves real OTHR amount, reference date and rows',async()=>{
 const db=new DatabaseSync(':memory:');const r=new LiveRepository({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});
 await r.enableLive();await r.importStatement(observationStatement([obs()],{referenceDateKnown:true}));
 db.exec("ALTER TABLE mb_available_balance RENAME TO temp_balance; CREATE TABLE mb_available_balance(account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,amount_cents INTEGER NOT NULL,as_of TEXT NOT NULL,observed_at TEXT NOT NULL,balance_type TEXT NOT NULL CHECK(balance_type IN ('ITAV','CLAV','XPCD','OTHR')),reference_date_known INTEGER); INSERT INTO mb_available_balance SELECT * FROM temp_balance; DROP TABLE temp_balance;");
 await r.enableLive();const d=await r.loadAll();assert.equal(d.bankBalanceReferences[id].amountCents,30000);assert.equal(d.bankBalanceReferences[id].referenceDateKnown,true);assert.equal(d.transactions.length,1);
});
test('two late references for one prior local occurrence require choice; manual association supersedes alias without duplicating',async()=>{
 const r=await setup();await r.importStatement(observationStatement([obs()]));
 const batch=observationStatement([obs('F','R'),obs('F','S')],{observedAt:'2026-12-25T11:00:00Z'});
 await r.importStatement(batch);let d=await r.loadAll();const original=d.transactions[0],pending=d.bankReconciliation[id].slots.filter(s=>s.status==='pending');
 assert.equal(pending.length,2);assert.equal(d.transactions.length,1);
 await r.resolveBankReview(id,pending[0].id,'associate',original.externalId);
 await r.resolveBankReview(id,pending[1].id,'distinct');
 d=await r.loadAll();assert.equal(d.transactions.length,2);assert.equal(d.bankReconciliation[id].slots.filter(s=>s.status==='superseded').length,1);
 await r.importStatement(batch);d=await r.loadAll();assert.equal(d.transactions.length,2);assert.equal(d.bankReferenceGaps,undefined);assert.equal(reservationView(d,id,day).real,30000);
});
test('v2 alternate date candidate requires manual confirmation, repeat stable, independent 300€ balance and persistent coverage',async()=>{
 const r=await setup(),alt=obs('F',null,{dateSource:'transaction'}),x=observationStatement([alt],{reconcileVersion:2});
 assert.equal(await r.importStatement(x),0);let d=await r.loadAll();assert.equal(reservationView(d,id,day).real,30000);assert.equal(d.transactions.length,0);assert.equal(d.bankReferenceGaps[id].withheld,1);
 const slot=d.bankReconciliation[id].slots[0];assert.equal(slot.observation.dateSource,'transaction');assert.equal(await r.importStatement(x),0);
 await r.resolveBankReview(id,slot.id,'distinct');d=await r.loadAll();assert.equal(d.transactions.length,1);assert.equal(reservationView(d,id,day).real,30000);
 assert.equal(await r.importStatement(x),0);d=await r.loadAll();assert.equal(d.bankReferenceGaps,undefined);assert.equal(d.transactions.length,1);
 // A later booking date different from the one manually confirmed is not silently accepted.
 const later=obs('G','R',{date:'2026-12-24',dateSource:'booking'});
 await r.importStatement(observationStatement([later],{reconcileVersion:2,balance:31000,observedAt:'2026-12-25T11:00:00Z'}));
 d=await r.loadAll();assert.equal(d.transactions.length,1);assert.equal(d.bankReconciliation[id].slots.filter(s=>s.status==='pending').length,1);assert.equal(reservationView(d,id,day).real,31000);
});
test('v2 malformed observations: reliable stable lines and balance applied, unknown rows keep diagnostics and watermark, no false duplicate',async()=>{
 const r=await setup(),gap={withheld:1,missingDate:1,invalidDate:0,invalidAmount:0,invalidDirection:0,invalidStatus:0};
 const x=observationStatement([obs('F','R',{dateSource:'booking'}),obs('G',null,{dateSource:'booking',label:'Autre',cents:-2000})],{reconcileVersion:2,observationGap:gap});
 assert.equal(await r.importStatement(x),1);let d=await r.loadAll();assert.equal(reservationView(d,id,day).real,30000);assert.equal(d.transactions.length,1);assert.deepEqual(d.bankReferenceGaps[id].observationGap,gap);assert.equal(d.bankReferenceGaps[id].withheld,2);const since=await r.since(key);
 await r.enableLive();assert.equal(await r.importStatement(x),0);d=await r.loadAll();assert.deepEqual(d.bankReferenceGaps[id].observationGap,gap);assert.equal(await r.since(key),since);
 await assert.rejects(r.importStatement({...x,observationGap:{...gap,withheld:2}}));
 assert.equal(reservationView(await r.loadAll(),id,day).real,30000);
});
test('migration from 0.9.6 reference gap preserves existing gap and adds reason-only diagnostics',async()=>{
 const db=new DatabaseSync(':memory:');const r=new LiveRepository({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});
 await r.enableLive();const x=observationStatement([obs(),obs()]);await r.importStatement(x);const before=(await r.loadAll()).bankReferenceGaps[id];
 db.exec('ALTER TABLE mb_reference_gap RENAME TO temp_gap; CREATE TABLE mb_reference_gap(account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,from_day TEXT NOT NULL,to_day TEXT NOT NULL,missing INTEGER NOT NULL,ambiguous INTEGER NOT NULL,withheld INTEGER NOT NULL); INSERT INTO mb_reference_gap SELECT account_id,from_day,to_day,missing,ambiguous,withheld FROM temp_gap; DROP TABLE temp_gap;');
 await r.enableLive();const d=await r.loadAll();assert.deepEqual(d.bankReferenceGaps[id],before);assert.equal(reservationView(d,id,day).real,30000);
});
test('v3 reason-only amounts survive persistence and re-read, valid rows not double counted, reject contradictory counts',async()=>{
 const r=await setup(),gap={withheld:1,missingDate:0,invalidDate:0,invalidAmount:1,invalidDirection:0,invalidStatus:0,amountReasons:{currencyMissing:0,currencyUnsupported:0,amountType:0,amountFormat:0,amountPrecision:1,amountSign:0}};
 const x=observationStatement([obs('F','R',{dateSource:'booking',cents:-2500})],{reconcileVersion:3,observationGap:gap});
 assert.equal(await r.importStatement(x),1);let d=await r.loadAll();assert.equal(reservationView(d,id,day).real,30000);assert.equal(d.transactions.length,1);assert.deepEqual(d.bankReferenceGaps[id].observationGap,gap);
 await r.enableLive();assert.equal(await r.importStatement(x),0);d=await r.loadAll();assert.deepEqual(d.bankReferenceGaps[id].observationGap,gap);
 await assert.rejects(r.importStatement({...x,observationGap:{...gap,amountReasons:{...gap.amountReasons,amountType:1}}}));
 const corrected=observationStatement([obs('F','R',{dateSource:'booking',cents:-2500}),obs('G','S',{dateSource:'booking',cents:2500})],{reconcileVersion:3});
 assert.equal(await r.importStatement(corrected),1);assert.equal(await r.importStatement(corrected),0);d=await r.loadAll();assert.equal(d.transactions.length,2);assert.equal(reservationView(d,id,day).real,30000);assert.equal(d.bankReferenceGaps,undefined);
});

test('instantané PDNG séparé : répétition, absence de référence, échec, comptabilisation, solde et pochette',async()=>{
 const {pendingDisplay}=await import('../src/data/bankPending.ts');
 const r=await setup();
 const p=(rows,observedAt='2026-12-25T10:00:00Z')=>({status:'complete',observedAt,rows});
 const row={reference:'B'.repeat(43),date:day,label:'CARREFOUR',cents:-5000,metadata:{}};
 const noRef={...row,reference:null,date:null};
 const base=avail(100000);await r.importStatement({...base,pendingRead:p([row,noRef,noRef])});await saveEnvelope(r,id,{id:'courses',name:'Courses',budget:20000,frequency:'once',words:['Carrefour']},day,true);
 let d=await r.loadAll();assert.equal(d.transactions.length,0);assert.equal(pendingDisplay(d).length,3);assert.equal(reservationView(d,id,day).unallocatedCents,80000);
 const pending=avail(95000,[],'2026-12-25T11:00:00Z');await r.importStatement({...pending,pendingRead:p([row,noRef,noRef],'2026-12-25T11:00:00Z')});await r.importStatement({...pending,pendingRead:p([row,noRef,noRef],'2026-12-25T11:00:00Z')});
 d=await r.loadAll();assert.equal(pendingDisplay(d).length,3);assert.equal(d.transactions.length,0);assert.equal(reservationView(d,id,day).unallocatedCents,75000);
 const booked=avail(95000,[e(-5000)],'2026-12-25T12:00:00Z');
 assert.equal(await r.importStatement({...booked,pendingRead:{status:'unavailable',observedAt:'2026-12-25T12:00:00Z',reason:'unavailable'}}),1);
 d=await r.loadAll();assert.equal(pendingDisplay(d).length,2);assert.ok(pendingDisplay(d).every(x=>x.stale));assert.equal(d.transactions.length,1);assert.equal(reservationView(d,id,day).unallocatedCents,80000);
 // Complete new snapshot replaces provisional rows, never deletes booked.
 assert.equal(await r.importStatement({...booked,pendingRead:p([],'2026-12-25T13:00:00Z')}),0);
 d=await r.loadAll();assert.equal(pendingDisplay(d).length,0);assert.equal(d.transactions.length,1);
 // A dated historical fetch without PDNG must never replace a pending snapshot.
 await r.importStatement({...booked,pendingRead:p([noRef],'2026-12-25T14:00:00Z')});
 await r.importHistorical({historyOnly:true,key,currency:'EUR',institution:s.institution,accountName:s.accountName,from:s.from,to:day,entries:[],metadataVersion:1});
 assert.equal(pendingDisplay(await r.loadAll()).length,1);
 await r.deleteAccountCascade(id,'SUPPRIMER');assert.equal(pendingDisplay(await r.loadAll()).length,0);
});
test('provisoires filtrés par règles de mouvements mais jamais par similarité de montant/date',async()=>{
 const {pendingDisplay,validatePendingRead}=await import('../src/data/bankPending.ts');
 const r=await setup();
 const debit={reference:null,date:day,label:'To EUR Pocket',cents:-100,metadata:{}};
 const another={...debit,label:'Dépense véritable',cents:-100};
 const p={status:'complete',observedAt:'2026-12-25T10:00:00Z',rows:[debit,another]};
 const a={...avail(100000,[e(-100)]),institution:'Revolut',pendingRead:p};
 await r.importStatement(a);const d=await r.loadAll();
 d.bankMovementRules=[{id:'rule',accountId:id,label:'To EUR',direction:'out',kind:'to-eur-prefix'}];
 assert.equal(pendingDisplay(d).find(x=>x.label===debit.label).ignored,true);
 assert.equal(pendingDisplay(d).find(x=>x.label===another.label).ignored,false);
 assert.equal(pendingDisplay(d).length,2);
 for(const bad of [{...p,rows:[{...debit,cents:.5}]},{...p,rows:[{...debit,date:'2026-02-31'}]},{...p,rows:[{...debit,reference:'R'.repeat(43)},{...debit,reference:'R'.repeat(43)}]}])assert.throws(()=>validatePendingRead(bad));
});

test('0.12.3 : règle Netflix explicite, montant variable, séparation des catégories, conflit à vérifier et choix manuel préservé',async()=>{
 const {matcherFrom,suggestedMatches}=await import('../src/data/operationMatching.ts'),{budgetPrefs,saveBudgetPrefs}=await import('../src/data/dailyBudget.ts');
 const r=await setup(),second='K'.repeat(43),secondId='eb:'+second;
 const row=(ch,cents,label='Netflix',date=day,metadata={})=>({...e(cents,date),id:ch.repeat(43),label,metadata});
 const sample=row('N',-1000),repeat=row('Q',-1400,'  NETFLIX  '),third=row('R',-1600),fourth=row('S',-1700);
 const statement=(balance,entries,hour='10',extra={})=>avail(balance,entries,day+'T'+hour+':00:00Z',{metadataVersion:1,...extra});
 await r.importStatement(statement(99000,[sample]));await r.importStatement(statement(50000,[sample],'10',{key:second,accountName:'B'}));
 await saveEnvelope(r,id,{id:'sub',name:'Abonnements',budget:5000,frequency:'monthly',words:[]},day,true);
 await saveEnvelope(r,id,{id:'other',name:'Autre',budget:5000,frequency:'monthly',words:[]},day,true);
 let d=await r.loadAll(),source=d.transactions.find(t=>t.accountId===id);
 const rule=matcherFrom(d,source,'matcher',day,'sub','Envies','Streaming');await r.saveOperationMatcher(rule,day,true);
 d=await r.loadAll();let t=d.transactions.find(x=>x.id===source.id);assert.equal(t.categoryId,'Streaming');assert.equal(t.pocketAssignments[0].pocketId,'sub');assert.equal(budgetPrefs(await r.getPreferencesJson()).operationRules[t.id],'Envies');
 await r.importStatement(statement(97600,[sample,repeat],'11'));await r.importStatement(statement(48600,[sample,repeat],'11',{key:second,accountName:'B'}));
 d=await r.loadAll();const repeated=d.transactions.find(x=>x.accountId===id&&x.externalId===repeat.id);assert.equal(repeated.categoryId,'Streaming');assert.equal(repeated.pocketAssignments[0].amountCents,1400);assert.equal(d.transactions.find(x=>x.accountId===secondId&&x.externalId===repeat.id).pocketAssignments.length,0);
 assert.equal(reservationView(d,id,day).real,97600);
 await r.saveOperationClassification(repeated.id,id,day,null,'Épargne','Autre catégorie');
 await r.importStatement(statement(97600,[sample,repeat],'11'));
 d=await r.loadAll();assert.equal(d.transactions.find(x=>x.id===repeated.id).categoryId,'Autre catégorie');assert.equal(d.transactions.find(x=>x.id===repeated.id).pocketAssignments.length,0);assert.equal(budgetPrefs(await r.getPreferencesJson()).operationRules[repeated.id],'Épargne');
 const conflict={...rule,id:'conflit',pocketId:'other',budgetRule:'Besoins'};await r.saveOperationMatcher(conflict,day,false);
 await r.importStatement(statement(96000,[sample,repeat,third],'12'));
 d=await r.loadAll();const pending=d.transactions.find(x=>x.accountId===id&&x.externalId===third.id);
 assert.equal(pending.pocketAssignments.length,0);assert.ok(budgetPrefs(await r.getPreferencesJson()).matchingReviewIds.includes(pending.id));
 await r.resolveOperationMatching(pending.id,conflict.id,day);d=await r.loadAll();assert.equal(d.transactions.find(x=>x.id===pending.id).pocketAssignments[0].pocketId,'other');assert.ok(!budgetPrefs(await r.getPreferencesJson()).matchingReviewIds?.includes(pending.id));
 await saveBudgetPrefs(r,{operationMatchers:[{...rule,enabled:false},{...conflict,enabled:false}]});await r.enableLive();
 await r.importStatement(statement(94300,[sample,repeat,third,fourth],'13'));d=await r.loadAll();assert.equal(d.transactions.find(x=>x.accountId===id&&x.externalId===fourth.id).pocketAssignments.length,0);assert.equal(reservationView(d,id,day).real,94300);
 assert.equal(suggestedMatches(d,[]).length,0); // repeated on same day alone is not recurrence evidence
});
test('mandat SDDM stable prioritaire; absence du mandat demande une décision, autre mandat ne correspond pas',async()=>{
 const {matcherFrom,automaticMatcher,matchingCandidates}=await import('../src/data/operationMatching.ts');
 const r=await setup(),source={...e(-1000),label:'Netflix',metadata:{mandate_evidence:'M'.repeat(43)}};
 await r.importStatement(avail(99000,[source],undefined,{metadataVersion:1}));
 const d=await r.loadAll(),t=d.transactions[0],rule=matcherFrom(d,t,'m',day,null,'Envies','Streaming');
 assert.equal(rule.criterion,'mandate');
 const future={...t,id:'new',amountCents:-2000,label:'Netflix nouveau'};
 assert.equal(automaticMatcher({...d,bankMetadata:{new:{mandate_evidence:'M'.repeat(43)}}},future,[rule]).rule.id,'m');
 assert.equal(automaticMatcher({...d,bankMetadata:{}},{...future,label:'Netflix'},[rule]).review,true);
 assert.equal(matchingCandidates({...d,bankMetadata:{new:{mandate_evidence:'Z'.repeat(43)}}},{...future,label:'Netflix'},[rule]).length,0);
});

test('classement PDNG modifiable, persiste au refresh puis BOOK par référence exacte sans consommation anticipée',async()=>{
 const {pendingDisplay}=await import('../src/data/bankPending.ts'),{budgetPrefs}=await import('../src/data/dailyBudget.ts');const r=await setup();
 const p=(rows,observedAt)=>({status:'complete',observedAt,rows}),at='2026-12-25T10:00:00Z',later='2026-12-25T11:00:00Z',book='2026-12-25T12:00:00Z';
 const row={reference:e(-100).id,date:day,label:'Marchand',cents:-100,metadata:{}};
 await r.importStatement({...avail(99900,[],at),pendingRead:p([row],at)});
 await saveEnvelope(r,id,{id:'chosen',name:'Courses',budget:20000,frequency:'once',words:[]},day,true);
 let d=await r.loadAll();let shown=pendingDisplay(d)[0];
 await r.editPendingOperation(shown,{classification:{pocketId:'chosen',budgetRule:'Besoins',category:'Courses'}});
 d=await r.loadAll();assert.equal(d.transactions.length,0);assert.equal(reservationView(d,id,day).totalReservedCents,20000);
 await r.importStatement({...avail(99900,[],later),pendingRead:p([{...row,cents:-120}],later)});
 shown=pendingDisplay(await r.loadAll())[0];assert.equal(shown.edit.classification.pocketId,'chosen');assert.equal(shown.cents,-120);
 const settled={...avail(99880,[{...e(-120),label:'Libellé bancaire final'}],book),pendingRead:p([row],book)};
 assert.equal(await r.importStatement(settled),1);assert.equal(await r.importStatement(settled),0);
 d=await r.loadAll();assert.equal(pendingDisplay(d).length,0);assert.equal(d.transactions.length,1);const t=d.transactions[0];
 assert.equal(t.categoryId,'Courses');assert.equal(t.label,'Libellé bancaire final');assert.equal(t.amountCents,-120);assert.equal(t.pocketAssignments[0].amountCents,120);
 assert.equal(budgetPrefs(await r.getPreferencesJson()).operationRules[t.id],'Besoins');assert.equal(reservationView(d,id,day).real,99880);assert.equal(reservationView(d,id,day).totalReservedCents,19880);
});
test('ignorer puis réintégrer une provisoire, transférer exclusion au BOOK et ne jamais approximer une référence absente',async()=>{
 const {pendingDisplay}=await import('../src/data/bankPending.ts');const r=await setup();
 const at='2026-12-25T10:00:00Z',later='2026-12-25T11:00:00Z',p=(rows,observedAt)=>({status:'complete',observedAt,rows});
 const row={reference:e(-100).id,date:day,label:'Test',cents:-100,metadata:{}},unreferenced={...row,reference:null};
 await r.importStatement({...avail(99800,[],at),pendingRead:p([row,unreferenced],at)});
 let d=await r.loadAll(),shown=pendingDisplay(d),linked=shown.find(x=>x.reference),unknown=shown.find(x=>!x.reference);
 await r.editPendingOperation(linked,{decision:'exclude'});assert.equal(pendingDisplay(await r.loadAll()).find(x=>x.reference).ignored,true);
 await r.editPendingOperation(linked,{decision:'include'});assert.equal(pendingDisplay(await r.loadAll()).find(x=>x.reference).ignored,false);
 await r.editPendingOperation(linked,{decision:'exclude'});await r.editPendingOperation(unknown,{decision:'exclude'});
 const other={...e(-100),id:'C'.repeat(43),label:'Test'},statement={...avail(99800,[{...e(-100),label:'Test'},other],later),pendingRead:p([],later)};
 await r.importStatement(statement);await r.importStatement(statement);
 d=await r.loadAll();assert.equal(d.transactions.length,1);assert.equal(d.transactions[0].externalId,other.id);
 assert.equal(d.bankInternalMovements.length,1);assert.equal(d.bankInternalMovements[0].externalId,linked.reference);
 assert.equal(reservationView(d,id,day).real,99800);assert.equal(pendingDisplay(d).length,0);
 await assert.rejects(r.editPendingOperation(unknown,{decision:'include'}),/modifiée/);
 await r.markCustomMovement(d.bankInternalMovements[0].id,false);assert.equal((await r.loadAll()).transactions.length,2);
});
