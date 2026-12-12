import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';

import type { CivilDate } from '../domain/dates';
import type { PayCandidate, PayPeriodResolution } from '../domain/period';
import {
  resolvePayPeriod, derivePayEvents, detectPayCandidates, expectedPayEvent,
  inferFundsMonth, payWindow, DEFAULT_PAY_CONFIG,
} from '../domain/period';
import { assignTransactionToPocket, planPaydayAllocations } from '../domain/pockets';
import { generateOccurrences } from '../domain/forecast';
import { addDays, addMonths, dateInMonth } from '../domain/dates';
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
import type { UiPreferences } from '../design/preferences';
import { DEFAULT_PREFERENCES, normalizePreferences } from '../design/preferences';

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
  /** Préférences d'interface (thème, masquage, splash…), persistées en local. */
  preferences: UiPreferences;
  setPreferences: (patch: Partial<UiPreferences>) => Promise<void>;
  updateAccount: (account: Account) => Promise<void>;
  refresh: () => Promise<void>;
  addTransaction: (input: {
    label: string; amountEuros: number; kind: 'expense' | 'income';
    accountId: string; pocketId?: string; date?: CivilDate; categoryId?: string;
  }) => Promise<void>;
  addAccountFromTemplate: (templateId: string, name?: string, openingEuros?: number) => Promise<Account>;
  addPocket: (name: string, color: string, options?: {
    accountId?: string; paydayFundingEuros?: number; merchantPatterns?: string[];
  }) => Promise<Pocket>;
  updatePocket: (pocket: Pocket) => Promise<void>;
  /** Paies candidates détectées sur le compte, à confirmer (jamais silencieuses). */
  payCandidates: PayCandidate[];
  /** Déclare la paie reçue : bascule discrète + alimentation des pochettes. */
  declarePay: (input: {
    amountEuros: number; accountId: string; date?: CivilDate;
  }) => Promise<{ fundsMonth: string; reservedEuros: number; resteAVivreEuros: number }>;
  /** Confirme une paie détectée : même bascule + alimentation. */
  confirmDetectedPay: (transactionId: string) => Promise<{
    fundsMonth: string; reservedEuros: number; resteAVivreEuros: number;
  }>;
  /** Annule une paie confirmée/déclarée et retire ses allocations de paie. */
  undoPay: (transactionId: string) => Promise<void>;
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
  const [preferences, setPreferencesState] = useState<UiPreferences>(DEFAULT_PREFERENCES);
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
      try {
        const raw = await repo.getPreferencesJson();
        if (!cancelled && raw) setPreferencesState(normalizePreferences(JSON.parse(raw)));
      } catch { /* préférences illisibles : défauts, pas un blocage */ }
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
      categoryId: input.categoryId,
      source: 'manual',
      status: 'booked',
      pocketAssignments: input.pocketId
        ? [{ pocketId: input.pocketId, amountCents: cents }]
        : [],
    };
    // Débit rattaché à une pochette (abonnement/organisme) : il y puise.
    const current = await repo.loadAll();
    await repo.addTransaction(assignTransactionToPocket(tx, current.pockets));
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

  const addPocket = useCallback<AlfredStore['addPocket']>(async (name, color, options) => {
    const repo = repoRef.current;
    if (!repo) throw new Error('Base pas encore prête.');
    const pocket: Pocket = {
      id: newId('pocket'), name: name.trim(), color,
      accountId: options?.accountId,
      paydayFundingCents: options?.paydayFundingEuros !== undefined
        ? eurosToCents(Math.abs(options.paydayFundingEuros)) : undefined,
      merchantPatterns: options?.merchantPatterns?.filter((m) => m.trim()),
    };
    await repo.addPocket(pocket);
    await refresh();
    return pocket;
  }, [refresh]);

  const salaryOccurrenceId = useCallback((current: AlfredData, accountId: string, date: CivilDate) => {
    const salary = current.recurring.find(
      (f) => f.kind === 'income' && /salaire|paie/i.test(f.label) && f.accountId === accountId,
    );
    if (!salary) return undefined;
    const month = date.slice(0, 7);
    const occurrences = [
      ...generateOccurrences(salary, `${addMonths(month, -1)}-01`, dateInMonth(addMonths(month, 1), 31)),
    ];
    occurrences.sort((a, b) => Math.abs(Date.parse(a.date) - Date.parse(date))
      - Math.abs(Date.parse(b.date) - Date.parse(date)));
    return occurrences[0]?.id;
  }, []);

  const fundPocketsAtPayday = useCallback(async (
    repo: AlfredRepository, accountId: string, payAmountCents: number,
    payDate: CivilDate, fundsMonth: string,
  ) => {
    const current = await repo.loadAll();
    const plan = planPaydayAllocations({
      pockets: current.pockets,
      recurring: current.recurring,
      existingAllocations: current.allocations,
      accountId,
      payAmountCents,
      payDate,
      fundsMonth,
      periodStart: payDate,
      periodEnd: addDays(payWindow(addMonths(fundsMonth, 1), DEFAULT_PAY_CONFIG).start, -1),
    });
    for (const allocation of plan.allocations) await repo.addAllocation(allocation);
    return plan;
  }, []);

  const declarePay = useCallback<AlfredStore['declarePay']>(async (input) => {
    const repo = repoRef.current;
    if (!repo) throw new Error('Base pas encore prête.');
    const cents = eurosToCents(Math.abs(input.amountEuros));
    if (cents === 0) throw new Error('Montant de paie nul.');
    const date = input.date ?? today;
    const current = await repo.loadAll();
    const occurrenceId = salaryOccurrenceId(current, input.accountId, date);
    const fundsMonth = occurrenceId
      ? inferFundsMonth(occurrenceId.slice(occurrenceId.indexOf('@') + 1), DEFAULT_PAY_CONFIG)
      : inferFundsMonth(date, DEFAULT_PAY_CONFIG);
    await repo.addTransaction({
      id: newId('pay'), accountId: input.accountId, date, amountCents: cents,
      label: 'Salaire', source: 'manual', status: 'booked',
      pocketAssignments: [], forecastOccurrenceId: occurrenceId, payConfirmed: true,
    });
    const plan = await fundPocketsAtPayday(repo, input.accountId, cents, date, fundsMonth);
    await refresh();
    return {
      fundsMonth,
      reservedEuros: plan.totalReservedCents / 100,
      resteAVivreEuros: plan.resteAVivreCents / 100,
    };
  }, [fundPocketsAtPayday, refresh, salaryOccurrenceId, today]);

  const confirmDetectedPay = useCallback<AlfredStore['confirmDetectedPay']>(async (transactionId) => {
    const repo = repoRef.current;
    if (!repo) throw new Error('Base pas encore prête.');
    const current = await repo.loadAll();
    const tx = current.transactions.find((t) => t.id === transactionId);
    if (!tx) throw new Error('Transaction introuvable.');
    const occurrenceId = tx.forecastOccurrenceId
      ?? salaryOccurrenceId(current, tx.accountId, tx.date);
    const fundsMonth = occurrenceId
      ? inferFundsMonth(occurrenceId.slice(occurrenceId.indexOf('@') + 1), DEFAULT_PAY_CONFIG)
      : inferFundsMonth(tx.date, DEFAULT_PAY_CONFIG);
    await repo.updateTransaction({
      ...tx, payConfirmed: true, forecastOccurrenceId: occurrenceId,
    });
    const plan = await fundPocketsAtPayday(
      repo, tx.accountId, tx.amountCents, tx.date, fundsMonth,
    );
    await refresh();
    return {
      fundsMonth,
      reservedEuros: plan.totalReservedCents / 100,
      resteAVivreEuros: plan.resteAVivreCents / 100,
    };
  }, [fundPocketsAtPayday, refresh, salaryOccurrenceId]);

  const undoPay = useCallback<AlfredStore['undoPay']>(async (transactionId) => {
    const repo = repoRef.current;
    if (!repo) throw new Error('Base pas encore prête.');
    const current = await repo.loadAll();
    const tx = current.transactions.find((t) => t.id === transactionId);
    if (!tx) throw new Error('Transaction introuvable.');
    const fundsMonth = tx.forecastOccurrenceId
      ? inferFundsMonth(
          tx.forecastOccurrenceId.slice(tx.forecastOccurrenceId.indexOf('@') + 1),
          DEFAULT_PAY_CONFIG,
        )
      : inferFundsMonth(tx.date, DEFAULT_PAY_CONFIG);
    for (const allocation of current.allocations) {
      if (allocation.source === 'payday' && allocation.fundsMonth === fundsMonth) {
        await repo.deleteAllocation(allocation.id);
      }
    }
    if (tx.source === 'manual' && tx.payConfirmed) {
      await repo.deleteTransaction(tx.id);
    } else {
      await repo.updateTransaction({
        ...tx, payConfirmed: false, forecastOccurrenceId: undefined,
      });
    }
    await refresh();
  }, [refresh]);

  const mutate = useCallback(async (fn: (repo: AlfredRepository) => Promise<void>) => {
    const repo = repoRef.current;
    if (!repo) throw new Error('Base pas encore prête.');
    await fn(repo);
    await refresh();
  }, [refresh]);

  const updatePocket = useCallback<AlfredStore['updatePocket']>(
    (pocket) => mutate((repo) => repo.updatePocket(pocket)), [mutate],
  );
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

  const setPreferences = useCallback<AlfredStore['setPreferences']>(async (patch) => {
    const next = normalizePreferences({ ...preferences, ...patch });
    setPreferencesState(next);
    const repo = repoRef.current;
    if (repo) await repo.setPreferencesJson(JSON.stringify(next));
  }, [preferences]);

  const updateAccount = useCallback<AlfredStore['updateAccount']>(
    (account) => mutate((repo) => repo.updateAccount(account)), [mutate],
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
    const payCandidates = mainAccount
      ? detectPayCandidates(input, today, cfg)
      : [];
    return {
      loading, error, persistent, data, today,
      period: { start: payPeriod.current.start, end: payPeriod.current.end },
      payPeriod, payCandidates,
      mainAccount, preferences, setPreferences, updateAccount,
      refresh, addTransaction, addAccountFromTemplate, addPocket,
      updatePocket, declarePay, confirmDetectedPay, undoPay,
      updateTransaction, deleteTransaction, addRecurring, updateRecurring,
      deleteRecurring, addTransfer, deleteTransfer, addAllocation, deleteAllocation,
    };
  }, [loading, error, persistent, data, today, preferences, setPreferences,
    updateAccount, refresh, addTransaction,
    addAccountFromTemplate, addPocket, updatePocket, declarePay,
    confirmDetectedPay, undoPay, updateTransaction, deleteTransaction,
    addRecurring, updateRecurring, deleteRecurring, addTransfer, deleteTransfer,
    addAllocation, deleteAllocation]);

  return <Ctx.Provider value={value}>{props.children}</Ctx.Provider>;
}

export { toForecastInput };
