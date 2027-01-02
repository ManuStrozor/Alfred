import type {LiveRepository} from './liveBank.ts';
import {budgetPrefs} from './dailyBudget.ts';
import {withLocalExecutionLease} from './localExecutionLease.ts';
import {assertCivilDate} from '../domain/dates.ts';
/** The automatic calendar refresh deliberately has no RPC or bank-import surface.
 * The existing calendar refresh creates only due local pocket openings,
 * idempotently; it never confirms or credits a salary. */
export async function refreshLocalBudget(repo:Pick<LiveRepository,'refreshCalendar'|'loadAll'|'getPreferencesJson'>,day:string){
 assertCivilDate(day);await repo.refreshCalendar(day);
 const data=await repo.loadAll(),prefs=budgetPrefs(await repo.getPreferencesJson());
 return {data,prefs,day};
}

export type LocalSnapshot=Awaited<ReturnType<typeof refreshLocalBudget>>;
export type LocalMutationResult={applied:boolean;dayChanged:boolean;mutationError?:unknown;refreshError?:unknown};
/** One ordered local writer and snapshot publisher. All user-visible reads
 * follow a completed action, even a failed multi-step action. A bank statement
 * is already dated by the provider: unlike a manual form it need not be
 * rejected merely because the date changed while the HTTP request was pending. */
// A Screen may be recreated while its previous local read is settling.
// All lifecycles sharing the same live repository therefore share one lane.
const localLanes=new WeakMap<object,Promise<unknown>>();
export class LocalBudgetLifecycle<R extends Parameters<typeof refreshLocalBudget>[0]>{
 private repo:R;private now:()=>string;private publish:(s:LocalSnapshot)=>void;
 constructor(repo:R,now:()=>string,publish:(s:LocalSnapshot)=>void){this.repo=repo;this.now=now;this.publish=publish;}
 private enqueue<T>(f:()=>Promise<T>):Promise<T>{const prior=localLanes.get(this.repo)??Promise.resolve(),guarded=()=>withLocalExecutionLease(f),run=prior.then(guarded,guarded);localLanes.set(this.repo,run.catch(()=>{}));return run;}
 private async read(){
  let snapshot=await refreshLocalBudget(this.repo,this.now());
  // If midnight occurs inside SQLite reads, publish only a consistent current-day snapshot.
  for(let i=0;i<2&&snapshot.day!==this.now();i++)snapshot=await refreshLocalBudget(this.repo,this.now());
  this.publish(snapshot);
  return snapshot;
 }
 refresh(){return this.enqueue(()=>this.read());}
 /** Publish a fresh UI snapshot and keep the same lease across the action. */
 refreshAndAccess<T>(action:(fresh:LocalSnapshot,repo:R)=>Promise<T>){return this.enqueue(async()=>action(await this.read(),this.repo));}
 /** Local bookkeeping (cooldown, prior watermark) shares the same SQLite lane,
  * but does not publish or trigger a bank request. */
 access<T>(action:(repo:R)=>Promise<T>){return this.enqueue(()=>action(this.repo));}
 mutate(action:(repo:R)=>Promise<void>,expectedDay?:string):Promise<LocalMutationResult>{
  return this.enqueue(async()=>{
   const result:LocalMutationResult={applied:false,dayChanged:expectedDay!==undefined&&expectedDay!==this.now()};
   if(!result.dayChanged)try{await action(this.repo);result.applied=true;}catch(e){result.mutationError=e;}
   try{await this.read();}catch(e){result.refreshError=e;}
   return result;
  });
 }
}
/** Null means follow the current calendar month; explicit historical choice
 * survives midnight, including a device clock moving backwards. */
export function displayedMonth(day:string,explicit:string|null){
 const current=day.slice(0,7);return explicit&&explicit<current?explicit:current;
}

/** Budget civil date matches the Worker even if Android timezone changes. */
export function parisBudgetDay(now=new Date()){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(now);}
