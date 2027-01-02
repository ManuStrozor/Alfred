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

test('Native explicit family scope suspends automatic sharing and validates each stored exact grant',()=>{
 const edit=between('@ReactMethod public void setSharingScope(', '@ReactMethod public void stopAutomaticSharing(');
 const grant=between('private boolean autoGranted(', 'private JSONObject shareConfiguration(');
 const auto=between('@ReactMethod public void publishAutomatic(', 'private long publishRichContent(');
 const manual=between('@ReactMethod public void publishScoped(', '@ReactMethod public void publishAutomatic(');
 assert.match(edit,/next=checkedScope\(new JSONObject\(raw\)\)/);
 assert.match(edit,/!sameScope\(next,shareScope\(target\)\)[\s\S]*putString\(scopeKey\(target\),next.toString\(\)\)\.putBoolean\(autoKey\(target\),false\)/);
 assert.match(grant,/sameScope\(shareScope\(t\),data.optJSONObject\("auto_scope"\)\)/);
 assert.match(auto,/!sameScope\(data.optJSONObject\("auto_scope"\),snapshot.getJSONObject\("scope"\)\)\)\{\s*setSharingState\(target,"review",true\);promise.resolve\(false\);return;/);
 assert.ok(auto.indexOf('sameScope(data.optJSONObject("auto_scope")')<auto.indexOf('publishRichContent(data,document,proof,true,backgroundRun,consentVersion)'));
 assert.match(manual,/requested=checkedScope\(new JSONObject\(document\).getJSONObject\("scope"\)\)/);
 assert.match(manual,/!sameScope\(requested,shareScope\(target\)\)/);
 assert.match(manual,/data.put\("auto_scope",requested\).put\("auto_accounts",localDigest\(accounts\)\)/);
 // No implicit migration of an existing legacy permission or publication.
 assert.match(source,/raw==null\?new JSONObject\(\).put\("historique",90\).put\("libelles",false\).put\("epargne",false\):checkedScope\(new JSONObject\(raw\)\)/);
 assert.match(source,/publishedScope\(JSONObject data\)[\s\S]*scope=data.getJSONObject\("rich_scope"\);checkedScope\(scope\);return scope;/);
 const publish=between('private long publishRichContent(', 'private JSONObject completedReceipt(');
 assert.match(publish,/Object reminders=snapshotReminders\(snapshot\)/);
 assert.ok(publish.indexOf('snapshotReminders(snapshot)')<publish.indexOf('request(data,"publish"'));
 assert.match(publish,/put\("rich_scope",snapshot.getJSONObject\("scope"\)\)/);
 assert.match(publish,/put\("rich_reminders",reminders\)/);
 const read=between('@ReactMethod public void readCommand(', '@ReactMethod public void validateCommand(');
 assert.match(read,/put\("scope",publishedScope\(data\)\)/);
 assert.match(read,/put\("reminders",publishedReminders\(data\)\)/);
 for(const body of [between('@ReactMethod public void validateCommand(', '@ReactMethod public void validateBatchCommand('), between('@ReactMethod public void validateBatchCommand(', '@ReactMethod public void commandReceipt(')]){
  assert.match(body,/generation!=data.optLong\("rich_generation"\)\|\|!hashProjection\(document,proof\).equals\(data.optString\("rich_digest"\)\)/);
 }
});

