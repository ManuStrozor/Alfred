import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Linking,NativeModules,Platform} from 'react-native';
import {parisBudgetDay,type LocalSnapshot} from '../data/localRefresh';
import {chatGptProjection} from '../data/chatGptExport';
import {richSnapshot,sharingAccountIdentity,previewChange,type RichScope,type RequestedChange} from '../data/chatGptRich';
import {initialShareConfiguration,parseShareConfiguration,publishAutomaticSharing,sharingHistory,sameScope,type ShareConfiguration} from '../data/chatGptSharing';
import {stableUi} from './uiProfile';
import {BottomSheet} from './AlertPanel';
import {Card,Button,Link} from './components';
import {Selector} from './Selectors';
import {Text,TextInput} from './nativeTheme';

export const ALFRED_CHATGPT_SITE='https://alfred-demo-budget-mcp.levelstrawberry4.chatgpt.site';
export const ALFRED_MCP_SITE='https://alfred-mcp.manustrozor.workers.dev/';
export type DirectService='legacy'|'mcp';
const serviceInfo={legacy:{label:'Site privé historique',url:ALFRED_CHATGPT_SITE,prefix:'ALFRED1.'},mcp:{label:'Plugin Alfred',url:ALFRED_MCP_SITE,prefix:'ALFRED2.'}} as const;
type ExportModule={save:(json:string)=>Promise<boolean>};
type RetiredAudit={relayRevoked:boolean;auditAvailable:boolean;uncertain:boolean;receipts:number;pending:boolean};
type OwnerStatus={registered:boolean;authorized:boolean;association:'absente'|'active'|'expirée'|'à terminer'};
type Enrollment={hash:string;expires:number};
type OwnerReview={code:string;expiresAt:string;scope:('alfred:read'|'alfred:propose')[];clientName:string;redirectUri:string};
type DirectModule={disconnectMcp:(expected:DirectService)=>Promise<string>;finishRevokedAssociation:(expected:DirectService)=>Promise<boolean>;prepareEnrollment:(regenerate:boolean,service:DirectService)=>Promise<string>;activateEnrollment:(service:DirectService)=>Promise<boolean>;sharingConfiguration:(service:DirectService)=>Promise<string>;setSharingScope:(json:string,service:DirectService)=>Promise<string>;stopAutomaticSharing:(service:DirectService)=>Promise<boolean>;pauseAutomaticSharing:(service:DirectService,review:boolean)=>Promise<boolean>;publishScoped:(json:string,proof:string,accounts:string,automatic:boolean,service:DirectService)=>Promise<number>;publishAutomatic:(json:string,proof:string,accounts:string,service:DirectService)=>Promise<boolean>;ownerStatus:(service:DirectService)=>Promise<string>;enrollOwner:(code:string,service:DirectService)=>Promise<boolean>;inspectOwnerAuthorization:(code:string,service:DirectService)=>Promise<string>;decideOwnerAuthorization:(code:string,approve:boolean,allowProposals:boolean,service:DirectService)=>Promise<boolean>;pairOwner:(service:DirectService)=>Promise<boolean>;resetOwnerPair:(service:DirectService)=>Promise<boolean>;connectionStatus:()=>Promise<string>;selectService:(service:DirectService,expected:DirectService)=>Promise<boolean>;status:()=>Promise<'absente'|'active'|'expirée'|'révoquée'>;pair:(code:string,expected:DirectService)=>Promise<boolean>;publish:(json:string)=>Promise<number>;disconnect:(expected:DirectService)=>Promise<boolean>;forgetLocal:(expected:DirectService)=>Promise<boolean>;readCommand:(expected:DirectService)=>Promise<string|null>;validateCommand:(id:string,generation:number,json:string,proof:string,commit:boolean,expected:DirectService)=>Promise<boolean>;commandReceipt:(id:string,status:'applied'|'rejected'|'conflict',expected:DirectService)=>Promise<string>};
const direct=Platform.OS==='android'?NativeModules.AlfredDirectPublish as DirectModule|undefined:undefined;
const native=Platform.OS==='android'?NativeModules.AlfredBudgetExport as ExportModule|undefined:undefined;
/** Explicit consent at the UI boundary; JSON is not cached, logged or sent
 * through a network. The Android document provider decides the destination. */
