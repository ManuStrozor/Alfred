import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {DatabaseSync} from 'node:sqlite';
import {LiveRepository} from '../src/data/liveBank.ts';
import {richSnapshot,defaultRichScope} from '../src/data/chatGptRich.ts';
import {chatGptAccounts,datedBankReference} from '../src/data/chatGptExport.ts';
import {budgetPrefs} from '../src/data/dailyBudget.ts';
import {emptyData} from '../src/data/repositories.ts';
import {parisBudgetDay,refreshLocalBudget} from '../src/data/localRefresh.ts';
import {createBudgetProjection,nextPendingSnapshot} from '../src/data/bankPending.ts';
import {accountDistributions,homeMetrics,forecastPresentation} from '../src/design/presentationProjection.ts';
import {validateRich,richRead} from '../../chatgpt-relay/site-v5/worker/rich.js';
import {parisDay,validateSnapshot} from '../../chatgpt-relay/site-v5/worker/index.js';

const now=new Date('2027-01-01T23:16:00.000Z'),day='2027-01-02';
const main='eb:synthetic-A',unknown='eb:synthetic-B';
const a=(id,extra={})=>({id,name:'Compte fictif '+id,type:'checking',currency:'EUR',openingDate:'2026-12-01',openingBalanceCents:0,savingsRules:[],...extra});
const reference={amountCents:65000,asOf:'2027-01-01',observedAt:'2027-01-01T22:13:00.000Z',balanceType:'ITBD'};
const tx=(id,accountId,date,amountCents,extra={})=>({id,accountId,date,amountCents,status:'booked',source:'bank',label:'Opération fictive',pocketAssignments:[],...extra});
const oldPublication={enriched:true,reminders:null};
const publication={...oldPublication,revision:2};
const scope={...defaultRichScope,historique:30};
const fixture=()=>({day,prefs:{...budgetPrefs(null),paydaySchedule:{accountId:main,dayOfMonth:28,linkedCreditId:'pay'},pocketRules:{rent:'Besoins'}},data:{...emptyData(),accounts:[a(main),a(unknown)],salary:{accountId:main,monthlyCents:240000},transactions:[tx('pay',main,'2026-12-24',240000,{label:'Salaire'}),tx('spent',main,'2027-01-01',-1700)],pockets:[{id:'rent',accountId:main,name:'Pochette fictive',color:'#abcdef',budgetCents:20000,budgetFrequency:'monthly'}],allocations:[{id:'alloc-1',pocketId:'rent',amountCents:20000,date:'2026-12-24',source:'manual'}],renewals:[{accountId:main,month:'2027-01',day:'2026-12-24',until:'2027-01-28',pockets:[{id:'rent',target:20000,rawFunding:20000}],previousToday:[],salaryCreditId:'pay'}],bankBalanceReferences:{[main]:{...reference}}}});
const make=(s=fixture(),p=publication,time=now)=>richSnapshot(s,scope,time,true,p);
const validate=p=>validateRich(JSON.parse(p.json),{validateSnapshot,parisDay});
const digest=s=>createHash('sha256').update(s).digest('hex');

