import {budgetProjection,type BudgetProjection} from './bankPending.ts';
import {validSymbol,validColor} from '../design/pocketAppearance.ts';
import type { AlfredData, AlfredRepository } from './repositories.ts';
import { newId } from './repositories.ts';
import type { Pocket } from '../domain/types.ts';
import { assertCents } from '../domain/money.ts';
import { addMonths, dateInMonth, monthKeyOf } from '../domain/dates.ts';
import { envelopeFigures } from './monthly.ts';
import { lastPay } from './provisions.ts';
import { reservationView, euroPortfolio } from './reservation.ts';
import {envelopeDraft,pocketImpact,type EnvelopeAdjustment,type PocketImpact} from './envelopeDraft.ts';
import type {PaydaySchedule} from './dailyBudget.ts';

export function goalProgress(d:AlfredData,p:Pocket,day:string,projectedPay?:string,configuredDay?:number,projection?:BudgetProjection){
  const project=budgetProjection(d,day,projection);
  const saved=assertCents(Math.max(0,envelopeFigures(d,p,day,project).left)+confirmedGoalTransfers(d,p,day,project)),target=p.targetCents!,remaining=Math.max(0,target-saved);
  const step=p.accountId===d.salary?.accountId?p.paydayFundingCents??0:0;
  const periods=remaining===0?0:step?Math.ceil(remaining/step):null;
  const confirmed=lastPay(d,p.accountId,day)?.until,next=confirmed&&confirmed>day?confirmed:projectedPay;
  const estimate=next&&next>day&&periods!==null&&periods>0&&periods<=1200?
    dateInMonth(addMonths(monthKeyOf(next),periods-1),configuredDay??Number(next.slice(8))):null;
  return {saved,target,remaining,step,periods,estimate};
}

export type GoalInput={id:string;name:string;target:number;step:number;saved:number;words:string[];icon?:string;color?:string};
function prepareGoal(d:AlfredData,accountId:string,input:GoalInput,day:string,isNew:boolean,projection?:BudgetProjection){
  if(!input.id||!input.name.trim()||assertCents(input.target)<=0||assertCents(input.step)<0||assertCents(input.saved)<0)throw Error('Vérifie le nom, la cible et les montants.');
  if(input.icon!==undefined&&!validSymbol(input.icon)||input.color!==undefined&&!validColor(input.color))throw Error('Apparence de la pochette invalide.');
  const project=budgetProjection(d,day,projection),view=reservationView(d,accountId,day,undefined,project),old=view.pockets.find(p=>p.id===input.id);
  if(isNew?d.pockets.some(p=>p.id===input.id):!old||old.budgetFrequency!=='goal')throw Error('Objectif absent ou déjà enregistré.');
  if(input.step>0 && d.salary?.accountId!==accountId)throw Error('L’alimentation à la paie est réservée au compte qui la reçoit.');
  const prior=old?envelopeFigures(d,old,day,project).left:0;
  if(input.saved>input.target&&input.saved!==prior)throw Error('La mise de côté ne peut pas dépasser la cible.');
  const p:Pocket={...old,id:input.id,accountId,name:input.name.trim(),color:input.color??old?.color??'#146047',...(input.icon!==undefined?{icon:input.icon}:{}),
    budgetFrequency:'goal',targetCents:input.target,paydayFundingCents:input.step,
    merchantPatterns:[...new Set(input.words.map(x=>x.trim()).filter(Boolean))]};
  const delta=assertCents(input.saved-prior);
  const adjustment:EnvelopeAdjustment|undefined=delta?{pocketId:p.id,date:day,amountCents:delta,source:'manual',note:'Ajustement de l’objectif'}:undefined;
  const draft=envelopeDraft(d,p,isNew,adjustment,day),portfolio=euroPortfolio(draft,day);
  return {pocket:p,adjustment,draft,impact:{before:view.unallocatedCents,after:portfolio.rows.find(r=>r.account.id===accountId)?.view.unallocatedCents}};
}
export async function saveGoal(r:AlfredRepository,accountId:string,input:GoalInput,day:string,isNew:boolean,preferencesJson?:string){
  const plan=prepareGoal(await r.loadAll(),accountId,input,day,isNew);
  await r.saveEnvelope(plan.pocket,isNew,plan.adjustment?{id:newId('allocation'),...plan.adjustment}:undefined,day,preferencesJson);
}

/** Booked and verified provisional bank debits deliberately linked as savings transfers contribute. Legacy allocations remain intact. */
export function confirmedGoalTransfers(d:AlfredData,p:Pocket,day:string,projection?:BudgetProjection){
 const ignored=new Set((d.bankInternalMovements??[]).map(t=>t.id)),history=new Set(d.bankHistoryOnlyIds??[]);
 return (budgetProjection(d,day,projection).assignedByPocket.get(p.id)??[]).reduce((n,{transaction:t,assignment:a})=>a.goalTransfer&&t.accountId===p.accountId&&t.source==='bank'&&t.status==='booked'&&t.amountCents<0&&t.date<=day&&!ignored.has(t.id)&&!history.has(t.id)?assertCents(n+a.amountCents):n,0);
}
type TransferGoalInput=Omit<GoalInput,'saved'|'step'>;
function transferGoalInput(d:AlfredData,accountId:string,input:TransferGoalInput,day:string,projection?:BudgetProjection):GoalInput{
 const old=d.pockets.find(p=>p.id===input.id&&p.accountId===accountId);
 return {...input,step:0,saved:old?envelopeFigures(d,old,day,projection).left:0};
}
export function previewTransferGoalImpact(d:AlfredData,accountId:string,input:TransferGoalInput|null,day:string,isNew:boolean,schedule?:PaydaySchedule):PocketImpact|null{
 if(input===null)return null;
 try{
  const project=budgetProjection(d,day),plan=prepareGoal(d,accountId,transferGoalInput(d,accountId,input,day,project),day,isNew,project);
  // Goal save validation historically uses no configured schedule. Never
  // reuse its totals for a preview with a potentially different pay horizon.
  return pocketImpact(d,plan.draft,accountId,day,schedule,schedule===undefined?plan.impact:undefined);
 }catch{return null;}
}
export async function saveTransferGoal(r:AlfredRepository,accountId:string,input:TransferGoalInput,day:string,isNew:boolean,preferencesJson?:string){
 const d=await r.loadAll();return saveGoal(r,accountId,transferGoalInput(d,accountId,input,day),day,isNew,preferencesJson);
}
