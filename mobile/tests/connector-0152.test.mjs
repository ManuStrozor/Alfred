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
const raw=readFileSync(new URL('../src/design/ChatGptConnector.tsx',import.meta.url),'utf8');
const code=ts.transpileModule(raw,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;

// Execute the actual screen's handlers and state transitions with an in-memory
// React hook seam and mocked native bridge; no UI runtime/network/phone data.
function screen({association='active',masked=false,saving=false,failRevocation=false,receiptSent=true,pending=false,failFlush=false,initialMcp=true,applying=false,corrupt=false,relayFailure=false,legacyJournal=false,oldNative=false,batch=false,unknownReceipt=false,siteFlow=false,initialOwner=initialMcp}={}){
 const state=[],effects=[],calls=[],proofDocs=[],modules={exports:{}};let appState='active',foregroundHandler=null;const localFlow=appLinks.createChatGptAppFlow();let i=0,tree,service=oldNative?'legacy':'mcp',command=null,registered=initialOwner,authorized=initialMcp,approved=false,relayRevoked=false,revocations=0;
 const config={mcp:structuredClone(sharing.initialShareConfiguration)};
 const slots={mcp:initialMcp?(corrupt?'indisponible':association):'absente'},receiptPending={mcp:initialMcp&&(pending||applying||corrupt)};
 const audit=()=>({relayRevoked,auditAvailable:!corrupt,uncertain:applying||corrupt,receipts:pending?1:0,pending:receiptPending.mcp});
 const React={
  Fragment:'Fragment',
  createElement(type,props,...children){return {type,props:props??{},children};},
  useState(initial){const n=i++;if(!(n in state))state[n]=typeof initial==='function'?initial():initial;return [state[n],v=>{state[n]=typeof v==='function'?v(state[n]):v}]},
  useRef(initial){const n=i++;return state[n]??(state[n]={current:initial})},
  useMemo(f){i++;return f()},
  useEffect(f,deps){const n=i++,last=state[n];if(!last||deps.some((v,j)=>v!==last[j])){state[n]=deps;effects.push(f)}}
 };
 const expectService=(expected)=>{if(expected!=='mcp'||expected!==service)throw Error("La connexion a changé");};
 const native={
  sharingConfiguration:async(expected)=>{expectService(expected);if(service==='mcp'&&slots.mcp==='indisponible')throw Error('Unreadable slot');return JSON.stringify(config[service])},
  setSharingScope:async(raw,expected)=>{expectService(expected);config[service]={...config[service],scope:JSON.parse(raw),automatic:false,status:'off'};return JSON.stringify(config[service])},
  stopAutomaticSharing:async(expected)=>{expectService(expected);config[service].automatic=false;config[service].status='off';return true},
  ownerStatus:async(expected)=>{expectService(expected);assert.equal(service,'mcp');return JSON.stringify({registered,authorized,association:slots.mcp==='révoquée'?'absente':slots.mcp==='indisponible'?'active':slots.mcp})},
  prepareEnrollment:async(regenerate,expected)=>{expectService(expected);calls.push(['prepare',regenerate]);return JSON.stringify({hash:'a'.repeat(64),expires:Date.now()+1800000})},
  activateEnrollment:async(expected)=>{expectService(expected);registered=true;calls.push(['activate']);return true},
  enrollOwner:async(c,expected)=>{expectService(expected);registered=true;calls.push(['enroll',c]);return true},
  inspectOwnerAuthorization:async(c,expected)=>{expectService(expected);assert.ok(registered);calls.push(['inspect',c]);return JSON.stringify({code:c,expiresAt:new Date(Date.now()+300000).toISOString(),scope:['alfred:read','alfred:propose'],clientName:siteFlow?appLinks.CHATGPT_CLIENT:'ChatGPT',redirectUri:siteFlow?appLinks.CHATGPT_CALLBACK:'https://chatgpt.com/connector_platform_oauth_redirect'})},
  decideOwnerAuthorization:async(c,allow,proposals,expected)=>{expectService(expected);calls.push(['ownerDecision',c,allow,proposals]);approved=allow;return true},
  pairOwner:async(expected)=>{expectService(expected);assert.ok(authorized);calls.push(['pairOwner']);slots.mcp='active';return true},
  resetOwnerPair:async(expected)=>{expectService(expected);slots.mcp='absente';calls.push(['resetOwner']);return true},
  connectionStatus:async()=>JSON.stringify({service,association:slots.mcp,pending:receiptPending.mcp,legacyJournal,...(slots[service]==='révoquée'?{retired:audit()}: {})}),
  readCommand:async(expected)=>{expectService(expected);calls.push(['read']);if(receiptPending[service]&&failFlush)throw Error('Accusé en attente');receiptPending[service]=false;return command?JSON.stringify({batchCapable:batch,...command}):null},
  validateCommand:async(...a)=>{expectService(a.at(-1));calls.push(['proof',a.at(-2)]);proofDocs.push(JSON.parse(a[2]));return true},
  validateBatchCommand:async(id,generation,json,proof,count,selected,commit,expected)=>{expectService(expected);calls.push(['batch-proof',count,selected,commit]);return true},
  commandBatchReceipt:async(id,status,count,applied,expected)=>{expectService(expected);calls.push(['batch-receipt',id,status,count,applied]);return JSON.stringify({status:unknownReceipt?'unknown':status,count,applied:unknownReceipt?null:applied,sent:receiptSent})},
  commandReceipt:async(id,status,expected)=>{expectService(expected);calls.push(['receipt',id,status]);return JSON.stringify({status:unknownReceipt?'unknown':status,sent:receiptSent})},
  disconnectMcp:async(expected)=>{expectService(expected);assert.equal(service,'mcp');calls.push(['disconnect','mcp']);config.mcp.automatic=false;
   if(failRevocation)throw Error('offline');authorized=false;approved=false;relayRevoked=!relayFailure||++revocations>1;
   const localRetained=!relayRevoked||receiptPending.mcp;slots.mcp=localRetained?'révoquée':'absente';return JSON.stringify({...audit(),accessRevoked:true,localRetained})},
  finishRevokedAssociation:async(expected)=>{expectService(expected);assert.equal(slots.mcp,'révoquée');assert.ok(relayRevoked);calls.push(['finishRevoked']);slots.mcp='absente';receiptPending.mcp=false;return true},
 };
 const deps={
  react:React,'react-native':{AppState:{get currentState(){return appState},addEventListener:(_event,handler)=>{foregroundHandler=handler;return{remove(){if(foregroundHandler===handler)foregroundHandler=null}}}},Linking:{openURL:async url=>calls.push(['open',url])},Platform:{OS:'android'},NativeModules:{AlfredDirectPublish:native}},
  '../data/chatGptAppLinks':{...appLinks,chatGptAppFlow:localFlow},'../data/localRefresh':refresh,'../data/chatGptRich':rich,'../data/chatGptSharing':sharing,'../data/shareFamilies':families,'./uiProfile':ui,'./ReminderBridge':{remindersAvailable:false,reminderState:async()=>null},'./AlertPanel':{BottomSheet:'BottomSheet'},'./components':{Card:'Card',Button:'Button',Link:'Link',Toggle:'Toggle'},'./Selectors':{Selector:'Selector'},'./nativeTheme':{Text:'Text',TextInput:'TextInput',View:'View'}
 };
 new Function('require','exports','module',code)(id=>{assert.ok(id in deps,id);return deps[id]},modules.exports,modules);
 const now=new Date(),day=refresh.parisBudgetDay(now),snapshot={
  day,prefs:{...budgetPrefs(null),hideAmounts:masked},data:{
   accounts:[{id:'fixture-account',name:'Compte fictif',type:'checking',currency:'EUR',openingBalanceCents:100000,openingDate:day,savingsRules:[]}],
   pockets:[],allocations:[],transfers:[],recurring:[],transactions:batch?[1,2,3].map(i=>({id:'op'+i,accountId:'fixture-account',date:day,label:'Marchand '+i,amountCents:-100,source:'manual',status:'booked',pocketAssignments:[]})):[],
  }
 };
 const props={snapshot,saving,shareRevision:0,consumeAppLink:()=>{props.appLink=undefined},afterReceipt:()=>calls.push(['afterReceipt']),publishRich:async(scope,expected,accounts,automatic)=>{expectService(expected);assert.equal(accounts,JSON.stringify(['fixture-account']));calls.push(['publish',{...scope},automatic]);config[service]={...config[service],publishedScope:{...scope},lastPublished:Date.now(),automatic,status:automatic?'ready':'off'};return Date.now()+86400000},applyChange:async(scope,cmd,expected,batchCapable,selection)=>{expectService(expected);calls.push(['apply',scope,cmd.id,...(cmd.action==='classer_operations'?[selection]:[])]);return true}};
 function render(){i=0;tree=modules.exports.ChatGptConnector(props);while(effects.length)effects.shift()();return tree}
 function flatten(n){if(Array.isArray(n))return n.flatMap(flatten);if(!n||typeof n!=='object')return [];return [n,...flatten(n.children)]}
 const find=(type,label)=>flatten(tree).find(n=>n.type===type&&(label===undefined||n.props.label===label||n.props.title===label||n.props.accessibilityLabel===label));
 const hasText=(text)=>flatten(tree).some(n=>n.type==='Text'&&n.children.join('').includes(text));
 const flush=async()=>{await new Promise(r=>setImmediate(r));render();await new Promise(r=>setImmediate(r));render()};
 const press=async(label)=>{const n=find('Button',label)??find('Link',label)??find('Toggle',label);assert.ok(n,label);assert.ok(!n.props.disabled,'disabled: '+label);(n.props.onPress??n.props.run)();await flush()};
 const set=async(type,label,value)=>{const n=find(type,label);assert.ok(n,label);(n.props.set??n.props.onChangeText)(value);render();await flush()};
 const close=()=>{const n=find('BottomSheet');assert.ok(n);n.props.close();render()};
 render();
 return {props,calls,proofDocs,find,hasText,press,set,close,flush,render,count:type=>flatten(tree).filter(x=>x.type===type).length,setCommand(c){command=c;},slots,receiptPending,native,generation:now.getTime(),config,completeBrowser(){assert.ok(approved);authorized=true;},async foreground(){appState='background';foregroundHandler?.(appState);appState='active';foregroundHandler?.(appState);render();await flush()},remount(){state.length=0;effects.length=0;render()}};
}

test('connected entry: one card, settings isolated, explicit review and exact scoped publication, dismissal sends nothing',async()=>{
 const s=screen();await s.flush();assert.equal(s.count('Card'),1);assert.ok(s.hasText('Connecté'));
 assert.equal(s.count('Selector'),0);assert.ok(!s.find('Button','Exporter un instantané JSON'));assert.ok(!s.find('Button','Publier un résumé limité (24 h)'));
 assert.equal(s.calls.length,0);await s.press('Paramètres du partage');assert.equal(s.count('Selector'),2);assert.ok(!s.find('Selector','Comptes d’épargne'));assert.ok(!s.find('Link','Ouvrir Alfred privé'));
 await s.set('Selector','Historique des opérations',0);await s.set('Selector','Noms et libellés','yes');await s.set('Selector','Noms et libellés','no');
 s.close();await s.flush();assert.equal(s.calls.length,0);s.remount();await s.flush();await s.press('Paramètres du partage');assert.equal(s.find('Selector','Historique des opérations').props.value,0);assert.equal(s.find('Selector','Noms et libellés').props.value,'no');s.close();await s.flush();
 await s.press('Actualiser les données partagées');assert.ok(s.find('BottomSheet','Autoriser le partage'));assert.ok(s.find('BottomSheet','Autoriser le partage'));
 s.close();assert.equal(s.calls.length,0);
 await s.press('Actualiser les données partagées');
 // A rapid repeated press is serialized synchronously, before React re-renders.
 const send=s.find('Button','Publier sur ChatGPT').props.onPress;send();send();await s.flush();
 assert.deepEqual(s.calls,[['publish',{historique:0,libelles:false,epargne:false,familles:[...families.SHARE_FAMILIES]},false]]);
 assert.ok(s.hasText('Données partagées actualisées'));
});
test('mask and saving lock prohibit publication and commands; masking while review is open clears consent',async()=>{
 const s=screen();await s.flush();await s.press('Actualiser les données partagées');const stale=s.find('Button','Publier sur ChatGPT').props.onPress;
 s.props.snapshot={...s.props.snapshot,prefs:{...s.props.snapshot.prefs,hideAmounts:true}};s.render();stale();await s.flush();
 assert.equal(s.calls.length,0);assert.equal(s.count('BottomSheet'),0);assert.ok(s.find('Button','Demandes à valider').props.disabled);
 s.props.snapshot={...s.props.snapshot,prefs:{...s.props.snapshot.prefs,hideAmounts:false}};s.props.saving=true;s.render();
 assert.ok(s.find('Button','Actualiser les données partagées').props.disabled);assert.ok(s.find('Button','Demandes à valider').props.disabled);
});
test('disconnected entry has only the owner authorization path, code erased on dismissal and no automatic publication',async()=>{
 const s=screen({association:'absente'});await s.flush();assert.ok(s.hasText('Non connecté'));assert.equal(s.count('Card'),1);
 assert.ok(!s.find('Button','Actualiser les données partagées'));assert.ok(!s.find('Link','Changer de connexion'));assert.ok(!s.find('Button','Associer Alfred')||s.find('Link','Autre méthode'));
 await s.press('Autre méthode');assert.ok(s.find('BottomSheet','Autoriser ChatGPT'));assert.ok(s.find('TextInput','Code ChatGPT').props.secureTextEntry);
 await s.set('TextInput','Code ChatGPT','A'.repeat(22));s.close();
 await s.press('Autre méthode');assert.equal(s.find('TextInput','Code ChatGPT').props.value,'');
 s.close();assert.equal(s.calls.length,0);
});
test('failed remote revocation remains unconfirmed and never offers insecure local forget',async()=>{
 const s=screen({association:'expirée',failRevocation:true});await s.flush();
 assert.ok(s.hasText('Association expirée'));assert.ok(!s.find('Button','Associer Alfred'));
 await s.press('Retirer l’association expirée');await s.press('Retirer l’association');
 assert.ok(s.hasText('Révocation non confirmée'));assert.ok(!s.find('Link','Oublier l’association locale'));
 assert.equal(s.slots.mcp,'expirée');assert.deepEqual(s.calls,[['disconnect','mcp']]);
});
test('pending proposal preview, rejection and approval remain local and explicit, with no automatic publication',async()=>{
 const s=screen({receiptSent:false});await s.flush();const cmd={scope:rich.defaultRichScope,command:{id:'A'.repeat(22),base:s.generation,expires:Date.now()+600000,action:'creer_pochette',target:'C1',name:'Fixture',cents:1000,rule:'Besoins'}};
 s.setCommand(cmd);await s.press('Demandes à valider');assert.ok(s.hasText('Avant :'));assert.ok(s.hasText('Après :'));s.close();assert.deepEqual(s.calls,[['read'],['proof',false]]);
 await s.press('Demandes à valider');await s.press('Refuser');assert.equal(s.calls.filter(x=>x[0]==='apply').length,0);assert.ok(s.calls.some(x=>x[0]==='receipt'&&x[2]==='rejected'));
 await s.press('Demandes à valider');await s.press('Appliquer cette modification');assert.ok(s.calls.some(x=>x[0]==='apply'));assert.ok(s.calls.some(x=>x[0]==='receipt'&&x[2]==='applied'));assert.ok(s.hasText('Accusé de réception distant non confirmé'));assert.ok(!s.calls.some(x=>x[0]==='publish'));
});

test('Single definitive path: owner enrollment, OAuth approval, pairing, opt-in and explicit revocation',async()=>{
 const s=screen({initialMcp:false,legacyJournal:true});await s.flush();assert.ok(s.hasText('Non connecté'));
 assert.ok(s.hasText('ancienne association est conservée localement'));assert.ok(!s.find('Link','Changer de connexion'));assert.equal(s.calls.length,0);
 assert.ok(!s.find('Button','Associer Alfred'));await s.press('Enregistrer ce téléphone');await s.press('Préparer l’inscription');assert.ok(s.hasText('a'.repeat(64)));await s.press('Activer l’inscription');
 await s.press('Autre méthode');await s.set('TextInput','Code ChatGPT','A'.repeat(22));await s.press('Vérifier le code');
 assert.ok(s.find('BottomSheet','Autoriser ChatGPT'));assert.equal(s.find('Selector','Propositions de modification').props.value,'no');await s.press('Autoriser');
 assert.ok(!s.find('Button','Associer Alfred'));s.completeBrowser();await s.press('Vérifier la connexion');await s.press('Associer Alfred');
 assert.ok(s.hasText('Connecté'));assert.equal(s.slots.mcp,'active');
 await s.press('Actualiser les données partagées');assert.ok(s.hasText('Comptes concernés : C1'));
 await s.press('Publier et activer l’actualisation automatique');assert.equal(s.config.mcp.automatic,true);
 assert.ok(s.hasText('Dernier partage confirmé'));
 s.remount();await s.flush();assert.ok(s.hasText('Connecté'));assert.ok(s.hasText('Dernier partage confirmé'));assert.equal(s.config.mcp.automatic,true);
 await s.press('Déconnecter');await s.press('Retirer l’association');assert.equal(s.slots.mcp,'absente');
 assert.deepEqual(s.calls,[['prepare',false],['activate'],['inspect','A'.repeat(22)],['ownerDecision','A'.repeat(22),true,false],['pairOwner'],['publish',{historique:90,libelles:false,epargne:false,familles:[...families.SHARE_FAMILIES]},true],['disconnect','mcp']]);
});

test('Expired MCP exposes pending receipt recovery, without fallback',async()=>{
 const s=screen({association:'expirée',pending:true});await s.flush();assert.ok(s.find('Button','Vérifier les demandes'));
 await s.press('Vérifier les demandes');assert.equal(s.receiptPending.mcp,false);assert.ok(!s.find('Button','Vérifier les demandes'));
 assert.ok(!s.find('Link','Changer de connexion'));assert.deepEqual(s.calls,[['read']]);
});

test('Old or wrong native service is fail-closed and cannot be selected in new UI',async()=>{
 const s=screen({oldNative:true});await s.flush();assert.ok(s.hasText('Connexion indisponible'));
 assert.ok(!s.find('Link','Changer de connexion'));assert.ok(!s.find('Button','Actualiser les données partagées'));
 await assert.rejects(()=>s.native.commandReceipt('A'.repeat(22),'applied','legacy'),/connexion a changé/);
 assert.equal(s.calls.length,0);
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
  assert.equal(s.slots.mcp,'absente');assert.deepEqual(s.calls,[['disconnect','mcp'],['finishRevoked']]);
 }
});
test('MCP with unreadable local pair still exposes owner revocation and preserves the unreadable journal',async()=>{
 const s=screen({initialMcp:true,corrupt:true});await s.flush();assert.ok(!s.find('Link','Changer de connexion'));assert.ok(s.hasText('Connexion indisponible'));
 await s.press('Déconnecter');await s.press('Retirer l’association');assert.equal(s.slots.mcp,'révoquée');assert.ok(s.hasText('journal local est illisible'));
 await s.press('Vérifier et terminer le retrait local');s.close();assert.equal(s.slots.mcp,'révoquée');assert.deepEqual(s.calls,[['disconnect','mcp']]);
});
test('MCP distinguishes authoritative access revoke from failed relay removal and retries without claiming cleanup',async()=>{
 const s=screen({initialMcp:true,relayFailure:true});await s.flush();await s.press('Déconnecter');await s.press('Retirer l’association');
 assert.equal(s.slots.mcp,'révoquée');assert.ok(s.hasText('Retrait du relais non confirmé'));assert.ok(!s.find('Button','Vérifier et terminer le retrait local'));
 await s.press('Réessayer le retrait du relais');await s.press('Retirer l’association');assert.equal(s.slots.mcp,'absente');assert.ok(s.hasText('Accès ChatGPT et partage révoqués'));
 assert.deepEqual(s.calls,[['disconnect','mcp'],['disconnect','mcp']]);
});


