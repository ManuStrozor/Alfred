import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ringSegments} from '../src/design/chartRing.ts';
import {civilMonthGrid,dateAllowed,canMoveMonth,dateText,monthText} from '../src/design/dateSelectors.ts';
import {imeOverlap} from '../src/design/keyboardInset.ts';
import {importantAlert,toastTimeout} from '../src/design/interaction.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('arrondi de chaque arc contenu dans sa part, y compris petite part et cercle entier',()=>{
 const rows=ringSegments([{id:'a',amount:1,color:'red'},{id:'b',amount:499,color:'blue'},{id:'c',amount:500,color:'green'}],1000);
 assert.equal(rows.length,3);assert.equal(rows.reduce((n,r)=>n+r.amount,0),1000);
 for(const a of rows){assert.ok(a.length>0&&a.width>0);assert.ok(a.length+a.width<=a.span+1e-8);assert.ok(a.offset<0);}
 assert.ok(rows[0].width<11);assert.ok(Math.abs(rows[2].start+rows[2].span-rows[2].circumference)<1e-8);
 assert.equal(ringSegments([{id:'a',amount:1,color:'red'}],1)[0].full,true);assert.deepEqual(ringSegments([],0),[]);
});
test('calendrier civil : lundi, leap year, limites de plage et navigation annuelle',()=>{
 const leap=civilMonthGrid('2028-02'),ordinary=civilMonthGrid('2027-02');
 assert.equal(leap.filter(Boolean).length,29);assert.equal(ordinary.filter(Boolean).length,28);
 assert.equal(ordinary[0],'2027-02-01');assert.equal(leap[0],null);assert.ok(leap.includes('2028-02-29'));
 assert.equal(dateAllowed('2027-02-29'),false);assert.equal(dateAllowed('2028-02-29','2028-02-01','2028-02-29'),true);
 assert.equal(dateAllowed('2028-02-29','2028-03-01'),false);
 assert.equal(canMoveMonth('2026-12',1,undefined,'2027-01-01'),true);assert.equal(canMoveMonth('2027-01',1,undefined,'2027-01-01'),false);
 assert.equal(dateText('2028-02-29'),'29/02/2028');assert.equal(monthText('2027-01'),'Janvier 2027');
});
test('Budget visuel : total portefeuille et données du compte distincts, pas de calcul nouveau',()=>{
 const src=read('JalonDeux.tsx'),home=src.slice(src.indexOf('function BudgetDonut(props'),src.indexOf('function DailyBudgetCard'));
 assert.match(home,/portfolio.available/);assert.match(home,/portfolio.real/);assert.match(home,/portfolio.reserved/);assert.match(src,/<BudgetDonut data=\{data\}/);assert.equal((src.match(/<BudgetDonut /g)||[]).length,1);
 assert.match(src,/accountDistributions\(data,day,prefs,projection\)/);assert.match(read('src/design/presentationProjection.ts'),/budgetDistribution\(data,day,prefs.pocketRules,prefs.operationRules,prefs.paydaySchedule,id,projection\)/);assert.match(src,/<ChartRing slices=\{segments\}/);assert.match(read('src/design/Charts.tsx'),/strokeLinecap="round"/);assert.match(read('src/design/Charts.tsx'),/maxWidth:300,aspectRatio:1/);assert.doesNotMatch(src,/Montants masqués/);
});
test('pas de double hauteur après resize Android, compensation edge-to-edge seulement',()=>{
 assert.equal(imeOverlap(24,480,504),0);assert.equal(imeOverlap(24,800,540),284);assert.equal(imeOverlap(24,800,900),0);assert.equal(imeOverlap(24,800,0),800);
});
test('alertes contextuelles, erreurs importantes persistantes, clavier et sélecteurs dans l’entrée active',()=>{
 const app=JSON.parse(read('app.json')),src=read('JalonDeux.tsx'),bank=read('LiveBankPanel.tsx'),panel=read('src/design/AlertPanel.tsx');
 assert.equal(app.expo.android.softwareKeyboardLayoutMode,'resize');assert.match(read('plugins/withTransparentBars.js'),/SOFT_INPUT_ADJUST_RESIZE/);
 assert.match(src,/<KeyboardScroll ref=\{scroll\}/);assert.match(panel,/<KeyboardScroll viewportManaged[^>]+keyboardShouldPersistTaps/);assert.match(read('src/design/KeyboardScroll.tsx'),/focused.measureInWindow[\s\S]*revealScrollOffset[\s\S]*scrollTo/);assert.match(read('src/design/nativeTheme.tsx'),/reveal\(e.nativeEvent.target\)/);
 assert.match(src,/<AlfredMessageHost feedback=/);assert.match(panel,/navigationBarTranslucent/);assert.match(panel,/position:'absolute'/);assert.match(panel,/Fermer le message/);
 assert.equal(toastTimeout('notice'),3500);assert.equal(toastTimeout('error',importantAlert('Service indisponible')),null);assert.equal(toastTimeout('error'),7000);
 assert.doesNotMatch(src,/<Field label="[^"]*AAAA-MM-JJ/);assert.match(src,/mode="annual"/);assert.match(src,/mode="day"/);assert.match(src,/mode="month"/);assert.match(bank,/<DateSelector label="Date de début"/);assert.match(bank,/<DateSelector label="Date de fin"/);
});
