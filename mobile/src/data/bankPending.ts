import type {PaydaySchedule} from './dailyBudget.ts';
import type {AlfredData} from './repositories.ts';
import {assertCivilDate} from '../domain/dates.ts';
import {assertCents} from '../domain/money.ts';
import {safeMetadata,customRuleMatches,type Metadata} from './customMovementRules.ts';
import {matchingMovementRule} from './bankMovements.ts';
import {pocketMatches} from '../domain/pockets.ts';
import {automaticMatcher,classifyMatched} from './operationMatching.ts';
import {generateOccurrences} from '../domain/forecast.ts';
import type {BudgetRule} from './dailyBudget.ts';
import type {PocketAssignment,Transaction} from '../domain/types.ts';
export type PendingRow={reference:string|null;date:string|null;cents:number;label:string;metadata:Metadata};
export type PendingRead={status:'complete';observedAt:string;rows:PendingRow[]}|{status:'unavailable';observedAt:string;reason:'unavailable'|'incomplete'};
export type PendingClassification={pocketId?:string|null;budgetRule:BudgetRule|null;category:string|null;goalTransfer?:boolean;retroactiveDue?:string;cycle?:{day:string;month:string;inCurrent:boolean}};
export type PendingEdit={classification?:PendingClassification;decision?:'exclude'|'include';filterRuleId?:string;forecast?:{id:string;amount:number}|null;direction:'in'|'out'|'zero';seenAt:string};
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
  const byReference=new Map(x.rows.filter(r=>r.reference).map(r=>[refKey(r.reference!),r]));
  for(const [key,edit] of Object.entries(prior?.edits??{})){
   if(!key.startsWith('r:')){if(same)edits[key]=edit;continue;}
   const row=byReference.get(key);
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
 const history=new Set(d.bankHistoryOnlyIds??[]);
 // A custom history read cannot advance the current cash/authorization snapshot.
 // Keep a still-verified provisional row until a live statement promotes it.
 const known=[...d.transactions,...(d.bankInternalMovements??[])].filter(t=>t.accountId===accountId&&t.source==='bank'&&t.status==='booked'&&(snapshot.status!=='complete'||!history.has(t.id)));
 const refs=new Set(known.map(t=>t.externalId).filter(Boolean));
 for(const slot of d.bankReconciliation?.[accountId]?.slots??[]){if(slot.externalId&&slot.observation.reference&&refs.has(slot.externalId)&&['accepted','linked'].includes(slot.status))refs.add(slot.observation.reference);}
 return snapshot.rows.map((row,i)=>({row,i})).filter(({row:r})=>!r.reference||!refs.has(r.reference));
}
export type PendingDisplay=PendingRow&{id:string;accountId:string;stale:boolean;ignored:boolean;edit?:PendingEdit;key:string;budgetDate?:string;classified?:Transaction;budgetRule?:BudgetRule;uncertain?:boolean;matchingReview?:boolean};
export function pendingTransaction(r:PendingDisplay):Transaction{
 if(r.classified)return r.classified;
 const p=r.edit?.classification?.pocketId;
 return {id:r.id,accountId:r.accountId,date:r.budgetDate??r.date??'',label:r.label,amountCents:r.cents,source:'bank',status:'pending',pocketAssignments:p&&r.cents<0?[{pocketId:p,amountCents:-r.cents,...(r.edit?.classification?.goalTransfer?{goalTransfer:true}:{}),...(r.edit?.classification?.retroactiveDue?{retroactiveDue:r.edit.classification.retroactiveDue}:{})}]:[],categoryId:r.edit?.classification?.category??undefined};
}
function readDay(at:string|null){return at?new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date(at)):'';}
function budgetDate(row:PendingRow,observed:string){return row.date&&row.date<=observed?row.date:observed;}
/** Potential duplicate is an uncertainty, never an identity. Distinct known
 * references still count separately; matching text cannot promote an edit. */
