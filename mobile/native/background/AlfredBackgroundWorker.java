package fr.manu.alfred.banque;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.os.UserManager;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import com.facebook.react.ReactApplication;
import com.facebook.react.ReactHost;
import com.facebook.react.ReactInstanceEventListener;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.interfaces.TaskInterface;
import com.facebook.react.jstasks.HeadlessJsTaskConfig;
import com.facebook.react.jstasks.HeadlessJsTaskContext;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

/** WorkManager provides the Android process/job lifetime, so no Activity,
 * background-started Service or foreground-service notification is necessary.
 * Start the very same Expo ReactHost used by MainApplication on the UI thread.
 * A task timeout is NOT success and does not unlock any SQLite operation. */
public final class AlfredBackgroundWorker extends Worker {
 static final String TASK="AlfredBackgroundWork";
 private static final long TIMEOUT_MS=7L*60000L;
 private static final int MAX_ATTEMPTS=3;
 private static final Handler MAIN=new Handler(Looper.getMainLooper());
 private static final ConcurrentHashMap<String,Job> jobs=new ConcurrentHashMap<>();
 private volatile Job current;
 static final class Job {
  final String id=UUID.randomUUID().toString(),kind;
  final AtomicBoolean cancelled=new AtomicBoolean(),launched=new AtomicBoolean();
  final AtomicReference<String> result=new AtomicReference<>();
  final CountDownLatch done=new CountDownLatch(1);
  volatile ReactHost host;volatile ReactInstanceEventListener listener;volatile TaskInterface<Void> startup;
  Job(String kind){this.kind=kind;}
  boolean active(){return !cancelled.get()&&result.get()==null&&jobs.get(id)==this;}
  void cancel(){cancelled.set(true);done.countDown();}
  boolean complete(String value){if(!active()||!result.compareAndSet(null,value))return false;done.countDown();return true;}
  void removeListener(){ReactHost h=host;ReactInstanceEventListener l=listener;listener=null;if(h!=null&&l!=null)h.removeReactInstanceEventListener(l);}
 }
 public AlfredBackgroundWorker(@NonNull Context context,@NonNull WorkerParameters params){super(context,params);}
 static boolean cancelled(String token){if(token==null)return true;Job job=jobs.get(token);return job==null||!job.active();}
 static boolean complete(String token,String result){
  if(token==null)return false;
  if(!"success".equals(result)&&!"retry".equals(result)&&!"cancelled".equals(result))return false;
  Job job=jobs.get(token);return job!=null&&job.complete(result);
 }
 static void cancelKind(String kind){for(Job job:jobs.values())if(job.kind.equals(kind))job.cancel();}
 @Override public void onStopped(){super.onStopped();Job job=current;if(job!=null)job.cancel();}
 private void startHeadless(Job job,Map<String,Long> packages){
  MAIN.post(()->{
   if(!job.active())return;
   try{
    ReactApplication app=(ReactApplication)getApplicationContext();ReactHost host=app.getReactHost();
    if(host==null)throw new IllegalStateException("ReactHost indisponible");job.host=host;
    ReactContext context=host.getCurrentReactContext();
    if(context!=null&&context.hasActiveReactInstance()){launch(job,context,packages);return;}
    ReactInstanceEventListener listener=ctx->launch(job,ctx,packages);job.listener=listener;host.addReactInstanceEventListener(listener);
    // Register then re-check in case an activity initialized the same host.
    context=host.getCurrentReactContext();
    if(context!=null&&context.hasActiveReactInstance())launch(job,context,packages);
    else if(job.active())job.startup=host.start();
   }catch(Exception failure){job.removeListener();job.complete("retry");}
  });
 }
 private static void launch(Job job,ReactContext context,Map<String,Long> packages){
  if(!job.active()||!job.launched.compareAndSet(false,true)){job.removeListener();return;}
  job.removeListener();
  if(!context.hasActiveReactInstance()){job.complete("retry");return;}
  try{
   WritableMap args=Arguments.createMap();args.putString("kind",job.kind);args.putString("jobId",job.id);
   WritableArray ids=Arguments.createArray();ArrayList<String> names=new ArrayList<>(packages.keySet());Collections.sort(names);for(String id:names)ids.pushString(id);args.putArray("packageIds",ids);
   // ReactHost is already initialized, and this executes on the UI thread.
   // Explicit JS callback proves outcome. RN timeout only cleans task tracking.
   HeadlessJsTaskContext.getInstance(context).startTask(new HeadlessJsTaskConfig(TASK,args,TIMEOUT_MS,true));
  }catch(Exception failure){job.complete("retry");}
 }
 @NonNull @Override public Result doWork(){
  Context app=getApplicationContext();String kind=getInputData().getString("kind");
  if(!AlfredBackgroundScheduler.BANK.equals(kind)&&!AlfredBackgroundScheduler.SNAPSHOT.equals(kind))return Result.success();
  UserManager user=(UserManager)app.getSystemService(Context.USER_SERVICE);
  if(user!=null&&!user.isUserUnlocked())return getRunAttemptCount()+1<MAX_ATTEMPTS?Result.retry():Result.success();
  if(AlfredBackgroundScheduler.SNAPSHOT.equals(kind)&&!AlfredBackgroundScheduler.snapshotEnabled(app))return Result.success();
  Map<String,Long> packages=AlfredBackgroundScheduler.BANK.equals(kind)?AlfredBackgroundScheduler.pendingBankBatch(app):Collections.emptyMap();
  if(AlfredBackgroundScheduler.BANK.equals(kind)&&packages.isEmpty())return Result.success();
  Job job=new Job(kind);current=job;jobs.put(job.id,job);
  String outcome="retry";
  try{
   if(isStopped())job.cancel();else startHeadless(job,packages);
   long until=android.os.SystemClock.elapsedRealtime()+TIMEOUT_MS;
   while(!job.done.await(1,TimeUnit.SECONDS)){
    TaskInterface<Void> startup=job.startup;
    if(isStopped()||android.os.SystemClock.elapsedRealtime()>=until||startup!=null&&(startup.isFaulted()||startup.isCancelled())){job.cancel();break;}
   }
   if(!job.cancelled.get()&&job.result.get()!=null)outcome=job.result.get();
  }catch(InterruptedException stopped){job.cancel();Thread.currentThread().interrupt();}
  finally{job.cancel();jobs.remove(job.id,job);current=null;MAIN.post(job::removeListener);}
  // An OS stop may happen between completing JS and this line; pending
  // packages remain available for idempotent restart in that case.
  if(isStopped())return Result.retry();
  boolean retry="retry".equals(outcome)&&getRunAttemptCount()+1<MAX_ATTEMPTS;
  if(!retry&&AlfredBackgroundScheduler.BANK.equals(kind))AlfredBackgroundScheduler.acknowledgeBankBatch(app,packages);
  return retry?Result.retry():Result.success();
 }
}
