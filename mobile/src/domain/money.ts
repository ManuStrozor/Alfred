/**
 * Argent : centimes entiers partout (base, moteur, API).
 * Le formatage n'existe qu'à l'affichage. Aucun flottant ne circule
 * dans le domaine — c'est la correction directe du §3.10 de l'audit.
 */

/** Montant en centimes, entier signé. 1234 = 12,34 €. */
export type Cents = number;

export function assertCents(value: number, label = 'montant'): Cents {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${label} doit être un entier de centimes, reçu : ${value}`);
  }
  return value;
}

/** Conversion d'entrée utilisateur (euros décimaux) vers centimes, arrondi au centime. */
export function eurosToCents(euros: number): Cents {
  if (!Number.isFinite(euros)) throw new Error(`montant invalide : ${euros}`);
  return Math.round(euros * 100);
}

export function centsToEuros(cents: Cents): number {
  return assertCents(cents) / 100;
}

/** Formatage d'affichage uniquement, ex. « 1 234,56 € » / « −42,00 € ». */
export function formatEUR(cents: Cents, opts?: { hideCents?: boolean }): string {
  assertCents(cents);
  const sign = cents < 0 ? '−' : '';
  const abs = Math.abs(cents);
  const euros = Math.floor(abs / 100);
  const rest = abs % 100;
  const grouped = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  if (opts?.hideCents) return `${sign}${grouped} €`;
  return `${sign}${grouped},${String(rest).padStart(2, '0')} €`;
}
