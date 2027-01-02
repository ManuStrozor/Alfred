import {budgetPrefs,type PaydaySchedule} from './dailyBudget.ts';
import {createBudgetProjection} from './bankPending.ts';
import type { BudgetFrequency, Pocket, Transaction } from '../domain/types.ts';
import {validSymbol,validColor} from '../design/pocketAppearance.ts';
import {configureCommitment,nextCommitmentDue,historicalPocket,validateCommitment,protectSettledCommitment,explicitRetroactiveDue} from './commitments.ts';
import {protectedFuture,annualCredits} from './provisions.ts';
import {envelopeDraft,withDueOpenings,pocketImpact,type EnvelopeAdjustment,type PocketImpact} from './envelopeDraft.ts';
import { validRule } from '../domain/calendar.ts';
import { normalizeMerchant, pocketMatches } from '../domain/pockets.ts';
import { assertCents } from '../domain/money.ts';
import { newId } from './repositories.ts';
import type { AlfredData, AlfredRepository } from './repositories.ts';
import { reservationView, euroPortfolio, recordExpense } from './reservation.ts';

export const rhythm:Record<BudgetFrequency,string>={once:'Ponctuel',weekly:'Hebdomadaire',monthly:'Mensuel',yearly:'Annuel',goal:'Objectif d’épargne'};
export function suggestions(name:string):string[] {
  switch(normalizeMerchant(name)){
    case 'courses':case 'alimentation':case 'alimentaire':return ['alimentaire','alimentation','supermarché','Carrefour','Leclerc','Lidl','Intermarché','Auchan'];
    case 'internet':case 'box':case 'internet box':return ['Free','Freebox'];
    default:return [];
  }
}
export { envelopeFigures } from './monthly.ts';
import { envelopeFigures } from './monthly.ts';
export type EnvelopeForm={id:string;name:string;budget:number;frequency:BudgetFrequency;words:string[];calendarRule?:string;icon?:string;color?:string;commitment?:Pocket["commitment"]|null};
function validateEnvelopeForm(form:EnvelopeForm){
  if(!form.name.trim()||!form.id||assertCents(form.budget)<0||!Object.hasOwn(rhythm,form.frequency))throw Error('Vérifie le nom, le budget et la fréquence.');
  if(form.calendarRule!==undefined&&!validRule(form.calendarRule,form.frequency))throw Error('Choisis un jour de renouvellement valide.');
  if(form.icon!==undefined&&!validSymbol(form.icon)||form.color!==undefined&&!validColor(form.color))throw Error('Apparence de la pochette invalide.');
}
/** Common form interpretation for the persisted mutation and the local preview. */
export function prepareEnvelope(d:AlfredData,accountId:string,form:EnvelopeForm,day:string,isNew:boolean,schedule?:PaydaySchedule){
  validateEnvelopeForm(form);
  const project=createBudgetProjection(d,day,{schedule}),view=reservationView(d,accountId,day,schedule,project),old=view.pockets.find(p=>p.id===form.id);
  if(!isNew&&!old)throw Error('Pochette introuvable sur ce compte.');
  if(form.frequency==='goal'||old?.budgetFrequency==='goal')throw Error('Utilise le formulaire objectif.');
  if(form.commitment)validateCommitment(form.commitment);
  const priorContract=old?.commitment,committed=priorContract&&d.renewals?.some(e=>(e.provisionedOn??e.day)>=(priorContract.since??priorContract.firstDue)&&e.annual?.some(a=>a.id===old?.id&&a.amount>0));
  if(committed&&(form.commitment===null||form.commitment&&(form.commitment.firstDue!==priorContract.firstDue||form.commitment.frequency!==priorContract.frequency||form.commitment.interval!==priorContract.interval)))throw Error('Des provisions sont déjà enregistrées. Conserve la cadence et indique une date de fin.');
  const first=old&&!old.commitment&&form.commitment?.frequency==='yearly'?nextCommitmentDue(form.commitment,day):null;
  const carry=old&&first&&old.budgetFrequency==='yearly'?Math.max(0,Math.max(0,envelopeFigures(d,old,day,project).left)+protectedFuture(d,old,day,project)-annualCredits(d,old,day,first.date)):0;
  if(old?.commitment&&form.commitment===undefined&&form.budget!==old.budgetCents)throw Error('Modifie les tarifs datés de cet engagement.');
  const commitment=configureCommitment(old,form.commitment,day,carry);
  if(old?.commitment&&form.commitment!==undefined)protectSettledCommitment(d,old,commitment,day,project);
  const restored=old?.commitment&&!commitment?historicalPocket(old):undefined;
  const p:Pocket={...(old??{id:form.id,color:'#146047'}),accountId,name:form.name.trim(),budgetFrequency:commitment?.frequency??restored?.budgetFrequency??form.frequency,budgetCents:commitment?(old?.budgetCents??form.budget):restored?.budgetCents??form.budget,commitment,
    ...(form.icon!==undefined?{icon:form.icon}:{}),...(form.color!==undefined?{color:form.color}:{}),
    merchantPatterns:[...new Map(form.words.map(w=>[normalizeMerchant(w),w.trim()])).entries()].filter(([key])=>key).map(([,value])=>value)};
  const rule=form.calendarRule??(old?.budgetFrequency===form.frequency?old?.schedule?.rule:undefined);
  p.schedule=commitment?undefined:restored?.schedule??(rule?(old?.schedule?.rule===rule?old.schedule:{rule,since:day}):undefined);
  if(!p.commitment)delete p.commitment;
  if(isNew && old) {
    if(old.name===p.name && old.schedule?.rule===p.schedule?.rule && (p.commitment?old.budgetCents===p.budgetCents:envelopeFigures(d,old,day,project).funded===form.budget) && old.budgetFrequency===form.frequency && old.icon===p.icon && old.color===p.color &&
       JSON.stringify(old.merchantPatterns??[])===JSON.stringify(p.merchantPatterns)&&JSON.stringify(old.commitment)===JSON.stringify(p.commitment)) return null;
    throw Error('Cette pochette existe déjà.');
  }
  const {funded,spent}=old?envelopeFigures(d,old,day,project):{funded:0,spent:0}, delta=commitment||restored&&old?.commitment?.legacy?.budgetFrequency!==undefined||form.frequency==='yearly'&&p.schedule?0:assertCents(form.budget-(restored?0:funded));
  const adjustment:EnvelopeAdjustment|undefined=delta?{pocketId:p.id,amountCents:delta,date:day,source:'manual',note:'Budget de la pochette'}:undefined;
  const draft=envelopeDraft(d,p,isNew,adjustment,day);
  assertCents(form.budget-spent);const portfolio=euroPortfolio(draft,day,schedule);
  return {pocket:p,adjustment,draft,impact:{before:view.unallocatedCents,after:portfolio.rows.find(r=>r.account.id===accountId)?.view.unallocatedCents}};
}
export function previewEnvelopeImpact(data:AlfredData,accountId:string,form:EnvelopeForm|null,day:string,isNew:boolean,schedule?:PaydaySchedule):PocketImpact|null{
  if(form===null)return null;
  try{const before=withDueOpenings(data,day),plan=prepareEnvelope(before,accountId,form,day,isNew,schedule);return pocketImpact(before,plan?.draft??before,accountId,day,schedule,plan?.impact);}catch{return null;}
}
export async function saveEnvelope(r:AlfredRepository,accountId:string,form:EnvelopeForm,day:string,isNew:boolean,preferencesJson?:string) {
  validateEnvelopeForm(form);await r.refreshCalendar(day);
  const d=await r.loadAll(),schedule=budgetPrefs(await r.getPreferencesJson()).paydaySchedule,plan=prepareEnvelope(d,accountId,form,day,isNew,schedule);
  if(plan)await r.saveEnvelope(plan.pocket,isNew,plan.adjustment?{id:newId('allocation'),...plan.adjustment}:undefined,day,preferencesJson);
}
export type Choice=string|null|'auto';
export function resolveEnvelope(pockets:Pocket[],accountId:string,label:string,category:string,choice:Choice,date?:string){
  const matches=pocketMatches({accountId,label,categoryId:category,date},pockets);
  const ambiguous=choice==='auto'&&matches.length>1;
  return {matches,ambiguous,id:choice==='auto'?(matches.length===1?matches[0]!.pocket.id:null):choice};
}
export async function recordMatched(r:AlfredRepository,accountId:string,label:string,category:string,amount:number,day:string,id:string,choice:Choice){
  const d=await r.loadAll(), view=reservationView(d,accountId,day);
  const result=resolveEnvelope(view.pockets,accountId,label,category,choice,day);
  if(result.ambiguous)throw Error('Plusieurs pochettes correspondent : choisis-en une ou laisse la dépense sans pochette.');
  await recordExpense(r,accountId,result.id,amount,label,day,id,category);
}
export async function reassign(r:AlfredRepository,accountId:string,txId:string,pocketId:string|null,day:string){
  const d=await r.loadAll(), view=reservationView(d,accountId,day);
  const tx=d.transactions.find(t=>t.id===txId&&t.accountId===accountId&&t.amountCents<0&&t.status==='booked');
  if(tx&&d.bankHistoryOnlyIds?.includes(tx.id))throw Error('Historique personnalisé : synchronise le compte avant de modifier le budget.');
  if(tx?.source==='bank'&&tx.date<(d.accounts.find(a=>a.id===accountId)?.openingDate??tx.date))throw Error('Historique antérieur au suivi : la pochette actuelle ne doit pas être débitée.');
  if(!tx||tx.pocketAssignments.length>1|| (pocketId!==null&&!view.pockets.some(p=>p.id===pocketId)))throw Error('Ce paiement ne peut pas être reclassé ici.');
  const dest=view.pockets.find(p=>p.id===pocketId);
  const project=createBudgetProjection(d,day,{schedule:budgetPrefs(await r.getPreferencesJson()).paydaySchedule}),retroactiveDue=dest&&explicitRetroactiveDue(d,dest,tx,day,project);
  if((tx.pocketAssignments[0]?.pocketId??null)===pocketId&&(!retroactiveDue||tx.pocketAssignments[0]?.retroactiveDue===retroactiveDue))return;
  const part=dest?.budgetFrequency==='goal'?Math.min(-tx.amountCents,Math.max(0,envelopeFigures(d,dest,day).left)):-tx.amountCents;
  const next:Transaction={...tx,pocketAssignments:pocketId&&part>0?[{pocketId,amountCents:part,...(retroactiveDue?{retroactiveDue}:{})}]:[]};
  if(JSON.stringify(tx.pocketAssignments)===JSON.stringify(next.pocketAssignments))return;
  euroPortfolio({...d,transactions:d.transactions.map(t=>t.id===txId?next:t)},day);
  await r.updateTransaction(next);
}
