import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {LiveRepository} from '../src/data/liveBank.ts';
import {createTestAccount,recordExpense,reservationView} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {saveGoal} from '../src/data/goals.ts';
import {saveSalaryConfiguration,accountDailyBudget,budgetPrefs,saveAccountRhythmSource,saveBudgetPrefs} from '../src/data/dailyBudget.ts';
import {rhythmLevel,comfortLevel} from '../src/domain/budgetIndicators.ts';
import {rhythmScope,displayedRhythmScope,scopeRhythmRate,rhythmPocketId} from '../src/data/rhythmScope.ts';
import {createBudgetProjection,nextPendingSnapshot} from '../src/data/bankPending.ts';
import {chatGptProjection} from '../src/data/chatGptExport.ts';
import {widgetProjection} from '../src/data/widgetProjection.ts';
const start='2027-01-01',day='2027-01-10',end='2027-02-01',now=new Date(day+'T11:00:00Z');
const io=db=>({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});
async function fixture(r){
 const a=await createTestAccount(r,'A fictif',200000,start),b=await createTestAccount(r,'B fictif',100000,start);
 await saveEnvelope(r,a,{id:'courses',name:'Courses',budget:20000,frequency:'monthly',words:[]},start,true);
 await saveEnvelope(r,b,{id:'other',name:'Autre',budget:30000,frequency:'monthly',words:[]},start,true);
 await saveSalaryConfiguration(r,{accountId:a,monthlyCents:200000},{accountId:a,dayOfMonth:1});
 await r.confirmSalaryPeriod(a,start,'2027-01',end);
 return {a,b};
}
function calculate(data,id,prefs){
 const projection=createBudgetProjection(data,day,{schedule:prefs.paydaySchedule});
 const view=reservationView(data,id,day,prefs.paydaySchedule,projection);
 const metrics=accountDailyBudget(data,id,day,0,prefs.paydaySchedule,prefs.weatherThresholds,prefs.operationRules,projection);
 return {view,metrics,projection,...displayedRhythmScope(data,id,view,day,metrics,prefs,projection)};
}
test('source defaults to account, selected monthly pocket uses actual signed balance, same cycle and opening budget',async()=>{
 const r=new MemoryAlfredRepository(),{a,b}=await fixture(r);
 await recordExpense(r,a,'courses',8000,'Courses fictives',day,'expense');
 const data=await r.loadAll(),prefs=budgetPrefs(await r.getPreferencesJson());
 const initial=calculate(data,a,prefs);
 assert.equal(initial.scope.pocketId,null);assert.equal(initial.scope.remaining,initial.metrics.available);
 assert.equal(initial.scope.margin,initial.metrics.margin);assert.equal(initial.scope.ratio,initial.metrics.weather.ratio);
 assert.equal(initial.unit,'day');
 await saveAccountRhythmSource(r,a,'courses','week');
 const saved=budgetPrefs(await r.getPreferencesJson()),selected=calculate(data,a,saved);
 assert.deepEqual(await r.loadAll(),data);
 assert.equal(selected.scope.pocketId,'courses');assert.equal(selected.scope.name,'Courses');
 assert.equal(selected.scope.remaining,12000);assert.equal(selected.scope.days,22);
 assert.equal(selected.scope.margin,Math.floor(12000/22));assert.equal(selected.scope.initialPace,20000/31);
 assert.equal(selected.scope.ratio,(12000/22)/(20000/31));
 assert.equal(scopeRhythmRate(selected.scope,selected.unit),Math.floor(12000/22*7));
 assert.equal(scopeRhythmRate(selected.scope,'day'),Math.floor(12000/22));
 assert.deepEqual(selected.metrics,initial.metrics);
 assert.deepEqual(selected.view,initial.view);
 assert.equal(comfortLevel(selected.metrics.margin),comfortLevel(initial.metrics.margin));
 assert.equal(calculate(data,b,saved).scope.pocketId,null);
 await saveAccountRhythmSource(r,b,'other','day');await saveAccountRhythmSource(r,a,null,'week');
 const cleared=budgetPrefs(await r.getPreferencesJson());
 assert.equal(calculate(data,a,cleared).scope.pocketId,null);assert.equal(calculate(data,a,cleared).unit,'week');
 assert.equal(calculate(data,b,cleared).scope.pocketId,'other');
});
test('pocket deficit or exhausted balance uses own real amount, no account savings adjustment',async()=>{
 const r=new MemoryAlfredRepository(),{a}=await fixture(r);
 await saveAccountRhythmSource(r,a,'courses','day');
 await recordExpense(r,a,'courses',20000,'Courses fictives',day,'expense1');
 let d=await r.loadAll(),p=budgetPrefs(await r.getPreferencesJson()),v=calculate(d,a,p);
 assert.equal(v.scope.remaining,0);assert.equal(v.scope.ratio,0);assert.equal(rhythmLevel(v.scope.ratio,v.scope.margin).label,'Très rapide');
 await recordExpense(r,a,'courses',3000,'Excédent fictif',day,'expense2');
 d=await r.loadAll();v=calculate(d,a,p);
 assert.equal(v.scope.remaining,-3000);assert.equal(v.scope.margin,Math.floor(-3000/22));
 assert.equal(rhythmLevel(v.scope.ratio,v.scope.margin).label,'Déficit');
 assert.equal(v.metrics.available,177000);
});
test('weekly, annual, goal and one-off pockets show actual allocated remainder without fictitious shared-cycle ratio',async()=>{
 const r=new MemoryAlfredRepository(),{a}=await fixture(r);
 await saveEnvelope(r,a,{id:'week',name:'Semaine',budget:5000,frequency:'weekly',calendarRule:'W1',words:[]},start,true);
 await saveEnvelope(r,a,{id:'year',name:'Annuel',budget:120000,frequency:'yearly',calendarRule:'A06-01',words:[]},start,true);
 await saveEnvelope(r,a,{id:'once',name:'Ponctuel',budget:18000,frequency:'once',words:[]},start,true);
 await saveGoal(r,a,{id:'goal',name:'Cible',target:100000,step:0,saved:11000,words:[]},start,true);
 const d=await r.loadAll(),p=budgetPrefs(await r.getPreferencesJson()),{view,metrics,projection}=calculate(d,a,p);
 for(const id of ['week','year','once','goal']){
  const s=rhythmScope(d,view,day,metrics,id,projection);
  assert.equal(s.pocketId,id);assert.equal(s.remaining,view.balances.find(b=>b.pocketId===id).balanceCents);
  assert.equal(s.days,metrics.days);assert.equal(s.initialPace,null);assert.equal(s.ratio,null);
  assert.equal(s.margin,Math.floor(s.remaining/metrics.days));
 }
 const goal=rhythmScope(d,view,day,metrics,'goal',projection);assert.equal(goal.remaining,11000);assert.notEqual(goal.remaining,100000-11000);
});
test('dated commitment created after the cycle opening has a real rate but no invented opening pace',async()=>{
 const r=new MemoryAlfredRepository(),{a}=await fixture(r);
 const commitment=(since,frequency='monthly')=>({kind:'subscription',firstDue:'2027-01-15',frequency,interval:1,rates:[{from:since,amountCents:20000}]});
 await saveEnvelope(r,a,{id:'opening',name:'Ouverture',budget:20000,frequency:'monthly',words:[],commitment:commitment(start)},start,true);
 await saveEnvelope(r,a,{id:'mid',name:'Nouveau',budget:20000,frequency:'monthly',words:[],commitment:commitment(day)},day,true);
 await saveEnvelope(r,a,{id:'weekly-mid',name:'Nouveau hebdomadaire',budget:20000,frequency:'weekly',words:[],commitment:commitment(day,'weekly')},day,true);
 const d=await r.loadAll(),prefs=budgetPrefs(await r.getPreferencesJson()),{view,metrics,projection}=calculate(d,a,prefs);
 const atOpening=rhythmScope(d,view,day,metrics,'opening',projection);
 assert.equal(atOpening.remaining,20000);assert.equal(atOpening.initialPace,20000/31);assert.ok(atOpening.ratio>0);
 for(const id of ['mid','weekly-mid']){
  const mid=rhythmScope(d,view,day,metrics,id,projection);
  assert.ok(mid.remaining>0);assert.equal(mid.remaining,view.balances.find(b=>b.pocketId===id).balanceCents);
  assert.equal(mid.days,22);assert.equal(mid.margin,Math.floor(mid.remaining/22));assert.equal(mid.initialPace,null);assert.equal(mid.ratio,null);
  assert.equal(rhythmLevel(mid.ratio,mid.margin),null);
 }
 const noSince={...d,pockets:d.pockets.map(p=>p.id==='mid'?{...p,commitment:{...p.commitment,since:undefined}}:p)};
 const fallback=calculate(noSince,a,prefs),legacy=rhythmScope(noSince,fallback.view,day,fallback.metrics,'mid',fallback.projection);
 assert.equal(legacy.initialPace,null);assert.equal(legacy.ratio,null);assert.equal(legacy.remaining,20000);
});
test('pending debit and booked promotion use the same pocket remaining, not duplicate it',()=>{
 const a={id:'a',type:'checking',name:'Fictif',currency:'EUR',openingDate:start,openingBalanceCents:0,savingsRules:[]};
 const p={id:'p',accountId:'a',name:'Courses',color:'#123456',budgetFrequency:'monthly',budgetCents:20000,merchantPatterns:['Marchand']};
 const at=day+'T12:00:00Z',ref='B'.repeat(43),row={reference:ref,date:day,label:'Marchand',cents:-5000,metadata:{}};
 const d={accounts:[a],pockets:[p],allocations:[{id:'alloc',pocketId:p.id,amountCents:20000,date:start,source:'manual'}],transactions:[],transfers:[],recurring:[],bankBalanceReferences:{a:{balanceType:'ITBD',amountCents:100000,asOf:day,observedAt:at}},bankPending:{a:nextPendingSnapshot(undefined,{status:'complete',rows:[row],observedAt:at})}};
 const prefs={dailyGoalEuros:0,forecastHorizonMonths:3,accountRhythmPockets:{a:'p'}},before=calculate(d,'a',prefs);
 assert.equal(before.scope.remaining,15000);
 const after=calculate({...d,transactions:[{id:'booked',externalId:ref,accountId:'a',date:day,label:'Marchand',amountCents:-5000,source:'bank',status:'booked',pocketAssignments:[{pocketId:'p',amountCents:5000}]}],bankBalanceReferences:{a:{...d.bankBalanceReferences.a,amountCents:95000}}},'a',prefs);
 assert.deepEqual(after.scope,before.scope);assert.equal(after.metrics.available,before.metrics.available);
});
test('scope preferences reject foreign/archived/nonexistent pockets, fallback, deletion and account isolation',async()=>{
 const r=new MemoryAlfredRepository(),{a,b}=await fixture(r);
 await r.setPreferencesJson(JSON.stringify({unknown:'keep',accountRhythmPockets:{bad:123,malformed:null,[a]:'other'}}));
 let p=budgetPrefs(await r.getPreferencesJson()),d=await r.loadAll();
 assert.equal(rhythmPocketId(p,a,reservationView(d,a,day).pockets),null);assert.deepEqual(p.accountRhythmPockets,{[a]:'other'});
 await assert.rejects(saveAccountRhythmSource(r,a,'other','day'),/introuvable/);
 await assert.rejects(saveAccountRhythmSource(r,a,'absent','week'),/introuvable/);
 await assert.rejects(saveAccountRhythmSource(r,'absent',null,'day'),/invalide/);
 await assert.rejects(saveBudgetPrefs(r,{accountRhythmPockets:{a:42}}),/invalide/);
 await saveAccountRhythmSource(r,a,'courses','day');await saveAccountRhythmSource(r,b,'other','week');
 await r.updatePocket({...d.pockets.find(p=>p.id==='courses'),archivedAt:day});
 d=await r.loadAll();p=budgetPrefs(await r.getPreferencesJson());assert.equal(calculate(d,a,p).scope.pocketId,null);
 await assert.rejects(saveAccountRhythmSource(r,a,'courses','day'),/introuvable/);
 await r.removeCreated('pocket',a,'courses');
 p=budgetPrefs(await r.getPreferencesJson());assert.deepEqual(p.accountRhythmPockets,{[b]:'other'});assert.equal(JSON.parse(await r.getPreferencesJson()).unknown,'keep');
});
test('real SQLite: source and unit survive reload, pocket deletion clears selection, unrelated preferences remain',async()=>{
 const db=new DatabaseSync(':memory:');try{
 const r=new LiveRepository(io(db));await r.enableLive();
 const {a,b}=await fixture(r);
 await saveAccountRhythmSource(r,a,'courses','week');await saveAccountRhythmSource(r,b,'other','day');
 let p=budgetPrefs(await r.getPreferencesJson());assert.equal(calculate(await r.loadAll(),a,p).scope.pocketId,'courses');assert.equal(calculate(await r.loadAll(),a,p).unit,'week');
 await r.removeCreated('pocket',a,'courses');
 p=budgetPrefs(await r.getPreferencesJson());assert.equal(calculate(await r.loadAll(),a,p).scope.pocketId,null);assert.equal(calculate(await r.loadAll(),a,p).unit,'week');assert.equal(p.accountRhythmPockets[b],'other');
 }finally{db.close();}
});
test('MCP snapshot and donut widget keep actual account metrics when presentation source changes',async()=>{
 const r=new MemoryAlfredRepository(),{a}=await fixture(r);
 const data=await r.loadAll(),prefs=budgetPrefs(await r.getPreferencesJson()),before={data,prefs,day};
 await saveAccountRhythmSource(r,a,'courses','day');
 const after={...before,prefs:budgetPrefs(await r.getPreferencesJson())};
 assert.deepEqual(chatGptProjection(before,a,now),chatGptProjection(after,a,now));
 assert.deepEqual(widgetProjection(before,true,1),widgetProjection(after,true,1));
});
