import type {
  Account, Pocket, PocketAllocation, RecurringForecast, Transaction, Transfer,
} from '../domain/types.ts';
import { validateAccount, validateTransaction, validateTransfer } from '../domain/types.ts';
import type { ForecastInput } from '../domain/forecast.ts';

/**
 * Couche données (jalon 2) : les écrans ne connaissent que cette
 * abstraction. Deux adaptateurs :
 * - SQLite (expo-sqlite) sur l'appareil, source de vérité local-first ;
 * - mémoire, pour les tests Node et le repli (web, erreur d'ouverture).
 * Le domaine reste pur : aucun import UI/DB dans src/domain.
 */

export interface AlfredData {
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
  return {
    accounts: data.accounts,
    transactions: data.transactions,
    transfers: data.transfers,
    recurring: data.recurring,
  };
}

export interface AlfredRepository {
  /** Charge tout le jeu de données local (volume personnel : petit). */
  loadAll(): Promise<AlfredData>;
  /** Insère le seed si la base est vide. Retourne true si seed appliqué. */
  seedIfEmpty(seed: AlfredData): Promise<boolean>;
  addAccount(account: Account): Promise<void>;
  addPocket(pocket: Pocket): Promise<void>;
  addAllocation(allocation: PocketAllocation): Promise<void>;
  addTransaction(tx: Transaction): Promise<void>;
  addTransfer(transfer: Transfer): Promise<void>;
  addRecurring(forecast: RecurringForecast): Promise<void>;
}

export function validatePocket(pocket: Pocket): Pocket {
  if (!pocket.id) throw new Error('Pochette sans identifiant.');
  if (!pocket.name.trim()) throw new Error('Pochette sans nom.');
  if (!pocket.color) throw new Error('Pochette sans couleur.');
  return pocket;
}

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
  return data;
}

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Adaptateur mémoire : tests Node, repli si SQLite indisponible. */
export class MemoryAlfredRepository implements AlfredRepository {
  private data: AlfredData;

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

  private add<T extends { id: string }>(list: T[], item: T, what: string): void {
    if (list.some((x) => x.id === item.id)) throw new Error(`${what} en double : ${item.id}`);
    list.push(clone(item));
    validateAlfredData(this.data);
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
    this.add(this.data.recurring, forecast, 'Prévision');
  }
}

let counter = 0;
/** Identifiant local unique, sans dépendance native. */
export function newId(prefix: string): string {
  counter += 1;
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${counter}-${rand}`;
}