test('previous day bank observation remains usable for the local January 2 budget after Paris midnight; current dashboard/calculation/outlook parity',()=>{
 const s=fixture(),p=make(s),before=structuredClone(s);
 assert.equal(parisBudgetDay(now),day);assert.equal(parisBudgetDay(new Date(reference.observedAt)),'2027-01-01');
 const nativeView=createBudgetProjection(s.data,s.day,{excludeUnavailable:true,schedule:s.prefs.paydaySchedule});
 const local=accountDistributions(s.data,s.day,s.prefs,nativeView)(main),metrics=homeMetrics(s.data,s.day,new Set([main]),s.prefs,nativeView).get(main);
 const current=forecastPresentation(s.data,s.day,7,s.prefs.paydaySchedule,nativeView).projected[0].rows.find(r=>r.id===main);
 assert.equal(p.payload.comptes[0].solde_centimes,reference.amountCents);
 assert.equal(p.payload.comptes[0].observe_le,reference.observedAt);
 assert.equal(p.payload.enrichissement.comptes[0].solde_date,reference.asOf);assert.equal(p.payload.enrichissement.comptes[0].solde_origine,'bancaire');
 assert.equal(p.payload.comptes[0].budget.disponible_centimes,local.remaining);assert.equal(local.remaining,45000);
 assert.equal(p.payload.comptes[0].budget.marge_journaliere_centimes,metrics.margin);
 assert.equal(p.payload.comptes[0].budget.jours_restants,26);
 assert.equal(p.payload.enrichissement.comptes[0].rythme_initial_centimes,Math.round(metrics.initialPace));
 assert.ok(p.payload.enrichissement.comptes[0].rythme_initial_centimes>0);
 const first=p.payload.enrichissement.previsionnel.find(x=>x.compte==='C1');assert.equal(first.disponible_centimes,current.available);assert.equal(first.disponible_centimes,45000);
 assert.equal(p.payload.comptes[1].solde_centimes,null);assert.equal(p.payload.comptes[1].budget,null);assert.equal(p.payload.comptes[1].observe_le,null);
 assert.equal(p.payload.enrichissement.comptes[1].solde_origine,null);assert.equal(p.payload.enrichissement.comptes[1].rythme_initial_centimes,null);assert.equal(p.payload.enrichissement.previsionnel.find(x=>x.compte==='C2').debut,'2027-01-28');
 assert.equal(datedBankReference(s,s.data.accounts[0],now).asOf,'2027-01-01');assert.equal(chatGptAccounts(s,now).length,1);assert.deepEqual(s,before);
});

test('same corrected mode during summer DST midnight; an old observation is never cast to fresh or redated',()=>{
 const s=fixture();s.day='2027-06-02';const time=new Date('2027-06-01T22:02:00.000Z');
 s.data.bankBalanceReferences[main]={...reference,asOf:'2027-06-01',observedAt:'2027-06-01T21:59:00Z'};
 assert.equal(parisBudgetDay(time),s.day);assert.equal(parisBudgetDay(new Date(s.data.bankBalanceReferences[main].observedAt)),'2027-06-01');
 const p=make(s,publication,time);assert.ok(p.payload.comptes[0].budget);assert.equal(p.payload.comptes[0].observe_le,'2027-06-01T21:59:00Z');assert.equal(p.payload.enrichissement.comptes[0].solde_date,'2027-06-01');
});

test('missing, future, malformed or ambiguous bank references remain unavailable, never zero; local exact zero still valid',()=>{
 for(const invalid of [null,{...reference,balanceType:'OTHR'},{...reference,observedAt:'2027-01-01T23:30:00Z'},{...reference,observedAt:'2027-01-02T00:00:00Z'},{...reference,observedAt:'bad'},{...reference,observedAt:'2027-01-01'},{...reference,asOf:'2027-01-03'},{...reference,asOf:'2027-01-02'},{...reference,asOf:'2027-01-99'},{...reference,amountCents:1e12+1}]){
  const s=fixture();if(invalid)s.data.bankBalanceReferences[main]=invalid;else delete s.data.bankBalanceReferences[main];
  // Outside safe integer bounds / impossible calendar dates are invalidated in
  // the account summary (the underlying budget still refuses overflow).
  const p=make(s);assert.equal(p.payload.comptes[0].solde_centimes,null,JSON.stringify(invalid));assert.equal(p.payload.comptes[0].observe_le,null);assert.equal(p.payload.comptes[0].budget,null);
  assert.equal(p.payload.enrichissement.comptes[0].solde_date,null);assert.equal(p.payload.enrichissement.comptes[0].rythme_initial_centimes,null);
  assert.ok(!p.payload.enrichissement.previsionnel.some(x=>x.compte==='C1'&&x.debut<='2027-01-02'&&x.fin_exclue>'2027-01-02'));
 }
 const s=fixture();s.data.accounts.push(a('manual-zero'));
 s.data.bankBalanceReferences[main]={...reference,amountCents:0};
 const p=make(s);assert.equal(p.payload.comptes.find(x=>x.ref==='C1').solde_centimes,0);
 assert.equal(p.payload.comptes.find(x=>x.ref==='C1').budget.disponible_centimes,-20000);
 const manual=p.payload.comptes.at(-1);assert.equal(manual.solde_centimes,0);assert.equal(manual.observe_le,now.toISOString());assert.equal(manual.budget.disponible_centimes,0);assert.equal(p.payload.enrichissement.comptes.at(-1).solde_origine,'registre_local');
});

