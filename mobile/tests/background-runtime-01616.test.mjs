import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import ts from 'typescript';
import {withBankSync,subscribeBackgroundBudgetChanges,notifyBackgroundBudgetChanges} from '../src/data/backgroundExecution.ts';
import {configureLocalExecutionLease,withLocalExecutionLease} from '../src/data/localExecutionLease.ts';
import {LocalBudgetLifecycle} from '../src/data/localRefresh.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
function deferred(){let done;const promise=new Promise(resolve=>{done=resolve;});return {promise,done};}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('Foreground and background bank network sessions serialize even when a session fails',async()=>{
 const hold=deferred(),started=deferred(),events=[];
 const first=withBankSync(async()=>{events.push('first');started.done();await hold.promise;throw Error('fixture failure');});
 const second=withBankSync(async()=>{events.push('second');return 2;});
 await started.promise;await tick();assert.deepEqual(events,['first']);hold.done();await assert.rejects(first);assert.equal(await second,2);assert.deepEqual(events,['first','second']);
});

test('The real LocalBudgetLifecycle shares the configured native lease across repo instances until awaited read/write settles',async()=>{
 let held=false,max=0,counter=0;const wait=[];
 configureLocalExecutionLease({acquireLocalLease:async()=>{if(held)await new Promise(resolve=>wait.push(resolve));held=true;counter++;max=Math.max(max,counter);return 'fixture';},releaseLocalLease:async()=>{assert.equal(held,true);held=false;counter--;wait.shift()?.();return true;}});
 const hold=deferred(),started=deferred(),events=[];const a=new LocalBudgetLifecycle({},()=>'',()=>{}),b=new LocalBudgetLifecycle({},()=>'',()=>{});
 const first=a.access(async()=>{events.push('start');started.done();await hold.promise;events.push('end');throw Error('fixture failure');});
 const second=b.access(async()=>{events.push('next');return 7;});
 await started.promise;await tick();assert.deepEqual(events,['start']);assert.equal(max,1);hold.done();await assert.rejects(first);assert.equal(await second,7);assert.deepEqual(events,['start','end','next']);assert.equal(max,1);
 assert.equal(await withLocalExecutionLease(async()=>42),42);
});

test('Native process lease executes JVM concurrency, timeout and wrong-owner fixtures',t=>{
 const java=spawnSync('java',['-version'],{encoding:'utf8'});if(java.error?.code==='ENOENT'){t.skip('JDK absent');return;}assert.equal(java.status,0,java.stderr);
 const fixture=read('native/background/AlfredLocalLease.java').replace(/^package [^;]+;\s*/,'').replace('public final class AlfredLocalLease','final class AlfredLocalLease');
 const imports=fixture.match(/^(?:import [^;]+;\s*)+/)?.[0];assert.ok(imports);
 const dir=mkdtempSync(join(tmpdir(),'alfred-lease-'));
 try{const file=join(dir,'LeaseTest.java');writeFileSync(file,`${imports}
class LeaseTest {
 public static void main(String[] args)throws Exception{
  String owner=AlfredLocalLease.acquire(10);if(owner==null)throw new AssertionError();
  if(AlfredLocalLease.release("wrong"))throw new AssertionError();
  java.util.concurrent.atomic.AtomicReference<String> late=new java.util.concurrent.atomic.AtomicReference<>();
  Thread a=new Thread(()->{try{late.set(AlfredLocalLease.acquire(30));}catch(Exception e){throw new RuntimeException(e);}});a.start();a.join();
  if(late.get()!=null)throw new AssertionError("Timeout released active owner");
  if(!AlfredLocalLease.release(owner)||AlfredLocalLease.release(owner))throw new AssertionError();
  String next=AlfredLocalLease.acquire(100);if(next==null||owner.equals(next)||!AlfredLocalLease.release(next))throw new AssertionError();
 }
}
${fixture.slice(imports.length)}`);const result=spawnSync('java',[file],{encoding:'utf8'});assert.equal(result.status,0,result.stderr+result.stdout);}finally{rmSync(dir,{recursive:true,force:true});}
});