test('batch screen starts deselected, accepts only the selected refs and reports count, can approve all or refuse all',async()=>{
 const s=screen({batch:true});await s.flush();
 const id='B'.repeat(22),items=[1,2,3].map(i=>({action:'classer_operation',target:'O'+i,rule:'Besoins',category:'Parking'}));
 s.setCommand({scope:rich.defaultRichScope,command:{id,base:s.generation,expires:Date.now()+600000,action:'classer_operations',items}});
 await s.press('Demandes à valider');assert.ok(s.hasText('0 / 3 sélectionnés'));assert.equal(s.count('Toggle'),3);assert.ok(s.find('Button','Appliquer 0 classement(s)').props.disabled);
 s.close();assert.ok(!s.calls.some(c=>c[0]==='batch-receipt'||c[0]==='apply'));
 await s.press('Demandes à valider');await s.press('Tout sélectionner');assert.ok(s.hasText('3 / 3 sélectionnés'));
 const first=s.find('Toggle');await s.press(first.props.label);assert.ok(s.hasText('2 / 3 sélectionnés'));
 await s.press('Appliquer 2 classement(s)');assert.deepEqual(s.calls.filter(c=>c[0]==='apply').at(-1).at(-1),['O2','O3']);assert.deepEqual(s.calls.filter(c=>c[0]==='batch-receipt').at(-1),['batch-receipt',id,'applied',3,2]);assert.ok(s.hasText('2 / 3 classements enregistrés'));assert.ok(s.calls.some(c=>c[0]==='afterReceipt'));
 await s.press('Demandes à valider');await s.press('Tout refuser');assert.equal(s.calls.filter(c=>c[0]==='apply').length,1);assert.deepEqual(s.calls.filter(c=>c[0]==='batch-receipt').at(-1),['batch-receipt',id,'rejected',3,0]);
 await s.press('Demandes à valider');await s.press('Tout sélectionner');await s.press('Appliquer 3 classement(s)');assert.deepEqual(s.calls.filter(c=>c[0]==='apply').at(-1).at(-1),['O1','O2','O3']);
});


