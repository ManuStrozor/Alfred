import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  assignTransactionToPocket, matchPocketForTransaction,
  planPaydayAllocations, pocketBalance, pocketReserveSummary,
} from '../src/domain/pockets.ts';
import {
  DEFAULT_PAY_CONFIG, derivePayEvents, detectPayCandidates,
} from '../src/domain/period.ts';
import type {
  Account, Pocket, RecurringForecast, Transaction,
} from '../src/domain/types.ts';
import { MemoryAlfredRepository } from '../src/data/repositories.ts';

// Données 100 % fictives. Modèle Manu : pochettes-sous-comptes façon
// pockets Revolut, tenues par Alfred pour n'importe quelle banque ;
// paie déclarée ou détectée puis confirmée, aucun jour par défaut.
const checking: Account = {
  id: 'cc', name: 'Compte lambda (fictif)', type: 'checking', currency: 'EUR',
  institution: 'Banque sans pockets (fictive)',
  openingBalanceCents: 0, openingDate: '2026-12-01', savingsRules: [],
};
const pockets: Pocket[] = [
  {
    id: 'fixes', name: 'Frais fixes', color: '#00d4ff', accountId: 'cc',
    paydayFundingCents: 90_000, merchantPatterns: ['EDF', 'Netflix'],
  },
  {
    id: 'courses', name: 'Courses', color: '#00ff88', accountId: 'cc',
    paydayFundingCents: 40_000,
  },
  {
    id: 'autre-compte', name: 'Autre compte', color: '#ff2d78',
    accountId: 'autre', paydayFundingCents: 10_000,
  },
];
const recurring: RecurringForecast[] = [
  {
    id: 'edf', label: 'EDF', kind: 'expense', amountCents: -12_000,
    accountId: 'cc', pocketId: 'fixes', intervalMonths: 1,
    dayOfMonth: 10, startDate: '2027-01-10',
  },
  {
    id: 'netflix', label: 'Netflix', kind: 'expense', amountCents: -1_500,
    accountId: 'cc', pocketId: 'fixes', intervalMonths: 1,
    dayOfMonth: 15, startDate: '2027-01-15',
  },
  {
    id: 'salaire', label: 'Salaire', kind: 'income', amountCents: 210_000,
    accountId: 'cc', intervalMonths: 1, startDate: '2026-11-25',
  },
];
const tx = (partial: Partial<Transaction>): Transaction => ({
  id: 'tx', accountId: 'cc', date: '2027-01-10', amountCents: -1_000,
  label: 'Dépense', source: 'bank', status: 'booked', pocketAssignments: [],
  ...partial,
});

test('paie : alimentation automatique des pochettes, reste à vivre libre', () => {
  const plan = planPaydayAllocations({
    pockets, recurring, existingAllocations: [],
    accountId: 'cc', payAmountCents: 210_000, payDate: '2026-12-27',
    fundsMonth: '2027-01', periodStart: '2026-12-27', periodEnd: '2027-01-24',
  });
  // Frais fixes : montant configuré 900 € (> débits connus 135 €).
  // Courses : 400 €. Pochette d'un autre compte : exclue.
  assert.equal(plan.totalReservedCents, 130_000);
  assert.equal(plan.resteAVivreCents, 80_000);
  assert.equal(plan.shortfallCents, 0);
  assert.equal(plan.allocations.length, 2);
  assert.ok(plan.allocations.every((a) => a.source === 'payday' && a.fundsMonth === '2027-01'));

  // Idempotent : relancer le même mois ne recrée rien.
  const again = planPaydayAllocations({
    pockets, recurring, existingAllocations: plan.allocations,
    accountId: 'cc', payAmountCents: 210_000, payDate: '2026-12-27',
    fundsMonth: '2027-01', periodStart: '2026-12-27', periodEnd: '2027-01-24',
  });
  assert.equal(again.allocations.length, 0);
  assert.equal(again.totalReservedCents, 130_000);
});

test('paie : sans montant fixe, les frais fixes rattachés sont réservés', () => {
  const plan = planPaydayAllocations({
    pockets: [{ ...pockets[0]!, paydayFundingCents: undefined }],
    recurring, existingAllocations: [],
    accountId: 'cc', payAmountCents: 210_000, payDate: '2026-12-27',
    fundsMonth: '2027-01', periodStart: '2026-12-27', periodEnd: '2027-01-24',
  });
  assert.equal(plan.totalReservedCents, 13_500); // EDF 120 + Netflix 15
  assert.equal(plan.lines[0]!.knownDebitsCents, 13_500);

  // Obligations > paie : signalé, jamais masqué.
  const short = planPaydayAllocations({
    pockets, recurring, existingAllocations: [],
    accountId: 'cc', payAmountCents: 100_000, payDate: '2026-12-27',
    fundsMonth: '2027-01', periodStart: '2026-12-27', periodEnd: '2027-01-24',
  });
  assert.equal(short.shortfallCents, 30_000);
  assert.equal(short.resteAVivreCents, -30_000);
});

