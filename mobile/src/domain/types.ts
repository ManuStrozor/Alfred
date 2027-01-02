import {validateCommitment,type PocketCommitment} from './commitments.ts';
import { validRule, type CalendarSchedule } from './calendar.ts';
import type { Cents } from './money.ts';
import type { CivilDate } from './dates.ts';
import { assertCents } from './money.ts';
import { assertCivilDate } from './dates.ts';

/**
 * Modèle cible (audit §6). Principes non négociables :
 * - un compte est une DONNÉE configurable, pas du code (LEP/Livret A/CSL
 *   sont des modèles pré-remplis, cf. templates.ts) ;
 * - une pochette est un sous-compte VIRTUEL tenu par Alfred, rattaché à
 *   un compte principal de n'importe quelle banque (modèle des pockets
 *   Revolut, généralisé) : alimentée à la paie, elle réserve l'argent des
 *   prélèvements qui lui sont rattachés ; ce qui n'est dans aucune
 *   pochette sur le compte principal est le reste à vivre ;
 * - un transfert est typé, montant TOUJOURS positif, source → destination
 *   (correction du signe implicite d'épargne, audit §3.2) ;
 * - montants en centimes entiers, dates civiles ;
 * - aucune clôture destructive : les transactions sont permanentes, la
 *   période budgétaire n'est qu'un paramètre d'agrégation (audit §3.5).
 */

export type AccountType =
  | 'checking' // compte courant
  | 'regulated_savings' // Livret A, LEP, LDDS…
  | 'bank_savings' // CSL, livret bancaire, compte à terme…
  | 'cash' // espèces
  | 'investment'
  | 'debt'
  | 'other';

export type InterestMode = 'quinzaine' | 'monthly' | 'annual';

/** Règle de rémunération datée : changer le taux ne réécrit pas le passé. */
export interface SavingsRule {
  id: string;
  accountId: string;
  /** Taux annuel en points de base : 170 = 1,70 %. Entier, jamais de flottant. */
  rateBps: number;
  /** Date d'effet (incluse). */
  effectiveFrom: CivilDate;
  /** Plafond de VERSEMENTS en centimes ; les intérêts capitalisés peuvent le dépasser. */
  ceilingCents?: Cents;
  interestMode: InterestMode;
  /** 'dec31' pour l'épargne réglementée française. */
  capitalization: 'dec31' | 'monthly' | 'annual';
  /** Compte de débordement quand un versement dépasse le plafond. */
  overflowAccountId?: string;
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: string; // 'EUR' au MVP, champ présent pour ne pas le regretter
  institution?: string;
  ibanMasked?: string;
  /** Solde d'ouverture daté explicite (pas déguisé en mouvement). */
  openingBalanceCents: Cents;
  openingDate: CivilDate;
  color?: string;
  icon?: string;
  /** Épinglé sur l'écran Budget (cartes de comptes). */
  pinned?: boolean;
  excludedFromBudget?: boolean;
  archivedAt?: CivilDate;
  /** Règles datées, triées ou non ; le moteur trie. Vide = non rémunéré. */
  savingsRules: SavingsRule[];
}

