import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {createTestAccount,recordExpense} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {budgetPrefs} from '../src/data/dailyBudget.ts';
import {parisBudgetDay} from '../src/data/localRefresh.ts';
import {addDays,addMonths} from '../src/domain/dates.ts';
import {richSnapshot,defaultRichScope,previewChange,previewBatch} from '../src/data/chatGptRich.ts';
import {validateRich,richRead} from '../../chatgpt-mcp/relay/contracts/worker/rich.js';
import {validateSnapshot,parisDay} from '../../chatgpt-mcp/relay/contracts/worker/index.js';
import {publishAutomaticSharing,initialShareConfiguration} from '../src/data/chatGptSharing.ts';
const now=new Date(),day=parisBudgetDay(now),prefs=budgetPrefs(null);
const publication={enriched:true,reminders:{actifs:true,autorises:true,sains:true,delai_jours:3}};
async function fixture(){
 const r=new MemoryAlfredRepository(),a=await createTestAccount(r,'Compte fictif 1234',1000000,addDays(day,-90)),hidden=await createTestAccount(r,'Compte masqué',100000,addDays(day,-90));
 await saveEnvelope(r,a,{id:'local_pochette',name:'Pochette fictive',budget:20000,frequency:'monthly',words:['Marchand fictif','carte 1234','IBAN FR7612345678901234567890123']},day,true);
 await recordExpense(r,a,'local_pochette',500,'Marchand privé ref 123456789',day,'debit-private');
 const data=await r.loadAll();data.pockets[0].merchantPatterns.push('Abc '.repeat(24)+'12');
 data.pockets[0].commitment={kind:'subscription',firstDue:day,frequency:'monthly',interval:1,rates:[{from:day,amountCents:20000},{from:addDays(day,20),amountCents:23000}]};
 data.transactions[0].categoryId='Catégorie privée ABC';
 data.transactions.push({...data.transactions[0],id:'out_of_scope',date:addDays(day,-40),amountCents:-999999,pocketAssignments:[]});
 data.recurring.push({id:'local_forecast',accountId:a,label:'Prévision privée',kind:'expense',amountCents:-2000,startDate:day,intervalMonths:1,dayOfMonth:Number(day.slice(8))});
 return {data,a,hidden,prefs:{...prefs,hiddenAccountIds:[hidden]},day};
}
const validate=p=>validateRich(JSON.parse(p.json),{validateSnapshot,parisDay});
test('enriched mobile document validates and existing tools expose canonical scoped details',async()=>{
 const s=await fixture(),scope={...defaultRichScope,historique:30};const p=richSnapshot(s,scope,now,true,publication),v=validate(p);
 assert.equal(v.comptes.length,1);assert.equal(v.operations.length,1);assert.equal(v.enrichissement.pochettes.length,1);
 assert.deepEqual(v.enrichissement.pochettes[0].echeances[0],{date:day,montant_centimes:20000});assert.equal(v.enrichissement.pochettes[0].engagement.tarifs_futurs[0].montant_centimes,23000);
 assert.deepEqual(v.enrichissement.rappels,publication.reminders);
 assert.doesNotMatch(p.json,/Marchand fictif|Pochette fictive|Compte fictif|Compte masqué|Catégorie privée ABC|local_pochette|local_forecast|out_of_scope|999999|123456789|FR761234/);
 assert.ok(v.enrichissement.cycles.every(c=>c.debut_couverture>=addDays(day,-29)));
 const pockets=richRead('consulter_pochettes',{},v,{});assert.equal(pockets.donnees[0].details.echeances[0].date,day);
 const budget=richRead('consulter_budget_importe',{},v,{});assert.deepEqual(budget.rappels,publication.reminders);
 const visible=richSnapshot(s,{...scope,libelles:true},now,true,publication);validate(visible);assert.ok(visible.payload.enrichissement.pochettes[0].mots_cles.includes('Marchand fictif'));assert.ok(visible.payload.enrichissement.pochettes[0].mots_cles.every(x=>x.length<=100));assert.doesNotMatch(visible.json,/123456789|FR761234|carte 1234|local_pochette/);
});
test('no history scope does not leak old summaries, gaps, rows or conflicts; current facts and upcoming calendar still available',async()=>{
 const s=await fixture(),p=richSnapshot(s,{...defaultRichScope,historique:0},now,true,publication),v=validate(p);
 assert.equal(v.operations.length,0);assert.equal(v.cycles.length,0);assert.equal(v.enrichissement.cycles.length,0);assert.ok(v.enrichissement.comptes.every(c=>c.rapprochement===null&&c.operations_a_verifier===0));
 assert.ok(Object.values(v.enrichissement.historique).every(x=>x===null));assert.ok(v.enrichissement.pochettes[0].echeances.length>0);
});
test('old proof remains reconstructable; enriched generation deterministically reconstructs same doc and valid command targets with published reminder state',async()=>{
 const s=await fixture(),legacy=richSnapshot(s,defaultRichScope,now),p=richSnapshot(s,defaultRichScope,now,true,publication);validate(legacy);validate(p);
 assert.equal(legacy.payload.enrichissement,undefined);assert.equal(legacy.proof,p.proof);assert.equal(richSnapshot(s,defaultRichScope,now,true,JSON.parse(JSON.stringify(publication))).json,p.json);
 assert.notEqual(richSnapshot(s,defaultRichScope,now,true,{enriched:true,reminders:null}).json,p.json);
 const row=p.payload.operations.find(x=>x.montant_centimes===-500),c={id:'A'.repeat(22),base:now.getTime(),expires:Date.now()+600000,action:'classer_operation',target:row.ref,rule:'Besoins',category:'Courses'};
 assert.equal(previewChange(p,c).classification.id,'debit-private');assert.equal(previewChange(legacy,c).classification.id,'debit-private');
});
test('large snapshot keeps commitments and complete aggregates while trimming oldest operation rows and retaining exact reference mapping',async()=>{
 const s=await fixture();s.data.transactions=Array.from({length:250},(_,i)=>({...s.data.transactions[0],id:'bulk-'+String(i).padStart(3,'0'),amountCents:-i-1,date:addDays(day,-Math.floor(i/10)),label:'É'.repeat(100),categoryId:'Catégorie'+String(i).padStart(3,'0')+'é'.repeat(80),pocketAssignments:[]}));
 const p=richSnapshot(s,{...defaultRichScope,libelles:true},now,true,publication),v=validate(p);assert.ok(Buffer.byteLength(p.json)<=65536);assert.ok(v.historique.tronque);assert.equal(v.historique.total,250);assert.equal(v.historique.transmis,p.tx.length);assert.equal(v.enrichissement.pochettes.length,1);assert.equal(v.enrichissement.historique.debut_transmis,p.tx.at(-1).date);
 for(let i=0;i<p.tx.length;i++){assert.equal(v.operations[i].ref,'O'+(i+1));assert.equal(v.operations[i].montant_centimes,p.tx[i].amountCents);}
});
test('new Android automatic publisher sends same projection and respects opt-in gate',async()=>{
 const s=await fixture();const calls=[],transport={connectionStatus:async()=>JSON.stringify({service:'mcp',association:'active',pending:false}),sharingConfiguration:async()=>JSON.stringify({...initialShareConfiguration,scope:defaultRichScope,automatic:true,status:'ready'}),publishAutomatic:async(json,proof)=>{calls.push(JSON.parse(json));return true;},pauseAutomaticSharing:async()=>true};
 assert.equal(await publishAutomaticSharing(s,transport,now,publication),true);assert.deepEqual(calls[0].enrichissement.rappels,publication.reminders);assert.ok(calls[0].enrichissement.pochettes.length>0);
});
