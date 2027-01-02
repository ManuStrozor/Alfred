package fr.manu.alfred.banque;

import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

/** Notification is a wake signal only. Never inspect, store or transmit its content. */
public final class AlfredBankNotificationListener extends NotificationListenerService {
 @Override public void onNotificationPosted(StatusBarNotification posted){
  if(posted==null)return;
  String packageId=posted.getPackageName();
  if(BankNotificationSelection.packageAllowed(this,packageId))AlfredBackgroundScheduler.enqueueBankNotification(this,packageId);
 }
 @Override public void onListenerDisconnected(){if(!BankNotificationSelection.access(this))AlfredBackgroundScheduler.cancelBankNotifications(this);}
}
