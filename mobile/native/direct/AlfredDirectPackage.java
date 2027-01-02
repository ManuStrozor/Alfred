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
import org.json.JSONArray;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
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
import java.util.concurrent.atomic.AtomicLong;

/** Explicit native direct publication. Never send a plaintext snapshot, key,
 * account identifier, or the full association code over the network. */
public final class AlfredDirectPackage implements ReactPackage {
 @Override public List<NativeModule> createNativeModules(ReactApplicationContext c){return Collections.singletonList(new Module(c));}
 @Override public List<ViewManager> createViewManagers(ReactApplicationContext c){return Collections.emptyList();}
 static final class Module extends ReactContextBaseJavaModule {
  private static final String SERVICE="selected_service",MCP_ACCESS_REVOKED="mcp_access_revoked",MCP_RELAY_REVOKED="mcp_relay_revoked";
  private static final String DEVICE_SLOT="sealed_mcp_owner",DEVICE_ALIAS="AlfredMcpOwnerDeviceV1",ENROLL_SLOT="sealed_mcp_enrollment",ENROLL_ALIAS="AlfredMcpEnrollmentV1";
  private static final int RICH_BYTES=65536, COMMAND_RESPONSE_BYTES=65536;
  private static final String BATCH_CLASSIFICATION="batch_classification_v1";
  private static final String POCKET_SCHEDULE="pocket_schedule_v1";
  private static final int MAX_PROOF_CHARS=8000000;
  private static final long SHARE_FRESHNESS_MS=30L*60000L;
  private static final int FLAGS=Base64.URL_SAFE|Base64.NO_PADDING|Base64.NO_WRAP;
  private final SharedPreferences prefs;
  private static final ExecutorService queue=Executors.newSingleThreadExecutor();
  private static final AtomicLong consentEpoch=new AtomicLong();
  private volatile boolean invalidated=false;
  private void invalidateConsent(String expected){if("mcp".equals(expected))consentEpoch.incrementAndGet();}
  private boolean sameConsent(long version){return !invalidated&&consentEpoch.get()==version;}
  private final SecureRandom rng=new SecureRandom();
  Module(ReactApplicationContext c){super(c);prefs=c.getSharedPreferences("alfred_direct_private",Context.MODE_PRIVATE);}
  @Override public String getName(){return "AlfredDirectPublish";}
  private static String b64(byte[] bytes){return Base64.encodeToString(bytes,FLAGS);}
  private static byte[] unb64(String s){return Base64.decode(s,FLAGS);}
  private static boolean idOk(String s){return s!=null&&s.matches("[A-Za-z0-9_-]{22}");}
  private static boolean secretOk(String s){return s!=null&&s.matches("[A-Za-z0-9_-]{43}");}
  private static String day(){return day(new Date());}
  private static String day(Date at){SimpleDateFormat fmt=new SimpleDateFormat("yyyy-MM-dd",Locale.ROOT);fmt.setTimeZone(TimeZone.getTimeZone("Europe/Paris"));return fmt.format(at);}
  private static long generated(String s) throws Exception {
   SimpleDateFormat fmt=new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",Locale.ROOT);fmt.setTimeZone(TimeZone.getTimeZone("UTC"));fmt.setLenient(false);
   Date d=fmt.parse(s);if(d==null||!fmt.format(d).equals(s))throw new IllegalArgumentException();return d.getTime();
  }
  private DirectTransport selected(){return DirectTransport.selected(prefs.getString(SERVICE,null));}
  private DirectTransport requireSelected(String expected) throws UserFailure {
   DirectTransport target=selected();
   try{target.checkExpected(expected);}catch(IllegalArgumentException mismatch){throw new UserFailure("La connexion a changé. Vérifie le service avant de confirmer.");}
   return target;
  }
  private SecretKey atRestKey(DirectTransport target) throws Exception {return atRestKey(target.alias);}
  private SecretKey atRestKey(String alias) throws Exception {
   KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
   if(ks.containsAlias(alias))return (SecretKey)ks.getKey(alias,null);
   KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
   generator.init(new KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
   return generator.generateKey();
  }
  private JSONObject stored(DirectTransport target) throws Exception {
   String sealed=prefs.getString(target.slot,null);if(sealed==null)return null;
   String[] parts=sealed.split("\\.",-1);if(parts.length!=2)throw new IllegalArgumentException();
   Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,atRestKey(target),new GCMParameterSpec(128,unb64(parts[0])));
   byte[] raw=cipher.doFinal(unb64(parts[1]));
   try{
    JSONObject association=new JSONObject(new String(raw,StandardCharsets.UTF_8));
    // Strict discriminator: only the existing MCP slot is read or written.
    target.checkStored(association.has("service")?association.getString("service"):null);
    association.put("service",target.id);return association;
   }finally{Arrays.fill(raw,(byte)0);}
  }
  private void saveAssociation(JSONObject data) throws Exception {
   DirectTransport target=selected();target.checkStored(data.getString("service"));
   Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,atRestKey(target));
   byte[] raw=data.toString().getBytes(StandardCharsets.UTF_8);
   try{if(!prefs.edit().putString(target.slot,b64(cipher.getIV())+"."+b64(cipher.doFinal(raw))).commit())throw new IllegalStateException();}finally{Arrays.fill(raw,(byte)0);}
  }
  private void clearAssociation() throws Exception {
   DirectTransport target=selected();
   SharedPreferences.Editor edit=prefs.edit().remove(target.slot);
   edit.remove(MCP_ACCESS_REVOKED).remove(MCP_RELAY_REVOKED);
   if(!edit.commit())throw new IllegalStateException();
   KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);ks.deleteEntry(target.alias);
  }
  private String ownerToken() throws Exception {
   String sealed=prefs.getString(DEVICE_SLOT,null);if(sealed==null)return null;
   String[] parts=sealed.split("\\.",-1);if(parts.length!=2)throw new IllegalArgumentException();
   Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,atRestKey(DEVICE_ALIAS),new GCMParameterSpec(128,unb64(parts[0])));
   byte[] raw=cipher.doFinal(unb64(parts[1]));
   try{String token=new String(raw,StandardCharsets.UTF_8);if(!secretOk(token))throw new IllegalArgumentException();return token;}
   finally{Arrays.fill(raw,(byte)0);}
  }
  private void saveOwnerToken(String token) throws Exception {
   if(!secretOk(token))throw new IllegalArgumentException();
   Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,atRestKey(DEVICE_ALIAS));byte[] raw=token.getBytes(StandardCharsets.UTF_8);
   try{if(!prefs.edit().putString(DEVICE_SLOT,b64(cipher.getIV())+"."+b64(cipher.doFinal(raw))).commit())throw new IllegalStateException();}
   finally{Arrays.fill(raw,(byte)0);}
  }
  private String requireOwner() throws Exception {
   String token=ownerToken();if(token==null)throw new UserFailure("Enregistre d’abord ce téléphone comme appareil propriétaire.");return token;
  }
  private static JSONObject deviceRequest(DirectTransport target,String method,String op,JSONObject body,String token) throws Exception {
   HttpsURLConnection c=(HttpsURLConnection)target.deviceEndpoint(method,op).openConnection();
   c.setConnectTimeout(8000);c.setReadTimeout(8000);c.setInstanceFollowRedirects(false);c.setUseCaches(false);
   c.setRequestMethod(method);c.setRequestProperty("Accept","application/json");
   if(token!=null)c.setRequestProperty("Authorization","Bearer "+token);
   byte[] bytes=body==null?null:body.toString().getBytes(StandardCharsets.UTF_8);
   try{
    if(bytes!=null){c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");c.setFixedLengthStreamingMode(bytes.length);try(OutputStream out=c.getOutputStream()){out.write(bytes);}}
    int status=c.getResponseCode();
    if(status!=200&&status!=201){
     if(status==401||status==403)throw new UserFailure("Appareil ou autorisation non reconnu. Vérifie l’inscription et la connexion dans ChatGPT.");
     if(status==409)throw new UserFailure("Une association existe ou reste à terminer. Vérifie son état.");
     if(status==429)throw new UserFailure("Trop de tentatives. Réessaye plus tard.");
     throw new UserFailure("Action propriétaire impossible. Vérifie le code, son expiration et la disponibilité du service.");
    }
    ByteArrayOutputStream read=new ByteArrayOutputStream();try(InputStream in=c.getInputStream()){byte[] b=new byte[512];int n;while((n=in.read(b))!=-1){if(read.size()+n>4096)throw new IllegalArgumentException();read.write(b,0,n);}}
    return new JSONObject(new String(read.toByteArray(),StandardCharsets.UTF_8));
   }finally{if(bytes!=null)Arrays.fill(bytes,(byte)0);c.disconnect();}
  }
  private void requireActiveOwnerAssociation(DirectTransport target) throws Exception {
   JSONObject status=deviceRequest(target,"GET","status",null,requireOwner());
   if(!status.optBoolean("authorized")||!"active".equals(status.optString("association")))throw new UserFailure("L’accès ChatGPT n’est pas confirmé. Vérifie la connexion dans Alfred.");
  }
  @ReactMethod public void ownerStatus(String expected,Promise promise){perform(promise,()->{
   DirectTransport target=requireSelected(expected);
   String token=ownerToken();
   if(token==null){promise.resolve(new JSONObject().put("registered",false).put("authorized",false).put("association","absente").toString());return;}
   JSONObject state=deviceRequest(target,"GET","status",null,token);
   String status=state.getString("association");if(!Arrays.asList("absente","active","expirée","à terminer").contains(status)||!(state.get("authorized") instanceof Boolean))throw new IllegalArgumentException();
   promise.resolve(new JSONObject().put("registered",true).put("authorized",state.getBoolean("authorized")).put("association",status).toString());
  });}
  private JSONObject preparedEnrollment() throws Exception {
   String sealed=prefs.getString(ENROLL_SLOT,null);if(sealed==null)return null;
   String[] parts=sealed.split("\\.",-1);if(parts.length!=2)throw new IllegalArgumentException();
   Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,atRestKey(ENROLL_ALIAS),new GCMParameterSpec(128,unb64(parts[0])));
   byte[] raw=cipher.doFinal(unb64(parts[1]));
   try{JSONObject data=new JSONObject(new String(raw,StandardCharsets.UTF_8));return data.optLong("expires")>System.currentTimeMillis()&&secretOk(data.optString("code"))?data:null;}
   finally{Arrays.fill(raw,(byte)0);}
  }
  private static String hexDigest(String code) throws Exception {
   byte[] raw=code.getBytes(StandardCharsets.US_ASCII);byte[] digest=MessageDigest.getInstance("SHA-256").digest(raw);
   try{StringBuilder out=new StringBuilder();for(byte b:digest)out.append(String.format(Locale.ROOT,"%02x",b&255));return out.toString();}
   finally{Arrays.fill(raw,(byte)0);Arrays.fill(digest,(byte)0);}
  }
  @ReactMethod public void prepareEnrollment(boolean regenerate,String expected,Promise promise){perform(promise,()->{
   requireSelected(expected);
   JSONObject data=regenerate?null:preparedEnrollment();
   if(data==null){
    byte[] secret=new byte[32];rng.nextBytes(secret);
    try{data=new JSONObject().put("code",b64(secret)).put("expires",System.currentTimeMillis()+1800000L);}
    finally{Arrays.fill(secret,(byte)0);}
    Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,atRestKey(ENROLL_ALIAS));byte[] raw=data.toString().getBytes(StandardCharsets.UTF_8);
    try{if(!prefs.edit().putString(ENROLL_SLOT,b64(cipher.getIV())+"."+b64(cipher.doFinal(raw))).commit())throw new IllegalStateException();}
    finally{Arrays.fill(raw,(byte)0);}
   }
   // Only the non-secret digest and expiry leave native storage, never the
   // generated code. The owner administrator configures the hash server-side.
   promise.resolve(new JSONObject().put("hash",hexDigest(data.getString("code"))).put("expires",data.getLong("expires")).toString());
  });}
  @ReactMethod public void activateEnrollment(String expected,Promise promise){invalidateConsent(expected);perform(promise,()->{
   DirectTransport target=requireSelected(expected);JSONObject data=preparedEnrollment();if(data==null)throw new UserFailure("L’inscription a expiré. Prépare une nouvelle empreinte.");
   enrollOwnerCode(target,data.getString("code"));promise.resolve(true);
  });}
  @ReactMethod public void enrollOwner(String code,String expected,Promise promise){invalidateConsent(expected);perform(promise,()->{
   enrollOwnerCode(requireSelected(expected),code);promise.resolve(true);
  });}
  private void enrollOwnerCode(DirectTransport target,String code) throws Exception {
   if(!secretOk(code))throw new UserFailure("Code d’inscription invalide.");
   // Recovery uses a freshly administrator-authorized hash. Preserve the
   // previous local association until DELETE access confirms relay cleanup.
   // First stop automation and settle any local receipts; do not abandon
   // a possibly applied command merely because a device credential expired.
   setSharingState(target,"off",true);settleBeforeOwnerRevocation(target);
   JSONObject response=deviceRequest(target,"POST","enroll",new JSONObject().put("enrollmentCode",code),null);
   // Successful administrative re-enrollment invalidates the old grants in
   // D1. Retain the old slot (even if unreadable) until DELETE access confirms
   // relay cleanup; the new owner credential is independent of that slot.
   if(prefs.contains(target.slot)||accessRevoked(target))markAccessRevoked(false);
   saveOwnerToken(response.getString("deviceToken"));
   if(!prefs.edit().remove(ENROLL_SLOT).commit())throw new IllegalStateException();
  }
  @ReactMethod public void inspectOwnerAuthorization(String code,String expected,Promise promise){perform(promise,()->{
   DirectTransport target=requireSelected(expected);if(!idOk(code))throw new UserFailure("Code d’autorisation invalide.");
   JSONObject r=deviceRequest(target,"POST","authorization/inspect",new JSONObject().put("code",code),requireOwner());
   JSONArray scopes=r.getJSONArray("scope");if(!code.equals(r.getString("code"))||scopes.length()<1||scopes.length()>2)throw new IllegalArgumentException();
   for(int i=0;i<scopes.length();i++)if(!Arrays.asList("alfred:read","alfred:propose").contains(scopes.getString(i)))throw new IllegalArgumentException();
   promise.resolve(new JSONObject().put("code",code).put("expiresAt",r.getString("expiresAt")).put("scope",scopes).put("clientName",r.getString("clientName")).put("redirectUri",r.getString("redirectUri")).toString());
  });}
  @ReactMethod public void decideOwnerAuthorization(String code,boolean approve,boolean allowProposals,String expected,Promise promise){perform(promise,()->{
   DirectTransport target=requireSelected(expected);if(!idOk(code))throw new UserFailure("Code d’autorisation invalide.");
   JSONObject body=new JSONObject().put("code",code);
   if(approve)body.put("allowProposals",allowProposals);
   JSONObject r=deviceRequest(target,"POST",approve?"authorization/approve":"authorization/deny",body,requireOwner());
   if(!r.optBoolean(approve?"approved":"denied"))throw new IllegalArgumentException();promise.resolve(true);
  });}
  @ReactMethod public void pairOwner(String expected,Promise promise){perform(promise,()->{
   DirectTransport target=requireSelected(expected);if(stored(target)!=null)throw new IllegalArgumentException();
   JSONObject response=deviceRequest(target,"POST","pair",new JSONObject(),requireOwner());
   claimPair(target,response.getString("code"));promise.resolve(true);
  });}
  @ReactMethod public void resetOwnerPair(String expected,Promise promise){perform(promise,()->{
   DirectTransport target=requireSelected(expected);
   
   if(stored(target)!=null)throw new UserFailure("Retire d’abord l’association locale.");
   JSONObject response=deviceRequest(target,"DELETE","pair",null,requireOwner());
   if(!response.optBoolean("supprime")||!response.optBoolean("relais_revoque"))throw new UserFailure("Révocation du relais non confirmée. Réessaye.");
   promise.resolve(true);
  });}
  private static class UserFailure extends Exception { UserFailure(String message){super(message);} }
  private static class RelayFailure extends Exception {
   final int status;RelayFailure(int status){this.status=status;}
  }
  private static JSONObject request(DirectTransport target,String op,JSONObject body,String credential) throws Exception {
   // Fixed HTTPS destinations; redirects are never followed (Bearer must not leave host).
   HttpsURLConnection c=(HttpsURLConnection)target.endpoint(op).openConnection();
   c.setConnectTimeout(8000);c.setReadTimeout(8000);c.setInstanceFollowRedirects(false);c.setUseCaches(false);
   c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Accept","application/json");
   if(credential!=null)c.setRequestProperty("Authorization","Bearer "+credential);
   byte[] bytes=body.toString().getBytes(StandardCharsets.UTF_8);c.setFixedLengthStreamingMode(bytes.length);
   try {
    try(OutputStream out=c.getOutputStream()){out.write(bytes);}
    int status=c.getResponseCode();if(status!=200&&status!=201)throw new RelayFailure(status);
    ByteArrayOutputStream read=new ByteArrayOutputStream();
    try(InputStream in=c.getInputStream()){byte[] b=new byte[512];int n;while((n=in.read(b))!=-1){if(read.size()+n>("commands".equals(op)?COMMAND_RESPONSE_BYTES:4096))throw new IllegalArgumentException();read.write(b,0,n);}}
    JSONObject response=new JSONObject(new String(read.toByteArray(),StandardCharsets.UTF_8));if(!response.optBoolean("ok"))throw new IllegalArgumentException();return response;
   }finally{Arrays.fill(bytes,(byte)0);c.disconnect();}
  }
  private JSONObject request(JSONObject data,String op,JSONObject body,String credential) throws Exception {
   DirectTransport target=selected();target.checkStored(data.getString("service"));
   return request(target,op,body,credential);
  }
  private interface Job{void run() throws Exception;}
  private void perform(Promise promise,Job job){queue.submit(()->{try{if(invalidated)throw new IllegalStateException();job.run();}catch(RelayFailure e){
   String message=e.status==401||e.status==404?"Association absente ou expirée. Retire-la puis associe de nouveau Alfred.":e.status==409?"Instantané plus ancien ou déjà publié. Actualise Alfred et recommence.":e.status==429?"Réessaye dans quelques secondes.":"Relais indisponible. Réessaye plus tard.";
   promise.reject("DIRECT",message);
  }catch(UserFailure e){promise.reject("DIRECT",e.getMessage());}catch(Exception ignored){promise.reject("DIRECT","Publication directe indisponible. Vérifie l’association et réessaye.");}});}
  private boolean accessRevoked(DirectTransport t){return prefs.getBoolean(MCP_ACCESS_REVOKED,false);}
  private void markAccessRevoked(boolean relay) throws Exception {
   if(!prefs.edit().putBoolean(MCP_ACCESS_REVOKED,true).putBoolean(MCP_RELAY_REVOKED,relay).commit())throw new IllegalStateException();
  }
  private String associationStatus(JSONObject data){return data==null?"absente":data.optLong("pair_expiry")<=System.currentTimeMillis()?"expirée":"active";}
  private void settleBeforeOwnerRevocation(DirectTransport target){
   // Receipts/audit are important, but failure (including unreadable pair
   // storage) must NEVER block authoritative owner access revocation.
   if(accessRevoked(target))return;
   try{
    JSONObject data=stored(target);if(data!=null&&!data.has("applying_command")){
     JSONArray outbox=receiptOutbox(data);
     // At most one quick best-effort receipt before revoke. Larger or
     // uncertain journals are retained without delaying the owner DELETE.
     if(outbox!=null&&outbox.length()==1)flushReceipts(data);
    }
   }catch(Exception unresolved){}
  }
  private JSONObject retiredStatus(DirectTransport target)throws Exception{
   JSONObject result=new JSONObject().put("relayRevoked",prefs.getBoolean(MCP_RELAY_REVOKED,false));
   try{
    JSONObject data=stored(target);JSONArray outbox=data==null?null:receiptOutbox(data);
    result.put("auditAvailable",true).put("uncertain",data!=null&&data.has("applying_command")).put("receipts",outbox==null?0:outbox.length()).put("pending",pending(data));
   }catch(Exception unreadable){result.put("auditAvailable",false).put("uncertain",true).put("receipts",0).put("pending",true);}
   return result;
  }
  private JSONArray receiptOutbox(JSONObject data) throws Exception {return data.has("receipt_outbox")?data.getJSONArray("receipt_outbox"):null;}
  private boolean pending(JSONObject data) throws Exception {
   if(data==null)return false;
   JSONArray outbox=receiptOutbox(data);
   return DirectTransport.pending(data.has("applying_command"),outbox==null?0:outbox.length());
  }
  private static String scopeKey(DirectTransport t){return "sharing_scope_"+t.id;}
  private static String autoKey(DirectTransport t){return "sharing_auto_"+t.id;}
  private static String backgroundKey(DirectTransport t){return "sharing_background_"+t.id;}
  private static String backgroundAttemptKey(DirectTransport t){return "sharing_background_attempt_"+t.id;}
  private static String shareStatusKey(DirectTransport t){return "sharing_status_"+t.id;}
  private static String autoRetryKey(DirectTransport t){return "sharing_retry_after_"+t.id;}
  private static final List<String> SHARE_FAMILIES=Arrays.asList("comptes","budget","pochettes","operations","deplacements","previsions","previsionnel","cycles","regles","paie","rappels");
  /** Absence is the unchanged historical scope. Explicit selection (even all
   * families or none) is a distinct grant, not a normalization of legacy. */
  private static JSONObject checkedScope(JSONObject s) throws Exception {
   int history=s.getInt("historique");boolean explicit=s.has("familles");
   if(s.length()!=(explicit?4:3)||!Arrays.asList(0,30,90,365).contains(history)||!(s.get("historique") instanceof Integer)||!(s.get("libelles") instanceof Boolean)||!(s.get("epargne") instanceof Boolean))throw new IllegalArgumentException();
   JSONObject result=new JSONObject().put("historique",history).put("libelles",s.getBoolean("libelles")).put("epargne",s.getBoolean("epargne"));
   if(explicit){
    JSONArray families=s.getJSONArray("familles"),validated=new JSONArray();int previous=-1;
    if(families.length()>SHARE_FAMILIES.size())throw new IllegalArgumentException();
    for(int i=0;i<families.length();i++){
     Object family=families.get(i);if(!(family instanceof String))throw new IllegalArgumentException();
     int index=SHARE_FAMILIES.indexOf(family);
     if(index<=previous)throw new IllegalArgumentException();
     previous=index;validated.put(family);
    }
    result.put("familles",validated);
   }
   return result;
  }
  /** Keep original published JSON order for outstanding proposal proofs. The
   * checked copy is used for equality/consent, never replaces this record. */
  private static JSONObject publishedScope(JSONObject data) throws Exception {
   JSONObject scope=data.getJSONObject("rich_scope");checkedScope(scope);return scope;
  }
  private JSONObject shareScope(DirectTransport t) throws Exception {
   String raw=prefs.getString(scopeKey(t),null);
   return raw==null?new JSONObject().put("historique",90).put("libelles",false).put("epargne",false):checkedScope(new JSONObject(raw));
  }
  private static boolean sameScope(JSONObject a,JSONObject b) throws Exception {return a!=null&&b!=null&&checkedScope(a).toString().equals(checkedScope(b).toString());}
  private void setSharingState(DirectTransport t,String status,boolean disable) throws Exception {
   SharedPreferences.Editor edit=prefs.edit().putString(shareStatusKey(t),status);
   if(disable)edit.putBoolean(autoKey(t),false).putBoolean(backgroundKey(t),false).remove(autoRetryKey(t)).remove(backgroundAttemptKey(t));
   if(!edit.commit())throw new IllegalStateException();
  }
  private boolean autoGranted(DirectTransport t,JSONObject data) throws Exception {
   return !accessRevoked(t)&&data!=null&&data.optLong("pair_expiry")>System.currentTimeMillis()&&prefs.getBoolean(autoKey(t),false)
     &&sameScope(shareScope(t),data.optJSONObject("auto_scope"))&&secretOk(data.optString("auto_accounts"));
  }
  private boolean backgroundGranted(DirectTransport t,JSONObject data) throws Exception {
   // Only a new, explicit successful publication can write both grants.
   // The private preference is a revocation switch; the consent itself is sealed.
   return autoGranted(t,data)&&prefs.getBoolean(backgroundKey(t),false)&&Boolean.TRUE.equals(data.opt("auto_background"))
     &&shareScope(t).has("familles")&&sameScope(shareScope(t),data.optJSONObject("rich_scope"));
  }
  private JSONObject shareConfiguration(DirectTransport t,JSONObject data) throws Exception {
   return new JSONObject().put("scope",shareScope(t)).put("automatic",autoGranted(t,data)).put("background",backgroundGranted(t,data))
    .put("lastPublished",data!=null&&data.optLong("rich_generation")>0?data.getLong("rich_generation"):JSONObject.NULL)
    .put("publishedScope",data!=null&&data.has("rich_scope")?publishedScope(data):JSONObject.NULL)
    .put("status",prefs.getString(shareStatusKey(t),"off"));
  }
  @ReactMethod public void sharingConfiguration(String expected,Promise promise){perform(promise,()->{
   DirectTransport target=requireSelected(expected);JSONObject data=null;
   try{data=stored(target);}catch(Exception failure){if(!accessRevoked(target))throw failure;}
   promise.resolve(shareConfiguration(target,data).toString());
  });}
  @ReactMethod public void setSharingScope(String raw,String expected,Promise promise){invalidateConsent(expected);perform(promise,()->{
   DirectTransport target=requireSelected(expected);JSONObject next=checkedScope(new JSONObject(raw));
   if(!sameScope(next,shareScope(target))){
    // A settings edit never sends data. It atomically suspends previously
    // approved automation even when offline; explicit new publication required.
    if(!prefs.edit().putString(scopeKey(target),next.toString()).putBoolean(autoKey(target),false).putBoolean(backgroundKey(target),false).remove(backgroundAttemptKey(target)).putString(shareStatusKey(target),"off").commit())throw new IllegalStateException();
   }
   promise.resolve(shareConfiguration(target,stored(target)).toString());
  });}
  @ReactMethod public void stopAutomaticSharing(String expected,Promise promise){invalidateConsent(expected);perform(promise,()->{
   DirectTransport target=requireSelected(expected);setSharingState(target,"off",true);promise.resolve(true);
  });}
  @ReactMethod public void stopBackgroundSharing(String expected,Promise promise){invalidateConsent(expected);perform(promise,()->{
   DirectTransport target=requireSelected(expected);
   if(!prefs.edit().putBoolean(backgroundKey(target),false).remove(backgroundAttemptKey(target)).commit())throw new IllegalStateException();
   promise.resolve(true);
  });}
  @ReactMethod public void pauseAutomaticSharing(String expected,boolean review,Promise promise){if(review)invalidateConsent(expected);perform(promise,()->{
   DirectTransport target=requireSelected(expected);if(autoGranted(target,stored(target)))setSharingState(target,review?"review":"error",review);promise.resolve(true);
  });}
  @ReactMethod public void connectionStatus(Promise promise){perform(promise,()->{
   DirectTransport target=selected();
   JSONObject info=new JSONObject().put("service",target.id)
     .put("legacyJournal",!"mcp".equals(prefs.getString(SERVICE,null))&&prefs.contains("sealed"));
   // No access to the retired slot or keys. Even an uncertain local receipt
   // remains encrypted on-device; this migration never sends, replays or drops it.
   if(accessRevoked(target)){JSONObject audit=retiredStatus(target);info.put("association","révoquée").put("pending",audit.getBoolean("pending")).put("retired",audit);promise.resolve(info.toString());return;}
   try{JSONObject data=stored(target);info.put("association",associationStatus(data)).put("pending",pending(data));}
   catch(Exception failure){info.put("association","indisponible").put("pending",true);}
   promise.resolve(info.toString());
  });}
  private void claimPair(DirectTransport target,String code) throws Exception {
   if(stored(target)!=null)throw new IllegalStateException();
   String[] parts=target.verifyPairCode(code,Module::unb64);
   // Only the independent claim secret leaves the app; the AEAD key never does.
   JSONObject response=request(target,"claim",new JSONObject().put("pair",parts[1]).put("claim",parts[2]),null);
   String token=response.optString("token");long expires=response.optLong("pair_expiry");
   if(!secretOk(token)||expires<=System.currentTimeMillis()||expires>System.currentTimeMillis()+91L*86400000L)throw new IllegalArgumentException();
   try{setSharingState(target,"off",true);saveAssociation(new JSONObject().put("service",target.id).put("pair",parts[1]).put("token",token).put("key",parts[3]).put("pair_expiry",expires));}
   catch(Exception failure){try{request(target,"disconnect",new JSONObject().put("pair",parts[1]),token);}catch(Exception ignored){}throw failure;}
  }
  private static String hashProjection(String document,String proof) throws Exception {
   if(document==null||proof==null||document.length()>RICH_BYTES||proof.length()>MAX_PROOF_CHARS)throw new UserFailure("Preuve locale trop volumineuse. Alfred ne peut pas garantir cette modification.");
   // Equivalent to SHA-256(document + "|" + proof), without a huge temporary
   // concatenation. The proof never crosses the network.
   byte[] raw=document.getBytes(StandardCharsets.UTF_8),local=proof.getBytes(StandardCharsets.UTF_8);
   try{MessageDigest d=MessageDigest.getInstance("SHA-256");d.update(raw);d.update((byte)'|');d.update(local);return b64(d.digest());}
   finally{Arrays.fill(raw,(byte)0);Arrays.fill(local,(byte)0);}
  }
  private static String localDigest(String value) throws Exception {
   byte[] raw=value.getBytes(StandardCharsets.UTF_8);try{return b64(MessageDigest.getInstance("SHA-256").digest(raw));}finally{Arrays.fill(raw,(byte)0);}
  }
  /** Only the actual published state is kept locally to reconstruct the exact
   * snapshot for a subsequent command; current Android reminder permission
   * may have changed without changing the financial proof. */
  private static Object checkedReminders(Object value) throws Exception {
   if(value==JSONObject.NULL)return value;
   if(!(value instanceof JSONObject))throw new IllegalArgumentException();
   JSONObject r=(JSONObject)value;
   if(r.length()!=4||!(r.get("actifs") instanceof Boolean)||!(r.get("autorises") instanceof Boolean)||!(r.get("sains") instanceof Boolean)||!(r.get("delai_jours") instanceof Integer)||!Arrays.asList(1,3,7).contains(r.getInt("delai_jours")))throw new IllegalArgumentException();
   return r;
  }
  /** A selective publication is only the new enriched analysis form. A
   * disabled reminders family must not retain a previous reminder object. */
  private static void checkSelectiveContext(JSONObject scope,boolean enriched,int analysis,Object reminders) throws Exception {
   JSONObject checked=checkedScope(scope);
   if(!checked.has("familles"))return;
   if(!enriched||analysis!=1)throw new IllegalArgumentException();
   JSONArray families=checked.getJSONArray("familles");boolean enabled=false;
   for(int i=0;i<families.length();i++)if("rappels".equals(families.get(i)))enabled=true;
   if(!enabled&&reminders!=JSONObject.NULL)throw new IllegalArgumentException();
  }
  private static Object snapshotReminders(JSONObject snapshot) throws Exception {
   Object reminders=snapshot.has("enrichissement")?checkedReminders(snapshot.getJSONObject("enrichissement").get("rappels")):JSONObject.NULL;
   checkSelectiveContext(snapshot.getJSONObject("scope"),snapshot.has("enrichissement"),analysisVersion(snapshot),reminders);
   return reminders;
  }
  private static int analysisVersion(JSONObject snapshot) throws Exception {
   if(!snapshot.has("analyse_version"))return 0;
   if(!snapshot.has("enrichissement")||!Integer.valueOf(1).equals(snapshot.get("analyse_version")))throw new IllegalArgumentException();
   return 1;
  }
  private static Object publishedReminders(JSONObject data) throws Exception {
   Object reminders=data.optBoolean("rich_enriched",false)?checkedReminders(data.get("rich_reminders")):JSONObject.NULL;
   checkSelectiveContext(publishedScope(data),data.optBoolean("rich_enriched",false),data.optInt("rich_analysis_version",0),reminders);
   return reminders;
  }
  private static boolean sameReminders(Object a,Object b) throws Exception {
   if(a==JSONObject.NULL||b==JSONObject.NULL)return a==b;
   JSONObject left=(JSONObject)a,right=(JSONObject)b;
   return left.getBoolean("actifs")==right.getBoolean("actifs")&&left.getBoolean("autorises")==right.getBoolean("autorises")&&left.getBoolean("sains")==right.getBoolean("sains")&&left.getInt("delai_jours")==right.getInt("delai_jours");
  }
  private static boolean reusablePublication(boolean batch,boolean proofMatches,boolean remindersMatch,boolean sameDay,long generation,long now){
   return batch&&proofMatches&&remindersMatch&&sameDay&&generation>0&&now>=generation&&now-generation<SHARE_FRESHNESS_MS;
  }
  private static boolean backgroundDue(long generation,long attempt,long now){
   long latest=Math.max(generation,attempt);return latest>0&&now>=latest&&now-latest>=SHARE_FRESHNESS_MS;
  }
  /** Explicit review or a previously approved exact scope. Account identifiers
   * are hashed only locally; they never become part of the network request. */
  @ReactMethod public void publishScoped(String document,String proof,String accounts,boolean enableAuto,String expected,boolean enableBackground,Promise promise){long consentVersion=consentEpoch.get();perform(promise,()->{
   if(!sameConsent(consentVersion))throw new UserFailure("Autorisation modifiée. Vérifie le nouvel aperçu.");
   DirectTransport target=requireSelected(expected);if(accessRevoked(target))throw new UserFailure("Accès révoqué.");
   JSONObject data=stored(target);
   if(data==null||data.optLong("pair_expiry")<=System.currentTimeMillis())throw new UserFailure("Association indisponible.");
   JSONObject requested=checkedScope(new JSONObject(document).getJSONObject("scope"));
   if(!sameScope(requested,shareScope(target)))throw new UserFailure("Les paramètres du partage ont changé. Vérifie-les avant de republier.");
   if(accounts==null||accounts.length()>16384||enableBackground&&(!enableAuto||!requested.has("familles")))throw new IllegalArgumentException();
   setSharingState(target,"off",true);
   try{
    long expiry=publishRichContent(data,document,proof,false,false,consentVersion);
    if(enableAuto){
     if(!sameConsent(consentVersion))throw new UserFailure("Instantané publié, mais autorisation automatique modifiée. Vérifie le nouvel aperçu.");
     data.put("auto_scope",requested).put("auto_accounts",localDigest(accounts)).put("auto_background",enableBackground);saveAssociation(data);
     if(!prefs.edit().putBoolean(autoKey(target),true).putBoolean(backgroundKey(target),enableBackground).putString(shareStatusKey(target),"ready").commit())throw new IllegalStateException();
    }else setSharingState(target,"off",true);
    promise.resolve((double)expiry);
   }catch(Exception failure){setSharingState(target,"error",true);throw failure;}
  });}
  @ReactMethod public void publishAutomatic(String document,String proof,String accounts,String expected,boolean background,Promise promise){long consentVersion=consentEpoch.get();perform(promise,()->{
   DirectTransport target=requireSelected(expected);if(accessRevoked(target)){promise.resolve(false);return;}JSONObject data=stored(target);
   if(!autoGranted(target,data)){promise.resolve(false);return;}
   if(!sameConsent(consentVersion)){promise.resolve(false);return;}
   boolean backgroundRun=background||getReactApplicationContext().getLifecycleState()!=com.facebook.react.common.LifecycleState.RESUMED;
   if(backgroundRun&&!backgroundGranted(target,data)){promise.resolve(false);return;}
   // A previous release might have recovered an unknown outcome without pausing
   // auto-sharing. Require explicit review if that outcome postdates publication.
   if(unreviewedUnknown(data)){setSharingState(target,"review",true);promise.resolve(false);return;}
   if(pending(data)){promise.resolve(false);return;}
   JSONObject snapshot=new JSONObject(document);
   if(accounts==null||accounts.length()>16384||proof==null||proof.length()>MAX_PROOF_CHARS||!data.optString("auto_accounts").equals(localDigest(accounts))||!sameScope(data.optJSONObject("auto_scope"),snapshot.getJSONObject("scope"))){
    setSharingState(target,"review",true);promise.resolve(false);return;
   }
   // An older grant cannot silently expand or shrink the exact snapshot shape.
   // Keep its encrypted journal and pending proposals; only pause auto sharing.
   if(snapshot.has("enrichissement")!=data.optBoolean("rich_enriched",false)){
    setSharingState(target,"review",true);promise.resolve(false);return;
   }
   if(analysisVersion(snapshot)!=data.optInt("rich_analysis_version",0)){
    setSharingState(target,"review",true);promise.resolve(false);return;
   }
   // An existing automatic grant cannot silently gain a new proposal capability.
   if(((publicationCapabilities(snapshot)&2)!=0)!=data.optBoolean("rich_schedule_capable",false)){
    setSharingState(target,"review",true);promise.resolve(false);return;
   }
   Object reminders=snapshotReminders(snapshot),previous=publishedReminders(data);
   long now=System.currentTimeMillis(),generation=data.optLong("rich_generation");
   if(prefs.getLong(autoRetryKey(target),0)>now){promise.resolve(false);return;}
   // Background requests are strictly rate-limited even if the financial proof changes.
   // Persist attempts before the network, so process death or duplicate work cannot retry early.
   if(backgroundRun&&!backgroundDue(generation,prefs.getLong(backgroundAttemptKey(target),0),now)){promise.resolve(false);return;}
   // A successful foreground local read may renew a 30-minute-old snapshot,
   // or publish changed reminder state without waiting for financial changes.
   // This does not read the bank; a separately consented background job supplies fresh local data.
   if(reusablePublication(data.optBoolean("rich_batch_capable",false),localDigest(proof).equals(data.optString("rich_local_digest")),sameReminders(reminders,previous),day(new Date(generation)).equals(snapshot.optString("jour_budget"))&&day().equals(snapshot.optString("jour_budget")),generation,now)){
    setSharingState(target,"ready",false);promise.resolve(false);return;
   }
   if(backgroundRun&&!prefs.edit().putLong(backgroundAttemptKey(target),now).commit())throw new IllegalStateException();
   try{
    // Recheck the lifecycle immediately before the send; a foreground event may have lost its activity.
    if(!backgroundRun&&getReactApplicationContext().getLifecycleState()!=com.facebook.react.common.LifecycleState.RESUMED){promise.resolve(false);return;}
    publishRichContent(data,document,proof,true,backgroundRun,consentVersion);setSharingState(target,"ready",false);promise.resolve(true);
   }catch(RelayFailure failure){
    if(failure.status==423){if(!prefs.edit().putLong(autoRetryKey(target),System.currentTimeMillis()+60000L).putString(shareStatusKey(target),"pending").commit())throw new IllegalStateException();promise.resolve(false);return;}
    setSharingState(target,"error",false);throw failure;
   }catch(Exception failure){setSharingState(target,"error",false);throw failure;}
  });}
  /** Persist exact capability flags for proof reconstruction. Old snapshots
   * can omit the list or advertise batch only; new selective scopes may use
   * either or both, in canonical order. */
  private static int publicationCapabilities(JSONObject snapshot)throws Exception{
   if(!snapshot.has("capabilities"))return 0;
   JSONArray capabilities=snapshot.getJSONArray("capabilities");
   boolean batch=BATCH_CLASSIFICATION.equals(capabilities.optString(0));
   boolean schedule=POCKET_SCHEDULE.equals(capabilities.optString(batch?1:0));
   if(capabilities.length()==0||capabilities.length()!=(batch?1:0)+(schedule?1:0)||schedule&&(!snapshot.has("enrichissement")||snapshot.optInt("analyse_version")!=1))throw new IllegalArgumentException();
   return (batch?1:0)|(schedule?2:0);
  }
  private long publishRichContent(JSONObject data,String document,String proof,boolean automatic,boolean backgroundRun,long consentVersion) throws Exception {
   requireActiveOwnerAssociation(selected());readyToPublish(data);
   byte[] raw=document.getBytes(StandardCharsets.UTF_8),key=null;
   try{
    if(raw.length>RICH_BYTES)throw new IllegalArgumentException();
    String proofDigest=hashProjection(document,proof);
    JSONObject snapshot=new JSONObject(document);String budgetDay=snapshot.optString("jour_budget");
    boolean enriched=snapshot.has("enrichissement");Object reminders=snapshotReminders(snapshot);int analysis=analysisVersion(snapshot);
    long generation=generated(snapshot.optString("genere_le")),now=System.currentTimeMillis();
    if(snapshot.optInt("schema_version")!=2||!"EUR".equals(snapshot.optString("devise"))||!day().equals(budgetDay)||generation<=now-86400000L||generation>now+300000L||!DirectTransport.MCP.id.equals(data.getString("service")))throw new IllegalArgumentException();
    int capabilityFlags=publicationCapabilities(snapshot);
    boolean batch=(capabilityFlags&1)!=0,schedule=(capabilityFlags&2)!=0;
    String pair=data.getString("pair");key=unb64(data.getString("key"));byte[] iv=new byte[12];rng.nextBytes(iv);
    byte[] ciphertext=DirectCipher.transform(key,iv,raw,"ALFRED2|"+pair+"|"+generation+"|"+budgetDay,true);
    JSONObject envelope=new JSONObject().put("v",2).put("pair",pair).put("generated",generation).put("day",budgetDay).put("nonce",b64(iv)).put("ciphertext",b64(ciphertext));
    JSONObject body=new JSONObject().put("pair",pair).put("envelope",envelope);
    if(automatic)body.put("automatic",true);
    if(!sameConsent(consentVersion))throw new UserFailure("Actualisation suspendue : autorisation modifiée.");
    if(automatic&&(backgroundRun?!backgroundGranted(selected(),data):getReactApplicationContext().getLifecycleState()!=com.facebook.react.common.LifecycleState.RESUMED))throw new UserFailure("Actualisation suspendue : autorisation ou état de l’app modifié.");
    JSONObject response=request(data,"publish",body,data.getString("token"));
    if(response.optLong("expires")<=now)throw new IllegalArgumentException();
    data.put("rich_generation",generation).put("rich_scope",snapshot.getJSONObject("scope")).put("rich_digest",proofDigest).put("rich_local_digest",localDigest(proof)).put("rich_batch_capable",batch).put("rich_schedule_capable",schedule).put("rich_enriched",enriched).put("rich_reminders",reminders).put("rich_analysis_version",analysis);
    data.remove("reviewed_batch_id");data.remove("reviewed_batch_count");data.remove("reviewed_batch_digest");saveAssociation(data);
    return response.getLong("expires");
   }finally{Arrays.fill(raw,(byte)0);if(key!=null)Arrays.fill(key,(byte)0);}
  }
  // Keep the most recent outcomes for replay protection and a separate durable
  // outbox until the relay acknowledges delivery. Neither depends on /commands.
  private JSONObject completedReceipt(JSONObject data,String id) throws Exception {
   JSONArray audit=data.optJSONArray("command_audit");
   if(audit!=null)for(int i=audit.length()-1;i>=0;i--){JSONObject r=audit.optJSONObject(i);if(r!=null&&id.equals(r.optString("id"))){JSONObject result=new JSONObject(r.toString());result.remove("at");return result;}}
   if(id.equals(data.optString("finished_command")))return new JSONObject().put("id",id).put("status",data.getString("finished_status"));
   return null;
  }
  private String completedStatus(JSONObject data,String id) throws Exception {
   JSONObject previous=completedReceipt(data,id);return previous==null?null:previous.getString("status");
  }
  private static int batchCount(JSONObject metadata)throws Exception{
   if(!metadata.has("count"))return 0;
   Object value=metadata.get("count");if(!(value instanceof Number))throw new IllegalArgumentException();
   double number=((Number)value).doubleValue();int count=((Number)value).intValue();
   if(number!=count||count<2||count>100)throw new IllegalArgumentException();return count;
  }
  private static String batchDigest(JSONObject c)throws Exception {
   // Bind the final approval to the exact ciphertext reviewed, not just its ID.
   return localDigest(new JSONArray().put(c.getString("id")).put(c.getLong("base")).put(c.getLong("expires")).put(batchCount(c)).put(c.getString("nonce")).put(c.getString("ciphertext")).toString());
  }
  private static JSONObject makeReceipt(String id,String status,int count,Object applied)throws Exception{
   JSONObject r=new JSONObject().put("id",id).put("status",status);
   if(count!=0){
    if(count<2||count>100)throw new IllegalArgumentException();
    if("unknown".equals(status)){if(applied!=JSONObject.NULL)throw new IllegalArgumentException();}
    else if(!(applied instanceof Integer)||("applied".equals(status)?(Integer)applied<1||(Integer)applied>count:(Integer)applied!=0))throw new IllegalArgumentException();
    r.put("count",count).put("applied",applied);
   }
   return r;
  }
  private static boolean sameReceipt(JSONObject a,JSONObject b)throws Exception{
   if(!a.getString("id").equals(b.getString("id"))||!a.getString("status").equals(b.getString("status"))||batchCount(a)!=batchCount(b))return false;
   if(!a.has("count"))return true;
   return a.isNull("applied")?b.isNull("applied"):!b.isNull("applied")&&a.getInt("applied")==b.getInt("applied");
  }
  private boolean unreviewedUnknown(JSONObject data)throws Exception {
   JSONArray outbox=receiptOutbox(data),audit=data.optJSONArray("command_audit");
   if(outbox!=null)for(int i=0;i<outbox.length();i++)if("unknown".equals(outbox.getJSONObject(i).optString("status")))return true;
   if(audit!=null)for(int i=0;i<audit.length();i++){
    JSONObject r=audit.getJSONObject(i);
    if("unknown".equals(r.optString("status"))&&r.optLong("at",Long.MAX_VALUE)>=data.optLong("rich_generation"))return true;
   }
   return false;
  }
  private void recordReceipt(JSONObject data,String id,String status) throws Exception {recordReceipt(data,id,status,0,0);}
  private void recordReceipt(JSONObject data,String id,String status,int count,Object applied) throws Exception {
   // Persist the opt-out BEFORE clearing an applying marker or writing an
   // unknown receipt. A crash here cannot silently resume publication.
   if("unknown".equals(status))setSharingState(selected(),"review",true);
   JSONObject result=makeReceipt(id,status,count,applied),previous=completedReceipt(data,id);
   if(previous!=null&&!sameReceipt(previous,result))throw new UserFailure("Résultat local déjà enregistré. Vérifie Alfred.");
   JSONArray pending=receiptOutbox(data),outbox=new JSONArray();
   boolean queued=false;
   if(pending!=null)for(int i=0;i<pending.length();i++){JSONObject r=pending.getJSONObject(i);if(id.equals(r.optString("id"))){if(!sameReceipt(r,result))throw new IllegalStateException();queued=true;}outbox.put(r);}
   if(!queued){if(outbox.length()>=32)throw new UserFailure("Des accusés restent à transmettre. Vérifie les demandes ChatGPT.");outbox.put(result);}
   data.put("receipt_outbox",outbox);
   data.put("finished_command",id).put("finished_status",status);
   if(id.equals(data.optString("applying_command"))){data.remove("applying_command");data.remove("applying_count");data.remove("applying_selected");}
   if(id.equals(data.optString("reviewed_batch_id"))){data.remove("reviewed_batch_id");data.remove("reviewed_batch_count");data.remove("reviewed_batch_digest");}
   JSONArray old=data.optJSONArray("command_audit"),audit=new JSONArray();
   if(old!=null)for(int i=Math.max(0,old.length()-19);i<old.length();i++){JSONObject r=old.getJSONObject(i);if(!id.equals(r.optString("id")))audit.put(r);}
   audit.put(new JSONObject(result.toString()).put("at",System.currentTimeMillis()));
   data.put("command_audit",audit);saveAssociation(data);
  }
  private void flushReceipts(JSONObject data) throws Exception {
   JSONArray outbox=receiptOutbox(data);
   while(outbox!=null&&outbox.length()>0){
    JSONObject r=outbox.getJSONObject(0);
    if("unknown".equals(r.optString("status")))setSharingState(selected(),"review",true);
    // Idempotent receipt endpoint; only pop after a confirmed remote response.
    try{request(data,"receipt",new JSONObject(r.toString()).put("pair",data.getString("pair")),data.getString("token"));}catch(Exception failure){throw new UserFailure("Accusé de réception distant non confirmé. Vérifie les demandes et l’association avant de poursuivre.");}
    JSONArray next=new JSONArray();for(int i=1;i<outbox.length();i++)next.put(outbox.get(i));
    data.put("receipt_outbox",next);saveAssociation(data);outbox=next;
   }
  }
  private void readyToPublish(JSONObject data) throws Exception {
   // A previous process may have died between local commit and its receipt.
   // First verify the requests to explicitly acknowledge an uncertain outcome.
   if(data.has("applying_command"))throw new UserFailure("Une demande précédente a été interrompue. Vérifie les demandes ChatGPT et le budget avant de republier.");
   flushReceipts(data);
  }
  @ReactMethod public void readCommand(String expected,Promise promise){perform(promise,()->{
   DirectTransport target=requireSelected(expected);if(accessRevoked(target))throw new UserFailure("Accès révoqué. Vérifie le résultat local conservé.");
   JSONObject data=stored(target);if(data==null)throw new IllegalStateException();
   if(data.has("applying_command")){
    String id=data.getString("applying_command");int count=data.optInt("applying_count",0);
    if(count==0)recordReceipt(data,id,"unknown");else recordReceipt(data,id,"unknown",count,JSONObject.NULL);
    try{flushReceipts(data);}catch(Exception ignored){/* durable outbox preserves the receipt */}
    throw new UserFailure("Une demande précédente a été interrompue ; son résultat local est incertain. Vérifie Alfred avant de republier.");
   }
   flushReceipts(data);
   if(data.optLong("pair_expiry")<=System.currentTimeMillis())throw new UserFailure("Association expirée ; aucun nouvel ordre ne peut être lu.");
   String pair=data.getString("pair");JSONObject response=request(data,"commands",new JSONObject().put("pair",pair),data.getString("token"));
   JSONObject c=response.optJSONObject("command");if(c==null){promise.resolve(null);return;}
   String id=c.getString("id");long base=c.getLong("base"),expires=c.getLong("expires");
   // Compatibility: a 0.15.0 result may predate the durable outbox.
   JSONObject finished=completedReceipt(data,id);int count=batchCount(c);
   if(finished!=null){
    if(batchCount(finished)!=count)throw new IllegalArgumentException();
    if(count==0)recordReceipt(data,id,finished.getString("status"));else recordReceipt(data,id,finished.getString("status"),count,finished.get("applied"));
    flushReceipts(data);promise.resolve(null);return;
   }
   if(count!=0&&!data.optBoolean("rich_batch_capable",false))throw new UserFailure("Actualise les données avant de traiter ce lot.");
   if(!idOk(id)||base!=data.optLong("rich_generation")||expires<=System.currentTimeMillis()||expires>System.currentTimeMillis()+900000L)throw new IllegalArgumentException();
   byte[] key=unb64(data.getString("key"));byte[] raw=null;
   try{
    raw=DirectCipher.transform(key,unb64(c.getString("nonce")),unb64(c.getString("ciphertext")),"ALFRED-CMD2|"+pair+"|"+id+"|"+base+"|"+expires,false);
    JSONObject cmd=new JSONObject(new String(raw,StandardCharsets.UTF_8));
    if(!id.equals(cmd.optString("id"))||base!=cmd.optLong("base")||expires!=cmd.optLong("expires"))throw new IllegalArgumentException();
    boolean batch="classer_operations".equals(cmd.optString("action"));JSONArray items=cmd.optJSONArray("items");
    if("modifier_echeancier_pochette".equals(cmd.optString("action"))&&!data.optBoolean("rich_schedule_capable",false))throw new UserFailure("Actualise les données avant de traiter cet échéancier.");
    if(batch!=(count!=0)||batch&&(items==null||items.length()!=count))throw new IllegalArgumentException();
    if(batch){data.put("reviewed_batch_id",id).put("reviewed_batch_count",count).put("reviewed_batch_digest",batchDigest(c));saveAssociation(data);}
    promise.resolve(new JSONObject().put("command",cmd).put("scope",publishedScope(data)).put("batchCapable",data.optBoolean("rich_batch_capable",false)).put("scheduleCapable",data.optBoolean("rich_schedule_capable",false)).put("enriched",data.optBoolean("rich_enriched",false)).put("reminders",publishedReminders(data)).put("analysisVersion",data.optInt("rich_analysis_version",0)).toString());
   }finally{Arrays.fill(key,(byte)0);if(raw!=null)Arrays.fill(raw,(byte)0);}
  });}
  @ReactMethod public void validateCommand(String id,double generation,String document,String proof,boolean commit,String expected,Promise promise){perform(promise,()->{
   DirectTransport target=requireSelected(expected);if(accessRevoked(target)){promise.resolve(false);return;}
   JSONObject data=stored(target);if(data==null||data.has("applying_command")||completedStatus(data,id)!=null||generation!=data.optLong("rich_generation")||!hashProjection(document,proof).equals(data.optString("rich_digest"))){promise.resolve(false);return;}
   requireActiveOwnerAssociation(selected());
   String budgetDay=new JSONObject(document).optString("jour_budget");
   if(!day().equals(budgetDay)){promise.resolve(false);return;}
   flushReceipts(data);
   JSONObject response=request(data,"commands",new JSONObject().put("pair",data.getString("pair")),data.getString("token"));
   JSONObject c=response.optJSONObject("command");
   // Re-check the Paris day and expiry after network IO, before persisting the
   // irreversible local applying marker. Local commit follows immediately.
   boolean allowed=c!=null&&!c.has("count")&&id.equals(c.optString("id"))&&generation==c.optLong("base")&&c.optLong("expires")>System.currentTimeMillis()&&data.optLong("pair_expiry")>System.currentTimeMillis()&&day().equals(budgetDay);
   if(allowed&&commit){data.put("applying_command",id);saveAssociation(data);}
   promise.resolve(allowed);
  });}
  @ReactMethod public void validateBatchCommand(String id,double generation,String document,String proof,int count,int selectedCount,boolean commit,String expected,Promise promise){perform(promise,()->{
   DirectTransport target=requireSelected(expected);if(accessRevoked(target)){promise.resolve(false);return;}
   if(count<2||count>100||commit&&(selectedCount<1||selectedCount>count)||!commit&&selectedCount!=0)throw new IllegalArgumentException();
   JSONObject data=stored(target);
   if(data==null||!data.optBoolean("rich_batch_capable",false)||data.has("applying_command")||completedStatus(data,id)!=null||!id.equals(data.optString("reviewed_batch_id"))||count!=data.optInt("reviewed_batch_count")||generation!=data.optLong("rich_generation")||!hashProjection(document,proof).equals(data.optString("rich_digest"))){promise.resolve(false);return;}
   requireActiveOwnerAssociation(selected());
   String budgetDay=new JSONObject(document).optString("jour_budget");if(!day().equals(budgetDay)){promise.resolve(false);return;}
   flushReceipts(data);
   JSONObject response=request(data,"commands",new JSONObject().put("pair",data.getString("pair")),data.getString("token"));
   JSONObject c=response.optJSONObject("command");
   boolean allowed=c!=null&&batchCount(c)==count&&batchDigest(c).equals(data.optString("reviewed_batch_digest"))&&id.equals(c.optString("id"))&&generation==c.optLong("base")&&c.optLong("expires")>System.currentTimeMillis()&&data.optLong("pair_expiry")>System.currentTimeMillis()&&day().equals(budgetDay);
   if(allowed&&commit){data.put("applying_command",id).put("applying_count",count).put("applying_selected",selectedCount);saveAssociation(data);}
   promise.resolve(allowed);
  });}
  @ReactMethod public void commandReceipt(String id,String status,String expected,Promise promise){perform(promise,()->{
   if(!idOk(id)||!Arrays.asList("applied","rejected","conflict").contains(status))throw new IllegalArgumentException();
   JSONObject data=stored(requireSelected(expected));if(data==null||id.equals(data.optString("reviewed_batch_id"))||id.equals(data.optString("applying_command"))&&data.has("applying_count"))throw new IllegalStateException();
   // A local write failure after entering commit cannot prove rollback.
   String outcome=id.equals(data.optString("applying_command"))&&"conflict".equals(status)?"unknown":status;
   recordReceipt(data,id,outcome);
   boolean sent=!accessRevoked(selected());if(sent)try{flushReceipts(data);}catch(Exception ignored){sent=false;}
   if(sent&&!prefs.edit().remove(autoRetryKey(selected())).commit())throw new IllegalStateException();
   promise.resolve(new JSONObject().put("status",outcome).put("sent",sent).toString());
  });}
  @ReactMethod public void commandBatchReceipt(String id,String status,int count,int applied,String expected,Promise promise){perform(promise,()->{
   if(!idOk(id)||!Arrays.asList("applied","rejected","conflict").contains(status)||count<2||count>100)throw new IllegalArgumentException();
   JSONObject data=stored(requireSelected(expected));if(data==null)throw new IllegalStateException();
   boolean applying=id.equals(data.optString("applying_command"));
   if(applying){if(count!=data.optInt("applying_count")||"rejected".equals(status)||"applied".equals(status)&&applied!=data.optInt("applying_selected"))throw new IllegalArgumentException();}
   else if(!id.equals(data.optString("reviewed_batch_id"))||count!=data.optInt("reviewed_batch_count")||"applied".equals(status))throw new IllegalArgumentException();
   String outcome=applying&&"conflict".equals(status)?"unknown":status;
   Object number="unknown".equals(outcome)?JSONObject.NULL:Integer.valueOf(applied);
   recordReceipt(data,id,outcome,count,number);
   boolean sent=!accessRevoked(selected());if(sent)try{flushReceipts(data);}catch(Exception ignored){sent=false;}
   if(sent&&!prefs.edit().remove(autoRetryKey(selected())).commit())throw new IllegalStateException();
   promise.resolve(makeReceipt(id,outcome,count,number).put("sent",sent).toString());
  });}
  @ReactMethod public void disconnectMcp(String expected,Promise promise){invalidateConsent(expected);perform(promise,()->{
   DirectTransport target=requireSelected(expected);
   // Opt-out is durable even if the device is offline. The owner credential
   // is independent of the encrypted association, so a failed receipt or a
   // corrupted pair slot cannot deny the user's request to revoke ChatGPT.
   setSharingState(target,"off",true);settleBeforeOwnerRevocation(target);
   JSONObject response=deviceRequest(target,"DELETE","access",null,requireOwner());
   if(!response.optBoolean("supprime")||!(response.opt("relais_revoque") instanceof Boolean))throw new UserFailure("Révocation non confirmée. Réessaye.");
   boolean relayRevoked=response.getBoolean("relais_revoque");markAccessRevoked(relayRevoked);
   JSONObject audit=retiredStatus(target);boolean retained=!relayRevoked||audit.getBoolean("pending");
   if(!retained)clearAssociation();
   promise.resolve(audit.put("accessRevoked",true).put("localRetained",retained).toString());
  });}
  @ReactMethod public void finishRevokedAssociation(String expected,Promise promise){invalidateConsent(expected);perform(promise,()->{
   DirectTransport target=requireSelected(expected);if(!accessRevoked(target)||!prefs.getBoolean(MCP_RELAY_REVOKED,false))throw new UserFailure("Le retrait du relais n’est pas confirmé.");
   // Only the explicit separate local acknowledgement can remove a retired
   // slot, including interrupted application or unconfirmed receipt state.
   setSharingState(target,"off",true);clearAssociation();promise.resolve(true);
  });}
  @Override public void invalidate(){invalidated=true;super.invalidate();}
 }
}
