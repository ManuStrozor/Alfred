import {addDays,addMonths,dateInMonth,isCivilDate,monthKeyOf} from './dates.ts';
import {assertCents} from './money.ts';
import type {CalendarSchedule} from './calendar.ts';
export type CommitmentFrequency='weekly'|'monthly'|'yearly';
export type CommitmentRate={from:string;amountCents:number};
export type PocketCommitment={
 kind:'subscription'|'rent'|'loan'|'insurance'|'other';
 firstDue:string;frequency:CommitmentFrequency;interval:number;endDate?:string;rates:CommitmentRate[];
 /** Local activation and pre-contract settings. UI cannot rewrite this history. */
 since?:string;legacy?:{budgetFrequency?:'once'|'weekly'|'monthly'|'yearly';budgetCents?:number;schedule?:CalendarSchedule};carryCents?:number;
};
const date=(x:string)=>typeof x==='string'&&isCivilDate(x)&&x>='1900-01-01'&&x<='2199-12-31';
export function validateCommitment(c:PocketCommitment):void{
 if(!c||!['subscription','rent','loan','insurance','other'].includes(c.kind)||!date(c.firstDue)||!['weekly','monthly','yearly'].includes(c.frequency)||!Number.isInteger(c.interval)||c.interval<1||c.interval>(c.frequency==='weekly'?52:12)||c.endDate!==undefined&&!date(c.endDate))throw Error('Vérifie les dates et la fréquence de l’engagement.');
 if(!Array.isArray(c.rates)||!c.rates.length||c.rates.length>120||!c.rates[0]||c.rates[0]!.from>c.firstDue||c.rates.some((r,i)=>!r||!date(r.from)||!Number.isSafeInteger(r.amountCents)||r.amountCents<0||r.amountCents>1000000000||i>0&&r.from<=c.rates[i-1]!.from))throw Error('Indique des tarifs positifs ou nuls, par dates croissantes et sans doublon.');
 if(c.since!==undefined&&(!date(c.since)||c.since>c.firstDue)||c.carryCents!==undefined&&assertCents(c.carryCents)<0)throw Error('Historique de l’engagement invalide.');
}
export function commitmentRate(c:PocketCommitment,day:string):number|null{
 if(c.endDate!==undefined&&day>c.endDate)return null;
 return c.rates.filter(r=>r.from<=day).at(-1)?.amountCents??null;
}
export function commitmentDueAt(c:PocketCommitment,index:number):string{
 if(c.frequency==='weekly')return addDays(c.firstDue,index*c.interval*7);
 const months=index*c.interval*(c.frequency==='yearly'?12:1);
 return dateInMonth(addMonths(monthKeyOf(c.firstDue),months),Number(c.firstDue.slice(8)));
}
/** Anchor to first due, not the clamped February date; end is inclusive. */
function firstIndex(c:PocketCommitment,from:string){
 const months=(Number(from.slice(0,4))-Number(c.firstDue.slice(0,4)))*12+Number(from.slice(5,7))-Number(c.firstDue.slice(5,7));
 const elapsed=Math.floor((Date.parse(from+'T00:00:00Z')-Date.parse(c.firstDue+'T00:00:00Z'))/86400000);
 let i=Math.max(0,Math.floor(c.frequency==='weekly'?elapsed/(c.interval*7):months/(c.interval*(c.frequency==='yearly'?12:1)))-1);
 while(commitmentDueAt(c,i)<from)i++;
 return i;
}
export function commitmentOccurrences(c:PocketCommitment,from:string,to:string):{date:string;amountCents:number}[]{
 validateCommitment(c);
 if(!isCivilDate(from)||!isCivilDate(to))throw Error('Période de projection invalide.');
 if(from>to||to<c.firstDue||c.endDate&&from>c.endDate)return [];
 const end=c.endDate&&c.endDate<to?c.endDate:to;
 let i=firstIndex(c,from);
 const result:{date:string;amountCents:number}[]=[];
 for(let day=commitmentDueAt(c,i);day<=end;day=commitmentDueAt(c,++i)){
  const amount=commitmentRate(c,day);if(amount===null)throw Error('Tarif manquant à l’échéance.');
  result.push({date:day,amountCents:amount});
  if(result.length>16000)throw Error('Horizon de l’engagement trop long.');
 }
 return result;
}
export function nextCommitmentDue(c:PocketCommitment,day:string):{date:string;amountCents:number|null}|null{
 validateCommitment(c);
 if(!isCivilDate(day))throw Error('Date de projection invalide.');
 if(c.endDate&&day>c.endDate)return null;
 const date=commitmentDueAt(c,firstIndex(c,day));
 if(date>'2199-12-31'||c.endDate&&date>c.endDate)return null;
 return {date,amountCents:commitmentRate(c,date)};
}
