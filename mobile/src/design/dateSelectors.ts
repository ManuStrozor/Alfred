import {addMonths,daysInMonth,isCivilDate} from '../domain/dates.ts';
export const months=['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'] as const;
export const validMonth=(m:string)=>/^\d{4}-(0[1-9]|1[0-2])$/.test(m);
export function civilMonthGrid(month:string):(string|null)[]{
 if(!validMonth(month))return [];
 const [y,m]=month.split('-').map(Number) as [number,number];
 const first=(new Date(month+'-01T00:00:00Z').getUTCDay()+6)%7;
 const n=daysInMonth(y,m);
 return Array.from({length:Math.ceil((first+n)/7)*7},(_,i)=>i<first||i>=first+n?null:month+'-'+String(i-first+1).padStart(2,'0'));
}
export function dateAllowed(date:string,min?:string,max?:string){return isCivilDate(date)&&(!min||date>=min)&&(!max||date<=max);}
export function canMoveMonth(month:string,delta:number,min?:string,max?:string){const next=addMonths(month,delta);return validMonth(next)&&(!min||next>=min.slice(0,7))&&(!max||next<=max.slice(0,7));}
export const monthText=(key:string)=>validMonth(key)?months[Number(key.slice(5))-1]+' '+key.slice(0,4):'Choisir un mois';
export const dateText=(value:string)=>isCivilDate(value)?value.split('-').reverse().join('/'):'Choisir une date';
