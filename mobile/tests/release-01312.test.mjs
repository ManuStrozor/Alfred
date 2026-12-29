import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {createTestAccount} from '../src/data/reservation.ts';
import {saveGoal,saveTransferGoal,goalProgress} from '../src/data/goals.ts';
import {readFileSync} from 'node:fs';
test('objectif par transferts : conserve ancienne réserve, désactive paie, progression unique sur débit confirmé marqué',async()=>{
 const r=new MemoryAlfredRepository(),day='2027-01-01',id=await createTestAccount(r,'Compte fictif',100000,day);
 await r.setSalary({accountId:id,monthlyCents:100000});
 const input={id:'g',name:'Épargne',target:100000,words:['épargne']};
 await saveGoal(r,id,{...input,saved:20000,step:10000},day,true);
 await saveTransferGoal(r,id,input,day,false);
 const d=await r.loadAll(),p=d.pockets.find(p=>p.id==='g');
 assert.equal(p.paydayFundingCents,0);assert.equal(goalProgress(d,p,day).saved,20000);
 await r.addTransaction({id:'s',accountId:id,label:'Épargne',source:'bank',status:'booked',date:'2027-01-02',amountCents:-30000,pocketAssignments:[{pocketId:'g',amountCents:30000,goalTransfer:true}]});
 const after=await r.loadAll();assert.equal(goalProgress(after,p,'2027-01-02').saved,30000);
 const pending={...after,transactions:after.transactions.map(t=>({...t,status:'pending',pocketAssignments:[]}))};
 assert.equal(goalProgress(pending,p,'2027-01-02').saved,20000);
});
test('interface : titre et montant éditables, règle Épargne, un ajout en bas et fermeture du panneau',()=>{
 const src=readFileSync(new URL('../JalonDeux.tsx',import.meta.url),'utf8'),sheet=readFileSync(new URL('../src/design/AlertPanel.tsx',import.meta.url),'utf8');
 const list=src.slice(src.indexOf('function PocketList'),src.indexOf('function Expense(')),goal=src.slice(src.indexOf('function GoalForm'),src.indexOf('function RulePicker'));
 assert.doesNotMatch(list,/Mes pochettes/);assert.ok(list.indexOf('＋ Ajouter')>list.indexOf('row.view.pockets.map'));
 assert.match(goal,/saveTransferGoal/);assert.doesNotMatch(goal,/RulePicker|Total à garder|À ajouter par paie/);assert.match(goal,/InlineAmount/);
 assert.match(sheet,/onMoveShouldSetPanResponderCapture/);assert.match(sheet,/Modifier le nom/);
});
