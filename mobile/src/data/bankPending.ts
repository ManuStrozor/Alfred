import type {AlfredData} from './repositories.ts';
import {assertCivilDate} from '../domain/dates.ts';
import {assertCents} from '../domain/money.ts';
import {safeMetadata,customRuleMatches,type Metadata} from './customMovementRules.ts';
import {matchingMovementRule} from './bankMovements.ts';
import type {BudgetRule} from './dailyBudget.ts';
import type {Transaction} from '../domain/types.ts';
export type PendingRow={reference:string|null;date:string|null;cents:number;label:string;metadata:Metadata};
export type PendingRead={status:'complete';observedAt:string;rows:PendingRow[]}|{status:'unavailable';observedAt:string;reason:'unavailable'|'incomplete'};
export type PendingClassification={pocketId?:string|null;budgetRule:BudgetRule|null;category:string|null;goalTransfer?:boolean};
export type PendingEdit={classification?:PendingClassification;decision?:'exclude'|'include';direction:'in'|'out'|'zero';seenAt:string};
export type PendingSnapshot={rows:PendingRow[];observedAt:string|null;checkedAt:string;status:'complete'|'unavailable';reason?:'unavailable'|'incomplete';edits?:Record<string,PendingEdit>};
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
const EDIT_LIFETIME=90*86400000;
export const pendingDirection=(cents:number):PendingEdit['direction']=>cents<0?'out':cents>0?'in':'zero';
const refKey=(reference:string)=>'r:'+reference;
const rowKey=(row:PendingRow,snapshot:PendingSnapshot,i:number)=>row.reference?refKey(row.reference):'s:'+snapshot.observedAt+':'+i;
function freshEdit(edit:PendingEdit,at:string){return Date.parse(at)-Date.parse(edit.seenAt)<=EDIT_LIFETIME;}
export function nextPendingSnapshot(prior:PendingSnapshot|undefined,read:PendingRead):PendingSnapshot{
 const x=validatePendingRead(read);if(prior&&Date.parse(x.observedAt)<Date.parse(prior.checkedAt))return prior;
 if(x.status==='complete'){
  const same=prior?.observedAt===x.observedAt&&JSON.stringify(prior.rows)===JSON.stringify(x.rows);
  const edits:Record<string,PendingEdit>={};
  for(const [key,edit] of Object.entries(prior?.edits??{})){
   if(!key.startsWith('r:')){if(same)edits[key]=edit;continue;}
   const row=x.rows.find(r=>r.reference&&refKey(r.reference)===key);
   if(row&&pendingDirection(row.cents)===edit.direction&&freshEdit(edit,x.observedAt))edits[key]={...edit,seenAt:x.observedAt};
   else if(!row&&freshEdit(edit,x.observedAt))edits[key]=edit;
  }
  return {rows:x.rows,observedAt:x.observedAt,checkedAt:x.observedAt,status:x.status,...(Object.keys(edits).length?{edits}:{})};
 }
 // An unavailable check preserves the exact last observed rows and their edits.
 return {rows:prior?.rows??[],observedAt:prior?.observedAt??null,checkedAt:x.observedAt,status:x.status,reason:x.reason,...(prior?.edits?{edits:prior.edits}:{})};
}
// A booked operation's provider reference is reliable; a local ID/amount/
// fingerprint is not evidence that a different pending row has settled.
function remainingPendingRows(d:AlfredData,accountId:string,snapshot:PendingSnapshot){
 const known=[...d.transactions,...(d.bankInternalMovements??[])].filter(t=>t.accountId===accountId&&t.source==='bank'&&t.status==='booked');
 const refs=new Set(known.map(t=>t.externalId).filter(Boolean));
 for(const slot of d.bankReconciliation?.[accountId]?.slots??[]){if(slot.externalId&&slot.observation.reference&&refs.has(slot.externalId)&&['accepted','linked'].includes(slot.status))refs.add(slot.observation.reference);}
 return snapshot.rows.map((row,i)=>({row,i})).filter(({row:r})=>!r.reference||!refs.has(r.reference));
}
export function remainingPending(d:AlfredData,accountId:string,snapshot:PendingSnapshot){return remainingPendingRows(d,accountId,snapshot).map(x=>x.row);}
export type PendingDisplay=PendingRow&{id:string;accountId:string;stale:boolean;ignored:boolean;edit?:PendingEdit;key:string};
export function pendingTransaction(r:PendingDisplay):Transaction{
 const p=r.edit?.classification?.pocketId;
 return {id:r.id,accountId:r.accountId,date:r.date??'',label:r.label,amountCents:r.cents,source:'bank',status:'pending',pocketAssignments:p&&r.cents<0?[{pocketId:p,amountCents:-r.cents,...(r.edit?.classification?.goalTransfer?{goalTransfer:true}:{})}]:[],categoryId:r.edit?.classification?.category??undefined};
}
export function pendingDisplay(d:AlfredData):PendingDisplay[]{
 return Object.entries(d.bankPending??{}).flatMap(([accountId,snapshot])=>{
  if(!d.accounts.some(a=>a.id===accountId&&!a.archivedAt))return [];
  return remainingPendingRows(d,accountId,snapshot).map(({row:r,i})=>{
   const key=rowKey(r,snapshot,i),id='pending:'+accountId+':'+key;
   const stored=snapshot.edits?.[key],edit=stored&&pendingDirection(r.cents)===stored.direction?stored:undefined;
   const candidate=pendingTransaction({...r,id,accountId,key,stale:snapshot.status!=='complete',ignored:false,edit});
   const rules={...d,bankMetadata:{[id]:r.metadata}};
   const ignored=edit?.decision!==undefined?edit.decision==='exclude':!!matchingMovementRule(rules,candidate,true)||!!d.customMovementRules?.some(rule=>customRuleMatches(rules,candidate,rule,true));
   return {...r,id,key,accountId,stale:snapshot.status!=='complete',ignored,edit};
  });
 }).sort((a,b)=>(b.date??'').localeCompare(a.date??'')||a.id.localeCompare(b.id));
}
/** Only the authoritative provider reference and account identify a promotion.
 * Never infer identity from text/date/amount or an unreferenced snapshot row. */
export function pendingEditForBooked(snapshot:PendingSnapshot|undefined,reference:string|undefined,cents:number,at:string):PendingEdit|undefined{
 if(!reference||!keyRE.test(reference))return undefined;
 const edit=snapshot?.edits?.[refKey(reference)];
 return edit&&edit.direction===pendingDirection(cents)&&freshEdit(edit,at)?edit:undefined;
}
export function withoutPendingEdit(snapshot:PendingSnapshot,reference:string|undefined):PendingSnapshot{
 if(!reference||!snapshot.edits?.[refKey(reference)])return snapshot;
 const edits={...snapshot.edits};delete edits[refKey(reference)];return {...snapshot,edits};
}
export function setPendingEdit(snapshot:PendingSnapshot,row:PendingDisplay,patch:Pick<PendingEdit,'classification'|'decision'>):PendingSnapshot{
 return {...snapshot,edits:{...snapshot.edits,[row.key]:{...row.edit,...patch,direction:pendingDirection(row.cents),seenAt:snapshot.observedAt!}}};
}
