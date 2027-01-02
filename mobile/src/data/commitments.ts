import type {Pocket,Transaction, PocketAssignment} from '../domain/types.ts';
import type {AlfredData} from './repositories.ts';
import {addDays,addMonths,monthKeyOf,monthEnd} from '../domain/dates.ts';
import {assertCents} from '../domain/money.ts';
import {commitmentOccurrences,nextCommitmentDue,commitmentRate,validateCommitment,type PocketCommitment} from '../domain/commitments.ts';
import {lastPay,annualCredits} from './provisions.ts';
import {budgetCycle} from './dailyBudget.ts';
import {budgetProjection,pendingPreviousIds,type BudgetProjection} from './bankPending.ts';
export {commitmentOccurrences,nextCommitmentDue,commitmentRate,validateCommitment};
export type {PocketCommitment};
const sum=(values:number[])=>values.reduce((n,x)=>assertCents(n+x),0);
export function commitmentActive(p:Pocket,day:string){return !!p.commitment&&day>=(p.commitment.since??p.commitment.rates[0]!.from);}
export function historicalPocket(p:Pocket):Pocket{
 const old=p.commitment?.legacy;return {...p,commitment:undefined,budgetFrequency:old?.budgetFrequency??p.budgetFrequency,budgetCents:old?.budgetCents??p.budgetCents,schedule:old?.schedule};
}
export function configureCommitment(old:Pocket|undefined,request:PocketCommitment|null|undefined,day:string,carry=0):PocketCommitment|undefined{
 const prior=old?.commitment;
 if(request===undefined)return prior;
 if(request===null){if(prior&&prior.firstDue<=day)throw Error('Conserve l’historique et indique une date de fin.');return undefined;}
 validateCommitment(request);
 const {kind,firstDue,frequency,interval,endDate,rates}=request;
 const clean={kind,firstDue,frequency,interval,...(endDate?{endDate}:{}),rates:rates.map(r=>({...r}))};
 if(!prior){
  if(firstDue<day||rates[0]!.from<day)throw Error('Un nouvel engagement ne peut pas commencer rétroactivement.');
  return {...clean,since:day,legacy:{budgetFrequency:old?.budgetFrequency==='goal'?undefined:old?.budgetFrequency,budgetCents:old?.budgetCents,schedule:old?.schedule},carryCents:carry};
 }
 if(prior.firstDue<=day&&(firstDue!==prior.firstDue||frequency!==prior.frequency||interval!==prior.interval))throw Error('La cadence commencée ne peut pas être modifiée rétroactivement.');
 if(prior.firstDue>day&&firstDue<day)throw Error('La première échéance ne peut pas devenir rétroactive.');
 if(prior.endDate&&prior.endDate<day&&endDate!==prior.endDate||endDate&&endDate<day&&endDate!==prior.endDate)throw Error('La fin passée ne peut pas être modifiée.');
 const past=prior.rates.filter(r=>r.from<=day);
 if(past.some(r=>!rates.some(x=>x.from===r.from&&x.amountCents===r.amountCents))||rates.some(r=>(r.from<day||r.from===day&&commitmentOccurrences(prior,day,day).length>0)&&!past.some(x=>x.from===r.from&&x.amountCents===r.amountCents)))throw Error('Les tarifs déjà effectifs ne peuvent pas être modifiés ou supprimés.');
 return {...clean,since:prior.since??day,legacy:prior.legacy,carryCents:prior.carryCents};
}
export function commitmentCycle(d:AlfredData,p:Pocket,day:string,projection?:BudgetProjection){
 // All checking accounts use the shared salary horizon when verified; otherwise
 // a civil month. Never claim an estimated pay was already confirmed.
 const own=lastPay(d,p.accountId,day),pay=own?.until&&own.until>day?own:lastPay(d,d.salary?.accountId,day);
 const confirmed=pay?.until&&pay.until>day;
 const estimate=d.salary?budgetCycle(d,d.salary.accountId,day,projection?.schedule):null;
 return {start:confirmed?pay!.day:estimate?.start??monthKeyOf(day)+'-01',end:confirmed?pay!.until!:estimate?.end??addMonths(monthKeyOf(day),1)+'-01',pay:confirmed?pay:undefined};
}
function activeDues(d:AlfredData,p:Pocket,day:string,projection?:BudgetProjection){
 const c=p.commitment!,cycle=commitmentCycle(d,p,day,projection),since=c.since??c.rates[0]!.from;
 return {cycle,from:cycle.start>since?cycle.start:since,dues:commitmentOccurrences(c,cycle.start>since?cycle.start:since,addDays(cycle.end,-1))};
}
/** A manual association can pay the first obligation with a debit already
 * made in that obligation’s salary cycle. It does NOT backdate its activation,
 * tariffs, provisions or the transaction. Automatic classifications never add
 * the marker. Without a persisted marker, legacy assignments need confirmation
 * again; an old keyword match cannot be distinguished from a manual choice. */
