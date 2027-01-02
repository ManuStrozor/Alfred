import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {LiveRepository} from '../src/data/liveBank.ts';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {MIGRATIONS} from '../src/data/schema.ts';
import {createTestAccount,reservationView} from '../src/data/reservation.ts';
import {saveEnvelope,reassign,envelopeFigures} from '../src/data/envelopes.ts';
import {commitmentForecastCosts,explicitRetroactiveDue,protectSettledCommitment,isRetroactivePayment} from '../src/data/commitments.ts';
import {matchPocketForTransaction} from '../src/domain/pockets.ts';
import {automaticMatcher,matcherFrom} from '../src/data/operationMatching.ts';
import {budgetDistribution} from '../src/data/budgetDistribution.ts';
import {pendingDisplay,createBudgetProjection} from '../src/data/bankPending.ts';
const io=db=>({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});
const day='2027-01-02',start='2026-12-24',end='2027-01-28';
const form=(overrides={})=>({id:'food',name:'Restauration',budget:30000,frequency:'monthly',words:['Budget courses'],commitment:{kind:'other',firstDue:day,frequency:'monthly',interval:1,rates:[{from:day,amountCents:30000}]},...overrides});
const tx=(id,accountId,date='2026-12-27',amountCents=-30000,pocketAssignments=[])=>({id,accountId,date,amountCents,label:'Budget courses',source:'bank',status:'booked',pocketAssignments});
async function fixture(r,opts={}){
 const id=await createTestAccount(r,'Compte fictif',100000,'2026-12-01');
 await saveEnvelope(r,id,{id:'existing',name:'Existing',budget:0,frequency:'monthly',words:[]},'2026-12-01',true);
 await r.setSalary({accountId:id,monthlyCents:100000});
 await r.confirmSalaryPeriod(id,start,'2027-01',end);
 for(const t of opts.debits??[tx('payment',id)])await r.addTransaction({...t,accountId:id});
 await saveEnvelope(r,id,form(opts.form),day,true);
 return id;
}
const figs=(d,date=day)=>envelopeFigures(d,d.pockets.find(p=>p.id==='food'),date);
test('BOOK réel réintégré et déjà rattaché : confirmation du classement existant règle la première échéance sans antidater',async()=>{
 const db=new DatabaseSync(':memory:');try{
 const r=new LiveRepository(io(db));await r.enableLive();const id=await fixture(r);
 const original=await r.loadAll(),t=original.transactions.find(x=>x.id==='payment');
 // Old app had already persisted an assignment without provenance.
 await r.updateTransaction({...t,pocketAssignments:[{pocketId:'food',amountCents:30000}]});
 const legacy=await r.loadAll();assert.deepEqual(figs(legacy),{funded:30000,spent:0,left:30000});
 const before=reservationView(legacy,id,day);
 await r.saveOperationClassification(t.id,id,day,'food','Besoins','Courses');
 const d=await r.loadAll(),a=d.transactions.find(x=>x.id===t.id);
 assert.equal(a.date,'2026-12-27');assert.equal(a.amountCents,-30000);assert.equal(d.pockets.find(p=>p.id==='food').commitment.since,day);assert.equal(a.pocketAssignments[0].retroactiveDue,day);
 assert.deepEqual(figs(d),{funded:30000,spent:30000,left:0});assert.equal(reservationView(d,id,day).real,before.real);assert.equal(reservationView(d,id,day).unallocatedCents,before.unallocatedCents+30000);
 assert.deepEqual(d.renewals,legacy.renewals);assert.deepEqual(d.allocations,legacy.allocations);
 assert.equal(budgetDistribution(d,day,{}, {},undefined,id).spent,30000);
 const fc=commitmentForecastCosts(d,d.pockets.find(p=>p.id==='food'),day,'2027-03-10');
 assert.deepEqual(fc,[{day:'2027-02-02',cost:30000},{day:'2027-03-02',cost:30000}]);
 const reload=new LiveRepository(io(db));await reload.enableLive();assert.deepEqual((await reload.loadAll()).transactions,d.transactions);
 await r.saveOperationClassification(t.id,id,day,'food','Besoins','Courses');assert.deepEqual(figs(await r.loadAll()),figs(d));
 // Unassigning restores reserve, but not a fresh bank debit.
 await r.saveOperationClassification(t.id,id,day,null,undefined,undefined);
 assert.deepEqual(figs(await r.loadAll()),{funded:30000,spent:0,left:30000});
 }finally{db.close();}
});
test('several partial and oversized retrospective matches pay only first due; a weekly second occurrence cannot be consumed by overrun',async()=>{
 const r=new MemoryAlfredRepository();const id=await fixture(r,{debits:[tx('partial','',undefined,-10000),tx('over','',undefined,-35000)],form:form({frequency:'weekly',commitment:{...form().commitment,frequency:'weekly'}})});
 await reassign(r,id,'partial','food',day);let d=await r.loadAll(),f=figs(d);assert.equal(f.funded,120000);assert.equal(f.spent,10000);assert.equal(f.left,110000);
 await reassign(r,id,'over','food',day);d=await r.loadAll();f=figs(d);assert.equal(f.spent,45000);assert.equal(f.left,90000);
 const p=d.pockets.find(p=>p.id==='food');assert.throws(()=>protectSettledCommitment(d,p,{...p.commitment,firstDue:'2027-01-03'},day),/déjà rapprochée/);
 await reassign(r,id,'over',null,day);d=await r.loadAll();assert.equal(figs(d).left,110000);assert.throws(()=>protectSettledCommitment(d,p,{...p.commitment,firstDue:'2027-01-03'},day),/déjà rapprochée/);
});
test('previous cycle, unknown boundary, and automatic keyword or matcher do not silently mark first due',async()=>{
 const r=new MemoryAlfredRepository();const id=await fixture(r,{debits:[tx('old','','2026-12-23'),tx('same-day','','2026-12-24'),tx('eligible','')]});
 const d=await r.loadAll(),p=d.pockets.find(p=>p.id==='food');
 const old=d.transactions.find(x=>x.id==='old'),eligible=d.transactions.find(x=>x.id==='eligible');
 assert.equal(explicitRetroactiveDue(d,p,old,day),undefined);
 assert.equal(explicitRetroactiveDue(d,p,eligible,day),day);
 const same=d.transactions.find(x=>x.id==='same-day');const boundary={...d,renewals:d.renewals.map(e=>({...e,previousToday:['same-day']}))};
 assert.equal(explicitRetroactiveDue(boundary,p,same,day),undefined);
 assert.equal(matchPocketForTransaction(eligible,[p]),undefined);
 const rule=matcherFrom(d,eligible,'rule','2026-12-24','food');
 assert.equal(automaticMatcher(d,eligible,[rule]).rule,null);
 await reassign(r,id,'old','food',day);assert.equal(figs(await r.loadAll()).left,30000);
});
test('ignored and historical rows cannot settle; an unverified pending edit stays reserved',async()=>{
 const r=new MemoryAlfredRepository(),id=await fixture(r);
 await reassign(r,id,'payment','food',day);
 const d=await r.loadAll(),paid=d.transactions.find(x=>x.id==='payment');
 assert.equal(figs({...d,bankHistoryOnlyIds:['payment']}).left,30000);
 assert.equal(figs({...d,bankInternalMovements:[paid],transactions:d.transactions.filter(x=>x.id!=='payment')}).left,30000);
 const pending={rows:[{reference:'A'.repeat(43),date:'2026-12-27',cents:-30000,label:'Budget courses',metadata:{}}],observedAt:'2027-01-02T10:00:00Z',checkedAt:'2027-01-02T10:00:00Z',status:'unavailable',reason:'unavailable',edits:{['r:'+'A'.repeat(43)]:{classification:{pocketId:'food',budgetRule:null,category:null,retroactiveDue:day},direction:'out',seenAt:'2027-01-02T10:00:00Z'}}};
 const without={...d,transactions:d.transactions.filter(x=>x.id!=='payment'),bankPending:{[id]:pending}};
 assert.equal(figs(without).left,30000);
 const valid={...without,bankPending:{[id]:{...pending,status:'complete'}}};
 assert.equal(figs(valid).left,0);
 const cancelled={...valid,bankPending:{[id]:{...pending,status:'complete',rows:[]}}};
 assert.equal(figs(cancelled).left,30000);
});
test('v13 to v14 additive migration leaves old assignment provenance absent',async()=>{
 const db=new DatabaseSync(':memory:');try{
  for(const m of MIGRATIONS.filter(m=>m.version<=13))db.exec(m.sql);db.exec('PRAGMA user_version=13');
  db.prepare("INSERT INTO accounts(id,name,type,currency,opening_balance_cents,opening_date,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)").run('a','Fictif','checking','EUR',100000,'2026-12-01',day,day);
  db.prepare("INSERT INTO pockets(id,name,color,account_id,budget_frequency,budget_cents,created_at,updated_at,commitment_json) VALUES(?,?,?,?,?,?,?,?,?)").run('food','Restauration','#146047','a','monthly',30000,day,day,JSON.stringify({...form().commitment,since:day}));
  db.prepare("INSERT INTO transactions(id,account_id,date,amount_cents,label,source,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)").run('t','a','2026-12-27',-30000,'Budget courses','bank','booked',day,day);
  db.prepare("INSERT INTO pocket_assignments(transaction_id,pocket_id,amount_cents,goal_transfer) VALUES(?,?,?,?)").run('t','food',30000,0);
  const r=new LiveRepository(io(db));await r.enableLive();assert.equal(db.prepare('PRAGMA user_version').get().user_version,14);
  assert.deepEqual((await r.loadAll()).transactions[0].pocketAssignments,[{pocketId:'food',amountCents:30000}]);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('pocket_assignments') WHERE name='retroactive_due'").get().n,1);
 }finally{db.close()}
});
test('PDNG rétrospectif explicitement classé : promotion par référence conserve le rapprochement, jamais deux débits',async()=>{
 const db=new DatabaseSync(':memory:');try{
 const r=new LiveRepository(io(db));await r.enableLive();const key='A'.repeat(43),id='eb:'+key,ref='B'.repeat(43);
 const at=n=>day+'T'+String(n).padStart(2,'0')+':00:00Z';
 const statement=(rows,n,entries,balance)=>({key,currency:'EUR',institution:'Fictif',accountName:'Test',from:'2026-12-01',asOf:day,balance,entries,balanceType:'ITAV',balanceKind:'available',observedAt:at(n),metadataVersion:1,pendingRead:{status:'complete',rows,observedAt:at(n)}});
 await r.importStatement({...statement([],8,[],100000),asOf:start,observedAt:start+'T08:00:00Z',pendingRead:{status:'complete',rows:[],observedAt:start+'T08:00:00Z'}});
 // A confirmed cycle spanning December/January is essential. The opening
 // date of a newly imported account is as of the first observation; create
 // only a fictitious earlier opening for this exact historical test.
 const account=(await r.loadAll()).accounts[0];
 await r.updateAccount({...account,openingDate:'2026-12-01'});
 await saveEnvelope(r,id,{id:'existing',name:'Existing',budget:0,frequency:'monthly',words:[]},start,true);
 await r.setSalary({accountId:id,monthlyCents:100000});await r.confirmSalaryPeriod(id,start,'2027-01',end);
 await r.importStatement(statement([],8,[],100000));
 await saveEnvelope(r,id,form(),day,true);
 const row={reference:ref,date:'2026-12-27',label:'Budget courses',cents:-30000,metadata:{}};
 await r.importStatement(statement([row],9,[],70000));let d=await r.loadAll(),pending=pendingDisplay(d)[0];
 assert.equal(pending.classified.pocketAssignments.length,0);assert.equal(figs(d).left,30000);
 await r.editPendingOperation(pending,{classification:{pocketId:'food',budgetRule:'Besoins',category:'Courses'}});
 d=await r.loadAll();assert.equal(figs(d).left,0);assert.equal(pendingDisplay(d)[0].classified.pocketAssignments[0].retroactiveDue,day);
 await r.importStatement(statement([],10,[{id:ref,date:row.date,label:row.label,cents:-30000}],70000));
 d=await r.loadAll();assert.equal(pendingDisplay(d).length,0);assert.equal(d.transactions.length,1);assert.equal(d.transactions[0].pocketAssignments[0].retroactiveDue,day);assert.deepEqual(figs(d),{funded:30000,spent:30000,left:0});
 }finally{db.close();}
});
test('a future first due already retrospectively paid is protected from cancellation and cadence edit',async()=>{
 const r=new MemoryAlfredRepository(),due='2027-01-15',c={...form().commitment,firstDue:due};
 const id=await fixture(r,{form:{commitment:c}});
 await reassign(r,id,'payment','food',day);let d=await r.loadAll();assert.equal(figs(d).left,0);
 await assert.rejects(saveEnvelope(r,id,form({commitment:null}),day,false),/déjà rapprochée/);
 await assert.rejects(saveEnvelope(r,id,form({commitment:{...c,firstDue:'2027-01-16'}}),day,false),/déjà rapprochée/);
 assert.deepEqual(await r.loadAll(),d);
 // Next cycle reserves anew; the earlier transaction no longer consumes funds.
 assert.deepEqual(figs(d,'2027-02-02'),{funded:30000,spent:0,left:30000});
});
test('real HistoryRow existing assignment: hint, Apply button preserves date and marks exact first due',async()=>{
 const db=new DatabaseSync(':memory:');try{
 const r=new LiveRepository(io(db));await r.enableLive();const id=await fixture(r);
 const initial=(await r.loadAll()).transactions.find(x=>x.id==='payment');
 await r.updateTransaction({...initial,pocketAssignments:[{pocketId:'food',amountCents:30000}]});
 const d=await r.loadAll(),t=d.transactions.find(x=>x.id==='payment');
 const source=readFileSync(new URL('../JalonDeux.tsx',import.meta.url),'utf8'),section=source.slice(source.indexOf('function HistoryRow'),source.indexOf('function SalaryCredit'));
 const React={Fragment:'Fragment',createElement:(type,props,...children)=>({type,props:props??{},children}),useState:v=>[typeof v==='function'?v():v,()=>{}]};
 const module={exports:{}},bindings={s:{},isSavingsAccount:()=>false,paydayExpenseBoundary:()=>null,eligibleSalaryCredit:()=>false,isBankMovementCandidate:()=>true,explicitRetroactiveDue,isRetroactivePayment,linkedPlanRule:()=>undefined,budgetRules:['Besoins','Envies','Épargne','Dette'],validCategory:()=>true,frenchDate:x=>x,formatEUR:x=>String(x),...Object.fromEntries(['FormPanel','Text','View','PocketSelect','Toggle','CategoryPicker','Radio','Button','ManualEdit','SalaryCredit'].map(k=>[k,k]))};
 const code=ts.transpileModule('import React,{useState} from "react"; export '+section,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 new Function('require','exports','module',...Object.keys(bindings),code)(()=>React,module.exports,module,...Object.values(bindings));
 let saves=0,closes=0;const render=(x,tx)=>module.exports.HistoryRow({tx,row:{account:x.accounts[0],view:reservationView(x,id,day)},day,data:x,projection:createBudgetProjection(x,day),prefs:{},saving:false,save:async f=>{saves++;await f(r);return true},done:()=>closes++});
 const flatten=n=>Array.isArray(n)?n.flatMap(flatten):!n||typeof n!=='object'?[]:[n,...flatten(n.children)];
 let nodes=flatten(render(d,t));
 assert.ok(nodes.some(n=>n.type==='Text'&&n.children.join('').includes('Applique le classement pour rapprocher rétroactivement de la première échéance du 2027-01-02')));
 await nodes.find(n=>n.type==='Button'&&n.props.label==='Appliquer le classement').props.onPress();assert.equal(saves,1);assert.equal(closes,1);
 const after=await r.loadAll(),paid=after.transactions.find(x=>x.id===t.id);assert.equal(paid.date,t.date);assert.equal(figs(after).left,0);nodes=flatten(render(after,paid));
 assert.ok(nodes.some(n=>n.type==='Text'&&n.children.join('').includes('Rapprochée rétroactivement de la première échéance du 2027-01-02')));
 }finally{db.close();}
});
