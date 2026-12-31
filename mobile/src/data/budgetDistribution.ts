import {budgetProjection,type BudgetProjection} from './bankPending.ts';
import type {AlfredData} from './repositories.ts';
import {budgetRules,budgetPeriod,inBudgetPeriod,type BudgetRule,type PaydaySchedule} from './dailyBudget.ts';
import {linkedPlanRule} from './plannedReservations.ts';
import {monthlyBudgetPortfolio,euroPortfolio,reservationView,isSavingsAccount} from './reservation.ts';
import {budgetRuleForAssignment} from './operationMatching.ts';
import {protectedFuture} from './provisions.ts';
import {assertCents} from '../domain/money.ts';

export type BudgetSliceLabel=BudgetRule|'À classer'|'Reste';
export type BudgetSlice={label:BudgetSliceLabel;amount:number;percent:number|null;reserved:number;spent:number};
export type DetailPart={id:string;label:string;kind:'reserve'|'operation';amount:number};
export type RuleDetailSlice={id:string;label:string;kind:'pocket'|'category'|'plan';color?:string;amount:number;reserved:number;spent:number;parts:DetailPart[]};

/** Cycle view, not a balance partition: booked expenses already realized in
 * the current cycle + remaining reserves + current spendable funds. Adding a
 * posted debit back to the represented total only affects this visualization;
 * never changes the balance, weather or available budget. */
