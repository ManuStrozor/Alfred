import React,{useEffect,useMemo,useRef,useState} from 'react';
import {AppState,Linking,NativeModules,Platform} from 'react-native';
import {CHATGPT_CONNECT_URL,CHATGPT_CALLBACK,CHATGPT_CLIENT,chatGptContinueUrl,chatGptAppFlow,type ChatGptAppLink} from '../data/chatGptAppLinks';
import {parisBudgetDay,type LocalSnapshot} from '../data/localRefresh';
import {richSnapshot,sharingAccountIdentity,previewChange,previewBatch,isBatch,legacyPublication,validSharedReminderState,type RichPublicationDetails,type RichScope,type RequestedChange,type RequestedBatch,type RequestedCommand} from '../data/chatGptRich';
import {initialShareConfiguration,parseShareConfiguration,publishAutomaticSharing,sharingHistory,sharingFamilyCounts,sameScope,type ShareConfiguration} from '../data/chatGptSharing';
import {SHARE_FAMILIES,SHARE_FAMILY_LABELS,familyEnabled,setShareFamily,explicitShareScope,type ShareFamily} from '../data/shareFamilies';
import {stableUi} from './uiProfile';
import {remindersAvailable,reminderState} from './ReminderBridge';
import {BottomSheet} from './AlertPanel';
import {Card,Button,Link,Toggle} from './components';
import {Selector} from './Selectors';
import {Text,TextInput,View} from './nativeTheme';

export type DirectService='mcp';
const service:DirectService='mcp';
const serviceLabel='Alfred';
type RetiredAudit={relayRevoked:boolean;auditAvailable:boolean;uncertain:boolean;receipts:number;pending:boolean};
type OwnerStatus={registered:boolean;authorized:boolean;association:'absente'|'active'|'expirée'|'à terminer'};
type Enrollment={hash:string;expires:number};
type OwnerReview={code:string;expiresAt:string;scope:('alfred:read'|'alfred:propose')[];clientName:string;redirectUri:string};
type DirectModule={disconnectMcp:(expected:DirectService)=>Promise<string>;finishRevokedAssociation:(expected:DirectService)=>Promise<boolean>;prepareEnrollment:(regenerate:boolean,service:DirectService)=>Promise<string>;activateEnrollment:(service:DirectService)=>Promise<boolean>;sharingConfiguration:(service:DirectService)=>Promise<string>;setSharingScope:(json:string,service:DirectService)=>Promise<string>;stopAutomaticSharing:(service:DirectService)=>Promise<boolean>;pauseAutomaticSharing:(service:DirectService,review:boolean)=>Promise<boolean>;publishScoped:(json:string,proof:string,accounts:string,automatic:boolean,service:DirectService,background:boolean)=>Promise<number>;publishAutomatic:(json:string,proof:string,accounts:string,service:DirectService,background:boolean)=>Promise<boolean>;stopBackgroundSharing:(service:DirectService)=>Promise<boolean>;ownerStatus:(service:DirectService)=>Promise<string>;enrollOwner:(code:string,service:DirectService)=>Promise<boolean>;inspectOwnerAuthorization:(code:string,service:DirectService)=>Promise<string>;decideOwnerAuthorization:(code:string,approve:boolean,allowProposals:boolean,service:DirectService)=>Promise<boolean>;pairOwner:(service:DirectService)=>Promise<boolean>;resetOwnerPair:(service:DirectService)=>Promise<boolean>;connectionStatus:()=>Promise<string>;readCommand:(expected:DirectService)=>Promise<string|null>;validateCommand:(id:string,generation:number,json:string,proof:string,commit:boolean,expected:DirectService)=>Promise<boolean>;commandReceipt:(id:string,status:'applied'|'rejected'|'conflict',expected:DirectService)=>Promise<string>;validateBatchCommand:(id:string,generation:number,json:string,proof:string,count:number,selected:number,commit:boolean,expected:DirectService)=>Promise<boolean>;commandBatchReceipt:(id:string,status:'applied'|'rejected'|'conflict',count:number,applied:number,expected:DirectService)=>Promise<string>};
const backgroundWork=Platform.OS==='android'?NativeModules.AlfredBackgroundWork as {configureSnapshot:(enabled:boolean)=>Promise<boolean>}|undefined:undefined;
const backgroundWorkAvailable=typeof backgroundWork?.configureSnapshot==='function';
async function configureBackgroundWork(enabled:boolean){
 if(!backgroundWorkAvailable)return !enabled;
 try{return await backgroundWork!.configureSnapshot(enabled)===true;}catch{return false;}
}
const direct=Platform.OS==='android'?NativeModules.AlfredDirectPublish as DirectModule|undefined:undefined;
async function enrichedPublication():Promise<RichPublicationDetails>{
 if(remindersAvailable)try{const r=await reminderState();return {enriched:true,revision:2,scheduleCapable:true,reminders:{actifs:r.enabled,autorises:r.allowed,sains:r.healthy,delai_jours:r.lead}};}catch{}
 return {enriched:true,revision:2,scheduleCapable:true,reminders:null};
}
function readPublicationContext(p:{enriched?:unknown;reminders?:unknown;analysisVersion?:unknown;scheduleCapable?:unknown}):RichPublicationDetails{
 // A legacy native module did not supply these keys. Do not select the new
 // projection when reconstructing an old pending command. Explicitly malformed
 // metadata fails closed. Rebuild key insertion order used in the document.
 if(p.enriched===undefined&&p.reminders===undefined&&p.analysisVersion===undefined&&p.scheduleCapable===undefined)return legacyPublication;
 if(p.scheduleCapable!==undefined&&(typeof p.scheduleCapable!=='boolean'||p.scheduleCapable&&(!p.enriched||p.analysisVersion!==1))||typeof p.enriched!=='boolean'||!validSharedReminderState(p.reminders)||!p.enriched&&p.reminders!==null||p.analysisVersion!==undefined&&p.analysisVersion!==0&&(p.analysisVersion!==1||!p.enriched))throw Error('Contexte de publication incompatible.');
 const r=p.reminders;return {enriched:p.enriched,...(p.scheduleCapable===true?{scheduleCapable:true}:{}),...(p.analysisVersion===1?{revision:2 as const}:{}),reminders:r?{actifs:r.actifs,autorises:r.autorises,sains:r.sains,delai_jours:r.delai_jours}:null};
}
export async function publishChatGptRich(snapshot:LocalSnapshot,scope:RichScope,service:DirectService,approvedAccounts:string,automatic:boolean,background=false){
 if(!direct||snapshot.day!==parisBudgetDay()||stableUi(snapshot.prefs).hideAmounts)throw Error('Publication directe indisponible. Vérifie les données locales et le masquage.');
 const p=richSnapshot(snapshot,scope,new Date(),true,await enrichedPublication());
 if(sharingAccountIdentity(snapshot,scope)!==approvedAccounts)throw Error('Les comptes à partager ont changé. Vérifie le nouvel aperçu.');
 return direct.publishScoped(p.json,p.proof,approvedAccounts,automatic,service,background&&automatic);
}
export async function backgroundShareAllowed(){
 if(!direct||typeof direct.sharingConfiguration!=='function')return false;
 const status=JSON.parse(await direct.connectionStatus()) as {service:unknown;association:unknown;pending:unknown};
 if(status.service!=='mcp'||status.association!=='active'){
  if(status.service==='mcp'&&['révoquée','absente','expirée'].includes(String(status.association)))await configureBackgroundWork(false);
  return false;
 }
 const config=parseShareConfiguration(await direct.sharingConfiguration('mcp'));
 if(!config.automatic||!config.background){await configureBackgroundWork(false);return false;}
 return status.pending===false;
}
/** Mask changes are local preference writes in the shared budget lane.
 * Stop durable automation before either hiding or revealing amounts, including
 * a pending-receipt case where the normal auto pipeline does no projection. */
