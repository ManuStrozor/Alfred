package fr.manu.alfred.banque;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Private explicit alarm target and rescheduler after system clock/boot/app
 * changes. Never starts the local financial engine or a network request. */
public final class PocketReminderReceiver extends BroadcastReceiver {
 @Override public void onReceive(Context c,Intent intent){
  String action=intent.getAction();
  if(PocketReminderScheduler.ALARM.equals(action))PocketReminderScheduler.deliver(c);
  else if(Intent.ACTION_BOOT_COMPLETED.equals(action)||Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)||Intent.ACTION_TIME_CHANGED.equals(action)||Intent.ACTION_TIMEZONE_CHANGED.equals(action))PocketReminderScheduler.onSystemEvent(c);
 }
}
