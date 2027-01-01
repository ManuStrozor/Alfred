import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {createTestAccount,reservationView,recordExpense} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {saveCashflow,linkCashflow} from '../src/data/parity.ts';
import {rhythmLevel,comfortLevel,RHYTHM_LEVELS,COMFORT_LEVELS,DEFAULT_COMFORT_THRESHOLDS,validComfortThresholds,dialGeometry} from '../src/domain/budgetIndicators.ts';
import {accountDailyBudget,accountComfortThresholds,saveAccountComfortThresholds,budgetPrefs,saveBudgetPrefs,rhythmRate} from '../src/data/dailyBudget.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('indicateurs indépendants : bornes exactes, ratio absent et géométrie',()=>{
 assert.deepEqual([-1,0,.2,.5,.8,1.1].map(r=>rhythmLevel(r,r<0?-1:100)?.label),RHYTHM_LEVELS.map(r=>r.label));
 assert.equal(rhythmLevel(.15,100,[10,40,70,100]).label,'Rapide');
 assert.equal(rhythmLevel(null,100),null);assert.equal(rhythmLevel(null,0),null);assert.equal(rhythmLevel(null,-1).label,'Déficit');
 assert.equal(rhythmLevel(null,null),null);assert.equal(rhythmLevel(NaN,100),null);
 assert.deepEqual([-1,0,500,1500,2500,4000].map(n=>comfortLevel(n)),COMFORT_LEVELS);
 assert.deepEqual([499,1499,2499,3999].map(n=>comfortLevel(n)),['Pluie','Nuageux','Éclaircies','Soleil']);
 assert.equal(comfortLevel(null),null);assert.equal(comfortLevel(NaN),null);
 assert.equal(comfortLevel(500,[600,1000,2000,3000]),'Pluie');
 assert.equal(rhythmRate(500,'week'),3500);
 assert.equal(rhythmLevel(.57,100).label,rhythmLevel(.57,5000).label);
 assert.notEqual(comfortLevel(100),comfortLevel(5000));
 assert.ok(RHYTHM_LEVELS.every(r=>dialGeometry(r.speed).ticks.length===5));assert.notDeepEqual(dialGeometry(.94).needle,dialGeometry(.16).needle);
});

test('marge propre au compte après pochettes et dépenses prévues, sans double réservation',async()=>{
 const r=new MemoryAlfredRepository(),day='2026-12-26',a=await createTestAccount(r,'A',10000,'2026-12-01'),b=await createTestAccount(r,'B',4000,'2026-12-01');
 await r.setSalary({accountId:a,monthlyCents:10000});
 await saveEnvelope(r,b,{id:'p',name:'P',budget:1200,frequency:'monthly',words:[]},day,true);
 const f={id:'flow-test',accountId:b,label:'F',kind:'expense',amountCents:-800,startDate:'2026-12-28',endDate:'2026-12-28',intervalMonths:1};
 await saveCashflow(r,f);
 const schedule={accountId:a,dayOfMonth:31},before=await r.loadAll(),v=accountDailyBudget(before,b,day,0,schedule);
 assert.equal(v.available,reservationView(before,b,day,schedule).unallocatedCents);assert.equal(v.available,2000);assert.equal(v.days,5);assert.equal(v.margin,400);
 assert.equal(rhythmLevel(v.weather.ratio,v.margin),null);assert.equal(comfortLevel(v.margin),'Pluie');assert.equal(v.payday,null);
 assert.deepEqual(await r.loadAll(),before);
 await recordExpense(r,b,null,800,'F',day,'debit');await linkCashflow(r,f.id+'@'+f.startDate,'debit',day);
 const after=await r.loadAll(),q=accountDailyBudget(after,b,day,0,schedule);assert.equal(q.available,v.available);assert.equal(q.margin,v.margin);assert.equal(comfortLevel(q.margin),'Pluie');
});