function retroactiveDueInCycle(d:AlfredData,p:Pocket,t:Transaction,day:string,projection?:BudgetProjection){
 const c=p.commitment;
 if(!c||p.archivedAt||t.accountId!==p.accountId||!['booked','pending'].includes(t.status)||t.amountCents>=0||t.date>day||t.date>=(c.since??c.rates[0]!.from)||t.forecastOccurrenceId||d.bankHistoryOnlyIds?.includes(t.id)||d.bankInternalMovements?.some(x=>x.id===t.id)||!d.accounts.some(a=>a.id===t.accountId&&a.openingDate<=t.date&&!a.archivedAt))return;
 const due=commitmentRate(c,c.firstDue);
 if(!due)return;
 const cycle=commitmentCycle(d,p,c.firstDue,projection),prior=cycle.pay?.previousToday.includes(t.id)||pendingPreviousIds(d,p.accountId,cycle.start,cycle.pay?.month??'',projection).includes(t.id);
 if(t.date<cycle.start||t.date>=cycle.end||t.date===cycle.start&&prior)return;
 return c.firstDue;
}
export function explicitRetroactiveDue(d:AlfredData,p:Pocket,t:Transaction,day:string,projection?:BudgetProjection){
 const due=retroactiveDueInCycle(d,p,t,day,projection);
 if(!due)return;
 const cycle=commitmentCycle(d,p,day,projection);
 return due>=cycle.start&&due<cycle.end?due:undefined;
}
export function isRetroactivePayment(d:AlfredData,p:Pocket,t:Transaction,a:PocketAssignment,day:string,projection?:BudgetProjection){
 return a.pocketId===p.id&&!!a.retroactiveDue&&a.retroactiveDue===retroactiveDueInCycle(d,p,t,day,projection)&&a.amountCents>0&&a.amountCents<=-t.amountCents;
}
const settlementWindow=(c:PocketCommitment)=>c.frequency==='yearly'?30:c.frequency==='monthly'?7:2;
/** This is an analytical offset only, not a persisted match or bank change.
 * An explicitly attached full debit may settle one nearby exact-price due even
 * across a salary boundary. Ambiguous candidates stay reserved for review. */
