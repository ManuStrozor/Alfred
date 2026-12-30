import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {createTestAccount} from '../src/data/reservation.ts';
import {saveGoal,saveTransferGoal,goalProgress} from '../src/data/goals.ts';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {MIGRATIONS} from '../src/data/schema.ts';
import {SqliteAlfredRepository} from '../src/data/sqliteRepository.ts';
test('objectif par transferts : conserve ancienne réserve, désactive paie, progression unique sur débit confirmé marqué',async()=>{
 const r=new MemoryAlfredRepository(),day='2027-01-01',id=await createTestAccount(r,'Compte fictif',100000,day);
 await r.setSalary({accountId:id,monthlyCents:100000});
 const input={id:'g',name:'Épargne',target:100000,words:['épargne']};
 await saveGoal(r,id,{...input,saved:20000,step:10000},day,true);
 await saveTransferGoal(r,id,input,day,false);
 const d=await r.loadAll(),p=d.pockets.find(p=>p.id==='g');
 assert.equal(p.paydayFundingCents,0);assert.equal(goalProgress(d,p,day).saved,20000);
 await r.addTransaction({id:'s',accountId:id,label:'Épargne',source:'bank',status:'booked',date:'2027-01-02',amountCents:-30000,pocketAssignments:[{pocketId:'g',amountCents:30000,goalTransfer:true}]});
 const after=await r.loadAll();assert.equal(goalProgress(after,p,'2027-01-02').saved,30000);
 const pending={...after,transactions:after.transactions.map(t=>({...t,status:'pending'}))};
 assert.equal(goalProgress(pending,p,'2027-01-02').saved,20000);
});
test('interface : titre et montant éditables, règle Épargne, un ajout en bas et fermeture du panneau',()=>{
 const src=readFileSync(new URL('../JalonDeux.tsx',import.meta.url),'utf8'),sheet=readFileSync(new URL('../src/design/AlertPanel.tsx',import.meta.url),'utf8');
 const list=src.slice(src.indexOf('function PocketList'),src.indexOf('function Expense(')),goal=src.slice(src.indexOf('function GoalForm'),src.indexOf('function RulePicker'));
 assert.doesNotMatch(list,/Mes pochettes/);assert.ok(list.indexOf('＋ Ajouter')>list.indexOf('row.view.pockets.map'));
 assert.match(goal,/saveTransferGoal/);assert.doesNotMatch(goal,/RulePicker|Total à garder|À ajouter par paie/);assert.match(goal,/InlineAmount/);
 assert.match(sheet,/onMoveShouldSetPanResponderCapture/);assert.match(sheet,/editableTitle.placeholder/);assert.doesNotMatch(sheet,/Modifier le nom/);
});

test('migration 12 désactive uniquement l’alimentation future et préserve le solde réservé et la paie historique',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  for(const m of MIGRATIONS.filter(x=>x.version<=11))db.exec(m.sql);db.exec('PRAGMA user_version=11');
  const r=new SqliteAlfredRepository({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});
  const day='2027-01-01',id=await createTestAccount(r,'Compte fictif',100000,day);
  await r.setSalary({accountId:id,monthlyCents:100000});
  await saveGoal(r,id,{id:'g',name:'Objectif',target:100000,step:10000,saved:20000,words:[]},day,true);
  await r.confirmSalaryPeriod(id,day,'2027-01','2027-02-01');
  const before=await r.loadAll(),p=before.pockets.find(p=>p.id==='g'),saved=goalProgress(before,p,day).saved;
  await r.migrate();
  const after=await r.loadAll(),q=after.pockets.find(p=>p.id==='g');
  assert.equal(q.paydayFundingCents,0);assert.equal(goalProgress(after,q,day).saved,saved);
  assert.deepEqual(after.allocations,before.allocations);assert.deepEqual(after.renewals,before.renewals);
 }finally{db.close();}
});
