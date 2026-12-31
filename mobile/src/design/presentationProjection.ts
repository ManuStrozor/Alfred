import type {AlfredData} from '../data/repositories.ts';
import {operationData,effectivePending,pendingTransaction,type createBudgetProjection} from '../data/bankPending.ts';
import {accountDailyBudget,type BudgetPrefs,type PaydaySchedule} from '../data/dailyBudget.ts';
import {budgetDistribution} from '../data/budgetDistribution.ts';
import {portfolioOutlook} from '../data/parity.ts';
import {operationList} from './operationList.ts';
import {suggestedMatches,type OperationMatcher} from '../data/operationMatching.ts';
import type {Transaction} from '../domain/types.ts';

export type BudgetPresentationProjection=ReturnType<typeof createBudgetProjection>;

/** Shared read-only calculation for all cards/scopes on the matching page.
 * Selecting a different account must not re-run the merchant analysis. */
export function matchingPresentation(data:AlfredData,day:string,rules:OperationMatcher[],reviewIds:readonly string[],projection?:BudgetPresentationProjection){
 const current=operationData(data,day,false,projection);
 const reviews=[...new Set([...reviewIds,...effectivePending(data,day,projection).filter(p=>!p.ignored&&p.matchingReview).map(p=>p.id)])];
 const suggestions=suggestedMatches(current,rules);
 return {current,reviewIds:reviews,suggestions};
}
export type MatchingPresentation=ReturnType<typeof matchingPresentation>;

/** Preserve incoming (chronological) order while indexing once. */
export function operationsByAccount(txs:readonly Transaction[]){
 const result=new Map<string,Transaction[]>();
 for(const t of txs){const list=result.get(t.accountId);if(list)list.push(t);else result.set(t.accountId,[t]);}
 return result;
}

/** The dashboard and its decor share these values; selection is not a new
 * financial projection. All amounts still come from the domain engine. */
export function homeMetrics(data:AlfredData,day:string,ids:ReadonlySet<string>,prefs:Pick<BudgetPrefs,'dailyGoalEuros'|'paydaySchedule'|'weatherThresholds'|'operationRules'>,projection:BudgetPresentationProjection){
 const result=new Map<string,ReturnType<typeof accountDailyBudget>>();
 for(const id of ids)result.set(id,accountDailyBudget(data,id,day,prefs.dailyGoalEuros*100,prefs.paydaySchedule,prefs.weatherThresholds,prefs.operationRules,projection));
 return result;
}
export function recentPresentation(projection:BudgetPresentationProjection,ids:ReadonlySet<string>){
 const pending=projection.pending.filter(t=>!t.ignored&&ids.has(t.accountId));
 const operations=operationList([...projection.booked.filter(t=>ids.has(t.accountId)),...pending.map(pendingTransaction)],null,'all','');
 return {pending,byAccount:operationsByAccount(operations)};
}
export function forecastPresentation(data:AlfredData,day:string,count:number,schedule:PaydaySchedule|undefined,projection:BudgetPresentationProjection){
 try{return {projected:portfolioOutlook(data,day,count,schedule,projection),error:''}}catch{return {projected:[],error:'Prévision indisponible.'}}
}

/** Local memo for a single immutable snapshot and relevant preferences.
 * The first visit pays for the projection; revisiting another card/section
 * does not redo it. Never retain across a changed snapshot/day. */
export function lazyPresentation<T>(build:()=>T):()=>T{
 let ready=false,value:T;
 return ()=>{if(!ready){value=build();ready=true;}return value;};
}
export function accountDistributions(data:AlfredData,day:string,prefs:Pick<BudgetPrefs,'pocketRules'|'operationRules'|'paydaySchedule'>,projection:BudgetPresentationProjection){
 const cache=new Map<string,ReturnType<typeof budgetDistribution>>();
 return (id:string)=>{const prior=cache.get(id);if(prior)return prior;const value=budgetDistribution(data,day,prefs.pocketRules,prefs.operationRules,prefs.paydaySchedule,id,projection);cache.set(id,value);return value;};
}
