import {calendarDues,type CalendarAccount} from './commitmentCalendar.ts';
import type {LocalSnapshot} from '../data/localRefresh.ts';
import {addMonths,isCivilDate,monthEnd} from '../domain/dates.ts';
import {isSavingsAccount} from '../data/reservation.ts';
import {maskMoneyText} from './privacy.ts';

export const REMINDER_LEADS=[1,3,7] as const;
export type ReminderLead=typeof REMINDER_LEADS[number];
export const DEFAULT_REMINDER_LEAD:ReminderLead=3;
export const reminderLead=(x:unknown):x is ReminderLead=>typeof x==='number'&&REMINDER_LEADS.some(n=>n===x);
export type ReminderTarget={accountId:string;pocketId:string};
export type PocketReminder=ReminderTarget&{date:string;name:string};
export type ReminderPlan={version:1;events:PocketReminder[]};
export const MAX_REMINDER_EVENTS=8192;

/** Same eligible pockets and configured occurrences as Analyse, except hidden
 * accounts: an account hidden from Budget should not appear in notifications.
 * Do not calculate any balances or infer a date for undated monthly budgets. */
export function reminderRows({data,prefs,day}:LocalSnapshot):CalendarAccount[]{
 const active=data.accounts.filter(a=>!a.archivedAt);
 const primary=active.find(a=>a.type==='checking'&&a.pinned)??active.find(a=>a.type==='checking')??active[0];
 const hidden=new Set(prefs.hiddenAccountIds??[]);
 const accounts=active.filter(a=>a.currency==='EUR'&&!isSavingsAccount(a)&&!hidden.has(a.id)&&a.openingDate<=day&&(data.bankBalanceReferences?.[a.id]?.asOf??day)<=day);
 const pockets=new Map<string,CalendarAccount['view']['pockets'][number][]>();
 for(const p of data.pockets){const id=p.accountId??primary?.id;if(p.archivedAt||!id)continue;const list=pockets.get(id)??[];list.push(p);pockets.set(id,list);}
 return accounts.map(account=>({account,view:{pockets:pockets.get(account.id)??[]}}));
}
const safeId=(id:unknown):id is string=>typeof id==='string'&&id.length>0&&id.length<=256&&!/[\x00-\x1f\x7f]/.test(id);
export function isReminderTarget(x:unknown):x is ReminderTarget{return !!x&&typeof x==='object'&&safeId((x as ReminderTarget).accountId)&&safeId((x as ReminderTarget).pocketId);}
export function reminderTargetExists(snapshot:LocalSnapshot,target:ReminderTarget){return reminderRows(snapshot).some(r=>r.account.id===target.accountId&&r.view.pockets.some(p=>p.id===target.pocketId));}
/** Export only the private, local dates/handles/names required for posting.
 * No amount, bank details, forecast or ledger. Persist >1 year of explicitly
 * calculated occurrences so alarms do not need to start JS or read SQLite. */
export function reminderPlan(snapshot:LocalSnapshot):ReminderPlan{
 const day=snapshot.day;if(!isCivilDate(day))throw Error('Jour du budget invalide.');
 const rows=reminderRows(snapshot),events:PocketReminder[]=[],seen=new Set<string>();
 const first=day.slice(0,7),last=addMonths(first,12),end=monthEnd(last);
 for(let month=first;month<=last;month=addMonths(month,1)){
  if(month>'2199-12')break;
  for(const due of calendarDues(rows,month)){
   if(due.date<day||due.date>end||!safeId(due.accountId)||!safeId(due.pocket.id))continue;
   if(seen.has(due.id))continue;
   seen.add(due.id);
   const name=maskMoneyText(due.pocket.name).replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,120)||'Pochette';
   events.push({date:due.date,accountId:due.accountId,pocketId:due.pocket.id,name});
   if(events.length>MAX_REMINDER_EVENTS)throw Error('Trop d’échéances à planifier.');
  }
 }
 return {version:1,events};
}