function commitmentSettlements(d:AlfredData,p:Pocket,day:string,projection?:BudgetProjection){
 const c=p.commitment!,project=budgetProjection(d,day,projection),window=settlementWindow(c),history=new Set(d.bankHistoryOnlyIds??[]),since=c.since??c.rates[0]!.from;
 const possible=new Map<string,string[]>(),uncertain=new Set<string>(),retroIds=new Set<string>();
 let retroPaid=0;
 for(const {transaction:t,assignment:a} of project.assignedByPocket.get(p.id)??[]){
  if(isRetroactivePayment(d,p,t,a,day,project)){retroIds.add(t.id);retroPaid=assertCents(retroPaid+a.amountCents);continue;}
  if(t.date<since||t.date>day||t.amountCents>=0||a.amountCents!==-t.amountCents||t.pocketAssignments.length!==1||history.has(t.id))continue;
  const matches=commitmentOccurrences(c,addDays(t.date,-window),addDays(t.date,window)).filter(x=>x.amountCents===a.amountCents&&x.amountCents>0);
  if(matches.length>1){for(const x of matches)uncertain.add(x.date);continue;}
  if(matches.length===1){const date=matches[0]!.date,ids=possible.get(date)??[];ids.push(t.id);possible.set(date,ids);}
 }
 const settled=new Map<string,string>();
 for(const [date,ids] of possible){if(ids.length===1&&!uncertain.has(date))settled.set(date,ids[0]!);else uncertain.add(date);}
 const firstRate=commitmentRate(c,c.firstDue);
 if(firstRate&&retroPaid>=firstRate){settled.set(c.firstDue,retroIds.values().next().value!);uncertain.delete(c.firstDue);}
 return {settled,uncertain,retroPaid,retroIds};
}
export function protectSettledCommitment(d:AlfredData,p:Pocket,next:PocketCommitment|undefined,day:string,projection?:BudgetProjection){
 const c=p.commitment;if(!c)return;
 const settlements=commitmentSettlements(d,p,day,projection),protectedDates=new Set(settlements.settled.keys());if(settlements.retroPaid)protectedDates.add(c.firstDue);
 for(const date of protectedDates){
  const rate=commitmentRate(c,date);
  if(!next||!commitmentOccurrences(next,date,date).some(x=>x.amountCents===rate))throw Error('Cette échéance est déjà rapprochée d’un débit. Modifie seulement les échéances restantes.');
 }
}
export function commitmentSettlementReview(d:AlfredData,p:Pocket,day:string,projection?:BudgetProjection):string[]{
 if(!p.commitment||!commitmentActive(p,day))return [];
 const cycle=commitmentCycle(d,p,day,projection);
 return [...commitmentSettlements(d,p,day,projection).uncertain].filter(date=>date>=cycle.start&&date<=addDays(day,30)).sort();
}
export function commitmentFigures(d:AlfredData,p:Pocket,day:string,projection?:BudgetProjection){
 const c=p.commitment!,project=budgetProjection(d,day,projection),{cycle,from,dues}=activeDues(d,p,day,project),{settled,uncertain,retroPaid,retroIds}=commitmentSettlements(d,p,day,project),settledIds=new Set(settled.values());
 const previous=new Set(cycle.pay?[...cycle.pay.previousToday,...pendingPreviousIds(d,p.accountId,cycle.pay.day,cycle.pay.month,project)]:[]);
 const historical=new Set(d.bankHistoryOnlyIds??[]),assigned=(project.assignedByPocket.get(p.id)??[]).filter(({transaction:t})=>t.amountCents<0&&(t.date>=from||retroIds.has(t.id)&&dues.some(x=>x.date===c.firstDue)&&t.date>=cycle.start)&&t.date<=day&&!historical.has(t.id));
 const boundaryPaid=dues.some(x=>x.date===cycle.start)?sum(assigned.filter(({transaction:t})=>t.date===cycle.start&&previous.has(t.id)).map(x=>x.assignment.amountCents)):0;
 const actual=assigned.filter(({transaction:t})=>!(t.date===cycle.start&&previous.has(t.id)));
 const spent=sum(actual.map(x=>x.assignment.amountCents));
 const funded=sum(dues.map(x=>x.amountCents));
 if(c.frequency!=='yearly'){
  // An earlier overrun may not eat the following scheduled debit. This is
  // date-based budgeting of already assigned transactions, not bank matching.
  const paid=new Map<string,number>();if(boundaryPaid&&!uncertain.has(cycle.start))paid.set(cycle.start,boundaryPaid);
  for(const due of dues)if(settled.has(due.date))paid.set(due.date,due.amountCents);
  if(retroPaid&&!settled.has(c.firstDue)&&!uncertain.has(c.firstDue)&&dues.some(x=>x.date===c.firstDue))paid.set(c.firstDue,assertCents((paid.get(c.firstDue)??0)+retroPaid));
  for(const {transaction:t,assignment:a} of actual){
   if(settledIds.has(t.id)||retroIds.has(t.id))continue;
   const due=dues.filter(x=>x.date<=t.date).at(-1)??dues[0];
   if(due&&!uncertain.has(due.date))paid.set(due.date,assertCents((paid.get(due.date)??0)+a.amountCents));
  }
  const left=sum(dues.map(x=>Math.max(0,x.amountCents-(paid.get(x.date)??0))));
  return {funded,spent,left};
 }
 const next=nextCommitmentDue(c,day);
 // Full known due in the current cycle must be reserved irrespective of partial
 // annual funding; otherwise leave the dated credits locked separately.
 const due=dues[0],left=due&&!settled.has(due.date)&&!uncertain.has(due.date)?Math.max(0,assertCents(funded-sum(actual.filter(x=>!settledIds.has(x.transaction.id)).map(x=>x.assignment.amountCents))-boundaryPaid)):due&&uncertain.has(due.date)?funded:0;
 return {funded:dues.length?funded:next?.amountCents??0,spent,left};
}
export function commitmentAnnualSaved(d:AlfredData,p:Pocket,day:string,due:string){
 const c=p.commitment!;
 return assertCents(annualCredits(d,p,day,due)+(due===c.firstDue?(c.carryCents??0):0));
}
export function commitmentProtected(d:AlfredData,p:Pocket,day:string,projection?:BudgetProjection){
 if(p.commitment!.frequency!=='yearly')return 0;
 const {dues}=activeDues(d,p,day,projection);if(dues.length)return 0;
 const next=nextCommitmentDue(p.commitment!,day);return next&&!commitmentSettlements(d,p,day,projection).settled.has(next.date)?commitmentAnnualSaved(d,p,day,next.date):0;
}
export function commitmentAnnualProvision(d:AlfredData,p:Pocket,day:string,month:string,until?:string){
 const next=nextCommitmentDue(p.commitment!,day);if(!next||next.amountCents===null)return null;
 const saved=commitmentAnnualSaved(d,p,day,next.date),target=next.amountCents;
 if(commitmentSettlements(d,p,day).settled.has(next.date))return {id:p.id,due:next.date,amount:0};
 const share=Math.ceil(target/(12*p.commitment!.interval));
 return {id:p.id,due:next.date,amount:Math.min(Math.max(0,target-saved),until&&next.date<until?target:share)};
}
/**
 * Opening reference for a secondary account. A paid-in-cycle charge remains a
 * budget cost (not today's remaining reserve); an exact obligation already
 * settled before the cycle is not charged a second time. Annual amounts are
 * the top-up/instalment for this cycle, not all previous annual contributions.
 * This only informs the rhythm denominator: it never changes actual reserves.
 */
