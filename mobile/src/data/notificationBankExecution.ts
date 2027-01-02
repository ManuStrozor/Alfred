import {BankSyncCancelled,readBankState,synchronizeBankConnections,type BankSyncDependencies,type BankSyncPair} from './bankSync.ts';
import {selectedNotificationBanks,type AutomaticBankState} from './automaticBankPolicy.ts';
export type NotificationBankOutcome='success'|'retry'|'cancelled';
export type NotificationBankExecution={
 signalState:()=>Promise<AutomaticBankState>;pair:()=>Promise<BankSyncPair|null>;hasPendingReturn:(origin:string)=>Promise<boolean>;
 request:(p:BankSyncPair,action:'status'|'sync',args:object,timeoutMs?:number)=>Promise<any>;
 cancelled:()=>Promise<boolean>;localAccess:BankSyncDependencies['localAccess'];commit:(s:Parameters<BankSyncDependencies['commit']>[0],cancelled:()=>Promise<boolean>)=>Promise<number|null>;commitHistory:(s:Parameters<BankSyncDependencies['commitHistory']>[0],mode:Parameters<BankSyncDependencies['commitHistory']>[1],cancelled:()=>Promise<boolean>)=>Promise<number|null>;
};
const transient=(error:unknown)=>/(?:\b(?:NETWORK|TIMEOUT|PROVIDER_429|PROVIDER_5\d\d)\b|HTTP (?:429|5\d\d))/.test(error instanceof Error?error.message:String(error));
function acceptsSignal(state:AutomaticBankState,packageIds:readonly string[]){return state.enabled&&state.access&&state.selections.some(s=>packageIds.includes(s.packageId)&&state.installed.includes(s.packageId));}
/** Notification merely filters existing connected institutions. No consent,
 * mutation of remote state, bank return, or pair migration is performed here. */
export async function executeNotificationBankRead(packageIds:readonly string[],d:NotificationBankExecution):Promise<NotificationBankOutcome>{
 try{
  if(await d.cancelled()||!acceptsSignal(await d.signalState(),packageIds))return 'cancelled';
  const pair=await d.pair();if(!pair||await d.hasPendingReturn(pair.origin))return 'cancelled';
  if(await d.cancelled()||!acceptsSignal(await d.signalState(),packageIds))return 'cancelled';
  const status=readBankState(await d.request(pair,'status',{protocol:2}));if(status.pending)return 'cancelled';
  const selected=selectedNotificationBanks(status.connections,await d.signalState(),packageIds);if(!selected.length)return 'cancelled';
  const cancelled=async()=>{
   if(await d.cancelled())return true;
   const currentPair=await d.pair();if(!currentPair||currentPair.origin!==pair.origin||currentPair.token!==pair.token||await d.hasPendingReturn(pair.origin))return true;
   const current=selectedNotificationBanks(selected,await d.signalState(),packageIds);
   return current.length!==selected.length;
  };
  const outcome=await synchronizeBankConnections(selected,pair,{localAccess:d.localAccess,request:(p,action,args,timeout)=>d.request(p,action,{...args,protocol:2},timeout),
   commit:async s=>{if(await cancelled())throw new BankSyncCancelled();return d.commit(s,cancelled);},commitHistory:async(s,mode)=>{if(await cancelled())throw new BankSyncCancelled();return d.commitHistory(s,mode,cancelled);},cancelled});
  if(await cancelled())return 'cancelled';
  // An actually completed, verified read (zero new entries is still valid).
  // Cooldown skips alone or transient failures may retry under scheduler bounds;
  // reconciliation warnings/expired consents never trigger a sharing success.
  if(outcome.result.status==='success'&&outcome.summary.count>0)return 'success';
  if(outcome.summary.failures.some(transient)||outcome.summary.skipped.length>0&&outcome.result.status==='info')return 'retry';
  return 'cancelled';
 }catch(e){if(e instanceof BankSyncCancelled)return 'cancelled';return transient(e)?'retry':'cancelled';}
}
