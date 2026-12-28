import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {LiveRepository} from '../src/data/liveBank.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {saveGoal} from '../src/data/goals.ts';
import {budgetMonthLabel,associateSalaryCredit,budgetPrefs,dailyBudget} from '../src/data/dailyBudget.ts';
import {createTestAccount,reservationView} from '../src/data/reservation.ts';
import {pocketSymbol,pocketColor,symbols,progressRatio} from '../src/design/pocketAppearance.ts';
const day='2026-12-27';
function storage(){const db=new DatabaseSync(':memory:');return {db,io:{execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}}};}
test('early December salary funds January, calendar fallback is today',async()=>{
 const {io}=storage(),r=new LiveRepository(io);await r.enableLive();
 const key='E'.repeat(43),id='eb:'+key,entry={id:'X'.repeat(43),date:'2026-12-24',cents:100000,label:'Salaire'};
 await r.importStatement({key,currency:'EUR',institution:'Banque fictive',accountName:'Test',from:'2026-12-01',asOf:day,balance:100000,entries:[entry],balanceKind:'available',balanceType:'ITAV',observedAt:day+'T10:00:00Z'});
 await r.setSalary({accountId:id,monthlyCents:100000});const d=await r.loadAll();await associateSalaryCredit(r,d.transactions[0].id,id,day,27);
 const v=dailyBudget(await r.loadAll(),id,day,0,budgetPrefs(await r.getPreferencesJson()).paydaySchedule);
 assert.equal(v.payday,'2027-01-27');assert.equal(budgetMonthLabel(day,v.payday),'Janvier 2027');assert.equal(budgetMonthLabel(day,null),'Décembre 2026');
});
test('existing SQLite pockets retain money, patterns, schedules, icons and colors across upgrades',async()=>{
 const {io}=storage(),r=new LiveRepository(io);await r.enableLive();
 const id=await createTestAccount(r,'A',100000,'2026-12-01');
 const base={id:'food',name:'Courses',budget:20000,frequency:'monthly',words:['Carrefour']};
 await saveEnvelope(r,id,base,day,true);const before=await r.loadAll();
 assert.equal(pocketSymbol(before.pockets[0]),'cart');
 await saveEnvelope(r,id,{...base,icon:'food',color:'#fbbf24'},day,false);
 await saveGoal(r,id,{id:'goal',name:'Vacances',target:100000,saved:5000,step:0,words:[],icon:'plane',color:'#22d3ee'},day,true);
 const reopened=new LiveRepository(io);await reopened.enableLive();
 const after=await reopened.loadAll(),p=after.pockets.find(p=>p.id==='food'),g=after.pockets.find(p=>p.id==='goal');
 assert.equal(p.icon,'food');assert.equal(p.color,'#fbbf24');assert.deepEqual(p.merchantPatterns,['Carrefour']);
 assert.equal(g.icon,'plane');assert.equal(g.color,'#22d3ee');assert.equal(reservationView(after,id,day).real,reservationView(before,id,day).real);
 assert.equal(reservationView(after,id,day).unallocatedCents,75000);assert.equal(after.transactions.length,0);
 await saveEnvelope(reopened,id,base,day,false);const p2=(await reopened.loadAll()).pockets.find(p=>p.id==='food');assert.equal(p2.color,'#fbbf24');assert.equal(p2.icon,'food');
 await assert.rejects(saveEnvelope(reopened,id,{...base,icon:'invalid'},day,false));
 assert.equal(pocketColor({color:'bad'}),'#818cf8');assert.equal(progressRatio(40,100),.4);assert.equal(progressRatio(101,100),1);assert.equal(progressRatio(-10,100),0);assert.ok(Object.keys(symbols).length>=40);
});
test('ignored bank transaction stays in original raw storage; restore same ID and balance',async()=>{
 const {io}=storage(),r=new LiveRepository(io);await r.enableLive();
 const key='E'.repeat(43),id='eb:'+key,entry={id:'Y'.repeat(43),date:day,cents:-2000,label:'To EUR',metadata:{classification:'TRANSFER'}};
 await r.importStatement({key,currency:'EUR',institution:'Revolut',accountName:'Test',from:'2026-12-01',asOf:day,balance:100000,entries:[entry],metadataVersion:1,balanceKind:'available',balanceType:'ITAV',observedAt:day+'T10:00:00Z'});
 const d=await r.loadAll(),t=d.transactions[0],balance=reservationView(d,id,day).real;
 await r.markCustomMovement(t.id,true);const ignored=await r.loadAll();assert.equal(ignored.transactions.length,0);assert.equal(ignored.bankInternalMovements[0].id,t.id);assert.equal(reservationView(ignored,id,day).real,balance);
 await r.markCustomMovement(t.id,false);const restored=await r.loadAll();assert.equal(restored.transactions[0].id,t.id);assert.equal(restored.transactions[0].amountCents,t.amountCents);assert.equal(reservationView(restored,id,day).real,balance);assert.deepEqual(restored.bankMetadata[t.id],d.bankMetadata[t.id]);
});

