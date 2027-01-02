import {withLocalExecutionLease} from './localExecutionLease.ts';
import {DatabaseBoot} from "./databaseBoot.ts";
import { SqliteAlfredRepository, type SqliteDb } from './sqliteRepository.ts';
import { assertCents } from '../domain/money.ts';
import { assertCivilDate } from '../domain/dates.ts';
import { resolveEnvelope, type Choice } from './envelopes.ts';
import { newId } from './repositories.ts';
import { makeTestCopy, chooseTestCopy, testCopyScenario, type TestCopy } from './testCopies.ts';
import { canClassifyPocketMovement, specificMovementLabel, bankMovementDirection, matchingMovementRule, toEurCandidates } from './bankMovements.ts';
import {safeMetadata,validCustomRule,customCandidates,customRuleMatches,isBankMovementCandidate,type CustomMovementRule} from './customMovementRules.ts';
import {validateObservations,validateObservationGap,planBankReconciliation,candidateMatches,type ObservationGap,type BankObservation,type ReconcileState,type ReconcileSlot} from './bankReconcile.ts';
import {createBudgetProjection,validatePendingRead,nextPendingSnapshot,pendingDisplay,pendingTransaction,pendingDirection,effectivePending,operationData,pendingClassification,validPendingForecast,pendingEditForBooked,withoutPendingEdit,setPendingEdit,type PendingRead,type PendingSnapshot,type PendingDisplay,type PendingClassification,type PendingEdit} from './bankPending.ts';
import { reservationView,isSavingsAccount } from './reservation.ts';
import {explicitRetroactiveDue} from './commitments.ts';
import {envelopeFigures} from './monthly.ts';
import {budgetPrefs,saveBudgetPrefs,budgetRules,salaryCreditIds,paydayExpenseBoundary,paydayExpensePeriodUpdate,type PaydayPeriodChoice,type BudgetRule} from './dailyBudget.ts';
import {automaticMatcher,classifyMatched,isMatchable,validMatcher,matcherApplicable,matchingCandidates,matcherFrom,validCategory,type OperationMatcher} from './operationMatching.ts';
import type { AlfredData,BankBalanceReference } from './repositories.ts';
import type { Transaction,Transfer } from '../domain/types.ts';
const keyRE=/^[\w-]{43}$/;
export const BANK_SYNC_INTERVAL_MS=5*60*1000;
type Row={id:string;date:string;cents:number;label:string;metadata?:unknown};
export type BankAccountKind='savings'|'checking'|'unknown';
export type ReferenceGap={missing:number;ambiguous:number;withheld:number};
export type Statement={accountKind?:BankAccountKind;key:string;institution:string;accountName:string;currency:'EUR';from:string;asOf:string;balance:number;entries:Row[];metadataVersion?:number;balanceKind?:'available'|'booked'|'instant'|'other';balanceType?:'ITAV'|'CLAV'|'ITBD'|'CLBD'|'XPCD'|'OTHR';observedAt?:string;referenceDateKnown?:boolean;referenceGap?:ReferenceGap;reconcileVersion?:1|2|3;observations?:BankObservation[];observationGap?:ObservationGap;pendingRead?:PendingRead};
export type HistoricalImportMode='custom'|'current-fallback';
export type HistoricalStatement={historyOnly:true;key:string;institution:string;accountName:string;currency:'EUR';from:string;to:string;entries:Row[];metadataVersion:1;balanceUnavailable?:string[];referenceGap?:ReferenceGap;reconcileVersion?:1|2|3;observations?:BankObservation[];observationGap?:ObservationGap;pendingRead?:PendingRead};
export function checkHistorical(x:HistoricalStatement){
 if(!x||x.historyOnly!==true||x.metadataVersion!==1||'balance' in x||'asOf' in x||'balanceKind' in x||'observedAt' in x)throw Error('Historique sans solde attendu.');
 checkStatement({key:x.key,institution:x.institution,accountName:x.accountName,currency:x.currency,from:x.from,asOf:x.to,balance:0,entries:x.entries,metadataVersion:x.metadataVersion});
 if(x.reconcileVersion!==undefined){if(![1,2,3].includes(x.reconcileVersion)||x.entries.length||x.referenceGap)throw Error('Protocole de rapprochement incompatible.');const rows=validateObservations(x.observations,x.from,x.to);if(x.reconcileVersion>=2)validateObservationGap(x.observationGap,rows.length);else if(x.observationGap!==undefined||rows.some(o=>o.dateSource!==undefined))throw Error('Protocole de rapprochement incompatible.');}else if(x.observations!==undefined||x.observationGap!==undefined)throw Error('Protocole de rapprochement incompatible.');
 if(x.pendingRead!==undefined)validatePendingRead(x.pendingRead);
 if(x.referenceGap!==undefined)throw Error('Historique incomplet : aucune opération importée.');
 if(x.from<'0001-01-01')throw Error('Date de début non valide.');
}
export function checkStatement(x:Statement){
 if(!x||typeof x.key!=='string'||!keyRE.test(x.key)||x.currency!=='EUR'||typeof x.institution!=='string'||!x.institution||x.institution.length>180||typeof x.accountName!=='string'||!x.accountName||x.accountName.length>130||!Array.isArray(x.entries)||x.entries.length>3000)throw Error('Relevé incompatible.');
 if(x.accountKind!==undefined&&!['savings','checking','unknown'].includes(x.accountKind))throw Error('Type de compte incompatible.');
 assertCivilDate(x.from);assertCivilDate(x.asOf);assertCents(x.balance);if(x.from>x.asOf)throw Error('Période incohérente.');
 if(x.balanceKind!==undefined){const permitted=x.balanceKind==='available'?['ITAV','CLAV']:x.balanceKind==='booked'?['ITBD','CLBD']:x.balanceKind==='instant'?['XPCD']:x.balanceKind==='other'?['OTHR']:[];if(!x.balanceType||!permitted.includes(x.balanceType)||typeof x.observedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T/.test(x.observedAt)||!Number.isFinite(Date.parse(x.observedAt)))throw Error('Origine du solde non vérifiable.');}
 else if(x.balanceType!==undefined||x.observedAt!==undefined)throw Error('Origine du solde non vérifiable.');
 if(x.balanceKind==='other'){if(typeof x.referenceDateKnown!=='boolean'||x.asOf!==new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date(x.observedAt!)))throw Error('Solde OTHR périmé ou origine non vérifiable.');}else if(x.referenceDateKnown!==undefined)throw Error('Origine du solde non vérifiable.');
 if(x.referenceGap!==undefined){const g=x.referenceGap;if(!g||![g.missing,g.ambiguous,g.withheld].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=3000)||g.missing+g.ambiguous===0||g.missing+g.ambiguous>g.withheld||x.entries.length!==0||x.metadataVersion!==1||!x.balanceKind)throw Error('Relevé incomplet incompatible.');}
 if(x.reconcileVersion!==undefined){if(![1,2,3].includes(x.reconcileVersion)||x.entries.length||x.referenceGap||x.metadataVersion!==1||!x.balanceKind)throw Error('Protocole de rapprochement incompatible.');const rows=validateObservations(x.observations,x.from,x.asOf);if(x.reconcileVersion>=2)validateObservationGap(x.observationGap,rows.length);else if(x.observationGap!==undefined||rows.some(o=>o.dateSource!==undefined))throw Error('Protocole de rapprochement incompatible.');}else if(x.observations!==undefined||x.observationGap!==undefined)throw Error('Protocole de rapprochement incompatible.');
 if(x.pendingRead!==undefined)validatePendingRead(x.pendingRead);
 const seen=new Set<string>();for(const t of x.entries){assertCivilDate(t.date);assertCents(t.cents);if(!keyRE.test(t.id)||seen.has(t.id)||t.date<x.from||t.date>x.asOf||typeof t.label!=='string'||t.label.length>130)throw Error('Opération incompatible.');seen.add(t.id);}
}
export type BatchClassification={id:string;accountId:string;status:'booked'|'pending';rule:BudgetRule|null;category:string|null};
export class LiveRepository extends SqliteAlfredRepository{
 private io:SqliteDb;
 constructor(io:SqliteDb){super(io);this.io=io;}
 async enableLive(){await this.migrate();await this.io.execAsync(`CREATE TABLE IF NOT EXISTS mb_watermark(account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, since_day TEXT NOT NULL, latest_day TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS mb_available_balance(account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, amount_cents INTEGER NOT NULL, as_of TEXT NOT NULL, observed_at TEXT NOT NULL, balance_type TEXT NOT NULL CHECK(balance_type IN ('ITAV','CLAV','ITBD','CLBD','XPCD','OTHR')),reference_date_known INTEGER);
 CREATE TABLE IF NOT EXISTS mb_test_copies(id TEXT PRIMARY KEY,account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,pocket_id TEXT REFERENCES pockets(id) ON DELETE SET NULL, payload TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS mb_pocket_movement_rules(id TEXT PRIMARY KEY,account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,label TEXT NOT NULL,direction TEXT NOT NULL CHECK(direction IN ('in','out')),kind TEXT NOT NULL CHECK(kind IN ('exact','to-eur-prefix')),UNIQUE(account_id,label,direction,kind));
 CREATE TABLE IF NOT EXISTS mb_pocket_movements(transaction_id TEXT PRIMARY KEY REFERENCES transactions(id) ON DELETE CASCADE, decision TEXT NOT NULL CHECK(decision IN ('exclude','include')), rule_id TEXT REFERENCES mb_pocket_movement_rules(id) ON DELETE SET NULL);
 CREATE TABLE IF NOT EXISTS mb_transaction_metadata(transaction_id TEXT PRIMARY KEY REFERENCES transactions(id) ON DELETE CASCADE,payload TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS mb_custom_movement_rules(id TEXT PRIMARY KEY,account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,payload TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS mb_custom_movement_marks(transaction_id TEXT PRIMARY KEY REFERENCES transactions(id) ON DELETE CASCADE,rule_id TEXT NOT NULL REFERENCES mb_custom_movement_rules(id) ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS mb_history_only(transaction_id TEXT PRIMARY KEY REFERENCES transactions(id) ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS mb_reference_gap(account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,from_day TEXT NOT NULL,to_day TEXT NOT NULL,missing INTEGER NOT NULL,ambiguous INTEGER NOT NULL,withheld INTEGER NOT NULL,observation_gap TEXT);
 CREATE TABLE IF NOT EXISTS mb_reconcile_state(account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,payload TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS mb_pending_snapshot(account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,payload TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS mb_bank_sync_rate(account_key TEXT PRIMARY KEY,attempted_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS mb_removed_accounts(account_id TEXT PRIMARY KEY)`);
 const gapColumns=await this.io.getAllAsync<{name:string}>('PRAGMA table_info(mb_reference_gap)');if(!gapColumns.some(c=>c.name==='observation_gap'))await this.io.withTransactionAsync(async()=>{await this.io.execAsync('ALTER TABLE mb_reference_gap ADD COLUMN observation_gap TEXT');});
 const ddl=(await this.io.getAllAsync<{sql:string}>("SELECT sql FROM sqlite_master WHERE name='mb_available_balance'"))[0]?.sql;
 if(ddl&&!ddl.includes('ITBD'))await this.io.withTransactionAsync(async()=>{const hasReference=ddl.includes('reference_date_known');await this.io.execAsync(`ALTER TABLE mb_available_balance RENAME TO mb_available_balance_old; CREATE TABLE mb_available_balance(account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, amount_cents INTEGER NOT NULL, as_of TEXT NOT NULL, observed_at TEXT NOT NULL, balance_type TEXT NOT NULL CHECK(balance_type IN ('ITAV','CLAV','ITBD','CLBD','XPCD','OTHR')),reference_date_known INTEGER); INSERT INTO mb_available_balance(account_id,amount_cents,as_of,observed_at,balance_type,reference_date_known) SELECT account_id,amount_cents,as_of,observed_at,balance_type,${hasReference?'reference_date_known':'NULL'} FROM mb_available_balance_old; DROP TABLE mb_available_balance_old;`);});
 }
 async loadAll():Promise<AlfredData>{
   const d=await super.loadAll();
   d.pendingMatchers=budgetPrefs(await this.getPreferencesJson()).operationMatchers;
   const pending=await this.io.getAllAsync<{account_id:string;payload:string}>('SELECT * FROM mb_pending_snapshot');if(pending.length)d.bankPending=Object.fromEntries(pending.map(r=>[r.account_id,JSON.parse(r.payload)]));
   const historyOnly=await this.io.getAllAsync<{transaction_id:string}>('SELECT transaction_id FROM mb_history_only');
   if(historyOnly.length)d.bankHistoryOnlyIds=historyOnly.map(r=>r.transaction_id);
   const rules=await this.io.getAllAsync<{id:string;account_id:string;label:string;direction:'in'|'out';kind:'exact'|'to-eur-prefix'}>('SELECT * FROM mb_pocket_movement_rules ORDER BY label,direction');
   if(rules.length)d.bankMovementRules=rules.map(r=>({id:r.id,accountId:r.account_id,label:r.label,direction:r.direction,kind:r.kind}));
   const metadataRows=await this.io.getAllAsync<{transaction_id:string;payload:string}>('SELECT * FROM mb_transaction_metadata');
   if(metadataRows.length)d.bankMetadata=Object.fromEntries(metadataRows.map(r=>[r.transaction_id,safeMetadata(JSON.parse(r.payload))]));
   const customRows=await this.io.getAllAsync<{id:string;account_id:string;payload:string}>('SELECT * FROM mb_custom_movement_rules');
   if(customRows.length)d.customMovementRules=customRows.map(r=>({...JSON.parse(r.payload),id:r.id,accountId:r.account_id} as CustomMovementRule)).filter(validCustomRule);
   const customMarks=await this.io.getAllAsync<{transaction_id:string}>('SELECT transaction_id FROM mb_custom_movement_marks');
   const marks=await this.io.getAllAsync<{transaction_id:string;decision:'exclude'|'include'}>('SELECT transaction_id,decision FROM mb_pocket_movements');
   const included=marks.filter(r=>r.decision==='include').map(r=>r.transaction_id);if(included.length)d.bankMovementIncludedIds=included;
   if(marks.length||customMarks.length){
     const filtered=new Set([...marks.filter(r=>r.decision==='exclude').map(r=>r.transaction_id),...customMarks.filter(r=>!included.includes(r.transaction_id)).map(r=>r.transaction_id)]);
     const hidden=d.transactions.filter(t=>filtered.has(t.id));
     if(hidden.length){
       d.bankInternalMovements=hidden;
       d.transactions=d.transactions.filter(t=>!filtered.has(t.id));
     }
   }
   const reconciliation=await this.io.getAllAsync<{account_id:string;payload:string}>('SELECT * FROM mb_reconcile_state');if(reconciliation.length)d.bankReconciliation=Object.fromEntries(reconciliation.map(r=>[r.account_id,JSON.parse(r.payload)]));
   const gaps=await this.io.getAllAsync<{account_id:string;from_day:string;to_day:string;missing:number;ambiguous:number;withheld:number;observation_gap:string|null}>('SELECT * FROM mb_reference_gap');
   if(gaps.length)d.bankReferenceGaps=Object.fromEntries(gaps.map(g=>[g.account_id,{from:g.from_day,to:g.to_day,missing:g.missing,ambiguous:g.ambiguous,withheld:g.withheld,...(g.observation_gap?{observationGap:validateObservationGap(JSON.parse(g.observation_gap),0)}:{})}]));
   const rows=await this.io.getAllAsync<{account_id:string;amount_cents:number;observed_at:string;as_of:string;balance_type:'ITAV'|'CLAV'|'ITBD'|'CLBD'|'XPCD'|'OTHR';reference_date_known:number|null}>('SELECT * FROM mb_available_balance');
   if(!rows.length)return d;
   const refs:Record<string,BankBalanceReference>={};
   for(const r of rows){assertCents(r.amount_cents);assertCivilDate(r.as_of);if(!['ITAV','CLAV','ITBD','CLBD','XPCD','OTHR'].includes(r.balance_type)||!Number.isFinite(Date.parse(r.observed_at)))throw Error('Référence bancaire locale incompatible.');refs[r.account_id]={amountCents:r.amount_cents,asOf:r.as_of,observedAt:r.observed_at,balanceType:r.balance_type,...(r.balance_type==='OTHR'?{referenceDateKnown:r.reference_date_known===1}:{})};}
   return {...d,bankBalanceReferences:refs};
 }
 // Claim before a network read, including failed attempts (429), not after.
 async claimBankRead(key:string,now=Date.now()){
  if(!keyRE.test(key)||!Number.isSafeInteger(now)||now<0)throw Error('Compte ou horodatage invalide.');
  let wait=0;await this.io.withTransactionAsync(async()=>{
   const r=(await this.io.getAllAsync<{attempted_at:number}>('SELECT attempted_at FROM mb_bank_sync_rate WHERE account_key=?',[key]))[0];
   if(r&&now-r.attempted_at<BANK_SYNC_INTERVAL_MS){wait=Math.ceil((BANK_SYNC_INTERVAL_MS+Math.max(0,r.attempted_at-now)-Math.max(0,now-r.attempted_at))/1000);return;}
   await this.io.runAsync('INSERT INTO mb_bank_sync_rate(account_key,attempted_at) VALUES(?,?) ON CONFLICT(account_key) DO UPDATE SET attempted_at=excluded.attempted_at',[key,now]);
  });return wait;
 }
 async removedAccounts(){return (await this.io.getAllAsync<{account_id:string}>('SELECT account_id FROM mb_removed_accounts')).map(r=>r.account_id);}
 async reenableAccount(key:string){if(!keyRE.test(key))throw Error('Compte invalide.');await this.io.runAsync('DELETE FROM mb_removed_accounts WHERE account_id=?',['eb:'+key]);}
 async deleteAccountCascade(id:string,confirmation:string){
  if(confirmation.trim()!=='SUPPRIMER')throw Error('Confirme en saisissant SUPPRIMER.');
  await this.io.withTransactionAsync(async()=>{
   const d=await this.loadAll(),a=d.accounts.find(a=>a.id===id);if(!a)throw Error('Compte introuvable.');
   const primary=d.accounts.filter(a=>!a.archivedAt).find(a=>a.type==='checking'&&a.pinned)??d.accounts.find(a=>!a.archivedAt&&a.type==='checking')??d.accounts.find(a=>!a.archivedAt);
   const ids=d.pockets.filter(p=>(p.accountId??primary?.id)===id).map(p=>p.id),txs=d.transactions.concat(d.bankInternalMovements??[]).filter(t=>t.accountId===id).map(t=>t.id);
   const plans=d.recurring.filter(f=>f.accountId===id||f.fromAccountId===id||f.toAccountId===id).map(f=>f.id);
   if(id.startsWith('eb:'))await this.io.runAsync('INSERT OR IGNORE INTO mb_removed_accounts VALUES(?)',[id]);
   for(const p of ids){await this.io.runAsync('DELETE FROM pocket_assignments WHERE pocket_id=?',[p]);await this.io.runAsync('DELETE FROM pocket_allocations WHERE pocket_id=?',[p]);await this.io.runAsync('UPDATE pockets SET parent_id=NULL WHERE parent_id=?',[p]);await this.io.runAsync('UPDATE recurring_forecasts SET pocket_id=NULL WHERE pocket_id=?',[p]);await this.io.runAsync('DELETE FROM pockets WHERE id=?',[p]);}
   for(const f of plans){await this.io.runAsync("UPDATE transactions SET forecast_occurrence_id=NULL WHERE substr(forecast_occurrence_id,1,length(?)+1)=?||'@'",[f,f]);await this.io.runAsync("UPDATE transfers SET forecast_occurrence_id=NULL WHERE substr(forecast_occurrence_id,1,length(?)+1)=?||'@'",[f,f]);await this.io.runAsync('DELETE FROM recurring_forecasts WHERE id=?',[f]);}
   await this.io.runAsync('DELETE FROM pocket_assignments WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id=?)',[id]);
   await this.io.runAsync('DELETE FROM transactions WHERE account_id=?',[id]);
   for(const t of d.transfers.filter(t=>t.fromAccountId===id||t.toAccountId===id)){const other=t.fromAccountId===id?t.toAccountId:t.fromAccountId;await this.insertTransaction({id:newId('retained-transfer'),accountId:other,date:t.date,amountCents:t.fromAccountId===id?t.amountCents:-t.amountCents,label:t.label,source:'manual',status:'booked',pocketAssignments:[]});}
   await this.io.runAsync('DELETE FROM transfers WHERE from_account_id=? OR to_account_id=?',[id,id]);
   await this.io.runAsync('DELETE FROM envelope_periods WHERE account_id=?',[id]);
   await this.io.runAsync('DELETE FROM salary_setup WHERE account_id=?',[id]);
   await this.io.runAsync('UPDATE savings_rules SET overflow_account_id=NULL WHERE overflow_account_id=?',[id]);
   await this.io.runAsync('DELETE FROM savings_rules WHERE account_id=?',[id]);
   await this.io.runAsync('DELETE FROM bank_account_links WHERE account_id=?',[id]);
   await this.io.runAsync('DELETE FROM accounts WHERE id=?',[id]);
   const prefs=JSON.parse(await this.getPreferencesJson()??'{}');
   if(prefs.mainAccountId===id)delete prefs.mainAccountId;
   if(prefs.accountRhythms)delete prefs.accountRhythms[id];
   if(prefs.accountRhythmPockets&&typeof prefs.accountRhythmPockets==='object'&&!Array.isArray(prefs.accountRhythmPockets))prefs.accountRhythmPockets=Object.fromEntries(Object.entries(prefs.accountRhythmPockets).filter(([a,p])=>a!==id&&!ids.includes(String(p))));
   for(const k of ['hiddenAccountIds','duplicateSavingsIds'])if(Array.isArray(prefs[k]))prefs[k]=prefs[k].filter((x:string)=>x!==id);
   for(const p of ids)if(prefs.pocketRules)delete prefs.pocketRules[p];
   for(const t of txs)if(prefs.operationRules)delete prefs.operationRules[t];
   if(Array.isArray(prefs.operationMatchers))prefs.operationMatchers=prefs.operationMatchers.filter((r:OperationMatcher)=>r.accountId!==id);
   if(Array.isArray(prefs.matchingReviewIds))prefs.matchingReviewIds=prefs.matchingReviewIds.filter((x:string)=>!txs.includes(x));
   if(prefs.paydaySchedule?.accountId===id)delete prefs.paydaySchedule;
   await this.setPreferencesJson(JSON.stringify(prefs));
  });
 }
 async setPocketMovementExcluded(id:string,excluded:boolean){
   await this.io.withTransactionAsync(async()=>{
     const d=await this.loadAll(),t=[...d.transactions,...(d.bankInternalMovements??[])].find(t=>t.id===id);
     if(!t||!canClassifyPocketMovement(d,t))throw Error('Cette opération ne peut pas être classée comme déplacement de pochette Revolut.');
     await this.io.runAsync('DELETE FROM mb_custom_movement_marks WHERE transaction_id=?',[id]);
     await this.io.runAsync('INSERT INTO mb_pocket_movements(transaction_id,decision,rule_id) VALUES(?,?,NULL) ON CONFLICT(transaction_id) DO UPDATE SET decision=excluded.decision,rule_id=NULL',[id,excluded?'exclude':'include']);
   });
 }
 async addPocketMovementRule(id:string){
   await this.io.withTransactionAsync(async()=>{
     const d=await this.loadAll(),t=d.bankInternalMovements?.find(t=>t.id===id);
     if(!t||!canClassifyPocketMovement(d,t)||!specificMovementLabel(t.label))throw Error('Libellé trop générique ou déplacement non confirmé. Aucune règle créée.');
     const direction=bankMovementDirection(t.amountCents);
     await this.io.runAsync("INSERT INTO mb_pocket_movement_rules(id,account_id,label,direction,kind) VALUES(?,?,?,?,'exact') ON CONFLICT(account_id,label,direction,kind) DO NOTHING",[newId('mov-rule'),t.accountId,t.label,direction]);
   });
 }
 async enableToEurRule(accountId:string,expectedIds:string[]){
   await this.io.withTransactionAsync(async()=>{
     const d=await this.loadAll();
     if(!d.accounts.some(a=>a.id===accountId&&!a.archivedAt&&a.institution?.trim().toLowerCase()==='revolut'))throw Error('Règle réservée à Revolut.');
     if(d.bankMovementRules?.some(r=>r.accountId===accountId&&r.kind==='to-eur-prefix'))return;
     const candidates=toEurCandidates(d,accountId),ids=candidates.map(t=>t.id).sort();
     if(JSON.stringify(ids)!==JSON.stringify([...expectedIds].sort()))throw Error('Les correspondances ont changé. Vérifie le nouvel aperçu.');
     const ruleId=newId('mov-rule');
     await this.io.runAsync("INSERT INTO mb_pocket_movement_rules(id,account_id,label,direction,kind) VALUES(?,?,'To EUR','out','to-eur-prefix')",[ruleId,accountId]);
     for(const t of candidates)await this.io.runAsync("INSERT INTO mb_pocket_movements(transaction_id,decision,rule_id) VALUES(?,'exclude',?) ON CONFLICT(transaction_id) DO UPDATE SET decision='exclude',rule_id=excluded.rule_id",[t.id,ruleId]);
   });
 }
 /** Provisional edits are part of the pending snapshot, never a posting. */
 async editPendingOperation(expected:PendingDisplay,patch:{classification?:PendingClassification;decision?:'exclude'|'include';forecast?:PendingEdit['forecast']}){
  await this.io.withTransactionAsync(async()=>this.editPendingInside(await this.loadAll(),expected,patch));
 }
 private async editPendingInside(d:AlfredData,expected:PendingDisplay,patch:{classification?:PendingClassification;decision?:'exclude'|'include';forecast?:PendingEdit['forecast']}){
   const row=pendingDisplay(d).find(t=>t.id===expected.id&&t.accountId===expected.accountId),account=d.accounts.find(a=>a.id===expected.accountId&&!a.archivedAt);
   if(!row||!account||pendingDirection(row.cents)!==pendingDirection(expected.cents)||!row.reference&&(row.date!==expected.date||row.label!==expected.label||row.cents!==expected.cents))throw Error('Opération en attente modifiée par la banque. Vérifie le nouvel état.');
   if(patch.decision&&!isBankMovementCandidate(d,pendingTransaction(row),true))throw Error('Opération bancaire non disponible.');
   const input=patch.classification,current=pendingTransaction(row);
   let v=input;
   if(input){
    // Missing pocket/cycle means a partial edit (e.g. MCP category only), not
    // a request to discard the current assignment or payday boundary.
    const previous=current.pocketAssignments[0];
    const pocketId=input.pocketId===undefined&&row.cents<0&&!isSavingsAccount(account)?previous?.pocketId??null:input.pocketId;
    const dest=d.pockets.find(p=>p.id===pocketId&&p.accountId===row.accountId&&!p.archivedAt);
    const observed=d.bankPending?.[row.accountId]?.observedAt?new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date(d.bankPending[row.accountId]!.observedAt!)):row.budgetDate??'',project=dest?.commitment?createBudgetProjection(d,observed,{schedule:budgetPrefs(await this.getPreferencesJson()).paydaySchedule}):undefined;
    const retroactiveDue=input.pocketId!==undefined&&dest&&row.date&&!row.uncertain&&!row.stale?explicitRetroactiveDue(d,dest,current,observed,project):previous?.pocketId===pocketId?previous?.retroactiveDue:undefined;
    v={...input,retroactiveDue,...(pocketId!==undefined?{pocketId}:{}),
      ...(input.goalTransfer===undefined&&previous&&previous.pocketId===pocketId?{goalTransfer:!!previous.goalTransfer}:{}),
      ...(input.cycle===undefined&&row.edit?.classification?.cycle?{cycle:row.edit.classification.cycle}:{})};
    patch={...patch,classification:v};
   }
   if(v){
    if(row.ignored||v.budgetRule!==null&&!budgetRules.includes(v.budgetRule)||v.category!==null&&!validCategory(v.category))throw Error('Classement incompatible.');
    if(v.pocketId!==undefined){
     const pocket=d.pockets.find(p=>p.id===v.pocketId&&p.accountId===row.accountId&&!p.archivedAt);
     if(isSavingsAccount(account)||row.cents>=0||v.pocketId!==null&&!pocket||pocket?.budgetFrequency==='goal'&&!v.goalTransfer)throw Error('Pochette incompatible.');
    }
   }
   if(v?.cycle){const b=paydayExpenseBoundary(d,pendingTransaction(row),row.budgetDate??'');if(!b||b.day!==v.cycle.day||b.event.month!==v.cycle.month||typeof v.cycle.inCurrent!=='boolean')throw Error('La période de paie a changé.');}
   if(patch.forecast){const candidate=pendingTransaction(row);if(row.ignored||row.stale||row.uncertain||!validPendingForecast(d,candidate,{...row.edit,direction:pendingDirection(row.cents),seenAt:'',forecast:patch.forecast})||pendingDisplay(d).some(p=>p.id!==row.id&&!p.ignored&&pendingTransaction(p).forecastOccurrenceId===patch.forecast?.id))throw Error('Rapprochement incompatible.');}
   const snapshot=d.bankPending?.[row.accountId];if(!snapshot)throw Error('Opération en attente indisponible.');
   const updated=setPendingEdit(snapshot,row,patch);
   await this.writePendingSnapshot(row.accountId,updated);
   d.bankPending={...d.bankPending,[row.accountId]:updated};
   if(v?.category){const prefs=budgetPrefs(await this.getPreferencesJson());if(!prefs.operationCategories?.includes(v.category))await saveBudgetPrefs(this,{operationCategories:[...(prefs.operationCategories??[]),v.category]});}
 }
 async markCustomMovement(id:string,excluded:boolean){
   await this.io.withTransactionAsync(async()=>{
     const d=await this.loadAll(),t=[...d.transactions,...(d.bankInternalMovements??[])].find(t=>t.id===id);
     if(!t||!isBankMovementCandidate(d,t))throw Error('Opération bancaire non disponible.');
     await this.io.runAsync('DELETE FROM mb_custom_movement_marks WHERE transaction_id=?',[id]);
     await this.io.runAsync('INSERT INTO mb_pocket_movements(transaction_id,decision,rule_id) VALUES(?,?,NULL) ON CONFLICT(transaction_id) DO UPDATE SET decision=excluded.decision,rule_id=NULL',[id,excluded?'exclude':'include']);
   });
 }
 async addCustomMovementRule(rule:CustomMovementRule,expectedIds:string[],day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date())){
   await this.io.withTransactionAsync(async()=>{
     const d=await this.loadAll(),all=operationData(d,day,true),current=operationData(d,day);
     if(!validCustomRule(rule)||!d.accounts.some(a=>a.id===rule.accountId&&!a.archivedAt)||!(all.transactions.concat(d.bankInternalMovements??[]).some(t=>t.accountId===rule.accountId&&Object.hasOwn({libelle:t.label,...all.bankMetadata?.[t.id]},rule.field))))throw Error('Filtre incompatible.');
     assertCivilDate(day);const candidates=customCandidates(current,rule),pendingById=new Map(effectivePending(d,day).map(p=>[p.id,p])),pendingUpdates=new Map<string,PendingSnapshot>();
     if(JSON.stringify(candidates.map(t=>t.id).sort())!==JSON.stringify([...expectedIds].sort()))throw Error('Les correspondances ont changé. Vérifie le nouvel aperçu.');
     await this.io.runAsync('INSERT INTO mb_custom_movement_rules(id,account_id,payload) VALUES(?,?,?)',[rule.id,rule.accountId,JSON.stringify(rule)]);
     for(const t of candidates){
       if(t.status==='pending'){
        const row=pendingById.get(t.id),snapshot=row&&(pendingUpdates.get(row.accountId)??d.bankPending?.[row.accountId]);
        if(!row||!snapshot)throw Error('Opération en attente modifiée.');
        // Store a revocable mark, like mb_custom_movement_marks for BOOK.
        // On promotion only the authoritative reference carries this mark.
        const next=setPendingEdit(snapshot,row,{decision:undefined,filterRuleId:rule.id});pendingUpdates.set(row.accountId,next);
        continue;
       }
       await this.io.runAsync("DELETE FROM mb_pocket_movements WHERE transaction_id=? AND decision='include'",[t.id]);
       await this.io.runAsync('INSERT INTO mb_custom_movement_marks(transaction_id,rule_id) VALUES(?,?) ON CONFLICT(transaction_id) DO UPDATE SET rule_id=excluded.rule_id',[t.id,rule.id]);
     }
     for(const [id,snapshot] of pendingUpdates)await this.writePendingSnapshot(id,snapshot);
   });
 }
 async removeCustomMovementRule(id:string){
   await this.io.withTransactionAsync(async()=>{
     await this.io.runAsync('DELETE FROM mb_custom_movement_marks WHERE rule_id=?',[id]);
     await this.io.runAsync('DELETE FROM mb_custom_movement_rules WHERE id=?',[id]);
   });
 }
 async removePocketMovementRule(id:string){
   await this.io.withTransactionAsync(async()=>{
     // Restore only the automatically excluded rows from this rule, not explicit manual choices.
     await this.io.runAsync("DELETE FROM mb_pocket_movements WHERE rule_id=? AND decision='exclude'",[id]);
     await this.io.runAsync('DELETE FROM mb_pocket_movement_rules WHERE id=?',[id]);
   });
 }
 async addTransaction(tx:Transaction){if((await this.loadAll()).bankBalanceReferences?.[tx.accountId])throw Error('Compte synchronisé : les paiements seront importés par la banque.');return super.addTransaction(tx);}
 async addTransfer(t:Transfer){const d=await this.loadAll();if(d.bankBalanceReferences?.[t.fromAccountId]||d.bankBalanceReferences?.[t.toAccountId])throw Error('Compte synchronisé : ce mouvement doit être importé, pas déduit deux fois.');return super.addTransfer(t);}

 async listTestCopies():Promise<TestCopy[]>{
   const rows=await this.io.getAllAsync<{id:string;account_id:string;pocket_id:string|null;payload:string}>('SELECT * FROM mb_test_copies');
   return rows.map(r=>({...JSON.parse(r.payload),id:r.id,accountId:r.account_id,pocketId:r.pocket_id} as TestCopy)).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
 }
 async addTestCopy(originalId:string,date:string,today:string,id=newId('test-copy')){
   await this.io.withTransactionAsync(async()=>{
     const d=await this.loadAll(),all=await this.listTestCopies();
     const copy=makeTestCopy(d,originalId,date,today,id);
     if(all.some(c=>c.id===id))throw Error('Cette copie existe déjà.');
     testCopyScenario(d,[...all,copy],copy.accountId,today);
     await this.io.runAsync('INSERT INTO mb_test_copies(id,account_id,pocket_id,payload) VALUES(?,?,?,?)',[copy.id,copy.accountId,copy.pocketId,JSON.stringify(copy)]);
   });
 }
 async reassignTestCopy(id:string,choice:Choice,today:string){
   await this.io.withTransactionAsync(async()=>{
     const all=await this.listTestCopies(),old=all.find(c=>c.id===id);
     if(!old)throw Error('Copie de test introuvable.');
     const d=await this.loadAll(),next=chooseTestCopy(d,old,choice);
     testCopyScenario(d,all.map(c=>c.id===id?next:c),next.accountId,today);
     await this.io.runAsync('UPDATE mb_test_copies SET pocket_id=?,payload=? WHERE id=?',[next.pocketId,JSON.stringify(next),id]);
   });
 }
 async removeTestCopy(id:string){
   await this.io.runAsync('DELETE FROM mb_test_copies WHERE id=?',[id]);
 }

 private async storeMetadata(d:AlfredData,id:string,value:unknown){
  const metadata=safeMetadata(value);const old=d.bankMetadata?.[id]?.mandate_evidence;if(typeof old==='string'&&!metadata.mandate_evidence)metadata.mandate_evidence=old;
  await this.io.runAsync('INSERT INTO mb_transaction_metadata(transaction_id,payload) VALUES(?,?) ON CONFLICT(transaction_id) DO UPDATE SET payload=excluded.payload',[id,JSON.stringify(metadata)]);
  d.bankMetadata={...d.bankMetadata,[id]:metadata};
 }
 /** All classifications are local; no original bank field, balance or identity is rewritten. */
 private async writeClassification(d:AlfredData,t:Transaction,next:Transaction,rule:BudgetRule|null|undefined,review=false){
  if(t.categoryId!==next.categoryId)await this.io.runAsync('UPDATE transactions SET category_id=? WHERE id=?',[next.categoryId??null,t.id]);
  if(JSON.stringify(t.pocketAssignments)!==JSON.stringify(next.pocketAssignments)){
   await this.io.runAsync('DELETE FROM pocket_assignments WHERE transaction_id=?',[t.id]);
   for(const a of next.pocketAssignments)await this.io.runAsync('INSERT INTO pocket_assignments(transaction_id,pocket_id,amount_cents,goal_transfer,retroactive_due) VALUES(?,?,?,?,?)',[t.id,a.pocketId,a.amountCents,a.goalTransfer?1:0,a.retroactiveDue??null]);
  }
  const prefs=budgetPrefs(await this.getPreferencesJson()),patch:Parameters<typeof saveBudgetPrefs>[1]={};
  if(next.pocketAssignments.some(a=>d.pockets.some(p=>p.id===a.pocketId&&p.budgetFrequency==='goal')))rule='Épargne';
  if(rule!==undefined){const operationRules={...prefs.operationRules};if(rule)operationRules[t.id]=rule;else delete operationRules[t.id];patch.operationRules=operationRules;}
  if(next.categoryId&&validCategory(next.categoryId)&&!prefs.operationCategories?.includes(next.categoryId))patch.operationCategories=[...(prefs.operationCategories??[]),next.categoryId];
  const ids=new Set(prefs.matchingReviewIds??[]);if(review)ids.add(t.id);else ids.delete(t.id);
  if(ids.size!==(prefs.matchingReviewIds?.length??0)||review)patch.matchingReviewIds=[...ids];
  if(Object.keys(patch).length)await saveBudgetPrefs(this,patch);
  d.transactions=d.transactions.map(x=>x.id===t.id?next:x);
 }
 private async applyFreshMatcher(d:AlfredData,t:Transaction,day:string,legacyAmbiguous=false){
  const prefs=budgetPrefs(await this.getPreferencesJson());
  if(!prefs.operationMatchers?.length&&!legacyAmbiguous&&!t.pocketAssignments.some(a=>a.goalTransfer))return t;
  const result=automaticMatcher(d,t,prefs.operationMatchers??[],legacyAmbiguous);
  if(result.review||legacyAmbiguous){const next={...t,pocketAssignments:t.pocketAssignments.filter(a=>!a.goalTransfer)};await this.writeClassification(d,t,next,undefined,true);return next;}
  if(!result.rule){if(t.pocketAssignments.some(a=>a.goalTransfer))await this.writeClassification(d,t,t,'Épargne');return t;}
  const next=classifyMatched(d,t,result.rule,day);
  await this.writeClassification(d,t,next,result.rule.budgetRule);return next;
 }
 async saveOperationClassification(id:string,accountId:string,day:string,pocketId:string|null|undefined,budgetRule:BudgetRule|null|undefined,category:string|null|undefined,confirmGoalTransfer=false,cycle?:PaydayPeriodChoice){
  await this.io.withTransactionAsync(async()=>this.classifyOperationInside(await this.loadAll(),id,accountId,day,pocketId,budgetRule,category,confirmGoalTransfer,cycle));
 }
 private async classifyOperationInside(d:AlfredData,id:string,accountId:string,day:string,pocketId:string|null|undefined,budgetRule:BudgetRule|null|undefined,category:string|null|undefined,confirmGoalTransfer=false,cycle?:PaydayPeriodChoice){
   const t=d.transactions.find(t=>t.id===id&&t.accountId===accountId&&t.status==='booked'),a=d.accounts.find(x=>x.id===accountId&&!x.archivedAt);
   if(!t||!a||t.date>day||budgetRule!=null&&!budgetRules.includes(budgetRule)||category!=null&&!validCategory(category))throw Error('Classement incompatible.');
   const period=cycle?paydayExpensePeriodUpdate(d,id,accountId,cycle.day,cycle.month,day,cycle.inCurrent):null;
   let next={...t};
   if(category!==undefined)next.categoryId=category??undefined;
   const p=d.pockets.find(p=>p.id===pocketId&&!p.archivedAt&&p.accountId===accountId);
   const project=p?.commitment?createBudgetProjection(d,day,{schedule:budgetPrefs(await this.getPreferencesJson()).paydaySchedule}):undefined;
   const retroactiveDue=p&&t.pocketAssignments.length<=1?explicitRetroactiveDue(d,p,t,day,project):undefined;
   if(pocketId!==undefined&&((t.pocketAssignments[0]?.pocketId??null)!==pocketId||confirmGoalTransfer&&!t.pocketAssignments[0]?.goalTransfer||retroactiveDue&&t.pocketAssignments[0]?.retroactiveDue!==retroactiveDue)){
    if(isSavingsAccount(a)||t.amountCents>=0||t.pocketAssignments.length>1||d.bankHistoryOnlyIds?.includes(id)||t.date<a.openingDate||pocketId!==null&&!p)throw Error('Pochette incompatible.');
    const part=-t.amountCents;
    if(p?.budgetFrequency==='goal'&&t.source!=='bank')throw Error('Associe uniquement un transfert bancaire confirmé.');
    next.pocketAssignments=p&&part>0?[{pocketId:p.id,amountCents:part,...(p.budgetFrequency==='goal'?{goalTransfer:true}:{}),...(retroactiveDue?{retroactiveDue}:{})}]:[];
   }
   reservationView({...d,transactions:d.transactions.map(x=>x.id===id?next:x)},accountId,day);
   await this.writeClassification(d,t,next,budgetRule);
   if(period)await this.insertPeriod(period);
   this.consumePendingEdit(d,t);await this.persistPending(accountId,d,undefined);
 }
 /** A reviewed selection is one local transaction, not N independent commands.
  * The same internal classification procedures preserve pocket, cycle and pending metadata.
  * Any failure rolls back every selected change, including preferences. */
 async saveMcpClassificationBatch(items:BatchClassification[],day:string){
  if(!Array.isArray(items)||items.length<1||items.length>100||new Set(items.map(x=>x.id)).size!==items.length)throw Error('Sélection de classement invalide.');
  const currentDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date());
  await this.io.withTransactionAsync(async()=>{
   const d=await this.loadAll(),prefs=budgetPrefs(await this.getPreferencesJson()),salary=salaryCreditIds(d,prefs.paydaySchedule);
   if(currentDay()!==day)throw Error('La journée a changé.');
   for(const x of items){
    if(!['booked','pending'].includes(x.status)||salary.has(x.id)||d.bankHistoryOnlyIds?.includes(x.id)||x.rule!==null&&!budgetRules.includes(x.rule)||x.category!==null&&!validCategory(x.category))throw Error('Classement incompatible.');
    if(x.status==='pending'){
     const row=effectivePending(d,day).find(p=>p.id===x.id&&p.accountId===x.accountId&&!p.ignored);
     if(!row||row.cents===0||pendingTransaction(row).pocketAssignments.some(p=>p.goalTransfer)&&x.rule!=='Épargne')throw Error('Opération provisoire indisponible.');
     await this.editPendingInside(d,row,{classification:{budgetRule:x.rule,category:x.category}});
    }else{
     const t=d.transactions.find(t=>t.id===x.id&&t.accountId===x.accountId&&t.status==='booked');
     if(!t||t.amountCents===0||t.pocketAssignments.some(p=>p.goalTransfer)&&x.rule!=='Épargne')throw Error('Opération indisponible.');
     await this.classifyOperationInside(d,x.id,x.accountId,day,undefined,x.rule,x.category);
    }
   }
   if(currentDay()!==day)throw Error('La journée a changé.');
  });
 }
 async saveOperationMatcher(rule:OperationMatcher,day:string,applyExample=false){
  await this.io.withTransactionAsync(async()=>{
   const d=await this.loadAll(),prefs=budgetPrefs(await this.getPreferencesJson()),rules=prefs.operationMatchers??[],old=rules.find(r=>r.id===rule.id);
   const linked=operationData(d,day),t=linked.transactions.find(x=>x.id===rule.exampleId&&x.accountId===rule.accountId),pending=effectivePending(d,day).find(p=>!p.ignored&&p.id===t?.id);
   if(!validMatcher(rule)||!d.accounts.some(a=>a.id===rule.accountId&&!a.archivedAt)||rule.pocketId!==null&&!d.pockets.some(p=>p.id===rule.pocketId&&p.accountId===rule.accountId&&!p.archivedAt))throw Error('Règle ou pochette indisponible.');
   if(d.pockets.some(p=>p.id===rule.pocketId&&p.budgetFrequency==='goal'))rule={...rule,budgetRule:'Épargne'};
   if(old){if(old.accountId!==rule.accountId||old.criterion!==rule.criterion||old.value!==rule.value||old.exampleId!==rule.exampleId)throw Error('Le critère ne peut pas être modifié ici.');}
   else{if(!t||!isMatchable(linked,t,true))throw Error('Opération exemple indisponible.');const expected=matcherFrom(linked,t,rule.id,rule.from,rule.pocketId,rule.budgetRule,rule.category);if(expected.criterion!==rule.criterion||expected.value!==rule.value||rule.from!==day)throw Error('Le critère a changé. Vérifie le nouvel aperçu.');}
   await saveBudgetPrefs(this,{operationMatchers:[...rules.filter(r=>r.id!==rule.id),rule],...(rule.category&&!prefs.operationCategories?.includes(rule.category)?{operationCategories:[...(prefs.operationCategories??[]),rule.category]}:{})});
   if(t&&isMatchable(linked,t)){
    if(pending){
     const snapshot=d.bankPending?.[pending.accountId];if(!snapshot)throw Error('Opération en attente indisponible.');
     // Store explicitly the choice on the existing example, just like BOOK.
     // A new rule applies to future entries even when this example is left unchanged.
     if(applyExample||!old){
      const next=applyExample?classifyMatched(linked,t,rule,day):t;
      await this.writePendingSnapshot(pending.accountId,setPendingEdit(snapshot,pending,{classification:pendingClassification(pending,next,applyExample?rule.budgetRule:pending.budgetRule)}));
     }
    }else if(applyExample){const next=classifyMatched(d,t,rule,day);await this.writeClassification(d,t,next,rule.budgetRule);}
   }
  });
 }
 async resolveOperationMatching(id:string,ruleId:string|null,day:string){
  await this.io.withTransactionAsync(async()=>{
   const d=await this.loadAll(),prefs=budgetPrefs(await this.getPreferencesJson()),linked=operationData(d,day),t=linked.transactions.find(x=>x.id===id),pending=effectivePending(d,day).find(p=>p.id===id&&!p.ignored&&p.matchingReview);
   if(!t||!pending&&!prefs.matchingReviewIds?.includes(id))throw Error('Vérification indisponible.');
   if(pending){
    const snapshot=d.bankPending?.[pending.accountId];if(!snapshot)throw Error('Opération en attente indisponible.');
    const rule=ruleId===null?undefined:matchingCandidates(linked,t,prefs.operationMatchers??[]).find(r=>r.id===ruleId);
    if(ruleId!==null&&(!rule||!matcherApplicable(linked,t,rule)))throw Error('Règle indisponible.');
    const next=rule?classifyMatched(linked,t,rule,day):t;
    await this.writePendingSnapshot(pending.accountId,setPendingEdit(snapshot,pending,{classification:pendingClassification(pending,next,rule?rule.budgetRule:pending.budgetRule)}));return;
   }
   if(ruleId===null){await saveBudgetPrefs(this,{matchingReviewIds:(prefs.matchingReviewIds??[]).filter(x=>x!==id)});return;}
   const rule=matchingCandidates(d,t,prefs.operationMatchers??[]).find(r=>r.id===ruleId);
   if(!rule||!matcherApplicable(d,t,rule))throw Error('Règle indisponible.');
   await this.writeClassification(d,t,classifyMatched(d,t,rule,day),rule.budgetRule);
  });
 }
 async metadataFrom(key:string){
   if(!keyRE.test(key))throw Error('Compte invalide.');
   const v=(await this.io.getAllAsync<{since_day:string}>('SELECT since_day FROM mb_watermark WHERE account_id=?',['eb:'+key]))[0];
   if(!v)return undefined;
   const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date());
   const floor=new Date(Date.parse(today)-89*86400000).toISOString().slice(0,10);
   return v.since_day>floor?v.since_day:floor;
 }
 async syncedBalanceKind(key:string){if(!keyRE.test(key))throw Error('Compte invalide.');const id='eb:'+key;const row=(await this.io.getAllAsync<{balance_type:string}>('SELECT balance_type FROM mb_available_balance WHERE account_id=?',[id]))[0];return row?.balance_type==='OTHR'?'other':row?.balance_type==='XPCD'?'instant':row&&['ITAV','CLAV'].includes(row.balance_type)?'available':'booked';}
 async since(key:string){
   if(!keyRE.test(key))throw Error('Compte invalide.');
   const v=(await this.io.getAllAsync<{since_day:string;latest_day:string}>('SELECT since_day,latest_day FROM mb_watermark WHERE account_id=?',['eb:'+key]))[0];
   if(!v)return undefined;const overlap=new Date(Date.parse(v.latest_day)-7*86400000).toISOString().slice(0,10);
   return overlap>v.since_day?overlap:v.since_day;
 }
 private async persistReconcile(id:string,state:ReconcileState){
   await this.io.runAsync('INSERT INTO mb_reconcile_state(account_id,payload) VALUES(?,?) ON CONFLICT(account_id) DO UPDATE SET payload=excluded.payload',[id,JSON.stringify(state)]);
 }
 async resolveBankReview(accountId:string,slotId:string,decision:'associate'|'distinct'|'ignore'|'restore',target?:string){
   await this.io.withTransactionAsync(async()=>{
    const d=await this.loadAll(),account=d.accounts.find(a=>a.id===accountId&&!a.archivedAt),state=d.bankReconciliation?.[accountId];
    if(!account||!state||!accountId.startsWith('eb:'))throw Error('Compte bancaire indisponible.');
    const slot=state.slots.find(s=>s.id===slotId);if(!slot)throw Error('Vérification indisponible.');
    if(decision==='restore'){if(slot.status!=='ignored')throw Error('Opération non ignorée.');slot.status='pending';await this.persistReconcile(accountId,state);return;}
    if(slot.status!=='pending')throw Error('Opération déjà traitée.');
    if(decision==='ignore'){slot.status='ignored';await this.persistReconcile(accountId,state);return;}
    if(!slot.seen)throw Error('Opération absente de la dernière lecture : synchronise à nouveau.');
    const known=[...d.transactions,...(d.bankInternalMovements??[])].filter(t=>t.accountId===accountId),o=slot.observation;
    if(decision==='associate'){
     const selected=candidateMatches(slot,known,state.observedExternalIds).find(t=>t.externalId===target);
     if(!selected||!target||state.slots.some(s=>s.id!==slot.id&&s.status==='linked'&&s.externalId===target&&s.seen))throw Error('Association incompatible ou déjà utilisée.');
     if(o.reference&&known.some(t=>t.externalId===o.reference&&t.externalId!==target))throw Error('Référence déjà liée à une autre opération.');
     for(const prior of state.slots)if(prior.id!==slot.id&&prior.status==='linked'&&prior.externalId===target){prior.status='superseded';prior.seen=false;}
     slot.status='linked';slot.externalId=target;slot.explicit=true;await this.persistReconcile(accountId,state);return;
    }
    if(decision!=='distinct')throw Error('Décision incompatible.');
    if(o.reference&&(known.some(t=>t.externalId===o.reference)||state.slots.some(s=>s.id!==slot.id&&s.status==='linked'&&s.observation.reference===o.reference)))throw Error('Référence déjà liée : associe ou ignore cette observation.');
    const external=o.reference??'local:'+slot.id;
    if(known.some(t=>t.externalId===external))throw Error('Opération déjà importée.');
    const currentSnapshot=d.bankBalanceReferences?.[accountId];
    if(!slot.historical&&!currentSnapshot){slot.status='accepted';slot.externalId=external;slot.explicit=true;await this.persistReconcile(accountId,state);return;}
    const historical=slot.historical||o.date<account.openingDate;
    const pocket=o.cents<0&&!historical?resolveEnvelope(d.pockets,accountId,o.label,'','auto',o.date).id:null;
    let t:Transaction={id:accountId+':'+external,accountId,date:o.date,label:o.label,amountCents:o.cents,status:'booked',source:'bank',externalId:external,pocketAssignments:pocket?[{pocketId:pocket,amountCents:-o.cents,...(d.pockets.some(p=>p.id===pocket&&p.budgetFrequency==='goal')?{goalTransfer:true}:{})}]:[]};
    const edit=pendingEditForBooked(d.bankPending?.[accountId],o.reference??undefined,o.cents,currentSnapshot?.observedAt??o.date+'T23:59:59Z');
    t=this.pendingPosting(d,t,edit,historical);
    await this.insertTransaction(t);if(historical)await this.io.runAsync('INSERT INTO mb_history_only(transaction_id) VALUES(?)',[t.id]);
    if(o.metadata!==undefined)await this.storeMetadata(d,t.id,o.metadata);
    await this.placeBankPosting(d,t,edit,currentSnapshot?.asOf??o.date,historical);
    if(!historical||o.date<account.openingDate)this.consumePendingEdit(d,t);await this.persistPending(accountId,d,undefined);
    slot.status='linked';slot.externalId=external;slot.explicit=true;await this.persistReconcile(accountId,state);
   });
 }
 private async writePendingSnapshot(id:string,snapshot:PendingSnapshot){
  await this.io.runAsync('INSERT INTO mb_pending_snapshot(account_id,payload) VALUES(?,?) ON CONFLICT(account_id) DO UPDATE SET payload=excluded.payload',[id,JSON.stringify(snapshot)]);
 }
 private async persistPending(id:string,d:AlfredData,read:PendingRead|undefined){
  const prior=d.bankPending?.[id],snapshot=read?nextPendingSnapshot(prior,read):prior;
  if(snapshot)await this.writePendingSnapshot(id,snapshot);
 }
 private pendingReference(d:AlfredData,t:Transaction){
  const snapshot=d.bankPending?.[t.accountId];
  if(t.externalId&&snapshot?.edits?.['r:'+t.externalId])return t.externalId;
  const aliases=(d.bankReconciliation?.[t.accountId]?.slots??[]).filter(slot=>slot.seen&&slot.externalId===t.externalId&&['accepted','linked'].includes(slot.status)&&slot.observation.reference).map(slot=>slot.observation.reference!);
  const unique=[...new Set(aliases)];
  return unique.length===1?unique[0]:t.externalId;
 }
 private consumePendingEdit(d:AlfredData,t:Transaction){
  const snapshot=d.bankPending?.[t.accountId];if(snapshot)d.bankPending={...d.bankPending,[t.accountId]:withoutPendingEdit(snapshot,this.pendingReference(d,t))};
 }
 private pendingPosting(d:AlfredData,t:Transaction,edit:PendingEdit|undefined,historical:boolean):Transaction{
  const c=edit?.classification;
  const next={...t,...(c?{categoryId:c.category??undefined}:{})};
  if(c?.pocketId!==undefined){
   const account=d.accounts.find(a=>a.id===t.accountId),p=d.pockets.find(p=>p.id===c.pocketId&&p.accountId===t.accountId&&!p.archivedAt);
   next.pocketAssignments=!historical&&account&&!isSavingsAccount(account)&&t.amountCents<0&&p&&(p.budgetFrequency!=='goal'||c.goalTransfer)?[{pocketId:p.id,amountCents:-t.amountCents,...(p.budgetFrequency==='goal'?{goalTransfer:true}:{}),...(c.retroactiveDue&&c.retroactiveDue===p.commitment?.firstDue?{retroactiveDue:c.retroactiveDue}:{})}]:[];
  }
  const forecast=!historical&&validPendingForecast(d,next,edit);if(forecast)next.forecastOccurrenceId=forecast;
  return next;
 }
 /** Apply explicit provisional metadata before any automatic matching. */
 private async placeBankPosting(d:AlfredData,t:Transaction,edit:PendingEdit|undefined,day:string,historical:boolean){
  if(edit?.classification)await this.writeClassification(d,t,t,edit.classification.budgetRule);
  const rule=matchingMovementRule(d,t),custom=d.customMovementRules?.find(r=>r.accountId===t.accountId&&r.id===edit?.filterRuleId||customRuleMatches(d,t,r));
  if(edit?.decision){
   await this.io.runAsync('INSERT INTO mb_pocket_movements(transaction_id,decision,rule_id) VALUES(?,?,NULL)',[t.id,edit.decision]);
   if(edit.decision==='exclude'){d.bankInternalMovements=[...(d.bankInternalMovements??[]),t];return false;}
  }else if(rule){
   await this.io.runAsync("INSERT INTO mb_pocket_movements(transaction_id,decision,rule_id) VALUES(?,'exclude',?)",[t.id,rule.id]);
   d.bankInternalMovements=[...(d.bankInternalMovements??[]),t];return false;
  }else if(custom){
   await this.io.runAsync('INSERT INTO mb_custom_movement_marks(transaction_id,rule_id) VALUES(?,?)',[t.id,custom.id]);
   d.bankInternalMovements=[...(d.bankInternalMovements??[]),t];return false;
  }
  d.transactions.push(t);
  await this.applyPostingCycle(d,t,edit,day,historical);
  if(!historical&&!edit?.classification){const classified=await this.applyFreshMatcher(d,t,day,resolveEnvelope(d.pockets,t.accountId,t.label,'','auto',t.date).ambiguous);d.transactions=d.transactions.map(v=>v.id===classified.id?classified:v);}
  return true;
 }
 private async applyPostingCycle(d:AlfredData,t:Transaction,edit:PendingEdit|undefined,day:string,historical:boolean){
  const cycle=edit?.classification?.cycle;
  if(cycle?.day===t.date&&!historical){const b=paydayExpenseBoundary(d,t,day);if(b&&b.event.month===cycle.month&&b.inCurrent!==cycle.inCurrent){
   const e=b.event,previous=b.historical?e.historicalPreviousToday??[]:e.previousToday,ids=cycle.inCurrent?previous.filter(id=>id!==t.id):[...previous,t.id];
   const corrected=b.historical?{...e,historicalPreviousToday:ids}:{...e,previousToday:ids};
   await this.insertPeriod(corrected);d.renewals=d.renewals?.map(x=>x.accountId===e.accountId&&x.month===e.month?corrected:x);
  }}
 }
 async importHistorical(x:HistoricalStatement,mode:HistoricalImportMode='custom'){
   checkHistorical(x);if(mode==='current-fallback'&&!x.pendingRead)throw Error('État des opérations en attente manquant.');const id='eb:'+x.key;let count=0;
   await this.io.withTransactionAsync(async()=>{
    const d=await this.loadAll(),existing=d.accounts.find(a=>a.id===id&&!a.archivedAt);
    const watermark=(await this.io.getAllAsync<{latest_day:string}>('SELECT latest_day FROM mb_watermark WHERE account_id=?',[id]))[0];
    if(!existing||!watermark)throw Error('Synchronise d’abord ce compte (Lire et importer).');
    const known=[...d.transactions,...(d.bankInternalMovements??[])].filter(t=>t.accountId===id);
    if(x.reconcileVersion===1||x.reconcileVersion===2||x.reconcileVersion===3){
      const plan=planBankReconciliation(validateObservations(x.observations,x.from,x.to),known,d.bankReconciliation?.[id]??{institution:x.institution,accountName:x.accountName,slots:[]},x.from,x.to,true,()=>newId('recon'),!!x.observationGap);
      x={...x,entries:plan.rows};await this.persistReconcile(id,plan.state);d.bankReconciliation={...d.bankReconciliation,[id]:plan.state};
    }
    const byId=new Map(known.filter(t=>t.source==='bank').map(t=>[t.externalId,t]));
    for(const entry of x.entries){
     const prior=byId.get(entry.id);
     if(prior){
      if(prior.date!==entry.date||prior.amountCents!==entry.cents)throw Error('Une opération bancaire a changé. Rien n’a été modifié.');
      if(entry.metadata!==undefined)await this.storeMetadata(d,prior.id,entry.metadata);
      continue;
     }
     if(known.some(t=>t.source!=='bank'&&t.date===entry.date&&t.amountCents===entry.cents))throw Error('Dépense manuelle potentiellement identique : vérifier avant import.');
     let t:Transaction={id:'eb:'+x.key+':'+entry.id,accountId:id,date:entry.date,label:entry.label,amountCents:entry.cents,status:'booked',source:'bank',externalId:entry.id,pocketAssignments:[]};
     const edit=pendingEditForBooked(d.bankPending?.[id],this.pendingReference(d,t),entry.cents,x.to+'T23:59:59Z');
     t=this.pendingPosting(d,t,edit,true);
     await this.insertTransaction(t);await this.io.runAsync('INSERT INTO mb_history_only(transaction_id) VALUES(?)',[t.id]);
     d.bankHistoryOnlyIds=[...(d.bankHistoryOnlyIds??[]),t.id];
     if(entry.metadata!==undefined)await this.storeMetadata(d,t.id,entry.metadata);
     if(await this.placeBankPosting(d,t,edit,x.to,true))count++;
     // Historical imports never consume pockets. If this posting enters the
     // live statement later, the same reference may carry its deferred intent.
     if(entry.date<existing.openingDate)this.consumePendingEdit(d,t);
    }
    // A custom history request has no authority over the current pending
    // snapshot. A current-reading fallback explicitly carries its pending
    // result, including unavailable: preserve rows/edits but suspend effects.
    await this.persistPending(id,d,mode==='current-fallback'?x.pendingRead:undefined);
    // Neither import changes the balance, its timestamp, opening or live watermark.
   });return count;
 }
 async importStatement(x:Statement){
   checkStatement(x);const id='eb:'+x.key;let count=0;
   await this.io.withTransactionAsync(async()=>{
    const d=await this.loadAll(), existing=d.accounts.find(a=>a.id===id);
    if((await this.io.getAllAsync('SELECT account_id FROM mb_removed_accounts WHERE account_id=?',[id])).length)throw Error('Compte supprimé dans Alfred : réactive-le explicitement avant import.');
    const watermark=(await this.io.getAllAsync<{since_day:string;latest_day:string}>('SELECT since_day,latest_day FROM mb_watermark WHERE account_id=?',[id]))[0];
    if(existing && (!watermark||watermark.latest_day>x.asOf||x.from>watermark.latest_day||existing.archivedAt))throw Error('Compte archivé ou relevé sans continuité. Ancien solde conservé.');
    const known=[...d.transactions,...(d.bankInternalMovements??[])].filter(t=>t.accountId===id),priorReference=d.bankBalanceReferences?.[id],available=x.balanceKind==='available'||x.balanceKind==='instant'||x.balanceKind==='other'||((x.reconcileVersion===1||x.reconcileVersion===2||x.reconcileVersion===3)&&x.balanceKind==='booked');
    if(existing&&(priorReference?.balanceType==='OTHR')!==(x.balanceKind==='other'))throw Error('Nature du solde différente. Dernier état conservé.');
    if(priorReference&&(!available||(priorReference.balanceType==='XPCD')!==(x.balanceType==='XPCD')))throw Error('Le solde disponible n’est plus fourni. Dernier état conservé.');
    if(available){
      if(known.some(t=>t.source!=='bank')||d.transfers.some(t=>t.fromAccountId===id||t.toAccountId===id))throw Error('Des écritures manuelles existent sur ce compte synchronisé. Vérifie-les avant de changer son mode de solde.');
      if(priorReference){const next=Date.parse(x.observedAt!),old=Date.parse(priorReference.observedAt);if(x.asOf<priorReference.asOf||next<old||(next===old&&(x.balance!==priorReference.amountCents||x.balanceType!==priorReference.balanceType||x.asOf!==priorReference.asOf)))throw Error('Instantané bancaire périmé ou contradictoire. Dernier solde conservé.');}
    }
    let reconciliation:ReconcileState|undefined;
    if(x.reconcileVersion===1||x.reconcileVersion===2||x.reconcileVersion===3){
      const plan=planBankReconciliation(validateObservations(x.observations,x.from,x.asOf),known,d.bankReconciliation?.[id]??{institution:x.institution,accountName:x.accountName,slots:[]},x.from,x.asOf,false,()=>newId('recon'),!!x.observationGap);
      reconciliation=plan.state;
      const unavailable=x.observationGap?.withheld??0,unresolved=plan.pending+plan.missingKnown+unavailable;
      x={...x,entries:plan.rows,...(unresolved?{referenceGap:{missing:plan.pending,ambiguous:plan.missingKnown+unavailable,withheld:unresolved}}:{})};
    }
    // A verified provider booked snapshot is also independent from an incomplete transaction list.
    if(x.referenceGap&&!available)throw Error('Historique incomplet : le solde comptabilisé ne peut pas être rapproché. Dernier état conservé.');
    const next=new Set(x.entries.map(t=>t.id)), knownByReference=new Map(known.map(t=>[t.externalId,t]));
    if(!x.referenceGap&&known.some(t=>t.source==='bank'&&t.date>=x.from&&t.date<=x.asOf&&!next.has(t.externalId||'')))throw Error('Une opération connue manque au relevé. Rien n’a été modifié.');
    if(!existing){
      // Available balance is not a booked opening. The initial booked balance is unknown.
      const opening=available?0:x.entries.reduce((n,t)=>assertCents(n-t.cents),x.balance);
      const account={id,name:x.accountName,type:x.accountKind==='savings'?'bank_savings' as const:'checking' as const,currency:'EUR',institution:x.institution,openingBalanceCents:opening,openingDate:x.from,savingsRules:[],...(x.balanceKind==='other'?{excludedFromBudget:true}:{})};
      await this.insertAccount(account);d.accounts.push(account);
    }else if(x.accountKind==='savings'&&existing.type!=='bank_savings'&&existing.type!=='regulated_savings'){
      // Authoritative type from the consent. Only change the type, never rewrite
      // account IDs, balance, transactions, savings rules, or prior links.
      await this.io.runAsync("UPDATE accounts SET type='bank_savings' WHERE id=?",[id]);
      existing.type='bank_savings';
    }
    if(reconciliation){await this.persistReconcile(id,reconciliation);d.bankReconciliation={...d.bankReconciliation,[id]:reconciliation};}
    for(const entry of x.entries){
      const prior=knownByReference.get(entry.id);
      if(prior){if(prior.date!==entry.date||prior.amountCents!==entry.cents)throw Error('Une opération bancaire a changé. Rien n’a été modifié.');
        if(x.metadataVersion===1&&entry.metadata!==undefined)await this.storeMetadata(d,prior.id,entry.metadata);
        if(d.bankHistoryOnlyIds?.includes(prior.id)){
          const historical=!!existing&&prior.date<existing.openingDate;
          const pocket=prior.amountCents<0&&!historical?resolveEnvelope(d.pockets,id,prior.label,'','auto',prior.date).id:null;
          const edit=pendingEditForBooked(d.bankPending?.[id],this.pendingReference(d,prior),entry.cents,x.observedAt??x.asOf+'T23:59:59Z');
          const inferred={...prior,pocketAssignments:pocket?[{pocketId:pocket,amountCents:-prior.amountCents,...(d.pockets.some(p=>p.id===pocket&&p.budgetFrequency==='goal')?{goalTransfer:true}:{})}]:[]};
          const t=this.pendingPosting(d,inferred,edit,historical);
          await this.writeClassification(d,prior,t,edit?.classification?.budgetRule);
          if(t.forecastOccurrenceId!==prior.forecastOccurrenceId)await this.setExpenseLink(prior.id,prior.forecastOccurrenceId??null,t.forecastOccurrenceId??null);
          d.transactions=d.transactions.map(v=>v.id===t.id?t:v);
          if(d.bankInternalMovements)d.bankInternalMovements=d.bankInternalMovements.map(v=>v.id===t.id?t:v);
          await this.io.runAsync('DELETE FROM mb_history_only WHERE transaction_id=?',[prior.id]);
          d.bankHistoryOnlyIds=d.bankHistoryOnlyIds.filter(v=>v!==prior.id);
          if(edit?.decision||edit?.filterRuleId){
           // The user may change the provisional exclusion after a historical
           // read. Promote that latest decision, not the older historical mark.
           await this.io.runAsync('DELETE FROM mb_pocket_movements WHERE transaction_id=?',[t.id]);
           await this.io.runAsync('DELETE FROM mb_custom_movement_marks WHERE transaction_id=?',[t.id]);
           d.transactions=d.transactions.filter(v=>v.id!==t.id);
           d.bankInternalMovements=(d.bankInternalMovements??[]).filter(v=>v.id!==t.id);
           await this.placeBankPosting(d,t,edit,x.asOf,historical);
          }else if(d.transactions.some(v=>v.id===t.id))await this.applyPostingCycle(d,t,edit,x.asOf,historical);
          this.consumePendingEdit(d,prior);
        }
        continue;}
      if(known.some(t=>t.source!=='bank' && t.date===entry.date && t.amountCents===entry.cents))throw Error('Dépense manuelle potentiellement identique : vérifier avant import.');
      const historical=!!existing&&entry.date<existing.openingDate;
      const pocket=entry.cents<0&&!historical?resolveEnvelope(d.pockets,id,entry.label,'','auto',entry.date).id:null;
      let t:Transaction={id:'eb:'+x.key+':'+entry.id,accountId:id,date:entry.date,label:entry.label,amountCents:entry.cents,status:'booked',source:'bank',externalId:entry.id,pocketAssignments:pocket?[{pocketId:pocket,amountCents:-entry.cents,...(d.pockets.some(p=>p.id===pocket&&p.budgetFrequency==='goal')?{goalTransfer:true}:{})}]:[]};
      const edit=pendingEditForBooked(d.bankPending?.[id],this.pendingReference(d,t),entry.cents,x.observedAt??x.asOf+'T23:59:59Z');
      t=this.pendingPosting(d,t,edit,historical);
      await this.insertTransaction(t);
      if(x.metadataVersion===1&&entry.metadata!==undefined)await this.storeMetadata(d,t.id,entry.metadata);
      if(await this.placeBankPosting(d,t,edit,x.asOf,historical))count++;
      this.consumePendingEdit(d,t);
    }
    if(available){d.bankBalanceReferences={...d.bankBalanceReferences,[id]:{amountCents:x.balance,asOf:x.asOf,observedAt:x.observedAt!,balanceType:x.balanceType as 'ITAV'|'CLAV'|'ITBD'|'CLBD'|'XPCD'|'OTHR',...(x.balanceKind==='other'?{referenceDateKnown:x.referenceDateKnown}:{})}};reservationView(d,id,x.asOf);await this.io.runAsync('INSERT INTO mb_available_balance(account_id,amount_cents,as_of,observed_at,balance_type,reference_date_known) VALUES(?,?,?,?,?,?) ON CONFLICT(account_id) DO UPDATE SET amount_cents=excluded.amount_cents,as_of=excluded.as_of,observed_at=excluded.observed_at,balance_type=excluded.balance_type,reference_date_known=excluded.reference_date_known',[id,x.balance,x.asOf,x.observedAt!,x.balanceType!,x.balanceKind==='other'?(x.referenceDateKnown?1:0):null]);}
    else if(reservationView(d,id,x.asOf).real!==x.balance)throw Error('Les opérations n’expliquent pas le solde de la banque. Dernier relevé conservé.');
    await this.persistPending(id,d,x.pendingRead);
    if(x.referenceGap){
      const g=x.referenceGap;
      await this.io.runAsync('INSERT INTO mb_reference_gap(account_id,from_day,to_day,missing,ambiguous,withheld,observation_gap) VALUES(?,?,?,?,?,?,?) ON CONFLICT(account_id) DO UPDATE SET from_day=MIN(mb_reference_gap.from_day,excluded.from_day),to_day=MAX(mb_reference_gap.to_day,excluded.to_day),missing=excluded.missing,ambiguous=excluded.ambiguous,withheld=excluded.withheld,observation_gap=excluded.observation_gap',[id,x.from,x.asOf,g.missing,g.ambiguous,g.withheld,x.observationGap?JSON.stringify(x.observationGap):null]);
      // Preserve the last reconciled watermark. On first import, keep the full starting window.
      if(!watermark)await this.io.runAsync('INSERT INTO mb_watermark(account_id,since_day,latest_day) VALUES(?,?,?)',[id,x.from,x.from]);
      return;
    }
    await this.io.runAsync('DELETE FROM mb_reference_gap WHERE account_id=? AND from_day>=? AND to_day<=?',[id,x.from,x.asOf]);
    await this.io.runAsync('INSERT INTO mb_watermark(account_id,since_day,latest_day) VALUES(?,?,?) ON CONFLICT(account_id) DO UPDATE SET since_day=MIN(mb_watermark.since_day,excluded.since_day),latest_day=excluded.latest_day',[id,x.from,x.asOf]);
   });return count;
 }
}
const liveBoot=new DatabaseBoot(async()=>{
 const SQLite=await import('expo-sqlite');
 // Same on-disk database, a new *native connection*, never a new file.
 return SQLite.openDatabaseAsync('alfred-jalon1.db',{useNewConnection:true});
},async db=>{
 const r=new LiveRepository(db as unknown as SqliteDb);
 await r.enableLive();
 // Verify the live schema/read path before sharing a repository with the UI.
 await r.loadAll();await r.getPreferencesJson();return r;
});
export const openLiveRepository=()=>withLocalExecutionLease(()=>liveBoot.get());
/** Recovery only for an invalid native connection after the awaited call
 * has settled. No transaction/mutation is replayed here. */
export const recoverLiveRepository=(repo:LiveRepository)=>withLocalExecutionLease(()=>liveBoot.recover(repo));
export const discardLiveRepository=(repo:LiveRepository)=>liveBoot.discardInvalid(repo);
