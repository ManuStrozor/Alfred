import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {createTestAccount,recordExpense} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {budgetPrefs,pocketRulePreferences} from '../src/data/dailyBudget.ts';
import {richSnapshot,defaultRichScope,previewChange,POCKET_SCHEDULE_CAPABILITY} from '../src/data/chatGptRich.ts';
import {parisBudgetDay} from '../src/data/localRefresh.ts';
import {addDays} from '../src/domain/dates.ts';
import {validateProposal,validateRich,richTools} from '../../chatgpt-mcp/relay/contracts/worker/rich.js';
import {validateSnapshot,parisDay} from '../../chatgpt-mcp/relay/contracts/worker/index.js';
const now=new Date(),day=parisBudgetDay(now),future=addDays(day,30),later=addDays(day,60);
const context={enriched:true,reminders:null,revision:2,scheduleCapable:true};
const operation=(projection,schedule,action='modifier_echeancier_pochette')=>({id:'A'.repeat(22),base:Date.parse(projection.payload.genere_le),expires:Date.now()+600000,action,target:projection.payload.pochettes[0]?.ref??'P1',schedule});
const wire=c=>({action:c.action,target:c.target,schedule:c.schedule,publication:new Date(c.base).toISOString()});
const validate=p=>validateRich(JSON.parse(p.json),{validateSnapshot,parisDay});
async function fixture({firstDue=day,legacy=false,weekly=false,annual=false}={}){
 const r=new MemoryAlfredRepository(),id=await createTestAccount(r,'Compte fictif',1500000,addDays(day,-90)),frequency=annual?'yearly':weekly?'weekly':'monthly';
 const commitment={kind:'subscription',firstDue,frequency,interval:1,rates:[{from:day,amountCents:30000},{from:future,amountCents:31000},{from:later,amountCents:32000}]};
 await saveEnvelope(r,id,{id:'p1',name:'Pochette fictive',budget:30000,frequency,words:['Marchand fictif'],icon:'wallet',color:'#146047',...(legacy?{}:{commitment})},day,true,pocketRulePreferences(await r.getPreferencesJson(),'p1','Besoins'));
 return {r,id,projection:async(publication=context,batch=true)=>richSnapshot({data:await r.loadAll(),prefs:budgetPrefs(await r.getPreferencesJson()),day},defaultRichScope,now,batch,publication)};
}
test('current enriched capability is explicit, old exact document cannot authorize schedule changes',async()=>{
 const f=await fixture();
 const p=await f.projection(),legacy=await f.projection({enriched:true,reminders:null}),old=await f.projection({enriched:false,reminders:null},false);
 assert.deepEqual(p.payload.capabilities,['batch_classification_v1',POCKET_SCHEDULE_CAPABILITY]);validate(p);validate(legacy);validate(old);
 assert.deepEqual(legacy.payload.capabilities,['batch_classification_v1']);assert.equal(old.payload.capabilities,undefined);
 assert.equal(p.proof,legacy.proof);assert.equal(p.proof,old.proof);
 assert.equal(JSON.stringify(await f.projection({enriched:true,reminders:null})),JSON.stringify(legacy));
 assert.throws(()=>previewChange(legacy,operation(legacy,{end_date:later})),/non autorisée/);
 assert.throws(()=>validateProposal(wire(operation(legacy,{end_date:later})),legacy.payload),/compatible/);
 const malicious={...old.payload,capabilities:['batch_classification_v1',POCKET_SCHEDULE_CAPABILITY]};assert.throws(()=>validateRich(malicious,{validateSnapshot,parisDay}));
 const duplicate={...p.payload,capabilities:['batch_classification_v1',POCKET_SCHEDULE_CAPABILITY,POCKET_SCHEDULE_CAPABILITY]};assert.throws(()=>validateRich(duplicate,{validateSnapshot,parisDay}));
 const definition=richTools.find(x=>x.name==='proposer_modification');assert.ok(definition.inputSchema.properties.action.enum.includes('modifier_echeancier_pochette'));assert.equal(definition.inputSchema.properties.schedule.additionalProperties,false);
});
test('approved effective-date tariff and end patch preserves all explicit local data, previous rates, and unchanged cadence',async()=>{
 const f=await fixture(),p=await f.projection(),old=await f.r.loadAll(),prefs=await f.r.getPreferencesJson();
 const cmd=operation(p,{rate_date:future,rate_cents:28000,end_date:addDays(later,30)});validateProposal(wire(cmd),validate(p));
 const action=previewChange(p,cmd);assert.match(action.title,/échéancier/);assert.match(action.before,/310\.00/);assert.match(action.after,/280\.00/);assert.match(action.after,/autres tarifs conservés/);assert.match(action.after,/Aucun paiement ni virement/);
 assert.deepEqual(await f.r.loadAll(),old); // proposal and preview cannot mutate local data
 await action.run(f.r);const after=await f.r.loadAll();
 assert.deepEqual(after.pockets[0].commitment.rates,[{from:day,amountCents:30000},{from:future,amountCents:28000},{from:later,amountCents:32000}]);
 assert.equal(after.pockets[0].commitment.endDate,addDays(later,30));assert.equal(after.pockets[0].commitment.firstDue,day);
 for(const field of ['id','name','accountId','color','icon','merchantPatterns'])assert.deepEqual(after.pockets[0][field],old.pockets[0][field]);
 assert.equal(await f.r.getPreferencesJson(),prefs);for(const field of ['transactions','transfers','allocations','renewals'])assert.deepEqual(after[field],old[field]);
 assert.notEqual((await f.projection()).proof,p.proof);
});
test('pre-start cadence can move; later or null end does not clear other fields; legacy recurring pocket can opt into a dated commitment',async()=>{
 const f=await fixture({firstDue:addDays(day,10)}),p=await f.projection();
 const c=operation(p,{first_due:addDays(day,15),frequency:'weekly',interval:2,end_date:later});validateProposal(wire(c),validate(p));await previewChange(p,c).run(f.r);
 let pocket=(await f.r.loadAll()).pockets[0];assert.equal(pocket.commitment.firstDue,addDays(day,15));assert.equal(pocket.commitment.frequency,'weekly');assert.equal(pocket.commitment.interval,2);
 const q=await f.projection(),clear=operation(q,{end_date:null});validateProposal(wire(clear),q.payload);await previewChange(q,clear).run(f.r);pocket=(await f.r.loadAll()).pockets[0];assert.equal(pocket.commitment.endDate,undefined);
 const old=await fixture({legacy:true}),legacy=await old.projection(),invalid=operation(legacy,{end_date:later});assert.throws(()=>validateProposal(wire(invalid),legacy.payload));assert.throws(()=>previewChange(legacy,invalid));
 const activate=operation(legacy,{first_due:future,rate_date:day,rate_cents:30000});validateProposal(wire(activate),legacy.payload);await previewChange(legacy,activate).run(old.r);
 const created=(await old.r.loadAll()).pockets[0];assert.equal(created.commitment.firstDue,future);assert.equal(created.commitment.since,day);assert.equal(created.commitment.legacy.budgetFrequency,'monthly');
});
test('malformed, retroactive, unknown, stale, cross-account, cadence and effective tariff changes fail before approval',async()=>{
 const f=await fixture(),p=await f.projection(),original=await f.r.loadAll();
 for(const schedule of [null,{},[],{first_due:addDays(day,-1)},{first_due:'2027-02-31'},{first_due:future},{end_date:addDays(day,-1)},{frequency:'weekly'},{interval:2},{interval:null},{interval:1.5},{interval:53},{rate_date:future},{rate_cents:500},{rate_date:future,rate_cents:-1},{rate_date:future,rate_cents:100000001},{rate_date:addDays(day,-1),rate_cents:500},{since:day},{first_due:future,carryCents:500},{end_date:null,amount:500}]){
  const cmd=operation(p,schedule);assert.throws(()=>validateProposal(wire(cmd),p.payload),JSON.stringify(schedule));assert.throws(()=>previewChange(p,cmd),JSON.stringify(schedule));
 }
 const cmd=operation(p,{end_date:later});
 for(const invalid of [{...cmd,target:'P999'},{...cmd,target:'C1'},{...cmd,cents:100},{...cmd,base:cmd.base-1}]){assert.throws(()=>previewChange(p,invalid));}
 assert.throws(()=>previewChange(p,{...cmd,expires:Date.now()-1}));assert.throws(()=>validateProposal({...wire(cmd),publication:'obsolete'},p.payload));
 // This is admissible structurally on the server, but Android has the exact
 // already-effective rate and refuses to replace it even before approval.
 const todayRate=operation(p,{rate_date:day,rate_cents:500});validateProposal(wire(todayRate),p.payload);assert.throws(()=>previewChange(p,todayRate),/tarifs déjà effectifs/);
 const noOp=operation(p,{end_date:null});assert.throws(()=>previewChange(p,noOp),/inchangé/);
 assert.deepEqual(await f.r.loadAll(),original);
});
test('future paid occurrence and historic yearly provisions cannot be rescheduled or overwritten from MCP',async()=>{
 const f=await fixture({firstDue:addDays(day,2)});await recordExpense(f.r,f.id,'p1',30000,'Marchand fictif',day,'paid');
 const p=await f.projection(),cmd=operation(p,{first_due:addDays(day,20)});validateProposal(wire(cmd),p.payload);assert.throws(()=>previewChange(p,cmd),/déjà rapprochée/);
 const rate=operation(p,{rate_date:addDays(day,1),rate_cents:500});validateProposal(wire(rate),p.payload);assert.throws(()=>previewChange(p,rate),/déjà rapprochée/);
 const annual=await fixture({firstDue:addDays(day,120),annual:true});await annual.r.setSalary({accountId:annual.id,monthlyCents:100000});await annual.r.confirmSalaryPeriod(annual.id,day,day.slice(0,7),addDays(day,31));
 const q=await annual.projection(),move=operation(q,{first_due:addDays(day,125)});validateProposal(wire(move),q.payload);assert.throws(()=>previewChange(q,move),/provisions/);
});

