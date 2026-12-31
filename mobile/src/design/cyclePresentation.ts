import type {AlfredData} from '../data/repositories.ts';
import {budgetPeriod,budgetMonthLabel,type PaydaySchedule} from '../data/dailyBudget.ts';
import {pendingPreviousIds,type BudgetProjection} from '../data/bankPending.ts';
import {isSavingsAccount} from '../data/reservation.ts';
import {addMonths} from '../domain/dates.ts';

type Period=ReturnType<typeof budgetPeriod>;
export type CyclePage={id:string;period:Period;current:boolean;note?:string};
export type CyclePages={accountId:string|null;pages:CyclePage[];currentId:string|null;message:string};
/** Read-only cycle navigation. Current dates use the existing budget period;
 * earlier pages require a recorded salary renewal/association with real dates.
 * Never extrapolate empty months from the present-day salary schedule. */
export function cyclePages(data:AlfredData,day:string,schedule:PaydaySchedule|undefined,projection:BudgetProjection):CyclePages{
 const id=data.salary?.accountId,account=data.accounts.find(a=>a.id===id&&!a.archivedAt&&a.currency==='EUR'&&!a.excludedFromBudget&&!isSavingsAccount(a));
 if(!account)return {accountId:null,pages:[],currentId:null,message:'Configure un compte de paie pour consulter les cycles.'};
 if(projection.unavailableAccountIds.has(account.id))return {accountId:account.id,pages:[],currentId:null,message:'Le compte de paie est indisponible à la date actuelle.'};
 let current=budgetPeriod(data,day,schedule,0,projection);
 if(current.calendar)return {accountId:account.id,pages:[],currentId:null,message:'Confirme une paie ou configure sa date pour consulter le cycle.'};
 const events=(data.renewals??[]).filter(e=>e.accountId===account.id).map(e=>({e,from:e.historicalCreditDay??e.day,end:e.historicalUntil??e.until})).filter(x=>x.from<=day&&/^\d{4}-\d{2}$/.test(x.e.month));
 const records=events.filter(x=>x.e.month<current.month&&(current.estimated||x.from<current.from)&&(!x.end||x.end>x.from)).sort((a,b)=>a.from.localeCompare(b.from));
 // One page per recorded cycle month, preferring the latest corrected boundary.
 const unique=[...new Map(records.map(x=>[x.e.month,x])).values()].sort((a,b)=>a.from.localeCompare(b.from));
 const closing=(from:string)=>events.find(x=>x.from===from);
 const priorIds=(record:typeof events[number])=>new Set([...(record.e.historicalPreviousToday??record.e.previousToday),...pendingPreviousIds(data,account.id,record.from,record.e.month,projection)]);
 const pages:CyclePage[]=[];
 for(let i=0;i<unique.length;i++){
  const r=unique[i]!,next=unique[i+1];
  // Only an actual recorded subsequent payday may replace the historical end.
  // Never extend a confirmed historical period to today's estimated date.
  const boundary=next?.from??(!current.estimated?current.from:null),nextMonth=next?.e.month??current.month;
  const adjacent=boundary!==null&&addMonths(r.e.month,1)===nextMonth;
  const end=adjacent?boundary:r.end?(boundary!==null&&r.end>boundary?boundary:r.end):null;
  if(!end||end<=r.from)continue;
  if(current.estimated&&end>day)return {accountId:account.id,pages:[],currentId:null,message:'Une borne de paie historique est incompatible avec le cycle estimé. Vérifie les dates de paie.'};
  const ending=closing(end);
  pages.push({id:r.e.month,period:{from:r.from,end,month:r.e.month,estimated:false,calendar:false,previousIds:priorIds(r),closingIds:ending?priorIds(ending):new Set<string>()},current:false});
 }
 let note:string|undefined;
 const lastEnd=pages.at(-1)?.period.end;
 if(current.estimated&&lastEnd){
  if(lastEnd>current.from){
   if(lastEnd>=current.end||lastEnd>day)return {accountId:account.id,pages:[],currentId:null,message:'Une borne de paie historique est incompatible avec le cycle estimé. Vérifie les dates de paie.'};
   const ending=closing(lastEnd);
   current={...current,from:lastEnd,previousIds:ending?priorIds(ending):new Set<string>()};
   note='Le début estimé tient compte de la dernière borne historique connue.';
  }else if(lastEnd<current.from)note='Les jours entre la dernière borne historique et le cycle estimé ne sont pas inclus.';
  else{
   // Use exactly the same closing markers in the previous and current
   // period even when the current horizon is estimated.
   const ending=closing(lastEnd);
   if(ending)current={...current,previousIds:new Set([...current.previousIds,...priorIds(ending)])};
  }
 }
 const currentId=current.month;
 pages.push({id:currentId,period:current,current:true,note});
 return {accountId:account.id,pages,currentId,message:''};
}

/** The Budget card label is a cycle date, independent of visible account pages. */
export function budgetHeaderMonth(data:AlfredData,day:string,schedule:PaydaySchedule|undefined,projection:BudgetProjection){
 return budgetMonthLabel(budgetPeriod(data,day,schedule,0,projection).month+'-01',null);
}