test('0.12.4 : rythme, compte par défaut, catégories et icônes préservent les choix',async()=>{
 const {accountScope,pocketSubtitle}=await import('../src/design/interaction.ts');
 const {groupedPocketIcons,symbols}=await import('../src/design/pocketAppearance.ts');
 const {groupedCategories}=await import('../src/data/operationMatching.ts');
 const {budgetPrefs,saveBudgetPrefs,rhythmRate}=await import('../src/data/dailyBudget.ts');
 const {MemoryAlfredRepository}=await import('../src/data/repositories.ts');
 const {createTestAccount}=await import('../src/data/reservation.ts');
 assert.equal(accountScope(['a','b'],'b',undefined),'b');assert.equal(accountScope(['a','b'],'b','a'),'a');assert.equal(accountScope(['a','b'],'b',null),null);assert.equal(accountScope(['a'],'b','b'),'a');assert.equal(accountScope([],undefined,undefined),null);
 assert.equal(pocketSubtitle([]),null);assert.equal(pocketSubtitle([{name:'Courses'}]),'Courses');assert.equal(pocketSubtitle([{name:'A'},{name:'B'}]),'2 pochettes');
 assert.equal(rhythmRate(123.4,'day'),123);assert.equal(rhythmRate(123.4,'week'),863);assert.equal(rhythmRate(-123.4,'week'),-864);
 const r=new MemoryAlfredRepository(),id=await createTestAccount(r,'Compte',12345,'2026-12-01');await saveBudgetPrefs(r,{mainAccountId:id,budgetRhythm:'week'});
 assert.equal(budgetPrefs(await r.getPreferencesJson()).mainAccountId,id);assert.equal(budgetPrefs(await r.getPreferencesJson()).budgetRhythm,'week');
 assert.equal(budgetPrefs('{"budgetRhythm":"hour"}').budgetRhythm,undefined);await assert.rejects(saveBudgetPrefs(r,{mainAccountId:'missing'}));
 const data=await r.loadAll(),groups=groupedCategories(data,['courses','Restaurant spécial']);
 assert.ok(groups.find(g=>g.name==='Vie quotidienne').values.includes('courses'));assert.ok(!groups.flatMap(g=>g.values).includes('Courses'));assert.deepEqual(groups.find(g=>g.name==='Personnalisées').values,['Restaurant spécial']);
 assert.ok(groupedCategories(data,[],'energie').flatMap(g=>g.values).includes('Énergie'));
 const icons=groupedPocketIcons().flatMap(g=>g.icons);assert.equal(icons.length,Object.keys(symbols).length);assert.equal(new Set(icons).size,icons.length);assert.ok(groupedPocketIcons('energie').flatMap(g=>g.icons).includes('plug'));
});