test('an acknowledged uncertain batch must not trigger automatic republishing',async()=>{
 const s=screen({batch:true,unknownReceipt:true});await s.flush();
 const id='B'.repeat(22),items=[1,2].map(i=>({action:'classer_operation',target:'O'+i,rule:'Besoins',category:'Parking'}));
 s.setCommand({scope:rich.defaultRichScope,command:{id,base:s.generation,expires:Date.now()+600000,action:'classer_operations',items}});
 await s.press('Demandes à valider');await s.press('Tout sélectionner');await s.press('Appliquer 2 classement(s)');
 assert.ok(s.hasText('Résultat local incertain'));assert.ok(!s.calls.some(c=>c[0]==='afterReceipt'));
});

test('App Link flow requires local initiation and explicit consent; browser return verifies before pairing',async()=>{
 const s=screen({association:'absente',initialMcp:false,initialOwner:true,siteFlow:true});await s.flush();
 const link={kind:'authorize',code:'A'.repeat(22),handle:'B'.repeat(43)};
 s.props.appLink=link;s.render();await s.flush();
 assert.ok(s.hasText('Demande non initiée'));assert.equal(s.calls.length,0);
 await s.press('Connecter ChatGPT');assert.deepEqual(s.calls,[['open',appLinks.CHATGPT_CONNECT_URL]]);
 s.props.appLink=link;s.render();await s.flush();
 assert.ok(s.find('BottomSheet','Autoriser ChatGPT'));assert.equal(s.find('Selector','Propositions de modification').props.value,'no');
 assert.ok(!s.hasText(appLinks.CHATGPT_CALLBACK));await s.press('Détails de l’autorisation');assert.ok(s.hasText(appLinks.CHATGPT_CALLBACK));
 await s.press('Autoriser');assert.deepEqual(s.calls.slice(-2),[['ownerDecision',link.code,true,false],['open',appLinks.chatGptContinueUrl(link)]]);
 s.completeBrowser();s.props.appLink={kind:'connected'};s.render();await s.flush();
 assert.equal(s.slots.mcp,'active');assert.ok(s.hasText('ChatGPT connecté'));assert.equal(s.calls.filter(x=>x[0]==='pairOwner').length,1);assert.ok(!s.calls.some(x=>x[0]==='publish'));
});
test('App Link rejects untrusted client and unverified return cannot pair',async()=>{
 const s=screen({association:'absente',initialMcp:false,initialOwner:true});await s.flush();
 await s.press('Connecter ChatGPT');s.props.appLink={kind:'authorize',code:'A'.repeat(22),handle:'B'.repeat(43)};s.render();await s.flush();
 assert.ok(!s.find('BottomSheet','Autoriser ChatGPT'));assert.ok(!s.calls.some(x=>x[0]==='ownerDecision'));
 s.props.appLink={kind:'connected'};s.render();await s.flush();
 assert.ok(s.hasText('Connexion non confirmée'));assert.ok(!s.calls.some(x=>x[0]==='pairOwner'));
});

