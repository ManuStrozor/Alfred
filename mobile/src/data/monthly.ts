import type { AlfredData } from './repositories.ts';
import type { Pocket } from '../domain/types.ts';
import { assertCents } from '../domain/money.ts';
import { assertCivilDate, addMonths, monthKeyOf } from '../domain/dates.ts';

export interface MonthlyRenewal {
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
  const periodFunds = opening ? assertCents(opening.target + (funded-opening.rawFunding)) : funded;
  return { funded:p.budgetCents ?? funded, spent, left:assertCents(periodFunds-spent) };
}
/** A confirmation is a virtual period boundary, never a bank posting. */
export function planMonthly(d: AlfredData, accountId: string, day: string, month: string):MonthlyRenewal|null {
  assertCivilDate(day);
  const current=monthKeyOf(day);
  if(month!==current && month!==addMonths(current,1)) throw Error('Vérifie le mois à financer.');
  const account=d.accounts.find(a=>a.id===accountId && !a.archivedAt && a.currency==='EUR');
  if(!account || account.openingDate>day)throw Error('Compte indisponible.');
  const events=(d.renewals??[]).filter(e=>e.accountId===accountId);
  if(events.some(e=>e.month===month))return null;
  if(events.some(e=>e.month>month || e.day>=day))throw Error('Une paie a déjà été confirmée à cette date ou pour une période plus récente.');
  const pockets=d.pockets.filter(p=>p.accountId===accountId && !p.archivedAt && p.budgetFrequency==='monthly')
    .map(p=>({id:p.id,target:p.budgetCents??rawFunding(d,p.id,day),rawFunding:rawFunding(d,p.id,day)}));
  if(!pockets.length)throw Error('Aucune pochette mensuelle sur ce compte.');
  return {accountId,month,day,pockets,previousToday:d.transactions.filter(t=>t.accountId===accountId && t.date===day && t.amountCents<0).map(t=>t.id)};
}
