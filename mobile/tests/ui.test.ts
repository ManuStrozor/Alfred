import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_PREFERENCES, normalizePreferences } from '../src/design/preferences.ts';
import { MemoryAlfredRepository } from '../src/data/repositories.ts';
import { deriveTasks } from '../src/data/tasks.ts';
import { buildDemoSeed } from '../src/data/seed.ts';

test('préférences : défauts originaux et bornage', () => {
  assert.deepEqual(normalizePreferences(null), DEFAULT_PREFERENCES);
  assert.equal(DEFAULT_PREFERENCES.lightTheme, false);
  assert.equal(DEFAULT_PREFERENCES.hideAmounts, false);
  assert.equal(DEFAULT_PREFERENCES.transLimit, 5);
  assert.equal(DEFAULT_PREFERENCES.hideSplash, false);
  const parsed = normalizePreferences(
    { lightTheme: true, transLimit: 99, dailyGoalEuros: -4 },
  );
  assert.equal(parsed.lightTheme, true);
  assert.equal(parsed.transLimit, 5);
  assert.equal(parsed.dailyGoalEuros, 0);
  assert.equal(normalizePreferences('pas un objet').transLimit, 5);
  assert.equal(normalizePreferences({ transLimit: 0 }).transLimit, 1);
});

test('repository : préférences persistées et updateAccount', async () => {
  const repo = new MemoryAlfredRepository();
  assert.equal(await repo.getPreferencesJson(), null);
  await repo.setPreferencesJson('{"hideAmounts":true}');
  assert.equal(await repo.getPreferencesJson(), '{"hideAmounts":true}');

  await repo.seedIfEmpty(buildDemoSeed('2026-12-12'));
  const data = await repo.loadAll();
  const account = data.accounts[0];
  assert.ok(account);
  await repo.updateAccount({ ...account, pinned: !account.pinned, name: 'Renommé' });
  const after = await repo.loadAll();
  const updated = after.accounts.find((a) => a.id === account.id);
  assert.equal(updated?.name, 'Renommé');
  assert.equal(updated?.pinned, !account.pinned);
  await assert.rejects(() => repo.updateAccount({ ...account, id: 'inconnu' }));
});

test('tâches dérivées : paie détectée et pochettes non configurées', async () => {
  const repo = new MemoryAlfredRepository();
  await repo.seedIfEmpty(buildDemoSeed('2026-12-12'));
  const data = await repo.loadAll();
  // Les pochettes démo ne sont pas configurées (ni funding ni organisme).
  const tasks = deriveTasks(data, []);
  assert.ok(tasks.length >= 1);
  assert.ok(tasks.every((t) => t.title.startsWith('Configurer la pochette')));

  const withPay = deriveTasks(data, [{
    transactionId: 'tx1', date: '2026-12-25', amountCents: 200_000,
    fundsMonth: '2027-01', confidence: 'high', score: 90,
    reasons: ['libellé salaire'],
  }]);
  assert.equal(withPay[0]?.title, 'Confirmer la paie détectée');
  assert.equal(withPay[0]?.route, '/outils/payday');

  const configured = {
    ...data,
    pockets: data.pockets.map((p) => ({
      ...p, paydayFundingCents: 10_000, merchantPatterns: ['Netflix'],
    })),
  };
  assert.deepEqual(deriveTasks(configured, []), []);
});
