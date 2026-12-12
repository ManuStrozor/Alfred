import type { ForecastInput } from '../domain/forecast';
import { ACCOUNT_TEMPLATES, defaultPockets } from '../domain/templates';
import type { Pocket, PocketAllocation } from '../domain/types';

/**
 * DONNÉES FICTIVES DE DÉMONSTRATION — aucun montant réel, aucun secret.
 * Elles servent uniquement à faire vivre les écrans tant que SQLite
 * n'est pas branché. À supprimer quand la persistance arrive.
 */

const checking = ACCOUNT_TEMPLATES.find((t) => t.id === 'checking')!
  .build('cc', '2027-01-01', 'Compte courant (démo)');
checking.openingBalanceCents = 145_000;

const livretA = ACCOUNT_TEMPLATES.find((t) => t.id === 'livret-a')!
  .build('la', '2027-01-01');
livretA.openingBalanceCents = 850_000;

const lep = ACCOUNT_TEMPLATES.find((t) => t.id === 'lep')!
  .build('lep', '2027-01-01');
lep.openingBalanceCents = 320_000;

export const sampleInput: ForecastInput = {
  accounts: [checking, livretA, lep],
  transactions: [
    {
      id: 'demo-tx-1', accountId: 'cc', date: '2027-01-03', amountCents: -6_420,
      label: 'Courses (démo)', source: 'manual', status: 'booked',
      pocketAssignments: [{ pocketId: 'pocket-besoins', amountCents: 6_420 }],
    },
    {
      id: 'demo-tx-2', accountId: 'cc', date: '2027-01-04', amountCents: -2_900,
      label: 'Restaurant (démo)', source: 'manual', status: 'booked',
      pocketAssignments: [{ pocketId: 'pocket-envies', amountCents: 2_900 }],
    },
  ],
  transfers: [],
  recurring: [
    {
      id: 'demo-salaire', label: 'Salaire (démo)', kind: 'income', amountCents: 210_000,
      accountId: 'cc', intervalMonths: 1, dayOfMonth: 1, startDate: '2027-01-01',
    },
    {
      id: 'demo-loyer', label: 'Loyer (démo)', kind: 'expense', amountCents: -85_000,
      accountId: 'cc', intervalMonths: 1, dayOfMonth: 5, startDate: '2027-01-05',
      pocketId: 'pocket-besoins',
    },
    {
      id: 'demo-epargne', label: 'Versement Livret A (démo)', kind: 'transfer',
      amountCents: 25_000, fromAccountId: 'cc', toAccountId: 'la',
      intervalMonths: 1, dayOfMonth: 6, startDate: '2027-01-06',
      pocketId: 'pocket-epargne',
    },
  ],
};

export const samplePockets: Pocket[] = defaultPockets();

export const sampleAllocations: PocketAllocation[] = [
  { id: 'demo-alloc-1', pocketId: 'pocket-besoins', date: '2027-01-01', amountCents: 120_000 },
  { id: 'demo-alloc-2', pocketId: 'pocket-envies', date: '2027-01-01', amountCents: 40_000 },
];