export function commitmentReferenceCost(d:AlfredData,p:Pocket,start:string,end:string,day:string,projection?:BudgetProjection){
 const c=p.commitment!,since=c.since??c.rates[0]!.from,from=start>since?start:since;
 if(from>=end)return 0;
 const project=budgetProjection(d,day,projection),{settled}=commitmentSettlements(d,p,day,project);
 const before=new Set((project.assignedByPocket.get(p.id)??[]).filter(x=>x.transaction.date<start).map(x=>x.transaction.id));
 const alreadyPaid=(date:string)=>{const id=settled.get(date);return id!==undefined&&before.has(id);};
 const dues=commitmentOccurrences(c,from,addDays(end,-1));
 if(c.frequency!=='yearly')return sum(dues.filter(x=>!alreadyPaid(x.date)).map(x=>x.amountCents));
 const due=nextCommitmentDue(c,from);
 if(!due||due.amountCents===null||alreadyPaid(due.date))return 0;
 const saved=commitmentAnnualSaved(d,p,addDays(start,-1),due.date),room=Math.max(0,due.amountCents-saved);
 return due.date<end?room:Math.min(room,Math.ceil(due.amountCents/(12*c.interval)));
}
export function commitmentAnnualOutlook(d:AlfredData,p:Pocket,day:string,projectedPay?:string,configuredDay?:number,projection?:BudgetProjection){
 const c=p.commitment!,{dues}=activeDues(d,p,day,projection),next=dues[0]??nextCommitmentDue(c,day);if(!next||next.amountCents===null)return null;
 const target=next.amountCents,saved=commitmentAnnualSaved(d,p,day,next.date);
 const monthly=Math.ceil(target/(12*c.interval));
 const settled=commitmentSettlements(d,p,day,projection).settled.has(next.date),figures=dues.length?commitmentFigures(d,p,day,projection):null;
 const reserved=settled?0:figures?Math.max(0,figures.left):saved;
 // A projection never changes a recorded contribution.
 let projected=settled?target:figures?Math.max(target,figures.spent+reserved):reserved,at=lastPay(d,p.accountId,day)?.until??projectedPay;
 if(at&&at>day){const dayOfMonth=configuredDay??Number(at.slice(8));while(at<next.date){projected=Math.min(target,projected+monthly);const m=addMonths(monthKeyOf(at),1);at=m+'-'+String(Math.min(dayOfMonth,Number(monthEnd(m).slice(8)))).padStart(2,'0');}}
 return {due:next.date,saved,monthly,reserved,shortfall:Math.max(0,target-projected),overfunded:Math.max(0,saved-target)};
}
/** Only future costs not already protected in today's balance view, with an
 * annual contribution deducted once and the remaining debit at due date. */
