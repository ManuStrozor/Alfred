import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cyclePages,budgetHeaderMonth} from '../src/design/cyclePresentation.ts';
import {createBudgetProjection} from '../src/data/bankPending.ts';
import {monthlyAnalysis} from '../src/data/parity.ts';
import {accountScope} from '../src/design/interaction.ts';
import {progressRatio} from '../src/design/pocketAppearance.ts';
import {monetaryInputPrivacy,displayMoneyText} from '../src/design/privacy.ts';

const day='2026-12-31',schedule={accountId:'salary',dayOfMonth:28},account=id=>({id,name:id,type:'checking',currency:'EUR',openingBalanceCents:10000,openingDate:'2026-01-01',savingsRules:[]});
const tx=(id,accountId,date,amountCents)=>({id,accountId,date,amountCents,label:id,source:'bank',status:'booked',pocketAssignments:[]});
const renewal=(month,day,until,previousToday=[])=>({accountId:'salary',month,day,until,previousToday,pockets:[]});
const data=()=>({accounts:[account('salary'),account('other')],salary:{accountId:'salary',monthlyCents:100000},pockets:[],allocations:[],transfers:[],recurring:[],
 renewals:[renewal('2026-10','2026-09-25','2026-10-28'),{...renewal('2026-12','2026-11-26','2026-12-28'),historicalOnly:true,historicalCreditDay:'2026-11-26',historicalUntil:'2026-12-28'},renewal('2027-01','2026-12-24','2027-01-28',['prior'])],
 transactions:[tx('old','salary','2026-11-27',-500),tx('prior','salary','2026-12-24',-250),tx('now','salary','2026-12-24',-125),tx('pay','salary','2026-12-24',100000),tx('exclude','other','2026-12-25',-8000)]});

