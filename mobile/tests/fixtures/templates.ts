import type { Account, Pocket } from '../../src/domain/types.ts';
import type { CivilDate } from '../../src/domain/dates.ts';

/**
 * Modèles de comptes : LEP / Livret A / CSL ne sont plus du code,
 * ce sont des valeurs pré-remplies, modifiables après création.
 * Taux vérifiés le 2026-12-12 (audit) : Livret A 1,70 % depuis le
 * 2026-08-01, plafond de versements 22 950 € ; LEP 2,50 %, plafond
 * 10 000 € ; intérêts par quinzaine, capitalisation au 31 décembre.
 * Ces valeurs vieilliront : c'est pour cela que le taux est daté et
 * éditable, pas une constante du moteur.
 */

export interface AccountTemplate {
  id: string;
  label: string;
  description: string;
  build: (id: string, openingDate: CivilDate, name?: string) => Account;
}

function savings(
  id: string,
  openingDate: CivilDate,
  name: string,
  type: Account['type'],
  rateBps: number,
  effectiveFrom: CivilDate,
  ceilingCents: number | undefined,
  color: string,
): Account {
  return {
    id,
    name,
    type,
    currency: 'EUR',
    openingBalanceCents: 0,
    openingDate,
    color,
    pinned: true,
    savingsRules: [
      {
        id: `${id}-rule-1`,
        accountId: id,
        rateBps,
        effectiveFrom,
        ceilingCents,
        interestMode: 'quinzaine',
        capitalization: 'dec31',
      },
    ],
  };
}

export const ACCOUNT_TEMPLATES: AccountTemplate[] = [
  {
    id: 'checking',
    label: 'Compte courant',
    description: 'Compte principal, manuel ou connecté à une banque plus tard.',
    build: (id, openingDate, name = 'Compte courant') => ({
      id, name, type: 'checking', currency: 'EUR',
      openingBalanceCents: 0, openingDate, color: '#00d4ff', pinned: true, savingsRules: [],
    }),
  },
  {
    id: 'livret-a',
    label: 'Livret A',
    description: '1,70 % depuis le 01/08/2026, plafond de versements 22 950 €, quinzaine.',
    build: (id, openingDate, name = 'Livret A') =>
      savings(id, openingDate, name, 'regulated_savings', 170, '2026-08-01', 2_295_000, '#00ff88'),
  },
  {
    id: 'lep',
    label: 'LEP',
    description: '2,50 %, plafond de versements 10 000 €, quinzaine.',
    build: (id, openingDate, name = 'LEP') =>
      savings(id, openingDate, name, 'regulated_savings', 250, '2026-08-01', 1_000_000, '#b24bff'),
  },
  {
    id: 'ldds',
    label: 'LDDS',
    description: 'Même mécanique que le Livret A, plafond de versements 12 000 €.',
    build: (id, openingDate, name = 'LDDS') =>
      savings(id, openingDate, name, 'regulated_savings', 170, '2026-08-01', 1_200_000, '#22d3ee'),
  },
  {
    id: 'csl',
    label: 'Compte sur livret',
    description: 'Épargne bancaire libre : taux et plafond à renseigner.',
    build: (id, openingDate, name = 'Compte sur livret') =>
      savings(id, openingDate, name, 'bank_savings', 0, openingDate, undefined, '#ffb300'),
  },
  {
    id: 'cash',
    label: 'Espèces',
    description: 'Argent liquide, suivi manuel.',
    build: (id, openingDate, name = 'Espèces') => ({
      id, name, type: 'cash', currency: 'EUR',
      openingBalanceCents: 0, openingDate, color: '#ffff78', savingsRules: [],
    }),
  },
  {
    id: 'other',
    label: 'Autre compte',
    description: 'Tout le reste : investissement, dette, compte à terme…',
    build: (id, openingDate, name = 'Autre compte') => ({
      id, name, type: 'other', currency: 'EUR',
      openingBalanceCents: 0, openingDate, color: '#818cf8', savingsRules: [],
    }),
  },
];

/**
 * Les 4 anciennes règles deviennent des pochettes par défaut,
 * renommables et extensibles. « Dette » reçoit enfin sa couleur
 * (elle tombait en gris dans l'Apps Script, audit §2.4).
 */
export function defaultPockets(): Pocket[] {
  return [
    { id: 'pocket-besoins', name: 'Besoins', color: '#00d4ff' },
    { id: 'pocket-envies', name: 'Envies', color: '#ffff78' },
    { id: 'pocket-epargne', name: 'Épargne', color: '#00ff88' },
    { id: 'pocket-dette', name: 'Dette', color: '#ff2d78' },
  ];
}
