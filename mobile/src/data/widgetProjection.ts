import type {LocalSnapshot} from './localRefresh.ts';
import {parisBudgetDay} from './localRefresh.ts';
import {createBudgetProjection} from './bankPending.ts';
import {budgetDistribution} from './budgetDistribution.ts';
import {budgetMonthLabel,dailyBudget} from './dailyBudget.ts';
import {euroPortfolio,monthlyBudgetPortfolio} from './reservation.ts';
import {stableUi} from '../design/uiProfile.ts';
import {donutColors} from '../design/donutPalette.ts';
import {ringSegments} from '../design/chartRing.ts';
import {formatEUR} from '../domain/money.ts';
import {maskMoneyText} from '../design/privacy.ts';

export type WidgetArc={start:number;sweep:number;width:number;color:string};
export type WidgetAccount={id:string;name:string;amount:string|null;negative:boolean;bankDay:string|null;arcs:WidgetArc[];legend:{label:string;color:string;amount:string|null}[]};
export type WidgetProjection={version:1;revision:number;day:string;month:string;light:boolean;hideAmounts:boolean;primaryId:string|null;accounts:WidgetAccount[]};
/** Projection only. No raw statements, IDs of operations, mandates, tokens,
 * balances, cents or account numbers beyond the private local account handle.
 * Angles are the identical visual ring geometry as ChartRing. The launcher
 * must additionally enforce the independent per-instance opt-in to show money. */
export function widgetProjection(snapshot:LocalSnapshot,systemLight:boolean,revision:number):WidgetProjection{
 const {data,prefs,day}=snapshot,profile=stableUi(prefs),light=profile.theme==='system'?systemLight:profile.theme==='light',colors=donutColors(light),hideAmounts=profile.hideAmounts;
 const projection=createBudgetProjection(data,day,{schedule:prefs.paydaySchedule});
 const rows=monthlyBudgetPortfolio(data,day,euroPortfolio(data,day,prefs.paydaySchedule,projection)).rows;
 const visible=rows.filter(({account})=>!(prefs.hiddenAccountIds??[]).includes(account.id)&&account.id.length<=256&&(!account.id.startsWith('eb:')||Number.isFinite(Date.parse(data.bankBalanceReferences?.[account.id]?.observedAt??''))));
 const dailyRow=rows.find(x=>x.account.id===data.salary?.accountId)??rows[0];
 const month=budgetMonthLabel(day,dailyRow?dailyBudget(data,dailyRow.account.id,day,0,prefs.paydaySchedule).payday:null);
 const display=(cents:number)=>hideAmounts?null:formatEUR(cents);
 const accounts=visible.slice(0,32).map(({account})=>{
  const v=budgetDistribution(data,day,prefs.pocketRules,prefs.operationRules,prefs.paydaySchedule,account.id,projection),segments=ringSegments(v.slices.map(s=>({id:s.label,amount:s.amount,color:colors[s.label]})),v.total,87,9,5);
  const observed=data.bankBalanceReferences?.[account.id]?.observedAt;
  const bankDay=observed&&Number.isFinite(Date.parse(observed))?parisBudgetDay(new Date(observed)):null;
  return {id:account.id,name:maskMoneyText(account.name).slice(0,130),amount:display(v.remaining),negative:v.remaining<0,bankDay,
   arcs:segments.map(s=>({start:-90-s.offset/s.circumference*360,sweep:s.length/s.circumference*360,width:s.width,color:s.color})),
   legend:v.slices.map(s=>({label:s.label,color:colors[s.label],amount:display(s.amount)}))};
 });
 return {version:1,revision,day,month,light,hideAmounts,primaryId:accounts.some(a=>a.id===prefs.mainAccountId)?prefs.mainAccountId!:accounts[0]?.id??null,accounts};
}