export async function suspendShareForAmountMask(becomingMasked:boolean){
 // Always allow the local privacy setting to become more restrictive even
 // if the native preference store is temporarily unavailable. The fresh
 // snapshot check independently refuses every masked publication. Revealing
 // amounts must first confirm stop, so an old grant cannot revive silently.
 let stopped=false;
 try{stopped=!direct||await direct.stopAutomaticSharing('mcp')===true;}catch{}
 await configureBackgroundWork(false);
 if(!stopped&&!becomingMasked)throw Error('Arrêt du partage automatique non confirmé. Réessaye avant de désactiver le masquage.');
 return stopped;
}
export async function markBackgroundShareReadError(){
 try{if(direct&&await backgroundShareAllowed())await direct.pauseAutomaticSharing('mcp',false);}catch{}
}
export async function autoShareChatGpt(snapshot:LocalSnapshot,background=false,canSend:()=>Promise<boolean>=async()=>true){
 if(!direct||typeof direct.sharingConfiguration!=='function')return false;
 return publishAutomaticSharing(snapshot,direct,new Date(),await enrichedPublication(),background,canSend);
}
export async function validateChatGptCommand(snapshot:LocalSnapshot,scope:RichScope,cmd:RequestedChange,commit:boolean,service:DirectService,batchCapable=true,publication:RichPublicationDetails=legacyPublication){
 if(!direct)throw Error('Connexion indisponible.');
 const p=richSnapshot(snapshot,scope,new Date(cmd.base),batchCapable,publication);const action=previewChange(p,cmd);
 if(!await direct.validateCommand(cmd.id,cmd.base,p.json,p.proof,commit,service)||snapshot.day!==parisBudgetDay()||cmd.expires<=Date.now())throw Error('Les données ont changé ou la demande n’est plus valide. Republie ton budget.');
 return action;
}
export async function validateChatGptBatch(snapshot:LocalSnapshot,scope:RichScope,cmd:RequestedBatch,commit:boolean,service:DirectService,selection:readonly string[]=[],publication:RichPublicationDetails=legacyPublication){
 if(!direct)throw Error('Connexion indisponible.');
 const p=richSnapshot(snapshot,scope,new Date(cmd.base),true,publication);const action=previewBatch(p,cmd);
 const targets=new Set(action.rows.map(r=>r.target));
 if(commit&&(selection.length===0||new Set(selection).size!==selection.length||selection.some(ref=>!targets.has(ref))))throw Error('Sélection invalide.');
 if(!await direct.validateBatchCommand(cmd.id,cmd.base,p.json,p.proof,action.rows.length,selection.length,commit,service)||snapshot.day!==parisBudgetDay()||cmd.expires<=Date.now())throw Error('Les données ont changé ou la demande n’est plus valide. Republie ton budget.');
 return action;
}
type Association='lecture'|'absente'|'active'|'expirée'|'révoquée'|'indisponible';
type Panel='scope'|'disconnect'|'enroll'|'authorize'|'reset-owner-pair'|'finish-revoked';
type FamilyCounts=ReturnType<typeof sharingFamilyCounts>;
type FamilyPreview={snapshot:LocalSnapshot;scope:RichScope;counts:FamilyCounts|null};
type Review={scope:RichScope;day:string;accountIdentity:string;accountNames:string[];from:string|null;to:string|null;counts:FamilyCounts};
const familyNouns:Record<ShareFamily,[string,string]>={comptes:['compte','comptes'],budget:['budget','budgets'],pochettes:['pochette','pochettes'],operations:['opération','opérations'],deplacements:['déplacement','déplacements'],previsions:['prévision','prévisions'],previsionnel:['projection','projections'],cycles:['cycle','cycles'],regles:['règle','règles'],paie:['salaire','salaires'],rappels:['état des rappels','états des rappels']};
const activeFamilies=(scope:RichScope)=>SHARE_FAMILIES.filter(key=>familyEnabled(scope,key));
function countLabel(key:ShareFamily,count:FamilyCounts[ShareFamily]){
 const n=count.transmitted,total=count.total;
 return (n!==total?n+'/'+total:String(n))+' '+familyNouns[key][(n!==total?total:n)>1?1:0];
}
type ConnectorProps={snapshot:LocalSnapshot;saving:boolean;shareRevision:number;publishRich:(scope:RichScope,service:DirectService,accounts:string,automatic:boolean,background:boolean)=>Promise<number>;applyChange:(scope:RichScope,cmd:RequestedCommand,service:DirectService,batchCapable:boolean,selection?:readonly string[],publication?:RichPublicationDetails)=>Promise<boolean>;afterReceipt:()=>void;appLink?:ChatGptAppLink;consumeAppLink?:(link:ChatGptAppLink)=>void};
type Candidate={scope:RichScope;command:RequestedCommand;title:string;batchCapable:boolean;publication:RichPublicationDetails;before?:string;after?:string;rows?:{target:string;before:string;after:string}[]};
const BATCH_PAGE=12;
const associationLabel:Record<Association,string>={lecture:'Vérification de la connexion…',absente:'Non connecté',active:'Connecté sur cet appareil',expirée:'Association expirée',révoquée:'Accès ChatGPT révoqué',indisponible:'Connexion indisponible'};

