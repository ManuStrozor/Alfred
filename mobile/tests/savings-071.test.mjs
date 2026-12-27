import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {LiveRepository} from '../src/data/liveBank.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {budgetDistribution} from '../src/data/budgetDistribution.ts';
import {createTestAccount,monthlyBudgetPortfolio,euroPortfolio} from '../src/data/reservation.ts';
import {createBook} from '../src/data/savingsBook.ts';
import {portfolioOutlook,monthlyAnalysis} from '../src/data/parity.ts';
import {bookTransfer} from '../src/data/bookedTransfers.ts';
import {estimatePurchase} from '../src/data/expenseEstimate.ts';
import {budgetPrefs,saveBudgetPrefs} from '../src/data/dailyBudget.ts';
import {shouldSwipe,swipeOffset,swipeShouldOpen} from '../src/design/swipeGesture.ts';
const day='2026-12-27';
function storage(){const db=new DatabaseSync(':memory:');return {db,io:{execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}}};}
const stmt=(key,kind,name,balance,entries=[])=>({key:key.repeat(43),accountKind:kind,currency:'EUR',institution:'Banque fictive',accountName:name,from:'2026-12-01',asOf:day,balance,entries,balanceKind:'available',balanceType:'ITAV',observedAt:day+'T10:00:00Z'});
test('two actual account balances: only current minus pockets funds monthly budget and donut',async()=>{
 const {io}=storage(),r=new LiveRepository(io);await r.enableLive();
 const current=stmt('A','checking','Courant',100000),save=stmt('B','savings','Livret · 1234',500000,[{id:'P'.repeat(43),date:day,cents:10000,label:'Versement'}]);
 await r.importStatement(current);await r.importStatement(save);
 await saveEnvelope(r,'eb:'+current.key,{id:'food',name:'Courses',budget:30000,frequency:'monthly',words:[]},day,true);
 const d=await r.loadAll(),budget=monthlyBudgetPortfolio(d,day),dist=budgetDistribution(d,day,{food:'Épargne'});
 assert.equal(budget.available,70000);assert.equal(budget.real,100000);assert.equal(budget.savings,500000);assert.equal(budget.reserved,30000);
 assert.equal(euroPortfolio(d,day).real,600000);assert.equal(dist.remaining,70000);assert.equal(dist.total,100000);assert.equal(dist.slices.find(s=>s.label==='Épargne').amount,30000);
 assert.equal(monthlyAnalysis(d,'2026-12',null,day).income,0);
 assert.equal(portfolioOutlook(d,day,2)[0].available,70000);
 assert.throws(()=>estimatePurchase(d,'eb:'+save.key,null,1000,day),/hors épargne/);
 await assert.rejects(createBook(r,'Livret',500000,day,200),/déjà connecté/);
});
test('existing account identity and movements kept while bank reports savings after consent',async()=>{
 const {io}=storage(),r=new LiveRepository(io);await r.enableLive();
 const old=stmt('Z',undefined,'Compte inconnu',500000,[{id:'B'.repeat(43),date:day,cents:5000,label:'Versement'}]);
 await r.importStatement(old);
 assert.equal(monthlyBudgetPortfolio(await r.loadAll(),day).available,500000);
 await r.importStatement({...old,accountKind:'savings',observedAt:day+'T11:00:00Z'});
 const reopened=new LiveRepository(io);await reopened.enableLive();
 const d=await reopened.loadAll();assert.equal(d.accounts.length,1);assert.equal(d.accounts[0].id,'eb:'+old.key);assert.equal(d.accounts[0].type,'bank_savings');assert.equal(d.transactions.length,1);assert.equal(d.transactions[0].amountCents,5000);
 assert.equal(monthlyBudgetPortfolio(d,day).available,0);assert.equal(monthlyBudgetPortfolio(d,day).savings,500000);
 await reopened.importStatement({...old,accountKind:undefined,observedAt:day+'T12:00:00Z'});
 assert.equal((await reopened.loadAll()).accounts[0].type,'bank_savings');
 await assert.rejects(reopened.importStatement({...old,accountKind:'unexpected'}));
});
test('manual unconnected book and typed transfer: not spending nor income',async()=>{
 const {io}=storage(),r=new LiveRepository(io);await r.enableLive();
 const a=await createTestAccount(r,'Courant',100000,day),b=await createBook(r,'Livret',500000,day,200);
 await bookTransfer(r,{id:'move',label:'Versement',amountCents:10000,date:day,fromAccountId:a,toAccountId:b},day);
 const d=await r.loadAll(),v=monthlyBudgetPortfolio(d,day);assert.equal(v.available,90000);assert.equal(v.savings,510000);assert.equal(euroPortfolio(d,day).real,600000);
 const m=monthlyAnalysis(d,'2026-12',null,day);assert.equal(m.income,0);assert.equal(m.expense,0);
 await saveBudgetPrefs(r,{duplicateSavingsIds:[b]});assert.deepEqual(budgetPrefs(await r.getPreferencesJson()).duplicateSavingsIds,[b]);
 await assert.rejects(saveBudgetPrefs(r,{duplicateSavingsIds:['eb:bogus']}));
});
test('swipe left reveals, right closes, diagonal/vertical not captured; bounded translation',()=>{
 assert.equal(shouldSwipe(-10,1),false);assert.equal(shouldSwipe(-30,60),false);assert.equal(shouldSwipe(-30,25),false);assert.equal(shouldSwipe(-40,10),true);
 assert.equal(swipeOffset(false,-900),-100);assert.equal(swipeOffset(true,900),0);assert.equal(swipeShouldOpen(false,-30,0),false);assert.equal(swipeShouldOpen(false,-60,0),true);assert.equal(swipeShouldOpen(true,60,0),false);
});
test('several connected banks preserve existing account, pocket, and separately keyed bank operations',async()=>{
 const {io}=storage(),r=new LiveRepository(io);await r.enableLive();
 const first=stmt('A','checking','Courant',100000,[{id:'P'.repeat(43),date:day,cents:-1000,label:'Courses'}]);
 await r.importStatement({...first,institution:'Banque A'});
 await saveEnvelope(r,'eb:'+first.key,{id:'food',name:'Courses',budget:30000,frequency:'monthly',words:[]},day,true);
 const second=stmt('B','savings','Livret',500000,[{id:'Q'.repeat(43),date:day,cents:-1000,label:'Courses'}]);
 await r.importStatement({...second,institution:'Banque B'});
 await r.importStatement({...first,institution:'Banque A',observedAt:day+'T11:00:00Z'});
 const reopened=new LiveRepository(io);await reopened.enableLive();
 const d=await reopened.loadAll(),budget=monthlyBudgetPortfolio(d,day);
 assert.equal(d.accounts.length,2);assert.equal(d.transactions.length,2);
 assert.equal(budget.available,70000);assert.equal(budget.savings,500000);assert.equal(budget.reserved,30000);
});
