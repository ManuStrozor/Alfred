import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {createTestAccount,recordExpense} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {budgetDistribution} from '../src/data/budgetDistribution.ts';
import {budgetPrefs,budgetPeriod,accountDailyBudget} from '../src/data/dailyBudget.ts';
import {nextPendingSnapshot} from '../src/data/bankPending.ts';
import {chatGptProjection,chatGptAccounts} from '../src/data/chatGptExport.ts';
const day='2026-12-29',now=new Date(day+'T14:00:00.000Z'),read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const prefs=budgetPrefs(null);
async function fixture(){const r=new MemoryAlfredRepository(),a=await createTestAccount(r,'Identité privée A',100000,day),b=await createTestAccount(r,'Identité privée B',24000,day);await saveEnvelope(r,a,{id:'p',name:'Pochette privée',budget:20000,frequency:'monthly',words:[]},day,true);await recordExpense(r,a,'p',5000,'Marchand privé',day,'debit');return {r,a,b,data:await r.loadAll()};}
test('contrat Sites v1 : projection canonique du compte choisi, centimes exacts et aucun identifiant',async()=>{
 const {data,a,b}=await fixture(),p={...prefs,pocketRules:{p:'Besoins'},accountRhythms:{[b]:'week'}};
 const exported=chatGptProjection({data,prefs:p,day},a,now),v=budgetDistribution(data,day,p.pocketRules,{},undefined,a),period=budgetPeriod(data,day),daily=accountDailyBudget(data,a,day,0);
 assert.deepEqual(Object.keys(exported).sort(),['schema_version','devise','genere_le','jour_budget','cycle','disponible_centimes','reserves_centimes','depensees_centimes','total_donut_centimes','jours_restants','marge_journaliere_centimes','rythme_unite','rythme','confort','repartition'].sort());
 assert.equal(exported.genere_le,now.toISOString());assert.deepEqual(exported.cycle,{debut:period.from,fin_exclue:period.end,mois:period.month,estime:period.estimated});
 assert.equal(exported.disponible_centimes,v.remaining);assert.equal(exported.reserves_centimes,v.reserved);assert.equal(exported.depensees_centimes,v.spent);assert.equal(exported.total_donut_centimes,v.total);
 assert.equal(exported.jours_restants,daily.days);assert.equal(exported.marge_journaliere_centimes,daily.margin);assert.equal(exported.rythme_unite,'day');assert.equal(exported.rythme,null);
 assert.deepEqual(exported.repartition,v.slices.map(s=>({regle:s.label,centimes:s.amount,reserves_centimes:s.reserved,depensees_centimes:s.spent})));
 const json=JSON.stringify(exported);assert.doesNotMatch(json,/Identité privée|Pochette privée|Marchand privé|accountId|openingBalanceCents|merchantPatterns|externalId|transactions|allocation|iban|salaire/i);
 assert.ok(!json.includes(a)&&!json.includes(b));assert.equal(chatGptProjection({data,prefs:p,day},b,now).disponible_centimes,24000);assert.equal(chatGptProjection({data,prefs:p,day},b,now).rythme_unite,'week');
});
test('refus du masquage, du jour périmé, d’un compte caché, exclu ou absent ; aucun remplacement silencieux',async()=>{
 const {data,a,b}=await fixture();const make=(nextPrefs= prefs,nextData=data)=>({data:nextData,prefs:nextPrefs,day});
 for(const p of [{...prefs,hideAmounts:true},{...prefs,uiProfile:{version:1,theme:'dark',hideAmounts:true,hideNavLabels:false,recent:5,reduceMotion:false}}])assert.throws(()=>chatGptProjection(make(p),a,now),/masquage/);
 assert.throws(()=>chatGptProjection(make(),a,new Date('2026-12-29T23:30:00Z')),/actualise/);
 assert.deepEqual(chatGptAccounts(make({...prefs,hiddenAccountIds:[a]})).map(x=>x.id),[b]);
 assert.throws(()=>chatGptProjection(make({...prefs,hiddenAccountIds:[a]}),a,now));
 assert.throws(()=>chatGptProjection(make(prefs,{...data,accounts:data.accounts.map(x=>x.id===a?{...x,excludedFromBudget:true}:x)}),a,now));
 assert.throws(()=>chatGptProjection(make(),'absent',now));
});
test('solde bancaire non vérifié ou ancien refusé, lecture effective du jour autorisée, épargne refusée',async()=>{
 const {data}=await fixture(),id='eb:'+'A'.repeat(43),account={...data.accounts[0],id,name:'Banque privée',openingBalanceCents:0};
 const base={...data,accounts:[account],pockets:[],allocations:[],transactions:[]},ref={balanceType:'ITBD',amountCents:50000,asOf:day,observedAt:now.toISOString()};
 for(const [d,a] of [[base,account],[{...base,bankBalanceReferences:{[id]:{...ref,observedAt:'2026-12-28T14:00:00Z'}}},account],[{...base,accounts:[{...account,type:'bank_savings'}],bankBalanceReferences:{[id]:ref}},account]])assert.deepEqual(chatGptAccounts({data:d,prefs,day}),[]);
 const valid={...base,bankBalanceReferences:{[id]:ref}};
 assert.equal(chatGptProjection({data:valid,prefs,day},id,now).disponible_centimes,50000);
});
test('autorisation provisoire et comptabilisation : aucun double comptage dans instantané',()=>{
 const id='eb:'+'B'.repeat(43),ref='C'.repeat(43),observedAt=now.toISOString(),row={reference:ref,date:day,label:'Marchand privé',cents:-5000,metadata:{}};
 const account={id,name:'Banque fictive',type:'checking',currency:'EUR',openingDate:'2026-12-01',openingBalanceCents:0,savingsRules:[]};
 const balance={balanceType:'ITBD',amountCents:100000,asOf:day,observedAt};
 const base={accounts:[account],pockets:[],allocations:[],transactions:[],transfers:[],recurring:[],bankBalanceReferences:{[id]:balance},bankPending:{[id]:nextPendingSnapshot(undefined,{status:'complete',rows:[row],observedAt})}};
 const booked={...base,transactions:[{id:'one',accountId:id,externalId:ref,date:day,label:'Marchand privé',status:'booked',source:'bank',amountCents:-5000,pocketAssignments:[]}],bankBalanceReferences:{[id]:{...balance,amountCents:95000}}};
 const make=data=>chatGptProjection({data,prefs,day},id,now);
 assert.deepEqual(make(base),make(booked));assert.equal(make(base).disponible_centimes,95000);
});
test('reste négatif signé et véritable zéro ; limites strictes de cents et cycle du Site',async()=>{
 const r=new MemoryAlfredRepository(),a=await createTestAccount(r,'Vide',0,day),b=await createTestAccount(r,'Déficit',-1000,day),data=await r.loadAll();
 const make=id=>chatGptProjection({data,prefs,day},id,now);
 assert.equal(make(a).disponible_centimes,0);assert.equal(make(a).total_donut_centimes,0);assert.equal(make(b).disponible_centimes,-1000);assert.equal(make(b).repartition.find(x=>x.regle==='Reste').centimes,-1000);assert.equal(make(b).total_donut_centimes,0);assert.equal(make(b).marge_journaliere_centimes,Math.floor(-1000/make(b).jours_restants));
 const enormous={...data,accounts:data.accounts.map(x=>x.id===a?{...x,openingBalanceCents:1e12+1}:x)};assert.throws(()=>chatGptProjection({data:enormous,prefs,day},a,now));
});
test('raccordement explicite : consentement, sélecteur système, aucun transport automatique ni permission de stockage',()=>{
 const p=read('src/design/ChatGptConnector.tsx'),n=read('native/export/AlfredExportPackage.java'),j=read('JalonDeux.tsx'),manifest=read('app.json'),plugin=read('plugins/withAlfredExport.js');
 assert.doesNotMatch(p,/label="Enregistrer le fichier JSON"|title="Autoriser l’export"/);assert.match(p,/export async function saveChatGptDocument/);assert.match(p,/chatGptProjection\(snapshot,accountId,new Date\(\)\)/);
 assert.match(n,/Intent.ACTION_CREATE_DOCUMENT/);assert.match(n,/Intent.CATEGORY_OPENABLE/);assert.match(n,/intent.setType\("application\/json"\)/);assert.match(n,/alfred-budget.json/);assert.match(n,/resultCode!=Activity.RESULT_OK/);assert.match(n,/if\(!fresh\(document\)\)/);assert.match(n,/openOutputStream\(uri,"wt"\)/);assert.doesNotMatch(n,/Log\.|HttpURLConnection|https?:|getExternalStorageDirectory/);
 assert.match(manifest,/withAlfredExport/);assert.doesNotMatch(manifest,/WRITE_EXTERNAL_STORAGE|READ_EXTERNAL_STORAGE/);assert.match(plugin,/AlfredExportPackage/);assert.match(j,/section==='chatgpt-connection'/);assert.doesNotMatch(j,/saveChatGptDocument|exportChatGptAccount/);assert.match(j,/publishChatGptRich\(await lifecycle.current.refresh\(\),scope,service,accounts,automatic\)/);
});