export async function saveChatGptDocument(snapshot:LocalSnapshot,accountId:string){
 if(!native)throw Error('Enregistrement de fichier indisponible sur cet appareil.');
 const payload=chatGptProjection(snapshot,accountId,new Date());
 return native.save(JSON.stringify(payload));
}
export async function publishChatGptSnapshot(snapshot:LocalSnapshot,accountId:string){
 if(!direct)throw Error('Publication directe indisponible sur cet appareil.');
 return direct.publish(JSON.stringify(chatGptProjection(snapshot,accountId,new Date())));
}
export async function publishChatGptRich(snapshot:LocalSnapshot,scope:RichScope,service:DirectService,approvedAccounts:string,automatic:boolean){
 if(!direct)throw Error('Publication directe indisponible.');
 const p=richSnapshot(snapshot,scope,new Date());
 if(sharingAccountIdentity(snapshot,scope)!==approvedAccounts)throw Error('Les comptes à partager ont changé. Vérifie le nouvel aperçu.');
 return direct.publishScoped(p.json,p.proof,approvedAccounts,automatic,service);
}
export async function autoShareChatGpt(snapshot:LocalSnapshot){
 if(!direct||typeof direct.sharingConfiguration!=='function')return false;
 return publishAutomaticSharing(snapshot,direct,new Date());
}
export async function validateChatGptCommand(snapshot:LocalSnapshot,scope:RichScope,cmd:RequestedChange,commit:boolean,service:DirectService){
 if(!direct)throw Error('Connexion indisponible.');
 const p=richSnapshot(snapshot,scope,new Date(cmd.base));const action=previewChange(p,cmd);
 if(!await direct.validateCommand(cmd.id,cmd.base,p.json,p.proof,commit,service)||snapshot.day!==parisBudgetDay()||cmd.expires<=Date.now())throw Error('Les données ont changé ou la demande n’est plus valide. Republie ton budget.');
 return action;
}
type Association='lecture'|'absente'|'active'|'expirée'|'révoquée'|'indisponible';
type Panel='scope'|'pair'|'disconnect'|'forget'|'service'|'enroll'|'authorize'|'reset-owner-pair'|'finish-revoked';
type Review={scope:RichScope;accountIdentity:string;accountNames:string[];from:string|null;to:string|null;accounts:number;pockets:number;operations:number;total:number;cycles:number;moves:number;moveTotal:number};
type ConnectorProps={snapshot:LocalSnapshot;saving:boolean;shareRevision:number;publishRich:(scope:RichScope,service:DirectService,accounts:string,automatic:boolean)=>Promise<number>;applyChange:(scope:RichScope,cmd:RequestedChange,service:DirectService)=>Promise<boolean>;afterReceipt:()=>void};
const associationLabel:Record<Association,string>={lecture:'Vérification de la connexion…',absente:'Non connecté',active:'Connecté sur cet appareil',expirée:'Association expirée',révoquée:'Accès ChatGPT révoqué',indisponible:'Connexion indisponible'};

