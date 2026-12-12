import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';

import type { CivilDate } from '../domain/dates';
import type { PayPeriodResolution } from '../domain/period';
import { resolvePayPeriod, derivePayEvents, expectedPayEvent, DEFAULT_PAY_CONFIG } from '../domain/period';
import type { BudgetPeriod } from '../domain/budget';
import { ACCOUNT_TEMPLATES } from '../domain/templates';
import type {
  Account, Pocket, RecurringForecast, Transaction, Transfer,
} from '../domain/types';
import { eurosToCents } from '../domain/money';
import type { AlfredData, AlfredRepository } from './repositories';
import { MemoryAlfredRepository, emptyData, newId, toForecastInput } from './repositories';
import { buildDemoSeed } from './seed';
import { openSqliteRepository } from './sqliteRepository';

/**
 * État applicatif : une seule source (le repository), rechargée après
 * chaque écriture. SQLite sur l'appareil ; si l'ouverture échoue
 * (web, environnement sans module natif), repli mémoire avec le même
 * seed — l'erreur est exposée, pas cachée.
 */

export function todayCivil(now = new Date()): CivilDate {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface AlfredStore {
  loading: boolean;
  error: string | null;
  /** true si SQLite est actif ; false = repli mémoire (données non persistées). */
  persistent: boolean;
  data: AlfredData;
  today: CivilDate;
  period: BudgetPeriod;
  /** Période paie-à-paie résolue (mois affiché, statut de paie, aperçu). */
  payPeriod: PayPeriodResolution;
  mainAccount: Account | undefined;
  refresh: () => Promise<void>;
  addTransaction: (input: {
    label: string; amountEuros: number; kind: 'expense' | 'income';
    accountId: string; pocketId?: string; date?: CivilDate;
  }) => Promise<void>;
  addAccountFromTemplate: (templateId: string, name?: string, openingEuros?: number) => Promise<Account>;
  addPocket: (name: string, color: string) => Promise<Pocket>;
  updateTransaction: (tx: Transaction) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  addRecurring: (forecast: Omit<RecurringForecast, 'id'>) => Promise<RecurringForecast>;
  updateRecurring: (forecast: RecurringForecast) => Promise<void>;
  deleteRecurring: (id: string) => Promise<void>;
  addTransfer: (input: {
    label: string; amountEuros: number;
    fromAccountId: string; toAccountId: string; date?: CivilDate;
  }) => Promise<Transfer>;
  deleteTransfer: (id: string) => Promise<void>;
  addAllocation: (pocketId: string, amountEuros: number) => Promise<void>;
  deleteAllocation: (id: string) => Promise<void>;
}

const Ctx = createContext<AlfredStore | null>(null);

export function useAlfred(): AlfredStore {
  const store = useContext(Ctx);
  if (!store) throw new Error('useAlfred hors AlfredProvider');
  return store;
}

export function AlfredProvider(props: { children: React.ReactNode }) {
  const repoRef = useRef<AlfredRepository | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [persistent, setPersistent] = useState(false);
  const [data, setData] = useState<AlfredData>(emptyData());
  const today = useMemo(() => todayCivil(), []);

  const refresh = useCallback(async () => {
    if (!repoRef.current) return;
    setData(await repoRef.current.loadAll());
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let repo: AlfredRepository;
      try {
        repo = await openSqliteRepository();
        if (!cancelled) setPersistent(true);
      } catch (e) {
        repo = new MemoryAlfredRepository();
        if (!cancelled) {
          setPersistent(false);
          setError(`SQLite indisponible, données en mémoire seulement : ${String(e)}`);
        }
      }
      repoRef.current = repo;
      await repo.seedIfEmpty(buildDemoSeed(today));
      if (!cancelled) {
        setData(await repo.loadAll());
        setLoading(false);
      }
    })().catch((e) => {
      if (!cancelled) {
        setError(String(e));
        setLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [today]);

  const addTransaction = useCallback<AlfredStore['addTransaction']>(async (input) => {
    const repo = repoRef.current;
    if (!repo) throw new Error('Base pas encore prête.');
    const cents = eurosToCents(Math.abs(input.amountEuros));
    if (cents === 0) throw new Error('Montant nul.');
    if (!input.label.trim()) throw new Error('Libellé manquant.');
    const tx: Transaction = {
      id: newId('tx'),
      accountId: input.accountId,
      date: input.date ?? today,
      amountCents: input.kind === 'expense' ? -cents : cents,
      label: input.label.trim(),
      source: 'manual',
      status: 'booked',
      pocketAssignments: input.pocketId
        ? [{ pocketId: input.pocketId, amountCents: cents }]
        : [],
    };
    await repo.addTransaction(tx);
    await refresh();
  }, [refresh, today]);

  const addAccountFromTemplate = useCallback<AlfredStore['addAccountFromTemplate']>(
    async (templateId, name, openingEuros) => {
      const repo = repoRef.current;
      if (!repo) throw new Error('Base pas encore prête.');
      const template = ACCOUNT_TEMPLATES.find((t) => t.id === templateId);
      if (!template) throw new Error(`Modèle inconnu : ${templateId}`);
      const account = template.build(newId('acc'), today, name?.trim() || undefined);
      if (openingEuros !== undefined) account.openingBalanceCents = eurosToCents(openingEuros);
      await repo.addAccount(account);
      await refresh();
      return account;
    }, [refresh, today],
  );

  const addPocket = useCallback<AlfredStore['addPocket']>(async (name, color) => {
    const repo = repoRef.current;
    if (!repo) throw new Error('Base pas encore prête.');
    const pocket: Pocket = { id: newId('pocket'), name: name.trim(), color };
    await repo.addPocket(pocket);
    await refresh();
    return pocket;
  }, [refresh]);

  const mutate = useCallback(async (fn: (repo: AlfredRepository) => Promise<void>) => {
    const repo = repoRef.current;
    if (!repo) throw new Error('Base pas encore prête.');
    await fn(repo);
    await refresh();
  }, [refresh]);

  const updateTransaction = useCallback<AlfredStore['updateTransaction']>(
    (tx) => mutate((repo) => repo.updateTransaction(tx)), [mutate],
  );
  const deleteTransaction = useCallback<AlfredStore['deleteTransaction']>(
    (id) => mutate((repo) => repo.deleteTransaction(id)), [mutate],
  );
  const addRecurring = useCallback<AlfredStore['addRecurring']>(async (input) => {
    const forecast: RecurringForecast = { ...input, id: newId('prev') };
    await mutate((repo) => repo.addRecurring(forecast));
    return forecast;
  }, [mutate]);
  const updateRecurring = useCallback<AlfredStore['updateRecurring']>(
    (forecast) => mutate((repo) => repo.updateRecurring(forecast)), [mutate],
  );
  const deleteRecurring = useCallback<AlfredStore['deleteRecurring']>(
    (id) => mutate((repo) => repo.deleteRecurring(id)), [mutate],
  );
  const addTransfer = useCallback<AlfredStore['addTransfer']>(async (input) => {
    const cents = eurosToCents(Math.abs(input.amountEuros));
    if (cents === 0) throw new Error('Montant nul.');
    const transfer: Transfer = {
      id: newId('tr'), fromAccountId: input.fromAccountId,
      toAccountId: input.toAccountId, date: input.date ?? today,
      amountCents: cents, label: input.label.trim() || 'Transfert',
    };
    await mutate((repo) => repo.addTransfer(transfer));
    return transfer;
  }, [mutate, today]);
  const deleteTransfer = useCallback<AlfredStore['deleteTransfer']>(
    (id) => mutate((repo) => repo.deleteTransfer(id)), [mutate],
  );
  const addAllocation = useCallback<AlfredStore['addAllocation']>(
    async (pocketId, amountEuros) => {
      const cents = eurosToCents(amountEuros);
      if (cents === 0) throw new Error('Montant nul.');
      await mutate((repo) => repo.addAllocation({
        id: newId('alloc'), pocketId, date: today, amountCents: cents,
      }));
    }, [mutate, today],
  );
  const deleteAllocation = useCallback<AlfredStore['deleteAllocation']>(
    (id) => mutate((repo) => repo.deleteAllocation(id)), [mutate],
  );

  const value = useMemo<AlfredStore>(() => {
    const mainAccount =
      data.accounts.find((a) => a.type === 'checking' && a.pinned && !a.archivedAt) ??
      data.accounts.find((a) => a.type === 'checking' && !a.archivedAt) ??
      data.accounts.find((a) => !a.archivedAt);
    const cfg = { ...DEFAULT_PAY_CONFIG, accountId: mainAccount?.id };
    const input = toForecastInput(data);
    const payPeriod = mainAccount
      ? resolvePayPeriod(today, derivePayEvents(input, cfg), cfg,
          (m) => expectedPayEvent(input, m, cfg))
      : resolvePayPeriod(today, []);
    return {
      loading, error, persistent, data, today,
      period: { start: payPeriod.current.start, end: payPeriod.current.end },
      payPeriod,
      mainAccount, refresh, addTransaction, addAccountFromTemplate, addPocket,
      updateTransaction, deleteTransaction, addRecurring, updateRecurring,
      deleteRecurring, addTransfer, deleteTransfer, addAllocation, deleteAllocation,
    };
  }, [loading, error, persistent, data, today, refresh, addTransaction,
    addAccountFromTemplate, addPocket, updateTransaction, deleteTransaction,
    addRecurring, updateRecurring, deleteRecurring, addTransfer, deleteTransfer,
    addAllocation, deleteAllocation]);

  return <Ctx.Provider value={value}>{props.children}</Ctx.Provider>;
}

export { toForecastInput };
