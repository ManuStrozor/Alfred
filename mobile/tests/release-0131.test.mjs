import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {SqliteAlfredRepository} from '../src/data/sqliteRepository.ts';
import {createTestAccount,reservationView,euroPortfolio,monthlyBudgetPortfolio,recordExpense} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {envelopeFigures} from '../src/data/monthly.ts';
import {confirmLinkedSalary,budgetPeriod,inBudgetPeriod,dailyBudget,budgetPrefs} from '../src/data/dailyBudget.ts';
import {budgetDistribution} from '../src/data/budgetDistribution.ts';
import {saveCashflow,setCashflowBudgetRule,linkCashflow,monthlyAnalysis,portfolioOutlook,matchingCashflowCredits,cashflowOccurrences} from '../src/data/parity.ts';
import {stableUi} from '../src/design/uiProfile.ts';
const day='2026-12-28',start='2026-12-24',old='2026-11-25';
const adapter=db=>new SqliteAlfredRepository({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});
const flow=(a,id,date,amount,budgetRule)=>({id:'flow-'+id,accountId:a,label:id,kind:amount<0?'expense':'income',amountCents:amount,startDate:date,endDate:date,intervalMonths:1,...(budgetRule?{budgetRule}:{})});
for(const sqlite of [false,true])test('0.13.1 extra reservations, linked actual and historical salary are independent '+sqlite,async()=>{
 const db=new DatabaseSync(':memory:'),r=sqlite?adapter(db):new MemoryAlfredRepository();try{
 if(sqlite)await r.migrate();
 const a=await createTestAccount(r,'A',100000,'2026-11-01'),b=await createTestAccount(r,'B',30000,'2026-11-01');
 await r.setSalary({accountId:a,monthlyCents:100000});
 const credit=(id,date)=>({id,accountId:a,label:'Salaire',date,amountCents:100000,status:'booked',source:'bank',externalId:id,pocketAssignments:[]});
 await r.addTransaction(credit('prior',old));await r.addTransaction(credit('current',start));
 await saveEnvelope(r,a,{id:'food',name:'Courses',budget:20000,frequency:'monthly',words:[]},start,true);
 await saveEnvelope(r,a,{id:'year',name:'Annuel',budget:10800,frequency:'yearly',calendarRule:'A06-01',words:[]},start,true);
 await confirmLinkedSalary(r,'current',a,day,27);
 const prefs=await r.getPreferencesJson(),schedule=budgetPrefs(prefs).paydaySchedule;
 let d=await r.loadAll(),before=reservationView(d,a,day,schedule),baseline=dailyBudget(d,a,day,0,schedule);
 await confirmLinkedSalary(r,'prior',a,day,27);await confirmLinkedSalary(r,'prior',a,day,27);
 d=await r.loadAll();assert.equal(await r.getPreferencesJson(),prefs);assert.equal(d.renewals.length,2);
 assert.deepEqual(reservationView(d,a,day,schedule),before);assert.deepEqual(dailyBudget(d,a,day,0,schedule),baseline);
 const historical=budgetPeriod(d,day,schedule,1);assert.equal(historical.from,old);assert.equal(historical.end,start);assert.equal(historical.month,'2026-12');assert.ok(inBudgetPeriod(historical,d.transactions.find(t=>t.id==='prior'),day));assert.equal(monthlyAnalysis(d,'2026-12',a,day,{},{},historical).income,100000);
 const p=flow(a,'assurance','2027-01-10',-5000,'Besoins'),income=flow(a,'prime','2027-01-10',3000),later=flow(a,'later','2027-01-27',-8000,'Envies'),other=flow(b,'other','2027-01-10',-1000,'Envies');
 for(const f of [p,income,later,other])await saveCashflow(r,f);
 d=await r.loadAll();let view=reservationView(d,a,day,schedule),dist=budgetDistribution(d,day,{}, {},schedule,a);
 assert.equal(view.real,before.real);assert.equal(view.unallocatedCents,before.unallocatedCents-5000);assert.equal(view.plannedReservedCents,5000);
 assert.equal(dist.slices.find(s=>s.label==='Besoins').reserved,5000);assert.equal(dist.ruleDetails.Besoins[0].kind,'plan');assert.equal(dist.remaining,view.unallocatedCents);assert.equal(dailyBudget(d,a,day,0,schedule).available,view.unallocatedCents);
 assert.equal(monthlyBudgetPortfolio(d,day,euroPortfolio(d,day,schedule)).available,euroPortfolio(d,day,schedule).available);assert.equal(reservationView(d,b,day,schedule).plannedReservedCents,1000);
 // Future pay day itself belongs to the next cycle, not this reservation.
 const forecast=portfolioOutlook(d,day,1,schedule)[0];
 await recordExpense(r,a,null,5000,'assurance',day,'debit');
 const occurrence=p.id+'@'+p.startDate;await linkCashflow(r,occurrence,'debit',day);
 d=await r.loadAll();view=reservationView(d,a,day,schedule);dist=budgetDistribution(d,day,{},{},schedule,a);
 assert.equal(view.real,before.real-5000);assert.equal(view.plannedReservedCents,0);assert.equal(view.unallocatedCents,before.unallocatedCents-5000);assert.equal(dist.slices.find(s=>s.label==='Besoins').spent,5000);assert.equal(dist.slices.find(s=>s.label==='Besoins').reserved,0);
 assert.equal(portfolioOutlook(d,day,1,schedule)[0].available,forecast.available);
 assert.ok(monthlyAnalysis(d,'2027-01',a,day,{},{},budgetPeriod(d,day,schedule)).rules.some(x=>x.label==='Besoins'&&x.cents===5000));
 await setCashflowBudgetRule(r,p.id,'Envies');assert.equal(budgetDistribution(await r.loadAll(),day,{},{},schedule,a).slices.find(s=>s.label==='Envies').spent,5000);await setCashflowBudgetRule(r,p.id,'Besoins');
 await linkCashflow(r,occurrence,'debit',day,undefined,true);assert.equal(reservationView(await r.loadAll(),a,day,schedule).plannedReservedCents,5000);
 if(sqlite){const reopened=adapter(db);await reopened.migrate();const persisted=await reopened.loadAll();assert.equal(persisted.recurring.find(f=>f.id===p.id).budgetRule,'Besoins');assert.equal(persisted.renewals.find(e=>e.historicalOnly).salaryCreditId,'prior');}
 }finally{db.close()}
});
test('0.13.1 fixed interface preserves theme and amount privacy, ignores custom layout',()=>{
 const old={version:1,theme:'system',hideAmounts:true,hideNavLabels:false,recent:5,reduceMotion:true,start:'operations',nav:['home','operations']};
 const v=stableUi({uiProfile:old});assert.equal(v.theme,'system');assert.equal(v.hideAmounts,true);assert.equal(v.reduceMotion,true);assert.equal('nav' in v,false);assert.equal('blocks' in v,false);assert.equal('start' in v,false);
});

