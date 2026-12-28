import type {AlfredData} from './repositories.ts';
import type {Transaction} from '../domain/types.ts';
import type {BudgetRule} from './dailyBudget.ts';
import {envelopeFigures} from './monthly.ts';
import {isCivilDate} from '../domain/dates.ts';

const validRule=(v:unknown):v is BudgetRule=>['Besoins','Envies','Épargne','Dette'].includes(String(v));
const id=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=400;
const genericLabels=new Set(['opération bancaire','operation bancaire','sans libellé','[mandat]','prélèvement','prelevement','prélèvement sepa','prelevement sepa','sepa','carte','paiement','paiement carte','virement']);
const token=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v);
export const normalizedMerchant=(v:string)=>v.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('fr-FR');
export const validCategory=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=100&&!/[\u0000-\u001f]/.test(v);
export type OperationMatcher={id:string;accountId:string;exampleId:string;label:string;criterion:'label'|'mandate';value:string;from:string;pocketId:string|null;budgetRule?:BudgetRule;category?:string;enabled:boolean};
export type MatchingPrefs={operationMatchers:OperationMatcher[];matchingReviewIds:string[];operationCategories:string[]};
export function validMatcher(v:unknown):v is OperationMatcher{
 const r=v as OperationMatcher|null;
 return !!r&&id(r.id)&&id(r.accountId)&&id(r.exampleId)&&typeof r.label==='string'&&r.label.length>0&&r.label.length<=130&&
 (r.criterion==='mandate'?token(r.value):r.criterion==='label'&&typeof r.value==='string'&&r.value===normalizedMerchant(r.label)&&r.value.length>=3&&!genericLabels.has(r.value))&&
 typeof r.from==='string'&&isCivilDate(r.from)&&(r.pocketId===null||id(r.pocketId))&&(r.budgetRule===undefined||validRule(r.budgetRule))&&(r.category===undefined||validCategory(r.category))&&typeof r.enabled==='boolean';
}
export function matchingPrefs(input:Record<string,unknown>):MatchingPrefs{
 return {operationMatchers:Array.isArray(input.operationMatchers)?input.operationMatchers.filter(validMatcher):[],
 matchingReviewIds:Array.isArray(input.matchingReviewIds)?[...new Set(input.matchingReviewIds.filter(id))]:[],
 operationCategories:Array.isArray(input.operationCategories)?[...new Set(input.operationCategories.filter(validCategory))]:[]};
}
export function isMatchable(d:AlfredData,t:Transaction,allowHistory=false){
 return t.source==='bank'&&t.status==='booked'&&t.amountCents<0&&d.accounts.some(a=>a.id===t.accountId&&!a.archivedAt&&a.currency==='EUR'&&a.type==='checking'&&(allowHistory||a.openingDate<=t.date))&&
 (allowHistory||!d.bankHistoryOnlyIds?.includes(t.id))&&!d.bankInternalMovements?.some(x=>x.id===t.id)&&!t.forecastOccurrenceId;
}
export function mandateEvidence(d:AlfredData,t:Transaction){
 const v=d.bankMetadata?.[t.id]?.mandate_evidence;return token(v)?v:undefined;
}
export function matcherFrom(d:AlfredData,t:Transaction,ruleId:string,from:string,pocketId:string|null,budgetRule?:BudgetRule,category?:string):OperationMatcher{
 if(!isMatchable(d,t,true))throw Error('Choisis une dépense bancaire confirmée.');
 const mandate=mandateEvidence(d,t),r:OperationMatcher={id:ruleId,accountId:t.accountId,exampleId:t.id,label:t.label,criterion:mandate?'mandate':'label',value:mandate??normalizedMerchant(t.label),from,pocketId,budgetRule,category,enabled:true};
 if(!validMatcher(r))throw Error('Ce libellé est trop générique pour une règle automatique.');
 return r;
}
export function matchingCandidates(d:AlfredData,t:Transaction,rules:OperationMatcher[],historical=false){
 if(!isMatchable(d,t,historical))return [];
 const mandate=mandateEvidence(d,t),label=normalizedMerchant(t.label);
 return rules.filter(r=>r.enabled&&r.accountId===t.accountId&&(historical||t.date>=r.from)&&
   (r.criterion==='mandate'?mandate===r.value||!mandate&&label===normalizedMerchant(r.label):label===r.value));
}
export function matcherApplicable(d:AlfredData,t:Transaction,r:OperationMatcher){
 return validMatcher(r)&&r.accountId===t.accountId&&(r.pocketId===null||d.pockets.some(p=>p.id===r.pocketId&&p.accountId===t.accountId&&!p.archivedAt));
}
/** Only an unambiguous exact match is automatic. Missing mandate evidence on a
 * mandate rule, overlaps and conflicts with existing pocket matching require review. */
export function automaticMatcher(d:AlfredData,t:Transaction,rules:OperationMatcher[],legacyAmbiguous=false){
 const candidates=matchingCandidates(d,t,rules);
 if(!candidates.length)return {rule:null,review:false};
 const r=candidates[0]!;
 const distinctMandates=r.criterion==='label'?new Set(d.transactions.filter(x=>x.accountId===t.accountId&&normalizedMerchant(x.label)===r.value).map(x=>mandateEvidence(d,x)).concat(mandateEvidence(d,t)).filter(Boolean)):new Set();
 if(candidates.length!==1||distinctMandates.size>1||legacyAmbiguous||!matcherApplicable(d,t,r)||r.criterion==='mandate'&&mandateEvidence(d,t)!==r.value||
   t.pocketAssignments.some(a=>a.pocketId!==r.pocketId)||t.pocketAssignments.length>1)return {rule:null,review:true};
 return {rule:r,review:false};
}
export function classifyMatched(d:AlfredData,t:Transaction,r:OperationMatcher,day:string):Transaction{
 if(!isMatchable(d,t)||!matcherApplicable(d,t,r)||t.pocketAssignments.length>1)throw Error('Rapprochement incompatible.');
 const pocket=d.pockets.find(p=>p.id===r.pocketId);
 const already=t.pocketAssignments[0]?.pocketId===r.pocketId?(t.pocketAssignments[0]?.amountCents??0):0;
 const part=pocket?.budgetFrequency==='goal'?Math.min(-t.amountCents,Math.max(0,envelopeFigures(d,pocket,day).left+already)):-t.amountCents;
 return {...t,categoryId:r.category??t.categoryId,pocketAssignments:pocket&&part>0?[{pocketId:pocket.id,amountCents:part}]:[]};
}
export function suggestedMatches(d:AlfredData,rules:OperationMatcher[]){
 const groups=new Map<string,Transaction[]>();
 for(const t of d.transactions){
  if(!isMatchable(d,t,true)||matchingCandidates(d,t,rules,true).length)continue;
  const mandate=mandateEvidence(d,t),label=normalizedMerchant(t.label);
  if(!mandate&&(label.length<3||genericLabels.has(label)))continue;
  const key=JSON.stringify([t.accountId,mandate?'mandate':'label',mandate??label]);
  groups.set(key,[...(groups.get(key)??[]),t]);
 }
 return [...groups.values()].filter(g=>new Set(g.map(t=>t.date)).size>=2).map(g=>({example:g.sort((a,b)=>b.date.localeCompare(a.date))[0]!,count:g.length})).sort((a,b)=>b.count-a.count);
}
export function availableCategories(data:AlfredData,categories:string[]=[]){
 return [...new Set([...categories,...data.transactions.map(t=>t.categoryId).filter(validCategory)])].sort((a,b)=>a.localeCompare(b,'fr'));
}
