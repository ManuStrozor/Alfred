import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {carouselPages,carouselHeight} from '../src/design/carouselGeometry.ts';
import {createRevealEpoch} from '../src/design/keyboardInset.ts';
import {sheetOffscreenDistance} from '../src/design/sheetMotion.ts';
import {matchingPresentation,operationsByAccount,recentPresentation,homeMetrics,forecastPresentation,lazyPresentation,accountDistributions} from '../src/design/presentationProjection.ts';
import {createBudgetProjection,operationData} from '../src/data/bankPending.ts';
import {suggestedMatches} from '../src/data/operationMatching.ts';
import {accountDailyBudget,budgetPrefs} from '../src/data/dailyBudget.ts';
import {budgetDistribution} from '../src/data/budgetDistribution.ts';
import {portfolioOutlook} from '../src/data/parity.ts';
import {operationList} from '../src/design/operationList.ts';

const day='2026-12-31',prefs=budgetPrefs(null);
const fixture=()=>({
 accounts:['A','B','C'].map(id=>({id,name:'Compte fictif '+id,type:'checking',currency:'EUR',openingBalanceCents:100000,openingDate:'2026-01-01',savingsRules:[]})),
 pockets:[],allocations:[],transfers:[],recurring:[],
 transactions:[
  {id:'a2',accountId:'A',date:'2026-12-10',label:'Marchand fictif',amountCents:-1000,pocketAssignments:[],source:'bank',status:'booked'},
  {id:'a1',accountId:'A',date:'2026-11-10',label:'Marchand fictif',amountCents:-1000,pocketAssignments:[],source:'bank',status:'booked'},
  {id:'b1',accountId:'B',date:'2026-12-11',label:'Autre fictif',amountCents:-2000,pocketAssignments:[],source:'bank',status:'booked'},
 ]
});

test('lazy carousel preloads neighbours, retains visited drafts and does not render for repeated scroll samples',()=>{
 const ids=['a','b','c','d','e','f'],initial=carouselPages(ids,new Set(),0);
 assert.deepEqual([...initial],['a','b']);
 assert.equal(carouselPages(ids,initial,.2),initial);
 const next=carouselPages(ids,initial,2);
 assert.deepEqual([...next],['a','b','c','d']);
 assert.equal(carouselPages(ids,next,1),next);
 const jumped=carouselPages(ids,next,5);
 assert.deepEqual([...jumped],ids);
 assert.deepEqual([...carouselPages(['b','d','e'],jumped,2)],['b','d','e']);
 assert.equal(carouselHeight(ids,{a:900,b:200},'b',true),900);
 assert.equal(carouselHeight(ids,{a:900,b:200},'b',false),200);
});

test('closing the keyboard, refocusing and disposing invalidate delayed native measurements',()=>{
 const latch=createRevealEpoch(),first=latch.next();
 assert.equal(latch.current(first),true);
 const second=latch.next();assert.equal(latch.current(first),false);
 assert.equal(latch.current(second),true);latch.cancel();
 assert.equal(latch.current(second),false);
 const reopened=latch.next();assert.equal(latch.current(reopened),true);
 latch.cancel();assert.equal(latch.current(reopened),false);
});
test('sheet translation always covers a full-height viewport, including tablets',()=>{
 for(const h of [340,720,880,1024,1200.1])assert.ok(sheetOffscreenDistance(h)>=h);
 assert.equal(sheetOffscreenDistance(0),700);
 assert.equal(sheetOffscreenDistance(NaN),700);
});

test('one matching projection equals the existing operation matching, with deduplicated reviews and no mutation',()=>{
 const data=fixture(),before=structuredClone(data),projection=createBudgetProjection(data,day);
 const actual=matchingPresentation(data,day,[],['a1','a1'],projection);
 assert.deepEqual(actual.current,operationData(data,day));
 assert.deepEqual(actual.suggestions,suggestedMatches(operationData(data,day),[]));
 assert.equal(actual.suggestions[0].example.accountId,'A');
 assert.equal(actual.suggestions[0].count,2);
 assert.deepEqual(actual.reviewIds,['a1']);assert.deepEqual(data,before);
});

