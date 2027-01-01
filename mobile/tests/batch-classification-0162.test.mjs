import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {LiveRepository} from '../src/data/liveBank.ts';
import {budgetPrefs} from '../src/data/dailyBudget.ts';
import {createTestAccount,recordExpense} from '../src/data/reservation.ts';
import {richSnapshot,defaultRichScope,previewBatch,previewChange} from '../src/data/chatGptRich.ts';
import {parisBudgetDay} from '../src/data/localRefresh.ts';
import {addDays} from '../src/domain/dates.ts';
import {pendingDisplay} from '../src/data/bankPending.ts';

const now=new Date(),day=parisBudgetDay(now),scope={...defaultRichScope,libelles:true};
const cmd=(p,items)=>({id:'J'.repeat(22),base:Date.parse(p.payload.genere_le),expires:Date.now()+600000,action:'classer_operations',items});
const classification=(target,category='Parking')=>({action:'classer_operation',target,rule:'Besoins',category});
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

async function repository(fail=()=>false){
 const db=new DatabaseSync(':memory:'),io={
  execAsync:async s=>db.exec(s),runAsync:async(s,args=[])=>{if(fail(s,args))throw Error('Échec simulé');return db.prepare(s).run(...args)},
  getAllAsync:async(s,args=[])=>db.prepare(s).all(...args),
  withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}
 },r=new LiveRepository(io);await r.enableLive();return {db,r};
}
const snapshot=async r=>({data:await r.loadAll(),prefs:budgetPrefs(await r.getPreferencesJson()),day});
async function fixture(fail,n=3){const {db,r}=await repository(fail);const a=await createTestAccount(r,'Compte fictif',200000,day);for(let i=0;i<n;i++)await recordExpense(r,a,null,100,'Commerce '+i,day,'op-'+String(i).padStart(3,'0'));return {db,r,a};}

test('capability is published without changing legacy proof or old single command reconstruction',async()=>{
 const {db,r}=await fixture();try{const s=await snapshot(r),p=richSnapshot(s,scope,now),legacy=richSnapshot(s,scope,now,false);
 assert.deepEqual(p.payload.capabilities,['batch_classification_v1']);assert.equal(legacy.payload.capabilities,undefined);assert.equal(p.proof,legacy.proof);
 assert.doesNotThrow(()=>previewChange(legacy,{id:'J'.repeat(22),base:Date.parse(legacy.payload.genere_le),expires:Date.now()+600000,...classification('O1')}));
 }finally{db.close();}
});

test('bulk preview is read only; selective apply preserves amounts and unselected classifications',async()=>{
 const {db,r}=await fixture();try{
 const before=await snapshot(r),p=richSnapshot(before,scope,now),command=cmd(p,[classification('O1'),classification('O2','Péages'),classification('O3','Voiture')]),review=previewBatch(p,command);
 assert.equal(review.rows.length,3);assert.match(review.rows[0].before,/Commerce/);assert.match(review.rows[0].after,/Parking/);assert.deepEqual(await snapshot(r),before);
 await review.run(r,['O1','O3']);let after=await snapshot(r);
 assert.equal(after.data.transactions.find(t=>t.id===p.tx[0].id).categoryId,'Parking');assert.equal(after.data.transactions.find(t=>t.id===p.tx[1].id).categoryId,undefined);assert.equal(after.data.transactions.find(t=>t.id===p.tx[2].id).categoryId,'Voiture');
 assert.equal(Object.keys(after.prefs.operationRules).length,2);
 for(const t of before.data.transactions){const x=after.data.transactions.find(v=>v.id===t.id);assert.equal(x.amountCents,t.amountCents);assert.deepEqual(x.pocketAssignments,t.pocketAssignments);}
 }finally{db.close();}
});

test('no partial writes if one selected classification fails mid-transaction',async()=>{
 let updates=0,armed=false;const {db,r}=await fixture((sql)=>armed&&sql.startsWith('UPDATE transactions SET category_id')&&++updates===2);
 try{const before=await snapshot(r),p=richSnapshot(before,scope,now);armed=true;
 await assert.rejects(previewBatch(p,cmd(p,[classification('O1'),classification('O2')])).run(r,['O1','O2']),/simulé/);
 assert.equal(updates,2);assert.deepEqual(await snapshot(r),before);
 }finally{db.close();}
});

