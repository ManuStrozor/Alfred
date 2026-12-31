import {commitmentActive,commitmentFigures,historicalPocket,commitmentAnnualProvision,commitmentOccurrences} from './commitments.ts';
import {budgetProjection,pendingPreviousIds,type BudgetProjection} from './bankPending.ts';
import type { AlfredData } from './repositories.ts';
import { nextPay, lastPay, annualInstalment, annualCredits, preceding } from './provisions.ts';
import { nextBoundary } from '../domain/calendar.ts';
import type { Pocket } from '../domain/types.ts';
import { assertCents } from '../domain/money.ts';
import { assertCivilDate, addMonths, monthKeyOf, monthEnd } from '../domain/dates.ts';

export interface MonthlyRenewal {
  until?: string;
  provisionedOn?:string;
  previousAllocations?:string[];
  /** Same-day debits at actual provision time, when the salary boundary is corrected. */
  provisionPreviousToday?:string[];
  /** Booked salary credit that opened this period (optional for legacy/manual periods). */
  salaryCreditId?:string;
  historicalOnly?:boolean;
  historicalCreditDay?:string;
  historicalUntil?:string;
  historicalPreviousToday?:string[];
  goals?: {id:string; amount:number}[];
  annual?: {id:string; due:string; amount:number}[];
  accountId: string;
  month: string;
  day: string;
  // Same-day payments already present belong to the preceding period.
  previousToday: string[];
  pockets: { id: string; target: number; rawFunding: number }[];
}
export function rawFunding(d: AlfredData, pocketId: string, day: string) {
  return d.allocations.filter(a => a.pocketId === pocketId && a.date <= day)
    .reduce((n,a) => assertCents(n+a.amountCents), 0);
}
export function envelopeFigures(d: AlfredData, p: Pocket, day: string, projection?:BudgetProjection) {
  if(p.commitment){if(commitmentActive(p,day))return commitmentFigures(d,p,day,projection);p=historicalPocket(p);}
  const view=budgetProjection(d,day,projection),assignments=view.assignedByPocket.get(p.id)??[];
  const funded = rawFunding(d,p.id,day);
  if(p.budgetFrequency==='goal'){
    // Replay by civil day: cancelling a payday after spending may exhaust a
    // goal, but an old shortfall must never consume the next month's saving.
    const delta=new Map<string,number>(),add=(at:string,n:number)=>delta.set(at,assertCents((delta.get(at)??0)+n));
    const provisionDay=(e:MonthlyRenewal)=>e.provisionPreviousToday?e.provisionedOn??e.day:e.day;
    const pay=(d.renewals??[]).filter(e=>e.accountId===p.accountId&&provisionDay(e)<=day&&e.goals?.some(c=>c.id===p.id));
    const events=new Map(pay.map(e=>[provisionDay(e),e]));
    for(const a of d.allocations.filter(a=>a.pocketId===p.id&&a.date<=day)){
      const e=events.get(a.date);add(a.date+(e&&!e.previousAllocations?.includes(a.id)?'2':'0'),a.amountCents);
    }
    for(const e of pay)for(const credit of e.goals??[])if(credit.id===p.id)add(provisionDay(e)+'1',credit.amount);
    let spent=0;
    const history=new Set(d.bankHistoryOnlyIds??[]),ignored=new Set((d.bankInternalMovements??[]).map(t=>t.id));
    for(const {transaction:t,assignment:a} of assignments){
      if(t.amountCents>=0||t.accountId!==p.accountId||t.date>day||a.goalTransfer&&!(t.status==='booked'&&t.source==='bank'&&!history.has(t.id)&&!ignored.has(t.id)))continue;
      const e=events.get(t.date);
      spent=assertCents(spent+a.amountCents);add(t.date+(e&&![...(e.provisionPreviousToday??e.previousToday),...pendingPreviousIds(d,p.accountId,t.date,e.month,view)].includes(t.id)?'2':'0'),-a.amountCents);
    }
    let left=0;for(const at of [...delta.keys()].sort())left=Math.max(0,assertCents(left+delta.get(at)!));
    return {funded:p.targetCents!,spent,left};
  }
  const pocketEvent = (d.renewals ?? []).filter(e => e.day <= day && e.pockets.some(x => x.id === p.id))
    .sort((a,b) => b.month.localeCompare(a.month))[0];
  // Pockets created after confirmation (including a retroactively linked
  // payday) deliberately have no provisioning snapshot: their original
  // allocation is sufficient. Still use that account's confirmed period to
  // exclude prior expenses assigned later, with the same same-day markers.
  // Never synthesize a provisioning snapshot or change historical records.
  const pay=p.budgetFrequency==='monthly'?lastPay(d,p.accountId,day):undefined;
  const latePocket=pay?.until&&!pocketEvent&&!d.allocations.some(a=>a.pocketId===p.id&&a.date<pay.day);
  const event=latePocket?pay:pocketEvent;
  const calendar=(d.calendarOpenings??[]).filter(e=>e.pocketId===p.id&&e.day<=day).sort((a,b)=>b.day.localeCompare(a.day))[0];
  // A calendar boundary starts at local midnight. A confirmed payday later the same day wins.
  const scheduled=calendar&&(!event||calendar.day>event.day)?calendar:undefined;
  const boundaryDay=scheduled?.day??event?.day;
  const opening=scheduled??event?.pockets.find(x=>x.id===p.id);
  const before=new Set(scheduled?[]:[...(event?.previousToday??[]),...(event?pendingPreviousIds(d,p.accountId,event.day,event.month,view):[])]);
  const spent=assignments.reduce((n,{transaction:t,assignment:a})=>t.amountCents<0&&t.date<=day&&
    (!boundaryDay||t.date>boundaryDay||t.date===boundaryDay&&!before.has(t.id))?assertCents(n+a.amountCents):n,0);
  const openTarget = scheduled?.annualRelease
    ? assertCents(scheduled.legacyCents! + annualCredits(d,p,preceding(scheduled.day),scheduled.day))
    : opening?.target;
  const periodFunds = opening ? assertCents(openTarget! + (funded-opening.rawFunding)) : funded;
  return { funded:p.budgetCents ?? funded, spent, left:assertCents(periodFunds-spent) };
}
const dateLimit=(day:string)=>monthEnd(addMonths(monthKeyOf(day),3));
export const legacyAvailable=(d:AlfredData,p:Pocket,day:string)=> (d.calendarOpenings??[]).some(e=>e.pocketId===p.id&&e.annualRelease&&e.day<=day)?0:Math.max(0,envelopeFigures(d,p,day).left);
/** A confirmation is a virtual period boundary, never a bank posting. */
export function planMonthly(d: AlfredData, accountId: string, day: string, month: string, until=nextPay(day), linked?:{id:string;confirmedOn:string}):MonthlyRenewal|null {
  // Durable period funding must never rely on a reversible authorization.
  d={...d,bankPending:undefined};
  assertCivilDate(day);
  assertCivilDate(until);
  if(until<=day || until>dateLimit(day))throw Error('Choisis la prochaine paie dans les trois mois qui suivent.');
  const current=monthKeyOf(day);

  const account=d.accounts.find(a=>a.id===accountId && !a.archivedAt && a.currency==='EUR');
  if(!account || account.openingDate>day)throw Error('Compte indisponible.');
  const events=(d.renewals??[]).filter(e=>e.accountId===accountId);
  const existing=events.find(e=>e.month===month);
  if(existing?.until)return null;
  if(!existing && month!==current && month!==addMonths(current,1))throw Error('Vérifie le mois à financer.');
  if(existing&&existing.day>day)throw Error('Paie à venir.');
  if(events.some(e=>e.month>month || (e!==existing && e.day>=day)))throw Error('Une paie a déjà été confirmée à cette date ou pour une période plus récente.');
  // A new monthly pocket already has its original allocation; never fund it twice when linking a past salary.
  const existed=(p:Pocket)=>!linked||d.allocations.some(a=>a.pocketId===p.id&&a.date<=day);
  const pockets=d.pockets.filter(p=>p.accountId===accountId && !p.archivedAt && p.budgetFrequency==='monthly'&&!p.commitment&&existed(p))
    .map(p=>{
      const raw=rawFunding(d,p.id,day),current=p.budgetCents??raw;
      // Post-payday budget edits already enter periodFunds as allocation deltas.
      // Anchor the snapshot to the budget before those edits, not today's amount.
      const delta=linked?rawFunding(d,p.id,linked.confirmedOn)-raw:0;
      return {id:p.id,target:Math.max(0,assertCents(current-delta)),rawFunding:raw};
    });
  const dated=d.pockets.filter(p=>p.accountId===accountId&&!p.archivedAt&&p.schedule&&(p.budgetFrequency==='weekly'||p.budgetFrequency==='yearly'));
  const eligible=d.salary?.accountId===accountId?d.pockets.filter(p=>p.budgetFrequency==='goal'&&p.accountId===accountId&&!p.archivedAt&&(p.paydayFundingCents??0)>0):[];
  // A legacy confirmation being upgraded cannot retrospectively fund a goal created later.
  const goals=existing?[]:eligible.map(p=>({id:p.id,amount:Math.min(p.paydayFundingCents!,Math.max(0,p.targetCents!-Math.max(0,envelopeFigures(d,p,linked?.confirmedOn??day).left)))})).filter(c=>c.amount>0);
  const commitments=d.pockets.filter(p=>p.accountId===accountId&&!p.archivedAt&&p.commitment&&commitmentActive(p,linked?.confirmedOn??day));
  if(!linked&&!pockets.length&&!dated.length&&!eligible.length&&!commitments.length)throw Error('Aucune pochette à provisionner sur ce compte.');
  const annual=dated.filter(p=>p.budgetFrequency==='yearly').map(p=>{
    const reserveDay=linked?.confirmedOn??day;
    const target=p.budgetCents??0,due=nextBoundary(p.schedule!,reserveDay);
    const room=Math.max(0,target-annualCredits(d,p,reserveDay,due)-legacyAvailable(d,p,reserveDay));
    return {id:p.id,due,amount:Math.min(room,annualInstalment(target,month))};
  });
  for(const p of commitments.filter(p=>p.commitment?.frequency==='yearly')){const c=commitmentAnnualProvision(d,p,linked?.confirmedOn??day,month,until);if(c)annual.push(c);}
  if(existing)return {...existing,until,annual,provisionedOn:linked?.confirmedOn??day,...(linked?{salaryCreditId:linked.id}:{})};
  return {accountId,month,day,until,annual,goals,pockets,...(linked?{salaryCreditId:linked.id,provisionedOn:linked.confirmedOn}:{}),previousAllocations:goals.length?d.allocations.filter(a=>a.date===(linked?.confirmedOn??day)&&eligible.some(p=>p.id===a.pocketId)).map(a=>a.id):undefined,...(linked&&linked.confirmedOn!==day?{provisionPreviousToday:d.transactions.filter(t=>t.accountId===accountId&&t.date===linked.confirmedOn&&t.amountCents<0).map(t=>t.id)}:{}),previousToday:d.transactions.filter(t=>t.accountId===accountId && t.date===day && t.amountCents<0).map(t=>t.id)};
}
