import {commitmentActive,commitmentOccurrences,commitmentAnnualProvision,commitmentReferenceCost} from './commitments.ts';
import type {AlfredData,AlfredRepository} from './repositories.ts';
import type {Salary} from './budgetTools.ts';
import {assertCents} from '../domain/money.ts';
import {assertCivilDate,inclusiveDays,addDays,monthKeyOf,monthStart,addMonths,dateInMonth} from '../domain/dates.ts';
import {budgetTransactions,pendingPreviousIds,pendingDisplay,budgetProjection,type BudgetProjection} from './bankPending.ts';
import {reservationView} from './reservation.ts';
import {lastPay,annualInstalment} from './provisions.ts';
import {weatherForRatio,validWeatherThresholds,type WeatherThresholds} from '../domain/budget.ts';
import {DEFAULT_COMFORT_THRESHOLDS,validComfortThresholds,type ComfortThresholds} from '../domain/budgetIndicators.ts';
import {nextBoundary} from '../domain/calendar.ts';
import {inferFundsMonth} from '../domain/period.ts';
import {generateOccurrences} from '../domain/forecast.ts';
import {envelopeFigures,rawFunding,planMonthly} from './monthly.ts';
import type {Transaction} from '../domain/types.ts';
import {matchingPrefs,validMatcher,validCategory,type MatchingPrefs} from './operationMatching.ts';
export type PaydaySchedule={accountId:string;dayOfMonth:number;linkedCreditId?:string};
export type PaydayPeriodChoice={day:string;month:string;inCurrent:boolean};
export const budgetRules=['Besoins','Envies','Épargne','Dette'] as const;
export type BudgetRule=typeof budgetRules[number];
export type BudgetRhythm='day'|'week';
export const rhythmDays=(unit:BudgetRhythm|undefined)=>unit==='week'?7:1;
/** Rate for display only; never used in balance, weather or goal arithmetic. */
export const rhythmRate=(daily:number,unit:BudgetRhythm|undefined)=>Math.floor(daily*rhythmDays(unit));
import {validUiProfile,readableUiProfile,stableUi,type UiProfile} from '../design/uiProfile.ts';
export type BudgetPrefs=Partial<MatchingPrefs>&{uiProfile?:UiProfile;mainAccountId?:string;budgetRhythm?:BudgetRhythm;accountRhythms?:Record<string,BudgetRhythm>;accountRhythmPockets?:Record<string,string>;weatherThresholds?:WeatherThresholds;accountComfortThresholds?:Record<string,ComfortThresholds>;dailyGoalEuros:number;forecastHorizonMonths:number;lightTheme?:boolean;hideAmounts?:boolean;hideNavLabels?:boolean;transLimit?:number;pocketRules?:Record<string,BudgetRule>;operationRules?:Record<string,BudgetRule>;hiddenAccountIds?:string[];duplicateSavingsIds?:string[];paydaySchedule?:PaydaySchedule};
export function validPaydaySchedule(s:unknown):s is PaydaySchedule {
 const v=s as PaydaySchedule|null;return !!v&&typeof v.accountId==="string"&&!!v.accountId&&Number.isInteger(v.dayOfMonth)&&v.dayOfMonth>=1&&v.dayOfMonth<=31&&(v.linkedCreditId===undefined||typeof v.linkedCreditId==="string");
}
const rhythmId=(id:unknown):id is string=>typeof id==='string'&&id.length>0&&id.length<200;
const defaults:BudgetPrefs={dailyGoalEuros:0,forecastHorizonMonths:3};
function parsePrefs(json:string|null):Record<string,unknown>{
 try{const x=json?JSON.parse(json):{};return x&&typeof x==='object'&&!Array.isArray(x)?x:{};}catch{return {};}
}
export function budgetPrefs(json:string|null):BudgetPrefs{
 const x=parsePrefs(json),v={...defaults};
 if(typeof x.dailyGoalEuros==='number'&&Number.isSafeInteger(x.dailyGoalEuros)&&x.dailyGoalEuros>=0&&Number.isSafeInteger(x.dailyGoalEuros*100))v.dailyGoalEuros=x.dailyGoalEuros;
 if(typeof x.forecastHorizonMonths==='number'&&Number.isInteger(x.forecastHorizonMonths)&&x.forecastHorizonMonths>=1&&x.forecastHorizonMonths<=24)v.forecastHorizonMonths=x.forecastHorizonMonths;
 if(x.budgetRhythm==='day'||x.budgetRhythm==='week')v.budgetRhythm=x.budgetRhythm;
 if(x.accountRhythms&&typeof x.accountRhythms==='object'&&!Array.isArray(x.accountRhythms))v.accountRhythms=Object.fromEntries(Object.entries(x.accountRhythms).filter(([id,r])=>id.length>0&&id.length<200&&(r==='day'||r==='week'))) as Record<string,BudgetRhythm>;
 if(x.accountRhythmPockets&&typeof x.accountRhythmPockets==='object'&&!Array.isArray(x.accountRhythmPockets))v.accountRhythmPockets=Object.fromEntries(Object.entries(x.accountRhythmPockets).filter(([id,p])=>rhythmId(id)&&rhythmId(p))) as Record<string,string>;
 if(validWeatherThresholds(x.weatherThresholds))v.weatherThresholds=x.weatherThresholds;
 if(x.accountComfortThresholds&&typeof x.accountComfortThresholds==='object'&&!Array.isArray(x.accountComfortThresholds))v.accountComfortThresholds=Object.fromEntries(Object.entries(x.accountComfortThresholds).filter(([id,t])=>id.length>0&&id.length<200&&validComfortThresholds(t))) as Record<string,ComfortThresholds>;
 if(typeof x.mainAccountId==='string'&&x.mainAccountId.length>0&&x.mainAccountId.length<200)v.mainAccountId=x.mainAccountId;
 const ui=readableUiProfile(x.uiProfile);if(ui)v.uiProfile=stableUi({uiProfile:ui});
 if(typeof x.lightTheme==="boolean")v.lightTheme=x.lightTheme;
 if(typeof x.hideAmounts==="boolean")v.hideAmounts=x.hideAmounts;
 if(typeof x.hideNavLabels==="boolean")v.hideNavLabels=x.hideNavLabels;
 if(typeof x.transLimit==="number"&&Number.isInteger(x.transLimit)&&x.transLimit>=1&&x.transLimit<=10)v.transLimit=x.transLimit;
 if(x.pocketRules&&typeof x.pocketRules==="object"&&!Array.isArray(x.pocketRules))v.pocketRules=Object.fromEntries(Object.entries(x.pocketRules).filter(([id,value])=>id.length>0&&id.length<200&&budgetRules.includes(value as BudgetRule))) as Record<string,BudgetRule>;
 if(x.operationRules&&typeof x.operationRules==='object'&&!Array.isArray(x.operationRules))v.operationRules=Object.fromEntries(Object.entries(x.operationRules).filter(([id,value])=>id.length>0&&id.length<400&&budgetRules.includes(value as BudgetRule))) as Record<string,BudgetRule>;
 if(Array.isArray(x.hiddenAccountIds))v.hiddenAccountIds=[...new Set(x.hiddenAccountIds.filter((id):id is string=>typeof id==="string"&&id.length>0&&id.length<200))];
 if(Array.isArray(x.duplicateSavingsIds))v.duplicateSavingsIds=[...new Set(x.duplicateSavingsIds.filter((id):id is string=>typeof id==='string'&&id.length>0&&id.length<200&&!id.startsWith('eb:')))];
 if(validPaydaySchedule(x.paydaySchedule))v.paydaySchedule=x.paydaySchedule;
 const matching=matchingPrefs(x);if(matching.operationMatchers.length)v.operationMatchers=matching.operationMatchers;if(matching.matchingReviewIds.length)v.matchingReviewIds=matching.matchingReviewIds;if(matching.operationCategories.length)v.operationCategories=matching.operationCategories;return v;
}
export async function saveBudgetPrefs(r:AlfredRepository,patch:Partial<BudgetPrefs>){
 if(patch.uiProfile!==undefined&&!validUiProfile(patch.uiProfile))throw Error('Profil de présentation invalide.');
 if(patch.budgetRhythm!==undefined&&patch.budgetRhythm!=='day'&&patch.budgetRhythm!=='week')throw Error('Rythme budgétaire invalide.');
 if(patch.accountRhythms!==undefined&&(!patch.accountRhythms||Array.isArray(patch.accountRhythms)||Object.entries(patch.accountRhythms).some(([id,r])=>!id||id.length>=200||r!=='day'&&r!=='week')))throw Error('Rythme par compte invalide.');
 if(patch.accountRhythmPockets!==undefined&&(!patch.accountRhythmPockets||typeof patch.accountRhythmPockets!=='object'||Array.isArray(patch.accountRhythmPockets)||Object.entries(patch.accountRhythmPockets).some(([id,p])=>!rhythmId(id)||!rhythmId(p))))throw Error('Pochette de rythme invalide.');
 if(patch.accountComfortThresholds!==undefined&&(!patch.accountComfortThresholds||typeof patch.accountComfortThresholds!=='object'||Array.isArray(patch.accountComfortThresholds)||Object.entries(patch.accountComfortThresholds).some(([id,t])=>!id||id.length>=200||!validComfortThresholds(t))))throw Error('Paliers de confort invalides.');
 if(patch.weatherThresholds!==undefined&&!validWeatherThresholds(patch.weatherThresholds))throw Error('Les paliers doivent être strictement croissants entre 0 et 1000 %.'); 
 if(patch.mainAccountId!==undefined&&(typeof patch.mainAccountId!=='string'||!patch.mainAccountId||patch.mainAccountId.length>=200||!(await r.loadAll()).accounts.some(a=>a.id===patch.mainAccountId&&!a.archivedAt&&a.currency==='EUR'&&a.type==='checking')))throw Error('Compte principal invalide.');
 if(patch.dailyGoalEuros!==undefined&&(!Number.isSafeInteger(patch.dailyGoalEuros)||patch.dailyGoalEuros<0||!Number.isSafeInteger(patch.dailyGoalEuros*100)))throw Error('Objectif journalier invalide.');
 if(patch.forecastHorizonMonths!==undefined&&(!Number.isInteger(patch.forecastHorizonMonths)||patch.forecastHorizonMonths<1||patch.forecastHorizonMonths>24))throw Error('Choisis entre 1 et 24 mois.');
 if(patch.hiddenAccountIds!==undefined&&(!Array.isArray(patch.hiddenAccountIds)||patch.hiddenAccountIds.some(id=>typeof id!=="string"||!id||id.length>=200)))throw Error("Liste de comptes invalide.");
 if(patch.duplicateSavingsIds!==undefined&&(!Array.isArray(patch.duplicateSavingsIds)||patch.duplicateSavingsIds.some(id=>typeof id!=='string'||!id||id.length>=200||id.startsWith('eb:'))))throw Error('Liste de doublons invalide.');
 if(patch.operationRules!==undefined&&Object.entries(patch.operationRules).some(([id,value])=>!id||id.length>=400||!budgetRules.includes(value)))throw Error('Règle budgétaire invalide.');
 if(patch.pocketRules!==undefined&&Object.entries(patch.pocketRules).some(([id,value])=>!id||id.length>=200||!budgetRules.includes(value)))throw Error("Règle budgétaire invalide.");
 if(patch.transLimit!==undefined&&(!Number.isInteger(patch.transLimit)||patch.transLimit<1||patch.transLimit>10))throw Error("Choisis 1 à 10 opérations.");
 if(patch.hideAmounts!==undefined&&typeof patch.hideAmounts!=="boolean"||patch.hideNavLabels!==undefined&&typeof patch.hideNavLabels!=="boolean")throw Error("Préférence invalide.");
 if(patch.lightTheme!==undefined&&typeof patch.lightTheme!=="boolean")throw Error("Thème invalide.");
 if(patch.paydaySchedule!==undefined&&!validPaydaySchedule(patch.paydaySchedule))throw Error("Jour de paie invalide (1 à 31).");
 if(patch.operationMatchers!==undefined&&(!Array.isArray(patch.operationMatchers)||patch.operationMatchers.some(x=>!validMatcher(x))||new Set(patch.operationMatchers.map(x=>x.id)).size!==patch.operationMatchers.length))throw Error('Règles de rapprochement invalides.');
 if(patch.operationCategories!==undefined&&(!Array.isArray(patch.operationCategories)||patch.operationCategories.some(x=>!validCategory(x))))throw Error('Catégorie invalide.');
 if(patch.matchingReviewIds!==undefined&&(!Array.isArray(patch.matchingReviewIds)||patch.matchingReviewIds.some(x=>typeof x!=='string'||!x||x.length>400)))throw Error('Vérification invalide.');
 const previous=parsePrefs(await r.getPreferencesJson());
 const next={...previous,...patch};if(validUiProfile(next.uiProfile))next.uiProfile=stableUi({uiProfile:next.uiProfile});
 await r.setPreferencesJson(JSON.stringify(next));
}
/** Prepare a single validated preference update for an atomic envelope write. */
export function pocketRulePreferences(json:string|null,id:string,rule:BudgetRule|undefined):string|undefined{
 if(!id||id.length>=200||rule!==undefined&&!budgetRules.includes(rule))throw Error('Règle budgétaire invalide.');
 const pocketRules={...budgetPrefs(json).pocketRules};
 if(pocketRules[id]===rule)return undefined;
 if(rule)pocketRules[id]=rule;else delete pocketRules[id];
 return JSON.stringify({...parsePrefs(json),pocketRules});
}
/** Persist the payroll account, amount and matching schedule together. The
 * current linked credit survives day changes on the same account. */