test('prélèvement rattaché : le débit puise dans la pochette, pas dans le reste à vivre', () => {
  const edf = tx({ id: 'edf-tx', amountCents: -12_000, label: 'PRLV EDF SA', counterparty: 'EDF' });
  assert.equal(matchPocketForTransaction(edf, pockets)?.id, 'fixes');
  const assigned = assignTransactionToPocket(edf, pockets);
  assert.deepEqual(assigned.pocketAssignments, [{ pocketId: 'fixes', amountCents: 12_000 }]);

  const allocations = planPaydayAllocations({
    pockets, recurring, existingAllocations: [],
    accountId: 'cc', payAmountCents: 210_000, payDate: '2026-12-27',
    fundsMonth: '2027-01', periodStart: '2026-12-27', periodEnd: '2027-01-24',
  }).allocations;
  // Solde compte après paie et débit EDF : 2 100 − 120 = 1 980 €.
  const summary = pocketReserveSummary({
    accountId: 'cc', accountBalanceCents: 198_000,
    pockets, allocations, transactions: [assigned],
  });
  assert.equal(pocketBalance('fixes', allocations, [assigned]), 78_000);
  // Libre = 800 €, inchangé par le débit réservé.
  assert.equal(summary.unallocatedCents, 80_000);
  // Une dépense libre, elle, fait diminuer le reste à vivre.
  const free = pocketReserveSummary({
    accountId: 'cc', accountBalanceCents: 198_000 - 5_000,
    pockets, allocations,
    transactions: [assigned, tx({ id: 'resto', amountCents: -5_000, label: 'Restaurant' })],
  });
  assert.equal(free.unallocatedCents, 75_000);
});

test('détection paie : candidate à confirmer, aucune bascule silencieuse', () => {
  assert.equal(DEFAULT_PAY_CONFIG.expectedDay, undefined);
  const salaryTx = tx({
    id: 'pay-bank', date: '2026-12-27', amountCents: 208_000,
    label: 'VIR SALAIRE EMPLOYEUR', counterparty: 'Employeur SAS',
  });
  const input = {
    accounts: [checking], transactions: [salaryTx], transfers: [], recurring,
  };
  const candidates = detectPayCandidates(input, '2026-12-27', { ...DEFAULT_PAY_CONFIG, accountId: 'cc' });
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0]!.fundsMonth, '2027-01');
  assert.equal(candidates[0]!.confidence, 'high');
  // Non confirmée : elle n'ancre aucune période.
  assert.equal(derivePayEvents(input, { ...DEFAULT_PAY_CONFIG, accountId: 'cc' }).length, 0);
  // Confirmée : elle ancre janvier. Annulée : elle n'ancre plus rien.
  const confirmed = {
    ...input,
    transactions: [{ ...salaryTx, payConfirmed: true }],
  };
  const events = derivePayEvents(confirmed, { ...DEFAULT_PAY_CONFIG, accountId: 'cc' });
  assert.equal(events.length, 1);
  assert.equal(events[0]!.fundsMonth, '2027-01');
  assert.equal(detectPayCandidates(confirmed, '2026-12-27', { ...DEFAULT_PAY_CONFIG, accountId: 'cc' }).length, 0);
});

test('détection paie : pas de faux positif sur un remboursement', () => {
  const input = {
    accounts: [checking],
    transactions: [tx({
      id: 'refund', date: '2026-12-27', amountCents: 4_500,
      label: 'REMBOURSEMENT CB', counterparty: 'Boutique',
    })],
    transfers: [], recurring,
  };
  assert.equal(
    detectPayCandidates(input, '2026-12-27', { ...DEFAULT_PAY_CONFIG, accountId: 'cc' }).length,
    0,
  );
});

test('paie déclarée manuellement : ancre la période sans date par défaut', () => {
  const input = {
    accounts: [checking],
    transactions: [tx({
      id: 'pay-manual', date: '2026-12-26', amountCents: 210_000,
      label: 'Salaire', source: 'manual', payConfirmed: true,
    })],
    transfers: [], recurring,
  };
  const events = derivePayEvents(input, { ...DEFAULT_PAY_CONFIG, accountId: 'cc' });
  assert.equal(events.length, 1);
  assert.equal(events[0]!.date, '2026-12-26');
  assert.equal(events[0]!.fundsMonth, '2027-01');
});

test('repository : champs pochette-sous-compte persistés et validés', async () => {
  const repo = new MemoryAlfredRepository({
    accounts: [checking], pockets: [pockets[0]!], allocations: [],
    transactions: [], transfers: [], recurring: [],
  });
  const loaded = await repo.loadAll();
  assert.equal(loaded.pockets[0]!.accountId, 'cc');
  assert.equal(loaded.pockets[0]!.paydayFundingCents, 90_000);
  assert.deepEqual(loaded.pockets[0]!.merchantPatterns, ['EDF', 'Netflix']);
  await assert.rejects(
    repo.addPocket({
      id: 'bad', name: 'Bad', color: '#fff', paydayFundingCents: -100,
    }),
  );
});
