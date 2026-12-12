import type { Cents } from './money.ts';
import type { CivilDate, MonthKey } from './dates.ts';
import type { ForecastInput } from './forecast.ts';
import type { BudgetPeriod, BudgetSnapshot } from './budget.ts';
import { addDays, addMonths, assertCivilDate, dateInMonth, monthKeyOf, monthStart } from './dates.ts';
import { computeBudgetSnapshot } from './budget.ts';
import { generateOccurrences } from './forecast.ts';

/**
 * Période budgétaire paie-à-paie, affichée au mois (jalon 3).
 *
 * Réalité de Manu (confirmée le 2026-12-12) : la paie tombe entre le 25
 * et le 30, à une date exacte inconnue à l'avance, et elle finance le
 * budget du mois SUIVANT. La période réelle est donc de paie à paie,
 * avec une frontière floue entre la paie et le 1er du mois suivant.
 * Mais l'écran doit rester simple : un mois, un libellé « Budget
 * prévisionnel · janvier », aucun décalage de dates à gérer pour
 * l'utilisateur. Toute la complexité vit ici, en coulisses.
 *
 * Modèle retenu (hypothèses documentées dans mobile/README.md) :
 *
 * 1. Chaque paie finance un mois d'affichage (`fundsMonth`) : une paie
 *    reçue du 25 au 30 décembre finance janvier ; une paie en retard
 *    reçue le 2 janvier finance janvier aussi ; une paie en avance le
 *    23 décembre finance janvier si elle est rattachée à l'occurrence
 *    prévue de décembre. Le rattachement prime sur la date.
 * 2. La période du mois affiché M commence le jour de la paie qui le
 *    finance (réelle si enregistrée, attendue sinon) et se termine la
 *    veille de la paie suivante. Les périodes se partitionnent donc
 *    sans trou ni recouvrement : chaque transaction et chaque charge
 *    prévue tombe dans exactement une période — pas de double comptage.
 * 3. Bascule d'affichage : le héros passe au mois suivant le jour où la
 *    paie est reçue (enregistrée). Avant, il reste sur le mois courant
 *    et l'appli montre un aperçu du mois suivant. Si la paie n'est pas
 *    enregistrée au 1er du mois suivant, on bascule quand même
 *    (statut `assumed`) avec le salaire prévu compté une fois ; quand
 *    la paie réelle arrive ensuite et réalise l'occurrence prévue, elle
 *    la remplace, elle ne s'y ajoute pas.
 * 4. Paie en retard : tant qu'elle n'est pas reçue et qu'on est avant le
 *    1er, la période courante s'étend jour après jour (fin = aujourd'hui
 *    au plus tôt la veille de la paie attendue). La marge journalière se
 *    recalcule sur les jours restants, sans jamais diviser par zéro ni
 *    inventer de jours. Une charge prévue pendant l'extension reste
 *    dans la période courante ; la suivante commence à la paie réelle.
 * 5. Février : la fenêtre 25–30 et le jour attendu sont bornés au
 *    dernier jour du mois (paie attendue le 28 février une année non
 *    bissextile pour le budget de mars).
 *
 * Aucune donnée n'est déplacée ni clôturée : changer une date de paie
 * recalcule les périodes, c'est tout (audit §3.5).
 */

export interface PayConfig {
  /** Début de la fenêtre de paie (jour du mois). Défaut Manu : 25. */
  windowStartDay: number;
  /** Fin de la fenêtre de paie (jour du mois, borné). Défaut : 30. */
  windowEndDay: number;
  /** Jour attendu dans la fenêtre, pour les prévisions. Défaut : 28. */
  expectedDay: number;
  /** Prévision récurrente de salaire, si connue (sinon repérée au libellé). */
  forecastId?: string;
  /** Compte sur lequel la paie arrive. */
  accountId?: string;
}

export const DEFAULT_PAY_CONFIG: PayConfig = {
  windowStartDay: 25,
  windowEndDay: 30,
  expectedDay: 28,
};

/** Une paie, réelle (transaction) ou attendue (occurrence prévue). */
export interface PayEvent {
  date: CivilDate;
  amountCents: Cents;
  /** Mois d'affichage financé par cette paie, ex. paie du 28/12 → '2027-01'. */
  fundsMonth: MonthKey;
  source: 'actual' | 'expected';
  transactionId?: string;
  forecastOccurrenceId?: string;
}

