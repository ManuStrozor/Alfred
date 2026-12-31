import test from 'node:test';
import assert from 'node:assert/strict';
import {sheetWantsDrag,sheetShouldDismiss} from '../src/design/sheetMotion.ts';
import {bankRefreshResult,bankRefreshTitle} from '../src/data/bankSyncResult.ts';
import {pendingDisplay,nextPendingSnapshot,pendingEditForBooked,setPendingEdit} from '../src/data/bankPending.ts';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('zone de capture plus tolérante sans voler les gestes horizontaux, remontants et multi-doigts',()=>{
 assert.equal(sheetWantsDrag(2,4,1),true);assert.equal(sheetWantsDrag(5,5,1),true);
 assert.equal(sheetWantsDrag(20,5,1),false);assert.equal(sheetWantsDrag(0,-20,1),false);
 assert.equal(sheetWantsDrag(0,30,2),false);assert.equal(sheetWantsDrag(0,2,1),false);
 assert.equal(sheetShouldDismiss(52,0),true);assert.equal(sheetShouldDismiss(24,.65),true);
 assert.equal(sheetShouldDismiss(32,0),false);assert.equal(sheetShouldDismiss(10,2),false);
 const src=read('src/design/AlertPanel.tsx');assert.match(src,/marginHorizontal:-20/);assert.match(src,/height:short\?24:44,alignItems/);
 assert.match(src,/!editableTitle\?pan.panHandlers/);assert.match(src,/onPanResponderTerminationRequest:\(\)=>true/);
});
const base={count:2,history:0,n:0,pendingCount:2,warnings:[],failures:[],skipped:[]};
test('opérations en attente et délai de lecture ne sont pas des erreurs',()=>{
 const ok=bankRefreshResult(base);assert.equal(ok.status,'success');assert.match(ok.message,/2 en attente/);assert.equal(ok.error,undefined);
 const cooldown=bankRefreshResult({...base,count:0,pendingCount:0,skipped:['Prochaine lecture dans 4 min.']});assert.equal(cooldown.status,'info');assert.equal(cooldown.error,undefined);
 assert.equal(bankRefreshTitle(ok.status),'Synchronisation réussie');
});
test('avertissements détaillés sans dernière erreur ; échec partiel et total gardent leur vraie cause',()=>{
 const warning=bankRefreshResult({...base,warnings:['Trade Republic : vérifier les liquidités.']});assert.equal(warning.status,'warning');assert.match(warning.message,/vérifier les liquidités/);assert.equal(warning.error,undefined);
 const partial=bankRefreshResult({...base,failures:['Revolut : autorisation expirée.']});assert.equal(partial.status,'warning');assert.equal(partial.error,'Revolut : autorisation expirée.');
 const failure=bankRefreshResult({...base,count:0,failures:['Service indisponible.']});assert.equal(failure.status,'error');assert.equal(failure.error,'Service indisponible.');
 assert.equal(bankRefreshResult({...base,count:0,history:1,warnings:['Solde conservé.']}).status,'warning');
 const src=read('JalonDeux.tsx');assert.match(src,/result.status==='warning'\)setWarning/);assert.match(src,/onSyncError=\{setLastError\}/);
});
test('identités provisoires stables par référence et isolées pour les observations sans référence',()=>{
 const accountId='eb:'+'A'.repeat(43),reference='B'.repeat(43),data={accounts:[{id:accountId}],transactions:[]},row={reference,date:null,label:'Exemple',cents:-100,metadata:{}};
 const at='2026-12-25T10:00:00Z',next='2026-12-26T10:00:00Z',after='2026-12-27T10:00:00Z',p=(rows,observedAt)=>({status:'complete',rows,observedAt});
 let snapshot=nextPendingSnapshot(undefined,p([row,{...row,reference:null}],at));
 const get=()=>pendingDisplay({...data,bankPending:{[accountId]:snapshot}});
 const stable=get().find(x=>x.reference),unknown=get().find(x=>!x.reference);
 snapshot=setPendingEdit(snapshot,stable,{classification:{category:'Courses',budgetRule:'Besoins'}});snapshot=setPendingEdit(snapshot,unknown,{decision:'exclude'});
 snapshot=nextPendingSnapshot(snapshot,p([] ,next));assert.equal(get().length,0);
 snapshot=nextPendingSnapshot(snapshot,p([{...row,reference:null},row],after));assert.equal(get().find(x=>x.reference).id,stable.id);
 assert.equal(get().find(x=>x.reference).edit.classification.category,'Courses');assert.equal(get().find(x=>!x.reference).ignored,false);
 assert.equal(pendingEditForBooked(snapshot,'C'.repeat(43),-100,after),undefined);assert.equal(pendingEditForBooked(snapshot,reference,100,after),undefined);
 assert.equal(pendingEditForBooked(snapshot,reference,-125,after).classification.category,'Courses');
 snapshot=nextPendingSnapshot(snapshot,p([], '2027-04-04T10:00:00Z'));assert.equal(pendingEditForBooked(snapshot,reference,-100,'2027-04-04T10:00:00Z'),undefined);
});
test('le relevé et les récentes utilisent le même ligne et FormPanel ; pas de paie provisoire',()=>{
 const src=read('JalonDeux.tsx');assert.match(src,/recentPresentation\(projection,budgetIds\)/);assert.match(read('src/design/presentationProjection.ts'),/pending.map\(pendingTransaction\)/);assert.match(src,/pending\?r.editPendingOperation/);assert.match(src,/if\(pending\)\{await r.editPendingOperation/);assert.match(src,/salaryEligible=!pending/);assert.match(src,/const boundary=pending&&!pending.date\?null:paydayExpenseBoundary/);
 assert.doesNotMatch(src,/function PendingLine/);assert.match(src,/pendingRows=\{pendingRecent\}/);
});
