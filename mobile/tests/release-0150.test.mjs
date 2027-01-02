import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {createTestAccount,recordExpense} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {budgetPrefs} from '../src/data/dailyBudget.ts';
import {parisBudgetDay} from '../src/data/localRefresh.ts';
import {richSnapshot,defaultRichScope,previewChange,displayText} from '../src/data/chatGptRich.ts';
import {validateRich} from '../../chatgpt-mcp/relay/contracts/worker/rich.js';
import {validateSnapshot,parisDay} from '../../chatgpt-mcp/relay/contracts/worker/index.js';
import {nextPendingSnapshot} from '../src/data/bankPending.ts';
const now=new Date(),day=parisBudgetDay(now),prefs=budgetPrefs(null);
async function fixture(){const r=new MemoryAlfredRepository(),a=await createTestAccount(r,'Alpha FR7612345678901234567890123',100000,day),b=await createTestAccount(r,'Beta',24000,day);await saveEnvelope(r,a,{id:'p-test',name:'Pochette privée',budget:20000,frequency:'monthly',words:['secret-pattern']},day,true);await recordExpense(r,a,'p-test',5000,'Marchand privé ref 123456789',day,'debit-private');return {r,a,b,data:await r.loadAll()};}
test('rich projection: aliases, defaults, masked identity, accounts, exact financial aggregates and scope',async()=>{
 const {data,a,b}=await fixture(),s={data,prefs,day},p=richSnapshot(s,defaultRichScope,now);
 assert.equal(p.payload.schema_version,2);assert.equal(validateRich(JSON.parse(richSnapshot(s,defaultRichScope,now,false).json),{validateSnapshot,parisDay}).schema_version,2);assert.equal(richSnapshot(s,defaultRichScope,now).proof,p.proof);assert.equal(p.payload.comptes.length,2);assert.equal(p.payload.pochettes.length,1);assert.equal(p.payload.operations.length,1);assert.ok(p.payload.cycles.length>=2);
 assert.equal(p.payload.comptes.find(x=>x.solde_centimes===95000).budget.disponible_centimes,80000);
 assert.doesNotMatch(p.json,/Marchand privé|Pochette privée|Alpha|secret-pattern|debit-private|FR761234|externalId|iban/i);
 assert.ok(!p.json.includes(a)&&!p.json.includes(b));assert.equal(p.payload.operations[0].libelle,null);
 const labels=richSnapshot(s,{...defaultRichScope,libelles:true},now);assert.match(labels.json,/Marchand privé/);assert.doesNotMatch(labels.json,/123456789|FR761234|secret-pattern|debit-private/);
 assert.equal(richSnapshot({...s,prefs:{...prefs,hiddenAccountIds:[a]}},defaultRichScope,now).payload.operations.length,0);
 assert.equal(richSnapshot(s,{...defaultRichScope,historique:0},now).payload.operations.length,0);
 assert.throws(()=>richSnapshot({...s,prefs:{...prefs,hideAmounts:true}},defaultRichScope,now));
});
test('unknown and old bank balance not fabricated; verified pending remains provisional',()=>{
 const id='eb:'+'A'.repeat(43),account={id,name:'Banque privée',type:'checking',currency:'EUR',openingBalanceCents:0,openingDate:day,savingsRules:[]};
 const data={accounts:[account],pockets:[],allocations:[],transactions:[],transfers:[],recurring:[]};
 const p=richSnapshot({data,prefs,day},defaultRichScope,now);assert.equal(p.payload.comptes[0].solde_centimes,null);assert.equal(p.payload.comptes[0].budget,null);
 const ref={amountCents:10000,asOf:day,observedAt:now.toISOString(),balanceType:'ITBD'};
 const row={reference:'R'.repeat(43),date:day,label:'Marchand',cents:-1000,metadata:{}};
 const b={...data,bankBalanceReferences:{[id]:ref},bankPending:{[id]:nextPendingSnapshot(undefined,{status:'complete',observedAt:now.toISOString(),rows:[row]})}};
 const pending=richSnapshot({data:b,prefs,day},defaultRichScope,now);assert.equal(pending.payload.operations[0].statut,'pending');assert.equal(pending.payload.comptes[0].budget.disponible_centimes,9000);assert.doesNotMatch(pending.json,/R{43}|A{43}/);
});
test('command preview is non-mutating; explicit typed action reuses local methods and deterministic creation IDs',async()=>{
 const {r,a,data}=await fixture(),p=richSnapshot({data,prefs,day},defaultRichScope,now),target=p.payload.comptes[p.accounts.findIndex(x=>x.id===a)].ref;
 const c={id:'A'.repeat(22),base:now.getTime(),expires:Date.now()+600000,action:'creer_pochette',target,name:'Nouvelle',cents:3000,rule:'Besoins'};
 const action=previewChange(p,c);assert.match(action.after,/Nouvelle/);assert.equal((await r.loadAll()).pockets.length,1);await action.run(r);assert.equal((await r.loadAll()).pockets.length,2);
 const again=richSnapshot({data:await r.loadAll(),prefs:budgetPrefs(await r.getPreferencesJson()),day},defaultRichScope,now);assert.notEqual(again.proof,p.proof);assert.notEqual(again.json,p.json);
 for(const invalid of [{...c,action:'virement'},{...c,base:0},{...c,expires:0},{...c,cents:-1},{...c,extra:'no'},{...c,target:'C99'}])assert.throws(()=>previewChange(p,invalid));
});
test('forecasts and savings targets are local only, no transfer or new booked operation',async()=>{
 const {r,data}=await fixture(),p=richSnapshot({data,prefs,day},defaultRichScope,now),target=p.payload.comptes[0].ref;
 const base={base:now.getTime(),expires:Date.now()+600000,target};
 await previewChange(p,{...base,id:'B'.repeat(22),action:'creer_objectif',name:'Voyage',cents:70000}).run(r);
 await previewChange(p,{...base,id:'C'.repeat(22),action:'creer_prevision',name:'Prime',cents:5000,kind:'income',date:day,rule:null}).run(r);
 const next=await r.loadAll();assert.equal(next.transactions.length,data.transactions.length);assert.equal(next.transfers.length,data.transfers.length);assert.equal(next.pockets.find(x=>x.budgetFrequency==='goal').targetCents,70000);assert.equal(next.recurring[0].amountCents,5000);
});
