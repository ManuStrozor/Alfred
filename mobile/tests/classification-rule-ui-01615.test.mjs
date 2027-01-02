import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as matching from '../src/data/operationMatching.ts';
import {operationData,pendingDisplay} from '../src/data/bankPending.ts';
import {budgetRules,budgetPrefs} from '../src/data/dailyBudget.ts';
import {frenchDate} from '../src/domain/calendar.ts';
import {formatEUR} from '../src/domain/money.ts';
import {operationList} from '../src/design/operationList.ts';
const src=readFileSync(new URL('../JalonDeux.tsx',import.meta.url),'utf8');
// Exercise the real Android editor and entry component, with React hooks and
// common controls replaced by a small in-memory seam. All matching decisions
// use the production domain helpers; no Android runtime or bank access needed.
const raw=src.slice(src.indexOf('function MatcherEditor('),src.indexOf('/** One per-account section'))+'\nexport {MatcherEditor,MatchingPage};';
const code=ts.transpileModule(raw,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS}}).outputText;
const day='2027-01-02',A='eb:'+'A'.repeat(43),B='eb:'+'B'.repeat(43);
const account=id=>({id,name:'Compte '+id.slice(-1),currency:'EUR',type:'checking',openingBalanceCents:10000,openingDate:'2027-01-01',savingsRules:[]});
const tx=(id,extra={})=>({id,accountId:A,date:day,label:'Péage exemple',amountCents:-1240,source:'bank',status:'booked',pocketAssignments:[],...extra});
const data={accounts:[account(A),account(B)],transactions:[tx('current'),tx('prior',{date:'2027-01-01',amountCents:-1320,label:'  PÉAGE EXEMPLE  '}),tx('foreign',{accountId:B}),tx('wrong',{label:'Autre marchand'})],pockets:[],allocations:[],transfers:[],recurring:[]};
const rows=data.accounts.map(account=>({account,view:{pockets:[]}}));
const prefs=budgetPrefs(null);
function harness(component,props){
 const states=[],effects=[],calls=[],modules={exports:{}};let i=0,tree,closed=false;
 const React={Fragment:'Fragment',createElement:(type,props,...children)=>({type,props:props??{},children})};
 const useState=initial=>{const n=i++;if(!(n in states))states[n]=typeof initial==='function'?initial():initial;return [states[n],v=>{states[n]=typeof v==='function'?v(states[n]):v}]};
 const useRef=initial=>{const n=i++;return states[n]??(states[n]={current:initial})};
 const useMemo=f=>{i++;return f();};
 const useEffect=(f,deps)=>{const n=i++,last=states[n];if(!last||deps.some((v,j)=>v!==last[j])){states[n]=deps;effects.push(f)}};
 const controls=['FormPanel','List','Text','View','Selector','Radio','CategoryPicker','Toggle','Link','Button','EmptyState','ListRow','Icon','BottomSheet','SearchField'];
 const deps={React,useState,useRef,useMemo,useEffect,newId:()=> 'rule-test-id',operationData,pendingDisplay,budgetRules,frenchDate,formatEUR,operationList,...matching,s:{heading:{},muted:{},label:{},amount:{},row:{},chips:{}},...Object.fromEntries(controls.map(k=>[k,k]))};
 new Function('exports','module',...Object.keys(deps),code)(modules.exports,modules,...Object.values(deps));
 let save=async(fn,message)=>{await fn({saveOperationMatcher:async(...a)=>calls.push(a)});return true};
 const fullProps={data,day,prefs,saving:false,row:rows[0],save,close:()=>{closed=true},...props};
 function render(){i=0;tree=modules.exports[component](fullProps);while(effects.length)effects.shift()();return tree;}
 const flatten=n=>Array.isArray(n)?n.flatMap(flatten):(!n||typeof n!=='object'?[]:[n,...flatten(n.children)]);
 const find=(type,label)=>flatten(tree).find(n=>n.type===type&&(label===undefined||n.props.label===label||n.props.title===label));
 const text=()=>flatten(tree).filter(n=>n.type==='Text').map(n=>n.children.flat(Infinity).filter(x=>typeof x==='string'||typeof x==='number').join('')).join('\n');
 const press=async(type,label)=>{const n=find(type,label);assert.ok(n,label);assert.ok(!n.props.disabled,'disabled: '+label);await (n.props.onPress??n.props.run)();render();};
 render();return {tree:()=>tree,find,text,press,calls,closed:()=>closed,render,modules};
}

