import { validateTransfer, type Transfer } from '../domain/types.ts';
import { assertCents } from '../domain/money.ts';
import { reservationView } from './reservation.ts';
import type { AlfredData, AlfredRepository } from './repositories.ts';

const same=(a:Transfer,b:Transfer)=>a.id===b.id && a.fromAccountId===b.fromAccountId &&
  a.toAccountId===b.toAccountId && a.date===b.date && a.label===b.label &&
  a.amountCents===b.amountCents && !a.forecastOccurrenceId && !b.forecastOccurrenceId;

/** A single typed fact drives both balances. No payment, bank call, or pocket allocation. */
export function previewTransfer(d:AlfredData,t:Transfer,day:string) {
  validateTransfer(t);
  if(!t.id.trim()||!t.label.trim()||t.forecastOccurrenceId||t.date!==day)throw Error('Choisis un virement déjà effectué aujourd’hui.');
  const rows=[t.fromAccountId,t.toAccountId].map(id=>{
    const a=d.accounts.find(x=>x.id===id&&!x.archivedAt&&x.currency==='EUR'&&x.openingDate<=day);
    if(!a)throw Error('Choisis deux comptes ouverts en euros.');
    if(d.bankBalanceReferences?.[id])throw Error('Compte synchronisé : ce mouvement sera importé par la banque, pas saisi deux fois.');
    return reservationView(d,id,day);
  });
  const a=rows[0]!,b=rows[1]!,v=t.amountCents;
  return {sourceBalance:assertCents(a.real-v),sourceFree:assertCents(a.unallocatedCents-v),
    destBalance:assertCents(b.real+v),destFree:assertCents(b.unallocatedCents+v)};
}

export async function bookTransfer(r:AlfredRepository,t:Transfer,day:string) {
  const d=await r.loadAll(),prev=d.transfers.find(x=>x.id===t.id);
  if(prev){if(same(prev,t))return;throw Error('Cette saisie existe déjà avec des informations différentes.');}
  previewTransfer(d,t,day);
  try{await r.addTransfer(t);}
  catch(e){const winner=(await r.loadAll()).transfers.find(x=>x.id===t.id);if(!winner||!same(winner,t))throw e;}
}
export async function eraseTransfer(r:AlfredRepository,id:string,account:string,day:string) {
  const d=await r.loadAll(),t=d.transfers.find(x=>x.id===id);
  if(!t||![t.fromAccountId,t.toAccountId].includes(account)||t.forecastOccurrenceId)throw Error('Virement manuel introuvable sur ce compte.');
  const next={...d,transfers:d.transfers.filter(x=>x.id!==id)};
  for(const a of [t.fromAccountId,t.toAccountId]){const v=reservationView(next,a,day);assertCents(v.real);assertCents(v.unallocatedCents);}
  await r.deleteTransfer(id);
}
