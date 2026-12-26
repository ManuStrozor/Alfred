import { assertCivilDate } from '../domain/dates.ts';
import { assertCents } from '../domain/money.ts';
import type { Transaction } from '../domain/types.ts';
import type { AlfredData } from './repositories.ts';
import { resolveEnvelope, type Choice } from './envelopes.ts';
import { reservationView } from './reservation.ts';

/** The copies never enter the actual transactions table or the real budget. */
export type TestCopy = Pick<Transaction,'id'|'accountId'|'date'|'label'|'amountCents'|'categoryId'|'rawLabel'|'counterparty'|'note'> & {
  pocketId: string|null;
  automatic: boolean;
};

export function makeTestCopy(data:AlfredData, originalId:string, date:string, today:string, id:string):TestCopy {
  assertCivilDate(date); assertCivilDate(today);
  const original=data.transactions.find(t=>t.id===originalId&&t.status==='booked');
  if(!original||!id.startsWith('test-copy-')||data.transactions.some(t=>t.id===id))throw Error('Transaction confirmée introuvable.');
  const account=data.accounts.find(a=>a.id===original.accountId&&!a.archivedAt&&a.currency==='EUR');
  if(!account||date<account.openingDate||date>today)throw Error('Choisis une date entre l’ouverture du compte et aujourd’hui.');
  // Deliberately reconstruct the content. Do not copy externalId, status,
  // payConfirmed, occurrence IDs, assignments or the former value date.
  const x:TestCopy={id,accountId:original.accountId,date,label:original.label,amountCents:assertCents(original.amountCents),
    categoryId:original.categoryId,rawLabel:original.rawLabel,counterparty:original.counterparty,note:original.note,pocketId:null,automatic:true};
  return chooseTestCopy(data,x,'auto');
}

export function chooseTestCopy(data:AlfredData,x:TestCopy,choice:Choice):TestCopy {
  if(x.amountCents>=0) {
    if(choice!==null&&choice!=='auto')throw Error('Un crédit ou une opération nulle ne débite pas de pochette.');
    return {...x,pocketId:null,automatic:choice==='auto'};
  }
  // Existing real import engine uses label + category (bank category absent).
  const result=resolveEnvelope(data.pockets,x.accountId,x.label,x.categoryId??'',choice);
  if(choice&&choice!=='auto'&&!data.pockets.some(p=>p.id===choice&&!p.archivedAt&&p.accountId===x.accountId))
    throw Error('Pochette indisponible sur ce compte.');
  return {...x,pocketId:result.id,automatic:choice==='auto'};
}

export function testCopyAmbiguous(data:AlfredData,x:TestCopy) {
  return x.amountCents<0&&x.automatic&&!x.pocketId&&resolveEnvelope(data.pockets,x.accountId,x.label,x.categoryId??'','auto').ambiguous;
}

/** Compose a transient scenario using the very same envelope/period logic.
 * A bank snapshot remains the actual authoritative balance; its simulation
 * is displayed separately as snapshot + fictitious movements. No writes. */
export function testCopyScenario(data:AlfredData,copies:TestCopy[],accountId:string,today:string) {
  const before=reservationView(data,accountId,today);
  const selected=copies.filter(t=>t.accountId===accountId&&t.date<=today);
  const transactions:Transaction[]=selected.map(x=>({
    id:x.id,accountId:x.accountId,date:x.date,label:x.label,amountCents:x.amountCents,
    categoryId:x.categoryId,rawLabel:x.rawLabel,counterparty:x.counterparty,note:x.note,
    status:'booked',source:'manual',
    pocketAssignments:x.amountCents<0&&x.pocketId&&before.pockets.some(p=>p.id===x.pocketId)?[{pocketId:x.pocketId,amountCents:-x.amountCents}]:[],
  }));
  const after=reservationView({...data,transactions:[...data.transactions,...transactions]},accountId,today);
  const movement=selected.reduce((sum,t)=>assertCents(sum+t.amountCents),0);
  const simulated=assertCents(before.real+movement);
  return {count:selected.length,movement,simulated,reserved:after.totalReservedCents,available:assertCents(simulated-after.totalReservedCents),
    pockets:before.pockets.map(p=>({id:p.id,name:p.name,real:before.balances.find(b=>b.pocketId===p.id)!.balanceCents,
      simulated:after.balances.find(b=>b.pocketId===p.id)!.balanceCents}))};
}
