import type {Account,Pocket,RecurringForecast,ForecastOccurrence} from '../domain/types.ts';
import {addDays,monthEnd,monthKeyOf,isCivilDate} from '../domain/dates.ts';
import {nextBoundary,validRule} from '../domain/calendar.ts';
import {commitmentOccurrences} from '../domain/commitments.ts';
import {assertCents} from '../domain/money.ts';
import {generateOccurrences} from '../domain/forecast.ts';
import type {AlfredData} from '../data/repositories.ts';
import {extras} from '../data/parity.ts';
import {charges} from '../data/reconciliation.ts';
import {budgetTransactions,type BudgetProjection} from '../data/bankPending.ts';
import {civilMonthGrid,validMonth} from './dateSelectors.ts';

export type CalendarAccount={account:Pick<Account,'id'|'name'|'openingDate'>;view:{pockets:readonly Pocket[]}};
export type PocketDue={kind:'pocket';id:string;date:string;amountCents:number;accountId:string;accountName:string;pocket:Pocket;frequency:'weekly'|'monthly'|'yearly'};

export const validCalendarMonth=(month:string)=>validMonth(month)&&month>='1900-01'&&month<='2199-12';
/** Read-only display of configured occurrences, not a balance, a settlement
 * status or historical ledger. Dated legacy rules use their known activation;
 * undated pockets and goals cannot manufacture calendar events. */
export function calendarDues(rows:readonly CalendarAccount[],month:string):PocketDue[]{
 if(!validCalendarMonth(month))return [];
 const first=month+'-01',last=monthEnd(month),out:PocketDue[]=[];
 for(const {account,view} of rows){
  const from=account.openingDate>first?account.openingDate:first;
  if(from>last)continue;
  for(const pocket of view.pockets){
   if(pocket.archivedAt||pocket.budgetFrequency==='goal')continue;
   const add=(date:string,amountCents:number,frequency:PocketDue['frequency'])=>{out.push({kind:'pocket',id:JSON.stringify([account.id,pocket.id,date]),date,amountCents,accountId:account.id,accountName:account.name,pocket,frequency});};
   const c=pocket.commitment;
   const legacy=c?c.legacy:pocket;
   const since=c?(c.since??c.rates[0]!.from):undefined;
   // An older rule is only known before activation, not concurrently with
   // the dated commitment. No monthly date can be inferred from its budget.
   const legacyEnd=since&&since<=last?addDays(since,-1):last;
   if(legacy?.schedule&&legacy.budgetFrequency&&validRule(legacy.schedule.rule,legacy.budgetFrequency)&&Number.isSafeInteger(legacy.budgetCents)&&legacy.budgetCents!>=0&&from<=legacyEnd){
    for(let due=nextBoundary(legacy.schedule,addDays(from,-1));due<=legacyEnd;due=nextBoundary(legacy.schedule,due)){
     add(due,legacy.budgetCents!,legacy.budgetFrequency as 'weekly'|'yearly');
    }
   }
   if(c){const start=since&&since>from?since:from;for(const due of commitmentOccurrences(c,start,last))add(due.date,due.amountCents,c.frequency);}
  }
 }
 return out.sort((a,b)=>a.date.localeCompare(b.date)||a.pocket.name.localeCompare(b.pocket.name,'fr')||a.accountName.localeCompare(b.accountName,'fr')||a.id.localeCompare(b.id));
}
export type ForecastDue={kind:'forecast';id:string;date:string;amountCents:number;accountId:string;accountName:string;plan:RecurringForecast;occurrence:ForecastOccurrence;legacy:boolean;settled:boolean};
export type CalendarDue=PocketDue|ForecastDue;
const dueName=(d:CalendarDue)=>d.kind==='pocket'?d.pocket.name:d.plan.label;

/** Same explicit, off-pocket plans as the Prévisions screen. A linked
 * occurrence is shown once on its configured date, not as a second debit.
 * Historical legacy dated charges remain visible; no automatic salary,
 * transfer, or pocket-linked recurring entry is manufactured here. */
export function calendarForecastDues(rows:readonly CalendarAccount[],data:AlfredData,month:string,day:string,projection?:BudgetProjection):ForecastDue[]{
 if(!validCalendarMonth(month))return [];
 const first=month+'-01',last=monthEnd(month),out:ForecastDue[]=[];
 const accounts=new Map(rows.map(r=>[r.account.id,r.account]));
 const history=new Set(data.bankHistoryOnlyIds??[]);
 const matched=new Set(budgetTransactions(data,day,projection).filter(t=>t.status==='booked'&&t.date<=day&&!history.has(t.id)).map(t=>t.forecastOccurrenceId));
 const plans=[...extras(data).map(plan=>({plan,legacy:false})),...rows.flatMap(r=>charges(data,r.account.id).filter(x=>!x.f.pocketId).map(x=>({plan:x.f,legacy:true})))];
 for(const {plan,legacy} of plans){
  const account=plan.accountId?accounts.get(plan.accountId):undefined;
  if(!account||plan.pocketId||plan.kind==='transfer')continue;
  const from=account.openingDate>first?account.openingDate:first;
  if(from>last)continue;
  for(const occurrence of generateOccurrences(plan,from,last)){
   out.push({kind:'forecast',id:JSON.stringify(['forecast',account.id,occurrence.id]),date:occurrence.date,amountCents:occurrence.amountCents,accountId:account.id,accountName:account.name,plan,occurrence,legacy,settled:matched.has(occurrence.id)});
  }
 }
 return out;
}
export function calendarEntries(pocketRows:readonly CalendarAccount[],forecastRows:readonly CalendarAccount[],data:AlfredData,month:string,day:string,projection?:BudgetProjection):CalendarDue[]{
 return [...calendarDues(pocketRows,month),...calendarForecastDues(forecastRows,data,month,day,projection)]
  .sort((a,b)=>a.date.localeCompare(b.date)||dueName(a).localeCompare(dueName(b),'fr')||a.accountName.localeCompare(b.accountName,'fr')||a.id.localeCompare(b.id));
}
export function duesByDate<T extends CalendarDue>(dues:readonly T[]){
 const days=new Map<string,T[]>();for(const due of dues){const list=days.get(due.date);if(list)list.push(due);else days.set(due.date,[due]);}return days;
}
export function calendarGrid(month:string){
 if(!validCalendarMonth(month))return [];
 const cells=civilMonthGrid(month),firstIndex=cells.findIndex(Boolean);
 return cells.map((date,i)=>({date:date??addDays(month+'-01',i-firstIndex),inMonth:date!==null}));
}
export function defaultCalendarDate(month:string,day:string,dues:readonly CalendarDue[]){
 if(!validCalendarMonth(month))return '';
 if(isCivilDate(day)&&monthKeyOf(day)===month)return day;
 return dues.find(d=>monthKeyOf(d.date)===month)?.date??month+'-01';
}
export const dueTotal=(dues:readonly PocketDue[])=>dues.reduce((sum,d)=>assertCents(sum+d.amountCents),0);

/** Explicit signed inflows/outflows, never netted. Pockets retain their
 * positive due amount; forecast occurrences use their own signed amount. */
export function calendarTotals(dues:readonly CalendarDue[]){
 let income=0,expense=0,hasForecast=false,hasIncome=false,hasExpense=false;
 for(const d of dues){
  if(d.kind==='forecast'){hasForecast=true;if(d.plan.kind==='income'){hasIncome=true;income=assertCents(income+d.amountCents);continue;}}
  hasExpense=true;expense=assertCents(expense+Math.abs(d.amountCents));
 }
 return {income,expense,hasForecast,hasIncome,hasExpense};
}
