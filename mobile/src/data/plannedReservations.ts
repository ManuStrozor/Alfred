import {budgetTransactions,type BudgetProjection} from './bankPending.ts';
import type {AlfredData} from './repositories.ts';
import {generateOccurrences} from '../domain/forecast.ts';
import {addDays,addMonths,monthKeyOf,monthStart} from '../domain/dates.ts';
import {budgetCycle,type PaydaySchedule} from './dailyBudget.ts';
import {assertCents} from '../domain/money.ts';
/** Only unfulfilled extra expenses from the current budget cycle. Past-cycle
 * arrears stay in Prévisions; no invented bank movement or pocket allocation. */
export function plannedExpenseReserves(data:AlfredData,accountId:string,day:string,schedule?:PaydaySchedule,projection?:BudgetProjection){
 const account=data.accounts.find(a=>a.id===accountId&&!a.archivedAt&&a.currency==='EUR');
 if(!account||account.excludedFromBudget||account.type==='bank_savings'||account.type==='regulated_savings')return [];
 const salaryId=data.salary?.accountId;
 const hasSalary=data.accounts.some(a=>a.id===salaryId&&!a.archivedAt&&a.currency==='EUR'&&!a.excludedFromBudget&&a.type!=='bank_savings'&&a.type!=='regulated_savings');
 const cycle=salaryId&&hasSalary?budgetCycle(data,salaryId,day,schedule):null;
 const from=cycle?.start??monthStart(monthKeyOf(day)),until=cycle?.end??monthStart(addMonths(monthKeyOf(day),1));
 const linked=new Set(budgetTransactions(data,day,projection).filter(t=>t.status==='booked'&&t.date<=day&&!data.bankHistoryOnlyIds?.includes(t.id)).map(t=>t.forecastOccurrenceId));
 return data.recurring.filter(f=>f.id.startsWith('flow-')&&f.accountId===accountId&&f.kind==='expense'&&!f.pocketId).flatMap(f=>generateOccurrences(f,from,addDays(until,-1)).filter(o=>!linked.has(o.id)).map(o=>({id:o.id,date:o.date,label:f.label,rule:f.budgetRule,amount:assertCents(-o.amountCents)})));
}
export function linkedPlanRule(data:AlfredData,t:{forecastOccurrenceId?:string}){
 const id=t.forecastOccurrenceId?.split('@')[0];
 return data.recurring.find(f=>f.id===id&&f.id.startsWith('flow-')&&f.kind==='expense'&&!f.pocketId)?.budgetRule;
}
