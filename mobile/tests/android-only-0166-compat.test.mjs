import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {richSnapshot,defaultRichScope} from '../src/data/chatGptRich.ts';
import {budgetPrefs} from '../src/data/dailyBudget.ts';
import {emptyData} from '../src/data/repositories.ts';
import {nextPendingSnapshot} from '../src/data/bankPending.ts';
import {validateRich} from '../../chatgpt-mcp/relay/contracts/worker/rich.js';
import {parisDay,validateSnapshot} from '../../chatgpt-mcp/relay/contracts/worker/index.js';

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
 assert.deepEqual(current.payload.capabilities,['batch_classification_v1']);
 assert.doesNotThrow(()=>validateRich(current.payload,{validateSnapshot,parisDay}));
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
