package fr.manu.alfred.banque;

import java.text.SimpleDateFormat;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/** Civil dates and reminders follow the same Europe/Paris day as the budget.
 * Calendar.add preserves the local clock across daylight-saving changes. */
final class DueReminderClock {
 private static final TimeZone PARIS=TimeZone.getTimeZone("Europe/Paris");
 private static SimpleDateFormat format(){SimpleDateFormat f=new SimpleDateFormat("yyyy-MM-dd",Locale.ROOT);f.setLenient(false);f.setTimeZone(PARIS);return f;}
 static String day(long now){return format().format(new Date(now));}
 static boolean validDate(String v){
  if(v==null||!v.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")||v.compareTo("1900-01-01")<0||v.compareTo("2199-12-31")>0)return false;
  try{return v.equals(format().format(format().parse(v)));}catch(Exception e){return false;}
 }
 static Calendar civil(String v){
  try{Calendar c=Calendar.getInstance(PARIS,Locale.ROOT);c.setTime(format().parse(v));return c;}
  catch(Exception e){throw new IllegalArgumentException("Invalid civil date");}
 }
 static String addDays(String day,int days){Calendar c=civil(day);c.add(Calendar.DATE,days);return format().format(c.getTime());}
 /** Stable identity independent of name, lead, or display settings. Length
  * prefixes avoid collisions even if a local identifier contains separators. */
 static String occurrenceToken(String account,String pocket,String date)throws Exception{
  String input=account.length()+":"+account+pocket.length()+":"+pocket+date;
  byte[] hash=MessageDigest.getInstance("SHA-256").digest(input.getBytes(StandardCharsets.UTF_8));
  StringBuilder out=new StringBuilder(64);String hex="0123456789abcdef";for(byte b:hash){out.append(hex.charAt((b&255)>>>4));out.append(hex.charAt(b&15));}return out.toString();
 }
 static boolean leadValid(int lead){return lead==1||lead==3||lead==7;}
 static long trigger(String due,int lead){Calendar c=civil(due);c.add(Calendar.DATE,-lead);c.set(Calendar.HOUR_OF_DAY,9);return c.getTimeInMillis();}
 /** If Android defers delivery, catch up while today's date is still on or
  * before the due date. Never wake for an overdue occurrence. */
 static long next(String due,int lead,long now){if(due.compareTo(day(now))<0)return -1;return Math.max(now+1000,trigger(due,lead));}
 static boolean ready(String due,int lead,long now){return due.compareTo(day(now))>=0&&trigger(due,lead)<=now;}
 static int daysUntil(String due,long now){String today=day(now);for(int i=0;i<=7;i++)if(addDays(today,i).equals(due))return i;return -1;}
}
