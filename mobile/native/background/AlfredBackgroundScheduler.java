package fr.manu.alfred.banque;

import android.content.Context;
import android.content.SharedPreferences;
import androidx.work.BackoffPolicy;
import androidx.work.Constraints;
import androidx.work.Data;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.Operation;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/** Only package identifiers from the opt-in listener. No notification text,
 * financial content, credentials, or remote work requests enter WorkManager. */
public final class AlfredBackgroundScheduler {
 static final String BANK_WORK="alfred-notification-bank",SNAPSHOT_WORK="alfred-background-snapshot";
 static final String BANK="bank",SNAPSHOT="snapshot";
 private static final String STORE="alfred_background_work",PENDING="pending:",SEEN="seen:",SNAPSHOT_ON="snapshot_enabled";
 private static final long COOLDOWN_MS=5L*60000L,MAX_SIGNAL_AGE_MS=24L*60L*60000L;
 private static final int MAX_PACKAGES=32;
 private static final Object LOCK=new Object();
 private AlfredBackgroundScheduler(){}
 static SharedPreferences prefs(Context context){return context.getApplicationContext().getSharedPreferences(STORE,Context.MODE_PRIVATE);}
 static boolean validPackage(String id){return id!=null&&id.length()<=200&&id.matches("[A-Za-z0-9_]+(\\.[A-Za-z0-9_]+)+");}
 private static Constraints network(){return new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();}
 /** Notification listener's only entry point. Coalesce each package for five
  * minutes; bound retained IDs and never enqueue a job containing its text. */
 public static boolean enqueueBankNotification(Context context,String packageId){
  if(!validPackage(packageId))return false;
  Context app=context.getApplicationContext();
  synchronized(LOCK){
   SharedPreferences p=prefs(app);long now=System.currentTimeMillis(),last=p.getLong(SEEN+packageId,0);
   Map<String,Long> pending=pendingBankBatch(app);
   // Replace the previous generation after cooldown, even if still pending.
   // A previous import cannot acknowledge this newer notification.
   if(last>0&&now>=last&&now-last<COOLDOWN_MS)return false;
   if(!pending.containsKey(packageId)&&pending.size()>=MAX_PACKAGES)return false;
   SharedPreferences.Editor edit=p.edit().putLong(PENDING+packageId,now).putLong(SEEN+packageId,now);
   // Remove obsolete cooldown markers (no permanent history of notifications).
   for(Map.Entry<String,?> entry:p.getAll().entrySet())if(entry.getKey().startsWith(SEEN)&&entry.getValue() instanceof Long){
    long time=(Long)entry.getValue();if(!entry.getKey().equals(SEEN+packageId)&&(time>now||now-time>=COOLDOWN_MS))edit.remove(entry.getKey());
   }
   if(!edit.commit())return false;
   try{
    OneTimeWorkRequest work=new OneTimeWorkRequest.Builder(AlfredBackgroundWorker.class).setInputData(new Data.Builder().putString("kind",BANK).build())
     .setConstraints(network()).setInitialDelay(20,TimeUnit.SECONDS).setBackoffCriteria(BackoffPolicy.LINEAR,5,TimeUnit.MINUTES).build();
    // APPEND_OR_REPLACE avoids the KEEP race: a notification arriving just as
    // a worker finishes its captured batch must still get a subsequent job.
    Operation scheduled=WorkManager.getInstance(app).enqueueUniqueWork(BANK_WORK,ExistingWorkPolicy.APPEND_OR_REPLACE,work);
    // An asynchronous scheduling failure must not strand the package marker.
    scheduled.getResult().addListener(()->{try{scheduled.getResult().get();}catch(Exception failure){forgetFailedSchedule(app,packageId,now);}},Runnable::run);return true;
   }catch(Exception failure){forgetFailedSchedule(app,packageId,now);return false;}
  }
 }
 private static void forgetFailedSchedule(Context context,String id,long generation){
  synchronized(LOCK){SharedPreferences p=prefs(context);if(p.getLong(PENDING+id,-1)==generation)p.edit().remove(PENDING+id).remove(SEEN+id).commit();}
 }
 static Map<String,Long> pendingBankBatch(Context context){
  synchronized(LOCK){
   Map<String,Long> result=new HashMap<>();SharedPreferences p=prefs(context);SharedPreferences.Editor edit=p.edit();boolean dirty=false;long now=System.currentTimeMillis();
   for(Map.Entry<String,?> entry:p.getAll().entrySet())if(entry.getKey().startsWith(PENDING)&&entry.getValue() instanceof Long){
    String id=entry.getKey().substring(PENDING.length());long at=(Long)entry.getValue();
    if(validPackage(id)&&result.size()<MAX_PACKAGES&&at<=now&&now-at<=MAX_SIGNAL_AGE_MS)result.put(id,at);
    else{edit.remove(entry.getKey());dirty=true;}
   }
   if(dirty)edit.commit();return result;
  }
 }
 /** Remove only acknowledgements from this captured generation, not a new
  * notification received during import. Interrupted work keeps its queue. */
 static void acknowledgeBankBatch(Context context,Map<String,Long> captured){
  synchronized(LOCK){SharedPreferences p=prefs(context);SharedPreferences.Editor edit=p.edit();
   for(Map.Entry<String,Long> e:captured.entrySet())if(p.getLong(PENDING+e.getKey(),-1)==e.getValue())edit.remove(PENDING+e.getKey());
   edit.commit();
  }
 }
 public static boolean cancelBankNotifications(Context context){
  synchronized(LOCK){SharedPreferences p=prefs(context);SharedPreferences.Editor edit=p.edit();
   for(String key:p.getAll().keySet())if(key.startsWith(PENDING)||key.startsWith(SEEN))edit.remove(key);
   boolean cleared=edit.commit();AlfredBackgroundWorker.cancelKind(BANK);
   try{WorkManager.getInstance(context).cancelUniqueWork(BANK_WORK);return cleared;}catch(Exception ignored){return false;}
  }
 }
 static boolean snapshotEnabled(Context context){return prefs(context).getBoolean(SNAPSHOT_ON,false);}
 /** Called off the main thread. The scheduler flag is not an authorization
  * to publish: the independent native exact-scope grant remains mandatory. */
 static boolean configureSnapshot(Context context,boolean enabled)throws Exception{
  Context app=context.getApplicationContext();
  synchronized(LOCK){
   SharedPreferences p=prefs(app);WorkManager manager=WorkManager.getInstance(app);
   if(!p.edit().putBoolean(SNAPSHOT_ON,false).commit())return false;
   if(!enabled){AlfredBackgroundWorker.cancelKind(SNAPSHOT);manager.cancelUniqueWork(SNAPSHOT_WORK).getResult().get(30,TimeUnit.SECONDS);return true;}
   try{
    PeriodicWorkRequest work=new PeriodicWorkRequest.Builder(AlfredBackgroundWorker.class,30,TimeUnit.MINUTES)
     .setInputData(new Data.Builder().putString("kind",SNAPSHOT).build()).setConstraints(network()).setInitialDelay(30,TimeUnit.MINUTES)
     .setBackoffCriteria(BackoffPolicy.LINEAR,5,TimeUnit.MINUTES).build();
    manager.enqueueUniquePeriodicWork(SNAPSHOT_WORK,ExistingPeriodicWorkPolicy.KEEP,work).getResult().get(30,TimeUnit.SECONDS);
    if(p.edit().putBoolean(SNAPSHOT_ON,true).commit())return true;
    throw new IllegalStateException();
   }catch(Exception failure){p.edit().putBoolean(SNAPSHOT_ON,false).commit();manager.cancelUniqueWork(SNAPSHOT_WORK);throw failure;}
  }
 }
}
