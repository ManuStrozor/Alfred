import {withoutRhythmSource} from './rhythmScopePreference.ts';
import type {
  Account, Pocket, PocketAllocation, RecurringForecast, Transaction, Transfer,
} from '../domain/types.ts';
import {
  validateAccount, validatePocket, validatePocketAllocation,
  validateRecurringForecast, validateTransaction, validateTransfer,
} from '../domain/types.ts';
import type { Metadata, CustomMovementRule } from './customMovementRules.ts';
import type { BankMovementRule } from './bankMovements.ts';
import type { ForecastInput } from '../domain/forecast.ts';

/**
 * Couche données (jalon 2) : les écrans ne connaissent que cette
 * abstraction. Deux adaptateurs :
 * - SQLite (expo-sqlite) sur l'appareil, source de vérité local-first ;
 * - mémoire, pour les tests Node et le repli (web, erreur d'ouverture).
 * Le domaine reste pur : aucun import UI/DB dans src/domain.
 */

import { validateSalary, checkReceiver, checkRemoval, type Salary, type Removable } from './budgetTools.ts';
import { retimeAnnual,fundNewAnnual } from './provisions.ts';
import { dueOpenings, type CalendarOpening } from './calendarPeriods.ts';
import { planMonthly } from './monthly.ts';
import type { MonthlyRenewal } from './monthly.ts';

import type {ReconcileState,ObservationGap} from './bankReconcile.ts';
export type BankBalanceReference={amountCents:number;asOf:string;observedAt:string;balanceType:'ITAV'|'CLAV'|'ITBD'|'CLBD'|'XPCD'|'OTHR';referenceDateKnown?:boolean};
export interface AlfredData {
  /** Provisional snapshots stay outside persisted transactions; derived budget reads use budgetTransactions. */
  pendingMatchers?:import('./operationMatching.ts').OperationMatcher[];
  bankPending?:Record<string,import('./bankPending.ts').PendingSnapshot>;
  bankBalanceReferences?:Record<string,BankBalanceReference>;
  bankReconciliation?:Record<string,ReconcileState>;
  bankReferenceGaps?:Record<string,{from:string;to:string;missing:number;ambiguous:number;withheld:number;observationGap?:ObservationGap}>;
  /** Confirmed internal bank movements kept for continuity and actual balance only. */
  bankInternalMovements?:Transaction[];
  /** Rows from a custom date read, not yet reconciled against a live balance. */
  bankHistoryOnlyIds?:string[];
  bankMovementRules?:BankMovementRule[];
  bankMovementIncludedIds?:string[];
  bankMetadata?:Record<string,Metadata>;
  customMovementRules?:CustomMovementRule[];
  salary?: Salary;
  calendarOpenings?: CalendarOpening[];
  renewals?: MonthlyRenewal[];
  accounts: Account[];
  pockets: Pocket[];
  allocations: PocketAllocation[];
  transactions: Transaction[];
  transfers: Transfer[];
  recurring: RecurringForecast[];
}

export const emptyData = (): AlfredData => ({
  accounts: [], pockets: [], allocations: [],
  transactions: [], transfers: [], recurring: [],
});

export function toForecastInput(data: AlfredData): ForecastInput {
  const history=new Set(data.bankHistoryOnlyIds??[]);
  return {
    accounts: data.accounts,
    // Internal pocket movements still move actual account money, but never satisfy forecasts.
    transactions: [...data.transactions,...(data.bankInternalMovements??[]).map(t=>({...t,pocketAssignments:[],forecastOccurrenceId:undefined,payConfirmed:false}))].filter(t=>!history.has(t.id)),
    transfers: data.transfers,
    recurring: data.recurring,
  };
}

