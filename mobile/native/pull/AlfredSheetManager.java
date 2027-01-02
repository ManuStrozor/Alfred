package fr.manu.alfred.banque;

import android.view.MotionEvent;
import android.view.VelocityTracker;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.annotations.ReactProp;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.events.NativeGestureUtil;
import com.facebook.react.views.scroll.ReactScrollView;
import com.facebook.react.views.scroll.ReactHorizontalScrollView;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

/** Own touch arbitration inside the actual Android Modal, independent of the
 * JS responder chain or a flattened handle. Move the content on the UI thread;
 * only a completed dismissal crosses the JS bridge. */
public final class AlfredSheetManager extends ReactViewManager {
  @Override public String getName(){return "AlfredSheetSurface";}
  @Override public ReactViewGroup createViewInstance(ThemedReactContext c){return new Surface(c);}
  @ReactProp(name="sheetEnabled",defaultBoolean=true)
  public void setSheetEnabled(ReactViewGroup v,boolean enabled){((Surface)v).setEnabledForSheet(enabled);}
  @ReactProp(name="sheetPreparing",defaultBoolean=false)
  public void setSheetPreparing(ReactViewGroup v,boolean preparing){((Surface)v).setPreparing(preparing);}
  /** Custom scroll bodies own their gestures; only the full-width top strip may dismiss. */
  @ReactProp(name="sheetHandleHeight",defaultFloat=0f)
  public void setSheetHandleHeight(ReactViewGroup v,float height){((Surface)v).handleHeightDp=Math.max(0f,height);}
  @ReactProp(name="sheetEpoch",defaultInt=0)
  public void setSheetEpoch(ReactViewGroup v,int epoch){((Surface)v).setEpoch(epoch);}
  @ReactProp(name="sheetReduceMotion",defaultBoolean=false)
  public void setSheetReduceMotion(ReactViewGroup v,boolean reduce){((Surface)v).reduceMotion=reduce;}
  @Override public Map<String,Object> getExportedCustomDirectEventTypeConstants(){
    Map<String,Object> inherited=super.getExportedCustomDirectEventTypeConstants();
    Map<String,Object> events=inherited==null?new HashMap<>():new HashMap<>(inherited);
    events.put("topAlfredSheet",Collections.singletonMap("registrationName","onAlfredSheet"));
    return events;
  }
  private static final class Release extends Event<Release>{
    private final int epoch;
    Release(int surface,int tag,int epoch){super(surface,tag);this.epoch=epoch;}
    @Override public String getEventName(){return "topAlfredSheet";}
    @Override public boolean canCoalesce(){return false;}
    @Override protected WritableMap getEventData(){WritableMap map=Arguments.createMap();map.putInt("epoch",epoch);return map;}
  }
  private static final class Surface extends ReactViewGroup{
    private final ThemedReactContext context;
    private final SheetGesture gesture=new SheetGesture();
    private float startX,startY,handleHeightDp;
    private boolean enabled=true,waiting=false,preparing=false,reduceMotion=false;
    private int epoch,waitGeneration;
    private VelocityTracker velocity;
    Surface(ThemedReactContext c){super(c);context=c;}
    void setEnabledForSheet(boolean value){enabled=value;if(!value){gesture.cancel();waiting=false;settle(false);}}
    void setPreparing(boolean value){
      if(preparing==value)return;preparing=value;
      if(value)waitGeneration++;else if(waiting)waitForClose(230);
    }
    private void waitForClose(int delay){
      int token=++waitGeneration;postDelayed(()->{if(token==waitGeneration&&waiting&&!preparing){waiting=false;settle(true);}},delay);
    }
    void setEpoch(int value){if(epoch!=value){epoch=value;waiting=false;gesture.cancel();settle(false);}}
    private void settle(boolean animate){
      animate().cancel();if(animate&&!reduceMotion)animate().translationY(0).setDuration(140).start();else setTranslationY(0);
    }
    private void translate(float distance){
      // React may flatten the background, handle and title into distinct children.
      // Moving the native surface itself keeps every descendant and its hit area together.
      animate().cancel();setTranslationY(Math.max(0,distance));
    }
    private void freeVelocity(){if(velocity!=null){velocity.recycle();velocity=null;}}
    private boolean hit(View v,float x,float y){
      int[] l=new int[2];v.getLocationOnScreen(l);
      return v.getVisibility()==View.VISIBLE&&x>=l[0]&&x<l[0]+v.getWidth()&&y>=l[1]&&y<l[1]+v.getHeight();
    }
    /** Find touched path, not first descendant scroll: on a long form, a
     * down drag in the body is allowed only at its true upper edge. Native
     * horizontal scroll and editable text retain their own gestures. */
    private boolean eligibleAt(View v,float x,float y){
      if(!hit(v,x,y))return true;
      if(v instanceof EditText||v instanceof ReactHorizontalScrollView)return false;
      if(v instanceof ReactScrollView&&(v.canScrollVertically(-1)||v.getScrollY()>1))return false;
      if(v instanceof ViewGroup){ViewGroup g=(ViewGroup)v;for(int i=g.getChildCount()-1;i>=0;i--){
        View c=g.getChildAt(i);if(hit(c,x,y))return eligibleAt(c,x,y);
      }}
      return true;
    }
    private boolean eligibleStart(float x,float y,float density){
      if(handleHeightDp>0){int[] origin=new int[2];getLocationOnScreen(origin);return hit(this,x,y)&&SheetGesture.insideHandle((y-origin[1])/density,handleHeightDp);}
      return eligibleAt(this,x,y);
    }
    private boolean emit(){
      EventDispatcher dispatcher=UIManagerHelper.getEventDispatcherForReactTag(context,getId());if(dispatcher==null)return false;
      dispatcher.dispatchEvent(new Release(UIManagerHelper.getSurfaceId(this),getId(),epoch));return true;
    }
    @Override public boolean dispatchTouchEvent(MotionEvent e){
      final int action=e.getActionMasked();final float density=getResources().getDisplayMetrics().density;
      if(action==MotionEvent.ACTION_DOWN){
        freeVelocity();velocity=VelocityTracker.obtain();startX=e.getRawX();startY=e.getRawY();
        gesture.down(enabled&&!waiting&&!preparing&&eligibleStart(startX,startY,density));
      }
      if(velocity!=null)velocity.addMovement(e);
      final float dx=(e.getRawX()-startX)/density,dy=(e.getRawY()-startY)/density;
      if(action==MotionEvent.ACTION_MOVE){
        boolean captured=gesture.captured();SheetGesture.State next=gesture.move(dx,dy,e.getPointerCount(),enabled&&!waiting&&!preparing);
        if(next==SheetGesture.State.DRAGGING&&!captured){
          MotionEvent cancel=MotionEvent.obtain(e);cancel.setAction(MotionEvent.ACTION_CANCEL);super.dispatchTouchEvent(cancel);cancel.recycle();
          NativeGestureUtil.notifyNativeGestureStarted(this,e);
        }
        if(gesture.captured()){if(next==SheetGesture.State.DRAGGING)translate(dy*density);else settle(true);return true;}
      }else if(action==MotionEvent.ACTION_POINTER_DOWN){gesture.cancel();if(gesture.captured()){settle(true);return true;}}
      else if(gesture.captured()){
        if(action==MotionEvent.ACTION_UP){
          if(velocity!=null)velocity.computeCurrentVelocity(1000);
          boolean armed=gesture.release(dy,velocity==null?0:velocity.getYVelocity()/density,enabled&&!waiting&&!preparing);
          if(armed){waiting=true;if(!emit()){waiting=false;settle(true);}else{
            // The parent animates out. If a stale/blocked event cannot close,
            // return the native content instead of leaving it translated.
            waitForClose(450);
          }}else settle(true);
          freeVelocity();NativeGestureUtil.notifyNativeGestureEnded(this,e);
        }else if(action==MotionEvent.ACTION_CANCEL){gesture.reset();settle(true);freeVelocity();NativeGestureUtil.notifyNativeGestureEnded(this,e);}
        return true;
      }
      if(action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_CANCEL){gesture.reset();freeVelocity();}
      boolean handled=super.dispatchTouchEvent(e);
      // A plain handle has no Pressable. Still claim the native touch stream.
      return handled||(action==MotionEvent.ACTION_DOWN&&enabled&&!waiting&&!preparing&&eligibleStart(startX,startY,density));
    }
    @Override protected void onDetachedFromWindow(){waiting=false;gesture.reset();settle(false);freeVelocity();super.onDetachedFromWindow();}
  }
}
