import type { BudgetFrequency, Pocket, Transaction } from '../domain/types.ts';
import { normalizeMerchant, pocketMatches } from '../domain/pockets.ts';
import { assertCents } from '../domain/money.ts';
import { newId } from './repositories.ts';
import type { AlfredData, AlfredRepository } from './repositories.ts';
import { reservationView, euroPortfolio, recordExpense } from './reservation.ts';

export const rhythm:Record<BudgetFrequency,string>={once:'Ponctuel',weekly:'Hebdomadaire',monthly:'Mensuel',yearly:'Annuel'};
export function suggestions(name:string):string[] {
  switch(normalizeMerchant(name)){
    case 'courses':case 'alimentation':case 'alimentaire':return ['alimentaire','alimentation','supermarché','Carrefour','Leclerc','Lidl','Intermarché','Auchan'];
    case 'internet':case 'box':case 'internet box':return ['Free','Freebox'];
    default:return [];
  }
}
export function envelopeFigures(d:AlfredData,p:Pocket,day:string) {
  const funded=d.allocations.filter(a=>a.pocketId===p.id&&a.date<=day).reduce((n,a)=>assertCents(n+a.amountCents),0);
  const spent=d.transactions.filter(t=>t.amountCents<0&&t.date<=day).reduce((n,t)=>t.pocketAssignments.filter(a=>a.pocketId===p.id).reduce((k,a)=>assertCents(k+a.amountCents),n),0);
  return {funded,spent,left:assertCents(funded-spent)};
}
export type EnvelopeForm={id:string;name:string;budget:number;frequency:BudgetFrequency;words:string[]};
export async function saveEnvelope(r:AlfredRepository,accountId:string,form:EnvelopeForm,day:string,isNew:boolean) {
  if(!form.name.trim()||!form.id||assertCents(form.budget)<0||!Object.hasOwn(rhythm,form.frequency))throw Error('Vérifie le nom, le budget et la fréquence.');
  const d=await r.loadAll(), view=reservationView(d,accountId,day), old=view.pockets.find(p=>p.id===form.id);
  if(!isNew&&!old)throw Error('Pochette introuvable sur ce compte.');
  const p:Pocket={...(old??{id:form.id,accountId,color:'#146047'}),name:form.name.trim(),budgetFrequency:form.frequency,
    merchantPatterns:[...new Map(form.words.map(w=>[normalizeMerchant(w),w.trim()])).entries()].filter(([key])=>key).map(([,value])=>value)};
  if(isNew && old) {
    if(old.name===p.name && envelopeFigures(d,old,day).funded===form.budget && old.budgetFrequency===form.frequency &&
       JSON.stringify(old.merchantPatterns??[])===JSON.stringify(p.merchantPatterns)) return;
    throw Error('Cette pochette existe déjà.');
  }
  const {funded,spent}=envelopeFigures(d,p,day), delta=assertCents(form.budget-funded);
  const adjustment=delta?{id:newId('allocation'),pocketId:p.id,amountCents:delta,date:day,source:'manual' as const,note:'Budget de la pochette'}:undefined;
  const draft={...d,pockets:[...d.pockets.filter(x=>x.id!==p.id),p],allocations:adjustment?[...d.allocations,adjustment]:d.allocations};
  assertCents(form.budget-spent);euroPortfolio(draft,day);
  await r.saveEnvelope(p,isNew,adjustment);
}
export type Choice=string|null|'auto';
export function resolveEnvelope(pockets:Pocket[],accountId:string,label:string,category:string,choice:Choice){
  const matches=pocketMatches({accountId,label,categoryId:category},pockets);
  const ambiguous=choice==='auto'&&matches.length>1;
  return {matches,ambiguous,id:choice==='auto'?(matches.length===1?matches[0]!.pocket.id:null):choice};
}
export async function recordMatched(r:AlfredRepository,accountId:string,label:string,category:string,amount:number,day:string,id:string,choice:Choice){
  const d=await r.loadAll(), view=reservationView(d,accountId,day);
  const result=resolveEnvelope(view.pockets,accountId,label,category,choice);
  if(result.ambiguous)throw Error('Plusieurs pochettes correspondent : choisis-en une ou laisse la dépense sans pochette.');
  await recordExpense(r,accountId,result.id,amount,label,day,id,category);
}
export async function reassign(r:AlfredRepository,accountId:string,txId:string,pocketId:string|null,day:string){
  const d=await r.loadAll(), view=reservationView(d,accountId,day);
  const tx=d.transactions.find(t=>t.id===txId&&t.accountId===accountId&&t.amountCents<0&&t.status==='booked');
  if(!tx||tx.pocketAssignments.length>1|| (pocketId!==null&&!view.pockets.some(p=>p.id===pocketId)))throw Error('Ce paiement ne peut pas être reclassé ici.');
  const next:Transaction={...tx,pocketAssignments:pocketId?[{pocketId,amountCents:-tx.amountCents}]:[]};
  if(JSON.stringify(tx.pocketAssignments)===JSON.stringify(next.pocketAssignments))return;
  euroPortfolio({...d,transactions:d.transactions.map(t=>t.id===txId?next:t)},day);
  await r.updateTransaction(next);
}