export type PayPeriodStatus =
  /** Paie reçue et enregistrée : période ancrée sur la date réelle. */
  | 'pay_received'
  /** On attend la paie dans sa fenêtre, le mois suivant est en aperçu. */
  | 'awaiting_pay'
  /** Fenêtre dépassée, paie pas encore reçue, période étendue. */
  | 'pay_late'
  /** 1er du mois passé sans paie enregistrée : bascule supposée. */
  | 'assumed'
  /** Aucune paie connue : repli mois calendaire. */
  | 'calendar';

export interface ResolvedPayPeriod extends BudgetPeriod {
  /** Mois affiché à l'écran, ex. '2027-01' pour « Budget prévisionnel · janvier ». */
  displayMonth: MonthKey;
  status: PayPeriodStatus;
  /** Paie qui finance cette période (réelle ou attendue). */
  fundingPay?: PayEvent;
  /** Paie suivante attendue (borne de fin de période). */
  nextPay?: PayEvent;
}

export interface PayPeriodResolution {
  current: ResolvedPayPeriod;
  /** Aperçu du mois suivant, présent dès la fenêtre de paie (ou avant). */
  next?: ResolvedPayPeriod;
  config: PayConfig;
}

function validateConfig(config: PayConfig): PayConfig {
  for (const [label, day] of [
    ['début de fenêtre', config.windowStartDay],
    ['fin de fenêtre', config.windowEndDay],
    ['jour attendu', config.expectedDay],
  ] as const) {
    if (!Number.isInteger(day) || day < 1 || day > 31) {
      throw new Error(`Jour de paie invalide (${label}) : ${day}`);
    }
  }
  if (config.windowStartDay > config.windowEndDay) {
    throw new Error('Fenêtre de paie inversée : le début doit précéder la fin.');
  }
  return config;
}

/**
 * Mois financé par une paie reçue à cette date, sans rattachement explicite :
 * dans la fenêtre (≥ 25) → mois suivant ; en tout début de mois (≤ 10,
 * paie en retard) → mois courant ; entre les deux, mois courant par défaut
 * (ambigu, le rattachement à l'occurrence prévue tranche quand il existe).
 */
export function inferFundsMonth(date: CivilDate, config: PayConfig = DEFAULT_PAY_CONFIG): MonthKey {
  assertCivilDate(date, 'date de paie');
  const day = Number(date.slice(8, 10));
  const month = monthKeyOf(date);
  return day >= config.windowStartDay ? addMonths(month, 1) : month;
}

/** Date de paie attendue pour financer `displayMonth` (mois précédent, jour borné). */
export function expectedPayDate(
  displayMonth: MonthKey,
  config: PayConfig = DEFAULT_PAY_CONFIG,
): CivilDate {
  return dateInMonth(addMonths(displayMonth, -1), config.expectedDay);
}

/** Fenêtre de paie pour financer `displayMonth`, bornée (février). */
export function payWindow(
  displayMonth: MonthKey,
  config: PayConfig = DEFAULT_PAY_CONFIG,
): { start: CivilDate; end: CivilDate; expected: CivilDate } {
  const payMonth = addMonths(displayMonth, -1);
  return {
    start: dateInMonth(payMonth, config.windowStartDay),
    end: dateInMonth(payMonth, config.windowEndDay),
    expected: dateInMonth(payMonth, config.expectedDay),
  };
}

/**
 * Repère les paies réelles dans les données : transactions de revenu
 * rattachées à la prévision de salaire, ou libellées salaire/paie sur le
 * compte configuré. Le rattachement à une occurrence donne le mois
 * financé sans ambiguïté, même en avance ou en retard.
 */
