import type { AlfredData } from './repositories.ts';
import type { Transaction } from '../domain/types.ts';

/** Explicitly limited to the currently observed provider name. No guesses based
 * on amount, payment type TRANSFER, or a loosely matching transaction label. */
export function canClassifyPocketMovement(d:AlfredData,t:Transaction,allowPending=false) {
  return t.source==='bank'&&(t.status==='booked'||allowPending&&t.status==='pending')&&t.amountCents!==0&&
    d.accounts.some(a=>a.id===t.accountId&&!a.archivedAt&&a.institution?.trim().toLowerCase()==='revolut');
}

export type BankMovementRule={id:string;accountId:string;label:string;direction:'in'|'out';kind:'exact'|'to-eur-prefix'};
export const bankMovementDirection=(cents:number):BankMovementRule['direction']=>cents<0?'out':'in';

/** Never learn from a generic label. The owner explicitly confirms any rule
 * against the exact, case-sensitive provider label and direction. */
export function specificMovementLabel(label:string) {
  const clean=label.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const generic=new Set(['operation bancaire','operation','virement','virement bancaire','transfer','bank transfer','transfert','deplacement','mouvement','prelevement','paiement','card payment','payment','pocket','pochette','vault','to','from','vers','de','credit','debit','revolut','revolut transfer','revolut virement','transfert interne','internal transfer','virement interne','deplacement interne','deplacement vers pochette','deplacement de pochette','to eur','from eur','pocket transfer','revolut internal transfer','iban']);
  return clean.length>=5&&!generic.has(clean);
}
// Observed label family, not a bank-documented transaction type.
// This pattern is only a candidate, and never excludes without explicit opt-in.
export const toEurCandidate=(t:Transaction)=>t.amountCents<0&&/^To EUR(?:$|[\s\p{Punctuation}])/u.test(t.label);
export function toEurCandidates(d:AlfredData,accountId:string) {
  const restored=new Set(d.bankMovementIncludedIds??[]);
  return d.transactions.filter(t=>t.accountId===accountId&&canClassifyPocketMovement(d,t)&&toEurCandidate(t)&&!restored.has(t.id));
}
export function matchingMovementRule(d:AlfredData,t:Transaction,allowPending=false) {
  if(!canClassifyPocketMovement(d,t,allowPending))return undefined;
  const rules=d.bankMovementRules?.filter(r=>r.accountId===t.accountId&&r.direction===bankMovementDirection(t.amountCents))??[];
  return rules.find(r=>r.kind==='exact'&&specificMovementLabel(t.label)&&r.label===t.label)??
    rules.find(r=>r.kind==='to-eur-prefix'&&r.label==='To EUR'&&toEurCandidate(t));
}
