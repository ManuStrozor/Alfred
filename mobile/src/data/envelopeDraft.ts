import type {AlfredData} from './repositories.ts';
import type {Pocket,PocketAllocation} from '../domain/types.ts';
import type {PaydaySchedule} from './dailyBudget.ts';
import {dueOpenings} from './calendarPeriods.ts';
import {fundNewAnnual,retimeAnnual} from './provisions.ts';
import {isSavingsAccount,reservationView} from './reservation.ts';
import {validatePocket,validatePocketAllocation} from '../domain/types.ts';

export type EnvelopeAdjustment=Omit<PocketAllocation,'id'>;
export type PocketImpact={before:number;after:number};

/** The same idempotent calendar openings as refreshCalendar, in a copy only. */
export function withDueOpenings(data:AlfredData,day:string):AlfredData{
 const add=dueOpenings(data,day);
 return add.length?{...data,calendarOpenings:[...(data.calendarOpenings??[]),...add]}:data;
}

/** Preview the pocket/adjustment and the exact annual provision operations
 * performed by MemoryAlfredRepository / SqliteAlfredRepository.saveEnvelope.
 * Nothing is written and no real allocation ID or bank movement is generated. */
export function envelopeDraft(data:AlfredData,pocket:Pocket,isNew:boolean,adjustment:EnvelopeAdjustment|undefined,day:string):AlfredData{
 validatePocket(pocket);
 const ix=data.pockets.findIndex(p=>p.id===pocket.id);
 if(isNew?ix!==-1:ix===-1)throw Error('Cette pochette a changé.');
 const events=isNew?[fundNewAnnual(data,pocket,day)].filter(e=>e!==null):retimeAnnual(data,data.pockets[ix]!,pocket,day);
 const renewals=events.length?data.renewals?.map(e=>events.find(x=>x.accountId===e.accountId&&x.month===e.month)??e):data.renewals;
 const pockets=isNew?[...data.pockets,pocket]:data.pockets.map(p=>p.id===pocket.id?pocket:p);
 // The virtual ID must not accidentally equal an earlier goal allocation
 // marker at payday. Only the amount/date/source matter, not this ID.
 let virtualId='preview:'+pocket.id;
 if(adjustment){const ids=new Set([...data.allocations.map(a=>a.id),...(data.renewals??[]).flatMap(e=>e.previousAllocations??[])]);while(ids.has(virtualId))virtualId+=':';}
 const allocation=adjustment?validatePocketAllocation({...adjustment,id:virtualId}):undefined;
 return {...data,renewals,pockets,allocations:allocation?[...data.allocations,allocation]:data.allocations};
}

/** Previously validated same-account results for the same day and schedule,
 * from preparation of these exact immutable before/after snapshots. */
export type PreparedImpact={before:number;after:number|undefined};
/** Same account and projection as the displayed Budget; fail closed if this
 * account doesn't supply a current spendable budget. */
export function pocketImpact(before:AlfredData,after:AlfredData,accountId:string,day:string,schedule?:PaydaySchedule,prepared?:PreparedImpact):PocketImpact|null{
 const a=before.accounts.find(x=>x.id===accountId&&!x.archivedAt&&x.currency==='EUR'&&x.openingDate<=day);
 if(!a||isSavingsAccount(a)||a.excludedFromBudget||a.id.startsWith('eb:')&&!before.bankBalanceReferences?.[accountId])return null;
 const old=prepared?.before??reservationView(before,accountId,day,schedule).unallocatedCents;
 // LocalBudgetLifecycle always refreshes the calendar after save, too. The
 // validated draft result can be reused only when no new opening was added.
 const refreshed=withDueOpenings(after,day);
 const knownAfter=refreshed===before?old:refreshed===after?prepared?.after:undefined;
 return {before:old,after:knownAfter??reservationView(refreshed,accountId,day,schedule).unallocatedCents};
}