test('already-active return matches a locally started flow; unsolicited return cannot claim success',async()=>{
 const s=screen({association:'active',initialMcp:true,siteFlow:true});await s.flush();
 s.props.appLink={kind:'connected'};s.render();await s.flush();
 assert.ok(s.hasText('Connexion non confirmée'));assert.ok(!s.hasText('ChatGPT connecté.'));assert.ok(!s.calls.some(x=>x[0]==='pairOwner'));
 await s.press('Autoriser à nouveau ChatGPT');s.props.appLink={kind:'connected'};s.render();await s.flush();
 assert.ok(s.hasText('ChatGPT connecté.'));assert.ok(!s.calls.some(x=>x[0]==='pairOwner'||x[0]==='publish'));
});

test('refusing the app-mode consent only resumes the browser to finish denial; cannot pair or publish',async()=>{
 const s=screen({association:'absente',initialMcp:false,initialOwner:true,siteFlow:true});await s.flush();
 const link={kind:'authorize',code:'A'.repeat(22),handle:'B'.repeat(43)};
 await s.press('Connecter ChatGPT');s.props.appLink=link;s.render();await s.flush();
 await s.press('Refuser');assert.deepEqual(s.calls.slice(-2),[['ownerDecision',link.code,false,false],['open',appLinks.chatGptContinueUrl(link)]]);
 s.props.appLink={kind:'connected'};s.render();await s.flush();assert.ok(s.hasText('Connexion non confirmée'));assert.equal(s.slots.mcp,'absente');assert.ok(!s.calls.some(x=>x[0]==='pairOwner'||x[0]==='publish'));
});

