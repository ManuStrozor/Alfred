import {commitmentForecastCosts} from './commitments.ts';
import type { AlfredData } from './repositories.ts';
import { reservationView } from './reservation.ts';
import {budgetProjection,type BudgetProjection} from './bankPending.ts';
import { envelopeFigures } from './monthly.ts';
import { assertCents } from '../domain/money.ts';
import { protectedFuture,weeklyDates,annualInstalment,lastPay,nextPay } from './provisions.ts';
import { legacyAvailable } from './monthly.ts';
import { nextBoundary } from '../domain/calendar.ts';
import { addMonths, monthKeyOf, monthEnd,dateInMonth } from '../domain/dates.ts';
import {estimatedPayday,type PaydaySchedule} from './dailyBudget.ts';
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
export function forecastMonths(d:AlfredData,day:string, count:number,schedule?:PaydaySchedule,projection?:BudgetProjection) {
  if(!Number.isInteger(count)||count<1||count>24)throw Error('Choisis entre 1 et 24 mois.');
  if(!d.salary)return null;
  validateSalary(d,d.salary);
  const project=budgetProjection(d,day,projection,schedule),{accountId,monthlyCents}=d.salary, v=reservationView(d,accountId,day,schedule,project);
  const budget=v.pockets.filter(p=>!p.commitment&&p.budgetFrequency==='monthly').reduce((n,p)=>assertCents(n+envelopeFigures(d,p,day,project).funded),0);
  const start=(d.renewals??[]).filter(e=>e.accountId===accountId && e.day<=day&&!e.historicalOnly).reduce((m,e)=>e.month>m?e.month:m,monthKeyOf(day));
  let available=v.unallocatedCents;
  const calendar=v.pockets.filter(p=>!p.commitment&&(p.budgetFrequency==='weekly'||p.budgetFrequency==='yearly'));
  const pending=calendar.filter(p=>!p.schedule).map(p=>p.name);
  let previous=day;
  const endDate=monthEnd(addMonths(start,count)), expected=lastPay(d,accountId,day)?.until;
  const configured=schedule?.accountId===accountId?schedule:undefined;
  const nextEstimated=configured?estimatedPayday(d,accountId,day,configured)?.date:undefined;
  const anchor=configured?.dayOfMonth??Number((expected??day).slice(8));
  let next=expected&&expected>day?expected:nextEstimated??nextPay(day), payMonth=addMonths(start,1);
  const pays:{date:string;period:string;until?:string}[]=[];
  while(next<=endDate){
    // Month labels denote the next financed period; a delayed payday may
    // skip a label. Never credit a pay in a month ending before its date.
    if(monthKeyOf(next)>payMonth)payMonth=monthKeyOf(next);
    const until=dateInMonth(addMonths(monthKeyOf(next),1),anchor);
    pays.push({date:next,period:payMonth,until});
    next=until;payMonth=addMonths(payMonth,1);
  }
  const projected:{day:string;cost:number}[]=[];
  for(const p of calendar.filter(p=>p.schedule)){
    const schedule=p.schedule!,target=envelopeFigures(d,p,day,project).funded;
    if(p.budgetFrequency==='weekly'){
      const already=new Set(weeklyDates(d,p,day));
      // With a confirmed pay cycle, charge each *virtual reservation* when it will be
      // made, including the weeks paid this month but starting in the next month.
      // Before first confirmation use dated occurrences, not an invented pay horizon.
      const through=expected&&pays.length?next:endDate;
      for(let due=nextBoundary(schedule,day);due<=through;due=nextBoundary(schedule,due)){
        if(already.has(due))continue;
        const covering=expected&&due<next?pays.filter(x=>x.date<=due).at(-1):undefined;
        const costDay=covering?covering.date:due;
        if(costDay<=endDate)projected.push({day:costDay,cost:target});
      }
    }else{
      const bag=new Map<string,number>(),first=nextBoundary(schedule,day);
      bag.set(first,Math.min(target,protectedFuture(d,p,day)+legacyAvailable(d,p,day)));
      for(const pay of pays){const due=nextBoundary(schedule,pay.date),saved=bag.get(due)??0;
        const share=Math.min(annualInstalment(target,pay.period),Math.max(0,target-saved));bag.set(due,saved+share);projected.push({day:pay.date,cost:share});}
      for(let due=first;due<=endDate;due=nextBoundary(schedule,due))projected.push({day:due,cost:Math.max(0,target-(bag.get(due)??0))});
    }
  }
  for(const p of v.pockets.filter(p=>p.commitment))projected.push(...commitmentForecastCosts(d,p,day,endDate,pays,project));
  const dated=(after:string,end:string)=>projected.filter(t=>t.day>after&&t.day<=end).reduce((n,t)=>assertCents(n+t.cost),0);
  const goals=v.pockets.filter(p=>p.budgetFrequency==='goal').map(p=>({remaining:Math.max(0,p.targetCents!-Math.max(0,envelopeFigures(d,p,day,project).left)),step:p.paydayFundingCents??0}));
  const months=Array.from({length:count},(_,i)=>{
    const month=addMonths(start,i+1), end=monthEnd(month);
    const bridge=i===0?dated(previous,monthEnd(addMonths(month,-1))):0;
    const recurring=dated(previous,end);previous=end;
    const duePays=pays.filter(pay=>pay.period===month&&pay.date<=end).length;
    const savings=goals.reduce((n,g)=>{const amount=Math.min(g.remaining,assertCents(g.step*duePays));g.remaining-=amount;return assertCents(n+amount);},0);
    available=assertCents(available+assertCents(assertCents((monthlyCents-budget)*duePays)-recurring-savings));
    return {month,available,recurring,bridge,savings};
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
    if(d.transactions.some(t=>t.accountId===id)||d.bankInternalMovements?.some(t=>t.accountId===id)||d.pockets.some(owns)||
      d.recurring.some(f=>[f.accountId,f.fromAccountId,f.toAccountId].includes(id)))throw Error('Supprime d’abord les dépenses, les pochettes et les prévisions de ce compte.');
    if(d.transfers.some(t=>t.toAccountId===id||t.fromAccountId===id)||d.accounts.some(x=>x.id!==id&&x.savingsRules.some(r=>r.accountId===id||r.overflowAccountId===id)))throw Error('Ce compte est utilisé par un transfert ou une règle d’épargne. Il est conservé.');
  }
}
