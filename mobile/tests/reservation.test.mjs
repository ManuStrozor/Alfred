import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SqliteAlfredRepository } from '../src/data/sqliteRepository.ts';
import { reservationView, setReservation, createTestAccount, createTestPocket, readCents } from '../src/data/reservation.ts';
const day = '2026-12-24';
test('J1 : 1000/250/750, 1000/200/800, dépassement et réouverture SQLite', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'alfred-j1-'));
  let db;
  async function open() {
    db = new DatabaseSync(join(dir, 'test.db'));
    const repo = new SqliteAlfredRepository({
      execAsync: async sql => db.exec(sql),
      runAsync: async (sql, args=[]) => db.prepare(sql).run(...args),
      getAllAsync: async (sql, args=[]) => db.prepare(sql).all(...args),
      withTransactionAsync: async task => { db.exec('BEGIN'); try { await task(); db.exec('COMMIT'); } catch(e) { db.exec('ROLLBACK'); throw e; } },
    });
    await repo.migrate(); return repo;
  }
  try {
    let r = await open();
    assert.equal((await r.loadAll()).accounts.length, 0);
    await createTestAccount(r, 'A', 100000, day);
    const accountId = (await r.loadAll()).accounts[0].id;
    await createTestPocket(r, accountId, 'Réserve');
    const pocketId = (await r.loadAll()).pockets[0].id;
    const edit = n => setReservation(r, accountId, pocketId, n, day);
    async function check(reserved, available, count) {
      const d = await r.loadAll(), v = reservationView(d, accountId, day);
      assert.deepEqual([v.real,v.totalReservedCents,v.unallocatedCents],[100000,reserved,available]);
      assert.equal(d.transactions.length,0); assert.equal(d.transfers.length,0); assert.equal(d.allocations.length,count);
    }
    await edit(25000); await check(25000,75000,1);
    await edit(20000); await check(20000,80000,2);
    db.close(); r = await open(); await check(20000,80000,2);
    await edit(20000); await check(20000,80000,2);
    await edit(110000); await check(110000,-10000,3);
    await edit(0); await check(0,100000,4);
    await assert.rejects(edit(-1)); await check(0,100000,4);
  } finally { db?.close(); rmSync(dir,{recursive:true,force:true}); }
});
test('Saisie : centimes entiers, zéro explicite et format français', () => {
  for (const [s,n] of [['1 000,01',100001],['0',0],['0,05',5],['',null],['-1',null],['1.234',null],['1e3',null]]) assert.equal(readCents(s),n);
  assert.equal(readCents('-100,20',true),-10020);
});
