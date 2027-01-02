import {parisBudgetDay,refreshLocalBudget,type LocalSnapshot} from './localRefresh.ts';

type Repo=Parameters<typeof refreshLocalBudget>[0];
type Outcome='success'|'retry'|'cancelled';
export type SnapshotTaskContext<R extends Repo>={cancelled:()=>Promise<boolean>;mutate:<T>(fn:(r:R)=>Promise<T>)=>Promise<T>};
export type SnapshotTaskTransport={allowed:()=>Promise<boolean>;publish:(snapshot:LocalSnapshot,canSend:()=>Promise<boolean>)=>Promise<boolean>;readError:()=>Promise<void>};
/** Both the UI and background task use the shared repository lane. The native
 * transport independently validates its encrypted grant before the request.
 * Nothing here talks to the bank, applies proposals or creates new consent. */
export async function backgroundSnapshotTask<R extends Repo>(ctx:SnapshotTaskContext<R>,transport:SnapshotTaskTransport,day=parisBudgetDay):Promise<Outcome>{
 try{
  if(await ctx.cancelled())return 'cancelled';
  if(!await transport.allowed())return await ctx.cancelled()?'cancelled':'success';
  return await ctx.mutate(async repo=>{
   if(await ctx.cancelled())return 'cancelled';
   if(!await transport.allowed())return await ctx.cancelled()?'cancelled':'success';
   let snapshot:LocalSnapshot;
   try{snapshot=await refreshLocalBudget(repo,day());if(snapshot.day!==day())snapshot=await refreshLocalBudget(repo,day());}
   catch{await transport.readError();return 'retry';}
   const valid=async()=>!await ctx.cancelled()&&snapshot.day===day();
   if(!await valid())return 'cancelled';
   // A false return is a legitimate no-op, e.g. throttle, pending request or
   // revoked permission. No success timestamp is written by the dispatcher.
   await transport.publish(snapshot,valid);
   if(!await ctx.cancelled())await transport.allowed();
   return await ctx.cancelled()?'cancelled':'success';
  });
 }catch{await transport.readError();return 'retry';}
}
