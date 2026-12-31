import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ringSegments} from '../src/design/chartRing.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Accueil sans titre, mois du cycle dans la carte et autres pages avec titre seulement',()=>{
 const src=read('JalonDeux.tsx'),home=src.slice(src.indexOf('function BudgetDonut(props'),src.indexOf('function DailyBudgetCard'));
 assert.doesNotMatch(src,/>ALFRED<|section==='home'&&<View style=\{s.header\}/);
 assert.match(src,/section!=='home'&&<PageHeader/);
 assert.match(home,/<Card onLayout/);assert.match(home,/<CardTitle>\{monthLabel\}/);
 assert.match(src,/budgetMonthLabel\(day,dailyRow\?metrics.get\(dailyRow.account.id\)\?\.payday\?\?null:null\)/);
 assert.equal((src.match(/<BudgetDonut /g)||[]).length,1);
});

test('anneau du compte, total portefeuille distinct, détails et météo sans changer les chiffres',()=>{
 const src=read('JalonDeux.tsx'),home=src.slice(src.indexOf('function BudgetDonut(props'),src.indexOf('function DailyBudgetCard')),page=src.slice(src.indexOf('function BudgetDonutPage'),src.indexOf('function BudgetDonut(props'));
 assert.match(home,/budgetRows.length!==1/);assert.match(home,/Budget disponible · Tous les comptes/);
 for(const figure of ['available','real','reserved'])assert.ok(home.includes('portfolio.'+figure));
 assert.match(page,/amount=\{level\?\.amount\?\?v.remaining\}/);assert.match(page,/label=\{level\?\.label\?\?"Reste disponible"\}/);assert.match(page,/Sur ce compte/);
 assert.match(page,/<ChartRing slices=\{segments\}/);assert.match(page,/Reste de ce compte/);assert.match(page,/\{weather\}/);
 assert.doesNotMatch(page,/hideAmounts|Montants masqués/);assert.ok(page.indexOf('{weather}')<page.indexOf('<ChartRing'));
 assert.match(src,/dailyRow=budgetRows.find\(x=>x.account.id===data\?\.salary\?\.accountId\)\?\?budgetRows\[0\]/);
 assert.match(read('src/design/presentationProjection.ts'),/accountDailyBudget\(data,id,day/);assert.match(src,/homeMetrics\(data,day/);assert.match(src,/isPay&&/);
 const carousel=read("src/design/AccountCarousel.tsx");assert.match(carousel,/accessibilityLabel="Compte précédent"/);assert.match(carousel,/accessibilityLabel="Compte suivant"/);assert.match(carousel,/paginationWidth\(scopes.length\)/);assert.match(carousel,/horizontal pagingEnabled/);
 const arcs=ringSegments([{id:'a',amount:2,color:'red'},{id:'b',amount:98,color:'blue'}],100,87,9,5);
 assert.equal(arcs.reduce((n,r)=>n+r.amount,0),100);assert.ok(arcs.every(a=>a.length+a.width<=a.span+1e-8));
});

test('Les actions d’origine et la limite de récentes sont conservées sous la présentation compacte',()=>{
 const src=read('JalonDeux.tsx');assert.match(src,/<Card title="Mes comptes"/);assert.match(src,/<AccountCard title="Transactions récentes"/);
 assert.match(src,/pocketSubtitle\(x.view.pockets\)/);assert.match(src,/prefs.transLimit\?\?5/);assert.match(src,/<Link label="Tout afficher" run=\{\(\)=>navigate\('operations',id\)\}/);
 assert.match(src,/<View style=\{s.homeRowIcon\}/);assert.match(src,/markCustomMovement\(tx.id,!ignored\)/);
 assert.match(src,/prefs.hideNavLabels/);
 const app=JSON.parse(read('app.json'));assert.equal(app.expo.version,'0.15.0');assert.equal(app.expo.android.versionCode,76);
});
