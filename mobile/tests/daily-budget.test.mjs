import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {createTestAccount} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {forecastMonths} from '../src/data/budgetTools.ts';
import {dailyBudget,budgetPrefs,saveBudgetPrefs} from '../src/data/dailyBudget.ts';
const day='2026-12-26';
async function setup(){const r=new MemoryAlfredRepository(),id=await createTestAccount(r,'Exemple',100000,day);await saveEnvelope(r,id,{id:'courses',name:'Courses',budget:20000,frequency:'monthly',words:[]},day,true);await r.setSalary({accountId:id,monthlyCents:100000});return {r,id};}
test('forecast horizon 1 through 24, unchanged first 3/6 and no writes',async()=>{const {r}=await setup(),d=await r.loadAll();const p=forecastMonths(d,day,24);assert.equal(p.months.length,24);assert.deepEqual(p.months.slice(0,3),forecastMonths(d,day,3).months);assert.deepEqual(p.months.slice(0,6),forecastMonths(d,day,6).months);assert.equal(forecastMonths(d,day,1).months.length,1);for(const n of [0,25,1.5,NaN])assert.throws(()=>forecastMonths(d,day,n));assert.deepEqual(await r.loadAll(),d);});
test('marge et objectif vérifiables, météo seulement avec date et objectif explicites',async()=>{const {r,id}=await setup();let d=await r.loadAll();assert.equal(dailyBudget(d,id,day,10000).weather,null);assert.equal(dailyBudget(d,id,day,10000).margin,null);await r.confirmSalaryPeriod(id,day,'2027-01','2026-12-30');d=await r.loadAll();const v=dailyBudget(d,id,day,10000);assert.equal(v.days,4);assert.equal(v.margin,20000);assert.equal(v.runway,8);assert.equal(v.goalMet,true);assert.equal(v.weather.label,'Grand soleil');const tight=dailyBudget(d,id,day,30000);assert.equal(tight.goalMet,false);assert.equal(tight.runway,2);assert.equal(tight.weather.label,'Éclaircie');assert.equal(dailyBudget(d,id,day,0).weather,null);assert.deepEqual(await r.loadAll(),d);});
test('objectifs et horizon persistés sans écraser d’autres réglages, valeurs bornées',async()=>{const {r}=await setup();await r.setPreferencesJson(JSON.stringify({lightTheme:true,custom:'keep'}));await saveBudgetPrefs(r,{dailyGoalEuros:25});await saveBudgetPrefs(r,{forecastHorizonMonths:24});assert.deepEqual(budgetPrefs(await r.getPreferencesJson()),{dailyGoalEuros:25,forecastHorizonMonths:24});assert.deepEqual(JSON.parse(await r.getPreferencesJson()),{lightTheme:true,custom:'keep',dailyGoalEuros:25,forecastHorizonMonths:24});await assert.rejects(saveBudgetPrefs(r,{forecastHorizonMonths:25}));await assert.rejects(saveBudgetPrefs(r,{dailyGoalEuros:2.5}));assert.deepEqual(budgetPrefs('invalid'),{dailyGoalEuros:0,forecastHorizonMonths:3});});
test('24 mois : semaines et annuel, mêmes six premiers mois, pas de mutation',async()=>{
 const {r,id}=await setup();
 await saveEnvelope(r,id,{id:'hebd',name:'Hebdo',budget:10000,frequency:'weekly',calendarRule:'W1',words:[]},day,true);
 await saveEnvelope(r,id,{id:'annuel',name:'Assurance',budget:60000,frequency:'yearly',calendarRule:'A06-01',words:[]},day,true);
 await r.confirmSalaryPeriod(id,day,'2027-01','2027-01-26');const d=await r.loadAll();
 const p=forecastMonths(d,day,24);assert.equal(p.months.length,24);
 assert.deepEqual(p.months.slice(0,6),forecastMonths(d,day,6).months);
 assert.ok(p.months.some(m=>m.recurring>0));assert.deepEqual(await r.loadAll(),d);
});
