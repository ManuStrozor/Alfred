import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {carouselHeight,alignedPage,pageIndex} from '../src/design/carouselGeometry.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('carrousel long → vide → long : aucune hauteur réduite avant la fin du geste',()=>{
 const ids=['long','empty'],h={long:1050,empty:180,removed:9999};
 assert.equal(carouselHeight(ids,h,'long',false),1050);
 for(const offset of [2,99,150,299]){const i=pageIndex(offset,300,2);assert.equal(carouselHeight(ids,h,ids[i],true),1050);}
 assert.equal(alignedPage(160,300,2),null);assert.equal(alignedPage(299.8,300,2),1);
 assert.equal(carouselHeight(ids,h,'empty',false),180);
 assert.equal(carouselHeight(ids,h,'empty',true),1050);
 assert.equal(alignedPage(0,300,2),0);assert.equal(carouselHeight(ids,h,'long',false),1050);
});
test('mesures évolutives, compte retiré ou nouvel écran : aucun ancien montant de hauteur',()=>{
 assert.equal(carouselHeight(['a','b'],{a:220,b:480},'b',false),480);
 assert.equal(carouselHeight(['a','b'],{a:220,b:700},'a',true),700);
 assert.equal(carouselHeight(['a'],{a:220,b:700},'a',true),220);
 assert.equal(carouselHeight(['new'],{},'new',true),undefined);
 assert.equal(carouselHeight(['a','b'],{a:220,b:0},'b',false),220);
 assert.equal(alignedPage(0,0,2),null);
});
test('la fenêtre animée masque seulement au repos ; glissement et flèches partagent le règlement',()=>{
 const c=read('src/design/AccountCarousel.tsx');
 assert.match(c,/onScrollBeginDrag=.*begin\(\)/);
 assert.match(c,/onScrollEndDrag=.*awaitStop\(\)/);
 assert.match(c,/onMomentumScrollEnd=.*settle\(x\)/);
 assert.match(c,/adjust\(options.current.maxHeight,false\)/);
 assert.match(c,/adjust\(carouselHeight\(o.ids,o.heights,id,false\),true\)/);
 assert.match(c,/useNativeDriver:false,isInteraction:false/);
 assert.match(c,/options.current.reduceMotion/);
 assert.match(c,/minHeight:maxHeight/);
 assert.match(c,/clearTimeout\(timer.current\)/);
 assert.match(c,/target.current\?\?page/);
});
test('décor de chaque compte attaché à son contenu, non interactif, image sans déformation',()=>{
 const j=read('JalonDeux.tsx'),c=read('src/design/AccountCarousel.tsx'),b=read('src/design/BudgetIndicators.tsx');
 assert.match(j,/renderBackground=\{id=><BudgetAtmosphere/);
 assert.doesNotMatch(j,/homeComfort|setComfortScope/);
 assert.match(c,/renderBackground\?\.\(account.id\)/);
 assert.match(b,/resizeMode="contain"/);
 assert.match(b,/aspectRatio:480\/380/);
 assert.doesNotMatch(b,/resizeMode="stretch"/);
 assert.match(b,/if\(!comfort\|\|hideAmounts\)return null/);
});
test('pochettes : séparateur seulement après une ligne ou avant ajout non vide ; titres centrés sans crayon',()=>{
 const j=read('JalonDeux.tsx'),list=j.slice(j.indexOf('function PocketList'),j.indexOf('function Expense(')),sheet=read('src/design/AlertPanel.tsx');
 assert.match(list,/row.view.pockets.map\(\(p,i\)/);
 assert.match(list,/i===0&&\{borderTopWidth:0,paddingTop:0\}/);
 assert.match(list,/!!row.view.pockets.length&&<View style=\{\{height:StyleSheet.hairlineWidth/);
 assert.ok(list.indexOf('height:StyleSheet.hairlineWidth')<list.indexOf('＋ Ajouter'));
 assert.match(sheet,/editableTitle.set[^\n]*textAlign:'center'/);
 assert.doesNotMatch(sheet,/Modifier le nom|✎/);
});
test('appui récent ou relevé : un seul panneau nommé, actions internes sans swipe, métiers conservés',()=>{
 const j=read('JalonDeux.tsx'),rows=j.slice(j.indexOf('function OperationRows'),j.indexOf('function History(props')),panel=j.slice(j.indexOf('function HistoryRow'),j.indexOf('function SalaryCredit'));
 assert.match(rows,/onPress=\{\(\)=>setEditing\(t.id\)\}/);
 assert.doesNotMatch(rows,/SwipeRow|salaryEditor|chooseRemove/);
 assert.match(rows,/<HistoryRow/);
 assert.match(panel,/<FormPanel title=\{tx.label\|\|'Sans libellé'\}/);
 assert.doesNotMatch(panel,/<View style=\{s.card\}>|Modifier l’opération/);
 assert.match(panel,/pending\?r.editPendingOperation/);
 assert.match(panel,/markCustomMovement\(tx.id,!ignored\)/);
 assert.match(panel,/salaryEligible=!pending&&!ignored/);
 assert.match(panel,/salaryEligible&&<SalaryCredit/);
 assert.match(panel,/ManualEdit/);
 assert.match(panel,/confirmAction/);
 assert.match(j,/color:prefs.lightTheme\?'#0f172a':'#ffffff'[^\n]*>Tout afficher<\/Text>/);
});