test('new rule opens from the real classification entry, reads existing correspondences only, and the example toggle controls the sole immediate classification',async()=>{
 const entry=harness('MatchingPage',{data,rows,part:'rules',scope:A,presentation:{current:operationData(data,day),reviewIds:[],suggestions:[]}});
 assert.ok(entry.find('Button','Créer une règle automatique'));assert.ok(!entry.find('Button','Créer un rapprochement'));
 await entry.press('Button','Créer une règle automatique');assert.ok(entry.find('FormPanel','Choisir une opération'));
 // Select through the actual list callback and carry its example to editor.
 const pick=(function flatten(n){return Array.isArray(n)?n.flatMap(flatten):(!n||typeof n!=='object'?[]:[n,...flatten(n.children)]);})(entry.tree()).find(n=>n.type==='ListRow'&&n.props.key==='current');
 assert.ok(pick);pick.props.onPress();entry.render();
 const editorNode=entry.find(entry.modules.exports.MatcherEditor);assert.ok(editorNode);assert.equal(editorNode.props.example.id,'current');
 const editor=harness('MatcherEditor',{example:editorNode.props.example});
 assert.ok(editor.find('FormPanel','Nouvelle règle automatique'));assert.match(editor.text(),/Reconnaître/);assert.match(editor.text(),/Même libellé · même compte/);assert.match(editor.text(),/Le montant peut varier/);
 assert.ok(editor.find('Selector','Pochette'));assert.ok(editor.find('Radio','Auto'));assert.equal(editor.find('Toggle','Classer aussi cette opération').props.selected,true);
 await editor.press('Link','Voir les 2 opérations correspondantes');assert.match(editor.text(),/Aperçu uniquement : l’historique n’est pas reclassé/);assert.match(editor.text(),/PÉAGE EXEMPLE/);assert.doesNotMatch(editor.text(),/Autre marchand/);assert.equal(editor.calls.length,0);
 await editor.press('Toggle','Classer aussi cette opération');assert.equal(editor.find('Toggle','Classer aussi cette opération').props.selected,false);
 await editor.press('Button','Enregistrer la règle');assert.equal(editor.calls.length,1);const [rule,saveDay,applyExample]=editor.calls[0];assert.equal(rule.accountId,A);assert.equal(rule.exampleId,'current');assert.equal(rule.criterion,'label');assert.equal(rule.from,day);assert.equal(saveDay,day);assert.equal(applyExample,false);assert.ok(editor.closed());
});
test('mandate condition remains explicit; missing mandate is visible as a review candidate, not an automatic match',async()=>{
 const state={...data,bankMetadata:{current:{mandate_evidence:'M'.repeat(43)}}};
 const editor=harness('MatcherEditor',{data:state,example:state.transactions[0]});
 assert.match(editor.text(),/Même mandat SEPA · même compte/);assert.match(editor.text(),/Même libellé sans mandat confirmé : à vérifier/);
 await editor.press('Link','Voir les 2 opérations correspondantes');assert.match(editor.text(),/Mandat à vérifier/);assert.equal(editor.calls.length,0);
 await editor.press('Button','Enregistrer la règle');assert.equal(editor.calls[0][0].criterion,'mandate');assert.equal(editor.calls[0][0].value,'M'.repeat(43));assert.equal(editor.calls[0][2],true);
});
test('editing a rule and choosing an old history example never implicitly classify prior transactions',async()=>{
 const existing=matching.matcherFrom(data,data.transactions[0],'existing-rule',day,null,'Besoins','Parking');
 const editor=harness('MatcherEditor',{existing});assert.ok(editor.find('FormPanel','Modifier la règle automatique'));assert.ok(!editor.find('Toggle','Classer aussi cette opération'));await editor.press('Button','Enregistrer la règle');assert.equal(editor.calls[0][2],false);assert.equal(editor.calls[0][0].criterion,existing.criterion);assert.equal(editor.calls[0][0].value,existing.value);
 const old=tx('historique',{date:'2026-12-31'}),state={...data,transactions:[old,...data.transactions],bankHistoryOnlyIds:['historique']};
 const history=harness('MatcherEditor',{data:state,example:old});assert.ok(history.find('FormPanel','Nouvelle règle automatique'));assert.ok(!history.find('Toggle','Classer aussi cette opération'));await history.press('Button','Enregistrer la règle');assert.equal(history.calls[0][2],false);
});
test('rule creation excludes an exact condition on the same account even if disabled, but never a mere uncertain mandate match',async()=>{
 const state={...data,transactions:[...data.transactions,tx('mandate-confirmed',{label:'Mandat confirmé'}),tx('mandate-unproven',{label:'Mandat confirmé'}),tx('mandate-different',{label:'Mandat confirmé'}),tx('mandate-other',{accountId:B,label:'Mandat confirmé'})],bankMetadata:{
  'mandate-confirmed':{mandate_evidence:'M'.repeat(43)},'mandate-different':{mandate_evidence:'N'.repeat(43)},'mandate-other':{mandate_evidence:'M'.repeat(43)}
 }};
 const rules=[{...matching.matcherFrom(state,state.transactions[0],'label',day,null),enabled:false},matching.matcherFrom(state,state.transactions.find(t=>t.id==='mandate-confirmed'),'mandate',day,null)];
 const entry=harness('MatchingPage',{data:state,rows,part:'rules',scope:null,prefs:{...prefs,operationMatchers:rules},presentation:{current:operationData(state,day),reviewIds:[],suggestions:[]}});
 await entry.press('Button','Créer une règle automatique');
 const flatten=n=>Array.isArray(n)?n.flatMap(flatten):(!n||typeof n!=='object'?[]:[n,...flatten(n.children)]);
 const picks=flatten(entry.tree()).filter(n=>n.type==='ListRow'&&state.transactions.some(t=>t.id===n.props.key)).map(n=>n.props.key);
 assert.deepEqual(new Set(picks),new Set(['foreign','wrong','mandate-unproven','mandate-different','mandate-other']));
 assert.equal(entry.calls.length,0);
});
