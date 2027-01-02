package fr.manu.alfred.banque;

import android.content.Intent;
import android.provider.Settings;
import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.uimanager.ViewManager;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Collections;
import java.util.List;

public final class AlfredBankNotificationPackage implements ReactPackage {
 @Override public List<NativeModule> createNativeModules(ReactApplicationContext c){return Collections.singletonList(new Module(c));}
 @Override public List<ViewManager> createViewManagers(ReactApplicationContext c){return Collections.emptyList();}
 static final class Module extends ReactContextBaseJavaModule {
  private final ReactApplicationContext context;
  Module(ReactApplicationContext c){super(c);context=c;}
  @Override public String getName(){return "AlfredBankNotification";}
  private WritableMap current(){
   WritableMap result=Arguments.createMap();result.putBoolean("enabled",BankNotificationSelection.enabled(context));result.putBoolean("access",BankNotificationSelection.access(context));
   WritableArray installed=Arguments.createArray(),selections=Arguments.createArray();
   for(String pkg:BankNotificationSelection.PACKAGES)if(BankNotificationSelection.installed(context,pkg))installed.pushString(pkg);
   JSONArray selected=BankNotificationSelection.selected(context);for(int i=0;i<selected.length();i++){JSONObject item=selected.optJSONObject(i);WritableMap s=Arguments.createMap();s.putString("institution",item.optString("institution"));s.putString("packageId",item.optString("packageId"));selections.pushMap(s);}
   result.putArray("installed",installed);result.putArray("selections",selections);return result;
  }
  @ReactMethod public void state(Promise p){try{p.resolve(current());}catch(Exception e){p.reject("STATE","Réglage bancaire indisponible.");}}
  @ReactMethod public void configure(boolean enabled,String selections,Promise p){try{BankNotificationSelection.configure(context,enabled,selections);p.resolve(current());}catch(Exception e){p.reject("CONFIGURE","Vérifie l’autorisation Android et les applications bancaires sélectionnées.");}}
  @ReactMethod public void openSettings(Promise p){try{Intent i=new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);context.startActivity(i);p.resolve(true);}catch(Exception e){p.resolve(false);}}
  @ReactMethod public void remove(String institution,Promise p){try{p.resolve(BankNotificationSelection.remove(context,institution));}catch(Exception e){p.resolve(false);}}
  @ReactMethod public void clear(Promise p){try{p.resolve(BankNotificationSelection.clear(context));}catch(Exception e){p.resolve(false);}}
 }
}
