package fr.manu.alfred.banque;

import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.ViewManager;
import com.facebook.react.uimanager.annotations.ReactProp;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.events.NativeGestureUtil;
import com.facebook.react.views.scroll.ReactScrollView;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public final class AlfredPullPackage implements ReactPackage {
  @Override public List<NativeModule> createNativeModules(ReactApplicationContext c) { return Collections.emptyList(); }
  @Override public List<ViewManager> createViewManagers(ReactApplicationContext c) {
    return Collections.singletonList(new PullManager());
  }
  public static final class PullManager extends ReactViewManager {
    @Override public String getName() { return "AlfredPullSurface"; }
    @Override public ReactViewGroup createViewInstance(ThemedReactContext context) { return new Surface(context); }
    @ReactProp(name="pullEnabled", defaultBoolean=true)
    public void setPullEnabled(ReactViewGroup view, boolean enabled) { ((Surface)view).pullEnabled = enabled; }
    @Override public Map<String,Object> getExportedCustomDirectEventTypeConstants() {
      Map<String,Object> inherited=super.getExportedCustomDirectEventTypeConstants();
      Map<String,Object> events = inherited==null?new HashMap<>():new HashMap<>(inherited);
      events.put("topAlfredPull", Collections.singletonMap("registrationName","onAlfredPull"));
      return events;
    }
  }
  private static final class PullEvent extends Event<PullEvent> {
    private final String phase;
    private final double distance;
    private final boolean armed;
    PullEvent(int surface, int tag, String phase, double distance, boolean armed) {
      super(surface, tag);this.phase=phase;this.distance=distance;this.armed=armed;
    }
    @Override public String getEventName(){return "topAlfredPull";}
    // Never coalesce a release with a move; preserves ordering of the finger trace.
    @Override public boolean canCoalesce(){return false;}
    @Override protected WritableMap getEventData(){
      WritableMap data=Arguments.createMap();
      data.putString("phase",phase);data.putDouble("distance",distance);data.putBoolean("armed",armed);return data;
    }
  }
  private static final class Surface extends ReactViewGroup {
    private final ThemedReactContext reactContext;
    private final PullGesture gesture=new PullGesture();
    private float startX,startY;
    private boolean pullEnabled=true;
    Surface(ThemedReactContext context){super(context);reactContext=context;}
    private ReactScrollView findScroll(View view) {
      if(view instanceof ReactScrollView)return (ReactScrollView)view;
      if(view instanceof ViewGroup){
        ViewGroup group=(ViewGroup)view;
        for(int i=0;i<group.getChildCount();i++){ReactScrollView result=findScroll(group.getChildAt(i));if(result!=null)return result;}
      }
      return null;
    }
    private void emit(String phase,float distance,boolean armed){
      EventDispatcher dispatcher=UIManagerHelper.getEventDispatcherForReactTag(reactContext,getId());
      if(dispatcher!=null)dispatcher.dispatchEvent(new PullEvent(UIManagerHelper.getSurfaceId(this),getId(),phase,Math.max(0,distance),armed));
    }
    @Override public boolean dispatchTouchEvent(MotionEvent event){
      final int action=event.getActionMasked();
      final float density=getResources().getDisplayMetrics().density;
      if(action==MotionEvent.ACTION_DOWN){
        ReactScrollView scroll=findScroll(this);
        startX=event.getX();startY=event.getY();
        gesture.down(pullEnabled&&scroll!=null&&!scroll.canScrollVertically(-1)&&scroll.getScrollY()<=1);
      }
      final float dx=(event.getX()-startX)/density,dy=(event.getY()-startY)/density;
      if(action==MotionEvent.ACTION_MOVE){
        boolean wasCaptured=gesture.captured();
        PullGesture.State next=gesture.move(dx,dy,event.getPointerCount(),pullEnabled);
        if(next==PullGesture.State.PULLING&&!wasCaptured){
          // Cancel the child's press/scroll before taking over a downward pull.
          MotionEvent cancel=MotionEvent.obtain(event);cancel.setAction(MotionEvent.ACTION_CANCEL);
          super.dispatchTouchEvent(cancel);cancel.recycle();
          NativeGestureUtil.notifyNativeGestureStarted(this,event);
        }
        if(gesture.captured()){
          emit(next==PullGesture.State.PULLING?"move":"cancel",next==PullGesture.State.PULLING?dy:0,false);
          return true;
        }
      } else if(action==MotionEvent.ACTION_POINTER_DOWN){
        gesture.cancel();if(gesture.captured()){emit("cancel",0,false);return true;}
      } else if(gesture.captured()){
        if(action==MotionEvent.ACTION_UP){
          boolean armed=gesture.release(dy,pullEnabled);
          emit("release",dy,armed);NativeGestureUtil.notifyNativeGestureEnded(this,event);
        }else if(action==MotionEvent.ACTION_CANCEL){
          gesture.reset();emit("cancel",0,false);NativeGestureUtil.notifyNativeGestureEnded(this,event);
        }
        return true;
      }
      if(action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_CANCEL)gesture.reset();
      return super.dispatchTouchEvent(event);
    }
  }
}
