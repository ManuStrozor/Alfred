import {forecastCycles,cyclePocketCosts} from './cycleForecast.ts';
import {commitmentForecastCosts} from './commitments.ts';
import {budgetTransactions,budgetProjection,pendingDisplay,type BudgetProjection} from './bankPending.ts';
import {budgetRuleForAssignment} from './operationMatching.ts';
import type {LiveRepository} from './liveBank.ts';
import type {AlfredData,AlfredRepository} from './repositories.ts';
import {linkedPlanRule} from './plannedReservations.ts';
import {newId} from './repositories.ts';
import {assertCents} from '../domain/money.ts';
import {addDays,addMonths,assertCivilDate,monthEnd,monthKeyOf,monthStart} from '../domain/dates.ts';
import {generateOccurrences} from '../domain/forecast.ts';
import {validateRecurringForecast,type RecurringForecast,type ForecastOccurrence,type Transaction} from '../domain/types.ts';
import {euroPortfolio,reservationView,monthlyBudgetPortfolio,isSavingsAccount} from './reservation.ts';
import {forecastMonths} from './budgetTools.ts';
import {budgetPrefs,budgetPeriod,inBudgetPeriod,salaryCreditIds,type PaydaySchedule} from './dailyBudget.ts';

export const isExtra=(f:RecurringForecast)=>f.id.startsWith('flow-')&&f.kind!=='transfer'&&!f.pocketId;
export function extras(d:AlfredData){return d.recurring.filter(isExtra);}
export function cashflowOccurrences(d:AlfredData,from:string,to:string){
 return extras(d).flatMap(f=>generateOccurrences(f,from,to)).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
}
/** Unlike budget projections, this protects all existing links, even a
 * currently unavailable pending snapshot, until the bank cancels the row. */
export function linkedForecastTransactions(d:AlfredData,id:string){
 return [...d.transactions,...(d.bankInternalMovements??[]),...pendingDisplay(d).map(p=>p.classified!)].filter(t=>t?.forecastOccurrenceId?.startsWith(id+'@'));
}
export function linkedFlow(d:AlfredData,o:ForecastOccurrence,day?:string){
 return (day?budgetTransactions(d,day):d.transactions).find(t=>t.forecastOccurrenceId===o.id&&t.status==='booked'&&!d.bankHistoryOnlyIds?.includes(t.id));
}
export function remainingCashflows(d:AlfredData,from:string,to:string,accountId?:string,projection?:BudgetProjection){
 const ignored=new Set(d.bankHistoryOnlyIds??[]),linked=new Set(budgetTransactions(d,projection?.data===d?projection.day:to,projection).filter(t=>t.status==='booked'&&!ignored.has(t.id)).map(t=>t.forecastOccurrenceId));
 return cashflowOccurrences(d,from,to).filter(o=>(!accountId||o.accountId===accountId)&&!linked.has(o.id));
}
/** Only explicit, non-pocket extra cashflows can be entered here. No actual
 * statement, balance, pocket or payday is altered by a forecast. */
