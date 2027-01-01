package fr.manu.alfred.banque;

import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.uimanager.ViewManager;
import java.util.Collections;
import java.util.List;
import org.json.JSONObject;

public final class AlfredReminderPackage implements ReactPackage {
 @Override public List<NativeModule> createNativeModules(ReactApplicationContext c){return Collections.singletonList(new Module(c));}
 @Override public List<ViewManager> createViewManagers(ReactApplicationContext c){return Collections.emptyList();}
 static final class Module extends ReactContextBaseJavaModule {
  private final ReactApplicationContext context;
  Module(ReactApplicationContext c){super(c);context=c;}
  @Override public String getName(){return "AlfredPocketReminders";}
  private WritableMap state(){WritableMap s=Arguments.createMap();s.putBoolean("enabled",PocketReminderScheduler.enabled(context));s.putBoolean("allowed",PocketReminderScheduler.allowed(context));s.putBoolean("healthy",PocketReminderScheduler.healthy(context));s.putInt("lead",PocketReminderScheduler.lead(context));return s;}
  @ReactMethod public void state(Promise p){try{p.resolve(state());}catch(Exception e){p.reject("REMINDER_STATE","Rappels indisponibles.");}}
  @ReactMethod public void configure(boolean enabled,int lead,String raw,Promise p){try{if(!PocketReminderScheduler.configure(context,enabled,lead,raw)){p.reject("REMINDER_CONFIG","Rappels non configurés.");return;}p.resolve(state());}catch(Exception e){p.reject("REMINDER_CONFIG","Rappels non configurés.");}}
  @ReactMethod public void publish(String raw,Promise p){try{p.resolve(PocketReminderScheduler.publish(context,raw));}catch(Exception e){p.resolve(false);}}
  @ReactMethod public void invalidate(boolean clearShown,Promise p){try{p.resolve(PocketReminderScheduler.invalidate(context,clearShown));}catch(Exception e){p.resolve(false);}}
  @ReactMethod public void target(String token,Promise p){try{JSONObject item=PocketReminderScheduler.target(context,token);if(item==null){p.resolve(null);return;}WritableMap result=Arguments.createMap();result.putString("accountId",item.getString("accountId"));result.putString("pocketId",item.getString("pocketId"));p.resolve(result);}catch(Exception e){p.resolve(null);}}
 }
}
