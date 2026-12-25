import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {MIGRATIONS} from '../src/data/schema.ts';
import {SqliteAlfredRepository} from '../src/data/sqliteRepository.ts';
import {euroPortfolio,createTestAccount} from '../src/data/reservation.ts';
import {charges} from '../src/data/reconciliation.ts';
import {saveEnvelope,suggestions,recordMatched,reassign,envelopeFigures} from '../src/data/envelopes.ts';
const day='2026-12-25';
function adapter(db){return new SqliteAlfredRepository({execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}});}
test('J3b : deux pochettes, mots et catégorie, ambiguïté et correction sans nouveau débit, persistance',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'alfred-enveloppes-')),path=join(dir,'a.db');let db=new DatabaseSync(path),r=adapter(db);
 try{
  await r.migrate();const a=await createTestAccount(r,'A',100000,day),b=await createTestAccount(r,'B',30000,day);
  const form=(id,name,budget,words,frequency='monthly')=>({id,name,budget,frequency,words});
  const course=form('c','Courses',20000,suggestions('Courses')),box=form('i','Internet',4000,suggestions('Internet'));
  await saveEnvelope(r,a,course,day,true);await saveEnvelope(r,a,course,day,true);await saveEnvelope(r,a,box,day,true);
  await saveEnvelope(r,b,form('b','Courses',3000,['Carrefour','free'],'weekly'),day,true);
  const metrics=async()=>{const d=await r.loadAll();return [euroPortfolio(d,day).rows.find(x=>x.account.id===a).view,...['c','i'].map(id=>envelopeFigures(d,d.pockets.find(p=>p.id===id),day))]};
  const values=async()=>{const [v,c,i]=await metrics();return [v.real,v.unallocatedCents,c.left,i.left]};
  assert.deepEqual(await values(),[100000,76000,20000,4000]);
  const expense=(label,cat,amount,id,choice='auto')=>recordMatched(r,a,label,cat,amount,day,id,choice);
  await expense('CB du marché','ALIMENTAIRE',8000,'t1');await expense('CB du marché','ALIMENTAIRE',8000,'t1');
  assert.deepEqual(await values(),[92000,76000,12000,4000]);
  await expense('PRLV FRÉE SEPA','',2000,'t2');assert.deepEqual(await values(),[90000,76000,12000,2000]);
  await assert.rejects(expense('Carrefour Free','',100,'amb'));
  assert.equal((await r.loadAll()).transactions.length,2);
  await expense('Freeport','',100,'freeport');assert.deepEqual(await values(),[89900,75900,12000,2000]);
  await expense('Carrefour Free','',100,'amb',null); // choix explicite sans pochette
  await assert.rejects(reassign(r,a,'t2','b',day));
  await reassign(r,a,'t2','c',day);await reassign(r,a,'t2','c',day);
  assert.deepEqual(await values(),[89800,75800,10000,4000]);
  await saveEnvelope(r,a,{...course,frequency:'yearly'},day,false);
  assert.deepEqual(await values(),[89800,75800,10000,4000]); // pas de remise à zéro rétroactive
  db.close();db=new DatabaseSync(path);r=adapter(db);await r.migrate();
  const saved=await r.loadAll();assert.equal(saved.transactions.length,4);assert.equal(saved.allocations.length,3);assert.equal(saved.pockets.find(p=>p.id==='c').budgetFrequency,'yearly');
  assert.deepEqual(await values(),[89800,75800,10000,4000]);
  // Au-delà du budget, l'excédent entame le hors-pochettes au lieu de créer un faux disponible.
  await expense('Carrefour','',11000,'more');assert.deepEqual(await values(),[78800,74800,-1000,4000]);
  db.exec("CREATE TRIGGER fail_alloc BEFORE INSERT ON pocket_allocations BEGIN SELECT RAISE(ABORT,'test'); END");
  await assert.rejects(saveEnvelope(r,a,form('rollback','Échec',500,['x']),day,true));
  assert.equal((await r.loadAll()).pockets.some(p=>p.id==='rollback'),false);
 }finally{db.close();rmSync(dir,{recursive:true,force:true})}
});
test('migration v3 additive : soldes, dépenses, règles et prévision déjà associée conservés',async()=>{
 const db=new DatabaseSync(':memory:');try{
   for(const m of MIGRATIONS.filter(m=>m.version<=3))db.exec(m.sql);
   db.exec(`PRAGMA user_version=3;
   INSERT INTO accounts(id,name,type,currency,opening_balance_cents,opening_date,created_at,updated_at) VALUES('a','A','checking','EUR',100000,'2026-12-24','t','t');
   INSERT INTO pockets(id,name,color,account_id,merchant_patterns,created_at,updated_at) VALUES('c','Courses','#abc','a','["Carrefour"]','t','t');
   INSERT INTO pocket_allocations(id,pocket_id,date,amount_cents,created_at,updated_at) VALUES('f','c','2026-12-24',20000,'t','t');
   INSERT INTO recurring_forecasts(id,label,kind,amount_cents,account_id,start_date,end_date,created_at,updated_at) VALUES('p','Courses','expense',-8000,'a','2026-12-24','2026-12-24','t','t');
   INSERT INTO transactions(id,account_id,date,amount_cents,label,source,status,forecast_occurrence_id,created_at,updated_at) VALUES('t','a','2026-12-24',-8000,'Courses','manual','booked','p@2026-12-24','t','t');
   INSERT INTO pocket_assignments VALUES ('t','c',8000);`);
   const r=adapter(db);await r.migrate();await r.migrate();
   const d=await r.loadAll(),v=euroPortfolio(d,day);assert.deepEqual([v.real,v.reserved,v.available],[92000,12000,80000]);
   assert.equal(charges(d,'a')[0].paid.id,'t');assert.equal(d.pockets[0].budgetFrequency,undefined);
   assert.deepEqual(d.pockets[0].merchantPatterns,['Carrefour']);
 }finally{db.close()}
});