function runtimeFixture({bankOutcome='success',shareEnabled=true,cancelled=false}={}){
 const source=read('src/data/backgroundRuntime.ts'),code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,events=[],repo={};
 const n={cancelled:async()=>cancelled,completeJob:async(id,outcome)=>{events.push(['complete',id,outcome]);return true;},snapshotEnabled:async()=>shareEnabled};
 class Lane{constructor(r){assert.equal(r,repo);}async access(fn){events.push('lease');try{return await fn(repo);}finally{events.push('released');}}}
 const deps={
  'react-native':{NativeModules:{AlfredBackgroundWork:n}},
  './liveBank.ts':{openLiveRepository:async()=>{events.push('open');return repo;}},
  './localRefresh.ts':{LocalBudgetLifecycle:Lane,parisBudgetDay:()=>'',refreshLocalBudget:async()=>{events.push('refresh');return {data:{},prefs:{},day:''};}},
  '../design/WidgetBridge':{invalidateDonutWidget:async()=>{events.push('invalidateWidget');return true;},publishDonutWidget:async()=>{events.push('widget');return true;}},
  '../design/ReminderBridge':{invalidatePocketReminders:async()=>{events.push('invalidateReminders');return true;},publishPocketReminders:async()=>{events.push('reminders');return true;}},
  './backgroundExecution.ts':{notifyBackgroundBudgetChanges:()=>events.push('notify')},
  './notificationBankSync.ts':{runNotificationBankSync:async(ids,ctx)=>{events.push(['bank',ids]);await ctx.mutate(async r=>{assert.equal(r,repo);events.push('import');});return bankOutcome;}},
  './backgroundChatGptShare.ts':{runBackgroundChatGptShare:async ctx=>{events.push('share');await ctx.access(async r=>assert.equal(r,repo));return 'success';}},
 };
 const mod={exports:{}};new Function('require','exports','module',code)(id=>{assert.ok(deps[id],id);return deps[id];},mod.exports,mod);
 return {run:mod.exports.runAlfredBackgroundTask,events};
}
const jobId='00000000-0000-0000-0000-000000000001';
const bank={jobId,kind:'bank',packageIds:['fixture.bank']};
const snapshot={jobId,kind:'snapshot',packageIds:[]};
test('Headless dispatch opens the shared repo, notifies before mutation lane release, and only shares after successful opted-in bank import',async()=>{
 let f=runtimeFixture();await f.run(bank);assert.deepEqual(f.events,['open',['bank',['fixture.bank']],'lease','invalidateWidget','invalidateReminders','import','refresh','widget','reminders','notify','released','share','lease','released',['complete',jobId,'success']]);
 f=runtimeFixture({bankOutcome:'retry'});await f.run(bank);assert.ok(!f.events.includes('share'));assert.deepEqual(f.events.at(-1),['complete',jobId,'retry']);
 f=runtimeFixture({shareEnabled:false});await f.run(bank);assert.ok(!f.events.includes('share'));
 f=runtimeFixture({shareEnabled:false});await f.run(snapshot);assert.deepEqual(f.events,[['complete',jobId,'cancelled']]);
 f=runtimeFixture({cancelled:true});await f.run(bank);assert.deepEqual(f.events,[['complete',jobId,'cancelled']]);
 f=runtimeFixture();await f.run({...bank,packageIds:['notification text']});assert.deepEqual(f.events,[['complete',jobId,'cancelled']]);
 f=runtimeFixture();await f.run(snapshot);assert.deepEqual(f.events,['open','share','lease','released',['complete',jobId,'success']]);
});

test('Background changes are synchronous, reversible subscriptions independent from an Activity',()=>{
 const events=[],unsubscribe=subscribeBackgroundBudgetChanges(()=>events.push('refresh'));
 notifyBackgroundBudgetChanges();assert.deepEqual(events,['refresh']);unsubscribe();notifyBackgroundBudgetChanges();assert.deepEqual(events,['refresh']);
});

test('WorkManager schedules network-constrained coalesced work, same ReactHost, explicit outcome callback and no forced lease release',()=>{
 const native=read('native/background/AlfredBackgroundWorker.java'),scheduler=read('native/background/AlfredBackgroundScheduler.java'),entry=read('jalon2.js'),plugin=read('plugins/withAlfredBackground.js'),lease=read('native/background/AlfredBackgroundPackage.java');
 assert.match(scheduler,/setRequiredNetworkType\(NetworkType.CONNECTED\)/);assert.match(scheduler,/ExistingWorkPolicy.APPEND_OR_REPLACE/);assert.match(scheduler,/PeriodicWorkRequest.Builder\(AlfredBackgroundWorker.class,30,TimeUnit.MINUTES\)/);assert.match(scheduler,/setBackoffCriteria\(BackoffPolicy.LINEAR,5,TimeUnit.MINUTES\)/);assert.match(native,/MAX_ATTEMPTS=3/);
 assert.match(native,/MAIN.post\(\(\)->\{[\s\S]*app.getReactHost\(\)/);assert.match(native,/hasActiveReactInstance/);assert.match(native,/addReactInstanceEventListener\(listener\)/);assert.match(native,/removeReactInstanceEventListener\(l\)/);assert.match(native,/HeadlessJsTaskContext.getInstance\(context\).startTask/);assert.doesNotMatch(native,/startActivity|startService|startForeground|createReactContextInBackground/);
 assert.match(native,/job.result.get\(\)!=null\)outcome=job.result.get\(\)/);assert.doesNotMatch(native,/AlfredLocalLease.release/);assert.match(lease,/releaseLocalLease\(String token,Promise promise\)\{promise.resolve\(AlfredLocalLease.release\(token\)\)/);
 assert.match(entry,/registerHeadlessTask\('AlfredBackgroundWork'/);assert.match(entry,/configureLocalExecutionLease/);assert.match(plugin,/androidx.work:work-runtime:2.10.1/);assert.match(plugin,/add\(AlfredBackgroundPackage\(\)\)/);
 assert.match(read('src/data/liveBank.ts'),/openLiveRepository=\(\)=>withLocalExecutionLease/);assert.match(read('src/data/localRefresh.ts'),/guarded=\(\)=>withLocalExecutionLease\(f\)/);
});
