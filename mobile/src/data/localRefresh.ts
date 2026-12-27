import type {LiveRepository} from './liveBank.ts';
import {budgetPrefs} from './dailyBudget.ts';
import {assertCivilDate} from '../domain/dates.ts';
/** The automatic calendar refresh deliberately has no RPC or bank-import surface.
 * The existing calendar refresh creates only due local pocket openings,
 * idempotently; it never confirms or credits a salary. */
export async function refreshLocalBudget(repo:Pick<LiveRepository,'refreshCalendar'|'loadAll'|'listTestCopies'|'getPreferencesJson'>,day:string){
 assertCivilDate(day);await repo.refreshCalendar(day);
 const data=await repo.loadAll(),copies=await repo.listTestCopies(),prefs=budgetPrefs(await repo.getPreferencesJson());
 return {data,copies,prefs,day};
}
