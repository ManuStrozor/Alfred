package fr.manu.alfred.banque;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.service.notification.StatusBarNotification;
import java.util.HashSet;
import java.util.Iterator;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONException;

/** A bounded native projection of pocket occurrence identities and civil dates.
 * No ledger, balances, amount, network, or background React initialization. */
final class PocketReminderScheduler {
 static final String ALARM="fr.manu.alfred.banque.POCKET_DUE_REMINDER";
 static final String CHANNEL="alfred_pocket_due_v1";
 private static final String TAG_PREFIX="alfred.due.";
 private static final int MAX_EVENTS=8192,MAX_JSON=3000000,BATCH=16;
 private static final int NOTIFICATION_ID=73;
 private static SharedPreferences prefs(Context c){return c.getSharedPreferences("alfred_pocket_due_v1",Context.MODE_PRIVATE);}
 static boolean enabled(Context c){return prefs(c).getBoolean("enabled",false);}
 static int lead(Context c){int v=prefs(c).getInt("lead",3);return DueReminderClock.leadValid(v)?v:3;}
 static boolean healthy(Context c){return !enabled(c)||prefs(c).getBoolean("healthy",false);}
 private static NotificationManager notifications(Context c){return (NotificationManager)c.getSystemService(Context.NOTIFICATION_SERVICE);}
 static boolean allowed(Context c){
  NotificationManager n=notifications(c);if(n==null||!n.areNotificationsEnabled())return false;
  if(Build.VERSION.SDK_INT>=26){NotificationChannel channel=n.getNotificationChannel(CHANNEL);return channel==null||channel.getImportance()!=NotificationManager.IMPORTANCE_NONE;}
  return true;
 }
 private static void createChannel(Context c){if(Build.VERSION.SDK_INT>=26){NotificationManager n=notifications(c);if(n!=null){NotificationChannel channel=new NotificationChannel(CHANNEL,"Échéances des pochettes",NotificationManager.IMPORTANCE_DEFAULT);channel.setDescription("Rappels locaux avant une échéance configurée dans Alfred.");channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);n.createNotificationChannel(channel);}}}
 private static PendingIntent alarm(Context c){return PendingIntent.getBroadcast(c,73,new Intent(c,PocketReminderReceiver.class).setAction(ALARM),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);}
 private static void cancelAlarm(Context c){AlarmManager am=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);if(am!=null)am.cancel(alarm(c));}
 private static void cancelShown(Context c,HashSet<String> keep){
  NotificationManager n=notifications(c);if(n==null)return;
  for(StatusBarNotification s:n.getActiveNotifications()){String tag=s.getTag();if(tag!=null&&tag.startsWith(TAG_PREFIX)&&(keep==null||!keep.contains(tag.substring(TAG_PREFIX.length()))))n.cancel(tag,s.getId());}
 }
 private static JSONArray events(Context c)throws JSONException{return new JSONArray(prefs(c).getString("events","[]"));}
 private static JSONObject sent(Context c)throws JSONException{return new JSONObject(prefs(c).getString("sent","{}"));}
 private static boolean safeId(String x){if(x==null||x.isEmpty()||x.length()>256)return false;for(int i=0;i<x.length();i++)if(x.charAt(i)<32||x.charAt(i)==127)return false;return true;}
 private static String key(JSONObject e)throws Exception{
  // Deterministic identity of the actual occurrence, not its name, amount, or
  // choice of lead. Reconfiguring or renaming cannot resend the same event.
  return DueReminderClock.occurrenceToken(e.getString("accountId"),e.getString("pocketId"),e.getString("date"));
 }
 private static JSONArray validate(String raw)throws Exception{
  if(raw==null||raw.length()>MAX_JSON)throw new IllegalArgumentException("Too many reminders");
  JSONObject plan=new JSONObject(raw);JSONArray array=plan.getJSONArray("events");if(plan.optInt("version")!=1||array.length()>MAX_EVENTS)throw new IllegalArgumentException("Invalid reminder plan");
  JSONArray out=new JSONArray();HashSet<String> unique=new HashSet<>();String previous="";
  for(int i=0;i<array.length();i++){
   JSONObject e=array.getJSONObject(i);String account=e.getString("accountId"),pocket=e.getString("pocketId"),date=e.getString("date"),name=e.getString("name");
   if(!safeId(account)||!safeId(pocket)||!DueReminderClock.validDate(date)||name.isEmpty()||name.length()>120||previous.compareTo(date)>0)throw new IllegalArgumentException("Invalid reminder");previous=date;
   JSONObject item=new JSONObject().put("accountId",account).put("pocketId",pocket).put("date",date).put("name",name.replaceAll("[\\x00-\\x1f\\x7f]"," "));
   String token=key(item);if(!unique.add(token))continue;item.put("token",token);out.put(item);
  }
  return out;
 }
 private static JSONObject prune(JSONObject prior,long now)throws Exception{
  String oldest=DueReminderClock.addDays(DueReminderClock.day(now),-400);JSONObject kept=new JSONObject();Iterator<String> keys=prior.keys();
  while(keys.hasNext()){String k=keys.next(),d=prior.optString(k);if(k.matches("[0-9a-f]{64}")&&DueReminderClock.validDate(d)&&d.compareTo(oldest)>=0)kept.put(k,d);}
  return kept;
 }
 /** Replace the complete projection, never append older occurrences. */
 private static boolean replace(Context c,boolean enabled,int lead,JSONArray plan)throws Exception{
  long now=System.currentTimeMillis();SharedPreferences p=prefs(c);JSONObject history;if(enabled)history=prune(sent(c),now);else{try{history=prune(sent(c),now);}catch(Exception e){history=null;}}
  HashSet<String> keep=new HashSet<>();for(int i=0;i<plan.length();i++)keep.add(plan.getJSONObject(i).getString("token"));
  SharedPreferences.Editor edit=p.edit().putBoolean("enabled",enabled).putInt("lead",lead).putBoolean("healthy",true).putString("events",plan.toString());if(history!=null)edit.putString("sent",history.toString());if(!edit.commit())return false;
  try{if(!enabled){cancelAlarm(c);cancelShown(c,null);}else{cancelShown(c,keep);reschedule(c,now);}return true;}catch(Exception e){if(enabled)invalidate(c,true);return false;}
 }
 static synchronized boolean configure(Context c,boolean requested,int lead,String raw){
  if(!DueReminderClock.leadValid(lead))return false;
  try{
   if(!requested)return replace(c,false,lead,new JSONArray());
   if(!allowed(c))return false;createChannel(c);if(!allowed(c))return false;
   return replace(c,true,lead,validate(raw));
  }catch(Exception e){return false;}
 }
 static synchronized boolean publish(Context c,String raw){
  if(!enabled(c))return true;
  try{return replace(c,true,lead(c),validate(raw));}catch(Exception e){invalidate(c,true);return false;}
 }
 /** Before a mutation, or after a failed local read, remove outdated plans.
  * Keep the sent ledger so a re-publication cannot cause duplicate alerts. */
 static synchronized boolean invalidate(Context c,boolean clearShown){
  if(!enabled(c))return true;
  SharedPreferences.Editor editor=prefs(c).edit().putBoolean("healthy",false);if(clearShown)editor.remove("events");boolean stored=editor.commit();
  try{cancelAlarm(c);if(clearShown)cancelShown(c,null);}catch(Exception e){return false;}
  return stored;
 }
 private static void reschedule(Context c,long now)throws JSONException{
  cancelAlarm(c);if(!enabled(c)||!healthy(c))return;if(!allowed(c)){cancelShown(c,null);return;}
  int lead=lead(c);JSONArray arr=events(c);JSONObject sent=sent(c);long next=Long.MAX_VALUE;String today=DueReminderClock.day(now);
  // Validated events are sorted by occurrence date; all share one lead.
  for(int i=0;i<arr.length();i++){JSONObject e=arr.getJSONObject(i);String date=e.getString("date");if(date.compareTo(today)<0||sent.has(e.getString("token")))continue;long t=DueReminderClock.next(date,lead,now);if(t>=0){next=t;break;}}
  if(next==Long.MAX_VALUE)return;
  AlarmManager am=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);if(am==null)throw new IllegalStateException("Alarm service unavailable");
  // One inexact alarm for all occurrences. No exact alarm permission, periodic
  // polling or long-running foreground service. Doze may defer delivery.
  am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,alarm(c));
 }
 static synchronized void onSystemEvent(Context c){try{reschedule(c,System.currentTimeMillis());}catch(Exception e){prefs(c).edit().putBoolean("healthy",false).commit();}}
 private static Notification.Builder builder(Context c){return Build.VERSION.SDK_INT>=26?new Notification.Builder(c,CHANNEL):new Notification.Builder(c);}
 private static void post(Context c,JSONObject e,long now)throws Exception{
  String token=e.getString("token");int days=DueReminderClock.daysUntil(e.getString("date"),now);
  if(days<0)return;
  String body=days==0?"Arrive à échéance aujourd’hui.":days==1?"Arrive à échéance demain.":"Arrive à échéance dans "+days+" jours.";
  Intent open=new Intent(c,MainActivity.class).setAction(Intent.ACTION_VIEW).setData(Uri.parse("alfred-prive://reminder/pocket/"+token)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
  PendingIntent content=PendingIntent.getActivity(c,0,open,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
  Notification publicVersion=builder(c).setSmallIcon(R.drawable.alfred_reminder_icon).setContentTitle("Alfred").setContentText("Une échéance de pochette approche.").setVisibility(Notification.VISIBILITY_PUBLIC).build();
  Notification n=builder(c).setSmallIcon(R.drawable.alfred_reminder_icon).setContentTitle(e.getString("name")).setContentText(body).setCategory(Notification.CATEGORY_REMINDER).setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(publicVersion).setContentIntent(content).setOnlyAlertOnce(true).setAutoCancel(true).build();
  notifications(c).notify(TAG_PREFIX+token,NOTIFICATION_ID,n);
 }
 static synchronized void deliver(Context c){
  try{
   if(!enabled(c)||!healthy(c)||!allowed(c)){cancelAlarm(c);if(!allowed(c))cancelShown(c,null);return;}
   createChannel(c);if(!allowed(c))return;
   long now=System.currentTimeMillis();int lead=lead(c),count=0;JSONArray arr=events(c);JSONObject sent=prune(sent(c),now);String today=DueReminderClock.day(now),cutoff=DueReminderClock.addDays(today,lead);
   for(int i=0;i<arr.length()&&count<BATCH;i++){
    JSONObject e=arr.optJSONObject(i);if(e==null)continue;String token=e.optString("token"),date=e.optString("date");
    if(date.compareTo(cutoff)>0)break;if(date.compareTo(today)<0||!token.matches("[0-9a-f]{64}")||sent.has(token)||!DueReminderClock.ready(date,lead,now))continue;
    if(!allowed(c))break;
    // Record before posting. Durable once-only delivery beats replay after a
    // process death between notify and storage; an OS crash can miss an alert.
    sent.put(token,date);if(!prefs(c).edit().putString("sent",sent.toString()).commit())throw new IllegalStateException("Reminder history not committed");
    post(c,e,now);
    count++;
   }
   reschedule(c,now);
  }catch(Exception e){try{cancelAlarm(c);}catch(Exception ignored){}prefs(c).edit().putBoolean("healthy",false).commit();}
 }
 static synchronized JSONObject target(Context c,String token)throws JSONException{
  if(!enabled(c)||token==null||!token.matches("[0-9a-f]{64}")||!sent(c).has(token))return null;
  JSONArray arr=events(c);for(int i=0;i<arr.length();i++){JSONObject e=arr.optJSONObject(i);if(e!=null&&token.equals(e.optString("token")))return e;}
  return null;
 }
}