export function commitmentForecastCosts(d:AlfredData,p:Pocket,day:string,end:string,pays:{date:string;period:string;until?:string}[]=[],projection?:BudgetProjection):{day:string;cost:number}[]{
 const c=p.commitment!;if(!commitmentActive(p,day))return [];
 const cycle=commitmentCycle(d,p,day,projection),{settled}=commitmentSettlements(d,p,day,projection),costs:{day:string;cost:number}[]=[],lastEnd=pays.at(-1)?.until,through=lastEnd&&lastEnd>end?addDays(lastEnd,-1):end;
 if(c.frequency!=='yearly'){
  for(const due of commitmentOccurrences(c,cycle.end,through)){
   if(settled.has(due.date))continue;
   const covering=pays.filter(x=>x.date<=due.date&&(!x.until||due.date<x.until)).at(-1);
   const costDay=covering?.date??due.date;if(costDay<=end)costs.push({day:costDay,cost:due.amountCents});
  }
  return costs;
 }
 const current=nextCommitmentDue(c,day),bag=new Map<string,number>();
 if(current){const protectedCents=commitmentProtected(d,p,day,projection),target=current.amountCents??0;bag.set(current.date,Math.min(target,protectedCents));
  const excess=Math.max(0,protectedCents-target),cover=pays.find(x=>x.date<=current.date&&x.until&&current.date<x.until),releaseDay=cover?.date??current.date;
  if(excess&&releaseDay>day&&releaseDay<=end)costs.push({day:releaseDay,cost:-excess});
 }
 const currentDues=commitmentOccurrences(c,cycle.start,addDays(cycle.end,-1));
 for(const due of currentDues)bag.set(due.date,due.amountCents);
 for(const pay of pays){const due=nextCommitmentDue(c,pay.date);if(!due||due.amountCents===null||settled.has(due.date))continue;const saved=bag.get(due.date)??0,share=Math.min(Math.max(0,due.amountCents-saved),pay.until&&due.date<pay.until?due.amountCents:Math.ceil(due.amountCents/(12*c.interval)));bag.set(due.date,saved+share);costs.push({day:pay.date,cost:share});}
 for(const due of commitmentOccurrences(c,addDays(day,1),end)){if(settled.has(due.date))continue;const saved=bag.get(due.date)??0;costs.push({day:due.date,cost:Math.max(0,due.amountCents-saved)});}
 return costs;
}