test('each account selection resolves to an individual account, including old aggregate state and removed account',()=>{
 assert.equal(accountScope(['a','b'],'b',null),'b');
 assert.equal(accountScope(['a','b'],'b','a'),'a');
 assert.equal(accountScope(['a','b'],'b','removed'),'b');
 assert.equal(accountScope(['a'],'removed',null),'a');
 assert.equal(accountScope([],undefined,null),null);
});
test('cycle carousel has only recorded months and current cycle by default, using actual payroll dates without filling gaps',()=>{
 const d=data(),before=structuredClone(d),projection=createBudgetProjection(d,day),result=cyclePages(d,day,schedule,projection);
 assert.equal(result.accountId,'salary');assert.equal(result.currentId,'2027-01');
 assert.deepEqual(result.pages.map(p=>[p.id,p.period.from,p.period.end,p.current]),[
 ['2026-10','2026-09-25','2026-10-28',false],
 ['2026-12','2026-11-26','2026-12-24',false],
 ['2027-01','2026-12-24','2027-01-28',true]
 ]);
 const historical=result.pages[1].period,current=result.pages[2].period;
 assert.ok(historical.closingIds.has('prior'));assert.ok(current.previousIds.has('prior'));
 const past=monthlyAnalysis(d,historical.month,result.accountId,day,{}, {},historical,projection),now=monthlyAnalysis(d,current.month,result.accountId,day,{}, {},current,projection);
 assert.equal(past.expense,750);assert.equal(past.income,0);assert.equal(now.expense,125);assert.equal(now.income,100000);
 assert.deepEqual(d,before,'reading any historic cycle does not fund or mutate pockets');
});
test('legacy renewal without a stored end uses only an adjacent recorded payroll, not an extrapolation',()=>{
 const d=data();delete d.renewals[1].historicalUntil;delete d.renewals[1].until;delete d.renewals[0].until;
 const projection=createBudgetProjection(d,day),result=cyclePages(d,day,schedule,projection);
 assert.deepEqual(result.pages.map(p=>[p.id,p.period.end]),[['2026-12','2026-12-24'],['2027-01','2027-01-28']]);
});
test('no plausible cycle is fabricated for missing or unavailable payroll accounts',()=>{
 const d=data();delete d.salary;let p=createBudgetProjection(d,day);
 assert.equal(cyclePages(d,day,schedule,p).pages.length,0);
 const d2=data();d2.renewals=[];p=createBudgetProjection(d2,day);
 assert.equal(cyclePages(d2,day,undefined,p).pages.length,0);
 const d3=data();d3.bankBalanceReferences={salary:{amountCents:500,asOf:'2027-01-01',observedAt:'2027-01-01T10:00:00Z',balanceType:'ITBD'}};
 p=createBudgetProjection(d3,day,{excludeUnavailable:true});assert.equal(cyclePages(d3,day,schedule,p).pages.length,0);
});
test('pocket usage reaches a full bar with consumption, savings progress accumulates and monetary privacy remains active',()=>{
 for(const [spent,total,ratio] of [[0,3385,0],[1000,3385,1000/3385],[3385,3385,1],[4000,3385,1]])assert.equal(progressRatio(spent,total),ratio);
 assert.equal(displayMoneyText('33,85 €',true),'••• €');
 assert.equal(monetaryInputPrivacy(true,true).secureTextEntry,true);
 assert.equal(displayMoneyText('Réservé · Janvier 2027',true),'Réservé · Janvier 2027');
});
test('real Android screen wires cycle and account carousels separately with a compact pocket summary',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),j=read('JalonDeux.tsx'),c=read('src/design/components.tsx'),carousel=read('src/design/AccountCarousel.tsx');
 const summary=j.slice(j.indexOf('function CycleSummary'),j.indexOf('function DisplaySettings')),pocket=j.slice(j.indexOf('function PocketForm'),j.indexOf('function PocketEditor'));
 assert.doesNotMatch(j,/__all__|scopeId\(|all:true/);
 assert.match(j,/const accountProps=\{rows,selected:scope,sync:pageSync/);
 assert.match(j,/rows=\{visibleBudgetRows\} selected=\{homeScope\} sync=\{pageSync\}/);
 assert.match(summary,/<PaginatedCard title="Synthèse du cycle" scopes=\{scopes\} initialId=\{selected\?\?cycles.currentId\} onPick=\{onPick\} pageNoun="Cycle"/);
 assert.doesNotMatch(summary,/sync=|save\(|confirmMonthly\(|reprovision/);
 assert.match(summary,/current&&<View style=\{s.row\}><Text>Dépenses prévues réservées/);
 assert.match(summary,/monthlyAnalysis\(data,month,account,day/);
 assert.match(carousel,/pageNoun\+" précédent"/);
 assert.match(pocket,/<InlineAmount label=\{frequency==='yearly'\?'Objectif annuel':'Réservé'\}/);
 assert.match(pocket,/<Progress amount=\{f.spent\} total=\{f.funded\}/);
 assert.match(pocket,/<PocketSummaryLine label="Restant" cents=\{f.left\}/);
 assert.doesNotMatch(pocket,/Budget de la pochette|Dépensé sur la période|Reste dans la pochette/);
 assert.match(c,/<TextInput monetary/);
 assert.match(c,/\{summary&&caption\}/);
 assert.match(c,/value\+' €'/);
});

test('an estimated next payday never extends an attested historical cycle over 25–27 December',()=>{
 const d=data();d.renewals=d.renewals.slice(0,2);d.renewals[1].historicalUntil='2026-12-24';
 d.transactions.push(tx('gap25','salary','2026-12-25',-100),tx('gap26','salary','2026-12-26',-200),tx('gap27','salary','2026-12-27',-300),tx('new28','salary','2026-12-28',-400));
 const projection=createBudgetProjection(d,day),result=cyclePages(d,day,schedule,projection);
 const past=result.pages.find(p=>p.id==='2026-12'),current=result.pages.find(p=>p.current);
 assert.equal(past.period.end,'2026-12-24');assert.equal(past.period.estimated,false);assert.equal(current.period.from,'2026-12-28');assert.equal(current.period.estimated,true);
 assert.match(current.note,/ne sont pas inclus/);
 assert.equal(monthlyAnalysis(d,past.id,result.accountId,day,{}, {},past.period,projection).expense,500);
 assert.equal(monthlyAnalysis(d,current.id,result.accountId,day,{}, {},current.period,projection).expense,400);
});
test('historical end later than estimated start bounds the current display but never duplicates a debit',()=>{
 const d=data();d.renewals=d.renewals.slice(0,2);d.renewals[1].historicalUntil='2026-12-31';
 d.transactions.push(tx('older29','salary','2026-12-29',-600),tx('current31','salary','2026-12-31',-700));
 let projection=createBudgetProjection(d,day),result=cyclePages(d,day,schedule,projection);
 let past=result.pages.find(p=>p.id==='2026-12'),current=result.pages.find(p=>p.current);
 assert.equal(past.period.end,day);assert.equal(current.period.from,day);assert.equal(current.period.estimated,true);assert.match(current.note,/borne historique/);
 assert.equal(monthlyAnalysis(d,past.id,result.accountId,day,{}, {},past.period,projection).expense,1475);
 assert.equal(monthlyAnalysis(d,current.id,result.accountId,day,{}, {},current.period,projection).expense,700);
 d.renewals[1].historicalUntil='2027-01-03';projection=createBudgetProjection(d,day);result=cyclePages(d,day,schedule,projection);
 assert.equal(result.pages.length,0);assert.match(result.message,/incompatible/);
});
test('the Budget month remains January when the salary account is hidden from the account carousel',()=>{
 const d=data(),projection=createBudgetProjection(d,day);
 const visible=d.accounts.filter(a=>a.id!=='salary');assert.deepEqual(visible.map(a=>a.id),['other']);
 assert.equal(budgetHeaderMonth(d,day,schedule,projection),'Janvier 2027');
 const j=readFileSync(new URL('../JalonDeux.tsx',import.meta.url),'utf8');
 assert.match(j,/budgetHeaderMonth\(data,day,prefs.paydaySchedule,projection\)/);
 assert.match(j,/visibleBudgetRows=useMemo\(\(\)=>budgetRows.filter/);
 assert.match(j,/amount!==previous.funded[^\n]*Situation enregistrée/);
 assert.match(j,/t!==pocket.targetCents[^\n]*Situation enregistrée/);
});

test('an estimated current page shares actual same-day closing markers and never counts a debit twice',()=>{
 const d=data();d.renewals=d.renewals.slice(0,2);d.renewals[1].historicalUntil='2026-12-28';
 d.renewals.push({...renewal('2027-01','2026-12-28','2027-01-28',['boundary-old']),historicalOnly:true,historicalCreditDay:'2026-12-28',historicalUntil:'2027-01-28'});
 d.transactions.push(tx('boundary-old','salary','2026-12-28',-321),tx('boundary-new','salary','2026-12-28',-123));
 const projection=createBudgetProjection(d,day),result=cyclePages(d,day,schedule,projection),past=result.pages.find(p=>p.id==='2026-12'),current=result.pages.find(p=>p.current);
 assert.equal(past.period.end,current.period.from);
 assert.ok(past.period.closingIds.has('boundary-old'));assert.ok(current.period.previousIds.has('boundary-old'));
 const prev=monthlyAnalysis(d,past.id,result.accountId,day,{}, {},past.period,projection),next=monthlyAnalysis(d,current.id,result.accountId,day,{}, {},current.period,projection);
 assert.equal(prev.expense,1196);assert.equal(next.expense,123);
});
