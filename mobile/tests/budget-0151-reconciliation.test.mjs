import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {LiveRepository} from '../src/data/liveBank.ts';
import {pendingDisplay,budgetTransactions,createBudgetProjection,operationData} from '../src/data/bankPending.ts';
import {reservationView,euroPortfolio,createTestAccount} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {budgetPrefs,confirmLinkedSalary,saveSalaryConfiguration} from '../src/data/dailyBudget.ts';
import {richSnapshot,defaultRichScope,previewChange} from '../src/data/chatGptRich.ts';
import {parisBudgetDay} from '../src/data/localRefresh.ts';
import {saveCashflow} from '../src/data/parity.ts';
import {addDays,monthKeyOf,addMonths} from '../src/domain/dates.ts';

const now=new Date(),day=parisBudgetDay(now),key='A'.repeat(43),accountId='eb:'+key,ref='B'.repeat(43);
const row={reference:ref,date:day,label:'Marchand fictif',cents:-5000,metadata:{}};
const at=n=>new Date(Date.parse(day+'T08:00:00Z')+n*60000).toISOString();
const read=(rows,n)=>({status:'complete',rows,observedAt:at(n)});
const statement=(rows,n=0,entries=[],balance=95000)=>({key,currency:'EUR',institution:'Fictif',accountName:'Test · 1234',from:addDays(day,-20),asOf:day,balance,entries,balanceType:'ITAV',balanceKind:'available',observedAt:at(n),metadataVersion:1,pendingRead:read(rows,n)});
const booked={id:ref,date:day,label:row.label,cents:-5000};
async function setup(){const db=new DatabaseSync(':memory:'),io={execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}},r=new LiveRepository(io);await r.enableLive();return {db,r,io};}
const snap=async r=>({data:await r.loadAll(),prefs:budgetPrefs(await r.getPreferencesJson()),day});
const totals=(d)=>{const v=reservationView(d,accountId,day);return [v.real,v.totalReservedCents,v.unallocatedCents];};
const command=(p,action,target,extra)=>({id:'M'.repeat(22),base:Date.parse(p.payload.genere_le),expires:Date.now()+600000,action,target,...extra});

