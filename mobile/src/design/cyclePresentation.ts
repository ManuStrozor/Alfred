import type {AlfredData} from '../data/repositories.ts';
import {budgetPeriod,type PaydaySchedule} from '../data/dailyBudget.ts';
import {pendingPreviousIds,type BudgetProjection} from '../data/bankPending.ts';
import {isSavingsAccount} from '../data/reservation.ts';
import {addMonths} from '../domain/dates.ts';

type Period=ReturnType<typeof budgetPeriod>;
export type CyclePage={id:string;period:Period;current:boolean};
export type CyclePages={accountId:string|null;pages:CyclePage[];currentId:string|null;message:string};
/** Read-only cycle navigation. Current dates use the existing budget period;
 * earlier pages require a recorded salary renewal/association with real dates.
 * Never extrapolate empty months from the present-day salary schedule. */
export function cyclePages(data:AlfredData,day:string,schedule:PaydaySchedule|undefined,projection:BudgetProjection):CyclePages{
 const id=data.salary?.accountId,account=data.accounts.find(a=>a.id===id&&!a.archivedAt&&a.currency==='EUR'&&!a.excludedFromBudget&&!isSavingsAccount(a));
 if(!account)return {accountId:null,pages:[],currentId:null,message:'Configure un compte de paie pour consulter les cycles.'};
 if(projection.unavailableAccountIds.has(account.id))return {accountId:account.id,pages:[],currentId:null,message:'Le compte de paie est indisponible à la date actuelle.'};
 const current=budgetPeriod(data,day,schedule,0,projection);
 if(current.calendar)return {accountId:account.id,pages:[],currentId:null,message:'Confirme une paie ou configure sa date pour consulter le cycle.'};
 const events=(data.renewals??[]).filter(e=>e.accountId===account.id).map(e=>({e,from:e.historicalCreditDay??e.day,end:e.historicalUntil??e.until})).filter(x=>x.from<=day&&/^\d{4}-\d{2}$/.test(x.e.month));
 const records=events.filter(x=>x.from<current.from&&x.e.month!==current.month&&(!x.end||x.end>x.from)).sort((a,b)=>a.from.localeCompare(b.from));
 // One page per recorded cycle month, preferring the latest corrected boundary.
 const unique=[...new Map(records.map(x=>[x.e.month,x])).values()].sort((a,b)=>a.from.localeCompare(b.from));
 const closing=(from:string)=>events.find(x=>x.from===from);
 const priorIds=(record:typeof events[number])=>new Set([...(record.e.historicalPreviousToday??record.e.previousToday),...pendingPreviousIds(data,account.id,record.from,record.e.month,projection)]);
 const pages:CyclePage[]=[];
 for(let i=0;i<unique.length;i++){
  const r=unique[i]!,next=unique[i+1],boundary=next?.from??current.from,nextMonth=next?.e.month??current.month;
  // Actual adjacent paydays supersede the old forecast of the next payday.
  // Across unrecorded months, retain the recorded end instead of filling the gap.
  const end=addMonths(r.e.month,1)===nextMonth?boundary:r.end?(r.end<boundary?r.end:boundary):null;
  if(!end||end<=r.from)continue;
  const ending=closing(end);
  pages.push({id:r.e.month,period:{from:r.from,end,month:r.e.month,estimated:false,calendar:false,previousIds:priorIds(r),closingIds:ending?priorIds(ending):new Set<string>()},current:false});
 }
 const currentId=current.month;
 pages.push({id:currentId,period:current,current:true});
 return {accountId:account.id,pages,currentId,message:''};
}
