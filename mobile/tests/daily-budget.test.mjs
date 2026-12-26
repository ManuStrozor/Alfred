import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {createTestAccount} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {forecastMonths} from '../src/data/budgetTools.ts';
import {dailyBudget,budgetPrefs,saveBudgetPrefs} from '../src/data/dailyBudget.ts';
const day='2026-12-26';
async function setup(){const r=new MemoryAlfredRepository(),id=await createTestAccount(r,'Exemple',100000,day);await saveEnvelope(r,id,{id:'courses',name:'Courses',budget:20000,frequency:'monthly',words:[]},day,true);await r.setSalary({accountId:id,monthlyCents:100000});return {r,id};}
test('forecast horizon 1 through 24, unchanged first 3/6 and no writes',async()=>{const {r}=await setup(),d=await r.loadAll();const p=forecastMonths(d,day,24);assert.equal(p.months.length,24);assert.deepEqual(p.months.slice(0,3),forecastMonths(d,day,3).months);assert.deepEqual(p.months.slice(0,6),forecastMonths(d,day,6).months);assert.equal(forecastMonths(d,day,1).months.length,1);for(const n of [0,25,1.5,NaN])assert.throws(()=>forecastMonths(d,day,n));assert.deepEqual(await r.loadAll(),d);});
test('météo GAS indépendante de l’objectif, mois civil explicite si jour inconnu, puis cycle confirmé',async()=>{
 const {r,id}=await setup();let d=await r.loadAll();
 const calendar=dailyBudget(d,id,day,10000);assert.equal(calendar.payday,null);assert.equal(calendar.cycleKind,'calendar');assert.equal(calendar.days,6);assert.equal(calendar.margin,13333);assert.equal(calendar.initial,80000);assert.equal(calendar.weather.label,'Grand soleil');
 await r.confirmSalaryPeriod(id,day,'2027-01','2026-12-30');d=await r.loadAll();
 const v=dailyBudget(d,id,day,10000);assert.equal(v.days,4);assert.equal(v.margin,20000);assert.equal(v.runway,8);assert.equal(v.goalMet,true);assert.equal(v.weather.label,'Soleil');
 const tight=dailyBudget(d,id,day,30000);assert.equal(tight.goalMet,false);assert.equal(tight.runway,2);assert.equal(tight.weather.label,'Soleil');
 assert.deepEqual(dailyBudget(d,id,day,0).weather,v.weather);assert.deepEqual(await r.loadAll(),d);
});
test('objectifs et horizon persistés sans écraser d’autres réglages, valeurs bornées',async()=>{const {r}=await setup();await r.setPreferencesJson(JSON.stringify({lightTheme:true,custom:'keep'}));await saveBudgetPrefs(r,{dailyGoalEuros:25});await saveBudgetPrefs(r,{forecastHorizonMonths:24});assert.deepEqual(budgetPrefs(await r.getPreferencesJson()),{dailyGoalEuros:25,forecastHorizonMonths:24,lightTheme:true});assert.deepEqual(JSON.parse(await r.getPreferencesJson()),{lightTheme:true,custom:'keep',dailyGoalEuros:25,forecastHorizonMonths:24});await assert.rejects(saveBudgetPrefs(r,{forecastHorizonMonths:25}));await assert.rejects(saveBudgetPrefs(r,{dailyGoalEuros:2.5}));await saveBudgetPrefs(r,{lightTheme:false});assert.equal(budgetPrefs(await r.getPreferencesJson()).lightTheme,false);assert.deepEqual(budgetPrefs('invalid'),{dailyGoalEuros:0,forecastHorizonMonths:3});});
test('24 mois : semaines et annuel, mêmes six premiers mois, pas de mutation',async()=>{
 const {r,id}=await setup();
 await saveEnvelope(r,id,{id:'hebd',name:'Hebdo',budget:10000,frequency:'weekly',calendarRule:'W1',words:[]},day,true);
 await saveEnvelope(r,id,{id:'annuel',name:'Assurance',budget:60000,frequency:'yearly',calendarRule:'A06-01',words:[]},day,true);
 await r.confirmSalaryPeriod(id,day,'2027-01','2027-01-26');const d=await r.loadAll();
 const p=forecastMonths(d,day,24);assert.equal(p.months.length,24);
 assert.deepEqual(p.months.slice(0,6),forecastMonths(d,day,6).months);
 assert.ok(p.months.some(m=>m.recurring>0));assert.deepEqual(await r.loadAll(),d);
});
test('jour de paie estimé sans confirmation, aucun revenu ni provision fictive; compte distinct',async()=>{
 const {r,id}=await setup(),other=await createTestAccount(r,'Autre',40000,day);
 const before=await r.loadAll(),schedule={accountId:id,dayOfMonth:31};
 const v=dailyBudget(before,id,day,10000,schedule);
 const {estimatePurchase}=await import('../src/data/expenseEstimate.ts');assert.equal(estimatePurchase(before,id,null,8000,day,schedule).daily.after,14400);
 assert.equal(v.payday,'2026-12-31');assert.equal(v.days,5);assert.equal(v.margin,16000);assert.equal(v.estimated,true);
 assert.equal(dailyBudget(before,id,day,0,schedule).margin,16000);assert.equal(dailyBudget(before,id,day,0,schedule).weather.label,v.weather.label);
 assert.equal(dailyBudget(before,other,day,10000,schedule).margin,null);
 assert.equal(dailyBudget(before,id,'2027-02-26',10000,schedule).payday,'2027-02-28');
 assert.equal(dailyBudget(before,id,'2027-02-28',10000,schedule).payday,'2027-03-31');
 assert.equal(dailyBudget(before,id,'2028-02-28',10000,schedule).payday,'2028-02-29');
 assert.deepEqual(await r.loadAll(),before);
});
test('date confirmée future prioritaire, ancienne échéance passée reportée sans renouveler',async()=>{
 const {r,id}=await setup();
 await r.confirmSalaryPeriod(id,day,'2027-01','2026-12-30');const before=await r.loadAll();
 assert.equal(dailyBudget(before,id,day,10000,{accountId:id,dayOfMonth:31}).payday,'2026-12-30');
 const old=dailyBudget(before,id,'2027-01-03',10000);
 assert.equal(old.payday,'2027-01-30');assert.equal(old.estimated,true);
 assert.deepEqual(await r.loadAll(),before);
});
test('paie réelle déjà importée : lien explicite persistant, crédit et provisions inchangés',async()=>{
 const {associateSalaryCredit,eligibleSalaryCredit,suggestedSalaryCredit}=await import('../src/data/dailyBudget.ts');
 const {DatabaseSync}=await import('node:sqlite');const {LiveRepository}=await import('../src/data/liveBank.ts');
 const db=new DatabaseSync(':memory:'),adapter={execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}};
 const r=new LiveRepository(adapter);await r.enableLive();
 const key='E'.repeat(43),id='eb:'+key,entry={id:'X'.repeat(43),date:'2026-12-24',cents:100000,label:'Salaire fictif'},other={id:'Y'.repeat(43),date:'2026-12-24',cents:-1000,label:'Achat fictif'};
 await r.importStatement({key,currency:'EUR',institution:'Banque fictive',accountName:'Test',from:'2026-12-01',asOf:day,balance:100000,entries:[entry,other],balanceKind:'available',balanceType:'ITAV',observedAt:day+'T10:00:00Z'});
 await r.setSalary({accountId:id,monthlyCents:100000});
 await saveEnvelope(r,id,{id:'courses',name:'Courses',budget:20000,frequency:'monthly',words:[]},day,true);
 const initial=await r.loadAll(),credit=initial.transactions.find(t=>t.amountCents>0),debit=initial.transactions.find(t=>t.amountCents<0);
 assert.ok(credit&&debit);assert.equal(suggestedSalaryCredit(initial,day).id,credit.id);assert.equal(suggestedSalaryCredit({...initial,transactions:initial.transactions.map(t=>({...t,label:'Virement ordinaire'}))},day),null);assert.ok(eligibleSalaryCredit(initial,id,credit.id,day));assert.equal(eligibleSalaryCredit(initial,id,debit.id,day),undefined);
 await assert.rejects(associateSalaryCredit(r,debit.id,id,day,26));
 await associateSalaryCredit(r,credit.id,id,day,24);
 const prefs=budgetPrefs(await r.getPreferencesJson());
 assert.equal(prefs.paydaySchedule.linkedCreditId,credit.id);assert.equal(suggestedSalaryCredit(initial,day,prefs.paydaySchedule),null);
 const v=dailyBudget(initial,id,day,0,prefs.paydaySchedule);assert.equal(v.payday,'2027-01-24');assert.equal(v.initialSource,'linked');assert.equal(v.initial,80000);assert.ok(v.weather);
 const early=dailyBudget(initial,id,day,0,{...prefs.paydaySchedule,dayOfMonth:31});assert.equal(early.payday,'2027-01-31');assert.equal(early.cycleStart,'2026-12-24');
 const suggested=dailyBudget(initial,id,day,0);assert.equal(suggested.cycleKind,'suggestion');assert.equal(suggested.payday,'2027-01-24');assert.equal(suggested.initialSource,'estimated');assert.equal(suggested.suggestedCreditId,credit.id);
 assert.deepEqual(await r.loadAll(),initial);
 const reopened=new LiveRepository(adapter);await reopened.enableLive();
 assert.deepEqual(budgetPrefs(await reopened.getPreferencesJson()),prefs);
 await associateSalaryCredit(reopened,credit.id,id,day,24);
 assert.deepEqual(await reopened.loadAll(),initial);
});
test('marge négative classée Tempête même sans objectif explicite',async()=>{
 const {r,id}=await setup();const d=await r.loadAll();
 const over={...d,bankBalanceReferences:{[id]:{amountCents:10000,asOf:day,observedAt:day+'T10:00:00Z'}}};
 const v=dailyBudget(over,id,day,0,{accountId:id,dayOfMonth:31});
 assert.ok(v.margin<0);assert.equal(v.weather.label,'Tempête');
});
