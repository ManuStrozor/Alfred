import type {LocalSnapshot} from './localRefresh.ts';
import {chatGptAccounts,datedBankReference} from './chatGptExport.ts';
import {accountDailyBudget,inBudgetPeriod,type budgetPeriod} from './dailyBudget.ts';
import {budgetProjection,type BudgetProjection} from './bankPending.ts';
import {cycleOutlook,monthlyAnalysis} from './parity.ts';
import {cyclePocketCosts} from './cycleForecast.ts';
import {reservationView} from './reservation.ts';
import {canonicalOperationCategories} from './operationMatching.ts';
import {isCivilDate} from '../domain/dates.ts';
import {assertCents} from '../domain/money.ts';
import type {Account} from '../domain/types.ts';

type Period=ReturnType<typeof budgetPeriod>;
type RhythmOrigin='received'|'linked'|'estimated';
type AccountDetails={
 budget_initial_centimes:number|null;rythme_initial_centimes:number|null;duree_cycle_jours:number|null;
 origine_rythme:RhythmOrigin|null;solde_date:string|null;
 /** New producer context only: never replace an unknown value date with the day of publication. */
 solde_origine?:'bancaire'|'liquidites_confirmees'|'registre_local'|null;
 rapprochement:null|{du:string;au:string;manquants:number;ambigus:number;ecartes:number};
 operations_a_verifier:number;
};
const validMoney=(x:number|null|undefined):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&Math.abs(x)<=1e12;
const validCount=(x:number):boolean=>Number.isSafeInteger(x)&&x>=0;
const knownBalance=(snapshot:LocalSnapshot,account:Account)=>{
 const ref=snapshot.data.bankBalanceReferences?.[account.id];
 return ref&&ref.balanceType!=='OTHR'&&Number.isFinite(Date.parse(ref.observedAt))&&isCivilDate(ref.asOf)&&ref.asOf<=snapshot.day?ref:null;
};

/** Reuse the exact dashboard reference; do not make an opening balance into
 * income and do not claim a positive pace for a nonpositive reference. Only
 * current eligible budget accounts receive a reference (same as the budget
 * export). An observed bank balance has its separate civil date; it is not
 * the date when this snapshot was generated. */
export function accountDetails(snapshot:LocalSnapshot,account:Account,projection:BudgetProjection,from:string|null,publicationTime?:Date):AccountDetails{
 const {data,prefs,day}=snapshot,project=budgetProjection(data,day,projection,prefs.paydaySchedule);
 const cutoff=from&&isCivilDate(from)&&from<=day?from:null;
 const gap=data.bankReferenceGaps?.[account.id];
 const rapprochement=cutoff&&gap&&isCivilDate(gap.from)&&isCivilDate(gap.to)&&gap.from>=cutoff&&gap.from<=gap.to&&gap.to<=day&&[gap.missing,gap.ambiguous,gap.withheld].every(validCount)
  ?{du:gap.from,au:gap.to,manquants:gap.missing,ambigus:gap.ambiguous,ecartes:gap.withheld}:null;
 // Same verified rows as the local matching page, without exporting any
 // merchant label, provider ID, metadata or candidate IDs.
 const reviews=new Set(prefs.matchingReviewIds??[]);
 const activeReviews=new Set(project.booked.filter(t=>cutoff&&t.status==='booked'&&t.accountId===account.id&&t.date>=cutoff&&t.date<=day&&reviews.has(t.id)).map(t=>t.id));
 for(const p of project.effective)if(cutoff&&p.accountId===account.id&&!p.ignored&&p.budgetDate&&p.budgetDate>=cutoff&&p.budgetDate<=day&&(p.matchingReview||reviews.has(p.id)))activeReviews.add(p.id);
 const reference=publicationTime===undefined?knownBalance(snapshot,account):datedBankReference(snapshot,account,publicationTime);
 const result:AccountDetails={
  budget_initial_centimes:null,rythme_initial_centimes:null,duree_cycle_jours:null,origine_rythme:null,
  solde_date:reference?.balanceType==='OTHR'&&!reference.referenceDateKnown?null:reference?.asOf??null,rapprochement,operations_a_verifier:activeReviews.size
 };
 if(publicationTime!==undefined){
  const connected=account.id.startsWith('eb:')||!!data.bankBalanceReferences?.[account.id];
  result.solde_origine=reference?(reference.balanceType==='OTHR'?'liquidites_confirmees':'bancaire'):connected?null:'registre_local';
 }
 if(!chatGptAccounts(snapshot,publicationTime).some(a=>a.id===account.id)||(account.id.startsWith('eb:')||data.bankBalanceReferences?.[account.id])&&!reference)return result;
 try{
  const daily=accountDailyBudget(data,account.id,day,prefs.dailyGoalEuros*100,prefs.paydaySchedule,prefs.weatherThresholds,prefs.operationRules,project);
  if(daily.cycleDays===null||!Number.isSafeInteger(daily.cycleDays)||daily.cycleDays<1||daily.cycleDays>366)return result;
  result.duree_cycle_jours=daily.cycleDays;
  if(validMoney(daily.initial)){
   result.budget_initial_centimes=daily.initial;
   result.origine_rythme=daily.initialSource;
   const pace=daily.initialPace===null?null:Math.round(daily.initialPace);
   result.rythme_initial_centimes=validMoney(pace)?pace:null;
  }
 }catch{/* An unavailable calculation is not an estimated reference. */}
 return result;
}

