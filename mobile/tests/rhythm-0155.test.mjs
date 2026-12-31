import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {LiveRepository} from '../src/data/liveBank.ts';
import {createTestAccount,recordExpense,reservationView} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {bookTransfer} from '../src/data/bookedTransfers.ts';
import {recordManualCredit,saveCashflow,linkCashflow} from '../src/data/parity.ts';
import {dailyBudget,accountDailyBudget,saveSalaryConfiguration,rhythmRate} from '../src/data/dailyBudget.ts';
import {rhythmLevel} from '../src/domain/budgetIndicators.ts';
import {budgetDistribution} from '../src/data/budgetDistribution.ts';
import {estimatePurchase} from '../src/data/expenseEstimate.ts';
import {createBudgetProjection} from '../src/data/bankPending.ts';
const start='2027-01-01',day='2027-01-10',end='2027-02-01';
const io=db=>({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});
async function salary(r,amount=200000){
 const a=await createTestAccount(r,'Paie fictive',amount,start);
 await saveEnvelope(r,a,{id:'home',name:'Budget salaire',budget:10000,frequency:'monthly',words:[]},start,true);
 await saveSalaryConfiguration(r,{accountId:a,monthlyCents:amount},{accountId:a,dayOfMonth:1});
 await r.confirmSalaryPeriod(a,start,'2027-01',end);
 return {a,schedule:{accountId:a,dayOfMonth:1}};
}
test('secondary reference from booked receipts, typed transfer and own costs; matched income counted once; salary unchanged',async()=>{
 const r=new MemoryAlfredRepository(),{a,schedule}=await salary(r),b=await createTestAccount(r,'Second compte',10000,start);
 await saveEnvelope(r,b,{id:'monthly',name:'Budget',budget:10000,frequency:'monthly',words:[]},start,true);
 await saveEnvelope(r,b,{id:'yearly',name:'Annuel',budget:12000,frequency:'yearly',calendarRule:'A06-01',words:[]},start,true);
 await saveCashflow(r,{id:'flow-income',accountId:b,label:'Prime',kind:'income',amountCents:5000,startDate:'2027-01-03',endDate:'2027-01-03',intervalMonths:1});
 await saveCashflow(r,{id:'flow-future',accountId:b,label:'Crédit à venir',kind:'income',amountCents:80000,startDate:'2027-01-20',endDate:'2027-01-20',intervalMonths:1});
 await saveCashflow(r,{id:'flow-expense',accountId:b,label:'Frais à venir',kind:'expense',amountCents:-2000,startDate:'2027-01-20',endDate:'2027-01-20',intervalMonths:1});
 await recordManualCredit(r,b,'Même jour, ordre inconnu',90000,start,day,'boundary');
 await recordManualCredit(r,b,'Reçu',40000,'2027-01-02',day,'credit');
 await recordManualCredit(r,b,'Prime reçue',5000,'2027-01-03',day,'prime');
 await linkCashflow(r,'flow-income@2027-01-03','prime',day);
 await bookTransfer(r,{id:'same-day-transfer',fromAccountId:a,toAccountId:b,amountCents:3000,label:'Ordre incertain',date:start},start);
 await bookTransfer(r,{id:'transfer',fromAccountId:a,toAccountId:b,amountCents:15000,label:'Reçu',date:'2027-01-04'},'2027-01-04');
 let d=await r.loadAll(),p=createBudgetProjection(d,day,{schedule}),v=accountDailyBudget(d,b,day,0,schedule,undefined,{},p);
 assert.equal(v.initial,47000);assert.equal(v.planned,11000);assert.equal(v.extra,-2000);assert.equal(v.cycleDays,31);assert.equal(v.days,22);assert.equal(v.initialPace,47000/31);assert.equal(v.initialSource,'received');assert.equal(v.payday,null);
 assert.equal(v.available,reservationView(d,b,day,schedule,p).unallocatedCents);assert.equal(v.margin,Math.floor(v.available/22));assert.equal(v.weather.ratio,(v.available/22)/v.initialPace);assert.equal(rhythmRate(v.margin,'week'),v.margin*7);
 assert.deepEqual(accountDailyBudget(d,a,day,0,schedule),dailyBudget(d,a,day,0,schedule));
 assert.equal(budgetDistribution(d,day,{}, {},schedule,b,p).remaining,v.available);
 const old=v.initialPace;await recordManualCredit(r,b,'Nouveau crédit',10000,'2027-01-05',day,'new-credit');
 d=await r.loadAll();v=accountDailyBudget(d,b,day,0,schedule);assert.equal(v.initial,57000);assert.ok(v.initialPace>old);
 const estimate=estimatePurchase(d,b,null,1000,day,schedule);assert.equal(estimate.initialPace,v.initialPace);
});
test('no salary and no positive opening reference; calendar includes first day, deficit remains primary',async()=>{
 const r=new MemoryAlfredRepository(),b=await createTestAccount(r,'Second compte',1000,start);
 await saveEnvelope(r,b,{id:'budget',name:'Budget',budget:10000,frequency:'monthly',words:[]},start,true);
 let d=await r.loadAll(),v=accountDailyBudget(d,b,start,0);assert.equal(v.initial,null);assert.equal(v.initialPace,null);assert.equal(v.weather.ratio,null);assert.equal(rhythmLevel(v.weather.ratio,v.margin).label,'Déficit');
 await recordManualCredit(r,b,'Crédit du premier jour civil',5000,start,day,'first');d=await r.loadAll();v=accountDailyBudget(d,b,day,0);assert.equal(v.initial,-5000);assert.equal(v.initialPace,null);assert.equal(v.margin,Math.floor(-4000/22));
 await recordManualCredit(r,b,'Égalité',5000,'2027-01-02',day,'equal');d=await r.loadAll();v=accountDailyBudget(d,b,day,0);assert.equal(v.initial,0);assert.equal(v.initialPace,null);assert.equal(rhythmLevel(v.weather.ratio,v.margin),null);
 await recordManualCredit(r,b,'Positif',1000,'2027-01-03',day,'positive');d=await r.loadAll();v=accountDailyBudget(d,b,day,0);assert.equal(v.initialPace,1000/31);assert.ok(v.weather.ratio>0);
 const synthetic={...d,accounts:d.accounts.map(x=>x.id===b?{...x,openingBalanceCents:-100000}:x)};const negative=accountDailyBudget(synthetic,b,day,0);assert.ok(negative.initialPace>0);assert.equal(rhythmLevel(negative.weather.ratio,negative.margin).label,'Déficit');
});
test('real SQLite: PDNG credit, historical-only BOOK, then live promotion cannot enter reference before booked or count twice',async()=>{
 const db=new DatabaseSync(':memory:');try{
 const r=new LiveRepository(io(db));await r.enableLive();const {schedule}=await salary(r),key='A'.repeat(43),id='eb:'+key,ref='B'.repeat(43),historic='C'.repeat(43);
 const at=(d,h=8)=>d+'T'+String(h).padStart(2,'0')+':00:00Z';
 const statement=(asOf,rows,entries,balance,hour=8)=>({key,currency:'EUR',institution:'Fictif',accountName:'Test',from:start,asOf,balance,entries,balanceKind:'available',balanceType:'ITAV',observedAt:at(asOf,hour),metadataVersion:1,pendingRead:{status:'complete',rows,observedAt:at(asOf,hour)}});
 await r.importStatement(statement(start,[],[],100000));
 await saveEnvelope(r,id,{id:'p',name:'Budget',budget:10000,frequency:'monthly',words:[]},start,true);
 const row={reference:ref,date:day,label:'Crédit fictif',cents:40000,metadata:{}};
 await r.importStatement(statement(day,[row],[],140000));
 let d=await r.loadAll(),v=accountDailyBudget(d,id,day,0,schedule);assert.equal(v.initialPace,null);assert.equal(v.available,130000);
 await r.importHistorical({historyOnly:true,key,currency:'EUR',institution:'Fictif',accountName:'Test',from:'2027-01-02',to:day,metadataVersion:1,entries:[{id:historic,date:'2027-01-02',label:'Ancien',cents:5000},{id:ref,date:day,label:row.label,cents:40000}]});
 d=await r.loadAll();v=accountDailyBudget(d,id,day,0,schedule);assert.equal(v.initialPace,null);
 await r.importStatement(statement(day,[],[{id:historic,date:'2027-01-02',label:'Ancien',cents:5000},{id:ref,date:day,label:row.label,cents:40000}],145000,9));
 d=await r.loadAll();v=accountDailyBudget(d,id,day,0,schedule);assert.equal(v.initial,35000);assert.equal(v.initialPace,35000/31);assert.equal(v.available,135000);
 await r.importStatement(statement(day,[],[{id:historic,date:'2027-01-02',label:'Ancien',cents:5000},{id:ref,date:day,label:row.label,cents:40000}],145000,9));
 assert.equal(accountDailyBudget(await r.loadAll(),id,day,0,schedule).initial,35000);
 // Check ignored history, adjustment, unknown future and boundary receipts on
 // immutable synthetic row variants without altering the real local ledger.
 const tx=d.transactions.find(t=>t.externalId===historic),base=d.transactions.find(t=>t.externalId===ref);
 const withNoise={...d,bankInternalMovements:[tx],transactions:[...d.transactions,{...base,id:'adjustment',source:'adjustment',amountCents:50000},{...base,id:'future',date:'2027-01-11'},{...base,id:'boundary',date:start},{...base,id:'pending',status:'pending'},{...base,id:'historical-only'}],bankHistoryOnlyIds:['historical-only']};
 assert.equal(accountDailyBudget(withNoise,id,day,0,schedule).initial,30000);
 }finally{db.close();}
});
test('secondary commitments: exact dated budgets remain after paying in cycle; prior early settlement not deducted again',async()=>{
 const r=new MemoryAlfredRepository(),{schedule}=await salary(r),b=await createTestAccount(r,'Second',100000,start);
 const monthly={kind:'subscription',firstDue:'2027-02-01',frequency:'monthly',interval:1,rates:[{from:start,amountCents:2000},{from:'2027-03-01',amountCents:3000}]};
 await saveEnvelope(r,b,{id:'sub',name:'Contrat',budget:2000,frequency:'monthly',words:[],commitment:monthly},start,true);
 await recordExpense(r,b,'sub',2000,'Prélevé tôt','2027-01-28','early');
 await recordManualCredit(r,b,'Reçu',40000,'2027-02-02','2027-02-10','feb');
 const d=await r.loadAll();const v=accountDailyBudget(d,b,'2027-02-10',0,schedule);
 assert.equal(v.initial,40000);assert.equal(v.planned,0);assert.equal(v.cycleDays,28);
 await recordManualCredit(r,b,'Reçu mars',40000,'2027-03-02','2027-03-10','march');
 let data=await r.loadAll(),v2=accountDailyBudget(data,b,'2027-03-10',0,schedule);
 assert.equal(v2.initial,37000);assert.equal(v2.planned,3000);
 await recordExpense(r,b,'sub',3000,'Débit mars','2027-03-10','paid-march');data=await r.loadAll();v2=accountDailyBudget(data,b,'2027-03-10',0,schedule);assert.equal(v2.initial,37000);assert.equal(v2.planned,3000);
});
test('annual secondary reference uses current contribution, not accumulated reserves or remaining balance after payment',async()=>{
 const r=new MemoryAlfredRepository(),{schedule}=await salary(r),b=await createTestAccount(r,'Second',100000,start);
 const c={kind:'insurance',firstDue:'2027-03-15',frequency:'yearly',interval:1,rates:[{from:start,amountCents:10800},{from:'2027-03-01',amountCents:12000}]};
 await saveEnvelope(r,b,{id:'insurance',name:'Assurance',budget:10800,frequency:'yearly',words:[],commitment:c},start,true);
 await recordManualCredit(r,b,'Reçu',40000,'2027-02-02','2027-02-10','feb');let d=await r.loadAll();
 let v=accountDailyBudget(d,b,'2027-02-10',0,schedule);assert.equal(v.planned,1000);assert.equal(v.initial,39000);
 await recordManualCredit(r,b,'Reçu',40000,'2027-03-02','2027-03-10','mar');d=await r.loadAll();
 v=accountDailyBudget(d,b,'2027-03-10',0,schedule);assert.equal(v.planned,12000);assert.equal(v.initial,28000);
 await recordExpense(r,b,'insurance',12000,'Prélèvement','2027-03-15','insurance-paid');d=await r.loadAll();
 v=accountDailyBudget(d,b,'2027-03-15',0,schedule);assert.equal(v.planned,12000);assert.equal(v.initial,28000);
});
test('weekly planned amount and prior-cycle linked expense are counted only once; estimated payday uses shared horizon',async()=>{
 const r=new MemoryAlfredRepository(),a=await createTestAccount(r,'Paie fictive',100000,start),b=await createTestAccount(r,'Second compte',10000,start),schedule={accountId:a,dayOfMonth:1};
 await saveSalaryConfiguration(r,{accountId:a,monthlyCents:100000},schedule);
 await saveEnvelope(r,b,{id:'weekly',name:'Hebdo',budget:1000,frequency:'weekly',calendarRule:'W1',words:[]},start,true);
 await saveCashflow(r,{id:'flow-early',accountId:b,label:'Anticipé',kind:'expense',amountCents:-2000,startDate:'2027-02-01',endDate:'2027-02-01',intervalMonths:1});
 await recordExpense(r,b,null,2000,'Prévision réglée tôt','2027-01-28','early');
 await linkCashflow(r,'flow-early@2027-02-01','early','2027-01-28');
 await recordManualCredit(r,b,'Reçu',10000,'2027-02-02','2027-02-10','feb');
 const d=await r.loadAll(),v=accountDailyBudget(d,b,'2027-02-10',0,schedule);
 assert.equal(v.cycleStart,'2027-02-01');assert.equal(v.cycleEnd,'2027-03-01');assert.equal(v.cycleDays,28);
 assert.equal(v.planned,4000);assert.equal(v.extra,0);assert.equal(v.initial,6000);
});
test('existing MCP budget snapshot changes only rhythm label from actual secondary credits, schema and amounts unchanged',async()=>{
 const {chatGptProjection}=await import('../src/data/chatGptExport.ts');
 const {budgetPrefs}=await import('../src/data/dailyBudget.ts');
 const now=new Date('2027-01-10T12:00:00Z'),r=new MemoryAlfredRepository(),{a,schedule}=await salary(r),b=await createTestAccount(r,'Second compte',100000,start);
 const prefs={...budgetPrefs(null),paydaySchedule:schedule};
 const initial=await r.loadAll(),first=chatGptProjection({data:initial,prefs,day},b,now);assert.equal(first.rythme,null);
 // Real credit recorded in ledger: snapshot only reports the new actual
 // available money, the ratio label adjusts; no new API field.
 await recordManualCredit(r,b,'Reçu',100000,'2027-01-02',day,'credit');
 const d=await r.loadAll(),next=chatGptProjection({data:d,prefs,day},b,now),v=accountDailyBudget(d,b,day,0,schedule);
 assert.deepEqual(Object.keys(next),Object.keys(first));assert.equal(next.schema_version,1);assert.equal(next.disponible_centimes,v.available);assert.equal(next.marge_journaliere_centimes,v.margin);assert.equal(next.rythme,rhythmLevel(v.weather.ratio,v.margin).label);assert.equal(next.cycle.debut,start);
});