test('paliers de confort distincts par compte, validation stricte et ancienne configuration conservée',async()=>{
 const r=new MemoryAlfredRepository(),a=await createTestAccount(r,'A',10000,'2026-12-26'),b=await createTestAccount(r,'B',10000,'2026-12-26');
 await r.setPreferencesJson(JSON.stringify({weatherThresholds:[10,30,70,100],budgetRhythm:'week',accountRhythms:{[b]:'day'},unknown:'keep'}));
 const old=await r.loadAll();
 await saveAccountComfortThresholds(r,a,[601,1200,2200,4200]);await saveAccountComfortThresholds(r,b,[100,200,300,400]);
 const p=budgetPrefs(await r.getPreferencesJson());
 assert.deepEqual(accountComfortThresholds(p,a),[601,1200,2200,4200]);assert.deepEqual(accountComfortThresholds(p,b),[100,200,300,400]);assert.deepEqual(accountComfortThresholds(p,'none'),DEFAULT_COMFORT_THRESHOLDS);
 assert.deepEqual(p.weatherThresholds,[10,30,70,100]);assert.equal(p.budgetRhythm,'week');assert.equal(p.accountRhythms[b],'day');
 for(const bad of [[0,10,20,30],[10,10,20,30],[1,2,3,Infinity],[1,2,3,4.2],[1,2,3],[1,2,3,100000001]]){assert.equal(validComfortThresholds(bad),false);await assert.rejects(saveAccountComfortThresholds(r,a,bad));}
 await assert.rejects(saveAccountComfortThresholds(r,'missing',DEFAULT_COMFORT_THRESHOLDS));
 await assert.rejects(saveBudgetPrefs(r,{accountComfortThresholds:{[a]:[1,2,3,3]}}));
 assert.deepEqual(accountComfortThresholds(budgetPrefs('{"accountComfortThresholds":{"bad":[1,2,1,3]}}'),'bad'),DEFAULT_COMFORT_THRESHOLDS);
 await saveAccountComfortThresholds(r,a,DEFAULT_COMFORT_THRESHOLDS);
 assert.deepEqual(accountComfortThresholds(budgetPrefs(await r.getPreferencesJson()),b),[100,200,300,400]);assert.equal(JSON.parse(await r.getPreferencesJson()).unknown,'keep');
 assert.deepEqual(await r.loadAll(),old);
});

test('entrée réelle : couleur de carte par compte actif, décor conservé sous masquage sans changement de disposition',()=>{
 const src=read('JalonDeux.tsx'),carousel=read('src/design/AccountCarousel.tsx'),visual=read('src/design/BudgetIndicators.tsx');
 const home=src.slice(src.indexOf('function BudgetDonut(props'),src.indexOf('function DailyBudgetCard'));
 assert.match(home,/<Card onLayout=/);
 assert.match(home,/<BudgetAtmosphere levels=\{levels\}/);
 assert.doesNotMatch(home,/<CardTitle>/);assert.match(src,/<PageTopBar title=\{section==='home'\?monthLabel:currentTitle\}/);
 assert.match(carousel,/onScroll=\{Animated.event/);
 assert.match(home,/comfortLevel\(props.metrics.get\(id\)\?\.margin/);assert.match(read('src/design/presentationProjection.ts'),/accountDailyBudget\(data,id,day/);assert.match(home,/ids.map\(id=>comfortLevel/);
 assert.match(visual,/if\(!levels.some\(Boolean\)\)return null/);assert.match(visual,/pointerEvents="none"/);assert.match(visual,/shown=level/);assert.doesNotMatch(visual,/setInterval|requestAnimationFrame/);
 assert.match(src,/<BottomSheet title=\{title\}/);assert.match(src,/COMFORT_LEVELS\[edit.index\+2\]/);assert.match(src,/saveAccountComfortThresholds/);assert.doesNotMatch(src,/weather\?\.icon|afterWeather\?\.icon/);
 const app=JSON.parse(read('app.json'));assert.equal(app.expo.android.package,'fr.manu.alfred.banque');
});