test('BOOK pending cash is debited once; bank available balance already includes it; consent still excludes hidden/excluded/savings accounts',()=>{
 for(const balanceType of ['ITBD','ITAV']){
  const s=fixture(),referenceId='T'.repeat(43),read={status:'complete',rows:[{reference:referenceId,date:'2027-01-01',label:'Fictif',cents:-1000,metadata:{}}],observedAt:reference.observedAt};
  s.data.bankPending={[main]:nextPendingSnapshot(undefined,read)};s.data.bankBalanceReferences[main]={...reference,balanceType};
  s.data.accounts.push(a('hidden'),a('excluded',{excludedFromBudget:true}),a('saving',{type:'bank_savings'}));s.prefs.hiddenAccountIds=['hidden'];
  const p=make(s),account=p.payload.comptes.find(x=>x.ref==='C1');
  assert.equal(account.budget.disponible_centimes,balanceType==='ITBD'?44000:45000);assert.equal(p.payload.comptes.length,3);assert.equal(p.payload.comptes.find(x=>x.hors_budget).budget,null);
  assert.ok(!p.json.includes('saving')&&!p.json.includes('hidden'));
 }
});

test('real SQLite import: OTHR excluded by default; only the persisted explicit inclusion shares known cash, not invented bank-date evidence',async()=>{
 const db=new DatabaseSync(':memory:'),io={execAsync:async s=>db.exec(s),runAsync:async(s,args=[])=>db.prepare(s).run(...args),getAllAsync:async(s,args=[])=>db.prepare(s).all(...args),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}};
 try{
  const r=new LiveRepository(io);await r.enableLive();
  const statement={key:'Q'.repeat(43),accountName:'Compte fictif',currency:'EUR',institution:'Banque fictive',from:'2026-12-01',asOf:'2027-01-01',balance:30000,entries:[],balanceType:'OTHR',balanceKind:'other',observedAt:reference.observedAt,referenceDateKnown:false};
  await r.importStatement(statement);let snapshot=await refreshLocalBudget(r,day),account=snapshot.data.accounts[0];assert.equal(account.excludedFromBudget,true);
  let p=make(snapshot);assert.equal(p.payload.comptes[0].budget,null);assert.equal(p.payload.comptes[0].solde_centimes,null);assert.equal(p.payload.enrichissement.comptes[0].solde_origine,null);
  // The account UI uses this same persisted mutation only after its cash confirmation.
  await r.updateAccount({...account,excludedFromBudget:false});
  const restarted=new LiveRepository(io);await restarted.enableLive();snapshot=await refreshLocalBudget(restarted,day);account=snapshot.data.accounts[0];assert.equal(account.excludedFromBudget,false);
  p=make(snapshot);assert.equal(p.payload.comptes[0].budget.disponible_centimes,30000);assert.equal(p.payload.comptes[0].observe_le,reference.observedAt);assert.equal(p.payload.enrichissement.comptes[0].solde_origine,'liquidites_confirmees');assert.equal(p.payload.enrichissement.comptes[0].solde_date,null);
  const out=validate(p);assert.equal(richRead('expliquer_donut_importe',{},out,{}).comptes[0].details.solde_origine,'liquidites_confirmees');
  // Exact old proof policy for the very same confirmed OTHR remains unchanged.
  const old=make(snapshot,oldPublication);assert.equal(old.payload.comptes[0].solde_centimes,null);assert.equal(old.payload.comptes[0].budget,null);assert.equal(old.payload.enrichissement.comptes[0].solde_origine,undefined);
  // Missing confirmation or reference-date evidence does not authorize an OTHR amount.
  const missing=structuredClone(snapshot);delete missing.data.accounts[0].excludedFromBudget;assert.equal(make(missing).payload.comptes[0].budget,null);
  const noDate=structuredClone(snapshot);delete noDate.data.bankBalanceReferences[account.id].referenceDateKnown;assert.equal(make(noDate).payload.comptes[0].budget,null);
  const withDate=structuredClone(snapshot);withDate.data.bankBalanceReferences[account.id].referenceDateKnown=true;assert.equal(make(withDate).payload.enrichissement.comptes[0].solde_date,'2027-01-01');
  const saving=structuredClone(snapshot);saving.data.accounts[0].type='bank_savings';const savings=richSnapshot(saving,{...scope,epargne:true},now,true,publication);assert.equal(savings.payload.comptes[0].budget,null);assert.equal(savings.payload.comptes[0].solde_centimes,null);
 }finally{db.close();}
});

