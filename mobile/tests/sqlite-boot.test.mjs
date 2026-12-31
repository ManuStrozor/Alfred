import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseBoot,databaseFailure,OPEN_STORAGE_MESSAGE,UNCERTAIN_STORAGE_MESSAGE} from '../src/data/databaseBoot.ts';
import {LiveRepository} from '../src/data/liveBank.ts';
import {MIGRATIONS} from '../src/data/schema.ts';
import {LocalBudgetLifecycle} from '../src/data/localRefresh.ts';
const nativeError=()=>Error("Call to function 'NativeDatabase.execAsync' has been rejected. → Caused by: java.lang.NullPointerException: java.lang.NullPointerException");
const day='2026-12-30';
test('cold start, concurrent callers and one native NPE: share flight and recover with fresh handle once',async()=>{
 let opens=0,closes=0;const logs=[];
 const boot=new DatabaseBoot(async()=>({n:++opens,closeAsync:async()=>{closes++}}),async h=>{if(h.n===1)throw nativeError();return {identity:h.n}},x=>logs.push(x));
 const p=boot.get(),q=boot.get();assert.equal(p,q);
 const [a,b]=await Promise.all([p,q]);assert.equal(a,b);assert.equal(a.identity,2);assert.equal(await boot.get(),a);assert.equal(opens,2);assert.equal(closes,0);
 assert.deepEqual(logs.map(x=>[x.phase,x.kind]),[['initialization','native-handle'],['retry','native-handle']]);
 assert.doesNotMatch(JSON.stringify(logs),/NullPointerException|execAsync/);
 const [c,d]=await Promise.all([boot.recover(a),boot.recover(a)]);assert.equal(c,d);assert.equal(c.identity,3);
 assert.equal(await boot.recover(a),c);assert.equal(opens,3);
});
test('two native failures stop, user retry opens a new connection, no invalid close',async()=>{
 let opens=0,closed=0;
 const boot=new DatabaseBoot(async()=>({n:++opens,closeAsync:async()=>{closed++}}),async h=>{if(h.n<=2)throw nativeError();return h},()=>{});
 await assert.rejects(boot.get(),/NullPointerException/);assert.equal(opens,2);assert.equal(closed,0);
 const fresh=await boot.get();assert.equal(fresh.n,3);assert.equal(opens,3);
 assert.match(OPEN_STORAGE_MESSAGE,/données sont conservées/);assert.match(UNCERTAIN_STORAGE_MESSAGE,/avant de la refaire/);
});
test('generic migration failure closes healthy handle only after initialization settles; no automatic retry',async()=>{
 let opens=0,closed=0,healthy=false,finished=false;
 const boot=new DatabaseBoot(async()=>({closeAsync:async()=>{assert.equal(finished,true);closed++}}),async h=>{opens++;finished=true;if(!healthy)throw Error('SQL syntax migration');return h},()=>{});
 await assert.rejects(boot.get(),/SQL syntax/);assert.equal(opens,1);assert.equal(closed,1);
 healthy=true;await boot.get();assert.equal(opens,2);
 assert.equal(databaseFailure(Error("NativeStatement.stepAsync: Cannot use shared object that was already released")),'native-handle');
 assert.equal(databaseFailure(Error("database is locked")),'locked');
 assert.equal(databaseFailure(Error("ordinary JavaScript NullPointerException")),'storage');
});
function sqliteHandle(path,opts={}){
 const db=new DatabaseSync(path);let active=0,closed=false;
 const io={db,closeAsync:async()=>{assert.equal(active,0);if(!closed){db.close();closed=true;}},
 execAsync:async s=>{if(opts.fail?.(s))throw nativeError();db.exec(s);},
 runAsync:async(s,args=[])=>db.prepare(s).run(...args),
 getAllAsync:async(s,args=[])=>{if(opts.serial){assert.equal(active,0,'native statement overlap');active++;await Promise.resolve();}try{return db.prepare(s).all(...args)}finally{if(opts.serial)active--;}},
 withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}};
 return io;
}
test('real SQLite v11 file: failure after migration SQL, rollback, reopen same file, migrate once and retain data',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'alfred-open-')),file=join(folder,'alfred-jalon1.db'),handles=[];const first=new DatabaseSync(file);
 try{
  for(const m of MIGRATIONS.filter(m=>m.version<=11))first.exec(m.sql);
  first.exec("PRAGMA user_version=11; INSERT INTO accounts(id,name,type,currency,opening_balance_cents,opening_date,created_at,updated_at) VALUES('a','Fixture','checking','EUR',100000,'2026-12-01','2026-12-01','2026-12-01'); INSERT INTO transactions(id,account_id,date,amount_cents,label,source,status,created_at,updated_at) VALUES('t','a','2026-12-02',-1234,'Fixture debit','manual','booked','2026-12-02','2026-12-02');");
  first.close();
  let opens=0;
  const boot=new DatabaseBoot(async()=>{opens++;const io=sqliteHandle(file,{serial:true,fail:s=>opens===1&&s==='PRAGMA user_version = 12;'});handles.push(io);return io;},async io=>{const r=new LiveRepository(io);await r.enableLive();await r.loadAll();return r;},()=>{});
  const r=await boot.get(),d=await r.loadAll();assert.equal(opens,2);assert.equal(d.accounts[0].openingBalanceCents,100000);assert.equal(d.transactions[0].amountCents,-1234);assert.equal(d.transactions.length,1);
  assert.equal(handles[1].db.prepare('PRAGMA user_version').get().user_version,MIGRATIONS.at(-1).version);assert.equal(handles[1].db.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('pocket_assignments') WHERE name='goal_transfer'").get().n,1);
  assert.equal(await boot.get(),r);
 }finally{for(const h of handles)await h.closeAsync();rmSync(folder,{recursive:true,force:true});}
});
test('newer unsupported schema refuses migration without resetting persistent data',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'alfred-newer-')),file=join(folder,'alfred-jalon1.db'),db=new DatabaseSync(file);
 db.exec("PRAGMA user_version=99; CREATE TABLE preserved(value TEXT); INSERT INTO preserved VALUES('do not touch');");db.close();
 let opened=0;
 try{const boot=new DatabaseBoot(async()=>{opened++;return sqliteHandle(file)},async io=>{const r=new LiveRepository(io);await r.enableLive();return r;},()=>{});
  await assert.rejects(boot.get(),/Version de stockage/);assert.equal(opened,1);
  const check=new DatabaseSync(file);assert.equal(check.prepare('PRAGMA user_version').get().user_version,99);assert.equal(check.prepare('SELECT value FROM preserved').get().value,'do not touch');check.close();
 }finally{rmSync(folder,{recursive:true,force:true});}
});
test('two Screen lifecycles on same repository share one serial lane (no premature read after mutation)',async()=>{
 const events=[];let unblock;const gate=new Promise(r=>{unblock=r;});
 const repo={refreshCalendar:async()=>{events.push('calendar')},loadAll:async()=>({accounts:[],pockets:[],allocations:[],transactions:[],transfers:[],recurring:[]}),getPreferencesJson:async()=>null};
 const a=new LocalBudgetLifecycle(repo,()=>day,()=>events.push('old')),b=new LocalBudgetLifecycle(repo,()=>day,()=>events.push('new'));
 const write=a.mutate(async()=>{events.push('write-start');await gate;events.push('write-end')});
 const read=b.refresh();await Promise.resolve();assert.deepEqual(events,['write-start']);unblock();await Promise.all([write,read]);
 assert.deepEqual(events,['write-start','write-end','calendar','old','calendar','new']);
});
test('app boot and retry use fresh native connection, single-flight and safe UI; no data reset',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),native=read('src/data/liveBank.ts'),screen=read('JalonDeux.tsx'),boot=read('src/data/databaseBoot.ts');
 assert.match(native,/openDatabaseAsync\('alfred-jalon1\.db',\{useNewConnection:true\}\)/);
 assert.match(screen,/if\(bootFlight.current\)return bootFlight.current/);assert.match(screen,/await recoverLiveRepository\(instance\)/);assert.match(screen,/title="Stockage indisponible"/);assert.match(screen,/label="Réessayer" disabled=\{saving\} onPress=\{\(\)=>\{void initialize\(\)\}\}/);
 assert.doesNotMatch(boot,/deleteDatabaseAsync|rmSync|removeItem\(/);
});

test('user write is never replayed after an uncertain native error; lifecycle reports both results',async()=>{
 let edits=0,reads=0;
 const r={refreshCalendar:async()=>{reads++;throw nativeError();},loadAll:async()=>({}),getPreferencesJson:async()=>null};
 const lane=new LocalBudgetLifecycle(r,()=>day,()=>{});
 const result=await lane.mutate(async()=>{edits++;throw nativeError();});
 assert.equal(edits,1);assert.equal(reads,1);assert.equal(result.applied,false);assert.equal(databaseFailure(result.mutationError),'native-handle');assert.equal(databaseFailure(result.refreshError),'native-handle');
});