export interface AlfredRepository {
  refreshCalendar(day:string):Promise<void>;
  setSalary(s:Salary):Promise<void>;
  saveSalaryConfiguration(s:Salary,json:string):Promise<void>;
  removeCreated(kind:Removable,account:string,id:string):Promise<void>;
  confirmSalaryPeriod(account:string,day:string,month:string,until?:string):Promise<void>;
  saveSalaryAssociation(event:MonthlyRenewal|null,json:string):Promise<void>;
  /** Charge tout le jeu de données local (volume personnel : petit). */
  loadAll(): Promise<AlfredData>;
  /** Insère le seed si la base est vide. Retourne true si seed appliqué. */
  seedIfEmpty(seed: AlfredData): Promise<boolean>;
  confirmMonthly(accountId:string, day:string, month:string):Promise<void>;
  cancelMonthly(accountId:string, month:string):Promise<void>;
  addAccount(account: Account): Promise<void>;
  updateAccount(account: Account): Promise<void>;
  /** Préférences d'interface locales (JSON), null si jamais réglées. */
  getPreferencesJson(): Promise<string | null>;
  setPreferencesJson(json: string): Promise<void>;
  addPocket(pocket: Pocket): Promise<void>;
  updatePocket(pocket: Pocket): Promise<void>;
  /** En-tête et budget de la pochette : une seule sauvegarde. */
  saveEnvelope(pocket:Pocket, isNew:boolean, adjustment?:PocketAllocation, editDay?:string, preferencesJson?:string):Promise<void>;
  addAllocation(allocation: PocketAllocation): Promise<void>;
  updateAllocation(allocation: PocketAllocation): Promise<void>;
  deleteAllocation(id: string): Promise<void>;
  addTransaction(tx: Transaction): Promise<void>;
  updateTransaction(tx: Transaction): Promise<void>;
  setExpenseLink(id:string, expected:string|null, next:string|null):Promise<void>;
  deleteTransaction(id: string): Promise<void>;
  addTransfer(transfer: Transfer): Promise<void>;
  updateTransfer(transfer: Transfer): Promise<void>;
  deleteTransfer(id: string): Promise<void>;
  addRecurring(forecast: RecurringForecast): Promise<void>;
  updateRecurring(forecast: RecurringForecast): Promise<void>;
  deleteRecurring(id: string): Promise<void>;
}

export { validatePocket };

export function validateAlfredData(data: AlfredData): AlfredData {
  const accountIds = new Set<string>();
  for (const account of data.accounts) {
    validateAccount(account);
    if (accountIds.has(account.id)) throw new Error(`Compte en double : ${account.id}`);
    accountIds.add(account.id);
  }
  const pocketIds = new Set<string>();
  for (const pocket of data.pockets) {
    validatePocket(pocket);
    if (pocketIds.has(pocket.id)) throw new Error(`Pochette en double : ${pocket.id}`);
    pocketIds.add(pocket.id);
    if (pocket.accountId && !accountIds.has(pocket.accountId)) {
      throw new Error(`Pochette ${pocket.id} : compte inconnu ${pocket.accountId}`);
    }
  }
  for (const tx of data.transactions) {
    validateTransaction(tx);
    if (!accountIds.has(tx.accountId)) {
      throw new Error(`Transaction ${tx.id} : compte inconnu ${tx.accountId}`);
    }
    for (const a of tx.pocketAssignments) {
      if (!pocketIds.has(a.pocketId)) {
        throw new Error(`Transaction ${tx.id} : pochette inconnue ${a.pocketId}`);
      }
    }
  }
  for (const tr of data.transfers) {
    validateTransfer(tr);
    if (!accountIds.has(tr.fromAccountId) || !accountIds.has(tr.toAccountId)) {
      throw new Error(`Transfert ${tr.id} : compte inconnu.`);
    }
  }
  for (const al of data.allocations) {
    validatePocketAllocation(al);
    if (!pocketIds.has(al.pocketId)) {
      throw new Error(`Allocation ${al.id} : pochette inconnue ${al.pocketId}`);
    }
  }
  for (const f of data.recurring) {
    validateRecurringForecast(f);
    const ids = f.kind === 'transfer'
      ? [f.fromAccountId, f.toAccountId]
      : [f.accountId];
    for (const id of ids) {
      if (!id || !accountIds.has(id)) {
        throw new Error(`Prévision ${f.id} : compte inconnu ${id}`);
      }
    }
    if (f.pocketId && !pocketIds.has(f.pocketId)) {
      throw new Error(`Prévision ${f.id} : pochette inconnue ${f.pocketId}`);
    }
  }
  // Déduplication bancaire : external_id unique par compte (audit §3.9).
  const external = new Set<string>();
  for (const tx of data.transactions) {
    if (!tx.externalId) continue;
    const key = `${tx.accountId} ${tx.externalId}`;
    if (external.has(key)) {
      throw new Error(`Transaction bancaire en double (external_id ${tx.externalId}).`);
    }
    external.add(key);
  }
  if(data.salary)validateSalary(data,data.salary);
  return data;
}

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Adaptateur mémoire : tests Node, repli si SQLite indisponible. */
export class MemoryAlfredRepository implements AlfredRepository {
  private data: AlfredData;
  private preferencesJson: string | null = null;

  constructor(initial: AlfredData = emptyData()) {
    this.data = clone(validateAlfredData(initial));
  }

