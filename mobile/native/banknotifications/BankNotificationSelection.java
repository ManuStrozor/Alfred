package fr.manu.alfred.banque;

import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.provider.Settings;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** Only explicit bank preferences and package identifiers; never notification content. */
final class BankNotificationSelection {
 static final String[] PACKAGES={"com.revolut.revolut","de.traderepublic.app","fr.lcl.android.customerarea"};
 private static final Set<String> ALLOWED=new HashSet<>(Arrays.asList(PACKAGES));
 static final String PREFS="alfred_bank_notification_settings", ENABLED="enabled", SELECTIONS="selections";
 static SharedPreferences prefs(Context c){return c.getSharedPreferences(PREFS,Context.MODE_PRIVATE);}
 static boolean access(Context c){
  ComponentName target=new ComponentName(c,AlfredBankNotificationListener.class);
  try{
   if(Build.VERSION.SDK_INT>=27){NotificationManager manager=(NotificationManager)c.getSystemService(Context.NOTIFICATION_SERVICE);return manager!=null&&manager.isNotificationListenerAccessGranted(target);}
   String granted=Settings.Secure.getString(c.getContentResolver(),"enabled_notification_listeners");
   if(granted!=null)for(String name:granted.split(":")){ComponentName component=ComponentName.unflattenFromString(name);if(target.equals(component))return true;}
  }catch(Exception ignored){}
  return false;
 }
 static boolean installed(Context c,String pkg){
  if(!ALLOWED.contains(pkg))return false;
  try{PackageInfo info=c.getPackageManager().getPackageInfo(pkg,0);return info.applicationInfo!=null&&info.applicationInfo.enabled;}catch(Exception ignored){return false;}
 }
 static synchronized JSONArray selected(Context c){try{return validate(prefs(c).getString(SELECTIONS,"[]"));}catch(Exception ignored){return new JSONArray();}}
 static JSONArray validate(String raw) throws Exception {
  JSONArray values=new JSONArray(raw),result=new JSONArray();Set<String> names=new HashSet<>();
  if(values.length()>12)throw new IllegalArgumentException();
  for(int i=0;i<values.length();i++){
   JSONObject value=values.getJSONObject(i);String bank=value.getString("institution"),pkg=value.getString("packageId");
   if(bank.isEmpty()||bank.length()>180||!names.add(bank)||!ALLOWED.contains(pkg))throw new IllegalArgumentException();
   JSONObject item=new JSONObject();item.put("institution",bank);item.put("packageId",pkg);result.put(item);
  }
  return result;
 }
 static synchronized boolean enabled(Context c){return prefs(c).getBoolean(ENABLED,false);}
 static synchronized boolean packageAllowed(Context c,String pkg){
  if(!ALLOWED.contains(pkg)||!enabled(c)||!access(c)||!installed(c,pkg))return false;
  JSONArray selected=selected(c);for(int i=0;i<selected.length();i++)if(pkg.equals(selected.optJSONObject(i).optString("packageId")))return true;
  return false;
 }
 static void configure(Context c,boolean enabled,String raw)throws Exception{
  synchronized(BankNotificationSelection.class){
   JSONArray selected=validate(raw);if(enabled&&(!access(c)||selected.length()==0))throw new IllegalArgumentException();
   if(enabled)for(int i=0;i<selected.length();i++)if(!installed(c,selected.getJSONObject(i).getString("packageId")))throw new IllegalArgumentException();
   if(!prefs(c).edit().putBoolean(ENABLED,enabled).putString(SELECTIONS,selected.toString()).commit())throw new IllegalStateException();
  }
  // Never hold the selection monitor when calling the scheduler's own lock.
  // Preference changes discard stale work; future authorized signals can enqueue again.
  AlfredBackgroundScheduler.cancelBankNotifications(c);
 }
 static boolean remove(Context c,String institution){
  boolean ok;
  synchronized(BankNotificationSelection.class){
   JSONArray prior=selected(c),next=new JSONArray();for(int i=0;i<prior.length();i++){JSONObject item=prior.optJSONObject(i);if(!institution.equals(item.optString("institution")))next.put(item);}
   if(next.length()==prior.length())return true;
   ok=prefs(c).edit().putBoolean(ENABLED,enabled(c)&&next.length()>0).putString(SELECTIONS,next.toString()).commit();
  }
  if(ok)AlfredBackgroundScheduler.cancelBankNotifications(c);return ok;
 }
 static boolean clear(Context c){boolean ok;synchronized(BankNotificationSelection.class){ok=prefs(c).edit().remove(SELECTIONS).putBoolean(ENABLED,false).commit();}if(ok)AlfredBackgroundScheduler.cancelBankNotifications(c);return ok;}
}
