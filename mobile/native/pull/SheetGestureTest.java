package fr.manu.alfred.banque;
public final class SheetGestureTest {
  private static void check(boolean b,String m){if(!b)throw new AssertionError(m);}
  public static void main(String[] args){
    SheetGesture g=new SheetGesture();
    // Within a custom body the sheet origin is only its top strip, even at
    // the scroll edge. A downward row grip must never become a sheet drag.
    check(SheetGesture.insideHandle(0,44),"handle start");
    check(SheetGesture.insideHandle(43,44),"handle edge");
    check(!SheetGesture.insideHandle(44,44),"title outside handle");
    check(!SheetGesture.insideHandle(120,44),"row outside handle");
    g.down(SheetGesture.insideHandle(120,44));check(g.move(0,150,1,true)==SheetGesture.State.REJECTED,"row retains downward grip");check(!g.release(150,1200,true),"row cannot dismiss");
    g.down(SheetGesture.insideHandle(12,44));check(g.move(0,150,1,true)==SheetGesture.State.DRAGGING,"handle drags");check(g.release(150,1200,true),"handle dismisses");
    g.down(false);check(g.move(0,100,1,true)==SheetGesture.State.REJECTED,"scrolled content/input");
    check(!g.release(100,1200,true),"not captured");
    g.down(true);check(g.move(0,3,1,true)==SheetGesture.State.CANDIDATE,"tap slop");
    check(g.move(12,5,1,true)==SheetGesture.State.REJECTED,"horizontal");
    check(!g.release(100,1000,true),"horizontal remains rejected");
    g.down(true);check(g.move(0,-12,1,true)==SheetGesture.State.REJECTED,"upward");
    g.down(true);check(g.move(5,12,1,true)==SheetGesture.State.DRAGGING,"capture");
    check(!g.release(25,0,true),"short drag");
    g.down(true);g.move(0,15,1,true);check(g.release(64,0,true),"long drag");
    g.down(true);g.move(0,15,1,true);check(g.release(30,800,true),"fast flick");
    g.down(true);g.move(0,15,1,true);g.move(0,40,2,true);check(!g.release(100,1000,true),"multitouch");
    g.down(true);g.move(0,15,1,true);g.cancel();check(!g.release(100,1000,true),"cancel");
    g.down(true);g.move(0,15,1,true);check(!g.release(100,1000,false),"saving locked");
    System.out.println("SheetGesture: OK");
  }
}