/** Never aggregate history outside the consent window, even when a salary
 * cycle straddles the boundary. Keep explicit same-day closing assignments
 * exactly as the canonical analysis does. Filter the ephemeral projection,
 * not persisted local data; both base cycle totals and category detail must
 * come from this same clipped selection. */
export function sharedCycleAnalysis(snapshot:LocalSnapshot,accountId:string,period:Period,projection:BudgetProjection,from:string){
 const {data,prefs,day}=snapshot;
 if(!isCivilDate(from)||from>day||period.from>day||period.end<from)return null;
 const project=budgetProjection(data,day,projection,prefs.paydaySchedule);
 const transactions=project.transactions.filter(t=>t.accountId===accountId&&t.date>=from&&inBudgetPeriod(period,t,day));
 if(period.end===from&&!transactions.length)return null;
 const partial=from>period.from,coverage=partial?from:period.from;
 const analysis=monthlyAnalysis(data,period.month,accountId,day,prefs.pocketRules,prefs.operationRules,period,{...project,transactions});
 return {analysis,debut_couverture:coverage,partiel:partial};
}
const mask='Catégorie masquée',uncategorized='Non catégorisé',other='Autres catégories';
const publicRules=new Set(['Besoins','Envies','Épargne','Dette','Non classé']);
function grouped(rows:{label:string;cents:number}[],label:(value:string)=>string){
 const totals=new Map<string,number>();
 for(const row of rows){
  const key=label(row.label);
  totals.set(key,assertCents((totals.get(key)??0)+row.cents));
 }
 return [...totals].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'fr'));
}
function limitCategories(rows:[string,number][]):[string,number][]{
 if(rows.length<=32)return rows;
 const selected=rows.filter(([key])=>key!==other).slice(0,31);
 const included=new Set(selected.map(([key])=>key));
 const remainder=rows.filter(([key])=>!included.has(key)).reduce((sum,[,n])=>assertCents(sum+n),0);
 return [...selected,[other,remainder]];
}
export function cycleDetailsFromShared(shared:NonNullable<ReturnType<typeof sharedCycleAnalysis>>,labels:boolean,sanitize:(s:string)=>string){
 const categories=limitCategories(grouped(shared.analysis.categories,s=>canonicalOperationCategories.has(s)||s===uncategorized?s:labels?sanitize(s)||mask:mask))
  .map(([categorie,centimes])=>({categorie,centimes}));
 const regles=grouped(shared.analysis.rules,s=>publicRules.has(s)?s:'Non classé').map(([regle,centimes])=>({regle,centimes}));
 return {debut_couverture:shared.debut_couverture,partiel:shared.partiel,categories,regles};
}
export function cycleDetails(snapshot:LocalSnapshot,accountId:string,period:Period,projection:BudgetProjection,from:string,labels:boolean,sanitize:(s:string)=>string){
 const shared=sharedCycleAnalysis(snapshot,accountId,period,projection,from);
 return shared?cycleDetailsFromShared(shared,labels,sanitize):null;
}