export async function saveSalaryConfiguration(r:AlfredRepository,salary:Salary,schedule:PaydaySchedule){
 if(!validPaydaySchedule(schedule)||schedule.accountId!==salary.accountId)throw Error('Jour de paie invalide (1 à 31).');
 const raw=await r.getPreferencesJson(),prior=budgetPrefs(raw).paydaySchedule;
 const linked=prior?.accountId===salary.accountId?prior.linkedCreditId:undefined;
 if(schedule.linkedCreditId!==undefined&&schedule.linkedCreditId!==linked)throw Error('Utilise le rapprochement de paie pour associer un crédit.');
 const next={accountId:salary.accountId,dayOfMonth:schedule.dayOfMonth,...(linked?{linkedCreditId:linked}:{})};
 await r.saveSalaryConfiguration(salary,JSON.stringify({...parsePrefs(raw),paydaySchedule:next}));
}
/** All explicitly confirmed/linked pay identities, including the legacy flag. */
export function salaryCreditIds(data:AlfredData,schedule?:PaydaySchedule){
 const ids=new Set(data.transactions.filter(t=>t.payConfirmed).map(t=>t.id));
 for(const event of data.renewals??[])if(event.salaryCreditId)ids.add(event.salaryCreditId);
 if(schedule?.linkedCreditId)ids.add(schedule.linkedCreditId);
 return ids;
}
/** An imported booked credit is a fact, never a new transaction or provisioning event. */
export function eligibleSalaryCredit(data:AlfredData,accountId:string,id:string,day:string){
 return data.salary?.accountId===accountId?data.transactions.find(t=>t.id===id&&t.accountId===accountId&&t.source==='bank'&&t.status==='booked'&&t.amountCents>0&&!t.forecastOccurrenceId&&t.date<=day):undefined;
}
/** Only a suggestion. Label evidence plus amount similarity, within the last
 * 45 days. Ordinary positive transfers are never classified automatically. */