test('MCP classification only preserves pending pocket and payday boundary before and after BOOK',async()=>{
 const {db,r}=await setup();try{
 await r.importStatement(statement([],0,[],100000));
 await saveEnvelope(r,accountId,{id:'p',name:'Pochette',budget:20000,frequency:'monthly',words:[]},day,true);
 await r.setSalary({accountId,monthlyCents:100000});
 const next=addDays(day,30),month=monthKeyOf(next);
 await r.confirmSalaryPeriod(accountId,day,month,next);
 await r.importStatement(statement([row],1));
 await r.editPendingOperation(pendingDisplay(await r.loadAll())[0],{classification:{pocketId:'p',budgetRule:'Envies',category:'A',cycle:{day,month,inCurrent:true}}});
 const before=await snap(r),p=richSnapshot(before,defaultRichScope,now);
 assert.deepEqual(totals(before.data),[95000,15000,80000]);
 const target=p.payload.operations.find(x=>x.statut==='pending').ref;
 await previewChange(p,command(p,'classer_operation',target,{rule:'Besoins',category:'B'})).run(r);
 let d=await r.loadAll(),pending=pendingDisplay(d)[0];
 assert.deepEqual(totals(d),[95000,15000,80000]);
 assert.equal(pending.classified.pocketAssignments[0].pocketId,'p');
 assert.deepEqual(pending.edit.classification.cycle,{day,month,inCurrent:true});
 await r.importStatement(statement([],2,[booked]));d=await r.loadAll();
 assert.equal(d.transactions[0].pocketAssignments[0].pocketId,'p');assert.equal(d.transactions[0].categoryId,'B');
 assert.deepEqual(totals(d),[95000,15000,80000]);assert.equal(pendingDisplay(d).length,0);
 }finally{db.close();}
});
test('historical BOOK does not consume live pending intent; current BOOK transfers recurring forecast exactly once',async()=>{
 const {db,r}=await setup();try{
 await r.importStatement(statement([row]));
 const flow={id:'flow-test',accountId,label:'Prévision',kind:'expense',amountCents:-5000,startDate:day,endDate:day,intervalMonths:1};
 await saveCashflow(r,flow);
 await r.editPendingOperation(pendingDisplay(await r.loadAll())[0],{forecast:{id:flow.id+'@'+day,amount:-5000},classification:{budgetRule:'Envies',category:'Test'}});
 let d=await r.loadAll();assert.deepEqual(totals(d),[95000,0,95000]);
 await r.importHistorical({historyOnly:true,key,currency:'EUR',institution:'Fictif',accountName:'Test',from:day,to:day,metadataVersion:1,entries:[booked],pendingRead:read([],1)});
 d=await r.loadAll();assert.deepEqual(totals(d),[95000,0,95000]);assert.equal(budgetTransactions(d,day).length,1);assert.equal(operationData(d,day).transactions.length,1);
 await r.importStatement(statement([],2,[booked]));d=await r.loadAll();
 assert.deepEqual(totals(d),[95000,0,95000]);assert.equal(d.transactions[0].forecastOccurrenceId,flow.id+'@'+day);
 assert.equal(d.transactions[0].categoryId,'Test');assert.equal(budgetTransactions(d,day).length,1);
 await r.importStatement(statement([],2,[booked]));assert.deepEqual(totals(await r.loadAll()),[95000,0,95000]);
 }finally{db.close();}
});
test('salary linked to already funded cycle: stable identity, MCP guard and second credit rejection',async()=>{
 const {db,r}=await setup();try{
 const entries=[{...booked,cents:100000,label:'Paie fictive'},{...booked,id:'C'.repeat(43),cents:10000,label:'Autre crédit'}];
 await r.importStatement(statement([],0,entries,110000));
 await r.setSalary({accountId,monthlyCents:100000});
 await saveEnvelope(r,accountId,{id:'p',name:'Pochette',budget:20000,frequency:'monthly',words:[]},day,true);
 const next=addDays(day,30),month=monthKeyOf(next);
 await r.confirmSalaryPeriod(accountId,day,month,next);
 const d=await r.loadAll(),first=d.transactions.find(t=>t.amountCents===100000),second=d.transactions.find(t=>t.amountCents===10000);
 await confirmLinkedSalary(r,first.id,accountId,day,Number(next.slice(8)));
 const s=await snap(r);assert.equal(s.data.renewals[0].salaryCreditId,first.id);assert.deepEqual(s.data.allocations,d.allocations);
 const p=richSnapshot(s,defaultRichScope,now),row=p.payload.operations.find(x=>x.montant_centimes===100000);
 assert.equal(row.paie,true);assert.throws(()=>previewChange(p,command(p,'classer_operation',row.ref,{rule:null,category:'Test'})));
 await assert.rejects(confirmLinkedSalary(r,second.id,accountId,day,Number(next.slice(8))),/autre paie/);
 }finally{db.close();}
});
test('proof includes nonshared bank balance and calendar state; masking custom categories and short bank suffix',async()=>{
 const {db,r}=await setup();try{
 await r.importStatement(statement([],0,[booked]));
 const s=await snap(r),t={...s.data.transactions[0],categoryId:'Catégorie personnelle 123'};
 const data={...s.data,transactions:[t]};
 const p=richSnapshot({...s,data},defaultRichScope,now);assert.equal(p.payload.operations[0].categorie,'Catégorie personnalisée 1');assert.doesNotMatch(p.json,/Catégorie personnelle 123/);
 const labels=richSnapshot({...s,data},{...defaultRichScope,libelles:true},now);assert.doesNotMatch(labels.payload.comptes[0].nom,/1234/);
 const scope={...defaultRichScope,historique:0},initial=richSnapshot({...s,data},scope,now);
 const changed={...data,bankBalanceReferences:{...data.bankBalanceReferences,[accountId]:{...data.bankBalanceReferences[accountId],amountCents:95001}}};
 assert.notEqual(initial.proof,richSnapshot({...s,data:changed},scope,now).proof);
 assert.notEqual(initial.proof,richSnapshot({...s,data:{...data,calendarOpenings:[{id:'p',day}]}},scope,now).proof);
 }finally{db.close();}
});
test('balance regression is explicit, unaffected account still computable',async()=>{
 const {db,r}=await setup();try{
 const yesterday=addDays(day,-1);const other=await createTestAccount(r,'Autre fictif',20000,yesterday);await r.importStatement(statement([],0,[],100000));
 const d=await r.loadAll();assert.throws(()=>euroPortfolio(d,yesterday),/historique/);
 const p=createBudgetProjection(d,yesterday,{excludeUnavailable:true});assert.equal(p.unavailableAccountIds.has(accountId),true);
 assert.deepEqual(euroPortfolio(d,yesterday,undefined,p).rows.map(x=>x.account.id),[other]);
 }finally{db.close();}
});
test('classification and cycle are atomic; salary configuration and preferences are atomic',async()=>{
 const {db,r,io}=await setup();try{
 await r.importStatement(statement([],0,[booked]));
 await saveEnvelope(r,accountId,{id:'p',name:'Pochette',budget:20000,frequency:'monthly',words:[]},day,true);
 await r.setSalary({accountId,monthlyCents:100000});
 const next=addDays(day,30),month=monthKeyOf(next);
 await r.confirmSalaryPeriod(accountId,day,month,next);
 const before=await snap(r),tx=before.data.transactions[0],original=io.runAsync;
 const fail=(part)=>io.runAsync=async(s,a)=>{if(s.includes(part))throw Error('Échec transaction fictif');return original(s,a)};
 fail('INSERT INTO envelope_periods');
 await assert.rejects(r.saveOperationClassification(tx.id,accountId,day,'p','Envies','Catégorie',false,{day,month,inCurrent:true}),/fictif/);
 assert.deepEqual(await snap(r),before);
 io.runAsync=original;
 await r.saveOperationClassification(tx.id,accountId,day,'p','Envies','Catégorie',false,{day,month,inCurrent:true});
 const after=await snap(r);assert.equal(after.data.transactions[0].categoryId,'Catégorie');assert.ok(!after.data.renewals[0].previousToday.includes(tx.id));
 fail('INSERT INTO app_preferences');
 await assert.rejects(saveSalaryConfiguration(r,{accountId,monthlyCents:120000},{accountId,dayOfMonth:28}),/fictif/);
 assert.deepEqual(await snap(r),after);
 io.runAsync=original;
 await saveSalaryConfiguration(r,{accountId,monthlyCents:120000},{accountId,dayOfMonth:28});
 const updated=await snap(r);assert.equal(updated.data.salary.monthlyCents,120000);assert.equal(updated.prefs.paydaySchedule.dayOfMonth,28);
 }finally{db.close();}
});
test('pending exclusion edited after historical read is the final live BOOK decision',async()=>{
 const {db,r}=await setup();try{
 await r.importStatement(statement([row]));
 await r.importHistorical({historyOnly:true,key,currency:'EUR',institution:'Fictif',accountName:'Test',from:day,to:day,metadataVersion:1,entries:[booked]});
 const pending=pendingDisplay(await r.loadAll())[0];await r.editPendingOperation(pending,{decision:'exclude'});
 await r.importStatement(statement([],2,[booked]));let d=await r.loadAll();
 assert.equal(d.transactions.length,0);assert.equal(d.bankInternalMovements.length,1);assert.equal(d.bankHistoryOnlyIds?.length??0,0);
 assert.equal(pendingDisplay(d).length,0);
 }finally{db.close();}
});