test('0.16.5 and older command publication documents are byte-equivalent to the prior strict same-day code',()=>{
 const s=fixture(),legacy=make(s,oldPublication),unenriched=make(s,{enriched:false,reminders:null});
 assert.equal(legacy.payload.comptes[0].budget,null);assert.equal(legacy.payload.enrichissement.comptes[0].rythme_initial_centimes,null);
 assert.equal(digest(legacy.json),'1dff0d9048881a43cecfdaf64675820694764684bada1c4fa5c1daadaefa69c8');assert.equal(digest(legacy.proof),'07e884864eb3264c532c4baa3e402bafbcc613747ce35b7317ea8588a25d161f');
 assert.equal(digest(unenriched.json),'5355e34e964708377de0c2a41db5586a50dfc1ec38230d18a19e0a3bc0cf324b');assert.equal(digest(unenriched.proof),'07e884864eb3264c532c4baa3e402bafbcc613747ce35b7317ea8588a25d161f');
 const p=make(s);assert.equal(p.proof,legacy.proof);assert.notEqual(p.json,legacy.json);
});

test('new wire publication validates and both MCP read tools retain the old bank observation instead of calling it real-time',()=>{
 const p=make(),v=validate(p),records=[richRead('consulter_budget_importe',{},v,{instantane_ancien:false}),richRead('expliquer_donut_importe',{},v,{instantane_ancien:false})];
 for(const r of records){assert.equal(r.instantane_ancien,false);assert.equal(r.comptes[0].observe_le,reference.observedAt);assert.equal(r.comptes[0].details.solde_date,reference.asOf);assert.match(r.message_fraicheur,/ne signifie pas une lecture bancaire récente/);}
 // Contradictory balance timestamps and missing observations must never be
 // accepted as a revision 2 budget. The sender's encrypted date isn't proof.
 for(const mutate of [v=>{v.comptes[0].observe_le=null},v=>{v.comptes[0].solde_centimes=null},v=>{v.comptes[0].observe_le='2027-01-01T23:30:00Z'},v=>{v.comptes[1].budget=v.comptes[0].budget},v=>{v.enrichissement.comptes[0].solde_origine=null},v=>{v.enrichissement.comptes[0].solde_date=null},v=>{v.enrichissement.comptes.pop()}]){
  const x=structuredClone(v);mutate(x);assert.throws(()=>validateRich(x,{validateSnapshot,parisDay}));
 }
});