export function suggestedSalaryCredit(data:AlfredData,day:string,schedule?:PaydaySchedule){
 const salary=data.salary;if(!salary||salary.monthlyCents<=0)return null;
 const linked=schedule?.accountId===salary.accountId&&schedule.linkedCreditId?eligibleSalaryCredit(data,salary.accountId,schedule.linkedCreditId,day):undefined;
 const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 return data.transactions.filter(t=>t.accountId===salary.accountId&&t.source==="bank"&&t.status==="booked"&&t.amountCents>0&&!t.forecastOccurrenceId&&t.date<=day&&t.date>=addDays(day,-44)&&!data.renewals?.some(e=>e.historicalCreditDay&&e.salaryCreditId===t.id)&&(!linked||t.date>linked.date)&&Math.abs(t.amountCents-salary.monthlyCents)<=salary.monthlyCents*.15&&( /\b(salaire|paie|paye|remuneration)\b/.test(normalize(t.label))||(linked&&normalize(t.label)===normalize(linked.label)))).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id))[0]??null;
}
export async function associateSalaryCredit(r:AlfredRepository,id:string,accountId:string,day:string,dayOfMonth:number){
 const data=await r.loadAll(),credit=eligibleSalaryCredit(data,accountId,id,day);
 if(!credit)throw Error('Choisis un crédit bancaire confirmé du compte de paie.');
 await saveBudgetPrefs(r,{paydaySchedule:{accountId,dayOfMonth,linkedCreditId:credit.id}});
}
/** Plan only the actual current salary cycle, not an arbitrary historical credit.
 * Older already confirmed periods keep their snapshot; the same booked credit may
 * be selected again to edit the normal payday without provisioning twice. */