  async loadAll(): Promise<AlfredData> {
    return clone(this.data);
  }

  async seedIfEmpty(seed: AlfredData): Promise<boolean> {
    if (this.data.accounts.length > 0 || this.data.pockets.length > 0) return false;
    this.data = clone(validateAlfredData(seed));
    return true;
  }

  async refreshCalendar(day:string){ this.mutate(()=>{const add=dueOpenings(this.data,day);if(add.length)(this.data.calendarOpenings??=[]).push(...add)}); }
  async setSalary(s:Salary){ this.mutate(()=>{validateSalary(this.data,s);this.data.salary={...s}}); }
  async saveSalaryConfiguration(s:Salary,json:string){await this.setSalary(s);this.preferencesJson=json;}
  async confirmSalaryPeriod(account:string,day:string,month:string,until?:string){checkReceiver(this.data,account);this.mutate(()=>{const e=planMonthly(this.data,account,day,month,until);if(e)this.data.renewals=[...(this.data.renewals??[]).filter(x=>x.month!==e.month||x.accountId!==e.accountId),e]});}
  async saveSalaryAssociation(event:MonthlyRenewal|null,json:string){this.mutate(()=>{if(event)this.data.renewals=[...(this.data.renewals??[]).filter(x=>x.month!==event.month||x.accountId!==event.accountId),event]});this.preferencesJson=json;}
  async removeCreated(kind:Removable,account:string,id:string) {
    this.mutate(()=>{
      const d=this.data;checkRemoval(d,kind,account,id);
      if(kind==='expense')d.transactions=d.transactions.filter(t=>t.id!==id);
      else if(kind==='plan')d.recurring=d.recurring.filter(f=>f.id!==id);
      else if(kind==='pocket'){
        for(const t of d.transactions)t.pocketAssignments=t.pocketAssignments.filter(x=>x.pocketId!==id);
        d.calendarOpenings=(d.calendarOpenings??[]).filter(e=>e.pocketId!==id);
        d.allocations=d.allocations.filter(x=>x.pocketId!==id);
        for(const f of d.recurring)if(f.pocketId===id)delete f.pocketId;
        d.pockets=d.pockets.filter(p=>p.id!==id);
      }else{
        d.renewals=(d.renewals??[]).filter(e=>e.accountId!==id);
        if(d.salary?.accountId===id)delete d.salary;
        d.accounts=d.accounts.filter(a=>a.id!==id);
      }
    });
    if(kind==='pocket'||kind==='account'){const next=withoutRhythmSource(this.preferencesJson,kind,id);if(next!==undefined)this.preferencesJson=next;}
  }
  private mutate(fn: () => void): void {
    const before = clone(this.data);
    try {
      fn();
      validateAlfredData(this.data);
    } catch (e) {
      this.data = before; // jamais d'état partiel après une écriture refusée
      throw e;
    }
  }

  private add<T extends { id: string }>(list: T[], item: T, what: string): void {
    if (list.some((x) => x.id === item.id)) throw new Error(`${what} en double : ${item.id}`);
    this.mutate(() => { list.push(clone(item)); });
  }

  private update<T extends { id: string }>(list: T[], item: T, what: string): void {
    const index = list.findIndex((x) => x.id === item.id);
    if (index < 0) throw new Error(`${what} introuvable : ${item.id}`);
    this.mutate(() => { list[index] = clone(item); });
  }

  private remove<T extends { id: string }>(list: T[], id: string, what: string): void {
    const index = list.findIndex((x) => x.id === id);
    if (index < 0) throw new Error(`${what} introuvable : ${id}`);
    this.mutate(() => { list.splice(index, 1); });
  }

  async confirmMonthly(accountId:string, day:string, month:string) {
    this.mutate(()=>{const e=planMonthly(this.data,accountId,day,month); if(e)this.data.renewals=[...(this.data.renewals??[]).filter(x=>x.month!==e.month||x.accountId!==e.accountId),e];});
  }
  async cancelMonthly(accountId:string, month:string) {
    this.mutate(()=>{const rows=this.data.renewals??[];
      if(rows.some(e=>e.accountId===accountId && e.month>month))throw Error('Seule la dernière paie peut être annulée.');
      this.data.renewals=rows.filter(e=>e.accountId!==accountId || e.month!==month);
    });
  }
  async addAccount(account: Account): Promise<void> {
    validateAccount(account);
    this.add(this.data.accounts, account, 'Compte');
  }

  async addPocket(pocket: Pocket): Promise<void> {
    validatePocket(pocket);
    this.add(this.data.pockets, pocket, 'Pochette');
  }

