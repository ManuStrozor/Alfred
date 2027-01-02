import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {stableUi,validUiProfile,routeScope} from '../src/design/uiProfile.ts';
import {budgetPrefs,saveBudgetPrefs,pocketRulePreferences,dailyBudget} from '../src/data/dailyBudget.ts';
import {LiveRepository} from '../src/data/liveBank.ts';
import {createTestAccount,monthlyBudgetPortfolio} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {budgetDistribution} from '../src/data/budgetDistribution.ts';
import {portfolioOutlook} from '../src/data/parity.ts';
import {maskMoneyText} from '../src/design/privacy.ts';
const day='2026-12-28';
const form={id:'internet',name:'Internet',budget:3000,frequency:'monthly',words:[]};
async function setup(){const db=new DatabaseSync(':memory:'),r=new LiveRepository({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});await r.enableLive();return {db,r};}
test('legacy UI migration retains only fixed presentation options',()=>{
 const old=budgetPrefs('{"lightTheme":true,"hideAmounts":true,"hideNavLabels":true,"transLimit":2,"dailyGoalEuros":17}');
 const initial=stableUi(old);assert.equal(initial.theme,'light');assert.equal(initial.recent,2);assert.equal(initial.hideAmounts,true);assert.equal(initial.hideNavLabels,true);
 const legacy={...initial,preset:'custom',start:'operations',nav:['home','operations'],blocks:[{id:'budget',visible:false}],recent:10,reduceMotion:true};
 const current=stableUi({uiProfile:legacy});assert.deepEqual(current,{...initial,recent:10,reduceMotion:true});assert.ok(validUiProfile(current));
 assert.equal(budgetPrefs(JSON.stringify({uiProfile:{...initial,version:99}})).uiProfile,undefined);
});
test('contextual link wins; all, shared and main remain distinct',()=>{
 assert.equal(routeScope('A','B'),'B');assert.equal(routeScope('A',null),null);
 assert.equal(routeScope('A'),'A');assert.equal(routeScope(null),null);assert.equal(routeScope(undefined),undefined);
});
test('SQLite preference save, compact display settings preserve actual monetary values, budget scopes, rules and unknown keys',async()=>{
 const {db,r}=await setup();try{
 const a=await createTestAccount(r,'A',100000,day),b=await createTestAccount(r,'B',30000,day);
 await r.setSalary({accountId:a,monthlyCents:100000});
 await r.setPreferencesJson(JSON.stringify({unknownFuture:{x:1},dailyGoalEuros:10,paydaySchedule:{accountId:a,dayOfMonth:25},mainAccountId:b,hiddenAccountIds:[b],pocketRules:{internet:'Besoins'}}));
 await saveEnvelope(r,a,form,day,true);
 const initialData=await r.loadAll(),raw=JSON.parse(await r.getPreferencesJson());
 const figures=async()=>{const d=await r.loadAll(),p=budgetPrefs(await r.getPreferencesJson());return [monthlyBudgetPortfolio(d,day),budgetDistribution(d,day,p.pocketRules,p.operationRules,p.paydaySchedule),dailyBudget(d,a,day,p.dailyGoalEuros*100,p.paydaySchedule),portfolioOutlook(d,day,p.forecastHorizonMonths,p.paydaySchedule)]};
 const before=await figures();
 for(const profile of [stableUi({}),{...stableUi({}),theme:'system',recent:10,hideAmounts:true},{...stableUi({}),reduceMotion:true}]){
 await saveBudgetPrefs(r,{uiProfile:profile});assert.deepEqual(stableUi(budgetPrefs(await r.getPreferencesJson())),profile);assert.deepEqual(await r.loadAll(),initialData);assert.deepEqual(await figures(),before);
 const persisted=JSON.parse(await r.getPreferencesJson());delete persisted.uiProfile;assert.deepEqual(persisted,raw);}
 await assert.rejects(saveBudgetPrefs(r,{uiProfile:{...stableUi({}),recent:99}}));
 }finally{db.close()}
});
test('rule and pocket creation share SQLite transaction; failed preference write rolls back pocket',async()=>{
 const {db,r}=await setup();try{const a=await createTestAccount(r,'A',100000,day);
 await r.setPreferencesJson('{"dailyGoalEuros":10,"unknown":true}');
 const json=pocketRulePreferences(await r.getPreferencesJson(),form.id,'Envies');
 await saveEnvelope(r,a,form,day,true,json);assert.equal(budgetPrefs(await r.getPreferencesJson()).pocketRules.internet,'Envies');assert.equal(JSON.parse(await r.getPreferencesJson()).unknown,true);
 const form2={...form,id:'other'};
 const json2=pocketRulePreferences(await r.getPreferencesJson(),form2.id,'Besoins');
 db.exec("CREATE TRIGGER reject_pref BEFORE UPDATE ON app_preferences BEGIN SELECT RAISE(ABORT,'test rollback'); END");
 await assert.rejects(saveEnvelope(r,a,form2,day,true,json2));assert.equal((await r.loadAll()).pockets.some(p=>p.id==='other'),false);
 assert.equal(budgetPrefs(await r.getPreferencesJson()).pocketRules.other,undefined);
 }finally{db.close()}
});
test('active entry retains bank panel mounted, alerts, scoped links, visible menu and privacy charts',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),j=read('JalonDeux.tsx');
 assert.match(read('jalon2.js'),/JalonDeux/);
 for(const expected of ["navigate('operations',id)","<BankReviewNotice data={shared.data} scope={id}","<AccountCard title=\"Classement automatique\"", "<AccountCard title=\"Déplacements internes\"", "onReturn={()=>navigate('accounts')}","display:section==='accounts'?'flex':'none'","const navigation=tabs;","prefs.hideAmounts?maskMoneyText(lastError):lastError","<Progress amount={x.cents}","<DisplaySettings","pocketRulePreferences(await r.getPreferencesJson()"])assert.ok(j.includes(expected),expected);
 assert.doesNotMatch(j,/<PersonalizePanel|Personnaliser|\['home','Budget','wallet'\]/);
 assert.equal(maskMoneyText('Erreur : 123,45 EUR / −123,45 €'),'Erreur : ••• € / ••• €');
 assert.match(j,/Compte de paie/);assert.match(j,/homeMetrics\(data,day,budgetIds,prefs,projection\)/);assert.match(read('src/design/presentationProjection.ts'),/accountDailyBudget\(data,id,day/);assert.match(j,/row.account.name\+\(scope.name/);assert.doesNotMatch(j,/>Météo · \{row.account.name\}</);assert.match(j,/Consulter la dernière erreur/);
});