export function previewSalaryAssociation(data:AlfredData,id:string,accountId:string,day:string,dayOfMonth:number,currentSchedule?:PaydaySchedule){
 const credit=eligibleSalaryCredit(data,accountId,id,day);
 if(!credit||!Number.isInteger(dayOfMonth)||dayOfMonth<1||dayOfMonth>31)throw Error('Choisis un crédit bancaire confirmé et un jour de paie valide.');
 const schedule={accountId,dayOfMonth,linkedCreditId:id};
 let until=dateInMonth(monthKeyOf(credit.date),dayOfMonth);
 if(credit.date>=addDays(until,-10))until=dateInMonth(addMonths(monthKeyOf(until),1),dayOfMonth);
 const month=monthKeyOf(until);
 const events=(data.renewals??[]).filter(e=>e.accountId===accountId);
 const matches=events.filter(e=>e.salaryCreditId===id||e.month===month||e.day===credit.date);
 if(matches.length>1)throw Error('Plusieurs périodes correspondent : vérifie la paie associée.');
 const prior=matches[0];
 const currentCycle=budgetCycle(data,accountId,day,undefined);
 const historical=(prior?.until??until)<=day||!!events.some(e=>e!==prior&&!e.historicalOnly&&(e.month>month||e.day>credit.date));
 const previouslyLinked=currentSchedule?.accountId===accountId&&currentSchedule.linkedCreditId?eligibleSalaryCredit(data,accountId,currentSchedule.linkedCreditId,day):undefined;
 const legacyLinked=prior?.day===credit.date&&previouslyLinked?.date===prior.day?previouslyLinked.id:undefined;
 if((prior?.salaryCreditId&&prior.salaryCreditId!==id)||(legacyLinked&&legacyLinked!==id))throw Error('Cette période est déjà liée à une autre paie.');
 if(historical){
   // Historical association is a documentary boundary, never new provisioning.
   // Preserve original snapshots, including their actual day, for pocket replay.
   if(prior?.salaryCreditId===id&&prior.historicalCreditDay===credit.date)return {schedule,event:null,kind:'historical' as const,month:prior.month,until:prior.historicalUntil??prior.until??until,day:credit.date,available:reservationView(data,accountId,day).unallocatedCents};
   if(events.some(e=>e!==prior&&(e.historicalCreditDay??e.day)===credit.date))throw Error('Une autre période commence déjà ce jour.');
   const expectedEnd=prior?.until??until;
   const nextActual=events.filter(e=>e!==prior&&!e.historicalOnly&&e.day>credit.date&&e.day>=addDays(expectedEnd,-10)&&e.day<=addDays(expectedEnd,10)).sort((a,b)=>a.day.localeCompare(b.day))[0];
   const end=nextActual?.day??expectedEnd;
   if(credit.date>=end||end>day||currentCycle&&credit.date>=currentCycle.start)throw Error('Cette paie doit appartenir à un cycle terminé.');
   const previousToday=prior?.day===credit.date?prior.previousToday:data.transactions.filter(t=>t.accountId===accountId&&t.date===credit.date&&t.amountCents<0).map(t=>t.id);
   const event=prior?{...prior,salaryCreditId:id,historicalCreditDay:credit.date,historicalUntil:end,historicalPreviousToday:previousToday}:{accountId,month,day:credit.date,until:end,salaryCreditId:id,historicalCreditDay:credit.date,historicalPreviousToday:previousToday,historicalOnly:true,previousToday:[],pockets:[]};
   return {schedule,event,kind:'historical' as const,month:event.month,until:end,day:credit.date,available:reservationView(data,accountId,day).unallocatedCents};
 }
 if(prior?.until){
   if(prior.day===credit.date)return {schedule,event:prior.salaryCreditId?null:{...prior,salaryCreditId:id},kind:'already' as const,month:prior.month,until:prior.until,day:prior.day,available:reservationView(data,accountId,day,schedule).unallocatedCents};
   if(prior.month!==month||credit.date>prior.day||prior.day>day||data.bankHistoryOnlyIds?.includes(id)||credit.date<(data.accounts.find(a=>a.id===accountId)?.openingDate??credit.date)||events.some(e=>e!==prior&&(e.month>=prior.month||e.day>=credit.date)))throw Error('Cette paie ne peut pas corriger la période actuelle sans toucher à son historique.');
   // Rebase monthly opening snapshots without funding any pocket again.
   // Preserve the actual confirmation timestamp and already reserved annual/goal amounts.
   const event={...prior,day:credit.date,salaryCreditId:id,provisionedOn:prior.provisionedOn??prior.day,
     provisionPreviousToday:prior.provisionPreviousToday??prior.previousToday,
     previousToday:data.transactions.filter(t=>t.accountId===accountId&&t.date===credit.date&&t.amountCents<0).map(t=>t.id),
     pockets:prior.pockets.map(p=>{const raw=rawFunding(data,p.id,credit.date);return {...p,rawFunding:raw,target:assertCents(p.target-p.rawFunding+raw)};})};
   const after={...data,renewals:(data.renewals??[]).map(e=>e===prior?event:e)};
   return {schedule,event,kind:'repair' as const,month:prior.month,until:prior.until,day:credit.date,available:reservationView(after,accountId,day,schedule).unallocatedCents};
 }
 const isCurrent=until>day&&!data.bankHistoryOnlyIds?.includes(id)&&credit.date>=(data.accounts.find(a=>a.id===accountId)?.openingDate??credit.date)&&!data.renewals?.some(e=>e.accountId===accountId&&(e.day>credit.date||e.month>month));
 if(!isCurrent)throw Error('Cette opération ne correspond pas au cycle actuel : les provisions passées ne seront pas recréées.');
 const event=planMonthly(data,accountId,prior?.day??credit.date,prior?.month??month,until,{id,confirmedOn:day});
 const after=event?{...data,renewals:[...(data.renewals??[]).filter(e=>e.accountId!==accountId||e.month!==event.month),event]}:data;
 return {schedule,event,kind:'new' as const,month:prior?.month??month,until,day:prior?.day??credit.date,available:reservationView(after,accountId,day,schedule).unallocatedCents};
}
export async function confirmLinkedSalary(r:AlfredRepository,id:string,accountId:string,day:string,dayOfMonth:number){
 const raw=await r.getPreferencesJson();
 const preview=previewSalaryAssociation(await r.loadAll(),id,accountId,day,dayOfMonth,budgetPrefs(raw).paydaySchedule);
 const previous=parsePrefs(raw);
 await r.saveSalaryAssociation(preview.event,JSON.stringify(preview.kind==='historical'?previous:{...previous,paydaySchedule:preview.schedule}));
}
/**
 * A pay schedule is not an account credit or a pocket renewal.
 * The current cycle can be derived read-only from a confirmed horizon, a
 * configured day, a specifically linked salary, or a strong salary suggestion.
 * No guess from amount alone. If no day exists, use the original GAS calendar
 * month as an explicitly labelled reference, never a fictional payday.
 */
export function budgetCycle(data:AlfredData,accountId:string,day:string,schedule?:PaydaySchedule){
 assertCivilDate(day);
 if(data.salary?.accountId!==accountId)return null;
 const pay=lastPay(data,accountId,day),configured=validPaydaySchedule(schedule)&&schedule.accountId===accountId?schedule:undefined;
 const linked=configured?.linkedCreditId?eligibleSalaryCredit(data,accountId,configured.linkedCreditId,day):undefined;
 const suggested=suggestedSalaryCredit(data,day,schedule);
 const evidence=linked&&(!suggested||linked.date>=suggested.date)?linked:suggested?.accountId===accountId?suggested:undefined;
 if(pay?.until&&pay.until>day&&(!linked||linked.date<=pay.day)){
  // An unconfirmed suggestion cannot replace a manually confirmed horizon.
  return {start:pay.day,end:pay.until,payday:pay.until,estimated:false,kind:'confirmed' as const,linked:linked&&linked.date>=addDays(pay.day,-10)?linked:undefined,suggested:undefined};
 }
 const anchor=configured?.dayOfMonth??(pay?.until?Number(pay.until.slice(8)):pay?Number(pay.day.slice(8)):evidence?Number(evidence.date.slice(8)):undefined);
 if(!anchor){
  return {start:monthStart(monthKeyOf(day)),end:monthStart(addMonths(monthKeyOf(day),1)),payday:null,estimated:true,kind:'calendar' as const,linked:undefined,suggested:undefined};
 }
 let end=dateInMonth(monthKeyOf(day),anchor);
 if(end<=day)end=dateInMonth(addMonths(monthKeyOf(day),1),anchor);
 // Salary may arrive early (weekend/holiday). A known linked credit, or
 // strong labelled suggestion, within ten days of the upcoming same-month
 // payday is evidence for an estimated cycle already begun.
 if(evidence&&monthKeyOf(evidence.date)===monthKeyOf(end)&&evidence.date>=addDays(end,-10)&&evidence.date<end){
  end=dateInMonth(addMonths(monthKeyOf(end),1),anchor);
 }
 const plannedStart=dateInMonth(addMonths(monthKeyOf(end),-1),anchor);
 const relevant=evidence&&evidence.date>=addDays(plannedStart,-10)&&evidence.date<=day&&evidence.date<end?evidence:undefined;
 const start=relevant?.date??plannedStart;
 return {start,end,payday:end,estimated:true,kind:!configured&&!pay&&relevant&&relevant.id===suggested?.id?'suggestion' as const:'schedule' as const,linked:relevant&&relevant.id===linked?.id?linked:undefined,suggested:relevant&&relevant.id===suggested?.id?suggested:undefined};
}
export function estimatedPayday(data:AlfredData,accountId:string,day:string,schedule?:PaydaySchedule){
 const cycle=budgetCycle(data,accountId,day,schedule);
 return cycle?.payday?{date:cycle.payday,estimated:cycle.estimated}:null;
}
/** Shared portfolio cycle. Walk backwards from the current real/estimated
 * start, never select future transactions, and use recorded same-day markers
 * to assign the earlier debits to the preceding period. */
