import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {LiveRepository} from '../src/data/liveBank.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {reservationView} from '../src/data/reservation.ts';
import {customCandidates} from '../src/data/customMovementRules.ts';
import {toEurCandidate,toEurCandidates} from '../src/data/bankMovements.ts';
import {toForecastInput} from '../src/data/repositories.ts';

const today='2026-12-26',key='A'.repeat(43), id='eb:'+key;
const line=(ch,cents,label)=>({id:ch.repeat(43),cents,date:today,label});
const base={key,currency:'EUR',institution:'Revolut',accountName:'Compte exemple',from:'2026-12-01',asOf:today,balance:100000,entries:[]};
function statement(mode,entries=[],extras={}){
 return {...base,balance:100000+entries.reduce((n,t)=>n+t.cents,0),entries,...(mode==='available'?{balanceKind:'available',balanceType:'ITAV',observedAt:'2026-12-26T10:00:00Z'}:{}),...extras};
}
function dbAdapter(db){return {execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}}}
async function setup(mode='available'){
 const db=new DatabaseSync(':memory:'),r=new LiveRepository(dbAdapter(db));await r.enableLive();
 await r.importStatement(statement(mode));
 await saveEnvelope(r,id,{id:'enveloppe',name:'Pochette exemple',budget:20000,frequency:'monthly',words:['To EUR']},today,true);
 return {r,db};
}
function actual(d,account=id){const v=reservationView(d,account,today);return [v.real,v.totalReservedCents,v.unallocatedCents]}
const confirmed=(d,ch)=>d.transactions.find(t=>t.externalId===ch.repeat(43));
const ignored=(d,ch)=>d.bankInternalMovements?.find(t=>t.externalId===ch.repeat(43));
const snap=(mode,entries,t='11',more={})=>statement(mode,entries,{...(mode==='available'?{observedAt:'2026-12-26T'+t+':00:00Z'}:{}),...more});

