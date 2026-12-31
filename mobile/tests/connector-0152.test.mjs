import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as refresh from '../src/data/localRefresh.ts';
import * as legacy from '../src/data/chatGptExport.ts';
import * as rich from '../src/data/chatGptRich.ts';
import * as sharing from '../src/data/chatGptSharing.ts';
import * as ui from '../src/design/uiProfile.ts';
import {budgetPrefs} from '../src/data/dailyBudget.ts';
const raw=readFileSync(new URL('../src/design/ChatGptConnector.tsx',import.meta.url),'utf8');
const code=ts.transpileModule(raw,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;

// Execute the actual screen's handlers and state transitions with an in-memory
// React hook seam and mocked native bridge; no UI runtime/network/phone data.
function screen({association='active',masked=false,saving=false,failRevocation=false,receiptSent=true,pending=false,failFlush=false,initialMcp=false,applying=false,corrupt=false,relayFailure=false}={}){
 const state=[],effects=[],calls=[],modules={exports:{}};let i=0,tree,service=initialMcp?'mcp':'legacy',command=null,registered=initialMcp,authorized=initialMcp,approved=false,relayRevoked=false,revocations=0;const config={legacy:structuredClone(sharing.initialShareConfiguration),mcp:structuredClone(sharing.initialShareConfiguration)};const slots={legacy:initialMcp?'active':association,mcp:initialMcp?(corrupt?'indisponible':association):'absente'},receiptPending={legacy:initialMcp?false:pending,mcp:initialMcp&&(pending||applying||corrupt)};
 const audit=()=>({relayRevoked,auditAvailable:!corrupt,uncertain:applying||corrupt,receipts:pending?1:0,pending:receiptPending.mcp});
 const React={
  Fragment:'Fragment',
  createElement(type,props,...children){return {type,props:props??{},children};},
  useState(initial){const n=i++;if(!(n in state))state[n]=typeof initial==='function'?initial():initial;return [state[n],v=>{state[n]=typeof v==='function'?v(state[n]):v}]},
  useRef(initial){const n=i++;return state[n]??(state[n]={current:initial})},
  useMemo(f){i++;return f()},
  useEffect(f,deps){const n=i++,last=state[n];if(!last||deps.some((v,j)=>v!==last[j])){state[n]=deps;effects.push(f)}}
 };
 const expectService=(expected)=>{if(expected!==service)throw Error("La connexion a changé");};
 const native={
  status:async()=>slots[service],
  sharingConfiguration:async(expected)=>{expectService(expected);if(service==='mcp'&&slots.mcp==='indisponible')throw Error('Unreadable slot');return JSON.stringify(config[service])},
  setSharingScope:async(raw,expected)=>{expectService(expected);config[service]={...config[service],scope:JSON.parse(raw),automatic:false,status:'off'};return JSON.stringify(config[service])},
  stopAutomaticSharing:async(expected)=>{expectService(expected);config[service].automatic=false;config[service].status='off';return true},
  ownerStatus:async(expected)=>{expectService(expected);assert.equal(service,'mcp');return JSON.stringify({registered,authorized,association:slots.mcp==='révoquée'?'absente':slots.mcp==='indisponible'?'active':slots.mcp})},
  prepareEnrollment:async(regenerate,expected)=>{expectService(expected);calls.push(['prepare',regenerate]);return JSON.stringify({hash:'a'.repeat(64),expires:Date.now()+1800000})},
  activateEnrollment:async(expected)=>{expectService(expected);registered=true;calls.push(['activate']);return true},
  enrollOwner:async(c,expected)=>{expectService(expected);registered=true;calls.push(['enroll',c]);return true},
  inspectOwnerAuthorization:async(c,expected)=>{expectService(expected);assert.ok(registered);calls.push(['inspect',c]);return JSON.stringify({code:c,expiresAt:new Date(Date.now()+300000).toISOString(),scope:['alfred:read','alfred:propose'],clientName:'ChatGPT',redirectUri:'https://chatgpt.com/connector_platform_oauth_redirect'})},
  decideOwnerAuthorization:async(c,allow,proposals,expected)=>{expectService(expected);calls.push(['ownerDecision',c,allow,proposals]);approved=allow;return true},
  pairOwner:async(expected)=>{expectService(expected);assert.ok(authorized);calls.push(['pairOwner']);slots.mcp='active';return true},
  resetOwnerPair:async(expected)=>{expectService(expected);slots.mcp='absente';calls.push(['resetOwner']);return true},
  connectionStatus:async()=>JSON.stringify({service,association:slots[service],pending:receiptPending[service],...(slots[service]==='révoquée'?{retired:audit()}: {})}),
  selectService:async(target,expected)=>{expectService(expected);calls.push(['select',target]);if(receiptPending[service]&&failFlush)throw Error('Accusé en attente');receiptPending[service]=false;config[service].automatic=false;config[target].automatic=false;service=target;return true},
  pair:async(c,expected)=>{expectService(expected);calls.push(['pair',c,service]);if(slots[service]!=='absente')throw Error('exists');slots[service]='active';return true},
  publish:async()=>{calls.push(['legacy']);return 1},
  publishRich:async(doc,proof,expected)=>{expectService(expected);calls.push(['nativeRich']);return Date.now()+86400000},
  readCommand:async(expected)=>{expectService(expected);calls.push(['read']);if(receiptPending[service]&&failFlush)throw Error('Accusé en attente');receiptPending[service]=false;return command?JSON.stringify(command):null},
  validateCommand:async(...a)=>{expectService(a.at(-1));calls.push(['proof',a.at(-2)]);return true},
  commandReceipt:async(id,status,expected)=>{expectService(expected);calls.push(['receipt',id,status]);return JSON.stringify({status,sent:receiptSent})},
  disconnectMcp:async(expected)=>{expectService(expected);assert.equal(service,'mcp');calls.push(['disconnect','mcp']);config.mcp.automatic=false;
   if(failRevocation)throw Error('offline');authorized=false;approved=false;relayRevoked=!relayFailure||++revocations>1;
   const localRetained=!relayRevoked||receiptPending.mcp;slots.mcp=localRetained?'révoquée':'absente';return JSON.stringify({...audit(),accessRevoked:true,localRetained})},
  finishRevokedAssociation:async(expected)=>{expectService(expected);assert.equal(slots.mcp,'révoquée');assert.ok(relayRevoked);calls.push(['finishRevoked']);slots.mcp='absente';receiptPending.mcp=false;return true},
  disconnect:async(expected)=>{expectService(expected);calls.push(['disconnect',service]);if(receiptPending[service]&&failFlush)throw Error('Accusé en attente');config[service].automatic=false;if(failRevocation)throw Error('offline');slots[service]='absente';if(service==='mcp'){authorized=false;approved=false;}return true},
  forgetLocal:async(expected)=>{expectService(expected);calls.push(['forget',service]);if(receiptPending[service])throw Error('Accusé en attente');slots[service]='absente';return true},
 };
 const deps={
  react:React,'react-native':{Platform:{OS:'android'},NativeModules:{AlfredDirectPublish:native,AlfredBudgetExport:{save:()=>{calls.push(['export']);return true}}},Linking:{openURL:async(url)=>{calls.push(['site',url])}}},
  '../data/localRefresh':refresh,'../data/chatGptExport':legacy,'../data/chatGptRich':rich,'../data/chatGptSharing':sharing,'./uiProfile':ui,'./AlertPanel':{BottomSheet:'BottomSheet'},'./components':{Card:'Card',Button:'Button',Link:'Link'},'./Selectors':{Selector:'Selector'},'./nativeTheme':{Text:'Text',TextInput:'TextInput'}
 };
 new Function('require','exports','module',code)(id=>{assert.ok(id in deps,id);return deps[id]},modules.exports,modules);
 const now=new Date(),day=refresh.parisBudgetDay(now),snapshot={
  day,prefs:{...budgetPrefs(null),hideAmounts:masked},data:{
   accounts:[{id:'fixture-account',name:'Compte fictif',type:'checking',currency:'EUR',openingBalanceCents:100000,openingDate:day,savingsRules:[]}],
   pockets:[],allocations:[],transfers:[],recurring:[],transactions:[],
  }
 };
 const props={snapshot,saving,shareRevision:0,afterReceipt:()=>calls.push(['afterReceipt']),exportAccount:async()=>{calls.push(['legacyExport']);return true},publishAccount:async()=>{calls.push(['legacyPublish']);return 1},publishRich:async(scope,expected,accounts,automatic)=>{expectService(expected);assert.equal(accounts,JSON.stringify(['fixture-account']));calls.push(['publish',{...scope},automatic]);config[service]={...config[service],publishedScope:{...scope},lastPublished:Date.now(),automatic,status:automatic?'ready':'off'};return Date.now()+86400000},applyChange:async(scope,cmd,expected)=>{expectService(expected);calls.push(['apply',scope,cmd.id]);return true}};
 function render(){i=0;tree=modules.exports.ChatGptConnector(props);while(effects.length)effects.shift()();return tree}
 function flatten(n){if(Array.isArray(n))return n.flatMap(flatten);if(!n||typeof n!=='object')return [];return [n,...flatten(n.children)]}
 const find=(type,label)=>flatten(tree).find(n=>n.type===type&&(label===undefined||n.props.label===label||n.props.title===label||n.props.accessibilityLabel===label));
 const hasText=(text)=>flatten(tree).some(n=>n.type==='Text'&&n.children.join('').includes(text));
 const flush=async()=>{await new Promise(r=>setImmediate(r));render();await new Promise(r=>setImmediate(r));render()};
 const press=async(label)=>{const n=find('Button',label)??find('Link',label);assert.ok(n,label);assert.ok(!n.props.disabled,'disabled: '+label);(n.props.onPress??n.props.run)();await flush()};
 const set=async(type,label,value)=>{const n=find(type,label);assert.ok(n,label);(n.props.set??n.props.onChangeText)(value);render();await flush()};
 const close=()=>{const n=find('BottomSheet');assert.ok(n);n.props.close();render()};
 render();
 return {props,calls,find,hasText,press,set,close,flush,render,count:type=>flatten(tree).filter(x=>x.type===type).length,setCommand(c){command=c;},slots,receiptPending,native,externalSelect(target){service=target},generation:now.getTime(),config,completeBrowser(){assert.ok(approved);authorized=true;},remount(){state.length=0;effects.length=0;render()}};
}

test('connected entry: one card, settings isolated, explicit review and exact scoped publication, dismissal sends nothing',async()=>{
 const s=screen();await s.flush();assert.equal(s.count('Card'),1);assert.ok(s.hasText('Connecté'));
 assert.equal(s.count('Selector'),0);assert.ok(!s.find('Button','Exporter un instantané JSON'));assert.ok(!s.find('Button','Publier un résumé limité (24 h)'));
 assert.equal(s.calls.length,0);await s.press('Paramètres du partage');assert.equal(s.count('Selector'),2);assert.ok(!s.find('Selector','Comptes d’épargne'));assert.ok(!s.find('Link','Ouvrir Alfred privé'));
 await s.set('Selector','Historique des opérations',0);await s.set('Selector','Noms et libellés','yes');await s.set('Selector','Noms et libellés','no');
 await s.press('Terminer');assert.equal(s.calls.length,0);s.remount();await s.flush();await s.press('Paramètres du partage');assert.equal(s.find('Selector','Historique des opérations').props.value,0);assert.equal(s.find('Selector','Noms et libellés').props.value,'no');await s.press('Terminer');
 await s.press('Actualiser les données partagées');assert.ok(s.find('BottomSheet','Autoriser le partage'));assert.ok(s.hasText('plafond 0 jours'));
 s.close();assert.equal(s.calls.length,0);
 await s.press('Actualiser les données partagées');
 // A rapid repeated press is serialized synchronously, before React re-renders.
 const send=s.find('Button','Publier sur ChatGPT').props.onPress;send();send();await s.flush();
 assert.deepEqual(s.calls,[['publish',{historique:0,libelles:false,epargne:false},false]]);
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
 await s.press('Ouvrir Alfred privé');await s.set('TextInput','Code d’association','fixture-code');s.close();
 await s.press('Associer Alfred');assert.equal(s.find('TextInput','Code d’association').props.value,'');
 await s.set('TextInput','Code d’association','ALFRED1.synthetic-code');await s.press('Confirmer l’association');
 assert.ok(s.hasText('Connecté'));assert.deepEqual(s.calls,[['site','https://alfred-demo-budget-mcp.levelstrawberry4.chatgpt.site'],['pair','ALFRED1.synthetic-code','legacy']]);
});
test('expired, failed remote revocation and local forget remain explicitly distinct',async()=>{
 const s=screen({association:'expirée',failRevocation:true});await s.flush();
 assert.ok(s.hasText('Association expirée'));assert.ok(!s.find('Button','Associer Alfred'));
 await s.press('Retirer l’association expirée');await s.press('Retirer l’association');
 assert.ok(s.hasText('Révocation non confirmée'));await s.press('Oublier l’association locale');
 assert.ok(s.hasText('uniquement la clé et le jeton du téléphone'));await s.press('Effacer uniquement sur le téléphone');
 assert.ok(s.hasText('Non connecté'));assert.ok(s.hasText('ne confirme pas la révocation distante'));
 assert.deepEqual(s.calls,[['disconnect','legacy'],['forget','legacy']]);
});
test('pending proposal preview, rejection and approval remain local and explicit, with no automatic publication',async()=>{
 const s=screen({receiptSent:false});await s.flush();const cmd={scope:rich.defaultRichScope,command:{id:'A'.repeat(22),base:s.generation,expires:Date.now()+600000,action:'creer_pochette',target:'C1',name:'Fixture',cents:1000,rule:'Besoins'}};
 s.setCommand(cmd);await s.press('Demandes à valider');assert.ok(s.hasText('Avant :'));assert.ok(s.hasText('Après :'));s.close();assert.deepEqual(s.calls,[['read'],['proof',false]]);
 await s.press('Demandes à valider');await s.press('Refuser');assert.equal(s.calls.filter(x=>x[0]==='apply').length,0);assert.ok(s.calls.some(x=>x[0]==='receipt'&&x[2]==='rejected'));
 await s.press('Demandes à valider');await s.press('Appliquer cette modification');assert.ok(s.calls.some(x=>x[0]==='apply'));assert.ok(s.calls.some(x=>x[0]==='receipt'&&x[2]==='applied'));assert.ok(s.hasText('Accusé de réception distant non confirmé'));assert.ok(!s.calls.some(x=>x[0]==='publish'));
});

test('Explicit migration preserves legacy, registers device with local digest, validates OAuth then pairs and disconnects only MCP',async()=>{
 const s=screen();await s.flush();assert.ok(s.hasText('Service actif : Site privé historique'));
 await s.press('Changer de connexion');assert.ok(s.find('BottomSheet','Changer de connexion'));assert.equal(s.calls.length,0);
 await s.press('Utiliser Plugin Alfred');assert.ok(s.hasText('Non connecté'));assert.equal(s.slots.legacy,'active');
 assert.ok(!s.find('Button','Associer Alfred'));await s.press('Enregistrer ce téléphone');await s.press('Préparer l’inscription');assert.ok(s.hasText('a'.repeat(64)));await s.press('Activer l’inscription');
 await s.press('Saisir un code ChatGPT');await s.set('TextInput','Code ChatGPT','A'.repeat(22));await s.press('Vérifier le code');
 assert.ok(s.find('BottomSheet','Confirmer l’accès ChatGPT'));assert.equal(s.find('Selector','Propositions de modification').props.value,'no');await s.press('Autoriser');
 assert.ok(!s.find('Button','Associer Alfred'));s.completeBrowser();await s.press('Vérifier la connexion');await s.press('Associer Alfred');
 assert.ok(s.hasText('Connecté'));assert.equal(s.slots.mcp,'active');assert.equal(s.slots.legacy,'active');
 await s.press('Actualiser les données partagées');assert.ok(s.hasText('Comptes concernés : Compte fictif'));
 await s.press('Publier et activer l’actualisation automatique');assert.equal(s.config.mcp.automatic,true);
 assert.ok(s.hasText('Dernier partage confirmé'));
 await s.press('Changer de connexion');await s.press('Utiliser Site privé historique');
 assert.ok(s.hasText('Connecté'));assert.ok(s.hasText('Service actif : Site privé historique'));
 assert.equal(s.config.mcp.automatic,false);
 await s.press('Changer de connexion');await s.press('Utiliser Plugin Alfred');assert.ok(s.hasText('Connecté'));
 await s.press('Déconnecter');await s.press('Retirer l’association');assert.equal(s.slots.mcp,'absente');assert.equal(s.slots.legacy,'active');
 assert.deepEqual(s.calls,[['select','mcp'],['prepare',false],['activate'],['inspect','A'.repeat(22)],['ownerDecision','A'.repeat(22),true,false],['pairOwner'],['publish',{historique:90,libelles:false,epargne:false},true],['select','legacy'],['select','mcp'],['disconnect','mcp']]);
});

test('Pending receipts prevent switching, revocation or forgetting; failure keeps the selected association',async()=>{
 const s=screen({association:'active',pending:true,failFlush:true});await s.flush();
 await s.press('Changer de connexion');await s.press('Utiliser Plugin Alfred');assert.ok(s.hasText('Accusé en attente'));assert.equal(s.slots.legacy,'active');assert.ok(s.hasText('Service actif : Site privé historique'));
 await s.press('Déconnecter');await s.press('Retirer l’association');assert.ok(s.hasText('Révocation non confirmée'));
 await s.press('Oublier l’association locale');await s.press('Effacer uniquement sur le téléphone');assert.ok(s.hasText('Accusé en attente'));assert.equal(s.slots.legacy,'active');assert.equal(s.receiptPending.legacy,true);
 assert.deepEqual(s.calls,[['select','mcp'],['disconnect','legacy'],['forget','legacy']]);
});

test('Expired service exposes pending receipt recovery, then allows safe switch without implicit revocation',async()=>{
 const s=screen({association:'expirée',pending:true});await s.flush();assert.ok(s.find('Button','Vérifier les demandes'));
 await s.press('Vérifier les demandes');assert.equal(s.receiptPending.legacy,false);assert.ok(!s.find('Button','Vérifier les demandes'));
 await s.press('Changer de connexion');await s.press('Utiliser Plugin Alfred');assert.ok(s.hasText('Non connecté'));assert.equal(s.slots.legacy,'expirée');
 assert.deepEqual(s.calls,[['read'],['select','mcp']]);
});

test('Stale authorization callback cannot publish to the newly selected relay after a service change',async()=>{
 const s=screen();await s.flush();await s.press('Actualiser les données partagées');
 const submit=s.find('Button','Publier sur ChatGPT').props.onPress;s.close();
 await s.press('Changer de connexion');await s.press('Utiliser Plugin Alfred');
 submit();await s.flush();assert.deepEqual(s.calls,[['select','mcp']]);
});

test('Native-layer wrong-service guard catches a change before a UI state refresh, including queued publication and receipts',async()=>{
 const s=screen();await s.flush();await s.press('Actualiser les données partagées');
 const submit=s.find('Button','Publier sur ChatGPT').props.onPress;s.externalSelect('mcp');
 submit();await s.flush();assert.equal(s.calls.filter(c=>c[0]==='publish').length,0);assert.ok(s.hasText('La connexion a changé'));
 await assert.rejects(()=>s.native.commandReceipt('A'.repeat(22),'applied','legacy'),/connexion a changé/);
 await assert.rejects(()=>s.native.disconnect('legacy'),/connexion a changé/);
 assert.equal(s.slots.legacy,'active');
});

test('A dismissed sharing or authorization panel cannot approve through a stale callback',async()=>{
 const s=screen();await s.flush();await s.press('Actualiser les données partagées');
 const submit=s.find('Button','Publier sur ChatGPT').props.onPress;s.close();submit();await s.flush();
 assert.ok(!s.calls.some(c=>c[0]==='publish'));
});

test('MCP revokes access despite failed receipts or uncertain applying marker and preserves the local journal until separate confirmation',async()=>{
 for(const mode of [{pending:true,failFlush:true},{applying:true}]){
  const s=screen({initialMcp:true,...mode});await s.flush();await s.press('Déconnecter');await s.press('Retirer l’association');
  assert.equal(s.slots.mcp,'révoquée');assert.equal(s.receiptPending.mcp,true);assert.ok(s.hasText('Accès ChatGPT révoqué'));
  if(mode.applying)assert.ok(s.hasText('Résultat d’une modification incertain'));
  await s.press('Vérifier et terminer le retrait local');s.close();assert.equal(s.slots.mcp,'révoquée');
  await s.press('Vérifier et terminer le retrait local');await s.press('J’ai vérifié, retirer le journal local');
  assert.equal(s.slots.mcp,'absente');assert.equal(s.slots.legacy,'active');assert.deepEqual(s.calls,[['disconnect','mcp'],['finishRevoked']]);
 }
});
test('MCP with unreadable local pair still exposes owner revocation and preserves the unreadable journal',async()=>{
 const s=screen({initialMcp:true,corrupt:true});await s.flush();assert.ok(s.hasText('Service actif : Plugin Alfred'));assert.ok(s.hasText('Connexion indisponible'));
 await s.press('Déconnecter');await s.press('Retirer l’association');assert.equal(s.slots.mcp,'révoquée');assert.ok(s.hasText('journal local est illisible'));
 await s.press('Vérifier et terminer le retrait local');s.close();assert.equal(s.slots.mcp,'révoquée');assert.deepEqual(s.calls,[['disconnect','mcp']]);
});
test('MCP distinguishes authoritative access revoke from failed relay removal and retries without claiming cleanup',async()=>{
 const s=screen({initialMcp:true,relayFailure:true});await s.flush();await s.press('Déconnecter');await s.press('Retirer l’association');
 assert.equal(s.slots.mcp,'révoquée');assert.ok(s.hasText('Retrait du relais non confirmé'));assert.ok(!s.find('Button','Vérifier et terminer le retrait local'));
 await s.press('Réessayer le retrait du relais');await s.press('Retirer l’association');assert.equal(s.slots.mcp,'absente');assert.ok(s.hasText('Accès ChatGPT et partage révoqués'));
 assert.deepEqual(s.calls,[['disconnect','mcp'],['disconnect','mcp']]);
});