export function budgetPeriod(data:AlfredData,day:string,schedule?:PaydaySchedule,offset=0,projection?:BudgetProjection){
 const salaryAccount=data.salary?.accountId;
 const id=salaryAccount&&data.accounts.some(a=>a.id===salaryAccount&&!a.archivedAt&&a.currency==='EUR'&&!a.excludedFromBudget&&a.type!=='regulated_savings'&&a.type!=='bank_savings')?salaryAccount:undefined;
 const at=(d:string)=>id?budgetCycle(data,id,d,schedule):null;
 let reference=day,cycle=at(reference);
 let from=cycle?.start??monthStart(monthKeyOf(reference)),end=cycle?.end??monthStart(addMonths(monthKeyOf(reference),1));
 let historical:import('./monthly.ts').MonthlyRenewal|undefined;
 for(let step=0;step<offset;step++){
  end=from;reference=addDays(from,-1);cycle=at(reference);
  // A past explicitly identified salary beats an estimated date, bounded by
  // the next already selected cycle. Never change current or provisioning.
  historical=(data.renewals??[]).filter(e=>e.accountId===id&&e.historicalCreditDay&&e.historicalCreditDay<end&&e.until&&(e.historicalUntil??e.until)>=addDays(end,-10)&&(e.historicalUntil??e.until)<=addDays(end,10)).sort((a,b)=>b.historicalCreditDay!.localeCompare(a.historicalCreditDay!))[0];
  const start=historical?.historicalCreditDay??cycle?.start??monthStart(monthKeyOf(reference));
  from=start<end?start:reference;
 }
 const event=cycle?.kind==='confirmed'&&id?lastPay(data,id,reference):undefined;
 const previousIds=new Set([...(historical?.historicalPreviousToday??(event?.day===from?event.previousToday:[])),...pendingPreviousIds(data,id,from,historical?.month??event?.month??'',projection)]);
 const closingEvent=(data.renewals??[]).find(e=>e.accountId===id&&(e.historicalCreditDay??e.day)===end);
 const closingIds=new Set([...(closingEvent?.historicalPreviousToday??closingEvent?.previousToday??[]),...pendingPreviousIds(data,id,end,closingEvent?.month??'',projection)]);
 const month=historical?.month??event?.month??(cycle&&cycle.kind!=='calendar'?monthKeyOf(cycle.end):monthKeyOf(from));
 return {from,end,month,estimated:historical?false:cycle?.estimated??true,calendar:!historical&&(!cycle||cycle.kind==='calendar'),previousIds,closingIds};
}
export function inBudgetPeriod(period:ReturnType<typeof budgetPeriod>,t:{id:string;date:string},today:string){
 return t.date<=today&&!(t.date===period.from&&period.previousIds.has(t.id))&&t.date>=period.from&&(t.date<period.end||t.date===period.end&&period.closingIds.has(t.id));
}
/** Only a recorded pay boundary is editable. Dates from Enable Banking have
 * no time of day: this is a local allocation choice, not a change to the posting.
 * Use the same previousToday snapshot in monthly envelopes and budgetPeriod. */
export function paydayExpenseBoundary(data:AlfredData,t:Transaction,today:string){
 const p=t.status==='pending'?pendingDisplay(data).find(x=>x.id===t.id&&!x.ignored):undefined;
 if((t.status!=='booked'&&!p)||t.amountCents>=0||t.date>today||(!p&&!data.transactions.some(x=>x.id===t.id&&x.accountId===t.accountId))||data.bankInternalMovements?.some(x=>x.id===t.id))return null;
 const a=data.accounts.find(x=>x.id===t.accountId&&!x.archivedAt&&x.currency==='EUR');
 if(!a||t.forecastOccurrenceId&&data.recurring.some(f=>f.kind==='transfer'&&t.forecastOccurrenceId!.startsWith(f.id+'@')))return null;
 const events=(data.renewals??[]).filter(e=>e.accountId===t.accountId&&(e.historicalCreditDay??e.day)===t.date&&e.until);
 if(events.length!==1)return null;
 const event=events[0]!,historical=event.historicalCreditDay===t.date&&(event.historicalUntil??event.until!)<=today;
 if(!historical&&(t.date<a.openingDate||data.bankHistoryOnlyIds?.includes(t.id)))return null;
 const decision=p?.edit?.classification?.cycle;
 return {event,day:t.date,historical,inCurrent:decision?.day===t.date&&decision.month===event.month?decision.inCurrent:!(historical?event.historicalPreviousToday??[]:event.previousToday).includes(t.id)};
}
export function paydayExpensePeriodUpdate(data:AlfredData,id:string,accountId:string,payDay:string,targetMonth:string,today:string,inCurrent:boolean){
 const t=data.transactions.find(x=>x.id===id&&x.accountId===accountId);
 const boundary=t?paydayExpenseBoundary(data,t,today):null;
 if(!boundary||boundary.day!==payDay||boundary.event.month!==targetMonth||typeof inCurrent!=='boolean')throw Error('La période de paie a changé. Vérifie le classement.');
 if(inCurrent===boundary.inCurrent)return null;
 const e=boundary.event,previous=boundary.historical?e.historicalPreviousToday??[]:e.previousToday,previousToday=inCurrent?previous.filter(x=>x!==id):[...previous,id];
 // If provisioning occurred on another day, its actual ordering remains intact.
 return boundary.historical?{...e,historicalPreviousToday:previousToday}:{...e,previousToday};
}
export async function setPaydayExpensePeriod(r:AlfredRepository,id:string,accountId:string,payDay:string,targetMonth:string,today:string,inCurrent:boolean){
 const next=paydayExpensePeriodUpdate(await r.loadAll(),id,accountId,payDay,targetMonth,today,inCurrent);
 if(next)await r.saveSalaryAssociation(next,(await r.getPreferencesJson())??'{}');
}
/** Original GAS baseline adapted to the single-pochette budget model: initial
 * cycle income less the cycle's budgets/provisions, not today's residual
 * pocket balances. A confirmed period uses its recorded amounts where
 * available; otherwise the configured budget is an explicit estimate.
 * No accumulated bank balance is treated as salary. No writes or new credits. */
