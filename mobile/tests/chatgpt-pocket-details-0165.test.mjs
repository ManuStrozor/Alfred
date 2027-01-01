import test from 'node:test';
import assert from 'node:assert/strict';
import {pocketDetails,forecastDetails} from '../src/data/chatGptPocketDetails.ts';
import {createBudgetProjection} from '../src/data/bankPending.ts';
import {budgetPrefs} from '../src/data/dailyBudget.ts';
import {emptyData} from '../src/data/repositories.ts';
import {displayText} from '../src/data/chatGptRich.ts';
import {calendarDues} from '../src/design/commitmentCalendar.ts';
import {annualOutlook} from '../src/data/provisions.ts';
import {legacyAvailable} from '../src/data/monthly.ts';

const day='2027-01-31';
const account={id:'private-account',name:'Compte fictif',type:'checking',currency:'EUR',openingDate:'2026-01-01',openingBalanceCents:10000,savingsRules:[]};
const p=(fields={})=>({id:'private-pocket',accountId:account.id,name:'Pochette fictive',color:'#abcdef',budgetFrequency:'monthly',budgetCents:4000,...fields});
const s=(fields={})=>({day,prefs:budgetPrefs(null),data:{...emptyData(),accounts:[account],...fields}});
const proj=s=>createBudgetProjection(s.data,s.day,{schedule:s.prefs.paydaySchedule});
const details=(s,p,visible=false)=>pocketDetails(s,p,proj(s),visible,displayText);
const contract=(fields={})=>({kind:'subscription',firstDue:day,frequency:'monthly',interval:1,endDate:'2027-04-30',rates:[{from:day,amountCents:4000},{from:'2027-03-01',amountCents:5000}],...fields});