test('migration additive 0.4.5 : aucun mouvement masqué par défaut, copie fictive et solde préservés',async()=>{
 const {r,db}=await setup();
 await r.importStatement(snap('available',[line('X',-1000,'To EUR Exemple')]));
 const previous=await r.loadAll(),source=confirmed(previous,'X');
 await r.addTestCopy(source.id,today,today,'test-copy-migration');
 const copies=await r.listTestCopies(),since=await r.since(key);
 db.exec('DROP TABLE mb_pocket_movements; DROP TABLE mb_pocket_movement_rules;');
 const migrated=new LiveRepository(dbAdapter(db));await migrated.enableLive();
 assert.deepEqual(await migrated.loadAll(),previous);
 assert.deepEqual(await migrated.listTestCopies(),copies);
 assert.equal(await migrated.since(key),since);
 assert.equal(toEurCandidates(previous,id).length,1);
});
test('exclusion manuelle du débit ou crédit : restauration, solde réel fixe, budget et rapprochement corrigés',async()=>{
 for(const mode of ['available','booked']){
  const {r}=await setup(mode);
  const rows=[line('X',-2000,'To EUR Exemple'),line('Y',1000,'From EUR Exemple'),line('Z',-1000,'VIREMENT EXTERNE')];
  const s=snap(mode,rows);
  assert.equal(await r.importStatement(s),3);
  const before=await r.loadAll(),out=confirmed(before,'X'),back=confirmed(before,'Y');
  assert.deepEqual(actual(before),[98000,18000,80000]);
  await r.setPocketMovementExcluded(out.id,true);await r.setPocketMovementExcluded(back.id,true);
  let d=await r.loadAll();assert.equal(d.transactions.length,1);assert.equal(d.bankInternalMovements.length,2);
  assert.deepEqual(actual(d),[98000,20000,78000]);assert.equal(toForecastInput(d).transactions.length,3);
  assert.ok(toForecastInput(d).transactions.filter(t=>[out.id,back.id].includes(t.id)).every(t=>!t.pocketAssignments.length&&!t.payConfirmed&&!t.forecastOccurrenceId));
  assert.equal(await r.importStatement(s),0);
  assert.deepEqual(await r.loadAll(),d);
  await r.setPocketMovementExcluded(out.id,false);await r.setPocketMovementExcluded(back.id,false);
  d=await r.loadAll();assert.deepEqual(actual(d),[98000,18000,80000]);assert.equal(d.transactions.length,3);
  assert.equal(d.bankInternalMovements,undefined);assert.deepEqual(d.transactions,before.transactions);
 }
});
test('préfixe candidat strict et choix utilisateur, preview atomique, débit seulement, restauration et absence de doublons',async()=>{
 for(const mode of ['available','booked']){
  const {r}=await setup(mode);
  const rows=[line('A',-2000,'To EUR Pochette exemple'),line('B',-200,'To EUR-exemple'),line('C',-100,'To EURO marchand'),line('D',-150,'To EURUSD'),line('E',100,'To EUR Retour'),line('F',100,'From EUR exemple'),line('G',-300,'VIREMENT EXTERNE'),line('H',-40,'To EUR'),line('I',-50,'Carte To EUR')];
  const s=snap(mode,rows);
  assert.equal(await r.importStatement(s),rows.length);
  const before=await r.loadAll(),count=toEurCandidates(before,id);
  assert.deepEqual(count.map(t=>t.externalId[0]).sort(),['A','B','H']);
  assert.ok(before.transactions.every(t=>!ignored(before,t.externalId[0])));
  await assert.rejects(r.enableToEurRule(id,[]),/changé/);assert.deepEqual(await r.loadAll(),before);
  await r.enableToEurRule(id,count.map(t=>t.id));
  let d=await r.loadAll();assert.deepEqual(d.bankInternalMovements.map(t=>t.externalId[0]).sort(),['A','B','H']);
  assert.equal(d.bankMovementRules[0].kind,'to-eur-prefix');assert.equal(d.bankMovementRules[0].direction,'out');
  assert.equal(actual(before)[0],actual(d)[0]);
  assert.ok(['C','D','E','F','G','I'].every(ch=>confirmed(d,ch)));
  await r.setPocketMovementExcluded(ignored(d,'A').id,false);
  assert.equal((await r.loadAll()).bankMovementIncludedIds.length,1);
  assert.equal(await r.importStatement(s),0);
  d=await r.loadAll();assert.ok(confirmed(d,'A'));
  const newRows=[...rows,line('J',-3000,'To EUR · Autre pochette'),line('K',-500,'To EURpochette'),line('L',-1,'To EUR:exemple'),line('M',-200,'Virement ordinaire')];
  assert.equal(await r.importStatement(snap(mode,newRows,'12')),2);
  assert.equal(await r.importStatement(snap(mode,newRows,'12')),0);
  d=await r.loadAll();assert.ok(ignored(d,'J')&&ignored(d,'L'));assert.ok(confirmed(d,'A')&&confirmed(d,'K')&&confirmed(d,'M'));
  assert.equal(actual(d)[0],statement(mode,newRows).balance);
  const beforeBad=await r.loadAll();await assert.rejects(r.importStatement(snap(mode,newRows.filter(t=>t.id!=='J'.repeat(43)),'13')),/manque/);assert.deepEqual(await r.loadAll(),beforeBad);
  await assert.rejects(r.importStatement(snap(mode,newRows.map(t=>t.id==='J'.repeat(43)?{...t,cents:t.cents-100}:t),'13')),/changé/);assert.deepEqual(await r.loadAll(),beforeBad);
  const rule=d.bankMovementRules[0];await r.removePocketMovementRule(rule.id);
  d=await r.loadAll();assert.equal(d.bankInternalMovements,undefined);assert.equal(d.transactions.length,newRows.length);assert.equal(actual(d)[0],statement(mode,newRows).balance);
 }
});
test('règle future exacte : confirmation explicite, sens et compte isolés, libellé générique interdit',async()=>{
 const {r}=await setup();
 const rows=[line('A',-1000,'Déplacement pochette Exemple'),line('B',-100,'TRANSFER'),line('C',100,'Déplacement pochette Exemple')];
 await r.importStatement(snap('available',rows));let d=await r.loadAll();await r.setPocketMovementExcluded(confirmed(d,'A').id,true);
 await r.addPocketMovementRule(confirmed(d,'A').id);
 await r.setPocketMovementExcluded(confirmed(d,'B').id,true);await assert.rejects(r.addPocketMovementRule(confirmed(d,'B').id),/générique/);
 const secondKey='S'.repeat(43),secondId='eb:'+secondKey,secondRows=[line('T',-1000,'Déplacement pochette Exemple'),line('U',-100,'To EUR Exemple')];
 await r.importStatement(snap('available',secondRows,'11',{key:secondKey,institution:'Revolut',accountName:'Autre compte'}));
 const otherKey='O'.repeat(43),otherRows=[line('V',-1000,'To EUR Exemple')];
 await r.importStatement(snap('available',otherRows,'11',{key:otherKey,institution:'Autre banque',accountName:'Autre banque'}));
 d=await r.loadAll();assert.ok(confirmed(d,'T')&&confirmed(d,'U')&&confirmed(d,'V'));
 await assert.rejects(r.setPocketMovementExcluded(confirmed(d,'V').id,true));await assert.rejects(r.enableToEurRule('eb:'+otherKey,[confirmed(d,'V').id]));
 const later=[...rows,line('D',-1000,'Déplacement pochette Exemple'),line('E',1000,'Déplacement pochette Exemple'),line('F',-1000,'Déplacement pochette Exemple 2'),line('G',-1000,'DÉPLACEMENT POCHETTE EXEMPLE')];
 assert.equal(await r.importStatement(snap('available',later,'12')),3);
 d=await r.loadAll();assert.ok(ignored(d,'D')&&confirmed(d,'C')&&confirmed(d,'E')&&confirmed(d,'F')&&confirmed(d,'G'));
 assert.equal(actual(d,secondId)[0],statement('available',secondRows).balance);
 await r.removePocketMovementRule(d.bankMovementRules.find(x=>x.kind==='exact').id);
 d=await r.loadAll();assert.ok(confirmed(d,'D')&&ignored(d,'A')&&ignored(d,'B'));
});
test('pas de suppression d’un compte dont les mouvements réels sont tous masqués',async()=>{
 const {r}=await setup('booked');const s=snap('booked',[line('X',-900,'To EUR Exemple')]);await r.importStatement(s);
 let d=await r.loadAll();await r.setPocketMovementExcluded(confirmed(d,'X').id,true);
 await r.removeCreated('pocket',id,'enveloppe');d=await r.loadAll();assert.equal(d.transactions.length,0);
 await assert.rejects(r.removeCreated('account',id,id));assert.equal((await r.loadAll()).accounts.length,1);
});

