import type {LocalSnapshot} from './localRefresh.ts';
import type {Pocket,RecurringForecast} from '../domain/types.ts';
import {addMonths,isCivilDate,monthEnd} from '../domain/dates.ts';
import {generateOccurrences} from '../domain/forecast.ts';
import {calendarDues} from '../design/commitmentCalendar.ts';
import {budgetProjection,type BudgetProjection} from './bankPending.ts';
import {annualOutlook} from './provisions.ts';
import {legacyAvailable} from './monthly.ts';
import {estimatedPayday} from './dailyBudget.ts';
import {goalProgress} from './goals.ts';

// The current civil month plus the following twelve months, as used for
// reminder planning. Keep a compact prefix, never invent a civil date.
const lastMonth=(day:string)=>{
 const requested=addMonths(day.slice(0,7),12);
 return requested>'2199-12'?'2199-12':requested;
};
const MAX_OCCURRENCES=12;
const MAX_KEYWORDS=32;
const validMoney=(value:number)=>Number.isSafeInteger(value)&&Math.abs(value)<=1e12;

/** Read-only projection. Caller must supply a pocket already admitted to the
 * sharing scope. The helper emits only configured amounts/dates, sanitized
 * keywords when authorized, and no local identifiers. */
export function pocketDetails(snapshot:LocalSnapshot,pocket:Pocket,projection:BudgetProjection,labels:boolean,sanitize?:(value:string)=>string){
 const {data,day,prefs}=snapshot;
 const active=data.accounts.filter(a=>!a.archivedAt);
 const primary=active.find(a=>a.type==='checking'&&a.pinned)??active.find(a=>a.type==='checking')??active[0];
 const account=active.find(a=>a.id===(pocket.accountId??primary?.id));
 const rows=account&&!pocket.archivedAt&&account.currency==='EUR'&&account.openingDate<=day?[{account,view:{pockets:[pocket]}}]:[];
 const dues:{date:string;montant_centimes:number}[]=[];
 for(let month=day.slice(0,7),last=lastMonth(day);month<=last;month=addMonths(month,1)){
  for(const due of calendarDues(rows,month))if(due.date>=day)dues.push({date:due.date,montant_centimes:due.amountCents});
 }
 const contract=pocket.commitment;
 const engagement=contract?{debut:contract.firstDue,fin:contract.endDate??null,frequence:contract.frequency,intervalle:contract.interval,
  tarifs_futurs:contract.rates.filter(r=>r.from>day&&(!contract.endDate||r.from<=contract.endDate)).map(r=>({date:r.from,montant_centimes:r.amountCents}))}:null;
 // A provision is tied to the same occurrence as the first calendar entry.
 // AnnualOutlook gives the UI's reserved amount and projected shortfall at
 // échéance, not a balance that should be added to the existing reserve.
 // The old yearly calendar advances at midnight, while the list still shows
 // today's configured due; don't attribute next year's provision to today.
 const project=budgetProjection(data,day,projection,prefs.paydaySchedule);
 const next=dues[0];
 let provision:null|{reserve_centimes:number;complement_centimes:number}=null;
 if(next&&account&&pocket.budgetFrequency==='yearly'){
  const configured=prefs.paydaySchedule?.accountId===account.id?prefs.paydaySchedule:undefined;
  const projectedPay=configured?estimatedPayday(data,account.id,day,configured)?.date:undefined;
  const annual=annualOutlook(data,pocket,day,contract?0:legacyAvailable(data,pocket,day),projectedPay,configured?.dayOfMonth,project);
  if(annual?.due===next.date&&validMoney(annual.reserved)&&annual.reserved>=0&&validMoney(annual.shortfall)&&annual.shortfall>=0){
   provision={reserve_centimes:annual.reserved,complement_centimes:annual.shortfall};
  }
 }
 // A missing sanitizer fails closed, not open. Numeric-only patterns could
 // be account/card suffixes: discard rather than disclose them as merchant text.
 const rawWords=pocket.merchantPatterns??[];
 const mots_cles=labels&&sanitize?rawWords.slice(0,MAX_KEYWORDS).filter(w=>/\p{L}/u.test(w)).map(sanitize).filter(Boolean):[];
 const funding=pocket.budgetFrequency==='goal'?goalProgress(data,pocket,day,undefined,undefined,project).step:pocket.paydayFundingCents;
 return {echeances:dues.slice(0,MAX_OCCURRENCES),echeances_tronquees:dues.length>MAX_OCCURRENCES,engagement,provision,
  mots_cles,nombre_mots_cles:rawWords.length,alimentation_paie_centimes:funding!==undefined&&validMoney(funding)&&funding>=0?funding:null};
}

/** Dates and settlement status of a shared plan. Future dates use the same
 * generator as the local calendar. Past rows are only included if the caller
 * supplies the explicitly authorized history start; default to today.
 * Effective pending rows are counted in the budget by design, but are never
 * called paid here: a settlement requires an explicitly linked booked row. */
export function forecastDetails(snapshot:LocalSnapshot,plan:RecurringForecast,projection:BudgetProjection,historyStart?:string){
 const {data,day,prefs}=snapshot;
 const project=budgetProjection(data,day,projection,prefs.paydaySchedule);
 const account=data.accounts.find(a=>a.id===plan.accountId&&!a.archivedAt);
 const requested=historyStart&&isCivilDate(historyStart)&&historyStart<=day?historyStart:day;
 const from=account&&account.openingDate>requested?account.openingDate:requested;
 const history=new Set(data.bankHistoryOnlyIds??[]);
 const matched=new Set(project.booked.filter(t=>t.accountId===plan.accountId&&t.status==='booked'&&t.date<=day&&!history.has(t.id)&&t.forecastOccurrenceId).map(t=>t.forecastOccurrenceId));
 const all=generateOccurrences(plan,from,monthEnd(lastMonth(day))).map(o=>({date:o.date,montant_centimes:o.amountCents,
  statut:matched.has(o.id)?'rapprochee' as const:o.date<day?'echue' as const:'attendue' as const}));
 // Reserve the first slots for future planning. If history is authorized,
 // fill remaining slots with the most recent past occurrences (ordered).
 const upcoming=all.filter(o=>o.date>=day).slice(0,MAX_OCCURRENCES);
 const remaining=MAX_OCCURRENCES-upcoming.length;
 const past=remaining?all.filter(o=>o.date<day).slice(-remaining):[];
 return {jour_mois:plan.dayOfMonth??null,indexation_bps:plan.annualIndexationBps??null,
  occurrences:[...past,...upcoming],occurrences_tronquees:all.length>MAX_OCCURRENCES};
}
