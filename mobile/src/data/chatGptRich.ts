import {commitmentRate} from './commitments.ts';
import type {LocalSnapshot} from './localRefresh.ts';
import {parisBudgetDay} from './localRefresh.ts';
import {chatGptProjection,chatGptAccounts,datedBankReference} from './chatGptExport.ts';
import {stableUi} from '../design/uiProfile.ts';
import {reservationView,isSavingsAccount} from './reservation.ts';
import {pocketScheduleChange,describePocketSchedule,type PocketSchedulePatch} from './chatGptPocketSchedule.ts';
import {withDueOpenings} from './envelopeDraft.ts';
import {envelopeFigures,saveEnvelope,prepareEnvelope} from './envelopes.ts';
import {goalProgress,saveTransferGoal} from './goals.ts';
import {budgetProjection,effectivePending,pendingTransaction} from './bankPending.ts';
import {budgetPeriod,budgetPrefs,pocketRulePreferences,salaryCreditIds,type BudgetRule} from './dailyBudget.ts';
import {monthlyAnalysis,extras,saveCashflow} from './parity.ts';
import {pocketDetails,forecastDetails} from './chatGptPocketDetails.ts';
import {accountDetails,cycleDetails,cycleDetailsFromShared,sharedCycleAnalysis,outlookDetails,historyDetails} from './chatGptAnalysisDetails.ts';
import {addDays,isCivilDate} from '../domain/dates.ts';
import {matcherFrom,isMatchable,matchingCandidates,validCategory,canonicalOperationCategories} from './operationMatching.ts';
import type {LiveRepository,BatchClassification} from './liveBank.ts';
import type {Pocket,Transaction,RecurringForecast} from '../domain/types.ts';
import {familyEnabled,validRichScope,type FamilyScope,type ShareFamily} from './shareFamilies.ts';
export type RichScope=FamilyScope;
export const defaultRichScope:RichScope={historique:90,libelles:false,epargne:false};
const stable=<T extends {id:string}>(xs:T[])=>[...xs].sort((a,b)=>a.id.localeCompare(b.id));
// Never export raw bank labels, counterparties, transfer references, IBANs, notes,
// external IDs or local DB identifiers. Optional display text is redacted and bounded.
export function displayText(value:string|undefined){
 return (value??'').normalize('NFKC').replace(/[A-Z]{2}\s*\d{2}(?:\s*[A-Z0-9]){10,30}/gi,'[masqué]').replace(/(?:\b(?:compte|carte|iban|réf(?:érence)?|reference|account|card)\.?\s*[:#·-]?\s*|[*•·]{2,}\s*)\d{2,4}\b/giu,'[masqué]').replace(/(?:\d[ .-]?){5,}/g,'[masqué]').replace(/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/g,'[masqué]').replace(/https?:\/\/\S+/gi,'[masqué]').replace(/\b[A-Z0-9_-]{18,}\b/gi,'[masqué]').replace(/[^\p{L}\p{N}\p{P}\p{Zs}]/gu,' ').trim().slice(0,100);
}
// Preserve the historical displayText bytes for old command proof. Newly
// shared text is independently bounded after any additional keyword masking.
const boundedDetailText=(v:string)=>v.slice(0,100).replace(/[\uD800-\uDBFF]$/,'').trim();
const detailText=(v:string)=>boundedDetailText(displayText(v));
const keywordText=(v:string)=>boundedDetailText(displayText(v).replace(/(?:\d[ .-]?){2,}/g,'[masqué]'));
function displayAccountName(value:string,bank:boolean){
 // Account names can contain a short account-number suffix that the generic
 // five-digit redactor deliberately does not interpret as a bank identifier.
 return displayText(bank?value.replace(/(?:\s*[·•#:\-]\s*|\s+)\d{2,4}\s*$/u,' · [masqué]'):value);
}
const categoryAliasPrefix='Catégorie personnalisée ';
function sharedCategory(value:string|undefined,scope:RichScope,aliases:Map<string,string>){
 if(!value)return null;
 if(canonicalOperationCategories.has(value))return value;
 return scope.libelles?displayText(value)||null:aliases.get(value)??null;
}
/** Deterministic local input to the native hash; never sent to the relay.
 * Cover the full financial state, not just the visible/truncated publication.
 * A local change outside the shared history must invalidate an old proposal. */
function canonicalProof(value:unknown):string{
 return JSON.stringify(value,(_key,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
}
export function sharedAccounts(snapshot:LocalSnapshot,scope:RichScope){
 const {data:d,prefs,day}=snapshot;
 return stable(d.accounts.filter(a=>!a.archivedAt&&a.openingDate<=day&&a.currency==='EUR'&&!(prefs.hiddenAccountIds??[]).includes(a.id)&&(!isSavingsAccount(a)||scope.epargne&&!(prefs.duplicateSavingsIds??[]).includes(a.id))));
}
/** Local only: the native association stores the digest, never the raw IDs. */
export function sharingAccountIdentity(snapshot:LocalSnapshot,scope:RichScope){
 return JSON.stringify(sharedAccounts(snapshot,scope).map(a=>a.id));
}
export const BATCH_CLASSIFICATION_CAPABILITY='batch_classification_v1', POCKET_SCHEDULE_CAPABILITY='pocket_schedule_v1';
export type SharedReminderState={actifs:boolean;autorises:boolean;sains:boolean;delai_jours:1|3|7};
export type RichPublicationDetails={enriched:boolean;reminders:SharedReminderState|null;revision?:2;scheduleCapable?:boolean};
export const legacyPublication:RichPublicationDetails={enriched:false,reminders:null};
export function validSharedReminderState(v:unknown):v is SharedReminderState|null{
 if(v===null)return true;
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==4)return false;
 const r=v as SharedReminderState;return typeof r.actifs==='boolean'&&typeof r.autorises==='boolean'&&typeof r.sains==='boolean'&&[1,3,7].includes(r.delai_jours);
}
const utf8Length=(v:string)=>[...v].reduce((n,c)=>n+(c.codePointAt(0)!<0x80?1:c.codePointAt(0)!<0x800?2:c.codePointAt(0)!<0x10000?3:4),0);
export function richSnapshot(snapshot:LocalSnapshot,scope:RichScope,now:Date,batchCapable=true,publication:RichPublicationDetails=legacyPublication){
 const {data:d,prefs,day}=snapshot;
 if(publication.scheduleCapable!==undefined&&(typeof publication.scheduleCapable!=='boolean'||publication.scheduleCapable&&(!publication.enriched||publication.revision!==2))||typeof publication.enriched!=='boolean'||!validSharedReminderState(publication.reminders)||publication.revision!==undefined&&(publication.revision!==2||!publication.enriched))throw Error('Contexte du partage incompatible.');
 if(stableUi(prefs).hideAmounts||parisBudgetDay(now)!==day||!validRichScope(scope))throw Error('Partage indisponible.');
 const selective=scope.familles!==undefined,on=(key:ShareFamily)=>familyEnabled(scope,key);
 if(selective&&(!publication.enriched||publication.revision!==2))throw Error('Contexte du partage incompatible.');
 const accountRelated=!selective||scope.familles!.some(f=>f!=='rappels');
 const accounts=accountRelated?sharedAccounts(snapshot,scope):[];
 if((!selective&&!accounts.length)||accounts.length>32)throw Error('Nombre de comptes non pris en charge.');
 const accountMap=new Map(accounts.map((a,i)=>[a.id,'C'+(i+1)]));
 const primary=d.accounts.find(a=>!a.archivedAt&&a.type==='checking'&&a.pinned)??d.accounts.find(a=>!a.archivedAt&&a.type==='checking')??d.accounts.find(a=>!a.archivedAt);
 const pocketAccount=(p:Pocket)=>p.accountId??primary?.id;
 const pockets=on('pochettes')?stable(d.pockets.filter(p=>!p.archivedAt&&accountMap.has(pocketAccount(p)??''))):[];
 const pocketMap=new Map(pockets.map((p,i)=>[p.id,'P'+(i+1)]));
 const plans=on('previsions')?stable(extras(d).filter(p=>p.accountId&&accountMap.has(p.accountId))):[];
 const planMap=new Map(plans.map((p,i)=>[p.id,'F'+(i+1)]));
 const rules=on('regles')?stable((prefs.operationMatchers??[]).filter(r=>accountMap.has(r.accountId))):[];
 const rulesMap=new Map(rules.map((r,i)=>[r.id,'R'+(i+1)]));
 const from=scope.historique?addDays(day,1-scope.historique):day;
 const projection=budgetProjection(d,day,undefined,prefs.paydaySchedule),pending=projection.effective.filter(p=>!p.ignored),internal=new Set((d.bankInternalMovements??[]).map(t=>t.id)),projected=[...projection.booked,...(d.bankInternalMovements??[]),...pending.map(p=>pendingTransaction(p))];
 const txAll=on('operations')&&scope.historique?projected.filter(t=>accountMap.has(t.accountId)&&t.date>=from&&t.date<=day).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id)):[];
 const tx=txAll.slice(0,250),txMap=new Map(tx.map((t,i)=>[t.id,'O'+(i+1)]));
 // Only categories occurring in the shared rows acquire aliases. A masked
 // alias preserves grouping without exposing the custom text; it is valid
 // for the specific publication, like operation and account references.
 const categoryAliases=new Map([...new Set([...tx.map(t=>t.categoryId),...rules.map(r=>r.category)].filter((v):v is string=>validCategory(v)&&!canonicalOperationCategories.has(v)))].sort().map((name,i)=>[name,categoryAliasPrefix+(i+1)]));
 const datedBalances=publication.revision===2,published=datedBalances?now:undefined;
 const eligible=new Set(chatGptAccounts(snapshot,published).map(a=>a.id));
 const opRules={...prefs.operationRules,...projection.rules},payIds=salaryCreditIds(d,prefs.paydaySchedule);
 const summaries=accounts.map(a=>{
   const ref=d.bankBalanceReferences?.[a.id],connected=a.id.startsWith('eb:')||!!ref;
   const known=datedBalances?datedBankReference(snapshot,a,now)!==null:ref&&ref.asOf<=day&&Number.isFinite(Date.parse(ref.observedAt))&&ref.balanceType!=='OTHR';
   const balance=connected?(known?ref!.amountCents:null):reservationView(d,a.id,day,prefs.paydaySchedule,projection).real;
   const available=eligible.has(a.id)&&(!connected||known);
   let budget=null; if(on('budget')&&available)try{budget=chatGptProjection(snapshot,a.id,now,projection,datedBalances)}catch{}
   const id=accountMap.get(a.id)!;
   return {ref:id,nom:on('comptes')&&scope.libelles?displayAccountName(a.name,connected):id,type:on('comptes')?a.type:null,hors_budget:on('comptes')?!!a.excludedFromBudget||isSavingsAccount(a):null,solde_centimes:on('comptes')?balance:null,observe_le:on('comptes')?(connected?(known?ref!.observedAt:null):now.toISOString()):null,budget:budget&&!on('cycles')?{...budget,repartition:null}:budget};
 });
 const pocketRows=pockets.map(p=>{const f=envelopeFigures(d,p,day,projection),g=p.budgetFrequency==='goal'?goalProgress(d,p,day,undefined,undefined,projection):null;return {ref:pocketMap.get(p.id)!,compte:accountMap.get(pocketAccount(p)!)!,nom:scope.libelles?displayText(p.name):pocketMap.get(p.id)!,frequence:p.budgetFrequency??'once',budget_centimes:p.commitment?commitmentRate(p.commitment,day):p.budgetCents??null,regle:p.budgetFrequency==='goal'?'Épargne':prefs.pocketRules?.[p.id]??null,finance_centimes:f.funded,depense_centimes:f.spent,reste_centimes:f.left,cible_centimes:g?.target??null,epargne_centimes:g?.saved??null}});
 const planRows=plans.map(f=>({ref:planMap.get(f.id)!,compte:accountMap.get(f.accountId!)!,nom:scope.libelles?displayText(f.label):planMap.get(f.id)!,type:f.kind,montant_centimes:f.amountCents,debut:f.startDate,fin:f.endDate??null,intervalle_mois:f.intervalMonths,mois_actifs:f.activeMonths??[],regle:f.budgetRule??null}));
 const operationRows=tx.map(t=>({ref:txMap.get(t.id)!,compte:accountMap.get(t.accountId)!,date:t.date,montant_centimes:t.amountCents,libelle:scope.libelles?displayText(t.label):null,categorie:sharedCategory(t.categoryId,scope,categoryAliases),regle:opRules[t.id]??null,statut:t.status,paie:on('paie')?payIds.has(t.id):null,historique_seul:!!d.bankHistoryOnlyIds?.includes(t.id),ignoree:internal.has(t.id),pochettes:t.pocketAssignments.filter(p=>pocketMap.has(p.pocketId)).map(p=>({ref:pocketMap.get(p.pocketId)!,centimes:p.amountCents}))}));
 const movementsAll=on('deplacements')&&scope.historique?d.transfers.filter(t=>accountMap.has(t.fromAccountId)&&accountMap.has(t.toAccountId)&&t.date>=from&&t.date<=day).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id)):[];
 const movements=movementsAll.slice(0,100).map((t,i)=>({ref:'T'+(i+1),source:accountMap.get(t.fromAccountId)!,destination:accountMap.get(t.toAccountId)!,date:t.date,montant_centimes:t.amountCents,libelle:scope.libelles?displayText(t.label):null}));
 const ruleRows=rules.map(r=>({ref:rulesMap.get(r.id)!,compte:accountMap.get(r.accountId)!,nom:scope.libelles?displayText(r.label):rulesMap.get(r.id)!,pochette:r.pocketId?pocketMap.get(r.pocketId)??null:null,categorie:sharedCategory(r.category,scope,categoryAliases),regle:r.budgetRule??null,active:r.enabled}));
 const detailedCycles=[] as ({compte:string;debut:string;fin_exclue:string}&NonNullable<ReturnType<typeof cycleDetails>>)[];
 const cycles=[] as {compte:string;debut:string;fin_exclue:string;mois:string;estime:boolean;revenus_centimes:number;depenses_centimes:number;net_centimes:number;operations:number}[];
 // The consent window may start inside the preceding cycle. Include its
 // clipped portion (or an explicit closing-day assignment), without changing
 // the exact cycle selection of previously published documents.
 const n=scope.historique===365?12:scope.historique===90?3:scope.historique===30?1:0;
 for(const a of accounts)if(on('cycles')&&!a.excludedFromBudget&&!isSavingsAccount(a))for(let i=0;i<(datedBalances&&n?14:n);i++){
  const p=budgetPeriod(d,day,prefs.paydaySchedule,i,projection);
  if(datedBalances&&p.end<from)break;
  if(datedBalances&&i===13&&p.from>=from)throw Error('Historique trop complexe pour cette période de partage.');
  const shared=publication.enriched?sharedCycleAnalysis(snapshot,a.id,p,projection,from):null;
  const m=publication.enriched?shared?.analysis:monthlyAnalysis(d,p.month,a.id,day,prefs.pocketRules,prefs.operationRules,p,projection);
  if(!m)continue;const identity={compte:accountMap.get(a.id)!,debut:p.from,fin_exclue:p.end};
  cycles.push({...identity,mois:p.month,estime:p.estimated,revenus_centimes:m.income,depenses_centimes:m.expense,net_centimes:m.net,operations:m.count});
  if(shared){const detail=cycleDetailsFromShared(shared,scope.libelles,detailText);detailedCycles.push({...identity,...detail});}
 }
 const salary=on('paie')&&d.salary&&accountMap.has(d.salary.accountId)?{compte:accountMap.get(d.salary.accountId)!,mensuel_centimes:d.salary.monthlyCents,jour:prefs.paydaySchedule?.dayOfMonth??null}:null;
 const reviewCounts=new Map<string,number>();
 if(publication.enriched&&on('operations')&&scope.historique){
  const reviewIds=new Set([...(prefs.matchingReviewIds??[]),...pending.filter(p=>p.matchingReview).map(p=>p.id)]);
  const pendingMetadata=new Map(pending.map(p=>[p.id,p.metadata]));
  for(const t of txAll)if(reviewIds.has(t.id)){
   const meta=pendingMetadata.get(t.id),input=meta?{...d,bankMetadata:Object.assign(Object.create(d.bankMetadata??null),{[t.id]:meta})}:d;
   for(const rule of matchingCandidates(input,t,rules))reviewCounts.set(rule.id,(reviewCounts.get(rule.id)??0)+1);
  }
 }
 // Account rows retain only anonymous references necessary for selected families.
 // Selectively null the independent account/budget/operation detail fields.
 const accountDetailRows=publication.enriched?accounts.map(a=>{const r=accountDetails(snapshot,a,projection,scope.historique?from:null,published);return {ref:accountMap.get(a.id)!,...r,...(!on('comptes')?{solde_date:null,solde_origine:null}:{}),...(!on('budget')?{budget_initial_centimes:null,rythme_initial_centimes:null,duree_cycle_jours:null,origine_rythme:null}:{}),...(!on('operations')?{rapprochement:null,operations_a_verifier:null}:{})};}):[];
 // Enrichment contains only bounded, redacted, canonical data from the same
 // local reading. Old publications remain byte-for-byte reconstructable.
 const details=publication.enriched?{
  pochettes:pockets.map(p=>({ref:pocketMap.get(p.id)!,...pocketDetails(snapshot,p,projection,scope.libelles,keywordText)})),
  previsions:plans.map(p=>({ref:planMap.get(p.id)!,...forecastDetails(snapshot,p,projection,scope.historique?from:undefined)})),
  comptes:accountDetailRows,
  cycles:detailedCycles,regles:rules.map(r=>({ref:rulesMap.get(r.id)!,critere:r.criterion,debut:r.from,conflits:on('operations')?(reviewCounts.get(r.id)??0):null})),
  previsionnel:(()=>{if(!on('previsionnel'))return [];try{return outlookDetails(snapshot,accountMap,projection,published).filter(r=>on('budget')||r.debut>day)}catch{return [];}})(),
  historique:historyDetails(txAll,tx,movementsAll,movements),rappels:on('rappels')?publication.reminders:null
 }:undefined;
 const capabilities=[...(batchCapable&&on('operations')?[BATCH_CLASSIFICATION_CAPABILITY]:[]),...(publication.scheduleCapable&&on('pochettes')?[POCKET_SCHEDULE_CAPABILITY]:[])];
 const payload={schema_version:2,...(datedBalances?{analyse_version:1}:{}),...(capabilities.length?{capabilities}:{}),devise:'EUR',genere_le:now.toISOString(),jour_budget:day,scope,comptes:summaries,pochettes:pocketRows,operations:operationRows,deplacements:movements,previsions:planRows,regles:ruleRows,cycles,paie:salary,historique:{debut:scope.historique?from:null,total:txAll.length,transmis:tx.length,tronque:txAll.length>tx.length,deplacements_total:movementsAll.length,deplacements_transmis:movements.length},...(details?{enrichissement:details}:{})};
 const proof=canonicalProof({data:d,prefs,day,scope});
 if(proof.length>8000000)throw Error("Historique local trop volumineux pour sécuriser les modifications. Aucune donnée n’a été publiée.");
 const pruneAccounts=()=>{
  if(on('comptes'))return;
  const refs=new Set<string>(summaries.filter(a=>a.budget!==null).map(a=>a.ref));
  for(const rows of [payload.pochettes,payload.operations,payload.previsions,payload.regles,payload.cycles,details?.previsionnel??[]])for(const r of rows)refs.add(r.compte);
  for(const m of payload.deplacements){refs.add(m.source);refs.add(m.destination);}
  if(payload.paie)refs.add(payload.paie.compte);
  payload.comptes=summaries.filter(a=>refs.has(a.ref));if(details)details.comptes=accountDetailRows.filter(a=>refs.has(a.ref));
 };
 pruneAccounts();let json=JSON.stringify(payload);
 // The authenticated storage limit has not changed. Only truncate old detail
 // rows, never totals, commitments or analyses. Keep references positional and
 // report precise coverage. Legacy projection must never be reconstructed
 // using a new truncation rule, or an outstanding command would be invalidated.
 if(details&&utf8Length(json)>65536){
  const candidates=[...operationRows.map((r,i)=>({kind:'operation' as const,date:r.date,i})),...movements.map((r,i)=>({kind:'move' as const,date:r.date,i}))].sort((a,b)=>b.date.localeCompare(a.date)||a.kind.localeCompare(b.kind)||a.i-b.i);
  const resize=(count:number)=>{
   const keep=candidates.slice(0,count),opCount=keep.filter(r=>r.kind==='operation').length,moveCount=count-opCount;
   payload.operations=operationRows.slice(0,opCount);payload.deplacements=movements.slice(0,moveCount);
   payload.historique.transmis=opCount;payload.historique.tronque=txAll.length>opCount;payload.historique.deplacements_transmis=moveCount;
   details.historique=historyDetails(txAll,tx.slice(0,opCount),movementsAll,payload.deplacements);
   pruneAccounts();return JSON.stringify(payload);
  };
  let low=0,high=candidates.length;while(low<high){const mid=Math.ceil((low+high)/2);if(utf8Length(resize(mid))<=65536)low=mid;else high=mid-1;}
  json=resize(low);
 }
 // Compact anonymous account aliases only after final truncation. No gap in C
 // numbers may reveal the number of unshared/unreferenced local accounts.
 if(!on('comptes')){
  const aliases=new Map(payload.comptes.map((a,i)=>[a.ref,'C'+(i+1)]));
  const alias=(ref:string)=>{const a=aliases.get(ref);if(!a)throw Error('Référence de compte non partagée.');return a;};
  for(const a of payload.comptes){a.ref=alias(a.ref);a.nom=a.ref;}
  for(const a of details?.comptes??[])a.ref=alias(a.ref);
  for(const rows of [payload.pochettes,payload.operations,payload.previsions,payload.regles,payload.cycles,details?.cycles??[],details?.previsionnel??[]])for(const r of rows)r.compte=alias(r.compte);
  for(const m of payload.deplacements){m.source=alias(m.source);m.destination=alias(m.destination);}
  if(payload.paie)payload.paie.compte=alias(payload.paie.compte);
  json=JSON.stringify(payload);
 }
 if(utf8Length(json)>65536||pockets.length>128||plans.length>128||rules.length>128)throw Error('Instantané trop volumineux. Réduis la période ou masque les libellés.');
 const transmitted=tx.slice(0,payload.operations.length);
 return {payload,json,proof,accounts,pockets,plans,tx:transmitted,categoryAliases,payIds,localSnapshot:snapshot};
}
export type RichProjection=ReturnType<typeof richSnapshot>;
export type RequestedChange={id:string;base:number;expires:number;action:string;target:string;name?:string;cents?:number;rule?:BudgetRule|null;category?:string|null;date?:string;kind?:'income'|'expense';schedule?:PocketSchedulePatch};
export type ClassificationItem={action:'classer_operation';target:string;rule:BudgetRule|null;category:string|null};
export type RequestedBatch={id:string;base:number;expires:number;action:'classer_operations';items:ClassificationItem[]};
export type RequestedCommand=RequestedChange|RequestedBatch;
export function isBatch(c:RequestedCommand):c is RequestedBatch{return c.action==='classer_operations';}
export function previewBatch(p:RichProjection,c:RequestedBatch){
 if(!p.payload.capabilities?.includes(BATCH_CLASSIFICATION_CAPABILITY)||c.action!=='classer_operations'||Object.keys(c).length!==5||!Array.isArray(c.items)||c.items.length<2||c.items.length>100||new Set(c.items.map(i=>i?.target)).size!==c.items.length)throw Error('Lot de classement invalide.');
 const rows=c.items.map(item=>{
  if(!item||Object.keys(item).length!==4||!Object.hasOwn(item,'action')||item.action!=='classer_operation'||!Object.hasOwn(item,'rule')||!Object.hasOwn(item,'category')||!Object.hasOwn(item,'target'))throw Error('Proposition de classement invalide.');
  // Reuse every validation and preview of the single command.
  const a=previewChange(p,{...item,id:c.id,base:c.base,expires:c.expires});
  if(!a.classification)throw Error('Proposition de classement invalide.');
  const account=p.accounts.find(account=>account.id===a.classification!.accountId);if(!account)throw Error('Compte indisponible.');
  return {target:item.target,before:account.name+' · '+item.target+' · '+a.before,after:a.after,classification:a.classification};
 });
 if(new Set(rows.map(r=>r.classification.id)).size!==rows.length)throw Error('Opération en double.');
 return {title:'Classer '+rows.length+' opérations',rows,
  run:async(r:LiveRepository,selection:readonly string[])=>{
   if(!Array.isArray(selection)||selection.length===0||new Set(selection).size!==selection.length)throw Error('Sélection invalide.');
   const selected=new Set(selection),changes=rows.filter(row=>selected.has(row.target)).map(row=>row.classification);
   if(changes.length!==selection.length)throw Error('Sélection invalide.');
   await r.saveMcpClassificationBatch(changes,p.payload.jour_budget);
  }};
}
export function previewChange(p:RichProjection,c:RequestedChange){
 if(!/^[A-Za-z0-9_-]{22}$/.test(c.id)||c.base!==Date.parse(p.payload.genere_le)||!Number.isSafeInteger(c.expires)||c.expires<=Date.now()||parisBudgetDay()!==p.payload.jour_budget)throw Error('Demande expirée ou instantané différent.');
 const on=(key:ShareFamily)=>familyEnabled(p.payload.scope,key);
 const gates:Record<string,ShareFamily[]>={creer_pochette:['comptes','pochettes'],creer_objectif:['comptes','pochettes'],modifier_pochette:['pochettes'],modifier_echeancier_pochette:['pochettes'],modifier_objectif:['pochettes'],classer_operation:['operations'],creer_regle:['operations','regles'],creer_prevision:['comptes','previsions'],modifier_prevision:['previsions']};
 if(!gates[c.action]?.every(on))throw Error('Famille de données non partagée.');
 const target=c.target,idx=Number(target.slice(1))-1;
 if(!/^[CPOF][1-9][0-9]{0,2}$/.test(target))throw Error('Référence invalide.');
 const label=(s:unknown)=>typeof s==='string'&&s.trim().length>0&&s.length<=100&&!/[\x00-\x1f]/.test(s);
 const cents=(x:unknown)=>Number.isSafeInteger(x)&&Number(x)>0&&Number(x)<=100000000;
 const rule=(x:unknown)=>x===null||['Besoins','Envies','Épargne','Dette'].includes(String(x));
 const exact=(keys:string[])=>Object.keys(c).every(k=>['id','base','expires','action','target',...keys].includes(k))&&keys.every(k=>Object.hasOwn(c,k));
 const resolve=<T>(arr:T[],prefix:string)=>target[0]===prefix?arr[idx]:undefined;
 const a=resolve(p.accounts,'C'),pocket=resolve(p.pockets,'P'),t=resolve(p.tx,'O'),f=resolve(p.plans,'F');
 const id=(prefix:string)=>prefix+'-mcp-'+c.id;
 let title='', before='', after='', run:(r:LiveRepository)=>Promise<void>, classification:BatchClassification|undefined;
 const day=p.payload.jour_budget;
 if(c.action==='creer_pochette'&&a&&!a.excludedFromBudget&&!isSavingsAccount(a)&&exact(['name','cents','rule'])&&label(c.name)&&cents(c.cents)&&rule(c.rule)){
  title='Créer une pochette mensuelle';before='Aucune';after=a.name+' · '+c.name+' · '+(c.cents!/100).toFixed(2)+' € · '+(c.rule??'Sans règle');
  run=async r=>saveEnvelope(r,a.id,{id:id('pocket'),name:c.name!,budget:c.cents!,frequency:'monthly',words:[]},day,true,pocketRulePreferences(await r.getPreferencesJson(),id('pocket'),c.rule??undefined));
 }else if(c.action==='modifier_pochette'&&pocket&&pocket.accountId&&pocket.budgetFrequency!=='goal'&&!pocket.commitment&&exact(['cents','rule'])&&cents(c.cents)&&rule(c.rule)){
  const row=p.payload.pochettes[idx]!;title='Modifier le budget de '+pocket.name;before=(row.budget_centimes??row.finance_centimes)/100+' € · '+(row.regle??'Sans règle');after=c.cents!/100+' € · '+(c.rule??'Sans règle');
  run=async r=>saveEnvelope(r,pocket.accountId!,{id:pocket.id,name:pocket.name,budget:c.cents!,frequency:pocket.budgetFrequency??'once',calendarRule:pocket.schedule?.rule,words:pocket.merchantPatterns??[]},day,false,pocketRulePreferences(await r.getPreferencesJson(),pocket.id,c.rule??undefined));
 }else if(c.action==='modifier_echeancier_pochette'&&p.payload.capabilities?.includes(POCKET_SCHEDULE_CAPABILITY)&&pocket?.accountId&&pocket.budgetFrequency!=='goal'&&exact(['schedule'])){
  const account=p.accounts.find(a=>a.id===pocket.accountId);
  if(!account||account.excludedFromBudget||isSavingsAccount(account))throw Error('Compte exclu du budget.');
  const schedule=pocketScheduleChange(pocket,c.schedule,day);
  const local=p.localSnapshot,form={id:pocket.id,name:pocket.name,budget:pocket.budgetCents??schedule.rates[0]!.amountCents,frequency:schedule.frequency,words:pocket.merchantPatterns??[],commitment:schedule};
  // Same pure validation path as the user-facing local form and persisted save.
  prepareEnvelope(withDueOpenings(local.data,day),account.id,form,day,false,local.prefs.paydaySchedule);
  title='Modifier l’échéancier · '+pocket.name;
  ({before,after}=describePocketSchedule(pocket,schedule,c.schedule!));before=account.name+' · '+pocket.name+'\n'+before;
  run=async r=>saveEnvelope(r,account.id,form,day,false);
 }else if(c.action==='creer_objectif'&&a&&!a.excludedFromBudget&&!isSavingsAccount(a)&&exact(['name','cents'])&&label(c.name)&&cents(c.cents)){
  title='Créer un objectif d’épargne';before='Aucun';after=a.name+' · '+c.name+' · '+c.cents!/100+' €';
  run=async r=>saveTransferGoal(r,a.id,{id:id('goal'),name:c.name!,target:c.cents!,words:[]},day,true,pocketRulePreferences(await r.getPreferencesJson(),id('goal'),'Épargne'));
 }else if(c.action==='modifier_objectif'&&pocket?.budgetFrequency==='goal'&&pocket.accountId&&exact(['cents'])&&cents(c.cents)){
  title='Modifier la cible de '+pocket.name;before=pocket.targetCents!/100+' €';after=c.cents!/100+' €';
  run=async r=>saveTransferGoal(r,pocket.accountId!,{id:pocket.id,name:pocket.name,target:c.cents!,words:pocket.merchantPatterns??[]},day,false,pocketRulePreferences(await r.getPreferencesJson(),pocket.id,'Épargne'));
 }else if((c.action==='classer_operation'||c.action==='creer_regle')&&t&&(t.status==='booked'||t.status==='pending'&&c.action==='classer_operation')&&t.amountCents!==0&&!p.payIds.has(t.id)&&!p.payload.operations[idx]?.paie&&!p.payload.operations[idx]?.historique_seul&&!p.payload.operations[idx]?.ignoree&&exact(['rule','category'])&&rule(c.rule)&&(c.category===null||validCategory(c.category))){
  const category=!p.payload.scope.libelles&&c.category?.startsWith(categoryAliasPrefix)?[...p.categoryAliases].find(([,alias])=>alias===c.category)?.[0]:c.category;
  if(category===undefined)throw Error('Catégorie masquée inconnue dans cet instantané.');
  if(t.pocketAssignments.some(x=>x.goalTransfer)&&c.rule!=='Épargne')throw Error('Un transfert d’épargne conserve sa règle.');
  title=c.action==='creer_regle'?'Créer une règle pour futures opérations':'Classer une opération';before=t.label+' · '+t.date+' · '+t.amountCents/100+' € · '+(t.categoryId??'Sans catégorie')+' · '+(p.payload.operations[idx]?.regle??'Sans règle');after=(c.rule??'Sans règle')+' · '+(category??'Sans catégorie')+(c.action==='creer_regle'?' · sans appliquer à l’historique':' · sans modification de montant ni pochette');
  if(c.action==='classer_operation')classification={id:t.id,accountId:t.accountId,status:t.status as 'booked'|'pending',rule:c.rule??null,category:category??null};
  run=async r=>{const d=await r.loadAll();if(salaryCreditIds(d,budgetPrefs(await r.getPreferencesJson()).paydaySchedule).has(t.id))throw Error('Paie associée : classement indisponible.'); if(c.action==='creer_regle'){if(!isMatchable(d,t)||t.status!=='booked')throw Error('Opération non admissible.');await r.saveOperationMatcher(matcherFrom(d,t,id('matcher'),day,null,c.rule??undefined,category??undefined),day,false);}else if(t.status==='pending'){const pending=effectivePending(d,day).find(x=>x.id===t.id&&!x.ignored);if(!pending)throw Error('Opération provisoire indisponible.');await r.editPendingOperation(pending,{classification:{budgetRule:c.rule??null,category:category??null}});}else await r.saveOperationClassification(t.id,t.accountId,day,undefined,c.rule,category);};
 }else if((c.action==='creer_prevision'&&a&&!isSavingsAccount(a)&&!a.excludedFromBudget||c.action==='modifier_prevision'&&f)&&exact(['name','cents','kind','date','rule'])&&label(c.name)&&cents(c.cents)&&['income','expense'].includes(c.kind??'')&&isCivilDate(c.date??'')&&c.date!>=day&&rule(c.rule)&&(c.kind==='expense'||c.rule===null)){
  const account=a?.id??f!.accountId!;
  if(f&&(f.startDate!==f.endDate||f.kind!==c.kind))throw Error('Seules les prévisions ponctuelles non rapprochées peuvent être modifiées.');
  title=f?'Modifier une prévision ponctuelle':'Créer une prévision ponctuelle';before=f?f.label+' · '+Math.abs(f.amountCents)/100+' € · '+f.startDate:'Aucune';after=c.name+' · '+c.kind+' · '+c.cents!/100+' € · '+c.date+' · '+(c.rule??'Sans règle');
  run=async r=>saveCashflow(r,{id:f?.id??id('flow'),accountId:account,kind:c.kind!,label:c.name!,amountCents:c.cents!*(c.kind==='expense'?-1:1),startDate:c.date!,endDate:c.date!,intervalMonths:1,budgetRule:c.rule??undefined},!!f);
 }else throw Error('Modification non autorisée ou cible indisponible.');
 return {title,before,after,run,classification};
}
