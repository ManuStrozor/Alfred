import type {AlfredData} from '../data/repositories.ts';
import {envelopeFigures,legacyAvailable} from '../data/monthly.ts';
import {annualOutlook,protectedFuture} from '../data/provisions.ts';
import {goalProgress} from '../data/goals.ts';
import type {BudgetProjection} from '../data/bankPending.ts';
import type {Pocket} from '../domain/types.ts';
import {rhythm} from '../data/envelopes.ts';
import {formatEUR} from '../domain/money.ts';
import {progressRatio} from './pocketAppearance.ts';
import type {PocketSort} from './uiProfile.ts';
import {personalizePocketRows} from './pocketOrder.ts';

/** Use the very figures displayed by the row (usage for budgets, amount saved
 * for goals/annual provisions), never the account balance or historical spend. */
export function pocketListRow(data:AlfredData,p:Pocket,day:string,projectedPay?:string,configuredDay?:number,projection?:BudgetProjection){
 if(p.budgetFrequency==='goal'){
  const goal=goalProgress(data,p,day,projectedPay,configuredDay,projection);
  return {p,subtitle:'Objectif · '+formatEUR(goal.target),amount:goal.saved,total:goal.target};
 }
 const f=envelopeFigures(data,p,day,projection);
 if(p.budgetFrequency==='yearly'){
  const legacy=p.commitment?0:legacyAvailable(data,p,day);
  const annual=annualOutlook(data,p,day,legacy,projectedPay,configuredDay,projection);
  const total=p.commitment?f.funded:p.budgetCents??0;
  // A legacy annual pocket without a renewal rule must still display the
  // amount "mis de côté" instead of treating its past expense as progress.
  const amount=annual?.reserved??(p.commitment?Math.max(0,f.left)+protectedFuture(data,p,day,projection):legacy);
  return {p,subtitle:'Annuel · '+formatEUR(amount)+' / '+formatEUR(total)+' mis de côté',amount,total};
 }
 return {p,subtitle:(p.budgetFrequency?rhythm[p.budgetFrequency]:'Ponctuel')+' · '+formatEUR(f.funded),amount:f.spent,total:f.funded};
}

/** Stable partition; an empty/zero target bar is not a finished pocket.
 * Keep overdrawn positive-target bars among completed ones, with their existing red warning.
 * Never mutate the original list or its pocket model. */
export function orderPocketRows<T extends {amount:number;total:number;p:{id:string}}>(rows:readonly T[],sort:PocketSort='completed-last',preferred:readonly string[]=[]):T[]{
 const base=personalizePocketRows(rows,preferred);
 if(sort==='original')return base;
 const pending:T[]=[],completed:T[]=[];
 for(const row of base)(row.total>0&&progressRatio(row.amount,row.total)===1?completed:pending).push(row);
 return sort==='completed-first'?[...completed,...pending]:[...pending,...completed];
}
