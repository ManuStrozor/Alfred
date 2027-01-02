import {pendingDisplay,validatePendingRead} from './bankPending.ts';
import {observationGapLabel} from './bankReconcile.ts';
import {historyStart} from '../design/operationList.ts';
import {bankRefreshResult} from './bankSyncResult.ts';
import {parisBudgetDay as parisToday} from './localRefresh.ts';
import type {LiveRepository,Statement,HistoricalStatement,HistoricalImportMode,BankAccountKind} from './liveBank.ts';
export type BankAccount={key:string;label:string;currency:string;accountKind?:BankAccountKind};
export type BankConnection={institution:string;logo?:string|null;status:'active'|'expired';until:number;accounts:BankAccount[]};
export type BankPendingConnection={institution:string;ready:boolean;returnId?:string;unknown?:boolean};
export type BankSyncLocalAccess=<T>(fn:(r:LiveRepository)=>Promise<T>)=>Promise<T>;
export type BankSyncPair={origin:string;token:string};
export function readBankState(r:any):{connections:BankConnection[];pending:BankPendingConnection|null}{
 if(r.protocol!==2||!Array.isArray(r.connections)||r.connections.length>12||!r.connections.every((b:any)=>typeof b.institution==='string'&&['active','expired'].includes(b.status)&&Number.isFinite(b.until)&&Array.isArray(b.accounts)&&b.accounts.length<=18))throw Error('Mets le service Alfred à jour pour connecter plusieurs banques. Aucun changement de budget.');
 return {connections:r.connections,pending:r.pending||null};
}
export type BankSyncDependencies={localAccess:BankSyncLocalAccess;commit:(s:Statement)=>Promise<number|null>;commitHistory:(s:HistoricalStatement,mode:HistoricalImportMode)=>Promise<number|null>;request:(p:BankSyncPair,action:'sync',args:object,timeoutMs:number)=>Promise<any>;days?:30|60|90;onStart?:()=>void;onNoSession?:()=>Promise<void>;cancelled?:()=>Promise<boolean>};
export class BankSyncCancelled extends Error{constructor(){super('Synchronisation bancaire annulée.');}}
async function ensureBankSyncAllowed(deps:BankSyncDependencies){if(await deps.cancelled?.())throw new BankSyncCancelled();}
/** Local cooldown and compatibility checks are identical for manual and background reads. */
 async function fetchCurrent(b:BankConnection,a:BankAccount,deadline:number,p:BankSyncPair,deps:BankSyncDependencies){
  const {localAccess,request,commit,commitHistory}=deps;
  await ensureBankSyncAllowed(deps);
  const today=parisToday(),since=await localAccess(r=>r.since(a.key)),from=since??historyStart(today,deps.days??90);
  if(from<historyStart(today,90))throw Error('Dernière lecture trop ancienne pour la limite de 90 jours.');
  await ensureBankSyncAllowed(deps);
  const result:Statement|HistoricalStatement=await request(p,'sync',{institution:b.institution,key:a.key,balanceMode:'available',instantBalance:true,otherBalance:true,historyIfBalanceUnavailable:!!since,metadata:true,referenceGap:true,reconcileVersion:3,matchVersion:1,pendingVersion:1,from},Math.max(1,deadline-Date.now()));
  // Old Worker still imports BOOK; report that the pending refresh was not available.
  try{result.pendingRead=validatePendingRead(result.pendingRead);}catch{result.pendingRead={status:'unavailable',observedAt:new Date().toISOString(),reason:'unavailable'};}
  if(result.key!==a.key||result.institution!==b.institution||result.from!==from)throw Error('Relevé incompatible.');
  if(result.referenceGap&&'historyOnly' in result)throw Error(result.referenceGap.withheld+' opération(s) non importées : références bancaires absentes ou ambiguës. Dernier solde conservé.');
  if('historyOnly' in result){if(!since||result.historyOnly!==true||(result.to!==today&&result.to!==parisToday())||!Array.isArray(result.balanceUnavailable))throw Error('Solde non vérifiable.');await ensureBankSyncAllowed(deps);const n=await commitHistory(result,'current-fallback');if(n===null)throw Error('Import historique non appliqué.');return {n,history:true,other:false,pendingUnavailable:result.pendingRead.status!=='complete'};}
  if(!result.balanceKind)throw Error('Relevé incompatible.');
  if(result.referenceGap&&result.balanceKind==='booked')throw Error(result.referenceGap.withheld+' opération(s) non rapprochées : solde communiqué '+(result.balance/100).toLocaleString('fr-FR',{style:'currency',currency:'EUR'})+' ; dernier solde comptabilisé conservé.');
  if(since&&((await localAccess(r=>r.syncedBalanceKind(a.key)))==='other')!==(result.balanceKind==='other')){if(result.referenceGap)throw Error('Nature du solde différente et historique incomplet. Dernier état conservé.');if(result.metadataVersion!==1)throw Error('Nature du solde différente. Dernier solde conservé.');const history:HistoricalStatement={historyOnly:true,key:result.key,institution:result.institution,accountName:result.accountName,currency:result.currency,from:result.from,to:result.asOf,entries:result.entries,metadataVersion:1,pendingRead:result.pendingRead,...(result.reconcileVersion?{reconcileVersion:result.reconcileVersion,observations:result.observations,observationGap:result.observationGap}:{})};await ensureBankSyncAllowed(deps);const n=await commitHistory(history,'current-fallback');if(n===null)throw Error('Import historique non appliqué.');return {n,history:true,other:false,pendingUnavailable:result.pendingRead.status!=='complete'};}
  await ensureBankSyncAllowed(deps);const n=await commit(result);if(n===null)throw Error('Import non appliqué.');
  const saved=await localAccess(r=>r.loadAll()),gap=saved.bankReferenceGaps?.['eb:'+a.key];
  return {n,history:false,other:result.balanceKind==='other',gap,pendingUnavailable:result.pendingRead.status!=='complete',pending:pendingDisplay(saved).filter(t=>t.accountId==='eb:'+a.key&&!t.ignored).length,pendingUncertain:pendingDisplay(saved).some(t=>t.accountId==='eb:'+a.key&&!t.ignored&&t.uncertain)};
 };
 export async function synchronizeBankConnections(bs:readonly BankConnection[],p:BankSyncPair,deps:BankSyncDependencies){
  const {localAccess,onStart}=deps;
  await ensureBankSyncAllowed(deps);
  let count=0,history=0,n=0,pendingCount=0,started=false;const failures:string[]=[],warnings:string[]=[],skipped:string[]=[];
  const deadline=Date.now()+120000;
  accounts: for(const b of bs){
   await ensureBankSyncAllowed(deps);
   if(b.status!=='active'||b.until<=Date.now()){failures.push(b.institution+' : autorisation expirée');continue;}
   for(const a of b.accounts){await ensureBankSyncAllowed(deps);if(Date.now()>=deadline){warnings.push('Délai total de synchronisation atteint. Les comptes non lus restent inchangés ; tu peux les actualiser plus tard.');break accounts;}try{if((await localAccess(r=>r.removedAccounts())).includes('eb:'+a.key))continue;const seconds=await localAccess(r=>r.claimBankRead(a.key));if(seconds){skipped.push(b.institution+' : prochaine lecture dans '+Math.ceil(seconds/60)+' min.');continue;}if(!started){started=true;onStart?.();}const result=await fetchCurrent(b,a,deadline,p,deps);n+=result.n;pendingCount+=result.pending??0;if(result.pendingUnavailable)warnings.push(b.institution+' : opérations en attente non vérifiées ; dernière liste conservée, impact budgétaire suspendu.');if(result.pendingUncertain)warnings.push(b.institution+' : une opération ne peut pas être distinguée d’une écriture comptabilisée ; impact en attente de vérification.');if(result.history){history++;warnings.push(b.institution+' : opérations seules importées, dernier solde conservé ; opérations en attente traitées séparément.');}else{count++;if(result.gap)warnings.push(b.institution+' : solde actualisé. '+(result.gap.observationGap?result.gap.observationGap.withheld+' ligne(s) inexploitable(s) : '+observationGapLabel(result.gap.observationGap)+'. Vérifie les opérations.':result.gap.withheld+' élément(s) à vérifier dans Opérations.'));if(result.other)warnings.push(b.institution+' : solde bancaire reçu. Vérifie les liquidités dans les réglages avant de l’inclure au budget.');}}catch(e){if(e instanceof BankSyncCancelled)throw e;const message=e instanceof Error?e.message:'Lecture indisponible';failures.push(b.institution+' : '+message);if(message.includes('NO_SESSION')){await deps.onNoSession?.();break;}}}
  }
  const summary={count,history,n,pendingCount,warnings,failures,skipped};
  return {summary,result:bankRefreshResult(summary)};
 };

/** A security action must remain possible if optional notification settings
 * cannot be saved. Stop queued work before waiting for the bank lock when
 * possible; otherwise the ongoing read can settle, but revoke/forget proceeds.
 * Retry only the local stop after the action, never the consent mutation. */
export async function runWithBankSecurityCleanup<T>(action:()=>Promise<T>,serialize:(run:()=>Promise<T>)=>Promise<T>,cancelAutomatic?:()=>Promise<void>,warn?:(message:string)=>void):Promise<T>{
 if(!cancelAutomatic)return serialize(action);
 let failed=false;
 try{await cancelAutomatic();}catch{failed=true;}
 return serialize(async()=>{
  try{return await action();}
  finally{if(failed){
   let stopped=false;try{await cancelAutomatic();stopped=true;}catch{}
   warn?.(stopped?'Une lecture automatique déjà en cours a pu se terminer. Son arrêt local a ensuite été confirmé.':'L’arrêt de la synchronisation automatique n’a pas été confirmé. Désactive l’accès aux notifications d’Alfred dans les paramètres Android. Une banque révoquée ou un appairage oublié ne sera plus utilisé.');
  }}
 });
}