function initialCycleBudget(data:AlfredData,accountId:string,day:string,cycle:Pick<NonNullable<ReturnType<typeof budgetCycle>>,"start"|"end"|"kind"|"linked">,projection?:BudgetProjection,receivedIncome?:number){
 const salary=data.salary?.accountId===accountId?data.salary.monthlyCents:0, v=reservationView(data,accountId,day,undefined,projection);
 const received=cycle.linked?.amountCents, income=receivedIncome??received??salary;
 const event=lastPay(data,accountId,day),confirmed=cycle.kind==='confirmed'&&event?.day===cycle.start?event:undefined;
 const fundsMonth=confirmed?.month??inferFundsMonth(cycle.start);
 let planned=0;
 for(const p of v.pockets){
  const budget=p.budgetCents??rawFunding(data,p.id,day);
  let cost=0;
  if(p.commitment&&commitmentActive(p,day)){
   if(receivedIncome!==undefined){
    cost=p.commitment.frequency==='yearly'?confirmed?.annual?.find(x=>x.id===p.id)?.amount??commitmentReferenceCost(data,p,cycle.start,cycle.end,day,projection):commitmentReferenceCost(data,p,cycle.start,cycle.end,day,projection);
   }else{
    const c=p.commitment,from=cycle.start>(c.since??c.rates[0]!.from)?cycle.start:(c.since??c.rates[0]!.from);
    const due=commitmentOccurrences(c,from,addDays(cycle.end,-1)).reduce((n,x)=>assertCents(n+x.amountCents),0);
    cost=c.frequency==='yearly'?confirmed?.annual?.find(x=>x.id===p.id)?.amount??commitmentAnnualProvision(data,p,day,fundsMonth,cycle.end)?.amount??due:due;
   }
  }else if(p.budgetFrequency==='monthly')cost=confirmed?.pockets.find(x=>x.id===p.id)?.target??budget;
  else if(p.budgetFrequency==='weekly'){
   if(p.schedule&&p.schedule.since<cycle.end){
    const from=p.schedule.since>cycle.start?p.schedule.since:cycle.start;
    let weeks=1;for(let at=nextBoundary(p.schedule,from);at<cycle.end;at=nextBoundary(p.schedule,at))weeks++;
    cost=assertCents(budget*weeks);
   }else if(!p.schedule)cost=Math.max(0,budget);
  }else if(p.budgetFrequency==='yearly'){
   cost=confirmed?.annual?.find(x=>x.id===p.id)?.amount??annualInstalment(budget,fundsMonth);
  }else if(p.budgetFrequency==='goal'){
   cost=confirmed?.goals?.find(x=>x.id===p.id)?.amount??((p.paydayFundingCents??0)>0?Math.min(p.paydayFundingCents!,Math.max(0,(p.targetCents??0)-envelopeFigures(data,p,cycle.start).left)):0);
  }else{
   // A one-off pocket is charged only for net funding during this cycle,
   // not its accumulated historical reserves from earlier cycles.
   cost=Math.max(0,data.allocations.filter(a=>a.pocketId===p.id&&a.date>=cycle.start&&a.date<=day).reduce((n,a)=>assertCents(n+a.amountCents),0));
  }
  planned=assertCents(planned+Math.max(0,cost));
 }
 // Explicitly planned exceptional cashflows are part of the opening plan,
 // whether realized or not. Do not separately count unrelated bank credits,
 // which could be salary or a transfer.
 const linked=budgetTransactions(data,day,projection).filter(t=>t.status==='booked'&&t.date<=day&&!data.bankHistoryOnlyIds?.includes(t.id));
 const matched=new Set(linked.map(t=>t.forecastOccurrenceId));
 const priorExpenses=receivedIncome===undefined?new Set():new Set(linked.filter(t=>t.accountId===accountId&&t.amountCents<0&&t.date<cycle.start&&!data.bankInternalMovements?.some(x=>x.id===t.id)).map(t=>t.forecastOccurrenceId));
 const extra=data.recurring.filter(f=>f.id.startsWith('flow-')&&f.accountId===accountId&&f.kind!=='transfer'&&!f.pocketId)
  .flatMap(f=>generateOccurrences(f,cycle.start,addDays(cycle.end,-1))).filter(o=>o.amountCents<0&&!priorExpenses.has(o.id)||receivedIncome===undefined&&matched.has(o.id)).reduce((n,o)=>assertCents(n+o.amountCents),0);
 return {initial:income>0?assertCents(income-planned+extra):null,income,planned,extra,source:receivedIncome!==undefined?'received' as const:received!==undefined?'linked' as const:'estimated' as const};
}
/** Only explicitly classified, booked, unreserved savings reduce consumption pressure.
 * The bank ledger and reserves remain untouched. Unrecognized or ignored bank
 * transfers cannot prove savings. Typed internal transfers are reliable facts. */
