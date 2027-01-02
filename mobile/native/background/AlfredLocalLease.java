package fr.manu.alfred.banque;

import java.util.UUID;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** A process-wide lease, including ReactContext recreation. Only the exact
 * awaited JS operation can relinquish it; Worker stop/timeout never releases
 * a potentially still-running SQLite operation. Process death aborts SQLite. */
public final class AlfredLocalLease {
 private static final Semaphore permit=new Semaphore(1,true);
 private static final AtomicReference<String> holder=new AtomicReference<>();
 private AlfredLocalLease(){}
 public static String acquire(long timeoutMs)throws InterruptedException{
  if(!permit.tryAcquire(timeoutMs,TimeUnit.MILLISECONDS))return null;
  String id=UUID.randomUUID().toString();holder.set(id);return id;
 }
 public static boolean release(String id){
  if(id==null)return false;
  String current=holder.get();
  if(!id.equals(current)||!holder.compareAndSet(current,null))return false;
  permit.release();return true;
 }
}
