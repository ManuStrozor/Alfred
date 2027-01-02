import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {LiveRepository} from '../src/data/liveBank.ts';
import {SqliteAlfredRepository} from '../src/data/sqliteRepository.ts';
import {MIGRATIONS} from '../src/data/schema.ts';
import {createTestAccount,recordExpense,reservationView} from '../src/data/reservation.ts';
import {saveEnvelope,envelopeFigures} from '../src/data/envelopes.ts';
import {commitmentOccurrences,nextCommitmentDue,commitmentRate} from '../src/data/commitments.ts';
import {forecastMonths} from '../src/data/budgetTools.ts';
import {portfolioOutlook} from '../src/data/parity.ts';
import {annualOutlook,protectedFuture} from '../src/data/provisions.ts';
import {budgetDistribution} from '../src/data/budgetDistribution.ts';
import {pendingDisplay} from '../src/data/bankPending.ts';
const day='2027-01-01';
const io=db=>({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});
const commitment=(overrides={})=>({kind:'subscription',firstDue:'2027-01-15',frequency:'monthly',interval:1,rates:[{from:day,amountCents:1999},{from:'2027-02-01',amountCents:2999}],...overrides});
const form=(c,overrides={})=>({id:'contract',name:'Contrat fictif',budget:1999,frequency:c?.frequency??'monthly',words:['Marchand fictif'],commitment:c,...overrides});
const totals=(d,id,date)=>{const v=reservationView(d,id,date);return [v.real,v.totalReservedCents,v.unallocatedCents];};
for(const storage of ['memory','sqlite']){
 test(storage+': échéances, hausse datée, fin et paiement sans double comptage; pas de mouvement synthétique',async()=>{
  const db=storage==='sqlite'?new DatabaseSync(':memory:'):null,r=db?new SqliteAlfredRepository(io(db)):new MemoryAlfredRepository();try{
   if(db)await r.migrate();
   const id=await createTestAccount(r,'Compte fictif',100000,day);
   const c=commitment({endDate:'2027-03-15'});
   await saveEnvelope(r,id,form(c),day,true);
   const initial=await r.loadAll(),p=initial.pockets[0];
   assert.deepEqual(totals(initial,id,day),[100000,1999,98001]);assert.equal(initial.allocations.length,0);assert.equal(initial.transactions.length,0);
   assert.equal(nextCommitmentDue(p.commitment,day).date,'2027-01-15');
   await r.setSalary({accountId:id,monthlyCents:100000});
   await r.confirmSalaryPeriod(id,day,'2027-01','2027-02-01');
   await recordExpense(r,id,p.id,1999,'Marchand fictif','2027-01-15','pay-1');
   let d=await r.loadAll();assert.deepEqual(totals(d,id,'2027-01-15'),[98001,0,98001]);
   const forecast=forecastMonths(d,'2027-01-15',3,{accountId:id,dayOfMonth:1});
   assert.deepEqual(forecast.months.map(x=>[x.month,x.available]),[['2027-02',195002],['2027-03',292003],['2027-04',392003]]);
   const before=await r.loadAll();await assert.rejects(saveEnvelope(r,id,form({...c,rates:[{from:day,amountCents:5000},...c.rates.slice(1)]}), '2027-01-16',false),/effectifs/);
   assert.deepEqual(await r.loadAll(),before);
   await saveEnvelope(r,id,form({...c,rates:[...c.rates,{from:'2027-03-01',amountCents:3500}]}),'2027-01-16',false);
   d=await r.loadAll();assert.deepEqual(d.renewals,before.renewals);assert.deepEqual(d.allocations,before.allocations);assert.deepEqual(d.transactions,before.transactions);
   assert.deepEqual(totals(d,id,'2027-03-01'),[98001,3500,94501]);
   assert.deepEqual(totals(d,id,'2027-04-01'),[98001,0,98001]);
   if(db){const re=new SqliteAlfredRepository(io(db));await re.migrate();const persisted=await re.loadAll();assert.deepEqual(persisted,d);}
  }finally{db?.close();}
 });
}
test('31 du mois, annuel bissextile, intervalle, gratuité puis activation et fin inclusive',()=>{
 const c=commitment({firstDue:'2027-01-31',endDate:'2027-04-30',rates:[{from:day,amountCents:0},{from:'2027-04-01',amountCents:2999}]});
 assert.deepEqual(commitmentOccurrences(c,day,'2027-06-30'),[{date:'2027-01-31',amountCents:0},{date:'2027-02-28',amountCents:0},{date:'2027-03-31',amountCents:0},{date:'2027-04-30',amountCents:2999}]);
 assert.equal(nextCommitmentDue(c,'2027-05-01'),null);assert.equal(commitmentRate(c,'2027-05-01'),null);
 const annual=commitment({frequency:'yearly',firstDue:'2028-02-29',rates:[{from:'2028-01-01',amountCents:10800}]});
 assert.deepEqual(commitmentOccurrences(annual,'2028-01-01','2032-12-31').map(x=>x.date),['2028-02-29','2029-02-28','2030-02-28','2031-02-28','2032-02-29']);
 assert.deepEqual(commitmentOccurrences({...c,interval:2},day,'2027-04-30').map(x=>x.date),['2027-01-31','2027-03-31']);
});
test('hebdomadaire: deux tarifs dans le cycle confirmé et paiement intermédiaire, sans double provision',async()=>{
 const r=new MemoryAlfredRepository(),id=await createTestAccount(r,'Fictif',100000,day);
 await r.setSalary({accountId:id,monthlyCents:100000});const c=commitment({frequency:'weekly',firstDue:'2027-01-08',rates:[{from:day,amountCents:1000},{from:'2027-01-20',amountCents:1500}]});
 await saveEnvelope(r,id,form(c),day,true);await r.confirmSalaryPeriod(id,day,'2027-01','2027-02-01');
 let d=await r.loadAll();assert.deepEqual(totals(d,id,day),[100000,5000,95000]);
 await recordExpense(r,id,'contract',1000,'Marchand fictif','2027-01-08','paid');
 d=await r.loadAll();assert.deepEqual(totals(d,id,'2027-01-08'),[99000,4000,95000]);assert.equal(protectedFuture(d,d.pockets[0],'2027-01-08'),0);
 assert.equal(budgetDistribution(d,'2027-01-08',{}, {},undefined,id).reserved,4000);
});
test('annuel: tarif futur 108→120, contributions historiques intactes, réserve pleine avant échéance, aucun double coût',async()=>{
 const r=new MemoryAlfredRepository(),id=await createTestAccount(r,'Fictif',100000,day);
 const c=commitment({frequency:'yearly',firstDue:'2027-03-15',rates:[{from:day,amountCents:10800},{from:'2027-03-01',amountCents:12000}]});
 await saveEnvelope(r,id,form(c,{budget:10800}),day,true);await r.setSalary({accountId:id,monthlyCents:100000});
 await r.confirmSalaryPeriod(id,day,'2027-01','2027-02-01');
 let d=await r.loadAll();assert.equal(protectedFuture(d,d.pockets[0],day),1000);
 const prior=structuredClone(d.renewals);
 await r.confirmSalaryPeriod(id,'2027-02-01','2027-02','2027-03-01');
 d=await r.loadAll();assert.deepEqual(d.renewals[0],prior[0]);assert.equal(protectedFuture(d,d.pockets[0],'2027-02-01'),2000);
 const outlook=annualOutlook(d,d.pockets[0],'2027-02-01',0,'2027-03-01',1);assert.equal(outlook.due,'2027-03-15');assert.equal(outlook.saved,2000);assert.equal(outlook.monthly,1000);
 const fc=forecastMonths(d,'2027-02-01',2,{accountId:id,dayOfMonth:1});
 assert.equal(fc.months[0].available,188000); // 98k baseline + 100k salary - 10k unreserved annual due
 await r.confirmSalaryPeriod(id,'2027-03-01','2027-03','2027-04-01');d=await r.loadAll();
 assert.deepEqual(totals(d,id,'2027-03-01'),[100000,12000,88000]);
 await recordExpense(r,id,'contract',12000,'Marchand fictif','2027-03-15','annual-paid');
 d=await r.loadAll();assert.deepEqual(totals(d,id,'2027-03-15'),[88000,0,88000]);assert.equal(d.renewals[0].annual[0].amount,1000);
});
test('old pocket migration additive v12, historical budget/status preserved and future tariff correction reversible',async()=>{
 const db=new DatabaseSync(':memory:');try{
  for(const m of MIGRATIONS.filter(m=>m.version<=12))db.exec(m.sql);db.exec('PRAGMA user_version=12');
  db.prepare("INSERT INTO accounts(id,name,type,currency,opening_balance_cents,opening_date,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)").run('a','Fictif','checking','EUR',100000,'2026-12-01',day,day);
  db.prepare("INSERT INTO pockets(id,name,color,account_id,budget_frequency,budget_cents,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)").run('contract','Ancien','#146047','a','monthly',20000,day,day);
  db.prepare("INSERT INTO pocket_allocations(id,pocket_id,date,amount_cents,source,created_at,updated_at) VALUES(?,?,?,?,?,?,?)").run('old','contract','2026-12-01',20000,'manual',day,day);
  const r=new SqliteAlfredRepository(io(db)),before=await r.loadAll();await r.migrate();
  const after=await r.loadAll();assert.deepEqual(after,before);assert.equal(db.prepare('PRAGMA user_version').get().user_version,MIGRATIONS.at(-1).version);
  const c=commitment({firstDue:'2027-02-15'});
  await saveEnvelope(r,'a',form(c,{budget:20000}),day,false);
  let d=await r.loadAll();assert.equal(envelopeFigures(d,d.pockets[0],'2026-12-31').left,20000);
  assert.deepEqual(d.allocations,before.allocations);assert.equal(reservationView(d,'a',day).totalReservedCents,0);
  await saveEnvelope(r,'a',form(null,{budget:20000}),day,false);d=await r.loadAll();
  assert.equal(d.pockets[0].commitment,undefined);assert.deepEqual(d.allocations,before.allocations);assert.equal(envelopeFigures(d,d.pockets[0],day).left,20000);
 }finally{db.close();}
});
test('PDNG pending then BOOK: one assigned engagement debit preserves available',async()=>{
 const db=new DatabaseSync(':memory:');try{
 const r=new LiveRepository(io(db));await r.enableLive();const key='A'.repeat(43),id='eb:'+key,ref='B'.repeat(43);
 const at=n=>day+'T'+String(n).padStart(2,'0')+':00:00Z';
 const statement=(rows,n,entries,balance)=>({key,currency:'EUR',institution:'Fictif',accountName:'Test',from:'2026-12-01',asOf:day,balance,entries,balanceType:'ITAV',balanceKind:'available',observedAt:at(n),metadataVersion:1,pendingRead:{status:'complete',rows,observedAt:at(n)}});
 await r.importStatement(statement([],8,[],100000));
 await saveEnvelope(r,id,form(commitment({firstDue:day})),day,true);
 const row={reference:ref,date:day,label:'Marchand fictif',cents:-1999,metadata:{}};
 await r.importStatement(statement([row],9,[],98001));let d=await r.loadAll();assert.equal(pendingDisplay(d)[0].classified.pocketAssignments[0].pocketId,'contract');assert.deepEqual(totals(d,id,day),[98001,0,98001]);
 await r.importStatement(statement([],10,[{id:ref,date:day,label:row.label,cents:-1999}],98001));d=await r.loadAll();assert.deepEqual(totals(d,id,day),[98001,0,98001]);assert.equal(d.transactions.length,1);assert.equal(pendingDisplay(d).length,0);
 }finally{db.close();}
});
test('overrun of first weekly commitment does not consume later higher-rate obligation',async()=>{
 const r=new MemoryAlfredRepository(),id=await createTestAccount(r,'Fictif',100000,day),c=commitment({frequency:'weekly',firstDue:'2027-01-08',rates:[{from:day,amountCents:1000},{from:'2027-01-15',amountCents:2000}]});
 await saveEnvelope(r,id,form(c),day,true);
 await recordExpense(r,id,'contract',1500,'Marchand fictif','2027-01-08','paid');
 const d=await r.loadAll();assert.deepEqual(envelopeFigures(d,d.pockets[0],'2027-01-08'),{funded:7000,spent:1500,left:6000});assert.deepEqual(totals(d,id,'2027-01-08'),[98500,6000,92500]);
});
test('future annual cancellation retains past provisions and does not invent an occurrence',async()=>{
 const r=new MemoryAlfredRepository(),id=await createTestAccount(r,'Fictif',100000,day),c=commitment({frequency:'yearly',firstDue:'2027-12-01',rates:[{from:day,amountCents:12000}]});
 await saveEnvelope(r,id,form(c),day,true);await r.setSalary({accountId:id,monthlyCents:100000});await r.confirmSalaryPeriod(id,day,'2027-01','2027-02-01');
 const before=await r.loadAll();assert.equal(protectedFuture(before,before.pockets[0],day),1000);
 await assert.rejects(saveEnvelope(r,id,form(null),day,false),/provisions/);
 await assert.rejects(saveEnvelope(r,id,form({...c,firstDue:'2027-12-02'}),day,false),/provisions/);
 await saveEnvelope(r,id,form({...c,endDate:day}),day,false);
 const d=await r.loadAll();assert.deepEqual(d.renewals,before.renewals);assert.equal(nextCommitmentDue(d.pockets[0].commitment,day),null);assert.equal(protectedFuture(d,d.pockets[0],day),0);
});
test('MCP legacy edit refused for commitment; current rate exported and local proof changes even for future rate',async()=>{
 const {parisBudgetDay}=await import('../src/data/localRefresh.ts');
 const {richSnapshot,defaultRichScope,previewChange}=await import('../src/data/chatGptRich.ts');
 const {budgetPrefs}=await import('../src/data/dailyBudget.ts');
 const {addDays}=await import('../src/domain/dates.ts');
 const now=new Date(),date=parisBudgetDay(now),r=new MemoryAlfredRepository(),id=await createTestAccount(r,'Fictif',100000,date),c=commitment({firstDue:date,rates:[{from:date,amountCents:1999},{from:addDays(date,30),amountCents:2999}]});
 await saveEnvelope(r,id,form(c),date,true);
 const s={data:await r.loadAll(),prefs:budgetPrefs(null),day:date},p=richSnapshot(s,defaultRichScope,now);
 assert.equal(p.payload.pochettes[0].budget_centimes,1999);
 assert.throws(()=>previewChange(p,{id:'A'.repeat(22),base:now.getTime(),expires:Date.now()+600000,action:'modifier_pochette',target:p.payload.pochettes[0].ref,cents:100,rule:'Envies'}));
 await saveEnvelope(r,id,form({...c,rates:[c.rates[0],{...c.rates[1],amountCents:3500}]}),date,false);
 const after=richSnapshot({...s,data:await r.loadAll()},defaultRichScope,now);
 assert.notEqual(after.proof,p.proof);assert.equal(after.payload.pochettes[0].budget_centimes,1999);
});
test('same-day payment before confirmed payroll pays exact scheduled due without reserve twice',async()=>{
 const r=new MemoryAlfredRepository(),id=await createTestAccount(r,'Fictif',100000,day),c=commitment({firstDue:day});
 await saveEnvelope(r,id,form(c),day,true);await r.setSalary({accountId:id,monthlyCents:100000});
 await recordExpense(r,id,'contract',1999,'Marchand fictif',day,'prior-pay');
 await r.confirmSalaryPeriod(id,day,'2027-01','2027-02-01');
 const d=await r.loadAll();assert.ok(d.renewals[0].previousToday.includes('prior-pay'));assert.deepEqual(totals(d,id,day),[98001,0,98001]);assert.equal(envelopeFigures(d,d.pockets[0],day).spent,0);
});
test('reviewer annual early actual 20 Feb for 15 Mar: no duplicated reserve through payroll or pending promotion',async()=>{
 const db=new DatabaseSync(':memory:');try{
 const r=new LiveRepository(io(db));await r.enableLive();const key='A'.repeat(43),id='eb:'+key,ref='B'.repeat(43);
 const statement=(asOf,rows,entries,balance,hour=8)=>({key,currency:'EUR',institution:'Fictif',accountName:'Test',from:day,asOf,balance,entries,balanceType:'ITAV',balanceKind:'available',observedAt:asOf+'T'+String(hour).padStart(2,'0')+':00:00Z',metadataVersion:1,pendingRead:{status:'complete',rows,observedAt:asOf+'T'+String(hour).padStart(2,'0')+':00:00Z'}});
 await r.importStatement(statement(day,[],[],100000));
 const c=commitment({frequency:'yearly',firstDue:'2027-03-15',rates:[{from:day,amountCents:12000}]});
 await saveEnvelope(r,id,form(c),day,true);await r.setSalary({accountId:id,monthlyCents:100000});
 await r.confirmSalaryPeriod(id,day,'2027-01','2027-02-01');await r.confirmSalaryPeriod(id,'2027-02-01','2027-02','2027-03-01');
 let d=await r.loadAll();assert.deepEqual(totals(d,id,'2027-02-01'),[100000,2000,98000]);
 const row={reference:ref,date:'2027-02-20',label:'Marchand fictif',cents:-12000,metadata:{}};
 await r.importStatement(statement('2027-02-20',[row],[],88000));d=await r.loadAll();assert.deepEqual(totals(d,id,'2027-02-20'),[88000,0,88000]);
 await r.confirmSalaryPeriod(id,'2027-03-01','2027-03','2027-04-01');d=await r.loadAll();assert.deepEqual(totals(d,id,'2027-03-01'),[88000,0,88000]);
 await r.importStatement(statement('2027-03-01',[],[{id:ref,date:row.date,label:row.label,cents:-12000}],88000));d=await r.loadAll();
 assert.deepEqual(totals(d,id,'2027-03-01'),[88000,0,88000]);assert.equal(d.transactions.length,1);assert.equal(pendingDisplay(d).length,0);
 assert.deepEqual(d.renewals.slice(0,2).map(e=>e.annual[0].amount),[1000,1000]);
 assert.equal(annualOutlook(d,d.pockets[0],'2027-03-01',0).shortfall,0);
 }finally{db.close();}
});
test('monthly early exact debit crossing payday: next due already covered, unmatched/ambiguous never silently offset',async()=>{
 const {commitmentSettlementReview}=await import('../src/data/commitments.ts');
 const r=new MemoryAlfredRepository(),id=await createTestAccount(r,'Fictif',100000,day),c=commitment({firstDue:'2027-02-01',rates:[{from:day,amountCents:2000}]});
 await saveEnvelope(r,id,form(c),day,true);await r.setSalary({accountId:id,monthlyCents:100000});await r.confirmSalaryPeriod(id,day,'2027-01','2027-02-01');
 await recordExpense(r,id,'contract',2000,'Marchand fictif','2027-01-28','early');
 let d=await r.loadAll();assert.deepEqual(totals(d,id,'2027-01-28'),[98000,0,98000]);assert.deepEqual(commitmentSettlementReview(d,d.pockets[0],'2027-01-28'),[]);
 await r.confirmSalaryPeriod(id,'2027-02-01','2027-02','2027-03-01');d=await r.loadAll();assert.deepEqual(totals(d,id,'2027-02-01'),[98000,0,98000]);
 await assert.rejects(saveEnvelope(r,id,form({...c,endDate:'2027-01-31'}),'2027-01-29',false),/rapprochée/);
 const earlier=d.transactions[0],ambig={...d,transactions:[earlier,{...earlier,id:'other',date:'2027-01-29'}]};
 assert.deepEqual(commitmentSettlementReview(ambig,ambig.pockets[0],'2027-02-01'),['2027-02-01']);
 assert.deepEqual(totals(ambig,id,'2027-02-01'),[96000,2000,94000]);
});
test('configured payday 15 without confirmation: due 1 Feb reserved on 25 Jan across all budget projections',async()=>{
 const {saveSalaryConfiguration}=await import('../src/data/dailyBudget.ts');const {createBudgetProjection}=await import('../src/data/bankPending.ts');
 const r=new MemoryAlfredRepository(),id=await createTestAccount(r,'Fictif',100000,day),schedule={accountId:id,dayOfMonth:15},date='2027-01-25';
 await saveSalaryConfiguration(r,{accountId:id,monthlyCents:100000},schedule);
 const c=commitment({firstDue:'2027-02-01',rates:[{from:date,amountCents:2000}]});
 await saveEnvelope(r,id,form(c),date,true);
 const d=await r.loadAll(),p=createBudgetProjection(d,date,{schedule});
 assert.equal(reservationView(d,id,date,schedule).totalReservedCents,2000);
 assert.equal(envelopeFigures(d,d.pockets[0],date,p).left,2000);
 assert.equal(budgetDistribution(d,date,{}, {},schedule,id,p).remaining,98000);
 assert.equal(portfolioOutlook(d,date,1,schedule,p)[0].rows[0].available,196000);
});