export function savingsRhythmAdjustment(data:AlfredData,accountId:string,day:string,schedule?:PaydaySchedule,operationRules:Record<string,BudgetRule>={},projection?:BudgetProjection){
 const account=data.accounts.find(a=>a.id===accountId&&!a.archivedAt&&a.currency==='EUR'&&!a.excludedFromBudget&&a.type!=='regulated_savings'&&a.type!=='bank_savings');
 if(!account||data.salary?.accountId!==accountId)return 0;
 const project=budgetProjection(data,day,projection,schedule),period=budgetPeriod(data,day,schedule,0,project),history=new Set(data.bankHistoryOnlyIds??[]),ignored=new Set((data.bankInternalMovements??[]).map(t=>t.id));
 const observed=data.bankBalanceReferences?.[accountId]?.asOf??day;
 const transactions=project.transactions;operationRules={...operationRules,...project.rules};
 const eligible=(t:Transaction)=>t.accountId===accountId&&t.status==='booked'&&t.source!=='adjustment'&&t.date>=account.openingDate&&t.date<=observed&&inBudgetPeriod(period,t,day)&&!history.has(t.id)&&!ignored.has(t.id);
 let extra=0;
 const explicitDebits=new Set<string>(),explicitCredits=new Set<string>();
 for(const t of transactions){
  if(!eligible(t)||(operationRules[t.id]!=='Épargne'&&!t.pocketAssignments.some(a=>a.goalTransfer))||t.id===schedule?.linkedCreditId||t.payConfirmed||t.forecastOccurrenceId)continue;
  if(t.amountCents<0){
   // Assigned cents can already have released a pocket reserve; never add them twice.
   const assigned=t.pocketAssignments.reduce((n,a)=>{
    if(!a.goalTransfer)return assertCents(n+Math.max(0,a.amountCents));
    const p=data.pockets.find(p=>p.id===a.pocketId);if(!p)return n;
    // Compare the remaining virtual reserve before/after this linked transfer; its unreserved part is extra saving, not consumption.
    const before=transactions.filter(x=>x.date<t.date||x.date===t.date&&x.id<t.id||!x.pocketAssignments.some(z=>z.goalTransfer&&z.pocketId===p.id));
    const left=envelopeFigures({...data,bankPending:undefined,transactions:before},p,t.date).left,after=envelopeFigures({...data,bankPending:undefined,transactions:[...before,t]},p,t.date).left;
    return assertCents(n+Math.min(a.amountCents,Math.max(0,left-after)));
   },0);
   const free=Math.max(0,-t.amountCents-assigned);
   extra=assertCents(extra+free);
   explicitDebits.add(t.date+':'+(-t.amountCents));
  }else if(t.amountCents>0){
   // An explicitly classified savings credit may return saved cash. It can
   // only reduce this correction, never create income or new savings.
   extra=assertCents(extra-t.amountCents);
   explicitCredits.add(t.date+':'+t.amountCents);
  }
 }
 if(!data.bankBalanceReferences?.[accountId]){
  const savings=new Set(data.accounts.filter(a=>!a.archivedAt&&a.currency==='EUR'&&(a.type==='regulated_savings'||a.type==='bank_savings')&&!data.bankBalanceReferences?.[a.id]).map(a=>a.id));
  for(const t of data.transfers){
   // Transfers have no same-day previous-cycle marker. On a confirmed salary
   // boundary their order is unknown, so only subsequent dates qualify.
   if(t.forecastOccurrenceId||t.date<account.openingDate||!inBudgetPeriod(period,t,day)||(!period.calendar&&t.date===period.from))continue;
   if(t.fromAccountId===accountId&&savings.has(t.toAccountId)&&!explicitDebits.has(t.date+':'+t.amountCents))extra=assertCents(extra+t.amountCents);
   else if(t.toAccountId===accountId&&savings.has(t.fromAccountId)&&!explicitCredits.has(t.date+':'+t.amountCents))extra=assertCents(extra-t.amountCents);
  }
 }
 return Math.max(0,extra);
}
/** Keep actual deficit visible and never invent a positive opening reference. */
export function adjustedRhythmRatio(available:number,days:number|null,pace:number|null,savingsAdjustment:number){
 return days&&pace!==null&&pace>0?assertCents(available+(available<0?0:savingsAdjustment))/days/pace:null;
}
export function dailyBudget(data:AlfredData,accountId:string,day:string,goalCents:number,schedule?:PaydaySchedule,thresholds?:WeatherThresholds,operationRules:Record<string,BudgetRule>={},projection?:BudgetProjection){
 assertCivilDate(day);assertCents(goalCents);if(goalCents<0)throw Error('Objectif négatif.');
 const project=budgetProjection(data,day,projection,schedule),v=reservationView(data,accountId,day,schedule,project),cycle=budgetCycle(data,accountId,day,schedule);
 const days=cycle?inclusiveDays(day,addDays(cycle.end,-1)):null;
 const cycleDays=cycle?inclusiveDays(cycle.start,addDays(cycle.end,-1)):null;
 const margin=days?Math.floor(v.unallocatedCents/days):null;
 const base=cycle?initialCycleBudget(data,accountId,day,cycle,project):null;
 const pace=base?.initial!==null&&base?.initial!==undefined&&base.initial>0&&cycleDays?base.initial/cycleDays:null;
 const runway=goalCents>0?Math.floor(Math.max(0,v.unallocatedCents)/goalCents):null;
 const savingsAdjustment=pace!==null?savingsRhythmAdjustment(data,accountId,day,schedule,operationRules,project):0;
 const ratio=adjustedRhythmRatio(v.unallocatedCents,days,pace,savingsAdjustment);
 // Goal is independent (runway only). Without a valid initial budget, don't
 // present arbitrary positive weather levels as ratio-based evidence.
 const weather=margin!==null?weatherForRatio(ratio,margin,thresholds):null;
 return {available:v.unallocatedCents,days,payday:cycle?.payday??null,estimated:cycle?.estimated??false,cycleKind:cycle?.kind??null,cycleStart:cycle?.start??null,cycleEnd:cycle?.end??null,cycleDays,margin,runway,goalCents,goalMet:days!==null&&runway!==null?runway>=days:null,
  initial:base?.initial??null,initialPace:pace,savingsAdjustment,initialSource:base?.source??null,planned:base?.planned??null,extra:base?.extra??null,suggestedCreditId:cycle?.suggested?.id??null,weather};
}

