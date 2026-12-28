import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {createTestAccount,recordExpense,reservationView} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {saveGoal} from '../src/data/goals.ts';
import {budgetDistribution} from '../src/data/budgetDistribution.ts';
import {dailyBudget,budgetPrefs,saveBudgetPrefs} from '../src/data/dailyBudget.ts';
import {refreshLocalBudget} from '../src/data/localRefresh.ts';
const day='2026-12-26';
async function setup(){const r=new MemoryAlfredRepository(),id=await createTestAccount(r,'A',100000,'2026-12-01');return {r,id};}
test('donut : 4 catégories et reste, règles exactes sur deux comptes, dépense comptée une seule fois',async()=>{
 const {r,id}=await setup(),other=await createTestAccount(r,'B',40000,'2026-12-01');
 await saveEnvelope(r,id,{id:'food',name:'Courses',budget:20000,frequency:'monthly',words:[]},day,true);
 await saveEnvelope(r,id,{id:'fun',name:'Loisirs',budget:10000,frequency:'monthly',words:[]},day,true);
 await saveEnvelope(r,other,{id:'debt',name:'Dette',budget:5000,frequency:'monthly',words:[]},day,true);
 await saveGoal(r,other,{id:'saving',name:'Épargne',target:100000,saved:10000,step:0,words:[]},day,true);
 await recordExpense(r,id,'food',8000,'Aliments',day,'debit');
 const d=await r.loadAll(),result=budgetDistribution(d,day,{food:'Besoins',fun:'Envies',saving:'Épargne',debt:'Dette'});
 assert.deepEqual(result.slices.map(x=>[x.label,x.amount]),[['Besoins',20000],['Envies',10000],['Épargne',10000],['Dette',5000],['Reste',95000]]);
 assert.equal(result.real,132000);assert.equal(result.total,140000);assert.equal(result.spent,8000);assert.deepEqual(await r.loadAll(),d);
});
test('donut : réserves futures hebdomadaires et annuelles, non classé, déficit et vide',async()=>{
 const {r,id}=await setup();
 await saveEnvelope(r,id,{id:'weekly',name:'Hebdo',budget:10000,frequency:'weekly',calendarRule:'W1',words:[]},day,true);
 await saveEnvelope(r,id,{id:'year',name:'Assurance',budget:60000,frequency:'yearly',calendarRule:'A06-01',words:[]},day,true);
 await r.setSalary({accountId:id,monthlyCents:100000});await r.confirmSalaryPeriod(id,day,'2027-01','2027-01-26');
 const d=await r.loadAll(),v=budgetDistribution(d,day,{weekly:'Besoins'}),actual=reservationView(d,id,day);
 assert.equal(v.reserved,actual.totalReservedCents);assert.equal(v.remaining,actual.unallocatedCents);assert.ok(v.uncategorized>0);assert.equal(v.slices.reduce((n,x)=>n+x.amount,0),v.real+v.spent);
 const negative={...d,bankBalanceReferences:{[id]:{amountCents:1000,asOf:day,observedAt:day+'T10:00:00Z'}}},over=budgetDistribution(negative,day,{weekly:'Besoins'});
 assert.ok(over.remaining<0);assert.equal(over.slices.find(s=>s.label==='Reste').percent,null);assert.equal(over.total,over.reserved+over.spent);assert.equal(over.slices.reduce((n,s)=>n+s.amount,0),1000+over.spent);
 const empty=budgetDistribution(await new MemoryAlfredRepository().loadAll(),day);
 assert.equal(empty.total,0);assert.equal(empty.slices.length,5);assert.ok(empty.slices.every(s=>s.amount===0&&s.percent===null));
});
test('météo : budget de départ distinct du restant et objectif facultatif, salaire moyen hors solde',async()=>{
 const {r,id}=await setup();
 await saveEnvelope(r,id,{id:'food',name:'Courses',budget:20000,frequency:'monthly',words:[]},day,true);
 await r.setSalary({accountId:id,monthlyCents:100000});
 const d=await r.loadAll(),schedule={accountId:id,dayOfMonth:25},a=dailyBudget(d,id,day,0,schedule);
 assert.equal(a.initial,80000);assert.equal(a.cycleDays,31);assert.equal(a.days,30);assert.ok(a.weather);assert.equal(a.goalMet,null);
 const b=dailyBudget(d,id,day,30000,schedule);assert.equal(b.weather.label,a.weather.label);assert.equal(b.weather.ratio,a.weather.ratio);assert.equal(b.goalMet,false);
 // Simulate real free spending; the opening pace and pocket funding do not change.
 await recordExpense(r,id,null,70000,'Libre',day,'debit-free');
 const after=await r.loadAll(),c=dailyBudget(after,id,day,0,schedule);assert.equal(c.initial,80000);assert.equal(c.available,10000);assert.equal(c.weather.label,'Orage');assert.equal(c.initialPace,a.initialPace);
 assert.equal(reservationView(after,id,day).real,30000);
});
test('météo : budgets hebdomadaire/annuel/objectif et flux ponctuels font partie du rythme initial',async()=>{
 const {r,id}=await setup();
 await saveEnvelope(r,id,{id:'week',name:'Hebdo',budget:10000,frequency:'weekly',calendarRule:'W1',words:[]},day,true);
 await saveEnvelope(r,id,{id:'year',name:'Annuel',budget:60000,frequency:'yearly',calendarRule:'A06-01',words:[]},day,true);
 await r.setSalary({accountId:id,monthlyCents:100000});
 await saveGoal(r,id,{id:'goal',name:'But',target:100000,saved:0,step:10000,words:[]},day,true);
 await r.confirmSalaryPeriod(id,day,'2027-01','2027-01-26');
 await r.addRecurring({id:'flow-extra',accountId:id,label:'Prime',kind:'income',amountCents:10000,startDate:'2027-01-01',endDate:'2027-01-01',intervalMonths:1});
 const d=await r.loadAll(),a=dailyBudget(d,id,day,0);
 assert.equal(a.planned,75000);assert.equal(a.extra,10000);assert.equal(a.initial,35000);assert.ok(a.weather);assert.deepEqual(await r.loadAll(),d);
});
test('refresh local n’appelle que les lectures locales et échéances, même si le solde provient de la banque',async()=>{
 const calls=[],snapshot={accounts:[],transactions:[],pockets:[],allocations:[],transfers:[],recurring:[]};
 const repo={refreshCalendar:async date=>calls.push('calendar '+date),loadAll:async()=>{calls.push('load');return snapshot},listTestCopies:async()=>{calls.push('copies');return []},getPreferencesJson:async()=>{calls.push('prefs');return '{"dailyGoalEuros":20}'},rpc:()=>{throw Error('appel banque')},importStatement:()=>{throw Error('import')},confirmSalaryPeriod:()=>{throw Error('paie')}};
 const v=await refreshLocalBudget(repo,day);assert.deepEqual(calls,['calendar '+day,'load','copies','prefs']);assert.equal(v.data,snapshot);assert.equal(v.prefs.dailyGoalEuros,20);
});
test('SQLite : refresh répété, métadonnées et préférences conservées, paie et donut sans replafonnement',async()=>{
 const {DatabaseSync}=await import('node:sqlite');const {LiveRepository}=await import('../src/data/liveBank.ts');
 const db=new DatabaseSync(':memory:'),adapter={execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}};
 const r=new LiveRepository(adapter);await r.enableLive();
 const key='E'.repeat(43),id='eb:'+key,entry={id:'X'.repeat(43),date:'2026-12-24',cents:100000,label:'Salaire test'};
 await r.importStatement({key,currency:'EUR',institution:'Banque fictive',accountName:'Test',from:'2026-12-01',asOf:day,balance:100000,entries:[entry],balanceKind:'available',balanceType:'ITAV',observedAt:day+'T10:00:00Z'});
 await r.setSalary({accountId:id,monthlyCents:100000});
 await saveEnvelope(r,id,{id:'courses',name:'Courses',budget:20000,frequency:'monthly',words:[]},day,true);
 await saveBudgetPrefs(r,{pocketRules:{courses:'Besoins'},paydaySchedule:{accountId:id,dayOfMonth:24}});
 const first=await refreshLocalBudget(r,day),a=budgetDistribution(first.data,day,first.prefs.pocketRules),weather=dailyBudget(first.data,id,day,0,first.prefs.paydaySchedule);
 const opened=new LiveRepository(adapter);await opened.enableLive();
 const second=await refreshLocalBudget(opened,day),b=budgetDistribution(second.data,day,second.prefs.pocketRules);
 assert.deepEqual(second,first);assert.deepEqual(a,b);assert.equal(second.data.transactions.length,1);assert.equal(second.data.bankBalanceReferences[id].amountCents,100000);assert.ok(weather.weather);assert.equal(second.data.renewals?.length??0,0);
});

