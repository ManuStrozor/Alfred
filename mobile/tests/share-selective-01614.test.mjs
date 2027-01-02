import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {createTestAccount,recordExpense} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {budgetPrefs} from '../src/data/dailyBudget.ts';
import {parisBudgetDay} from '../src/data/localRefresh.ts';
import {addDays} from '../src/domain/dates.ts';
import {richSnapshot,defaultRichScope,previewChange,previewBatch} from '../src/data/chatGptRich.ts';
import {SHARE_FAMILIES,familyEnabled,setShareFamily,validRichScope} from '../src/data/shareFamilies.ts';
import {sharingFamilyCounts,initialShareConfiguration,parseShareConfiguration,publishAutomaticSharing,sameScope} from '../src/data/chatGptSharing.ts';
import {validateRich,richRead,validateProposal} from '../../chatgpt-mcp/relay/contracts/worker/rich.js';
import {validateSnapshot,parisDay} from '../../chatgpt-mcp/relay/contracts/worker/index.js';
const now=new Date(),day=parisBudgetDay(now),publication={enriched:true,revision:2,reminders:{actifs:true,autorises:true,sains:true,delai_jours:3}};
async function fixture(){
 const r=new MemoryAlfredRepository(),a=await createTestAccount(r,'Compte Alpha privé',1000000,addDays(day,-90)),b=await createTestAccount(r,'Compte Beta privé',200000,addDays(day,-90)),c=await createTestAccount(r,'Compte exclu privé',200000,addDays(day,-90));
 await saveEnvelope(r,a,{id:'local_pochette',name:'Pochette secret famille',budget:20000,frequency:'monthly',words:['Mot pochette secret']},day,true);
 await recordExpense(r,a,'local_pochette',500,'Operation secret famille',day,'debit-private');
 const data=await r.loadAll();data.accounts.find(x=>x.id===c).excludedFromBudget=true;
 data.salary={accountId:a,monthlyCents:987654};
 data.transfers.push({id:'local_transfer',fromAccountId:a,toAccountId:b,date:day,amountCents:8123,label:'Deplacement secret famille'});
 data.recurring.push({id:'flow-local-forecast',accountId:a,label:'Prevision secret famille',kind:'expense',amountCents:-2000,startDate:day,intervalMonths:1,dayOfMonth:Number(day.slice(8))});
 const prefs={...budgetPrefs(null),operationMatchers:[{id:'local_rule',accountId:a,exampleId:'debit-private',label:'Regle secret famille',criterion:'label',value:'secret',from:day,pocketId:'local_pochette',budgetRule:'Besoins',category:'Courses',enabled:true}],matchingReviewIds:['debit-private']};
 return {data,prefs,day};
}
const scope=familles=>({...defaultRichScope,libelles:true,familles});
const make=(s,familles)=>richSnapshot(s,scope(familles),now,true,publication);
const verify=p=>validateRich(JSON.parse(p.json),{validateSnapshot,parisDay});
const skel=a=>a.nom===a.ref&&a.type===null&&a.hors_budget===null&&a.solde_centimes===null&&a.observe_le===null;
const enabledRows={pochettes:'pochettes',operations:'operations',deplacements:'deplacements',previsions:'previsions',regles:'regles',cycles:'cycles'};
function privacy(p,families){
 const v=p.payload,e=v.enrichissement,on=f=>families.includes(f);assert.deepEqual(v.scope.familles,families);
 for(const [f,k] of Object.entries(enabledRows))if(!on(f)){assert.deepEqual(v[k],[],f);if(Object.hasOwn(e,k))assert.deepEqual(e[k],[],f+' details');}
 if(!on('comptes')){assert.ok(v.comptes.every(skel));assert.deepEqual(v.comptes.map(a=>a.ref),v.comptes.map((_,i)=>'C'+(i+1)));assert.ok(e.comptes.every(a=>a.solde_date===null&&a.solde_origine===null));assert.doesNotMatch(p.json,/Compte Alpha privé|Compte Beta privé|Compte exclu privé/);}
 if(!on('budget')){assert.ok(v.comptes.every(a=>a.budget===null));assert.ok(e.comptes.every(a=>[a.budget_initial_centimes,a.rythme_initial_centimes,a.duree_cycle_jours,a.origine_rythme].every(x=>x===null)));assert.ok(e.previsionnel.every(x=>x.debut>day));}
 if(!on('pochettes')){assert.ok(v.operations.every(a=>a.pochettes.length===0));assert.ok(v.regles.every(r=>r.pochette===null));assert.doesNotMatch(p.json,/Pochette secret famille|Mot pochette secret/);}
 if(!on('operations')){assert.equal(v.historique.total,0);assert.equal(v.historique.transmis,0);assert.equal(v.historique.tronque,false);assert.ok(e.comptes.every(a=>a.rapprochement===null&&a.operations_a_verifier===null));assert.ok(e.regles.every(a=>a.conflits===null));assert.doesNotMatch(p.json,/Operation secret famille/);}
 if(!on('deplacements')){assert.equal(v.historique.deplacements_total,0);assert.equal(v.historique.deplacements_transmis,0);assert.doesNotMatch(p.json,/Deplacement secret famille/);}
 if(!on('previsions'))assert.doesNotMatch(p.json,/Prevision secret famille/);
 if(!on('regles'))assert.doesNotMatch(p.json,/Regle secret famille/);
 if(!on('paie')){assert.equal(v.paie,null);assert.ok(v.operations.every(o=>o.paie===null));}
 if(!on('cycles'))assert.ok(v.comptes.every(a=>a.budget===null||a.budget.repartition===null));
 if(!on('previsionnel'))assert.deepEqual(e.previsionnel,[]);
 if(!on('rappels'))assert.equal(e.rappels,null);
 if(!on('operations')&&!on('deplacements'))assert.ok(Object.values(e.historique).every(x=>x===null));
 const counts=sharingFamilyCounts(v);for(const f of SHARE_FAMILIES)if(!on(f))assert.deepEqual(counts[f],{transmitted:0,total:0},f);
}
test('canonical family selection validates strictly; legacy remains distinct from explicit full list',()=>{
 const legacy={...defaultRichScope};assert.ok(validRichScope(legacy));assert.ok(SHARE_FAMILIES.every(f=>familyEnabled(legacy,f)));
 const explicit=setShareFamily(legacy,'regles',false);assert.deepEqual(explicit.familles,SHARE_FAMILIES.filter(f=>f!=='regles'));assert.notEqual(sameScope(legacy,setShareFamily(explicit,'regles',true)),true);
 assert.equal(sameScope(explicit,JSON.parse(JSON.stringify(explicit))),true);
 for(const f of [null,{},'comptes',['budget','budget'],['rappels','comptes'],['unknown'],[1],['comptes',null]])assert.equal(validRichScope({...legacy,familles:f}),false);
 assert.ok(validRichScope(scope([])));assert.deepEqual(parseShareConfiguration(JSON.stringify({...initialShareConfiguration,scope:scope([])})).scope.familles,[]);
});
test('each family enabled alone, disabled alone, all off and mixed scopes are byte-valid and contain no excluded details',async()=>{
 const s=await fixture(),before=structuredClone(s);const combinations=[[],[...SHARE_FAMILIES],...SHARE_FAMILIES.map(f=>[f]),...SHARE_FAMILIES.map(f=>SHARE_FAMILIES.filter(g=>g!==f)),['pochettes','operations','regles'],['budget','previsionnel','rappels'],['operations','cycles'],['comptes','paie'],['pochettes','previsions','rappels']];
 for(const families of combinations){const p=make(s,families);privacy(p,families);verify(p);assert.ok(Buffer.byteLength(p.json)<=65536);assert.equal(richSnapshot(s,p.payload.scope,now,true,publication).json,p.json);}
 assert.deepEqual(make(s,[]).payload.comptes,[]);assert.deepEqual(make(s,['rappels']).payload.comptes,[]);assert.deepEqual(s,before);
 const p=make(s,['pochettes']);assert.equal(p.payload.comptes.length,1);assert.equal(p.payload.pochettes[0].compte,p.payload.comptes[0].ref);
 const full=make(s,[...SHARE_FAMILIES]);const counts=sharingFamilyCounts(full.payload);assert.ok(SHARE_FAMILIES.every(f=>counts[f].transmitted>=1),JSON.stringify(counts));
});
test('selective operations keep exact refs and classifier safety when other families are absent; scope gates reject hidden actions',async()=>{
 const s=await fixture(),p=make(s,['operations']),o=p.payload.operations[0];const c={id:'A'.repeat(22),base:now.getTime(),expires:Date.now()+600000,action:'classer_operation',target:o.ref,rule:'Besoins',category:'Courses'};
 assert.equal(previewChange(p,c).classification.id,'debit-private');assert.throws(()=>previewChange(p,{...c,action:'creer_regle'}),/non partagée/);assert.throws(()=>previewChange(make(s,[]),c),/non partagée/);
 const create={id:c.id,base:c.base,expires:c.expires,action:'creer_pochette',target:p.payload.comptes[0].ref,name:'Pochette fictive',cents:10000,rule:'Besoins'};assert.throws(()=>previewChange(make(s,['pochettes']),create),/non partagée/);
 assert.throws(()=>previewBatch(make(s,[]),{id:c.id,base:c.base,expires:c.expires,action:'classer_operations',items:[{action:'classer_operation',target:'O1',rule:'Besoins',category:'Courses'},{action:'classer_operation',target:'O2',rule:'Besoins',category:'Courses'}]}));
});
test('counts after cap, automatic sends only the selected payload and an empty scope never reveals the local counts',async()=>{
 const s=await fixture();s.data.transactions=Array.from({length:300},(_,i)=>({...s.data.transactions[0],id:'bulk-'+String(i).padStart(3,'0'),amountCents:-i-1,date:addDays(day,-Math.floor(i/10)),label:'É'.repeat(100),categoryId:'Catégorie'+String(i).padStart(3,'0')+'é'.repeat(80),pocketAssignments:[]}));
 const p=make(s,['operations']);verify(p);const counts=sharingFamilyCounts(p.payload);assert.equal(counts.operations.total,300);assert.equal(counts.operations.transmitted,p.payload.operations.length);assert.ok(counts.operations.transmitted<300);assert.ok(Buffer.byteLength(p.json)<=65536);assert.deepEqual(sharingFamilyCounts(make(s,[]).payload).operations,{transmitted:0,total:0});
 const calls=[],cfg={...initialShareConfiguration,scope:scope(['rappels']),automatic:true,publishedScope:scope(['rappels']),status:'ready'};const n={connectionStatus:async()=>JSON.stringify({service:'mcp',association:'active',pending:false}),sharingConfiguration:async()=>JSON.stringify(cfg),publishAutomatic:async json=>{calls.push(JSON.parse(json));return true;},pauseAutomaticSharing:async()=>true};
 assert.equal(await publishAutomaticSharing(s,n,now,publication),true);assert.equal(calls.length,1);assert.deepEqual(calls[0].comptes,[]);assert.equal(calls[0].operations.length,0);assert.deepEqual(calls[0].enrichissement.rappels,publication.reminders);
 cfg.publishedScope=defaultRichScope;const paused=[];n.pauseAutomaticSharing=async(...args)=>{paused.push(args);return true;};assert.equal(await publishAutomaticSharing(s,n,now,publication),false);assert.equal(calls.length,1);assert.deepEqual(paused,[['mcp',true]]);
});