test('selective scopes permit scheduling only when pockets are explicitly shared; account metadata is not required',async()=>{
 const f=await fixture(),full=await f.projection(),local={data:await f.r.loadAll(),prefs:budgetPrefs(await f.r.getPreferencesJson()),day};
 const make=familles=>richSnapshot(local,{...defaultRichScope,familles},now,true,context);
 const pockets=make(['pochettes']),none=make([]),operations=make(['operations']);
 assert.deepEqual(pockets.payload.capabilities,[POCKET_SCHEDULE_CAPABILITY]);assert.equal(pockets.payload.comptes[0].nom,'C1');assert.equal(pockets.payload.comptes[0].hors_budget,null);validate(pockets);
 const valid=operation(pockets,{end_date:later});validateProposal(wire(valid),pockets.payload);assert.match(previewChange(pockets,valid).title,/échéancier/);
 for(const p of [none,operations]){validate(p);const cmd=operation(p,{end_date:later});assert.throws(()=>validateProposal(wire(cmd),p.payload),/Famille/);assert.throws(()=>previewChange(p,cmd),/Famille/);}
 for(const p of [{...operations.payload,capabilities:[POCKET_SCHEDULE_CAPABILITY]},{...pockets.payload,capabilities:['batch_classification_v1',POCKET_SCHEDULE_CAPABILITY]},{...full.payload,capabilities:[POCKET_SCHEDULE_CAPABILITY,'batch_classification_v1']}])assert.throws(()=>validateRich(p,{validateSnapshot,parisDay}));
});
