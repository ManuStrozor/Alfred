import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';

import type { CivilDate } from '../domain/dates';
import { monthEnd, monthKeyOf, monthStart } from '../domain/dates';
import type { BudgetPeriod } from '../domain/budget';
import { ACCOUNT_TEMPLATES } from '../domain/templates';
import type { Account, Pocket, Transaction } from '../domain/types';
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
  mainAccount: Account | undefined;
  refresh: () => Promise<void>;
  addTransaction: (input: {
    label: string; amountEuros: number; kind: 'expense' | 'income';
    accountId: string; pocketId?: string; date?: CivilDate;
  }) => Promise<void>;
  addAccountFromTemplate: (templateId: string, name?: string, openingEuros?: number) => Promise<Account>;
  addPocket: (name: string, color: string) => Promise<Pocket>;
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

  const value = useMemo<AlfredStore>(() => {
    const month = monthKeyOf(today);
    const mainAccount =
      data.accounts.find((a) => a.type === 'checking' && a.pinned && !a.archivedAt) ??
      data.accounts.find((a) => a.type === 'checking' && !a.archivedAt) ??
      data.accounts.find((a) => !a.archivedAt);
    return {
      loading, error, persistent, data, today,
      period: { start: monthStart(month), end: monthEnd(month) },
      mainAccount, refresh, addTransaction, addAccountFromTemplate, addPocket,
    };
  }, [loading, error, persistent, data, today, refresh, addTransaction, addAccountFromTemplate, addPocket]);

  return <Ctx.Provider value={value}>{props.children}</Ctx.Provider>;
}

export { toForecastInput };
