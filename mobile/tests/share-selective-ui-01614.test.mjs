import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as appLinks from '../src/data/chatGptAppLinks.ts';
import * as refresh from '../src/data/localRefresh.ts';
import * as rich from '../src/data/chatGptRich.ts';
import * as sharing from '../src/data/chatGptSharing.ts';
import * as families from '../src/data/shareFamilies.ts';
import * as ui from '../src/design/uiProfile.ts';
import {budgetPrefs} from '../src/data/dailyBudget.ts';
const source=readFileSync(new URL('../src/design/ChatGptConnector.tsx',import.meta.url),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
const label=key=>families.SHARE_FAMILY_LABELS[key];

// Exercise the real Connector handlers using the same scoped projection and
// native configuration contract, without Android, network or real finances.
function screen({scope=rich.defaultRichScope,published=rich.defaultRichScope,masked=false,stale=false,failProjection=false}={}){
 const states=[],effects=[],calls=[],modules={exports:{}};let i=0,tree,projections=0,reminderReads=0;
 let config={scope:structuredClone(scope),publishedScope:structuredClone(published),lastPublished:published?Date.now()-60000:null,automatic:!!published,status:published?'ready':'off'};
 const React={Fragment:'Fragment',createElement:(type,props,...children)=>({type,props:props??{},children}),
  useState(initial){const n=i++;if(!(n in states))states[n]=typeof initial==='function'?initial():initial;return [states[n],v=>{states[n]=typeof v==='function'?v(states[n]):v}]},
  useRef(initial){const n=i++;return states[n]??(states[n]={current:initial})},
  useMemo(f,deps){const n=i++,last=states[n];if(!last||deps.some((v,j)=>v!==last.deps[j]))states[n]={deps,value:f()};return states[n].value;},
  useEffect(f,deps){const n=i++,last=states[n];if(!last||deps.some((v,j)=>v!==last.deps[j])){states[n]={deps};effects.push(()=>{last?.cleanup?.();states[n].cleanup=f()})}},
 };
 const native={connectionStatus:async()=>JSON.stringify({service:'mcp',association:'active',pending:false}),ownerStatus:async()=>JSON.stringify({registered:true,authorized:true,association:'active'}),sharingConfiguration:async()=>JSON.stringify(config),setSharingScope:async(raw,service)=>{assert.equal(service,'mcp');const next=JSON.parse(raw);assert.ok(families.validRichScope(next));config={...config,scope:next,automatic:false,status:'off'};calls.push(['scope',next]);return JSON.stringify(config);}};
 const dependencies={react:React,'react-native':{AppState:{currentState:'active',addEventListener:()=>({remove(){}})},Linking:{},Platform:{OS:'android'},NativeModules:{AlfredDirectPublish:native}},'../data/chatGptAppLinks':{...appLinks,chatGptAppFlow:appLinks.createChatGptAppFlow()},'../data/localRefresh':refresh,'../data/chatGptRich':{...rich,richSnapshot(...a){projections++;if(failProjection)throw Error('Projection indisponible');return rich.richSnapshot(...a)}},'../data/chatGptSharing':sharing,'../data/shareFamilies':families,'./uiProfile':ui,'./ReminderBridge':{remindersAvailable:true,reminderState:async()=>{reminderReads++;return {enabled:true,allowed:true,healthy:true,lead:3};}},'./AlertPanel':{BottomSheet:'BottomSheet'},'./components':{Card:'Card',Button:'Button',Link:'Link',Toggle:'Toggle'},'./Selectors':{Selector:'Selector'},'./nativeTheme':{Text:'Text',TextInput:'TextInput',View:'View'}};
 new Function('require','exports','module',code)(id=>{assert.ok(id in dependencies,id);return dependencies[id]},modules.exports,modules);
 const now=new Date(),day=stale?'2026-01-01':refresh.parisBudgetDay(now),snapshot={day,prefs:{...budgetPrefs(null),hideAmounts:masked},data:{accounts:[{id:'a',name:'Compte fictif confidentiel',type:'checking',currency:'EUR',openingBalanceCents:100000,openingDate:day,savingsRules:[]}],pockets:[],allocations:[],transfers:[],recurring:[],transactions:[1,2].map(n=>({id:'op'+n,accountId:'a',label:'Marchand fictif '+n,date:day,amountCents:-100,source:'manual',status:'booked',pocketAssignments:[]}))}};
 const props={snapshot,saving:false,shareRevision:0,publishRich:async(scope,service,ids,automatic)=>{assert.equal(service,'mcp');calls.push(['publish',scope,ids,automatic]);config={...config,publishedScope:structuredClone(scope),lastPublished:Date.now(),automatic,status:automatic?'ready':'off'};return Date.now()+60000;}};
 function render(){i=0;tree=modules.exports.ChatGptConnector(props);while(effects.length)effects.shift()();return tree;}
 const flatten=n=>Array.isArray(n)?n.flatMap(flatten):(!n||typeof n!=='object'?[]:[n,...flatten(n.children)]);
 const find=(type,name,root=tree)=>flatten(root).find(n=>n.type===type&&(name===undefined||n.props.label===name||n.props.title===name));
 const text=(root=tree)=>flatten(root).filter(n=>n.type==='Text').map(n=>n.children.flat(Infinity).filter(x=>typeof x==='string'||typeof x==='number').join('')).join('\n');
 const flush=async()=>{for(let n=0;n<4;n++){await new Promise(r=>setImmediate(r));render()}};
 const press=async(name,sheet)=>{const container=sheet?find('BottomSheet',sheet):tree;assert.ok(container,sheet);const n=find('Button',name,container)??find('Link',name,container)??find('Toggle',name,container);assert.ok(n,name);assert.ok(!n.props.disabled,'disabled: '+name);(n.props.onPress??n.props.run)();await flush()};
 const close=(title)=>{const n=find('BottomSheet',title);assert.ok(n,title);n.props.close();render();};
 render();return {props,calls,find,text,flush,press,close,render,config:()=>config,projections:()=>projections,reminderReads:()=>reminderReads};
}
const settings='Paramètres du partage',review='Autoriser le partage',update='Actualiser les données partagées';
test('closed card does not build counts; selective settings use real payload counts and explicit scope update without publishing',async()=>{
 const s=screen({scope:{...rich.defaultRichScope,libelles:true}});await s.flush();assert.equal(s.projections(),0);assert.equal(s.reminderReads(),0);
 await s.press(settings);const panel=s.find('BottomSheet',settings);assert.ok(panel);assert.match(s.text(panel),/11\/11 actifs/);assert.match(s.text(panel),/Dernier périmètre confirmé : 11\/11 actifs/);
 assert.equal(s.find('Toggle',label('comptes')).props.subtitle,'1 compte');assert.equal(s.find('Toggle',label('operations')).props.subtitle,'2 opérations');assert.equal(s.find('Toggle',label('rappels')).props.subtitle,'1 état des rappels');
 await s.press(label('comptes'),settings);assert.equal(s.find('Toggle',label('comptes')).props.subtitle,'Exclu du prochain · Encore partagé');assert.equal(s.find('Toggle',label('comptes')).props.selected,false);
 assert.equal(s.find('Toggle',label('operations')).props.subtitle,'2 opérations');assert.equal(s.config().automatic,false);assert.deepEqual(s.config().scope.familles,families.SHARE_FAMILIES.filter(f=>f!=='comptes'));assert.equal(s.config().publishedScope.familles,undefined);
 assert.match(s.text(s.find('BottomSheet',settings)),/10\/11 actifs/);assert.match(s.text(s.find('BottomSheet',settings)),/ancien partage reste accessible/);assert.equal(s.calls.filter(c=>c[0]==='publish').length,0);
 await s.press(update,settings);assert.ok(!s.find('BottomSheet',settings));const confirm=s.find('BottomSheet',review);assert.ok(confirm);assert.match(s.text(confirm),/Opérations : 2 opérations/);assert.doesNotMatch(s.text(confirm),/Comptes et soldes :|Compte fictif confidentiel|Comptes concernés :/);assert.equal(s.calls.filter(c=>c[0]==='publish').length,0);
 s.close(review);await s.flush();assert.equal(s.calls.filter(c=>c[0]==='publish').length,0);
 await s.press(update);await s.press('Publier sur ChatGPT',review);const publication=s.calls.find(c=>c[0]==='publish');assert.deepEqual(publication[1].familles,families.SHARE_FAMILIES.filter(f=>f!=='comptes'));assert.deepEqual(s.config().publishedScope,publication[1]);
});
test('all disabled remains an explicit publishable empty scope, with no count or account-name leak in review',async()=>{
 const s=screen({scope:{...rich.defaultRichScope,libelles:true,familles:[]}});await s.flush();await s.press(settings);const panel=s.find('BottomSheet',settings);assert.match(s.text(panel),/0\/11 actifs/);
 for(const f of families.SHARE_FAMILIES){const toggle=s.find('Toggle',label(f));assert.equal(toggle.props.selected,false);assert.equal(toggle.props.subtitle,'Exclu du prochain · Encore partagé');}
 await s.press(update,settings);const confirm=s.find('BottomSheet',review);assert.ok(confirm);assert.match(s.text(confirm),/Aucune famille sélectionnée/);for(const f of families.SHARE_FAMILIES)assert.ok(!s.text(confirm).includes(label(f)+' :'));
 assert.doesNotMatch(s.text(confirm),/Comptes concernés|Compte fictif confidentiel|plafond/);assert.equal(s.calls.length,0);await s.press('Publier uniquement (arrêter l’automatique)',review);assert.deepEqual(s.calls[0][1].familles,[]);
});
test('masked, stale and unavailable projections never invent count zero or send without an explicit valid review',async()=>{
 for(const options of [{masked:true},{stale:true},{failProjection:true}]){const s=screen(options);await s.flush();await s.press(settings);assert.equal(s.find('Toggle',label('operations')).props.subtitle,'Aperçu indisponible');assert.equal(s.calls.length,0);
  if(options.masked||options.stale){assert.ok(s.find('Button',update,s.find('BottomSheet',settings)).props.disabled);assert.equal(s.projections(),0);}else{await s.press(update,settings);assert.ok(!s.find('BottomSheet',review));assert.match(s.text(),/Projection indisponible/);assert.equal(s.calls.length,0);}
 }
});
