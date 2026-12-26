import type {AlfredData,AlfredRepository} from './repositories.ts';
import {assertCents} from '../domain/money.ts';
import {assertCivilDate,inclusiveDays,addDays,monthKeyOf,addMonths,dateInMonth} from '../domain/dates.ts';
import {reservationView} from './reservation.ts';
import {lastPay} from './provisions.ts';
import {weatherForRatio} from '../domain/budget.ts';
export type PaydaySchedule={accountId:string;dayOfMonth:number;linkedCreditId?:string};
export const budgetRules=['Besoins','Envies','Épargne','Dette'] as const;
export type BudgetRule=typeof budgetRules[number];
export type BudgetPrefs={dailyGoalEuros:number;forecastHorizonMonths:number;lightTheme?:boolean;hideAmounts?:boolean;hideNavLabels?:boolean;transLimit?:number;pocketRules?:Record<string,BudgetRule>;hiddenAccountIds?:string[];paydaySchedule?:PaydaySchedule};
export function validPaydaySchedule(s:unknown):s is PaydaySchedule {
 const v=s as PaydaySchedule|null;return !!v&&typeof v.accountId==="string"&&!!v.accountId&&Number.isInteger(v.dayOfMonth)&&v.dayOfMonth>=1&&v.dayOfMonth<=31&&(v.linkedCreditId===undefined||typeof v.linkedCreditId==="string");
}
const defaults:BudgetPrefs={dailyGoalEuros:0,forecastHorizonMonths:3};
function parsePrefs(json:string|null):Record<string,unknown>{
 try{const x=json?JSON.parse(json):{};return x&&typeof x==='object'&&!Array.isArray(x)?x:{};}catch{return {};}
}
export function budgetPrefs(json:string|null):BudgetPrefs{
 const x=parsePrefs(json),v={...defaults};
 if(typeof x.dailyGoalEuros==='number'&&Number.isSafeInteger(x.dailyGoalEuros)&&x.dailyGoalEuros>=0&&Number.isSafeInteger(x.dailyGoalEuros*100))v.dailyGoalEuros=x.dailyGoalEuros;
 if(typeof x.forecastHorizonMonths==='number'&&Number.isInteger(x.forecastHorizonMonths)&&x.forecastHorizonMonths>=1&&x.forecastHorizonMonths<=24)v.forecastHorizonMonths=x.forecastHorizonMonths;
 if(typeof x.lightTheme==="boolean")v.lightTheme=x.lightTheme;
 if(typeof x.hideAmounts==="boolean")v.hideAmounts=x.hideAmounts;
 if(typeof x.hideNavLabels==="boolean")v.hideNavLabels=x.hideNavLabels;
 if(typeof x.transLimit==="number"&&Number.isInteger(x.transLimit)&&x.transLimit>=1&&x.transLimit<=5)v.transLimit=x.transLimit;
 if(x.pocketRules&&typeof x.pocketRules==="object"&&!Array.isArray(x.pocketRules))v.pocketRules=Object.fromEntries(Object.entries(x.pocketRules).filter(([id,value])=>id.length>0&&id.length<200&&budgetRules.includes(value as BudgetRule))) as Record<string,BudgetRule>;
 if(Array.isArray(x.hiddenAccountIds))v.hiddenAccountIds=[...new Set(x.hiddenAccountIds.filter((id):id is string=>typeof id==="string"&&id.length>0&&id.length<200))];
 if(validPaydaySchedule(x.paydaySchedule))v.paydaySchedule=x.paydaySchedule;
 return v;
}
export async function saveBudgetPrefs(r:AlfredRepository,patch:Partial<BudgetPrefs>){
 if(patch.dailyGoalEuros!==undefined&&(!Number.isSafeInteger(patch.dailyGoalEuros)||patch.dailyGoalEuros<0||!Number.isSafeInteger(patch.dailyGoalEuros*100)))throw Error('Objectif journalier invalide.');
 if(patch.forecastHorizonMonths!==undefined&&(!Number.isInteger(patch.forecastHorizonMonths)||patch.forecastHorizonMonths<1||patch.forecastHorizonMonths>24))throw Error('Choisis entre 1 et 24 mois.');
 if(patch.hiddenAccountIds!==undefined&&(!Array.isArray(patch.hiddenAccountIds)||patch.hiddenAccountIds.some(id=>typeof id!=="string"||!id||id.length>=200)))throw Error("Liste de comptes invalide.");
 if(patch.pocketRules!==undefined&&Object.entries(patch.pocketRules).some(([id,value])=>!id||id.length>=200||!budgetRules.includes(value)))throw Error("Règle budgétaire invalide.");
 if(patch.transLimit!==undefined&&(!Number.isInteger(patch.transLimit)||patch.transLimit<1||patch.transLimit>5))throw Error("Choisis 1 à 5 opérations.");
 if(patch.hideAmounts!==undefined&&typeof patch.hideAmounts!=="boolean"||patch.hideNavLabels!==undefined&&typeof patch.hideNavLabels!=="boolean")throw Error("Préférence invalide.");
 if(patch.lightTheme!==undefined&&typeof patch.lightTheme!=="boolean")throw Error("Thème invalide.");
 if(patch.paydaySchedule!==undefined&&!validPaydaySchedule(patch.paydaySchedule))throw Error("Jour de paie invalide (1 à 31).");
 const previous=parsePrefs(await r.getPreferencesJson());
 await r.setPreferencesJson(JSON.stringify({...previous,...patch}));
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
 return data.transactions.filter(t=>t.accountId===salary.accountId&&t.source==="bank"&&t.status==="booked"&&t.amountCents>0&&!t.forecastOccurrenceId&&t.date<=day&&t.date>=addDays(day,-44)&&(!linked||t.date>linked.date)&&Math.abs(t.amountCents-salary.monthlyCents)<=salary.monthlyCents*.15&&( /\b(salaire|paie|paye|remuneration)\b/.test(normalize(t.label))||(linked&&normalize(t.label)===normalize(linked.label)))).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id))[0]??null;
}
export async function associateSalaryCredit(r:AlfredRepository,id:string,accountId:string,day:string,dayOfMonth:number){
 const data=await r.loadAll(),credit=eligibleSalaryCredit(data,accountId,id,day);
 if(!credit)throw Error('Choisis un crédit bancaire confirmé du compte de paie.');
 await saveBudgetPrefs(r,{paydaySchedule:{accountId,dayOfMonth,linkedCreditId:credit.id}});
}
/** Forecast date only. A future manually confirmed horizon takes precedence;
 * otherwise an explicit recurring day or the previous horizon supplies the anchor.
 * Never infer a salary from a similar amount or silently credit/provision anything. */