/** The analysis page's noncumulative comparison, per authorized account.
 * Current availability is exported only when the current budget is eligible;
 * later values are estimates with the actual independent-cycle engine's
 * inclusive charges (pockets, provisions, goals and outside plans). Never
 * export a portfolio sum or the names of missing-date pockets. */
export function outlookDetails(snapshot:LocalSnapshot,accountMap:Map<string,string>,projection:BudgetProjection,publicationTime?:Date){
 const {data,prefs,day}=snapshot;
 const project=budgetProjection(data,day,projection,prefs.paydaySchedule);
 const current=new Set(chatGptAccounts(snapshot,publicationTime).filter(a=>!a.id.startsWith('eb:')&&!data.bankBalanceReferences?.[a.id]||(publicationTime===undefined?knownBalance(snapshot,a):datedBankReference(snapshot,a,publicationTime))).map(a=>a.id));
 // Exclude accounts for which no balance can be read on this day, just as
 // the local presentation does; their dates do not abort other accounts.
 const availableProject={...project,excludeUnavailable:true};
 const results=cycleOutlook(data,day,7,prefs.paydaySchedule,availableProject);
 // Keep this subtotal strictly about future goal-pocket funding, not all
 // savings-category operations or discretionary contributions. The very
 // same cost engine caps each goal at its remaining target.
 const goals=new Map<string,number[]>();
 for(const row of results[0]?.rows??[])if(accountMap.has(row.id)){
  const goalPockets=reservationView(data,row.id,day,prefs.paydaySchedule,availableProject).pockets.filter(p=>p.budgetFrequency==='goal');
  goals.set(row.id,cyclePocketCosts(data,day,goalPockets,results,data.salary?.accountId===row.id,availableProject).costs);
 }
 return results.flatMap((cycle,index)=>cycle.rows.flatMap(row=>{
  const compte=accountMap.get(row.id);
  if(!compte||cycle.current&&!current.has(row.id))return [];
  return [{compte,debut:cycle.from,fin_exclue:cycle.end,mois:cycle.month,estime:cycle.estimated,
   revenus_centimes:row.income,charges_centimes:row.planned,contributions_objectifs_centimes:cycle.current?null:goals.get(row.id)![index-1]!,disponible_centimes:row.available,dates_manquantes:row.missingDates.length}];
 }));
}

type Dated={date:string};
function coverage(...lists:ReadonlyArray<readonly Dated[]>){
 let min:string|null=null,max:string|null=null;
 for(const rows of lists)for(const {date} of rows){
  if(!isCivilDate(date))continue;
  if(min===null||date<min)min=date;
  if(max===null||date>max)max=date;
 }
 return {min,max};
}
/** Date bounds describe rows actually available inside the already-consented
 * selection, not the earliest record in SQLite or bank import completeness. */
export function historyDetails(allRows:readonly Dated[],txRows:readonly Dated[],allMoves:readonly Dated[],moveRows:readonly Dated[]){
 const available=coverage(allRows,allMoves),shared=coverage(txRows,moveRows);
 return {premiere_date:available.min,derniere_date:available.max,debut_transmis:shared.min,fin_transmis:shared.max};
}