test('Actual native scope validator executes canonical subset and reminder fixtures on JVM',t=>{
 const java=spawnSync('java',['-version'],{encoding:'utf8'});
 if(java.error?.code==='ENOENT'){t.skip('JDK absent');return;}
 assert.equal(java.status,0,java.stderr);
 // Execute the exact Java methods in a small standalone class. The in-memory
 // JSONObject/JSONArray fixture supplies only the accessor/ordering semantics
 // these methods use. Android JSON parsing, Keystore and UI are not simulated.
 const scopes=between('private static final List<String> SHARE_FAMILIES=', 'private JSONObject shareScope(');
 const same=source.match(/private static boolean sameScope\([^\n]*\}/)?.[0];
 const reminders=between('private static Object checkedReminders(', 'private static boolean sameReminders(');
 assert.ok(same);
 const dir=mkdtempSync(join(tmpdir(),'alfred-native-selective-'));
 try{
  const file=join(dir,'SelectiveScopeTest.java');
  writeFileSync(file,`import java.util.*;
class SelectiveScopeTest {
 static final class JSONObject {
  static final Object NULL=new Object(){ public String toString(){return "null";} };
  final Map<String,Object> fields=new LinkedHashMap<>();
  JSONObject put(String name,Object value){fields.put(name,value);return this;}
  boolean has(String name){return fields.containsKey(name);}
  int length(){return fields.size();}
  Object get(String name){if(!has(name))throw new IllegalArgumentException();return fields.get(name);}
  JSONObject getJSONObject(String name){return (JSONObject)get(name);}
  JSONArray getJSONArray(String name){return (JSONArray)get(name);}
  int getInt(String name){Object v=get(name);return v instanceof Number?((Number)v).intValue():Integer.parseInt(v.toString());}
  boolean getBoolean(String name){return (Boolean)get(name);}
  boolean optBoolean(String name,boolean fallback){return has(name)?getBoolean(name):fallback;}
  int optInt(String name,int fallback){return has(name)?getInt(name):fallback;}
  public String toString(){return fields.toString();}
 }
 static final class JSONArray {
  final List<Object> items=new ArrayList<>();
  JSONArray put(Object value){items.add(value);return this;}
  Object get(int index){return items.get(index);}
  int length(){return items.size();}
  public String toString(){return items.toString();}
 }
 ${scopes}
 ${same}
 ${reminders}
 interface Job{void run() throws Exception;}
 static void rejects(Job job) throws Exception {try{job.run();throw new AssertionError("Unexpected success");}catch(IllegalArgumentException|ClassCastException expected){}}
 static void check(boolean value){if(!value)throw new AssertionError();}
 static JSONObject legacy(){return new JSONObject().put("historique",90).put("libelles",false).put("epargne",false);}
 static JSONArray list(Object... names){JSONArray r=new JSONArray();for(Object value:names)r.put(value);return r;}
 static JSONObject with(Object names){return legacy().put("familles",names);}
 static JSONObject state(){return new JSONObject().put("actifs",true).put("autorises",true).put("sains",true).put("delai_jours",3);}
 static JSONObject snapshot(JSONObject scope,Object reminder){return new JSONObject().put("scope",scope).put("analyse_version",1).put("enrichissement",new JSONObject().put("rappels",reminder));}
 static JSONObject publication(JSONObject scope,Object reminder){return new JSONObject().put("rich_scope",scope).put("rich_analysis_version",1).put("rich_enriched",true).put("rich_reminders",reminder);}
 public static void main(String[] args) throws Exception {
  JSONObject old=legacy(),none=with(list()),partial=with(list("budget","operations","rappels")),all=with(list(SHARE_FAMILIES.toArray()));
  check(!checkedScope(old).has("familles"));check(checkedScope(none).getJSONArray("familles").length()==0);
  check(checkedScope(partial).getJSONArray("familles").toString().equals("[budget, operations, rappels]"));
  check(checkedScope(all).getJSONArray("familles").length()==11);
  check(sameScope(old,legacy()));check(sameScope(none,with(list())));check(sameScope(partial,with(list("budget","operations","rappels"))));
  check(!sameScope(old,all)&&!sameScope(old,none)&&!sameScope(all,partial));
  check(sameScope(partial,new JSONObject().put("epargne",false).put("familles",list("budget","operations","rappels")).put("libelles",false).put("historique",90)));
  for(Object malformed:new Object[]{JSONObject.NULL,"operations",true,new JSONObject(),list("x"),list("operations","operations"),list("operations","budget"),list("rappels","comptes"),list(JSONObject.NULL),list(7),list(true)})rejects(()->checkedScope(with(malformed)));
  rejects(()->checkedScope(legacy().put("unknown",true)));rejects(()->checkedScope(partial.put("unknown",true)));rejects(()->checkedScope(legacy().put("historique","90")));rejects(()->checkedScope(legacy().put("historique",90.0)));rejects(()->checkedScope(legacy().put("historique",60)));rejects(()->checkedScope(legacy().put("libelles",0)));rejects(()->checkedScope(legacy().put("epargne",null)));
  JSONObject reminder=state();
  check(snapshotReminders(snapshot(old,reminder))==reminder);check(snapshotReminders(snapshot(none,JSONObject.NULL))==JSONObject.NULL);
  check(snapshotReminders(snapshot(with(list("rappels")),JSONObject.NULL))==JSONObject.NULL);
  check(snapshotReminders(snapshot(with(list("rappels")),reminder))==reminder);
  rejects(()->snapshotReminders(snapshot(none,reminder)));
  rejects(()->snapshotReminders(new JSONObject().put("scope",none)));
  rejects(()->snapshotReminders(new JSONObject().put("scope",none).put("enrichissement",new JSONObject().put("rappels",JSONObject.NULL))));
  rejects(()->snapshotReminders(new JSONObject().put("scope",none).put("analyse_version",1).put("enrichissement",new JSONObject())));
  check(snapshotReminders(new JSONObject().put("scope",old))==JSONObject.NULL);
  check(publishedReminders(publication(none,JSONObject.NULL))==JSONObject.NULL);
  check(publishedReminders(publication(old,reminder))==reminder);
  check(publishedReminders(publication(with(list("rappels")),reminder))==reminder);
  rejects(()->publishedReminders(publication(none,reminder)));
  rejects(()->publishedReminders(publication(none,JSONObject.NULL).put("rich_enriched",false)));
  // Retain original key order, and do not cast an explicit-all scope to legacy.
  JSONObject original=new JSONObject().put("familles",list("comptes","rappels")).put("epargne",false).put("libelles",false).put("historique",90);
  check(publishedScope(publication(original,reminder))==original);
  check(!sameScope(publishedScope(publication(all,reminder)),old));
 }
}`);
  const result=spawnSync('java',[file],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr+result.stdout);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