export function derivePayEvents(input: ForecastInput, config: PayConfig = DEFAULT_PAY_CONFIG): PayEvent[] {
  validateConfig(config);
  const salaryForecast = input.recurring.find(
    (f) => f.id === config.forecastId,
  ) ?? input.recurring.find(
    (f) => f.kind === 'income' && /salaire|paie/i.test(f.label)
      && (!config.accountId || f.accountId === config.accountId),
  );

  const events: PayEvent[] = [];
  for (const tx of input.transactions) {
    if (tx.amountCents <= 0) continue;
    if (config.accountId && tx.accountId !== config.accountId) continue;
    const occurrenceId = tx.forecastOccurrenceId;
    const linked = Boolean(
      salaryForecast && occurrenceId?.startsWith(`${salaryForecast.id}@`),
    );
    const labelled = /salaire|paie/i.test(tx.label);
    if (!linked && !labelled) continue;
    // Mois financé : celui de l'occurrence prévue si rattachée
    // (occurrence du 28/12 → janvier, même reçue le 23/12 ou le 02/01),
    // sinon inféré de la date de réception.
    let fundsMonth: MonthKey;
    if (linked && occurrenceId) {
      fundsMonth = inferFundsMonth(occurrenceId.slice(occurrenceId.indexOf('@') + 1), config);
    } else {
      fundsMonth = inferFundsMonth(tx.date, config);
    }
    events.push({
      date: tx.date,
      amountCents: tx.amountCents,
      fundsMonth,
      source: 'actual',
      transactionId: tx.id,
      forecastOccurrenceId: occurrenceId,
    });
  }
  // Une seule paie réelle par mois financé : la plus récente gagne
  // (correction de saisie), les autres restent des revenus ordinaires.
  const byMonth = new Map<MonthKey, PayEvent>();
  for (const event of events.sort((a, b) => (a.date < b.date ? -1 : 1))) {
    byMonth.set(event.fundsMonth, event);
  }
  return [...byMonth.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Paie attendue (occurrence de la prévision salaire) pour un mois affiché. */
export function expectedPayEvent(
  input: ForecastInput,
  displayMonth: MonthKey,
  config: PayConfig = DEFAULT_PAY_CONFIG,
): PayEvent | undefined {
  const salaryForecast = input.recurring.find(
    (f) => f.id === config.forecastId,
  ) ?? input.recurring.find(
    (f) => f.kind === 'income' && /salaire|paie/i.test(f.label)
      && (!config.accountId || f.accountId === config.accountId),
  );
  const expectedDate = expectedPayDate(displayMonth, config);
  if (!salaryForecast) {
    return { date: expectedDate, amountCents: 0, fundsMonth: displayMonth, source: 'expected' };
  }
  // Occurrence prévue autour de la date attendue (fenêtre élargie au mois
  // de paie entier : la prévision peut viser le 25, le 28 ou le 30).
  const payMonth = addMonths(displayMonth, -1);
  const occurrences = generateOccurrences(
    salaryForecast,
    `${payMonth}-01`,
    dateInMonth(payMonth, 31),
  );
  const occurrence = occurrences[0];
  if (!occurrence) return undefined;
  return {
    date: occurrence.date,
    amountCents: occurrence.amountCents,
    fundsMonth: displayMonth,
    source: 'expected',
    forecastOccurrenceId: occurrence.id,
  };
}

function periodFor(
  displayMonth: MonthKey,
  fundingPay: PayEvent | undefined,
  nextPay: PayEvent | undefined,
  status: PayPeriodStatus,
  today: CivilDate,
): ResolvedPayPeriod {
  const start = fundingPay?.date ?? monthStart(displayMonth);
  let end = nextPay ? addDays(nextPay.date, -1) : dateInMonth(displayMonth, 31);
  // Paie suivante en retard : la période s'étend jusqu'à aujourd'hui
  // plutôt que de se terminer dans le passé (marge sur 1 jour au moins).
  if (status === 'pay_late' && end < today) end = today;
  if (end < start) end = start;
  return { start, end, displayMonth, status, fundingPay, nextPay };
}

/**
 * Résout la période à afficher aujourd'hui et l'aperçu du mois suivant.
 * `actualPays` : paies réelles connues (voir derivePayEvents).
 */
export function resolvePayPeriod(
  today: CivilDate,
  actualPays: PayEvent[],
  config: PayConfig = DEFAULT_PAY_CONFIG,
  expectedFor?: (displayMonth: MonthKey) => PayEvent | undefined,
): PayPeriodResolution {
  validateConfig(config);
  assertCivilDate(today, "aujourd'hui");
  const expected = (m: MonthKey): PayEvent =>
    expectedFor?.(m) ?? { date: expectedPayDate(m, config), amountCents: 0, fundsMonth: m, source: 'expected' };
  const actualByMonth = new Map(actualPays.map((p) => [p.fundsMonth, p]));
  const todayMonth = monthKeyOf(today);

  // Dernière paie réelle reçue à ce jour : elle ancre la période courante,
  // même reçue en avance (23/12 → on affiche déjà janvier).
  const received = actualPays.filter((p) => p.date <= today)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const lastReceived = received[received.length - 1];

  let displayMonth: MonthKey;
  let status: PayPeriodStatus;
  if (lastReceived && lastReceived.fundsMonth >= todayMonth) {
    displayMonth = lastReceived.fundsMonth;
    status = 'pay_received';
  } else if (actualPays.length === 0 && !expectedFor) {
    // Aucune information de paie : mois calendaire, sans inventer.
    displayMonth = todayMonth;
    status = 'calendar';
  } else {
    // Pas de paie reçue pour le mois courant : soit on attend celle du
    // mois suivant (fenêtre en cours, affichage = mois courant), soit
    // on est au-delà du 1er et on bascule en supposant la paie reçue.
    displayMonth = todayMonth;
    const windowNext = payWindow(addMonths(todayMonth, 1), config);
    if (today > windowNext.end) {
      // Fenêtre du mois suivant dépassée sans paie enregistrée, mais on
      // est encore dans le mois courant (ex. 31/12) : retard, pas bascule.
      status = 'pay_late';
    } else if (today >= windowNext.start) {
      status = 'awaiting_pay';
    } else if (lastReceived) {
      status = 'pay_received';
    } else {
      // Début de mois, paie du mois courant non enregistrée : supposée.
      status = 'assumed';
    }
  }

  const fundingActual = actualByMonth.get(displayMonth);
  // Statut d'affichage, recalculé depuis la fenêtre de la paie suivante :
  // dans la fenêtre on attend, après on est en retard, et un mois affiché
  // sans paie réelle enregistrée est une bascule supposée.
  if (status !== 'calendar') {
    const windowNext = payWindow(addMonths(displayMonth, 1), config);
    const nextReceived = actualByMonth.get(addMonths(displayMonth, 1));
    if (fundingActual && fundingActual.date <= today
      && !(today >= windowNext.start && !nextReceived)) {
      status = 'pay_received';
    } else if (today > windowNext.end && todayMonth === displayMonth && !nextReceived) {
      status = 'pay_late';
    } else if (today >= windowNext.start && todayMonth === displayMonth && !nextReceived) {
      status = 'awaiting_pay';
    } else if (!fundingActual) {
      status = 'assumed';
    }
  }
  const fundingPay = status === 'calendar'
    ? undefined
    : fundingActual ?? expected(displayMonth);
  const nextMonth = addMonths(displayMonth, 1);
  const nextActual = actualByMonth.get(nextMonth);
  const nextPay = status === 'calendar'
    ? undefined
    : nextActual && nextActual.date > today ? nextActual : expected(nextMonth);
  const current = periodFor(displayMonth, fundingPay, nextPay, status, today);

  // Aperçu du mois suivant : ancré sur la paie attendue (ou réelle future),
  // jusqu'à la veille de la paie d'après. Utile dès la fenêtre de paie.
  const afterNext = expected(addMonths(nextMonth, 1));
  const next = periodFor(
    nextMonth,
    nextPay,
    afterNext,
    nextActual ? 'pay_received' : 'awaiting_pay',
    today,
  );
  return { current, next, config };
}

export interface PayPeriodSnapshot {
  resolution: PayPeriodResolution;
  /** Snapshot de la période affichée (héros = reste à vivre). */
  current: BudgetSnapshot;
  /** Aperçu du mois suivant, calculé sur sa période paie-à-paie. */
  nextPreview?: BudgetSnapshot;
}

/**
 * Snapshot complet : période résolue depuis les données (paies réelles
 * dérivées des transactions, paie attendue depuis la prévision salaire),
 * reste à vivre / marge / météo de la période affichée, aperçu suivant.
 * Le salaire n'est compté qu'une fois : occurrence prévue exclue dès
 * qu'une transaction la réalise (rapprochement existant), et les
 * périodes partitionnent le temps sans recouvrement.
 */
export function computePayPeriodSnapshot(
  input: ForecastInput,
  accountId: string,
  today: CivilDate,
  config: PayConfig = DEFAULT_PAY_CONFIG,
): PayPeriodSnapshot {
  const cfg: PayConfig = { ...config, accountId: config.accountId ?? accountId };
  const actualPays = derivePayEvents(input, cfg);
  const resolution = resolvePayPeriod(
    today,
    actualPays,
    cfg,
    (m) => expectedPayEvent(input, m, cfg),
  );
  const current = computeBudgetSnapshot(
    input, accountId, resolution.current, today,
  );
  const nextPreview = resolution.next
    ? computeBudgetSnapshot(
        input,
        accountId,
        resolution.next,
        // Aperçu lu depuis le début de la période suivante : marge sur
        // toute la période, pas sur les jours déjà écoulés du mois courant.
        resolution.next.start > today ? resolution.next.start : today,
      )
    : undefined;
  return { resolution, current, nextPreview };
}
