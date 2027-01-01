import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryAlfredRepository,emptyData} from '../src/data/repositories.ts';
import {accountDailyBudget,budgetPrefs,budgetPeriod,saveSalaryConfiguration} from '../src/data/dailyBudget.ts';
import {createBudgetProjection} from '../src/data/bankPending.ts';
import {accountDetails,sharedCycleAnalysis,cycleDetails,cycleDetailsFromShared,outlookDetails,historyDetails} from '../src/data/chatGptAnalysisDetails.ts';
import {displayText} from '../src/data/chatGptRich.ts';
import {cycleOutlook,saveCashflow} from '../src/data/parity.ts';
import {createTestAccount} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {saveGoal} from '../src/data/goals.ts';

const today='2027-01-10',first='2027-01-01',opening='2026-12-01',end='2027-02-01';
const account=(id,extra={})=>({id,name:'Compte fictif '+id,type:'checking',currency:'EUR',openingBalanceCents:80000,openingDate:opening,savingsRules:[],...extra});
const tx=(id,accountId,date,amountCents,categoryId,extra={})=>({id,accountId,date,amountCents,categoryId,source:'manual',status:'booked',label:'Opération fictive',pocketAssignments:[],...extra});
const snap=(data,prefs={})=>({data,day:today,prefs:{...budgetPrefs(null),...prefs}});
const project=snapshot=>createBudgetProjection(snapshot.data,snapshot.day,{schedule:snapshot.prefs.paydaySchedule});

test('opening rhythm matches canonical estimate, linked credit and actual secondary receipts; no fabricated pace',()=>{
 const a=account('a'),b=account('b');
 const d={...emptyData(),accounts:[a,b],salary:{accountId:'a',monthlyCents:100000},transactions:[tx('pay','a','2027-01-01',99000,'Salaire',{source:'bank'}),tx('b-credit','b','2027-01-04',10000),tx('b-boundary','b',first,50000)]};
 const s=snap(d,{paydaySchedule:{accountId:'a',dayOfMonth:1,linkedCreditId:'pay'}}),p=project(s);
 const actual=accountDailyBudget(d,'a',today,0,s.prefs.paydaySchedule,undefined,{},p);
 const detail=accountDetails(s,a,p,first);
 assert.equal(detail.budget_initial_centimes,actual.initial);
 assert.equal(detail.rythme_initial_centimes,Math.round(actual.initialPace));
 assert.equal(detail.origine_rythme,'linked');
 assert.equal(detail.duree_cycle_jours,31);
 const secondary=accountDetails(s,b,p,first);
 assert.equal(secondary.budget_initial_centimes,10000);assert.equal(secondary.rythme_initial_centimes,Math.round(10000/31));assert.equal(secondary.origine_rythme,'received');
 const noCredit=snap({...d,transactions:d.transactions.filter(t=>t.accountId!=='b')},s.prefs);
 assert.equal(accountDetails(noCredit,b,project(noCredit),first).budget_initial_centimes,null);
 assert.equal(accountDetails(noCredit,b,project(noCredit),first).rythme_initial_centimes,null);
 const noLink=snap({...d,transactions:[]},{paydaySchedule:{accountId:'a',dayOfMonth:1}});assert.equal(accountDetails(noLink,a,project(noLink),first).origine_rythme,'estimated');
});