test('Pochettes: canonical due dates include today, clamp month ends, rate changes and end date; no fabricated monthly date or goal date',()=>{
 const pocket=p({commitment:contract()}),snap=s({pockets:[pocket]});
 const d=details(snap,pocket);
 assert.deepEqual(d.echeances,[{date:day,montant_centimes:4000},{date:'2027-02-28',montant_centimes:4000},{date:'2027-03-31',montant_centimes:5000},{date:'2027-04-30',montant_centimes:5000}]);
 assert.deepEqual(d.engagement,{debut:day,fin:'2027-04-30',frequence:'monthly',intervalle:1,tarifs_futurs:[{date:'2027-03-01',montant_centimes:5000}]});
 assert.equal(d.echeances_tronquees,false);
 assert.deepEqual(d.echeances.filter(e=>e.date.startsWith('2027-01')),calendarDues([{account,view:{pockets:[pocket]}}],'2027-01').map(e=>({date:e.date,montant_centimes:e.amountCents})));
 assert.deepEqual(details(s(),p()).echeances,[]);
 assert.deepEqual(details(s(),p({budgetFrequency:'goal',targetCents:1000})).echeances,[]);
 assert.doesNotMatch(JSON.stringify(d),/private-account|private-pocket|Pochette fictive/);
});
test('Pochettes: weekly calendar truncates only after twelve actual dates, and old global pocket follows primary account',()=>{
 const pocket=p({budgetFrequency:'weekly',accountId:undefined,schedule:{rule:'W1',since:'2026-01-01'}}),snap=s({pockets:[pocket]});
 const d=details(snap,pocket);
 assert.equal(d.echeances.length,12);assert.equal(d.echeances[0].date,'2027-02-01');assert.equal(d.echeances.at(-1).date,'2027-04-19');assert.equal(d.echeances_tronquees,true);
});
test('Pochettes: annual provision equals canonical display for the first due; no accidental transfer to another date',()=>{
 const pocket=p({budgetFrequency:'yearly',budgetCents:12000,schedule:{rule:'A12-31',since:'2026-01-01'}}),snap=s({pockets:[pocket],allocations:[{id:'allocation',pocketId:pocket.id,date:day,amountCents:1000}]});
 const a=annualOutlook(snap.data,pocket,day,legacyAvailable(snap.data,pocket,day),undefined,undefined,proj(snap));
 assert.deepEqual(details(snap,pocket).provision,{reserve_centimes:a.reserved,complement_centimes:a.shortfall});
 const dueToday=p({budgetFrequency:'yearly',budgetCents:12000,schedule:{rule:'A01-31',since:'2026-01-01'}}),today=s({pockets:[dueToday]});
 assert.equal(details(today,dueToday).echeances[0].date,day);assert.equal(details(today,dueToday).provision,null);
});
test('Pochettes: goal funding is payroll-effective and keywords obey the exact sanitizer, capped, masked and no raw identifiers',()=>{
 const keywords=['Exemple carte 1234','IBAN FR7612345678901234567890123','9876',...Array.from({length:35},(_,i)=>'Mot '+i)];
 const pocket=p({budgetFrequency:'goal',targetCents:10000,paydayFundingCents:1200,merchantPatterns:keywords});
 const snap=s({salary:{accountId:account.id,monthlyCents:10000},pockets:[pocket]});
 const masked=details(snap,pocket);assert.deepEqual(masked.mots_cles,[]);assert.equal(masked.nombre_mots_cles,keywords.length);assert.equal(masked.alimentation_paie_centimes,1200);
 const visible=details(snap,pocket,true);assert.ok(visible.mots_cles.length<=32);assert.doesNotMatch(JSON.stringify(visible),/1234|761234|9876/);assert.ok(visible.mots_cles.includes('Exemple [masqué]'));
 assert.deepEqual(pocketDetails(snap,pocket,proj(snap),true).mots_cles,[]);
 assert.equal(details(s({pockets:[pocket]}),pocket).alimentation_paie_centimes,0);
});
const plan={id:'flow-private',accountId:account.id,label:'Prévision fictive',kind:'expense',amountCents:-2000,startDate:'2026-12-31',intervalMonths:1,dayOfMonth:31,annualIndexationBps:100};
const op=(id,when,status='booked',occ=day)=>({id,accountId:account.id,date:when,label:'Débit fictif',source:'bank',status,amountCents:-2000,pocketAssignments:[],forecastOccurrenceId:`${plan.id}@${occ}`});
test('Prévisions: canonical schedule and signed amounts; only explicitly linked booked nonhistorical operations settle, pending and unlinked do not',()=>{
 const dataFields={recurring:[plan],transactions:[op('pending',day,'pending'),op('history',day,'booked','2027-02-28'),op('booked',day,'booked','2027-03-31'),op('unlinked',day,'booked','2027-04-30')],bankHistoryOnlyIds:['history']};
 delete dataFields.transactions[3].forecastOccurrenceId;
 const snap=s(dataFields),f=forecastDetails(snap,plan,proj(snap));
 assert.equal(f.jour_mois,31);assert.equal(f.indexation_bps,100);assert.equal(f.occurrences_tronquees,true);assert.equal(f.occurrences.length,12);
 assert.deepEqual(f.occurrences.slice(0,4),[{date:day,montant_centimes:-2000,statut:'attendue'},{date:'2027-02-28',montant_centimes:-2000,statut:'attendue'},{date:'2027-03-31',montant_centimes:-2000,statut:'rapprochee'},{date:'2027-04-30',montant_centimes:-2000,statut:'attendue'}]);
 assert.equal(f.occurrences.at(-1).montant_centimes,-2020);assert.doesNotMatch(JSON.stringify(f),/flow-private|private-account|Prévision fictive/);
});
test('Prévisions: earlier dates only when explicitly within the authorized history, including overdue and settled',()=>{
 const past={...plan,endDate:'2026-12-31'};
 const snap=s({recurring:[past]});assert.deepEqual(forecastDetails(snap,past,proj(snap)).occurrences,[]);
 assert.deepEqual(forecastDetails(snap,past,proj(snap),'2026-12-01').occurrences,[{date:'2026-12-31',montant_centimes:-2000,statut:'echue'}]);
 const done=s({recurring:[past],transactions:[op('already-booked','2026-12-31','booked','2026-12-31')]});
 assert.deepEqual(forecastDetails(done,past,proj(done),'2026-12-01').occurrences,[{date:'2026-12-31',montant_centimes:-2000,statut:'rapprochee'}]);
});