test('donut : règle explicite hors pochette et sur une part assignée, cycle et exclusions',async()=>{
 const {r,id}=await setup(),other=await createTestAccount(r,'B',40000,'2026-12-01');
 await saveEnvelope(r,id,{id:'food',name:'Courses',budget:20000,frequency:'monthly',words:[]},'2026-12-24',true);
 await r.setSalary({accountId:id,monthlyCents:100000});
 await recordExpense(r,id,null,2000,'Avant paie','2026-12-24','before');
 await r.confirmSalaryPeriod(id,'2026-12-25','2027-01','2027-01-25');
 await recordExpense(r,id,'food',8000,'Courses',day,'assigned');
 await recordExpense(r,other,null,3000,'Loisirs',day,'free');
 await recordExpense(r,id,null,1000,'Non classé',day,'unknown');
 const d=await r.loadAll(),schedule={accountId:id,dayOfMonth:25},rules={food:'Besoins'},op={free:'Envies',assigned:'Dette'};
 const more={...d,recurring:[...d.recurring,{id:'tr',kind:'transfer',fromAccountId:id,toAccountId:other,amountCents:999,startDate:day,endDate:day,intervalMonths:1,label:'Virement interne'}],transactions:[...d.transactions,{id:'refund',accountId:id,date:day,amountCents:1000,label:'Remboursement',source:'bank',status:'booked',pocketAssignments:[]},{id:'pending',accountId:id,date:day,amountCents:-999,label:'En attente',source:'bank',status:'pending',pocketAssignments:[]},{id:'history',accountId:id,date:day,amountCents:-999,label:'Historique',source:'bank',status:'booked',pocketAssignments:[]},{id:'transfer-expense',accountId:id,date:day,amountCents:-999,label:'Virement',source:'bank',status:'booked',pocketAssignments:[],forecastOccurrenceId:'tr@'+day}],bankHistoryOnlyIds:['history']};
 const v=budgetDistribution(more,day,rules,op,schedule),by=Object.fromEntries(v.slices.map(s=>[s.label,s]));
 assert.equal(v.from,'2026-12-25');assert.equal(v.spent,12000);assert.equal(by.Besoins.reserved,12000);assert.equal(by.Besoins.spent,0);assert.equal(by.Dette.spent,8000);assert.equal(by.Envies.spent,3000);assert.equal(by['À classer'].spent,1000);
 assert.equal(v.slices.reduce((n,x)=>n+x.amount,0),v.real+v.spent);
 const reclassified=budgetDistribution(more,day,rules,{free:'Besoins'},schedule);assert.equal(reclassified.slices.find(s=>s.label==='Besoins').spent,11000);assert.equal(reclassified.remaining,v.remaining);
 const excluded=budgetDistribution({...more,accounts:more.accounts.map(a=>a.id===other?{...a,excludedFromBudget:true}:a)},day,rules,op,schedule);assert.equal(excluded.spent,9000);
});