export async function saveCashflow(r:AlfredRepository,f:RecurringForecast,editing=false){
 const d=await r.loadAll();validateRecurringForecast(f);
 const account=d.accounts.find(a=>a.id===f.accountId&&!a.archivedAt&&a.currency==='EUR');
 if(!isExtra(f)||!account||f.startDate<account.openingDate||f.label.length>120||f.pocketId||f.kind==='transfer')throw Error('Prévision hors pochettes invalide.');
 if(f.activeMonths&&(!f.activeMonths.length||new Set(f.activeMonths).size!==f.activeMonths.length))throw Error('Choisis au moins un mois distinct.');
 const prev=d.recurring.find(x=>x.id===f.id);
 if(editing){
  if(!prev||!isExtra(prev))throw Error('Prévision introuvable.');
  // A dated identity is immutable once matched; stop/recreate instead of
  // changing a realized financial fact.
  if(linkedForecastTransactions(d,f.id).length>0)throw Error('Prévision déjà rapprochée : conserve son historique.');
  await r.updateRecurring(f);
 }else{
  if(prev)throw Error('Prévision déjà enregistrée.');
  await r.addRecurring(f);
 }
}
/** Rule-only edits are safe even if a dated occurrence already has a booking. */
export async function setCashflowBudgetRule(r:AlfredRepository,id:string,rule:RecurringForecast['budgetRule']){
 const d=await r.loadAll(),f=extras(d).find(x=>x.id===id&&x.kind==='expense');
 if(!f)throw Error('Dépense prévue introuvable.');
 const next={...f,budgetRule:rule};validateRecurringForecast(next);await r.updateRecurring(next);
}
export async function eraseCashflow(r:AlfredRepository,id:string){
 const d=await r.loadAll();
 if(!extras(d).some(f=>f.id===id))throw Error('Prévision introuvable.');
 if(linkedForecastTransactions(d,id).length>0)throw Error('Dissocie les opérations rapprochées avant de supprimer la prévision.');
 await r.deleteRecurring(id);
}
export async function stopCashflow(r:AlfredRepository,id:string,day:string){
 assertCivilDate(day);const d=await r.loadAll(),f=extras(d).find(f=>f.id===id);
 if(!f||f.startDate===f.endDate||f.startDate>day)throw Error('Cette récurrence ne peut pas être arrêtée aujourd’hui.');
 const linked=linkedForecastTransactions(d,id).map(t=>t.forecastOccurrenceId!.split('@').at(-1)!);
 const end=[day,...linked].sort().at(-1)!;
 if(f.endDate&&f.endDate<=end)return;
 await r.updateRecurring({...f,endDate:end});
}
export function matchingCashflowCredits(d:AlfredData,o:ForecastOccurrence,day:string,salaryCreditId?:string){
 const after=addDays(o.date,-31),before=addDays(o.date,31),payIds=salaryCreditIds(d);if(salaryCreditId)payIds.add(salaryCreditId);
 return budgetTransactions(d,day).filter(t=>t.accountId===o.accountId&&t.amountCents===o.amountCents&&t.date>=after&&t.date<=before&&t.date<=day&&t.status==='booked'&&!t.forecastOccurrenceId&&!payIds.has(t.id)&&t.pocketAssignments.length===0&&!d.bankHistoryOnlyIds?.includes(t.id)&&(t.source==='bank'||t.source==='manual'));
}
export async function linkCashflow(r:AlfredRepository,occurrenceId:string,txId:string,day:string,salaryCreditId?:string,undo=false){
 const d=await r.loadAll();assertCivilDate(day);salaryCreditId=budgetPrefs(await r.getPreferencesJson()).paydaySchedule?.linkedCreditId??salaryCreditId;
 const split=occurrenceId.lastIndexOf('@'),date=occurrenceId.slice(split+1);assertCivilDate(date);
 const f=extras(d).find(f=>f.id===occurrenceId.slice(0,split));
 const o=f&&generateOccurrences(f,date,date).find(o=>o.id===occurrenceId);
 if(!o)throw Error('Échéance introuvable.');
 const linked=linkedFlow(d,o,day);
 const pending=pendingDisplay(d).find(p=>p.id===txId);
 const write=async(next:string|null)=>{if(pending){const live=r as LiveRepository;await live.editPendingOperation(pending,{forecast:next?{id:next,amount:o.amountCents}:null});}else await r.setExpenseLink(txId,undo?o.id:null,next);};
 if(undo){if(linked?.id!==txId)throw Error('Lien introuvable.');await write(null);return;}
 if(linked||!matchingCashflowCredits(d,o,day,salaryCreditId).some(t=>t.id===txId))throw Error('Choisis une opération du même compte, montant et sens, non rapprochée et hors pochettes.');
 await write(o.id);
}
export async function recordManualCredit(r:AlfredRepository,accountId:string,label:string,cents:number,date:string,today:string,id=newId('credit')){
 assertCivilDate(date);assertCivilDate(today);assertCents(cents);
 const d=await r.loadAll(),a=d.accounts.find(a=>a.id===accountId&&a.currency==='EUR'&&!a.archivedAt);
 if(!a||(d.bankBalanceReferences?.[accountId]||accountId.startsWith('eb:'))||date<a.openingDate||date>today||cents<=0||!label.trim()||label.length>120)throw Error('Crédit manuel invalide (compte non synchronisé requis).');
 if(d.transactions.some(t=>t.id===id))throw Error('Crédit déjà enregistré.');
 const t:Transaction={id,accountId,label:label.trim(),amountCents:cents,date,source:'manual',status:'booked',pocketAssignments:[]};
 euroPortfolio({...d,transactions:[...d.transactions,t]},today);
 await r.addTransaction(t);
}
export async function eraseManualCredit(r:AlfredRepository,id:string){
 const d=await r.loadAll(),t=d.transactions.find(t=>t.id===id);
 if(!t||t.source!=='manual'||t.amountCents<=0||(d.bankBalanceReferences?.[t.accountId]||t.accountId.startsWith('eb:'))||t.forecastOccurrenceId)throw Error('Crédit manuel non supprimable : dissocie la prévision si nécessaire.');
 await r.deleteTransaction(id);
}
/** Current bank snapshots and realized transactions form the baseline. Plans
 * enter only once in the future; past unmatched plans remain available in the plans screen. */
