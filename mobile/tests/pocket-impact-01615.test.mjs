import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {LiveRepository} from '../src/data/liveBank.ts';
import {createTestAccount,recordExpense,reservationView,euroPortfolio} from '../src/data/reservation.ts';
import {saveEnvelope,previewEnvelopeImpact} from '../src/data/envelopes.ts';
import {pocketImpact,withDueOpenings} from '../src/data/envelopeDraft.ts';
import {saveGoal,saveTransferGoal,previewTransferGoalImpact} from '../src/data/goals.ts';
import {saveSalaryConfiguration,budgetPrefs} from '../src/data/dailyBudget.ts';
import {nextPendingSnapshot} from '../src/data/bankPending.ts';
import {formatEUR} from '../src/domain/money.ts';
const start='2027-01-01',day='2027-01-10',end='2027-02-01';
const form=(id,overrides={})=>({id,name:'Pochette fictive '+id,budget:20000,frequency:'monthly',words:[],...overrides});
const goal=(id,overrides={})=>({id,name:'Objectif fictif '+id,target:50000,words:[],...overrides});
const schedule=id=>({accountId:id,dayOfMonth:1});
const io=db=>({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});
async function fixture(repo){
 const id=await createTestAccount(repo,'Compte fictif',100000,start);
 await saveEnvelope(repo,id,form('initial',{budget:5000}),start,true);
 await saveSalaryConfiguration(repo,{accountId:id,monthlyCents:100000},schedule(id));
 await repo.confirmSalaryPeriod(id,start,'2027-01',end);
 await repo.addRecurring({id:'flow-fictif',label:'Prévision fictive',kind:'expense',accountId:id,amountCents:-6000,startDate:'2027-01-20',endDate:'2027-01-20',intervalMonths:1,budgetRule:'Besoins'});
 await repo.refreshCalendar(day);return id;
}
async function verify(repo,id,p,isNew,preview=previewEnvelopeImpact,save=saveEnvelope,at=day){
 const before=await repo.loadAll(),prefs=budgetPrefs(await repo.getPreferencesJson()),s=prefs.paydaySchedule;
 const frozen=JSON.stringify(before),savedPrefs=await repo.getPreferencesJson();
 const result=preview(before,id,p,at,isNew,s);assert.ok(result,'preview available');assert.deepEqual(preview(before,id,p,at,isNew,s),result,'deterministic');assert.equal(JSON.stringify(before),frozen,'input unchanged');assert.deepEqual(await repo.loadAll(),before);assert.equal(await repo.getPreferencesJson(),savedPrefs);
 await save(repo,id,p,at,isNew);await repo.refreshCalendar(at);const after=await repo.loadAll();
 assert.equal(result.before,reservationView(before,id,at,s).unallocatedCents);assert.equal(result.after,reservationView(after,id,at,s).unallocatedCents);
 assert.deepEqual(after.transactions,before.transactions);assert.deepEqual(after.transfers,before.transfers);
 return result;
}
test('monthly creation/edition, booked expenses and planned reserves: exact real SQLite vs preview same before/after',async()=>{
 const raw=new DatabaseSync(':memory:');try{const repo=new LiveRepository(io(raw));await repo.enableLive();const id=await fixture(repo);
  assert.deepEqual(await verify(repo,id,form('courses'),true),{before:89000,after:69000});
  await recordExpense(repo,id,'courses',4000,'Achat fictif',day,'debit');
  assert.deepEqual(await verify(repo,id,form('courses',{budget:25000}),false),{before:69000,after:64000});
  const over=await verify(repo,id,form('courses',{budget:150000}),false);assert.equal(over.after,-61000);assert.ok(over.after<0);
 }finally{raw.close();}
});
test('weekly protected future, annual confirmed instalment, retiming and calendar opening all follow the actual persisted path',async()=>{
 const raw=new DatabaseSync(':memory:');try{const repo=new LiveRepository(io(raw));await repo.enableLive();const id=await fixture(repo);
  const w=form('weekly',{budget:1000,frequency:'weekly',calendarRule:'W1'}),result=await verify(repo,id,w,true);assert.equal(result.before-result.after,4000); // current and 3 Monday renewals
  const renewed=await verify(repo,id,{...w,budget:1800,calendarRule:'W0'},false);assert.ok(renewed.after<renewed.before);
  const annual=form('annual',{budget:12000,frequency:'yearly',calendarRule:'A06-01'}),create=await verify(repo,id,annual,true);assert.equal(create.before-create.after,1000); // one real confirmed-month contribution, not whole target
  const cap=await verify(repo,id,{...annual,budget:800,calendarRule:'A08-01'},false);assert.equal(cap.after-cap.before,200); // retarget existing provision and cap at new target
  const released=await verify(repo,id,{...annual,budget:3000,frequency:'monthly',calendarRule:undefined},false);assert.equal(released.before-released.after,1400); // existing revised annual provision and monthly reserve follow persisted projection
  // Today is a weekly renewal boundary; the current-day calendar opening after
  // editing the schedule must use the exact persisted path (not old reserve).
  const monday='2027-01-11';await repo.refreshCalendar(monday);await verify(repo,id,{...w,budget:2200,calendarRule:'W1'},false,previewEnvelopeImpact,saveEnvelope,monday);
 }finally{raw.close();}
});
test('dated tariffs include real due occurrences, and invalid commitment edit is unavailable without any writing',async()=>{
 const repo=new MemoryAlfredRepository(),id=await fixture(repo);
 const contract={kind:'subscription',firstDue:'2027-01-17',frequency:'weekly',interval:1,rates:[{from:day,amountCents:1000},{from:'2027-01-24',amountCents:2000}]};
 const p=form('dated',{budget:1000,frequency:'weekly',commitment:contract});const impact=await verify(repo,id,p,true);assert.equal(impact.before-impact.after,5000); // 17, 24, 31
 const edit={...p,commitment:{...contract,rates:[{from:day,amountCents:1000},{from:'2027-01-24',amountCents:3000}]}};const change=await verify(repo,id,edit,false);assert.equal(change.before-change.after,2000);
 const d=await repo.loadAll();assert.equal(previewEnvelopeImpact(d,id,{...edit,commitment:{...edit.commitment,rates:[{from:day,amountCents:9000}]}},day,false,schedule(id)),null);assert.deepEqual(await repo.loadAll(),d);
});
test('verified pending operations and linked planned expenses are reprojected from draft, not double counted',()=>{
 const id='bank-fixture',account={id,name:'Compte fictif',type:'checking',currency:'EUR',openingBalanceCents:0,openingDate:start,savingsRules:[]};
 const snapshot=nextPendingSnapshot(undefined,{status:'complete',observedAt:day+'T12:00:00Z',rows:[{reference:'A'.repeat(43),date:day,label:'Marchand fictif',cents:-4000,metadata:{}}]});
 const d={accounts:[account],pockets:[],allocations:[],transactions:[],transfers:[],recurring:[{id:'flow-other',label:'Charge fictive',kind:'expense',accountId:id,amountCents:-6000,startDate:'2027-01-20',endDate:'2027-01-20',intervalMonths:1}],bankPending:{[id]:snapshot},bankBalanceReferences:{[id]:{balanceType:'ITBD',amountCents:100000,asOf:day,observedAt:day+'T12:00:00Z'}}};
 const p=form('courses',{words:['Marchand fictif']});const preview=previewEnvelopeImpact(d,id,p,day,true);
 assert.deepEqual(preview,{before:90000,after:74000}); // the pending debit already reduced balance; the draft consumes 4000 of the new 20000 reserve
 const untouched=previewEnvelopeImpact(d,id,{...p,words:[]},day,true);assert.deepEqual(untouched,{before:90000,after:70000});assert.equal(d.transactions.length,0);assert.equal(d.allocations.length,0);
});
test('goal target is not money: new or edited target, legacy allocated funds, no fictitious savings',async()=>{
 const repo=new MemoryAlfredRepository(),id=await fixture(repo);
 assert.deepEqual(await verify(repo,id,goal('goal'),true,previewTransferGoalImpact,saveTransferGoal),{before:89000,after:89000});
 assert.deepEqual(await verify(repo,id,goal('goal',{target:90000}),false,previewTransferGoalImpact,saveTransferGoal),{before:89000,after:89000});
 await saveGoal(repo,id,{...goal('legacy'),step:0,saved:1234},day,true);
 const before=(await repo.loadAll()).allocations.length;const next=await verify(repo,id,goal('legacy',{target:100000}),false,previewTransferGoalImpact,saveTransferGoal);
 assert.equal(next.before,next.after);assert.equal((await repo.loadAll()).allocations.length,before);
});
test('precomputed validation totals are reused only when calendar and pay-horizon semantics match',async()=>{
 const repo=new MemoryAlfredRepository(),id=await createTestAccount(repo,'Compte fictif',100000,start);
 await saveEnvelope(repo,id,form('weekly',{budget:10000,frequency:'weekly',calendarRule:'W1'}),'2027-01-04',true);
 await recordExpense(repo,id,'weekly',8000,'Achat fictif','2027-01-05','debit');
 const d=await repo.loadAll(),monday='2027-01-11',draft={...d};
 const cached={before:reservationView(d,id,monday).unallocatedCents,after:reservationView(draft,id,monday).unallocatedCents};
 const refreshed=withDueOpenings(draft,monday);assert.notEqual(refreshed,draft);
 const after=reservationView(refreshed,id,monday).unallocatedCents;assert.notEqual(after,cached.after);
 assert.deepEqual(pocketImpact(d,draft,id,monday,undefined,cached),{before:cached.before,after});
 const other=new MemoryAlfredRepository(),otherId=await createTestAccount(other,'Autre compte fictif',100000,start);
 await other.setSalary({accountId:otherId,monthlyCents:100000});
 await other.addRecurring({id:'flow-horizon',label:'Charge fictive',kind:'expense',accountId:otherId,amountCents:-6000,startDate:'2027-01-20',endDate:'2027-01-20',intervalMonths:1});
 const state=await other.loadAll();
 assert.deepEqual(previewTransferGoalImpact(state,otherId,goal('goal'),day,true),{before:94000,after:94000});
 assert.deepEqual(previewTransferGoalImpact(state,otherId,goal('goal'),day,true,{accountId:otherId,dayOfMonth:15}),{before:100000,after:100000});
});
test('invalid/incomplete draft, account outside budget or future bank observation never display fabricated preview',async()=>{
 const repo=new MemoryAlfredRepository(),id=await fixture(repo),d=await repo.loadAll();
 for(const draft of [null,form('x',{name:' '}),form('x',{budget:-1}),form('x',{frequency:'weekly',calendarRule:'W9'}),form('x',{frequency:'goal'})])assert.equal(previewEnvelopeImpact(d,id,draft,day,true),null);
 assert.equal(previewTransferGoalImpact(d,id,goal('x',{target:0}),day,true),null);
 assert.equal(previewEnvelopeImpact({...d,accounts:d.accounts.map(a=>({...a,excludedFromBudget:true}))},id,form('x'),day,true),null);
 assert.equal(previewEnvelopeImpact({...d,bankBalanceReferences:{[id]:{balanceType:'ITAV',asOf:'2027-01-11',amountCents:999999,observedAt:'2027-01-11T12:00:00Z'}}},id,form('x'),day,true),null);
 assert.deepEqual(await repo.loadAll(),d);
});
test('actual PocketImpactPreview entry displays the approved before→after and unavailable state, normal themed text',()=>{
 const source=readFileSync(new URL('../JalonDeux.tsx',import.meta.url),'utf8'),code=source.slice(source.indexOf('function PocketImpactPreview'),source.indexOf('function RulePicker'));
 const module={exports:{}},React={createElement(type,props,...children){return {type,props:props??{},children};}},js=ts.transpileModule('import React from "react";export '+code,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 new Function('require','exports','module','View','Text','formatEUR','s',js)(()=>React,module.exports,module,'View','Text',formatEUR,{row:{},label:{},muted:{},amount:{}});
 const flatten=n=>Array.isArray(n)?n.flatMap(flatten):n&&typeof n==='object'?[n,...flatten(n.children)]:[];
 const render=impact=>flatten(module.exports.PocketImpactPreview({impact})).filter(n=>n.type==='Text');
 assert.deepEqual(render({before:42000,after:37000}).map(n=>n.children[0]),['Reste disponible après enregistrement','420,00 €','→','370,00 €']);
 const negative=render({before:4000,after:-100})[3];assert.equal(negative.children[0],'−1,00 €');assert.equal(negative.props.accessibilityRole,'alert');
 assert.deepEqual(render(null).map(n=>n.children[0]),['Reste disponible après enregistrement','Indisponible']);
 for(const [section,end,label] of [['PocketForm','GoalForm','Enregistrer la pochette'],['GoalForm','PocketImpactPreview','Enregistrer l’objectif']]){
  const formSource=source.slice(source.indexOf('function '+section),source.indexOf('function '+end));assert.ok(formSource.indexOf('<PocketImpactPreview impact={impact}/>')>=0);assert.ok(formSource.indexOf('<PocketImpactPreview impact={impact}/>')<formSource.indexOf('<Button label="'+label+'"'));}
});
