import type { Cents } from './money.ts';
import type { CivilDate, MonthKey } from './dates.ts';
import type {
  Account, ForecastOccurrence, RecurringForecast, Transaction, Transfer,
} from './types.ts';
import { addMonths, dateInMonth, monthEnd, monthKeyOf } from './dates.ts';
import { applyDepositWithCeiling, quinzaineInterestForYear, ruleAt } from './interest.ts';
import type { DatedMovement } from './interest.ts';

/**
 * Prévisionnel cumulatif (audit §3.1, §3.8) :
 * - le solde d'un mois inclut tous les mois précédents (stock, pas flux) ;
 * - une occurrence prévue réalisée par une transaction ne compte pas double ;
 * - les transferts vers un compte plafonné débordent vers le compte de
 *   débordement configuré, et l'événement est visible dans le résultat ;
 * - les intérêts quinzaine sont capitalisés chaque 31 décembre.
 */

export function occurrenceId(forecastId: string, date: CivilDate): string {
  return `${forecastId}@${date}`;
}

/** Génère les occurrences d'une prévision récurrente sur [from, to] inclus. */
export function generateOccurrences(
  forecast: RecurringForecast,
  from: CivilDate,
  to: CivilDate,
): ForecastOccurrence[] {
  const out: ForecastOccurrence[] = [];
  const startMonth = monthKeyOf(forecast.startDate);
  const dayOfMonth = forecast.dayOfMonth ?? Number(forecast.startDate.slice(8, 10));
  let month = startMonth;
  // Garde-fou : 200 mois max, comme le plafond historique du prévisionnel.
  for (let i = 0; i < 240 && monthStartOf(month) <= to; i++) {
    const monthNumber = Number(month.slice(5, 7));
    const active = !forecast.activeMonths || forecast.activeMonths.includes(monthNumber);
    if (active) {
      const date = dateInMonth(month, dayOfMonth);
      const yearsElapsed = Math.floor(i / 12);
      const indexation = forecast.annualIndexationBps ?? 0;
      const amount = Math.round(
        forecast.amountCents * Math.pow(1 + indexation / 10_000, yearsElapsed),
      );
      if (
        date >= forecast.startDate &&
        date >= from &&
        date <= to &&
        (!forecast.endDate || date <= forecast.endDate)
      ) {
        out.push({
          id: occurrenceId(forecast.id, date),
          forecastId: forecast.id,
          date,
          kind: forecast.kind,
          amountCents: amount,
          accountId: forecast.accountId,
          fromAccountId: forecast.fromAccountId,
          toAccountId: forecast.toAccountId,
          pocketId: forecast.pocketId,
          label: forecast.label,
        });
      }
    }
    month = addMonths(month, Math.max(1, forecast.intervalMonths));
  }
  return out;
}

function monthStartOf(month: MonthKey): CivilDate {
  return `${month}-01`;
}

export interface ForecastEvent {
  date: CivilDate;
  type: 'ceiling_overflow' | 'interest_capitalized' | 'negative_balance';
  accountId: string;
  amountCents: Cents;
  message: string;
}

export interface ForecastMonth {
  month: MonthKey;
  /** Solde de fin de mois par compte, cumulatif. */
  balancesCents: Record<string, Cents>;
  events: ForecastEvent[];
}

export interface ForecastInput {
  accounts: Account[];
  transactions: Transaction[];
  transfers: Transfer[];
  recurring: RecurringForecast[];
}

/**
 * Solde d'un compte à une date, à partir des seuls faits (ouverture,
 * transactions, transferts réalisés). Les prévisions n'y sont pas :
 * c'est le solde « réel » connu, base du reste à vivre.
 */
