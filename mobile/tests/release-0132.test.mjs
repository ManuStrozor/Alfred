import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {budgetPrefs,saveBudgetPrefs} from '../src/data/dailyBudget.ts';
import {stableUi} from '../src/design/uiProfile.ts';
import {hasBankReviewWarning} from '../src/design/operationList.ts';

test('simple display preferences survive old profiles, saving and reading, without reviving advanced layout',async()=>{
 const legacy=stableUi(budgetPrefs('{"hideNavLabels":true,"transLimit":2}'));
 assert.equal(legacy.hideNavLabels,true);assert.equal(legacy.recent,2);
 const previous={version:1,hideNavLabels:true,recent:8,theme:'system',hideAmounts:true,reduceMotion:true,preset:'analytic',nav:['home','operations']};
 const r=new MemoryAlfredRepository();
 await r.setPreferencesJson(JSON.stringify({uiProfile:previous,dailyGoalEuros:18,unknown:{x:1}}));
 let p=stableUi(budgetPrefs(await r.getPreferencesJson()));
 assert.equal(p.hideNavLabels,true);assert.equal(p.recent,8);assert.equal(p.theme,'system');assert.equal(p.hideAmounts,true);
 assert.equal('nav' in p,false);assert.equal('blocks' in p,false);assert.equal(p.reduceMotion,true);
 await saveBudgetPrefs(r,{uiProfile:{...p,hideNavLabels:false,recent:10}});
 p=stableUi(budgetPrefs(await r.getPreferencesJson()));
 assert.equal(p.hideNavLabels,false);assert.equal(p.recent,10);assert.equal(p.theme,'system');assert.equal(p.hideAmounts,true);
 await saveBudgetPrefs(r,{uiProfile:{...p,theme:'light'}});
 p=stableUi(budgetPrefs(await r.getPreferencesJson()));
 assert.equal(p.recent,10);assert.equal(p.hideNavLabels,false);assert.equal(budgetPrefs(await r.getPreferencesJson()).dailyGoalEuros,18);
 assert.deepEqual(JSON.parse(await r.getPreferencesJson()).unknown,{x:1});
 assert.equal(stableUi(budgetPrefs(null)).hideNavLabels,false);assert.equal(stableUi(budgetPrefs(null)).recent,5);
});

test('scoped operation warning exists only when a withheld observation needs attention',()=>{
 const data={A:{withheld:2},B:{withheld:0}};
 assert.equal(hasBankReviewWarning(undefined,null),false);assert.equal(hasBankReviewWarning({},null),false);
 assert.equal(hasBankReviewWarning(data,null),true);assert.equal(hasBankReviewWarning(data,'A'),true);assert.equal(hasBankReviewWarning(data,'B'),false);assert.equal(hasBankReviewWarning(data,'C'),false);
});

test('active Android entry exposes label/count settings and never creates an empty observations card',()=>{
 const s=readFileSync(new URL('../JalonDeux.tsx',import.meta.url),'utf8');
 const settings=readFileSync(new URL('../src/design/DisplaySettingsPanel.tsx',import.meta.url),'utf8');assert.match(settings,/Masquer les libellés de navigation.*selected=\{draft.hideNavLabels\}/);
 assert.match(settings,/edit==='recent'.*selected=\{draft.recent===n\}.*set\(\{recent:n\}\)/);
 assert.match(s,/const navigation=tabs;/);assert.match(readFileSync(new URL('../src/design/NavigationTabs.tsx',import.meta.url),'utf8'),/!hideLabels&&<Text/);
 assert.match(s,/txs.slice\(0,prefs.transLimit\?\?5\)/);
 assert.match(s,/section==='operations'&&shared&&<AccountCard title="Relevé".*<BankReviewNotice data=\{shared.data\} scope=\{id\}/);
 assert.match(s,/!!\(pending.length\|\|gap\)&&<ListRow accessibilityRole="button"/);
 assert.doesNotMatch(s,/section==='operations'&&data&&<View style=\{s.card\}/);
 assert.match(s,/section==='operations'&&shared&&<AccountCard/);
});

test('selected bank always has its own confirmed disconnect, independently from advanced or expiry',()=>{
 const s=readFileSync(new URL('../LiveBankPanel.tsx',import.meta.url),'utf8');
 assert.match(s,/selected===b.institution&&<BottomSheet/);
 assert.match(s,/\{button\('Déconnecter',\(\)=>revoke\(b,false\),disabled\|\|!!pending\)\}/);
 assert.doesNotMatch(s,/advanced&&button\('Déconnecter'/);
 assert.match(s,/Les opérations importées et les autres banques sont conservées/);
 assert.match(s,/request\(pair,'revoke',\{institution:b.institution\}\)/);
});
