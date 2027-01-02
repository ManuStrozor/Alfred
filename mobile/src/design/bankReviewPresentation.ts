import {candidateMatches,type ReconcileSlot} from '../data/bankReconcile.ts';
import type {AlfredData} from '../data/repositories.ts';

/** Scope every observation and warning to the selected, active account. A
 * historical import may create reviews without a current-statement gap; an
 * ignored observation must remain recoverable after the next synchronization.
 * Gap counters describe the last received statement, not today's live list. */
export function bankReviewPresentation(data:AlfredData,accountId:string){
 const account=data.accounts.find(a=>a.id===accountId&&!a.archivedAt&&a.id.startsWith('eb:'));
 const state=account?data.bankReconciliation?.[accountId]:undefined;
 const gap=account?data.bankReferenceGaps?.[accountId]:undefined;
 const slots=state?.slots??[];
 const pending=slots.filter(s=>s.status==='pending'),ignored=slots.filter(s=>s.status==='ignored');
 return {accountName:account?.name??'',pending,ignored,gap:gap&&gap.withheld>0?gap:undefined};
}

/** Presentation guards mirror (but do not replace) the transactional
 * resolveBankReview checks; never offer a consumed or foreign operation,
 * and no association or distinct import can be made from an old reading. */
export function bankReviewChoices(data:AlfredData,accountId:string,slot:ReconcileSlot){
 const state=data.bankReconciliation?.[accountId];
 const active=data.accounts.some(a=>a.id===accountId&&!a.archivedAt&&a.id.startsWith('eb:'));
 const current=state?.slots.find(s=>s.id===slot.id);
 if(!active||!state||!current||current.status!=='pending'||!current.seen)return {matches:[],distinct:false};
 const known=[...data.transactions,...(data.bankInternalMovements??[])].filter(t=>t.accountId===accountId),o=current.observation;
 const matches=candidateMatches(current,known,state.observedExternalIds).filter(t=>
  !state.slots.some(s=>s.id!==current.id&&s.status==='linked'&&s.externalId===t.externalId&&s.seen)&&
  (!o.reference||!known.some(k=>k.externalId===o.reference&&k.externalId!==t.externalId)));
 const distinct=(!o.reference||!known.some(t=>t.externalId===o.reference)&&!state.slots.some(s=>s.id!==current.id&&s.status==='linked'&&s.observation.reference===o.reference))&&
  !known.some(t=>t.externalId===(o.reference??'local:'+current.id));
 return {matches,distinct};
}
