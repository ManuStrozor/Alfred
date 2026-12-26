import test from 'node:test';
import assert from 'node:assert/strict';
import {operationList,historyStart,sections} from '../src/design/operationList.ts';
const tx=(id,accountId,date,amountCents,label,pocketAssignments=[])=>({id,accountId,date,amountCents,label,source:'bank',status:'booked',pocketAssignments});
test('historique unifié chronologique, filtres compte/sens/période, recherche accent/date/pochette',()=>{
 const rows=[tx('a','1','2026-12-01',-800,'Épicerie',[{pocketId:'p',amountCents:800}]),tx('b','2','2026-12-25',500,'Paie'),tx('c','1','2026-12-15',-300,'Marchand')];
 assert.deepEqual(operationList(rows,null,'all','').map(t=>t.id),['b','c','a']);
 assert.deepEqual(operationList(rows,'1','debits','').map(t=>t.id),['c','a']);
 assert.deepEqual(operationList(rows,null,'credits','').map(t=>t.id),['b']);
 assert.deepEqual(operationList(rows,null,'all','epicerie').map(t=>t.id),['a']);
 assert.deepEqual(operationList(rows,null,'all','01/12/2026').map(t=>t.id),['a']);
 assert.deepEqual(operationList(rows,null,'all','courses',{p:'Courses'}).map(t=>t.id),['a']);
 assert.deepEqual(operationList(rows,null,'all','',{},'2026-12-10').map(t=>t.id),['b','c']);
 assert.equal(historyStart('2026-12-26',90),'2026-09-28');
 assert.equal(historyStart('2026-12-26',30),'2026-11-27');
 assert.equal(sections.length,5);
});
test('dates personnalisées exactes sans plafond 90j; dates impossibles/inversées/futures refusées',async()=>{
 const {customHistoryValid,twoYearsBefore}=await import('../src/design/operationList.ts');
 assert.equal(customHistoryValid('2023-01-01','2026-12-26','2026-12-26'),true);
 assert.equal(customHistoryValid('2026-12-26','2026-12-26','2026-12-26'),true);
 assert.equal(customHistoryValid('2024-02-30','2026-12-26','2026-12-26'),false);
 assert.equal(customHistoryValid('2026-12-26','2026-12-27','2026-12-26'),false);
 assert.equal(customHistoryValid('2026-12-25','2026-12-24','2026-12-26'),false);
 assert.equal(twoYearsBefore('2024-02-29'),'2022-02-28');
 assert.equal(twoYearsBefore('2026-12-26'),'2024-12-26');
});