test('current sync historical fallback suspends unavailable PDNG without changing booked balance; custom history does not',async()=>{
 const {db,r}=await setup();try{
  const current={...statement([row],0,[],100000),balanceKind:'booked',balanceType:'ITBD'};
  await r.importStatement(current);
  await saveEnvelope(r,accountId,{id:'p',name:'Pochette',budget:20000,frequency:'monthly',words:[]},day,true);
  await r.editPendingOperation(pendingDisplay(await r.loadAll())[0],{classification:{pocketId:'p',budgetRule:'Envies',category:'Test'}});
  const original=await r.loadAll(),before=reservationView(original,accountId,day);
  assert.equal(before.effectiveReal,95000);assert.equal(before.totalReservedCents,15000);
  const history={historyOnly:true,key,currency:'EUR',institution:'Fictif',accountName:'Test',from:day,to:day,metadataVersion:1,balanceUnavailable:['ITBD'],entries:[],pendingRead:{status:'unavailable',observedAt:at(1),reason:'unavailable'}};
  await r.importHistorical(history,'custom');
  let d=await r.loadAll();assert.deepEqual(d.bankPending,original.bankPending);
  const {pendingRead,...withoutRead}=history;await assert.rejects(r.importHistorical(withoutRead,'current-fallback'),/manquant/);assert.deepEqual(await r.loadAll(),d);
  await r.importHistorical(history,'current-fallback');
  d=await r.loadAll();const after=reservationView(d,accountId,day);
  assert.equal(d.bankPending[accountId].status,'unavailable');
  assert.deepEqual(d.bankPending[accountId].rows,original.bankPending[accountId].rows);
  assert.deepEqual(d.bankPending[accountId].edits,original.bankPending[accountId].edits);
  assert.deepEqual(d.bankBalanceReferences,original.bankBalanceReferences);
  assert.equal(pendingDisplay(d)[0].stale,true);
  assert.equal(after.real,100000);assert.equal(after.effectiveReal,100000);assert.equal(after.totalReservedCents,20000);
  // A later verified current fallback re-establishes the pending projection,
  // still without replacing the cash snapshot or consuming the deferred edit.
  await r.importHistorical({...history,pendingRead:read([row],2)},'current-fallback');
  d=await r.loadAll();assert.equal(d.bankPending[accountId].status,'complete');assert.equal(reservationView(d,accountId,day).effectiveReal,95000);
  assert.equal(pendingDisplay(d)[0].edit.classification.category,'Test');
  await r.importStatement({...current,asOf:day,observedAt:at(3),balance:95000,entries:[booked],pendingRead:read([],3)});
  d=await r.loadAll();assert.equal(d.transactions.length,1);assert.equal(d.transactions[0].categoryId,'Test');
  assert.equal(d.transactions[0].pocketAssignments[0].pocketId,'p');assert.equal(pendingDisplay(d).length,0);
  assert.equal(reservationView(d,accountId,day).effectiveReal,95000);
 }finally{db.close();}
});

test('both current-reading fallback branches pass explicit current mode; custom route remains isolated',()=>{
 const panel=readFileSync(new URL('../LiveBankPanel.tsx',import.meta.url),'utf8'),screen=readFileSync(new URL('../JalonDeux.tsx',import.meta.url),'utf8');
 const shared=readFileSync(new URL('../src/data/bankSync.ts',import.meta.url),'utf8');
 const current=shared.slice(shared.indexOf('async function fetchCurrent('),shared.indexOf('export async function synchronizeBankConnections('));
 assert.match(panel,/synchronizeBankConnections\(bs,p,/);
 const custom=panel.slice(panel.indexOf('const fetchCustom='));
 assert.match(current,/commitHistory\(result,'current-fallback'\)/);
 assert.match(current,/commitHistory\(history,'current-fallback'\)/);
 assert.match(custom,/commitHistory\(result,'custom'\)/);
 assert.match(screen,/r\.importHistorical\(statement,mode\)/);
});
