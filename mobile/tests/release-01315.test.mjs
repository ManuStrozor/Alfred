import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nextPendingSnapshot,pendingDisplay,setPendingEdit,budgetTransactions,pendingCashProjection} from '../src/data/bankPending.ts';
import {reservationView,euroPortfolio,monthlyBudgetPortfolio} from '../src/data/reservation.ts';
import {budgetDistribution} from '../src/data/budgetDistribution.ts';
import {monthlyAnalysis} from '../src/data/parity.ts';
import {envelopeFigures} from '../src/data/monthly.ts';
import {goalProgress} from '../src/data/goals.ts';
import {dailyBudget,eligibleSalaryCredit} from '../src/data/dailyBudget.ts';
import {operationList} from '../src/design/operationList.ts';
import {estimatePurchase} from '../src/data/expenseEstimate.ts';
const day='2026-12-25',month='2026-12',at=day+'T12:00:00Z',accountId='eb:'+'A'.repeat(43),ref='B'.repeat(43);
const a={id:accountId,type:'checking',name:'Fictif',currency:'EUR',openingDate:'2026-12-01',openingBalanceCents:0,savingsRules:[]};
const p={id:'p',accountId,name:'Courses',color:'#123456',budgetFrequency:'once',budgetCents:20000,merchantPatterns:['Marchand']};
const allocation={id:'a',pocketId:p.id,amountCents:20000,date:'2026-12-01',source:'manual'};
const row={reference:ref,date:day,label:'Marchand',cents:-5000,metadata:{}};
const snap=(rows,observedAt=at)=>nextPendingSnapshot(undefined,{status:'complete',rows,observedAt});
function fixture(type='ITBD',rows=[row],amount=100000){
 return {accounts:[a],pockets:[p],allocations:[allocation],transactions:[],transfers:[],recurring:[],bankBalanceReferences:{[accountId]:{balanceType:type,amountCents:amount,asOf:day,observedAt:at}},bankPending:{[accountId]:snap(rows)}};
}
function booked(d,amount=95000){
 return {...d,transactions:[{id:'b',externalId:ref,accountId,date:day,label:row.label,amountCents:-5000,source:'bank',status:'booked',pocketAssignments:[{pocketId:p.id,amountCents:5000}]}],bankBalanceReferences:{[accountId]:{...d.bankBalanceReferences[accountId],amountCents:amount}}};
}
function calc(d){const v=reservationView(d,accountId,day),dist=budgetDistribution(d,day,{p:'Besoins'}),analysis=monthlyAnalysis(d,month,accountId,day,{p:'Besoins'});
 return {v,dist,analysis};}
