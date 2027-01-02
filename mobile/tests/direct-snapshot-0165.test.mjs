import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

const source=readFileSync(new URL('../native/direct/AlfredDirectPackage.java',import.meta.url),'utf8');
const between=(start,end)=>{
 const at=source.indexOf(start),stop=source.indexOf(end,at+start.length);
 assert.ok(at>=0&&stop>at);
 return source.slice(at,stop);
};

test('Native automatic sharing cannot migrate snapshot schema without explicit owner review',()=>{
 const auto=between('@ReactMethod public void publishAutomatic(', 'private long publishRichContent(');
 assert.match(auto,/if\(accessRevoked\(target\)\)\{promise.resolve\(false\);return;\}/);
 assert.match(auto,/if\(!autoGranted\(target,data\)\)\{promise.resolve\(false\);return;\}/);
 assert.match(auto,/if\(pending\(data\)\)\{promise.resolve\(false\);return;\}/);
 assert.match(auto,/if\(snapshot.has\("enrichissement"\)!=data.optBoolean\("rich_enriched",false\)\)\{\s*setSharingState\(target,"review",true\);promise.resolve\(false\);return;\s*\}/);
 assert.ok(auto.indexOf('if(pending(data))')<auto.indexOf('publishRichContent(data,document,proof,true)'));
 assert.ok(auto.indexOf('snapshot.has("enrichissement")!=')<auto.indexOf('publishRichContent(data,document,proof,true)'));
 assert.doesNotMatch(auto,/clearAssociation\(|deleteEntry\(|flushReceipts\(|saveAssociation\(/);
 assert.match(auto,/if\(prefs.getLong\(autoRetryKey\(target\),0\)>now\)\{promise.resolve\(false\);return;\}/);
 assert.match(auto,/if\(reusablePublication\(data.optBoolean\("rich_batch_capable",false\),localDigest\(proof\).equals\(data.optString\("rich_local_digest"\)\),sameReminders\(reminders,previous\),day\(new Date\(generation\)\).equals\(snapshot.optString\("jour_budget"\)\)&&day\(\).equals\(snapshot.optString\("jour_budget"\)\),generation,now\)\)/);
 assert.match(auto,/failure.status==423[\s\S]*putLong\(autoRetryKey\(target\),System.currentTimeMillis\(\)\+60000L\)/);
 const manual=between('@ReactMethod public void publishScoped(', '@ReactMethod public void publishAutomatic(');
 assert.match(manual,/sameScope\(requested,shareScope\(target\)\)/);
 assert.match(manual,/publishRichContent\(data,document,proof,false\)/);
});

test('Published metadata is authenticated locally, null-safe, and never substituted for pending command proof',()=>{
 const publish=between('private long publishRichContent(', 'private JSONObject completedReceipt(');
 assert.match(publish,/String proofDigest=hashProjection\(document,proof\)/);
 assert.match(publish,/boolean enriched=snapshot.has\("enrichissement"\);Object reminders=snapshotReminders\(snapshot\)/);
 assert.match(publish,/response=request\(data,"publish",body,data.getString\("token"\)\);\s*if\(response.optLong\("expires"\)<=now\)throw new IllegalArgumentException\(\);[\s\S]*put\("rich_digest",proofDigest\)[\s\S]*put\("rich_enriched",enriched\).put\("rich_reminders",reminders\)[\s\S]*saveAssociation\(data\)/);
 assert.match(source,/snapshot.has\("enrichissement"\)\?checkedReminders\(snapshot.getJSONObject\("enrichissement"\).get\("rappels"\)\):JSONObject.NULL/);
 assert.match(source,/data.optBoolean\("rich_enriched",false\)\?checkedReminders\(data.get\("rich_reminders"\)\):JSONObject.NULL/);
 assert.match(source,/r.length\(\)!=4[\s\S]*r.get\("actifs"\) instanceof Boolean[\s\S]*r.get\("autorises"\) instanceof Boolean[\s\S]*r.get\("sains"\) instanceof Boolean[\s\S]*r.get\("delai_jours"\) instanceof Integer[\s\S]*Arrays.asList\(1,3,7\).contains\(r.getInt\("delai_jours"\)\)/);
 const read=between('@ReactMethod public void readCommand(', '@ReactMethod public void validateCommand(');
 assert.match(read,/put\("enriched",data.optBoolean\("rich_enriched",false\)\).put\("reminders",publishedReminders\(data\)\)/);
 for(const body of [between('@ReactMethod public void validateCommand(', '@ReactMethod public void validateBatchCommand('), between('@ReactMethod public void validateBatchCommand(', '@ReactMethod public void commandReceipt(')]){
  assert.match(body,/generation!=data.optLong\("rich_generation"\)\|\|!hashProjection\(document,proof\).equals\(data.optString\("rich_digest"\)\)/);
  assert.match(body,/requireActiveOwnerAssociation\(selected\(\)\)/);
  assert.doesNotMatch(body,/rich_reminders|rich_enriched|localDigest\(proof\)/);
 }
 assert.match(source,/d.update\(raw\);d.update\(\(byte\)'\|'\);d.update\(local\)/);
});

test('Native reusable-publication function executes boundary and state-transition cases on the JVM',t=>{
 // Android-free pure helper: execute its exact Java implementation, not a JS
 // reimplementation. npm test remains usable when a JDK is unavailable.
 const java=spawnSync('java',['-version'],{encoding:'utf8'});
 if(java.error?.code==='ENOENT'){t.skip('JDK absent');return;}
 assert.equal(java.status,0,java.stderr);
 const constant=source.match(/private static final long SHARE_FRESHNESS_MS=[^;]+;/)?.[0];
 const method=source.match(/private static boolean reusablePublication\([^)]*\)\{[^}]+\}/)?.[0];
 assert.ok(constant&&method);
 const dir=mkdtempSync(join(tmpdir(),'alfred-share-freshness-'));
 try{
  const file=join(dir,'ShareFreshnessTest.java');
  writeFileSync(file,`class ShareFreshnessTest {
    ${constant}
    ${method}
    static void expect(boolean expected,boolean actual){if(expected!=actual)throw new AssertionError();}
    public static void main(String[] args){
      long gen=1700000000000L;
      expect(true,reusablePublication(true,true,true,true,gen,gen));
      expect(true,reusablePublication(true,true,true,true,gen,gen+1799999L));
      expect(false,reusablePublication(true,true,true,true,gen,gen+1800000L));
      expect(false,reusablePublication(true,true,true,true,gen,gen+1800001L));
      expect(false,reusablePublication(true,true,false,true,gen,gen+1L));
      expect(false,reusablePublication(true,false,true,true,gen,gen+1L));
      expect(false,reusablePublication(false,true,true,true,gen,gen+1L));
      expect(false,reusablePublication(true,true,true,false,gen,gen+1L));
      expect(false,reusablePublication(true,true,true,true,0L,0L));
      expect(false,reusablePublication(true,true,true,true,gen,gen-1L));
    }
  }`);
  const result=spawnSync('java',[file],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr+result.stdout);
 }finally{rmSync(dir,{recursive:true,force:true});}
});


test('Native enforces 0.16.6 proposal capability only after explicit new sharing and reconstructs the exact published revision',()=>{
 const cap=between('private static int publicationCapabilityRevision(', 'private static boolean reusablePublication(');
 assert.match(cap,/!snapshot.has\("capabilities"\)\)return 0/);
 assert.match(cap,/c.length\(\)==1&&BATCH_CLASSIFICATION.equals\(c.get\(0\)\)\)return 1/);
 assert.match(cap,/c.length\(\)==2&&BATCH_CLASSIFICATION.equals\(c.get\(0\)\)&&POCKET_SCHEDULE.equals\(c.get\(1\)\)&&snapshot.has\("enrichissement"\)\)return 2/);
 const auto=between('@ReactMethod public void publishAutomatic(', 'private long publishRichContent(');
 assert.match(auto,/if\(\(publicationCapabilityRevision\(snapshot\)==2\)!=data.optBoolean\("rich_schedule_capable",false\)\)\{\s*setSharingState\(target,"review",true\);promise.resolve\(false\);return;/);
 const publish=between('private long publishRichContent(', 'private JSONObject completedReceipt(');
 assert.ok(publish.indexOf('publicationCapabilityRevision(snapshot)')<publish.indexOf('request(data,"publish"'));
 assert.match(publish,/boolean batch=capabilities>=1;[\s\S]*put\("rich_schedule_capable",capabilities==2\)/);
 const read=between('@ReactMethod public void readCommand(', '@ReactMethod public void validateCommand(');
 assert.match(read,/if\(data.optBoolean\("rich_schedule_capable",false\)\)context.put\("revision",2\)/);
});
