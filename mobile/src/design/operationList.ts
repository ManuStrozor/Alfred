import {assertCivilDate} from '../domain/dates.ts';
import type {Transaction} from '../domain/types.ts';
export type OperationMode='all'|'debits'|'credits'|'ignored'|'copies'|'legacy';
export const sections=[{id:'home',label:'Accueil',icon:'⌂'},{id:'accounts',label:'Comptes',icon:'▤'},{id:'pockets',label:'Pochettes',icon:'▦'},{id:'operations',label:'Opérations',icon:'⇄'},{id:'forecast',label:'Prévisions',icon:'↗'}] as const;
export type Section=typeof sections[number]['id'];
export const normalizeSearch=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
export function operationList(txs:Transaction[],accountId:string|null,mode:OperationMode,query:string,pocketNames:Record<string,string>={},from?:string){
 const q=normalizeSearch(query);
 return txs.filter(t=>(!accountId||t.accountId===accountId)&&(!from||t.date>=from)&&(mode==='debits'?t.amountCents<0:mode==='credits'?t.amountCents>=0:mode==='ignored'?true:t.status==='booked'||t.status==='pending')).filter(t=>!q||normalizeSearch([t.label,t.date,t.date.split('-').reverse().join('/'),t.categoryId??'',...t.pocketAssignments.map(a=>pocketNames[a.pocketId]??'')].join(' ')).includes(q)).slice().sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
}

export function historyStart(today:string,days:30|60|90){assertCivilDate(today);return new Date(Date.parse(today)-(days-1)*86400000).toISOString().slice(0,10);}

export function customHistoryValid(from:string,to:string,today:string){
 try{assertCivilDate(from);assertCivilDate(to);assertCivilDate(today);return from>='0001-01-01'&&from<=to&&to<=today;}catch{return false;}
}
export function twoYearsBefore(today:string){
 assertCivilDate(today);const y=Number(today.slice(0,4))-2,m=Number(today.slice(5,7)),d=Number(today.slice(8));
 const max=new Date(Date.UTC(y,m,0)).getUTCDate();
 return String(y).padStart(4,'0')+'-'+String(m).padStart(2,'0')+'-'+String(Math.min(d,max)).padStart(2,'0');
}

/** A scoped banking warning must not create even an empty card when there is nothing to review. */
export function hasBankReviewWarning(gaps:Record<string,{withheld:number}>|undefined,accountId:string|null){
 return Object.entries(gaps??{}).some(([id,g])=>(!accountId||id===accountId)&&g.withheld>0);
}
