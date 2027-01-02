import type {LocalSnapshot} from './localRefresh.ts';
import {parisBudgetDay} from './localRefresh.ts';
import {budgetProjection,type BudgetProjection} from './bankPending.ts';
import {budgetDistribution,type BudgetSliceLabel} from './budgetDistribution.ts';
import {accountDailyBudget,accountComfortThresholds,accountRhythm,budgetPeriod,type BudgetRhythm} from './dailyBudget.ts';
import {isSavingsAccount} from './reservation.ts';
import {stableUi} from '../design/uiProfile.ts';
import {rhythmLevel,comfortLevel,type RhythmLevel,type ComfortLevel} from '../domain/budgetIndicators.ts';
import {inclusiveDays,addDays,isCivilDate} from '../domain/dates.ts';
import type {Account} from '../domain/types.ts';

const unavailable='Ce budget ne peut pas être partagé. Vérifie le compte et actualise Alfred.';
/** The 0.16.6 publication uses the same last-known bank reference as the
 * local dashboard. Its observation and value date remain explicit; a new
 * calendar day is not a new bank reading. Do not infer a balance from a
 * provider ledger with no dated, verifiable reference. */
export function datedBankReference(snapshot:LocalSnapshot,account:Account,publicationTime:Date){
 const r=snapshot.data.bankBalanceReferences?.[account.id];
 const observation=Date.parse(r?.observedAt??''),published=publicationTime.getTime();
 // OTHR denotes an amount with unknown nature, not a balance of zero.
 // Since 0.9.1 every newly imported OTHR account is excluded; switching an
 // existing reference from/to OTHR is refused. The local inclusion toggle
 // explicitly asks the owner to verify cash, and persists false only on
 // confirmation. Never infer confirmation from a missing flag or savings.
 const confirmedCash=r?.balanceType==='OTHR'&&account.type==='checking'&&account.excludedFromBudget===false;
 if(!r||!confirmedCash&&!['ITAV','CLAV','ITBD','CLBD','XPCD'].includes(r.balanceType)||!Number.isSafeInteger(r.amountCents)||Math.abs(r.amountCents)>1e12||typeof r.asOf!=='string'||!isCivilDate(r.asOf)||typeof r.observedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(r.observedAt)||!isCivilDate(r.observedAt.slice(0,10))||!Number.isFinite(observation)||!Number.isFinite(published)||observation>published||parisBudgetDay(publicationTime)!==snapshot.day)return null;
 const observedDay=parisBudgetDay(new Date(observation));
 return r.asOf<=observedDay&&observedDay<=snapshot.day&&(!confirmedCash||r.asOf===observedDay&&typeof r.referenceDateKnown==='boolean')?r:null;
}
/** Local account choices never leave the device. Earlier publications retain
 * their strict same-day rule for byte-exact reconstruction of command proof.
 * Only revision 2 passes a publicationTime to permit dated historical refs. */
export function chatGptAccounts(snapshot:LocalSnapshot,publicationTime?:Date){
 const {data,prefs,day}=snapshot;
 return data.accounts.filter(a=>{
  if(a.archivedAt||a.currency!=='EUR'||a.excludedFromBudget||isSavingsAccount(a)||a.openingDate>day||(prefs.hiddenAccountIds??[]).includes(a.id))return false;
  const ref=data.bankBalanceReferences?.[a.id];
  if(a.id.startsWith('eb:')||ref){
   if(publicationTime!==undefined){if(!datedBankReference(snapshot,a,publicationTime))return false;}
   else if(!ref||!Number.isFinite(Date.parse(ref.observedAt))||parisBudgetDay(new Date(ref.observedAt))!==day||ref.asOf>day)return false;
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
export function chatGptProjection(snapshot:LocalSnapshot,accountId:string,now:Date,projection?:BudgetProjection,datedBalances=false):ChatGptExport{
 const {data,day,prefs}=snapshot;
 if(stableUi(prefs).hideAmounts)throw Error('Désactive d’abord le masquage des montants dans Affichage.');
 if(!Number.isFinite(now.getTime())||parisBudgetDay(now)!==day||!chatGptAccounts(snapshot,datedBalances?now:undefined).some(a=>a.id===accountId))throw Error(unavailable);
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
