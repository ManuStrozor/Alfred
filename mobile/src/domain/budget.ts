import type { Cents } from './money.ts';
import type { CivilDate } from './dates.ts';
import type { ForecastInput } from './forecast.ts';
import { balanceAt, generateOccurrences } from './forecast.ts';
import { inclusiveDays } from './dates.ts';

/**
 * Les trois grandeurs explicites qui remplacent le « budget disponible »
 * ambigu de l'Apps Script (audit §3.1). Le héros de l'écran Budget garde
 * sa place ; ce qu'il affiche est désormais défini :
 *
 * 1. soldePrevisionnelCents — stock cumulatif du compte à la fin de la
 *    période si tout se passe comme prévu (faits + occurrences restantes).
 * 2. resteAVivreCents — flux de la période : revenus (réels + prévus)
 *    − dépenses réelles − charges prévues restantes − épargne prévue.
 *    Ne dépend pas du solde d'ouverture : c'est « ce que la période laisse ».
 * 3. margeJournaliereCents — reste à vivre réparti sur les jours
 *    restants. Le reste à vivre a déjà réservé les charges prévues
 *    restantes : les soustraire encore compterait double (jalon 3).
 *    Le solde d'ouverture, lui, n'y entre pas : un matelas sur le
 *    compte ne doit pas gonfler la marge quotidienne du mois.
 *
 * Confirmé par Manu : le héros « Budget prévisionnel » affiche le reste
 * à vivre, le solde prévisionnel en sous-ligne.
 */

export interface BudgetPeriod {
  start: CivilDate;
  end: CivilDate; // inclus
}

export interface BudgetSnapshot {
  period: BudgetPeriod;
  asOf: CivilDate;
  /** Solde réel du compte à `asOf` (faits uniquement). */
  currentBalanceCents: Cents;
  soldePrevisionnelCents: Cents;
  resteAVivreCents: Cents;
  margeJournaliereCents: Cents;
  /** Jours restants dans la période, aujourd'hui inclus. */
  remainingDays: number;
  /** Charges + transferts sortants encore prévus d'ici la fin de période. */
  remainingPlannedOutCents: Cents;
  /** Revenus encore prévus d'ici la fin de période. */
  remainingPlannedInCents: Cents;
  /** Rythme initial de la période (base du ratio météo). */
  initialDailyPaceCents: Cents;
  weather: WeatherLevel;
}

export type WeatherLabel =
  | 'Tempête' | 'Orage' | 'Pluie' | 'Éclaircie' | 'Soleil' | 'Grand soleil';

export interface WeatherLevel {
  label: WeatherLabel;
  icon: string;
  color: string;
  /** marge journalière / rythme initial ; null si rythme initial ≤ 0. */
  ratio: number | null;
}

export type WeatherThresholds=[number,number,number,number];
export const DEFAULT_WEATHER_THRESHOLDS:WeatherThresholds=[20,50,80,110];
export function validWeatherThresholds(value:unknown):value is WeatherThresholds{
 return Array.isArray(value)&&value.length===4&&value.every((n,i)=>typeof n==='number'&&Number.isFinite(n)&&n>0&&n<=1000&&(i===0||n>value[i-1]));
}
/** Seuils et couleurs repris de l'Apps Script (Constantes.html), audit §3.7. */
export function weatherForRatio(ratio: number | null, margeCents: Cents, thresholds:WeatherThresholds=DEFAULT_WEATHER_THRESHOLDS): WeatherLevel {
  if (margeCents < 0 || (ratio !== null && ratio < 0)) {
    return { label: 'Tempête', icon: '⛈️', color: '#f87171', ratio };
  }
  if (ratio === null) {
    // Pas de rythme initial exploitable (période sans revenu prévu…) :
    // on ne fabrique pas un ratio, on classe sur le signe de la marge.
    return margeCents === 0
      ? { label: 'Pluie', icon: '🌦️', color: '#ffb300', ratio }
      : { label: 'Éclaircie', icon: '⛅', color: '#00d4ff', ratio };
  }
  if (ratio < thresholds[0]/100) return { label: 'Orage', icon: '🌧️', color: '#ff7043', ratio };
  if (ratio < thresholds[1]/100) return { label: 'Pluie', icon: '🌦️', color: '#ffb300', ratio };
  if (ratio < thresholds[2]/100) return { label: 'Éclaircie', icon: '⛅', color: '#00d4ff', ratio };
  if (ratio < thresholds[3]/100) return { label: 'Soleil', icon: '🌤️', color: '#00ff88', ratio };
  return { label: 'Grand soleil', icon: '☀️', color: '#e5b13d', ratio };
}

