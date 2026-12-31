import type {AlfredData} from './repositories.ts';
import type {Pocket} from '../domain/types.ts';
import {addDays,addMonths,dateInMonth,monthKeyOf,monthStart} from '../domain/dates.ts';
import {assertCents} from '../domain/money.ts';
import {nextBoundary} from '../domain/calendar.ts';
import {annualInstalment,protectedFuture,weeklyDates} from './provisions.ts';
import {envelopeFigures,legacyAvailable} from './monthly.ts';
import {commitmentActive,commitmentForecastCosts,historicalPocket} from './commitments.ts';
import {budgetPeriod,type PaydaySchedule} from './dailyBudget.ts';
import type {BudgetProjection} from './bankPending.ts';

export type ForecastCycle={month:string;from:string;end:string;day:string;current:boolean;estimated:boolean};
/** Start with the shared real/estimated cycle in progress, then walk actual
 * prospective pay boundaries (civil calendar if no reliable payday reference).
 * A delayed next pay extends the current cycle; never invent an intervening
 * payday or assign a payment to a month which ends before its date. */
export function forecastCycles(data:AlfredData,day:string,count:number,schedule?:PaydaySchedule,projection?:BudgetProjection):ForecastCycle[]{
 if(!Number.isInteger(count)||count<1||count>24)throw Error('Horizon 1–24 cycles.');
 const current=budgetPeriod(data,day,schedule,0,projection);
 const cycles:ForecastCycle[]=[{month:current.month,from:current.from,end:current.end,day:addDays(current.end,-1),current:true,estimated:current.estimated}];
 const configured=schedule?.accountId===data.salary?.accountId?schedule:undefined;
 const anchor=configured?.dayOfMonth??Number(current.end.slice(8));
 for(let i=1;i<count;i++){
  const prior=cycles[i-1]!,from=prior.end,end=current.calendar?monthStart(addMonths(monthKeyOf(from),1)):dateInMonth(addMonths(monthKeyOf(from),1),anchor);
  const label=addMonths(prior.month,1),month=monthKeyOf(from)>label?monthKeyOf(from):label;
  cycles.push({month,from,end,day:addDays(end,-1),current:false,estimated:true});
 }
 return cycles;
}
/** New funding, never the existing free balance. The only inter-cycle state
 * is dedicated annual/goal provision already made, to avoid charging it twice.
 * A release of prior funding is not fresh income in the independent estimate. */
export function cyclePocketCosts(data:AlfredData,day:string,pockets:Pocket[],cycles:ForecastCycle[],salaryAccount:boolean,projection:BudgetProjection){
 const future=cycles.slice(1),costs=future.map(()=>0),missingDates:string[]=[];
 if(!future.length)return {costs,missingDates};
 const plus=(i:number,n:number)=>{costs[i]=assertCents(costs[i]!+n);};
 const pays=future.map(c=>({date:c.from,until:c.end,period:c.month}));
 const lastDay=future.at(-1)!.day;
 for(const original of pockets){
  if(original.commitment&&commitmentActive(original,day)){
   // The existing dated commitment projection knows prior settled debits,
   // rate changes, end date and prior annual credits. Ignore negative costs
   // (release of old dedicated money) for the noncumulative comparison.
   for(const event of commitmentForecastCosts(data,original,day,lastDay,pays,projection)){
    if(event.cost<=0)continue;
    const i=future.findIndex(c=>event.day>=c.from&&event.day<c.end);
    if(i>=0)plus(i,event.cost);
   }
   continue;
  }
  const p=original.commitment?historicalPocket(original):original;
  const figures=envelopeFigures(data,p,day,projection),target=p.budgetCents??figures.funded;
  if(p.budgetFrequency==='monthly'){for(let i=0;i<future.length;i++)plus(i,target);continue;}
  if(p.budgetFrequency==='goal'){
   if(!salaryAccount)continue;
   let remaining=Math.max(0,(p.targetCents??0)-Math.max(0,figures.left));
   for(let i=0;i<future.length;i++){const share=Math.min(remaining,p.paydayFundingCents??0);remaining-=share;plus(i,share);}
   continue;
  }
  if(p.budgetFrequency!=='weekly'&&p.budgetFrequency!=='yearly')continue;
  if(!p.schedule){missingDates.push(p.name);continue;}
  const schedule=p.schedule;
  if(p.budgetFrequency==='weekly'){
   const reserved=new Set(weeklyDates(data,p,day,projection));
   for(let i=0;i<future.length;i++){
    const cycle=future[i]!;let weeks=0;
    for(let due=nextBoundary(schedule,addDays(cycle.from,-1));due<cycle.end;due=nextBoundary(schedule,due))if(!reserved.has(due))weeks++;
    plus(i,assertCents(target*weeks));
   }
   continue;
  }
  // Old annual pockets keep their own dated credits and historical reserve.
  // Fund the next anniversary only; a top-up at its actual cycle is net of
  // all earlier contributions, then the next anniversary starts a new bag.
  const first=nextBoundary(schedule,day),bag=new Map<string,number>([[first,Math.min(target,protectedFuture(data,p,day,projection)+legacyAvailable(data,p,day))]]);
  for(let i=0;i<future.length;i++){
   const cycle=future[i]!;
   // Calendar renewal happens at midnight, before the next payroll. A due on
   // the opening payday consumes the prior year's provision AND leaves this
   // payday's normal instalment earmarked for the following annual deadline.
   let due=nextBoundary(schedule,addDays(cycle.from,-1));
   if(due===cycle.from){
    const shortfall=Math.max(0,target-(bag.get(due)??0));plus(i,shortfall);
    bag.set(due,target);due=nextBoundary(schedule,cycle.from);
   }
   const saved=bag.get(due)??0,room=Math.max(0,target-saved);
   const contribution=due<cycle.end?room:Math.min(room,annualInstalment(target,cycle.month));
   bag.set(due,assertCents(saved+contribution));plus(i,contribution);
  }
 }
 return {costs,missingDates};
}