function uncertainPending(d:AlfredData,accountId:string,row:PendingRow,date:string){
 if(row.reference)return false;
 return [...d.transactions,...(d.bankInternalMovements??[])].some(t=>t.accountId===accountId&&t.source==='bank'&&t.status==='booked'&&t.date===date&&t.amountCents===row.cents&&t.label===row.label);
}
export function validPendingForecast(d:AlfredData,t:Transaction,edit:PendingEdit|undefined){
 const f=edit?.forecast;if(!f||f.amount!==t.amountCents||t.pocketAssignments.length||t.payConfirmed)return undefined;
 const split=f.id.lastIndexOf('@'),date=f.id.slice(split+1),plan=d.recurring?.find(x=>x.id===f.id.slice(0,split)&&x.id.startsWith('flow-')&&x.kind!=='transfer'&&!x.pocketId);
 if(!plan||plan.accountId!==t.accountId||plan.amountCents!==t.amountCents||!generateOccurrences(plan,date,date).some(o=>o.id===f.id)||[...d.transactions,...(d.bankInternalMovements??[])].some(x=>x.id!==t.id&&x.forecastOccurrenceId===f.id))return undefined;
 return f.id;
}
function classifyPending(d:AlfredData,display:PendingDisplay){
 const c=display.edit?.classification,a=d.accounts.find(x=>x.id===display.accountId),base=pendingTransaction(display);
 const p=c?.pocketId!==undefined?d.pockets?.find(p=>p.id===c.pocketId&&p.accountId===base.accountId&&!p.archivedAt):undefined;
 let tx:Transaction={...base,pocketAssignments:[]},rule=c?.budgetRule??undefined,review=false;
 if(c?.pocketId!==undefined){
  if(p&&base.amountCents<0&&a?.type!=='bank_savings'&&a?.type!=='regulated_savings'&&(p.budgetFrequency!=='goal'||c.goalTransfer))tx.pocketAssignments=[{pocketId:p.id,amountCents:-base.amountCents,...(p.budgetFrequency==='goal'?{goalTransfer:true}:{}),...(c.retroactiveDue?{retroactiveDue:c.retroactiveDue}:{})}];
 }else if(!c&&base.amountCents<0&&a?.type==='checking'&&tx.date>=a.openingDate){
  const matches=pocketMatches({accountId:base.accountId,label:base.label,categoryId:'',date:base.date},d.pockets??[]),p=matches.length===1?matches[0]!.pocket:undefined;
  if(p)tx.pocketAssignments=[{pocketId:p.id,amountCents:-base.amountCents,...(p.budgetFrequency==='goal'?{goalTransfer:true}:{})}];
  const projected={...tx,status:'booked' as const},input={...d,bankMetadata:Object.assign(Object.create(d.bankMetadata??null),{[tx.id]:display.metadata})};
  const m=automaticMatcher(input,projected,d.pendingMatchers??[],matches.length>1);
  review=m.review||matches.length>1;
  if(review)tx.pocketAssignments=tx.pocketAssignments.filter(x=>!x.goalTransfer);
  else if(m.rule){tx={...classifyMatched(input,projected,m.rule,tx.date),status:'pending'};rule=m.rule.budgetRule;}
 }
 if(tx.pocketAssignments.some(x=>x.goalTransfer))rule='Épargne';
 const forecast=validPendingForecast(d,tx,display.edit);
 if(forecast)tx.forecastOccurrenceId=forecast;
 return {tx,rule,review};
}
export function pendingDisplay(d:AlfredData):PendingDisplay[]{
 return Object.entries(d.bankPending??{}).flatMap(([accountId,snapshot])=>{
  if(!d.accounts.some(a=>a.id===accountId&&!a.archivedAt))return [];
  const observed=readDay(snapshot.observedAt);
  return remainingPendingRows(d,accountId,snapshot).map(({row:r,i})=>{
   const key=rowKey(r,snapshot,i),id='pending:'+accountId+':'+key;
   const stored=snapshot.edits?.[key],edit=stored&&pendingDirection(r.cents)===stored.direction?stored:undefined;
   const date=budgetDate(r,observed),uncertain=uncertainPending(d,accountId,r,date);
   const display:PendingDisplay={...r,id,key,accountId,stale:snapshot.status!=='complete',ignored:false,edit,budgetDate:date,uncertain};
   const candidate=pendingTransaction(display);
   const rules={...d,bankMetadata:{[id]:r.metadata}};
   const ignored=edit?.decision!==undefined?edit.decision==='exclude':!!matchingMovementRule(rules,candidate,true)||!!d.customMovementRules?.some(rule=>rule.accountId===accountId&&rule.id===edit?.filterRuleId||customRuleMatches(rules,candidate,rule,true));
   const {tx,rule,review}=classifyPending(d,display);
   return {...display,ignored,classified:tx,budgetRule:rule,matchingReview:review};
  });
 }).sort((a,b)=>(b.budgetDate??'').localeCompare(a.budgetDate??'')||a.id.localeCompare(b.id));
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
export function setPendingEdit(snapshot:PendingSnapshot,row:PendingDisplay,patch:Pick<PendingEdit,'classification'|'decision'|'forecast'|'filterRuleId'>):PendingSnapshot{
 return {...snapshot,edits:{...snapshot.edits,[row.key]:{...row.edit,...patch,direction:pendingDirection(row.cents),seenAt:snapshot.observedAt!}}};
}

/** A single read-only projection used by the budget, analysis, pockets and
 * ledger. No provisional row is inserted in the booked SQLite register. */
function effectiveRows(pending:PendingDisplay[],day:string){
 return pending.filter(p=>!p.stale&&!p.uncertain&&!!p.budgetDate&&p.budgetDate<=day);
}
/** Keep the single displayed/budget row when custom history already returned
 * a reliable BOOK reference but the live pending snapshot has not advanced. */
function bookedRows(d:AlfredData,effective:PendingDisplay[]){
 const refs=new Set(effective.filter(p=>p.reference).map(p=>p.accountId+'\0'+p.reference));
 const history=new Set(d.bankHistoryOnlyIds??[]);
 for(const [accountId,state] of Object.entries(d.bankReconciliation??{}))for(const slot of state.slots){
  if(slot.externalId&&slot.observation.reference&&['accepted','linked'].includes(slot.status)&&refs.has(accountId+'\0'+slot.observation.reference))refs.add(accountId+'\0'+slot.externalId);
 }
 return d.transactions.filter(t=>!(history.has(t.id)&&t.externalId&&refs.has(t.accountId+'\0'+t.externalId)));
}
export type BudgetProjection={
 data:AlfredData;day:string;schedule?:PaydaySchedule;excludeUnavailable:boolean;unavailableAccountIds:ReadonlySet<string>;
 pending:PendingDisplay[];effective:PendingDisplay[];booked:Transaction[];transactions:Transaction[];
 rules:Record<string,BudgetRule>;
 assignedByPocket:ReadonlyMap<string,ReadonlyArray<{transaction:Transaction;assignment:PocketAssignment}>>;
};
/** Explicit ephemeral projection of one immutable read snapshot. Never cache
 * by object identity globally: import adapters mutate their working copy. */
export function createBudgetProjection(data:AlfredData,day:string,options:{excludeUnavailable?:boolean;schedule?:PaydaySchedule}={}):BudgetProjection{
 const pending=pendingDisplay(data),effective=effectiveRows(pending,day),booked=bookedRows(data,effective);
 const transactions=[...booked,...effective.filter(p=>!p.ignored).map(p=>({...pendingTransaction(p),status:'booked' as const}))];
 const rules=Object.fromEntries(effective.filter(p=>!p.ignored&&p.budgetRule).map(p=>[p.id,p.budgetRule!]));
 const assignedByPocket=new Map<string,{transaction:Transaction;assignment:PocketAssignment}[]>();
 for(const transaction of transactions)for(const assignment of transaction.pocketAssignments){
  let group=assignedByPocket.get(assignment.pocketId);
  if(!group){group=[];assignedByPocket.set(assignment.pocketId,group);}
  group.push({transaction,assignment});
 }
 const unavailableAccountIds=new Set(data.accounts.filter(a=>a.openingDate>day||(data.bankBalanceReferences?.[a.id]?.asOf??day)>day).map(a=>a.id));
 return {data,day,schedule:options.schedule,excludeUnavailable:options.excludeUnavailable===true,unavailableAccountIds,pending,effective,booked,transactions,rules,assignedByPocket};
}
export function budgetProjection(data:AlfredData,day:string,projection?:BudgetProjection,schedule?:PaydaySchedule){
 const configured=schedule??projection?.schedule;
 return projection?.data===data&&projection.day===day&&projection.schedule?.accountId===configured?.accountId&&projection.schedule?.dayOfMonth===configured?.dayOfMonth&&projection.schedule?.linkedCreditId===configured?.linkedCreditId?projection:createBudgetProjection(data,day,{schedule:configured,excludeUnavailable:projection?.excludeUnavailable});
}
export function effectivePending(d:AlfredData,day:string,projection?:BudgetProjection){
 return projection?.data===d&&projection.day===day?projection.effective:effectiveRows(pendingDisplay(d),day);
}
export function budgetTransactions(d:AlfredData,day:string,projection?:BudgetProjection){
 return budgetProjection(d,day,projection).transactions;
}
export function pendingBudgetRules(d:AlfredData,day:string,projection?:BudgetProjection){
 return budgetProjection(d,day,projection).rules;
}
/** For a BOOK balance, the pending signed movements are not reflected yet.
 * For ITAV/CLAV/XPCD/OTHR no additional amount is inferred. Include ignored
 * internal movements in the projection just as the real bank balance does. */
export function pendingCashProjection(d:AlfredData,accountId:string,day:string,projection?:BudgetProjection){
 const ref=d.bankBalanceReferences?.[accountId];
 if(ref&&!['ITBD','CLBD'].includes(ref.balanceType))return 0;
 return effectivePending(d,day,projection).filter(p=>p.accountId===accountId).reduce((n,p)=>assertCents(n+p.cents),0);
}
export function pendingPreviousIds(d:AlfredData,accountId:string|undefined,day:string,month:string,projection?:BudgetProjection){
 const pending=projection?.data===d&&projection.day>=day?projection.effective:effectivePending(d,day);
 return pending.filter(p=>p.accountId===accountId&&!p.ignored&&p.budgetDate===day&&p.edit?.classification?.cycle?.day===day&&p.edit.classification.cycle.month===month&&!p.edit.classification.cycle.inCurrent).map(p=>p.id);
}

/** One verified selection for operational tools. Pending rows remain pending
 * (not synthetic BOOK); banking metadata is scoped to the specific local row.
 * Ignored rows can be included for exclusion management, never classification. */
export function operationData(d:AlfredData,day:string,includeIgnored=false,projection?:BudgetProjection){
 const p=budgetProjection(d,day,projection),pending=p.effective.filter(row=>includeIgnored||!row.ignored);
 const metadata={...d.bankMetadata,...Object.fromEntries(pending.map(row=>[row.id,row.metadata]))};
 return {...d,transactions:[...p.booked.filter(t=>t.status!=='pending'),...pending.map(pendingTransaction)],bankMetadata:metadata};
}
export function pendingClassification(row:PendingDisplay,next:Transaction,rule:BudgetRule|null|undefined):PendingClassification{
 return {pocketId:next.pocketAssignments[0]?.pocketId??null,budgetRule:rule??null,category:next.categoryId??null,goalTransfer:!!next.pocketAssignments[0]?.goalTransfer,...(next.pocketAssignments[0]?.retroactiveDue?{retroactiveDue:next.pocketAssignments[0].retroactiveDue}:{}),...(row.edit?.classification?.cycle?{cycle:row.edit.classification.cycle}:{})};
}