test('0.4.7: metadata backfill, generic filters of other banks, both signs, restoration, and real ledger preserved',async()=>{
 const {r,db}=await setup();
 const rows=[line('X',-1000,'To Compte d’épargne'),line('Y',1500,'Retour épargne'),line('Z',-700,'Virement marchand')].map((t,i)=>({...t,metadata:{'bank_transaction_code.code':i===2?'EXTERNAL':'INTERNAL','credit_debit_indicator':i===1?'CRDT':'DBIT'}}));
 const previous=snap('available',rows.map(({metadata,...t})=>t));
 await r.importStatement(previous);
 db.exec('DROP TABLE mb_custom_movement_marks; DROP TABLE mb_custom_movement_rules; DROP TABLE mb_transaction_metadata;');
 const migrated=new LiveRepository(dbAdapter(db));await migrated.enableLive();
 const old=await migrated.loadAll();assert.equal(old.bankMetadata,undefined);
 await migrated.importStatement(snap('available',rows,'12',{metadataVersion:1}));
 let d=await migrated.loadAll();const value=actual(d)[0];
 assert.equal(d.bankMetadata[confirmed(d,'X').id]['bank_transaction_code.code'],'INTERNAL');
 const rule={id:'custom',accountId:id,field:'bank_transaction_code.code',operator:'exact',value:'INTERNAL',direction:'both'};
 await assert.rejects(migrated.addCustomMovementRule(rule,[]),/changé/);
 await migrated.addCustomMovementRule(rule,[confirmed(d,'X').id,confirmed(d,'Y').id]);
 d=await migrated.loadAll();assert.equal(d.transactions.length,1);assert.equal(d.bankInternalMovements.length,2);assert.equal(actual(d)[0],value);
 const nextRows=[...rows,{...line('W',-100,'Autre libellé'),metadata:{'bank_transaction_code.code':'INTERNAL'}},{...line('V',-100,'Virement reçu'),metadata:{'bank_transaction_code.code':'EXTERNAL'}},{...line('U',-100,'Sans type')}];
 assert.equal(await migrated.importStatement(snap('available',nextRows,'13',{metadataVersion:1})),2);
 d=await migrated.loadAll();assert.ok(ignored(d,'W')&&confirmed(d,'V')&&confirmed(d,'U'));
 assert.equal(actual(d)[0],statement('available',nextRows).balance);
 await migrated.markCustomMovement(ignored(d,'X').id,false);await migrated.importStatement(snap('available',nextRows,'13',{metadataVersion:1}));
 d=await migrated.loadAll();assert.ok(confirmed(d,'X'));
 await migrated.removeCustomMovementRule('custom');d=await migrated.loadAll();assert.ok(confirmed(d,'Y')&&confirmed(d,'W'));assert.equal(d.transactions.length,6);
 const otherKey='Q'.repeat(43),otherId='eb:'+otherKey;
 await migrated.importStatement(snap('available',rows,'12',{key:otherKey,institution:'Autre banque',metadataVersion:1}));
 d=await migrated.loadAll();
 await migrated.addCustomMovementRule({...rule,id:'other',accountId:otherId},d.transactions.filter(t=>t.accountId===otherId&&t.label!=='Virement marchand').map(t=>t.id));
 d=await migrated.loadAll();assert.equal(d.transactions.filter(t=>t.accountId===otherId).length,1);assert.equal(d.transactions.filter(t=>t.accountId===id).length,6);
});
test('generic prefix and contains are explicit, case/accent normalized, boundary and direction preserved',async()=>{
 const {r}=await setup();
 const rows=[line('X',-100,'To Compte d’épargne X'),line('Y',100,"TO COMPTE D'EPARGNE"),line('Z',-100,'To Compte d’épargnement'),line('W',-100,'Virement To Compte d’épargne')];
 await r.importStatement(snap('available',rows));
 const d=await r.loadAll(),rule={id:'prefix',accountId:id,field:'libelle',operator:'prefix',value:"To Compte d'epargne",direction:'both'};
 await r.addCustomMovementRule(rule,[confirmed(d,'X').id,confirmed(d,'Y').id]);
 const result=await r.loadAll();assert.ok(ignored(result,'X')&&ignored(result,'Y')&&confirmed(result,'Z')&&confirmed(result,'W'));
 await r.addCustomMovementRule({...rule,id:'contains',operator:'contains',value:'Virement',direction:'out'},[confirmed(result,'W').id]);
 assert.ok(ignored(await r.loadAll(),'W'));
});

