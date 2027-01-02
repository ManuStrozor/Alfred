import type { Cents } from './money.ts';
import type { CivilDate, MonthKey } from './dates.ts';
import type {
  Pocket, PocketAllocation, RecurringForecast, Transaction,
} from './types.ts';
import { generateOccurrences } from './forecast.ts';

/**
 * Pochettes : solde = allocations − dépenses affectées.
 * Aucun lien avec un solde bancaire : une pochette peut être « pleine »
 * alors que le compte est à découvert, et l'UI devra le montrer.
 */

export function pocketBalance(
  pocketId: string,
  allocations: PocketAllocation[],
  transactions: Transaction[],
): Cents {
  let balance = 0;
  for (const alloc of allocations) {
    if (alloc.pocketId === pocketId) balance += alloc.amountCents;
  }
  for (const tx of transactions) {
    for (const assignment of tx.pocketAssignments) {
      if (assignment.pocketId === pocketId) balance -= assignment.amountCents;
    }
  }
  return balance;
}

export interface DonutSlice {
  pocketId: string;
  label: string;
  color: string;
  amountCents: Cents;
  /** Part du total, 0..1. */
  share: number;
}

/**
 * Donut « Répartition du budget » : dépenses de la période par pochette.
 * Les dépenses non affectées forment une part « Non classé » explicite
 * plutôt que d'être forcées dans Envies comme l'import actuel.
 */
export function donutByPocket(
  pockets: Pocket[],
  transactions: Transaction[],
  from: string,
  to: string,
): DonutSlice[] {
  const totals = new Map<string, Cents>();
  let unassigned = 0;
  for (const tx of transactions) {
    if (tx.date < from || tx.date > to || tx.amountCents >= 0) continue;
    const expense = -tx.amountCents;
    const assigned = tx.pocketAssignments.reduce((s, a) => s + a.amountCents, 0);
    for (const a of tx.pocketAssignments) {
      totals.set(a.pocketId, (totals.get(a.pocketId) ?? 0) + a.amountCents);
    }
    unassigned += expense - assigned;
  }
  const slices: DonutSlice[] = pockets
    .map((p) => ({
      pocketId: p.id,
      label: p.name,
      color: p.color,
      amountCents: totals.get(p.id) ?? 0,
      share: 0,
    }))
    .filter((s) => s.amountCents > 0);
  if (unassigned > 0) {
    slices.push({
      pocketId: '__unassigned__', label: 'Non classé', color: '#64748b',
      amountCents: unassigned, share: 0,
    });
  }
  const total = slices.reduce((s, x) => s + x.amountCents, 0);
  for (const slice of slices) slice.share = total > 0 ? slice.amountCents / total : 0;
  return slices.sort((a, b) => b.amountCents - a.amountCents);
}

/**
 * Modèle pochette-sous-compte (décision Manu, 2026-12-12), généralisé
 * des pockets Revolut à n'importe quelle banque :
 * - autant de pochettes que voulu, chacune rattachée à un compte
 *   principal (ou globale) ;
 * - à la paie, chaque pochette est alimentée automatiquement du montant
 *   configuré ; à défaut de montant fixe, Alfred réserve la somme des
 *   prélèvements récurrents rattachés connus pour la période, pour que
 *   les frais fixes soient couverts dès le début ;
 * - un abonnement / organisme rattaché à une pochette y puise ses
 *   débits (affectation automatique par motif marchand) ;
 * - ce qui reste sur le compte principal hors pochettes est le reste
 *   à vivre : il diminue au fil des dépenses non réservées, et les
 *   obligations déjà réservées ne peuvent pas le faire passer en
 *   découvert surprise.
 */

