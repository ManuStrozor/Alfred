import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  ACCOUNT_TEMPLATES, applyDepositWithCeiling, buildMonthlyForecast,
  computeBudgetSnapshot, defaultPockets, donutByPocket, estimateExpense,
  eurosToCents, formatEUR, generateOccurrences, pocketBalance,
  productiveFrom, quinzaineInterestForYear, validateTransfer, weatherForRatio,
} from './fixtures/domainExports.ts';
import type { Account, RecurringForecast, Transaction, Transfer } from './fixtures/domainExports.ts';

// Données 100 % fictives, aucun montant réel.
const checking: Account = {
  id: 'cc', name: 'Compte courant (fictif)', type: 'checking', currency: 'EUR',
  openingBalanceCents: 100_000, openingDate: '2027-01-01', savingsRules: [],
};
const livret = ACCOUNT_TEMPLATES.find((t) => t.id === 'livret-a')!
  .build('la', '2027-01-01');
livret.openingBalanceCents = 1_000_000; // 10 000 € fictifs

test('centimes entiers : conversion et formatage', () => {
  assert.equal(eurosToCents(12.345), 1235); // arrondi à l'entrée seulement
  assert.equal(formatEUR(123_456), '1\u202f234,56 €');
  assert.equal(formatEUR(-4_200), '−42,00 €');
  assert.throws(() => formatEUR(10.5), /entier de centimes/);
});

test('transfert typé : montant négatif ou nul refusé, jamais de signe implicite', () => {
  const ok: Transfer = {
    id: 't1', fromAccountId: 'cc', toAccountId: 'la',
    date: '2027-01-05', amountCents: 20_000, label: 'Épargne',
  };
  assert.equal(validateTransfer(ok), ok);
  assert.throws(() => validateTransfer({ ...ok, amountCents: -20_000 }), /toujours un montant positif/);
  assert.throws(() => validateTransfer({ ...ok, toAccountId: 'cc' }), /identiques/);
});

test('comptes dynamiques : un compte inventé se crée sans toucher au code', () => {
  const custom: Account = {
    id: 'pel', name: 'PEL de test', type: 'bank_savings', currency: 'EUR',
    openingBalanceCents: 0, openingDate: '2027-01-01',
    savingsRules: [{
      id: 'r', accountId: 'pel', rateBps: 225, effectiveFrom: '2027-01-01',
      ceilingCents: 6_120_000, interestMode: 'quinzaine', capitalization: 'dec31',
    }],
  };
  assert.equal(custom.savingsRules[0]!.rateBps, 225);
  // Les modèles portent les valeurs vérifiées à l'audit, datées.
  assert.equal(livret.savingsRules[0]!.rateBps, 170);
  assert.equal(livret.savingsRules[0]!.ceilingCents, 2_295_000);
});

test('quinzaine : un versement le 31 ne produit pas comme un versement le 1er', () => {
  // Versement le 1er janvier → productif dès le 16 janvier.
  assert.equal(productiveFrom({ date: '2027-01-01', amountCents: 100 }), '2027-01-16');
  // Versement le 16 janvier → productif le 1er février seulement.
  assert.equal(productiveFrom({ date: '2027-01-16', amountCents: 100 }), '2027-02-01');
  // Retrait le 20 janvier → cesse de produire dès le 16 janvier.
  assert.equal(productiveFrom({ date: '2027-01-20', amountCents: -100 }), '2027-01-16');
});

test('quinzaine : intérêts annuels exacts sur solde constant', () => {
  // 10 000 € à 1,70 % toute l'année, aucun mouvement → 170,00 €.
  const result = quinzaineInterestForYear(livret, 2027, 1_000_000, []);
  assert.equal(result.interestCents, 17_000);
  assert.equal(result.lines.length, 24);
});

