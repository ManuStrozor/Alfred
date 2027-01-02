import type {Transaction} from '../domain/types.ts';
import type {AlfredData} from '../data/repositories.ts';
import type {BudgetProjection} from '../data/bankPending.ts';
import {budgetDebitEligibility,budgetDebitParts} from '../data/budgetDebit.ts';
import {salaryCreditIds,type BudgetPrefs} from '../data/dailyBudget.ts';
import {isSavingsAccount} from '../data/reservation.ts';
export type OperationClassification='all'|'unclassified'|'no-category';

/** All dates of the statement may be selected. Classification reuses the
 * donut's actual parts/exclusions, not whether a preference key exists.
 * A provisional row is eligible only if it made it into the budget projection. */
export function unclassifiedDebitIds(data:AlfredData,projection:BudgetProjection,prefs:Pick<BudgetPrefs,'pocketRules'|'operationRules'|'paydaySchedule'>):ReadonlySet<string>{
 const accounts=new Set(data.accounts.filter(a=>!a.archivedAt&&a.currency==='EUR'&&!isSavingsAccount(a)&&!a.excludedFromBudget&&!(projection.excludeUnavailable&&projection.unavailableAccountIds.has(a.id))).map(a=>a.id));
 const eligible=budgetDebitEligibility(data,accounts),salary=salaryCreditIds(data,prefs.paydaySchedule),pockets=new Map(data.pockets.map(p=>[p.id,p])),operationRules={...prefs.operationRules,...projection.rules};
 return new Set(projection.transactions.filter(t=>eligible(t)&&t.date<=projection.day&&!salary.has(t.id)&&budgetDebitParts(data,t,pockets,prefs.pocketRules??{},operationRules).some(p=>p.rule==='À classer')).map(t=>t.id));
}
export function matchesOperationClassification(t:Transaction,classification:OperationClassification,unclassifiedIds:ReadonlySet<string>){
 return classification==='all'||(classification==='no-category'?!t.categoryId?.trim():unclassifiedIds.has(t.id));
}
