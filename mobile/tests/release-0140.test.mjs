import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCarouselSync,frameAt,framePosition} from '../src/design/carouselSync.ts';
import {stableUi,validUiProfile} from '../src/design/uiProfile.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('pagination synchronisée par identifiant : déplacement, inversion et arrêt',()=>{
 const bus=createCarouselSync(),a={},b={},c={},B=[],C=[];
 const unsubscribe=bus.subscribe(b,f=>B.push(f));bus.subscribe(c,f=>C.push(f));
 bus.claim(a);bus.emit(a,frameAt(['a','b','c'],.25));assert.equal(framePosition(['a','b','c'],B[0]),.25);
 bus.emit(a,frameAt(['a','b','c'],.9));bus.emit(a,frameAt(['a','b','c'],.4));assert.equal(framePosition(['a','b','c'],B.at(-1)),.4);
 bus.emit(a,frameAt(['a','b','c'],1,true));assert.equal(B.at(-1).settled,true);
 bus.emit(a,frameAt(['a','b','c'],2));assert.equal(B.length,4);
 bus.claim(b);bus.emit(b,frameAt(['a','b','c'],1.6));assert.equal(C.length,5);
 assert.equal(framePosition(['a','c'],C.at(-1)),1);
 assert.equal(framePosition(['x'],C.at(-1)),null);unsubscribe();bus.emit(b,frameAt(['a','b','c'],2,true));assert.equal(B.length,4);
});
test('les anciennes préférences ne changent pas, ombre opt-in',()=>{
 const old=stableUi({});assert.equal(!!old.cardShadows,false);
 assert.equal(validUiProfile({...old,cardShadows:true}),true);
 assert.equal(stableUi({uiProfile:{...old,cardShadows:true}}).cardShadows,true);
 assert.equal(validUiProfile({...old,cardShadows:'yes'}),false);
});
test('écrans et banque emploient les composants communs et la sélection partagée',()=>{
 const screen=read('JalonDeux.tsx'),bank=read('LiveBankPanel.tsx'),component=read('src/design/components.tsx'),pager=read('src/design/AccountCarousel.tsx');
 assert.match(component,/export function Card\(/);assert.match(component,/cardSurface,cardShadows/);
 assert.match(screen,/<AccountCard title="Transactions récentes" rows=\{visibleBudgetRows\} selected=\{homeScope\} sync=\{pageSync\}/);
 assert.match(screen,/recentPresentation\(projection,budgetIds\)/);assert.match(screen,/recentByAccount.get\(id\)/);assert.match(screen,/navigate\('operations',id\)/);
 assert.match(screen,/<PaginatedCard title="Synthèse du cycle"/);assert.match(screen,/<AccountCard title="Prévisionnel/);
 assert.match(screen,/<AccountCard title="Classement automatique"/);assert.match(screen,/<AccountCard title="Déplacements internes"/);assert.match(screen,/MatchingPage \{\.\.\.props\} part=\{panel\}/);
 assert.match(screen,/const pageSync=useMemo\(\(\)=>createCarouselSync\(\),\[section\]\)/);
 assert.match(pager,/sync\?\.subscribe/);assert.match(pager,/framePosition/);assert.match(pager,/sync\?\.claim\(owner\)/);
 assert.match(bank,/<Card title="Connexions bancaires">/);assert.match(bank,/<Button key=\{name\}/);
 assert.match(screen,/<PageTopBar title=\{section==='home'\?monthLabel:currentTitle\}/);assert.doesNotMatch(screen,/label="‹ Retour"/);
 assert.doesNotMatch(screen,/<SwipeRow/);assert.match(read("src/design/DisplaySettingsPanel.tsx"),/label="Ombres des cartes"/);
});
