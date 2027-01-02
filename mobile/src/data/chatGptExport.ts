import type {LocalSnapshot} from './localRefresh.ts';
import {parisBudgetDay} from './localRefresh.ts';
import {budgetProjection,type BudgetProjection} from './bankPending.ts';
import {budgetDistribution,type BudgetSliceLabel} from './budgetDistribution.ts';
import {accountDailyBudget,accountComfortThresholds,accountRhythm,budgetPeriod,type BudgetRhythm} from './dailyBudget.ts';
import {isSavingsAccount} from './reservation.ts';
import {stableUi} from '../design/uiProfile.ts';
import {rhythmLevel,comfortLevel,type RhythmLevel,type ComfortLevel} from '../domain/budgetIndicators.ts';
import {inclusiveDays,addDays} from '../domain/dates.ts';

const unavailable='Ce budget ne peut pas être partagé. Vérifie le compte et actualise Alfred.';
/** Local account choices never leave the device; no identifier or name is in
 * the projected object. A connected bank with no verified same-day balance
 * cannot be replaced with a synthetic or stale zero. */
export function chatGptAccounts(snapshot:LocalSnapshot){
 const {data,prefs,day}=snapshot;
 return data.accounts.filter(a=>{
  if(a.archivedAt||a.currency!=='EUR'||a.excludedFromBudget||isSavingsAccount(a)||a.openingDate>day||(prefs.hiddenAccountIds??[]).includes(a.id))return false;
  const ref=data.bankBalanceReferences?.[a.id];
  if(a.id.startsWith('eb:')||ref){
   if(!ref||!Number.isFinite(Date.parse(ref.observedAt))||parisBudgetDay(new Date(ref.observedAt))!==day||ref.asOf>day)return false;
  }
  return true;
 });
}
export type ChatGptExport={
 schema_version:1;devise:'EUR';genere_le:string;jour_budget:string;cycle:{debut:string;fin_exclue:string;mois:string;estime:boolean};
 disponible_centimes:number;reserves_centimes:number;depensees_centimes:number;total_donut_centimes:number;
 jours_restants:number;marge_journaliere_centimes:number;rythme_unite:BudgetRhythm;rythme:RhythmLevel['label']|null;confort:ComfortLevel|null;
 repartition:{regle:BudgetSliceLabel;centimes:number;reserves_centimes:number;depensees_centimes:number}[];
};
export function chatGptProjection(snapshot:LocalSnapshot,accountId:string,now:Date,projection?:BudgetProjection):ChatGptExport{
 const {data,day,prefs}=snapshot;
 if(stableUi(prefs).hideAmounts)throw Error('Désactive d’abord le masquage des montants dans Affichage.');
 if(!Number.isFinite(now.getTime())||parisBudgetDay(now)!==day||!chatGptAccounts(snapshot).some(a=>a.id===accountId))throw Error(unavailable);
 const view=budgetProjection(data,day,projection,prefs.paydaySchedule);
 const v=budgetDistribution(data,day,prefs.pocketRules,prefs.operationRules,prefs.paydaySchedule,accountId,view);
 const p=budgetPeriod(data,day,prefs.paydaySchedule,0,view);
 const daily=accountDailyBudget(data,accountId,day,prefs.dailyGoalEuros*100,prefs.paydaySchedule,prefs.weatherThresholds,prefs.operationRules,view);
 const days=daily.days,margin=daily.margin,cycleDays=inclusiveDays(p.from,addDays(p.end,-1));
 if(days===null||margin===null||days<1||days>366||cycleDays<1||cycleDays>366||daily.available!==v.remaining||daily.cycleStart!==p.from||daily.cycleEnd!==p.end||days!==inclusiveDays(day,addDays(p.end,-1))||p.from>day||p.end<=day||margin!==Math.floor(v.remaining/days))throw Error(unavailable);
 const repartition=v.slices.map(s=>({regle:s.label,centimes:s.amount,reserves_centimes:s.reserved,depensees_centimes:s.spent}));
 const withinBounds=(n:number)=>Number.isSafeInteger(n)&&Math.abs(n)<=1e12;
 if(![v.remaining,v.reserved,v.spent,v.total,margin,...repartition.flatMap(s=>[s.centimes,s.reserves_centimes,s.depensees_centimes])].every(withinBounds))throw Error(unavailable);
 if(repartition.reduce((n,x)=>n+x.reserves_centimes,0)!==v.reserved||repartition.reduce((n,x)=>n+x.depensees_centimes,0)!==v.spent||v.total!==v.reserved+v.spent+Math.max(0,v.remaining))throw Error(unavailable);
 return {schema_version:1,devise:'EUR',genere_le:now.toISOString(),jour_budget:day,cycle:{debut:p.from,fin_exclue:p.end,mois:p.month,estime:p.estimated},
 disponible_centimes:v.remaining,reserves_centimes:v.reserved,depensees_centimes:v.spent,total_donut_centimes:v.total,jours_restants:days,marge_journaliere_centimes:margin,
 rythme_unite:accountRhythm(prefs,accountId),rythme:rhythmLevel(daily.weather?.ratio??null,margin,prefs.weatherThresholds)?.label??null,confort:comfortLevel(margin,accountComfortThresholds(prefs,accountId)),repartition};
}