export function ChatGptConnector({snapshot,saving,shareRevision,publishRich,applyChange,afterReceipt,appLink,consumeAppLink}:ConnectorProps){
 const [config,setConfig]=useState<ShareConfiguration>(initialShareConfiguration),[configLoaded,setConfigLoaded]=useState(false),scope=config.scope;
 const [owner,setOwner]=useState<OwnerStatus|null>(null),[ownerError,setOwnerError]=useState(false),[ownerReview,setOwnerReview]=useState<OwnerReview|null>(null),[allowProposals,setAllowProposals]=useState(false),[enrollment,setEnrollment]=useState<Enrollment|null>(null),[manualEnrollment,setManualEnrollment]=useState(false),[retired,setRetired]=useState<RetiredAudit|null>(null);
 const [backgroundReview,setBackgroundReview]=useState(false);
 const [richReview,setRichReview]=useState<Review|null>(null),[candidate,setCandidate]=useState<Candidate|null>(null),[selection,setSelection]=useState<string[]>([]),[batchPage,setBatchPage]=useState(0);
 const [association,setAssociation]=useState<Association>('lecture'),[code,setCode]=useState(''),[panel,setPanel]=useState<Panel|null>(null),[directBusy,setDirectBusy]=useState(false),[message,setMessage]=useState('');
 const [authorizationDetails,setAuthorizationDetails]=useState(false);
 const [foregroundRevision,setForegroundRevision]=useState(0);
 const handledForeground=useRef(0),screenMounted=useRef(true);
 const automaticReview=useRef<Extract<ChatGptAppLink,{kind:'authorize'}>|null>(null);
 const [pendingReceipts,setPendingReceipts]=useState(false),[legacyJournal,setLegacyJournal]=useState(false);
 const inFlight=useRef(false),statusEpoch=useRef(0),reviewRef=useRef<Review|null>(null),ownerReviewRef=useRef<OwnerReview|null>(null),candidateRef=useRef<typeof candidate>(null),selectionRef=useRef<string[]>([]);
 reviewRef.current=richReview;ownerReviewRef.current=ownerReview;candidateRef.current=candidate;
 const ownerReady=!!owner?.authorized&&owner.association==='active';
 const masked=stableUi(snapshot.prefs).hideAmounts,locked=saving||directBusy||association==='lecture',stale=snapshot.day!==parisBudgetDay();
 const history=useMemo(()=>{if(panel!=='scope'||masked||!configLoaded||stale)return null;try{return sharingHistory(snapshot,scope)}catch{return null;}},[panel,snapshot,scope,masked,configLoaded,stale]);
 const [familyPreview,setFamilyPreview]=useState<FamilyPreview|null>(null),previewEpoch=useRef(0);
 const currentPreview=panel==='scope'&&!masked&&!stale&&familyPreview?.snapshot===snapshot&&familyPreview.scope===scope?familyPreview:null;
 // A real projection is needed to count what actually survives the sharing
 // and bytes limits. Do not compute it on the ordinary connected card.
 useEffect(()=>{
  const epoch=++previewEpoch.current;
  if(panel!=='scope'||masked||!configLoaded||stale){setFamilyPreview(null);return;}
  let cancelled=false;
  void (async()=>{
   try{
    const publication=await enrichedPublication();if(cancelled||previewEpoch.current!==epoch)return;
    const projection=richSnapshot(snapshot,explicitShareScope(scope),new Date(),true,publication);
    if(!cancelled&&previewEpoch.current===epoch)setFamilyPreview({snapshot,scope,counts:sharingFamilyCounts(projection.payload)});
   }catch{if(!cancelled&&previewEpoch.current===epoch)setFamilyPreview({snapshot,scope,counts:null});}
  })();
  return ()=>{cancelled=true;};
 },[panel,snapshot,scope,masked,configLoaded,stale]);
 const guard=useRef({saving,masked,association,pendingReceipts,ownerReady});guard.current={saving,masked,association,pendingReceipts,ownerReady};
 const snapshotRef=useRef(snapshot);snapshotRef.current=snapshot;
 const currentAssociation=async(remote=true)=>{
  const epoch=++statusEpoch.current;
  if(!direct){setAssociation('indisponible');return;}
  try{
   if(typeof direct.connectionStatus!=='function'){setAssociation('indisponible');return;}
   const response=JSON.parse(await direct.connectionStatus()) as {service:unknown;association:unknown;pending:unknown;retired?:RetiredAudit;legacyJournal?:boolean};
   if(response.service!=='mcp'||!['absente','active','expirée','révoquée','indisponible'].includes(String(response.association))||typeof response.pending!=='boolean')throw Error('État de connexion invalide.');
   let nextConfig:ShareConfiguration|null=null;try{nextConfig=parseShareConfiguration(await direct.sharingConfiguration(response.service));}catch{/* local slot can be corrupt; owner revoke remains available */}
   let state:OwnerStatus|null=null,failed=false;
   const checkOwner=remote;
   if(checkOwner){
    try{state=JSON.parse(await direct.ownerStatus('mcp')) as OwnerStatus;if(typeof state.registered!=='boolean'||typeof state.authorized!=='boolean'||!['absente','active','expirée','à terminer'].includes(state.association))throw Error();}
    catch{state=null;failed=true;}
   }
   if(epoch!==statusEpoch.current)return;
   if(nextConfig&&!nextConfig.background&&response.association!=='active')void configureBackgroundWork(false);
   setLegacyJournal(response.legacyJournal===true);setAssociation(response.association as Association);setPendingReceipts(response.pending);setConfig(nextConfig??initialShareConfiguration);setConfigLoaded(nextConfig!==null);setRetired(response.association==='révoquée'?response.retired??null:null);
   if(checkOwner){setOwner(state);setOwnerError(failed);}
   return {local:response.association as Association,owner:state};
  }catch{if(epoch===statusEpoch.current){setAssociation('indisponible');setConfigLoaded(false);}}
 };
 useEffect(()=>{if(!inFlight.current)void currentAssociation(association==='lecture')},[shareRevision,foregroundRevision]);
 useEffect(()=>{
  screenMounted.current=true;
  const sub=AppState.addEventListener('change',state=>{if(state==='active')setForegroundRevision(n=>n+1);});
  // A return via Android Back or re-opening the screen can omit the URL event.
  if(AppState.currentState==='active'&&chatGptAppFlow.pending())setForegroundRevision(n=>n+1);
  return ()=>{screenMounted.current=false;sub.remove();};
 },[]);
 const clearRichReview=()=>{reviewRef.current=null;setRichReview(null);setBackgroundReview(false);};
 const clearOwnerReview=()=>{ownerReviewRef.current=null;setOwnerReview(null);automaticReview.current=null;setAuthorizationDetails(false);chatGptAppFlow.clear();};
 const selectTargets=(next:string[])=>{selectionRef.current=next;setSelection(next);};
 const clearCandidate=()=>{candidateRef.current=null;setCandidate(null);selectTargets([]);setBatchPage(0);};
 useEffect(()=>{if(masked){clearRichReview();clearCandidate();}},[masked]);
 const start=(privateData=false,requireActive=false)=>{
  const g=guard.current;
  if(inFlight.current||g.saving||g.association==='lecture'||privateData&&g.masked||requireActive&&(g.association!=='active'||!g.ownerReady))return false;
  statusEpoch.current++;inFlight.current=true;setDirectBusy(true);setMessage('');return true;
 };
 const finish=()=>{inFlight.current=false;setDirectBusy(false)};
 const retryStatus=async()=>{if(!start())return;try{await currentAssociation()}finally{finish()}};
 const updateScope=async(next:RichScope)=>{
  if(!direct||!configLoaded||!start())return;
  try{const updated=parseShareConfiguration(await direct.setSharingScope(JSON.stringify(next),service));setConfig(updated);if(!updated.background)void configureBackgroundWork(false);}
  catch{setMessage('Impossible d’enregistrer ce réglage. Réessaye.');}
  finally{finish();}
 };
 const stopAutomatic=async()=>{
  if(!direct||!start())return;try{await direct.stopAutomaticSharing(service);void configureBackgroundWork(false);setConfig(parseShareConfiguration(await direct.sharingConfiguration(service)));setMessage('Actualisation automatique arrêtée. Les données déjà publiées restent accessibles jusqu’au retrait du partage.');}catch{setMessage('Impossible de confirmer l’arrêt. Réessaye.');}finally{finish();}
 };
 const prepareEnrollment=async(regenerate=false)=>{
  if(!direct||!start())return;
  try{const pending=JSON.parse(await direct.prepareEnrollment(regenerate,service)) as Enrollment;
   if(!/^[a-f0-9]{64}$/.test(pending.hash)||!Number.isSafeInteger(pending.expires)||pending.expires<=Date.now())throw Error('Empreinte invalide.');
   setEnrollment(pending);setManualEnrollment(false);
  }catch(e){setMessage(e instanceof Error?e.message:'Préparation impossible.');}
  finally{finish();}
 };
 const activateEnrollment=async()=>{
  if(!direct||!enrollment||enrollment.expires<=Date.now()||!start())return;
  try{await direct.activateEnrollment(service);setEnrollment(null);setPanel(null);await currentAssociation();setMessage(association==='absente'?'Téléphone propriétaire enregistré. Connecte le plugin dans ChatGPT pour demander une autorisation.':'Téléphone propriétaire renouvelé. Déconnecte l’ancienne association avant de reconnecter ChatGPT.');}
  catch(e){setMessage(e instanceof Error?e.message:'Inscription impossible.');}
  finally{finish();}
 };
 const enroll=async()=>{
  if(!direct||!/^[A-Za-z0-9_-]{43}$/.test(code.trim())||!start())return;
  const transient=code.trim();setCode('');setPanel(null);
  try{await direct.enrollOwner(transient,service);await currentAssociation();setMessage(association==='absente'?'Téléphone propriétaire enregistré. Connecte le plugin dans ChatGPT pour demander une autorisation.':'Téléphone propriétaire renouvelé. Déconnecte l’ancienne association avant de reconnecter ChatGPT.');}
  catch(e){setMessage(e instanceof Error?e.message:'Inscription impossible.');}
  finally{finish();}
 };
 const beginChatGpt=async()=>{
  if(!direct||!owner?.registered||!start())return;
  chatGptAppFlow.begin(owner.authorized===false&&owner.association==='absente'&&association==='absente');
  try{await Linking.openURL(CHATGPT_CONNECT_URL);}
  catch{chatGptAppFlow.clear();setMessage('Impossible d’ouvrir ChatGPT. Utilise Autre méthode.');}
  finally{finish();}
 };
 const inspect=async(link?:Extract<ChatGptAppLink,{kind:'authorize'}>)=>{
  if(!direct||!link&&!/^[A-Za-z0-9_-]{22}$/.test(code.trim())||!start())return;
  const transient=link?.code??code.trim();setCode('');setPanel(null);setAuthorizationDetails(!link);
  try{const review=JSON.parse(await direct.inspectOwnerAuthorization(transient,service)) as OwnerReview;
   if(review.code!==transient||!Array.isArray(review.scope)||!review.scope.includes('alfred:read')||review.scope.some(x=>x!=='alfred:read'&&x!=='alfred:propose')||!Number.isFinite(Date.parse(review.expiresAt))||Date.parse(review.expiresAt)<=Date.now()||typeof review.clientName!=='string'||typeof review.redirectUri!=='string')throw Error('Demande d’autorisation invalide.');
   if(link&&(review.clientName!==CHATGPT_CLIENT||review.redirectUri!==CHATGPT_CALLBACK))throw Error('Demande d’autorisation invalide.');
   automaticReview.current=link??null;setAllowProposals(false);setOwnerReview(review);
  }catch{automaticReview.current=null;chatGptAppFlow.clear();setMessage('Autorisation indisponible. Recommence ou utilise Autre méthode.');}
  finally{finish();}
 };
 const decideOwner=async(approve:boolean)=>{
  if(!direct||!ownerReview||Date.parse(ownerReview.expiresAt)<=Date.now()||!start())return;
  if(ownerReviewRef.current!==ownerReview){finish();return;}const review=ownerReview,link=automaticReview.current;
  ownerReviewRef.current=null;setOwnerReview(null);automaticReview.current=null;setAuthorizationDetails(false);
  try{
   if(!await direct.decideOwnerAuthorization(review.code,approve,approve&&review.scope.includes('alfred:propose')&&allowProposals,service))throw Error();
   if(link){
    if(approve&&!chatGptAppFlow.approve())throw Error();
    if(!approve)chatGptAppFlow.clear();
    await Linking.openURL(chatGptContinueUrl(link));
    setMessage(approve?'Finalisation de la connexion…':'Autorisation refusée.');
   }else{
    chatGptAppFlow.clear();await currentAssociation();setMessage(approve?'Autorisation accordée sur le téléphone. Retourne dans ChatGPT et clique sur Continuer, puis vérifie la connexion ici.':'Autorisation refusée.');
   }
  }catch{chatGptAppFlow.clear();setMessage('Autorisation impossible. Recommence ou utilise Autre méthode.');}
  finally{finish();}
 };
 const completeAppLink=async(returnLink:boolean)=>{
  if(!direct||!start())return;
  try{
   if(returnLink&&!chatGptAppFlow.noteReturn()){
    const verified=await currentAssociation();
    // A duplicate return may race with an already confirmed association.
    // Preserve that result, but never start a second pairing or claim new access.
    if(verified?.owner?.registered&&verified.owner.authorized&&verified.owner.association==='active'&&verified.local==='active'&&(message==='ChatGPT connecté.'||message==='Alfred est associé. Aucun partage effectué.'))setMessage(message);
    else setMessage('Connexion non confirmée. Vérifie la connexion ou utilise Autre méthode.');
    return;
   }
   let pending=chatGptAppFlow.pending();
   if(!pending)return;
   let verified=await currentAssociation();
   // Only retry a read, not a pairing mutation. A native/browser return can
   // precede the owner-state refresh. No polling in background, after leaving
   // the screen, or after an expired/refused local flow.
   if(!verified?.owner?.registered||!verified.owner.authorized){
    if(screenMounted.current&&AppState.currentState==='active'&&chatGptAppFlow.pending()){
     await new Promise<void>(resolve=>setTimeout(resolve,750));
     if(screenMounted.current&&AppState.currentState==='active'&&chatGptAppFlow.pending())verified=await currentAssociation();
    }
   }
   pending=chatGptAppFlow.pending();
   if(!screenMounted.current||AppState.currentState!=='active'||!pending)return;
   if(!verified?.owner?.registered||!verified.owner.authorized){setMessage('Connexion non confirmée. Reviens après la validation ou vérifie la connexion.');return;}
   // A foreground event alone cannot establish that the Site exchanged its
   // OAuth grant. It may recover a first association only after a new local
   // approval and newly confirmed native authorization. The verified Site
   // return remains the nominal path and the only claim of ChatGPT success.
   if(pending.phase==='approved'&&(pending.returned||pending.resumePair)&&verified.owner.association==='absente'&&verified.local==='absente'){
    if(chatGptAppFlow.completed()!=='approved')return;
    if(!await direct.pairOwner(service))throw Error();
    verified=await currentAssociation();
    if(verified?.owner?.registered&&verified.owner.authorized&&verified.owner.association==='active'&&verified.local==='active')setMessage(pending.returned?'ChatGPT connecté.':'Alfred est associé. Aucun partage effectué.');
    else setMessage('Association non confirmée. Vérifie la connexion.');
   }else if(pending.returned&&verified.owner.association==='active'&&verified.local==='active'){
    if(chatGptAppFlow.completed())setMessage('ChatGPT connecté.');
   }else{
    // Do not mistake an existing grant for completion of a new authorization.
    setMessage('Connexion non confirmée. Vérifie la connexion ou utilise Autre méthode.');
   }
  }catch{chatGptAppFlow.clear();await currentAssociation();setMessage('Connexion non confirmée. Réessaye depuis Alfred.');}
  finally{finish();}
 };
 // Retain a legitimate return signal even while foreground verification is in
 // flight; the actual native operation still waits for the normal guard.
 useEffect(()=>{if(appLink?.kind==='connected')chatGptAppFlow.noteReturn();},[appLink]);
 useEffect(()=>{
  if(locked||inFlight.current||ownerReview||richReview||candidate||panel||AppState.currentState!=='active')return;
  if(appLink){
   consumeAppLink?.(appLink);
   handledForeground.current=foregroundRevision;
   if(appLink.kind==='authorize'){
    if(!owner?.registered||!chatGptAppFlow.claim()){setMessage('Demande non initiée dans Alfred. Recommence la connexion ou utilise Autre méthode.');return;}
    void inspect(appLink);
   }else void completeAppLink(true);
   return;
  }
  if(handledForeground.current===foregroundRevision)return;
  handledForeground.current=foregroundRevision;
  if(chatGptAppFlow.pending())void completeAppLink(false);
 },[appLink,locked,owner,ownerReview,richReview,candidate,panel,foregroundRevision]);
 const ownerPair=async()=>{
  if(!direct||!owner?.authorized||owner.association!=='absente'||association!=='absente'||!start())return;
  try{await direct.pairOwner(service);await currentAssociation();setMessage('Alfred est associé. Aucun partage effectué.');}
  catch(e){await currentAssociation();setMessage(e instanceof Error?e.message:'Association impossible.');}
  finally{finish();}
 };
 const resetOwnerPair=async()=>{
  if(!direct||association!=='absente'||!start())return;setPanel(null);
  try{await direct.resetOwnerPair(service);await currentAssociation();setMessage('Association inachevée retirée. Tu peux recommencer.');}
  catch(e){await currentAssociation();setMessage(e instanceof Error?e.message:'Révocation non confirmée.');}
  finally{finish();}
 };
 const reviewRich=async()=>{
  if(locked||masked||stale||association!=='active'||inFlight.current||!configLoaded||!ownerReady||!start(true,true))return;
  setPanel(null);setBackgroundReview(false);
  try{const publication=await enrichedPublication();if(guard.current.masked||guard.current.saving||snapshotRef.current!==snapshot){setMessage('Les données ont changé. Vérifie le nouvel aperçu.');return;}
   const nextScope=explicitShareScope(scope),projection=richSnapshot(snapshot,nextScope,new Date(),true,publication),p=projection.payload,coverage=p.enrichissement?.historique;
   const accountNames=familyEnabled(nextScope,'comptes')?p.comptes.map(a=>a.nom).filter((name):name is string=>typeof name==='string'&&name.length>0):[];
   setRichReview({scope:nextScope,day:snapshot.day,accountIdentity:sharingAccountIdentity(snapshot,nextScope),accountNames,from:coverage?.debut_transmis??null,to:coverage?.fin_transmis??null,counts:sharingFamilyCounts(p)});setMessage('');}
  catch(e){setMessage(e instanceof Error?e.message:'Instantané indisponible.')}finally{finish();}
 };
 const sendRich=async(automatic:boolean)=>{
  if(!richReview||reviewRef.current!==richReview)return;
  if(richReview.day!==parisBudgetDay()){clearRichReview();setMessage('Nouvelle journée : actualise Alfred et vérifie le nouvel aperçu.');return;}
  if(!start(true,true))return;
  const review=richReview,background=automatic&&backgroundReview;clearRichReview();
  try{if(!sameScope(explicitShareScope(scope),review.scope))throw Error('Le périmètre a changé. Vérifie le nouvel aperçu.');
   // Only the explicit publish action upgrades a legacy scope. Simply opening
   // the review, or foreground auto sharing, never changes an approved grant.
   if(!sameScope(scope,review.scope)){if(!direct)throw Error('Connexion indisponible.');const next=parseShareConfiguration(await direct.setSharingScope(JSON.stringify(review.scope),service));if(!sameScope(next.scope,review.scope))throw Error('Périmètre non enregistré.');setConfig(next);}
   const expires=await publishRich(review.scope,service,review.accountIdentity,automatic,background);
   const scheduled=await configureBackgroundWork(background);
   if(background&&!scheduled){
    let stopped=false;try{stopped=!!direct&&await direct.stopBackgroundSharing(service)===true;}catch{}
    await configureBackgroundWork(false);
    if(!stopped)throw Error('Instantané publié, mais arrêt de l’autorisation en arrière-plan non confirmé. Vérifie les paramètres du partage.');
    setMessage('Instantané publié et actualisation au premier plan autorisée. L’activation en arrière-plan a échoué. Réessaye depuis l’aperçu.');return;
   }
   setMessage((automatic?(background?'Actualisation automatique autorisée, même en arrière-plan. ':'Actualisation automatique autorisée. '):'')+'Données partagées actualisées. Elles restent consultables jusqu’à leur remplacement, révocation ou expiration de l’association'+(Number.isFinite(expires)&&expires>Date.now()?' le '+new Date(expires).toLocaleDateString('fr-FR',{timeZone:'Europe/Paris'}):'')+'.');}
  catch(e){setMessage(e instanceof Error?e.message:'Publication impossible.')}
  finally{await currentAssociation();finish()}
 };
 const readCommands=async()=>{
  if(!direct||!guard.current.ownerReady&&guard.current.association!=='expirée'||!(guard.current.association==='active'||guard.current.association==='expirée'&&guard.current.pendingReceipts)||!start(true))return;
  try{const raw=await direct.readCommand(service);if(!raw){setMessage('Aucune demande en attente.');return;}
   const pending=JSON.parse(raw) as {scope:RichScope;command:RequestedCommand;batchCapable:boolean;enriched?:unknown;reminders?:unknown;analysisVersion?:unknown;scheduleCapable?:unknown};
   const publication=readPublicationContext(pending);
   if(typeof pending.batchCapable!=='boolean')throw Error('Demande incompatible.');
   if(isBatch(pending.command)){
    if(!pending.batchCapable)throw Error('Actualise les données avant de traiter ce lot.');
    const p=await validateChatGptBatch(snapshot,pending.scope,pending.command,false,service,[],publication);
    if(!guard.current.masked){selectTargets([]);setBatchPage(0);setCandidate({...pending,publication,title:p.title,rows:p.rows});}
   }else{
    const p=await validateChatGptCommand(snapshot,pending.scope,pending.command,false,service,pending.batchCapable,publication);
    if(!guard.current.masked)setCandidate({...pending,publication,title:p.title,before:p.before,after:p.after});
   }
  }catch(e){setMessage(e instanceof Error?e.message:'Demande indisponible.')}
  finally{await currentAssociation();finish()}
 };
 const decide=async(approve:boolean)=>{
  if(!direct||!candidate||candidateRef.current!==candidate||approve&&candidate.rows&&!selectionRef.current.length||!start(true,true))return;
  const c=candidate,selected=[...selectionRef.current];clearCandidate();
  try{
   const ok=approve?await applyChange(c.scope,c.command,service,c.batchCapable,selected,c.publication):false;
   const status=approve?(ok?'applied':'conflict'):'rejected';
   const receipt=JSON.parse(isBatch(c.command)?await direct.commandBatchReceipt(c.command.id,status,c.command.items.length,ok?selected.length:0,service):await direct.commandReceipt(c.command.id,status,service)) as {status:string;sent:boolean;count?:number;applied?:number|null};
   const result=receipt.status==='unknown'?'Résultat local incertain. Vérifie Alfred avant de republier.':receipt.status==='applied'?(c.rows?receipt.applied+' / '+receipt.count+' classements enregistrés localement. Les autres sont refusés.':'Modification enregistrée localement.')+(config.automatic?' Le partage sera actualisé automatiquement.':' Actualise les données partagées si tu veux les transmettre à ChatGPT.'):receipt.status==='rejected'?'Demande refusée.':'Modification non appliquée. Vérifie le budget puis republie.';
   if(receipt.sent&&receipt.status!=='unknown')afterReceipt();
   setMessage(result+(receipt.sent?'':' Accusé de réception distant non confirmé ; vérifie les demandes pour le renvoyer.'));
  }catch(e){setMessage(e instanceof Error?e.message:'Impossible de traiter la demande.')}
  finally{await currentAssociation();finish()}
 };
 const disconnect=async()=>{
  if(!direct||!start())return;setPanel(null);chatGptAppFlow.clear();
  try{
   const outcome=JSON.parse(await direct.disconnectMcp(service)) as RetiredAudit&{accessRevoked:boolean;localRetained:boolean};
   if(outcome.accessRevoked)void configureBackgroundWork(false);
   if(outcome.accessRevoked!==true||typeof outcome.relayRevoked!=='boolean'||typeof outcome.localRetained!=='boolean')throw Error('Réponse de révocation invalide.');
   await currentAssociation();setMessage(!outcome.relayRevoked?'Accès ChatGPT révoqué. Retrait du relais non confirmé ; réessaye.':outcome.localRetained?'Accès et relais révoqués. Vérifie le résultat local conservé avant de terminer le retrait.':'Accès ChatGPT et partage révoqués.');
  }
  catch(e){await currentAssociation();setMessage('Révocation non confirmée. '+(e instanceof Error?e.message+' ':'')+'Réessaye depuis Alfred. L’actualisation automatique est arrêtée.');}
  finally{finish()}
 };
 const finishRetired=async()=>{
  if(!direct||association!=='révoquée'||!retired?.relayRevoked||!start())return;setPanel(null);
  try{await direct.finishRevokedAssociation(service);await currentAssociation();setMessage('Retrait local terminé après vérification. Aucun ordre appliqué ni rejoué.');}
  catch(e){setMessage(e instanceof Error?e.message:'Retrait local non confirmé.');}
  finally{finish();}
 };
 const closePanel=()=>{setCode('');setPanel(null)};
 return <>
 <Card>
  <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={{textAlign:'center',fontSize:21,fontWeight:'700'}}>{association==='active'&&message==='ChatGPT connecté.'?'ChatGPT connecté':associationLabel[association]}</Text>
  {association==='active'&&message==='ChatGPT connecté.'&&<Text accessibilityLabel="Connexion confirmée" style={{alignSelf:'center',textAlign:'center',color:'#34d399',fontSize:34,fontWeight:'700',backgroundColor:'#222238',borderRadius:32,width:64,height:64,textAlignVertical:'center'}}>✓</Text>}
  {legacyJournal&&<Text accessibilityRole="alert">Une ancienne association est conservée localement pour vérification de son journal. Elle ne peut plus être utilisée pour partager ou traiter une demande.</Text>}
  {association==='active'?<>
   <Text>{masked?'Actualisation suspendue tant que les montants sont masqués.':config.automatic?(config.background?'Actualisation automatique activée, même en arrière-plan.':'Actualisation automatique activée lorsque Alfred est ouvert, après une lecture locale réussie.'):'La publication nécessite ton accord.'} Toute modification attend ta validation sur cet appareil.</Text>
   {!!config.lastPublished&&<Text>Dernier partage confirmé : {new Date(config.lastPublished).toLocaleString('fr-FR',{timeZone:'Europe/Paris'})}</Text>}
   {pendingReceipts&&<Text>Actualisation suspendue : des accusés restent à vérifier.</Text>}
   {config.status==='pending'&&<Text>Actualisation suspendue : une demande ChatGPT attend ta décision.</Text>}
   {config.status==='error'&&<Text accessibilityRole="alert">Dernière actualisation non confirmée. Les données distantes peuvent être anciennes.</Text>}
   {config.status==='review'&&<Text accessibilityRole="alert">Partage automatique suspendu. Vérifie ton budget et le périmètre avant de l’autoriser de nouveau.</Text>}
   {config.publishedScope&&!sameScope(config.publishedScope,scope)&&<Text accessibilityRole="alert">L’ancien partage reste accessible avec ses précédents réglages jusqu’au remplacement ou à la déconnexion.</Text>}
   {!ownerReady&&<Text accessibilityRole="alert">L’autorisation distante n’est pas confirmée. Vérifie la connexion.</Text>}
   {masked&&<Text accessibilityRole="alert">Désactive le masquage des montants dans Paramètres › Affichage avant de partager ou de valider une demande.</Text>}
   <Button label="Actualiser les données partagées" disabled={locked||masked||stale||!configLoaded||!ownerReady} onPress={()=>{void reviewRich()}}/>
   <Button label="Demandes à valider" secondary disabled={locked||masked||!ownerReady} onPress={()=>{void readCommands()}}/>
   <Link label="Paramètres du partage" disabled={locked||!configLoaded} run={()=>{setMessage('');setPanel('scope')}}/>
   {owner?.registered&&owner.association==='active'&&<><Link label="Autoriser à nouveau ChatGPT" disabled={locked} run={()=>{void beginChatGpt()}}/><Link label="Autre méthode" disabled={locked} run={()=>{chatGptAppFlow.clear();setCode('');setPanel('authorize')}}/></>}
   <Link label="Vérifier la connexion" disabled={locked} run={()=>{void retryStatus()}}/>
   <Link label="Déconnecter" disabled={locked} run={()=>setPanel('disconnect')}/>
  </>:association==='absente'?<>
   <Text>Connecte ChatGPT pour analyser les données que tu choisis de partager.</Text>
    {owner?.registered===false&&<Button label="Enregistrer ce téléphone" disabled={locked} onPress={()=>{setCode('');setEnrollment(null);setManualEnrollment(false);setPanel('enroll')}}/>}
    {owner?.registered&&<>
     {owner.authorized&&<Text>Autorisation ChatGPT accordée.</Text>}
     <Button label="Connecter ChatGPT" disabled={locked} onPress={()=>{void beginChatGpt()}}/><Link label="Autre méthode" disabled={locked} run={()=>{chatGptAppFlow.clear();setCode('');setPanel('authorize')}}/>
     {owner.authorized&&owner.association==='absente'&&<Button label="Associer Alfred" disabled={locked} onPress={()=>{void ownerPair()}}/>}
     {owner.association!=='absente'&&<Link label="Retirer l’association inachevée" disabled={locked} run={()=>setPanel('reset-owner-pair')}/>}
     {(owner.authorized||owner.association!=='absente')&&<Link label="Déconnecter" disabled={locked} run={()=>setPanel('disconnect')}/>}
    </>}
    {ownerError&&<Text accessibilityRole="alert">Impossible de vérifier l’appareil propriétaire. Réessaye, ou saisis un nouveau code d’inscription si le propriétaire l’a renouvelé.</Text>}

    <Link label="Vérifier la connexion" disabled={locked} run={()=>{void retryStatus()}}/>
  </>:association==='expirée'?<>
   <Text>Retire cette association avant de reconnecter Alfred. Aucun nouvel ordre ni partage n’est possible.</Text>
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
   <Link label="Déconnecter" disabled={locked} run={()=>setPanel('disconnect')}/>
  </>:null}
  {association!=='lecture'&&(ownerError||association!=='absente'&&owner?.registered===false)&&<Link label="Renouveler l’inscription propriétaire" disabled={locked} run={()=>{setCode('');setEnrollment(null);setManualEnrollment(false);setPanel('enroll')}}/>}
  {directBusy&&<Text accessibilityLiveRegion="polite">Traitement en cours…</Text>}
  {message!==''&&<Text accessibilityLiveRegion="polite">{message}</Text>}
 </Card>
 {panel==='scope'&&<BottomSheet title="Paramètres du partage" close={closePanel} dismissible={!locked}>
  <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8}}><Text accessibilityRole="header" style={{fontWeight:'700',fontSize:18,flex:1}}>Prochain instantané</Text><Text style={{color:'#a5b4fc',fontWeight:'700'}}>{activeFamilies(scope).length}/{SHARE_FAMILIES.length} actifs</Text></View>
  {SHARE_FAMILIES.map(key=>{const selected=familyEnabled(scope,key),published=config.publishedScope?familyEnabled(config.publishedScope,key):false,diff=!!config.publishedScope&&published!==selected;const count=selected?currentPreview?.counts?countLabel(key,currentPreview.counts[key]):masked||stale||!configLoaded||currentPreview?'Aperçu indisponible':'Calcul en cours…':diff?'Exclu du prochain':'Non partagé';return <Toggle key={key} label={SHARE_FAMILY_LABELS[key]} selected={selected} disabled={locked||!configLoaded} subtitle={count+(diff?(published?' · Encore partagé':' · Pas encore partagé'):'')} run={()=>{void updateScope(setShareFamily(scope,key,!selected))}}/>})}
  <Selector<RichScope['historique']> label="Historique des opérations" value={scope.historique} set={v=>{void updateScope({...scope,historique:v})}} choices={history?.options??[{value:0,label:'Aucun historique'},{value:30,label:'30 jours'},{value:90,label:'90 jours'},{value:365,label:'365 jours'}]} disabled={locked||!configLoaded}/>
  <Selector label="Noms et libellés" value={scope.libelles?'yes':'no'} set={v=>{void updateScope({...scope,libelles:v==='yes'})}} choices={[{value:'no',label:'Masqués'},{value:'yes',label:'Visibles'}]} disabled={locked||!configLoaded}/>
  {!scope.libelles&&<Text style={{color:'#b0b0c2',fontSize:12}}>Le masquage des noms et libellés limite la précision des analyses et des propositions de classement de ChatGPT.</Text>}
  {(history?.hasSavings||scope.epargne)&&<Selector label="Comptes d’épargne" value={scope.epargne?'yes':'no'} set={v=>{void updateScope({...scope,epargne:v==='yes'})}} choices={[{value:'yes',label:'Inclure'},{value:'no',label:'Exclure'}]} disabled={locked||!configLoaded}/>}
  <Text style={{color:'#b0b0c2',fontSize:12}}>{config.publishedScope?'Dernier périmètre confirmé : '+activeFamilies(config.publishedScope).length+'/'+SHARE_FAMILIES.length+' actifs.':'Aucun partage confirmé.'}</Text>
  {config.publishedScope&&!sameScope(config.publishedScope,scope)&&<Text accessibilityRole="alert">L’ancien partage reste accessible jusqu’à la publication confirmée du nouveau périmètre ou à la déconnexion.</Text>}
  {masked&&<Text accessibilityRole="alert">Désactive le masquage des montants avant de prévisualiser ou de partager les données.</Text>}
  {(stale||currentPreview&&!currentPreview.counts)&&<Text accessibilityRole="alert">Aperçu indisponible. Actualise Alfred ou réduis le périmètre, puis réessaye.</Text>}
  {config.automatic&&<Link label="Arrêter l’actualisation automatique" disabled={locked} run={()=>{void stopAutomatic()}}/>}
  {message!==''&&<Text accessibilityLiveRegion="polite">{message}</Text>}
  <Button label="Actualiser les données partagées" disabled={locked||masked||stale||!configLoaded||!ownerReady||association!=='active'} onPress={()=>{void reviewRich()}}/>
 </BottomSheet>}
 {richReview&&!masked&&<BottomSheet title="Autoriser le partage" close={clearRichReview} dismissible={!locked}>
  <Text accessibilityRole="header" style={{fontWeight:'700',fontSize:17}}>Aperçu (données relues à la publication)</Text>
  {activeFamilies(richReview.scope).length?activeFamilies(richReview.scope).map(key=><Text key={key}>{SHARE_FAMILY_LABELS[key]} : {countLabel(key,richReview.counts[key])}</Text>):<Text>Aucune famille sélectionnée. Aucune donnée budgétaire ne sera partagée.</Text>}
  {!!richReview.accountNames.length&&<Text>Comptes concernés : {richReview.accountNames.join(' · ')}</Text>}
  {(familyEnabled(richReview.scope,'operations')||familyEnabled(richReview.scope,'deplacements')||familyEnabled(richReview.scope,'cycles'))&&<Text>Historique : plafond {richReview.scope.historique} jours. {richReview.from?richReview.from+' → '+richReview.to:''} {familyEnabled(richReview.scope,'operations')&&richReview.counts.operations.transmitted<richReview.counts.operations.total||familyEnabled(richReview.scope,'deplacements')&&richReview.counts.deplacements.transmitted<richReview.counts.deplacements.total?'Les lignes les plus récentes seront publiées.':''}</Text>}
  {!!activeFamilies(richReview.scope).length&&<Text>{richReview.scope.libelles?'Noms et libellés inclus.':'Noms et libellés masqués.'} {richReview.scope.epargne?'Épargne incluse.':'Épargne exclue.'}</Text>}
  <Text>Les totaux autorisés restent calculés à partir du budget local. Aucun accès bancaire, transfert ou paiement.</Text>
  <Text>Destination : {serviceLabel}. La publication volontaire remplace le dernier instantané et ses demandes en attente. Elles resteront consultables après minuit avec leur date et ancienneté, jusqu’à leur remplacement, révocation ou expiration de l’association.</Text>
  <Text>Si tu actives l’actualisation automatique, Alfred republiera ce périmètre lorsque l’app est ouverte après une lecture locale réussie. Un nouveau compte ou un changement du partage exige une nouvelle validation. Une publication identique peut être confirmée à nouveau après 30 minutes. Une demande en attente suspend l’actualisation.</Text>
   <Toggle label="Même en arrière-plan" selected={backgroundReview} disabled={locked||masked||!ownerReady||!backgroundWorkAvailable} subtitle="Android peut actualiser le partage sans ouvrir Alfred, au plus toutes les 30 minutes. Aucun accès bancaire supplémentaire." run={()=>setBackgroundReview(v=>!v)}/>
   <Button label="Publier et activer l’actualisation automatique" disabled={locked||masked||!ownerReady||association!=='active'} onPress={()=>{void sendRich(true)}}/>
  <Button label={config.automatic?'Publier uniquement (arrêter l’automatique)':'Publier sur ChatGPT'} disabled={locked||masked||!ownerReady||association!=='active'} onPress={()=>{void sendRich(false)}}/>
 </BottomSheet>}
 {candidate&&!masked&&<BottomSheet title={candidate.title} close={clearCandidate} dismissible={!locked}>
  {candidate.rows?<><Text accessibilityLiveRegion="polite">{selection.length} / {candidate.rows.length} sélectionnés</Text>
   <Link label={selection.length===candidate.rows.length?'Tout désélectionner':'Tout sélectionner'} disabled={locked} run={()=>selectTargets(selectionRef.current.length===candidate.rows!.length?[]:candidate.rows!.map(row=>row.target))}/>
   {candidate.rows.slice(batchPage*BATCH_PAGE,(batchPage+1)*BATCH_PAGE).map(row=><React.Fragment key={row.target}>
    <Toggle label={row.before} selected={selection.includes(row.target)} disabled={locked} run={()=>selectTargets(selectionRef.current.includes(row.target)?selectionRef.current.filter(ref=>ref!==row.target):[...selectionRef.current,row.target])}/>
    <Text>Après : {row.after}</Text>
   </React.Fragment>)}
   {candidate.rows.length>BATCH_PAGE&&<><Text>Page {batchPage+1} / {Math.ceil(candidate.rows.length/BATCH_PAGE)}</Text>
    {batchPage>0&&<Link label="Page précédente" disabled={locked} run={()=>setBatchPage(n=>Math.max(0,n-1))}/>}
    {(batchPage+1)*BATCH_PAGE<candidate.rows.length&&<Link label="Page suivante" disabled={locked} run={()=>setBatchPage(n=>Math.min(Math.ceil(candidate.rows!.length/BATCH_PAGE)-1,n+1))}/>}</>}
   <Text>Les opérations non sélectionnées seront refusées. Aucun montant ni pochette ne sera modifié.</Text>
  </>:<><Text>Avant : {candidate.before}</Text><Text>Après : {candidate.after}</Text></>}
  <Text>La demande expire après quinze minutes. Toute différence depuis la publication entraîne un refus, et le budget sera recalculé localement.</Text>
  <Button label={candidate.rows?'Appliquer '+selection.length+' classement(s)':'Appliquer cette modification'} disabled={locked||masked||association!=='active'||!!candidate.rows&&!selection.length} onPress={()=>{void decide(true)}}/>
  <Button label={candidate.rows?'Tout refuser':'Refuser'} destructive disabled={locked||masked||association!=='active'} onPress={()=>{void decide(false)}}/>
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
 {ownerReview&&<BottomSheet title="Autoriser ChatGPT" close={clearOwnerReview} dismissible={!locked}>
  <Text>Lecture du dernier instantané publié uniquement. Aucun accès bancaire ni modification directe.</Text>
  {ownerReview.scope.includes('alfred:propose')&&<Selector label="Propositions de modification" value={allowProposals?'yes':'no'} set={v=>setAllowProposals(v==='yes')} choices={[{value:'no',label:'Refuser'},{value:'yes',label:'Autoriser (validation dans Alfred)'}]} disabled={locked}/>}
  <Text>Autorisation valable pour cette demande jusqu’à {new Date(ownerReview.expiresAt).toLocaleTimeString('fr-FR',{timeZone:'Europe/Paris'})}. Confirme uniquement si tu as demandé cette connexion.</Text>
  <Link label="Détails de l’autorisation" run={()=>setAuthorizationDetails(v=>!v)}/>
  {authorizationDetails&&<Text>Client : {ownerReview.clientName} · Destination : {ownerReview.redirectUri}</Text>}
  <Button label="Autoriser" disabled={locked} onPress={()=>{void decideOwner(true)}}/>
  <Button label="Refuser" destructive disabled={locked} onPress={()=>{void decideOwner(false)}}/>
 </BottomSheet>}
 {panel==='reset-owner-pair'&&<BottomSheet title="Retirer l’association inachevée" close={closePanel} dismissible={!locked}>
  <Text>Retire le partage incomplet sur le MCP pour recommencer l’association. L’autorisation ChatGPT et les données locales restent intactes.</Text>
  <Button label="Retirer" destructive disabled={locked} onPress={()=>{void resetOwnerPair()}}/>
 </BottomSheet>}
 {panel==='disconnect'&&<BottomSheet title="Déconnecter Alfred" close={closePanel} dismissible={!locked}>
  <Text>Le dernier instantané publié sur {serviceLabel} sera retiré. Les accès ChatGPT seront révoqués ; le téléphone restera enregistré. Tes données locales sont conservées. Tu pourras réassocier Alfred avec un nouveau code. Les réponses déjà données dans ChatGPT ne sont pas effacées.</Text>
  <Button label="Retirer l’association" destructive disabled={locked} onPress={()=>{void disconnect()}}/>
 </BottomSheet>}
 {panel==='finish-revoked'&&retired?.relayRevoked&&<BottomSheet title="Terminer le retrait local" close={closePanel} dismissible={!locked}>
  <Text>Les accès ChatGPT et le relais sont révoqués. Vérifie les résultats dans Alfred avant de retirer le journal local et ses accusés non confirmés. Cette action n’applique ni n’annule aucune modification.</Text>
  <Button label="J’ai vérifié, retirer le journal local" destructive disabled={locked} onPress={()=>{void finishRetired()}}/>
 </BottomSheet>}
 </>;
}
