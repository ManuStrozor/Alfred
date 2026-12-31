package fr.manu.alfred.banque;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/** App-private, bounded render projection only; not a ledger. No logs. */
final class DonutWidgetStore {
 static final int MAX_BYTES=100000;
 static SharedPreferences prefs(Context c){return c.getSharedPreferences("alfred_donut_widget_v1",Context.MODE_PRIVATE);}
 static String parisDay(){SimpleDateFormat f=new SimpleDateFormat("yyyy-MM-dd",Locale.ROOT);f.setTimeZone(TimeZone.getTimeZone("Europe/Paris"));return f.format(new Date());}
 static boolean owns(Context c,int id){
  if(id<=0)return false;AppWidgetProviderInfo info=AppWidgetManager.getInstance(c).getAppWidgetInfo(id);
  return info!=null&&new ComponentName(c,DonutWidgetProvider.class).equals(info.provider);
 }
 static JSONObject projection(Context c){
  try{JSONObject p=new JSONObject(prefs(c).getString("projection","{}"));return p.optInt("version")==1?p:null;}catch(Exception ignored){return null;}
 }
 static boolean fresh(JSONObject p){return p!=null&&parisDay().equals(p.optString("day"));}
 static JSONObject account(JSONObject p,String id){
  if(p==null||id==null||id.isEmpty())return null;JSONArray a=p.optJSONArray("accounts");if(a==null)return null;
  for(int i=0;i<a.length();i++){JSONObject x=a.optJSONObject(i);if(x!=null&&id.equals(x.optString("id")))return x;}return null;
 }
 static String bound(Context c,int id){return prefs(c).getString("account:"+id,null);}
 static boolean showAmounts(Context c,int id,JSONObject p){return p!=null&&fresh(p)&&!p.optBoolean("hideAmounts",true)&&prefs(c).getBoolean("show:"+id,false);}
 static void bind(Context c,int id,String account,boolean show){prefs(c).edit().putString("account:"+id,account).putBoolean("show:"+id,show).commit();}
 static void remove(Context c,int id){prefs(c).edit().remove("account:"+id).remove("show:"+id).commit();}
 static synchronized boolean clear(Context c,long revision){
  // Persist an invalidation watermark along with the removal: a queued older
  // publication must not restore a picture containing amounts after masking.
  SharedPreferences p=prefs(c);
  String day=parisDay();long watermark=Math.max(day.equals(p.getString("invalidated_day",""))?p.getLong("invalidated_revision",0):0,revision);
  JSONObject previous=projection(c);if(fresh(previous))watermark=Math.max(watermark,previous.optLong("revision"));
  return p.edit().remove("projection").putString("invalidated_day",day).putLong("invalidated_revision",watermark).commit();
 }
 static synchronized boolean publish(Context c,String value){
  try{
   if(value.length()>MAX_BYTES)return false;
   JSONObject p=new JSONObject(value);JSONArray a=p.optJSONArray("accounts");
   if(p.optInt("version")!=1||!fresh(p)||p.optLong("revision")<=0||a==null||a.length()>32)return false;
   if(p.optString("day").equals(prefs(c).getString("invalidated_day",""))&&p.optLong("revision")<=prefs(c).getLong("invalidated_revision",0))return true;
   JSONObject previous=projection(c);
   if(previous!=null&&previous.optLong("revision")>p.optLong("revision"))return true;
   // Validate every entry at the native boundary and independently null any
   // amount if global privacy was selected. Nothing is passed unvalidated.
   for(int i=0;i<a.length();i++){
    JSONObject x=a.getJSONObject(i);JSONArray arcs=x.getJSONArray("arcs"),legend=x.getJSONArray("legend");
    if(x.getString("id").length()>256||x.getString("name").length()>130||arcs.length()>6||legend.length()>6)return false;
    if(p.optBoolean("hideAmounts",true))x.put("amount",JSONObject.NULL);
    for(int j=0;j<arcs.length();j++){JSONObject v=arcs.getJSONObject(j);double start=v.getDouble("start"),sweep=v.getDouble("sweep"),width=v.getDouble("width");if(!Double.isFinite(start)||start< -90||start>360||!Double.isFinite(sweep)||sweep<=0||sweep>360.0001||!Double.isFinite(width)||width<=0||width>12||!v.getString("color").matches("#[0-9a-fA-F]{6}"))return false;}
    for(int j=0;j<legend.length();j++){JSONObject v=legend.getJSONObject(j);if(!v.getString("color").matches("#[0-9a-fA-F]{6}")||v.getString("label").length()>32)return false;if(p.optBoolean("hideAmounts",true))v.put("amount",JSONObject.NULL);}
   }
   return prefs(c).edit().putString("projection",p.toString()).commit();
  }catch(Exception ignored){return false;}
 }
}
