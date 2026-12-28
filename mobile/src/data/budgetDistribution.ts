import type {AlfredData} from './repositories.ts';
import {budgetRules,budgetPeriod,inBudgetPeriod,type BudgetRule,type PaydaySchedule} from './dailyBudget.ts';
import {monthlyBudgetPortfolio} from './reservation.ts';
import {protectedFuture} from './provisions.ts';
import {assertCents} from '../domain/money.ts';

export type BudgetSliceLabel=BudgetRule|'À classer'|'Reste';
export type BudgetSlice={label:BudgetSliceLabel;amount:number;percent:number|null;reserved:number;spent:number};

/** Cycle view, not a balance partition: booked expenses already realized in
 * the current cycle + remaining reserves + current spendable funds. Adding a
 * posted debit back to the represented total only affects this visualization;
 * never changes the balance, weather or available budget. */
export function budgetDistribution(data:AlfredData,day:string,rules:Record<string,BudgetRule>={},operationRules:Record<string,BudgetRule>={},schedule?:PaydaySchedule,scope?:string|null){
 const all=monthlyBudgetPortfolio(data,day);
 const rows=scope?all.rows.filter(r=>r.account.id===scope):all.rows;
 const real=rows.reduce((n,r)=>assertCents(n+r.view.real),0),reserved=rows.reduce((n,r)=>assertCents(n+r.view.totalReservedCents),0);
 const portfolio={rows,real,reserved,available:assertCents(real-reserved)};
 const period=budgetPeriod(data,day,schedule),from=period.from;
 const eligible=new Set(portfolio.rows.map(r=>r.account.id));
 const history=new Set(data.bankHistoryOnlyIds??[]);
 const ignored=new Set((data.bankInternalMovements??[]).map(t=>t.id));
 const transferIds=new Set(data.recurring.filter(f=>f.kind==='transfer').map(f=>f.id));
 const values=new Map<BudgetSliceLabel,{reserved:number;spent:number}>(budgetRules.map(k=>[k,{reserved:0,spent:0}]));
 const category=(rule:BudgetRule|undefined):BudgetSliceLabel=>budgetRules.includes(rule!)?rule!:'À classer';
 const details=new Map<BudgetSliceLabel,Map<string,number>>();
 const plus=(label:BudgetSliceLabel,field:'reserved'|'spent',amount:number,operationCategory?:string)=>{if(amount<=0)return;const v=values.get(label)??{reserved:0,spent:0};v[field]=assertCents(v[field]+amount);values.set(label,v);if(field==='spent'){const m=details.get(label)??new Map<string,number>();const k=operationCategory?.trim()||'Non catégorisé';m.set(k,assertCents((m.get(k)??0)+amount));details.set(label,m);}};
 for(const {view} of portfolio.rows){
  for(const p of view.pockets){
   const b=view.balances.find(v=>v.pocketId===p.id)!;
   plus(category(rules[p.id]),'reserved',assertCents(Math.max(0,b.balanceCents)+protectedFuture(data,p,day)));
  }
 }
 let spent=0;
 for(const t of data.transactions){
  if(t.status!=='booked'||t.amountCents>=0||!inBudgetPeriod(period,t,day)||!eligible.has(t.accountId)||history.has(t.id)||ignored.has(t.id)||t.forecastOccurrenceId&&transferIds.has(t.forecastOccurrenceId.slice(0,t.forecastOccurrenceId.lastIndexOf('@'))))continue;
  const amount=assertCents(-t.amountCents);spent=assertCents(spent+amount);
  const explicit=operationRules[t.id];
  if(budgetRules.includes(explicit!)){plus(category(explicit),'spent',amount,t.categoryId||'Sans catégorie · '+t.label);continue;}
  let left=amount;
  // An operation rule overrides the whole debit. Otherwise inherit the rule
  // of each assigned part; the unassigned remainder is shown as unclassified.
  for(const a of t.pocketAssignments){
   const part=Math.min(left,Math.max(0,a.amountCents));plus(category(rules[a.pocketId]),'spent',part,t.categoryId||'Sans catégorie · '+t.label);left-=part;
  }
  plus('À classer','spent',left,t.categoryId||'Sans catégorie · '+t.label);
 }
 const unclassified=values.get('À classer');
 const uncategorized=assertCents((unclassified?.reserved??0)+(unclassified?.spent??0));
 const total=assertCents(assertCents(portfolio.reserved+spent)+Math.max(0,portfolio.available));
 const slices:BudgetSlice[]=[...values].map(([label,v])=>{const amount=assertCents(v.reserved+v.spent);return {label,...v,amount,percent:total>0?Math.round(amount/total*100):null};});
 slices.push({label:'Reste',amount:portfolio.available,percent:total>0&&portfolio.available>=0?Math.round(portfolio.available/total*100):null,reserved:0,spent:0});
 if(slices.reduce((n,x)=>assertCents(n+x.amount),0)!==assertCents(portfolio.real+spent))throw Error('Répartition du cycle incohérente.');
 const breakdown=Object.fromEntries([...details].map(([label,m])=>[label,[...m].map(([label,cents])=>({label,cents})).sort((a,b)=>b.cents-a.cents)])) as Partial<Record<BudgetSliceLabel,{label:string;cents:number}[]>>;
 return {breakdown,slices,total,real:portfolio.real,reserved:portfolio.reserved,remaining:portfolio.available,uncategorized,spent,from,to:day};
}
