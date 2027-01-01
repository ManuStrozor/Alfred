import type {AlfredRepository} from '../data/repositories.ts';
import {budgetPrefs,saveBudgetPrefs} from '../data/dailyBudget.ts';
import {pocketOrderFor,stableUi} from './uiProfile.ts';

export const sameOrder=(a:readonly string[],b:readonly string[])=>a.length===b.length&&a.every((id,i)=>id===b[i]);
/** Unknown/deleted IDs never hide a row; newly created pockets append in
 * repository order. The caller must pass IDs of exactly one account. */
export function reconcilePocketOrder(ids:readonly string[],preferred:readonly string[]=[]):string[]{
 const missing=new Set(ids),result:string[]=[];
 for(const id of preferred)if(missing.delete(id))result.push(id);
 for(const id of ids)if(missing.delete(id))result.push(id);
 return result;
}
export function personalizePocketRows<T extends {p:{id:string}}>(rows:readonly T[],preferred:readonly string[]):T[]{
 const map=new Map(rows.map(row=>[row.p.id,row]));
 return reconcilePocketOrder(rows.map(row=>row.p.id),preferred).map(id=>map.get(id)!);
}
export function relocatePocket(ids:readonly string[],id:string,index:number):string[]{
 const next=[...ids],from=next.indexOf(id);if(from<0||!Number.isInteger(index))return next;
 next.splice(from,1);next.splice(Math.max(0,Math.min(next.length,index)),0,id);return next;
}

/** A UI-only, serialized write. Compare the order from the edit session to
 * the persisted order, tolerating insertions/deletions but never moving a
 * pocket belonging to another account. Preserve the latest unrelated UI prefs. */
export async function savePocketOrder(r:AlfredRepository,accountId:string,expected:readonly string[],requested:readonly string[]){
 if(new Set(expected).size!==expected.length||!sameOrder([...expected].sort(),[...requested].sort()))throw Error('Ordre des pochettes invalide.');
 const current=stableUi(budgetPrefs(await r.getPreferencesJson())),data=await r.loadAll(),active=data.accounts.filter(a=>!a.archivedAt);
 const primary=active.find(a=>a.type==='checking'&&a.pinned)??active.find(a=>a.type==='checking')??active[0];
 if(!active.some(a=>a.id===accountId&&a.currency==='EUR'&&a.type!=='regulated_savings'&&a.type!=='bank_savings'))throw Error('Compte de pochettes indisponible.');
 const ids=data.pockets.filter(p=>!p.archivedAt&&(p.accountId??primary?.id)===accountId).map(p=>p.id),before=reconcilePocketOrder(ids,pocketOrderFor(current.pocketOrder,accountId));
 const displayed=new Set(expected),available=new Set(ids);
 if(!sameOrder(before.filter(id=>displayed.has(id)),expected.filter(id=>available.has(id))))throw Error('L’ordre de ces pochettes a changé. Réessaie.');
 const next=reconcilePocketOrder(before,requested);
 if(sameOrder(before,next))return;
 await saveBudgetPrefs(r,{uiProfile:{...current,pocketOrder:{...current.pocketOrder,[accountId]:next}}});
}

/** Measured heights include the inter-row gap. Keep stable slots throughout
 * a drag; only translations change, avoiding measuring animated positions. */
export type PocketSlots=Record<string,{top:number;height:number}>;
export function pocketSlots(ids:readonly string[],heights:ReadonlyMap<string,number>):PocketSlots|null{
 let top=0;const slots: [string,{top:number;height:number}][]=[];
 for(const id of ids){const height=heights.get(id);if(height===undefined||!Number.isFinite(height)||height<=0)return null;slots.push([id,{top,height}]);top+=height;}
 return Object.fromEntries(slots);
}
export function dragPocket(ids:readonly string[],slots:PocketSlots,id:string,delta:number){
 const from=ids.indexOf(id),slot=from>=0?slots[id]:undefined,last=ids.length?slots[ids[ids.length-1]!]:undefined;
 if(!slot||!last||!Number.isFinite(delta))return {order:[...ids],translate:0,offsets:{} as Record<string,number>};
 const translate=Math.max(-slot.top,Math.min(last.top+last.height-slot.top-slot.height,delta));
 // The center of the held row successively crosses the centers of the
 // other rows. A single set of measured slots avoids drag/render feedback.
 const center=slot.top+slot.height/2+translate;let destination=from;
 for(let i=from+1;i<ids.length;i++){const other=slots[ids[i]!]!;if(center>=other.top+other.height/2)destination=i;else break;}
 for(let i=from-1;i>=0;i--){const other=slots[ids[i]!]!;if(center<=other.top+other.height/2)destination=i;else break;}
 // A large row cannot reach the center of a short edge row solely by
 // center crossing. At the physical list edges always allow first/last.
 if(translate<0&&slot.top+translate<=0)destination=0;
 if(translate>0&&slot.top+slot.height+translate>=last.top+last.height)destination=ids.length-1;
 const order=relocatePocket(ids,id,destination),offsets: [string,number][]=[];let top=0;
 for(const item of order){const rect=slots[item]!;offsets.push([item,item===id?translate:top-rect.top]);top+=rect.height;}
 return {order,translate,offsets:Object.fromEntries(offsets)};
}
/** Scroll only while actually held inside the edge zone, with speed capped. */
export function pocketEdgeScroll(fingerY:number,viewportHeight:number){
 if(!Number.isFinite(fingerY)||viewportHeight<=0)return 0;const edge=Math.min(56,viewportHeight/4);
 if(fingerY<edge)return -Math.ceil(Math.min(1,(edge-fingerY)/edge)*14);
 if(fingerY>viewportHeight-edge)return Math.ceil(Math.min(1,(fingerY-viewportHeight+edge)/edge)*14);
 return 0;
}
