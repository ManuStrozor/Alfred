import type {AlfredData,AlfredRepository} from './repositories.ts';
import {assertCents} from '../domain/money.ts';
import {assertCivilDate,inclusiveDays,addDays} from '../domain/dates.ts';
import {reservationView} from './reservation.ts';
import {lastPay} from './provisions.ts';
import {weatherForRatio} from '../domain/budget.ts';
export type BudgetPrefs={dailyGoalEuros:number;forecastHorizonMonths:number};
const defaults:BudgetPrefs={dailyGoalEuros:0,forecastHorizonMonths:3};
function parsePrefs(json:string|null):Record<string,unknown>{
 try{const x=json?JSON.parse(json):{};return x&&typeof x==='object'&&!Array.isArray(x)?x:{};}catch{return {};}
}
export function budgetPrefs(json:string|null):BudgetPrefs{
 const x=parsePrefs(json),v={...defaults};
 if(typeof x.dailyGoalEuros==='number'&&Number.isSafeInteger(x.dailyGoalEuros)&&x.dailyGoalEuros>=0&&Number.isSafeInteger(x.dailyGoalEuros*100))v.dailyGoalEuros=x.dailyGoalEuros;
 if(typeof x.forecastHorizonMonths==='number'&&Number.isInteger(x.forecastHorizonMonths)&&x.forecastHorizonMonths>=1&&x.forecastHorizonMonths<=24)v.forecastHorizonMonths=x.forecastHorizonMonths;
 return v;
}
export async function saveBudgetPrefs(r:AlfredRepository,patch:Partial<BudgetPrefs>){
 if(patch.dailyGoalEuros!==undefined&&(!Number.isSafeInteger(patch.dailyGoalEuros)||patch.dailyGoalEuros<0||!Number.isSafeInteger(patch.dailyGoalEuros*100)))throw Error('Objectif journalier invalide.');
 if(patch.forecastHorizonMonths!==undefined&&(!Number.isInteger(patch.forecastHorizonMonths)||patch.forecastHorizonMonths<1||patch.forecastHorizonMonths>24))throw Error('Choisis entre 1 et 24 mois.');
 const previous=parsePrefs(await r.getPreferencesJson());
 await r.setPreferencesJson(JSON.stringify({...previous,...patch}));
}
/** An explicitly chosen daily goal is the benchmark, not an invented starting
 * pace. No future income, debit or calendar event is posted by this view. */
export function dailyBudget(data:AlfredData,accountId:string,day:string,goalCents:number){
 assertCivilDate(day);assertCents(goalCents);if(goalCents<0)throw Error('Objectif négatif.');
 const v=reservationView(data,accountId,day),pay=lastPay(data,accountId,day)?.until;
 const days=pay&&pay>day?inclusiveDays(day,addDays(pay,-1)):null;
 const margin=days?Math.floor(v.unallocatedCents/days):null;
 const runway=goalCents>0?Math.floor(Math.max(0,v.unallocatedCents)/goalCents):null;
 const ratio=goalCents>0&&margin!==null?margin/goalCents:null;
 return {available:v.unallocatedCents,days,payday:days?pay!:null,margin,runway,goalCents,goalMet:days!==null&&runway!==null?runway>=days:null,
  weather:ratio!==null?weatherForRatio(ratio,margin!):null};
}
