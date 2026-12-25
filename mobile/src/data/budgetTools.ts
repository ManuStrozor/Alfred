import type { AlfredData } from './repositories.ts';
import { reservationView } from './reservation.ts';
import { envelopeFigures } from './monthly.ts';
import { assertCents } from '../domain/money.ts';
import { countBoundaries } from '../domain/calendar.ts';
import { addMonths, monthKeyOf, monthEnd } from '../domain/dates.ts';
import { charges } from './reconciliation.ts';

export type Salary = {accountId:string; monthlyCents:number};
export type Removable = 'account'|'pocket'|'expense'|'plan';
export function validateSalary(d:AlfredData, s:Salary) {
  if(!d.accounts.some(a=>a.id===s.accountId && a.currency==='EUR' && !a.archivedAt))throw Error('Choisis un compte en euros disponible.');
  if(assertCents(s.monthlyCents)<0)throw Error('Le salaire moyen doit être positif ou nul.');
}
export function checkReceiver(d:AlfredData,id:string) {
  if(!d.salary||d.salary.accountId!==id)throw Error('Le compte de paie a changé. Vérifie les réglages.');
}
export function forecastMonths(d:AlfredData,day:string, count:3|6) {
  if(!d.salary)return null;
  validateSalary(d,d.salary);
  const {accountId,monthlyCents}=d.salary, v=reservationView(d,accountId,day);
  const budget=v.pockets.filter(p=>p.budgetFrequency==='monthly').reduce((n,p)=>assertCents(n+envelopeFigures(d,p,day).funded),0);
  const start=(d.renewals??[]).filter(e=>e.accountId===accountId && e.day<=day).reduce((m,e)=>e.month>m?e.month:m,monthKeyOf(day));
  let available=v.unallocatedCents;
  const calendar=v.pockets.filter(p=>p.budgetFrequency==='weekly'||p.budgetFrequency==='yearly');
  const pending=calendar.filter(p=>!p.schedule).map(p=>p.name);
  let previous=day;
  const months=Array.from({length:count},(_,i)=>{
    const month=addMonths(start,i+1), end=monthEnd(month);
    // Start from today, even when payday already financed the next calendar month.
    // Bridge periods are included once, and exposed separately in the first estimate.
    const dated=(after:string,until:string)=>calendar.filter(p=>p.schedule).reduce((n,p)=>
      assertCents(n+assertCents(countBoundaries(p.schedule!,after,until)*envelopeFigures(d,p,day).funded)),0);
    const bridge=i===0?dated(previous,monthEnd(addMonths(month,-1))):0;
    const recurring=dated(previous,end);previous=end;
    available=assertCents(available+assertCents(monthlyCents-budget-recurring));
    return {month,available,recurring,bridge};
  });
  return {pending,start:v.unallocatedCents,real:v.real,reserved:v.totalReservedCents,monthlyCents,budget,months};
}
/** A guard is shared by the SQLite transaction and memory adapter. No cross-account cascade. */
export function checkRemoval(d:AlfredData,kind:Removable,account:string,id:string) {
  const a=d.accounts.find(x=>x.id===account&&!x.archivedAt);
  if(!a)throw Error('Compte introuvable.');
  const live=d.accounts.filter(x=>!x.archivedAt), primary=live.find(x=>x.type==='checking'&&x.pinned)??live.find(x=>x.type==='checking')??live[0];
  const owns=(p:AlfredData['pockets'][number])=>(p.accountId??primary?.id)===account;
  if(kind==='expense'){
    if(!d.transactions.some(t=>t.id===id&&t.accountId===account&&t.source==='manual'&&t.amountCents<0))throw Error('Dépense manuelle introuvable.');
  }else if(kind==='pocket'){
    if(!d.pockets.some(p=>p.id===id&&owns(p)))throw Error('Pochette introuvable sur ce compte.');
    if(d.pockets.some(p=>p.parentId===id))throw Error('Supprime d’abord les sous-pochettes.');
  }else if(kind==='plan'){
    const old=charges(d,account).find(x=>x.f.id===id);
    if(!old)throw Error('Prévision introuvable.');
    if(old.paid)throw Error('Dissocie d’abord le paiement pour le conserver.');
  }else{
    if(account!==id)throw Error('Compte différent.');
    if(d.transactions.some(t=>t.accountId===id)||d.pockets.some(owns)||
      d.recurring.some(f=>[f.accountId,f.fromAccountId,f.toAccountId].includes(id)))throw Error('Supprime d’abord les dépenses, les pochettes et les prévisions de ce compte.');
    if(d.transfers.some(t=>t.toAccountId===id||t.fromAccountId===id)||d.accounts.some(x=>x.savingsRules.some(r=>r.accountId===id||r.overflowAccountId===id)))throw Error('Ce compte est utilisé par un transfert ou une règle d’épargne. Il est conservé.');
  }
}