test('approved first connection resumes on foreground even when the browser drops the return URL',async()=>{
 const s=screen({association:'absente',initialMcp:false,initialOwner:true,siteFlow:true});await s.flush();
 const link={kind:'authorize',code:'A'.repeat(22),handle:'B'.repeat(43)};
 await s.press('Connecter ChatGPT');s.props.appLink=link;s.render();await s.flush();
 await s.press('Autoriser');s.completeBrowser();await s.foreground();
 assert.equal(s.slots.mcp,'active');assert.ok(s.hasText('Alfred est associé.'));
 await s.foreground();assert.equal(s.calls.filter(x=>x[0]==='pairOwner').length,1);
 s.props.appLink={kind:'connected'};s.render();await s.flush();assert.ok(s.hasText('Alfred est associé.'));assert.equal(s.calls.filter(x=>x[0]==='pairOwner').length,1);
 assert.ok(!s.calls.some(x=>x[0]==='publish'));
});
test('foreground without a local approved flow cannot pair',async()=>{
 const s=screen({association:'absente',initialMcp:false,initialOwner:true,siteFlow:true});await s.flush();
 await s.press('Connecter ChatGPT');await s.foreground();
 assert.ok(!s.calls.some(x=>x[0]==='pairOwner'||x[0]==='publish'));
});
test('approved first connection recovers after leaving and reopening the connection page',async()=>{
 const s=screen({association:'absente',initialMcp:false,initialOwner:true,siteFlow:true});await s.flush();
 const link={kind:'authorize',code:'A'.repeat(22),handle:'B'.repeat(43)};
 await s.press('Connecter ChatGPT');s.props.appLink=link;s.render();await s.flush();await s.press('Autoriser');
 s.completeBrowser();s.remount();await s.flush();await s.flush();
 assert.equal(s.slots.mcp,'active');assert.equal(s.calls.filter(x=>x[0]==='pairOwner').length,1);
 assert.ok(!s.calls.some(x=>x[0]==='publish'));
});
test('foreground after approving a new request cannot mistake a previous grant for verified return',async()=>{
 const s=screen({association:'absente',initialMcp:true,initialOwner:true,siteFlow:true});await s.flush();
 const link={kind:'authorize',code:'A'.repeat(22),handle:'B'.repeat(43)};
 await s.press('Connecter ChatGPT');s.props.appLink=link;s.render();await s.flush();await s.press('Autoriser');
 await s.foreground();assert.equal(s.slots.mcp,'absente');assert.ok(!s.calls.some(x=>x[0]==='pairOwner'));
 s.completeBrowser();s.props.appLink={kind:'connected'};s.render();await s.flush();
 assert.equal(s.slots.mcp,'active');assert.equal(s.calls.filter(x=>x[0]==='pairOwner').length,1);
});
test('failed pairing is never repeated automatically on another foreground event',async()=>{
 const s=screen({association:'absente',initialMcp:false,initialOwner:true,siteFlow:true});await s.flush();
 s.native.pairOwner=async()=>{s.calls.push(['pairOwner']);throw Error('offline')};
 const link={kind:'authorize',code:'A'.repeat(22),handle:'B'.repeat(43)};
 await s.press('Connecter ChatGPT');s.props.appLink=link;s.render();await s.flush();await s.press('Autoriser');s.completeBrowser();
 await s.foreground();await s.foreground();assert.equal(s.calls.filter(x=>x[0]==='pairOwner').length,1);
 assert.equal(s.slots.mcp,'absente');assert.ok(!s.calls.some(x=>x[0]==='publish'));
});

