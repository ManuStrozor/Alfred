import {NativeModules} from 'react-native';
import {openLiveRepository} from './liveBank.ts';
import {LocalBudgetLifecycle,parisBudgetDay,refreshLocalBudget} from './localRefresh.ts';
import {invalidateDonutWidget,publishDonutWidget} from '../design/WidgetBridge';
import {invalidatePocketReminders,publishPocketReminders} from '../design/ReminderBridge';
import {notifyBackgroundBudgetChanges,type BackgroundOutcome,type BackgroundTaskContext} from './backgroundExecution.ts';
import {runNotificationBankSync} from './notificationBankSync.ts';
import {runBackgroundChatGptShare} from './backgroundChatGptShare.ts';
type NativeJobs={cancelled:(jobId:string)=>Promise<boolean>;completeJob:(jobId:string,outcome:BackgroundOutcome)=>Promise<boolean>;snapshotEnabled:()=>Promise<boolean>};
const packagePattern=/^[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+$/;
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
let headlessTail:Promise<unknown>=Promise.resolve();
/** At most one background JS job in this runtime. Native jobs only report
 * success after this awaited callback; OS timeout never releases local work. */
export function runAlfredBackgroundTask(input:unknown):Promise<void>{
 const operation=()=>dispatch(input);const run=headlessTail.then(operation,operation);
 headlessTail=run.catch(()=>{});return run;
}
async function dispatch(input:unknown):Promise<void>{
 const native=NativeModules.AlfredBackgroundWork as NativeJobs|undefined;
 if(!native||!input||typeof input!=='object')return;
 const args=input as {kind?:unknown;jobId?:unknown;packageIds?:unknown};
 if(typeof args.jobId!=='string'||!idPattern.test(args.jobId))return;
 const jobId=args.jobId,kind=args.kind;
 let outcome:BackgroundOutcome='cancelled';
 const cancelled=async()=>await native.cancelled(jobId)!==false;
 try{
  if(await cancelled())return;
  if(kind!=='bank'&&kind!=='snapshot')return;
  if(kind==='snapshot'&&await native.snapshotEnabled()!==true)return;
  if(!Array.isArray(args.packageIds)||args.packageIds.length>32||args.packageIds.some(x=>typeof x!=='string'||x.length>200||!packagePattern.test(x))||new Set(args.packageIds).size!==args.packageIds.length)return;
  if(kind==='bank'&&!args.packageIds.length)return;
  // openLiveRepository uses the same singleton and process lease as the UI.
  const repo=await openLiveRepository(),lane=new LocalBudgetLifecycle(repo,parisBudgetDay,()=>{});
  const ensure=async()=>{if(await cancelled())throw Error('Exécution interrompue.');};
  const ctx:BackgroundTaskContext={repo,cancelled,
   access:fn=>lane.access(async r=>{await ensure();return fn(r);}),
   mutate:fn=>lane.access(async r=>{await ensure();
    const [widget,reminders]=await Promise.all([invalidateDonutWidget(),invalidatePocketReminders(false)]);
    if(!widget||!reminders)throw Error('Impossible de suspendre les projections locales.');
    await ensure();
    try{return await fn(r);}finally{
    try{
     const fresh=await refreshLocalBudget(r,parisBudgetDay());
     await Promise.all([publishDonutWidget(fresh),publishPocketReminders(fresh)]);
    }catch{await Promise.all([invalidateDonutWidget(),invalidatePocketReminders()]);}
    // Even an interrupted multi-step import may have committed earlier
    // changes. Never publish a stale UI snapshot after the lane is released.
    notifyBackgroundBudgetChanges();
   }})};
  if(kind==='bank'){
   outcome=await runNotificationBankSync(args.packageIds as string[],ctx);
   // Bank success alone may cause an optional, independently granted share.
   // Sharing failure never repeats a successful bank import; periodic work
   // is independent. A failed/partial bank read never triggers a share.
   if(outcome==='success'&&!await cancelled()&&await native.snapshotEnabled()===true){
    try{await runBackgroundChatGptShare(ctx);}catch{/* periodic work remains separately scheduled */}
   }
  }else outcome=await runBackgroundChatGptShare(ctx);
  if(await cancelled())outcome='cancelled';
 }catch{outcome='retry';}
 finally{try{await native.completeJob(jobId,outcome);}catch{/* no credentials or financial payload in logs */}}
}