test('0.12.1 : ventilation par compte et règle, exclusions, catégorie et réserve distinctes',async()=>{
 const {r,id}=await setup(),b=await createTestAccount(r,'B',40000,'2026-12-01'),c=await createTestAccount(r,'Épargne',100000,'2026-12-01');
 const others=await r.loadAll();await r.updateAccount({...others.accounts.find(a=>a.id===c),excludedFromBudget:true});
 await recordExpense(r,id,null,1000,'Test A',day,'a','Alimentation');await recordExpense(r,b,null,3000,'Test B',day,'b','Transport');await recordExpense(r,c,null,9000,'Test C',day,'c','Divers');
 const data=await r.loadAll(),rules={a:'Besoins',b:'Besoins',c:'Besoins'};
 const global=budgetDistribution(data,day,{},rules),one=budgetDistribution(data,day,{},rules,undefined,id),two=budgetDistribution(data,day,{},rules,undefined,b);
 assert.deepEqual(global.breakdown.Besoins,[{label:'Transport',cents:3000},{label:'Alimentation',cents:1000}]);assert.equal(one.spent+two.spent,global.spent);assert.equal(one.remaining+two.remaining,global.remaining);assert.equal(budgetDistribution(data,day,{},rules,undefined,c).total,0);
});

test('0.12.4 : détail exclusif par pochette et catégorie, y compris priorité règle explicite et reste sans catégorie',async()=>{
 const {r,id}=await setup(),other=await createTestAccount(r,'Autre',10000,'2026-12-01');
 await saveEnvelope(r,id,{id:'food',name:'Courses',budget:20000,frequency:'monthly',words:[]},day,true);
 await recordExpense(r,id,'food',3000,'Courses',day,'assigned','Alimentation');
 await recordExpense(r,id,null,2000,'Train',day,'free','Transport');
 await recordExpense(r,id,null,1000,'Dépense sans catégorie',day,'unknown');
 await recordExpense(r,other,null,4000,'Autre compte',day,'external','Transport');
 const d=await r.loadAll(),v=budgetDistribution(d,day,{food:'Besoins'},{assigned:'Besoins',free:'Besoins',unknown:'Besoins',external:'Besoins'},undefined,id);
 const details=v.ruleDetails.Besoins;
 assert.deepEqual(details.map(x=>[x.kind,x.label,x.amount,x.reserved,x.spent]),[['pocket','Courses',20000,17000,3000],['category','Transport',2000,0,2000],['category','Non catégorisé',1000,0,1000]]);
 assert.equal(details.reduce((sum,x)=>sum+x.amount,0),v.slices.find(x=>x.label==='Besoins').amount);
 const override=budgetDistribution(d,day,{food:'Besoins'},{assigned:'Envies'},undefined,id);
 assert.equal(override.ruleDetails.Envies[0].spent,3000);assert.equal(override.ruleDetails.Besoins[0].reserved,17000);
 assert.deepEqual(await r.loadAll(),d);
});
