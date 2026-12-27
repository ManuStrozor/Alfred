import type {AlfredData} from './repositories.ts';
import {budgetRules,type BudgetRule} from './dailyBudget.ts';
import {monthlyBudgetPortfolio} from './reservation.ts';
import {protectedFuture} from './provisions.ts';
import {assertCents} from '../domain/money.ts';

export type BudgetSliceLabel=BudgetRule|'À classer'|'Reste';
export type BudgetSlice={label:BudgetSliceLabel;amount:number;percent:number|null};
/** The actual remaining reserves, including protected later weeks and annual
 * instalments, form a partition of the current available bank snapshots.
 * Spending already posted is not counted again. Unclassified pockets remain
 * explicitly unclassified. The signed remainder makes the partition exact
 * even if the user has over-reserved. */
export function budgetDistribution(data:AlfredData,day:string,rules:Record<string,BudgetRule>={}){
 const portfolio=monthlyBudgetPortfolio(data,day);
 const values=new Map<BudgetSliceLabel,number>(budgetRules.map(k=>[k,0]));
 let uncategorized=0;
 for(const {view} of portfolio.rows){
  for(const p of view.pockets){
   const b=view.balances.find(v=>v.pocketId===p.id)!;
   const amount=assertCents(Math.max(0,b.balanceCents)+protectedFuture(data,p,day));
   const rule=rules[p.id];
   if(budgetRules.includes(rule!))values.set(rule!,assertCents((values.get(rule!)??0)+amount));
   else uncategorized=assertCents(uncategorized+amount);
  }
 }
 if(uncategorized>0)values.set('À classer',uncategorized);
 values.set('Reste',portfolio.available);
 const total=assertCents(portfolio.reserved+Math.max(0,portfolio.available));
 const slices:BudgetSlice[]=[...values].map(([label,amount])=>({label,amount,percent:total>0&&amount>=0?Math.round(amount/total*100):null}));
 if(slices.reduce((n,x)=>assertCents(n+x.amount),0)!==portfolio.real)throw Error('Répartition du solde incohérente.');
 return {slices,total,real:portfolio.real,reserved:portfolio.reserved,remaining:portfolio.available,uncategorized};
}