export function budgetDistribution(data:AlfredData,day:string,rules:Record<string,BudgetRule>={},operationRules:Record<string,BudgetRule>={},schedule?:PaydaySchedule,scope?:string|null,projection?:BudgetProjection){
 const project=budgetProjection(data,day,projection,schedule);
 if(scope&&project.excludeUnavailable&&project.unavailableAccountIds.has(scope))throw Error("Budget indisponible pour ce compte à cette date.");
 const rows=scope?data.accounts.filter(a=>a.id===scope&&!a.archivedAt&&a.currency==='EUR'&&!isSavingsAccount(a)&&!a.excludedFromBudget&&!(project.excludeUnavailable&&project.unavailableAccountIds.has(a.id))).map(account=>({account,view:reservationView(data,account.id,day,schedule,project)})):monthlyBudgetPortfolio(data,day,euroPortfolio(data,day,schedule,project)).rows;
 const real=rows.reduce((n,r)=>assertCents(n+r.view.real),0),reserved=rows.reduce((n,r)=>assertCents(n+r.view.totalReservedCents),0);
 const effectiveReal=rows.reduce((n,r)=>assertCents(n+r.view.effectiveReal),0);
 const portfolio={rows,real,effectiveReal,reserved,available:assertCents(effectiveReal-reserved)};
 operationRules={...operationRules,...project.rules};
 const period=budgetPeriod(data,day,schedule,0,project),from=period.from;
 const eligible=new Set(portfolio.rows.map(r=>r.account.id));
 const history=new Set(data.bankHistoryOnlyIds??[]);
 const ignored=new Set((data.bankInternalMovements??[]).map(t=>t.id));
 const transferIds=new Set(data.recurring.filter(f=>f.kind==='transfer').map(f=>f.id));
 const values=new Map<BudgetSliceLabel,{reserved:number;spent:number}>(budgetRules.map(k=>[k,{reserved:0,spent:0}]));
 const category=(rule:string|undefined):BudgetSliceLabel=>budgetRules.includes(rule as BudgetRule)?rule as BudgetRule:'À classer';
 const details=new Map<BudgetSliceLabel,Map<string,number>>();
 const partitions=new Map<BudgetSliceLabel,Map<string,RuleDetailSlice>>();
 const pocketsById=new Map(data.pockets.map(p=>[p.id,p])),partsBySlice=new Map<RuleDetailSlice,Map<string,DetailPart>>();
 const partition=(label:BudgetSliceLabel,field:'reserved'|'spent',amount:number,pocketId?:string,operationCategory?:string,planId?:string,operation?:{id:string;label:string})=>{if(amount<=0)return;const pocket=pocketId?pocketsById.get(pocketId):undefined;const kind=planId?'plan':pocketId?'pocket':'category',name=pocketId?(pocket?.name??'Pochette archivée'):(operationCategory?.trim()||'Non catégorisé');const id=kind+':'+(planId??pocketId??name),map=partitions.get(label)??new Map<string,RuleDetailSlice>();const slice:RuleDetailSlice=map.get(id)??{id,label:name,kind,...(pocket?.color?{color:pocket.color}:{}),amount:0,reserved:0,spent:0,parts:[]};slice[field]=assertCents(slice[field]+amount);slice.amount=assertCents(slice.reserved+slice.spent);
 const partId=field==='reserved'?'reserve':'operation:'+operation!.id;
 let partIndex=partsBySlice.get(slice);if(!partIndex){partIndex=new Map();partsBySlice.set(slice,partIndex);}
 const existing=partIndex.get(partId);
 if(existing)existing.amount=assertCents(existing.amount+amount);else {const part:DetailPart={id:partId,label:field==='reserved'?'Réserve restante':operation!.label,kind:field==='reserved'?'reserve':'operation',amount};partIndex.set(partId,part);slice.parts.push(part);}
 map.set(id,slice);partitions.set(label,map);};
 const plus=(label:BudgetSliceLabel,field:'reserved'|'spent',amount:number,operationCategory?:string)=>{if(amount<=0)return;const v=values.get(label)??{reserved:0,spent:0};v[field]=assertCents(v[field]+amount);values.set(label,v);if(field==='spent'){const m=details.get(label)??new Map<string,number>();const k=operationCategory?.trim()||'Non catégorisé';m.set(k,assertCents((m.get(k)??0)+amount));details.set(label,m);}};
 for(const {view} of portfolio.rows){
  const balances=new Map(view.balances.map(b=>[b.pocketId,b]));
  for(const p of view.pockets){
   const b=balances.get(p.id)!;
   const amount=assertCents(Math.max(0,b.balanceCents)+protectedFuture(data,p,day,project));const rule=category(p.budgetFrequency==='goal'?'Épargne':rules[p.id]);plus(rule,'reserved',amount);partition(rule,'reserved',amount,p.id);
  }
  for(const item of view.planned){const rule=category(item.rule);plus(rule,'reserved',item.amount);partition(rule,'reserved',item.amount,undefined,item.label,item.id);}
 }
 let spent=0;
 for(const t of project.transactions){
  if(t.status!=='booked'||t.amountCents>=0||!inBudgetPeriod(period,t,day)||!eligible.has(t.accountId)||history.has(t.id)||ignored.has(t.id)||t.forecastOccurrenceId&&transferIds.has(t.forecastOccurrenceId.slice(0,t.forecastOccurrenceId.lastIndexOf('@'))))continue;
  const amount=assertCents(-t.amountCents);spent=assertCents(spent+amount);
  const explicit=budgetRules.includes(operationRules[t.id]!)?operationRules[t.id]:linkedPlanRule(data,t);
  let left=amount;
  // An operation rule overrides the whole debit. Otherwise inherit the rule
  // of each assigned part; the unassigned remainder is shown as unclassified.
  for(const a of t.pocketAssignments){
   const part=Math.min(left,Math.max(0,a.amountCents));const rule=category(budgetRuleForAssignment(pocketsById.get(a.pocketId),explicit,rules[a.pocketId]));plus(rule,'spent',part,t.categoryId||'Sans catégorie · '+t.label);partition(rule,'spent',part,a.pocketId,t.categoryId,undefined,t);left-=part;
  }
  const rule=category(explicit);plus(rule,'spent',left,t.categoryId||'Sans catégorie · '+t.label);partition(rule,'spent',left,undefined,t.categoryId,undefined,t);
 }
 const unclassified=values.get('À classer');
 const uncategorized=assertCents((unclassified?.reserved??0)+(unclassified?.spent??0));
 const total=assertCents(assertCents(portfolio.reserved+spent)+Math.max(0,portfolio.available));
 const slices:BudgetSlice[]=[...values].map(([label,v])=>{const amount=assertCents(v.reserved+v.spent);return {label,...v,amount,percent:total>0?Math.round(amount/total*100):null};});
 slices.push({label:'Reste',amount:portfolio.available,percent:total>0&&portfolio.available>=0?Math.round(portfolio.available/total*100):null,reserved:0,spent:0});
 if(slices.reduce((n,x)=>assertCents(n+x.amount),0)!==assertCents(portfolio.effectiveReal+spent))throw Error('Répartition du cycle incohérente.');
 const breakdown=Object.fromEntries([...details].map(([label,m])=>[label,[...m].map(([label,cents])=>({label,cents})).sort((a,b)=>b.cents-a.cents)])) as Partial<Record<BudgetSliceLabel,{label:string;cents:number}[]>>;
 const ruleDetails=Object.fromEntries([...partitions].map(([label,m])=>[label,[...m.values()].sort((a,b)=>b.amount-a.amount||a.id.localeCompare(b.id))])) as Partial<Record<BudgetSliceLabel,RuleDetailSlice[]>>;
 for(const slice of slices)if(slice.label!=='Reste'&&(ruleDetails[slice.label]??[]).reduce((sum,x)=>assertCents(sum+x.amount),0)!==slice.amount)throw Error('Détail du cycle incohérent.');
 return {breakdown,ruleDetails,slices,total,real:portfolio.real,reserved:portfolio.reserved,remaining:portfolio.available,uncategorized,spent,from,to:day};
}