test('a legacy pending keyword association preceding activation is deliberately not reconstructible: native proof mismatch requires republication, never an old automatic assignment',async()=>{
 const id='eb:synthetic',day='2027-01-02',now=new Date('2027-01-02T10:00:00Z'),reference='A'.repeat(43),observedAt='2027-01-02T09:00:00Z';
 const data={...emptyData(),accounts:[{id,name:'Fictif',type:'checking',currency:'EUR',openingDate:'2026-12-01',openingBalanceCents:0,savingsRules:[]}],pockets:[{id:'p',accountId:id,name:'Pocket',color:'#abcdef',budgetCents:30000,budgetFrequency:'monthly',merchantPatterns:['Fictif'],commitment:{kind:'other',firstDue:day,since:day,frequency:'monthly',interval:1,rates:[{from:day,amountCents:30000}]}}],bankBalanceReferences:{[id]:{amountCents:100000,asOf:day,observedAt,balanceType:'ITBD'}},bankPending:{[id]:nextPendingSnapshot(undefined,{status:'complete',observedAt,rows:[{reference,date:'2027-01-01',cents:-30000,label:'Fictif',metadata:{}}]})}};
 const snapshot={day,prefs:budgetPrefs(null),data},before=structuredClone(snapshot),scope={...defaultRichScope,historique:30},published={enriched:true,reminders:null};
 // Golden digests from the actual 0.16.5 richSnapshot at 8d438bb on this
 // synthetic fixture. It published pending O1 automatically attached to P1
 // although the pending date preceded the pocket's activation. Persisted
 // local state has not changed; the unsafe inferred association has.
 const oldLocalDigest='8zZlTXdbrTcNym6Cc81btioANb_g3cfmq_TyNwmk0ZY',oldHashProjection='RADCJB6RWEn0GozE-lvNaOWJPkEuZXDlHNL_1ZsnFd0';
 const hash=v=>createHash('sha256').update(v).digest('base64url');
 const nativeHash=(document,proof)=>hash(document+'|'+proof);
 const current=richSnapshot(snapshot,scope,now,true,published);
 assert.equal(current.payload.operations[0].ref,'O1');
 assert.equal(current.payload.operations[0].statut,'pending');
 assert.deepEqual(current.payload.operations[0].pochettes,[]);
 assert.equal(hash(current.proof),oldLocalDigest);
 assert.notEqual(nativeHash(current.json,current.proof),oldHashProjection);
 // The actual Java gate authenticates document AND proof, never the local
 // digest alone, and checks them before writing the APPLYING marker.
 const native=readFileSync(new URL('../native/direct/AlfredDirectPackage.java',import.meta.url),'utf8');
 assert.match(native,/d.update\(raw\);d.update\(\(byte\)'\|'\);d.update\(local\)/);
 for(const [start,end] of [['validateCommand','validateBatchCommand'],['validateBatchCommand','commandReceipt']]){
  const body=native.slice(native.indexOf('@ReactMethod public void '+start+'('),native.indexOf('@ReactMethod public void '+end+'('));
  const guard=body.indexOf('!hashProjection(document,proof).equals(data.optString("rich_digest"))');
  assert.ok(guard>=0&&guard<body.indexOf('data.put("applying_command"'));
  assert.match(body.slice(guard),/\)\)\{promise.resolve\(false\);return;\}/);
 }
 // Execute the production connector's validate function; substitute only
 // its native seam with the recorded version-0.16.5 digest gate and a pure
 // preview. Both viewing the command and attempting a commit must conflict.
 const connector=readFileSync(new URL('../src/design/ChatGptConnector.tsx',import.meta.url),'utf8');
 const validateSource=connector.slice(connector.indexOf('export async function validateChatGptCommand('),connector.indexOf('export async function validateChatGptBatch('));
 const js=ts.transpileModule(validateSource,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
 let calls=[],applying=false;const direct={validateCommand:async(_id,generation,document,proof,commit,service)=>{
  calls.push({generation,commit,service});
  const matches=generation===now.getTime()&&nativeHash(document,proof)===oldHashProjection;
  if(matches&&commit)applying=true;
  return matches;
 }};
 const validateCommand=new Function('direct','richSnapshot','previewChange','legacyPublication','parisBudgetDay','exports',js+'\nreturn exports.validateChatGptCommand;')(direct,richSnapshot,()=>({run(){throw Error('Must never run an old command');}}),published,()=>day,{});
 const cmd={id:'B'.repeat(22),base:now.getTime(),expires:now.getTime()+300000,action:'classer_operation',target:'O1',rule:'Besoins',category:null};
 for(const commit of [false,true])await assert.rejects(validateCommand(snapshot,scope,cmd,commit,'mcp',true,published),/Republie ton budget/);
 assert.equal(applying,false);
 assert.deepEqual(calls.map(x=>x.commit),[false,true]);
 assert.deepEqual(snapshot,before);
});
