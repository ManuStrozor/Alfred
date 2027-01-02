import type {Pocket} from '../domain/types.ts';
import {assertCents} from '../domain/money.ts';
import {commitmentActive,commitmentCycle,commitmentReferenceCost,historicalPocket} from './commitments.ts';
import {lastPay} from './provisions.ts';
import {rawFunding} from './monthly.ts';
import {accountRhythm,adjustedRhythmRatio,rhythmRate,type accountDailyBudget,type BudgetPrefs,type BudgetRhythm} from './dailyBudget.ts';
import type {AlfredData} from './repositories.ts';
import type {reservationView} from './reservation.ts';
import type {BudgetProjection} from './bankPending.ts';
type AccountMetrics=ReturnType<typeof accountDailyBudget>;
type Reservation=ReturnType<typeof reservationView>;
export type RhythmScope={pocketId:string|null;name?:string;remaining:number;days:number|null;margin:number|null;ratio:number|null;initialPace:number|null};

/** Persisted IDs can outlive deleted/archived/reassigned pockets. Only the
 * actual reservation's active membership can authorize a reading or choice. */
export function rhythmPocketId(prefs:BudgetPrefs,accountId:string,pockets:readonly Pocket[]){
 const id=Object.hasOwn(prefs.accountRhythmPockets??{},accountId)?prefs.accountRhythmPockets![accountId]:undefined;
 return id&&pockets.some(p=>p.id===id&&!p.archivedAt)?id:null;
}

/** Never compare a weekly remainder to a monthly target, or treat a long-term
 * target/savings provision as a spendable monthly starting balance. A monthly
 * pocket with a verifiable cycle-opening budget has a reference; an actual
 * non-yearly dated commitment may have a reference when its horizon matches.
 * If a source lacks that proof, the rate remains visible but neutral. */
function pocketCycleReference(data:AlfredData,p:Pocket,day:string,v:AccountMetrics,projection?:BudgetProjection):number|null{
 if(v.cycleStart===null||v.cycleEnd===null||!v.cycleDays)return null;
 const start=v.cycleStart;
 if(p.commitment&&commitmentActive(p,day)){
  if(p.commitment.frequency==='yearly'||(p.commitment.since??p.commitment.rates[0]!.from)>start)return null;
  const cycle=commitmentCycle(data,p,day,projection);
  if(cycle.start!==start||cycle.end!==v.cycleEnd)return null;
  return commitmentReferenceCost(data,p,start,v.cycleEnd,day,projection);
 }
 if(p.commitment)p=historicalPocket(p);
 if(p.budgetFrequency!=='monthly')return null;
 // Match monthly.ts's real opening. A later calendar/pocket reset supersedes
 // an old payday; no reference from a different horizon is inferred.
 const event=(data.renewals??[]).filter(e=>e.day<=day&&e.pockets.some(x=>x.id===p.id)).sort((a,b)=>b.month.localeCompare(a.month))[0];
 const calendar=(data.calendarOpenings??[]).filter(e=>e.pocketId===p.id&&e.day<=day).sort((a,b)=>b.day.localeCompare(a.day))[0];
 const opening=calendar&&(!event||calendar.day>event.day)?calendar:event?.pockets.find(x=>x.id===p.id);
 const openingDay=calendar&&opening===calendar?calendar.day:event?.day;
 if(opening)return openingDay===start?opening.target:null;
 const pay=lastPay(data,p.accountId,day);
 // A late/new pocket with a first allocation on the cycle opening day may
 // have no provisioning snapshot; actual recorded funding is sufficient.
 const allocations=data.allocations.filter(a=>a.pocketId===p.id&&a.date<=day);
 if(allocations.some(a=>a.date<start)||!allocations.some(a=>a.date===start&&a.amountCents>0)||pay?.until&&pay.day!==start)return null;
 return rawFunding(data,p.id,start);
}

/** Scope is for the indicator only. Do not write to accountDailyBudget or
 * reuse it as an account/cycle total in a widget, estimator or MCP snapshot. */
export function rhythmScope(data:AlfredData,view:Reservation,day:string,v:AccountMetrics,pocketId:string|null,projection?:BudgetProjection):RhythmScope{
 const p=pocketId?view.pockets.find(p=>p.id===pocketId&&!p.archivedAt):undefined;
 const balance=p?view.balances.find(b=>b.pocketId===p.id):undefined;
 if(!p||!balance)return {pocketId:null,remaining:v.available,days:v.days,margin:v.margin,ratio:v.weather?.ratio??null,initialPace:v.initialPace};
 const remaining=assertCents(balance.balanceCents);
 const margin=v.days?Math.floor(remaining/v.days):null,reference=pocketCycleReference(data,p,day,v,projection);
 const initialPace=reference!==null&&reference>0&&v.cycleDays?reference/v.cycleDays:null;
 return {pocketId:p.id,name:p.name,remaining,days:v.days,margin,ratio:adjustedRhythmRatio(remaining,v.days,initialPace,0),initialPace};
}

export function scopeRhythmRate(scope:RhythmScope,unit:BudgetRhythm){
 return scope.margin===null?null:rhythmRate(unit==='week'&&scope.days?scope.remaining/scope.days:scope.margin,unit);
}
export function displayedRhythmScope(data:AlfredData,accountId:string,view:Reservation,day:string,v:AccountMetrics,prefs:BudgetPrefs,projection?:BudgetProjection){
 const scope=rhythmScope(data,view,day,v,rhythmPocketId(prefs,accountId,view.pockets),projection);
 return {scope,unit:accountRhythm(prefs,accountId)};
}
