package fr.manu.alfred.banque;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.BaseActivityEventListener;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.UiThreadUtil;
import com.facebook.react.uimanager.ViewManager;
import org.json.JSONObject;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/** Android Storage Access Framework: user explicitly picks the location of
 * a newly created document. No broad storage permission, intermediate file,
 * automatically granted recipient, logs, or network transport. */
public final class AlfredExportPackage implements ReactPackage {
 @Override public List<NativeModule> createNativeModules(ReactApplicationContext c){return Collections.singletonList(new Module(c));}
 @Override public List<ViewManager> createViewManagers(ReactApplicationContext c){return Collections.emptyList();}
 static final class Module extends ReactContextBaseJavaModule{
  private static final int EXPORT_DOCUMENT=0x5A43;
  private static final int MAX_BYTES=16*1024;
  private final ReactApplicationContext context;
  private Promise pending;
  private String payload;
  Module(ReactApplicationContext c){
   super(c);context=c;
   context.addActivityEventListener(new BaseActivityEventListener(){
    @Override public void onActivityResult(Activity activity,int requestCode,int resultCode,Intent data){
     if(requestCode!=EXPORT_DOCUMENT||pending==null)return;
     Promise promise=pending;String document=payload;
     pending=null;payload=null;
     if(resultCode!=Activity.RESULT_OK){promise.resolve(false);return;}
     Uri uri=data==null?null:data.getData();
     if(uri==null||!"content".equals(uri.getScheme())||document==null){promise.reject("EXPORT","Destination de fichier indisponible.");return;}
     // Open the file only after explicit user selection; refuse a day boundary
     // crossed while the system picker was open.
     new Thread(()->{
      try{
       if(!fresh(document))throw new IllegalArgumentException();
       byte[] bytes=document.getBytes(StandardCharsets.UTF_8);
       try(OutputStream out=context.getContentResolver().openOutputStream(uri,"wt")){
        if(out==null)throw new IllegalStateException();
        out.write(bytes);out.flush();
       }
       promise.resolve(true);
      }catch(Exception ignored){promise.reject("EXPORT","Enregistrement du fichier impossible.");}
     },"AlfredExport").start();
    }
   });
  }
  @Override public String getName(){return "AlfredBudgetExport";}
  private static boolean fresh(String document) throws Exception {
   if(document==null||document.getBytes(StandardCharsets.UTF_8).length>MAX_BYTES)return false;
   JSONObject object=new JSONObject(document);
   SimpleDateFormat fmt=new SimpleDateFormat("yyyy-MM-dd",Locale.ROOT);
   fmt.setTimeZone(TimeZone.getTimeZone("Europe/Paris"));
   return object.optInt("schema_version")==1&&"EUR".equals(object.optString("devise"))&&fmt.format(new Date()).equals(object.optString("jour_budget"));
  }
  @ReactMethod public void save(String json,Promise promise){
   UiThreadUtil.runOnUiThread(()->{
    try{
     if(pending!=null){promise.reject("EXPORT","Un export est déjà en cours.");return;}
     if(!fresh(json)){promise.reject("EXPORT","Instantané périmé ou invalide.");return;}
     Activity activity=getCurrentActivity();
     if(activity==null){promise.reject("EXPORT","Sélecteur Android indisponible.");return;}
     Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT);
     intent.addCategory(Intent.CATEGORY_OPENABLE);
     intent.setType("application/json");
     intent.putExtra(Intent.EXTRA_TITLE,"alfred-budget.json");
     pending=promise;payload=json;
     activity.startActivityForResult(intent,EXPORT_DOCUMENT);
    }catch(Exception ignored){pending=null;payload=null;promise.reject("EXPORT","Sélecteur Android indisponible.");}
   });
  }
 }
}