export function normalizeMerchant(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Mots ou expressions entiers : « Free » ne correspond pas à « freelance ». */
export function pocketMatches(tx: Pick<Transaction,'accountId'|'label'|'counterparty'|'rawLabel'|'categoryId'>&{date?:string}, pockets:Pocket[]) {
  const values = [tx.label, tx.counterparty, tx.rawLabel, tx.categoryId].map(v=>' '+normalizeMerchant(v??'')+' ');
  return pockets.filter(p=>!p.archivedAt && (!p.accountId || p.accountId===tx.accountId) && (!p.commitment||!tx.date||tx.date>=(p.commitment.since??p.commitment.rates[0]!.from))).flatMap(p=>{
    const term = (p.merchantPatterns??[]).find(w=>{
      const token=normalizeMerchant(w);
      return !!token && values.some(v=>v.includes(' '+token+' '));
    });
    return term ? [{pocket:p, term}] : [];
  });
}
export function matchPocketForTransaction(tx:Transaction,pockets:Pocket[]):Pocket|undefined {
  const candidates=tx.amountCents<0?pocketMatches(tx,pockets):[];
  return candidates.length===1 ? candidates[0]?.pocket : undefined;
}

/**
 * Affecte automatiquement un débit à sa pochette rattachée, s'il n'a
 * pas déjà d'affectation. Le débit puise alors dans la pochette.
 */
export function assignTransactionToPocket(
  tx: Transaction,
  pockets: Pocket[],
): Transaction {
  if (tx.amountCents >= 0 || tx.pocketAssignments.length > 0) return tx;
  const pocket = matchPocketForTransaction(tx, pockets);
  if (!pocket) return tx;
  return {
    ...tx,
    pocketAssignments: [{ pocketId: pocket.id, amountCents: -tx.amountCents }],
  };
}

export interface PaydayAllocationPlan {
  /** Allocations à créer (id déterministe par mois financé + pochette). */
  allocations: PocketAllocation[];
  /** Total réservé dans les pochettes à cette paie. */
  totalReservedCents: Cents;
  /** Paie − réservé : ce qui reste libre sur le compte principal. */
  resteAVivreCents: Cents;
  /** Réservé > paie : les obligations dépassent la paie, à signaler. */
  shortfallCents: Cents;
  /** Détail par pochette : montant fixe configuré vs prélèvements connus. */
  lines: {
    pocketId: string;
    configuredCents: Cents;
    knownDebitsCents: Cents;
    allocatedCents: Cents;
  }[];
}

/**
 * Plan d'alimentation des pochettes à la réception de la paie.
 * Idempotent : relancer pour le même mois financé ne recrée rien
 * (les allocations 'payday' déjà présentes sont exclues du plan mais
 * comptées dans le total réservé).
 */
export function planPaydayAllocations(input: {
  pockets: Pocket[];
  recurring: RecurringForecast[];
  existingAllocations: PocketAllocation[];
  accountId: string;
  payAmountCents: Cents;
  payDate: CivilDate;
  fundsMonth: MonthKey;
  /** Période financée, pour réserver les prélèvements rattachés connus. */
  periodStart: CivilDate;
  periodEnd: CivilDate;
}): PaydayAllocationPlan {
  const lines: PaydayAllocationPlan['lines'] = [];
  const allocations: PocketAllocation[] = [];
  let totalReserved = 0;

  for (const pocket of input.pockets) {
    if (pocket.archivedAt) continue;
    if (pocket.accountId && pocket.accountId !== input.accountId) continue;
    // Prélèvements récurrents rattachés à la pochette, dus sur la période.
    let knownDebits = 0;
    for (const forecast of input.recurring) {
      if (forecast.pocketId !== pocket.id) continue;
      if (forecast.kind === 'income') continue;
      if (forecast.kind === 'expense' && forecast.accountId !== input.accountId) continue;
      if (forecast.kind === 'transfer' && forecast.fromAccountId !== input.accountId) continue;
      for (const occ of generateOccurrences(forecast, input.periodStart, input.periodEnd)) {
        knownDebits += Math.abs(occ.amountCents);
      }
    }
    const configured = pocket.paydayFundingCents ?? 0;
    // Le montant configuré fait foi ; sans montant fixe, on réserve les
    // frais fixes connus. Si les débits connus dépassent le montant
    // configuré, on réserve les débits : pas de découvert surprise.
    const target = Math.max(configured, knownDebits);
    if (target <= 0) continue;
    lines.push({
      pocketId: pocket.id,
      configuredCents: configured,
      knownDebitsCents: knownDebits,
      allocatedCents: target,
    });
    totalReserved += target;
    const id = `payday-${input.fundsMonth}-${pocket.id}`;
    if (!input.existingAllocations.some((a) => a.id === id)) {
      allocations.push({
        id,
        pocketId: pocket.id,
        date: input.payDate,
        amountCents: target,
        source: 'payday',
        fundsMonth: input.fundsMonth,
        note: 'Alimentation automatique à la paie',
      });
    }
  }

  return {
    allocations,
    totalReservedCents: totalReserved,
    resteAVivreCents: input.payAmountCents - totalReserved,
    shortfallCents: Math.max(0, totalReserved - input.payAmountCents),
    lines,
  };
}

export interface PocketReserveSummary {
  /** Solde de chaque pochette du compte (allocations − débits affectés). */
  balances: { pocketId: string; balanceCents: Cents }[];
  /** Total réservé dans les pochettes. */
  totalReservedCents: Cents;
  /**
   * Solde du compte principal − réservé : le reste à vivre réel.
   * Les débits rattachés diminuent compte et pochette ensemble, donc
   * ne touchent pas cette grandeur ; seules les dépenses libres la
   * font diminuer vers zéro.
   */
  unallocatedCents: Cents;
}

export function pocketReserveSummary(input: {
  accountId: string;
  accountBalanceCents: Cents;
  pockets: Pocket[];
  allocations: PocketAllocation[];
  transactions: Transaction[];
}): PocketReserveSummary {
  const balances = input.pockets
    .filter((p) => !p.archivedAt && (!p.accountId || p.accountId === input.accountId))
    .map((p) => ({
      pocketId: p.id,
      balanceCents: pocketBalance(p.id, input.allocations, input.transactions),
    }));
  const totalReserved = balances.reduce((s, b) => s + Math.max(0, b.balanceCents), 0);
  return {
    balances,
    totalReservedCents: totalReserved,
    unallocatedCents: input.accountBalanceCents - totalReserved,
  };
}
