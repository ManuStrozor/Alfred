package fr.manu.alfred.banque;

import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.uimanager.ViewManager;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

public final class AlfredBackgroundPackage implements ReactPackage {
 @Override public List<NativeModule> createNativeModules(ReactApplicationContext c){return Collections.singletonList(new Module(c));}
 @Override public List<ViewManager> createViewManagers(ReactApplicationContext c){return Collections.emptyList();}
 static final class Module extends ReactContextBaseJavaModule {
  private final ReactApplicationContext context;
  private final ExecutorService acquire=Executors.newSingleThreadExecutor(),schedule=Executors.newSingleThreadExecutor();
  private final AtomicBoolean valid=new AtomicBoolean(true);
  Module(ReactApplicationContext c){super(c);context=c;}
  @Override public String getName(){return "AlfredBackgroundWork";}
  @ReactMethod public void acquireLocalLease(Promise promise){
   acquire.execute(()->{try{
    String token=AlfredLocalLease.acquire(120000);
    if(token==null){promise.reject("LOCAL_BUSY","Le stockage est occupé. Réessaie ou relance Alfred.");return;}
    // If invalidated before the token can be handed to JS, no operation can
    // have started. Otherwise only explicit awaited release may unlock it.
    if(!valid.get()){AlfredLocalLease.release(token);return;}
    promise.resolve(token);
   }catch(InterruptedException stopped){Thread.currentThread().interrupt();promise.reject("LOCAL_BUSY","Lecture locale interrompue.");}});
  }
  @ReactMethod public void releaseLocalLease(String token,Promise promise){promise.resolve(AlfredLocalLease.release(token));}
  @ReactMethod public void cancelled(String jobId,Promise promise){promise.resolve(AlfredBackgroundWorker.cancelled(jobId));}
  @ReactMethod public void completeJob(String jobId,String outcome,Promise promise){promise.resolve(AlfredBackgroundWorker.complete(jobId,outcome));}
  @ReactMethod public void snapshotEnabled(Promise promise){promise.resolve(AlfredBackgroundScheduler.snapshotEnabled(context));}
  @ReactMethod public void configureSnapshot(boolean enabled,Promise promise){schedule.execute(()->{try{if(AlfredBackgroundScheduler.configureSnapshot(context,enabled))promise.resolve(true);else promise.reject("SCHEDULE","Planification indisponible.");}catch(Exception failure){promise.reject("SCHEDULE","Planification indisponible.");}});}
  @Override public void invalidate(){valid.set(false);acquire.shutdownNow();schedule.shutdown();super.invalidate();}
 }
}