test('schedule request review in Demandes à valider shows before/after, rejects old capability, and waits for explicit apply',async()=>{
 const s=screen({batch:true});await s.flush();const day=s.props.snapshot.day;
 const future=new Date(Date.parse(day)+7*86400000).toISOString().slice(0,10),later=new Date(Date.parse(day)+20*86400000).toISOString().slice(0,10);
 s.props.snapshot.data.pockets.push({id:'pocket1',accountId:'fixture-account',name:'Pochette fictive',color:'#146047',budgetFrequency:'monthly',budgetCents:10000,commitment:{kind:'subscription',firstDue:future,frequency:'monthly',interval:1,rates:[{from:day,amountCents:10000}]}});
 s.render();
 const cmd={scope:rich.defaultRichScope,enriched:true,reminders:null,analysisVersion:1,scheduleCapable:true,command:{id:'B'.repeat(22),base:s.generation,expires:Date.now()+600000,action:'modifier_echeancier_pochette',target:'P1',schedule:{rate_date:future,rate_cents:9000,end_date:later}}};
 s.setCommand(cmd);await s.press('Demandes à valider');assert.ok(s.hasText('Avant :'));assert.ok(s.hasText('Après :'));assert.ok(s.hasText(future));assert.ok(s.hasText(later));assert.ok(s.hasText('Tarif effectif'));assert.ok(s.hasText('90.00'));
 assert.deepEqual(s.proofDocs.at(-1).capabilities,['batch_classification_v1','pocket_schedule_v1']);
 assert.equal(s.calls.filter(x=>x[0]==='apply').length,0);s.close();
 await s.press('Demandes à valider');await s.press('Refuser');assert.equal(s.calls.filter(x=>x[0]==='apply').length,0);
 await s.press('Demandes à valider');await s.press('Appliquer cette modification');assert.equal(s.calls.filter(x=>x[0]==='apply').length,1);
 s.setCommand({...cmd,scheduleCapable:false});await s.press('Demandes à valider');assert.equal(s.calls.filter(x=>x[0]==='apply').length,1);assert.ok(!s.find('Button','Appliquer cette modification'));
});