/** Pochette / enveloppe budgétaire, distincte de tout compte. */
export const BUDGET_FREQUENCIES = ['once','weekly','monthly','yearly','goal'] as const;
export type BudgetFrequency = typeof BUDGET_FREQUENCIES[number];
export interface Pocket {
  commitment?: PocketCommitment;
  /** Rythme annoncé par l'utilisateur. Aucune réalimentation implicite. */
  budgetFrequency?: BudgetFrequency;
  schedule?: CalendarSchedule;
  /** Budget configuré, distinct du solde disponible et des allocations cumulées. */
  budgetCents?: Cents;
  id: string;
  name: string;
  color: string;
  icon?: string;
  parentId?: string;
  /**
   * Compte principal dont cette pochette est un sous-compte virtuel.
   * Indépendant de la banque : Revolut ou compte lambda sans pockets,
   * c'est Alfred qui tient la pochette. Absent = pochette globale.
   */
  accountId?: string;
  /**
   * Montant alimenté automatiquement à chaque paie (≥ 0), comme une
   * règle « dès que la paie arrive, mettre X € dans cette pochette ».
   * Absent/0 = pas d'alimentation automatique fixe ; les prélèvements
   * rattachés connus sont alors réservés à la paie (voir pockets.ts).
   */
  paydayFundingCents?: Cents;
  /**
   * Organismes / abonnements rattachés : motifs cherchés dans le libellé
   * et la contrepartie des prélèvements (ex. « EDF », « Netflix »).
   * Un débit qui matche puise dans cette pochette.
   */
  merchantPatterns?: string[];
  /** Objectif d'épargne de la pochette (ex. Vacances : 1 500 €). */
  targetCents?: Cents;
  archivedAt?: CivilDate;
}

/** « Mettre de côté » dans une pochette : intention, pas mouvement bancaire. */
export interface PocketAllocation {
  id: string;
  pocketId: string;
  date: CivilDate;
  amountCents: Cents; // positif = on alloue, négatif = on désalloue
  note?: string;
  /** 'payday' = alimentation automatique à la paie (id déterministe, idempotent). */
  source?: 'manual' | 'payday';
  /** Mois financé par la paie qui a alimenté (source 'payday'). */
  fundsMonth?: string;
}

export type TransactionSource = 'manual' | 'bank' | 'import_file' | 'adjustment';
export type TransactionStatus = 'pending' | 'booked';

/** Affectation (partielle possible) d'une dépense à une pochette. */
export interface PocketAssignment {
  pocketId: string;
  amountCents: Cents; // positif, part de la dépense imputée à la pochette
  goalTransfer?: boolean; // transfert d’épargne confirmé et associé, distinct des anciennes dépenses
  retroactiveDue?: CivilDate; // première échéance explicitement rapprochée malgré une date antérieure à l’activation
}

export interface Transaction {
  id: string;
  accountId: string;
  date: CivilDate;
  valueDate?: CivilDate;
  /** Signé : positif = revenu, négatif = dépense. Jamais un transfert. */
  amountCents: Cents;
  label: string;
  rawLabel?: string;
  counterparty?: string;
  categoryId?: string;
  pocketAssignments: PocketAssignment[];
  note?: string;
  source: TransactionSource;
  /** Identifiant fournisseur bancaire : clé de déduplication n°1 (audit §3.9). */
  externalId?: string;
  status: TransactionStatus;
  /** Rapprochement : occurrence prévue que cette transaction réalise. */
  forecastOccurrenceId?: string;
  /**
   * Paie confirmée par l'utilisateur (déclarée, ou détection bancaire
   * confirmée). Une paie bancaire non confirmée ne bascule jamais la
   * période en silence : elle n'est qu'une candidate (voir period.ts).
   */
  payConfirmed?: boolean;
}

/**
 * Transfert entre comptes : montant toujours positif.
 * Le moteur en déduit les deux flux (−source, +destination).
 */
export interface Transfer {
  id: string;
  fromAccountId: string;
  toAccountId: string;
  date: CivilDate;
  amountCents: Cents; // > 0, toujours
  label: string;
  forecastOccurrenceId?: string;
}

export type ForecastKind = 'income' | 'expense' | 'transfer';

/** Prévision récurrente v2 (audit §6.5) : jour du mois, fréquence réelle. */
export type ForecastBudgetRule='Besoins'|'Envies'|'Épargne'|'Dette';
export interface RecurringForecast {
  budgetRule?:ForecastBudgetRule;
  id: string;
  label: string;
  kind: ForecastKind;
  /** Positif pour un transfert ; signé pour revenu/dépense selon kind. */
  amountCents: Cents;
  /** Compte concerné (income/expense). */
  accountId?: string;
  /** Transfert uniquement. */
  fromAccountId?: string;
  toAccountId?: string;
  categoryId?: string;
  pocketId?: string;
  /** Tous les N mois (1 = mensuel, 3 = trimestriel, 12 = annuel). */
  intervalMonths: number;
  /** Jour du mois visé (borné en fin de mois). Défaut : jour de startDate. */
  dayOfMonth?: number;
  startDate: CivilDate;
  endDate?: CivilDate;
  /** Mois actifs 1-12 (ex. [1, 9] pour une charge bi-annuelle). */
  activeMonths?: number[];
  /** Indexation annuelle en points de base (loyer +2 % = 200). */
  annualIndexationBps?: number;
}