export function balanceAt(input: ForecastInput, accountId: string, date: CivilDate): Cents {
  const account = input.accounts.find((a) => a.id === accountId);
  if (!account) throw new Error(`Compte inconnu : ${accountId}`);
  let balance = account.openingDate <= date ? account.openingBalanceCents : 0;
  for (const tx of input.transactions) {
    if (tx.accountId === accountId && tx.date <= date && tx.date >= account.openingDate) {
      balance += tx.amountCents;
    }
  }
  for (const tr of input.transfers) {
    if (tr.date > date) continue;
    if (tr.fromAccountId === accountId) balance -= tr.amountCents;
    if (tr.toAccountId === accountId) balance += tr.amountCents;
  }
  return balance;
}

/**
 * Prévisionnel mensuel cumulatif sur `months` mois à partir de `startMonth`.
 * Inclut faits + occurrences non réalisées. Les intérêts quinzaine des
 * comptes réglementés sont capitalisés en décembre de chaque année
 * entièrement couverte par la fenêtre (approximation documentée : si la
 * fenêtre démarre en cours d'année, les intérêts de cette première année
 * partent du solde d'ouverture de fenêtre — à raffiner avec l'historique
 * complet quand la persistance existera).
 */
export function buildMonthlyForecast(
  input: ForecastInput,
  startMonth: MonthKey,
  months: number,
): ForecastMonth[] {
  if (months < 1 || months > 200) throw new Error('Fenêtre de prévisionnel : 1 à 200 mois.');
  const windowStart = monthStartOf(startMonth);
  const windowEnd = monthEnd(addMonths(startMonth, months - 1));

  const realizedIds = new Set(
    [...input.transactions, ...input.transfers]
      .map((x) => x.forecastOccurrenceId)
      .filter((x): x is string => Boolean(x)),
  );
  const occurrences = input.recurring
    .flatMap((f) => generateOccurrences(f, windowStart, windowEnd))
    .filter((o) => !realizedIds.has(o.id));

  // Soldes de départ : faits strictement avant la fenêtre.
  const dayBefore = prevDay(windowStart);
  const balances: Record<string, Cents> = {};
  for (const account of input.accounts) {
    balances[account.id] = balanceAt(input, account.id, dayBefore);
    // Ouverture exactement au premier jour de la fenêtre : le solde
    // d'ouverture est le point de départ, pas un mouvement du mois.
    if (account.openingDate === windowStart) {
      balances[account.id] = (balances[account.id] ?? 0) + account.openingBalanceCents;
    }
  }

  // Mouvements datés par compte, pour les intérêts quinzaine.
  const savingsMovements = new Map<string, DatedMovement[]>();
  const yearOpening = new Map<string, Cents>(); // `${accountId}:${year}` → solde au 1er janvier
  const recordMovement = (accountId: string, date: CivilDate, amountCents: Cents) => {
    const list = savingsMovements.get(accountId) ?? [];
    list.push({ date, amountCents });
    savingsMovements.set(accountId, list);
  };

  const rows: ForecastMonth[] = [];
  for (let i = 0; i < months; i++) {
    const month = addMonths(startMonth, i);
    const end = monthEnd(month);
    const events: ForecastEvent[] = [];

    if (month.endsWith('-01')) {
      for (const account of input.accounts) {
        yearOpening.set(`${account.id}:${month.slice(0, 4)}`, balances[account.id] ?? 0);
      }
    }

    const applyTransfer = (date: CivilDate, fromId: string, toId: string, amount: Cents, label: string) => {
      const target = input.accounts.find((a) => a.id === toId);
      const rule = target ? ruleAt(target.savingsRules, date) : undefined;
      const result = applyDepositWithCeiling(balances[toId] ?? 0, amount, rule?.ceilingCents);
      balances[fromId] = (balances[fromId] ?? 0) - amount;
      balances[toId] = result.newBalanceCents;
      recordMovement(toId, date, result.acceptedCents);
      recordMovement(fromId, date, -amount);
      if (result.overflowCents > 0) {
        const overflowId = rule?.overflowAccountId;
        if (overflowId && overflowId !== toId) {
          balances[overflowId] = (balances[overflowId] ?? 0) + result.overflowCents;
          recordMovement(overflowId, date, result.overflowCents);
        } else {
          // Pas de débordement configuré : l'excédent reste sur le compte source.
          balances[fromId] += result.overflowCents;
          recordMovement(fromId, date, result.overflowCents);
        }
        events.push({
          date, type: 'ceiling_overflow', accountId: toId, amountCents: result.overflowCents,
          message: `Plafond atteint sur ${target?.name ?? toId} (${label}) : excédent redirigé.`,
        });
      }
    };

    type Item = { date: CivilDate; run: () => void };
    const items: Item[] = [];
    // Ouverture en cours de fenêtre (après le premier jour) : le solde
    // d'ouverture entre dans le stock à sa date.
    for (const account of input.accounts) {
      if (account.openingDate > windowStart && monthKeyOf(account.openingDate) === month) {
        items.push({ date: account.openingDate, run: () => {
          balances[account.id] = (balances[account.id] ?? 0) + account.openingBalanceCents;
        } });
      }
    }
    for (const tx of input.transactions) {
      if (monthKeyOf(tx.date) === month) {
        items.push({ date: tx.date, run: () => {
          balances[tx.accountId] = (balances[tx.accountId] ?? 0) + tx.amountCents;
          recordMovement(tx.accountId, tx.date, tx.amountCents);
        } });
      }
    }
    for (const tr of input.transfers) {
      if (monthKeyOf(tr.date) === month) {
        items.push({ date: tr.date, run: () => applyTransfer(tr.date, tr.fromAccountId, tr.toAccountId, tr.amountCents, tr.label) });
      }
    }
    for (const occ of occurrences) {
      if (monthKeyOf(occ.date) !== month) continue;
      if (occ.kind === 'transfer' && occ.fromAccountId && occ.toAccountId) {
        items.push({ date: occ.date, run: () => applyTransfer(occ.date, occ.fromAccountId!, occ.toAccountId!, Math.abs(occ.amountCents), occ.label) });
      } else if (occ.accountId) {
        items.push({ date: occ.date, run: () => {
          balances[occ.accountId!] = (balances[occ.accountId!] ?? 0) + occ.amountCents;
          recordMovement(occ.accountId!, occ.date, occ.amountCents);
        } });
      }
    }
    items.sort((a, b) => (a.date < b.date ? -1 : 1));
    for (const item of items) item.run();

    // Capitalisation des intérêts au 31 décembre.
    if (month.endsWith('-12')) {
      const year = Number(month.slice(0, 4));
      for (const account of input.accounts) {
        const rule = ruleAt(account.savingsRules, end);
        if (!rule || rule.interestMode !== 'quinzaine' || rule.capitalization !== 'dec31') continue;
        const opening = yearOpening.get(`${account.id}:${year}`) ?? balances[account.id] ?? 0;
        const movements = (savingsMovements.get(account.id) ?? [])
          .filter((mv) => mv.date.startsWith(`${year}-`));
        const { interestCents } = quinzaineInterestForYear(account, year, opening, movements);
        if (interestCents > 0) {
          balances[account.id] = (balances[account.id] ?? 0) + interestCents;
          events.push({
            date: end, type: 'interest_capitalized', accountId: account.id,
            amountCents: interestCents,
            message: `Intérêts ${year} capitalisés sur ${account.name}.`,
          });
        }
      }
    }

    for (const account of input.accounts) {
      if (account.type === 'checking' && (balances[account.id] ?? 0) < 0) {
        events.push({
          date: end, type: 'negative_balance', accountId: account.id,
          amountCents: balances[account.id] ?? 0,
          message: `Solde prévisionnel négatif sur ${account.name} fin ${month}.`,
        });
      }
    }

    rows.push({ month, balancesCents: { ...balances }, events });
  }
  return rows;
}

function prevDay(date: CivilDate): CivilDate {
  const t = Date.parse(`${date}T00:00:00Z`) - 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}
