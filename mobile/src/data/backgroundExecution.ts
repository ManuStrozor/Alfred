import type {LiveRepository} from './liveBank.ts';
/** Both the foreground bank connector and the notification task use this
 * entire network-session lane, not only the SQLite transaction lane. */
let bankTail:Promise<unknown>=Promise.resolve();
export function withBankSync<T>(operation:()=>Promise<T>):Promise<T>{
 const run=bankTail.then(operation,operation);bankTail=run.catch(()=>{});return run;
}
export type BackgroundOutcome='success'|'retry'|'cancelled';
export type BackgroundTaskContext={
 repo:LiveRepository;
 cancelled:()=>Promise<boolean>;
 access:<T>(fn:(r:LiveRepository)=>Promise<T>)=>Promise<T>;
 mutate:<T>(fn:(r:LiveRepository)=>Promise<T>)=>Promise<T>;
};
const listeners=new Set<()=>void>();
/** Called synchronously before releasing the mutation lane. Mounted UI drops
 * stale share candidates and schedules a fresh local read. No screen opens. */
export function subscribeBackgroundBudgetChanges(listener:()=>void):()=>void{
 listeners.add(listener);return ()=>{listeners.delete(listener);};
}
export function notifyBackgroundBudgetChanges(){for(const listener of listeners)try{listener();}catch{/* no UI dependency */}}