test('0.13.3: a newly confirmed custom exclusion supersedes only matching prior inclusions, and future manual restore wins',async()=>{
 const {r,db}=await setup('available');
 try {
  const txs=[line('A',-1000,'Internal match'),line('B',-200,'Internal match'),line('C',-300,'Unrelated')];
  await r.importStatement(snap('available',txs));
  const otherKey='Q'.repeat(43),otherId='eb:'+otherKey;
  await r.importStatement(snap('available',[line('D',-500,'Internal match')],'12',{key:otherKey,institution:'Autre banque'}));
  let d=await r.loadAll();const a=confirmed(d,'A').id,b=confirmed(d,'B').id,c=confirmed(d,'C').id,o=confirmed(d,'D').id,real=actual(d)[0];
  for(const x of [a,c,o]){await r.markCustomMovement(x,true);await r.markCustomMovement(x,false);}
  d=await r.loadAll();assert.deepEqual(new Set(d.bankMovementIncludedIds),new Set([a,c,o]));
  const rule={id:'match-new',accountId:id,field:'libelle',operator:'exact',value:'Internal match',direction:'out'};
  const matches=customCandidates(d,rule).map(t=>t.id);
  assert.deepEqual(new Set(matches),new Set([a,b]));
  const prior=await r.loadAll();
  await assert.rejects(r.addCustomMovementRule(rule,[b]),/changé/);assert.deepEqual(await r.loadAll(),prior);
  // Transactional failure cannot erase the previous manual decision.
  db.exec("CREATE TRIGGER reject_mark BEFORE INSERT ON mb_custom_movement_marks BEGIN SELECT RAISE(ABORT,'test rollback'); END");
  await assert.rejects(r.addCustomMovementRule(rule,matches));assert.deepEqual(await r.loadAll(),prior);
  db.exec("DROP TRIGGER reject_mark");
  await r.addCustomMovementRule(rule,matches);d=await r.loadAll();
  assert.ok(ignored(d,'A')&&ignored(d,'B')&&confirmed(d,'C')&&confirmed(d,'D'));
  assert.deepEqual(new Set(d.bankMovementIncludedIds),new Set([c,o]));assert.equal(actual(d)[0],real);
  await r.markCustomMovement(a,false);await r.importStatement(snap('available',txs));
  d=await r.loadAll();assert.ok(confirmed(d,'A')&&ignored(d,'B'));assert.equal(actual(d)[0],real);
  await r.removeCustomMovementRule(rule.id);d=await r.loadAll();
  assert.ok(confirmed(d,'A')&&confirmed(d,'B')&&confirmed(d,'C')&&confirmed(d,'D'));assert.equal(actual(d)[0],real);
  assert.deepEqual(new Set(d.bankMovementIncludedIds),new Set([a,c,o]));
 }finally{db.close();}
});
test('0.13.3: newly confirmed legacy To EUR rule also supersedes its previewed previous manual restore',async()=>{
 const {r,db}=await setup('available');try{
 const txs=[line('A',-1000,'To EUR Exemple'),line('B',-500,'To EUR Autre'),line('C',-300,'Other')];
 await r.importStatement(snap('available',txs));let d=await r.loadAll();
 const a=confirmed(d,'A').id,b=confirmed(d,'B').id,c=confirmed(d,'C').id,real=actual(d)[0];
 for(const x of [a,c]){await r.setPocketMovementExcluded(x,true);await r.setPocketMovementExcluded(x,false);}
 d=await r.loadAll();const ids=toEurCandidates(d,id).map(t=>t.id);assert.deepEqual(new Set(ids),new Set([a,b]));
 await r.enableToEurRule(id,ids);d=await r.loadAll();assert.ok(ignored(d,'A')&&ignored(d,'B')&&confirmed(d,'C'));assert.deepEqual(d.bankMovementIncludedIds,[c]);
 await r.setPocketMovementExcluded(a,false);await r.importStatement(snap('available',txs));d=await r.loadAll();assert.ok(confirmed(d,'A')&&ignored(d,'B'));assert.equal(actual(d)[0],real);
 await r.removePocketMovementRule(d.bankMovementRules[0].id);d=await r.loadAll();assert.ok(confirmed(d,'A')&&confirmed(d,'B')&&confirmed(d,'C'));assert.equal(actual(d)[0],real);
 }finally{db.close();}
});