export function portfolioOutlook(d:AlfredData,day:string,count:number,schedule?:PaydaySchedule,projection?:BudgetProjection){
 if(!Number.isInteger(count)||count<1||count>24)throw Error('Horizon 1–24 mois.');
 const project=budgetProjection(d,day,projection,schedule),portfolio=monthlyBudgetPortfolio(d,day,euroPortfolio(d,day,schedule,project)),salary=portfolio.rows.some(r=>r.account.id===d.salary?.accountId)?forecastMonths(d,day,count,schedule,project):null;
 const months=salary?.months.map(m=>m.month)??Array.from({length:count},(_,i)=>addMonths(monthKeyOf(day),i+1));
 const endOfForecast=monthEnd(months.at(-1)!);
 const outstanding=remainingCashflows(d,day,endOfForecast,undefined,project);
 const commitmentCosts=new Map(portfolio.rows.filter(r=>r.account.id!==d.salary?.accountId).map(r=>[r.account.id,r.view.pockets.filter(p=>p.commitment).flatMap(p=>commitmentForecastCosts(d,p,day,endOfForecast,[],project))]));
 return months.map((month,i)=>{
  const end=monthEnd(month),from=day;
  const rows=portfolio.rows.map(r=>{
   const reservedIds=new Set(r.view.planned.map(p=>p.id));
   const net=outstanding.filter(o=>o.accountId===r.account.id&&o.date>=from&&o.date<=end&&!reservedIds.has(o.id)).reduce((n,o)=>assertCents(n+o.amountCents),0);
   const commitments=(commitmentCosts.get(r.account.id)??[]).filter(x=>x.day<=end).reduce((n,x)=>assertCents(n+x.cost),0);
   const baseline=r.account.id===d.salary?.accountId&&salary?salary.months[i]!.available:assertCents(r.view.unallocatedCents-commitments);
   return {id:r.account.id,name:r.account.name,available:assertCents(baseline+net),extra:net};
  });
  return {month,day:end,rows,available:rows.reduce((n,r)=>assertCents(n+r.available),0)};
 });
}
/**
 * Comparison for Analyse, not a projected bank balance. The first cycle is
 * today's actual available budget, including its existing reservations.
 * Every following cycle starts with no carried spendable balance; only its
 * own known/estimated receipts and new allocations/expenses enter.
 * portfolioOutlook/forecastMonths retain their cumulative cash semantics.
 */
