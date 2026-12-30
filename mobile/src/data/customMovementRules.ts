import type {AlfredData} from './repositories.ts';
import type {Transaction} from '../domain/types.ts';
export type Metadata=Record<string,string|number|boolean>;
export type CustomMovementRule={id:string;accountId:string;field:string;operator:'exact'|'prefix'|'contains';value:string;direction:'in'|'out'|'both'};
export function safeMetadata(v:unknown):Metadata{
 const out:Metadata={};
 if(!v||typeof v!=='object'||Array.isArray(v))return out;
 for(const [k,x] of Object.entries(v).slice(0,80)){
  if(!/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+){0,4}$/.test(k)||k.length>150||k.split('.').some(p=>['__proto__','constructor','prototype'].includes(p)))continue;
  if(typeof x==='string'&&x.length<=250&&!/[\u0000-\u001f]/.test(x)||typeof x==='boolean'||typeof x==='number'&&Number.isSafeInteger(x))out[k]=x as string|number|boolean;
 }
 return out;
}
export function movementFields(d:AlfredData,t:Transaction):Metadata{
 const fields:Metadata={libelle:t.label,...safeMetadata(d.bankMetadata?.[t.id])};
 return fields;
}
export function isBankMovementCandidate(d:AlfredData,t:Transaction,allowPending=false){return t.source==='bank'&&(t.status==='booked'||allowPending&&t.status==='pending')&&t.amountCents!==0&&d.accounts.some(a=>a.id===t.accountId&&!a.archivedAt);}
const normalize=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/[’‘ʼ]/g,"'").replace(/\s+/g,' ').toLowerCase();
export function validCustomRule(r:CustomMovementRule){
 return !!r.id&&!!r.accountId&&/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+){0,4}$/.test(r.field)&&['exact','prefix','contains'].includes(r.operator)&&['in','out','both'].includes(r.direction)&&typeof r.value==='string'&&r.value.length<=250&&normalize(r.value).length>0&&(r.operator==='exact'||normalize(r.value).length>=3);
}
export function customRuleMatches(d:AlfredData,t:Transaction,r:CustomMovementRule,allowPending=false){
 if(t.accountId!==r.accountId||!isBankMovementCandidate(d,t,allowPending)||!validCustomRule(r)||r.direction!=='both'&&r.direction!==(t.amountCents<0?'out':'in'))return false;
 const fields=movementFields(d,t);if(!Object.hasOwn(fields,r.field))return false;
 const x=fields[r.field]!;if(typeof x!=='string'&&r.operator!=='exact')return false;
 const v=normalize(String(x)),p=normalize(r.value);
 return r.operator==='exact'?v===p:r.operator==='contains'?v.includes(p):v.startsWith(p)&&(!v[p.length]||/[\s\p{Punctuation}]/u.test(v[p.length]!));
}
export function customCandidates(d:AlfredData,r:CustomMovementRule){
 // An explicitly confirmed NEW rule supersedes earlier manual inclusions among its previewed rows.
 return d.transactions.filter(t=>customRuleMatches(d,t,r,true));
}
