import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  computePayPeriodSnapshot, expectedPayDate, inferFundsMonth, payWindow,
  resolvePayPeriod,
} from '../src/domain/period.ts';
import type { PayEvent } from '../src/domain/period.ts';
import type { Account, RecurringForecast, Transaction } from '../src/domain/types.ts';

// Données 100 % fictives. Scénario Manu : paie entre le 25 et le 30,
// qui finance le mois suivant, affichage simple au mois.
const checking: Account = {
  id: 'cc', name: 'Compte courant (fictif)', type: 'checking', currency: 'EUR',
  openingBalanceCents: 50_000, openingDate: '2026-11-01', savingsRules: [],
};
const salaryForecast: RecurringForecast = {
  id: 'salaire', label: 'Salaire (fictif)', kind: 'income', amountCents: 200_000,
  accountId: 'cc', intervalMonths: 1, dayOfMonth: 28, startDate: '2026-11-28',
};
const rent: RecurringForecast = {
  id: 'loyer', label: 'Loyer (fictif)', kind: 'expense', amountCents: -80_000,
  accountId: 'cc', intervalMonths: 1, dayOfMonth: 5, startDate: '2026-12-05',
};
const savings: RecurringForecast = {
  id: 'epargne', label: 'Versement épargne (fictif)', kind: 'transfer',
  amountCents: 20_000, fromAccountId: 'cc', toAccountId: 'la',
  intervalMonths: 1, dayOfMonth: 6, startDate: '2026-12-06',
};
const livret: Account = {
  id: 'la', name: 'Livret (fictif)', type: 'bank_savings', currency: 'EUR',
  openingBalanceCents: 0, openingDate: '2026-11-01', savingsRules: [],
};

const payTx = (date: string, occurrence: string): Transaction => ({
  id: `pay-${date}`, accountId: 'cc', date, amountCents: 200_000,
  label: 'Salaire (fictif)', source: 'bank', status: 'booked',
  pocketAssignments: [], forecastOccurrenceId: occurrence,
});
const expense = (id: string, date: string, cents: number): Transaction => ({
  id, accountId: 'cc', date, amountCents: -cents, label: `Dépense ${id} (fictif)`,
  source: 'manual', status: 'booked', pocketAssignments: [],
});
const input = (transactions: Transaction[]) => ({
  accounts: [checking, livret],
  transactions,
  transfers: [],
  recurring: [salaryForecast, rent, savings],
});

test('paie : mois financé inféré, fenêtre bornée, aucun jour par défaut', () => {
  assert.equal(inferFundsMonth('2026-12-28'), '2027-01');
  assert.equal(inferFundsMonth('2026-12-25'), '2027-01');
  assert.equal(inferFundsMonth('2027-01-02'), '2027-01'); // retard
  // Décision Manu : pas de 28 par défaut, aucune date inventée.
  assert.equal(expectedPayDate('2027-01'), undefined);
  assert.deepEqual(payWindow('2027-03'), {
    start: '2027-02-25', end: '2027-02-28', expected: undefined,
  });
  assert.equal(payWindow('2028-03').end, '2028-02-29'); // bissextile
  // Un jour attendu n'existe que configuré explicitement (borné en février).
  const configured = { windowStartDay: 25, windowEndDay: 30, expectedDay: 28 };
  assert.equal(expectedPayDate('2027-01', configured), '2026-12-28');
  assert.equal(expectedPayDate('2027-03', configured), '2027-02-28');
});

test('avant la paie : affichage décembre, aperçu janvier, pas de bascule', () => {
  const snap = computePayPeriodSnapshot(
    input([payTx('2026-11-28', 'salaire@2026-11-28'), expense('a', '2026-12-10', 10_000)]),
    'cc', '2026-12-20',
  );
  assert.equal(snap.resolution.current.displayMonth, '2026-12');
  assert.equal(snap.resolution.current.start, '2026-11-28');
  assert.equal(snap.resolution.current.end, '2026-12-27');
  assert.equal(snap.resolution.current.status, 'pay_received');
  // Reste à vivre décembre : paie 2 000 − dépense 100 − loyer 800 − épargne 200.
  assert.equal(snap.current.resteAVivreCents, 90_000);
  // Aperçu janvier : paie attendue 28/12, période 28/12 → 27/01,
  // reste = 2 000 − 800 − 200, sans la dépense de décembre.
  assert.equal(snap.resolution.next?.displayMonth, '2027-01');
  assert.equal(snap.resolution.next?.start, '2026-12-28');
  assert.equal(snap.resolution.next?.end, '2027-01-27');
  assert.equal(snap.nextPreview?.resteAVivreCents, 100_000);
});

test('dans la fenêtre sans paie reçue : statut en attente, aperçu prêt', () => {
  const snap = computePayPeriodSnapshot(
    input([payTx('2026-11-28', 'salaire@2026-11-28')]),
    'cc', '2026-12-27',
  );
  assert.equal(snap.resolution.current.displayMonth, '2026-12');
  assert.equal(snap.resolution.current.status, 'awaiting_pay');
  assert.equal(snap.nextPreview?.resteAVivreCents, 100_000);
});