test('BOOK et PDNG sur ITBD : même disponible, donut, poche et analyse ; promotion sans double comptage',()=>{
 const pending=fixture(),before=calc(pending);
 assert.deepEqual([before.v.real,before.v.effectiveReal,before.v.totalReservedCents,before.v.unallocatedCents],[100000,95000,15000,80000]);
 assert.equal(before.dist.spent,5000);assert.equal(before.dist.remaining,80000);assert.equal(before.analysis.expense,5000);
 assert.equal(envelopeFigures(pending,p,day).spent,5000);
 assert.equal(pending.transactions.length,0);assert.equal(eligibleSalaryCredit(pending,accountId,pendingDisplay(pending)[0].id,day),undefined);
 const after=calc(booked(pending));assert.equal(after.v.real,95000);assert.equal(after.v.unallocatedCents,before.v.unallocatedCents);
 assert.equal(after.dist.spent,before.dist.spent);assert.equal(after.analysis.expense,before.analysis.expense);
 assert.equal(budgetTransactions(booked(pending),day).length,1);
});
test('ITAV/CLAV/XPCD/OTHR jamais débités deux fois ; réserves libérées une fois',()=>{
 for(const type of ['ITAV','CLAV','XPCD','OTHR']){
  const d=fixture(type,[row],95000);const v=calc(d).v;
  assert.equal(pendingCashProjection(d,accountId,day),0);assert.equal(v.real,95000);assert.equal(v.unallocatedCents,80000);
  assert.equal(monthlyBudgetPortfolio(d,day,euroPortfolio(d,day)).available,80000);
 }
});
test('classification, exclusion, réintégration et annulation de la liste complète sont réversibles',()=>{
 let d=fixture(),snapshot=d.bankPending[accountId],x=pendingDisplay(d)[0];
 snapshot=setPendingEdit(snapshot,x,{classification:{pocketId:null,budgetRule:'Envies',category:'Loisirs'}});
 d={...d,bankPending:{[accountId]:snapshot}};assert.equal(calc(d).v.unallocatedCents,75000);assert.equal(calc(d).dist.slices.find(s=>s.label==='Envies').spent,5000);
 snapshot=setPendingEdit(snapshot,pendingDisplay(d)[0],{decision:'exclude'});d={...d,bankPending:{[accountId]:snapshot}};
 assert.equal(calc(d).analysis.expense,0);assert.equal(calc(d).v.effectiveReal,95000);
 snapshot=setPendingEdit(snapshot,pendingDisplay(d)[0],{decision:'include'});d={...d,bankPending:{[accountId]:snapshot}};assert.equal(calc(d).dist.spent,5000);
 snapshot=nextPendingSnapshot(snapshot,{status:'complete',rows:[],observedAt:day+'T13:00:00Z'});d={...d,bankPending:{[accountId]:snapshot}};
 assert.equal(calc(d).v.unallocatedCents,80000);assert.equal(calc(d).analysis.expense,0);assert.equal(d.transactions.length,0);
});
test('absence de référence, date inconnue, liste périmée et deux identités distinctes : aucune fusion déduite',()=>{
 const distinct={...row,reference:'C'.repeat(43)},unknown={...row,reference:null,date:null};
 const d=fixture('ITBD',[row,distinct,unknown]);assert.equal(budgetTransactions(d,day).length,3);assert.equal(pendingDisplay(d).find(x=>!x.reference).budgetDate,day);
 const b=booked(d);assert.equal(pendingDisplay(b).length,2);assert.equal(pendingDisplay(b).find(x=>!x.reference).uncertain,true);
 assert.equal(budgetTransactions(b,day).length,2); // distinct reference still counts ; ambiguous row not merged
 const stale={...d,bankPending:{[accountId]:nextPendingSnapshot(d.bankPending[accountId],{status:'unavailable',observedAt:day+'T13:00:00Z',reason:'unavailable'})}};
 assert.equal(pendingDisplay(stale).length,3);assert.equal(budgetTransactions(stale,day).length,0);assert.equal(calc(stale).v.effectiveReal,100000);
});
test('revenu et dépense en attente rapprochée comptent immédiatement sans réserve de prévision double',()=>{
 const credit={...row,reference:'C'.repeat(43),label:'Prime',cents:10000};
 let d=fixture('ITBD',[row,credit]);const f={id:'flow-x',accountId,label:'Prévu',kind:'expense',amountCents:-5000,startDate:day,endDate:day,intervalMonths:1,budgetRule:'Besoins'};
 d={...d,recurring:[f]};let snap=d.bankPending[accountId],x=pendingDisplay(d).find(x=>x.reference===ref);
 snap=setPendingEdit(snap,x,{classification:{pocketId:null,category:null,budgetRule:null},forecast:{id:'flow-x@'+day,amount:-5000}});
 d={...d,bankPending:{[accountId]:snap}};
 assert.equal(calc(d).v.plannedReservedCents,0);assert.equal(calc(d).analysis.income,10000);assert.equal(calc(d).dist.slices.find(s=>s.label==='Besoins').spent,5000);
 assert.equal(calc(d).v.effectiveReal,105000);
 assert.equal(dailyBudget(d,accountId,day,0).available,85000);
 assert.equal(estimatePurchase(d,accountId,null,1000,day).after.available,84000);
 assert.equal(d.renewals,undefined);
});
test('objectif épargne : transfert en attente affecte progression sans écriture irréversible',()=>{
 const goal={...p,id:'g',budgetFrequency:'goal',targetCents:20000,budgetCents:undefined,merchantPatterns:[]};
 let d={...fixture(),pockets:[goal],allocations:[]};let x=pendingDisplay(d)[0];
 d={...d,bankPending:{[accountId]:setPendingEdit(d.bankPending[accountId],x,{classification:{pocketId:'g',goalTransfer:true,budgetRule:'Épargne',category:null}})}};
 assert.equal(goalProgress(d,goal,day).saved,5000);assert.equal(calc(d).dist.slices.find(s=>s.label==='Épargne').spent,5000);
 assert.equal(d.allocations.length,0);assert.equal(d.transactions.length,0);
});
test('relevé unique : ordre chronologique et recherche par catégorie même pour les crédits provisoires',()=>{
 const d=fixture('ITBD',[row,{...row,reference:'C'.repeat(43),cents:1000,label:'Prime',date:'2026-12-24'}]);
 const rows=pendingDisplay(d).map(x=>x.classified);
 assert.deepEqual(operationList(rows,null,'credits','').map(t=>t.amountCents),[1000]);assert.equal(operationList(rows,null,'all','').length,2);
});
test('le vrai Modal Android route le geste vers la surface native ; aucun pont par MOVE ni croix',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),s=read('src/design/AlertPanel.tsx'),native=read('native/pull/AlfredSheetManager.java');
 assert.match(s,/<SheetSurface collapsable=\{false\}/);assert.match(s,/Platform.OS==='android'\?\{\}:pan.panHandlers/);
 assert.equal((s.match(/accessibilityLabel="Fermer le panneau"/g)||[]).length,1);
 assert.match(native,/dispatchTouchEvent\(MotionEvent e\)/);assert.match(native,/canScrollVertically\(-1\)/);assert.match(native,/instanceof EditText/);
 assert.equal((native.match(/dispatcher.dispatchEvent\(/g)||[]).length,1);
 assert.match(native,/NativeGestureUtil.notifyNativeGestureStarted/);assert.match(native,/setTranslationY/);
 assert.match(read('native/pull/AlfredPullPackage.java'),/new AlfredSheetManager/);
});
