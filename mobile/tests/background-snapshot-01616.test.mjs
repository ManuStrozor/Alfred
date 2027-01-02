import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {backgroundSnapshotTask} from '../src/data/backgroundSnapshotTask.ts';
import {initialShareConfiguration,parseShareConfiguration,publishAutomaticSharing} from '../src/data/chatGptSharing.ts';
import {defaultRichScope} from '../src/data/chatGptRich.ts';
import {explicitShareScope} from '../src/data/shareFamilies.ts';
import {LocalBudgetLifecycle} from '../src/data/localRefresh.ts';
const day='2027-01-03',now=new Date(day+'T11:00:00Z'),scope=explicitShareScope(defaultRichScope),data={accounts:[{id:'a',name:'Fictif',currency:'EUR',type:'checking',openingBalanceCents:10000,openingDate:day,savingsRules:[]}],pockets:[],allocations:[],transfers:[],recurring:[],transactions:[]};
function fixture(options={}){const events=[],config={...initialShareConfiguration,scope,automatic:true,background:true,publishedScope:scope,status:'ready',lastPublished:now.getTime()-2000000,...options.config};let masked=false,cancel=false,revoked=false;
 const repo={refreshCalendar:async()=>{events.push('calendar');if(options.readFail)throw Error('offline sqlite')},loadAll:async()=>{events.push('load');return data},getPreferencesJson:async()=>JSON.stringify({hideAmounts:masked})};
 const lane=new LocalBudgetLifecycle(repo,()=>day,()=>{});const ctx={cancelled:async()=>cancel,mutate:f=>lane.access(f)};
 const transport={connectionStatus:async()=>JSON.stringify({service:'mcp',association:revoked?'révoquée':'active',pending:options.pending===true}),sharingConfiguration:async()=>JSON.stringify(config),pauseAutomaticSharing:async(s,review)=>{events.push('pause:'+review);if(review){config.automatic=false;config.background=false;}return true;},publishAutomatic:async(json,proof,ids,s,bg)=>{assert.equal(bg,true);assert.equal(s,'mcp');events.push('publish');if(options.networkFail)throw Error('offline');return true;}};
 const adapted={allowed:async()=>!revoked&&config.automatic&&config.background&&!options.pending,publish:(snapshot,valid)=>{if(options.cancelAtSend)cancel=true;return publishAutomaticSharing(snapshot,transport,now,{enriched:true,revision:2,reminders:null},true,valid)},readError:async()=>{events.push('read-error')}};
 return {events,config,ctx,adapted,repo,lane,setMask:()=>{masked=true},revoke:()=>{revoked=true},cancel:()=>{cancel=true}};
}
test('legacy foreground consent is never interpreted as background consent; malformed boolean fails closed',async()=>{
 const {background,...legacy}=initialShareConfiguration;assert.equal(parseShareConfiguration(JSON.stringify({...legacy,automatic:true})).background,false);
 assert.throws(()=>parseShareConfiguration(JSON.stringify({...legacy,background:'true'})));assert.throws(()=>parseShareConfiguration(JSON.stringify({...legacy,background:true})));
 for(const options of [{config:{background:false}},{config:{automatic:false,background:false}},{pending:true}]){const f=fixture(options);assert.equal(await backgroundSnapshotTask(f.ctx,f.adapted,()=>day),'success');assert.deepEqual(f.events,[]);}
});
test('actual local refresh plus selective projection dispatches a single background publish inside the shared repository lane',async()=>{
 const f=fixture();assert.equal(await backgroundSnapshotTask(f.ctx,f.adapted,()=>day),'success');assert.deepEqual(f.events,['calendar','load','publish']);
 const g=fixture();const mutation=g.lane.access(async()=>g.setMask());const result=backgroundSnapshotTask(g.ctx,g.adapted,()=>day);await mutation;assert.equal(await result,'success');assert.deepEqual(g.events,['calendar','load','pause:true']);assert.equal(g.config.background,false);
});
test('scope drift, cancellation, revocation and receipts cannot publish; errors never create successful timestamps',async()=>{
 const f=fixture({config:{publishedScope:{...scope,libelles:!scope.libelles}}});assert.equal(await backgroundSnapshotTask(f.ctx,f.adapted,()=>day),'success');assert.deepEqual(f.events,['calendar','load','pause:true']);
 const revoked=fixture();revoked.revoke();assert.equal(await backgroundSnapshotTask(revoked.ctx,revoked.adapted,()=>day),'success');assert.deepEqual(revoked.events,[]);
 const cancelled=fixture({cancelAtSend:true});assert.equal(await backgroundSnapshotTask(cancelled.ctx,cancelled.adapted,()=>day),'cancelled');assert.deepEqual(cancelled.events,['calendar','load']);
 const bad=fixture({readFail:true});assert.equal(await backgroundSnapshotTask(bad.ctx,bad.adapted,()=>day),'retry');assert.deepEqual(bad.events,['calendar','read-error']);
 const network=fixture({networkFail:true}),prior=network.config.lastPublished;assert.equal(await backgroundSnapshotTask(network.ctx,network.adapted,()=>day),'retry');assert.deepEqual(network.events,['calendar','load','publish','pause:false','read-error']);assert.equal(network.config.lastPublished,prior);
});
const java=readFileSync(new URL('../native/direct/AlfredDirectPackage.java',import.meta.url),'utf8');
test('native queue stores an explicit sealed grant, invalidates queued work, validates ownership and limits background attempts',()=>{
 assert.match(java,/private static final ExecutorService queue=/);assert.doesNotMatch(java,/queue.shutdown\(/);
 assert.match(java,/autoGranted\(t,data\)&&prefs.getBoolean\(backgroundKey\(t\),false\)&&Boolean.TRUE.equals\(data.opt\("auto_background"\)\)/);
 assert.match(java,/put\("auto_background",enableBackground\);saveAssociation\(data\)/);assert.match(java,/putBoolean\(backgroundKey\(target\),enableBackground\)/);
 assert.match(java,/stopAutomaticSharing\(String expected,Promise promise\)\{invalidateConsent\(expected\)/);assert.match(java,/disconnectMcp\(String expected,Promise promise\)\{invalidateConsent\(expected\)/);
 assert.match(java,/if\(!sameConsent\(consentVersion\)\)throw new UserFailure\("Actualisation suspendue : autorisation modifiée\."\);[\s\S]*request\(data,"publish"/);
 assert.match(java,/backgroundRun&&!prefs.edit\(\).putLong\(backgroundAttemptKey\(target\),now\).commit\(\)/);
 assert.match(java,/if\(backgroundRun&&!backgroundGranted\(target,data\)\)\{promise.resolve\(false\);return;\}/);
 assert.match(java,/if\(disable\)edit.putBoolean\(autoKey\(t\),false\).putBoolean\(backgroundKey\(t\),false\)/);
});
test('real JVM background throttle: exactly 30 minutes from last confirmed generation or attempted send, clock rollback cannot send',t=>{
 const jdk=spawnSync('java',['-version'],{encoding:'utf8'});if(jdk.error?.code==='ENOENT'){t.skip('JDK absent');return;}assert.equal(jdk.status,0);
 const constant=java.match(/private static final long SHARE_FRESHNESS_MS=[^;]+;/)[0],method=java.match(/private static boolean backgroundDue\([^)]*\)\{[^}]+\}/)[0],dir=mkdtempSync(join(tmpdir(),'alfred-bg-'));
 try{const source=join(dir,'BackgroundDue.java');writeFileSync(source,`class BackgroundDue {${constant}${method} static void expect(boolean a,boolean b){if(a!=b)throw new AssertionError();} public static void main(String[] args){long g=10000000000L;expect(false,backgroundDue(0,0,g));expect(false,backgroundDue(g,0,g-1));expect(false,backgroundDue(g,0,g+1799999));expect(true,backgroundDue(g,0,g+1800000));expect(false,backgroundDue(g,g+1799999,g+1800000));expect(true,backgroundDue(g,g+1799999,g+3599999));}}`);const out=spawnSync('java',[source],{encoding:'utf8'});assert.equal(out.status,0,out.stdout+out.stderr);}finally{rmSync(dir,{recursive:true,force:true});}
});
