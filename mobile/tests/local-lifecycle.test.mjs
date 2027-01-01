import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {LiveRepository} from '../src/data/liveBank.ts';
import {LocalBudgetLifecycle,displayedMonth} from '../src/data/localRefresh.ts';
import {createTestAccount,recordExpense,reservationView,monthlyBudgetPortfolio} from '../src/data/reservation.ts';
import {saveEnvelope,reassign,envelopeFigures} from '../src/data/envelopes.ts';
import {saveGoal,goalProgress} from '../src/data/goals.ts';
import {saveBudgetPrefs,associateSalaryCredit,dailyBudget,budgetMonthLabel} from '../src/data/dailyBudget.ts';
import {budgetDistribution} from '../src/data/budgetDistribution.ts';
import {estimatePurchase} from '../src/data/expenseEstimate.ts';
import {monthlyAnalysis,portfolioOutlook,saveCashflow,eraseCashflow,stopCashflow,linkCashflow,recordManualCredit,eraseManualCredit,editManualOperation,cashflowOccurrences} from '../src/data/parity.ts';
import {bookTransfer,eraseTransfer} from '../src/data/bookedTransfers.ts';
import {createBook,saveBookRate,bookOutlook} from '../src/data/savingsBook.ts';
import {annualOutlook} from '../src/data/provisions.ts';
const d0='2026-12-26';
async function setup(){
 const db=new DatabaseSync(':memory:'),r=new LiveRepository({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});
 await r.enableLive();let day=d0,snapshot=null,versions=0;const lifecycle=new LocalBudgetLifecycle(r,()=>day,s=>{snapshot=s;versions++});
 const apply=async fn=>{const before=versions,res=await lifecycle.mutate(fn,day);assert.deepEqual(res,{applied:true,dayChanged:false});assert.equal(versions,before+1);assert.equal(snapshot.day,day);assert.deepEqual(snapshot.data,await r.loadAll());return snapshot};
 return {r,db,lifecycle,apply,get snapshot(){return snapshot},get versions(){return versions},setDay:x=>day=x};
}
const pocket=(id,budget,frequency='monthly',calendarRule)=>({id,name:id,budget,frequency,calendarRule,words:[]});
const calc=(s,id)=>{
 const {data,prefs,day}=s,portfolio=monthlyBudgetPortfolio(data,day),donut=budgetDistribution(data,day,prefs.pocketRules,prefs.operationRules,prefs.paydaySchedule);
 assert.equal(donut.remaining,portfolio.available);assert.equal(donut.real,portfolio.real);assert.equal(donut.slices.reduce((n,x)=>n+x.amount,0),portfolio.real+donut.spent);
 return {portfolio,donut,view:reservationView(data,id,day),weather:dailyBudget(data,id,day,prefs.dailyGoalEuros*100,prefs.paydaySchedule),forecast:portfolioOutlook(data,day,prefs.forecastHorizonMonths,prefs.paydaySchedule),analysis:monthlyAnalysis(data,day.slice(0,7),null,day,prefs.pocketRules,prefs.operationRules)};
};
test('real SQLite lifecycle: accounts, pocket CRUD, operation assignment/rule, goal, salary, calendar and forecast recalculated from same published snapshot',async()=>{
 const x=await setup();try{
 let a,b;await x.apply(async r=>{a=await createTestAccount(r,'A',100000,d0)});assert.equal(calc(x.snapshot,a).portfolio.available,100000);
 await x.apply(async r=>{b=await createTestAccount(r,'B',30000,d0)});assert.equal(calc(x.snapshot,a).portfolio.available,130000);
 await x.apply(r=>saveEnvelope(r,a,pocket('courses',20000),d0,true));assert.equal(calc(x.snapshot,a).portfolio.available,110000);
 await x.apply(r=>saveBudgetPrefs(r,{pocketRules:{courses:'Besoins'}}));assert.equal(calc(x.snapshot,a).donut.slices.find(s=>s.label==='Besoins').amount,20000);
 await x.apply(r=>recordExpense(r,a,'courses',6000,'Repas',d0,'debit','Alimentation'));let c=calc(x.snapshot,a);assert.equal(c.view.real,94000);assert.equal(c.view.totalReservedCents,14000);assert.equal(c.portfolio.available,110000);assert.equal(c.analysis.expense,6000);
 await x.apply(async r=>{await reassign(r,a,'debit',null,d0);await saveBudgetPrefs(r,{operationRules:{debit:'Envies'}})});c=calc(x.snapshot,a);assert.equal(c.view.totalReservedCents,20000);assert.equal(c.portfolio.available,104000);assert.deepEqual(c.analysis.rules,[{label:'Envies',cents:6000}]);assert.equal(c.donut.slices.find(s=>s.label==='Envies').spent,6000);
 await x.apply(r=>saveEnvelope(r,a,pocket('courses',25000),d0,false));assert.equal(calc(x.snapshot,a).view.totalReservedCents,25000);
 await x.apply(r=>r.removeCreated('pocket',a,'courses'));assert.equal(calc(x.snapshot,a).view.totalReservedCents,0);assert.equal(calc(x.snapshot,a).analysis.expense,6000);
 await x.apply(async r=>{await r.setSalary({accountId:a,monthlyCents:100000});await saveBudgetPrefs(r,{dailyGoalEuros:10,paydaySchedule:{accountId:a,dayOfMonth:25},forecastHorizonMonths:6})});c=calc(x.snapshot,a);assert.equal(c.weather.payday,'2027-01-25');assert.equal(c.weather.goalCents,1000);assert.equal(c.forecast.length,6);
 await x.apply(r=>saveGoal(r,a,{id:'goal',name:'Objectif',target:100000,saved:5000,step:10000,words:[]},d0,true));assert.equal(goalProgress(x.snapshot.data,x.snapshot.data.pockets[0],d0).saved,5000);
 await x.apply(r=>saveEnvelope(r,a,pocket('year',10800,'yearly','A06-01'),d0,true));await x.apply(r=>saveEnvelope(r,a,pocket('week',3000,'weekly','W1'),d0,true));
 await x.apply(r=>r.confirmSalaryPeriod(a,d0,'2027-01','2027-01-25'));let annual=x.snapshot.data.pockets.find(p=>p.id==='year');assert.equal(annualOutlook(x.snapshot.data,annual,d0,0).reserved,900);assert.equal(goalProgress(x.snapshot.data,x.snapshot.data.pockets.find(p=>p.id==='goal'),d0).saved,15000);
 const confirmed=x.snapshot;await x.apply(r=>r.confirmSalaryPeriod(a,d0,'2027-01','2027-01-25'));assert.deepEqual(x.snapshot.data,confirmed.data);
 await x.apply(r=>r.cancelMonthly(a,'2027-01'));assert.equal(annualOutlook(x.snapshot.data,annual,d0,0).reserved,0);
 const oldReal=calc(x.snapshot,a).view.real;const estimate=estimatePurchase(x.snapshot.data,a,null,1000,d0,x.snapshot.prefs.paydaySchedule);assert.equal(estimate.after.real,oldReal-1000);assert.equal(calc(x.snapshot,a).view.real,oldReal);
 await x.apply(r=>saveBudgetPrefs(r,{hiddenAccountIds:[b]}));assert.equal(calc(x.snapshot,a).portfolio.rows.length,2);
 await x.apply(async r=>r.updateAccount({...((await r.loadAll()).accounts.find(q=>q.id===b)),excludedFromBudget:true}));assert.equal(calc(x.snapshot,a).portfolio.rows.length,1);assert.equal(calc(x.snapshot,a).forecast[0].rows.length,1);
 await x.apply(r=>r.deleteAccountCascade(b,'SUPPRIMER'));assert.equal(x.snapshot.data.accounts.length,1);assert.deepEqual(x.snapshot.prefs.hiddenAccountIds,[]);
 }finally{x.db.close()}
});
test('local lifecycle: manual credit/edit/delete, transfer, book rate, plan CRUD/link/stop, all use same published snapshot',async()=>{
 const x=await setup();try{
 let a,b;await x.apply(async r=>{a=await createTestAccount(r,'A',100000,d0);b=await createBook(r,'Livret',50000,d0,200)});
 await x.apply(r=>recordManualCredit(r,a,'Prime',20000,d0,d0,'credit'));assert.equal(calc(x.snapshot,a).view.real,120000);
 await x.apply(r=>editManualOperation(r,'credit','Prime','',25000,d0,d0));assert.equal(calc(x.snapshot,a).analysis.income,25000);
 await x.apply(r=>bookTransfer(r,{id:'tr',date:d0,label:'Épargne',amountCents:10000,fromAccountId:a,toAccountId:b},d0));assert.equal(calc(x.snapshot,a).portfolio.available,115000);assert.equal(calc(x.snapshot,a).portfolio.savings,60000);
 await x.apply(r=>eraseTransfer(r,'tr',a,d0));assert.equal(calc(x.snapshot,a).portfolio.available,125000);
 const book=()=>bookOutlook(x.snapshot.data,x.snapshot.data.accounts.find(p=>p.id===b),d0,10000).interest,old=book();await x.apply(r=>saveBookRate(r,b,'2027-07-01',400));assert.ok(book()>old);await x.apply(r=>saveBookRate(r,b,'2027-07-01',null));assert.equal(book(),old);
 const plan={id:'flow-bonus',accountId:a,label:'Prime',kind:'income',amountCents:25000,startDate:'2027-01-05',endDate:'2027-01-05',intervalMonths:1};
 const baseline=calc(x.snapshot,a).forecast[0].available;await x.apply(r=>saveCashflow(r,plan));assert.equal(calc(x.snapshot,a).forecast[0].available,baseline+25000);
 await x.apply(r=>saveCashflow(r,{...plan,amountCents:30000},true));assert.equal(calc(x.snapshot,a).forecast[0].available,baseline+30000);
 await x.apply(r=>saveCashflow(r,plan,true));const o=cashflowOccurrences(x.snapshot.data,d0,'2027-01-31')[0];
 await x.apply(r=>linkCashflow(r,o.id,'credit',d0));assert.equal(calc(x.snapshot,a).forecast[0].available,baseline);assert.equal(calc(x.snapshot,a).view.real,125000);
 await x.apply(r=>linkCashflow(r,o.id,'credit',d0,undefined,true));await x.apply(r=>eraseCashflow(r,plan.id));assert.equal(calc(x.snapshot,a).forecast[0].available,baseline);
 await x.apply(r=>eraseManualCredit(r,'credit'));assert.equal(calc(x.snapshot,a).view.real,100000);
 const recurring={...plan,id:'flow-recurring',startDate:d0,endDate:undefined};await x.apply(r=>saveCashflow(r,recurring));await x.apply(r=>stopCashflow(r,recurring.id,d0));assert.equal(x.snapshot.data.recurring.find(f=>f.id===recurring.id).endDate,d0);
 }finally{x.db.close()}
});
test('bank import, pay association, manual exclusion/restore, rules, historical-only and review share local lifecycle without double debit',async()=>{
 const x=await setup();try{
 const key='A'.repeat(43),id='eb:'+key,entry={id:'B'.repeat(43),date:d0,label:'Salaire',cents:100000},statement={key,currency:'EUR',institution:'Banque fictive',accountName:'B',from:'2026-12-01',asOf:d0,balance:100000,entries:[entry],balanceKind:'available',balanceType:'ITAV',observedAt:d0+'T10:00:00Z'};
 await x.apply(async r=>{await r.importStatement(statement)});const salary=x.snapshot.data.transactions[0].id;
 await x.apply(async r=>{await r.setSalary({accountId:id,monthlyCents:100000});await saveBudgetPrefs(r,{paydaySchedule:{accountId:id,dayOfMonth:28}})});
 await x.apply(r=>associateSalaryCredit(r,salary,id,d0,28));let c=calc(x.snapshot,id);assert.equal(c.weather.initialSource,'linked');assert.equal(budgetMonthLabel(d0,c.weather.payday),'Janvier 2027');
 await x.apply(r=>saveEnvelope(r,id,{...pocket('food',20000),words:['Courses']},d0,true));
 const debit={id:'C'.repeat(43),date:d0,label:'Courses',cents:-6000};const n={...statement,balance:94000,entries:[entry,debit],observedAt:d0+'T11:00:00Z'};
 await x.apply(async r=>{await r.importStatement(n)});c=calc(x.snapshot,id);assert.equal(c.view.real,94000);assert.equal(c.view.totalReservedCents,14000);assert.equal(c.view.unallocatedCents,80000);
 const payment=x.snapshot.data.transactions.find(t=>t.amountCents<0).id;
 await x.apply(r=>r.markCustomMovement(payment,true));c=calc(x.snapshot,id);assert.equal(c.view.real,94000);assert.equal(c.view.totalReservedCents,20000);assert.equal(c.analysis.expense,0);
 await x.apply(r=>r.markCustomMovement(payment,false));assert.equal(calc(x.snapshot,id).view.totalReservedCents,14000);
 await x.apply(async r=>{await r.importHistorical({historyOnly:true,key,institution:statement.institution,accountName:statement.accountName,currency:'EUR',from:'2026-11-01',to:'2026-11-30',metadataVersion:1,entries:[{id:'D'.repeat(43),label:'Historique',cents:-500,date:'2026-11-05'}]})});assert.equal(calc(x.snapshot,id).view.real,94000);assert.equal(x.snapshot.data.bankHistoryOnlyIds.length,1);
 await x.apply(async r=>{await r.importStatement(n)});assert.equal(calc(x.snapshot,id).view.real,94000);assert.equal(x.snapshot.data.transactions.length,3);
 // Reference-less candidate requires human review when multiple identical observations exist.
 const obs={reference:null,fingerprint:'Z'.repeat(43),duplicate:false,date:d0,dateSource:'booking',cents:-1000,label:'Doute'};
 await x.apply(async r=>{await r.importStatement({...n,entries:[],metadataVersion:1,reconcileVersion:3,observations:[{...obs,reference:entry.id,fingerprint:'E'.repeat(43),cents:100000,label:'Salaire'},{...obs,reference:debit.id,fingerprint:'F'.repeat(43),cents:-6000,label:'Courses'},obs,obs],observedAt:d0+'T12:00:00Z'})});
 const slot=x.snapshot.data.bankReconciliation[id].slots.find(s=>s.status==='pending');
 await x.apply(r=>r.resolveBankReview(id,slot.id,'ignore'));assert.equal(calc(x.snapshot,id).view.real,94000);
 await x.apply(r=>r.resolveBankReview(id,slot.id,'restore'));assert.equal(calc(x.snapshot,id).view.real,94000);
 await x.apply(r=>r.resolveBankReview(id,slot.id,'distinct'));assert.equal(calc(x.snapshot,id).view.real,94000);assert.equal(x.snapshot.data.transactions.length,4);
 }finally{x.db.close()}
});
test('midnight and queued actions: stale manual forms are never written, provider commit uses real timestamp, calendar refresh is idempotent',async()=>{
 const x=await setup();try{let a;await x.apply(async r=>{a=await createTestAccount(r,'A',100000,d0)});await x.apply(r=>saveEnvelope(r,a,pocket('week',20000,'weekly','W1'),d0,true));
 const p=x.lifecycle.mutate(async r=>{await r.setSalary({accountId:a,monthlyCents:10000});x.setDay('2026-12-28')},d0);const stale=x.lifecycle.mutate(async()=>{throw Error('must not execute')},d0);const bank=x.lifecycle.mutate(async r=>{await saveBudgetPrefs(r,{dailyGoalEuros:10})});
 assert.equal((await p).applied,true);assert.equal((await stale).dayChanged,true);assert.equal((await bank).applied,true);assert.equal(x.snapshot.day,'2026-12-28');assert.equal(x.snapshot.data.calendarOpenings.length,1);assert.equal(x.snapshot.prefs.dailyGoalEuros,10);
 const stable=x.snapshot;await x.lifecycle.refresh();assert.deepEqual(x.snapshot,stable);
 assert.equal(displayedMonth('2027-01-01',null),'2027-01');assert.equal(displayedMonth('2027-01-01','2026-12'),'2026-12');
 // Partial write errors still publish actual database state, preventing stale UI.
 const failed=await x.lifecycle.mutate(async r=>{await saveBudgetPrefs(r,{dailyGoalEuros:20});throw Error('second step')});assert.equal(failed.applied,false);assert.equal(failed.mutationError.message,'second step');assert.equal(x.snapshot.prefs.dailyGoalEuros,20);
 }finally{x.db.close()}
});
test('actual Android entry publishes one composite snapshot and uses same lane for manual mutations, bank import, historical import and local refresh',()=>{
 const screen=readFileSync(new URL('../JalonDeux.tsx',import.meta.url),'utf8'),panel=readFileSync(new URL('../LiveBankPanel.tsx',import.meta.url),'utf8');
 assert.match(screen,/setSnapshot\(s\)/);assert.doesNotMatch(screen,/setData\(|setPrefs\(|setDay\(/);
 assert.match(screen,/lane\.mutate\(async r=>\{[\s\S]*?await fn\(r\);\s*\},bank\?undefined:day\)/);
 assert.match(screen,/lifecycle\.current\.refresh\(\)/);
 assert.match(screen,/saveLocal\(async r=>\{n=await r\.importStatement\(statement\);\}/);
 assert.match(screen,/saveLocal\(async r=>\{n=await r\.importHistorical\(statement,mode\);\}/);
 assert.match(panel,/localAccess\(r=>r\.claimBankRead\(a\.key\)\)/);
 assert.doesNotMatch(panel,/await repo\./);
 assert.match(screen,/forecastPresentation\(data,day,prefs\.forecastHorizonMonths,prefs\.paydaySchedule,projection\)/);
 const shared=readFileSync(new URL('../src/design/presentationProjection.ts',import.meta.url),'utf8');assert.match(shared,/cycleOutlook\(data,day,count,schedule,projection\)/);
});
test('payday configuration updates future calendar estimates and confirmed reserves stay unchanged',async()=>{
 const x=await setup();try{let a;await x.apply(async r=>{a=await createTestAccount(r,'A',100000,d0);await r.setSalary({accountId:a,monthlyCents:100000})});await x.apply(r=>saveEnvelope(r,a,pocket('annual',12000,'yearly','A01-15'),d0,true));await x.apply(r=>saveGoal(r,a,{id:'goal',name:'Goal',target:30000,saved:0,step:10000,words:[]},d0,true));
 const estimates=()=>{const {data,day,prefs}=x.snapshot,annual=data.pockets.find(p=>p.id==='annual'),goal=data.pockets.find(p=>p.id==='goal'),weather=dailyBudget(data,a,day,0,prefs.paydaySchedule);return [annualOutlook(data,annual,day,0,weather.payday,prefs.paydaySchedule.dayOfMonth),goalProgress(data,goal,day,weather.payday,prefs.paydaySchedule.dayOfMonth),weather.payday,calc(x.snapshot,a).forecast]};
 await x.apply(r=>saveBudgetPrefs(r,{paydaySchedule:{accountId:a,dayOfMonth:5}}));const first=estimates();await x.apply(r=>saveBudgetPrefs(r,{paydaySchedule:{accountId:a,dayOfMonth:20}}));const second=estimates();
 assert.equal(first[2],'2027-01-05');assert.equal(second[2],'2027-01-20');assert.equal(first[0].shortfall,11000);assert.equal(second[0].shortfall,12000);assert.notEqual(first[1].estimate,second[1].estimate);assert.notDeepEqual(first[3],second[3]);assert.deepEqual(x.snapshot.data.renewals??[],[]);assert.equal(calc(x.snapshot,a).view.real,100000);assert.equal(calc(x.snapshot,a).view.totalReservedCents,0);
 }finally{x.db.close()}
});
test('failed snapshot after a successful write is retried without repeating the mutation; access serialized with writes',async()=>{
 let prefs='{}',fail=true,calls=[],published=[];const fake={refreshCalendar:async()=>{calls.push('calendar');if(fail)throw Error('temporary SQLite error')},loadAll:async()=>({}),listTestCopies:async()=>{throw Error('lecture historique inutile')},getPreferencesJson:async()=>prefs};
 const l=new LocalBudgetLifecycle(fake,()=>d0,s=>published.push(s));const mutation=l.mutate(async()=>{calls.push('write');prefs='{"dailyGoalEuros":50}';}),access=l.access(async()=>calls.push('access'));
 const result=await mutation;assert.equal(result.applied,true);assert.match(result.refreshError.message,/SQLite/);await access;assert.deepEqual(calls,['write','calendar','access']);assert.equal(published.length,0);fail=false;await l.refresh();assert.equal(published[0].prefs.dailyGoalEuros,50);assert.equal(calls.filter(x=>x==='write').length,1);
});
test('calendar uses Paris civil date consistently with banking backend',async()=>{const {parisBudgetDay}=await import('../src/data/localRefresh.ts');assert.equal(parisBudgetDay(new Date('2026-12-31T23:10:00Z')),'2027-01-01');assert.equal(parisBudgetDay(new Date('2027-07-01T22:10:00Z')),'2027-07-02');});
test('custom filter and reversal, account rename and visual prefs invalidate the same snapshot with no network',async()=>{
 const x=await setup();try{
 const key='Q'.repeat(43),id='eb:'+key,line={id:'R'.repeat(43),date:d0,label:'Mouvement interne exemple',cents:-1000};
 await x.apply(async r=>{await r.importStatement({key,currency:'EUR',institution:'Banque fictive',accountName:'B',from:'2026-12-01',asOf:d0,balance:50000,entries:[line],balanceKind:'available',balanceType:'ITAV',observedAt:d0+'T10:00:00Z'})});
 const t=x.snapshot.data.transactions[0],rule={id:'custom-filter',accountId:id,field:'libelle',value:'Mouvement interne exemple',operator:'exact',direction:'out'};
 await x.apply(r=>r.addCustomMovementRule(rule,[t.id]));assert.equal(calc(x.snapshot,id).analysis.expense,0);assert.equal(x.snapshot.data.bankInternalMovements[0].id,t.id);assert.equal(calc(x.snapshot,id).view.real,50000);
 await x.apply(r=>r.removeCustomMovementRule(rule.id));assert.equal(calc(x.snapshot,id).analysis.expense,1000);assert.equal(x.snapshot.data.transactions[0].id,t.id);
 await x.apply(async r=>r.updateAccount({...((await r.loadAll()).accounts.find(a=>a.id===id)),name:'Renommé'}));assert.equal(calc(x.snapshot,id).forecast[0].rows[0].name,'Renommé');
 await x.apply(r=>saveBudgetPrefs(r,{lightTheme:true,hideAmounts:true,hideNavLabels:true,transLimit:2}));assert.deepEqual([x.snapshot.prefs.lightTheme,x.snapshot.prefs.hideAmounts,x.snapshot.prefs.hideNavLabels,x.snapshot.prefs.transLimit],[true,true,true,2]);assert.equal(calc(x.snapshot,id).view.real,50000);
 }finally{x.db.close()}
});
