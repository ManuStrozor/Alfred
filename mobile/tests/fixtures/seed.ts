import type { CivilDate } from '../../src/domain/dates.ts';
import { addMonths, dateInMonth, monthKeyOf } from '../../src/domain/dates.ts';
import { ACCOUNT_TEMPLATES, defaultPockets } from './templates.ts';
import type { AlfredData } from '../../src/data/repositories.ts';

/**
 * Seed de DÉMONSTRATION, 100 % fictif, appliqué une seule fois si la base
 * locale est vide. Tout est marqué « (démo) » et daté du mois courant pour
 * que les écrans montrent quelque chose de sensé au premier lancement.
 * Remplaçable : supprimer l'appli / vider la base, ou brancher la
 * migration Sheets (jalon suivant), le fera disparaître.
 */
export function buildDemoSeed(today: CivilDate): AlfredData {
  const month = monthKeyOf(today);
  const d = (day: number) => dateInMonth(month, day);
  const tpl = (id: string) => ACCOUNT_TEMPLATES.find((t) => t.id === id)!;

  const checking = tpl('checking').build('demo-cc', d(1), 'Compte courant (démo)');
  checking.openingBalanceCents = 145_000;
  const livretA = tpl('livret-a').build('demo-la', d(1), 'Livret A (démo)');
  livretA.openingBalanceCents = 850_000;
  const lep = tpl('lep').build('demo-lep', d(1), 'LEP (démo)');
  lep.openingBalanceCents = 320_000;

  return {
    accounts: [checking, livretA, lep],
    pockets: defaultPockets().map((pocket) => ({
      ...pocket,
      accountId: 'demo-cc',
      paydayFundingCents: pocket.id === 'pocket-besoins' ? 85_000
        : pocket.id === 'pocket-envies' ? 20_000
        : pocket.id === 'pocket-epargne' ? 25_000 : undefined,
      merchantPatterns: pocket.id === 'pocket-besoins' ? ['Loyer (démo)'] : undefined,
    })),
    allocations: [
      { id: 'demo-alloc-1', pocketId: 'pocket-besoins', date: d(1), amountCents: 120_000 },
      { id: 'demo-alloc-2', pocketId: 'pocket-envies', date: d(1), amountCents: 40_000 },
    ],
    transactions: [
      {
        id: 'demo-tx-1', accountId: 'demo-cc', date: d(3), amountCents: -6_420,
        label: 'Courses (démo)', source: 'manual', status: 'booked',
        pocketAssignments: [{ pocketId: 'pocket-besoins', amountCents: 6_420 }],
      },
      {
        id: 'demo-tx-2', accountId: 'demo-cc', date: d(4), amountCents: -2_900,
        label: 'Restaurant (démo)', source: 'manual', status: 'booked',
        pocketAssignments: [{ pocketId: 'pocket-envies', amountCents: 2_900 }],
      },
    ],
    transfers: [],
    recurring: [
      {
        // Prévision salaire de DÉMO uniquement (aucun jour de paie par
        // défaut dans l'appli : déclaration ou détection confirmée).
        id: 'demo-salaire', label: 'Salaire (démo)', kind: 'income', amountCents: 210_000,
        accountId: 'demo-cc', intervalMonths: 1,
        startDate: dateInMonth(addMonths(month, -1), 25),
      },
      {
        id: 'demo-loyer', label: 'Loyer (démo)', kind: 'expense', amountCents: -85_000,
        accountId: 'demo-cc', intervalMonths: 1, dayOfMonth: 5, startDate: d(5),
        pocketId: 'pocket-besoins',
      },
      {
        id: 'demo-epargne', label: 'Versement Livret A (démo)', kind: 'transfer',
        amountCents: 25_000, fromAccountId: 'demo-cc', toAccountId: 'demo-la',
        intervalMonths: 1, dayOfMonth: 6, startDate: d(6),
        pocketId: 'pocket-epargne',
      },
    ],
  };
}
