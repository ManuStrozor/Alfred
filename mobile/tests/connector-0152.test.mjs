import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as refresh from '../src/data/localRefresh.ts';
import * as legacy from '../src/data/chatGptExport.ts';
import * as rich from '../src/data/chatGptRich.ts';
import * as ui from '../src/design/uiProfile.ts';
import {budgetPrefs} from '../src/data/dailyBudget.ts';
const raw=readFileSync(new URL('../src/design/ChatGptConnector.tsx',import.meta.url),'utf8');
const code=ts.transpileModule(raw,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;

// Execute the actual screen's handlers and state transitions with an in-memory
// React hook seam and mocked native bridge; no UI runtime/network/phone data.
function screen({association='active',masked=false,saving=false,failRevocation=false,receiptSent=true}={}){
 const state=[],effects=[],calls=[],modules={exports:{}};let i=0,tree,localAssociation=association,command=null;
 const React={
  Fragment:'Fragment',
  createElement(type,props,...children){return {type,props:props??{},children};},
  useState(initial){const n=i++;if(!(n in state))state[n]=typeof initial==='function'?initial():initial;return [state[n],v=>{state[n]=typeof v==='function'?v(state[n]):v}]},
  useRef(initial){const n=i++;return state[n]??(state[n]={current:initial})},
  useEffect(f,deps){const n=i++,last=state[n];if(!last||deps.some((v,j)=>v!==last[j])){state[n]=deps;effects.push(f)}}
 };
 const native={
  status:async()=>localAssociation,
  pair:async(c)=>{calls.push(['pair',c]);localAssociation='active';return true},
  publish:async()=>{calls.push(['legacy']);return 1},
  publishRich:async()=>{calls.push(['nativeRich']);return Date.now()+86400000},
  readCommand:async()=>{calls.push(['read']);return command?JSON.stringify(command):null},
  validateCommand:async(...a)=>{calls.push(['proof',a.at(-1)]);return true},
  commandReceipt:async(id,status)=>{calls.push(['receipt',id,status]);return JSON.stringify({status,sent:receiptSent})},
  disconnect:async()=>{calls.push(['disconnect']);if(failRevocation)throw Error('offline');localAssociation='absente';return true},
  forgetLocal:async()=>{calls.push(['forget']);localAssociation='absente';return true},
 };
 const deps={
  react:React,'react-native':{Platform:{OS:'android'},NativeModules:{AlfredDirectPublish:native,AlfredBudgetExport:{save:()=>{calls.push(['export']);return true}}},Linking:{openURL:async()=>{calls.push(['site'])}}},
  '../data/localRefresh':refresh,'../data/chatGptExport':legacy,'../data/chatGptRich':rich,'./uiProfile':ui,'./AlertPanel':{BottomSheet:'BottomSheet'},'./components':{Card:'Card',Button:'Button',Link:'Link'},'./Selectors':{Selector:'Selector'},'./nativeTheme':{Text:'Text',TextInput:'TextInput'}
 };
 new Function('require','exports','module',code)(id=>{assert.ok(id in deps,id);return deps[id]},modules.exports,modules);
 const now=new Date(),day=refresh.parisBudgetDay(now),snapshot={
  day,prefs:{...budgetPrefs(null),hideAmounts:masked},data:{
   accounts:[{id:'fixture-account',name:'Compte fictif',type:'checking',currency:'EUR',openingBalanceCents:100000,openingDate:day,savingsRules:[]}],
   pockets:[],allocations:[],transfers:[],recurring:[],transactions:[],
  }
 };
 const props={snapshot,saving,exportAccount:async()=>{calls.push(['legacyExport']);return true},publishAccount:async()=>{calls.push(['legacyPublish']);return 1},publishRich:async(scope)=>{calls.push(['publish',{...scope}]);return Date.now()+86400000},applyChange:async(scope,cmd)=>{calls.push(['apply',scope,cmd.id]);return true}};
 function render(){i=0;tree=modules.exports.ChatGptConnector(props);while(effects.length)effects.shift()();return tree}
 function flatten(n){if(Array.isArray(n))return n.flatMap(flatten);if(!n||typeof n!=='object')return [];return [n,...flatten(n.children)]}
 const find=(type,label)=>flatten(tree).find(n=>n.type===type&&(label===undefined||n.props.label===label||n.props.title===label||n.props.accessibilityLabel===label));
 const hasText=(text)=>flatten(tree).some(n=>n.type==='Text'&&n.children.join('').includes(text));
 const flush=async()=>{await new Promise(r=>setImmediate(r));render();await new Promise(r=>setImmediate(r));render()};
 const press=async(label)=>{const n=find('Button',label)??find('Link',label);assert.ok(n,label);assert.ok(!n.props.disabled,'disabled: '+label);(n.props.onPress??n.props.run)();await flush()};
 const set=(type,label,value)=>{const n=find(type,label);assert.ok(n,label);(n.props.set??n.props.onChangeText)(value);render()};
 const close=()=>{const n=find('BottomSheet');assert.ok(n);n.props.close();render()};
 render();
 return {props,calls,find,hasText,press,set,close,flush,render,count:type=>flatten(tree).filter(x=>x.type===type).length,setCommand(c){command=c;},generation:now.getTime()};
}

test('connected entry: one card, settings isolated, explicit review and exact scoped publication, dismissal sends nothing',async()=>{
 const s=screen();await s.flush();assert.equal(s.count('Card'),1);assert.ok(s.hasText('Connecté'));
 assert.equal(s.count('Selector'),0);assert.ok(!s.find('Button','Exporter un instantané JSON'));assert.ok(!s.find('Button','Publier un résumé limité (24 h)'));
 assert.equal(s.calls.length,0);await s.press('Paramètres du partage');assert.equal(s.count('Selector'),3);
 s.set('Selector','Historique des opérations',0);s.set('Selector','Comptes d’épargne','no');
 await s.press('Terminer');assert.equal(s.calls.length,0);
 await s.press('Actualiser les données partagées');assert.ok(s.find('BottomSheet','Autoriser le partage'));assert.ok(s.hasText('Historique : 0 jours'));
 s.close();assert.equal(s.calls.length,0);
 await s.press('Actualiser les données partagées');
 // A rapid repeated press is serialized synchronously, before React re-renders.
 const send=s.find('Button','Publier sur ChatGPT').props.onPress;send();send();await s.flush();
 assert.deepEqual(s.calls,[['publish',{historique:0,libelles:false,epargne:false}]]);
 assert.ok(s.hasText('Données partagées actualisées'));
});
test('mask and saving lock prohibit publication and commands; masking while review is open clears consent',async()=>{
 const s=screen();await s.flush();await s.press('Actualiser les données partagées');const stale=s.find('Button','Publier sur ChatGPT').props.onPress;
 s.props.snapshot={...s.props.snapshot,prefs:{...s.props.snapshot.prefs,hideAmounts:true}};s.render();stale();await s.flush();
 assert.equal(s.calls.length,0);assert.equal(s.count('BottomSheet'),0);assert.ok(s.find('Button','Demandes à valider').props.disabled);
 s.props.snapshot={...s.props.snapshot,prefs:{...s.props.snapshot.prefs,hideAmounts:false}};s.props.saving=true;s.render();
 assert.ok(s.find('Button','Actualiser les données partagées').props.disabled);assert.ok(s.find('Button','Demandes à valider').props.disabled);
});
test('disconnected entry has single pairing path with code erased on dismissal, no automatic publication',async()=>{
 const s=screen({association:'absente'});await s.flush();assert.ok(s.hasText('Non connecté'));assert.equal(s.count('Card'),1);
 assert.ok(!s.find('Button','Actualiser les données partagées'));await s.press('Associer Alfred');
 assert.ok(s.find('BottomSheet','Associer Alfred'));assert.ok(s.find('TextInput','Code d’association').props.secureTextEntry);
 await s.press('Ouvrir Alfred privé');s.set('TextInput','Code d’association','fixture-code');s.close();
 await s.press('Associer Alfred');assert.equal(s.find('TextInput','Code d’association').props.value,'');
 s.set('TextInput','Code d’association','synthetic-code');await s.press('Confirmer l’association');
 assert.ok(s.hasText('Connecté'));assert.deepEqual(s.calls,[['site'],['pair','synthetic-code']]);
});
test('expired, failed remote revocation and local forget remain explicitly distinct',async()=>{
 const s=screen({association:'expirée',failRevocation:true});await s.flush();
 assert.ok(s.hasText('Association expirée'));assert.ok(!s.find('Button','Associer Alfred'));
 await s.press('Retirer l’association expirée');await s.press('Retirer l’association');
 assert.ok(s.hasText('Révocation non confirmée'));await s.press('Oublier l’association locale');
 assert.ok(s.hasText('uniquement la clé et le jeton du téléphone'));await s.press('Effacer uniquement sur le téléphone');
 assert.ok(s.hasText('Non connecté'));assert.ok(s.hasText('ne confirme pas la révocation distante'));
 assert.deepEqual(s.calls,[['disconnect'],['forget']]);
});
test('pending proposal preview, rejection and approval remain local and explicit, with no automatic publication',async()=>{
 const s=screen({receiptSent:false});await s.flush();const cmd={scope:rich.defaultRichScope,command:{id:'A'.repeat(22),base:s.generation,expires:Date.now()+600000,action:'creer_pochette',target:'C1',name:'Fixture',cents:1000,rule:'Besoins'}};
 s.setCommand(cmd);await s.press('Demandes à valider');assert.ok(s.hasText('Avant :'));assert.ok(s.hasText('Après :'));s.close();assert.deepEqual(s.calls,[['read'],['proof',false]]);
 await s.press('Demandes à valider');await s.press('Refuser');assert.equal(s.calls.filter(x=>x[0]==='apply').length,0);assert.ok(s.calls.some(x=>x[0]==='receipt'&&x[2]==='rejected'));
 await s.press('Demandes à valider');await s.press('Appliquer cette modification');assert.ok(s.calls.some(x=>x[0]==='apply'));assert.ok(s.calls.some(x=>x[0]==='receipt'&&x[2]==='applied'));assert.ok(s.hasText('Accusé de réception distant non confirmé'));assert.ok(!s.calls.some(x=>x[0]==='publish'));
});