test('bank date and reconciliation are dated facts; strict consent and stale budget exclusion',()=>{
 const a=account('eb:fictif'),b=account('other');
 const d={...emptyData(),accounts:[a,b],bankBalanceReferences:{[a.id]:{amountCents:80000,asOf:'2027-01-09',observedAt:'2027-01-09T12:00:00Z',balanceType:'ITAV'}},
   bankReferenceGaps:{[a.id]:{from:opening,to:today,missing:2,ambiguous:1,withheld:3}},
   transactions:[tx('review-outside',a.id,'2026-12-05',-1000),tx('review-inside',a.id,'2027-01-07',-2000),tx('review-other',b.id,'2027-01-06',-3000)]};
 const s=snap(d,{matchingReviewIds:['review-outside','review-inside','review-other','not-present']});
 const p=project(s),details=accountDetails(s,a,p,first);
 assert.deepEqual(details,{budget_initial_centimes:null,rythme_initial_centimes:null,duree_cycle_jours:null,origine_rythme:null,solde_date:'2027-01-09',rapprochement:null,operations_a_verifier:1});
 assert.deepEqual(accountDetails(s,a,p,opening).rapprochement,{du:opening,au:today,manquants:2,ambigus:1,ecartes:3});
 assert.equal(accountDetails(s,a,p,opening).operations_a_verifier,2);
 assert.equal(accountDetails(s,a,p,null).operations_a_verifier,0);
 assert.equal(accountDetails(s,a,p,null).rapprochement,null);
 assert.ok(!JSON.stringify(details).includes(a.id));
 assert.ok(!JSON.stringify(details).includes('review-inside'));
 const other=snap({...d,bankBalanceReferences:{[a.id]:{...d.bankBalanceReferences[a.id],balanceType:'OTHR'}}},s.prefs);
 assert.equal(accountDetails(other,a,project(other),first).solde_date,null);
});

test('cycle totals and category detail clip history; respect same-day closing assignment and hide all noncanonical label data',()=>{
 const a=account('a'),pocket={id:'p',accountId:'a',name:'Pochette secrète',color:'#123456',budgetFrequency:'monthly'};
 const transactions=[
   tx('out','a','2026-12-05',-99999,'Private old'),
   tx('marked-prev','a','2026-12-24',-88888,'Ancienne limite'),
   tx('inside-1','a','2027-01-02',-100,'Loyer',{pocketAssignments:[{pocketId:'p',amountCents:80}]}),
   tx('inside-2','a','2027-01-03',-200,'Privé 1234567890123456'),
   tx('inside-3','a','2027-01-04',-300),
   tx('inside-4','a','2027-01-05',-400,'Privé 9999999999999999'),
   tx('inside-5','a','2027-01-05',5000,'Salaire'),
   tx('closing','a','2027-01-10',-500,'Courses'),
   tx('next','a','2027-01-10',-600,'Énergie'),
 ];
 const s=snap({...emptyData(),accounts:[a],pockets:[pocket],transactions},{pocketRules:{p:'Besoins'},operationRules:{'inside-2':'Envies','inside-4':'Dette'}});
 const p=project(s),period={from:'2026-12-24',end:today,month:'2027-01',estimated:false,calendar:false,previousIds:new Set(['marked-prev']),closingIds:new Set(['closing'])};
 const shared=sharedCycleAnalysis(s,a.id,period,p,first);
 assert.equal(shared.partiel,true);assert.equal(shared.debut_couverture,first);assert.equal(shared.analysis.expense,1500);assert.equal(shared.analysis.income,5000);
 const masked=cycleDetails(s,a.id,period,p,first,false,()=>{throw Error('must not inspect custom labels')});
 assert.equal(masked.partiel,true);assert.equal(masked.debut_couverture,first);
 assert.deepEqual(Object.fromEntries(masked.categories.map(x=>[x.categorie,x.centimes])),{'Catégorie masquée':600,Courses:500,'Non catégorisé':300,Loyer:100});
 assert.equal(masked.regles.reduce((n,x)=>n+x.centimes,0),1500);
 assert.ok(!JSON.stringify(masked).includes('Pochette secrète'));
 assert.ok(!JSON.stringify(masked).includes('Privé'));
 const visible=cycleDetailsFromShared(shared,true,displayText);
 assert.equal(visible.categories.find(c=>c.categorie==='Privé [masqué]').centimes,600);
 assert.ok(!JSON.stringify(visible).includes('1234567890123456'));
 assert.ok(!JSON.stringify(visible).includes('9999999999999999'));
 assert.equal(sharedCycleAnalysis(s,a.id,period,p,'2027-01-11'),null);
 const boundary=sharedCycleAnalysis(s,a.id,period,p,today);
 assert.equal(boundary.analysis.expense,500);
 assert.equal(boundary.debut_couverture,today);
 assert.equal(sharedCycleAnalysis(s,a.id,{...period,closingIds:new Set()},p,today),null);
});