export function estimatedPayday(data:AlfredData,accountId:string,day:string,schedule?:PaydaySchedule){
 assertCivilDate(day);
 if(data.salary?.accountId!==accountId)return null;
 const pay=lastPay(data,accountId,day),configured=validPaydaySchedule(schedule)&&schedule.accountId===accountId?schedule:undefined;
 const credit=configured?.linkedCreditId?eligibleSalaryCredit(data,accountId,configured.linkedCreditId,day):undefined;
 // A linked newer salary is evidence that the earlier forecast is obsolete.
 if(pay?.until&&pay.until>day&&(!credit||credit.date<=pay.day))return {date:pay.until,estimated:false};
 const anchor=configured?.dayOfMonth??(pay?.until?Number(pay.until.slice(8)):pay?Number(pay.day.slice(8)):undefined);
 if(!anchor)return null;
 let date=dateInMonth(monthKeyOf(day),anchor);
 if(date<=day)date=dateInMonth(addMonths(monthKeyOf(day),1),anchor);
 return {date,estimated:true};
}
export function dailyBudget(data:AlfredData,accountId:string,day:string,goalCents:number,schedule?:PaydaySchedule){
 assertCivilDate(day);assertCents(goalCents);if(goalCents<0)throw Error('Objectif négatif.');
 const v=reservationView(data,accountId,day),pay=estimatedPayday(data,accountId,day,schedule);
 const days=pay?inclusiveDays(day,addDays(pay.date,-1)):null;
 const margin=days?Math.floor(v.unallocatedCents/days):null;
 const runway=goalCents>0?Math.floor(Math.max(0,v.unallocatedCents)/goalCents):null;
 const ratio=goalCents>0&&margin!==null?margin/goalCents:null;
 return {available:v.unallocatedCents,days,payday:days?pay!.date:null,estimated:pay?.estimated??false,margin,runway,goalCents,goalMet:days!==null&&runway!==null?runway>=days:null,
  weather:margin!==null&&(ratio!==null||margin<=0)?weatherForRatio(ratio,margin):null};
}