test('hidden payroll flag never discloses identification and Android rejects a salary proposal from local source proof',async()=>{
 const s=await fixture();s.data.transactions.push({...s.data.transactions[0],id:'salary-confirmed',label:'Credit fictif ordinaire',amountCents:987654,payConfirmed:true,pocketAssignments:[]});
 const p=make(s,['operations']),row=p.payload.operations.find(o=>o.montant_centimes===987654);assert.ok(row);assert.equal(row.paie,null);verify(p);
 const command={id:'A'.repeat(22),base:now.getTime(),expires:Date.now()+600000,action:'classer_operation',target:row.ref,rule:'Besoins',category:'Courses'};
 assert.throws(()=>previewChange(p,command),/non autorisée|indisponible/);
 const ordinary=p.payload.operations.find(o=>o.montant_centimes===-500);assert.equal(previewChange(p,{...command,target:ordinary.ref}).classification.id,'debit-private');
 const full=make(s,['operations','paie']);assert.equal(full.payload.operations.find(o=>o.montant_centimes===987654).paie,true);
});
test('anonymous structural account references are compact even when only a late-sorted account is needed',async()=>{
 const s=await fixture();const target=s.data.pockets[0].accountId;let i=0;for(const a of s.data.accounts){const old=a.id;a.id=old===target?'z-hidden-account':'a-hidden-'+(++i);for(const p of s.data.pockets)if(p.accountId===old)p.accountId=a.id;}
 // Only the pocket family is enabled. No account identifiers, including a gap
 // in the anonymous reference numbering, can disclose the unused accounts.
 const p=make(s,['pochettes']);assert.equal(p.payload.comptes.length,1);assert.equal(p.payload.comptes[0].ref,'C1');assert.equal(p.payload.pochettes[0].compte,'C1');assert.equal(p.payload.enrichissement.comptes[0].ref,'C1');assert.doesNotMatch(p.json,/hidden-account|C3/);verify(p);
});
