import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {maskMoneyText,displayMoneyText,monetaryInputPrivacy} from '../src/design/privacy.ts';
import {formatEUR} from '../src/domain/money.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('masquage des montants français signés et groupés sans altérer les autres données',()=>{
 const raw='Revolut 1185 · 30/12/2026 · 2 opérations · 21 % · Économe · Solde '+formatEUR(-123456)+' / Objectif 50 €/j · Prévision + 37,90 EUR';
 const expected='Revolut 1185 · 30/12/2026 · 2 opérations · 21 % · Économe · Solde ••• € / Objectif ••• €/j · Prévision ••• €';
 assert.equal(displayMoneyText(raw,false),raw);
 assert.equal(displayMoneyText(raw,true),expected);
 assert.equal(maskMoneyText(expected),expected);
 for(const n of [0,1,-1,999,-999,100000000,-100000000,Number.MAX_SAFE_INTEGER]){
  assert.equal(maskMoneyText(formatEUR(n)),'••• €');
 }
});
test('les quantités, dates, identifiants, taux et noms numériques ne sont jamais interprétés comme montants',()=>{
 const visible=['Compte EUR 1185 · 2026','Référence AB-123456 · 2026-12-30 EUR','1 sur 3 · 17 j restants','29/01/2027 · 31 = dernier jour du mois','Objectif quotidien · jour 5','Ratio : 90,5 % · 4,25 %','Android 0.13.19 · HTTP 422 · code 401','20 EURIBOR','Junior 2024 · 1-24','Taux annuel (%)','Montant (€)','Versement mensuel (€/jour)'];
 for(const text of visible)assert.equal(maskMoneyText(text),text,text);
 assert.equal(maskMoneyText('Budget 2 000,00 € 21 % · 17 j · 1 sur 2'),'Budget ••• € 21 % · 17 j · 1 sur 2');
 assert.equal(maskMoneyText('40,20 € · − 12,00 EUR · 5 euros · 8 €/sem.'),'••• € · ••• € · ••• € · ••• €/sem.');
 assert.equal(maskMoneyText('Solde 40 € · référence 26/12/2026 · 2 comptes'),'Solde ••• € · référence 26/12/2026 · 2 comptes');
});
test('une valeur de formulaire monétaire est masquée nativement sans remplacer le brouillon, pas un taux ou un jour',()=>{
 for(const hide of [false,true])for(const monetary of [false,true])for(const secret of [false,true]){
  const p=monetaryInputPrivacy(hide,monetary,secret);
  assert.equal(p.masked,hide&&monetary);
  assert.equal(p.secureTextEntry,secret||hide&&monetary);
 }
 const draft='23,75',onChangeText=value=>value;
 for(const hidden of [false,true]){
  const native={value:draft,onChangeText,...monetaryInputPrivacy(hidden,true)};
  assert.equal(native.value,'23,75');assert.equal(native.onChangeText('2,15'),'2,15');
 }
});
test('le rendu des graphiques et des indicateurs de confort et rythme reste indépendant de la confidentialité',()=>{
 const j=read('JalonDeux.tsx'),b=read('src/design/BudgetIndicators.tsx');
 const from=(start,end)=>j.slice(j.indexOf('function '+start),j.indexOf('function '+end));
 const pie=from('BudgetDonutPage','BudgetDonut(props');
 assert.match(pie,/<ChartRing slices=\{segments\}/);assert.match(pie,/visible.map\(x=>/);assert.match(pie,/\.percent\?\?0/);assert.match(pie,/selectedDetail&&<BottomSheet/);assert.match(pie,/v.remaining<0/);
 assert.doesNotMatch(pie,/hideAmounts|Montants masqués/);
 assert.match(from('BudgetDonut(props','DailyBudgetCard'),/<BudgetAtmosphere levels=\{levels\}/);
 assert.doesNotMatch(from('BudgetDonut(props','DailyBudgetCard'),/hideAmounts/);
 assert.doesNotMatch(from('DailyBudgetCard','WeatherSettings'),/Ratio : |Référence : |Épargne supplémentaire neutralisée/);
 assert.match(from('DailyBudgetCard','WeatherSettings'),/RhythmGauge level=\{pace\}/);
 assert.match(from('ExpenseEstimator','BudgetDonutPage'),/RhythmGauge|Rythme/);
 assert.doesNotMatch(b,/hideAmounts/);
 assert.match(b,/shown=level/);
 assert.match(j,/<Progress amount=\{g.saved\}/);assert.match(j,/<Progress amount=\{amount\} total=\{total\}\/>/);assert.doesNotMatch(read('src/design/Charts.tsx'),/hideAmounts|display:'none'/);
 assert.match(j,/\{!!projected.length&&<ForecastChart/);
 assert.match(j,/<Progress amount=\{x.cents\} total=\{a.expense\}/);
 assert.match(j,/formatEUR\(x.cents\)/);
});
test('tous les formulaires actifs distinguent montants explicites de taux et durées',()=>{
 const j=read('JalonDeux.tsx');
 const fields=[...j.matchAll(/<Field label="([^"]*)"([^>]*?)(?:\/?>)/g)];
 const financial=fields.filter(m=>/(?:\(\u20ac(?:\/jour)?\)|Montant en euros)/.test(m[1]));
 assert.equal(financial.length,10);assert.match(j,/<InlineAmount label="Montant \(€\)"/);
 for(const [,label,props] of financial)assert.match(props,/\bmonetary\b/,label);
 for(const [,label,props] of fields.filter(m=>/Nombre de (?:mois|cycles)|Taux annuel|\(%\)/.test(m[1])))assert.doesNotMatch(props,/\bmonetary\b/,label);
 assert.match(read('src/design/components.tsx'),/<TextInput monetary accessibilityLabel=\{summary\?label\+\x27 \(€\)\x27:label\}/);
 assert.match(read('src/design/components.tsx'),/monetary=\{monetary\} keyboardType=\{numeric/);
 const n=read('src/design/nativeTheme.tsx');
 assert.match(n,/\{\.\.\.p\} \{\.\.\.accessible\(p,mode.hideAmounts\)\} secureTextEntry=\{privacy.secureTextEntry\}/);
 assert.match(n,/privacy.masked\?\{text:'Montant masqué'\}/);
 assert.match(n,/monetary=false/);
 assert.match(n,/accessibilityHint:.*displayMoneyText/);
 assert.match(n,/accessibilityValue:.*displayMoneyText/);
 assert.match(read('LiveBankPanel.tsx'),/secureTextEntry/);
 assert.match(read('src/design/DateSelector.tsx'),/accessibilityLabel=\{label\+' : '\+display\}/);
});
test('toutes les surfaces montants, erreurs et labels accessibles suivent le filtre central',()=>{
 const j=read('JalonDeux.tsx'),n=read('src/design/nativeTheme.tsx'),a=read('src/design/AlertPanel.tsx');
 for(const name of ['Figures','PocketDetails','HistoryRow','OperationRows','ExpenseEstimator','ChartRing','DailyBudgetCard','AccountDetails','MonthlyAnalysis','Outlook']){
  const source=name==='ChartRing'?read('src/design/Charts.tsx'):j;const start=source.indexOf('function '+name);assert.ok(start>=0,name);
  const end=source.indexOf('\nfunction ',start+1);
  assert.match(source.slice(start,end<0?undefined:end),/formatEUR\(/,name);
 }
 assert.match(j,/accessibilityLabel=\{x.label\+' · '\+formatEUR\(x.amount\)\}/);
 assert.match(j,/prefs.hideAmounts\?maskMoneyText\(lastError\):lastError/);
 assert.match(a,/\{dialog.message\}<\/Text>/);
 assert.match(a,/Text,View,Pressable,TextInput,usePresentation/);
 assert.match(n,/mode.hideAmounts\?masked\(p.children\):p.children/);
 assert.equal((n.match(/\{\.\.\.accessible\(p,mode.hideAmounts\)\}/g)||[]).length,4);
 assert.match(n,/pending\+=String\(c\)/);
});