test('strict validation rejects stale, duplicate, malformed and unsupported command items or selections',async()=>{
 const {db,r}=await fixture();try{
 const p=richSnapshot(await snapshot(r),scope,now),valid=cmd(p,[classification('O1'),classification('O2')]);
 for(const bad of [{...valid,expires:0},{...valid,base:0},{...valid,extra:true},{...valid,items:[]},{...valid,items:[classification('O1')]},{...valid,items:[classification('O1'),classification('O1')]},{...valid,items:[classification('O1'),classification('O99')]},{...valid,items:[classification('O1'),{...classification('O2'),action:'creer_regle'}]},{...valid,items:[classification('O1'),{...classification('O2'),extra:true}]}])assert.throws(()=>previewBatch(p,bad));
 const legacy=richSnapshot(await snapshot(r),scope,now,false);assert.throws(()=>previewBatch(legacy,valid));
 const review=previewBatch(p,valid);for(const selection of [[],['O1','O1'],['O9']])await assert.rejects(review.run(r,selection),/Sélection/);
 }finally{db.close();}
});

test('all 100 items are applied atomically without enlarging sharing or changing balances',async()=>{
 const {db,r}=await fixture(undefined,100);try{
 const before=await snapshot(r),p=richSnapshot(before,scope,now),items=p.tx.map((_,i)=>classification('O'+(i+1))),review=previewBatch(p,cmd(p,items));
 assert.equal(review.rows.length,100);assert.throws(()=>previewBatch(p,cmd(p,[...items,classification('O101')])));
 await review.run(r,items.map(x=>x.target));const after=await snapshot(r),q=richSnapshot(after,scope,now);
 assert.equal(q.payload.operations.filter(x=>x.categorie==='Parking').length,100);assert.equal(q.payload.comptes[0].solde_centimes,p.payload.comptes[0].solde_centimes);
 }finally{db.close();}
});

test('mixed booked and pending classifications preserve provisional amount and state',async()=>{
 const {db,r}=await fixture();try{
 const key='A'.repeat(43),accountId='eb:'+key,ref='B'.repeat(43),stamp=new Date().toISOString();
 await r.importStatement({key,currency:'EUR',institution:'Fictif',accountName:'Test bancaire',from:addDays(day,-20),asOf:day,balance:95000,entries:[],balanceType:'ITAV',balanceKind:'available',observedAt:stamp,metadataVersion:1,pendingRead:{status:'complete',observedAt:stamp,rows:[{reference:ref,date:day,label:'Station',cents:-5000,metadata:{}}]}});
 const before=await snapshot(r),p=richSnapshot(before,scope,now),pending=p.payload.operations.find(x=>x.statut==='pending'),booked=p.payload.operations.find(x=>x.statut==='booked');
 assert.ok(pending&&booked);const items=[classification(pending.ref,'Carburant'),classification(booked.ref)],review=previewBatch(p,cmd(p,items));
 await review.run(r,items.map(x=>x.target));const after=await snapshot(r),row=pendingDisplay(after.data).find(x=>x.accountId===accountId);
 assert.equal(row.cents,-5000);assert.equal(row.edit.classification.category,'Carburant');assert.equal(after.data.transactions.length,before.data.transactions.length);assert.equal(after.prefs.operationRules[p.tx.find(t=>t.status==='booked').id],'Besoins');
 }finally{db.close();}
});

