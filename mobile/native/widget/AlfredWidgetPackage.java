package fr.manu.alfred.banque;

import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.Promise;
import com.facebook.react.uimanager.ViewManager;
import java.util.Collections;
import java.util.List;

public final class AlfredWidgetPackage implements ReactPackage {
 @Override public List<NativeModule> createNativeModules(ReactApplicationContext c){return Collections.singletonList(new Module(c));}
 @Override public List<ViewManager> createViewManagers(ReactApplicationContext c){return Collections.emptyList();}
 static final class Module extends ReactContextBaseJavaModule {
  private final ReactApplicationContext context;
  Module(ReactApplicationContext c){super(c);context=c;}
  @Override public String getName(){return "AlfredDonutWidget";}
  @ReactMethod public void publish(String json,Promise promise){
   try{if(!DonutWidgetStore.publish(context,json))DonutWidgetStore.clear(context);DonutWidgetProvider.updateAll(context);promise.resolve(null);}
   catch(Exception ignored){DonutWidgetStore.clear(context);promise.reject("WIDGET","Projection widget indisponible.");}
  }
  @ReactMethod public void invalidate(Promise promise){
   try{DonutWidgetStore.clear(context);DonutWidgetProvider.updateAll(context);promise.resolve(null);}catch(Exception ignored){promise.reject("WIDGET","Widget indisponible.");}
  }
  @ReactMethod public void accountForWidget(int id,Promise promise){
   if(!DonutWidgetStore.owns(context,id)){promise.resolve(null);return;}
   promise.resolve(DonutWidgetStore.bound(context,id));
  }
 }
}
