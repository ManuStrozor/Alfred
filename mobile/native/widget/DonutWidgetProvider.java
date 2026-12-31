package fr.manu.alfred.banque;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Calendar;
import java.util.TimeZone;

/** RemoteViews are launcher-owned: paint only the already-selected, masked
 * amount and safe geometry, never attach the raw projection or a ledger. */
public final class DonutWidgetProvider extends AppWidgetProvider {
 private static final String MIDNIGHT="fr.manu.alfred.banque.WIDGET_MIDNIGHT";
 static int[] ids(Context c){return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c,DonutWidgetProvider.class));}
 static synchronized boolean updateAll(Context c){
  AppWidgetManager m=AppWidgetManager.getInstance(c);int[] ids=ids(c);boolean ok=true;
  for(int id:ids)if(!updateSafely(c,m,id))ok=false;
  if(ids.length>0)schedule(c);
  return ok;
 }
 // If a responsive bitmap update fails, overwrite the launcher image with a
 // bounded, neutral placeholder. Report failure even if the fallback worked.
 static synchronized boolean updateSafely(Context c,AppWidgetManager m,int id){
  try{update(c,m,id);return true;}catch(Exception ignored){blank(c,m,id);return false;}
 }
 private static boolean blank(Context c,AppWidgetManager m,int id){
  try{m.updateAppWidget(id,views(c,id,110,110,false,null,null,false));return true;}catch(Exception ignored){return false;}
 }
 static synchronized boolean blankAll(Context c){
  AppWidgetManager m=AppWidgetManager.getInstance(c);int[] ids=ids(c);boolean ok=true;
  for(int id:ids)if(!blank(c,m,id))ok=false;
  if(ids.length>0)schedule(c);
  return ok;
 }
 @Override public void onUpdate(Context c,AppWidgetManager m,int[] widgetIds){for(int id:widgetIds)updateSafely(c,m,id);schedule(c);}
 @Override public void onAppWidgetOptionsChanged(Context c,AppWidgetManager m,int id,Bundle options){updateSafely(c,m,id);}
 @Override public void onDeleted(Context c,int[] widgetIds){for(int id:widgetIds)DonutWidgetStore.remove(c,id);}
 @Override public void onDisabled(Context c){AlarmManager a=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);if(a!=null)a.cancel(midnight(c));}
 @Override public void onRestored(Context c,int[] oldIds,int[] newIds){for(int id:oldIds)DonutWidgetStore.remove(c,id);for(int id:newIds)DonutWidgetStore.remove(c,id);updateAll(c);}
 @Override public void onReceive(Context c,Intent intent){
  super.onReceive(c,intent);String action=intent.getAction();
  if(MIDNIGHT.equals(action)||Intent.ACTION_DATE_CHANGED.equals(action)||Intent.ACTION_TIME_CHANGED.equals(action)||Intent.ACTION_TIMEZONE_CHANGED.equals(action))updateAll(c);
 }
 private static PendingIntent midnight(Context c){return PendingIntent.getBroadcast(c,72,new Intent(c,DonutWidgetProvider.class).setAction(MIDNIGHT),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);}
 private static void schedule(Context c){
  AlarmManager am=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);if(am==null)return;
  Calendar next=Calendar.getInstance(TimeZone.getTimeZone("Europe/Paris"));next.add(Calendar.DATE,1);next.set(Calendar.HOUR_OF_DAY,0);next.set(Calendar.MINUTE,0);next.set(Calendar.SECOND,0);next.set(Calendar.MILLISECOND,0);
  // Inexact local wake; no permission for exact alarms and no bank sync.
  am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next.getTimeInMillis(),midnight(c));
 }
 static void update(Context c,AppWidgetManager m,int id){
  JSONObject p=DonutWidgetStore.projection(c),entry=DonutWidgetStore.account(p,DonutWidgetStore.bound(c,id));
  boolean valid=DonutWidgetStore.fresh(p)&&entry!=null,show=valid&&DonutWidgetStore.showAmounts(c,id,p);
  boolean light=p!=null&&p.optBoolean("light",false);
  Bundle opts=m.getAppWidgetOptions(id);
  int w=bound(opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH,140),110,420);
  int h=bound(opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT,140),110,340);
  RemoteViews views=views(c,id,w,h,light,valid?p:null,valid?entry:null,show);
  // Actual launcher layout buckets on Android 12+, otherwise the size above.
  // Limit to four distinct bounded sizes to stay beneath binder bitmap limits.
  if(android.os.Build.VERSION.SDK_INT>=31){
   java.util.ArrayList<android.util.SizeF> sizes=opts.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES);
   if(sizes!=null&&!sizes.isEmpty()){
    java.util.Map<android.util.SizeF,RemoteViews> mapping=new java.util.HashMap<>();
    for(android.util.SizeF size:sizes){if(mapping.size()>=4)break;if(size.getWidth()<1||size.getHeight()<1)continue;
     int width=bound(Math.round(size.getWidth()),110,420),height=bound(Math.round(size.getHeight()),110,340);
     mapping.put(size,views(c,id,width,height,light,valid?p:null,valid?entry:null,show));}
    if(!mapping.isEmpty())views=new RemoteViews(mapping);
   }
  }
  m.updateAppWidget(id,views);
 }
 private static int bound(int n,int min,int max){return Math.max(min,Math.min(max,n));}
 private static RemoteViews views(Context c,int id,int w,int h,boolean light,JSONObject p,JSONObject a,boolean show){
  // At most 420x340 dp rendered at 1.5x, each bitmap <1.3 MB;
  // no cached partial updates, no sensitive bitmap on disk.
  float scale=Math.min(1.5f,c.getResources().getDisplayMetrics().density);
  Bitmap b=Bitmap.createBitmap(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)),Bitmap.Config.ARGB_8888);
  Canvas canvas=new Canvas(b);canvas.scale(scale,scale);
  int bg=Color.parseColor(light?"#eef0f4":"#191928"),fg=Color.parseColor(light?"#0f172a":"#ebebf4"),muted=Color.parseColor(light?"#475569":"#b0b0c2"),track=Color.parseColor(light?"#cbd5e1":"#343447");
  Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);paint.setColor(bg);canvas.drawRoundRect(new RectF(0,0,w,h),20,20,paint);
  String desc="Alfred · Donut";
  if(a==null){text(canvas,paint,"Alfred",w/2f,h/2f-10,15,w-20,fg,true,true);text(canvas,paint,"Ouvre l’application",w/2f,h/2f+8,12,w-20,muted,false,true);text(canvas,paint,"pour actualiser",w/2f,h/2f+23,11,w-20,muted,false,true);desc+=" · Ouvre Alfred pour actualiser";}
  else{
   String name=a.optString("name","Compte"),amount=show&&!a.isNull("amount")?a.optString("amount","—"):"•••• €";
   String month=p.optString("month"),bankDay=a.isNull("bankDay")?null:a.optString("bankDay"),day=p.optString("day");
   String freshness=(bankDay==null?"Calcul ":"Lecture ")+shortDate(bankDay==null?day:bankDay);
   boolean wide=w>=220&&w>=h*1.35;
   float ringSize;
   if(wide){
    ringSize=Math.min(h-22,w*.47f);
    ring(canvas,paint,a,amount,5,9,ringSize,fg,muted,track);
    float x=ringSize+14,avail=w-x-9;
    text(canvas,paint,name,x,15,12,avail,fg,true,false);
    text(canvas,paint,month,x,28,10,avail,muted,false,false);
    JSONArray legend=a.optJSONArray("legend");int n=legend==null?0:legend.length();
    float top=33,bottom=h-13,step=Math.min(15,Math.max(7,(bottom-top)/Math.max(1,n)));
    for(int i=0;i<n;i++){JSONObject row=legend.optJSONObject(i);if(row==null)continue;float y=top+(i+.72f)*step,size=Math.min(10.5f,step*.86f);paint.setColor(color(row.optString("color"),track));canvas.drawCircle(x+3,y-size*.31f,Math.min(3,step*.29f),paint);String label=row.optString("label");String value=show&&!row.isNull("amount")?row.optString("amount","—"):"••••";float money=Math.min(avail*.45f,64);text(canvas,paint,label,x+9,y,size,avail-money-13,fg,false,false);right(canvas,paint,value,w-9,y,size,money,fg);}
    text(canvas,paint,freshness,x,h-5,9,avail,muted,false,false);
   }else{
    text(canvas,paint,name,w/2f,17,13,w-16,fg,true,true);
    ringSize=Math.max(50,Math.min(w-10,h-37));ring(canvas,paint,a,amount,(w-ringSize)/2,20,ringSize,fg,muted,track);
    text(canvas,paint,freshness,w/2f,h-6,9,w-14,muted,false,true);
   }
   desc+=" · "+name+" · "+month+" · "+(a.optBoolean("negative")?"Déficit":"Reste disponible")+" · "+(show?amount:"montants masqués")+" · "+freshness;
  }
  RemoteViews v=new RemoteViews(c.getPackageName(),R.layout.alfred_donut_widget);
  v.setImageViewBitmap(R.id.alfred_widget_image,b);v.setContentDescription(R.id.alfred_widget_image,desc);
  Intent open=new Intent(c,MainActivity.class).setAction(Intent.ACTION_VIEW).setData(Uri.parse("alfred-prive://widget/budget/"+id)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
  v.setOnClickPendingIntent(R.id.alfred_widget_image,PendingIntent.getActivity(c,id,open,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT));
  return v;
 }
 private static String shortDate(String day){return day!=null&&day.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")?day.substring(8,10)+"/"+day.substring(5,7):"—";}
 private static int color(String c,int fallback){try{return Color.parseColor(c);}catch(Exception ignored){return fallback;}}
 private static void text(Canvas c,Paint p,String value,float x,float y,float size,float max,int color,boolean bold,boolean center){
  p.setStyle(Paint.Style.FILL);p.setColor(color);p.setTypeface(bold?Typeface.create("sans-serif",Typeface.BOLD):Typeface.create("sans-serif",Typeface.NORMAL));p.setTextAlign(center?Paint.Align.CENTER:Paint.Align.LEFT);p.setTextSize(size);
  if(max<=0)return;String s=value;while(p.measureText(s)>max&&p.getTextSize()>7)p.setTextSize(p.getTextSize()-.5f);
  if(p.measureText(s)>max){while(s.length()>0&&p.measureText(s+"…")>max)s=s.substring(0,s.length()-1);s+="…";}
  c.drawText(s,x,y,p);
 }
 private static void right(Canvas c,Paint p,String value,float x,float y,float size,float max,int color){p.setStyle(Paint.Style.FILL);p.setColor(color);p.setTypeface(Typeface.create("sans-serif",Typeface.NORMAL));p.setTextAlign(Paint.Align.RIGHT);p.setTextSize(size);while(p.measureText(value)>max&&p.getTextSize()>6)p.setTextSize(p.getTextSize()-.5f);String s=value;if(p.measureText(s)>max)s="…";c.drawText(s,x,y,p);}
 private static void ring(Canvas c,Paint p,JSONObject a,String amount,float x,float y,float size,int fg,int muted,int track){
  c.save();c.translate(x,y);c.scale(size/200,size/200);
  RectF oval=new RectF(13,13,187,187);p.setStyle(Paint.Style.STROKE);p.setStrokeCap(Paint.Cap.ROUND);
  JSONArray arcs=a.optJSONArray("arcs");if(arcs==null||arcs.length()==0){p.setStrokeWidth(9);p.setColor(track);c.drawOval(oval,p);}
  else for(int i=0;i<arcs.length();i++){JSONObject arc=arcs.optJSONObject(i);if(arc==null)continue;p.setStrokeWidth((float)arc.optDouble("width",9));p.setColor(color(arc.optString("color"),track));c.drawArc(oval,(float)arc.optDouble("start",-90),(float)arc.optDouble("sweep",0),false,p);}
  text(c,p,a.optBoolean("negative")?"Déficit":"Disponible",100,88,18,135,muted,false,true);
  text(c,p,amount,100,119,30,145,a.optBoolean("negative")?0xfff87171:fg,true,true);c.restore();
 }
}
