import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
test('one Android release identity; package, lock and manifest agree',()=>{
 const app=read('app.json').expo,pkg=read('package.json'),lock=read('package-lock.json');
 assert.match(app.version,/^\d+\.\d+\.\d+$/);
 assert.equal(pkg.version,app.version);
 assert.equal(lock.version,app.version);
 assert.equal(lock.packages[''].version,app.version);
 assert.ok(Number.isSafeInteger(app.android.versionCode)&&app.android.versionCode>=83);
 assert.equal(app.android.package,'fr.manu.alfred.banque');
 assert.equal(app.scheme,'alfred-prive');
 assert.ok(app.android.intentFilters.some(f=>f.action==='VIEW'&&f.autoVerify&&f.data.some(d=>d.scheme==='https'&&d.host==='alfred-bank.manustrozor.workers.dev'&&d.path==='/app/return')));
 assert.deepEqual(Object.keys(lock.packages[''].dependencies).sort(),Object.keys(pkg.dependencies).sort());
});
test('mobile test discovery includes every current and future local suite',()=>{
 const pkg=read('package.json');
 assert.equal(pkg.scripts.test,'node --test tests/*.test.ts tests/*.test.mjs');
 const suites=readdirSync(new URL('.',import.meta.url)).filter(p=>/\.test\.(?:ts|mjs)$/.test(p));
 for(const name of ['budget-0151-forecast.test.mjs','budget-0151-reconciliation.test.mjs','ui-0151.test.mjs','security-0151.test.mjs','ui-0152.test.mjs','connector-0152.test.mjs','ui-0153-settings.test.mjs','donut-0153.test.mjs','launcher-icon-0153.test.mjs','commitments-0154.test.mjs','sheet-bank-0154.test.mjs','ui-0154-commitment.test.mjs','ui-0155-rhythm.test.mjs','rhythm-0155.test.mjs','calendar-0156.test.mjs','ui-0156-forecast.test.mjs','cycle-forecast-0156.test.mjs','navigation-0157.test.mjs'])assert.ok(suites.includes(name));
});