test('bounded categories retain full financial sum and coalesce collisions',()=>{
 const a=account('a');
 const transactions=Array.from({length:45},(_,i)=>tx('t-'+i,a.id,'2027-01-03',-(i+1),'Catégorie fictive '+i));
 const s=snap({...emptyData(),accounts:[a],transactions});const p=project(s),period=budgetPeriod(s.data,today,undefined,0,p);
 const visible=cycleDetails(s,a.id,period,p,first,true,displayText);
 assert.equal(visible.categories.length,32);
 assert.ok(visible.categories.some(c=>c.categorie==='Autres catégories'));
 assert.equal(visible.categories.reduce((n,c)=>n+c.centimes,0),1035);
 const masked=cycleDetails(s,a.id,period,p,first,false,displayText);
 assert.deepEqual(masked.categories,[{categorie:'Catégorie masquée',centimes:1035}]);
});

test('noncumulative per-account outlook exactly matches canonical comparison and exposes goal-only future subtotal',async()=>{
 const r=new MemoryAlfredRepository(),a=await createTestAccount(r,'Paie fictive',80000,first),b=await createTestAccount(r,'Compte non partagé',500000,first);
 const schedule={accountId:a,dayOfMonth:1};
 await saveSalaryConfiguration(r,{accountId:a,monthlyCents:100000},schedule);
 await saveEnvelope(r,a,{id:'home',name:'Budget',budget:30000,frequency:'monthly',words:[]},first,true);
 await saveGoal(r,a,{id:'goal',name:'Objectif',target:5000,step:3000,saved:0,words:[]},first,true);
 await saveEnvelope(r,a,{id:'missing',name:'Sans échéance',budget:1000,frequency:'weekly',words:[]},first,true);
 await r.confirmSalaryPeriod(a,first,'2027-01',end);
 await saveCashflow(r,{id:'flow-feb',accountId:a,label:'Exception',kind:'expense',amountCents:-25000,startDate:'2027-02-12',endDate:'2027-02-12',intervalMonths:1});
 const d=await r.loadAll(),before=structuredClone(d),s=snap(d,{paydaySchedule:schedule}),p=project(s),canonical=cycleOutlook(d,today,7,schedule,p);
 const values=outlookDetails(s,new Map([[a,'C1']]),p);
 assert.equal(values.length,7);assert.equal(values[0].contributions_objectifs_centimes,null);assert.equal(values[0].revenus_centimes,null);assert.equal(values[0].charges_centimes,null);
 assert.equal(values[1].contributions_objectifs_centimes,2000);assert.equal(values[2].contributions_objectifs_centimes,0);
 for(let i=0;i<values.length;i++){
   const line=values[i],reference=canonical[i].rows.find(r=>r.id===a);
   assert.equal(line.compte,'C1');assert.equal(line.debut,canonical[i].from);assert.equal(line.fin_exclue,canonical[i].end);
   assert.equal(line.disponible_centimes,reference.available);assert.equal(line.revenus_centimes,reference.income);assert.equal(line.charges_centimes,reference.planned);
   assert.equal(line.dates_manquantes,reference.missingDates.length);assert.equal(line.estime,canonical[i].estimated);
 }
 assert.ok(!JSON.stringify(values).includes('Sans échéance'));assert.ok(!JSON.stringify(values).includes(b));
 assert.equal(values[1].disponible_centimes,43000);assert.equal(values[2].disponible_centimes,70000);
 assert.deepEqual(d,before);
});

test('history coverage reports actual dates of eligible vs transmitted union, not the requested cutoff',()=>{
 const ops=[{date:'2027-01-01'},{date:'2027-01-08'}],moves=[{date:'2026-12-27'},{date:'2027-01-10'}];
 assert.deepEqual(historyDetails(ops,ops.slice(1),moves,moves.slice(1)),{premiere_date:'2026-12-27',derniere_date:today,debut_transmis:'2027-01-08',fin_transmis:today});
 assert.deepEqual(historyDetails([],[],[],[]),{premiere_date:null,derniere_date:null,debut_transmis:null,fin_transmis:null});
});
