import type { AlfredData } from './repositories.ts';
import { nextPay, annualInstalment, annualCredits, preceding } from './provisions.ts';
import { nextBoundary } from '../domain/calendar.ts';
import type { Pocket } from '../domain/types.ts';
import { assertCents } from '../domain/money.ts';
import { assertCivilDate, addMonths, monthKeyOf, monthEnd } from '../domain/dates.ts';

export interface MonthlyRenewal {
  until?: string;
  provisionedOn?:string;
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
export function envelopeFigures(d: AlfredData, p: Pocket, day: string) {
  const funded = rawFunding(d,p.id,day);
  if(p.budgetFrequency==='goal'){
    const credits=(d.renewals??[]).filter(e=>e.accountId===p.accountId&&e.day<=day)
      .reduce((n,e)=>assertCents(n+(e.goals??[]).reduce((s,c)=>c.id===p.id?assertCents(s+c.amount):s,0)),0);
    const spent=d.transactions.filter(t=>t.amountCents<0&&t.accountId===p.accountId&&t.date<=day)
      .reduce((n,t)=>t.pocketAssignments.reduce((s,a)=>a.pocketId===p.id?assertCents(s+a.amountCents):s,n),0);
    return {funded:p.targetCents!,spent,left:assertCents(assertCents(funded+credits)-spent)};
  }
  const event = (d.renewals ?? []).filter(e => e.day <= day && e.pockets.some(x => x.id === p.id))
    .sort((a,b) => b.month.localeCompare(a.month))[0];
  const calendar=(d.calendarOpenings??[]).filter(e=>e.pocketId===p.id&&e.day<=day).sort((a,b)=>b.day.localeCompare(a.day))[0];
  // A calendar boundary starts at local midnight. A confirmed payday later the same day wins.
  const scheduled=calendar&&(!event||calendar.day>event.day)?calendar:undefined;
  const boundaryDay=scheduled?.day??event?.day;
  const opening=scheduled??event?.pockets.find(x=>x.id===p.id);
  const before=new Set(scheduled?[]:event?.previousToday);
  const spent = d.transactions.filter(t => t.amountCents < 0 && t.date <= day &&
      (!boundaryDay || t.date > boundaryDay || (t.date === boundaryDay && !before.has(t.id))))
    .reduce((n,t) => t.pocketAssignments.filter(a => a.pocketId === p.id)
      .reduce((sum,a) => assertCents(sum + a.amountCents), n), 0);
  const openTarget = scheduled?.annualRelease
    ? assertCents(scheduled.legacyCents! + annualCredits(d,p,preceding(scheduled.day),scheduled.day))
    : opening?.target;
  const periodFunds = opening ? assertCents(openTarget! + (funded-opening.rawFunding)) : funded;
  return { funded:p.budgetCents ?? funded, spent, left:assertCents(periodFunds-spent) };
}
const dateLimit=(day:string)=>monthEnd(addMonths(monthKeyOf(day),3));
export const legacyAvailable=(d:AlfredData,p:Pocket,day:string)=> (d.calendarOpenings??[]).some(e=>e.pocketId===p.id&&e.annualRelease&&e.day<=day)?0:Math.max(0,envelopeFigures(d,p,day).left);
/** A confirmation is a virtual period boundary, never a bank posting. */
export function planMonthly(d: AlfredData, accountId: string, day: string, month: string, until=nextPay(day)):MonthlyRenewal|null {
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
  const pockets=d.pockets.filter(p=>p.accountId===accountId && !p.archivedAt && p.budgetFrequency==='monthly')
    .map(p=>({id:p.id,target:p.budgetCents??rawFunding(d,p.id,day),rawFunding:rawFunding(d,p.id,day)}));
  const dated=d.pockets.filter(p=>p.accountId===accountId&&!p.archivedAt&&p.schedule&&(p.budgetFrequency==='weekly'||p.budgetFrequency==='yearly'));
  const eligible=d.salary?.accountId===accountId?d.pockets.filter(p=>p.budgetFrequency==='goal'&&p.accountId===accountId&&!p.archivedAt&&(p.paydayFundingCents??0)>0):[];
  // A legacy confirmation being upgraded cannot retrospectively fund a goal created later.
  const goals=existing?[]:eligible.map(p=>({id:p.id,amount:Math.min(p.paydayFundingCents!,Math.max(0,p.targetCents!-Math.max(0,envelopeFigures(d,p,day).left)))})).filter(c=>c.amount>0);
  if(!pockets.length&&!dated.length&&!eligible.length)throw Error('Aucune pochette à provisionner sur ce compte.');
  const annual=dated.filter(p=>p.budgetFrequency==='yearly').map(p=>{
    const target=p.budgetCents??0,due=nextBoundary(p.schedule!,day);
    const room=Math.max(0,target-annualCredits(d,p,day,due)-legacyAvailable(d,p,day));
    return {id:p.id,due,amount:Math.min(room,annualInstalment(target,month))};
  });
  if(existing)return {...existing,until,annual,provisionedOn:day};
  return {accountId,month,day,until,annual,goals,pockets,previousToday:d.transactions.filter(t=>t.accountId===accountId && t.date===day && t.amountCents<0).map(t=>t.id)};
}
