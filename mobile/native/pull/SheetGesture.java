package fr.manu.alfred.banque;

/** A single captured downward drag. Unit = dp, velocity = dp/s. */
public final class SheetGesture {
  public enum State { IDLE, CANDIDATE, REJECTED, DRAGGING, CANCELLED }
  private State state=State.IDLE;
  public static boolean insideHandle(float y,float height){return y>=0f&&y<height;}
  public void down(boolean eligible){state=eligible?State.CANDIDATE:State.REJECTED;}
  public State move(float dx,float dy,int pointers,boolean enabled){
    if(captured()){if(pointers!=1||!enabled)state=State.CANCELLED;return state;}
    if(state!=State.CANDIDATE)return state;
    if(!enabled||pointers!=1){state=State.REJECTED;return state;}
    if(Math.max(Math.abs(dx),Math.abs(dy))<6f)return state;
    if(dy<=0||Math.abs(dx)>dy){state=State.REJECTED;return state;}
    state=State.DRAGGING;return state;
  }
  public boolean release(float distance,float velocity,boolean enabled){
    boolean close=state==State.DRAGGING&&enabled&&(distance>=64f||(distance>=28f&&velocity>=650f));
    reset();return close;
  }
  public boolean captured(){return state==State.DRAGGING||state==State.CANCELLED;}
  public void cancel(){state=captured()?State.CANCELLED:State.REJECTED;}
  public void reset(){state=State.IDLE;}
}
