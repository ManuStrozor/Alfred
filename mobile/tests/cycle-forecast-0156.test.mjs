import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {LiveRepository} from '../src/data/liveBank.ts';
import {createTestAccount,reservationView,recordExpense} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {saveGoal} from '../src/data/goals.ts';
import {saveCashflow,linkCashflow,cycleOutlook,portfolioOutlook} from '../src/data/parity.ts';
import {saveSalaryConfiguration} from '../src/data/dailyBudget.ts';
import {forecastMonths} from '../src/data/budgetTools.ts';
const start='2027-01-01',day='2027-01-10',end='2027-02-01';
const io=db=>({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});
const flow=(id,accountId,amountCents,date)=>({id:'flow-'+id,accountId,label:'Prévision '+id,kind:amountCents>0?'income':'expense',amountCents,startDate:date,endDate:date,intervalMonths:1});
async function salary(r,amount=100000,currentBalance=80000){
 const a=await createTestAccount(r,'Paie fictive',currentBalance,start);
 const schedule={accountId:a,dayOfMonth:1};
 await saveSalaryConfiguration(r,{accountId:a,monthlyCents:amount},schedule);
 return {a,schedule};
}
test('Jan 500, Feb 450, Mar 600, never 950 or 1550; current real and cumulative forecast remain intact',async()=>{
 const r=new MemoryAlfredRepository(),{a,schedule}=await salary(r);
 await saveEnvelope(r,a,{id:'home',name:'Budget',budget:30000,frequency:'monthly',words:[]},start,true);
 await r.confirmSalaryPeriod(a,start,'2027-01',end);
 await saveCashflow(r,flow('feb',a,-25000,'2027-02-12'));
 await saveCashflow(r,flow('mar',a,-10000,'2027-03-20'));
 const d=await r.loadAll(),before=structuredClone(d),cumulative=portfolioOutlook(d,day,3,schedule),cash=forecastMonths(d,day,3,schedule);
 const v=cycleOutlook(d,day,3,schedule);
 assert.deepEqual(v.map(x=>[x.month,x.available]),[['2027-01',50000],['2027-02',45000],['2027-03',60000]]);
 assert.equal(v[0].current,true);assert.equal(v[0].rows[0].income,null);assert.equal(v[0].available,reservationView(d,a,day,schedule).unallocatedCents);
 assert.deepEqual(v.slice(1).map(x=>[x.rows[0].income,x.rows[0].planned,x.rows[0].extra]),[[100000,55000,-25000],[100000,40000,-10000]]);
 assert.equal(v[1].from,'2027-02-01');assert.equal(v[1].end,'2027-03-01');assert.equal(v[1].day,'2027-02-28');
 assert.deepEqual(cycleOutlook(d,day,24,schedule).slice(0,3),v);assert.equal(cycleOutlook(d,day,1,schedule).length,1);
 for(const count of [0,25,-1,1.5,NaN])assert.throws(()=>cycleOutlook(d,day,count,schedule));
 assert.deepEqual(portfolioOutlook(d,day,3,schedule),cumulative);assert.deepEqual(forecastMonths(d,day,3,schedule),cash);assert.deepEqual(await r.loadAll(),d);assert.deepEqual(d,before);
});
test('secondary account only known cycle receipts, costs; no opening balance or salary copied; actual planned reserve once',async()=>{
 const r=new MemoryAlfredRepository(),{a,schedule}=await salary(r),b=await createTestAccount(r,'Second compte',500000,start);
 await saveEnvelope(r,a,{id:'a',name:'Primaire',budget:10000,frequency:'monthly',words:[]},start,true);
 await saveEnvelope(r,b,{id:'b',name:'Secondaire',budget:10000,frequency:'monthly',words:[]},start,true);
 await r.confirmSalaryPeriod(a,start,'2027-01',end);
 await saveCashflow(r,flow('current',b,-5000,'2027-01-20'));
 await saveCashflow(r,flow('future-income',b,30000,'2027-03-02'));
 await saveCashflow(r,flow('future-expense',b,-2000,'2027-02-10'));
 let d=await r.loadAll(),v=cycleOutlook(d,day,3,schedule),secondary=v.map(x=>x.rows.find(r=>r.id===b));
 assert.equal(secondary[0].available,485000);assert.equal(secondary[0].available,reservationView(d,b,day,schedule).unallocatedCents);
 assert.deepEqual(secondary.slice(1).map(x=>[x.income,x.planned,x.available,x.extra]),[[0,12000,-12000,-2000],[30000,10000,20000,30000]]);
 assert.equal(v[1].available,v[1].rows.reduce((n,x)=>n+x.available,0));
 assert.equal(v[1].rows.find(r=>r.id===a).income,100000);
});
test('future payday boundaries, late confirmed payday and exact civil date attribution, no invented interim paycheck',async()=>{
 const r=new MemoryAlfredRepository(),a=await createTestAccount(r,'Paie fictive',100000,'2027-01-02'),schedule={accountId:a,dayOfMonth:15};
 await saveEnvelope(r,a,{id:'p',name:'Budget',budget:20000,frequency:'monthly',words:[]},'2027-01-02',true);await saveSalaryConfiguration(r,{accountId:a,monthlyCents:100000},schedule);
 await r.confirmSalaryPeriod(a,'2027-01-02','2027-01','2027-03-15');
 await saveCashflow(r,flow('before-pay',a,-7000,'2027-03-14'));
 await saveCashflow(r,flow('start-pay',a,-10000,'2027-03-15'));
 await saveCashflow(r,flow('end-cycle',a,12000,'2027-04-14'));
 await saveCashflow(r,flow('next-pay',a,-3000,'2027-04-15'));
 const d=await r.loadAll(),v=cycleOutlook(d,'2027-01-20',3,schedule);
 assert.deepEqual(v.map(x=>[x.month,x.from,x.end]),[['2027-01','2027-01-02','2027-03-15'],['2027-03','2027-03-15','2027-04-15'],['2027-04','2027-04-15','2027-05-15']]);
 assert.equal(v[0].available,73000);assert.equal(v[1].available,82000);assert.equal(v[2].available,77000);
 assert.equal(v[1].rows[0].income,112000);assert.equal(v[1].rows[0].planned,30000);
});
test('31-day payday retains anchor across February and no-salary calendar first day is included',async()=>{
 const r=new MemoryAlfredRepository(),a=await createTestAccount(r,'Paie fictive',100000,'2027-01-31'),schedule={accountId:a,dayOfMonth:31};
 await saveEnvelope(r,a,{id:'p',name:'Budget',budget:10000,frequency:'monthly',words:[]},'2027-01-31',true);await saveSalaryConfiguration(r,{accountId:a,monthlyCents:100000},schedule);
 await r.confirmSalaryPeriod(a,'2027-01-31','2027-02','2027-02-28');
 const d=await r.loadAll(),v=cycleOutlook(d,'2027-02-10',3,schedule);
 assert.deepEqual(v.map(x=>[x.from,x.end]),[['2027-01-31','2027-02-28'],['2027-02-28','2027-03-31'],['2027-03-31','2027-04-30']]);
 const manual=new MemoryAlfredRepository(),b=await createTestAccount(manual,'Sans paie',30000,start);
 await saveCashflow(manual,flow('cal-income',b,10000,'2027-02-01'));await saveCashflow(manual,flow('cal-expense',b,-4000,'2027-02-28'));
 const calendar=cycleOutlook(await manual.loadAll(),day,3);
 assert.deepEqual(calendar.map(x=>[x.month,x.available]),[['2027-01',30000],['2027-02',6000],['2027-03',0]]);
});
test('dated subscription increase/end, weekly exact boundaries and annual credits fund one bill without free carry',async()=>{
 const r=new MemoryAlfredRepository(),{a,schedule}=await salary(r,100000,100000);
 const commitment={kind:'subscription',firstDue:'2027-01-15',frequency:'monthly',interval:1,endDate:'2027-03-15',rates:[{from:start,amountCents:1999},{from:'2027-02-01',amountCents:2999}]};
 await saveEnvelope(r,a,{id:'sub',name:'Abonnement',budget:1999,frequency:'monthly',words:[],commitment},start,true);
 await saveEnvelope(r,a,{id:'weekly',name:'Hebdo',budget:1000,frequency:'weekly',calendarRule:'W1',words:[]},start,true);
 const annual={kind:'insurance',firstDue:'2027-03-15',frequency:'yearly',interval:1,rates:[{from:start,amountCents:10800},{from:'2027-03-01',amountCents:12000}]};
 await saveEnvelope(r,a,{id:'insurance',name:'Assurance',budget:10800,frequency:'yearly',words:[],commitment:annual},start,true);
 await saveEnvelope(r,a,{id:'legacy',name:'Autre annuelle',budget:12000,frequency:'yearly',calendarRule:'A03-15',words:[]},start,true);
 await r.confirmSalaryPeriod(a,start,'2027-01',end);
 const d=await r.loadAll(),v=cycleOutlook(d,day,4,schedule);
 assert.equal(v[0].available,reservationView(d,a,day,schedule).unallocatedCents);
 // Feb: 2999 subscription + four weeks + 1000 each annual.
 // Mar: 2999 + five weeks + top-up 10000 each annual due.
 assert.equal(v[1].rows[0].planned,8999);assert.equal(v[2].rows[0].planned,27999);
 // April: terminated subscription no new cost; annual contributions restart.
 assert.equal(v[3].rows[0].planned,6000);assert.equal(v[3].available,94000);
});
test('goals capped once by dedicated provisions; unknown dates are explicitly reported',async()=>{
 const r=new MemoryAlfredRepository(),{a,schedule}=await salary(r);
 await saveGoal(r,a,{id:'goal',name:'Objectif',target:5000,step:3000,saved:0,words:[]},start,true);
 await saveEnvelope(r,a,{id:'missing',name:'Hebdo sans date',budget:1000,frequency:'weekly',words:[]},start,true);
 await r.confirmSalaryPeriod(a,start,'2027-01',end);
 const d=await r.loadAll(),v=cycleOutlook(d,day,3,schedule);
 assert.equal(v[1].rows[0].planned,2000);assert.equal(v[2].rows[0].planned,0);
 assert.deepEqual(v[1].rows[0].missingDates,['Hebdo sans date']);
});
test('actual early annual and extra debit settled prior cycle are not projected again; no mutation',async()=>{
 const r=new MemoryAlfredRepository(),{a,schedule}=await salary(r,100000,100000);
 const annual={kind:'insurance',firstDue:'2027-03-15',frequency:'yearly',interval:1,rates:[{from:start,amountCents:12000}]};
 await saveEnvelope(r,a,{id:'insurance',name:'Assurance',budget:12000,frequency:'yearly',words:[],commitment:annual},start,true);
 await r.confirmSalaryPeriod(a,start,'2027-01',end);await r.confirmSalaryPeriod(a,'2027-02-01','2027-02','2027-03-01');
 await recordExpense(r,a,'insurance',12000,'Assurance réglée tôt','2027-02-20','paid');
 await saveCashflow(r,flow('early-flow',a,-3000,'2027-03-01'));
 await recordExpense(r,a,null,3000,'Prévision réglée tôt','2027-02-21','early-flow');
 await linkCashflow(r,'flow-early-flow@2027-03-01','early-flow','2027-02-21');
 const d=await r.loadAll(),v=cycleOutlook(d,'2027-02-21',3,schedule);
 assert.equal(v[0].available,85000);assert.equal(v[1].available,100000);assert.equal(v[1].rows[0].planned,0);assert.equal(v[2].rows[0].planned,1000);assert.deepEqual(await r.loadAll(),d);
});
test('SQLite verified PDNG and BOOK linked to next-cycle expense never double the deduction',async()=>{
 const db=new DatabaseSync(':memory:');try{
 const r=new LiveRepository(io(db));await r.enableLive();
 const key='A'.repeat(43),id='eb:'+key,ref='B'.repeat(43);
 const statement=(asOf,rows,entries,balance,hour=8)=>({key,currency:'EUR',institution:'Fictif',accountName:'Test',from:start,asOf,balance,entries,balanceType:'ITAV',balanceKind:'available',observedAt:asOf+'T'+String(hour).padStart(2,'0')+':00:00Z',metadataVersion:1,pendingRead:{status:'complete',rows,observedAt:asOf+'T'+String(hour).padStart(2,'0')+':00:00Z'}});
 await r.importStatement(statement(start,[],[],100000));
 await saveCashflow(r,flow('future-linked',id,-10000,'2027-02-01'));
 const row={reference:ref,date:'2027-01-28',label:'Marchand fictif',cents:-10000,metadata:{}};
 await r.importStatement(statement('2027-01-28',[row],[],90000));
 let d=await r.loadAll(),v=cycleOutlook(d,'2027-01-28',2);
 assert.equal(v[1].available,-10000);
 const {pendingDisplay}=await import('../src/data/bankPending.ts');
 await linkCashflow(r,'flow-future-linked@2027-02-01',pendingDisplay(d)[0].id,'2027-01-28');
 d=await r.loadAll();v=cycleOutlook(d,'2027-01-28',2);assert.equal(v[0].available,90000);assert.equal(v[1].available,0);
 await r.importStatement(statement('2027-01-28',[],[{id:ref,date:row.date,label:row.label,cents:-10000}],90000,9));
 d=await r.loadAll();assert.deepEqual(cycleOutlook(d,'2027-01-28',2),v);
 }finally{db.close();}
});
test('legacy annual deadline exactly on payday: finish old provision and start the next year once',async()=>{
 const r=new MemoryAlfredRepository(),{a,schedule}=await salary(r,100000,100000);
 await saveEnvelope(r,a,{id:'annual-boundary',name:'Annuel',budget:12000,frequency:'yearly',calendarRule:'A02-01',words:[]},start,true);
 await r.confirmSalaryPeriod(a,start,'2027-01',end);
 const before=await r.loadAll(),v=cycleOutlook(before,day,3,schedule),cash=portfolioOutlook(before,day,1,schedule);
 assert.equal(v[0].available,99000);
 assert.equal(v[1].rows[0].planned,12000); // 11000 old deadline + 1000 for next February
 assert.equal(v[1].available,88000);assert.equal(v[2].rows[0].planned,1000);
 assert.equal(cash[0].available-v[0].available,v[1].available);
 await r.refreshCalendar(end);await r.confirmSalaryPeriod(a,end,'2027-02','2027-03-01');
 const actual=await r.loadAll(),next=actual.renewals.find(e=>e.month==='2027-02').annual.find(x=>x.id==='annual-boundary');
 assert.deepEqual(next,{id:'annual-boundary',due:'2028-02-01',amount:1000});
 assert.deepEqual(actual.renewals[0].annual,before.renewals[0].annual);
});
