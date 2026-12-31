import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {createTestAccount,reservationView} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {saveGoal} from '../src/data/goals.ts';
import {estimatePurchase} from '../src/data/expenseEstimate.ts';
const day='2026-12-26';
async function setup(){
 const r=new MemoryAlfredRepository(),id=await createTestAccount(r,'Exemple',100000,day);
 await saveEnvelope(r,id,{id:'courses',name:'Courses',budget:20000,frequency:'monthly',words:['Carrefour']},day,true);
 return {r,id};
}
test('dépense libre ou depuis une pochette, sans modifier les faits réels',async()=>{
 const {r,id}=await setup(),d=await r.loadAll(),copy=JSON.stringify(d);
 const free=estimatePurchase(d,id,null,8000,day);
 assert.deepEqual(free.before,{real:100000,reserved:20000,available:80000});
 assert.deepEqual(free.after,{real:92000,reserved:20000,available:72000});
 // Secondary/no-salary accounts now use the same civil-cycle horizon as their budget card.
 assert.deepEqual(free.daily,{days:6,payday:null,before:13333,after:12000});
 const pocket=estimatePurchase(d,id,'courses',8000,day);
 assert.deepEqual(pocket.after,{real:92000,reserved:12000,available:80000});
 assert.equal(pocket.pocket.after,12000);
 const over=estimatePurchase(d,id,'courses',25000,day);
 assert.deepEqual(over.after,{real:75000,reserved:0,available:75000});
 assert.equal(over.pocket.overflow,5000);
 assert.equal(JSON.stringify(d),copy);assert.deepEqual(await r.loadAll(),d);
});
test('solde disponible bancaire de référence et historique seul ignorés par le calcul; aucune déduction double',async()=>{
 const {r,id}=await setup(),old=await r.loadAll();
 const ref={amountCents:65000,asOf:day,observedAt:day+'T10:00:00Z',balanceType:'ITAV'};
 const d={...old,bankBalanceReferences:{[id]:ref},transactions:[{id:'historical',accountId:id,date:day,amountCents:-99999,label:'Ancien historique',source:'bank',status:'booked',externalId:'X'.repeat(43),pocketAssignments:[]}],bankHistoryOnlyIds:['historical']};
 const v=estimatePurchase(d,id,'courses',8000,day);
 assert.deepEqual(v.before,{real:65000,reserved:20000,available:45000});
 assert.deepEqual(v.after,{real:57000,reserved:12000,available:45000});
 assert.equal(d.bankBalanceReferences[id].amountCents,65000);
 assert.equal(reservationView(d,id,day).real,65000);
 const negative=estimatePurchase(d,id,null,66000,day);
 assert.equal(negative.after.real,-1000);assert.equal(negative.after.available,-21000);
});
test('marge quotidienne jusqu’à veille de la prochaine paie confirmée ou horizon du compte, sans inventer de salaire',async()=>{
 const {r,id}=await setup(),other=await createTestAccount(r,'Autre',40000,day);
 await r.setSalary({accountId:id,monthlyCents:100000});
 await r.confirmSalaryPeriod(id,day,'2027-01','2026-12-30');
 const d=await r.loadAll(),v=estimatePurchase(d,id,null,8000,day);
 assert.deepEqual(v.daily,{days:4,payday:'2026-12-30',before:20000,after:18000});
 assert.deepEqual(estimatePurchase(d,other,null,8000,day).daily,{days:4,payday:null,before:10000,after:8000});
 assert.throws(()=>estimatePurchase(d,other,'courses',8000,day),/Pochette/);
 assert.throws(()=>estimatePurchase(d,id,null,-100,day));assert.throws(()=>estimatePurchase(d,id,null,0,day));
 assert.throws(()=>estimatePurchase(d,id,null,1.2,day));assert.throws(()=>estimatePurchase(d,id,null,100,'2026-02-30'));
});
test('semaine à venir protégée et objectif d’épargne capé dans le scénario',async()=>{
 const {r,id}=await setup();
 await saveEnvelope(r,id,{id:'hebd',name:'Hebdo',budget:10000,frequency:'weekly',calendarRule:'W1',words:[]},day,true);
 await saveGoal(r,id,{id:'goal',name:'Vacances',target:100000,saved:5000,step:0,words:[]},day,true);
 await r.setSalary({accountId:id,monthlyCents:100000});
 await r.confirmSalaryPeriod(id,day,'2027-01','2027-01-26');
 const d=await r.loadAll();
 const weekly=estimatePurchase(d,id,'hebd',15000,day);
 assert.ok(weekly.pocket.protected>0);assert.equal(weekly.pocket.overflow,5000);
 assert.equal(weekly.after.reserved,weekly.before.reserved-10000);
 const goal=estimatePurchase(d,id,'goal',8000,day);
 assert.equal(goal.pocket.after,0);assert.equal(goal.pocket.overflow,3000);
 assert.equal(goal.after.reserved,goal.before.reserved-5000);
});
test('SQLite : lecture estimée sans aucune écriture, mêmes données après réouverture et copies de test séparées',async()=>{
 const {DatabaseSync}=await import('node:sqlite');const {LiveRepository}=await import('../src/data/liveBank.ts');
 const db=new DatabaseSync(':memory:'),adapter={execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}};
 const r=new LiveRepository(adapter);await r.enableLive();
 const key='E'.repeat(43),id='eb:'+key,entry={id:'X'.repeat(43),date:day,cents:-1000,label:'Carrefour'};
 await r.importStatement({key,currency:'EUR',institution:'Banque fictive',accountName:'Test',from:'2026-12-01',asOf:day,balance:100000,entries:[entry],balanceKind:'available',balanceType:'ITAV',observedAt:day+'T10:00:00Z'});
 await saveEnvelope(r,id,{id:'courses',name:'Courses',budget:20000,frequency:'monthly',words:['Carrefour']},day,true);
 const initial=await r.loadAll();await r.addTestCopy(initial.transactions[0].id,day,day,'test-copy-check');
 const {saveBudgetPrefs,budgetPrefs}=await import('../src/data/dailyBudget.ts');await saveBudgetPrefs(r,{dailyGoalEuros:20,forecastHorizonMonths:24});
 const before=await r.loadAll(),copies=await r.listTestCopies(),v=estimatePurchase(before,id,'courses',8000,day);
 assert.deepEqual(v.after,{real:92000,reserved:12000,available:80000});
 const reopened=new LiveRepository(adapter);await reopened.enableLive();
 assert.deepEqual(await reopened.loadAll(),before);assert.deepEqual(await reopened.listTestCopies(),copies);assert.deepEqual(budgetPrefs(await reopened.getPreferencesJson()),{dailyGoalEuros:20,forecastHorizonMonths:24});
});