test('native batch guard, encrypted payload, durable count, crash outcome and UI explicit selection stay wired',()=>{
 const j=read('native/direct/AlfredDirectPackage.java'),ui=read('src/design/ChatGptConnector.tsx'),entry=read('JalonDeux.tsx');
 assert.match(j,/"commands"\.equals\(op\)\?COMMAND_RESPONSE_BYTES:4096/);
 assert.match(j,/rich_batch_capable",false\)[^\n]*localDigest\(proof\)/);
 assert.match(j,/items\.length\(\)!=count/);assert.match(j,/batchDigest\(c\)\.equals\(data.optString\("reviewed_batch_digest"\)\)/);assert.match(j,/ALFRED-CMD2\|/);
 assert.match(j,/put\("applying_count",count\)\.put\("applying_selected",selectedCount\)/);
 assert.match(j,/recordReceipt\(data,id,"unknown",count,JSONObject.NULL\)/);
 assert.match(j,/new JSONObject\(r\.toString\(\)\)\.put\("pair",data.getString\("pair"\)\)/);
 assert.match(ui,/selectTargets\(\[\]\);setBatchPage\(0\);setCandidate/);
 assert.match(ui,/Tout sélectionner/);assert.match(ui,/Tout refuser/);
 assert.match(ui,/commandBatchReceipt\(c.command.id,status,c.command.items.length,ok\?selected.length:0,service\)/);
 assert.match(entry,/await action.run\(r,selection\)/);
});


test('identical amount, date and merchant on different accounts remain distinguishable in the review',async()=>{
 const {db,r}=await repository();try{
 const a=await createTestAccount(r,'Alpha fictif',200000,day),b=await createTestAccount(r,'Beta fictif',200000,day);
 await recordExpense(r,a,null,100,'Commerce identique',day,'op-first');await recordExpense(r,b,null,100,'Commerce identique',day,'op-second');
 const p=richSnapshot(await snapshot(r),scope,now),row=previewBatch(p,cmd(p,[classification('O1'),classification('O2')])).rows;
 assert.match(row[0].before,/Alpha fictif · O1 · Commerce identique/);assert.match(row[1].before,/Beta fictif · O2 · Commerce identique/);
 }finally{db.close();}
});

test('two selected pending operations on the same account preserve both edits and leave the third untouched',async()=>{
 const {db,r}=await repository();try{
 const key='A'.repeat(43),accountId='eb:'+key,stamp=new Date().toISOString();
 const rows=['B','C','D'].map((letter,i)=>({reference:letter.repeat(43),date:day,label:'Station '+i,cents:-5000-i,metadata:{}}));
 await r.importStatement({key,currency:'EUR',institution:'Fictif',accountName:'Test bancaire',from:addDays(day,-20),asOf:day,balance:95000,entries:[],balanceType:'ITAV',balanceKind:'available',observedAt:stamp,metadataVersion:1,pendingRead:{status:'complete',observedAt:stamp,rows}});
 const p=richSnapshot(await snapshot(r),scope,now),items=[classification('O1','Carburant'),classification('O2','Parking'),classification('O3','Péages')];
 await previewBatch(p,cmd(p,items)).run(r,['O1','O2']);
 const after=await snapshot(r),pending=pendingDisplay(after.data).filter(x=>x.accountId===accountId);
 assert.equal(pending.length,3);assert.equal(pending.find(x=>x.id===p.tx[0].id).edit.classification.category,'Carburant');assert.equal(pending.find(x=>x.id===p.tx[1].id).edit.classification.category,'Parking');
 assert.equal(pending.find(x=>x.id===p.tx[2].id).edit,undefined);
 assert.deepEqual(pending.map(x=>x.cents).sort(),rows.map(x=>x.cents).sort());
 }finally{db.close();}
});

test('unknown outcome durably suspends automatic sharing before releasing the application guard',()=>{
 const j=read('native/direct/AlfredDirectPackage.java'),ui=read('src/design/ChatGptConnector.tsx');
 const record=j.slice(j.indexOf('private void recordReceipt(JSONObject data,String id,String status,int'),j.indexOf('private void flushReceipts'));
 assert.ok(record.indexOf('setSharingState(selected(),"review",true)')<record.indexOf('data.remove("applying_command")'));
 const automatic=j.slice(j.indexOf('@ReactMethod public void publishAutomatic'),j.indexOf('private long publishRichContent'));
 assert.match(automatic,/unreviewedUnknown\(data\)/);assert.ok(automatic.indexOf('unreviewedUnknown(data)')<automatic.indexOf('publishRichContent(data'));
 assert.match(j,/if\("unknown"\.equals\(r.optString\("status"\)\)\)setSharingState\(selected\(\),"review",true\)/);
 assert.match(ui,/if\(receipt.sent&&receipt.status!=='unknown'\)afterReceipt\(\)/);
});