  async addAllocation(allocation: PocketAllocation): Promise<void> {
    if (!this.data.pockets.some((p) => p.id === allocation.pocketId)) {
      throw new Error(`Allocation : pochette inconnue ${allocation.pocketId}`);
    }
    this.add(this.data.allocations, allocation, 'Allocation');
  }

  async addTransaction(tx: Transaction): Promise<void> {
    validateTransaction(tx);
    if (!this.data.accounts.some((a) => a.id === tx.accountId)) {
      throw new Error(`Transaction : compte inconnu ${tx.accountId}`);
    }
    this.add(this.data.transactions, tx, 'Transaction');
  }

  async addTransfer(transfer: Transfer): Promise<void> {
    validateTransfer(transfer);
    this.add(this.data.transfers, transfer, 'Transfert');
  }

  async addRecurring(forecast: RecurringForecast): Promise<void> {
    validateRecurringForecast(forecast);
    this.add(this.data.recurring, forecast, 'Prévision');
  }

  async updateAccount(account: Account): Promise<void> {
    validateAccount(account);
    this.update(this.data.accounts, account, 'Compte');
  }

  async getPreferencesJson(): Promise<string | null> {
    return this.preferencesJson;
  }

  async setPreferencesJson(json: string): Promise<void> {
    this.preferencesJson = json;
  }

  async updatePocket(pocket: Pocket): Promise<void> {
    validatePocket(pocket);
    this.update(this.data.pockets, pocket, 'Pochette');
  }

  async saveEnvelope(p:Pocket,isNew:boolean,adjustment?:PocketAllocation,editDay?:string,preferencesJson?:string) {
    this.mutate(()=>{
      validatePocket(p);
      const ix=this.data.pockets.findIndex(x=>x.id===p.id);
      if (isNew ? ix!==-1 : ix===-1) throw Error('Cette pochette a changé.');
      if(!isNew&&editDay){for(const e of retimeAnnual(this.data,this.data.pockets[ix]!,p,editDay))this.data.renewals=this.data.renewals!.map(x=>x.accountId===e.accountId&&x.month===e.month?e:x);}
      if(isNew){this.data.pockets.push(clone(p));if(editDay){const e=fundNewAnnual(this.data,p,editDay);if(e)this.data.renewals=this.data.renewals!.map(x=>x.accountId===e.accountId&&x.month===e.month?e:x);}} else this.data.pockets[ix]=clone(p);
      if(adjustment){validatePocketAllocation(adjustment);this.data.allocations.push(clone(adjustment));}
    });
    if(preferencesJson!==undefined)this.preferencesJson=preferencesJson;
  }
  async updateAllocation(allocation: PocketAllocation): Promise<void> {
    validatePocketAllocation(allocation);
    this.update(this.data.allocations, allocation, 'Allocation');
  }

  async deleteAllocation(id: string): Promise<void> {
    this.remove(this.data.allocations, id, 'Allocation');
  }

  async setExpenseLink(id:string,expected:string|null,next:string|null) {
    const tx=this.data.transactions.find(t=>t.id===id);
    if(!tx || (tx.forecastOccurrenceId??null)!==expected ||
      (next && this.data.transactions.some(t=>t.id!==id && t.forecastOccurrenceId===next))) throw Error('Ce rapprochement a changé.');
    this.update(this.data.transactions,{...tx,forecastOccurrenceId:next??undefined},'Dépense');
  }
  async updateTransaction(tx: Transaction): Promise<void> {
    validateTransaction(tx);
    this.update(this.data.transactions, tx, 'Transaction');
  }

  async deleteTransaction(id: string): Promise<void> {
    this.remove(this.data.transactions, id, 'Transaction');
  }

  async updateTransfer(transfer: Transfer): Promise<void> {
    validateTransfer(transfer);
    this.update(this.data.transfers, transfer, 'Transfert');
  }

  async deleteTransfer(id: string): Promise<void> {
    this.remove(this.data.transfers, id, 'Transfert');
  }

  async updateRecurring(forecast: RecurringForecast): Promise<void> {
    validateRecurringForecast(forecast);
    this.update(this.data.recurring, forecast, 'Prévision');
  }

  async deleteRecurring(id: string): Promise<void> {
    this.remove(this.data.recurring, id, 'Prévision');
  }
}

let counter = 0;
/** Identifiant local unique, sans dépendance native. */
export function newId(prefix: string): string {
  counter += 1;
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${counter}-${rand}`;
}