export function ChatGptConnector({snapshot,saving,shareRevision,publishRich,applyChange,afterReceipt}:ConnectorProps){
 const [config,setConfig]=useState<ShareConfiguration>(initialShareConfiguration),[configLoaded,setConfigLoaded]=useState(false),scope=config.scope;
 const [owner,setOwner]=useState<OwnerStatus|null>(null),[ownerError,setOwnerError]=useState(false),[ownerReview,setOwnerReview]=useState<OwnerReview|null>(null),[allowProposals,setAllowProposals]=useState(false),[enrollment,setEnrollment]=useState<Enrollment|null>(null),[manualEnrollment,setManualEnrollment]=useState(false),[retired,setRetired]=useState<RetiredAudit|null>(null);
 const [richReview,setRichReview]=useState<Review|null>(null),[candidate,setCandidate]=useState<{scope:RichScope;command:RequestedChange;title:string;before:string;after:string}|null>(null);
 const [association,setAssociation]=useState<Association>('lecture'),[code,setCode]=useState(''),[panel,setPanel]=useState<Panel|null>(null),[directBusy,setDirectBusy]=useState(false),[forgetAvailable,setForgetAvailable]=useState(false),[message,setMessage]=useState('');
 const [service,setService]=useState<DirectService>('legacy'),[pendingReceipts,setPendingReceipts]=useState(false);
 const otherService:DirectService=service==='legacy'?'mcp':'legacy';
 const inFlight=useRef(false),statusEpoch=useRef(0),reviewRef=useRef<Review|null>(null),ownerReviewRef=useRef<OwnerReview|null>(null),candidateRef=useRef<typeof candidate>(null);
 reviewRef.current=richReview;ownerReviewRef.current=ownerReview;candidateRef.current=candidate;
 const history=useMemo(()=>panel==='scope'?sharingHistory(snapshot,scope):null,[panel,snapshot,scope]);
 const ownerReady=service==='legacy'||!!owner?.authorized&&owner.association==='active';
 const masked=stableUi(snapshot.prefs).hideAmounts,locked=saving||directBusy||association==='lecture';
 const guard=useRef({saving,masked,association,service,pendingReceipts,ownerReady});guard.current={saving,masked,association,service,pendingReceipts,ownerReady};
 const currentAssociation=async(remote=true)=>{
  const epoch=++statusEpoch.current;
  if(!direct){setAssociation('indisponible');return;}
  try{
   if(typeof direct.connectionStatus!=='function'){setAssociation('indisponible');return;}
   const response=JSON.parse(await direct.connectionStatus()) as {service:unknown;association:unknown;pending:unknown;retired?:RetiredAudit};
   if((response.service!=='legacy'&&response.service!=='mcp')||!['absente','active','expirée','révoquée','indisponible'].includes(String(response.association))||typeof response.pending!=='boolean')throw Error('État de connexion invalide.');
   let nextConfig:ShareConfiguration|null=null;try{nextConfig=parseShareConfiguration(await direct.sharingConfiguration(response.service));}catch{/* local slot can be corrupt; owner revoke remains available */}
   let state:OwnerStatus|null=null,failed=false;
   const checkOwner=response.service==='mcp'&&(remote||guard.current.service!=='mcp');
   if(checkOwner){
    try{state=JSON.parse(await direct.ownerStatus('mcp')) as OwnerStatus;if(typeof state.registered!=='boolean'||typeof state.authorized!=='boolean'||!['absente','active','expirée','à terminer'].includes(state.association))throw Error();}
    catch{state=null;failed=true;}
   }
   if(epoch!==statusEpoch.current)return;
   setService(response.service);setAssociation(response.association as Association);setPendingReceipts(response.pending);setConfig(nextConfig??initialShareConfiguration);setConfigLoaded(nextConfig!==null);setRetired(response.association==='révoquée'?response.retired??null:null);
   if(checkOwner||response.service==='legacy'){setOwner(state);setOwnerError(failed);}
  }catch{if(epoch===statusEpoch.current){setAssociation('indisponible');setConfigLoaded(false);}}
 };
 useEffect(()=>{if(!inFlight.current)void currentAssociation(association==='lecture')},[shareRevision]);
 const clearRichReview=()=>{reviewRef.current=null;setRichReview(null);};
 const clearOwnerReview=()=>{ownerReviewRef.current=null;setOwnerReview(null);};
 const clearCandidate=()=>{candidateRef.current=null;setCandidate(null);};
 useEffect(()=>{if(masked){clearRichReview();clearCandidate();}},[masked]);
 const start=(privateData=false,requireActive=false)=>{
  const g=guard.current;
  if(inFlight.current||g.saving||g.service!==service||g.association==='lecture'||privateData&&g.masked||requireActive&&(g.association!=='active'||!g.ownerReady))return false;
  statusEpoch.current++;inFlight.current=true;setDirectBusy(true);setMessage('');return true;
 };
 const finish=()=>{inFlight.current=false;setDirectBusy(false)};
 const retryStatus=async()=>{if(!start())return;try{await currentAssociation()}finally{finish()}};
 const changeService=async()=>{
  if(!direct||typeof direct.selectService!=='function'||!start())return;
  setCode('');setPanel(null);clearCandidate();clearRichReview();clearOwnerReview();setConfigLoaded(false);setEnrollment(null);
  try{
   if(!await direct.selectService(otherService,service))throw Error('Changement de connexion non confirmé.');
   setForgetAvailable(false);await currentAssociation();
   setMessage('Connexion sélectionnée : '+serviceInfo[otherService].label+'. L’autre association est conservée. Aucun partage effectué.');
  }catch(e){await currentAssociation();setMessage(e instanceof Error?e.message:'Changement de connexion impossible.');}
  finally{finish();}
 };
 const openPair=()=>{if(locked||association!=='absente')return;setCode('');setPanel('pair');setMessage('')};
 const pair=async()=>{
  if(!direct||!code.trim()||guard.current.association!=='absente'||!start())return;
  const transient=code.trim();setCode('');setPanel(null);
  try{
   if(!transient.startsWith(serviceInfo[service].prefix))throw Error('Le code ne correspond pas au service sélectionné.');
   await direct.pair(transient,service);await currentAssociation();setMessage('Alfred est associé. Aucun partage effectué. Efface le code du presse-papiers.');}
  catch(e){await currentAssociation();setMessage(e instanceof Error&&e.message==='Le code ne correspond pas au service sélectionné.'?e.message:'Association impossible. Vérifie le code et son expiration sur le service choisi.');}
  finally{finish()}
 };
 const updateScope=async(next:RichScope)=>{
  if(!direct||!configLoaded||!start())return;
  try{setConfig(parseShareConfiguration(await direct.setSharingScope(JSON.stringify(next),service)));}
  catch{setMessage('Impossible d’enregistrer ce réglage. Réessaye.');}
  finally{finish();}
 };
 const stopAutomatic=async()=>{
  if(!direct||!start())return;try{await direct.stopAutomaticSharing(service);setConfig(parseShareConfiguration(await direct.sharingConfiguration(service)));setMessage('Actualisation automatique arrêtée. Les données déjà publiées restent accessibles jusqu’au retrait du partage.');}catch{setMessage('Impossible de confirmer l’arrêt. Réessaye.');}finally{finish();}
 };
 const prepareEnrollment=async(regenerate=false)=>{
  if(!direct||service!=='mcp'||!start())return;
  try{const pending=JSON.parse(await direct.prepareEnrollment(regenerate,service)) as Enrollment;
   if(!/^[a-f0-9]{64}$/.test(pending.hash)||!Number.isSafeInteger(pending.expires)||pending.expires<=Date.now())throw Error('Empreinte invalide.');
   setEnrollment(pending);setManualEnrollment(false);
  }catch(e){setMessage(e instanceof Error?e.message:'Préparation impossible.');}
  finally{finish();}
 };
 const activateEnrollment=async()=>{
  if(!direct||service!=='mcp'||!enrollment||enrollment.expires<=Date.now()||!start())return;
  try{await direct.activateEnrollment(service);setEnrollment(null);setPanel(null);await currentAssociation();setMessage(association==='absente'?'Téléphone propriétaire enregistré. Connecte le plugin dans ChatGPT pour demander une autorisation.':'Téléphone propriétaire renouvelé. Déconnecte l’ancienne association avant de reconnecter ChatGPT.');}
  catch(e){setMessage(e instanceof Error?e.message:'Inscription impossible.');}
  finally{finish();}
 };
 const enroll=async()=>{
  if(!direct||service!=='mcp'||!/^[A-Za-z0-9_-]{43}$/.test(code.trim())||!start())return;
  const transient=code.trim();setCode('');setPanel(null);
  try{await direct.enrollOwner(transient,service);await currentAssociation();setMessage(association==='absente'?'Téléphone propriétaire enregistré. Connecte le plugin dans ChatGPT pour demander une autorisation.':'Téléphone propriétaire renouvelé. Déconnecte l’ancienne association avant de reconnecter ChatGPT.');}
  catch(e){setMessage(e instanceof Error?e.message:'Inscription impossible.');}
  finally{finish();}
 };
 const inspect=async()=>{
  if(!direct||service!=='mcp'||!/^[A-Za-z0-9_-]{22}$/.test(code.trim())||!start())return;
  const transient=code.trim();setCode('');setPanel(null);
  try{const review=JSON.parse(await direct.inspectOwnerAuthorization(transient,service)) as OwnerReview;
   if(review.code!==transient||!Array.isArray(review.scope)||!review.scope.includes('alfred:read')||review.scope.some(x=>x!=='alfred:read'&&x!=='alfred:propose')||!Number.isFinite(Date.parse(review.expiresAt))||Date.parse(review.expiresAt)<=Date.now()||typeof review.clientName!=='string'||typeof review.redirectUri!=='string')throw Error('Demande d’autorisation invalide.');
   setAllowProposals(false);setOwnerReview(review);
  }catch(e){setMessage(e instanceof Error?e.message:'Autorisation indisponible.');}
  finally{finish();}
 };
 const decideOwner=async(approve:boolean)=>{
  if(!direct||service!=='mcp'||!ownerReview||Date.parse(ownerReview.expiresAt)<=Date.now()||!start())return;
  if(ownerReviewRef.current!==ownerReview){finish();return;}const review=ownerReview;clearOwnerReview();
  try{await direct.decideOwnerAuthorization(review.code,approve,approve&&review.scope.includes('alfred:propose')&&allowProposals,service);await currentAssociation();setMessage(approve?'Autorisation accordée sur le téléphone. Retourne dans ChatGPT et clique sur Continuer, puis vérifie la connexion ici.':'Autorisation refusée.');}
  catch(e){setMessage(e instanceof Error?e.message:'Autorisation impossible.');}
  finally{finish();}
 };
 const ownerPair=async()=>{
  if(!direct||service!=='mcp'||!owner?.authorized||owner.association!=='absente'||association!=='absente'||!start())return;
  try{await direct.pairOwner(service);await currentAssociation();setMessage('Alfred est associé. Aucun partage effectué.');}
  catch(e){await currentAssociation();setMessage(e instanceof Error?e.message:'Association impossible.');}
  finally{finish();}
 };
 const resetOwnerPair=async()=>{
  if(!direct||service!=='mcp'||association!=='absente'||!start())return;setPanel(null);
  try{await direct.resetOwnerPair(service);await currentAssociation();setMessage('Association inachevée retirée. Tu peux recommencer.');}
  catch(e){await currentAssociation();setMessage(e instanceof Error?e.message:'Révocation non confirmée.');}
  finally{finish();}
 };
 const reviewRich=()=>{
  if(locked||masked||association!=='active'||inFlight.current||!configLoaded||!ownerReady)return;
  try{const projection=richSnapshot(snapshot,scope,new Date()),p=projection.payload;const coverage=sharingHistory(snapshot,scope);setRichReview({scope:{...scope},accountIdentity:sharingAccountIdentity(snapshot,scope),accountNames:projection.accounts.map(a=>a.name),from:coverage.from,to:coverage.to,accounts:p.comptes.length,pockets:p.pochettes.length,operations:p.operations.length,total:p.historique.total,cycles:p.cycles.length,moves:p.deplacements.length,moveTotal:p.historique.deplacements_total});setMessage('');}
  catch(e){setMessage(e instanceof Error?e.message:'Instantané indisponible.')}
 };
 const sendRich=async(automatic:boolean)=>{
  if(!richReview||reviewRef.current!==richReview||!start(true,true))return;
  const review=richReview;clearRichReview();
  try{const expires=await publishRich(review.scope,service,review.accountIdentity,automatic);setMessage((automatic?'Actualisation automatique autorisée. ':'')+'Données partagées actualisées. Elles restent consultables jusqu’à leur remplacement, révocation ou expiration de l’association'+(Number.isFinite(expires)&&expires>Date.now()?' le '+new Date(expires).toLocaleDateString('fr-FR',{timeZone:'Europe/Paris'}):'')+'.');}
  catch(e){setMessage(e instanceof Error?e.message:'Publication impossible.')}
  finally{await currentAssociation();finish()}
 };
 const readCommands=async()=>{
  if(!direct||!guard.current.ownerReady&&guard.current.association!=='expirée'||!(guard.current.association==='active'||guard.current.association==='expirée'&&guard.current.pendingReceipts)||!start(true))return;
  try{const raw=await direct.readCommand(service);if(!raw){setMessage('Aucune demande en attente.');return;}
   const pending=JSON.parse(raw) as {scope:RichScope;command:RequestedChange};
   const p=await validateChatGptCommand(snapshot,pending.scope,pending.command,false,service);
   if(!guard.current.masked)setCandidate({...pending,title:p.title,before:p.before,after:p.after});
  }catch(e){setMessage(e instanceof Error?e.message:'Demande indisponible.')}
  finally{await currentAssociation();finish()}
 };
 const decide=async(approve:boolean)=>{
  if(!direct||!candidate||candidateRef.current!==candidate||!start(true,true))return;
  const c=candidate;clearCandidate();
  try{
   const ok=approve?await applyChange(c.scope,c.command,service):false;
   const receipt=JSON.parse(await direct.commandReceipt(c.command.id,approve?(ok?'applied':'conflict'):'rejected',service)) as {status:string;sent:boolean};
   const result=receipt.status==='unknown'?'Résultat local incertain. Vérifie Alfred avant de republier.':receipt.status==='applied'?'Modification enregistrée localement. Actualise les données partagées si tu veux les transmettre à ChatGPT.':receipt.status==='rejected'?'Demande refusée.':'Modification non appliquée. Vérifie le budget puis republie.';
   if(receipt.sent)afterReceipt();
   setMessage(result+(receipt.sent?'':' Accusé de réception distant non confirmé ; vérifie les demandes pour le renvoyer.'));
  }catch(e){setMessage(e instanceof Error?e.message:'Impossible de traiter la demande.')}
  finally{await currentAssociation();finish()}
 };
 const disconnect=async()=>{
  if(!direct||!start())return;setPanel(null);
  try{
   if(service==='mcp'){
    const outcome=JSON.parse(await direct.disconnectMcp(service)) as RetiredAudit&{accessRevoked:boolean;localRetained:boolean};
    if(outcome.accessRevoked!==true||typeof outcome.relayRevoked!=='boolean'||typeof outcome.localRetained!=='boolean')throw Error('Réponse de révocation invalide.');
    await currentAssociation();setMessage(!outcome.relayRevoked?'Accès ChatGPT révoqué. Retrait du relais non confirmé ; réessaye.':outcome.localRetained?'Accès et relais révoqués. Vérifie le résultat local conservé avant de terminer le retrait.':'Accès ChatGPT et partage révoqués.');
    return;
   }
   const confirmed=await direct.disconnect(service);await currentAssociation();if(!confirmed){setMessage('Aucune association locale. Vérifie le Site privé.');return;}setForgetAvailable(false);setMessage('Association retirée. Le dernier instantané direct n’est plus consultable.');
  }
  catch(e){setForgetAvailable(true);await currentAssociation();setMessage('Révocation non confirmée. '+(e instanceof Error?e.message+' ':'')+(service==='mcp'?'Réessaye depuis Alfred. L’actualisation automatique est arrêtée.':'Vérifie les demandes et le service choisi avant d’oublier l’association locale.'));}
  finally{finish()}
 };
 const finishRetired=async()=>{
  if(!direct||service!=='mcp'||association!=='révoquée'||!retired?.relayRevoked||!start())return;setPanel(null);
  try{await direct.finishRevokedAssociation(service);await currentAssociation();setMessage('Retrait local terminé après vérification. Aucun ordre appliqué ni rejoué.');}
  catch(e){setMessage(e instanceof Error?e.message:'Retrait local non confirmé.');}
  finally{finish();}
 };
 const forget=async()=>{
  if(!direct||!start())return;setPanel(null);
  try{await direct.forgetLocal(service);await currentAssociation();setForgetAvailable(false);setMessage('Association locale effacée. Cette action ne confirme pas la révocation distante : vérifie le Site privé.');}
  catch(e){await currentAssociation();setMessage(e instanceof Error?e.message:'Effacement local impossible.')}
  finally{finish()}
 };
 const website=()=>{if(guard.current.service===service)void Linking.openURL(serviceInfo[service].url).catch(()=>setMessage('Impossible d’ouvrir le service privé.'));};
 const closePanel=()=>{setCode('');setPanel(null)};
 return <>
 <Card>
  <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={{textAlign:'center',fontSize:21,fontWeight:'700'}}>{associationLabel[association]}</Text>
  {association!=='lecture'&&<Text style={{textAlign:'center',color:'#b0b0c2'}}>Service actif : {serviceInfo[service].label}</Text>}
  {association==='active'?<>
   <Text>{config.automatic?'Actualisation automatique activée lorsque Alfred est ouvert, après une lecture locale réussie.':'La publication nécessite ton accord.'} Toute modification attend ta validation sur cet appareil.</Text>
   {!!config.lastPublished&&<Text>Dernier partage confirmé : {new Date(config.lastPublished).toLocaleString('fr-FR',{timeZone:'Europe/Paris'})}</Text>}
   {pendingReceipts&&<Text>Actualisation suspendue : des accusés restent à vérifier.</Text>}
   {config.status==='pending'&&<Text>Actualisation suspendue : une demande ChatGPT attend ta décision.</Text>}
   {config.status==='error'&&<Text accessibilityRole="alert">Dernière actualisation non confirmée. Les données distantes peuvent être anciennes.</Text>}
   {config.status==='review'&&<Text accessibilityRole="alert">Partage automatique suspendu. Vérifie le nouveau périmètre et autorise-le de nouveau.</Text>}
   {config.publishedScope&&!sameScope(config.publishedScope,scope)&&<Text accessibilityRole="alert">L’ancien partage reste accessible avec ses précédents réglages jusqu’au remplacement ou à la déconnexion.</Text>}
   {service==='mcp'&&!ownerReady&&<Text accessibilityRole="alert">L’autorisation distante n’est pas confirmée. Vérifie la connexion.</Text>}
   {masked&&<Text accessibilityRole="alert">Désactive le masquage des montants dans Paramètres › Affichage avant de partager ou de valider une demande.</Text>}
   <Button label="Actualiser les données partagées" disabled={locked||masked||!configLoaded||!ownerReady} onPress={reviewRich}/>
   <Button label="Demandes à valider" secondary disabled={locked||masked||!ownerReady} onPress={()=>{void readCommands()}}/>
   <Link label="Paramètres du partage" disabled={locked||!configLoaded} run={()=>setPanel('scope')}/>
   {service==='mcp'&&owner?.registered&&owner.association==='active'&&<Link label="Autoriser à nouveau ChatGPT" disabled={locked} run={()=>{setCode('');setPanel('authorize')}}/>}
   {service==='mcp'&&<Link label="Vérifier la connexion" disabled={locked} run={()=>{void retryStatus()}}/>}
   <Link label="Déconnecter" disabled={locked} run={()=>setPanel('disconnect')}/>
  </>:association==='absente'?<>
   {service==='legacy'?<><Text>Associe Alfred au service sélectionné. Aucune donnée n’est partagée automatiquement.</Text><Button label="Associer Alfred" disabled={locked} onPress={openPair}/></>:<>
    <Text>Connexion ChatGPT par validation sur ce téléphone. Aucune donnée n’est partagée sans ton accord.</Text>
    {owner?.registered===false&&<Button label="Enregistrer ce téléphone" disabled={locked} onPress={()=>{setCode('');setEnrollment(null);setManualEnrollment(false);setPanel('enroll')}}/>}
    {owner?.registered&&<>
     <Text>{owner.authorized?'Autorisation ChatGPT accordée.':'Téléphone propriétaire enregistré. Lance la connexion du plugin dans ChatGPT.'}</Text>
     <Button label="Saisir un code ChatGPT" disabled={locked} onPress={()=>{setCode('');setPanel('authorize')}}/>
     {owner.authorized&&owner.association==='absente'&&<Button label="Associer Alfred" disabled={locked} onPress={()=>{void ownerPair()}}/>}
     {owner.association!=='absente'&&<Link label="Retirer l’association inachevée" disabled={locked} run={()=>setPanel('reset-owner-pair')}/>}
     <Link label="Déconnecter" disabled={locked} run={()=>setPanel('disconnect')}/>
    </>}
    {ownerError&&<Text accessibilityRole="alert">Impossible de vérifier l’appareil propriétaire. Réessaye, ou saisis un nouveau code d’inscription si le propriétaire l’a renouvelé.</Text>}

    <Button label="Vérifier la connexion" secondary disabled={locked} onPress={()=>{void retryStatus()}}/>
   </>}
  </>:association==='expirée'?<>
   <Text>Retire cette association avant d’en créer une nouvelle sur ce service. Aucun nouvel ordre ni partage n’est possible.</Text>
   {pendingReceipts&&<Button label="Vérifier les demandes" secondary disabled={locked||masked} onPress={()=>{void readCommands()}}/>}
   <Button label="Retirer l’association expirée" disabled={locked} onPress={()=>setPanel('disconnect')}/>
  </>:association==='révoquée'?<>
   <Text>L’actualisation automatique et l’accès ChatGPT sont arrêtés.</Text>
   {retired?.relayRevoked===true?<Text>Retrait du relais confirmé. Le journal local reste conservé jusqu’à ta vérification.</Text>:<Text accessibilityRole="alert">Retrait du relais non confirmé. Les accès ChatGPT sont déjà révoqués ; réessaye pour terminer.</Text>}
   {retired?.auditAvailable===false?<Text accessibilityRole="alert">Le journal local est illisible. Vérifie les opérations et les pochettes avant toute suppression locale.</Text>:<Text>{retired?.uncertain?'Résultat d’une modification incertain. ':''}{retired?.receipts??0} accusé(s) non confirmé(s) ; aucun rejeu automatique.</Text>}
   {retired?.relayRevoked===true?<Button label="Vérifier et terminer le retrait local" disabled={locked} onPress={()=>setPanel('finish-revoked')}/>:<Button label="Réessayer le retrait du relais" disabled={locked} onPress={()=>setPanel('disconnect')}/>}
  </>:association==='indisponible'?<>
   <Text>Impossible de vérifier l’association sur cet appareil. Actualisation et demandes indisponibles.</Text>
   {direct&&<Button label="Réessayer" disabled={locked} onPress={()=>{void retryStatus()}}/>}
   {service==='mcp'&&<Link label="Déconnecter" disabled={locked} run={()=>setPanel('disconnect')}/>}
   {service==='legacy'&&<Link label="Ouvrir Alfred privé" disabled={locked} run={website}/>}
  </>:null}
  {service==='mcp'&&association!=='lecture'&&(ownerError||association!=='absente'&&owner?.registered===false)&&<Link label="Renouveler l’inscription propriétaire" disabled={locked} run={()=>{setCode('');setEnrollment(null);setManualEnrollment(false);setPanel('enroll')}}/>}
  {direct&&typeof direct.selectService==='function'&&association!=='lecture'&&<Link label="Changer de connexion" disabled={locked} run={()=>setPanel('service')}/>}
  {direct&&service==='legacy'&&(forgetAvailable||association==='indisponible')&&<Link label="Oublier l’association locale" disabled={locked} run={()=>setPanel('forget')}/>}
  {directBusy&&<Text accessibilityLiveRegion="polite">Traitement en cours…</Text>}
  {message!==''&&<Text accessibilityLiveRegion="polite">{message}</Text>}
 </Card>
 {panel==='service'&&<BottomSheet title="Changer de connexion" close={closePanel} dismissible={!locked}>
  <Text>Service actif : {serviceInfo[service].label}. Tu peux tester l’autre service sans révoquer cette association ni modifier tes comptes locaux. Un seul service est utilisé à la fois sur le téléphone pour les publications et les demandes.</Text>
  <Text>Le changement attend la confirmation des accusés en cours. Aucun instantané n’est transféré automatiquement entre les services.</Text>
  <Button label={'Utiliser '+serviceInfo[otherService].label} disabled={locked} onPress={()=>{void changeService()}}/>
 </BottomSheet>}
 {panel==='scope'&&history&&<BottomSheet title="Paramètres du partage" close={closePanel} dismissible={!locked}>
  <Selector label="Historique des opérations" value={scope.historique} set={v=>{void updateScope({...scope,historique:v})}} choices={history.options} disabled={locked}/>
  <Text>{history.from?'Historique transmis du '+history.from+' au '+history.to+' dans la période choisie.':'Aucune opération dans la période choisie.'} {history.opIncluded>250||history.transferIncluded>100?'Limiter aux 250 dernières opérations et 100 derniers transferts.':''}</Text>
  <Selector label="Noms et libellés" value={scope.libelles?'yes':'no'} set={v=>{void updateScope({...scope,libelles:v==='yes'})}} choices={[{value:'no',label:'Masqués'},{value:'yes',label:'Visibles'}]} disabled={locked}/>
  <Text>Noms de comptes, pochettes, prévisions, règles et opérations.</Text>
  {!scope.libelles&&<Text>Le masquage des noms et libellés limite la précision des analyses et des propositions de classement de ChatGPT.</Text>}
  {history.hasSavings&&<Selector label="Comptes d’épargne" value={scope.epargne?'yes':'no'} set={v=>{void updateScope({...scope,epargne:v==='yes'})}} choices={[{value:'yes',label:'Inclure'},{value:'no',label:'Exclure'}]} disabled={locked}/>}
  {config.automatic&&<Link label="Arrêter l’actualisation automatique" disabled={locked} run={()=>{void stopAutomatic()}}/>}
  {config.publishedScope&&!sameScope(config.publishedScope,scope)&&<Text>Les réglages sont enregistrés ; publie pour remplacer les données déjà partagées.</Text>}
  <Button label="Terminer" disabled={locked} onPress={closePanel}/>
 </BottomSheet>}
 {richReview&&!masked&&<BottomSheet title="Autoriser le partage" close={clearRichReview} dismissible={!locked}>
  <Text>Comptes EUR visibles et soldes, pochettes, objectifs, catégories, règles, paie, prévisions et synthèses. Les soldes non vérifiés sont signalés. Aucun accès bancaire, transfert ou paiement.</Text>
  <Text>Historique : {richReview.from?richReview.from+' → '+richReview.to:'aucune opération'}, plafond {richReview.scope.historique} jours et 250 opérations. {richReview.scope.libelles?'Noms/libellés abrégés inclus.':'Noms/libellés masqués.'} {richReview.scope.epargne?'Épargne incluse.':'Épargne exclue.'}</Text>
  <Text>Comptes concernés : {richReview.accountNames.join(' · ')}</Text>
  <Text>{richReview.accounts} compte(s), {richReview.pockets} pochette(s), {richReview.operations}/{richReview.total} opération(s), {richReview.cycles} synthèse(s), {richReview.moves}/{richReview.moveTotal} transfert(s) local(aux). {richReview.operations<richReview.total?'Seules les opérations les plus récentes seront publiées.':''}</Text>
  <Text>Destination : {serviceInfo[service].label}. La publication volontaire remplace le dernier instantané et ses demandes en attente. Elles resteront consultables après minuit avec leur date et ancienneté, jusqu’à leur remplacement, révocation ou expiration de l’association.</Text>
  {service==='mcp'&&<>
   <Text>Si tu actives l’actualisation automatique, Alfred republiera ce périmètre lorsque l’app est ouverte après une lecture locale réussie. Un nouveau compte ou un changement du partage exige une nouvelle validation. Une demande en attente suspend l’actualisation.</Text>
   <Button label="Publier et activer l’actualisation automatique" disabled={locked||masked||!ownerReady||association!=='active'} onPress={()=>{void sendRich(true)}}/>
  </>}
  <Button label={config.automatic?'Publier uniquement (arrêter l’automatique)':'Publier sur ChatGPT'} disabled={locked||masked||!ownerReady||association!=='active'} onPress={()=>{void sendRich(false)}}/>
 </BottomSheet>}
 {candidate&&!masked&&<BottomSheet title={candidate.title} close={clearCandidate} dismissible={!locked}>
  <Text>Avant : {candidate.before}</Text><Text>Après : {candidate.after}</Text>
  <Text>La demande expire après quinze minutes. Toute différence depuis la publication entraîne un refus, et le budget sera recalculé localement.</Text>
  <Button label="Appliquer cette modification" disabled={locked||masked||association!=='active'} onPress={()=>{void decide(true)}}/>
  <Button label="Refuser" destructive disabled={locked||masked||association!=='active'} onPress={()=>{void decide(false)}}/>
 </BottomSheet>}
 {panel==='enroll'&&<BottomSheet title="Enregistrer ce téléphone" close={closePanel} dismissible={!locked}>
  {!manualEnrollment?<><Text>{association!=='absente'?'Le renouvellement de l’appareil révoque les anciens accès ChatGPT. Tu devras ensuite déconnecter l’ancien partage restant. ':''}Prépare une empreinte sur ce téléphone. Le code secret reste dans son coffre. Renseigne seulement l’empreinte et l’expiration dans la configuration privée du MCP, puis active l’inscription.</Text>
   {enrollment?<><Text selectable>{enrollment.hash}</Text><Text selectable>{new Date(enrollment.expires).toISOString()}</Text><Button label="Activer l’inscription" disabled={locked||enrollment.expires<=Date.now()} onPress={()=>{void activateEnrollment()}}/><Link label="Préparer une nouvelle empreinte" disabled={locked} run={()=>{void prepareEnrollment(true)}}/></>:<Button label="Préparer l’inscription" disabled={locked} onPress={()=>{void prepareEnrollment()}}/>}
   <Link label="J’ai déjà un code propriétaire" disabled={locked} run={()=>setManualEnrollment(true)}/>
  </>:<><Text>Saisis le code propriétaire à usage unique fourni lors de la configuration privée du MCP. Ne le partage pas.</Text>
   <TextInput accessibilityLabel="Code propriétaire" placeholder="Coller le code" value={code} onChangeText={setCode} secureTextEntry autoCorrect={false} autoComplete="off" importantForAutofill="no" autoCapitalize="none" maxLength={43} editable={!locked}/>
   <Button label="Confirmer l’inscription" disabled={locked||!/^[A-Za-z0-9_-]{43}$/.test(code.trim())} onPress={()=>{void enroll()}}/>
  </>}
 </BottomSheet>}
 {panel==='authorize'&&<BottomSheet title="Autoriser ChatGPT" close={closePanel} dismissible={!locked}>
  <Text>Depuis la connexion du plugin Alfred dans ChatGPT, copie le code affiché puis vérifie sa demande ici. N’approuve que la connexion que tu viens d’initier.</Text>
  <TextInput accessibilityLabel="Code ChatGPT" placeholder="Coller le code" value={code} onChangeText={setCode} secureTextEntry autoCorrect={false} autoComplete="off" importantForAutofill="no" autoCapitalize="none" maxLength={22} editable={!locked}/>
  <Button label="Vérifier le code" disabled={locked||!/^[A-Za-z0-9_-]{22}$/.test(code.trim())} onPress={()=>{void inspect()}}/>
 </BottomSheet>}
 {ownerReview&&<BottomSheet title="Confirmer l’accès ChatGPT" close={clearOwnerReview} dismissible={!locked}>
  <Text>Client : {ownerReview.clientName} · Destination : {ownerReview.redirectUri}</Text>
  <Text>Lecture du dernier instantané publié uniquement. Aucun accès bancaire ni modification directe.</Text>
  {ownerReview.scope.includes('alfred:propose')&&<Selector label="Propositions de modification" value={allowProposals?'yes':'no'} set={v=>setAllowProposals(v==='yes')} choices={[{value:'no',label:'Refuser'},{value:'yes',label:'Autoriser (validation dans Alfred)'}]} disabled={locked}/>}
  <Text>Autorisation valable pour cette demande jusqu’à {new Date(ownerReview.expiresAt).toLocaleTimeString('fr-FR',{timeZone:'Europe/Paris'})}. Confirme uniquement si tu as demandé cette connexion.</Text>
  <Button label="Autoriser" disabled={locked} onPress={()=>{void decideOwner(true)}}/>
  <Button label="Refuser" destructive disabled={locked} onPress={()=>{void decideOwner(false)}}/>
 </BottomSheet>}
 {panel==='reset-owner-pair'&&<BottomSheet title="Retirer l’association inachevée" close={closePanel} dismissible={!locked}>
  <Text>Retire le partage incomplet sur le MCP pour recommencer l’association. L’autorisation ChatGPT et les données locales restent intactes.</Text>
  <Button label="Retirer" destructive disabled={locked} onPress={()=>{void resetOwnerPair()}}/>
 </BottomSheet>}
 {panel==='pair'&&<BottomSheet title="Associer Alfred" close={closePanel} dismissible={!locked}>
  <Text>Ouvre {serviceInfo[service].label} authentifié, puis copie le code d’association à usage unique. Il autorise uniquement cet appareil et contient sa clé privée de chiffrement. Ne le partage pas.</Text>
  <Button label="Ouvrir Alfred privé" secondary onPress={website} disabled={locked}/>
  <TextInput accessibilityLabel="Code d’association" placeholder="Coller le code" value={code} onChangeText={setCode} secureTextEntry autoCorrect={false} autoComplete="off" importantForAutofill="no" autoCapitalize="none" maxLength={150} editable={!locked} style={{padding:14,minHeight:44,borderRadius:10,backgroundColor:'#101220'}}/>
  <Button label="Confirmer l’association" disabled={locked||association!=='absente'||!code.trim()} onPress={()=>{void pair()}}/>
 </BottomSheet>}
 {panel==='disconnect'&&<BottomSheet title="Déconnecter Alfred" close={closePanel} dismissible={!locked}>
  <Text>Le dernier instantané publié sur {serviceInfo[service].label} sera retiré. {service==='mcp'?'Les accès ChatGPT seront révoqués ; le téléphone restera enregistré.':''} L’autre connexion et tes données locales sont conservées. Tu pourras réassocier Alfred avec un nouveau code. Les réponses déjà données dans ChatGPT ne sont pas effacées.</Text>
  <Button label="Retirer l’association" destructive disabled={locked} onPress={()=>{void disconnect()}}/>
  {forgetAvailable&&service==='legacy'&&<Link label="Ouvrir Alfred privé" disabled={locked} run={website}/>}
 </BottomSheet>}
 {panel==='finish-revoked'&&retired?.relayRevoked&&<BottomSheet title="Terminer le retrait local" close={closePanel} dismissible={!locked}>
  <Text>Les accès ChatGPT et le relais sont révoqués. Vérifie les résultats dans Alfred avant de retirer le journal local et ses accusés non confirmés. Cette action n’applique ni n’annule aucune modification.</Text>
  <Button label="J’ai vérifié, retirer le journal local" destructive disabled={locked} onPress={()=>{void finishRetired()}}/>
 </BottomSheet>}
 {panel==='forget'&&<BottomSheet title="Oublier l’association locale" close={closePanel} dismissible={!locked}>
  <Text>Cette action retire uniquement la clé et le jeton du téléphone pour {serviceInfo[service].label}. Retire d’abord l’association depuis ce service pour révoquer l’accès distant. Aucun oubli si un accusé ou résultat local reste incertain.</Text>
  <Link label="Ouvrir Alfred privé" disabled={locked} run={website}/>
  <Button label="Effacer uniquement sur le téléphone" destructive disabled={locked} onPress={()=>{void forget()}}/>
 </BottomSheet>}
 </>;
}
