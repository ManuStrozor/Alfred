import {budgetProjection,type BudgetProjection} from './bankPending.ts';
import {commitmentActive,historicalPocket,commitmentProtected,commitmentAnnualOutlook,commitmentCycle,commitmentOccurrences} from './commitments.ts';
import type { AlfredData } from './repositories.ts';
import type { Pocket } from '../domain/types.ts';
import { addDays,addMonths,dateInMonth,monthKeyOf } from '../domain/dates.ts';
import { nextBoundary } from '../domain/calendar.ts';
import { assertCents } from '../domain/money.ts';

export const nextPay=(day:string)=>dateInMonth(addMonths(monthKeyOf(day),1),Number(day.slice(8)));
export function lastPay(d:AlfredData,account:string|undefined,day:string) {
  return (d.renewals??[]).filter(e=>e.accountId===account&&e.day<=day&&!e.historicalOnly).sort((a,b)=>b.day.localeCompare(a.day))[0];
}
// Weekly reserve is a view of one confirmed horizon, not a series of ledger movements.
// Key = (pocket, civil renewal date). Editing the rule or amount replaces the projection.
export function weeklyDates(d:AlfredData,p:Pocket,day:string,projection?:BudgetProjection):string[] {
  if(p.commitment){if(commitmentActive(p,day)){if(p.commitment.frequency!=='weekly')return [];return commitmentOccurrences(p.commitment,addDays(day,1),addDays(commitmentCycle(d,p,day,projection).end,-1)).map(x=>x.date);}p=historicalPocket(p);}
  const pay=lastPay(d,p.accountId,day);
  const end=!pay||((pay.provisionedOn??pay.day)>day)?undefined:pay.until;
  if(!end||p.budgetFrequency!=='weekly'||!p.schedule)return [];
  const dates:string[]=[]; for(let at=nextBoundary(p.schedule,day);at<end;at=nextBoundary(p.schedule,at))dates.push(at);
  return dates;
}
export function annualInstalment(target:number,period:string) {
  const index=Number(period.slice(5,7))-1;
  return Math.floor(target/12)+(index<target%12?1:0);
}
export function annualCredits(d:AlfredData,p:Pocket,day:string,due:string) {
  return (d.renewals??[]).filter(e=>e.accountId===p.accountId&&(e.provisionedOn??e.day)<=day)
    .reduce((n,e)=>assertCents(n+(e.annual??[]).filter(c=>c.id===p.id&&c.due===due).reduce((s,c)=>s+c.amount,0)),0);
}
export function protectedFuture(d:AlfredData,p:Pocket,day:string,projection?:BudgetProjection) {
  if(p.commitment){if(commitmentActive(p,day))return commitmentProtected(d,p,day,projection);p=historicalPocket(p);}
  if(!p.schedule)return 0;
  if(p.budgetFrequency==='weekly')return assertCents(weeklyDates(d,p,day,projection).length*(p.budgetCents??0));
  if(p.budgetFrequency==='yearly')return annualCredits(d,p,day,nextBoundary(p.schedule,day));
  return 0;
}
export function annualOutlook(d:AlfredData,p:Pocket,day:string,legacy:number,projectedPay?:string,configuredDay?:number,projection?:BudgetProjection) {
  if(p.commitment){if(commitmentActive(p,day))return commitmentAnnualOutlook(d,p,day,projectedPay,configuredDay,projection??budgetProjection(d,day,undefined,d.salary&&configuredDay?{accountId:d.salary.accountId,dayOfMonth:configuredDay}:undefined));p=historicalPocket(p);}
  if(!p.schedule)return null;
  const target=p.budgetCents??0,due=nextBoundary(p.schedule,day),saved=annualCredits(d,p,day,due);
  const event=lastPay(d,p.accountId,day);
  let at=event?.until&&event.until>day?event.until:projectedPay, projected=Math.min(target,saved+legacy);
  // Only an estimate: assume confirmation on the expected payday, then the same day each month.
  if(at&&at>day){const anchor=configuredDay??Number(at.slice(8));let m=event?.until&&event.until>day?event.month:monthKeyOf(day);
    while(at<due){m=addMonths(m,1);projected=Math.min(target,projected+annualInstalment(target,m));at=dateInMonth(addMonths(monthKeyOf(at),1),anchor);}
  }
  return {due,saved,monthly:annualInstalment(target,monthKeyOf(day)),reserved:saved+Math.max(0,legacy),shortfall:Math.max(0,target-projected)};
}
/** A newly created annual envelope joins the already-confirmed current pay
 * horizon at most once. Never invent a past pay or provision retroactively. */
export function fundNewAnnual(d:AlfredData,p:Pocket,day:string){
 if(p.commitment||p.budgetFrequency!=='yearly'||!p.schedule)return null;
 const pay=lastPay(d,p.accountId,day);if(!pay?.until||pay.until<=day||pay.annual?.some(c=>c.id===p.id))return null;
 const target=p.budgetCents??0,due=nextBoundary(p.schedule,day);
 return {...pay,annual:[...(pay.annual??[]),{id:p.id,due,amount:annualInstalment(target,pay.month)}]};
}
// Retarget only still-locked annual money when the user changes the anniversary.
export function retimeAnnual(d:AlfredData,old:Pocket,p:Pocket,day:string) {
  if(old.commitment||p.commitment||old.budgetFrequency!=='yearly'||!old.schedule)return [];
  const previous=nextBoundary(old.schedule,day),next=p.budgetFrequency==='yearly'&&p.schedule?nextBoundary(p.schedule,day):null;
  let room=p.budgetCents??0;
  return (d.renewals??[]).filter(e=>e.accountId===old.accountId&&e.annual?.some(c=>c.id===p.id&&c.due===previous))
    .sort((a,b)=>a.day.localeCompare(b.day)).flatMap(e=>{
      let changed=false;
      const annual=(e.annual??[]).flatMap(c=>{
        if(c.id!==p.id||c.due!==previous)return [c];
        if(!next){changed=true;return [];}
        const amount=Math.min(room,c.amount);room-=amount;
        if(c.due!==next||c.amount!==amount)changed=true;
        return [{...c,due:next,amount}];
      });
      return changed?[{...e,annual}]:[];
    });
}
export const preceding=(day:string)=>addDays(day,-1);
