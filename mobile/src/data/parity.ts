import type {AlfredData,AlfredRepository} from './repositories.ts';
import {newId} from './repositories.ts';
import {assertCents} from '../domain/money.ts';
import {addDays,addMonths,assertCivilDate,monthEnd,monthKeyOf,monthStart} from '../domain/dates.ts';
import {generateOccurrences} from '../domain/forecast.ts';
import {validateRecurringForecast,type RecurringForecast,type ForecastOccurrence,type Transaction} from '../domain/types.ts';
import {euroPortfolio,reservationView,monthlyBudgetPortfolio,isSavingsAccount} from './reservation.ts';
import {forecastMonths} from './budgetTools.ts';
import {envelopeFigures} from './monthly.ts';
import {estimatedPayday,suggestedSalaryCredit,budgetPrefs,budgetPeriod,inBudgetPeriod,type PaydaySchedule} from './dailyBudget.ts';

export const isExtra=(f:RecurringForecast)=>f.id.startsWith('flow-')&&f.kind!=='transfer'&&!f.pocketId;
export function extras(d:AlfredData){return d.recurring.filter(isExtra);}
export function cashflowOccurrences(d:AlfredData,from:string,to:string){
 return extras(d).flatMap(f=>generateOccurrences(f,from,to)).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
}
export function linkedFlow(d:AlfredData,o:ForecastOccurrence){
 return d.transactions.find(t=>t.forecastOccurrenceId===o.id&&t.status==='booked'&&!d.bankHistoryOnlyIds?.includes(t.id));
}
export function remainingCashflows(d:AlfredData,from:string,to:string,accountId?:string){
 const ignored=new Set(d.bankHistoryOnlyIds??[]),linked=new Set(d.transactions.filter(t=>t.status==='booked'&&!ignored.has(t.id)).map(t=>t.forecastOccurrenceId));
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
  if(d.transactions.concat(d.bankInternalMovements??[]).some(t=>t.forecastOccurrenceId?.startsWith(f.id+'@')))throw Error('Prévision déjà rapprochée : conserve son historique.');
  await r.updateRecurring(f);
 }else{
  if(prev)throw Error('Prévision déjà enregistrée.');
  await r.addRecurring(f);
 }
}
export async function eraseCashflow(r:AlfredRepository,id:string){
 const d=await r.loadAll();
 if(!extras(d).some(f=>f.id===id))throw Error('Prévision introuvable.');
 if(d.transactions.concat(d.bankInternalMovements??[]).some(t=>t.forecastOccurrenceId?.startsWith(id+'@')))throw Error('Dissocie les opérations rapprochées avant de supprimer la prévision.');
 await r.deleteRecurring(id);
}
export async function stopCashflow(r:AlfredRepository,id:string,day:string){
 assertCivilDate(day);const d=await r.loadAll(),f=extras(d).find(f=>f.id===id);
 if(!f||f.startDate===f.endDate||f.startDate>day)throw Error('Cette récurrence ne peut pas être arrêtée aujourd’hui.');
 const linked=d.transactions.concat(d.bankInternalMovements??[]).filter(t=>t.forecastOccurrenceId?.startsWith(id+'@')).map(t=>t.forecastOccurrenceId!.split('@').at(-1)!);
 const end=[day,...linked].sort().at(-1)!;
 if(f.endDate&&f.endDate<=end)return;
 await r.updateRecurring({...f,endDate:end});
}
export function matchingCashflowCredits(d:AlfredData,o:ForecastOccurrence,day:string,salaryCreditId?:string){
 const after=addDays(o.date,-31),before=addDays(o.date,31);
 return d.transactions.filter(t=>t.accountId===o.accountId&&t.amountCents===o.amountCents&&t.date>=after&&t.date<=before&&t.date<=day&&t.status==='booked'&&!t.forecastOccurrenceId&&!t.payConfirmed&&t.id!==salaryCreditId&&t.pocketAssignments.length===0&&!d.bankHistoryOnlyIds?.includes(t.id)&&(t.source==='bank'||t.source==='manual'));
}
export async function linkCashflow(r:AlfredRepository,occurrenceId:string,txId:string,day:string,salaryCreditId?:string,undo=false){
 const d=await r.loadAll();assertCivilDate(day);salaryCreditId=budgetPrefs(await r.getPreferencesJson()).paydaySchedule?.linkedCreditId??salaryCreditId;
 const split=occurrenceId.lastIndexOf('@'),date=occurrenceId.slice(split+1);assertCivilDate(date);
 const f=extras(d).find(f=>f.id===occurrenceId.slice(0,split));
 const o=f&&generateOccurrences(f,date,date).find(o=>o.id===occurrenceId);
 if(!o)throw Error('Échéance introuvable.');
 const linked=linkedFlow(d,o);
 if(undo){if(linked?.id!==txId)throw Error('Lien introuvable.');await r.setExpenseLink(txId,o.id,null);return;}
 if(linked||!matchingCashflowCredits(d,o,day,salaryCreditId).some(t=>t.id===txId))throw Error('Choisis une opération du même compte, montant et sens, non rapprochée et hors pochettes.');
 await r.setExpenseLink(txId,null,o.id);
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
 * enter only once in the future; past unmatched plans are separate tasks. */
export function portfolioOutlook(d:AlfredData,day:string,count:number,schedule?:PaydaySchedule){
 if(!Number.isInteger(count)||count<1||count>24)throw Error('Horizon 1–24 mois.');
 const portfolio=monthlyBudgetPortfolio(d,day),salary=portfolio.rows.some(r=>r.account.id===d.salary?.accountId)?forecastMonths(d,day,count,schedule):null;
 const months=salary?.months.map(m=>m.month)??Array.from({length:count},(_,i)=>addMonths(monthKeyOf(day),i+1));
 const outstanding=remainingCashflows(d,day,monthEnd(months.at(-1)!));
 return months.map((month,i)=>{
  const end=monthEnd(month),from=day;
  const rows=portfolio.rows.map(r=>{
   const net=outstanding.filter(o=>o.accountId===r.account.id&&o.date>=from&&o.date<=end).reduce((n,o)=>assertCents(n+o.amountCents),0);
   const baseline=r.account.id===d.salary?.accountId&&salary?salary.months[i]!.available:r.view.unallocatedCents;
   return {id:r.account.id,name:r.account.name,available:assertCents(baseline+net),extra:net};
  });
  return {month,day:end,rows,available:rows.reduce((n,r)=>assertCents(n+r.available),0)};
 });
}
export function monthlyAnalysis(d:AlfredData,month:string,accountId:string|null,day:string,pocketRules:Record<string,string>={},operationRules:Record<string,string>={},period?:ReturnType<typeof budgetPeriod>){
 const from=monthStart(month),to=monthEnd(month)<day?monthEnd(month):day;
 const ids=new Set(d.accounts.filter(a=>a.currency==='EUR'&&(accountId?a.id===accountId:!isSavingsAccount(a)&&!a.excludedFromBudget)).map(a=>a.id));
 const tx=d.transactions.filter(t=>ids.has(t.accountId)&&(period?inBudgetPeriod(period,t,day):t.date>=from&&t.date<=to)&&t.status==='booked');
 const out=new Map<string,number>(),categories=new Map<string,number>(),rules=new Map<string,number>();let income=0,expense=0,history=0;
 const plus=(map:Map<string,number>,key:string,n:number)=>map.set(key,assertCents((map.get(key)??0)+n));
 for(const t of tx){
  if(d.bankHistoryOnlyIds?.includes(t.id))history++;
  if(t.amountCents>0)income=assertCents(income+t.amountCents);
  if(t.amountCents<0){const spent=-t.amountCents;expense=assertCents(expense+spent);
   let allocated=0;
   for(const a of t.pocketAssignments){const amount=Math.min(Math.max(0,spent-allocated),a.amountCents);allocated+=amount;const pocket=d.pockets.find(p=>p.id===a.pocketId),name=pocket?.name??'Pochette archivée',duplicate=d.pockets.filter(p=>p.name===name).length>1;plus(out,duplicate?name+' · '+(d.accounts.find(x=>x.id===t.accountId)?.name??'Compte'):name,amount);plus(rules,operationRules[t.id]??pocketRules[a.pocketId]??'Non classé',amount);}
   if(spent>allocated){plus(out,'Hors pochettes',spent-allocated);plus(rules,operationRules[t.id]??'Non classé',spent-allocated);}
   plus(categories,t.categoryId||'Non catégorisé',spent);
  }
 }
 const sorted=(m:Map<string,number>)=>[...m].sort((a,b)=>b[1]-a[1]).map(([label,cents])=>({label,cents}));
 return {income,expense,net:assertCents(income-expense),count:tx.length,history,pockets:sorted(out),categories:sorted(categories),rules:sorted(rules)};
}
export type LocalTask={id:string;title:string;section:'accounts'|'pockets'|'operations'|'forecast'|'plans';accountId?:string;txId?:string};
export function localTasks(d:AlfredData,day:string,schedule?:PaydaySchedule):LocalTask[]{
 const tasks:LocalTask[]=[],suggested=suggestedSalaryCredit(d,day,schedule);
 if(d.salary&&!estimatedPayday(d,d.salary.accountId,day,schedule))tasks.push({id:'pay-date',title:'Configurer le jour de paie',section:'forecast'});
 if(suggested)tasks.push({id:'pay-link',title:'Paie à confirmer',section:'operations',accountId:suggested.accountId,txId:suggested.id});
 const rows=euroPortfolio(d,day).rows;
 for(const r of rows){
  if(r.view.unallocatedCents<0)tasks.push({id:'negative-'+r.account.id,title:'Disponible négatif · '+r.account.name,section:'accounts',accountId:r.account.id});
  const late=r.view.pockets.filter(p=>(p.budgetFrequency==='weekly'||p.budgetFrequency==='yearly')&&!p.schedule||envelopeFigures(d,p,day).left<0);
  if(late.length)tasks.push({id:'pockets-'+r.account.id,title:late.length+' pochette(s) à vérifier · '+r.account.name,section:'pockets',accountId:r.account.id});
 }
 const late=remainingCashflows(d,addDays(day,-90),addDays(day,-1)),ready=remainingCashflows(d,day,addDays(day,31)).filter(o=>matchingCashflowCredits(d,o,day,schedule?.linkedCreditId).length);
 if(late.length+ready.length)tasks.push({id:'extra-late',title:(late.length+ready.length)+' échéance(s) à rapprocher',section:'plans'});
 return tasks;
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
