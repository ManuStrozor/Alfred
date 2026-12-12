import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  MemoryAlfredRepository, emptyData, toForecastInput, validateAlfredData,
} from '../src/data/repositories.ts';
import { buildDemoSeed } from '../src/data/seed.ts';
import { ACCOUNT_TEMPLATES } from '../src/domain/templates.ts';
import { computeBudgetSnapshot } from '../src/domain/budget.ts';
import type { Transaction } from '../src/domain/types.ts';

// Données 100 % fictives.
test('seed démo : appliqué une fois, marqué démo, mois courant', async () => {
  const repo = new MemoryAlfredRepository();
  const seed = buildDemoSeed('2026-12-12');
  assert.equal(await repo.seedIfEmpty(seed), true);
  assert.equal(await repo.seedIfEmpty(seed), false);
  const data = await repo.loadAll();
  assert.equal(data.accounts.length, 3);
  assert.ok(data.accounts.every((a) => a.name.includes('(démo)')));
  assert.equal(data.accounts[0]!.openingDate, '2026-12-01');
  assert.equal(data.pockets.length, 4);
  // Le budget prévisionnel = reste à vivre se calcule depuis la couche données.
  const snap = computeBudgetSnapshot(
    toForecastInput(data), 'demo-cc',
    { start: '2026-11-28', end: '2026-12-27' }, '2026-12-12',
  );
  // Revenus prévus 2 100 − dépenses réelles 93,20 − loyer 850 − épargne 250.
  assert.equal(snap.resteAVivreCents, 210_000 - 9_320 - 85_000 - 25_000);
});

test('CRUD mémoire : compte depuis modèle, pochette, transaction', async () => {
  const repo = new MemoryAlfredRepository();
  await repo.seedIfEmpty(buildDemoSeed('2026-12-12'));

  const csl = ACCOUNT_TEMPLATES.find((t) => t.id === 'csl')!
    .build('csl-1', '2026-12-12', 'Mon CSL');
  await repo.addAccount(csl);
  await repo.addPocket({ id: 'vacances', name: 'Vacances', color: '#22d3ee' });
  const tx: Transaction = {
    id: 'tx-1', accountId: 'demo-cc', date: '2026-12-12', amountCents: -1_250,
    label: 'Test', source: 'manual', status: 'booked',
    pocketAssignments: [{ pocketId: 'vacances', amountCents: 1_250 }],
  };
  await repo.addTransaction(tx);

  const data = await repo.loadAll();
  assert.equal(data.accounts.length, 4);
  assert.equal(data.accounts.find((a) => a.id === 'csl-1')!.savingsRules.length, 1);
  assert.equal(data.pockets.length, 5);
  assert.equal(data.transactions.length, 3);
  // loadAll retourne une copie : muter le résultat ne corrompt pas le repo.
  data.accounts.length = 0;
  assert.equal((await repo.loadAll()).accounts.length, 4);
});

test('validations : doublons, comptes inconnus, transfert négatif refusés', async () => {
  const repo = new MemoryAlfredRepository();
  await repo.seedIfEmpty(buildDemoSeed('2026-12-12'));
  await assert.rejects(
    repo.addPocket({ id: 'pocket-besoins', name: 'Doublon', color: '#fff' }),
    /en double/,
  );
  await assert.rejects(
    repo.addTransaction({
      id: 'tx-x', accountId: 'inconnu', date: '2026-12-12', amountCents: -100,
      label: 'X', source: 'manual', status: 'booked', pocketAssignments: [],
    }),
    /compte inconnu/,
  );
  await assert.rejects(
    repo.addTransfer({
      id: 'tr-x', fromAccountId: 'demo-cc', toAccountId: 'demo-la',
      date: '2026-12-12', amountCents: -100, label: 'X',
    }),
    /toujours un montant positif/,
  );
  await assert.rejects(
    repo.addPocket({ id: 'p-x', name: '  ', color: '#fff' }),
    /sans nom/,
  );
});

test('déduplication bancaire : external_id unique par compte', async () => {
  const data = buildDemoSeed('2026-12-12');
  const bankTx: Transaction = {
    id: 'bank-1', accountId: 'demo-cc', date: '2026-12-10', amountCents: -500,
    label: 'Banque', source: 'bank', status: 'booked',
    externalId: 'ext-1', pocketAssignments: [],
  };
  data.transactions.push(bankTx, { ...bankTx, id: 'bank-2' });
  assert.throws(() => validateAlfredData(data), /external_id/);
  // Même external_id sur un autre compte : autorisé.
  const ok = buildDemoSeed('2026-12-12');
  ok.transactions.push(bankTx, { ...bankTx, id: 'bank-3', accountId: 'demo-la' });
  assert.equal(validateAlfredData(ok).transactions.length, 4);
  assert.deepEqual(emptyData().accounts, []);
});