/** Une occurrence datée d'une prévision récurrente, rapprochable. */
export interface ForecastOccurrence {
  id: string; // `${forecastId}@${date}` — stable, sert au rapprochement
  forecastId: string;
  date: CivilDate;
  kind: ForecastKind;
  amountCents: Cents;
  accountId?: string;
  fromAccountId?: string;
  toAccountId?: string;
  pocketId?: string;
  label: string;
}

// ---------------------------------------------------------------------------
// Validation — erreurs explicites, jamais de convention silencieuse
// ---------------------------------------------------------------------------

export function validateTransfer(t: Transfer): Transfer {
  assertCivilDate(t.date, 'date du transfert');
  assertCents(t.amountCents, 'montant du transfert');
  if (t.amountCents <= 0) {
    throw new Error(
      `Un transfert a toujours un montant positif (source → destination), reçu : ${t.amountCents}. ` +
        'Pour retirer de l’épargne, inverse source et destination.',
    );
  }
  if (t.fromAccountId === t.toAccountId) {
    throw new Error('Transfert impossible : source et destination identiques.');
  }
  return t;
}

export function validateAccount(a: Account): Account {
  assertCivilDate(a.openingDate, 'date d’ouverture');
  assertCents(a.openingBalanceCents, 'solde d’ouverture');
  for (const rule of a.savingsRules) {
    assertCivilDate(rule.effectiveFrom, 'date d’effet du taux');
    if (!Number.isSafeInteger(rule.rateBps) || rule.rateBps < 0) {
      throw new Error(`Taux invalide en points de base : ${rule.rateBps}`);
    }
    if (rule.ceilingCents !== undefined) assertCents(rule.ceilingCents, 'plafond');
  }
  return a;
}

export function validateTransaction(tx: Transaction): Transaction {
  assertCivilDate(tx.date, 'date de transaction');
  assertCents(tx.amountCents, 'montant de transaction');
  if (tx.amountCents === 0) {
    // Une ligne bancaire comptabilisée peut être à zéro (contrôle, mouvement neutre).
    // Conservée avec sa référence pour la continuité et la déduplication du relevé,
    // elle ne peut réaliser ni dépense, ni prévision, ni paie.
    if (tx.source !== 'bank' || tx.status !== 'booked' ||
        typeof tx.externalId !== 'string' || !tx.externalId.trim() ||
        tx.pocketAssignments.length !== 0 || tx.forecastOccurrenceId || tx.payConfirmed) {
      throw new Error('Transaction à 0 centime : probablement une erreur de saisie.');
    }
    return tx;
  }
  for(const p of tx.pocketAssignments)if(p.retroactiveDue!==undefined)assertCivilDate(p.retroactiveDue,'échéance rapprochée');
  const assigned = tx.pocketAssignments.reduce((s, p) => s + p.amountCents, 0);
  if (assigned < 0 || assigned > Math.abs(tx.amountCents)) {
    throw new Error('Affectations aux pochettes supérieures au montant de la transaction.');
  }
  return tx;
}

export function validatePocketAllocation(a: PocketAllocation): PocketAllocation {
  assertCivilDate(a.date, "date d'allocation");
  assertCents(a.amountCents, "montant d'allocation");
  if (a.amountCents === 0) throw new Error('Allocation à 0 centime : probablement une erreur de saisie.');
  if (!a.pocketId) throw new Error('Allocation sans pochette.');
  if (a.source === 'payday' && a.amountCents < 0) {
    throw new Error('Une alimentation de paie est positive.');
  }
  return a;
}

