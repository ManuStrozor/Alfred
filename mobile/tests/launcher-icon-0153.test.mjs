import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import plugin from '../plugins/withAlfredLauncherIcon.js';
const at=path=>readFileSync(new URL('../'+path,import.meta.url));
const json=path=>JSON.parse(at(path));
const ids=['original','mono','dark','light','ocean','violet','forest'];
const pkg='fr.manu.alfred.banque';
const mainFilter={'action':[{$:{'android:name':'android.intent.action.MAIN'}}],'category':[{$:{'android:name':'android.intent.category.LAUNCHER'}}]};
const views=[{'action':[{$:{'android:name':'android.intent.action.VIEW'}}],'data':[{$:{'android:scheme':'alfred-prive'}}]},{...{ $:{'android:autoVerify':'true'}},action:[{$:{'android:name':'android.intent.action.VIEW'}}],data:[{$:{'android:scheme':'https','android:host':'alfred.manustrozor.workers.dev','android:path':'/app/return'}}]}];
test('Manifest changes only MAIN/LAUNCHER to seven aliases; deep links, widgets and package preserved; idempotent',()=>{
 const main={$:{'android:name':'.MainActivity','android:exported':'true','android:launchMode':'singleTask'},'intent-filter':[mainFilter,...views]};
 const widget={$:{'android:name':'DonutWidgetProvider','android:exported':'false'}};
 const originalApp={$:{'android:icon':'@mipmap/ic_launcher','android:allowBackup':'false'},activity:[main],receiver:[widget]};
 const manifest={application:[originalApp],'uses-permission':[{$:{'android:name':'android.permission.INTERNET'}}]};
 const initial=structuredClone(manifest);
 plugin.configureManifest(manifest);
 const result=structuredClone(manifest);
 plugin.configureManifest(manifest);
 assert.deepEqual(manifest,result);
 assert.deepEqual(main['intent-filter'],views);
 assert.deepEqual(main.$,initial.application[0].activity[0].$);
 assert.deepEqual(originalApp.$,initial.application[0].$);
 assert.deepEqual(originalApp.receiver,initial.application[0].receiver);
 assert.deepEqual(manifest['uses-permission'],initial['uses-permission']);
 const aliases=originalApp['activity-alias'];
 assert.equal(aliases.length,ids.length);
 assert.equal(aliases.filter(a=>a.$['android:enabled']==='true').length,1);
 for(let i=0;i<ids.length;i++){
  const id=ids[i],a=aliases[i];
  assert.equal(a.$['android:name'],pkg+'.LauncherIcon'+id[0].toUpperCase()+id.slice(1));
  assert.equal(a.$['android:targetActivity'],'.MainActivity');
  assert.equal(a.$['android:icon'],id==='original'?'@mipmap/ic_launcher':'@mipmap/alfred_launcher_'+id);
  assert.deepEqual(a['intent-filter'],[mainFilter]);
  assert.equal(a.$['android:label'],'@string/app_name');
 }
});
test('Asset catalog, Java IDs and JS options agree; original app identity unchanged and actual previews packaged',()=>{
 const app=json('app.json').expo;
 assert.equal(app.android.package,pkg);
 assert.equal(app.icon,'./assets/alfred-icon.png');
 assert.equal(app.android.adaptiveIcon.foregroundImage,'./assets/alfred-adaptive.png');
 assert.equal(app.android.adaptiveIcon.backgroundColor,'#0d0d1a');
 assert.ok(app.plugins.includes('./plugins/withAlfredLauncherIcon.js'));
 assert.deepEqual(Object.keys(plugin.PALETTES),ids);
 const ts=at('src/design/LauncherIcon.ts').toString();
 const java=at('native/launcher/AlfredLauncherIconPackage.java').toString();
 assert.deepEqual([...ts.matchAll(/\{id:'([^']+)',label:/g)].map(v=>v[1]),ids);
 assert.deepEqual([...java.matchAll(/IDS = \{([^}]+)\}/g)][0][1].match(/"[^"]+"/g).map(s=>JSON.parse(s)),ids);
 assert.match(java,/DONT_KILL_APP/);
 assert.doesNotMatch(java,/killProcess|clearApplicationUserData|System\.exit/);
 for(const id of ids.slice(1)){
  for(const [suffix,dim] of [['-foreground',432],['',192]]){
   const b=at('assets/launcher/'+id+suffix+'.png');
   assert.equal(b.subarray(1,4).toString(),'PNG');assert.equal(b.readUInt32BE(16),dim);assert.equal(b.readUInt32BE(20),dim);
   assert.ok(b.length<60000);
  }
  assert.ok(ts.includes("assets/launcher/"+id+".png"));
 }
});
test('Native bridge logic via exact source with fake PackageManager: atomic modern, fallback legacy, upgrade and rollback',t=>{
 if(spawnSync('java',['-version'],{encoding:'utf8'}).status!==0){t.skip('JVM absent (native compile in Android CI)');return;}
 const dir=mkdtempSync(join(tmpdir(),'alfred-launcher-'));
 try{
 const source=at('native/launcher/AlfredLauncherIconPackage.java').toString().replace(/^package .*;\n/m,'').replace(/^import (?!java\.).*;\n/gm,'').replace('public final class AlfredLauncherIconPackage','final class AlfredLauncherIconPackage');
 // Stub only Android/React boundaries, execute actual Java source and verify the external
 // native module API. This is not a device/launcher/Android-framework instrumentation test.
 const harness=`import java.util.*;
public class LauncherContract {
 static void check(boolean b){if(!b)throw new AssertionError();}
 static Promise get(NativeModule m){Promise p=new Promise();((ReactContextBaseJavaModule)m).call("getLauncherIcon",null,p);return p;}
 static Promise set(NativeModule m,String s){Promise p=new Promise();((ReactContextBaseJavaModule)m).call("setLauncherIcon",s,p);return p;}
 static NativeModule newModule(ReactApplicationContext c){return new AlfredLauncherIconPackage().createNativeModules(c).get(0);}
 public static void main(String[] args) {
  ReactApplicationContext c=new ReactApplicationContext();
  Build.VERSION.SDK_INT=33;
  NativeModule m=newModule(c);
  check("original".equals(get(m).value));
  check(set(m,"ocean").ok&&c.pm.atomic==1&&c.pm.active()==1&&"ocean".equals(get(m).value));
  check(set(m,"ocean").ok&&c.pm.atomic==1);
  check(!set(m,"bogus").ok&&c.pm.active()==1);
  check("ocean".equals(get(newModule(c)).value)); // process/module restart – package-manager state authoritative
  check(set(m,"original").ok&&c.pm.active()==1);
  Build.VERSION.SDK_INT=32;
  check(set(m,"forest").ok&&c.pm.active()==1&&"forest".equals(get(m).value));
  c.pm.failDisable=true;
  check(!set(m,"light").ok&&c.pm.active()==1&&"forest".equals(get(m).value));
  c.pm.setComponentEnabledSetting(new ComponentName("p","fr.manu.alfred.banque.LauncherIconMono"),1,1);
  check(c.pm.active()==2&&"forest".equals(get(m).value)&&c.pm.active()==1);
  check(set(m,"original").ok&&c.pm.active()==1);
  System.out.println("Launcher bridge assertions passed");
 }
}
interface NativeModule {}
interface ReactPackage {List<NativeModule> createNativeModules(ReactApplicationContext c); List<ViewManager> createViewManagers(ReactApplicationContext c);}
class ViewManager {}
@interface ReactMethod {}
class Promise {boolean ok=false;Object value;void resolve(Object v){ok=true;value=v;}void reject(String c,String m){ok=false;value=c;}}
class ReactContextBaseJavaModule implements NativeModule {
 ReactContextBaseJavaModule(ReactApplicationContext c){}
 public String getName(){return "";}
 void call(String n,String id,Promise p){try{var method=id==null?getClass().getMethod(n,Promise.class):getClass().getMethod(n,String.class,Promise.class);method.setAccessible(true);if(id==null)method.invoke(this,p);else method.invoke(this,id,p);}catch(Exception e){throw new RuntimeException(e);}}
}
class ReactApplicationContext {
 final PackageManager pm=new PackageManager(); final SharedPreferences preferences=new SharedPreferences();
 PackageManager getPackageManager(){return pm;} String getPackageName(){return "fr.manu.alfred.banque";}
 SharedPreferences getSharedPreferences(String n,int m){return preferences;}
}
class SharedPreferences {
 final Map<String,String> values=new HashMap<>();
 String getString(String n,String d){return values.getOrDefault(n,d);}
 SharedPreferences edit(){return this;} SharedPreferences putString(String k,String v){values.put(k,v);return this;} void apply(){}
}
class ComponentName {final String n;ComponentName(String pkg,String n){this.n=n;}}
class ActivityInfo {String targetActivity="fr.manu.alfred.banque.MainActivity";}
class Build {static class VERSION{static int SDK_INT;}static class VERSION_CODES{static int TIRAMISU=33;}}
class PackageManager {
 static final int COMPONENT_ENABLED_STATE_DEFAULT=0,COMPONENT_ENABLED_STATE_ENABLED=1,COMPONENT_ENABLED_STATE_DISABLED=2,DONT_KILL_APP=1,MATCH_DISABLED_COMPONENTS=512;
 static class NameNotFoundException extends Exception {}
 static class ComponentEnabledSetting {final ComponentName n;final int s;final int f;ComponentEnabledSetting(ComponentName n,int s,int f){this.n=n;this.s=s;this.f=f;}}
 final Map<String,Integer> states=new HashMap<>();int atomic=0;boolean failDisable=false;
 ActivityInfo getActivityInfo(ComponentName n,int flags){valid(n);return new ActivityInfo();}
 void valid(ComponentName n){if(!n.n.startsWith("fr.manu.alfred.banque.LauncherIcon"))throw new AssertionError("real activity touched");}
 int getComponentEnabledSetting(ComponentName n){valid(n);return states.getOrDefault(n.n,0);}
 int active(){int count=0;for(String id:List.of("Original","Mono","Dark","Light","Ocean","Violet","Forest")){int state=states.getOrDefault("fr.manu.alfred.banque.LauncherIcon"+id,0);if(state==1||(state==0&&id.equals("Original")))count++;}return count;}
 void setComponentEnabledSetting(ComponentName n,int s,int f){valid(n);if(f!=1)throw new AssertionError("DONT_KILL_APP missing");if(failDisable&&s==2){failDisable=false;throw new IllegalStateException();}states.put(n.n,s);if(active()<1)throw new AssertionError("launcher gap");}
 void setComponentEnabledSettings(List<ComponentEnabledSetting> settings){atomic++;for(var s:settings){valid(s.n);if(s.f!=1)throw new AssertionError();states.put(s.n.n,s.s);}if(active()!=1)throw new AssertionError("not atomic");}
}`;
 // Source launcher compiles one file; keep import statements before the harness's classes.
 const imports=source.match(/^import java\..*;$/gm).join('\n');
 const body=source.replace(/^import java\..*;\n/gm,'');
 const file=join(dir,'LauncherContract.java');
 writeFileSync(file,imports+'\n'+harness+'\n'+body);
 const result=spawnSync('java',[file],{encoding:'utf8',timeout:30000});
 assert.equal(result.status,0,result.stderr);
 assert.match(result.stdout,/Launcher bridge assertions passed/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
