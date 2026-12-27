import type {AlfredData} from './repositories.ts';
import {assertCivilDate} from '../domain/dates.ts';
import {assertCents} from '../domain/money.ts';
import {safeMetadata,customRuleMatches,type Metadata} from './customMovementRules.ts';
import {matchingMovementRule} from './bankMovements.ts';
import type {Transaction} from '../domain/types.ts';
export type PendingRow={reference:string|null;date:string|null;cents:number;label:string;metadata:Metadata};
export type PendingRead={status:'complete';observedAt:string;rows:PendingRow[]}|{status:'unavailable';observedAt:string;reason:'unavailable'|'incomplete'};
export type PendingSnapshot={rows:PendingRow[];observedAt:string|null;checkedAt:string;status:'complete'|'unavailable';reason?:'unavailable'|'incomplete'};
const keyRE=/^[\w-]{43}$/;
function timestamp(x:unknown):x is string{return typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(x)&&Number.isFinite(Date.parse(x));}
export function validatePendingRead(raw:unknown):PendingRead{
 const x=raw as PendingRead;if(!x||!timestamp(x.observedAt))throw Error('Lecture des opérations en attente incompatible.');
 if(x.status==='unavailable'){
  if(!['unavailable','incomplete'].includes(x.reason)||'rows' in x)throw Error('Lecture des opérations en attente incompatible.');
  return {status:x.status,observedAt:x.observedAt,reason:x.reason};
 }
 if(x.status!=='complete'||!Array.isArray(x.rows)||x.rows.length>3000)throw Error('Lecture des opérations en attente incompatible.');
 const refs=new Set<string>();
 const rows=x.rows.map(r=>{
  if(!r||(r.reference!==null&&(typeof r.reference!=='string'||!keyRE.test(r.reference)||refs.has(r.reference)))||typeof r.label!=='string'||r.label.length>130||/[\u0000-\u001f]/.test(r.label))throw Error('Opération en attente incompatible.');
  if(r.date!==null)assertCivilDate(r.date);assertCents(r.cents);if(r.reference)refs.add(r.reference);
  return {reference:r.reference,date:r.date,cents:r.cents,label:r.label,metadata:safeMetadata(r.metadata)};
 });
 return {status:x.status,observedAt:x.observedAt,rows};
}
export function nextPendingSnapshot(prior:PendingSnapshot|undefined,read:PendingRead):PendingSnapshot{
 const x=validatePendingRead(read);if(prior&&Date.parse(x.observedAt)<Date.parse(prior.checkedAt))return prior;
 if(x.status==='complete')return {rows:x.rows,observedAt:x.observedAt,checkedAt:x.observedAt,status:x.status};
 return {rows:prior?.rows??[],observedAt:prior?.observedAt??null,checkedAt:x.observedAt,status:x.status,reason:x.reason};
}
// A booked operation's provider reference is reliable; a local ID/amount/
// fingerprint is not evidence that a different pending row has settled.
export function remainingPending(d:AlfredData,accountId:string,snapshot:PendingSnapshot){
 const known=[...d.transactions,...(d.bankInternalMovements??[])].filter(t=>t.accountId===accountId&&t.source==='bank'&&t.status==='booked');
 const refs=new Set(known.map(t=>t.externalId).filter(Boolean));
 for(const slot of d.bankReconciliation?.[accountId]?.slots??[]){if(slot.externalId&&slot.observation.reference&&refs.has(slot.externalId)&&['accepted','linked'].includes(slot.status))refs.add(slot.observation.reference);}
 return snapshot.rows.filter(r=>!r.reference||!refs.has(r.reference));
}
export type PendingDisplay=PendingRow&{id:string;accountId:string;stale:boolean;ignored:boolean};
export function pendingDisplay(d:AlfredData):PendingDisplay[]{
 return Object.entries(d.bankPending??{}).flatMap(([accountId,snapshot])=>{
  if(!d.accounts.some(a=>a.id===accountId&&!a.archivedAt))return [];
  return remainingPending(d,accountId,snapshot).map((r,i)=>{
   // This transient object is only for pure movement-rule matching. It is
   // never inserted into transactions, used in budget or passed to forecasts.
   const id='pending:'+accountId+':'+i;
   const candidate:Transaction={id,accountId,date:r.date??'',label:r.label,amountCents:r.cents,source:'bank',status:'pending',pocketAssignments:[]};
   const rules={...d,bankMetadata:{[id]:r.metadata}};
   const ignored=!!matchingMovementRule(rules,candidate,true)||!!d.customMovementRules?.some(rule=>customRuleMatches(rules,candidate,rule,true));
   return {...r,id,accountId,stale:snapshot.status!=='complete',ignored};
  });
 }).sort((a,b)=>(b.date??'').localeCompare(a.date??'')||a.id.localeCompare(b.id));
}