test('recent statement index preserves existing order and account partition, no unrelated-account entries',()=>{
 const data=fixture(),projection=createBudgetProjection(data,day),ids=new Set(['A','B']);
 const expected=operationList(data.transactions,null,'all',''),actual=recentPresentation(projection,ids);
 assert.deepEqual(actual.byAccount,operationsByAccount(expected));
 assert.deepEqual(actual.byAccount.get('A').map(t=>t.id),['a2','a1']);
 assert.equal(actual.byAccount.has('C'),false);
 assert.deepEqual(actual.pending,[]);
});

test('dashboard rhythm and shared forecast reuse the financial engine without changing totals',()=>{
 const data=fixture(),before=structuredClone(data),projection=createBudgetProjection(data,day),ids=new Set(['A','B']);
 const metrics=homeMetrics(data,day,ids,prefs,projection);
 for(const id of ids)assert.deepEqual(metrics.get(id),accountDailyBudget(data,id,day,prefs.dailyGoalEuros*100,prefs.paydaySchedule,prefs.weatherThresholds,prefs.operationRules));
 assert.equal(metrics.has('C'),false);
 const forecast=forecastPresentation(data,day,3,prefs.paydaySchedule,projection);
 assert.equal(forecast.error,'');assert.deepEqual(forecast.projected,portfolioOutlook(data,day,3,prefs.paydaySchedule));
 assert.deepEqual(data,before);
});

test('UI uses shared selectors and protects aggregate numbers, widget warnings, hidden pages and reduced motion',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),screen=read('JalonDeux.tsx'),carousel=read('src/design/AccountCarousel.tsx'),keyboard=read('src/design/KeyboardScroll.tsx'),sheet=read('src/design/AlertPanel.tsx'),pull=read('src/design/PullLoader.tsx');
 assert.match(screen,/createBudgetProjection\(data,day,\{excludeUnavailable:true,schedule:prefs.paydaySchedule\}\)/);
 assert.match(screen,/const complete=!projection\?\.unavailableAccountIds.size/);
 assert.match(screen,/props.complete&&\(budgetRows.length!==1\)/);
 assert.match(screen,/section==='forecast'&&data&&projection&&total&&complete/);
 assert.match(screen,/themeValue\}/);assert.match(screen,/matchingPresentation\(data,day/);
 assert.match(screen,/homeMetrics\(data,day/);assert.match(screen,/recentPresentation\(projection,budgetIds\)/);
 assert.match(screen,/trackWidget\(invalidateDonutWidget\(\)\)/);assert.match(screen,/Le widget Android n’a pas confirmé/);
 assert.match(carousel,/ready\?renderPage\(account.id\)/);assert.match(carousel,/preload\(pageIndex/);
 assert.match(keyboard,/if\(!current\(\)\)return;\s*const remaining=[^;]+;\s*setOverlap/);assert.match(sheet,/sheetOffscreenDistance\(Math.max\(height,Dimensions.get\(\x27screen\x27\).height\)\)/);
 assert.match(pull,/if\(reduceMotion\)\{draw.setValue\(0\);return;\}/);
});

test('snapshot selectors compute lazily once and retain account-specific distribution without cross-account values',()=>{
 let count=0;const get=lazyPresentation(()=>({n:++count}));assert.equal(count,0);assert.equal(get(),get());assert.equal(count,1);
 const data=fixture(),projection=createBudgetProjection(data,day),getDistribution=accountDistributions(data,day,prefs,projection);
 const a=getDistribution('A'),b=getDistribution('B');assert.equal(a,getDistribution('A'));assert.equal(b,getDistribution('B'));
 assert.deepEqual(a,budgetDistribution(data,day,prefs.pocketRules,prefs.operationRules,prefs.paydaySchedule,'A',projection));
 assert.deepEqual(b,budgetDistribution(data,day,prefs.pocketRules,prefs.operationRules,prefs.paydaySchedule,'B',projection));
});