export function computeBudgetSnapshot(
  input: ForecastInput,
  accountId: string,
  period: BudgetPeriod,
  asOf: CivilDate,
): BudgetSnapshot {
  const realizedIds = new Set(
    [...input.transactions, ...input.transfers]
      .map((x) => x.forecastOccurrenceId)
      .filter((x): x is string => Boolean(x)),
  );
  const occurrences = input.recurring
    .flatMap((f) => generateOccurrences(f, period.start, period.end))
    .filter((o) => !realizedIds.has(o.id));

  const inPeriod = (date: CivilDate) => date >= period.start && date <= period.end;

  // Flux réels de la période sur le compte.
  let realIn = 0;
  let realOut = 0; // positif = sorties
  for (const tx of input.transactions) {
    if (tx.accountId !== accountId || !inPeriod(tx.date)) continue;
    if (tx.amountCents >= 0) realIn += tx.amountCents;
    else realOut += -tx.amountCents;
  }
  for (const tr of input.transfers) {
    if (!inPeriod(tr.date)) continue;
    if (tr.fromAccountId === accountId) realOut += tr.amountCents;
    if (tr.toAccountId === accountId) realIn += tr.amountCents;
  }

  // Occurrences : toutes (pour le flux de période) et restantes (après asOf).
  let plannedIn = 0;
  let plannedOut = 0;
  let remainingIn = 0;
  let remainingOut = 0;
  for (const occ of occurrences) {
    let flow = 0; // signé, du point de vue du compte
    if (occ.kind === 'transfer') {
      if (occ.fromAccountId === accountId) flow = -Math.abs(occ.amountCents);
      else if (occ.toAccountId === accountId) flow = Math.abs(occ.amountCents);
    } else if (occ.accountId === accountId) {
      flow = occ.amountCents;
    }
    if (flow === 0) continue;
    if (flow > 0) plannedIn += flow; else plannedOut += -flow;
    // Une occurrence non réalisée, même datée d'aujourd'hui ou avant, est
    // encore attendue (en retard, pas annulée) : elle reste réservée.
    if (flow > 0) remainingIn += flow; else remainingOut += -flow;
  }

  const currentBalance = balanceAt(input, accountId, asOf);
  const soldePrevisionnel = currentBalance + remainingIn - remainingOut;
  const resteAVivre = realIn + plannedIn - realOut - plannedOut;

  const remainingDays = Math.max(1, inclusiveDays(asOf > period.start ? asOf : period.start, period.end));
  // Marge : le reste à vivre (déjà net des charges prévues restantes et
  // des dépenses réelles) réparti sur les jours restants.
  const marge = Math.floor(resteAVivre / remainingDays);

  const periodDays = Math.max(1, inclusiveDays(period.start, period.end));
  // Rythme initial : reste à vivre visé en début de période (revenus
  // réels + prévus − charges prévues), avant toute dépense réelle.
  // Inclure realIn est essentiel quand la paie est déjà reçue : sinon
  // le rythme initial s'effondre le jour de la paie (jalon 3).
  const initialBudget = realIn + plannedIn - plannedOut;
  const initialPace = Math.floor(initialBudget / periodDays);
  const ratio = initialPace > 0 ? marge / initialPace : null;

  return {
    period,
    asOf,
    currentBalanceCents: currentBalance,
    soldePrevisionnelCents: soldePrevisionnel,
    resteAVivreCents: resteAVivre,
    margeJournaliereCents: marge,
    remainingDays,
    remainingPlannedOutCents: remainingOut,
    remainingPlannedInCents: remainingIn,
    initialDailyPaceCents: initialPace,
    weather: weatherForRatio(ratio, marge),
  };
}

/** Écran Estimer : impact d'une dépense envisagée, sans rien enregistrer. */
export function estimateExpense(
  snapshot: BudgetSnapshot,
  amountCents: Cents,
): { newMargeJournaliereCents: Cents; newResteAVivreCents: Cents; weather: WeatherLevel } {
  if (amountCents < 0) throw new Error('Le montant à estimer est positif.');
  const newMarge = Math.floor(
    (snapshot.resteAVivreCents - amountCents) / snapshot.remainingDays,
  );
  const ratio = snapshot.initialDailyPaceCents > 0
    ? newMarge / snapshot.initialDailyPaceCents
    : null;
  return {
    newMargeJournaliereCents: newMarge,
    newResteAVivreCents: snapshot.resteAVivreCents - amountCents,
    weather: weatherForRatio(ratio, newMarge),
  };
}
