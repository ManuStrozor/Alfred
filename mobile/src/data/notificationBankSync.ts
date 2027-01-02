import {withBankSync,type BackgroundTaskContext} from './backgroundExecution';
import {automaticBankState} from './automaticBankNative';
import {savedPair,savedBankReturn,rpc} from './privateBank';
import {executeNotificationBankRead,type NotificationBankOutcome} from './notificationBankExecution';
import {BankSyncCancelled} from './bankSync';
/** The headless background runtime owns the same SQLite lane, and alone
 * republishes after a verified success (under existing sharing consent). */
export async function runNotificationBankSync(packageIds:readonly string[],ctx:BackgroundTaskContext):Promise<NotificationBankOutcome>{
 return withBankSync(()=>executeNotificationBankRead(packageIds,{
  signalState:automaticBankState,pair:savedPair,hasPendingReturn:async origin=>!!await savedBankReturn(origin),request:(p,action,args,timeout)=>rpc(p,action,args,timeout),
  cancelled:ctx.cancelled,localAccess:ctx.access,
  commit:(s,cancelled)=>ctx.mutate(async r=>{if(await cancelled())throw new BankSyncCancelled();return r.importStatement(s);}),
  commitHistory:(s,mode,cancelled)=>ctx.mutate(async r=>{if(await cancelled())throw new BankSyncCancelled();return r.importHistorical(s,mode);})
 }));
}