export function cycleOutlook(d:AlfredData,day:string,count:number,schedule?:PaydaySchedule,projection?:BudgetProjection){
 const project=budgetProjection(d,day,projection,schedule),configured=schedule??project.schedule;
 const cycles=forecastCycles(d,day,count,configured,project),portfolio=monthlyBudgetPortfolio(d,day,euroPortfolio(d,day,configured,project));
 const future=cycles.slice(1),outstanding=future.length?remainingCashflows(d,future[0]!.from,future.at(-1)!.day,undefined,project):[];
 const costs=new Map(portfolio.rows.map(({account,view})=>[account.id,cyclePocketCosts(d,day,view.pockets,cycles,d.salary?.accountId===account.id,project)]));
 return cycles.map((cycle,i)=>{
  const rows=portfolio.rows.map(({account,view})=>{
   const id=account.id,name=account.name,plan=costs.get(id)!;
   if(cycle.current)return {id,name,available:view.unallocatedCents,extra:0,income:null as number|null,planned:null as number|null,missingDates:[] as string[]};
   const occurrences=outstanding.filter(o=>o.accountId===id&&o.date>=cycle.from&&o.date<cycle.end);
   const receipts=occurrences.filter(o=>o.amountCents>0).reduce((n,o)=>assertCents(n+o.amountCents),0);
   const expenses=occurrences.filter(o=>o.amountCents<0).reduce((n,o)=>assertCents(n-o.amountCents),0);
   const income=assertCents((d.salary?.accountId===id?d.salary.monthlyCents:0)+receipts),planned=assertCents(plan.costs[i-1]!+expenses);
   return {id,name,available:assertCents(income-planned),extra:assertCents(receipts-expenses),income,planned,missingDates:plan.missingDates};
  });
  return {...cycle,rows,available:rows.reduce((n,r)=>assertCents(n+r.available),0)};
 });
}
export function monthlyAnalysis(d:AlfredData,month:string,accountId:string|null,day:string,pocketRules:Record<string,string>={},operationRules:Record<string,string>={},period?:ReturnType<typeof budgetPeriod>,projection?:BudgetProjection){
 const from=monthStart(month),to=monthEnd(month)<day?monthEnd(month):day;
 const ids=new Set(d.accounts.filter(a=>a.currency==='EUR'&&(accountId?a.id===accountId:!isSavingsAccount(a)&&!a.excludedFromBudget)).map(a=>a.id));
 const project=budgetProjection(d,day,projection);operationRules={...operationRules,...project.rules};
 const tx=project.transactions.filter(t=>ids.has(t.accountId)&&(period?inBudgetPeriod(period,t,day):t.date>=from&&t.date<=to)&&t.status==='booked');
 const out=new Map<string,number>(),categories=new Map<string,number>(),rules=new Map<string,number>();
 const pocketsById=new Map(d.pockets.map(p=>[p.id,p])),nameCounts=new Map<string,number>(),accountNames=new Map(d.accounts.map(a=>[a.id,a.name]));
 for(const p of d.pockets)nameCounts.set(p.name,(nameCounts.get(p.name)??0)+1);let income=0,expense=0,history=0;
 const plus=(map:Map<string,number>,key:string,n:number)=>map.set(key,assertCents((map.get(key)??0)+n));
 for(const t of tx){
  if(d.bankHistoryOnlyIds?.includes(t.id))history++;
  if(t.amountCents>0)income=assertCents(income+t.amountCents);
  if(t.amountCents<0){const spent=-t.amountCents;expense=assertCents(expense+spent);
   let allocated=0;
   for(const a of t.pocketAssignments){const amount=Math.min(Math.max(0,spent-allocated),a.amountCents);allocated+=amount;const pocket=pocketsById.get(a.pocketId),name=pocket?.name??'Pochette archivée',duplicate=(nameCounts.get(name)??0)>1;plus(out,duplicate?name+' · '+(accountNames.get(t.accountId)??'Compte'):name,amount);plus(rules,budgetRuleForAssignment(pocket,operationRules[t.id]??linkedPlanRule(d,t),pocketRules[a.pocketId])??'Non classé',amount);}
   if(spent>allocated){plus(out,'Hors pochettes',spent-allocated);plus(rules,operationRules[t.id]??linkedPlanRule(d,t)??'Non classé',spent-allocated);}
   plus(categories,t.categoryId||'Non catégorisé',spent);
  }
 }
 const sorted=(m:Map<string,number>)=>[...m].sort((a,b)=>b[1]-a[1]).map(([label,cents])=>({label,cents}));
 return {income,expense,net:assertCents(income-expense),count:tx.length,history,pockets:sorted(out),categories:sorted(categories),rules:sorted(rules)};
}
export async function editManualOperation(r:AlfredRepository,id:string,label:string,category:string,cents:number,date:string,today:string){
 const d=await r.loadAll(),t=d.transactions.find(t=>t.id===id),a=t&&d.accounts.find(a=>a.id===t.accountId);
 assertCivilDate(date);assertCents(cents);
 if(!t||!a||t.source!=='manual'||t.accountId.startsWith('eb:')||d.bankBalanceReferences?.[t.accountId]||!label.trim()||label.length>120||date<a.openingDate||date>today||Math.sign(cents)!==Math.sign(t.amountCents)||!cents)throw Error('Operation manuelle invalide.');
 if((t.pocketAssignments.length||t.forecastOccurrenceId||t.payConfirmed)&&(cents!==t.amountCents||date!==t.date))throw Error('Dissocie la pochette ou la prévision avant de modifier le montant/la date.');
 const next={...t,label:label.trim(),categoryId:category.trim()||undefined,amountCents:cents,date};
 euroPortfolio({...d,transactions:d.transactions.map(x=>x.id===id?next:x)},today);
 await r.updateTransaction(next);
}