test('bascule à la réception : janvier dès le 28/12, salaire compté une fois', () => {
  const snap = computePayPeriodSnapshot(
    input([
      payTx('2026-11-28', 'salaire@2026-11-28'),
      payTx('2026-12-28', 'salaire@2026-12-28'),
      expense('avant', '2026-12-24', 5_000), // période décembre
      expense('apres', '2026-12-29', 7_000), // période janvier
    ]),
    'cc', '2026-12-29',
  );
  assert.equal(snap.resolution.current.displayMonth, '2027-01');
  assert.equal(snap.resolution.current.start, '2026-12-28');
  assert.equal(snap.resolution.current.end, '2027-01-27');
  assert.equal(snap.resolution.current.status, 'pay_received');
  // Janvier : paie 2 000 (une fois, occurrence réalisée exclue)
  // − dépense du 29/12 70 − loyer 800 − épargne 200 = 930 €.
  assert.equal(snap.current.resteAVivreCents, 93_000);
  // Partition sans double comptage : décembre + janvier =
  // 2 paies − 2 loyers − 2 épargnes − dépenses 50 et 70.
  const december = computePayPeriodSnapshot(
    input([
      payTx('2026-11-28', 'salaire@2026-11-28'),
      expense('avant', '2026-12-24', 5_000),
    ]),
    'cc', '2026-12-24',
  );
  assert.equal(december.current.resteAVivreCents, 95_000);
  assert.equal(
    december.current.resteAVivreCents + snap.current.resteAVivreCents,
    400_000 - 160_000 - 40_000 - 12_000,
  );
});

test('paie en avance le 23/12 rattachée à décembre : bascule immédiate', () => {
  const snap = computePayPeriodSnapshot(
    input([
      payTx('2026-11-28', 'salaire@2026-11-28'),
      payTx('2026-12-23', 'salaire@2026-12-28'),
    ]),
    'cc', '2026-12-23',
  );
  assert.equal(snap.resolution.current.displayMonth, '2027-01');
  assert.equal(snap.resolution.current.start, '2026-12-23');
  assert.equal(snap.current.resteAVivreCents, 100_000);
});

test('paie en retard : période étendue le 31/12, bascule supposée le 01/01, remplacement sans double le 02/01', () => {
  const base = [payTx('2026-11-28', 'salaire@2026-11-28'), expense('fin-dec', '2026-12-29', 7_000)];

  const late = computePayPeriodSnapshot(input(base), 'cc', '2026-12-31');
  assert.equal(late.resolution.current.displayMonth, '2026-12');
  assert.equal(late.resolution.current.status, 'pay_late');
  assert.equal(late.resolution.current.end, '2026-12-31'); // étendue
  assert.equal(late.current.remainingDays, 1);
  assert.ok(Number.isFinite(late.current.margeJournaliereCents));

  const assumed = computePayPeriodSnapshot(input(base), 'cc', '2027-01-01');
  assert.equal(assumed.resolution.current.displayMonth, '2027-01');
  assert.equal(assumed.resolution.current.status, 'assumed');
  assert.equal(assumed.resolution.current.start, '2026-12-28');
  // Salaire prévu compté une fois, dépense du 29/12 dans janvier (provisoire).
  assert.equal(assumed.current.resteAVivreCents, 93_000);

  const received = computePayPeriodSnapshot(
    input([...base, payTx('2027-01-02', 'salaire@2026-12-28')]),
    'cc', '2027-01-02',
  );
  assert.equal(received.resolution.current.displayMonth, '2027-01');
  assert.equal(received.resolution.current.status, 'pay_received');
  assert.equal(received.resolution.current.start, '2027-01-02');
  // La paie réelle remplace l'occurrence prévue (pas 4 000 € de revenus),
  // et la dépense du 29/12, avant la paie réelle, repasse en décembre.
  assert.equal(received.current.resteAVivreCents, 100_000);
});

test('marge journalière cohérente avant et après la paie', () => {
  const before = computePayPeriodSnapshot(
    input([payTx('2026-11-28', 'salaire@2026-11-28')]),
    'cc', '2026-12-27',
  );
  // Dernier jour de la période décembre : reste 1 000 €, 1 jour restant.
  assert.equal(before.current.remainingDays, 1);
  assert.equal(before.current.margeJournaliereCents, 100_000);

  const after = computePayPeriodSnapshot(
    input([
      payTx('2026-11-28', 'salaire@2026-11-28'),
      payTx('2026-12-28', 'salaire@2026-12-28'),
    ]),
    'cc', '2026-12-28',
  );
  // Nouvelle période de 31 jours, même reste visé : marge ≈ 32,25 €/jour,
  // rythme initial aligné (la paie reçue ne fait pas s'effondrer la météo).
  assert.equal(after.current.remainingDays, 31);
  assert.equal(after.current.margeJournaliereCents, Math.floor(100_000 / 31));
  assert.equal(after.current.initialDailyPaceCents, Math.floor(100_000 / 31));
  assert.equal(after.current.weather.label, 'Soleil');
});

test('février : période du budget de février ancrée fin janvier', () => {
  const pays: PayEvent[] = [{
    date: '2027-01-28', amountCents: 200_000, fundsMonth: '2027-02', source: 'actual',
  }];
  const resolution = resolvePayPeriod('2027-02-10', pays);
  assert.equal(resolution.current.displayMonth, '2027-02');
  assert.equal(resolution.current.start, '2027-01-28');
  // Sans jour attendu configuré ni prévision, aucune borne inventée :
  // la période court jusqu'à fin février, l'aperçu est le mois calendaire.
  assert.equal(resolution.current.end, '2027-02-28');
  assert.equal(resolution.next?.start, '2027-03-01');
  assert.equal(resolution.next?.end, '2027-03-31');
});

test('sans aucune info de paie : repli mois calendaire, rien d’inventé', () => {
  const resolution = resolvePayPeriod('2026-12-12', []);
  assert.equal(resolution.current.displayMonth, '2026-12');
  assert.equal(resolution.current.status, 'calendar');
  assert.equal(resolution.current.start, '2026-12-01');
});
