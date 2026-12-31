import type { AlfredData } from './repositories.ts';
import { preceding } from './provisions.ts';
import { rawFunding, legacyAvailable } from './monthly.ts';
import { assertCivilDate } from '../domain/dates.ts';
import { latestBoundary } from '../domain/calendar.ts';
export interface CalendarOpening { pocketId:string; day:string; target:number; rawFunding:number; annualRelease?:boolean; legacyCents?:number }
export function dueOpenings(d:AlfredData,day:string):CalendarOpening[]{
  assertCivilDate(day);
  const accounts=new Set(d.accounts.filter(a=>!a.archivedAt&&a.currency==='EUR'&&a.openingDate<=day).map(a=>a.id));
  const result:CalendarOpening[]=[];
  for(const p of d.pockets){
    if(p.commitment||!p.schedule||p.archivedAt||!p.accountId||!accounts.has(p.accountId))continue;
    const when=latestBoundary(p.schedule,day);
    if(!when || (d.calendarOpenings??[]).some(e=>e.pocketId===p.id&&e.day>=when))continue;
    const raw=rawFunding(d,p.id,when);
    result.push({pocketId:p.id,day:when,target:p.budgetCents??raw,rawFunding:raw,...(p.budgetFrequency==='yearly'?{annualRelease:true,legacyCents:legacyAvailable({...d,bankPending:undefined},p,preceding(when))}:{})});
  }
  return result;
}