test('CRUD complet : édition/suppression transaction, charge, transfert, allocation', async () => {
  const repo = new MemoryAlfredRepository();
  await repo.seedIfEmpty(buildDemoSeed('2026-12-12'));

  // Édition puis suppression d'une transaction du seed.
  const before = await repo.loadAll();
  const tx = before.transactions[0]!;
  await repo.updateTransaction({ ...tx, label: 'Courses corrigées', amountCents: -7_000,
    pocketAssignments: [{ pocketId: 'pocket-besoins', amountCents: 7_000 }] });
  let data = await repo.loadAll();
  assert.equal(data.transactions.find((t) => t.id === tx.id)?.label, 'Courses corrigées');
  await repo.deleteTransaction(tx.id);
  data = await repo.loadAll();
  assert.equal(data.transactions.some((t) => t.id === tx.id), false);
  await assert.rejects(repo.deleteTransaction(tx.id), /introuvable/);
  await assert.rejects(
    repo.updateTransaction({ ...tx, accountId: 'inconnu' }), /introuvable|compte inconnu/,
  );

  // Charge récurrente : créer, éditer, supprimer. Signe explicite refusé sinon.
  await repo.addRecurring({
    id: 'assurance', label: 'Assurance (fictif)', kind: 'expense',
    amountCents: -4_500, accountId: 'demo-cc', pocketId: 'pocket-besoins',
    intervalMonths: 1, dayOfMonth: 10, startDate: '2026-12-10',
  });
  await repo.updateRecurring({
    id: 'assurance', label: 'Assurance habitation (fictif)', kind: 'expense',
    amountCents: -4_800, accountId: 'demo-cc', pocketId: 'pocket-besoins',
    intervalMonths: 1, dayOfMonth: 10, startDate: '2026-12-10',
  });
  await assert.rejects(repo.addRecurring({
    id: 'bad', label: 'Bad', kind: 'expense', amountCents: 100,
    accountId: 'demo-cc', intervalMonths: 1, startDate: '2026-12-10',
  }), /négative/);
  await repo.deleteRecurring('assurance');
  assert.equal((await repo.loadAll()).recurring.some((f) => f.id === 'assurance'), false);

  // Transfert typé positif : créer, éditer, supprimer.
  await repo.addTransfer({
    id: 'tr-1', fromAccountId: 'demo-cc', toAccountId: 'demo-la',
    date: '2026-12-12', amountCents: 10_000, label: 'Épargne (fictif)',
  });
  await repo.updateTransfer({
    id: 'tr-1', fromAccountId: 'demo-cc', toAccountId: 'demo-lep',
    date: '2026-12-12', amountCents: 12_000, label: 'Épargne LEP (fictif)',
  });
  data = await repo.loadAll();
  assert.equal(data.transfers[0]?.toAccountId, 'demo-lep');
  await repo.deleteTransfer('tr-1');
  assert.equal((await repo.loadAll()).transfers.length, 0);

  // Allocation pochette : créer, éditer, supprimer, pochette inconnue refusée.
  await repo.addAllocation({
    id: 'alloc-x', pocketId: 'pocket-envies', date: '2026-12-12', amountCents: 5_000,
  });
  await repo.updateAllocation({
    id: 'alloc-x', pocketId: 'pocket-envies', date: '2026-12-12', amountCents: -2_000,
  });
  await assert.rejects(repo.addAllocation({
    id: 'alloc-bad', pocketId: 'inconnue', date: '2026-12-12', amountCents: 100,
  }), /pochette inconnue/);
  await repo.deleteAllocation('alloc-x');
  assert.equal(
    (await repo.loadAll()).allocations.some((a) => a.id === 'alloc-x'), false,
  );

  // Une écriture refusée ne laisse pas d'état partiel.
  const countBefore = (await repo.loadAll()).transactions.length;
  await assert.rejects(repo.addTransaction({
    id: 'tx-bad', accountId: 'demo-cc', date: '2026-12-12', amountCents: -100,
    label: 'Bad', source: 'manual', status: 'booked',
    pocketAssignments: [{ pocketId: 'inconnue', amountCents: 100 }],
  }), /pochette inconnue/);
  assert.equal((await repo.loadAll()).transactions.length, countBefore);
});
