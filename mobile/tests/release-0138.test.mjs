import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSheetStack} from '../src/design/sheetStack.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('la pile conserve les brouillons, actualise sans réordonner et ferme sans action',()=>{
 const s=createSheetStack();let writes=0,updates=0;
 const stop=s.subscribe(()=>updates++);
 const parent={id:1,draft:'nom non enregistré',apply:()=>writes++};
 s.put(parent);s.put({id:2,kind:'confirmation',apply:()=>writes++});
 s.put({...parent,draft:'nouveau nom'});
 assert.deepEqual(s.snapshot().map(x=>x.id),[1,2]);
 assert.equal(s.snapshot()[0].draft,'nouveau nom');
 s.put({id:3,kind:'feedback'});s.drop(3);s.drop(2);
 assert.equal(s.snapshot().at(-1).id,1);assert.equal(s.snapshot()[0].draft,'nouveau nom');
 s.drop(1);assert.deepEqual(s.snapshot(),[]);assert.equal(writes,0);assert.equal(updates,7);
 stop();s.put({id:4});assert.equal(updates,7);
});

test('un Modal natif commun et tous les formulaires actifs passent dans BottomSheet',()=>{
 const src=read('JalonDeux.tsx'),panel=read('src/design/AlertPanel.tsx'),bank=read('LiveBankPanel.tsx');
 assert.equal((panel.match(/<Modal /g)||[]).length,1);assert.match(src,/<AlfredSheets onVisibilityChange=\{setSheetOpen\}>/);
 assert.doesNotMatch(src+bank,/<Modal |FormScreen/);assert.match(src,/function FormPanel/);
 assert.match(panel,/store.put\(\{\.\.\.props,id\}\)/);assert.match(panel,/store\?\.drop\(id\)/);assert.match(panel,/display:active\?'flex':'none'/);
 for(const title of ['Critère du filtre','Filtres bancaires','Associer à ma paie','Modifier la prévision','Gérer la période de paie','Objectif quotidien','Configurer ma paie','Virement','Taux du livret','Rapprocher la prévision','Horizon du prévisionnel','Filtres du relevé']) assert.ok(src.includes('<BottomSheet title="'+title+'"'),title);
 for(const title of ['Appairer ce téléphone','Ajouter une banque','Import historique'])assert.ok(bank.includes('<BottomSheet title="'+title+'"'),title);
 assert.match(bank,/button\('Oublier l’appairage',\(\)=>showAlfredMessage/);assert.match(bank,/<BottomSheet title=\{b.institution\}/);assert.match(bank,/closePair=\(\)=>\{setPairEditor\(false\);setUrl\(''\);secret\(''\)\}/);
 assert.match(src,/typed detail=/);assert.match(src,/deleteAccountCascade\(active.account.id,'SUPPRIMER'\)/);
 const settings=read('src/design/DisplaySettingsPanel.tsx');assert.match(settings,/<BottomSheet title=\{names\[edit\]\}/);assert.match(settings,/uiProfile:\{\.\.\.current,\[key\]:value\}/);assert.match(settings,/setDraft\(profile\);setEdit\(key\)/);
 assert.doesNotMatch(src,/Voir les pochettes|onPockets/);
});

test('relevé et récentes : mêmes lignes comptabilisées et en attente sans variante',()=>{
 const src=read('JalonDeux.tsx'),rows=src.slice(src.indexOf('function OperationRows'),src.indexOf('function History(props'));
 assert.doesNotMatch(rows,/compact/);
 assert.doesNotMatch(rows,/<SwipeRow/);assert.match(rows,/onPress=\{\(\)=>setEditing\(t.id\)\}/);
 assert.match(rows,/s.homeRowIcon/);assert.match(rows,/account.account.name/);assert.match(rows,/pending\?\.date\?\?t.date/);assert.match(src,/markCustomMovement\(tx.id,!ignored\)/);
 assert.match(src,/<OperationRows rows=\{visibleBudgetRows\}/);assert.match(src,/<OperationRows key=\{actionsEpoch\}/);
 assert.equal((src.match(/pendingRows=\{pending(?:InScope|Recent)\}/g)||[]).length,2);
 assert.match(src,/<SearchFilterBar/);assert.match(read('src/design/components.tsx'),/label="Rechercher"/);assert.match(read('src/design/components.tsx'),/label="Filtres"/);
 assert.match(src,/<SalaryCredit tx=\{tx\}/);
});
