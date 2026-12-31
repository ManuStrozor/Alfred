import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,existsSync} from 'node:fs';
import {LiveRepository} from '../src/data/liveBank.ts';
import {pendingDisplay,pendingTransaction,effectivePending,operationData,budgetTransactions} from '../src/data/bankPending.ts';
import {matcherFrom,isMatchable,matchingCandidates,suggestedMatches,groupedCategories} from '../src/data/operationMatching.ts';
import {customCandidates} from '../src/data/customMovementRules.ts';
import {budgetPrefs,saveBudgetPrefs} from '../src/data/dailyBudget.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {reservationView} from '../src/data/reservation.ts';
import {linkedForecastTransactions,stopCashflow,saveCashflow,eraseCashflow} from '../src/data/parity.ts';
import {refreshLocalBudget} from '../src/data/localRefresh.ts';
const day='2026-12-25',key='A'.repeat(43),accountId='eb:'+key,ref='B'.repeat(43);
const row={reference:ref,date:day,label:'Marchand test',cents:-1000,metadata:{type:'VIR'}};
const at=n=>day+'T'+String(n).padStart(2,'0')+':00:00Z';
const read=(rows,n)=>({status:'complete',rows,observedAt:at(n)});
const statement=(rows,n=10,entries=[],balance=99000)=>({key,currency:'EUR',institution:'Fictif',accountName:'Test',from:'2026-12-01',asOf:day,balance,entries,balanceType:'ITAV',balanceKind:'available',observedAt:at(n),metadataVersion:1,pendingRead:read(rows,n)});
async function setup(){const db=new DatabaseSync(':memory:'),io={execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}},r=new LiveRepository(io);await r.enableLive();return {db,r};}
test('PDNG = choix dans classement, récurrences, aperçu et action immédiate ; promotion fiable conserve le classement et le solde',async()=>{
 const {db,r}=await setup();try{
 await r.importStatement(statement([row,{...row,reference:'C'.repeat(43),date:'2026-12-24'}],10,[],98000));
 await saveEnvelope(r,accountId,{id:'p',name:'Pochette',budget:20000,frequency:'once',words:[]},day,true);
 let d=await r.loadAll(),ctx=operationData(d,day),sample=ctx.transactions.find(t=>t.amountCents===-1000&&t.date===day);
 assert.equal(sample.status,'pending');assert.ok(isMatchable(ctx,sample));assert.equal(suggestedMatches(ctx,[])[0].count,2);
 const rule=matcherFrom(ctx,sample,'m1',day,'p','Besoins','Catégorie provisoire');assert.equal(rule.criterion,'label');
 assert.equal(matchingCandidates(ctx,sample,[rule],true).length,1);
 await r.saveOperationMatcher(rule,day,true);
 d=await r.loadAll();let p=pendingDisplay(d).find(x=>x.reference===ref);
 assert.equal(p.classified.categoryId,'Catégorie provisoire');assert.equal(p.classified.pocketAssignments[0].pocketId,'p');
 assert.ok(groupedCategories(operationData(d,day)).some(g=>g.values.includes('Catégorie provisoire')));
 assert.equal(d.transactions.length,0);assert.equal(reservationView(d,accountId,day).totalReservedCents,19000);
 await r.importStatement(statement([] ,11,[{id:ref,date:day,label:'Libellé final',cents:-1000}],99000));
 d=await r.loadAll();assert.equal(d.transactions.length,1);assert.equal(d.transactions[0].categoryId,'Catégorie provisoire');assert.equal(d.transactions[0].pocketAssignments[0].amountCents,1000);assert.equal(pendingDisplay(d).length,0);
 assert.equal(budgetTransactions(d,day).length,1);assert.equal(reservationView(d,accountId,day).unallocatedCents,80000);assert.equal(budgetPrefs(await r.getPreferencesJson()).operationRules[d.transactions[0].id],'Besoins');
 }finally{db.close()}
});
test('exclusion PDNG : nouveau filtre confirmé prévaut sur réintégration ancienne ; aperçu atomique, révocable et conservé au BOOK sans métadonnées',async()=>{
 const {db,r}=await setup();try{
 await r.importStatement(statement([row]));
 let d=await r.loadAll(),p=pendingDisplay(d)[0];
 await r.editPendingOperation(p,{decision:'exclude'});await r.editPendingOperation(pendingDisplay(await r.loadAll())[0],{decision:'include'});
 d=await r.loadAll();let rule={id:'f1',accountId,field:'type',operator:'exact',value:'VIR',direction:'out'};
 const ids=customCandidates(operationData(d,day),rule).map(t=>t.id);assert.deepEqual(ids,[p.id]);
 await assert.rejects(r.addCustomMovementRule(rule,[],day),/aperçu/);assert.equal((await r.loadAll()).customMovementRules?.length??0,0);
 await r.addCustomMovementRule(rule,ids,day);d=await r.loadAll();assert.equal(pendingDisplay(d)[0].ignored,true);assert.equal(budgetTransactions(d,day).length,0);assert.equal(reservationView(d,accountId,day).real,99000);
 await r.removeCustomMovementRule(rule.id);d=await r.loadAll();assert.equal(pendingDisplay(d)[0].ignored,false);
 await r.editPendingOperation(pendingDisplay(d)[0],{decision:'include'});rule={...rule,id:'f2'};d=await r.loadAll();await r.addCustomMovementRule(rule,customCandidates(operationData(d,day),rule).map(t=>t.id),day);
 await r.importStatement(statement([],11,[{id:ref,date:day,label:'Comptabilisé sans critère',cents:-1000}],99000));
 d=await r.loadAll();assert.equal(d.transactions.length,0);assert.equal(d.bankInternalMovements.length,1);assert.equal(pendingDisplay(d).length,0);
 await r.removeCustomMovementRule(rule.id);d=await r.loadAll();assert.equal(d.transactions.length,1);assert.equal(d.bankInternalMovements?.length??0,0);
 }finally{db.close()}
});
test('classement ambigu d’une PDNG à vérifier, pas de rapprochement bancaire inventé',async()=>{
 const {db,r}=await setup();try{
 await r.importStatement(statement([row]));
 let d=await r.loadAll(),ctx=operationData(d,day),t=ctx.transactions[0];
 const a=matcherFrom(ctx,t,'a',day,null,'Envies','A'),b=matcherFrom(ctx,t,'b',day,null,'Besoins','B');
 await saveBudgetPrefs(r,{operationMatchers:[a,b]});
 d=await r.loadAll();let p=pendingDisplay(d)[0];assert.ok(p.matchingReview);assert.equal(p.classified.categoryId,undefined);
 await r.resolveOperationMatching(p.id,'b',day);p=pendingDisplay(await r.loadAll())[0];assert.equal(p.matchingReview,false);assert.equal(p.classified.categoryId,'B');assert.equal(p.budgetRule,'Besoins');
 await r.importStatement(statement([],11,[{id:ref,date:day,label:'Marchand test',cents:-1000}]));
 d=await r.loadAll();assert.equal(d.transactions[0].categoryId,'B');
 }finally{db.close()}
});
test('choix « ne pas classer l’exemple » conserve le classement actuel d’une PDNG',async()=>{
 const {db,r}=await setup();try{
 await r.importStatement(statement([row]));
 let d=await r.loadAll(),ctx=operationData(d,day),t=ctx.transactions[0];
 const rule=matcherFrom(ctx,t,'a',day,null,'Envies','Nouveau classement');
 await r.saveOperationMatcher(rule,day,false);
 d=await r.loadAll();assert.equal(pendingDisplay(d)[0].classified.categoryId,undefined);
 await r.importStatement(statement([],11,[{id:ref,date:day,label:row.label,cents:-1000}]));
 assert.equal((await r.loadAll()).transactions[0].categoryId,undefined);
 }finally{db.close()}
});
test('prévision rapprochement PDNG protégé contre édition/suppression et arrêt après échéance liée',async()=>{
 const {db,r}=await setup();try{
 await r.importStatement(statement([row]));
 const f={id:'flow-x',accountId,label:'Récurrence',kind:'expense',amountCents:-1000,startDate:'2026-12-01',intervalMonths:1};
 await saveCashflow(r,f);let d=await r.loadAll(),p=pendingDisplay(d)[0];
 await r.editPendingOperation(p,{forecast:{id:'flow-x@2027-01-01',amount:-1000}});
 d=await r.loadAll();assert.equal(linkedForecastTransactions(d,f.id).length,1);
 await assert.rejects(saveCashflow(r,{...f,label:'Autre'},true));await assert.rejects(eraseCashflow(r,f.id));
 await stopCashflow(r,f.id,day);assert.equal((await r.loadAll()).recurring.find(x=>x.id===f.id).endDate,'2027-01-01');
 await r.importStatement(statement([],11,[],100000));assert.equal(linkedForecastTransactions(await r.loadAll(),f.id).length,0);
 }finally{db.close()}
});
test('actualisation ne lit plus les copies historiques : une copie illisible ne bloque pas le budget',async()=>{
 const v=await refreshLocalBudget({refreshCalendar:async()=>{},loadAll:async()=>({}),getPreferencesJson:async()=>null,listTestCopies:async()=>{throw Error('copie ancienne')}},day);assert.equal(v.day,day);assert.equal('copies' in v,false);
});
test('surface native entière et sortie sans reset intermédiaire ; accueil fixe et chemins PDNG actifs',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),java=read('native/pull/AlfredSheetManager.java'),src=read('JalonDeux.tsx');
 const code=java.slice(java.indexOf('private void settle'),java.indexOf('private void freeVelocity'));
 assert.match(code,/animate\(\)\.translationY\(0\)/);assert.match(code,/setTranslationY\(Math.max\(0,distance\)\)/);assert.doesNotMatch(code,/getChildAt|child\.setTranslationY/);
 assert.match(java,/if\(armed\)\{waiting=true;if\(!emit\(\)\)/);assert.match(read('src/design/AlertPanel.tsx'),/if\(e.nativeEvent.epoch===nativeEpoch.current&&latest.current.isTop\(\)\)finish\(\)/);
 assert.match(src,/operationData\(data,day\)/);assert.match(src,/linkedForecastTransactions\(data,f.id\)/);assert.match(src,/effectiveReal=\{active.view.effectiveReal\}/);
 assert.doesNotMatch(src,/profile\.blocks|profile\.density|MarkMovementButton|hiddenReferences|section==='analysis'/);
 assert.equal((src.match(/<BudgetDonut /g)||[]).length,1);assert.equal(existsSync(new URL('../app/taches.tsx',import.meta.url)),false);
 const pkg=JSON.parse(read('package.json'));for(const dep of ['expo-router','@react-navigation/bottom-tabs','react-native-screens','react-dom'])assert.equal(pkg.dependencies[dep],undefined);
 // A formerly unused dependency is now intentionally used by the title backdrop.
 assert.ok(pkg.dependencies['expo-blur']);assert.match(read('src/design/PageTopBar.tsx'),/import \{BlurView\} from 'expo-blur'/);
 assert.equal(JSON.parse(read('app.json')).expo.android.package,'fr.manu.alfred.banque');
});
