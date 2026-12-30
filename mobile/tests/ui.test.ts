import test from 'node:test';
import assert from 'node:assert/strict';

import { stableUi } from '../src/design/uiProfile.ts';
import { MemoryAlfredRepository } from '../src/data/repositories.ts';
import { buildDemoSeed } from './fixtures/seed.ts';

test('préférences : défauts actuels et anciennes valeurs bornées',()=>{
 assert.deepEqual(stableUi({}),{version:1,theme:'dark',hideAmounts:false,hideNavLabels:false,recent:5,reduceMotion:false});
 assert.equal(stableUi({lightTheme:true,transLimit:99}).theme,'light');
 assert.equal(stableUi({transLimit:99}).recent,5);
 assert.equal(stableUi({transLimit:10}).recent,10);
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

