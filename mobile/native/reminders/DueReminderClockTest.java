package fr.manu.alfred.banque;

import java.time.Instant;

public final class DueReminderClockTest {
 private static long at(String iso){return Instant.parse(iso).toEpochMilli();}
 private static void check(boolean yes,String message){if(!yes)throw new AssertionError(message);}
 public static void main(String[] args)throws Exception{
  // Paris switches to summer time on 28 March 2027; lead is a civil day,
  // not a duration of 24 hours, and reminder is 09:00 Paris after the switch.
  check(DueReminderClock.trigger("2027-03-29",1)==at("2027-03-28T07:00:00Z"),"spring DST");
  check(DueReminderClock.trigger("2027-11-02",3)==at("2027-10-30T07:00:00Z"),"autumn lead before switch");
  check(DueReminderClock.trigger("2027-11-01",1)==at("2027-10-31T08:00:00Z"),"autumn DST");
  check(DueReminderClock.validDate("2028-02-29")&&!DueReminderClock.validDate("2027-02-29"),"leap date");
  long early=at("2027-01-28T07:59:59Z"),due=at("2027-01-28T08:00:00Z"),same=at("2027-01-31T18:00:00Z"),past=at("2027-01-31T23:00:00Z");
  check(!DueReminderClock.ready("2027-01-31",3,early)&&DueReminderClock.ready("2027-01-31",3,due),"exact civil lead threshold");
  check(DueReminderClock.next("2027-01-31",3,early)==due,"next threshold");
  check(DueReminderClock.ready("2027-01-31",3,same)&&DueReminderClock.daysUntil("2027-01-31",same)==0,"catch up only before end of due day");
  check(DueReminderClock.next("2027-01-31",3,past)==-1&&!DueReminderClock.ready("2027-01-31",3,past),"Paris midnight ends catch-up");
  String token=DueReminderClock.occurrenceToken("a","b","2027-01-31");
  check(token.matches("[0-9a-f]{64}")&&token.equals(DueReminderClock.occurrenceToken("a","b","2027-01-31")),"stable occurrence token");
  check(!token.equals(DueReminderClock.occurrenceToken("a","b","2027-02-28")),"new occurrence has new id");
  check(!DueReminderClock.occurrenceToken("a:b","c","2027-01-31").equals(DueReminderClock.occurrenceToken("a","b:c","2027-01-31")),"unambiguous IDs");
  System.out.println("DueReminderClockTest OK");
 }
}