export function validateRecurringForecast(f: RecurringForecast): RecurringForecast {
  if(f.budgetRule!==undefined&&(f.kind!=='expense'||!f.id.startsWith('flow-')||f.pocketId||!['Besoins','Envies','Épargne','Dette'].includes(f.budgetRule)))throw Error('Règle budgétaire de prévision invalide.');
  assertCivilDate(f.startDate, 'date de début de la prévision');
  if (f.endDate) {
    assertCivilDate(f.endDate, 'date de fin de la prévision');
    if (f.endDate < f.startDate) throw new Error('Prévision : fin avant le début.');
  }
  assertCents(f.amountCents, 'montant de la prévision');
  if (!f.label.trim()) throw new Error('Prévision sans libellé.');
  if (!Number.isInteger(f.intervalMonths) || f.intervalMonths < 1 || f.intervalMonths > 24) {
    throw new Error(`Fréquence invalide (mois) : ${f.intervalMonths}`);
  }
  if (f.dayOfMonth !== undefined
    && (!Number.isInteger(f.dayOfMonth) || f.dayOfMonth < 1 || f.dayOfMonth > 31)) {
    throw new Error(`Jour du mois invalide : ${f.dayOfMonth}`);
  }
  if (f.activeMonths) {
    for (const m of f.activeMonths) {
      if (!Number.isInteger(m) || m < 1 || m > 12) throw new Error(`Mois actif invalide : ${m}`);
    }
  }
  if (f.kind === 'transfer') {
    if (f.amountCents <= 0) throw new Error('Un transfert prévu a toujours un montant positif.');
    if (!f.fromAccountId || !f.toAccountId) throw new Error('Transfert prévu : source et destination requises.');
    if (f.fromAccountId === f.toAccountId) throw new Error('Transfert prévu : source et destination identiques.');
  } else {
    if (!f.accountId) throw new Error('Prévision : compte requis.');
    if (f.kind === 'income' && f.amountCents <= 0) throw new Error('Un revenu prévu est positif.');
    if (f.kind === 'expense' && f.amountCents >= 0) throw new Error('Une dépense prévue est négative (signe explicite).');
  }
  return f;
}

export function validatePocket(pocket: Pocket): Pocket {
  if(pocket.commitment){validateCommitment(pocket.commitment);if(pocket.budgetFrequency!==pocket.commitment.frequency||pocket.schedule||!pocket.accountId)throw Error("Engagement et pochette incompatibles.");}
  if(pocket.budgetFrequency==='goal' && (!pocket.accountId || assertCents(pocket.targetCents??0)<=0 || pocket.schedule))throw Error('Un objectif exige un compte et une cible positive.');
  if(pocket.schedule){assertCivilDate(pocket.schedule.since);if(!validRule(pocket.schedule.rule,pocket.budgetFrequency))throw Error("Fréquence et calendrier incompatibles.");}
  if (pocket.budgetCents !== undefined && assertCents(pocket.budgetCents) < 0) throw Error("Budget négatif.");
  if (pocket.budgetFrequency && !BUDGET_FREQUENCIES.includes(pocket.budgetFrequency))
    throw new Error('Fréquence de pochette inconnue.');
  if (!pocket.id) throw new Error('Pochette sans identifiant.');
  if (!pocket.name.trim()) throw new Error('Pochette sans nom.');
  if (!pocket.color) throw new Error('Pochette sans couleur.');
  if (pocket.paydayFundingCents !== undefined) {
    assertCents(pocket.paydayFundingCents, "montant d'alimentation à la paie");
    if (pocket.paydayFundingCents < 0) {
      throw new Error("Le montant alimenté à la paie ne peut pas être négatif.");
    }
  }
  for (const pattern of pocket.merchantPatterns ?? []) {
    if (!pattern.trim()) throw new Error('Motif de prélèvement vide dans une pochette.');
  }
  return pocket;
}
