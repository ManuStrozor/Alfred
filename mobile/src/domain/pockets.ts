import type { Cents } from './money.ts';
import type { Pocket, PocketAllocation, Transaction } from './types.ts';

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
