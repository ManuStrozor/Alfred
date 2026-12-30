package fr.manu.alfred.banque;
public final class SheetGestureTest {
  private static void check(boolean b,String m){if(!b)throw new AssertionError(m);}
  public static void main(String[] args){
    SheetGesture g=new SheetGesture();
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
