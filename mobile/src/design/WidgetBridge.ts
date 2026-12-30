import {Appearance,NativeModules,Platform} from 'react-native';
import type {LocalSnapshot} from '../data/localRefresh';
import {parisBudgetDay} from '../data/localRefresh';
import {widgetProjection} from '../data/widgetProjection';

type Module={publish:(json:string)=>Promise<void>;invalidate:()=>Promise<void>;accountForWidget:(id:number)=>Promise<string|null>};
const native=Platform.OS==='android'?NativeModules.AlfredDonutWidget as Module|undefined:undefined;
let revision=0;
const nextRevision=()=>revision=Math.max(Date.now(),revision+1);
export async function publishDonutWidget(snapshot:LocalSnapshot){
 if(!native)return;
 try{
  if(snapshot.day!==parisBudgetDay()){await native.invalidate();return;}
  await native.publish(JSON.stringify(widgetProjection(snapshot,Appearance.getColorScheme()==='light',nextRevision())));
 }catch{try{await native.invalidate();}catch{}}
}
export async function invalidateDonutWidget(){try{await native?.invalidate();}catch{}}
/** Only the exact widget URI used by our immutable PendingIntent is accepted.
 * It carries a launcher widget id, never a bank handle. Native verifies the id
 * and its local binding; the screen rechecks account eligibility after refresh. */
export async function readWidgetAccount(url:string|null):Promise<string|null>{
 if(!native||!url)return null;
 const match=/^alfred-prive:\/\/widget\/budget\/([1-9]\d{0,9})$/.exec(url);
 if(!match)return null;
 const id=Number(match[1]);if(!Number.isSafeInteger(id)||id>2147483647)return null;
 try{return await native.accountForWidget(id);}catch{return null;}
}
