import {NativeModules,PermissionsAndroid,Platform} from 'react-native';
import {parisBudgetDay,type LocalSnapshot} from '../data/localRefresh';
import {DEFAULT_REMINDER_LEAD,reminderLead,reminderPlan,isReminderTarget,type ReminderTarget,type ReminderLead} from './pocketReminders';

export type ReminderState={enabled:boolean;allowed:boolean;lead:ReminderLead;healthy:boolean};
type Module={state:()=>Promise<ReminderState>;configure:(enabled:boolean,lead:number,json:string)=>Promise<ReminderState>;publish:(json:string)=>Promise<boolean>;invalidate:(clearShown:boolean)=>Promise<boolean>;target:(token:string)=>Promise<ReminderTarget|null>};
const native=Platform.OS==='android'?NativeModules.AlfredPocketReminders as Module|undefined:undefined;
export const remindersAvailable=!!native;
const fallback:ReminderState={enabled:false,allowed:false,lead:DEFAULT_REMINDER_LEAD,healthy:false};
function validated(x:unknown):ReminderState{
 if(!x||typeof x!=='object')throw Error('État des rappels non vérifié.');
 const v=x as ReminderState;
 if(typeof v.enabled!=='boolean'||typeof v.allowed!=='boolean'||typeof v.healthy!=='boolean'||!reminderLead(v.lead))throw Error('État des rappels non vérifié.');
 return v;
}
// All preference changes, publications and invalidations share one ordered JS
// lane. Never let a queued stale projection resurrect a deleted reminder.
let tail:Promise<unknown>=Promise.resolve();
function ordered<T>(run:()=>Promise<T>):Promise<T>{const next=tail.then(run,run);tail=next.catch(()=>{});return next;}
export function reminderState():Promise<ReminderState>{return ordered(async()=>native?validated(await native.state()):fallback);}
export async function requestReminderPermission():Promise<boolean>{
 if(!native)return false;
 if(Number(Platform.Version)>=33){
  const permission=PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  if(!await PermissionsAndroid.check(permission)&&await PermissionsAndroid.request(permission)!==PermissionsAndroid.RESULTS.GRANTED)return false;
 }
 return (await reminderState()).allowed;
}
export function configureReminders(enabled:boolean,lead:ReminderLead,snapshot:LocalSnapshot|null):Promise<ReminderState>{
 return ordered(async()=>{
  if(!native||!reminderLead(lead))return fallback;
  if(enabled&&(!snapshot||snapshot.day!==parisBudgetDay()))throw Error('Actualise Alfred avant d’activer les rappels.');
  const plan=enabled&&snapshot?JSON.stringify(reminderPlan(snapshot)):'{"version":1,"events":[]}';
  return validated(await native.configure(enabled,lead,plan));
 });
}
export function publishPocketReminders(snapshot:LocalSnapshot):Promise<boolean>{
 return ordered(async()=>{
  if(!native)return true;
  try{
   const state=validated(await native.state());
   if(!state.enabled)return true;
   if(snapshot.day!==parisBudgetDay()){await native.invalidate(true);return false;}
   if(await native.publish(JSON.stringify(reminderPlan(snapshot))))return true;
  }catch{}
  try{await native.invalidate(true);}catch{}
  return false;
 });
}
export function invalidatePocketReminders(clearShown=true):Promise<boolean>{return ordered(async()=>{if(!native)return true;try{return await native.invalidate(clearShown)===true;}catch{return false;}});}
/** A deep link contains only an opaque occurrence token. Resolve it from the
 * local native plan and revalidate the returned target against SQLite in UI. */
export async function readReminderTarget(url:string|null):Promise<ReminderTarget|null>{
 if(!native||!url)return null;
 const match=/^alfred-prive:\/\/reminder\/pocket\/([0-9a-f]{64})$/.exec(url);
 if(!match)return null;
 try{const x=await native.target(match[1]!);return isReminderTarget(x)?x:null;}catch{return null;}
}
