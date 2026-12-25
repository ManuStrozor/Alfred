import { addDays, assertCivilDate, dateInMonth, isCivilDate } from './dates.ts';

export interface CalendarSchedule { rule: string; since: string }
export const weekNames = ['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
// W0 = Sunday … W6 = Saturday. A02-29 = Feb 29, clamped to Feb 28 when necessary.
export function validRule(rule:string,frequency?:string) {
  return frequency==='weekly' ? /^W[0-6]$/.test(rule) :
    frequency==='yearly' ? /^A\d{2}-\d{2}$/.test(rule) && isCivilDate('2000-'+rule.slice(1)) : false;
}
export function annualRule(day:string,month:string) {
  if(!/^\d{1,2}$/.test(day)||!/^\d{1,2}$/.test(month))return '';
  const rule='A'+month.padStart(2,'0')+'-'+day.padStart(2,'0');
  return validRule(rule,'yearly')?rule:'';
}
export const frenchDate=(day:string)=>day.split('-').reverse().join('/');
export const ruleLabel=(rule:string)=>rule[0]==='W'?'Chaque '+weekNames[Number(rule.slice(1))]:'Chaque '+rule.slice(4,6)+'/'+rule.slice(1,3);
function boundary(rule:string, day:string, next:boolean) {
  assertCivilDate(day);
  if(validRule(rule,'weekly')){
    const delta=(Number(rule.slice(1))-new Date(day+'T00:00:00Z').getUTCDay()+7)%7;
    return addDays(day,next?(delta||7):(delta===0?0:delta-7));
  }
  if(!validRule(rule,'yearly'))throw Error('Date anniversaire invalide.');
  const y=Number(day.slice(0,4)), occurrence=(year:number)=>dateInMonth(year+'-'+rule.slice(1,3),Number(rule.slice(4)));
  const thisYear=occurrence(y);
  return next?(thisYear>day?thisYear:occurrence(y+1)):(thisYear<=day?thisYear:occurrence(y-1));
}
export function nextBoundary(schedule:CalendarSchedule,day:string){return boundary(schedule.rule,day>schedule.since?day:schedule.since,true)}
export function latestBoundary(schedule:CalendarSchedule,day:string){const last=boundary(schedule.rule,day,false);return last>schedule.since?last:null}
export function countBoundaries(s:CalendarSchedule,after:string,through:string) {
  let n=0; for(let date=nextBoundary(s,after);date<=through;date=nextBoundary(s,date))n++;return n;
}