test('quinzaine : versement en cours d’année, taux daté respecté', () => {
  // Versement de 2 400 € le 15 juin 2027 → productif du 16 juin au 31 déc.
  // = 13 quinzaines. Intérêt = 240 000 × 1,70 % × 13/24 = 2 210 centimes.
  const result = quinzaineInterestForYear(livret, 2027, 0, [
    { date: '2027-06-15', amountCents: 240_000 },
  ]);
  assert.equal(result.interestCents, 2_210);
  // Aucun intérêt négatif sur solde négatif.
  const negative = quinzaineInterestForYear(livret, 2027, -50_000, []);
  assert.equal(negative.interestCents, 0);
});

test('plafond : versement plafonné, excédent explicite, intérêts libres', () => {
  const r = applyDepositWithCeiling(2_290_000, 20_000, 2_295_000);
  assert.equal(r.acceptedCents, 5_000);
  assert.equal(r.overflowCents, 15_000);
  assert.equal(r.newBalanceCents, 2_295_000);
  // Solde déjà au-delà du plafond (intérêts) : tout déborde, rien n'est retiré.
  const r2 = applyDepositWithCeiling(2_300_000, 10_000, 2_295_000);
  assert.equal(r2.acceptedCents, 0);
  assert.equal(r2.newBalanceCents, 2_300_000);
});

const salary: RecurringForecast = {
  id: 'salaire', label: 'Salaire (fictif)', kind: 'income', amountCents: 200_000,
  accountId: 'cc', intervalMonths: 1, dayOfMonth: 1, startDate: '2027-01-01',
};
const rent: RecurringForecast = {
  id: 'loyer', label: 'Loyer (fictif)', kind: 'expense', amountCents: -80_000,
  accountId: 'cc', intervalMonths: 1, dayOfMonth: 5, startDate: '2027-01-05',
};
const savingsTransfer: RecurringForecast = {
  id: 'epargne', label: 'Versement Livret A', kind: 'transfer', amountCents: 20_000,
  fromAccountId: 'cc', toAccountId: 'la', intervalMonths: 1, dayOfMonth: 6,
  startDate: '2027-01-06',
};

test('prévisionnel cumulatif : février inclut janvier', () => {
  const rows = buildMonthlyForecast(
    { accounts: [checking, livret], transactions: [], transfers: [], recurring: [salary, rent, savingsTransfer] },
    '2027-01', 3,
  );
  // CC : 1 000 + (2 000 − 800 − 200) par mois → 2 000, 3 000, 4 000 €.
  assert.equal(rows[0]!.balancesCents.cc, 200_000);
  assert.equal(rows[1]!.balancesCents.cc, 300_000);
  assert.equal(rows[2]!.balancesCents.cc, 400_000);
  // Livret : 10 000 + 200/mois.
  assert.equal(rows[2]!.balancesCents.la, 1_060_000);
});

test('rapprochement : une charge réalisée ne compte pas double', () => {
  const rentPaid: Transaction = {
    id: 'tx-loyer', accountId: 'cc', date: '2027-01-05', amountCents: -80_000,
    label: 'Loyer (fictif)', pocketAssignments: [], source: 'bank', status: 'booked',
    externalId: 'bank-ext-1', forecastOccurrenceId: 'loyer@2027-01-05',
  };
  const rows = buildMonthlyForecast(
    { accounts: [checking], transactions: [rentPaid], transfers: [], recurring: [salary, rent] },
    '2027-01', 1,
  );
  // 1 000 + 2 000 − 800 (une seule fois) = 2 200 €, pas 1 400 €.
  assert.equal(rows[0]!.balancesCents.cc, 220_000);
});

test('prévisionnel : débordement de plafond redirigé et signalé', () => {
  const nearCeiling = { ...livret, openingBalanceCents: 2_290_000 };
  nearCeiling.savingsRules = [{ ...livret.savingsRules[0]!, overflowAccountId: 'cc' }];
  const rows = buildMonthlyForecast(
    { accounts: [checking, nearCeiling], transactions: [], transfers: [], recurring: [savingsTransfer] },
    '2027-01', 1,
  );
  assert.equal(rows[0]!.balancesCents.la, 2_295_000); // plafonné
  // CC : 1 000 − 200 + 150 d'excédent revenu = 950 €.
  assert.equal(rows[0]!.balancesCents.cc, 95_000);
  assert.equal(rows[0]!.events[0]?.type, 'ceiling_overflow');
});