export function budgetMonthLabel(day:string,payday:string|null):string{
 const month=monthKeyOf(payday??day);
 const names=['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
 return names[Number(month.slice(5))-1]+' '+month.slice(0,4);
}

/** Actual credits on this account only. The bank's civil date is not a
 * verified hour or sequence. On a shared payday boundary, same-day credits
 * (including typed transfers) are withheld until order is provable; on an
 * ordinary calendar cycle the first day is included normally.
 * Reading the booked register deliberately excludes PDNG promoted only in
 * the budget projection, and a linked forecast is not another receipt. */
function secondaryCycleIncome(data:AlfredData,accountId:string,day:string,period:ReturnType<typeof budgetPeriod>,projection:BudgetProjection){
 const account=data.accounts.find(a=>a.id===accountId)!;
 const history=new Set(data.bankHistoryOnlyIds??[]),ignored=new Set((data.bankInternalMovements??[]).map(t=>t.id)),observed=data.bankBalanceReferences?.[accountId]?.asOf??day;
 const inCycle=(t:{id:string;date:string})=>t.date>=account.openingDate&&t.date<=observed&&inBudgetPeriod(period,t,day)&&(period.calendar||t.date>period.from);
 let income=0;
 for(const t of projection.booked){
  if(t.accountId!==accountId||t.amountCents<=0||t.status!=='booked'||t.source==='adjustment'||history.has(t.id)||ignored.has(t.id)||!inCycle(t))continue;
  income=assertCents(income+t.amountCents);
 }
 // Typed transfers are ledger facts separate from bank transactions. A
 // synchronized available-balance account cannot be manually transferred
 // to; do not infer a duplicate from labels, dates or equal amounts.
 if(!data.bankBalanceReferences?.[accountId])for(const t of data.transfers){
  if(t.toAccountId===accountId&&t.amountCents>0&&inCycle(t))income=assertCents(income+t.amountCents);
 }
 return income;
}
/** Each eligible account has its own available amount on the shared horizon.
 * The payroll account retains its existing reference. Secondary accounts
 * derive a dynamic opening pace only from receipts on that account less its
 * own cycle budgets/provisions; no accumulated bank balance is income. */
export function accountDailyBudget(data:AlfredData,accountId:string,day:string,goalCents:number,schedule?:PaydaySchedule,thresholds?:WeatherThresholds,operationRules:Record<string,BudgetRule>={},projection?:BudgetProjection){
 const project=budgetProjection(data,day,projection,schedule),own=dailyBudget(data,accountId,day,goalCents,schedule,thresholds,operationRules,project);
 if(data.salary?.accountId===accountId)return own;
 const account=data.accounts.find(a=>a.id===accountId);
 if(!account||account.archivedAt||account.currency!=='EUR'||account.excludedFromBudget||account.type==='bank_savings'||account.type==='regulated_savings')return own;
 const period=budgetPeriod(data,day,schedule,0,project),days=inclusiveDays(day,addDays(period.end,-1)),margin=Math.floor(own.available/days),cycleDays=inclusiveDays(period.from,addDays(period.end,-1));
 const income=secondaryCycleIncome(data,accountId,day,period,project);
 const cycle={start:period.from,end:period.end,kind:period.calendar?'calendar' as const:period.estimated?'schedule' as const:'confirmed' as const,linked:undefined};
 const base=initialCycleBudget(data,accountId,day,cycle,project,income);
 const pace=base.initial!==null&&base.initial>0&&cycleDays>0?base.initial/cycleDays:null;
 const ratio=adjustedRhythmRatio(own.available,days,pace,0);
 return {...own,days,cycleDays,cycleStart:period.from,cycleEnd:period.end,margin,goalMet:own.runway!==null?own.runway>=days:null,
  initial:base.initial,initialPace:pace,initialSource:base.initial===null?null:base.source,planned:base.planned,extra:base.extra,weather:weatherForRatio(ratio,margin,thresholds)};
}
export function accountRhythm(prefs:BudgetPrefs,id:string):BudgetRhythm{
 return Object.prototype.hasOwnProperty.call(prefs.accountRhythms??{},id)?prefs.accountRhythms![id]!:prefs.budgetRhythm??'day';
}
export async function saveAccountRhythm(r:AlfredRepository,id:string,unit:BudgetRhythm){
 if(!id||id.length>=200||unit!=='day'&&unit!=='week'||!(await r.loadAll()).accounts.some(a=>a.id===id&&!a.archivedAt&&a.currency==='EUR'&&!a.excludedFromBudget&&a.type!=='regulated_savings'&&a.type!=='bank_savings'))throw Error('Compte ou rythme invalide.');
 const prefs=budgetPrefs(await r.getPreferencesJson());
 await saveBudgetPrefs(r,{accountRhythms:{...prefs.accountRhythms,[id]:unit}});
}

/** A presentation-only setting. Unit and source change atomically from a
 * single fresh preference revision; the local budget ledger is untouched. */
export async function saveAccountRhythmSource(r:AlfredRepository,id:string,pocketId:string|null,unit:BudgetRhythm){
 const d=await r.loadAll(),active=d.accounts.filter(a=>!a.archivedAt),account=active.find(a=>a.id===id);
 if(!rhythmId(id)||!account||account.currency!=='EUR'||account.excludedFromBudget||account.type==='bank_savings'||account.type==='regulated_savings'||unit!=='day'&&unit!=='week')throw Error('Compte ou rythme invalide.');
 const primary=active.find(a=>a.type==='checking'&&a.pinned)??active.find(a=>a.type==='checking')??active[0];
 if(pocketId!==null&&(!rhythmId(pocketId)||!d.pockets.some(p=>!p.archivedAt&&p.id===pocketId&&(p.accountId??primary?.id)===id)))throw Error('Pochette de ce compte introuvable.');
 const prefs=budgetPrefs(await r.getPreferencesJson()),sources={...prefs.accountRhythmPockets,...(pocketId!==null?{[id]:pocketId}:{})};
 if(pocketId===null)delete sources[id];
 await saveBudgetPrefs(r,{accountRhythmPockets:sources,accountRhythms:{...prefs.accountRhythms,[id]:unit}});
}

/** Each eligible account has its own comfort expectation. Older relative
 * thresholds and day/week preferences are not migrated or overwritten. */
export function accountComfortThresholds(prefs:BudgetPrefs,id:string):ComfortThresholds{
 return Object.prototype.hasOwnProperty.call(prefs.accountComfortThresholds??{},id)?prefs.accountComfortThresholds![id]!:DEFAULT_COMFORT_THRESHOLDS;
}
export async function saveAccountComfortThresholds(r:AlfredRepository,id:string,thresholds:ComfortThresholds){
 if(!id||id.length>=200||!validComfortThresholds(thresholds)||!(await r.loadAll()).accounts.some(a=>a.id===id&&!a.archivedAt&&a.currency==='EUR'&&!a.excludedFromBudget&&a.type!=='regulated_savings'&&a.type!=='bank_savings'))throw Error('Compte ou paliers de confort invalides.');
 const prefs=budgetPrefs(await r.getPreferencesJson());
 await saveBudgetPrefs(r,{accountComfortThresholds:{...prefs.accountComfortThresholds,[id]:thresholds}});
}
