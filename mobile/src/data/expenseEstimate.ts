import type {AlfredData} from './repositories.ts';
import type {Transaction} from '../domain/types.ts';
import {assertCents} from '../domain/money.ts';
import {assertCivilDate} from '../domain/dates.ts';
import {reservationView,isSavingsAccount} from './reservation.ts';
import {envelopeFigures} from './monthly.ts';
import {budgetProjection,type BudgetProjection} from './bankPending.ts';
import {protectedFuture} from './provisions.ts';

/** Immediate hypothetical expense: actual balances and virtual pocket reserves
 * are evaluated separately. No writes, no bank calls, no fictitious copies.
 * In particular an authoritative available-bank snapshot is never debited twice. */
import {accountDailyBudget,adjustedRhythmRatio,type PaydaySchedule,type BudgetRule} from './dailyBudget.ts';
import {weatherForRatio,type WeatherThresholds} from '../domain/budget.ts';
export function estimatePurchase(data:AlfredData,accountId:string,pocketId:string|null,amount:number,day:string,schedule?:PaydaySchedule,thresholds?:WeatherThresholds,operationRules:Record<string,BudgetRule>={},projection?:BudgetProjection){
 assertCivilDate(day);assertCents(amount);if(amount<=0)throw Error('Indique un montant positif.');
 const view=budgetProjection(data,day,projection,schedule);
 const before=reservationView(data,accountId,day,schedule,view);
 const account=data.accounts.find(a=>a.id===accountId)!;
 if(isSavingsAccount(account))throw Error('Choisis un compte du budget, hors épargne.');
 if(day<account.openingDate)throw Error('Ce compte n’est pas encore ouvert à cette date.');
 const pocket=pocketId?before.pockets.find(p=>p.id===pocketId):undefined;
 if(pocketId&&!pocket)throw Error('Pochette indisponible sur ce compte.');
 const beforePocket=pocket?envelopeFigures(data,pocket,day,view).left:null;
 // Same cap as recording a genuine expense against an objective.
 const assignment=pocket?.budgetFrequency==='goal'?Math.min(amount,Math.max(0,beforePocket??0)):amount;
 let id='expense-preview';const used=new Set([...data.transactions,...(data.bankInternalMovements??[])].map(t=>t.id));
 for(const e of data.renewals??[])for(const v of e.previousToday)used.add(v);
 while(used.has(id))id+='-x';
 const simulated:Transaction={id,accountId,label:'Simulation de dépense',date:day,amountCents:-amount,status:'booked',source:'manual',pocketAssignments:pocket&&assignment>0?[{pocketId:pocket.id,amountCents:assignment}]:[]};
 const scenario:AlfredData={...data,transactions:[...data.transactions,simulated]};
 const provisional=reservationView(scenario,accountId,day,schedule,view);
 const realAfter=assertCents(before.real-amount);
 const reservedAfter=provisional.totalReservedCents;
 const availableAfter=assertCents(before.effectiveReal-amount-reservedAfter);
 const pocketAfter=pocket?envelopeFigures(scenario,pocket,day,view).left:null;
 const current=accountDailyBudget(data,accountId,day,0,schedule,thresholds,operationRules,view),remainingDays=current.days;
 const daily=remainingDays?{days:remainingDays,payday:current.payday,before:Math.floor(before.unallocatedCents/remainingDays),after:Math.floor(availableAfter/remainingDays)}:null;
 const afterWeather=daily?weatherForRatio(adjustedRhythmRatio(availableAfter,daily.days,current.initialPace,current.savingsAdjustment),daily.after,thresholds):null;
 const tomorrowWeather=daily&&daily.days>1?weatherForRatio(adjustedRhythmRatio(availableAfter,daily.days-1,current.initialPace,current.savingsAdjustment),Math.floor(availableAfter/(daily.days-1)),thresholds):null;
 return {
  before:{real:before.real,reserved:before.totalReservedCents,available:before.unallocatedCents},
  after:{real:realAfter,reserved:reservedAfter,available:availableAfter},
  pocket:pocket?{id:pocket.id,name:pocket.name,before:beforePocket!,after:pocketAfter!,protected:protectedFuture(data,pocket,day,view),overflow:Math.max(0,amount-Math.max(0,beforePocket??0))}:null,
  daily,initialPace:current.initialPace,cycleKind:current.cycleKind,beforeWeather:current.weather,afterWeather,tomorrowWeather
 };
}