test('0.13.1 a salary received early closes the previous historical pay cycle immediately',async()=>{
 const r=new MemoryAlfredRepository(),a=await createTestAccount(r,'A',100000,'2026-11-01');
 await r.setSalary({accountId:a,monthlyCents:100000});
 for(const [id,date] of [['old','2026-11-25'],['now','2026-12-24']])await r.addTransaction({id,accountId:a,date,label:'Salaire',amountCents:100000,source:'bank',status:'booked',externalId:id,pocketAssignments:[]});
 await confirmLinkedSalary(r,'now',a,'2026-12-24',27);
 const prefs=await r.getPreferencesJson();await confirmLinkedSalary(r,'old',a,'2026-12-24',27);
 const d=await r.loadAll(),p=budgetPeriod(d,'2026-12-24',budgetPrefs(prefs).paydaySchedule,1);
 assert.equal(p.from,'2026-11-25');assert.equal(p.end,'2026-12-24');assert.equal(await r.getPreferencesJson(),prefs);
});

for(const sqlite of [false,true])test('0.15.0 late-created monthly pocket uses confirmed salary boundary without re-funding '+sqlite,async()=>{
 const db=new DatabaseSync(':memory:'),r=sqlite?adapter(db):new MemoryAlfredRepository();
 try{
  if(sqlite)await r.migrate();
  const a=await createTestAccount(r,'A',100000,'2026-11-01'),b=await createTestAccount(r,'B',10000,'2026-11-01');
  await r.setSalary({accountId:a,monthlyCents:100000});
  const tx=(id,date,amount,accountId=a,pocketAssignments=[])=>({id,accountId,date,amountCents:amount,label:id,source:'bank',status:'booked',externalId:id,pocketAssignments});
  await r.addTransaction(tx('pay',start,100000));
  await r.addTransaction(tx('before-pay',start,-200));
  await r.addTransaction(tx('prior-month','2026-12-02',-2160));
  await confirmLinkedSalary(r,'pay',a,day,28);
  await saveEnvelope(r,a,{id:'cloud',name:'Cloud',budget:2300,frequency:'monthly',words:[]},day,true);
  await saveEnvelope(r,b,{id:'other',name:'Other',budget:2300,frequency:'monthly',words:[]},day,true);
  let d=await r.loadAll();
  // Assign older debits after creating this pocket without changing their dates.
  const {reassign}=await import('../src/data/envelopes.ts');
  await reassign(r,a,'prior-month','cloud',day);
  const older=await r.loadAll();assert.deepEqual(envelopeFigures(older,older.pockets.find(p=>p.id==='cloud'),day),{funded:2300,spent:0,left:2300});
  await reassign(r,a,'before-pay','cloud',day);
  await r.addTransaction(tx('other-expense','2026-12-02',-100,b,[{pocketId:'other',amountCents:100}]));
  d=await r.loadAll();const schedule=budgetPrefs(await r.getPreferencesJson()).paydaySchedule,rules={cloud:'Envies'},get=()=>d.pockets.find(p=>p.id==='cloud');
  assert.equal(d.renewals[0].pockets.length,0);
  assert.deepEqual(envelopeFigures(d,get(),day),{funded:2300,spent:0,left:2300});
  assert.equal(envelopeFigures(d,d.pockets.find(p=>p.id==='other'),day).left,2200);
  let dist=budgetDistribution(d,day,rules,{},schedule,a);assert.equal(dist.from,start);
  assert.deepEqual(dist.ruleDetails.Envies.map(p=>[p.reserved,p.spent]),[[2300,0]]);
  await r.addTransaction(tx('after-pay',start,-300,a,[{pocketId:'cloud',amountCents:300}]));
  await r.addTransaction(tx('cycle-debit','2026-12-26',-400,a,[{pocketId:'cloud',amountCents:400}]));
  d=await r.loadAll();assert.deepEqual(envelopeFigures(d,get(),day),{funded:2300,spent:700,left:1600});
  dist=budgetDistribution(d,day,rules,{},schedule,a);assert.deepEqual(dist.ruleDetails.Envies.map(p=>[p.reserved,p.spent]),[[1600,700]]);
  await r.addTransaction(tx('next-pay','2027-01-28',100000));await confirmLinkedSalary(r,'next-pay',a,'2027-01-28',28);
  d=await r.loadAll();assert.deepEqual(envelopeFigures(d,get(),'2027-01-28'),{funded:2300,spent:0,left:2300});
  assert.equal(d.allocations.filter(x=>x.pocketId==='cloud').length,1);assert.equal(d.transactions.find(t=>t.id==='prior-month').pocketAssignments[0].amountCents,2160);
 }finally{db.close()}
});