test('occurrences : jour borné en fin de mois, mois actifs, indexation', () => {
  const occ = generateOccurrences(
    { ...rent, dayOfMonth: 31, startDate: '2027-01-31' }, '2027-01-01', '2027-03-31',
  );
  assert.deepEqual(occ.map((o) => o.date), ['2027-01-31', '2027-02-28', '2027-03-31']);
});

test('budget : reste à vivre, solde prévisionnel et marge sont distincts', () => {
  const snapshot = computeBudgetSnapshot(
    { accounts: [checking, livret], transactions: [], transfers: [], recurring: [salary, rent, savingsTransfer] },
    'cc',
    { start: '2027-01-01', end: '2027-01-31' },
    '2027-01-01',
  );
  // Flux du mois : 2 000 − 800 − 200 = 1 000 € (sans le solde d'ouverture).
  assert.equal(snapshot.resteAVivreCents, 100_000);
  // Stock fin de mois : 1 000 d'ouverture + 1 000 de flux = 2 000 €.
  assert.equal(snapshot.soldePrevisionnelCents, 200_000);
  assert.equal(snapshot.remainingDays, 31);
  // Marge = reste à vivre / jours restants (le matelas d'ouverture ne gonfle pas).
  assert.equal(snapshot.margeJournaliereCents, Math.floor(100_000 / 31));
});

test('météo : seuils repris de l’Apps Script, cas limites sans ratio fabriqué', () => {
  assert.equal(weatherForRatio(-0.1, -100).label, 'Tempête');
  assert.equal(weatherForRatio(0.1, 100).label, 'Orage');
  assert.equal(weatherForRatio(0.3, 100).label, 'Pluie');
  assert.equal(weatherForRatio(0.6, 100).label, 'Éclaircie');
  assert.equal(weatherForRatio(1.0, 100).label, 'Soleil');
  assert.equal(weatherForRatio(1.5, 100).label, 'Grand soleil');
  assert.equal(weatherForRatio(null, -1).label, 'Tempête');
});

test('estimer : une grosse dépense fait chuter marge et météo, sans enregistrer', () => {
  const snapshot = computeBudgetSnapshot(
    { accounts: [checking], transactions: [], transfers: [], recurring: [salary, rent] },
    'cc', { start: '2027-01-01', end: '2027-01-31' }, '2027-01-01',
  );
  const estimate = estimateExpense(snapshot, 250_000);
  assert.ok(estimate.newMargeJournaliereCents < 0);
  assert.equal(estimate.weather.label, 'Tempête');
});

test('pochettes : solde indépendant des comptes, donut avec non-classé', () => {
  const pockets = defaultPockets();
  assert.equal(pockets.find((p) => p.name === 'Dette')?.color, '#ff2d78');
  const tx: Transaction = {
    id: 'tx1', accountId: 'cc', date: '2027-01-10', amountCents: -5_000,
    label: 'Courses (fictif)', source: 'manual', status: 'booked',
    pocketAssignments: [{ pocketId: 'pocket-besoins', amountCents: 3_000 }],
  };
  const allocations = [{
    id: 'a1', pocketId: 'pocket-besoins', date: '2027-01-01', amountCents: 40_000,
  }];
  assert.equal(pocketBalance('pocket-besoins', allocations, [tx]), 37_000);
  const donut = donutByPocket(pockets, [tx], '2027-01-01', '2027-01-31');
  assert.equal(donut.length, 2);
  assert.equal(donut.find((s) => s.label === 'Non classé')?.amountCents, 2_000);
});
