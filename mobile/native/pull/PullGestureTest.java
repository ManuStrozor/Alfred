package fr.manu.alfred.banque;

public final class PullGestureTest {
  private static void expect(boolean v,String m){if(!v)throw new AssertionError(m);}
  public static void main(String[] args){
    PullGesture g=new PullGesture();
    g.down(false);expect(g.move(1,220,1,true)==PullGesture.State.REJECTED,"not top");
    expect(!g.release(220,true),"scroll from middle cannot trigger");
    g.down(true);expect(g.move(2,5,1,true)==PullGesture.State.CANDIDATE,"dead zone");
    expect(g.move(4,70,1,true)==PullGesture.State.PULLING,"downward trace");
    expect(!g.release(150,true),"strict original threshold");
    g.down(true);expect(g.move(-70,40,1,true)==PullGesture.State.REJECTED,"diagonal row swipe");
    expect(g.move(0,200,1,true)==PullGesture.State.REJECTED,"rejected direction remains native");
    g.down(true);expect(g.move(0,-30,1,true)==PullGesture.State.REJECTED,"upward scroll");
    g.down(true);expect(g.move(30,100,1,true)==PullGesture.State.PULLING,"vertical diagonal");
    expect(g.move(0,210,1,true)==PullGesture.State.PULLING,"long drag");
    expect(g.release(210,true),"armed release triggers once");
    expect(!g.release(210,true),"duplicate release cannot trigger");
    g.down(true);g.move(0,180,1,true);expect(!g.release(12,true),"reversal disarms");
    g.down(true);g.move(0,180,1,true);g.cancel();expect(g.captured(),"cancel consumed");
    expect(!g.release(180,true),"cancelled gesture");
    g.down(true);g.move(0,180,1,true);expect(g.move(0,180,2,true)==PullGesture.State.CANCELLED,"multi-touch");
    expect(!g.release(180,true),"multi-touch no refresh");
    g.down(true);g.move(0,180,1,true);expect(!g.release(180,false),"disabled");
    System.out.println("Native pull gesture: 16 checks passed.");
  }
}
