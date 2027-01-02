import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {createTestAccount,recordExpense,reservationView} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {accountDailyBudget,accountRhythm,saveAccountRhythm,budgetPrefs,saveBudgetPrefs} from '../src/data/dailyBudget.ts';
import {weatherForRatio,validWeatherThresholds,DEFAULT_WEATHER_THRESHOLDS} from '../src/domain/budget.ts';
import {budgetDistribution} from '../src/data/budgetDistribution.ts';
import {ringSegments,ringHit} from '../src/design/chartRing.ts';
const day='2026-12-26',read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('météo par compte : réserve exacte et horizon commun, pas de fausse paie ni de ratio',async()=>{
 const r=new MemoryAlfredRepository(),a=await createTestAccount(r,'Paie',100000,'2026-12-01'),b=await createTestAccount(r,'Autre',40000,'2026-12-01');
 await saveEnvelope(r,a,{id:'ap',name:'A',budget:20000,frequency:'monthly',words:[]},day,true);
 await saveEnvelope(r,b,{id:'bp',name:'B',budget:10000,frequency:'monthly',words:[]},day,true);
 await r.setSalary({accountId:a,monthlyCents:100000});
 const data=await r.loadAll(),schedule={accountId:a,dayOfMonth:31},p=accountDailyBudget(data,a,day,0,schedule),q=accountDailyBudget(data,b,day,0,schedule);
 assert.equal(p.available,reservationView(data,a,day,schedule).unallocatedCents);assert.equal(q.available,reservationView(data,b,day,schedule).unallocatedCents);
 assert.equal(p.days,5);assert.equal(q.days,5);assert.equal(p.margin,16000);assert.equal(q.margin,6000);
 assert.equal(q.payday,null);assert.equal(q.initialPace,null);assert.equal(q.weather.ratio,null);assert.equal(q.weather.label,'Éclaircie');
 assert.equal(p.payday,'2026-12-31');assert.ok(p.weather.ratio>0);
 const overdraft={...data,accounts:data.accounts.map(x=>x.id===b?{...x,openingBalanceCents:-10000}:x)};
 assert.equal(accountDailyBudget(overdraft,b,day,0,schedule).weather.label,'Tempête');
 assert.deepEqual(await r.loadAll(),data);
});

test('rythmes séparés et paliers ordonnés sauvegardés sans écraser données ni anciens réglages',async()=>{
 const r=new MemoryAlfredRepository(),a=await createTestAccount(r,'A',10000,day),b=await createTestAccount(r,'B',10000,day);
 await r.setPreferencesJson(JSON.stringify({budgetRhythm:'week',custom:'keep'}));
 await saveAccountRhythm(r,a,'day');await saveAccountRhythm(r,b,'week');
 let prefs=budgetPrefs(await r.getPreferencesJson());assert.equal(accountRhythm(prefs,a),'day');assert.equal(accountRhythm(prefs,b),'week');assert.equal(accountRhythm(prefs,'other'),'week');
 const thresholds=[10,40,70,100];await saveBudgetPrefs(r,{weatherThresholds:thresholds});
 prefs=budgetPrefs(await r.getPreferencesJson());assert.deepEqual(prefs.weatherThresholds,thresholds);
 assert.equal(weatherForRatio(.15,100,thresholds).label,'Pluie');assert.equal(weatherForRatio(.15,100).label,'Orage');assert.equal(weatherForRatio(null,100,thresholds).label,'Éclaircie');assert.equal(weatherForRatio(null,-1,thresholds).label,'Tempête');
 for(const bad of [[0,20,50,80],[20,20,80,110],[20,50,80,Infinity],[20,50,110]]){assert.equal(validWeatherThresholds(bad),false);await assert.rejects(saveBudgetPrefs(r,{weatherThresholds:bad}));}
 await saveBudgetPrefs(r,{weatherThresholds:DEFAULT_WEATHER_THRESHOLDS});
 assert.equal(JSON.parse(await r.getPreferencesJson()).custom,'keep');
 assert.equal(budgetPrefs('{"weatherThresholds":[50,20,80,110]}').weatherThresholds,undefined);
 await assert.rejects(saveAccountRhythm(r,'absent','day'));
});

test('drilldown : les opérations comptabilisées et la réserve partitionnent exactement chaque détail',async()=>{
 const r=new MemoryAlfredRepository(),a=await createTestAccount(r,'A',100000,'2026-12-01');
 await saveEnvelope(r,a,{id:'food',name:'Courses',budget:20000,frequency:'monthly',words:[]},day,true);
 await recordExpense(r,a,'food',8000,'Aliments',day,'debit');
 const d=await r.loadAll(),v=budgetDistribution(d,day,{food:'Besoins'}, {},undefined,a),p=v.ruleDetails.Besoins[0];
 assert.equal(p.amount,20000);assert.deepEqual(p.parts.map(part=>[part.kind,part.amount]),[['reserve',12000],['operation',8000]]);
 assert.equal(p.parts.reduce((n,x)=>n+x.amount,0),p.amount);
 assert.equal(v.remaining,reservationView(d,a,day).unallocatedCents);assert.deepEqual(await r.loadAll(),d);
});

test('hit test annulaire : segment minuscule distinct, exact, centre retour, extérieur neutre',()=>{
 const segments=ringSegments([{id:'tiny',amount:1,color:'yellow'},{id:'rest',amount:999,color:'blue'}],1000,87,9,5);
 const touch=(fraction,r=87)=>ringHit(segments,100+r*Math.sin(fraction*2*Math.PI),100-r*Math.cos(fraction*2*Math.PI),200);
 assert.equal(touch(.0005),'tiny');assert.equal(touch(.1),'rest');assert.equal(touch(.99),'rest');
 assert.equal(ringHit(segments,100,100,200),'centre');assert.equal(ringHit(segments,0,0,200),null);
});

test('entrée Android : météo avant anneau, compte de paie seul, panneau modal unique, choix et retour',()=>{
 const src=read('JalonDeux.tsx'),panel=read('src/design/AlertPanel.tsx'),bank=read('LiveBankPanel.tsx');
 const page=src.slice(src.indexOf('function BudgetDonutPage'),src.indexOf('function BudgetDonut(props'));
 assert.ok(page.indexOf('{weather}')<page.indexOf('<ChartRing'));
 assert.match(src,/row.account.id===id|data.salary\?\.accountId===id/);assert.match(src,/isPay&&/);
 assert.match(src,/saveAccountRhythmSource\(r,id,pocket,unit\)/);assert.match(src,/weather-settings','Rythme et confort'/);
 assert.match(read('src/design/Charts.tsx'),/onPress=\{e=>\{const hit=ringHit/);assert.match(src,/onBack=\{back\}/);assert.match(src,/setRule\(null\)/);
 assert.match(panel,/<Modal transparent visible/);assert.match(panel,/navigationBarTranslucent/);assert.match(panel,/PanResponder.create/);assert.match(panel,/rgba\(0,0,0,0.58\)/);assert.match(panel,/onRequestClose=\{\(\)=>\{if\(viewport.visible\)Keyboard.dismiss\(\);else dismiss.current\?\.\(\);\}\}/);
 assert.doesNotMatch(src+bank,/Alert\.alert\(/);assert.match(src,/<AlfredMessageHost feedback=/);assert.match(bank,/showAlfredMessage/);
 const app=JSON.parse(read('app.json'));assert.equal(app.expo.android.package,'fr.manu.alfred.banque');
});
