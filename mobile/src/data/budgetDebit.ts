import type {Pocket,Transaction} from '../domain/types.ts';
import type {AlfredData} from './repositories.ts';
import {budgetRules,type BudgetRule} from './dailyBudget.ts';
import {budgetRuleForAssignment} from './operationMatching.ts';
import {linkedPlanRule} from './plannedReservations.ts';
import {assertCents} from '../domain/money.ts';

export type DebitRule=BudgetRule|'À classer';
export const debitRule=(rule:string|undefined):DebitRule=>budgetRules.includes(rule as BudgetRule)?rule as BudgetRule:'À classer';

/** Eligibility shared by the donut and the statement. Each caller chooses its
 * own period; the projected transactions carry only verified pending amounts. */
export function budgetDebitEligibility(data:AlfredData,accounts:ReadonlySet<string>){
 const history=new Set(data.bankHistoryOnlyIds??[]),ignored=new Set((data.bankInternalMovements??[]).map(t=>t.id)),transferIds=new Set(data.recurring.filter(f=>f.kind==='transfer').map(f=>f.id));
 return (t:Transaction)=>t.status==='booked'&&t.amountCents<0&&accounts.has(t.accountId)&&!history.has(t.id)&&!ignored.has(t.id)&&!(t.forecastOccurrenceId&&transferIds.has(t.forecastOccurrenceId.slice(0,t.forecastOccurrenceId.lastIndexOf('@'))));
}

/** The actual positive debit parts: an explicit rule (or linked expense) is
 * effective for the whole debit except an assigned savings goal, which wins.
 * Otherwise parts inherit their pocket rule; the residual is unclassified. */
export function budgetDebitParts(data:AlfredData,t:Transaction,pockets:ReadonlyMap<string,Pocket>,pocketRules:Readonly<Record<string,BudgetRule>>,operationRules:Readonly<Record<string,BudgetRule>>){
 const explicit=budgetRules.includes(operationRules[t.id]!)?operationRules[t.id]:linkedPlanRule(data,t);
 let left=assertCents(-t.amountCents);
 const parts:{amount:number;rule:DebitRule;pocketId?:string}[]=[];
 for(const a of t.pocketAssignments){
  const amount=Math.min(left,Math.max(0,a.amountCents));
  if(amount>0)parts.push({amount,rule:debitRule(budgetRuleForAssignment(pockets.get(a.pocketId),explicit,pocketRules[a.pocketId])),pocketId:a.pocketId});
  left-=amount;
 }
 if(left>0)parts.push({amount:left,rule:debitRule(explicit)});
 return parts;
}
