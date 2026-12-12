import type { Cents } from './money.ts';
import type { CivilDate } from './dates.ts';
import type { Account, SavingsRule } from './types.ts';

/**
 * Intérêts d'épargne réglementée, calculés par quinzaine (audit §3.4).
 *
 * Règles officielles (Livret A, LEP, LDDS) :
 * - 24 quinzaines par an, commençant le 1er et le 16 de chaque mois ;
 * - un versement produit des intérêts à partir de la quinzaine SUIVANTE ;
 * - un retrait cesse d'en produire à la fin de la quinzaine PRÉCÉDENTE ;
 * - capitalisation au 31 décembre ;
 * - aucun intérêt sur un solde négatif (impossible sur un livret).
 *
 * Le taux applicable à une quinzaine est celui en vigueur à son premier
 * jour (les changements de taux réglementés prennent effet un 1er).
 */

export interface DatedMovement {
  date: CivilDate;
  /** Signé : positif = versement, négatif = retrait. */
  amountCents: Cents;
}

export interface QuinzaineLine {
  /** Premier jour de la quinzaine (le 1er ou le 16). */
  start: CivilDate;
  productiveBalanceCents: Cents;
  rateBps: number;
  /** Intérêt de la quinzaine, en centimes non arrondis (arrondi à la capitalisation). */
  interestCentsRaw: number;
}

export interface YearInterest {
  year: number;
  /** Intérêts capitalisés au 31/12, arrondis au centime. */
  interestCents: Cents;
  lines: QuinzaineLine[];
}

/** Début de la quinzaine contenant la date. */
export function quinzaineStart(date: CivilDate): CivilDate {
  const day = Number(date.slice(8, 10));
  return `${date.slice(0, 8)}${day <= 15 ? '01' : '16'}`;
}

/** Début de la quinzaine suivant celle contenant la date. */
export function nextQuinzaineStart(date: CivilDate): CivilDate {
  const [y = 0, m = 0, d = 0] = date.split('-').map(Number);
  if (d <= 15) return `${date.slice(0, 8)}16`;
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return `${ny}-${String(nm).padStart(2, '0')}-01`;
}

/**
 * Date à partir de laquelle un mouvement devient productif (ou cesse de l'être) :
 * versement → quinzaine suivante ; retrait → début de sa quinzaine.
 */
export function productiveFrom(movement: DatedMovement): CivilDate {
  return movement.amountCents >= 0
    ? nextQuinzaineStart(movement.date)
    : quinzaineStart(movement.date);
}

/** Règle en vigueur à une date (dernière effectiveFrom ≤ date), sinon undefined. */
export function ruleAt(rules: SavingsRule[], date: CivilDate): SavingsRule | undefined {
  let best: SavingsRule | undefined;
  for (const rule of rules) {
    if (rule.effectiveFrom <= date && (!best || rule.effectiveFrom > best.effectiveFrom)) {
      best = rule;
    }
  }
  return best;
}

/**
 * Intérêts d'une année civile pour un compte rémunéré par quinzaine.
 * `openingBalanceCents` = solde au 1er janvier (intérêts de l'an passé
 * déjà capitalisés inclus). Les mouvements sont ceux de l'année ;
 * les mouvements antérieurs doivent être dans le solde d'ouverture.
 */
export function quinzaineInterestForYear(
  account: Account,
  year: number,
  openingBalanceCents: Cents,
  movements: DatedMovement[],
): YearInterest {
  const lines: QuinzaineLine[] = [];
  let totalRaw = 0;
  for (let month = 1; month <= 12; month++) {
    for (const day of [1, 16]) {
      const start = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const rule = ruleAt(account.savingsRules, start);
      const rateBps = rule && rule.interestMode === 'quinzaine' ? rule.rateBps : 0;
      let productive = openingBalanceCents;
      for (const mv of movements) {
        if (productiveFrom(mv) <= start) productive += mv.amountCents;
      }
      const base = Math.max(0, productive); // jamais d'intérêts négatifs
      const interestCentsRaw = (base * rateBps) / 10_000 / 24;
      totalRaw += interestCentsRaw;
      lines.push({ start, productiveBalanceCents: productive, rateBps, interestCentsRaw });
    }
  }
  return { year, interestCents: Math.round(totalRaw), lines };
}

// ---------------------------------------------------------------------------
// Plafonds de versements et débordement (audit §3.4)
// ---------------------------------------------------------------------------

export interface DepositResult {
  /** Part du versement acceptée sur le compte plafonné. */
  acceptedCents: Cents;
  /** Part refusée par le plafond, à rediriger (compte de débordement). */
  overflowCents: Cents;
  /** Solde après versement accepté. */
  newBalanceCents: Cents;
}

/**
 * Simule un versement sur un compte plafonné. Le plafond borne les
 * VERSEMENTS : si le solde le dépasse déjà grâce aux intérêts capitalisés,
 * tout nouveau versement déborde, mais on ne retire rien.
 */
export function applyDepositWithCeiling(
  balanceCents: Cents,
  depositCents: Cents,
  ceilingCents: Cents | undefined,
): DepositResult {
  if (depositCents <= 0) throw new Error('Un versement doit être positif.');
  if (ceilingCents === undefined) {
    return { acceptedCents: depositCents, overflowCents: 0, newBalanceCents: balanceCents + depositCents };
  }
  const room = Math.max(0, ceilingCents - balanceCents);
  const accepted = Math.min(room, depositCents);
  return {
    acceptedCents: accepted,
    overflowCents: depositCents - accepted,
    newBalanceCents: balanceCents + accepted,
  };
}
