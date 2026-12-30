package fr.manu.alfred.banque;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.uimanager.ViewManager;
import org.json.JSONObject;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Explicit native direct publication. Never send a plaintext snapshot, key,
 * account identifier, or the full association code over the network. */
public final class AlfredDirectPackage implements ReactPackage {
 @Override public List<NativeModule> createNativeModules(ReactApplicationContext c){return Collections.singletonList(new Module(c));}
 @Override public List<ViewManager> createViewManagers(ReactApplicationContext c){return Collections.emptyList();}
 static final class Module extends ReactContextBaseJavaModule {
  private static final String RELAY="https://alfred-chatgpt-relay.manustrozor.workers.dev/v1/";
  private static final String ALIAS="AlfredDirectAssociationV1";
  private static final int MAX_BYTES=16384;
  private static final int RICH_BYTES=65536;
  private static final int FLAGS=Base64.URL_SAFE|Base64.NO_PADDING|Base64.NO_WRAP;
  private final SharedPreferences prefs;
  private final ExecutorService queue=Executors.newSingleThreadExecutor();
  private final SecureRandom rng=new SecureRandom();
  Module(ReactApplicationContext c){super(c);prefs=c.getSharedPreferences("alfred_direct_private",Context.MODE_PRIVATE);}
  @Override public String getName(){return "AlfredDirectPublish";}
  private static String b64(byte[] bytes){return Base64.encodeToString(bytes,FLAGS);}
  private static byte[] unb64(String s){return Base64.decode(s,FLAGS);}
  private static boolean idOk(String s){return s!=null&&s.matches("[A-Za-z0-9_-]{22}");}
  private static boolean secretOk(String s){return s!=null&&s.matches("[A-Za-z0-9_-]{43}");}
  private static String day(){SimpleDateFormat fmt=new SimpleDateFormat("yyyy-MM-dd",Locale.ROOT);fmt.setTimeZone(TimeZone.getTimeZone("Europe/Paris"));return fmt.format(new Date());}
  private static long generated(String s) throws Exception {
   SimpleDateFormat fmt=new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",Locale.ROOT);fmt.setTimeZone(TimeZone.getTimeZone("UTC"));fmt.setLenient(false);
   Date d=fmt.parse(s);if(d==null||!fmt.format(d).equals(s))throw new IllegalArgumentException();return d.getTime();
  }
  private SecretKey atRestKey() throws Exception {
   KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
   if(ks.containsAlias(ALIAS))return (SecretKey)ks.getKey(ALIAS,null);
   KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
   generator.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
   return generator.generateKey();
  }
  private JSONObject stored() throws Exception {
   String sealed=prefs.getString("sealed",null);if(sealed==null)return null;
   String[] parts=sealed.split("\\.",-1);if(parts.length!=2)throw new IllegalArgumentException();
   Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,atRestKey(),new GCMParameterSpec(128,unb64(parts[0])));
   byte[] raw=cipher.doFinal(unb64(parts[1]));
   try{return new JSONObject(new String(raw,StandardCharsets.UTF_8));}finally{Arrays.fill(raw,(byte)0);}
  }
  private void saveAssociation(JSONObject data) throws Exception {
   Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,atRestKey());
   byte[] raw=data.toString().getBytes(StandardCharsets.UTF_8);
   try{if(!prefs.edit().putString("sealed",b64(cipher.getIV())+"."+b64(cipher.doFinal(raw))).commit())throw new IllegalStateException();}finally{Arrays.fill(raw,(byte)0);}
  }
  private void clearAssociation() throws Exception {
   if(!prefs.edit().remove("sealed").commit())throw new IllegalStateException();
   KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);ks.deleteEntry(ALIAS);
  }
  private static class RelayFailure extends Exception {
   final int status;RelayFailure(int status){this.status=status;}
  }
  private static JSONObject request(String op,JSONObject body,String credential) throws Exception {
   // Fixed HTTPS destination; redirects are never followed (Bearer must not leave host).
   HttpsURLConnection c=(HttpsURLConnection)new URL(RELAY+op).openConnection();
   c.setConnectTimeout(8000);c.setReadTimeout(8000);c.setInstanceFollowRedirects(false);c.setUseCaches(false);
   c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Accept","application/json");
   if(credential!=null)c.setRequestProperty("Authorization","Bearer "+credential);
   byte[] bytes=body.toString().getBytes(StandardCharsets.UTF_8);c.setFixedLengthStreamingMode(bytes.length);
   try {
    try(OutputStream out=c.getOutputStream()){out.write(bytes);}
    int status=c.getResponseCode();if(status!=200&&status!=201)throw new RelayFailure(status);
    ByteArrayOutputStream read=new ByteArrayOutputStream();
    try(InputStream in=c.getInputStream()){byte[] b=new byte[512];int n;while((n=in.read(b))!=-1){if(read.size()+n>4096)throw new IllegalArgumentException();read.write(b,0,n);}}
    JSONObject response=new JSONObject(new String(read.toByteArray(),StandardCharsets.UTF_8));if(!response.optBoolean("ok"))throw new IllegalArgumentException();return response;
   }finally{Arrays.fill(bytes,(byte)0);c.disconnect();}
  }
  private interface Job{void run() throws Exception;}
  private void perform(Promise promise,Job job){queue.submit(()->{try{job.run();}catch(RelayFailure e){
   String message=e.status==401||e.status==404?"Association absente ou expirée. Retire-la puis associe de nouveau Alfred.":e.status==409?"Instantané plus ancien ou déjà publié. Actualise Alfred et recommence.":e.status==429?"Réessaye dans quelques secondes.":"Relais indisponible. Réessaye plus tard.";
   promise.reject("DIRECT",message);
  }catch(Exception ignored){promise.reject("DIRECT","Publication directe indisponible. Vérifie l’association et réessaye.");}});}
  @ReactMethod public void status(Promise promise){perform(promise,()->{JSONObject data=stored();promise.resolve(data==null?"absente":data.optLong("pair_expiry")<=System.currentTimeMillis()?"expirée":"active");});}
  @ReactMethod public void pair(String code,Promise promise){perform(promise,()->{
   if(stored()!=null)throw new IllegalStateException();
   String[] parts=code==null?new String[0]:code.trim().split("\\.",-1);
   if(parts.length!=5||!"ALFRED1".equals(parts[0])||!idOk(parts[1])||!secretOk(parts[2])||!secretOk(parts[3])||!idOk(parts[4]))throw new IllegalArgumentException();
   byte[] checksum=Arrays.copyOf(MessageDigest.getInstance("SHA-256").digest(("ALFRED1."+parts[1]+"."+parts[2]+"."+parts[3]).getBytes(StandardCharsets.UTF_8)),16);
   if(!MessageDigest.isEqual(checksum,unb64(parts[4])))throw new IllegalArgumentException();
   // Only the independent claim secret leaves the app; the AEAD key never does.
   JSONObject response=request("claim",new JSONObject().put("pair",parts[1]).put("claim",parts[2]),null);
   String token=response.optString("token");long expires=response.optLong("pair_expiry");
   if(!secretOk(token)||expires<=System.currentTimeMillis()||expires>System.currentTimeMillis()+91L*86400000L)throw new IllegalArgumentException();
   try{saveAssociation(new JSONObject().put("pair",parts[1]).put("token",token).put("key",parts[3]).put("pair_expiry",expires));}
   catch(Exception failure){try{request("disconnect",new JSONObject().put("pair",parts[1]),token);}catch(Exception ignored){}throw failure;}
   promise.resolve(true);
  });}
  @ReactMethod public void publish(String document,Promise promise){perform(promise,()->{
   JSONObject data=stored();if(data==null||data.optLong("pair_expiry")<=System.currentTimeMillis())throw new IllegalStateException();
   byte[] raw=document.getBytes(StandardCharsets.UTF_8);if(raw.length>MAX_BYTES)throw new IllegalArgumentException();
   byte[] key=null;
   try{
    JSONObject snapshot=new JSONObject(document);String budgetDay=snapshot.optString("jour_budget");
    long generation=generated(snapshot.optString("genere_le")),now=System.currentTimeMillis();
    if(snapshot.optInt("schema_version")!=1||!"EUR".equals(snapshot.optString("devise"))||!day().equals(budgetDay)||generation<=now-86400000L||generation>now+300000L)throw new IllegalArgumentException();
    String pair=data.getString("pair");key=unb64(data.getString("key"));if(key.length!=32||!idOk(pair))throw new IllegalArgumentException();
    byte[] iv=new byte[12];rng.nextBytes(iv);
    byte[] ciphertext=DirectCipher.encrypt(key,iv,raw,pair,generation,budgetDay);
    JSONObject envelope=new JSONObject().put("v",1).put("pair",pair).put("generated",generation).put("day",budgetDay).put("nonce",b64(iv)).put("ciphertext",b64(ciphertext));
    JSONObject response=request("publish",new JSONObject().put("pair",pair).put("envelope",envelope),data.getString("token"));
    if(response.optLong("expires")<=System.currentTimeMillis())throw new IllegalArgumentException();
    promise.resolve((double)response.getLong("expires"));
   }finally{Arrays.fill(raw,(byte)0);if(key!=null)Arrays.fill(key,(byte)0);}
  });}

  private static String hash(String content) throws Exception {return b64(MessageDigest.getInstance("SHA-256").digest(content.getBytes(StandardCharsets.UTF_8)));}
  @ReactMethod public void publishRich(String document,String proof,Promise promise){perform(promise,()->{
   JSONObject data=stored();if(data==null||data.optLong("pair_expiry")<=System.currentTimeMillis())throw new IllegalStateException();
   byte[] raw=document.getBytes(StandardCharsets.UTF_8),key=null;
   try{
    if(raw.length>RICH_BYTES||proof.length()>1000000)throw new IllegalArgumentException();
    JSONObject snapshot=new JSONObject(document);String budgetDay=snapshot.optString("jour_budget");
    long generation=generated(snapshot.optString("genere_le")),now=System.currentTimeMillis();
    if(snapshot.optInt("schema_version")!=2||!"EUR".equals(snapshot.optString("devise"))||!day().equals(budgetDay)||generation<=now-86400000L||generation>now+300000L)throw new IllegalArgumentException();
    String pair=data.getString("pair");key=unb64(data.getString("key"));byte[] iv=new byte[12];rng.nextBytes(iv);
    byte[] ciphertext=DirectCipher.transform(key,iv,raw,"ALFRED2|"+pair+"|"+generation+"|"+budgetDay,true);
    JSONObject envelope=new JSONObject().put("v",2).put("pair",pair).put("generated",generation).put("day",budgetDay).put("nonce",b64(iv)).put("ciphertext",b64(ciphertext));
    JSONObject response=request("publish",new JSONObject().put("pair",pair).put("envelope",envelope),data.getString("token"));
    if(response.optLong("expires")<=now)throw new IllegalArgumentException();
    // Only the digest of the published financial projection and local-only identity mapping
    // is kept on the phone, in the existing Keystore-protected association.
    data.put("rich_generation",generation).put("rich_scope",snapshot.getJSONObject("scope")).put("rich_digest",hash(document+"|"+proof));saveAssociation(data);
    promise.resolve((double)response.getLong("expires"));
   }finally{Arrays.fill(raw,(byte)0);if(key!=null)Arrays.fill(key,(byte)0);}
  });}
  @ReactMethod public void readCommand(Promise promise){perform(promise,()->{
   JSONObject data=stored();if(data==null||data.optLong("pair_expiry")<=System.currentTimeMillis())throw new IllegalStateException();
   String pair=data.getString("pair");JSONObject response=request("commands",new JSONObject().put("pair",pair),data.getString("token"));
   JSONObject c=response.optJSONObject("command");if(c==null){
    if(data.has("applying_command")){String id=data.getString("applying_command");recordReceipt(data,id,"unknown");try{request("receipt",new JSONObject().put("pair",pair).put("id",id).put("status","unknown"),data.getString("token"));}catch(Exception ignored){}promise.reject("DIRECT","Une demande précédente a été interrompue ; son résultat local est incertain. Vérifie Alfred avant de republier.");return;}
    promise.resolve(null);return;}
   String id=c.getString("id");long base=c.getLong("base"),expires=c.getLong("expires");
   if(id.equals(data.optString("finished_command"))){request("receipt",new JSONObject().put("pair",pair).put("id",id).put("status",data.getString("finished_status")),data.getString("token"));promise.resolve(null);return;}
   // A previous app process may have died between local commit and its receipt.
   // Never replay an operation in this uncertain state or claim it was applied.
   if(id.equals(data.optString("applying_command"))){
    recordReceipt(data,id,"unknown");request("receipt",new JSONObject().put("pair",pair).put("id",id).put("status","unknown"),data.getString("token"));promise.reject("DIRECT","Une demande précédente a été interrompue ; son résultat local est incertain. Vérifie Alfred avant de republier.");return;
   }
   if(!idOk(id)||base!=data.optLong("rich_generation")||expires<=System.currentTimeMillis()||expires>System.currentTimeMillis()+900000L)throw new IllegalArgumentException();
   byte[] key=unb64(data.getString("key"));byte[] raw=null;
   try{
    raw=DirectCipher.transform(key,unb64(c.getString("nonce")),unb64(c.getString("ciphertext")),"ALFRED-CMD2|"+pair+"|"+id+"|"+base+"|"+expires,false);
    JSONObject cmd=new JSONObject(new String(raw,StandardCharsets.UTF_8));
    if(!id.equals(cmd.optString("id"))||base!=cmd.optLong("base")||expires!=cmd.optLong("expires"))throw new IllegalArgumentException();
    promise.resolve(new JSONObject().put("command",cmd).put("scope",data.getJSONObject("rich_scope")).toString());
   }finally{Arrays.fill(key,(byte)0);if(raw!=null)Arrays.fill(raw,(byte)0);}
  });}
  @ReactMethod public void validateCommand(String id,double generation,String document,String proof,boolean commit,Promise promise){perform(promise,()->{
   JSONObject data=stored();if(data==null||generation!=data.optLong("rich_generation")||!hash(document+"|"+proof).equals(data.optString("rich_digest"))){promise.resolve(false);return;}
   // Re-check that this exact generation/command still exists on the relay:
   // prevents approval after remote revoke, expiry or replacement.
   JSONObject response=request("commands",new JSONObject().put("pair",data.getString("pair")),data.getString("token"));
   JSONObject c=response.optJSONObject("command");
   boolean allowed=c!=null&&id.equals(c.optString("id"))&&generation==c.optLong("base")&&c.optLong("expires")>System.currentTimeMillis()&&!id.equals(data.optString("finished_command"))&&!id.equals(data.optString("applying_command"));
   if(allowed&&commit){data.put("applying_command",id);saveAssociation(data);}
   promise.resolve(allowed);
  });}
  private void recordReceipt(JSONObject data,String id,String status) throws Exception {
   data.put("finished_command",id).put("finished_status",status);
   if(id.equals(data.optString("applying_command")))data.remove("applying_command");
   org.json.JSONArray old=data.optJSONArray("command_audit"),audit=new org.json.JSONArray();
   if(old!=null)for(int i=Math.max(0,old.length()-19);i<old.length();i++)audit.put(old.get(i));
   audit.put(new JSONObject().put("id",id).put("status",status).put("at",System.currentTimeMillis()));
   data.put("command_audit",audit);saveAssociation(data);
  }
  @ReactMethod public void commandReceipt(String id,String status,Promise promise){perform(promise,()->{
   if(!idOk(id)||!Arrays.asList("applied","rejected","conflict").contains(status))throw new IllegalArgumentException();
   JSONObject data=stored();if(data==null)throw new IllegalStateException();
   recordReceipt(data,id,status);
   request("receipt",new JSONObject().put("pair",data.getString("pair")).put("id",id).put("status",status),data.getString("token"));
   promise.resolve(true);
  });}
  @ReactMethod public void disconnect(Promise promise){perform(promise,()->{
   JSONObject data=stored();if(data==null){promise.resolve(false);return;}
   // A missing/invalid credential or 404 is not proof of remote revocation.
   // The relay supports idempotent confirmation for the previously paired token.
   request("disconnect",new JSONObject().put("pair",data.getString("pair")),data.getString("token"));
   clearAssociation();promise.resolve(true);
  });}
  @ReactMethod public void forgetLocal(Promise promise){perform(promise,()->{clearAssociation();promise.resolve(true);});}
  @Override public void invalidate(){queue.shutdown();super.invalidate();}
 }
}
