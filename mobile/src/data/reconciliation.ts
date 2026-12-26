import type { AlfredData, AlfredRepository } from './repositories.ts';
import { occurrenceId } from '../domain/forecast.ts';
import { assertCivilDate } from '../domain/dates.ts';
import { assertCents } from '../domain/money.ts';

export function charges(d: AlfredData, accountId: string) {
  return d.recurring.filter(f=>!f.id.startsWith('flow-') && f.accountId===accountId && f.kind==='expense' && f.startDate===f.endDate).map(f=>{
    const key=occurrenceId(f.id,f.startDate);
    const paid=d.transactions.find(t=>t.forecastOccurrenceId===key);
    const choices=d.transactions.filter(t=>!t.forecastOccurrenceId && t.accountId===accountId && t.amountCents===f.amountCents && t.source==='manual' && t.status==='booked');
    return {f,key,paid,choices};
  });
}
export async function planCharge(r: AlfredRepository, accountId:string, label:string, amount:number, date:string, id:string) {
  assertCivilDate(date);
  const d=await r.loadAll(), a=d.accounts.find(a=>a.id===accountId && !a.archivedAt && a.currency==='EUR');
  if(!a || date<a.openingDate || !label.trim() || assertCents(amount)<=0 || !id) throw Error('Vérifie le compte, la date, le libellé et le montant.');
  const prev=d.recurring.find(f=>f.id===id);
  if(prev) {
    if(prev.accountId===accountId && prev.startDate===date && prev.endDate===date && prev.amountCents===-amount && prev.label===label.trim()) return;
    throw Error('Cette échéance existe déjà.');
  }
  await r.addRecurring({id,accountId,label:label.trim(),kind:'expense',amountCents:-amount,startDate:date,endDate:date,intervalMonths:1});
}
export async function matchCharge(r:AlfredRepository, accountId:string, planId:string, txId:string, undo=false) {
  const d=await r.loadAll(), row=charges(d,accountId).find(x=>x.f.id===planId);
  if(!row) throw Error('Échéance introuvable sur ce compte.');
  if(undo) {
    if(row.paid?.id!==txId) throw Error('Ce lien a changé.');
    await r.setExpenseLink(txId,row.key,null); return;
  }
  if(row.paid?.id===txId) return;
  const tx=row.choices.find(t=>t.id===txId);
  if(row.paid || !tx) throw Error('Choisis une dépense libre du même montant sur ce compte.');
  await r.setExpenseLink(txId,null,row.key);
}
